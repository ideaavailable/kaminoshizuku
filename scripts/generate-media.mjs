// OGP画像 (1200x630 — Modern Wine Magazine Cover) と PWA アイコン PNG を生成するスクリプト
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
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,700;1,400&family=Cormorant+Garamond:wght@600;700&family=Noto+Sans+JP:wght@500;700&family=Shippori+Mincho:wght@700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#FAF8F4;color:#151215;font-family:'Noto Sans JP',sans-serif;display:flex;flex-direction:column}
.topbar{background:#151215;color:#DFC488;padding:12px 48px;display:flex;justify-content:space-between;font-family:'Cormorant Garamond',serif;font-size:15px;letter-spacing:.26em;text-transform:uppercase}
.spread{flex:1;display:grid;grid-template-columns:1.25fr 0.85fr;border-bottom:6px solid #6E1024}
.left{padding:48px 52px;display:flex;flex-direction:column;justify-content:space-between;border-right:1.5px solid #151215}
.mag-head{font-family:'Bodoni Moda',serif;font-size:34px;font-weight:700;letter-spacing:.08em;border-bottom:2px solid #151215;padding-bottom:14px;display:flex;justify-content:space-between;align-items:baseline;white-space:nowrap}
.mag-head small{font-family:'Noto Sans JP',sans-serif;font-size:14px;letter-spacing:.16em;color:#7D1128;white-space:nowrap}
.kicker{font-family:'Bodoni Moda',serif;font-style:italic;font-size:24px;color:#736870;margin-bottom:8px}
h1{font-family:'Shippori Mincho',serif;font-size:54px;line-height:1.26;font-weight:700;color:#151215}
.stats{display:grid;grid-template-columns:repeat(3,1fr);border-top:1.5px solid #151215;padding-top:18px}
.stats b{font-family:'Bodoni Moda',serif;font-size:40px;display:block;line-height:1;color:#7D1128}
.stats span{font-size:12px;letter-spacing:.14em;color:#5E535B;text-transform:uppercase}
.right{background:linear-gradient(165deg,#240B13 0%,#120A0E 100%);display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:36px 28px 0;position:relative}
.r-tag{position:absolute;top:28px;left:28px;right:28px;border:1px solid rgba(200,162,86,.45);padding:12px 16px;color:#F5ECE0;text-align:center}
.r-tag b{font-family:'Cormorant Garamond',serif;letter-spacing:.22em;font-size:15px;color:#E2C383;display:block}
.r-tag small{font-size:12px;color:#CBBBC0}
</style></head><body>
<div class="topbar"><span>LES GOUTTES DE DIEU — WINE ARCHIVE</span><span>SPECIAL EDITION</span></div>
<div class="spread">
  <div class="left">
    <div class="mag-head"><span>SHIZUKU ARCHIVES</span><small>神の雫 ワイン大図鑑</small></div>
    <div>
      <p class="kicker">The Complete Cuvée &amp; Etiquette Index</p>
      <h1>一本のエチケットから、<br>神の雫の記憶を紐解く。</h1>
    </div>
    <div class="stats">
      <div><b>${publishedCount}</b><span>Archived Cuvées</span></div>
      <div><b>${regions.length}</b><span>World Terroirs</span></div>
      <div><b>${series.length}</b><span>Series &amp; Drama</span></div>
    </div>
  </div>
  <div class="right">
    <div class="r-tag"><b>THE TWELVE APOSTLES &amp; BEYOND</b><small>本編・マリアージュ・deuxième・ドラマ版網羅</small></div>
    <svg width="340" height="390" viewBox="0 0 280 280">
      <g transform="translate(22,42)">
        <path d="M33 8h14v16c0 13 18 24 18 46v168H15V70c0-22 18-33 18-46V8z" fill="#1F281D" stroke="#C8A256" stroke-width="1.5"/>
        <path d="M33 8h14v16c0 4 3 8 6 12H27c3-4 6-8 6-12V8z" fill="#C8A256"/>
        <rect x="21" y="96" width="38" height="54" fill="#F8F2E4" stroke="#C8A256"/>
        <text x="40" y="128" text-anchor="middle" font-family="Georgia" font-size="11" font-weight="bold" fill="#181215">NV</text>
      </g>
      <g transform="translate(100,14)">
        <path d="M34 6h12v22c0 5 15 7 15 18v220H19V46c0-11 15-13 15-18V6z" fill="#420C1A" stroke="#E5C483" stroke-width="1.8"/>
        <rect x="33.5" y="5" width="13" height="19" fill="#9A1934"/>
        <rect x="22" y="78" width="36" height="68" fill="#FCF8EF" stroke="#C8A256"/>
        <rect x="25" y="81" width="30" height="62" fill="none" stroke="#7D1128" stroke-width="0.8"/>
        <text x="40" y="102" text-anchor="middle" font-family="Georgia" font-size="5" fill="#7D1128" letter-spacing="0.5">GRAND VIN</text>
        <text x="40" y="122" text-anchor="middle" font-family="Georgia" font-size="13" font-weight="bold" fill="#181215">1982</text>
      </g>
      <g transform="translate(178,38)">
        <path d="M34 8h12v18c0 12 17 22 17 42v174H17V68c0-20 17-30 17-42V8z" fill="#541022" stroke="#C8A256" stroke-width="1.5"/>
        <rect x="33.5" y="7" width="13" height="16" fill="#7D1128"/>
        <rect x="21" y="94" width="38" height="54" fill="#FAF4E8" stroke="#C8A256"/>
        <text x="40" y="126" text-anchor="middle" font-family="Georgia" font-size="11" font-weight="bold" fill="#181215">2001</text>
      </g>
    </svg>
  </div>
</div>
</body></html>`;

const iconHtml = (size, maskable) => {
  const rx = maskable ? 0 : Math.round(size * 0.08);
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">
<style>*{margin:0}body{width:${size}px;height:${size}px;background:transparent;overflow:hidden}</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${Math.round((rx / size) * 64)}" fill="#141115"/>
  <rect x="5" y="5" width="54" height="54" fill="none" stroke="#C5A059" stroke-width="1.2" opacity="0.75"/>
  <path d="M23 11h6v7c0 3.5 5.5 6.5 5.5 13v21c0 1.2-.9 2-2 2H19.5c-1.1 0-2-.8-2-2V31c0-6.5 5.5-9.5 5.5-13v-7z" fill="#7D1128" stroke="#F4EFE6" stroke-width="1.4"/>
  <rect x="22.5" y="10" width="7" height="3.5" fill="#C5A059"/>
  <rect x="19.5" y="34" width="13" height="11" fill="#F4EFE6"/>
  <path d="M39 24h10l-1 9a4.5 4.5 0 0 1-8 0l-1-9z" fill="#141115" stroke="#F4EFE6" stroke-width="1.4"/>
  <path d="M39.8 29h8.4l-.4 3.8a4.2 4.2 0 0 1-7.6 0L39.8 29z" fill="#9E1B34"/>
  <line x1="44" y1="36.8" x2="44" y2="52.5" stroke="#F4EFE6" stroke-width="1.4"/>
  <line x1="39.5" y1="53" x2="48.5" y2="53" stroke="#F4EFE6" stroke-width="1.5"/>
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
