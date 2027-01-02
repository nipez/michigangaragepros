import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CityPage } from "@/components/CityPage";
import { CITIES, getCityBySlug } from "@/data/cities";
import { getCitySeo } from "@/data/growth";
import { countProsForCity, isCityIndexable } from "@/lib/indexability";
import {
  buildCityIntro,
  defaultCityDirectoryTitle,
} from "@/lib/localPageContent";
import { notFoundMetadata } from "@/lib/notFoundMetadata";
import { buildPageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return CITIES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const city = getCityBySlug(slug);
  if (!city) return notFoundMetadata;
  const seo = getCitySeo(city.slug);
  const title = seo?.title ?? defaultCityDirectoryTitle(city);
  const indexable = isCityIndexable(city.slug);
  const intro = buildCityIntro(city, countProsForCity(city.slug));
  return buildPageMetadata({
    title,
    description:
      seo?.description ??
      intro.slice(0, 160) ??
      `Compare the best garage door companies in ${city.name}, MI — ratings, services, service areas, and how to choose a local pro.`,
    path: `/cities/${city.slug}/`,
    absoluteTitle: Boolean(seo?.title),
    noIndex: !indexable,
    followWhenNoIndex: true,
    includeCanonical: true,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const city = getCityBySlug(slug);
  if (!city) notFound();
  return <CityPage city={city} />;
}
