import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { assertAdmin } from "@/lib/products.server";
import { isBlockedProduct } from "@/lib/blocked-brands";

const NASSER_BASE = "https://nasser.com.py";
const NASSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "es-PY,es;q=0.9",
};

export const NASSER_CATEGORIES = [
  "camiones-buses",
  "utilitarios",
  "agricolas",
  "camionetas-suv",
  "autos",
] as const;

export type NasserCategorySlug = (typeof NASSER_CATEGORIES)[number];

export interface NasserLiveCard {
  url: string;
  nasser_slug: string;
  nasser_cat: NasserCategorySlug;
  nasser_id: string;
  brand: string;
  model_base: string;
  load_speed: string;
  application: string;
  size: string;
  price_usd: number;
  origin: string;
  stock: number;
  stock_text: string;
  image_url: string;
}

function decodeHtml(s: string): string {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNasserListingHtml(
  html: string,
  nasserCat: NasserCategorySlug,
): { items: NasserLiveCard[]; totalPages: number } {
  let totalPages = 1;
  const mDe = html.match(/P[aá]gina\s*\d+\s*de\s*(\d+)/i);
  if (mDe) {
    totalPages = Math.max(1, parseInt(mDe[1], 10) || 1);
  } else {
    const pageMatches = html.matchAll(/[?&]page=(\d+)/g);
    for (const m of pageMatches) {
      const n = parseInt(m[1], 10);
      if (n > totalPages) totalPages = n;
    }
  }

  const items: NasserLiveCard[] = [];
  const cardRe = /<article class="pcard">([\s\S]*?)<\/article>/g;
  let match: RegExpExecArray | null;

  while ((match = cardRe.exec(html)) !== null) {
    const block = match[1];
    const mHref = block.match(/class="pcard-title"[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!mHref) continue;

    const href = mHref[1].trim();
    const modelBase = decodeHtml(mHref[2]);

    const mImg = block.match(/<img[^>]*src="([^"]+)"/);
    const imgRel = mImg ? mImg[1].trim() : "";
    const imageUrl = imgRel.startsWith("/") ? `${NASSER_BASE}${imgRel}` : imgRel;

    let brand = "";
    let application = "";
    const mBrand = block.match(/<p class="pcard-brand">([\s\S]*?)<\/p>/);
    if (mBrand) {
      let inner = mBrand[1];
      const mSp = inner.match(/<span>([\s\S]*?)<\/span>/);
      if (mSp) {
        application = decodeHtml(mSp[1]);
        inner = inner.replace(mSp[0], "");
      }
      brand = decodeHtml(inner);
    }

    let size = "";
    let loadSpeed = "";
    const mSize = block.match(/<p class="pcard-size">([\s\S]*?)<\/p>/);
    if (mSize) {
      let inner = mSize[1];
      const mSp = inner.match(/<span>([\s\S]*?)<\/span>/);
      if (mSp) {
        loadSpeed = decodeHtml(mSp[1]);
        inner = inner.replace(mSp[0], "");
      }
      size = decodeHtml(inner).toUpperCase();
    }

    let priceUsd = 0;
    const mPrice = block.match(/<div class="pcard-price">[\s\S]*?<strong>\s*US\$\s*([\d.,]+)\s*<\/strong>/i);
    if (mPrice) {
      const cleaned = mPrice[1].replace(/\./g, "").replace(",", ".");
      const n = parseFloat(cleaned);
      if (Number.isFinite(n)) priceUsd = n;
    }

    const mOrigin = block.match(/origen\s+([^<]+)<\/small>/i);
    const origin = mOrigin ? decodeHtml(mOrigin[1]) : "";

    const mStock = block.match(/<p class="stock([^"]*)">([\s\S]*?)<\/p>/);
    const stockCls = mStock ? mStock[1] : "";
    const stockText = mStock ? decodeHtml(mStock[2]) : "";
    let stock = 0;
    const stockLow = stockText
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    if (stockCls.includes("stock-ok") || stockLow.includes("en stock")) {
      stock = 12;
    } else if (stockCls.includes("stock-low") || stockLow.includes("ultimas")) {
      const mU = stockLow.match(/(\d+)/);
      stock = mU ? Math.max(1, parseInt(mU[1], 10)) : 2;
    } else {
      stock = 0;
    }

    const mCart = block.match(/data-add-cart="(\d+)"/);
    const nasserId = mCart ? mCart[1] : "";

    const item: NasserLiveCard = {
      url: href.startsWith("/") ? `${NASSER_BASE}${href}` : href,
      nasser_slug: href.split("/").pop() || "",
      nasser_cat: nasserCat,
      nasser_id: nasserId,
      brand: brand.toUpperCase(),
      model_base: modelBase,
      load_speed: loadSpeed,
      application,
      size,
      price_usd: priceUsd,
      origin,
      stock,
      stock_text: stockText,
      image_url: imageUrl,
    };

    if (isBlockedProduct({ brand: item.brand, model: item.model_base, slug: item.nasser_slug })) {
      continue;
    }

    items.push(item);
  }

  return { items, totalPages };
}

