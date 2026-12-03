// banana.service.js - the ONLY file that talks to the external Banana Game API
// (https://marcconrad.com/uob/banana/). Interoperability: a REST call over
// HTTP(S) that returns JSON. Nothing from outside is trusted: the response
// shape is validated and the image URL must be https and on an allowed host.
// Code generated with AI assistance (Claude, Anthropic), then reviewed
// and moved into this module by me.

const {
  BANANA_API_URL,
  BANANA_API_TIMEOUT,
  BANANA_IMAGE_HOSTS
} = require("../config");

// Is this a plain https URL on one of the Banana hosts?
function isTrustedImageUrl(value) {
  let url;

  try {
    url = new URL(value);
  } catch (error) {
    return false;
  }

  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    BANANA_IMAGE_HOSTS.includes(url.hostname)
  );
}

// Fetch one puzzle from the Banana API and validate its shape.
// Returns { question, solution } where question is the image URL.
async function fetchBananaPuzzle() {
  const response = await fetch(BANANA_API_URL, {
    signal: AbortSignal.timeout(BANANA_API_TIMEOUT)
  });

  if (!response.ok) {
    throw new Error(`Banana API returned status ${response.status}`);
  }

  const data = await response.json();

  if (
    typeof data.question !== "string" ||
    !data.question.trim() ||
    data.solution === undefined ||
    data.solution === null
  ) {
    throw new Error("Invalid response from Banana Game API");
  }

  if (!isTrustedImageUrl(data.question)) {
    throw new Error("Puzzle image URL is not from a trusted host");
  }

  return data;
}

module.exports = { fetchBananaPuzzle, isTrustedImageUrl };
