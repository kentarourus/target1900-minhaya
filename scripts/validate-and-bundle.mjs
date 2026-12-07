import fs from 'node:fs';
import path from 'node:path';
import { generateWordPanels, isValidPanelWord } from '../src/engine/panelGenerator.ts';
import { buildWordMatchRegex } from '../src/engine/normalizer.ts';

const SECTIONS_DIR = path.resolve('data/sections');
const OUTPUT_PATH = path.resolve('src/data/words.json');

const ALLOWED_POS = new Set([
  '動詞',
  '名詞',
  '形容詞',
  '副詞',
  '前置詞',
  '接続詞',
  '助動詞',
  '代名詞',
]);

const ALLOWED_THEMES = new Set([
  '思考・判断',
  '変化・増減',
  '行動・創造',
  '伝達・言語',
  '感情・心理',
  '人間関係・交流',
  '社会・政治',
  '法律・ルール',
  '経済・ビジネス',
  '科学・技術',
  '自然・環境',
  '健康・身体',
  '教育・学問',
  '文化・歴史',
  '時間・空間',
  '状態・性質',
  '評価・価値',
  '資源・生活',
  '移動・輸送',
  '論理・構造',
]);

function expectedPart(id) {
  if (id <= 800) return 1;
  if (id <= 1500) return 2;
  return 3;
}

function validateAndBundle() {
  const errors = [];
  const allWords = [];

  for (let sec = 1; sec <= 19; sec++) {
    const file = path.join(SECTIONS_DIR, `section-${String(sec).padStart(2, '0')}.json`);
    if (!fs.existsSync(file)) {
      errors.push(`Missing section file: ${file}`);
      continue;
    }
    let items;
    try {
      items = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      errors.push(`Invalid JSON in ${file}: ${e.message}`);
      continue;
    }
    if (!Array.isArray(items) || items.length !== 100) {
      errors.push(`${file}: expected array of 100 items, got ${Array.isArray(items) ? items.length : typeof items}`);
      continue;
    }
    allWords.push(...items);
  }

  if (allWords.length !== 1900) {
    errors.push(`Total word count must be 1900, got ${allWords.length}`);
  }

  const seenIds = new Set();
  const seenWords = new Map();

  for (let idx = 0; idx < allWords.length; idx++) {
    const item = allWords[idx];
    const expectedId = idx + 1;
    const prefix = `Item #${expectedId} (${item?.word ?? '?'})`;

    if (!item || typeof item !== 'object') {
      errors.push(`${prefix}: not an object`);
      continue;
    }

    if (item.id !== expectedId) {
      errors.push(`${prefix}: id mismatch (got ${item.id}, expected ${expectedId})`);
    }
    if (seenIds.has(item.id)) {
      errors.push(`${prefix}: duplicate id ${item.id}`);
    }
    seenIds.add(item.id);

    const expPart = expectedPart(expectedId);
    const expSec = Math.ceil(expectedId / 100);
    if (item.part !== expPart) {
      errors.push(`${prefix}: part mismatch (got ${item.part}, expected ${expPart})`);
    }
    if (item.section !== expSec) {
      errors.push(`${prefix}: section mismatch (got ${item.section}, expected ${expSec})`);
    }

    if (typeof item.word !== 'string' || !isValidPanelWord(item.word)) {
      errors.push(`${prefix}: word must match /^[a-z]+$/ (got "${item.word}")`);
    } else {
      if (seenWords.has(item.word)) {
        errors.push(`${prefix}: duplicate word "${item.word}" (first seen at #${seenWords.get(item.word)})`);
      }
      seenWords.set(item.word, item.id);

      // Verify panel generation for every character
      try {
        const panels = generateWordPanels(item.word);
        if (panels.length !== item.word.length) {
          errors.push(`${prefix}: panel count mismatch`);
        }
        for (let ci = 0; ci < panels.length; ci++) {
          const p = panels[ci];
          if (p.length !== 4 || new Set(p).size !== 4 || !p.includes(item.word[ci])) {
            errors.push(`${prefix}: invalid panel at char ${ci}`);
          }
        }
      } catch (e) {
        errors.push(`${prefix}: panel generation failed: ${e.message}`);
      }
    }

    if (!ALLOWED_POS.has(item.pos)) {
      errors.push(`${prefix}: invalid pos "${item.pos}"`);
    }
    if (!ALLOWED_THEMES.has(item.themeTag)) {
      errors.push(`${prefix}: invalid themeTag "${item.themeTag}"`);
    }

    const stringFields = [
      'meaning',
      'phonetic',
      'etymology',
      'exampleEn',
      'exampleJa',
      'confusables',
    ];
    for (const f of stringFields) {
      if (typeof item[f] !== 'string' || item[f].trim().length === 0) {
        errors.push(`${prefix}: field "${f}" is empty`);
      }
    }

    if (typeof item.meaning === 'string' && /[A-Za-z]/.test(item.meaning)) {
      errors.push(`${prefix}: meaning contains ASCII letters: "${item.meaning}"`);
    }

    if (
      !Array.isArray(item.subMeanings) ||
      item.subMeanings.length === 0 ||
      item.subMeanings.some((s) => typeof s !== 'string' || s.trim().length === 0)
    ) {
      errors.push(`${prefix}: subMeanings must be a non-empty string[]`);
    } else if (item.subMeanings.some((s) => /[A-Za-z]/.test(s))) {
      errors.push(`${prefix}: subMeanings contains ASCII letters: ${JSON.stringify(item.subMeanings)}`);
    }

    if (typeof item.word === 'string' && typeof item.exampleEn === 'string') {
      const rx = buildWordMatchRegex(item.word);
      if (!rx.test(item.exampleEn)) {
        errors.push(`${prefix}: exampleEn does not contain "${item.word}": "${item.exampleEn}"`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`Validation FAILED with ${errors.length} error(s):`);
    for (const err of errors.slice(0, 60)) {
      console.error('  -', err);
    }
    if (errors.length > 60) {
      console.error(`  ... and ${errors.length - 60} more`);
    }
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(allWords, null, 2) + '\n', 'utf8');
  console.log(`Validation PASSED! Bundled ${allWords.length} unique words to ${OUTPUT_PATH}`);
}

validateAndBundle();
