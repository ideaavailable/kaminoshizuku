// SHIZUKU ARCHIVES 静的サイトビルダー（npm 依存ゼロ）
// 実行: node scripts/build.mjs   → dist/ 出力 ＆ リポジトリ直下へ同期
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, WINE_TYPES, PRICE_TIERS, loadAll, validate } from './lib/data.mjs';
import { html, raw, safeHref, buildShopLinks, icon } from './lib/html.mjs';

const DIST = path.join(ROOT, 'dist');
const SRC = path.join(ROOT, 'src');

// ─── データ読み込みと検証 ─────────────────────────────
const data = loadAll();
const { errors, warnings } = validate(data);
if (errors.length) {
  errors.forEach((e) => console.error('❌ ' + e));
  console.error('\nデータにエラーがあるためビルドを中止しました。');
  process.exit(1);
}
if (warnings.length) {
  console.log(`⚠️  注意点 ${warnings.length} 件（node scripts/validate.mjs で確認可能）`);
}

const { config, series, regions } = data;
const BUILD_DATE = process.env.BUILD_DATE || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const SITE_URL = config.siteUrl.endsWith('/') ? config.siteUrl : config.siteUrl + '/';
const BASE_PATH = new URL(SITE_URL).pathname;
const YEAR = BUILD_DATE.slice(0, 4);
const fmtDate = (d) => d.replaceAll('-', '.');

const regionBySlug = new Map(regions.map((r) => [r.slug, r]));
const seriesById = new Map(series.map((s) => [s.id, s]));

const wines = data.wines
  .filter((w) => w.status === 'published')
  .sort((a, b) => a.id - b.id);

const winesInRegion = (slug) => wines.filter((w) => w.regionSlug === slug);
const winesInSeries = (sid) => wines.filter((w) => w.series.includes(sid));
const apostleWines = wines.filter((w) => w.apostleRank && (/^\d+$/.test(w.apostleRank) || w.apostleRank.startsWith('kami')));
const twelveApostles = wines
  .filter((w) => /^\d+$/.test(w.apostleRank || ''))
  .sort((a, b) => Number(a.apostleRank) - Number(b.apostleRank));
const kamiWines = wines.filter((w) => (w.apostleRank || '').startsWith('kami'));
const trialWines = wines.filter((w) => (w.apostleRank || '').startsWith('trial-'));
const budgetWines = wines.filter((w) => w.priceTier === 'budget');

// ─── 出力準備（Windows OneDrive 下での fs.rmSync 回避のため手動走査）───
function cleanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) { cleanDir(p); fs.rmdirSync(p); }
    else fs.unlinkSync(p);
  }
}
cleanDir(DIST);
fs.mkdirSync(DIST, { recursive: true });

const pages = [];
function write(rel, content, { sitemap = true, lastmod = '' } = {}) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, String(content));
  if (sitemap && rel.endsWith('index.html')) {
    pages.push({ loc: SITE_URL + rel.replace(/index\.html$/, ''), lastmod });
  }
}

function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, ent.name);
    const b = path.join(to, ent.name);
    if (ent.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}
copyDir(path.join(SRC, 'assets'), path.join(DIST, 'assets'));

const assetHash = {};
for (const rel of ['css/site.css', 'js/theme.js', 'js/site.js', 'js/wines.js', 'js/map.js']) {
  const full = path.join(DIST, 'assets', rel);
  if (fs.existsSync(full)) {
    assetHash[rel] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex').slice(0, 10);
  }
}
const asset = (base, rel) => `${base}assets/${rel}${assetHash[rel] ? '?v=' + assetHash[rel] : ''}`;

// ─── 共通レイアウト ───────────────────────────────────
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400;1,600&family=Noto+Sans+JP:wght@400;500;700&family=Shippori+Mincho:wght@500;700&display=swap';

const jsonLd = (obj) => raw(`<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`);

function layout(rel, { title, description, body, current = '', ld = [], scripts = [], noindex = false, absoluteBase = false, ogType = 'website' }) {
  const depth = rel.split('/').length - 1;
  const base = absoluteBase ? BASE_PATH : depth ? '../'.repeat(depth) : './';
  const url = SITE_URL + rel.replace(/index\.html$/, '');
  const fullTitle = rel === 'index.html' ? `${config.siteName} | ${config.siteNameJa} — ${config.tagline}` : `${title} | ${config.siteNameJa}`;
  const nav = [
    ['wines', '全ワイン検索', 'wines/'],
    ['apostles', '十二使徒＆神の雫', 'apostles/'],
    ['regions', '産地マップ', 'regions/'],
    ['series', '全シリーズ', 'series/'],
    ['about', 'About', 'about/'],
  ];

  return '<!DOCTYPE html>\n' + html`<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${fullTitle}</title>
<meta name="description" content="${description}">
${noindex ? raw('<meta name="robots" content="noindex">') : html`<link rel="canonical" href="${url}">`}
<meta property="og:site_name" content="${config.siteName} | ${config.siteNameJa}">
<meta property="og:title" content="${fullTitle}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="${ogType}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE_URL}assets/og.png">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F7F3EC" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#151012" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${base}assets/apple-touch-icon.png">
<link rel="manifest" href="${base}manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${asset(base, 'css/site.css')}">
<script src="${asset(base, 'js/theme.js')}"></script>
<script src="${asset(base, 'js/site.js')}" defer></script>
${scripts.map((s) => html`<script src="${asset(base, s)}" defer></script>`)}
${ld.map(jsonLd)}
</head>
<body data-base="${base}">
<a class="skip-link" href="#main">本文へスキップ</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="logo" href="${base}" aria-label="${config.siteName} トップへ">
      <span class="logo-mark" aria-hidden="true">雫</span>
      <span class="logo-text">${config.siteName}<small>${config.siteNameJa}</small></span>
    </a>
    <nav class="site-nav" id="site-nav" aria-label="メインメニュー">
      ${nav.map(([key, label, href]) => html`<a href="${base}${href}"${current === key ? raw(' aria-current="page"') : ''}>${label}</a>`)}
    </nav>
    <div class="header-actions">
      <a class="icon-btn" href="${base}wines/?preset=fav" aria-label="お気に入りワイン一覧">${icon('heart')}<span class="fav-count" data-fav-count hidden>0</span></a>
      <button class="icon-btn" type="button" data-theme-toggle aria-label="表示テーマを切り替え">${icon('moon', 'icon i-moon')}${icon('sun', 'icon i-sun')}</button>
      <button class="icon-btn menu-btn" type="button" data-menu-toggle aria-controls="site-nav" aria-expanded="false" aria-label="メニューを開く">${icon('menu', 'icon i-menu')}${icon('x', 'icon i-close')}</button>
    </div>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div class="footer-brand">
      <a class="logo" href="${base}"><span class="logo-mark" aria-hidden="true">雫</span><span class="logo-text">${config.siteName}<small>${config.siteNameJa}</small></span></a>
      <p>漫画『神の雫』全シリーズおよび実写ドラマに登場するワインを体系的に記録・解説する非公式ファン・アーカイブ図鑑です。</p>
      <p><strong>※20歳未満の飲酒は法律で禁止されています。</strong></p>
    </div>
    <nav class="footer-nav" aria-label="フッターメニュー">
      <a href="${base}wines/">全ワイン検索</a>
      <a href="${base}apostles/">十二使徒＆神の雫</a>
      <a href="${base}regions/">世界の産地マップ</a>
      <a href="${base}series/">全シリーズ解説</a>
      <a href="${base}about/">About・免責事項</a>
      <a href="${base}privacy/">プライバシーポリシー</a>
    </nav>
  </div>
  <div class="wrap footer-bottom">
    <span>&copy; ${YEAR} ${config.siteName} (${wines.length} Wines Archived)</span>
    <span>最終更新 ${fmtDate(BUILD_DATE)}</span>
  </div>
</footer>
<div class="toast" role="status" aria-live="polite" data-toast></div>
</body>
</html>
`;
}

