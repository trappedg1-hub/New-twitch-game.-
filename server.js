// Zero-dependency static server for local dev and the Arena live preview.
// The app itself is fully client-side; this only serves files.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    res.writeHead(400).end('bad request');
    return;
  }

  if (urlPath === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    return;
  }

  // Map "/" and any extension-less single-segment path (e.g. "/somechannel")
  // to index.html so channel deep links work.
  const ext = path.extname(urlPath);
  let filePath = path.join(ROOT, urlPath);
  if (urlPath === '/' || !ext) filePath = path.join(ROOT, 'index.html');

  // refuse anything that escapes the root
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(
        '<!doctype html><title>404</title><body style="background:#06040c;color:#e9e4ff;font:600 16px monospace;display:grid;place-items:center;height:100vh;margin:0">404 — <a style="color:#a684ff" href="/">go home</a></body>'
      );
      return;
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(filePath)] || 'application/octet-stream',
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`chat-raids serving ${ROOT} on http://0.0.0.0:${PORT}`);
});
