import React, { useMemo, useState } from 'react';
import type {
  AnswerMode,
  BattleRecord,
  CpuDifficulty,
  GameMode,
  HalfBlockMode,
  PartNumber,
  SoloFilterConfig,
  StudyTarget,
  TimerPreset,
  UserProgress,
  UserSettings,
  WordEntry,
} from '../types.ts';
import { CPU_DIFFICULTIES } from '../engine/battleEngine.ts';
import { filterQuizWords, getBlock50Label } from '../engine/questionFilter.ts';
import { QuizArena } from './QuizArena.tsx';

export interface ActiveQuizSession {
  gameMode: GameMode;
  answerMode: AnswerMode;
  timerPreset: TimerPreset;
  cpuDifficulty: CpuDifficulty;
  label: string;
  endless: boolean;
  questions: WordEntry[];
}

interface QuizTabProps {
  playerName: string;
  allWords: WordEntry[];
  progress: UserProgress;
  activeSession: ActiveQuizSession | null;
  onStartSession: (session: ActiveQuizSession) => void;
  onEndSession: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onRecordWord: (wordId: number, correct: boolean) => void;
  onToggleBookmark: (wordId: number) => void;
  onSaveBattle: (record: BattleRecord) => void;
}

const ANSWER_MODES: { id: AnswerMode; title: string; desc: string }[] = [
  {
    id: 'ja-to-en-panel',
    title: '日→英 4択文字パネル（標準）',
    desc: '日本語訳と穴埋め例文で早押しし、1文字ずつ4択パネルで綴りを完成',
  },
  {
    id: 'en-to-ja-choice',
    title: '英→日 早押し4択',
    desc: '英単語（発音付き）と例文で早押しし、正しい日本語訳を4択から選択',
  },
  {
    id: 'typing-en',
    title: 'タイピング（英単語記述）',
    desc: '日本語訳・穴埋め例文から英単語のスペルを直接タイプして解答',
  },
  {
    id: 'typing-ja',
    title: 'タイピング（日本語訳記述）',
    desc: '英単語・例文から日本語の意味を直接入力（派生訳・別解も自動判定）',
  },
];

const TIMER_PRESETS: { id: TimerPreset; label: string; sub: string }[] = [
  { id: 'official', label: '公式準拠', sub: '1文字目5秒 / 以降3秒' },
  { id: 'practice', label: '練習用', sub: '1文字目10秒 / 以降6秒' },
  { id: 'unlimited', label: '無制限', sub: 'タイマーなし' },
];

const STUDY_TARGETS: { id: StudyTarget; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'unseen', label: '未出題のみ' },
  { id: 'weak', label: '苦手・誤答優先' },
  { id: 'bookmarked', label: 'ブックマーク' },
];

const QUESTION_COUNTS = [10, 20, 50, 100, 0] as const;