// ─── 共通UI部品 ───────────────────────────────────────
const crumbs = (base, items) => html`<nav class="breadcrumb wrap" aria-label="パンくずリスト"><ol>
  <li><a href="${base}">ホーム</a></li>
  ${items.map(([label, href]) => (href ? html`<li><a href="${base}${href}">${label}</a></li>` : html`<li aria-current="page">${label}</li>`))}
</ol></nav>`;

const crumbsLd = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [['ホーム', ''], ...items].map(([name, href], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    ...(href !== null ? { item: SITE_URL + (href || '') } : {}),
  })),
});

const pageHead = (eyebrow, title, lead) => html`<header class="page-head wrap">
  <p class="eyebrow">${eyebrow}</p>
  <h1 class="page-title">${title}</h1>
  ${lead ? html`<p class="lead">${lead}</p>` : ''}
</header>`;

function wineCard(w, base) {
  const r = regionBySlug.get(w.regionSlug);
  const t = WINE_TYPES[w.type];
  const p = PRICE_TIERS[w.priceTier];
  const isSpecial = Boolean(w.apostleRank);
  const searchBlob = [
    w.name, w.nameOriginal, w.producer, w.vintage, w.appellation,
    r.name, r.country, t.label, w.volumeInfo, w.apostleLabel,
    w.motif, w.mariage, ...w.grapes, ...w.tags,
    ...w.series.map((sid) => seriesById.get(sid)?.name || ''),
  ].join(' ').toLowerCase();

  return html`<article class="wine-card${isSpecial ? ' is-apostle' : ''}"
    data-wine
    data-id="${w.id}"
    data-type="${w.type}"
    data-region="${w.regionSlug}"
    data-price="${w.priceTier}"
    data-price-rank="${p.rank}"
    data-series="${w.series.join(',')}"
    data-vol="${w.volumeNum}"
    data-apostle="${w.apostleRank ? '1' : '0'}"
    data-vintage="${/^\d{4}$/.test(w.vintage) ? w.vintage : '9999'}"
    data-name="${w.name}"
    data-search="${searchBlob}">
    <a class="card-link" href="${base}wine/${w.id}/">
      <div class="card-top">
        <div class="badges">
          <span class="pill type-${w.type}">${t.short}</span>
          ${w.apostleLabel ? html`<span class="pill pill-apostle">${icon('crown', 'icon sm')}${w.apostleLabel}</span>` : ''}
          ${!w.apostleLabel && w.priceTier === 'budget' ? html`<span class="pill pill-budget">安旨名作</span>` : ''}
        </div>
        <span class="card-vintage">${w.vintage}</span>
      </div>
      <span class="card-region">${r.country} · ${r.name}</span>
      <h3 class="card-title">${w.name}</h3>
      <span class="card-orig">${w.nameOriginal}</span>
      <p class="card-producer">${w.producer}</p>
      ${w.motif ? html`<p class="card-motif">“${w.motif}”</p>` : ''}
      <span class="card-vol">${icon('book-open', 'icon sm')}${w.volumeInfo}</span>
    </a>
    <div class="card-foot">
      <span class="card-price">${p.short}</span>
      <div class="card-actions">
        <span class="tasted-mark" data-tasted-mark hidden>${icon('circle-check', 'icon sm')}飲んだ</span>
        <button class="fav-btn" type="button" data-fav="${w.id}" aria-pressed="false" aria-label="${w.name} をお気に入りに追加">${icon('heart')}</button>
      </div>
    </div>
  </article>`;
}

// ─── インタラクティブ世界＆欧州ワイン産地マップ SVG ────────
const EU_LABEL_OFFSET = {
  champagne: { dx: 0, dy: -16, anchor: 'middle' },
  bourgogne: { dx: -14, dy: 4, anchor: 'end' },
  bordeaux: { dx: -14, dy: 5, anchor: 'end' },
  'rhone-france': { dx: -12, dy: 16, anchor: 'end' },
  piemonte: { dx: 0, dy: -15, anchor: 'middle' },
  'italy-others': { dx: 14, dy: -4, anchor: 'start' },
  toscana: { dx: 14, dy: 6, anchor: 'start' },
  spain: { dx: 0, dy: 22, anchor: 'middle' },
};

const WORLD_LABEL_OFFSET = {
  california: { dx: 0, dy: -15, anchor: 'middle' },
  'chile-argentina': { dx: 14, dy: 5, anchor: 'start' },
  bordeaux: { dx: -12, dy: 14, anchor: 'end' },
  bourgogne: { dx: 0, dy: -16, anchor: 'middle' },
  champagne: { dx: -12, dy: -10, anchor: 'end' },
  'rhone-france': { dx: 14, dy: -6, anchor: 'start' },
  piemonte: { dx: 14, dy: 4, anchor: 'start' },
  toscana: { dx: 14, dy: 16, anchor: 'start' },
  'italy-others': { dx: 14, dy: -14, anchor: 'start' },
  spain: { dx: -12, dy: 18, anchor: 'end' },
  japan: { dx: 0, dy: -16, anchor: 'middle' },
  'oceania-world': { dx: 0, dy: -16, anchor: 'middle' },
};

