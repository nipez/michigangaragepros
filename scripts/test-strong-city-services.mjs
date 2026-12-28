/**
 * Asserts strong city×service SEO packages for priority GSC repair markets.
 * Pattern mirrors strong city hubs and extends via CITY_SERVICE_SEO keys.
 *
 * Run: npm run test:strong-city-services
 */
import assert from "node:assert/strict";

const { CITY_SERVICE_SEO, getCityServiceSeo } = await import(
  "../src/data/growth.ts"
);
const { getCityBySlug } = await import("../src/data/cities.ts");
const { getServiceBySlug } = await import("../src/data/services.ts");
const {
  isCityServiceIndexable,
  countProsForCityService,
  getProsForCityService,
} = await import("../src/lib/indexability.ts");
const {
  buildCityServiceCostSection,
  buildCityServiceFaqs,
  buildCityServiceIntro,
  isCityServiceCostSection,
  listedCompanyDisplayNames,
} = await import("../src/lib/localPageContent.ts");
const {
  formatCostRange,
  getLocalizedCostTable,
} = await import("../src/data/serviceCosts.ts");

const STRONG_CITY_SERVICES = [
  ["holland", "garage-door-repair"],
  ["traverse-city", "garage-door-repair"],
  ["kalamazoo", "garage-door-repair"],
  ["grand-rapids", "garage-door-repair"],
  ["detroit", "garage-door-repair"],
];

for (const [citySlug, serviceSlug] of STRONG_CITY_SERVICES) {
  const city = getCityBySlug(citySlug);
  const service = getServiceBySlug(serviceSlug);
  assert.ok(city, `${citySlug} missing from CITIES`);
  assert.ok(service, `${serviceSlug} missing from SERVICES`);

  assert.equal(
    isCityServiceIndexable(citySlug, service),
    true,
    `${citySlug}/${serviceSlug} must stay indexable`,
  );

  const proCount = countProsForCityService(citySlug, service);
  assert.ok(proCount >= 3, `${citySlug}/${serviceSlug} needs ≥3 pros`);

  const companies = getProsForCityService(citySlug, service);
  assert.equal(
    companies.length,
    proCount,
    `${citySlug}/${serviceSlug} named companies should match count`,
  );

  const displayNames = listedCompanyDisplayNames(companies);
  assert.equal(displayNames.length, companies.length);
  assert.equal(
    new Set(displayNames).size,
    displayNames.length,
    `${citySlug}/${serviceSlug} display names must be unique (got duplicates: ${displayNames.filter((n, i) => displayNames.indexOf(n) !== i).join(", ")})`,
  );

  const key = `${citySlug}/${serviceSlug}`;
  const seo = CITY_SERVICE_SEO[key] ?? getCityServiceSeo(citySlug, serviceSlug);
  assert.ok(seo, `${key} missing CITY_SERVICE_SEO entry`);
  assert.ok(seo.title?.length > 20, `${key} needs a CTR title`);
  assert.ok(seo.description?.length > 80, `${key} needs a meta description`);
  assert.ok(seo.h1?.length > 10, `${key} needs an H1`);
  assert.ok(seo.intro?.length > 200, `${key} intro should be substantial`);
  assert.match(
    seo.intro,
    /\{\{proCount\}\}/,
    `${key} intro should use {{proCount}} for live directory counts`,
  );
  assert.ok(
    Array.isArray(seo.localSections) && seo.localSections.length >= 3,
    `${key} needs ≥3 localSections (climate, permits, shortlist)`,
  );

  // Hardcoded dollar bands in curated copy will drift from region-adjusted tables.
  const staticCopy = seo.localSections
    .flatMap((s) => [s.heading, ...(s.paragraphs ?? [])])
    .join("\n");
  assert.doesNotMatch(
    staticCopy,
    /\$\d/,
    `${key} localSections must not hardcode $ amounts — use buildCityServiceCostSection`,
  );
  assert.ok(
    !seo.localSections.some(isCityServiceCostSection),
    `${key} should not ship static cost localSections (derive from cost table)`,
  );

  const joined = staticCopy.toLowerCase();
  assert.match(
    joined,
    /permit|building department|township/,
    `${key} needs permit/code notes`,
  );
  assert.match(
    joined,
    /winter|freeze|lake-effect|cold|salt/,
    `${key} needs climate/housing failure causes`,
  );

  const costs = getLocalizedCostTable(service, city);
  assert.ok(costs, `${key} missing localized cost table`);
  const costSection = buildCityServiceCostSection(city, service, costs);
  assert.match(
    costSection.heading.toLowerCase(),
    /cost/,
    `${key} derived cost section needs a cost heading`,
  );
  for (const line of costs.lines) {
    const range = formatCostRange(line.low, line.high);
    assert.ok(
      costSection.paragraphs.some((p) => p.includes(range)),
      `${key} cost narrative missing table range ${range} for "${line.label}"`,
    );
  }
  // Statewide baseline must not appear when region adjustment changes figures.
  const statewide = getLocalizedCostTable(service, undefined);
  assert.ok(statewide);
  for (let i = 0; i < costs.lines.length; i++) {
    const local = formatCostRange(costs.lines[i].low, costs.lines[i].high);
    const base = formatCostRange(statewide.lines[i].low, statewide.lines[i].high);
    if (local !== base) {
      assert.ok(
        !costSection.paragraphs.some((p) => p.includes(base)),
        `${key} cost narrative still quotes statewide ${base} instead of ${local}`,
      );
    }
  }

  assert.ok(
    seo.faqs?.length >= 5 && seo.faqs.length <= 8,
    `${key} needs 5–8 FAQs (got ${seo.faqs?.length ?? 0})`,
  );

  const intro = buildCityServiceIntro(city, service, proCount);
  assert.ok(
    intro.includes(String(proCount)),
    `buildCityServiceIntro(${key}) should include live pro count`,
  );
  assert.doesNotMatch(
    intro,
    /\{\{proCount\}\}/,
    `buildCityServiceIntro(${key}) should resolve {{proCount}}`,
  );

  const faqs = buildCityServiceFaqs(city, service, proCount);
  assert.ok(
    faqs.length >= 5 && faqs.length <= 8,
    `buildCityServiceFaqs(${key}) should return 5–8 (got ${faqs.length})`,
  );
}

console.log(
  `ok — strong city×services: ${STRONG_CITY_SERVICES.map(([c, s]) => `${c}/${s}`).join(", ")}`,
);
