import { useMemo, useState } from 'react';
import { QUESTION_TYPES, TASK2_PROMPTS } from '../data/prompts';
import type { EssayDraft, WritingPrompt, WritingReviewRecord } from '../types';
import { countWords, formatBand } from '../utils/format';
import { PenIcon } from './Icons';

interface PromptListProps {
  drafts: EssayDraft[];
  reviews: WritingReviewRecord[];
  onStartPrompt: (prompt: WritingPrompt) => void;
}

export function PromptList({ drafts, reviews, onStartPrompt }: PromptListProps) {
  const [selectedType, setSelectedType] = useState<string>('All');

  const draftMap = useMemo(() => {
    const map = new Map<string, EssayDraft>();
    for (const d of drafts) {
      if (d.text.trim().length > 0) map.set(d.promptId, d);
    }
    return map;
  }, [drafts]);

  const bestBandMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reviews) {
      const current = map.get(r.promptId);
      if (current === undefined || r.feedback.overallBand > current) {
        map.set(r.promptId, r.feedback.overallBand);
      }
    }
    return map;
  }, [reviews]);

  const filteredPrompts = useMemo(() => {
    if (selectedType === 'All') return TASK2_PROMPTS;
    return TASK2_PROMPTS.filter((p) => p.type === selectedType);
  }, [selectedType]);

  return (
    <section aria-labelledby="prompts-title">
      <div className="page-header">
        <div>
          <span className="eyebrow">IELTS Writing Task 2</span>
          <h1 id="prompts-title" className="page-title">
            Choose an essay prompt
          </h1>
          <p className="page-lead">
            Ten original Task 2 questions covering every core format. Each session runs on a
            40-minute clock with spellcheck off and continuous autosave.
          </p>
        </div>
      </div>

      <div className="filter-strip" role="tablist" aria-label="Filter by question type">
        {QUESTION_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            role="tab"
            aria-selected={selectedType === type}
            className={`chip ${selectedType === type ? 'active' : ''}`}
            onClick={() => setSelectedType(type)}
          >
            {type}
          </button>
        ))}
      </div>

      <div className="prompt-grid">
        {filteredPrompts.map((prompt) => {
          const draft = draftMap.get(prompt.id);
          const draftWords = draft ? countWords(draft.text) : 0;
          const bestBand = bestBandMap.get(prompt.id);

          return (
            <article key={prompt.id} className="prompt-card">
              <div className="prompt-card-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="prompt-num">{String(prompt.number).padStart(2, '0')}</span>
                  <span className="eyebrow">{prompt.topic}</span>
                </div>
                <span className="tag">{prompt.type}</span>
              </div>

              <h2 className="prompt-card-title">{prompt.title}</h2>
              <p className="prompt-card-excerpt">{prompt.prompt}</p>

              <div className="prompt-card-footer">
                <div className="prompt-status-group">
                  {draft && (
                    <span className="tag tag-warn">Draft · {draftWords}w</span>
                  )}
                  {bestBand !== undefined && (
                    <span className="tag tag-accent">
                      Best est. {formatBand(bestBand)}
                    </span>
                  )}
                  {!draft && bestBand === undefined && (
                    <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      40 min · 250+ words
                    </span>
                  )}
                </div>

                <button
                  id={`start-prompt-${prompt.number}`}
                  type="button"
                  className={`btn btn-sm ${draft ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => onStartPrompt(prompt)}
                >
                  <PenIcon size={14} />
                  {draft ? 'Resume draft' : 'Start writing'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
