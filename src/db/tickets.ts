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

/** A filter that is undefined matches every ticket. */
export interface TicketFilters {
  status?: Status | undefined;
  priority?: Priority | undefined;
  /** Null matches only unassigned tickets. */
  assigneeId?: number | null | undefined;
}

// Shared by the list and its total, so they always match the same tickets.
const MATCHES_FILTERS = `
  ($1::text IS NULL OR status = $1)
  AND ($2::text IS NULL OR priority = $2)
  AND ($3::integer IS NULL OR assignee_id = $3)
  AND (NOT $4::boolean OR assignee_id IS NULL)`;

/** The values for $1 to $4 in MATCHES_FILTERS. pg sends undefined as null. */
function filterValues(filters: TicketFilters): unknown[] {
  const { status, priority, assigneeId } = filters;
  return [status, priority, assigneeId, assigneeId === null];
}

/** Newest first. The id decides the order of tickets created together. */
export async function findTickets(
  pool: Pool,
  filters: TicketFilters,
  limit: number,
  offset: number,
): Promise<Ticket[]> {
  const { rows } = await pool.query<Ticket>(
    `SELECT ${TICKET_COLUMNS} FROM tickets
     WHERE ${MATCHES_FILTERS}
     ORDER BY created_at DESC, id DESC
     LIMIT $5 OFFSET $6`,
    [...filterValues(filters), limit, offset],
  );
  return rows;
}

export async function countTickets(
  pool: Pool,
  filters: TicketFilters,
): Promise<number> {
  // PostgreSQL counts in bigint, which pg returns as text.
  const { rows } = await pool.query<{ total: string }>(
    `SELECT count(*) AS total FROM tickets WHERE ${MATCHES_FILTERS}`,
    filterValues(filters),
  );
  return Number(rows[0]!.total);
}
