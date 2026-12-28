import Link from "next/link";
import type { Company } from "@/data/companies";
import { trustHasAny } from "@/lib/company-trust";
import type { ReviewSummary } from "@/lib/review";
import { CompareAddButton } from "./CompareAddButton";
import { CompanyHoursBadges } from "./CompanyOpenHours";
import { CompanyTrustBadges } from "./CompanyTrustBadges";
import { BoltIcon, Stars } from "./Icons";

type CompanyCardProps = {
  company: Company;
  onQuoteClick?: () => void;
  quoteHref?: string;
  compact?: boolean;
  /** Live D1 aggregate — never use companies.rating/reviews seed fields. */
  reviewSummary?: ReviewSummary | null;
  /** True when the company has an approved, unexpired special. */
  hasSpecialOffer?: boolean;
  /** Cached public responsiveness label for qualifying claimed companies. */
  responseBadgeLabel?: string | null;
  /** Live same-day / emergency capacity badge (client-hydrated). */
  availableTodayLabel?: string | null;
  /** High completeness trust signal for claimed companies (client-hydrated). */
  completenessLabel?: string | null;
  /** Straight-line miles from the homeowner ZIP/city origin (ZIP finder). */
  distanceMiles?: number | null;
  /** Client-hydrated Open now / 24/7 from structured hours. */
  openNow?: boolean;
  openStatusLabel?: string | null;
  emergency24_7?: boolean;
};

function CompactLiveRating({ summary }: { summary: ReviewSummary }) {
  if (summary.count <= 0) return null;
  return (
    <div className="mb-2 flex items-center gap-1.5 text-[13px]">
      <Stars rating={summary.average} className="text-[14px]" />
      <span className="font-extrabold text-navy">
        {summary.average.toFixed(1)}
      </span>
      <span className="font-semibold text-faint">({summary.count})</span>
    </div>
  );
}

function formatDistanceMiles(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0) return "";
  if (miles < 10) return `≈ ${miles.toFixed(1)} mi`;
  return `≈ ${Math.round(miles)} mi`;
}

