import type { SoloFilterConfig, UserProgress, WordEntry } from '../types.ts';

export function getBlock50Range(block50: number): [number, number] {
  const start = (block50 - 1) * 50 + 1;
  return [start, start + 49];
}

export function getBlock50Label(block50: number): string {
  const [start, end] = getBlock50Range(block50);
  const section = Math.ceil(block50 / 2);
  const half = block50 % 2 === 1 ? '前半' : '後半';
  return `Sec.${section} ${half} (No.${start}〜${end})`;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function filterQuizWords(
  baseWords: WordEntry[],
  config: SoloFilterConfig,
  progress: UserProgress,
  rng: () => number = Math.random,
): WordEntry[] {
  const allWords = config.includeCustom
    ? [...baseWords, ...(progress.customWords ?? [])]
    : [...baseWords];

  let pool: WordEntry[];

  if (config.customWordIds && config.customWordIds.length > 0) {
    const idSet = new Set(config.customWordIds);
    pool = allWords.filter((w) => idSet.has(w.id));
  } else {
    pool = allWords.filter((w) => {
      if (w.isCustom) return config.includeCustom;

      if (config.specificBlock50 !== null) {
        const [start, end] = getBlock50Range(config.specificBlock50);
        return w.id >= start && w.id <= end;
      }

      if (config.parts.length > 0 && !config.parts.includes(w.part)) {
        return false;
      }

      if (config.sections.length > 0 && !config.sections.includes(w.section)) {
        return false;
      }

      if (config.halfBlock !== 'all') {
        const offsetInSection = ((w.id - 1) % 100) + 1; // 1..100
        if (config.halfBlock === 'first50' && offsetInSection > 50) return false;
        if (config.halfBlock === 'second50' && offsetInSection <= 50) return false;
      }

      return true;
    });
  }

  const bookmarkSet = new Set(progress.bookmarks ?? []);

  if (config.target === 'unseen') {
    pool = pool.filter((w) => {
      const st = progress.stats[String(w.id)];
      return !st || st.seen === 0;
    });
  } else if (config.target === 'bookmarked') {
    pool = pool.filter((w) => bookmarkSet.has(w.id));
  } else if (config.target === 'weak') {
    const weakOnly = pool.filter((w) => {
      const st = progress.stats[String(w.id)];
      return st && (st.wrong > 0 || (st.seen > 0 && !st.mastered));
    });
    if (weakOnly.length > 0) {
      pool = weakOnly;
    }
    // Sort by weakness severity (wrong count & error rate) with slight jitter
    pool = [...pool].sort((a, b) => {
      const sa = progress.stats[String(a.id)];
      const sb = progress.stats[String(b.id)];
      const scoreA = sa
        ? sa.wrong * 3 - sa.streak + (sa.wrong / Math.max(1, sa.seen)) * 4
        : 0;
      const scoreB = sb
        ? sb.wrong * 3 - sb.streak + (sb.wrong / Math.max(1, sb.seen)) * 4
        : 0;
      if (Math.abs(scoreB - scoreA) > 0.25) return scoreB - scoreA;
      return rng() - 0.5;
    });
  }

  if (config.target !== 'weak') {
    pool = shuffle(pool, rng);
  }

  if (config.questionCount > 0 && pool.length > config.questionCount) {
    return pool.slice(0, config.questionCount);
  }
  return pool;
}
