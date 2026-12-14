import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";
import {
  buildArcaQrUrl,
  cleanDocDigits,
  isValidCuit,
  type ArcaInvoiceData,
  type InvoiceType,
  type IvaCondition,
} from "@/lib/invoicing";

// ── Constructor PKCS#7 / CMS SignedData nativo con node:crypto (0 dependencias externas, ~5ms) ──
function derLen(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}
function derTag(tag: number, content: Buffer | Buffer[]): Buffer {
  const buf = Buffer.isBuffer(content) ? content : Buffer.concat(content);
  return Buffer.concat([Buffer.from([tag]), derLen(buf.length), buf]);
}
const derSeq = (items: Buffer[]) => derTag(0x30, items);
const derSet = (items: Buffer[]) => derTag(0x31, items);
function derInt(n: number): Buffer {
  if (n === 0) return Buffer.from([0x02, 0x01, 0x00]);
  const bytes: number[] = [];
  let v = n;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  if (bytes[0] & 0x80) bytes.unshift(0x00);
  return derTag(0x02, Buffer.from(bytes));
}
const derOctet = (buf: Buffer) => derTag(0x04, buf);
const derNull = () => Buffer.from([0x05, 0x00]);
function derOid(oid: string): Buffer {
  const parts = oid.split(".").map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    const enc = [v & 0x7f];
    v >>= 7;
    while (v > 0) {
      enc.unshift((v & 0x7f) | 0x80);
      v >>= 7;
    }
    out.push(...enc);
  }
  return derTag(0x06, Buffer.from(out));
}
function readTlv(buf: Buffer, offset: number) {
  const tag = buf[offset];
  const lenByte = buf[offset + 1];
  let len = 0;
  let headerLen = 2;
  if ((lenByte & 0x80) === 0) {
    len = lenByte;
  } else {
    const numBytes = lenByte & 0x7f;
    for (let i = 0; i < numBytes; i++) len = (len << 8) | buf[offset + 2 + i];
    headerLen = 2 + numBytes;
  }
  return {
    tag,
    valueStart: offset + headerLen,
    end: offset + headerLen + len,
    raw: buf.subarray(offset, offset + headerLen + len),
  };
}
function extractCertIssuerAndSerial(certDer: Buffer): { issuerRaw: Buffer; serialRaw: Buffer } {
  const outer = readTlv(certDer, 0);
  const tbs = readTlv(certDer, outer.valueStart);
  let pos = tbs.valueStart;
  let el = readTlv(certDer, pos);
  if (el.tag === 0xa0) {
    pos = el.end;
    el = readTlv(certDer, pos);
  }
  const serialRaw = el.raw;
  pos = el.end;
  const sigAlg = readTlv(certDer, pos);
  pos = sigAlg.end;
  const issuerRaw = readTlv(certDer, pos).raw;
  return { issuerRaw, serialRaw };
}
function pemToDer(pem: string): Buffer {
  const b64 = pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  return Buffer.from(b64, "base64");
}
function signCmsPkcs7Base64(contentUtf8: string, certPem: string, keyPem: string): string {
  const data = Buffer.from(contentUtf8, "utf8");
  const certDer = pemToDer(certPem);
  const { issuerRaw, serialRaw } = extractCertIssuerAndSerial(certDer);

  const sha256Oid = derOid("2.16.840.1.101.3.4.2.1");
  const rsaEncOid = derOid("1.2.840.113549.1.1.1");
  const dataOid = derOid("1.2.840.113549.1.7.1");
  const signedDataOid = derOid("1.2.840.113549.1.7.2");

  const digestAlgId = derSeq([sha256Oid, derNull()]);
  const contentInfo = derSeq([dataOid, derTag(0xa0, derOctet(data))]);
  const signature = crypto.createSign("RSA-SHA256").update(data).sign(keyPem);

  const signerInfo = derSeq([
    derInt(1),
    derSeq([issuerRaw, serialRaw]),
    digestAlgId,
    derSeq([rsaEncOid, derNull()]),
    derOctet(signature),
  ]);

  const signedData = derSeq([
    derInt(1),
    derSet([digestAlgId]),
    contentInfo,
    derTag(0xa0, certDer),
    derSet([signerInfo]),
  ]);

  return derSeq([signedDataOid, derTag(0xa0, signedData)]).toString("base64");
}

const WSAA_URLS = {
  homologation: "https://wsaahomo.afip.gov.ar/ws/services/LoginCms",
  production: "https://wsaa.afip.gov.ar/ws/services/LoginCms",
} as const;

const WSFE_URLS = {
  homologation: "https://wswhomo.afip.gov.ar/wsfev1/service.asmx",
  production: "https://servicios1.afip.gov.ar/wsfev1/service.asmx",
} as const;

