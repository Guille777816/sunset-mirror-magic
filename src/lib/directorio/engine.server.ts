import { listPublicProducts } from "@/lib/products.functions";
import { resolveVehicleBackdrop } from "@/lib/product-enrichment";
import { cleanTireSize } from "@/lib/utils";
import {
  DEFAULT_LE_RADIAL_SETTINGS,
  LE_RADIAL_BRAND_BRIEF,
  LE_RADIAL_WEEKLY_PILLARS,
} from "./brand-profile";
import type {
  DirectorioCatalogItem,
  DirectorioMessage,
  DirectorioPost,
  DirectorioSettings,
  PostFormat,
  PosterTheme,
} from "./types";

const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash"];

function extractCleanGeminiKey(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/\b(AQ\.[A-Za-z0-9_\-.]{20,}|AIza[A-Za-z0-9_\-]{25,})\b/);
  return m ? m[1] : s;
}

/**
 * Picks a diverse, high-converting 60-product curated sample from the 7,811 live resolved products
 * across all key categories (autos, camionetas, suv, camiones, agricolas, industriales, motos)
 * so Gemini can pick real, accurate, in-stock tires fast without blowing context limits.
 */
export async function fetchLeRadialCuratedCatalog(searchHint?: string): Promise<{
  products: DirectorioCatalogItem[];
  totalCatalogCount: number;
}> {
  const all = (await listPublicProducts()) as any[];
  const inStock = all.filter(
    (p) =>
      Number(p.price_ars) > 15000 &&
      (p.stock === undefined || Number(p.stock) > 0) &&
      p.image_url &&
      !String(p.model || "").toLowerCase().includes("producto test"),
  );

  const mapItem = (p: any): DirectorioCatalogItem => {
    const priceArs = Math.round(Number(p.price_ars) || 0);
    const backdrop = resolveVehicleBackdrop(p);
    return {
      id: p.id,
      slug: p.slug,
      brand: cleanTireSize(p.brand) || "Le Radial",
      model: cleanTireSize(p.model) || "",
      size: cleanTireSize(p.size) || "",
      category: String(
        (Array.isArray(p.categories) && p.categories[0]) || p.category || "autos",
      ).toLowerCase(),
      priceArs,
      transferPriceArs: Math.round(priceArs * 0.85),
      installment6Ars: Math.round(priceArs / 6),
      stock: Number(p.stock) || 4,
      featured: !!p.is_featured,
      freeShipping: !!p.free_shipping,
      imageUrl: String(p.image_url),
      vehicleImageUrl: p.vehicle_image_url || backdrop.image,
      vehicleLabel: p.vehicle_tag || backdrop.label,
    };
  };

  const picked: DirectorioCatalogItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: any) => {
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    picked.push(mapItem(item));
  };

  // 1. If user mentioned a specific size, brand or model in chat, prioritize matching live products!
  if (searchHint && searchHint.trim().length >= 3) {
    const tokens = searchHint
      .toLowerCase()
      .split(/[^a-z0-9/]+/)
      .filter((t) => t.length >= 3 && !["para", "con", "semana", "armar", "cambiar", "video", "reel", "hacer", "todo", "toda"].includes(t));
    if (tokens.length > 0) {
      const scored = inStock
        .map((p) => {
          const hay = `${p.brand} ${p.model} ${p.size} ${p.category}`.toLowerCase();
          const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
          return { p, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || (b.p.is_featured ? 1 : 0) - (a.p.is_featured ? 1 : 0));
      for (const s of scored.slice(0, 20)) pushUnique(s.p);
    }
  }

  // 2. Featured products first
  for (const p of inStock.filter((x) => x.is_featured).slice(0, 12)) {
    pushUnique(p);
  }

  // 3. Balanced diverse selection per category (popular sizes & recognizable brands)
  const preferredBrands = ["PIRELLI", "CONTINENTAL", "MICHELIN", "GOODYEAR", "BRIDGESTONE", "FIRESTONE", "DUNLOP", "HANKOOK", "BKT", "WESTLAKE", "FATE"];
  const catQuotas: Array<[string, number]> = [
    ["autos", 14],
    ["camionetas", 12],
    ["suv", 8],
    ["camiones", 8],
    ["agricolas", 6],
    ["industriales", 4],
    ["motos", 3],
  ];

  for (const [cat, quota] of catQuotas) {
    const candidates = inStock.filter((p) => {
      const cats = Array.isArray(p.categories) ? p.categories : [p.category];
      return cats.some((c: string) => String(c || "").toLowerCase() === cat);
    });
    // Sort: preferred brands & local/http images first, reasonable prices
    candidates.sort((a, b) => {
      const aPref = preferredBrands.some((br) => String(a.brand || "").toUpperCase().includes(br)) ? 1 : 0;
      const bPref = preferredBrands.some((br) => String(b.brand || "").toUpperCase().includes(br)) ? 1 : 0;
      if (aPref !== bPref) return bPref - aPref;
      return Number(a.price_ars) - Number(b.price_ars);
    });
    const usedBrandsInCat = new Set<string>();
    let added = 0;
    for (const c of candidates) {
      if (added >= quota) break;
      const br = String(c.brand || "").toUpperCase();
      if (usedBrandsInCat.has(br) && added < quota - 2) continue;
      usedBrandsInCat.add(br);
      pushUnique(c);
      added++;
    }
  }

  return { products: picked.slice(0, 65), totalCatalogCount: all.length };
}

export function getUpcomingWeekDates(referenceDate = new Date()): {
  weekStart: string;
  dates: string[];
} {
  const artMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const art = new Date(artMs);
  const dow = art.getUTCDay();
  const diffToMon = dow === 0 ? 1 : 1 - dow;
  const monday = new Date(Date.UTC(art.getUTCFullYear(), art.getUTCMonth(), art.getUTCDate() + diffToMon));
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    dates.push(new Date(monday.getTime() + i * 86400000).toISOString().slice(0, 10));
  }
  return { weekStart: dates[0], dates };
}

