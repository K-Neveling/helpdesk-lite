# RAG (Retrieval-Augmented Generation)
*Group: Build more*

## Why it matters
Your ticket history is a knowledge base: most problems have been solved before. RAG lets a model answer questions by first searching your own data, then responding based on what it found. It's one of the most common AI features clients ask for, and one of the easiest to get subtly wrong.

## What done looks like
- An endpoint, e.g. `POST /tickets/{id}/suggestions` or `GET /answers?q=`, that finds similar past tickets and their resolutions, and returns an answer that **cites** them.
- A small evaluation: a handful of test questions with the tickets you expect to be found, and how often they are.

## Key ideas
- **Retrieval first, generation second.** If the search returns the wrong tickets, no prompt will fix the answer.
- **Grounded and cited.** Answers should only use the retrieved content and link the tickets they came from.
- **Start simple.** Keyword search (US-14) may be enough. Add embeddings and vector search when you can show they help.
- **It's a feature like any other.** It needs a story, acceptance criteria and tests.

## Tips
- Write the new story first, e.g. "US-19: Suggest past resolutions", with acceptance criteria.
- Create a small, realistic set of closed tickets with resolutions to search. Never use real client tickets.
- Measure retrieval separately: for each test question, was the right ticket in the top 3?
- Tell the model plainly to say "no relevant past tickets" when it doesn't find any.

## Watch out for
- Answers that sound confident but aren't backed by the retrieved tickets.
- Sending personal data such as requester emails to an external model.
- Text inside tickets that tries to instruct the model (prompt injection).
- Over-building: a vector database and an embedding pipeline for 50 tickets.

## Questions to ask yourself
- How do I know the answer came from the tickets and not the model's general knowledge?
- What happens when there are no relevant tickets?
- Would a support agent trust this, and should they?

## Go further
- Compare keyword, embedding and hybrid search on your evaluation set.
- See the *LLM Wiki* module, which also uses retrieval, this time for documentation.
