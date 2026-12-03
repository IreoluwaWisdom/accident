import type { Pool, PoolClient } from "pg";

import type { RoomSnapshot } from "@accident/contracts";

export type RoomStatus = RoomSnapshot["status"];
export type IdempotentOperation =
  "create" | "join" | "secret" | "guess" | "leave" | "rematch";

export type RoomRecord = Readonly<{
  id: string;
  code: string;
  rulesId: string;
  rulesVersion: number;
  status: RoomStatus;
  round: number;
  version: number;
  winnerUserId: string | null;
  outcome: "win" | "draw" | "resignation" | "cancelled" | "expired" | null;
  rematchOf: string | null;
  createdAt: Date;
  lastActionAt: Date;
  expiresAt: Date;
  finishedAt: Date | null;
}>;

export type MemberRecord = Readonly<{
  roomId: string;
  userId: string;
  slot: 1 | 2;
  displayName: string;
  joinedAt: Date;
  readyAt: Date | null;
}>;

export type SecretRecord = Readonly<{
  userId: string;
  code: string;
}>;

export type GuessRecord = Readonly<{
  round: number;
  userId: string;
  slot: 1 | 2;
  code: string;
  dead: number;
  injured: number;
  submittedAt: Date;
}>;

export type IdempotencyRecord = Readonly<{
  roomId: string;
  fingerprint: string;
}>;

export type NewRoomRecord = Readonly<{
  id: string;
  code: string;
  rulesId: string;
  rulesVersion: number;
  rematchOf: string | null;
  expiresAt: Date;
}>;

export type RoomUpdate = Readonly<{
  status: RoomStatus;
  round: number;
  version: number;
  winnerUserId: string | null;
  outcome: RoomRecord["outcome"];
  lastActionAt: Date;
  expiresAt: Date;
  finishedAt: Date | null;
}>;

export interface RoomTransaction {
  lockIdempotency(
    userId: string,
    operation: IdempotentOperation,
    requestId: string,
  ): Promise<void>;
  getIdempotency(
    userId: string,
    operation: IdempotentOperation,
    requestId: string,
  ): Promise<IdempotencyRecord | null>;
  saveIdempotency(
    userId: string,
    operation: IdempotentOperation,
    requestId: string,
    fingerprint: string,
    roomId: string,
  ): Promise<void>;
  createRoom(room: NewRoomRecord): Promise<RoomRecord | null>;
  getRoomById(roomId: string): Promise<RoomRecord | null>;
  getRoomByCode(roomCode: string): Promise<RoomRecord | null>;
  getMember(roomId: string, userId: string): Promise<MemberRecord | null>;
  getMembers(roomId: string): Promise<MemberRecord[]>;
  addMember(
    roomId: string,
    userId: string,
    slot: 1 | 2,
    displayName: string,
  ): Promise<MemberRecord>;
  setMemberReady(roomId: string, userId: string, readyAt: Date): Promise<void>;
  getSecrets(roomId: string): Promise<SecretRecord[]>;
  addSecret(roomId: string, userId: string, code: string): Promise<void>;
  deleteSecrets(roomId: string): Promise<void>;
  getGuesses(roomId: string): Promise<GuessRecord[]>;
  hasGuessed(roomId: string, userId: string, code: string): Promise<boolean>;
  addGuess(
    roomId: string,
    round: number,
    userId: string,
    code: string,
    dead: number,
    injured: number,
  ): Promise<void>;
  updateRoom(roomId: string, update: RoomUpdate): Promise<RoomRecord>;
}

export interface RoomRepository {
  transaction<T>(
    operation: (transaction: RoomTransaction) => Promise<T>,
  ): Promise<T>;
  /** Optional: open a connection ahead of the first request. */
  warmUp?(): Promise<void>;
  close(): Promise<void>;
}

export class PostgresRoomRepository implements RoomRepository {
  constructor(private readonly pool: Pool) {}

