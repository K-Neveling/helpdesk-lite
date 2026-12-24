import type { FastifyInstance, FastifyServerOptions } from "fastify";
import { expect, onTestFinished, test } from "vitest";
import { buildApp } from "../../src/app.ts";
import { createPool } from "../../src/db/pool.ts";
import { ApiError } from "../../src/errors.ts";
import { ID_PARAMS } from "../../src/validation.ts";
import { expectErrorShape, injectChecked } from "./helpers/contract.ts";

const WIDGET_BODY = {
  type: "object",
  additionalProperties: false,
  required: ["name", "email"],
  properties: {
    name: { type: "string", minLength: 1, maxLength: 10, pattern: "\\S" },
    email: { type: "string", format: "email" },
    size: { type: "string", enum: ["small", "large"] },
    count: { type: "integer", minimum: 1, maximum: 5 },
  },
};
const VALID_WIDGET = { name: "Cog", email: "cog@example.com" };
const JSON_HEADERS = { "content-type": "application/json" };

/** The real app plus a test-only route. No test here uses the database. */
function startApp(options: FastifyServerOptions = {}): FastifyInstance {
  const app = buildApp(
    createPool("postgres://user:not-a-secret@127.0.0.1:1/helpdesk"),
    options,
  );
  onTestFinished(() => app.close());
  app.post(
    "/widgets/:number",
    {
      schema: {
        params: {
          type: "object",
          properties: { number: { type: "integer", minimum: 1 } },
        },
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: { page: { type: "integer" }, sort: { type: "string" } },
        },
        body: WIDGET_BODY,
      },
    },
    async (request) => ({
      params: request.params,
      query: request.query,
      body: request.body,
    }),
  );
  return app;
}

