import { randomUUID } from "node:crypto";
import pg from "pg";
import { expect, onTestFinished, vi } from "vitest";
import { migrate } from "../../../src/db/migrate.ts";
import { createPool } from "../../../src/db/pool.ts";

export interface TestDatabase {
  /** Connects to this test's own schema. */
  url: string;
  pool: pg.Pool;
  schema: string;
  /** Runs automatically when the test ends, even if it fails. */
  cleanUp: () => Promise<void>;
}

/** Never falls back to DATABASE_URL, so tests can't touch development data. */
function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Tests need their own database and never use DATABASE_URL.",
    );
  }
  return url;
}

export async function runAsAdmin(
  sql: string,
  values: unknown[] = [],
): Promise<pg.QueryResult> {
  const client = new pg.Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  try {
    return await client.query(sql, values);
  } finally {
    await client.end();
  }
}

/** An empty schema of its own for the current test, dropped when it ends. */
export async function createEmptyDatabase(): Promise<TestDatabase> {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(testDatabaseUrl());
  url.searchParams.set("options", `-c search_path=${schema}`);
  url.searchParams.set("application_name", schema);
  const pool = createPool(url.href);

  const cleanUp = async () => {
    if (!pool.ended) await pool.end();
    await runAsAdmin(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  };
  onTestFinished(cleanUp);
  await runAsAdmin(`CREATE SCHEMA ${schema}`);

  return { url: url.href, pool, schema, cleanUp };
}

/** As above, with every migration applied. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const database = await createEmptyDatabase();
  await migrate(database.url);
  return database;
}

/**
 * Runs `sql` in another transaction, sends the request, and commits only once
 * the request is waiting for a lock that the transaction holds.
 */
export async function whileLocked<T>(
  { pool, schema }: { pool: pg.Pool; schema: string },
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