function terroirMapSection(base) {
  const euRegions = regions.filter((r) => r.mapPos.euX !== null);
  const defaultR = regions[0];
  const regionPayloads = regions.map((r) => {
    const list = winesInRegion(r.slug);
    const rep = list.slice(0, 3).map((w) => ({ id: w.id, name: w.name, vintage: w.vintage }));
    return {
      slug: r.slug,
      name: r.name,
      country: r.country,
      en: r.en,
      zone: r.zone,
      climate: r.climate,
      grapes: r.grapes,
      summary: r.summary,
      storyRole: r.storyRole,
      count: list.length,
      samples: rep,
    };
  });

  return html`
  <div class="terroir-map-root" data-terroir-root>
    <div class="map-tabs" role="tablist" aria-label="地図の表示範囲切替">
      <button class="map-tab" type="button" role="tab" aria-selected="true" data-map-tab="europe">ヨーロッパ銘醸地マップ（仏・伊・西）</button>
      <button class="map-tab" type="button" role="tab" aria-selected="false" data-map-tab="world">ワールド・テロワールマップ（世界12産地）</button>
    </div>

    <div class="terroir-explorer">
      <div class="map-stage">
        <!-- Europe Zoom SVG -->
        <svg class="terroir-svg" data-map-svg="europe" viewBox="0 0 680 460" role="img" aria-label="ヨーロッパ主要ワイン産地マップ">
          <line class="graticule" x1="0" y1="150" x2="680" y2="150"/>
          <line class="graticule" x1="0" y1="270" x2="680" y2="270"/>
          <line class="graticule" x1="0" y1="390" x2="680" y2="390"/>
          <line class="graticule" x1="200" y1="0" x2="200" y2="460"/>
          <line class="graticule" x1="380" y1="0" x2="380" y2="460"/>
          <line class="graticule" x1="560" y1="0" x2="560" y2="460"/>
          <!-- UK -->
          <path class="land-shape" d="M195,62 L245,55 L268,112 L252,148 L188,152 L176,115 Z"/>
          <!-- France & Low Countries & Germany -->
          <path class="land-shape" d="M210,185 L312,158 L415,120 L545,125 L575,235 L465,268 L398,325 L322,345 L228,332 L212,265 Z"/>
          <!-- Iberia (Spain & Portugal) -->
          <path class="land-shape" d="M118,328 L235,332 L308,358 L286,435 L140,442 L105,382 Z"/>
          <!-- Italy Peninsula & Islands -->
          <path class="land-shape" d="M402,278 L518,268 L545,308 L515,342 L588,412 L565,438 L495,382 L448,338 Z"/>
          <path class="land-shape" d="M412,378 L434,376 L432,412 L408,410 Z"/>
          <path class="land-shape" d="M495,436 L542,432 L532,452 L496,448 Z"/>
          ${euRegions.map((r, idx) => {
            const off = EU_LABEL_OFFSET[r.slug] || { dx: 12, dy: 4, anchor: 'start' };
            const cnt = winesInRegion(r.slug).length;
            return html`<g class="map-node${idx === 0 ? ' is-active' : ''}" data-map-region="${r.slug}" tabindex="0" role="button" aria-label="${r.name}（${cnt}銘柄）">
              <circle class="pin-ring" cx="${r.mapPos.euX}" cy="${r.mapPos.euY}" r="16"/>
              <circle class="pin-dot" cx="${r.mapPos.euX}" cy="${r.mapPos.euY}" r="6.5"/>
              <text class="pin-label" x="${r.mapPos.euX + off.dx}" y="${r.mapPos.euY + off.dy}" text-anchor="${off.anchor}">${r.name} (${cnt})</text>
            </g>`;
          })}
        </svg>

        <!-- World SVG -->
        <svg class="terroir-svg" data-map-svg="world" viewBox="0 0 960 460" role="img" aria-label="世界のワイン産地マップ" hidden>
          <line class="graticule" x1="0" y1="145" x2="960" y2="145"/>
          <line class="graticule" x1="0" y1="245" x2="960" y2="245"/>
          <line class="graticule" x1="0" y1="345" x2="960" y2="345"/>
          <!-- North America -->
          <path class="land-shape" d="M72,78 L275,68 L302,158 L236,225 L162,216 L124,162 Z"/>
          <!-- South America -->
          <path class="land-shape" d="M248,248 L348,268 L332,375 L285,432 L258,365 Z"/>
          <!-- Europe -->
          <path class="land-shape" d="M442,88 L568,78 L592,175 L518,192 L452,186 Z"/>
          <!-- Africa -->
          <path class="land-shape" d="M446,204 L578,206 L608,298 L548,392 L498,388 L468,288 Z"/>
          <!-- Eurasia -->
          <path class="land-shape" d="M572,78 L858,86 L865,222 L735,256 L615,212 Z"/>
          <!-- Japan Archipelago -->
          <path class="land-shape" d="M824,154 L844,164 L834,198 L814,194 Z"/>
          <!-- Australia & NZ -->
          <path class="land-shape" d="M768,308 L872,306 L882,378 L784,382 Z"/>
          <path class="land-shape" d="M904,376 L924,398 L910,414 L894,392 Z"/>
          ${regions.map((r, idx) => {
            const off = WORLD_LABEL_OFFSET[r.slug] || { dx: 12, dy: 4, anchor: 'start' };
            const cnt = winesInRegion(r.slug).length;
            const showLabel = ['california', 'chile-argentina', 'bordeaux', 'bourgogne', 'japan', 'oceania-world'].includes(r.slug);
            return html`<g class="map-node${idx === 0 ? ' is-active' : ''}" data-map-region="${r.slug}" tabindex="0" role="button" aria-label="${r.name}（${cnt}銘柄）">
              <circle class="pin-ring" cx="${r.mapPos.worldX}" cy="${r.mapPos.worldY}" r="13"/>
              <circle class="pin-dot" cx="${r.mapPos.worldX}" cy="${r.mapPos.worldY}" r="5.5"/>
              ${showLabel ? html`<text class="pin-label" x="${r.mapPos.worldX + off.dx}" y="${r.mapPos.worldY + off.dy}" text-anchor="${off.anchor}">${r.name} (${cnt})</text>` : ''}
            </g>`;
          })}
        </svg>
      </div>

      <aside class="map-detail-panel" data-region-panel aria-live="polite">
        <div>
          <span class="eyebrow" data-rp-country>${defaultR.country} — ${defaultR.en}</span>
          <h3 data-rp-name>${defaultR.name}</h3>
          <p class="card-vol" data-rp-climate>${icon('compass', 'icon sm')}<span>${defaultR.climate}</span></p>
          <div class="region-grapes" data-rp-grapes>
            ${defaultR.grapes.map((g) => html`<span class="pill pill-series">${g}</span>`)}
          </div>
          <p data-rp-summary>${defaultR.summary}</p>
          <p class="card-motif" data-rp-role>${defaultR.storyRole}</p>
        </div>
        <div>
          <a class="btn" data-rp-link href="${base}region/${defaultR.slug}/">
            <span>${defaultR.name}の登場ワインを見る（${winesInRegion(defaultR.slug).length}本）</span>
            ${icon('arrow-right', 'icon sm')}
          </a>
        </div>
      </aside>
    </div>
    <script type="application/json" id="terroir-map-data">${raw(JSON.stringify(regionPayloads).replace(/</g, '\\u003c'))}</script>
  </div>`;
}

