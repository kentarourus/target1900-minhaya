# ⚡ ターゲット1900 早押しマスター（みんはや式 英単語PWA）

『英単語ターゲット1900（6訂版）』準拠の全1,900語を、みんはや（みんなで早押しクイズ）風の **4択文字パネル・CPU対戦・体系学習・全1,900語図鑑** で徹底攻略できるオフライン対応 PWA Webアプリです。

## 主な機能

1. **全1,900語完全データセット（重複ゼロ・欠番ゼロ）**
   - Part 1（基本800語：Section 1〜8）／ Part 2（重要700語：Section 9〜15）／ Part 3（難単語400語：Section 16〜19）の **100語×19セクション（計1,900語）**、さらに **50語ブロック（全38ブロック）** でもピンポイント演習可能。
   - 全語に `pos / meaning / subMeanings / phonetic / etymology / exampleEn / exampleJa / confusables / themeTag` を完全収録。
   - 手元の CSV / JSON 単語帳を取り込める **カスタム単語帳インポート機能** 付き。

2. **みんはや式 早押し回答システム＆3つの解答方式**
   - **日→英 4択文字パネル（デフォルト）**：日本語訳・品詞・穴埋め例文が1文字ずつ流れる中で早押し（ボタン / `Space` / `Enter`）。正解文字数非公開のまま、紛らわしい母音・子音を優先配置した4択パネル（`1`〜`4` / `A`・`S`・`D`・`F` / タップ）で1文字ずつ完成。
   - **英→日 早押し4択**：英単語（Web Speech API 発音ON/OFF切替）と例文から意味を4択解答。
   - **記述タイピング**：英単語スペル入力・日本語訳入力（派生訳・別解も自動正規化判定）。
   - **対戦・演習モード**：
     - CPU 1対1 早押しバトル（50pt先取 / +10pt / 5×ドボン / 難易度4段階）
     - CPU 4人 早押しマッチ（80pt先取 / 1抜け+20pt・2〜3抜け+10pt / 誤答-20・-10pt / 5×ドボン）
     - ソロ演習カスタム（Part・Section複数・50語ブロック・未出題／苦手／ブックマーク・出題数・自動スルーなし）

3. **体系学習テキスト＆全1,900語図鑑＋独立資料**
   - 語源マップ（接頭辞・語根）、紛らわしいスペル比較表、類義・対義＆意味グループ、品詞別重要語の各グループから即「早押し演習」を起動可能。
   - 全1,900語図鑑は検索・フィルタ・**赤シートモード（英単語隠し／日本語訳隠し）**・Web Speech API 発音再生・ブックマーク対応。
   - `docs/target1900-systematic-guide.md`（印刷・PDF対応体系テキスト）および `docs/target1900-database.csv`（UTF-8 BOM付き、Googleスプレッドシート＆Notion対応）を同梱。

4. **名前＋4桁PINアカウント＆完全オフラインPWA**
   - 名前（20文字以内）＋4桁数字PIN（全角自動変換・ソルト付き SHA-256 ハッシュ保存）で端末内アカウントを完全分離。
   - Section別マスター進捗バー、同一端末内ランキング、PIN変更、JSONバックアップ／復元。
   - 外部フォント非依存・Service Worker（`sw.js`）自動生成・`version.json` 定期チェックによる強制アップデート＆キャッシュ削除ボタンを搭載。

## Anki デッキ（`.apkg`）ダウンロード

同じ全1,900語データセットから生成した Anki パッケージ（Part/Section/50語サブデッキ・みんはや風4択文字パネルカード内蔵）を [`anki/`](./anki/README.md) に同梱しています：

- [target1900-minhaya-full.apkg](./anki/target1900-minhaya-full.apkg)（全3モード：日→英4択パネル／英→日確認／日→英タイピング、計5,700カード）
- [target1900-minhaya-panel-only.apkg](./anki/target1900-minhaya-panel-only.apkg)（日→英4択パネル専用、計1,900カード）

## 開発・検証コマンド

```bash
npm install
npm run data:bundle    # data/sections/section-01..19.json を自動検証し src/data/words.json を生成
npm run docs:generate  # docs/ 配下の体系学習MarkdownとUTF-8 BOM付きCSVを生成
npm run anki:generate  # anki/ 配下の .apkg デッキ2種を生成
npm run icons:generate # public/icons/ 配下のPWAアイコンPNGを生成
npm test               # node --test による全自動テストを実行
npm run typecheck      # tsc --noEmit 型チェック
npm run build          # 本番ビルド＋sw.js・version.json 自動生成
```
