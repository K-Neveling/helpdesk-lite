import type { Pool } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { buildApp } from "../../src/app.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase, runAsAdmin } from "./helpers/database.ts";

const NOW = "2026-01-02T03:04:05.678Z";
const VALID_AGENT = { name: "Ada Lovelace", email: "ada@example.com" };
const EMAIL_IN_USE = {
  error: {
    code: "EMAIL_IN_USE",
    message: "An agent with this email already exists.",
  },
};

/** The app with an empty database and a clock that always says NOW. */
async function startApp() {
  const { pool, schema } = await createTestDatabase();
  const app = buildApp(pool, {}, () => new Date(NOW));
  onTestFinished(() => app.close());
  const postAgent = (payload: object) =>
    injectChecked(app, { method: "POST", url: "/agents", payload });
  const getAgent = (id: number | string) =>
    injectChecked(app, { url: `/agents/${id}` });
  const listAgents = (query = "") =>
    injectChecked(app, { url: `/agents${query}` });
  return { pool, schema, postAgent, getAgent, listAgents };
}

async function savedEmails(pool: Pool): Promise<string[]> {
  const result = await pool.query<{ email: string }>(
    "SELECT email FROM agents ORDER BY id",
  );
  return result.rows.map((row) => row.email);
}

/** Checks for exactly these problems, in any order, and that nothing is saved. */
async function expectRejected(payload: object, problems: [string, string][]) {
  const { pool, postAgent } = await startApp();

  const response = await postAgent(payload);

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error as {
    code: string;
    details: { field: string; reason: string }[];
  };
  expect(code).toBe("VALIDATION_FAILED");
  expect(details.map(({ field, reason }) => [field, reason]).sort()).toEqual(
    problems.sort(),
  );
  expect(await savedEmails(pool)).toEqual([]);
}

/** A valid email of exactly this many characters. */
function emailOfLength(length: number): string {
  const domain = "@example.com";
  return "a".repeat(length - domain.length) + domain;
}

test("creates an agent and returns it with its Location", async () => {
  const { postAgent } = await startApp();

  const response = await postAgent(VALID_AGENT);

  expect(response.statusCode).toBe(201);
  const agent = response.json();
  expect(agent).toEqual({
    ...VALID_AGENT,
    id: expect.any(Number),
    openTicketCount: 0,
    createdAt: NOW,
  });
  expect(response.headers.location).toBe(`/agents/${agent.id}`);
});

test("saves the agent it returns", async () => {
  const { pool, postAgent } = await startApp();

  const response = await postAgent(VALID_AGENT);

  const result = await pool.query("SELECT * FROM agents");
  expect(result.rows).toEqual([
    { ...VALID_AGENT, id: response.json().id, created_at: new Date(NOW) },
  ]);
});

test("saves the name and email exactly as they were sent", async () => {
  const { postAgent, getAgent } = await startApp();
  const agent = { name: "  Zoë O'Neil 🔥 ", email: "Zoe.ONeil@Example.com" };

  const created = await postAgent(agent);

  expect(created.statusCode).toBe(201);
  const response = await getAgent(created.json().id);
  expect(response.json()).toMatchObject(agent);
});

test("two agents can have the same name", async () => {
  const { postAgent } = await startApp();
  await postAgent(VALID_AGENT);

  const response = await postAgent({
    ...VALID_AGENT,
    email: "other@example.com",
  });

  expect(response.statusCode).toBe(201);
});

test.each(["ada@example.com", "ADA@Example.com"])(
  "rejects an email already in use, whatever the case: %s",
  async (email) => {
    const { pool, postAgent } = await startApp();
    await postAgent(VALID_AGENT);

    const response = await postAgent({ name: "Another Ada", email });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual(EMAIL_IN_USE);
    expect(await savedEmails(pool)).toEqual([VALID_AGENT.email]);
  },
);

