/**
 * Central product image resolver for Le Radial catalog & detail pages.
 *
 * Fixes four production issues without requiring manual DB intervention:
 * 1. Rewrites hotlink-blocked tiendaneumaticosposadas.com.ar URLs (403 ORB) to local WebP mirrors.
 * 2. Restores local Continental model WebP assets when image_url is null/empty.
 * 3. Strips known 404/broken external URLs and supplier "no-img" placeholders.
 * 4. Reuses verified working photos from sibling sizes of the exact same brand + model family.
 */

import { reclassifyMisclassifiedTruck } from "@/lib/tire-search";

export interface ProductImageInput {
  brand?: string | null;
  model?: string | null;
  slug?: string | null;
  size?: string | null;
  category?: string | null;
  categories?: string[] | null;
  image_url?: string | null;
  vehicle_image_url?: string | null;
}

export interface SiblingImageLookup {
  exact: Map<string, string>;
  prefix: Map<string, string>;
  code: Map<string, string>;
  brandCategory: Map<string, string>;
  brandAny: Map<string, string>;
}

export const POSADAS_LOCAL_IMAGE_MAP: Record<string, string> = {
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/cinturato-p1-img-1.jpg": "/images/products/posadas-cinturato-p1-img-1-3c7c98.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/cinturato-p1plus-img-1.jpg": "/images/products/posadas-cinturato-p1plus-img-1-ab991d.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/cinturato-p7-img-1.jpg": "/images/products/posadas-cinturato-p7-img-1-4e3aef.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/pzero-img-1.jpg": "/images/products/posadas-pzero-img-1-05f1b1.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/scorpion-all-terrain-plus-img-1.jpg": "/images/products/posadas-scorpion-all-terrain-plus-img-1-91f1a5.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/scorpion-atr-img-1.jpg": "/images/products/posadas-scorpion-atr-img-1-869632.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/scorpion-mtr-img-1.jpg": "/images/products/posadas-scorpion-mtr-img-1-c3e7db.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/scorpion-verde-all-season-img-1.jpg": "/images/products/posadas-scorpion-verde-all-season-img-1-827616.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2020/09/scorpionmud-img-1.jpg": "/images/products/posadas-scorpionmud-img-1-13582e.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2021/11/scorpion-ht-img-1.jpg": "/images/products/posadas-scorpion-ht-img-1-5bf2d9.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/WhatsApp-Image-2022-04-22-at-8.37.23-AM.jpeg": "/images/products/posadas-whatsapp-image-2022-04-22-at-8-37-23-am-0687cb.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/kits-x2-cinturato-p1plus.jpg": "/images/products/posadas-kits-x2-cinturato-p1plus-21a1fc.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/kits-x2-cinturato-p7.jpg": "/images/products/posadas-kits-x2-cinturato-p7-e9aad0.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/kits-x2-p-zero.jpg": "/images/products/posadas-kits-x2-p-zero-86c984.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/kits-x2-scorpion-verde.jpg": "/images/products/posadas-kits-x2-scorpion-verde-af55f1.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/kits-x4-scorpion-all-terrain-plus.jpg": "/images/products/posadas-kits-x4-scorpion-all-terrain-plus-a193d9.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/04/kits-x4-scorpion-verde-all-season.jpg": "/images/products/posadas-kits-x4-scorpion-verde-all-season-bf5f62.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/05/scorpion-img-1.jpg": "/images/products/posadas-scorpion-img-1-d5dfc4.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/10/Auto-Ali-y-Bala.jpg": "/images/products/posadas-auto-ali-y-bala-b90ba4.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2022/10/Camioneta-Ali-y-Bala-copy.jpg": "/images/products/posadas-camioneta-ali-y-bala-copy-80c36f.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2024/06/MT60-delantera-1.jpg": "/images/products/posadas-mt60-delantera-1-5c2876.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2024/06/MT60-trasera-1.jpg": "/images/products/posadas-mt60-trasera-1-8c5e97.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2024/06/SuperCity-delantero-1.jpg": "/images/products/posadas-supercity-delantero-1-b4fff2.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2024/06/SuperCity-trasero-1.jpg": "/images/products/posadas-supercity-trasero-1-ccab35.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2024/06/formula-evo-img-1.jpg": "/images/products/posadas-formula-evo-img-1-99e7a4.webp",
  "https://tiendaneumaticosposadas.com.ar/wp-content/uploads/2024/12/formula-evo-img-1.jpg": "/images/products/posadas-formula-evo-img-1-3aff59.webp",
};

