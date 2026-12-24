import { buildApp } from "./app.ts";
import { createPool, requireDatabaseUrl } from "./db/pool.ts";

const app = buildApp(createPool(requireDatabaseUrl()), { logger: true });

await app.listen({ port: Number(process.env.PORT ?? 3000) });
