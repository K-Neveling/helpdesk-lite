import pg, { type Pool, type PoolClient } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { inTransaction } from "../../src/db/transaction.ts";
import { ApiError } from "../../src/errors.ts";
import { createEmptyDatabase, runAsAdmin } from "./helpers/database.ts";

/** A database with one empty table, `notes`. */
async function startDatabase() {
  const database = await createEmptyDatabase();
  await database.pool.query("CREATE TABLE notes (body text NOT NULL)");
  return database;
}

const addNote = (client: PoolClient) =>
  client.query("INSERT INTO notes VALUES ('Hello')");

async function countNotes(pool: Pool): Promise<number> {
  return (await pool.query("SELECT 1 FROM notes")).rows.length;
}

async function connectionId(client: Pool | PoolClient): Promise<number> {
  const result = await client.query<{ id: number }>(
    "SELECT pg_backend_pid() AS id",
  );
  return result.rows[0]!.id;
}

test("commits the work and returns its result", async () => {
  const { pool } = await startDatabase();

  const result = await inTransaction(pool, async (client) => {
    await addNote(client);
    // Not visible to other connections until it is committed.
    expect(await countNotes(pool)).toBe(0);
    return "done";
  });

  expect(result).toBe("done");
  expect(await countNotes(pool)).toBe(1);
  expect(pool.idleCount).toBe(pool.totalCount);
});

test("rolls back and keeps the connection when a rule rejects the change", async () => {
  const { pool } = await startDatabase();
  const rejection = new ApiError("TICKET_CLOSED", "Closed.");
  const before = await connectionId(pool);

  await expect(
    inTransaction(pool, async (client) => {
      await addNote(client);
      throw rejection;
    }),
  ).rejects.toBe(rejection);

  expect(await countNotes(pool)).toBe(0);
  expect(await connectionId(pool)).toBe(before);
});

test("rolls back when a query fails", async () => {
  const { pool } = await startDatabase();

  await expect(
    inTransaction(pool, async (client) => {
      await addNote(client);
      await client.query("INSERT INTO notes VALUES (NULL)");
    }),
  ).rejects.toMatchObject({ code: "23502" });

  expect(await countNotes(pool)).toBe(0);
});

// PostgreSQL answers COMMIT with a rollback, not an error, in this case.
test("fails if the work hides a failed query, because nothing is saved", async () => {
  const { pool } = await startDatabase();

  await expect(
    inTransaction(pool, async (client) => {
      await addNote(client);
      await client.query("INSERT INTO notes VALUES (NULL)").catch(() => {});
    }),
  ).rejects.toThrow("rolled back");

  expect(await countNotes(pool)).toBe(0);
});

test("leaves no error listeners behind on a reused connection", async () => {
  const { pool } = await startDatabase();
  await inTransaction(pool, addNote);
  await inTransaction(pool, addNote);

  const client = await pool.connect();
  const listeners = client.listenerCount("error");
  client.release();

  expect(pool.totalCount).toBe(1);
  expect(listeners).toBe(0);
});

test("discards the connection if the rollback fails, and keeps the first error", async () => {
  const { pool } = await startDatabase();
  const rejection = new ApiError("TICKET_CLOSED", "Closed.");

  await expect(
    inTransaction(pool, async (client) => {
      await addNote(client);
      vi.spyOn(client, "query").mockImplementationOnce(() =>
        Promise.reject(new Error("Rollback failed")),
      );
      throw rejection;
    }),
  ).rejects.toBe(rejection);

  expect(pool.totalCount).toBe(0);
  expect(await countNotes(pool)).toBe(0);
});

// The app stops waiting after query_timeout. PostgreSQL cancels the query
// after statement_timeout.
test.each([
  ["query_timeout", "Query read timeout"],
  ["statement_timeout", "canceling statement due to statement timeout"],
])(
  "discards the connection if a query passes its %s",
  async (setting, message) => {
    const { url, pool: checkPool } = await startDatabase();
    const pool = new pg.Pool({ connectionString: url, [setting]: 200 });
    onTestFinished(() => pool.end());

    await expect(
      inTransaction(pool, async (client) => {
        await addNote(client);
        await client.query("SELECT pg_sleep(1)");
      }),
    ).rejects.toThrow(message);

    expect(pool.totalCount).toBe(0);
    expect(await countNotes(checkPool)).toBe(0);
    await inTransaction(pool, addNote);
    expect(await countNotes(checkPool)).toBe(1);
  },
);

// Without its own error listener, a lost connection would crash the process,
// which Vitest reports as an unhandled error.
test("survives losing the connection between queries, and the pool still works", async () => {
  const { pool } = await startDatabase();

  await expect(
    inTransaction(pool, async (client) => {
      await addNote(client);
      const id = await connectionId(client);
      const lost = new Promise<void>((resolve) => {
        client.once("end", resolve);
      });
      await runAsAdmin("SELECT pg_terminate_backend($1)", [id]);
      await lost;
      await addNote(client);
    }),
  ).rejects.toThrow("not queryable");

  expect(pool.totalCount).toBe(0);
  await inTransaction(pool, addNote);
  expect(await countNotes(pool)).toBe(1);
});
