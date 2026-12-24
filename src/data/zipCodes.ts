/**
 * Michigan ZIP → directory city slug.
 * Exact ZIPs preferred; 3-digit prefixes used as metro fallback.
 */

/** Common / representative ZIPs for cities in the directory. */
export const ZIP_TO_CITY_SLUG: Record<string, string> = {
  // Detroit
  "48201": "detroit",
  "48202": "detroit",
  "48205": "detroit",
  "48206": "detroit",
  "48207": "detroit",
  "48208": "detroit",
  "48209": "detroit",
  "48210": "detroit",
  "48211": "detroit",
  "48212": "detroit",
  "48213": "detroit",
  "48214": "detroit",
  "48215": "detroit",
  "48216": "detroit",
  "48217": "detroit",
  "48219": "detroit",
  "48221": "detroit",
  "48223": "detroit",
  "48224": "detroit",
  "48226": "detroit",
  "48227": "detroit",
  "48228": "detroit",
  "48234": "detroit",
  "48235": "detroit",

  // SE suburbs
  "48120": "dearborn",
  "48124": "dearborn",
  "48126": "dearborn",
  "48128": "dearborn",
  "48150": "livonia",
  "48152": "livonia",
  "48154": "livonia",
  "48331": "farmington-hills",
  "48334": "farmington-hills",
  "48335": "farmington-hills",
  "48336": "farmington-hills",
  "48306": "rochester-hills",
  "48307": "rochester-hills",
  "48309": "rochester-hills",
  "48033": "southfield",
  "48034": "southfield",
  "48075": "southfield",
  "48076": "southfield",
  "48374": "novi",
  "48375": "novi",
  "48377": "novi",
  "48187": "canton",
  "48188": "canton",
  "48185": "westland",
  "48186": "westland",
  "48067": "royal-oak",
  "48073": "royal-oak",
  "48009": "birmingham",
  "48326": "auburn-hills",
  "48340": "pontiac",
  "48341": "pontiac",
  "48342": "pontiac",
  "48035": "clinton-township",
  "48036": "clinton-township",
  "48038": "clinton-township",
  "48315": "shelby-township",
  "48316": "shelby-township",
  "48317": "shelby-township",
  "48042": "macomb",
  "48044": "macomb",
  "48089": "warren",
  "48091": "warren",
  "48092": "warren",
  "48093": "warren",
  "48310": "sterling-heights",
  "48312": "sterling-heights",
  "48313": "sterling-heights",
  "48314": "sterling-heights",
  "48083": "troy",
  "48084": "troy",
  "48085": "troy",
  "48098": "troy",
  "48017": "clawson",
  "48382": "commerce-township",
  "48322": "west-bloomfield",
  "48323": "west-bloomfield",
  "48324": "west-bloomfield",
  "48327": "waterford",
  "48328": "waterford",
  "48329": "waterford",
  "48180": "taylor",
  "48183": "trenton",
  "48225": "grosse-pointe-woods",
  "48236": "grosse-pointe-woods",
  "48066": "st-clair-shores",
  "48080": "st-clair-shores",
  "48081": "st-clair-shores",
  "48082": "st-clair-shores",
  "48178": "south-lyon",
  "48381": "milford",
  "48239": "redford",
  "48240": "redford",
  "48003": "almont",
  "48005": "almont",
  "48412": "attica",
  "48006": "avoca",
  "48028": "ira",
  "48039": "ira",
  "48059": "fort-gratiot",
  "48060": "port-huron",
  "48061": "port-huron",
  "48079": "st-clair",
  "48048": "new-haven",
  "48049": "kimball",
  "48050": "new-haven",
  "48461": "north-branch",
  "48446": "lapeer",

  // Ann Arbor / Livingston
  "48103": "ann-arbor",
  "48104": "ann-arbor",
  "48105": "ann-arbor",
  "48108": "ann-arbor",
  "48109": "ann-arbor",
  "48197": "ypsilanti",
  "48198": "ypsilanti",
  "48130": "dexter",
  "48169": "pinckney",
  "48114": "brighton",
  "48116": "brighton",
  "48843": "howell",
  "48855": "howell",
  "48161": "monroe",
  "48162": "monroe",

  // Flint / Genesee
  "48502": "flint",
  "48503": "flint",
  "48504": "flint",
  "48505": "flint",
  "48506": "flint",
  "48507": "flint",
  "48532": "flint",
  "48439": "grand-blanc",
  "48430": "fenton",
  "48423": "davison",
  "48420": "clio",

  // Tri-cities
  "48601": "saginaw",
  "48602": "saginaw",
  "48603": "saginaw",
  "48604": "saginaw",
  "48607": "saginaw",
  "48609": "saginaw",
  "48638": "saginaw",
  "48640": "midland",
  "48642": "midland",
  "48706": "bay-city",
  "48708": "bay-city",
  "48710": "bay-city",
  "48611": "auburn",
  "48623": "freeland",
  "48726": "cass-city",
  "48661": "west-branch",
  "48761": "west-branch",

  // Lansing / mid-MI
  "48901": "lansing",
  "48906": "lansing",
  "48910": "lansing",
  "48911": "lansing",
  "48912": "lansing",
  "48915": "lansing",
  "48917": "lansing",
  "48933": "lansing",
  "48823": "east-lansing",
  "48824": "east-lansing",
  "48825": "east-lansing",
  "48820": "dewitt",
  "48837": "grand-ledge",
  "48827": "eaton-rapids",
  "48848": "laingsburg",
  "48858": "mount-pleasant",
  "48859": "mount-pleasant",
  "48835": "fowler",

  // Jackson
  "49201": "jackson",
  "49202": "jackson",
  "49203": "jackson",
  "49204": "jackson",
  "49283": "spring-arbor",
  "49254": "munith",
  "49245": "homer",

  // Kalamazoo / SW
  "49001": "kalamazoo",
  "49006": "kalamazoo",
  "49007": "kalamazoo",
  "49008": "kalamazoo",
  "49009": "kalamazoo",
  "49002": "portage",
  "49024": "portage",
  "49014": "battle-creek",
  "49015": "battle-creek",
  "49017": "battle-creek",
  "49037": "battle-creek",
  "49071": "mattawan",
  "49097": "vicksburg",
  "49093": "three-rivers",
  "49067": "otsego",
  "49078": "otsego",
  "49090": "south-haven",
  "49022": "benton-harbor",
  "49450": "pullman",

  // Grand Rapids / West MI
  "49501": "grand-rapids",
  "49503": "grand-rapids",
  "49504": "grand-rapids",
  "49505": "grand-rapids",
  "49506": "grand-rapids",
  "49507": "grand-rapids",
  "49508": "grand-rapids",
  "49509": "wyoming",
  "49519": "wyoming",
  "49512": "kentwood",
  "49534": "walker",
  "49544": "walker",
  "49321": "comstock-park",
  "49315": "byron-center",
  "49426": "hudsonville",
  "49464": "zeeland",
  "49423": "holland",
  "49424": "holland",
  "49417": "grand-haven",
  "49456": "spring-lake",
  "49441": "norton-shores",
  "49442": "muskegon",
  "49444": "muskegon",
  "49445": "muskegon",
  "49425": "holton",
  "49337": "newaygo",
  "49349": "white-cloud",
  "49412": "fremont",

  // North / Traverse
  "49684": "traverse-city",
  "49685": "traverse-city",
  "49686": "traverse-city",
  "49696": "traverse-city",
  "49621": "cedar",
  "49643": "interlochen",
  "49649": "kingsley",
  "49646": "kalkaska",
  "49601": "cadillac",
  "49657": "manton",
  "49770": "petoskey",
  "49712": "boyne-city",
  "49740": "harbor-springs",
  "48740": "harrisville",
  "49756": "lewiston",
  "49683": "thompsonville",
  "49738": "grayling",
  "49788": "kinross",

  // UP
  "49807": "bark-river",
  "49829": "escanaba",
  "49837": "gladstone",
  "49855": "marquette",
  "49866": "negaunee",
  "49858": "menominee",
  "49853": "mcmillan",
  "49931": "houghton",
};

