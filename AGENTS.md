# COMPANION — Root Agent Instructions (`AGENTS.md`)

> **Precedence Rule:** This root `AGENTS.md` takes absolute precedence over all specialized agent files in `docs/agents/`. Specialized agent documents supplement these instructions and **cannot** weaken, bypass, or override any security requirement, privacy guarantee, or phase boundary defined here.

---

## 1. Product Context

### Product Vision & Intended Audience
**COMPANION** is a Windows-first desktop productivity and accountability application built around an expressive, cozy animated virtual pet (an orange cat) that lives on the user's desktop. The eventual product will automatically understand desktop activity, compare it against user-defined goals, and offer daily AI-powered reflections and insights.

Intended audience: **students and developers** seeking a calm, trustworthy, non-intrusive accountability partner rather than sterile surveillance software or cluttered time-trackers.

### Windows-First Desktop Requirements
- Primary target OS: **Windows 10 / Windows 11**.
- Dual-window architecture:
  1. A transparent, frameless, always-on-top floating desktop pet window (`skipTaskbar: true`) that stays above standard application windows without stealing keyboard focus unnecessarily.
  2. A dedicated main dashboard window with modern dark aesthetics, warm orange accents, and full keyboard/mouse ergonomics.
- Native system tray integration (`Open Dashboard`, `Show Pet`, `Hide Pet`, `Settings`, `Quit`) so the companion feels native to Windows.
- Display-boundary aware positioning so the floating pet stays within visible monitor work areas.

### Current Phase Boundaries (Phase 3 Active)
**Authorized in Phase 3:**
- Everything in Phases 0, 1, and 2, plus:
- Deterministic daily & weekly analytics engines (`src/main/services/analytics/`), SQLite v3 report & AI settings persistence (`daily_reports`, `weekly_reports`, `report_recommendations`, `ai_settings`), and Windows DPAPI credential storage (`safeStorage`).
- Configurable local Daily Review scheduler (`22:00` default) with missed-report recovery on startup, duplicate prevention, and Windows desktop notification integration.
- Provider-independent opt-in AI insight abstraction (`src/main/services/ai/`) requiring explicit user consent, sending only aggregated metrics (never raw URLs or raw events), strict evidence validation, recommendation ranking/feedback tracking, and context-aware pet intelligence (`celebrating`, `curious`, `happy`, `sleeping`, `concerned`, `resting`).
- Dashboard `Daily Review` page, upgraded `Insights` trends & weekly intelligence page, and `Settings` review-time / AI consent / credential controls.

**Strictly Prohibited in Phase 3 (Out of Scope / Future Phases Only):**
- General-purpose chat assistant or voice assistant.
- Cloud backends, user accounts, multi-device sync, PostgreSQL, or Redis.
- Autonomous modification of user goals/settings or blocking applications.
- Installer packaging / auto-update / Chrome Web Store publishing automation (Phase 4).
- Keylogging, window title capture, screenshots, clipboard reading, full URL capture, or private message scraping.

### Future Roadmap (Summary)
- **Phase 1 (Completed):** Local SQLite persistence, persisted settings/pet position, and opt-in/pausable local Windows foreground executable/idle/lock/sleep tracking.
- **Phase 2 (Completed):** Opt-in Chrome domain attribution, 4-tier classification, and explicit goal-to-activity mapping.
- **Phase 3 (Current):** Deterministic daily/weekly analytics, scheduled Daily Review with missed recovery, opt-in DPAPI-encrypted AI insights & validation, recommendation feedback, and context-aware pet intelligence.
- **Phase 4:** Installer, auto-update, packaging, and polish for public release.

### Product Design Principles
1. **Companion, not spyware:** Warm, encouraging, and transparent. Never judgmental or surveillance-oriented.
2. **Honesty in telemetry:** Never fabricate real productivity scores or disguise mock data as measured behavior.
3. **Calm clarity:** High-signal hierarchy, soft contrast, warm amber/orange accents, zero visual noise.
4. **Local-first & respectful:** Zero background bloat, graceful shutdown, minimal focus disruption.

---

## 2. Engineering Standards

