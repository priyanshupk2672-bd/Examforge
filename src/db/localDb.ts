import Dexie, { type Table } from 'dexie';
import type {
  CbtAttemptRecord,
  CbtQuestion,
  EssayDraft,
  HistoryExportPayload,
  MistakeEntryRecord,
  TestPack,
  WritingReviewRecord,
} from '../types';

export interface AppSetting {
  key: string;
  value: string;
}

class ExamForgeLocalDB extends Dexie {
  drafts!: Table<EssayDraft, string>;
  reviews!: Table<WritingReviewRecord, string>;
  settings!: Table<AppSetting, string>;
  testPacks!: Table<TestPack, string>;
  attempts!: Table<CbtAttemptRecord, string>;
  mistakes!: Table<MistakeEntryRecord, string>;

  constructor() {
    super('examforge_local_v1');
    this.version(1).stores({
      drafts: 'promptId, updatedAt',
      reviews: 'id, promptId, createdAt',
      settings: 'key',
    });
    this.version(2).stores({
      drafts: 'promptId, updatedAt',
      reviews: 'id, promptId, createdAt',
      settings: 'key',
      testPacks: 'id, examCode, kind, downloadedAt',
      attempts: 'id, clientId, packId, status, startedAt, submittedAt',
      mistakes: 'id, questionId, lastWrongAt, bookmarked, resolved',
    });
  }
}

export const localDb = new ExamForgeLocalDB();

// ---- CBT Packs ----

export async function saveTestPackLocally(pack: TestPack): Promise<void> {
  await localDb.testPacks.put({ ...pack, downloadedAt: pack.downloadedAt || Date.now() });
}

export async function mergeCustomPacksLocally(packs: TestPack[]): Promise<void> {
  if (packs.length === 0) return;
  await localDb.testPacks.bulkPut(
    packs.map((p) => ({ ...p, downloadedAt: p.downloadedAt || Date.now(), isCustom: true }))
  );
}

export async function deleteTestPackLocally(id: string): Promise<void> {
  await localDb.testPacks.delete(id);
}

// ---- CBT Attempts (crash-safe) ----

export async function saveAttemptLocally(attempt: CbtAttemptRecord): Promise<void> {
  await localDb.attempts.put(attempt);
}

export async function getActiveAttempt(): Promise<CbtAttemptRecord | undefined> {
  const list = await localDb.attempts.where('status').equals('in_progress').toArray();
  return list.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
}

export async function mergeAttemptsLocally(attempts: CbtAttemptRecord[]): Promise<void> {
  if (attempts.length === 0) return;
  await localDb.attempts.bulkPut(attempts);
}

export async function deleteAttemptLocally(id: string): Promise<void> {
  await localDb.attempts.delete(id);
}

// ---- Mistake Book ----

export async function logMistakeLocally(question: CbtQuestion): Promise<void> {
  const existing = await localDb.mistakes.get(question.id);
  await localDb.mistakes.put({
    id: question.id,
    questionId: question.id,
    question,
    wrongCount: (existing?.wrongCount || 0) + 1,
    lastWrongAt: new Date().toISOString(),
    bookmarked: existing?.bookmarked || false,
    resolved: false,
  });
}

export async function toggleBookmarkLocally(question: CbtQuestion): Promise<boolean> {
  const existing = await localDb.mistakes.get(question.id);
  const nextBookmarked = !existing?.bookmarked;
  await localDb.mistakes.put({
    id: question.id,
    questionId: question.id,
    question,
    wrongCount: existing?.wrongCount || 0,
    lastWrongAt: existing?.lastWrongAt || new Date().toISOString(),
    bookmarked: nextBookmarked,
    resolved: existing?.resolved || false,
  });
  return nextBookmarked;
}

export async function setMistakeResolved(questionId: string, resolved: boolean): Promise<void> {
  const existing = await localDb.mistakes.get(questionId);
  if (!existing) return;
  await localDb.mistakes.put({ ...existing, resolved });
}

export async function removeMistakeLocally(questionId: string): Promise<void> {
  await localDb.mistakes.delete(questionId);
}

// ---- IELTS Drafts & Reviews ----

export async function saveDraft(draft: EssayDraft): Promise<void> {
  await localDb.drafts.put(draft);
}

export async function getDraft(promptId: string): Promise<EssayDraft | undefined> {
  return localDb.drafts.get(promptId);
}

export async function deleteDraft(promptId: string): Promise<void> {
  await localDb.drafts.delete(promptId);
}

