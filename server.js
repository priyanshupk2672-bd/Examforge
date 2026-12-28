import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { z } from 'zod';
import { getConfig } from './server/config.js';
import {
  verifyPasscode,
  createSessionToken,
  setSessionCookie,
  clearSessionCookie,
  isRequestUnlocked,
  getClientIp,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogins,
} from './server/auth.js';
import {
  reviewRequestSchema,
  writingFeedbackSchema,
  countWords,
  buildSampleFeedback,
  MARKING_INSTRUCTIONS,
} from './server/rubric.js';
import { createStorage } from './server/storage.js';
import { generateWritingReview } from './server/aiProvider.js';
import { submitAttemptSchema, testPackSchema, scoreAttempt } from './server/cbtScoring.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

const config = getConfig();
const storage = createStorage(config);

if (!config.hasPasscode && config.isCloudRun) {
  console.warn('[ExamForge] APP_PASSCODE is not set. App will stay locked (fail-closed) until configured.');
}
if (!config.hasActiveAiKey) {
  console.warn(
    `[ExamForge] No API key set for provider "${config.aiProvider}". Reviews will return clearly marked sample feedback.`
  );
}
if (storage.mode === 'memory') {
  console.warn('[ExamForge] Running with in-memory quota/history storage (local mode).');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.use(express.json({ limit: '512kb' }));

function requireUnlocked(req, res, next) {
  if (!config.hasPasscode && !config.allowUnconfiguredLocal) {
    return res.status(503).json({
      error: 'APP_PASSCODE is not configured on the server yet.',
      code: 'PASSCODE_NOT_CONFIGURED',
    });
  }
  if (!isRequestUnlocked(req, config)) {
    return res.status(401).json({
      error: 'Passcode required to access ExamForge.',
      code: 'UNAUTHORIZED',
    });
  }
  return next();
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    storageMode: storage.mode,
    aiProvider: config.aiProvider,
    aiModel: config.aiModel,
    aiConfigured: config.hasActiveAiKey,
    passcodeConfigured: config.hasPasscode,
  });
});

app.get('/api/auth/status', (req, res) => {
  res.json({
    configured: config.hasPasscode,
    unlocked: isRequestUnlocked(req, config),
    aiConfigured: config.hasActiveAiKey,
    aiProvider: config.aiProvider,
    aiModel: config.aiModel,
    dailyLimit: config.dailyLimit,
    storageMode: storage.mode,
  });
});

app.post('/api/auth/unlock', (req, res) => {
  if (!config.hasPasscode) {
    return res.status(503).json({
      error: 'Server passcode (APP_PASSCODE) has not been configured yet.',
      code: 'PASSCODE_NOT_CONFIGURED',
    });
  }

  const ip = getClientIp(req);
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return res.status(429).json({
      error: `Too many incorrect attempts. Try again in ${Math.ceil(rate.retryAfterSec / 60)} minute(s).`,
    });
  }

  const schema = z.object({ passcode: z.string().min(1).max(200) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a passcode.' });
  }

  if (!verifyPasscode(parsed.data.passcode, config.passcode)) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'Incorrect passcode. Please try again.' });
  }

  clearFailedLogins(ip);
  const token = createSessionToken(config);
  setSessionCookie(res, token, config);
  return res.json({
    unlocked: true,
    aiConfigured: config.hasActiveAiKey,
    aiProvider: config.aiProvider,
    aiModel: config.aiModel,
    dailyLimit: config.dailyLimit,
  });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res, config);
  res.json({ unlocked: false });
});

app.get('/api/quota', requireUnlocked, async (_req, res) => {
  try {
    const quota = await storage.getQuota();
    res.json({
      ...quota,
      aiConfigured: config.hasActiveAiKey,
      aiProvider: config.aiProvider,
      aiModel: config.aiModel,
    });
  } catch (err) {
    console.error('[ExamForge] quota fetch error:', err?.message || err);
    res.status(500).json({ error: 'Unable to load daily review quota.' });
  }
});

app.get('/api/rubric', requireUnlocked, (_req, res) => {
  res.json({ instructions: MARKING_INSTRUCTIONS });
});

