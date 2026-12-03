// auth-service entry point.

const app = require("./app");
const { PORT } = require("./config");

app.listen(PORT, () => {
  console.log(`Auth service running at http://localhost:${PORT}`);
});