export async function saveReviewLocally(review: WritingReviewRecord): Promise<void> {
  await localDb.reviews.put(review);
}

export async function mergeReviewsLocally(reviews: WritingReviewRecord[]): Promise<void> {
  if (reviews.length === 0) return;
  await localDb.reviews.bulkPut(reviews);
}

export async function deleteReviewLocally(id: string): Promise<void> {
  await localDb.reviews.delete(id);
}

export async function buildExportPayload(): Promise<HistoryExportPayload> {
  const [reviews, drafts] = await Promise.all([
    localDb.reviews.orderBy('createdAt').reverse().toArray(),
    localDb.drafts.toArray(),
  ]);
  return {
    version: 1,
    app: 'ExamForge',
    exportedAt: new Date().toISOString(),
    reviews,
    drafts: drafts.filter((d) => d.text.trim().length > 0),
  };
}

function isHalfBand(n: unknown): n is number {
  return (
    typeof n === 'number' &&
    Number.isFinite(n) &&
    n >= 0 &&
    n <= 9 &&
    Math.abs(n * 2 - Math.round(n * 2)) < 1e-6
  );
}

function isValidReview(raw: unknown): raw is WritingReviewRecord {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(r.id)) return false;
  if (typeof r.promptId !== 'string' || typeof r.promptTitle !== 'string') return false;
  if (typeof r.promptText !== 'string' || typeof r.essay !== 'string') return false;
  if (typeof r.createdAt !== 'string') return false;
  if (!r.feedback || typeof r.feedback !== 'object') return false;
  const f = r.feedback as Record<string, unknown>;
  if (!isHalfBand(f.overallBand)) return false;
  if (!f.criteria || typeof f.criteria !== 'object') return false;
  const c = f.criteria as Record<string, Record<string, unknown>>;
  for (const key of ['taskResponse', 'coherenceCohesion', 'lexicalResource', 'grammaticalRange']) {
    if (!c[key] || !isHalfBand(c[key].band) || typeof c[key].summary !== 'string') return false;
  }
  return (
    Array.isArray(f.mistakes) &&
    Array.isArray(f.topThreeFixes) &&
    Boolean(f.weakestParagraphRewrite)
  );
}

function isValidDraft(raw: unknown): raw is EssayDraft {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as Record<string, unknown>;
  return (
    typeof d.promptId === 'string' &&
    d.promptId.length > 0 &&
    typeof d.text === 'string' &&
    typeof d.elapsedSec === 'number' &&
    typeof d.updatedAt === 'number'
  );
}

export async function parseAndImportHistoryJson(
  jsonText: string
): Promise<{
  importedReviews: WritingReviewRecord[];
  skippedReviews: number;
  importedDrafts: number;
  invalidCount: number;
}> {
  const parsed = JSON.parse(jsonText);
  const rawReviews = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.reviews)
      ? parsed.reviews
      : null;

  if (!rawReviews) {
    throw new Error(
      'This file does not look like an ExamForge history export (missing "reviews" list).'
    );
  }

  const existingReviewIds = new Set(await localDb.reviews.toCollection().primaryKeys());
  const importedReviews: WritingReviewRecord[] = [];
  let skippedReviews = 0;
  let invalidCount = 0;

  for (const item of rawReviews) {
    if (!isValidReview(item)) {
      invalidCount += 1;
      continue;
    }
    if (existingReviewIds.has(item.id)) {
      skippedReviews += 1;
      continue;
    }
    existingReviewIds.add(item.id);
    importedReviews.push({
      ...item,
      feedback: {
        ...item.feedback,
        isEstimate: true,
        disclaimer: item.feedback.disclaimer || 'Estimate, not official IELTS score.',
      },
    });
  }

  if (importedReviews.length > 0) {
    await localDb.reviews.bulkPut(importedReviews);
  }

  let importedDrafts = 0;
  const rawDrafts = Array.isArray(parsed?.drafts) ? parsed.drafts : [];
  for (const item of rawDrafts) {
    if (!isValidDraft(item)) continue;
    const existing = await localDb.drafts.get(item.promptId);
    if (!existing || item.updatedAt > existing.updatedAt) {
      await localDb.drafts.put({
        ...item,
        timerRunning: false,
        lastTickAt: null,
      });
      importedDrafts += 1;
    }
  }

  return {
    importedReviews,
    skippedReviews,
    importedDrafts,
    invalidCount,
  };
}
