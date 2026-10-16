// Simple fixed-window in-memory limiter. For multi-instance deploys swap the Map for Redis INCR+EXPIRE.
const hits = new Map<string, { n: number; reset: number }>();

export function rateLimit(key: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  h.n++;
  return h.n <= limit;
}
