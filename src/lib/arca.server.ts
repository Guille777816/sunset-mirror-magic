import forge from "node-forge";
import {
  buildArcaQrUrl,
  cleanDocDigits,
  isValidCuit,
  type ArcaInvoiceData,
  type InvoiceType,
  type IvaCondition,
} from "@/lib/invoicing";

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

  const cert = forge.pki.certificateFromPem(cfg.certPem);
  const privateKey = forge.pki.privateKeyFromPem(cfg.keyPem);

  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(traXml, "utf8");
  p7.addCertificate(cert);
  p7.addSigner({
    key: privateKey as any,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: now as any },
    ],
  });
  p7.sign();

  const derBytes = forge.asn1.toDer(p7.toAsn1()).getBytes();
  const cmsBase64 = forge.util.encode64(derBytes);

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

function resolveCondicionIvaId(letra: InvoiceType, cond?: IvaCondition): number {
  if (letra === "A") return 1; // IVA Responsable Inscripto
  if (cond === "monotributo") return 6;
  if (cond === "exento") return 4;
  if (cond === "responsable_inscripto") return 1;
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
    const errMsg =
      extractTag(caeXml, "Msg") ||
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
