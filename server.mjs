import http from 'node:http';
import dgram from 'node:dgram';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { dirname, resolve, extname, sep } from 'node:path';
import { isIPv4 } from 'node:net';
import { fileURLToPath } from 'node:url';

const DEFAULT_IP = '192.168.1.203';
const PORT = Number(process.env.PORT || 3000);
const STATIC_DIR = process.env.LEGACY_WIZ_UI === '1' ? null : resolve(process.env.STATIC_DIR || './vendor/roku/web/dist');
const ROKU_URL = process.env.ROKU_URL || 'http://127.0.0.1:8000';
const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };

export function validate(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params) || !Object.keys(params).length) throw new Error('Choose a light setting.');
  for (const [key, value] of Object.entries(params)) {
    if (key === 'state' && typeof value === 'boolean') continue;
    const ranges = { dimming: [10, 100], temp: [2200, 6500], r: [0, 255], g: [0, 255], b: [0, 255], sceneId: [1, 32] };
    if (!ranges[key] || !Number.isInteger(value) || value < ranges[key][0] || value > ranges[key][1]) throw new Error(`Invalid ${key} setting.`);
  }
  const rgb = ['r', 'g', 'b'].some(k => k in params);
  if (rgb && !['r', 'g', 'b'].every(k => k in params)) throw new Error('A color needs red, green, and blue.');
  if ([rgb, 'temp' in params, 'sceneId' in params].filter(Boolean).length > 1) throw new Error('Choose one color mode at a time.');
  return params;
}

export function validateIp(ip) {
  if (typeof ip !== 'string' || !isIPv4(ip)) throw new Error('Enter a valid IPv4 address, such as 192.168.1.203.');
  const [a, b] = ip.split('.').map(Number);
  if (!(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))) throw new Error('Use the bulb’s private network IPv4 address.');
  return ip;
}

function command(ip, method, params = {}) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    let finished = false;
    const timers = [];
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      socket.close();
      error ? reject(error) : resolve(result);
    };
    socket.on('error', error => finish(error));
    socket.on('message', (data, remote) => {
      if (remote.address !== ip || remote.port !== 38899) return;
      try {
        const response = JSON.parse(data);
        if (response.method !== method) return;
        if (response.error) return finish(new Error('The bulb rejected the command.'));
        if (!response.result || (method === 'setPilot' && response.result.success !== true)) return finish(new Error('The bulb did not confirm the change.'));
        finish(null, response.result);
      } catch { /* Ignore unrelated or malformed UDP packets. */ }
    });
    const packet = Buffer.from(JSON.stringify({ method, params }));
    const send = () => socket.send(packet, 38899, ip, error => { if (error) finish(error); });
    send();
    timers.push(setTimeout(send, 650), setTimeout(send, 1400));
    timers.push(setTimeout(() => finish(new Error('No response from the bulb. Check power, Wi-Fi, and WiZ local communication settings.')), 2800));
  });
}

