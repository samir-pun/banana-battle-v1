// requireAuth.js - route protection (virtual identity).
// The session now lives in auth-service, so instead of reading
// req.session we forward the browser's cookie to auth-service's
// GET /api/auth/me and let it answer "who is this?".

const { AUTH_URL } = require("../config");

async function requireAuth(req, res, next) {
  try {
    const response = await fetch(`${AUTH_URL}/api/auth/me`, {
      headers: { cookie: req.headers.cookie || "" },
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      return res.status(401).json({ error: "Please log in first." });
    }

    req.user = await response.json(); // { id, username }
    next();
  } catch (error) {
    console.error("Auth service unreachable:", error.message);
    res.status(503).json({ error: "Authentication service unavailable." });
  }
}

module.exports = { requireAuth };
