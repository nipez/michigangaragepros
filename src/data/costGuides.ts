/**
 * Statewide cost-guide landing pages at /cost/<service-slug>/.
 * Slugs align with SERVICES; keep in sync with generate-seo-files.mjs.
 *
 * Cable repair is a topical hub at /cost/cable-repair/ that reuses the
 * "Cable or track repair" line from the garage-door-repair cost table —
 * it is not a separate SERVICES entry.
 */
import { SERVICES, getServiceBySlug, type Service } from "./services";
import {
  SERVICE_COST_GUIDES,
  formatCostRange,
  getServiceCostGuide,
} from "./serviceCosts";

export const COST_GUIDE_SLUGS = SERVICE_COST_GUIDES.map((g) => g.serviceSlug);

/** Extra topical cost hubs that are not SERVICE slugs (sitemap + routes). */
export const EXTRA_COST_HUB_SLUGS = ["cable-repair"] as const;

export type CostGuidePage = {
  service: Service;
  path: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  faqs: { question: string; answer: string }[];
};

type CostGuideOverrides = Partial<
  Pick<CostGuidePage, "title" | "description" | "h1" | "intro" | "faqs">
>;

/** Stronger SERP copy for high-intent cost hubs (still uses shared tables). */
const COST_GUIDE_OVERRIDES: Record<string, CostGuideOverrides> = {
  "broken-springs": {
    title: "Garage Door Spring Repair Cost in Michigan | Typical Ranges",
    description:
      "Typical Michigan garage door spring repair and replacement costs — torsion pairs, extension springs, heavy doors, and after-hours visits. Planning estimates, not quotes.",
    h1: "Garage Door Spring Repair Cost in Michigan",
    intro:
      "Shopping for garage door spring repair or replacement costs in Michigan? The ranges below come from our shared broken-springs cost table — typical planning estimates for matched torsion pairs, extension springs, heavy doors, and after-hours visits. Door weight, spring type, and urgency change the invoice; always get a written local estimate. Cross-check the interactive [garage door cost estimator](/garage-door-cost-estimator/) and city repair pages when you already know the market.",
  },
  "garage-door-openers": {
    title:
      "Garage Door Opener Repair & Replacement Cost in Michigan | Ranges",
    description:
      "Typical Michigan garage door opener repair and replacement costs — diagnosis, logic boards, chain/belt installs, and wall-mount units with backup. Planning estimates only.",
    h1: "Garage Door Opener Repair & Replacement Cost in Michigan",
    intro:
      "Need garage door opener repair or replacement cost ranges for Michigan homes? These figures reuse our shared opener cost table — diagnosis and minor repairs, logic board or gear work, installed chain/belt units, and premium wall-mount openers with battery backup. Brand, rail type, and same-day timing change pricing; compare written quotes. Pair this guide with the [cost estimator](/garage-door-cost-estimator/) and local opener city pages when coverage exists.",
  },
  "emergency-service": {
    title: "Emergency Garage Door Repair Cost in Michigan | After-Hours Ranges",
    description:
      "Typical Michigan emergency and after-hours garage door repair cost ranges — same-day calls, overnight response, and urgent spring or off-track work. Estimates only.",
    h1: "Emergency Garage Door Repair Cost in Michigan",
    intro:
      "Emergency garage door repair usually costs more than weekday service. Use the ranges below from our shared emergency-service cost table for same-day calls, overnight response, and urgent spring or off-track work — then confirm travel and after-hours rates with a local pro. For 24/7 listing honesty and safety notes, see the [emergency garage door repair hub](/emergency-garage-door-repair/).",
  },
};

