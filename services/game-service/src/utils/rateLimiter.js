// rateLimiter.js - sliding-window limiter: at most `max` actions per
// `windowMs` for each key (here the key is the user id).

function createRateLimiter({ windowMs, max }) {
  const hits = new Map(); // key -> timestamps of recent actions

  function allow(key, now = Date.now()) {
    const recent = (hits.get(key) || []).filter((time) => now - time < windowMs);

    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }

    recent.push(now);
    hits.set(key, recent);
    return true;
  }

  // Forget keys with no recent activity so the map cannot grow forever.
  const sweeper = setInterval(() => {
    const now = Date.now();

    for (const [key, times] of hits) {
      if (times.every((time) => now - time >= windowMs)) hits.delete(key);
    }
  }, windowMs);
  sweeper.unref(); // never keeps the process alive on its own

  return { allow };
}

module.exports = { createRateLimiter };