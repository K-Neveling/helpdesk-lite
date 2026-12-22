# Security for Agentic Systems
*Group: Engineer safely · Linked story: US-17 · Related workshop: Agent Security*

## Why it matters
An agent with access to your terminal, repo and tools is a new kind of attack surface. It reads untrusted text (issues, docs, web pages, tool output) and can act on it. Understanding prompt injection, tool permissions and secrets handling is essential before agents go anywhere near client work.

## What done looks like
- A short threat model for your own development setup (`docs/security/agent-threat-model.md`): what your agent can reach, what could go wrong and what you've put in place.
- At least two concrete improvements made in your setup, e.g. tighter agent permissions, a sandbox or dev container, secret scanning, or blocked network access.
- Optionally, US-17 (authentication and roles) built and tested.

## Key ideas
- **Prompt injection:** any text the agent reads can try to give it instructions. Treat issue text, web content, dependency docs and tool output as untrusted.
- **Least privilege:** the agent gets only the commands, files, network access and credentials the task needs.
- **Isolation:** containers and sandboxes limit the damage if the agent does something unexpected.
- **Humans approve the risky actions:** pushing, deploying, deleting and anything involving credentials.

## Tips
- List everything your agent can do without asking you, then remove what it doesn't need.
- Try a safe injection test: put a harmless hidden instruction in a test issue or file and see whether the agent follows it. Record the result in your AI log.
- Keep secrets out of the agent's reach, e.g. not in files it reads or environment variables it can print.
- For US-17, use your framework's standard authentication. Don't let the agent write its own crypto or session handling.

## Watch out for
- Blanket "allow all" permissions turned on to save time.
- Agents installing packages that look legitimate but aren't.
- Third-party MCP servers or plugins you haven't checked.
- Security checks weakened by the agent "to get the build green".

## Questions to ask yourself
- If a malicious instruction got into my agent's context, what could it do?
- Which of my agent's permissions would I be uncomfortable explaining to a client?
- How would I notice if my agent had done something it shouldn't?

## Go further
- Run your agent with network access limited to an allowlist.
- Combine with *Headless and Background Agents*, where these risks matter even more.
