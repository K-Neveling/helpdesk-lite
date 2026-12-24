import { afterEach, expect, test, vi } from "vitest";
import {
  createEmptyDatabase,
  createTestDatabase,
  runAsAdmin,
} from "./database.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("a test's schema is gone after its clean-up runs", async () => {
  const database = await createTestDatabase();
  const countSchemas = async () => {
    const result = await runAsAdmin(
      "SELECT 1 FROM pg_namespace WHERE nspname = $1",
      [database.schema],
    );
    return result.rowCount;
  };
  expect(await countSchemas()).toBe(1);

  await database.cleanUp();

  expect(await countSchemas()).toBe(0);
});

test.each([undefined, ""])(
  "fails clearly when TEST_DATABASE_URL is %j, without using DATABASE_URL",
  async (value) => {
    vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
    vi.stubEnv("TEST_DATABASE_URL", value);

    await expect(createEmptyDatabase()).rejects.toThrow(
      "TEST_DATABASE_URL is not set",
    );
  },
);
