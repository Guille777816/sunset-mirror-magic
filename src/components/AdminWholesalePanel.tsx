import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import { toast } from "sonner";
import {
  getWholesaleAdminConfig,
  saveWholesaleAdminConfig,
} from "@/lib/wholesale.functions";
import {
  DEFAULT_WHOLESALE_NOTE,
  DEFAULT_WHOLESALE_PASSWORD,
  DEFAULT_WHOLESALE_TIERS,
  downloadWholesaleCatalogCsv,
  type WholesaleProductRow,
  type WholesaleTier,
} from "@/lib/wholesale";

interface AdminWholesalePanelProps {
  products: WholesaleProductRow[];
}

export function AdminWholesalePanel({ products }: AdminWholesalePanelProps) {
  const fetchConfig = useServerFn(getWholesaleAdminConfig);
  const saveConfig = useServerFn(saveWholesaleAdminConfig);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [discounts, setDiscounts] = useState<[number, number, number, number]>([15, 20, 25, 30]);
  const [note, setNote] = useState(DEFAULT_WHOLESALE_NOTE);
  const [newPassword, setNewPassword] = useState("");
  const [hasCustomPassword, setHasCustomPassword] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const portalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/mayoristas`
      : "https://www.leradial.com.ar/mayoristas";

  const showBanner = (text: string) => {
    setStatusBanner(text);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const buildWhatsAppInvite = () => {
    const passHint = hasCustomPassword ? "[TU CLAVE ACTUAL]" : DEFAULT_WHOLESALE_PASSWORD;
    return (
      `Hola! Te habilitamos el acceso privado a la *Lista de Precios Mayorista de Le Radial SRL* (más de 11.000 neumáticos con precios en vivo):\n\n` +
      `🔗 Link: ${portalUrl}\n` +
      `🔑 Contraseña: *${passHint}*\n\n` +
      `Escalas automáticas combinando cualquier marca y medida:\n` +
      `• 1 a 49 neumáticos: *${discounts[0]}% OFF*\n` +
      `• 50 a 99 neumáticos: *${discounts[1]}% OFF*\n` +
      `• 100 a 199 neumáticos: *${discounts[2]}% OFF*\n` +
      `• 200 o más neumáticos: *${discounts[3]}% OFF*\n\n` +
      `Podés armar tu pedido ahí mismo o descargar el Excel. ¡Cualquier duda nos escribís!`
    );
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchConfig()
      .then((res) => {
        if (cancelled) return;
        const d: [number, number, number, number] = [
          res.tiers[0]?.discountPct ?? 15,
          res.tiers[1]?.discountPct ?? 20,
          res.tiers[2]?.discountPct ?? 25,
          res.tiers[3]?.discountPct ?? 30,
        ];
        setDiscounts(d);
        setNote(res.note || DEFAULT_WHOLESALE_NOTE);
        setHasCustomPassword(Boolean(res.hasCustomPassword));
        setUpdatedAt(res.updatedAt || null);
      })
      .catch((err) => {
        console.error("[AdminWholesalePanel] Error loading config:", err);
        toast.error("No se pudo cargar la configuración mayorista");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentTiers: WholesaleTier[] = DEFAULT_WHOLESALE_TIERS.map((t, i) => ({
    ...t,
    discountPct: discounts[i],
  }));

  const handleSave = async (resetDefaultPassword = false) => {
    setSaving(true);
    try {
      const res = await saveConfig({
        data: {
          discounts,
          note: note.trim() || DEFAULT_WHOLESALE_NOTE,
          newPassword: resetDefaultPassword ? "" : newPassword.trim(),
          resetDefaultPassword,
        },
      });
      setUpdatedAt(res.updatedAt);
      if (resetDefaultPassword) {
        setHasCustomPassword(false);
        setNewPassword("");
        toast.success(`Contraseña restablecida a ${DEFAULT_WHOLESALE_PASSWORD}`);
      } else {
        if (newPassword.trim()) {
          setHasCustomPassword(true);
          setNewPassword("");
          toast.success("Escalas y nueva contraseña mayorista guardadas");
        } else {
          toast.success("Configuración mayorista guardada");
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Error al guardar la configuración mayorista");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(portalUrl);
    if (ok) {
      setCopiedLink(true);
      toast.success("Link privado copiado");
      showBanner(`Link copiado: ${portalUrl}`);
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      showBanner(`No pudimos copiar automáticamente. Copiá el link: ${portalUrl}`);
    }
  };

  const handleCopyWhatsAppInvite = async () => {
    const msg = buildWhatsAppInvite();
    const ok = await copyTextSafe(msg);
    if (ok) {
      setCopiedInvite(true);
      toast.success("Mensaje de invitación copiado para WhatsApp");
      showBanner("¡Mensaje de invitación copiado! Ya podés pegarlo en WhatsApp.");
      setTimeout(() => setCopiedInvite(false), 2500);
    } else {
      showBanner("No pudimos copiar automáticamente. Usá el botón 'Abrir en WhatsApp'.");
    }
  };

  const activeProducts = products.filter(
    (p: any) => p?.is_active !== false && Number(p?.price_ars) > 0
  );

  if (loading) {
    return (
      <div className="rounded-2xl border border-border bg-white p-12 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
        <p className="mt-2 text-sm text-muted-foreground">Cargando portal mayorista…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabecera y link privado */}
      <div className="rounded-2xl border border-border bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800 mb-2">
              <ShieldCheck className="h-3.5 w-3.5" /> Portal Privado para Gomerías Verificadas
            </div>
            <h2 className="text-xl font-extrabold text-secondary">Lista de Precios Mayorista</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Esta página no aparece en el menú ni en Google (<code className="text-xs">noindex</code>). Solo ingresan los gomeros a quienes les pases el link y la clave.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/mayoristas"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/50 hover:bg-muted px-3.5 py-2 text-xs font-bold text-secondary transition"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Abrir portal
            </a>
            <button
              type="button"
              onClick={() => {
                downloadWholesaleCatalogCsv(
                  activeProducts,
                  currentTiers,
                  "LeRadial-Lista-Mayorista-Completa"
                );
                toast.success(`Excel completo descargado (${activeProducts.length.toLocaleString("es-AR")} neumáticos)`);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Descargar Excel ({activeProducts.length.toLocaleString("es-AR")})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Link privado:</span>
          <code className="flex-1 text-xs sm:text-sm font-bold text-slate-900 truncate select-all">{portalUrl}</code>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedLink ? "Copiado" : "Copiar link"}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyWhatsAppInvite()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
          >
            {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedInvite ? "Invitación copiada" : "Copiar mensaje WhatsApp"}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(buildWhatsAppInvite())}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb858] px-3 py-1.5 text-xs font-bold text-white transition"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Abrir en WhatsApp
          </a>
        </div>

        {statusBanner && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{statusBanner}</span>
          </div>
        )}
      </div>

      {/* Configuración de escalas y contraseña */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Escalas de descuento */}
        <div className="rounded-2xl border border-border bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-teal-600" />
            <h3 className="text-base font-extrabold text-secondary">Escalas de descuento por volumen</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Se aplican automáticamente sobre el precio de lista (<code className="text-[11px]">price_ars</code>) según la cantidad total de neumáticos que sume el gomero.
          </p>

          <div className="grid grid-cols-2 gap-3">
            {DEFAULT_WHOLESALE_TIERS.map((tier, idx) => (
              <div key={tier.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">{tier.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={discounts[idx]}
                    onChange={(e) => {
                      const val = Math.min(60, Math.max(0, Number(e.target.value) || 0));
                      setDiscounts((prev) => {
                        const copy = [...prev] as [number, number, number, number];
                        copy[idx] = val;
                        return copy;
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-black text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <span className="text-sm font-extrabold text-teal-700 shrink-0">% OFF</span>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Nota / condiciones comerciales visibles en el portal
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Contraseña de acceso */}
        <div className="rounded-2xl border border-border bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-teal-600" />
              <h3 className="text-base font-extrabold text-secondary">Contraseña de acceso</h3>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
              <p>
                Estado actual:{" "}
                {hasCustomPassword ? (
                  <strong className="text-emerald-700">Contraseña personalizada activa</strong>
                ) : (
                  <>
                    Clave inicial por defecto:{" "}
                    <code className="rounded bg-slate-200 px-1.5 py-0.5 font-black text-slate-900">
                      {DEFAULT_WHOLESALE_PASSWORD}
                    </code>
                  </>
                )}
              </p>
              <p className="text-[11px] text-slate-500">
                La clave se guarda encriptada (SHA-256) y no distingue mayúsculas/minúsculas. Si algún gomero deja de trabajar con vos, cambiála acá y listo.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Cambiar contraseña (opcional — dejá vacío para mantener la actual)
              </label>
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Ej: GOMERIAS2026"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold tracking-wider text-slate-900 placeholder:font-normal placeholder:tracking-normal focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary hover:opacity-95 disabled:opacity-60 px-4 py-3 text-sm font-extrabold uppercase tracking-wider text-primary-foreground shadow-xs transition cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar cambios mayoristas
            </button>

            {hasCustomPassword && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restablecer clave a {DEFAULT_WHOLESALE_PASSWORD}
              </button>
            )}

            {updatedAt && (
              <p className="text-center text-[11px] text-muted-foreground">
                Última actualización: {new Date(updatedAt).toLocaleString("es-AR")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
