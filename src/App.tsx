import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { TASK2_PROMPTS, getPromptById } from './data/prompts';
import { NTPC_SEED_PACKS } from './data/ntpcSeedPack';
import {
  deleteAttemptLocally,
  deleteDraft,
  deleteReviewLocally,
  deleteTestPackLocally,
  localDb,
  logMistakeLocally,
  mergeAttemptsLocally,
  mergeCustomPacksLocally,
  mergeReviewsLocally,
  removeMistakeLocally,
  saveAttemptLocally,
  saveReviewLocally,
  saveTestPackLocally,
  setMistakeResolved,
  toggleBookmarkLocally,
} from './db/localDb';
import {
  ApiError,
  deleteServerCustomPack,
  deleteServerReview,
  fetchAuthStatus,
  fetchQuota,
  fetchServerAttempts,
  fetchServerCustomPacks,
  fetchServerReviews,
  lockSession,
  saveServerCustomPack,
  submitCbtAttempt,
  submitEssayForReview,
  unlockWithPasscode,
} from './services/api';
import { scoreAttemptClient } from './utils/cbtEngine';
import type {
  AppView,
  AuthStatus,
  CbtAttemptRecord,
  CbtQuestion,
  ExamTrack,
  NtpcView,
  QuotaStatus,
  TestPack,
  WritingPrompt,
  WritingReviewRecord,
} from './types';
import { EssayEditor } from './components/EssayEditor';
import { HistoryView } from './components/HistoryView';
import {
  BookIcon,
  ChartIcon,
  HistoryIcon,
  LockIcon,
  MoonIcon,
  PenIcon,
  SunIcon,
  TargetIcon,
} from './components/Icons';
import { PasscodeGate } from './components/PasscodeGate';
import { PromptList } from './components/PromptList';
import { ReviewResult } from './components/ReviewResult';
import { MockHub } from './components/cbt/MockHub';
import { CbtRunner } from './components/cbt/CbtRunner';
import { CbtResult } from './components/cbt/CbtResult';
import { MistakeBook } from './components/cbt/MistakeBook';
import { AnalyticsView } from './components/cbt/AnalyticsView';

const THEME_STORAGE_KEY = 'examforge_theme';
const TRACK_STORAGE_KEY = 'examforge_track';

