import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  generateCharPanel,
  generateMeaningChoices,
  generateWordPanels,
} from '../src/engine/panelGenerator.ts';
import {
  isEnglishAnswerMatch,
  isJapaneseAnswerMatch,
  maskWordInExample,
  normalizeEnglishAnswer,
  normalizeFullWidthDigits,
  normalizeJapaneseAnswer,
} from '../src/engine/normalizer.ts';
import {
  apply1v1Answer,
  apply4pAnswer,
  CPU_DIFFICULTIES,
  createBattleState,
  getBattleStandings,
  RULES_1V1,
  RULES_4P,
} from '../src/engine/battleEngine.ts';
import { filterQuizWords, getBlock50Range } from '../src/engine/questionFilter.ts';
import { parseCustomVocabulary } from '../src/engine/customImport.ts';
import { createEmptyProgress, recordWordAttempt, toggleBookmark } from '../src/storage/progress.ts';

const words = JSON.parse(fs.readFileSync(path.resolve('src/data/words.json'), 'utf8'));

describe('Panel generator & meaning choices', () => {
  it('prioritizes confusable vowels and consonants', () => {
    const vowels = new Set(['a', 'e', 'i', 'o', 'u', 'y']);
    let vowelDistractors = 0;
    for (let i = 0; i < 100; i++) {
      const panel = generateCharPanel('a');
      assert.equal(panel.length, 4);
      assert.ok(panel.includes('a'));
      vowelDistractors += panel.filter((c) => c !== 'a' && vowels.has(c)).length;
    }
    // Should average well above 2 vowel distractors out of 3
    assert.ok(vowelDistractors >= 220, `Expected >=220 vowel distractors, got ${vowelDistractors}`);

    const lrSet = new Set(['r', 'n', 't', 'd', 'i']);
    let lrHits = 0;
    for (let i = 0; i < 100; i++) {
      const panel = generateCharPanel('l');
      lrHits += panel.filter((c) => c !== 'l' && lrSet.has(c)).length;
    }
    assert.ok(lrHits >= 220);
  });

  it('throws on non a-z characters', () => {
    assert.throws(() => generateCharPanel('1'));
    assert.throws(() => generateWordPanels('hello-world'));
  });

  it('generates 4 unique meaning choices preferring same POS', () => {
    const target = words[0];
    const choices = generateMeaningChoices(target, words);
    assert.equal(choices.length, 4);
    assert.equal(choices.filter((c) => c.isCorrect).length, 1);
    assert.equal(new Set(choices.map((c) => c.text)).size, 4);
  });
});

describe('Answer normalization & fill-in-the-blank masking', () => {
  it('converts full-width digits to half-width ASCII', () => {
    assert.equal(normalizeFullWidthDigits('１２３４'), '1234');
    assert.equal(normalizeFullWidthDigits('０９８７'), '0987');
    assert.equal(normalizeFullWidthDigits('a１b２'), 'a1b2');
  });

  it('matches English and Japanese answers flexibly', () => {
    const entry = words[0]; // #1 create
    assert.equal(normalizeEnglishAnswer('  CREATE! '), 'create');
    assert.equal(isEnglishAnswerMatch('Create', entry), true);
    assert.equal(isEnglishAnswerMatch('ｃｒｅａｔｅ', entry), true);
    assert.equal(isEnglishAnswerMatch('credit', entry), false);

    assert.equal(normalizeJapaneseAnswer('を創り出す（新しく）'), '創り出す');
    assert.equal(isJapaneseAnswerMatch(entry.meaning, entry), true);
    assert.equal(isJapaneseAnswerMatch(entry.meaning.replace(/^を/, ''), entry), true);
    assert.equal(isJapaneseAnswerMatch(entry.subMeanings[0], entry), true);
    assert.equal(isJapaneseAnswerMatch('まったく別の無関係な訳語', entry), false);
  });

  it('masks base and inflected forms in example sentences', () => {
    assert.equal(
      maskWordInExample('They are creating a better future.', 'create'),
      'They are _____ a better future.',
    );
    assert.equal(
      maskWordInExample('Cities grew rapidly across the region.', 'city'),
      '_____ grew rapidly across the region.',
    );
  });
});