async function postWidget(payload: unknown, url = "/widgets/1") {
  return startApp().inject({
    method: "POST",
    url,
    headers: JSON_HEADERS,
    payload: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

type Response = Awaited<ReturnType<typeof postWidget>>;

function expectError(response: Response, status: number, code: string): void {
  expect(response.statusCode).toBe(status);
  expectErrorShape(response);
  expect(response.json().error.code).toBe(code);
}

/** Checks for exactly these problems, in any order. */
function expectProblems(response: Response, problems: [string, string][]) {
  expectError(response, 400, "VALIDATION_FAILED");
  const details: { field: string; reason: string }[] =
    response.json().error.details;
  expect(details.map(({ field, reason }) => [field, reason]).sort()).toEqual(
    problems.sort(),
  );
}

test("lists each invalid field with a readable reason", async () => {
  const response = await postWidget({
    email: "not-an-email",
    size: "medium",
    count: 9,
  });

  expectProblems(response, [
    ["name", "is required"],
    ["email", "must be a valid email"],
    ["size", "must be one of: small, large"],
    ["count", "must be at most 5"],
  ]);
});

test("explains length and type limits", async () => {
  const response = await postWidget({
    ...VALID_WIDGET,
    name: "Much too long",
    count: 0,
    size: 1,
  });

  expectProblems(response, [
    ["name", "must be at most 10 characters"],
    ["count", "must be at least 1"],
    ["size", "must be a string"],
    ["size", "must be one of: small, large"],
  ]);
});

test.each(["", "   "])("a blank field is reported once: %j", async (name) => {
  const response = await postWidget({ ...VALID_WIDGET, name });

  expectProblems(response, [["name", "must not be blank"]]);
});

test("a missing body returns 400", async () => {
  const app = startApp();

  const response = await app.inject({ method: "POST", url: "/widgets/1" });
  expectProblems(response, [["body", "must be a JSON object"]]);

  const empty = await app.inject({
    method: "POST",
    url: "/widgets/1",
    headers: JSON_HEADERS,
  });
  expectProblems(empty, [["body", "must be a JSON object"]]);
});

test("body values are not converted between types", async () => {
  const response = await postWidget({ ...VALID_WIDGET, name: 5, count: "2" });

  expectProblems(response, [
    ["name", "must be a string"],
    ["count", "must be an integer"],
  ]);
});

test("path and query values are converted", async () => {
  const response = await postWidget(VALID_WIDGET, "/widgets/7?page=2");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    params: { number: 7 },
    query: { page: 2 },
    body: VALID_WIDGET,
  });
});

test("names an unknown body field and lists the allowed fields", async () => {
  const response = await postWidget({ ...VALID_WIDGET, nmae: "Cog", id: 3 });

  const reason = "not recognised. Allowed fields: name, email, size, count";
  expectProblems(response, [
    ["nmae", reason],
    ["id", reason],
  ]);
});

test("names an unknown query parameter and lists the allowed ones", async () => {
  const response = await postWidget(VALID_WIDGET, "/widgets/1?pgae=2");

  expectProblems(response, [
    ["pgae", "not recognised. Allowed parameters: page, sort"],
  ]);
});

test("GET /health rejects an unknown query parameter", async () => {
  const response = await injectChecked(startApp(), { url: "/health?x=1" });

  expectProblems(response, [
    ["x", "not recognised. No parameters are allowed"],
  ]);
});

test("a route with no query schema still rejects unknown parameters", async () => {
  const app = startApp();
  app.get("/plain", async () => ({}));

  const response = await app.inject("/plain?x=1");

  expectProblems(response, [
    ["x", "not recognised. No parameters are allowed"],
  ]);
});

test("reports path, query and body problems together", async () => {
  const response = await postWidget(
    { ...VALID_WIDGET, name: "" },
    "/widgets/abc?page=two&x=1",
  );

  expectProblems(response, [
    ["number", "must be an integer"],
    ["page", "must be an integer"],
    ["x", "not recognised. Allowed parameters: page, sort"],
    ["name", "must not be blank"],
  ]);
});

test("malformed JSON is reported with path and query problems", async () => {
  const response = await postWidget('{"name":', "/widgets/0?x=1");

  expectProblems(response, [
    ["body", "must be valid JSON"],
    ["number", "must be at least 1"],
    ["x", "not recognised. Allowed parameters: page, sort"],
  ]);
});

test("a body that is too large returns 413", async () => {
  const response = await postWidget({ name: "x".repeat(1024 * 1024) });

  expectError(response, 413, "PAYLOAD_TOO_LARGE");
});

test.each(["text/plain", "application/xml"])(
  "an unsupported content type returns 415: %s",
  async (contentType) => {
    const response = await startApp().inject({
      method: "POST",
      url: "/widgets/1",
      headers: { "content-type": contentType },
      payload: "hello",
    });

    expectError(response, 415, "UNSUPPORTED_MEDIA_TYPE");
  },
);

test("a malformed URL returns 400", async () => {
  const response = await injectChecked(startApp(), { url: "/%zz" });

  expectProblems(response, [["path", "must be a valid URL path"]]);
});

test("an overlong path value returns 400", async () => {
  const response = await postWidget(
    VALID_WIDGET,
    `/widgets/${"1".repeat(200)}`,
  );

  expectProblems(response, [["path", "contains a value that is too long"]]);
});

test.each([
  ["GET", "/nowhere"],
  ["GET", "/nowhere?x=1"],
  ["DELETE", "/health"],
] as const)("an unknown route returns 404: %s %s", async (method, url) => {
  const response = await injectChecked(startApp(), { method, url });

  expectError(response, 404, "NOT_FOUND");
});

test("an unexpected exception returns a generic 500 and is logged", async () => {
  const logs: string[] = [];
  const app = startApp({
    logger: { level: "error", stream: { write: (line) => logs.push(line) } },
  });
  app.get("/fails", async () => {
    throw new Error("secret detail");
  });

  const response = await app.inject("/fails");

  expectError(response, 500, "INTERNAL_ERROR");
  expect(response.body).not.toMatch(/secret|stack|errors\.test/);
  expect(logs).toHaveLength(1);
  expect(JSON.parse(logs[0]!).err).toMatchObject({
    message: "secret detail",
    stack: expect.stringContaining("errors.test.ts"),
  });
});

test.each([
  Object.assign(new Error("secret detail"), {
    statusCode: 404,
    code: "SECRET_CODE",
  }),
  "secret detail",
  null,
])(
  "anything unexpected that is thrown returns a generic 500: %s",
  async (thrown) => {
    const app = startApp();
    app.get("/fails", async () => {
      throw thrown;
    });

    const response = await app.inject("/fails");

    expectError(response, 500, "INTERNAL_ERROR");
    expect(response.body).not.toMatch(/secret/i);
  },
);

test.each([
  ["an empty JSON body", "application/json", ""],
  ["malformed JSON", "application/json", "{"],
  ["a body that is too large", "application/json", "x".repeat(2_000_000)],
  ["an unsupported content type", "text/plain", "hello"],
])(
  "an unknown route returns 404 even with %s",
  async (_name, contentType, payload) => {
    const response = await injectChecked(startApp(), {
      method: "POST",
      url: "/nowhere",
      headers: { "content-type": contentType },
      payload,
    });

    expectError(response, 404, "NOT_FOUND");
  },
);

test("an empty JSON body is explained when the route has no body schema", async () => {
  const app = startApp();
  app.post("/plain", async () => ({}));

  const response = await app.inject({
    method: "POST",
    url: "/plain",
    headers: JSON_HEADERS,
  });

  expectProblems(response, [["body", "must be a JSON object"]]);
});

test.each(["querystring", "body"])(
  "a route whose %s schema would ignore unknown names can't be registered",
  (part) => {
    const app = startApp();
    const register = (schema: object) =>
      app.post("/loose", { schema: { [part]: schema } }, async () => ({}));
    const message = `POST /loose: the ${part} schema must set additionalProperties to false`;
    const properties = { page: { type: "integer" } };

    expect(() => register({ type: "object", properties })).toThrow(message);
    expect(() =>
      register({ type: "object", properties, additionalProperties: true }),
    ).toThrow(message);
  },
);

test.each([
  ["no schema", "/things/:id", undefined],
  ["a copy of ID_PARAMS", "/things/:id", { params: { ...ID_PARAMS } }],
  ["a nested path", "/things/:id/parts", undefined],
  ["a pattern on the id", "/things/:id(^\\d+$)", undefined],
])(
  "a route with an :id that doesn't use ID_PARAMS can't be registered: %s",
  (_name, url, schema) => {
    const app = startApp();

    expect(() => app.get(url, { schema }, async () => ({}))).toThrow(
      `GET ${url}: the params schema must be ID_PARAMS.`,
    );
  },
);

test("a prefixed route with an :id that doesn't use ID_PARAMS can't be registered", async () => {
  const app = startApp();
  app.register(
    async (things) => {
      things.get("/parts", async () => ({}));
    },
    { prefix: "/things/:id" },
  );

  const start = async () => {
    await app.ready();
  };
  await expect(start()).rejects.toThrow(
    "GET /things/:id/parts: the params schema must be ID_PARAMS.",
  );
});

test("a route with an :id that uses ID_PARAMS can be registered", async () => {
  const app = startApp();
  app.get("/things/:id", { schema: { params: ID_PARAMS } }, async () => ({}));
  // Only a parameter called exactly "id" is checked.
  app.get("/others/:idea", async () => ({}));

  expect((await app.inject("/things/5")).statusCode).toBe(200);
  expect((await app.inject("/others/5")).statusCode).toBe(200);
});

test.each([
  ["NOT_FOUND", 404],
  ["TICKET_CLOSED", 409],
  ["INVALID_STATUS_CHANGE", 409],
  ["ASSIGNEE_REQUIRED", 409],
  ["EMAIL_IN_USE", 409],
  ["UNKNOWN_AGENT", 422],
] as const)("an ApiError with code %s returns %i", async (code, status) => {
  const app = startApp();
  app.get("/fails", async () => {
    throw new ApiError(code, "A message for the client.");
  });

  const response = await app.inject("/fails");

  expectError(response, status, code);
  expect(response.json().error.message).toBe("A message for the client.");
});
