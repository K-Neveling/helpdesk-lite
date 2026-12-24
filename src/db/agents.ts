import type { Pool, PoolClient } from "pg";

/** An agent as the API returns it. Dates become ISO 8601 text in JSON. */
export interface Agent {
  id: number;
  name: string;
  email: string;
  openTicketCount: number;
  createdAt: Date;
}

// The count is cast because pg returns PostgreSQL's bigint as text.
const AGENT_COLUMNS = `
  id,
  name,
  email,
  (SELECT count(*)::integer FROM tickets
   WHERE tickets.assignee_id = agents.id
     AND tickets.status IN ('open', 'in_progress')) AS "openTicketCount",
  created_at AS "createdAt"`;

/**
 * Returns undefined if the email is already in use, whatever the case. If
 * another request is adding the same email, PostgreSQL waits for it to finish.
 */
export async function insertAgent(
  pool: Pool,
  agent: Omit<Agent, "id" | "openTicketCount">,
): Promise<Agent | undefined> {
  const { rows } = await pool.query<Agent>(
    `INSERT INTO agents (name, email, created_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (lower(email)) DO NOTHING
     RETURNING ${AGENT_COLUMNS}`,
    [agent.name, agent.email, agent.createdAt],
  );
  return rows[0];
}

/** Uses a fixed collation, so the order is the same in every database. */
export async function findAgents(pool: Pool): Promise<Agent[]> {
  const { rows } = await pool.query<Agent>(
    `SELECT ${AGENT_COLUMNS} FROM agents
     ORDER BY lower(name COLLATE "pg_c_utf8"), id`,
  );
  return rows;
}

export async function findAgent(
  db: Pool | PoolClient,
  id: number,
): Promise<Agent | undefined> {
  const { rows } = await db.query<Agent>(
    `SELECT ${AGENT_COLUMNS} FROM agents WHERE id = $1`,
    [id],
  );
  return rows[0];
}
