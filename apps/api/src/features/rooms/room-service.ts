import { createHmac, randomInt, randomUUID } from "node:crypto";

import {
  evaluateFriendRound,
  getLevelDefinition,
  isValidCode,
  scoreGuess,
} from "@accident/game-core";
import type { Clue, LevelDefinition } from "@accident/game-core";
import { roomSnapshotSchema } from "@accident/contracts";
import type {
  CreateRoomRequest,
  JoinRoomRequest,
  LockSecretRequest,
  RoomSnapshot,
  SubmitGuessRequest,
} from "@accident/contracts";

import { apiError } from "../../http/api-error.js";
import type { ApiError } from "../../http/api-error.js";
import type {
  IdempotentOperation,
  MemberRecord,
  RoomRecord,
  RoomRepository,
  RoomStatus,
  RoomTransaction,
  RoomUpdate,
  SecretRecord,
} from "./room-repository.js";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_ATTEMPTS = 8;
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export type RoomOperationResult = Readonly<{
  snapshot: RoomSnapshot;
  replayed: boolean;
}>;

export type RoomServiceOptions = Readonly<{
  idempotencyHmacSecret: string;
  now?: () => Date;
  createRoomId?: () => string;
  createRoomCode?: () => string;
}>;

type IdempotencyInput = Readonly<{
  userId: string;
  operation: IdempotentOperation;
  requestId: string;
  fingerprint: string;
}>;

type TransactionResult<T> =
  | Readonly<{ kind: "value"; value: T }>
  | Readonly<{ kind: "deferred-error"; error: ApiError }>;

class DeferredApiError extends Error {
  constructor(readonly apiError: ApiError) {
    super(apiError.message);
    this.name = "DeferredApiError";
  }
}

export class RoomService {
  private readonly now: () => Date;
  private readonly createRoomId: () => string;
  private readonly createRoomCode: () => string;
  private readonly idempotencyHmacSecret: string;

  constructor(
    private readonly repository: RoomRepository,
    options: RoomServiceOptions,
  ) {
    if (options.idempotencyHmacSecret.length < 32) {
      throw new Error(
        "Idempotency HMAC secret must contain at least 32 characters",
      );
    }
    this.idempotencyHmacSecret = options.idempotencyHmacSecret;
    this.now = options.now ?? (() => new Date());
    this.createRoomId = options.createRoomId ?? randomUUID;
    this.createRoomCode = options.createRoomCode ?? generateRoomCode;
  }

  createRoom(
    userId: string,
    input: CreateRoomRequest,
  ): Promise<RoomOperationResult> {
    return this.runTransaction(async (transaction) => {
      const request: IdempotencyInput = {
        userId,
        operation: "create",
        requestId: input.requestId,
        fingerprint: this.fingerprint({
          rulesId: input.rulesId,
          displayName: input.displayName,
        }),
      };
      const replay = await this.findReplay(transaction, request);
      if (replay) {
        return { snapshot: replay, replayed: true };
      }

      const rules = getStandardRules(input.rulesId);
      const now = this.validNow();
      const room = await this.createRoomWithUniqueCode(transaction, {
        id: this.createRoomId(),
        rulesId: rules.id,
        rulesVersion: rules.version,
        rematchOf: null,
        expiresAt: addTtl(now),
      });
      await transaction.addMember(room.id, userId, 1, input.displayName);
      await transaction.saveIdempotency(
        userId,
        "create",
        input.requestId,
        request.fingerprint,
        room.id,
      );
      return {
        snapshot: await this.buildSnapshot(transaction, room, userId),
        replayed: false,
      };
    });
  }

