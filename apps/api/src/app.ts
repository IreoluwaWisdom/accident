import express from "express";
import { Pool } from "pg";

import { API_VERSION, type HealthResponse } from "@accident/contracts";

import {
  SupabaseAuthVerifier,
  type AuthVerifier,
} from "./auth/supabase-auth.js";
import { PostgresRoomRepository } from "./features/rooms/room-repository.js";
import type { RoomRepository } from "./features/rooms/room-repository.js";
import { createRoomRouter } from "./features/rooms/room-routes.js";
import { RoomService } from "./features/rooms/room-service.js";
import { apiError } from "./http/api-error.js";
import { errorHandler } from "./http/error-handler.js";
import { requestContext } from "./http/request-context.js";
import { environment, roomsConfigured } from "./config/env.js";

export type AppDependencies = Readonly<{
  roomService: RoomService;
  authVerifier: AuthVerifier;
}>;

const defaultDependencies = createConfiguredDependencies();

export const app = createApp(defaultDependencies);
export const roomService = defaultDependencies?.roomService ?? null;

export function createApp(dependencies?: AppDependencies): express.Express {
  const application = express();
  application.disable("x-powered-by");
  if (environment.TRUST_PROXY > 0) {
    application.set("trust proxy", environment.TRUST_PROXY);
  }
  application.use(express.json({ limit: "16kb" }));
  application.use(requestContext);

  application.get("/health", (_request, response) => {
    const health: HealthResponse = { status: "ok", apiVersion: API_VERSION };
    response.status(200).json(health);
  });

  if (dependencies) {
    application.use(
      "/v1/rooms",
      createRoomRouter(dependencies.roomService, dependencies.authVerifier),
    );
  } else {
    application.use("/v1/rooms", (_request, _response, next) => {
      next(
        apiError(
          "SERVICE_UNAVAILABLE",
          503,
          "Friend rooms are not configured on this API.",
        ),
      );
    });
  }

  application.use((_request, _response, next) => {
    next(apiError("INVALID_REQUEST", 404, "API endpoint was not found."));
  });
  application.use(errorHandler);
  return application;
}

function createConfiguredDependencies(): AppDependencies | undefined {
  if (!roomsConfigured) {
    return undefined;
  }

  const {
    DATABASE_URL,
    IDEMPOTENCY_HMAC_SECRET,
    SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_URL,
  } = environment;
  if (
    !DATABASE_URL ||
    !IDEMPOTENCY_HMAC_SECRET ||
    !SUPABASE_PUBLISHABLE_KEY ||
    !SUPABASE_URL
  ) {
    throw new Error("Friend room configuration is incomplete");
  }

  const pool = new Pool({
    connectionString: DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 300_000,
    keepAlive: true,
    application_name: "accident-api",
  });
  const repository: RoomRepository = new PostgresRoomRepository(pool);
  return {
    roomService: new RoomService(repository, {
      idempotencyHmacSecret: IDEMPOTENCY_HMAC_SECRET,
    }),
    authVerifier: new SupabaseAuthVerifier(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}
