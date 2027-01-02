import type { Metadata } from "next";
import { EmergencyRepairHubPage } from "@/components/EmergencyRepairHubPage";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Emergency Garage Door Repair Near Me | Michigan 24/7 Help",
  description:
    "Find emergency garage door repair near you in Michigan. Safety notes for broken springs and cables, honest 24/7 listing counts, same-day city repair links, and free ASAP quotes.",
  path: "/emergency-garage-door-repair/",
  absoluteTitle: true,
});

export default function Page() {
  return <EmergencyRepairHubPage />;
}
