#!/usr/bin/env bash
# Runs a second Claude session on another story, in its own copy of the code.
# Use it in a container terminal:   bash scripts/start-story.sh US-03
# When Claude exits, the PR description is copied to data/pr for open-pr.sh.
# The copy is lost if the container is rebuilt, so commit your work first.
set -euo pipefail
story="${1:?Give a story, such as US-03}"
[ -d /workspace/.git ] || { echo "Run this in the container terminal, not on your own machine." >&2; exit 1; }
folder="$HOME/worktrees/$story"
branch="feature/$story"
cd /workspace

if [ ! -d "$folder" ]; then
  git worktree prune
  if git show-ref --quiet "refs/heads/$branch"; then
    git worktree add "$folder" "$branch"
  else
    git worktree add -b "$branch" "$folder" main
  fi
fi
cd "$folder"
[ -d node_modules ] || npm ci

export PORT=3001   # The other session uses 3000.
claude || true

if [ -s .pr-body.md ]; then
  mkdir -p /workspace/data/pr
  cp .pr-body.md "/workspace/data/pr/$story.md"
  echo "PR description saved. On your own machine, run: bash scripts/open-pr.sh $story"
fi
