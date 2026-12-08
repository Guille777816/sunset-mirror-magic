import { BRANDS_UHP } from "./brands-uhp";
import { BRANDS_MAINSTREAM } from "./brands-mainstream";
import { BRANDS_EMERGING } from "./brands-emerging";
import type { BrandGuide } from "./types";

export * from "./types";

/**
 * Todas las marcas de la Revista Le Radial (82 marcas del catálogo Michelin Argentina).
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

/**
 * Orden editorial de las hojas de la Revista (Hoja 01 a Hoja 82):
 * 1. Primero las marcas que ya tienen foto real de portada Le Radial (Ferrari, Audi, BMW, Chevrolet, etc.)
 * 2. Luego las marcas destacadas UHP / líderes (Porsche, Lamborghini, Mercedes, Toyota, VW, Ford...)
 * 3. Luego el resto en orden alfabético A-Z.
 */
export const MAGAZINE_PAGES: BrandGuide[] = (() => {
  const withPhoto = ALL_BRAND_GUIDES.filter((b) => Boolean(b.coverImage)).sort((a, b) => {
    // Ferrari siempre abre la Hoja 01 como portada estrella; luego destacadas con foto, luego A-Z
    if (a.slug === "ferrari") return -1;
    if (b.slug === "ferrari") return 1;
    if (a.featured && !b.featured) return -1;
    if (!a.featured && b.featured) return 1;
    return a.name.localeCompare(b.name, "es");
  });
  const withoutPhotoFeatured = ALL_BRAND_GUIDES.filter((b) => !b.coverImage && b.featured);
  const rest = ALL_BRAND_GUIDES.filter((b) => !b.coverImage && !b.featured).sort((a, b) =>
    a.name.localeCompare(b.name, "es")
  );
  return [...withPhoto, ...withoutPhotoFeatured, ...rest];
})();

export const BRAND_GUIDES_BY_SLUG: Record<string, BrandGuide> = Object.fromEntries(
  ALL_BRAND_GUIDES.map((b) => [b.slug.toLowerCase(), b])
);

export function getBrandGuide(slug: string | undefined | null): BrandGuide | undefined {
  if (!slug) return undefined;
  return BRAND_GUIDES_BY_SLUG[slug.toLowerCase().trim()];
}

export function getMagazinePageIndex(slug: string | undefined | null): number {
  if (!slug) return -1;
  const s = slug.toLowerCase().trim();
  return MAGAZINE_PAGES.findIndex((b) => b.slug === s);
}

export function countBrandModels(brand: BrandGuide): number {
  return brand.models.reduce((acc, sec) => acc + sec.rows.length, 0);
}
