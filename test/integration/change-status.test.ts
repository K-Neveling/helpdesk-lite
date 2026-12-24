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

  const changeStatus = (id: number | string, payload: object) =>
    injectChecked(app, {
      method: "PUT",
      url: `/tickets/${id}/status`,
      payload,
    });
  const assign = (id: number, agentId: number) =>
    injectChecked(app, {
      method: "PUT",
      url: `/tickets/${id}/assignee`,
      payload: { agentId },
    });
  const getTicket = (id: number) =>
    injectChecked(app, { url: `/tickets/${id}` });
  return { pool, schema, clock, ada, changeStatus, assign, getTicket };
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

test("returns the changed ticket", async () => {
  const { pool, ada, changeStatus } = await startApp();
  const id = await insertTicket(pool, "in_progress", ada);

  const response = await changeStatus(id, { status: "resolved" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    id,
    title: "Printer on fire",
    description: "Smoke is coming out of tray 2.",
    requesterEmail: "requester@example.com",
    priority: "high",
    status: "resolved",
    assigneeId: ada,
    resolution: null,
    createdAt: CREATED_AT,
    updatedAt: NOW,
    closedAt: null,
  });
});

test("saves the ticket it returns, changing only the status and updatedAt", async () => {
  const { pool, ada, changeStatus, getTicket } = await startApp();
  const id = await insertTicket(pool, "in_progress", ada);
  await insertTicket(pool, "in_progress", ada);
  const [before, other] = await savedTickets(pool);

  const response = await changeStatus(id, { status: "resolved" });

  expect(response.statusCode).toBe(200);
  expect(await savedTickets(pool)).toEqual([
    {
      ...(before as object),
      status: "resolved",
      updated_at: new Date(NOW),
    },
    other,
  ]);
  expect((await getTicket(id)).json()).toEqual(response.json());
});

// Closing a resolved ticket is the only other change, through /close (US-09).
test.each([
  ["open", "in_progress"],
  ["in_progress", "open"],
  ["in_progress", "resolved"],
] as const)("moves an assigned ticket from %s to %s", async (from, to) => {
  const { pool, ada, changeStatus } = await startApp();
  const id = await insertTicket(pool, from, ada);

  const response = await changeStatus(id, { status: to });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ status: to, updatedAt: NOW });
});

test("moving back to open keeps the assignee", async () => {
  const { pool, ada, changeStatus } = await startApp();
  const id = await insertTicket(pool, "in_progress", ada);

  const response = await changeStatus(id, { status: "open" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ status: "open", assigneeId: ada });
});

const FROM_RESOLVED =
  "A resolved ticket can only be closed, with a resolution, through POST /tickets/{id}/close. Allowed next statuses: closed.";
const FROM_CLOSED =
  "A closed ticket can't change status. Allowed next statuses: none.";

const REJECTED: [from: Status, to: Status, code: string, message: string][] = [
  [
    "open",
    "open",
    "INVALID_STATUS_CHANGE",
    "A ticket can't move from open to open. Allowed next statuses: in_progress.",
  ],
  [
    "open",
    "resolved",
    "INVALID_STATUS_CHANGE",
    "A ticket can't move from open to resolved. Allowed next statuses: in_progress.",
  ],
  [
    "open",
    "closed",
    "INVALID_STATUS_CHANGE",
    "A ticket can't move from open to closed. Allowed next statuses: in_progress.",
  ],
  [
    "in_progress",
    "in_progress",
    "INVALID_STATUS_CHANGE",
    "A ticket can't move from in_progress to in_progress. Allowed next statuses: open, resolved.",
  ],
  [
    "in_progress",
    "closed",
    "INVALID_STATUS_CHANGE",
    "A ticket can't move from in_progress to closed. Allowed next statuses: open, resolved.",
  ],
  ["resolved", "open", "INVALID_STATUS_CHANGE", FROM_RESOLVED],
  ["resolved", "in_progress", "INVALID_STATUS_CHANGE", FROM_RESOLVED],
  ["resolved", "resolved", "INVALID_STATUS_CHANGE", FROM_RESOLVED],
  ["resolved", "closed", "INVALID_STATUS_CHANGE", FROM_RESOLVED],
  ["closed", "open", "TICKET_CLOSED", FROM_CLOSED],
  ["closed", "in_progress", "TICKET_CLOSED", FROM_CLOSED],
  ["closed", "resolved", "TICKET_CLOSED", FROM_CLOSED],
  ["closed", "closed", "TICKET_CLOSED", FROM_CLOSED],
];

test.each(REJECTED)(
  "rejects %s to %s, names the allowed next statuses and changes nothing",
  async (from, to, code, message) => {
    const { pool, ada, changeStatus } = await startApp();
    const id = await insertTicket(pool, from, ada);
    const before = await savedTickets(pool);

    const response = await changeStatus(id, { status: to });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: { code, message } });
    expect(await savedTickets(pool)).toEqual(before);
  },
);

// These targets need an assignee, but assigning someone wouldn't help here.
test.each([
  ["open", "resolved", "INVALID_STATUS_CHANGE"],
  ["in_progress", "in_progress", "INVALID_STATUS_CHANGE"],
  ["resolved", "in_progress", "INVALID_STATUS_CHANGE"],
  ["closed", "in_progress", "TICKET_CLOSED"],
] as const)(
  "checks the workflow before the assignee: %s to %s",
  async (from, to, code) => {
    const { pool, changeStatus } = await startApp();
    const id = await insertTicket(pool, from);

    const response = await changeStatus(id, { status: to });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe(code);
  },
);