export const BROKEN_EXTERNAL_IMAGE_URLS: ReadonlySet<string> = new Set([
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumaflores-camara-tr13_193bccb3-0b28-476e-803e-09ae73077e9a.jpg?v=1790925446",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumaflores-camara-tr218_13788618-3e57-4f24-869c-4935b48e3447.jpg?v=1790925436",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumaflores-camara-tr218_e222103f-68c9-4322-adeb-81b3f92db349.jpg?v=1790925442",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumaflores-camara-tr218_fc954091-6693-4a26-b776-06b364aa5389.jpg?v=1790925449",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumaflores-camara-tr78_3db6a32e-e18e-4fb9-9417-8d8869812082.png?v=1790925429",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-general-tire-altimax-one-s-01.webp?v=1790923151",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-general-tire-grabber-a-tx-01.webp?v=1790923159",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-general-tire-grabber-at3-01.webp?v=1790923158",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodride-sw606-02.webp?v=1791033090",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-cargo-marathon-3-01.webp?v=1790925846",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-eagle-f1-asymmetric-2-01.webp?v=1790923156",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-eagle-f1-asymmetric-3-01.webp?v=1790923192",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-eagle-f1-asymmetric-5-01.webp?v=1790923195",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-eagle-f1-asymmetric-6-01.webp?v=1790923197",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-eagle-f1-asymmetric-suv-01.webp?v=1790923156",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-eagle-f1-asymmetric-suv-rof-01.webp?v=1791027880",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-wrangler-boulder-mt-01.webp?v=1790923216",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-hankook-kinergy-xp-01.webp?v=1790923184",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-lanvigator-d802-01.webp?v=1791027646",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-lanvigator-ice-spider-01.webp?v=1791027665",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-lanvigator-s201-01.webp?v=1791027851",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-lanvigator-s205-01.webp?v=1791027642",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-lanvigator-s600-01.webp?v=1791027647",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-maxtrek-fortis-t5-01.webp?v=1790923697",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-maxtrek-su-800-01.webp?v=1790923707",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-cp661-215-65r15-96h-819.webp?v=1785894507",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-cp661-225-55r16-95v-419.webp?v=1785887514",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-cp671-215-70r16-100h-701.webp?v=1785887411",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-n-blue-eco-01.webp?v=1791027823",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-n-fera-primus-02.webp?v=1790923712",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-n7000-plus-01.webp?v=1791027636",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-nexen-winguard-ice-suv-01.webp?v=1791027830",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-speedmax-spm01t-01.webp?v=1791027841",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-tvs-im108-01.webp?v=1790923779",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-tvs-im45-01.webp?v=1790923757",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-tvs-tc09-01.webp?v=1790923765",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-tvs-tf36-01.webp?v=1790923757",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-tvs-ti09-01.webp?v=1790923772",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-windforce-ice-spider-01.webp?v=1791035135",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-windforce-trans-master-edl320-01.webp?v=1791027818",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-windforce-trans-master-edm360-01_0d99ff9c-0a76-4e5a-a3fc-9a829c9356e4.webp?v=1791027847",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-windforce-trans-master-esl220-01_8877486b-ad5e-484d-bd68-dbc8b234f2cd.webp?v=1791027846",
  "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-windforce-trans-master-gsr210-01.webp?v=1790923837",
  "https://neupar.com.py/wp-content/uploads/1000-16-f-2-neupar-.jpg",
  "https://neupar.com.py/wp-content/uploads/11l-16-f-3-neupar-.jpg",
  "https://neupar.com.py/wp-content/uploads/R4-ROADGUIDER.jpg",
  "https://neupar.com.py/wp-content/uploads/roadguider-I1-.jpg",
]);

