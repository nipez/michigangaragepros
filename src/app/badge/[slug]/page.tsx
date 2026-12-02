import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewBadgePanel } from "@/components/ReviewBadgePanel";
import { Header } from "@/components/Header";
import { CompactFooter } from "@/components/Footer";
import { getCompanyBySlug } from "@/data/companies";
import { canServeReviewBadge, loadReviewBadgeData } from "@/lib/badge-data";
import { getBadgeCompanyPerformance } from "@/lib/badge-stats";
import { getDb } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { slug: raw } = await params;
  const slug = decodeURIComponent(raw || "").trim();
  const seed = getCompanyBySlug(slug);
  const name = seed?.name || "Company";
  return buildPageMetadata({
    title: `${name} review badge`,
    description:
      "Copy your Michigan Garage Pros review badge embed snippet. This page is not indexed.",
    path: `/badge/${slug}/`,
    noIndex: true,
    followWhenNoIndex: false,
    includeCanonical: false,
  });
}

export default async function BadgeSnippetPage({ params }: PageProps) {
  const { slug: raw } = await params;
  const slug = decodeURIComponent(raw || "").trim();
  if (!slug) notFound();

  let data = null;
  let badgePerformance = null;
  try {
    const db = await getDb();
    data = await loadReviewBadgeData(db, slug);
    if (canServeReviewBadge(data) && data) {
      try {
        badgePerformance = await getBadgeCompanyPerformance(db, data.slug);
      } catch (err) {
        console.error("badge performance load failed", err);
        badgePerformance = null;
      }
    }
  } catch (err) {
    console.error("badge snippet page failed", slug, err);
    data = null;
  }

  if (!data) {
    notFound();
  }

  const claimHref = `/for-companies/?company=${encodeURIComponent(data.name)}&slug=${encodeURIComponent(data.slug)}#claim`;

  return (
    <>
      <Header />
      <main className="container-site py-10 pb-20">
        <div className="mb-2 text-[12.5px] font-extrabold uppercase tracking-[1px] text-michigan-blue">
          For companies
        </div>
        <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-extrabold tracking-[-0.7px] text-navy">
          Review badge
        </h1>
        <p className="mt-2 mb-8 max-w-[58ch] text-[15px] leading-[1.55] text-muted">
          Embed a lightweight “Find us on Michigan Garage Pros” badge on your
          website. It shows your MGP reviews when you have them and links
          homeowners back to your listing.
        </p>

        {canServeReviewBadge(data) ? (
          <ReviewBadgePanel
            variant="snippet"
            companySlug={data.slug}
            companyName={data.name}
            reviewAverage={data.summary.average}
            reviewCount={data.summary.count}
            badgePerformance={badgePerformance}
          />
        ) : (
          <div className="max-w-[560px] rounded-[14px] border-[1.5px] border-bright-blue bg-[rgba(47,128,237,0.06)] px-5 py-5">
            <div className="mb-2">
              <span className="featured-badge">Claim required</span>
            </div>
            <h2 className="m-0 text-xl font-extrabold text-navy">
              Claim {data.name} to unlock your badge
            </h2>
            <p className="mt-2 mb-4 text-[14px] leading-[1.55] text-muted">
              Review badges are available to verified listing owners. Claiming
              is free and unlocks your manage page, review replies, performance
              stats, and this embeddable badge for your website.
            </p>
            <Link
              href={claimHref}
              className="btn-primary inline-flex !px-4 !py-3"
            >
              Claim this listing →
            </Link>
            <p className="mt-3 mb-0 text-[13px] text-muted">
              Already claimed?{" "}
              <Link
                href="/for-companies/#recover"
                className="font-bold text-michigan-blue underline-offset-2 hover:underline"
              >
                Recover your manage link
              </Link>
            </p>
          </div>
        )}
      </main>
      <CompactFooter />
    </>
  );
}