  joinRoom(
    userId: string,
    input: JoinRoomRequest,
  ): Promise<RoomOperationResult> {
    return this.runTransaction(async (transaction) => {
      const request: IdempotencyInput = {
        userId,
        operation: "join",
        requestId: input.requestId,
        fingerprint: this.fingerprint({
          roomCode: input.roomCode,
          displayName: input.displayName,
        }),
      };
      const replay = await this.findReplay(transaction, request);
      if (replay) {
        return { snapshot: replay, replayed: true };
      }

      let room = await transaction.getRoomByCode(input.roomCode);
      if (!room) {
        throw roomNotFound();
      }
      room = await this.expireIfNeeded(transaction, room);
      if (room.status === "expired") {
        defer(roomExpired());
      }

      const existingMember = await transaction.getMember(room.id, userId);
      if (existingMember) {
        await transaction.saveIdempotency(
          userId,
          "join",
          input.requestId,
          request.fingerprint,
          room.id,
        );
        return {
          snapshot: await this.buildSnapshot(transaction, room, userId),
          replayed: false,
        };
      }
      if (room.status !== "waiting" && room.status !== "setup") {
        throw matchEnded();
      }

      const members = await transaction.getMembers(room.id);
      if (members.length >= 2) {
        throw apiError("ROOM_FULL", 409, "This room already has two players.");
      }
      if (members.length !== 1 || members[0]?.slot !== 1) {
        throw new Error("Waiting room has an invalid membership state");
      }

      await transaction.addMember(room.id, userId, 2, input.displayName);
      const now = this.validNow();
      room = await transaction.updateRoom(
        room.id,
        this.activeUpdate(room, {
          status: "setup",
          round: room.round,
          now,
        }),
      );
      await transaction.saveIdempotency(
        userId,
        "join",
        input.requestId,
        request.fingerprint,
        room.id,
      );
      return {
        snapshot: await this.buildSnapshot(transaction, room, userId),
        replayed: false,
      };
    });
  }

  getRoom(userId: string, roomId: string): Promise<RoomSnapshot> {
    return this.runTransaction(async (transaction) => {
      let room = await transaction.getRoomById(roomId);
      if (!room) {
        throw roomNotFound();
      }
      if (!(await transaction.getMember(room.id, userId))) {
        throw roomNotFound();
      }
      room = await this.expireIfNeeded(transaction, room);
      return this.buildSnapshot(transaction, room, userId);
    });
  }

  lockSecret(
    userId: string,
    roomId: string,
    input: LockSecretRequest,
  ): Promise<RoomOperationResult> {
    return this.runTransaction(async (transaction) => {
      const request: IdempotencyInput = {
        userId,
        operation: "secret",
        requestId: input.requestId,
        fingerprint: this.fingerprint({ roomId, code: input.code }),
      };
      const replay = await this.findReplay(transaction, request);
      if (replay) {
        return { snapshot: replay, replayed: true };
      }

      let room = await this.getMemberRoom(transaction, roomId, userId);
      room = await this.expireIfNeeded(transaction, room);
      if (room.status === "expired") {
        defer(roomExpired());
      }
      if (room.status !== "setup") {
        throw room.status === "waiting"
          ? secretNotReady()
          : apiError("SECRET_LOCKED", 409, "Secrets are already locked.");
      }

      const rules = getStoredRules(room);
      if (!isValidCode(input.code, rules)) {
        throw apiError(
          "INVALID_CODE",
          422,
          "Enter a valid code for this room's level.",
        );
      }
      if ((await transaction.getMember(room.id, userId))?.readyAt) {
        throw apiError(
          "SECRET_LOCKED",
          409,
          "Your secret is already locked and cannot be changed.",
        );
      }

      const now = this.validNow();
      await transaction.addSecret(room.id, userId, input.code);
      await transaction.setMemberReady(room.id, userId, now);
      const secrets = await transaction.getSecrets(room.id);
      const members = await transaction.getMembers(room.id);
      const allReady = members.length === 2 && secrets.length === 2;
      room = await transaction.updateRoom(
        room.id,
        this.activeUpdate(room, {
          status: allReady ? "playing" : "setup",
          round: room.round,
          now,
        }),
      );
      await transaction.saveIdempotency(
        userId,
        "secret",
        input.requestId,
        request.fingerprint,
        room.id,
      );
      return {
        snapshot: await this.buildSnapshot(transaction, room, userId),
        replayed: false,
      };
    });
  }

