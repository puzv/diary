---
name: pr-release
description: Commit, push, open a GitHub PR, review diff and Vercel checks, merge into main, and sync local main for 今日哈基米 (puzv/diary).
---

# PR Release Workflow (`puzv/diary`)

Use this workflow whenever asked to commit, push, open a PR, review, and merge changes into `main`.

## 1. Pre-Flight Verification

1. If a local `npm run dev` daemon is running, stop it via `manage_task` (`Action: "kill"`) so `next build` has exclusive access to `.next`.
2. Run the full validation suite in PowerShell:
   ```powershell
   npm run lint; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm run check:solar-terms }; if ($LASTEXITCODE -eq 0) { npm run build }
   ```
   Confirm `eslint` reports `0` warnings and all commands exit `0`.

## 2. Branch, Stage & Commit

1. Create a descriptive branch (`feat/...`, `fix/...`, or `perf/...`) from clean `main`:
   ```powershell
   git checkout -b <branch-name>
   ```
2. Stage intended changes and audit the exact file list:
   ```powershell
   git add -A; git diff --cached --name-status
   ```
   Confirm **zero** `.env*`, secret files, or unintended scratch files are staged.
3. Commit with `puzv <1505204847@qq.com>` as both author and committer, and **never** add `Co-Authored-By` or AI attribution:
   ```powershell
   $env:GIT_AUTHOR_NAME="puzv"; $env:GIT_AUTHOR_EMAIL="1505204847@qq.com"; $env:GIT_COMMITTER_NAME="puzv"; $env:GIT_COMMITTER_EMAIL="1505204847@qq.com"; git commit -m "<type>(<scope>): <summary>" -m "<bullet details>"
   ```
4. Verify `git log -1` author, committer, and clean commit message, then push:
   ```powershell
   git push -u origin <branch-name>
   ```

## 3. Open, Review & Merge PR on GitHub

`gh` CLI is not installed on this machine; use the browser subagent on `https://github.com/puzv/diary/compare/main...<branch-name>?expand=1`:

1. Create the PR with a clear title and concise bullet description (zero AI/Claude/Antigravity mentions).
2. Open the **Commits** tab to verify commit hash and `puzv` authorship.
3. Open **Files changed** (`/changes`) and inspect file names via lightweight `locator('main h3 a').allTextContents()` (avoid calling `innerText('main')` on `/changes`, which can time out on GitHub's diff DOM).
4. Return to the PR **Overview** tab and wait for **Vercel** deployment check to reach green `Ready` / `Deployment has completed` (and zero unresolved feedback). If Vercel fails, **stop** without force-merging.
5. Click **Merge pull request** -> **Confirm merge**, and click **Delete branch** if shown.

## 4. Sync Local `main` & Restore Dev Server

1. Fast-forward local `main` and prune merged branches:
   ```powershell
   git checkout main; if ($LASTEXITCODE -eq 0) { git pull --ff-only origin main }; if ($LASTEXITCODE -eq 0) { git branch -d <branch-name> }; git fetch --prune origin
   ```
2. If `npm run dev` was running before release, restart it cleanly (`IsDaemon: true`) on `http://127.0.0.1:3000`.
