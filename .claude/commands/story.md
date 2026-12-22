---
description: Work one user story through plan, failing tests, build and self-check
argument-hint: US-XX
---
Work on story $ARGUMENTS, following `CLAUDE.md`.

1. Read the story in `docs/user-stories.md`, then `docs/openapi.yaml`, `docs/data-model.md`, the ADRs and any related code.
2. Check that the working tree is clean and that we are on `feature/$ARGUMENTS`. If not, propose the git commands.
3. Give me a short plan: files to change, a test for each acceptance criterion, any contract change, any new dependency, and what you are unsure about. **Stop and wait for my approval.**
4. Write the tests and run them to show they fail for the right reason. **Stop and wait for my approval.**
5. Implement until the tests pass, without changing them. Run test, lint and typecheck, and show the results.
6. Review your own diff against the acceptance criteria and the contract. List the riskiest lines and anything I should check by hand.
7. Draft a PR description using `.github/pull_request_template.md`. Leave the self-review checklist unticked, because I complete it.
