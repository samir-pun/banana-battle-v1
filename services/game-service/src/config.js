// game-service config. Same values as the monolith's config.js,
// trimmed to what this service needs.

module.exports = {
  PORT: process.env.PORT || 5004,
  AUTH_URL: process.env.AUTH_URL || "http://localhost:5002",
  PUZZLE_URL: process.env.PUZZLE_URL || "http://localhost:5003",

  // Shared secret for service-to-service calls (set in .env, never in Git).
  INTERNAL_API_KEY: process.env.INTERNAL_API_KEY || "",

  MAX_PLAYERS_PER_ROOM: 8,
  MAX_NICKNAME_LENGTH: 20,
  AVATAR_FEATURES: ["color", "eyes", "mouth"],

  // Multiplayer game rules (timing values can be overridden for tests).
  ROUNDS_PER_GAME: Number(process.env.ROUNDS_PER_GAME) || 5,
  ROUND_DURATION_MS: Number(process.env.ROUND_DURATION_MS) || 30 * 1000,
  ROUND_GAP_MS: Number(process.env.ROUND_GAP_MS) || 5 * 1000,
  LIVES_PER_ROUND: 2,
  MAX_POINTS_PER_ROUND: 100,
  MIN_POINTS_PER_ROUND: 10,
    // Abuse limits
  MAX_ROOMS: Number(process.env.MAX_ROOMS) || 100,
  ROOM_ACTION_WINDOW_MS: 60 * 1000,
  ROOM_ACTIONS_PER_WINDOW: Number(process.env.ROOM_ACTIONS_PER_WINDOW) || 10, // create + join
  START_GAME_PER_WINDOW: Number(process.env.START_GAME_PER_WINDOW) || 5,

  // Logged-in check for open sockets
  SOCKET_REVALIDATE_MS: Number(process.env.SOCKET_REVALIDATE_MS) || 30 * 1000,
  SOCKET_MAX_LIFETIME_MS: 24 * 60 * 60 * 1000 // same as the session lifetime









};