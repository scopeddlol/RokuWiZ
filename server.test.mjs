import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import http from 'node:http';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GoveeLan, commandsFor, parseStatus, remaining } from './govee.mjs';
import { validateChange, validateIp, validateSubnet } from './lights.mjs';
import { createApp, isTrustedPost } from './server.mjs';

const cleanups = [];
after(async () => { for (const cleanup of cleanups.reverse()) await cleanup(); });

/** A pretend Govee light speaking the real protocol on its own loopback address. */
async function fakeLight(ip, { device = ip, sku = 'H6076', replyFrom, dropFirst = 0, omitIp = false } = {}) {
  const light = { ip, silent: false, received: [], state: { onOff: 0, brightness: 50, color: { r: 255, g: 255, b: 255 }, colorTemInKelvin: 3000 } };
  const scan = dgram.createSocket('udp4');
  const command = dgram.createSocket('udp4');
  const sender = replyFrom ? dgram.createSocket('udp4') : command;
  const reply = (msg, address) => sender.send(JSON.stringify({ msg }), 4002, address);
  scan.on('message', (_, remote) => { if (!light.silent) reply({ cmd: 'scan', data: { ...(omitIp ? {} : { ip }), device, sku } }, remote.address); });
  command.on('message', (packet, remote) => {
    const { cmd, data } = JSON.parse(packet).msg;
    if (light.silent) return;
    if (cmd === 'devStatus') return reply({ cmd, data: light.state }, remote.address);
    light.received.push(cmd);
    if (dropFirst-- > 0) return;
    if (cmd === 'turn') light.state.onOff = data.value;
    if (cmd === 'brightness') light.state.brightness = data.value;
    if (cmd === 'colorwc') Object.assign(light.state, { color: data.color, colorTemInKelvin: data.colorTemInKelvin });
  });
  scan.bind(4001, ip);
  command.bind(4003, ip);
  if (replyFrom) sender.bind(0, replyFrom);
  await Promise.all([...new Set([scan, command, sender])].map(socket => once(socket, 'listening')));
  light.close = () => { for (const socket of new Set([scan, command, sender])) socket.close(); };
  return light;
}

