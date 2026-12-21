import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { isBlockedAssetUrl, isBlockedProduct } from "@/lib/blocked-brands";
import { getProductIdentifiers, type CategoryImagesMeta } from "@/lib/product-sku";
import { reclassifyMisclassifiedTruck } from "@/lib/tire-search";
import { cleanTireSize } from "@/lib/utils";
import { SITE_URL } from "@/lib/seo.constants";

const BASE_URL = SITE_URL.replace(/\/+$/, "");
const PAGE_SIZE = 1000;

const CATEGORY_LABELS: Record<string, string> = {
  autos: "Autos",
  camionetas: "Camionetas",
  suv: "SUV",
  camiones: "Camiones",
  agricolas: "Agrícolas",
  industriales: "Industriales",
  motos: "Motos",
  baterias: "Baterías",
  lonas: "Lonas",
  aceites: "Aceites y Lubricantes",
};

function escapeXml(unsafe: string): string {
  return String(unsafe || "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case "&":
          return "&amp;";
        case "'":
          return "&apos;";
        case '"':
          return "&quot;";
        default:
          return c;
      }
    });
}

function resolveCategorySlug(p: any): string {
  const fixedFromTruck = reclassifyMisclassifiedTruck(p);
  if (fixedFromTruck) return fixedFromTruck;
  const raw =
    (Array.isArray(p?.categories) && p.categories.length ? p.categories[0] : p?.category) || "autos";
  return String(raw).toLowerCase().trim();
}

function getGoogleCategoryId(catSlug: string): string {
  if (catSlug === "baterias") return "3389"; // Vehicle Batteries
  if (catSlug === "aceites") return "3707"; // Motor Oil
  if (catSlug === "lonas") return "5613"; // Truck Bed Covers / Automotive Accessories
  return "913"; // Vehicles & Parts > Vehicle Parts & Accessories > Motor Vehicle Parts > Motor Vehicle Wheel Systems > Motor Vehicle Tires
}

function resolveAbsoluteImageUrl(p: any, isInlineBase64 = false): string {
  if (isInlineBase64 && p?.id) {
    return `${BASE_URL}/api/public/product-img/${p.id}`;
  }
  const raw = typeof p?.image_url === "string" ? p.image_url.trim() : "";
  if (raw && !raw.startsWith("data:") && !isBlockedAssetUrl(raw)) {
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw.startsWith("/")) return `${BASE_URL}${raw}`;
  }
  const cat = resolveCategorySlug(p);
  if (cat === "camionetas" || cat === "suv") return `${BASE_URL}/images/continental-crosscontact-atr.webp`;
  if (cat === "camiones") return `${BASE_URL}/images/continental-vancontact-ultra.webp`;
  if (cat === "industriales") return `${BASE_URL}/images/tire-truck.jpg`;
  if (cat === "agricolas") return `${BASE_URL}/images/tire-agro.jpg`;
  return `${BASE_URL}/images/continental-premiumcontact-7.webp`;
}

function buildItemXml(p: any, categoryImages: CategoryImagesMeta, isInlineBase64 = false): string | null {
  if (!p?.id || !p?.slug || isBlockedProduct(p)) return null;
  const price = Number(p.price_ars);
  if (!Number.isFinite(price) || price <= 0) return null;

  const brand = cleanTireSize(p.brand) || "Le Radial";
  const model = cleanTireSize(p.model);
  const size = cleanTireSize(p.size);
  const title = [brand, model, size].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 150);
  if (!title) return null;

  const ids = getProductIdentifiers(p, categoryImages);
  const catSlug = resolveCategorySlug(p);
  const catLabel = CATEGORY_LABELS[catSlug] || "Autos";
  const isTire = !["baterias", "lonas", "aceites"].includes(catSlug);
  const isImportacion =
    Boolean(String(p.slug || "").startsWith("importacion-")) ||
    String(p.vehicle_tag || "").toLowerCase().includes("importaci");

  const productType = isTire ? `Neumáticos > ${catLabel}` : `Accesorios > ${catLabel}`;
  const googleCat = getGoogleCategoryId(catSlug);
  const availability =
    Number(p.stock) > 0 ? (isImportacion ? "preorder" : "in_stock") : "out_of_stock";

  const desc = (
    isTire
      ? `Neumático ${title} para ${catLabel}. Código SKU: ${ids.sku}. ${
          isImportacion
            ? "Importación directa a pedido (entrega estimada 2 semanas, precio final puesto en Argentina). "
            : "Stock disponible con entrega rápida en Argentina. "
        }Producto 100% nuevo con garantía oficial de 5 años, 15% OFF por transferencia bancaria o 6 cuotas fijas con Mercado Pago. Envíos a todo el país desde Le Radial SRL.`
      : `${title} (${catLabel}). Código SKU: ${ids.sku}. Producto 100% nuevo con garantía oficial y envíos a todo el país desde Le Radial SRL.`
  ).slice(0, 5000);

  const link = `${BASE_URL}/producto/${encodeURIComponent(String(p.slug))}`;
  const imageLink = resolveAbsoluteImageUrl(p, isInlineBase64);

  const lines: string[] = [
    "    <item>",
    `      <g:id>${escapeXml(ids.sku)}</g:id>`,
    `      <g:title>${escapeXml(title)}</g:title>`,
    `      <g:description>${escapeXml(desc)}</g:description>`,
    `      <g:link>${escapeXml(link)}</g:link>`,
    `      <g:image_link>${escapeXml(imageLink)}</g:image_link>`,
    `      <g:availability>${availability}</g:availability>`,
    `      <g:price>${price.toFixed(2)} ARS</g:price>`,
    "      <g:condition>new</g:condition>",
    `      <g:brand>${escapeXml(brand)}</g:brand>`,
  ];

  if (ids.hasValidGtin && ids.gtin) {
    lines.push(`      <g:gtin>${escapeXml(ids.gtin)}</g:gtin>`);
    if (ids.mpn) {
      lines.push(`      <g:mpn>${escapeXml(ids.mpn)}</g:mpn>`);
    }
    lines.push("      <g:identifier_exists>true</g:identifier_exists>");
  } else if (ids.mpn) {
    lines.push(`      <g:mpn>${escapeXml(ids.mpn)}</g:mpn>`);
    lines.push("      <g:identifier_exists>true</g:identifier_exists>");
  } else {
    lines.push("      <g:identifier_exists>false</g:identifier_exists>");
  }

  lines.push(`      <g:google_product_category>${googleCat}</g:google_product_category>`);
  lines.push(`      <g:product_type>${escapeXml(productType)}</g:product_type>`);
  lines.push(`      <g:custom_label_0>${escapeXml(catLabel)}</g:custom_label_0>`);
  if (p.free_shipping) {
    lines.push("      <g:shipping><g:country>AR</g:country><g:price>0.00 ARS</g:price></g:shipping>");
  }
  lines.push("    </item>");
  return lines.join("\n");
}

