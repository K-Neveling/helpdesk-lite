import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import type { Pool } from "pg";
import type { Clock } from "./clock.ts";
import { handleError, useErrorHandlers } from "./errors.ts";
import { agentRoutes } from "./routes/agents.ts";
import { healthRoutes } from "./routes/health.ts";
import { ticketRoutes } from "./routes/tickets.ts";
import { useStrictValidation } from "./validation.ts";

/** The app owns the pool from here on, and closes it when the app closes. */
export function buildApp(
  pool: Pool,
  options: FastifyServerOptions = {},
  clock: Clock = () => new Date(),
): FastifyInstance {
  // A malformed URL never reaches a route, so needs its own way to the handler.
  const app = Fastify({ ...options, frameworkErrors: handleError });

  // Without a listener, losing an idle connection would crash the process.
  pool.on("error", (error) => {
    app.log.error(error, "Lost an idle database connection");
  });
  app.addHook("onClose", () => pool.end());

  // Before the routes, because it only affects the ones added after it.
  useStrictValidation(app);
  useErrorHandlers(app);

  healthRoutes(app, pool);
  ticketRoutes(app, pool, clock);
  agentRoutes(app, pool, clock);

  return app;
}
