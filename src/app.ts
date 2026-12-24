import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import type { Pool } from "pg";
import { healthRoutes } from "./routes/health.ts";

/** The app owns the pool from here on, and closes it when the app closes. */
export function buildApp(
  pool: Pool,
  options: FastifyServerOptions = {},
): FastifyInstance {
  const app = Fastify(options);

  // Without a listener, losing an idle connection would crash the process.
  pool.on("error", (error) => {
    app.log.error(error, "Lost an idle database connection");
  });
  app.addHook("onClose", () => pool.end());

  healthRoutes(app, pool);

  return app;
}
