import type { Pool } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { buildApp } from "../../src/app.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase, runAsAdmin } from "./helpers/database.ts";

const CREATED_AT = "2026-01-02T03:04:05.678Z";
const NOW = "2026-01-05T06:07:08.901Z";
const LATER = "2026-01-05T06:07:10.000Z";
const CLOSED_AT = "2026-01-04T00:00:00.001Z";

const ORIGINAL = {
  title: "Printer on fire",
  description: "Smoke is coming out of tray 2.",
  priority: "high",
};
const CHANGES = {
  title: "Printer smoking",
  description: "The smoke has stopped.",
  priority: "low",
};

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

  const update = (id: number | string, payload: object | string) =>
    injectChecked(app, {
      method: "PATCH",
      url: `/tickets/${id}`,
      headers: { "content-type": "application/json" },
      payload,
    });
  const getTicket = (id: number) =>
    injectChecked(app, { url: `/tickets/${id}` });
  return { pool, schema, clock, ada, update, getTicket };
}

async function insertTicket(
  pool: Pool,
  status: Status = "open",
  assigneeId: number | null = null,
): Promise<number> {
  const closed = status === "closed";
  const result = await pool.query<{ id: number }>(
    `INSERT INTO tickets
       (title, description, requester_email, priority, status, assignee_id,
        resolution, created_at, updated_at, closed_at)
     VALUES ($1, $2, 'requester@example.com', $3, $4, $5, $6, $7, $7, $8)
     RETURNING id`,
    [
      ORIGINAL.title,
      ORIGINAL.description,
      ORIGINAL.priority,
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

/** Checks for exactly these problems, in any order, and that nothing is saved. */
async function expectRejected(
  payload: object | string,
  problems: [string, string][],
) {
  const { pool, update } = await startApp();
  const id = await insertTicket(pool);
  const before = await savedTickets(pool);

  const response = await update(id, payload);

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string; reason: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field, reason }) => [field, reason]).sort()).toEqual(
    problems.sort(),
  );
  expect(await savedTickets(pool)).toEqual(before);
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

test.each(["title", "description", "priority"] as const)(
  "updates only %s",
  async (field) => {
    const { pool, update } = await startApp();
    const id = await insertTicket(pool);
    await insertTicket(pool);
    const [before, other] = await savedTickets(pool);

    const response = await update(id, { [field]: CHANGES[field] });

    expect(response.statusCode).toBe(200);
    expect(await savedTickets(pool)).toEqual([
      {
        ...(before as object),
        [field]: CHANGES[field],
        updated_at: new Date(NOW),
      },
      other,
    ]);
  },
);

test("updates every field at once", async () => {
  const { pool, update } = await startApp();
  const id = await insertTicket(pool);

  const response = await update(id, CHANGES);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    ...CHANGES,
    id,
    requesterEmail: "requester@example.com",
    status: "open",
    assigneeId: null,
    resolution: null,
    createdAt: CREATED_AT,
    updatedAt: NOW,
    closedAt: null,
  });
});

test("returns the ticket it saves", async () => {
  const { pool, update, getTicket } = await startApp();
  const id = await insertTicket(pool);

  const response = await update(id, CHANGES);

  expect(response.statusCode).toBe(200);
  expect((await getTicket(id)).json()).toEqual(response.json());
});

test("saves text exactly as it was sent", async () => {
  const { pool, update } = await startApp();
  const id = await insertTicket(pool);
  const text = {
    title: "  Printer's on fire; DROP TABLE tickets  ",
    description: "Line one\n\tLine two 🔥 ",
  };

  const response = await update(id, text);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject(text);
});

test("changes updatedAt but not createdAt", async () => {
  const { pool, clock, update } = await startApp();
  const id = await insertTicket(pool);

  const first = await update(id, { title: "First" });
  clock.now = LATER;
  const second = await update(id, { title: "Second" });

  expect(first.json()).toMatchObject({ createdAt: CREATED_AT, updatedAt: NOW });
  expect(second.json()).toMatchObject({
    createdAt: CREATED_AT,
    updatedAt: LATER,
  });
});

test("sending the current values still changes updatedAt", async () => {
  const { pool, update } = await startApp();
  const id = await insertTicket(pool);

  const response = await update(id, ORIGINAL);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ ...ORIGINAL, updatedAt: NOW });
});

test.each(["open", "in_progress", "resolved"] as const)(
  "keeps the status and assignee of a ticket that is %s",
  async (status) => {
    const { pool, ada, update } = await startApp();
    const id = await insertTicket(pool, status, ada);

    const response = await update(id, CHANGES);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      ...CHANGES,
      status,
      assigneeId: ada,
    });
  },
);

test.each([
  ["status", "in_progress"],
  ["assigneeId", 1],
  ["id", 99],
  ["requesterEmail", "other@example.com"],
  ["resolution", "Replaced"],
  ["createdAt", NOW],
  ["updatedAt", NOW],
  ["closedAt", NOW],
])("rejects %s, which this endpoint can't change", async (field, value) => {
  await expectRejected({ [field]: value }, [
    [field, "not recognised. Allowed fields: title, description, priority"],
  ]);
});

