/**
 * Lead photo helpers: validation, key shape, access control, token parse,
 * EXIF strip, rate limit, and no-photo / cross-company deny paths.
 *
 * Run: npx tsx scripts/test-lead-photos.mjs
 */
import assert from "node:assert/strict";
import {
  authorizeLeadPhotoAccess,
  buildLeadPhotoKey,
  canCompanyViewLeadPhoto,
  consumeLeadPhotoRateLimit,
  isValidLeadPhotoKey,
  isValidLeadPhotoTokenFormat,
  LEAD_PHOTO_MAX_BYTES,
  LEAD_PHOTO_MAX_COUNT,
  LEAD_PHOTO_RETENTION_DAYS,
  leadPhotoPath,
  leadPhotoUrl,
  parseLeadPhotoTokens,
  resetLeadPhotoRateLimitForTests,
  stripJpegExif,
  validateLeadPhotoUpload,
} from "../src/lib/lead-photos.ts";

assert.equal(LEAD_PHOTO_MAX_COUNT, 3);
assert.equal(LEAD_PHOTO_MAX_BYTES, 2 * 1024 * 1024);
assert.equal(LEAD_PHOTO_RETENTION_DAYS, 180);

// --- Keys ---
const key = buildLeadPhotoKey("jpg");
assert.match(key, /^leads\/[a-f0-9]{32}\.jpg$/);
assert.equal(isValidLeadPhotoKey(key), true);
assert.equal(isValidLeadPhotoKey("companies/x/logo-aaaaaaaaaaaaaaaa.png"), false);
assert.equal(isValidLeadPhotoKey("leads/../etc/passwd"), false);
assert.equal(isValidLeadPhotoKey("leads/short.jpg"), false);
assert.equal(leadPhotoPath(9), "/api/leads/photos/9/");
assert.match(
  leadPhotoUrl(9, "a".repeat(64)),
  /^https:\/\/michigangaragepros\.com\/api\/leads\/photos\/9\/\?t=/,
);

// --- Tokens ---
assert.equal(isValidLeadPhotoTokenFormat("a".repeat(64)), true);
assert.equal(isValidLeadPhotoTokenFormat("g".repeat(64)), false);
assert.equal(isValidLeadPhotoTokenFormat("short"), false);

const emptyTokens = parseLeadPhotoTokens(undefined);
assert.deepEqual(emptyTokens, []);
assert.deepEqual(parseLeadPhotoTokens(null), []);
assert.deepEqual(parseLeadPhotoTokens([]), []);

const tok = "ab".repeat(32);
const parsed = parseLeadPhotoTokens([tok, tok.toUpperCase()]);
assert.ok(Array.isArray(parsed));
assert.equal(parsed.length, 1);

assert.ok("error" in parseLeadPhotoTokens("nope"));
assert.ok("error" in parseLeadPhotoTokens([1, 2]));
assert.ok("error" in parseLeadPhotoTokens(["short"]));
assert.ok(
  "error" in
    parseLeadPhotoTokens([
      "a".repeat(64),
      "b".repeat(64),
      "c".repeat(64),
      "d".repeat(64),
    ]),
);

// --- Tiny PNG 120×120 ---
function pngWithSize(width, height) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdrLen = [0, 0, 0, 13];
  const ihdrType = [0x49, 0x48, 0x44, 0x52];
  const dims = new Uint8Array(8);
  const view = new DataView(dims.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  const ihdrData = [...dims, 8, 2, 0, 0, 0];
  const crc = [0, 0, 0, 0];
  const iend = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  return new Uint8Array([
    ...signature,
    ...ihdrLen,
    ...ihdrType,
    ...ihdrData,
    ...crc,
    ...iend,
  ]);
}

const png = pngWithSize(200, 150);
const ok = validateLeadPhotoUpload({
  declaredMime: "image/png",
  bytes: png,
});
assert.ok("meta" in ok);
assert.equal(ok.meta.ext, "png");

const heic = validateLeadPhotoUpload({
  declaredMime: "image/heic",
  bytes: png,
});
assert.ok("error" in heic);
assert.match(heic.error, /HEIC/i);

const bad = validateLeadPhotoUpload({
  declaredMime: "image/png",
  bytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
});
assert.ok("error" in bad);

const mismatch = validateLeadPhotoUpload({
  declaredMime: "image/jpeg",
  bytes: png,
});
assert.ok("error" in mismatch);

