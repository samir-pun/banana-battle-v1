// puzzle-service config. Same values as the monolith's config.js,
// trimmed to what this service needs.

module.exports = {
  PORT: process.env.PORT || 5003,
  AUTH_URL: process.env.AUTH_URL || "http://localhost:5002",

  // Shared secret for service-to-service calls (set in .env, never in Git).
  INTERNAL_API_KEY: process.env.INTERNAL_API_KEY || "",

  PUZZLE_LIFETIME: 10 * 60 * 1000,

  // External Banana Game API (https://marcconrad.com/uob/banana/)
  BANANA_API_URL: "https://marcconrad.com/uob/banana/api.php?out=json",
  BANANA_API_TIMEOUT: 10000
};