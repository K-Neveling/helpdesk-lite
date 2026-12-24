import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { findProblems, type Problem } from "./validation.ts";

/** The codes used so far, from ErrorCode in docs/openapi.yaml. */
type ErrorCode =
  | "VALIDATION_FAILED"
  | "NOT_FOUND"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "INTERNAL_ERROR"
  | "SERVICE_UNAVAILABLE";

export function sendError(
  reply: FastifyReply,
  status: number,
  code: ErrorCode,
  message: string,
  details?: Problem[],
): FastifyReply {
  return reply.code(status).send({ error: { code, message, details } });
}

function sendProblems(reply: FastifyReply, problems: Problem[]): FastifyReply {
  return sendError(
    reply,
    400,
    "VALIDATION_FAILED",
    "The request is not valid.",
    problems,
  );
}

function sendNotFound(reply: FastifyReply): FastifyReply {
  return sendError(reply, 404, "NOT_FOUND", "There is no such route.");
}

/**
 * Turns anything thrown into the contract's error shape. Only errors that
 * Fastify is known to raise for a bad request are explained to the client.
 * Anything else is logged and hidden behind a generic 500.
 */
export function handleError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const code = (error as { code?: unknown } | null | undefined)?.code;

  // Fastify reads the body before it reports an unknown route, so a bad body
  // (a "CTP", or content type parser, error) would otherwise hide the 404.
  if (request.is404 && String(code).startsWith("FST_ERR_CTP_")) {
    return sendNotFound(reply);
  }

  switch (code) {
    case "FST_ERR_VALIDATION":
      return sendProblems(
        reply,
        findProblems(request, ["params", "querystring", "body"]),
      );
    case "FST_ERR_CTP_EMPTY_JSON_BODY":
      return sendProblems(reply, [
        ...findProblems(request, ["params", "querystring"]),
        { field: "body", reason: "must be a JSON object" },
      ]);
    case "FST_ERR_CTP_INVALID_JSON_BODY":
      return sendProblems(reply, [
        ...findProblems(request, ["params", "querystring"]),
        { field: "body", reason: "must be valid JSON" },
      ]);
    case "FST_ERR_BAD_URL":
      return sendProblems(reply, [
        { field: "path", reason: "must be a valid URL path" },
      ]);
    case "FST_ERR_MAX_PARAM_LENGTH":
      return sendProblems(reply, [
        { field: "path", reason: "contains a value that is too long" },
      ]);
    case "FST_ERR_CTP_BODY_TOO_LARGE":
      return sendError(
        reply,
        413,
        "PAYLOAD_TOO_LARGE",
        "The request body is too large.",
      );
    case "FST_ERR_CTP_INVALID_MEDIA_TYPE":
      return sendError(
        reply,
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "The request body must be sent as application/json.",
      );
    default:
      request.log.error({ err: error }, "Unexpected error");
      return sendError(
        reply,
        500,
        "INTERNAL_ERROR",
        "Something went wrong. Please try again later.",
      );
  }
}

export function useErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler(handleError);
  app.setNotFoundHandler((_request, reply) => sendNotFound(reply));
  // Fastify accepts plain text by default, but the contract only allows JSON.
  app.removeContentTypeParser("text/plain");
}
