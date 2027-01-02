import Link from "next/link";
import type { Company } from "@/data/companies";
import { getCompaniesForCity } from "@/data/companies";
import {
  cityServicePath,
  isCityIndexable,
  isCityServiceRoutable,
} from "@/lib/indexability";

/**
 * Data-backed enrichment for indexed company profiles.
 * Only uses fields already on the listing — no fabricated claims.
 */
export function CompanyProfileEnrichment({ company }: { company: Company }) {
  const cityLabel = company.city.replace(/,?\s*MI$/i, "").trim() || company.city;
  const nearby = getCompaniesForCity(company.citySlug)
    .filter((c) => c.slug !== company.slug)
    .slice(0, 5);
  const cityIndexable = isCityIndexable(company.citySlug);
  const repairRoutable = isCityServiceRoutable(
    company.citySlug,
    "garage-door-repair",
  );
  const hasHours =
    (company.hours && company.hours.toLowerCase() !== "call for hours") ||
    Boolean(company.emergencyHours);

  if (
    company.services.length === 0 &&
    company.serviceArea.length === 0 &&
    !hasHours &&
    nearby.length === 0 &&
    !cityIndexable
  ) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-border bg-white p-7">
      <h2 className="mb-3 text-xl font-extrabold text-navy">
        Listing details for {cityLabel} homeowners
      </h2>
      <div className="grid gap-3 text-[15px] leading-[1.65] text-muted text-pretty">
        {company.services.length > 0 ? (
          <p className="m-0">
            Services listed for {company.name}: {company.services.join("; ")}.
            Match those tags to your job before you call or request a quote.
          </p>
        ) : null}
        {company.serviceArea.length > 0 ? (
          <p className="m-0">
            Service area cities named on this profile:{" "}
            {company.serviceArea.join(", ")}. Confirm your ZIP is in-route —
            especially for evening or same-day visits outside {cityLabel}.
          </p>
        ) : null}
        {hasHours ? (
          <p className="m-0">
            {company.hours && company.hours.toLowerCase() !== "call for hours"
              ? `Published directory hours: ${company.hours}.`
              : null}
            {company.emergencyHours
              ? ` Emergency note: ${company.emergencyHours}.`
              : null}
            {company.emergency
              ? " This listing is flagged for emergency garage door service — ask about after-hours rates when the door is stuck open."
              : null}
          </p>
        ) : null}
        {nearby.length > 0 ? (
          <p className="m-0">
            Nearby alternatives also listed for {cityLabel}:{" "}
            {nearby.map((n, i) => (
              <span key={n.slug}>
                {i > 0 ? (i === nearby.length - 1 ? ", and " : ", ") : null}
                <Link
                  href={`/companies/${n.slug}/`}
                  className="font-bold text-michigan-blue hover:underline"
                >
                  {n.name}
                </Link>
              </span>
            ))}
            . Compare service tags and coverage before you choose.
          </p>
        ) : null}
        <p className="m-0">
          {cityIndexable ? (
            <>
              Browse{" "}
              <Link
                href={`/cities/${company.citySlug}/`}
                className="font-bold text-michigan-blue hover:underline"
              >
                garage door companies in {cityLabel}
              </Link>
              {repairRoutable ? (
                <>
                  {" "}
                  or open{" "}
                  <Link
                    href={cityServicePath(
                      company.citySlug,
                      "garage-door-repair",
                    )}
                    className="font-bold text-michigan-blue hover:underline"
                  >
                    {cityLabel} garage door repair costs &amp; same-day service
                  </Link>
                </>
              ) : null}
              .{" "}
            </>
          ) : null}
          Planning guides:{" "}
          <Link
            href="/cost/garage-door-repair/"
            className="font-bold text-michigan-blue hover:underline"
          >
            repair costs
          </Link>
          ,{" "}
          <Link
            href="/cost/broken-springs/"
            className="font-bold text-michigan-blue hover:underline"
          >
            spring repair
          </Link>
          ,{" "}
          <Link
            href="/cost/garage-door-openers/"
            className="font-bold text-michigan-blue hover:underline"
          >
            opener repair &amp; replacement
          </Link>
          , and{" "}
          <Link
            href="/cost/cable-repair/"
            className="font-bold text-michigan-blue hover:underline"
          >
            cable repair
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
