# TajerPro — instructions for AI coding agents

These rules apply to every AI coding agent and every change in this repository. Read this file before editing code. Also read the relevant feature files and tests; never infer implementation details from names alone.

## Project snapshot

- Product: TajerPro, a bilingual (Arabic/English) retail, inventory, invoicing, POS and business-management application.
- Frontend: React 19 + TypeScript + Vite + Tailwind CSS.
- Backend: Node.js + Express + TypeScript.
- Data: SQLite and MySQL support. Persistence and schema logic live primarily under `server/db/`.
- PWA support; deployment configuration includes Vercel.
- Runtime target declared in `package.json`: Node.js 22.x.
- Main application areas include `components/`, `server/`, `shared/`, `hooks/`, `utils/`, `tests/`, and `api/`.

## Non-negotiable safety boundaries

1. **Do not change accounting semantics casually.** Never change invoice totals, taxes, discounts, payments, balances, cost/profit calculations, stock valuation, partner balances, returns, or ledger/audit behavior as a side effect of a UI task.
2. **Do not change the database schema or migrations** unless the task explicitly requires it. If required, explain the migration, backward compatibility, SQLite/MySQL parity, backup/restore implications, and tests before implementation.
3. **Do not alter POS behavior** (`components/PosView.tsx`, related POS components, keyboard/scanner flows, offline queue, receipt behavior) unless explicitly requested.
4. Keep the regular sales invoice distinct from POS. Do not refactor one through the other without explicit approval.
5. Preserve Arabic/English translations, RTL/LTR behavior, keyboard navigation, accessibility, responsive layouts, and the existing theme system.
6. Never remove, weaken, bypass, or silently change authentication, authorization/RBAC, licensing, validation, rate limiting, audit logging, or security controls.
7. Never commit secrets, real credentials, production data, database files, private keys, or populated `.env` files. Use `.env.example` for documented placeholders only.
8. Do not add dependencies, services, cloud resources, paid APIs, or platform-specific configuration unless needed and justified.
9. Do not claim a build, test, deployment, sync, or external integration succeeded unless it was actually run and verified.
10. Treat user data and database contents as sensitive. Use synthetic fixtures in tests.

## Required workflow

1. Confirm the task, inspect the current branch and working tree, and read relevant files before editing.
2. Work on a dedicated branch. Never commit directly to `main` unless the repository owner explicitly requests it.
3. Keep the diff focused. Reuse existing components, patterns, services, and forms. Avoid unrelated cleanup.
4. Before changing behavior, trace the complete path: UI -> API/route -> service/repository -> persistence -> reports/derived balances where applicable.
5. For UI-only tasks, keep changes in the UI layer unless a real API or persistence change is necessary.
6. Add or update tests for changed behavior, including failure cases and regression cases.
7. Run the applicable checks (at minimum `npm run lint`, `npx tsx --test tests/accounting-audit.test.ts`, and `npm run build` when the environment permits). Report any check not run and why.
8. Review the final diff for unintended files, secrets, schema changes, accounting changes, and POS changes.
9. Commit with a descriptive message and open a pull request to `main`. Do not merge unless explicitly authorized.

## Project commands

- Install: `npm install --legacy-peer-deps` (follow the existing lockfile/package-manager conventions; do not regenerate lockfiles unnecessarily).
- Development: `npm run dev`
- Typecheck: `npm run lint`
- Accounting regression test: `npx tsx --test tests/accounting-audit.test.ts`
- Production build: `npm run build`

Use the existing CI workflow in `.github/workflows/ci.yml` as the authoritative baseline. Do not weaken CI to make a change pass.

## Domain-specific review checklist

### Sales, purchases, invoices and returns
- Verify line totals, document totals, discounts, paid/unpaid/remaining amounts, payment allocations, and rounding.
- Preserve document lifecycle/status rules and edit restrictions.
- Ensure returns and partial returns reverse the correct quantities and financial values.

### Inventory and costing
- Verify stock movements, warehouse selection, unit conversions, negative-stock rules, stocktake adjustments, and inventory valuation.
- Avoid duplicate item movements and unintended repeated imports.
- Do not use current cost to rewrite historical profit unless explicitly specified.

### POS and offline operation
- Preserve scanner input, keyboard shortcuts, fast item selection, receipt output, offline queue behavior, retry/idempotency, and sync conflict handling.
- POS changes require explicit task scope and targeted regression tests.

### Database and server
- Maintain equivalent behavior for SQLite and MySQL where both are supported.
- Use parameterized queries and existing transaction boundaries.
- Consider concurrent requests, rollback, migrations, backups, and restore paths.

### UI and localization
- Reuse existing design tokens, theme variables, modal patterns, searchable selects, and shared controls.
- Do not hardcode translated strings when the existing localization pattern applies.
- Verify both Arabic RTL and English LTR, desktop and mobile, keyboard-only interaction, loading, empty, and error states.

## Completion report

At the end, state:
- What changed and why.
- Files changed.
- Tests/checks run and their actual results.
- Any checks not run.
- Branch and commit/PR links.
- Known limitations or follow-up work.

Do not describe a proposed change as completed. Do not merge or deploy without explicit authorization.
