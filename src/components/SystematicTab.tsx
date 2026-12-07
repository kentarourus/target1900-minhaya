import React, { useMemo, useState } from 'react';
import type { UserProgress, WordEntry } from '../types.ts';
import {
  buildSystematicCurriculum,
  type CurriculumCategory,
  type CurriculumGroup,
} from '../data/curriculum.ts';
import { isSpeechSupported, speakEnglish } from '../audio/speech.ts';

interface SystematicTabProps {
  words: WordEntry[];
  progress: UserProgress;
  onStartGroupQuiz: (group: CurriculumGroup, groupWords: WordEntry[]) => void;
  onToggleBookmark: (wordId: number) => void;
}

const CATEGORY_TABS: { id: CurriculumCategory; label: string; icon: string }[] = [
  { id: 'etymology', label: '語源マップ', icon: '🌱' },
  { id: 'confusables', label: '紛らわしい語', icon: '🔍' },
  { id: 'themes', label: '類義・意味群', icon: '🧩' },
  { id: 'pos', label: '品詞別重要語', icon: '🏷️' },
];

export const SystematicTab: React.FC<SystematicTabProps> = ({
  words,
  progress,
  onStartGroupQuiz,
  onToggleBookmark,
}) => {
  const [category, setCategory] = useState<CurriculumCategory>('etymology');
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const curriculum = useMemo(() => buildSystematicCurriculum(words), [words]);
  const byId = useMemo(() => {
    const map = new Map<number, WordEntry>();
    for (const w of words) map.set(w.id, w);
    return map;
  }, [words]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return curriculum.groups.filter((g) => {
      if (g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.subtitle.toLowerCase().includes(q) ||
        g.tip.toLowerCase().includes(q) ||
        g.wordIds.some((id) => {
          const w = byId.get(id);
          return (
            w &&
            (w.word.includes(q) ||
              w.meaning.toLowerCase().includes(q))
          );
        })
      );
    });
  }, [curriculum.groups, category, search, byId]);

  const bookmarkSet = useMemo(() => new Set(progress.bookmarks), [progress.bookmarks]);

  const launchGroup = (g: CurriculumGroup) => {
    const list = g.wordIds
      .map((id) => byId.get(id))
      .filter((w): w is WordEntry => Boolean(w));
    if (list.length > 0) {
      onStartGroupQuiz(g, list);
    }
  };

  return (
    <div className="systematic-stack">
      <div className="card">
        <div className="sys-header-row">
          <div>
            <h2 className="section-heading">体系学習テキスト（全1,900語ネットワーク）</h2>
            <p className="hint-line">
              語源・スペル比較・類義/対義・品詞の4視点で整理。各グループからそのまま早押し演習を起動できます。
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm no-print"
            onClick={() => window.print()}
          >
            🖨️ 印刷 / PDF保存
          </button>
        </div>

        <div className="subtab-bar" role="tablist">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={category === t.id}
              className={`subtab-btn ${category === t.id ? 'active' : ''}`}
              onClick={() => {
                setCategory(t.id);
                setExpandedGroupId(null);
              }}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <input
          type="search"
          className="text-input search-input"
          placeholder="グループ名・語源・単語で絞り込み..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {category === 'confusables' && !search.trim() && (
        <div className="card info-callout">
          <strong>入試ひっかけ定番！紛らわしいスペル比較表</strong>
          <p className="hint-line">
            1文字違いで意味が激変するペアを横並びで比較できます。4択文字パネルの誤答対策にも最強です。
          </p>
        </div>
      )}

      <div className="group-list">
        {filteredGroups.map((g) => {
          const isOpen = expandedGroupId === g.id;
          const mastered = g.wordIds.filter(
            (id) => progress.stats[String(id)]?.mastered,
          ).length;
          const pct = Math.round((mastered / Math.max(1, g.wordIds.length)) * 100);
          const groupWords = g.wordIds
            .map((id) => byId.get(id))
            .filter((w): w is WordEntry => Boolean(w));

          return (
            <article key={g.id} className="card group-card">
              <div className="group-top">
                <div className="group-info">
                  <div className="group-title-row">
                    <h3>{g.title}</h3>
                    <span className="count-badge">{g.wordIds.length}語</span>
                  </div>
                  <div className="group-subtitle">{g.subtitle}</div>
                  <p className="group-tip">💡 {g.tip}</p>
                </div>

                <div className="group-actions no-print">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => launchGroup(g)}
                  >
                    ⚡ このグループを早押し演習する
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setExpandedGroupId(isOpen ? null : g.id)}
                  >
                    {isOpen ? '▲ 一覧を閉じる' : '▼ 収録語を見る'}
                  </button>
                </div>
              </div>

              <div className="progress-row">
                <div className="progress-bar-bg">
                  <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="progress-text">
                  習得 {mastered}/{g.wordIds.length} ({pct}%)
                </span>
              </div>

              {!isOpen && (
                <div className="preview-word-chips">
                  {groupWords.slice(0, 8).map((w) => (
                    <span key={w.id} className="mini-word-chip">
                      <strong>{w.word}</strong> {w.meaning}
                    </span>
                  ))}
                  {groupWords.length > 8 && (
                    <span className="mini-word-chip muted">
                      ほか {groupWords.length - 8}語...
                    </span>
                  )}
                </div>
              )}

              {isOpen && (
                <div className="group-table-wrap">
                  <table className="sys-table">
                    <thead>
                      <tr>
                        <th>No.</th>
                        <th>単語 / 発音</th>
                        <th>意味</th>
                        <th>{category === 'confusables' ? '見分けメモ' : '語源・覚え方'}</th>
                        <th className="no-print">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupWords.map((w) => {
                        const isBm = bookmarkSet.has(w.id);
                        const st = progress.stats[String(w.id)];
                        return (
                          <tr key={w.id} className={st?.mastered ? 'row-mastered' : ''}>
                            <td className="col-num">{w.id}</td>
                            <td>
                              <div className="tbl-word">{w.word}</div>
                              <div className="tbl-phonetic">
                                {w.phonetic} ・ {w.pos}
                              </div>
                            </td>
                            <td>
                              <div className="tbl-meaning">{w.meaning}</div>
                              <div className="tbl-sub">
                                {w.subMeanings.slice(0, 2).join('・')}
                              </div>
                            </td>
                            <td className="tbl-note">
                              {category === 'confusables' ? w.confusables : w.etymology}
                            </td>
                            <td className="col-ops no-print">
                              {isSpeechSupported() && (
                                <button
                                  type="button"
                                  className="btn-mini"
                                  onClick={() =>
                                    speakEnglish(w.word, progress.settings.speechRate)
                                  }
                                  title="単語を発音"
                                >
                                  🔊
                                </button>
                              )}
                              {isSpeechSupported() && (
                                <button
                                  type="button"
                                  className="btn-mini"
                                  onClick={() =>
                                    speakEnglish(
                                      w.exampleEn,
                                      progress.settings.speechRate,
                                    )
                                  }
                                  title="例文を発音"
                                >
                                  🗣️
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
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
