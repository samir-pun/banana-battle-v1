// cookie.secure.test.js - tests for the secure session cookie in production,
// behind an HTTPS proxy. Uses Node's built-in test runner, the real Express
// app on a random port and an in-memory database.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");

// Must be set BEFORE the app is loaded: config.js reads these once.
process.env.SESSION_SECRET = "test-secret";
process.env.NODE_ENV = "production";
process.env.TRUST_PROXY = "1";
process.env.DATABASE_PATH = ":memory:";

const app = require("../src/app");

function register(port, username, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ username, password: "Banana-Split-42" });
    const request = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/api/auth/register",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Connection: "close",
          ...extraHeaders
        }
      },
      (response) => {
        response.resume();
        response.on("end", () => resolve(response));
      }
    );

    request.on("error", reject);
    request.end(body);
  });
}

async function withServer(work) {
  const server = await new Promise((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });

  try {
    await work(server.address().port);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("behind an HTTPS proxy the session cookie is Secure, HttpOnly and SameSite", async () => {
  await withServer(async (port) => {
    const response = await register(port, "secure_one", { "X-Forwarded-Proto": "https" });
    const cookies = response.headers["set-cookie"] || [];
    const session = cookies.find((cookie) => cookie.startsWith("banana.sid="));

    assert.strictEqual(response.statusCode, 201);
    assert.ok(session, "the session cookie should be set");
    assert.match(session, /; Secure/);
    assert.match(session, /; HttpOnly/);
    assert.match(session, /SameSite=Lax/);
  });
});

test("in production a plain HTTP connection never receives the session cookie", async () => {
  await withServer(async (port) => {
    const response = await register(port, "secure_two");
    const cookies = response.headers["set-cookie"] || [];

    assert.ok(!cookies.some((cookie) => cookie.startsWith("banana.sid=")));
  });
});
