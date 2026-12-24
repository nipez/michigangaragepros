import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { ProsSearchPage } from "@/components/ProsSearchPage";

type ProsSearchParams = {
  q?: string;
  zip?: string;
  service?: string;
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<ProsSearchParams>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const hasQuery = !!(sp.q ?? sp.zip)?.trim();
  return buildPageMetadata({
    title: "Find Local Garage Door Pros",
    description:
      "Enter your Michigan ZIP code or city to browse the nearest garage door companies — compare services and request a quote.",
    path: "/pros/",
    // Result URLs (/pros/?q=…) are thin query variants — keep the hub indexable,
    // but noindex personalized result pages so they never enter the sitemap.
    noIndex: hasQuery,
    followWhenNoIndex: true,
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<ProsSearchParams>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? sp.zip ?? "").trim();
  const service = (sp.service ?? "").trim();
  return <ProsSearchPage query={query} service={service} />;
}
