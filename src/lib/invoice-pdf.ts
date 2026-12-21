import {
  calculateOrderTotals,
  formatArcaDate,
  formatCbteNumber,
  formatCuit,
  parseOrderMetadata,
  type ArcaInvoiceData,
} from "@/lib/invoicing";
import { getProductSku } from "@/lib/product-sku";

function escHtml(v: string | number | null | undefined): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtMoney(n: number): string {
  return `$ ${Number(n || 0).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface PrintableOrderInput {
  id: string;
  created_at?: string;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_address?: string | null;
  notes?: string | null;
  items: Array<{
    id?: string;
    sku?: string;
    brand?: string;
    model?: string;
    size?: string;
    qty: number;
    price_ars: number;
  }>;
  total_ars: number;
  status?: string;
}

export interface IssuerInfo {
  business_name?: string;
  cuit?: string;
  address?: string;
  phone?: string;
  email?: string;
  iibb?: string;
  inicio_actividades?: string;
}

/**
 * Abre una ventana limpia lista para Imprimir / Guardar PDF de la Factura Electrónica ARCA
 * (con Letra A/B, CAE, Vto y QR oficial) o del Comprobante Interno si aún no se emitió CAE.
 */
export function openPrintableInvoice(
  order: PrintableOrderInput,
  issuer?: IssuerInfo,
  arcaOverride?: ArcaInvoiceData | null,
) {
  if (typeof window === "undefined") return;

  const parsed = parseOrderMetadata(order.notes);
  const fiscal = parsed.fiscal;
  const arca = arcaOverride || parsed.arca;

  const invoiceLetter: "A" | "B" = arca?.cbte_letra || fiscal?.invoice_type || "B";
  const cbteCode = invoiceLetter === "A" ? "COD. 001" : "COD. 006";
  const isOfficialArca = Boolean(arca?.cae);

  const items = Array.isArray(order.items) ? order.items : [];
  const baseTotal =
    fiscal?.base_total ??
    items.reduce((s, it) => s + Number(it.price_ars || 0) * Number(it.qty || 1), 0);
  const paymentMethod = fiscal?.payment_method || "card";
  const calc = calculateOrderTotals(baseTotal, paymentMethod, invoiceLetter);

  const finalTotal = Number(arca?.imp_total ?? order.total_ars ?? calc.finalTotal);
  const discountArs = fiscal?.discount_ars ?? 0;
  const ivaArs = invoiceLetter === "A" ? Number(arca?.imp_iva ?? fiscal?.iva_ars ?? calc.ivaAmount) : 0;
  const netArs =
    invoiceLetter === "A"
      ? Number(arca?.imp_neto ?? fiscal?.subtotal_ars ?? calc.subtotalAfterDiscount)
      : Number((finalTotal / 1.21).toFixed(2));
  const includedIvaB = invoiceLetter === "B" ? Number((finalTotal - netArs).toFixed(2)) : 0;

  const issuerName = issuer?.business_name || "LE RADIAL NEUMATICOS (SOSA GUILLERMO JESUS)";
  const issuerCuit = formatCuit(arca?.cuit_emisor || issuer?.cuit || "20-32103312-2");
  const issuerAddress = issuer?.address || "LOPEZ 1396, CP 2600, Venado Tuerto, Santa Fe";
  const issuerPhone = issuer?.phone || "+54 9 11 2395-1455";
  const issuerEmail = issuer?.email || "ventas@leradial.com.ar";

  const shortRef = order.id.slice(0, 8).toUpperCase();
  const cbteNumberStr = arca ? formatCbteNumber(arca.pto_vta, arca.cbte_nro) : `LR-${shortRef}`;
  const fechaStr = arca?.fecha_cbte
    ? formatArcaDate(arca.fecha_cbte)
    : new Date(order.created_at || Date.now()).toLocaleDateString("es-AR");

  const customerName = fiscal?.business_name || order.customer_name;
  const docLabel = fiscal?.doc_type || (invoiceLetter === "A" ? "CUIT" : "DNI / CUIT");
  const docValue =
    fiscal?.doc_type === "CUIT"
      ? formatCuit(fiscal.doc_number)
      : parsed.dni || "Consumidor Final";
  const ivaConditionLabel =
    invoiceLetter === "A"
      ? "IVA Responsable Inscripto"
      : fiscal?.iva_condition === "monotributo"
        ? "Responsable Monotributo"
        : fiscal?.iva_condition === "exento"
          ? "IVA Sujeto Exento"
          : "Consumidor Final";

  const origin = window.location.origin;
  const logoUrl = `${origin}/images/logo-leradial.png`;
  const qrImgUrl = arca?.qr_url
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(arca.qr_url)}`
    : "";

  const rowsHtml = items
    .map((it) => {
      const qty = Number(it.qty) || 1;
      const unit = Number(it.price_ars) || 0;
      const lineTotal = qty * unit;
      const title = [it.brand, it.model, it.size].filter(Boolean).join(" ");
      const sku = it.sku || (it.id ? getProductSku(it) : "");
      return `<tr>
        <td>${escHtml(title || "Neumático")}${sku ? `<div style="font-size:10.5px;color:#6b7280;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-top:2px;">SKU: ${escHtml(sku)}</div>` : ""}</td>
        <td class="num">${qty}</td>
        <td class="num">${fmtMoney(unit)}</td>
        <td class="num"><strong>${fmtMoney(lineTotal)}</strong></td>
      </tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${isOfficialArca ? `Factura ${invoiceLetter}` : `Comprobante ${invoiceLetter}`} ${escHtml(cbteNumberStr)} — ${escHtml(issuerName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: #111827;
      background: #f3f4f6;
      font-size: 13px;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 14px;
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .btn {
      padding: 10px 18px;
      border-radius: 999px;
      border: none;
      font-weight: 800;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      cursor: pointer;
    }
    .btn-primary { background: #111827; color: #fff; }
    .btn-secondary { background: #fff; color: #111827; border: 1px solid #d1d5db; }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #fff;
      border: 1px solid #d1d5db;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(0,0,0,0.06);
    }
    .top-banner {
      background: ${isOfficialArca ? "#0f172a" : "#fef3c7"};
      color: ${isOfficialArca ? "#f8fafc" : "#92400e"};
      padding: 8px 18px;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .header {
      display: grid;
      grid-template-columns: 1fr 90px 1fr;
      border-bottom: 2px solid #111827;
    }
    .col { padding: 18px 20px; }
    .col-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding-top: 12px;
      border-left: 1px solid #e5e7eb;
      border-right: 1px solid #e5e7eb;
      background: #f9fafb;
    }
    .letter-box {
      width: 56px;
      height: 56px;
      border: 2.5px solid #111827;
      border-radius: 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: #fff;
    }
    .letter { font-size: 30px; font-weight: 900; line-height: 1; }
    .code { font-size: 9px; font-weight: 800; margin-top: 2px; color: #4b5563; }
    .logo { height: 40px; width: auto; object-fit: contain; margin-bottom: 8px; }
    .meta-line { margin: 3px 0; font-size: 12px; color: #374151; }
    .meta-line strong { color: #111827; }
    .title-doc { font-size: 20px; font-weight: 900; margin: 0 0 6px; letter-spacing: -0.02em; }
    .customer-box {
      padding: 14px 20px;
      background: #f9fafb;
      border-bottom: 1px solid #e5e7eb;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 20px;
    }
    table { width: 100%; border-collapse: collapse; }
    th {
      text-align: left;
      padding: 10px 16px;
      background: #111827;
      color: #fff;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    td { padding: 10px 16px; border-bottom: 1px solid #e5e7eb; font-size: 12.5px; }
    th.num, td.num { text-align: right; white-space: nowrap; }
    .totals-wrap {
      padding: 16px 20px;
      display: flex;
      justify-content: flex-end;
      border-bottom: 1px solid #e5e7eb;
    }
    .totals { width: 320px; }
    .tot-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
    .tot-row.grand {
      margin-top: 6px;
      padding-top: 8px;
      border-top: 2px solid #111827;
      font-size: 17px;
      font-weight: 900;
    }
    .footer-arca {
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      background: #fafafa;
    }
    .qr { width: 112px; height: 112px; border: 1px solid #e5e7eb; padding: 4px; background: #fff; border-radius: 6px; }
    .cae-box { text-align: right; font-size: 12.5px; line-height: 1.6; }
    .cae-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 15px; font-weight: 900; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border: none; border-radius: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn btn-secondary" onclick="window.close()">Cerrar</button>
    <button class="btn btn-primary" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <div class="sheet">
    <div class="top-banner">
      <span>${isOfficialArca ? "ORIGINAL — COMPROBANTE ELECTRÓNICO AUTORIZADO POR ARCA" : "COMPROBANTE INTERNO DE PEDIDO — PENDIENTE DE EMISIÓN CAE ARCA"}</span>
      <span>${arca?.mode === "arca_homo" ? "HOMOLOGACIÓN (PRUEBAS)" : isOfficialArca ? "PRODUCCIÓN" : "PRE-FACTURA"}</span>
    </div>

    <div class="header">
      <div class="col">
        <img src="${escHtml(logoUrl)}" alt="${escHtml(issuerName)}" class="logo" onerror="this.style.display='none'" />
        <div class="meta-line"><strong>${escHtml(issuerName)}</strong></div>
        <div class="meta-line"><strong>Domicilio:</strong> ${escHtml(issuerAddress)}</div>
        <div class="meta-line"><strong>Condición IVA:</strong> IVA Responsable Inscripto</div>
        <div class="meta-line"><strong>Tel:</strong> ${escHtml(issuerPhone)} · ${escHtml(issuerEmail)}</div>
      </div>

      <div class="col-center">
        <div class="letter-box">
          <div class="letter">${escHtml(invoiceLetter)}</div>
          <div class="code">${escHtml(cbteCode)}</div>
        </div>
      </div>

      <div class="col">
        <h1 class="title-doc">${isOfficialArca ? "FACTURA" : "COMPROBANTE"}</h1>
        <div class="meta-line"><strong>N° Comprobante:</strong> ${escHtml(cbteNumberStr)}</div>
        <div class="meta-line"><strong>Fecha de Emisión:</strong> ${escHtml(fechaStr)}</div>
        <div class="meta-line"><strong>CUIT Emisor:</strong> ${escHtml(issuerCuit)}</div>
        <div class="meta-line"><strong>Ref. Pedido:</strong> #${escHtml(shortRef)}</div>
      </div>
    </div>

    <div class="customer-box">
      <div class="meta-line"><strong>Cliente / Razón Social:</strong> ${escHtml(customerName)}</div>
      <div class="meta-line"><strong>${escHtml(docLabel)}:</strong> ${escHtml(docValue)}</div>
      <div class="meta-line"><strong>Condición frente al IVA:</strong> ${escHtml(ivaConditionLabel)}</div>
      <div class="meta-line"><strong>Condición de venta:</strong> ${paymentMethod === "transfer" ? "Transferencia Bancaria (-15%)" : "Mercado Pago / Tarjeta"}</div>
      ${order.customer_address ? `<div class="meta-line"><strong>Domicilio:</strong> ${escHtml(order.customer_address)}</div>` : ""}
      ${order.customer_phone ? `<div class="meta-line"><strong>Teléfono:</strong> ${escHtml(order.customer_phone)}</div>` : ""}
    </div>

    <table>
      <thead>
        <tr>
          <th>Descripción</th>
          <th class="num">Cant.</th>
          <th class="num">Precio Unit.</th>
          <th class="num">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals-wrap">
      <div class="totals">
        <div class="tot-row"><span>Subtotal lista</span><span>${fmtMoney(baseTotal)}</span></div>
        ${discountArs > 0 ? `<div class="tot-row" style="color:#059669;font-weight:700;"><span>Descuento Transferencia (15%)</span><span>-${fmtMoney(discountArs)}</span></div>` : ""}
        ${
          invoiceLetter === "A"
            ? `<div class="tot-row"><span>Importe Neto Gravado</span><span>${fmtMoney(netArs)}</span></div>
               <div class="tot-row" style="font-weight:700;"><span>IVA 21%</span><span>${fmtMoney(ivaArs)}</span></div>`
            : `<div class="tot-row" style="font-size:11px;color:#6b7280;"><span>IVA Contenido (Ley 27.743 · 21%)</span><span>${fmtMoney(includedIvaB)}</span></div>`
        }
        <div class="tot-row grand"><span>TOTAL</span><span>${fmtMoney(finalTotal)}</span></div>
      </div>
    </div>

    <div class="footer-arca">
      ${
        isOfficialArca && qrImgUrl
          ? `<div style="display:flex;align-items:center;gap:14px;">
              <img class="qr" src="${escHtml(qrImgUrl)}" alt="QR Oficial ARCA" />
              <div style="font-size:11px;color:#4b5563;max-width:260px;">
                <strong style="color:#111827;font-size:12px;">Comprobante Autorizado por ARCA</strong><br/>
                Esta Administración Federal no se responsabiliza por los datos ingresados en el detalle de la operación.
              </div>
            </div>
            <div class="cae-box">
              <div><strong>CAE N°:</strong> <span class="cae-val">${escHtml(arca?.cae)}</span></div>
              <div><strong>Fecha Vto. de CAE:</strong> <strong>${escHtml(formatArcaDate(arca?.cae_vto))}</strong></div>
            </div>`
          : `<div style="font-size:11.5px;color:#6b7280;">
              <strong style="color:#111827;">Documento no válido como factura fiscal hasta emitir CAE en ARCA.</strong><br/>
              Una vez habilitado el certificado de ARCA, podés emitir la Factura ${escHtml(invoiceLetter)} electrónica oficial desde el panel admin.
            </div>`
      }
    </div>
  </div>
</body>
</html>`;

  const w = window.open("", "_blank");
  if (!w) {
    alert("Habilitá las ventanas emergentes para abrir e imprimir la factura.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}
