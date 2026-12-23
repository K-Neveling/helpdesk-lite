import path from "node:path";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { migrate } from "../../src/db/migrate.ts";
import { createEmptyDatabase } from "./helpers/database.ts";

const FIRST_MIGRATION = "001_create_agents_and_tickets.sql";

async function tableNames(pool: Pool): Promise<string[]> {
  const result = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = current_schema() ORDER BY table_name`,
  );
  return result.rows.map((row) => row.table_name);
}

async function recordedMigrations(pool: Pool): Promise<string[]> {
  const result = await pool.query<{ name: string }>(
    "SELECT name FROM schema_migrations ORDER BY name",
  );
  return result.rows.map((row) => row.name);
}

test("creates the tables in an empty database", async () => {
  const { url, pool } = await createEmptyDatabase();
  expect(await tableNames(pool)).toEqual([]);

  const applied = await migrate(url);

  expect(applied).toContain(FIRST_MIGRATION);
  expect(await tableNames(pool)).toEqual(
    expect.arrayContaining(["agents", "schema_migrations", "tickets"]),
  );
  expect(await recordedMigrations(pool)).toEqual(applied);
});

test("running again changes nothing and keeps data", async () => {
  const { url, pool } = await createEmptyDatabase();
  const applied = await migrate(url);
  await pool.query(
    "INSERT INTO agents (name, email, created_at) VALUES ('Ada', 'ada@example.com', now())",
  );

  expect(await migrate(url)).toEqual([]);

  expect(await recordedMigrations(pool)).toEqual(applied);
  const agents = await pool.query("SELECT name FROM agents");
  expect(agents.rows).toEqual([{ name: "Ada" }]);
});

test("two runs at once apply each migration once", async () => {
  const { url, pool } = await createEmptyDatabase();

  const [first, second] = await Promise.all([migrate(url), migrate(url)]);

  const applied = [...first, ...second].sort();
  expect(applied).toContain(FIRST_MIGRATION);
  expect(await recordedMigrations(pool)).toEqual(applied);
});

test("a failing migration is rolled back and not recorded", async () => {
  const { url, pool } = await createEmptyDatabase();
  const directory = path.join(
    import.meta.dirname,
    "fixtures/failing-migrations",
  );

  await expect(migrate(url, directory)).rejects.toThrow("002_fails.sql");

  expect(await tableNames(pool)).toEqual(["kept", "schema_migrations"]);
  expect(await recordedMigrations(pool)).toEqual(["001_works.sql"]);
});
