import type {
  AuthStatus,
  QuotaStatus,
  WritingPrompt,
  WritingReviewRecord,
} from '../types';

export class ApiError extends Error {
  status: number;
  code?: string;
  quota?: QuotaStatus;

  constructor(message: string, status: number, code?: string, quota?: QuotaStatus) {
    super(message);
    this.status = status;
    this.code = code;
    this.quota = quota;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data?.error || `Request failed (${res.status}).`,
      res.status,
      data?.code,
      data?.quota
    );
  }
  return data as T;
}

export function fetchAuthStatus(): Promise<AuthStatus> {
  return requestJson<AuthStatus>('/api/auth/status');
}

export function unlockWithPasscode(passcode: string): Promise<{
  unlocked: boolean;
  aiConfigured: boolean;
  aiProvider: 'gemini' | 'claude';
  aiModel: string;
  dailyLimit: number;
}> {
  return requestJson('/api/auth/unlock', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export function lockSession(): Promise<{ unlocked: boolean }> {
  return requestJson('/api/auth/logout', { method: 'POST' });
}

export function fetchQuota(): Promise<QuotaStatus> {
  return requestJson<QuotaStatus>('/api/quota');
}

export function submitEssayForReview(params: {
  prompt: WritingPrompt;
  essay: string;
  timeSpentSec: number;
}): Promise<{
  review: WritingReviewRecord;
  quota: QuotaStatus;
  notice?: string;
}> {
  return requestJson('/api/review-writing', {
    method: 'POST',
    body: JSON.stringify({
      promptId: params.prompt.id,
      promptTitle: params.prompt.title,
      promptText: params.prompt.prompt,
      promptType: params.prompt.type,
      essay: params.essay,
      timeSpentSec: Math.max(0, Math.round(params.timeSpentSec)),
    }),
  });
}

export function fetchServerReviews(): Promise<{ reviews: WritingReviewRecord[] }> {
  return requestJson('/api/reviews');
}

export function deleteServerReview(id: string): Promise<{ deleted: boolean }> {
  return requestJson(`/api/reviews/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function importReviewsToServer(
  reviews: WritingReviewRecord[]
): Promise<{ imported: number; skipped: number }> {
  return requestJson('/api/reviews/import', {
    method: 'POST',
    body: JSON.stringify({ reviews }),
  });
}

// ---- Phase 1 RRB NTPC CBT 1 ----

export function submitCbtAttempt(
  attempt: import('../types').CbtAttemptRecord
): Promise<{ attempt: import('../types').CbtAttemptRecord; duplicate: boolean }> {
  return requestJson('/api/cbt/submit-attempt', {
    method: 'POST',
    body: JSON.stringify({
      clientId: attempt.clientId,
      packId: attempt.packId,
      packTitle: attempt.packTitle,
      mode: attempt.mode,
      startedAt: attempt.startedAt,
      elapsedSec: Math.max(0, Math.round(attempt.elapsedSec)),
      responses: attempt.responses,
      timeMsByQuestion: Object.fromEntries(
        Object.entries(attempt.timeMsByQuestion || {}).map(([k, v]) => [k, Math.max(0, Math.round(v))])
      ),
      markedIds: attempt.markedIds,
      questions: attempt.questions,
    }),
  });
}

export function fetchServerAttempts(): Promise<{
  attempts: import('../types').CbtAttemptRecord[];
}> {
  return requestJson('/api/cbt/attempts');
}

export function fetchServerCustomPacks(): Promise<{
  packs: import('../types').TestPack[];
}> {
  return requestJson('/api/cbt/packs');
}

export function saveServerCustomPack(
  pack: import('../types').TestPack
): Promise<{ pack: import('../types').TestPack }> {
  return requestJson('/api/cbt/packs', {
    method: 'POST',
    body: JSON.stringify(pack),
  });
}

export function deleteServerCustomPack(id: string): Promise<{ deleted: boolean }> {
  return requestJson(`/api/cbt/packs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
