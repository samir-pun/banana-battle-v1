// puzzle.service.js - a puzzle for a multiplayer round. The answer is handed
// to the caller (game-service), which keeps it inside the room on the server
// and never sends it to browsers.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const { fetchBananaPuzzle } = require("./banana.service");

async function fetchRoundPuzzle() {
  const data = await fetchBananaPuzzle();

  return { image: data.question, answer: String(data.solution).trim() };
}

module.exports = { fetchRoundPuzzle };