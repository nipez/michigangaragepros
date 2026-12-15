/**
 * Document CDN Cache-Control applied by middleware for HTML routes.
 * Must NOT be stamped onto /api/* — route handlers set their own caching
 * (badge SVG max-age, badge /go/ no-store, beacons, media). Middleware
 * response headers win over the route on OpenNext/Workers, so a blanket
 * stamp would edge-cache tracking redirects and undercount badge clicks.
 */
export const DOCUMENT_CACHE_CONTROL =
  "public, max-age=0, s-maxage=600, stale-while-revalidate=86400";

/** True when middleware should apply DOCUMENT_CACHE_CONTROL. */
export function shouldStampDocumentCacheControl(
  pathname: string,
  method: string,
): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  // API routes own Cache-Control (beacons, media, badge SVG, /go/ redirects).
  if (path === "/api" || path.startsWith("/api/")) return false;
  // Private homeowner tracker — page/API set private, no-store.
  if (path === "/request" || path.startsWith("/request/")) return false;
  // Admin HTML is cookie-gated — never edge-cache.
  if (path === "/admin" || path.startsWith("/admin/")) return false;
  return true;
}

/** Private tracker / admin HTML should get private no-store + noindex from middleware. */
export function shouldStampPrivateNoStore(
  pathname: string,
  method: string,
): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (path === "/request" || path.startsWith("/request/")) return true;
  if (path === "/admin" || path.startsWith("/admin/")) return true;
  return false;
}
