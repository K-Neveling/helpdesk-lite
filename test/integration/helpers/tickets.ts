import type { Pool } from "pg";
import type { Status } from "../../../src/db/tickets.ts";

export const CREATED_AT = "2026-01-02T03:04:05.678Z";
export const CLOSED_AT = "2026-01-04T00:00:00.001Z";

/** Inserts with SQL, so a ticket can start with any status and assignee. */
export async function insertTicket(
  pool: Pool,
  status: Status = "open",
  assigneeId: number | null = null,
): Promise<number> {
  const closed = status === "closed";
  const result = await pool.query<{ id: number }>(
    `INSERT INTO tickets
       (title, description, requester_email, priority, status, assignee_id,
        resolution, created_at, updated_at, closed_at)
     VALUES ('Printer on fire', 'Smoke is coming out of tray 2.',
             'requester@example.com', 'high', $1, $2, $3, $4, $4, $5)
     RETURNING id`,
    [
      status,
      assigneeId,
      closed ? "Replaced the fuser." : null,
      CREATED_AT,
      closed ? CLOSED_AT : null,
    ],
  );
  return result.rows[0]!.id;
}

export async function savedTickets(pool: Pool): Promise<unknown[]> {
  return (await pool.query("SELECT * FROM tickets ORDER BY id")).rows;
}
