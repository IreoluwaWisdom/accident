import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler } from "express";

import { apiErrorResponseSchema } from "@accident/contracts";

import { ApiError } from "./api-error.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  _next,
) => {
  const requestId = request.requestId ?? randomUUID();
  if (error instanceof ApiError) {
    response.status(error.status).json(
      apiErrorResponseSchema.parse({
        error: { code: error.code, message: error.message },
        requestId,
      }),
    );
    return;
  }

  if (isRequestParsingError(error)) {
    response.status(400).json(
      apiErrorResponseSchema.parse({
        error: {
          code: "INVALID_REQUEST",
          message: "Request body must be valid JSON within the allowed size.",
        },
        requestId,
      }),
    );
    return;
  }

  console.error("Unhandled API request error", {
    requestId,
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  response.status(500).json(
    apiErrorResponseSchema.parse({
      error: {
        code: "INTERNAL_ERROR",
        message: "The request could not be completed.",
      },
      requestId,
    }),
  );
};

function isRequestParsingError(
  error: unknown,
): error is Readonly<{ status: number }> {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 400 || error.status === 413)
  );
}
