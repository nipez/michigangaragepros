/**
 * Assertions for contextual /get-a-quote/ href builders + service aliases.
 * Run: npx tsx scripts/test-quote-links.mjs
 */
import assert from "node:assert/strict";
import {
  buildQuoteHref,
  normalizeQuoteService,
  normalizeQuoteSourcePage,
  isQuoteSourcePage,
} from "../src/lib/quote-links.ts";
import { representativeZipForCitySlug } from "../src/data/zipCodes.ts";

assert.equal(normalizeQuoteService("Broken Springs"), "Broken Spring");
assert.equal(normalizeQuoteService("Garage Door Openers"), "Garage Door Opener");
assert.equal(normalizeQuoteService("Garage Door Repair"), "Garage Door Repair");
assert.equal(normalizeQuoteService(""), "");
assert.equal(isQuoteSourcePage("city"), true);
assert.equal(isQuoteSourcePage("reminder"), true);
assert.equal(isQuoteSourcePage("nope"), false);
assert.equal(normalizeQuoteSourcePage("CITY_SERVICE"), "city_service");
assert.equal(normalizeQuoteSourcePage("city_service"), "city_service");
assert.equal(normalizeQuoteSourcePage("not-a-source"), "other");
assert.equal(normalizeQuoteSourcePage(""), "other");

assert.equal(representativeZipForCitySlug("detroit"), "48201");
assert.equal(representativeZipForCitySlug("unknown-city"), undefined);

const cityHref = buildQuoteHref({
  city: "detroit",
  cityName: "Detroit",
  source: "city",
});
assert.match(cityHref, /^\/get-a-quote\/\?/);
assert.match(cityHref, /city=detroit/);
assert.match(cityHref, /zip=48201/);
assert.match(cityHref, /src=city/);
assert.match(cityHref, /cityName=Detroit/);

const serviceHref = buildQuoteHref({
  city: "ann-arbor",
  service: "Broken Springs",
  source: "city_service",
});
assert.match(serviceHref, /service=Broken\+Spring/);
assert.match(serviceHref, /src=city_service/);
assert.match(serviceHref, /city=ann-arbor/);

const companyHref = buildQuoteHref({
  company: "acme-doors",
  city: "grand-rapids",
  source: "company",
});
assert.match(companyHref, /company=acme-doors/);
assert.match(companyHref, /src=company/);

const costHref = buildQuoteHref({
  service: "Garage Door Openers",
  source: "cost",
});
assert.match(costHref, /service=Garage\+Door\+Opener/);

const reminderHref = buildQuoteHref({
  service: "Maintenance",
  city: "detroit",
  source: "reminder",
});
assert.match(reminderHref, /src=reminder/);
assert.match(reminderHref, /service=Maintenance/);
assert.match(reminderHref, /city=detroit/);
assert.match(costHref, /src=cost/);
assert.doesNotMatch(costHref, /city=/);

assert.equal(isQuoteSourcePage("diagnose"), true);
assert.equal(normalizeQuoteSourcePage("diagnose"), "diagnose");
assert.equal(isQuoteSourcePage("estimator"), true);
assert.equal(normalizeQuoteSourcePage("estimator"), "estimator");
assert.equal(normalizeQuoteSourcePage("ESTIMATOR"), "estimator");
assert.equal(isQuoteSourcePage("error-codes"), true);
assert.equal(normalizeQuoteSourcePage("error-codes"), "error-codes");
assert.equal(normalizeQuoteSourcePage("ERROR-CODES"), "error-codes");
assert.equal(isQuoteSourcePage("repair-replace"), true);
assert.equal(normalizeQuoteSourcePage("repair-replace"), "repair-replace");
assert.equal(normalizeQuoteSourcePage("REPAIR-REPLACE"), "repair-replace");
assert.equal(isQuoteSourcePage("project"), true);
assert.equal(normalizeQuoteSourcePage("project"), "project");
assert.equal(normalizeQuoteSourcePage("PROJECT"), "project");
assert.equal(isQuoteSourcePage("emergency"), true);
assert.equal(normalizeQuoteSourcePage("emergency"), "emergency");
assert.equal(normalizeQuoteSourcePage("EMERGENCY"), "emergency");
assert.equal(isQuoteSourcePage("compare"), true);
assert.equal(normalizeQuoteSourcePage("compare"), "compare");
assert.equal(normalizeQuoteSourcePage("COMPARE"), "compare");
assert.equal(isQuoteSourcePage("zip"), true);
assert.equal(normalizeQuoteSourcePage("zip"), "zip");
assert.equal(normalizeQuoteSourcePage("ZIP"), "zip");

const zipFinderHref = buildQuoteHref({
  zip: "48201",
  city: "detroit",
  cityName: "Detroit",
  service: "Broken Spring",
  source: "zip",
});
assert.match(zipFinderHref, /src=zip/);
assert.match(zipFinderHref, /zip=48201/);
assert.match(zipFinderHref, /city=detroit/);
assert.match(zipFinderHref, /service=Broken\+Spring/);

const estimatorHref = buildQuoteHref({
  service: "Broken Spring",
  issue: "Spring replacement — typical estimate $250–$450",
  timing: "This week",
  source: "estimator",
});
assert.match(estimatorHref, /src=estimator/);
assert.match(estimatorHref, /service=Broken\+Spring/);
assert.match(estimatorHref, /issue=Spring\+replacement/);

const diagnoseHref = buildQuoteHref({
  service: "Broken Spring",
  issue: "Spring snapped — call a pro",
  timing: "Today / Emergency",
  city: "grand-rapids",
  source: "diagnose",
});
assert.match(diagnoseHref, /src=diagnose/);
assert.match(diagnoseHref, /service=Broken\+Spring/);
assert.match(diagnoseHref, /timing=Today/);
assert.match(diagnoseHref, /issue=Spring\+snapped/);
assert.match(diagnoseHref, /city=grand-rapids/);

const repairReplaceHref = buildQuoteHref({
  service: "New Door Installation",
  issue: "Repair-or-replace helper: lean replace · panels",
  timing: "This week",
  source: "repair-replace",
});
assert.match(repairReplaceHref, /src=repair-replace/);
assert.match(repairReplaceHref, /service=New\+Door\+Installation/);

const zipWins = buildQuoteHref({
  city: "detroit",
  zip: "49503",
  source: "city",
});
assert.match(zipWins, /zip=49503/);
assert.doesNotMatch(zipWins, /zip=48201/);

assert.equal(buildQuoteHref(), "/get-a-quote/");

console.log("test-quote-links: ok");