  submitGuess(
    userId: string,
    roomId: string,
    input: SubmitGuessRequest,
  ): Promise<RoomOperationResult> {
    return this.runTransaction(async (transaction) => {
      const request: IdempotencyInput = {
        userId,
        operation: "guess",
        requestId: input.requestId,
        fingerprint: this.fingerprint({
          roomId,
          round: input.round,
          code: input.code,
        }),
      };
      const replay = await this.findReplay(transaction, request);
      if (replay) {
        return { snapshot: replay, replayed: true };
      }

      let room = await this.getMemberRoom(transaction, roomId, userId);
      room = await this.expireIfNeeded(transaction, room);
      if (room.status === "expired") {
        defer(roomExpired());
      }
      if (room.status !== "playing") {
        throw room.status === "setup" || room.status === "waiting"
          ? secretNotReady()
          : matchEnded();
      }
      if (input.round !== room.round) {
        throw apiError(
          "ROUND_MISMATCH",
          409,
          "The submitted round does not match the current round.",
        );
      }

      const member = await transaction.getMember(room.id, userId);
      if (!member) {
        throw roomNotFound();
      }
      const rules = getStoredRules(room);
      if (!isValidCode(input.code, rules)) {
        throw apiError(
          "INVALID_CODE",
          422,
          "Enter a valid code for this room's level.",
        );
      }
      if (await transaction.hasGuessed(room.id, userId, input.code)) {
        throw apiError(
          "ALREADY_GUESSED",
          409,
          "You already used that code in this room.",
        );
      }

      const guesses = await transaction.getGuesses(room.id);
      if (
        guesses.some(
          (guess) => guess.round === room.round && guess.userId === userId,
        )
      ) {
        throw apiError(
          "ALREADY_GUESSED",
          409,
          "You have already submitted for this round.",
        );
      }

      const members = await transaction.getMembers(room.id);
      const opponent = members.find((candidate) => candidate.userId !== userId);
      if (!opponent) {
        throw new Error("Playing room has no opponent");
      }
      const secrets = await transaction.getSecrets(room.id);
      const opponentSecret = secrets.find(
        (secret) => secret.userId === opponent.userId,
      );
      if (!opponentSecret) {
        throw new Error("Playing room is missing an opponent secret");
      }

      const clue = scoreGuess(opponentSecret.code, input.code, rules);
      await transaction.addGuess(
        room.id,
        room.round,
        userId,
        input.code,
        clue.dead,
        clue.injured,
      );
      const allGuesses = [
        ...guesses,
        {
          round: room.round,
          userId,
          slot: member.slot,
          code: input.code,
          dead: clue.dead,
          injured: clue.injured,
          submittedAt: this.validNow(),
        },
      ];
      const roundGuesses = allGuesses.filter(
        (guess) => guess.round === room.round,
      );
      const now = this.validNow();
      let update: RoomUpdate;
      if (roundGuesses.length === 2) {
        const playerOne = roundGuesses.find((guess) => guess.slot === 1);
        const playerTwo = roundGuesses.find((guess) => guess.slot === 2);
        if (!playerOne || !playerTwo) {
          throw new Error("Resolved round is missing a player guess");
        }
        const outcome = evaluateFriendRound(
          {
            round: room.round,
            playerOneClue: toClue(playerOne),
            playerTwoClue: toClue(playerTwo),
          },
          rules,
        );
        if (outcome.status === "completed") {
          const winner = outcome.winner
            ? members.find(
                (candidate) => candidate.slot === slotForWinner(outcome.winner),
              )
            : undefined;
          update = this.terminalUpdate(room, {
            status: "completed",
            outcome: outcome.outcome,
            winnerUserId: winner?.userId ?? null,
            now,
          });
        } else {
          update = this.activeUpdate(room, {
            status: "playing",
            round: room.round + 1,
            now,
          });
        }
      } else {
        update = this.activeUpdate(room, {
          status: "playing",
          round: room.round,
          now,
        });
      }

      room = await transaction.updateRoom(room.id, update);
      await transaction.saveIdempotency(
        userId,
        "guess",
        input.requestId,
        request.fingerprint,
        room.id,
      );
      return {
        snapshot: await this.buildSnapshot(transaction, room, userId),
        replayed: false,
      };
    });
  }