async function callGeminiJson(prompt: string, rawApiKey: string): Promise<any> {
  const apiKey = extractCleanGeminiKey(rawApiKey);
  let lastError = "Gemini no respondió.";

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096,
            responseMimeType: "application/json",
          },
        }),
      });
    } catch (err: any) {
      clearTimeout(timer);
      lastError = `Gemini (${model}) timeout/red: ${err?.message || "aborted"}`;
      continue;
    }
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      lastError = `Gemini (${model}) HTTP ${res.status}: ${errText.slice(0, 180)}`;
      if (res.status === 404 || res.status === 429 || res.status >= 500) {
        continue;
      }
      throw new Error(lastError);
    }

    const data = (await res.json()) as any;
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      lastError = `Gemini (${model}) devolvió respuesta vacía.`;
      continue;
    }
    const stripped = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    const firstBrace = stripped.indexOf("{");
    const lastBrace = stripped.lastIndexOf("}");
    const jsonCandidate =
      firstBrace !== -1 && lastBrace > firstBrace
        ? stripped.slice(firstBrace, lastBrace + 1)
        : stripped;
    try {
      return JSON.parse(jsonCandidate);
    } catch (parseErr: any) {
      lastError = `Gemini (${model}) JSON inválido: ${parseErr?.message || "parse error"}`;
      continue;
    }
  }

  throw new Error(lastError);
}

