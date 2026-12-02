import { z } from "zod";

const requestIdSchema = z.string().uuid();
const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .refine((value) =>
    [...value].every((character) => {
      const codePoint = character.codePointAt(0);
      return codePoint !== undefined && codePoint >= 32 && codePoint !== 127;
    }),
  );
const roomCodeSchema = z
  .string()
  .length(6)
  .transform((value) => value.toUpperCase())
  .pipe(z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/));

export const createRoomRequestSchema = z
  .object({
    rulesId: z.enum(["digits-3", "digits-4", "digits-5"]),
    displayName: displayNameSchema,
    requestId: requestIdSchema,
  })
  .strict();

export const joinRoomRequestSchema = z
  .object({
    roomCode: roomCodeSchema,
    displayName: displayNameSchema,
    requestId: requestIdSchema,
  })
  .strict();

export const lockSecretRequestSchema = z
  .object({
    code: z.string().min(1).max(5),
    requestId: requestIdSchema,
  })
  .strict();

export const submitGuessRequestSchema = z
  .object({
    code: z.string().min(1).max(5),
    round: z.number().int().positive(),
    requestId: requestIdSchema,
  })
  .strict();

export const actionRequestSchema = z
  .object({ requestId: requestIdSchema })
  .strict();

const clueSchema = z
  .object({
    dead: z.number().int().nonnegative(),
    injured: z.number().int().nonnegative(),
  })
  .strict();

const slotSchema = z.union([z.literal(1), z.literal(2)]);

const resultSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("win"), winnerSlot: slotSchema }).strict(),
  z.object({ outcome: z.literal("draw"), winnerSlot: z.null() }).strict(),
  z
    .object({ outcome: z.literal("resignation"), winnerSlot: slotSchema })
    .strict(),
  z.object({ outcome: z.literal("cancelled"), winnerSlot: z.null() }).strict(),
  z.object({ outcome: z.literal("expired"), winnerSlot: z.null() }).strict(),
]);

export const roomSnapshotSchema = z
  .object({
    roomId: z.string().uuid(),
    roomCode: roomCodeSchema,
    status: z.enum([
      "waiting",
      "setup",
      "playing",
      "completed",
      "resigned",
      "cancelled",
      "expired",
    ]),
    rulesId: z.enum(["digits-3", "digits-4", "digits-5"]),
    rulesVersion: z.number().int().positive(),
    version: z.number().int().positive(),
    round: z.number().int().positive(),
    maxRounds: z.number().int().positive(),
    self: z
      .object({
        slot: slotSchema,
        ready: z.boolean(),
        submittedThisRound: z.boolean(),
      })
      .strict(),
    opponent: z
      .object({
        ready: z.boolean(),
        submittedThisRound: z.boolean(),
      })
      .strict(),
    resolvedRounds: z.array(
      z
        .object({
          round: z.number().int().positive(),
          playerOneGuess: z.string().min(1).max(5),
          playerOneClue: clueSchema,
          playerTwoGuess: z.string().min(1).max(5),
          playerTwoClue: clueSchema,
        })
        .strict(),
    ),
    result: resultSchema.nullable(),
    ownSecret: z.string().min(1).max(5).nullable(),
    revealedSecrets: z
      .object({
        playerOne: z.string().min(1).max(5),
        playerTwo: z.string().min(1).max(5),
      })
      .strict()
      .nullable(),
  })
  .strict();

export const apiErrorCodeSchema = z.enum([
  "INVALID_REQUEST",
  "INVALID_CODE",
  "LEVEL_UNAVAILABLE",
  "UNAUTHORIZED",
  "ROOM_NOT_FOUND",
  "ROOM_FULL",
  "ROOM_EXPIRED",
  "SECRET_LOCKED",
  "ALREADY_GUESSED",
  "ROUND_MISMATCH",
  "MATCH_ENDED",
  "CONFLICT",
  "RATE_LIMITED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
]);

export const apiErrorResponseSchema = z
  .object({
    error: z
      .object({
        code: apiErrorCodeSchema,
        message: z.string(),
      })
      .strict(),
    requestId: z.string().uuid(),
  })
  .strict();

export type CreateRoomRequest = z.infer<typeof createRoomRequestSchema>;
export type JoinRoomRequest = z.infer<typeof joinRoomRequestSchema>;
export type LockSecretRequest = z.infer<typeof lockSecretRequestSchema>;
export type SubmitGuessRequest = z.infer<typeof submitGuessRequestSchema>;
export type RoomSnapshot = z.infer<typeof roomSnapshotSchema>;
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
