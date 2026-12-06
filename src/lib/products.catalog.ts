import { supabase } from "@/integrations/supabase/client";
import { isBlockedAssetUrl, isBlockedProduct } from "@/lib/blocked-brands";
import {
  normalizeImageBrand,
  normalizeImageModelKey,
  resolveProductListImages,
  type SiblingImageLookup,
} from "@/lib/product-image-resolver";

export const PUBLIC_PRODUCT_COLS =
  "id,slug,brand,model,size,category,categories,price_ars,stock,image_url,vehicle_tag,is_featured,free_shipping,catalog_url";

// Sin image_url para evitar bajar 14+ MB de blobs data:image base64 en listados.
export const PUBLIC_PRODUCT_COLS_NO_IMG =
  "id,slug,brand,model,size,category,categories,price_ars,stock,vehicle_tag,is_featured,free_shipping,catalog_url";

const MOTO_KEYWORDS = [
  "starcross",
  "scorcher",
  "road 6",
  "pilot road",
  "pilot street",
  "commander",
  "anakee",
  "ac 10",
  "city grip",
  "bib mouse",
  "bib mousse",
  "reggae",
  "tourance",
  "max grip",
  "diablo",
  "angel ct",
  "super city",
  "mt 60",
  "mandrake",
  "moto ",
];

const MOTO_SIZE_RE = /^(?:80|90|100|110|120|130|140|150|160)\/\d{2}-\d{2}\b|^[234]\.\d{2}-\d{2}\b/;

export function normalizePublicProductRows(rawRows: any[]): {
  products: any[];
  lookup: SiblingImageLookup;
  catalogMap: Map<string, string>;
} {
  const seenIds = new Set<string>();
  const mapped: any[] = [];

  for (const row of rawRows) {
    if (!row?.id || seenIds.has(row.id)) continue;
    if (isBlockedProduct(row)) continue;
    seenIds.add(row.id);

    const rawImg =
      typeof row.image_url === "string" && row.image_url.startsWith("data:")
        ? null
        : isBlockedAssetUrl(row.image_url)
          ? null
          : row.image_url ?? null;
    const rawCatalog = isBlockedAssetUrl(row.catalog_url) ? null : row.catalog_url ?? null;

    let cat = row.category;
    let cats = Array.isArray(row.categories) ? [...row.categories] : row.category ? [row.category] : [];
    const mLow = String(row.model || "").toLowerCase();
    const bLow = String(row.brand || "").toLowerCase();
    const sLow = String(row.size || "").toLowerCase();
    const isMoto =
      MOTO_KEYWORDS.some((kw) => mLow.includes(kw)) ||
      bLow.includes("servis") ||
      (bLow.includes("michelin") && mLow.includes("tracker")) ||
      MOTO_SIZE_RE.test(sLow);

    if (isMoto) {
      cat = "motos";
      cats = ["motos"];
    } else if (row.size) {
      const sUp = String(row.size).toUpperCase();
      if ((sUp.includes("11L") || sUp.includes("12.5L")) && !cats.includes("agricolas")) {
        cats.push("agricolas");
      }
    }

    mapped.push({
      ...row,
      image_url: rawImg,
      catalog_url: rawCatalog,
      category: cat,
      categories: cats,
    });
  }

  const { products: resolvedProducts, lookup } = resolveProductListImages(mapped);

  const catalogMap = new Map<string, string>();
  for (const p of resolvedProducts) {
    const cu = typeof p.catalog_url === "string" ? p.catalog_url.trim() : "";
    if (!cu || !/^https?:\/\//i.test(cu)) continue;
    const b = normalizeImageBrand(p.brand);
    const mk = normalizeImageModelKey(p.model);
    if (b && mk && !catalogMap.has(`${b}::${mk}`)) {
      catalogMap.set(`${b}::${mk}`, cu);
    }
  }

  for (let i = 0; i < resolvedProducts.length; i++) {
    const p = resolvedProducts[i];
    if (p.catalog_url && /^https?:\/\//i.test(String(p.catalog_url).trim())) continue;
    const b = normalizeImageBrand(p.brand);
    const mk = normalizeImageModelKey(p.model);
    const inheritedCatalog = b && mk ? catalogMap.get(`${b}::${mk}`) : undefined;
    if (inheritedCatalog) {
      resolvedProducts[i] = { ...p, catalog_url: inheritedCatalog };
    }
  }

  return { products: resolvedProducts, lookup, catalogMap };
}

let clientCatalogCache: any[] | null = null;
let clientCatalogCacheTime = 0;
let clientCatalogInflight: Promise<any[]> | null = null;
const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Carga el catálogo completo (10.000+ productos) directamente desde Supabase en el navegador,
 * sin consumir CPU ni memoria del Cloudflare Worker y sin descargar blobs base64.
 */
export async function fetchFullPublicProductsDirect(): Promise<any[]> {
  const now = Date.now();
  if (clientCatalogCache && now - clientCatalogCacheTime < CLIENT_CACHE_TTL_MS) {
    return clientCatalogCache;
  }
  if (clientCatalogInflight) {
    return clientCatalogInflight;
  }

  clientCatalogInflight = (async () => {
    try {
      const normalQuery = supabase
        .from("products")
        .select(PUBLIC_PRODUCT_COLS)
        .eq("is_active", true)
        .not("brand", "ilike", "%xbri%")
        .not("brand", "ilike", "%sunset%")
        .or("image_url.is.null,image_url.not.like.data:*")
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: false });

      // Para filas cuya imagen en DB es base64 (data:*), omitimos image_url para no bajar 14+ MB;
      // resolveProductListImages asigna automáticamente la foto WebP/HTTP hermana del mismo modelo.
      const inlineMetaQuery = supabase
        .from("products")
        .select(PUBLIC_PRODUCT_COLS_NO_IMG)
        .eq("is_active", true)
        .not("brand", "ilike", "%xbri%")
        .not("brand", "ilike", "%sunset%")
        .like("image_url", "data:*")
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: false });

      const [normalRes, inlineRes] = await Promise.all([normalQuery, inlineMetaQuery]);
      if (normalRes.error) throw new Error(normalRes.error.message);
      if (inlineRes.error) throw new Error(inlineRes.error.message);

      const { products } = normalizePublicProductRows([
        ...(normalRes.data ?? []),
        ...(inlineRes.data ?? []),
      ]);

      clientCatalogCache = products;
      clientCatalogCacheTime = Date.now();
      return products;
    } finally {
      clientCatalogInflight = null;
    }
  })();

  return clientCatalogInflight;
}
