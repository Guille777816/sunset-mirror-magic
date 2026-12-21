import { cleanTireSize } from "@/lib/utils";
import { getProductSku } from "@/lib/product-sku";
import {
  buildRichTireDescription,
  buildRichTireSpecs,
  isWeakOrMissingDescription,
  resolveVehicleBackdrop,
  type ProductEnrichmentInput,
} from "@/lib/product-enrichment";

function escHtml(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function toAbsoluteUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  if (typeof window !== "undefined") {
    return new URL(url, window.location.origin).href;
  }
  return url;
}

/**
 * Generates and opens a print-ready branded Le Radial Technical Sheet / Catalog
 * in a new browser tab so ANY product has a downloadable PDF catalog without manual uploads.
 */
export function openPrintableCatalogSheet(
  product: ProductEnrichmentInput,
  options?: { whatsapp?: string | null; phone?: string | null },
) {
  if (typeof window === "undefined") return;

  const brand = cleanTireSize(product.brand) || "Le Radial";
  const model = cleanTireSize(product.model);
  const size = cleanTireSize(product.size);
  const fullName = [brand, model, size].filter(Boolean).join(" ") || "Neumático Le Radial";
  const backdrop = resolveVehicleBackdrop(product);
  const specs = buildRichTireSpecs(product);
  const description = isWeakOrMissingDescription(product.description, product)
    ? buildRichTireDescription(product)
    : String(product.description || "").trim();

  const priceArs = Number(product.price_ars) || 0;
  const transferPrice = Math.round(priceArs * 0.85);
  const installment = Math.round(priceArs / 6);

  const origin = window.location.origin;
  const sku = getProductSku(product);
  const tirePhoto = toAbsoluteUrl(product.image_url || "/images/continental-premiumcontact-7.webp");
  const vehiclePhoto = toAbsoluteUrl(product.vehicle_image_url || backdrop.image);
  const logoUrl = `${origin}/images/logo-leradial.webp`;
  const productUrl = product.slug ? `${origin}/producto/${product.slug}` : origin;
  const waDigits = String(options?.whatsapp || "5491178292980").replace(/[^0-9]/g, "");
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(`Hola Le Radial! Consulto por la ficha técnica de ${fullName} (Código: ${sku}).`)}`;

  const specRowsHtml = specs
    .map(
      (r) =>
        `<tr><th>${escHtml(r.label)}</th><td>${escHtml(r.value)}</td></tr>`,
    )
    .join("");

  const descHtml = escHtml(description).replace(/\n/g, "<br/>");

  const priceBoxHtml =
    priceArs > 0
      ? `<div class="price-grid">
          <div class="price-card transfer">
            <div class="eyebrow">15% OFF Transferencia</div>
            <div class="amount">$ ${transferPrice.toLocaleString("es-AR")}</div>
            <div class="sub">Pago por transferencia bancaria</div>
          </div>
          <div class="price-card list">
            <div class="eyebrow">Precio de Lista · 6 Cuotas Fijas</div>
            <div class="amount">$ ${priceArs.toLocaleString("es-AR")}</div>
            <div class="sub">6 cuotas fijas de $ ${installment.toLocaleString("es-AR")} con Mercado Pago</div>
          </div>
        </div>`
      : "";

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Ficha Técnica — ${escHtml(fullName)} | Le Radial</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: #171717;
      background: #f5f5f5;
    }
    .toolbar {
      max-width: 860px;
      margin: 0 auto 16px;
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 18px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 13px;
      text-decoration: none;
      border: none;
      cursor: pointer;
    }
    .btn-primary { background: #E3151A; color: #fff; }
    .btn-wa { background: #16A34A; color: #fff; }
    .btn-ghost { background: #fff; color: #171717; border: 1px solid #d4d4d4; }
    .sheet {
      max-width: 860px;
      margin: 0 auto;
      background: #fff;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 12px 40px rgba(0,0,0,0.08);
      border: 1px solid #e5e5e5;
    }
    .header {
      background: linear-gradient(135deg, #111111 0%, #262626 100%);
      color: #fff;
      padding: 24px 32px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .header img { height: 46px; width: auto; object-fit: contain; border-radius: 8px; }
    .header .tag {
      font-size: 11px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #fca5a5;
      font-weight: 800;
    }
    .header .site { font-size: 12px; color: #d4d4d4; margin-top: 4px; }
    .body { padding: 28px 32px 32px; }
    .kicker {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: #E3151A;
    }
    h1 {
      margin: 6px 0 4px;
      font-size: 28px;
      line-height: 1.15;
      font-weight: 900;
      text-transform: uppercase;
    }
    .subtitle { font-size: 14px; color: #525252; font-weight: 600; margin-bottom: 22px; }
    .media-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 22px;
    }
    .media-card {
      border: 1px solid #e5e5e5;
      border-radius: 16px;
      overflow: hidden;
      background: #fafafa;
      position: relative;
      height: 260px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .media-card.tire img { max-width: 90%; max-height: 90%; object-fit: contain; }
    .media-card.vehicle img { width: 100%; height: 100%; object-fit: cover; }
    .media-badge {
      position: absolute;
      bottom: 10px;
      left: 10px;
      background: rgba(0,0,0,0.75);
      color: #fff;
      padding: 4px 10px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .price-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 22px;
    }
    .price-card {
      border-radius: 14px;
      padding: 14px 18px;
      border: 1px solid #e5e5e5;
    }
    .price-card.transfer { background: #ecfdf5; border-color: #6ee7b7; }
    .price-card.list { background: #f0f9ff; border-color: #7dd3fc; }
    .price-card .eyebrow { font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.08em; }
    .price-card.transfer .eyebrow { color: #065f46; }
    .price-card.list .eyebrow { color: #075985; }
    .price-card .amount { font-size: 24px; font-weight: 900; margin: 4px 0 2px; }
    .price-card.transfer .amount { color: #047857; }
    .price-card.list .amount { color: #0369a1; }
    .price-card .sub { font-size: 12px; color: #525252; font-weight: 600; }
    h2 {
      font-size: 14px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #171717;
      margin: 22px 0 10px;
      border-bottom: 2px solid #f0f0f0;
      padding-bottom: 6px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    tr { border-bottom: 1px solid #efefef; }
    th {
      text-align: left;
      padding: 8px 10px 8px 0;
      color: #525252;
      font-weight: 700;
      width: 34%;
    }
    td { padding: 8px 0; color: #171717; font-weight: 600; }
    .desc { font-size: 13.5px; line-height: 1.65; color: #262626; }
    .footer {
      margin-top: 24px;
      padding-top: 16px;
      border-top: 1px solid #e5e5e5;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 12px;
      color: #525252;
    }
    .certs { display: flex; gap: 12px; align-items: center; font-weight: 800; color: #171717; }
    @media (max-width: 640px) {
      body { padding: 10px; }
      .media-grid, .price-grid { grid-template-columns: 1fr; }
      .body { padding: 18px; }
    }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border: none; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn btn-primary" onclick="window.print()">Descargar / Imprimir PDF</button>
    <a class="btn btn-wa" href="${escHtml(waHref)}" target="_blank" rel="noopener">Consultar por WhatsApp</a>
    <a class="btn btn-ghost" href="${escHtml(productUrl)}">Ver en la tienda</a>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="tag">Ficha Técnica Oficial · Catálogo Le Radial</div>
        <div class="site">leradial.com.ar · Envíos a todo el país · Garantía oficial 5 años</div>
      </div>
      <img src="${escHtml(logoUrl)}" alt="Le Radial" onerror="this.style.display='none'" />
    </div>
    <div class="body">
      <div class="kicker">${escHtml(brand)} · SKU ${escHtml(sku)}</div>
      <h1>${escHtml(model || fullName)}</h1>
      <div class="subtitle">${escHtml(size ? `Medida ${size} · ${backdrop.label}` : backdrop.label)}</div>

      <div class="media-grid">
        <div class="media-card tire">
          <img src="${escHtml(tirePhoto)}" alt="${escHtml(fullName)}" referrerpolicy="no-referrer" />
          <span class="media-badge">Diseño de banda</span>
        </div>
        <div class="media-card vehicle">
          <img src="${escHtml(vehiclePhoto)}" alt="${escHtml(backdrop.label)}" referrerpolicy="no-referrer" />
          <span class="media-badge">${escHtml(product.vehicle_tag?.trim() || backdrop.label)}</span>
        </div>
      </div>

      ${priceBoxHtml}

      <h2>Especificaciones técnicas</h2>
      <table><tbody>${specRowsHtml}</tbody></table>

      <h2>Descripción y rendimiento</h2>
      <div class="desc">${descHtml}</div>

      <div class="footer">
        <div class="certs">INMETRO · TÜV SÜD · Garantía 5 años</div>
        <div>Consultas y pedidos: ${escHtml(productUrl)}</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    // Fallback if popup blocker prevents window.open: download HTML sheet directly
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ficha-tecnica-${(product.slug || "leradial").replace(/[^a-z0-9-_]/gi, "-")}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