const tooBig = validateLeadPhotoUpload({
  declaredMime: "image/png",
  bytes: new Uint8Array(LEAD_PHOTO_MAX_BYTES + 1),
});
assert.ok("error" in tooBig);

const tiny = validateLeadPhotoUpload({
  declaredMime: "image/png",
  bytes: pngWithSize(50, 50),
});
assert.ok("error" in tiny);

// --- JPEG EXIF strip (synthetic APP1 between SOI and SOS) ---
const jpegWithExif = new Uint8Array([
  0xff, 0xd8, // SOI
  // APP1 length=6 → 4 payload bytes ("Exif")
  0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66,
  0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, // SOS
  0x00, 0x01, 0x02, 0x03,
  0xff, 0xd9,
]);
const stripped = stripJpegExif(jpegWithExif);
assert.equal(stripped[0], 0xff);
assert.equal(stripped[1], 0xd8);
// APP1 marker removed — next marker should be SOS (0xda)
assert.equal(stripped[2], 0xff);
assert.equal(stripped[3], 0xda);
assert.ok(stripped.length < jpegWithExif.length);

// PNG strip is a no-op
assert.equal(stripJpegExif(png), png);

// --- Access control (pure) ---
assert.equal(
  canCompanyViewLeadPhoto({
    photoLeadId: 10,
    routedCompanySlug: "alpha-doors",
    requesterCompanySlug: "alpha-doors",
  }),
  true,
);
assert.equal(
  canCompanyViewLeadPhoto({
    photoLeadId: 10,
    routedCompanySlug: "alpha-doors",
    requesterCompanySlug: "beta-garage",
  }),
  false,
);
assert.equal(
  canCompanyViewLeadPhoto({
    photoLeadId: null,
    routedCompanySlug: "alpha-doors",
    requesterCompanySlug: "alpha-doors",
  }),
  false,
);

const photoRow = {
  id: 1,
  lead_id: 55,
  object_key: key,
  content_type: "image/jpeg",
  byte_size: 100,
  width: 200,
  height: 150,
  access_token: "c".repeat(64),
  upload_token: "d".repeat(64),
  sort_order: 0,
  created_at: "2026-01-01",
  attached_at: "2026-01-01",
};

const fakeDb = {
  prepare() {
    return {
      bind() {
        return this;
      },
      async first() {
        return null;
      },
    };
  },
};

// Unauthenticated denied
const denied = await authorizeLeadPhotoAccess(fakeDb, photoRow, {});
assert.equal(denied.ok, false);
assert.equal(denied.status, 401);

// Wrong access token denied (fail closed)
const wrongT = await authorizeLeadPhotoAccess(fakeDb, photoRow, {
  accessToken: "e".repeat(64),
});
assert.equal(wrongT.ok, false);
assert.equal(wrongT.status, 403);

// Correct access token
const okT = await authorizeLeadPhotoAccess(fakeDb, photoRow, {
  accessToken: "c".repeat(64),
});
assert.equal(okT.ok, true);
assert.equal(okT.via, "access");

// Admin authorized
const adminOk = await authorizeLeadPhotoAccess(fakeDb, photoRow, {
  adminAuthorized: true,
});
assert.equal(adminOk.ok, true);
assert.equal(adminOk.via, "admin");

// Cross-company manage deny (companyWasRoutedLead returns null via fakeDb)
const manageDeny = await authorizeLeadPhotoAccess(fakeDb, photoRow, {
  manageToken: "f".repeat(64),
  manageCompanySlug: "beta-garage",
});
assert.equal(manageDeny.ok, false);
assert.equal(manageDeny.status, 403);

// Staging photo (no lead) + manage → 404
const staging = { ...photoRow, lead_id: null };
const stagingDeny = await authorizeLeadPhotoAccess(fakeDb, staging, {
  manageToken: "f".repeat(64),
  manageCompanySlug: "alpha-doors",
});
assert.equal(stagingDeny.ok, false);
assert.equal(stagingDeny.status, 404);

// --- Rate limit ---
resetLeadPhotoRateLimitForTests();
assert.equal(consumeLeadPhotoRateLimit("ip:test", 1_000, 60_000, 2), false);
assert.equal(consumeLeadPhotoRateLimit("ip:test", 1_100, 60_000, 2), false);
assert.equal(consumeLeadPhotoRateLimit("ip:test", 1_200, 60_000, 2), true);

console.log("test-lead-photos: ok");
