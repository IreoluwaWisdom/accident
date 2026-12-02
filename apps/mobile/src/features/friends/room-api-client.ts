import { z } from "zod";

import {
  apiErrorResponseSchema,
  roomSnapshotSchema,
} from "@accident/contracts";
import type {
  CreateRoomRequest,
  JoinRoomRequest,
  RoomSnapshot,
} from "@accident/contracts";

const requestIdSchema = z.string().uuid();
const roomIdSchema = z.string().uuid();

const pendingRoomActionSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("create"),
      rulesId: z.enum(["digits-3", "digits-4", "digits-5"]),
      displayName: z.string().min(1).max(32),
      requestId: requestIdSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal("join"),
      roomCode: z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/),
      displayName: z.string().min(1).max(32),
      requestId: requestIdSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal("secret"),
      roomId: roomIdSchema,
      code: z.string().min(1).max(5),
      requestId: requestIdSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal("guess"),
      roomId: roomIdSchema,
      code: z.string().min(1).max(5),
      round: z.number().int().positive(),
      requestId: requestIdSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal("leave"),
      roomId: roomIdSchema,
      requestId: requestIdSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal("rematch"),
      roomId: roomIdSchema,
      requestId: requestIdSchema,
    })
    .strict(),
]);

export type PendingRoomAction = z.infer<typeof pendingRoomActionSchema>;

export type NewRoomAction =
  | Readonly<{
      operation: "create";
      rulesId: CreateRoomRequest["rulesId"];
      displayName: string;
    }>
  | Readonly<{
      operation: "join";
      roomCode: JoinRoomRequest["roomCode"];
      displayName: string;
    }>
  | Readonly<{ operation: "secret"; roomId: string; code: string }>
  | Readonly<{
      operation: "guess";
      roomId: string;
      code: string;
      round: number;
    }>
  | Readonly<{ operation: "leave"; roomId: string }>
  | Readonly<{ operation: "rematch"; roomId: string }>;

export interface FriendAuth {
  getAccessToken(): Promise<string>;
  refreshAccessToken(): Promise<string>;
}

export interface SecureKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type RoomApiClientOptions = Readonly<{
  apiBaseUrl: string;
  auth: FriendAuth;
  secureStorage: SecureKeyValueStore;
  createRequestId: () => string;
  onRoomOpened?: (roomId: string) => Promise<void>;
  fetcher?: typeof fetch;
}>;

export class FriendApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "FriendApiError";
  }
}

export class FriendNetworkError extends Error {
  constructor(
    message = "The server could not be reached. Your request is saved for a safe retry.",
  ) {
    super(message);
    this.name = "FriendNetworkError";
  }
}

export class PendingActionConflictError extends Error {
  constructor() {
    super(
      "A previous room action is still awaiting confirmation. Retry it before starting another action.",
    );
    this.name = "PendingActionConflictError";
  }
}

export class PendingActionNotFoundError extends Error {
  constructor() {
    super("There is no saved room action to retry.");
    this.name = "PendingActionNotFoundError";
  }
}

export class PendingActionStorageError extends Error {
  constructor() {
    super("A saved room action could not be read safely.");
    this.name = "PendingActionStorageError";
  }
}

const PENDING_ACTION_KEY_PREFIX = "accident.friend.pending.";
const REQUEST_TIMEOUT_MS = 15_000;

export class FriendRoomApiClient {
  private readonly baseUrl: string;
  private readonly fetcher: typeof fetch;

  constructor(private readonly options: RoomApiClientOptions) {
    const parsedUrl = z.string().url().safeParse(options.apiBaseUrl);
    if (!parsedUrl.success) {
      throw new Error("Friend API base URL must be a valid URL.");
    }
    this.baseUrl = options.apiBaseUrl.replace(/\/+$/, "");
    this.fetcher = options.fetcher ?? fetch;
  }

  createRoom(
    input: Omit<CreateRoomRequest, "requestId">,
  ): Promise<RoomSnapshot> {
    return this.mutate({ operation: "create", ...input });
  }

