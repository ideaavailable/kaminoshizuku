// データ読み込みとスキーマ検証ユーティリティ（npm 依存ゼロ）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const WINE_TYPES = {
  red: { label: '赤ワイン', short: '赤', en: 'Red' },
  white: { label: '白ワイン', short: '白', en: 'White' },
  sparkling: { label: 'スパークリング', short: '泡', en: 'Sparkling' },
  rose: { label: 'ロゼワイン', short: 'ロゼ', en: 'Rosé' },
  sweet: { label: '甘口・貴腐', short: '甘口', en: 'Sweet' },
  orange: { label: 'オレンジワイン', short: 'オレンジ', en: 'Orange' },
};

export const PRICE_TIERS = {
  budget: { label: '〜3,000円台（安旨・デイリー）', short: '〜3千円台', rank: 1 },
  mid: { label: '4,000〜10,000円（週末のご褒美）', short: '4千〜1万円', rank: 2 },
  premium: { label: '10,000〜30,000円（銘醸・記念日）', short: '1万〜3万円', rank: 3 },
  luxury: { label: '30,000〜100,000円（グラン・ヴァン）', short: '3万〜10万円', rank: 4 },
  cult: { label: '100,000円〜（至高・希少古酒）', short: '10万円〜', rank: 5 },
};

function readJson(rel) {
  const p = path.join(ROOT, rel);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function loadAll() {
  return {
    config: readJson('src/site.config.json'),
    series: readJson('src/data/series.json'),
    regions: readJson('src/data/regions.json'),
    wines: readJson('src/data/wines.json'),
  };
}

export function validate({ config, series, regions, wines }) {
  const errors = [];
  const warnings = [];

  if (!config?.siteName || !config?.siteUrl) {
    errors.push('site.config.json に siteName または siteUrl がありません');
  }

  const seriesIds = new Set(series.map((s) => s.id));
  const regionSlugs = new Set(regions.map((r) => r.slug));
  const wineIds = new Set();

  for (const r of regions) {
    if (!r.slug || !/^[a-z0-9-]+$/.test(r.slug)) {
      errors.push(`regions.json: 不正な slug "${r.slug}"`);
    }
    if (!r.name || !r.country) {
      errors.push(`regions.json (${r.slug}): name または country が未入力です`);
    }
  }

  for (const w of wines) {
    const prefix = `ワイン ID=${w.id} (${w.name || '名称未設定'})`;
    if (!Number.isInteger(w.id) || w.id <= 0) {
      errors.push(`${prefix}: id は正の整数である必要があります`);
    }
    if (wineIds.has(w.id)) {
      errors.push(`${prefix}: id=${w.id} が重複しています`);
    }
    wineIds.add(w.id);

    if (!['published', 'hidden'].includes(w.status)) {
      errors.push(`${prefix}: status "${w.status}" が不正です`);
    }
    if (!w.name || !w.producer) {
      errors.push(`${prefix}: name と producer は必須です`);
    }
    if (!WINE_TYPES[w.type]) {
      errors.push(`${prefix}: type "${w.type}" が不正です`);
    }
    if (!regionSlugs.has(w.regionSlug)) {
      errors.push(`${prefix}: regionSlug "${w.regionSlug}" が regions.json に存在しません`);
    }
    if (!PRICE_TIERS[w.priceTier]) {
      errors.push(`${prefix}: priceTier "${w.priceTier}" が不正です`);
    }
    if (!Array.isArray(w.series) || w.series.length === 0) {
      errors.push(`${prefix}: series は1つ以上指定してください`);
    } else {
      for (const sid of w.series) {
        if (!seriesIds.has(sid)) errors.push(`${prefix}: 未定義のシリーズ "${sid}"`);
      }
    }
    if (!Array.isArray(w.grapes) || w.grapes.length === 0) {
      warnings.push(`${prefix}: ブドウ品種 (grapes) が空です`);
    }
    if (!w.storySummary) {
      warnings.push(`${prefix}: storySummary が未入力です`);
    }
    if (w.officialUrl) {
      try {
        const u = new URL(w.officialUrl);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          errors.push(`${prefix}: officialUrl は http/https のみ許可されます`);
        }
      } catch {
        errors.push(`${prefix}: officialUrl "${w.officialUrl}" のURL形式が不正です`);
      }
    }
  }

  return { errors, warnings };
}