  leaveRoom(
    userId: string,
    roomId: string,
    requestId: string,
  ): Promise<RoomOperationResult> {
    return this.runTransaction(async (transaction) => {
      const request: IdempotencyInput = {
        userId,
        operation: "leave",
        requestId,
        fingerprint: this.fingerprint({ roomId }),
      };
      const replay = await this.findReplay(transaction, request);
      if (replay) {
        return { snapshot: replay, replayed: true };
      }

      let room = await this.getMemberRoom(transaction, roomId, userId);
      room = await this.expireIfNeeded(transaction, room);
      if (room.status === "expired") {
        const snapshot = await this.buildSnapshot(transaction, room, userId);
        await transaction.saveIdempotency(
          userId,
          "leave",
          requestId,
          request.fingerprint,
          room.id,
        );
        return { snapshot, replayed: false };
      }

      if (room.status === "waiting" || room.status === "setup") {
        await transaction.deleteSecrets(room.id);
        room = await transaction.updateRoom(
          room.id,
          this.terminalUpdate(room, {
            status: "cancelled",
            outcome: "cancelled",
            winnerUserId: null,
            now: this.validNow(),
          }),
        );
      } else if (room.status === "playing") {
        const members = await transaction.getMembers(room.id);
        const opponent = members.find((member) => member.userId !== userId);
        if (!opponent) {
          throw new Error("Playing room has no opponent");
        }
        await transaction.deleteSecrets(room.id);
        room = await transaction.updateRoom(
          room.id,
          this.terminalUpdate(room, {
            status: "resigned",
            outcome: "resignation",
            winnerUserId: opponent.userId,
            now: this.validNow(),
          }),
        );
      }

      await transaction.saveIdempotency(
        userId,
        "leave",
        requestId,
        request.fingerprint,
        room.id,
      );
      return {
        snapshot: await this.buildSnapshot(transaction, room, userId),
        replayed: false,
      };
    });
  }

  rematch(
    userId: string,
    roomId: string,
    requestId: string,
  ): Promise<RoomOperationResult> {
    return this.runTransaction(async (transaction) => {
      const request: IdempotencyInput = {
        userId,
        operation: "rematch",
        requestId,
        fingerprint: this.fingerprint({ roomId }),
      };
      const replay = await this.findReplay(transaction, request);
      if (replay) {
        return { snapshot: replay, replayed: true };
      }

      const previousRoom = await this.getMemberRoom(
        transaction,
        roomId,
        userId,
      );
      if (
        previousRoom.status !== "completed" &&
        previousRoom.status !== "resigned"
      ) {
        throw matchEnded();
      }
      const previousMember = await transaction.getMember(roomId, userId);
      if (!previousMember) {
        throw roomNotFound();
      }
      const rules = getStoredRules(previousRoom);
      const now = this.validNow();
      const room = await this.createRoomWithUniqueCode(transaction, {
        id: this.createRoomId(),
        rulesId: rules.id,
        rulesVersion: rules.version,
        rematchOf: previousRoom.id,
        expiresAt: addTtl(now),
      });
      await transaction.addMember(
        room.id,
        userId,
        1,
        previousMember.displayName,
      );
      await transaction.saveIdempotency(
        userId,
        "rematch",
        requestId,
        request.fingerprint,
        room.id,
      );
      return {
        snapshot: await this.buildSnapshot(transaction, room, userId),
        replayed: false,
      };
    });
  }

