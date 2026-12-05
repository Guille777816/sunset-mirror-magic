import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { supabase } from "@/integrations/supabase/client";
import { productIdSchema, productSchema } from "@/lib/products.schema";
import { assertAdmin } from "@/lib/products.server";
import {
  normalizeImageBrand,
  normalizeImageModelKey,
  resolveProductListImages,
  type SiblingImageLookup,
} from "@/lib/product-image-resolver";
import { isBlockedAssetUrl, isBlockedProduct } from "@/lib/blocked-brands";

// Cache en memoria a nivel de Worker/Servidor para evitar consultas pesadas repetidas
// de 7.800+ productos a Supabase en cada visita (elimina tiempos de 4-8s y timeouts 500)
let cachedPublicProducts: any[] | null = null;
let cachedPublicProductsTime = 0;
let cachedSiblingImageLookup: SiblingImageLookup | null = null;
let cachedCatalogByModel: Map<string, string> | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de caché en memoria del servidor

export function getCachedSiblingImageLookup(): SiblingImageLookup | null {
  if (cachedSiblingImageLookup && Date.now() - cachedPublicProductsTime < CACHE_TTL_MS) {
    return cachedSiblingImageLookup;
  }
  return null;
}

export function getCachedCatalogByModel(): Map<string, string> | null {
  if (cachedCatalogByModel && Date.now() - cachedPublicProductsTime < CACHE_TTL_MS) {
    return cachedCatalogByModel;
  }
  return null;
}

export function invalidatePublicProductsCache() {
  cachedPublicProducts = null;
  cachedPublicProductsTime = 0;
  cachedSiblingImageLookup = null;
  cachedCatalogByModel = null;
}

