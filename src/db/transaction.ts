import type { Pool, PoolClient } from "pg";
import { ApiError } from "../errors.ts";

/**
 * Runs the work in one transaction: it is all saved, or none of it is. The
 * work must send every query through the client it is given, not the pool.
 *
 * A rejected request (an ApiError) rolls back and keeps the connection. After
 * any other error, such as a timeout, the connection may still be busy, so it
 * is closed, which also makes PostgreSQL roll back.
 */
export async function inTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  // The pool only listens to idle connections. Without a listener here, losing
  // this one would crash the process. The next query reports the failure.
  client.on("error", ignoreError);
  let reusable = false;

  try {
    await client.query("BEGIN");
    const result = await work(client);
    const { command } = await client.query("COMMIT");
    // If the work hid a failed query, PostgreSQL rolls back without an error.
    if (command !== "COMMIT") {
      throw new Error("The transaction was rolled back: a query in it failed.");
    }
    reusable = true;
    return result;
  } catch (error) {
    if (error instanceof ApiError) {
      reusable = await rollBack(client);
    }
    throw error;
  } finally {
    // A discarded connection keeps the listener, as it can fail while closing.
    if (reusable) client.off("error", ignoreError);
    client.release(!reusable);
  }
}

/** Returns false if it fails, so the caller can still report the first error. */
async function rollBack(client: PoolClient): Promise<boolean> {
  try {
    await client.query("ROLLBACK");
    return true;
  } catch {
    return false;
  }
}

function ignoreError(): void {}
