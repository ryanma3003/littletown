#!/usr/bin/env node
// Minimal static server for local testing (no dependencies).
//
//   node tools/serve.mjs [dir=dist] [port=8080] [host]
//   HTTPS: TLS_CERT=cert.pem TLS_KEY=key.pem node tools/serve.mjs   (e.g. certificates from mkcert)
//
// http://localhost is a secure context, so the service worker and IndexedDB work without TLS;
// use HTTPS to test from a phone on the local network. Serves application/wasm, honours
// pre-compressed .br/.gz files, and falls back to index.html for app routes.

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'dist');
const port = Number(process.argv[3] || process.env.PORT || 8080);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.woff2': 'font/woff2',
};

function handler(req, res) {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  let file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // Unknown paths without an extension are app routes: serve the shell.
    if (path.extname(rel)) { res.writeHead(404).end('not found'); return; }
    file = path.join(root, 'index.html');
  }
  const ext = path.extname(file);
  const headers = {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    // Development server: always revalidate. Production cache policy lives in deploy/.
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Accept-Encoding',
  };
  if (headers['Content-Type'].startsWith('audio/')) {
    headers['Accept-Ranges'] = 'bytes';
    if (req.headers.range) {
      const size = fs.statSync(file).size;
      const range = /^bytes=(\d*)-(\d*)$/i.exec(req.headers.range.trim());
      const start = range?.[1] ? Number(range[1]) : Math.max(0, size - Number(range?.[2]));
      const end = range?.[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      if (!range || (!range[1] && !range[2]) || !Number.isSafeInteger(start) || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      headers['Content-Length'] = end - start + 1;
      res.writeHead(206, headers);
      if (req.method === 'HEAD') res.end();
      else fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
  }
  const accept = req.headers['accept-encoding'] || '';
  let body = file;
  if (/\bbr\b/.test(accept) && fs.existsSync(file + '.br')) { body = file + '.br'; headers['Content-Encoding'] = 'br'; }
  else if (/\bgzip\b/.test(accept) && fs.existsSync(file + '.gz')) { body = file + '.gz'; headers['Content-Encoding'] = 'gzip'; }
  headers['Content-Length'] = fs.statSync(body).size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(body).pipe(res);
}

const tls = process.env.TLS_CERT && process.env.TLS_KEY;
const server = tls
  ? https.createServer({ cert: fs.readFileSync(process.env.TLS_CERT), key: fs.readFileSync(process.env.TLS_KEY) }, handler)
  : http.createServer(handler);
server.listen(port, process.argv[4], () => console.log(`Little Town on ${tls ? 'https' : 'http'}://localhost:${port}  (serving ${root})`));
