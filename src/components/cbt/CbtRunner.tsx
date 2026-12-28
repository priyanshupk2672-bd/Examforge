import { useEffect, useMemo, useRef, useState } from 'react';
import { getPaletteState, isResponseEmpty } from '../../utils/cbtEngine';
import { formatTimer } from '../../utils/format';
import type {
  CbtAttemptRecord,
  CbtResponseValue,
  CbtSection,
  ContentLang,
  PaletteState,
} from '../../types';
import {
  AlertIcon,
  ArrowLeftIcon,
  ClockIcon,
  GridIcon,
  LanguagesIcon,
  XIcon,
} from '../Icons';

interface CbtRunnerProps {
  initialAttempt: CbtAttemptRecord;
  submitting: boolean;
  onSaveProgress: (attempt: CbtAttemptRecord) => Promise<void>;
  onSubmitAttempt: (attempt: CbtAttemptRecord) => Promise<void>;
  onExit: () => void;
}

const PALETTE_LABELS: Record<PaletteState, string> = {
  not_visited: 'Not visited',
  not_answered: 'Not answered',
  answered: 'Answered',
  marked: 'Marked',
  answered_marked: 'Ans & marked',
};

export function CbtRunner({
  initialAttempt,
  submitting,
  onSaveProgress,
  onSubmitAttempt,
  onExit,
}: CbtRunnerProps) {
  const [attempt, setAttempt] = useState<CbtAttemptRecord>(initialAttempt);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const attemptRef = useRef<CbtAttemptRecord>(initialAttempt);
  const questionStartPerfRef = useRef<number>(performance.now());
  const autoSubmittedRef = useRef(false);

  // Restore elapsed time across reload/crash
  useEffect(() => {
    let restoredElapsed = initialAttempt.elapsedSec || 0;
    if (initialAttempt.timerRunning && initialAttempt.lastTickAt) {
      const deltaSec = Math.max(0, Math.floor((Date.now() - initialAttempt.lastTickAt) / 1000));
      restoredElapsed = Math.min(initialAttempt.durationSec, restoredElapsed + deltaSec);
    }
    const firstQ = initialAttempt.questions[initialAttempt.currentIndex || 0];
    const visited = new Set(initialAttempt.visitedIds || []);
    if (firstQ) visited.add(firstQ.id);

    const hydrated: CbtAttemptRecord = {
      ...initialAttempt,
      elapsedSec: restoredElapsed,
      timerRunning: true,
      lastTickAt: Date.now(),
      visitedIds: [...visited],
    };
    attemptRef.current = hydrated;
    setAttempt(hydrated);
    questionStartPerfRef.current = performance.now();
    void onSaveProgress(hydrated);
  }, [initialAttempt.id]);

  // Helper to commit accumulated time on current question using monotonic performance.now()
  const flushCurrentQuestionTime = (base: CbtAttemptRecord): CbtAttemptRecord => {
    const nowPerf = performance.now();
    const deltaMs = Math.max(0, Math.round(nowPerf - questionStartPerfRef.current));
    questionStartPerfRef.current = nowPerf;
    const currentQ = base.questions[base.currentIndex];
    if (!currentQ || deltaMs === 0) return base;
    return {
      ...base,
      timeMsByQuestion: {
        ...base.timeMsByQuestion,
        [currentQ.id]: (base.timeMsByQuestion[currentQ.id] || 0) + Math.min(deltaMs, 600_000),
      },
    };
  };

  const commitAttempt = (next: CbtAttemptRecord) => {
    attemptRef.current = next;
    setAttempt(next);
    void onSaveProgress(next);
  };

  // Wall-clock timer tick + crash-safe checkpoint every 5 seconds
  useEffect(() => {
    let ticks = 0;
    const id = window.setInterval(() => {
      const cur = attemptRef.current;
      if (!cur.timerRunning || cur.status !== 'in_progress') return;
      const now = Date.now();
      const prev = cur.lastTickAt ?? now;
      const deltaSec = Math.floor((now - prev) / 1000);
      if (deltaSec <= 0) return;

      const nextElapsed = Math.min(cur.durationSec, cur.elapsedSec + deltaSec);
      const updated: CbtAttemptRecord = {
        ...cur,
        elapsedSec: nextElapsed,
        lastTickAt: now,
      };
      attemptRef.current = updated;
      setAttempt(updated);
      ticks += 1;
      if (ticks % 5 === 0) {
        void onSaveProgress(flushCurrentQuestionTime(updated));
      }

      if (nextElapsed >= cur.durationSec && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        const finalAttempt = flushCurrentQuestionTime({
          ...updated,
          timerRunning: false,
          lastTickAt: null,
        });
        void onSubmitAttempt(finalAttempt);
      }
    }, 500);

    const flushOnHide = () => {
      const finalSnap = flushCurrentQuestionTime({
        ...attemptRef.current,
        lastTickAt: Date.now(),
      });
      attemptRef.current = finalSnap;
      void onSaveProgress(finalSnap);
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushOnHide();
    };
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [onSaveProgress, onSubmitAttempt]);

  const sections = useMemo(() => {
    const order: CbtSection[] = [];
    for (const q of attempt.questions) {
      if (!order.includes(q.section)) order.push(q.section);
    }
    return order;
  }, [attempt.questions]);

  const visitedSet = useMemo(() => new Set(attempt.visitedIds), [attempt.visitedIds]);
  const markedSet = useMemo(() => new Set(attempt.markedIds), [attempt.markedIds]);

  const counts = useMemo(() => {
    const c: Record<PaletteState, number> = {
      not_visited: 0,
      not_answered: 0,
      answered: 0,
      marked: 0,
      answered_marked: 0,
    };
    for (const q of attempt.questions) {
      const s = getPaletteState({
        questionId: q.id,
        visitedIds: visitedSet,
        markedIds: markedSet,
        responses: attempt.responses,
      });
      c[s] += 1;
    }
    return c;
  }, [attempt.questions, visitedSet, markedSet, attempt.responses]);

  const currentQuestion = attempt.questions[attempt.currentIndex];
  const currentResponse = currentQuestion ? attempt.responses[currentQuestion.id] : null;
  const remainingSec = Math.max(0, attempt.durationSec - attempt.elapsedSec);
  const timerTone = remainingSec <= 60 ? 'expired' : remainingSec <= 300 ? 'warn' : '';
  const lang = attempt.lang;

  function goToIndex(nextIndex: number, extra?: Partial<CbtAttemptRecord>) {
    const clamped = Math.max(0, Math.min(attemptRef.current.questions.length - 1, nextIndex));
    const flushed = flushCurrentQuestionTime({ ...attemptRef.current, ...extra });
    const targetQ = flushed.questions[clamped];
    const visited = new Set(flushed.visitedIds);
    if (targetQ) visited.add(targetQ.id);
    commitAttempt({
      ...flushed,
      currentIndex: clamped,
      visitedIds: [...visited],
      lastTickAt: Date.now(),
    });
    setPaletteOpen(false);
  }

  function setAnswer(value: CbtResponseValue) {
    if (!currentQuestion) return;
    const flushed = flushCurrentQuestionTime(attemptRef.current);
    commitAttempt({
      ...flushed,
      responses: {
        ...flushed.responses,
        [currentQuestion.id]: value,
      },
    });
  }

  function handleClear() {
    if (!currentQuestion) return;
    const nextMarked = new Set(attemptRef.current.markedIds);
    nextMarked.delete(currentQuestion.id);
    const flushed = flushCurrentQuestionTime(attemptRef.current);
    commitAttempt({
      ...flushed,
      markedIds: [...nextMarked],
      responses: {
        ...flushed.responses,
        [currentQuestion.id]: null,
      },
    });
  }

  function handleMarkAndNext() {
    if (!currentQuestion) return;
    const nextMarked = new Set(attemptRef.current.markedIds);
    nextMarked.add(currentQuestion.id);
    const nextIdx =
      attemptRef.current.currentIndex < attemptRef.current.questions.length - 1
        ? attemptRef.current.currentIndex + 1
        : attemptRef.current.currentIndex;
    goToIndex(nextIdx, { markedIds: [...nextMarked] });
  }

  function handleSaveAndNext() {
    if (!currentQuestion) return;
    const nextMarked = new Set(attemptRef.current.markedIds);
    nextMarked.delete(currentQuestion.id);
    const nextIdx =
      attemptRef.current.currentIndex < attemptRef.current.questions.length - 1
        ? attemptRef.current.currentIndex + 1
        : attemptRef.current.currentIndex;
    goToIndex(nextIdx, { markedIds: [...nextMarked] });
  }

  function toggleLang(nextLang: ContentLang) {
    commitAttempt({ ...attemptRef.current, lang: nextLang });
  }

  function handlePauseAndExit() {
    const snap = flushCurrentQuestionTime({
      ...attemptRef.current,
      timerRunning: false,
      lastTickAt: null,
    });
    void onSaveProgress(snap).then(() => onExit());
  }

  function handleFinalSubmit() {
    const snap = flushCurrentQuestionTime({
      ...attemptRef.current,
      timerRunning: false,
      lastTickAt: null,
    });
    void onSubmitAttempt(snap);
  }

  if (!currentQuestion) return null;

  const textInLang = (b?: { en: string; hi?: string }) => {
    if (!b) return '';
    return lang === 'hi' && b.hi ? b.hi : b.en;
  };

  const renderPaletteContent = () => (
    <div className="cbt-palette-inner">
      <div className="cbt-palette-head">
        <div>
          <span className="eyebrow">Question Palette</span>
          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
            {counts.answered + counts.answered_marked} / {attempt.questions.length} answered
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm cbt-palette-close"
          onClick={() => setPaletteOpen(false)}
          aria-label="Close palette"
        >
          <XIcon size={17} />
        </button>
      </div>

      <div className="cbt-legend">
        {(['answered', 'not_answered', 'marked', 'answered_marked', 'not_visited'] as PaletteState[]).map(
          (st) => (
            <div key={st} className="cbt-legend-item">
              <span className={`cbt-dot cbt-state-${st}`}>{counts[st]}</span>
              <span>{PALETTE_LABELS[st]}</span>
            </div>
          )
        )}
      </div>

      <div className="cbt-palette-sections">
        {sections.map((sec) => {
          const secQuestions = attempt.questions
            .map((q, idx) => ({ q, idx }))
            .filter(({ q }) => q.section === sec);
          return (
            <div key={sec} className="cbt-palette-group">
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                {sec}
              </div>
              <div className="cbt-palette-grid">
                {secQuestions.map(({ q, idx }) => {
                  const st = getPaletteState({
                    questionId: q.id,
                    visitedIds: visitedSet,
                    markedIds: markedSet,
                    responses: attempt.responses,
                  });
                  const isCurrent = idx === attempt.currentIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      className={`cbt-num-btn cbt-state-${st} ${isCurrent ? 'current' : ''}`}
                      onClick={() => goToIndex(idx)}
                      aria-label={`Question ${idx + 1}, ${PALETTE_LABELS[st]}`}
                      aria-current={isCurrent ? 'step' : undefined}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="btn btn-primary"
        style={{ width: '100%', marginTop: 'auto' }}
        onClick={() => {
          setPaletteOpen(false);
          setConfirmSubmit(true);
        }}
        disabled={submitting}
      >
        Submit Test
      </button>
    </div>
  );

  return (
    <section className="cbt-runner" aria-label="CBT Mock Exam Runner">
      <div className="cbt-topbar">
        <div className="editor-topbar-left">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handlePauseAndExit}
          >
            <ArrowLeftIcon size={16} />
            Pause
          </button>
          <div className="editor-heading-group">
            <div className="eyebrow">RRB NTPC CBT 1</div>
            <h1 className="editor-heading">{attempt.packTitle}</h1>
          </div>
        </div>

        <div className="cbt-topbar-right">
          <div className="lang-toggle" role="group" aria-label="Question language">
            <LanguagesIcon size={14} className="lang-toggle-icon" />
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => toggleLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'hi' ? 'active' : ''}`}
              onClick={() => toggleLang('hi')}
            >
              हिं
            </button>
          </div>

          <div className={`timer-display ${timerTone}`} aria-label="Time remaining">
            <ClockIcon size={15} />
            <span>{formatTimer(remainingSec)}</span>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm cbt-palette-trigger"
            onClick={() => setPaletteOpen(true)}
          >
            <GridIcon size={15} />
            {counts.answered + counts.answered_marked}/{attempt.questions.length}
          </button>
        </div>
      </div>

      <div className="cbt-section-tabs" role="tablist" aria-label="Exam sections">
        {sections.map((sec) => {
          const secQs = attempt.questions.filter((q) => q.section === sec);
          const secAnswered = secQs.filter((q) => !isResponseEmpty(attempt.responses[q.id])).length;
          const active = currentQuestion.section === sec;
          const firstIdx = attempt.questions.findIndex((q) => q.section === sec);
          return (
            <button
              key={sec}
              type="button"
              role="tab"
              aria-selected={active}
              className={`chip ${active ? 'active' : ''}`}
              onClick={() => goToIndex(firstIdx)}
            >
              {sec} ({secAnswered}/{secQs.length})
            </button>
          );
        })}
      </div>

      {confirmSubmit && (
        <div className="banner banner-warn confirm-strip" role="alertdialog" aria-label="Submit mock confirmation">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <AlertIcon size={18} />
            <div className="banner-body">
              <div className="banner-title">Submit {attempt.packTitle}?</div>
              <p>
                Answered: <strong>{counts.answered + counts.answered_marked}</strong> · Marked only:{' '}
                <strong>{counts.marked}</strong> · Unanswered:{' '}
                <strong>{counts.not_answered + counts.not_visited}</strong>. Questions answered &
                marked for review are counted for scoring.
              </p>
            </div>
          </div>
          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirmSubmit(false)}
            >
              Return to test
            </button>
            <button
              id="cbt-confirm-submit-btn"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleFinalSubmit}
              disabled={submitting}
            >
              {submitting ? 'Scoring…' : 'Confirm Submit'}
            </button>
          </div>
        </div>
      )}

      <div className="cbt-grid">
        <article className="cbt-question-card">
          <div className="cbt-q-meta">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="prompt-num">
                Q.{attempt.currentIndex + 1} / {attempt.questions.length}
              </span>
              <span className="tag">{currentQuestion.topic}</span>
            </div>
            <span className="tag tag-success" style={{ fontFamily: 'var(--font-mono)' }}>
              +{currentQuestion.marks} / −{currentQuestion.negative === 1 / 3 ? '0.33' : currentQuestion.negative.toFixed(2)}
            </span>
          </div>

          <div className="cbt-q-stem">{textInLang(currentQuestion.stem)}</div>

          {currentQuestion.type === 'mcq_single' && currentQuestion.options && (
            <div className="cbt-options" role="radiogroup" aria-label="Answer options">
              {currentQuestion.options.map((opt) => {
                const selected = String(currentResponse || '') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`cbt-option ${selected ? 'selected' : ''}`}
                    onClick={() => setAnswer(opt.id)}
                  >
                    <span className="cbt-option-key">{opt.id.toUpperCase()}</span>
                    <span className="cbt-option-text">{textInLang(opt.text)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.type === 'mcq_multi' && currentQuestion.options && (
            <div className="cbt-options" role="group" aria-label="Multiple answer options">
              {currentQuestion.options.map((opt) => {
                const arr = Array.isArray(currentResponse) ? currentResponse : [];
                const selected = arr.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    className={`cbt-option ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      const next = selected ? arr.filter((x) => x !== opt.id) : [...arr, opt.id];
                      setAnswer(next);
                    }}
                  >
                    <span className="cbt-option-key">{opt.id.toUpperCase()}</span>
                    <span className="cbt-option-text">{textInLang(opt.text)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {(currentQuestion.type === 'numeric' || currentQuestion.type === 'fill_blank') && (
            <div style={{ maxWidth: 320 }}>
              <label htmlFor="cbt-text-answer" className="field-label" style={{ display: 'block', marginBottom: 6 }}>
                {currentQuestion.type === 'numeric' ? 'Enter numeric value' : 'Type your answer'}
              </label>
              <input
                id="cbt-text-answer"
                type={currentQuestion.type === 'numeric' ? 'text' : 'text'}
                inputMode={currentQuestion.type === 'numeric' ? 'decimal' : 'text'}
                className="text-input"
                value={typeof currentResponse === 'string' ? currentResponse : ''}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={currentQuestion.type === 'numeric' ? 'e.g., 23' : 'Your answer'}
                autoComplete="off"
              />
            </div>
          )}

          <div className="cbt-actions-bar">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => goToIndex(attempt.currentIndex - 1)}
                disabled={attempt.currentIndex === 0}
              >
                Prev
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClear}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleMarkAndNext}
              >
                Mark & Next
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {attempt.currentIndex < attempt.questions.length - 1 ? (
                <button
                  id="cbt-save-next-btn"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveAndNext}
                >
                  Save & Next
                </button>
              ) : (
                <button
                  id="cbt-submit-trigger-btn"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setConfirmSubmit(true)}
                  disabled={submitting}
                >
                  Submit Test
                </button>
              )}
            </div>
          </div>
        </article>

        <aside className="cbt-palette-dock" aria-label="Question palette">
          {renderPaletteContent()}
        </aside>
      </div>

      {paletteOpen && (
        <div
          className="cbt-drawer-backdrop"
          onClick={() => setPaletteOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Question palette"
        >
          <div className="cbt-drawer-sheet" onClick={(e) => e.stopPropagation()}>
            {renderPaletteContent()}
          </div>
        </div>
      )}
    </section>
  );
}
