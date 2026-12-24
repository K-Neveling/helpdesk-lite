import { expect, onTestFinished, test } from "vitest";
import { buildApp } from "../../src/app.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase } from "./helpers/database.ts";

const NOW = "2026-01-02T03:04:05.678Z";
const STATUSES = ["open", "in_progress", "resolved", "closed"];
const PRIORITIES = ["low", "medium", "high", "urgent"];

interface TicketFields {
  status?: string;
  priority?: string;
  assigneeId?: number | null;
}

/**
 * The app with an empty database. Agents and tickets are inserted with SQL, so
 * a ticket can start with any status and assignee.
 */
async function startApp() {
  const { pool } = await createTestDatabase();
  const app = buildApp(pool);
  onTestFinished(() => app.close());

  const addAgent = async (name: string): Promise<number> => {
    const { rows } = await pool.query<{ id: number }>(
      `INSERT INTO agents (name, email, created_at)
       VALUES ($1, $2, $3) RETURNING id`,
      [name, `${name}@example.com`, NOW],
    );
    return rows[0]!.id;
  };
  const addTicket = async ({
    status = "open",
    priority = "medium",
    assigneeId = null,
  }: TicketFields = {}): Promise<number> => {
    const closed = status === "closed";
    const { rows } = await pool.query<{ id: number }>(
      `INSERT INTO tickets
         (title, description, requester_email, status, priority, assignee_id,
          resolution, created_at, updated_at, closed_at)
       VALUES ('Printer on fire', 'Smoke is coming out of tray 2.',
               'requester@example.com', $1, $2, $3, $4, $5, $5, $6)
       RETURNING id`,
      [
        status,
        priority,
        assigneeId,
        closed ? "Fixed" : null,
        NOW,
        closed ? NOW : null,
      ],
    );
    return rows[0]!.id;
  };
  const listTickets = (query: string) =>
    injectChecked(app, { url: `/tickets${query}` });
  /** Checks that the list has exactly these tickets, in this order. */
  const expectListed = async (query: string, ids: number[]) => {
    const response = await listTickets(query);

    expect(response.statusCode).toBe(200);
    const { items, total } = response.json() as {
      items: { id: number }[];
      total: number;
    };
    expect(items.map(({ id }) => id)).toEqual(ids);
    expect(total).toBe(ids.length);
  };
  return { addAgent, addTicket, listTickets, expectListed };
}

/** Checks for exactly these problems, in any order. */
async function expectRejected(query: string, problems: [string, string][]) {
  const { listTickets } = await startApp();

  const response = await listTickets(query);

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string; reason: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field, reason }) => [field, reason]).sort()).toEqual(
    problems.sort(),
  );
}

test.each(STATUSES)("returns only tickets with status %s", async (status) => {
  const { addTicket, expectListed } = await startApp();
  const ids = new Map<string, number>();
  for (const each of STATUSES) ids.set(each, await addTicket({ status: each }));

  await expectListed(`?status=${status}`, [ids.get(status)!]);
});

test.each(PRIORITIES)(
  "returns only tickets with priority %s",
  async (priority) => {
    const { addTicket, expectListed } = await startApp();
    const ids = new Map<string, number>();
    for (const each of PRIORITIES) {
      ids.set(each, await addTicket({ priority: each }));
    }

    await expectListed(`?priority=${priority}`, [ids.get(priority)!]);
  },
);

test("returns only tickets assigned to the agent", async () => {
  const { addAgent, addTicket, expectListed } = await startApp();
  const ada = await addAgent("ada");
  const grace = await addAgent("grace");
  const first = await addTicket({ assigneeId: ada });
  await addTicket({ assigneeId: grace });
  await addTicket();
  const last = await addTicket({ assigneeId: ada });

  await expectListed(`?assigneeId=${ada}`, [last, first]);
});

test("returns only unassigned tickets for assigneeId=none", async () => {
  const { addAgent, addTicket, expectListed } = await startApp();
  const ada = await addAgent("ada");
  const unassigned = await addTicket();
  await addTicket({ assigneeId: ada });

  await expectListed("?assigneeId=none", [unassigned]);
});

test("combines assigneeId=none with a status", async () => {
  const { addAgent, addTicket, expectListed } = await startApp();
  const ada = await addAgent("ada");
  const match = await addTicket({ status: "in_progress" });
  await addTicket({ status: "in_progress", assigneeId: ada });
  await addTicket({ status: "open" });

  await expectListed("?status=in_progress&assigneeId=none", [match]);
});

test("combines status and assigneeId", async () => {
  const { addAgent, addTicket, expectListed } = await startApp();
  const ada = await addAgent("ada");
  const grace = await addAgent("grace");
  const match = await addTicket({ status: "in_progress", assigneeId: ada });
  await addTicket({ status: "in_progress", assigneeId: grace });
  await addTicket({ status: "resolved", assigneeId: ada });

  await expectListed(`?status=in_progress&assigneeId=${ada}`, [match]);
});

