import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { CompaniesIndexPage } from "@/components/CompaniesIndexPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Michigan Garage Door Companies | Compare Local Pros",
  description:
    "Find a garage door company in Michigan. Browse statewide directory listings, city hubs, and repair specialists — then request a free quote.",
  path: "/companies/",
  absoluteTitle: true,
});

export default function Page() {
  return <CompaniesIndexPage />;
}
