# Sample agent context file

> Copy this into your agent's context file and adapt it: **`CLAUDE.md`** at the repo root for Claude Code, or **`.github/copilot-instructions.md`** for GitHub Copilot.
> Replace everything in `<angle brackets>`, delete what doesn't apply, and keep it short. Add a rule whenever you find yourself correcting the agent twice for the same thing.

---

# HelpDesk Lite

A small support-ticket REST API. The requirements are in `docs/user-stories.md`. The API contract in `docs/openapi.yaml` is the source of truth for paths, fields and status codes.

## Stack
- Language / framework: `<e.g. Python 3.13 + FastAPI>`
- Database: `<e.g. PostgreSQL 17, migrations with ...>`
- Test framework: `<...>`

## Commands
- Run the app: `<command>`
- Run all tests: `<command>`
- Lint / format: `<command>`
- Apply migrations: `<command>`

## Project structure
`<Short map of the main folders and what lives where.>`

## How we work
- One user story per branch and PR. Don't change files unrelated to the current story.
- Propose a plan before writing code, and wait for approval.
- Write or update tests from the story's acceptance criteria **before** the implementation.
- Keep responses consistent with `docs/openapi.yaml`. If the contract needs to change, say so. Don't silently change it.
- Follow the error format in the contract for every error response.

## Never
- Disable, skip or weaken tests, lint rules or security checks to make something pass.
- Change a test's expected result to match the code without asking.
- Add a dependency without asking.
- Put secrets, credentials or real client data in code, config or prompts.

## Decisions already made
`<Link your ADRs, e.g. "IDs are UUIDs – see docs/adr/001-ids.md".>`
