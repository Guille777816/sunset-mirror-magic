export interface WholesaleTier {
  id: string;
  minQty: number;
  maxQty: number | null;
  discountPct: number;
  label: string;
  shortLabel: string;
}

export interface WholesalePublicConfig {
  tiers: WholesaleTier[];
  note: string;
  whatsapp: string;
  updatedAt?: string;
}

export interface WholesaleStoredConfig {
  passwordHash: string;
  tiers: WholesaleTier[];
  note: string;
  updatedAt: string;
}

export const WHOLESALE_STORAGE_KEY = "wholesale_config";
export const DEFAULT_WHOLESALE_PASSWORD = "LERADIAL2026";
export const DEFAULT_WHOLESALE_NOTE =
  "Lista mayorista exclusiva para gomerías y revendedores verificados. Los descuentos se aplican automáticamente sobre el precio de lista según la cantidad total de neumáticos del pedido (combinando cualquier marca y medida).";

export const DEFAULT_WHOLESALE_TIERS: WholesaleTier[] = [
  {
    id: "tier-1",
    minQty: 1,
    maxQty: 49,
    discountPct: 15,
    label: "Reposición (1 a 49 u.)",
    shortLabel: "1–49 u.",
  },
  {
    id: "tier-50",
    minQty: 50,
    maxQty: 99,
    discountPct: 20,
    label: "Escala 50+ (50 a 99 u.)",
    shortLabel: "50–99 u.",
  },
  {
    id: "tier-100",
    minQty: 100,
    maxQty: 199,
    discountPct: 25,
    label: "Escala 100+ (100 a 199 u.)",
    shortLabel: "100–199 u.",
  },
  {
    id: "tier-200",
    minQty: 200,
    maxQty: null,
    discountPct: 30,
    label: "Volumen 200+ (200 o más u.)",
    shortLabel: "200+ u.",
  },
];

export function normalizeWholesaleTiers(raw?: Partial<WholesaleTier>[] | null): WholesaleTier[] {
  if (!Array.isArray(raw) || raw.length !== 4) {
    return DEFAULT_WHOLESALE_TIERS.map((t) => ({ ...t }));
  }
  return DEFAULT_WHOLESALE_TIERS.map((def, idx) => {
    const pct = Number(raw[idx]?.discountPct);
    const safePct = Number.isFinite(pct) ? Math.min(60, Math.max(0, Math.round(pct * 10) / 10)) : def.discountPct;
    return {
      ...def,
      discountPct: safePct,
    };
  });
}

export function getWholesaleTierForQty(totalQty: number, tiers: WholesaleTier[] = DEFAULT_WHOLESALE_TIERS): {
  active: WholesaleTier;
  next: WholesaleTier | null;
  missingForNext: number;
} {
  const safeTiers = tiers.length ? tiers : DEFAULT_WHOLESALE_TIERS;
  const qty = Math.max(0, Math.floor(totalQty));

  let activeIdx = 0;
  for (let i = 0; i < safeTiers.length; i++) {
    if (qty >= safeTiers[i].minQty) {
      activeIdx = i;
    }
  }
  const active = safeTiers[activeIdx] ?? safeTiers[0];
  const next = activeIdx + 1 < safeTiers.length ? safeTiers[activeIdx + 1] : null;
  const missingForNext = next ? Math.max(0, next.minQty - qty) : 0;

  return { active, next, missingForNext };
}

export function calcWholesalePrice(listPrice: number, discountPct: number): number {
  const base = Number(listPrice) || 0;
  if (base <= 0) return 0;
  return Math.round(base * (1 - discountPct / 100));
}

export function formatArs(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(Math.round(value || 0));
}

