# Parallel and Multi-Agent Workflows
*Group: Scale your agents*

## Why it matters
One agent working on one task leaves a lot of waiting time. Running several agents at once, each on its own branch, can multiply what you deliver, but only if you can still review everything that comes back. This module is about scaling your output without losing control of it.

## What done looks like
- At least two stories built in parallel by separate agents, each in its own branch or worktree, merged through separate PRs.
- An AI log entry comparing parallel and sequential work: time saved, problems hit, review effort.

## Key ideas
- **Isolation first.** Each agent needs its own working copy, such as a `git worktree` or a separate clone, so they don't overwrite each other.
- **Pick independent tasks.** Stories that touch different files run well in parallel. Stories that share a model or a migration will conflict.
- **Review is the bottleneck.** Three agents produce three diffs to read. Your review capacity sets the real limit.
- **One coordinator, many workers.** You, or a lead agent, split the work and bring it back together. The worker agents shouldn't decide the plan.

## Tips
- Try `git worktree add ../helpdesk-us12 -b us-12-comments` to give each agent its own folder.
- Make sure the contract and data model are settled before you go parallel. Shared decisions made separately cause the worst conflicts.
- Stagger the merges: merge one PR, rebase the next, rerun the tests.
- Good pairs to run together: US-12 (comments) with US-14 (search), or US-06 (agents) with US-11 (errors).

## Watch out for
- Two agents both "fixing" the same shared file in different ways.
- Migration conflicts: two branches each adding a schema change.
- Reviewing in a hurry because the work piled up.

## Questions to ask yourself
- Did running in parallel actually save time once review and merging are counted?
- Which stories were truly independent, and how could I have known in advance?
- Did I review each PR as carefully as I would a single one?

## Go further
- Try a lead agent that splits a story into sub-tasks and hands them to sub-agents.
- Combine with *Headless and Background Agents* to run the workers unattended.
