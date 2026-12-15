import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  DOCUMENT_CACHE_CONTROL,
  shouldStampDocumentCacheControl,
  shouldStampPrivateNoStore,
} from "@/lib/middleware-cache";

const APEX_HOST = "michigangaragepros.com";

/**
 * Canonical host + HTTPS redirects for the production custom domain.
 * Skips workers.dev / preview hosts so OpenNext custom domains and
 * Cloudflare preview URLs keep working — but stamps X-Robots-Tag on
 * *.workers.dev so only the apex gets indexed.
 *
 * Uses x-forwarded-proto (set by Cloudflare) so we do not loop when
 * the Worker already sees an https:// URL for HTTP origin traffic.
 */
export function middleware(request: NextRequest) {
  const hostHeader = request.headers.get("host") ?? "";
  const host = hostHeader.split(":")[0]?.toLowerCase() ?? "";

  // Platform / local hosts: no apex redirect, but noindex workers.dev.
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".workers.dev") ||
    host.endsWith(".pages.dev") ||
    host.endsWith(".cloudflare.com") ||
    host.includes("127.0.0.1")
  ) {
    const response = NextResponse.next();
    if (host.endsWith(".workers.dev")) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  }

  const isOurDomain =
    host === APEX_HOST ||
    host === `www.${APEX_HOST}` ||
    host.endsWith(`.${APEX_HOST}`);

  if (!isOurDomain) {
    return NextResponse.next();
  }

  const forwardedProto = (
    request.headers.get("x-forwarded-proto") ??
    request.nextUrl.protocol.replace(":", "")
  ).toLowerCase();

  const needsHttps = forwardedProto === "http";
  const needsApex = host === `www.${APEX_HOST}`;

  if (needsHttps || needsApex) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.hostname = APEX_HOST;
    url.port = "";
    const redirect = NextResponse.redirect(url, 301);
    // HSTS on the redirect response so browsers remember HTTPS.
    redirect.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
    return redirect;
  }

  // Document responses: short CDN cache so SEO deploys are not trapped for a year.
  // Static assets under /_next/ and public files are not matched below.
  // /api/* and /admin/* are excluded — see shouldStampDocumentCacheControl /
  // shouldStampPrivateNoStore.
  const response = NextResponse.next();
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains; preload",
  );
  if (
    shouldStampPrivateNoStore(request.nextUrl.pathname, request.method)
  ) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  } else if (
    shouldStampDocumentCacheControl(
      request.nextUrl.pathname,
      request.method,
    )
  ) {
    response.headers.set("Cache-Control", DOCUMENT_CACHE_CONTROL);
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Run on HTML routes + sitemap/robots. Skip Next internals and
     * common static file extensions so asset caching stays aggressive.
     * Exclude .txt so IndexNow key files are never trailing-slash
     * redirected or Cache-Control stamped by this middleware.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt)$).*)",
  ],
};