/**
 * 3-digit ZIP prefix → nearest directory city when exact ZIP is unknown.
 */
export const ZIP3_TO_CITY_SLUG: Record<string, string> = {
  "480": "warren",
  "481": "ann-arbor",
  "482": "detroit",
  "483": "troy",
  "484": "flint",
  "485": "flint",
  "486": "saginaw",
  "487": "bay-city",
  "488": "lansing",
  "489": "lansing",
  "490": "kalamazoo",
  "491": "benton-harbor",
  "492": "jackson",
  "493": "grand-rapids",
  "494": "holland",
  "495": "grand-rapids",
  "496": "traverse-city",
  "497": "petoskey",
  "498": "marquette",
  "499": "marquette",
};

export function normalizeZip(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length >= 5) return digits.slice(0, 5);
  return null;
}

export function citySlugForZip(zip: string): string | undefined {
  const normalized = normalizeZip(zip);
  if (!normalized) return undefined;
  if (ZIP_TO_CITY_SLUG[normalized]) return ZIP_TO_CITY_SLUG[normalized];
  return ZIP3_TO_CITY_SLUG[normalized.slice(0, 3)];
}

/**
 * Pick a representative ZIP for a directory city slug (first mapped match).
 * Used to prefill the quote form when a CTA only knows the city.
 */
export function representativeZipForCitySlug(
  citySlug: string,
): string | undefined {
  const slug = citySlug.trim().toLowerCase();
  if (!slug) return undefined;
  for (const [zip, mapped] of Object.entries(ZIP_TO_CITY_SLUG)) {
    if (mapped === slug) return zip;
  }
  return undefined;
}

/**
 * All curated ZIPs mapped to a directory city slug (stable Object.entries order).
 */
export function zipsForCitySlug(citySlug: string): string[] {
  const slug = citySlug.trim().toLowerCase();
  if (!slug) return [];
  return Object.entries(ZIP_TO_CITY_SLUG)
    .filter(([, mapped]) => mapped === slug)
    .map(([zip]) => zip);
}
