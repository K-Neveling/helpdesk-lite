# ADR 002: PostgreSQL for storage

- **Status:** Accepted
- **Date:** 2026-12-22
- **Story / area:** US-10, data model

## Context
Tickets and agents must survive a restart, and schema changes must be repeatable (US-10). SQLite would meet the brief. The data is relational: tickets belong to agents, and later stories add comments and history.

## Decision
Use PostgreSQL 17, run as a second service in the dev container. Access it with the `pg` driver, parameterised SQL and numbered SQL migration files.

## Alternatives considered
- **SQLite**: simpler, with no second container. It is less like a deployed service, where the database is separate and can be unreachable.
- **An ORM such as Prisma**: less SQL to write, but more generated code and another tool to explain in the demo.

## Consequences
- The database enforces rules such as unique agent emails, valid statuses and references between tables.
- The `503` health check in US-10 can be tested against a database that is really unavailable.
- The dev container differs from the course template, because it now uses Docker Compose.
- CI needs a PostgreSQL service, and tests need their own database (`helpdesk_test`) and clean-up between tests.

## AI involvement
Claude first proposed SQLite for simplicity. I preferred PostgreSQL. Claude set out the trade-offs and drafted this ADR and the container changes.
