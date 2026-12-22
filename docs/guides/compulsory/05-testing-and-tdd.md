# 05 · Testing and TDD

## Why it matters
Tests are how you know the agent's code does what the story says, and how you stop it quietly breaking something later. Agents write tests easily, but they often write weak ones. Learning to tell the two apart is one of the most valuable skills in this course.

## What done looks like
- There are tests for every must-have story, and all of them pass.
- There's a mix of unit tests (logic such as status transitions) and integration tests (API to database).

## Key ideas
- **Tests come from the acceptance criteria.** Each given/when/then is a test. The stories were written with this in mind.
- **Write the test before the agent writes the code.** A failing test is the clearest instruction you can give an agent.
- **Test behaviour, not implementation.** Check what the API returns, not which private function was called.
- **A test that can't fail is worse than no test,** because it gives you false confidence.

## Tips
- Try this loop: you, or the agent at your direction, write the failing tests from the criteria. Review them. Then ask the agent to make them pass without changing the tests.
- Break the code on purpose, e.g. allow `open → closed`, and check that a test fails. If none does, your tests are missing something.
- Test the unhappy paths: 400, 404 and 409 are in the criteria for a reason.
- Keep the tests fast and isolated, so each test sets up and cleans up its own data.

## Watch out for
- Tests that copy the implementation's logic, so they pass whether the code is right or not.
- Over-mocking, until the test only checks the mocks.
- The agent "fixing" a failing test by changing what the test expects. Always look at test diffs.
- Snapshot or "assert true" tests that prove nothing.

## Questions to ask yourself
- If I deleted this function's body, which test would fail?
- Does every acceptance criterion have at least one test?
- Did I read every test the agent wrote?

## Go further
- Try mutation testing on one module to find weak tests.
- Add a contract test that checks responses against your OpenAPI file.
