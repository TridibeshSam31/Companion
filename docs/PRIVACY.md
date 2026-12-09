# COMPANION — User Privacy Policy & Guarantees

COMPANION is designed from the ground up as a **local-first desktop accountability partner** — never workplace surveillance software.

---

## 1. What COMPANION Never Collects

- **Zero keystrokes** or keyboard buffers.
- **Zero screenshots**, screen video, or pixel captures.
- **Zero clipboard reading** or clipboard history.
- **Zero private messages**, emails, document bodies, or form inputs.
- **Zero full URLs**, search queries, URL fragments, or incognito browser tabs.
- **Zero microphone input** or audio recording.

---

## 2. What Data Stays Strictly on Your Computer

All operational telemetry lives exclusively inside your local SQLite database (`%APPDATA%\companion\companion.db`):
- Foreground application executable names and timestamps (`Code.exe`, `chrome.exe`).
- Idle, workstation lock/unlock, and sleep/wake intervals.
- Optional Chrome active-window normalized hostnames only (e.g., `github.com`, `docs.google.com`) when the extension is explicitly installed and enabled.
- Your goals, categories, Daily Review reports, and Cat preferences.

---

## 3. Optional Features & Explicit Consent

- **Opt-In AI Insights (Disabled by Default):** AI summaries only run when you explicitly grant consent AND enter your own OpenAI API key. Only aggregated daily/weekly numbers, goal progress, and domain/app summaries are sent over `HTTPS` — never raw activity logs or URLs. API keys are encrypted via Windows DPAPI (`safeStorage`) and never stored in plaintext.
- **Offline Cat Voice:** Primary neural speech (`Kokoro-82M ONNX`) and fallback speech (`Windows SAPI5`) run 100% locally on your CPU with zero cloud voice processing.
- **Opt-In Crash Diagnostics (`crashReportingOptIn`, Disabled by Default):** Diagnostic logs stay locally in `%APPDATA%\companion\logs\` and automatically strip API tokens (`sk-...`), auth headers, and query strings. Nothing leaves your PC unless you manually click **Export Diagnostics** or opt in.
- **One-Click Control:** Pause desktop tracking, pause browser tracking, mute the Cat, clear browser history, or delete stored AI reports anytime from **Settings**.
