

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();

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


  const sweeper = setInterval(() => {
    const now = Date.now();

    for (const [key, times] of hits) {
      if (times.every((time) => now - time >= windowMs)) hits.delete(key);
    }
  }, windowMs);
  sweeper.unref();

  return { allow };
}

module.exports = { createRateLimiter };