import type { WordEntry } from '../types.ts';

/**
 * Converts full-width digits (０-９) to half-width ASCII digits (0-9).
 */
export function normalizeFullWidthDigits(input: string): string {
  return input.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
}

/**
 * Normalizes an English typing answer for fair comparison.
 */
export function normalizeEnglishAnswer(input: string): string {
  return input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/**
 * Normalizes a Japanese meaning answer: NFKC, strips parenthetical notes,
 * leading particles like を/に/の/～, and punctuation/whitespace.
 */
export function normalizeJapaneseAnswer(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[〔\[][^〕\]]*[〕\]]/g, '')
    .replace(/[～〜~・･。、.,;；:：!！?？\s　「」『』]/g, '')
    .replace(/^(を|に|が|で|へ|と|の|から|より|して)/, '')
    .trim();
}

export function isEnglishAnswerMatch(input: string, entry: WordEntry): boolean {
  const norm = normalizeEnglishAnswer(input);
  return norm.length > 0 && norm === normalizeEnglishAnswer(entry.word);
}

/**
 * Splits compound Japanese glosses separated by semicolons/commas into matchable candidates.
 */
function expandJapaneseCandidates(entry: WordEntry): string[] {
  const rawList = [entry.meaning, ...(entry.subMeanings ?? [])];
  const expanded = new Set<string>();
  for (const raw of rawList) {
    const parts = raw.split(/[；;，,、／/]/);
    for (const part of parts) {
      const cleaned = normalizeJapaneseAnswer(part);
      if (cleaned.length > 0) {
        expanded.add(cleaned);
        // Also strip trailing "する" / "な" / "の" / "に" / "だ" for flexible typing acceptance
        const stem = cleaned.replace(/(する|させる|される|になる|な|の|的)$/, '');
        if (stem.length >= 2) {
          expanded.add(stem);
        }
      }
    }
  }
  return [...expanded];
}

export function isJapaneseAnswerMatch(input: string, entry: WordEntry): boolean {
  const norm = normalizeJapaneseAnswer(input);
  if (norm.length === 0) return false;
  const normStem = norm.replace(/(する|させる|される|になる|な|の|的)$/, '');

  const candidates = expandJapaneseCandidates(entry);
  for (const cand of candidates) {
    if (norm === cand) return true;
    if (normStem.length >= 2 && normStem === cand) return true;
    if (norm.length >= 2 && cand.length >= 2) {
      if (cand.includes(norm) && norm.length >= Math.min(3, cand.length)) {
        return true;
      }
      if (norm.includes(cand) && cand.length >= 2) {
        return true;
      }
    }
  }
  return false;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds an array of stem regex patterns covering regular English inflections
 * so fill-in-the-blank questions reliably mask the target word in exampleEn.
 */
export function buildWordMatchRegex(word: string): RegExp {
  const w = word.trim().toLowerCase();
  const patterns: string[] = [escapeRegExp(w)];

  // Regular suffixes
  patterns.push(`${escapeRegExp(w)}(?:s|es|ed|d|ing|er|est|ly|al|ive|ion|ation|ment|ness)`);

  // Silent-e drop: create -> creating, created, creates
  if (w.endsWith('e') && w.length >= 3) {
    const stem = escapeRegExp(w.slice(0, -1));
    patterns.push(`${stem}(?:ing|ed|er|est|es|ation|ion)`);
  }
  // Consonant + y -> ies / ied / ier / iest / ily
  if (w.endsWith('y') && w.length >= 3) {
    const stem = escapeRegExp(w.slice(0, -1));
    patterns.push(`${stem}(?:ies|ied|ier|iest|ily)`);
  }
  // Doubled final consonant: stop -> stopped / stopping
  if (w.length >= 3 && /[bcdfghjklmnpqrstvwxz]$/.test(w)) {
    const last = escapeRegExp(w[w.length - 1]);
    patterns.push(`${escapeRegExp(w)}${last}(?:ed|ing|er|est)`);
  }
  // Irregular -f/-fe -> -ves
  if (w.endsWith('f') && w.length >= 3) {
    patterns.push(`${escapeRegExp(w.slice(0, -1))}ves`);
  }
  if (w.endsWith('fe') && w.length >= 4) {
    patterns.push(`${escapeRegExp(w.slice(0, -2))}ves`);
  }

  return new RegExp(`\\b(?:${patterns.join('|')})\\b`, 'gi');
}

/**
 * Masks occurrences of the target word in exampleEn with "_____" for fill-in-the-blank clues.
 */
export function maskWordInExample(exampleEn: string, word: string): string {
  if (!exampleEn || !word) return exampleEn;
  const rx = buildWordMatchRegex(word);
  return exampleEn.replace(rx, '_____');
}