// ─── 1. トップページ (index.html) ──────────────────────
{
  const rel = 'index.html', base = './';
  const randomIds = wines.map((w) => w.id).join(',');
  const featuredApostles = [...twelveApostles.slice(0, 4), ...kamiWines];
  const featuredBudget = budgetWines.slice(0, 6);

  const body = html`
<section class="hero wrap">
  <div class="hero-text">
    <p class="eyebrow">Les Gouttes de Dieu — Complete Wine Companion</p>
    <h1 class="hero-title">物語が紡いだ、<br>至高の一杯を辿る。</h1>
    <p class="lead">漫画『神の雫』『マリアージュ』『deuxième』から実写ドラマ『Drops of God』まで。<br>十二使徒・登場巻・詩的表現・世界のテロワール地図から探せるワイン大図鑑です。</p>
    <form class="search-bar" action="wines/" method="get" role="search">
      <label class="sr-only" for="hero-q">銘柄・生産者・品種・料理・登場巻で検索</label>
      <input id="hero-q" name="q" type="search" placeholder="例：モン・ペラ、ルーミエ、1巻、フカヒレ、甲州…" autocomplete="off">
      <button type="submit">${icon('search', 'icon sm')}<span>検索</span></button>
    </form>
    <div class="hero-actions">
      <a class="btn btn-gold" href="apostles/">${icon('crown', 'icon sm')}<span>十二使徒＆神の雫を見る</span></a>
      <button class="btn btn-ghost" type="button" data-random="${randomIds}">${icon('shuffle', 'icon sm')}<span>運命の1本に出会う</span></button>
      <a class="btn btn-ghost" href="wines/?price=budget">${icon('sparkles', 'icon sm')}<span>3,000円台以下の安旨名作</span></a>
    </div>
    <dl class="stats">
      <div><dt>収録ワイン銘柄</dt><dd>${wines.length}</dd></div>
      <div><dt>十二使徒＋神の雫</dt><dd>${apostleWines.length}</dd></div>
      <div><dt>世界の産地エリア</dt><dd>${regions.length}</dd></div>
      <div><dt>網羅シリーズ</dt><dd>${series.length}</dd></div>
    </dl>
  </div>
  <p class="tate" aria-hidden="true">一滴に宿る、大地と人の記憶</p>
</section>

<section class="section wrap" aria-labelledby="sec-apostles">
  <div class="section-head">
    <div>
      <p class="eyebrow">The Twelve Apostles &amp; Drops of God</p>
      <h2 id="sec-apostles">「十二使徒」と頂点「神の雫」</h2>
    </div>
    <a class="btn btn-ghost" href="apostles/"><span>全15本の解説を見る</span>${icon('arrow-right', 'icon sm')}</a>
  </div>
  <p class="section-sub">神咲豊多香の遺言に記された12本の使徒と、雫・一青・ドラマ版それぞれが辿り着いた究極のワイン。</p>
  <div class="wine-grid">
    ${featuredApostles.map((w) => wineCard(w, base))}
  </div>
</section>

<section class="section wrap" id="terroir-map" aria-labelledby="sec-map">
  <div class="section-head">
    <div>
      <p class="eyebrow">World Terroir Atlas</p>
      <h2 id="sec-map">世界のワイン産地マップから探す</h2>
    </div>
    <a class="btn btn-ghost" href="regions/"><span>全12産地ガイド一覧</span>${icon('arrow-right', 'icon sm')}</a>
  </div>
  <p class="section-sub">地図上のピンをクリック・選択すると、産地の気候・主要ブドウ品種・作中での役割が表示されます。</p>
  ${terroirMapSection(base)}
</section>

<section class="section wrap" aria-labelledby="sec-series">
  <div class="section-head">
    <div>
      <p class="eyebrow">All Series &amp; Adaptations</p>
      <h2 id="sec-series">全シリーズ・ドラマ作品から探す</h2>
    </div>
    <a class="btn btn-ghost" href="series/"><span>シリーズ詳細解説へ</span>${icon('arrow-right', 'icon sm')}</a>
  </div>
  <div class="series-grid">
    ${series.map((s) => html`<article class="series-card">
      <div>
        <span class="series-meta">${s.period}</span>
        <h3>${s.name}</h3>
        <p>${s.summary}</p>
      </div>
      <div class="card-foot">
        <span class="card-price">収録 ${winesInSeries(s.id).length} 銘柄</span>
        <a class="btn btn-ghost" href="wines/?series=${s.id}"><span>一覧を見る</span>${icon('arrow-right', 'icon sm')}</a>
      </div>
    </article>`)}
  </div>
</section>

<section class="section wrap" aria-labelledby="sec-budget">
  <div class="section-head">
    <div>
      <p class="eyebrow">Best Value Picks</p>
      <h2 id="sec-budget">今夜楽しめる「伝説の安旨ワイン」選</h2>
    </div>
    <a class="btn btn-ghost" href="wines/?price=budget"><span>安旨ワインをすべて見る（${budgetWines.length}本）</span>${icon('arrow-right', 'icon sm')}</a>
  </div>
  <p class="section-sub">1,000円台〜3,000円台で手に入り、作中でグラン・ヴァンに迫る感動を巻き起こしたハイコスパ銘柄。</p>
  <div class="wine-grid">
    ${featuredBudget.map((w) => wineCard(w, base))}
  </div>
</section>
`;

  const websiteLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: `${config.siteName} | ${config.siteNameJa}`,
    url: SITE_URL,
    description: config.description,
  };
  write(rel, layout(rel, { title: config.siteNameJa, description: config.description, body, scripts: ['js/map.js'], ld: [websiteLd] }), { lastmod: BUILD_DATE });
}

