/**
 * Assertions for middleware document Cache-Control gating.
 * Run: npx tsx scripts/test-middleware-cache.mjs
 */
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  DOCUMENT_CACHE_CONTROL,
  shouldStampDocumentCacheControl,
} from "../src/lib/middleware-cache.ts";
import { middleware } from "../src/middleware.ts";

assert.equal(shouldStampDocumentCacheControl("/", "GET"), true);
assert.equal(shouldStampDocumentCacheControl("/companies/acme/", "GET"), true);
assert.equal(shouldStampDocumentCacheControl("/cities/detroit/", "HEAD"), true);
assert.equal(shouldStampDocumentCacheControl("/for-companies/", "POST"), false);

assert.equal(shouldStampDocumentCacheControl("/api/", "GET"), false);
assert.equal(shouldStampDocumentCacheControl("/api", "GET"), false);
assert.equal(
  shouldStampDocumentCacheControl("/api/badge/acme-doors/go/", "GET"),
  false,
  "badge click redirect must not get document CDN cache",
);
assert.equal(
  shouldStampDocumentCacheControl("/api/badge/acme-doors/", "GET"),
  false,
  "badge SVG must keep route Cache-Control",
);
assert.equal(
  shouldStampDocumentCacheControl("/api/stats/badge/", "GET"),
  false,
);
assert.equal(
  shouldStampDocumentCacheControl("/api/stats/claim-funnel/", "HEAD"),
  false,
);

function apexRequest(path) {
  return new NextRequest(`https://michigangaragepros.com${path}`, {
    method: "GET",
    headers: {
      host: "michigangaragepros.com",
      "x-forwarded-proto": "https",
    },
  });
}

// Apex HTML still gets the document CDN stamp.
const htmlRes = middleware(apexRequest("/companies/acme-doors/"));
assert.equal(htmlRes.headers.get("cache-control"), DOCUMENT_CACHE_CONTROL);

// Apex /go/ must NOT get the document stamp (route no-store must survive).
const goRes = middleware(apexRequest("/api/badge/acme-doors/go/"));
assert.equal(
  goRes.headers.get("cache-control"),
  null,
  "middleware must leave Cache-Control unset for badge /go/",
);
assert.ok(goRes.headers.get("strict-transport-security"));

// Badge SVG API likewise keeps its own Cache-Control.
const svgRes = middleware(apexRequest("/api/badge/acme-doors/"));
assert.equal(svgRes.headers.get("cache-control"), null);

console.log("test-middleware-cache: ok");
