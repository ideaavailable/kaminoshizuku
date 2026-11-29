// 使用するアイコンだけを Lucide (ISC License) の固定バージョンから取得し、同梱用JSONを生成する
// 実行: node scripts/fetch-icons.mjs   ※アイコンを追加したい時だけ実行（ビルド時には不要）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '0.468.0';
const NAMES = [
  'wine', 'grape', 'sparkles', 'crown', 'award', 'book-open', 'tv', 'utensils',
  'map-pin', 'map', 'globe', 'compass', 'shuffle', 'heart', 'search', 'menu', 'x',
  'arrow-left', 'arrow-right', 'arrow-up-right', 'arrow-up', 'shopping-bag', 'shopping-cart',
  'share-2', 'sun', 'moon', 'check', 'circle-check', 'info', 'plus', 'rotate-ccw',
  'trash-2', 'save', 'chevron-down', 'chevron-right', 'mail', 'link', 'list',
  'external-link', 'sliders-horizontal', 'house', 'star', 'tag', 'layers', 'calendar'
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = {};
for (const name of NAMES) {
  const url = `https://unpkg.com/lucide-static@${VERSION}/icons/${name}.svg`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const svg = await res.text();
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '').trim();
  if (/<script|on\w+=/i.test(inner)) throw new Error(`${name}: 不正な内容を検出`);
  out[name] = inner;
}
const file = path.join(root, 'scripts/lib/icons.generated.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ source: `lucide-static@${VERSION} (ISC License)`, icons: out }, null, 1) + '\n');
console.log(`✅ ${Object.keys(out).length} icons -> ${path.relative(root, file)}`);
