const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const [dir, port, flag] = process.argv.slice(2);
if (!dir || !port) {
  console.error('usage: node serve.js <dir> <port> [--csp | --csp-wasm]');
  process.exit(2);
}
const root = path.resolve(dir);
const CSP = {
  '--csp': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
  '--csp-wasm': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
}[flag];
if (flag && !CSP) {
  console.error(`unknown option ${flag}`);
  process.exit(2);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');

    const headers = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' };
    if (CSP) headers['Content-Security-Policy'] = CSP;
    const body = fs.readFileSync(file);
    if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      headers['Content-Encoding'] = 'gzip';
      res.writeHead(200, headers).end(zlib.gzipSync(body));
    } else {
      res.writeHead(200, headers).end(body);
    }
  })
  .on('error', (e) => {
    console.error(`cannot listen on port ${port}: ${e.code}`);
    process.exit(1);
  })
  .listen(Number(port), '127.0.0.1', function () {
    const url = `http://localhost:${this.address().port}/`;
    console.log(`serving ${root} on ${url}${CSP ? ` with ${flag}` : ''}`);
  });
