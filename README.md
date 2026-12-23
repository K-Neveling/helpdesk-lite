# HelpDesk Lite – starter

Starter repo for the **Weapon of Choice: Agentic Software Engineering** course.

HelpDesk Lite is a small support-ticket service. The starter came with **docs only and no code**; this repo now also has a minimal Node.js, TypeScript and Fastify scaffold (see [Run locally](#run-locally)). You build the app in your own Weapon of Choice stack (language, framework, database and AI tool), starting from the [product brief](docs/product-brief.md) and the user stories in [`docs/user-stories.md`](docs/user-stories.md). The draft API contract and data model in `docs/` are **very incomplete on purpose**: extending them, and recording your design decisions as ADRs, is part of the course.

---

## Run locally

Clone the repo and open it in its dev container. That starts PostgreSQL 17 and sets `DATABASE_URL` and `TEST_DATABASE_URL` for you. Then:

```bash
npm ci
npm run migrate
npm run dev
```

In a second terminal, `curl http://localhost:3000/health` should return `{"status":"ok"}`, or a `503` error if the database can't be reached. Set `PORT` to use a different port.

`npm run migrate` applies any new files in `src/db/migrations/`. Run it again whenever you pull new ones: the app doesn't do it when it starts. It always runs from `src`, because `npm run build` doesn't copy `.sql` files to `dist`.

**Without the dev container**, use Node.js 22.18 or later, create two empty PostgreSQL 17 databases, and set both variables yourself:

```bash
export DATABASE_URL=postgres://<user>:<password>@localhost:5432/helpdesk
export TEST_DATABASE_URL=postgres://<user>:<password>@localhost:5432/helpdesk_test
```

Tests only use `TEST_DATABASE_URL`, and fail if it isn't set. They don't need `npm run migrate`: each test creates, migrates and removes its own schema.

Run the same checks as CI:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

---

## Setup

By the end of this you'll have your own repo and a project board holding all 18 user stories as GitHub issues.

### 1. Install the GitHub CLI

```bash
brew install gh
```

### 2. Sign in to GitHub from the terminal

```bash
gh auth login
```
Choose **GitHub.com → HTTPS → Yes** (authenticate Git) **→ Login with a web browser**.
The terminal shows a one-time code, e.g. `ABCD-1234`. **Copy it before you press Enter**, then paste it on the GitHub page that opens and click **Authorize**.

Then give the CLI permission to manage Projects:
```bash
gh auth refresh -s project
```
Check with `gh auth status`. It should say `Logged in` and list the `project` scope.

### 3. Create your repo from this template

```bash
gh repo create helpdesk-lite --template eyss1234/helpdesk-lite-starter --private --clone
cd helpdesk-lite
```
You can also click **Use this template → Create a new repository** on GitHub and then `git clone` it.

### 4. Create your project board

1. On GitHub, go to **your profile → Projects → New project**.
2. Under *Start from scratch*, choose **Board**.
3. Name it exactly **`HelpDesk Lite backlog`**. The script finds the board by this name.
4. Click **Create project**.

Check that the name saved:
```bash
gh project list --owner <your-username>
```

### 5. Load the user stories onto the board

From inside your repo folder:
```bash
chmod +x scripts/seed-backlog.sh   # only needed once
scripts/seed-backlog.sh
```
This creates the labels and one issue per user story (US-01 to US-18), then adds the issues to your board. You can run it again safely, because stories that already have an issue are skipped.

Refresh the board. All 18 cards should be in **Todo**.

### 6. Tidy the board view

Click the **▾** next to *View 1*:
- **Sort by → Title**, so the cards run US-01 to US-18.
- **Slice by → Labels**, so you can switch between `must`, `should` and `could`.
- Click **Save**.

Then open **⋯ → Workflows** (top right of the project):
- Check that **Item closed** and **Pull request merged** are on. They move cards to Done.
- Turn on **Auto-add to project** with the filter `is:issue label:story`, so any new stories you add appear on the board.

---

## Working through the backlog

One story per branch, one small PR per story:

```bash
gh issue develop 3 --name feature/US-03 --checkout     # creates and checks out a branch linked to issue #3
# ...write the tests first, then build it with your agent...
git push -u origin HEAD
gh pr create --web                 # opens the PR form in the browser with the template; add "Closes #3"
```

- Move the card to **In Progress** when you start.
- `Closes #3` in the PR closes the issue on merge, and the card moves to **Done** automatically.
- To add a new story, use **Issues → New issue → User story**.

| Priority | Meaning |
|----------|---------|
| `must` (US-01 to US-11) | MVP. Must work end to end with tests passing in CI |
| `should` (US-12 to US-15, US-19, US-20) | Do these once the must-haves are done |
| `could` (US-16 to US-18) | Stretch work, linked to optional modules |

**Keep these up to date as you go.**:
- [`docs/ai-log.md`](docs/ai-log.md): the moments that matter, such as plans you changed, output you rejected and mistakes you caught.
- [`docs/adr/`](docs/adr/000-template.md): one short ADR per significant design decision (copy the template).
- **PR descriptions:** the template fills in automatically. Complete the self-review checklist before you merge.

**The backlog is yours to extend.** You're free to add any features you like on top of the 18 stories. Add each one as a story with acceptance criteria first (Issues → New issue → User story), then build it the same way.

---

## Module guides

### Compulsory modules

There's one guide for each compulsory module. Each guide covers how that part of software engineering changes when an AI agent writes much of the code. The guides give **tips and high-level guidance, not step-by-step instructions**. How you get there is up to you and your Weapon of Choice.

Every guide follows the same structure:
- **Why it matters**: the problem the module solves
- **What done looks like**: what should be in your repo by the end
- **Key ideas**: the principles to work by
- **Tips**: practical advice
- **Watch out for**: common mistakes, especially the agent's
- **Questions to ask yourself**: self-checks that line up with what the panel looks for
- **Go further**: ideas if you finish early

| # | Module | Agentic focus | What done looks like |
|---|--------|---------------|----------------------|
| 01 | [Introduction and Setup](docs/guides/compulsory/01-introduction-and-setup.md) | Setting up your AI tool, what it may do without asking, using a dev container as a safe space, starting your AI log | Repo and board created, stack chosen, agent configured, first commit |
| 02 | [Agentic Development Fundamentals](docs/guides/compulsory/02-agentic-development-fundamentals.md) | Context files, planning before coding, small tasks, permissions | Agent context file adapted, first AI log entries |
| 03 | [Requirements and Design](docs/guides/compulsory/03-requirements-and-design.md) | You design and the agent challenges; the API contract keeps agent code consistent | Draft contract and data model extended, ADRs 001–003, first endpoint working |
| 04 | [Building Features with an Agent](docs/guides/compulsory/04-building-features-with-an-agent.md) | Plan, build, review the diff; knowing when to take over | Must-have stories merged through small PRs |
| 05 | [Testing and TDD](docs/guides/compulsory/05-testing-and-tdd.md) | Tests first, to steer the agent; spotting weak tests written by AI | Tests for every must-have story, all passing |
| 06 | [Code Review, Debugging and Refactoring](docs/guides/compulsory/06-code-review-debugging-refactoring.md) | Reviewing AI-generated code yourself, with the agent as a second reviewer | Self-review recorded on at least two PRs, one refactor PR |
| 07 | [CI, Security and Quality Gates](docs/guides/compulsory/07-ci-security-quality-gates.md) | Never letting the agent weaken a check | Green CI with tests, lint and security scan on every PR |


### Optional modules (pick at least 2)

Same structure, same approach: tips and guidance, not steps. See [`docs/guides/optional/`](docs/guides/optional/README.md) for help choosing.

| Group | Module | In short |
|-------|--------|----------|
| Scale your agents | [Implementing MCP](docs/guides/optional/implementing-mcp.md) | Build an MCP server for HelpDesk Lite. Builds on the MCP workshop |
| | [Parallel and Multi-Agent Workflows](docs/guides/optional/parallel-multi-agent-workflows.md) | Several agents on separate branches at once |
| | [Headless and Background Agents](docs/guides/optional/headless-background-agents.md) | Agents run from scripts or CI, with no IDE |
| | [Evaluating Agent Performance](docs/guides/optional/evaluating-agent-performance.md) | Measure quality, cost and failure modes |
| Build more | [Frontend with Agents](docs/guides/optional/frontend-with-agents.md) | A web UI on your API (US-18) |
| | [Containerise and Deploy](docs/guides/optional/containerise-and-deploy.md) | Package and run it in the cloud (US-16) |
| | [Observability](docs/guides/optional/observability.md) | Logs, metrics and a health dashboard |
| | [RAG](docs/guides/optional/rag.md) | Grounded answers from past tickets |
| Engineer safely | [Security for Agentic Systems](docs/guides/optional/security-for-agentic-systems.md) | Prompt injection, permissions, secrets (US-17) |
| | [Legacy Modernisation with Agents](docs/guides/optional/legacy-modernisation.md) | Understand and migrate old code safely |
| | [LLM Wiki](docs/guides/optional/llm-wiki.md) | An agent-maintained docs site |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Permission denied` running the script | `chmod +x scripts/seed-backlog.sh` |
| `missing required scopes [project]` | `gh auth refresh -s project` |
| Script made a second, table-style project | Your board's name didn't exactly match `HelpDesk Lite backlog`. Delete the extra one (`gh project delete <number> --owner <you>`), rename your board and run the script again. |
| Cards show in *No Status* | Select them all and set Status to **Todo**. |

---

## Repo contents

```
docs/product-brief.md                   what HelpDesk Lite is, who it's for, MVP scope
docs/user-stories.md                    user stories with acceptance criteria
docs/openapi.yaml                       DRAFT API contract – very incomplete, yours to extend
docs/data-model.md                      DRAFT data model and open design questions
docs/agent-context-sample.md            sample CLAUDE.md / copilot-instructions.md to adapt
docs/ai-log.md                          AI log template – keep it up to date
docs/adr/000-template.md                template for design decisions (ADRs)
docs/guides/compulsory/                 guidance for the compulsory modules
docs/guides/optional/                   guidance for the optional modules
.github/pull_request_template.md        PR description and self-review checklist
.github/ISSUE_TEMPLATE/user-story.yml   form for adding new stories
scripts/seed-backlog.sh                 loads the stories onto your GitHub board
```