  joinRoom(input: Omit<JoinRoomRequest, "requestId">): Promise<RoomSnapshot> {
    return this.mutate({ operation: "join", ...input });
  }

  lockSecret(roomId: string, code: string): Promise<RoomSnapshot> {
    return this.mutate({ operation: "secret", roomId, code });
  }

  submitGuess(
    roomId: string,
    code: string,
    round: number,
  ): Promise<RoomSnapshot> {
    return this.mutate({ operation: "guess", roomId, code, round });
  }

  leaveRoom(roomId: string): Promise<RoomSnapshot> {
    return this.mutate({ operation: "leave", roomId });
  }

  rematch(roomId: string): Promise<RoomSnapshot> {
    return this.mutate({ operation: "rematch", roomId });
  }

  async getRoom(roomId: string, signal?: AbortSignal): Promise<RoomSnapshot> {
    const parsedRoomId = roomIdSchema.safeParse(roomId);
    if (!parsedRoomId.success) {
      throw new Error("Room ID must be a UUID.");
    }
    const response = await this.request(
      `/v1/rooms/${parsedRoomId.data}`,
      undefined,
      signal,
    );
    return parseSnapshot(await readJson(response));
  }

  async getPendingAction(scope: string): Promise<PendingRoomAction | null> {
    const key = pendingActionKey(scope);
    const stored = await this.options.secureStorage.getItem(key);
    if (stored === null) {
      return null;
    }
    let value: unknown;
    try {
      value = JSON.parse(stored);
    } catch {
      throw new PendingActionStorageError();
    }
    const pending = pendingRoomActionSchema.safeParse(value);
    if (!pending.success || actionScope(pending.data) !== scope) {
      throw new PendingActionStorageError();
    }
    return pending.data;
  }

  async retryPendingAction(
    scope: string,
    signal?: AbortSignal,
  ): Promise<RoomSnapshot> {
    const action = await this.getPendingAction(scope);
    if (!action) {
      throw new PendingActionNotFoundError();
    }
    return this.executePendingAction(action, signal);
  }

  private async mutate(action: NewRoomAction): Promise<RoomSnapshot> {
    const scope = actionScope(action);
    const existing = await this.getPendingAction(scope);
    let pendingAction: PendingRoomAction;

    if (existing) {
      if (actionFingerprint(existing) !== actionFingerprint(action)) {
        throw new PendingActionConflictError();
      }
      pendingAction = existing;
    } else {
      const parsed = pendingRoomActionSchema.safeParse({
        ...action,
        requestId: this.options.createRequestId(),
      });
      if (!parsed.success) {
        throw new Error(
          "Room action does not match the mobile request contract.",
        );
      }
      pendingAction = parsed.data;
      await this.options.secureStorage.setItem(
        pendingActionKey(scope),
        JSON.stringify(pendingAction),
      );
    }

    return this.executePendingAction(pendingAction);
  }

  private async executePendingAction(
    action: PendingRoomAction,
    signal?: AbortSignal,
  ): Promise<RoomSnapshot> {
    const scope = actionScope(action);
    const { path, body } = requestForAction(action);
    const response = await this.request(
      path,
      { ...body, requestId: action.requestId },
      signal,
      action.requestId,
    );

    if (!response.ok) {
      const error = await readApiError(response);
      if (
        response.status < 500 &&
        response.status !== 429 &&
        response.status !== 401
      ) {
        await this.options.secureStorage.removeItem(pendingActionKey(scope));
      }
      throw error;
    }

    const snapshot = parseSnapshot(await readJson(response));
    if (
      action.operation === "create" ||
      action.operation === "join" ||
      action.operation === "rematch"
    ) {
      await this.options.onRoomOpened?.(snapshot.roomId);
    }
    await this.options.secureStorage.removeItem(pendingActionKey(scope));
    return snapshot;
  }

