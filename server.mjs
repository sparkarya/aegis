import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { ledger } from './core/local.mjs';
import { handle } from './core/service.mjs';
import { brief } from './core/brief.mjs';
const ledgerFile = process.env.DB_PATH || 'sandbox.sqlite';
const database = ledger(ledgerFile);
const root = resolve('dist');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/lab' || url.pathname === '/api/brief') {
      let n = 0;
      const chunks = [];
      for await (const b of req) {
        n += b.length;
        if (n > 4096) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(b);
      }
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        body: n ? Buffer.concat(chunks) : undefined,
      });
      const response =
        url.pathname === '/api/lab' ? await handle(request, database) : await brief(request, database);
      res
        .writeHead(response.status, Object.fromEntries(response.headers))
        .end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const path = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
    if (!path.startsWith(root + '/') || !['GET', 'HEAD'].includes(req.method)) throw Error();
    const data = await readFile(path);
    res
      .writeHead(200, {
        'Content-Type': mime[extname(path)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      })
      .end(data);
  } catch {
    res.writeHead(404).end('Unavailable');
  }
}).listen(Number(process.env.PORT || 8080), process.env.HOST || '127.0.0.1', () =>
  console.log('AEGIS listening on port ' + (process.env.PORT || 8080)),
);