export const listPublicProducts = createServerFn({ method: "GET" }).handler(async () => {
  const now = Date.now();
  if (cachedPublicProducts && now - cachedPublicProductsTime < CACHE_TTL_MS) {
    return cachedPublicProducts;
  }

  try {
    // Dos consultas paralelas livianas: evitamos traer blobs base64 (data:...) de image_url y vehicle_image_url
    // que antes superaban los 35s y disparaban timeout. Además excluimos marcas retiradas del catálogo.
    const normalQuery = supabase
      .from("products")
      .select("id,slug,brand,model,size,category,categories,price_ars,stock,image_url,vehicle_tag,is_featured,free_shipping,catalog_url")
      .eq("is_active", true)
      .not("brand", "ilike", "%xbri%")
      .not("brand", "ilike", "%sunset%")
      .or("image_url.is.null,image_url.not.like.data:*")
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false });

    const inlineImageRowsQuery = supabase
      .from("products")
      .select("id,slug,brand,model,size,category,categories,price_ars,stock,vehicle_tag,is_featured,free_shipping,catalog_url")
      .eq("is_active", true)
      .not("brand", "ilike", "%xbri%")
      .not("brand", "ilike", "%sunset%")
      .like("image_url", "data:*")
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Supabase public products query timed out")), 20000)
    );

    const [normalRes, inlineRes] = await (Promise.race([
      Promise.all([normalQuery, inlineImageRowsQuery]),
      timeoutPromise,
    ]) as any);

    if (normalRes?.error) throw new Error(normalRes.error.message);
    if (inlineRes?.error) throw new Error(inlineRes.error.message);

    const seenIds = new Set<string>();
    const rawCombined: any[] = [];
    for (const row of [...(normalRes?.data ?? []), ...(inlineRes?.data ?? [])]) {
      if (!row?.id || seenIds.has(row.id)) continue;
      if (isBlockedProduct(row)) continue;
      seenIds.add(row.id);
      rawCombined.push({
        ...row,
        image_url: isBlockedAssetUrl(row.image_url) ? null : row.image_url ?? null,
        catalog_url: isBlockedAssetUrl(row.catalog_url) ? null : row.catalog_url ?? null,
      });
    }

    const MOTO_KEYWORDS = [
      "starcross", "scorcher", "road 6", "pilot road", "pilot street", "commander",
      "anakee", "ac 10", "city grip", "bib mouse", "bib mousse", "reggae", "tourance",
      "max grip", "diablo", "angel ct", "super city", "mt 60", "mandrake", "moto "
    ];

    const mapped = rawCombined.map((p: any) => {
      let cat = p.category;
      let cats = Array.isArray(p.categories) ? [...p.categories] : (p.category ? [p.category] : []);
      const mLow = String(p.model || "").toLowerCase();
      const bLow = String(p.brand || "").toLowerCase();
      const sLow = String(p.size || "").toLowerCase();
      const isMoto =
        MOTO_KEYWORDS.some((kw) => mLow.includes(kw)) ||
        bLow.includes("servis") ||
        (bLow.includes("michelin") && mLow.includes("tracker")) ||
        /^(?:80|90|100|110|120|130|140|150|160)\/\d{2}-\d{2}\b|^[234]\.\d{2}-\d{2}\b/.test(sLow);

      if (isMoto) {
        cat = "motos";
        cats = ["motos"];
      } else if (p.size && (p.size.toUpperCase().includes("11L") || p.size.toUpperCase().includes("12.5L"))) {
        if (!cats.includes("agricolas")) cats.push("agricolas");
      }

      return {
        ...p,
        category: cat,
        categories: cats,
      };
    });

    const { products: resolvedProducts, lookup } = resolveProductListImages(mapped);

    // Heredar automáticamente catalog_url PDF entre medidas del mismo modelo (sin inflar el payload)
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

    const enrichedProducts = resolvedProducts.map((p: any) => {
      if (p.catalog_url && /^https?:\/\//i.test(String(p.catalog_url).trim())) {
        return p;
      }
      const b = normalizeImageBrand(p.brand);
      const mk = normalizeImageModelKey(p.model);
      const inheritedCatalog = b && mk ? catalogMap.get(`${b}::${mk}`) : undefined;
      return inheritedCatalog ? { ...p, catalog_url: inheritedCatalog } : p;
    });

    cachedPublicProducts = enrichedProducts;
    cachedPublicProductsTime = Date.now();
    cachedSiblingImageLookup = lookup;
    cachedCatalogByModel = catalogMap;
    return enrichedProducts;
  } catch (err) {
    console.error("[listPublicProducts] Error fetching from Supabase:", err);
    // Resiliencia crítica: si la base de datos se satura o demora, devolvemos la última caché disponible
    if (cachedPublicProducts && cachedPublicProducts.length > 0) {
      console.warn("[listPublicProducts] Devolviendo catálogo en caché previo como salvavidas");
      return cachedPublicProducts;
    }
    throw err;
  }
});
export const listAllProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase: supabaseAuthed, userId } = context;
    await assertAdmin(supabaseAuthed, userId);

    const blockedOrFilter = "brand.ilike.*xbri*,brand.ilike.*sunset*,slug.ilike.xbri*,slug.ilike.sunset*";
    try {
      const { count } = await supabaseAuthed
        .from("products")
        .select("id", { count: "exact", head: true })
        .or(blockedOrFilter);

      if (count && count > 0) {
        const { error: delErr } = await supabaseAuthed
          .from("products")
          .delete()
          .or(blockedOrFilter);
        if (delErr) {
          console.error("[listAllProducts] Error purgando XBRI/Sunset:", delErr.message);
        } else {
          invalidatePublicProductsCache();
        }
      }
    } catch (purgeErr) {
      console.error("[listAllProducts] Error verificando/purgando XBRI/Sunset:", purgeErr);
    }

    const { data, error } = await supabaseAuthed
      .from("products")
      .select("*")
      .not("brand", "ilike", "%xbri%")
      .not("brand", "ilike", "%sunset%")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).filter((row) => !isBlockedProduct(row));
  });

export const upsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase: supabaseAuthed, userId } = context;
    await assertAdmin(supabaseAuthed, userId);
    const { id, ...rest } = data;
    if (isBlockedProduct(rest)) {
      throw new Error("La línea XBRI / Sunset fue retirada definitivamente del catálogo.");
    }
    if (id) {
      const { error } = await supabaseAuthed.from("products").update(rest).eq("id", id);
      if (error) throw new Error(error.message);
      invalidatePublicProductsCache();
      return { id };
    }
    const { data: created, error } = await supabaseAuthed
      .from("products")
      .insert(rest as never)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    invalidatePublicProductsCache();
    return created;
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase: supabaseAuthed, userId } = context;
    await assertAdmin(supabaseAuthed, userId);
    const { error } = await supabaseAuthed.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    invalidatePublicProductsCache();
    return { ok: true };
  });