const CONTINENTAL_LOCAL_MODEL_IMAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\beco\s*contact\s*6\b|\bec6\b/i, "/images/continental-ecocontact-6.webp"],
  [/\bsport\s*contact\s*7\b|\bsc7\b/i, "/images/continental-sportcontact-7.webp"],
  [/\bpremium\s*contact\s*7\b|\bpc7\b/i, "/images/continental-premiumcontact-7.webp"],
  [/\bvan\s*contact\s*ultra\b|\bvc\s*u\b/i, "/images/continental-vancontact-ultra.webp"],
  [/\ball\s*season\s*contact\s*2\b/i, "/images/continental-allseasoncontact-2.webp"],
  [/\bcross\s*contact\s*atr\b|\bccatr\b/i, "/images/continental-crosscontact-atr.webp"],
  [/\bcross\s*contact\s*rx\b/i, "/images/continental-crosscontact-rx.webp"],
  [/\bpower\s*contact\s*2\b/i, "/images/continental-powercontact-2.webp"],
];

export function isBrokenOrPlaceholderImageUrl(url?: string | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("data:") && trimmed.length > 350000) return true;
  const low = trimmed.toLowerCase();
  if (low.includes("no-img")) return true;
  // Dominios de proveedores caídos o que devuelven HTML en vez de imagen
  if (low.includes("gyscubiertas.com.py")) return true;
  if (low.includes("dac.com.py")) return true;
  if (BROKEN_EXTERNAL_IMAGE_URLS.has(trimmed)) return true;
  return false;
}

export function normalizeImageBrand(brand?: string | null): string {
  const b = String(brand || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!b) return "";
  if (b === "BRIDGSTONE" || b === "BRIDGESTONE") return "BRIDGESTONE";
  if (b === "GOOD WAY" || b === "GOODWAY") return "GOODWAY";
  if (b === "STT COOPER" || b === "COOPER") return "COOPER";
  if (b.includes("PIRELLI")) return "PIRELLI";
  return b;
}

export function normalizeImageCategory(p: ProductImageInput): string {
  const fixedCat = reclassifyMisclassifiedTruck(p);
  if (fixedCat) return fixedCat;
  const first =
    Array.isArray(p.categories) && p.categories.length > 0 ? p.categories[0] : p.category;
  const c = String(first || "").trim().toLowerCase();
  if (c === "auto" || c === "autos" || c === "pasajero") return "autos";
  if (c === "camioneta" || c === "camionetas" || c === "camioneta-comercial") return "camionetas";
  if (c === "suv") return "suv";
  if (c === "camion" || c === "camiones" || c === "pesados" || c === "transporte") return "camiones";
  if (c === "agricola" || c === "agricolas" || c === "agro") return "agricolas";
  if (c === "industrial" || c === "industriales" || c === "vial") return "industriales";
  if (c === "moto" || c === "motos") return "motos";
  return c || "autos";
}

