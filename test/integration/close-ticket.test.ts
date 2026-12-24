import type { Pool } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { buildApp } from "../../src/app.ts";
import { saveTicket, type Ticket } from "../../src/db/tickets.ts";
import { inTransaction } from "../../src/db/transaction.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase, runAsAdmin } from "./helpers/database.ts";

const CREATED_AT = "2026-01-02T03:04:05.678Z";
const NOW = "2026-01-05T06:07:08.901Z";
const LATER = "2026-01-05T06:07:10.000Z";
const CLOSED_AT = "2026-01-04T00:00:00.001Z";

const RESOLUTION = "Replaced the fuser and cleaned tray 2.";

type Status = "open" | "in_progress" | "resolved" | "closed";

/** The app with one agent, and a clock that says NOW until it is changed. */
async function startApp() {
  const { pool, schema } = await createTestDatabase();
  const clock = { now: NOW };
  const app = buildApp(pool, {}, () => new Date(clock.now));
  onTestFinished(() => app.close());

  const agents = await pool.query<{ id: number }>(
    `INSERT INTO agents (name, email, created_at)
     VALUES ('Ada', 'ada@example.com', $1)
     RETURNING id`,
    [CREATED_AT],
  );
  const ada = agents.rows[0]!.id;

  const close = (id: number | string, payload?: object) =>
    injectChecked(app, {
      method: "POST",
      url: `/tickets/${id}/close`,
      ...(payload && { payload }),
    });
  const getTicket = (id: number) =>
    injectChecked(app, { url: `/tickets/${id}` });
  return { pool, schema, clock, ada, close, getTicket };
}

async function insertTicket(
  pool: Pool,
  status: Status,
  assigneeId: number | null = null,
): Promise<number> {
  const closed = status === "closed";
  const result = await pool.query<{ id: number }>(
    `INSERT INTO tickets
       (title, description, requester_email, priority, status, assignee_id,
        resolution, created_at, updated_at, closed_at)
     VALUES ('Printer on fire', 'Smoke is coming out of tray 2.',
             'requester@example.com', 'high', $1, $2, $3, $4, $4, $5)
     RETURNING id`,
    [
      status,
      assigneeId,
      closed ? "Replaced the fuser." : null,
      CREATED_AT,
      closed ? CLOSED_AT : null,
    ],
  );
  return result.rows[0]!.id;
}

async function savedTickets(pool: Pool): Promise<unknown[]> {
  return (await pool.query("SELECT * FROM tickets ORDER BY id")).rows;
}

/**
 * Runs `sql` on the ticket in another transaction, sends the request, and
 * commits only once the request is waiting for the ticket's lock.
 */
async function whileLocked<T>(
  { pool, schema }: { pool: Pool; schema: string },
  sql: string,
  values: unknown[],
  send: () => Promise<T>,
  beforeCommit: () => void = () => {},
): Promise<T> {
  const other = await pool.connect();
  try {
    await other.query("BEGIN");
    await other.query(sql, values);
    const [response] = await Promise.all([
      send(),
      vi
        .waitFor(async () => {
          const waiting = await runAsAdmin(
            "SELECT 1 FROM pg_stat_activity WHERE application_name = $1 AND wait_event_type = 'Lock'",
            [schema],
          );
          expect(waiting.rowCount).toBe(1);
        })
        .then(() => {
          beforeCommit();
          return other.query("COMMIT");
        }),
    ]);
    return response;
  } finally {
    // Closes the connection, so a failed test can't leave the lock held.
    other.release(true);
  }
}

test("closes a resolved ticket and returns it", async () => {
  const { pool, ada, close } = await startApp();
  const id = await insertTicket(pool, "resolved", ada);

  const response = await close(id, { resolution: RESOLUTION });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    id,
    title: "Printer on fire",
    description: "Smoke is coming out of tray 2.",
    requesterEmail: "requester@example.com",
    priority: "high",
    status: "closed",
    assigneeId: ada,
    resolution: RESOLUTION,
    createdAt: CREATED_AT,
    updatedAt: NOW,
    closedAt: NOW,
  });
});

test("saves the ticket it returns, changing only the status, resolution, closedAt and updatedAt", async () => {
  const { pool, ada, close, getTicket } = await startApp();
  const id = await insertTicket(pool, "resolved", ada);
  await insertTicket(pool, "resolved", ada);
  const [before, other] = await savedTickets(pool);

  const response = await close(id, { resolution: RESOLUTION });

  expect(response.statusCode).toBe(200);
  expect(await savedTickets(pool)).toEqual([
    {
      ...(before as object),
      status: "closed",
      resolution: RESOLUTION,
      closed_at: new Date(NOW),
      updated_at: new Date(NOW),
    },
    other,
  ]);
  expect((await getTicket(id)).json()).toEqual(response.json());
});

// Closing sets both times to the same value, so only a direct call shows that
// each one is saved in its own column.
test("saveTicket saves resolution and closedAt", async () => {
  const { pool, ada, getTicket } = await startApp();
  const id = await insertTicket(pool, "resolved", ada);
  const before = (await getTicket(id)).json<Ticket>();
  const closed: Ticket = {
    ...before,
    status: "closed",
    resolution: RESOLUTION,
    createdAt: new Date(CREATED_AT),
    updatedAt: new Date(NOW),
    closedAt: new Date(CLOSED_AT),
  };

  const returned = await inTransaction(pool, (client) =>
    saveTicket(client, closed),
  );

  expect(returned).toEqual(closed);
  expect(await savedTickets(pool)).toMatchObject([
    {
      status: "closed",
      resolution: RESOLUTION,
      updated_at: new Date(NOW),
      closed_at: new Date(CLOSED_AT),
    },
  ]);
});

