/**
 * Lógica fiscal, cálculo de Factura A (+21% IVA) / Factura B y serialización
 * compatible con la tabla `orders` + integración ARCA (ex AFIP).
 */

export type InvoiceType = "B" | "A";
export type PaymentMethod = "transfer" | "card";
export type IvaCondition =
  | "consumidor_final"
  | "responsable_inscripto"
  | "monotributo"
  | "exento";

export interface OrderPricingBreakdown {
  baseTotal: number;
  discountAmount: number;
  subtotalAfterDiscount: number;
  ivaAmount: number;
  finalTotal: number;
  // Importes normalizados para ARCA (WSFEv1)
  arcaNetAmount: number;
  arcaIvaAmount: number;
  arcaTotalAmount: number;
}

export interface OrderFiscalMeta {
  invoice_type: InvoiceType;
  payment_method: PaymentMethod;
  doc_type: "DNI" | "CUIT";
  doc_number: string;
  business_name?: string;
  iva_condition: IvaCondition;
  base_total: number;
  discount_ars: number;
  subtotal_ars: number;
  iva_ars: number;
  final_total_ars: number;
}

export interface ArcaInvoiceData {
  cbte_tipo: number; // 1 = Factura A, 6 = Factura B
  cbte_letra: "A" | "B";
  pto_vta: number;
  cbte_nro: number;
  cae: string;
  cae_vto: string; // YYYYMMDD
  fecha_cbte: string; // YYYYMMDD
  cuit_emisor: string;
  doc_tipo_receptor: number; // 80 = CUIT, 96 = DNI, 99 = Sin identificar
  doc_nro_receptor: string;
  imp_neto: number;
  imp_iva: number;
  imp_total: number;
  qr_url: string;
  mode: "arca_prod" | "arca_homo";
  emitted_at: string;
}

export function cleanDocDigits(raw?: string | null): string {
  return String(raw || "").replace(/\D/g, "");
}

/**
 * Valida un CUIT/CUIL argentino (11 dígitos + dígito verificador módulo 11).
 */
export function isValidCuit(raw?: string | null): boolean {
  const digits = cleanDocDigits(raw);
  if (digits.length !== 11) return false;
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * weights[i];
  }
  const mod = 11 - (sum % 11);
  const expected = mod === 11 ? 0 : mod === 10 ? 9 : mod;
  return expected === Number(digits[10]);
}

export function formatCuit(raw?: string | null): string {
  const d = cleanDocDigits(raw);
  if (d.length !== 11) return String(raw || "").trim();
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}

/**
 * Calcula totales exactos para checkout, Mercado Pago, transferencia y ARCA:
 * - Transferencia: aplica 15% OFF sobre precio de lista.
 * - Factura B (Consumidor Final): precio final con IVA 21% incluido.
 * - Factura A (Resp. Inscripto): agrega +21% de IVA sobre el importe neto (después del descuento si es transferencia).
 */
export function calculateOrderTotals(
  baseTotal: number,
  paymentMethod: PaymentMethod,
  invoiceType: InvoiceType,
): OrderPricingBreakdown {
  const safeBase = Math.max(0, Math.round(Number(baseTotal) || 0));
  const discountAmount = paymentMethod === "transfer" ? Math.round(safeBase * 0.15) : 0;
  const subtotalAfterDiscount = Math.max(0, safeBase - discountAmount);
  const ivaAmount = invoiceType === "A" ? Math.round(subtotalAfterDiscount * 0.21) : 0;
  const finalTotal = subtotalAfterDiscount + ivaAmount;

  let arcaNetAmount: number;
  let arcaIvaAmount: number;
  if (invoiceType === "A") {
    arcaNetAmount = Number(subtotalAfterDiscount.toFixed(2));
    arcaIvaAmount = Number((finalTotal - arcaNetAmount).toFixed(2));
  } else {
    // Factura B: precio final con IVA 21% incluido
    arcaNetAmount = Number((finalTotal / 1.21).toFixed(2));
    arcaIvaAmount = Number((finalTotal - arcaNetAmount).toFixed(2));
  }

  return {
    baseTotal: safeBase,
    discountAmount,
    subtotalAfterDiscount,
    ivaAmount,
    finalTotal,
    arcaNetAmount,
    arcaIvaAmount,
    arcaTotalAmount: Number(finalTotal.toFixed(2)),
  };
}

/**
 * URL oficial de Código QR de ARCA (RG 4892/2020).
 */
