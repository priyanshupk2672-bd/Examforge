export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-6';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function getConfig() {
  const providerRaw = (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase();
  const aiProvider = providerRaw === 'claude' || providerRaw === 'anthropic' ? 'claude' : 'gemini';

  const defaultModel = aiProvider === 'claude' ? DEFAULT_CLAUDE_MODEL : DEFAULT_GEMINI_MODEL;
  const aiModel = (process.env.AI_MODEL || '').trim() || defaultModel;

  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const anthropicApiKey = (process.env.ANTHROPIC_API_KEY || '').trim();

  const activeApiKey = aiProvider === 'claude' ? anthropicApiKey : geminiApiKey;
  const passcode = (process.env.APP_PASSCODE || '').trim();
  const sessionSecret = (process.env.SESSION_SECRET || '').trim();

  const parsedLimit = Number.parseInt(process.env.AI_DAILY_LIMIT || '10', 10);
  const dailyLimit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : 10;

  const isCloudRun = Boolean(process.env.K_SERVICE);
  const projectId = (process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'ancient-facility-t4flp').trim();
  const firestoreDatabaseId = (process.env.FIRESTORE_DATABASE_ID || 'examforge-db').trim();

  return {
    port: Number(process.env.PORT || 8080),
    host: isCloudRun ? '0.0.0.0' : '127.0.0.1',
    isCloudRun,
    aiProvider,
    aiModel,
    geminiApiKey,
    anthropicApiKey,
    hasActiveAiKey: Boolean(activeApiKey),
    passcode,
    hasPasscode: Boolean(passcode),
    sessionSecret,
    dailyLimit,
    timezone: DEFAULT_TIMEZONE,
    projectId,
    firestoreDatabaseId,
    allowUnconfiguredLocal: process.env.ALLOW_UNCONFIGURED_LOCAL === 'true' && !isCloudRun,
    useFirestore: isCloudRun || Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS) || process.env.USE_FIRESTORE === 'true',
    cookieSecure: isCloudRun || process.env.COOKIE_SECURE === 'true',
  };
}
