// puzzle-service entry point. It has no public API any more: its only
// endpoint is internal, protected by a shared secret (see
// middleware/internalKey.js), and the gateway does not forward to it.
// game-service calls it to get a puzzle WITH its answer.
// Code generated with AI assistance (Claude, Anthropic), then reviewed by me.

const express = require("express");
const { PORT, INTERNAL_API_KEY } = require("./config");
const { requireInternalKey } = require("./middleware/internalKey");
const { fetchRoundPuzzle } = require("./services/puzzle.service");

if (!INTERNAL_API_KEY) {
  throw new Error("INTERNAL_API_KEY is not set. Add it to this service's .env file.");
}

const app = express();

app.disable("x-powered-by");

app.get("/internal/round-puzzle", requireInternalKey, async (req, res) => {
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