import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import {
  DEFAULT_WHOLESALE_NOTE,
  DEFAULT_WHOLESALE_PASSWORD,
  DEFAULT_WHOLESALE_TIERS,
  WHOLESALE_STORAGE_KEY,
  normalizeWholesaleTiers,
  type WholesalePublicConfig,
  type WholesaleStoredConfig,
} from "@/lib/wholesale";

async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toUpperCase();
  const data = new TextEncoder().encode(`leradial-wholesale::${normalized}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function parseStoredConfig(rawCategoryImages: any): Partial<WholesaleStoredConfig> | null {
  if (!rawCategoryImages || typeof rawCategoryImages !== "object") return null;
  const raw = rawCategoryImages[WHOLESALE_STORAGE_KEY];
  if (!raw) return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (parsed && typeof parsed === "object") {
      return parsed as Partial<WholesaleStoredConfig>;
    }
  } catch {
    // ignore malformed json
  }
  return null;
}

async function resolveEffectiveConfig(): Promise<{
  passwordHash: string;
  hasCustomPassword: boolean;
  publicConfig: WholesalePublicConfig;
}> {
  let stored: Partial<WholesaleStoredConfig> | null = null;
  let whatsapp = "5491123951455";

  try {
    const { data } = await (supabase as any)
      .from("site_settings_public")
      .select("category_images, whatsapp")
      .eq("id", "main")
      .maybeSingle();

    if (data?.whatsapp) {
      whatsapp = String(data.whatsapp).replace(/\D/g, "") || whatsapp;
    }
    stored = parseStoredConfig(data?.category_images);
  } catch (err) {
    console.warn("[wholesale] Fallback to default config:", err);
  }

  const defaultHash = await sha256Hex(DEFAULT_WHOLESALE_PASSWORD);
  const passwordHash =
    typeof stored?.passwordHash === "string" && stored.passwordHash.length === 64
      ? stored.passwordHash
      : defaultHash;

  return {
    passwordHash,
    hasCustomPassword: passwordHash !== defaultHash,
    publicConfig: {
      tiers: normalizeWholesaleTiers(stored?.tiers),
      note:
        typeof stored?.note === "string" && stored.note.trim().length > 0
          ? stored.note.trim()
          : DEFAULT_WHOLESALE_NOTE,
      whatsapp,
      updatedAt: stored?.updatedAt,
    },
  };
}

const verifySchema = z.object({
  password: z.string().trim().min(1, "Ingresá la contraseña").max(80),
});

export const verifyWholesaleAccess = createServerFn({ method: "POST" })
  .validator((input: unknown) => verifySchema.parse(input))
  .handler(async ({ data }) => {
    const effective = await resolveEffectiveConfig();
    const submittedHash = await sha256Hex(data.password);

    if (submittedHash !== effective.passwordHash) {
      return {
        ok: false as const,
        error: "Contraseña incorrecta. Verificá los datos o solicitá tu clave por WhatsApp.",
      };
    }

    return {
      ok: true as const,
      config: effective.publicConfig,
    };
  });

export const getWholesaleAdminConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase: authSb, userId } = context;
    const { data: role } = await authSb
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("No autorizado");

    const { data, error } = await authSb
      .from("site_settings")
      .select("category_images, whatsapp")
      .eq("id", "main")
      .maybeSingle();
    if (error) throw new Error(error.message);

    const stored = parseStoredConfig(data?.category_images);
    const defaultHash = await sha256Hex(DEFAULT_WHOLESALE_PASSWORD);
    const hasCustomPassword =
      typeof stored?.passwordHash === "string" &&
      stored.passwordHash.length === 64 &&
      stored.passwordHash !== defaultHash;

    return {
      tiers: normalizeWholesaleTiers(stored?.tiers),
      note:
        typeof stored?.note === "string" && stored.note.trim().length > 0
          ? stored.note.trim()
          : DEFAULT_WHOLESALE_NOTE,
      hasCustomPassword,
      defaultPasswordHint: DEFAULT_WHOLESALE_PASSWORD,
      whatsapp: data?.whatsapp || "5491123951455",
      updatedAt: stored?.updatedAt || null,
    };
  });

const saveConfigSchema = z.object({
  discounts: z.tuple([
    z.number().min(0).max(60),
    z.number().min(0).max(60),
    z.number().min(0).max(60),
    z.number().min(0).max(60),
  ]),
  note: z.string().trim().max(500).default(DEFAULT_WHOLESALE_NOTE),
  newPassword: z.string().trim().max(80).optional().default(""),
  resetDefaultPassword: z.boolean().optional().default(false),
});

export const saveWholesaleAdminConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => saveConfigSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase: authSb, userId } = context;
    const { data: role } = await authSb
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("No autorizado");

    const { data: current, error: fetchErr } = await authSb
      .from("site_settings")
      .select("category_images")
      .eq("id", "main")
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);

    const existingImages: Record<string, any> =
      current?.category_images && typeof current.category_images === "object"
        ? { ...(current.category_images as Record<string, any>) }
        : {};

    const prevStored = parseStoredConfig(existingImages);
    let nextHash = prevStored?.passwordHash || (await sha256Hex(DEFAULT_WHOLESALE_PASSWORD));

    if (data.resetDefaultPassword) {
      nextHash = await sha256Hex(DEFAULT_WHOLESALE_PASSWORD);
    } else if (data.newPassword && data.newPassword.trim().length >= 4) {
      nextHash = await sha256Hex(data.newPassword);
    } else if (data.newPassword && data.newPassword.trim().length > 0 && data.newPassword.trim().length < 4) {
      throw new Error("La contraseña debe tener al menos 4 caracteres.");
    }

    const nextTiers = DEFAULT_WHOLESALE_TIERS.map((def, i) => ({
      ...def,
      discountPct: Math.round(data.discounts[i] * 10) / 10,
    }));

    const storedPayload: WholesaleStoredConfig = {
      passwordHash: nextHash,
      tiers: nextTiers,
      note: data.note || DEFAULT_WHOLESALE_NOTE,
      updatedAt: new Date().toISOString(),
    };

    existingImages[WHOLESALE_STORAGE_KEY] = JSON.stringify(storedPayload);

    const { error: updErr } = await authSb
      .from("site_settings")
      .update({
        category_images: existingImages,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", "main");
    if (updErr) throw new Error(updErr.message);

    return {
      ok: true,
      tiers: nextTiers,
      updatedAt: storedPayload.updatedAt,
    };
  });
