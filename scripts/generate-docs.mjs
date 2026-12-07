import fs from 'node:fs';
import path from 'node:path';
import { buildSystematicCurriculum } from '../src/data/curriculum.ts';

const WORDS_PATH = path.resolve('src/data/words.json');
const DOCS_DIR = path.resolve('docs');
const CSV_PATH = path.join(DOCS_DIR, 'target1900-database.csv');
const MD_PATH = path.join(DOCS_DIR, 'target1900-systematic-guide.md');

function csvEscape(value) {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function generateDocs() {
  const words = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'));
  fs.mkdirSync(DOCS_DIR, { recursive: true });

  // 1. UTF-8 BOM CSV (Google Sheets & Notion compatible)
  const headers = [
    'id',
    'part',
    'section',
    'block50',
    'word',
    'pos',
    'meaning',
    'subMeanings',
    'phonetic',
    'etymology',
    'exampleEn',
    'exampleJa',
    'confusables',
    'themeTag',
  ];

  const csvLines = [headers.join(',')];
  for (const w of words) {
    const block50 = Math.ceil(w.id / 50);
    const row = [
      w.id,
      w.part,
      w.section,
      `No.${(block50 - 1) * 50 + 1}-${block50 * 50}`,
      w.word,
      w.pos,
      w.meaning,
      (w.subMeanings ?? []).join(' / '),
      w.phonetic,
      w.etymology,
      w.exampleEn,
      w.exampleJa,
      w.confusables,
      w.themeTag,
    ].map(csvEscape);
    csvLines.push(row.join(','));
  }

  // Write with UTF-8 BOM
  fs.writeFileSync(CSV_PATH, '\uFEFF' + csvLines.join('\r\n') + '\r\n', 'utf8');

  // 2. Systematic Markdown Textbook
  const curriculum = buildSystematicCurriculum(words);
  const byId = new Map(words.map((w) => [w.id, w]));

  const md = [];
  md.push('# 英単語ターゲット1900 体系学習テキスト（全1900語完全対応）');
  md.push('');
  md.push('> 本テキストは『ターゲット1900 早押しマスター』PWAと完全連動した独立学習資料です。印刷（PDF出力）やNotion取り込みにも対応しています。');
  md.push('');
  md.push('## 構成ロードマップ（Part 1〜3 / 全19セクション / 38ブロック）');
  md.push('');
  md.push('| Part | レベル | セクション | 単語番号 | 語数 |');
  md.push('| --- | --- | --- | --- | ---: |');
  md.push('| **Part 1** | 常に試験に出る基本単語 | Section 1〜8 | No.1〜800 | 800語 |');
  md.push('| **Part 2** | 常に試験に出る重要単語 | Section 9〜15 | No.801〜1500 | 700語 |');
  md.push('| **Part 3** | ここで差がつく難単語 | Section 16〜19 | No.1501〜1900 | 400語 |');
  md.push('');

  // Section 1: Etymology Map
  md.push('## 1. 接頭辞・語根 語源マップ');
  md.push('');
  for (const g of curriculum.groups.filter((x) => x.category === 'etymology')) {
    md.push(`### ${g.title}（${g.wordIds.length}語）`);
    md.push(`- **核となるイメージ**: ${g.subtitle}`);
    md.push(`- **攻略ポイント**: ${g.tip}`);
    const samples = g.wordIds
      .slice(0, 12)
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((w) => `\`${w.word}\`（${w.meaning}）`);
    md.push(`- **代表語**: ${samples.join(' / ')}`);
    md.push('');
  }

  // Section 2: Confusable Spellings Comparison Table
  md.push('## 2. 紛らわしいスペル比較表');
  md.push('');
  for (const row of curriculum.confusableRows) {
    md.push(`### ${row.title}`);
    md.push(`> **見分けのコツ**: ${row.point}`);
    md.push('');
    md.push('| No. | 単語 | 品詞 | 発音 | 中心訳 | 混同メモ |');
    md.push('| ---: | --- | --- | --- | --- | --- |');
    for (const w of row.words) {
      md.push(
        `| ${w.id} | **${w.word}** | ${w.pos} | ${w.phonetic} | ${w.meaning} | ${w.confusables.replace(/\|/g, '／')} |`,
      );
    }
    md.push('');
  }

  // Section 3: Synonym/Antonym & Theme Groups
  md.push('## 3. 類義語・対義語＆意味グループ');
  md.push('');
  for (const g of curriculum.groups.filter((x) => x.category === 'themes')) {
    md.push(`### ${g.title}（${g.wordIds.length}語）`);
    md.push(`- **概要**: ${g.subtitle}`);
    md.push(`- **ポイント**: ${g.tip}`);
    const sampleList = g.wordIds
      .slice(0, 15)
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((w) => `**${w.word}**(${w.meaning})`);
    md.push(`- **収録語抜粋**: ${sampleList.join(', ')}`);
    md.push('');
  }

  // Section 4: POS Breakdown
  md.push('## 4. 品詞別重要語インデックス');
  md.push('');
  md.push('| グループ | 語数 | 攻略ポイント |');
  md.push('| --- | ---: | --- |');
  for (const g of curriculum.groups.filter((x) => x.category === 'pos')) {
    md.push(`| ${g.title} | ${g.wordIds.length}語 | ${g.tip} |`);
  }
  md.push('');

  // Section 5: Complete 1900-word Reference Table by Section
  md.push('## 5. 全1900語 セクション別完全リファレンス');
  md.push('');
  for (let sec = 1; sec <= 19; sec++) {
    const secWords = words.filter((w) => w.section === sec);
    const part = secWords[0]?.part ?? 1;
    md.push(`### Part ${part} / Section ${sec}（No.${(sec - 1) * 100 + 1}〜${sec * 100}）`);
    md.push('');
    md.push('| No. | 単語 | 品詞 | 発音 | 意味 | 語源メモ | テーマ |');
    md.push('| ---: | --- | --- | --- | --- | --- | --- |');
    for (const w of secWords) {
      md.push(
        `| ${w.id} | **${w.word}** | ${w.pos} | ${w.phonetic} | ${w.meaning} | ${w.etymology.replace(/\|/g, '／')} | ${w.themeTag} |`,
      );
    }
    md.push('');
  }

  fs.writeFileSync(MD_PATH, md.join('\n') + '\n', 'utf8');
  console.log(`Generated ${CSV_PATH} (${words.length} rows, UTF-8 BOM)`);
  console.log(`Generated ${MD_PATH} (${md.length} lines)`);
}

generateDocs();
