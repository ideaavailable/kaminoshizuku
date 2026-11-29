// ローカル確認用HTTPサーバー（npm 依存ゼロ）
// GitHub Pages と同じ `/kaminoshizuku/` パスと `/` の両方で dist/ を配信する
// 実行: npm run preview  （または node scripts/serve.mjs [port]）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/data.mjs';

const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const PREFIX = '/kaminoshizuku';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === PREFIX) {
    res.writeHead(301, { Location: PREFIX + '/' });
    res.end();
    return;
  }
  if (pathname.startsWith(PREFIX + '/')) pathname = pathname.slice(PREFIX.length);

  const safeRel = pathname.replace(/^\/+/, '');
  let target = path.resolve(DIST, safeRel);
  if (!target.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    if (!url.pathname.endsWith('/')) {
      res.writeHead(301, { Location: url.pathname + '/' + url.search });
      res.end();
      return;
    }
    target = path.join(target, 'index.html');
  }

  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    const fallback = path.join(DIST, '404.html');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.existsSync(fallback) ? fs.readFileSync(fallback) : 'Not Found');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(fs.readFileSync(target));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`🍷 プレビューサーバー起動: http://127.0.0.1:${PORT}${PREFIX}/`);
});
