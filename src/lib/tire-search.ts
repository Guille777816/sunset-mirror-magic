import { cleanTireSize } from "@/lib/utils";
import {
  getProductIdentifiers,
  isLikelyProductCodeQuery,
  normalizeCodeCompact,
  type CategoryImagesMeta,
} from "@/lib/product-sku";

export interface SearchableTireProduct {
  id: string;
  slug: string;
  sku?: string | null;
  gtin?: string | null;
  mpn?: string | null;
  brand?: string | null;
  model?: string | null;
  size?: string | null;
  category?: string | null;
  categories?: string[] | null;
  price_ars?: number | null;
  stock?: number | null;
  image_url?: string | null;
  is_featured?: boolean | null;
  free_shipping?: boolean | null;
}

export interface ParsedTireMeasure {
  width: string;
  aspect?: string;
  rim?: string;
  matchedText: string;
  remainder: string;
}

export interface BrandSearchMatch {
  brand: string;
  count: number;
  isExact: boolean;
}

export interface ProductSearchMatch<T extends SearchableTireProduct = SearchableTireProduct> {
  product: T;
  score: number;
  strict: boolean;
  sizeMatched: boolean;
  matchedTokens: number;
  totalTokens: number;
}

export interface SmartSearchIndex<T extends SearchableTireProduct = SearchableTireProduct> {
  items: Array<{
    product: T;
    sku: string;
    skuCompact: string;
    autoSkuCompact: string;
    idSuffix: string;
    gtinCompact: string;
    mpnCompact: string;
    brandDisplay: string;
    brandNorm: string;
    brandCompact: string;
    modelNorm: string;
    modelCompact: string;
    sizeClean: string;
    sizeNorm: string;
    sizeCompact: string;
    sizeParts: { w?: string; h?: string; r?: string };
    hayNorm: string;
    hayCompact: string;
  }>;
  brands: Array<{
    brand: string;
    norm: string;
    compact: string;
    count: number;
  }>;
}

export interface SmartSearchResolution<T extends SearchableTireProduct = SearchableTireProduct> {
  rawQuery: string;
  measure: ParsedTireMeasure | null;
  textTokens: string[];
  brandMatches: BrandSearchMatch[];
  exactBrand: BrandSearchMatch | null;
  strictMatches: ProductSearchMatch<T>[];
  suggestions: ProductSearchMatch<T>[];
  directProduct: T | null;
  intent: "direct_product" | "brand" | "measure" | "text";
}

const STOP_WORDS = new Set([
  "cubierta",
  "cubiertas",
  "neumatico",
  "neumaticos",
  "goma",
  "gomas",
  "rueda",
  "ruedas",
  "llanta",
  "llantas",
  "marca",
  "modelo",
  "medida",
  "aro",
  "rodado",
  "de",
  "del",
  "para",
  "en",
  "el",
  "la",
  "los",
  "las",
  "un",
  "una",
  "con",
  "por",
  "x",
  "r",
]);