export function CompanyCard({
  company,
  onQuoteClick,
  quoteHref,
  compact = false,
  reviewSummary = null,
  hasSpecialOffer = false,
  responseBadgeLabel = null,
  availableTodayLabel = null,
  completenessLabel = null,
  distanceMiles = null,
  openNow = false,
  openStatusLabel = null,
  emergency24_7 = false,
}: CompanyCardProps) {
  const resolvedQuoteHref =
    quoteHref ??
    `/get-a-quote/?company=${encodeURIComponent(company.slug)}&src=company`;
  const logoUrl = company.logoUrl;
  const hasTrust = Boolean(company.trust && trustHasAny(company.trust));
  const quote = onQuoteClick ? (
    <button
      type="button"
      onClick={onQuoteClick}
      className={
        company.featured
          ? "btn-primary flex-1 !py-2.5"
          : "flex-1 rounded-[10px] border-[1.5px] border-border bg-bg py-2.5 text-sm font-bold text-navy transition-colors hover:bg-icon-tile"
      }
    >
      Get Quote
    </button>
  ) : (
    <Link
      href={resolvedQuoteHref}
      className={
        company.featured
          ? "btn-primary flex-1 !py-2.5 text-center"
          : "flex-1 rounded-[10px] border-[1.5px] border-border bg-bg py-2.5 text-center text-sm font-bold text-navy transition-colors hover:bg-icon-tile hover:text-navy"
      }
    >
      Get Quote
    </Link>
  );

  return (
    <div className={`company-card h-full ${company.featured ? "is-featured" : ""}`}>
      {company.featured ||
      hasSpecialOffer ||
      responseBadgeLabel ||
      availableTodayLabel ||
      completenessLabel ||
      openNow ||
      emergency24_7 ? (
        <div className="mb-3.5 flex flex-wrap items-center gap-2">
          {company.featured ? (
            <>
              <span className="featured-badge">Featured Pro</span>
              <span className="text-[11px] font-semibold text-faint">Sponsored</span>
            </>
          ) : null}
          {availableTodayLabel ? (
            <span
              className="rounded-md border border-[#9FD4B3] bg-[#EAF8F0] px-2 py-1 text-[11px] font-extrabold text-success"
              title="This claimed pro marked capacity for same-day / emergency jobs today"
            >
              {availableTodayLabel}
            </span>
          ) : null}
          <CompanyHoursBadges
            openNow={openNow}
            openStatusLabel={openStatusLabel}
            emergency24_7={emergency24_7}
          />
          {hasSpecialOffer ? (
            <span className="rounded-md bg-[#FFF3D1] px-2 py-1 text-[11px] font-extrabold uppercase tracking-[0.5px] text-[#9A6B00]">
              Special offer
            </span>
          ) : null}
          {responseBadgeLabel ? (
            <span
              className="rounded-md border border-[#B6D4FE] bg-[#EEF5FF] px-2 py-1 text-[11px] font-extrabold text-michigan-blue"
              title="Based on how quickly this claimed pro responds to recent quote requests"
            >
              {responseBadgeLabel}
            </span>
          ) : null}
          {completenessLabel ? (
            <span
              className="rounded-md border border-[#C5D4C8] bg-[#F3F8F4] px-2 py-1 text-[11px] font-extrabold text-[#2F5D3A]"
              title="Based on how complete this claimed pro's public listing profile is"
            >
              {completenessLabel}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="mb-1.5 flex items-center gap-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- R2-proxied owner upload
          <img
            src={logoUrl}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-[10px] object-cover bg-bg"
          />
        ) : null}
        <div className="min-w-0 text-[17px] font-extrabold text-navy">
          {company.name}
        </div>
      </div>
      <div className="mb-1 text-[13.5px] text-muted">
        {company.city}
        {distanceMiles != null &&
        Number.isFinite(distanceMiles) &&
        distanceMiles !== Number.POSITIVE_INFINITY ? (
          <span className="text-faint">
            {" "}
            · {formatDistanceMiles(distanceMiles)}
          </span>
        ) : null}
      </div>
      {reviewSummary && reviewSummary.count > 0 ? (
        <CompactLiveRating summary={reviewSummary} />
      ) : null}
      {company.phone ? (
        <div
          className={`${hasTrust ? "mb-2" : "mb-3.5"} text-[13px] font-semibold text-navy`}
        >
          {company.phone}
        </div>
      ) : null}
      {hasTrust ? (
        <CompanyTrustBadges
          trust={company.trust}
          compact
          className="mb-3.5"
        />
      ) : !company.phone ? (
        <div className="mb-3.5" />
      ) : null}
      {!compact && company.tags.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-[7px]">
          {company.tags.map((t) => (
            <span key={t} className="tag-pill">
              {t}
            </span>
          ))}
        </div>
      )}
      {company.emergency && !compact && (
        <div className="mb-[18px] inline-flex items-center gap-1.5 text-[12.5px] font-bold text-success">
          <BoltIcon />
          Emergency service
        </div>
      )}
      {compact && <div className="mb-4" />}
      <div className="mt-auto flex gap-2.5">
        <Link
          href={`/companies/${company.slug}/`}
          className="btn-outline flex-1 !py-2.5 text-center"
        >
          View Profile
        </Link>
        {quote}
      </div>
      <CompareAddButton
        companySlug={company.slug}
        companyName={company.name}
        variant="card"
      />
    </div>
  );
}

/** CTA slot for unpaid featured placement — shown at the top of listing grids. */
export function BeFeaturedCard({
  cityName,
}: {
  cityName?: string;
}) {
  return (
    <Link
      href="/for-companies/#featured"
      className="company-card be-featured-card group h-full no-underline hover:text-inherit"
    >
      <div className="mb-3.5">
        <span className="featured-badge">Be Featured</span>
      </div>
      <div className="mb-2 text-[17px] font-extrabold text-navy">
        {cityName
          ? `Stand out in ${cityName}`
          : "Get top placement"}
      </div>
      <p className="mb-5 m-0 flex-1 text-[14px] leading-[1.55] text-muted text-pretty">
        Featured Pro cards start at $149/mo and are labeled Sponsored — free
        profiles stay free.
      </p>
      <span className="btn-primary mt-auto inline-flex w-full items-center justify-center !py-2.5 group-hover:bg-cta-hover">
        See Featured plans →
      </span>
    </Link>
  );
}

export function CompanyRow({
  company,
  quoteHref,
}: {
  company: Company;
  quoteHref?: string;
}) {
  const resolvedQuoteHref =
    quoteHref ??
    `/get-a-quote/?company=${encodeURIComponent(company.slug)}&src=company`;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-white p-6 ${
        company.featured
          ? "border-[1.5px] border-bright-blue shadow-[0_10px_30px_rgba(47,128,237,0.10)]"
          : "border border-border"
      }`}
    >
      <div className="min-w-[260px] flex-1">
        {company.featured && (
          <div className="mb-2.5 flex items-center gap-2">
            <span className="featured-badge">Featured Pro</span>
            <span className="text-[11px] font-semibold text-faint">Sponsored</span>
          </div>
        )}
        <div className="mb-1.5 text-lg font-extrabold text-navy">{company.name}</div>
        <div className="mb-2 text-sm text-muted">{company.city}</div>
        <div className="flex flex-wrap gap-[7px]">
          {company.tags.map((t) => (
            <span key={t} className="tag-pill">
              {t}
            </span>
          ))}
          {company.emergency && (
            <span className="rounded-full border border-[#CBE5D6] bg-success-bg px-2.5 py-1 text-xs font-bold text-success">
              Emergency
            </span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2.5">
        <Link
          href={`/companies/${company.slug}/`}
          className="btn-outline !px-5 !py-[11px]"
        >
          View Profile
        </Link>
        <Link
          href={resolvedQuoteHref}
          className={
            company.featured
              ? "btn-primary !px-5 !py-[11px]"
              : "rounded-[10px] border-[1.5px] border-border bg-bg px-5 py-[11px] text-sm font-bold text-navy transition-colors hover:bg-icon-tile hover:text-navy"
          }
        >
          Get Quote
        </Link>
      </div>
    </div>
  );
}
