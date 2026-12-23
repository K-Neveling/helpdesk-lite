# HelpDesk Lite – User Stories

HelpDesk Lite is a small support-ticket service. Requesters raise tickets; support agents pick them up, work them and close them. You build it in your own **Weapon of Choice** stack, so these stories describe behaviour at the API level and don't name a language, framework or database.

Field names, status values and paths below match the **very incomplete** draft contract (`docs/openapi.yaml`) and data model (`docs/data-model.md`). Treat them as a starting point: once you've extended and changed the contract, your contract is the source of truth. Record significant changes as ADRs.

## How to use this backlog

- **One story per branch, one small PR per story.** Name branches `us-01-raise-ticket` and so on, and put `Closes #<issue>` in the PR description.
- **Must** stories are the MVP. They need to work end to end, with tests passing in CI, by the end of Day 2.
- **Should** stories are for Day 3 if you have time.
- **Could** stories are stretch work. Each one fits an optional module on Day 4.
- Estimates are rough story points (1 = under an hour with an agent, 5 = most of a day).
- Write the acceptance criteria as tests **before** you ask the agent to write the code (Module 5).

Run `scripts/seed-backlog.sh` to turn this file into GitHub issues on a project board.

## Story map

| ID | Story | Priority | Est. | Target |
|----|-------|----------|------|--------|
| US-01 | Raise a ticket | Must | 2 | Day 1 (first endpoint) |
| US-02 | View a single ticket | Must | 1 | Day 1–2 |
| US-03 | List tickets | Must | 2 | Day 2 |
| US-04 | Filter tickets | Must | 2 | Day 2 |
| US-05 | Update ticket details | Must | 2 | Day 2 |
| US-06 | Manage support agents | Must | 2 | Day 2 |
| US-07 | Assign a ticket | Must | 2 | Day 2 |
| US-08 | Move a ticket through its workflow | Must | 3 | Day 2 |
| US-09 | Close a ticket with a resolution | Must | 2 | Day 2 |
| US-10 | Data survives a restart, and a health check | Must | 2 | Day 1–2 |
| US-11 | Consistent, useful errors | Must | 1 | Day 1–2 |
| US-12 | Comment on a ticket | Should | 3 | Day 3 |
| US-13 | Reopen a closed ticket | Should | 1 | Day 3 |
| US-14 | Search tickets by keyword | Should | 2 | Day 3 |
| US-15 | See a ticket's history | Should | 3 | Day 3 |
| US-19 | Send a resolved ticket back with a reason | Should | 2 | Day 3, after US-15 |
| US-20 | Suggest who should pick up a ticket | Should | 3 | Day 3, after US-15 |
| US-16 | Attach files to a ticket | Could | 5 | Day 4 – Containerise and Deploy / FileVault |
| US-17 | Sign in and act by role | Could | 5 | Day 4 – Security for Agentic Systems |
| US-18 | Use the help desk from a web UI | Could | 5 | Day 4 – Frontend with Agents |

---

## Must have (MVP)

### US-01: Raise a ticket
<!-- labels: story,must,tickets -->
**As a** requester
**I want to** raise a support ticket describing my problem
**So that** the support team knows about it and can help me

**Acceptance criteria**
- [ ] **Given** a valid title (1–120 chars), description and requester email, **when** I `POST /tickets`, **then** I get `201 Created` with the new ticket in the body and a `Location` header.
- [ ] The new ticket has a server-generated `id`, `status` = `open`, no assignee, and `createdAt` / `updatedAt` timestamps in UTC ISO 8601.
- [ ] `priority` defaults to `medium` if not given. It must be one of `low`, `medium`, `high`, `urgent`.
- [ ] **Given** a missing title or description, an invalid email or an unknown priority, **then** I get `400 Bad Request` and no ticket is created.
- [ ] Fields the client must not set (`id`, `status`, `createdAt`, `closedAt`) are ignored or rejected. They are never saved.

**Estimate:** 2 · **Target:** Day 1, your first working endpoint

---

### US-02: View a single ticket
<!-- labels: story,must,tickets -->
**As a** support agent
**I want to** open one ticket and see all its details
**So that** I have the full context before I work on it

