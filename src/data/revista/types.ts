export type BrandCategory =
  | "uhp"
  | "populares"
  | "pickups"
  | "electricos"
  | "emergentes";

export interface FitmentRow {
  /** Generación o submodelo (ej: "992.1 / 992.2", "Hilux 8va Gen") */
  generation: string;
  /** Rango de años (ej: "2019–2026") */
  years: string;
  /** Versiones / motorizaciones */
  versions: string;
  /** Rodado(s) (ej: '20" / 21"', '16"') */
  rim: string;
  /** Medida eje delantero (o única si es cuadrado) */
  front: string;
  /** Medida eje trasero (opcional: si se omite o coincide, se muestra igual en los 4 ejes) */
  rear?: string;
  /** Línea Michelin y homologación recomendada */
  recommended: string;
  /** Equipo Original Continental de fábrica (cuando aplica) */
  continentalOE?: string;
  /** Equipo Original Pirelli de fábrica (cuando aplica) */
  pirelliOE?: string;
}

export interface ModelSection {
  /** Nombre de la familia / modelo (ej: "Porsche 911 — Coupé, Cabriolet y Targa") */
  name: string;
  /** Bajada corta editorial del modelo */
  subtitle?: string;
  /** Filas de medidas por año/generación/rodado */
  rows: FitmentRow[];
}

export interface BrandGuide {
  /** Slug de URL en /revista/$marca (ej: "ferrari", "porsche", "alfa-romeo") */
  slug: string;
  /** Nombre oficial para mostrar */
  name: string;
  /** País de origen */
  origin: string;
  /** Categoría editorial en la revista */
  category: BrandCategory;
  /** Si aparece destacada en portada de la revista y en la Home */
  featured?: boolean;
  /** Foto de portada real del local o editorial (ruta relativa a /public) */
  coverImage?: string;
  /** Texto alternativo / pie de foto */
  coverCaption?: string;
  /** Paleta de acento sutil para el encabezado editorial */
  accentFrom: string;
  accentTo: string;
  /** Subtítulo / bajada de revista */
  tagline: string;
  /** Párrafo introductorio editorial */
  intro: string;
  /** Código de homologación OE si aplica (ej: "N / NA0–NF0", "K1 / K2", "MO", "AO", "*") */
  homologationCode?: string;
  /** Explicación breve de la homologación OE */
  homologationNote?: string;
  /** Secciones por familia de modelo */
  models: ModelSection[];
}

export const REVISTA_CATEGORY_LABELS: Record<BrandCategory | "todas", string> = {
  todas: "Todas las marcas",
  uhp: "Superdeportivos & Alta Gama",
  populares: "Autos & SUVs",
  pickups: "Pickups & Utilitarios",
  electricos: "Eléctricos & Híbridos",
  emergentes: "Nuevas & Clásicas",
};

/**
 * Extrae una medida limpia para filtrar directo en el buscador de leradial.com.ar.
 * Ej: "245/35ZR20 (95Y) XL" -> "245/35R20"
 * Ej: "265/65R17" -> "265/65R17"
 * Ej: "185/65R15 o 195/55R16" -> toma la primera medida para el link primario.
 */
export function extractPrimaryMeasure(raw: string): string | null {
  if (!raw) return null;
  const metric = raw.match(/(\d{3})\s*\/\s*(\d{2}(?:\.\d+)?)\s*(?:Z?R)\s*(\d{2}(?:\.\d)?)/i);
  if (metric) {
    return `${metric[1]}/${metric[2]}R${metric[3]}`;
  }
  const commercial = raw.match(/(\d{3})\s*(?:R)\s*(\d{2}(?:\.\d)?)/i);
  if (commercial) {
    return `${commercial[1]}R${commercial[2]}`;
  }
  const imperial = raw.match(/(\d{2})\s*[xX]\s*(\d{1,2}\.\d{1,2})\s*R\s*(\d{2})/i);
  if (imperial) {
    return `${imperial[1]}x${imperial[2]}R${imperial[3]}`;
  }
  return null;
}

/**
 * Extrae TODAS las medidas presentes en una celda (por ejemplo cuando hay 2 opciones
 * en la misma línea: "205/50ZR17 · 225/40ZR18") para que cada una sea clickeable.
 */
export function extractAllMeasures(raw: string): Array<{ label: string; query: string }> {
  if (!raw) return [];
  const results: Array<{ label: string; query: string }> = [];
  const seen = new Set<string>();
  const regex = /(\d{3}\/\d{2}(?:\.\d+)?\s*Z?R\d{2}(?:\.\d)?(?:\s*C)?(?:\s*\(\d{2,3}[A-Z]\)|\s*\d{2,3}[A-Z])?)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const label = match[1].trim();
    const query = extractPrimaryMeasure(label);
    if (query && !seen.has(label)) {
      seen.add(label);
      results.push({ label, query });
    }
  }
  return results;
}
