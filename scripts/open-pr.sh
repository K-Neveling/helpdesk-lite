#!/usr/bin/env bash
# Pushes the current story branch and opens its PR with the title and
# description filled in. Run it again after more commits to update the PR.
#
#   bash scripts/open-pr.sh                    # the current branch
#   bash scripts/open-pr.sh US-03              # built with start-story.sh
#   TITLE="My title" bash scripts/open-pr.sh   # a branch that isn't a story
#
# It runs with your GitHub login, so review any change to it before running it.
set -euo pipefail
fail() { printf '\nSTOPPED: %s\n' "$1" >&2; exit 1; }

command -v gh >/dev/null || fail "gh isn't installed here. Use a terminal on your own machine, not the container."
cd "$(dirname "$0")/.."

branch="$(git branch --show-current)"
body=.pr-body.md
if [ -n "${1:-}" ] && [ "$branch" != "feature/$1" ]; then
  branch="feature/$1"
  body="data/pr/$1.md"
  git show-ref --quiet "refs/heads/$branch" || fail "There's no branch called $branch."
fi
[ -n "$branch" ] && [ "$branch" != "main" ] || fail "You're on main. Switch to the story branch first."
[ "$body" != .pr-body.md ] || [ -z "$(git status --porcelain)" ] || fail "There are uncommitted changes. Commit them first."
[ -s "$body" ] || fail "There's no description in $body. Ask Claude in the container to write .pr-body.md, and exit that session if it used start-story.sh."

# A description older than the branch's first commit was written for another story.
times="$(git log --reverse --format=%ct "main..$branch")"
first="${times%%$'\n'*}"
[ -n "$first" ] || fail "This branch has no commits of its own."
written="$(perl -e 'print((stat shift)[9])' "$body")"
[ "$written" -ge "$first" ] || fail "$body is from an earlier story. Ask Claude to write a new one."

title="${TITLE:-$(awk -v id="${branch#feature/}:" '$1 == "###" && $2 == id { sub(/^### /, ""); print; exit }' <(git show "$branch:docs/user-stories.md"))}"
[ -n "$title" ] || fail "No story matches $branch. Run it again with TITLE=\"...\" in front."

git push -u origin "$branch"
number="$(gh pr list --head "$branch" --state open --json number -q '.[0].number // empty')"
if [ -z "$number" ]; then
  gh pr create --base main --head "$branch" --title "$title" --body-file "$body"
elif [[ "$(gh pr view "$number" --json body -q .body)" == *"- [x]"* ]]; then
  echo "PR #$number is up to date. Its description was left alone, because you've ticked boxes in it."
else
  gh pr edit "$number" --title "$title" --body-file "$body"
fi
