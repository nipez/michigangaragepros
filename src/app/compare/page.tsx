import type { Metadata } from "next";
import { ComparePageClient } from "@/components/ComparePageClient";
import { getCompanyBySlug, type Company } from "@/data/companies";
import {
  COMPARE_PATH,
  normalizeCompareSlugs,
  parseCompareQueryParam,
} from "@/lib/compare-shortlist";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Compare garage door pros",
  description:
    "Compare up to 3 Michigan garage door companies side by side, then request quotes from your shortlist in one step.",
  path: COMPARE_PATH,
  noIndex: true,
  followWhenNoIndex: false,
  includeCanonical: false,
});

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function resolveCompanies(slugs: string[]): {
  companies: Company[];
  missingSlugs: string[];
} {
  const companies: Company[] = [];
  const missingSlugs: string[] = [];
  const seen = new Set<string>();
  for (const slug of normalizeCompareSlugs(slugs)) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    const company = getCompanyBySlug(slug);
    if (company) companies.push(company);
    else missingSlugs.push(slug);
  }
  return { companies, missingSlugs };
}

export default async function ComparePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const fromC = parseCompareQueryParam(params.c);
  const fromSlugs = parseCompareQueryParam(params.slugs);
  const querySlugs = fromC.length > 0 ? fromC : fromSlugs;
  const { companies, missingSlugs } = resolveCompanies(querySlugs);

  return (
    <ComparePageClient
      initialCompanies={companies}
      missingSlugs={missingSlugs}
    />
  );
}
