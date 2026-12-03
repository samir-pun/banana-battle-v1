// banana.service.test.js - the puzzle image URL from the external API is
// only trusted if it is https and on an allowed host.
// Code generated with AI assistance (Claude, Anthropic), then reviewed by me.

const test = require("node:test");
const assert = require("node:assert");
const { isTrustedImageUrl } = require("../src/services/banana.service");

test("only https images from trusted hosts are accepted", () => {
  assert.equal(isTrustedImageUrl("https://www.sanfoh.com/uob/banana/data/a.png"), true);
  assert.equal(isTrustedImageUrl("http://www.sanfoh.com/a.png"), false);
  assert.equal(isTrustedImageUrl("https://evil.example/a.png"), false);
  assert.equal(isTrustedImageUrl("https://www.sanfoh.com.evil.example/a.png"), false);
  assert.equal(isTrustedImageUrl("https://user:pw@www.sanfoh.com/a.png"), false);
  assert.equal(isTrustedImageUrl("javascript:alert(1)"), false);
  assert.equal(isTrustedImageUrl(42), false);
});
