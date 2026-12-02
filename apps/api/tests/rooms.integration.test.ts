import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { once } from "node:events";
import { test } from "node:test";

import { Pool } from "pg";

import { enumerateCodes, getLevelDefinition } from "@accident/game-core";
import {
  apiErrorResponseSchema,
  roomSnapshotSchema,
} from "@accident/contracts";
import type { RoomSnapshot } from "@accident/contracts";

import type { AuthVerifier } from "../src/auth/supabase-auth.js";
import { createApp } from "../src/app.js";
import { PostgresRoomRepository } from "../src/features/rooms/room-repository.js";
import { RoomService } from "../src/features/rooms/room-service.js";

const TEST_USERS = {
  one: "00000000-0000-4000-8000-000000000001",
  two: "00000000-0000-4000-8000-000000000002",
  three: "00000000-0000-4000-8000-000000000003",
  four: "00000000-0000-4000-8000-000000000004",
} as const;

const TEST_TOKENS = new Map<string, string>([
  ["test-user-one", TEST_USERS.one],
  ["test-user-two", TEST_USERS.two],
  ["test-user-three", TEST_USERS.three],
  ["test-user-four", TEST_USERS.four],
]);

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

test(
  "authoritative friend-room lifecycle, privacy, idempotency and concurrency",
  {
    skip: testDatabaseUrl
      ? false
      : "Set TEST_DATABASE_URL to a disposable migrated PostgreSQL database.",
  },
  async () => {
    if (!testDatabaseUrl) {
      return;
    }

    const pool = new Pool({ connectionString: testDatabaseUrl, max: 8 });
    const repository = new PostgresRoomRepository(pool);
    const service = new RoomService(repository, {
      idempotencyHmacSecret: "integration-test-idempotency-hmac-secret",
    });
    const authVerifier: AuthVerifier = {
      async verify(accessToken) {
        const id = TEST_TOKENS.get(accessToken);
        return id ? { id } : null;
      },
    };
    const server = createApp({ roomService: service, authVerifier }).listen(0);

    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const apiUrl = `http://127.0.0.1:${address.port}`;

    try {
      const migrationCheck = await pool.query<{ roomsTable: string | null }>(
        "SELECT to_regclass('game_private.rooms')::text AS \"roomsTable\"",
      );
      assert.equal(migrationCheck.rows[0]?.roomsTable, "game_private.rooms");
      await pool.query("DELETE FROM game_private.rooms");

      const createRequest = {
        rulesId: "digits-3",
        displayName: "Player One",
        requestId: randomUUID(),
      };
      const createdResponse = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-one",
        createRequest,
      );
      assert.equal(createdResponse.status, 201);
      const created = readSnapshot(createdResponse.body);
      assert.equal(created.status, "waiting");
      assert.equal(created.self.slot, 1);
      assert.equal(created.opponent.ready, false);

      const joinRaceRoomResponse = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-one",
        {
          rulesId: "digits-3",
          displayName: "Player One",
          requestId: randomUUID(),
        },
      );
      const joinRaceRoom = readSnapshot(joinRaceRoomResponse.body);
      const concurrentJoins = await Promise.all([
        callApi(apiUrl, "POST", "/v1/rooms/join", "test-user-two", {
          roomCode: joinRaceRoom.roomCode,
          displayName: "Player Two",
          requestId: randomUUID(),
        }),
        callApi(apiUrl, "POST", "/v1/rooms/join", "test-user-three", {
          roomCode: joinRaceRoom.roomCode,
          displayName: "Player Three",
          requestId: randomUUID(),
        }),
      ]);
      assert.deepEqual(
        concurrentJoins.map((result) => result.status).sort(),
        [200, 409],
      );
      const winningJoinIndex = concurrentJoins.findIndex(
        (result) => result.status === 200,
      );
      const winningJoin = concurrentJoins[winningJoinIndex];
      assert.ok(winningJoin);
      assert.equal(readSnapshot(winningJoin.body).status, "setup");
      const cancelledJoinRace = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${joinRaceRoom.roomId}/leave`,
        winningJoinIndex === 0 ? "test-user-two" : "test-user-three",
        { requestId: randomUUID() },
      );
      assert.equal(readSnapshot(cancelledJoinRace.body).status, "cancelled");

      const replayedCreate = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-one",
        createRequest,
      );
      assert.equal(replayedCreate.status, 200);
      assert.equal(readSnapshot(replayedCreate.body).roomId, created.roomId);

      const alteredCreate = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-one",
        { ...createRequest, rulesId: "digits-4" },
      );
      assert.equal(readError(alteredCreate.body).error.code, "CONFLICT");

      const unauthorized = await callApi(
        apiUrl,
        "GET",
        `/v1/rooms/${created.roomId}`,
      );
      assert.equal(unauthorized.status, 401);
      assert.equal(readError(unauthorized.body).error.code, "UNAUTHORIZED");

      const joinRequest = {
        roomCode: created.roomCode,
        displayName: "Player Two",
        requestId: randomUUID(),
      };
      const joinedResponse = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms/join",
        "test-user-two",
        joinRequest,
      );
      assert.equal(joinedResponse.status, 200);
      assert.equal(readSnapshot(joinedResponse.body).status, "setup");
      assert.equal(readSnapshot(joinedResponse.body).self.slot, 2);

      const thirdPlayer = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms/join",
        "test-user-three",
        {
          roomCode: created.roomCode,
          displayName: "Player Three",
          requestId: randomUUID(),
        },
      );
      assert.equal(thirdPlayer.status, 409);
      assert.equal(readError(thirdPlayer.body).error.code, "ROOM_FULL");

      const nonMemberRead = await callApi(
        apiUrl,
        "GET",
        `/v1/rooms/${created.roomId}`,
        "test-user-three",
      );
      assert.equal(nonMemberRead.status, 404);
      assert.equal(readError(nonMemberRead.body).error.code, "ROOM_NOT_FOUND");
      const nonMemberMutation = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/leave`,
        "test-user-three",
        { requestId: randomUUID() },
      );
      assert.equal(nonMemberMutation.status, 404);
      assert.equal(
        readError(nonMemberMutation.body).error.code,
        "ROOM_NOT_FOUND",
      );

      const [oneReady, twoReady] = await Promise.all([
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${created.roomId}/secret`,
          "test-user-one",
          { code: "012", requestId: randomUUID() },
        ),
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${created.roomId}/secret`,
          "test-user-two",
          { code: "345", requestId: randomUUID() },
        ),
      ]);
      assert.equal(oneReady.status, 200);
      assert.equal(twoReady.status, 200);

      const activeOne = readSnapshot(
        (
          await callApi(
            apiUrl,
            "GET",
            `/v1/rooms/${created.roomId}`,
            "test-user-one",
          )
        ).body,
      );
      assert.equal(activeOne.status, "playing");
      assert.equal(activeOne.ownSecret, "012");
      assert.equal(activeOne.revealedSecrets, null);
      assert.equal(activeOne.resolvedRounds.length, 0);
      const activeTwo = readSnapshot(
        (
          await callApi(
            apiUrl,
            "GET",
            `/v1/rooms/${created.roomId}`,
            "test-user-two",
          )
        ).body,
      );
      assert.equal(activeTwo.ownSecret, "345");
      assert.equal(activeTwo.revealedSecrets, null);

      const changedSecret = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/secret`,
        "test-user-one",
        { code: "789", requestId: randomUUID() },
      );
      assert.equal(readError(changedSecret.body).error.code, "SECRET_LOCKED");

      const wrongRound = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/guesses`,
        "test-user-one",
        { code: "678", round: 2, requestId: randomUUID() },
      );
      assert.equal(readError(wrongRound.body).error.code, "ROUND_MISMATCH");

      const guessRequest = {
        code: "678",
        round: 1,
        requestId: randomUUID(),
      };
      const firstGuess = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/guesses`,
        "test-user-one",
        guessRequest,
      );
      assert.equal(firstGuess.status, 200);

      const partialOpponentView = readSnapshot(
        (
          await callApi(
            apiUrl,
            "GET",
            `/v1/rooms/${created.roomId}`,
            "test-user-two",
          )
        ).body,
      );
      assert.equal(partialOpponentView.opponent.submittedThisRound, true);
      assert.equal(partialOpponentView.resolvedRounds.length, 0);
      assert.equal(
        partialOpponentView.resolvedRounds.some(
          (round) => round.playerOneGuess === "678",
        ),
        false,
      );

      const duplicateGuess = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/guesses`,
        "test-user-one",
        { code: "678", round: 1, requestId: randomUUID() },
      );
      assert.equal(
        readError(duplicateGuess.body).error.code,
        "ALREADY_GUESSED",
      );

      const opponentWinRequest = {
        code: "012",
        round: 1,
        requestId: randomUUID(),
      };
      const opponentWin = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/guesses`,
        "test-user-two",
        opponentWinRequest,
      );
      const completed = readSnapshot(opponentWin.body);
      assert.equal(completed.status, "completed");
      assert.deepEqual(completed.result, { outcome: "win", winnerSlot: 2 });
      assert.deepEqual(completed.revealedSecrets, {
        playerOne: "012",
        playerTwo: "345",
      });

      const replayedGuess = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/guesses`,
        "test-user-two",
        opponentWinRequest,
      );
      assert.equal(replayedGuess.status, 200);
      assert.equal(readSnapshot(replayedGuess.body).status, "completed");
      const changedGuess = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/guesses`,
        "test-user-two",
        { ...opponentWinRequest, code: "345" },
      );
      assert.equal(readError(changedGuess.body).error.code, "CONFLICT");

      const rematch = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${created.roomId}/rematch`,
        "test-user-two",
        { requestId: randomUUID() },
      );
      const rematchRoom = readSnapshot(rematch.body);
      assert.equal(rematch.status, 201);
      assert.equal(rematchRoom.status, "waiting");
      assert.equal(rematchRoom.self.slot, 1);
      assert.notEqual(rematchRoom.roomId, created.roomId);

      const rematchJoin = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms/join",
        "test-user-one",
        {
          roomCode: rematchRoom.roomCode,
          displayName: "Player One",
          requestId: randomUUID(),
        },
      );
      assert.equal(readSnapshot(rematchJoin.body).status, "setup");
      await Promise.all([
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${rematchRoom.roomId}/secret`,
          "test-user-two",
          { code: "234", requestId: randomUUID() },
        ),
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${rematchRoom.roomId}/secret`,
          "test-user-one",
          { code: "567", requestId: randomUUID() },
        ),
      ]);
      const resignation = await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${rematchRoom.roomId}/leave`,
        "test-user-one",
        { requestId: randomUUID() },
      );
      assert.deepEqual(readSnapshot(resignation.body).result, {
        outcome: "resignation",
        winnerSlot: 1,
      });
      assert.equal(readSnapshot(resignation.body).revealedSecrets, null);

      const drawRoomResponse = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-three",
        {
          rulesId: "digits-3",
          displayName: "Player Three",
          requestId: randomUUID(),
        },
      );
      const drawRoom = readSnapshot(drawRoomResponse.body);
      await callApi(apiUrl, "POST", "/v1/rooms/join", "test-user-four", {
        roomCode: drawRoom.roomCode,
        displayName: "Player Four",
        requestId: randomUUID(),
      });
      await Promise.all([
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${drawRoom.roomId}/secret`,
          "test-user-three",
          { code: "012", requestId: randomUUID() },
        ),
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${drawRoom.roomId}/secret`,
          "test-user-four",
          { code: "345", requestId: randomUUID() },
        ),
      ]);
      const [drawOne, drawTwo] = await Promise.all([
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${drawRoom.roomId}/guesses`,
          "test-user-three",
          { code: "345", round: 1, requestId: randomUUID() },
        ),
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${drawRoom.roomId}/guesses`,
          "test-user-four",
          { code: "012", round: 1, requestId: randomUUID() },
        ),
      ]);
      const drawResult =
        readSnapshot(drawOne.body).status === "completed"
          ? readSnapshot(drawOne.body)
          : readSnapshot(drawTwo.body);
      assert.equal(drawResult.status, "completed");
      assert.deepEqual(drawResult.result, {
        outcome: "draw",
        winnerSlot: null,
      });
      assert.equal(drawResult.resolvedRounds.length, 1);

      const capDrawRoomResponse = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-three",
        {
          rulesId: "digits-3",
          displayName: "Player Three",
          requestId: randomUUID(),
        },
      );
      const capDrawRoom = readSnapshot(capDrawRoomResponse.body);
      await callApi(apiUrl, "POST", "/v1/rooms/join", "test-user-four", {
        roomCode: capDrawRoom.roomCode,
        displayName: "Player Four",
        requestId: randomUUID(),
      });
      await Promise.all([
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${capDrawRoom.roomId}/secret`,
          "test-user-three",
          { code: "012", requestId: randomUUID() },
        ),
        callApi(
          apiUrl,
          "POST",
          `/v1/rooms/${capDrawRoom.roomId}/secret`,
          "test-user-four",
          { code: "345", requestId: randomUUID() },
        ),
      ]);
      const rules = getLevelDefinition("digits-3");
      assert.ok(rules);
      const capGuesses = enumerateCodes(rules)
        .filter((code) => code !== "012" && code !== "345")
        .slice(0, rules.friendMaxRounds);
      let capDrawResult: RoomSnapshot | undefined;
      for (const [index, code] of capGuesses.entries()) {
        const round = index + 1;
        const roundResults = await Promise.all([
          callApi(
            apiUrl,
            "POST",
            `/v1/rooms/${capDrawRoom.roomId}/guesses`,
            "test-user-three",
            { code, round, requestId: randomUUID() },
          ),
          callApi(
            apiUrl,
            "POST",
            `/v1/rooms/${capDrawRoom.roomId}/guesses`,
            "test-user-four",
            { code, round, requestId: randomUUID() },
          ),
        ]);
        const snapshots = roundResults.map((result) =>
          readSnapshot(result.body),
        );
        capDrawResult = snapshots.find(
          (snapshot) => snapshot.status === "completed",
        );
      }
      assert.ok(capDrawResult);
      assert.deepEqual(capDrawResult.result, {
        outcome: "draw",
        winnerSlot: null,
      });
      assert.equal(capDrawResult.resolvedRounds.length, rules.friendMaxRounds);

      const expiringRoomResponse = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms",
        "test-user-three",
        {
          rulesId: "digits-3",
          displayName: "Player Three",
          requestId: randomUUID(),
        },
      );
      const expiringRoom = readSnapshot(expiringRoomResponse.body);
      const expiryJoin = await callApi(
        apiUrl,
        "POST",
        "/v1/rooms/join",
        "test-user-four",
        {
          roomCode: expiringRoom.roomCode,
          displayName: "Player Four",
          requestId: randomUUID(),
        },
      );
      assert.equal(readSnapshot(expiryJoin.body).status, "setup");
      await callApi(
        apiUrl,
        "POST",
        `/v1/rooms/${expiringRoom.roomId}/secret`,
        "test-user-three",
        { code: "012", requestId: randomUUID() },
      );
      await pool.query(
        `UPDATE game_private.rooms
         SET expires_at = now() - interval '1 minute'
         WHERE id = $1`,
        [expiringRoom.roomId],
      );
      const expiredResponse = await callApi(
        apiUrl,
        "GET",
        `/v1/rooms/${expiringRoom.roomId}`,
        "test-user-three",
      );
      const expiredRoom = readSnapshot(expiredResponse.body);
      assert.equal(expiredRoom.status, "expired");
      assert.equal(expiredRoom.ownSecret, null);
      const remainingSecrets = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count
         FROM game_private.room_secrets WHERE room_id = $1`,
        [expiringRoom.roomId],
      );
      assert.equal(remainingSecrets.rows[0]?.count, "0");
    } finally {
      try {
        await pool.query("DELETE FROM game_private.rooms");
      } finally {
        try {
          await closeServer(server);
        } finally {
          await service.close();
        }
      }
    }
  },
);

async function callApi(
  baseUrl: string,
  method: "GET" | "POST",
  path: string,
  token?: string,
  body?: unknown,
): Promise<Readonly<{ status: number; body: unknown }>> {
  const headers = new Headers();
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }
  if (body !== undefined) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

function readSnapshot(value: unknown): RoomSnapshot {
  return roomSnapshotSchema.parse(value);
}

function readError(value: unknown) {
  return apiErrorResponseSchema.parse(value);
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