export interface ArcaConfig {
  configured: boolean;
  env: "production" | "homologation";
  cuit: string;
  ptoVta: number;
  allowTypeA: boolean;
  certPem: string;
  keyPem: string;
}

function decodeMaybeBase64Pem(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.includes("-----BEGIN ")) {
    return s.replace(/\\n/g, "\n");
  }
  try {
    const decoded =
      typeof Buffer !== "undefined"
        ? Buffer.from(s, "base64").toString("utf8")
        : atob(s);
    if (decoded.includes("-----BEGIN ")) return decoded;
  } catch {
    // ignore
  }
  return s;
}

export function getArcaConfig(): ArcaConfig {
  const envRaw = String(process.env.ARCA_ENV || "homologation").toLowerCase();
  const env = envRaw === "production" || envRaw === "prod" ? "production" : "homologation";
  const cuit = cleanDocDigits(process.env.ARCA_CUIT || "20321033122");
  const ptoVta = Math.max(1, Number(process.env.ARCA_PTO_VTA || "1") || 1);
  // Mientras tramita los títulos / Factura A en ARCA, por defecto emite Factura B.
  const allowTypeA = String(process.env.ARCA_ALLOW_TYPE_A || "false").toLowerCase() === "true";
  const certPem = decodeMaybeBase64Pem(process.env.ARCA_CERT_PEM);
  const keyPem = decodeMaybeBase64Pem(process.env.ARCA_KEY_PEM);

  return {
    configured: Boolean(cuit.length === 11 && ptoVta > 0 && certPem && keyPem),
    env,
    cuit,
    ptoVta,
    allowTypeA,
    certPem,
    keyPem,
  };
}

function formatArtIso(date: Date): string {
  // Argentina UTC-03:00 sin horario de verano
  const art = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${art.getUTCFullYear()}-${pad(art.getUTCMonth() + 1)}-${pad(art.getUTCDate())}` +
    `T${pad(art.getUTCHours())}:${pad(art.getUTCMinutes())}:${pad(art.getUTCSeconds())}-03:00`
  );
}

function todayArtYyyymmdd(): { yyyymmdd: string; isoDate: string } {
  const art = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = art.getUTCFullYear();
  const m = pad(art.getUTCMonth() + 1);
  const d = pad(art.getUTCDate());
  return { yyyymmdd: `${y}${m}${d}`, isoDate: `${y}-${m}-${d}` };
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function extractTag(xml: string, tag: string): string | null {
  const re = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[a-zA-Z0-9_]+:)?${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}

// Caché en memoria del Ticket de Acceso WSAA (dura ~12 horas en ARCA)
let cachedTa: { key: string; token: string; sign: string; expiresAt: number } | null = null;

async function getWsaaTicket(cfg: ArcaConfig): Promise<{ token: string; sign: string }> {
  const cacheKey = `${cfg.env}:${cfg.cuit}`;
  if (cachedTa && cachedTa.key === cacheKey && Date.now() < cachedTa.expiresAt - 5 * 60 * 1000) {
    return { token: cachedTa.token, sign: cachedTa.sign };
  }

  const now = new Date();
  const genTime = formatArtIso(new Date(now.getTime() - 10 * 60 * 1000));
  const expTime = formatArtIso(new Date(now.getTime() + 12 * 60 * 60 * 1000));
  const uniqueId = Math.floor(now.getTime() / 1000);

  const traXml = `<?xml version="1.0" encoding="UTF-8"?>
<loginTicketRequest version="1.0">
  <header>
    <uniqueId>${uniqueId}</uniqueId>
    <generationTime>${genTime}</generationTime>
    <expirationTime>${expTime}</expirationTime>
  </header>
  <service>wsfe</service>
</loginTicketRequest>`;

  const cmsBase64 = signCmsPkcs7Base64(traXml, cfg.certPem, cfg.keyPem);

  const soap = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov">
  <soapenv:Header/>
  <soapenv:Body>
    <wsaa:loginCms>
      <wsaa:in0>${cmsBase64}</wsaa:in0>
    </wsaa:loginCms>
  </soapenv:Body>
</soapenv:Envelope>`;

  const res = await fetch(WSAA_URLS[cfg.env], {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: '""',
    },
    body: soap,
  });

  const text = await res.text();
  if (!res.ok) {
    const fault = extractTag(text, "faultstring") || text.slice(0, 300);
    throw new Error(`ARCA WSAA error (${res.status}): ${fault}`);
  }

  const encodedReturn = extractTag(text, "loginCmsReturn");
  if (!encodedReturn) {
    throw new Error("ARCA WSAA no devolvió loginCmsReturn");
  }
  const decoded = unescapeXml(encodedReturn);
  const token = extractTag(decoded, "token");
  const sign = extractTag(decoded, "sign");
  const expirationRaw = extractTag(decoded, "expirationTime");

  if (!token || !sign) {
    throw new Error("No se pudo extraer token/sign del ticket WSAA de ARCA");
  }

  const expiresAt = expirationRaw ? Date.parse(expirationRaw) : Date.now() + 10 * 60 * 60 * 1000;
  cachedTa = { key: cacheKey, token, sign, expiresAt };
  return { token, sign };
}