test("combines all three filters", async () => {
  const { addAgent, addTicket, expectListed } = await startApp();
  const ada = await addAgent("ada");
  const wanted = { status: "in_progress", priority: "urgent", assigneeId: ada };
  const match = await addTicket(wanted);
  // Each of these breaks only one filter.
  await addTicket({ ...wanted, status: "resolved" });
  await addTicket({ ...wanted, priority: "high" });
  await addTicket({ ...wanted, assigneeId: null });

  await expectListed(`?status=in_progress&priority=urgent&assigneeId=${ada}`, [
    match,
  ]);
});

test("pages through filtered tickets, newest first, with the filtered total", async () => {
  const { addTicket, listTickets } = await startApp();
  const urgent: number[] = [];
  for (let i = 0; i < 3; i++) {
    urgent.unshift(await addTicket({ priority: "urgent" }));
    await addTicket({ priority: "low" });
  }

  const first = await listTickets("?priority=urgent&page=1&pageSize=2");
  const second = await listTickets("?priority=urgent&page=2&pageSize=2");

  expect(first.json()).toMatchObject({
    items: [{ id: urgent[0] }, { id: urgent[1] }],
    page: 1,
    pageSize: 2,
    total: 3,
  });
  expect(second.json()).toMatchObject({
    items: [{ id: urgent[2] }],
    page: 2,
    pageSize: 2,
    total: 3,
  });
});

test("returns an empty list and a total of 0 when nothing matches", async () => {
  const { addTicket, expectListed } = await startApp();
  await addTicket({ status: "open" });

  await expectListed("?status=closed", []);
});

test.each([999, 2147483647])(
  "returns an empty list for an agent that doesn't exist: %i",
  async (assigneeId) => {
    const { addTicket, expectListed } = await startApp();
    await addTicket();

    await expectListed(`?assigneeId=${assigneeId}`, []);
  },
);

const INVALID_STATUS = "must be one of: open, in_progress, resolved, closed";
const INVALID_PRIORITY = "must be one of: low, medium, high, urgent";
const INVALID_ASSIGNEE = "must be a whole number from 1 to 2147483647, or none";

test.each(["pending", "OPEN", ""])(
  "rejects an invalid status: %j",
  async (status) => {
    await expectRejected(`?status=${status}`, [["status", INVALID_STATUS]]);
  },
);

test.each(["critical", "HIGH", ""])(
  "rejects an invalid priority: %j",
  async (priority) => {
    await expectRejected(`?priority=${priority}`, [
      ["priority", INVALID_PRIORITY],
    ]);
  },
);

test.each([
  "0",
  "-1",
  "007",
  "0x10",
  "1e1",
  "1.0",
  "NONE",
  "null",
  "",
  "2147483648",
])("rejects an invalid assigneeId: %j", async (assigneeId) => {
  await expectRejected(`?assigneeId=${assigneeId}`, [
    ["assigneeId", INVALID_ASSIGNEE],
  ]);
});

test.each([
  ["status", "open"],
  ["priority", "low"],
  ["assigneeId", "none"],
])("rejects a repeated %s", async (name, value) => {
  await expectRejected(`?${name}=${value}&${name}=${value}`, [
    [name, "must be given only once"],
  ]);
});

test("reports every invalid filter and a bad page together", async () => {
  await expectRejected("?status=x&priority=x&assigneeId=x&page=0", [
    ["status", INVALID_STATUS],
    ["priority", INVALID_PRIORITY],
    ["assigneeId", INVALID_ASSIGNEE],
    ["page", "must be a whole number from 1 to 2147483647"],
  ]);
});

test("names the filters in the allowed parameters", async () => {
  await expectRejected("?asignee=7", [
    [
      "asignee",
      "not recognised. Allowed parameters: page, pageSize, status, priority, assigneeId",
    ],
  ]);
});

test("combines assigneeId=none with a priority", async () => {
  const { addAgent, addTicket, expectListed } = await startApp();
  const ada = await addAgent("ada");
  const match = await addTicket({ priority: "urgent" });
  await addTicket({ priority: "low" });
  await addTicket({ priority: "urgent", assigneeId: ada });

  await expectListed("?priority=urgent&assigneeId=none", [match]);
});

test("lists filtered tickets newest first, whatever their priority", async () => {
  const { addTicket, expectListed } = await startApp();
  const ids: number[] = [];
  for (const priority of ["medium", "urgent", "low", "high"]) {
    ids.unshift(await addTicket({ priority }));
  }

  await expectListed("?status=open", ids);
});

test.each([" ", " 5", "5\n", "+5", " none"])(
  "rejects an assigneeId with extra characters: %j",
  async (assigneeId) => {
    await expectRejected(`?assigneeId=${encodeURIComponent(assigneeId)}`, [
      ["assigneeId", INVALID_ASSIGNEE],
    ]);
  },
);
