import type { CpuDifficulty, GameMode } from '../types.ts';

export const RULES_1V1 = {
  winScore: 50,
  correctPoints: 10,
  wrongPenalty: 0,
  dobonWrongLimit: 5,
} as const;

export const RULES_4P = {
  winScore: 80,
  firstCorrectPoints: 20,
  followCorrectPoints: 10,
  firstWrongPenalty: 20,
  followWrongPenalty: 10,
  dobonWrongLimit: 5,
} as const;

export interface CpuDifficultySpec {
  id: CpuDifficulty;
  label: string;
  description: string;
  minBuzzRatio: number;
  maxBuzzRatio: number;
  accuracy: number;
  panelThinkMs: number;
}

export const CPU_DIFFICULTIES: Record<CpuDifficulty, CpuDifficultySpec> = {
  easy: {
    id: 'easy',
    label: '初級（入門CPU）',
    description: '問題文の後半でゆっくり早押し・正答率68%',
    minBuzzRatio: 0.68,
    maxBuzzRatio: 0.96,
    accuracy: 0.68,
    panelThinkMs: 1600,
  },
  normal: {
    id: 'normal',
    label: '中級（標準CPU）',
    description: '中盤で着実に早押し・正答率80%',
    minBuzzRatio: 0.48,
    maxBuzzRatio: 0.84,
    accuracy: 0.8,
    panelThinkMs: 1200,
  },
  hard: {
    id: 'hard',
    label: '上級（難関大CPU）',
    description: '序盤〜中盤で鋭く早押し・正答率90%',
    minBuzzRatio: 0.3,
    maxBuzzRatio: 0.68,
    accuracy: 0.9,
    panelThinkMs: 850,
  },
  master: {
    id: 'master',
    label: '達人（みんはやS級）',
    description: '超速確定ポイントで早押し・正答率95%',
    minBuzzRatio: 0.18,
    maxBuzzRatio: 0.48,
    accuracy: 0.95,
    panelThinkMs: 600,
  },
};

export interface BattleParticipant {
  id: string;
  name: string;
  isHuman: boolean;
  score: number;
  wrong: number;
  correctCount: number;
  dobon: boolean;
  styleTag?: string;
}

export interface BattleState {
  mode: Exclude<GameMode, 'solo'>;
  difficulty: CpuDifficulty;
  winScore: number;
  dobonLimit: number;
  participants: BattleParticipant[];
  questionIndex: number;
  finished: boolean;
  winnerId: string | null;
  endReason: string | null;
}

export interface Question4pState {
  correctSoFar: number;
  actedIds: string[];
}

export function createBattleState(
  mode: Exclude<GameMode, 'solo'>,
  playerName: string,
  difficulty: CpuDifficulty,
): BattleState {
  const safeName = playerName.trim() || 'あなた';
  if (mode === 'cpu-1v1') {
    return {
      mode,
      difficulty,
      winScore: RULES_1V1.winScore,
      dobonLimit: RULES_1V1.dobonWrongLimit,
      participants: [
        {
          id: 'player',
          name: safeName,
          isHuman: true,
          score: 0,
          wrong: 0,
          correctCount: 0,
          dobon: false,
        },
        {
          id: 'cpu-1',
          name: `CPU (${CPU_DIFFICULTIES[difficulty].label.split('（')[0]})`,
          isHuman: false,
          score: 0,
          wrong: 0,
          correctCount: 0,
          dobon: false,
          styleTag: 'バランス型',
        },
      ],
      questionIndex: 0,
      finished: false,
      winnerId: null,
      endReason: null,
    };
  }

  return {
    mode,
    difficulty,
    winScore: RULES_4P.winScore,
    dobonLimit: RULES_4P.dobonWrongLimit,
    participants: [
      {
        id: 'player',
        name: safeName,
        isHuman: true,
        score: 0,
        wrong: 0,
        correctCount: 0,
        dobon: false,
      },
      {
        id: 'cpu-1',
        name: 'ライバルA',
        isHuman: false,
        score: 0,
        wrong: 0,
        correctCount: 0,
        dobon: false,
        styleTag: '速攻型',
      },
      {
        id: 'cpu-2',
        name: 'ライバルB',
        isHuman: false,
        score: 0,
        wrong: 0,
        correctCount: 0,
        dobon: false,
        styleTag: '堅実型',
      },
      {
        id: 'cpu-3',
        name: 'ライバルC',
        isHuman: false,
        score: 0,
        wrong: 0,
        correctCount: 0,
        dobon: false,
        styleTag: '追い上げ型',
      },
    ],
    questionIndex: 0,
    finished: false,
    winnerId: null,
    endReason: null,
  };
}

export function getBattleStandings(state: BattleState): BattleParticipant[] {
  return [...state.participants].sort((a, b) => {
    if (a.dobon !== b.dobon) return a.dobon ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    if (a.wrong !== b.wrong) return a.wrong - b.wrong;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return a.isHuman ? -1 : 1;
  });
}

function finalizeIfEnded(state: BattleState): BattleState {
  const reached = state.participants.find(
    (p) => !p.dobon && p.score >= state.winScore,
  );
  if (reached) {
    return {
      ...state,
      finished: true,
      winnerId: reached.id,
      endReason: `${reached.name} が ${state.winScore}pt 先取で勝利！`,
    };
  }

  const human = state.participants.find((p) => p.isHuman);
  if (human?.dobon) {
    const standings = getBattleStandings(state);
    return {
      ...state,
      finished: true,
      winnerId: standings[0]?.id ?? null,
      endReason: `${human.name} が5×ドボンで敗退！`,
    };
  }

  const alive = state.participants.filter((p) => !p.dobon);
  if (alive.length <= 1) {
    const winner = alive[0] ?? getBattleStandings(state)[0];
    return {
      ...state,
      finished: true,
      winnerId: winner?.id ?? null,
      endReason: winner
        ? `他プレイヤーのドボンにより ${winner.name} の勝利！`
        : '全員ドボンで終了',
    };
  }

  return state;
}

