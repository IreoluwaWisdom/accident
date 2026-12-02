import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { z } from "zod";

const requestIdSchema = z.string().uuid();

declare module "express-serve-static-core" {
  interface Request {
    requestId: string;
    authUserId?: string;
  }
}

export const requestContext: RequestHandler = (request, response, next) => {
  const headerRequestId = requestIdSchema.safeParse(
    request.header("x-request-id"),
  );
  const bodyRequestId =
    typeof request.body === "object" && request.body !== null
      ? requestIdSchema.safeParse(request.body.requestId)
      : null;
  request.requestId = bodyRequestId?.success
    ? bodyRequestId.data
    : headerRequestId.success
      ? headerRequestId.data
      : randomUUID();
  response.setHeader("x-request-id", request.requestId);
  next();
};

export {};
