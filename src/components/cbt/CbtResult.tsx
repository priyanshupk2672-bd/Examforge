import { useMemo, useState } from 'react';
import type { CbtAttemptRecord, CbtQuestion, ContentLang } from '../../types';
import { formatDuration } from '../../utils/format';
import {
  ArrowLeftIcon,
  BookmarkIcon,
  CheckIcon,
  LanguagesIcon,
  PlayIcon,
} from '../Icons';

interface CbtResultProps {
  attempt: CbtAttemptRecord;
  bookmarkedIds: Set<string>;
  mistakeIds: Set<string>;
  onToggleBookmark: (q: CbtQuestion) => Promise<void>;
  onBackToHub: () => void;
  onRetryPack: () => void;
  onOpenMistakes: () => void;
}

export function CbtResult({
  attempt,
  bookmarkedIds,
  mistakeIds,
  onToggleBookmark,
  onBackToHub,
  onRetryPack,
  onOpenMistakes,
}: CbtResultProps) {
  const [filter, setFilter] = useState<'all' | 'wrong' | 'skipped' | 'marked' | 'correct'>('all');
  const [lang, setLang] = useState<ContentLang>(attempt.lang || 'en');
  const report = attempt.report;
  const markedSet = useMemo(() => new Set(attempt.markedIds || []), [attempt.markedIds]);

  if (!report) return null;

  const pct = report.maxScore > 0 ? Math.max(0, Math.min(100, (report.score / report.maxScore) * 100)) : 0;
  const avgSec =
    report.attempted > 0 ? Math.round(attempt.elapsedSec / Math.max(1, report.attempted)) : 0;

  const filteredQuestions = useMemo(() => {
    return attempt.questions
      .map((q, idx) => ({
        q,
        idx,
        qr: report.questionResults.find((r) => r.questionId === q.id),
      }))
      .filter(({ q, qr }) => {
        if (filter === 'all') return true;
        if (filter === 'marked') return markedSet.has(q.id);
        return qr?.status === filter;
      });
  }, [attempt.questions, report.questionResults, filter, markedSet]);

  const textInLang = (b?: { en: string; hi?: string }) => {
    if (!b) return '';
    return lang === 'hi' && b.hi ? b.hi : b.en;
  };

  const formatAnswer = (q: CbtQuestion, val: unknown): string => {
    if (val === null || val === undefined || val === '') return 'Unanswered';
    if (Array.isArray(val)) return val.map((x) => String(x).toUpperCase()).join(', ');
    if (q.options) {
      const opt = q.options.find((o) => o.id === String(val).toLowerCase());
      if (opt) return `${opt.id.toUpperCase()} — ${textInLang(opt.text)}`;
    }
    return String(val);
  };

  return (
    <section className="result-stack" aria-labelledby="cbt-result-title">
      <div className="result-header">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBackToHub}>
          <ArrowLeftIcon size={16} />
          Mock tests
        </button>

        <div className="action-row">
          <div className="lang-toggle" role="group" aria-label="Review language">
            <LanguagesIcon size={14} className="lang-toggle-icon" />
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => setLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'hi' ? 'active' : ''}`}
              onClick={() => setLang('hi')}
            >
              हिं
            </button>
          </div>
          {report.wrong > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenMistakes}>
              Open Mistake Book
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onRetryPack}>
            <PlayIcon size={13} />
            Retry
          </button>
        </div>
      </div>

      <div className="result-hero">
        <div className="band-gauge" aria-label={`Score ${report.score} out of ${report.maxScore}`}>
          <svg viewBox="0 0 132 132">
            <circle cx="66" cy="66" r="56" fill="none" stroke="var(--surface-subtle)" strokeWidth="10" />
            <circle
              cx="66"
              cy="66"
              r="56"
              fill="none"
              stroke={pct >= 70 ? 'var(--success)' : pct >= 45 ? 'var(--accent)' : 'var(--warn)'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 56}
              strokeDashoffset={2 * Math.PI * 56 * (1 - pct / 100)}
            />
          </svg>
          <div className="band-gauge-center">
            <span className="band-gauge-num" style={{ fontSize: 24 }}>
              {report.score.toFixed(2)}
            </span>
            <span className="band-gauge-sub">/ {report.maxScore}</span>
          </div>
        </div>

        <div className="result-hero-info">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className={`tag ${attempt.synced ? 'tag-success' : 'tag-warn'}`}>
              {attempt.synced ? (
                <>
                  <CheckIcon size={12} /> Verified & synced
                </>
              ) : (
                'Saved offline'
              )}
            </span>
            <span className="tag">{attempt.mode}</span>
          </div>

          <h1 id="cbt-result-title" className="result-prompt-title">
            {attempt.packTitle}
          </h1>

          <div className="result-meta-row">
            <span>Accuracy: <strong>{report.accuracy}%</strong></span>
            <span>·</span>
            <span>Correct: <strong style={{ color: 'var(--success)' }}>{report.correct}</strong></span>
            <span>·</span>
            <span>Wrong: <strong style={{ color: 'var(--danger)' }}>{report.wrong}</strong></span>
            <span>·</span>
            <span>Skipped: <strong>{report.skipped}</strong></span>
            <span>·</span>
            <span>Penalty: <strong>−{report.penalty.toFixed(2)}</strong></span>
            <span>·</span>
            <span>Time: <strong>{formatDuration(attempt.elapsedSec)}</strong> (avg {avgSec}s/Q)</span>
          </div>
        </div>
      </div>

      <div className="criteria-grid">
        {report.sections.map((sec) => {
          const secPct = sec.maxScore > 0 ? Math.max(0, Math.min(100, (sec.score / sec.maxScore) * 100)) : 0;
          return (
            <div key={sec.section} className="criterion-card">
              <div className="criterion-head">
                <div>
                  <h2 className="criterion-name">{sec.section}</h2>
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {sec.correct} right · {sec.wrong} wrong · {sec.skipped} skipped · {formatDuration(sec.timeMs / 1000)}
                  </span>
                </div>
                <span className="criterion-band mid">
                  {sec.score.toFixed(2)}/{sec.maxScore}
                </span>
              </div>
              <div className="criterion-bar">
                <div className="criterion-bar-fill" style={{ width: `${secPct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="section-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="section-heading">Answer review</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['all', 'wrong', 'skipped', 'marked', 'correct'] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`chip ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {key.charAt(0).toUpperCase() + key.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="mistakes-list">
          {filteredQuestions.length === 0 ? (
            <p style={{ fontSize: 14, color: 'var(--ink-muted)' }}>No questions match this filter.</p>
          ) : (
            filteredQuestions.map(({ q, idx, qr }) => {
              const userResp = attempt.responses[q.id];
              const isBookmarked = bookmarkedIds.has(q.id);
              const inMistakes = mistakeIds.has(q.id);
              const statusTone =
                qr?.status === 'correct'
                  ? 'tag-success'
                  : qr?.status === 'wrong'
                    ? 'tag-danger'
                    : 'tag';

              return (
                <article key={q.id} className="mistake-card">
                  <div className="mistake-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="prompt-num">Q.{idx + 1}</span>
                      <span className={`tag ${statusTone}`}>{qr?.status || 'skipped'}</span>
                      <span className="tag">{q.topic}</span>
                      <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--ink-muted)' }}>
                        {Math.round((qr?.timeMs || 0) / 1000)}s
                      </span>
                      {inMistakes && qr?.status === 'wrong' && (
                        <span className="tag tag-warn">Added to Mistake Book</span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void onToggleBookmark(q)}
                    >
                      <BookmarkIcon size={14} filled={isBookmarked} />
                      {isBookmarked ? 'Saved' : 'Bookmark'}
                    </button>
                  </div>

                  <p className="cbt-review-stem">{textInLang(q.stem)}</p>

                  <div className="cbt-review-answers">
                    <div className={qr?.status === 'correct' ? 'mistake-correction' : qr?.status === 'wrong' ? 'mistake-quote' : 'prompt-tip'}>
                      <span className="eyebrow" style={{ display: 'block', marginBottom: 2 }}>
                        Your answer
                      </span>
                      {formatAnswer(q, userResp)}
                    </div>
                    <div className="mistake-correction">
                      <span className="eyebrow" style={{ display: 'block', marginBottom: 2 }}>
                        Correct answer
                      </span>
                      {formatAnswer(q, q.answer)}
                    </div>
                  </div>

                  <p className="mistake-explanation">
                    <strong>Explanation:</strong> {textInLang(q.explanation)}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
