export type PartNumber = 1 | 2 | 3;

export type PosTag =
  | '動詞'
  | '名詞'
  | '形容詞'
  | '副詞'
  | '前置詞'
  | '接続詞'
  | '助動詞'
  | '代名詞';

export type ThemeTag =
  | '思考・判断'
  | '変化・増減'
  | '行動・創造'
  | '伝達・言語'
  | '感情・心理'
  | '人間関係・交流'
  | '社会・政治'
  | '法律・ルール'
  | '経済・ビジネス'
  | '科学・技術'
  | '自然・環境'
  | '健康・身体'
  | '教育・学問'
  | '文化・歴史'
  | '時間・空間'
  | '状態・性質'
  | '評価・価値'
  | '資源・生活'
  | '移動・輸送'
  | '論理・構造';

export interface WordEntry {
  id: number;
  part: PartNumber;
  section: number; // 1..19
  word: string; // lowercase a-z
  pos: PosTag | string;
  meaning: string;
  subMeanings: string[];
  phonetic: string;
  etymology: string;
  exampleEn: string;
  exampleJa: string;
  confusables: string;
  themeTag: ThemeTag | string;
  isCustom?: boolean;
}

export type AnswerMode =
  | 'ja-to-en-panel'
  | 'en-to-ja-choice'
  | 'typing-en'
  | 'typing-ja';

export type GameMode = 'solo' | 'cpu-1v1' | 'cpu-4p';

export type CpuDifficulty = 'easy' | 'normal' | 'hard' | 'master';

export type TimerPreset = 'official' | 'practice' | 'unlimited';

export type StudyTarget = 'all' | 'unseen' | 'weak' | 'bookmarked';

export type HalfBlockMode = 'all' | 'first50' | 'second50';

export interface SoloFilterConfig {
  parts: PartNumber[];
  sections: number[]; // 1..19
  halfBlock: HalfBlockMode;
  specificBlock50: number | null; // 1..38 (1 => 1-50, 2 => 51-100, ..., 38 => 1851-1900)
  target: StudyTarget;
  questionCount: number; // 10, 20, 50, 100, or 0 for endless
  includeCustom: boolean;
  customWordIds?: number[]; // set when launching from Systematic Study group
  customLabel?: string;
}

export interface UserSettings {
  answerMode: AnswerMode;
  timerPreset: TimerPreset;
  cpuDifficulty: CpuDifficulty;
  sfxMuted: boolean;
  autoSpeakEn: boolean;
  speechRate: number;
  textSpeedMs: number;
}

export interface WordStat {
  seen: number;
  correct: number;
  wrong: number;
  streak: number;
  mastered: boolean;
  lastSeenAt: string;
  lastWrongAt?: string;
}

export interface BattleRecord {
  id: string;
  playedAt: string;
  gameMode: GameMode;
  answerMode: AnswerMode;
  difficulty?: CpuDifficulty;
  won: boolean;
  rank: number;
  playerScore: number;
  playerWrong: number;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  label: string;
}

export interface UserProgress {
  stats: Record<string, WordStat>;
  bookmarks: number[];
  battleHistory: BattleRecord[];
  customWords: WordEntry[];
  settings: UserSettings;
  totalAnswered: number;
  totalCorrect: number;
  bestStreak: number;
  currentStreak: number;
}

export interface AccountRecord {
  id: string;
  name: string;
  salt: string;
  pinHash: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface SessionResultItem {
  word: WordEntry;
  correct: boolean;
  elapsedMs: number;
  buzzedAtRatio: number;
  userAnswer: string;
  winnerName?: string;
}

export type AppTab = 'quiz' | 'systematic' | 'dictionary' | 'analytics';
