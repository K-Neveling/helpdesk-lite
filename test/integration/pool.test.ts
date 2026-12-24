import { expect, test } from "vitest";
import { createTestDatabase } from "./helpers/database.ts";

const QUERY_CANCELED = "57014";

test("PostgreSQL itself cancels a slow query", async () => {
  const { pool } = await createTestDatabase();

  await expect(pool.query("SELECT pg_sleep(4)")).rejects.toMatchObject({
    code: QUERY_CANCELED,
  });
});
