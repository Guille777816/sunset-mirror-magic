import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Truck,
  Layers,
  Radio,
  Tag,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearPublicCatalogCache } from "@/lib/products.functions";
import {
  fetchNasserLivePage,
  fetchNasserMpnsBatch,
  saveBatchProductMpns,
  type NasserCategorySlug,
  type NasserLiveCard,
} from "@/lib/nasser.functions";
import { fetchAdminProductsDirect } from "@/lib/products.catalog";
import { isBrokenOrPlaceholderImageUrl } from "@/lib/product-image-resolver";

type NasserSyncUpdate = {
  id: string;
  price_ars: number;
  stock?: number;
  image_url?: string;
  description?: string;
};

type NasserSyncInsert = {
  brand: string;
  model: string;
  size: string;
  category: string;
  categories: string[];
  price_ars: number;
  stock: number;
  image_url: string | null;
  description: string;
  is_active: boolean;
  is_featured: boolean;
  free_shipping: boolean;
  slug: string;
};

type NasserPayload = {
  version: string;
  source: string;
  scope: string;
  generated_at: string;
  rate_ars_usd: number;
  summary: {
    total_source: number;
    with_mpn_count: number;
    matched_total: number;
    updates_count: number;
    skipped_higher_count: number;
    inserts_count: number;
    inserts_by_category?: Record<string, number>;
    mpn_existing_count: number;
    mpn_new_count: number;
  };
  updates: NasserSyncUpdate[];
  inserts: NasserSyncInsert[];
  mpn_by_id?: Record<string, string>;
  mpn_by_slug?: Record<string, string>;
};

const SURCHARGE_BY_CAT: Record<string, number> = {
  autos: 75000,
  camionetas: 85000,
  suv: 85000,
  camiones: 100000,
  agricolas: 170000,
  industriales: 170000,
};

const CAT_LABELS: Record<NasserCategorySlug | "all", string> = {
  "camiones-buses": "Camiones y Buses (~4 págs)",
  utilitarios: "Utilitarios (~2 págs)",
  agricolas: "Agrícolas (~4 págs)",
  "camionetas-suv": "Camionetas y SUV (~24 págs)",
  autos: "Autos (~24 págs)",
  all: "Todo Nasser (5 categorías)",
};

