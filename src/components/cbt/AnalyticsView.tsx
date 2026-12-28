import { useMemo } from 'react';
import { computeReadinessEstimate, computeTopicMastery } from '../../utils/cbtEngine';
import { formatDateShort } from '../../utils/format';
import type { CbtAttemptRecord } from '../../types';
import { FlameIcon, PenIcon } from '../Icons';

interface AnalyticsViewProps {
  attempts: CbtAttemptRecord[];
  xp: number;
  streakDays: number;
  onGoToMocks: () => void;
}

export function AnalyticsView({
  attempts,
  xp,
  streakDays,
  onGoToMocks,
}: AnalyticsViewProps) {
  const submitted = useMemo(
    () =>
      attempts
        .filter((a) => a.status === 'submitted' && a.report)
        .sort((a, b) => String(a.submittedAt || a.startedAt).localeCompare(String(b.submittedAt || b.startedAt))),
    [attempts]
  );

  const metrics = useMemo(() => computeTopicMastery(submitted), [submitted]);
  const readiness = useMemo(() => computeReadinessEstimate(metrics), [metrics]);

  const totals = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let totalTimeSec = 0;
    for (const a of submitted) {
      if (!a.report) continue;
      attempted += a.report.attempted;
      correct += a.report.correct;
      totalTimeSec += a.elapsedSec;
    }
    return {
      attempted,
      correct,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
      avgSec: attempted > 0 ? Math.round(totalTimeSec / attempted) : 0,
    };
  }, [submitted]);

  // Speed vs Accuracy scatter SVG chart
  const scW = 680;
  const scH = 260;
  const padL = 44;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const iW = scW - padL - padR;
  const iH = scH - padT - padB;
  const maxSec = Math.max(90, ...metrics.map((m) => Math.ceil(m.avgTimeSec / 10) * 10));
  const midX = padL + iW * (54 / maxSec); // 54s is official CBT 1 pace (90m / 100 Qs)
  const midY = padT + iH * 0.35; // 65% accuracy guide line

  // Score trend SVG chart
  const trPts = submitted.slice(-15).map((a, idx, arr) => {
    const scorePct = a.report && a.report.maxScore > 0 ? Math.max(0, Math.min(100, (a.report.score / a.report.maxScore) * 100)) : 0;
    const x = arr.length === 1 ? padL + iW / 2 : padL + (idx / (arr.length - 1)) * iW;
    const y = padT + iH - (scorePct / 100) * iH;
    return { x, y, scorePct, att: a };
  });
  const trLine = trPts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <section aria-labelledby="analytics-title">
      <div className="page-header">
        <div>
          <span className="eyebrow">Speed, Accuracy & Mastery</span>
          <h1 id="analytics-title" className="page-title">
            NTPC Analytics
          </h1>
          <p className="page-lead">
            Track topic mastery (14-day half-life decay), pace against the 54 sec/question CBT 1
            benchmark, and mock score trends.
          </p>
        </div>
      </div>

      {submitted.length === 0 ? (
        <div className="empty-state">
          <h3>No mock analytics yet</h3>
          <p>
            Complete a CBT 1 mini mock, daily 10, or sectional drill to unlock speed-vs-accuracy
            quadrants and topic mastery bars.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToMocks}>
            <PenIcon size={15} />
            Go to Mock Tests
          </button>
        </div>
      ) : (
        <div className="result-stack">
          <div className="stats-row">
            <div className="stat-card">
              <span className="eyebrow">Readiness</span>
              <span className="stat-val" style={{ color: 'var(--accent)' }}>
                {readiness}%
              </span>
              <span className="estimate-note">Estimate, not official</span>
            </div>
            <div className="stat-card">
              <span className="eyebrow">Accuracy</span>
              <span className="stat-val">{totals.accuracy}%</span>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {totals.correct}/{totals.attempted} attempted
              </span>
            </div>
            <div className="stat-card">
              <span className="eyebrow">Avg Pace</span>
              <span className="stat-val">{totals.avgSec}s</span>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Target: ≤54s / Q</span>
            </div>
            <div className="stat-card">
              <span className="eyebrow">Streak & XP</span>
              <span className="stat-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <FlameIcon size={18} />
                {streakDays}d
              </span>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{xp} total XP</span>
            </div>
          </div>

          <div className="chart-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="section-heading" style={{ fontSize: 20 }}>
                Speed vs. accuracy by topic
              </h2>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                Dashed lines: 54s official pace & 65% accuracy
              </span>
            </div>
            <div className="chart-svg-wrap">
              <svg viewBox={`0 0 ${scW} ${scH}`} className="chart-svg" style={{ height: 260 }} role="img" aria-label="Speed vs accuracy scatter chart by topic">
                <rect x={padL} y={padT} width={Math.max(0, midX - padL)} height={Math.max(0, midY - padT)} fill="var(--success-soft)" opacity="0.55" />
                <text x={padL + 8} y={padT + 14} fontSize="10" fill="var(--success)" fontWeight="700">FAST & ACCURATE</text>
                <text x={scW - padR - 8} y={padT + 14} textAnchor="end" fontSize="10" fill="var(--warn)" fontWeight="700">SLOW & ACCURATE</text>
                <text x={padL + 8} y={padT + iH - 8} fontSize="10" fill="var(--danger)" fontWeight="700">FAST & RISKY</text>
                <text x={scW - padR - 8} y={padT + iH - 8} textAnchor="end" fontSize="10" fill="var(--ink-muted)" fontWeight="700">NEEDS FOCUS</text>

                {[0, 25, 50, 75, 100].map((yTick) => {
                  const y = padT + iH - (yTick / 100) * iH;
                  return (
                    <g key={yTick}>
                      <line x1={padL} x2={scW - padR} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--ink-muted)" fontFamily="JetBrains Mono, monospace">
                        {yTick}%
                      </text>
                    </g>
                  );
                })}

                <line x1={midX} x2={midX} y1={padT} y2={padT + iH} stroke="var(--accent)" strokeDasharray="5 4" />
                <line x1={padL} x2={scW - padR} y1={midY} y2={midY} stroke="var(--accent)" strokeDasharray="5 4" />

                {metrics.map((m) => {
                  const x = padL + Math.min(1, m.avgTimeSec / maxSec) * iW;
                  const y = padT + iH - (Math.max(0, Math.min(100, m.accuracyPct)) / 100) * iH;
                  return (
                    <g key={m.topic}>
                      <circle cx={x} cy={y} r="6.5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2">
                        <title>{`${m.topic}: ${m.accuracyPct}% accuracy, ${m.avgTimeSec}s avg (${m.attempts} Qs)`}</title>
                      </circle>
                    </g>
                  );
                })}

                <text x={padL + iW / 2} y={scH - 10} textAnchor="middle" fontSize="11" fill="var(--ink-muted)">
                  Average seconds per question (0s → {maxSec}s)
                </text>
              </svg>
            </div>
          </div>

          <div className="chart-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="section-heading" style={{ fontSize: 20 }}>
                Mock score trend (%)
              </h2>
              <span className="estimate-note">Last {trPts.length} attempt{trPts.length === 1 ? '' : 's'}</span>
            </div>
            <div className="chart-svg-wrap">
              <svg viewBox={`0 0 ${scW} ${scH}`} className="chart-svg" style={{ height: 210 }} role="img" aria-label="Mock score percentage trend chart">
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = padT + iH - (tick / 100) * iH;
                  return (
                    <g key={tick}>
                      <line x1={padL} x2={scW - padR} y1={y} y2={y} stroke="var(--border)" strokeDasharray={tick === 0 ? undefined : '4 4'} />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--ink-muted)" fontFamily="JetBrains Mono, monospace">
                        {tick}%
                      </text>
                    </g>
                  );
                })}
                {trPts.length > 1 && (
                  <path d={trLine} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                )}
                {trPts.map((p, idx) => (
                  <g key={p.att.id}>
                    <circle cx={p.x} cy={p.y} r="5.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.5">
                      <title>{`${p.att.packTitle}: ${p.att.report?.score}/${p.att.report?.maxScore} (${Math.round(p.scorePct)}%)`}</title>
                    </circle>
                    {(idx === 0 || idx === trPts.length - 1 || trPts.length <= 6) && (
                      <text x={p.x} y={padT + iH + 18} textAnchor="middle" fontSize="10.5" fill="var(--ink-muted)">
                        {formatDateShort(p.att.submittedAt || p.att.startedAt).replace(/,\s*\d{4}$/, '')}
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            </div>
          </div>

          <div className="section-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="section-heading" style={{ fontSize: 20 }}>
                Topic mastery (weakest first)
              </h2>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                14-day half-life recency decay
              </span>
            </div>
            <div className="mistakes-list">
              {metrics.map((m) => {
                const mPct = Math.round(m.mastery * 100);
                const tone = mPct >= 70 ? 'strong' : mPct >= 50 ? '' : 'low';
                return (
                  <div key={m.topic} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 13.5 }}>
                      <span>
                        <strong>{m.topic}</strong>{' '}
                        <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>({m.section})</span>
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                        {mPct}% mastery · {m.accuracyPct}% acc · {m.avgTimeSec}s/Q
                      </span>
                    </div>
                    <div className="criterion-bar">
                      <div className={`criterion-bar-fill ${tone}`} style={{ width: `${mPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
