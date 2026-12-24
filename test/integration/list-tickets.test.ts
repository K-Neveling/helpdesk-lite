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

/** The app with an empty database. Each ticket is created at the time given. */
async function startApp() {
  const { pool } = await createTestDatabase();
  let now = NOW;
  const app = buildApp(pool, {}, () => new Date(now));
  onTestFinished(() => app.close());

  const createTicket = async (createdAt = NOW): Promise<{ id: number }> => {
    now = createdAt;
    const response = await injectChecked(app, {
      method: "POST",
      url: "/tickets",
      payload: VALID_TICKET,
    });
    expect(response.statusCode).toBe(201);
    return response.json();
  };
  /** Creates tickets one at a time, and returns their ids in list order. */
  const createTickets = async (count: number): Promise<number[]> => {
    const ids: number[] = [];
    for (let i = 0; i < count; i++) ids.unshift((await createTicket()).id);
    return ids;
  };
  const listTickets = (query = "") =>
    injectChecked(app, { url: `/tickets${query}` });
  return { app, createTicket, createTickets, listTickets };
}

function idsOf(page: { items: { id: number }[] }): number[] {
  return page.items.map(({ id }) => id);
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

test("returns an empty list when there are no tickets", async () => {
  const { listTickets } = await startApp();

  const response = await listTickets();

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    items: [],
    page: 1,
    pageSize: 20,
    total: 0,
  });
});

test("lists tickets newest first by createdAt", async () => {
  const { createTicket, listTickets } = await startApp();
  const middle = await createTicket("2026-01-02T00:00:00.000Z");
  const newest = await createTicket("2026-01-03T00:00:00.000Z");
  const oldest = await createTicket("2026-01-01T00:00:00.000Z");

  const response = await listTickets();

  expect(response.statusCode).toBe(200);
  expect(idsOf(response.json())).toEqual([newest.id, middle.id, oldest.id]);
});

test("puts the highest id first when createdAt is the same", async () => {
  const { createTickets, listTickets } = await startApp();
  const ids = await createTickets(3);

  const response = await listTickets();

  expect(idsOf(response.json())).toEqual(ids);
  expect(ids).toEqual(ids.toSorted((a, b) => b - a));
});

test("returns every field of a ticket, as GET /tickets/{id} does", async () => {
  const { app, createTicket, listTickets } = await startApp();
  const { id } = await createTicket();
  const ticket = await injectChecked(app, { url: `/tickets/${id}` });

  const response = await listTickets();

  expect(response.json().items).toEqual([ticket.json()]);
});

test("defaults to page 1 with 20 tickets", async () => {
  const { createTickets, listTickets } = await startApp();
  const ids = await createTickets(21);

  const response = await listTickets();

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ page: 1, pageSize: 20, total: 21 });
  expect(idsOf(response.json())).toEqual(ids.slice(0, 20));
});

test("returns the requested page without gaps or repeats", async () => {
  const { createTickets, listTickets } = await startApp();
  const ids = await createTickets(5);

  const pages = [
    await listTickets("?page=1&pageSize=2"),
    await listTickets("?page=2&pageSize=2"),
    await listTickets("?page=3&pageSize=2"),
  ].map((response) => response.json());

  expect(pages.map(idsOf)).toEqual([
    ids.slice(0, 2),
    ids.slice(2, 4),
    ids.slice(4),
  ]);
  expect(
    pages.map(({ page, pageSize, total }) => [page, pageSize, total]),
  ).toEqual([
    [1, 2, 5],
    [2, 2, 5],
    [3, 2, 5],
  ]);
});

test.each([1, 100])("accepts a pageSize of %i", async (pageSize) => {
  const { createTickets, listTickets } = await startApp();
  const ids = await createTickets(2);

  const response = await listTickets(`?pageSize=${pageSize}`);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ page: 1, pageSize, total: 2 });
  expect(idsOf(response.json())).toEqual(ids.slice(0, pageSize));
});

test.each([
  [2, 20],
  [2147483647, 100],
])(
  "returns an empty list and the real total for a page past the end: %i",
  async (page, pageSize) => {
    const { createTicket, listTickets } = await startApp();
    await createTicket();

    const response = await listTickets(`?page=${page}&pageSize=${pageSize}`);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ items: [], page, pageSize, total: 1 });
  },
);

const INVALID_PAGE = "must be a whole number from 1 to 2147483647";
const INVALID_PAGE_SIZE = "must be a whole number from 1 to 100";
const NOT_WHOLE_NUMBERS = [
  "0x10",
  "1e1",
  "007",
  "1.0",
  "1.5",
  "+5",
  "-1",
  "0",
  "abc",
  "",
  " ",
  " 5",
  "5\n",
];

test.each([...NOT_WHOLE_NUMBERS, "2147483648"])(
  "rejects an invalid page: %j",
  async (page) => {
    await expectRejected(`?page=${encodeURIComponent(page)}`, [
      ["page", INVALID_PAGE],
    ]);
  },
);

test.each([...NOT_WHOLE_NUMBERS, "101"])(
  "rejects an invalid pageSize: %j",
  async (pageSize) => {
    await expectRejected(`?pageSize=${encodeURIComponent(pageSize)}`, [
      ["pageSize", INVALID_PAGE_SIZE],
    ]);
  },
);

test("reports a bad page, a bad pageSize and an unknown parameter together", async () => {
  // Checks only the start of the last reason, because US-04 adds parameters.
  const { listTickets } = await startApp();

  const response = await listTickets("?page=0x10&pageSize=101&size=5");

  expect(response.statusCode).toBe(400);
  const { code, details } = response.json().error;
  expect(code).toBe("VALIDATION_FAILED");
  expect(details).toHaveLength(3);
  expect(details).toEqual(
    expect.arrayContaining([
      { field: "page", reason: INVALID_PAGE },
      { field: "pageSize", reason: INVALID_PAGE_SIZE },
      {
        field: "size",
        reason: expect.stringMatching(
          /^not recognised\. Allowed parameters: page, pageSize/,
        ),
      },
    ]),
  );
});

test.each(["page", "pageSize"])("rejects a repeated %s", async (name) => {
  await expectRejected(`?${name}=1&${name}=2`, [
    [name, "must be given only once"],
  ]);
});
