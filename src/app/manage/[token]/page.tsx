import type { Metadata } from "next";
import {
  ManageLinkInvalid,
  ManageListingClient,
} from "@/components/ManageListingClient";
import { getCompanyBySlug } from "@/data/companies";
import {
  emptyCompanyLeadTotals,
  listCompanyLeads,
  summarizeCompanyLeads,
  type CompanyLead,
  type CompanyLeadTotals,
} from "@/lib/company-leads";
import {
  getBadgeCompanyPerformance,
  type BadgeCompanyPerformance,
} from "@/lib/badge-stats";
import { getDb, getEnv } from "@/lib/db";
import {
  emptyCompanyMedia,
  getCompanyMedia,
  type CompanyMedia,
} from "@/lib/company-media";
import {
  emptyCompanyTrust,
  getCompanyTrust,
  type CompanyTrust,
} from "@/lib/company-trust";
import {
  formatSubscriptionStatus,
  getCompanyBillingInfo,
  type CompanyBillingInfo,
} from "@/lib/featured-billing";
import {
  getCompanyByManageToken,
  isValidManageTokenFormat,
  listingFieldsFromCompany,
  type ListingFields,
} from "@/lib/listing-manage";
import { getCompanyNotifyEmail } from "@/lib/notify-email";
import {
  getListingPerformance,
  type ListingPerformance,
} from "@/lib/listing-stats";
import {
  getCompanyResponsiveness,
  type CompanyResponsivenessMetrics,
} from "@/lib/responsiveness";
import type { ReviewSummary } from "@/lib/review";
import {
  listCompanyApprovedReviews,
  type ManageReview,
} from "@/lib/review-replies";
import {
  ensureReviewToken,
  reviewRequestUrl,
} from "@/lib/review-request";
import { buildPageMetadata } from "@/lib/seo";
import {
  EMPTY_AVAILABLE_TODAY,
  getCompanyAvailableToday,
  type CompanyAvailableToday,
} from "@/lib/available-today";
import {
  EMPTY_BUSINESS_HOURS,
  getCompanyBusinessHours,
  type CompanyBusinessHours,
} from "@/lib/business-hours";
import {
  EMPTY_LEAD_PREFERENCES,
  getCompanyLeadPreferences,
  type CompanyLeadPreferences,
} from "@/lib/lead-preferences";
import {
  isOfferPubliclyLive,
  listCompanyOffers,
} from "@/lib/company-offers";
import { listCompanyProjects } from "@/lib/company-projects";
import { utcDay } from "@/lib/listing-stats";
import { getAutoReviewRequestOptOut } from "@/lib/auto-review-request";
import { getWeeklyDigestOptOut } from "@/lib/weekly-digest";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { token } = await params;
  return buildPageMetadata({
    title: "Manage your listing",
    description: "Update your Michigan Garage Pros company listing.",
    path: `/manage/${token}/`,
    noIndex: true,
  });
}

type ManageBillingProps = {
  stripeConfigured: boolean;
  planId: string | null;
  planName: string | null;
  planPriceMonthly: number | null;
  subscriptionStatus: string | null;
  subscriptionStatusLabel: string;
  canManageBilling: boolean;
};

type LoadedManage = {
  token: string;
  companyName: string;
  companySlug: string;
  companyCity: string;
  featured: boolean;
  billing: ManageBillingProps;
  performance: ListingPerformance | null;
  responsiveness: CompanyResponsivenessMetrics | null;
  badgePerformance: BadgeCompanyPerformance | null;
  reviewSummary: ReviewSummary;
  fields: ListingFields;
  pendingEdit: { id: number; createdAt: string } | null;
  reviewUrl: string | null;
  leads: CompanyLead[];
  leadTotals: CompanyLeadTotals;
  reviews: ManageReview[];
  media: CompanyMedia;
  trust: CompanyTrust;
  notifyEmail: string | null;
  weeklyDigestOptOut: boolean;
  autoReviewRequestOptOut: boolean;
  leadPreferences: CompanyLeadPreferences;
  availableToday: CompanyAvailableToday;
  businessHours: CompanyBusinessHours;
  reviewLinkVisits: number;
  hasActiveOffer: boolean;
  hasApprovedProject: boolean;
  badgeImpressions: number;
};

