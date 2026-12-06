/**
 * Etiquetas promocionales visuales por marca (30% OFF / 40% OFF).
 * Mantiene intacto el precio real de venta (price_ars, transferencia y cuotas)
 * y solo muestra el cartel de descuento en la foto y el precio de referencia tachado.
 */

const BRAND_PROMO_DISCOUNTS: Record<string, number> = {
  // 40% OFF (línea promocional fuerte)
  PIRELLI: 40,
  "FORMULA (PIRELLI)": 40,
  TOYO: 40,
  "JK TYRE": 40,
  TORNEL: 40,

  // 30% OFF
  FATE: 30,
  FIRESTONE: 30,
  BRIDGESTONE: 30,
  GOODYEAR: 30,
  CONTINENTAL: 30,
  EUROREPAR: 30,
  MIRAGE: 30,
};

export function getBrandPromoDiscount(brand?: string | null): number | null {
  if (!brand) return null;
  const key = String(brand).trim().toUpperCase().replace(/\s+/g, " ");
  if (key in BRAND_PROMO_DISCOUNTS) {
    return BRAND_PROMO_DISCOUNTS[key];
  }
  if (key.includes("PIRELLI")) return 40;
  if (key.includes("BRIDGESTONE") || key.includes("BRIDGSTONE")) return 30;
  return null;
}

export function getBrandReferencePrice(priceArs: number, discountPct: number): number {
  if (!priceArs || priceArs <= 0 || !discountPct || discountPct <= 0 || discountPct >= 95) {
    return priceArs;
  }
  return Math.round(priceArs / (1 - discountPct / 100));
}
