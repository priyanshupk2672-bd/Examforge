import { useRef, useState } from 'react';
import { NTPC_CBT1_CONFIG } from '../../data/ntpcConfig';
import {
  buildTemplateCsv,
  formatPackSizeKb,
  parseQuestionImportFile,
} from '../../utils/cbtEngine';
import { formatTimer } from '../../utils/format';
import type { CbtAttemptRecord, CbtQuestion, TestPack } from '../../types';
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  DownloadIcon,
  FlameIcon,
  PlayIcon,
  TrashIcon,
  UploadIcon,
} from '../Icons';

interface MockHubProps {
  packs: TestPack[];
  downloadedIds: Set<string>;
  activeAttempt: CbtAttemptRecord | null;
  completedCount: number;
  mistakeCount: number;
  xp: number;
  streakDays: number;
  onDownloadPack: (pack: TestPack) => Promise<void>;
  onStartPack: (pack: TestPack) => void;
  onResumeAttempt: (attempt: CbtAttemptRecord) => void;
  onDiscardAttempt: (id: string) => Promise<void>;
  onImportPack: (pack: TestPack) => Promise<void>;
  onDeleteCustomPack: (id: string) => Promise<void>;
  onOpenMistakes: () => void;
}

export function MockHub({
  packs,
  downloadedIds,
  activeAttempt,
  completedCount,
  mistakeCount,
  xp,
  streakDays,
  onDownloadPack,
  onStartPack,
  onResumeAttempt,
  onDiscardAttempt,
  onImportPack,
  onDeleteCustomPack,
  onOpenMistakes,
}: MockHubProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [packTitle, setPackTitle] = useState('');
  const [durationMin, setDurationMin] = useState('10');
  const [sourceLicense, setSourceLicense] = useState<CbtQuestion['sourceLicense']>('own');
  const [importMsg, setImportMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const kindLabel: Record<TestPack['kind'], string> = {
    full: 'Full Mock',
    mini: 'Mini Mock',
    sectional: 'Sectional',
    topic: 'Topic Drill',
    daily: 'Daily 10',
    mistakes: 'Mistake Drill',
  };

  function handleDownloadTemplate() {
    const csv = buildTemplateCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'examforge-ntpc-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportMsg(null);
    try {
      const text = await file.text();
      const { pack, warnings } = parseQuestionImportFile({
        text,
        fileName: file.name,
        packTitle,
        durationMinutes: Number(durationMin),
        sourceLicense,
      });
      await onImportPack(pack);
      setPackTitle('');
      const warnSuffix = warnings.length > 0 ? ` (${warnings.length} row(s) skipped)` : '';
      setImportMsg({
        tone: 'success',
        text: `Imported "${pack.title}" with ${pack.questions.length} question(s)${warnSuffix}. Ready offline.`,
      });
    } catch (err) {
      setImportMsg({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Could not import question file.',
      });
    }
  }

  const activeAnswered = activeAttempt
    ? Object.values(activeAttempt.responses).filter((v) =>
        Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim())
      ).length
    : 0;

  return (
    <section aria-labelledby="ntpc-hub-title">
      <div className="page-header page-header-row">
        <div>
          <span className="eyebrow">RRB NTPC Station Master · {NTPC_CBT1_CONFIG.stageLabel}</span>
          <h1 id="ntpc-hub-title" className="page-title">
            CBT 1 mock tests
          </h1>
          <p className="page-lead">
            Offline-ready bilingual packs using the {NTPC_CBT1_CONFIG.totalQuestions}-question,{' '}
            {NTPC_CBT1_CONFIG.durationSec / 60}-minute CBT 1 marking pattern (+1 correct, −⅓ wrong).
          </p>
        </div>

        <button
          id="toggle-import-pack-btn"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setImportOpen((prev) => !prev)}
          aria-expanded={importOpen}
        >
          <UploadIcon size={14} />
          Import CSV / JSON
          <ChevronDownIcon
            size={14}
            className={`prompt-drawer-chevron ${importOpen ? 'open' : ''}`}
          />
        </button>
      </div>

      <div className="stats-row">
        <div className="stat-card">
          <span className="eyebrow">Mocks Taken</span>
          <span className="stat-val">{completedCount}</span>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Synced + offline</span>
        </div>
        <button
          type="button"
          className="stat-card"
          style={{ textAlign: 'left', cursor: 'pointer' }}
          onClick={onOpenMistakes}
        >
          <span className="eyebrow">Mistake Book</span>
          <span className="stat-val" style={{ color: mistakeCount > 0 ? 'var(--warn)' : 'var(--success)' }}>
            {mistakeCount}
          </span>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            {mistakeCount > 0 ? 'Tap to drill wrong Qs' : 'All clear'}
          </span>
        </button>
        <div className="stat-card">
          <span className="eyebrow">Streak</span>
          <span className="stat-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FlameIcon size={20} />
            {streakDays}d
          </span>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Study continuity</span>
        </div>
        <div className="stat-card">
          <span className="eyebrow">XP Earned</span>
          <span className="stat-val">{xp}</span>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Mocks + essays</span>
        </div>
      </div>

      {activeAttempt && (
        <div className="banner banner-warn" style={{ marginBottom: 20 }} role="status">
          <AlertIcon size={19} />
          <div className="banner-body">
            <div className="banner-title">In-progress mock saved: {activeAttempt.packTitle}</div>
            <p>
              {activeAnswered} of {activeAttempt.questions.length} answered ·{' '}
              {formatTimer(Math.max(0, activeAttempt.durationSec - activeAttempt.elapsedSec))}{' '}
              remaining. Your answers are autosaved on this device.
            </p>
            <div className="confirm-actions" style={{ marginTop: 8 }}>
              <button
                id="resume-active-mock-btn"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onResumeAttempt(activeAttempt)}
              >
                <PlayIcon size={13} />
                Resume Mock
              </button>
              {!confirmDiscard ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmDiscard(true)}
                >
                  Discard
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={async () => {
                      await onDiscardAttempt(activeAttempt.id);
                      setConfirmDiscard(false);
                    }}
                  >
                    Confirm discard
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmDiscard(false)}
                  >
                    Keep
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="section-card" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 className="section-heading" style={{ fontSize: 19 }}>
                Import custom question pack
              </h2>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                Upload your own bilingual CSV or JSON questions with provenance tracking.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleDownloadTemplate}
            >
              <DownloadIcon size={14} />
              CSV Template
            </button>
          </div>

          <div className="import-form-grid">
            <div>
              <label htmlFor="pack-title-input" className="field-label">
                Pack title
              </label>
              <input
                id="pack-title-input"
                type="text"
                className="text-input"
                placeholder="e.g., Arithmetic Drill Set 2"
                value={packTitle}
                onChange={(e) => setPackTitle(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="pack-duration-input" className="field-label">
                Timer (minutes)
              </label>
              <input
                id="pack-duration-input"
                type="number"
                min={1}
                max={180}
                className="text-input"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="pack-license-select" className="field-label">
                Source license
              </label>
              <select
                id="pack-license-select"
                className="text-input"
                value={sourceLicense}
                onChange={(e) => setSourceLicense(e.target.value as CbtQuestion['sourceLicense'])}
              >
                <option value="own">Own authored</option>
                <option value="official_public">Official public paper</option>
                <option value="licensed">Licensed source</option>
                <option value="ai_reviewed">AI draft (human-reviewed)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => fileRef.current?.click()}
            >
              <UploadIcon size={14} />
              Choose CSV or JSON file
            </button>
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Only upload questions you own or have permission to reuse.
            </span>
          </div>

          {importMsg && (
            <div
              className={`banner ${importMsg.tone === 'success' ? 'banner-success' : 'banner-danger'}`}
              role="status"
            >
              {importMsg.tone === 'success' ? <CheckIcon size={16} /> : <AlertIcon size={16} />}
              <div className="banner-body">{importMsg.text}</div>
            </div>
          )}
        </div>
      )}

      <div className="prompt-grid">
        {packs.map((pack) => {
          const isSavedOffline = downloadedIds.has(pack.id);
          const mins = Math.round(pack.durationSec / 60);
          return (
            <article key={pack.id} className="prompt-card">
              <div className="prompt-card-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="tag tag-accent">{kindLabel[pack.kind]}</span>
                  <span className="tag">{pack.sourceLicense.replace('_', ' ')}</span>
                </div>
                {isSavedOffline ? (
                  <span className="tag tag-success">
                    <CheckIcon size={12} /> Offline · {formatPackSizeKb(pack)}
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {formatPackSizeKb(pack)}
                  </span>
                )}
              </div>

              <h2 className="prompt-card-title">{pack.title}</h2>
              <p className="prompt-card-excerpt">{pack.description}</p>

              <div className="prompt-card-footer">
                <div className="prompt-status-group">
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    {pack.questions.length} Qs · {mins}m · +1/−⅓
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {pack.isCustom && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={() => void onDeleteCustomPack(pack.id)}
                      aria-label={`Delete pack ${pack.title}`}
                    >
                      <TrashIcon size={14} />
                    </button>
                  )}
                  {!isSavedOffline && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void onDownloadPack(pack)}
                      title="Save pack for offline use"
                    >
                      <DownloadIcon size={14} />
                    </button>
                  )}
                  <button
                    id={`start-pack-${pack.id}`}
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onStartPack(pack)}
                  >
                    <PlayIcon size={13} />
                    Start
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <p style={{ marginTop: 22, fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
        Config note: {NTPC_CBT1_CONFIG.verifiedAgainst} Seed demo questions are original practice items (`own`).
      </p>
    </section>
  );
}
