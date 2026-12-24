#!/usr/bin/env bash
# A guided demo of the running app. Start it first with `npm run dev`, then run
# this in a second container terminal:
#
#   bash scripts/demo.sh           # waits for Enter between steps
#   AUTO=1 bash scripts/demo.sh    # runs straight through, to check it works
#
# It adds one agent and one ticket each time, using made-up data.
set -euo pipefail
API="${API:-http://localhost:3000}"
response=""

step() {
  if [ -z "${AUTO:-}" ]; then
    printf '\n(Press Enter) '
    read -r _
  fi
  printf '\n\033[1m%s\033[0m\n' "$1"
}

# call METHOD PATH EXPECTED_STATUS [JSON]
call() {
  local args=(-sS -m 10 -w '\n%{http_code}' -X "$1") status
  printf '\033[36m%s %s\033[0m %s\n' "$1" "$2" "${4:-}"
  if [ -n "${4:-}" ]; then args+=(-H 'content-type: application/json' -d "$4"); fi
  response="$(curl "${args[@]}" "$API$2")"
  status="${response##*$'\n'}"
  response="${response%$'\n'*}"
  printf '%s\n' "-> $status"
  node -e 'console.log(JSON.stringify(JSON.parse(process.argv[1]), null, 2))' "$response"
  if [ "$status" != "$3" ]; then
    echo "Expected $3, so the demo has stopped." >&2
    exit 1
  fi
}

id() { node -p 'JSON.parse(process.argv[1]).id' "$response"; }

curl -sS -m 5 -o /dev/null "$API/health" || {
  echo "The app isn't running at $API. Start it with: npm run dev" >&2
  exit 1
}

step "1. Is it healthy?"
call GET /health 200

step "2. A request full of mistakes: every problem is explained at once"
call POST /tickets 400 '{"titel":"Printer is broken","description":" ","requesterEmail":"sam","priority":"huge"}'

step "3. Raise the ticket properly"
call POST /tickets 201 '{"title":"Printer is broken","description":"It smells of smoke.","requesterEmail":"sam@example.com","priority":"high"}'
ticket="$(id)"

step "4. Try to resolve it before anyone has picked it up"
call PUT "/tickets/$ticket/status" 409 '{"status":"resolved"}'

step "5. Add a support agent"
call POST /agents 201 "{\"name\":\"Ada\",\"email\":\"ada.$(date +%s).$RANDOM@example.com\"}"
agent="$(id)"

step "6. Assign the ticket: it moves to in_progress by itself"
call PUT "/tickets/$ticket/assignee" 200 "{\"agentId\":$agent}"

step "7. What is Ada working on?"
call GET "/tickets?assigneeId=$agent&status=in_progress" 200

step "8. Resolve it"
call PUT "/tickets/$ticket/status" 200 '{"status":"resolved"}'

step "9. Try to skip the resolution note"
call PUT "/tickets/$ticket/status" 409 '{"status":"closed"}'

step "10. Close it properly"
call POST "/tickets/$ticket/close" 200 '{"resolution":"Replaced the fuser."}'

step "11. A closed ticket is locked"
call PATCH "/tickets/$ticket" 409 '{"title":"Printer is fine"}'

printf '\nDone. Ticket %s went from raised to closed.\n' "$ticket"
