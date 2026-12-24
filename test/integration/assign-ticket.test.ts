import type { Pool } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { buildApp } from "../../src/app.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase, runAsAdmin } from "./helpers/database.ts";

const CREATED_AT = "2026-01-02T03:04:05.678Z";
const NOW = "2026-01-05T06:07:08.901Z";
const LATER = "2026-01-05T06:07:10.000Z";
const CLOSED_AT = "2026-01-04T00:00:00.001Z";

type Status = "open" | "in_progress" | "resolved" | "closed";

/** The app with two agents, and a clock that says NOW until it is changed. */
async function startApp() {
  const { pool, schema } = await createTestDatabase();
  const clock = { now: NOW };
  const app = buildApp(pool, {}, () => new Date(clock.now));
  onTestFinished(() => app.close());

  const agents = await pool.query<{ id: number }>(
    `INSERT INTO agents (name, email, created_at)
     VALUES ('Ada', 'ada@example.com', $1), ('Bo', 'bo@example.com', $1)
     RETURNING id`,
    [CREATED_AT],
  );
  const [ada, bo] = agents.rows.map((row) => row.id) as [number, number];

  const assign = (id: number | string, payload: object) =>
    injectChecked(app, {
      method: "PUT",
      url: `/tickets/${id}/assignee`,
      payload,
    });
  const getTicket = (id: number) =>
    injectChecked(app, { url: `/tickets/${id}` });
  return { pool, schema, clock, ada, bo, assign, getTicket };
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

test("assigns a ticket and returns it", async () => {
  const { pool, ada, assign } = await startApp();
  const id = await insertTicket(pool, "open");

  const response = await assign(id, { agentId: ada });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    id,
    title: "Printer on fire",
    description: "Smoke is coming out of tray 2.",
    requesterEmail: "requester@example.com",
    priority: "high",
    status: "in_progress",
    assigneeId: ada,
    resolution: null,
    createdAt: CREATED_AT,
    updatedAt: NOW,
    closedAt: null,
  });
});

test("saves the ticket it returns, changing only the assignee, status and updatedAt", async () => {
  const { pool, ada, assign, getTicket } = await startApp();
  const id = await insertTicket(pool, "open");
  await insertTicket(pool, "open");
  const [before, other] = await savedTickets(pool);

  const response = await assign(id, { agentId: ada });

  expect(response.statusCode).toBe(200);
  expect(await savedTickets(pool)).toEqual([
    {
      ...(before as object),
      assignee_id: ada,
      status: "in_progress",
      updated_at: new Date(NOW),
    },
    other,
  ]);
  expect((await getTicket(id)).json()).toEqual(response.json());
});

test("reassigns a ticket to another agent", async () => {
  const { pool, ada, bo, assign } = await startApp();
  const id = await insertTicket(pool, "in_progress", ada);

  const response = await assign(id, { agentId: bo });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    assigneeId: bo,
    status: "in_progress",
    updatedAt: NOW,
  });
});

test("assigning moves an open ticket to in_progress", async () => {
  const { pool, ada, assign } = await startApp();
  const id = await insertTicket(pool, "open");

  const response = await assign(id, { agentId: ada });

  expect(response.statusCode).toBe(200);
  expect(response.json().status).toBe("in_progress");
});

test.each(["in_progress", "resolved"] as const)(
  "assigning keeps the status of a ticket that is %s",
  async (status) => {
    const { pool, ada, assign } = await startApp();
    const id = await insertTicket(pool, status);

    const response = await assign(id, { agentId: ada });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status, assigneeId: ada });
  },
);

// Moving a ticket back to open keeps its assignee, so this can happen.
test("assigning an open ticket to its current assignee moves it to in_progress", async () => {
  const { pool, ada, assign } = await startApp();
  const id = await insertTicket(pool, "open", ada);

  const response = await assign(id, { agentId: ada });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    status: "in_progress",
    assigneeId: ada,
  });
});

test("repeating an assignment returns 200 and updates updatedAt", async () => {
  const { pool, ada, clock, assign } = await startApp();
  const id = await insertTicket(pool, "open");
  const first = await assign(id, { agentId: ada });
  clock.now = LATER;

  const second = await assign(id, { agentId: ada });

  expect(second.statusCode).toBe(200);
  expect(second.json()).toEqual({ ...first.json(), updatedAt: LATER });
});

test.each(["open", "in_progress", "resolved"] as const)(
  "unassigning keeps the status of a ticket that is %s",
  async (status) => {
    const { pool, ada, assign } = await startApp();
    const id = await insertTicket(pool, status, ada);

    const response = await assign(id, { agentId: null });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status,
      assigneeId: null,
      updatedAt: NOW,
    });
  },
);

