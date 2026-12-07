import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  changeAccountPin,
  deleteAccount,
  getActiveAccount,
  listAccounts,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '../src/storage/auth.ts';
import {
  addBattleRecord,
  computeLocalRankings,
  loadProgress,
  parseBackup,
  recordWordAttempt,
  saveProgress,
  serializeBackup,
  toggleBookmark,
} from '../src/storage/progress.ts';

function createMockStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

describe('4-digit PIN authentication (salted SHA-256) & account data isolation', () => {
  it('registers with full-width digits, validates constraints, and never stores plaintext PIN', async () => {
    const store = createMockStorage();

    // Rejects invalid name / PIN / mismatch
    const badName = await registerAccount('123456789012345678901', '1234', '1234', store);
    assert.equal(badName.ok, false);

    const badPin = await registerAccount('Alice', '123', '123', store);
    assert.equal(badPin.ok, false);

    const mismatch = await registerAccount('Alice', '1234', '5678', store);
    assert.equal(mismatch.ok, false);

    // Full-width digits auto-convert cleanly
    const reg = await registerAccount('Alice', '１２３４', '1234', store);
    assert.equal(reg.ok, true);
    assert.equal(reg.account.name, 'Alice');
    assert.match(reg.account.salt, /^[0-9a-f]{32}$/);
    assert.match(reg.account.pinHash, /^[0-9a-f]{64}$/);

    // Verify plaintext PIN is NOT anywhere in storage
    const serialized = JSON.stringify(store.dump());
    assert.ok(!serialized.includes('1234'));
    assert.ok(!serialized.includes('１２３４'));

    // Duplicate name rejected (case-insensitive)
    const dup = await registerAccount('alice', '9999', '9999', store);
    assert.equal(dup.ok, false);
  });

  it('logs in, changes PIN with new salt, and isolates per-account progress completely', async () => {
    const store = createMockStorage();

    const rA = await registerAccount('Sakura', '2468', '2468', store);
    assert.equal(rA.ok, true);
    const sakura = rA.account;

    // Record progress for Sakura
    let pSakura = loadProgress(sakura.id, store);
    pSakura = recordWordAttempt(pSakura, 1, true);
    pSakura = recordWordAttempt(pSakura, 1, true); // mastered
    pSakura = toggleBookmark(pSakura, 42);
    pSakura = addBattleRecord(pSakura, {
      id: 'b1',
      playedAt: new Date().toISOString(),
      gameMode: 'cpu-1v1',
      answerMode: 'ja-to-en-panel',
      difficulty: 'hard',
      won: true,
      rank: 1,
      playerScore: 50,
      playerWrong: 1,
      totalQuestions: 6,
      correctCount: 5,
      accuracy: 83,
      label: 'Test 1v1',
    });
    saveProgress(sakura.id, pSakura, store);

    logoutAccount(store);
    assert.equal(getActiveAccount(store), null);

    // Register second account Ren
    const rB = await registerAccount('Ren', '1357', '1357', store);
    assert.equal(rB.ok, true);
    const ren = rB.account;

    // Verify complete isolation: Ren sees zero of Sakura's data
    const pRen = loadProgress(ren.id, store);
    assert.equal(Object.keys(pRen.stats).length, 0);
    assert.equal(pRen.bookmarks.length, 0);
    assert.equal(pRen.battleHistory.length, 0);
    assert.equal(pRen.totalAnswered, 0);

    // Local rankings place Sakura #1 above Ren #2
    const rankings = computeLocalRankings(listAccounts(store), store);
    assert.equal(rankings.length, 2);
    assert.equal(rankings[0].name, 'Sakura');
    assert.equal(rankings[0].masteredCount, 1);
    assert.equal(rankings[0].battleWins, 1);
    assert.equal(rankings[1].name, 'Ren');

    // Wrong PIN fails login
    const badLogin = await loginAccount('Sakura', '0000', store);
    assert.equal(badLogin.ok, false);

    // Correct PIN (full-width) succeeds
    const okLogin = await loginAccount('Sakura', '２４６８', store);
    assert.equal(okLogin.ok, true);
    assert.equal(getActiveAccount(store)?.id, sakura.id);

    // Change PIN rotates salt & invalidates old PIN
    const oldSalt = sakura.salt;
    const chg = await changeAccountPin(sakura.id, '2468', '9090', '９０９０', store);
    assert.equal(chg.ok, true);
    assert.notEqual(chg.account.salt, oldSalt);

    const oldPinTry = await loginAccount('Sakura', '2468', store);
    assert.equal(oldPinTry.ok, false);
    const newPinTry = await loginAccount('Sakura', '9090', store);
    assert.equal(newPinTry.ok, true);

    // Backup & restore roundtrip
    const backupText = serializeBackup('Sakura', pSakura);
    const parsed = parseBackup(backupText);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.progress.bookmarks[0], 42);
    assert.equal(parsed.progress.stats['1'].mastered, true);

    // Delete Sakura with wrong PIN fails; right PIN deletes account + progress
    const badDel = await deleteAccount(sakura.id, '1111', store);
    assert.equal(badDel.ok, false);

    const okDel = await deleteAccount(sakura.id, '9090', store);
    assert.equal(okDel.ok, true);
    assert.equal(listAccounts(store).length, 1);
    assert.equal(loadProgress(sakura.id, store).totalAnswered, 0);
  });
});
