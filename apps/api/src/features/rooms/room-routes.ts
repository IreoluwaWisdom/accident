import { Router } from "express";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

import {
  actionRequestSchema,
  createRoomRequestSchema,
  joinRoomRequestSchema,
  lockSecretRequestSchema,
  submitGuessRequestSchema,
} from "@accident/contracts";
import type { RoomService } from "./room-service.js";
import type { AuthVerifier } from "../../auth/supabase-auth.js";
import { authenticatedUserId, requireAuth } from "../../auth/require-auth.js";
import { apiError } from "../../http/api-error.js";

const roomIdSchema = z.string().uuid();

export function createRoomRouter(
  service: RoomService,
  authVerifier: AuthVerifier,
): Router {
  const router = Router();
  router.use(createRateLimit(120));
  router.use(requireAuth(authVerifier));

  router.post(
    "/",
    createRateLimit(20),
    asyncRoute(async (request, response) => {
      const input = parseBody(createRoomRequestSchema, request.body);
      const result = await service.createRoom(
        authenticatedUserId(request),
        input,
      );
      response.status(result.replayed ? 200 : 201).json(result.snapshot);
    }),
  );

  router.post(
    "/join",
    createRateLimit(30),
    asyncRoute(async (request, response) => {
      const input = parseBody(joinRoomRequestSchema, request.body);
      const result = await service.joinRoom(
        authenticatedUserId(request),
        input,
      );
      response.status(200).json(result.snapshot);
    }),
  );

  router.get(
    "/:roomId",
    asyncRoute(async (request, response) => {
      const roomId = parseRoomId(request.params.roomId);
      const snapshot = await service.getRoom(
        authenticatedUserId(request),
        roomId,
      );
      response.status(200).json(snapshot);
    }),
  );

  router.post(
    "/:roomId/secret",
    createRateLimit(30),
    asyncRoute(async (request, response) => {
      const roomId = parseRoomId(request.params.roomId);
      const input = parseBody(lockSecretRequestSchema, request.body);
      const result = await service.lockSecret(
        authenticatedUserId(request),
        roomId,
        input,
      );
      response.status(200).json(result.snapshot);
    }),
  );

  router.post(
    "/:roomId/guesses",
    createRateLimit(30),
    asyncRoute(async (request, response) => {
      const roomId = parseRoomId(request.params.roomId);
      const input = parseBody(submitGuessRequestSchema, request.body);
      const result = await service.submitGuess(
        authenticatedUserId(request),
        roomId,
        input,
      );
      response.status(200).json(result.snapshot);
    }),
  );

  router.post(
    "/:roomId/leave",
    createRateLimit(20),
    asyncRoute(async (request, response) => {
      const roomId = parseRoomId(request.params.roomId);
      const input = parseBody(actionRequestSchema, request.body);
      const result = await service.leaveRoom(
        authenticatedUserId(request),
        roomId,
        input.requestId,
      );
      response.status(200).json(result.snapshot);
    }),
  );

  router.post(
    "/:roomId/rematch",
    createRateLimit(20),
    asyncRoute(async (request, response) => {
      const roomId = parseRoomId(request.params.roomId);
      const input = parseBody(actionRequestSchema, request.body);
      const result = await service.rematch(
        authenticatedUserId(request),
        roomId,
        input.requestId,
      );
      response.status(result.replayed ? 200 : 201).json(result.snapshot);
    }),
  );

  return router;
}

function createRateLimit(limit: number): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (request, response) => {
      response.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please wait before trying again.",
        },
        requestId: request.requestId,
      });
    },
  });
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw apiError(
      "INVALID_REQUEST",
      400,
      "Request body does not match the endpoint contract.",
    );
  }
  return parsed.data;
}

function parseRoomId(value: string | string[] | undefined): string {
  const parsed = roomIdSchema.safeParse(
    Array.isArray(value) ? value[0] : value,
  );
  if (!parsed.success) {
    throw apiError("INVALID_REQUEST", 400, "Room ID must be a UUID.");
  }
  return parsed.data;
}

type AsyncRoute = (
  request: Request,
  response: Response,
  next: NextFunction,
) => Promise<void>;

function asyncRoute(handler: AsyncRoute): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}
