# 04 · Building Features with an Agent

## Why it matters
This is where most of the code gets written, and where it's easiest to stop paying attention. A steady loop of one story, a plan, a small change, a review and a merge keeps quality high and keeps mistakes easy to undo.

## What done looks like
- The must-have stories are merged through small PRs, one story per branch.
- Each PR is linked to its issue (`Closes #n`), so the board stays up to date.

## Key ideas
- **One story, one branch, one PR.** It keeps changes reviewable and makes your history a record of the work.
- **The plan-then-implement loop.** Agree the approach, let the agent build it, review the diff, then adjust or accept.
- **Review the diff, not the description.** What the agent says it did and what it actually changed can differ.
- **Know when to take over.** If you've corrected the agent three times on the same thing, write it yourself or rethink the task.

## Tips
- Start each story by pointing the agent at the story, the contract and any related code, and ask it for a plan.
- Keep PRs small. Over a few hundred lines usually means the story should have been split.
- Write the PR description yourself, or at least edit it: what changed, why, and how you tested it.
- Use your board: move the card when you start, and let the merge move it to Done.
- Adding your own features is encouraged. Put each one through the same loop: story, branch, PR.

## Watch out for
- "While I was there" changes: the agent reformats or refactors unrelated files. Reject them or move them to a separate PR.
- New dependencies you didn't ask for. Check every addition.
- Code that passes but doesn't match the contract (field names, status codes).
- Long sessions that drift. Start fresh for each story.

## Questions to ask yourself
- Could I explain every line in this PR during my demo?
- Does this PR do one thing?
- What would I check if a teammate had written this?

## Go further
- Write a reusable prompt or command for your story workflow.
- Track in your AI log how often you accept, edit or reject agent output.
