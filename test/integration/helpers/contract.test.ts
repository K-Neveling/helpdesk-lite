import Fastify, { type FastifyReply, type InjectOptions } from "fastify";
import { expect, onTestFinished, test } from "vitest";
import { expectErrorShape, injectChecked } from "./contract.ts";

const TICKET = {
  id: 1,
  title: "Printer on fire",
  description: "Smoke is coming out of tray 2.",
  requesterEmail: "requester@example.com",
  priority: "medium",
  status: "open",
  assigneeId: null,
  resolution: null,
  createdAt: "2026-01-02T03:04:05.678Z",
  updatedAt: "2026-01-02T03:04:05.678Z",
  closedAt: null,
};
const ERROR = { error: { code: "NOT_FOUND", message: "Not found." } };

/** Sends a request to an app that gives every request the same reply. */
function check(
  request: InjectOptions,
  status: number,
  body: unknown,
  contentType = "application/json; charset=utf-8",
) {
  const sendReply = (_: unknown, reply: FastifyReply) => {
    void reply.code(status).type(contentType).send(JSON.stringify(body));
  };
  const app = Fastify({
    frameworkErrors: (_error, request, reply) =>
      sendReply(request, reply as FastifyReply),
  });
  onTestFinished(() => app.close());
  app.setNotFoundHandler(sendReply);
  return injectChecked(app, request);
}

test("accepts a documented response and returns it", async () => {
  const response = await check({ url: "/health?a=1" }, 200, { status: "ok" });

  expect(response.json()).toEqual({ status: "ok" });
});

test("checks nullable fields and referenced responses", async () => {
  await check({ url: "/tickets/1" }, 200, TICKET);
  await check({ url: "/tickets/1" }, 200, { ...TICKET, assigneeId: 7 });
  await check({ url: "/tickets/1" }, 404, ERROR);

  await expect(
    check({ url: "/tickets/1" }, 200, { ...TICKET, title: null }),
  ).rejects.toThrow("body/title must be string");
});

test.each([
  ["a missing field", {}, "must have required property 'status'"],
  ["a wrong value", { status: "fine" }, "body/status must be equal to one of"],
])("rejects %s", async (_name, body, message) => {
  await expect(check({ url: "/health" }, 200, body)).rejects.toThrow(message);
});

test.each([
  ["an extra field", { ...TICKET, secret: "x" }, "additional properties"],
  ["a bad timestamp", { ...TICKET, createdAt: "today" }, "date-time"],
])("rejects %s", async (_name, body, message) => {
  await expect(check({ url: "/tickets/1" }, 200, body)).rejects.toThrow(
    message,
  );
});

test("rejects an undocumented status", async () => {
  await expect(check({ url: "/health" }, 201, {})).rejects.toThrow(
    "GET /health returned 201, which is not in docs/openapi.yaml",
  );
});

test("rejects an undocumented path or method", async () => {
  await expect(check({ url: "/nowhere" }, 200, {})).rejects.toThrow(
    "not in docs/openapi.yaml",
  );
  await expect(
    check({ method: "DELETE", url: "/tickets/1" }, 200, {}),
  ).rejects.toThrow("not in docs/openapi.yaml");
});

test("rejects a wrong content type", async () => {
  await expect(
    check({ url: "/health" }, 200, { status: "ok" }, "text/plain"),
  ).rejects.toThrow("content type text/plain");
});

test("allows general errors only where the contract's introduction does", async () => {
  await check({ url: "/nowhere" }, 404, ERROR);
  await check({ url: "/%zz" }, 400, ERROR);
  await check({ url: "/health" }, 500, ERROR);
  await check({ method: "POST", url: "/tickets" }, 413, ERROR);
  await check({ method: "POST", url: "/tickets" }, 415, ERROR);

  await expect(check({ url: "/health" }, 404, ERROR)).rejects.toThrow();
  await expect(check({ url: "/nowhere" }, 400, ERROR)).rejects.toThrow();
  await expect(check({ url: "/health" }, 413, ERROR)).rejects.toThrow();
});

test("expectErrorShape accepts only the contract's error shape", async () => {
  const app = Fastify();
  onTestFinished(() => app.close());
  app.get("/good", (_request, reply) => reply.code(400).send(ERROR));
  app.get("/bad", (_request, reply) => reply.code(400).send({ error: "Bad" }));

  expectErrorShape(await app.inject("/good"));
  const bad = await app.inject("/bad");
  expect(() => expectErrorShape(bad)).toThrow("body/error must be object");
});

test("matches a path whose id is empty, as Fastify does", async () => {
  await check({ url: "/tickets/" }, 400, ERROR);
});
