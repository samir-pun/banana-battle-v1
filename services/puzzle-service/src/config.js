

module.exports = {
  PORT: process.env.PORT || 5003,


  BANANA_API_URL: "https://marcconrad.com/uob/banana/api.php?out=json",
  BANANA_API_TIMEOUT: 10000,


  BANANA_IMAGE_HOSTS: (
    process.env.BANANA_IMAGE_HOSTS || "www.sanfoh.com,marcconrad.com,www.marcconrad.com"
  )
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean),


  INTERNAL_API_KEY: process.env.INTERNAL_API_KEY
};