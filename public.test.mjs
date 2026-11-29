import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('browser loads, refreshes and saves the address without sending light changes', async () => {
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, { value: '', textContent: '', classList: { toggle() {}, remove() {}, add() {} }, setAttribute() {}, style: {} });
    return elements.get(id);
  };
  let ip = '192.168.1.203';
  const calls = [];
  const context = vm.createContext({
    document: { getElementById: get, querySelectorAll: () => [], documentElement: { style: { setProperty() {} } } },
    AbortSignal, Date, setInterval() {},
    fetch: async (path, options = {}) => {
      calls.push({ path, method: options.method || 'GET' });
      if (path === '/api/settings' && options.method === 'POST') ip = JSON.parse(options.body).ip;
      return { ok: true, json: async () => path === '/api/settings' ? { ip } : { ip, state: true, dimming: 100, temp: 2700 } };
    }
  });
  vm.runInContext(await readFile(new URL('./public/app.js', import.meta.url), 'utf8'), context);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  assert.equal(get('bulb-address').value, ip);
  assert.equal(get('bulb-ip').textContent, ip);
  const before = calls.length;
  await get('refresh').onclick();
  assert.equal(calls.length, before + 1);
  get('bulb-address').value = '192.168.1.204';
  await get('connection-form').onsubmit({ preventDefault() {} });
  assert.equal(get('bulb-ip').textContent, '192.168.1.204');
  assert.equal(get('address-status').textContent, 'Address saved. Connected to your light.');
  assert.equal(calls.filter(call => call.path === '/api/settings' && call.method === 'POST').length, 1);
  assert.equal(calls.filter(call => call.path === '/api/light' && call.method === 'POST').length, 0);
});