test("a valid field sent with status changes nothing", async () => {
  await expectRejected({ title: "Printer smoking", status: "resolved" }, [
    ["status", "not recognised. Allowed fields: title, description, priority"],
  ]);
});

test("updating a closed ticket returns 409 and changes nothing", async () => {
  const { pool, ada, update } = await startApp();
  const id = await insertTicket(pool, "closed", ada);
  const before = await savedTickets(pool);

  const response = await update(id, CHANGES);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({
    error: {
      code: "TICKET_CLOSED",
      message: "A closed ticket can't be updated.",
    },
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test("an unknown ticket returns 404", async () => {
  const { pool, update } = await startApp();
  await insertTicket(pool);
  const before = await savedTickets(pool);

  const response = await update(12345, CHANGES);

  expect(response.statusCode).toBe(404);
  expect(response.json()).toEqual({
    error: {
      code: "NOT_FOUND",
      message: "There is no ticket with id 12345.",
    },
  });
  expect(await savedTickets(pool)).toEqual(before);
});

test.each([
  ["title", ""],
  ["title", " \n "],
  ["description", ""],
  ["description", " \n "],
])("rejects a blank %s: %j", async (field, value) => {
  await expectRejected({ [field]: value }, [[field, "must not be blank"]]);
});

test.each(["title", "description"])(
  "rejects a NUL character in %s",
  async (field) => {
    await expectRejected({ [field]: "Printer\u0000" }, [
      [field, "must not contain a NUL character"],
    ]);
  },
);

test.each([
  ["title", 5],
  ["title", null],
  ["description", 5],
  ["description", null],
])("rejects %s when it isn't text: %j", async (field, value) => {
  await expectRejected({ [field]: value }, [[field, "must be a string"]]);
});

test("accepts a title of 120 characters", async () => {
  const { pool, update } = await startApp();
  const id = await insertTicket(pool);
  const title = "x".repeat(120);

  const response = await update(id, { title });

  expect(response.statusCode).toBe(200);
  expect(response.json().title).toBe(title);
});

test("rejects a title of 121 characters", async () => {
  await expectRejected({ title: "x".repeat(121) }, [
    ["title", "must be at most 120 characters"],
  ]);
});

test.each(["low", "medium", "high", "urgent"])(
  "accepts priority %s",
  async (priority) => {
    const { pool, update } = await startApp();
    const id = await insertTicket(pool);

    const response = await update(id, { priority });

    expect(response.statusCode).toBe(200);
    expect(response.json().priority).toBe(priority);
  },
);

test("rejects an unknown priority", async () => {
  await expectRejected({ priority: "critical" }, [
    ["priority", "must be one of: low, medium, high, urgent"],
  ]);
});

test("rejects an empty update", async () => {
  await expectRejected({}, [["body", "must have at least one field"]]);
});

test.each(["null", "[]", '"title"'])(
  "rejects a body that isn't an object: %s",
  async (payload) => {
    await expectRejected(payload, [["body", "must be a JSON object"]]);
  },
);

test("rejects a bad ticket id", async () => {
  const { update } = await startApp();

  const response = await update("0x10", CHANGES);

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      { field: "id", reason: "must be a whole number from 1 to 2147483647" },
    ],
  });
});

test("reports every problem at once", async () => {
  const { update } = await startApp();

  const response = await update("0x10", {
    title: "",
    description: 5,
    priority: "critical",
    status: "closed",
  });

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field }) => field).sort()).toEqual([
    "description",
    "id",
    "priority",
    "status",
    "title",
  ]);
});

test("an update that waits for a close returns 409", async () => {
  const context = await startApp();
  const { pool, ada, update } = context;
  const id = await insertTicket(pool, "resolved", ada);

  const response = await whileLocked(
    context,
    "UPDATE tickets SET status = 'closed', resolution = 'Fixed', closed_at = $2 WHERE id = $1",
    [id, CLOSED_AT],
    () => update(id, CHANGES),
  );

  expect(response.statusCode).toBe(409);
  expect(response.json().error.code).toBe("TICKET_CLOSED");
  expect(await savedTickets(pool)).toMatchObject([
    { ...ORIGINAL, status: "closed", resolution: "Fixed" },
  ]);
});

test("an update that waits for an assignment keeps both changes", async () => {
  const context = await startApp();
  const { pool, ada, update } = context;
  const id = await insertTicket(pool);

  const response = await whileLocked(
    context,
    "UPDATE tickets SET status = 'in_progress', assignee_id = $2 WHERE id = $1",
    [id, ada],
    () => update(id, CHANGES),
  );

  expect(response.statusCode).toBe(200);
  expect(await savedTickets(pool)).toMatchObject([
    { ...CHANGES, status: "in_progress", assignee_id: ada },
  ]);
});

test("updatedAt is read after waiting for the lock", async () => {
  const context = await startApp();
  const { pool, clock, update } = context;
  const id = await insertTicket(pool);

  const response = await whileLocked(
    context,
    "SELECT 1 FROM tickets WHERE id = $1 FOR UPDATE",
    [id],
    () => update(id, CHANGES),
    () => {
      clock.now = LATER;
    },
  );

  expect(response.statusCode).toBe(200);
  expect(response.json().updatedAt).toBe(LATER);
});
