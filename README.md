# ExamForge

Multi-exam preparation PWA (React + TypeScript + Vite) for phone and tablet.

This app currently includes **Phase 1 RRB NTPC Station Master (CBT 1)** mocks and **IELTS Writing Task 2** practice:

### RRB NTPC Station Master (CBT 1)
- **Original bilingual demo pack (`en` / `hi`):** 30 verified questions across Mathematics, General Intelligence & Reasoning, and General Awareness bundled into 5 offline-ready packs (Mini Mock #1, Daily 10 Mixed Drill, and 3 Sectionals).
- **Real CBT exam runner:** 5-state question palette (*not visited, not answered, answered, marked, answered & marked*), section tabs, instant EN/HI question toggle, wall-clock timer with auto-submit, monotonic per-question timing, and crash-safe IndexedDB autosave.
- **CSV / JSON question importer:** validated importer with downloadable CSV template and provenance tracking (`own`, `licensed`, `official_public`, `ai_reviewed`).
- **Scoring & sync:** `+1` correct / `−⅓` wrong (`CEN 06/2026` pattern), instant offline scoring + idempotent server-side re-scoring (`POST /api/cbt/submit-attempt`).
- **Mistake Book & Analytics:** automatic wrong-answer logging, bookmarks, Mistake Retry Drill, Speed vs. Accuracy quadrant chart, mock score trend, and 14-day half-life decayed topic mastery with a readiness estimate (labelled *"Estimate, not official"*).

### IELTS Writing Task 2
- **10 original Task 2 prompts** across all five question types (Opinion, Discuss Both Views, Advantages & Disadvantages, Problem & Solution, Two-Part Question), with draft and best-estimate badges.
- **Distraction-free exam editor** with a wall-clock-persisted 40-minute timer, live word counter, under-250-word warning, spellcheck/autocorrect disabled, and continuous IndexedDB autosave (crash-safe recovery).
- **Structured estimated review** covering Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy, and Overall (rounded to the nearest `0.5`). Every band is explicitly labelled **"Estimate, not official"**. Includes quoted sentences from your essay, top 3 fixes, and a rewrite of your weakest paragraph.
- **Graceful no-key fallback**: when no AI key is configured, returns clearly marked sample feedback plus a **Copy for review** button (question + essay + marking instructions).
- **Essay history** with a band progress trend chart, source filters, and validated **Export / Import JSON** backup buttons.
- **Server-side passcode gate** (`APP_PASSCODE`, constant-time verification, HMAC-signed `HttpOnly` cookie, brute-force rate limit, fail-closed in production).
- **Server-enforced daily cap** (`10` AI reviews per day, reset at midnight IST, persisted atomically in Firestore Enterprise).

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (never commit `.env`) and set local variables:
   ```bash
   export APP_PASSCODE="your-local-passcode"
   export GEMINI_API_KEY="your-gemini-key" # optional; omit for sample feedback mode
   ```
3. Run tests and build:
   ```bash
   npm test
   npm run build
   ```
4. Start the server (serves API + built PWA on port `8080`):
   ```bash
   npm start
   ```

## Server Secrets & AI Provider Switching

Never put `APP_PASSCODE`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` in client code, `VITE_*` variables, or GitHub.

| Variable | Purpose | Default |
| --- | --- | --- |
| `APP_PASSCODE` | Required server-checked passcode (fail-closed if unset) | *(unset)* |
| `SESSION_SECRET` | Optional extra HMAC secret for session cookies | Derived from `APP_PASSCODE` |
| `AI_PROVIDER` | `gemini` or `claude` | `gemini` |
| `AI_MODEL` | Optional model override | `gemini-3.8-flash` / `claude-sonnet-5-6` |
| `GEMINI_API_KEY` | Gemini API key (free tier available via Google AI Studio) | *(unset)* |
| `ANTHROPIC_API_KEY` | Anthropic Claude API key when `AI_PROVIDER=claude` | *(unset)* |
| `AI_DAILY_LIMIT` | Server-enforced daily AI review limit (IST) | `10` |
| `GCP_PROJECT_ID` | Google Cloud project ID | `ancient-facility-t4flp` |
| `FIRESTORE_DATABASE_ID` | Firestore Enterprise named database ID | `examforge-db` |

To switch from Gemini to Claude later, set `AI_PROVIDER=claude` and configure `ANTHROPIC_API_KEY` as a server secret (optionally `AI_MODEL=claude-haiku-5-5` for lower cost or `claude-sonnet-5-6` for higher quality).

## Redeploying to Cloud Run (Preserve Env Vars)

When redeploying `examforge-ielts` on Google Cloud Run Starter Tier (`ancient-facility-t4flp`, region `asia-southeast1`), **never pass `--set-env-vars`** — that replaces all environment variables and wipes `APP_PASSCODE` and `GEMINI_API_KEY`. Omit env flags or use `--update-env-vars` only when adding/changing a specific non-secret setting.

## License

Licensed under the [MIT License](./LICENSE).