test("two requests at once with the same email give one 201 and one 409", async () => {
  const { pool, postAgent } = await startApp();

  const responses = await Promise.all([
    postAgent(VALID_AGENT),
    postAgent({ ...VALID_AGENT, email: "ADA@example.com" }),
  ]);

  expect(responses.map((response) => response.statusCode).sort()).toEqual([
    201, 409,
  ]);
  const rejected = responses.find((response) => response.statusCode === 409);
  expect(rejected!.json()).toEqual(EMAIL_IN_USE);
  expect(await savedEmails(pool)).toHaveLength(1);
});

// Forces the overlap that the test above leaves to timing.
test("a request that waits for another insert of the same email returns 409", async () => {
  const { pool, schema, postAgent } = await startApp();
  const other = await pool.connect();
  try {
    await other.query("BEGIN");
    await other.query(
      "INSERT INTO agents (name, email, created_at) VALUES ('Ada', $1, $2)",
      [VALID_AGENT.email, NOW],
    );

    const request = postAgent(VALID_AGENT);
    const [response] = await Promise.all([
      request,
      vi
        .waitFor(async () => {
          const waiting = await runAsAdmin(
            "SELECT 1 FROM pg_stat_activity WHERE application_name = $1 AND wait_event_type = 'Lock'",
            [schema],
          );
          expect(waiting.rowCount).toBe(1);
        })
        .then(() => other.query("COMMIT")),
    ]);

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual(EMAIL_IN_USE);
    expect(await savedEmails(pool)).toEqual([VALID_AGENT.email]);
  } finally {
    // Closes the connection, so a failed test can't leave the insert open.
    other.release(true);
  }
});

test.each(["name", "email"])("rejects a missing %s", async (field) => {
  await expectRejected({ ...VALID_AGENT, [field]: undefined }, [
    [field, "is required"],
  ]);
});

test.each(["", " \n "])("rejects a blank name: %j", async (name) => {
  await expectRejected({ ...VALID_AGENT, name }, [
    ["name", "must not be blank"],
  ]);
});

test("rejects a NUL character in the name", async () => {
  await expectRejected({ ...VALID_AGENT, name: "Ada\u0000" }, [
    ["name", "must not contain a NUL character"],
  ]);
});

test.each(["not-an-email", "", "a\u0000@example.com"])(
  "rejects an invalid email: %j",
  async (email) => {
    await expectRejected({ ...VALID_AGENT, email }, [
      ["email", "must be a valid email"],
    ]);
  },
);

test("accepts an email of 254 characters", async () => {
  const { postAgent } = await startApp();
  const email = emailOfLength(254);

  const response = await postAgent({ ...VALID_AGENT, email });

  expect(response.statusCode).toBe(201);
  expect(response.json().email).toBe(email);
});

test("rejects an email of 255 characters", async () => {
  await expectRejected({ ...VALID_AGENT, email: emailOfLength(255) }, [
    ["email", "must be at most 254 characters"],
  ]);
});

test.each([
  ["name", 5],
  ["name", null],
  ["email", 5],
  ["email", null],
])("rejects %s when it isn't text: %j", async (field, value) => {
  await expectRejected({ ...VALID_AGENT, [field]: value }, [
    [field, "must be a string"],
  ]);
});

test.each([
  ["id", 99],
  ["openTicketCount", 3],
  ["createdAt", NOW],
])("rejects %s, which clients can't set", async (field, value) => {
  await expectRejected({ ...VALID_AGENT, [field]: value }, [
    [field, "not recognised. Allowed fields: name, email"],
  ]);
});

test("reports every problem at once", async () => {
  await expectRejected({ email: "nope", nmae: "Ada" }, [
    ["name", "is required"],
    ["email", "must be a valid email"],
    ["nmae", "not recognised. Allowed fields: name, email"],
  ]);
});

// "Élise" would come before "Zoe" in the database's own en_US order.
test("lists agents by name whatever the case or database language, then by id", async () => {
  const { postAgent, listAgents } = await startApp();
  const names = ["Zoe", "bob", "ada", "Élise", "Ada", "élan", "Cy"];
  for (const [index, name] of names.entries()) {
    await postAgent({ name, email: `agent${index}@example.com` });
  }

  const response = await listAgents();

  expect(response.statusCode).toBe(200);
  expect(
    response.json().items.map((agent: { name: string }) => agent.name),
  ).toEqual(["ada", "Ada", "bob", "Cy", "Zoe", "élan", "Élise"]);
});

