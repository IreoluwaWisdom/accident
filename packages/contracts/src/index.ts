export const API_VERSION = "v1" as const;

export type HealthResponse = Readonly<{
  status: "ok";
  apiVersion: typeof API_VERSION;
}>;

export {
  actionRequestSchema,
  apiErrorCodeSchema,
  apiErrorResponseSchema,
  createRoomRequestSchema,
  joinRoomRequestSchema,
  lockSecretRequestSchema,
  roomSnapshotSchema,
  submitGuessRequestSchema,
} from "./rooms.js";
export type {
  ApiErrorCode,
  CreateRoomRequest,
  JoinRoomRequest,
  LockSecretRequest,
  RoomSnapshot,
  SubmitGuessRequest,
} from "./rooms.js";