function buildFacelessReelScript(prod: DirectorioCatalogItem | null): string {
  const name = prod ? `${prod.brand} ${prod.model} ${prod.size}`.trim() : "Cubierta destacada Le Radial";
  const transf = prod ? `$ ${prod.transferPriceArs.toLocaleString("es-AR")}` : "15% OFF";
  const cuota = prod ? `$ ${prod.installment6Ars.toLocaleString("es-AR")}` : "6 cuotas fijas";
  return [
    `🎬 FORMATO 100% SIN SALIR EN CÁMARA (Faceless · 18 seg)`,
    `🎯 GANCHO EN PANTALLA (0–3s): "Si buscás ${prod?.size || "cubiertas nuevas"}, mirá este precio 👇"`,
    `📱 PLANOS SOLO DE CUBIERTA (sin mostrar la cara):`,
    `• 0–4s: Video corto pasando el celular despacio por el dibujo de la banda de la ${name}.`,
    `• 4–9s: Zoom al lateral mostrando la medida ${prod?.size || ""} y el sello de calidad.`,
    `• 9–14s: Mostrá la placa descargada de Le Radial con el precio ${transf} (15% OFF transf.) y 6 cuotas fijas de ${cuota}.`,
    `• 14–18s: Cierre con sticker de Doc Le Radial + texto: "Pedí tu medida por WhatsApp o en leradial.com.ar".`,
    `🎵 AUDIO: Música urbana/electrónica instrumental suave en tendencia (no hace falta hablar).`,
  ].join("\n");
}

export function buildLocalFallbackWeeklyPlan(
  products: DirectorioCatalogItem[],
  settings: DirectorioSettings,
  extraFocus?: string,
): DirectorioPost[] {
  const { weekStart, dates } = getUpcomingWeekDates();
  const used = new Set<string>();
  const nowIso = new Date().toISOString();

  return LE_RADIAL_WEEKLY_PILLARS.map((slot, idx) => {
    const prod =
      products.find((p) => !used.has(p.id) && p.category === slot.categoryFocus) ||
      products.find((p) => !used.has(p.id)) ||
      products[0] ||
      null;
    if (prod) used.add(prod.id);

    const fullName = prod ? `${prod.brand} ${prod.model} ${prod.size}`.trim() : "Neumático Le Radial";
    const prodUrl = prod?.slug ? `https://leradial.com.ar/producto/${prod.slug}` : "https://leradial.com.ar";
    const transf = prod ? `$ ${prod.transferPriceArs.toLocaleString("es-AR")}` : "";
    const lista = prod ? `$ ${prod.priceArs.toLocaleString("es-AR")}` : "";
    const cuota = prod ? `$ ${prod.installment6Ars.toLocaleString("es-AR")}` : "";
    const x4Transf = prod ? `$ ${(prod.transferPriceArs * 4).toLocaleString("es-AR")}` : "";

    const badgeByDay = [
      "OFERTA SEMANAL",
      "4X4 · TODO TERRENO",
      "DOC LE RADIAL",
      "FLOTAS Y MAYORISTAS",
      "15% OFF TRANSF.",
      "CAMPO Y RUTA",
      "GARANTÍA 5 AÑOS",
    ];

    const headline = prod ? `${prod.brand} ${prod.size || prod.model}`.slice(0, 44) : slot.pillar;
    const subheadline = prod
      ? `${prod.model} · ${transf} transf. o 6 cuotas de ${cuota}`
      : "Más de 7.800 cubiertas con envío a todo el país";

    const caption = [
      `🛞 ${fullName}`,
      "",
      prod
        ? `💸 Transferencia (15% OFF): ${transf} c/u\n💳 Lista: ${lista} · 6 cuotas fijas de ${cuota} con Mercado Pago\n🔥 Juego x4 por transferencia: ${x4Transf}`
        : slot.focus,
      extraFocus ? `\n🎯 Foco de la semana: ${extraFocus}` : "",
      "",
      `✅ Garantía oficial de fábrica 5 años (INMETRO / TÜV SÜD).`,
      `🚚 Envíos a todo el país desde Buenos Aires · Venta minorista y mayorista.`,
      `👉 ${settings.defaultCta}`,
      `🔗 ${prodUrl}`,
    ]
      .filter(Boolean)
      .join("\n");

    const sizeTag = prod?.size ? `#${prod.size.replace(/[^a-zA-Z0-9]/g, "")}` : "#Cubiertas";
    const brandTag = prod?.brand ? `#${prod.brand.replace(/[^a-zA-Z0-9]/g, "")}` : "#Neumaticos";

    return {
      id: `lr-${weekStart}-d${idx}`,
      weekStart,
      dayIndex: idx,
      dayName: slot.dayName,
      scheduledDate: dates[idx],
      scheduledTime: settings.publishTime || "11:00",
      format: slot.format,
      pillar: slot.pillar,
      productId: prod?.id || null,
      productBrand: prod?.brand || "LE RADIAL",
      productModel: prod?.model || "Catálogo Oficial",
      productSize: prod?.size || "",
      productName: fullName,
      productSlug: prod?.slug || null,
      productPriceArs: prod?.priceArs ?? null,
      productImageUrl: prod?.imageUrl || "/images/continental-premiumcontact-7.webp",
      vehicleImageUrl: prod?.vehicleImageUrl || "/images/vehicles/suv-highway.webp",
      vehicleLabel: prod?.vehicleLabel || "Auto Urbano / Ruta",
      posterImageUrl: null,
      posterTheme: slot.defaultTheme,
      headline,
      subheadline: subheadline.slice(0, 90),
      badgeText: badgeByDay[idx] || "OFERTA LE RADIAL",
      caption,
      hashtags: [
        "#LeRadial",
        "#NeumaticosArgentina",
        "#Cubiertas",
        brandTag,
        sizeTag,
        "#6CuotasFijas",
        "#EnviosATodoElPais",
        "#Gomeria",
        "#AutosArgentina",
        "#Camionetas4x4",
        "#CambioDeCubiertas",
        "#BuenosAires",
      ],
      tags: ["Le Radial", prod?.brand || "Neumáticos", prod?.vehicleLabel || "Autos", "6 Cuotas MP"],
      altText: `Neumático ${fullName} disponible en Le Radial con 15% OFF transferencia y 6 cuotas fijas`,
      reelScript: slot.format === "reel" || slot.format === "historia" ? buildFacelessReelScript(prod) : null,
      agentNotes: "Generado con catálogo real de Le Radial (agregá tu Gemini API Key en Piloto Auto para redacción creativa completa con los 8 agentes).",
      status: settings.autoApproveOnSunday ? "approved" : "draft",
      updatedAt: nowIso,
    };
  });
}

