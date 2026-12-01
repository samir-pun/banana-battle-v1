// user.service.test.js - tests for user accounts (virtual identity), using
// Node's built-in test runner and an in-memory database, so the real
// database is never touched.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const test = require("node:test");
const assert = require("node:assert");

// Must be set BEFORE user.service is loaded, which opens the database.
process.env.DATABASE_PATH = ":memory:";

const {
  createUser,
  verifyUser,
  getUserById
} = require("../src/services/user.service");

test("creating an account returns the id and username only", async () => {
  const user = await createUser("sam_1", "Banana-Split-42");

  assert.strictEqual(user.username, "sam_1");
  assert.strictEqual(typeof user.id, "number");
  assert.strictEqual(user.password, undefined);
  assert.strictEqual(user.password_hash, undefined);
});

test("a username can only be used once, ignoring upper and lower case", async () => {
  await createUser("alex", "Banana-Split-42");

  await assert.rejects(
    () => createUser("ALEX", "Different-Pass-2"),
    (error) => error.code === "USERNAME_TAKEN"
  );
});

test("invalid usernames and passwords are rejected", async () => {
  const invalid = (error) => error.code === "INVALID_INPUT";

  await assert.rejects(() => createUser("ab", "Banana-Split-42"), invalid);
  await assert.rejects(() => createUser("has space", "Banana-Split-42"), invalid);
  await assert.rejects(() => createUser("a".repeat(21), "Banana-Split-42"), invalid);
  await assert.rejects(() => createUser("validname", "short"), invalid);
  await assert.rejects(
    () => createUser("validname", "x".repeat(73)),
    invalid
  );
  await assert.rejects(() => createUser(123, "Banana-Split-42"), invalid);
});

test("logging in works only with the right username and password", async () => {
  await createUser("login_user", "Correct-Pass-1");

  const ok = await verifyUser("login_user", "Correct-Pass-1");
  assert.strictEqual(ok.username, "login_user");

  assert.strictEqual(await verifyUser("login_user", "wrong-password"), null);
  assert.strictEqual(await verifyUser("nobody", "Correct-Pass-1"), null);
  assert.strictEqual(await verifyUser(null, "Correct-Pass-1"), null);
  assert.strictEqual(await verifyUser("login_user", 12345678), null);
});

test("looking up a user by id never returns the password hash", async () => {
  const created = await createUser("lookup_user", "Banana-Split-42");
  const found = getUserById(created.id);

  assert.deepStrictEqual(found, {
    id: created.id,
    username: "lookup_user"
  });
  assert.strictEqual(getUserById(999999), null);
});
test("registration rejects weak passwords but accepts a strong one", async () => {
  const invalid = (error) => error.code === "INVALID_INPUT";

  await assert.rejects(() => createUser("weak_one", "password"), invalid);
  await assert.rejects(() => createUser("weak_one", "12345678"), invalid);
  await assert.rejects(() => createUser("weak_one", "Weak_one-2026"), invalid);

  const created = await createUser("weak_one", "Banana-Split-42");

  assert.strictEqual(created.username, "weak_one");
});

test("new passwords must be 8 to 20 characters with a capital letter and a number", async () => {
  const invalid = (error) => error.code === "INVALID_INPUT";

  await assert.rejects(() => createUser("len_user", "Ab1"), invalid);
  await assert.rejects(() => createUser("len_user", "Banana-Split-42-abcde"), invalid);
  await assert.rejects(() => createUser("len_user", "banana-split-42"), invalid);
  await assert.rejects(() => createUser("len_user", "Banana-Split-xy"), invalid);

  assert.strictEqual((await createUser("len_min", "Zebra-42")).username, "len_min");
  assert.strictEqual((await createUser("len_ok", "Banana-Split-42-abcd")).username, "len_ok");
});