async function startApp(options = {}) {
  const dataDir = options.dataDir || await mkdtemp(join(tmpdir(), 'goku-test-'));
  if (!options.dataDir) cleanups.push(() => rm(dataDir, { recursive: true, force: true }));
  const server = await createApp({ dataDir, checkIp: ip => ip, autoScan: false, allowedHosts: [], ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base, dataDir,
    get: async path => (await fetch(base + path)).json(),
    post: async (path, body, headers = { Origin: base }) => {
      const response = await fetch(base + path, { method: 'POST', headers, body: body && JSON.stringify(body) });
      return { status: response.status, data: await response.json() };
    },
    stop: async () => { server.closeAllConnections(); server.close(); await once(server, 'close'); },
  };
}

test('accepts valid light changes and rejects anything else', () => {
  for (const change of [{ on: false }, { brightness: 1 }, { on: true, temp: 9000 }, { color: { r: 0, g: 128, b: 255 }, brightness: 100 }]) assert.deepEqual(validateChange(change), change);
  for (const change of [null, [], {}, { reboot: true }, { brightness: 0 }, { brightness: 50.5 }, { on: 'true' }, { temp: 1999 }, { color: { r: 10 } }, { color: { r: 256, g: 0, b: 0 } }, { color: { r: 1, g: 2, b: 3 }, temp: 2700 }, { on: false, brightness: 10 }]) assert.throws(() => validateChange(change));
});

test('accepts only private network addresses', () => {
  for (const ip of ['192.168.1.203', '10.1.2.3', '172.16.0.2', '172.31.255.254']) assert.equal(validateIp(ip), ip);
  for (const ip of ['localhost', '127.0.0.1', '169.254.169.254', '8.8.8.8', '192.168.1.999', '192.168.01.2', '172.32.0.1', '::1', null]) assert.throws(() => validateIp(ip));
  assert.equal(validateSubnet('192.168.1.'), '192.168.1');
  for (const subnet of ['8.8.8', '192.168', '192.168.1.0/24', null]) assert.throws(() => validateSubnet(subnet));
});

test('translates between the app and the Govee protocol', () => {
  assert.deepEqual(parseStatus({ onOff: 1, brightness: 80, color: { r: 1, g: 2, b: 3 }, colorTemInKelvin: 0 }), { on: true, brightness: 80, color: { r: 1, g: 2, b: 3 }, temp: null });
  assert.deepEqual(parseStatus({ onOff: 0, brightness: 80, color: { r: 255, g: 180, b: 100 }, colorTemInKelvin: 2700 }), { on: false, brightness: 80, color: null, temp: 2700 });
  assert.equal(parseStatus({}), null);
  assert.deepEqual(commandsFor({ on: true, temp: 2700, brightness: 35 }), [
    { cmd: 'turn', data: { value: 1 } },
    { cmd: 'colorwc', data: { color: { r: 0, g: 0, b: 0 }, colorTemInKelvin: 2700 } },
    { cmd: 'brightness', data: { value: 35 } },
  ]);
  assert.deepEqual(remaining({ on: true, brightness: 40 }, { on: true, brightness: 80, color: null, temp: 2700 }), { brightness: 40 });
});

test('trusts its own pages, HTTPS proxies and command line tools, not other websites', () => {
  const host = 'goku.home';
  for (const headers of [{ host, origin: 'http://goku.home' }, { host, origin: 'https://goku.home' }, { host: '127.0.0.1:3000', origin: 'https://goku.home' }, { host }]) assert.equal(isTrustedPost(headers, [host]), true);
  for (const headers of [{ host, origin: 'https://example.com' }, { host, origin: 'null' }, { host, origin: 'http://goku.home:8080' }, { host, 'sec-fetch-site': 'cross-site' }]) assert.equal(isTrustedPost(headers, [host]), false);
});

test('adds, controls, renames, persists and forgets lights', async () => {
  const lamp = await fakeLight('127.0.0.11', { device: 'AA', dropFirst: 1 });
  const strip = await fakeLight('127.0.0.12', { device: 'BB', sku: 'H619A' });
  cleanups.push(lamp.close, strip.close);
  let app = await startApp();
  assert.deepEqual(await app.get('/api/lights'), { lights: [], scanning: false });

  const added = (await app.post('/api/lights/add', { ip: '127.0.0.11' })).data;
  assert.deepEqual({ ...added, id: '' }, { id: '', name: 'Govee H6076', model: 'H6076', ip: '127.0.0.11', online: true, on: false, brightness: 50, color: null, temp: 3000 });
  assert.equal((await app.post('/api/lights/add', { ip: '127.0.0.11' })).data.id, added.id, 'adding twice keeps one light');
  await app.post('/api/lights/add', { ip: '127.0.0.12' });

  // The first command is lost on the way and has to be repeated.
  const lit = await app.post(`/api/lights/${added.id}`, { on: true, color: { r: 255, g: 0, b: 80 }, brightness: 70 });
  assert.deepEqual([lit.status, lit.data.on, lit.data.brightness, lit.data.color, lit.data.temp], [200, true, 70, { r: 255, g: 0, b: 80 }, null]);
  assert.equal(strip.state.onOff, 0, 'other lights are left alone');

  const all = await app.post('/api/lights/all', { on: true, temp: 2200 });
  assert.deepEqual(all.data.lights.map(light => [light.on, light.temp]), [[true, 2200], [true, 2200]]);
  assert.equal((await app.post(`/api/lights/${added.id}/rename`, { name: ' Desk ' })).data.name, 'Desk');
  assert.equal((await app.post(`/api/lights/${added.id}`, { brightness: 0 })).status, 400);
  assert.equal((await app.post('/api/lights/missing', { on: true })).status, 404);

  await app.stop();
  app = await startApp({ dataDir: app.dataDir });
  const { lights } = await app.get('/api/lights');
  assert.deepEqual(lights.map(light => [light.name, light.online]), [['Desk', true], ['Govee H619A', true]]);
  assert.deepEqual((await app.post(`/api/lights/${added.id}/forget`)).data, { ok: true });
  assert.equal((await app.get('/api/lights')).lights.length, 1);
  await app.stop();
});

test('a burst of slider changes ends on the newest value without queueing every step', async () => {
  const lamp = await fakeLight('127.0.0.13');
  cleanups.push(lamp.close);
  const app = await startApp();
  const { id } = (await app.post('/api/lights/add', { ip: '127.0.0.13' })).data;
  const results = await Promise.all(Array.from({ length: 30 }, (_, i) => app.post(`/api/lights/${id}`, { brightness: i + 60 })));
  assert.equal(lamp.state.brightness, 89);
  assert.equal(results.at(-1).data.brightness, 89);
  assert.ok(lamp.received.length <= 4, `sent ${lamp.received.length} commands`);
  await app.stop();
});

test('an offline light is saved, reported, and never slows down the list', async () => {
  const lamp = await fakeLight('127.0.0.14');
  cleanups.push(lamp.close);
  lamp.silent = true;
  const app = await startApp();
  const { data } = await app.post('/api/lights/add', { ip: '127.0.0.14' });
  assert.equal(data.online, false);
  const failed = await app.post(`/api/lights/${data.id}`, { on: true });
  assert.equal(failed.status, 503);
  assert.match(failed.data.error, /LAN Control/);
  await new Promise(resolve => setTimeout(resolve, 1600));
  const started = Date.now();
  await app.get('/api/lights');
  assert.ok(Date.now() - started < 600);
  await app.stop();
});

test('keeps lights apart when replies hide the sender, as Docker Desktop does', async () => {
  const lights = await Promise.all([['127.0.0.15', 20], ['127.0.0.16', 90]].map(async ([ip, brightness]) => {
    const light = await fakeLight(ip, { replyFrom: '127.0.0.99', omitIp: true });
    light.state.brightness = brightness;
    cleanups.push(light.close);
    return light;
  }));
  const app = await startApp();
  for (const light of lights) assert.equal((await app.post('/api/lights/add', { ip: light.ip })).data.model, 'H6076');
  await new Promise(resolve => setTimeout(resolve, 1600));
  assert.deepEqual((await app.get('/api/lights')).lights.map(light => light.brightness), [20, 90]);
  const { data } = await app.post('/api/lights/all', { on: true, brightness: 40 });
  assert.deepEqual(data.lights.map(light => [light.on, light.brightness]), [[true, 40], [true, 40]]);

  // An unplugged light must not hold up the other one, and still ends up offline.
  lights[1].silent = true;
  await new Promise(resolve => setTimeout(resolve, 1600));
  const [first] = (await app.get('/api/lights')).lights;
  const started = Date.now();
  assert.equal((await app.post(`/api/lights/${first.id}`, { brightness: 75 })).data.brightness, 75);
  assert.ok(Date.now() - started < 500, `took ${Date.now() - started} ms`);
  await new Promise(resolve => setTimeout(resolve, 1500));
  assert.deepEqual((await app.get('/api/lights')).lights.map(light => light.online), [true, false]);
  await app.stop();
});

test('scanning adds lights once and follows one that changed address', async () => {
  const answers = [];
  const lan = { scan: async () => structuredClone(answers), status: async () => ({ on: true, brightness: 10, color: null, temp: 2700 }), close() {} };
  const app = await startApp({ lan });
  answers.push({ ip: '192.168.1.20', device: 'AA', model: 'H6076' });
  const [first] = (await app.post('/api/lights/scan')).data.lights;
  assert.equal(first.ip, '192.168.1.20');
  answers[0].ip = '192.168.1.44';
  const { lights } = (await app.post('/api/lights/scan', {})).data;
  assert.deepEqual(lights.map(light => [light.id, light.ip]), [[first.id, '192.168.1.44']]);
  assert.equal((await app.post('/api/lights/scan', { subnet: '8.8.8' })).status, 400);
  assert.equal(JSON.parse(await readFile(join(app.dataDir, 'lights.json'))).lights[0].ip, '192.168.1.44');
  await app.stop();
});

test('explains when another program holds the Govee port', async () => {
  const other = dgram.createSocket('udp4');
  other.bind(4002, '0.0.0.0');
  await once(other, 'listening');
  await assert.rejects(new GoveeLan().scan(), /4002 is already in use/);
  other.close();
});

test('forwards Roku requests, keeps icon caching and blocks other websites', async () => {
  const seen = [];
  const roku = http.createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    res.setHeader('Cache-Control', req.url.startsWith('/api/icon/') ? 'public, max-age=86400' : 'no-store');
    res.end('{"ok":true}');
  }).listen(0, '127.0.0.1');
  await once(roku, 'listening');
  const app = await startApp({ rokuUrl: `http://127.0.0.1:${roku.address().port}` });
  assert.equal((await app.post('/api/macro/Movie%20night', undefined, {})).status, 200, 'copied webhook, no Origin');
  assert.equal((await app.post('/api/keypress/Home', undefined, { Origin: app.base.replace('http:', 'https:') })).status, 200, 'page behind HTTPS');
  assert.equal((await app.post('/api/keypress/Home', undefined, { Origin: 'https://example.com' })).status, 403);
  assert.deepEqual(seen, ['POST /api/macro/Movie%20night', 'POST /api/keypress/Home']);
  assert.equal((await fetch(app.base + '/api/icon/12')).headers.get('cache-control'), 'public, max-age=86400');
  assert.equal((await fetch(app.base + '/api/apps')).headers.get('cache-control'), 'no-store');
  await app.stop();
  roku.closeAllConnections();
  roku.close();
});

