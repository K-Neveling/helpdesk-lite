# HelpDesk Lite

A small support-ticket API. Someone raises a ticket, an agent works on it, and every ticket closes with a note saying what fixed it.

I built it for the Solirius **Weapon of Choice: Agentic Software Engineering** course, by directing AI coding agents. The agents wrote most of the code. I made the design decisions, approved each plan and reviewed the pull requests.

**Stack:** Node.js 22, TypeScript, Fastify, PostgreSQL 17, Vitest

## What it does

| Endpoint | What it's for |
|---|---|
| `POST /tickets` | Raise a ticket |
| `GET /tickets` | List tickets, newest first, in pages. Filter by `status`, `priority` or `assigneeId` |
| `GET /tickets/{id}` | View one ticket |
| `PATCH /tickets/{id}` | Correct the title, description or priority |
| `PUT /tickets/{id}/assignee` | Assign or unassign an agent |
| `PUT /tickets/{id}/status` | Move the ticket through its workflow |
| `POST /tickets/{id}/close` | Close it, with a resolution |
| `POST /agents`, `GET /agents`, `GET /agents/{id}` | Add and view support staff, with how many open tickets each has |
| `GET /health` | Check that the service can reach its database |

Every request and response is described in the [API contract](docs/openapi.yaml).

```mermaid
stateDiagram-v2
    [*] --> open
    open --> in_progress : assign an agent
    in_progress --> open
    in_progress --> resolved : needs an assignee
    resolved --> closed : needs a resolution
```

Anything else returns an error that says what is allowed. The full rules are in the [data model](docs/data-model.md).

## Run it

You need Docker and VS Code with the Dev Containers extension.

1. Clone this repo and open the folder in VS Code.
2. Choose **Dev Containers: Reopen in Container**. This starts PostgreSQL and sets `DATABASE_URL` and `TEST_DATABASE_URL`.
3. In a container terminal, run:

```bash
npm ci
npm run migrate
npm run dev
```

`http://localhost:3000/health` should return `{"status":"ok"}`. Set `PORT` to use another port.

**To see it working**, keep the app running and start the guided demo in a second container terminal:

```bash
bash scripts/demo.sh
```

Run `npm run migrate` again whenever there are new files in `src/db/migrations/`. The app doesn't do it when it starts. It always runs from `src`, because `npm run build` doesn't copy `.sql` files to `dist`.

<details>
<summary>Without the dev container</summary>

Use Node.js 22.18 or later, create two empty PostgreSQL 17 databases, and set both variables:

```bash
export DATABASE_URL=postgres://<user>:<password>@localhost:5432/helpdesk
export TEST_DATABASE_URL=postgres://<user>:<password>@localhost:5432/helpdesk_test
```

</details>

## Test it

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

- Tests run against a real PostgreSQL database. Each one creates, migrates and removes its own schema.
- They only use `TEST_DATABASE_URL`, and fail if it isn't set.
- Every API response in the endpoint tests is checked against the contract, so the code and `openapi.yaml` can't drift apart unnoticed.
- [`ticket-journey.test.ts`](test/integration/ticket-journey.test.ts) takes a ticket from raised to closed using only the API.

CI runs the same checks on every pull request, plus a secret scan of the full Git history and a dependency audit. `main` is protected, so nothing merges until they pass.

## How it's organised

| Folder | What's in it |
|---|---|
| `src/routes/` | HTTP only: checks the request, calls a service, sends the response |
| `src/services/` | The business rules. Every change to an existing ticket goes through `ticket-lifecycle.ts` |
| `src/db/` | SQL queries, migrations and transactions |
| `test/integration/` | Tests, with shared helpers in `helpers/` |

Three ideas run through it:

1. **Mistakes are explained.** Unknown fields and filters are rejected, never ignored. An error lists every problem at once and what is allowed.
2. **Changes are safe when people act at once.** Each change locks the ticket, checks the rules, then saves, in one transaction.
3. **A ticket can't finish without an owner or a reason.** Resolving needs an assignee, and closing needs a resolution.

### Design decisions
- [ADR 001: Node.js, TypeScript and Fastify](docs/adr/001-stack-choice.md)
- [ADR 002: PostgreSQL for storage](docs/adr/002-postgresql.md)
- [ADR 003: API conventions for IDs, input and errors](docs/adr/003-api-conventions.md)
- [ADR 004: Ticket lifecycle rules](docs/adr/004-ticket-lifecycle.md)

## How it was built

Each story followed the same steps, set out in [`CLAUDE.md`](CLAUDE.md) and the [`/story` command](.claude/commands/story.md):

1. Claude Code plans the story and matches every acceptance criterion to a test.
2. I review the plan, often with a second Claude chat, then change or approve it.
3. Claude writes failing tests, then the code. A fresh agent reviews the result.
4. I review the pull request, and CI must pass before it merges.

The [AI log](docs/ai-log.md) records what the agents got wrong, what I changed and why. Where to find the rest:

| Course topic | Evidence |
|---|---|
| Recorded self-reviews | [PR 23](https://github.com/K-Neveling/helpdesk-lite/pull/23) and [PR 24](https://github.com/K-Neveling/helpdesk-lite/pull/24) |
| Refactoring | [PR 37](https://github.com/K-Neveling/helpdesk-lite/pull/37): the same 421 tests before and after |
| Security checks | [PR 32](https://github.com/K-Neveling/helpdesk-lite/pull/32), and [PR 36](https://github.com/K-Neveling/helpdesk-lite/pull/36), where a vulnerable package was blocked on purpose |
| Optional: Security for Agentic Systems | [Agent threat model](docs/security/agent-threat-model.md) |
| Optional: Parallel and Multi-Agent Workflows | "Parallel and sequential work compared" in the [AI log](docs/ai-log.md) |

### Helper scripts

| Script | Run it in | What it does |
|---|---|---|
| `scripts/start-story.sh US-12` | Container | Opens Claude on a story in its own copy of the code, so two can be built at once |
| `scripts/open-pr.sh` | Host | Pushes the branch and opens its pull request with the description filled in |
| `scripts/demo.sh` | Container | Walks through the app live |
| `scripts/seed-backlog.sh` | Host | Creates a GitHub issue for each new user story |

## What it doesn't do yet

- **There is no sign-in.** Anyone who can reach the API can use it, so it isn't ready for real use (US-17).
- Ticket history, comments, search and reopening aren't built (US-12 to US-15).
- The server only listens inside its own machine or container. Deploying it would need a host setting.

Next, I would build ticket history (US-15). It unlocks two stories I added: sending a resolved ticket back with a reason (US-19), and suggesting the least busy agent (US-20). The full list is in the [backlog](docs/user-stories.md).

---

Based on the [course starter repo](https://github.com/eyss1234/helpdesk-lite-starter), which has the module guides and setup instructions.
