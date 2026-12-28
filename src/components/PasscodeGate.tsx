import { useState } from 'react';
import { AlertIcon, LockIcon } from './Icons';

interface PasscodeGateProps {
  configured: boolean;
  onUnlock: (passcode: string) => Promise<void>;
}

export function PasscodeGate({ configured, onUnlock }: PasscodeGateProps) {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passcode.trim()) {
      setError('Enter your passcode to unlock.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onUnlock(passcode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="gate-shell">
      <section className="gate-card" aria-labelledby="gate-heading">
        <div className="gate-brand">
          <img src="/icon-192.png" alt="ExamForge icon" className="gate-logo" />
          <div>
            <h1 id="gate-heading">ExamForge</h1>
            <p className="gate-subtitle">IELTS Writing Task 2 Studio</p>
          </div>
        </div>

        {!configured ? (
          <div className="banner banner-warn" role="alert">
            <AlertIcon size={18} />
            <div className="banner-body">
              <div className="banner-title">Passcode secret not configured yet</div>
              <p>
                This private app stays locked until <span className="gate-code">APP_PASSCODE</span>{' '}
                is set in your server environment. Once set, reload this page to unlock.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="gate-form" noValidate>
            <label htmlFor="passcode-input" className="field-label">
              Enter your passcode
            </label>
            <div className="input-wrap">
              <input
                id="passcode-input"
                type={showPasscode ? 'text' : 'password'}
                className="text-input"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Private passcode"
                autoComplete="current-password"
                autoFocus
                style={{ paddingRight: 64 }}
              />
              <button
                type="button"
                className="input-toggle"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
              >
                {showPasscode ? 'Hide' : 'Show'}
              </button>
            </div>

            {error && (
              <div className="banner banner-danger" role="alert">
                <AlertIcon size={17} />
                <div className="banner-body">{error}</div>
              </div>
            )}

            <button
              id="unlock-submit-btn"
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ marginTop: 4 }}
            >
              <LockIcon size={16} />
              {submitting ? 'Checking…' : 'Unlock Studio'}
            </button>
          </form>
        )}

        <p className="gate-footer-note">
          Passcodes are checked on the server and never stored in browser code. Your drafts stay
          autosaved on this device.
        </p>
      </section>
    </main>
  );
}
