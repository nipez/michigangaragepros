/**
 * Growth / SEO priorities for Michigan Garage Pros.
 * Focus: problem+place demand → directory → Featured (then CPL).
 */

export const PRIORITY_CITY_SLUGS = [
  "detroit",
  "grand-rapids",
  "lansing",
  "ann-arbor",
  "warren",
  "sterling-heights",
  "troy",
  "kalamazoo",
  "flint",
  "holland",
  "traverse-city",
  "saginaw",
  "livonia",
  "dearborn",
  "rochester-hills",
  "farmington-hills",
  "novi",
  "wyoming",
  "southfield",
  "midland",
] as const;

export type FeaturedPlanId = "city" | "metro" | "statewide";

export type FeaturedPlan = {
  id: FeaturedPlanId;
  name: string;
  priceMonthly: number;
  blurb: string;
  includes: string[];
};

/** Early monetization while SEO compounds — Stripe checkout wires to these ids. */
export const FEATURED_PLANS: FeaturedPlan[] = [
  {
    id: "city",
    name: "City Featured",
    priceMonthly: 149,
    blurb: "Top placement on one Michigan city page and matching ZIP results.",
    includes: [
      "Featured Pro badge (labeled Sponsored)",
      "Priority card on that city hub",
      "Listed first in related ZIP searches when possible",
    ],
  },
  {
    id: "metro",
    name: "Metro Featured",
    priceMonthly: 299,
    blurb: "Stand out across a full metro (e.g. Metro Detroit or Grand Rapids).",
    includes: [
      "Everything in City Featured",
      "Coverage across the metro’s priority cities",
      "Homepage / service-page rotation eligibility",
    ],
  },
  {
    id: "statewide",
    name: "Statewide Featured",
    priceMonthly: 499,
    blurb: "Maximum exposure for multi-location Michigan operators.",
    includes: [
      "Everything in Metro Featured",
      "Statewide directory boost",
      "Priority on major service landing pages",
    ],
  },
];

export type CitySeoSection = {
  heading: string;
  /** Markdown-style [label](/path/) links are rendered as internal links. */
  paragraphs: string[];
};

export type CitySeoCopy = {
  /** Full SERP <title> when set (skips the layout brand suffix). */
  title?: string;
  /** Meta / OG description when set; otherwise intro is reused. */
  description?: string;
  /** Visible H1 override for hub pages. */
  h1?: string;
  intro: string;
  /** Extra local content blocks (neighborhoods, climate, costs) on strong hubs. */
  localSections?: CitySeoSection[];
  faqs: { question: string; answer: string }[];
};

