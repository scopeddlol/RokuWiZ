// The saved Govee lights and their latest known state.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { isIPv4 } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const MAX_LIGHTS = 64;
const FRESH_MS = 1500;
const ANSWER_WITHIN_MS = 250;
const RELOCATE_EVERY_MS = 5 * 60_000;

export class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function validateIp(ip) {
  const value = typeof ip === 'string' ? ip.trim() : '';
  if (!isIPv4(value)) throw new UserError('Enter a valid IPv4 address, such as 192.168.1.50.');
  const [a, b] = value.split('.').map(Number);
  if (!(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))) throw new UserError('Use the light’s private network address, such as 192.168.1.50.');
  return value;
}

export function validateSubnet(subnet) {
  const value = typeof subnet === 'string' ? subnet.trim().replace(/\.$/, '') : '';
  try { validateIp(`${value}.1`); } catch { throw new UserError('Enter the first three parts of your network address, such as 192.168.1.'); }
  return value;
}

export function validateChange(change) {
  if (!change || typeof change !== 'object' || Array.isArray(change) || !Object.keys(change).length) throw new UserError('Choose a light setting.');
  const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  for (const [key, value] of Object.entries(change)) {
    const valid = key === 'on' ? typeof value === 'boolean'
      : key === 'brightness' ? whole(value, 1, 100)
      : key === 'temp' ? whole(value, 2000, 9000)
      : key === 'color' ? value && typeof value === 'object' && Object.keys(value).length === 3 && ['r', 'g', 'b'].every(k => whole(value[k], 0, 255))
      : false;
    if (!valid) throw new UserError(`Invalid ${key} setting.`);
  }
  if (change.color && change.temp) throw new UserError('Choose a color or a white temperature, not both.');
  if (change.on === false && Object.keys(change).length > 1) throw new UserError('Turning a light off can’t be combined with other settings.');
  return change;
}

function validateName(name) {
  const value = typeof name === 'string' ? name.trim() : '';
  if (!value || value.length > 60) throw new UserError('Enter a name of up to 60 characters.');
  return value;
}

export class Lights {
  #lan;
  #path;
  #checkIp;
  #lights = [];
  #state = new Map(); // id -> { online, on, brightness, color, temp, readAt }
  #reads = new Map(); // id -> read in progress
  #changes = new Map(); // id -> { next, running }
  #writes = Promise.resolve();
  #scans = 0;
  #relocatedAt = 0;

  constructor({ lan, path, checkIp = validateIp }) {
    this.#lan = lan;
    this.#path = path;
    this.#checkIp = checkIp;
  }

