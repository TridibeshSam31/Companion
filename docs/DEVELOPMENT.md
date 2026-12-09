# COMPANION — Development & Verification Guide (Phase 3)

## 1. Prerequisites & Build Commands
- **Windows 10 / 11** (x64)
- **Node.js 20+**, **npm 10+**, and **Rust toolchain** (`cargo`/`rustc` via MSVC or MinGW64)

```bash
npm install
npm run typecheck             # Strict TypeScript across renderer, electron main/preload, and extension
npm run lint                  # ESLint across src, extension/src, tests, scripts
npm run test:rust             # Rust unit tests (companion-activity-monitor + companion-native-host)
npm run test                  # Full Vitest suite (Phase 1, 2, 3 + Windows Rust E2E)
npm run build                 # Build Rust sidecars + Electron main/preload + Vite renderer + Chrome extension
npm run check                 # Runs all five checks sequentially
npm run dev                   # Launch Vite + Electron dev mode
npm start                     # Full production build & launch COMPANION
```

## 2. Phase 3 Test Coverage
- **Analytics, Validation, AI & Scheduling ([phase3-intelligence-and-reports.test.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/phase3-intelligence-and-reports.test.ts)):**
  - Midnight interval clipping, local day/week bounds, deterministic daily/weekly aggregations, incomplete week handling, evidence/tone insight validation, top-3 recommendation suppression of dismissed items, DPAPI refusal without encryption, consented OpenAI adapter test, 429 retry & fallback to `ai_failed`, AI report deletion, and startup missed-report recovery.
- **Dashboard & Pet UI ([dashboard-and-pet.test.tsx](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/renderer/dashboard-and-pet.test.tsx)):**
  - All 6 pet states (including `celebrating`), `Daily Review` rendering & recommendation status feedback, `Insights` multi-day/weekly rendering, and `Settings` review schedule + AI opt-in consent controls.
- **Real Windows Binaries ([windows-native-host-integration.test.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/windows-native-host-integration.test.ts)):**
  - Spawns real `companion-activity-monitor.exe` and `companion-native-host.exe` (`OverlappedPipe`) against `BrowserPipeServer` + SQLite.
- **Cat Companion Interaction, Startup Greeting, Voice & Deduplication ([cat-notification-and-sound.test.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/cat-notification-and-sound.test.ts), [cat-interaction-ui.test.tsx](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/renderer/cat-interaction-ui.test.tsx)):**
  - Startup greeting variants (`first_launch`, `long_break`, `regular`), configurable cooldown, quiet hours, live pre-warmed Windows SAPI5 C# `start`/`boundary`/`end` lifecycle, persistent `cat_notifications` deduplication across app restart, `Later` dismissal without disabling tracking or future review dates, SQLite v5 `Cat & Sounds` persistence, multi-monitor / edge-clamped `computeBubbleBounds`, `SoundService` mute-all / independent volumes / SAPI-to-browser fallback / non-overlapping voice cancellation, 10-state `resolveCatAnimationState`, `OrangeCatSvg` talking mouth + gaze shift, `FloatingPetView` `notifyPetReady` & click interactions, and `CatSpeechBubble` actions without drag bubbling.

## 3. Audio Asset & Neural Voice Licensing
- Sound effect WAVs in `src/renderer/assets/sounds/` (`chime.wav`, `button.wav`, `celebrate.wav`, `soft.wav`) are **original procedural PCM WAV assets synthesized in-repository by [`scripts/generate-sounds.mjs`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/scripts/generate-sounds.mjs)** (**CC0 1.0 Public Domain**).
- Neural TTS engine uses `kokoro-js` (`1.2.1`, **Apache-2.0**), `@huggingface/transformers` (**Apache-2.0**), `phonemizer` (**Apache-2.0**), and `onnx-community/Kokoro-82M-v1.0-ONNX` (**Apache-2.0**). Note: `kokoro-82M` `q8` weights (~92 MB) download once on first warm-up and cache locally on disk for offline playback; SAPI5 serves as a zero-download fallback.

## 4. Manual Windows Verification Checklist
1. Launch `npm start` on Windows 10/11 and confirm the transparent floating orange Cat renders above normal windows without a taskbar entry.
2. Open **Settings → Cat & Sounds** and click **Preview Cat bubble** (or wait for the configured Daily Review time): verify Dashboard does **not** auto-focus when the review triggers, the Cat shows an attention (`noticing`) reaction toward the bubble, plays the chime and offline voice without overlapping, and returns cleanly to `idle`.
3. Drag the floating Cat near the left, right, top, and bottom monitor edges (and across a secondary DPI-scaled monitor if present) and verify the attached bubble stays unobstructed inside the work area.
4. Click **Later** on the bubble: verify the bubble dismisses cleanly, stays dismissed after restarting the app, and does not trigger unintended Cat dragging.
5. Trigger another notification and click **Show my activity**: verify the Dashboard opens/focuses directly to **Daily Review**.
6. Test **Mute all audio**, independent **Voice volume** / **Sound effects volume** sliders, **Quiet hours**, and **Test voice** / **Test notification sound**.
