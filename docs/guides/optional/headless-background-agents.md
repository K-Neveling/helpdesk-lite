# Headless and Background Agents
*Group: Scale your agents*

## Why it matters
Agents don't need an IDE or a person watching. Run from a script, a schedule or CI, they can triage issues, review PRs or fix lint failures automatically. That's powerful, and it's also where weak guardrails cause the most damage, because nobody is watching each step.

## What done looks like
- At least one agent task that runs without an IDE, from a script or a GitHub Actions workflow.
- Clear limits on what it may do, written down in the repo.
- An AI log entry on how well it worked and what you had to restrict.

## Key ideas
- **Same agent, no human in the loop.** Most coding agents have a non-interactive mode (for example `claude -p` for Claude Code). The difference is who approves each action: nobody does.
- **Least privilege.** Give a headless agent only the tools, files and tokens the task needs, and nothing that can merge or deploy.
- **Output as a proposal.** A background agent should open a PR or leave a comment, never push straight to `main`.
- **Repeatable and logged.** A headless run should give similar results every time, and leave a record you can audit.

## Tips
- Good first tasks: an agent that reviews each PR and comments on it against your self-review checklist, or one that writes a summary of the backlog.
- Start with read-only tasks, and add write access one step at a time.
- Keep the prompt in a file in the repo, so it's versioned and reviewable like code.
- Set limits on run time, turns and cost.

## Watch out for
- API keys in workflow files. Use repository secrets.
- Workflows triggered by outside contributors running an agent with your credentials.
- Text in issues or PRs that tries to give the agent instructions (prompt injection).
- Agent comments on every PR becoming noise that nobody reads.

## Questions to ask yourself
- What is the worst thing this agent could do with the permissions it has?
- How would I know if it started giving bad results?
- Would I trust its output without reading it? Should I?

## Go further
- Have a background agent pick up issues labelled `agent-ready` and open draft PRs.
- Combine with *Evaluating Agent Performance* to measure how good its output is.
