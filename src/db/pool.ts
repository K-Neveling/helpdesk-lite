import pg from "pg";

/** The timeouts stop requests hanging when the database doesn't reply. */
export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 2000,
    // PostgreSQL cancels a slow query, so it can't finish after we report a
    // failure. query_timeout only stops the app waiting, so it is slightly
    // longer and covers a database that doesn't reply at all.
    statement_timeout: 2000,
    query_timeout: 2500,
  });
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set.");
  }
  return url;
}
