


const { AUTH_URL } = require("../config");


async function getUserFromCookie(cookie) {
  const response = await fetch(`${AUTH_URL}/api/auth/me`, {
    headers: { cookie: cookie || "" },
    signal: AbortSignal.timeout(5000)
  });

  if (!response.ok) return null;

  return response.json();
}

module.exports = { getUserFromCookie };