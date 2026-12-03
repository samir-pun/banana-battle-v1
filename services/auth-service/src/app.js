// auth-service app: JSON parsing, sessions and the auth routes.
// Routes are the same as the monolith's: /api/auth/register, /login,
// /logout and /me. /me is also what the other services call to find out
// who a cookie belongs to.

const express = require("express");
const { TRUST_PROXY } = require("./config");
const { sessionMiddleware } = require("./middleware/session");
const authRoutes = require("./routes/auth.routes");

const app = express();
app.disable("x-powered-by");

if (TRUST_PROXY > 0) {
  app.set("trust proxy", TRUST_PROXY);
}

app.use(express.json({ limit: "10kb" }));
app.use(sessionMiddleware);

app.use("/api/auth", authRoutes);

module.exports = app;