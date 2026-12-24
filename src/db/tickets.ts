import type { Pool } from "pg";

export type Priority = "low" | "medium" | "high" | "urgent";
export type Status = "open" | "in_progress" | "resolved" | "closed";

/** A ticket as the API returns it. Dates become ISO 8601 text in JSON. */
export interface Ticket {
  id: number;
  title: string;
  description: string;
  requesterEmail: string;
  priority: Priority;
  status: Status;
  assigneeId: number | null;
  resolution: string | null;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
}

const TICKET_COLUMNS = `
  id,
  title,
  description,
  requester_email AS "requesterEmail",
  priority,
  status,
  assignee_id AS "assigneeId",
  resolution,
  created_at AS "createdAt",
  updated_at AS "updatedAt",
  closed_at AS "closedAt"`;

export async function insertTicket(
  pool: Pool,
  ticket: Omit<Ticket, "id" | "assigneeId" | "resolution" | "closedAt">,
): Promise<Ticket> {
  const { rows } = await pool.query<Ticket>(
    `INSERT INTO tickets
       (title, description, requester_email, priority, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${TICKET_COLUMNS}`,
    [
      ticket.title,
      ticket.description,
      ticket.requesterEmail,
      ticket.priority,
      ticket.status,
      ticket.createdAt,
      ticket.updatedAt,
    ],
  );
  return rows[0]!;
}

export async function findTicket(
  pool: Pool,
  id: number,
): Promise<Ticket | undefined> {
  const { rows } = await pool.query<Ticket>(
    `SELECT ${TICKET_COLUMNS} FROM tickets WHERE id = $1`,
    [id],
  );
  return rows[0];
}

/** Newest first. The id decides the order of tickets created together. */
export async function findTickets(
  pool: Pool,
  limit: number,
  offset: number,
): Promise<Ticket[]> {
  const { rows } = await pool.query<Ticket>(
    `SELECT ${TICKET_COLUMNS} FROM tickets
     ORDER BY created_at DESC, id DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return rows;
}

export async function countTickets(pool: Pool): Promise<number> {
  // PostgreSQL counts in bigint, which pg returns as text.
  const { rows } = await pool.query<{ total: string }>(
    "SELECT count(*) AS total FROM tickets",
  );
  return Number(rows[0]!.total);
}
