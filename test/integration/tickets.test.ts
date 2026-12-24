import type { Pool } from "pg";
import { expect, onTestFinished, test } from "vitest";
import { buildApp } from "../../src/app.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase } from "./helpers/database.ts";

const NOW = "2026-01-02T03:04:05.678Z";
const VALID_TICKET = {
  title: "Printer on fire",
  description: "Smoke is coming out of tray 2.",
  requesterEmail: "requester@example.com",
};

/** The app with an empty database and a clock that always says NOW. */
async function startApp() {
  const { pool } = await createTestDatabase();
  const app = buildApp(pool, {}, () => new Date(NOW));
  onTestFinished(() => app.close());
  const postTicket = (payload: object) =>
    injectChecked(app, { method: "POST", url: "/tickets", payload });
  const getTicket = (id: number | string) =>
    injectChecked(app, { url: `/tickets/${id}` });
  return { pool, postTicket, getTicket };
}

async function countTickets(pool: Pool): Promise<number> {
  const result = await pool.query("SELECT 1 FROM tickets");
  return result.rows.length;
}

/** Checks for exactly these problems, in any order, and that nothing is saved. */
async function expectRejected(payload: object, problems: [string, string][]) {
  const { pool, postTicket } = await startApp();

  const response = await postTicket(payload);

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string; reason: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field, reason }) => [field, reason]).sort()).toEqual(
    problems.sort(),
  );
  expect(await countTickets(pool)).toBe(0);
}

test("creates a ticket and returns it with its Location", async () => {
  const { postTicket } = await startApp();

  const response = await postTicket({ ...VALID_TICKET, priority: "high" });

  expect(response.statusCode).toBe(201);
  const ticket = response.json();
  expect(ticket).toMatchObject({ ...VALID_TICKET, priority: "high" });
  expect(response.headers.location).toBe(`/tickets/${ticket.id}`);
});

test("sets the id, status, assignee and timestamps itself", async () => {
  const { postTicket } = await startApp();

  const first = await postTicket(VALID_TICKET);
  const second = await postTicket(VALID_TICKET);

  expect(first.json()).toMatchObject({
    id: expect.any(Number),
    status: "open",
    assigneeId: null,
    resolution: null,
    createdAt: NOW,
    updatedAt: NOW,
    closedAt: null,
  });
  expect(second.json().id).not.toBe(first.json().id);
});

test("saves the ticket it returns", async () => {
  const { pool, postTicket } = await startApp();

  const response = await postTicket({ ...VALID_TICKET, priority: "urgent" });

  const result = await pool.query("SELECT * FROM tickets");
  expect(result.rows).toEqual([
    {
      id: response.json().id,
      title: VALID_TICKET.title,
      description: VALID_TICKET.description,
      requester_email: VALID_TICKET.requesterEmail,
      priority: "urgent",
      status: "open",
      assignee_id: null,
      resolution: null,
      created_at: new Date(NOW),
      updated_at: new Date(NOW),
      closed_at: null,
    },
  ]);
});

test("uses the current time when no clock is given", async () => {
  const { pool } = await createTestDatabase();
  const app = buildApp(pool);
  onTestFinished(() => app.close());
  const before = Date.now();

  const response = await injectChecked(app, {
    method: "POST",
    url: "/tickets",
    payload: VALID_TICKET,
  });

  const createdAt = Date.parse(response.json().createdAt);
  expect(createdAt).toBeGreaterThanOrEqual(before);
  expect(createdAt).toBeLessThanOrEqual(Date.now());
});

test("saves text exactly as it was sent", async () => {
  const { postTicket } = await startApp();
  const text = {
    title: "  Printer's on fire; DROP TABLE tickets  ",
    description: "Line one\n\tLine two 🔥 ",
  };

  const response = await postTicket({ ...VALID_TICKET, ...text });

  expect(response.statusCode).toBe(201);
  expect(response.json()).toMatchObject(text);
});

test.each([1, 120])("accepts a title of %i characters", async (length) => {
  const { postTicket } = await startApp();
  const title = "x".repeat(length);

  const response = await postTicket({ ...VALID_TICKET, title });

  expect(response.statusCode).toBe(201);
  expect(response.json().title).toBe(title);
});

test("defaults priority to medium", async () => {
  const { postTicket } = await startApp();

  const response = await postTicket(VALID_TICKET);

  expect(response.statusCode).toBe(201);
  expect(response.json().priority).toBe("medium");
});

test.each(["low", "medium", "high", "urgent"])(
  "accepts priority %s",
  async (priority) => {
    const { postTicket } = await startApp();

    const response = await postTicket({ ...VALID_TICKET, priority });

    expect(response.statusCode).toBe(201);
    expect(response.json().priority).toBe(priority);
  },
);

test.each(["title", "description", "requesterEmail"])(
  "rejects a missing %s",
  async (field) => {
    await expectRejected({ ...VALID_TICKET, [field]: undefined }, [
      [field, "is required"],
    ]);
  },
);

test.each([
  ["title", ""],
  ["title", " \n "],
  ["description", ""],
  ["description", " \n "],
])("rejects a blank %s: %j", async (field, value) => {
  await expectRejected({ ...VALID_TICKET, [field]: value }, [
    [field, "must not be blank"],
  ]);
});

