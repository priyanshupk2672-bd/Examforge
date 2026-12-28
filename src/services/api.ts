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
