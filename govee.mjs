// Govee LAN protocol: JSON over UDP, no cloud and no API key.
//
//   scan      -> 239.255.255.250:4001 (or a light's own address, port 4001)
//   commands  -> light:4003
//   replies   -> always sent to port 4002 on the machine that asked
//
// Commands such as "turn" get no reply, so changes are confirmed by reading
// the light's status afterwards.
import dgram from 'node:dgram';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { isIPv4 } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const GROUP = '239.255.255.250';
const SCAN_PORT = 4001;
const REPLY_PORT = 4002;
const COMMAND_PORT = 4003;
const STATUS_TIMEOUT = 1200;
const YIELD_AFTER = 150; // Lights that are working answer well within this.
const NO_REPLY = 'No response from the light. Check that it has power and that LAN Control is on in the Govee Home app.';

const clampInt = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value) || 0)));

export function parseStatus(data) {
  if (!data || typeof data !== 'object' || !('onOff' in data)) return null;
  const kelvin = clampInt(data.colorTemInKelvin, 0, 20000);
  const { r, g, b } = data.color || {};
  const color = { r: clampInt(r, 0, 255), g: clampInt(g, 0, 255), b: clampInt(b, 0, 255) };
  // A light in white mode still reports an approximate RGB value; kelvin 0 means color mode.
  return { on: Boolean(Number(data.onOff)), brightness: clampInt(data.brightness, 1, 100), color: kelvin ? null : color, temp: kelvin || null };
}

export function commandsFor({ on, brightness, color, temp }) {
  if (on === false) return [{ cmd: 'turn', data: { value: 0 } }];
  const commands = [];
  if (on) commands.push({ cmd: 'turn', data: { value: 1 } });
  if (color) commands.push({ cmd: 'colorwc', data: { color, colorTemInKelvin: 0 } });
  if (temp) commands.push({ cmd: 'colorwc', data: { color: { r: 0, g: 0, b: 0 }, colorTemInKelvin: temp } });
  if (brightness) commands.push({ cmd: 'brightness', data: { value: brightness } });
  return commands;
}

/** The part of a change that a light's status does not show yet. */
export function remaining(change, status) {
  const left = {};
  if (change.on !== undefined && change.on !== status.on) left.on = change.on;
  if (change.brightness && Math.abs(change.brightness - status.brightness) > 2) left.brightness = change.brightness;
  if (change.temp && Math.abs(change.temp - (status.temp || 0)) > 100) left.temp = change.temp;
  if (change.color && !(status.color && ['r', 'g', 'b'].every(k => Math.abs(change.color[k] - status.color[k]) <= 4))) left.color = change.color;
  return left;
}

/** The router address. Docker Desktop makes every reply appear to come from it. */
function defaultGateway() {
  try {
    const route = readFileSync('/proc/net/route', 'utf8').split('\n').map(line => line.split('\t')).find(fields => fields[1] === '00000000');
    return Buffer.from(route[2], 'hex').reverse().join('.');
  } catch { return ''; }
}

function broadcastAddress({ address, netmask }) {
  const mask = netmask.split('.').map(Number);
  return address.split('.').map((part, i) => (Number(part) & mask[i]) | (~mask[i] & 255)).join('.');
}

export class GoveeLan {
  #socket = null;
  #opening = null;
  #pending = new Map(); // ip -> Set of status waiters
  #scanners = new Set();
  // Docker Desktop hides which light sent a reply, and a status names no light.
  // Ask one light at a time until a reply proves that addresses are preserved.
  #sourcesVisible = false;
  #lane = [];
  #current = null;
  #closed = false;

