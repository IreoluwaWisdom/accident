import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../src/http/api-error.js";
import { SupabaseAuthVerifier } from "../src/auth/supabase-auth.js";

test("verifies the bearer token with the Supabase publishable key", async () => {
  let observedUrl = "";
  let observedApiKey = "";
  let observedAuthorization = "";
  const fetcher: typeof fetch = async (input, init) => {
    observedUrl = String(input);
    const headers = new Headers(init?.headers);
    observedApiKey = headers.get("apikey") ?? "";
    observedAuthorization = headers.get("authorization") ?? "";
    return new Response(
      JSON.stringify({ id: "00000000-0000-4000-8000-000000000001" }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
  };
  const verifier = new SupabaseAuthVerifier(
    "https://example.supabase.co/",
    "sb_publishable_test",
    fetcher,
  );

  const user = await verifier.verify("user-access-token");

  assert.equal(observedUrl, "https://example.supabase.co/auth/v1/user");
  assert.equal(observedApiKey, "sb_publishable_test");
  assert.equal(observedAuthorization, "Bearer user-access-token");
  assert.deepEqual(user, {
    id: "00000000-0000-4000-8000-000000000001",
  });
});

test("rejects invalid access tokens without returning user details", async () => {
  const verifier = new SupabaseAuthVerifier(
    "https://example.supabase.co",
    "sb_publishable_test",
    async () => new Response(null, { status: 401 }),
  );

  assert.equal(await verifier.verify("invalid-token"), null);
});

test("surfaces authentication provider outages as service unavailable", async () => {
  const verifier = new SupabaseAuthVerifier(
    "https://example.supabase.co",
    "sb_publishable_test",
    async () => new Response(null, { status: 503 }),
  );

  await assert.rejects(
    verifier.verify("user-access-token"),
    (error: unknown) => error instanceof ApiError && error.status === 503,
  );
});

test("reuses a recent successful verification instead of calling Supabase again", async () => {
  let calls = 0;
  const verifier = new SupabaseAuthVerifier(
    "https://example.supabase.co",
    "sb_publishable_test",
    async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ id: "00000000-0000-4000-8000-000000000001" }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    },
  );

  await verifier.verify("token-a");
  await verifier.verify("token-a");
  await verifier.verify("token-b");

  assert.equal(calls, 2);
});

test("does not cache rejected tokens", async () => {
  let calls = 0;
  const verifier = new SupabaseAuthVerifier(
    "https://example.supabase.co",
    "sb_publishable_test",
    async () => {
      calls += 1;
      return new Response(null, { status: 401 });
    },
  );

  await verifier.verify("bad");
  await verifier.verify("bad");

  assert.equal(calls, 2);
});
