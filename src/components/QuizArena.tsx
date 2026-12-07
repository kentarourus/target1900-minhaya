import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnswerMode,
  BattleRecord,
  CpuDifficulty,
  GameMode,
  SessionResultItem,
  TimerPreset,
  UserSettings,
  WordEntry,
} from '../types.ts';
import {
  generateMeaningChoices,
  generateWordPanels,
  type MeaningChoice,
} from '../engine/panelGenerator.ts';
import {
  isEnglishAnswerMatch,
  isJapaneseAnswerMatch,
  maskWordInExample,
} from '../engine/normalizer.ts';
import {
  advanceBattleQuestion,
  apply1v1Answer,
  apply4pAnswer,
  computeCpuBuzzDelayMs,
  CPU_DIFFICULTIES,
  createBattleState,
  getBattleStandings,
  rollCpuCorrect,
  type BattleState,
  type Question4pState,
} from '../engine/battleEngine.ts';
import {
  playBuzz,
  playCorrect,
  playPanelHit,
  playTickWarn,
  playVictory,
  playWrong,
} from '../audio/sfx.ts';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../audio/speech.ts';

type ArenaPhase =
  | 'streaming'
  | 'answering'
  | 'cpu-answering'
  | 'revealed'
  | 'finished';

interface QuizArenaProps {
  playerName: string;
  gameMode: GameMode;
  answerMode: AnswerMode;
  timerPreset: TimerPreset;
  cpuDifficulty: CpuDifficulty;
  sessionLabel: string;
  endless: boolean;
  questions: WordEntry[];
  allWords: WordEntry[];
  bookmarks: number[];
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onRecordWord: (wordId: number, correct: boolean) => void;
  onToggleBookmark: (wordId: number) => void;
  onSaveBattle: (record: BattleRecord) => void;
  onExit: () => void;
}

const KEY_HINTS = ['1 / A', '2 / S', '3 / D', '4 / F'];

function getAnswerTimeLimitMs(
  answerMode: AnswerMode,
  preset: TimerPreset,
  charIndex: number,
): number | null {
  if (preset === 'unlimited') return null;
  if (answerMode === 'ja-to-en-panel') {
    if (preset === 'official') return charIndex === 0 ? 5000 : 3000;
    return charIndex === 0 ? 10000 : 6000;
  }
  if (answerMode === 'en-to-ja-choice') {
    return preset === 'official' ? 5000 : 10000;
  }
  // Typing modes
  return preset === 'official' ? 10000 : 20000;
}

function buildClueText(word: WordEntry, answerMode: AnswerMode): string {
  if (answerMode === 'ja-to-en-panel' || answerMode === 'typing-en') {
    const masked = maskWordInExample(word.exampleEn, word.word);
    const subHint =
      word.subMeanings.length > 0 && word.subMeanings[0] !== word.meaning
        ? `（別訳：${word.subMeanings[0]}）`
        : '';
    return `【${word.pos}】${word.meaning}${subHint}\n例文：${masked}`;
  }
  return `${word.word}  ${word.phonetic}  【${word.pos}】\n例文：${word.exampleEn}`;
}

