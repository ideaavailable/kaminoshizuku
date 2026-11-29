# SHIZUKU ARCHIVES — 運用・更新・公開手順書

このドキュメントでは、**SHIZUKU ARCHIVES（神の雫 ワイン大図鑑）** のワイン追加手順、ローカル確認方法、GitHub Pages への公開手順、および導入済みのセキュリティ設計をまとめています。

---

## 1. コマンド一覧

プロジェクトフォルダ（`C:\Users\kasan\OneDrive\ドキュメント\Claude_generate\WINE_WEBSITE\kaminoshizuku`）でターミナルを開いて実行します。

| やりたいこと | コマンド | 説明 |
|---|---|---|
| **ワインの新規追加・編集** | `npm run admin` | ローカル管理ツールを起動（`http://127.0.0.1:8787/`） |
| **サイトのビルド（HTML生成）** | `npm run build` | データを検証し、`dist/` とルート直下に全ページを出力 |
| **ローカルで表示確認** | `npm run preview` | `http://127.0.0.1:8080/kaminoshizuku/` で確認 |
| **データ整合性チェック** | `npm run validate` | ID重複・産地スラッグ・必須項目・URL形式を検証 |
| **内部リンク＆生成物検査** | `node scripts/check-site.mjs` | 生成された全HTMLページの内部リンク切れゼロを検証 |
| **OGP画像・アイコン再生成** | `npm run media` | 収録数やタイトルデザインを更新した際に実行 |

---

## 2. ワインの追加・編集手順（数百本規模への拡張）

1. `npm run admin` を実行し、ブラウザで `http://127.0.0.1:8787/` を開きます。
2. 右上の **「＋ 新しいワインを追加」** を押すと、新しいIDが自動採番されます。
3. 銘柄名・生産者・ヴィンテージ・登場シリーズ・登場巻・タイプ・産地・価格帯・解説・通販検索キーワードを入力し、**「このワインを保存する」** を押します。
   - 保存時に自動でスキーマ検証（`validate()`）が走るため、入力ミスによるビルド破損を防ぎます。
   - まだ公開したくない下書きデータは公開状態を `hidden` にすることでサイト非表示のまま保存できます。
4. 右上の **「サイトを再ビルド」** を押し、**「プレビューを開く ↗」** で実際の表示を確認します。

---

## 3. GitHub Pages への公開手順

`npm run build` を実行すると、`dist/` への出力と同時にリポジトリ直下（`index.html`, `wines/`, `wine/`, `apostles/`, `regions/`, `region/`, `series/`, `assets/` 等）へ全ページが自動同期されます。

### 初回公開手順（ローカル初期化・コミット・リモート設定は完了済み）
1. `ideaavailable` アカウントで GitHub（https://github.com/new ）を開き、リポジトリ名 **`kaminoshizuku`** で **空のリポジトリ**（Public / README等の追加チェックなし）を作成します。
2. プロジェクトフォルダで以下を実行してプッシュします。

```powershell
git push -u origin main
```

3. GitHub リポジトリの **Settings → Pages → Build and deployment** にて、Source を **Deploy from a branch**、Branch を **`main` / `/ (root)`** に設定して **Save** を押すと、`https://ideaavailable.github.io/kaminoshizuku/` で公開されます。

### 2回目以降の更新公開
`npm run admin` でワインを追加・編集し「サイトを再ビルド」を押したあと、以下だけで反映されます。

```powershell
git add -A
git commit -m "登場ワインを追加"
git push
```

---

## 4. セキュリティ設計（coffeemapnagano 準拠）

1. **外部 npm パッケージ依存ゼロ**：`dependencies` / `devDependencies` ともに 0 個でサプライチェーン攻撃リスクを排除しています。
2. **厳格な Content Security Policy (CSP)**：全ページに `script-src 'self'`・`object-src 'none'`・`base-uri 'self'` を設定し、インラインスクリプトや外部不正スクリプトの実行を遮断しています。
3. **XSS 自動エスケープ＆DOM API 描画**：ビルド時の `html` タグ付きテンプレートによる自動エスケープに加え、ブラウザ側 JS も `innerHTML` を一切使用せず `textContent` と DOM API のみで動作します。
4. **ローカル管理画面の保護**：`127.0.0.1` 限定バインドに加え、起動ごとに生成する暗号学的乱数 CSRF トークンと `Origin` ヘッダー検証を実装しています。
