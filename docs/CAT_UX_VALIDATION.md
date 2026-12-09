# COMPANION — Phase 5 Cat Companion & Onboarding Usability Validation

---

## 1. Cat Companion Dialogue, Voice & Behaviour Verification

| Rule / Check | Implementation Audit & Test Evidence | Status |
|---|---|---|
| Single Speech Authority (`CatDialogueManager`) | Verified all voice & notification paths pass through `CatDialogueManager` (`submitSpeechRequest`, `lifecycleGenerationId`, TTL expiration, cooldown gating, recent-history deduplication). | **VERIFIED** |
| Startup Greeting Once Per Genuine Launch | Packaged QA (`task-2297`) confirmed `Page.reload` inside renderer triggers `0` repeat startup greetings (`speechEventsCountAfterReload: 0`). | **VERIFIED** |
| Silent Hover & Ordinary Clicks | `handleHover()` & `handleOrdinaryCatClick()` return `shouldSpeak: false` (`cat-notification-and-sound.test.ts`). | **VERIFIED** |
| No Unsolicited Background Chatter | `ActivityMonitorService` + `DailyReviewSchedulerService` respect quiet hours, mute-all, cooldown, and background silence (`cat-notification-and-sound.test.ts`). | **VERIFIED** |
| Shutdown Cancellation & No Orphan Audio | `performGracefulShutdown()` sends `command: 'stop'`, ends SAPI5 worker, and clears `pendingAudioCommands`. | **VERIFIED** |
| Interactive Multi-Monitor Dragging, Edge Clamping, Live Speaker Quality | Bounds math (`computeBubbleBounds`, `clampPetPosition`) verified in unit tests; physical multi-monitor DPI drag & live audio audition on user speakers require human beta QA. | **PARTIAL (Human Beta Pending)** |

---

## 2. First-Time User Onboarding & Settings Usability Review (`Task 6`)

| ID | Severity | Area | Issue Description | Expected vs Actual | Resolution Applied |
|---|---|---|---|---|---|
| **UX-1** | **P1** | `OnboardingModal.tsx` | State synchronization `useEffect` reset `step` back to `1` whenever background `getAppState` / `getReleaseMetadata` updated props while user clicked through wizard steps. | Clicking **Next** moves cleanly to Step 2..4; instead async IPC refresh could snap wizard back to Step 1 (caught under Vitest load in `phase4-onboarding-settings.test.tsx`). | Added `prevOpenRef` transition guard in [`OnboardingModal.tsx`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/renderer/features/onboarding/OnboardingModal.tsx) so step resets **only** on open transitions. |
| **UX-2** | **P2** | `SettingsPage.tsx` | Chrome Extension registration card instructed users to load `extension/dist`, which does not exist in packaged Windows installations (`<InstallDir>\resources\extension`). | Should reference the packaged extension path directly; referenced dev path `extension/dist`. | Updated helper copy in [`SettingsPage.tsx`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/renderer/features/settings/SettingsPage.tsx) to reference the extension folder shown directly below + **Open Extension Folder** button. |
| **UX-3** | **P2** | `SettingsPage.tsx` | **About** card displayed hardcoded `0.4.0 (Phase 3)` instead of live `app.getVersion()` metadata. | Version label matches `releaseMetadata.version`. | Bound version display dynamically to `releaseMetadata?.version ?? '0.5.0'`. |
| **UX-4** | **P3** | `UpdateService` | GitHub 404 check dumped raw multi-line HTTP headers including `set-cookie` strings into Settings UI status text. | Clean human-readable message without HTTP header dumps. | Added `sanitizeUpdaterErrorMessage()` in [`update-service.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/update/update-service.ts) (`Headers:` stripped + friendly 404 message). |
| **UX-5** | **P2** | First-Time Chrome Setup | Pasting a 32-char Extension ID from `chrome://extensions` into Settings adds friction until Chrome Web Store publication supplies a stable fixed ID. | One-click install via Chrome Web Store. | Documented unpacked install clearly in [`docs/INSTALL_GUIDE.md`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/docs/INSTALL_GUIDE.md); CWS submission queued externally. |
