/**
 * Assertions for company specials/offers helpers.
 * Run: npx tsx scripts/test-company-offers.mjs
 */
import assert from "node:assert/strict";
import {
  MAX_ACTIVE_OFFERS,
  MAX_DETAILS_LEN,
  MAX_FINE_PRINT_LEN,
  MAX_OFFER_DAYS,
  MAX_TITLE_LEN,
  addOfferDays,
  countsTowardActiveCap,
  isOfferPubliclyLive,
  isValidEndsOn,
  maxAllowedEndsOn,
  normalizeOfferFields,
  validateOfferFields,
} from "../src/lib/company-offers.ts";
import {
  buildQuoteHref,
  parseOfferIdParam,
} from "../src/lib/quote-links.ts";
import {
  formatCompanyLeadNotify,
  formatLeadNotify,
} from "../src/lib/notify-lead.ts";
import { formatOfferNotify } from "../src/lib/notify-offer.ts";
import {
  emptyOfferStatTotals,
  isOfferStatEvent,
  rate,
  summarizeOfferStatRows,
} from "../src/lib/offer-stats.ts";

assert.equal(MAX_ACTIVE_OFFERS, 2);
assert.equal(MAX_OFFER_DAYS, 90);
assert.equal(MAX_TITLE_LEN, 80);
assert.equal(MAX_DETAILS_LEN, 400);
assert.equal(MAX_FINE_PRINT_LEN, 240);

assert.equal(isValidEndsOn("2026-04-01"), true);
assert.equal(isValidEndsOn("2026-4-1"), false);
assert.equal(isValidEndsOn("not-a-date"), false);
assert.equal(isValidEndsOn("2026-02-30"), false);

assert.equal(addOfferDays("2026-01-01", 90), "2026-04-01");
assert.equal(maxAllowedEndsOn("2026-01-01"), "2026-04-01");

const normalized = normalizeOfferFields({
  title: "  $50 off   spring  ",
  details: " Includes labor ",
  fine_print: " One per  household ",
  ends_on: "2026-05-01",
});
assert.equal(normalized.title, "$50 off spring");
assert.equal(normalized.details, "Includes labor");
assert.equal(normalized.finePrint, "One per household");
assert.equal(normalized.endsOn, "2026-05-01");

assert.equal(
  validateOfferFields(
    {
      title: "$50 off spring replacement",
      details: "",
      finePrint: "",
      endsOn: "2026-04-01",
    },
    "2026-01-01",
  ),
  null,
);

assert.match(
  validateOfferFields(
    { title: "", details: "", finePrint: "", endsOn: "2026-04-01" },
    "2026-01-01",
  ) ?? "",
  /title/i,
);

assert.match(
  validateOfferFields(
    {
      title: "Ok",
      details: "",
      finePrint: "",
      endsOn: "2025-12-01",
    },
    "2026-01-01",
  ) ?? "",
  /today or later/i,
);

assert.match(
  validateOfferFields(
    {
      title: "Ok",
      details: "",
      finePrint: "",
      endsOn: "2026-06-01",
    },
    "2026-01-01",
  ) ?? "",
  /within 90 days/i,
);

const live = {
  status: "approved",
  endsOn: "2026-04-01",
  endedAt: null,
};
assert.equal(isOfferPubliclyLive(live, "2026-04-01"), true);
assert.equal(isOfferPubliclyLive(live, "2026-04-02"), false);
assert.equal(
  isOfferPubliclyLive({ ...live, status: "pending" }, "2026-01-01"),
  false,
);
assert.equal(
  isOfferPubliclyLive({ ...live, endedAt: "2026-03-01" }, "2026-01-01"),
  false,
);

assert.equal(countsTowardActiveCap(live, "2026-04-01"), true);
assert.equal(countsTowardActiveCap(live, "2026-04-02"), false);
assert.equal(
  countsTowardActiveCap(
    { status: "pending", endsOn: "2026-04-01", endedAt: null },
    "2026-04-02",
  ),
  true,
);
assert.equal(
  countsTowardActiveCap(
    { status: "rejected", endsOn: "2026-04-01", endedAt: null },
    "2026-01-01",
  ),
  false,
);

const href = buildQuoteHref({
  company: "acme-doors",
  source: "company",
  offer: 12,
});
assert.match(href, /offer=12/);
assert.equal(parseOfferIdParam("12"), 12);
assert.equal(parseOfferIdParam("0"), undefined);
assert.equal(parseOfferIdParam("abc"), undefined);

const notify = formatOfferNotify({
  id: 7,
  companyName: "Acme Doors",
  companySlug: "acme-doors",
  title: "$50 off spring",
  endsOn: "2026-04-01",
});
assert.equal(notify.kind, "offer");
assert.match(notify.subject, /Acme Doors/);
assert.match(notify.text, /\/admin\/offers\//);
assert.match(notify.text, /\$50 off spring/);

const adminLead = formatLeadNotify({
  id: 1,
  service: "Broken Spring",
  issue: "Door stuck",
  zip: "48201",
  name: "Pat",
  timing: "This week",
  offerId: 7,
  offerTitle: "$50 off spring",
});
assert.match(adminLead.text, /Shown offer: \$50 off spring/);

const companyLead = formatCompanyLeadNotify({
  id: 1,
  companyName: "Acme Doors",
  service: "Broken Spring",
  issue: "Door stuck",
  zip: "48201",
  name: "Pat",
  timing: "This week",
  reason: "direct",
  offerTitle: "$50 off spring",
});
assert.match(companyLead.text, /Shown offer: \$50 off spring/);
assert.match(companyLead.text, /honor it/i);
assert.match(companyLead.html ?? "", /Shown offer/);

assert.equal(isOfferStatEvent("offer_view"), true);
assert.equal(isOfferStatEvent("quote_click"), true);
assert.equal(isOfferStatEvent("nope"), false);
assert.deepEqual(emptyOfferStatTotals(), { offer_views: 0, quote_clicks: 0 });
assert.deepEqual(
  summarizeOfferStatRows([
    { offer_views: 2, quote_clicks: 1 },
    { offer_views: 3, quote_clicks: 0 },
  ]),
  { offer_views: 5, quote_clicks: 1 },
);
assert.equal(rate(1, 4), 0.25);
assert.equal(rate(1, 0), null);

console.log("test-company-offers: ok");