// ─── 2. 全ワイン多軸検索ページ (wines/index.html) ─────
{
  const rel = 'wines/index.html', base = '../';
  const body = html`
${crumbs(base, [['全ワイン検索', null]])}
${pageHead('Wine Database & Multi-Search', '登場ワイン多軸検索・一覧', `全5シリーズ・12産地から収録した ${wines.length} 銘柄を、キーワード・使徒・赤白泡・産地・価格帯・登場順で自在に絞り込めます。`)}

<section class="wrap">
  <div class="filter-panel" role="region" aria-label="ワイン絞り込み条件">
    <div class="filter-search-row">
      <div class="filter-input-wrap">
        ${icon('search', 'icon sm')}
        <label class="sr-only" for="f-q">キーワード検索</label>
        <input id="f-q" type="search" placeholder="ワイン名・原語・生産者・品種・登場巻・料理名（例：モンペラ、ピノ、塩辛、1巻）" autocomplete="off">
      </div>
      <button class="btn btn-ghost" type="button" id="f-reset">${icon('rotate-ccw', 'icon sm')}<span>条件をリセット</span></button>
    </div>

    <div class="preset-chips" role="group" aria-label="クイック絞り込み">
      <button class="chip is-active" type="button" data-preset="all">すべて</button>
      <button class="chip" type="button" data-preset="apostle">十二使徒・神の雫・試練</button>
      <button class="chip" type="button" data-preset="budget">〜3千円台の安旨名作</button>
      <button class="chip" type="button" data-preset="mariage">マリアージュ登場</button>
      <button class="chip" type="button" data-preset="drama">実写ドラマ登場</button>
      <button class="chip" type="button" data-preset="japan">日本ワイン（山梨・長野・余市）</button>
      <button class="chip" type="button" data-preset="fav">♥ お気に入り</button>
      <button class="chip" type="button" data-preset="tasted">✓ 飲んだ記録</button>
    </div>

    <div class="filter-selects">
      <div class="filter-field">
        <label for="f-series">登場シリーズ</label>
        <select id="f-series">
          <option value="">全シリーズ</option>
          ${series.map((s) => html`<option value="${s.id}">${s.shortName}（${winesInSeries(s.id).length}）</option>`)}
        </select>
      </div>
      <div class="filter-field">
        <label for="f-type">ワインタイプ</label>
        <select id="f-type">
          <option value="">全タイプ（赤・白・泡…）</option>
          ${Object.entries(WINE_TYPES).map(([k, v]) => html`<option value="${k}">${v.label}</option>`)}
        </select>
      </div>
      <div class="filter-field">
        <label for="f-region">国・産地エリア</label>
        <select id="f-region">
          <option value="">全産地エリア</option>
          ${regions.map((r) => html`<option value="${r.slug}">${r.country}：${r.name}（${winesInRegion(r.slug).length}）</option>`)}
        </select>
      </div>
      <div class="filter-field">
        <label for="f-price">参考価格帯</label>
        <select id="f-price">
          <option value="">全価格帯</option>
          ${Object.entries(PRICE_TIERS).map(([k, v]) => html`<option value="${k}">${v.label}</option>`)}
        </select>
      </div>
      <div class="filter-field">
        <label for="f-sort">並び替え</label>
        <select id="f-sort">
          <option value="story">物語・カタログ順</option>
          <option value="vol-asc">登場巻が早い順</option>
          <option value="price-asc">価格が手頃な順</option>
          <option value="price-desc">価格が高い（希少）順</option>
          <option value="vintage-asc">ヴィンテージが古い順</option>
          <option value="name">銘柄名順</option>
        </select>
      </div>
    </div>

    <div class="filter-bar-foot">
      <span aria-live="polite">該当ワイン：<b id="f-count">${wines.length}</b> / ${wines.length} 銘柄</span>
      <span>カード右下の ♥ でお気に入り保存（ブラウザ内保存）</span>
    </div>
  </div>

  <div class="wine-grid" id="wine-list">
    ${wines.map((w) => wineCard(w, base))}
  </div>

  <div class="empty-state" id="f-empty" hidden>
    <p class="eyebrow">No Matching Wines</p>
    <h2>条件に一致するワインが見つかりませんでした</h2>
    <p>キーワードや絞り込み条件を変更するか、リセットしてお試しください。</p>
    <p><button class="btn" type="button" id="f-empty-reset">${icon('rotate-ccw', 'icon sm')}<span>すべてのワインを表示</span></button></p>
  </div>
</section>
`;
  write(rel, layout(rel, {
    title: '登場ワイン多軸検索・一覧',
    current: 'wines',
    description: '漫画『神の雫』『マリアージュ』『deuxième』およびドラマ版に登場する全ワインを巻数・使徒・産地・タイプ・価格帯で検索できます。',
    body,
    scripts: ['js/wines.js'],
    ld: [crumbsLd([['全ワイン検索', null]])],
  }), { lastmod: BUILD_DATE });
}

