# LLM Wiki
*Group: Engineer safely · Related workshop: Wiki LLM*

## Why it matters
Documentation goes out of date the moment code changes, and knowledge gaps are a real delivery risk when people move between projects. An agent-maintained wiki keeps the docs in step with the code by updating them as part of the workflow, and makes them searchable so the answers are easy to find.

## What done looks like
- A docs site for HelpDesk Lite, generated or updated by an agent, covering at least the architecture, API usage, how to run and test it, and the key decisions (linking your ADRs).
- A repeatable way to update it, e.g. a script, a prompt file or a CI step that refreshes the docs when code changes.
- Optionally, a way to ask questions across the docs, which uses retrieval as in the *RAG* module.

## Key ideas
- **Docs as code.** The wiki lives in the repo, is reviewed in PRs and is built by CI.
- **Generated but reviewed.** The agent writes drafts, and you check them against the code like any other output.
- **Sources of truth.** Generate from what already exists (the OpenAPI contract, ADRs, tests and code) instead of describing things from scratch.
- **Write for the reader.** A new joiner, an operator and an API consumer each need different pages.

## Tips
- Use a simple static site tool, e.g. MkDocs or Docusaurus, or even well-linked Markdown on GitHub.
- Keep the update prompt in the repo, e.g. "update the docs for changes in this diff", and run it as part of each PR.
- Generate the API reference from `openapi.yaml` rather than writing it by hand.
- Add a "last checked against code" note to pages, so readers know how fresh they are.

## Watch out for
- Confident documentation of features that don't exist. Check every claim.
- Docs that repeat the code line by line instead of explaining why.
- Generated pages nobody reviews, which slowly fill with errors.

## Questions to ask yourself
- Could a new joiner run and change HelpDesk Lite using only the wiki?
- What happens to the docs when I merge a PR that changes behaviour?
- Which page would be most dangerous if it were wrong?

## Go further
- Add a check in CI that flags PRs which change the API without updating the docs.
- Combine with *RAG* for questions and answers across the wiki.
