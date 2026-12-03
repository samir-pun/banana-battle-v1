


const fs = require("fs");
const path = require("path");
const bcrypt = require("bcrypt");
const Database = require("better-sqlite3");
const {
  weakPasswordReason,
  passwordStructureProblem,
  PASSWORD_MIN,
  PASSWORD_MAX
} = require("../utils/passwordRules");


const BCRYPT_ROUNDS = 12;


const DATABASE_PATH =
  process.env.DATABASE_PATH ||
  path.join(__dirname, "..", "..", "data", "banana.db");

if (DATABASE_PATH !== ":memory:") {
  fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });
}

const db = new Database(DATABASE_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);



const insertUser = db.prepare(
  "INSERT INTO users (username, password_hash) VALUES (?, ?)"
);
const selectByUsername = db.prepare(
  "SELECT id, username, password_hash FROM users WHERE username = ?"
);
const selectById = db.prepare(
  "SELECT id, username FROM users WHERE id = ?"
);


const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function validateCredentials(username, password) {
  if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    throw fail(
      "INVALID_INPUT",
      "Username must be 3-20 characters: letters, numbers or underscore."
    );
  }


  if (
    typeof password !== "string" ||
    password.length < PASSWORD_MIN ||
    password.length > PASSWORD_MAX
  ) {
    throw fail("INVALID_INPUT", `Password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters long.`);
  }

  const structure = passwordStructureProblem(password);

  if (structure) {
    throw fail("INVALID_INPUT", structure);
  }

  const weak = weakPasswordReason(username, password);

  if (weak) {
    throw fail("INVALID_INPUT", weak);
  }
}



async function createUser(username, password) {
  validateCredentials(username, password);

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const info = insertUser.run(username, passwordHash);
    return { id: Number(info.lastInsertRowid), username };
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw fail("USERNAME_TAKEN", "That username is already taken.");
    }
    throw error;
  }
}



async function verifyUser(username, password) {
  if (typeof username !== "string" || typeof password !== "string") {
    return null;
  }

  const user = selectByUsername.get(username);
  const hash = user ? user.password_hash : DUMMY_HASH;
  const passwordMatches = await bcrypt.compare(password, hash);

  return user && passwordMatches
    ? { id: user.id, username: user.username }
    : null;
}

function getUserById(id) {
  return selectById.get(id) || null;
}

module.exports = { createUser, verifyUser, getUserById };