# Evaluating Agent Performance
*Group: Scale your agents*

## Why it matters
"The agent seems good" isn't evidence. Clients increasingly ask how well AI-assisted delivery works and what it costs. Measuring the quality, cost and failure modes of agent output turns your impressions into data, and helps you choose tools, models and prompts on purpose.

## What done looks like
- A small, repeatable evaluation: the same tasks given to the agent under at least two setups, e.g. two models, with and without a context file, or two prompting styles.
- A short write-up (`docs/agent-evaluation.md`) with what you measured, the results and what you'd change.

## Key ideas
- **Define "good" before you measure.** Tests passing, contract matched, lines changed, rework needed, time and cost.
- **Use tasks you can check automatically.** Your acceptance-criteria tests are a ready-made scoring system.
- **Run it more than once.** Agent output varies, so one run is an anecdote.
- **Failure modes matter more than averages.** How it fails (wrong file, weakened test, made-up API) tells you where to add guardrails.

## Tips
- Use a story you've already built: reset a branch to before it, and let each setup try to build it again.
- Record tokens or cost and the time taken where your tool shows them.
- Your AI log is a source of failure examples. Group them by type.
- Keep the evaluation small: three tasks, two setups and three runs each is plenty.

## Watch out for
- Measuring only what's easy, e.g. "did it compile", instead of what matters.
- Comparing setups on different tasks.
- Drawing big conclusions from tiny samples. Be honest about uncertainty.

## Questions to ask yourself
- What would change my choice of tool or model?
- Which failure would be most expensive on a client project, and how often did it happen?
- Could someone else rerun my evaluation and get similar results?

## Go further
- Automate the evaluation as a script, and combine it with *Headless and Background Agents*.
- Compare the cost per merged story across setups.
