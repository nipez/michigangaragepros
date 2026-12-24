import { CITIES, citySlug, getCityBySlug, type City } from "@/data/cities";
import { COMPANIES, type Company } from "@/data/companies";
import {
  cityCentroidZip,
  extractMichiganZipFromAddress,
  getZipCentroid,
  haversineMiles,
  isMichiganZip,
  type LatLng,
} from "@/data/miZipGeo";
import {
  ZIP3_TO_CITY_SLUG,
  ZIP_TO_CITY_SLUG,
  normalizeZip,
  zipsForCitySlug,
} from "@/data/zipCodes";

/** How we placed a company on the map for distance ranking. */
export type CompanyCoordSource = "address-zip" | "city-zip";

export type RankedCompany = Company & {
  distanceMiles: number;
  coordSource: CompanyCoordSource;
};

export type LocationMatch = {
  query: string;
  zip: string | null;
  city: City | null;
  /** Exact ZIP hit, ZIP3 fallback, city-name match, or none. */
  matchType: "zip" | "zip-prefix" | "city" | "none";
  /** Search origin used for distance (Census ZCTA or city representative ZIP). */
  origin: (LatLng & { zip: string }) | null;
  companies: RankedCompany[];
  /** True when the query is a 5-digit ZIP outside Michigan (48/49). */
  outOfMichigan: boolean;
};

/** Max nearest listings returned for a ZIP/city search. */
export const ZIP_SEARCH_RESULT_LIMIT = 20;

function matchCityByName(raw: string): City | undefined {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return undefined;

  const asSlug = citySlug(trimmed);
  const bySlug = getCityBySlug(asSlug);
  if (bySlug) return bySlug;

  const withoutState = trimmed.replace(/,?\s*mi(chigan)?\.?$/i, "").trim();
  const bySlugNoState = getCityBySlug(citySlug(withoutState));
  if (bySlugNoState) return bySlugNoState;

  return CITIES.find(
    (c) =>
      c.name.toLowerCase() === withoutState ||
      c.name.toLowerCase().startsWith(withoutState) ||
      withoutState.startsWith(c.name.toLowerCase()),
  );
}

function serviceMatches(company: Company, service: string): boolean {
  const needle = service.trim().toLowerCase();
  if (!needle || needle === "other") return true;

  const haystack = [...company.tags, ...company.services]
    .join(" ")
    .toLowerCase();

  if (needle.includes("spring")) return haystack.includes("spring");
  if (needle.includes("opener")) return haystack.includes("opener");
  if (needle.includes("install")) return haystack.includes("install");
  if (needle.includes("maintenance")) {
    return haystack.includes("maintenance") || haystack.includes("tune");
  }
  if (needle.includes("emergency")) {
    return company.emergency === true || haystack.includes("emergency");
  }
  if (needle.includes("repair")) return haystack.includes("repair");
  return haystack.includes(needle);
}

function filterByService(companies: Company[], service: string): Company[] {
  if (!service.trim()) return companies;
  const filtered = companies.filter((c) => serviceMatches(c, service));
  return filtered.length > 0 ? filtered : companies;
}

/**
 * Derive listing coordinates from the company's street-address ZIP when
 * present; otherwise from the representative ZIP of their home citySlug.
 * Both use Census ZCTA centroids — we do not geocode street addresses.
 */
export function companyCoordinates(
  company: Company,
): (LatLng & { source: CompanyCoordSource }) | null {
  const fromAddress = extractMichiganZipFromAddress(company.address);
  if (fromAddress) {
    const centroid = getZipCentroid(fromAddress);
    if (centroid) return { ...centroid, source: "address-zip" };
  }

  const fromCity = cityCentroidZip(
    company.citySlug,
    zipsForCitySlug(company.citySlug),
  );
  if (fromCity) {
    return { lat: fromCity.lat, lng: fromCity.lng, source: "city-zip" };
  }

  // City slug may not be in ZIP_TO_CITY_SLUG — try ZIP3 metro fallback.
  const prefix = Object.entries(ZIP3_TO_CITY_SLUG).find(
    ([, slug]) => slug === company.citySlug,
  )?.[0];
  if (prefix) {
    const anyZip = Object.keys(ZIP_TO_CITY_SLUG).find((z) =>
      z.startsWith(prefix),
    );
    if (anyZip) {
      const centroid = getZipCentroid(anyZip);
      if (centroid) return { ...centroid, source: "city-zip" };
    }
  }

  return null;
}

