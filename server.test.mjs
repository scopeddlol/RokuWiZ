import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from './server.mjs';
test('accepts supported power, brightness, temperature and color commands', () => {
  for (const params of [{ state: false }, { dimming: 10 }, { state: true, temp: 6500 }, { r: 0, g: 128, b: 255 }, { sceneId: 11, dimming: 100 }]) assert.deepEqual(validate(params), params);
});
test('rejects unsupported or malformed commands before contacting the bulb', () => {
  for (const params of [null, [], {}, { reboot: true }, { dimming: 0 }, { dimming: 50.5 }, { state: 'true' }, { temp: 7000 }, { r: 10 }, { r: 256, g: 0, b: 0 }, { temp: 2700, r: 1, g: 2, b: 3 }, { temp: 2700, sceneId: 1 }]) assert.throws(() => validate(params));
});

import { createApp, validateIp } from './server.mjs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('accepts private bulb IPs and rejects malformed or non-LAN targets', () => {
  for (const ip of ['192.168.1.203', '10.1.2.3', '172.16.0.2', '172.31.255.254']) assert.equal(validateIp(ip), ip);
  for (const ip of ['localhost', '127.0.0.1', '169.254.169.254', '8.8.8.8', '192.168.1.999', '192.168.01.2', '172.32.0.1', '::1', null]) assert.throws(() => validateIp(ip));
});

test('persists changed IP across restart and routes controls to it using a simulated bulb', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wiz-test-'));
  const configPath = join(dir, 'settings.json');
  const calls = [];
  const send = async (ip, method, params) => {
    calls.push({ ip, method, params });
    return method === 'getPilot' ? { state: true, dimming: 60 } : { success: true };
  };
  let server;
  async function start() {
    server = await createApp({ configPath, send });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return `http://127.0.0.1:${server.address().port}`;
  }
  async function stop() { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  try {
    let base = await start();
    const post = (path, body, origin = base) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
    assert.equal((await fetch(base + '/api/health')).status, 200);
    assert.equal((await fetch(base + '/')).status, 200);
    assert.equal((await post('/api/settings', { ip: '192.168.1.204' })).status, 200);
    assert.equal(calls.length, 0, 'Saving an IP must never send a bulb command');
    assert.deepEqual(JSON.parse(await readFile(configPath)), { ip: '192.168.1.204' });
    assert.equal((await post('/api/settings', { ip: '127.0.0.1' })).status, 400);
    assert.equal((await post('/api/settings', { ip: '192.168.1.205' }, 'https://example.com')).status, 403);
    assert.equal((await post('/api/light', { state: false }, 'https://example.com')).status, 403);
    assert.equal(calls.length, 0);
    await stop();
    base = await start();
    assert.deepEqual(await (await fetch(base + '/api/settings')).json(), { ip: '192.168.1.204' });
    assert.equal((await post('/api/light', { dimming: 60 })).status, 200);
    assert.deepEqual(calls.map(({ ip, method }) => ({ ip, method })), [{ ip: '192.168.1.204', method: 'setPilot' }, { ip: '192.168.1.204', method: 'getPilot' }]);
  } finally { if (server?.listening) await stop(); await rm(dir, { recursive: true, force: true }); }
});