test.each(["title", "description"])(
  "rejects a NUL character in %s",
  async (field) => {
    await expectRejected({ ...VALID_TICKET, [field]: "Printer\u0000" }, [
      [field, "must not contain a NUL character"],
    ]);
  },
);

test("rejects a title of 121 characters", async () => {
  await expectRejected({ ...VALID_TICKET, title: "x".repeat(121) }, [
    ["title", "must be at most 120 characters"],
  ]);
});

test.each(["not-an-email", "", "a\u0000@example.com"])(
  "rejects an invalid email: %j",
  async (requesterEmail) => {
    await expectRejected({ ...VALID_TICKET, requesterEmail }, [
      ["requesterEmail", "must be a valid email"],
    ]);
  },
);

test("rejects an unknown priority", async () => {
  await expectRejected({ ...VALID_TICKET, priority: "critical" }, [
    ["priority", "must be one of: low, medium, high, urgent"],
  ]);
});

test("reports every problem at once", async () => {
  await expectRejected({ requesterEmail: "nope", priority: "critical" }, [
    ["title", "is required"],
    ["description", "is required"],
    ["requesterEmail", "must be a valid email"],
    ["priority", "must be one of: low, medium, high, urgent"],
  ]);
});

test.each([
  ["id", 99],
  ["status", "closed"],
  ["assigneeId", 1],
  ["resolution", "Replaced"],
  ["createdAt", NOW],
  ["updatedAt", NOW],
  ["closedAt", NOW],
])("rejects %s, which clients can't set", async (field, value) => {
  await expectRejected({ ...VALID_TICKET, [field]: value }, [
    [
      field,
      "not recognised. Allowed fields: title, description, requesterEmail, priority",
    ],
  ]);
});

test.each([
  ["title", 5],
  ["title", null],
  ["description", 5],
  ["description", null],
])("rejects %s when it isn't text: %j", async (field, value) => {
  await expectRejected({ ...VALID_TICKET, [field]: value }, [
    [field, "must be a string"],
  ]);
});

test("gives each ticket its own Location", async () => {
  const { postTicket } = await startApp();
  const first = await postTicket(VALID_TICKET);

  const second = await postTicket(VALID_TICKET);

  expect(second.headers.location).toBe(`/tickets/${second.json().id}`);
  expect(second.headers.location).not.toBe(first.headers.location);
});

test("returns a new ticket exactly as it was created", async () => {
  const { postTicket, getTicket } = await startApp();
  const created = await postTicket(VALID_TICKET);
  await postTicket({ ...VALID_TICKET, title: "Another ticket" });

  const response = await getTicket(created.json().id);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual(created.json());
});

// Uses SQL because no endpoint can assign or close a ticket yet.
test("returns every field of a closed, assigned ticket", async () => {
  const { pool, getTicket } = await startApp();
  const agent = await pool.query<{ id: number }>(
    "INSERT INTO agents (name, email, created_at) VALUES ('Ada', 'ada@example.com', $1) RETURNING id",
    [NOW],
  );
  const agentId = agent.rows[0]!.id;
  const ticket = await pool.query<{ id: number }>(
    `INSERT INTO tickets
       (title, description, requester_email, priority, status, assignee_id,
        resolution, created_at, updated_at, closed_at)
     VALUES ($1, $2, $3, 'high', 'closed', $4, 'Replaced the fuser.', $5, $6, $7)
     RETURNING id`,
    [
      VALID_TICKET.title,
      VALID_TICKET.description,
      VALID_TICKET.requesterEmail,
      agentId,
      NOW,
      "2026-01-04T00:00:00.002Z",
      "2026-01-03T00:00:00.001Z",
    ],
  );
  const ticketId = ticket.rows[0]!.id;

  const response = await getTicket(ticketId);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    ...VALID_TICKET,
    id: ticketId,
    priority: "high",
    status: "closed",
    assigneeId: agentId,
    resolution: "Replaced the fuser.",
    createdAt: NOW,
    updatedAt: "2026-01-04T00:00:00.002Z",
    closedAt: "2026-01-03T00:00:00.001Z",
  });
});

test.each([999, 2147483647])(
  "returns 404 for an id with no ticket: %s",
  async (id) => {
    const { postTicket, getTicket } = await startApp();
    await postTicket(VALID_TICKET);

    const response = await getTicket(id);

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: {
        code: "NOT_FOUND",
        message: `There is no ticket with id ${id}.`,
      },
    });
  },
);

const INVALID_ID = {
  field: "id",
  reason: "must be a whole number from 1 to 2147483647",
};

test.each([
  "0x10",
  "1e1",
  "1.0",
  "1.5",
  "+5",
  "-1",
  "0",
  "007",
  "abc",
  "",
  " ",
  " 5",
  "5\n",
  "2147483648",
])("rejects an id that isn't a plain whole number in range: %j", async (id) => {
  const { getTicket } = await startApp();

  const response = await getTicket(encodeURIComponent(id));

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [INVALID_ID],
  });
});

test("reports a bad id and an unknown query parameter together", async () => {
  const { getTicket } = await startApp();

  const response = await getTicket("0x10?x=1");

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      INVALID_ID,
      { field: "x", reason: "not recognised. No parameters are allowed" },
    ],
  });
});