test('serves compressed, revalidated files and allows LAN addresses only', async () => {
  const staticDir = await mkdtemp(join(tmpdir(), 'goku-static-'));
  cleanups.push(() => rm(staticDir, { recursive: true, force: true }));
  await mkdir(join(staticDir, 'assets'));
  await writeFile(join(staticDir, 'index.html'), '<h1>GoKu</h1>');
  await writeFile(join(staticDir, 'sw.js'), '//');
  await writeFile(join(staticDir, 'assets/a.js'), 'plain');
  await writeFile(join(staticDir, 'assets/a.js.br'), 'brotli');
  const app = await startApp({ staticDir, allowedHosts: ['goku.home'] });
  const get = (path, headers = {}) => new Promise((resolve, reject) => http.get(app.base + path, { headers }, res => { let body = ''; res.on('data', chunk => { body += chunk; }).on('end', () => resolve({ status: res.statusCode, headers: res.headers, body })); }).on('error', reject));
  const page = await get('/');
  assert.equal(page.body, '<h1>GoKu</h1>');
  assert.equal(page.headers['cache-control'], 'no-cache');
  assert.equal((await get('/', { 'if-none-match': page.headers.etag })).status, 304);
  assert.equal((await get('/sw.js')).headers['cache-control'], 'no-cache');
  const packed = await get('/assets/a.js', { 'accept-encoding': 'gzip, br' });
  assert.deepEqual([packed.body, packed.headers['content-encoding']], ['brotli', 'br']);
  assert.match(packed.headers['content-type'], /javascript/);
  assert.equal((await get('/assets/a.js', { 'accept-encoding': 'br;q=0' })).body, 'plain');
  for (const host of ['192.168.1.10:3000', 'goku.home']) assert.equal((await get('/', { host })).status, 200);
  for (const host of ['evil.example', '8.8.8.8']) assert.equal((await get('/', { host })).status, 403);
  for (const path of ['/%', '/%2e%2e/package.json', '/missing']) assert.equal((await get(path)).status, 404);
  assert.equal((await get('//')).status, 400, 'a malformed address does not stop the server');
  await app.stop();
});
