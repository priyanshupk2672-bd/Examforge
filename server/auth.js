import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'ef_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 10;

const failedAttemptsByIp = new Map();

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

export function verifyPasscode(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string') return false;
  const trimmedCandidate = candidate.trim();
  const trimmedExpected = expected.trim();
  if (!trimmedCandidate || !trimmedExpected) return false;
  return crypto.timingSafeEqual(sha256(trimmedCandidate), sha256(trimmedExpected));
}

function getSigningKey(config) {
  if (config.sessionSecret) {
    return crypto.createHash('sha256').update(`ef-session:${config.sessionSecret}`, 'utf8').digest();
  }
  return crypto.createHash('sha256').update(`ef-session-derived:${config.passcode}`, 'utf8').digest();
}

export function createSessionToken(config, now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({
      iat: now,
      exp: now + SESSION_TTL_MS,
      ver: 1,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey(config)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, config, now = Date.now()) {
  if (!config.hasPasscode || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey(config))
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp <= now) return false;
    return true;
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      // Skip malformed cookie value
    }
  }
  return out;
}

export function setSessionCookie(res, token, config) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (config.cookieSecure) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(res, config) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (config.cookieSecure) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function isRequestUnlocked(req, config) {
  if (!config.hasPasscode) {
    return config.allowUnconfiguredLocal;
  }
  const cookies = parseCookies(req.headers.cookie || '');
  return verifySessionToken(cookies[SESSION_COOKIE_NAME], config);
}

export function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function checkLoginRateLimit(ip, now = Date.now()) {
  const record = failedAttemptsByIp.get(ip);
  if (!record || now - record.windowStart > LOGIN_WINDOW_MS) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (record.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - record.windowStart)) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLogin(ip, now = Date.now()) {
  if (failedAttemptsByIp.size >= 2000) {
    for (const [key, entry] of failedAttemptsByIp) {
      if (now - entry.windowStart > LOGIN_WINDOW_MS) failedAttemptsByIp.delete(key);
    }
    if (failedAttemptsByIp.size >= 2000) {
      const oldestKey = failedAttemptsByIp.keys().next().value;
      if (oldestKey !== undefined) failedAttemptsByIp.delete(oldestKey);
    }
  }
  const record = failedAttemptsByIp.get(ip);
  if (!record || now - record.windowStart > LOGIN_WINDOW_MS) {
    failedAttemptsByIp.set(ip, { count: 1, windowStart: now });
  } else {
    record.count += 1;
  }
}

export function clearFailedLogins(ip) {
  failedAttemptsByIp.delete(ip);
}
