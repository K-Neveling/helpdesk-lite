# 02 · Agentic Development Fundamentals

## Why it matters
A coding agent doesn't just complete code: it reads files, makes a plan, runs commands and edits your repo. How well it does this depends on the context you give it, the limits you set and the size of the task. Learning to steer it is the core skill of this course.

## What done looks like
- An agent context file adapted to your project (`CLAUDE.md` for Claude Code, `.github/copilot-instructions.md` for Copilot).
- Your first real entries in the AI log.

## Key ideas
- **Context is the steering wheel.** The agent only knows what's in its context: your context file, the files it reads and your prompt. Gaps in the context lead to guesses in the code.
- **Plan, then act.** Ask for a plan first, review it, then let the agent implement it. Fixing a plan is much cheaper than fixing the code.
- **Small tasks, small diffs.** "Implement US-01" is a good task size. "Build the API" is not.
- **Permissions are a design decision.** Decide which commands and files the agent can use without asking you, and widen that gradually as you learn to trust it.
- **You're the engineer; the agent is a fast, confident junior.** It is often right, sometimes wrong, and always sure of itself.

## Tips
- Keep the context file short and specific: stack, commands for running and testing, folder structure, coding conventions and things the agent must never do. Update it whenever you catch yourself correcting the agent twice for the same thing.
- Point the agent at the actual files, e.g. "read `docs/user-stories.md` US-03 and the OpenAPI contract", rather than describing them.
- When a session gets long and confused, start a fresh one with a short summary. Stale context causes drift.
- Ask "what are you unsure about?" before accepting a plan.

## Watch out for
- Accepting large changes without reading them.
- Context files that turn into essays. The agent gives too much weight to everything in them.
- Vague prompts ("make it better") that produce unpredictable changes.
- The agent claiming something works without running it. Ask it to show you the passing test.

## Questions to ask yourself
- If a new teammate read only my context file, could they work on this repo?
- Did I review a plan before code was written?
- What did the agent get wrong today, and did I record it in my AI log?

## Go further
- Compare the results of the same task with and without a plan step.
- Try a custom command or reusable prompt for a task you repeat, e.g. "add an endpoint from the contract".
