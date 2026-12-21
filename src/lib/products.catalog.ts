import { supabase } from "@/integrations/supabase/client";
import { isBlockedAssetUrl, isBlockedProduct } from "@/lib/blocked-brands";
import { reclassifyMisclassifiedTruck } from "@/lib/tire-search";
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

const ADMIN_PRODUCT_COLS =
  "id,slug,brand,model,size,category,categories,price_ars,stock,image_url,vehicle_tag,catalog_url,is_active,is_featured,free_shipping,created_at,updated_at";

const ADMIN_PRODUCT_COLS_NO_IMG =
  "id,slug,brand,model,size,category,categories,price_ars,stock,vehicle_tag,catalog_url,is_active,is_featured,free_shipping,created_at,updated_at";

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
    } else {
      const fixedFromTruck = reclassifyMisclassifiedTruck({ ...row, category: cat, categories: cats });
      if (fixedFromTruck) {
        cat = fixedFromTruck;
        cats = [fixedFromTruck];
      } else if (row.size) {
        const sUp = String(row.size).toUpperCase();
        if ((sUp.includes("11L") || sUp.includes("12.5L")) && !cats.includes("agricolas")) {
          cats.push("agricolas");
        }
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
      const PAGE_SIZE = 5000;
      const fetchNormalPage = (from: number) =>
        supabase
          .from("products")
          .select(PUBLIC_PRODUCT_COLS)
          .eq("is_active", true)
          .not("brand", "ilike", "%xbri%")
          .not("brand", "ilike", "%sunset%")
          .or("image_url.is.null,image_url.not.like.data:*")
          .order("is_featured", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + PAGE_SIZE - 1);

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

      // Pedimos los primeros 3 bloques de 5.000 en paralelo (hasta 15.000 filas) para superar el tope de 10.000 de PostgREST
      const [p0, p1, p2, inlineRes] = await Promise.all([
        fetchNormalPage(0),
        fetchNormalPage(PAGE_SIZE),
        fetchNormalPage(PAGE_SIZE * 2),
        inlineMetaQuery,
      ]);
      if (p0.error) throw new Error(p0.error.message);
      if (p1.error) throw new Error(p1.error.message);
      if (p2.error) throw new Error(p2.error.message);
      if (inlineRes.error) throw new Error(inlineRes.error.message);

      const allNormal: any[] = [...(p0.data ?? []), ...(p1.data ?? []), ...(p2.data ?? [])];
      let nextFrom = PAGE_SIZE * 3;
      let lastLen = (p2.data ?? []).length;
      while (lastLen === PAGE_SIZE && nextFrom < 50000) {
        const extra = await fetchNormalPage(nextFrom);
        if (extra.error) break;
        const rows = extra.data ?? [];
        allNormal.push(...rows);
        lastLen = rows.length;
        nextFrom += PAGE_SIZE;
      }

      const inlineMapped = (inlineRes.data ?? []).map((row: any) => ({
        ...row,
        image_url: `/api/public/product-img/${row.id}`,
      }));

      const { products } = normalizePublicProductRows([
        ...allNormal,
        ...inlineMapped,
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

/**
 * Carga liviana y paginada de TODOS los productos (activos e inactivos) para /admin
 * directo desde Supabase en el navegador: evita saturar los 128 MB del Cloudflare Worker
 * con 11.000+ descripciones y 14+ MB de imágenes base64.
 */
export async function fetchAdminProductsDirect(): Promise<any[]> {
  const PAGE_SIZE = 5000;
  const fetchNormalPage = (from: number) =>
    supabase
      .from("products")
      .select(ADMIN_PRODUCT_COLS)
      .not("brand", "ilike", "%xbri%")
      .not("brand", "ilike", "%sunset%")
      .or("image_url.is.null,image_url.not.like.data:*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

  const inlineMetaQuery = supabase
    .from("products")
    .select(ADMIN_PRODUCT_COLS_NO_IMG)
    .not("brand", "ilike", "%xbri%")
    .not("brand", "ilike", "%sunset%")
    .like("image_url", "data:*")
    .order("created_at", { ascending: false });

  const [p0, p1, p2, inlineRes] = await Promise.all([
    fetchNormalPage(0),
    fetchNormalPage(PAGE_SIZE),
    fetchNormalPage(PAGE_SIZE * 2),
    inlineMetaQuery,
  ]);
  if (p0.error) throw new Error(p0.error.message);
  if (p1.error) throw new Error(p1.error.message);
  if (p2.error) throw new Error(p2.error.message);
  if (inlineRes.error) throw new Error(inlineRes.error.message);

  const allNormal: any[] = [...(p0.data ?? []), ...(p1.data ?? []), ...(p2.data ?? [])];
  let nextFrom = PAGE_SIZE * 3;
  let lastLen = (p2.data ?? []).length;
  while (lastLen === PAGE_SIZE && nextFrom < 50000) {
    const extra = await fetchNormalPage(nextFrom);
    if (extra.error) break;
    const rows = extra.data ?? [];
    allNormal.push(...rows);
    lastLen = rows.length;
    nextFrom += PAGE_SIZE;
  }

  const inlineMapped = (inlineRes.data ?? []).map((row: any) => ({
    ...row,
    image_url: `/api/public/product-img/${row.id}`,
  }));

  const seen = new Set<string>();
  const combined: any[] = [];
  for (const row of [...allNormal, ...inlineMapped]) {
    if (!row?.id || seen.has(row.id)) continue;
    if (isBlockedProduct(row)) continue;
    seen.add(row.id);
    combined.push({
      ...row,
      image_url: isBlockedAssetUrl(row.image_url) ? null : row.image_url ?? null,
    });
  }

  combined.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  return combined;
}
