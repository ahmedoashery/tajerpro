# TajerPro — Gemini and Antigravity project guidance

Before doing any work, read the repository-root `AGENTS.md`. It is the canonical engineering contract and takes precedence over tool-specific preferences.

## How to work in this repository

- Treat the checked-out Git branch as the only workspace you may modify.
- Confirm the current branch and inspect `git status` before edits.
- Never work directly on `main`; create a task branch from the latest `origin/main`.
- Pull/rebase from the intended base before starting if the branch is behind. Never overwrite another agent's commits.
- Keep each task isolated and commit only its own focused changes.
- Push the task branch and open a PR to `main`; do not merge unless the repository owner explicitly approves.
- Do not assume another AI tool's uncommitted local edits are present. Only commits pushed to GitHub are shared.

## Project-specific constraints

TajerPro is a production-style retail and accounting application. Preserve accounting correctness, inventory integrity, SQLite/MySQL compatibility, authentication, authorization, licensing, audit trails, Arabic/English localization, RTL/LTR, and existing POS workflows.

Do not modify `components/PosView.tsx`, database schemas/migrations, or accounting/business rules unless the user's task explicitly requires it. A normal sales invoice is not the POS screen.

## Before reporting completion

Run the relevant checks from `AGENTS.md`, inspect the complete diff, and report exact results. If dependencies or runtime access prevent a check, say so; never imply that it passed.
