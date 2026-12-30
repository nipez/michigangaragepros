import type { Metadata } from "next";
import { REPAIR_REPLACE_PATH } from "@/data/repairReplace";
import { RepairReplacePage } from "@/components/RepairReplacePage";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Repair or Replace Your Garage Door? Free Decision Helper",
  description:
    "Interactive repair-vs-replace helper for Michigan homeowners. Answer a few questions about door age, damage, opener age, and budget — get an honest lean with planning cost ranges, then request local quotes.",
  path: REPAIR_REPLACE_PATH,
});

export default function Page() {
  return <RepairReplacePage />;
}
