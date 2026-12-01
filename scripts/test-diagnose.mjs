/**
 * Assertions for garage-door diagnosis mapping + quote prefill.
 * Run: npx tsx scripts/test-diagnose.mjs
 */
import assert from "node:assert/strict";
import {
  buildDiagnoseQuoteHref,
  diagnosisCostHint,
  isDiagnoseSymptomId,
  normalizeQuoteIssue,
  resolveDiagnosis,
} from "../src/lib/diagnose.ts";
import { DIAGNOSE_SYMPTOMS } from "../src/data/diagnose.ts";
import { isQuoteSourcePage } from "../src/lib/quote-links.ts";

assert.equal(isDiagnoseSymptomId("wont_open"), true);
assert.equal(isDiagnoseSymptomId("nope"), false);
assert.equal(DIAGNOSE_SYMPTOMS.length >= 6, true);
assert.equal(isQuoteSourcePage("diagnose"), true);

const spring = resolveDiagnosis({
  symptomId: "spring_snapped",
  doorType: "sectional",
  hasOpener: "yes",
  safetyConcern: "no",
  urgency: "this_week",
});
assert.equal(spring.diySafe, false);
assert.equal(spring.service, "Broken Spring");
assert.equal(spring.issueChip, "Broken spring");
assert.equal(spring.timing, "This week");
assert.match(spring.problemSummary, /spring/i);
assert.ok(spring.safetyNote);

const springEmergency = resolveDiagnosis({
  symptomId: "spring_snapped",
  doorType: "sectional",
  hasOpener: "yes",
  safetyConcern: "yes",
  urgency: "flexible",
});
assert.equal(springEmergency.timing, "Today / Emergency");

const offTrack = resolveDiagnosis({
  symptomId: "off_track",
  doorType: "sectional",
  hasOpener: "yes",
  safetyConcern: "yes",
  urgency: "emergency",
});
assert.equal(offTrack.diySafe, false);
assert.equal(offTrack.service, "Emergency Service");
assert.match(offTrack.problemSummary, /off-track/i);

const reverses = resolveDiagnosis({
  symptomId: "reverses",
  doorType: "sectional",
  hasOpener: "yes",
  safetyConcern: "no",
  urgency: "flexible",
});
assert.equal(reverses.diySafe, true);
assert.equal(reverses.service, "Garage Door Opener");
assert.equal(reverses.issueChip, "Door won't close");
assert.ok(reverses.diyTips.length > 0);

const grinding = resolveDiagnosis({
  symptomId: "grinding",
  doorType: "unsure",
  hasOpener: "no",
  safetyConcern: "no",
  urgency: "this_week",
});
assert.equal(grinding.diySafe, true);
assert.equal(grinding.service, "Garage Door Repair");

const openerClicks = resolveDiagnosis({
  symptomId: "opener_clicks",
  doorType: "sectional",
  hasOpener: "yes",
  safetyConcern: "no",
  urgency: "this_week",
});
assert.equal(openerClicks.diySafe, false);
assert.equal(openerClicks.service, "Broken Spring");

const wontOpen = resolveDiagnosis({
  symptomId: "wont_open",
  doorType: "sectional",
  hasOpener: "yes",
  safetyConcern: "no",
  urgency: "flexible",
});
assert.equal(wontOpen.issueChip, "Door won't open");
assert.equal(wontOpen.service, "Garage Door Opener");

const costHint = diagnosisCostHint(spring);
assert.ok(costHint);
assert.match(costHint, /\$/);

assert.equal(normalizeQuoteIssue("  loud   grinding  "), "loud grinding");
assert.equal(normalizeQuoteIssue(""), "");
assert.equal(normalizeQuoteIssue("x".repeat(200)).length, 180);

const href = buildDiagnoseQuoteHref(spring, {
  city: "detroit",
  cityName: "Detroit",
});
assert.match(href, /^\/get-a-quote\/\?/);
assert.match(href, /service=Broken\+Spring/);
assert.match(href, /src=diagnose/);
assert.match(href, /timing=This\+week/);
assert.match(href, /city=detroit/);
assert.match(href, /issue=/);
assert.match(href, /zip=48201/);

const hrefNoCity = buildDiagnoseQuoteHref(reverses);
assert.match(hrefNoCity, /src=diagnose/);
assert.doesNotMatch(hrefNoCity, /city=/);

console.log("test-diagnose: ok");
