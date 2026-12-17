function createRateLimiter({ limit, windowMs, now = Date.now }) {
  const hitsByKey = new Map();

  return {
    consume(key) {
      const current = now();
      const recent = (hitsByKey.get(key) || []).filter((time) => current - time < windowMs);
      const allowed = recent.length < limit;
      if (allowed) recent.push(current);
      hitsByKey.set(key, recent);
      return allowed;
    },
  };
}

module.exports = { createRateLimiter };
