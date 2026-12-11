#!/usr/bin/env bash
# One-time GitHub bootstrap, to run ON YOUR MACHINE (Git Bash / WSL / Linux / macOS) from anywhere inside the repo:
#   bash infra/scripts/bootstrap-github.sh
# Optional environment variables:
#   HAITAM_BRANCH=<branch>               personal working branch created from develop
#                                        (default: feature/haitam-nestjs-endpoints, L1 convention feature/haitam-nestjs-* or feature/haitam-rag-*)
#                                        use HAITAM_BRANCH=none to create no personal branch
#   BILAL_GITHUB_USERNAME=<username>     collaborator to invite (default: BilalElakry)
#
# Safe by design: never force-pushes, never replaces an existing repository or history,
# never asks for a password or token (authentication is done by `gh auth login`).
set -euo pipefail

REPO_NAME="darijaconnect"
DESCRIPTION="Multilingual RAG assistant for Moroccan public services."
BILAL_USERNAME="${BILAL_GITHUB_USERNAME:-BilalElakry}"
PERSONAL_BRANCH="${HAITAM_BRANCH:-feature/haitam-nestjs-endpoints}"

cd "$(dirname "$0")/../.."

for tool in git gh; do
  command -v "$tool" >/dev/null 2>&1 || { echo "ERROR: '$tool' not found in PATH." >&2; exit 1; }
done

if ! gh auth status >/dev/null 2>&1; then
  echo "GitHub CLI is not authenticated. Run:  gh auth login   (GitHub.com > HTTPS > browser)" >&2
  echo "then re-run this script." >&2
  exit 1
fi

if [ -z "$(git config user.name || true)" ] || [ -z "$(git config user.email || true)" ]; then
  echo "Git identity missing. Run:" >&2
  echo "  git config --global user.name  \"Your Name\"" >&2
  echo "  git config --global user.email \"you@example.com\"" >&2
  exit 1
fi

if [ "$PERSONAL_BRANCH" != "none" ] && ! [[ "$PERSONAL_BRANCH" =~ ^(feature/haitam-(nestjs|rag)-[a-z0-9._-]+|(fix|docs)/[a-z0-9._-]+)$ ]]; then
  echo "Invalid HAITAM_BRANCH '$PERSONAL_BRANCH'." >&2
  echo "Expected feature/haitam-nestjs-<topic>, feature/haitam-rag-<topic>, fix/<topic>, docs/<topic> or 'none'." >&2
  exit 1
fi

OWNER="$(gh api user --jq .login)"
echo "Connected GitHub account: $OWNER"

# --- local repository ---------------------------------------------------------
[ -d .git ] || git init -b main

if git rev-parse --verify HEAD >/dev/null 2>&1; then
  echo "Existing Git history detected: preserved, no initial commit created."
else
  git add -A
  if git diff --cached --name-only | grep -E '(^|/)\.env$' >/dev/null; then
    echo "ABORT: a .env file is staged. Remove it from the index first." >&2
    exit 1
  fi
  git commit -m "chore: initialize DarijaConnect monorepo workspace"
fi

git show-ref --verify --quiet refs/heads/main || { echo "ERROR: local branch 'main' not found." >&2; exit 1; }

# --- GitHub repository -------------------------------------------------------
if gh repo view "$OWNER/$REPO_NAME" >/dev/null 2>&1; then
  echo "Repository $OWNER/$REPO_NAME already exists: NOT recreated."
else
  gh repo create "$OWNER/$REPO_NAME" --private --description "$DESCRIPTION"
fi

REPO_URL="$(gh repo view "$OWNER/$REPO_NAME" --json url --jq .url)"
if git remote get-url origin >/dev/null 2>&1; then
  echo "Remote 'origin' already set to: $(git remote get-url origin)"
else
  git remote add origin "$REPO_URL.git"
fi

# --- branches (plain pushes only: a rejected push stops the script) -----------
git push -u origin main
git show-ref --verify --quiet refs/heads/develop || git branch develop main
git push -u origin develop

# --- personal working branch ----------------------------------------------------------
if [ "$PERSONAL_BRANCH" != "none" ]; then
  git show-ref --verify --quiet "refs/heads/$PERSONAL_BRANCH" || git branch "$PERSONAL_BRANCH" develop
  git push -u origin "$PERSONAL_BRANCH"
else
  echo "No personal branch created (HAITAM_BRANCH=none)."
fi

# --- protection of main (needs admin rights; private repos may need a paid plan) ---
echo "Trying to protect 'main' (pull request + 1 approval, no force push, no deletion)..."
if gh api --method PUT "repos/$OWNER/$REPO_NAME/branches/main/protection" --input - >/dev/null 2>&1 <<'JSON'
{
  "required_status_checks": null,
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 1 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
then
  echo "OK: 'main' is protected."
else
  echo "WARNING: branch protection could not be applied (permissions or plan)." >&2
  echo "         Configure it in Settings > Branches, or use a ruleset." >&2
fi

# --- collaborator (non-fatal: the username must be an existing GitHub account) ---------
if gh api --method PUT "repos/$OWNER/$REPO_NAME/collaborators/$BILAL_USERNAME" -f permission=push >/dev/null 2>&1; then
  echo "Invitation sent to $BILAL_USERNAME (pending until accepted)."
else
  echo "WARNING: could not invite '$BILAL_USERNAME' (unknown username or insufficient rights)." >&2
  echo "         Use Settings > Collaborators, or re-run with BILAL_GITHUB_USERNAME=<exact username>." >&2
fi

echo; echo "=== Summary ==="
gh repo view "$OWNER/$REPO_NAME" --json url,visibility,defaultBranchRef --jq '"\(.url)  visibility=\(.visibility)  default=\(.defaultBranchRef.name)"'
git remote -v
git ls-remote --heads origin
