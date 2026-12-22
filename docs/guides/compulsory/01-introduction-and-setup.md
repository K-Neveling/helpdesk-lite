# 01 · Introduction and Setup

## Why it matters
Every later module builds on the choices you make here: your stack, your AI tool and how much freedom you give it. A setup you understand, and that anyone can rebuild from a clean clone, saves you hours later and gives you a strong opening for your demo.

## What done looks like
- Your repo is created from the template, and the backlog is on your project board (see the [README](../../../README.md)).
- Your stack is chosen: language, framework, database and AI tool.
- Your AI tool is configured and working in the repo, ideally inside a dev container.
- Your first commit is pushed.

## Key ideas
- **Pick a stack you can explain, not the one that sounds best.** You have to defend every line in the demo. Learning something new is fine, but budget time for it.
- **Reproducible beats clever.** If a reviewer can't clone your repo and run it, it doesn't work yet.
- **The agent works inside your environment.** Whatever the agent can reach, it can change, so a dev container gives it a safe space to work in.
- **The guardrails apply from the very first prompt:** no client material, approved tools only and an AI log from day one.

## Tips
- Write down why you chose your stack as soon as you decide. It becomes your first ADR in the Requirements and Design module.
- Start your AI log now, even if it's a single Markdown file. A useful log has the prompt, what came back, and what you kept or rejected and why.
- Get a "hello world" endpoint and one passing test running before you design anything. This tests your whole toolchain early.
- Commit early and often. Small commits make it easy to undo an agent's mistakes.

## Watch out for
- Letting the agent generate a whole project scaffold you don't understand. Generate it, then read it, then delete what you don't need.
- Secrets, tokens or `.env` files ending up in Git. Add a `.gitignore` before your first commit.
- Spending most of the day setting up tools. Good enough and working beats perfect and unfinished.

## Questions to ask yourself
- Could a colleague clone this repo and run it using only the README?
- What can my agent do without asking me, and am I comfortable with that?
- Why this stack, in one sentence?

## Go further
- Write a `Makefile` or a task runner with `run`, `test` and `lint` targets. Your agent can use these too.
- Pin your tool and dependency versions.