  async warmUp(): Promise<void> {
    await this.repository.warmUp?.();
  }

  async close(): Promise<void> {
    await this.repository.close();
  }

  private async runTransaction<T>(
    operation: (transaction: RoomTransaction) => Promise<T>,
  ): Promise<T> {
    const result = await this.repository.transaction<TransactionResult<T>>(
      async (transaction) => {
        try {
          return {
            kind: "value",
            value: await operation(transaction),
          };
        } catch (error) {
          if (error instanceof DeferredApiError) {
            return { kind: "deferred-error", error: error.apiError };
          }
          throw error;
        }
      },
    );
    if (result.kind === "deferred-error") {
      throw result.error;
    }
    return result.value;
  }

  private async findReplay(
    transaction: RoomTransaction,
    request: IdempotencyInput,
  ): Promise<RoomSnapshot | null> {
    await transaction.lockIdempotency(
      request.userId,
      request.operation,
      request.requestId,
    );
    const previous = await transaction.getIdempotency(
      request.userId,
      request.operation,
      request.requestId,
    );
    if (!previous) {
      return null;
    }
    if (previous.fingerprint !== request.fingerprint) {
      throw apiError(
        "CONFLICT",
        409,
        "This request ID was already used with a different payload.",
      );
    }
    let room = await transaction.getRoomById(previous.roomId);
    if (!room || !(await transaction.getMember(room.id, request.userId))) {
      throw roomNotFound();
    }
    room = await this.expireIfNeeded(transaction, room);
    return this.buildSnapshot(transaction, room, request.userId);
  }