test.each([
  [
    "an open ticket with no assignee can't move to in_progress",
    "open",
    "in_progress",
  ],
  [
    "an in_progress ticket with no assignee can't be resolved",
    "in_progress",
    "resolved",
  ],
] as const)("%s", async (_name, from, to) => {
  const { pool, changeStatus } = await startApp();
  const id = await insertTicket(pool, from);
  const before = await savedTickets(pool);

  const response = await changeStatus(id, { status: to });

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({
    error: {
      code: "ASSIGNEE_REQUIRED",
      message: `A ticket can't be ${to} without an assignee. Assign an agent to it.`,
    },
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("an in_progress ticket with no assignee can move back to open", async () => {
  const { pool, changeStatus } = await startApp();
  const id = await insertTicket(pool, "in_progress");

  const response = await changeStatus(id, { status: "open" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ status: "open", assigneeId: null });
});

test("a ticket can be resolved once someone is assigned", async () => {
  const { pool, ada, changeStatus, assign } = await startApp();
  const id = await insertTicket(pool, "in_progress");
  const rejected = await changeStatus(id, { status: "resolved" });
  expect(rejected.statusCode).toBe(409);
  await assign(id, ada);

  const response = await changeStatus(id, { status: "resolved" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    status: "resolved",
    assigneeId: ada,
  });
});

test("an unknown ticket returns 404", async () => {
  const { changeStatus } = await startApp();

  const response = await changeStatus(12345, { status: "open" });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toEqual({
    error: {
      code: "NOT_FOUND",
      message: "There is no ticket with id 12345.",
    },
  });
});

const NOT_A_STATUS = "must be one of: open, in_progress, resolved, closed";

test.each([
  [{}, ["is required"]],
  [{ status: "done" }, [NOT_A_STATUS]],
  [{ status: "Open" }, [NOT_A_STATUS]],
  [{ status: "" }, [NOT_A_STATUS]],
  [{ status: null }, ["must be a string", NOT_A_STATUS]],
  [{ status: 1 }, ["must be a string", NOT_A_STATUS]],
])("rejects a bad status: %j", async (payload, reasons) => {
  const { pool, ada, changeStatus } = await startApp();
  const id = await insertTicket(pool, "in_progress", ada);
  const before = await savedTickets(pool);

  const response = await changeStatus(id, payload);

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string; reason: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details).toHaveLength(reasons.length);
  expect(details).toEqual(
    expect.arrayContaining(
      reasons.map((reason) => ({ field: "status", reason })),
    ),
  );
  expect(await savedTickets(pool)).toEqual(before);
});

test("rejects an unknown field", async () => {
  const { pool, ada, changeStatus } = await startApp();
  const id = await insertTicket(pool, "in_progress", ada);
  const before = await savedTickets(pool);

  const response = await changeStatus(id, {
    status: "resolved",
    resolution: "Fixed",
  });

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      {
        field: "resolution",
        reason: "not recognised. Allowed fields: status",
      },
    ],
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("rejects a bad ticket id", async () => {
  const { changeStatus } = await startApp();

  const response = await changeStatus("0x10", { status: "open" });

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      { field: "id", reason: "must be a whole number from 1 to 2147483647" },
    ],
  });
});

test("reports every problem at once", async () => {
  const { changeStatus } = await startApp();

  const response = await changeStatus("0x10", { status: "done", note: "x" });

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field }) => field).sort()).toEqual([
    "id",
    "note",
    "status",
  ]);
});

test("a change that waits for a close returns 409", async () => {
  const context = await startApp();
  const { pool, ada, changeStatus } = context;
  const id = await insertTicket(pool, "in_progress", ada);

  const response = await whileLocked(
    context,
    "UPDATE tickets SET status = 'closed', resolution = 'Fixed', closed_at = $2 WHERE id = $1",
    [id, CLOSED_AT],
    () => changeStatus(id, { status: "resolved" }),
  );

  expect(response.statusCode).toBe(409);
  expect(response.json().error.code).toBe("TICKET_CLOSED");
  expect(await savedTickets(pool)).toMatchObject([
    { status: "closed", resolution: "Fixed" },
  ]);
});

test("resolving that waits for an unassignment returns 409", async () => {
  const context = await startApp();
  const { pool, ada, changeStatus } = context;
  const id = await insertTicket(pool, "in_progress", ada);

  const response = await whileLocked(
    context,
    "UPDATE tickets SET assignee_id = NULL WHERE id = $1",
    [id],
    () => changeStatus(id, { status: "resolved" }),
  );

  expect(response.statusCode).toBe(409);
  expect(response.json().error.code).toBe("ASSIGNEE_REQUIRED");
  expect(await savedTickets(pool)).toMatchObject([
    { status: "in_progress", assignee_id: null },
  ]);
});

test("updatedAt is read after waiting for the lock", async () => {
  const context = await startApp();
  const { pool, clock, ada, changeStatus } = context;
  const id = await insertTicket(pool, "in_progress", ada);

  const response = await whileLocked(
    context,
    "SELECT 1 FROM tickets WHERE id = $1 FOR UPDATE",
    [id],
    () => changeStatus(id, { status: "resolved" }),
    () => {
      clock.now = LATER;
    },
  );

  expect(response.statusCode).toBe(200);
  expect(response.json().updatedAt).toBe(LATER);
});