function csvEscape(val: unknown): string {
  const str = String(val ?? "").replace(/\r?\n/g, " ").trim();
  if (str.includes(";") || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface WholesaleProductRow {
  id: string;
  slug?: string;
  brand?: string | null;
  model?: string | null;
  size?: string | null;
  category?: string | null;
  price_ars?: number | null;
  stock?: number | null;
}

const CATEGORY_NAME_MAP: Record<string, string> = {
  autos: "Auto",
  camionetas: "Camioneta / Pickup",
  suv: "SUV",
  camiones: "Camión / Bus",
  motos: "Moto",
  agricolas: "Agrícola / OTR",
  viales: "Vial / Industrial",
  cuatriciclos: "Cuatriciclo / ATV",
  llantas: "Llanta",
};

export function formatCategoryLabel(cat?: string | null): string {
  if (!cat) return "General";
  const key = String(cat).toLowerCase().trim();
  return CATEGORY_NAME_MAP[key] || cat;
}

export function downloadWholesaleCatalogCsv(
  products: WholesaleProductRow[],
  tiers: WholesaleTier[] = DEFAULT_WHOLESALE_TIERS,
  filenamePrefix = "LeRadial-Lista-Mayorista"
) {
  const t = normalizeWholesaleTiers(tiers);
  const today = new Date().toISOString().slice(0, 10);
  const headers = [
    "Marca",
    "Medida",
    "Modelo",
    "Categoría",
    "Stock",
    "Precio Lista (ARS)",
    `Precio ${t[0].shortLabel} (-${t[0].discountPct}%)`,
    `Precio ${t[1].shortLabel} (-${t[1].discountPct}%)`,
    `Precio ${t[2].shortLabel} (-${t[2].discountPct}%)`,
    `Precio ${t[3].shortLabel} (-${t[3].discountPct}%)`,
  ];

  const lines: string[] = [headers.map(csvEscape).join(";")];
  for (const p of products) {
    const listPrice = Number(p.price_ars) || 0;
    if (listPrice <= 0) continue;
    lines.push(
      [
        p.brand || "",
        p.size || "",
        p.model || "",
        formatCategoryLabel(p.category),
        Number(p.stock) || 0,
        Math.round(listPrice),
        calcWholesalePrice(listPrice, t[0].discountPct),
        calcWholesalePrice(listPrice, t[1].discountPct),
        calcWholesalePrice(listPrice, t[2].discountPct),
        calcWholesalePrice(listPrice, t[3].discountPct),
      ]
        .map(csvEscape)
        .join(";")
    );
  }

  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenamePrefix}-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface WholesaleOrderLine {
  product: WholesaleProductRow;
  qty: number;
}

export function downloadWholesaleOrderCsv(
  lines: WholesaleOrderLine[],
  activeTier: WholesaleTier,
  meta?: { shopName?: string; cuit?: string; city?: string }
) {
  const today = new Date().toISOString().slice(0, 10);
  const rows: string[] = [];
  rows.push(["LE RADIAL SRL - PEDIDO MAYORISTA", today].map(csvEscape).join(";"));
  if (meta?.shopName) rows.push(["Gomería / Razón Social", meta.shopName].map(csvEscape).join(";"));
  if (meta?.cuit) rows.push(["CUIT", meta.cuit].map(csvEscape).join(";"));
  if (meta?.city) rows.push(["Localidad / Transporte", meta.city].map(csvEscape).join(";"));
  rows.push(["Escala aplicada", `${activeTier.label} (-${activeTier.discountPct}%)`].map(csvEscape).join(";"));
  rows.push("");
  rows.push(
    ["Marca", "Medida", "Modelo", "Cantidad", "Precio Lista Unit.", `Precio Mayorista (-${activeTier.discountPct}%)`, "Subtotal Mayorista"]
      .map(csvEscape)
      .join(";")
  );

  let totalUnits = 0;
  let totalNet = 0;
  for (const { product, qty } of lines) {
    const listPrice = Number(product.price_ars) || 0;
    const unitNet = calcWholesalePrice(listPrice, activeTier.discountPct);
    const sub = unitNet * qty;
    totalUnits += qty;
    totalNet += sub;
    rows.push(
      [
        product.brand || "",
        product.size || "",
        product.model || "",
        qty,
        Math.round(listPrice),
        unitNet,
        sub,
      ]
        .map(csvEscape)
        .join(";")
    );
  }
  rows.push("");
  rows.push(["TOTAL", "", "", totalUnits, "", "", totalNet].map(csvEscape).join(";"));

  const blob = new Blob(["\uFEFF" + rows.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Pedido-Mayorista-LeRadial-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
