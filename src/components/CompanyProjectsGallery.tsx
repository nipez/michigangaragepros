"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCompanyClaimStatus } from "@/hooks/useCompanyClaimStatus";
import type { PublicProject } from "@/lib/company-projects";
import { buildQuoteHref } from "@/lib/quote-links";

type Props = {
  companySlug: string;
  companyName: string;
  companyCity: string;
  citySlug?: string;
  cityName?: string;
};

/**
 * Approved recent projects on a company profile.
 * Hydrated client-side so the HTML page stays statically generated.
 * Unclaimed listings get a subtle claim prompt instead of invented work.
 */
export function CompanyProjectsGallery({
  companySlug,
  companyName,
  companyCity,
  citySlug,
  cityName,
}: Props) {
  const claimStatus = useCompanyClaimStatus(companySlug);
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const slug = companySlug.trim();
    if (!slug) return;

    let cancelled = false;
    const controller = new AbortController();

    void (async () => {
      try {
        const res = await fetch(
          `/api/companies/projects/?slug=${encodeURIComponent(slug)}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { projects?: PublicProject[] };
        if (cancelled) return;
        setProjects(Array.isArray(data.projects) ? data.projects : []);
      } catch {
        /* fail soft */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [companySlug]);

  const claimHref = `/for-companies/?company=${encodeURIComponent(companyName)}&city=${encodeURIComponent(companyCity.replace(/,?\s*MI$/, ""))}&slug=${encodeURIComponent(companySlug)}#claim`;

  if (claimStatus === "unclaimed") {
    return (
      <div className="rounded-2xl border border-border bg-white p-7">
        <h2 className="mb-2 text-xl font-extrabold text-navy">
          Recent projects
        </h2>
        <p className="m-0 text-[14.5px] leading-[1.55] text-body-secondary text-pretty">
          Claimed companies can show homeowners real before/after job photos
          here.{" "}
          <Link
            href={claimHref}
            className="font-extrabold text-michigan-blue hover:underline"
          >
            Claim this listing
          </Link>{" "}
          free to add your recent work.
        </p>
      </div>
    );
  }

  if (!loaded || projects.length === 0 || claimStatus === "loading") {
    return null;
  }

  return (
    <section className="rounded-2xl border border-border bg-white p-7" aria-labelledby="recent-projects-heading">
      <h2
        id="recent-projects-heading"
        className="mb-4 text-xl font-extrabold text-navy"
      >
        Recent projects
      </h2>
      <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2">
        {projects.map((project) => {
          const primaryUrl = project.afterUrl || project.beforeUrl;
          const secondaryUrl =
            project.afterUrl && project.beforeUrl ? project.beforeUrl : null;
          const altBase = `${project.title} — ${project.service} in ${project.cityName}`;
          const quoteHref = buildQuoteHref({
            company: companySlug,
            city: citySlug || project.citySlug,
            cityName: cityName || project.cityName,
            service: project.service,
            source: "project",
          });

          return (
            <li key={project.id} className="min-w-0">
              <div className="overflow-hidden rounded-[12px] border border-border bg-bg">
                {primaryUrl && secondaryUrl ? (
                  <div className="grid grid-cols-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={secondaryUrl}
                      alt={`${altBase} (before)`}
                      width={640}
                      height={480}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={primaryUrl}
                      alt={`${altBase} (after)`}
                      width={640}
                      height={480}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </div>
                ) : primaryUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={primaryUrl}
                    alt={altBase}
                    width={800}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="mt-2.5">
                <div className="text-[15.5px] font-extrabold text-navy text-pretty">
                  {project.title}
                </div>
                <p className="mt-1 mb-0 text-[13px] font-semibold text-muted">
                  {project.service} · {project.cityName}
                  {project.completedOn ? ` · ${project.completedOn}` : ""}
                </p>
                {project.description ? (
                  <p className="mt-1.5 mb-0 text-[13.5px] leading-[1.5] text-body-secondary text-pretty">
                    {project.description}
                  </p>
                ) : null}
                <Link
                  href={quoteHref}
                  className="mt-2.5 inline-flex text-[13.5px] font-extrabold text-michigan-blue hover:underline"
                >
                  Request a quote →
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
