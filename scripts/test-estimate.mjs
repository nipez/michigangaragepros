/**
 * Assertions for garage-door cost estimate calculation + quote prefill.
 * Run: npx tsx scripts/test-estimate.mjs
 */
import assert from "node:assert/strict";
import {
  buildEstimateQuoteHref,
  computeEstimate,
  estimateOptionsForJob,
  isEstimateJobTypeId,
} from "../src/lib/estimate.ts";
import { ESTIMATE_JOB_TYPES, ESTIMATE_PATH } from "../src/data/estimate.ts";
import {
  formatCostRange,
  getServiceCostGuide,
  roundToNice,
} from "../src/data/serviceCosts.ts";
import { isQuoteSourcePage } from "../src/lib/quote-links.ts";

assert.equal(ESTIMATE_PATH, "/garage-door-cost-estimator/");
assert.equal(isEstimateJobTypeId("spring_replacement"), true);
assert.equal(isEstimateJobTypeId("nope"), false);
assert.equal(ESTIMATE_JOB_TYPES.length >= 7, true);
assert.equal(isQuoteSourcePage("estimator"), true);

const springGuide = getServiceCostGuide("broken-springs");
assert.ok(springGuide);
const torsion = springGuide.lines.find((l) =>
  l.label.includes("Torsion spring pair"),
);
assert.ok(torsion);

const spring = computeEstimate({
  jobTypeId: "spring_replacement",
  doorSize: "single",
  material: "standard",
  openerDrive: "unsure",
  urgency: "this_week",
  regionId: "statewide",
  includeOpener: "no",
});
assert.equal(spring.service, "Broken Spring");
assert.equal(spring.issueChip, "Broken spring");
assert.equal(spring.timing, "This week");
assert.equal(spring.low, torsion.low);
assert.equal(spring.high, torsion.high);
assert.equal(spring.costServiceSlug, "broken-springs");
assert.match(spring.problemSummary, /Spring replacement/i);
assert.match(spring.problemSummary, /\$/);

const springHeavy = computeEstimate({
  jobTypeId: "spring_replacement",
  doorSize: "double",
  material: "insulated",
  openerDrive: "unsure",
  urgency: "flexible",
  regionId: "statewide",
  includeOpener: "no",
});
const heavy = springGuide.lines.find((l) =>
  l.label.includes("Heavy / insulated"),
);
assert.ok(heavy);
assert.equal(springHeavy.low, heavy.low);
assert.equal(springHeavy.high, heavy.high);

const springEmergency = computeEstimate({
  jobTypeId: "spring_replacement",
  doorSize: "single",
  material: "standard",
  openerDrive: "unsure",
  urgency: "emergency",
  regionId: "statewide",
  includeOpener: "no",
});
const emergencySpring = springGuide.lines.find((l) =>
  l.label.includes("After-hours emergency"),
);
assert.ok(emergencySpring);
assert.equal(springEmergency.service, "Emergency Service");
assert.equal(springEmergency.timing, "Today / Emergency");
assert.equal(springEmergency.low, emergencySpring.low);
assert.equal(springEmergency.high, emergencySpring.high);

const southeast = computeEstimate({
  jobTypeId: "spring_replacement",
  doorSize: "single",
  material: "standard",
  openerDrive: "unsure",
  urgency: "flexible",
  regionId: "southeast",
  includeOpener: "no",
});
assert.equal(southeast.low, roundToNice(torsion.low * 1.05));
assert.equal(southeast.high, roundToNice(torsion.high * 1.05));
assert.match(southeast.regionLabel, /Southeast|Metro Detroit/i);

const openerReplace = computeEstimate({
  jobTypeId: "opener_replacement",
  doorSize: "unsure",
  material: "unsure",
  openerDrive: "wall_mount",
  urgency: "this_week",
  regionId: "statewide",
  includeOpener: "no",
});
const wallMount = getServiceCostGuide("garage-door-openers")?.lines.find((l) =>
  l.label.includes("Wall-mount"),
);
assert.ok(wallMount);
assert.equal(openerReplace.low, wallMount.low);
assert.equal(openerReplace.high, wallMount.high);
assert.equal(openerReplace.service, "Garage Door Opener");

const doorPackage = computeEstimate({
  jobTypeId: "full_door_replacement",
  doorSize: "double",
  material: "insulated",
  openerDrive: "unsure",
  urgency: "flexible",
  regionId: "west",
  includeOpener: "yes",
});
const pkg = getServiceCostGuide("garage-door-installation")?.lines.find((l) =>
  l.label.includes("Door + opener"),
);
assert.ok(pkg);
assert.equal(doorPackage.low, pkg.low);
assert.equal(doorPackage.high, pkg.high);
assert.equal(doorPackage.service, "New Door Installation");

const cable = computeEstimate({
  jobTypeId: "cable_roller_track",
  doorSize: "single",
  material: "unsure",
  openerDrive: "unsure",
  urgency: "flexible",
  regionId: "statewide",
  includeOpener: "no",
});
const rollers = getServiceCostGuide("garage-door-repair")?.lines.find((l) =>
  l.label.includes("Rollers"),
);
const track = getServiceCostGuide("garage-door-repair")?.lines.find((l) =>
  l.label.includes("Cable or track"),
);
assert.ok(rollers && track);
assert.equal(cable.low, rollers.low);
assert.equal(cable.high, track.high);

const opts = estimateOptionsForJob("full_door_replacement");
assert.equal(opts.doorSize, true);
assert.equal(opts.material, true);
assert.equal(opts.includeOpener, true);
assert.equal(opts.openerDrive, false);

const href = buildEstimateQuoteHref(spring, {
  city: "detroit",
  cityName: "Detroit",
});
assert.match(href, /src=estimator/);
assert.match(href, /service=Broken\+Spring/);
assert.match(href, /timing=This\+week/);
assert.match(href, /city=detroit/);
assert.match(href, /issue=/);
assert.match(href, /estimate/i);

assert.equal(
  formatCostRange(spring.low, spring.high),
  formatCostRange(torsion.low, torsion.high),
);

console.log("test-estimate: ok");
