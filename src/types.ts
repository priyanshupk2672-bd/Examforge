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
