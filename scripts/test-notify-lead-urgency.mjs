/**
 * Ensure lead notification copy surfaces urgency (timing) clearly.
 * Run: npx tsx scripts/test-notify-lead-urgency.mjs
 */
import assert from "node:assert/strict";
import {
  formatCompanyLeadNotify,
  formatLeadNotify,
} from "../src/lib/notify-lead.ts";

const admin = formatLeadNotify({
  id: 42,
  service: "Broken Spring",
  issue: "Door won't open",
  zip: "48201",
  name: "Pat Homeowner",
  phone: "555-0100",
  email: "pat@example.com",
  timing: "Today / Emergency",
  companySlug: "acme-doors",
  sourcePage: "city",
});

assert.match(admin.subject, /Today \/ Emergency/);
assert.match(admin.text, /Urgency: Today \/ Emergency/);
assert.match(admin.text, /Source page: city/);
assert.doesNotMatch(admin.text, /^Timing:/m);

const company = formatCompanyLeadNotify({
  id: 42,
  companyName: "Acme Doors",
  service: "Broken Spring",
  issue: "Door won't open",
  zip: "48201",
  name: "Pat Homeowner",
  phone: "555-0100",
  email: "pat@example.com",
  timing: "Today / Emergency",
  reason: "direct",
});

assert.match(company.subject, /Today \/ Emergency/);
assert.match(company.text, /Urgency: Today \/ Emergency/);
assert.match(company.text, /urgent/i);
assert.match(company.html ?? "", /Urgency/);
assert.match(company.html ?? "", /urgent/i);

const flexible = formatCompanyLeadNotify({
  id: 43,
  companyName: "Acme Doors",
  service: "Maintenance",
  issue: "Routine maintenance",
  zip: "49503",
  name: "Sam",
  email: "sam@example.com",
  timing: "Flexible",
  reason: "area",
});
assert.match(flexible.text, /Urgency: Flexible/);
assert.doesNotMatch(flexible.text, /marked the job as urgent/);

const withAvail = formatCompanyLeadNotify({
  id: 45,
  companyName: "Acme Doors",
  service: "Broken Spring",
  issue: "Door won't open",
  zip: "48201",
  name: "Pat",
  timing: "Today / Emergency",
  reason: "area",
  availableTodayEnableUrl:
    "https://michigangaragepros.com/api/manage/abc/available-today/?action=enable",
});
assert.match(withAvail.text, /Mark yourself available|same-day/i);
assert.match(withAvail.html ?? "", /Mark available today/);

const withPhotos = formatCompanyLeadNotify({
  id: 44,
  companyName: "Acme Doors",
  service: "Repair",
  issue: "Door damaged",
  zip: "48201",
  name: "Lee",
  phone: "555-0199",
  timing: "This week",
  reason: "direct",
  photoUrls: [
    "https://michigangaragepros.com/api/leads/photos/1/?t=abc",
    "https://michigangaragepros.com/api/leads/photos/2/?t=def",
  ],
});
assert.match(withPhotos.text, /Photos from the homeowner \(2\)/);
assert.match(withPhotos.html ?? "", /Photo 1/);
assert.match(withPhotos.html ?? "", /Photo 2/);

const noPhotos = formatLeadNotify({
  id: 45,
  service: "Repair",
  issue: "Noise",
  zip: "48201",
  name: "Lee",
  timing: "Flexible",
});
assert.doesNotMatch(noPhotos.text, /Photos/);

console.log("test-notify-lead-urgency: ok");
