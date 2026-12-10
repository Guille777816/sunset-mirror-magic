import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { supabase } from "@/integrations/supabase/client";
import { productIdSchema, productSchema } from "@/lib/products.schema";
import { assertAdmin } from "@/lib/products.server";
import {
  type SiblingImageLookup,
} from "@/lib/product-image-resolver";
import { isBlockedProduct } from "@/lib/blocked-brands";
import {
  normalizePublicProductRows,
  PUBLIC_PRODUCT_COLS,
  PUBLIC_PRODUCT_COLS_NO_IMG,
} from "@/lib/products.catalog";

// Cache en memoria a nivel de Worker/Servidor para evitar consultas repetidas a Supabase
let cachedPublicProducts: any[] | null = null;
let cachedPublicProductsTime = 0;
let cachedHomeProducts: any[] | null = null;
let cachedHomeProductsTime = 0;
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
  cachedHomeProducts = null;
  cachedHomeProductsTime = 0;
  cachedSiblingImageLookup = null;
  cachedCatalogByModel = null;
}

/**
 * Carga liviana para SSR de portada (~130 productos destacados, ofertas económicas y muestra por categoría).
 * Mantiene el HTML SSR liviano y el uso de CPU/RAM del Cloudflare Worker mínimo (evita Error 1102).
 * El catálogo completo de 10.000+ cubiertas se hidrata en el navegador directamente desde Supabase.
 */
export const listHomeProducts = createServerFn({ method: "GET" }).handler(async () => {
  const now = Date.now();
  if (cachedHomeProducts && now - cachedHomeProductsTime < CACHE_TTL_MS) {
    return cachedHomeProducts;
  }

  try {
    const base = () =>
      supabase
        .from("products")
        .select(PUBLIC_PRODUCT_COLS)
        .eq("is_active", true)
        .not("brand", "ilike", "%xbri%")
        .not("brand", "ilike", "%sunset%")
        .or("image_url.is.null,image_url.not.like.data:*");

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Supabase home products query timed out")), 12000)
    );

    const [featuredRes, econRes, autosRes, pickupsRes, trucksRes] = await (Promise.race([
      Promise.all([
        base()
          .or("is_featured.eq.true,free_shipping.eq.true")
          .order("is_featured", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(36),
        base()
          .gt("price_ars", 50000)
          .lte("price_ars", 260000)
          .order("price_ars", { ascending: true })
          .limit(40),
        base()
          .eq("category", "autos")
          .order("is_featured", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(20),
        base()
          .in("category", ["camionetas", "suv"])
          .order("is_featured", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(30),
        base()
          .eq("category", "camiones")
          .order("is_featured", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(18),
      ]),
      timeoutPromise,
    ]) as any);

    const combined = [
      ...(featuredRes?.data ?? []),
      ...(econRes?.data ?? []),
      ...(autosRes?.data ?? []),
      ...(pickupsRes?.data ?? []),
      ...(trucksRes?.data ?? []),
    ];

    const { products } = normalizePublicProductRows(combined);
    cachedHomeProducts = products;
    cachedHomeProductsTime = Date.now();
    return products;
  } catch (err) {
    console.error("[listHomeProducts] Error fetching home showcase:", err);
    if (cachedHomeProducts && cachedHomeProducts.length > 0) {
      return cachedHomeProducts;
    }
    return [];
  }
});

export const listPublicProducts = createServerFn({ method: "GET" }).handler(async () => {
  const now = Date.now();
  if (cachedPublicProducts && now - cachedPublicProductsTime < CACHE_TTL_MS) {
    return cachedPublicProducts;
  }

  try {
    // Evitamos siempre traer blobs base64 (data:...) de image_url que saturaban RAM/CPU del Worker.
    const normalQuery = supabase
      .from("products")
      .select(PUBLIC_PRODUCT_COLS)
      .eq("is_active", true)
      .not("brand", "ilike", "%xbri%")
      .not("brand", "ilike", "%sunset%")
      .or("image_url.is.null,image_url.not.like.data:*")
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false });

    const inlineImageRowsQuery = supabase
      .from("products")
      .select(PUBLIC_PRODUCT_COLS_NO_IMG)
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

    const { products: enrichedProducts, lookup, catalogMap } = normalizePublicProductRows([
      ...(normalRes?.data ?? []),
      ...(inlineRes?.data ?? []),
    ]);

    cachedPublicProducts = enrichedProducts;
    cachedPublicProductsTime = Date.now();
    cachedSiblingImageLookup = lookup;
    cachedCatalogByModel = catalogMap;
    return enrichedProducts;
  } catch (err) {
    console.error("[listPublicProducts] Error fetching from Supabase:", err);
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
      .select("id,slug,brand,model,size,category,categories,price_ars,stock,image_url,vehicle_tag,catalog_url,is_active,is_featured,free_shipping,created_at,updated_at")
      .not("brand", "ilike", "%xbri%")
      .not("brand", "ilike", "%sunset%")
      .or("image_url.is.null,image_url.not.like.data:*")
      .order("created_at", { ascending: false })
      .limit(5000);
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
      const updatePayload: Record<string, any> = { ...rest };
      // Nunca sobrescribir un data:image real con la URL proxy interna del listado
      if (typeof updatePayload.image_url === "string" && updatePayload.image_url.startsWith("/api/public/product-img/")) {
        delete updatePayload.image_url;
      }
      const { error } = await supabaseAuthed.from("products").update(updatePayload).eq("id", id);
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
