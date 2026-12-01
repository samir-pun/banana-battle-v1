// session.store.test.js - tests for the SQLite session store, using Node's
// built-in test runner. Most tests use an in-memory database; one uses a
// temporary file to prove sessions survive a "restart".
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { SqliteSessionStore } = require("../src/middleware/sessionStore");

// The store uses callbacks, so these helpers turn them into promises.
const call = (fn, ...args) =>
  new Promise((resolve, reject) =>
    fn(...args, (error, result) => (error ? reject(error) : resolve(result)))
  );

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const later = (ms) => new Date(Date.now() + ms);

function newStore() {
  return new SqliteSessionStore({ filename: ":memory:" });
}

test("a stored session can be read back", async () => {
  const store = newStore();

  await call(store.set.bind(store), "abc", { userId: 5, cookie: { expires: later(60000) } });

  const found = await call(store.get.bind(store), "abc");

  assert.strictEqual(found.userId, 5);
  store.close();
});

test("an unknown or expired session is not returned", async () => {
  const store = newStore();

  assert.ok(!(await call(store.get.bind(store), "missing")));

  await call(store.set.bind(store), "old", { userId: 1, cookie: { expires: later(-1000) } });

  assert.ok(!(await call(store.get.bind(store), "old")));
  store.close();
});

test("destroying a session removes it", async () => {
  const store = newStore();

  await call(store.set.bind(store), "gone", { userId: 2, cookie: { expires: later(60000) } });
  await call(store.destroy.bind(store), "gone");

  assert.ok(!(await call(store.get.bind(store), "gone")));
  store.close();
});

test("touching a session extends its life", async () => {
  const store = newStore();
  const sess = { userId: 3, cookie: { expires: later(200) } };

  await call(store.set.bind(store), "keep", sess);
  await call(store.touch.bind(store), "keep", { cookie: { expires: later(60000) } });
  await sleep(350);

  assert.strictEqual((await call(store.get.bind(store), "keep")).userId, 3);
  store.close();
});

test("cleanup deletes only expired sessions", async () => {
  const store = newStore();

  await call(store.set.bind(store), "dead", { userId: 1, cookie: { expires: later(-1000) } });
  await call(store.set.bind(store), "live", { userId: 2, cookie: { expires: later(60000) } });

  assert.strictEqual(store.cleanup(), 1);
  assert.strictEqual((await call(store.get.bind(store), "live")).userId, 2);
  store.close();
});

test("sessions survive a restart (a new store on the same file)", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "banana-sessions-"));
  const file = path.join(folder, "test.db");

  try {
    const first = new SqliteSessionStore({ filename: file });

    await call(first.set.bind(first), "persist", { userId: 9, cookie: { expires: later(60000) } });
    first.close();

    const second = new SqliteSessionStore({ filename: file });
    const found = await call(second.get.bind(second), "persist");

    assert.strictEqual(found.userId, 9);
    second.close();
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
