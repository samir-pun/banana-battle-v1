

const rateLimit = require("express-rate-limit");
const { AUTH_WINDOW_MS, AUTH_MAX_ATTEMPTS } = require("../config");

function createLimiter(options = {}) {
  return rateLimit({
    windowMs: AUTH_WINDOW_MS,
    limit: AUTH_MAX_ATTEMPTS,
    standardHeaders: "draft-7", // tells clients how many attempts are left
    legacyHeaders: false,
    message: {
      error: "Too many attempts. Please wait a few minutes and try again."
    },
    ...options
  });
}


const loginLimiter = createLimiter({ skipSuccessfulRequests: true });


const registerLimiter = createLimiter();

module.exports = { loginLimiter, registerLimiter };