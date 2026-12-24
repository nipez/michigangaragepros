/**
 * Rebuild src/data/miZipCentroids.json from the U.S. Census 2020 ZCTA Gazetteer.
 *
 * Source:
 * https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_zcta_national.zip
 *
 * Usage (from repo root, network required):
 *   npx tsx scripts/generate-mi-zip-centroids.mjs
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "../src/data/miZipCentroids.json");
const url =
  "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_zcta_national.zip";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mi-zcta-"));
const zipPath = path.join(tmp, "gaz.zip");
const txtName = "2020_Gaz_zcta_national.txt";

console.log("Downloading Census 2020 ZCTA Gazetteer…");
execFileSync("curl", ["-fsSL", "-o", zipPath, url], { stdio: "inherit" });
execFileSync("unzip", ["-o", zipPath, "-d", tmp], { stdio: "inherit" });

const txtPath = path.join(tmp, txtName);
const lines = fs.readFileSync(txtPath, "utf8").split(/\r?\n/);
/** @type {Record<string, [number, number]>} */
const centroids = {};

for (let i = 1; i < lines.length; i++) {
  const line = lines[i].trim();
  if (!line) continue;
  const parts = line.split(/\s+/);
  if (parts.length < 7) continue;
  const zip = parts[0];
  if (!/^4[89]\d{3}$/.test(zip)) continue;
  const lat = Number(parts[parts.length - 2]);
  const lng = Number(parts[parts.length - 1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  centroids[zip] = [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5];
}

const count = Object.keys(centroids).length;
if (count < 900) {
  throw new Error(`Expected ~987 MI ZCTAs, got ${count}`);
}

fs.writeFileSync(outPath, JSON.stringify(centroids));
console.log(`Wrote ${count} Michigan ZCTA centroids → ${outPath}`);