export function normalizeSearchText(raw: string | null | undefined): string {
  if (!raw) return "";
  return String(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(\d+),(\d+)/g, "$1.$2")
    .replace(/[/_(),;:|+]+/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeCompact(raw: string | null | undefined): string {
  if (!raw) return "";
  return String(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(\d+),(\d+)/g, "$1.$2")
    .replace(/[^a-z0-9.]/g, "");
}

function stripLeadingZeros(val?: string): string {
  if (!val) return "";
  return val.replace(/^0+(?=\d)/, "").toUpperCase();
}

/**
 * Reconstruye la medida completa cuando un importador partió la medida entre `size` y `model`
 * (ej: size="320/85R" + model="36 AGRIMAX..." -> "320/85R36",
 *      size="80-24" + model="15.5/ R1 12PR" -> "15.5/80-24",
 *      size="ESTÁNDAR" + model="16.9.24 TRATOR TM-95" -> "16.9-24").
 */
export function getEffectiveSizeText(product: { size?: string | null; model?: string | null }): string {
  const rawSize = cleanTireSize(product?.size);
  const rawModel = String(product?.model || "").trim();

  // Caso 1: size termina en "R" sin número de aro (ej: "320/85R") y model empieza con el aro ("36 AGRIMAX..." o "28TL ...")
  if (/^\d{2,4}\/\d{2,3}R$/i.test(rawSize)) {
    const mRim = rawModel.match(/^(\d{2}(?:\.\d)?)(?:TL|TT|\b)/i);
    if (mRim) {
      return `${rawSize}${mRim[1]}`;
    }
  }

  // Caso 2: size es "80-24" / "70-20" / "55-17" y model tiene el ancho con "/" (ej: "15.5/ R1..." o "para Implementos 10.5/ MAW...")
  if (/^\d{2}-\d{2}(?:\.\d)?$/.test(rawSize)) {
    const mW = rawModel.match(/(?:^|\s)(\d{1,3}(?:\.\d+)?)\s*\//);
    if (mW) {
      return `${mW[1]}/${rawSize}`;
    }
  }

  // Caso 3: size es "ESTÁNDAR" o vacío y la medida está en model (ej: "16.9.24 TRATOR", "23.1.26 TRATOR")
  if (!rawSize || /^est[aá]ndar$/i.test(rawSize)) {
    const mDot = rawModel.match(/\b(\d{1,2}\.\d)\.(\d{2})\b/);
    if (mDot) {
      return `${mDot[1]}-${mDot[2]}`;
    }
    const mInModel = rawModel.match(/\b((?:IF|VF|LT|P)?\d{2,4}\/\d{2}(?:\.\d)?Z?R\d{2}(?:\.\d)?|\d{1,2}(?:\.\d)?L?[-]\d{2}(?:\.\d)?)\b/i);
    if (mInModel) {
      return mInModel[1];
    }
  }

  return rawSize;
}

const AGRO_MODEL_KEYWORDS = [
  "agrimax",
  "trator",
  "tractor",
  "agricol",
  "agrícol",
  "farm service",
  "alta flotacion",
  "alta flotación",
  "flotation",
  "rat deep tread",
  "deep tread cfo",
  "implemento",
  "cosechadora",
  "pulverizadora",
  "r-1w",
  "r1w",
  "pd22",
  "tm95",
  "tm-95",
  "tr 135",
  "tr135",
  "tr 144",
  "tr144",
  "gd-800",
  "th402",
  "rad 9000",
];

const INDUSTRIAL_OVERRIDE_KEYWORDS = [
  "autoelevador",
  "maciza",
  "bobcat",
  "sks-1",
  "sks-8",
  "manipulador",
  "telescopico",
  "telescópico",
  "grader",
  "vial",
  "cargadora",
  "motoniveladora",
];

/**
 * Detecta cubiertas inequívocamente agrícolas para concentrarlas siempre en "agricolas"
 * y evitar que aparezcan mezcladas en autos, camionetas, SUV o camiones.
 */
export function isAgroItem(p: { brand?: string | null; model?: string | null; size?: string | null; category?: string | null; categories?: string[] | null }): boolean {
  const model = String(p?.model || "").toLowerCase();
  const sizeText = getEffectiveSizeText(p).toUpperCase();
  const combined = `${model} ${sizeText.toLowerCase()}`;

  // Respetar explícitamente equipos industriales/viales (bobcat, autoelevadores, motoniveladoras)
  if (INDUSTRIAL_OVERRIDE_KEYWORDS.some((kw) => model.includes(kw))) {
    return false;
  }

  // Prefijos agrícolas radiales IF / VF (ej: IF1050/50R32, VF710/70R42)
  if (/\b(?:IF|VF)\s*\d{3,4}\//i.test(sizeText) || /\b(?:IF|VF)\s*\d{3,4}\//i.test(model)) {
    return true;
  }

  // Ancho métrico agrícola >= 420 mm (ej: 480/70R34, 600/70R30, 710/70R42, 800/70R38, 1050/50R32)
  const mMetricW = sizeText.match(/(?:^|[\s\-])(?:IF|VF)?(\d{3,4})\//i);
  if (mMetricW && parseInt(mMetricW[1], 10) >= 420) {
    return true;
  }

  // Aros agrícolas >= 26 (excepto neumáticos SUV/deportivos de perfil bajo como 295/30R26 o 305/30R26)
  const isPassengerLowProfileBigRim = /^\s*(?:P)?\d{3}\/(?:25|30|35|40|45)\s*Z?R\s*(?:26|28)\b/i.test(sizeText);
  if (!isPassengerLowProfileBigRim) {
    const parts = parseSizeParts(sizeText);
    if (parts.r) {
      const rNum = parseFloat(parts.r);
      if (!Number.isNaN(rNum) && rNum >= 26) {
        return true;
      }
    }
    const mBigRim = sizeText.match(/(?:R|-)\s*(26|28|30|32|34|36|38|40|42|44|46|48|50|52|54)\b/i);
    if (mBigRim) {
      return true;
    }
  }

  // Medidas agrícolas clásicas con L o tractoras en aro 14-24 (11L-15, 12.5L-16, 16.9-24, 14.9-24, 13.6-24, 12.4-24, 19.5L-24)
  if (/\b(?:9\.5L|11L|12\.5L|14L|16\.5L|19\.5L|21L)\b/i.test(sizeText)) {
    return true;
  }
  if (/\b(?:8\.3|9\.5|11\.2|12\.4|13\.6|14\.9|16\.9|18\.4|20\.8|23\.1|24\.5)[-\/.](?:20|24|26|28|30|32|34|36|38)\b/i.test(sizeText)) {
    return true;
  }
  if (/\b136\.12-38\b/i.test(sizeText)) {
    return true;
  }

  // Keywords claramente agrícolas en el modelo
  if (AGRO_MODEL_KEYWORDS.some((kw) => combined.includes(kw))) {
    return true;
  }

  return false;
}

const REAL_TRUCK_MODEL_RE =
  /\b(1[468]pr|2[02]pr|direccional|tracci[oó]n|liso|robusto|ecomix|ecocity|cami[oó]n|acoplado|regional|steers?|drive|v-?steel|mpt81)\b/i;
const VAN_CARGO_OVERRIDE_RE =
  /\b(van\b|vancontact|vancofourseason|cargo\s*4|super\s*2000|super\s*5000|transporter|agilis|chrono|duravis|vantra|portran)\b/i;
const PICKUP_OVERRIDE_RE =
  /\b(a\/t|at\b|m\/t|mt\b|all[\s-]*terrain|mud|wrangler|destination|open\s*country|travia|rebok|versant\s*at|grabber|ko2|ko3)\b/i;
const SUV_OVERRIDE_RE =
  /\b(suv|h\/t|ht\b|scorpion|crugen|crosscontact|dueler|alenza|verde|st3|stx)\b/i;
const TRUCK_AGRO_OVERRIDE_RE =
  /\b(agr[ií]cola|trator|tractor|implemento|reypro|tm95|f-?2\b|f-?3\b|r-?1w?\b)\b/i;
const TRUCK_INDUSTRIAL_OVERRIDE_RE =
  /\b(otr|empilhadeira|carretillas|macizo|autoelevador|cl619|r-?4\b|g-?2\/l-?2|mr48|s501)\b/i;

/**
 * Corrige reclasificaciones evidentes de categoría en el catálogo:
 * - Autos / SUV / camionetas 4x4 / utilitarios / agrícolas / viales que quedaron en "camiones"
 * - Cubiertas de camión real (R17.5 / R19.5 / R22.5 / R24.5) que quedaron en "camionetas"
 * - Cubiertas chicas de auto (R12–R16) que quedaron por error en "agricolas" o "suv"
 * Devuelve la categoría correcta o null si corresponde mantenerla.
 */
export function reclassifyMisclassifiedTruck(p?: {
  brand?: string | null;
  model?: string | null;
  size?: string | null;
  slug?: string | null;
  category?: string | null;
  categories?: string[] | null;
} | null): "autos" | "suv" | "camionetas" | "camiones" | "agricolas" | "industriales" | null {
  if (!p) return null;
  const catLow = String(p.category || "").toLowerCase().trim();
  const catsLow = Array.isArray(p.categories) ? p.categories.map((c) => String(c || "").toLowerCase().trim()) : [];
  const sizeClean = cleanTireSize(p.size).toUpperCase().trim();
  const sizeCompact = sizeClean.replace(/\s+/g, "");
  const model = String(p.model || "");
  const slug = String(p.slug || "");
  const combined = `${model} ${sizeClean} ${slug}`;

  const markedAsTruck =
    catLow === "camiones" || catLow === "camion" || catsLow.includes("camiones") || catsLow.includes("camion");

  if (markedAsTruck) {
    // 1. Agrícolas atrapadas en camiones (ej: Agrícola F2, 11.L.16, 12.4.24 R1, 24.5-32 TM95)
    if (
      TRUCK_AGRO_OVERRIDE_RE.test(model) ||
      /(?:11\.?L\.?16|12\.4\.24|210\.00-16|211\.00-16|24\.5-32)/i.test(combined)
    ) {
      return "agricolas";
    }

    // 2. Industriales / autoelevadores / OTR atrapados en camiones (7.50-15 macizo, 700X12, 19.5L-24 R-4, 1300X24 OTR)
    if (
      TRUCK_INDUSTRIAL_OVERRIDE_RE.test(combined) ||
      /^(?:19\.5L-24|700X12|7\.00-12|7\.50-15|750R15)$/i.test(sizeCompact)
    ) {
      return "industriales";
    }

    // 3. Camionetas 4x4 M/T con medida rota (ej: Travia M/T / Open Country M/T / Rebok M/T con size "250R20"/"550R20")
    if (PICKUP_OVERRIDE_RE.test(model) && !/R(?:17\.5|19\.5|22\.5|24\.5)/i.test(sizeCompact)) {
      return "camionetas";
    }

    // 4. Utilitarios / furgones comerciales (VanContact, VancoFourSeason, Super 2000/5000, Cargo 4 en R15/R16/R17)
    if (
      VAN_CARGO_OVERRIDE_RE.test(model) &&
      !/R(?:17\.5|19\.5|22\.5|24\.5)/i.test(sizeCompact)
    ) {
      return "camionetas";
    }

    if (REAL_TRUCK_MODEL_RE.test(model)) return null;

    // 5. Medida métrica de pasajero/SUV/deportivo en aro entero 12..26 (nunca .5 como R17.5/R19.5/R22.5)
    const mMetric = sizeCompact.match(/^(?:P)?(\d{3})\/(\d{2})Z?R(\d{2})(?:C|XL)?$/);
    if (!mMetric) return null;

    const w = parseInt(mMetric[1], 10);
    const h = parseInt(mMetric[2], 10);
    const rim = parseInt(mMetric[3], 10);
    // Excluir 365/80R20 de camión/militar
    if (w >= 355 && h >= 75 && rim === 20) return null;
    if (rim < 12 || rim > 26 || w > 345) return null;

    if (sizeCompact.endsWith("C")) return "camionetas";
    if (PICKUP_OVERRIDE_RE.test(model) || (h >= 70 && rim >= 16 && w >= 225)) return "camionetas";
    if (SUV_OVERRIDE_RE.test(model) || (rim >= 19 && h >= 45 && w >= 235) || (rim >= 21 && h >= 30)) {
      return "suv";
    }
    return "autos";
  }

  // 6. Cubiertas de camión real (R17.5 / R19.5 / R22.5 / R24.5) mal puestas en camionetas/suv/autos
  if (
    (catLow === "camionetas" || catLow === "suv" || catLow === "autos") &&
    /R(?:17\.5|19\.5|22\.5|24\.5)\b/i.test(sizeCompact) &&
    !/^(?:600|500|550|400)\//i.test(sizeCompact)
  ) {
    return "camiones";
  }

  // 7. Cubiertas chicas de auto mal puestas en agrícolas (ej: 185/55R15, 195/55R16)
  if (
    catLow === "agricolas" &&
    /^(?:135|145|155|165|175|185|195|205|215|225)\/(?:35|40|45|50|55|60|65|70|75|80)R(?:12|13|14|15|16|17|18)$/i.test(sizeCompact)
  ) {
    return "autos";
  }

  // 8. Cubiertas chicas de auto urbano (ancho <= 195, aro 12-15) mal puestas en SUV
  if (
    catLow === "suv" &&
    /^(?:135|145|155|165|175|185|195)\/(?:45|50|55|60|65|70)R(?:12|13|14|15)$/i.test(sizeCompact) &&
    !PICKUP_OVERRIDE_RE.test(model) &&
    !SUV_OVERRIDE_RE.test(model)
  ) {
    return "autos";
  }

  return null;
}

export function matchesNumericBoundary(haystack: string, token: string): boolean {
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Para tokens puramente numéricos (o decimales como 10.5), exigir límites numéricos para que "1050" no matchee adentro de "11050744"
  if (/^\d+(?:\.\d+)?$/.test(token)) {
    return new RegExp(`(?:^|[^\\d.])${esc}(?:$|[^\\d.])`, "i").test(haystack);
  }
  return haystack.includes(token);
}

export function parseSizeParts(raw?: string | null): { w?: string; h?: string; r?: string } {
  if (!raw) return {};
  const s = cleanTireSize(raw)
    .replace(/(\d+),(\d+)/g, "$1.$2")
    .trim();

  // 3-part metric/decimal/imperial/agro (incluye anchos de 4 dígitos y prefijos IF/VF):
  // 225/75R16, LT225/75R16, 31x10.50R15, 10.5/65-16, 1050/50R32, IF1050/50R32, VF710/70R42
  const m3 = s.match(
    /(?:^|[\s\-])(?:IF|VF|LT|P)?(\d{1,4}(?:\.\d+)?)\s*(?:[\/\-xX\s]+)\s*(\d{1,2}(?:\.\d+)?)\s*(?:Z?R\s*|[\/\-xX\s]+)\s*(\d{1,2}(?:\.\d+)?)(?:C|LT|SL|XL|RF|TL|TT)?(?=$|[\s\-/A-Za-z])/i
  );
  if (m3) {
    return {
      w: stripLeadingZeros(m3[1]),
      h: stripLeadingZeros(m3[2]),
      r: stripLeadingZeros(m3[3]),
    };
  }

  // Compact 7-digit metric without slash: 22575R16, 20555R16, 22575r16c
  const mCompact = s.match(/(?:^|\s)(?:IF|VF|LT|P)?(\d{3,4})(\d{2})\s*Z?R\s*(\d{2}(?:\.\d)?)(?:C|LT)?(?=$|[\s\-/A-Za-z])/i);
  if (mCompact) {
    return {
      w: stripLeadingZeros(mCompact[1]),
      h: stripLeadingZeros(mCompact[2]),
      r: stripLeadingZeros(mCompact[3]),
    };
  }

  // Agro implement with L: 11L-15, 11L 15, 11L15, 12.5L-15SL, 19.5L-24
  const mAgroL = s.match(/(?:^|\s)(\d{1,2}(?:\.\d+)?L)\s*(?:[\/\-\sx]*)\s*(\d{1,2}(?:\.\d+)?)(?:SL|TL|TT|L)?(?=$|[\s\-/A-Za-z])/i);
  if (mAgroL) {
    return {
      w: mAgroL[1].toUpperCase(),
      h: "STD",
      r: stripLeadingZeros(mAgroL[2]),
    };
  }

  // Commercial / Truck / Agro 2-part with R: 11R22.5, 12.00R20, 7.50R16, 185R14C, 23.5R25
  const mCommR = s.match(/(?:^|\s)(?:LT)?(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)(?:C|LT|TL|TT)?(?=$|[\s\-/A-Za-z])/i);
  if (mCommR) {
    return {
      w: stripLeadingZeros(mCommR[1]),
      h: "STD",
      r: stripLeadingZeros(mCommR[2]),
    };
  }

  // 2-part agro/industrial: 10.5x16, 10.5-16, 14.9-28, 18.4-34, 7.50-16, 24.5-32
  const m2 = s.match(/(?:^|\s)(\d{1,2}(?:\.\d+)?)\s*(?:[\/\-xX\s]+)\s*(\d{2}(?:\.\d)?)(?:SL|TL|TT|L|C)?(?=$|[\s\-/A-Za-z])/i);
  if (m2 && parseFloat(m2[2]) >= 10) {
    return {
      w: stripLeadingZeros(m2[1]),
      h: "STD",
      r: stripLeadingZeros(m2[2]),
    };
  }

  return {};
}

/**
 * Extrae una medida de neumático desde cualquier parte de la consulta
 * (ej: "225/75R16 Ecocontact Premium", "1050/50R32", "1050/50", "Continental 215/60 R17")
 * y devuelve la medida parseada junto con el texto restante.
 */
export function extractMeasureFromQuery(rawQuery: string): ParsedTireMeasure | null {
  const q = String(rawQuery ?? "").trim().replace(/(\d+),(\d+)/g, "$1.$2");
  if (!q) return null;

  const patterns: Array<{
    re: RegExp;
    build: (m: RegExpMatchArray) => { width: string; aspect?: string; rim?: string };
  }> = [
    // 3-part (incluye 4 dígitos y prefijos IF/VF): 225/75R16, 1050/50R32, IF1050/50R32, 31x10.50R15, 10.5/65-16
    {
      re: /(?:^|\s)((?:IF|VF|LT|P)?(\d{1,4}(?:\.\d+)?)\s*(?:[\/\-xX\s]+)\s*(\d{1,2}(?:\.\d+)?)\s*(?:Z?R\s*|[\/\-xX\s]+)\s*(\d{1,2}(?:\.\d+)?)(?:C|LT|SL|XL|RF|TL|TT)?)(?=$|\s|,|;)/i,
      build: (m) => ({
        width: stripLeadingZeros(m[2]),
        aspect: stripLeadingZeros(m[3]),
        rim: stripLeadingZeros(m[4]),
      }),
    },
    // Compact without slash: 22575R16, 20555r16c, 105050R32
    {
      re: /(?:^|\s)((?:IF|VF|LT|P)?(\d{3,4})(\d{2})\s*Z?R\s*(\d{2}(?:\.\d)?)(?:C|LT)?)(?=$|\s|,|;)/i,
      build: (m) => ({
        width: stripLeadingZeros(m[2]),
        aspect: stripLeadingZeros(m[3]),
        rim: stripLeadingZeros(m[4]),
      }),
    },
    // Agro L: 11L-15, 11L 15, 12.5L-15SL, 19.5L-24
    {
      re: /(?:^|\s)((\d{1,2}(?:\.\d+)?L)\s*(?:[\/\-\sx]*)\s*(\d{1,2}(?:\.\d+)?)(?:SL|TL|TT|L)?)(?=$|\s|,|;)/i,
      build: (m) => ({
        width: m[2].toUpperCase(),
        aspect: "STD",
        rim: stripLeadingZeros(m[3]),
      }),
    },
    // Commercial / Truck R: 11R22.5, 12.00R20, 185R14C
    {
      re: /(?:^|\s)((?:LT)?(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)(?:C|LT)?)(?=$|\s|,|;)/i,
      build: (m) => ({
        width: stripLeadingZeros(m[2]),
        aspect: "STD",
        rim: stripLeadingZeros(m[3]),
      }),
    },
    // 2-part metric/agro WIDTH/ASPECT sin aro: 1050/50, 710/70, 650/65, 205/55, 225/65
    {
      re: /(?:^|\s)((?:IF|VF|LT|P)?(\d{3,4})\s*\/\s*(\d{2}))(?=$|\s|,|;)/i,
      build: (m) => ({
        width: stripLeadingZeros(m[2]),
        aspect: stripLeadingZeros(m[3]),
      }),
    },
    // 2-part agro/industrial: 10.5x16, 10.5-16, 14.9-28, 7.50-16, 24.5-32
    {
      re: /(?:^|\s)((\d{1,2}(?:\.\d+)?)\s*(?:[\/\-xX]+)\s*(\d{2}(?:\.\d)?)(?:SL|TL|TT|L|C)?)(?=$|\s|,|;)/i,
      build: (m) => ({
        width: stripLeadingZeros(m[2]),
        aspect: "STD",
        rim: stripLeadingZeros(m[3]),
      }),
    },
  ];

  for (const { re, build } of patterns) {
    const m = q.match(re);
    if (m) {
      const built = build(m);
      // Avoid false positive on random small numbers (e.g. "6 12") unless rim >= 8
      if (built.rim && parseFloat(built.rim) < 8) continue;
      // Avoid false positive on 2-part WIDTH/ASPECT if aspect is not realistic (20..95)
      if (!built.rim && built.aspect && built.aspect !== "STD") {
        const aNum = parseFloat(built.aspect);
        if (Number.isNaN(aNum) || aNum < 20 || aNum > 95) continue;
      }
      // Allow up to 1500mm wide agricultural flotation tires (e.g., 1050/50R32, 1250/50R32)
      const wNum = parseFloat(built.width);
      if (!Number.isNaN(wNum) && (wNum < 4 || wNum > 1500)) continue;

      const matchedText = m[1].trim();
      const idx = m.index ?? 0;
      const before = q.slice(0, idx);
      const after = q.slice(idx + m[0].length);
      const remainder = `${before} ${after}`.replace(/\s+/g, " ").trim();
      return {
        ...built,
        matchedText,
        remainder,
      };
    }
  }

  return null;
}

export function buildSmartSearchIndex<T extends SearchableTireProduct>(
  products: T[],
  categoryImages?: CategoryImagesMeta,
): SmartSearchIndex<T> {
  const brandMap = new Map<string, { brand: string; norm: string; compact: string; count: number }>();

  const items = products.map((product) => {
    const ids = getProductIdentifiers(product, categoryImages);
    const skuCompact = normalizeCodeCompact(ids.sku);
    const autoSkuCompact = normalizeCodeCompact(ids.autoSku);
    const idSuffix = ids.autoSku.split("-").pop() || "";
    const gtinCompact = normalizeCodeCompact(ids.gtin);
    const mpnCompact = normalizeCodeCompact(ids.mpn);
    const brandDisplay = String(product.brand || "").trim();
    const brandNorm = normalizeSearchText(brandDisplay);
    const brandCompact = normalizeCompact(brandDisplay);
    const modelNorm = normalizeSearchText(product.model);
    const modelCompact = normalizeCompact(product.model);
    const sizeClean = getEffectiveSizeText(product);
    const sizeNorm = normalizeSearchText(sizeClean);
    const sizeCompact = normalizeCompact(sizeClean);
    const sizeParts = parseSizeParts(sizeClean);
    // No incluir product.slug en hayNorm porque los slugs traen IDs numéricos de proveedor (ej: "11050744")
    // que ensucian búsquedas de medidas como "1050" o "1050/50".
    const hayNorm = `${brandNorm} ${modelNorm} ${sizeNorm}`.trim();
    const hayCompact = `${brandCompact}${modelCompact}${sizeCompact}`;

    if (brandDisplay && brandCompact) {
      const existing = brandMap.get(brandCompact);
      if (existing) {
        existing.count += 1;
      } else {
        brandMap.set(brandCompact, {
          brand: brandDisplay,
          norm: brandNorm,
          compact: brandCompact,
          count: 1,
        });
      }
    }

    return {
      product,
      sku: ids.sku,
      skuCompact,
      autoSkuCompact,
      idSuffix,
      gtinCompact,
      mpnCompact,
      brandDisplay,
      brandNorm,
      brandCompact,
      modelNorm,
      modelCompact,
      sizeClean,
      sizeNorm,
      sizeCompact,
      sizeParts,
      hayNorm,
      hayCompact,
    };
  });

  const brands = Array.from(brandMap.values()).sort((a, b) => b.count - a.count || a.brand.localeCompare(b.brand));

  return { items, brands };
}

function matchesParsedMeasure(
  item: SmartSearchIndex["items"][number],
  measure: ParsedTireMeasure
): boolean {
  const targetW = stripLeadingZeros(measure.width);
  const targetH = measure.aspect && measure.aspect !== "STD" ? stripLeadingZeros(measure.aspect) : null;
  const targetR = measure.rim ? stripLeadingZeros(measure.rim) : null;

  // Fast structured comparison first
  if (item.sizeParts.w) {
    const wOk = item.sizeParts.w === targetW || parseFloat(item.sizeParts.w) === parseFloat(targetW);
    const hOk =
      !targetH ||
      item.sizeParts.h === targetH ||
      (item.sizeParts.h && parseFloat(item.sizeParts.h) === parseFloat(targetH));
    const rOk =
      !targetR ||
      item.sizeParts.r === targetR ||
      (item.sizeParts.r && parseFloat(item.sizeParts.r) === parseFloat(targetR));
    if (wOk && hOk && rOk) return true;
  }

  // Fallback regex check on cleaned size string
  const sizeStr = item.sizeClean.toUpperCase();
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wRe = new RegExp(`(^|[\\s/\\-x]|IF|VF|LT|P)${esc(targetW)}(?=[\\s/\\-xR]|$)`, "i");
  if (!wRe.test(sizeStr)) return false;

  if (targetH) {
    const hRe = new RegExp(`(?:/|x|\\-|\\s)${esc(targetH)}(?=[\\sR\\-x/]|$)`, "i");
    if (!hRe.test(sizeStr)) return false;
  }

  if (targetR) {
    const rRe = new RegExp(`(?:R|\\-|\\s|x)${esc(targetR)}(?![0-9.])`, "i");
    if (!rRe.test(sizeStr)) return false;
  }

  return true;
}

function tokenizeText(raw: string): string[] {
  return normalizeSearchText(raw)
    .split(/\s+/)
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

export function resolveSmartSearch<T extends SearchableTireProduct>(
  index: SmartSearchIndex<T>,
  rawQuery: string,
  maxSuggestions = 8
): SmartSearchResolution<T> {
  const trimmed = String(rawQuery ?? "").trim();
  if (!trimmed) {
    return {
      rawQuery: "",
      measure: null,
      textTokens: [],
      brandMatches: [],
      exactBrand: null,
      strictMatches: [],
      suggestions: [],
      directProduct: null,
      intent: "text",
    };
  }

  // 0. Coincidencia directa por código SKU (LR-...), código de barras EAN/GTIN o MPN
  const qCode = normalizeCodeCompact(trimmed);
  if (qCode.length >= 4) {
    const exactCodeMatches: ProductSearchMatch<T>[] = [];
    const partialCodeMatches: ProductSearchMatch<T>[] = [];
    const codeLike = isLikelyProductCodeQuery(trimmed);

    for (const item of index.items) {
      const isExactCode =
        qCode === item.skuCompact ||
        qCode === item.autoSkuCompact ||
        (item.gtinCompact && qCode === item.gtinCompact) ||
        (item.mpnCompact && qCode === item.mpnCompact) ||
        (qCode.length >= 5 && item.idSuffix && qCode === item.idSuffix);

      if (isExactCode) {
        exactCodeMatches.push({
          product: item.product,
          score: 1000,
          strict: true,
          sizeMatched: false,
          matchedTokens: 1,
          totalTokens: 1,
        });
        continue;
      }

      if (
        codeLike &&
        (item.skuCompact.includes(qCode) ||
          item.autoSkuCompact.includes(qCode) ||
          (item.gtinCompact && item.gtinCompact.includes(qCode)) ||
          (item.mpnCompact && item.mpnCompact.includes(qCode)))
      ) {
        partialCodeMatches.push({
          product: item.product,
          score: 500,
          strict: true,
          sizeMatched: false,
          matchedTokens: 1,
          totalTokens: 1,
        });
      }
    }

    if (exactCodeMatches.length > 0) {
      return {
        rawQuery: trimmed,
        measure: null,
        textTokens: [trimmed],
        brandMatches: [],
        exactBrand: null,
        strictMatches: exactCodeMatches,
        suggestions: exactCodeMatches.slice(0, maxSuggestions),
        directProduct: exactCodeMatches.length === 1 ? exactCodeMatches[0].product : null,
        intent: exactCodeMatches.length === 1 ? "direct_product" : "text",
      };
    }

    if (codeLike && partialCodeMatches.length > 0) {
      return {
        rawQuery: trimmed,
        measure: null,
        textTokens: [trimmed],
        brandMatches: [],
        exactBrand: null,
        strictMatches: partialCodeMatches,
        suggestions: partialCodeMatches.slice(0, maxSuggestions),
        directProduct: partialCodeMatches.length === 1 ? partialCodeMatches[0].product : null,
        intent: partialCodeMatches.length === 1 ? "direct_product" : "text",
      };
    }
  }

  const measure = extractMeasureFromQuery(trimmed);
  const textPart = measure ? measure.remainder : trimmed;
  const textTokens = tokenizeText(textPart);
  const fullTextNorm = textTokens.join(" ");
  const fullTextCompact = normalizeCompact(fullTextNorm);

  // 1. Match brands
  const brandMatches: BrandSearchMatch[] = [];
  if (!measure && fullTextCompact.length >= 2) {
    for (const b of index.brands) {
      const isExact = b.compact === fullTextCompact || b.norm === fullTextNorm;
      const isPrefix = b.compact.startsWith(fullTextCompact) || b.norm.startsWith(fullTextNorm);
      const isIncluded = fullTextCompact.length >= 3 && b.compact.includes(fullTextCompact);
      if (isExact || isPrefix || isIncluded) {
        brandMatches.push({
          brand: b.brand,
          count: b.count,
          isExact,
        });
      }
    }
    brandMatches.sort((a, b) => {
      if (a.isExact !== b.isExact) return a.isExact ? -1 : 1;
      const aStarts = normalizeCompact(a.brand).startsWith(fullTextCompact);
      const bStarts = normalizeCompact(b.brand).startsWith(fullTextCompact);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return b.count - a.count;
    });
  } else if (textTokens.length > 0) {
    // Also detect brand mention inside a multi-token query for hints
    for (const b of index.brands) {
      if (textTokens.some((t) => t.length >= 3 && (b.compact === t || b.norm === t))) {
        brandMatches.push({ brand: b.brand, count: b.count, isExact: true });
      }
    }
  }

  const exactBrand =
    !measure && brandMatches.length > 0
      ? brandMatches.find((b) => b.isExact) ||
        (brandMatches.length === 1 && normalizeCompact(brandMatches[0].brand).startsWith(fullTextCompact)
          ? brandMatches[0]
          : null)
      : null;

  // 2. Score products
  const strictMatches: ProductSearchMatch<T>[] = [];
  const partialMatches: ProductSearchMatch<T>[] = [];

  const knownBrandCompacts = new Set(index.brands.map((b) => b.compact));
  const nonBrandTokens = textTokens.filter((t) => !knownBrandCompacts.has(normalizeCompact(t)));

  for (const item of index.items) {
    const sizeMatched = measure ? matchesParsedMeasure(item, measure) : false;

    let matchedTokens = 0;
    let tokenScore = 0;

    if (textTokens.length > 0) {
      const hayWords = item.hayNorm.split(" ");
      for (const token of textTokens) {
        const tokenCompact = normalizeCompact(token);
        if (!tokenCompact) continue;

        const isPureNumeric = /^\d+(?:\.\d+)?$/.test(token);
        if (hayWords.includes(token)) {
          matchedTokens += 1;
          tokenScore += 35;
        } else if (isPureNumeric) {
          if (matchesNumericBoundary(item.hayNorm, token)) {
            matchedTokens += 1;
            tokenScore += 28;
          }
        } else if (hayWords.some((w) => w.startsWith(token))) {
          matchedTokens += 1;
          tokenScore += 28;
        } else if (item.hayNorm.includes(token) || item.hayCompact.includes(tokenCompact)) {
          matchedTokens += 1;
          tokenScore += 22;
        }
      }

      // Bonus if consecutive tokens match compactly (e.g. "eco contact" -> "ecocontact")
      if (fullTextCompact.length >= 4 && item.modelCompact.includes(fullTextCompact)) {
        tokenScore += 75;
      }
      if (fullTextCompact.length >= 4 && item.modelCompact === fullTextCompact) {
        tokenScore += 90;
      }
    }

    const allTokensMatched = textTokens.length === 0 || matchedTokens === textTokens.length;
    const isStrict = (measure ? sizeMatched : true) && allTokensMatched;

    if (!isStrict) {
      // Collect useful partial matches for fallback suggestions
      if (measure && sizeMatched && (textTokens.length === 0 || matchedTokens > 0)) {
        partialMatches.push({
          product: item.product,
          score: 110 + tokenScore,
          strict: false,
          sizeMatched: true,
          matchedTokens,
          totalTokens: textTokens.length,
        });
      } else if (measure && sizeMatched && textTokens.length > 0) {
        partialMatches.push({
          product: item.product,
          score: 70,
          strict: false,
          sizeMatched: true,
          matchedTokens: 0,
          totalTokens: textTokens.length,
        });
      } else if (!measure && matchedTokens > 0 && matchedTokens >= Math.ceil(textTokens.length * 0.6)) {
        partialMatches.push({
          product: item.product,
          score: tokenScore,
          strict: false,
          sizeMatched: false,
          matchedTokens,
          totalTokens: textTokens.length,
        });
      } else if (measure && !sizeMatched && textTokens.length > 0 && matchedTokens === textTokens.length) {
        partialMatches.push({
          product: item.product,
          score: 60 + tokenScore,
          strict: false,
          sizeMatched: false,
          matchedTokens,
          totalTokens: textTokens.length,
        });
      }
      continue;
    }

    let score = tokenScore + (sizeMatched ? 140 : 0);
    if (item.product.price_ars && Number(item.product.price_ars) > 0) {
      score += 5;
    }
    if (item.product.is_featured) {
      score += 3;
    }

    strictMatches.push({
      product: item.product,
      score,
      strict: true,
      sizeMatched,
      matchedTokens,
      totalTokens: textTokens.length,
    });
  }

  const sortMatches = (a: ProductSearchMatch<T>, b: ProductSearchMatch<T>) => {
    if (b.score !== a.score) return b.score - a.score;
    const pA = Number(a.product.price_ars) > 0 ? Number(a.product.price_ars) : Infinity;
    const pB = Number(b.product.price_ars) > 0 ? Number(b.product.price_ars) : Infinity;
    return pA - pB;
  };

  strictMatches.sort(sortMatches);
  partialMatches.sort(sortMatches);

  // 3. Determine intent & direct product navigation
  let intent: SmartSearchResolution<T>["intent"] = "text";
  let directProduct: T | null = null;

  if (exactBrand) {
    intent = "brand";
  } else if (measure && textTokens.length === 0) {
    intent = "measure";
  } else if (strictMatches.length === 1) {
    // Única coincidencia exacta (marca+modelo, medida+modelo, o modelo único) -> ir directo
    intent = "direct_product";
    directProduct = strictMatches[0].product;
  } else if (measure && nonBrandTokens.length > 0 && strictMatches.length > 1) {
    // El usuario buscó medida + modelo específico (ej: "225/75R16 Ecocontact Premium" o "245/45R19 PremiumContact 7"):
    // ir directo al mejor resultado exacto
    intent = "direct_product";
    directProduct = strictMatches[0].product;
  } else if (strictMatches.length === 0 && measure && nonBrandTokens.length > 0) {
    // Si escribió medida + modelo pero no existe exactamente la combinación, ver si hay un match muy claro de misma medida + al menos 1 palabra clave del modelo
    const sameSizeWithKeyword = partialMatches.filter((m) => m.sizeMatched && m.matchedTokens > 0);
    if (sameSizeWithKeyword.length === 1) {
      intent = "direct_product";
      directProduct = sameSizeWithKeyword[0].product;
    } else {
      intent = "text";
    }
  } else {
    intent = "text";
  }

  const suggestions =
    strictMatches.length > 0
      ? strictMatches.slice(0, maxSuggestions)
      : partialMatches.slice(0, maxSuggestions);

  return {
    rawQuery: trimmed,
    measure,
    textTokens,
    brandMatches: brandMatches.slice(0, 5),
    exactBrand,
    strictMatches,
    suggestions,
    directProduct,
    intent,
  };
}
