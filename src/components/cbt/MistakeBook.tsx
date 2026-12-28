import { useMemo, useState } from 'react';
import type { CbtQuestion, ContentLang, MistakeEntryRecord } from '../../types';
import {
  BookmarkIcon,
  CheckIcon,
  ChevronDownIcon,
  LanguagesIcon,
  PlayIcon,
  TrashIcon,
} from '../Icons';

interface MistakeBookProps {
  mistakes: MistakeEntryRecord[];
  onStartRetryDrill: (questions: CbtQuestion[]) => void;
  onToggleResolved: (questionId: string, resolved: boolean) => Promise<void>;
  onToggleBookmark: (q: CbtQuestion) => Promise<void>;
  onRemove: (questionId: string) => Promise<void>;
}

export function MistakeBook({
  mistakes,
  onStartRetryDrill,
  onToggleResolved,
  onToggleBookmark,
  onRemove,
}: MistakeBookProps) {
  const [filter, setFilter] = useState<'active' | 'bookmarked' | 'resolved' | 'all'>('active');
  const [lang, setLang] = useState<ContentLang>('en');
  const [openId, setOpenId] = useState<string | null>(null);

  const visible = useMemo(() => {
    const sorted = [...mistakes].sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
    if (filter === 'active') return sorted.filter((m) => !m.resolved && m.wrongCount > 0);
    if (filter === 'bookmarked') return sorted.filter((m) => m.bookmarked);
    if (filter === 'resolved') return sorted.filter((m) => m.resolved);
    return sorted;
  }, [mistakes, filter]);

  const activeQuestions = useMemo(
    () => mistakes.filter((m) => !m.resolved && m.wrongCount > 0).map((m) => m.question),
    [mistakes]
  );

  const textInLang = (b?: { en: string; hi?: string }) => {
    if (!b) return '';
    return lang === 'hi' && b.hi ? b.hi : b.en;
  };

  return (
    <section aria-labelledby="mistakes-title">
      <div className="page-header page-header-row">
        <div>
          <span className="eyebrow">Wrong Answers & Bookmarks</span>
          <h1 id="mistakes-title" className="page-title">
            Mistake Book
          </h1>
          <p className="page-lead">
            Every wrong answer is logged here automatically. Re-drill them until they turn green.
          </p>
        </div>

        <div className="action-row">
          <div className="lang-toggle" role="group" aria-label="Content language">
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
          {activeQuestions.length > 0 && (
            <button
              id="start-mistake-drill-btn"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onStartRetryDrill(activeQuestions)}
            >
              <PlayIcon size={13} />
              Drill {activeQuestions.length} mistake{activeQuestions.length === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </div>

      <div className="filter-strip">
        {(['active', 'bookmarked', 'resolved', 'all'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`chip ${filter === k ? 'active' : ''}`}
            onClick={() => setFilter(k)}
          >
            {k === 'active'
              ? 'Needs review'
              : k === 'bookmarked'
                ? 'Bookmarked'
                : k === 'resolved'
                  ? 'Mastered'
                  : 'All'}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <h3>Nothing in this view</h3>
          <p>
            Wrong answers from CBT mocks are automatically added here so you can review explanations
            and retry them anytime.
          </p>
        </div>
      ) : (
        <div className="mistakes-list">
          {visible.map((m) => {
            const isOpen = openId === m.id;
            return (
              <article key={m.id} className="section-card" style={{ padding: 18, gap: 12 }}>
                <div className="mistake-meta">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="tag tag-accent">{m.question.section}</span>
                    <span className="tag">{m.question.topic}</span>
                    {m.wrongCount > 0 && (
                      <span className="tag tag-danger">Missed {m.wrongCount}×</span>
                    )}
                    {m.resolved && (
                      <span className="tag tag-success">
                        <CheckIcon size={12} /> Mastered
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void onToggleBookmark(m.question)}
                      aria-label="Toggle bookmark"
                    >
                      <BookmarkIcon size={14} filled={m.bookmarked} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void onToggleResolved(m.questionId, !m.resolved)}
                    >
                      {m.resolved ? 'Re-open' : 'Mark mastered'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={() => void onRemove(m.questionId)}
                      aria-label="Remove from Mistake Book"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>

                <p className="cbt-review-stem">{textInLang(m.question.stem)}</p>

                <button
                  type="button"
                  className="prompt-drawer-toggle"
                  style={{ padding: 0, fontSize: 13, color: 'var(--accent)' }}
                  onClick={() => setOpenId(isOpen ? null : m.id)}
                >
                  <span>{isOpen ? 'Hide answer & explanation' : 'Show answer & explanation'}</span>
                  <ChevronDownIcon
                    size={15}
                    className={`prompt-drawer-chevron ${isOpen ? 'open' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="mistake-correction" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div>
                      <strong>Answer:</strong>{' '}
                      {Array.isArray(m.question.answer)
                        ? m.question.answer.join(', ').toUpperCase()
                        : m.question.options?.find((o) => o.id === String(m.question.answer).toLowerCase())
                          ? `${String(m.question.answer).toUpperCase()} — ${textInLang(
                              m.question.options.find((o) => o.id === String(m.question.answer).toLowerCase())!.text
                            )}`
                          : m.question.answer}
                    </div>
                    <div style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
                      {textInLang(m.question.explanation)}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
