import type { Metadata } from "next";
import { CableRepairCostHubPage } from "@/components/CableRepairCostHubPage";
import { getCableRepairCostHub } from "@/data/costGuides";
import { buildPageMetadata } from "@/lib/seo";

const hub = getCableRepairCostHub();

export const metadata: Metadata = buildPageMetadata({
  title: hub.title,
  description: hub.description,
  path: hub.path,
  absoluteTitle: true,
});

export default function Page() {
  return <CableRepairCostHubPage />;
}