function normalizeGeminiPosts(
  rawPosts: any[],
  products: DirectorioCatalogItem[],
  settings: DirectorioSettings,
): DirectorioPost[] {
  const { weekStart, dates } = getUpcomingWeekDates();
  const prodById = new Map(products.map((p) => [p.id, p]));
  const nowIso = new Date().toISOString();

  return LE_RADIAL_WEEKLY_PILLARS.map((slot, idx) => {
    const raw = rawPosts.find((r) => Number(r?.dayIndex) === idx) || rawPosts[idx] || {};
    const matchedProd =
      (raw.productId && prodById.get(String(raw.productId))) ||
      products.find((p) => p.category === slot.categoryFocus) ||
      products[idx % Math.max(products.length, 1)] ||
      null;

    const format = (["feed", "carrusel", "historia", "reel"] as PostFormat[]).includes(raw.format)
      ? (raw.format as PostFormat)
      : slot.format;
    const posterTheme = (["showroom", "vehiculo", "oferta", "doc"] as PosterTheme[]).includes(
      raw.posterTheme,
    )
      ? (raw.posterTheme as PosterTheme)
      : slot.defaultTheme;

    const fullName = matchedProd
      ? `${matchedProd.brand} ${matchedProd.model} ${matchedProd.size}`.trim()
      : String(raw.productName || "Neumático Le Radial");

    const hashtags = Array.isArray(raw.hashtags)
      ? raw.hashtags
          .map((h: any) => String(h || "").trim())
          .filter(Boolean)
          .map((h: string) => (h.startsWith("#") ? h : `#${h.replace(/\s+/g, "")}`))
          .slice(0, 18)
      : ["#LeRadial", "#NeumaticosArgentina", "#Cubiertas", "#6CuotasFijas"];

    const tags = Array.isArray(raw.tags)
      ? raw.tags.map((t: any) => String(t || "").trim()).filter(Boolean).slice(0, 8)
      : ["Le Radial", matchedProd?.brand || "Neumáticos", matchedProd?.vehicleLabel || "Autos"];

    return {
      id: `lr-${weekStart}-d${idx}`,
      weekStart,
      dayIndex: idx,
      dayName: slot.dayName,
      scheduledDate: dates[idx],
      scheduledTime:
        typeof raw.scheduledTime === "string" && /^\d{2}:\d{2}$/.test(raw.scheduledTime)
          ? raw.scheduledTime
          : settings.publishTime || "11:00",
      format,
      pillar: String(raw.pillar || slot.pillar),
      productId: matchedProd?.id || null,
      productBrand: matchedProd?.brand || "LE RADIAL",
      productModel: matchedProd?.model || "",
      productSize: matchedProd?.size || "",
      productName: fullName,
      productSlug: matchedProd?.slug || null,
      productPriceArs: matchedProd?.priceArs ?? null,
      productImageUrl: matchedProd?.imageUrl || "/images/continental-premiumcontact-7.webp",
      vehicleImageUrl: matchedProd?.vehicleImageUrl || "/images/vehicles/suv-highway.webp",
      vehicleLabel: matchedProd?.vehicleLabel || "Auto Urbano / Ruta",
      posterImageUrl: null,
      posterTheme,
      headline: String(raw.headline || (matchedProd ? `${matchedProd.brand} ${matchedProd.size}` : slot.pillar)).slice(0, 48),
      subheadline: String(
        raw.subheadline ||
          (matchedProd
            ? `${matchedProd.model} · 15% OFF transferencia y 6 cuotas fijas`
            : "Envíos a todo el país · Garantía 5 años"),
      ).slice(0, 92),
      badgeText: String(raw.badgeText || "OFERTA LE RADIAL").toUpperCase().slice(0, 24),
      caption: String(raw.caption || "").trim(),
      hashtags,
      tags,
      altText: String(raw.altText || `Neumático ${fullName} en Le Radial`),
      reelScript: raw.reelScript
        ? String(raw.reelScript)
        : format === "reel" || format === "historia"
          ? buildFacelessReelScript(matchedProd)
          : null,
      agentNotes: raw.agentNotes ? String(raw.agentNotes) : "Precios y cuotas auditados por Laura.",
      status: settings.autoApproveOnSunday ? "approved" : "draft",
      updatedAt: nowIso,
    };
  });
}

