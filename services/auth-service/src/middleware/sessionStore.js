// sessionStore.js - keeps login sessions in SQLite instead of memory, so a
// server restart no longer logs everyone out (virtual identity).
// The cookie still holds only a random ID; the session data lives in the
// "sessions" table with an expiry time, and expired rows are deleted
// regularly. For several servers a shared store such as Redis would be
// needed instead.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const session = require("express-session");
const Database = require("better-sqlite3");

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

class SqliteSessionStore extends session.Store {
  constructor({
    filename,
    ttlMs = DEFAULT_TTL_MS,
    cleanupIntervalMs = 15 * 60 * 1000
  } = {}) {
    super();

    this.ttlMs = ttlMs;
    this.db = new Database(filename);

    // WAL mode lets the accounts connection and this one share the file.
    this.db.pragma("journal_mode = WAL");

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        expires INTEGER NOT NULL
      )
    `);

    this.selectOne = this.db.prepare(
      "SELECT data FROM sessions WHERE sid = ? AND expires > ?"
    );
    this.upsert = this.db.prepare(
      "INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?) " +
        "ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expires = excluded.expires"
    );
    this.remove = this.db.prepare("DELETE FROM sessions WHERE sid = ?");
    this.extend = this.db.prepare("UPDATE sessions SET expires = ? WHERE sid = ?");
    this.removeExpired = this.db.prepare("DELETE FROM sessions WHERE expires <= ?");

    this.timer = setInterval(() => this.cleanup(), cleanupIntervalMs);
    this.timer.unref(); // never keeps the process alive on its own
  }

  // When the session expires: the cookie's expiry, or now plus the default.
  expiresAt(sess) {
    const raw = sess && sess.cookie && sess.cookie.expires;
    const time = raw ? new Date(raw).getTime() : NaN;

    return Number.isFinite(time) ? time : Date.now() + this.ttlMs;
  }

  // Runs the work and reports to the callback, without calling it twice.
  finish(callback, work) {
    let result;

    try {
      result = work();
    } catch (error) {
      if (callback) callback(error);
      return;
    }

    if (callback) callback(null, result);
  }

  get(sid, callback) {
    this.finish(callback, () => {
      const row = this.selectOne.get(sid, Date.now());

      if (!row) return null;

      try {
        return JSON.parse(row.data);
      } catch (error) {
        return null; // a damaged row counts as "no session"
      }
    });
  }

  set(sid, sess, callback) {
    this.finish(callback, () => {
      this.upsert.run(sid, JSON.stringify(sess), this.expiresAt(sess));
    });
  }

  destroy(sid, callback) {
    this.finish(callback, () => {
      this.remove.run(sid);
    });
  }

  // Called on each request, so an active session does not expire.
  touch(sid, sess, callback) {
    this.finish(callback, () => {
      this.extend.run(this.expiresAt(sess), sid);
    });
  }

  // Deletes expired sessions and returns how many were removed.
  cleanup() {
    return this.removeExpired.run(Date.now()).changes;
  }

  close() {
    clearInterval(this.timer);
    this.db.close();
  }
}

module.exports = { SqliteSessionStore };
