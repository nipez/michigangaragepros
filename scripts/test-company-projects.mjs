/**
 * Assertions for company recent-projects helpers.
 * Run: npx tsx scripts/test-company-projects.mjs
 */
import assert from "node:assert/strict";
import {
  MEDIA_LIMITS,
  buildMediaKey,
  isMediaKind,
  isValidMediaKey,
  validateMediaUpload,
} from "../src/lib/company-media.ts";
import {
  MAX_DESCRIPTION_LEN,
  MAX_PROJECTS,
  MAX_TITLE_LEN,
  countsTowardProjectCap,
  isAllowedProjectService,
  isProjectMediaKeyForSlug,
  isValidCompletedOn,
  normalizeProjectFields,
  resolveProjectCity,
  validateProjectFields,
} from "../src/lib/company-projects.ts";
import { formatProjectNotify } from "../src/lib/notify-project.ts";
import {
  buildQuoteHref,
  isQuoteSourcePage,
  normalizeQuoteSourcePage,
} from "../src/lib/quote-links.ts";
import { sourcePageLabel } from "../src/lib/admin-metrics.ts";

assert.equal(MAX_PROJECTS, 12);
assert.equal(MAX_TITLE_LEN, 80);
assert.equal(MAX_DESCRIPTION_LEN, 400);

assert.equal(isMediaKind("project"), true);
assert.equal(isMediaKind("gallery"), false);
assert.equal(MEDIA_LIMITS.project.maxBytes, MEDIA_LIMITS.photo.maxBytes);

const projectKey = buildMediaKey("Acme Doors!", "project", "jpg");
assert.match(
  projectKey,
  /^companies\/acme-doors\/project-[a-f0-9]{16}\.jpg$/,
);
assert.equal(isValidMediaKey(projectKey), true);
assert.equal(isProjectMediaKeyForSlug(projectKey, "acme-doors"), true);
assert.equal(isProjectMediaKeyForSlug(projectKey, "other-co"), false);
assert.equal(
  isProjectMediaKeyForSlug(
    buildMediaKey("acme-doors", "logo", "png"),
    "acme-doors",
  ),
  false,
);

assert.equal(isValidCompletedOn(""), true);
assert.equal(isValidCompletedOn("2026-04-01"), true);
assert.equal(isValidCompletedOn("2026-4-1"), false);
assert.equal(isValidCompletedOn("2026-02-30"), false);

assert.ok(resolveProjectCity("detroit"));
assert.equal(resolveProjectCity("detroit")?.cityName, "Detroit");
assert.equal(resolveProjectCity("not-a-city"), null);

assert.equal(isAllowedProjectService("Garage Door Repair"), true);
assert.equal(isAllowedProjectService(""), false);

const normalized = normalizeProjectFields({
  title: "  Spring  job  ",
  service: " Broken Spring Replacement ",
  city_slug: "detroit",
  description: " Fixed  torsion  springs ",
  completed_on: "2026-03-01",
  before_key: projectKey,
  after_key: null,
});
assert.equal(normalized.title, "Spring job");
assert.equal(normalized.service, "Broken Spring Replacement");
assert.equal(normalized.citySlug, "detroit");
assert.equal(normalized.cityName, "Detroit");
assert.equal(normalized.description, "Fixed torsion springs");
assert.equal(normalized.completedOn, "2026-03-01");
assert.equal(normalized.beforeKey, projectKey);
assert.equal(normalized.afterKey, null);

assert.equal(
  validateProjectFields(normalized, "acme-doors", { requirePhotos: true }),
  null,
);

assert.match(
  validateProjectFields(
    { ...normalized, title: "" },
    "acme-doors",
  ) ?? "",
  /title/i,
);

assert.match(
  validateProjectFields(
    { ...normalized, beforeKey: null, afterKey: null },
    "acme-doors",
  ) ?? "",
  /photo/i,
);

assert.match(
  validateProjectFields(
    { ...normalized, citySlug: "nope" },
    "acme-doors",
  ) ?? "",
  /city/i,
);

assert.equal(countsTowardProjectCap({ status: "pending" }), true);
assert.equal(countsTowardProjectCap({ status: "approved" }), true);
assert.equal(countsTowardProjectCap({ status: "rejected" }), false);

// Tiny valid PNG for project upload limits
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

const photoOk = validateMediaUpload({
  kind: "project",
  declaredMime: "image/png",
  bytes: pngWithSize(800, 600),
});
assert.ok("meta" in photoOk);

const notify = formatProjectNotify({
  id: 9,
  companyName: "Acme Doors",
  companySlug: "acme-doors",
  title: "Spring job",
  service: "Broken Spring Replacement",
  cityName: "Detroit",
});
assert.equal(notify.kind, "project");
assert.match(notify.subject, /Acme Doors/);
assert.match(notify.text, /\/admin\/projects\//);

assert.equal(isQuoteSourcePage("project"), true);
assert.equal(normalizeQuoteSourcePage("PROJECT"), "project");
assert.equal(sourcePageLabel("project"), "Project gallery");

const href = buildQuoteHref({
  company: "acme-doors",
  city: "detroit",
  service: "Broken Spring",
  source: "project",
});
assert.match(href, /src=project/);
assert.match(href, /company=acme-doors/);

console.log("test-company-projects: ok");