// ─── 3. 個別ワイン詳細ページ (wine/[id]/index.html) ───
wines.forEach((w, idx) => {
  const rel = `wine/${w.id}/index.html`, base = '../../';
  const r = regionBySlug.get(w.regionSlug);
  const t = WINE_TYPES[w.type];
  const p = PRICE_TIERS[w.priceTier];
  const shop = buildShopLinks(w.searchKeyword || w.name, w.vintage);
  const prev = idx > 0 ? wines[idx - 1] : null;
  const next = idx < wines.length - 1 ? wines[idx + 1] : null;
  const related = wines.filter((x) => x.id !== w.id && (x.regionSlug === w.regionSlug || (w.apostleRank && x.apostleRank))).slice(0, 3);

  const body = html`
${crumbs(base, [['全ワイン検索', 'wines/'], [r.name, `region/${r.slug}/`], [w.name, null]])}
<header class="page-head wrap">
  <div class="badges mb-10">
    <span class="pill type-${w.type}">${t.label}</span>
    ${w.apostleLabel ? html`<span class="pill pill-apostle">${icon('crown', 'icon sm')}${w.apostleLabel}</span>` : ''}
    ${w.priceTier === 'budget' ? html`<span class="pill pill-budget">安旨・高コスパ名作</span>` : ''}
    ${w.series.map((sid) => html`<a class="pill pill-series" href="${base}wines/?series=${sid}">${seriesById.get(sid)?.shortName}</a>`)}
  </div>
  <h1 class="page-title">${w.name} <span class="vintage-inline">(${w.vintage})</span></h1>
  <p class="lead orig-lead">${w.nameOriginal}</p>
  <p class="sub-meta">生産者：<strong>${w.producer}</strong> ／ 登場：<strong>${w.volumeInfo}</strong></p>
</header>

<div class="wrap detail-layout">
  <div>
    ${w.motif ? html`<div class="motif-banner">
      <span class="motif-label">Poetic Motif &amp; Imagery — 作中の象徴イメージ</span>
      <p>「${w.motif}」</p>
    </div>` : ''}

    <section class="detail-card" aria-labelledby="h-story">
      <h2 id="h-story">${icon('book-open', 'icon')}<span>作中での登場背景・エピソード解説</span></h2>
      <p>${w.storySummary}</p>
    </section>

    <section class="detail-card" aria-labelledby="h-taste">
      <h2 id="h-taste">${icon('wine', 'icon')}<span>香り・味わいの特徴（テイスティングノート）</span></h2>
      <p>${w.tastingNotes}</p>
    </section>

    <section class="detail-card" aria-labelledby="h-mariage">
      <h2 id="h-mariage">${icon('utensils', 'icon')}<span>マリアージュ（料理との相性）</span></h2>
      <p>${w.mariage}</p>
    </section>

    <section class="detail-card" aria-labelledby="h-spec">
      <h2 id="h-spec">${icon('layers', 'icon')}<span>ワイン詳細データ</span></h2>
      <table class="spec-table">
        <tbody>
          <tr><th>正式銘柄名</th><td>${w.name}<br><small class="sub-text">${w.nameOriginal}</small></td></tr>
          <tr><th>生産者</th><td>${w.producer}</td></tr>
          <tr><th>作中ヴィンテージ</th><td>${w.vintage}</td></tr>
          <tr><th>タイプ</th><td>${t.label}</td></tr>
          <tr><th>国・産地呼称</th><td><a class="text-link" href="${base}region/${r.slug}/">${r.country} / ${r.name}</a><br><small>${w.appellation}</small></td></tr>
          <tr><th>主要ブドウ品種</th><td>${w.grapes.join('、')}</td></tr>
          <tr><th>参考価格帯</th><td>${w.priceEstimate}<br><small class="sub-text">区分：${p.label}</small></td></tr>
          <tr><th>登場シリーズ・巻</th><td>${w.volumeInfo}</td></tr>
          <tr><th>キーワードタグ</th><td><div class="badges">${w.tags.map((tag) => html`<a class="pill pill-series" href="${base}wines/?q=${encodeURIComponent(tag)}">#${tag}</a>`)}</div></td></tr>
          ${w.officialUrl ? html`<tr><th>生産者公式サイト</th><td><a class="text-link" href="${safeHref(w.officialUrl)}" target="_blank" rel="noopener noreferrer">${w.officialUrl} ↗</a></td></tr>` : ''}
        </tbody>
      </table>
    </section>

    <nav class="pager-nav" aria-label="前後のワイン">
      ${prev ? html`<a class="pager-link prev" href="${base}wine/${prev.id}/"><small>${icon('arrow-left', 'icon sm')}前のワイン</small><strong>${prev.name}</strong></a>` : html`<div></div>`}
      ${next ? html`<a class="pager-link next" href="${base}wine/${next.id}/"><small>次のワイン${icon('arrow-right', 'icon sm')}</small><strong>${next.name}</strong></a>` : html`<div></div>`}
    </nav>
  </div>

  <aside class="sidebar-sticky" aria-label="通販検索とマイ記録">
    <div class="shop-box">
      <h2>${icon('shopping-cart', 'icon')}<span>通販サイトで探す</span></h2>
      <p class="shop-note">現行ヴィンテージや在庫状況を各ショップでワンクリック検索できます（検索語：<strong>${shop.baseKeyword}</strong>）。</p>
      <div class="shop-buttons">
        <a class="btn-shop rakuten" href="${safeHref(shop.rakuten)}" target="_blank" rel="noopener noreferrer">
          <span>楽天市場で在庫を探す</span>${icon('arrow-up-right', 'icon sm')}
        </a>
        <a class="btn-shop amazon" href="${safeHref(shop.amazon)}" target="_blank" rel="noopener noreferrer">
          <span>Amazonで在庫を探す</span>${icon('arrow-up-right', 'icon sm')}
        </a>
        <a class="btn-shop" href="${safeHref(shop.yahoo)}" target="_blank" rel="noopener noreferrer">
          <span>Yahoo!ショッピングで探す</span>${icon('arrow-up-right', 'icon sm')}
        </a>
        <a class="btn-shop" href="${safeHref(shop.enoteca)}" target="_blank" rel="noopener noreferrer">
          <span>エノテカオンラインで探す</span>${icon('arrow-up-right', 'icon sm')}
        </a>
      </div>
      ${shop.hasVintageDiff ? html`<div class="vintage-links">
        <div>作中ヴィンテージ（<strong>${w.vintage}年</strong>）を指定して探す：</div>
        <a href="${safeHref(shop.rakutenVintage)}" target="_blank" rel="noopener noreferrer">楽天 (${w.vintage}) ↗</a>
        <a href="${safeHref(shop.amazonVintage)}" target="_blank" rel="noopener noreferrer">Amazon (${w.vintage}) ↗</a>
      </div>` : ''}
    </div>

    <div class="user-record-box">
      <button class="btn-action" type="button" data-fav="${w.id}" aria-pressed="false">
        ${icon('heart', 'icon sm')}<span>お気に入りに追加</span>
      </button>
      <button class="btn-action tasted-btn" type="button" data-tasted="${w.id}" aria-pressed="false">
        ${icon('circle-check', 'icon sm')}<span>「飲んだ！」に記録する</span>
      </button>
      <button class="btn-action" type="button" data-share data-title="${w.name} | ${config.siteNameJa}">
        ${icon('share-2', 'icon sm')}<span>このワインのページを共有</span>
      </button>
    </div>
  </aside>
</div>

${related.length ? html`<section class="section wrap" aria-labelledby="h-rel">
  <div class="section-head">
    <h2 id="h-rel">同じ産地・関連テーマの登場ワイン</h2>
    <a class="btn btn-ghost" href="${base}region/${r.slug}/"><span>${r.name}のワイン一覧へ</span>${icon('arrow-right', 'icon sm')}</a>
  </div>
  <div class="wine-grid">
    ${related.map((rw) => wineCard(rw, base))}
  </div>
</section>` : ''}
`;

  write(rel, layout(rel, {
    title: `${w.name} (${w.vintage}) — ${w.volumeInfo}`,
    current: 'wines',
    ogType: 'article',
    description: `${w.volumeInfo}に登場する${r.country}・${r.name}の${t.label}「${w.name}（${w.producer}）」の作中表現・味わい・マリアージュ解説と通販検索リンク。`,
    body,
    ld: [crumbsLd([['全ワイン検索', 'wines/'], [r.name, `region/${r.slug}/`], [w.name, null]])],
  }), { lastmod: w.addedAt || BUILD_DATE });
});

// ─── 4. 十二使徒＆神の雫 特集ページ (apostles/index.html) ──
{
  const rel = 'apostles/index.html', base = '../';
  const body = html`
${crumbs(base, [['十二使徒＆神の雫', null]])}
${pageHead('The Twelve Apostles & Drops of God', '「十二使徒」と頂点「神の雫」完全ガイド', '世界的ワイン評論家・神咲豊多香が遺言に記した12本の偉大なるワインと、全70巻の旅の果てに明かされた頂点『神の雫』、そして実写ドラマ版の重要ワインを一挙に辿ります。')}

<section class="section wrap" aria-labelledby="ap-12">
  <div class="section-head">
    <div>
      <p class="eyebrow">Part I — The Twelve Apostles</p>
      <h2 id="ap-12">第一の使徒 〜 第十二の使徒（本編 全44巻）</h2>
    </div>
  </div>
  <div class="wine-grid">
    ${twelveApostles.map((w) => wineCard(w, base))}
  </div>
</section>

<section class="section wrap" aria-labelledby="ap-kami">
  <div class="section-head">
    <div>
      <p class="eyebrow">Part II — The Pinnacle</p>
      <h2 id="ap-kami">頂点「神の雫」（最終章『マリアージュ』＆ 2009ドラマ版）</h2>
    </div>
  </div>
  <p class="section-sub">神咲雫と遠峰一青の二人が『マリアージュ』最終第26巻で辿り着いた2本の「神の雫」と、社会現象となった2009年テレビドラマ版の「神の雫」。</p>
  <div class="wine-grid">
    ${kamiWines.map((w) => wineCard(w, base))}
  </div>
</section>

<section class="section wrap" aria-labelledby="ap-trials">
  <div class="section-head">
    <div>
      <p class="eyebrow">Part III — Drops of God Trials</p>
      <h2 id="ap-trials">国際共同製作ドラマ『Drops of God』試練のワイン</h2>
    </div>
  </div>
  <p class="section-sub">Apple TV+ / Hulu オリジナルドラマ版でカミーユ・レジェと遠峰一青が激突した試練の象徴ワイン。</p>
  <div class="wine-grid">
    ${trialWines.map((w) => wineCard(w, base))}
  </div>
</section>
`;
  write(rel, layout(rel, {
    title: '十二使徒＆神の雫 完全一覧ガイド',
    current: 'apostles',
    description: '『神の雫』の第一の使徒から第十二の使徒、さらに『マリアージュ』最終巻で明かされた2本の神の雫とドラマ版の試練ワインを完全網羅。',
    body,
    ld: [crumbsLd([['十二使徒＆神の雫', null]])],
  }), { lastmod: BUILD_DATE });
}

// ─── 5. 世界の産地マップ＆一覧ページ (regions/index.html) ──
{
  const rel = 'regions/index.html', base = '../';
  const body = html`
${crumbs(base, [['世界のワイン産地マップ', null]])}
${pageHead('World Wine Regions & Terroir', '世界のワイン産地マップ・テロワールガイド', 'フランス・ボルドーやブルゴーニュからイタリア、スペイン、カリフォルニア、そして日本（山梨・長野・北海道）まで、物語の舞台となった12大産地を地図とデータで紐解きます。')}

<section class="wrap pb-36">
  ${terroirMapSection(base)}
  <div class="region-cards">
    ${regions.map((r) => {
      const cnt = winesInRegion(r.slug).length;
      return html`<a class="region-card" href="${base}region/${r.slug}/">
        <div>
          <div class="region-card-head">
            <span class="eyebrow m-0">${r.country}</span>
            <span class="region-count">${cnt} <small class="region-unit">Wines</small></span>
          </div>
          <h3>${r.name}</h3>
          <p class="region-climate-note">${r.climate}</p>
        </div>
        <div class="badges">
          ${r.grapes.slice(0, 3).map((g) => html`<span class="pill pill-series">${g}</span>`)}
        </div>
      </a>`;
    })}
  </div>
</section>
`;
  write(rel, layout(rel, {
    title: '世界のワイン産地マップ・テロワールガイド',
    current: 'regions',
    description: '『神の雫』シリーズに登場する世界12大ワイン産地（ボルドー・ブルゴーニュ・イタリア・スペイン・カリフォルニア・日本ほか）の地図と解説。',
    body,
    scripts: ['js/map.js'],
    ld: [crumbsLd([['世界のワイン産地マップ', null]])],
  }), { lastmod: BUILD_DATE });
}

// ─── 6. 産地別詳細ページ (region/[slug]/index.html) ─────
regions.forEach((r) => {
  const rel = `region/${r.slug}/index.html`, base = '../../';
  const list = winesInRegion(r.slug);
  const body = html`
${crumbs(base, [['世界のワイン産地マップ', 'regions/'], [`${r.country}・${r.name}`, null]])}
${pageHead(`${r.en}`, `${r.name}（${r.country}）の登場ワインとテロワール`, r.summary)}

<section class="wrap">
  <div class="detail-card">
    <h2>${icon('compass', 'icon')}<span>${r.name}のテロワールと作中での位置づけ</span></h2>
    <p class="mb-12"><strong>気候・風土：</strong>${r.climate}</p>
    <p class="mb-12"><strong>代表的な格付け・呼称：</strong>${r.classifications.join(' ／ ')}</p>
    <div class="badges mb-14">
      ${r.grapes.map((g) => html`<span class="pill pill-series">${g}</span>`)}
    </div>
    <p class="card-motif m-0">${r.storyRole}</p>
  </div>

  <div class="section-head mt-34">
    <h2>${r.name}の登場ワイン一覧（${list.length}銘柄）</h2>
    <a class="btn btn-ghost" href="${base}wines/?region=${r.slug}"><span>多軸フィルタで絞り込む</span>${icon('sliders-horizontal', 'icon sm')}</a>
  </div>
  <div class="wine-grid mb-44">
    ${list.map((w) => wineCard(w, base))}
  </div>
</section>
`;
  write(rel, layout(rel, {
    title: `${r.name}（${r.country}）の登場ワイン一覧`,
    current: 'regions',
    description: `${r.country}・${r.name}から『神の雫』シリーズに登場するワイン${list.length}銘柄の一覧と産地テロワール解説。`,
    body,
    ld: [crumbsLd([['世界のワイン産地マップ', 'regions/'], [`${r.name}`, null]])],
  }), { lastmod: BUILD_DATE });
});

// ─── 7. シリーズ解説ページ (series/index.html) ──────────
{
  const rel = 'series/index.html', base = '../';
  const body = html`
${crumbs(base, [['全シリーズ解説', null]])}
${pageHead('Complete Series Guide', '全シリーズ＆実写ドラマ作品ガイド', '2004年の連載開始から20年以上にわたり世界中で愛される『神の雫』ユニバース全5作品の物語と代表的な登場ワインを紹介します。')}

${series.map((s) => {
  const list = winesInSeries(s.id);
  return html`<section class="section wrap" id="${s.id}" aria-labelledby="h-${s.id}">
    <div class="section-head">
      <div>
        <p class="eyebrow">${s.en} — ${s.period}</p>
        <h2 id="h-${s.id}">${s.name}</h2>
      </div>
      <a class="btn" href="${base}wines/?series=${s.id}"><span>全 ${list.length} 銘柄を見る</span>${icon('arrow-right', 'icon sm')}</a>
    </div>
    <p class="lead">${s.summary}</p>
    <div class="badges mb-20">
      ${s.highlights.map((h) => html`<span class="pill pill-apostle">${icon('sparkles', 'icon sm')}${h}</span>`)}
    </div>
    <div class="wine-grid">
      ${list.slice(0, 6).map((w) => wineCard(w, base))}
    </div>
  </section>`;
})}
`;
  write(rel, layout(rel, {
    title: '全シリーズ＆実写ドラマ作品ガイド',
    current: 'series',
    description: '漫画『神の雫』『マリアージュ』『神の雫 deuxième』および実写ドラマ『Drops of God』『2009年日本版』のシリーズ別解説と登場ワイン。',
    body,
    ld: [crumbsLd([['全シリーズ解説', null]])],
  }), { lastmod: BUILD_DATE });
}

// ─── 8. About & Privacy ──────────────────────────────
{
  const rel = 'about/index.html', base = '../';
  const body = html`
${crumbs(base, [['About・免責事項', null]])}
${pageHead('About This Archive', 'SHIZUKU ARCHIVES について', '')}
<section class="wrap narrow prose">
  <p><strong>SHIZUKU ARCHIVES（神の雫 ワイン大図鑑）</strong>は、亜樹直先生（原作）・オキモト・シュウ先生（作画）による漫画『神の雫』『マリアージュ 〜神の雫 最終章〜』『神の雫 deuxième』および関連実写ドラマ作品に登場する実在のワインを整理・解説した非公式のファン・リファレンスサイトです。</p>

  <h2>収録方針と独自解説について</h2>
  <p>作中で描かれた「十二使徒」や「神の雫」をはじめ、読者に衝撃を与えたコストパフォーマンス抜群のデイリーワインや日本ワインまで、ワイン選びの実用的な道標となるよう、産地データ・ブドウ品種・料理との相性・詩的モチーフの要約を独自に編集・執筆しています。原作漫画のセリフや図版の無断転載は行わず、作品への敬意をもって運営しています。</p>

  <h2>通販検索リンク・参考価格について</h2>
  <p>ワインはヴィンテージ（収穫年）や輸入ロット、為替相場、市場の希少性によって価格や在庫が日々大きく変動します。そのため当サイトではリンク切れを防ぎ、現行ヴィンテージも含めて探しやすいよう、主要ショップ（楽天市場・Amazon・Yahoo!ショッピング・エノテカオンライン）の検索結果ページへのリンクを提供しています。ご購入の際は必ずリンク先ショップにてヴィンテージ・容量・販売条件をご確認ください。</p>

  <h2>飲酒に関するご注意</h2>
  <p>20歳未満の者の飲酒は法律で禁止されています。妊娠中や授乳期の飲酒は、胎児・乳児の発育に悪影響を与えるおそれがあります。</p>
</section>`;
  write(rel, layout(rel, {
    title: 'About・免責事項',
    current: 'about',
    description: 'SHIZUKU ARCHIVES（神の雫 ワイン大図鑑）の編集方針・免責事項について。',
    body,
    ld: [crumbsLd([['About・免責事項', null]])],
  }), { lastmod: BUILD_DATE });
}

{
  const rel = 'privacy/index.html', base = '../';
  const body = html`
${crumbs(base, [['プライバシーポリシー', null]])}
${pageHead('Privacy Policy', 'プライバシーポリシー', '')}
<section class="wrap narrow prose">
  <h2>1. 端末内ストレージ（LocalStorage）の利用</h2>
  <p>当サイトの「お気に入り」「飲んだ記録」および「表示テーマ（ライト／ダーク）」機能は、お使いのブラウザ内のローカルストレージにのみ保存されます。これらのデータが外部サーバーへ送信されることはありません。</p>
  <h2>2. 外部サービスの利用</h2>
  <p>当サイトでは書体表示のため Google Fonts を利用しています。また、各ワイン詳細ページから外部通販サイトやワイナリー公式サイトへ移動した場合、移動先サイトにおける個人情報の取り扱いは各運営事業者のポリシーに従います。</p>
  <h2>3. 免責事項</h2>
  <p>掲載データの正確性には細心の注意を払っておりますが、ワインの仕様変更（セパージュ比率やAOC呼称の改定、ドメーヌ名変更等）や市場価格の変動が生じる場合があります。当サイトの情報を利用したことにより生じたいかなる損害についても責任を負いかねます。</p>
</section>`;
  write(rel, layout(rel, {
    title: 'プライバシーポリシー',
    description: 'SHIZUKU ARCHIVES のプライバシーポリシー。',
    body,
    ld: [crumbsLd([['プライバシーポリシー', null]])],
  }), { lastmod: BUILD_DATE });
}

// ─── 9. 404 / Offline / Sitemap / Manifest / SW ───────
write('404.html', layout('404.html', {
  title: 'ページが見つかりません',
  description: 'ページが見つかりませんでした。',
  noindex: true,
  absoluteBase: true,
  body: html`<section class="wrap narrow center notfound-sec">
    <p class="eyebrow">404 — Cellar Not Found</p>
    <h1 class="page-title">お探しのページが見つかりませんでした</h1>
    <p class="lead mx-auto">URLが変更されたか、移動した可能性があります。</p>
    <div class="hero-actions justify-center">
      <a class="btn" href="${BASE_PATH}">${icon('house', 'icon sm')}<span>トップページへ</span></a>
      <a class="btn btn-ghost" href="${BASE_PATH}wines/">${icon('search', 'icon sm')}<span>全ワイン検索へ</span></a>
    </div>
  </section>`,
}), { sitemap: false });

write('offline.html', layout('offline.html', {
  title: 'オフラインです',
  description: 'オフライン状態のためページを表示できません。',
  noindex: true,
  body: html`<section class="wrap narrow center notfound-sec">
    <p class="eyebrow">Offline</p>
    <h1 class="page-title">現在オフラインです</h1>
    <p class="lead mx-auto">一度開いたワインページはオフラインでも閲覧できます。最新の検索にはネットワークへ接続してください。</p>
    <p><a class="btn" href="./">${icon('house', 'icon sm')}<span>トップへ戻る</span></a></p>
  </section>`,
}), { sitemap: false });

write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${p.loc}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`, { sitemap: false });
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`, { sitemap: false });
write('manifest.webmanifest', JSON.stringify({
  name: `${config.siteName} | ${config.siteNameJa}`,
  short_name: '神の雫図鑑',
  description: config.description,
  lang: 'ja',
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: '#F7F3EC',
  theme_color: config.themeColor,
  icons: [
    { src: 'assets/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'assets/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2), { sitemap: false });

const version = crypto.createHash('sha256').update(JSON.stringify(assetHash) + BUILD_DATE + wines.length).digest('hex').slice(0, 10);
const precache = ['./', 'wines/', 'apostles/', 'regions/', 'offline.html', ...Object.keys(assetHash).map((r) => `assets/${r}?v=${assetHash[r]}`), 'assets/favicon.svg'];
write('sw.js', fs.readFileSync(path.join(SRC, 'sw.template.js'), 'utf8')
  .replace('__VERSION__', version)
  .replace('"__PRECACHE__"', JSON.stringify(precache)), { sitemap: false });

write('.nojekyll', '', { sitemap: false });
write('licenses.txt', `本サイトは以下のオープンソースソフトウェアを含みます。\n\nLucide Icons (https://lucide.dev) — ISC License\nCopyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.\n`, { sitemap: false });

// GitHub Pages (main ブランチ直下配信) 用に dist/ の生成物をルートへ同期する
const ROOT_MANAGED_DIRS = ['assets', 'wines', 'wine', 'apostles', 'regions', 'region', 'series', 'about', 'privacy'];
const ROOT_MANAGED_FILES = ['index.html', '404.html', 'offline.html', 'sitemap.xml', 'robots.txt', 'manifest.webmanifest', 'sw.js', '.nojekyll', 'licenses.txt'];

for (const d of ROOT_MANAGED_DIRS) {
  const dest = path.join(ROOT, d);
  if (fs.existsSync(dest)) { cleanDir(dest); fs.rmdirSync(dest); }
  copyDir(path.join(DIST, d), dest);
}
for (const f of ROOT_MANAGED_FILES) {
  fs.copyFileSync(path.join(DIST, f), path.join(ROOT, f));
}

console.log(`✅ ビルド完了: 全 ${pages.length} ページ（ワイン ${wines.length} 本 / 産地 ${regions.length} エリア）→ dist/ ＆ ルート同期済み [${BUILD_DATE}]`);
