import type {
  AccountRecord,
  BattleRecord,
  UserProgress,
  UserSettings,
  WordEntry,
  WordStat,
} from '../types.ts';
import { PROGRESS_KEY_PREFIX, type StorageLike } from './auth.ts';

function getDefaultStorage(): StorageLike {
  if (typeof globalThis.localStorage !== 'undefined') {
    return globalThis.localStorage;
  }
  throw new Error('localStorage is not available; pass a StorageLike instance');
}

export const DEFAULT_SETTINGS: UserSettings = {
  answerMode: 'ja-to-en-panel',
  timerPreset: 'official',
  cpuDifficulty: 'normal',
  sfxMuted: false,
  autoSpeakEn: true,
  speechRate: 1.0,
  textSpeedMs: 55,
};

export function createEmptyProgress(): UserProgress {
  return {
    stats: {},
    bookmarks: [],
    battleHistory: [],
    customWords: [],
    settings: { ...DEFAULT_SETTINGS },
    totalAnswered: 0,
    totalCorrect: 0,
    bestStreak: 0,
    currentStreak: 0,
  };
}

export function loadProgress(
  accountId: string,
  storage: StorageLike = getDefaultStorage(),
): UserProgress {
  try {
    const raw = storage.getItem(`${PROGRESS_KEY_PREFIX}${accountId}`);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      stats: parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      battleHistory: Array.isArray(parsed.battleHistory) ? parsed.battleHistory : [],
      customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings && typeof parsed.settings === 'object'
          ? parsed.settings
          : {}),
      },
      totalAnswered: Number(parsed.totalAnswered) || 0,
      totalCorrect: Number(parsed.totalCorrect) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      currentStreak: Number(parsed.currentStreak) || 0,
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(
  accountId: string,
  progress: UserProgress,
  storage: StorageLike = getDefaultStorage(),
): void {
  storage.setItem(`${PROGRESS_KEY_PREFIX}${accountId}`, JSON.stringify(progress));
}

export function recordWordAttempt(
  progress: UserProgress,
  wordId: number,
  correct: boolean,
  nowIso: string = new Date().toISOString(),
): UserProgress {
  const key = String(wordId);
  const prev: WordStat = progress.stats[key] ?? {
    seen: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    mastered: false,
    lastSeenAt: nowIso,
  };

  const seen = prev.seen + 1;
  const correctCount = prev.correct + (correct ? 1 : 0);
  const wrongCount = prev.wrong + (correct ? 0 : 1);
  const streak = correct ? prev.streak + 1 : 0;
  const mastered =
    streak >= 2 || (correctCount >= 3 && correctCount / seen >= 0.75);

  const nextStat: WordStat = {
    seen,
    correct: correctCount,
    wrong: wrongCount,
    streak,
    mastered,
    lastSeenAt: nowIso,
    lastWrongAt: correct ? prev.lastWrongAt : nowIso,
  };

  const nextCurrentStreak = correct ? progress.currentStreak + 1 : 0;
  const nextBestStreak = Math.max(progress.bestStreak, nextCurrentStreak);

  return {
    ...progress,
    stats: {
      ...progress.stats,
      [key]: nextStat,
    },
    totalAnswered: progress.totalAnswered + 1,
    totalCorrect: progress.totalCorrect + (correct ? 1 : 0),
    currentStreak: nextCurrentStreak,
    bestStreak: nextBestStreak,
  };
}

export function toggleBookmark(
  progress: UserProgress,
  wordId: number,
): UserProgress {
  const exists = progress.bookmarks.includes(wordId);
  const bookmarks = exists
    ? progress.bookmarks.filter((id) => id !== wordId)
    : [...progress.bookmarks, wordId];
  return { ...progress, bookmarks };
}

export function addBattleRecord(
  progress: UserProgress,
  record: BattleRecord,
): UserProgress {
  return {
    ...progress,
    battleHistory: [record, ...progress.battleHistory].slice(0, 100),
  };
}

