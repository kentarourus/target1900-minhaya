import React, { useMemo, useState } from 'react';
import type { UserProgress, WordEntry } from '../types.ts';
import { isSpeechSupported, speakEnglish } from '../audio/speech.ts';
import { CustomImportModal } from './CustomImportModal.tsx';

interface DictionaryTabProps {
  baseWords: WordEntry[];
  progress: UserProgress;
  onToggleBookmark: (wordId: number) => void;
  onImportCustomWords: (entries: WordEntry[]) => void;
  onRemoveCustomWord: (wordId: number) => void;
}

type RedSheetMode = 'off' | 'hide-en' | 'hide-ja';
type StatusFilter = 'all' | 'mastered' | 'learning' | 'weak' | 'unseen' | 'bookmarked';

const PAGE_SIZE = 50;

export const DictionaryTab: React.FC<DictionaryTabProps> = ({
  baseWords,
  progress,
  onToggleBookmark,
  onImportCustomWords,
  onRemoveCustomWord,
}) => {
  const [query, setQuery] = useState('');
  const [partFilter, setPartFilter] = useState<'all' | '1' | '2' | '3' | 'custom'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [posFilter, setPosFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [redSheet, setRedSheet] = useState<RedSheetMode>('off');
  const [peekIds, setPeekIds] = useState<Set<number>>(new Set());
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [showImport, setShowImport] = useState(false);

  const allWords = useMemo(
    () => [...baseWords, ...progress.customWords],
    [baseWords, progress.customWords],
  );

  const bookmarkSet = useMemo(() => new Set(progress.bookmarks), [progress.bookmarks]);

  const posOptions = useMemo(() => {
    const set = new Set<string>();
    for (const w of allWords) set.add(w.pos);
    return [...set];
  }, [allWords]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allWords.filter((w) => {
      if (partFilter === 'custom') {
        if (!w.isCustom) return false;
      } else if (partFilter !== 'all') {
        if (w.isCustom || String(w.part) !== partFilter) return false;
      }

      if (sectionFilter !== 'all' && (w.isCustom || String(w.section) !== sectionFilter)) {
        return false;
      }

      if (posFilter !== 'all' && w.pos !== posFilter) return false;

      const st = progress.stats[String(w.id)];
      if (statusFilter === 'mastered' && !st?.mastered) return false;
      if (statusFilter === 'learning' && (!st || st.seen === 0 || st.mastered)) return false;
      if (statusFilter === 'weak' && (!st || st.wrong === 0)) return false;
      if (statusFilter === 'unseen' && st && st.seen > 0) return false;
      if (statusFilter === 'bookmarked' && !bookmarkSet.has(w.id)) return false;

      if (q) {
        const hit =
          String(w.id) === q ||
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          w.subMeanings.some((s) => s.toLowerCase().includes(q)) ||
          w.etymology.toLowerCase().includes(q) ||
          w.confusables.toLowerCase().includes(q) ||
          w.themeTag.toLowerCase().includes(q);
        if (!hit) return false;
      }

      return true;
    });
  }, [
    allWords,
    partFilter,
    sectionFilter,
    posFilter,
    statusFilter,
    query,
    progress.stats,
    bookmarkSet,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const togglePeek = (id: number) => {
    setPeekIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetPage = () => setPage(1);

  return (
    <div className="dict-stack">
      <div className="card">
        <div className="dict-header-row">
          <div>
            <h2 className="section-heading">
              全1,900語図鑑
              {progress.customWords.length > 0 && (
                <span className="count-badge">
                  ＋カスタム{progress.customWords.length}語
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowImport(true)}
          >
            📥 CSV/JSON単語帳取込
          </button>
        </div>

        <input
          type="search"
          className="text-input search-input"
          placeholder="英単語・日本語訳・番号(例: 120)・語源・テーマで検索..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            resetPage();
          }}
        />

        <div className="filter-grid">
          <select
            className="select-input"
            aria-label="Partフィルタ"
            value={partFilter}
            onChange={(e) => {
              setPartFilter(e.target.value as 'all' | '1' | '2' | '3' | 'custom');
              resetPage();
            }}
          >
            <option value="all">全Part (1900語)</option>
            <option value="1">Part 1 基本 (1〜800)</option>
            <option value="2">Part 2 重要 (801〜1500)</option>
            <option value="3">Part 3 難単語 (1501〜1900)</option>
            <option value="custom">カスタム単語 ({progress.customWords.length})</option>
          </select>

          <select
            className="select-input"
            aria-label="Sectionフィルタ"
            value={sectionFilter}
            onChange={(e) => {
              setSectionFilter(e.target.value);
              resetPage();
            }}
          >
            <option value="all">全Section (1〜19)</option>
            {Array.from({ length: 19 }, (_, i) => i + 1).map((sec) => (
              <option key={sec} value={String(sec)}>
                Section {sec} ({(sec - 1) * 100 + 1}〜{sec * 100})
              </option>
            ))}
          </select>

          <select
            className="select-input"
            aria-label="品詞フィルタ"
            value={posFilter}
            onChange={(e) => {
              setPosFilter(e.target.value);
              resetPage();
            }}
          >
            <option value="all">全品詞</option>
            {posOptions.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>

          <select
            className="select-input"
            aria-label="学習状態フィルタ"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              resetPage();
            }}
          >
            <option value="all">全ステータス</option>
            <option value="mastered">✅ 習得済</option>
            <option value="learning">📝 学習中</option>
            <option value="weak">⚠️ 苦手・誤答あり</option>
            <option value="unseen">🆕 未出題</option>
            <option value="bookmarked">★ ブックマーク</option>
          </select>
        </div>

        <div className="redsheet-bar">
          <span className="sub-label">赤シートモード：</span>
          <div className="chip-row">
            {(
              [
                { id: 'off', label: 'OFF' },
                { id: 'hide-en', label: '🟥 英単語を隠す' },
                { id: 'hide-ja', label: '🟥 日本語訳を隠す' },
              ] as { id: RedSheetMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`choice-pill ${redSheet === m.id ? 'selected red' : ''}`}
                onClick={() => {
                  setRedSheet(m.id);
                  setPeekIds(new Set());
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
          <span className="dict-count">
            該当 <strong>{filtered.length.toLocaleString()}</strong> 語（{safePage}/{totalPages} 頁）
          </span>
        </div>
      </div>

      <div className="dict-list">
        {pageItems.map((w) => {
          const st = progress.stats[String(w.id)];
          const isBm = bookmarkSet.has(w.id);
          const isPeek = peekIds.has(w.id);
          const isExpanded = expandedId === w.id;
          const hideEn = redSheet === 'hide-en' && !isPeek;
          const hideJa = redSheet === 'hide-ja' && !isPeek;

          return (
            <article key={w.id} className="card dict-card">
              <div className="dict-card-main">
                <div className="dict-card-left">
                  <div className="dict-badges">
                    <span className="num-badge">
                      {w.isCustom ? `CUSTOM #${w.id}` : `No.${w.id}`}
                    </span>
                    {!w.isCustom && (
                      <span className="sec-badge">
                        P{w.part}・S{w.section}
                      </span>
                    )}
                    <span className="pos-chip">{w.pos}</span>
                    <span className="theme-chip">{w.themeTag}</span>
                    {st?.mastered && <span className="status-chip ok">習得済</span>}
                    {st && !st.mastered && st.wrong > 0 && (
                      <span className="status-chip warn">誤答{st.wrong}</span>
                    )}
                  </div>

                  <div className="dict-word-line">
                    <button
                      type="button"
                      className={`dict-word-btn ${hideEn ? 'red-masked' : ''}`}
                      onClick={() =>
                        redSheet === 'hide-en'
                          ? togglePeek(w.id)
                          : setExpandedId(isExpanded ? null : w.id)
                      }
                      title={hideEn ? 'タップで英単語を表示' : 'タップで詳細を展開'}
                    >
                      {hideEn ? '■■■■■■（タップで表示）' : w.word}
                    </button>
                    {!hideEn && <span className="dict-phonetic">{w.phonetic}</span>}
                  </div>

                  <button
                    type="button"
                    className={`dict-meaning-btn ${hideJa ? 'red-masked' : ''}`}
                    onClick={() =>
                      redSheet === 'hide-ja'
                        ? togglePeek(w.id)
                        : setExpandedId(isExpanded ? null : w.id)
                    }
                  >
                    {hideJa ? (
                      '■■■■■■■■（タップで日本語訳を表示）'
                    ) : (
                      <>
                        <strong>{w.meaning}</strong>
                        {w.subMeanings.length > 0 && (
                          <span className="dict-subs">
                            ／ {w.subMeanings.join('・')}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                </div>

                <div className="dict-card-ops">
                  {isSpeechSupported() && (
                    <button
                      type="button"
                      className="btn-mini"
                      onClick={() => speakEnglish(w.word, progress.settings.speechRate)}
                      title="英単語を発音"
                    >
                      🔊
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn-mini ${isBm ? 'bookmarked' : ''}`}
                    onClick={() => onToggleBookmark(w.id)}
                    title="ブックマーク"
                  >
                    {isBm ? '★' : '☆'}
                  </button>
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={() => setExpandedId(isExpanded ? null : w.id)}
                    title="例文・語源を展開"
                  >
                    {isExpanded ? '▲' : '▼'}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="dict-detail-box">
                  <div className="detail-row">
                    <span className="detail-label">入試例文</span>
                    <div className="detail-flex">
                      <div>
                        <div className="detail-en">{w.exampleEn}</div>
                        <div className="detail-ja">{w.exampleJa}</div>
                      </div>
                      {isSpeechSupported() && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            speakEnglish(w.exampleEn, progress.settings.speechRate)
                          }
                        >
                          🗣️ 例文再生
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">語源</span>
                    <div className="detail-text">{w.etymology}</div>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">混同注意</span>
                    <div className="detail-text">{w.confusables}</div>
                  </div>
                  {st && (
                    <div className="detail-stat-line">
                      出題 {st.seen}回 ・ 正解 {st.correct}回 ・ 誤答 {st.wrong}回 ・ 連続正解 {st.streak}
                    </div>
                  )}
                  {w.isCustom && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onRemoveCustomWord(w.id)}
                    >
                      このカスタム単語を削除
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}

        {pageItems.length === 0 && (
          <div className="card empty-state">
            条件に一致する単語が見つかりませんでした。フィルタをリセットしてください。
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            ← 前の50語
          </button>
          <span>
            {safePage} / {totalPages} ページ
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            次の50語 →
          </button>
        </div>
      )}

      {showImport && (
        <CustomImportModal
          existingWords={new Set(allWords.map((w) => w.word.toLowerCase()))}
          nextStartId={
            Math.max(10000, ...progress.customWords.map((w) => w.id)) + 1
          }
          onImport={(entries) => {
            onImportCustomWords(entries);
            setShowImport(false);
          }}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
};
