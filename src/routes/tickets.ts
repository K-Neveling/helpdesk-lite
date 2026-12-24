import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import type { Priority, Status } from "../db/tickets.ts";
import {
  assignTicket,
  changeTicketStatus,
  closeTicket,
  updateTicket,
  type TicketUpdate,
} from "../services/ticket-lifecycle.ts";
import {
  createTicket,
  getTicket,
  listTickets,
  type NewTicket,
} from "../services/tickets.ts";
import {
  ID_PARAMS,
  MAX_INTEGER,
  PAGE_PARAMS,
  requiredText,
} from "../validation.ts";

const PRIORITIES = ["low", "medium", "high", "urgent"];
const STATUSES = ["open", "in_progress", "resolved", "closed"];

const NEW_TICKET_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "description", "requesterEmail"],
  properties: {
    title: requiredText(120),
    description: requiredText(),
    requesterEmail: { type: "string", format: "email" },
    priority: {
      type: "string",
      enum: PRIORITIES,
      default: "medium",
    },
  },
};

// Priority has no default here, or leaving it out would reset it to medium.
const TICKET_UPDATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    title: requiredText(120),
    description: requiredText(),
    priority: { type: "string", enum: PRIORITIES },
  },
};

const LIST_TICKETS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    ...PAGE_PARAMS,
    status: { type: "string", enum: STATUSES },
    priority: { type: "string", enum: PRIORITIES },
    assigneeId: { type: "string", format: "id-or-none" },
  },
};

const ASSIGNMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["agentId"],
  properties: {
    agentId: { type: ["integer", "null"], minimum: 1, maximum: MAX_INTEGER },
  },
};

const STATUS_CHANGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["status"],
  properties: { status: { type: "string", enum: STATUSES } },
};

const CLOSURE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["resolution"],
  properties: { resolution: requiredText(2000) },
};

interface ListTicketsQuery {
  page: string;
  pageSize: string;
  status?: Status;
  priority?: Priority;
  assigneeId?: string;
}

export function ticketRoutes(
  app: FastifyInstance,
  pool: Pool,
  clock: Clock,
): void {
  app.post<{ Body: NewTicket }>(
    "/tickets",
    { schema: { body: NEW_TICKET_SCHEMA } },
    async (request, reply) => {
      const ticket = await createTicket(pool, clock, request.body);
      return reply
        .code(201)
        .header("location", `/tickets/${ticket.id}`)
        .send(ticket);
    },
  );

  app.get<{ Querystring: ListTicketsQuery }>(
    "/tickets",
    { schema: { querystring: LIST_TICKETS_SCHEMA } },
    async (request) => {
      const { page, pageSize, status, priority, assigneeId } = request.query;
      return listTickets(pool, Number(page), Number(pageSize), {
        status,
        priority,
        assigneeId: toAssigneeFilter(assigneeId),
      });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/tickets/:id",
    { schema: { params: ID_PARAMS } },
    async (request) => getTicket(pool, Number(request.params.id)),
  );

  app.patch<{ Params: { id: string }; Body: TicketUpdate }>(
    "/tickets/:id",
    { schema: { params: ID_PARAMS, body: TICKET_UPDATE_SCHEMA } },
    async (request) =>
      updateTicket(pool, clock, Number(request.params.id), request.body),
  );

  app.put<{ Params: { id: string }; Body: { agentId: number | null } }>(
    "/tickets/:id/assignee",
    { schema: { params: ID_PARAMS, body: ASSIGNMENT_SCHEMA } },
    async (request) =>
      assignTicket(
        pool,
        clock,
        Number(request.params.id),
        request.body.agentId,
      ),
  );

  app.put<{ Params: { id: string }; Body: { status: Status } }>(
    "/tickets/:id/status",
    { schema: { params: ID_PARAMS, body: STATUS_CHANGE_SCHEMA } },
    async (request) =>
      changeTicketStatus(
        pool,
        clock,
        Number(request.params.id),
        request.body.status,
      ),
  );

  app.post<{ Params: { id: string }; Body: { resolution: string } }>(
    "/tickets/:id/close",
    { schema: { params: ID_PARAMS, body: CLOSURE_SCHEMA } },
    async (request) =>
      closeTicket(
        pool,
        clock,
        Number(request.params.id),
        request.body.resolution,
      ),
  );
}

/** Null finds unassigned tickets. Undefined doesn't filter. */
function toAssigneeFilter(text?: string): number | null | undefined {
  if (text === undefined) return undefined;
  return text === "none" ? null : Number(text);
}
