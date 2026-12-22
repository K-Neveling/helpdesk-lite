# 03 · Requirements and Design

## Why it matters
Agents are good at writing code and poor at deciding what to build. You start HelpDesk Lite from a spec, not from existing code, so the thinking is yours: breaking stories into tasks, shaping the data and agreeing the API before anything is built. Good design up front is what keeps agent output consistent.

## What done looks like
- The draft contract (`docs/openapi.yaml`) is extended to cover at least the must-have stories, and changed wherever you disagree with it.
- The draft data model (`docs/data-model.md`) is filled in, and its open design questions are answered.
- ADRs 001–003 are recorded (template: `docs/adr/000-template.md`), e.g. stack choice, persistence and error format.
- Your first endpoint is working against the contract.

> The drafts are **very incomplete on purpose**. Look for `DESIGN DECISION` and `TODO` comments in the contract, and the "Open design questions" in the data model. Those gaps are where your design work happens.

## Key ideas
- **API-first.** The contract is the agreement between your design and the agent's code. Once it exists, "does it match the contract?" is something you can test.
- **Stories become tasks.** Break each story into small pieces you can verify. The acceptance criteria are already your test cases.
- **Model the domain before the database.** Tickets, agents, statuses and the rules that connect them matter more than table names.
- **Record decisions, not just results.** An ADR answers "why did we do it this way?" for your future self and for the panel.

## Tips
- Use the agent as a sparring partner, not an author: "Here's my data model; what edge cases in the stories does it not handle?"
- Draw the ticket status workflow (US-08) before you code it. Most of the bugs hide in the transitions.
- Keep ADRs short: context, decision and consequences, half a page at most.
- **The backlog is yours to extend.** You're free to add features beyond the 18 stories. Write them as new stories using the issue form, with acceptance criteria, before you build them.

## Watch out for
- Letting the agent design the contract and the code at the same time. Separate the two.
- Over-engineering: microservices, event buses or CQRS for a small ticket app. Simple and well-reasoned wins.
- Contract drift: the code changes but the OpenAPI file doesn't.

## Questions to ask yourself
- Can I explain every status transition and why it's allowed or not?
- Which of my decisions would I make differently with ten times the users, and does that matter now?
- Does my contract cover the error cases, not just the happy path?

## Go further
- Validate requests against the OpenAPI contract automatically, or generate types from it.
- Write a short ADR for a decision you rejected, explaining why.
