import { useEffect, useRef, useState } from 'react';
import { buildCopyForReviewText } from '../data/rubric';
import { getDraft, saveDraft } from '../db/localDb';
import type { EssayDraft, QuotaStatus, WritingPrompt } from '../types';
import {
  EXAM_DURATION_SEC,
  MIN_WORD_COUNT,
  copyToClipboard,
  countWords,
  formatTimer,
} from '../utils/format';
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CopyIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
  SparkIcon,
} from './Icons';

interface EssayEditorProps {
  prompt: WritingPrompt;
  quota: QuotaStatus | null;
  submitting: boolean;
  submitError: string;
  onBack: () => void;
  onSubmit: (essay: string, timeSpentSec: number) => Promise<void>;
  onClearError: () => void;
}

export function EssayEditor({
  prompt,
  quota,
  submitting,
  submitError,
  onBack,
  onSubmit,
  onClearError,
}: EssayEditorProps) {
  const [text, setText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [promptOpen, setPromptOpen] = useState(true);
  const [saveState, setSaveState] = useState<'loaded' | 'saving' | 'saved'>('loaded');
  const [confirmUnder250, setConfirmUnder250] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState('');
  const [draftReady, setDraftReady] = useState(false);

  const stateRef = useRef({
    text: '',
    elapsedSec: 0,
    timerRunning: false,
    lastTickAt: null as number | null,
  });

  // Load saved draft immediately from IndexedDB so nothing is lost across reloads.
  useEffect(() => {
    let active = true;
    setDraftReady(false);
    setConfirmUnder250(false);
    setConfirmReset(false);
    setLocalError('');
    onClearError();

    getDraft(prompt.id).then((existing) => {
      if (!active) return;
      if (existing) {
        let restoredElapsed = existing.elapsedSec || 0;
        if (existing.timerRunning && existing.lastTickAt) {
          const deltaSec = Math.max(0, Math.floor((Date.now() - existing.lastTickAt) / 1000));
          restoredElapsed = Math.min(EXAM_DURATION_SEC + 3600, restoredElapsed + deltaSec);
        }
        setText(existing.text || '');
        setElapsedSec(restoredElapsed);
        setTimerRunning(Boolean(existing.timerRunning));
        setPromptOpen((existing.text || '').trim().length === 0);
        stateRef.current = {
          text: existing.text || '',
          elapsedSec: restoredElapsed,
          timerRunning: Boolean(existing.timerRunning),
          lastTickAt: existing.timerRunning ? Date.now() : null,
        };
        setSaveState('saved');
      } else {
        setText('');
        setElapsedSec(0);
        setTimerRunning(false);
        setPromptOpen(true);
        stateRef.current = {
          text: '',
          elapsedSec: 0,
          timerRunning: false,
          lastTickAt: null,
        };
        setSaveState('loaded');
      }
      setDraftReady(true);
    });

    return () => {
      active = false;
    };
  }, [prompt.id, onClearError]);

  const persistNow = (override?: Partial<EssayDraft>) => {
    const snap = {
      promptId: prompt.id,
      text: override?.text ?? stateRef.current.text,
      elapsedSec: override?.elapsedSec ?? stateRef.current.elapsedSec,
      timerRunning: override?.timerRunning ?? stateRef.current.timerRunning,
      lastTickAt:
        override?.lastTickAt !== undefined ? override.lastTickAt : stateRef.current.lastTickAt,
      updatedAt: Date.now(),
    };
    setSaveState('saving');
    saveDraft(snap)
      .then(() => setSaveState('saved'))
      .catch(() => setSaveState('loaded'));
  };

  // Persist timer & draft immediately on hide/unload for crash safety.
  useEffect(() => {
    if (!draftReady) return;
    const flush = () => {
      if (stateRef.current.text.length > 0 || stateRef.current.elapsedSec > 0) {
        persistNow();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [draftReady, prompt.id]);

  // Countdown tick based on wall-clock delta so backgrounded tabs stay accurate.
  useEffect(() => {
    if (!timerRunning || !draftReady) return;
    if (!stateRef.current.lastTickAt) {
      stateRef.current.lastTickAt = Date.now();
    }

    let ticks = 0;
    const id = window.setInterval(() => {
      const now = Date.now();
      const prevTick = stateRef.current.lastTickAt ?? now;
      const deltaSec = Math.floor((now - prevTick) / 1000);
      if (deltaSec > 0) {
        const nextElapsed = stateRef.current.elapsedSec + deltaSec;
        stateRef.current.elapsedSec = nextElapsed;
        stateRef.current.lastTickAt = now;
        setElapsedSec(nextElapsed);
        ticks += 1;
        if (ticks % 5 === 0) {
          persistNow({ elapsedSec: nextElapsed, lastTickAt: now });
        }
      }
    }, 500);

    return () => window.clearInterval(id);
  }, [timerRunning, draftReady, prompt.id]);

  function handleTextChange(value: string) {
    setText(value);
    setLocalError('');
    setConfirmUnder250(false);
    onClearError();

    // Auto-start timer on first typed word if clock hasn't begun yet.
    const shouldAutoStart =
      !stateRef.current.timerRunning && stateRef.current.elapsedSec === 0 && value.trim().length > 0;
    const nextRunning = shouldAutoStart ? true : stateRef.current.timerRunning;
    const nextTick = shouldAutoStart ? Date.now() : stateRef.current.lastTickAt;

    stateRef.current = {
      ...stateRef.current,
      text: value,
      timerRunning: nextRunning,
      lastTickAt: nextTick,
    };

    if (shouldAutoStart) setTimerRunning(true);
    persistNow({ text: value, timerRunning: nextRunning, lastTickAt: nextTick });
  }

  function handleToggleTimer() {
    const nextRunning = !timerRunning;
    const nextTick = nextRunning ? Date.now() : null;
    setTimerRunning(nextRunning);
    stateRef.current.timerRunning = nextRunning;
    stateRef.current.lastTickAt = nextTick;
    persistNow({ timerRunning: nextRunning, lastTickAt: nextTick });
  }

  function handleResetTimer() {
    setTimerRunning(false);
    setElapsedSec(0);
    setConfirmReset(false);
    stateRef.current.timerRunning = false;
    stateRef.current.elapsedSec = 0;
    stateRef.current.lastTickAt = null;
    persistNow({ elapsedSec: 0, timerRunning: false, lastTickAt: null });
  }

  async function handleCopy() {
    const payload = buildCopyForReviewText({
      promptText: prompt.prompt,
      promptType: prompt.type,
      essay: text,
      wordCount: countWords(text),
    });
    const ok = await copyToClipboard(payload);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  }

  async function performSubmit() {
    setConfirmUnder250(false);
    setLocalError('');
    onClearError();
    await onSubmit(text, stateRef.current.elapsedSec);
  }

  function handleSubmitClick() {
    const words = countWords(text);
    if (words < 10) {
      setLocalError('Write at least 10 words before submitting for review.');
      return;
    }
    if (words < MIN_WORD_COUNT && !confirmUnder250) {
      setConfirmUnder250(true);
      return;
    }
    void performSubmit();
  }

  const words = countWords(text);
  const remainingSec = EXAM_DURATION_SEC - elapsedSec;
  const isExpired = remainingSec <= 0;
  const isLowTime = remainingSec > 0 && remainingSec <= 5 * 60;
  const progressPct = Math.min(100, (words / MIN_WORD_COUNT) * 100);
  const under250 = words < MIN_WORD_COUNT;
  const noAiKey = quota && !quota.aiConfigured;
  const quotaExhausted = Boolean(quota?.aiConfigured && quota.remaining <= 0);

  return (
    <section aria-labelledby="editor-prompt-title">
      <div className="editor-topbar">
        <div className="editor-topbar-left">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onBack}
            aria-label="Back to prompts"
          >
            <ArrowLeftIcon size={16} />
            Prompts
          </button>
          <div className="editor-heading-group">
            <div className="eyebrow">
              Task 2 · Prompt {String(prompt.number).padStart(2, '0')} · {prompt.type}
            </div>
            <h1 id="editor-prompt-title" className="editor-heading">
              {prompt.title}
            </h1>
          </div>
        </div>

        <div className="editor-timer-bar">
          <div
            className={`timer-display ${isExpired ? 'expired' : isLowTime ? 'warn' : ''}`}
            aria-live="off"
            aria-label="Remaining exam time"
          >
            <ClockIcon size={16} />
            <span>{isExpired ? '00:00' : formatTimer(remainingSec)}</span>
          </div>

          <button
            id="timer-toggle-btn"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleToggleTimer}
          >
            {timerRunning ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
            {timerRunning ? 'Pause' : elapsedSec > 0 ? 'Resume' : 'Start'}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={() => setConfirmReset(true)}
              aria-label="Reset timer"
              title="Reset 40-minute timer"
            >
              <ResetIcon size={15} />
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={handleResetTimer}
              >
                Reset
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {isExpired && (
        <div className="banner banner-danger" style={{ marginBottom: 14 }} role="status">
          <AlertIcon size={18} />
          <div className="banner-body">
            <div className="banner-title">40 minutes are up</div>
            <p>
              You can keep refining your draft or submit now for an estimated band review. Nothing
              has been lost.
            </p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="banner banner-danger" style={{ marginBottom: 14 }} role="alert">
          <AlertIcon size={18} />
          <div className="banner-body">
            <div className="banner-title">Could not complete review</div>
            <p>{submitError}</p>
            <div className="confirm-actions" style={{ marginTop: 6 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                {copied ? 'Copied for review' : 'Copy for review'}
              </button>
            </div>
          </div>
        </div>
      )}

      {localError && (
        <div className="banner banner-warn" style={{ marginBottom: 14 }} role="alert">
          <AlertIcon size={18} />
          <div className="banner-body">{localError}</div>
        </div>
      )}

      {confirmUnder250 && (
        <div className="banner banner-warn confirm-strip" role="alertdialog" aria-label="Word count confirmation">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <AlertIcon size={18} />
            <div className="banner-body">
              <div className="banner-title">Under 250 words ({words} / 250)</div>
              <p>
                Task 2 responses under 250 words normally lose Task Response marks. You can keep
                writing or submit now anyway.
              </p>
            </div>
          </div>
          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirmUnder250(false)}
            >
              Keep writing
            </button>
            <button
              id="confirm-submit-under-250"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void performSubmit()}
              disabled={submitting}
            >
              Submit {words} words anyway
            </button>
          </div>
        </div>
      )}

      <div className="editor-grid">
        <aside className="prompt-drawer">
          <button
            type="button"
            className="prompt-drawer-toggle"
            onClick={() => setPromptOpen((prev) => !prev)}
            aria-expanded={promptOpen}
          >
            <span>Question & Word Count</span>
            <ChevronDownIcon
              size={16}
              className={`prompt-drawer-chevron ${promptOpen ? 'open' : ''}`}
            />
          </button>

          {promptOpen && (
            <div className="prompt-drawer-content">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="tag tag-accent">{prompt.type}</span>
                <span className="tag">{prompt.topic}</span>
              </div>
              <p className="prompt-statement">{prompt.prompt}</p>
              <div className="prompt-tip">
                <strong>Approach:</strong> {prompt.focusTip}
              </div>
            </div>
          )}

          <div className="word-meter">
            <div className="word-meter-row">
              <div>
                <span id="live-word-count" className="word-count-big">
                  {words}
                </span>{' '}
                <span className="word-count-target">/ {MIN_WORD_COUNT} words min</span>
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)' }}>
                {Math.round(progressPct)}%
              </span>
            </div>
            <div className="meter-track" aria-hidden="true">
              <div
                className={`meter-fill ${!under250 ? 'complete' : ''}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {under250 ? (
              <div className="word-warning" role="status">
                <AlertIcon size={14} />
                <span>
                  Under 250 words — add {MIN_WORD_COUNT - words} more word
                  {MIN_WORD_COUNT - words === 1 ? '' : 's'} to avoid a length penalty.
                </span>
              </div>
            ) : (
              <div className="word-ok" role="status">
                <CheckIcon size={14} />
                <span>Meets the 250-word Task 2 minimum.</span>
              </div>
            )}
          </div>

          <div className="drawer-actions">
            <button
              id="editor-copy-review-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopy}
            >
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              {copied ? 'Copied question, essay & rubric' : 'Copy for review'}
            </button>
            {noAiKey && (
              <p style={{ fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                No AI key configured on the server yet — submitting will show clearly marked sample
                feedback.
              </p>
            )}
            {quotaExhausted && (
              <p style={{ fontSize: 12, color: 'var(--danger)', lineHeight: 1.4 }}>
                Daily AI review limit (10/10) reached. Use Copy for review until midnight IST.
              </p>
            )}
          </div>
        </aside>

        <div className="writing-panel">
          <div className="writing-meta-bar">
            <span>Spellcheck & autocorrect disabled for exam realism</span>
            <span
              className={`autosave-indicator ${saveState === 'saving' ? 'saving' : ''}`}
              aria-live="polite"
            >
              {saveState === 'saving' ? (
                'Saving draft…'
              ) : saveState === 'saved' ? (
                <>
                  <CheckIcon size={13} />
                  Autosaved on device
                </>
              ) : (
                'Ready to autosave'
              )}
            </span>
          </div>

          <label htmlFor="essay-textarea" className="sr-only">
            Your IELTS Writing Task 2 essay
          </label>
          <textarea
            id="essay-textarea"
            className="essay-textarea"
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder="Begin your essay here. Leave a blank line between paragraphs so your weakest paragraph can be identified accurately…"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
          />

          <div className="editor-bottom-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  fontWeight: 600,
                  color: under250 ? 'var(--warn)' : 'var(--success)',
                }}
              >
                {words} words
              </span>
              {quota && (
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  {quota.aiConfigured
                    ? `${quota.remaining}/${quota.limit} AI reviews left today`
                    : 'Sample preview mode'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCopy}
              >
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                id="submit-essay-btn"
                type="button"
                className="btn btn-primary"
                onClick={handleSubmitClick}
                disabled={submitting || quotaExhausted}
              >
                <SparkIcon size={15} />
                {submitting
                  ? noAiKey
                    ? 'Preparing sample…'
                    : 'Reviewing essay…'
                  : noAiKey
                    ? 'Submit (Sample)'
                    : 'Submit for Review'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
