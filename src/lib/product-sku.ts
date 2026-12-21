import { cleanTireSize } from "@/lib/utils";

export interface ProductSkuInput {
  id?: string | null;
  slug?: string | null;
  brand?: string | null;
  model?: string | null;
  size?: string | null;
  category?: string | null;
  sku?: string | null;
  gtin?: string | null;
  mpn?: string | null;
}

export interface ProductIdentifiers {
  sku: string;
  autoSku: string;
  customSku: string | null;
  gtin: string | null;
  hasValidGtin: boolean;
  mpn: string | null;
}

export type CategoryImagesMeta = Record<string, string> | null | undefined;

function extractBrandCode(brand?: string | null): string {
  const cleaned = String(brand || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (!cleaned) return "GEN";
  return cleaned.slice(0, 3).padEnd(3, "X");
}

function extractRimCode(size?: string | null, model?: string | null): string {
  const tryExtract = (raw?: string | null): string | null => {
    const s = cleanTireSize(raw).toUpperCase().replace(/,/g, ".").trim();
    if (!s) return null;
    // Standard radial: 205/55R16, 295/80R22.5, 245/40ZR19, 11R22.5
    const mRadial = s.match(/Z?R\s*(\d{2}(?:\.5)?)(?![0-9.])/);
    if (mRadial) return mRadial[1].replace(".", "");
    // Diagonal / agro / moto / industrial: 11L-15, 16.9-24, 10.5/65-16, 90/90-18, 6.00-9
    const mDiag = s.match(/(?:[-/X])\s*(\d{1,2}(?:\.5)?)(?:[A-Z]*)$/);
    if (mDiag) {
      const n = parseFloat(mDiag[1]);
      if (!Number.isNaN(n) && n >= 8 && n <= 54) {
        return mDiag[1].replace(".", "").padStart(2, "0");
      }
    }
    return null;
  };
  return tryExtract(size) || tryExtract(model) || "00";
}

/**
 * Genera un SKU determinístico, fijo y único para cualquier producto de Le Radial
 * sin modificar la base de datos: formato distribuidora `LR-<MARCA3>-<ARO>-<ID5>`.
 * Ej: `LR-FIR-17-478B2` (Le Radial · Firestone · Aro 17 · ID 478B2).
 */
export function getAutoProductSku(product: ProductSkuInput | null | undefined): string {
  const brandCode = extractBrandCode(product?.brand);
  const rimCode = extractRimCode(product?.size, product?.model);
  const rawId = String(product?.id || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  const suffix = rawId.length >= 5 ? rawId.slice(0, 5) : rawId || "NUEVO";
  return `LR-${brandCode}-${rimCode}-${suffix}`;
}

export function normalizeSkuValue(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = String(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, "");
  // Ignorar placeholders temporales copiados antes de guardar un producto nuevo (ej. LR-BRI-225-NUEVO)
  if (!cleaned || cleaned === "NUEVO" || /[-_]NUEVO$/i.test(cleaned)) return null;
  return cleaned.length >= 2 ? cleaned.slice(0, 64) : null;
}

export function normalizeGtinValue(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, "");
  return digits.length > 0 ? digits.slice(0, 14) : null;
}

/**
 * Valida longitud (8, 12, 13 o 14 dígitos) y dígito verificador GS1 Mod-10
 * de un código de barras GTIN / EAN-13 / UPC-A.
 */
export function isValidGtin(raw?: string | null): boolean {
  const digits = normalizeGtinValue(raw);
  if (!digits) return false;
  if (![8, 12, 13, 14].includes(digits.length)) return false;
  if (/^0+$/.test(digits)) return false;

  const nums = digits.split("").map((d) => parseInt(d, 10));
  const check = nums[nums.length - 1];
  let sum = 0;
  // GS1 weights alternate 3 and 1 starting from the rightmost payload digit
  for (let i = nums.length - 2, pos = 0; i >= 0; i--, pos++) {
    sum += nums[i] * (pos % 2 === 0 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  return check === expected;
}

export function normalizeMpnValue(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = String(raw).trim().toUpperCase().slice(0, 70);
  return cleaned.length > 0 ? cleaned : null;
}

export function getProductSku(
  product: ProductSkuInput | null | undefined,
  categoryImages?: CategoryImagesMeta,
): string {
  const direct = normalizeSkuValue(product?.sku);
  if (direct) return direct;
  if (product?.id && categoryImages) {
    const override = normalizeSkuValue(categoryImages[`sku:${product.id}`]);
    if (override) return override;
  }
  return getAutoProductSku(product);
}

export function getProductGtin(
  product: ProductSkuInput | null | undefined,
  categoryImages?: CategoryImagesMeta,
): string | null {
  const direct = normalizeGtinValue(product?.gtin);
  if (direct) return direct;
  if (product?.id && categoryImages) {
    return normalizeGtinValue(categoryImages[`gtin:${product.id}`]);
  }
  return null;
}

export function getProductMpn(
  product: ProductSkuInput | null | undefined,
  categoryImages?: CategoryImagesMeta,
): string | null {
  const direct = normalizeMpnValue(product?.mpn);
  if (direct) return direct;
  if (product?.id && categoryImages) {
    return normalizeMpnValue(categoryImages[`mpn:${product.id}`]);
  }
  return null;
}

export function getProductIdentifiers(
  product: ProductSkuInput | null | undefined,
  categoryImages?: CategoryImagesMeta,
): ProductIdentifiers {
  const autoSku = getAutoProductSku(product);
  const directSku = normalizeSkuValue(product?.sku);
  const overrideSku =
    product?.id && categoryImages ? normalizeSkuValue(categoryImages[`sku:${product.id}`]) : null;
  const customSku = directSku || overrideSku || null;
  const sku = customSku || autoSku;
  const gtin = getProductGtin(product, categoryImages);
  const hasValidGtin = isValidGtin(gtin);
  const mpn = getProductMpn(product, categoryImages);
  return { sku, autoSku, customSku, gtin, hasValidGtin, mpn };
}

/**
 * Devuelve la propiedad schema.org correcta según el largo del GTIN
 * (`gtin8`, `gtin12`, `gtin13` o `gtin14`).
 */
export function getSchemaGtinProperty(gtin: string): "gtin8" | "gtin12" | "gtin13" | "gtin14" {
  if (gtin.length === 8) return "gtin8";
  if (gtin.length === 12) return "gtin12";
  if (gtin.length === 14) return "gtin14";
  return "gtin13";
}

export function normalizeCodeCompact(raw?: string | null): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * Detecta si una búsqueda del usuario parece un código SKU (LR-...), EAN/GTIN (8-14 dígitos)
 * o sufijo hexadecimal de SKU, para priorizar coincidencia directa de producto.
 */
export function isLikelyProductCodeQuery(rawQuery?: string | null): boolean {
  const q = String(rawQuery || "").trim().toUpperCase();
  if (!q) return false;
  // Formato LR-... con o sin guiones (ej: LR-FIR-17-478B2 o LRFIR17478B2)
  if (/^LR[-\s]?[A-Z0-9]{2,}/.test(q)) return true;
  // Código de barras EAN/UPC/GTIN puro de 8 a 14 dígitos
  if (/^\d{8,14}$/.test(q.replace(/[\s-]/g, ""))) return true;
  return false;
}

/**
 * Comprueba si un producto coincide por SKU (automático o personalizado), GTIN/EAN o MPN.
 */
export function matchProductByCode(
  product: ProductSkuInput,
  rawQuery?: string | null,
  categoryImages?: CategoryImagesMeta,
): "exact" | "partial" | null {
  const qCompact = normalizeCodeCompact(rawQuery);
  if (qCompact.length < 4) return null;

  const { sku, autoSku, gtin, mpn } = getProductIdentifiers(product, categoryImages);
  const skuCompact = normalizeCodeCompact(sku);
  const autoCompact = normalizeCodeCompact(autoSku);
  const gtinCompact = normalizeCodeCompact(gtin);
  const mpnCompact = normalizeCodeCompact(mpn);

  if (
    qCompact === skuCompact ||
    qCompact === autoCompact ||
    (gtinCompact && qCompact === gtinCompact) ||
    (mpnCompact && qCompact === mpnCompact)
  ) {
    return "exact";
  }

  // Coincidencia parcial por prefijo SKU (ej: "LR-FIR-17") o sufijo de 5 chars exacto del ID (ej: "478B2")
  const idSuffix = autoSku.split("-").pop() || "";
  if (qCompact.length >= 5 && idSuffix && qCompact === idSuffix) {
    return "exact";
  }
  if (
    qCompact.startsWith("LR") &&
    qCompact.length >= 5 &&
    (skuCompact.includes(qCompact) || autoCompact.includes(qCompact))
  ) {
    return "partial";
  }
  if (mpnCompact && mpnCompact.length >= 4 && qCompact.length >= 4 && mpnCompact.includes(qCompact)) {
    return "partial";
  }
  if (gtinCompact && qCompact.length >= 6 && gtinCompact.includes(qCompact)) {
    return "partial";
  }

  return null;
}
