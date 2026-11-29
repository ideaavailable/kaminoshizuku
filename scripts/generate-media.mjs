// OGP画像 (1200x630) と PWA / Apple Touch アイコン PNG を生成して src/assets/ に保存するスクリプト
// 実行: npm run media
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadAll } from './lib/data.mjs';

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const BROWSER = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!BROWSER) throw new Error('Edge または Chrome が見つかりません');

const { wines, regions, series } = loadAll();
const publishedCount = wines.filter((w) => w.status === 'published').length;
const assetsDir = path.join(ROOT, 'src/assets');
const tmp = mkdtempSync(path.join(tmpdir(), 'shizuku-media-'));

const ogHtml = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,500&family=Noto+Sans+JP:wght@400;500&family=Shippori+Mincho:wght@600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#220911;color:#FAF5EC;font-family:'Noto Sans JP',sans-serif;display:grid;place-items:center;
  background-image:radial-gradient(circle at 82% 24%, rgba(158,36,64,.42), transparent 52%), radial-gradient(rgba(212,175,106,.08) 1px, transparent 1px);
  background-size:100% 100%, 8px 8px}
.frame{width:1124px;height:554px;border:1.5px solid rgba(212,175,106,.55);padding:52px 64px;display:grid;grid-template-columns:1fr auto;align-items:stretch;background:rgba(26,9,14,.55)}
.left{display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:16px}
.mark{width:54px;height:54px;border:1.5px solid #D4AF6A;border-radius:50%;background:#4A1220;display:grid;place-items:center;font-family:'Shippori Mincho',serif;font-size:24px;font-weight:700;color:#F6E5C0}
.btxt{font-family:'Cormorant Garamond',serif;font-size:25px;font-weight:600;letter-spacing:.2em;color:#F8F1E5}
.btxt small{display:block;font-family:'Noto Sans JP',sans-serif;font-size:12px;letter-spacing:.22em;color:#D4AF6A;margin-top:2px}
.eyebrow{font-family:'Cormorant Garamond',serif;font-style:italic;font-size:22px;letter-spacing:.16em;color:#E2BE78;margin-bottom:12px}
h1{font-family:'Shippori Mincho',serif;font-size:62px;line-height:1.28;letter-spacing:.04em;font-weight:700;color:#FFFDF9}
.meta{display:flex;gap:42px;align-items:baseline;border-top:1px solid rgba(212,175,106,.32);padding-top:22px}
.meta b{font-family:'Cormorant Garamond',serif;font-size:44px;font-weight:600;margin-right:8px;color:#E8C988}
.meta span{font-size:14px;color:#D6C6CA;letter-spacing:.08em}
.tate{writing-mode:vertical-rl;font-family:'Shippori Mincho',serif;font-size:20px;letter-spacing:.46em;color:#D4AF6A;border-left:1px solid rgba(212,175,106,.32);padding-left:30px;align-self:center;height:390px}
</style></head><body>
<div class="frame">
  <div class="left">
    <div class="brand"><div class="mark">雫</div><div class="btxt">SHIZUKU ARCHIVES<small>神の雫 ワイン大図鑑</small></div></div>
    <div><p class="eyebrow">Les Gouttes de Dieu — Complete Wine Companion</p><h1>物語が紡いだ、<br>至高の一杯を辿る。</h1></div>
    <div class="meta">
      <div><b>${publishedCount}</b><span>WINES</span></div>
      <div><b>${regions.length}</b><span>TERROIRS</span></div>
      <div><b>${series.length}</b><span>SERIES</span></div>
      <div><span>十二使徒・マリアージュ・ドラマ版網羅</span></div>
    </div>
  </div>
  <div class="tate">一滴に宿る、大地と人の記憶</div>
</div>
</body></html>`;

const iconHtml = (size, maskable) => {
  const pad = maskable ? Math.round(size * 0.14) : 0;
  const rx = maskable ? 0 : Math.round(size * 0.22);
  const r = Math.round((size - pad * 2) * 0.37);
  const fs = Math.round((size - pad * 2) * 0.42);
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@700&display=swap" rel="stylesheet">
<style>*{margin:0}body{width:${size}px;height:${size}px;background:transparent;overflow:hidden}</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${rx}" fill="#3C0E1B"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#D4AF6A" stroke-width="${Math.max(2, Math.round(size * 0.018))}" opacity="0.65"/>
  <text x="${size / 2}" y="${Math.round(size / 2 + fs * 0.35)}" text-anchor="middle" font-family="'Shippori Mincho',serif" font-size="${fs}" font-weight="700" fill="#FAF4E6">雫</text>
</svg></body></html>`;
};

const jobs = [
  { file: 'og.png', w: 1200, h: 630, html: ogHtml },
  { file: 'apple-touch-icon.png', w: 180, h: 180, html: iconHtml(180, false) },
  { file: 'icon-192.png', w: 192, h: 192, html: iconHtml(192, false) },
  { file: 'icon-512.png', w: 512, h: 512, html: iconHtml(512, false) },
  { file: 'icon-maskable-512.png', w: 512, h: 512, html: iconHtml(512, true) },
];

const port = 9450 + Math.floor(Math.random() * 300);
const proc = spawn(BROWSER, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(tmp, 'profile')}`, 'about:blank',
], { stdio: 'ignore' });

let targets;
for (let i = 0; i < 50; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    if (targets.find((t) => t.type === 'page')) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res) => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
await send('Page.enable');

for (const job of jobs) {
  const htmlPath = path.join(tmp, job.file + '.html');
  fs.writeFileSync(htmlPath, job.html);
  await send('Emulation.setDeviceMetricsOverride', { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send('Page.navigate', { url: pathToFileURL(htmlPath).href });
  await new Promise((r) => setTimeout(r, 1800));
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: job.w, height: job.h, scale: 1 },
  });
  const outPath = path.join(assetsDir, job.file);
  fs.writeFileSync(outPath, Buffer.from(shot.result.data, 'base64'));
  console.log(`✅ ${job.file} (${job.w}x${job.h}, ${fs.statSync(outPath).size} bytes)`);
}

try { ws.close(); } catch {}
proc.kill();