export async function createApp({ configPath = resolve(process.env.DATA_DIR || './data', 'settings.json'), send = command, allowedHosts = (process.env.ALLOWED_HOSTS || '').split(',').filter(Boolean) } = {}) {
  let bulbIp = validateIp(process.env.WIZ_IP || DEFAULT_IP);
  try { bulbIp = validateIp(JSON.parse(await readFile(configPath, 'utf8')).ip); } catch (error) { if (error.code !== 'ENOENT') throw new Error(`Could not load bulb settings: ${error.message}`); }
  let queue = Promise.resolve();
  function exclusive(task) {
    const next = queue.then(task);
    queue = next.catch(() => {});
    return next;
  }
  const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const hostname = (() => { try { return new URL(`http://${req.headers.host}`).hostname; } catch { return ''; } })();
    if (!['localhost', '127.0.0.1', ...allowedHosts].includes(hostname)) return json(res, 403, { error: 'Use the local app address.' });
    const path = new URL(req.url, `http://${req.headers.host}`).pathname;
    try {
      if (path === '/api/health' && req.method === 'GET') return json(res, 200, { status: 'ok' });
      if (path === '/api/settings' && req.method === 'GET') return json(res, 200, { ip: bulbIp });
      if (path === '/api/settings' && req.method === 'POST') {
        if (req.headers.origin !== `http://${req.headers.host}` || !req.headers['content-type']?.startsWith('application/json')) return json(res, 403, { error: 'Use the controls in this app.' });
        let body = '';
        for await (const chunk of req) { body += chunk; if (body.length > 2048) return json(res, 413, { error: 'Request too large.' }); }
        let ip;
        try { ip = validateIp(JSON.parse(body).ip); } catch (error) { return json(res, 400, { error: error.message }); }
        await exclusive(async () => {
          await mkdir(dirname(configPath), { recursive: true });
          await writeFile(`${configPath}.tmp`, JSON.stringify({ ip }) + '\n', { mode: 0o600 });
          await rename(`${configPath}.tmp`, configPath);
          bulbIp = ip;
        });
        return json(res, 200, { ip });
      }
      if (path === '/api/light' && req.method === 'GET') {
        const state = await exclusive(async () => ({ ip: bulbIp, ...await send(bulbIp, 'getPilot') }));
        return json(res, 200, state);
      }
      if (path === '/api/light' && req.method === 'POST') {
        if (req.headers.origin !== `http://${req.headers.host}` || !req.headers['content-type']?.startsWith('application/json')) return json(res, 403, { error: 'Use the controls in this app.' });
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 2048) return json(res, 413, { error: 'Request too large.' });
        }
        let params;
        try { params = validate(JSON.parse(body)); } catch (error) { return json(res, 400, { error: error.message }); }
        const state = await exclusive(async () => { const ip = bulbIp; await send(ip, 'setPilot', params); return { ip, ...await send(ip, 'getPilot') }; });
        return json(res, 200, state);
      }
      // Preserve every upstream Roku endpoint, including icons, discovery and macros.
      // Only this gateway is published; the Python service stays on the Compose network.
      if (path.startsWith('/api/')) {
        if (!['GET', 'POST'].includes(req.method)) return json(res, 405, { error: 'Method not allowed.' });
        if (req.method === 'POST' && req.headers.origin !== `http://${req.headers.host}`) return json(res, 403, { error: 'Use the controls in this app.' });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 256 * 1024) return json(res, 413, { error: 'Request too large.' });
          chunks.push(chunk);
        }
        const body = Buffer.concat(chunks);
        await new Promise((done, reject) => {
          const upstreamUrl = new URL(ROKU_URL);
          upstreamUrl.pathname = path;
          upstreamUrl.search = new URL(req.url, `http://${req.headers.host}`).search;
          const upstream = http.request(upstreamUrl, {
            method: req.method,
            headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
          }, response => {
            res.writeHead(response.statusCode, {
              'Content-Type': response.headers['content-type'] || 'application/json',
              'Cache-Control': 'no-store',
            });
            response.on('error', error => { res.destroy(error); done(); });
            response.on('end', done);
            response.pipe(res);
          });
          // Upstream macros may contain fifty 30-second delays.
          upstream.setTimeout(26 * 60_000, () => upstream.destroy(new Error('Roku request timed out.')));
          upstream.on('error', reject);
          res.on('close', () => upstream.destroy());
          upstream.end(body);
        });
        return;
      }
      if (STATIC_DIR && req.method === 'GET') {
        const target = resolve(STATIC_DIR, '.' + decodeURIComponent(path === '/' ? '/index.html' : path));
        if (!target.startsWith(STATIC_DIR + sep)) return json(res, 404, { error: 'Not found.' });
        const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
        let content;
        try { content = await readFile(target); } catch (error) {
          if (error.code === 'ENOENT' || error.code === 'EISDIR') return json(res, 404, { error: 'Not found.' });
          throw error;
        }
        res.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream', 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
        return res.end(content);
      }
      if (req.method !== 'GET' || !files[path]) return json(res, 404, { error: 'Not found.' });
      const [file, type] = files[path];
      const content = await readFile(new URL(`./public/${file}`, import.meta.url));
      res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
      res.end(content);
    } catch (error) { if (res.headersSent) res.destroy(error); else json(res, 503, { error: error.message }); }
  });
  return server;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await createApp();
  server.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`RokuWiZ is ready at http://localhost:${PORT}`));
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
}
