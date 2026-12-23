import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { requireDatabaseUrl } from "./pool.ts";

const MIGRATIONS_DIRECTORY = path.join(import.meta.dirname, "migrations");

// Any fixed number works, as long as every run uses the same one.
const MIGRATION_LOCK = 10_001;

/** Applies new migrations in file name order and returns their names. */
export async function migrate(
  connectionString: string,
  directory = MIGRATIONS_DIRECTORY,
): Promise<string[]> {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    // Makes a second run wait for the first. Released when the client closes.
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz(3) NOT NULL DEFAULT now()
       )`,
    );
    const { rows } = await client.query<{ name: string }>(
      "SELECT name FROM schema_migrations",
    );
    const alreadyApplied = new Set(rows.map((row) => row.name));
    const pending = files.filter((file) => !alreadyApplied.has(file));

    for (const file of pending) {
      const sql = await readFile(path.join(directory, file), "utf8");
      await applyMigration(client, file, sql);
    }
    return pending;
  } finally {
    await client.end();
  }
}

async function applyMigration(
  client: pg.Client,
  file: string,
  sql: string,
): Promise<void> {
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
      file,
    ]);
    await client.query("COMMIT");
  } catch (error) {
    // Closing the client, which migrate always does, rolls the transaction back.
    throw new Error(`Migration ${file} failed and was rolled back.`, {
      cause: error,
    });
  }
}

// Runs only for `npm run migrate`, not when imported.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const applied = await migrate(requireDatabaseUrl());
  console.log(
    applied.length > 0
      ? `Applied: ${applied.join(", ")}`
      : "The database is already up to date.",
  );
}
