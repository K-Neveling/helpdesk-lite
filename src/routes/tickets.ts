import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import { createTicket, type NewTicket } from "../services/tickets.ts";
import { requiredText } from "../validation.ts";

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
}