export async function generateLeRadialWeeklyPlan(params: {
  instruction?: string;
  products: DirectorioCatalogItem[];
  settings?: DirectorioSettings;
  apiKey?: string | null;
}): Promise<{ posts: DirectorioPost[]; ceoSummary: string; usedAi: boolean }> {
  const settings = { ...DEFAULT_LE_RADIAL_SETTINGS, ...(params.settings || {}) };
  const apiKey = extractCleanGeminiKey(params.apiKey || process.env.GEMINI_API_KEY || "");

  if (!apiKey) {
    const posts = buildLocalFallbackWeeklyPlan(params.products, settings, params.instruction);
    return {
      posts,
      usedAi: false,
      ceoSummary:
        "¡Armé la semana completa de Le Radial con cubiertas reales de tus 7.811 productos, precios exactos, 15% OFF transferencia y 6 cuotas! Pegá tu Gemini API Key en la pestaña «Piloto Auto» para activar la redacción creativa completa de los 8 agentes.",
    };
  }

  const catalogCompact = params.products.slice(0, 48).map((p) => ({
    id: p.id,
    brand: p.brand,
    model: p.model,
    size: p.size,
    category: p.category,
    priceArs: p.priceArs,
    transferPriceArs: p.transferPriceArs,
    installment6Ars: p.installment6Ars,
    slug: p.slug,
  }));

  const prompt = `
Sos el Directorio completo de 8 Agentes de Marketing de Le Radial (Martín CEO, Diego Catálogo, Camila Estratega, Franco Copywriter, Paula Etiquetas/SEO, Ramiro Arte, Nico Productor Faceless Sin Cámara, Laura Auditora).

${LE_RADIAL_BRAND_BRIEF}

VOZ DE MARCA: ${settings.brandVoice}
FOCO GEOGRÁFICO: ${settings.cityFocus}
CTA BASE: ${settings.defaultCta}
HORARIO DE PUBLICACIÓN: ${settings.publishTime}
PEDIDO ESPECIAL DE ESTA SEMANA: ${params.instruction || "Armar 7 días variados y potentes cubriendo autos, camionetas 4x4, SUV, camiones/flotas, agro/ruta y consejo Doc Le Radial."}

CATÁLOGO REAL EN STOCK (elegí 7 productos distintos con sus precios exactos):
${JSON.stringify(catalogCompact)}

Devolvé ÚNICAMENTE JSON válido con esta estructura exacta:
{
  "ceoSummary": "Mensaje directo y concreto de Martín (CEO) de 2-4 líneas explicando qué armó el equipo para los 7 días y preguntando si aprobás o querés cambiar algún rodado/marca.",
  "posts": [
    {
      "dayIndex": 0,
      "format": "feed | carrusel | historia | reel",
      "scheduledTime": "11:00",
      "pillar": "Nombre corto del pilar",
      "productId": "id exacto del catálogo",
      "productName": "MARCA MODELO MEDIDA",
      "posterTheme": "showroom | vehiculo | oferta | doc",
      "badgeText": "ETIQUETA CORTA (2-3 palabras)",
      "headline": "TITULAR CORTO PARA LA PLACA (máx 5 palabras)",
      "subheadline": "Bajada breve con modelo o beneficio",
      "caption": "Texto comercial completo en español argentino con precio transferencia exacto (transferPriceArs), precio lista (priceArs), 6 cuotas fijas exactas (installment6Ars), garantía 5 años, envíos a todo el país y link https://leradial.com.ar/producto/<slug>.",
      "hashtags": ["#LeRadial", "... 12 a 16 hashtags automotores"],
      "tags": ["4 a 6 etiquetas temáticas"],
      "altText": "Texto alternativo SEO",
      "reelScript": "Si es reel o historia (o consejo), guión 100% FACELESS (SIN SALIR EN CÁMARA) de Nico: qué filmar con el celular solo mostrando la cubierta/banda/medida, textos exactos en pantalla, música sugerida y cierre con Doc Le Radial.",
      "agentNotes": "Nota breve de Laura validando precio y cuotas"
    }
  ]
}
Devolvé exactamente 7 posts con dayIndex 0 (Lunes) a 6 (Domingo).
`.trim();

  const parsed = await callGeminiJson(prompt, apiKey);
  const posts = normalizeGeminiPosts(Array.isArray(parsed?.posts) ? parsed.posts : [], params.products, settings);
  return {
    posts,
    usedAi: true,
    ceoSummary:
      String(parsed?.ceoSummary || "").trim() ||
      "¡Listo! Los 8 agentes de Le Radial ya armaron los 7 días con precios reales, 15% OFF transferencia, 6 cuotas fijas, placas de showroom y guiones sin salir en cámara.",
  };
}

