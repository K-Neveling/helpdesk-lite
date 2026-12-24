import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { sendError } from "../errors.ts";

export function healthRoutes(app: FastifyInstance, pool: Pool): void {
  app.get("/health", async (request, reply) => {
    try {
      await pool.query("SELECT 1");
    } catch (error) {
      request.log.error(error, "Health check could not reach the database");
      return sendError(
        reply,
        503,
        "SERVICE_UNAVAILABLE",
        "The service can't reach its data store.",
      );
    }
    return { status: "ok" };
  });
}
