import { Ajv, type ErrorObject, type Options } from "ajv";
import addFormats from "ajv-formats";
import type { FastifyInstance, FastifyRequest } from "fastify";

export interface Problem {
  field: string;
  reason: string;
}

type RequestPart = "params" | "querystring" | "body";

const OPTIONS: Options = {
  allErrors: true,
  useDefaults: true,
  // Adds the failing schema to each error, to list the allowed names.
  verbose: true,
};
const bodyAjv = new Ajv(OPTIONS);
// Path and query values always arrive as text, so only they are converted.
const textAjv = new Ajv({ ...OPTIONS, coerceTypes: true });
addFormats.default(bodyAjv);
addFormats.default(textAjv);

const NOT_BLANK_PATTERN = "\\S";
// PostgreSQL text can't hold this character, so saving it would fail.
const NUL_PATTERN = "\\u0000";

/** The schema for every required text field, except emails and fixed lists. */
export function requiredText(maxLength?: number) {
  return {
    type: "string",
    minLength: 1,
    ...(maxLength !== undefined && { maxLength }),
    pattern: NOT_BLANK_PATTERN,
    // Without the type, this would also reject every value that isn't text.
    not: { type: "string", pattern: NUL_PATTERN },
  };
}

const ID_FORMAT = "id";
// PostgreSQL's integer limit
const MAX_ID = 2_147_483_647;

textAjv.addFormat(ID_FORMAT, {
  type: "string",
  validate: (text) => /^[1-9][0-9]*$/.test(text) && Number(text) <= MAX_ID,
});

/**
 * The params schema for every route with an `:id`. The id stays text, so the
 * route converts it with `Number()`. An integer schema would turn "0x10" into
 * 16 and accept it. Adding a text rule beside it would return 400, but
 * findProblems would then check the converted 16 and have nothing to report.
 */
export const ID_PARAMS = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", format: ID_FORMAT } },
};

// Matches ":id" anywhere in a path, but not a longer name such as ":idea".
const ID_IN_PATH = /:id(?!\w)/;

/** Replaces Fastify's defaults, which drop unknown fields and convert types. */
export function useStrictValidation(app: FastifyInstance): void {
  app.setValidatorCompiler(({ schema, httpPart }) =>
    (httpPart === "body" ? bodyAjv : textAjv).compile(schema as object),
  );

  app.addHook("onRoute", (route) => {
    for (const part of ["querystring", "body"] as const) {
      const schema = route.schema?.[part] as
        { additionalProperties?: unknown } | undefined;
      // Otherwise the route would silently ignore unknown names.
      if (schema && schema.additionalProperties !== false) {
        throw new Error(
          `${route.method} ${route.url}: the ${part} schema must set additionalProperties to false.`,
        );
      }
    }

    // Compares the object itself, so a similar schema can't weaken the rule.
    if (ID_IN_PATH.test(route.url) && route.schema?.params !== ID_PARAMS) {
      throw new Error(
        `${route.method} ${route.url}: the params schema must be ID_PARAMS.`,
      );
    }

    // A route that declares no query parameters accepts none.
    route.schema = {
      ...route.schema,
      querystring: route.schema?.querystring ?? {
        type: "object",
        additionalProperties: false,
      },
    };
  });
}

/**
 * Fastify stops at the first part of a request that fails, so this checks
 * each part again to report every problem at once.
 */
export function findProblems(
  request: FastifyRequest,
  parts: RequestPart[],
): Problem[] {
  const problems = new Map<string, Problem>();
  for (const part of parts) {
    const validate = request.getValidationFunction(part);
    const value = part === "querystring" ? request.query : request[part];
    if (!validate || validate(value)) continue;

    for (const error of (validate.errors ?? []) as ErrorObject[]) {
      const problem = describe(error, part);
      // A blank value can break two rules that have the same reason.
      problems.set(JSON.stringify(problem), problem);
    }
  }
  return [...problems.values()];
}

function describe(error: ErrorObject, part: RequestPart): Problem {
  const parent = error.instancePath.split("/").slice(1);
  const { params } = error;

  switch (error.keyword) {
    case "required":
      return {
        field: [...parent, params.missingProperty].join("."),
        reason: "is required",
      };
    case "additionalProperties":
      return {
        field: [...parent, params.additionalProperty].join("."),
        reason: `not recognised. ${allowedNames(error, part)}`,
      };
    default:
      return {
        field: parent.join(".") || part,
        reason: explain(error),
      };
  }
}

function allowedNames(error: ErrorObject, part: RequestPart): string {
  const kind = part === "body" ? "fields" : "parameters";
  const names = Object.keys(error.parentSchema?.properties ?? {});
  return names.length > 0
    ? `Allowed ${kind}: ${names.join(", ")}`
    : `No ${kind} are allowed`;
}

function explain({ keyword, params, schema, message }: ErrorObject): string {
  switch (keyword) {
    case "type":
      return `must be ${TYPE_NAMES[params.type] ?? params.type}`;
    case "enum":
      return `must be one of: ${params.allowedValues.join(", ")}`;
    case "format":
      if (params.format === ID_FORMAT) {
        return `must be a whole number from 1 to ${MAX_ID}`;
      }
      return `must be a valid ${params.format}`;
    case "minimum":
      return `must be at least ${params.limit}`;
    case "maximum":
      return `must be at most ${params.limit}`;
    case "maxLength":
      return `must be at most ${params.limit} characters`;
    case "minLength":
      if (params.limit === 1) return NOT_BLANK;
      break;
    case "pattern":
      if (params.pattern === NOT_BLANK_PATTERN) return NOT_BLANK;
      break;
    case "not":
      if ((schema as { pattern?: unknown }).pattern === NUL_PATTERN) {
        return "must not contain a NUL character";
      }
      break;
  }
  return message ?? "is not valid";
}

const NOT_BLANK = "must not be blank";

const TYPE_NAMES: Record<string, string> = {
  string: "a string",
  integer: "an integer",
  object: "a JSON object",
};
