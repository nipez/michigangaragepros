/**
 * Michigan ZIP (ZCTA) centroids for distance ranking.
 *
 * Source: U.S. Census Bureau 2020 Gazetteer Files — ZCTA5 national
 * (GEOID, INTPTLAT, INTPTLONG). Filtered to ZCTAs beginning with 48 or 49.
 * https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_zcta_national.zip
 *
 * Coordinates are Census internal points (approximate centroids), not invented
 * or geocoded street addresses. Regenerate with:
 *   npx tsx scripts/generate-mi-zip-centroids.mjs
 */

import centroidsJson from "./miZipCentroids.json";

export type LatLng = { lat: number; lng: number };

/** Michigan ZCTA → [lat, lng] from Census 2020 Gazetteer. */
export const MI_ZIP_CENTROIDS = centroidsJson as unknown as Record<
  string,
  [number, number]
>;

const EARTH_RADIUS_MILES = 3958.7613;

export function isMichiganZip(zip: string): boolean {
  return /^4[89]\d{3}$/.test(zip);
}

export function getZipCentroid(zip: string): LatLng | null {
  const pair = MI_ZIP_CENTROIDS[zip];
  if (!pair) return null;
  return { lat: pair[0], lng: pair[1] };
}

/**
 * First curated ZIP for a city that has a Census ZCTA centroid.
 * Skips PO-box / non-ZCTA codes that appear in ZIP_TO_CITY_SLUG but not
 * in the Gazetteer (e.g. Grand Rapids 49501).
 */
export function cityCentroidZip(
  citySlug: string,
  candidateZips: string[],
): { zip: string; lat: number; lng: number } | null {
  for (const zip of candidateZips) {
    const centroid = getZipCentroid(zip);
    if (centroid) return { zip, ...centroid };
  }
  void citySlug;
  return null;
}

/** Great-circle distance in miles (haversine). */
export function haversineMiles(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Pull a Michigan ZIP from a free-text street address when present.
 * Matches 48xxx / 49xxx, optional +4.
 */
export function extractMichiganZipFromAddress(
  address: string | undefined | null,
): string | null {
  if (!address) return null;
  const m = address.match(/\b(4[89]\d{3})(?:-\d{4})?\b/);
  return m?.[1] ?? null;
}
