# 07 · CI, Security and Quality Gates

## Why it matters
Agents produce code quickly, and quality gates are what stop a fast mistake reaching production. CI runs the same checks every time, for everyone, including your agent. The rule that matters most: **the gates stay on.**

## What done looks like
- Green CI on every PR, running tests, linting and a security scan (dependencies and secrets).
- Branch protection, so nothing merges to `main` without passing CI.

## Key ideas
- **Automate what you'd otherwise forget.** If a check matters, it belongs in the pipeline, not on a checklist.
- **Fail fast, fail clearly.** Quick checks such as lint and unit tests run first, and an error should make the fix obvious.
- **Security checks are part of quality.** Vulnerable dependencies and leaked secrets are bugs like any other.
- **Never let the agent weaken a gate.** Turning off a rule, skipping a test or lowering a threshold to get a green build breaks the course guardrails.

## Tips
- Start with a minimal pipeline (install, lint, test) and add checks one at a time.
- Make CI and your local commands match, so "works on my machine" means "works in CI".
- Use GitHub's built-in features where they fit: Dependabot, secret scanning and branch protection.
- When CI fails, read the log yourself before asking the agent to fix it.

## Watch out for
- `# noqa`, `eslint-disable`, `@Ignore`, `--no-verify` or `continue-on-error` appearing in agent diffs. Look for them in every PR.
- Secrets in workflow files. Use GitHub secrets instead.
- Pipelines so slow that people stop waiting for them.
- Security warnings dismissed without a reason.

## Questions to ask yourself
- Could a broken change reach `main` today? How?
- If the agent tried to weaken a check, would I notice?
- What does my pipeline not check that I wish it did?

## Go further
- Add a coverage threshold, set at a level you can justify.
- Add static analysis (SAST) or container scanning.
- See the optional guides [Containerise and Deploy](../optional/containerise-and-deploy.md) and [Security for Agentic Systems](../optional/security-for-agentic-systems.md).
