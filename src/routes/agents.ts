import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import type { Clock } from "../clock.ts";
import {
  createAgent,
  getAgent,
  listAgents,
  type NewAgent,
} from "../services/agents.ts";
import { ID_PARAMS, requiredText } from "../validation.ts";

const NEW_AGENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "email"],
  properties: {
    name: requiredText(),
    // Without a limit, a very long email wouldn't fit in the unique index.
    email: { type: "string", format: "email", maxLength: 254 },
  },
};

export function agentRoutes(
  app: FastifyInstance,
  pool: Pool,
  clock: Clock,
): void {
  app.post<{ Body: NewAgent }>(
    "/agents",
    { schema: { body: NEW_AGENT_SCHEMA } },
    async (request, reply) => {
      const agent = await createAgent(pool, clock, request.body);
      return reply
        .code(201)
        .header("location", `/agents/${agent.id}`)
        .send(agent);
    },
  );

  app.get("/agents", async () => ({ items: await listAgents(pool) }));

  app.get<{ Params: { id: string } }>(
    "/agents/:id",
    { schema: { params: ID_PARAMS } },
    async (request) => getAgent(pool, Number(request.params.id)),
  );
}
