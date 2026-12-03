import type { Company } from "@/data/companies";
import { getCompanyAboutDisplay } from "@/data/companies";
import { trustHasAny } from "@/lib/company-trust";

/**
 * Lightweight public profile-completeness signal for /compare/.
 * Uses seed + hydrated fields only (no D1). Not the manage-score checklist.
 */
export function compareProfileSignals(company: Company): {
  filled: string[];
  missing: string[];
  scoreLabel: string;
} {
  const filled: string[] = [];
  const missing: string[] = [];

  const about = getCompanyAboutDisplay(company).trim();
  if (about.length >= 40) filled.push("About");
  else missing.push("About");

  if (company.phone?.trim()) filled.push("Phone");
  else missing.push("Phone");

  if (company.website?.trim()) filled.push("Website");
  else missing.push("Website");

  if (company.services.length > 0) filled.push("Services");
  else missing.push("Services");

  if (company.serviceArea.length > 0) filled.push("Cities served");
  else missing.push("Cities served");

  if (company.hours?.trim() && company.hours.toLowerCase() !== "call for hours") {
    filled.push("Hours");
  } else {
    missing.push("Hours");
  }

  if (company.logoUrl) filled.push("Logo");
  else missing.push("Logo");

  if (company.photoUrl) filled.push("Photo");
  else missing.push("Photo");

  if (company.trust && trustHasAny(company.trust)) filled.push("Credentials");
  else missing.push("Credentials");

  const total = filled.length + missing.length;
  const pct = total === 0 ? 0 : Math.round((filled.length / total) * 100);
  let scoreLabel = "Basic listing";
  if (pct >= 80) scoreLabel = "Strong profile";
  else if (pct >= 55) scoreLabel = "Good profile";
  else if (pct >= 35) scoreLabel = "Partial profile";

  return { filled, missing, scoreLabel };
}
