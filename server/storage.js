import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export function getDateKey(timezone = 'Asia/Kolkata', now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now); // YYYY-MM-DD
}

export function getNextResetIso(timezone = 'Asia/Kolkata', now = new Date()) {
  if (timezone === 'Asia/Kolkata') {
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffsetMs);
    const nextMidnightIst = Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      istNow.getUTCDate() + 1,
      0,
      0,
      0
    );
    return new Date(nextMidnightIst - istOffsetMs).toISOString();
  }
  const nextUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return nextUtc.toISOString();
}

export function createStorage(config) {
  let db = null;
  if (config.useFirestore) {
    const app = getApps().length
      ? getApps()[0]
      : initializeApp({ projectId: config.projectId });
    db = getFirestore(app, config.firestoreDatabaseId);
  }

  // Fallback stores used only for local development when ADC / Firestore is unavailable.
  const memQuota = new Map();
  const memReviews = new Map();

  async function getQuota() {
    const dateKey = getDateKey(config.timezone);
    const resetsAt = getNextResetIso(config.timezone);
    if (!db) {
      const used = memQuota.get(dateKey) || 0;
      return {
        dateKey,
        used,
        limit: config.dailyLimit,
        remaining: Math.max(0, config.dailyLimit - used),
        resetsAt,
        timezone: config.timezone,
        persistence: 'memory',
      };
    }

    const snap = await db.collection('ai_daily_usage').doc(dateKey).get();
    const used = snap.exists ? Number(snap.data()?.count || 0) : 0;
    return {
      dateKey,
      used,
      limit: config.dailyLimit,
      remaining: Math.max(0, config.dailyLimit - used),
      resetsAt,
      timezone: config.timezone,
      persistence: 'firestore',
    };
  }

  async function reserveQuotaSlot() {
    const dateKey = getDateKey(config.timezone);
    const resetsAt = getNextResetIso(config.timezone);
    const updatedAt = new Date().toISOString();

    if (!db) {
      const current = memQuota.get(dateKey) || 0;
      if (current >= config.dailyLimit) {
        return {
          allowed: false,
          quota: {
            dateKey,
            used: current,
            limit: config.dailyLimit,
            remaining: 0,
            resetsAt,
            timezone: config.timezone,
            persistence: 'memory',
          },
        };
      }
      const next = current + 1;
      memQuota.set(dateKey, next);
      return {
        allowed: true,
        quota: {
          dateKey,
          used: next,
          limit: config.dailyLimit,
          remaining: Math.max(0, config.dailyLimit - next),
          resetsAt,
          timezone: config.timezone,
          persistence: 'memory',
        },
      };
    }

    const ref = db.collection('ai_daily_usage').doc(dateKey);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? Number(snap.data()?.count || 0) : 0;
      if (current >= config.dailyLimit) {
        return {
          allowed: false,
          quota: {
            dateKey,
            used: current,
            limit: config.dailyLimit,
            remaining: 0,
            resetsAt,
            timezone: config.timezone,
            persistence: 'firestore',
          },
        };
      }
      const next = current + 1;
      tx.set(
        ref,
        {
          dateKey,
          count: next,
          limit: config.dailyLimit,
          updatedAt,
        },
        { merge: true }
      );
      return {
        allowed: true,
        quota: {
          dateKey,
          used: next,
          limit: config.dailyLimit,
          remaining: Math.max(0, config.dailyLimit - next),
          resetsAt,
          timezone: config.timezone,
          persistence: 'firestore',
        },
      };
    });
  }

  async function releaseQuotaSlot(dateKey) {
    const updatedAt = new Date().toISOString();
    if (!db) {
      const current = memQuota.get(dateKey) || 0;
      memQuota.set(dateKey, Math.max(0, current - 1));
      return;
    }
    const ref = db.collection('ai_daily_usage').doc(dateKey);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const current = Number(snap.data()?.count || 0);
      tx.set(
        ref,
        {
          count: Math.max(0, current - 1),
          updatedAt,
        },
        { merge: true }
      );
    });
  }

  async function saveReview(review) {
    if (!db) {
      memReviews.set(review.id, review);
      return review;
    }
    await db.collection('writing_reviews').doc(review.id).set(review);
    return review;
  }

  async function listReviews(limit = 200) {
    if (!db) {
      return [...memReviews.values()]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, limit);
    }
    const snap = await db
      .collection('writing_reviews')
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => doc.data());
  }

  async function deleteReview(id) {
    if (!db) {
      const existed = memReviews.delete(id);
      return existed;
    }
    const ref = db.collection('writing_reviews').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return false;
    await ref.delete();
    return true;
  }

  async function importReviews(reviews) {
    let imported = 0;
    let skipped = 0;

    if (!db) {
      for (const review of reviews) {
        if (memReviews.has(review.id)) {
          skipped += 1;
        } else {
          memReviews.set(review.id, review);
          imported += 1;
        }
      }
      return { imported, skipped };
    }

    for (const review of reviews) {
      const ref = db.collection('writing_reviews').doc(review.id);
      try {
        await ref.create(review);
        imported += 1;
      } catch (err) {
        if (err?.code === 6 || /ALREADY_EXISTS/i.test(String(err?.message || ''))) {
          skipped += 1;
        } else {
          throw err;
        }
      }
    }
    return { imported, skipped };
  }

  // Fallback stores used only for local development when ADC / Firestore is unavailable.
  const memAttempts = new Map();
  const memPacks = new Map();

  async function saveAttemptIdempotent(attempt) {
    if (!db) {
      if (memAttempts.has(attempt.clientId)) {
        return { attempt: memAttempts.get(attempt.clientId), duplicate: true };
      }
      memAttempts.set(attempt.clientId, attempt);
      return { attempt, duplicate: false };
    }
    const ref = db.collection('mock_attempts').doc(attempt.clientId);
    try {
      await ref.create(attempt);
      return { attempt, duplicate: false };
    } catch (err) {
      if (err?.code === 6 || /ALREADY_EXISTS/i.test(String(err?.message || ''))) {
        const existing = await ref.get();
        return { attempt: existing.data() || attempt, duplicate: true };
      }
      throw err;
    }
  }

  async function listAttempts(limit = 100) {
    if (!db) {
      return [...memAttempts.values()]
        .sort((a, b) => String(b.submittedAt || b.startedAt).localeCompare(String(a.submittedAt || a.startedAt)))
        .slice(0, limit);
    }
    const snap = await db
      .collection('mock_attempts')
      .orderBy('submittedAt', 'desc')
      .limit(limit)
      .get();
    return snap.docs.map((doc) => doc.data());
  }

  async function saveCustomPack(pack) {
    if (!db) {
      memPacks.set(pack.id, pack);
      return pack;
    }
    await db.collection('custom_question_packs').doc(pack.id).set(pack);
    return pack;
  }

  async function listCustomPacks(limit = 50) {
    if (!db) {
      return [...memPacks.values()].slice(0, limit);
    }
    const snap = await db.collection('custom_question_packs').limit(limit).get();
    return snap.docs.map((doc) => doc.data());
  }

  async function deleteCustomPack(id) {
    if (!db) {
      return memPacks.delete(id);
    }
    const ref = db.collection('custom_question_packs').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return false;
    await ref.delete();
    return true;
  }

  return {
    mode: db ? 'firestore' : 'memory',
    getQuota,
    reserveQuotaSlot,
    releaseQuotaSlot,
    saveReview,
    listReviews,
    deleteReview,
    importReviews,
    saveAttemptIdempotent,
    listAttempts,
    saveCustomPack,
    listCustomPacks,
    deleteCustomPack,
  };
}
