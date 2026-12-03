

const fs = require("fs");
const path = require("path");
const session = require("express-session");
const {
  SESSION_SECRET,
  SESSION_MAX_AGE,
  IS_PRODUCTION
} = require("../config");
const { SqliteSessionStore } = require("./sessionStore");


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
  name: "banana.sid",
  secret: SESSION_SECRET,
  store,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: IS_PRODUCTION,
    maxAge: SESSION_MAX_AGE
  }
});

module.exports = { sessionMiddleware };
