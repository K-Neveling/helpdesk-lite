---
description: Plan one user story, then build it hands-off once the plan is approved
argument-hint: US-XX, then any extra instructions
---
The request is: $ARGUMENTS

It starts with a story ID, such as US-12, written as `US-XX` below. Anything after the ID is an extra instruction, not part of a name. Follow `CLAUDE.md`. There is one approval, at the end of part 1.

## Part 1: plan, without editing anything
Read the story in `docs/user-stories.md`, then `docs/openapi.yaml`, `docs/data-model.md`, the ADRs and the related code. Give me a plan I can review in two minutes:

- Files to add or change.
- A table matching every acceptance criterion to at least one named test, error cases included.
- Any contract, migration or dependency change, and why.
- For US-07, US-08, US-09 and US-13: the full table of allowed and rejected status changes, with the status code for each.
- What you are unsure about, with a recommendation for each.

**Stop and wait for my approval.**

## Part 2: build, without stopping
1. Check that the working tree is clean. Create `feature/US-XX` from up-to-date `main`, or continue on it if it exists.
2. Write the tests and check that they fail for the right reason. Commit them on their own: `test(US-XX): ...`.
3. Implement the smallest change that passes. Update `docs/openapi.yaml` if the approved plan says so.
4. Run lint, typecheck, test and build, and fix the cause of any failure.
5. Ask a subagent with fresh context to review the diff against the story, the contract and `CLAUDE.md`. Fix real problems and tell me which comments you rejected.
6. Commit the implementation: `feat(US-XX): ...`. Do not push.

Stop early only if you need an unapproved dependency or contract change, an approved test looks wrong, or the same check still fails after three attempts.

## Part 3: hand over
Write the PR description to `.pr-body.md` (ignored by Git) using `.github/pull_request_template.md`, with `Closes #<issue number>`. Leave the self-review checklist unticked, because I complete it. Then show me:

- The results of lint, typecheck, test and build.
- `git diff --stat main...HEAD`, and whether any test changed after the test commit.
- The three riskiest places to check, with file and line.
- Anything that went wrong and could be worth an entry in `docs/ai-log.md`.
