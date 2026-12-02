// puzzle-service entry point.
// Public API (through the gateway):   /api/puzzle, /api/puzzle/check
// Internal API (service-to-service):  /internal/round-puzzle
//   The gateway does not proxy /internal, so browsers cannot reach it.
//   game-service calls it to get a puzzle WITH its answer for a game round.

const express = require("express");
const { PORT } = require("./config");
const { requireAuth } = require("./middleware/requireAuth");
const puzzleRoutes = require("./routes/puzzle.routes");
const { fetchRoundPuzzle } = require("./services/puzzle.service");

const app = express();

app.use(express.json({ limit: "10kb" }));

app.use("/api/puzzle", requireAuth, puzzleRoutes);

app.get("/internal/round-puzzle", async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json(await fetchRoundPuzzle()); // { image, answer }
  } catch (error) {
    console.error("Round puzzle error:", error.message);
    res.status(502).json({ error: "Could not load a banana puzzle." });
  }
});

app.listen(PORT, () => {
  console.log(`Puzzle service running at http://localhost:${PORT}`);
});