  async #open() {
    if (this.#closed) throw new Error('GoKu is shutting down.');
    if (this.#socket) return this.#socket;
    this.#opening ??= new Promise((resolve, reject) => {
      const socket = dgram.createSocket('udp4');
      socket.on('message', (packet, remote) => this.#receive(packet, remote));
      socket.on('error', error => {
        if (this.#socket === socket) this.#socket = null;
        try { socket.close(); } catch { /* Already closed. */ }
        reject(error.code === 'EADDRINUSE'
          ? new Error('UDP port 4002 is already in use. Stop any other Govee app on this computer, such as Homebridge or Home Assistant, then try again.')
          : error);
      });
      socket.bind(REPLY_PORT, '0.0.0.0', () => {
        try { socket.setBroadcast(true); } catch { /* Multicast and direct scans still work. */ }
        this.#socket = socket;
        resolve(socket);
      });
    }).finally(() => { this.#opening = null; });
    return this.#opening;
  }

  close() {
    this.#closed = true;
    this.#socket?.close();
    this.#socket = null;
  }

  async #send(message, port, address) {
    const socket = await this.#open();
    await new Promise((resolve, reject) => socket.send(JSON.stringify({ msg: message }), port, address, error => error ? reject(new Error(NO_REPLY, { cause: error })) : resolve()));
  }

  #receive(packet, { address }) {
    let msg;
    try { ({ msg } = JSON.parse(packet)); } catch { return; }
    if (msg?.cmd === 'scan' && msg.data && typeof msg.data === 'object') {
      const { ip, device, sku } = msg.data;
      const found = {
        ip: typeof ip === 'string' && isIPv4(ip) && ip !== '0.0.0.0' ? ip : '',
        device: typeof device === 'string' ? device.slice(0, 64) : '',
        model: typeof sku === 'string' ? sku.slice(0, 32) : '',
      };
      for (const scanner of this.#scanners) scanner(found, address);
      return;
    }
    if (msg?.cmd !== 'devStatus') return;
    const status = parseStatus(msg.data);
    if (!status) return;
    let waiters = this.#pending.get(address);
    if (waiters) this.#sourcesVisible = true;
    else if (!this.#sourcesVisible && this.#pending.size === 1) [waiters] = this.#pending.values();
    for (const done of waiters ? [...waiters] : []) done(status);
  }

  /** Read a light's state. Urgent reads go ahead of background ones. */
  status(ip, { urgent = false } = {}) {
    if (this.#sourcesVisible) return this.#readStatus(ip);
    return new Promise((resolve, reject) => {
      this.#lane[urgent ? 'unshift' : 'push']({ ip, urgent, resolve, reject });
      if (urgent) this.#hurry();
      this.#drain();
    });
  }

  /** Don't let a light that is slow or unplugged hold up a change to another one. */
  #hurry() {
    const current = this.#current;
    if (!current || current.urgent) return;
    setTimeout(() => {
      if (this.#current !== current || !this.#lane[0]?.urgent) return;
      this.#lane.push(current);
      current.pause.abort();
    }, Math.max(0, YIELD_AFTER - (Date.now() - current.started)));
  }

  async #drain() {
    if (this.#current) return;
    while (this.#lane.length) {
      const { ip, urgent, resolve, reject } = this.#lane.shift();
      const started = Date.now();
      const pause = new AbortController();
      this.#current = { ip, urgent, resolve, reject, started, pause };
      const read = this.#readStatus(ip, pause.signal);
      read.then(resolve, error => { if (!pause.signal.aborted) reject(error); });
      if (this.#sourcesVisible) continue;
      await read.catch(() => {});
      if (pause.signal.aborted) continue;
      // After a repeated question, let the spare answer arrive before asking another light.
      if (!this.#sourcesVisible && Date.now() - started >= 300) await sleep(120);
    }
    this.#current = null;
  }

  async #readStatus(ip, signal) {
    await this.#open();
    return new Promise((resolve, reject) => {
      const timers = [];
      const finish = (error, status) => {
        timers.forEach(clearTimeout);
        const waiters = this.#pending.get(ip);
        waiters?.delete(done);
        if (!waiters?.size) this.#pending.delete(ip);
        error ? reject(error) : resolve(status);
      };
      const done = status => finish(null, status);
      signal?.addEventListener('abort', () => finish(new Error('Paused.')), { once: true });
      if (!this.#pending.has(ip)) this.#pending.set(ip, new Set());
      this.#pending.get(ip).add(done);
      const ask = () => this.#send({ cmd: 'devStatus', data: {} }, COMMAND_PORT, ip).catch(finish);
      ask();
      timers.push(setTimeout(ask, 300), setTimeout(ask, 700), setTimeout(() => finish(new Error(NO_REPLY)), STATUS_TIMEOUT));
    });
  }

  /**
   * Change a light and return the state it reports afterwards. UDP packets can
   * be lost, so whatever did not take effect is sent again. `superseded` lets a
   * newer change skip the rest of this confirmation.
   */
  async control(ip, change, superseded = () => false) {
    let left = change;
    let status;
    for (const wait of [40, 120, 250, 500]) {
      for (const command of commandsFor(left)) {
        await this.#send(command, COMMAND_PORT, ip);
        await sleep(15);
      }
      await sleep(wait);
      if (status && superseded()) break;
      status = await this.status(ip, { urgent: true });
      left = remaining(change, status);
      if (!Object.keys(left).length) break;
    }
    return status;
  }

  /**
   * Find lights. Without targets this asks the whole network by multicast and
   * broadcast; `targets` are asked directly, which also works where multicast
   * does not, such as in a Docker bridge network.
   */
  async scan({ targets = [], duration = 1500, until = () => false } = {}) {
    await this.#open();
    const found = new Map();
    let stop;
    const stopped = new Promise(resolve => { stop = resolve; });
    const scanner = (light, source) => {
      // Some newer models leave out their address, so work out where the reply came from.
      if (!light.ip) {
        if (targets.length !== 1 && source === defaultGateway()) return;
        light = { ...light, ip: targets.length === 1 ? targets[0] : source };
      }
      found.set(light.device || light.ip, light);
      if (until(light)) stop();
    };
    const request = { cmd: 'scan', data: { account_topic: 'reserve' } };
    const ask = async () => {
      if (targets.length) {
        for (let i = 0; i < targets.length; i += 32) {
          await Promise.allSettled(targets.slice(i, i + 32).map(ip => this.#send(request, SCAN_PORT, ip)));
          await sleep(10);
        }
        return;
      }
      for (const card of Object.values(networkInterfaces()).flat()) {
        if (card.family !== 'IPv4' || card.internal) continue;
        try {
          this.#socket?.setMulticastInterface(card.address);
          await this.#send(request, SCAN_PORT, GROUP);
          await this.#send(request, SCAN_PORT, broadcastAddress(card));
        } catch { /* Try the remaining network cards. */ }
      }
    };
    this.#scanners.add(scanner);
    try {
      const timeout = sleep(duration);
      await ask();
      await Promise.race([sleep(duration / 3), stopped]);
      // Wi-Fi often drops the first multicast packet.
      if (!targets.length || targets.length === 1) await ask();
      await Promise.race([timeout, stopped]);
    } finally { this.#scanners.delete(scanner); }
    return [...found.values()];
  }
}
