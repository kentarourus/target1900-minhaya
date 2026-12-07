import type { PartNumber, WordEntry } from '../types.ts';
import { isValidPanelWord } from './panelGenerator.ts';

export interface CustomImportResult {
  entries: WordEntry[];
  skipped: { line: number; reason: string }[];
}

function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      // skip CR
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function buildCustomEntry(
  raw: Record<string, unknown>,
  nextId: number,
): WordEntry | { error: string } {
  const word = String(raw.word ?? '').trim().toLowerCase();
  const meaning = String(raw.meaning ?? '').trim();

  if (!word) return { error: '英単語 (word) が空です' };
  if (!isValidPanelWord(word)) {
    return { error: `英単語 "${word}" は半角英小文字 (a-z) のみ対応です` };
  }
  if (!meaning) return { error: `単語 "${word}" の意味 (meaning) が空です` };

  const rawSubs = raw.subMeanings;
  let subMeanings: string[];
  if (Array.isArray(rawSubs)) {
    subMeanings = rawSubs.map((s) => String(s).trim()).filter(Boolean);
  } else if (typeof rawSubs === 'string' && rawSubs.trim()) {
    subMeanings = rawSubs
      .split(/[|；;／/]/)
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    subMeanings = [meaning];
  }
  if (subMeanings.length === 0) subMeanings = [meaning];

  const pos = String(raw.pos ?? '').trim() || '名詞';
  const phonetic = String(raw.phonetic ?? '').trim() || `/${word}/`;
  const etymology =
    String(raw.etymology ?? '').trim() || 'カスタム登録単語（自分だけの語呂・イメージで記憶）';
  const exampleEn =
    String(raw.exampleEn ?? '').trim() || `Please study the word ${word} carefully.`;
  const exampleJa =
    String(raw.exampleJa ?? '').trim() || `「${meaning}」という意味の単語をしっかり学習しよう。`;
  const confusables =
    String(raw.confusables ?? '').trim() || '綴りと発音の対応を確認して定着させよう。';
  const themeTag = String(raw.themeTag ?? '').trim() || 'カスタム単語';

  const rawPart = Number(raw.part);
  const part: PartNumber =
    rawPart === 1 || rawPart === 2 || rawPart === 3 ? rawPart : 1;
  const rawSection = Number(raw.section);
  const section =
    Number.isInteger(rawSection) && rawSection >= 1 && rawSection <= 19
      ? rawSection
      : 1;

  return {
    id: nextId,
    part,
    section,
    word,
    pos,
    meaning,
    subMeanings,
    phonetic,
    etymology,
    exampleEn,
    exampleJa,
    confusables,
    themeTag,
    isCustom: true,
  };
}

/**
 * Parses CSV or JSON text into custom WordEntry items starting from startId (default 10001).
 */
export function parseCustomVocabulary(
  rawText: string,
  existingWords: Set<string>,
  startId = 10001,
): CustomImportResult {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { entries: [], skipped: [{ line: 1, reason: '入力が空です' }] };
  }

  const entries: WordEntry[] = [];
  const skipped: { line: number; reason: string }[] = [];
  const seen = new Set<string>(existingWords);
  let nextId = startId;

  // JSON format
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return {
        entries: [],
        skipped: [{ line: 1, reason: 'JSONの構文エラーです' }],
      };
    }
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { words?: unknown[] }).words)
        ? (parsed as { words: unknown[] }).words
        : [];
    if (list.length === 0) {
      return {
        entries: [],
        skipped: [{ line: 1, reason: '配列形式の単語データが見つかりません' }],
      };
    }

    list.forEach((item, idx) => {
      if (!item || typeof item !== 'object') {
        skipped.push({ line: idx + 1, reason: 'オブジェクト形式ではありません' });
        return;
      }
      const res = buildCustomEntry(item as Record<string, unknown>, nextId);
      if ('error' in res) {
        skipped.push({ line: idx + 1, reason: res.error });
        return;
      }
      if (seen.has(res.word)) {
        skipped.push({ line: idx + 1, reason: `重複単語 "${res.word}" をスキップ` });
        return;
      }
      seen.add(res.word);
      entries.push(res);
      nextId++;
    });
    return { entries, skipped };
  }

  // CSV format
  const rows = parseCsvRows(trimmed);
  if (rows.length === 0) {
    return { entries: [], skipped: [{ line: 1, reason: '有効な行がありません' }] };
  }

  const headerLower = rows[0].map((h) => h.toLowerCase());
  const hasHeader =
    headerLower.includes('word') ||
    headerLower.includes('英単語') ||
    headerLower.includes('meaning') ||
    headerLower.includes('意味');

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const colIndex = (names: string[], fallbackIdx: number): number => {
    if (!hasHeader) return fallbackIdx;
    for (const n of names) {
      const idx = headerLower.indexOf(n);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxWord = colIndex(['word', '英単語', '単語'], 0);
  const idxMeaning = colIndex(['meaning', '意味', '日本語訳'], 1);
  const idxPos = colIndex(['pos', '品詞'], 2);
  const idxSub = colIndex(['submeanings', '派生訳', '別解'], 3);
  const idxPhonetic = colIndex(['phonetic', '発音', '発音記号'], 4);
  const idxEtymology = colIndex(['etymology', '語源'], 5);
  const idxExEn = colIndex(['exampleen', '例文'], 6);
  const idxExJa = colIndex(['exampleja', '和訳', '例文和訳'], 7);
  const idxConf = colIndex(['confusables', '紛らわしい語', '混同注意'], 8);
  const idxTag = colIndex(['themetag', 'テーマ', 'タグ'], 9);

  dataRows.forEach((cols, i) => {
    const lineNo = hasHeader ? i + 2 : i + 1;
    const get = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx] : '');
    const res = buildCustomEntry(
      {
        word: get(idxWord),
        meaning: get(idxMeaning),
        pos: get(idxPos),
        subMeanings: get(idxSub),
        phonetic: get(idxPhonetic),
        etymology: get(idxEtymology),
        exampleEn: get(idxExEn),
        exampleJa: get(idxExJa),
        confusables: get(idxConf),
        themeTag: get(idxTag),
      },
      nextId,
    );
    if ('error' in res) {
      skipped.push({ line: lineNo, reason: res.error });
      return;
    }
    if (seen.has(res.word)) {
      skipped.push({ line: lineNo, reason: `重複単語 "${res.word}" をスキップ` });
      return;
    }
    seen.add(res.word);
    entries.push(res);
    nextId++;
  });

  return { entries, skipped };
}
