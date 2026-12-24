# HelpDesk Lite

A small support-ticket REST API, built one user story at a time in a SEng AI training dev container.

- Requirements: `docs/user-stories.md`
- API contract, the source of truth for paths, fields and status codes: `docs/openapi.yaml`
- Domain model and status workflow: `docs/data-model.md`
- Decisions already made: `docs/adr/`

## Stack
- Node.js 22, TypeScript (strict), Fastify
- PostgreSQL 17 through `pg`, plain parameterised SQL, numbered SQL migration files
- The dev container provides `DATABASE_URL` and `TEST_DATABASE_URL`. Tests only ever use `TEST_DATABASE_URL`.
- Vitest for tests, using Fastify's `inject()` for API tests
- API tests send requests with `injectChecked()` from `test/integration/helpers/contract.ts`, which checks every response against `docs/openapi.yaml`. Assert the error code and `Location` header separately
- Change an existing ticket only in `src/services/ticket-lifecycle.ts`, through `inTransaction()`, `lockTicket()` and `saveTicket()`: lock, check the rules, then save, sending every query through the transaction's `client`
- Use `requiredText()` from `src/validation.ts` in the request schema for every text field, except emails and fixed lists of values
- ESLint and Prettier

## Commands
Create these scripts in `package.json` with the first scaffold, then keep this list accurate.

- Install: `npm ci`
- Run in development: `npm run dev`
- Test: `npm test`
- Lint and format check: `npm run lint`
- Type check: `npm run typecheck`
- Build: `npm run build`
- Apply migrations: `npm run migrate` (runs from `src`, uses `DATABASE_URL`)

## Structure
- `src/routes/`: HTTP only (validation, status codes, calling services)
- `src/services/`: business rules, including status transitions
- `src/db/`: connection, migrations, queries
- `test/unit/` and `test/integration/`

## How we work
1. One story per branch and PR. Branch from up-to-date `main` as `feature/US-XX`; bug fixes use `hotfix/`.
2. Explain the plan and what you are unsure about, then wait for approval before editing.
3. Write failing tests from the acceptance criteria, error cases included, check they fail for the right reason, and commit them separately before the implementation.
4. Make the smallest change that passes, without changing the committed tests.
5. Run test, lint and typecheck, and show the output. Never claim something works without running it.
6. Summarise what changed and what was tested.

If the contract needs to change, say so first and update `docs/openapi.yaml` in the same PR.

## Never
- Skip, disable or weaken tests, lint rules, type checks or security checks.
- Change a test's expected result to match the code without asking.
- Add a dependency without asking and saying why it is needed.
- Change files unrelated to the current story.
- Push, merge or open a PR without being asked.
- Use secrets, personal data or client material in code, tests, config or prompts. Test emails use `example.com`.
- Access files outside this repository.
