import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { ForCompaniesPage } from "@/components/ForCompaniesPage";

export const metadata: Metadata = buildPageMetadata({
  title: "For Garage Door Pros — Claim Your Free Listing",
  description:
    "Claim your free Michigan Garage Pros listing to receive homeowner leads, reply to reviews, track performance, and upgrade to Featured placement.",
  path: "/for-companies/",
});

/** Cap query-string prefill so deep links can't dump huge strings into forms. */
function prefill(value: string | undefined, max = 120): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; city?: string; slug?: string }>;
}) {
  const params = await searchParams;

  return (
    <ForCompaniesPage
      initialCompanyName={prefill(params.company)}
      initialCity={prefill(params.city)}
      initialCompanySlug={prefill(params.slug, 160)}
    />
  );
}
