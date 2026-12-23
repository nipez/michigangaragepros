import type { Metadata } from "next";
import { ESTIMATE_PATH } from "@/data/estimate";
import { EstimatePage } from "@/components/EstimatePage";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Garage Door Cost Estimator — Michigan Planning Ranges",
  description:
    "Interactive Michigan garage door cost estimator for springs, openers, repairs, and replacement. See typical low–high planning ranges, then request quotes from local pros.",
  path: ESTIMATE_PATH,
});

export default function Page() {
  return <EstimatePage />;
}
