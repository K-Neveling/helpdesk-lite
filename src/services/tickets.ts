import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import {
  findTicket,
  insertTicket,
  type Priority,
  type Ticket,
} from "../db/tickets.ts";
import { ApiError } from "../errors.ts";

export interface NewTicket {
  title: string;
  description: string;
  requesterEmail: string;
  priority: Priority;
}

export async function createTicket(
  pool: Pool,
  clock: Clock,
  newTicket: NewTicket,
): Promise<Ticket> {
  const now = clock();
  return insertTicket(pool, {
    ...newTicket,
    status: "open",
    createdAt: now,
    updatedAt: now,
  });
}

export async function getTicket(pool: Pool, id: number): Promise<Ticket> {
  const ticket = await findTicket(pool, id);
  if (!ticket) {
    throw new ApiError("NOT_FOUND", `There is no ticket with id ${id}.`);
  }
  return ticket;
}
