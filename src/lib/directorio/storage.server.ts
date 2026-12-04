import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { DEFAULT_LE_RADIAL_SETTINGS } from "./brand-profile";
import type { DirectorioState } from "./types";

const SETTINGS_STATE_KEY = "__leradial_directorio_state_v1";

function getSupabaseEnv() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    "https://zentoxxhovjnqytrngrr.supabase.co";
  const anonKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplbnRveHhob3ZqbnF5dHJuZ3JyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMTU0NTksImV4cCI6MjEwNjU5MTQ1OX0.cVLFCOGmtv1Ra6V8mdZ84eLM3VvlHqneMpmtdBqgcP8";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, anonKey, serviceKey };
}

export function createEmptyLeRadialDirectorioState(): DirectorioState {
  return {
    version: 1,
    company: "leradial",
    updatedAt: new Date().toISOString(),
    settings: { ...DEFAULT_LE_RADIAL_SETTINGS },
    posts: [],
    messages: [
      {
        id: "lr-welcome-1",
        role: "assistant",
        agentId: "ceo",
        agentName: "Martín · Director Comercial (CEO)",
        channel: "web",
        createdAt: new Date().toISOString(),
        content:
          "¡Hola! Soy Martín, Director Comercial de tu equipo de 8 agentes de Le Radial 🛞🚀.\n\nEstamos conectados en vivo a tus 7.811 cubiertas. Tocá «Armar toda la semana» o pedime medidas/marcas puntuales (ej. 4x4, camiones, 205/55R16) y te dejamos los 7 días listos con placas luminosas de showroom, 15% OFF transferencia, 6 cuotas fijas, hashtags y guiones de Reels 100% sin salir en cámara.",
      },
    ],
  };
}

export async function loadLeRadialDirectorioStateServer(): Promise<DirectorioState> {
  const { url, anonKey } = getSupabaseEnv();
  try {
    const client = createClient<Database>(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    });
    const { data } = await client
      .from("site_settings")
      .select("category_images")
      .eq("id", "main")
      .maybeSingle();

    const bag = (data as any)?.category_images;
    const raw = bag && typeof bag === "object" ? bag[SETTINGS_STATE_KEY] : null;
    if (!raw || raw.company !== "leradial") {
      return createEmptyLeRadialDirectorioState();
    }
    return {
      version: 1,
      company: "leradial",
      updatedAt: raw.updatedAt || new Date().toISOString(),
      settings: { ...DEFAULT_LE_RADIAL_SETTINGS, ...(raw.settings || {}) },
      posts: Array.isArray(raw.posts) ? raw.posts : [],
      messages:
        Array.isArray(raw.messages) && raw.messages.length > 0
          ? raw.messages
          : createEmptyLeRadialDirectorioState().messages,
    };
  } catch {
    return createEmptyLeRadialDirectorioState();
  }
}

export async function saveLeRadialDirectorioStateServer(
  state: DirectorioState,
  userAccessToken?: string | null,
): Promise<{ saved: boolean; error?: string }> {
  const { url, anonKey, serviceKey } = getSupabaseEnv();
  const keyToUse = serviceKey || anonKey;
  if (!serviceKey && !userAccessToken) {
    return { saved: false, error: "Guardado solo local (sin sesión admin activa en servidor)." };
  }

  try {
    const client = createClient<Database>(url, keyToUse, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
      global:
        !serviceKey && userAccessToken
          ? { headers: { Authorization: `Bearer ${userAccessToken}` } }
          : undefined,
    });

    const { data: currentRow } = await client
      .from("site_settings")
      .select("category_images")
      .eq("id", "main")
      .maybeSingle();

    const existingBag =
      (currentRow as any)?.category_images && typeof (currentRow as any).category_images === "object"
        ? { ...(currentRow as any).category_images }
        : {};

    const compactState: DirectorioState = {
      ...state,
      version: 1,
      company: "leradial",
      updatedAt: new Date().toISOString(),
      // Strip any oversized base64 strings before saving to site_settings JSONB
      posts: state.posts.map((p) => ({
        ...p,
        productImageUrl:
          p.productImageUrl && p.productImageUrl.startsWith("data:") && p.productImageUrl.length > 50000
            ? "/images/continental-premiumcontact-7.webp"
            : p.productImageUrl,
        vehicleImageUrl:
          p.vehicleImageUrl && p.vehicleImageUrl.startsWith("data:") && p.vehicleImageUrl.length > 50000
            ? "/images/vehicles/suv-highway.webp"
            : p.vehicleImageUrl,
      })),
      messages: state.messages.slice(-30),
    };

    existingBag[SETTINGS_STATE_KEY] = compactState;

    const { error } = await client
      .from("site_settings")
      .update({ category_images: existingBag } as never)
      .eq("id", "main");

    if (error) return { saved: false, error: error.message };
    return { saved: true };
  } catch (e: any) {
    return { saved: false, error: e?.message || "Error guardando estado en Supabase" };
  }
}
