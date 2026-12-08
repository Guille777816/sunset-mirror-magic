import { BRANDS_UHP } from "./brands-uhp";
import { BRANDS_MAINSTREAM } from "./brands-mainstream";
import { BRANDS_EMERGING } from "./brands-emerging";
import type { BrandGuide } from "./types";

export * from "./types";

/**
 * Todas las marcas de la Revista Le Radial (82 marcas del catálogo Michelin Argentina).
 * Ordenadas con las destacadas primero o alfabéticamente según la vista.
 */
export const ALL_BRAND_GUIDES: BrandGuide[] = [
  ...BRANDS_UHP,
  ...BRANDS_MAINSTREAM,
  ...BRANDS_EMERGING,
];

export const ALL_BRAND_GUIDES_ALPHA: BrandGuide[] = [...ALL_BRAND_GUIDES].sort((a, b) =>
  a.name.localeCompare(b.name, "es")
);

export const FEATURED_BRAND_GUIDES: BrandGuide[] = ALL_BRAND_GUIDES.filter((b) => b.featured);

export const BRAND_GUIDES_BY_SLUG: Record<string, BrandGuide> = Object.fromEntries(
  ALL_BRAND_GUIDES.map((b) => [b.slug.toLowerCase(), b])
);

export function getBrandGuide(slug: string | undefined | null): BrandGuide | undefined {
  if (!slug) return undefined;
  return BRAND_GUIDES_BY_SLUG[slug.toLowerCase().trim()];
}

export function countBrandModels(brand: BrandGuide): number {
  return brand.models.reduce((acc, sec) => acc + sec.rows.length, 0);
}