app.post('/api/review-writing', requireUnlocked, async (req, res) => {
  const parsed = reviewRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid essay submission.',
      details: parsed.error.issues.slice(0, 3).map((i) => i.message),
    });
  }

  const { promptId, promptTitle, promptText, promptType, essay, timeSpentSec } = parsed.data;
  const wordCount = countWords(essay);
  if (wordCount < 10) {
    return res.status(400).json({
      error: 'Please write at least 10 words before submitting for review.',
    });
  }

  // If no AI key is set for the active provider, return clearly marked sample feedback
  // without consuming the 10/day live AI review cap.
  if (!config.hasActiveAiKey) {
    const feedback = buildSampleFeedback(essay, wordCount);
    const review = {
      id: crypto.randomUUID(),
      promptId,
      promptTitle,
      promptText,
      promptType,
      essay,
      wordCount,
      timeSpentSec,
      source: 'sample',
      provider: 'sample',
      model: 'none',
      feedback,
      createdAt: new Date().toISOString(),
    };

    try {
      await storage.saveReview(review);
      const quota = await storage.getQuota();
      return res.json({
        review,
        quota,
        notice: 'No AI API key is configured on the server. Showing clearly marked sample feedback.',
      });
    } catch (err) {
      console.error('[ExamForge] sample review save error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to save review record.' });
    }
  }

  // Reserve a daily quota slot atomically before calling the AI provider.
  let reservation;
  try {
    reservation = await storage.reserveQuotaSlot();
  } catch (err) {
    console.error('[ExamForge] quota reserve error:', err?.message || err);
    return res.status(500).json({ error: 'Could not verify daily review quota. Please retry.' });
  }

  if (!reservation.allowed) {
    return res.status(429).json({
      error: `Daily limit reached (${reservation.quota.limit} AI reviews per day). Resets at midnight IST. You can still use "Copy for review".`,
      code: 'DAILY_LIMIT_REACHED',
      quota: reservation.quota,
    });
  }

  let aiResult;
  try {
    aiResult = await generateWritingReview(config, {
      promptText,
      promptType,
      essay,
      wordCount,
    });
  } catch (err) {
    // Refund slot so failed provider calls do not consume the user's daily allowance.
    await storage.releaseQuotaSlot(reservation.quota.dateKey).catch(() => {});
    console.error('[ExamForge] AI provider error:', err?.message || err, err?.detail || '');
    const statusCode = err?.statusCode === 429 ? 429 : 502;
    return res.status(statusCode).json({
      error: err?.message || 'AI review failed. Your daily quota was not deducted.',
      code: 'AI_PROVIDER_ERROR',
    });
  }

  const review = {
    id: crypto.randomUUID(),
    promptId,
    promptTitle,
    promptText,
    promptType,
    essay,
    wordCount,
    timeSpentSec,
    source: 'ai',
    provider: aiResult.provider,
    model: aiResult.model,
    usage: aiResult.usage,
    feedback: aiResult.feedback,
    createdAt: new Date().toISOString(),
  };

  let savedToServer = true;
  try {
    await storage.saveReview(review);
  } catch (err) {
    savedToServer = false;
    console.error('[ExamForge] review persist error:', err?.message || err);
  }

  return res.json({
    review,
    quota: reservation.quota,
    savedToServer,
  });
});

app.get('/api/reviews', requireUnlocked, async (_req, res) => {
  try {
    const reviews = await storage.listReviews(200);
    res.json({ reviews });
  } catch (err) {
    console.error('[ExamForge] listReviews error:', err?.message || err);
    res.status(500).json({ error: 'Failed to load essay history.' });
  }
});

app.delete('/api/reviews/:id', requireUnlocked, async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return res.status(400).json({ error: 'Invalid review ID.' });
  }
  try {
    const deleted = await storage.deleteReview(id);
    res.json({ deleted });
  } catch (err) {
    console.error('[ExamForge] deleteReview error:', err?.message || err);
    res.status(500).json({ error: 'Failed to delete review.' });
  }
});

const importReviewSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  promptId: z.string().min(1).max(80),
  promptTitle: z.string().min(1).max(200),
  promptText: z.string().min(1).max(2000),
  promptType: z.string().min(1).max(60).optional().default('Essay'),
  essay: z.string().min(1).max(20000),
  wordCount: z.number().int().min(0).max(10000),
  timeSpentSec: z.number().int().min(0).max(10800).optional().default(0),
  source: z.enum(['ai', 'sample', 'import']).catch('import'),
  provider: z.string().max(40).optional().default('import'),
  model: z.string().max(80).optional().default('imported'),
  feedback: writingFeedbackSchema,
  createdAt: z.string().datetime({ offset: true }).max(40),
});