export const QuizArena: React.FC<QuizArenaProps> = ({
  playerName,
  gameMode,
  answerMode,
  timerPreset,
  cpuDifficulty,
  sessionLabel,
  endless,
  questions,
  allWords,
  bookmarks,
  settings,
  onUpdateSettings,
  onRecordWord,
  onToggleBookmark,
  onSaveBattle,
  onExit,
}) => {
  const [qIndex, setQIndex] = useState(0);
  const [phase, setPhase] = useState<ArenaPhase>('streaming');
  const [revealedChars, setRevealedChars] = useState(0);
  const [panelIdx, setPanelIdx] = useState(0);
  const [typedLetters, setTypedLetters] = useState<string[]>([]);
  const [typingInput, setTypingInput] = useState('');
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [activeLimitMs, setActiveLimitMs] = useState<number | null>(null);
  const [outcomeBanner, setOutcomeBanner] = useState<{
    kind: 'correct' | 'wrong' | 'info';
    text: string;
  } | null>(null);
  const [liveFeed, setLiveFeed] = useState<string[]>([]);
  const [results, setResults] = useState<SessionResultItem[]>([]);
  const [battleState, setBattleState] = useState<BattleState | null>(() =>
    gameMode === 'solo'
      ? null
      : createBattleState(gameMode, playerName, cpuDifficulty),
  );

  // Ref guards to eliminate race conditions between buzz, through-timer, deadline, and final letter tap
  const questionSeqRef = useRef(0);
  const phaseRef = useRef<ArenaPhase>('streaming');
  const revealedCharsRef = useRef(0);
  const resultsRef = useRef<SessionResultItem[]>([]);
  const panelIdxRef = useRef(0);
  const typedLettersRef = useRef<string[]>([]);
  const buzzTimestampRef = useRef<number>(Date.now());
  const buzzRatioRef = useRef<number>(0);
  const deadlineRef = useRef<number | null>(null);
  const lastWarnSecRef = useRef<number>(99);
  const battleRef = useRef<BattleState | null>(battleState);
  const q4pRef = useRef<Question4pState>({ correctSoFar: 0, actedIds: [] });
  const cpuLocked1v1Ref = useRef<boolean>(false);
  const savedRecordRef = useRef<boolean>(false);

  // Active timer handles (always cleared synchronously via clearAllTimers)
  const streamIntervalRef = useRef<number | null>(null);
  const throughTimeoutRef = useRef<number | null>(null);
  const answerTimerRef = useRef<number | null>(null);
  const cpuTimeoutsRef = useRef<number[]>([]);
  const typingInputRef = useRef<HTMLInputElement | null>(null);

  const currentWord: WordEntry | undefined = useMemo(() => {
    if (questions.length === 0) return undefined;
    if (endless || gameMode !== 'solo') {
      return questions[qIndex % questions.length];
    }
    return questions[qIndex];
  }, [questions, qIndex, endless, gameMode]);

  const clueText = useMemo(
    () => (currentWord ? buildClueText(currentWord, answerMode) : ''),
    [currentWord, answerMode],
  );

  const wordPanels = useMemo(() => {
    if (!currentWord || answerMode !== 'ja-to-en-panel') return [];
    return generateWordPanels(currentWord.word);
  }, [currentWord, answerMode, qIndex]);

  const meaningChoices: MeaningChoice[] = useMemo(() => {
    if (!currentWord || answerMode !== 'en-to-ja-choice') return [];
    return generateMeaningChoices(currentWord, allWords);
  }, [currentWord, answerMode, allWords, qIndex]);

  const setPhaseSync = useCallback((next: ArenaPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearAllTimers = useCallback(() => {
    if (streamIntervalRef.current !== null) {
      window.clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = null;
    }
    if (throughTimeoutRef.current !== null) {
      window.clearTimeout(throughTimeoutRef.current);
      throughTimeoutRef.current = null;
    }
    if (answerTimerRef.current !== null) {
      window.clearInterval(answerTimerRef.current);
      answerTimerRef.current = null;
    }
    for (const tid of cpuTimeoutsRef.current) {
      window.clearTimeout(tid);
    }
    cpuTimeoutsRef.current = [];
    deadlineRef.current = null;
  }, []);

  const finishSession = useCallback(
    (finalResults: SessionResultItem[], finalBattle: BattleState | null) => {
      clearAllTimers();
      stopSpeaking();
      setPhaseSync('finished');

      if (!savedRecordRef.current) {
        savedRecordRef.current = true;
        const total = finalResults.length;
        const correctCount = finalResults.filter((r) => r.correct).length;
        const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;

        let won = accuracy >= 70;
        let rank = 1;
        let playerScore = correctCount * 10;
        let playerWrong = total - correctCount;

        if (finalBattle) {
          const standings = getBattleStandings(finalBattle);
          const humanIdx = standings.findIndex((p) => p.isHuman);
          const human = standings[humanIdx];
          rank = humanIdx >= 0 ? humanIdx + 1 : standings.length;
          won = finalBattle.winnerId === 'player';
          playerScore = human?.score ?? 0;
          playerWrong = human?.wrong ?? 0;
          if (won) playVictory();
        } else if (correctCount > 0 && accuracy >= 80) {
          playVictory();
        }

        onSaveBattle({
          id: `bat_${Date.now().toString(36)}`,
          playedAt: new Date().toISOString(),
          gameMode,
          answerMode,
          difficulty: gameMode === 'solo' ? undefined : cpuDifficulty,
          won,
          rank,
          playerScore,
          playerWrong,
          totalQuestions: total,
          correctCount,
          accuracy,
          label: sessionLabel,
        });
      }
    },
    [
      answerMode,
      clearAllTimers,
      cpuDifficulty,
      gameMode,
      onSaveBattle,
      sessionLabel,
      setPhaseSync,
    ],
  );

  // Resolve remaining CPUs immediately after human answers in 4-player match
  const settleRemaining4pCpus = useCallback(
    (bState: BattleState, qState: Question4pState, feed: string[]) => {
      let curBattle = bState;
      let curQ = qState;
      const nextFeed = [...feed];
      const remainingCpus = curBattle.participants.filter(
        (p) => !p.isHuman && !p.dobon && !curQ.actedIds.includes(p.id),
      );
      for (const cpu of remainingCpus) {
        if (curBattle.finished || curQ.correctSoFar >= 3) break;
        const ok = rollCpuCorrect(cpuDifficulty, cpu.styleTag);
        const step = apply4pAnswer(curBattle, curQ, cpu.id, ok);
        curBattle = step.nextState;
        curQ = step.nextQState;
        if (ok) {
          nextFeed.push(
            `${cpu.name}: ${step.correctRank}抜け (+${step.deltaScore}pt)`,
          );
        } else {
          nextFeed.push(
            `${cpu.name}: 誤答 (${step.deltaScore}pt)${step.triggeredDobon ? ' 💥ドボン!' : ''}`,
          );
        }
      }
      curBattle = advanceBattleQuestion(curBattle);
      return { curBattle, curQ, nextFeed };
    },
    [cpuDifficulty],
  );

  const revealHumanOutcome = useCallback(
    (correct: boolean, userAnswer: string, reasonText: string) => {
      if (!currentWord) return;
      clearAllTimers();
      setPhaseSync('revealed');
      setRemainingMs(null);
      setActiveLimitMs(null);

      if (correct) {
        playCorrect();
      } else {
        playWrong();
      }

      onRecordWord(currentWord.id, correct);

      const elapsedMs = Math.max(0, Date.now() - buzzTimestampRef.current);
      const item: SessionResultItem = {
        word: currentWord,
        correct,
        elapsedMs,
        buzzedAtRatio: buzzRatioRef.current,
        userAnswer,
      };

      const nextResults = [...resultsRef.current, item];
      resultsRef.current = nextResults;
      setResults(nextResults);

      if (gameMode === 'cpu-1v1' && battleRef.current) {
        const res = apply1v1Answer(battleRef.current, 'player', correct);
        battleRef.current = res.nextState;
        setBattleState(res.nextState);
        const ptsText = correct
          ? `+${res.deltaScore}pt`
          : `×${res.nextState.participants[0].wrong}${res.triggeredDobon ? '（5×ドボン！）' : ''}`;
        setOutcomeBanner({
          kind: correct ? 'correct' : 'wrong',
          text: `${reasonText}（${ptsText}）`,
        });
      } else if (gameMode === 'cpu-4p' && battleRef.current) {
        const step = apply4pAnswer(
          battleRef.current,
          q4pRef.current,
          'player',
          correct,
        );
        const humanLine = correct
          ? `${playerName}: ${step.correctRank}抜け (+${step.deltaScore}pt)`
          : `${playerName}: 誤答 (${step.deltaScore}pt)${step.triggeredDobon ? ' 💥ドボン!' : ''}`;
        const settled = settleRemaining4pCpus(step.nextState, step.nextQState, [
          ...liveFeed,
          humanLine,
        ]);
        battleRef.current = settled.curBattle;
        q4pRef.current = settled.curQ;
        setBattleState(settled.curBattle);
        setLiveFeed(settled.nextFeed);
        setOutcomeBanner({
          kind: correct ? 'correct' : 'wrong',
          text: correct
            ? `${reasonText}（${step.correctRank}抜け +${step.deltaScore}pt）`
            : `${reasonText}（${step.deltaScore}pt${step.triggeredDobon ? '・5×ドボン！' : ''}）`,
        });
      } else {
        setOutcomeBanner({
          kind: correct ? 'correct' : 'wrong',
          text: reasonText,
        });
      }
    },
    [
      clearAllTimers,
      currentWord,
      gameMode,
      liveFeed,
      onRecordWord,
      playerName,
      setPhaseSync,
      settleRemaining4pCpus,
    ],
  );

  const startAnswerDeadline = useCallback(
    (limitMs: number | null, seq: number) => {
      if (answerTimerRef.current !== null) {
        window.clearInterval(answerTimerRef.current);
        answerTimerRef.current = null;
      }
      setActiveLimitMs(limitMs);
      if (limitMs === null) {
        deadlineRef.current = null;
        setRemainingMs(null);
        return;
      }

      const deadline = Date.now() + limitMs;
      deadlineRef.current = deadline;
      lastWarnSecRef.current = Math.ceil(limitMs / 1000);
      setRemainingMs(limitMs);

      answerTimerRef.current = window.setInterval(() => {
        if (seq !== questionSeqRef.current || phaseRef.current !== 'answering') {
          if (answerTimerRef.current !== null) {
            window.clearInterval(answerTimerRef.current);
            answerTimerRef.current = null;
          }
          return;
        }
        const rem = Math.max(0, deadline - Date.now());
        setRemainingMs(rem);

        const secCeil = Math.ceil(rem / 1000);
        if (secCeil <= 2 && secCeil >= 1 && secCeil < lastWarnSecRef.current) {
          lastWarnSecRef.current = secCeil;
          playTickWarn();
        }

        if (rem <= 0) {
          clearAllTimers();
          const partial =
            answerMode === 'ja-to-en-panel'
              ? typedLettersRef.current.join('') || '(時間切れ)'
              : '(時間切れ)';
          revealHumanOutcome(false, partial, '時間切れ！');
        }
      }, 45);
    },
    [answerMode, clearAllTimers, revealHumanOutcome],
  );

  // Schedule CPU buzzes for battle modes
  const scheduleBattleCpus = useCallback(
    (seq: number, totalRevealMs: number) => {
      const bState = battleRef.current;
      if (!bState || bState.finished) return;

      if (bState.mode === 'cpu-1v1') {
        if (cpuLocked1v1Ref.current) return;
        const cpu = bState.participants[1];
        if (!cpu || cpu.dobon) return;
        const delay = computeCpuBuzzDelayMs(
          totalRevealMs,
          cpuDifficulty,
          cpu.styleTag,
        );
        const t1 = window.setTimeout(() => {
          if (seq !== questionSeqRef.current || phaseRef.current !== 'streaming') {
            return;
          }
          clearAllTimers();
          setPhaseSync('cpu-answering');
          playBuzz();
          setLiveFeed([`${cpu.name} が早押し！解答中...`]);

          const thinkMs = CPU_DIFFICULTIES[cpuDifficulty].panelThinkMs;
          const t2 = window.setTimeout(() => {
            if (seq !== questionSeqRef.current || phaseRef.current !== 'cpu-answering') {
              return;
            }
            const cpuOk = rollCpuCorrect(cpuDifficulty, cpu.styleTag);
            const res = apply1v1Answer(battleRef.current!, cpu.id, cpuOk);
            battleRef.current = res.nextState;
            setBattleState(res.nextState);

            if (cpuOk || res.nextState.finished) {
              setPhaseSync('revealed');
              playWrong();
              setOutcomeBanner({
                kind: 'info',
                text: cpuOk
                  ? `${cpu.name} が先取正解！（+${res.deltaScore}pt）`
                  : `${cpu.name} が誤答で5×ドボン！`,
              });
              setLiveFeed([
                cpuOk
                  ? `${cpu.name} 正解 (+${res.deltaScore}pt)`
                  : `${cpu.name} 誤答 💥ドボン！`,
              ]);
            } else {
              // CPU missed -> steal chance for human!
              cpuLocked1v1Ref.current = true;
              playWrong();
              setPhaseSync('streaming');
              setLiveFeed([
                `${cpu.name} が誤答（×${res.nextState.participants[1].wrong}）！今が横取りチャンス！`,
              ]);
              setRevealedChars(clueText.length);
              // Give generous steal window in 1v1
              throughTimeoutRef.current = window.setTimeout(() => {
                if (
                  seq !== questionSeqRef.current ||
                  phaseRef.current !== 'streaming'
                ) {
                  return;
                }
                clearAllTimers();
                setPhaseSync('revealed');
                setOutcomeBanner({
                  kind: 'info',
                  text: 'スルー（解答者なし）',
                });
              }, 5000);
            }
          }, thinkMs);
          cpuTimeoutsRef.current.push(t2);
        }, delay);
        cpuTimeoutsRef.current.push(t1);
        return;
      }

      // 4-player battle: schedule each alive, unacted CPU independently
      const cpus = bState.participants.filter(
        (p) => !p.isHuman && !p.dobon && !q4pRef.current.actedIds.includes(p.id),
      );
      for (const cpu of cpus) {
        const delay = computeCpuBuzzDelayMs(
          totalRevealMs,
          cpuDifficulty,
          cpu.styleTag,
        );
        const tid = window.setTimeout(() => {
          if (seq !== questionSeqRef.current || phaseRef.current !== 'streaming') {
            return;
          }
          if (!battleRef.current || battleRef.current.finished) return;
          if (q4pRef.current.actedIds.includes(cpu.id)) return;
          if (q4pRef.current.correctSoFar >= 3) return;

          const ok = rollCpuCorrect(cpuDifficulty, cpu.styleTag);
          const step = apply4pAnswer(battleRef.current, q4pRef.current, cpu.id, ok);
          battleRef.current = step.nextState;
          q4pRef.current = step.nextQState;
          setBattleState(step.nextState);

          const msg = ok
            ? `${cpu.name}: ${step.correctRank}抜け (+${step.deltaScore}pt)`
            : `${cpu.name}: 誤答 (${step.deltaScore}pt)${step.triggeredDobon ? ' 💥ドボン!' : ''}`;
          setLiveFeed((prev) => [...prev, msg]);

          if (step.nextState.finished || step.nextQState.correctSoFar >= 3) {
            clearAllTimers();
            battleRef.current = advanceBattleQuestion(step.nextState);
            setBattleState(battleRef.current);
            setPhaseSync('revealed');
            setOutcomeBanner({
              kind: 'info',
              text: step.nextState.finished
                ? step.nextState.endReason ?? 'マッチ終了！'
                : '3名抜け完了！次の問題へ進みましょう。',
            });
          }
        }, delay);
        cpuTimeoutsRef.current.push(tid);
      }
    },
    [clearAllTimers, clueText.length, cpuDifficulty, setPhaseSync],
  );

  // Start / reset a question whenever qIndex changes
  useEffect(() => {
    if (!currentWord) {
      finishSession(resultsRef.current, battleRef.current);
      return;
    }

    clearAllTimers();
    stopSpeaking();

    const seq = questionSeqRef.current + 1;
    questionSeqRef.current = seq;
    phaseRef.current = 'streaming';
    revealedCharsRef.current = 0;
    panelIdxRef.current = 0;
    typedLettersRef.current = [];
    q4pRef.current = { correctSoFar: 0, actedIds: [] };
    cpuLocked1v1Ref.current = false;

    setPhase('streaming');
    setRevealedChars(0);
    setPanelIdx(0);
    setTypedLetters([]);
    setTypingInput('');
    setRemainingMs(null);
    setActiveLimitMs(null);
    setOutcomeBanner(null);
    setLiveFeed([]);

    // Auto-speak English word in EN->JA or Typing-JA modes if enabled
    if (
      (answerMode === 'en-to-ja-choice' || answerMode === 'typing-ja') &&
      settings.autoSpeakEn
    ) {
      speakEnglish(currentWord.word, settings.speechRate);
    }

    const totalChars = clueText.length;
    const speedMs = Math.max(25, settings.textSpeedMs || 55);
    let shown = 0;

    streamIntervalRef.current = window.setInterval(() => {
      if (seq !== questionSeqRef.current || phaseRef.current !== 'streaming') {
        if (streamIntervalRef.current !== null) {
          window.clearInterval(streamIntervalRef.current);
          streamIntervalRef.current = null;
        }
        return;
      }
      shown += 1;
      revealedCharsRef.current = shown;
      setRevealedChars(shown);
      if (shown >= totalChars) {
        if (streamIntervalRef.current !== null) {
          window.clearInterval(streamIntervalRef.current);
          streamIntervalRef.current = null;
        }
        // IMPORTANT: Solo mode NEVER auto-throughs after full text is displayed!
        if (gameMode !== 'solo') {
          throughTimeoutRef.current = window.setTimeout(() => {
            if (seq !== questionSeqRef.current || phaseRef.current !== 'streaming') {
              return;
            }
            clearAllTimers();
            if (battleRef.current) {
              battleRef.current = advanceBattleQuestion(battleRef.current);
              setBattleState(battleRef.current);
            }
            setPhaseSync('revealed');
            setOutcomeBanner({
              kind: 'info',
              text: 'スルー（誰も早押ししませんでした）',
            });
          }, 3600);
        }
      }
    }, speedMs);

    if (gameMode !== 'solo') {
      const totalRevealMs = Math.max(1200, totalChars * speedMs);
      scheduleBattleCpus(seq, totalRevealMs);
    }

    return () => {
      clearAllTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qIndex, currentWord?.id]);

  // Human buzz handler (race-condition protected)
  const handleHumanBuzz = useCallback(() => {
    const seq = questionSeqRef.current;
    if (phaseRef.current !== 'streaming') return;
    if (!currentWord) return;

    // Synchronously cancel streaming, through-timer, and CPU timers BEFORE changing phase
    clearAllTimers();
    setPhaseSync('answering');
    playBuzz();

    buzzTimestampRef.current = Date.now();
    buzzRatioRef.current =
      clueText.length > 0
        ? Math.min(1, revealedCharsRef.current / clueText.length)
        : 1;

    panelIdxRef.current = 0;
    typedLettersRef.current = [];
    setPanelIdx(0);
    setTypedLetters([]);
    setTypingInput('');

    const limitMs = getAnswerTimeLimitMs(answerMode, timerPreset, 0);
    startAnswerDeadline(limitMs, seq);

    if (answerMode === 'typing-en' || answerMode === 'typing-ja') {
      window.setTimeout(() => typingInputRef.current?.focus(), 20);
    }
  }, [
    answerMode,
    clearAllTimers,
    clueText.length,
    currentWord,
    setPhaseSync,
    startAnswerDeadline,
    timerPreset,
  ]);

  // Handle 4-choice letter panel tap (ja-to-en-panel)
  const handlePanelPick = useCallback(
    (letter: string) => {
      const seq = questionSeqRef.current;
      if (phaseRef.current !== 'answering' || !currentWord) return;

      const idx = panelIdxRef.current;
      const targetWord = currentWord.word;
      const expectedChar = targetWord[idx];

      if (letter === expectedChar) {
        const nextTyped = [...typedLettersRef.current, letter];
        typedLettersRef.current = nextTyped;
        setTypedLetters(nextTyped);

        // Final character matched -> lock phase & cancel deadline synchronously!
        if (idx + 1 >= targetWord.length) {
          clearAllTimers();
          revealHumanOutcome(true, targetWord, '正解！ナイス早押し！');
          return;
        }

        playPanelHit(idx);
        const nextIdx = idx + 1;
        panelIdxRef.current = nextIdx;
        setPanelIdx(nextIdx);

        const nextLimit = getAnswerTimeLimitMs(answerMode, timerPreset, nextIdx);
        startAnswerDeadline(nextLimit, seq);
      } else {
        clearAllTimers();
        const attempt = [...typedLettersRef.current, letter].join('');
        revealHumanOutcome(
          false,
          attempt,
          `不正解…（${idx + 1}文字目は「${expectedChar.toUpperCase()}」）`,
        );
      }
    },
    [
      answerMode,
      clearAllTimers,
      currentWord,
      revealHumanOutcome,
      startAnswerDeadline,
      timerPreset,
    ],
  );

  // Handle EN->JA 4-choice pick
  const handleMeaningChoicePick = useCallback(
    (choice: MeaningChoice) => {
      if (phaseRef.current !== 'answering' || !currentWord) return;
      clearAllTimers();
      if (choice.isCorrect) {
        revealHumanOutcome(true, choice.text, '正解！ナイス早押し！');
      } else {
        revealHumanOutcome(false, choice.text, '不正解…');
      }
    },
    [clearAllTimers, currentWord, revealHumanOutcome],
  );

  // Handle direct typing submit
  const handleTypingSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (phaseRef.current !== 'answering' || !currentWord) return;
      const val = typingInput.trim();
      if (!val) return;
      clearAllTimers();

      const ok =
        answerMode === 'typing-en'
          ? isEnglishAnswerMatch(val, currentWord)
          : isJapaneseAnswerMatch(val, currentWord);

      revealHumanOutcome(
        ok,
        val,
        ok ? '正解！記述バッチリ！' : '不正解…',
      );
    },
    [answerMode, clearAllTimers, currentWord, revealHumanOutcome, typingInput],
  );

  const handleGiveUp = useCallback(() => {
    if (
      (phaseRef.current !== 'streaming' && phaseRef.current !== 'answering') ||
      !currentWord
    ) {
      return;
    }
    clearAllTimers();
    revealHumanOutcome(false, '(パス)', 'パスしました');
  }, [clearAllTimers, currentWord, revealHumanOutcome]);

  const handleNext = useCallback(() => {
    if (phaseRef.current !== 'revealed') return;
    if (battleRef.current?.finished) {
      finishSession(resultsRef.current, battleRef.current);
      return;
    }
    if (gameMode === 'solo' && !endless && qIndex + 1 >= questions.length) {
      finishSession(resultsRef.current, null);
      return;
    }
    setQIndex((prev) => prev + 1);
  }, [endless, finishSession, gameMode, qIndex, questions.length]);

  // Global keyboard shortcuts: Space/Enter (buzz / next), 1-4 & A/S/D/F (4-choice panels)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const isTextInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (phaseRef.current === 'streaming' && !isTextInput) {
        if (e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault();
          handleHumanBuzz();
        }
        return;
      }

      if (phaseRef.current === 'answering') {
        if (answerMode === 'ja-to-en-panel' || answerMode === 'en-to-ja-choice') {
          const keyMap: Record<string, number> = {
            '1': 0,
            '2': 1,
            '3': 2,
            '4': 3,
            a: 0,
            s: 1,
            d: 2,
            f: 3,
          };
          const mapped = keyMap[e.key.toLowerCase()];
          if (mapped !== undefined) {
            e.preventDefault();
            if (answerMode === 'ja-to-en-panel') {
              const panel = wordPanels[panelIdxRef.current];
              if (panel && panel[mapped]) {
                handlePanelPick(panel[mapped]);
              }
            } else if (meaningChoices[mapped]) {
              handleMeaningChoicePick(meaningChoices[mapped]);
            }
          }
        }
        return;
      }

      if (phaseRef.current === 'revealed' && !isTextInput) {
        if (e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault();
          handleNext();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    answerMode,
    handleHumanBuzz,
    handleMeaningChoicePick,
    handleNext,
    handlePanelPick,
    meaningChoices,
    wordPanels,
  ]);

  if (phase === 'finished') {
    const total = results.length;
    const correctCount = results.filter((r) => r.correct).length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const standings = battleState ? getBattleStandings(battleState) : null;

    return (
      <div className="arena-finish card">
        <div className="finish-hero">
          <div className="finish-badge">
            {battleState
              ? battleState.winnerId === 'player'
                ? '🏆 VICTORY!'
                : '🔥 MATCH COMPLETE'
              : '🎉 セッション完了'}
          </div>
          <h2>{sessionLabel}</h2>
          {battleState?.endReason && (
            <p className="finish-reason">{battleState.endReason}</p>
          )}
        </div>

        {standings && (
          <div className="standings-list">
            {standings.map((p, idx) => (
              <div
                key={p.id}
                className={`standing-row ${p.isHuman ? 'human' : ''} ${p.dobon ? 'dobon' : ''}`}
              >
                <span className="standing-rank">#{idx + 1}</span>
                <span className="standing-name">
                  {p.name}
                  {p.styleTag && <small> ({p.styleTag})</small>}
                </span>
                <span className="standing-score">{p.score} pt</span>
                <span className="standing-wrong">
                  ×{p.wrong} {p.dobon ? '💥ドボン' : ''}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="finish-stats-grid">
          <div className="stat-box">
            <div className="stat-val">{correctCount}/{total}</div>
            <div className="stat-lbl">正解数</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">{accuracy}%</div>
            <div className="stat-lbl">正答率</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">
              {total > 0
                ? `${(
                    results.reduce((s, r) => s + r.elapsedMs, 0) /
                    total /
                    1000
                  ).toFixed(1)}s`
                : '-'}
            </div>
            <div className="stat-lbl">平均解答時間</div>
          </div>
        </div>

        <div className="finish-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onExit}>
            モード選択へ戻る
          </button>
        </div>

        {results.length > 0 && (
          <div className="review-list">
            <h3>出題単語ふりかえり（{results.length}語）</h3>
            {results.map((r, i) => {
              const isBm = bookmarks.includes(r.word.id);
              return (
                <div
                  key={`${r.word.id}-${i}`}
                  className={`review-item ${r.correct ? 'ok' : 'ng'}`}
                >
                  <div className="review-head">
                    <span className="review-mark">{r.correct ? '⭕' : '❌'}</span>
                    <strong className="review-word">{r.word.word}</strong>
                    <span className="review-phonetic">{r.word.phonetic}</span>
                    <span className="pos-chip">{r.word.pos}</span>
                    <div className="review-btns">
                      {isSpeechSupported() && (
                        <button
                          type="button"
                          className="btn-mini"
                          onClick={() =>
                            speakEnglish(r.word.word, settings.speechRate)
                          }
                          title="単語を発音"
                        >
                          🔊
                        </button>
                      )}
                      <button
                        type="button"
                        className={`btn-mini ${isBm ? 'bookmarked' : ''}`}
                        onClick={() => onToggleBookmark(r.word.id)}
                        title="ブックマーク切替"
                      >
                        {isBm ? '★' : '☆'}
                      </button>
                    </div>
                  </div>
                  <div className="review-meaning">
                    No.{r.word.id}：{r.word.meaning}
                    {!r.correct && r.userAnswer && (
                      <span className="user-miss">（あなたの解答：{r.userAnswer}）</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (!currentWord) return null;

  const isBookmarked = bookmarks.includes(currentWord.id);
  const currentPanel = wordPanels[panelIdx] ?? [];
  const timerPct =
    remainingMs !== null && activeLimitMs
      ? Math.max(0, Math.min(100, (remainingMs / activeLimitMs) * 100))
      : 100;
  const visibleClue =
    phase === 'revealed' ? clueText : clueText.slice(0, revealedChars);

  return (
    <div className="arena-shell">
      <div className="arena-topbar">
        <div className="arena-meta">
          <span className="arena-qnum">
            Q.{qIndex + 1}
            {gameMode === 'solo' && !endless ? ` / ${questions.length}` : ''}
          </span>
          <span className="arena-tag">
            Part {currentWord.part} ・ Sec.{currentWord.section} ・ No.{currentWord.id}
          </span>
        </div>

        <div className="arena-top-controls">
          {(answerMode === 'en-to-ja-choice' || answerMode === 'typing-ja') &&
            isSpeechSupported() && (
              <button
                type="button"
                className={`btn-mini ${settings.autoSpeakEn ? 'active' : ''}`}
                onClick={() =>
                  onUpdateSettings({ autoSpeakEn: !settings.autoSpeakEn })
                }
                title="英単語の自動発音ON/OFF"
              >
                {settings.autoSpeakEn ? '🗣️ 自動発音ON' : '🗣️ 自動発音OFF'}
              </button>
            )}
          <button
            type="button"
            className="btn-mini danger"
            onClick={() => {
              if (resultsRef.current.length > 0 || battleRef.current) {
                finishSession(resultsRef.current, battleRef.current);
              } else {
                clearAllTimers();
                onExit();
              }
            }}
          >
            終了
          </button>
        </div>
      </div>

      {battleState && (
        <div
          className={`scoreboard ${battleState.mode === 'cpu-4p' ? 'four-p' : 'two-p'}`}
        >
          {battleState.participants.map((p) => {
            const pct = Math.max(
              0,
              Math.min(100, (p.score / battleState.winScore) * 100),
            );
            return (
              <div
                key={p.id}
                className={`score-card ${p.isHuman ? 'human' : ''} ${p.dobon ? 'dobon' : ''}`}
              >
                <div className="score-card-top">
                  <span className="score-name">{p.name}</span>
                  <span className="score-pts">
                    {p.score}
                    <small>/{battleState.winScore}pt</small>
                  </span>
                </div>
                <div className="score-bar">
                  <div className="score-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                <div className="score-wrongs" aria-label={`誤答 ${p.wrong}回`}>
                  {Array.from({ length: battleState.dobonLimit }, (_, i) => (
                    <span
                      key={i}
                      className={`x-pip ${i < p.wrong ? 'filled' : ''}`}
                    >
                      ×
                    </span>
                  ))}
                  {p.dobon && <span className="dobon-tag">ドボン</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {liveFeed.length > 0 && (
        <div className="live-feed" role="status">
          {liveFeed.map((line, i) => (
            <span key={i} className="feed-chip">
              {line}
            </span>
          ))}
        </div>
      )}

      <div className="clue-card">
        <div className="clue-header">
          <span className="clue-mode-badge">
            {answerMode === 'ja-to-en-panel' && '日→英 4択文字パネル'}
            {answerMode === 'en-to-ja-choice' && '英→日 早押し4択'}
            {answerMode === 'typing-en' && '記述タイピング（英単語）'}
            {answerMode === 'typing-ja' && '記述タイピング（日本語訳）'}
          </span>
          {(answerMode === 'en-to-ja-choice' || answerMode === 'typing-ja') &&
            isSpeechSupported() && (
              <button
                type="button"
                className="btn-mini"
                onClick={() => speakEnglish(currentWord.word, settings.speechRate)}
              >
                🔊 発音を聴く
              </button>
            )}
        </div>

        <div className="clue-text">
          {visibleClue}
          {phase === 'streaming' && revealedChars < clueText.length && (
            <span className="stream-cursor" aria-hidden="true">
              ▌
            </span>
          )}
        </div>

        {phase === 'streaming' && (
          <div className="buzz-stage">
            <button
              type="button"
              className="buzz-button"
              onClick={handleHumanBuzz}
            >
              <span className="buzz-main">⚡ 早押し！</span>
              <span className="buzz-sub">タップ / Space / Enter</span>
            </button>
            {gameMode === 'solo' && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleGiveUp}
              >
                わからない（答えを見る）
              </button>
            )}
          </div>
        )}

        {phase === 'cpu-answering' && (
          <div className="cpu-thinking-box">
            ⚡ CPUが早押ししました！解答判定中...
          </div>
        )}

        {phase === 'answering' && (
          <div className="answer-stage">
            {remainingMs !== null ? (
              <div className="timer-wrap">
                <div className="timer-label-row">
                  <span>
                    {answerMode === 'ja-to-en-panel'
                      ? `${panelIdx + 1}文字目（文字数非公開）`
                      : '解答残り時間'}
                  </span>
                  <strong className={remainingMs <= 2000 ? 'urgent' : ''}>
                    {(remainingMs / 1000).toFixed(1)} 秒
                  </strong>
                </div>
                <div className="timer-bar">
                  <div
                    className={`timer-bar-fill ${remainingMs <= 2000 ? 'urgent' : ''}`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="timer-unlimited-note">
                ⏱ 制限時間：無制限
                {answerMode === 'ja-to-en-panel'
                  ? ` ・ ${panelIdx + 1}文字目（正解文字数は完了まで非公開）`
                  : ''}
              </div>
            )}

            {answerMode === 'ja-to-en-panel' && (
              <>
                <div className="spell-progress" aria-live="polite">
                  {typedLetters.map((ch, idx) => (
                    <span key={idx} className="spell-tile confirmed">
                      {ch.toUpperCase()}
                    </span>
                  ))}
                  <span className="spell-tile active">?</span>
                </div>

                <div className="panel-grid">
                  {currentPanel.map((ch, idx) => (
                    <button
                      key={`${panelIdx}-${ch}-${idx}`}
                      type="button"
                      className="panel-btn"
                      onClick={() => handlePanelPick(ch)}
                    >
                      <span className="panel-key-hint">{KEY_HINTS[idx]}</span>
                      <span className="panel-char">{ch.toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {answerMode === 'en-to-ja-choice' && (
              <div className="choice-grid">
                {meaningChoices.map((ch, idx) => (
                  <button
                    key={`${ch.wordId}-${idx}`}
                    type="button"
                    className="choice-btn"
                    onClick={() => handleMeaningChoicePick(ch)}
                  >
                    <span className="panel-key-hint">{KEY_HINTS[idx]}</span>
                    <span className="choice-text">{ch.text}</span>
                  </button>
                ))}
              </div>
            )}

            {(answerMode === 'typing-en' || answerMode === 'typing-ja') && (
              <form className="typing-form" onSubmit={handleTypingSubmit}>
                <input
                  ref={typingInputRef}
                  type="text"
                  className="text-input typing-input"
                  value={typingInput}
                  onChange={(e) => setTypingInput(e.target.value)}
                  placeholder={
                    answerMode === 'typing-en'
                      ? '英単語のスペルを入力してEnter...'
                      : '日本語の意味を入力してEnter...'
                  }
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <button type="submit" className="btn btn-primary btn-lg">
                  解答を送信 (Enter)
                </button>
              </form>
            )}
          </div>
        )}

        {phase === 'revealed' && (
          <div className="reveal-card">
            {outcomeBanner && (
              <div className={`outcome-banner ${outcomeBanner.kind}`}>
                {outcomeBanner.text}
              </div>
            )}

            <div className="reveal-word-header">
              <div>
                <div className="reveal-word-main">
                  <span className="reveal-word">{currentWord.word}</span>
                  <span className="reveal-phonetic">{currentWord.phonetic}</span>
                  <span className="pos-chip">{currentWord.pos}</span>
                  <span className="theme-chip">{currentWord.themeTag}</span>
                </div>
                <div className="reveal-meaning">
                  <strong>{currentWord.meaning}</strong>
                  {currentWord.subMeanings.length > 0 && (
                    <span className="reveal-subs">
                      ／ {currentWord.subMeanings.join('・')}
                    </span>
                  )}
                </div>
              </div>

              <div className="reveal-audio-actions">
                {isSpeechSupported() && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        speakEnglish(currentWord.word, settings.speechRate)
                      }
                    >
                      🔊 単語
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        speakEnglish(currentWord.exampleEn, settings.speechRate)
                      }
                    >
                      🗣️ 例文
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className={`btn btn-sm ${isBookmarked ? 'btn-warn' : 'btn-ghost'}`}
                  onClick={() => onToggleBookmark(currentWord.id)}
                >
                  {isBookmarked ? '★ 保存済' : '☆ 栞'}
                </button>
              </div>
            </div>

            <div className="reveal-details">
              <div className="detail-row">
                <span className="detail-label">例文</span>
                <div>
                  <div className="detail-en">{currentWord.exampleEn}</div>
                  <div className="detail-ja">{currentWord.exampleJa}</div>
                </div>
              </div>
              <div className="detail-row">
                <span className="detail-label">語源</span>
                <div className="detail-text">{currentWord.etymology}</div>
              </div>
              <div className="detail-row">
                <span className="detail-label">混同注意</span>
                <div className="detail-text">{currentWord.confusables}</div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg next-btn"
              onClick={handleNext}
            >
              {battleState?.finished
                ? '結果画面を見る (Enter / Space)'
                : gameMode === 'solo' && !endless && qIndex + 1 >= questions.length
                  ? 'セッション結果を見る (Enter / Space)'
                  : '次の問題へ (Enter / Space)'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
