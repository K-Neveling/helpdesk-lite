import type { Pool } from "pg";
import { expect, onTestFinished, test } from "vitest";
import { buildApp } from "../../src/app.ts";
import { createPool } from "../../src/db/pool.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase } from "./helpers/database.ts";

const CREATED_AT = new Date("2026-01-02T03:04:05.678Z");
const CLOSED_AT = new Date("2026-01-03T00:00:00.001Z");

// PostgreSQL error codes
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

async function insertAgent(pool: Pool, email: string): Promise<number> {
  const result = await pool.query<{ id: number }>(
    "INSERT INTO agents (name, email, created_at) VALUES ('Ada', $1, $2) RETURNING id",
    [email, CREATED_AT],
  );
  return result.rows[0]!.id;
}

/** Inserts a ticket, with any columns in `overrides` changed or added. */
async function insertTicket(
  pool: Pool,
  overrides: Record<string, unknown> = {},
): Promise<number> {
  const ticket = {
    title: "Printer on fire",
    description: "Smoke is coming out of tray 2.",
    requester_email: "requester@example.com",
    created_at: CREATED_AT,
    updated_at: CREATED_AT,
    ...overrides,
  };
  const columns = Object.keys(ticket);
  const result = await pool.query<{ id: number }>(
    `INSERT INTO tickets (${columns.join(", ")})
     VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")})
     RETURNING id`,
    Object.values(ticket),
  );
  return result.rows[0]!.id;
}

test("stores a ticket assigned to an agent", async () => {
  const { pool } = await createTestDatabase();

  const agentId = await insertAgent(pool, "ada@example.com");
  const ticketId = await insertTicket(pool, { assignee_id: agentId });

  const result = await pool.query("SELECT * FROM tickets");
  expect(result.rows).toEqual([
    {
      id: ticketId,
      title: "Printer on fire",
      description: "Smoke is coming out of tray 2.",
      requester_email: "requester@example.com",
      priority: "medium",
      status: "open",
      assignee_id: agentId,
      resolution: null,
      created_at: CREATED_AT,
      updated_at: CREATED_AT,
      closed_at: null,
    },
  ]);
});

test("uses integer identity ids and UTC timestamps to the millisecond", async () => {
  const { pool } = await createTestDatabase();

  const ids = await pool.query(
    `SELECT table_name, data_type, is_identity, identity_generation
     FROM information_schema.columns
     WHERE table_schema = current_schema() AND column_name = 'id'
     ORDER BY table_name`,
  );
  const identity = {
    data_type: "integer",
    is_identity: "YES",
    identity_generation: "ALWAYS",
  };
  expect(ids.rows).toEqual([
    { table_name: "agents", ...identity },
    { table_name: "tickets", ...identity },
  ]);

  const timestamps = await pool.query(
    `SELECT table_name, column_name, data_type, datetime_precision
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name IN ('agents', 'tickets') AND column_name LIKE '%\\_at'
     ORDER BY table_name, column_name`,
  );
  const milliseconds = {
    data_type: "timestamp with time zone",
    datetime_precision: 3,
  };
  expect(timestamps.rows).toEqual([
    { table_name: "agents", column_name: "created_at", ...milliseconds },
    { table_name: "tickets", column_name: "closed_at", ...milliseconds },
    { table_name: "tickets", column_name: "created_at", ...milliseconds },
    { table_name: "tickets", column_name: "updated_at", ...milliseconds },
  ]);
});

test.each([{ priority: "critical" }, { status: "pending" }])(
  "rejects an unknown priority or status: %j",
  async (overrides) => {
    const { pool } = await createTestDatabase();

    await expect(insertTicket(pool, overrides)).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  },
);

test("rejects an assignee that doesn't exist", async () => {
  const { pool } = await createTestDatabase();

  await expect(insertTicket(pool, { assignee_id: 999 })).rejects.toMatchObject({
    code: FOREIGN_KEY_VIOLATION,
  });
});

test("rejects agent emails that differ only by case", async () => {
  const { pool } = await createTestDatabase();
  await insertAgent(pool, "ada@example.com");

  await expect(insertAgent(pool, "ADA@example.com")).rejects.toMatchObject({
    code: UNIQUE_VIOLATION,
  });
});

test("accepts a closed ticket with a resolution and closedAt", async () => {
  const { pool } = await createTestDatabase();

  await expect(
    insertTicket(pool, {
      status: "closed",
      resolution: "Replaced",
      closed_at: CLOSED_AT,
    }),
  ).resolves.toEqual(expect.any(Number));
});

test.each([
  { status: "closed", closed_at: CLOSED_AT },
  { status: "closed", resolution: "Replaced" },
  { status: "open", closed_at: CLOSED_AT },
  { status: "resolved", resolution: "Replaced" },
])(
  "rejects a closed ticket without a resolution and closedAt, and an unclosed ticket with either: %j",
  async (overrides) => {
    const { pool } = await createTestDatabase();

    await expect(insertTicket(pool, overrides)).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  },
);

// Database level only. The next test checks the same thing through the API.
test("a ticket is still stored after the app closes and a new one starts", async () => {
  const { url } = await createTestDatabase();
  const firstPool = createPool(url);
  const firstApp = buildApp(firstPool);
  onTestFinished(() => firstApp.close());
  await firstApp.ready();
  const ticketId = await insertTicket(firstPool);

  await firstApp.close();
  expect(firstPool.ended).toBe(true);

  const secondPool = createPool(url);
  const secondApp = buildApp(secondPool);
  onTestFinished(() => secondApp.close());
  await secondApp.ready();
  const result = await secondPool.query(
    "SELECT id, title, created_at FROM tickets",
  );
  expect(result.rows).toEqual([
    { id: ticketId, title: "Printer on fire", created_at: CREATED_AT },
  ]);
});

test("a ticket created through the API is still returned after the app restarts", async () => {
  const { url } = await createTestDatabase();
  const firstPool = createPool(url);
  const firstApp = buildApp(firstPool);
  onTestFinished(() => firstApp.close());
  const created = await injectChecked(firstApp, {
    method: "POST",
    url: "/tickets",
    payload: {
      title: "Printer on fire",
      description: "Smoke is coming out of tray 2.",
      requesterEmail: "requester@example.com",
    },
  });
  expect(created.statusCode).toBe(201);

  await firstApp.close();
  expect(firstPool.ended).toBe(true);

  const secondApp = buildApp(createPool(url));
  onTestFinished(() => secondApp.close());
  const response = await injectChecked(secondApp, {
    url: created.headers.location as string,
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual(created.json());
});