function applyModelAliases(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/\bSCORPON\b/g, "SCORPION")
    .replace(/\bSCORP\b/g, "SCORPION")
    .replace(/\bCRONO\b/g, "CHRONO")
    .replace(/\bCINTURATO\s*P[\s-]*7\b/g, "CINTURATO P7")
    .replace(/\bCINTURATO\s*P[\s-]*1\b/g, "CINTURATO P1")
    .replace(/\bSC6\b/g, "SPORTCONTACT 6")
    .replace(/\bPCC\b/g, "PREMIUMCONTACT C")
    .replace(/\bPREMIUMCONTACT[\s-]*C\b/g, "PREMIUMCONTACT C")
    .replace(/\bMAX\s*0?60\+?\b/g, "SP SPORT MAXX 060")
    .replace(/\bMAX\s*0?50\+?\b/g, "SP SPORT MAXX 050")
    .replace(/\bN['’]?\s*BLUE\b/g, "NBLUE")
    .replace(/\b([A-Z]{2,3})\s*-\s*(\d{1,3})\b/g, "$1$2")
    .replace(/\b(PT|AT|HP|PS|TA|TM|PD|AG|ZE|HF|CP|SW)\s+(\d{1,3})\b/g, "$1$2");
}

export function normalizeImageModelKey(model?: string | null): string {
  return applyModelAliases(String(model || ""))
    .replace(/\b\d{2,3}(?:\.\d+)?[/-]\d{2,3}(?:\.\d+)?\s*Z?R?\s*\d{2}(?:\.\d+)?[A-Z]*\b/g, " ")
    .replace(/\b\d{2,3}(?:\/\d{2,3})?[A-Z]\b/g, " ")
    .replace(/\b\d{1,2}PR\b/g, " ")
    .replace(
      /\b(?:XL|LT|LTR|SUV|RF|ROF|SSR|MO|MO1|AO|N0|N1|ZPS|ZP|RUNFLAT|RUNFLT|RUN|FLAT|TL|TT|RWL|OWL|BSW|SW|FR|MFS|S-I|EV|EVC|VOL|AUDI|VOLVO|BMW|STAR|BRZ|MEX|C|E|B)\b/g,
      " ",
    )
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

const DISTINCTIVE_MODEL_FAMILIES: ReadonlySet<string> = new Set([
  "PT3",
  "PT5",
  "AT5",
  "AT25",
  "AT02",
  "PS71",
  "HP91",
  "TA21",
  "TM95",
  "PD22",
  "CHRONO",
  "POTENZA",
  "DUELER",
  "WRANGLER",
  "GRABBER",
  "EAGLE",
  "PRIMEMAX",
  "SCORPION",
  "CINTURATO",
  "NBLUE",
  "MTR",
  "ATR",
  "MAXX",
  "SPORTCONTACT",
  "PREMIUMCONTACT",
  "ECOCONTACT",
  "ULTRACONTACT",
  "PILOT",
  "PRIMACY",
  "KINERGY",
  "ECSTA",
  "SOLUS",
  "GRANDTREK",
  "DESTINATION",
]);

function extractModelCodes(modelKey: string): string[] {
  const toks = modelKey.split(" ").filter(Boolean);
  const codes: string[] = [];
  for (const t of toks) {
    if (DISTINCTIVE_MODEL_FAMILIES.has(t)) {
      codes.push(t);
    } else if (/^[A-Z]{2,4}\d{1,4}$/.test(t) && !/^\d/.test(t)) {
      codes.push(t);
    }
  }
  return codes;
}

function getTwoTokenPrefix(modelKey: string): string {
  const toks = modelKey.split(" ").filter((t) => t.length >= 2);
  return toks.length >= 2 ? `${toks[0]} ${toks[1]}` : "";
}

export function getCategoryFallbackImage(p: ProductImageInput): string {
  const modelLow = String(p.model || "").toLowerCase();
  const cat = normalizeImageCategory(p);

  if (modelLow.includes("cámara") || modelLow.includes("camara")) {
    return "/images/tire-agro.jpg";
  }
  if (cat === "motos" || modelLow.includes("tourance") || modelLow.includes("metzeler")) {
    return "/images/products/posadas-mt60-delantera-1-5c2876.webp";
  }
  if (
    cat === "agricolas" ||
    modelLow.includes("tractor") ||
    modelLow.includes("trator") ||
    modelLow.includes("implemento")
  ) {
    return "/images/tire-agro.jpg";
  }
  if (cat === "industriales" || modelLow.includes("otr") || modelLow.includes("industrial")) {
    return "/images/tire-truck.jpg";
  }
  if (cat === "camiones") {
    return "/images/tire-truck.jpg";
  }
  if (
    cat === "camionetas" ||
    cat === "suv" ||
    modelLow.includes("mud") ||
    modelLow.includes("m/t") ||
    modelLow.includes("a/t") ||
    modelLow.includes("stt")
  ) {
    return "/images/continental-crosscontact-atr.webp";
  }
  return "/images/continental-premiumcontact-7.webp";
}

export function resolveDirectProductImage(p: ProductImageInput): string | null {
  const raw = typeof p.image_url === "string" ? p.image_url.trim() : "";

  if (raw && /(xbri|sunset|brutus|fastway|xcurve|cargoplus)/i.test(raw)) {
    return null;
  }

  if (raw && POSADAS_LOCAL_IMAGE_MAP[raw]) {
    return POSADAS_LOCAL_IMAGE_MAP[raw];
  }

  if (raw && !isBrokenOrPlaceholderImageUrl(raw)) {
    // Avoid hotlink-blocked Posadas URLs if any new unmapped one appears
    if (!raw.startsWith("https://tiendaneumaticosposadas.com.ar/")) {
      return raw;
    }
  }

  const brand = normalizeImageBrand(p.brand);
  const model = String(p.model || "");
  if (brand === "CONTINENTAL") {
    for (const [pattern, localPath] of CONTINENTAL_LOCAL_MODEL_IMAGES) {
      if (pattern.test(model)) {
        return localPath;
      }
    }
  }
  if (brand === "PIRELLI") {
    if (/cinturato\s*p[\s-]*7/i.test(model)) return "/images/products/posadas-cinturato-p7-img-1-4e3aef.webp";
    if (/cinturato\s*p[\s-]*1/i.test(model)) return "/images/products/posadas-cinturato-p1-img-1-3c7c98.webp";
    if (/scorp[io]*n.*atr/i.test(model)) return "/images/products/posadas-scorpion-atr-img-1-869632.webp";
    if (/mtr|mud/i.test(model)) return "/images/products/posadas-scorpion-mtr-img-1-c3e7db.webp";
  }
  if (model.toLowerCase().includes("cámara") || model.toLowerCase().includes("camara")) {
    return "/images/tire-agro.jpg";
  }

  return null;
}

function pickPreferredImage(current: string | undefined, candidate: string): string {
  if (!current) return candidate;
  // Prefer local WebP assets over external CDN URLs, and avoid data: URIs when HTTP/local exists
  const score = (u: string) => (u.startsWith("/") ? 3 : u.startsWith("https://") ? 2 : 1);
  return score(candidate) > score(current) ? candidate : current;
}

const PASSENGER_LIGHT_CATS = new Set(["autos", "suv", "camionetas"]);
const HEAVY_COMMERCIAL_CATS = new Set(["camiones", "agricolas", "industriales"]);
const PASSENGER_ONLY_IMAGE_RE =
  /(?:potenza|turanza|pilot[-_\s]?sport|primacy|p[-_\s]?zero|pzero|cinturato|sport[-_\s]?contact|premium[-_\s]?contact|eco[-_\s]?contact|ultra[-_\s]?contact|allseason[-_\s]?contact|eagle[-_\s]?f1|proxes|ecsta|solus|kinergy|energy[-_\s]?saver|alenza|dueler|scorpion|wrangler|grabber|cross[-_\s]?contact|van[-_\s]?contact)/i;

function isPassengerImageIncompatibleWithCat(url: string, cat: string): boolean {
  return HEAVY_COMMERCIAL_CATS.has(cat) && PASSENGER_ONLY_IMAGE_RE.test(url);
}

export function buildSiblingImageLookup(products: ReadonlyArray<ProductImageInput>): SiblingImageLookup {
  const exact = new Map<string, string>();
  const prefix = new Map<string, string>();
  const code = new Map<string, string>();
  const brandCategory = new Map<string, string>();
  const brandAny = new Map<string, string>();

  for (const p of products) {
    const resolved = resolveDirectProductImage(p);
    if (!resolved) continue;
    const brand = normalizeImageBrand(p.brand);
    const modelKey = normalizeImageModelKey(p.model);
    const cat = normalizeImageCategory(p);
    if (!brand) continue;

    if (modelKey) {
      const exactKey = `${brand}::${modelKey}`;
      exact.set(exactKey, pickPreferredImage(exact.get(exactKey), resolved));

      const pref = getTwoTokenPrefix(modelKey);
      if (pref) {
        const prefKey = `${brand}::${pref}`;
        prefix.set(prefKey, pickPreferredImage(prefix.get(prefKey), resolved));
      }

      for (const c of extractModelCodes(modelKey)) {
        const codeKey = `${brand}::${c}`;
        code.set(codeKey, pickPreferredImage(code.get(codeKey), resolved));
      }
    }

    const isPassengerModelOrImg =
      PASSENGER_ONLY_IMAGE_RE.test(resolved) || PASSENGER_ONLY_IMAGE_RE.test(String(p.model || ""));
    if (!(HEAVY_COMMERCIAL_CATS.has(cat) && isPassengerModelOrImg)) {
      const bcKey = `${brand}::${cat}`;
      brandCategory.set(bcKey, pickPreferredImage(brandCategory.get(bcKey), resolved));
    }

    if (PASSENGER_LIGHT_CATS.has(cat)) {
      brandAny.set(brand, pickPreferredImage(brandAny.get(brand), resolved));
    }
  }

  return { exact, prefix, code, brandCategory, brandAny };
}

export function resolveProductImageWithLookup(
  p: ProductImageInput,
  lookup?: SiblingImageLookup | null,
): string {
  const direct = resolveDirectProductImage(p);
  if (direct) return direct;

  if (lookup) {
    const brand = normalizeImageBrand(p.brand);
    const modelKey = normalizeImageModelKey(p.model);
    const cat = normalizeImageCategory(p);

    if (brand && modelKey) {
      const exactHit = lookup.exact.get(`${brand}::${modelKey}`);
      if (exactHit && !isPassengerImageIncompatibleWithCat(exactHit, cat)) return exactHit;

      const pref = getTwoTokenPrefix(modelKey);
      if (pref) {
        const prefHit = lookup.prefix.get(`${brand}::${pref}`);
        if (prefHit && !isPassengerImageIncompatibleWithCat(prefHit, cat)) return prefHit;
      }

      for (const c of extractModelCodes(modelKey)) {
        const codeHit = lookup.code.get(`${brand}::${c}`);
        if (codeHit && !isPassengerImageIncompatibleWithCat(codeHit, cat)) return codeHit;
      }
    }

    if (brand) {
      const bcHit = lookup.brandCategory.get(`${brand}::${cat}`);
      if (bcHit && !isPassengerImageIncompatibleWithCat(bcHit, cat)) return bcHit;

      if (PASSENGER_LIGHT_CATS.has(cat)) {
        const anyHit = lookup.brandAny.get(brand);
        if (anyHit) return anyHit;
      }
    }
  }

  return getCategoryFallbackImage(p);
}

export function resolveProductListImages<T extends ProductImageInput>(products: T[]): {
  products: T[];
  lookup: SiblingImageLookup;
} {
  const lookup = buildSiblingImageLookup(products);
  const resolved = products.map((p) => {
    const imageUrl = resolveProductImageWithLookup(p, lookup);
    const vehicleUrl =
      p.vehicle_image_url && p.vehicle_image_url.startsWith("data:") && p.vehicle_image_url.length > 350000
        ? null
        : p.vehicle_image_url;
    return {
      ...p,
      image_url: imageUrl,
      vehicle_image_url: vehicleUrl,
    };
  });
  return { products: resolved, lookup };
}
