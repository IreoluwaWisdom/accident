# Friend-room database setup

The migration creates the non-exposed `game_private` schema, room tables,
indexes, retention function and the `NOLOGIN` privilege role `accident_api`.
Apply migrations to the Supabase staging project only. Keep `game_private` out
of the schemas exposed by the Supabase Data API and Realtime.

After applying the migration, create a dedicated database login in the
Dashboard SQL editor. Choose a unique password in a password manager; do not
commit or send it in chat:

```sql
CREATE ROLE accident_api_login
  LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  PASSWORD '<generate-a-unique-password>';
GRANT accident_api TO accident_api_login;
```

Set the API's `DATABASE_URL` to a direct or pooler connection string for
`accident_api_login`. Do not connect the application with the Supabase
`postgres` owner account or an elevated `service_role`/secret API key. The
backend verifies a user's bearer token through Supabase Auth using the
`SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`), then uses the restricted
database login for room transactions.

Configure these server-only variables in the root `.env`:

- `SUPABASE_URL`: the staging project's URL.
- `SUPABASE_PUBLISHABLE_KEY`: its new `sb_publishable_...` key (not a legacy
  anon key).
- `DATABASE_URL`: the restricted `accident_api_login` connection string.
- `IDEMPOTENCY_HMAC_SECRET`: a randomly generated, stable value of at least 32
  characters. Keep it private and do not rotate it casually; stored
  idempotency fingerprints depend on it.

Generate the HMAC value locally with Node.js:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

The API does not require `SUPABASE_SECRET_KEY` or a legacy service-role key.
Never put these server values in the mobile app or send them in chat.

Enable anonymous sign-ins in the Supabase Auth provider settings. Add the
following public values to the root `.env` for local Expo development:

- `EXPO_PUBLIC_API_URL`: a network-reachable API base URL (use HTTPS for
  staging; `localhost` on a physical phone refers to the phone itself).
- `EXPO_PUBLIC_SUPABASE_URL`: the same staging project's URL.
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: its `sb_publishable_...` key.

These `EXPO_PUBLIC_` values are intentionally embedded in the mobile bundle;
they are not secrets. Never use a Supabase secret/service-role key here. The
mobile app stores anonymous auth sessions and uncertain room actions using
Expo SecureStore. EAS builds need the same public values configured in the
build environment.

Room secrets are deleted immediately on cancellation, resignation and expiry.
Completed and terminal room records are retained for seven days. The API
expires rooms lazily on access; schedule the migration's
`game_private.purge_old_rooms()` function at least hourly using Supabase Cron
to expire inactive rooms and apply retention when they receive no further
requests. The function is callable only by the `accident_api` role and
privileged database administrators.

Use a separate disposable PostgreSQL database for API integration tests. Apply
the migration and grant the same `accident_api` role there, then set
`TEST_DATABASE_URL` only in the local test environment. The test suite deletes
rows from the friend-room tables before and after its run. Never point it at
production or a database containing user data.