describe('CPU battle scoring engine (1v1 & 4-player)', () => {
  it('enforces 1v1 rules: +10pt, 50pt win, 5x dobon', () => {
    let st = createBattleState('cpu-1v1', 'Taro', 'normal');
    assert.equal(st.winScore, RULES_1V1.winScore);

    for (let i = 0; i < 4; i++) {
      const r = apply1v1Answer(st, 'player', true);
      st = r.nextState;
      assert.equal(r.deltaScore, 10);
      assert.equal(st.finished, false);
    }
    const winRes = apply1v1Answer(st, 'player', true);
    assert.equal(winRes.nextState.finished, true);
    assert.equal(winRes.nextState.winnerId, 'player');
    assert.equal(winRes.nextState.participants[0].score, 50);

    // 5x dobon test
    let stDobon = createBattleState('cpu-1v1', 'Taro', 'hard');
    for (let i = 0; i < 4; i++) {
      const r = apply1v1Answer(stDobon, 'player', false);
      stDobon = r.nextState;
      assert.equal(r.triggeredDobon, false);
      assert.equal(stDobon.finished, false);
    }
    const fifth = apply1v1Answer(stDobon, 'player', false);
    assert.equal(fifth.triggeredDobon, true);
    assert.equal(fifth.nextState.finished, true);
    assert.equal(fifth.nextState.winnerId, 'cpu-1');
  });

  it('enforces 4-player rules: +20/+10, -20/-10, 80pt win, 5x dobon', () => {
    let st = createBattleState('cpu-4p', 'Hana', 'master');
    assert.equal(st.winScore, RULES_4P.winScore);
    let q = { correctSoFar: 0, actedIds: [] };

    // Wrong BEFORE 1st correct -> -20pt
    let step = apply4pAnswer(st, q, 'cpu-1', false);
    assert.equal(step.deltaScore, -20);
    st = step.nextState;
    q = step.nextQState;

    // 1抜け -> +20pt
    step = apply4pAnswer(st, q, 'player', true);
    assert.equal(step.correctRank, 1);
    assert.equal(step.deltaScore, 20);
    st = step.nextState;
    q = step.nextQState;

    // 2抜け -> +10pt
    step = apply4pAnswer(st, q, 'cpu-2', true);
    assert.equal(step.correctRank, 2);
    assert.equal(step.deltaScore, 10);
    st = step.nextState;
    q = step.nextQState;

    // Wrong AFTER 1抜け -> -10pt
    step = apply4pAnswer(st, q, 'cpu-3', false);
    assert.equal(step.deltaScore, -10);
    st = step.nextState;

    // 3 more 1抜け wins for player => 20 + 60 = 80pt win
    for (let i = 0; i < 3; i++) {
      const res = apply4pAnswer(st, { correctSoFar: 0, actedIds: [] }, 'player', true);
      st = res.nextState;
    }
    assert.equal(st.finished, true);
    assert.equal(st.winnerId, 'player');
    assert.equal(getBattleStandings(st)[0].id, 'player');
  });

  it('has 4 distinct CPU difficulties in ascending skill order', () => {
    const order = ['easy', 'normal', 'hard', 'master'];
    for (let i = 0; i < order.length - 1; i++) {
      const a = CPU_DIFFICULTIES[order[i]];
      const b = CPU_DIFFICULTIES[order[i + 1]];
      assert.ok(a.accuracy < b.accuracy);
      assert.ok(a.minBuzzRatio > b.minBuzzRatio);
    }
  });
});

describe('Question filter & custom CSV/JSON vocabulary import', () => {
  it('filters by Part, Section, 50-word blocks, weak, and bookmarks', () => {
    let prog = createEmptyProgress();
    prog = recordWordAttempt(prog, 1, false);
    prog = recordWordAttempt(prog, 2, true);
    prog = recordWordAttempt(prog, 2, true);
    prog = toggleBookmark(prog, 51);

    assert.deepEqual(getBlock50Range(1), [1, 50]);
    assert.deepEqual(getBlock50Range(38), [1851, 1900]);

    const block2 = filterQuizWords(
      words,
      {
        parts: [1, 2, 3],
        sections: [],
        halfBlock: 'all',
        specificBlock50: 2,
        target: 'all',
        questionCount: 0,
        includeCustom: false,
      },
      prog,
    );
    assert.equal(block2.length, 50);
    assert.ok(block2.every((w) => w.id >= 51 && w.id <= 100));

    const first50Sec1 = filterQuizWords(
      words,
      {
        parts: [1],
        sections: [1],
        halfBlock: 'first50',
        specificBlock50: null,
        target: 'all',
        questionCount: 10,
        includeCustom: false,
      },
      prog,
    );
    assert.equal(first50Sec1.length, 10);
    assert.ok(first50Sec1.every((w) => w.id >= 1 && w.id <= 50));

    const bmOnly = filterQuizWords(
      words,
      {
        parts: [1, 2, 3],
        sections: [],
        halfBlock: 'all',
        specificBlock50: null,
        target: 'bookmarked',
        questionCount: 0,
        includeCustom: false,
      },
      prog,
    );
    assert.equal(bmOnly.length, 1);
    assert.equal(bmOnly[0].id, 51);

    const weakOnly = filterQuizWords(
      words,
      {
        parts: [1],
        sections: [1],
        halfBlock: 'first50',
        specificBlock50: null,
        target: 'weak',
        questionCount: 0,
        includeCustom: false,
      },
      prog,
    );
    assert.equal(weakOnly.length, 1);
    assert.equal(weakOnly[0].id, 1);
  });

  it('imports CSV (with BOM) and JSON custom words while skipping duplicates/invalid rows', () => {
    const existing = new Set(words.map((w) => w.word));
    const csv = `\uFEFFword,meaning,pos\nzephyr,そよ風,名詞\ncreate,重複テスト,動詞\nbad-word,無効記号,名詞\n`;
    const resCsv = parseCustomVocabulary(csv, existing, 10001);
    assert.equal(resCsv.entries.length, 1);
    assert.equal(resCsv.entries[0].word, 'zephyr');
    assert.equal(resCsv.entries[0].id, 10001);
    assert.equal(resCsv.skipped.length, 2);

    const json = JSON.stringify([
      { word: 'serendipity', meaning: '思いがけない幸運', pos: '名詞' },
      { word: 'zephyr', meaning: 'そよ風' },
    ]);
    const resJson = parseCustomVocabulary(json, existing, 10002);
    assert.equal(resJson.entries.length, 2);
    assert.equal(resJson.entries[0].word, 'serendipity');
  });
});
