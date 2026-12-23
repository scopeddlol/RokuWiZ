import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { GoveeLan } from './govee.mjs';
import { Lights, UserError, validateChange, validateIp, validateSubnet } from './lights.mjs';

const PORT = Number(process.env.PORT || 3000);
const list = value => (value || '').split(',').map(item => item.trim()).filter(Boolean);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'; manifest-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

const isLanAddress = hostname => { try { return Boolean(validateIp(hostname)); } catch { return false; } };

/**
 * Block other websites from controlling the devices. Browsers always send
 * Origin on a cross-site POST, so a request without it comes from a tool such
 * as curl or Shortcuts. The scheme may differ from ours when a reverse proxy
 * adds HTTPS in front.
 */
export function isTrustedPost(headers, allowedHosts = []) {
  if (headers.origin === undefined) return [undefined, 'same-origin', 'none'].includes(headers['sec-fetch-site']);
  let origin;
  try { origin = new URL(headers.origin); } catch { return false; }
  if (!['http:', 'https:'].includes(origin.protocol)) return false;
  // Some proxies replace the Host header, so also accept the HTTPS names the user listed.
  return origin.host === headers.host || (origin.protocol === 'https:' && allowedHosts.includes(origin.hostname));
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new UserError('Request too large.', 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const body = await readBody(req, 4096);
  if (!body.length) return {};
  let value;
  try { value = JSON.parse(body); } catch { throw new UserError('Send valid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new UserError('Send a JSON object.');
  return value;
}

export async function createApp({
  dataDir = process.env.DATA_DIR || './data',
  staticDir = process.env.STATIC_DIR || './vendor/roku/web/dist',
  rokuUrl = process.env.ROKU_URL || 'http://127.0.0.1:8000',
  allowedHosts = list(process.env.ALLOWED_HOSTS),
  seedIps = list(process.env.GOVEE_IPS),
  lan = new GoveeLan(),
  checkIp = validateIp,
  autoScan = true,
} = {}) {
  const STATIC_DIR = resolve(staticDir);
  const lights = new Lights({ lan, path: resolve(dataDir, 'lights.json'), checkIp });
  const hasSaved = await lights.load(seedIps);

  const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };

  // Used only when multicast finds nothing: guess the home network from addresses we already know.
  async function likelySubnets(hostname) {
    const addresses = [hostname, ...allowedHosts];
    try { addresses.push((await (await fetch(new URL('/api/config', rokuUrl), { signal: AbortSignal.timeout(1000) })).json()).tv_ip); } catch { /* No TV service. */ }
    const prefixes = addresses.filter(isLanAddress).map(ip => ip.split('.').slice(0, 3).join('.'));
    return [...new Set([...lights.subnets, ...prefixes])].slice(0, 4);
  }

  async function handleLights(req, res, path, hostname) {
    if (path === '/api/lights') {
      if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
      return json(res, 200, await lights.list());
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
    const [id, action, ...extra] = path.slice('/api/lights/'.length).split('/');
    const body = await readJson(req);
    if (extra.length) throw new UserError('Not found.', 404);
    if (!action) {
      if (id === 'scan') return json(res, 200, await lights.scan(body.subnet ? { subnets: [validateSubnet(body.subnet)], sweep: true } : { subnets: await likelySubnets(hostname) }));
      if (id === 'add') return json(res, 200, await lights.add(body.ip));
      const change = validateChange(body);
      return json(res, 200, id === 'all' ? await lights.changeAll(change) : await lights.change(id, change));
    }
    if (action === 'rename') return json(res, 200, await lights.rename(id, body.name));
    if (action === 'forget') return json(res, 200, await lights.forget(id));
    throw new UserError('Not found.', 404);
  }

  // Preserve every upstream Roku endpoint, including icons, discovery and macros.
  // Only this gateway is published; the Python service stays on the Compose network.
  async function proxyToRoku(req, res, url) {
    if (!['GET', 'POST'].includes(req.method)) return json(res, 405, { error: 'Method not allowed.' });
    const body = await readBody(req, 256 * 1024);
    await new Promise((done, reject) => {
      const upstreamUrl = new URL(rokuUrl);
      upstreamUrl.pathname = url.pathname;
      upstreamUrl.search = url.search;
      const upstream = http.request(upstreamUrl, {
        method: req.method,
        headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
      }, response => {
        const cacheable = url.pathname.startsWith('/api/icon/') && response.statusCode === 200;
        res.writeHead(response.statusCode, {
          'Content-Type': response.headers['content-type'] || 'application/json',
          'Cache-Control': (cacheable && response.headers['cache-control']) || 'no-store',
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
  }

  async function serveStatic(req, res, path) {
    let target;
    try { target = resolve(STATIC_DIR, '.' + decodeURIComponent(path === '/' ? '/index.html' : path)); } catch { throw new UserError('Not found.', 404); }
    if (!target.startsWith(STATIC_DIR + sep) || target.includes('\0')) throw new UserError('Not found.', 404);
    const info = await stat(target).catch(() => null);
    if (!info?.isFile()) throw new UserError('Not found.', 404);
    // The build writes compressed copies next to the originals.
    const accepts = list(req.headers['accept-encoding']).filter(item => !/;\s*q=0(\.0*)?$/.test(item)).map(item => item.split(';')[0]);
    let file = target;
    let encoding;
    for (const [name, suffix] of [['br', '.br'], ['gzip', '.gz']]) {
      if (accepts.includes(name) && (await stat(target + suffix).catch(() => null))?.isFile()) { file = target + suffix; encoding = name; break; }
    }
    const etag = `"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}${encoding ? `-${encoding}` : ''}"`;
    const headers = {
      'Content-Type': TYPES[extname(target)] || 'application/octet-stream',
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      ETag: etag,
      Vary: 'Accept-Encoding',
    };
    if (list(req.headers['if-none-match']).some(tag => tag.replace(/^W\//, '') === etag)) { res.writeHead(304, headers); return res.end(); }
    const content = await readFile(file);
    if (encoding) headers['Content-Encoding'] = encoding;
    headers['Content-Length'] = content.length;
    res.writeHead(200, headers);
    res.end(content);
  }

  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', CSP);
      let url;
      try { url = new URL(req.url, `http://${req.headers.host}`); } catch { return json(res, 400, { error: 'Bad request.' }); }
      // Checking the name stops DNS rebinding. A LAN IP can't be rebound, so it needs no listing.
      const { hostname, pathname: path } = url;
      if (!['localhost', '127.0.0.1', ...allowedHosts].includes(hostname) && !isLanAddress(hostname)) return json(res, 403, { error: `Add ${hostname} to ALLOWED_HOSTS to open GoKu at this address.` });
      if (path === '/api/health' && req.method === 'GET') return json(res, 200, { status: 'ok' });
      if (path.startsWith('/api/')) {
        if (req.method === 'POST' && !isTrustedPost(req.headers, allowedHosts)) return json(res, 403, { error: 'Use the controls in this app.' });
        if (path === '/api/lights' || path.startsWith('/api/lights/')) return await handleLights(req, res, path, hostname);
        return await proxyToRoku(req, res, url);
      }
      if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
      await serveStatic(req, res, path);
    } catch (error) {
      if (res.headersSent) res.destroy(error);
      else json(res, error.status || 503, { error: error.message });
    }
  });
  server.on('close', () => lan.close());
  // On first start, pick up the lights that are already on the network.
  if (autoScan) (async () => {
    // The Roku service starts at the same time, and the TV's address tells us which network to search.
    for (let tries = 0; tries < 10; tries++) {
      if (await fetch(new URL('/api/health', rokuUrl), { signal: AbortSignal.timeout(1000) }).then(response => response.ok, () => false)) break;
      await sleep(500);
    }
    await lights.scan({ subnets: await likelySubnets(''), add: !hasSaved });
  })().catch(error => console.error(`Light scan: ${error.message}`));
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await createApp();
  server.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`GoKu is ready at http://localhost:${PORT}`));
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
}