  private async createRoomWithUniqueCode(
    transaction: RoomTransaction,
    room: Omit<Parameters<RoomTransaction["createRoom"]>[0], "code">,
  ): Promise<RoomRecord> {
    for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt += 1) {
      const created = await transaction.createRoom({
        ...room,
        code: this.createRoomCode(),
      });
      if (created) {
        return created;
      }
    }
    throw apiError(
      "SERVICE_UNAVAILABLE",
      503,
      "A unique room code could not be allocated. Please retry.",
    );
  }

  private async getMemberRoom(
    transaction: RoomTransaction,
    roomId: string,
    userId: string,
  ): Promise<RoomRecord> {
    const room = await transaction.getRoomById(roomId);
    if (!room || !(await transaction.getMember(room.id, userId))) {
      throw roomNotFound();
    }
    return room;
  }

  private async expireIfNeeded(
    transaction: RoomTransaction,
    room: RoomRecord,
  ): Promise<RoomRecord> {
    if (
      (room.status !== "waiting" &&
        room.status !== "setup" &&
        room.status !== "playing") ||
      room.expiresAt.getTime() > this.validNow().getTime()
    ) {
      return room;
    }
    await transaction.deleteSecrets(room.id);
    return transaction.updateRoom(
      room.id,
      this.terminalUpdate(room, {
        status: "expired",
        outcome: "expired",
        winnerUserId: null,
        now: this.validNow(),
      }),
    );
  }

  private async buildSnapshot(
    transaction: RoomTransaction,
    room: RoomRecord,
    userId: string,
  ): Promise<RoomSnapshot> {
    const rules = getStoredRules(room);
    const members = await transaction.getMembers(room.id);
    const self = members.find((member) => member.userId === userId);
    if (!self) {
      throw roomNotFound();
    }
    const opponent = members.find((member) => member.userId !== userId);
    const [secrets, guesses] = await Promise.all([
      transaction.getSecrets(room.id),
      transaction.getGuesses(room.id),
    ]);
    const selfSecret = secrets.find((secret) => secret.userId === userId);
    const currentRoundGuesses = guesses.filter(
      (guess) => guess.round === room.round,
    );
    const result = getPublicResult(room, members);
    const revealedSecrets =
      room.status === "completed" ? secretsForSlots(secrets, members) : null;
    const snapshot = {
      roomId: room.id,
      roomCode: room.code,
      status: room.status,
      rulesId: rules.id,
      rulesVersion: room.rulesVersion,
      version: room.version,
      round: room.round,
      maxRounds: rules.friendMaxRounds,
      self: {
        slot: self.slot,
        ready: self.readyAt !== null,
        submittedThisRound: currentRoundGuesses.some(
          (guess) => guess.userId === userId,
        ),
      },
      opponent: {
        ready: opponent?.readyAt !== null && opponent !== undefined,
        submittedThisRound: opponent
          ? currentRoundGuesses.some(
              (guess) => guess.userId === opponent.userId,
            )
          : false,
      },
      resolvedRounds: toResolvedRounds(guesses),
      result,
      ownSecret: selfSecret?.code ?? null,
      revealedSecrets,
    };
    return roomSnapshotSchema.parse(snapshot);
  }

  private activeUpdate(
    room: RoomRecord,
    input: Readonly<{ status: RoomStatus; round: number; now: Date }>,
  ): RoomUpdate {
    return {
      status: input.status,
      round: input.round,
      version: room.version + 1,
      winnerUserId: null,
      outcome: null,
      lastActionAt: input.now,
      expiresAt: addTtl(input.now),
      finishedAt: null,
    };
  }

  private terminalUpdate(
    room: RoomRecord,
    input: Readonly<{
      status: Extract<
        RoomStatus,
        "completed" | "resigned" | "cancelled" | "expired"
      >;
      outcome: NonNullable<RoomRecord["outcome"]>;
      winnerUserId: string | null;
      now: Date;
    }>,
  ): RoomUpdate {
    return {
      status: input.status,
      round: room.round,
      version: room.version + 1,
      winnerUserId: input.winnerUserId,
      outcome: input.outcome,
      lastActionAt: input.now,
      expiresAt: room.expiresAt,
      finishedAt: input.now,
    };
  }

  private validNow(): Date {
    const now = this.now();
    if (!Number.isFinite(now.getTime())) {
      throw new Error("Room service clock returned an invalid date");
    }
    return now;
  }

  private fingerprint(value: unknown): string {
    return createHmac("sha256", this.idempotencyHmacSecret)
      .update(JSON.stringify(value))
      .digest("hex");
  }
}

type FriendRules = LevelDefinition &
  Readonly<{ id: CreateRoomRequest["rulesId"] }>;

function getStandardRules(rulesId: string): FriendRules {
  const rules = getLevelDefinition(rulesId);
  if (
    !rules ||
    rules.progression !== "standard" ||
    !isFriendRulesId(rules.id)
  ) {
    throw apiError(
      "LEVEL_UNAVAILABLE",
      400,
      "This level is not available for friend rooms.",
    );
  }
  return { ...rules, id: rules.id };
}

function getStoredRules(room: RoomRecord): FriendRules {
  const rules = getStandardRules(room.rulesId);
  if (rules.version !== room.rulesVersion) {
    throw new Error("Room rules version is no longer supported");
  }

  return rules;
}

function isFriendRulesId(
  rulesId: string,
): rulesId is CreateRoomRequest["rulesId"] {
  return (
    rulesId === "digits-3" || rulesId === "digits-4" || rulesId === "digits-5"
  );
}

function generateRoomCode(): string {
  return Array.from(
    { length: ROOM_CODE_LENGTH },
    () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
  ).join("");
}

function addTtl(now: Date): Date {
  return new Date(now.getTime() + ROOM_TTL_MS);
}

function roomNotFound(): ApiError {
  return apiError("ROOM_NOT_FOUND", 404, "Room was not found.");
}

function roomExpired(): ApiError {
  return apiError("ROOM_EXPIRED", 410, "This room has expired.");
}