export function mergeCustomWords(
  progress: UserProgress,
  newWords: WordEntry[],
): UserProgress {
  const existing = new Set(progress.customWords.map((w) => w.word));
  const filtered = newWords.filter((w) => !existing.has(w.word));
  return {
    ...progress,
    customWords: [...progress.customWords, ...filtered],
  };
}

export function removeCustomWord(
  progress: UserProgress,
  wordId: number,
): UserProgress {
  return {
    ...progress,
    customWords: progress.customWords.filter((w) => w.id !== wordId),
  };
}

export interface LocalRankingRow {
  accountId: string;
  name: string;
  masteredCount: number;
  seenCount: number;
  totalAnswered: number;
  accuracy: number;
  bestStreak: number;
  battleWins: number;
}

export function computeLocalRankings(
  accounts: AccountRecord[],
  storage: StorageLike = getDefaultStorage(),
): LocalRankingRow[] {
  const rows: LocalRankingRow[] = accounts.map((acc) => {
    const p = loadProgress(acc.id, storage);
    const statValues = Object.values(p.stats);
    const masteredCount = statValues.filter((s) => s.mastered).length;
    const seenCount = statValues.filter((s) => s.seen > 0).length;
    const accuracy =
      p.totalAnswered > 0
        ? Math.round((p.totalCorrect / p.totalAnswered) * 100)
        : 0;
    const battleWins = p.battleHistory.filter(
      (b) => b.gameMode !== 'solo' && b.won,
    ).length;

    return {
      accountId: acc.id,
      name: acc.name,
      masteredCount,
      seenCount,
      totalAnswered: p.totalAnswered,
      accuracy,
      bestStreak: p.bestStreak,
      battleWins,
    };
  });

  return rows.sort((a, b) => {
    if (b.masteredCount !== a.masteredCount)
      return b.masteredCount - a.masteredCount;
    if (b.battleWins !== a.battleWins) return b.battleWins - a.battleWins;
    if (b.totalAnswered !== a.totalAnswered)
      return b.totalAnswered - a.totalAnswered;
    return b.accuracy - a.accuracy;
  });
}

export interface BackupPayload {
  schemaVersion: 1;
  app: 'target1900-minhaya';
  exportedAt: string;
  accountName: string;
  progress: UserProgress;
}

export function serializeBackup(
  accountName: string,
  progress: UserProgress,
): string {
  const payload: BackupPayload = {
    schemaVersion: 1,
    app: 'target1900-minhaya',
    exportedAt: new Date().toISOString(),
    accountName,
    progress,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackup(
  rawJson: string,
): { ok: true; progress: UserProgress; accountName: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (
      !parsed ||
      parsed.app !== 'target1900-minhaya' ||
      !parsed.progress ||
      typeof parsed.progress !== 'object'
    ) {
      return {
        ok: false,
        error: 'ターゲット1900早押しマスターの有効なバックアップJSONではありません。',
      };
    }
    const p = parsed.progress;
    const restored: UserProgress = {
      stats: p.stats && typeof p.stats === 'object' ? p.stats : {},
      bookmarks: Array.isArray(p.bookmarks) ? p.bookmarks : [],
      battleHistory: Array.isArray(p.battleHistory) ? p.battleHistory : [],
      customWords: Array.isArray(p.customWords) ? p.customWords : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(p.settings && typeof p.settings === 'object' ? p.settings : {}),
      },
      totalAnswered: Number(p.totalAnswered) || 0,
      totalCorrect: Number(p.totalCorrect) || 0,
      bestStreak: Number(p.bestStreak) || 0,
      currentStreak: Number(p.currentStreak) || 0,
    };
    return {
      ok: true,
      progress: restored,
      accountName: parsed.accountName || 'バックアップ',
    };
  } catch {
    return { ok: false, error: 'JSONファイルの読み込みに失敗しました。' };
  }
}
