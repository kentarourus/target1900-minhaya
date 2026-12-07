import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildSystematicCurriculum } from '../src/data/curriculum.ts';

const words = JSON.parse(fs.readFileSync(path.resolve('src/data/words.json'), 'utf8'));

describe('Systematic study curriculum coverage', () => {
  const curriculum = buildSystematicCurriculum(words);
  const validIdSet = new Set(words.map((w) => w.id));

  it('covers 100% of all 1900 words with zero dangling IDs', () => {
    assert.equal(curriculum.coveredWordIds.size, 1900);
    for (const g of curriculum.groups) {
      assert.ok(g.wordIds.length > 0, `Group ${g.id} must not be empty`);
      for (const id of g.wordIds) {
        assert.ok(validIdSet.has(id), `Group ${g.id} references unknown word ID ${id}`);
      }
    }
  });

  it('populates all 4 systematic categories (etymology, confusables, themes, pos)', () => {
    const byCat = {
      etymology: curriculum.groups.filter((g) => g.category === 'etymology'),
      confusables: curriculum.groups.filter((g) => g.category === 'confusables'),
      themes: curriculum.groups.filter((g) => g.category === 'themes'),
      pos: curriculum.groups.filter((g) => g.category === 'pos'),
    };

    assert.ok(byCat.etymology.length >= 10, 'Expected >=10 etymology map groups');
    assert.ok(byCat.confusables.length >= 20, 'Expected >=20 confusable spelling sets');
    assert.ok(byCat.themes.length >= 20, 'Expected >=20 synonym/theme groups');
    assert.ok(byCat.pos.length >= 10, 'Expected >=10 POS groups');
    assert.ok(curriculum.confusableRows.length >= 20);
  });

  it('covers all 1900 words in both POS groups and Semantic Theme groups independently', () => {
    const posIds = new Set();
    for (const g of curriculum.groups.filter((x) => x.category === 'pos')) {
      for (const id of g.wordIds) posIds.add(id);
    }
    assert.equal(posIds.size, 1900);

    const themeIds = new Set();
    for (const g of curriculum.groups.filter((x) => x.category === 'themes')) {
      for (const id of g.wordIds) themeIds.add(id);
    }
    assert.equal(themeIds.size, 1900);
  });
});