function emptyBilling(stripeConfigured: boolean): ManageBillingProps {
  return {
    stripeConfigured,
    planId: null,
    planName: null,
    planPriceMonthly: null,
    subscriptionStatus: null,
    subscriptionStatusLabel: formatSubscriptionStatus(null),
    canManageBilling: false,
  };
}

function billingFromInfo(
  info: CompanyBillingInfo,
  stripeConfigured: boolean,
): ManageBillingProps {
  return {
    stripeConfigured,
    planId: info.planId,
    planName: info.planName,
    planPriceMonthly: info.planPriceMonthly,
    subscriptionStatus: info.stripeSubscriptionStatus,
    subscriptionStatusLabel: formatSubscriptionStatus(
      info.stripeSubscriptionStatus,
    ),
    canManageBilling: stripeConfigured && info.canManageBilling,
  };
}

async function loadManagePage(token: string): Promise<LoadedManage | null> {
  if (!isValidManageTokenFormat(token)) return null;

  const env = await getEnv();
  const stripeConfigured = Boolean(env.STRIPE_SECRET_KEY?.trim());
  const db = await getDb();
  const company = await getCompanyByManageToken(db, token);
  if (!company) return null;

  const seed = getCompanyBySlug(company.slug);
  let fields = company.fields;
  if (seed) {
    const seedFields = listingFieldsFromCompany(seed);
    fields = {
      about: fields.about || seedFields.about,
      phone: fields.phone || seedFields.phone,
      phoneAlt: fields.phoneAlt || seedFields.phoneAlt,
      website: fields.website || seedFields.website,
      address: fields.address || seedFields.address,
      hours: fields.hours || seedFields.hours,
      emergencyHours: fields.emergencyHours || seedFields.emergencyHours,
      services: fields.services.length ? fields.services : seedFields.services,
      serviceArea: fields.serviceArea.length
        ? fields.serviceArea
        : seedFields.serviceArea,
    };
  }

  const pending = await db
    .prepare(
      `SELECT id, created_at FROM listing_edit_requests
       WHERE company_slug = ? AND status = 'pending'
       ORDER BY datetime(created_at) DESC LIMIT 1`,
    )
    .bind(company.slug)
    .first<{ id: number; created_at: string }>();

  const meta = await db
    .prepare(`SELECT featured, city FROM companies WHERE slug = ? LIMIT 1`)
    .bind(company.slug)
    .first<{ featured: number; city: string }>();

  const reviewToken = await ensureReviewToken(db, company.slug);

  let performance: ListingPerformance | null = null;
  try {
    performance = await getListingPerformance(db, company.slug);
  } catch (err) {
    // Stats are additive — never block the manage form if the table is missing.
    console.error("manage performance load failed", err);
    performance = null;
  }

  let badgePerformance: BadgeCompanyPerformance | null = null;
  try {
    badgePerformance = await getBadgeCompanyPerformance(db, company.slug);
  } catch (err) {
    console.error("manage badge performance load failed", err);
    badgePerformance = null;
  }

  let reviewSummary: ReviewSummary = { average: 0, count: 0 };
  try {
    const summaryRow = await db
      .prepare(
        `SELECT AVG(rating) AS avg_rating, COUNT(*) AS review_count
         FROM company_reviews
         WHERE status = 'visible' AND company_slug = ?`,
      )
      .bind(company.slug)
      .first<{ avg_rating: number; review_count: number }>();
    const count = Number(summaryRow?.review_count) || 0;
    reviewSummary = {
      count,
      average:
        count > 0 && summaryRow?.avg_rating != null
          ? Number(summaryRow.avg_rating) || 0
          : 0,
    };
  } catch (err) {
    console.error("manage review summary load failed", err);
    reviewSummary = { average: 0, count: 0 };
  }

  let responsiveness: CompanyResponsivenessMetrics | null = null;
  try {
    responsiveness = await getCompanyResponsiveness(db, company.slug, {
      preferLive: true,
    });
  } catch (err) {
    // Responsiveness is additive (migration 0029) — never block the form.
    console.error("manage responsiveness load failed", err);
    responsiveness = null;
  }

  let leads: CompanyLead[] = [];
  let leadTotals: CompanyLeadTotals = emptyCompanyLeadTotals();
  try {
    leads = await listCompanyLeads(db, company.slug, { markViewed: true });
    leadTotals = summarizeCompanyLeads(leads);
  } catch (err) {
    // Inbox is additive — never block the manage form if migration is pending.
    console.error("manage leads load failed", err);
    leads = [];
    leadTotals = emptyCompanyLeadTotals();
  }

  let reviews: ManageReview[] = [];
  try {
    reviews = await listCompanyApprovedReviews(db, company.slug);
  } catch (err) {
    // Replies are additive — never block the manage form if migration is pending.
    console.error("manage reviews load failed", err);
    reviews = [];
  }

  let media: CompanyMedia = emptyCompanyMedia();
  try {
    media = await getCompanyMedia(db, company.slug);
  } catch (err) {
    // Media is additive — never block the manage form if migration is pending.
    console.error("manage media load failed", err);
    media = emptyCompanyMedia();
  }

  let trust: CompanyTrust = emptyCompanyTrust();
  try {
    trust = await getCompanyTrust(db, company.slug);
  } catch (err) {
    // Trust is additive — never block the manage form if migration is pending.
    console.error("manage trust load failed", err);
    trust = emptyCompanyTrust();
  }

  let notifyEmail: string | null = null;
  try {
    notifyEmail = await getCompanyNotifyEmail(db, company.slug);
  } catch (err) {
    // notify_email has existed since migration 0012 — still never block the form.
    console.error("manage notify email load failed", err);
    notifyEmail = null;
  }

  let weeklyDigestOptOut = false;
  try {
    weeklyDigestOptOut = await getWeeklyDigestOptOut(db, company.slug);
  } catch (err) {
    // Digest prefs are additive (migration 0023) — never block the form.
    console.error("manage weekly digest preference load failed", err);
    weeklyDigestOptOut = false;
  }

  let autoReviewRequestOptOut = false;
  try {
    autoReviewRequestOptOut = await getAutoReviewRequestOptOut(
      db,
      company.slug,
    );
  } catch (err) {
    // Auto-review prefs are additive (migration 0052) — never block the form.
    console.error("manage auto-review preference load failed", err);
    autoReviewRequestOptOut = false;
  }

  let leadPreferences: CompanyLeadPreferences = {
    ...EMPTY_LEAD_PREFERENCES,
  };
  try {
    const prefs = await getCompanyLeadPreferences(db, company.slug);
    if (prefs) leadPreferences = prefs;
  } catch (err) {
    // Lead prefs are additive (migration 0032) — never block the form.
    console.error("manage lead preferences load failed", err);
    leadPreferences = { ...EMPTY_LEAD_PREFERENCES };
  }

  let availableToday: CompanyAvailableToday = { ...EMPTY_AVAILABLE_TODAY };
  try {
    const status = await getCompanyAvailableToday(db, company.slug);
    if (status) availableToday = status;
  } catch (err) {
    // Available today is additive (migration 0044) — never block the form.
    console.error("manage available-today load failed", err);
    availableToday = { ...EMPTY_AVAILABLE_TODAY };
  }

  let businessHours: CompanyBusinessHours = { ...EMPTY_BUSINESS_HOURS };
  try {
    const hours = await getCompanyBusinessHours(db, company.slug);
    if (hours) businessHours = hours;
  } catch (err) {
    // Business hours are additive (migration 0049) — never block the form.
    console.error("manage business hours load failed", err);
    businessHours = { ...EMPTY_BUSINESS_HOURS };
  }

  let billing = emptyBilling(stripeConfigured);
  try {
    const info = await getCompanyBillingInfo(db, company.slug);
    billing = billingFromInfo(info, stripeConfigured);
  } catch (err) {
    // Billing columns are additive (migration 0024) — never block the form.
    console.error("manage billing load failed", err);
    billing = emptyBilling(stripeConfigured);
  }

  let reviewLinkVisits = 0;
  try {
    const row = await db
      .prepare(
        `SELECT COALESCE(SUM(review_link_visits), 0) AS n
         FROM listing_stats_daily WHERE company_slug = ?`,
      )
      .bind(company.slug)
      .first<{ n: number }>();
    reviewLinkVisits = Number(row?.n ?? 0);
  } catch (err) {
    // Stats are additive — never block the manage form.
    console.error("manage review link visits load failed", err);
    reviewLinkVisits = 0;
  }

  let hasActiveOffer = false;
  try {
    const offers = await listCompanyOffers(db, company.slug);
    const today = utcDay();
    hasActiveOffer = offers.some((o) => isOfferPubliclyLive(o, today));
  } catch (err) {
    console.error("manage active offer load failed", err);
    hasActiveOffer = false;
  }

  let hasApprovedProject = false;
  try {
    const projects = await listCompanyProjects(db, company.slug);
    hasApprovedProject = projects.some((p) => p.status === "approved");
  } catch (err) {
    console.error("manage approved project load failed", err);
    hasApprovedProject = false;
  }

  let badgeImpressions = 0;
  try {
    const row = await db
      .prepare(
        `SELECT COALESCE(SUM(impressions), 0) AS n
         FROM badge_stats_daily WHERE company_slug = ?`,
      )
      .bind(company.slug)
      .first<{ n: number }>();
    badgeImpressions = Number(row?.n ?? 0);
  } catch (err) {
    // Prefer lifetime sum; fall back to recent windows already loaded.
    console.error("manage badge impressions load failed", err);
    badgeImpressions =
      (badgePerformance?.current.impressions ?? 0) +
      (badgePerformance?.previous.impressions ?? 0);
  }

  return {
    token,
    companyName: company.name,
    companySlug: company.slug,
    companyCity: meta?.city || seed?.city || "",
    featured: Boolean(meta?.featured),
    billing,
    performance,
    responsiveness,
    badgePerformance,
    reviewSummary,
    fields,
    pendingEdit: pending
      ? { id: pending.id, createdAt: pending.created_at }
      : null,
    reviewUrl: reviewToken ? reviewRequestUrl(reviewToken) : null,
    leads,
    leadTotals,
    reviews,
    media,
    trust,
    notifyEmail,
    weeklyDigestOptOut,
    autoReviewRequestOptOut,
    leadPreferences,
    availableToday,
    businessHours,
    reviewLinkVisits,
    hasActiveOffer,
    hasApprovedProject,
    badgeImpressions,
  };
}