test("closes a resolved ticket with no assignee", async () => {
  const { pool, close } = await startApp();
  const id = await insertTicket(pool, "resolved");

  const response = await close(id, { resolution: RESOLUTION });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ status: "closed", assigneeId: null });
});

test.each([
  ["letters", "a".repeat(2000)],
  ["emoji", "🔥".repeat(2000)],
  ["text with spaces around it, saved as sent", "  Fixed.\n"],
])(
  "accepts a resolution of 2000 characters or fewer: %s",
  async (_name, text) => {
    const { pool, ada, close } = await startApp();
    const id = await insertTicket(pool, "resolved", ada);

    const response = await close(id, { resolution: text });

    expect(response.statusCode).toBe(200);
    expect(response.json().resolution).toBe(text);
  },
);

test.each([
  [
    "open",
    "INVALID_STATUS_CHANGE",
    "Only a resolved ticket can be closed. This ticket is open.",
  ],
  [
    "in_progress",
    "INVALID_STATUS_CHANGE",
    "Only a resolved ticket can be closed. This ticket is in_progress.",
  ],
  ["closed", "TICKET_CLOSED", "This ticket is already closed."],
] as const)(
  "rejects closing a ticket that is %s and changes nothing",
  async (status, code, message) => {
    const { pool, ada, close } = await startApp();
    const id = await insertTicket(pool, status, ada);
    const before = await savedTickets(pool);

    const response = await close(id, { resolution: RESOLUTION });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: { code, message } });
    expect(await savedTickets(pool)).toEqual(before);
  },
);

test.each([
  ["missing", {}, "is required"],
  ["empty", { resolution: "" }, "must not be blank"],
  ["only spaces", { resolution: " \n\t" }, "must not be blank"],
  ["null", { resolution: null }, "must be a string"],
  ["a number", { resolution: 5 }, "must be a string"],
  [
    "a NUL character",
    { resolution: "a\u0000b" },
    "must not contain a NUL character",
  ],
  [
    "2001 characters",
    { resolution: "a".repeat(2001) },
    "must be at most 2000 characters",
  ],
])("rejects a bad resolution: %s", async (_name, payload, reason) => {
  const { pool, ada, close } = await startApp();
  const id = await insertTicket(pool, "resolved", ada);
  const before = await savedTickets(pool);

  const response = await close(id, payload);

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [{ field: "resolution", reason }],
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("rejects a request with no body", async () => {
  const { pool, ada, close } = await startApp();
  const id = await insertTicket(pool, "resolved", ada);
  const before = await savedTickets(pool);

  const response = await close(id);

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [{ field: "body", reason: "must be a JSON object" }],
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("rejects an unknown field", async () => {
  const { pool, ada, close } = await startApp();
  const id = await insertTicket(pool, "resolved", ada);
  const before = await savedTickets(pool);

  const response = await close(id, {
    resolution: RESOLUTION,
    closedAt: CLOSED_AT,
  });

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      {
        field: "closedAt",
        reason: "not recognised. Allowed fields: resolution",
      },
    ],
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("an unknown ticket returns 404", async () => {
  const { close } = await startApp();

  const response = await close(12345, { resolution: RESOLUTION });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toEqual({
    error: {
      code: "NOT_FOUND",
      message: "There is no ticket with id 12345.",
    },
  });
});

test("rejects a bad ticket id", async () => {
  const { close } = await startApp();

  const response = await close("0x10", { resolution: RESOLUTION });

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      { field: "id", reason: "must be a whole number from 1 to 2147483647" },
    ],
  });
});

test("reports every problem at once", async () => {
  const { close } = await startApp();

  const response = await close("0x10", { resolution: "", note: "x" });

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field }) => field).sort()).toEqual([
    "id",
    "note",
    "resolution",
  ]);
});

test("a close that waits for another close returns 409 and keeps the first resolution", async () => {
  const context = await startApp();
  const { pool, ada, close } = context;
  const id = await insertTicket(pool, "resolved", ada);

  const response = await whileLocked(
    context,
    "UPDATE tickets SET status = 'closed', resolution = 'First', closed_at = $2 WHERE id = $1",
    [id, CLOSED_AT],
    () => close(id, { resolution: "Second" }),
  );

  expect(response.statusCode).toBe(409);
  expect(response.json().error.code).toBe("TICKET_CLOSED");
  expect(await savedTickets(pool)).toMatchObject([
    { status: "closed", resolution: "First", closed_at: new Date(CLOSED_AT) },
  ]);
});

test("closedAt and updatedAt are read after waiting for the lock", async () => {
  const context = await startApp();
  const { pool, clock, ada, close } = context;
  const id = await insertTicket(pool, "resolved", ada);

  const response = await whileLocked(
    context,
    "SELECT 1 FROM tickets WHERE id = $1 FOR UPDATE",
    [id],
    () => close(id, { resolution: RESOLUTION }),
    () => {
      clock.now = LATER;
    },
  );

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ closedAt: LATER, updatedAt: LATER });
});
