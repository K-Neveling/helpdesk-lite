# Implementing MCP
*Group: Scale your agents · Builds on the workshop: Understanding Model Context Protocol*

> The workshop covers **what** MCP is. This module is about **building** with it. Build an MCP server so that an agent can work with HelpDesk Lite (or another non-client tool of your choice) through tools and resources you design.

## Why it matters
Connecting agents to real systems is quickly becoming a standard delivery skill. Clients will want agents that can query their ticketing, data or deployment tools safely. Building an MCP server yourself teaches you how to design a good interface for an agent, and how to stop it doing things it shouldn't.

## What done looks like
- A working MCP server in your Weapon of Choice language that exposes at least:
  - **two or three tools**, e.g. `create_ticket`, `list_tickets`, `assign_ticket`
  - **one resource**, e.g. a ticket's details or the status workflow
- The server connected to your coding agent, with a short demo: the agent answers a question or does a task through your tools.
- Tests for the server, and a README section on how to run and connect it.
- A short note (or ADR) on which actions you exposed, which you didn't, and why.

## Key ideas
- **Design for the model, not just for code.** Tool names, descriptions and parameter schemas are what the agent reads to decide what to call. Clear, specific descriptions matter as much as the code.
- **Wrap, don't duplicate.** Your server should call the HelpDesk Lite API (or service layer), not reimplement its rules. The status workflow and validation stay in one place.
- **Tools act, resources inform.** Use resources for read-only context and tools for actions. Each tool you add is a decision about trust.
- **Least privilege.** Start read-only. Add write tools one at a time, and think about whether risky actions (closing, reassigning) should need confirmation.
- **Use an official SDK** for your language, rather than writing the protocol by hand.

## Tips
- Start with a single read-only tool such as `list_tickets`, connect it to your agent and get it working end to end. Then add more.
- Use the MCP Inspector (or your SDK's test tooling) to call tools directly before testing them through an agent.
- Return clear, structured errors from tools. The agent needs to understand *why* something failed, e.g. "can't close: ticket is not resolved".
- Keep tool outputs short. Large outputs fill the agent's context and make its answers worse.
- Let your coding agent help build the server, but write the tool descriptions yourself. That's the part that needs your judgement.

## Watch out for
- Tools that are too broad, e.g. a generic `run_query` or `update_anything`. Narrow, specific tools are safer and easier for the agent to use.
- Secrets or credentials hard-coded in the server or its config.
- Ticket text being passed back to the agent unfiltered. Text inside a ticket could try to instruct the agent (prompt injection).
- Validation done only in the MCP layer and skipped in the API underneath.
- Client data reaching a model through your server. The no-client-material guardrail still applies.

## Questions to ask yourself
- If the agent misread one of my tool descriptions, what's the worst it could do?
- Which actions did I deliberately leave out, and why?
- Could another MCP client (a different AI tool) use my server without changes?
- How would I see or audit what the agent did through my server?

## Go further
- Add MCP prompts, e.g. a "triage the queue" prompt that uses your tools.
- Use your server from a headless agent (see *Headless and Background Agents*) to triage new tickets automatically.
- Review your server against *Security for Agentic Systems*: permissions, injection, secrets.
