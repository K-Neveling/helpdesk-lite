# HelpDesk Lite – Product Brief

## The problem
Small teams handle support requests through email and chat. Requests get lost, nobody knows who is dealing with what, and fixes aren't recorded, so the same problems get solved twice.

## The product
HelpDesk Lite is a small, API-first support-ticket service. People raise tickets, a support team works them through a simple workflow, and every ticket ends with a recorded resolution.

## Who uses it
| User | What they need |
|------|----------------|
| **Requester** | Raise a ticket, follow its progress, add details, reopen it if the problem comes back |
| **Support agent** | See the queue, pick up work, update status, close tickets with a resolution |
| **Team lead** | Manage the team, assign tickets, see what's stuck and why |

## MVP scope (must-have stories US-01 to US-11)
- Create, view, list, filter and update tickets
- Manage support agents and assign tickets to them
- A status workflow: `open → in_progress → resolved → closed`
- Persistent storage, a health check and consistent error responses
- Tested and running in CI

## Out of scope for the MVP
Email notifications, SLAs, multiple teams or tenants, reporting dashboards, and anything stack-specific. Several of these make good extra features once the MVP is done, and the backlog is yours to extend.

## What success looks like
- A requester can raise a ticket and see it through to a recorded resolution.
- Every must-have story works end to end through the API, with tests passing in CI.
- Someone new can clone the repo, run it and understand the design from the README and ADRs.

## Starting material in this repo
| File | Status |
|------|--------|
| `docs/user-stories.md` | Complete backlog (18 stories) |
| `docs/openapi.yaml` | **Very incomplete draft.** You extend and change it. |
| `docs/data-model.md` | **Very incomplete draft.** You extend and change it. |
| `docs/agent-context-sample.md` | Sample to adapt into your own context file |

The drafts are a starting point, not a specification. Where you disagree with them or need to fill a gap, make the decision and record it in an ADR (`docs/adr/`).
