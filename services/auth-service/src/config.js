// auth-service config. Same values as the monolith's config.js,
// trimmed to what this service needs.

if (!process.env.SESSION_SECRET) {
  throw new Error(
    "SESSION_SECRET is not set. Set a long random value in this service's .env."
  );
}

module.exports = {
  PORT: process.env.PORT || 5002,

  // Login sessions
  SESSION_SECRET: process.env.SESSION_SECRET,
  SESSION_MAX_AGE: 24 * 60 * 60 * 1000, // 1 day
  IS_PRODUCTION: process.env.NODE_ENV === "production",

  // Number of proxies in front of this service (the gateway = 1).
  TRUST_PROXY: Number(process.env.TRUST_PROXY) || 0,

  // Rate limit for login and register
  AUTH_WINDOW_MS: Number(process.env.AUTH_WINDOW_MS) || 15 * 60 * 1000,
  AUTH_MAX_ATTEMPTS: Number(process.env.AUTH_MAX_ATTEMPTS) || 10
};