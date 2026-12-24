import type { Pool, PoolClient } from "pg";
import type { Clock } from "../clock.ts";
import { findAgent } from "../db/agents.ts";
import {
  findTicketForUpdate,
  saveTicket,
  type Status,
  type Ticket,
} from "../db/tickets.ts";
import { inTransaction } from "../db/transaction.ts";
import { ApiError } from "../errors.ts";
import { ticketNotFound } from "./tickets.ts";

/**
 * The rules for changing a ticket, from docs/adr/004. Every change follows the
 * same steps in one transaction: lock the ticket, check the rules, then save.
 */

/** The details a client can change. A field that is left out stays as it is. */
export type TicketUpdate = Partial<
  Pick<Ticket, "title" | "description" | "priority">
>;

export async function updateTicket(
  pool: Pool,
  clock: Clock,
  id: number,
  update: TicketUpdate,
): Promise<Ticket> {
  return inTransaction(pool, async (client) => {
    const ticket = await lockTicket(client, id);
    if (ticket.status === "closed") {
      throw new ApiError("TICKET_CLOSED", "A closed ticket can't be updated.");
    }
    // Read the clock after the lock, so a request that waited gets the later time.
    return saveTicket(client, { ...ticket, ...update, updatedAt: clock() });
  });
}

/** Assigns the ticket to an agent, or to nobody if `agentId` is null. */
export async function assignTicket(
  pool: Pool,
  clock: Clock,
  id: number,
  agentId: number | null,
): Promise<Ticket> {
  return inTransaction(pool, async (client) => {
    const ticket = await lockTicket(client, id);
    if (ticket.status === "closed") {
      throw new ApiError(
        "TICKET_CLOSED",
        "A closed ticket can't be assigned or unassigned.",
      );
    }
    if (agentId !== null && !(await findAgent(client, agentId))) {
      throw new ApiError(
        "UNKNOWN_AGENT",
        `There is no agent with id ${agentId}.`,
      );
    }

    const startsWork = agentId !== null && ticket.status === "open";
    return saveTicket(client, {
      ...ticket,
      assigneeId: agentId,
      status: startsWork ? "in_progress" : ticket.status,
      // Read after the lock, so a request that waited gets the later time.
      updatedAt: clock(),
    });
  });
}

/** Closing isn't here, because it needs a resolution and its own endpoint. */
const NEXT_STATUSES: Record<"open" | "in_progress", Status[]> = {
  open: ["in_progress"],
  in_progress: ["open", "resolved"],
};

export async function changeTicketStatus(
  pool: Pool,
  clock: Clock,
  id: number,
  status: Status,
): Promise<Ticket> {
  return inTransaction(pool, async (client) => {
    const ticket = await lockTicket(client, id);
    checkStatusChange(ticket, status);
    // Read the clock after the lock, so a request that waited gets the later time.
    return saveTicket(client, { ...ticket, status, updatedAt: clock() });
  });
}

/** Throws if the ticket can't move to this status. */
function checkStatusChange(ticket: Ticket, to: Status): void {
  const from = ticket.status;
  if (from === "closed") {
    throw new ApiError(
      "TICKET_CLOSED",
      "A closed ticket can't change status. Allowed next statuses: none.",
    );
  }
  if (from === "resolved") {
    throw new ApiError(
      "INVALID_STATUS_CHANGE",
      "A resolved ticket can only be closed, with a resolution, through POST /tickets/{id}/close. Allowed next statuses: closed.",
    );
  }
  const allowed = NEXT_STATUSES[from];
  if (!allowed.includes(to)) {
    throw new ApiError(
      "INVALID_STATUS_CHANGE",
      `A ticket can't move from ${from} to ${to}. Allowed next statuses: ${allowed.join(", ")}.`,
    );
  }
  // Only moving back to open is allowed without an assignee.
  if (to !== "open" && ticket.assigneeId === null) {
    throw new ApiError(
      "ASSIGNEE_REQUIRED",
      `A ticket can't be ${to} without an assignee. Assign an agent to it.`,
    );
  }
}

/** The only way to close a ticket, so that none closes without a resolution. */
export async function closeTicket(
  pool: Pool,
  clock: Clock,
  id: number,
  resolution: string,
): Promise<Ticket> {
  return inTransaction(pool, async (client) => {
    const ticket = await lockTicket(client, id);
    if (ticket.status === "closed") {
      throw new ApiError("TICKET_CLOSED", "This ticket is already closed.");
    }
    if (ticket.status !== "resolved") {
      throw new ApiError(
        "INVALID_STATUS_CHANGE",
        `Only a resolved ticket can be closed. This ticket is ${ticket.status}.`,
      );
    }
    // Read the clock after the lock, so a request that waited gets the later time.
    const now = clock();
    return saveTicket(client, {
      ...ticket,
      status: "closed",
      resolution,
      updatedAt: now,
      closedAt: now,
    });
  });
}

/** Makes any other change to the ticket wait until this transaction ends. */
async function lockTicket(client: PoolClient, id: number): Promise<Ticket> {
  const ticket = await findTicketForUpdate(client, id);
  if (!ticket) throw ticketNotFound(id);
  return ticket;
}