- **TypeScript Strict Mode:** `"strict": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`, `"noUncheckedIndexedAccess": true`. No `any` escapes without explicit justification.
- **Explicit Public Types:** All IPC contracts, preload APIs, shared domain models, and component props must have explicit TypeScript interfaces/types in `src/shared/` or colocated type modules.
- **Modular Architecture:** Strictly separate Electron main (`src/main/`), preload (`src/preload/`), shared contracts (`src/shared/`), and renderer (`src/renderer/`).
- **Reusable React Components:** Build cohesive UI primitives (`Card`, `Badge`, `ProgressBar`, `DemoBanner`, `Modal`) rather than repeating markup or styling.
- **Minimal Dependencies:** Use only stable, justified packages (`electron`, `react`, `react-dom`, `lucide-react`, `tailwindcss`, `vite`, `vitest`, `typescript`, `eslint`).
- **No Duplicated Business Logic:** Centralize demo data, category metadata, and state helpers in shared/lib modules.
- **No Monolithic Files:** Split features, windows, IPC handlers, and UI sections into focused files under ~250–300 lines where practical.
- **Clear Naming Conventions:** Use `kebab-case` for file names (`dashboard-window.ts`, `tray-manager.ts`), `PascalCase` for React components/types, and `camelCase` for functions/variables.
- **Proper Error Handling:** Guard IPC handlers, validate inputs, handle missing windows safely, and log unexpected main-process errors clearly without crashing silently.
- **Comment the Non-Obvious Why:** Document why specific Electron flags, CSP rules, sandbox bundling choices, or Windows workarounds exist.

---

## 3. Electron Security Standards

1. **`contextIsolation: true`** must be enabled on every `BrowserWindow`.
2. **`nodeIntegration: false`** must be enforced on every `BrowserWindow`.
3. **`sandbox: true`** must be enabled on every `BrowserWindow` (preload must be bundled as a single CommonJS file so no relative `require()` calls occur inside the sandbox).
4. **`contextBridge.exposeInMainWorld`** is the sole mechanism for exposing typed APIs to the renderer.
5. **Validate All IPC Arguments:** Every `ipcMain.handle` / `ipcMain.on` listener must validate payload shape, types, and allowed enum values before acting, rejecting or ignoring invalid inputs.
6. **Restrict Renderer Capabilities:**
   - Block unexpected `window.open` / navigation (`setWindowOpenHandler` returning `{ action: 'deny' }` and `will-navigate` guards).
   - Never expose raw `ipcRenderer`, Node.js `process`, `fs`, `path`, `child_process`, or Electron `BrowserWindow` internals to React.
7. **Restrictive Content Security Policy (CSP):**
   - Production HTML must enforce a strict CSP (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`).
   - Development mode may allow `http://localhost:5173` and `ws://localhost:5173` for Vite HMR only when `VITE_DEV_SERVER_URL` is active.
8. **Documented Security Exceptions:** Any deviation from these rules must be explicitly documented in `docs/SECURITY.md` with rationale and mitigation. (Phase 0 has **zero** exceptions to `contextIsolation`, `nodeIntegration`, or `sandbox`.)

---

## 4. Development Workflow

1. **Inspect Before Modifying:** Read existing files and configuration before making edits. Never overwrite working setup blindly.
2. **One Milestone at a Time:** Complete and verify each milestone before moving to the next.
3. **Verify After Changes:** Run `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` after meaningful changes.
4. **Never Hide Errors:** Do not suppress TypeScript errors (`@ts-ignore`), disable lint rules globally, or mock away failing assertions.
5. **Preserve Existing Functionality:** Never silently remove working features or tests.
6. **Phase Gate:** Stop upon Phase 0 completion. Do **not** begin Phase 1 or add tracking/persistence/LLM features without explicit user approval.

---

## 5. UI & UX Guidelines

- **Atmosphere:** Dark, cozy, late-evening study/coding aesthetic (`#0b0c10` / `#111319` / `#161922` surfaces, subtle borders, soft radial glow, warm orange `#f97316` / `#fb923c` accents).
- **Typography & Spacing:** Clean sans-serif hierarchy (`Inter` / `Segoe UI` fallback), monospace (`JetBrains Mono` / `Cascadia Code` fallback) for durations and timestamps, generous card padding and consistent grid gaps.
- **Responsive Layouts:** Support standard desktop window resizing gracefully (collapsible/compact sidebar or responsive grid columns).
- **Accessible Controls:** Semantic buttons, `aria-label`s on icon-only controls, visible focus rings, sufficient text contrast, keyboard-navigable modals and tabs.
- **Subtle Animations:** Smooth CSS transitions and gentle pet idle/reaction animations that feel alive without distracting from work.
- **Pet Identity:** The orange cat character is the heart of COMPANION—rendered with custom, expressive vector artwork and animations, never a placeholder emoji.

---

## 6. Privacy Rules (Non-Negotiable)

- **NO keylogging** — never capture keystrokes or keyboard buffers.
- **NO screenshots** — never capture screen contents or pixel buffers.
- **NO clipboard collection** — never read or store clipboard history.
- **NO private message collection** — never scrape chat threads, emails, or document bodies.
- **NO covert monitoring** — never run hidden background telemetry or undeclared collectors.
- **Explicit Future Consent:** Any future phase activity tracking must be opt-in, clearly visible in UI, local-first, pausable with one click, and transparently inspectable by the user.
