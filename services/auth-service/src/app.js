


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