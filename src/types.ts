export type ExamTrack = 'ntpc' | 'ielts';
export type CbtSection = 'Mathematics' | 'Reasoning' | 'General Awareness';
export type CbtQuestionType = 'mcq_single' | 'mcq_multi' | 'numeric' | 'fill_blank';
export type ContentLang = 'en' | 'hi';
export type PaletteState =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked'
  | 'answered_marked';

export interface BilingualText {
  en: string;
  hi?: string;
}

export interface CbtOption {
  id: string;
  text: BilingualText;
}

export interface CbtQuestion {
  id: string;
  examId: string;
  section: CbtSection;
  topic: string;
  type: CbtQuestionType;
  stem: BilingualText;
  options?: CbtOption[];
  answer: string | string[];
  explanation: BilingualText;
  marks: number;
  negative: number;
  difficulty: number;
  sourceLicense: 'own' | 'licensed' | 'official_public' | 'ai_reviewed';
}

export interface TestPack {
  id: string;
  examCode: string;
  title: string;
  kind: 'full' | 'mini' | 'sectional' | 'topic' | 'daily' | 'mistakes';
  description?: string;
  durationSec: number;
  marksPerQuestion: number;
  negativePerWrong: number;
  sourceLicense: 'own' | 'licensed' | 'official_public' | 'ai_reviewed';
  version: number;
  questions: CbtQuestion[];
  downloadedAt?: number;
  isCustom?: boolean;
}

export type CbtResponseValue = string | string[] | null;

export interface SectionScoreSummary {
  section: CbtSection;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  maxScore: number;
  timeMs: number;
}

export interface TopicScoreSummary {
  topic: string;
  section: CbtSection;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  timeMs: number;
}

export interface QuestionResultEntry {
  questionId: string;
  status: 'correct' | 'wrong' | 'skipped';
  isCorrect: boolean;
  marksAwarded: number;
  timeMs: number;
}

export interface CbtScoreReport {
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  grossMarks: number;
  penalty: number;
  score: number;
  maxScore: number;
  accuracy: number;
  sections: SectionScoreSummary[];
  topics: TopicScoreSummary[];
  questionResults: QuestionResultEntry[];
}

export interface CbtAttemptRecord {
  id: string;
  clientId: string;
  packId: string;
  packTitle: string;
  mode: 'mock' | 'sectional' | 'daily' | 'mistakes' | 'custom';
  status: 'in_progress' | 'submitted';
  startedAt: string;
  submittedAt?: string;
  elapsedSec: number;
  durationSec: number;
  timerRunning: boolean;
  lastTickAt: number | null;
  currentIndex: number;
  lang: ContentLang;
  visitedIds: string[];
  markedIds: string[];
  responses: Record<string, CbtResponseValue>;
  timeMsByQuestion: Record<string, number>;
  questions: CbtQuestion[];
  report?: CbtScoreReport;
  synced?: boolean;
}

export interface MistakeEntryRecord {
  id: string;
  questionId: string;
  question: CbtQuestion;
  wrongCount: number;
  lastWrongAt: string;
  bookmarked: boolean;
  resolved: boolean;
}

export interface TopicMasteryMetric {
  topic: string;
  section: CbtSection;
  attempts: number;
  correct: number;
  accuracyPct: number;
  avgTimeSec: number;
  mastery: number;
  examWeight: number;
  lastPracticedAt: string;
}

export type NtpcView = 'hub' | 'runner' | 'result' | 'mistakes' | 'analytics';

// ---- IELTS Writing Task 2 types ----

export type QuestionType =
  | 'Opinion'
  | 'Discuss Both Views'
  | 'Advantages & Disadvantages'
  | 'Problem & Solution'
  | 'Two-Part Question';

export interface WritingPrompt {
  id: string;
  number: number;
  title: string;
  topic: string;
  type: QuestionType;
  prompt: string;
  focusTip: string;
}

export interface CriterionFeedback {
  band: number;
  summary: string;
}

export interface MistakeEntry {
  quote: string;
  category: 'grammar' | 'vocabulary' | 'cohesion' | 'task' | 'punctuation';
  explanation: string;
  correction: string;
  quoteVerified?: boolean;
}

export interface WritingFeedback {
  isEstimate: true;
  disclaimer: string;
  overallBand: number;
  criteria: {
    taskResponse: CriterionFeedback;
    coherenceCohesion: CriterionFeedback;
    lexicalResource: CriterionFeedback;
    grammaticalRange: CriterionFeedback;
  };
  wordCountPenaltyNote?: string;
  mistakes: MistakeEntry[];
  topThreeFixes: string[];
  weakestParagraphRewrite: {
    label: string;
    original: string;
    rewritten: string;
    whyBetter: string;
  };
}

export interface WritingReviewRecord {
  id: string;
  promptId: string;
  promptTitle: string;
  promptText: string;
  promptType: string;
  essay: string;
  wordCount: number;
  timeSpentSec: number;
  source: 'ai' | 'sample' | 'import';
  provider: string;
  model: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
  };
  feedback: WritingFeedback;
  createdAt: string;
}

export interface EssayDraft {
  promptId: string;
  text: string;
  elapsedSec: number;
  timerRunning: boolean;
  lastTickAt: number | null;
  updatedAt: number;
}

export interface QuotaStatus {
  dateKey: string;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
  timezone: string;
  persistence: 'firestore' | 'memory';
  aiConfigured: boolean;
  aiProvider: 'gemini' | 'claude';
  aiModel: string;
}

export interface AuthStatus {
  configured: boolean;
  unlocked: boolean;
  aiConfigured: boolean;
  aiProvider: 'gemini' | 'claude';
  aiModel: string;
  dailyLimit: number;
  storageMode: 'firestore' | 'memory';
}

export type AppView = 'prompts' | 'editor' | 'result' | 'history';

export interface HistoryExportPayload {
  version: 1;
  app: 'ExamForge';
  exportedAt: string;
  reviews: WritingReviewRecord[];
  drafts: EssayDraft[];
}
