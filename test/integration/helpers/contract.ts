import { readFileSync } from "node:fs";
import path from "node:path";
import { Ajv, type AnySchemaObject } from "ajv";
import addFormats from "ajv-formats";
import type {
  FastifyInstance,
  InjectOptions,
  LightMyRequestResponse,
} from "fastify";
import { parse } from "yaml";

interface ResponseObject {
  $ref?: string;
  content?: Record<string, { schema: AnySchemaObject }>;
}

interface Operation {
  requestBody?: unknown;
  responses: Record<string, ResponseObject>;
}

interface Contract {
  paths: Record<string, Record<string, Operation>>;
  components: { responses: Record<string, ResponseObject> };
}

const contract = parse(
  readFileSync(
    path.join(import.meta.dirname, "../../../docs/openapi.yaml"),
    "utf8",
  ),
) as Contract;

// Not strict, because OpenAPI adds keywords such as `example`.
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats.default(ajv);

const ERROR_RESPONSE: ResponseObject = {
  content: {
    "application/json": { schema: { $ref: "#/components/schemas/Error" } },
  },
};

/**
 * Sends a request like `app.inject()`, then fails the test if the contract
 * doesn't allow the response. Use it for every API test.
 */
export async function injectChecked(
  app: FastifyInstance,
  request: InjectOptions,
): Promise<LightMyRequestResponse> {
  const response = await app.inject(request);
  const { method = "GET", url = "/" } = response.raw.req;
  const name = `${method} ${url} returned ${response.statusCode}`;

  const documented = findResponse(method, url, response.statusCode);
  if (!documented) {
    throw new Error(`${name}, which is not in docs/openapi.yaml.`);
  }
  checkBody(name, response, documented);
  return response;
}

/** For routes that only exist in a test, so aren't in the contract. */
export function expectErrorShape(response: LightMyRequestResponse): void {
  checkBody(`Status ${response.statusCode}`, response, ERROR_RESPONSE);
}

function findResponse(
  method: string,
  url: string,
  status: number,
): ResponseObject | undefined {
  const pathname = url.split("?")[0]!;
  const operation = findOperation(method, pathname);
  const documented = operation?.responses[status];
  if (documented) {
    const name = documented.$ref?.split("/").at(-1);
    return name ? contract.components.responses[name] : documented;
  }
  return isGeneralError(status, pathname, operation)
    ? ERROR_RESPONSE
    : undefined;
}

function findOperation(
  method: string,
  pathname: string,
): Operation | undefined {
  const template = Object.keys(contract.paths).find((candidate) =>
    new RegExp(`^${candidate.replaceAll(/\{\w+\}/g, "[^/]*")}$`).test(pathname),
  );
  return template === undefined
    ? undefined
    : contract.paths[template]![method.toLowerCase()];
}

/** The errors that the contract's introduction allows without listing them. */
function isGeneralError(
  status: number,
  pathname: string,
  operation: Operation | undefined,
): boolean {
  switch (status) {
    case 400:
      return !operation && !canDecode(pathname);
    case 404:
      return !operation;
    case 413:
    case 415:
      return operation?.requestBody !== undefined;
    default:
      return status === 500;
  }
}

function canDecode(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return true;
  } catch {
    return false;
  }
}

function checkBody(
  name: string,
  response: LightMyRequestResponse,
  documented: ResponseObject,
): void {
  if (!documented.content) {
    if (response.body !== "") {
      throw new Error(`${name} with a body, but the contract has none.`);
    }
    return;
  }

  const contentType = String(response.headers["content-type"]).split(";")[0]!;
  const schema = documented.content[contentType]?.schema;
  if (!schema) {
    throw new Error(
      `${name} with content type ${contentType}, which is not in the contract.`,
    );
  }

  // The components are included so that "#/components/..." references resolve.
  const validate = ajv.compile({ ...schema, components: contract.components });
  if (!validate(response.json())) {
    throw new Error(
      `${name} with a body that breaks the contract: ` +
        `${ajv.errorsText(validate.errors, { dataVar: "body" })}\n${response.body}`,
    );
  }
}
