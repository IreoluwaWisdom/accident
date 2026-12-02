CREATE SCHEMA IF NOT EXISTS game_private;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'accident_api'
  ) THEN
    CREATE ROLE accident_api
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
      NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

ALTER ROLE accident_api
  NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOINHERIT NOREPLICATION NOBYPASSRLS;

REVOKE ALL ON SCHEMA game_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA game_private TO accident_api;

CREATE TABLE game_private.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(6) NOT NULL UNIQUE,
  rules_id text NOT NULL CHECK (rules_id IN ('digits-3', 'digits-4', 'digits-5')),
  rules_version integer NOT NULL CHECK (rules_version > 0),
  status text NOT NULL CHECK (
    status IN ('waiting', 'setup', 'playing', 'completed', 'resigned', 'cancelled', 'expired')
  ),
  round_no integer NOT NULL DEFAULT 1 CHECK (round_no > 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  winner_user_id uuid,
  outcome text CHECK (outcome IN ('win', 'draw', 'resignation', 'cancelled', 'expired')),
  rematch_of uuid REFERENCES game_private.rooms(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_action_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  finished_at timestamptz,
  CHECK (
    (status IN ('waiting', 'setup', 'playing') AND finished_at IS NULL)
    OR (status IN ('completed', 'resigned', 'cancelled', 'expired') AND finished_at IS NOT NULL)
  ),
  CHECK (
    (status IN ('waiting', 'setup', 'playing') AND outcome IS NULL AND winner_user_id IS NULL)
    OR (
      status IN ('completed', 'resigned', 'cancelled', 'expired')
      AND outcome IS NOT NULL
      AND (
        (status = 'completed' AND (
          (outcome = 'win' AND winner_user_id IS NOT NULL)
          OR (outcome = 'draw' AND winner_user_id IS NULL)
        ))
        OR (status = 'resigned' AND outcome = 'resignation' AND winner_user_id IS NOT NULL)
        OR (status = 'cancelled' AND outcome = 'cancelled' AND winner_user_id IS NULL)
        OR (status = 'expired' AND outcome = 'expired' AND winner_user_id IS NULL)
      )
    )
  )
);

CREATE TABLE game_private.room_members (
  room_id uuid NOT NULL REFERENCES game_private.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  slot smallint NOT NULL CHECK (slot IN (1, 2)),
  display_name varchar(32) NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 32),
  joined_at timestamptz NOT NULL DEFAULT now(),
  ready_at timestamptz,
  PRIMARY KEY (room_id, user_id),
  UNIQUE (room_id, slot)
);

CREATE TABLE game_private.room_secrets (
  room_id uuid NOT NULL,
  user_id uuid NOT NULL,
  code text NOT NULL,
  locked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  FOREIGN KEY (room_id, user_id)
    REFERENCES game_private.room_members(room_id, user_id) ON DELETE CASCADE
);

CREATE TABLE game_private.guesses (
  room_id uuid NOT NULL REFERENCES game_private.rooms(id) ON DELETE CASCADE,
  round_no integer NOT NULL CHECK (round_no > 0),
  user_id uuid NOT NULL,
  guess text NOT NULL,
  dead smallint NOT NULL CHECK (dead >= 0),
  injured smallint NOT NULL CHECK (injured >= 0),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, round_no, user_id),
  UNIQUE (room_id, user_id, guess),
  FOREIGN KEY (room_id, user_id)
    REFERENCES game_private.room_members(room_id, user_id) ON DELETE CASCADE,
  CHECK (dead + injured <= length(guess))
);

CREATE TABLE game_private.idempotency_keys (
  user_id uuid NOT NULL,
  operation text NOT NULL CHECK (
    operation IN ('create', 'join', 'secret', 'guess', 'leave', 'rematch')
  ),
  request_id uuid NOT NULL,
  request_fingerprint char(64) NOT NULL,
  room_id uuid NOT NULL REFERENCES game_private.rooms(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, operation, request_id)
);

CREATE INDEX rooms_expiry_idx
  ON game_private.rooms (expires_at)
  WHERE status IN ('waiting', 'setup', 'playing');
CREATE INDEX rooms_finished_idx
  ON game_private.rooms (finished_at)
  WHERE status IN ('completed', 'resigned', 'cancelled', 'expired');
CREATE INDEX room_members_user_idx
  ON game_private.room_members (user_id, joined_at DESC);
CREATE INDEX guesses_round_idx
  ON game_private.guesses (room_id, round_no, user_id);
CREATE INDEX idempotency_created_idx
  ON game_private.idempotency_keys (created_at);

REVOKE ALL ON ALL TABLES IN SCHEMA game_private FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON game_private.rooms TO accident_api;
GRANT SELECT, INSERT, UPDATE
  ON game_private.room_members TO accident_api;
GRANT SELECT, INSERT, DELETE
  ON game_private.room_secrets TO accident_api;
GRANT SELECT, INSERT
  ON game_private.guesses TO accident_api;
GRANT SELECT, INSERT, DELETE
  ON game_private.idempotency_keys TO accident_api;

CREATE OR REPLACE FUNCTION game_private.purge_old_rooms()
RETURNS integer
LANGUAGE plpgsql
SET search_path = pg_catalog, game_private
AS $$
DECLARE
  deleted_rooms integer;
BEGIN
  UPDATE game_private.rooms
  SET status = 'expired',
      winner_user_id = NULL,
      outcome = 'expired',
      version = version + 1,
      last_action_at = now(),
      finished_at = now()
  WHERE status IN ('waiting', 'setup', 'playing')
    AND expires_at <= now();

  DELETE FROM game_private.room_secrets AS secrets
  USING game_private.rooms AS rooms
  WHERE secrets.room_id = rooms.id
    AND rooms.status IN ('cancelled', 'expired', 'resigned');

  DELETE FROM game_private.rooms
  WHERE (
      status IN ('completed', 'resigned', 'cancelled', 'expired')
      AND finished_at < now() - interval '7 days'
    );
  GET DIAGNOSTICS deleted_rooms = ROW_COUNT;

  DELETE FROM game_private.idempotency_keys
  WHERE created_at < now() - interval '7 days';

  RETURN deleted_rooms;
END;
$$;

REVOKE ALL ON FUNCTION game_private.purge_old_rooms() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION game_private.purge_old_rooms() TO accident_api;
