// auth.client.js - asks auth-service who a login cookie belongs to.
// Replaces the old getUserById(session.userId) lookup, because the
// session and the users now live in auth-service.

const { AUTH_URL } = require("../config");

// Returns { id, username }, or null if the cookie is not a valid login.
// Throws if auth-service cannot be reached.
async function getUserFromCookie(cookie) {
  const response = await fetch(`${AUTH_URL}/api/auth/me`, {
    headers: { cookie: cookie || "" },
    signal: AbortSignal.timeout(5000)
  });

  if (!response.ok) return null;

  return response.json();
}

module.exports = { getUserFromCookie };