// session.js - login sessions (virtual identity).
// The browser only holds a random session ID in a cookie; the session data
// is kept in the SQLite database (see sessionStore.js), so it survives a
// server restart. Exported separately so Socket.IO can share it.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const fs = require("fs");
const path = require("path");
const session = require("express-session");
const {
  SESSION_SECRET,
  SESSION_MAX_AGE,
  IS_PRODUCTION
} = require("../config");
const { SqliteSessionStore } = require("./sessionStore");

// The same database file as the user accounts (see user.service.js).
const DATABASE_PATH =
  process.env.DATABASE_PATH ||
  path.join(__dirname, "..", "..", "data", "banana.db");

if (DATABASE_PATH !== ":memory:") {
  fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });
}

const store = new SqliteSessionStore({
  filename: DATABASE_PATH,
  ttlMs: SESSION_MAX_AGE
});

const sessionMiddleware = session({
  name: "banana.sid",              // custom name, hides the default "connect.sid"
  secret: SESSION_SECRET,          // signs the cookie so it cannot be forged
  store,                           // sessions live in SQLite, not in memory
  resave: false,                   // do not re-save unchanged sessions
  saveUninitialized: false,        // no cookie for visitors who never log in
  cookie: {
    httpOnly: true,                // JavaScript in the page cannot read the cookie
    sameSite: "lax",               // not sent on most cross-site requests (CSRF defence)
    secure: IS_PRODUCTION,         // HTTPS only when deployed
    maxAge: SESSION_MAX_AGE        // expires after 1 day
  }
});

module.exports = { sessionMiddleware };
