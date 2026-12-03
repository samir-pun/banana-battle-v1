// puzzle-service entry point.
// Public API (through the gateway):   /api/puzzle, /api/puzzle/check
// Internal API (service-to-service):  /internal/round-puzzle
//   The gateway does not proxy /internal, so browsers cannot reach it.
//   game-service calls it to get a puzzle WITH its answer for a game round.

const express = require("express");
const { PORT, INTERNAL_API_KEY } = require("./config");
const { requireAuth } = require("./middleware/requireAuth");
const { requireInternalKey } = require("./middleware/internalKey");
const puzzleRoutes = require("./routes/puzzle.routes");
const { fetchRoundPuzzle } = require("./services/puzzle.service");

// The internal routes are useless without the shared key, so refuse to start.
if (!INTERNAL_API_KEY) {
  console.error("INTERNAL_API_KEY is not set in services/puzzle-service/.env");
  process.exit(1);
}

const app = express();

app.disable("x-powered-by");

app.use(express.json({ limit: "10kb" }));

app.use("/api/puzzle", requireAuth, puzzleRoutes);

app.get("/internal/round-puzzle", requireInternalKey, async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json(await fetchRoundPuzzle()); // { image, answer }
  } catch (error) {
    console.error("Round puzzle error:", error.message);
    res.status(502).json({ error: "Could not load a banana puzzle." });
  }
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Puzzle service running at http://localhost:${PORT}`);
});