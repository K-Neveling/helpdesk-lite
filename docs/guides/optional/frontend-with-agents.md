# Frontend with Agents
*Group: Build more · Linked story: US-18*

## Why it matters
Agents are quick at producing UI, and UI is where "looks right" and "is right" differ most. Accessibility, error states and loading states are easy to skip. Building a frontend on your own API also tests how good that API really is.

## What done looks like
- A web UI on top of your HelpDesk Lite API that covers at least the US-18 acceptance criteria: a queue page, a ticket page, and validation errors shown next to the right fields.
- At least one end-to-end test, from raising a ticket to closing it.

## Key ideas
- **The API contract is your boundary.** The UI uses the API like any other client. If the UI needs a workaround, the contract probably needs a change.
- **Design states, not just screens:** loading, empty, error and success for every view.
- **Accessibility from the start.** Labels, keyboard navigation and contrast are cheap to add early and expensive to retrofit.
- **Pick the simplest stack that does the job.** Server-rendered pages are a valid choice.

## Tips
- Sketch the two or three screens before prompting, even on paper, and give the agent the sketch or a description of it.
- Generate a typed API client from your OpenAPI file rather than writing fetch calls by hand.
- Ask the agent to check its own UI for accessibility issues, then check them yourself with the browser's tools.
- Keep components small, and review them like any other code.

## Watch out for
- The agent inventing API fields or endpoints that don't exist.
- Large generated CSS or component libraries you didn't ask for.
- Errors that are swallowed silently and never shown to the user.
- Business rules repeated in the UI that drift from the API.

## Questions to ask yourself
- Can I use the whole flow with only the keyboard?
- What happens on a slow network, or when the API returns 409?
- Did building the UI show any gaps in my API?

## Go further
- Add a filter and search UI for US-04 and US-14.
- Combine with *Containerise and Deploy* so the UI and API run together.