export const Route = createFileRoute("/google-shopping.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const maxItemsRaw = Number(url.searchParams.get("limit") || "0");
        const maxItems = Number.isFinite(maxItemsRaw) && maxItemsRaw > 0 ? Math.min(maxItemsRaw, 25000) : 25000;

        // Traemos category_images una sola vez para aplicar GTIN/MPN/SKU personalizados
        let categoryImages: CategoryImagesMeta = null;
        try {
          const { data: st } = await (supabase as any)
            .from("site_settings_public")
            .select("category_images")
            .eq("id", "main")
            .maybeSingle();
          categoryImages = (st?.category_images as Record<string, string>) || null;
        } catch {
          categoryImages = null;
        }

        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const push = (str: string) => controller.enqueue(encoder.encode(str));
            const seenIds = new Set<string>();
            let emitted = 0;

            push(
              `<?xml version="1.0" encoding="UTF-8"?>\n` +
                `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n` +
                `  <channel>\n` +
                `    <title>Le Radial Neumáticos — Catálogo Oficial</title>\n` +
                `    <link>${BASE_URL}</link>\n` +
                `    <description>Venta de cubiertas y neumáticos para autos, camionetas, SUV, camiones, maquinaria agrícola e industrial en Argentina. Envíos a todo el país.</description>\n`,
            );

            try {
              // 1. Productos con imagen normal o null (sin blobs data:* para mantener memoria mínima en Worker)
              let from = 0;
              while (emitted < maxItems) {
                const to = from + PAGE_SIZE - 1;
                const { data, error } = await (supabase as any)
                  .from("products")
                  .select("id,slug,brand,model,size,category,categories,price_ars,stock,image_url,free_shipping,vehicle_tag")
                  .eq("is_active", true)
                  .gt("price_ars", 0)
                  .not("brand", "ilike", "%xbri%")
                  .not("brand", "ilike", "%sunset%")
                  .or("image_url.is.null,image_url.not.like.data:*")
                  .order("id", { ascending: true })
                  .range(from, to);

                if (error) {
                  console.error("[google-shopping.xml] Error fetching normal page:", error.message);
                  break;
                }
                if (!data || data.length === 0) break;

                const chunkXml: string[] = [];
                for (const row of data) {
                  if (emitted >= maxItems) break;
                  if (seenIds.has(row.id)) continue;
                  seenIds.add(row.id);
                  const xml = buildItemXml(row, categoryImages, false);
                  if (xml) {
                    chunkXml.push(xml);
                    emitted++;
                  }
                }
                if (chunkXml.length > 0) {
                  push(chunkXml.join("\n") + "\n");
                }

                if (data.length < PAGE_SIZE) break;
                from += PAGE_SIZE;
              }

              // 2. Productos cuya imagen en DB es base64: servidos vía /api/public/product-img/:id
              if (emitted < maxItems) {
                const { data: inlineData, error: inlineErr } = await (supabase as any)
                  .from("products")
                  .select("id,slug,brand,model,size,category,categories,price_ars,stock,free_shipping,vehicle_tag")
                  .eq("is_active", true)
                  .gt("price_ars", 0)
                  .not("brand", "ilike", "%xbri%")
                  .not("brand", "ilike", "%sunset%")
                  .like("image_url", "data:*")
                  .order("id", { ascending: true })
                  .limit(2000);

                if (!inlineErr && inlineData && inlineData.length > 0) {
                  const chunkXml: string[] = [];
                  for (const row of inlineData) {
                    if (emitted >= maxItems) break;
                    if (seenIds.has(row.id)) continue;
                    seenIds.add(row.id);
                    const xml = buildItemXml(row, categoryImages, true);
                    if (xml) {
                      chunkXml.push(xml);
                      emitted++;
                    }
                  }
                  if (chunkXml.length > 0) {
                    push(chunkXml.join("\n") + "\n");
                  }
                }
              }
            } catch (err) {
              console.error("[google-shopping.xml] Stream error:", err);
            }

            push("  </channel>\n</rss>\n");
            controller.close();
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
