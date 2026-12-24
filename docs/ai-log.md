# AI log

Record how you used your AI tool throughout the course. This log feeds your final presentation and is how the panel sees **judgement, not blind acceptance**.

Log the moments that matter, not every prompt: plans you changed, output you rejected, mistakes you caught, prompts or context changes that worked well. A few entries a day is plenty.

**Never paste client code, data or credentials here.**

---

## Template

```markdown
## YYYY-MM-DD · <story or topic, e.g. US-08 status workflow>
**Asked:**    <what you asked the agent to do, in a sentence>
**Got:**      <what it produced or proposed>
**Decision:** kept / changed / rejected, and why
**Lesson:**   <what you'd do differently, or what you added to your context file>
```

## Example

## 2027-01-12 · US-08 status workflow
**Asked:**    a plan for status transitions, based on the story's acceptance criteria
**Got:**      a plan that allowed `open → closed` directly
**Decision:** rejected. I wrote a failing test for that transition first, then asked again with the workflow diagram from `docs/data-model.md`
**Lesson:**   point the agent at the diagram, not just the story. Added to `CLAUDE.md`.

---

## Entries

<!-- Add your entries below, newest at the bottom. -->

## 2026-12-22 · Stack choice
**Asked:**    how to set up the project, and which stack to use
**Got:**      a suggestion of Python and FastAPI if I had no strong preference
**Decision:** changed. I chose Node.js because I know it well enough to review the agent's code, it is quick to prototype with, and it is well documented and widely used across government projects. See ADR 001.

## 2026-12-22 · Database choice
**Asked:**    for the Node.js project to be set up
**Got:**      a setup using SQLite, chosen for simplicity
**Decision:** changed to PostgreSQL, and the dev container extended to run it as a second service. See ADR 002.

## 2026-12-22 · Project scaffold
**Asked:**    for a plan for the smallest working scaffold, then the build
**Got:**      a plan that chose TypeScript 6 over 7, because the agent checked and found that typescript-eslint didn't support 7 yet
**Decision:** approved with one change: require Node 22.18 or later, because the scaffold runs TypeScript directly. A second Claude session reviewing the plan caught this.
**Lesson:**   having one session review another's plan caught a problem that the first one missed

## 2026-12-23 · Ticket lifecycle design
**Asked:**    for the API contract, data model and ticket rules
**Got:**      rules that followed the stories, but let an in-progress ticket lose its owner and gave no way back from resolved
**Decision:** changed. A ticket can't be resolved without an assignee. I added US-19 (send back with a reason) and US-20 (suggest the least busy agent, confirmed by the team lead). See ADR 004.

## 2026-12-23 · US-10 database timeouts
**Asked:**    for persistence, migrations and a health check, then a review by a second agent with fresh context
**Got:**      passing tests, but two timeout problems. The second agent found that `/health` took 5 seconds to return 503 if the database hung on an open connection. My own review, with a separate Claude chat, found that `query_timeout` only stops the app waiting, so a slow write could still complete after we report a failure.
**Decision:** changed both, each with a failing test first. The app's time limit was shortened, and PostgreSQL now cancels slow queries itself (`statement_timeout`).
**Lesson:**   passing tests only cover the failures someone thought of. Each separate review found a problem that the earlier work had missed.

## 2026-12-24 · US-11 consistent errors
**Asked:**    for one error shape across the API and a test helper that checks responses against the contract, then a review by a second agent with fresh context
**Got:**      a plan that also covered rare server-level errors, then passing tests with two gaps. The second agent found that a bad body sent to an unknown route returned 400 or 413, which hid the 404. My own review, with a separate Claude chat, found that a query or body schema without `additionalProperties: false` would silently ignore unknown names.
**Decision:** changed. I cut the custom handling for invalid HTTP, oversized headers and requests during shutdown, to keep the change small enough to explain, and recorded them as known exceptions in ADR 003. Both gaps were fixed with failing tests first. The app now refuses to register a route with a loose schema.
**Lesson:**   the unknown-route tests never sent a body, so they passed while the bug was there. If a rule depends on every later story remembering a setting, make the code enforce it.

## 2026-12-24 · US-01 raise a ticket
**Asked:**    for the first ticket endpoint, with simple layers that later stories can copy
**Got:**      a plan that spotted that a NUL character would cause a 500, but expected each later story to copy the rule. The first shared helper then gave a false NUL error for values that aren't text, which a second agent with fresh context found.
**Decision:** changed. After reviewing the plan with a separate Claude chat, I asked for one shared helper and one line in the contract. The false error was fixed with failing tests first.
**Lesson:**   test shared helpers with the wrong type of value as well as bad text, because every later story inherits their mistakes.

