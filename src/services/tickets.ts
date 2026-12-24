import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import {
  countTickets,
  findTicket,
  findTickets,
  insertTicket,
  type Priority,
  type Ticket,
  type TicketFilters,
} from "../db/tickets.ts";
import { ApiError } from "../errors.ts";

export interface NewTicket {
  title: string;
  description: string;
  requesterEmail: string;
  priority: Priority;
}

export interface TicketPage {
  items: Ticket[];
  page: number;
  pageSize: number;
  /** Across all pages */
  total: number;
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
  if (!ticket) throw ticketNotFound(id);
  return ticket;
}

export function ticketNotFound(id: number): ApiError {
  return new ApiError("NOT_FOUND", `There is no ticket with id ${id}.`);
}

export async function listTickets(
  pool: Pool,
  page: number,
  pageSize: number,
  filters: TicketFilters,
): Promise<TicketPage> {
  const offset = (page - 1) * pageSize;
  const items = await findTickets(pool, filters, pageSize, offset);
  const total = await countTickets(pool, filters);
  return { items, page, pageSize, total };
}
