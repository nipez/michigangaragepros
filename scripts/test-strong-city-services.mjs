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
  buildCityServiceFaqs,
  buildCityServiceIntro,
} = await import("../src/lib/localPageContent.ts");

const STRONG_CITY_SERVICES = [
  ["grand-rapids", "garage-door-repair"],
  ["traverse-city", "garage-door-repair"],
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

  const named = getProsForCityService(citySlug, service).map((c) => c.name);
  assert.ok(
    named.length === proCount,
    `${citySlug}/${serviceSlug} named companies should match count`,
  );
  assert.ok(
    named.every((n) => typeof n === "string" && n.length > 1),
    `${citySlug}/${serviceSlug} must expose real company names`,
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
    `${key} needs ≥3 localSections (costs, climate, permits)`,
  );

  const joined = seo.localSections
    .flatMap((s) => [s.heading, ...(s.paragraphs ?? [])])
    .join("\n")
    .toLowerCase();
  assert.match(joined, /typical|planning|estimate/, `${key} needs cost language`);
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
