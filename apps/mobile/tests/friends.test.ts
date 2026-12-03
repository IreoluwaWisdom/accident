import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import type { RoomSnapshot } from "@accident/contracts";

import { ActiveRoomStore } from "../src/features/friends/active-room-store";
import { friendErrorMessage } from "../src/features/friends/error-message";
import {
  chooseLatestSnapshot,
  FriendApiError,
  FriendNetworkError,
  FriendRoomApiClient,
  PendingActionConflictError,
} from "../src/features/friends/room-api-client";
import type {
  FriendAuth,
  SecureKeyValueStore,
} from "../src/features/friends/room-api-client";

class MemoryStorage implements SecureKeyValueStore {
  private readonly values = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

class TestAuth implements FriendAuth {
  refreshCount = 0;

  async getAccessToken(): Promise<string> {
    return "current-access-token";
  }

  async refreshAccessToken(): Promise<string> {
    this.refreshCount += 1;
    return "refreshed-access-token";
  }
}

function createSnapshot(version = 1): RoomSnapshot {
  return {
    roomId: "00000000-0000-4000-8000-000000000001",
    roomCode: "ABCDEF",
    status: "waiting",
    rulesId: "digits-3",
    rulesVersion: 1,
    version,
    round: 1,
    maxRounds: 10,
    self: { slot: 1, ready: false, submittedThisRound: false },
    opponent: { ready: false, submittedThisRound: false },
    resolvedRounds: [],
    result: null,
    ownSecret: null,
    revealedSecrets: null,
  };
}

function createClient(input: {
  storage?: MemoryStorage;
  auth?: TestAuth;
  fetcher?: typeof fetch;
  requestIds?: readonly string[];
  onRoomOpened?: (roomId: string) => Promise<void>;
}) {
  const storage = input.storage ?? new MemoryStorage();
  const auth = input.auth ?? new TestAuth();
  let requestIndex = 0;
  const client = new FriendRoomApiClient({
    apiBaseUrl: "https://api.example.test/",
    auth,
    secureStorage: storage,
    createRequestId: () => {
      const requestId = input.requestIds?.[requestIndex] ?? randomUUID();
      requestIndex += 1;
      return requestId;
    },
    onRoomOpened: input.onRoomOpened,
    fetcher: input.fetcher,
  });
  return { client, storage, auth };
}

test("retries an uncertain room creation with the same persisted request ID", async () => {
  const storage = new MemoryStorage();
  const requestId = "10000000-0000-4000-8000-000000000001";
  const observedRequestIds: string[] = [];
  let calls = 0;
  const { client } = createClient({
    storage,
    requestIds: [requestId],
    fetcher: async (_input, init) => {
      calls += 1;
      const body = JSON.parse(String(init?.body)) as { requestId: string };
      observedRequestIds.push(body.requestId);
      if (calls === 1) {
        throw new Error("temporary network failure");
      }
      return new Response(JSON.stringify(createSnapshot()), { status: 201 });
    },
  });

  test("persists the room pointer before clearing a successful lobby request", async () => {
    const storage = new MemoryStorage();
    let pendingDuringSave: string | null = null;
    const requestId = "20000000-0000-4000-8000-000000000001";
    const { client } = createClient({
      storage,
      requestIds: [requestId],
      onRoomOpened: async (roomId) => {
        assert.equal(roomId, createSnapshot().roomId);
        pendingDuringSave = await storage.getItem(
          "accident.friend.pending.lobby",
        );
      },
      fetcher: async () =>
        new Response(JSON.stringify(createSnapshot()), { status: 201 }),
    });

    await client.createRoom({ rulesId: "digits-3", displayName: "Ada" });

    assert.ok(pendingDuringSave);
    assert.equal(await storage.getItem("accident.friend.pending.lobby"), null);
  });

  await assert.rejects(
    client.createRoom({ rulesId: "digits-3", displayName: "Ada" }),
    FriendNetworkError,
  );
  const saved = await client.getPendingAction("lobby");
  assert.equal(saved?.requestId, requestId);

  const room = await client.retryPendingAction("lobby");

  assert.equal(room.roomId, createSnapshot().roomId);
  assert.deepEqual(observedRequestIds, [requestId, requestId]);
  assert.equal(await client.getPendingAction("lobby"), null);
});

test("prevents another payload replacing an uncertain pending action", async () => {
  const storage = new MemoryStorage();
  const { client } = createClient({
    storage,
    fetcher: async () => {
      throw new Error("temporary network failure");
    },
  });
  await assert.rejects(
    client.createRoom({ rulesId: "digits-3", displayName: "Ada" }),
    FriendNetworkError,
  );

  await assert.rejects(
    client.createRoom({ rulesId: "digits-4", displayName: "Ada" }),
    PendingActionConflictError,
  );
  assert.equal((await client.getPendingAction("lobby"))?.operation, "create");
});

test("refreshes an expired access token and retries the same action", async () => {
  const auth = new TestAuth();
  const requestIds: string[] = [];
  const { client } = createClient({
    auth,
    fetcher: async (_input, init) => {
      const headers = new Headers(init?.headers);
      requestIds.push(headers.get("x-request-id") ?? "");
      if (requestIds.length === 1) {
        assert.equal(
          headers.get("authorization"),
          "Bearer current-access-token",
        );
        return new Response(
          JSON.stringify({
            error: { code: "UNAUTHORIZED", message: "Sign in again." },
            requestId: randomUUID(),
          }),
          { status: 401 },
        );
      }
      assert.equal(
        headers.get("authorization"),
        "Bearer refreshed-access-token",
      );
      return new Response(JSON.stringify(createSnapshot()), { status: 201 });
    },
  });

  await client.createRoom({ rulesId: "digits-3", displayName: "Ada" });

  assert.equal(auth.refreshCount, 1);
  assert.equal(requestIds[0], requestIds[1]);
});

test("clears a definitive API rejection but retains retryable rate limits", async () => {
  const storage = new MemoryStorage();
  const { client } = createClient({
    storage,
    fetcher: async () =>
      new Response(
        JSON.stringify({
          error: { code: "ROOM_FULL", message: "This room is full." },
          requestId: randomUUID(),
        }),
        { status: 409 },
      ),
  });

  await assert.rejects(
    client.joinRoom({ roomCode: "ABCDEF", displayName: "Ada" }),
    (error: unknown) =>
      error instanceof FriendApiError &&
      error.status === 409 &&
      error.code === "ROOM_FULL",
  );
  assert.equal(await client.getPendingAction("lobby"), null);

  const retryable = createClient({
    storage,
    fetcher: async () =>
      new Response(
        JSON.stringify({
          error: { code: "RATE_LIMITED", message: "Wait and retry." },
          requestId: randomUUID(),
        }),
        { status: 429 },
      ),
  });
  await assert.rejects(
    retryable.client.joinRoom({
      roomCode: "ABCDEF",
      displayName: "Ada",
    }),
    FriendApiError,
  );
  assert.equal(
    (await retryable.client.getPendingAction("lobby"))?.operation,
    "join",
  );
});

test("normalizes friend errors without exposing internal details", () => {
  assert.equal(
    friendErrorMessage(
      new FriendApiError(500, "INTERNAL_ERROR", "database host leaked"),
    ),
    "Something went wrong on our side. Please try again.",
  );
  assert.equal(
    friendErrorMessage(
      new FriendApiError(418, "UNKNOWN_CODE", "unexpected server detail"),
    ),
    "The room request could not be completed. Please try again.",
  );
  assert.equal(
    friendErrorMessage(new Error("sensitive runtime detail")),
    "Something went wrong. Please try again.",
  );
});

test("rejects older room snapshots while accepting the newest version", () => {
  const current = createSnapshot(4);
  const old = createSnapshot(3);
  const latest = createSnapshot(5);

  assert.equal(chooseLatestSnapshot(current, old), current);
  assert.equal(chooseLatestSnapshot(current, latest), latest);
});

test("stores only a valid room reference for resume", async () => {
  const storage = new MemoryStorage();
  const store = new ActiveRoomStore(storage);
  const roomId = createSnapshot().roomId;

  assert.equal(await store.get(), null);
  await store.set(roomId);
  assert.equal(await store.get(), roomId);
  await store.clear();
  assert.equal(await store.get(), null);

  await storage.setItem("accident.friend.active-room-id", "not-a-uuid");
  await assert.rejects(store.get(), /Saved friend-room reference is invalid/);
});
