/**
 * Assertions for repair-vs-replace mapping + quote prefill.
 * Run: npx tsx scripts/test-repair-replace.mjs
 */
import assert from "node:assert/strict";
import {
  buildRepairReplaceQuoteHref,
  formatRepairReplaceCostHints,
  isRepairReplaceDamageType,
  normalizeRepairReplaceIssue,
  resolveRepairReplace,
} from "../src/lib/repair-replace.ts";
import { REPAIR_REPLACE_DAMAGE_TYPES } from "../src/data/repairReplace.ts";
import { isQuoteSourcePage } from "../src/lib/quote-links.ts";

assert.equal(isRepairReplaceDamageType("spring_cable"), true);
assert.equal(isRepairReplaceDamageType("nope"), false);
assert.equal(REPAIR_REPLACE_DAMAGE_TYPES.length >= 5, true);
assert.equal(isQuoteSourcePage("repair-replace"), true);

const spring = resolveRepairReplace({
  damageType: "spring_cable",
  doorAge: "under_10",
  openerAge: "under_8",
  budget: "repair_first",
});
assert.equal(spring.lean, "repair");
assert.equal(spring.service, "Broken Spring");
assert.equal(spring.issueChip, "Broken spring");
assert.ok(spring.costHints.length > 0);
assert.ok(spring.costHints.every((h) => h.low > 0 && h.high >= h.low));
assert.match(spring.problemSummary, /repair/i);

const oldSpring = resolveRepairReplace({
  damageType: "spring_cable",
  doorAge: "over_20",
  openerAge: "8_15",
  budget: "balanced",
});
assert.equal(oldSpring.lean, "get_both");

const panels = resolveRepairReplace({
  damageType: "panels",
  doorAge: "10_20",
  openerAge: "over_15",
  budget: "replace_ok",
});
assert.equal(panels.lean, "replace");
assert.equal(panels.service, "New Door Installation");
assert.equal(panels.issueChip, "Need replacement");
assert.ok(panels.openerNote);

const stacked = resolveRepairReplace({
  damageType: "stacked",
  doorAge: "over_20",
  openerAge: "unsure",
  budget: "balanced",
});
assert.equal(stacked.lean, "replace");

const storm = resolveRepairReplace({
  damageType: "storm",
  doorAge: "under_10",
  openerAge: "under_8",
  budget: "repair_first",
});
assert.equal(storm.lean, "get_both");
assert.equal(storm.service, "Emergency Service");
assert.equal(storm.timing, "Today / Emergency");

const opener = resolveRepairReplace({
  damageType: "opener",
  doorAge: "under_10",
  openerAge: "over_15",
  budget: "repair_first",
});
assert.equal(opener.lean, "repair");
assert.equal(opener.service, "Garage Door Opener");

const hints = formatRepairReplaceCostHints(spring.costHints);
assert.ok(hints.length > 0);
assert.match(hints[0], /\$/);

const href = buildRepairReplaceQuoteHref(spring, {
  city: "grand-rapids",
  cityName: "Grand Rapids",
});
assert.match(href, /src=repair-replace/);
assert.match(href, /service=Broken\+Spring/);
assert.match(href, /city=grand-rapids/);

assert.equal(normalizeRepairReplaceIssue("  hello   world  "), "hello world");
assert.equal(normalizeRepairReplaceIssue("x".repeat(200)).length, 180);

console.log("test-repair-replace: ok");
