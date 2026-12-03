# Deploying the API to Render

Blueprint: `render.yaml` at the repository root. Nothing deploys until you connect the repo in Render and approve it (`autoDeployTrigger: "off"`).

## Before the first deploy

1. Use a **production** Supabase project (not staging). Run `supabase/migrations/*.sql`, then create the restricted login from `supabase/migrations/README.md`. Enable anonymous sign-ins. Schedule `game_private.purge_old_rooms()` hourly with Supabase Cron.
2. Generate a **new** `IDEMPOTENCY_HMAC_SECRET` for production:
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`
   Keep it stable. Rotating it breaks stored idempotency fingerprints.
3. Use the Supabase **pooler** connection string for `accident_api_login`
   (`postgresql://accident_api_login.<project-ref>:<password>@<region>.pooler.supabase.com:6543/postgres`).
   If you see prepared-statement or transaction errors, switch the port to `5432`.

## Deploy

1. Render dashboard → New → Blueprint → select this repo. Render reads `render.yaml`.
2. Enter the four secrets when prompted: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`), `DATABASE_URL`, `IDEMPOTENCY_HMAC_SECRET`. Never use a service-role or secret key.
3. `PORT` is set by Render. `TRUST_PROXY=1` makes rate limiting use the real client IP behind Render's proxy. `NODE_VERSION=24` matches the repo's `engines`.
4. After the deploy, check `https://<service>.onrender.com/health` returns `{"status":"ok","apiVersion":"v1"}`.
5. The log should not say "Friend rooms are disabled". If it does, a variable is missing.

## Build details

- Build: `npm ci --workspace @accident/api --workspace @accident/contracts --workspace @accident/game-core --include-workspace-root` installs the API and explicitly links the two shared workspaces it uses. Listing the shared workspaces is required on Render; selecting only the API workspace can leave `@accident/game-core` unavailable at runtime.
- Start: `npm run start --workspace @accident/api` runs the TypeScript source with `tsx` (no separate build step). `tsx` is an API dependency.
- The API warms one database connection at startup and keeps connections alive for 5 minutes. Verified bearer tokens are cached for up to 60 seconds.

## Pointing the app at it

`EXPO_PUBLIC_API_URL` must be the HTTPS Render URL in release builds (Android blocks plain `http`). Set the three public values for EAS builds, for example:

```
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<service>.onrender.com --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://<project-ref>.supabase.co --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_... --visibility plaintext
```

These are public values embedded in the app. Never add database credentials, the HMAC secret or any secret/service-role key.

## Free-plan caveat

Render's free instances sleep after idle time, so the first request can take around a minute. Players polling every 2–15 seconds will see "reconnecting" until it wakes. Use a paid plan for real play.
