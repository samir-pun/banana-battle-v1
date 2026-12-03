


if (!process.env.SESSION_SECRET) {
  throw new Error(
    "SESSION_SECRET is not set. Set a long random value in this service's .env."
  );
}

module.exports = {
  PORT: process.env.PORT || 5002,


  SESSION_SECRET: process.env.SESSION_SECRET,
  SESSION_MAX_AGE: 24 * 60 * 60 * 1000, // 1 day
  IS_PRODUCTION: process.env.NODE_ENV === "production",


  TRUST_PROXY: Number(process.env.TRUST_PROXY) || 0,


  AUTH_WINDOW_MS: Number(process.env.AUTH_WINDOW_MS) || 15 * 60 * 1000,
  AUTH_MAX_ATTEMPTS: Number(process.env.AUTH_MAX_ATTEMPTS) || 10
};