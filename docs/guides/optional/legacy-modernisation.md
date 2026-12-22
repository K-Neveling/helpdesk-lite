# Legacy Modernisation with Agents
*Group: Engineer safely*

## Why it matters
Much client work isn't building new things but understanding and changing old ones. Agents are good at reading large unfamiliar codebases and suggesting migrations. They're also confident about code they don't really understand. The safe approach is to understand first, add tests, then change.

## What done looks like
- An old codebase, **not client code**, that you've documented, covered with characterisation tests and partly migrated, e.g. upgraded a framework, moved to a new language version or replaced a dependency.
- A short write-up in the repo of what you found, what you changed and how you showed behaviour didn't change.

**What codebase?** Use an older open-source project, one of your own old scripts or tools, or an earlier version of something non-client from your practice. HelpDesk Lite is too new to count as legacy.

## Key ideas
- **Understand before changing.** Ask the agent to map the code (entry points, data flow, dependencies) and check the map against the code.
- **Characterisation tests first.** Capture what the code *currently does*, bugs included, so you can tell if the migration changes it.
- **Small steps, each one green.** Migrate in increments with the tests passing after each step, not in one big rewrite.
- **Record the strategy.** An ADR on how you're migrating (big-bang, strangler pattern, side-by-side) is part of the work.

## Tips
- Start with "explain this repo to a new joiner", then ask follow-up questions about the parts that seem off.
- Ask the agent to list the risky areas: global state, hidden side effects, untested paths.
- Use the agent to write characterisation tests, then check they really pin the current behaviour.
- Commit after every successful step.

## Watch out for
- The agent "improving" behaviour during a migration. Change structure or behaviour, never both at once.
- Summaries that sound right but are wrong about how the code works.
- Upgrades that pass the tests because the tests don't cover the changed area.

## Questions to ask yourself
- How do I know the behaviour didn't change?
- What did the agent misunderstand about the old code, and how did I find out?
- Could I hand this migration to someone else halfway through?

## Go further
- Try a strangler-pattern migration: route one endpoint to the new code and leave the rest on the old.
- Combine with *LLM Wiki* to keep documentation of the old system up to date as you go.
