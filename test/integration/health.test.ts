import { type AddressInfo, createServer, type Socket } from "node:net";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { buildApp } from "../../src/app.ts";
import { createPool } from "../../src/db/pool.ts";
import { createTestDatabase, runAsAdmin } from "./helpers/database.ts";

const SERVICE_UNAVAILABLE = {
  error: { code: "SERVICE_UNAVAILABLE", message: expect.any(String) },
};

function startApp(databaseUrl: string): { app: FastifyInstance; pool: Pool } {
  const pool = createPool(databaseUrl);
  const app = buildApp(pool);
  onTestFinished(() => app.close());
  return { app, pool };
}

/** Accepts connections but never replies, like a database that has hung. */
async function startSilentServer(): Promise<string> {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  onTestFinished(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  return `postgres://user:not-a-secret@127.0.0.1:${port}/helpdesk`;
}

test("GET /health returns 200 with status ok when the database is reachable", async () => {
  const { url } = await createTestDatabase();
  const { app } = startApp(url);

  const response = await app.inject({ method: "GET", url: "/health" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok" });
});

test("GET /health returns 503 in the contract's error shape, without internals, when the database is unreachable", async () => {
  // Nothing listens on port 1.
  const { app } = startApp("postgres://user:not-a-secret@127.0.0.1:1/helpdesk");

  const response = await app.inject({ method: "GET", url: "/health" });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual(SERVICE_UNAVAILABLE);
  expect(response.body).not.toMatch(
    /127\.0\.0\.1|ECONNREFUSED|not-a-secret|postgres/i,
  );
});

test("GET /health returns 503 promptly when the database accepts connections but never replies", async () => {
  const { app } = startApp(await startSilentServer());
  const start = performance.now();

  const response = await app.inject({ method: "GET", url: "/health" });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual(SERVICE_UNAVAILABLE);
  expect(performance.now() - start).toBeLessThan(4000);
});

test("GET /health recovers after the database drops its connections", async () => {
  const { url, schema } = await createTestDatabase();
  const { app, pool } = startApp(url);
  const before = await app.inject({ method: "GET", url: "/health" });
  expect(before.statusCode).toBe(200);
  expect(pool.totalCount).toBe(1);

  await runAsAdmin(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = $1",
    [schema],
  );
  await vi.waitFor(() => expect(pool.totalCount).toBe(0));

  const after = await app.inject({ method: "GET", url: "/health" });
  expect(after.statusCode).toBe(200);
});
