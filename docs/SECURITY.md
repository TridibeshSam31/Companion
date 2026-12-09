# COMPANION — Security & Privacy Architecture (Phase 3)

## 1. Electron Security Configuration
Every `BrowserWindow` created in `src/main/windows/` (Dashboard, Floating Pet, and Cat Speech Bubble) enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, and `allowRunningInsecureContent: false`, plus strict `setWindowOpenHandler` / `will-navigate` guards and strict production CSP (`connect-src 'self'; media-src 'self' data:`).
- Renderer processes **never** have direct access to SQLite, Windows DPAPI credentials, external AI endpoints, Named Pipes, or OS processes. All OpenAI HTTPS calls and offline Windows SAPI5 speech fallback processes execute solely inside the Electron main process.

## 2. IPC, Sidecar, Named Pipe, & AI Credential Security
- **IPC Router ([ipc/index.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/ipc/index.ts)):** Validates `senderFrame.url` and every argument (`isValidLocalDateString`, `isValidReviewTimeLocal`, `isValidRecommendationStatus`, `isValidAiSettingsUpdate`, `isValidCatSoundSettingsUpdate`, `isValidCatNotificationType`, `isValidCatSoundEffect`).
- **Named Pipe & Chrome Native Messaging:** Per-launch 32-byte CSPRNG `authToken` (`timingSafeEqual`), user-scoped pipe name, and explicit `chrome-extension://<id>/` manifest allowlist.
- **API Credentials ([credential-store.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/credential-store.ts)):** API keys are encrypted at rest via Electron `safeStorage` (Windows DPAPI) and stored only as base64 ciphertext in `ai_settings.encrypted_api_key_b64`. Plaintext API key persistence is explicitly refused, and keys are never echoed back to the React renderer (`AiSettings.hasApiKey` boolean only).

## 3. Privacy, Audio & AI Consent Guarantees
- **100% Offline Cat Voice & Audio:** Primary voice uses local **Kokoro-82M ONNX (`q8`, Apache-2.0)** inference inside Main Process (`kokoro-js`) with local Windows SAPI5 / browser `SpeechSynthesis` fallbacks. COMPANION has zero cloud voice providers, requests zero microphone permissions, and performs zero audio recording. Audio alerts honor `muteAll`, `quietHours`, `responseCooldownSeconds`, and fullscreen suppression.
- AI enrichment requires explicit opt-in (`consent_given = 1` AND `enabled = 1`).
- Only aggregated integer durations, category totals, goal names/progress, app display names, and normalized domains are included in AI prompts. Raw session logs, full URLs, query strings, titles, keystrokes, screenshots, clipboard data, and private communications are **never** collected or transmitted.
- Users can disable AI, clear stored credentials, clear browser history, or delete stored AI summaries (`deleteAiReports`) at any time while retaining deterministic local analytics.
