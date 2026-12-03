


const { PUZZLE_URL, INTERNAL_API_KEY } = require("../config");

async function fetchRoundPuzzle() {
  const response = await fetch(`${PUZZLE_URL}/internal/round-puzzle`, {
    headers: { "X-Internal-Key": INTERNAL_API_KEY },
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`Puzzle service returned status ${response.status}`);
  }

  const data = await response.json();

  if (typeof data.image !== "string" || typeof data.answer !== "string") {
    throw new Error("Invalid response from puzzle service");
  }

  return data;
}

module.exports = { fetchRoundPuzzle };