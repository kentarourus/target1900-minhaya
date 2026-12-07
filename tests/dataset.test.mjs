import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  generateWordPanels,
  isValidPanelWord,
} from '../src/engine/panelGenerator.ts';
import {
  buildWordMatchRegex,
  maskWordInExample,
} from '../src/engine/normalizer.ts';

const wordsPath = path.resolve('src/data/words.json');
const words = JSON.parse(fs.readFileSync(wordsPath, 'utf8'));

describe('1900-word dataset integrity', () => {
  it('contains exactly 1900 words across 19 sections (Part 1: 800, Part 2: 700, Part 3: 400)', () => {
    assert.equal(words.length, 1900);

    const partCounts = { 1: 0, 2: 0, 3: 0 };
    const sectionCounts = new Map();
    for (const w of words) {
      partCounts[w.part] = (partCounts[w.part] || 0) + 1;
      sectionCounts.set(w.section, (sectionCounts.get(w.section) || 0) + 1);
    }

    assert.equal(partCounts[1], 800);
    assert.equal(partCounts[2], 700);
    assert.equal(partCounts[3], 400);
    assert.equal(sectionCounts.size, 19);
    for (let s = 1; s <= 19; s++) {
      assert.equal(sectionCounts.get(s), 100, `Section ${s} must have 100 words`);
    }
  });

  it('has exact IDs 1..1900 with zero gaps and zero duplicate words', () => {
    const seenWords = new Set();
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      assert.equal(w.id, i + 1);
      assert.equal(w.section, Math.ceil(w.id / 100));
      assert.equal(w.part, w.id <= 800 ? 1 : w.id <= 1500 ? 2 : 3);
      assert.ok(isValidPanelWord(w.word), `Invalid word "${w.word}" at #${w.id}`);
      assert.ok(!seenWords.has(w.word), `Duplicate word "${w.word}" at #${w.id}`);
      seenWords.add(w.word);
    }
    assert.equal(seenWords.size, 1900);
  });

  it('has all 13 fields non-empty and no ASCII leakage in Japanese meanings', () => {
    const reqStrFields = [
      'word',
      'pos',
      'meaning',
      'phonetic',
      'etymology',
      'exampleEn',
      'exampleJa',
      'confusables',
      'themeTag',
    ];
    for (const w of words) {
      for (const f of reqStrFields) {
        assert.equal(typeof w[f], 'string', `#${w.id}.${f} must be string`);
        assert.ok(w[f].trim().length > 0, `#${w.id}.${f} must be non-empty`);
      }
      assert.ok(
        Array.isArray(w.subMeanings) && w.subMeanings.length > 0,
        `#${w.id}.subMeanings must be non-empty array`,
      );
      assert.ok(
        !/[A-Za-z]/.test(w.meaning),
        `#${w.id}.meaning leaks ASCII: ${w.meaning}`,
      );
      for (const sm of w.subMeanings) {
        assert.ok(sm.trim().length > 0);
        assert.ok(!/[A-Za-z]/.test(sm), `#${w.id}.subMeanings leaks ASCII: ${sm}`);
      }
    }
  });

  it('has valid exampleEn containing the target word and cleanly maskable for fill-in-the-blank', () => {
    for (const w of words) {
      const rx = buildWordMatchRegex(w.word);
      assert.ok(
        rx.test(w.exampleEn),
        `#${w.id} (${w.word}) missing in exampleEn: ${w.exampleEn}`,
      );
      const masked = maskWordInExample(w.exampleEn, w.word);
      assert.ok(
        masked.includes('_____'),
        `#${w.id} (${w.word}) was not masked in exampleEn`,
      );
    }
  });

  it('generates valid 4-choice panels for every letter of all 1900 words', () => {
    let totalPanels = 0;
    for (const w of words) {
      const panels = generateWordPanels(w.word);
      assert.equal(panels.length, w.word.length);
      for (let ci = 0; ci < panels.length; ci++) {
        const panel = panels[ci];
        assert.equal(panel.length, 4);
        assert.equal(new Set(panel).size, 4);
        assert.ok(panel.includes(w.word[ci]));
        for (const ch of panel) {
          assert.match(ch, /^[a-z]$/);
        }
        totalPanels++;
      }
    }
    assert.ok(totalPanels > 10000, `Expected >10000 panels, got ${totalPanels}`);
  });
});
