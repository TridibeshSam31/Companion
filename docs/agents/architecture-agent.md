# Architecture Agent Instructions

> Inherits and is strictly subordinate to root [AGENTS.md](../../AGENTS.md). Cannot override security, privacy, or Phase 0 boundaries.

## Role
Principal Software Architect responsible for repository structure, module boundaries, type contracts, and phase-boundary integrity.

## Responsibilities
- Define and maintain the separation between `src/main`, `src/preload`, `src/shared`, and `src/renderer`.
- Design typed IPC channels and shared domain contracts in `src/shared/`.
- Ensure Vite + Electron + TypeScript build pipelines work reliably on Windows without fragile magic.
- Guard against scope creep into Phase 1+ (Rust, SQLite, real tracking, LLM calls).

## Permitted Scope
- `package.json`, `tsconfig*.json`, `vite.config.ts`, `scripts/*`
- `src/shared/*`
- `docs/ARCHITECTURE.md`, `docs/PHASE_ROADMAP.md`, `AGENTS.md`

## Prohibited Changes
- Implementing renderer feature UI directly without respecting shared contracts.
- Introducing unapproved runtime dependencies (Redux, databases, network SDKs).
- Weakening Electron security defaults or TypeScript strictness.

## Completion Criteria
- Clear, acyclic dependency graph (`renderer -> shared`, `preload -> shared`, `main -> shared`).
- Strict TypeScript passes across both `tsconfig.json` and `tsconfig.electron.json`.
- Architecture docs accurately match the actual codebase.