function stripAccents(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function slugify(s: string): string {
  return stripAccents(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

function normBrand(b: string): string {
  return stripAccents(b || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normSize(s: string): string {
  // Quita índices de carga/velocidad al final (ej: "295/80R22.5 154/149L" -> "295/80R22.5")
  const cleaned = stripAccents(s || "")
    .toUpperCase()
    .replace(/,/g, ".")
    .replace(/\b\d{2,3}(?:\/\d{2,3})?[A-Z]{1,2}\b/g, "")
    .replace(/\s+/g, "");
  return cleaned;
}

function classifyLiveCard(c: NasserLiveCard): string {
  if (c.nasser_cat === "camiones-buses") return "camiones";
  if (c.nasser_cat === "utilitarios") return "camionetas";
  if (c.nasser_cat === "agricolas") {
    if (/\b(otr|vial|industrial|autoelevador|bobcat|skid|forklift|maciza|cargadora|grader)\b/i.test(c.model_base)) {
      return "industriales";
    }
    return "agricolas";
  }
  if (c.nasser_cat === "camionetas-suv") {
    if (/\b(a\/t|at\b|m\/t|mt\b|all[\s-]*terrain|mud|wrangler|destination|open\s*country|rebok|ko2|ko3)\b/i.test(c.model_base) || /LT|X/i.test(c.size)) {
      return "camionetas";
    }
    return "suv";
  }
  return "autos";
}

function calcListPriceArs(priceUsd: number, category: string, rateUsd: number): number {
  const surcharge = SURCHARGE_BY_CAT[category] ?? 85000;
  const transferTarget = priceUsd * rateUsd + surcharge;
  return Math.round(transferTarget / 0.85 / 100) * 100;
}

export function NasserSyncBanner({
  enabled,
  onComplete,
}: {
  enabled: boolean;
  onComplete: () => void;
}) {
  const clearCacheFn = useServerFn(clearPublicCatalogCache);
  const fetchPageFn = useServerFn(fetchNasserLivePage);
  const fetchMpnsFn = useServerFn(fetchNasserMpnsBatch);
  const saveMpnsFn = useServerFn(saveBatchProductMpns);

  const [camionesPayload, setCamionesPayload] = useState<NasserPayload | null>(null);
  const [restoPayload, setRestoPayload] = useState<NasserPayload | null>(null);
  const [camionesApplied, setCamionesApplied] = useState(false);
  const [restoApplied, setRestoApplied] = useState(false);

  const [liveCategory, setLiveCategory] = useState<NasserCategorySlug | "all">("camiones-buses");
  const [rateUsd, setRateUsd] = useState<number>(1790);
  const [syncZeroStock, setSyncZeroStock] = useState<boolean>(true);

  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("");
  const [progress, setProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    fetch("/data/nasser-camiones-sync.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: NasserPayload | null) => {
        if (cancelled || !d?.version) return;
        setCamionesPayload(d);
        try {
          setCamionesApplied(window.localStorage.getItem("lr_nasser_camiones_ver") === d.version);
        } catch {}
      })
      .catch(() => {});

    fetch("/data/nasser-resto-sync.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: NasserPayload | null) => {
        if (cancelled || !d?.version) return;
        setRestoPayload(d);
        try {
          setRestoApplied(window.localStorage.getItem("lr_nasser_resto_ver") === d.version);
        } catch {}
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  async function applySnapshot(data: NasserPayload, storageKey: string, label: string) {
    if (running) return;
    setRunning(true);
    setErrorMsg(null);
    setResultMsg(null);

    const updates = data.updates || [];
    const inserts = data.inserts || [];
    const totalOps = Math.max(1, updates.length + inserts.length + 1);
    setProgress({ current: 0, total: totalOps });

    let done = 0;
    let updatedCount = 0;
    let insertedCount = 0;
    let mpnsSaved = 0;
    let errorCount = 0;
    const nowIso = new Date().toISOString();

    try {
      if (updates.length > 0) {
        setPhase(`${label}: actualizando precios más baratos y stock...`);
        const CONCURRENCY = 20;
        for (let i = 0; i < updates.length; i += CONCURRENCY) {
          const chunk = updates.slice(i, i + CONCURRENCY);
          const results = await Promise.all(
            chunk.map((u) => {
              const fields: Record<string, any> = {
                price_ars: u.price_ars,
                updated_at: nowIso,
              };
              if (typeof u.stock === "number") fields.stock = u.stock;
              if (u.image_url) fields.image_url = u.image_url;
              if (u.description) fields.description = u.description;
              return supabase.from("products").update(fields as never).eq("id", u.id);
            }),
          );
          for (const r of results) {
            if (r.error) errorCount++;
            else updatedCount++;
          }
          done += chunk.length;
          setProgress({ current: done, total: totalOps });
        }
      }

      const insertedIdBySlug: Record<string, string> = {};
      if (inserts.length > 0) {
        setPhase(`${label}: importando ${inserts.length} cubiertas nuevas con foto WebP y descripción...`);
        const INSERT_BATCH = 40;
        for (let i = 0; i < inserts.length; i += INSERT_BATCH) {
          const chunk = inserts.slice(i, i + INSERT_BATCH);
          const { data: upserted, error } = await supabase
            .from("products")
            .upsert(chunk as never[], { onConflict: "slug", ignoreDuplicates: true })
            .select("id,slug");

          if (error) {
            for (const item of chunk) {
              const { data: rowData, error: rowErr } = await supabase
                .from("products")
                .upsert(item as never, { onConflict: "slug", ignoreDuplicates: true })
                .select("id,slug")
                .maybeSingle();
              if (rowErr) {
                errorCount++;
              } else {
                insertedCount++;
                if (rowData?.id && rowData?.slug) insertedIdBySlug[rowData.slug] = rowData.id;
              }
            }
          } else {
            insertedCount += chunk.length;
            for (const row of upserted || []) {
              if (row?.id && row?.slug) insertedIdBySlug[row.slug] = row.id;
            }
          }
          done += chunk.length;
          setProgress({ current: done, total: totalOps });
        }
      }

      // Guardar códigos de fabricante (MPN) tanto para existentes como para nuevos
      setPhase(`${label}: guardando códigos de fabricante (MPN) para Google Shopping...`);
      const mpnMap: Record<string, string> = { ...(data.mpn_by_id || {}) };
      const mpnBySlug = data.mpn_by_slug || {};
      const missingSlugs: string[] = [];

      for (const [slug, mpn] of Object.entries(mpnBySlug)) {
        if (insertedIdBySlug[slug]) {
          mpnMap[insertedIdBySlug[slug]] = mpn;
        } else {
          missingSlugs.push(slug);
        }
      }

      if (missingSlugs.length > 0) {
        for (let i = 0; i < missingSlugs.length; i += 80) {
          const chunkSlugs = missingSlugs.slice(i, i + 80);
          const { data: found } = await supabase
            .from("products")
            .select("id,slug")
            .in("slug", chunkSlugs);
          for (const row of found || []) {
            if (row?.id && row?.slug && mpnBySlug[row.slug]) {
              mpnMap[row.id] = mpnBySlug[row.slug];
            }
          }
        }
      }

      if (Object.keys(mpnMap).length > 0) {
        const resMpn = await saveMpnsFn({ data: { mpnsById: mpnMap } });
        mpnsSaved = resMpn.saved || 0;
      }

      done++;
      setProgress({ current: totalOps, total: totalOps });

      try {
        await clearCacheFn();
      } catch {}

      try {
        window.localStorage.setItem(storageKey, data.version);
        if (storageKey === "lr_nasser_camiones_ver") setCamionesApplied(true);
        if (storageKey === "lr_nasser_resto_ver") setRestoApplied(true);
      } catch {}

      setResultMsg(
        `¡${label} aplicado! ${insertedCount} cubiertas nuevas · ${updatedCount} bajadas de precio · ${mpnsSaved} códigos de fabricante (MPN) guardados${errorCount > 0 ? ` · ${errorCount} advertencias` : ""}.`,
      );
      onComplete();
    } catch (e: any) {
      setErrorMsg(e?.message || "Error al aplicar sincronización de Nasser.");
    } finally {
      setRunning(false);
      setPhase("");
    }
  }

  async function runLiveNasserSync() {
    if (running) return;
    setRunning(true);
    setErrorMsg(null);
    setResultMsg(null);

    const targetCats: NasserCategorySlug[] =
      liveCategory === "all"
        ? ["camiones-buses", "utilitarios", "agricolas", "camionetas-suv", "autos"]
        : [liveCategory];

    try {
      setPhase("Cargando catálogo actual de Le Radial...");
      const lrProducts = await fetchAdminProductsDirect();

      const lrBySlug = new Map<string, any>();
      const lrByBrandSize = new Map<string, any[]>();
      for (const p of lrProducts) {
        if (p.slug) lrBySlug.set(p.slug, p);
        const key = `${normBrand(p.brand)}|${normSize(p.size)}`;
        const arr = lrByBrandSize.get(key) || [];
        arr.push(p);
        lrByBrandSize.set(key, arr);
      }

      const scrapedCards: NasserLiveCard[] = [];
      const seenUrls = new Set<string>();

      for (const cat of targetCats) {
        setPhase(`Consultando nasser.com.py en vivo (${CAT_LABELS[cat]}) — pág. 1...`);
        const first = await fetchPageFn({ data: { category: cat, page: 1 } });
        for (const it of first.items) {
          if (!seenUrls.has(it.url)) {
            seenUrls.add(it.url);
            scrapedCards.push(it);
          }
        }
        const totalPages = Math.min(first.totalPages || 1, 35);
        setProgress({ current: 1, total: totalPages });

        for (let p = 2; p <= totalPages; p++) {
          setPhase(`Consultando nasser.com.py en vivo (${cat}) — pág. ${p}/${totalPages}...`);
          const pageRes = await fetchPageFn({ data: { category: cat, page: p } });
          for (const it of pageRes.items) {
            if (!seenUrls.has(it.url)) {
              seenUrls.add(it.url);
              scrapedCards.push(it);
            }
          }
          setProgress({ current: p, total: totalPages });
        }
      }

      setPhase(`Procesando ${scrapedCards.length} cubiertas en vivo contra tu stock...`);
      const nowIso = new Date().toISOString();
      const liveNasserSlugsInStock = new Set<string>();
      const updatesToApply: Array<{ id: string; fields: Record<string, any> }> = [];
      const newCardsToInsert: Array<{ card: NasserLiveCard; slug: string; category: string; priceArs: number; modelFull: string }> = [];

      for (const card of scrapedCards) {
        if (!card.brand || !card.model_base || !card.size || card.price_usd <= 0) continue;
        const category = classifyLiveCard(card);
        const modelFull =
          card.load_speed && !card.model_base.toLowerCase().includes(card.load_speed.toLowerCase())
            ? `${card.model_base} ${card.load_speed}`.trim()
            : card.model_base;
        const priceArs = calcListPriceArs(card.price_usd, category, rateUsd);
        const canonicalSlug = slugify(`nasser-${card.brand}-${modelFull}-${card.size}`);

        if (card.stock > 0) {
          liveNasserSlugsInStock.add(canonicalSlug);
        }

        // 1. Si ya existe como producto importado de Nasser (por slug): actualizar stock, precio real y foto si faltara
        const existingNasser = lrBySlug.get(canonicalSlug);
        if (existingNasser) {
          const oldPrice = Math.round(Number(existingNasser.price_ars) || 0);
          const oldStock = Number(existingNasser.stock) || 0;
          const needsImg = Boolean(card.image_url && card.image_url.startsWith("http") && isBrokenOrPlaceholderImageUrl(existingNasser.image_url));
          if (Math.abs(oldPrice - priceArs) >= 500 || oldStock !== card.stock || needsImg) {
            const fields: Record<string, any> = {
              price_ars: priceArs,
              stock: card.stock,
              is_active: card.stock > 0 ? true : existingNasser.is_active,
              updated_at: nowIso,
            };
            if (needsImg) fields.image_url = card.image_url;
            updatesToApply.push({
              id: existingNasser.id,
              fields,
            });
          }
          continue;
        }

        // 2. Si existe en otro proveedor (marca+medida+modelo similar): bajar precio si Nasser está más barato y completar foto si faltara
        const bsKey = `${normBrand(card.brand)}|${normSize(card.size)}`;
        const candidates = lrByBrandSize.get(bsKey) || [];
        const modelKey = slugify(card.model_base);
        const matchedOther = candidates.find(
          (c) => slugify(c.model || "").includes(modelKey) || modelKey.includes(slugify(c.model || "")),
        );
        if (matchedOther) {
          const oldPrice = Math.round(Number(matchedOther.price_ars) || 0);
          const isCheaper = card.stock > 0 && oldPrice > 0 && priceArs < oldPrice - 500;
          const needsImg = Boolean(card.image_url && card.image_url.startsWith("http") && isBrokenOrPlaceholderImageUrl(matchedOther.image_url));
          if (isCheaper || needsImg) {
            const fields: Record<string, any> = { updated_at: nowIso };
            if (isCheaper) {
              fields.price_ars = priceArs;
              fields.stock = Math.max(Number(matchedOther.stock) || 0, card.stock);
            }
            if (needsImg) {
              fields.image_url = card.image_url;
            }
            updatesToApply.push({
              id: matchedOther.id,
              fields,
            });
          }
          continue;
        }

        // 3. Producto nuevo en Nasser con stock y foto WebP real
        if (card.stock > 0 && card.image_url && card.image_url.startsWith("http")) {
          newCardsToInsert.push({ card, slug: canonicalSlug, category, priceArs, modelFull });
        }
      }

      // 4. Si syncZeroStock está activo, marcar stock = 0 a productos "nasser-*" de la(s) categoría(s) escaneada(s) que ya no figuran en stock en Nasser
      let zeroedStockCount = 0;
      if (syncZeroStock) {
        const scannedLrCats = new Set(
          targetCats.flatMap((c) => {
            if (c === "camiones-buses") return ["camiones"];
            if (c === "utilitarios") return ["camionetas"];
            if (c === "agricolas") return ["agricolas", "industriales"];
            if (c === "camionetas-suv") return ["camionetas", "suv"];
            return ["autos"];
          }),
        );
        for (const p of lrProducts) {
          if (!String(p.slug || "").startsWith("nasser-")) continue;
          if (!scannedLrCats.has(String(p.category || "").toLowerCase())) continue;
          if (Number(p.stock) > 0 && !liveNasserSlugsInStock.has(p.slug)) {
            updatesToApply.push({
              id: p.id,
              fields: { stock: 0, updated_at: nowIso },
            });
            zeroedStockCount++;
          }
        }
      }

      // Obtener códigos de fabricante (MPN) de los productos nuevos
      const newMpnByUrl: Record<string, { mpn: string; origin?: string }> = {};
      if (newCardsToInsert.length > 0) {
        setPhase(`Obteniendo códigos de fabricante (MPN) de ${newCardsToInsert.length} cubiertas nuevas...`);
        for (let i = 0; i < newCardsToInsert.length; i += 10) {
          const urls = newCardsToInsert.slice(i, i + 10).map((x) => x.card.url);
          const batch = await fetchMpnsFn({ data: { urls } });
          Object.assign(newMpnByUrl, batch);
        }
      }

      // Aplicar updates
      let updatedOk = 0;
      const totalDbOps = Math.max(1, updatesToApply.length + newCardsToInsert.length);
      let doneOps = 0;
      setProgress({ current: 0, total: totalDbOps });

      if (updatesToApply.length > 0) {
        setPhase(`Actualizando ${updatesToApply.length} precios y stocks en tu tienda...`);
        for (let i = 0; i < updatesToApply.length; i += 20) {
          const chunk = updatesToApply.slice(i, i + 20);
          const resArr = await Promise.all(
            chunk.map((u) => supabase.from("products").update(u.fields as never).eq("id", u.id)),
          );
          for (const r of resArr) if (!r.error) updatedOk++;
          doneOps += chunk.length;
          setProgress({ current: doneOps, total: totalDbOps });
        }
      }

      // Insertar nuevos + guardar sus MPN
      let insertedOk = 0;
      const newMpnsById: Record<string, string> = {};
      if (newCardsToInsert.length > 0) {
        setPhase(`Importando ${newCardsToInsert.length} cubiertas nuevas...`);
        const rowsToInsert = newCardsToInsert.map(({ card, slug, category, priceArs, modelFull }) => {
          const extra = newMpnByUrl[card.url];
          const mpn = extra?.mpn || "";
          const origin = extra?.origin || card.origin;
          const descParts = [
            `Neumático ${card.brand} ${modelFull} medida ${card.size}.`,
            [
              card.application ? `Aplicación: ${card.application}` : "",
              origin ? `Origen: ${origin}` : "",
              mpn ? `Código de fabricante (MPN): ${mpn}` : "",
            ]
              .filter(Boolean)
              .join(" · "),
            "Producto 100% nuevo con garantía oficial de 5 años, 15% OFF por transferencia o 6 cuotas fijas. Envíos a todo el país desde Le Radial SRL.",
          ].filter(Boolean);
          return {
            brand: card.brand,
            model: modelFull,
            size: card.size,
            category,
            categories: [category],
            price_ars: priceArs,
            stock: card.stock,
            image_url: card.image_url,
            description: descParts.join("\n\n"),
            is_active: true,
            is_featured: false,
            free_shipping: false,
            slug,
          };
        });

        for (let i = 0; i < rowsToInsert.length; i += 30) {
          const chunk = rowsToInsert.slice(i, i + 30);
          const { data: upserted } = await supabase
            .from("products")
            .upsert(chunk as never[], { onConflict: "slug", ignoreDuplicates: true })
            .select("id,slug");
          insertedOk += chunk.length;
          for (const row of upserted || []) {
            const matchCard = newCardsToInsert.find((x) => x.slug === row.slug);
            const mpn = matchCard ? newMpnByUrl[matchCard.card.url]?.mpn : "";
            if (row?.id && mpn) newMpnsById[row.id] = mpn;
          }
          doneOps += chunk.length;
          setProgress({ current: doneOps, total: totalDbOps });
        }
      }

      if (Object.keys(newMpnsById).length > 0) {
        await saveMpnsFn({ data: { mpnsById: newMpnsById } });
      }

      try {
        await clearCacheFn();
      } catch {}

      setResultMsg(
        `¡Actualización EN VIVO de Nasser completada! Escaneadas: ${scrapedCards.length} cubiertas · ${updatedOk} precios/stocks actualizados${zeroedStockCount > 0 ? ` (${zeroedStockCount} sin stock en Nasser pasados a 0)` : ""} · ${insertedOk} nuevas importadas.`,
      );
      onComplete();
    } catch (e: any) {
      setErrorMsg(e?.message || "No se pudo consultar nasser.com.py en vivo.");
    } finally {
      setRunning(false);
      setPhase("");
    }
  }

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="mb-6 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-amber-50/60 via-white to-white p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
              <Radio className="h-3 w-3" /> Actualizador Continuo
            </span>
            <h3 className="text-sm sm:text-base font-black text-secondary">
              Nasser Cubiertas PY (Stock, Precios USD y Códigos de Fabricante MPN)
            </h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Importá el catálogo completo de <strong>nasser.com.py</strong> (primero <strong>Camiones</strong> y luego el resto) con <strong>MPN de fábrica</strong>, y mantené el stock y precios al día en vivo cuando quieras.
          </p>
        </div>
      </div>

      {/* Carga rápida completa con MPN (Fase 1 Camiones + Fase 2 Resto) */}
      {(camionesPayload || restoPayload) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {camionesPayload && (
            <div className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-900">
                    <Truck className="h-4 w-4 text-amber-600" /> 1. Camiones y Buses
                  </span>
                  {camionesApplied && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                      ✓ Aplicado
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  <strong>{camionesPayload.summary.inserts_count}</strong> cubiertas nuevas ·{" "}
                  <strong>{camionesPayload.summary.updates_count}</strong> bajadas de precio ·{" "}
                  <span className="inline-flex items-center gap-0.5 font-bold text-amber-800">
                    <Tag className="h-3 w-3" />{" "}
                    {camionesPayload.summary.mpn_existing_count + camionesPayload.summary.mpn_new_count} MPNs de fábrica
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={running}
                onClick={() => applySnapshot(camionesPayload, "lr_nasser_camiones_ver", "Nasser Camiones")}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition cursor-pointer"
              >
                <Truck className="h-3.5 w-3.5" />
                {camionesApplied ? "Re-aplicar Camiones + MPN" : "Cargar Camiones Nasser + MPN"}
              </button>
            </div>
          )}

          {restoPayload && (
            <div className="rounded-xl border border-neutral-200 bg-white p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-secondary">
                    <Layers className="h-4 w-4 text-primary" /> 2. Autos, SUV, Camionetas y Agro
                  </span>
                  {restoApplied && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                      ✓ Aplicado
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  <strong>{restoPayload.summary.inserts_count}</strong> cubiertas nuevas ·{" "}
                  <strong>{restoPayload.summary.updates_count}</strong> bajadas de precio ·{" "}
                  <span className="inline-flex items-center gap-0.5 font-bold text-secondary">
                    <Tag className="h-3 w-3" />{" "}
                    {restoPayload.summary.mpn_existing_count + restoPayload.summary.mpn_new_count} MPNs de fábrica
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={running}
                onClick={() => applySnapshot(restoPayload, "lr_nasser_resto_ver", "Nasser Resto Catálogo")}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-secondary hover:bg-secondary/90 disabled:opacity-50 px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                {restoApplied ? "Re-aplicar Resto + MPN" : "Cargar Resto de Nasser + MPN"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Actualizador EN VIVO continuo */}
      <div className="rounded-xl border border-neutral-200 bg-neutral-50/80 p-3.5 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[200px]">
            <span className="block text-[10px] font-black uppercase tracking-wider text-neutral-500 mb-1">
              Categoría a actualizar EN VIVO desde nasser.com.py
            </span>
            <select
              value={liveCategory}
              disabled={running}
              onChange={(e) => setLiveCategory(e.target.value as any)}
              className="h-9 w-full rounded-xl border border-neutral-300 bg-white px-3 text-xs font-bold text-secondary"
            >
              {(Object.keys(CAT_LABELS) as Array<NasserCategorySlug | "all">).map((k) => (
                <option key={k} value={k}>
                  {CAT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>

          <label className="w-36">
            <span className="block text-[10px] font-black uppercase tracking-wider text-neutral-500 mb-1">
              Cotización USD → ARS
            </span>
            <input
              type="number"
              min={500}
              step={10}
              disabled={running}
              value={rateUsd}
              onChange={(e) => setRateUsd(Number(e.target.value) || 1790)}
              className="h-9 w-full rounded-xl border border-neutral-300 bg-white px-3 text-xs font-black text-secondary"
            />
          </label>

          <button
            type="button"
            disabled={running}
            onClick={runLiveNasserSync}
            className="h-9 inline-flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 text-xs font-black uppercase tracking-wider text-white shadow-xs transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
            {running ? "Actualizando..." : "Actualizar Stock y Precios EN VIVO"}
          </button>
        </div>

        <label className="flex items-center gap-2 text-[11px] font-medium text-neutral-600 cursor-pointer">
          <input
            type="checkbox"
            checked={syncZeroStock}
            disabled={running}
            onChange={(e) => setSyncZeroStock(e.target.checked)}
            className="h-3.5 w-3.5 rounded text-emerald-600"
          />
          Poner <strong>stock = 0</strong> automáticamente en las cubiertas importadas de Nasser que ya figuren agotadas en nasser.com.py
        </label>
      </div>

      {/* Progreso */}
      {running && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-secondary">
            <span className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-600" />
              {phase}
            </span>
            {progress.total > 0 && (
              <span className="tabular-nums text-amber-800">
                {progress.current}/{progress.total} ({pct}%)
              </span>
            )}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full rounded-full bg-amber-600 transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {!running && errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!running && resultMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{resultMsg}</span>
        </div>
      )}
    </div>
  );
}
