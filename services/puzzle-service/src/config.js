// puzzle-service config.

module.exports = {
  PORT: process.env.PORT || 5003,

  // External Banana Game API (https://marcconrad.com/uob/banana/)
  BANANA_API_URL: "https://marcconrad.com/uob/banana/api.php?out=json",
  BANANA_API_TIMEOUT: 10000,

  // Only puzzle images from these hosts are accepted (see banana.service.js).
  BANANA_IMAGE_HOSTS: (
    process.env.BANANA_IMAGE_HOSTS || "www.sanfoh.com,marcconrad.com,www.marcconrad.com"
  )
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean),

  // Shared secret: only game-service knows it.
  INTERNAL_API_KEY: process.env.INTERNAL_API_KEY
};