export const QuizTab: React.FC<QuizTabProps> = ({
  playerName,
  allWords,
  progress,
  activeSession,
  onStartSession,
  onEndSession,
  onUpdateSettings,
  onRecordWord,
  onToggleBookmark,
  onSaveBattle,
}) => {
  const [gameMode, setGameMode] = useState<GameMode>('solo');
  const [parts, setParts] = useState<PartNumber[]>([1, 2, 3]);
  const [sections, setSections] = useState<number[]>([]);
  const [halfBlock, setHalfBlock] = useState<HalfBlockMode>('all');
  const [specificBlock50, setSpecificBlock50] = useState<number | null>(null);
  const [target, setTarget] = useState<StudyTarget>('all');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [includeCustom, setIncludeCustom] = useState<boolean>(true);
  const [warning, setWarning] = useState<string | null>(null);

  const settings = progress.settings;

  const filterConfig: SoloFilterConfig = useMemo(
    () => ({
      parts,
      sections,
      halfBlock,
      specificBlock50,
      target,
      questionCount: gameMode === 'solo' ? questionCount : 0,
      includeCustom,
    }),
    [parts, sections, halfBlock, specificBlock50, target, questionCount, includeCustom, gameMode],
  );

  const previewCount = useMemo(() => {
    const matched = filterQuizWords(
      allWords,
      { ...filterConfig, questionCount: 0 },
      progress,
      () => 0.5,
    );
    return matched.length;
  }, [allWords, filterConfig, progress]);

  if (activeSession) {
    return (
      <QuizArena
        playerName={playerName}
        gameMode={activeSession.gameMode}
        answerMode={activeSession.answerMode}
        timerPreset={activeSession.timerPreset}
        cpuDifficulty={activeSession.cpuDifficulty}
        sessionLabel={activeSession.label}
        endless={activeSession.endless}
        questions={activeSession.questions}
        allWords={[...allWords, ...progress.customWords]}
        bookmarks={progress.bookmarks}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onRecordWord={onRecordWord}
        onToggleBookmark={onToggleBookmark}
        onSaveBattle={onSaveBattle}
        onExit={onEndSession}
      />
    );
  }

  const togglePart = (p: PartNumber) => {
    setSpecificBlock50(null);
    setParts((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p].sort(),
    );
  };

  const toggleSection = (sec: number) => {
    setSpecificBlock50(null);
    setSections((prev) =>
      prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec].sort((a, b) => a - b),
    );
  };

  const handleLaunch = () => {
    setWarning(null);
    const selected = filterQuizWords(allWords, filterConfig, progress);
    if (selected.length === 0) {
      setWarning('選択した条件に該当する単語がありません。フィルタを緩和してください。');
      return;
    }

    let rangeLabel = '全1900語';
    if (specificBlock50 !== null) {
      rangeLabel = getBlock50Label(specificBlock50);
    } else if (sections.length > 0) {
      rangeLabel = `Sec.${sections.join(',')}${
        halfBlock === 'first50' ? '(前半50)' : halfBlock === 'second50' ? '(後半50)' : ''
      }`;
    } else if (parts.length > 0 && parts.length < 3) {
      rangeLabel = `Part ${parts.join('・')}`;
    }

    const modeTitle =
      gameMode === 'solo'
        ? `ソロ演習 [${rangeLabel}]`
        : gameMode === 'cpu-1v1'
          ? `CPU 1対1バトル (${CPU_DIFFICULTIES[settings.cpuDifficulty].label.split('（')[0]}) [${rangeLabel}]`
          : `CPU 4人早押しマッチ (${CPU_DIFFICULTIES[settings.cpuDifficulty].label.split('（')[0]}) [${rangeLabel}]`;

    onStartSession({
      gameMode,
      answerMode: settings.answerMode,
      timerPreset: settings.timerPreset,
      cpuDifficulty: settings.cpuDifficulty,
      label: modeTitle,
      endless: gameMode === 'solo' && questionCount === 0,
      questions: selected,
    });
  };

  return (
    <div className="setup-stack">
      <section className="card">
        <h2 className="section-heading">1. 対戦・演習モード</h2>
        <div className="mode-grid">
          <button
            type="button"
            className={`mode-card ${gameMode === 'solo' ? 'selected' : ''}`}
            onClick={() => setGameMode('solo')}
          >
            <span className="mode-icon">🎯</span>
            <strong>ソロ演習（カスタム）</strong>
            <small>Part・Section・50語ブロック・苦手優先で徹底反復（自動スルーなし）</small>
          </button>

          <button
            type="button"
            className={`mode-card ${gameMode === 'cpu-1v1' ? 'selected' : ''}`}
            onClick={() => setGameMode('cpu-1v1')}
          >
            <span className="mode-icon">⚔️</span>
            <strong>CPU 1対1 早押しバトル</strong>
            <small>50pt先取 / 正解+10pt / 5×ドボン / 難易度4段階</small>
          </button>

          <button
            type="button"
            className={`mode-card ${gameMode === 'cpu-4p' ? 'selected' : ''}`}
            onClick={() => setGameMode('cpu-4p')}
          >
            <span className="mode-icon">🏆</span>
            <strong>CPU 4人 早押しマッチ</strong>
            <small>80pt先取 / 1抜け+20・2〜3抜け+10 / 誤答-20・-10 / 5×ドボン</small>
          </button>
        </div>

        {gameMode !== 'solo' && (
          <div className="sub-panel">
            <div className="sub-label">CPU 難易度（4段階）</div>
            <div className="chip-row">
              {(Object.keys(CPU_DIFFICULTIES) as CpuDifficulty[]).map((diff) => {
                const spec = CPU_DIFFICULTIES[diff];
                return (
                  <button
                    key={diff}
                    type="button"
                    className={`choice-pill ${settings.cpuDifficulty === diff ? 'selected' : ''}`}
                    onClick={() => onUpdateSettings({ cpuDifficulty: diff })}
                  >
                    <span>{spec.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="hint-line">
              {CPU_DIFFICULTIES[settings.cpuDifficulty].description}
            </p>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="section-heading">2. 解答方式＆タイマー設定</h2>
        <div className="answer-mode-grid">
          {ANSWER_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`answer-mode-card ${settings.answerMode === m.id ? 'selected' : ''}`}
              onClick={() => onUpdateSettings({ answerMode: m.id })}
            >
              <strong>{m.title}</strong>
              <small>{m.desc}</small>
            </button>
          ))}
        </div>

        <div className="sub-panel">
          <div className="sub-label">解答制限時間（Date.now() 精密タイマー）</div>
          <div className="chip-row">
            {TIMER_PRESETS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`choice-pill ${settings.timerPreset === t.id ? 'selected' : ''}`}
                onClick={() => onUpdateSettings({ timerPreset: t.id })}
              >
                <strong>{t.label}</strong> <small>{t.sub}</small>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="section-heading">3. 出題範囲・対象フィルタ</h2>

        <div className="sub-panel">
          <div className="sub-label">Part 選択（複数選択可）</div>
          <div className="chip-row">
            {[
              { id: 1 as PartNumber, label: 'Part 1 基本 (1〜800)' },
              { id: 2 as PartNumber, label: 'Part 2 重要 (801〜1500)' },
              { id: 3 as PartNumber, label: 'Part 3 難単語 (1501〜1900)' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                className={`choice-pill ${parts.includes(p.id) && specificBlock50 === null ? 'selected' : ''}`}
                onClick={() => togglePart(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sub-panel">
          <div className="sub-label-row">
            <span className="sub-label">
              Section 複数選択（未選択＝選択Part全体）
            </span>
            {sections.length > 0 && (
              <button
                type="button"
                className="btn-link"
                onClick={() => setSections([])}
              >
                選択解除
              </button>
            )}
          </div>
          <div className="section-pill-grid">
            {Array.from({ length: 19 }, (_, i) => i + 1).map((sec) => (
              <button
                key={sec}
                type="button"
                className={`sec-pill ${sections.includes(sec) && specificBlock50 === null ? 'selected' : ''}`}
                onClick={() => toggleSection(sec)}
                title={`No.${(sec - 1) * 100 + 1}〜${sec * 100}`}
              >
                S{sec}
              </button>
            ))}
          </div>
        </div>

        <div className="sub-panel two-col-panel">
          <div>
            <div className="sub-label">50語ブロック（前半／後半）</div>
            <div className="chip-row">
              {(
                [
                  { id: 'all', label: '全100語' },
                  { id: 'first50', label: '前半 1〜50' },
                  { id: 'second50', label: '後半 51〜100' },
                ] as { id: HalfBlockMode; label: string }[]
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`choice-pill ${halfBlock === h.id && specificBlock50 === null ? 'selected' : ''}`}
                  onClick={() => {
                    setSpecificBlock50(null);
                    setHalfBlock(h.id);
                  }}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="sub-label" htmlFor="block50-select">
              ピンポイント50語ブロック指定（No.1〜50 … 1851〜1900）
            </label>
            <select
              id="block50-select"
              className="select-input"
              value={specificBlock50 ?? ''}
              onChange={(e) =>
                setSpecificBlock50(e.target.value ? Number(e.target.value) : null)
              }
            >
              <option value="">指定なし（上のPart/Sectionを使用）</option>
              {Array.from({ length: 38 }, (_, i) => i + 1).map((b) => (
                <option key={b} value={b}>
                  {getBlock50Label(b)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="sub-panel">
          <div className="sub-label">出題対象</div>
          <div className="chip-row">
            {STUDY_TARGETS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`choice-pill ${target === t.id ? 'selected' : ''}`}
                onClick={() => setTarget(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {gameMode === 'solo' && (
          <div className="sub-panel">
            <div className="sub-label">出題数</div>
            <div className="chip-row">
              {QUESTION_COUNTS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  className={`choice-pill ${questionCount === cnt ? 'selected' : ''}`}
                  onClick={() => setQuestionCount(cnt)}
                >
                  {cnt === 0 ? 'エンドレス' : `${cnt}問`}
                </button>
              ))}
            </div>
          </div>
        )}

        {progress.customWords.length > 0 && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={includeCustom}
              onChange={(e) => setIncludeCustom(e.target.checked)}
            />
            <span>
              カスタム取込単語（{progress.customWords.length}語）も出題候補に含める
            </span>
          </label>
        )}

        {warning && <div className="error-banner">{warning}</div>}

        <div className="launch-bar">
          <div className="launch-info">
            該当単語数：<strong>{previewCount.toLocaleString()}語</strong>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-lg launch-btn"
            onClick={handleLaunch}
          >
            ⚡ 早押しスタート！
          </button>
        </div>
      </section>
    </div>
  );
};
