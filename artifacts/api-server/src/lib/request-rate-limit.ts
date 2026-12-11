type WindowEntry = { count: number; resetAt: number };
const windows = new Map<string, WindowEntry>();
const MAX_KEYS = 20_000;

export function consumeRequestRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const existing = windows.get(key);
  if (!existing || existing.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  existing.count += 1;
  if (windows.size > MAX_KEYS) {
    for (const [storedKey, entry] of windows) {
      if (entry.resetAt <= now) windows.delete(storedKey);
    }
    if (windows.size > MAX_KEYS) windows.delete(windows.keys().next().value!);
  }
  return existing.count <= limit;
}
