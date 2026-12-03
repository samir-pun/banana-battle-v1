

const {
  BANANA_API_URL,
  BANANA_API_TIMEOUT,
  BANANA_IMAGE_HOSTS
} = require("../config");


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
