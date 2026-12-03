// rateLimiter.test.js - tests for the per-account rate limiter.
// Code generated with AI assistance (Claude, Anthropic), then reviewed by me.

const test = require("node:test");
const assert = require("node:assert");
const { createRateLimiter } = require("../src/utils/rateLimiter");

test("a limiter allows `max` actions per window, then blocks", () => {
  const limiter = createRateLimiter({ windowMs: 1000, max: 3 });

  assert.equal(limiter.allow("a", 0), true);
  assert.equal(limiter.allow("a", 100), true);
  assert.equal(limiter.allow("a", 200), true);
  assert.equal(limiter.allow("a", 300), false);
});

test("limits are per key and free up after the window", () => {
  const limiter = createRateLimiter({ windowMs: 1000, max: 1 });

  assert.equal(limiter.allow("a", 0), true);
  assert.equal(limiter.allow("a", 500), false);
  assert.equal(limiter.allow("b", 500), true);   // another user
  assert.equal(limiter.allow("a", 1500), true);  // window has passed
});