export function buildArcaQrUrl(params: {
  fecha: string; // YYYY-MM-DD
  cuit: string;
  ptoVta: number;
  tipoCmp: number;
  nroCmp: number;
  importe: number;
  tipoDocRec: number;
  nroDocRec: number;
  codAut: string;
}): string {
  const payload = {
    ver: 1,
    fecha: params.fecha,
    cuit: Number(cleanDocDigits(params.cuit)),
    ptoVta: params.ptoVta,
    tipoCmp: params.tipoCmp,
    nroCmp: params.nroCmp,
    importe: Number(params.importe.toFixed(2)),
    moneda: "PES",
    ctz: 1,
    tipoDocRec: params.tipoDocRec,
    nroDocRec: params.nroDocRec,
    tipoCodAut: "E",
    codAut: Number(params.codAut),
  };
  const json = JSON.stringify(payload);
  let b64 = "";
  if (typeof btoa === "function") {
    b64 = btoa(unescape(encodeURIComponent(json)));
  } else if (typeof Buffer !== "undefined") {
    b64 = Buffer.from(json, "utf8").toString("base64");
  }
  return `https://www.afip.gob.ar/fe/qr/?p=${encodeURIComponent(b64)}`;
}

const FISCAL_TAG_RE = /\[FISCAL:(\{[^\]]*\})\]/;
const ARCA_TAG_RE = /\[ARCA:(\{[^\]]*\})\]/;

export function buildOrderNotesWithFiscal(
  userNotes: string | null | undefined,
  fiscal: OrderFiscalMeta,
  arca?: ArcaInvoiceData | null,
): string {
  const humanParts: string[] = [];
  humanParts.push(`${fiscal.doc_type}: ${fiscal.doc_number}`);
  if (fiscal.invoice_type === "A") {
    humanParts.push(
      `Factura A (+21% IVA: $${fiscal.iva_ars.toLocaleString("es-AR")})${
        fiscal.business_name ? ` — ${fiscal.business_name}` : ""
      }`,
    );
  } else {
    humanParts.push("Factura B (Consumidor Final)");
  }
  humanParts.push(
    fiscal.payment_method === "transfer"
      ? "Forma de pago: Transferencia Bancaria (15% OFF aplicado)"
      : "Forma de pago: Tarjeta de Crédito / Mercado Pago (6 cuotas sin interés)",
  );
  if (userNotes && userNotes.trim()) {
    humanParts.push(userNotes.trim());
  }

  let out = `${humanParts.join(" | ")} [FISCAL:${JSON.stringify(fiscal)}]`;
  if (arca) {
    out += ` [ARCA:${JSON.stringify(arca)}]`;
  }
  return out;
}

export function attachArcaToNotes(existingNotes: string | null | undefined, arca: ArcaInvoiceData): string {
  const base = String(existingNotes || "")
    .replace(ARCA_TAG_RE, "")
    .trim();
  return `${base}${base ? " " : ""}[ARCA:${JSON.stringify(arca)}]`;
}

export function parseOrderMetadata(notes?: string | null): {
  dni: string | null;
  cleanNotes: string;
  fiscal: OrderFiscalMeta | null;
  arca: ArcaInvoiceData | null;
} {
  const raw = String(notes || "");
  let fiscal: OrderFiscalMeta | null = null;
  let arca: ArcaInvoiceData | null = null;

  const fMatch = raw.match(FISCAL_TAG_RE);
  if (fMatch) {
    try {
      fiscal = JSON.parse(fMatch[1]);
    } catch {
      // ignore malformed tag
    }
  }

  const aMatch = raw.match(ARCA_TAG_RE);
  if (aMatch) {
    try {
      arca = JSON.parse(aMatch[1]);
    } catch {
      // ignore malformed tag
    }
  }

  const stripped = raw
    .replace(FISCAL_TAG_RE, "")
    .replace(ARCA_TAG_RE, "")
    .trim();

  let dni: string | null = fiscal?.doc_number || null;
  if (!dni) {
    const m = stripped.match(/(?:DNI\/CUIT|CUIT|DNI)\s*:\s*([0-9.\-]+)/i);
    if (m) dni = m[1].trim();
  }

  const cleanNotes = stripped
    .replace(/(?:DNI\/CUIT|CUIT|DNI)\s*:\s*[0-9.\-]+\s*(?:\|\s*)?/i, "")
    .trim();

  return { dni, cleanNotes, fiscal, arca };
}

export function formatCbteNumber(ptoVta: number, cbteNro: number): string {
  return `${String(ptoVta).padStart(4, "0")}-${String(cbteNro).padStart(8, "0")}`;
}

export function formatArcaDate(yyyymmdd?: string | null): string {
  const s = String(yyyymmdd || "").replace(/\D/g, "");
  if (s.length !== 8) return String(yyyymmdd || "");
  return `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`;
}
