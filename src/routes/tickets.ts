import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import { assignTicket } from "../services/ticket-lifecycle.ts";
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
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
  },
};

const LIST_TICKETS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: PAGE_PARAMS,
};

const ASSIGNMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["agentId"],
  properties: {
    agentId: { type: ["integer", "null"], minimum: 1, maximum: MAX_INTEGER },
  },
};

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

  app.get<{ Querystring: { page: string; pageSize: string } }>(
    "/tickets",
    { schema: { querystring: LIST_TICKETS_SCHEMA } },
    async (request) =>
      listTickets(
        pool,
        Number(request.query.page),
        Number(request.query.pageSize),
      ),
  );

  app.get<{ Params: { id: string } }>(
    "/tickets/:id",
    { schema: { params: ID_PARAMS } },
    async (request) => getTicket(pool, Number(request.params.id)),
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
}
