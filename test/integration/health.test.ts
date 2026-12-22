import { expect, onTestFinished, test } from "vitest";
import { buildApp } from "../../src/app.ts";

test("GET /health returns 200 with status ok", async () => {
  const app = buildApp();
  onTestFinished(() => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok" });
});
