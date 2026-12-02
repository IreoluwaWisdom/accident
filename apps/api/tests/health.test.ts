import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";

import { app } from "../src/app.js";

test("GET /health returns the API health contract", async () => {
  const server = app.listen(0);
  await once(server, "listening");

  const address = server.address();
  assert.ok(address && typeof address !== "string");

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", apiVersion: "v1" });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
