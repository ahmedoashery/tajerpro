# Shared AI development workflow

This document explains how to coordinate ChatGPT, Google AI Studio, Antigravity, and other coding agents around one source of truth.

## 1. Source of truth

The GitHub repository `ahmedoashery/tajerpro` is the canonical shared source. The `main` branch represents the reviewed baseline. Each tool must work from a Git checkout or a GitHub-connected project that points to this same repository.

A shared GitHub repository does **not** mean that uncommitted edits are instantly visible to other tools. Changes become shareable only after they are committed and pushed. Other workspaces must pull/sync those commits.

## 2. One task, one branch

Use a descriptive branch for each task, for example:

```text
feat/invoice-customizer
fix/arabic-item-search
chore/ai-agent-workflow
```

Recommended handoff sequence:

1. Start from the latest `main`.
2. Create or check out a dedicated task branch.
3. Tell the next agent the branch name and exact task scope.
4. The agent pulls/syncs that branch before editing.
5. Commit and push completed work to the same branch.
6. Run CI and review the PR diff.
7. Merge to `main` only after owner approval.
8. Other workspaces sync the updated `main` before beginning unrelated work.

Do not have two agents independently edit the same files on different branches and then assume their changes will combine automatically. Coordinate ownership of files or integrate sequentially.

## 3. Tool setup

### ChatGPT

- Use the connected GitHub integration for repository inspection, code review, branch work, commits, and PR workflows where available.
- Explicitly identify the repository and branch in each task.
- Do not assume ChatGPT's GitHub connection is a live local working tree; verify which operations are supported in the current session.

### Google AI Studio

- Open the TajerPro project in AI Studio Build and use its GitHub import/connect or GitHub Sync workflow when available for the account and project.
- Select `ahmedoashery/tajerpro`, then work on a dedicated task branch rather than `main`.
- Use the platform's Sync/Pull action to obtain commits from other tools and its Push action to publish commits.
- Verify the branch and latest commit SHA in GitHub after every push. Do not assume that importing a snapshot enables ongoing synchronization.
- If the current AI Studio project or account does not expose GitHub Sync, use a normal Git checkout in a supported development environment; do not create a second canonical repository.

### Antigravity

- Open the same Git checkout/repository URL: `https://github.com/ahmedoashery/tajerpro.git`.
- Ensure the workspace is on the intended task branch and is clean before starting.
- Pull/sync before editing; commit and push the task branch when done.
- Read `AGENTS.md` and `GEMINI.md` before making changes.
- Never assume changes in another local workspace are present until pushed and pulled.

### Other agents and IDEs

- Start by reading `AGENTS.md`.
- If the tool supports repository instruction files, configure it to use `AGENTS.md` or its supported equivalent.
- Keep all changes in Git and use the same branch/PR process.

## 4. Conflict prevention

- Assign one active owner per file or feature at a time.
- Do not force-push shared branches.
- Do not reset, revert, or overwrite commits created by another agent without reviewing them.
- If a branch has diverged, fetch and inspect the graph/diff; merge or rebase deliberately.
- Keep commits small and focused.
- Never push credentials, `.env` files, production database files, or customer data.

## 5. Definition of done

A task is ready for review only when:
- The requested behavior is implemented without unrelated changes.
- Relevant tests are added or updated.
- `npm run lint`, `npx tsx --test tests/accounting-audit.test.ts`, and `npm run build` have been run when possible.
- The full diff has been reviewed for security, accounting, POS, and schema regressions.
- The task branch is pushed and a PR is opened against `main`.
- The handoff includes branch, commit SHA, PR URL, test results, and remaining risks.

## 6. Current repository CI

The existing workflow is `.github/workflows/ci.yml`. It runs Node.js 22, installs dependencies, runs TypeScript typechecking, the accounting audit test, and the production build. Do not disable or weaken these checks to get a green result.