export function getCostGuideBySlug(slug: string): CostGuidePage | undefined {
  const service = getServiceBySlug(slug);
  const guide = getServiceCostGuide(slug);
  if (!service || !guide) return undefined;

  const sample = guide.lines[0];
  const sampleRange = sample
    ? formatCostRange(sample.low, sample.high)
    : "a few hundred dollars";
  const overrides = COST_GUIDE_OVERRIDES[slug] ?? {};

  const baseFaqs = [
    {
      question: `How much does ${service.localTitle.toLowerCase()} cost in Michigan?`,
      answer: `As a planning estimate, common jobs like ${sample?.label ?? "standard residential work"} often land around ${sampleRange}, with heavier doors, emergency timing, and specialty parts higher. Compare local written quotes on Michigan Garage Pros.`,
    },
    {
      question: "Are these prices guarantees?",
      answer:
        "No. They are typical ranges for budgeting only. Michigan Garage Pros is a directory and does not set contractor prices. Ask each pro for a written estimate with parts and labor itemized.",
    },
    {
      question: `How do I compare ${service.localTitle.toLowerCase()} quotes?`,
      answer: `Ask for the same scope on every bid, confirm your ZIP is in-route, and share photos. Browse statewide ${service.name.toLowerCase()} listings or open a city service page for markets with enough local pros. You can also run the [garage door cost estimator](/garage-door-cost-estimator/) for a planning ballpark.`,
    },
    {
      question: "Why do Northern Michigan or U.P. jobs cost more?",
      answer:
        "Longer travel windows and fewer same-day options can raise trip fees. Metro Detroit and Grand Rapids markets often have more competition on routine weekday work.",
    },
  ];

  return {
    service,
    path: `/cost/${service.slug}/`,
    title:
      overrides.title ??
      `${service.localTitle} Cost in Michigan | Typical Price Ranges`,
    description:
      overrides.description ??
      `Typical Michigan ${service.localTitle.toLowerCase()} cost ranges for homeowners — planning estimates, what changes the price, and how to compare local quotes.`,
    h1: overrides.h1 ?? `${service.localTitle} Cost in Michigan`,
    intro:
      overrides.intro ??
      `Homeowners shopping for ${service.localTitle.toLowerCase()} usually want a planning number before they call. The ranges below are typical Michigan estimates drawn from our shared cost table — not quotes, and not tied to any single contractor. Parts, door size, travel, and urgency change the invoice; always get a written estimate for your door.`,
    faqs: overrides.faqs ?? baseFaqs,
  };
}

export function getAllCostGuides(): CostGuidePage[] {
  return COST_GUIDE_SLUGS.map((slug) => getCostGuideBySlug(slug)).filter(
    (g): g is CostGuidePage => Boolean(g),
  );
}

/** Services that have a /cost/ guide (same set as SERVICES today). */
export function costGuidePathForService(serviceSlug: string): string | null {
  return COST_GUIDE_SLUGS.includes(serviceSlug)
    ? `/cost/${serviceSlug}/`
    : null;
}

/**
 * Topical cable-repair cost hub. Reuses the cable/track line from the
 * garage-door-repair cost guide — does not invent a separate price table.
 */
export function getCableRepairCostHub() {
  const repairGuide = getServiceCostGuide("garage-door-repair");
  const cableLine = repairGuide?.lines.find((l) =>
    /cable/i.test(l.label),
  );
  const range = cableLine
    ? formatCostRange(cableLine.low, cableLine.high)
    : "a few hundred dollars";

  return {
    path: "/cost/cable-repair/",
    title: "Garage Door Cable Repair Cost in Michigan | Typical Ranges",
    description:
      "Typical Michigan garage door cable repair cost ranges from our shared repair cost table — planning estimates, safety notes, and links to springs, openers, and the cost estimator.",
    h1: "Garage Door Cable Repair Cost in Michigan",
    intro: `Cable or track repairs commonly plan around ${range} in our statewide garage door repair cost table (not a quote). Frayed cables, off-track doors, and broken bottom brackets are urgent safety issues — do not operate the door until a technician inspects it. This hub reuses existing repair cost data and points you to the full [garage door repair cost guide](/cost/garage-door-repair/), [spring repair costs](/cost/broken-springs/), and the [cost estimator](/garage-door-cost-estimator/).`,
    cableLine,
    range,
    faqs: [
      {
        question: "How much does garage door cable repair cost in Michigan?",
        answer: `As a planning estimate, cable or track repair often lands around ${range} before specialty parts or after-hours timing. Get a written local quote; Michigan Garage Pros does not set prices.`,
      },
      {
        question: "Is a frayed garage door cable an emergency?",
        answer:
          "Yes — treat frayed or snapped cables as urgent. Do not operate the door. Clear the area and call a trained technician. See the [emergency garage door repair hub](/emergency-garage-door-repair/) for same-day matching tips.",
      },
      {
        question: "Where else can I check related repair costs?",
        answer:
          "Use the [garage door repair cost guide](/cost/garage-door-repair/) for rollers, sensors, and panels; [broken springs](/cost/broken-springs/) when you heard a bang; and [opener repair or replacement](/cost/garage-door-openers/) when the motor is the issue.",
      },
    ],
  };
}

export { SERVICES };
