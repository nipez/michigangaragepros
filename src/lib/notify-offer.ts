/**
 * Pure operator notification formatter for pending company offers.
 * Kept separate from notify.ts so unit tests can import without Cloudflare.
 */

/** Keep intentional blank lines; only drop null optional fields. */
function keepLines(lines: Array<string | null>): string[] {
  return lines.filter((l): l is string => l !== null);
}

export function formatOfferNotify(offer: {
  id: number | string;
  companyName: string;
  companySlug: string;
  title: string;
  endsOn: string;
}) {
  const lines = keepLines([
    "New company special/offer awaiting review",
    "",
    `ID: ${offer.id}`,
    `Company: ${offer.companyName}`,
    `Listing slug: ${offer.companySlug}`,
    `Title: ${offer.title}`,
    `Ends on: ${offer.endsOn}`,
    "",
    "Review in /admin/offers/",
  ]);

  return {
    kind: "offer" as const,
    subject: `Offer pending: ${offer.companyName}`,
    text: lines.join("\n"),
  };
}