test("unassigning a ticket with no assignee returns 200", async () => {
  const { pool, assign } = await startApp();
  const id = await insertTicket(pool, "open");

  const response = await assign(id, { agentId: null });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ status: "open", assigneeId: null });
});

test("an unknown agent returns 422 and changes nothing", async () => {
  const { pool, ada, assign } = await startApp();
  const id = await insertTicket(pool, "open", ada);
  const before = await savedTickets(pool);

  const response = await assign(id, { agentId: 999 });

  expect(response.statusCode).toBe(422);
  expect(response.json()).toEqual({
    error: {
      code: "UNKNOWN_AGENT",
      message: "There is no agent with id 999.",
    },
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test.each([1, 999, null])(
  "an unknown ticket returns 404, whatever the agent: %s",
  async (agentId) => {
    const { assign } = await startApp();

    const response = await assign(12345, { agentId });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "There is no ticket with id 12345.",
      },
    });
  },
);

test.each([
  ["assigning", 2],
  ["assigning an unknown agent to", 999],
  ["unassigning", null],
])(
  "%s a closed ticket returns 409 and changes nothing",
  async (_name, agentId) => {
    const { pool, ada, assign } = await startApp();
    const id = await insertTicket(pool, "closed", ada);
    const before = await savedTickets(pool);

    const response = await assign(id, { agentId });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: {
        code: "TICKET_CLOSED",
        message: "A closed ticket can't be assigned or unassigned.",
      },
    });
    expect(await savedTickets(pool)).toEqual(before);
  },
);

test.each([
  [{}, "is required"],
  [{ agentId: "1" }, "must be an integer or null"],
  [{ agentId: 1.5 }, "must be an integer or null"],
  [{ agentId: true }, "must be an integer or null"],
  [{ agentId: 0 }, "must be at least 1"],
  [{ agentId: 2147483648 }, "must be at most 2147483647"],
])("rejects a bad agentId: %j", async (payload, reason) => {
  const { pool, assign } = await startApp();
  const id = await insertTicket(pool, "open");
  const before = await savedTickets(pool);

  const response = await assign(id, payload);

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [{ field: "agentId", reason }],
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("the largest valid agentId is accepted as input", async () => {
  const { pool, assign } = await startApp();
  const id = await insertTicket(pool, "open");

  const response = await assign(id, { agentId: 2147483647 });

  expect(response.statusCode).toBe(422);
  expect(response.json().error.code).toBe("UNKNOWN_AGENT");
});

test("rejects an unknown field", async () => {
  const { pool, ada, assign } = await startApp();
  const id = await insertTicket(pool, "open");

  const response = await assign(id, { agentId: ada, status: "resolved" });

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      { field: "status", reason: "not recognised. Allowed fields: agentId" },
    ],
  });
});

test("rejects a bad ticket id", async () => {
  const { ada, assign } = await startApp();

  const response = await assign("0x10", { agentId: ada });

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      { field: "id", reason: "must be a whole number from 1 to 2147483647" },
    ],
  });
});

test("reports every problem at once", async () => {
  const { assign } = await startApp();

  const response = await assign("0x10", { agentId: "1", note: "x" });

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field }) => field).sort()).toEqual([
    "agentId",
    "id",
    "note",
  ]);
});

test("an assignment that waits for a close returns 409", async () => {
  const context = await startApp();
  const { pool, ada, bo, assign } = context;
  const id = await insertTicket(pool, "resolved", ada);

  const response = await whileLocked(
    context,
    "UPDATE tickets SET status = 'closed', resolution = 'Fixed', closed_at = $2 WHERE id = $1",
    [id, CLOSED_AT],
    () => assign(id, { agentId: bo }),
  );

  expect(response.statusCode).toBe(409);
  expect(response.json().error.code).toBe("TICKET_CLOSED");
  expect(await savedTickets(pool)).toMatchObject([
    { status: "closed", assignee_id: ada, resolution: "Fixed" },
  ]);
});

test("updatedAt is read after waiting for the lock", async () => {
  const context = await startApp();
  const { pool, clock, ada, assign } = context;
  const id = await insertTicket(pool, "open");

  const response = await whileLocked(
    context,
    "SELECT 1 FROM tickets WHERE id = $1 FOR UPDATE",
    [id],
    () => assign(id, { agentId: ada }),
    () => {
      clock.now = LATER;
    },
  );

  expect(response.statusCode).toBe(200);
  expect(response.json().updatedAt).toBe(LATER);
});
