/**
 * Pure helpers for /opener-error-codes/ lookup + quote prefill.
 */
import {
  ERROR_CODES_PATH,
  OPENER_ERROR_BRANDS,
  getOpenerBrand,
  getOpenerBrandGeneration,
  getOpenerErrorCode,
  openerErrorCodesPath,
  type OpenerBrand,
  type OpenerCodeGeneration,
  type OpenerErrorCode,
} from "@/data/openerErrorCodes";
import { buildQuoteHref, type QuoteLinkParams } from "@/lib/quote-links";

export type OpenerCodeLookup = {
  brand: OpenerBrand;
  generation: OpenerCodeGeneration;
  code: OpenerErrorCode;
  problemSummary: string;
};

export function lookupOpenerErrorCode(opts: {
  brandSlug: string;
  generationId: string;
  codeId: string;
}): OpenerCodeLookup | null {
  const brand = getOpenerBrand(opts.brandSlug);
  if (!brand) return null;
  const generation = getOpenerBrandGeneration(brand, opts.generationId);
  if (!generation) return null;
  const code = getOpenerErrorCode(brand, opts.generationId, opts.codeId);
  if (!code) return null;

  const brandLabel = brand.alsoKnownAs[0] ?? brand.name;
  const problemSummary =
    `${brandLabel} opener ${code.pattern}: ${code.meaning}`.slice(0, 180);

  return { brand, generation, code, problemSummary };
}

/**
 * Prefills Garage Door Opener service + issue summary + src=error-codes.
 */
export function buildOpenerErrorCodeQuoteHref(
  lookup: OpenerCodeLookup,
  opts: { city?: string; cityName?: string; zip?: string } = {},
): string {
  const timing =
    lookup.code.severity === "pro" ? "This week" : "Flexible";

  const params: QuoteLinkParams = {
    service: "Garage Door Opener",
    issue: lookup.problemSummary,
    timing,
    source: "error-codes",
  };
  if (opts.city) params.city = opts.city;
  if (opts.cityName) params.cityName = opts.cityName;
  if (opts.zip) params.zip = opts.zip;
  return buildQuoteHref(params);
}

export function openerErrorCodesHubHref(): string {
  return ERROR_CODES_PATH;
}

export function openerErrorCodesBrandHref(brandSlug: string): string {
  return openerErrorCodesPath(brandSlug);
}

/** Count of verified codes across all brands (for tests / hub copy). */
export function countVerifiedOpenerErrorCodes(): number {
  return OPENER_ERROR_BRANDS.reduce(
    (sum, brand) =>
      sum + brand.generations.reduce((gSum, g) => gSum + g.codes.length, 0),
    0,
  );
}
