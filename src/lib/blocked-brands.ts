/**
 * Central filter ensuring excluded third-party brands/assets never appear
 * in Le Radial's catalog, APIs, sitemap, settings, or social automation.
 */

const BLOCKED_BRAND_RE = /\b(xbri|sunset)\b/i;
const BLOCKED_URL_RE = /(xbri\.com\.py|sunset\.com\.py|\/xbri[-_./]|\/sunset[-_./]|brutus|fastway|xcurve|cargoplus)/i;

export function isBlockedBrandName(value?: string | null): boolean {
  if (!value) return false;
  return BLOCKED_BRAND_RE.test(String(value));
}

export function isBlockedAssetUrl(url?: string | null): boolean {
  if (!url) return false;
  return BLOCKED_URL_RE.test(String(url));
}

export function isBlockedProduct(p?: {
  brand?: string | null;
  model?: string | null;
  slug?: string | null;
  image_url?: string | null;
  catalog_url?: string | null;
} | null): boolean {
  if (!p) return false;
  if (isBlockedBrandName(p.brand)) return true;
  if (p.slug && /^(?:xbri|sunset)[-_]/i.test(String(p.slug).trim())) return true;
  if (p.slug && /\b(xbri|sunset)\b/i.test(String(p.slug).replace(/[-_]/g, " "))) return true;
  if (isBlockedBrandName(p.model)) return true;
  return false;
}

export function sanitizePublicSettings<T extends Record<string, any> | null>(settings: T): T {
  if (!settings || typeof settings !== "object") return settings;
  const next: Record<string, any> = { ...settings };

  if (typeof next.hero_title === "string" && /xbri|brutus|sunset/i.test(next.hero_title)) {
    next.hero_title = "Neumáticos de primeras marcas";
  }
  if (typeof next.hero_subtitle === "string" && /xbri|brutus|sunset/i.test(next.hero_subtitle)) {
    next.hero_subtitle = "Envíos a todo el país y asesoramiento experto";
  }
  if (typeof next.hero_description === "string" && /xbri|brutus|sunset/i.test(next.hero_description)) {
    next.hero_description =
      "Encontrá la medida exacta para tu auto, camioneta, SUV, camión o maquinaria agrícola con 15% OFF por transferencia o cuotas sin interés.";
  }
  if (typeof next.hero_image_url === "string" && isBlockedAssetUrl(next.hero_image_url)) {
    next.hero_image_url = "";
  }
  if (next.category_images && typeof next.category_images === "object") {
    const cleanedImages: Record<string, any> = {};
    for (const [k, v] of Object.entries(next.category_images)) {
      if (/xbri|sunset/i.test(k)) continue;
      if (typeof v === "string" && (isBlockedAssetUrl(v) || /xbri|sunset/i.test(v))) continue;
      cleanedImages[k] = v;
    }
    next.category_images = cleanedImages;
  }

  return next as T;
}
