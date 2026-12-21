import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { supabase } from "@/integrations/supabase/client";
import { sanitizePublicSettings } from "@/lib/blocked-brands";

export type Branch = {
  id: string;
  name: string;
  label?: string;
  address: string;
  hours: string;
  phone?: string;
  image_url: string;
  maps_url?: string;
  is_main?: boolean;
};

export function parseBranches(categoryImages?: Record<string, any> | null): Branch[] {
  if (!categoryImages) return [];
  if (categoryImages.branches_data) {
    try {
      const parsed = typeof categoryImages.branches_data === "string"
        ? JSON.parse(categoryImages.branches_data)
        : categoryImages.branches_data;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore
    }
  }
  if (Array.isArray(categoryImages.branches) && categoryImages.branches.length > 0) {
    return categoryImages.branches;
  }
  return [];
}

// Pública: usada por el sitio. Lee de una vista de DB que ya excluye
// datos bancarios y CUIT a nivel de base de datos (no solo en el código),
// así que funciona con la key pública, sin necesitar la service role key.
export type PublicSettings = {
  id: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  business_name: string;
  instagram: string;
  facebook: string;
  hours: string;
  business_hours?: string;
  hero_eyebrow: string;
  hero_title: string;
  hero_subtitle: string;
  hero_description: string;
  promo_banner: string;
  logo_url: string;
  hero_image_url: string;
  category_images: Record<string, string>;
  rate_usd: number;
  rate_brl: number;
  rate_pyg: number;
  updated_at: string;
} | null;

let cachedPublicSettings: PublicSettings | undefined;
let cachedPublicSettingsTime = 0;
const SETTINGS_CACHE_TTL_MS = 5 * 60 * 1000;

function stripInlineBase64ForPublic(settings: PublicSettings): PublicSettings {
  if (!settings || typeof settings !== "object") return settings;
  const next: Record<string, any> = { ...settings };
  if (typeof next.logo_url === "string" && next.logo_url.startsWith("data:") && next.logo_url.length > 8000) {
    next.logo_url = "";
  }
  if (typeof next.hero_image_url === "string" && next.hero_image_url.startsWith("data:") && next.hero_image_url.length > 8000) {
    next.hero_image_url = "";
  }
  if (next.category_images && typeof next.category_images === "object") {
    const lightImages: Record<string, any> = {};
    for (const [k, v] of Object.entries(next.category_images)) {
      // Nunca exponer configuración privada del portal mayorista en settings públicos
      if (k === "wholesale_config") continue;
      // Evitamos inyectar 600+ KB de logos base64 en SSR (ya existen como archivos estáticos en /images/brands/ y /images/deposito-ezeiza.webp)
      if (typeof v === "string" && v.startsWith("data:")) continue;
      lightImages[k] = v;
    }
    next.category_images = lightImages;
  }
  return next as PublicSettings;
}

export const getSettings = createServerFn({ method: "GET" }).handler(async () => {
  const now = Date.now();
  if (cachedPublicSettings !== undefined && now - cachedPublicSettingsTime < SETTINGS_CACHE_TTL_MS) {
    return cachedPublicSettings;
  }
  // "site_settings_public" is a DB view (not in the auto-generated types yet),
  // so we cast the client here to keep the rest of the app's typing intact.
  const { data, error } = await (supabase as any)
    .from("site_settings_public")
    .select("*")
    .eq("id", "main")
    .maybeSingle();
  if (error) throw new Error(error.message);
  const cleaned = stripInlineBase64ForPublic(sanitizePublicSettings(data as PublicSettings));
  cachedPublicSettings = cleaned;
  cachedPublicSettingsTime = Date.now();
  return cleaned;
});

// Admin: incluye datos bancarios para edición en el panel.
export const getAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: role } = await supabase
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    if (!role) throw new Error("No autorizado");
    const { data, error } = await supabase
      .from("site_settings").select("*").eq("id", "main").maybeSingle();
    if (error) throw new Error(error.message);
    const cleaned = sanitizePublicSettings(data as any);
    if (
      data &&
      cleaned &&
      (data.hero_title !== cleaned.hero_title ||
        data.hero_subtitle !== cleaned.hero_subtitle ||
        data.hero_description !== cleaned.hero_description ||
        data.hero_image_url !== cleaned.hero_image_url)
    ) {
      await supabase
        .from("site_settings")
        .update({
          hero_title: cleaned.hero_title,
          hero_subtitle: cleaned.hero_subtitle,
          hero_description: cleaned.hero_description,
          hero_image_url: cleaned.hero_image_url,
          updated_at: new Date().toISOString(),
        } as never)
        .eq("id", "main");
    }
    return cleaned;
  });

