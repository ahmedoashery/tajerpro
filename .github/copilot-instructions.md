# GitHub Copilot instructions for TajerPro

Follow the repository-root `AGENTS.md` for all engineering, security, testing, and review rules. It is the canonical project guidance.

TajerPro is a bilingual React 19 + TypeScript + Vite frontend with a Node.js/Express backend and SQLite/MySQL persistence. Preserve accounting semantics, inventory integrity, POS behavior, database compatibility, security/RBAC/licensing/audit controls, Arabic/English localization, and RTL/LTR layouts.

Do not change accounting rules, schema/migrations, or `components/PosView.tsx` unless explicitly requested. Keep diffs focused, add regression tests, run the existing CI checks, work on a task branch, and open a PR rather than committing to `main`. Never commit secrets or real business data. Report only tests and checks that were actually run.
