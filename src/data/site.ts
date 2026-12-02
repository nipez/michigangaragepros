export const SITE_NAME = "Michigan Garage Pros";
export const SITE_URL = "https://michigangaragepros.com";

export const SERVICE_OPTIONS = [
  "Garage Door Repair",
  "Broken Spring",
  "Garage Door Opener",
  "New Door Installation",
  "Maintenance",
  "Emergency Service",
  "Other",
] as const;

export const ISSUE_OPTIONS = [
  "Door won't open",
  "Door won't close",
  "Broken spring",
  "Opener isn't working",
  "Door is damaged",
  "Need replacement",
  "Routine maintenance",
  "Other",
] as const;

/** How soon the homeowner needs help — stored on leads.timing as urgency. */
export const TIMING_OPTIONS = [
  "Today / Emergency",
  "This week",
  "Flexible",
] as const;

export const STEP_TITLES = [
  "",
  "What do you need help with?",
  "What's happening?",
  "Where are you located?",
  "How can a pro reach you?",
  "How soon do you need help?",
] as const;

export const STEP_SUBS = [
  "",
  "Choose the service closest to your problem.",
  "This helps pros come prepared.",
  "We'll match you with companies serving your ZIP.",
  "Local pros will use this to send your quote.",
  "Pros prioritize emergency and same-day requests.",
] as const;

export const PRO_BENEFITS = [
  "Free leads routed to your inbox",
  "Reply to reviews from your manage page",
  "Embed a “Find us on MGP” review badge on your website",
  "Track listing views and performance",
  "Update logo, photos, and trust credentials",
  "Upgrade to Featured when you want more demand",
] as const;

export const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Enter Your ZIP or City",
    desc: "See garage-door companies serving your area right away.",
  },
  {
    step: "02",
    title: "Compare Local Pros",
    desc: "Compare companies, services, and service areas.",
  },
  {
    step: "03",
    title: "Connect & Get the Job Done",
    desc: "Request a quote or contact the professional directly.",
  },
] as const;

export const HOW_IT_WORKS_PROS = [
  {
    step: "01",
    title: "Find & Claim",
    desc: "Search for your business, submit a free claim, and we verify ownership — usually within one business day.",
  },
  {
    step: "02",
    title: "Manage Your Page",
    desc: "Update services, photos, trust credentials, reply to reviews, and grab your embeddable review badge from your private manage link.",
  },
  {
    step: "03",
    title: "Get Leads & Grow",
    desc: "Quote requests route to your inbox. Track performance, put your MGP badge on your site, then Feature for Sponsored placement.",
  },
] as const;

export const COMMON_PROBLEMS = [
  "Door won't open or close",
  "Door is off track",
  "Loud grinding or squeaking",
  "Damaged panels or dents",
  "Door reverses before closing",
  "Worn rollers, cables, or hinges",
] as const;

/** Maps common-problem chips on service pages to consumer guides. */
export const COMMON_PROBLEM_GUIDES: Record<
  (typeof COMMON_PROBLEMS)[number],
  { slug: string; blurb: string }
> = {
  "Door won't open or close": {
    slug: "garage-door-wont-open-or-close",
    blurb: "Safe checks before you call a pro",
  },
  "Door is off track": {
    slug: "garage-door-off-track",
    blurb: "Why forcing it makes things worse",
  },
  "Loud grinding or squeaking": {
    slug: "garage-door-noisy-grinding-squeaking",
    blurb: "What the sound usually means",
  },
  "Damaged panels or dents": {
    slug: "garage-door-dent-panel-repair-or-replace",
    blurb: "Repair vs replace after impact",
  },
  "Door reverses before closing": {
    slug: "garage-door-reverses-before-closing",
    blurb: "Sensors, limits, and binding",
  },
  "Worn rollers, cables, or hinges": {
    slug: "garage-door-rollers-cables-hinges-wear",
    blurb: "Catch wear before a bigger failure",
  },
};

export const TRUST_POINTS = [
  {
    id: "local",
    title: "Local Pros",
    desc: "Find companies serving your city and surrounding communities.",
  },
  {
    id: "compare",
    title: "Compare Your Options",
    desc: "See services, locations, and company information in one place.",
  },
  {
    id: "free",
    title: "Free for Homeowners",
    desc: "Find and contact local professionals without paying a marketplace fee.",
  },
  {
    id: "real",
    title: "Real Local Businesses",
    desc: "Profiles are built around actual garage-door service companies.",
  },
] as const;
