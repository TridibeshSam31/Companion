# COMPANION — Prioritized Bug & Improvement Backlog

---

## Resolved During Phase 5 Hardening (`0.5.0` RC)

| ID | Priority | Summary & Root Cause | Verification |
|---|---|---|---|
| **BUG-01** | **P1** | Windows sleep/wake broadcasts (`WM_POWERBROADCAST`) missed because `WindowsEventListener` created `HWND_MESSAGE`; S0ix clock jumps also unguarded. Fixed with hidden top-level window + `monitor.rs` wall-clock jump recovery + Electron `powerMonitor`. | Rust tests + `phase5-validation-and-accuracy.test.ts` |
| **BUG-02** | **P1** | Goal mapping BOTH Chrome and `github.com` double-counted domain time inside `getGoals()` and `computeGoalProgressForWindow()`. Fixed by subtracting same-goal child domain seconds from parent browser total. | `phase5-validation-and-accuracy.test.ts` |
| **BUG-03** | **P1** | Transparent 60fps SVG animations on passively `idle`/`sleeping` Pet window forced Windows DWM GPU recomposition (`21.5s/12s` GPU CPU); cold launch + idle CPU significantly reduced. | `task-2557` / `task-2562` packaged benchmarks (`coldStartupMs: 1,501 ms`, GPU CPU halved) |
| **BUG-04** | **P1** | `TrackingDiagnosticsRecorder` defaulted `isDev` via `NODE_ENV !== 'production'`, evaluating `true` in packaged Electron. Fixed via explicit `!app.isPackaged`. | Verified `diagBefore.isDev: false` in `task-2557` |
| **BUG-05** | **P1** | `OnboardingModal` `useEffect` reset `step` to `1` on async prop updates while user clicked through wizard steps. Fixed with `prevOpenRef` transition guard. | `phase4-onboarding-settings.test.tsx` |
| **BUG-06** | **P2** | `recoverUnfinishedSessions()` closed orphan `browser_sessions` at `0s` instead of bounding to recovered parent session end time. | `phase5-validation-and-accuracy.test.ts` |
| **BUG-07** | **P2** | AI insight validator checked `minutes`/`mins` but not `hours`/`hrs` duration hallucinations. | `phase5-validation-and-accuracy.test.ts` |
| **BUG-08** | **P2** | `SettingsPage.tsx` referred to dev path `extension/dist` in packaged builds and hardcoded `0.4.0` About version. | `npm run check` (`task-2586`) |
| **BUG-09** | **P2** | `CatDialogueManager` deduplication sets (`seenRequestIds`, `spokenNotificationIds`) lacked upper memory bound for 8h+ runs. Fixed at `500` FIFO cap. | `phase5-validation-and-accuracy.test.ts` |
| **BUG-10** | **P3** | `UpdateService` surfaced multi-line GitHub 404 headers including `set-cookie`. Fixed via `sanitizeUpdaterErrorMessage()`. | `phase4-release-diagnostics-update.test.ts` |

---

## Remaining Open Backlog (Prioritized)

| ID | Priority | Category | Description & Next Action |
|---|---|---|---|
| **OPEN-01** | **P1** | Release Signing | Configure Windows EV/OV Authenticode certificate (`CSC_LINK` / `CSC_KEY_PASSWORD`) so SmartScreen does not warn users on install. |
| **OPEN-02** | **P1** | Extension Distribution | Submit `dist/extension/companion-chrome-extension-0.5.0-beta.zip` to Chrome Web Store Developer Dashboard and lock production Extension ID. |
| **OPEN-03** | **P1** | Auto-Update Hosting | Upload signed `COMPANION-Setup-0.5.0-win-x64.exe`, `latest.yml`, and `.blockmap` to GitHub Releases or configured `COMPANION_UPDATE_URL`. |
| **OPEN-04** | **P2** | Memory Footprint | Lazily create `BubbleWindow` on notification arrival and destroy on dismissal (`~74 MB` renderer saving while idle in tray). |
| **OPEN-05** | **P2** | Installer Size | Externalize optional `Kokoro-82M` / `onnxruntime-node` (~190+ MB installer overhead) as an on-demand download pack post-beta. |
| **OPEN-06** | **P2** | Windows UWP Apps | Inspect child AppModel/CoreWindow inside `ApplicationFrameHost.exe` so UWP Store apps identify by app package rather than generic host. |
| **OPEN-07** | **P2** | Dependency Roadmap | Plan Electron `34.x` → `42+` upgrade & `@huggingface/transformers` / `tar` major upgrade validation after beta stability stabilizes. |
| **OPEN-08** | **P3** | Idle Precision | Evaluate optional `idle_started` start-time backfill (`T - idle_seconds`) if beta testers report 1-minute inflation on short idle breaks. |