/** Unique copy for highest-volume city hubs (problem + place SEO). */
export const CITY_SEO: Record<string, CitySeoCopy> = {
  detroit: {
    title: "Best Garage Door Companies in Detroit, MI | Compare Metro Pros",
    description:
      "Compare garage door companies in Detroit and Metro Detroit — services, service areas, and claimed directory profiles. See how to shortlist local pros; for repair costs and same-day service, use our Detroit repair page.",
    h1: "Best Garage Door Companies in Detroit, MI",
    intro:
      "Detroit and inner-ring Metro homes — brick bungalows, alley and detached garages, and attached two-cars toward Dearborn, Warren, and Livonia — face lake-plain winters, road salt, and freeze-thaw heave that wear hardware faster on older stock. This hub helps you compare real directory companies for repair, springs, openers, installation, and new doors — not book a single contractor sight unseen. Shortlist by service tags, whether they list your ZIP, and claimed profiles before you call or request a quote. When you need pricing bands, common fixes, and same-day options, open [Detroit garage door repair](/cities/detroit/garage-door-repair/) instead of expecting dollar ranges on a company directory page.",
    localSections: [
      {
        heading: "Neighborhoods and nearby Metro areas we cover",
        paragraphs: [
          "This hub serves Detroit city routes plus nearby demand toward [Dearborn](/cities/dearborn/), [Warren](/cities/warren/), [Livonia](/cities/livonia/), [Southfield](/cities/southfield/), and Royal Oak. Confirm whether your ZIP sits inside each company’s regular Metro route — alley and side-drive addresses especially for evening emergency calls.",
          "Already know the job? Jump to [Detroit repair](/cities/detroit/garage-door-repair/), [broken springs](/cities/detroit/broken-springs/), [openers](/cities/detroit/garage-door-openers/), [installation](/cities/detroit/garage-door-installation/), [maintenance](/cities/detroit/maintenance/), or [emergency service](/cities/detroit/emergency-service/). Broader Metro coverage: [Southeast Michigan](/regions/southeast/).",
        ],
      },
      {
        heading: "Climate and housing stock that stress Detroit doors",
        paragraphs: [
          "Older detached and alley garages often run thin single-layer doors, aging extension or torsion springs, and openers without battery backup. Cold snaps bond weather seals to uneven slabs; forcing the opener then snaps springs or strips gears. Road salt and grit from plowed corridors accelerate roller, cable, and bottom-bracket corrosion.",
          "Attached two-car doors in newer or renovated stock still fail when seals flatten, springs are unmatched to door weight, or photo eyes sit in plow piles. If the door already will not move, try the [diagnoser](/diagnose/) or read [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before raising force settings.",
        ],
      },
      {
        heading: "How to choose a garage door company in Detroit",
        paragraphs: [
          "Match each card’s service tags to your job — repair, [broken springs](/cities/detroit/broken-springs/), [openers](/cities/detroit/garage-door-openers/), [installation](/cities/detroit/garage-door-installation/), or [emergency service](/cities/detroit/emergency-service/) — instead of calling every general contractor ad. Confirm Detroit or your suburb ZIP is listed in the profile service area, especially for alley and side-drive addresses.",
          "Prefer claimed listings with a clear phone and written-estimate language when you can. Compare at least two companies on non-emergency work. Featured Pros are sponsored placements on this directory; organic cards stay relevance-based. Michigan Garage Pros does not perform repairs — we help you compare local companies.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Detroit?",
        answer:
          "Browse the Detroit listings below, filter by the service you need, and confirm each profile lists your ZIP in its service area. Claimed profiles and explicit service tags are useful signals before you call or use Get a Free Quote.",
      },
      {
        question: "Which Detroit garage door companies serve my neighborhood?",
        answer:
          "Open each profile’s service area and cross streets — Metro routes differ for city vs Dearborn, Warren, Livonia, and Southfield. Nearby community links on this page jump to other indexable hubs when you want more options.",
      },
      {
        question: "How much does garage door repair cost in Detroit?",
        answer:
          "This hub focuses on comparing companies, not pricing tables. For typical cost planning, same-day notes, and repair-specific FAQs, open [Detroit garage door repair](/cities/detroit/garage-door-repair/) and the statewide [/cost/](/cost/) guides — then request written local quotes.",
      },
      {
        question: "Do Detroit listings include emergency or same-day service?",
        answer:
          "Many Metro Detroit companies note emergency or flexible scheduling on their profiles. Confirm after-hours coverage and rates with the company you shortlist; urgency details belong on the repair page and your quote request.",
      },
      {
        question: "What should I look for in a Detroit garage door company profile?",
        answer:
          "Services that match your problem, a service area that includes your address, and a claimed listing with contact info you can verify. Ask for written estimates that separate parts and labor before you book non-emergency work.",
      },
      {
        question: "Can I request quotes from multiple Detroit companies?",
        answer:
          "Yes. Shortlist from the directory below or send one Get a Free Quote request with your Metro Detroit ZIP and a short description. Photos help pros confirm they are the right fit before they roll.",
      },
      {
        question: "Is Michigan Garage Pros a garage door company in Detroit?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings. Featured Pros are sponsored placements.",
      },
    ],
  },
  "grand-rapids": {
    title: "Best Garage Door Companies in Grand Rapids, MI | Compare Local Pros",
    description:
      "Compare garage door companies in Grand Rapids and Kent County — services, service areas, and claimed profiles on Michigan Garage Pros. Learn how to choose a local pro; for repair costs and same-day help, see the Grand Rapids repair page.",
    h1: "Best Garage Door Companies in Grand Rapids, MI",
    intro:
      "Grand Rapids and greater Kent County put garage doors through lake-effect winters, road salt, and daily cycles on everything from Eastown bungalows to Cascade and Ada subdivision two-cars. Use this directory hub to compare real companies for repair, broken springs, opener installs, and new doors — not to guess pricing from a single ad. Shortlist by service tags, whether they list your ZIP, and claimed profiles before you call or request a quote. For typical cost bands, winter failure notes, and same-day repair options, open [Grand Rapids garage door repair](/cities/grand-rapids/garage-door-repair/) instead of treating this page as a repair quote sheet.",
    localSections: [
      {
        heading: "Neighborhoods and nearby areas we cover",
        paragraphs: [
          "Homeowners search this hub for help across downtown and near-eastside streets, the West Side, and suburban routes toward [Wyoming](/cities/wyoming/), Kentwood, Walker, Grandville, and [Holland](/cities/holland/). Many listings also note travel into Ottawa County lakeshore ZIPs — confirm your address on each profile before you wait on a tech outside their normal route.",
          "When you already know the job type, jump straight to [Grand Rapids repair](/cities/grand-rapids/garage-door-repair/), [broken springs](/cities/grand-rapids/broken-springs/), [openers](/cities/grand-rapids/garage-door-openers/), [installation](/cities/grand-rapids/garage-door-installation/), [maintenance](/cities/grand-rapids/maintenance/), or [emergency service](/cities/grand-rapids/emergency-service/). West Michigan region coverage lives on the [West Michigan hub](/regions/west/).",
        ],
      },
      {
        heading: "Local climate and housing-stock notes",
        paragraphs: [
          "Lake-effect snow and humidity off Lake Michigan wear weather seals, cables, and rollers faster than dry inland winters. Freeze-thaw heave on older slabs makes doors bind; new-build insulated doors still snap springs when daily cycles stack up without a balance check. Salt film from plowed arterials accelerates hardware corrosion on high-mileage openers.",
          "Housing stock here mixes older wood and steel doors on city lots with heavier insulated sectionals in growth corridors. Thin single-layer doors struggle on polar-vortex mornings; insulated doors still need healthy seals and springs. For cold-season habits, see the [winter maintenance checklist](/blog/winter-garage-door-maintenance-checklist-michigan/) and [winter open troubleshooting](/blog/garage-door-wont-open-winter-michigan/).",
        ],
      },
      {
        heading: "How to choose a garage door company in Grand Rapids",
        paragraphs: [
          "Match service tags to your job — repair, [broken springs](/cities/grand-rapids/broken-springs/), [openers](/cities/grand-rapids/garage-door-openers/), [installation](/cities/grand-rapids/garage-door-installation/), [maintenance](/cities/grand-rapids/maintenance/), or [emergency service](/cities/grand-rapids/emergency-service/) — and confirm Kent County or lakeshore ZIPs on each profile before you wait on a tech.",
          "Prefer claimed listings with clear contact info and written-estimate language. Compare two or more companies on non-emergency work. Featured Pros are sponsored placements; organic cards stay relevance-based. Michigan Garage Pros is a directory, not a contractor.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Grand Rapids?",
        answer:
          "Browse listings below, match services to your problem, and confirm your ZIP is in each profile’s service area. Claimed profiles and explicit repair or installation tags help you shortlist before you call.",
      },
      {
        question: "Which Grand Rapids companies serve Wyoming, Kentwood, and Walker?",
        answer:
          "Many West Michigan profiles list suburban ZIPs alongside Grand Rapids proper. Use nearby community links and each service area — do not assume every Grand Rapids-tagged company routes every evening corridor the same way.",
      },
      {
        question: "How much does garage door repair cost in Grand Rapids?",
        answer:
          "Company hubs avoid dollar planning tables. For repair-focused cost notes, climate context, and same-day guidance, open [Grand Rapids garage door repair](/cities/grand-rapids/garage-door-repair/) and statewide [/cost/](/cost/) guides, then request written local quotes.",
      },
      {
        question: "Who should I call for garage door springs in Grand Rapids?",
        answer:
          "Filter listings for repair or open [Grand Rapids broken springs](/cities/grand-rapids/broken-springs/) after you confirm ZIP coverage. Never wind a torsion spring yourself — schedule a listed company when you hear a bang or the door will not lift.",
      },
      {
        question: "Can I get free quotes from Grand Rapids garage door companies?",
        answer:
          "Yes. Use Get a Free Quote with your Kent County ZIP or call companies from their profiles once you shortlist by service and coverage.",
      },
      {
        question: "What is a Featured Pro on Michigan Garage Pros?",
        answer:
          "Featured Pros are sponsored placements on this directory. Organic listings stay relevance-based — compare both, but always verify service area and written estimates with the company you choose.",
      },
      {
        question: "Is Michigan Garage Pros a garage door company in Grand Rapids?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings. Featured Pros are sponsored placements.",
      },
    ],
  },
  lansing: {
    intro:
      "Lansing-area garage doors take a beating from mid-Michigan freeze-thaw cycles, lake-effect moisture, and the mix of older ranches, campus rentals near East Lansing, and newer subdivisions toward Delta Township and Okemos. Springs snap after hard winters, weather seals freeze to uneven slabs, and openers struggle when rollers gum up with road salt. Use Michigan Garage Pros to compare repair, spring, opener, and installation companies that serve Lansing, East Lansing, Holt, and nearby ZIP codes — then shortlist by service tags, claimed profiles, and whether they list your suburb before you request a quote.",
    faqs: [
      {
        question: "How much does garage door repair cost in Lansing?",
        answer:
          "Spring replacement and opener repairs are the most common mid-Michigan jobs; pricing depends on door weight, parts, and whether the visit is same-day. Request quotes from more than one Lansing-area pro with photos so you can compare labor and parts line items.",
      },
      {
        question: "Are there emergency garage door techs in Lansing?",
        answer:
          "Several listings note emergency or flexible scheduling. Check profiles for after-hours notes, or submit a quote with ASAP timing so pros know you need a fast response across Lansing or East Lansing.",
      },
      {
        question: "Which nearby cities do Lansing garage door companies cover?",
        answer:
          "Many mid-Michigan pros also serve East Lansing, Holt, Okemos, Haslett, and Delta Township. Confirm your ZIP on each profile or use Find Pros so you are not waiting on a tech outside their normal route.",
      },
      {
        question: "How should I compare garage door pros in Lansing?",
        answer:
          "Match the service tag to your job (springs vs new door vs opener), confirm they serve your ZIP, and prefer clear written estimates. Featured Pros are sponsored placements; organic cards stay relevance-based.",
      },
    ],
  },
  "ann-arbor": {
    intro:
      "Ann Arbor and Washtenaw County homeowners can compare garage door repair and installation companies serving Ann Arbor, Ypsilanti, Saline, and nearby communities — then connect for a free quote.",
    faqs: [
      {
        question: "Do Ann Arbor companies install new garage doors?",
        answer:
          "Yes — look for New Door Installation on company cards, or use Find Pros with that service selected.",
      },
      {
        question: "How do I choose a garage door company in Ann Arbor?",
        answer:
          "Compare services, service area, and whether the listing is claimed. Featured Pros are sponsored placements; organic results stay relevance-based.",
      },
    ],
  },
  warren: {
    title: "Best Garage Door Companies in Warren, MI | Compare Macomb Pros",
    description:
      "Compare garage door companies serving Warren and Macomb County — services, service areas, and claimed directory listings. Learn how to shortlist local pros; for repair costs and same-day service, visit the Warren repair page.",
    h1: "Best Garage Door Companies in Warren, MI",
    intro:
      "Warren’s postwar ranch homes, brick bungalows, and denser Macomb corridors put single- and double-car doors through daily cycles — and Metro Detroit winters punish seals, springs, and sensors with freeze-thaw and salt spray off Van Dyke and I-696. This hub is for comparing real directory companies that serve Warren, Center Line, Sterling Heights, and nearby suburbs: match service tags, confirm your ZIP, and favor claimed profiles before you call. When you need repair pricing bands and same-day notes, use [Warren garage door repair](/cities/warren/garage-door-repair/) rather than expecting cost tables on a company directory page.",
    localSections: [
      {
        heading: "Neighborhoods and nearby areas served",
        paragraphs: [
          "This hub covers Warren city routes plus nearby Center Line demand and cross-town travel toward [Sterling Heights](/cities/sterling-heights/), [Troy](/cities/troy/), and [Detroit](/cities/detroit/). Confirm whether your ZIP sits inside each company’s regular Macomb route — especially for evening emergency calls.",
          "Known job type? Open [Warren repair](/cities/warren/garage-door-repair/), [broken springs](/cities/warren/broken-springs/), [openers](/cities/warren/garage-door-openers/), [installation](/cities/warren/garage-door-installation/), [maintenance](/cities/warren/maintenance/), or [emergency service](/cities/warren/emergency-service/). Broader Metro coverage: [Southeast Michigan](/regions/southeast/).",
        ],
      },
      {
        heading: "Climate and housing stock that stress Warren doors",
        paragraphs: [
          "Older ranch doors and aging torsion springs fail when temperatures plunge overnight. Salt spray and grit from major corridors accelerate roller and hinge wear. Photo eyes near the floor blind easily after plow piles and ice chunks — a “broken opener” is often a sensor or frozen seal problem first.",
          "Many Warren homes still run single-layer or lightly insulated doors that sweat and freeze on attached-garage slabs. If panels are rusting or sections no longer match, compare repair against a new insulated door using the [repair vs replace guide](/blog/repair-vs-replace-garage-door-michigan/) and local installation quotes.",
        ],
      },
      {
        heading: "How to choose a garage door company in Warren",
        paragraphs: [
          "Filter listings by the service you need — repair, [broken springs](/cities/warren/broken-springs/), [openers](/cities/warren/garage-door-openers/), [installation](/cities/warren/garage-door-installation/), or [emergency service](/cities/warren/emergency-service/) — and read each profile’s Macomb service area before you book evening work.",
          "Prefer claimed listings with verifiable phone numbers and written-estimate language. Compare multiple companies on non-urgent jobs. Featured Pros are sponsored placements; organic cards stay relevance-based. Michigan Garage Pros does not perform repairs.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Warren?",
        answer:
          "Browse Warren listings below, match services to your problem, and confirm your ZIP appears in each profile’s service area. Claimed profiles and clear service tags help you shortlist before you call.",
      },
      {
        question: "Do Warren garage door companies serve Sterling Heights and Troy?",
        answer:
          "Many Macomb and Oakland listings cover neighboring cities. Use nearby community links and each service area — evening routes may prioritize one corridor over another.",
      },
      {
        question: "How much does garage door repair cost in Warren?",
        answer:
          "This hub compares companies, not prices. For repair cost planning and same-day notes, open [Warren garage door repair](/cities/warren/garage-door-repair/) and statewide [/cost/](/cost/) guides, then request written local quotes.",
      },
      {
        question: "Is same-day garage door service available in Warren?",
        answer:
          "Several listings note emergency or flexible scheduling on their profiles. Confirm coverage and after-hours rates with the company you choose — urgency details fit better on the repair page and your quote request.",
      },
      {
        question: "What should I verify on a Warren company profile?",
        answer:
          "Services that match your job, a service area that includes your address, and whether the listing is claimed with contact info you can verify. Ask for written estimates before non-emergency work.",
      },
      {
        question: "Can I request a free garage door quote in Warren?",
        answer:
          "Yes. Start Get a Free Quote with your ZIP and a short description, or call companies from their profiles after you shortlist.",
      },
      {
        question: "Is Michigan Garage Pros a contractor in Warren?",
        answer:
          "No — we are a Michigan directory. We help homeowners compare local pros and help companies claim and feature listings.",
      },
    ],
  },
  "sterling-heights": {
    title: "Best Garage Door Companies in Sterling Heights, MI | Compare Macomb Pros",
    description:
      "Compare garage door companies in Sterling Heights and Macomb County — services, service areas, and claimed profiles. Learn how to choose a local pro; for repair costs and same-day help, see the Sterling Heights repair page.",
    h1: "Best Garage Door Companies in Sterling Heights, MI",
    intro:
      "Sterling Heights sits in the heart of Macomb County’s residential grid — large subdivision doors, attached two-car garages, and plenty of daily opener cycles from Lakeside-area and Hall Road corridors. Michigan winters here mean ice on weather seals, weak remote batteries, and spring fatigue when doors have not been balanced since the last tune-up. Use this hub to compare directory companies that serve Sterling Heights, Utica, Shelby Township, and Warren — check service tags, ZIP coverage, and claimed profiles before you call. For repair cost planning and same-day options, open [Sterling Heights garage door repair](/cities/sterling-heights/garage-door-repair/) instead of treating this page as a pricing sheet.",
    localSections: [
      {
        heading: "Neighborhoods and nearby Macomb routes",
        paragraphs: [
          "Homeowners use this page for subdivision ZIPs across Sterling Heights plus travel toward Utica, Shelby Township, [Warren](/cities/warren/), and [Troy](/cities/troy/). Confirm Hall Road–corridor vs southern Warren routing on each profile — travel windows vary for after-hours calls.",
          "Service shortcuts: [Sterling Heights repair](/cities/sterling-heights/garage-door-repair/), [broken springs](/cities/sterling-heights/broken-springs/), [openers](/cities/sterling-heights/garage-door-openers/), [installation](/cities/sterling-heights/garage-door-installation/), [maintenance](/cities/sterling-heights/maintenance/), and [emergency](/cities/sterling-heights/emergency-service/). Metro context: [Southeast Michigan](/regions/southeast/).",
        ],
      },
      {
        heading: "Climate and door types in Sterling Heights",
        paragraphs: [
          "Insulated two-car doors are common in newer sections, but they still snap springs after heavy daily cycles and freeze-thaw. Ice bonding on weather seals and snow-buried photo eyes create “opener failure” calls that cleaning and a gentle ice break often explain — until a bang or crooked door points to springs or cables.",
          "Salt and grit from major arterials wear rollers and hinges. Mid-season lubrication and a balance check (opener disconnected) catch problems before a polar vortex morning. Pair local repair with the [winter checklist](/blog/winter-garage-door-maintenance-checklist-michigan/) when the door still moves.",
        ],
      },
      {
        heading: "How to choose a garage door company in Sterling Heights",
        paragraphs: [
          "Match listings to your job — repair, [broken springs](/cities/sterling-heights/broken-springs/), [openers](/cities/sterling-heights/garage-door-openers/), [installation](/cities/sterling-heights/garage-door-installation/), [maintenance](/cities/sterling-heights/maintenance/), or [emergency service](/cities/sterling-heights/emergency-service/) — and confirm Hall Road–corridor or southern Warren ZIPs on each profile.",
          "Prefer claimed listings, written estimates, and at least two comparisons on non-emergency work. Featured Pros are sponsored placements; organic cards stay relevance-based. Michigan Garage Pros is a directory, not a contractor.",
        ],
      },
    ],
    faqs: [
      {
        question: "Which garage door companies serve Sterling Heights?",
        answer:
          "Listings below include companies that name Sterling Heights as a home city or service area. Nearby links cover Warren, Troy, Utica, and Shelby Township when those hubs are indexable — confirm your ZIP on each profile.",
      },
      {
        question: "How do I shortlist Sterling Heights garage door pros?",
        answer:
          "Match service tags to your problem, confirm travel to your subdivision ZIP, and favor claimed profiles with clear contact info. Compare written estimates when the job is not an emergency.",
      },
      {
        question: "How much does garage door repair cost in Sterling Heights?",
        answer:
          "Company hubs do not carry repair pricing tables. Open [Sterling Heights garage door repair](/cities/sterling-heights/garage-door-repair/) and [/cost/](/cost/) guides for planning bands, then request written local quotes.",
      },
      {
        question: "Do Sterling Heights listings cover springs and openers?",
        answer:
          "Most full-service Macomb profiles tag repair, springs, or openers. Use city service pages such as broken springs or openers after you confirm ZIP coverage on the company profile.",
      },
      {
        question: "Is emergency garage door service available in Sterling Heights?",
        answer:
          "Several listings note emergency or same-day scheduling on their profiles. Confirm after-hours rates with the company you shortlist rather than assuming every Macomb route covers every evening ZIP.",
      },
      {
        question: "Can I get a free quote in Sterling Heights?",
        answer:
          "Yes. Use Get a Free Quote with your ZIP or contact a company from its profile after you verify services and service area.",
      },
      {
        question: "Do Sterling Heights companies also cover Warren?",
        answer:
          "Often yes — many Macomb pros list both cities. Still verify your exact address; evening routes may prioritize one corridor over another.",
      },
    ],
  },
  troy: {
    title: "Best Garage Door Companies in Troy, MI | Compare Oakland Pros",
    description:
      "Compare garage door companies in Troy and northern Oakland County — services, service areas, and claimed listings on Michigan Garage Pros. Learn how to choose a local pro; for repair costs and same-day service, use the Troy repair page.",
    h1: "Best Garage Door Companies in Troy, MI",
    intro:
      "Troy and northern Oakland County homes — from Big Beaver corridor townhomes to larger subdivision doors toward Rochester Road — see heavy daily use and sharp winter temperature swings that stress torsion springs and insulated panels. Ice buildup, salt corrosion on hardware, and aging openers without battery backup are why homeowners shop for qualified local companies, not random cold calls. Compare directory listings for Troy, Clawson, Birmingham-adjacent ZIPs, and Rochester Hills by service tags, service area, and claimed status before you call. For repair pricing notes and same-day guidance, open [Troy garage door repair](/cities/troy/garage-door-repair/) rather than expecting cost tables here.",
    localSections: [
      {
        heading: "Neighborhoods and nearby Oakland cities",
        paragraphs: [
          "This hub serves Troy proper plus routes toward Rochester Hills, [Sterling Heights](/cities/sterling-heights/), Clawson, and Birmingham-adjacent streets. Confirm whether your ZIP is on the tech’s regular northern Oakland loop before booking evening work.",
          "Jump to [Troy repair](/cities/troy/garage-door-repair/), [broken springs](/cities/troy/broken-springs/), [openers](/cities/troy/garage-door-openers/), [installation](/cities/troy/garage-door-installation/), [maintenance](/cities/troy/maintenance/), or [emergency](/cities/troy/emergency-service/). Regional scan: [Southeast Michigan](/regions/southeast/).",
        ],
      },
      {
        heading: "Climate and housing notes for Troy doors",
        paragraphs: [
          "Insulated doors are common on newer builds, but high-cycle openers and tired springs still fail on the coldest mornings. Townhome and condo doors see frequent daily cycles; larger subdivision doors pick up salt corrosion on bottom brackets and rollers along plowed arterials.",
          "Battery backup matters during Oakland County ice storms — backup helps only when the door is balanced. Pair opener shopping with [battery backup guidance](/blog/garage-door-opener-battery-backup-michigan/) and the [winter open guide](/blog/garage-door-wont-open-winter-michigan/) when remotes die but the wall button still works.",
        ],
      },
      {
        heading: "How to choose a garage door company in Troy",
        paragraphs: [
          "Confirm northern Oakland ZIP coverage, then match tags to repair, [broken springs](/cities/troy/broken-springs/), [openers](/cities/troy/garage-door-openers/), [installation](/cities/troy/garage-door-installation/), [maintenance](/cities/troy/maintenance/), or [emergency service](/cities/troy/emergency-service/).",
          "Prefer claimed profiles, written scopes, and side-by-side comparisons on non-urgent jobs. Featured Pros are sponsored placements; organic listings stay relevance-based. Michigan Garage Pros does not sell doors or repairs.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Troy?",
        answer:
          "Browse Troy listings below, confirm your ZIP is in each profile’s service area, and match services to springs, openers, repair, or installation. Claimed profiles with clear contact info help you shortlist.",
      },
      {
        question: "Which Troy companies install new garage doors?",
        answer:
          "Look for New Door Installation on company cards or open the Troy installation service page after you confirm ZIP coverage. Compare multiple installers on curb appeal and insulation specs, not just price alone.",
      },
      {
        question: "How much does garage door repair cost in Troy?",
        answer:
          "This directory hub does not list repair dollar bands. For cost planning, winter notes, and same-day repair guidance, open [Troy garage door repair](/cities/troy/garage-door-repair/) and [/cost/](/cost/) guides, then request written local quotes.",
      },
      {
        question: "Do Troy garage door pros serve Rochester Hills and Sterling Heights?",
        answer:
          "Many northern Oakland and Macomb listings cover neighboring cities. Check each profile’s service area and nearby community links on this page.",
      },
      {
        question: "How do I find opener specialists in Troy?",
        answer:
          "Filter listings for opener service or open the Troy openers city page. Confirm they serve your ZIP and ask for written diagnosis notes before parts are ordered.",
      },
      {
        question: "Can I request multiple quotes in Troy?",
        answer:
          "Yes. Shortlist from the companies below or send one Get a Free Quote request so local pros can follow up once you have compared services and coverage.",
      },
      {
        question: "Is Michigan Garage Pros a Troy garage door company?",
        answer:
          "No — we are a statewide directory that helps you compare local pros and helps companies claim or feature their listings. Featured Pros are sponsored placements.",
      },
    ],
  },
  kalamazoo: {
    title: "Best Garage Door Companies in Kalamazoo, MI | Compare Local Pros",
    description:
      "Compare garage door companies in Kalamazoo and Portage — services, service areas, and claimed profiles on Michigan Garage Pros. Learn how to choose a Southwest Michigan pro; for repair costs and same-day help, see the Kalamazoo repair page.",
    h1: "Best Garage Door Companies in Kalamazoo, MI",
    intro:
      "Kalamazoo and Portage garages deal with Southwest Michigan lake-effect snow, freeze-thaw heave on slabs, and a housing mix of older bungalows near downtown plus larger subdivision doors toward Portage, Oshtemo, and Texas Township. Climate and daily cycles punish hardware, but this page is for comparing directory companies — not for repair pricing tables. Shortlist Kalamazoo-area listings by service tags, ZIP coverage, and claimed profiles before you call. When you need cost bands, common fixes, and same-day repair notes, open [Kalamazoo garage door repair](/cities/kalamazoo/garage-door-repair/) instead of expecting dollar ranges on a company hub.",
    localSections: [
      {
        heading: "Neighborhoods and nearby Southwest Michigan routes",
        paragraphs: [
          "Homeowners use this hub for Kalamazoo proper plus Portage, Oshtemo, Texas Township, and routes toward [Battle Creek](/cities/battle-creek/) when a profile lists those ZIPs. Confirm whether your township address is on each company’s regular Southwest Michigan loop before booking evening work.",
          "Known job type? Open [Kalamazoo repair](/cities/kalamazoo/garage-door-repair/), [broken springs](/cities/kalamazoo/broken-springs/), [openers](/cities/kalamazoo/garage-door-openers/), [installation](/cities/kalamazoo/garage-door-installation/), [maintenance](/cities/kalamazoo/maintenance/), or [emergency service](/cities/kalamazoo/emergency-service/). Region context: [Southwest Michigan](/regions/southwest/).",
        ],
      },
      {
        heading: "Local climate and housing-stock notes",
        paragraphs: [
          "Lake-effect snow and freeze-thaw heave make doors bind on older slabs; forcing the opener then snaps springs or strips gears. Storm outages kill remotes and expose openers without battery backup. Salt and grit from plowed arterials accelerate roller and hinge wear on high-mileage doors.",
          "Downtown and near-campus stock often runs thinner single-layer doors; Portage and Texas Township subdivisions more often have insulated two-cars that still need healthy seals and balanced springs. For cold-season habits, see the [winter maintenance checklist](/blog/winter-garage-door-maintenance-checklist-michigan/) and [cold-weather failures](/blog/cold-weather-garage-door-failures-michigan/).",
        ],
      },
      {
        heading: "How to choose a garage door company in Kalamazoo",
        paragraphs: [
          "Match listings to repair, [broken springs](/cities/kalamazoo/broken-springs/), [openers](/cities/kalamazoo/garage-door-openers/), [installation](/cities/kalamazoo/garage-door-installation/), [maintenance](/cities/kalamazoo/maintenance/), or [emergency service](/cities/kalamazoo/emergency-service/) — and confirm Portage, Oshtemo, or Texas Township ZIPs on each profile.",
          "Prefer claimed listings with written-estimate language and compare two companies on non-emergency jobs. Featured Pros are sponsored placements; organic cards stay relevance-based.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Kalamazoo?",
        answer:
          "Browse listings below, match services to your problem, and confirm your township ZIP on each profile’s service area. Claimed profiles help you shortlist before you call or use Get a Free Quote.",
      },
      {
        question: "Do Kalamazoo companies serve Portage and Texas Township?",
        answer:
          "Many Southwest Michigan listings cover Portage, Oshtemo, and Texas Township. Always confirm your exact ZIP — evening routes may prioritize one corridor over another.",
      },
      {
        question: "How much does garage door repair cost in Kalamazoo?",
        answer:
          "Company hubs avoid repair pricing tables. Open [Kalamazoo garage door repair](/cities/kalamazoo/garage-door-repair/) and [/cost/](/cost/) guides for planning bands, then request written local quotes.",
      },
      {
        question: "Are there garage door installers in Kalamazoo?",
        answer:
          "Yes — look for New Door Installation on company cards or open the Kalamazoo installation city page after you verify ZIP coverage.",
      },
      {
        question: "What winter issues should I ask Kalamazoo companies about?",
        answer:
          "Seals freezing to the floor, snow-blocked photo eyes, and spring fatigue after cold snaps are common Southwest Michigan topics — discuss symptoms on the repair page or your quote request, not as a price estimate here.",
      },
      {
        question: "Can I get free quotes from Kalamazoo garage door companies?",
        answer:
          "Yes. Use Get a Free Quote with your ZIP or call companies from their profiles once you shortlist by service and coverage.",
      },
      {
        question: "Is Michigan Garage Pros a garage door company in Kalamazoo?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings.",
      },
    ],
  },
  flint: {
    intro:
      "Flint and Genesee County garage doors face harsh mid-Michigan winters, older housing stock with aging springs and tracks, and plenty of daily wear on attached-garage ranches across the city and suburbs like Flushing, Grand Blanc, and Burton. Broken torsion springs, frayed cables, and openers that strain on unbalanced doors are the jobs homeowners search for most after a cold snap. Compare repair, spring, opener, and emergency-capable companies on Michigan Garage Pros, verify they list Flint or your ZIP, and send a quote with photos so pros can bring the right parts.",
    faqs: [
      {
        question: "Who fixes broken garage door springs in Flint?",
        answer:
          "Open Broken Springs under Services or browse Flint companies tagged for repair, then request a quote with your ZIP. Never try to wind a torsion spring yourself.",
      },
      {
        question: "Is emergency garage door service available in Flint?",
        answer:
          "Some Genesee County listings note emergency or same-day options. Mention if the door is stuck open for security reasons and ask about after-hours rates up front.",
      },
      {
        question: "Which suburbs are covered with Flint garage door pros?",
        answer:
          "Many companies also serve Burton, Grand Blanc, Flushing, Swartz Creek, and nearby townships. Check each profile’s service area or search Find Pros with your ZIP.",
      },
    ],
  },
  "traverse-city": {
    title: "Best Garage Door Companies in Traverse City, MI | Compare Local Pros",
    description:
      "Compare garage door companies in Traverse City and Grand Traverse County — services, service areas, and claimed directory profiles. Learn how to choose a Northern Michigan pro; for repair costs and same-day help, see the Traverse City repair page.",
    h1: "Best Garage Door Companies in Traverse City, MI",
    intro:
      "Traverse City and Grand Traverse–area doors take long Up North winters, bay-effect snow, and a mix of year-round homes plus seasonal cottages that sit unused for weeks then cycle hard on arrival weekend. That climate context matters when you pick a company, not when you memorize repair price bands on a directory hub. Compare listings for repair, springs, openers, and installation on Michigan Garage Pros — confirm ZIP coverage and travel windows before you call. For typical cost planning, cold-weather failure notes, and same-day repair options, open [Traverse City garage door repair](/cities/traverse-city/garage-door-repair/).",
    localSections: [
      {
        heading: "Neighborhoods and nearby Grand Traverse routes",
        paragraphs: [
          "This hub covers Traverse City proper plus Acme, Elk Rapids, Interlochen, Kingsley, and routes toward Cadillac and Petoskey when each profile includes those ZIPs. Northern Michigan travel windows matter — confirm evening or weekend coverage before you wait on a tech outside the core city route.",
          "Service shortcuts: [Traverse City repair](/cities/traverse-city/garage-door-repair/), [broken springs](/cities/traverse-city/broken-springs/), [openers](/cities/traverse-city/garage-door-openers/), [installation](/cities/traverse-city/garage-door-installation/), [maintenance](/cities/traverse-city/maintenance/), and [emergency](/cities/traverse-city/emergency-service/). Region hub: [Northern Michigan](/regions/north/).",
        ],
      },
      {
        heading: "Climate and housing stock Up North",
        paragraphs: [
          "Bay-effect snow, deep freezes, and wind-driven ice bond bottom seals to slabs and bury photo eyes. Seasonal cottages that sit cold for weeks then get heavy weekend use are hard on springs already near end-of-life. Longer rural driveways and salted county roads accelerate roller and bottom-bracket corrosion.",
          "Stock ranges from older single-layer doors on in-town lots to heavier insulated doors on peninsula and hillside builds. Thin doors sweat and freeze; insulated doors still fail when seals flatten. If the door will not open after a cold snap, use the [diagnoser](/diagnose/) or [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before forcing the opener.",
        ],
      },
      {
        heading: "How to choose a garage door company in Traverse City",
        paragraphs: [
          "Northern Michigan travel windows vary — confirm Acme, Interlochen, Kingsley, or peninsula ZIPs on each profile before you book evening work. Match tags to repair, [broken springs](/cities/traverse-city/broken-springs/), [openers](/cities/traverse-city/garage-door-openers/), [installation](/cities/traverse-city/garage-door-installation/), [maintenance](/cities/traverse-city/maintenance/), or [emergency service](/cities/traverse-city/emergency-service/).",
          "Prefer claimed listings with written estimates. Featured Pros are sponsored placements; organic cards stay relevance-based. Michigan Garage Pros does not perform repairs.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Traverse City?",
        answer:
          "Browse listings below, match services to your job, and confirm your Northern Michigan ZIP and realistic travel windows on each profile — especially for peninsula or seasonal-cottage addresses.",
      },
      {
        question: "Do Traverse City companies serve Acme, Interlochen, and Kingsley?",
        answer:
          "Many Grand Traverse listings include surrounding towns when profiles list those ZIPs. Always verify coverage on the company profile before you wait on a tech outside the core city route.",
      },
      {
        question: "How much does garage door repair cost in Traverse City?",
        answer:
          "This hub focuses on company comparison, not pricing. Open [Traverse City garage door repair](/cities/traverse-city/garage-door-repair/) and [/cost/](/cost/) guides for planning bands and travel notes, then request written local quotes.",
      },
      {
        question: "Why won’t my Traverse City garage door open in the cold?",
        answer:
          "Frozen seals, snow-blocked sensors, weak batteries, and worn springs are common Up North issues — troubleshoot basics safely, then shortlist a listed company or use the repair page for job-specific guidance.",
      },
      {
        question: "Is same-day garage door service available in Traverse City?",
        answer:
          "Several listings note emergency or flexible scheduling on their profiles. Confirm same-day windows and after-hours rates with the company you choose; weather and distance still matter in Northern Michigan.",
      },
      {
        question: "Can I get a free garage door quote in Traverse City?",
        answer:
          "Yes. Use Get a Free Quote with your ZIP and symptoms, or call a company from its profile after you confirm service tags and coverage.",
      },
      {
        question: "Is Michigan Garage Pros a Traverse City garage door company?",
        answer:
          "No — we are a statewide directory that helps homeowners compare local pros and helps companies claim or feature their listings.",
      },
    ],
  },
  holland: {
    title: "Best Garage Door Companies in Holland, MI | Ottawa County Pros",
    description:
      "Compare garage door companies in Holland and Ottawa County — services, service areas, and claimed profiles on Michigan Garage Pros. Learn how to choose a lakeshore pro; for repair costs and same-day service, see the Holland repair page.",
    h1: "Best Garage Door Companies in Holland, MI",
    intro:
      "Holland and Ottawa County lakeshore homes take lake-effect snow, wind-driven ice off Lake Michigan, and freeze-thaw that bonds weather seals to slabs overnight. That climate shapes which companies make sense for your ZIP — but repair dollar bands belong on our repair lander, not on a company directory hub. Compare real listings for repair, springs, openers, and installation on Michigan Garage Pros; shortlist by service tags, service area toward Zeeland, Hudsonville, and Grand Haven, and claimed profiles before you call. For costs, common fixes, and same-day notes, open [Holland garage door repair](/cities/holland/garage-door-repair/).",
    localSections: [
      {
        heading: "Neighborhoods and nearby lakeshore routes",
        paragraphs: [
          "This hub covers Holland city routes plus Zeeland, Hudsonville, and travel toward Grand Haven and [Grand Rapids](/cities/grand-rapids/) when each profile includes those ZIPs. Confirm lakeshore vs inland routing on each listing — evening emergency windows vary across Ottawa County.",
          "Known job type? Open [Holland repair](/cities/holland/garage-door-repair/), [broken springs](/cities/holland/broken-springs/), [openers](/cities/holland/garage-door-openers/), [installation](/cities/holland/garage-door-installation/), [maintenance](/cities/holland/maintenance/), or [emergency service](/cities/holland/emergency-service/). Broader West Michigan coverage: [West Michigan hub](/regions/west/).",
        ],
      },
      {
        heading: "Lakeshore climate and housing-stock notes",
        paragraphs: [
          "Lake-effect snow and humidity off Lake Michigan wear weather seals, cables, and rollers faster than dry inland winters. Freeze-thaw heave on older slabs makes doors bind; forcing the opener then snaps springs or strips gears. Salt film from plowed lakeshore arterials accelerates hardware corrosion on high-mileage openers.",
          "Housing stock mixes older wood and thin steel doors on in-town lots with heavier insulated sectionals in growth corridors toward Zeeland and Hudsonville. Thin single-layer doors struggle on polar-vortex mornings; insulated doors still need healthy seals and balanced springs. Pair local repair with the [winter checklist](/blog/winter-garage-door-maintenance-checklist-michigan/) when the door still moves.",
        ],
      },
      {
        heading: "How to choose a garage door company in Holland",
        paragraphs: [
          "Confirm lakeshore vs inland ZIP routing on each profile, then match tags to repair, [broken springs](/cities/holland/broken-springs/), [openers](/cities/holland/garage-door-openers/), [installation](/cities/holland/garage-door-installation/), [maintenance](/cities/holland/maintenance/), or [emergency service](/cities/holland/emergency-service/).",
          "Prefer claimed listings with written estimates and compare two companies on non-emergency work. Featured Pros are sponsored placements; organic cards stay relevance-based.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Holland?",
        answer:
          "Browse Holland listings below, match services to your problem, and confirm Ottawa County or lakeshore ZIPs on each profile’s service area before you call or use Get a Free Quote.",
      },
      {
        question: "Do Holland companies serve Zeeland and Hudsonville?",
        answer:
          "Many West Michigan profiles include Zeeland, Hudsonville, and Grand Haven when listed in their service area. Verify your exact ZIP on each company profile.",
      },
      {
        question: "How much does garage door repair cost in Holland?",
        answer:
          "Company hubs do not list repair pricing tables. Open [Holland garage door repair](/cities/holland/garage-door-repair/) and [/cost/](/cost/) guides for planning bands, then request written local quotes.",
      },
      {
        question: "Who repairs garage door springs in Holland?",
        answer:
          "Filter listings for repair or open [Holland broken springs](/cities/holland/broken-springs/) after you confirm ZIP coverage. Never wind a torsion spring yourself.",
      },
      {
        question: "Why do Holland garage doors fail more in winter?",
        answer:
          "Lake-effect cold, ice-bonded seals, salt-worn rollers, and freeze-thaw heave stress hardware — use that context to pick a company with the right services, and use the repair page for job-specific troubleshooting and cost planning.",
      },
      {
        question: "Can I get a free garage door quote in Holland?",
        answer:
          "Yes. Use Get a Free Quote with your Ottawa County ZIP or call companies from their profiles once you shortlist by service and coverage.",
      },
      {
        question: "Is Michigan Garage Pros a garage door company in Holland?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings.",
      },
    ],
  },
  saginaw: {
    intro:
      "Compare garage door companies serving Saginaw and the Great Lakes Bay Region — repair, springs, openers, and installation for Saginaw, Bay City, and nearby mid-Michigan towns.",
    faqs: [
      {
        question: "Is same-day garage door service available in Saginaw?",
        answer:
          "Several listings note emergency or flexible scheduling. Mention ASAP on your quote request so pros can confirm travel time.",
      },
      {
        question: "How do I find spring repair in Saginaw?",
        answer:
          "Use the broken springs Saginaw city service page, or filter Find Pros for spring help with a local ZIP.",
      },
    ],
  },
  livonia: {
    intro:
      "Livonia and western Wayne County residents can browse garage door repair and installation companies that serve Livonia, Westland, Farmington, and nearby Metro Detroit suburbs.",
    faqs: [
      {
        question: "Which companies serve Livonia garage doors?",
        answer:
          "The listings on this page include companies that name Livonia as a home city or service area. Nearby city links cover Farmington Hills, Novi, and Dearborn.",
      },
      {
        question: "Can I get a free quote for Livonia?",
        answer:
          "Yes. Start Get a Free Quote with your ZIP, or contact a company from its profile.",
      },
    ],
  },
  dearborn: {
    intro:
      "Find garage door pros serving Dearborn and Downriver / western Wayne communities. Compare local repair, opener, and installation companies, then request a quote.",
    faqs: [
      {
        question: "Do Dearborn companies offer emergency service?",
        answer:
          "Check profiles marked for emergency or same-day help, or submit a quote with ASAP timing.",
      },
      {
        question: "How do I compare Dearborn garage door companies?",
        answer:
          "Look at services, service area, phone, and whether the listing is claimed. Featured Pros are sponsored placements.",
      },
    ],
  },
  "rochester-hills": {
    intro:
      "Rochester Hills and northern Oakland County homeowners can compare garage door repair, springs, and new-door companies serving Rochester Hills, Troy, and nearby suburbs.",
    faqs: [
      {
        question: "Who installs garage doors in Rochester Hills?",
        answer:
          "Open the installation city service page for Rochester Hills, or look for New Door Installation on company cards below.",
      },
      {
        question: "Are there opener specialists near Rochester Hills?",
        answer:
          "Yes — use the opener repair city page or Find Pros with opener service selected and your ZIP.",
      },
    ],
  },
  "farmington-hills": {
    intro:
      "Farmington Hills and western Oakland County see a steady mix of insulated two-car doors on subdivision homes and older single-layer doors that struggle through freeze-thaw season. Ice on seals along Orchard Lake and Grand River corridors, salt-worn rollers, and openers without backup during storm outages drive a lot of repair and upgrade calls. Browse garage door companies serving Farmington Hills, Farmington, Novi, and Livonia-area ZIPs on Michigan Garage Pros — compare repair vs installation tags, confirm your neighborhood is in-route, then request a quote from the shortlist that fits.",
    faqs: [
      {
        question: "How do I find garage door repair in Farmington Hills?",
        answer:
          "Use the Farmington Hills repair service page or enter your ZIP on Find Pros to see companies listing repair work for western Oakland County.",
      },
      {
        question: "Do Farmington Hills companies replace springs and openers?",
        answer:
          "Most full-service listings cover torsion springs, opener diagnosis, and hardware. Jump to the broken springs or openers city pages if you already know the failure.",
      },
      {
        question: "How should I compare pros in Farmington Hills?",
        answer:
          "Check service area against your ZIP, match skills to the job, and ask for written estimates that separate parts and labor. Featured Pros are sponsored directory placements.",
      },
    ],
  },
  novi: {
    title: "Best Garage Door Companies in Novi, MI | Compare Western Oakland Pros",
    description:
      "Compare garage door companies in Novi and western Oakland County — services, service areas, and claimed profiles. Learn how to shortlist local pros; for repair costs and same-day help, see the Novi repair page.",
    h1: "Best Garage Door Companies in Novi, MI",
    intro:
      "Novi’s newer subdivisions and larger insulated doors still face classic Michigan problems: springs that fail after heavy daily cycles, weather seals that freeze on heated-slab garages, and openers that quit during power outages when battery backup was never installed. Homeowners near Twelve Oaks, Northville-adjacent streets, and Wixom use this hub to compare directory companies serving Novi, Wixom, and Farmington Hills — not to read repair price tables. Shortlist by service tags, ZIP coverage, and claimed profiles before you call. For cost bands and same-day repair notes, open [Novi garage door repair](/cities/novi/garage-door-repair/).",
    localSections: [
      {
        heading: "Neighborhoods and nearby western Oakland areas",
        paragraphs: [
          "This hub covers Novi subdivisions plus travel toward [Farmington Hills](/cities/farmington-hills/), Northville, Wixom, and [Canton](/cities/canton/) when listings include those ZIPs. Confirm your address on each profile — western Oakland routes are dense, but evening emergency windows still vary.",
          "Service pages: [Novi repair](/cities/novi/garage-door-repair/), [broken springs](/cities/novi/broken-springs/), [openers](/cities/novi/garage-door-openers/), [installation](/cities/novi/garage-door-installation/), and [maintenance](/cities/novi/maintenance/). Emergency city coverage may stay thinner than repair — use statewide [emergency service](/emergency-service/) or neighboring hubs like [Troy](/cities/troy/emergency-service/) when you need after-hours help. Region: [Southeast Michigan](/regions/southeast/).",
        ],
      },
      {
        heading: "Climate and housing stock around Novi",
        paragraphs: [
          "Heated slabs and tight insulated doors still freeze bottom seals overnight; forcing the opener tears rubber and strains motors. Newer homes often have quieter belt or wall-mount openers — great until a spring fails and the door becomes too heavy to lift. Power outages during ice storms strand cars when battery backup was never installed.",
          "Compare opener types and winter behavior in our [opener buyer guide](/blog/chain-vs-belt-vs-wall-mount-garage-door-opener-michigan/) and [insulated door guide](/blog/insulated-garage-doors-michigan/). Commercial or light-industrial bays near major corridors can also use the [commercial repair guide](/blog/commercial-garage-door-repair-michigan/).",
        ],
      },
      {
        heading: "How to choose a garage door company in Novi",
        paragraphs: [
          "Confirm western Oakland ZIP coverage, then match tags to [Novi repair](/cities/novi/garage-door-repair/), [broken springs](/cities/novi/broken-springs/), [openers](/cities/novi/garage-door-openers/), [installation](/cities/novi/garage-door-installation/), or [maintenance](/cities/novi/maintenance/). Emergency city coverage may stay thinner — check neighboring hubs when after-hours help is critical.",
          "Prefer claimed profiles and written estimates. Featured Pros are sponsored placements; organic listings stay relevance-based. Michigan Garage Pros does not perform repairs.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compare garage door companies in Novi?",
        answer:
          "Browse Novi listings below, match services to repair, springs, openers, or installation, and confirm your ZIP on each profile’s service area before you call.",
      },
      {
        question: "Do Novi companies cover Northville, Wixom, and Farmington Hills?",
        answer:
          "Many western Oakland listings include neighboring suburbs when their service area lists those ZIPs. Verify your address on each profile before you wait on a tech.",
      },
      {
        question: "How much does garage door repair cost in Novi?",
        answer:
          "This company hub does not list repair dollar bands. Open [Novi garage door repair](/cities/novi/garage-door-repair/) and [/cost/](/cost/) guides for planning, then request written local quotes.",
      },
      {
        question: "Can I request multiple quotes in Novi?",
        answer:
          "Yes. Shortlist from the directory below or send one Get a Free Quote request after you compare services and coverage.",
      },
      {
        question: "When should Novi homeowners consider a full door replacement?",
        answer:
          "When panels are rusted, insulation is outdated, or mismatched sections make repeated repairs uneconomical — compare installation-tagged companies and ask for written bids against patch repairs.",
      },
      {
        question: "Do Novi pros install openers with battery backup?",
        answer:
          "Many opener and installation listings quote modern units with backup — confirm on the company profile and ask about outage behavior when you request a quote.",
      },
      {
        question: "Is Michigan Garage Pros a Novi garage door company?",
        answer:
          "No — we are a statewide directory that helps you compare local pros and helps companies claim or feature their listings.",
      },
    ],
  },
  wyoming: {
    intro:
      "Wyoming and greater Grand Rapids homeowners can compare garage door repair and installation companies serving Wyoming, Kentwood, Grandville, and nearby West Michigan neighborhoods.",
    faqs: [
      {
        question: "Is Wyoming covered by Grand Rapids garage door companies?",
        answer:
          "Often yes — many West Michigan pros list both. This page focuses on companies that serve Wyoming directly.",
      },
      {
        question: "Where do I go for broken spring help in Wyoming?",
        answer:
          "Open the broken springs Wyoming service page or browse companies tagged for repair/springs below.",
      },
    ],
  },
  southfield: {
    intro:
      "Southfield sits at a busy Oakland–Wayne crossroads — condo and townhome doors, office-park adjacent homes, and older steel doors that see freeze-thaw stress every winter off the Lodge and I-696. Sensors clogged with snow, noisy rollers after salt season, and doors stuck open after a snapped spring are frequent reasons residents search for same-day help. Use Michigan Garage Pros to compare repair, opener, and installation companies serving Southfield, Oak Park, Lathrup Village, and nearby suburbs, then verify service area and emergency notes before you request a quote.",
    faqs: [
      {
        question: "How do I get emergency garage door service in Southfield?",
        answer:
          "Filter for emergency-ready listings, confirm after-hours rates, and note urgency on your quote request so pros know if the door is stuck open overnight.",
      },
      {
        question: "What repairs are common for Southfield garage doors?",
        answer:
          "Broken springs, misaligned photo eyes after storms, and worn rollers on high-cycle doors are typical. Older single-layer doors may also need panel or full-door quotes after impact damage.",
      },
      {
        question: "How do I compare Southfield garage door companies?",
        answer:
          "Match the service tag to your job, confirm they serve your ZIP (not only downtown Detroit), and compare written estimates. Featured Pros are sponsored placements on this directory.",
      },
    ],
  },
  midland: {
    intro:
      "Midland-area doors deal with Great Lakes Bay cold snaps, wind-driven snow, and a mix of subdivision two-car garages and older attached doors that have never had a professional balance check. Springs fail when doors bind on frost-heaved slabs; openers without battery backup leave homeowners locked out during storm outages. Compare garage door companies for repair, springs, openers, and installation serving Midland, nearby Bay Region towns, and surrounding townships on Michigan Garage Pros — confirm travel windows for your ZIP, then request a quote with a clear description of the problem.",
    faqs: [
      {
        question: "Do Midland pros travel to nearby towns?",
        answer:
          "Check each profile’s service area or search Find Pros with your ZIP — travel windows can vary outside the city, especially for evening emergency calls.",
      },
      {
        question: "How do I choose a Midland garage door company?",
        answer:
          "Match services to your job, confirm they serve your ZIP, ask about parts warranty, and compare a couple of quotes before you book non-emergency work.",
      },
      {
        question: "Are spring and opener repairs available in Midland?",
        answer:
          "Yes — most full-service Bay Region listings cover torsion springs and opener diagnosis. Use the city service pages for broken springs or openers if you already know the failure mode.",
      },
    ],
  },
};

export function getCitySeo(slug: string): CitySeoCopy | undefined {
  return CITY_SEO[slug];
}

/**
 * Unique city × service lander copy. Keyed as `${citySlug}/${serviceSlug}` so
 * the same pattern extends to other markets without templated filler.
 * Prefer live directory counts / company names in the page component — do not
 * hardcode inventable stats here. Use {{proCount}} in intro when needed.
 */
export type CityServiceSeoCopy = {
  title?: string;
  description?: string;
  h1?: string;
  intro: string;
  localSections?: CitySeoSection[];
  faqs: { question: string; answer: string }[];
};

export const CITY_SERVICE_SEO: Record<string, CityServiceSeoCopy> = {
  "grand-rapids/garage-door-repair": {
    title:
      "Garage Door Repair in Grand Rapids, MI: Costs & Same-Day Service",
    description:
      "Grand Rapids garage door repair costs, common spring and opener fixes, lake-effect winter issues, and same-day options from local directory pros. Compare listings and request free quotes.",
    h1: "Garage Door Repair in Grand Rapids, MI: Costs & Same-Day Service",
    intro:
      "Looking for garage door repair in Grand Rapids? This page lists {{proCount}} directory companies that tag repair for Grand Rapids and nearby West Michigan routes — Wyoming, Kentwood, Walker, Grandville, and Holland-area ZIPs when each profile includes them. Lake-effect winters, road salt, and daily cycles on Eastown bungalows through Cascade and Ada two-cars drive most spring, roller, and opener calls. Michigan Garage Pros is a directory — compare listings, then call or request a free quote.",
    // Cost ranges are rendered from getLocalizedCostTable (not hardcoded here)
    // so narrative and the on-page cost snapshot cannot drift.
    localSections: [
      {
        heading: "Common failure causes in Kent County weather and housing stock",
        paragraphs: [
          "Lake-effect snow and humidity off Lake Michigan wear weather seals, cables, and rollers faster than dry inland winters. Freeze-thaw heave on older slabs makes doors bind overnight; forcing the opener then snaps springs or strips gears. Salt film from plowed arterials accelerates hardware corrosion on high-mileage openers along Beltline and downtown corridors.",
          "Housing stock here mixes older wood and thin steel doors on city lots with heavier insulated sectionals in growth corridors. Thin single-layer doors struggle on polar-vortex mornings; insulated doors still need healthy seals and balanced springs. If the door already will not move, try the [interactive diagnoser](/diagnose/) or read [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before you raise force settings.",
        ],
      },
      {
        heading: "Permits and code notes for Grand Rapids-area repairs",
        paragraphs: [
          "Like-for-like residential repairs — springs, rollers, cables, seals, or an opener swap on an existing circuit — usually do not require a building permit in Grand Rapids or most Kent County townships, but rules can differ when the opening is reframed, a new electrical circuit is added, or the door size changes. Confirm with the City of Grand Rapids or your township building department before install day if the scope goes beyond hardware repair.",
          "Safety reverse and photo-eye alignment still matter after any opener work. Ask the company to demonstrate closing force and sensor function before they leave, and keep the written invoice that lists parts and labor separately.",
        ],
      },
      {
        heading: "How to shortlist Grand Rapids repair companies on this directory",
        paragraphs: [
          "Open a profile to confirm your ZIP is in-route, match the service tag to the job (repair vs springs vs openers), and prefer clear written estimates. Featured Pros are sponsored placements; organic cards stay relevance-based. When you already know the failure mode, also check [Grand Rapids broken springs](/cities/grand-rapids/broken-springs/), [openers](/cities/grand-rapids/garage-door-openers/), or [emergency service](/cities/grand-rapids/emergency-service/).",
          "Broader West Michigan coverage: [West Michigan hub](/regions/west/) and the [Grand Rapids city hub](/cities/grand-rapids/). Statewide company browsing: [Michigan garage door companies](/companies/).",
        ],
      },
    ],
    faqs: [
      {
        question: "Who does garage door repair in Grand Rapids?",
        answer:
          "This page lists directory companies that serve Grand Rapids and tag garage door repair (or a closely related service). Open a profile to confirm your ZIP, or browse the Grand Rapids city hub for all local listings.",
      },
      {
        question: "How much does garage door repair cost in Grand Rapids?",
        answer:
          "Use typical planning ranges only — diagnosis often plans in the low hundreds, hardware repairs often span a few hundred dollars, and matched torsion spring pairs commonly plan in the mid-hundreds before urgency. Photos and a clear description help pros quote accurately. Michigan Garage Pros does not set prices.",
      },
      {
        question: "Why do Grand Rapids garage doors fail more in winter?",
        answer:
          "Lake-effect cold, ice-bonded seals, salt-worn rollers, and freeze-thaw slab heave raise the load on springs and openers. Clear ice gently and wipe photo eyes before assuming the motor failed — then call a pro if you heard a bang or the door is crooked.",
      },
      {
        question: "Do I need a permit for garage door repair in Grand Rapids?",
        answer:
          "Routine like-for-like repairs usually do not, but new openings, structural changes, or new opener circuits may. Confirm with the City of Grand Rapids or your township when the job goes beyond hardware repair.",
      },
      {
        question: "Can I get same-day garage door repair in Grand Rapids?",
        answer:
          "Several West Michigan listings note emergency or flexible scheduling. Mention ASAP timing, whether the door is stuck open, and your cross streets so dispatch can confirm same-day windows and after-hours rates.",
      },
      {
        question: "How do I get a free repair quote in Grand Rapids?",
        answer:
          "Open a company profile to call them, or use Get a Free Quote with your Kent County ZIP and a short description of the problem. Photos of the door and opener help pros arrive prepared.",
      },
      {
        question: "Is Michigan Garage Pros a Grand Rapids garage door company?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings. Featured Pros are sponsored placements.",
      },
    ],
  },
  "traverse-city/garage-door-repair": {
    title:
      "Garage Door Repair in Traverse City, MI: Costs & Same-Day Service",
    description:
      "Traverse City garage door repair costs, cold-weather and cottage-season failures, travel-window notes for Grand Traverse, and same-day options from local directory pros. Free quotes.",
    h1: "Garage Door Repair in Traverse City, MI: Costs & Same-Day Service",
    intro:
      "Looking for garage door repair in Traverse City? This page lists {{proCount}} directory companies that tag repair for Traverse City and Grand Traverse–area routes — including Acme, Elk Rapids, Interlochen, Kingsley, Cadillac, and Petoskey when each profile includes those ZIPs. Long Up North winters, lake-effect snow off the bay, and a mix of year-round homes plus seasonal cottages drive spring snaps, frozen seals, and opener failures. Michigan Garage Pros is a directory — compare listings, then call or request a free quote.",
    // Cost ranges are rendered from getLocalizedCostTable (not hardcoded here)
    // so narrative and the on-page cost snapshot cannot drift.
    localSections: [
      {
        heading: "Common failure causes in Grand Traverse climate and housing stock",
        paragraphs: [
          "Bay-effect snow, deep freezes, and wind-driven ice bond bottom seals to slabs and bury photo eyes. Seasonal homes that sit unused for weeks then cycle hard on arrival weekend are hard on springs that were already near end-of-life. Longer rural driveways and salted county roads accelerate roller and bottom-bracket corrosion.",
          "Stock ranges from older single-layer doors on in-town lots to heavier insulated doors on newer builds toward the peninsula and hillside subdivisions. Thin doors sweat and freeze; insulated doors still fail when seals flatten or springs are unmatched to door weight. If the door will not open after a cold snap, use the [diagnoser](/diagnose/) or [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before forcing the opener.",
        ],
      },
      {
        heading: "Permits and code notes for Traverse City-area repairs",
        paragraphs: [
          "Like-for-like residential garage door repairs — springs, hardware, seals, or swapping an opener onto an existing receptacle — typically do not need a building permit in Traverse City or most Grand Traverse townships. New door openings, structural framing changes, or new dedicated opener circuits can trigger permit or inspection requirements. Confirm with the City of Traverse City or your township building department when the scope is more than hardware repair.",
          "After opener work, ask the technician to demonstrate safety reverse and photo-eye alignment. Keep a written invoice that separates parts, labor, and any travel fee for your address.",
        ],
      },
      {
        heading: "How to shortlist Traverse City repair companies on this directory",
        paragraphs: [
          "Confirm your ZIP and whether evening or weekend travel is realistic for Northern Michigan routes. Match the tag to the job — repair, [broken springs](/cities/traverse-city/broken-springs/), [openers](/cities/traverse-city/garage-door-openers/), or [emergency service](/cities/traverse-city/emergency-service/) — and ask for written estimates that list travel separately when you are outside the core Traverse City route.",
          "City-wide browsing: [Traverse City hub](/cities/traverse-city/). Region context: [Northern Michigan](/regions/north/). Statewide directory: [Michigan garage door companies](/companies/).",
        ],
      },
    ],
    faqs: [
      {
        question: "Who does garage door repair in Traverse City?",
        answer:
          "This page lists directory companies that serve Traverse City and tag garage door repair. Open a profile to confirm your ZIP and travel window, especially for Acme, Interlochen, Kingsley, or peninsula addresses.",
      },
      {
        question: "How much does garage door repair cost in Traverse City?",
        answer:
          "Use typical planning ranges only — diagnosis often plans in the low hundreds and common hardware repairs often span a few hundred dollars before parts and travel. Northern Michigan trips outside the core city can add travel time. Get a written local estimate; the directory does not set prices.",
      },
      {
        question: "Do Traverse City pros cover surrounding towns?",
        answer:
          "Many listings also name nearby Grand Traverse–area communities such as Acme, Elk Rapids, Interlochen, Kingsley, Cadillac, or Petoskey. Always confirm your exact ZIP on the profile before you wait on a tech outside their normal route.",
      },
      {
        question: "Why won’t my Traverse City garage door open in the cold?",
        answer:
          "Frozen weather seals, snow-blocked sensors, weak remote batteries, and worn springs are the usual causes. Clear ice gently and try the wall button; stop and call a pro if you heard a bang or the door hangs crooked.",
      },
      {
        question: "Do I need a permit for garage door repair near Traverse City?",
        answer:
          "Routine like-for-like repairs usually do not. New openings, framing changes, or new electrical circuits may. Confirm with the City of Traverse City or your township when the job is more than hardware service.",
      },
      {
        question: "How do I get a free repair quote in Traverse City?",
        answer:
          "Call a company from its profile, or use Get a Free Quote with your Northern Michigan ZIP, urgency, and a short note about the symptoms. Photos of the opener and door help when travel distance is a factor.",
      },
      {
        question: "Is Michigan Garage Pros a Traverse City garage door company?",
        answer:
          "No — we are a statewide directory that helps homeowners compare local pros and helps companies claim or feature their listings.",
      },
    ],
  },
  "holland/garage-door-repair": {
    title:
      "Garage Door Repair in Holland, MI: Costs & Same-Day Service",
    description:
      "Holland garage door repair costs, lakeshore winter failures, common spring and opener fixes, and same-day service notes from local directory pros in Ottawa County. Request free quotes.",
    h1: "Garage Door Repair in Holland, MI: Costs & Same-Day Service",
    intro:
      "Looking for garage door repair in Holland? This page lists {{proCount}} directory companies that tag repair for Holland and nearby Ottawa County routes — Zeeland, Hudsonville, Grand Haven, and Grand Rapids–area ZIPs when each profile includes them. Lake-effect snow off Lake Michigan, freeze-thaw on older slabs, and salt film from lakeshore arterials drive most spring, roller, and opener calls. Michigan Garage Pros is a directory — compare listings, then call or request a free quote.",
    localSections: [
      {
        heading: "Common failure causes in Ottawa County weather and housing stock",
        paragraphs: [
          "Lake-effect snow and humidity off Lake Michigan wear weather seals, cables, and rollers faster than dry inland winters. Freeze-thaw heave on older slabs makes doors bind overnight; forcing the opener then snaps springs or strips gears. Salt film from plowed lakeshore corridors accelerates hardware corrosion on high-mileage openers.",
          "Housing stock here mixes older wood and thin steel doors on in-town lots with heavier insulated sectionals toward Zeeland and Hudsonville. Thin single-layer doors struggle on polar-vortex mornings; insulated doors still need healthy seals and balanced springs. If the door already will not move, try the [interactive diagnoser](/diagnose/) or read [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before you raise force settings.",
        ],
      },
      {
        heading: "Permits and code notes for Holland-area repairs",
        paragraphs: [
          "Like-for-like residential repairs — springs, rollers, cables, seals, or an opener swap on an existing circuit — usually do not require a building permit in Holland or most Ottawa County townships, but rules can differ when the opening is reframed, a new electrical circuit is added, or the door size changes. Confirm with the City of Holland or your township building department before install day if the scope goes beyond hardware repair.",
          "Safety reverse and photo-eye alignment still matter after any opener work. Ask the company to demonstrate closing force and sensor function before they leave, and keep the written invoice that lists parts and labor separately.",
        ],
      },
      {
        heading: "How to shortlist Holland repair companies on this directory",
        paragraphs: [
          "Open a profile to confirm your ZIP is in-route, match the service tag to the job (repair vs springs vs openers), and prefer clear written estimates. Featured Pros are sponsored placements; organic cards stay relevance-based. When you already know the failure mode, also check [Holland broken springs](/cities/holland/broken-springs/), [openers](/cities/holland/garage-door-openers/), or [emergency service](/cities/holland/emergency-service/).",
          "Broader West Michigan coverage: [West Michigan hub](/regions/west/) and the [Holland city hub](/cities/holland/). Statewide company browsing: [Michigan garage door companies](/companies/).",
        ],
      },
    ],
    faqs: [
      {
        question: "Who does garage door repair in Holland?",
        answer:
          "This page lists directory companies that serve Holland and tag garage door repair (or a closely related service). Open a profile to confirm your ZIP, or browse the Holland city hub for all local listings.",
      },
      {
        question: "How much does garage door repair cost in Holland?",
        answer:
          "Use typical planning ranges only — diagnosis often plans in the low hundreds, hardware repairs often span a few hundred dollars, and matched torsion spring pairs commonly plan in the mid-hundreds before urgency. Photos and a clear description help pros quote accurately. Michigan Garage Pros does not set prices.",
      },
      {
        question: "Why do Holland garage doors fail more in winter?",
        answer:
          "Lake-effect cold, ice-bonded seals, salt-worn rollers, and freeze-thaw slab heave raise the load on springs and openers. Clear ice gently and wipe photo eyes before assuming the motor failed — then call a pro if you heard a bang or the door is crooked.",
      },
      {
        question: "Do I need a permit for garage door repair in Holland?",
        answer:
          "Routine like-for-like repairs usually do not, but new openings, structural changes, or new opener circuits may. Confirm with the City of Holland or your township when the job goes beyond hardware repair.",
      },
      {
        question: "Can I get same-day garage door repair in Holland?",
        answer:
          "Several West Michigan listings note emergency or flexible scheduling. Mention ASAP timing, whether the door is stuck open, and your cross streets so dispatch can confirm same-day windows and after-hours rates.",
      },
      {
        question: "How do I get a free repair quote in Holland?",
        answer:
          "Open a company profile to call them, or use Get a Free Quote with your Ottawa County ZIP and a short description of the problem. Photos of the door and opener help pros arrive prepared.",
      },
      {
        question: "Is Michigan Garage Pros a Holland garage door company?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings. Featured Pros are sponsored placements.",
      },
    ],
  },
  "kalamazoo/garage-door-repair": {
    title:
      "Garage Door Repair in Kalamazoo, MI: Costs & Same-Day Service",
    description:
      "Kalamazoo garage door repair costs, freeze-thaw and storm-outage fixes, Portage-area service notes, and same-day options from local directory pros. Compare listings and get free quotes.",
    h1: "Garage Door Repair in Kalamazoo, MI: Costs & Same-Day Service",
    intro:
      "Looking for garage door repair in Kalamazoo? This page lists {{proCount}} directory companies that tag repair for Kalamazoo and nearby Southwest Michigan routes — Portage, Oshtemo, Texas Township, and Battle Creek–area ZIPs when each profile includes them. Lake-effect snow, freeze-thaw heave on slabs, and storm outages drive most spring, roller, and opener calls. Michigan Garage Pros is a directory — compare listings, then call or request a free quote.",
    localSections: [
      {
        heading: "Common failure causes in Southwest Michigan weather and housing stock",
        paragraphs: [
          "Lake-effect snow and freeze-thaw heave make doors bind on older slabs; forcing the opener then snaps springs or strips gears. Storm outages kill remotes and expose openers without battery backup. Salt and grit from plowed arterials accelerate roller and hinge wear on high-mileage doors toward Portage and Texas Township.",
          "Downtown and near-campus stock often runs thinner single-layer doors; subdivision two-cars still fail when seals flatten or springs are unmatched to door weight. If the door already will not move, try the [interactive diagnoser](/diagnose/) or read [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before you raise force settings.",
        ],
      },
      {
        heading: "Permits and code notes for Kalamazoo-area repairs",
        paragraphs: [
          "Like-for-like residential repairs — springs, rollers, cables, seals, or an opener swap on an existing receptacle — typically do not need a building permit in Kalamazoo or most nearby townships. New door openings, structural framing changes, or new dedicated opener circuits can trigger permit or inspection requirements. Confirm with the City of Kalamazoo or your township building department when the scope is more than hardware repair.",
          "After opener work, ask the technician to demonstrate safety reverse and photo-eye alignment. Keep a written invoice that separates parts, labor, and any travel fee for your address.",
        ],
      },
      {
        heading: "How to shortlist Kalamazoo repair companies on this directory",
        paragraphs: [
          "Confirm your ZIP — especially Portage, Oshtemo, or Texas Township — and match the tag to the job: repair, [broken springs](/cities/kalamazoo/broken-springs/), [openers](/cities/kalamazoo/garage-door-openers/), or [emergency service](/cities/kalamazoo/emergency-service/). Prefer clear written estimates and claimed profiles when you can.",
          "City-wide browsing: [Kalamazoo hub](/cities/kalamazoo/). Region context: [Southwest Michigan](/regions/southwest/). Statewide directory: [Michigan garage door companies](/companies/).",
        ],
      },
    ],
    faqs: [
      {
        question: "Who does garage door repair in Kalamazoo?",
        answer:
          "This page lists directory companies that serve Kalamazoo and tag garage door repair. Open a profile to confirm your ZIP, or browse the Kalamazoo city hub for all local listings.",
      },
      {
        question: "How much does garage door repair cost in Kalamazoo?",
        answer:
          "Use typical planning ranges only — diagnosis often plans in the low hundreds, hardware repairs often span a few hundred dollars, and matched torsion spring pairs commonly plan in the mid-hundreds before urgency. Photos help pros quote accurately. Michigan Garage Pros does not set prices.",
      },
      {
        question: "What winter issues hit Kalamazoo garage doors?",
        answer:
          "Seals freezing to the floor, weak remote batteries, snow-blocked photo eyes, and snapped springs after cold snaps are typical Southwest Michigan calls. Clear sensors of snow before assuming the opener failed.",
      },
      {
        question: "Do I need a permit for garage door repair in Kalamazoo?",
        answer:
          "Routine like-for-like repairs usually do not. New openings, framing changes, or new electrical circuits may. Confirm with the City of Kalamazoo or your township when the job is more than hardware service.",
      },
      {
        question: "Do Kalamazoo repair pros also serve Portage?",
        answer:
          "Many Southwest Michigan listings cover Portage, Oshtemo, and Texas Township. Always confirm your exact ZIP on the profile before you wait on a tech outside their normal route.",
      },
      {
        question: "How do I get a free repair quote in Kalamazoo?",
        answer:
          "Call a company from its profile, or use Get a Free Quote with your Southwest Michigan ZIP and a short note about the symptoms. Photos of the opener and door help pros arrive prepared.",
      },
      {
        question: "Is Michigan Garage Pros a Kalamazoo garage door company?",
        answer:
          "No — we are a statewide directory that helps homeowners compare local pros and helps companies claim or feature their listings.",
      },
    ],
  },
  "detroit/garage-door-repair": {
    title:
      "Garage Door Repair in Detroit, MI: Costs & Same-Day Service",
    description:
      "Detroit garage door repair costs, alley-garage and cold-snap fixes, common spring and cable jobs, and same-day or emergency options from Metro directory pros. Free quotes.",
    h1: "Garage Door Repair in Detroit, MI: Costs & Same-Day Service",
    intro:
      "Looking for garage door repair in Detroit? This page lists {{proCount}} directory companies that tag repair for Detroit and nearby Metro routes — Dearborn, Warren, Livonia, Southfield, and Royal Oak when each profile includes those ZIPs. Older alley and detached garages, sharp cold snaps, road salt, and freeze-thaw heave on uneven slabs drive most spring, cable, and opener calls. Michigan Garage Pros is a directory — compare listings, then call or request a free quote.",
    localSections: [
      {
        heading: "Common failure causes in Metro Detroit weather and housing stock",
        paragraphs: [
          "Older detached and alley garages often run thin single-layer doors, aging springs, and openers without battery backup. Cold snaps bond weather seals to uneven slabs; forcing the opener then snaps springs or strips gears. Road salt and grit from plowed corridors accelerate roller, cable, and bottom-bracket corrosion across city and inner-ring routes.",
          "Attached two-car doors in renovated or suburban-adjacent stock still fail when seals flatten, springs are unmatched to door weight, or photo eyes sit in plow piles. If the door already will not move, try the [interactive diagnoser](/diagnose/) or read [cold-weather garage door failures](/blog/cold-weather-garage-door-failures-michigan/) before you raise force settings.",
        ],
      },
      {
        heading: "Permits and code notes for Detroit-area repairs",
        paragraphs: [
          "Like-for-like residential repairs — springs, rollers, cables, seals, or an opener swap on an existing circuit — usually do not require a building permit in Detroit or most nearby suburbs, but rules can differ when the opening is reframed, a new electrical circuit is added, or the door size changes. Confirm with the City of Detroit or your suburb’s building department before install day if the scope goes beyond hardware repair.",
          "Safety reverse and photo-eye alignment still matter after any opener work. Ask the company to demonstrate closing force and sensor function before they leave, and keep the written invoice that lists parts and labor separately.",
        ],
      },
      {
        heading: "How to shortlist Detroit repair companies on this directory",
        paragraphs: [
          "Open a profile to confirm your ZIP is in-route — especially alley and side-drive addresses — match the service tag to the job, and prefer clear written estimates. Featured Pros are sponsored placements; organic cards stay relevance-based. When you already know the failure mode, also check [Detroit broken springs](/cities/detroit/broken-springs/), [openers](/cities/detroit/garage-door-openers/), or [emergency service](/cities/detroit/emergency-service/).",
          "Broader Metro coverage: [Southeast Michigan](/regions/southeast/) and the [Detroit city hub](/cities/detroit/). Statewide company browsing: [Michigan garage door companies](/companies/).",
        ],
      },
    ],
    faqs: [
      {
        question: "Who does garage door repair in Detroit?",
        answer:
          "This page lists directory companies that serve Detroit and tag garage door repair (or a closely related service). Open a profile to confirm your ZIP, or browse the Detroit city hub for all local listings.",
      },
      {
        question: "How much does garage door repair cost in Detroit?",
        answer:
          "Use typical planning ranges only — diagnosis often plans in the low hundreds, hardware repairs often span a few hundred dollars, and matched torsion spring pairs commonly plan in the mid-hundreds before urgency. Photos and a clear description help pros quote accurately. Michigan Garage Pros does not set prices.",
      },
      {
        question: "Why do Detroit garage doors fail more after cold snaps?",
        answer:
          "Older alley and detached garages, freeze-thaw on uneven slabs, salt-worn rollers, and ice-bonded seals raise the load on springs and openers. Clear ice gently and wipe photo eyes before assuming the motor failed — then call a pro if you heard a bang or the door is crooked.",
      },
      {
        question: "Do I need a permit for garage door repair in Detroit?",
        answer:
          "Routine like-for-like repairs usually do not, but new openings, structural changes, or new opener circuits may. Confirm with the City of Detroit or your suburb’s building department when the job goes beyond hardware repair.",
      },
      {
        question: "Can I get same-day garage door repair in Detroit?",
        answer:
          "Many Metro Detroit listings note emergency or flexible scheduling. Mention ASAP timing, whether the door is stuck open, and your cross streets so dispatch can confirm same-day windows and after-hours rates.",
      },
      {
        question: "How do I get a free repair quote in Detroit?",
        answer:
          "Open a company profile to call them, or use Get a Free Quote with your Metro Detroit ZIP and a short description of the problem. Photos of the door and opener help pros arrive prepared.",
      },
      {
        question: "Is Michigan Garage Pros a Detroit garage door company?",
        answer:
          "No — we are a statewide directory. We help homeowners compare local companies and help pros claim or feature their listings. Featured Pros are sponsored placements.",
      },
    ],
  },
};

export function cityServiceSeoKey(
  citySlug: string,
  serviceSlug: string,
): string {
  return `${citySlug}/${serviceSlug}`;
}

export function getCityServiceSeo(
  citySlug: string,
  serviceSlug: string,
): CityServiceSeoCopy | undefined {
  return CITY_SERVICE_SEO[cityServiceSeoKey(citySlug, serviceSlug)];
}