  async transaction<T>(
    operation: (transaction: RoomTransaction) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await operation(new PostgresRoomTransaction(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          "Database transaction and rollback both failed",
          { cause: rollbackError },
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async warmUp(): Promise<void> {
    await this.pool.query("SELECT 1");
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}

class PostgresRoomTransaction implements RoomTransaction {
  constructor(private readonly client: PoolClient) {}

  async lockIdempotency(
    userId: string,
    operation: IdempotentOperation,
    requestId: string,
  ): Promise<void> {
    const lockKey = `${userId}:${operation}:${requestId}`;
    await this.client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [lockKey],
    );
  }

  async getIdempotency(
    userId: string,
    operation: IdempotentOperation,
    requestId: string,
  ): Promise<IdempotencyRecord | null> {
    const result = await this.client.query<{
      roomId: string;
      fingerprint: string;
    }>(
      `SELECT room_id AS "roomId", request_fingerprint AS fingerprint
       FROM game_private.idempotency_keys
       WHERE user_id = $1 AND operation = $2 AND request_id = $3`,
      [userId, operation, requestId],
    );
    return result.rows[0] ?? null;
  }

  async saveIdempotency(
    userId: string,
    operation: IdempotentOperation,
    requestId: string,
    fingerprint: string,
    roomId: string,
  ): Promise<void> {
    await this.client.query(
      `INSERT INTO game_private.idempotency_keys
         (user_id, operation, request_id, request_fingerprint, room_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, operation, requestId, fingerprint, roomId],
    );
  }

  async createRoom(room: NewRoomRecord): Promise<RoomRecord | null> {
    const result = await this.client.query<RoomRow>(
      `INSERT INTO game_private.rooms
         (id, code, rules_id, rules_version, status, rematch_of, expires_at)
       VALUES ($1, $2, $3, $4, 'waiting', $5, $6)
       ON CONFLICT (code) DO NOTHING
       RETURNING ${ROOM_COLUMNS}`,
      [
        room.id,
        room.code,
        room.rulesId,
        room.rulesVersion,
        room.rematchOf,
        room.expiresAt,
      ],
    );
    const row = result.rows[0];
    return row ? mapRoom(row) : null;
  }

  async getRoomById(roomId: string): Promise<RoomRecord | null> {
    const result = await this.client.query<RoomRow>(
      `SELECT ${ROOM_COLUMNS}
       FROM game_private.rooms
       WHERE id = $1
       FOR UPDATE`,
      [roomId],
    );
    const row = result.rows[0];
    return row ? mapRoom(row) : null;
  }

  async getRoomByCode(roomCode: string): Promise<RoomRecord | null> {
    const result = await this.client.query<RoomRow>(
      `SELECT ${ROOM_COLUMNS}
       FROM game_private.rooms
       WHERE code = $1
       FOR UPDATE`,
      [roomCode],
    );
    const row = result.rows[0];
    return row ? mapRoom(row) : null;
  }

  async getMember(
    roomId: string,
    userId: string,
  ): Promise<MemberRecord | null> {
    const result = await this.client.query<MemberRow>(
      `SELECT room_id AS "roomId", user_id AS "userId", slot,
              display_name AS "displayName", joined_at AS "joinedAt",
              ready_at AS "readyAt"
       FROM game_private.room_members
       WHERE room_id = $1 AND user_id = $2`,
      [roomId, userId],
    );
    const row = result.rows[0];
    return row ? mapMember(row) : null;
  }

  async getMembers(roomId: string): Promise<MemberRecord[]> {
    const result = await this.client.query<MemberRow>(
      `SELECT room_id AS "roomId", user_id AS "userId", slot,
              display_name AS "displayName", joined_at AS "joinedAt",
              ready_at AS "readyAt"
       FROM game_private.room_members
       WHERE room_id = $1
       ORDER BY slot`,
      [roomId],
    );
    return result.rows.map(mapMember);
  }

  async addMember(
    roomId: string,
    userId: string,
    slot: 1 | 2,
    displayName: string,
  ): Promise<MemberRecord> {
    const result = await this.client.query<MemberRow>(
      `INSERT INTO game_private.room_members
         (room_id, user_id, slot, display_name)
       VALUES ($1, $2, $3, $4)
       RETURNING room_id AS "roomId", user_id AS "userId", slot,
                 display_name AS "displayName", joined_at AS "joinedAt",
                 ready_at AS "readyAt"`,
      [roomId, userId, slot, displayName],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error("Member insert returned no row");
    }
    return mapMember(row);
  }

  async setMemberReady(
    roomId: string,
    userId: string,
    readyAt: Date,
  ): Promise<void> {
    await this.client.query(
      `UPDATE game_private.room_members
       SET ready_at = COALESCE(ready_at, $3)
       WHERE room_id = $1 AND user_id = $2`,
      [roomId, userId, readyAt],
    );
  }

  async getSecrets(roomId: string): Promise<SecretRecord[]> {
    const result = await this.client.query<{
      userId: string;
      code: string;
    }>(
      `SELECT user_id AS "userId", code
       FROM game_private.room_secrets
       WHERE room_id = $1`,
      [roomId],
    );
    return result.rows;
  }

  async addSecret(roomId: string, userId: string, code: string): Promise<void> {
    await this.client.query(
      `INSERT INTO game_private.room_secrets (room_id, user_id, code)
       VALUES ($1, $2, $3)`,
      [roomId, userId, code],
    );
  }

  async deleteSecrets(roomId: string): Promise<void> {
    await this.client.query(
      "DELETE FROM game_private.room_secrets WHERE room_id = $1",
      [roomId],
    );
  }

  async getGuesses(roomId: string): Promise<GuessRecord[]> {
    const result = await this.client.query<GuessRow>(
      `SELECT g.round_no AS round, g.user_id AS "userId", m.slot, g.guess AS code,
              g.dead, g.injured, g.submitted_at AS "submittedAt"
       FROM game_private.guesses AS g
       JOIN game_private.room_members AS m
         ON m.room_id = g.room_id AND m.user_id = g.user_id
       WHERE g.room_id = $1
       ORDER BY g.round_no, m.slot`,
      [roomId],
    );
    return result.rows.map(mapGuess);
  }

  async hasGuessed(
    roomId: string,
    userId: string,
    code: string,
  ): Promise<boolean> {
    const result = await this.client.query(
      `SELECT 1 FROM game_private.guesses
       WHERE room_id = $1 AND user_id = $2 AND guess = $3
       LIMIT 1`,
      [roomId, userId, code],
    );
    return result.rowCount !== 0;
  }

  async addGuess(
    roomId: string,
    round: number,
    userId: string,
    code: string,
    dead: number,
    injured: number,
  ): Promise<void> {
    await this.client.query(
      `INSERT INTO game_private.guesses
         (room_id, round_no, user_id, guess, dead, injured)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [roomId, round, userId, code, dead, injured],
    );
  }

  async updateRoom(roomId: string, update: RoomUpdate): Promise<RoomRecord> {
    const result = await this.client.query<RoomRow>(
      `UPDATE game_private.rooms
       SET status = $2, round_no = $3, version = $4, winner_user_id = $5,
           outcome = $6, last_action_at = $7, expires_at = $8, finished_at = $9
       WHERE id = $1
       RETURNING ${ROOM_COLUMNS}`,
      [
        roomId,
        update.status,
        update.round,
        update.version,
        update.winnerUserId,
        update.outcome,
        update.lastActionAt,
        update.expiresAt,
        update.finishedAt,
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error("Room update returned no row");
    }
    return mapRoom(row);
  }
}

type RoomRow = {
  id: string;
  code: string;
  rulesId: string;
  rulesVersion: number;
  status: RoomStatus;
  round: number;
  version: number;
  winnerUserId: string | null;
  outcome: RoomRecord["outcome"];
  rematchOf: string | null;
  createdAt: Date;
  lastActionAt: Date;
  expiresAt: Date;
  finishedAt: Date | null;
};

type MemberRow = {
  roomId: string;
  userId: string;
  slot: number;
  displayName: string;
  joinedAt: Date;
  readyAt: Date | null;
};

type GuessRow = {
  round: number;
  userId: string;
  slot: number;
  code: string;
  dead: number;
  injured: number;
  submittedAt: Date;
};

const ROOM_COLUMNS = `
  id, code, rules_id AS "rulesId", rules_version AS "rulesVersion",
  status, round_no AS round, version,
  winner_user_id AS "winnerUserId", outcome, rematch_of AS "rematchOf",
  created_at AS "createdAt", last_action_at AS "lastActionAt",
  expires_at AS "expiresAt", finished_at AS "finishedAt"
`;

function mapRoom(row: RoomRow): RoomRecord {
  return {
    id: row.id,
    code: row.code,
    rulesId: row.rulesId,
    rulesVersion: row.rulesVersion,
    status: row.status,
    round: row.round,
    version: row.version,
    winnerUserId: row.winnerUserId,
    outcome: row.outcome,
    rematchOf: row.rematchOf,
    createdAt: row.createdAt,
    lastActionAt: row.lastActionAt,
    expiresAt: row.expiresAt,
    finishedAt: row.finishedAt,
  };
}

function mapMember(row: MemberRow): MemberRecord {
  if (row.slot !== 1 && row.slot !== 2) {
    throw new Error("Database returned an invalid room slot");
  }
  return {
    roomId: row.roomId,
    userId: row.userId,
    slot: row.slot,
    displayName: row.displayName,
    joinedAt: row.joinedAt,
    readyAt: row.readyAt,
  };
}

function mapGuess(row: GuessRow): GuessRecord {
  if (row.slot !== 1 && row.slot !== 2) {
    throw new Error("Database returned an invalid room slot");
  }
  return {
    round: row.round,
    userId: row.userId,
    slot: row.slot,
    code: row.code,
    dead: row.dead,
    injured: row.injured,
    submittedAt: row.submittedAt,
  };
}
