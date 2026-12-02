import type { Request, RequestHandler } from "express";

import { apiError } from "../http/api-error.js";
import type { AuthVerifier } from "./supabase-auth.js";

const bearerTokenPattern = /^Bearer ([^\s]{1,4096})$/i;

export function requireAuth(verifier: AuthVerifier): RequestHandler {
  return (request, _response, next) => {
    const header = request.header("authorization");
    const match = header ? bearerTokenPattern.exec(header) : null;
    if (!match?.[1]) {
      next(
        apiError(
          "UNAUTHORIZED",
          401,
          "A valid Supabase access token is required.",
        ),
      );
      return;
    }

    void verifier
      .verify(match[1])
      .then((user) => {
        if (!user) {
          next(
            apiError(
              "UNAUTHORIZED",
              401,
              "A valid Supabase access token is required.",
            ),
          );
          return;
        }
        request.authUserId = user.id;
        next();
      })
      .catch(next);
  };
}

export function authenticatedUserId(request: Request): string {
  if (!request.authUserId) {
    throw apiError(
      "UNAUTHORIZED",
      401,
      "A valid Supabase access token is required.",
    );
  }
  return request.authUserId;
}
