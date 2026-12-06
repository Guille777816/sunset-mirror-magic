import {
  formatArcaDate,
  formatCbteNumber,
  formatCuit,
  type ArcaInvoiceData,
} from "@/lib/invoicing";

function escHtml(v: string | number | null | undefined): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface SendInvoiceEmailInput {
  orderId: string;
  customerName: string;
  customerEmail?: string | null;
  items: Array<{ brand?: string; model?: string; size?: string; qty: number; price_ars: number }>;
  arca: ArcaInvoiceData;
  siteOrigin?: string;
}

export interface SendInvoiceEmailResult {
  sent: boolean;
  reason?: string;
  emailId?: string;
}

/**
 * Envía automáticamente la Factura Electrónica por email al cliente vía Resend
 * (dominio leradial.com.ar ya verificado en DNS).
 */
export async function sendInvoiceEmail(input: SendInvoiceEmailInput): Promise<SendInvoiceEmailResult> {
  const to = String(input.customerEmail || "").trim();
  if (!to || !to.includes("@")) {
    return { sent: false, reason: "El pedido no tiene un email de cliente cargado." };
  }

  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return { sent: false, reason: "Falta configurar RESEND_API_KEY en Cloudflare." };
  }

  const fromEmail =
    String(process.env.RESEND_FROM_EMAIL || "").trim() ||
    "Le Radial Neumáticos <ventas@leradial.com.ar>";

  const base = (input.siteOrigin || "https://leradial.com.ar").replace(/\/+$/, "");
  const invoiceUrl = `${base}/factura/${input.orderId}`;
  const cbteNumber = formatCbteNumber(input.arca.pto_vta, input.arca.cbte_nro);
  const totalFormatted = `$ ${Number(input.arca.imp_total || 0).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const fechaEmision = formatArcaDate(input.arca.fecha_cbte);
  const fechaVto = formatArcaDate(input.arca.cae_vto);
  const cuitEmisor = formatCuit(input.arca.cuit_emisor);
  const qrImgUrl = input.arca.qr_url
    ? `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=4&data=${encodeURIComponent(input.arca.qr_url)}`
    : "";

  const itemsRows = (input.items || [])
    .map((it) => {
      const title = [it.brand, it.model, it.size].filter(Boolean).join(" ") || "Neumático";
      const lineTotal = (Number(it.qty) || 1) * (Number(it.price_ars) || 0);
      return `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:13px;">${escHtml(it.qty)} × ${escHtml(title)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:13px;text-align:right;font-weight:700;white-space:nowrap;">$ ${lineTotal.toLocaleString("es-AR")}</td>
      </tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="es">
<body style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0f172a;color:#ffffff;padding:22px 24px;">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#94a3b8;">Le Radial Neumáticos · Comprobante Electrónico ARCA</p>
      <h1 style="margin:6px 0 0;font-size:22px;font-weight:900;">Factura ${escHtml(input.arca.cbte_letra)} N° ${escHtml(cbteNumber)}</h1>
    </div>

    <div style="padding:24px;">
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;">
        Hola <strong>${escHtml(input.customerName)}</strong>, ¡gracias por tu compra en <strong>Le Radial Neumáticos</strong>!
        Ya emitimos tu comprobante fiscal oficial ante ARCA.
      </p>

      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:18px;font-size:13px;line-height:1.7;">
        <div><strong>Comprobante:</strong> Factura ${escHtml(input.arca.cbte_letra)} N° ${escHtml(cbteNumber)}</div>
        <div><strong>Fecha de emisión:</strong> ${escHtml(fechaEmision)}</div>
        <div><strong>Emisor:</strong> SOSA GUILLERMO JESUS — LE RADIAL NEUMATICOS (CUIT ${escHtml(cuitEmisor)})</div>
        <div><strong>CAE N°:</strong> <span style="font-family:monospace;font-weight:700;">${escHtml(input.arca.cae)}</span> · <strong>Vto:</strong> ${escHtml(fechaVto)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:6px 0;border-bottom:2px solid #111827;font-size:11px;text-transform:uppercase;color:#6b7280;">Detalle</th>
            <th style="text-align:right;padding:6px 0;border-bottom:2px solid #111827;font-size:11px;text-transform:uppercase;color:#6b7280;">Importe</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      <div style="text-align:right;font-size:18px;font-weight:900;color:#059669;margin-bottom:22px;">
        Total: ${escHtml(totalFormatted)}
      </div>

      <div style="text-align:center;margin:22px 0;">
        <a href="${escHtml(invoiceUrl)}" style="display:inline-block;background:#00A859;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:14px 26px;border-radius:999px;">
          Ver y Descargar mi Factura Oficial (PDF) →
        </a>
      </div>

      ${
        qrImgUrl
          ? `<div style="text-align:center;padding-top:12px;border-top:1px solid #e5e7eb;">
              <img src="${escHtml(qrImgUrl)}" alt="Código QR Oficial ARCA" width="110" height="110" style="border:1px solid #e5e7eb;border-radius:8px;padding:4px;" />
              <p style="margin:6px 0 0;font-size:11px;color:#6b7280;">Comprobante autorizado por ARCA · Escaneá el QR para validar</p>
            </div>`
          : ""
      }

      <p style="margin:18px 0 0;font-size:12px;color:#6b7280;text-align:center;">
        ¿Consultas sobre tu envío o factura? Escribinos por WhatsApp al +54 9 11 2395-1455.
      </p>
    </div>
  </div>
</body>
</html>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject: `Tu Factura ${input.arca.cbte_letra} N° ${cbteNumber} — Le Radial Neumáticos`,
        html,
      }),
    });

    const body: any = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        sent: false,
        reason: body?.message || `Resend devolvió error HTTP ${res.status}`,
      };
    }

    return { sent: true, emailId: body?.id };
  } catch (err: any) {
    return { sent: false, reason: err?.message || "Error de red enviando email vía Resend" };
  }
}
