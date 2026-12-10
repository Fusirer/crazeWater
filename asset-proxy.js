// Local mirror for the game's remote asset CDN.
//
// The DevTools downloader fails against the real CDN
// (downloadFile:fail createDownloadTask:fail TypeError: Failed to fetch), which
// leaves hero-model / battle bundles half-cached. Pointing `assets.server` in
// src/settings.*.json at this proxy lets the client download over plain
// localhost HTTP; we forward to the real CDN and keep a disk cache so repeat
// loads are instant.
//
// Bundle configs are served gzip-compressed, so the cache stores the original
// bytes together with the headers (content-type / content-encoding). Replaying
// a cached body without Content-Encoding makes the engine parse gzip bytes as
// JSON, the bundle mount fails and loadDir returns undefined (battle loading
// screen stuck).
//
// usage: node asset-proxy.js        (listens on 127.0.0.1:10104)
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ORIGIN = 'https://dhyaoj-cdn.khlgamen.com';
const PORT = Number(process.env.ASSET_PROXY_PORT || 10104);
const CACHE_DIR = path.join(__dirname, 'asset-cache');

fs.mkdirSync(CACHE_DIR, { recursive: true });

// Keep the mirror bounded: delete the oldest entries once the directory grows
// past ASSET_CACHE_MAX_MB (default 512MiB). This is disk-only; the DevTools
// simulator heap is a separate problem handled by the client release hooks.
function pruneCache(maxBytes) {
  let entries;
  try { entries = fs.readdirSync(CACHE_DIR); } catch { return; }
  const files = [];
  let total = 0;
  for (const name of entries) {
    const p = path.join(CACHE_DIR, name);
    try {
      const st = fs.statSync(p);
      if (!st.isFile()) continue;
      files.push({ p, size: st.size, mtime: st.mtimeMs });
      total += st.size;
    } catch { /* ignore */ }
  }
  if (total <= maxBytes) return;
  files.sort((a, b) => a.mtime - b.mtime);
  let removed = 0;
  for (const f of files) {
    if (total <= maxBytes) break;
    try { fs.unlinkSync(f.p); total -= f.size; removed += 1; } catch { /* ignore */ }
  }
  console.log('[asset-proxy] pruned %d cache files (%dMiB left)', removed, Math.round(total / 1048576));
}
pruneCache(Number(process.env.ASSET_CACHE_MAX_MB || 512) * 1048576);
setInterval(() => pruneCache(Number(process.env.ASSET_CACHE_MAX_MB || 512) * 1048576), 30 * 60 * 1000).unref();


function cacheBase(urlPath) {
  return path.join(CACHE_DIR, crypto.createHash('sha1').update(urlPath).digest('hex'));
}
function bodyPath(b) { return b + '.body'; }
function metaPath(b) { return b + '.meta.json'; }

const REPLAY_HEADERS = ['content-type', 'content-encoding', 'cache-control', 'etag', 'last-modified'];

function send(res, status, headers, body) {
  const h = Object.assign({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': '*',
  }, headers || {});
  res.writeHead(status, h);
  res.end(body);
}

function readCached(urlPath, req) {
  const base = cacheBase(urlPath);
  if (req.headers.range) return null;
  let meta;
  try { meta = JSON.parse(fs.readFileSync(metaPath(base), 'utf8')); } catch { return null; }
  let body;
  try { body = fs.readFileSync(bodyPath(base)); } catch { return null; }
  return { meta, body };
}

function writeCached(urlPath, headers, body) {
  const base = cacheBase(urlPath);
  const keep = {};
  for (const k of REPLAY_HEADERS) if (headers[k] != null) keep[k] = headers[k];
  keep['content-length'] = body.length;
  try {
    fs.writeFileSync(bodyPath(base), body);
    fs.writeFileSync(metaPath(base), JSON.stringify({ headers: keep }));
  } catch { /* cache is best-effort */ }
}

function fetchUpstream(urlPath, req, res) {
  const url = ORIGIN + urlPath;
  const headers = { 'User-Agent': 'Mozilla/5.0' };
  if (req.headers.range) headers.Range = req.headers.range;
  https.get(url, { headers }, (up) => {
    if (up.statusCode >= 400) {
      console.warn('[asset-proxy] %d %s', up.statusCode, urlPath);
      send(res, up.statusCode, { 'Content-Type': 'text/plain' }, 'upstream ' + up.statusCode);
      up.resume();
      return;
    }
    const chunks = [];
    up.on('data', (c) => chunks.push(c));
    up.on('end', () => {
      const body = Buffer.concat(chunks);
      if (up.statusCode === 200) writeCached(urlPath, up.headers, body);
      console.log('[asset-proxy] %d %dB %s%s', up.statusCode, body.length, urlPath,
        up.headers['content-encoding'] ? ' (' + up.headers['content-encoding'] + ')' : '');
      const out = Object.assign({}, up.headers);
      delete out['transfer-encoding'];
      delete out.connection;
      send(res, up.statusCode, out, body);
    });
  }).on('error', (e) => {
    console.warn('[asset-proxy] %s failed: %s', urlPath, e.message);
    send(res, 502, { 'Content-Type': 'text/plain' }, e.message);
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {}, '');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, {}, 'method not allowed');
  const urlPath = req.url || '/';

  const hit = readCached(urlPath, req);
  if (hit) {
    console.log('[asset-proxy] 200 %dB %s (cache)', hit.body.length, urlPath);
    return send(res, 200, hit.meta.headers || {}, req.method === 'HEAD' ? undefined : hit.body);
  }
  fetchUpstream(urlPath, req, res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('[asset-proxy] http://127.0.0.1:%d -> %s (cache %s)', PORT, ORIGIN, CACHE_DIR);
});