export default async function ManageListingPage({ params }: PageProps) {
  const { token } = await params;

  let loaded: LoadedManage | null = null;
  try {
    loaded = await loadManagePage(token);
  } catch {
    loaded = null;
  }

  if (!loaded) {
    return <ManageLinkInvalid />;
  }

  return (
    <ManageListingClient
      token={loaded.token}
      companyName={loaded.companyName}
      companySlug={loaded.companySlug}
      companyCity={loaded.companyCity}
      featured={loaded.featured}
      billing={loaded.billing}
      performance={loaded.performance}
      responsiveness={loaded.responsiveness}
      badgePerformance={loaded.badgePerformance}
      reviewSummary={loaded.reviewSummary}
      initialFields={loaded.fields}
      pendingEdit={loaded.pendingEdit}
      initialReviewUrl={loaded.reviewUrl}
      initialLeads={loaded.leads}
      initialLeadTotals={loaded.leadTotals}
      initialReviews={loaded.reviews}
      initialLogoUrl={loaded.media.logoUrl}
      initialPhotoUrl={loaded.media.photoUrl}
      initialTrust={loaded.trust}
      initialNotifyEmail={loaded.notifyEmail}
      initialWeeklyDigestOptOut={loaded.weeklyDigestOptOut}
      initialAutoReviewRequestOptOut={loaded.autoReviewRequestOptOut}
      initialLeadPreferences={loaded.leadPreferences}
      initialAvailableToday={loaded.availableToday}
      initialBusinessHours={loaded.businessHours}
      initialReviewLinkVisits={loaded.reviewLinkVisits}
      initialHasActiveOffer={loaded.hasActiveOffer}
      initialHasApprovedProject={loaded.hasApprovedProject}
      initialBadgeImpressions={loaded.badgeImpressions}
    />
  );
}
