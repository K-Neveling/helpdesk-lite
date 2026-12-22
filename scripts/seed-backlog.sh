#!/usr/bin/env bash
# Seeds your HelpDesk Lite repo with one GitHub issue per user story and
# puts them on a GitHub Project board.
#
# Needs: GitHub CLI (gh) signed in with project scope:
#   gh auth login
#   gh auth refresh -s project
#
# Usage (run from the root of your repo):
#   scripts/seed-backlog.sh                      # uses docs/user-stories.md
#   REPO=me/helpdesk-lite scripts/seed-backlog.sh
#   SKIP_PROJECT=1 scripts/seed-backlog.sh       # issues only, no board
#
# It is safe to run again: stories whose issue already exists are skipped.

set -euo pipefail

STORIES="${1:-docs/user-stories.md}"
REPO="${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
OWNER="${REPO%%/*}"
PROJECT_TITLE="${PROJECT_TITLE:-HelpDesk Lite backlog}"

[[ -f "$STORIES" ]] || { echo "Stories file not found: $STORIES" >&2; exit 1; }
echo "Seeding $REPO from $STORIES"

# --- Labels ---------------------------------------------------------------
label() { gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force >/dev/null; }
label story     "1D76DB" "User story"
label must      "B60205" "MoSCoW: must have (MVP)"
label should    "FBCA04" "MoSCoW: should have"
label could     "0E8A16" "MoSCoW: could have"
label stretch   "C5DEF5" "Stretch work for an optional module"
label tickets   "D4C5F9" "Area: tickets"
label agents    "D4C5F9" "Area: support agents"
label workflow  "D4C5F9" "Area: status workflow"
label platform  "D4C5F9" "Area: storage, health, errors"
label security  "D4C5F9" "Area: auth and security"
label frontend  "D4C5F9" "Area: web UI"

# --- Split the markdown into one file per story ---------------------------
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

awk -v dir="$tmp" '
  /^### US-[0-9]+/ {
    if (out) close(out)
    n++; out = sprintf("%s/%02d.md", dir, n)
    title = $0; sub(/^### /, "", title)
    print title > (out ".title"); close(out ".title")
    printf "" > out
    next
  }
  /^## / { if (out) close(out); out = ""; next }   # section heading ends a story
  /^---[[:space:]]*$/ { next }                      # drop separators
  out { print >> out }
' "$STORIES"

shopt -s nullglob
bodies=("$tmp"/*.md)
(( ${#bodies[@]} )) || { echo "No '### US-..' stories found in $STORIES" >&2; exit 1; }

existing="$(gh issue list --repo "$REPO" --state all --limit 1000 --json title -q '.[].title')"

# --- Create the issues ----------------------------------------------------
created=()
for body in "${bodies[@]}"; do
  title="$(cat "$body.title")"
  if grep -Fxq -- "$title" <<<"$existing"; then
    echo "  skip    $title (already exists)"
    continue
  fi
  labels="$(sed -n 's/.*<!-- labels: *\(.*[^ ]\) *-->.*/\1/p' "$body" | head -1 | tr -d ' ')"
  url="$(gh issue create --repo "$REPO" --title "$title" --body-file "$body" ${labels:+--label "$labels"})"
  echo "  created $title -> $url"
  created+=("$url")
done

# --- Project board --------------------------------------------------------
if [[ "${SKIP_PROJECT:-0}" != "1" ]]; then
  num="$(gh project list --owner "$OWNER" --format json \
          -q ".projects[] | select(.title == \"$PROJECT_TITLE\") | .number" | head -1)"
  if [[ -z "$num" ]]; then
    num="$(gh project create --owner "$OWNER" --title "$PROJECT_TITLE" --format json -q .number)"
    echo "Created project #$num: $PROJECT_TITLE"
  fi
  gh project link "$num" --owner "$OWNER" --repo "${REPO#*/}" >/dev/null 2>&1 || true
  for url in "${created[@]}"; do
    gh project item-add "$num" --owner "$OWNER" --url "$url" >/dev/null
  done
  echo "Added ${#created[@]} issue(s) to project #$num."
  echo "Tip: in the project, add a Board view grouped by Status to get the Scrum board."
fi

echo "Done."
