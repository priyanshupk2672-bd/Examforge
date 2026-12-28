import { useState } from 'react';
import { buildCopyForReviewText } from '../data/rubric';
import type { WritingReviewRecord } from '../types';
import {
  copyToClipboard,
  formatBand,
  formatDateTime,
  formatDuration,
  getBandTone,
} from '../utils/format';
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  PenIcon,
} from './Icons';

interface ReviewResultProps {
  review: WritingReviewRecord;
  notice?: string;
  onBackToHistory: () => void;
  onRetryPrompt: (promptId: string) => void;
}

const CRITERION_LABELS: Array<{
  key: keyof WritingReviewRecord['feedback']['criteria'];
  label: string;
}> = [
  { key: 'taskResponse', label: 'Task Response' },
  { key: 'coherenceCohesion', label: 'Coherence & Cohesion' },
  { key: 'lexicalResource', label: 'Lexical Resource' },
  { key: 'grammaticalRange', label: 'Grammatical Range & Accuracy' },
];

export function ReviewResult({
  review,
  notice,
  onBackToHistory,
  onRetryPrompt,
}: ReviewResultProps) {
  const [copied, setCopied] = useState(false);
  const [rewriteTab, setRewriteTab] = useState<'improved' | 'original'>('improved');
  const [showEssay, setShowEssay] = useState(false);

  const { feedback } = review;
  const isSample = review.source === 'sample';
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const gaugeProgress = Math.max(0, Math.min(1, feedback.overallBand / 9));
  const strokeDashoffset = circumference * (1 - gaugeProgress);
  const overallTone = getBandTone(feedback.overallBand);

  const gaugeColor =
    overallTone === 'strong'
      ? 'var(--success)'
      : overallTone === 'mid'
        ? 'var(--accent)'
        : 'var(--warn)';

  async function handleCopyForReview() {
    const text = buildCopyForReviewText({
      promptText: review.promptText,
      promptType: review.promptType || 'Essay',
      essay: review.essay,
      wordCount: review.wordCount,
    });
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  }

  return (
    <section className="result-stack" aria-labelledby="result-title">
      <div className="result-header">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBackToHistory}>
          <ArrowLeftIcon size={16} />
          History
        </button>

        <div className="action-row">
          <button
            id="result-copy-review-btn"
            type="button"
            className={`btn btn-sm ${isSample ? 'btn-primary' : 'btn-secondary'}`}
            onClick={handleCopyForReview}
          >
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            {copied ? 'Copied question, essay & rubric' : 'Copy for review'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onRetryPrompt(review.promptId)}
          >
            <PenIcon size={14} />
            Retry prompt
          </button>
        </div>
      </div>

      {isSample && (
        <div className="banner banner-warn" role="alert">
          <AlertIcon size={20} />
          <div className="banner-body">
            <div className="banner-title">Sample Feedback — No AI Key Configured</div>
            <p>
              {notice ||
                'These band scores, mistake quotes, and notes are clearly marked sample placeholders — not a real evaluation of your writing.'}{' '}
              Use <strong>Copy for review</strong> to copy your question, essay, and marking
              instructions for manual review, or add an API key to your server secrets.
            </p>
          </div>
        </div>
      )}

      <div className="result-hero">
        <div className="band-gauge" aria-label={`Overall estimated band ${formatBand(feedback.overallBand)} out of 9, estimate not official`}>
          <svg viewBox="0 0 132 132">
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke="var(--surface-subtle)"
              strokeWidth="10"
            />
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke={gaugeColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="band-gauge-center">
            <span className="band-gauge-num">{formatBand(feedback.overallBand)}</span>
            <span className="band-gauge-sub">Overall</span>
          </div>
        </div>

        <div className="result-hero-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="result-disclaimer-box">Estimate, not official</span>
            <span className={`tag ${isSample ? 'tag-warn' : 'tag-accent'}`}>
              {review.source === 'sample'
                ? 'Sample feedback'
                : review.source === 'import'
                  ? 'Imported review'
                  : `AI review`}
            </span>
          </div>

          <h1 id="result-title" className="result-prompt-title">
            {review.promptTitle}
          </h1>

          <div className="result-meta-row">
            <span>{review.promptType}</span>
            <span>·</span>
            <span>{review.wordCount} words</span>
            <span>·</span>
            <span>{formatDuration(review.timeSpentSec)}</span>
            <span>·</span>
            <span>{formatDateTime(review.createdAt)}</span>
          </div>

          {feedback.wordCountPenaltyNote && (
            <div className="word-warning" style={{ marginTop: 2 }}>
              <AlertIcon size={14} />
              <span>{feedback.wordCountPenaltyNote}</span>
            </div>
          )}
        </div>
      </div>

      <div className="criteria-grid" aria-label="Criterion estimated band scores">
        {CRITERION_LABELS.map(({ key, label }) => {
          const item = feedback.criteria[key];
          const tone = getBandTone(item.band);
          const pct = Math.max(0, Math.min(100, (item.band / 9) * 100));
          return (
            <article key={key} className="criterion-card">
              <div className="criterion-head">
                <div>
                  <h2 className="criterion-name">{label}</h2>
                  <span className="estimate-note">Estimate, not official</span>
                </div>
                <span className={`criterion-band ${tone}`}>{formatBand(item.band)}</span>
              </div>
              <div className="criterion-bar" aria-hidden="true">
                <div className={`criterion-bar-fill ${tone}`} style={{ width: `${pct}%` }} />
              </div>
              <p className="criterion-summary">{item.summary}</p>
            </article>
          );
        })}
      </div>

      <div className="section-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="section-heading">Top 3 things to fix</h2>
          <span className="eyebrow">Highest impact first</span>
        </div>
        <ol className="fixes-list">
          {feedback.topThreeFixes.map((fix, idx) => (
            <li key={idx} className="fix-item">
              <span className="fix-index">{idx + 1}</span>
              <span style={{ fontSize: 14.5, lineHeight: 1.55 }}>{fix}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="section-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="section-heading">Sentences to revise</h2>
          <span className="eyebrow">{feedback.mistakes.length} quoted</span>
        </div>

        {feedback.mistakes.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
            No specific sentence-level errors were flagged in this review.
          </p>
        ) : (
          <div className="mistakes-list">
            {feedback.mistakes.map((m, idx) => (
              <article key={idx} className="mistake-card">
                <div className="mistake-meta">
                  <span className="tag">{m.category}</span>
                  {m.quoteVerified === true && (
                    <span className="tag tag-success">
                      <CheckIcon size={12} /> Matched in essay
                    </span>
                  )}
                  {m.quoteVerified === false && (
                    <span className="tag tag-warn">Approximate quote</span>
                  )}
                </div>

                <div>
                  <span className="eyebrow" style={{ display: 'block', marginBottom: 4 }}>
                    Original sentence
                  </span>
                  <div className="mistake-quote">“{m.quote}”</div>
                </div>

                <p className="mistake-explanation">{m.explanation}</p>

                <div>
                  <span className="eyebrow" style={{ display: 'block', marginBottom: 4 }}>
                    Corrected version
                  </span>
                  <div className="mistake-correction">{m.correction}</div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="section-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <span className="eyebrow">{feedback.weakestParagraphRewrite.label}</span>
            <h2 className="section-heading">Weakest paragraph rewrite</h2>
          </div>

          <div className="rewrite-toggle" role="tablist" aria-label="Compare paragraph versions">
            <button
              type="button"
              role="tab"
              aria-selected={rewriteTab === 'improved'}
              className={`btn btn-sm ${rewriteTab === 'improved' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setRewriteTab('improved')}
            >
              Rewrite
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rewriteTab === 'original'}
              className={`btn btn-sm ${rewriteTab === 'original' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setRewriteTab('original')}
            >
              Original
            </button>
          </div>
        </div>

        <div className="rewrite-grid">
          <div className={`rewrite-col ${rewriteTab !== 'original' ? 'hidden-mobile' : ''}`}>
            <span className="eyebrow">Your original</span>
            <p className="rewrite-text">{feedback.weakestParagraphRewrite.original}</p>
          </div>
          <div className={`rewrite-col improved ${rewriteTab !== 'improved' ? 'hidden-mobile' : ''}`}>
            <span className="eyebrow" style={{ color: 'var(--success)' }}>
              Improved version
            </span>
            <p className="rewrite-text">{feedback.weakestParagraphRewrite.rewritten}</p>
          </div>
        </div>

        <p style={{ fontSize: 14, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          <strong>Why it improves:</strong> {feedback.weakestParagraphRewrite.whyBetter}
        </p>
      </div>

      <div className="section-card">
        <button
          type="button"
          className="prompt-drawer-toggle"
          style={{ padding: 0 }}
          onClick={() => setShowEssay((prev) => !prev)}
          aria-expanded={showEssay}
        >
          <span>Full submitted essay ({review.wordCount} words)</span>
          <ChevronDownIcon
            size={16}
            className={`prompt-drawer-chevron ${showEssay ? 'open' : ''}`}
          />
        </button>

        {showEssay && <div className="essay-readback">{review.essay}</div>}
      </div>

      <p style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--ink-muted)', paddingBottom: 8 }}>
        All bands shown above are estimates, not official IELTS scores.
      </p>
    </section>
  );
}
