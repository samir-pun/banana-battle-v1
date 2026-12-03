// internalKey.js - protects the internal routes of the puzzle service.
// Only callers that know the shared secret (the game service) get through.
// The comparison is constant-time, so response timing does not reveal how
// many characters were right.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const crypto = require("crypto");
const { INTERNAL_API_KEY } = require("../config");

function sameKey(a, b) {
  const hash = (value) => crypto.createHash("sha256").update(String(value)).digest();

  return crypto.timingSafeEqual(hash(a), hash(b));
}

function requireInternalKey(req, res, next) {
  const given = req.get("X-Internal-Key") || "";

  if (!INTERNAL_API_KEY || !sameKey(given, INTERNAL_API_KEY)) {
    return res.status(401).json({ error: "Missing or wrong internal key." });
  }

  next();
}

module.exports = { requireInternalKey };