export const fetchNasserLivePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        category: z.enum(NASSER_CATEGORIES),
        page: z.number().int().min(1).max(60).default(1),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const url =
      data.page === 1
        ? `${NASSER_BASE}/categoria/${data.category}`
        : `${NASSER_BASE}/categoria/${data.category}?page=${data.page}`;

    const res = await fetch(url, { headers: NASSER_HEADERS });
    if (!res.ok) {
      throw new Error(`Nasser respondió HTTP ${res.status} en ${data.category} pág. ${data.page}`);
    }
    const html = await res.text();
    const parsed = parseNasserListingHtml(html, data.category);
    return {
      category: data.category,
      page: data.page,
      totalPages: parsed.totalPages,
      items: parsed.items,
    };
  });

export const fetchNasserMpnsBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        urls: z.array(z.string().url()).min(1).max(12),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const out: Record<string, { mpn: string; origin?: string }> = {};

    await Promise.all(
      data.urls
        .filter((u) => u.startsWith("https://nasser.com.py/cubiertas/"))
        .map(async (u) => {
          try {
            const res = await fetch(u, { headers: NASSER_HEADERS });
            if (!res.ok) return;
            const html = await res.text();
            let mpn = "";
            let origin = "";
            const ldRe = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g;
            let m: RegExpExecArray | null;
            while ((m = ldRe.exec(html)) !== null) {
              if (m[1].includes('"@type":"Product"') || m[1].includes('"@type": "Product"')) {
                try {
                  const parsed = JSON.parse(m[1]);
                  if (parsed?.mpn) mpn = String(parsed.mpn).trim().toUpperCase().slice(0, 70);
                } catch {}
              }
            }
            const mOrig = html.match(/<th[^>]*>\s*Origen\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/i);
            if (mOrig) origin = decodeHtml(mOrig[1]);
            if (mpn || origin) {
              out[u] = { mpn, origin: origin || undefined };
            }
          } catch {
            // skip individual fetch errors
          }
        }),
    );

    return out;
  });

/**
 * Guarda en lote códigos de fabricante (MPN) en `site_settings.category_images` (`mpn:<product_id>`)
 * en una sola operación atómica sin tocar columnas DDL de `products`.
 */
export const saveBatchProductMpns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        mpnsById: z.record(z.string().uuid(), z.string().min(1).max(70)),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const entries = Object.entries(data.mpnsById);
    if (entries.length === 0) return { saved: 0 };

    const { data: existing, error: fetchErr } = await context.supabase
      .from("site_settings")
      .select("category_images")
      .eq("id", "main")
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);

    const nextImages: Record<string, string> = {
      ...(((existing as any)?.category_images as Record<string, string>) || {}),
    };

    let saved = 0;
    for (const [prodId, mpnRaw] of entries) {
      const clean = mpnRaw.trim().toUpperCase().slice(0, 70);
      if (clean && nextImages[`mpn:${prodId}`] !== clean) {
        nextImages[`mpn:${prodId}`] = clean;
        saved++;
      }
    }

    if (saved > 0) {
      const { error } = await context.supabase
        .from("site_settings")
        .update({
          category_images: nextImages as any,
          updated_at: new Date().toISOString(),
        })
        .eq("id", "main");
      if (error) throw new Error(error.message);
    }

    return { saved };
  });