function matchEnded(): ApiError {
  return apiError(
    "MATCH_ENDED",
    409,
    "This match is not accepting that action.",
  );
}

function secretNotReady(): ApiError {
  return apiError(
    "SECRET_LOCKED",
    409,
    "Both players must lock their secrets before guessing.",
  );
}

function defer(error: ApiError): never {
  throw new DeferredApiError(error);
}

function toClue(guess: Readonly<{ dead: number; injured: number }>): Clue {
  return { dead: guess.dead, injured: guess.injured };
}

function slotForWinner(winner: "player-one" | "player-two"): 1 | 2 {
  return winner === "player-one" ? 1 : 2;
}

function toResolvedRounds(
  guesses: readonly Readonly<{
    round: number;
    slot: 1 | 2;
    code: string;
    dead: number;
    injured: number;
  }>[],
): RoomSnapshot["resolvedRounds"] {
  const byRound = new Map<
    number,
    {
      playerOne?: (typeof guesses)[number];
      playerTwo?: (typeof guesses)[number];
    }
  >();
  for (const guess of guesses) {
    const round = byRound.get(guess.round) ?? {};
    if (guess.slot === 1) {
      round.playerOne = guess;
    } else {
      round.playerTwo = guess;
    }
    byRound.set(guess.round, round);
  }

  const resolved: RoomSnapshot["resolvedRounds"][number][] = [];
  for (const [round, guessesForRound] of byRound) {
    const playerOne = guessesForRound.playerOne;
    const playerTwo = guessesForRound.playerTwo;
    if (!playerOne || !playerTwo) {
      continue;
    }
    resolved.push({
      round,
      playerOneGuess: playerOne.code,
      playerOneClue: toClue(playerOne),
      playerTwoGuess: playerTwo.code,
      playerTwoClue: toClue(playerTwo),
    });
  }
  return resolved.sort((left, right) => left.round - right.round);
}

function secretsForSlots(
  secrets: readonly SecretRecord[],
  members: readonly MemberRecord[],
): RoomSnapshot["revealedSecrets"] {
  const playerOne = members.find((member) => member.slot === 1);
  const playerTwo = members.find((member) => member.slot === 2);
  const playerOneSecret = secrets.find(
    (secret) => secret.userId === playerOne?.userId,
  );
  const playerTwoSecret = secrets.find(
    (secret) => secret.userId === playerTwo?.userId,
  );
  if (!playerOneSecret || !playerTwoSecret) {
    throw new Error("Completed room is missing a locked secret");
  }
  return {
    playerOne: playerOneSecret.code,
    playerTwo: playerTwoSecret.code,
  };
}

function getPublicResult(
  room: RoomRecord,
  members: readonly MemberRecord[],
): RoomSnapshot["result"] {
  switch (room.status) {
    case "completed":
      if (room.outcome === "draw") {
        return { outcome: "draw", winnerSlot: null };
      }
      if (room.outcome !== "win" || !room.winnerUserId) {
        throw new Error("Completed room has an invalid winner");
      }
      return {
        outcome: "win",
        winnerSlot: getWinnerSlot(room.winnerUserId, members),
      };
    case "resigned":
      if (room.outcome !== "resignation" || !room.winnerUserId) {
        throw new Error("Resigned room has an invalid winner");
      }
      return {
        outcome: "resignation",
        winnerSlot: getWinnerSlot(room.winnerUserId, members),
      };
    case "cancelled":
      return { outcome: "cancelled", winnerSlot: null };
    case "expired":
      return { outcome: "expired", winnerSlot: null };
    default:
      return null;
  }
}

function getWinnerSlot(
  winnerUserId: string,
  members: readonly MemberRecord[],
): 1 | 2 {
  const winner = members.find((member) => member.userId === winnerUserId);
  if (!winner) {
    throw new Error("Room winner is not a member");
  }
  return winner.slot;
}
