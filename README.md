# ExamForge

An offline-first Progressive Web App (PWA) for **RRB NTPC Station Master (CBT 1)** mock tests and **IELTS Writing Task 2** practice, built for phones and tablets.

## Key Features

### RRB NTPC Station Master (CBT 1)
- **CEN 06/2026 exam pattern:** `+1` correct / `-1/3` negative marking (`100` Qs / `90` min config; Mathematics, General Intelligence & Reasoning, and General Awareness), with an original 30-question demo bank across 5 packs (Mini Mock #1, Daily 10 Mixed Drill, and 3 Sectionals).
- **Bilingual EN/HI toggle:** Switch question stems, options, and explanations instantly between English and Hindi inside the exam runner, review screen, and Mistake Book (UI stays English).
- **Real CBT runner:** 5-state question palette (*not visited, not answered, answered, marked, answered & marked*), section tabs, wall-clock timer with auto-submit, and monotonic per-question timing.
- **RFC-4180 CSV/JSON question importer:** Validated importer with downloadable CSV template and provenance tracking (`own`, `licensed`, `official_public`, `ai_reviewed`).
- **Mistake Book with retry drills:** Automatic logging of wrong answers, bookmarks, mastery status toggles, and one-tap Mistake Retry Drills.
- **Speed vs. Accuracy analytics:** Quadrant scatter chart (against the `54s/Q` CBT 1 pace), mock score trend, and 14-day half-life decayed topic mastery with a readiness estimate (labelled *"Estimate, not official"*).
- **Offline IndexedDB persistence:** Downloaded packs, active attempts, drafts, and mistake history persist locally in IndexedDB (Dexie.js) with crash-safe recovery, plus idempotent server-side re-scoring (`POST /api/cbt/submit-attempt`).

### IELTS Writing Task 2
- **10 original Task 2 prompts** across all five formats (Opinion, Discuss Both Views, Advantages & Disadvantages, Problem & Solution, Two-Part Question).
- **Distraction-free editor:** Wall-clock-persisted 40-minute timer, live word count, under-250-word warning, spellcheck/autocorrect disabled, and continuous IndexedDB autosave.
- **Estimated band review:** Scores for Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy, and Overall (nearest `0.5`), every band labelled **"Estimate, not official"**, with verified sentence quotes, top 3 fixes, and a weakest-paragraph rewrite.
- **No-key fallback & history:** Clearly marked sample feedback plus a **Copy for review** button when no AI key is configured; progress chart and validated JSON **Export / Import**.
- **Security & quotas:** Server-checked passcode gate (`APP_PASSCODE`, constant-time check, `HttpOnly` HMAC session cookie, IP rate limit) and server-enforced `10` AI reviews/day limit (midnight IST reset).

## Tech Stack

- **Frontend:** TypeScript, React 18, Vite, `vite-plugin-pwa` (Workbox service worker), Vanilla CSS
- **Local storage:** IndexedDB via Dexie.js (`dexie`, `dexie-react-hooks`)
- **Backend:** Node.js (22+), Express, Zod validation, Firebase Admin SDK (Firestore Enterprise)
- **AI adapter:** Pluggable REST provider supporting Gemini (`gemini-3.8-flash`, default) and Anthropic Claude (`claude-sonnet-5-6` / `claude-haiku-5-5`)

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables** (copy `.env.example` to `.env` — never commit `.env` or real secrets):
   ```bash
   export APP_PASSCODE="your-local-passcode"
   export GEMINI_API_KEY="your-gemini-key" # optional; omit for sample feedback mode
   ```
3. **Run tests and production build:**
   ```bash
   npm test
   npm run build
   ```
4. **Start the server** (serves the API and built PWA on `http://localhost:8080`):
   ```bash
   npm start
   ```

## Environment Variables

Never place `APP_PASSCODE`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` in client code, `VITE_*` variables, or GitHub.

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

To switch from Gemini to Claude later, set `AI_PROVIDER=claude` and configure `ANTHROPIC_API_KEY` on the server (optionally `AI_MODEL=claude-haiku-5-5` or `claude-sonnet-5-6`).

## Redeploying to Cloud Run (Preserve Env Vars)

When redeploying `examforge-ielts` on Google Cloud Run Starter Tier (`ancient-facility-t4flp`, region `asia-southeast1`), **never pass `--set-env-vars`** — that replaces all environment variables and wipes `APP_PASSCODE` and `GEMINI_API_KEY`. Omit env flags or use `--update-env-vars` only when adding/changing a specific non-secret setting.

## License

This project is licensed under the [MIT License](./LICENSE).