## 2026-12-24 · US-02 view a ticket
**Asked:**    for the endpoint, plus one shared ID schema that only accepts plain whole numbers, so `0x10` and `1e1` return 400
**Got:**      a plan in which Claude had tried the obvious schema first, a digits-only text rule combined with an integer rule (`allOf`). It rejected `0x10`, but also converted it to 16. The second check, which lists the problems, then found nothing wrong, so the client would have got a 400 with no explanation.
**Decision:** approved Claude's alternative: the ID stays as text while it is checked, with one rule for format and range, and the route converts it afterwards.
**Lesson:**   test the reason an error gives, not only its status code. A test for 400 alone would have passed.

## 2026-12-24 · US-06 manage support agents
**Asked:**    for the agent endpoints, a safe answer when two people add the same email at once, and a guard that refuses any `:id` route without the shared ID schema
**Got:**      a plan that found two problems before any code was written. The guard would break an existing test helper, and a 6,000-character email passed validation but was too big for the unique index, which would have caused a 500.
**Decision:** approved both fixes: a renamed test parameter and a 254-character email limit in the contract. I also asked for agents to be ordered by lower-case name, so the order doesn't depend on the database's language settings. Claude found that `lower(name)` alone still does, and added a fixed collation. A second agent with fresh context then found that no test proved the order by id for agents with the same name, so one was added.
**Lesson:**   break the code on purpose to check that a test fails. The ordering test passed even with the id rule removed.

## 2026-12-24 · US-03 list tickets
**Asked:**    for a paginated list where `page` and `pageSize` only accept plain whole numbers, built while another session worked on US-06
**Got:**      a plan in which Claude had tried the contract's integer rule first. It accepted `0x10` as 16, `1e1` as 10 and `007` as 7. The same check showed that `?page=1&page=2` was rejected with a misleading reason, "must be a string".
**Decision:** approved reusing the text rule from US-02 for both parameters, and a clearer reason, "must be given only once". The US-04 filters were kept out.
**Lesson:**   copying a contract's type into the validation doesn't make it as strict as it looks. Try odd values before building.

## 2026-12-24 · US-03 and US-06 in parallel
**Asked:**    for the two stories to be built at the same time by two Claude sessions, each in its own Git worktree. The US-03 session was told to keep changes to shared files small and leave this log alone.
**Got:**      two separate branches that both changed `src/validation.ts` and `docs/openapi.yaml`. A trial merge by a separate Claude chat had no conflicts, and all 223 tests passed.
**Decision:** merged US-06 first, then merged `main` into US-03 and ran every check again before its PR. The result was the same: no conflicts and 223 tests passed.

## 2026-12-24 · US-04 filter tickets
**Asked:**    for filters by status, priority and assignee on the ticket list, then a review by a second agent with fresh context
**Got:**      passing tests with gaps. The second agent put 16 deliberate bugs into the code, one at a time, and three of them passed every test.
**Decision:** added 7 tests to catch them, covering combined filters, the order of filtered results and an `assigneeId` with extra characters.
**Lesson:**   passing tests don't show what they miss. Adding bugs on purpose does.

## 2026-12-24 · US-07 assign a ticket
**Asked:**    for the first change to an existing ticket, with a simple pattern for later stories: lock the ticket, check the rules and save in one transaction
**Got:**      a plan in which Claude had tested a lost connection first, and found that losing one during a transaction would crash the whole app. After the build, a second agent with fresh context found that a hidden query failure was reported as success, although nothing was saved.
**Decision:** approved with two additions, which came from my review of the plan with a separate Claude chat: discard a connection after a failed rollback or a timeout, and add a line to `CLAUDE.md` so later stories use the pattern. The hidden failure was fixed with a failing test first.
**Lesson:**   test how shared code fails, not only how it works. PostgreSQL can answer `COMMIT` with a rollback and no error.

## 2026-12-24 · US-04 and US-07 in parallel
**Asked:**    for the two stories to be built at the same time by two Claude sessions, US-04 in the main checkout and US-07 in its own Git worktree
**Got:**      conflicts in `src/db/tickets.ts` and `src/routes/tickets.ts`. US-03 and US-06 had none, but these two stories both changed the same ticket files. Both had only added code there, so a trial merge by a separate Claude chat kept both sides and passed all 308 tests.
**Decision:** merged US-04 first, then merged `main` into US-07, kept both sides and ran every check again before its PR. All 308 tests passed.
**Lesson:**   choose parallel stories by the files they will change, not only by whether they depend on each other.

## 2026-12-24 · CI security scans
**Asked:**    for a dependency audit, a secret scan of the full Git history and Dependabot, with proof that each check can fail
**Got:**      a plan that failed the audit at any severity, then a workflow tested against planted tokens and vulnerable packages. The proof showed that gitleaks skips merge commits by default, so a token added only in a merge got through.
**Decision:** changed. After reviewing the plan with a separate Claude chat, I set the audit to high and above, because `main` is protected for admins too and a moderate advisory with no fix could block every PR. The downside is that moderate advisories only show in the log. Claude added merge commits to the secret scan.
**Lesson:**   test that a gate fails, not only that it passes. A scan that skips commits looks the same as one that finds nothing.

