import { expect, onTestFinished, test } from "vitest";
import { buildApp } from "../../src/app.ts";
import { injectChecked } from "./helpers/contract.ts";
import { createTestDatabase } from "./helpers/database.ts";

// Uses only the API, so it shows that the endpoints work together.
test("a ticket goes from raised to closed using only the API", async () => {
  const { pool } = await createTestDatabase();
  let now = "2026-01-05T09:00:00.000Z";
  const app = buildApp(pool, {}, () => new Date(now));
  onTestFinished(() => app.close());

  const added = await injectChecked(app, {
    method: "POST",
    url: "/agents",
    payload: { name: "Ada", email: "ada@example.com" },
  });
  expect(added.statusCode).toBe(201);
  const agentUrl = added.headers.location as string;
  const agentId = added.json<{ id: number }>().id;

  const raised = await injectChecked(app, {
    method: "POST",
    url: "/tickets",
    payload: {
      title: "Printer on fire",
      description: "Smoke is coming out of tray 2.",
      requesterEmail: "requester@example.com",
    },
  });
  expect(raised.statusCode).toBe(201);
  expect(raised.json()).toMatchObject({ status: "open", assigneeId: null });
  const ticketUrl = raised.headers.location as string;

  // Stays open, to show that the filter leaves it out.
  const other = await injectChecked(app, {
    method: "POST",
    url: "/tickets",
    payload: {
      title: "Mouse is stuck",
      description: "It only moves left.",
      requesterEmail: "requester@example.com",
    },
  });
  expect(other.statusCode).toBe(201);

  const assigned = await injectChecked(app, {
    method: "PUT",
    url: `${ticketUrl}/assignee`,
    payload: { agentId },
  });
  expect(assigned.statusCode).toBe(200);
  expect(assigned.json()).toMatchObject({
    status: "in_progress",
    assigneeId: agentId,
  });
  const busy = await injectChecked(app, { url: agentUrl });
  expect(busy.json()).toMatchObject({ openTicketCount: 1 });

  const resolved = await injectChecked(app, {
    method: "PUT",
    url: `${ticketUrl}/status`,
    payload: { status: "resolved" },
  });
  expect(resolved.statusCode).toBe(200);
  expect(resolved.json()).toMatchObject({ status: "resolved" });

  now = "2026-01-06T10:30:00.000Z";
  const closed = await injectChecked(app, {
    method: "POST",
    url: `${ticketUrl}/close`,
    payload: { resolution: "Replaced the fuser." },
  });
  expect(closed.statusCode).toBe(200);
  expect(closed.json()).toEqual({
    ...raised.json<object>(),
    status: "closed",
    assigneeId: agentId,
    resolution: "Replaced the fuser.",
    updatedAt: now,
    closedAt: now,
  });

  const found = await injectChecked(app, { url: "/tickets?status=closed" });
  expect(found.statusCode).toBe(200);
  expect(found.json()).toEqual({
    items: [closed.json()],
    page: 1,
    pageSize: 20,
    total: 1,
  });
  const idle = await injectChecked(app, { url: agentUrl });
  expect(idle.json()).toMatchObject({ openTicketCount: 0 });
});
