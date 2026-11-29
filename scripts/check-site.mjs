// 生成済み dist/ 内の全HTMLファイルの内部リンク・アセット参照切れを検査するスクリプト
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/data.mjs';

const DIST = path.join(ROOT, 'dist');
const htmlFiles = [];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith('.html')) htmlFiles.push(p);
  }
}
walk(DIST);

let checkedLinks = 0;
const broken = [];

for (const file of htmlFiles) {
  const src = fs.readFileSync(file, 'utf8');
  const relFile = path.relative(DIST, file);
  if (relFile === '404.html') continue; // 404 uses BASE_PATH for GitHub Pages deployment

  const attrRe = /\b(?:href|src)="([^"]+)"/g;
  let m;
  while ((m = attrRe.exec(src)) !== null) {
    const rawUrl = m[1];
    if (
      rawUrl.startsWith('http://') ||
      rawUrl.startsWith('https://') ||
      rawUrl.startsWith('mailto:') ||
      rawUrl.startsWith('#') ||
      rawUrl.startsWith('data:')
    ) continue;

    const clean = rawUrl.split('#')[0].split('?')[0];
    if (!clean) continue;

    checkedLinks++;
    const resolved = path.resolve(path.dirname(file), clean);
    let exists = fs.existsSync(resolved);
    if (exists && fs.statSync(resolved).isDirectory()) {
      exists = fs.existsSync(path.join(resolved, 'index.html'));
    }
    if (!exists) {
      broken.push(`${relFile} -> ${rawUrl}`);
    }
  }
}

if (broken.length) {
  broken.slice(0, 20).forEach((b) => console.error('❌ リンク切れ: ' + b));
  process.exit(1);
}
console.log(`✅ 内部リンク検査OK: HTML ${htmlFiles.length} ファイル / 内部参照 ${checkedLinks} 箇所すべて正常`);
