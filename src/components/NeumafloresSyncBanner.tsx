import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, CheckCircle2, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearPublicCatalogCache } from "@/lib/products.functions";

type SyncUpdate = {
  id: string;
  price_ars: number;
  old_price_ars?: number;
};

type SyncInsert = {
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

type TopDrop = {
  brand: string;
  model: string;
  size: string;
  old_price_ars: number;
  new_price_ars: number;
  nf_cash_ars: number;
  diff_ars: number;
};

type SyncPayload = {
  version: string;
  generated_at: string;
  rule: string;
  summary: {
    neumaflores_total: number;
    leradial_total: number;
    matched_total: number;
    updates_count: number;
    price_drops_count: number;
    price_increases_count: number;
    unchanged_count: number;
    inserts_count: number;
  };
  top_drops?: TopDrop[];
  updates: SyncUpdate[];
  inserts: SyncInsert[];
};

const STORAGE_KEY = "lr_nf_sync_applied_version_v1";

function fmtArs(n: number) {
  return "$" + Math.round(n).toLocaleString("es-AR");
}

export function NeumafloresSyncBanner({
  enabled,
  onComplete,
}: {
  enabled: boolean;
  onComplete: () => void;
}) {
  const clearCacheFn = useServerFn(clearPublicCatalogCache);
  const [payload, setPayload] = useState<SyncPayload | null>(null);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<string>("");
  const [progress, setProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [result, setResult] = useState<{
    version: string;
    updated: number;
    inserted: number;
    errors: number;
    drops: number;
    increases: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const autoStartedRef = useRef(false);

  async function runSync(data: SyncPayload) {
    if (running) return;
    setRunning(true);
    setErrorMsg(null);
    setResult(null);

    const updates = data.updates || [];
    const inserts = data.inserts || [];
    const totalOps = updates.length + inserts.length;
    setProgress({ current: 0, total: totalOps });

    let done = 0;
    let updatedCount = 0;
    let insertedCount = 0;
    let errorCount = 0;
    const nowIso = new Date().toISOString();

    try {
      // 1. Actualizar precios en lotes paralelos de 20
      setPhase("Actualizando precios igualados a Neumaflores (Transferencia)...");
      const CONCURRENCY = 20;
      for (let i = 0; i < updates.length; i += CONCURRENCY) {
        const chunk = updates.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          chunk.map((u) =>
            supabase
              .from("products")
              .update({ price_ars: u.price_ars, updated_at: nowIso } as never)
              .eq("id", u.id)
          )
        );
        for (const r of results) {
          if (r.error) errorCount++;
          else updatedCount++;
        }
        done += chunk.length;
        setProgress({ current: done, total: totalOps });
      }

      // 2. Importar modelos nuevos con stock en lotes de 50 (idempotente por slug)
      if (inserts.length > 0) {
        setPhase("Importando modelos nuevos con stock de Neumaflores...");
        const INSERT_BATCH = 50;
        for (let i = 0; i < inserts.length; i += INSERT_BATCH) {
          const chunk = inserts.slice(i, i + INSERT_BATCH);
          const { error } = await supabase
            .from("products")
            .upsert(chunk as never[], { onConflict: "slug", ignoreDuplicates: true });
          if (error) {
            // Fallback fila por fila si algún registro falla validación
            for (const item of chunk) {
              const { error: rowErr } = await supabase
                .from("products")
                .upsert(item as never, { onConflict: "slug", ignoreDuplicates: true });
              if (rowErr) errorCount++;
              else insertedCount++;
            }
          } else {
            insertedCount += chunk.length;
          }
          done += chunk.length;
          setProgress({ current: done, total: totalOps });
        }
      }

      // 3. Limpiar caché del catálogo público en Cloudflare Worker
      setPhase("Actualizando caché de leradial.com.ar...");
      try {
        await clearCacheFn();
      } catch {
        // Si falla la limpieza de caché, igual expira en 5 min
      }

      if (errorCount < Math.max(50, totalOps * 0.1)) {
        try {
          window.localStorage.setItem(STORAGE_KEY, data.version);
        } catch {
          // ignore
        }
      }

      setResult({
        version: data.version,
        updated: updatedCount,
        inserted: insertedCount,
        errors: errorCount,
        drops: data.summary?.price_drops_count || 0,
        increases: data.summary?.price_increases_count || 0,
      });
      onComplete();
    } catch (e: any) {
      setErrorMsg(e?.message || "Error inesperado sincronizando precios de Neumaflores.");
    } finally {
      setRunning(false);
      setPhase("");
    }
  }

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("/data/neumaflores-sync.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SyncPayload | null) => {
        if (cancelled || !data || !data.version) return;
        setPayload(data);
        const alreadyApplied = (() => {
          try {
            return window.localStorage.getItem(STORAGE_KEY) === data.version;
          } catch {
            return false;
          }
        })();
        if (!alreadyApplied && !autoStartedRef.current) {
          autoStartedRef.current = true;
          runSync(data);
        }
      })
      .catch(() => {
        // Sin snapshot pendiente
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  if (!payload && !running && !result && !errorMsg) return null;

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="mb-6 rounded-2xl border bg-background p-4 shadow-sm">
      {running && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-bold text-secondary">
              <RefreshCw className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Sincronización Neumaflores en curso — {phase}</span>
            </div>
            <span className="text-xs font-bold tabular-nums text-emerald-700">
              {progress.current.toLocaleString("es-AR")} / {progress.total.toLocaleString("es-AR")} ({pct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            No cierres esta pestaña hasta que termine (son unos 15–25 segundos). Se están igualando tus precios de
            transferencia a Neumaflores e importando los modelos nuevos con stock.
          </p>
        </div>
      )}

      {!running && errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {payload && (
            <button
              type="button"
              onClick={() => runSync(payload)}
              className="rounded-full bg-destructive px-4 py-1.5 text-xs font-bold uppercase text-white cursor-pointer"
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      {!running && result && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-sm font-bold text-secondary">
                  ¡Sincronización con Neumaflores aplicada! (versión {result.version})
                </p>
                <p className="text-xs text-muted-foreground">
                  <b>{result.updated.toLocaleString("es-AR")}</b> precios actualizados ({result.drops.toLocaleString("es-AR")} bajadas /{" "}
                  {result.increases.toLocaleString("es-AR")} subidas) ·{" "}
                  <b>{result.inserted.toLocaleString("es-AR")}</b> modelos nuevos importados
                  {result.errors > 0 ? ` · ${result.errors} advertencias` : ""}.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {payload?.top_drops && payload.top_drops.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDetails((v) => !v)}
                  className="flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold text-secondary hover:bg-muted cursor-pointer"
                >
                  {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showDetails ? "Ocultar resumen" : "Ver mayores bajadas"}
                </button>
              )}
              {payload && (
                <button
                  type="button"
                  onClick={() => runSync(payload)}
                  className="flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Re-aplicar
                </button>
              )}
            </div>
          </div>

          {showDetails && payload?.top_drops && (
            <div className="overflow-x-auto rounded-xl border bg-muted/40 p-3">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-1.5 pr-3">Cubierta</th>
                    <th className="py-1.5 pr-3">Medida</th>
                    <th className="py-1.5 pr-3 text-right">Lista antes</th>
                    <th className="py-1.5 pr-3 text-right">Lista ahora</th>
                    <th className="py-1.5 text-right">Transferencia (-15%)</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.top_drops.slice(0, 10).map((d, idx) => (
                    <tr key={idx} className="border-b last:border-0">
                      <td className="py-1.5 pr-3 font-medium">
                        {d.brand} {d.model}
                      </td>
                      <td className="py-1.5 pr-3">{d.size}</td>
                      <td className="py-1.5 pr-3 text-right line-through text-muted-foreground">
                        {fmtArs(d.old_price_ars)}
                      </td>
                      <td className="py-1.5 pr-3 text-right font-bold text-emerald-700">
                        {fmtArs(d.new_price_ars)}
                      </td>
                      <td className="py-1.5 text-right font-bold">
                        {fmtArs(Math.round(d.new_price_ars * 0.85))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!running && !result && !errorMsg && payload && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            <span className="font-bold text-secondary">Sync Neumaflores ({payload.version}):</span>{" "}
            {payload.summary.updates_count.toLocaleString("es-AR")} precios y{" "}
            {payload.summary.inserts_count.toLocaleString("es-AR")} modelos nuevos ya sincronizados.
          </div>
          <button
            type="button"
            onClick={() => runSync(payload)}
            className="flex items-center gap-1.5 rounded-full border border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Volver a aplicar sync
          </button>
        </div>
      )}
    </div>
  );
}
