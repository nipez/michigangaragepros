/**
 * Assertions for ZIP/city finder distance ranking + Michigan ZCTA geo helpers.
 * Run: npx tsx scripts/test-location-search.mjs
 */
import assert from "node:assert/strict";
import {
  extractMichiganZipFromAddress,
  getZipCentroid,
  haversineMiles,
  isMichiganZip,
  MI_ZIP_CENTROIDS,
} from "../src/data/miZipGeo.ts";
import {
  companyCoordinates,
  findLocalPros,
  nearestDirectoryCity,
  ZIP_SEARCH_RESULT_LIMIT,
} from "../src/lib/locationSearch.ts";
import { COMPANIES } from "../src/data/companies.ts";

assert.equal(isMichiganZip("48201"), true);
assert.equal(isMichiganZip("49503"), true);
assert.equal(isMichiganZip("10001"), false);
assert.equal(isMichiganZip("47001"), false);

assert.ok(Object.keys(MI_ZIP_CENTROIDS).length >= 900);
assert.deepEqual(getZipCentroid("48201"), {
  lat: MI_ZIP_CENTROIDS["48201"][0],
  lng: MI_ZIP_CENTROIDS["48201"][1],
});
assert.equal(getZipCentroid("10001"), null);

const detroit = getZipCentroid("48201");
const gr = getZipCentroid("49503");
assert.ok(detroit && gr);
const miles = haversineMiles(detroit, gr);
assert.ok(miles > 100 && miles < 200, `Detroit↔GR should be ~140mi, got ${miles}`);

assert.equal(
  extractMichiganZipFromAddress(
    "3417 Roger B Chaffee Memorial Blvd SE, Grand Rapids, MI 49548-2323",
  ),
  "49548",
);
assert.equal(extractMichiganZipFromAddress("Detroit, MI"), null);

const withAddress = COMPANIES.find((c) => c.address?.includes("49548"));
assert.ok(withAddress);
const coords = companyCoordinates(withAddress);
assert.equal(coords?.source, "address-zip");

const detroitOnly = COMPANIES.find(
  (c) => c.citySlug === "detroit" && !c.address,
);
assert.ok(detroitOnly);
assert.equal(companyCoordinates(detroitOnly)?.source, "city-zip");

const nearDetroit = nearestDirectoryCity(detroit);
assert.ok(nearDetroit);
assert.equal(nearDetroit.slug, "detroit");

const zipHit = findLocalPros("48201");
assert.equal(zipHit.matchType, "zip");
assert.equal(zipHit.zip, "48201");
assert.equal(zipHit.outOfMichigan, false);
assert.ok(zipHit.origin);
assert.ok(zipHit.companies.length > 0);
assert.ok(zipHit.companies.length <= ZIP_SEARCH_RESULT_LIMIT);
for (let i = 1; i < zipHit.companies.length; i++) {
  assert.ok(
    zipHit.companies[i].distanceMiles >= zipHit.companies[i - 1].distanceMiles,
    "companies must be sorted ascending by distance",
  );
}

const outOfState = findLocalPros("10001");
assert.equal(outOfState.matchType, "none");
assert.equal(outOfState.outOfMichigan, true);
assert.equal(outOfState.companies.length, 0);

const unknown = findLocalPros("zzzz-not-a-place");
assert.equal(unknown.matchType, "none");
assert.equal(unknown.outOfMichigan, false);
assert.equal(unknown.companies.length, 0);

const cityHit = findLocalPros("Grand Rapids");
assert.equal(cityHit.matchType, "city");
assert.ok(cityHit.city?.slug === "grand-rapids");
assert.ok(cityHit.companies.length > 0);
assert.ok(cityHit.origin);

const prefix = findLocalPros("49999");
// 49999 may or may not exist as a ZCTA; if not mapped and not in Gazetteer → none
if (prefix.matchType !== "none") {
  assert.ok(["zip", "zip-prefix"].includes(prefix.matchType));
  assert.ok(prefix.companies.length >= 0);
}

console.log("test-location-search: ok");