app.post('/api/reviews/import', requireUnlocked, async (req, res) => {
  const payloadSchema = z.object({
    reviews: z.array(importReviewSchema).max(200),
  });
  const parsed = payloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Import payload failed validation.',
      details: parsed.error.issues.slice(0, 3).map((i) => i.message),
    });
  }
  try {
    const result = await storage.importReviews(parsed.data.reviews);
    res.json(result);
  } catch (err) {
    console.error('[ExamForge] importReviews error:', err?.message || err);
    res.status(500).json({ error: 'Failed to import reviews.' });
  }
});

// ---- Phase 1 RRB NTPC CBT 1 endpoints ----

app.post('/api/cbt/submit-attempt', requireUnlocked, async (req, res) => {
  const parsed = submitAttemptSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid mock attempt submission.',
      details: parsed.error.issues.slice(0, 3).map((i) => i.message),
    });
  }

  const data = parsed.data;
  const report = scoreAttempt({
    questions: data.questions,
    responses: data.responses,
    timeMsByQuestion: data.timeMsByQuestion,
  });

  const attemptRecord = {
    id: data.clientId,
    clientId: data.clientId,
    packId: data.packId,
    packTitle: data.packTitle,
    mode: data.mode,
    status: 'submitted',
    startedAt: data.startedAt,
    submittedAt: new Date().toISOString(),
    elapsedSec: data.elapsedSec,
    markedIds: data.markedIds,
    responses: data.responses,
    timeMsByQuestion: data.timeMsByQuestion,
    questions: data.questions,
    report,
    synced: true,
  };

  try {
    const saved = await storage.saveAttemptIdempotent(attemptRecord);
    return res.json({
      attempt: saved.attempt,
      duplicate: saved.duplicate,
    });
  } catch (err) {
    console.error('[ExamForge] CBT submit error:', err?.message || err);
    return res.status(500).json({ error: 'Could not sync attempt to server.' });
  }
});

app.get('/api/cbt/attempts', requireUnlocked, async (_req, res) => {
  try {
    const attempts = await storage.listAttempts(100);
    res.json({ attempts });
  } catch (err) {
    console.error('[ExamForge] CBT listAttempts error:', err?.message || err);
    res.status(500).json({ error: 'Failed to load synced mock attempts.' });
  }
});

app.get('/api/cbt/packs', requireUnlocked, async (_req, res) => {
  try {
    const packs = await storage.listCustomPacks(50);
    res.json({ packs });
  } catch (err) {
    console.error('[ExamForge] CBT listCustomPacks error:', err?.message || err);
    res.status(500).json({ error: 'Failed to load custom question packs.' });
  }
});

app.post('/api/cbt/packs', requireUnlocked, async (req, res) => {
  const parsed = testPackSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Question pack validation failed.',
      details: parsed.error.issues.slice(0, 3).map((i) => i.message),
    });
  }
  try {
    const pack = await storage.saveCustomPack({
      ...parsed.data,
      isCustom: true,
      downloadedAt: Date.now(),
    });
    res.json({ pack });
  } catch (err) {
    console.error('[ExamForge] CBT saveCustomPack error:', err?.message || err);
    res.status(500).json({ error: 'Failed to save question pack.' });
  }
});

app.delete('/api/cbt/packs/:id', requireUnlocked, async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return res.status(400).json({ error: 'Invalid pack ID.' });
  }
  try {
    const deleted = await storage.deleteCustomPack(id);
    res.json({ deleted });
  } catch (err) {
    console.error('[ExamForge] CBT deleteCustomPack error:', err?.message || err);
    res.status(500).json({ error: 'Failed to delete question pack.' });
  }
});

// Serve static Vite build in production
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );

  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found.' });
    }
    return res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.send('ExamForge API is running. Run "npm run build" to serve the web app.');
  });
}

app.listen(config.port, config.host, () => {
  console.log(`ExamForge running at http://localhost:${config.port}`);
});
