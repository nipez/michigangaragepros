import type { Metadata } from "next";
import { DIAGNOSE_PATH } from "@/data/diagnose";
import { DiagnosePage } from "@/components/DiagnosePage";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "What's Wrong With My Garage Door? Free Troubleshooter",
  description:
    "Interactive garage door problem diagnoser for Michigan homeowners. Identify likely causes, DIY-safe vs call-a-pro steps, and request a matched local quote.",
  path: DIAGNOSE_PATH,
});

export default function Page() {
  return <DiagnosePage />;
}
