# Observability
*Group: Build more*

## Why it matters
When something goes wrong in production, logs, metrics and traces are how you find out what happened. Agent-written code often logs too much, too little, or the wrong things. Designing observability on purpose turns "it's broken" into "this endpoint fails for this reason".

## What done looks like
- Structured logs (e.g. JSON) with a request ID that follows each request.
- A few meaningful metrics, e.g. request rate, error rate, latency, and tickets by status.
- A simple health dashboard, plus `/health` (US-10) reporting the real state of its dependencies.

## Key ideas
- **Log events, not noise.** Every log line should help someone answer a question.
- **The basic signals:** rate, errors and duration for every endpoint, which covers most problems.
- **Business metrics count too.** "Tickets open for more than 2 days" can be more useful than CPU usage.
- **Never log secrets or personal data.** Requester emails are personal data, so mask or leave them out.

## Tips
- Use the standard library or framework for logs and metrics, e.g. OpenTelemetry, rather than custom code.
- Add a request-ID middleware first, because everything else builds on it.
- Cause an error on purpose and check you can find it in the logs within a minute.
- The dashboard can be simple. Grafana, a cloud console or even a single endpoint all work.

## Watch out for
- Agents adding `print` debugging and leaving it in.
- Logging whole request bodies, which can contain personal data.
- Metrics with unbounded labels, e.g. one per ticket ID.
- Dashboards nobody would actually look at.

## Questions to ask yourself
- If US-08 transitions started failing at 2am, how would I find out, and how fast?
- What does my app log when a user sends invalid input? Is that useful?
- Is any personal data leaking into the logs?

## Go further
- Add alerts on error rate or a slow `/health` check.
- Combine with *Containerise and Deploy* to observe the deployed service.
