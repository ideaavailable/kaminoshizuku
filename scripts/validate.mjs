// データ整合性チェックスクリプト
// 実行: npm run validate
import { loadAll, validate } from './lib/data.mjs';

const data = loadAll();
const { errors, warnings } = validate(data);

warnings.forEach((w) => console.warn('⚠️  ' + w));
errors.forEach((e) => console.error('❌ ' + e));

if (errors.length > 0) {
  console.error(`\n合計 ${errors.length} 件のエラーがあります。`);
  process.exit(1);
}
console.log(`✅ データ検証OK: ワイン ${data.wines.length} 本 / 産地 ${data.regions.length} エリア / シリーズ ${data.series.length} 作品（警告 ${warnings.length} 件）`);