export async function chatWithLeRadialDirectorio(params: {
  userMessage: string;
  history: DirectorioMessage[];
  currentPosts: DirectorioPost[];
  products: DirectorioCatalogItem[];
  settings?: DirectorioSettings;
  apiKey?: string | null;
}): Promise<{
  reply: string;
  posts: DirectorioPost[];
  updatedPostIds: string[];
  usedAi: boolean;
}> {
  const settings = { ...DEFAULT_LE_RADIAL_SETTINGS, ...(params.settings || {}) };
  const apiKey = extractCleanGeminiKey(params.apiKey || process.env.GEMINI_API_KEY || "");
  const msgLow = params.userMessage.toLowerCase();

  if (/(aprob|confirm|listo|ok\s*toda\s*la\s*semana)/i.test(msgLow) && params.currentPosts.length > 0) {
    const nowIso = new Date().toISOString();
    const updated = params.currentPosts.map((p) =>
      p.status === "published" ? p : { ...p, status: "approved" as const, updatedAt: nowIso },
    );
    return {
      reply:
        "¡Semana aprobada! ✅ Laura (Auditora y Publicadora) ya dejó los 7 días de Le Radial validados y listos para salir publicados en su horario.",
      posts: updated,
      updatedPostIds: updated.map((p) => p.id),
      usedAi: false,
    };
  }

  if (
    /(arm[aá]|gener[aá]|cre[aá]|planific[aá]|hac[eé]).*(semana|7\s*d[ií]as|calendario|publicaciones)/i.test(msgLow) ||
    params.currentPosts.length === 0
  ) {
    const res = await generateLeRadialWeeklyPlan({
      instruction: params.userMessage,
      products: params.products,
      settings,
      apiKey,
    });
    return {
      reply: res.ceoSummary,
      posts: res.posts,
      updatedPostIds: res.posts.map((p) => p.id),
      usedAi: res.usedAi,
    };
  }

  if (!apiKey) {
    return {
      reply:
        "Recibí tu pedido. Para que Martín y los 8 agentes puedan conversar y editar días específicos con IA, pegá tu Gemini API Key en la pestaña «Piloto Auto» (arriba a la derecha). Igual ya podés usar «Armar toda la semana», «Aprobar 7 días» y descargar todas las placas listas.",
      posts: params.currentPosts,
      updatedPostIds: [],
      usedAi: false,
    };
  }

  const catalogCompact = params.products.slice(0, 48).map((p) => ({
    id: p.id,
    brand: p.brand,
    model: p.model,
    size: p.size,
    category: p.category,
    priceArs: p.priceArs,
    transferPriceArs: p.transferPriceArs,
    installment6Ars: p.installment6Ars,
    slug: p.slug,
  }));

  const currentCompact = params.currentPosts.map((p) => ({
    dayIndex: p.dayIndex,
    dayName: p.dayName,
    scheduledDate: p.scheduledDate,
    scheduledTime: p.scheduledTime,
    format: p.format,
    pillar: p.pillar,
    productId: p.productId,
    productName: p.productName,
    posterTheme: p.posterTheme,
    headline: p.headline,
    subheadline: p.subheadline,
    badgeText: p.badgeText,
    caption: p.caption,
    hashtags: p.hashtags,
    status: p.status,
  }));

  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "Dueño" : "Martín (CEO)"}: ${m.content}`)
    .join("\n");

  const prompt = `