/** Nearest directory city hub to a lat/lng (by city ZCTA centroid). */
export function nearestDirectoryCity(origin: LatLng): City | null {
  let best: City | null = null;
  let bestMiles = Infinity;

  for (const city of CITIES) {
    const hit = cityCentroidZip(city.slug, zipsForCitySlug(city.slug));
    if (!hit) continue;
    const miles = haversineMiles(origin, { lat: hit.lat, lng: hit.lng });
    if (miles < bestMiles) {
      bestMiles = miles;
      best = city;
    }
  }

  return best;
}

function rankCompaniesByDistance(
  origin: LatLng,
  pool: Company[],
  limit = ZIP_SEARCH_RESULT_LIMIT,
): RankedCompany[] {
  const ranked: RankedCompany[] = [];

  for (const company of pool) {
    const coords = companyCoordinates(company);
    if (!coords) continue;
    ranked.push({
      ...company,
      distanceMiles: haversineMiles(origin, coords),
      coordSource: coords.source,
    });
  }

  ranked.sort((a, b) => {
    const d = a.distanceMiles - b.distanceMiles;
    if (d !== 0) return d;
    if (a.featured && !b.featured) return -1;
    if (!a.featured && b.featured) return 1;
    return a.name.localeCompare(b.name);
  });

  return ranked.slice(0, limit);
}

function emptyMatch(query: string, outOfMichigan = false): LocationMatch {
  return {
    query,
    zip: null,
    city: null,
    matchType: "none",
    origin: null,
    companies: [],
    outOfMichigan,
  };
}

/**
 * Resolve a ZIP or city name to nearest directory companies by straight-line
 * distance from Census ZCTA centroids.
 */
export function findLocalPros(query: string, service = ""): LocationMatch {
  const trimmed = query.trim();
  if (!trimmed) return emptyMatch("");

  const zip = normalizeZip(trimmed);
  if (zip) {
    if (!isMichiganZip(zip)) {
      return emptyMatch(trimmed, true);
    }

    const exactSlug = ZIP_TO_CITY_SLUG[zip];
    const prefixSlug = ZIP3_TO_CITY_SLUG[zip.slice(0, 3)];
    const centroid = getZipCentroid(zip);

    let matchType: LocationMatch["matchType"] = "none";
    let city: City | null = null;
    let origin: LocationMatch["origin"] = null;

    if (centroid) {
      origin = { ...centroid, zip };
      if (exactSlug) {
        matchType = "zip";
        city = getCityBySlug(exactSlug) ?? null;
      } else if (prefixSlug) {
        matchType = "zip-prefix";
        city = getCityBySlug(prefixSlug) ?? null;
      } else {
        // Known MI ZCTA without a curated city map — still rank by distance.
        matchType = "zip";
        city = nearestDirectoryCity(centroid);
      }
    } else if (exactSlug || prefixSlug) {
      // Mapped ZIP without a Census ZCTA row (rare) — fall back to city ZIP.
      const slug = exactSlug ?? prefixSlug!;
      city = getCityBySlug(slug) ?? null;
      matchType = exactSlug ? "zip" : "zip-prefix";
      const hit = cityCentroidZip(slug, zipsForCitySlug(slug));
      if (hit) {
        origin = { lat: hit.lat, lng: hit.lng, zip: hit.zip };
      }
    }

    if (!origin) {
      return {
        ...emptyMatch(trimmed),
        zip,
        city,
        matchType: matchType === "none" ? "none" : matchType,
      };
    }

    const pool = filterByService(COMPANIES, service);
    return {
      query: trimmed,
      zip,
      city,
      matchType,
      origin,
      companies: rankCompaniesByDistance(origin, pool),
      outOfMichigan: false,
    };
  }

  const city = matchCityByName(trimmed) ?? null;
  if (!city) return emptyMatch(trimmed);

  const hit = cityCentroidZip(city.slug, zipsForCitySlug(city.slug));
  if (!hit) {
    return {
      ...emptyMatch(trimmed),
      city,
      matchType: "city",
    };
  }

  const origin = { lat: hit.lat, lng: hit.lng, zip: hit.zip };
  const pool = filterByService(COMPANIES, service);
  return {
    query: trimmed,
    zip: null,
    city,
    matchType: "city",
    origin,
    companies: rankCompaniesByDistance(origin, pool),
    outOfMichigan: false,
  };
}
