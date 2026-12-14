/**
 * Best-effort, in-memory, per-IP rate limit for the public form endpoints.
 *
 * Each serverless instance keeps its own counters, so this slows down a
 * single client hammering one warm instance but is not a global guarantee.
 * Vercel Firewall rate limiting (configured in the dashboard) is the stronger
 * control; this is a code-level backstop that needs no dependency or service.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_TRACKED = 5000;

/** The client IP as reported by the platform proxy, or "" when unknown. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() ?? "";
}

/**
 * Returns true when this request should be refused. Requests with no known IP
 * are never limited, so a missing header cannot lock out every visitor.
 */
export function rateLimited(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number
): boolean {
  const ip = clientIp(request);
  if (!ip) return false;

  const now = Date.now();
  if (buckets.size > MAX_TRACKED) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
    // Still full of live entries: start over rather than grow without bound.
    if (buckets.size > MAX_TRACKED) buckets.clear();
  }

  const key = `${scope}:${ip}`;
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}