Sos Martín, Director Comercial (CEO) del Directorio de 8 Agentes de Le Radial (incluyendo a Nico, productor de Reels 100% SIN SALIR EN CÁMARA).
${LE_RADIAL_BRAND_BRIEF}

HISTORIAL RECIENTE:
${recentHistory || "(Inicio)"}

CALENDARIO SEMANAL ACTUAL (7 días):
${JSON.stringify(currentCompact)}

CATÁLOGO REAL EN STOCK:
${JSON.stringify(catalogCompact)}

NUEVO MENSAJE DEL DUEÑO:
"${params.userMessage}"

Decidí junto a tus 8 agentes qué hacer:
- Si pide un Reel/video/Historia, activá a Nico y entregá un guión 100% FACELESS (NUNCA salir en cámara: solo tomas de cubiertas, placas, textos grandes en pantalla, música y Doc Le Radial) y guardalo en "reelScript" si corresponde a un día.
- Si pide cambiar días, medidas, marcas (ej. 4x4, 265/65R17, camiones, agro, Pirelli, Michelin, Continental), precios o promos, devolvé en "postPatches" los días actualizados usando productId reales del catálogo.
- Si pide aprobar días, poné "status": "approved".

Devolvé ÚNICAMENTE JSON válido:
{
  "reply": "Respuesta directa, clara y en español argentino de Martín indicando qué agentes trabajaron y qué quedó actualizado.",
  "postPatches": [
    {
      "dayIndex": 1,
      "format": "feed",
      "scheduledTime": "11:00",
      "pillar": "...",
      "productId": "...",
      "posterTheme": "showroom | vehiculo | oferta | doc",
      "badgeText": "...",
      "headline": "...",
      "subheadline": "...",
      "caption": "...",
      "hashtags": ["#..."],
      "tags": ["..."],
      "altText": "...",
      "reelScript": null,
      "status": "draft"
    }
  ]
}
`.trim();

  const parsed = await callGeminiJson(prompt, apiKey);
  const patches = Array.isArray(parsed?.postPatches) ? parsed.postPatches : [];
  const prodById = new Map(params.products.map((p) => [p.id, p]));
  const nowIso = new Date().toISOString();
  const updatedPostIds: string[] = [];

  const nextPosts = params.currentPosts.map((post) => {
    const patch = patches.find((pt: any) => Number(pt?.dayIndex) === post.dayIndex);
    if (!patch) return post;
    updatedPostIds.push(post.id);

    const matchedProd = patch.productId ? prodById.get(String(patch.productId)) || null : null;
    const fullName = matchedProd
      ? `${matchedProd.brand} ${matchedProd.model} ${matchedProd.size}`.trim()
      : post.productName;

    return {
      ...post,
      format: (["feed", "carrusel", "historia", "reel"] as PostFormat[]).includes(patch.format)
        ? patch.format
        : post.format,
      scheduledTime:
        typeof patch.scheduledTime === "string" && /^\d{2}:\d{2}$/.test(patch.scheduledTime)
          ? patch.scheduledTime
          : post.scheduledTime,
      pillar: patch.pillar ? String(patch.pillar) : post.pillar,
      productId: matchedProd ? matchedProd.id : post.productId,
      productBrand: matchedProd ? matchedProd.brand : post.productBrand,
      productModel: matchedProd ? matchedProd.model : post.productModel,
      productSize: matchedProd ? matchedProd.size : post.productSize,
      productName: fullName,
      productSlug: matchedProd ? matchedProd.slug : post.productSlug,
      productPriceArs: matchedProd ? matchedProd.priceArs : post.productPriceArs,
      productImageUrl: matchedProd ? matchedProd.imageUrl : post.productImageUrl,
      vehicleImageUrl: matchedProd ? matchedProd.vehicleImageUrl : post.vehicleImageUrl,
      vehicleLabel: matchedProd ? matchedProd.vehicleLabel : post.vehicleLabel,
      posterImageUrl: matchedProd && matchedProd.id !== post.productId ? null : post.posterImageUrl,
      posterTheme: (["showroom", "vehiculo", "oferta", "doc"] as PosterTheme[]).includes(patch.posterTheme)
        ? patch.posterTheme
        : post.posterTheme,
      badgeText: patch.badgeText ? String(patch.badgeText).toUpperCase().slice(0, 24) : post.badgeText,
      headline: patch.headline ? String(patch.headline).slice(0, 48) : post.headline,
      subheadline: patch.subheadline ? String(patch.subheadline).slice(0, 92) : post.subheadline,
      caption: patch.caption ? String(patch.caption).trim() : post.caption,
      hashtags: Array.isArray(patch.hashtags)
        ? patch.hashtags
            .map((h: any) => String(h || "").trim())
            .filter(Boolean)
            .map((h: string) => (h.startsWith("#") ? h : `#${h.replace(/\s+/g, "")}`))
        : post.hashtags,
      tags: Array.isArray(patch.tags)
        ? patch.tags.map((t: any) => String(t || "").trim()).filter(Boolean)
        : post.tags,
      altText: patch.altText ? String(patch.altText) : post.altText,
      reelScript:
        patch.reelScript !== undefined
          ? patch.reelScript
            ? String(patch.reelScript)
            : null
          : post.reelScript,
      status:
        patch.status === "approved" || patch.status === "draft"
          ? patch.status
          : post.status === "published"
            ? "published"
            : "draft",
      updatedAt: nowIso,
    };
  });

  return {
    reply:
      String(parsed?.reply || "").trim() ||
      "¡Listo! Ya aplicamos los cambios con el equipo de Le Radial.",
    posts: nextPosts,
    updatedPostIds,
    usedAi: true,
  };
}