async function wsfeCall(cfg: ArcaConfig, action: string, innerBody: string): Promise<string> {
  const soap = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/">
  <soapenv:Header/>
  <soapenv:Body>
    ${innerBody}
  </soapenv:Body>
</soapenv:Envelope>`;

  const res = await fetch(WSFE_URLS[cfg.env], {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: `"http://ar.gov.afip.dif.FEV1/${action}"`,
    },
    body: soap,
  });

  const text = await res.text();
  if (!res.ok) {
    const fault = extractTag(text, "faultstring") || text.slice(0, 300);
    throw new Error(`ARCA WSFEv1 ${action} error (${res.status}): ${fault}`);
  }
  return text;
}

function extractAllTags(xml: string, tag: string): string[] {
  const re = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[a-zA-Z0-9_]+:)?${tag}>`, "gi");
  const out: string[] = [];
  for (const m of xml.matchAll(re)) {
    const val = (m[1] || "").trim();
    if (val) out.push(val);
  }
  return out;
}

function resolveCondicionIvaId(letra: InvoiceType, cond?: IvaCondition): number {
  if (letra === "A") {
    return cond === "monotributo" ? 6 : 1; // 1 = IVA Responsable Inscripto, 6 = Monotributo
  }
  // En Factura B (CbteTipo 6), ARCA solo admite condiciones de clase B (4 = Exento, 5 = Consumidor Final, etc.).
  // Enviar 1 (RI) o 6 (Monotributo) en Factura B provoca rechazo directo de WSFEv1.
  if (cond === "exento") return 4;
  return 5; // Consumidor Final
}

export interface EmitArcaInvoiceInput {
  requestedLetter: InvoiceType;
  totalArs: number;
  docNumber?: string | null;
  ivaCondition?: IvaCondition;
  /** Permite forzar explícitamente Factura B o A desde el panel admin */
  forceLetter?: InvoiceType;
}

/**
 * Emite una Factura Electrónica real ante ARCA (WSFEv1) y devuelve CAE, N°, Vencimiento y QR oficial.
 */
