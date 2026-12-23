# ADR 004: Ticket lifecycle rules

- **Status:** Accepted
- **Date:** 2026-12-23
- **Story / area:** US-05, US-07, US-08, US-09

## Context
Several endpoints change a ticket's state, and the stories pull against each other in one place. US-08 lists `resolved` to `closed` as a normal status change, but US-09 says closing needs a resolution.

## Decision
- All lifecycle rules live in one service module. Routes don't contain them.
- **Tickets close only through `POST /tickets/{id}/close`.** Setting the status to `closed` returns 409, so no ticket can close without a resolution.
- **Assigning an `open` ticket moves it to `in_progress`**, as US-07 requires. In any other case the status stays the same.
- Moving a ticket back to `open` keeps its assignee.
- **A ticket can't be resolved without an assignee.** If it loses its assignee while `in_progress`, someone must be assigned first. They carry on from where it was left.
- A `resolved` ticket can't go straight back to `in_progress` in the MVP. US-19 adds that later, with a required reason.
- Closed tickets can't be edited, assigned or unassigned.

The full table of changes is in [`docs/data-model.md`](../data-model.md).

## Alternatives considered
- **Accept a resolution on the status endpoint**: one endpoint fewer, but the body would need different fields for one status.
- **Allow `closed` without a resolution**: matches US-08 literally, but breaks US-09 and the product's main promise.
- **Reassign automatically when a ticket loses its assignee**: quicker, but the app can't know who is on leave or has the right skills. US-20 suggests the least busy agent and the team lead confirms.
- **Put the rules in database triggers**: harder to test, and harder to turn into helpful messages.

## Consequences
- One place to read, test and explain the workflow.
- US-08's `resolved` to `closed` step is tested through `/close`.
- Unassigning leaves the status alone, so an `in_progress` ticket can have no assignee. That follows US-07, and the resolve rule stops the ticket being finished with no owner.

## AI involvement
Claude spotted the clash between US-08 and US-09 and recommended closing only through `/close`. I wanted resolved tickets to be able to go back with a reason, and unowned tickets to be allocated to someone. That led to the resolve rule, US-19 and US-20. Claude drafted this ADR.