/**
 * Applies one answer outcome in CPU 1v1 mode (+10pt correct, +1x wrong, 5x dobon, 50pt win).
 */
export function apply1v1Answer(
  state: BattleState,
  participantId: string,
  correct: boolean,
): { nextState: BattleState; deltaScore: number; triggeredDobon: boolean } {
  if (state.mode !== 'cpu-1v1') {
    throw new Error('apply1v1Answer requires cpu-1v1 state');
  }
  if (state.finished) {
    return { nextState: state, deltaScore: 0, triggeredDobon: false };
  }

  let deltaScore = 0;
  let triggeredDobon = false;

  const participants = state.participants.map((p) => {
    if (p.id !== participantId || p.dobon) return p;
    if (correct) {
      deltaScore = RULES_1V1.correctPoints;
      return {
        ...p,
        score: p.score + deltaScore,
        correctCount: p.correctCount + 1,
      };
    }
    const nextWrong = p.wrong + 1;
    triggeredDobon = nextWrong >= RULES_1V1.dobonWrongLimit;
    return {
      ...p,
      wrong: nextWrong,
      dobon: triggeredDobon,
    };
  });

  const nextState = finalizeIfEnded({
    ...state,
    participants,
    questionIndex: state.questionIndex + 1,
  });

  return { nextState, deltaScore, triggeredDobon };
}

/**
 * Applies one participant's answer outcome in CPU 4-player mode:
 * - 1抜け (correctRank 1): +20pt
 * - 2〜3抜け (correctRank 2 or 3): +10pt
 * - 誤答: -20pt before 1抜け, -10pt after 1抜け; +1x (5x dobon)
 * - Win at 80pt.
 */
export function apply4pAnswer(
  state: BattleState,
  qState: Question4pState,
  participantId: string,
  correct: boolean,
): {
  nextState: BattleState;
  nextQState: Question4pState;
  deltaScore: number;
  correctRank: number | null;
  triggeredDobon: boolean;
} {
  if (state.mode !== 'cpu-4p') {
    throw new Error('apply4pAnswer requires cpu-4p state');
  }
  if (state.finished || qState.actedIds.includes(participantId)) {
    return {
      nextState: state,
      nextQState: qState,
      deltaScore: 0,
      correctRank: null,
      triggeredDobon: false,
    };
  }

  let deltaScore = 0;
  let correctRank: number | null = null;
  let triggeredDobon = false;
  let nextCorrectSoFar = qState.correctSoFar;

  const participants = state.participants.map((p) => {
    if (p.id !== participantId || p.dobon) return p;
    if (correct) {
      nextCorrectSoFar += 1;
      correctRank = nextCorrectSoFar;
      deltaScore =
        correctRank === 1
          ? RULES_4P.firstCorrectPoints
          : RULES_4P.followCorrectPoints;
      return {
        ...p,
        score: p.score + deltaScore,
        correctCount: p.correctCount + 1,
      };
    }
    deltaScore =
      qState.correctSoFar === 0
        ? -RULES_4P.firstWrongPenalty
        : -RULES_4P.followWrongPenalty;
    const nextWrong = p.wrong + 1;
    triggeredDobon = nextWrong >= RULES_4P.dobonWrongLimit;
    return {
      ...p,
      score: p.score + deltaScore,
      wrong: nextWrong,
      dobon: triggeredDobon,
    };
  });

  const nextQState: Question4pState = {
    correctSoFar: nextCorrectSoFar,
    actedIds: [...qState.actedIds, participantId],
  };

  const nextState = finalizeIfEnded({
    ...state,
    participants,
  });

  return {
    nextState,
    nextQState,
    deltaScore,
    correctRank,
    triggeredDobon,
  };
}

export function advanceBattleQuestion(state: BattleState): BattleState {
  return {
    ...state,
    questionIndex: state.questionIndex + 1,
  };
}

/**
 * Schedules a CPU buzz delay in ms based on question text total reveal duration,
 * difficulty tier, and rival style.
 */
export function computeCpuBuzzDelayMs(
  totalRevealMs: number,
  difficulty: CpuDifficulty,
  styleTag?: string,
  rng: () => number = Math.random,
): number {
  const spec = CPU_DIFFICULTIES[difficulty];
  let ratio =
    spec.minBuzzRatio + rng() * (spec.maxBuzzRatio - spec.minBuzzRatio);
  if (styleTag === '速攻型') ratio *= 0.88;
  if (styleTag === '堅実型') ratio *= 1.08;
  if (styleTag === '追い上げ型') ratio *= 0.96;
  const clamped = Math.max(0.14, Math.min(1.18, ratio));
  return Math.round(Math.max(450, totalRevealMs * clamped));
}

export function rollCpuCorrect(
  difficulty: CpuDifficulty,
  styleTag?: string,
  rng: () => number = Math.random,
): boolean {
  let acc = CPU_DIFFICULTIES[difficulty].accuracy;
  if (styleTag === '速攻型') acc -= 0.05;
  if (styleTag === '堅実型') acc += 0.05;
  return rng() < Math.max(0.45, Math.min(0.98, acc));
}