export async function emitArcaInvoice(input: EmitArcaInvoiceInput): Promise<ArcaInvoiceData> {
  const cfg = getArcaConfig();
  if (!cfg.configured) {
    throw new Error(
      "ARCA no está configurado todavía. Cargá ARCA_CERT_PEM, ARCA_KEY_PEM y ARCA_PTO_VTA en las variables de Cloudflare.",
    );
  }

  // Por defecto mientras el contribuyente habilita Factura A en ARCA, se emite Factura B (CbteTipo 6).
  let effectiveLetter: InvoiceType = input.forceLetter || input.requestedLetter;
  if (effectiveLetter === "A" && !cfg.allowTypeA) {
    effectiveLetter = "B";
  }

  const cbteTipo = effectiveLetter === "A" ? 1 : 6;
  const digits = cleanDocDigits(input.docNumber);

  let docTipo = 99;
  let docNro = 0;
  if (effectiveLetter === "A") {
    if (!isValidCuit(digits)) {
      throw new Error("Para emitir Factura A en ARCA se requiere un CUIT válido de 11 dígitos.");
    }
    docTipo = 80;
    docNro = Number(digits);
  } else if (digits.length === 11 && isValidCuit(digits)) {
    docTipo = 80;
    docNro = Number(digits);
  } else if (digits.length >= 7 && digits.length <= 8) {
    docTipo = 96;
    docNro = Number(digits);
  }

  const impTotal = Number(Math.max(0.01, Number(input.totalArs) || 0).toFixed(2));
  const impNeto = Number((impTotal / 1.21).toFixed(2));
  const impIva = Number((impTotal - impNeto).toFixed(2));
  const condIvaId = resolveCondicionIvaId(effectiveLetter, input.ivaCondition);

  const { token, sign } = await getWsaaTicket(cfg);
  const authXml = `<ar:Auth><ar:Token>${token}</ar:Token><ar:Sign>${sign}</ar:Sign><ar:Cuit>${cfg.cuit}</ar:Cuit></ar:Auth>`;

  // 1. Obtener último número autorizado
  const lastXml = await wsfeCall(
    cfg,
    "FECompUltimoAutorizado",
    `<ar:FECompUltimoAutorizado>${authXml}<ar:PtoVta>${cfg.ptoVta}</ar:PtoVta><ar:CbteTipo>${cbteTipo}</ar:CbteTipo></ar:FECompUltimoAutorizado>`,
  );
  const lastNroRaw = extractTag(lastXml, "CbteNro");
  const lastNro = Number(lastNroRaw ?? "0");
  if (!Number.isFinite(lastNro)) {
    throw new Error(`ARCA devolvió último número inválido: ${lastNroRaw}`);
  }
  const nextCbteNro = lastNro + 1;
  const { yyyymmdd, isoDate } = todayArtYyyymmdd();

  // 2. Solicitar CAE
  const caeXml = await wsfeCall(
    cfg,
    "FECAESolicitar",
    `<ar:FECAESolicitar>
      ${authXml}
      <ar:FeCAEReq>
        <ar:FeCabReq>
          <ar:CantReg>1</ar:CantReg>
          <ar:PtoVta>${cfg.ptoVta}</ar:PtoVta>
          <ar:CbteTipo>${cbteTipo}</ar:CbteTipo>
        </ar:FeCabReq>
        <ar:FeDetReq>
          <ar:FECAEDetRequest>
            <ar:Concepto>1</ar:Concepto>
            <ar:DocTipo>${docTipo}</ar:DocTipo>
            <ar:DocNro>${docNro}</ar:DocNro>
            <ar:CbteDesde>${nextCbteNro}</ar:CbteDesde>
            <ar:CbteHasta>${nextCbteNro}</ar:CbteHasta>
            <ar:CbteFch>${yyyymmdd}</ar:CbteFch>
            <ar:ImpTotal>${impTotal.toFixed(2)}</ar:ImpTotal>
            <ar:ImpTotConc>0.00</ar:ImpTotConc>
            <ar:ImpNeto>${impNeto.toFixed(2)}</ar:ImpNeto>
            <ar:ImpOpEx>0.00</ar:ImpOpEx>
            <ar:ImpTrib>0.00</ar:ImpTrib>
            <ar:ImpIVA>${impIva.toFixed(2)}</ar:ImpIVA>
            <ar:MonId>PES</ar:MonId>
            <ar:MonCotiz>1</ar:MonCotiz>
            <ar:CondicionIVAReceptorId>${condIvaId}</ar:CondicionIVAReceptorId>
            <ar:Iva>
              <ar:AlicIva>
                <ar:Id>5</ar:Id>
                <ar:BaseImp>${impNeto.toFixed(2)}</ar:BaseImp>
                <ar:Importe>${impIva.toFixed(2)}</ar:Importe>
              </ar:AlicIva>
            </ar:Iva>
          </ar:FECAEDetRequest>
        </ar:FeDetReq>
      </ar:FeCAEReq>
    </ar:FECAESolicitar>`,
  );

  const resultado = extractTag(caeXml, "Resultado");
  const cae = extractTag(caeXml, "CAE");
  const caeVto = extractTag(caeXml, "CAEFchVto");

  if (resultado !== "A" || !cae) {
    const msgs = extractAllTags(caeXml, "Msg");
    const errMsg =
      msgs.join(" | ") ||
      extractTag(caeXml, "Obs") ||
      `ARCA rechazó el comprobante (Resultado: ${resultado ?? "?"})`;
    throw new Error(`ARCA rechazó la Factura ${effectiveLetter}: ${errMsg}`);
  }

  const qrUrl = buildArcaQrUrl({
    fecha: isoDate,
    cuit: cfg.cuit,
    ptoVta: cfg.ptoVta,
    tipoCmp: cbteTipo,
    nroCmp: nextCbteNro,
    importe: impTotal,
    tipoDocRec: docTipo,
    nroDocRec: docNro,
    codAut: cae,
  });

  return {
    cbte_tipo: cbteTipo,
    cbte_letra: effectiveLetter,
    pto_vta: cfg.ptoVta,
    cbte_nro: nextCbteNro,
    cae,
    cae_vto: caeVto || "",
    fecha_cbte: yyyymmdd,
    cuit_emisor: cfg.cuit,
    doc_tipo_receptor: docTipo,
    doc_nro_receptor: String(docNro),
    imp_neto: impNeto,
    imp_iva: impIva,
    imp_total: impTotal,
    qr_url: qrUrl,
    mode: cfg.env === "production" ? "arca_prod" : "arca_homo",
    emitted_at: new Date().toISOString(),
  };
}