const settingsSchema = z.object({
  phone: z.string().min(1).max(80),
  whatsapp: z.string().min(1).max(40),
  email: z.string().email().max(200),
  address: z.string().min(1).max(300),
  business_name: z.string().max(150).default(""),
  cuit: z.string().max(40).default(""),
  instagram: z.string().max(200).default(""),
  facebook: z.string().max(200).default(""),
  hours: z.string().max(200).default(""),
  business_hours: z.string().max(200).optional(),
  hero_eyebrow: z.string().max(120),
  hero_title: z.string().max(120),
  hero_subtitle: z.string().max(160),
  hero_description: z.string().max(600),
  promo_banner: z.string().max(300),
  logo_url: z.string().max(2000000).default(""),
  hero_image_url: z.string().max(2000000).default(""),
  category_images: z.record(z.string(), z.string().max(3000000)).default({}),
  bank_name: z.string().max(120).default(""),
  bank_holder: z.string().max(150).default(""),
  bank_cbu: z.string().max(60).default(""),
  bank_alias: z.string().max(60).default(""),
  bank_extra: z.string().max(400).default(""),
  rate_usd: z.number().min(0).default(1450),
  rate_brl: z.number().min(0).default(279),
  rate_pyg: z.number().min(0).default(5.5),
});

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => settingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("No autorizado");
    const payload: Record<string, any> = { ...data };
    if (payload.business_hours && !payload.hours) {
      payload.hours = payload.business_hours;
    }
    delete payload.business_hours;

    // Descongestiona site_settings si tiene fotos de vehículos base64 acumuladas (10+ MB)
    if (payload.category_images && typeof payload.category_images === "object") {
      const cleanCatImages: Record<string, string> = {};
      const vehicleMigrationUpdates: Promise<any>[] = [];

      for (const [k, v] of Object.entries(payload.category_images)) {
        if (typeof v === "string" && k.startsWith("vehicle:")) {
          const prodId = k.replace("vehicle:", "").trim();
          if (prodId && v.startsWith("data:")) {
            // Migrar la foto directo a la fila del producto en products
            vehicleMigrationUpdates.push(
              supabase.from("products").update({ vehicle_image_url: v }).eq("id", prodId)
            );
            continue; // Eliminar de category_images para evitar timeouts futuros
          }
        }
        if (typeof v === "string" && k.startsWith("vehicle_label:")) {
          const prodId = k.replace("vehicle_label:", "").trim();
          if (prodId) {
            vehicleMigrationUpdates.push(
              supabase.from("products").update({ vehicle_tag: v.trim() }).eq("id", prodId)
            );
            continue;
          }
        }
        cleanCatImages[k] = v as string;
      }

      if (vehicleMigrationUpdates.length > 0) {
        // Ejecutar migraciones en lotes de 10 para no saturar conexiones
        for (let i = 0; i < vehicleMigrationUpdates.length; i += 10) {
          await Promise.allSettled(vehicleMigrationUpdates.slice(i, i + 10));
        }
      }
      payload.category_images = cleanCatImages;
    }

    const { error } = await supabase
      .from("site_settings")
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq("id", "main");
    if (error) throw new Error(error.message);
    cachedPublicSettings = undefined;
    cachedPublicSettingsTime = 0;
    return { ok: true };
  });

const productIdentifiersSchema = z.object({
  product_id: z.string().uuid(),
  sku: z.string().max(64).nullable().optional(),
  gtin: z.string().max(32).nullable().optional(),
  mpn: z.string().max(70).nullable().optional(),
});

/**
 * Guarda SKU personalizado, código de barras EAN/GTIN y MPN de un producto puntual
 * en `site_settings.category_images` sin requerir alteraciones DDL en `products`.
 */
export const saveProductIdentifiers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productIdentifiersSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("No autorizado");

    const { data: existing, error: fetchErr } = await supabase
      .from("site_settings")
      .select("category_images")
      .eq("id", "main")
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);

    const nextImages: Record<string, string> = {
      ...(((existing as any)?.category_images as Record<string, string>) || {}),
    };

    const setOrDelete = (key: string, val?: string | null) => {
      const cleaned = typeof val === "string" ? val.trim() : "";
      if (cleaned) {
        nextImages[key] = cleaned;
      } else {
        delete nextImages[key];
      }
    };

    const rawCleanSku = data.sku ? data.sku.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, "") : "";
    const cleanSku = rawCleanSku && !/^NUEVO$|[-_]NUEVO$/i.test(rawCleanSku) ? rawCleanSku : "";
    const cleanGtin = data.gtin ? data.gtin.replace(/\D/g, "").slice(0, 14) : "";
    const cleanMpn = data.mpn ? data.mpn.trim().toUpperCase().slice(0, 70) : "";

    setOrDelete(`sku:${data.product_id}`, cleanSku);
    setOrDelete(`gtin:${data.product_id}`, cleanGtin);
    setOrDelete(`mpn:${data.product_id}`, cleanMpn);

    const { error } = await supabase
      .from("site_settings")
      .update({
        category_images: nextImages as any,
        updated_at: new Date().toISOString(),
      })
      .eq("id", "main");
    if (error) throw new Error(error.message);

    cachedPublicSettings = undefined;
    cachedPublicSettingsTime = 0;
    return { ok: true, sku: cleanSku || null, gtin: cleanGtin || null, mpn: cleanMpn || null };
  });
