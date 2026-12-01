// password.rules.test.js - tests for the password rules, using Node's
// built-in test runner. No database and no server needed.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const test = require("node:test");
const assert = require("node:assert");

const { weakPasswordReason } = require("../src/utils/passwordRules");

test("common passwords are rejected, including decorated versions", () => {
  for (const password of ["password", "12345678", "qwerty123", "iloveyou", "Password1!", "Welcome2026"]) {
    assert.ok(weakPasswordReason("someone", password), `${password} should be rejected`);
  }
});

test("a password may not contain the username, in any letter case", () => {
  assert.ok(weakPasswordReason("samir", "MySamir-2026x"));
  assert.ok(weakPasswordReason("samir", "SAMIRsamir99"));
});

test("one repeated character is rejected", () => {
  assert.ok(weakPasswordReason("someone", "aaaaaaaa"));
  assert.ok(weakPasswordReason("someone", "99999999"));
});

test("strong passwords and passphrases are accepted", () => {
  assert.strictEqual(weakPasswordReason("someone", "Banana-Split-42"), null);
  assert.strictEqual(weakPasswordReason("someone", "correct horse battery"), null);
  assert.strictEqual(weakPasswordReason("someone", "tr0ub4dor&3x"), null);
});

const { passwordStructureProblem } = require("../src/utils/passwordRules");

test("a password needs a capital letter and a number", () => {
  assert.ok(passwordStructureProblem("alllowercase1"));
  assert.ok(passwordStructureProblem("NoNumbersHere"));
  assert.strictEqual(passwordStructureProblem("Zebra-42"), null);
});