  private async request(
    path: string,
    body?: Readonly<Record<string, string | number>>,
    externalSignal?: AbortSignal,
    requestId?: string,
  ): Promise<Response> {
    let accessToken = await this.options.auth.getAccessToken();
    let response = await this.fetchWithTimeout(
      path,
      accessToken,
      body,
      externalSignal,
      requestId,
    );
    if (response.status === 401) {
      accessToken = await this.options.auth.refreshAccessToken();
      response = await this.fetchWithTimeout(
        path,
        accessToken,
        body,
        externalSignal,
        requestId,
      );
    }
    return response;
  }

  private async fetchWithTimeout(
    path: string,
    accessToken: string,
    body?: Readonly<Record<string, string | number>>,
    externalSignal?: AbortSignal,
    requestId?: string,
  ): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const forwardAbort = () => controller.abort();
    if (externalSignal?.aborted) {
      controller.abort();
    } else {
      externalSignal?.addEventListener("abort", forwardAbort, { once: true });
    }

    try {
      return await this.fetcher(`${this.baseUrl}${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          accept: "application/json",
          authorization: `Bearer ${accessToken}`,
          ...(body ? { "content-type": "application/json" } : {}),
          ...(requestId ? { "x-request-id": requestId } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });
    } catch (error) {
      if (externalSignal?.aborted) {
        throw error;
      }
      if (controller.signal.aborted) {
        throw new FriendNetworkError(
          "The request timed out. Retry it to safely check its result.",
        );
      }
      throw new FriendNetworkError();
    } finally {
      clearTimeout(timeout);
      externalSignal?.removeEventListener("abort", forwardAbort);
    }
  }
}

export function chooseLatestSnapshot(
  current: RoomSnapshot | null,
  incoming: RoomSnapshot,
): RoomSnapshot {
  return current && incoming.version < current.version ? current : incoming;
}

function requestForAction(action: PendingRoomAction): Readonly<{
  path: string;
  body: Readonly<Record<string, string | number>>;
}> {
  switch (action.operation) {
    case "create":
      return {
        path: "/v1/rooms",
        body: { rulesId: action.rulesId, displayName: action.displayName },
      };
    case "join":
      return {
        path: "/v1/rooms/join",
        body: { roomCode: action.roomCode, displayName: action.displayName },
      };
    case "secret":
      return {
        path: `/v1/rooms/${action.roomId}/secret`,
        body: { code: action.code },
      };
    case "guess":
      return {
        path: `/v1/rooms/${action.roomId}/guesses`,
        body: { code: action.code, round: action.round },
      };
    case "leave":
      return {
        path: `/v1/rooms/${action.roomId}/leave`,
        body: {},
      };
    case "rematch":
      return {
        path: `/v1/rooms/${action.roomId}/rematch`,
        body: {},
      };
  }
}

function actionScope(action: NewRoomAction | PendingRoomAction): string {
  if (action.operation === "create" || action.operation === "join") {
    return "lobby";
  }
  return action.roomId;
}

function actionFingerprint(action: NewRoomAction | PendingRoomAction): string {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(action)
        .filter(([key]) => key !== "requestId")
        .sort(([left], [right]) => left.localeCompare(right)),
    ),
  );
}

function pendingActionKey(scope: string): string {
  if (scope !== "lobby" && !roomIdSchema.safeParse(scope).success) {
    throw new Error("Pending room action scope is invalid.");
  }
  return `${PENDING_ACTION_KEY_PREFIX}${scope}`;
}

function parseSnapshot(value: unknown): RoomSnapshot {
  const parsed = roomSnapshotSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      "The server returned a room snapshot with an invalid shape.",
    );
  }
  return parsed.data;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }
}

async function readApiError(response: Response): Promise<FriendApiError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return new FriendApiError(
      response.status,
      "INVALID_RESPONSE",
      "The request could not be completed.",
    );
  }
  const parsed = apiErrorResponseSchema.safeParse(payload);
  return parsed.success
    ? new FriendApiError(
        response.status,
        parsed.data.error.code,
        parsed.data.error.message,
      )
    : new FriendApiError(
        response.status,
        "INVALID_RESPONSE",
        "The request could not be completed.",
      );
}
