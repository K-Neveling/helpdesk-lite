import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import {
  findAgent,
  findAgents,
  insertAgent,
  type Agent,
} from "../db/agents.ts";
import { ApiError } from "../errors.ts";

export interface NewAgent {
  name: string;
  email: string;
}

export async function createAgent(
  pool: Pool,
  clock: Clock,
  newAgent: NewAgent,
): Promise<Agent> {
  const agent = await insertAgent(pool, { ...newAgent, createdAt: clock() });
  if (!agent) {
    throw new ApiError(
      "EMAIL_IN_USE",
      "An agent with this email already exists.",
    );
  }
  return agent;
}

export async function listAgents(pool: Pool): Promise<Agent[]> {
  return findAgents(pool);
}

export async function getAgent(pool: Pool, id: number): Promise<Agent> {
  const agent = await findAgent(pool, id);
  if (!agent) {
    throw new ApiError("NOT_FOUND", `There is no agent with id ${id}.`);
  }
  return agent;
}