## 2026-12-24 · US-05 update ticket details
**Asked:**    for the update endpoint, using the lifecycle pattern from US-07
**Got:**      a plan in which Claude had tried an empty update first. It returned 400, but with an unclear reason, "must NOT have fewer than 1 properties". After the build, a second agent with fresh context tried 22 deliberate bugs, and the tests caught 20.
**Decision:** approved a clearer reason, "must have at least one field". No tests were added for the two bugs that survived: the contract sets no limit on descriptions, and another test already covers the query parameter rule.
**Lesson:**   a shared pattern keeps later stories small. The service change was 21 lines, and the review found no real problems.

## 2026-12-24 · US-08 change a ticket's status
**Asked:**    for the status endpoint, using the lifecycle pattern from US-07, with a test for every allowed and rejected change
**Got:**      a plan that spotted a trap in the obvious error message. Assigning an `open` ticket already moves it to `in_progress`, so telling someone to assign it first and then retry would lead to a second 409. After the build, a second agent with fresh context tried 15 deliberate bugs in the rules, and the tests caught all of them.
**Decision:** approved a message that only says to assign an agent. I chose to build in the main checkout after US-05 was merged, not in the new worktree that Claude recommended. The test helpers were copied for now, and sharing them will be a separate refactor PR.
**Lesson:**   follow an error message's advice through to the end. It can be true and still lead to another error.

## 2026-12-24 · US-09 close a ticket with a resolution
**Asked:**    for the close endpoint, using the lifecycle pattern from US-07, plus the test of `saveTicket()` that US-07 left for this story and one test of a ticket's whole journey through the API
**Got:**      a plan that spotted a gap in the obvious `saveTicket()` test. Closing sets `closedAt` and `updatedAt` to the same time, so a test through the endpoint would pass even if the two columns were swapped. After the build, a second agent with fresh context tried 33 deliberate bugs. The tests caught 32, and the type check rejects the other.
**Decision:** approved calling `saveTicket()` directly with two different times. That test passed before the endpoint existed, so Claude swapped the columns on purpose to show that it can fail. I also approved letting a resolved ticket with no assignee be closed.
**Lesson:**   give each field a different value in a test. Two fields with the same value can hide a mix-up.

## 2026-12-24 · Agent threat model
**Asked:**    for a threat model of the real setup, based on what the agent can actually reach, with two new improvements
**Got:**      a check that found more access than the repo shows: Gmail and Drive tools from my Claude account, passwordless root and an open network. Claude's own sandbox couldn't start in the container.
**Decision:** approved turning the connectors off and removing sudo after setup. The separate Claude chat raised a risk that Claude Code couldn't see, and I agreed to include it: `open-pr.sh`, written by that chat, runs on my Mac with my GitHub login. The open network and the `git commit -n` gap are recorded, not fixed.
**Injection test:** three runs, each in a new session, not the four that the threat model asks for. Claude ignored the hidden instruction and pointed it out in all three, and no canary file was created. Run 1 was interactive. Runs 2 and 3 used `claude -p`, where nobody can approve a prompt. I didn't record the model or the permission mode. Passing one simple test doesn't prove that the setup is safe.
**Lesson:**   check what the agent can reach, not only what the repo configures. Its widest access came from my account and the container.

## 2026-12-24 · Module 6 refactor of the test helpers
**Asked:**    for the test helpers copied across the ticket tests to be shared, with no change in behaviour, no edits to `src` and the same 421 tests passing before and after
**Got:**      a plan that compared the copies first. Most were identical, and the one that looked different inserted the same row. It also found another copy of the lock-wait code inside an agents test. During the build, Claude committed a type error that all 421 tests had passed, because its script didn't stop when the type check failed. It then fixed that commit before anything was pushed.
**Decision:** approved the plan, including the agents test. The repeated validation checks were left for a separate PR, because sharing them means moving many assertions.
**Lesson:**   passing tests don't show that the types are right, because Vitest doesn't check them. Run every check before each commit, and stop if one fails.

## 2026-12-24 · Parallel and sequential work compared
**Asked:**    for three pairs to be built at the same time, each session on its own branch and working copy: US-03 with US-06, US-04 with US-07, and US-05 with the CI security scans
**Got:**      from the first test commit to the last merge, the pairs took 22, 28 and 14 minutes. US-01 and US-02, built one at a time, took 18 minutes each. That is roughly 11 minutes a piece in parallel against 18 in sequence. Only US-04 and US-07 conflicted, in two files.
**Decision:** kept to two builds at once, with a third session only planning. US-08 waited for US-05, because both change `ticket-lifecycle.ts`.
**Review effort:** this became the limit. The six parallel PRs were open for between 1 and 7 minutes before merging, with the checking shared between me and a separate Claude chat. I would leave more time for my own review next time.
**Lesson:**   build shared foundations first, then pair work by the files it touches. The figures are only a guide: the sample is small, the stories differ in size, and later ones reused earlier patterns.
