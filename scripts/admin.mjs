// ローカル専用 ワインデータ管理ツール（npm 依存ゼロ）
// 実行: npm run admin  （http://127.0.0.1:8787/）
// セキュリティ設計:
//   - 127.0.0.1 のみバインドし、外部端末からは接続不可
//   - 起動ごとの暗号学的乱数 CSRF トークン ＋ Origin 検証
//   - 保存前に必ず validate() を実行し不整合データの書き込みを遮断
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, WINE_TYPES, PRICE_TIERS, loadAll, validate } from './lib/data.mjs';

const PORT = Number(process.argv[2] || process.env.ADMIN_PORT || 8787);
const TOKEN = crypto.randomBytes(24).toString('hex');
const WINES_PATH = path.join(ROOT, 'src/data/wines.json');
const DIST_DIR = path.join(ROOT, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const ADMIN_CSS = `
*{box-sizing:border-box}
body{margin:0;font-family:"Noto Sans JP",system-ui,sans-serif;background:#F7F3EC;color:#24171A;line-height:1.6}
header{position:sticky;top:0;z-index:10;background:#3C0E1B;color:#FAF5EC;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
header h1{margin:0;font-size:16px;letter-spacing:.06em}
header .actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.layout{display:grid;grid-template-columns:360px 1fr;min-height:calc(100dvh - 58px)}
.sidebar{border-right:1px solid #DFD5C7;background:#FFFEFA;display:flex;flex-direction:column;max-height:calc(100dvh - 58px)}
.side-top{padding:14px;border-bottom:1px solid #DFD5C7;display:flex;flex-direction:column;gap:8px}
.list{overflow-y:auto;flex:1}
.item{width:100%;text-align:left;padding:11px 14px;border:0;border-bottom:1px solid #EFE8DC;background:transparent;cursor:pointer;font:inherit;display:flex;justify-content:space-between;align-items:center;gap:8px}
.item:hover{background:#F7F3EC}
.item.active{background:#F7E8EC;font-weight:700}
.item small{color:#746066;font-size:11.5px;display:block}
.badge{font-size:10.5px;padding:2px 8px;border-radius:99px;background:#EFE8DC;color:#4A353B;flex-shrink:0}
.badge.hidden{background:#E5E7EB;color:#4B5563}
.main{padding:26px 32px;max-width:860px}
.card{background:#FFFEFA;border:1px solid #DFD5C7;border-radius:12px;padding:22px;margin-bottom:22px}
.card h2{margin:0 0 16px;font-size:18px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
label{display:block;font-size:12px;font-weight:700;color:#746066;margin:12px 0 4px}
input,select,textarea{width:100%;padding:9px 11px;border:1px solid #C4B5A2;border-radius:6px;font:inherit;font-size:14px;background:#fff;color:#24171A}
textarea{min-height:76px;resize:vertical}
.checks{display:flex;flex-wrap:wrap;gap:10px;margin-top:4px}
.checks label{margin:0;font-weight:500;color:#24171A;display:inline-flex;align-items:center;gap:5px;font-size:13px}
.checks input{width:auto}
.btn{padding:9px 16px;border-radius:6px;border:1px solid #5B1627;background:#5B1627;color:#FCF9F2;font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
.btn.sec{background:#FFFEFA;color:#24171A;border-color:#C4B5A2}
.btn.acc{background:#2D6A4F;border-color:#2D6A4F;color:#fff}
.form-foot{margin-top:18px;display:flex;gap:10px}
.status-msg{padding:10px 14px;border-radius:8px;margin-bottom:16px;font-size:13.5px}
.status-msg.ok{background:#E6F2EC;color:#1B4332}
.status-msg.err{background:#FDECE9;color:#991B1B;white-space:pre-wrap}
@media(max-width:860px){.layout{grid-template-columns:1fr}.sidebar{max-height:320px}.row,.row3{grid-template-columns:1fr}}
`;

const ADMIN_HTML = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'">
<title>SHIZUKU ARCHIVES 管理ツール（ローカル専用）</title>
<link rel="icon" href="/preview/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/admin.css">
<script src="/admin.js" defer></script>
</head><body data-token="${TOKEN}">
<header>
  <h1>🍷 SHIZUKU ARCHIVES ワイン管理ツール（127.0.0.1 専用）</h1>
  <div class="actions">
    <button class="btn sec" type="button" id="btn-new">＋ 新しいワインを追加</button>
    <button class="btn acc" type="button" id="btn-build">サイトを再ビルド</button>
    <a class="btn sec" href="/preview/" target="_blank" rel="noopener">プレビューを開く ↗</a>
  </div>
</header>
<div class="layout">
  <aside class="sidebar">
    <div class="side-top">
      <input type="search" id="q" placeholder="銘柄・生産者・巻数・IDで検索">
      <select id="f-region"><option value="">全産地エリア</option></select>
      <small id="count-label"></small>
    </div>
    <div class="list" id="wine-list"></div>
  </aside>
  <main class="main">
    <div id="msg" hidden></div>
    <form class="card" id="wine-form">
      <h2 id="form-title">ワインを編集</h2>
      <div class="row3">
        <div><label for="f_id">ID（自動採番）</label><input id="f_id" name="id" readonly></div>
        <div><label for="f_status">公開状態</label>
          <select id="f_status" name="status">
            <option value="published">published（公開中）</option>
            <option value="hidden">hidden（下書き・非表示）</option>
          </select>
        </div>
        <div><label for="f_vintage">作中ヴィンテージ</label><input id="f_vintage" name="vintage" placeholder="例: 2001 / NV"></div>
      </div>
      <div class="row">
        <div><label for="f_name">日本語銘柄名（必須）</label><input id="f_name" name="name" required></div>
        <div><label for="f_nameOriginal">原語名称（仏・伊・英）</label><input id="f_nameOriginal" name="nameOriginal"></div>
      </div>
      <div class="row">
        <div><label for="f_producer">生産者名（必須）</label><input id="f_producer" name="producer" required></div>
        <div><label for="f_searchKeyword">通販検索キーワード</label><input id="f_searchKeyword" name="searchKeyword" placeholder="例: シャトー モン ペラ 赤"></div>
      </div>
      <div class="row3">
        <div><label for="f_type">タイプ</label><select id="f_type" name="type"></select></div>
        <div><label for="f_regionSlug">産地エリア</label><select id="f_regionSlug" name="regionSlug"></select></div>
        <div><label for="f_priceTier">価格帯区分</label><select id="f_priceTier" name="priceTier"></select></div>
      </div>
      <div class="row">
        <div><label for="f_appellation">詳細産地・AOC/DOCG</label><input id="f_appellation" name="appellation"></div>
        <div><label for="f_priceEstimate">参考価格テキスト</label><input id="f_priceEstimate" name="priceEstimate" placeholder="例: 約3,000円〜4,500円"></div>
      </div>
      <label>登場シリーズ（1つ以上選択）</label>
      <div class="checks" id="f_series"></div>
      <div class="row3">
        <div><label for="f_volumeInfo">登場巻・話数表記</label><input id="f_volumeInfo" name="volumeInfo" placeholder="例: 神の雫 第6巻"></div>
        <div><label for="f_volumeNum">並び順用巻数数値</label><input id="f_volumeNum" name="volumeNum" type="number" value="1"></div>
        <div><label for="f_apostleLabel">特別バッジ表示（任意）</label><input id="f_apostleLabel" name="apostleLabel" placeholder="例: 第一の使徒"></div>
      </div>
      <div class="row">
        <div><label for="f_apostleRank">使徒コード（任意: 1〜12, kami, kami-drama, trial-1等）</label><input id="f_apostleRank" name="apostleRank"></div>
        <div><label for="f_grapes">ブドウ品種（カンマ区切り）</label><input id="f_grapes" name="grapes" placeholder="ピノ・ノワール 100%"></div>
      </div>
      <label for="f_motif">作中の象徴モチーフ・詩的イメージ</label>
      <input id="f_motif" name="motif">
      <label for="f_storySummary">登場背景・ストーリー解説</label>
      <textarea id="f_storySummary" name="storySummary"></textarea>
      <label for="f_tastingNotes">香り・味わいの特徴</label>
      <textarea id="f_tastingNotes" name="tastingNotes"></textarea>
      <label for="f_mariage">マリアージュ（料理との相性）</label>
      <input id="f_mariage" name="mariage">
      <div class="row">
        <div><label for="f_tags">タグ（カンマ区切り）</label><input id="f_tags" name="tags"></div>
        <div><label for="f_officialUrl">公式サイトURL（任意）</label><input id="f_officialUrl" name="officialUrl" type="url"></div>
      </div>
      <div class="form-foot">
        <button class="btn" type="submit">このワインを保存する</button>
      </div>
    </form>
  </main>
</div>
</body></html>`;

const ADMIN_JS = `
(function () {
  var token = document.body.getAttribute('data-token');
  var state = { wines: [], regions: [], series: [], types: {}, prices: {}, currentId: null };
  var listEl = document.getElementById('wine-list');
  var form = document.getElementById('wine-form');
  var msgEl = document.getElementById('msg');
  var qEl = document.getElementById('q');
  var fRegion = document.getElementById('f-region');

  function showMsg(text, ok) {
    msgEl.hidden = false;
    msgEl.className = 'status-msg ' + (ok ? 'ok' : 'err');
    msgEl.textContent = text;
  }

  function api(url, method, body) {
    return fetch(url, {
      method: method || 'GET',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; }); });
  }

  function renderList() {
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    var q = (qEl.value || '').toLowerCase();
    var reg = fRegion.value;
    var filtered = state.wines.filter(function (w) {
      if (reg && w.regionSlug !== reg) return false;
      if (q && (w.id + ' ' + w.name + ' ' + w.producer + ' ' + w.volumeInfo).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    document.getElementById('count-label').textContent = filtered.length + ' / ' + state.wines.length + ' 銘柄';
    filtered.forEach(function (w) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item' + (w.id === state.currentId ? ' active' : '');
      var div = document.createElement('div');
      var strong = document.createElement('div');
      strong.textContent = '#' + w.id + ' ' + w.name + ' (' + w.vintage + ')';
      var sm = document.createElement('small');
      sm.textContent = w.producer + ' / ' + w.volumeInfo;
      div.appendChild(strong);
      div.appendChild(sm);
      var b = document.createElement('span');
      b.className = 'badge ' + (w.status === 'hidden' ? 'hidden' : '');
      b.textContent = w.apostleLabel || w.status;
      btn.appendChild(div);
      btn.appendChild(b);
      btn.addEventListener('click', function () { selectWine(w.id); });
      listEl.appendChild(btn);
    });
  }

  function selectWine(id) {
    state.currentId = id;
    var w = state.wines.find(function (x) { return x.id === id; });
    if (!w) return;
    document.getElementById('form-title').textContent = 'ワインを編集 (#' + w.id + ')';
    ['id', 'status', 'vintage', 'name', 'nameOriginal', 'producer', 'searchKeyword', 'type', 'regionSlug', 'priceTier',
     'appellation', 'priceEstimate', 'volumeInfo', 'volumeNum', 'apostleLabel', 'motif', 'storySummary', 'tastingNotes', 'mariage', 'officialUrl'
    ].forEach(function (k) {
      var el = document.getElementById('f_' + k);
      if (el) el.value = w[k] == null ? '' : w[k];
    });
    document.getElementById('f_apostleRank').value = w.apostleRank || '';
    document.getElementById('f_grapes').value = (w.grapes || []).join(', ');
    document.getElementById('f_tags').value = (w.tags || []).join(', ');
    document.querySelectorAll('#f_series input').forEach(function (cb) {
      cb.checked = (w.series || []).indexOf(cb.value) !== -1;
    });
    renderList();
  }

  function startNew() {
    var nextId = state.wines.reduce(function (m, w) { return Math.max(m, w.id); }, 0) + 1;
    state.currentId = nextId;
    document.getElementById('form-title').textContent = '新しいワインを追加 (#' + nextId + ')';
    form.reset();
    document.getElementById('f_id').value = nextId;
    document.getElementById('f_status').value = 'published';
    document.getElementById('f_type').value = 'red';
    document.getElementById('f_regionSlug').value = state.regions[0].slug;
    document.getElementById('f_priceTier').value = 'mid';
    document.getElementById('f_volumeNum').value = '1';
    var firstCb = document.querySelector('#f_series input');
    if (firstCb) firstCb.checked = true;
    renderList();
  }

  api('/api/init').then(function (d) {
    state.wines = d.wines; state.regions = d.regions; state.series = d.series;
    d.regions.forEach(function (r) {
      var o1 = new Option(r.country + '：' + r.name, r.slug);
      var o2 = new Option(r.country + '：' + r.name, r.slug);
      fRegion.add(o1);
      document.getElementById('f_regionSlug').add(o2);
    });
    Object.keys(d.types).forEach(function (k) {
      document.getElementById('f_type').add(new Option(d.types[k].label, k));
    });
    Object.keys(d.prices).forEach(function (k) {
      document.getElementById('f_priceTier').add(new Option(d.prices[k].label, k));
    });
    var sWrap = document.getElementById('f_series');
    d.series.forEach(function (s) {
      var lb = document.createElement('label');
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = s.id;
      lb.appendChild(cb); lb.appendChild(document.createTextNode(s.shortName));
      sWrap.appendChild(lb);
    });
    if (state.wines.length) selectWine(state.wines[0].id);
  });

  qEl.addEventListener('input', renderList);
  fRegion.addEventListener('change', renderList);
  document.getElementById('btn-new').addEventListener('click', startNew);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var seriesSel = [];
    document.querySelectorAll('#f_series input:checked').forEach(function (cb) { seriesSel.push(cb.value); });
    var payload = {
      id: Number(document.getElementById('f_id').value),
      status: document.getElementById('f_status').value,
      name: document.getElementById('f_name').value.trim(),
      nameOriginal: document.getElementById('f_nameOriginal').value.trim(),
      producer: document.getElementById('f_producer').value.trim(),
      vintage: document.getElementById('f_vintage').value.trim() || 'NV',
      type: document.getElementById('f_type').value,
      regionSlug: document.getElementById('f_regionSlug').value,
      appellation: document.getElementById('f_appellation').value.trim(),
      grapes: document.getElementById('f_grapes').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      priceTier: document.getElementById('f_priceTier').value,
      priceEstimate: document.getElementById('f_priceEstimate').value.trim(),
      series: seriesSel,
      volumeInfo: document.getElementById('f_volumeInfo').value.trim(),
      volumeNum: Number(document.getElementById('f_volumeNum').value) || 1,
      apostleRank: document.getElementById('f_apostleRank').value.trim() || null,
      apostleLabel: document.getElementById('f_apostleLabel').value.trim(),
      motif: document.getElementById('f_motif').value.trim(),
      storySummary: document.getElementById('f_storySummary').value.trim(),
      tastingNotes: document.getElementById('f_tastingNotes').value.trim(),
      mariage: document.getElementById('f_mariage').value.trim(),
      searchKeyword: document.getElementById('f_searchKeyword').value.trim(),
      tags: document.getElementById('f_tags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      officialUrl: document.getElementById('f_officialUrl').value.trim(),
      addedAt: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10),
    };
    api('/api/save', 'POST', payload).then(function (r) {
      state.wines = r.wines;
      selectWine(payload.id);
      showMsg('保存しました（右上の「サイトを再ビルド」で公開ページに反映されます）', true);
    }).catch(function (err) { showMsg(err.message, false); });
  });

  document.getElementById('btn-build').addEventListener('click', function () {
    showMsg('ビルド実行中...', true);
    api('/api/build', 'POST', {}).then(function (r) {
      showMsg(r.output || 'ビルド完了！', true);
    }).catch(function (err) { showMsg(err.message, false); });
  });
})();
`;

function checkSecurity(req, res) {
  const origin = req.headers.origin;
  if (origin && origin !== `http://127.0.0.1:${PORT}` && origin !== `http://localhost:${PORT}`) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '不正な Origin が拒否されました' }));
    return false;
  }
  if (req.headers['x-csrf-token'] !== TOKEN) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'CSRF トークンが無効です' }));
    return false;
  }
  return true;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = decodeURIComponent(url.pathname);

  if (req.method === 'GET' && p === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(ADMIN_HTML);
    return;
  }
  if (req.method === 'GET' && p === '/admin.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    res.end(ADMIN_CSS);
    return;
  }
  if (req.method === 'GET' && p === '/admin.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end(ADMIN_JS);
    return;
  }
  if (req.method === 'GET' && p === '/api/init') {
    if (!checkSecurity(req, res)) return;
    const d = loadAll();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ...d, types: WINE_TYPES, prices: PRICE_TIERS }));
    return;
  }
  if (req.method === 'POST' && p === '/api/save') {
    if (!checkSecurity(req, res)) return;
    let rawBody = '';
    req.on('data', (chunk) => { rawBody += chunk; if (rawBody.length > 512000) req.destroy(); });
    req.on('end', () => {
      try {
        const item = JSON.parse(rawBody);
        const d = loadAll();
        const idx = d.wines.findIndex((w) => w.id === item.id);
        if (idx >= 0) {
          item.addedAt = d.wines[idx].addedAt || item.addedAt;
          d.wines[idx] = item;
        } else {
          d.wines.push(item);
        }
        d.wines.sort((a, b) => a.id - b.id);
        const check = validate(d);
        if (check.errors.length) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: check.errors.join('\n') }));
          return;
        }
        fs.writeFileSync(WINES_PATH, JSON.stringify(d.wines, null, 2) + '\n');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, wines: d.wines }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: String(e.message || e) }));
      }
    });
    return;
  }
  if (req.method === 'POST' && p === '/api/build') {
    if (!checkSecurity(req, res)) return;
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build.mjs')], { cwd: ROOT, encoding: 'utf8' });
    if (r.status !== 0) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: r.stderr || r.stdout || 'Build failed' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, output: r.stdout.trim() }));
    return;
  }

  if (p.startsWith('/preview')) {
    if (p === '/preview') {
      res.writeHead(301, { Location: '/preview/' });
      res.end();
      return;
    }
    const rel = p.slice('/preview/'.length);
    let target = path.resolve(DIST_DIR, rel);
    if (!target.startsWith(DIST_DIR)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(fs.readFileSync(target));
      return;
    }
  }

  res.writeHead(404);
  res.end('Not Found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`🍷 管理ツール起動: http://127.0.0.1:${PORT}/ （このPC内からのみアクセス可能）`);
});
