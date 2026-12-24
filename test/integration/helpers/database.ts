import { randomUUID } from "node:crypto";
import pg from "pg";
import { onTestFinished } from "vitest";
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
