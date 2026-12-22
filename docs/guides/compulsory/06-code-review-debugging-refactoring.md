# 06 · Code Review, Debugging and Refactoring

## Why it matters
With an agent, you spend more time reading code than writing it. Reviewing unfamiliar code, finding the real cause of a bug and improving structure safely are what separate an engineer from someone who just prompts.

## What done looks like
- A recorded self-review on at least two PRs: your review comments on the PR, and the changes you made because of them.
- At least one refactor PR that improves structure without changing behaviour.

## Key ideas
- **Read for intent, then for detail.** First ask whether this solves the story, then whether it's correct, then whether it's clear.
- **Debug with evidence, not guesses.** Reproduce the bug, form a hypothesis, test it, then fix it. The same applies when the agent debugs.
- **Refactor under green tests.** Tests passing before and after is what makes a refactor safe.
- **AI-generated code needs more review, not less.** It looks clean and confident even when it's wrong.

## Tips
- Review your own PR as if someone else wrote it. Take a break first, then read the diff on GitHub rather than in your editor.
- Try to explain each change in your own words. Where you can't, leave yourself a comment and resolve it before merging.
- Ask the agent for a second review, but you decide which of its comments to act on, and why.
- Ask the agent to explain unfamiliar code, then check its explanation against the code.
- When debugging with an agent, give it the failing test or exact error and ask for possible causes before you ask for a fix.
- Refactor in small, separate commits so the history shows each step.

## Watch out for
- Merging your own PRs without reading them, just because no one else is reviewing.
- The agent "fixing" the symptom, e.g. catching and hiding an exception, instead of the cause.
- Refactors mixed in with behaviour changes in the same PR.
- Duplicated logic across endpoints, which agents often produce. It's a good place to start refactoring.

## Questions to ask yourself
- What's the riskiest line in this PR, and was it tested?
- Do I know why the bug happened, or only that it's gone?
- Is the code easier to change after my refactor than before?

## Go further
- Review an older PR of your own as if someone else wrote it.
- Compare your own review comments with the agent's. What did each of you catch that the other missed?
