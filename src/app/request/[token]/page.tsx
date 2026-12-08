import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { CompactFooter } from "@/components/Footer";
import { RequestTrackerClient } from "@/components/RequestTrackerClient";
import { getDb } from "@/lib/db";
import { notFoundMetadata } from "@/lib/notFoundMetadata";
import {
  buildTrackerPageModel,
  isValidTrackingTokenFormat,
  loadLeadByTrackingToken,
  touchTrackerViewed,
} from "@/lib/request-tracker";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { token } = await params;
  if (!isValidTrackingTokenFormat(token)) {
    return notFoundMetadata;
  }
  return {
    ...buildPageMetadata({
      title: "Track your request",
      description: "Private status page for your garage door quote request.",
      path: `/request/${token}/`,
      noIndex: true,
      includeCanonical: false,
    }),
    robots: { index: false, follow: false },
  };
}

export default async function RequestTrackerPage({ params }: PageProps) {
  const { token } = await params;
  if (!isValidTrackingTokenFormat(token)) {
    notFound();
  }

  let db;
  try {
    db = await getDb();
  } catch {
    notFound();
  }

  const lead = await loadLeadByTrackingToken(db, token);
  if (!lead) {
    notFound();
  }

  // Best-effort view stamp for admin metrics — never block the page.
  try {
    await touchTrackerViewed(db, lead.id);
  } catch (err) {
    console.error("request tracker view stamp failed", err);
  }

  const model = await buildTrackerPageModel(db, lead);

  return (
    <>
      <Header />
      <main className="container-site py-10 pb-16">
        <RequestTrackerClient initial={model} />
      </main>
      <CompactFooter />
    </>
  );
}
