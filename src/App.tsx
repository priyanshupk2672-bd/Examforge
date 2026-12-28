import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { TASK2_PROMPTS, getPromptById } from './data/prompts';
import {
  deleteDraft,
  deleteReviewLocally,
  localDb,
  mergeReviewsLocally,
  saveReviewLocally,
} from './db/localDb';
import {
  ApiError,
  deleteServerReview,
  fetchAuthStatus,
  fetchQuota,
  fetchServerReviews,
  lockSession,
  submitEssayForReview,
  unlockWithPasscode,
} from './services/api';
import type {
  AppView,
  AuthStatus,
  QuotaStatus,
  WritingPrompt,
  WritingReviewRecord,
} from './types';
import { EssayEditor } from './components/EssayEditor';
import { HistoryView } from './components/HistoryView';
import {
  BookIcon,
  HistoryIcon,
  LockIcon,
  MoonIcon,
  PenIcon,
  SunIcon,
} from './components/Icons';
import { PasscodeGate } from './components/PasscodeGate';
import { PromptList } from './components/PromptList';
import { ReviewResult } from './components/ReviewResult';

const THEME_STORAGE_KEY = 'examforge_theme';

export function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authError, setAuthError] = useState('');
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [view, setView] = useState<AppView>('prompts');
  const [activePrompt, setActivePrompt] = useState<WritingPrompt>(TASK2_PROMPTS[0]);
  const [activeReview, setActiveReview] = useState<WritingReviewRecord | null>(null);
  const [resultNotice, setResultNotice] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  const drafts = useLiveQuery(() => localDb.drafts.toArray(), [], []) ?? [];
  const reviews =
    useLiveQuery(() => localDb.reviews.orderBy('createdAt').reverse().toArray(), [], []) ?? [];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const syncServerData = useCallback(async () => {
    try {
      const [q, r] = await Promise.all([fetchQuota(), fetchServerReviews()]);
      setQuota(q);
      if (r.reviews.length > 0) {
        await mergeReviewsLocally(r.reviews);
      }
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

  function handleStartPrompt(prompt: WritingPrompt) {
    setActivePrompt(prompt);
    setSubmitError('');
    setView('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleRetryPrompt(promptId: string) {
    const found = getPromptById(promptId);
    if (found) {
      handleStartPrompt(found);
    } else {
      setView('prompts');
    }
  }

  async function handleSubmitEssay(essay: string, timeSpentSec: number) {
    setSubmitting(true);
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
      setView('result');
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
      setSubmitting(false);
    }
  }

  async function handleDeleteReview(id: string) {
    await deleteReviewLocally(id);
    await deleteServerReview(id).catch(() => {});
    if (activeReview?.id === id) {
      setActiveReview(null);
      setView('history');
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
          onClick={() => setView('prompts')}
          aria-label="ExamForge home"
        >
          <img src="/icon-192.png" alt="" className="brand-mark" />
          <div className="brand-text">
            <span className="brand-name">ExamForge</span>
            <span className="brand-sub">IELTS Task 2</span>
          </div>
        </button>

        <div className="mobile-actions">
          {quota && (
            <span className="quota-pill" title="Daily AI reviews left">
              <span className={`quota-pill-dot ${quotaState}`} />
              {quota.aiConfigured ? `${quota.remaining}/${quota.limit}` : 'Sample'}
            </span>
          )}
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
            title="Lock app"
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
            onClick={() => setView('prompts')}
          >
            <img src="/icon-192.png" alt="" className="brand-mark" />
            <div className="rail-brand-text">
              <span className="brand-name">ExamForge</span>
              <span className="brand-sub">IELTS Writing Task 2</span>
            </div>
          </button>

          <nav className="rail-nav">
            <button
              id="nav-prompts"
              type="button"
              className={`rail-btn ${view === 'prompts' ? 'active' : ''}`}
              onClick={() => setView('prompts')}
            >
              <BookIcon size={18} />
              <span>Prompts</span>
            </button>
            <button
              id="nav-editor"
              type="button"
              className={`rail-btn ${view === 'editor' ? 'active' : ''}`}
              onClick={() => setView('editor')}
            >
              <PenIcon size={18} />
              <span>Write</span>
            </button>
            <button
              id="nav-history"
              type="button"
              className={`rail-btn ${view === 'history' || view === 'result' ? 'active' : ''}`}
              onClick={() => setView('history')}
            >
              <HistoryIcon size={18} />
              <span>History</span>
            </button>
          </nav>
        </div>

        <div className="rail-bottom">
          {quota && (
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

      <main className={`app-main ${view === 'editor' ? 'editor-main' : ''}`}>
        {view === 'prompts' && (
          <PromptList
            drafts={drafts}
            reviews={reviews}
            onStartPrompt={handleStartPrompt}
          />
        )}

        {view === 'editor' && (
          <EssayEditor
            prompt={activePrompt}
            quota={quota}
            submitting={submitting}
            submitError={submitError}
            onBack={() => setView('prompts')}
            onSubmit={handleSubmitEssay}
            onClearError={clearSubmitError}
          />
        )}

        {view === 'result' && activeReview && (
          <ReviewResult
            review={activeReview}
            notice={resultNotice}
            onBackToHistory={() => setView('history')}
            onRetryPrompt={handleRetryPrompt}
          />
        )}

        {view === 'history' && (
          <HistoryView
            reviews={reviews}
            onOpenReview={(review) => {
              setActiveReview(review);
              setResultNotice(undefined);
              setView('result');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDeleteReview={handleDeleteReview}
            onGoToPrompts={() => setView('prompts')}
            onImported={syncServerData}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Bottom navigation">
        <button
          type="button"
          className={`bottom-nav-btn ${view === 'prompts' ? 'active' : ''}`}
          onClick={() => setView('prompts')}
        >
          <BookIcon size={20} />
          <span>Prompts</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${view === 'editor' ? 'active' : ''}`}
          onClick={() => setView('editor')}
        >
          <PenIcon size={20} />
          <span>Write</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${view === 'history' || view === 'result' ? 'active' : ''}`}
          onClick={() => setView('history')}
        >
          <HistoryIcon size={20} />
          <span>History</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