**Acceptance criteria**
- [ ] **Given** a ticket exists, **when** I `GET /tickets/{id}`, **then** I get `200 OK` with every field in the contract.
- [ ] **Given** no ticket has that id, **then** I get `404 Not Found`.
- [ ] **Given** an id in the wrong format, **then** I get `400` (or `404`, as long as it's consistent and recorded in an ADR). It never returns `500`.

**Estimate:** 1

---

### US-03: List tickets
<!-- labels: story,must,tickets -->
**As a** support agent
**I want to** see a list of tickets
**So that** I can see what's waiting and choose what to pick up

**Acceptance criteria**
- [ ] `GET /tickets` returns `200` with tickets ordered newest first by `createdAt`.
- [ ] Results are paginated with `page` and `pageSize` (default 20, max 100). The response includes the total count.
- [ ] A `pageSize` over 100, or a negative or non-numeric page, returns `400`.
- [ ] An empty system returns an empty list, not an error.

**Estimate:** 2

---

### US-04: Filter tickets
<!-- labels: story,must,tickets -->
**As a** support agent
**I want to** filter the list by status, priority and assignee
**So that** I can focus on my own work and on urgent issues

**Acceptance criteria**
- [ ] `GET /tickets?status=open` returns only open tickets. The same works for `priority` and `assigneeId`.
- [ ] Filters can be combined, e.g. `?status=in_progress&assigneeId=7`, and pagination still works.
- [ ] `?assigneeId=none` returns unassigned tickets.
- [ ] An unknown status or priority value returns `400`, and the error lists the allowed values.

**Estimate:** 2

---

### US-05: Update ticket details
<!-- labels: story,must,tickets -->
**As a** requester or support agent
**I want to** correct a ticket's title, description or priority
**So that** the ticket stays accurate as we learn more

**Acceptance criteria**
- [ ] `PATCH /tickets/{id}` with any of `title`, `description`, `priority` updates only those fields and returns `200` with the updated ticket.
- [ ] `updatedAt` changes and `createdAt` does not.
- [ ] Status and assignee **cannot** be changed through this endpoint. They have their own stories, US-07 and US-08.
- [ ] Updating a `closed` ticket returns `409 Conflict`.
- [ ] The same validation as US-01 applies (`400` on bad input), and an unknown id returns `404`.

**Estimate:** 2

---

### US-06: Manage support agents
<!-- labels: story,must,agents -->
**As a** team lead
**I want to** add support agents and see who's on the team
**So that** tickets can be assigned to real people

**Acceptance criteria**
- [ ] `POST /agents` with a name and a unique email returns `201` with the new agent.
- [ ] A duplicate email returns `409`. A missing name or invalid email returns `400`.
- [ ] `GET /agents` lists agents, and `GET /agents/{id}` returns one agent or `404`.
- [ ] Each agent in the list shows a count of their open tickets.

**Estimate:** 2

---

### US-07: Assign a ticket
<!-- labels: story,must,tickets,agents -->
**As a** team lead
**I want to** assign a ticket to a support agent, or unassign it
**So that** every ticket has a clear owner

**Acceptance criteria**
- [ ] `PUT /tickets/{id}/assignee` with `{ "agentId": 7 }` sets the assignee and returns `200`.
- [ ] Assigning an `open` ticket moves it to `in_progress` automatically. Record this rule in an ADR.
- [ ] `{ "agentId": null }` unassigns the ticket and leaves its status unchanged.
- [ ] An unknown agent returns `422 Unprocessable Entity`. An unknown ticket returns `404`.
- [ ] Assigning a `closed` ticket returns `409`.

**Estimate:** 2

---

### US-08: Move a ticket through its workflow
<!-- labels: story,must,tickets,workflow -->
**As a** support agent
**I want to** change a ticket's status as I work on it
**So that** everyone can see where each ticket is

**Acceptance criteria**
- [ ] Statuses are `open` → `in_progress` → `resolved` → `closed`. `in_progress` can also go back to `open`.
- [ ] `PUT /tickets/{id}/status` with an allowed next status returns `200`, and `updatedAt` changes.
- [ ] Any other transition (for example `open` → `closed`, or anything out of `closed`) returns `409` with a message naming the allowed next statuses.
- [ ] A ticket can't move to `in_progress` without an assignee (`409`).
- [ ] An `in_progress` ticket with no assignee can't move to `resolved` until someone is assigned (`409`). It can still move back to `open`. *(Added to the course story, see ADR 004.)*
- [ ] There is a test for **every** allowed transition and at least three disallowed ones.

**Estimate:** 3

---

### US-09: Close a ticket with a resolution
<!-- labels: story,must,tickets,workflow -->
**As a** support agent
**I want to** close a resolved ticket with a note saying what fixed it
**So that** the requester and future agents know how it was resolved

**Acceptance criteria**
- [ ] `POST /tickets/{id}/close` with a non-empty `resolution` (max 2000 chars) sets `status` = `closed`, saves the resolution and sets `closedAt`.
- [ ] Only `resolved` tickets can be closed. Any other status returns `409`.
- [ ] A missing or empty resolution returns `400`.
- [ ] A closed ticket still appears in `GET /tickets?status=closed`.

**Estimate:** 2

---

### US-10: Data survives a restart, and a health check
<!-- labels: story,must,platform -->
**As an** operator
**I want** ticket data stored persistently and a way to check the service is up
**So that** nothing is lost on restart and CI and monitoring can check the app

**Acceptance criteria**
- [ ] Tickets and agents are kept in a real data store (SQLite counts), not in memory.
- [ ] **Given** a ticket is created, **when** the app restarts, **then** `GET /tickets/{id}` still returns it. This is covered by an integration test.
- [ ] Schema changes are applied by migrations or a repeatable setup script, not by hand.
- [ ] `GET /health` returns `200` with `{ "status": "ok" }` when the data store is reachable, and `503` when it isn't.
- [ ] The README explains how to run the app and its tests from a clean clone.

**Estimate:** 2

---

### US-11: Consistent, useful errors
<!-- labels: story,must,platform -->
**As an** API client developer
**I want** every error in the same shape
**So that** I can handle failures without special cases

**Acceptance criteria**
- [ ] Every 4xx and 5xx response uses one JSON shape, e.g. `{ "error": { "code": "VALIDATION_FAILED", "message": "...", "details": [...] } }`, as set out in the contract.
- [ ] Validation errors list each field that failed and the reason.
- [ ] An unknown or mistyped field or query parameter returns `400`, names the one that wasn't recognised and lists the names that are allowed. It is never ignored or guessed. *(Added to the course story, see ADR 003.)*
- [ ] A request with several problems reports all of them at once. *(Added to the course story, see ADR 003.)*
- [ ] Unexpected exceptions return `500` with a generic message. Stack traces and internals never reach the client, but they are logged.
- [ ] Unknown routes return `404` in the same shape.

**Estimate:** 1

---

## Should have

### US-12: Comment on a ticket
<!-- labels: story,should,tickets -->
**As a** requester or support agent
**I want to** add comments to a ticket
**So that** we can talk it through without using email

**Acceptance criteria**
- [ ] `POST /tickets/{id}/comments` with `author` and `body` (1–5000 chars) returns `201`.
- [ ] `GET /tickets/{id}/comments` returns comments oldest first.
- [ ] Comments can't be added to a `closed` ticket (`409`).
- [ ] An optional `internal: true` flag marks agent-only notes. These are left out when `?includeInternal=false`.

**Estimate:** 3

---

### US-13: Reopen a closed ticket
<!-- labels: story,should,workflow -->
**As a** requester
**I want to** reopen my ticket if the problem comes back
**So that** I don't have to raise a new ticket and lose the history

**Acceptance criteria**
- [ ] `POST /tickets/{id}/reopen` on a ticket closed within the last 14 days sets `status` = `open`, clears the assignee and keeps the previous resolution in the history.
- [ ] Tickets closed more than 14 days ago return `409`, with a message suggesting a new ticket.
- [ ] The 14-day window is configurable and isn't hard-coded in the handler.

**Estimate:** 1

---

### US-14: Search tickets by keyword
<!-- labels: story,should,tickets -->
**As a** support agent
**I want to** search tickets by keyword
**So that** I can find past tickets about the same problem

**Acceptance criteria**
- [ ] `GET /tickets?q=printer` returns tickets whose title, description or resolution contain the term. The match ignores case.
- [ ] `q` can be combined with the US-04 filters and with pagination.
- [ ] A `q` shorter than 2 characters returns `400`.
- [ ] Input is parameterised, and a test proves that SQL or query injection strings are treated as plain text.

**Estimate:** 2

---

### US-15: See a ticket's history
<!-- labels: story,should,workflow -->
**As a** team lead
**I want to** see everything that has happened to a ticket
**So that** I can understand delays and handovers

**Acceptance criteria**
- [ ] Every create, field update, assignment, status change, close and reopen records an event with a timestamp, the actor (if known), and the before and after values.
- [ ] `GET /tickets/{id}/history` returns the events oldest first.
- [ ] Events can't be edited or deleted through the API.

**Estimate:** 3

---

### US-19: Send a resolved ticket back with a reason
<!-- labels: story,should,workflow -->
**As a** support agent
**I want to** move a resolved ticket back to in progress and say why
**So that** a fix that didn't work gets finished, and the next person knows what happened

**Acceptance criteria**
- [ ] `POST /tickets/{id}/rework` with a non-blank `reason` (max 2000 chars) moves a `resolved` ticket to `in_progress`, keeps its assignee and returns `200`.
- [ ] A missing or blank reason returns `400`, and the ticket doesn't change.
- [ ] Any status other than `resolved` returns `409`.
- [ ] A `resolved` ticket with no assignee returns `409` until someone is assigned.
- [ ] The reason is recorded in the ticket's history (US-15).
- [ ] Setting `in_progress` on a `resolved` ticket through `PUT /tickets/{id}/status` still returns `409`, with a message pointing to `/rework`.

**Estimate:** 2 · **Depends on:** US-15

---

### US-20: Suggest who should pick up a ticket
<!-- labels: story,should,tickets,agents -->
**As a** team lead
**I want** a suggested agent for a ticket that needs an owner
**So that** work is shared fairly and the new owner can carry on from where it was left

**Acceptance criteria**
- [ ] `GET /tickets/{id}/suggested-assignee` returns `200` with the agent who has the fewest open tickets (`open` plus `in_progress`). A tie goes to the lowest agent id.
- [ ] The current assignee, or the most recent one if the ticket is unassigned, is never suggested.
- [ ] If there is nobody to suggest, it returns `200` with `"agent": null`.
- [ ] Asking for a suggestion never changes the ticket. The team lead confirms with `PUT /tickets/{id}/assignee`.
- [ ] A `closed` ticket returns `409`, and an unknown ticket returns `404`.
- [ ] `PUT /tickets/{id}/assignee` accepts an optional `handoverNote` (max 2000 chars), which is recorded in the history (US-15).
- [ ] Reassigning an `in_progress` ticket keeps its status, details, comments and history, so the new assignee can continue the work.

**Estimate:** 3 · **Depends on:** US-15, and US-12 for comments

---

## Could have (stretch – optional modules)

### US-16: Attach files to a ticket
<!-- labels: story,could,stretch -->
**As a** requester
**I want to** attach screenshots or logs to my ticket
**So that** support can see the problem straight away

**Acceptance criteria**
- [ ] `POST /tickets/{id}/attachments` accepts files up to 10 MB of allowed types (png, jpg, pdf, txt, log). Other files return `413` or `415`.
- [ ] Files are stored outside the database. **DevOps alumni:** store them in your FileVault infrastructure.
- [ ] `GET /tickets/{id}/attachments` lists metadata, and each file can be downloaded.
- [ ] Storage credentials come from configuration or secrets and are never committed to the repo.

**Estimate:** 5 · **Module:** Containerise and Deploy (and FileVault reuse)

---

### US-17: Sign in and act by role
<!-- labels: story,could,stretch,security -->
**As a** help desk owner
**I want** users to sign in, with requesters and agents allowed to do different things
**So that** people only see and change what they should

**Acceptance criteria**
- [ ] Every endpoint except `/health` needs authentication. Without it you get `401`.
- [ ] Requesters can only see and comment on their own tickets. Anything else returns `403`.
- [ ] Only agents can assign tickets, change status or close tickets.
- [ ] Tests cover both roles on every protected endpoint.

**Estimate:** 5 · **Module:** Security for Agentic Systems

---

### US-18: Use the help desk from a web UI
<!-- labels: story,could,stretch,frontend -->
**As a** support agent
**I want** a simple web page for the ticket queue
**So that** I don't have to call the API by hand

**Acceptance criteria**
- [ ] A queue page lists tickets with status and priority filters, using the existing API.
- [ ] A ticket page shows the details and comments and lets an agent assign, change status and close the ticket.
- [ ] Validation errors from the API are shown next to the right fields.
- [ ] At least one end-to-end test covers raising a ticket and closing it.

**Estimate:** 5 · **Module:** Frontend with Agents
