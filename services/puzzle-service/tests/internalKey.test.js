// internalKey.test.js - tests for the internal key check, using Node's
// built-in test runner. No server and no network.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const test = require("node:test");
const assert = require("node:assert");

// Must be set BEFORE the middleware is loaded: config.js reads it once.
process.env.INTERNAL_API_KEY = "test-internal-key";

const { requireInternalKey } = require("../src/middleware/internalKey");

function run(headerValue) {
  const req = { get: (name) => (name === "X-Internal-Key" ? headerValue : undefined) };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  let nextCalled = false;

  requireInternalKey(req, res, () => {
    nextCalled = true;
  });

  return { res, nextCalled };
}

test("the right key lets the request through", () => {
  const { res, nextCalled } = run("test-internal-key");

  assert.strictEqual(nextCalled, true);
  assert.strictEqual(res.statusCode, 200);
});

test("a missing or wrong key is refused with 401", () => {
  for (const value of [undefined, "", "wrong-key", "test-internal-key-extra"]) {
    const { res, nextCalled } = run(value);

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 401);
  }
});