  /** Load saved lights. Returns false when nothing has been saved yet. */
  async load(seedIps = []) {
    let saved;
    try { saved = JSON.parse(await readFile(this.#path, 'utf8')); } catch (error) {
      if (error.code !== 'ENOENT') throw new Error(`Could not load saved lights: ${error.message}`);
    }
    if (Array.isArray(saved?.lights)) {
      this.#lights = saved.lights.map(({ id, device = '', model = '', name, ip }) => ({ id, device, model, name, ip }));
      return true;
    }
    for (const ip of new Set(seedIps.map(this.#checkIp))) this.#create({ ip });
    if (this.#lights.length) await this.#save();
    return false;
  }

  get subnets() { return [...new Set(this.#lights.map(light => light.ip.split('.').slice(0, 3).join('.')))]; }

  #create({ ip, device = '', model = '' }) {
    const base = model ? `Govee ${model}` : 'Govee light';
    let name = base;
    for (let n = 2; this.#lights.some(light => light.name === name); n++) name = `${base} ${n}`;
    const light = { id: randomBytes(6).toString('hex'), device, model, name, ip };
    this.#lights.push(light);
    return light;
  }

  #save() {
    this.#writes = this.#writes.catch(() => {}).then(async () => {
      await mkdir(dirname(this.#path), { recursive: true });
      await writeFile(`${this.#path}.tmp`, JSON.stringify({ version: 1, lights: this.#lights }, null, 2) + '\n', { mode: 0o600 });
      await rename(`${this.#path}.tmp`, this.#path);
    });
    return this.#writes;
  }

  #view({ id, name, model, ip }) {
    const { online = false, on = false, brightness = 100, color = null, temp = null } = this.#state.get(id) || {};
    return { id, name, model, ip, online, on, brightness, color, temp };
  }

  #find(id) {
    const light = this.#lights.find(light => light.id === id);
    if (!light) throw new UserError('That light is no longer in GoKu.', 404);
    return light;
  }

  #record(light, status) { this.#state.set(light.id, { ...status, online: true, readAt: Date.now() }); }

  #markOffline(light) {
    this.#state.set(light.id, { ...this.#state.get(light.id), online: false, readAt: Date.now() });
    // Its address may have changed, so look for it, but not on every failure.
    if (light.device && Date.now() - this.#relocatedAt > RELOCATE_EVERY_MS) {
      this.#relocatedAt = Date.now();
      this.scan({ subnets: this.subnets, add: false }).catch(() => {});
    }
  }

  #refresh(light) {
    if (this.#changes.has(light.id)) return Promise.resolve(); // The change reads the state itself.
    if (Date.now() - (this.#state.get(light.id)?.readAt || 0) < FRESH_MS) return Promise.resolve();
    if (!this.#reads.has(light.id)) {
      const read = this.#lan.status(light.ip).then(
        status => { if (!this.#changes.has(light.id)) this.#record(light, status); },
        () => { if (!this.#changes.has(light.id)) this.#markOffline(light); },
      ).finally(() => this.#reads.delete(light.id));
      this.#reads.set(light.id, read);
    }
    return this.#reads.get(light.id);
  }

  /** Answers quickly: lights that are slow or offline show their last known state. */
  async list() {
    await Promise.race([Promise.all(this.#lights.map(light => this.#refresh(light))), sleep(ANSWER_WITHIN_MS)]);
    return { lights: this.#lights.map(light => this.#view(light)), scanning: this.#scans > 0 };
  }

  /** Changes that arrive while one is being applied are merged, so the newest value wins. */
  async change(id, change) {
    const light = this.#find(id);
    let job = this.#changes.get(id);
    if (job) {
      const next = change.on === false ? change : { ...job.next, ...change };
      if (change.color) delete next.temp;
      if (change.temp) delete next.color;
      if (job.next?.on === false && change.on !== true) next.on = false;
      job.next = next.on === false ? { on: false } : next;
    } else {
      job = { next: change };
      job.running = (async () => {
        try {
          while (job.next) {
            const current = job.next;
            job.next = null;
            const status = await this.#lan.control(light.ip, current, () => job.next !== null);
            this.#record(light, status);
          }
        } catch (error) {
          this.#markOffline(light);
          throw new UserError(error.message, 503);
        } finally { this.#changes.delete(id); }
      })();
      this.#changes.set(id, job);
    }
    await job.running;
    return this.#view(light);
  }

  async changeAll(change) {
    if (!this.#lights.length) throw new UserError('Add a light first.', 404);
    const results = await Promise.allSettled(this.#lights.map(light => this.change(light.id, change)));
    if (results.every(result => result.status === 'rejected')) throw results[0].reason;
    return { lights: this.#lights.map(light => this.#view(light)) };
  }

  /** Match a light that answered a scan with the saved ones. */
  #merge(found, add) {
    try { this.#checkIp(found.ip); } catch { return null; }
    let light = found.device && this.#lights.find(light => light.device === found.device);
    light ||= this.#lights.find(light => light.ip === found.ip && (!light.device || !found.device));
    if (light) {
      const before = JSON.stringify(light);
      if (light.ip !== found.ip) this.#state.delete(light.id);
      light.ip = found.ip;
      light.device ||= found.device;
      if (!light.model && found.model) {
        light.model = found.model;
        if (/^Govee light( \d+)?$/.test(light.name)) light.name = `Govee ${found.model}`;
      }
      return { light, changed: before !== JSON.stringify(light) };
    }
    if (!add || this.#lights.length >= MAX_LIGHTS) return null;
    return { light: this.#create(found), changed: true };
  }

  async scan({ subnets = [], sweep = false, add = true } = {}) {
    this.#scans++;
    try {
      const found = await this.#lan.scan();
      // Multicast does not leave a Docker bridge network, so ask each address directly.
      if (subnets.length && (sweep || !found.length)) {
        const targets = subnets.flatMap(prefix => Array.from({ length: 254 }, (_, i) => `${prefix}.${i + 1}`));
        found.push(...await this.#lan.scan({ targets }));
      }
      const changed = found.map(light => this.#merge(light, add)).some(result => result?.changed);
      if (changed) await this.#save();
    } finally { this.#scans--; }
    return { lights: (await this.list()).lights };
  }

  async add(ip) {
    ip = this.#checkIp(ip);
    if (this.#lights.length >= MAX_LIGHTS && !this.#lights.some(light => light.ip === ip)) throw new UserError(`GoKu supports up to ${MAX_LIGHTS} lights.`);
    // Learn the model and permanent id if the light answers; an offline light is still saved.
    const answers = await this.#lan.scan({ targets: [ip], duration: 900, until: light => light.ip === ip }).catch(() => []);
    const known = answers.find(light => light.ip === ip) || { ip, device: '', model: '' };
    const { light } = this.#merge(known, true) || {};
    if (!light) throw new UserError(`GoKu supports up to ${MAX_LIGHTS} lights.`);
    await this.#save();
    await this.#refresh(light);
    return this.#view(light);
  }

  async rename(id, name) {
    const light = this.#find(id);
    light.name = validateName(name);
    await this.#save();
    return this.#view(light);
  }

  async forget(id) {
    this.#find(id);
    this.#lights = this.#lights.filter(light => light.id !== id);
    this.#state.delete(id);
    await this.#save();
    return { ok: true };
  }
}