function computeStreakDays(isoDates: string[]): number {
  if (isoDates.length === 0) return 0;
  const toDayKey = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);

  const uniqueDays = new Set(isoDates.map((iso) => toDayKey(new Date(iso))));
  let streak = 0;
  const cursor = new Date();
  if (!uniqueDays.has(toDayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (uniqueDays.has(toDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authError, setAuthError] = useState('');
  const [quota, setQuota] = useState<QuotaStatus | null>(null);

  const [track, setTrack] = useState<ExamTrack>(() => {
    const saved = localStorage.getItem(TRACK_STORAGE_KEY);
    return saved === 'ielts' ? 'ielts' : 'ntpc';
  });

  // IELTS state
  const [ieltsView, setIeltsView] = useState<AppView>('prompts');
  const [activePrompt, setActivePrompt] = useState<WritingPrompt>(TASK2_PROMPTS[0]);
  const [activeReview, setActiveReview] = useState<WritingReviewRecord | null>(null);
  const [resultNotice, setResultNotice] = useState<string | undefined>(undefined);
  const [submittingEssay, setSubmittingEssay] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // NTPC CBT 1 state
  const [ntpcView, setNtpcView] = useState<NtpcView>('hub');
  const [activeAttempt, setActiveAttempt] = useState<CbtAttemptRecord | null>(null);
  const [resultAttempt, setResultAttempt] = useState<CbtAttemptRecord | null>(null);
  const [submittingMock, setSubmittingMock] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Local IndexedDB reactive stores
  const drafts = useLiveQuery(() => localDb.drafts.toArray(), [], []) ?? [];
  const reviews =
    useLiveQuery(() => localDb.reviews.orderBy('createdAt').reverse().toArray(), [], []) ?? [];
  const storedPacks = useLiveQuery(() => localDb.testPacks.toArray(), [], []) ?? [];
  const attempts = useLiveQuery(() => localDb.attempts.toArray(), [], []) ?? [];
  const mistakes = useLiveQuery(() => localDb.mistakes.toArray(), [], []) ?? [];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(TRACK_STORAGE_KEY, track);
  }, [track]);

  const allPacks = useMemo(() => {
    const custom = storedPacks.filter((p) => p.isCustom);
    return [...NTPC_SEED_PACKS, ...custom];
  }, [storedPacks]);

  const downloadedIds = useMemo(
    () => new Set([...NTPC_SEED_PACKS.map((p) => p.id), ...storedPacks.map((p) => p.id)]),
    [storedPacks]
  );

  const inProgressAttempt = useMemo(
    () =>
      attempts
        .filter((a) => a.status === 'in_progress')
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] || null,
    [attempts]
  );

  const submittedAttempts = useMemo(
    () => attempts.filter((a) => a.status === 'submitted' && a.report),
    [attempts]
  );

  const activeMistakeCount = useMemo(
    () => mistakes.filter((m) => !m.resolved && m.wrongCount > 0).length,
    [mistakes]
  );

  const bookmarkedIds = useMemo(
    () => new Set(mistakes.filter((m) => m.bookmarked).map((m) => m.questionId)),
    [mistakes]
  );

  const mistakeIds = useMemo(
    () => new Set(mistakes.filter((m) => m.wrongCount > 0).map((m) => m.questionId)),
    [mistakes]
  );

  const xp = useMemo(() => {
    const mockXp = submittedAttempts.reduce(
      (sum, a) => sum + (a.report ? a.report.correct * 10 + 25 : 0),
      0
    );
    const essayXp = reviews.length * 60;
    return mockXp + essayXp;
  }, [submittedAttempts, reviews]);

  const streakDays = useMemo(() => {
    const dates = [
      ...submittedAttempts.map((a) => a.submittedAt || a.startedAt),
      ...reviews.map((r) => r.createdAt),
    ];
    return computeStreakDays(dates);
  }, [submittedAttempts, reviews]);

  const syncServerData = useCallback(async () => {
    try {
      const [q, r, srvAttempts, srvPacks] = await Promise.all([
        fetchQuota(),
        fetchServerReviews(),
        fetchServerAttempts().catch(() => ({ attempts: [] })),
        fetchServerCustomPacks().catch(() => ({ packs: [] })),
      ]);
      setQuota(q);
      if (r.reviews.length > 0) await mergeReviewsLocally(r.reviews);
      if (srvAttempts.attempts.length > 0) await mergeAttemptsLocally(srvAttempts.attempts);
      if (srvPacks.packs.length > 0) await mergeCustomPacksLocally(srvPacks.packs);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthStatus((prev) => (prev ? { ...prev, unlocked: false } : prev));
      }
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus()
      .then((status) => {
        setAuthStatus(status);
        if (status.unlocked) {
          void syncServerData();
        }
      })
      .catch(() => {
        setAuthError('Unable to reach server. Check your connection and reload.');
      });
  }, [syncServerData]);

  async function handleUnlock(passcode: string) {
    const result = await unlockWithPasscode(passcode);
    setAuthStatus((prev) => ({
      configured: true,
      unlocked: result.unlocked,
      aiConfigured: result.aiConfigured,
      aiProvider: result.aiProvider,
      aiModel: result.aiModel,
      dailyLimit: result.dailyLimit,
      storageMode: prev?.storageMode || 'firestore',
    }));
    await syncServerData();
  }

  async function handleLock() {
    await lockSession().catch(() => {});
    setQuota(null);
    setAuthStatus((prev) => (prev ? { ...prev, unlocked: false } : prev));
  }

  // ---- CBT 1 handlers ----

  function startPackSession(pack: TestPack) {
    const clientId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const firstQ = pack.questions[0];
    const mode: CbtAttemptRecord['mode'] =
      pack.kind === 'daily'
        ? 'daily'
        : pack.kind === 'sectional'
          ? 'sectional'
          : pack.kind === 'mistakes'
            ? 'mistakes'
            : pack.isCustom
              ? 'custom'
              : 'mock';

    const attempt: CbtAttemptRecord = {
      id: clientId,
      clientId,
      packId: pack.id,
      packTitle: pack.title,
      mode,
      status: 'in_progress',
      startedAt: new Date().toISOString(),
      elapsedSec: 0,
      durationSec: pack.durationSec,
      timerRunning: true,
      lastTickAt: Date.now(),
      currentIndex: 0,
      lang: 'en',
      visitedIds: firstQ ? [firstQ.id] : [],
      markedIds: [],
      responses: {},
      timeMsByQuestion: {},
      questions: pack.questions,
      synced: false,
    };
    void saveTestPackLocally(pack);
    void saveAttemptLocally(attempt);
    setActiveAttempt(attempt);
    setNtpcView('runner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleResumeAttempt(attempt: CbtAttemptRecord) {
    setActiveAttempt(attempt);
    setNtpcView('runner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleStartMistakeDrill(questions: CbtQuestion[]) {
    if (questions.length === 0) return;
    startPackSession({
      id: `mistakes-${Date.now()}`,
      examCode: 'ntpc_cbt1',
      title: 'Mistake Book Retry Drill',
      kind: 'mistakes',
      description: 'Targeted drill on questions you previously missed.',
      durationSec: Math.max(180, questions.length * 60),
      marksPerQuestion: 1,
      negativePerWrong: 1 / 3,
      sourceLicense: 'own',
      version: 1,
      questions,
    });
  }

  async function handleSubmitCbtAttempt(finishedAttempt: CbtAttemptRecord) {
    setSubmittingMock(true);
    const localReport = scoreAttemptClient({
      questions: finishedAttempt.questions,
      responses: finishedAttempt.responses,
      timeMsByQuestion: finishedAttempt.timeMsByQuestion,
    });

    const submittedLocal: CbtAttemptRecord = {
      ...finishedAttempt,
      status: 'submitted',
      submittedAt: new Date().toISOString(),
      timerRunning: false,
      lastTickAt: null,
      report: localReport,
      synced: false,
    };

    // Save locally immediately and log wrong answers into the Mistake Book
    await saveAttemptLocally(submittedLocal);
    for (const q of finishedAttempt.questions) {
      const qr = localReport.questionResults.find((r) => r.questionId === q.id);
      if (qr?.status === 'wrong') {
        await logMistakeLocally(q);
      }
    }

    let finalRecord = submittedLocal;
    try {
      const synced = await submitCbtAttempt(submittedLocal);
      finalRecord = { ...submittedLocal, ...synced.attempt, synced: true };
      await saveAttemptLocally(finalRecord);
    } catch {
      // Offline or transient error: keep instant client-scored record safely in IndexedDB.
    }

    setActiveAttempt(null);
    setResultAttempt(finalRecord);
    setNtpcView('result');
    setSubmittingMock(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleImportPack(pack: TestPack) {
    await saveTestPackLocally(pack);
    await saveServerCustomPack(pack).catch(() => {});
  }

  async function handleDeleteCustomPack(id: string) {
    await deleteTestPackLocally(id);
    await deleteServerCustomPack(id).catch(() => {});
  }

  // ---- IELTS handlers ----

  function handleStartPrompt(prompt: WritingPrompt) {
    setActivePrompt(prompt);
    setSubmitError('');
    setIeltsView('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleRetryPrompt(promptId: string) {
    const found = getPromptById(promptId);
    if (found) {
      handleStartPrompt(found);
    } else {
      setIeltsView('prompts');
    }
  }

  async function handleSubmitEssay(essay: string, timeSpentSec: number) {
    setSubmittingEssay(true);
    setSubmitError('');
    try {
      const response = await submitEssayForReview({
        prompt: activePrompt,
        essay,
        timeSpentSec,
      });
      await saveReviewLocally(response.review);
      await deleteDraft(activePrompt.id);
      setQuota(response.quota);
      setActiveReview(response.review);
      setResultNotice(response.notice);
      setIeltsView('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setAuthStatus((prev) => (prev ? { ...prev, unlocked: false } : prev));
          return;
        }
        if (err.quota) setQuota(err.quota);
        setSubmitError(err.message);
      } else {
        setSubmitError('Network error while submitting. Your draft is safely autosaved.');
      }
    } finally {
      setSubmittingEssay(false);
    }
  }

  async function handleDeleteReview(id: string) {
    await deleteReviewLocally(id);
    await deleteServerReview(id).catch(() => {});
    if (activeReview?.id === id) {
      setActiveReview(null);
      setIeltsView('history');
    }
  }

  const clearSubmitError = useCallback(() => setSubmitError(''), []);

  if (!authStatus && !authError) {
    return (
      <main className="gate-shell">
        <div className="gate-card" style={{ textAlign: 'center' }}>
          <img
            src="/icon-192.png"
            alt="ExamForge"
            className="gate-logo"
            style={{ margin: '0 auto' }}
          />
          <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>Loading ExamForge…</p>
        </div>
      </main>
    );
  }

  if (authError) {
    return (
      <main className="gate-shell">
        <div className="gate-card" style={{ textAlign: 'center' }}>
          <img
            src="/icon-192.png"
            alt="ExamForge"
            className="gate-logo"
            style={{ margin: '0 auto' }}
          />
          <p style={{ color: 'var(--danger)', fontSize: 14 }}>{authError}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      </main>
    );
  }

  if (authStatus && (!authStatus.configured || !authStatus.unlocked)) {
    return <PasscodeGate configured={authStatus.configured} onUnlock={handleUnlock} />;
  }

  const quotaPct = quota ? Math.min(100, (quota.used / Math.max(1, quota.limit)) * 100) : 0;
  const quotaState =
    quota && quota.aiConfigured
      ? quota.remaining === 0
        ? 'empty'
        : quota.remaining <= 3
          ? 'warn'
          : 'ok'
      : 'ok';

  return (
    <div className="app-shell">
      <header className="mobile-header">
        <button
          type="button"
          className="brand-row"
          onClick={() => (track === 'ntpc' ? setNtpcView('hub') : setIeltsView('prompts'))}
          aria-label="ExamForge home"
        >
          <img src="/icon-192.png" alt="" className="brand-mark" />
          <div className="brand-text">
            <span className="brand-name">ExamForge</span>
          </div>
        </button>

        <div className="track-switcher-compact" role="tablist" aria-label="Exam track">
          <button
            type="button"
            role="tab"
            aria-selected={track === 'ntpc'}
            className={`track-btn ${track === 'ntpc' ? 'active' : ''}`}
            onClick={() => setTrack('ntpc')}
          >
            NTPC
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={track === 'ielts'}
            className={`track-btn ${track === 'ielts' ? 'active' : ''}`}
            onClick={() => setTrack('ielts')}
          >
            IELTS
          </button>
        </div>

        <div className="mobile-actions">
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => void handleLock()}
            aria-label="Lock app"
          >
            <LockIcon size={16} />
          </button>
        </div>
      </header>

      <aside className="side-rail" aria-label="Primary navigation">
        <div>
          <button
            type="button"
            className="rail-brand"
            onClick={() => (track === 'ntpc' ? setNtpcView('hub') : setIeltsView('prompts'))}
          >
            <img src="/icon-192.png" alt="" className="brand-mark" />
            <div className="rail-brand-text">
              <span className="brand-name">ExamForge</span>
              <span className="brand-sub">
                {track === 'ntpc' ? 'NTPC CBT 1' : 'IELTS Writing'}
              </span>
            </div>
          </button>

          <div className="track-switcher" role="tablist" aria-label="Exam track">
            <button
              id="switch-track-ntpc"
              type="button"
              role="tab"
              aria-selected={track === 'ntpc'}
              className={`track-btn ${track === 'ntpc' ? 'active' : ''}`}
              onClick={() => setTrack('ntpc')}
            >
              NTPC
            </button>
            <button
              id="switch-track-ielts"
              type="button"
              role="tab"
              aria-selected={track === 'ielts'}
              className={`track-btn ${track === 'ielts' ? 'active' : ''}`}
              onClick={() => setTrack('ielts')}
            >
              IELTS
            </button>
          </div>

          {track === 'ntpc' ? (
            <nav className="rail-nav">
              <button
                id="nav-ntpc-hub"
                type="button"
                className={`rail-btn ${ntpcView === 'hub' || ntpcView === 'runner' || ntpcView === 'result' ? 'active' : ''}`}
                onClick={() => setNtpcView('hub')}
              >
                <BookIcon size={18} />
                <span>Mocks</span>
              </button>
              <button
                id="nav-ntpc-mistakes"
                type="button"
                className={`rail-btn ${ntpcView === 'mistakes' ? 'active' : ''}`}
                onClick={() => setNtpcView('mistakes')}
              >
                <TargetIcon size={18} />
                <span>Mistakes</span>
              </button>
              <button
                id="nav-ntpc-analytics"
                type="button"
                className={`rail-btn ${ntpcView === 'analytics' ? 'active' : ''}`}
                onClick={() => setNtpcView('analytics')}
              >
                <ChartIcon size={18} />
                <span>Analytics</span>
              </button>
            </nav>
          ) : (
            <nav className="rail-nav">
              <button
                id="nav-prompts"
                type="button"
                className={`rail-btn ${ieltsView === 'prompts' ? 'active' : ''}`}
                onClick={() => setIeltsView('prompts')}
              >
                <BookIcon size={18} />
                <span>Prompts</span>
              </button>
              <button
                id="nav-editor"
                type="button"
                className={`rail-btn ${ieltsView === 'editor' ? 'active' : ''}`}
                onClick={() => setIeltsView('editor')}
              >
                <PenIcon size={18} />
                <span>Write</span>
              </button>
              <button
                id="nav-history"
                type="button"
                className={`rail-btn ${ieltsView === 'history' || ieltsView === 'result' ? 'active' : ''}`}
                onClick={() => setIeltsView('history')}
              >
                <HistoryIcon size={18} />
                <span>History</span>
              </button>
            </nav>
          )}
        </div>

        <div className="rail-bottom">
          {quota && track === 'ielts' && (
            <div className="rail-quota">
              <div className="rail-quota-top">
                <span>Daily reviews</span>
                <span style={{ fontFamily: 'var(--font-mono)' }}>
                  {quota.aiConfigured ? `${quota.remaining}/${quota.limit}` : 'Sample'}
                </span>
              </div>
              <div className="rail-quota-bar" aria-hidden="true">
                <div
                  className={`rail-quota-fill ${quotaState}`}
                  style={{ width: quota.aiConfigured ? `${quotaPct}%` : '0%' }}
                />
              </div>
              <span className="rail-quota-sub">
                {quota.aiConfigured
                  ? `Resets midnight IST · max ${quota.limit}/day`
                  : 'Sample feedback mode until API key is added.'}
              </span>
            </div>
          )}

          <div className="rail-footer-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
              <span className="rail-footer-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void handleLock()}
              aria-label="Lock app"
            >
              <LockIcon size={15} />
              <span className="rail-footer-label">Lock</span>
            </button>
          </div>
        </div>
      </aside>

      <main
        className={`app-main ${
          (track === 'ielts' && ieltsView === 'editor') ||
          (track === 'ntpc' && ntpcView === 'runner')
            ? 'editor-main'
            : ''
        }`}
      >
        {track === 'ntpc' && (
          <>
            {ntpcView === 'hub' && (
              <MockHub
                packs={allPacks}
                downloadedIds={downloadedIds}
                activeAttempt={inProgressAttempt}
                completedCount={submittedAttempts.length}
                mistakeCount={activeMistakeCount}
                xp={xp}
                streakDays={streakDays}
                onDownloadPack={saveTestPackLocally}
                onStartPack={startPackSession}
                onResumeAttempt={handleResumeAttempt}
                onDiscardAttempt={deleteAttemptLocally}
                onImportPack={handleImportPack}
                onDeleteCustomPack={handleDeleteCustomPack}
                onOpenMistakes={() => setNtpcView('mistakes')}
              />
            )}

            {ntpcView === 'runner' && activeAttempt && (
              <CbtRunner
                initialAttempt={activeAttempt}
                submitting={submittingMock}
                onSaveProgress={saveAttemptLocally}
                onSubmitAttempt={handleSubmitCbtAttempt}
                onExit={() => setNtpcView('hub')}
              />
            )}

            {ntpcView === 'result' && resultAttempt && (
              <CbtResult
                attempt={resultAttempt}
                bookmarkedIds={bookmarkedIds}
                mistakeIds={mistakeIds}
                onToggleBookmark={async (q) => {
                  await toggleBookmarkLocally(q);
                }}
                onBackToHub={() => setNtpcView('hub')}
                onRetryPack={() => {
                  const found = allPacks.find((p) => p.id === resultAttempt.packId);
                  if (found) startPackSession(found);
                  else setNtpcView('hub');
                }}
                onOpenMistakes={() => setNtpcView('mistakes')}
              />
            )}

            {ntpcView === 'mistakes' && (
              <MistakeBook
                mistakes={mistakes}
                onStartRetryDrill={handleStartMistakeDrill}
                onToggleResolved={setMistakeResolved}
                onToggleBookmark={async (q) => {
                  await toggleBookmarkLocally(q);
                }}
                onRemove={removeMistakeLocally}
              />
            )}

            {ntpcView === 'analytics' && (
              <AnalyticsView
                attempts={submittedAttempts}
                xp={xp}
                streakDays={streakDays}
                onGoToMocks={() => setNtpcView('hub')}
              />
            )}
          </>
        )}

        {track === 'ielts' && (
          <>
            {ieltsView === 'prompts' && (
              <PromptList
                drafts={drafts}
                reviews={reviews}
                onStartPrompt={handleStartPrompt}
              />
            )}

            {ieltsView === 'editor' && (
              <EssayEditor
                prompt={activePrompt}
                quota={quota}
                submitting={submittingEssay}
                submitError={submitError}
                onBack={() => setIeltsView('prompts')}
                onSubmit={handleSubmitEssay}
                onClearError={clearSubmitError}
              />
            )}

            {ieltsView === 'result' && activeReview && (
              <ReviewResult
                review={activeReview}
                notice={resultNotice}
                onBackToHistory={() => setIeltsView('history')}
                onRetryPrompt={handleRetryPrompt}
              />
            )}

            {ieltsView === 'history' && (
              <HistoryView
                reviews={reviews}
                onOpenReview={(review) => {
                  setActiveReview(review);
                  setResultNotice(undefined);
                  setIeltsView('result');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onDeleteReview={handleDeleteReview}
                onGoToPrompts={() => setIeltsView('prompts')}
                onImported={syncServerData}
              />
            )}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Bottom navigation">
        {track === 'ntpc' ? (
          <>
            <button
              type="button"
              className={`bottom-nav-btn ${ntpcView === 'hub' || ntpcView === 'runner' || ntpcView === 'result' ? 'active' : ''}`}
              onClick={() => setNtpcView('hub')}
            >
              <BookIcon size={20} />
              <span>Mocks</span>
            </button>
            <button
              type="button"
              className={`bottom-nav-btn ${ntpcView === 'mistakes' ? 'active' : ''}`}
              onClick={() => setNtpcView('mistakes')}
            >
              <TargetIcon size={20} />
              <span>Mistakes</span>
            </button>
            <button
              type="button"
              className={`bottom-nav-btn ${ntpcView === 'analytics' ? 'active' : ''}`}
              onClick={() => setNtpcView('analytics')}
            >
              <ChartIcon size={20} />
              <span>Analytics</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={`bottom-nav-btn ${ieltsView === 'prompts' ? 'active' : ''}`}
              onClick={() => setIeltsView('prompts')}
            >
              <BookIcon size={20} />
              <span>Prompts</span>
            </button>
            <button
              type="button"
              className={`bottom-nav-btn ${ieltsView === 'editor' ? 'active' : ''}`}
              onClick={() => setIeltsView('editor')}
            >
              <PenIcon size={20} />
              <span>Write</span>
            </button>
            <button
              type="button"
              className={`bottom-nav-btn ${ieltsView === 'history' || ieltsView === 'result' ? 'active' : ''}`}
              onClick={() => setIeltsView('history')}
            >
              <HistoryIcon size={20} />
              <span>History</span>
            </button>
          </>
        )}
      </nav>
    </div>
  );
}

export default App;
