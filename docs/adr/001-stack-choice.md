# ADR 001: Node.js, TypeScript and Fastify

- **Status:** Accepted
- **Date:** 2026-12-22
- **Story / area:** Whole project

## Context
HelpDesk Lite is a small REST API with a written OpenAPI contract, to be built with a coding agent and explained line by line in a live demo. The course supplies dev containers for Node.js, Python, Java and .NET. The setup should be quick to run from a clean clone.

## Decision
Use Node.js 22 with TypeScript in strict mode, Fastify for HTTP and Vitest for tests.

I chose Node.js because I already have experience with it, so I can review and explain the code the agent writes. In my experience it is quick to build and prototype with, it is well documented, and it is widely used across government projects.

Storage is covered in [ADR 002](002-postgresql.md).

## Alternatives considered
- **Python with FastAPI**: also a good fit, but I already have other Python projects under way.
- **Java**: supported by the course, but I prefer working in Node.js or Python.
- **Express**: more widely known, but request validation needs extra libraries. Fastify validates against JSON Schema out of the box, which sits close to the OpenAPI contract.
- **NestJS**: more structure than a small ticket API needs, and more generated code to explain.

## Consequences
- Type checking gives the agent fast feedback on mistakes.
- TypeScript adds a build step and some configuration.
- Fastify can coerce or silently remove input by default, so its validation settings need checking against US-01 and US-03.

## AI involvement
Claude suggested Python with FastAPI as a default. I chose Node.js instead. Claude then proposed TypeScript, Fastify and Vitest, and drafted this ADR from my reasons.
