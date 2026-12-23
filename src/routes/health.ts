import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";

export function healthRoutes(app: FastifyInstance, pool: Pool): void {
  app.get("/health", async (request, reply) => {
    try {
      await pool.query("SELECT 1");
    } catch (error) {
      request.log.error(error, "Health check could not reach the database");
      return reply.code(503).send({
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "The service can't reach its data store.",
        },
      });
    }
    return { status: "ok" };
  });
}