function extractModelFamily(model: string): string {
  const cleaned = model
    .replace(/\b(?:LT|LTR|SUV|AT|A\/T|MT|M\/T)?\s*\d{2,3}(?:\/\d{2,3})?[A-Z]\b/gi, "")
    .replace(/\b\d{1,2}PR\b/gi, "")
    .replace(/\b(?:LT|LTR)\b/gi, "")
    .replace(/\b\d{2,3}(?:\.\d{1,2})?\/\d{2,3}(?:\.\d{1,2})?R\d{2}[A-Z]*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 3 ? cleaned : model.trim();
}

const applyCatalogSchema = z.object({
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120),
  keyword: z.string().trim().max(100).optional(),
  catalog_url: z.string().max(2000).nullable(),
});

export const applyModelBatchAssetsSchema = z.object({
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120),
  keyword: z.string().trim().max(100).optional(),
  catalog_url: z.string().max(2000).nullable().optional(),
  apply_catalog: z.boolean().optional(),
  image_url: z.string().nullable().optional(),
  apply_image: z.boolean().optional(),
  description: z.string().nullable().optional(),
  apply_description: z.boolean().optional(),
});

/** Copia foto, descripción y/o catálogo PDF a todas las medidas del mismo modelo/familia (ej: todos los DS2). */
export const applyModelBatchAssets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => applyModelBatchAssetsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase: supabaseAuthed, userId } = context;
    await assertAdmin(supabaseAuthed, userId);
    const exact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
    
    const rawPattern = data.keyword?.trim() || extractModelFamily(data.model);
    // Normaliza acrónimos con o sin barra (HT <-> H/T, AT <-> A/T, MT <-> M/T, TA <-> T/A, RT <-> R/T)
    const normalizedPattern = exact(rawPattern)
      .replace(/\bH(?:\/|\\\/)?T\b/gi, "H%T")
      .replace(/\bA(?:\/|\\\/)?T\b/gi, "A%T")
      .replace(/\bM(?:\/|\\\/)?T\b/gi, "M%T")
      .replace(/\bT(?:\/|\\\/)?A\b/gi, "T%A")
      .replace(/\bR(?:\/|\\\/)?T\b/gi, "R%T");

    const updatePayload: Record<string, any> = {};
    if (data.apply_catalog) updatePayload.catalog_url = data.catalog_url ?? null;
    if (data.apply_image) updatePayload.image_url = data.image_url ?? null;
    if (data.apply_description) updatePayload.description = data.description ?? null;

    if (Object.keys(updatePayload).length === 0) {
      return { count: 0, matchedPattern: rawPattern };
    }

    let query = supabaseAuthed
      .from("products")
      .update(updatePayload as never)
      .ilike("brand", exact(data.brand));

    if (normalizedPattern.length >= 2) {
      query = query.ilike("model", `%${normalizedPattern}%`);
    } else {
      query = query.ilike("model", exact(data.model));
    }

    const { data: updated, error } = await query.select("id");
    if (error) throw new Error(error.message);
    invalidatePublicProductsCache();
    return { count: updated?.length ?? 0, matchedPattern: rawPattern };
  });

/** Copia el mismo catálogo PDF a todas las medidas de una marca + modelo/familia (ej: FORZA HT y FORZA H/T). */
export const applyCatalogToModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => applyCatalogSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase: supabaseAuthed, userId } = context;
    await assertAdmin(supabaseAuthed, userId);
    const exact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
    
    const rawPattern = data.keyword?.trim() || extractModelFamily(data.model);
    const normalizedPattern = exact(rawPattern)
      .replace(/\bH(?:\/|\\\/)?T\b/gi, "H%T")
      .replace(/\bA(?:\/|\\\/)?T\b/gi, "A%T")
      .replace(/\bM(?:\/|\\\/)?T\b/gi, "M%T")
      .replace(/\bT(?:\/|\\\/)?A\b/gi, "T%A")
      .replace(/\bR(?:\/|\\\/)?T\b/gi, "R%T");

    let query = supabaseAuthed
      .from("products")
      .update({ catalog_url: data.catalog_url } as never)
      .ilike("brand", exact(data.brand));

    if (normalizedPattern.length >= 2) {
      query = query.ilike("model", `%${normalizedPattern}%`);
    } else {
      query = query.ilike("model", exact(data.model));
    }

    const { data: updated, error } = await query.select("id");
    if (error) throw new Error(error.message);
    invalidatePublicProductsCache();
    return { count: updated?.length ?? 0, matchedPattern: rawPattern };
  });


export const checkIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    return { isAdmin: !!data, userId };
  });

export const clearPublicCatalogCache = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase: supabaseAuthed, userId } = context;
    await assertAdmin(supabaseAuthed, userId);
    invalidatePublicProductsCache();
    return { ok: true };
  });
