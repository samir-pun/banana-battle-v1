




const { fetchBananaPuzzle } = require("./banana.service");

async function fetchRoundPuzzle() {
  const data = await fetchBananaPuzzle();

  return { image: data.question, answer: String(data.solution).trim() };
}

module.exports = { fetchRoundPuzzle };