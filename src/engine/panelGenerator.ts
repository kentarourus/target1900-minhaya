import type { WordEntry } from '../types.ts';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

// Confusable letters prioritized for each target letter (vowels -> vowels, classic L/R, B/V/P/F, C/S/K/Z, M/N, etc.)
const CONFUSABLE_MAP: Record<string, string[]> = {
  a: ['e', 'o', 'u', 'i', 'y'],
  e: ['a', 'i', 'o', 'u', 'y'],
  i: ['e', 'y', 'a', 'u', 'o'],
  o: ['u', 'a', 'e', 'i', 'w'],
  u: ['o', 'a', 'e', 'i', 'v'],
  y: ['i', 'e', 'j', 'g', 'u'],
  b: ['v', 'p', 'd', 'f', 'm'],
  c: ['s', 'k', 'z', 'q', 'g'],
  d: ['t', 'b', 'g', 'p', 'n'],
  f: ['v', 'p', 'h', 'b', 'w'],
  g: ['j', 'k', 'c', 'd', 'q'],
  h: ['f', 'w', 'n', 'k', 'y'],
  j: ['g', 'y', 'z', 'c', 'i'],
  k: ['c', 'g', 'q', 't', 'x'],
  l: ['r', 'n', 't', 'd', 'i'],
  m: ['n', 'w', 'b', 'v', 'p'],
  n: ['m', 'r', 'l', 'd', 't'],
  p: ['b', 'f', 'v', 't', 'q'],
  q: ['c', 'k', 'g', 'p', 'x'],
  r: ['l', 'n', 't', 'w', 'd'],
  s: ['c', 'z', 'x', 't', 'f'],
  t: ['d', 'p', 'r', 'l', 's'],
  v: ['b', 'f', 'w', 'u', 'p'],
  w: ['v', 'm', 'u', 'f', 'h'],
  x: ['s', 'z', 'c', 'k', 'q'],
  z: ['s', 'x', 'c', 'j', 'g'],
};

export function isValidPanelWord(word: string): boolean {
  return /^[a-z]+$/.test(word);
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates a 4-choice lowercase alphabet panel for a single character,
 * prioritizing confusing vowels and consonants.
 */
export function generateCharPanel(
  targetChar: string,
  rng: () => number = Math.random,
): string[] {
  const ch = targetChar.toLowerCase();
  if (!/^[a-z]$/.test(ch)) {
    throw new Error(`Invalid panel character: "${targetChar}"`);
  }

  const primaryPool = (CONFUSABLE_MAP[ch] ?? []).filter((c) => c !== ch);
  const shuffledPrimary = shuffleInPlace([...primaryPool], rng);

  const chosen = new Set<string>([ch]);

  // Pick 2 confusable letters first, then either 1 more confusable (75%) or random letter (25%)
  for (const cand of shuffledPrimary) {
    if (chosen.size >= 3) break;
    chosen.add(cand);
  }

  if (chosen.size < 4) {
    const useExtraConfusable = rng() < 0.75;
    if (useExtraConfusable) {
      for (const cand of shuffledPrimary) {
        if (!chosen.has(cand)) {
          chosen.add(cand);
          break;
        }
      }
    }
  }

  if (chosen.size < 4) {
    const fallback = shuffleInPlace(
      ALPHABET.filter((c) => !chosen.has(c)),
      rng,
    );
    for (const cand of fallback) {
      if (chosen.size >= 4) break;
      chosen.add(cand);
    }
  }

  return shuffleInPlace([...chosen], rng);
}

/**
 * Generates 4-choice panels for every letter of a word.
 */
export function generateWordPanels(
  word: string,
  rng: () => number = Math.random,
): string[][] {
  const normalized = word.trim().toLowerCase();
  if (!isValidPanelWord(normalized)) {
    throw new Error(`Word "${word}" contains characters outside a-z`);
  }
  return [...normalized].map((ch) => generateCharPanel(ch, rng));
}

export interface MeaningChoice {
  wordId: number;
  text: string;
  isCorrect: boolean;
}

/**
 * Generates 4 Japanese meaning choices for EN->JA mode, preferring distractors
 * with matching POS and part/theme for realistic difficulty.
 */
export function generateMeaningChoices(
  target: WordEntry,
  pool: WordEntry[],
  rng: () => number = Math.random,
): MeaningChoice[] {
  const usedTexts = new Set<string>([target.meaning]);
  const samePosSamePart: WordEntry[] = [];
  const samePos: WordEntry[] = [];
  const others: WordEntry[] = [];

  for (const item of pool) {
    if (item.id === target.id || item.word === target.word) continue;
    if (item.meaning === target.meaning) continue;
    if (item.pos === target.pos && item.part === target.part) {
      samePosSamePart.push(item);
    } else if (item.pos === target.pos) {
      samePos.push(item);
    } else {
      others.push(item);
    }
  }

  const distractors: MeaningChoice[] = [];
  const tiers = [samePosSamePart, samePos, others];

  for (const tier of tiers) {
    if (distractors.length >= 3) break;
    const shuffled = shuffleInPlace([...tier], rng);
    for (const cand of shuffled) {
      if (distractors.length >= 3) break;
      if (usedTexts.has(cand.meaning)) continue;
      usedTexts.add(cand.meaning);
      distractors.push({
        wordId: cand.id,
        text: cand.meaning,
        isCorrect: false,
      });
    }
  }

  const choices: MeaningChoice[] = [
    { wordId: target.id, text: target.meaning, isCorrect: true },
    ...distractors,
  ];
  return shuffleInPlace(choices, rng);
}
