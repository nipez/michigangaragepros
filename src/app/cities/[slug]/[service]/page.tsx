import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CityServicePage } from "@/components/CityServicePage";
import { getCityBySlug } from "@/data/cities";
import { getCityServiceSeo, PRIORITY_CITY_SLUGS } from "@/data/growth";
import { SERVICES, getServiceBySlug } from "@/data/services";
import {
  countProsForCityService,
  isCityServiceIndexable,
  isPriorityCitySlug,
} from "@/lib/indexability";
import {
  buildCityServiceIntro,
  defaultCityRepairTitle,
} from "@/lib/localPageContent";
import { notFoundMetadata } from "@/lib/notFoundMetadata";
import { buildPageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  const params: { slug: string; service: string }[] = [];
  for (const slug of PRIORITY_CITY_SLUGS) {
    for (const service of SERVICES) {
      params.push({ slug, service: service.slug });
    }
  }
  return params;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; service: string }>;
}): Promise<Metadata> {
  const { slug, service: serviceSlug } = await params;
  const city = getCityBySlug(slug);
  const service = getServiceBySlug(serviceSlug);
  if (!city || !service || !isPriorityCitySlug(slug)) {
    return notFoundMetadata;
  }
  const indexable = isCityServiceIndexable(city.slug, service);
  const seo = getCityServiceSeo(city.slug, service.slug);
  const intro = buildCityServiceIntro(
    city,
    service,
    countProsForCityService(city.slug, service),
  );
  const description = (seo?.description ?? intro).slice(0, 160);
  const fallbackTitle =
    service.slug === "garage-door-repair"
      ? defaultCityRepairTitle(city)
      : `${service.localTitle} in ${city.name}, ${city.state}`;
  return buildPageMetadata({
    title: seo?.title ?? fallbackTitle,
    description,
    path: `/cities/${city.slug}/${service.slug}/`,
    absoluteTitle: Boolean(seo?.title),
    noIndex: !indexable,
    followWhenNoIndex: true,
    includeCanonical: true,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; service: string }>;
}) {
  const { slug, service: serviceSlug } = await params;
  // Only ship priority city × service URLs (not all 122 cities).
  // Non-priority /cities/{city}/{service}/ → 301 to city hub (next.config).
  if (!isPriorityCitySlug(slug)) {
    notFound();
  }
  const city = getCityBySlug(slug);
  const service = getServiceBySlug(serviceSlug);
  if (!city || !service) notFound();
  return <CityServicePage city={city} service={service} />;
}
