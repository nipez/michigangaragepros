import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  OPENER_ERROR_BRANDS,
  getOpenerBrand,
  openerErrorCodesPath,
} from "@/data/openerErrorCodes";
import { OpenerErrorCodesBrandPage } from "@/components/OpenerErrorCodesBrandPage";
import { buildPageMetadata } from "@/lib/seo";

type Params = { brand: string };

export function generateStaticParams(): Params[] {
  return OPENER_ERROR_BRANDS.map((b) => ({ brand: b.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { brand: slug } = await params;
  const brand = getOpenerBrand(slug);
  if (!brand) {
    return buildPageMetadata({
      title: "Opener error codes",
      description: "Garage door opener blink code lookup.",
      path: openerErrorCodesPath(),
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: `${brand.name} Opener Error Codes & Blinking Lights`,
    description: `${brand.seoBlurb} Manufacturer-sourced meanings and Michigan quote requests.`,
    path: openerErrorCodesPath(brand.slug),
  });
}

export default async function Page({
  params,
}: {
  params: Promise<Params>;
}) {
  const { brand: slug } = await params;
  const brand = getOpenerBrand(slug);
  if (!brand) notFound();
  return <OpenerErrorCodesBrandPage brand={brand} />;
}
