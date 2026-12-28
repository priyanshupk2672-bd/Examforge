import { useMemo, useRef, useState } from 'react';
import { buildExportPayload, parseAndImportHistoryJson } from '../db/localDb';
import { importReviewsToServer } from '../services/api';
import type { WritingReviewRecord } from '../types';
import {
  downloadJsonFile,
  formatBand,
  formatDateShort,
  formatDuration,
  getBandTone,
  getTodayIstKey,
} from '../utils/format';
import {
  AlertIcon,
  CheckIcon,
  DownloadIcon,
  PenIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';

interface HistoryViewProps {
  reviews: WritingReviewRecord[];
  onOpenReview: (review: WritingReviewRecord) => void;
  onDeleteReview: (id: string) => Promise<void>;
  onGoToPrompts: () => void;
  onImported: () => Promise<void>;
}

export function HistoryView({
  reviews,
  onOpenReview,
  onDeleteReview,
  onGoToPrompts,
  onImported,
}: HistoryViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filterSource, setFilterSource] = useState<'all' | 'ai' | 'sample'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'success' | 'danger';
    text: string;
  } | null>(null);

  const visibleReviews = useMemo(() => {
    const sorted = [...reviews].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
    if (filterSource === 'all') return sorted;
    return sorted.filter((r) =>
      filterSource === 'ai' ? r.source === 'ai' || r.source === 'import' : r.source === 'sample'
    );
  }, [reviews, filterSource]);

  const chartPoints = useMemo(() => {
    return [...reviews]
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .slice(-20);
  }, [reviews]);

  const stats = useMemo(() => {
    if (reviews.length === 0) return null;
    const total = reviews.length;
    const bands = reviews.map((r) => r.feedback.overallBand);
    const avgBand = bands.reduce((acc, n) => acc + n, 0) / total;
    const bestBand = Math.max(...bands);
    const avgWords = Math.round(reviews.reduce((acc, r) => acc + r.wordCount, 0) / total);
    return { total, avgBand, bestBand, avgWords };
  }, [reviews]);

  async function handleExport() {
    try {
      const payload = await buildExportPayload();
      downloadJsonFile(`examforge-ielts-history-${getTodayIstKey()}.json`, payload);
      setStatusMessage({
        tone: 'success',
        text: `Exported ${payload.reviews.length} review${payload.reviews.length === 1 ? '' : 's'} and ${payload.drafts.length} draft${payload.drafts.length === 1 ? '' : 's'}.`,
      });
    } catch {
      setStatusMessage({ tone: 'danger', text: 'Could not export essay history.' });
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = await parseAndImportHistoryJson(text);
      if (result.importedReviews.length > 0) {
        await importReviewsToServer(result.importedReviews).catch(() => {
          // Local import still succeeded; server sync can retry later.
        });
      }
      await onImported();
      const parts = [
        `Imported ${result.importedReviews.length} review${result.importedReviews.length === 1 ? '' : 's'}`,
      ];
      if (result.importedDrafts > 0) {
        parts.push(`${result.importedDrafts} draft${result.importedDrafts === 1 ? '' : 's'}`);
      }
      if (result.skippedReviews > 0) {
        parts.push(`skipped ${result.skippedReviews} duplicate${result.skippedReviews === 1 ? '' : 's'}`);
      }
      if (result.invalidCount > 0) {
        parts.push(`ignored ${result.invalidCount} invalid item${result.invalidCount === 1 ? '' : 's'}`);
      }
      setStatusMessage({ tone: 'success', text: `${parts.join(', ')}.` });
    } catch (err) {
      setStatusMessage({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Invalid JSON file.',
      });
    }
  }

  // Build SVG progress chart coordinates.
  const chartW = 720;
  const chartH = 200;
  const padL = 36;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const points = chartPoints.map((r, i) => {
    const x =
      chartPoints.length === 1
        ? padL + innerW / 2
        : padL + (i / (chartPoints.length - 1)) * innerW;
    const y = padT + innerH - (Math.max(0, Math.min(9, r.feedback.overallBand)) / 9) * innerH;
    return { x, y, review: r };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <section aria-labelledby="history-title">
      <div className="page-header page-header-row">
        <div>
          <span className="eyebrow">Progress & Archive</span>
          <h1 id="history-title" className="page-title">
            Essay history
          </h1>
          <p className="page-lead">
            Track your estimated Writing Task 2 bands over time and back up or restore your archive
            as JSON.
          </p>
        </div>

        <div className="action-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={handleFileSelect}
            aria-label="Import history JSON file"
          />
          <button
            id="import-history-btn"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon size={14} />
            Import
          </button>
          <button
            id="export-history-btn"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleExport}
          >
            <DownloadIcon size={14} />
            Export
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`banner ${statusMessage.tone === 'success' ? 'banner-success' : 'banner-danger'}`}
          style={{ marginBottom: 18 }}
          role="status"
        >
          {statusMessage.tone === 'success' ? <CheckIcon size={17} /> : <AlertIcon size={17} />}
          <div className="banner-body">{statusMessage.text}</div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setStatusMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {reviews.length === 0 ? (
        <div className="empty-state">
          <h3>No essays reviewed yet</h3>
          <p>
            Pick one of the 10 Writing Task 2 prompts, write under the 40-minute timer, and submit
            to start tracking your progress here — or import a previous backup file.
          </p>
          <div className="action-row" style={{ marginTop: 6 }}>
            <button type="button" className="btn btn-primary" onClick={onGoToPrompts}>
              <PenIcon size={15} />
              Browse prompts
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon size={15} />
              Import backup
            </button>
          </div>
        </div>
      ) : (
        <>
          {stats && (
            <div className="stats-row">
              <div className="stat-card">
                <span className="eyebrow">Essays</span>
                <span className="stat-val">{stats.total}</span>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Saved in archive</span>
              </div>
              <div className="stat-card">
                <span className="eyebrow">Average</span>
                <span className="stat-val">{formatBand(stats.avgBand)}</span>
                <span className="estimate-note">Estimate, not official</span>
              </div>
              <div className="stat-card">
                <span className="eyebrow">Best</span>
                <span className="stat-val" style={{ color: 'var(--success)' }}>
                  {formatBand(stats.bestBand)}
                </span>
                <span className="estimate-note">Estimate, not official</span>
              </div>
              <div className="stat-card">
                <span className="eyebrow">Avg Words</span>
                <span className="stat-val">{stats.avgWords}</span>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Target: 250+</span>
              </div>
            </div>
          )}

          <div className="chart-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="section-heading" style={{ fontSize: 19 }}>
                Estimated band trend
              </h2>
              <span className="estimate-note">Estimate, not official</span>
            </div>
            <div className="chart-svg-wrap">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="chart-svg"
                role="img"
                aria-label="Line chart of estimated overall IELTS bands across past essays"
              >
                {[0, 3, 5, 7, 9].map((bandTick) => {
                  const y = padT + innerH - (bandTick / 9) * innerH;
                  return (
                    <g key={bandTick}>
                      <line
                        x1={padL}
                        x2={chartW - padR}
                        y1={y}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray={bandTick === 0 ? undefined : '4 4'}
                      />
                      <text
                        x={padL - 10}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="11"
                        fill="var(--ink-muted)"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {bandTick}
                      </text>
                    </g>
                  );
                })}

                {points.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {points.map((p, idx) => (
                  <g key={p.review.id}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r="5.5"
                      fill="var(--surface)"
                      stroke="var(--accent)"
                      strokeWidth="2.5"
                    >
                      <title>
                        {`${p.review.promptTitle}: ${formatBand(p.review.feedback.overallBand)} (estimate, not official) — ${formatDateShort(p.review.createdAt)}`}
                      </title>
                    </circle>
                    {(idx === 0 || idx === points.length - 1 || points.length <= 6) && (
                      <text
                        x={p.x}
                        y={chartH - 10}
                        textAnchor="middle"
                        fontSize="10.5"
                        fill="var(--ink-muted)"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {formatDateShort(p.review.createdAt).replace(/,\s*\d{4}$/, '')}
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            </div>
          </div>

          <div className="history-controls">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['all', 'ai', 'sample'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`chip ${filterSource === key ? 'active' : ''}`}
                  onClick={() => setFilterSource(key)}
                >
                  {key === 'all' ? 'All essays' : key === 'ai' ? 'Reviewed' : 'Sample'}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              {visibleReviews.length} shown
            </span>
          </div>

          <div className="history-list">
            {visibleReviews.map((item) => {
              const tone = getBandTone(item.feedback.overallBand);
              return (
                <article key={item.id} className="history-item">
                  <button
                    type="button"
                    className="history-item-main"
                    onClick={() => onOpenReview(item)}
                  >
                    <h3 className="history-item-title">{item.promptTitle}</h3>
                    <div className="history-item-meta">
                      <span>{item.promptType}</span>
                      <span>·</span>
                      <span>{item.wordCount}w</span>
                      <span>·</span>
                      <span>{formatDuration(item.timeSpentSec)}</span>
                      <span>·</span>
                      <span>{formatDateShort(item.createdAt)}</span>
                      <span
                        className={`tag ${item.source === 'sample' ? 'tag-warn' : 'tag-accent'}`}
                      >
                        {item.source === 'sample'
                          ? 'Sample'
                          : item.source === 'import'
                            ? 'Imported'
                            : 'AI review'}
                      </span>
                    </div>
                  </button>

                  <div className="history-item-right">
                    <div className="history-band-box">
                      <span className={`history-band-num ${tone}`}>
                        {formatBand(item.feedback.overallBand)}
                      </span>
                      <span className="estimate-note" style={{ fontSize: 9.5 }}>
                        est.
                      </span>
                    </div>

                    {confirmDeleteId === item.id ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={async () => {
                            await onDeleteReview(item.id);
                            setConfirmDeleteId(null);
                          }}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-sm"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete essay ${item.promptTitle}`}
                        title="Delete essay"
                      >
                        <TrashIcon size={15} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