test("lists agents with the same name by id, not by where they are stored", async () => {
  const { pool, postAgent, listAgents } = await startApp();
  const first = await postAgent(VALID_AGENT);
  const second = await postAgent({ ...VALID_AGENT, email: "b@example.com" });
  // PostgreSQL saves an updated row in a new place, after the second agent.
  await pool.query("UPDATE agents SET name = name WHERE id = $1", [
    first.json().id,
  ]);

  const response = await listAgents();

  expect(response.json()).toEqual({ items: [first.json(), second.json()] });
});

test("lists agents exactly as they were created", async () => {
  const { postAgent, listAgents } = await startApp();
  const created = await postAgent(VALID_AGENT);

  const response = await listAgents();

  expect(response.json()).toEqual({ items: [created.json()] });
});

test("returns an empty list when there are no agents", async () => {
  const { listAgents } = await startApp();

  const response = await listAgents();

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ items: [] });
});

test("the list rejects an unknown query parameter", async () => {
  const { listAgents } = await startApp();

  const response = await listAgents("?page=1");

  expect(response.statusCode).toBe(400);
  expect(response.json().error).toMatchObject({
    code: "VALIDATION_FAILED",
    details: [
      { field: "page", reason: "not recognised. No parameters are allowed" },
    ],
  });
});

test("returns one agent", async () => {
  const { postAgent, getAgent } = await startApp();
  const created = await postAgent(VALID_AGENT);
  await postAgent({ name: "Bob", email: "bob@example.com" });

  const response = await getAgent(created.json().id);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual(created.json());
});

test.each([999, 2147483647])(
  "returns 404 for an id with no agent: %s",
  async (id) => {
    const { postAgent, getAgent } = await startApp();
    await postAgent(VALID_AGENT);

    const response = await getAgent(id);

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: "NOT_FOUND", message: `There is no agent with id ${id}.` },
    });
  },
);

test.each(["0x10", "1e1", "0", "007", "abc", "", "2147483648"])(
  "rejects an id that isn't a plain whole number in range: %j",
  async (id) => {
    const { getAgent } = await startApp();

    const response = await getAgent(id);

    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({
      code: "VALIDATION_FAILED",
      details: [
        { field: "id", reason: "must be a whole number from 1 to 2147483647" },
      ],
    });
  },
);

// Uses SQL because no endpoint can assign or close a ticket yet.
test("counts only the agent's open and in_progress tickets", async () => {
  const { pool, postAgent, getAgent, listAgents } = await startApp();
  const ada = (await postAgent(VALID_AGENT)).json().id as number;
  const bob = (
    await postAgent({ name: "Bob", email: "bob@example.com" })
  ).json().id as number;
  const cy = (await postAgent({ name: "Cy", email: "cy@example.com" })).json()
    .id as number;
  const tickets: [string, number | null][] = [
    ["open", ada],
    ["in_progress", ada],
    ["in_progress", ada],
    ["resolved", ada],
    ["closed", ada],
    ["open", bob],
    ["open", null],
  ];
  for (const [status, assigneeId] of tickets) {
    const closed = status === "closed";
    await pool.query(
      `INSERT INTO tickets
         (title, description, requester_email, status, assignee_id,
          resolution, created_at, updated_at, closed_at)
       VALUES ('Printer', 'On fire', 'requester@example.com', $1, $2, $3, $4, $4, $5)`,
      [status, assigneeId, closed ? "Fixed" : null, NOW, closed ? NOW : null],
    );
  }

  const list = await listAgents();

  expect(
    list
      .json()
      .items.map((agent: { id: number; openTicketCount: number }) => [
        agent.id,
        agent.openTicketCount,
      ]),
  ).toEqual([
    [ada, 3],
    [bob, 1],
    [cy, 0],
  ]);
  expect((await getAgent(ada)).json().openTicketCount).toBe(3);
  expect((await getAgent(cy)).json().openTicketCount).toBe(0);
});
