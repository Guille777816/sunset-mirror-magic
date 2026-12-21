import { getProductSku } from "@/lib/product-sku";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { fetchFullPublicProductsDirect } from "@/lib/products.catalog";
import { verifyWholesaleAccess } from "@/lib/wholesale.functions";
import {
  DEFAULT_WHOLESALE_NOTE,
  DEFAULT_WHOLESALE_TIERS,
  calcWholesalePrice,
  downloadWholesaleCatalogCsv,
  downloadWholesaleOrderCsv,
  formatArs,
  formatCategoryLabel,
  getWholesaleTierForQty,
  type WholesaleOrderLine,
  type WholesaleProductRow,
  type WholesalePublicConfig,
} from "@/lib/wholesale";
import { normalizeSearchText } from "@/lib/tire-search";

export const Route = createFileRoute("/mayoristas")({
  head: () => ({
    meta: [
      { title: "Portal Mayorista Exclusivo | Le Radial SRL" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "description", content: "Acceso privado a lista de precios mayorista de Le Radial SRL para gomerías verificadas." },
    ],
  }),
  component: MayoristasPage,
});

const SESSION_KEY = "lr_wholesale_session_v1";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 horas
const PAGE_SIZE = 80;

const CATEGORY_FILTERS = [
  { id: "todas", label: "Todas" },
  { id: "autos", label: "Autos" },
  { id: "camionetas", label: "Camionetas" },
  { id: "suv", label: "SUV" },
  { id: "camiones", label: "Camiones" },
  { id: "motos", label: "Motos" },
  { id: "agricolas", label: "Agrícolas" },
];

function extractRimFromSize(size?: string | null): string {
  if (!size) return "";
  const m = String(size).toUpperCase().match(/(?:R|ZR|-)(\d{2}(?:\.5)?)\b/);
  return m ? `R${m[1]}` : "";
}

function MayoristasPage() {
  const verifyFn = useServerFn(verifyWholesaleAccess);

  // Estado de acceso privado
  const [unlocked, setUnlocked] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [config, setConfig] = useState<WholesalePublicConfig>({
    tiers: DEFAULT_WHOLESALE_TIERS,
    note: DEFAULT_WHOLESALE_NOTE,
    whatsapp: "5491123951455",
  });
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Catálogo
  const [products, setProducts] = useState<WholesaleProductRow[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Filtros
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("todas");
  const [brandFilter, setBrandFilter] = useState("todas");
  const [rimFilter, setRimFilter] = useState("todos");
  const [onlyStock, setOnlyStock] = useState(false);
  const [sortBy, setSortBy] = useState<"price_asc" | "price_desc" | "brand_asc" | "size_asc">("brand_asc");
  const [page, setPage] = useState(1);

  // Preview de escala cuando el carrito está en 0
  const [previewTierId, setPreviewTierId] = useState<string | null>(null);

  // Pedido mayorista: productId -> qty
  const [orderMap, setOrderMap] = useState<Record<string, number>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shopName, setShopName] = useState("");
  const [shopCuit, setShopCuit] = useState("");
  const [shopCity, setShopCity] = useState("");

  // Restaurar sesión previa si existe
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { unlockedAt: number; config: WholesalePublicConfig };
        if (parsed?.unlockedAt && Date.now() - parsed.unlockedAt < SESSION_TTL_MS && parsed.config) {
          setConfig(parsed.config);
          setUnlocked(true);
        } else {
          sessionStorage.removeItem(SESSION_KEY);
        }
      }
    } catch {
      // ignore
    } finally {
      setCheckingSession(false);
    }
  }, []);

  // Cargar catálogo completo al desbloquear
  useEffect(() => {
    if (!unlocked) return;
    let cancelled = false;
    setLoadingCatalog(true);
    setCatalogError(null);
    fetchFullPublicProductsDirect()
      .then((rows) => {
        if (cancelled) return;
        const valid = (rows || []).filter((p: any) => Number(p?.price_ars) > 0);
        setProducts(valid);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("[mayoristas] Error loading catalog:", err);
        setCatalogError("No pudimos cargar el catálogo completo. Reintentá en unos segundos.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [unlocked]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setAuthError("Ingresá la contraseña mayorista.");
      return;
    }
    setVerifying(true);
    setAuthError(null);
    try {
      const res = await verifyFn({ data: { password: password.trim() } });
      if (!res.ok) {
        setAuthError(res.error || "Contraseña incorrecta.");
        return;
      }
      setConfig(res.config);
      setUnlocked(true);
      setPassword("");
      try {
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ unlockedAt: Date.now(), config: res.config })
        );
      } catch {
        // ignore
      }
      toast.success("Acceso mayorista habilitado");
    } catch (err: any) {
      setAuthError(err?.message || "No se pudo verificar el acceso. Intentá nuevamente.");
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    setUnlocked(false);
    setOrderMap({});
    setDrawerOpen(false);
  };

  // Índices de marcas y rodados disponibles
  const { brandOptions, rimOptions } = useMemo(() => {
    const bCount = new Map<string, number>();
    const rSet = new Set<string>();
    for (const p of products) {
      const b = String(p.brand || "").trim();
      if (b) bCount.set(b, (bCount.get(b) || 0) + 1);
      const r = extractRimFromSize(p.size);
      if (r) rSet.add(r);
    }
    const brands = Array.from(bCount.entries()).sort((a, b) => a[0].localeCompare(b[0], "es"));
    const rims = Array.from(rSet).sort((a, b) => {
      const na = parseFloat(a.replace("R", ""));
      const nb = parseFloat(b.replace("R", ""));
      return na - nb;
    });
    return { brandOptions: brands, rimOptions: rims };
  }, [products]);

  // Filtrado veloz sobre los ~11.000 productos
  const filteredProducts = useMemo(() => {
    const qNorm = normalizeSearchText(search);
    const qCompact = qNorm.replace(/\s+/g, "");
    const tokens = qNorm ? qNorm.split(" ").filter(Boolean) : [];

    const out = products.filter((p) => {
      if (onlyStock && (Number(p.stock) || 0) <= 0) return false;
      if (category !== "todas") {
        const pCat = String(p.category || "").toLowerCase();
        const pCats = Array.isArray((p as any).categories)
          ? (p as any).categories.map((c: string) => String(c).toLowerCase())
          : [];
        if (pCat !== category && !pCats.includes(category)) return false;
      }
      if (brandFilter !== "todas" && String(p.brand || "").trim() !== brandFilter) return false;
      if (rimFilter !== "todos" && extractRimFromSize(p.size) !== rimFilter) return false;

      if (tokens.length > 0) {
        const hay = normalizeSearchText(`${p.brand || ""} ${p.size || ""} ${p.model || ""}`);
        const hayCompact = hay.replace(/\s+/g, "");
        if (qCompact.length >= 4 && hayCompact.includes(qCompact)) {
          return true;
        }
        return tokens.every((tk) => hay.includes(tk) || hayCompact.includes(tk));
      }
      return true;
    });

    out.sort((a, b) => {
      if (sortBy === "price_asc") return (Number(a.price_ars) || 0) - (Number(b.price_ars) || 0);
      if (sortBy === "price_desc") return (Number(b.price_ars) || 0) - (Number(a.price_ars) || 0);
      if (sortBy === "size_asc") return String(a.size || "").localeCompare(String(b.size || ""), "es");
      const bc = String(a.brand || "").localeCompare(String(b.brand || ""), "es");
      if (bc !== 0) return bc;
      return String(a.size || "").localeCompare(String(b.size || ""), "es");
    });

    return out;
  }, [products, search, category, brandFilter, rimFilter, onlyStock, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, category, brandFilter, rimFilter, onlyStock, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const visibleProducts = useMemo(
    () => filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredProducts, page]
  );

  // Pedido mayorista y cálculo de escala en vivo
  const productById = useMemo(() => {
    const map = new Map<string, WholesaleProductRow>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const orderLines: WholesaleOrderLine[] = useMemo(() => {
    const lines: WholesaleOrderLine[] = [];
    for (const [id, qty] of Object.entries(orderMap)) {
      if (qty > 0) {
        const prod = productById.get(id);
        if (prod) lines.push({ product: prod, qty });
      }
    }
    return lines;
  }, [orderMap, productById]);

  const totalUnits = useMemo(
    () => orderLines.reduce((acc, l) => acc + l.qty, 0),
    [orderLines]
  );

  const tierStatus = useMemo(
    () => getWholesaleTierForQty(Math.max(1, totalUnits), config.tiers),
    [totalUnits, config.tiers]
  );

  const activeDisplayTier = useMemo(() => {
    if (totalUnits > 0) return tierStatus.active;
    if (previewTierId) {
      const found = config.tiers.find((t) => t.id === previewTierId);
      if (found) return found;
    }
    return config.tiers[0] || DEFAULT_WHOLESALE_TIERS[0];
  }, [totalUnits, tierStatus.active, previewTierId, config.tiers]);

  const { totalList, totalNet, totalSavings } = useMemo(() => {
    let list = 0;
    let net = 0;
    for (const { product, qty } of orderLines) {
      const pList = Number(product.price_ars) || 0;
      list += pList * qty;
      net += calcWholesalePrice(pList, tierStatus.active.discountPct) * qty;
    }
    return { totalList: list, totalNet: net, totalSavings: Math.max(0, list - net) };
  }, [orderLines, tierStatus.active.discountPct]);

  const setItemQty = (productId: string, nextQty: number) => {
    const clean = Math.max(0, Math.min(2000, Math.floor(Number(nextQty) || 0)));
    setOrderMap((prev) => {
      if (clean <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: clean };
    });
  };

  const addItemQty = (productId: string, delta: number) => {
    setOrderMap((prev) => {
      const current = prev[productId] || 0;
      const next = Math.max(0, Math.min(2000, current + delta));
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const handleSendWhatsApp = () => {
    if (orderLines.length === 0) return;
    const headerLines = [
      "Hola Le Radial SRL! Envío *PEDIDO MAYORISTA*:",
      shopName.trim() ? `• Gomería / Razón Social: ${shopName.trim()}` : "",
      shopCuit.trim() ? `• CUIT: ${shopCuit.trim()}` : "",
      shopCity.trim() ? `• Localidad / Expreso: ${shopCity.trim()}` : "",
      `• Cantidad total: *${totalUnits} neumáticos*`,
      `• Escala aplicada: *${tierStatus.active.label} (-${tierStatus.active.discountPct}%)*`,
      "",
      "*Detalle:*",
    ].filter(Boolean);

    const maxLinesInMsg = 35;
    const itemLines = orderLines.slice(0, maxLinesInMsg).map(({ product, qty }) => {
      const unitNet = calcWholesalePrice(Number(product.price_ars) || 0, tierStatus.active.discountPct);
      const sku = getProductSku(product);
      return `• ${qty}x [${sku}] ${product.brand || ""} ${product.size || ""} ${product.model || ""} → ${formatArs(unitNet)} c/u (${formatArs(unitNet * qty)})`;
    });
    if (orderLines.length > maxLinesInMsg) {
      itemLines.push(`... y ${orderLines.length - maxLinesInMsg} ítems más (adjunto Excel del pedido).`);
    }

    const footerLines = [
      "",
      `*TOTAL MAYORISTA ESTIMADO: ${formatArs(totalNet)}*`,
      `(Ahorro vs lista: ${formatArs(totalSavings)})`,
    ];

    const fullMsg = [...headerLines, ...itemLines, ...footerLines].join("\n");
    const waNumber = (config.whatsapp || "5491123951455").replace(/\D/g, "");
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(fullMsg)}`, "_blank", "noopener,noreferrer");
  };

  const waRequestAccessUrl = useMemo(() => {
    const waNumber = (config.whatsapp || "5491123951455").replace(/\D/g, "");
    const text =
      "Hola Le Radial SRL! Soy gomería / revendedor y quiero solicitar alta y contraseña para la Lista de Precios Mayorista.";
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
  }, [config.whatsapp]);

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#0c0e12] text-white flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
      </div>
    );
  }

  // ==========================================
  // PANTALLA DE ACCESO PRIVADO CON CONTRASEÑA
  // ==========================================
  if (!unlocked) {
    return (
      <div className="min-h-screen bg-[#0c0e12] text-white flex flex-col">
        <header className="border-b border-white/10 px-4 py-4">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white/70 hover:text-white transition"
            >
              <ArrowLeft className="h-4 w-4" /> Volver a Le Radial
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-teal-300">
              <Lock className="h-3 w-3" /> Acceso Restringido
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#14171f] p-7 sm:p-9 shadow-2xl">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-500/15 border border-teal-400/30 text-teal-300">
                <KeyRound className="h-7 w-7" />
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-teal-400">
                Le Radial SRL · Distribución
              </p>
              <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Portal Mayorista
              </h1>
              <p className="mt-2 text-sm text-white/65 leading-relaxed">
                Lista de precios exclusiva para gomerías y revendedores verificados con descuentos automáticos por volumen.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-white/70 mb-1.5">
                  Contraseña de acceso
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="Ingresá tu clave mayorista"
                    autoFocus
                    className="w-full rounded-xl border border-white/15 bg-[#0c0e12] px-4 py-3 pr-11 text-sm font-semibold tracking-wider text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition"
                    aria-label="Mostrar contraseña"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-60 px-5 py-3.5 text-sm font-extrabold uppercase tracking-wider text-slate-950 transition cursor-pointer"
              >
                {verifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Verificando…
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" /> Ingresar a la lista mayorista
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 border-t border-white/10 pt-5 text-center">
              <p className="text-xs text-white/55 mb-3">
                ¿Tenés gomería o revendés neumáticos y todavía no tenés clave?
              </p>
              <a
                href={waRequestAccessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-300 transition w-full"
              >
                <MessageCircle className="h-4 w-4" /> Solicitar alta mayorista por WhatsApp
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // PORTAL MAYORISTA DESBLOQUEADO
  // ==========================================
  const progressPct = (() => {
    if (totalUnits <= 0) return 0;
    const maxTierMin = config.tiers[config.tiers.length - 1]?.minQty || 200;
    return Math.min(100, Math.round((totalUnits / maxTierMin) * 100));
  })();

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 pb-28">
      {/* Header oscuro ejecutivo */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0e1117] text-white shadow-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Web
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                  LE RADIAL SRL
                </span>
                <span className="rounded-full bg-teal-500/20 border border-teal-400/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-300">
                  Lista Mayorista
                </span>
              </div>
              <p className="text-[11px] text-white/55 truncate">
                {loadingCatalog
                  ? "Cargando catálogo completo…"
                  : `${products.length.toLocaleString("es-AR")} neumáticos activos · Precios en vivo`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingCatalog || filteredProducts.length === 0}
              onClick={() => {
                downloadWholesaleCatalogCsv(
                  filteredProducts,
                  config.tiers,
                  search || category !== "todas" || brandFilter !== "todas"
                    ? "LeRadial-Mayorista-Filtrado"
                    : "LeRadial-Lista-Mayorista-Completa"
                );
                toast.success(`Excel descargado (${filteredProducts.length.toLocaleString("es-AR")} neumáticos)`);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-2 text-xs font-bold text-white transition cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Descargar Excel</span>
              <span className="sm:hidden">Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 px-3 py-2 text-xs font-extrabold text-slate-950 transition cursor-pointer"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Pedido ({totalUnits})</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión mayorista"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-2 text-xs font-semibold text-white/75 hover:text-white transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-5">
        {/* Nota comercial + Escala de descuentos por volumen */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-teal-600" />
                Escala de Descuentos Mayoristas por Volumen
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{config.note}</p>
            </div>
          </div>

          {/* 4 Tarjetas de Escalas */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {config.tiers.map((tier) => {
              const isActive = activeDisplayTier.id === tier.id;
              const isUnlockedByOrder = totalUnits > 0 && tierStatus.active.id === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    if (totalUnits === 0) setPreviewTierId(tier.id);
                  }}
                  className={`relative rounded-xl border p-3 sm:p-3.5 text-left transition cursor-pointer ${
                    isActive
                      ? "border-teal-600 bg-teal-50/80 ring-2 ring-teal-500/20 shadow-xs"
                      : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {tier.shortLabel}
                    </span>
                    {isUnlockedByOrder ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" /> Activa
                      </span>
                    ) : isActive && totalUnits === 0 ? (
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white">
                        Vista previa
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className={`text-2xl sm:text-3xl font-black ${isActive ? "text-teal-700" : "text-slate-900"}`}>
                      -{tier.discountPct}%
                    </span>
                    <span className="text-xs font-semibold text-slate-500">OFF</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">{tier.label}</p>
                </button>
              );
            })}
          </div>

          {/* Barra de progreso del pedido en vivo */}
          {totalUnits > 0 && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="font-bold text-teal-950 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-teal-600 shrink-0" />
                  {tierStatus.next ? (
                    <>
                      Llevás <strong>{totalUnits} neumáticos</strong> ({tierStatus.active.discountPct}% OFF) — Sumá{" "}
                      <strong className="text-teal-700">{tierStatus.missingForNext} más</strong> para pasar al{" "}
                      <strong>{tierStatus.next.discountPct}% OFF</strong> en todo el pedido.
                    </>
                  ) : (
                    <>
                      ¡Alcanzaste la escala máxima! <strong>{totalUnits} neumáticos</strong> con{" "}
                      <strong>{tierStatus.active.discountPct}% OFF</strong> en todo el pedido.
                    </>
                  )}
                </span>
                <span className="font-extrabold text-teal-800">{formatArs(totalNet)}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-teal-200/70">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Buscador y Filtros */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="grid gap-2.5 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por medida (ej: 205/55 R16, 2055516), marca o modelo..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-9 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="md:col-span-3">
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="todas">Todas las marcas ({brandOptions.length})</option>
                {brandOptions.map(([b, cnt]) => (
                  <option key={b} value={b}>
                    {b} ({cnt})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={rimFilter}
                onChange={(e) => setRimFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="todos">Todos los rodados</option>
                {rimOptions.map((r) => (
                  <option key={r} value={r}>
                    Rodado {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="brand_asc">Orden: Marca A–Z</option>
                <option value="price_asc">Menor precio</option>
                <option value="price_desc">Mayor precio</option>
                <option value="size_asc">Medida A–Z</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    category === cat.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyStock}
                  onChange={(e) => setOnlyStock(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-teal-600"
                />
                Solo con stock
              </label>
              <span className="font-semibold text-slate-500">
                Mostrando <strong className="text-slate-900">{filteredProducts.length.toLocaleString("es-AR")}</strong>{" "}
                resultados
              </span>
            </div>
          </div>
        </section>

        {/* Tabla de precios mayoristas */}
        {loadingCatalog ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-20 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-teal-600 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Cargando los 11.000+ neumáticos desde la base de datos…
            </p>
            <p className="mt-1 text-xs text-slate-500">Solo tarda un par de segundos.</p>
          </div>
        ) : catalogError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            {catalogError}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center">
            <Package className="h-10 w-10 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-bold text-slate-700">No encontramos neumáticos con esos filtros.</p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategory("todas");
                setBrandFilter("todas");
                setRimFilter("todos");
                setOnlyStock(false);
              }}
              className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-4 pr-2">Marca / Modelo</th>
                    <th className="py-3 px-2">Medida</th>
                    <th className="py-3 px-2 text-center">Stock</th>
                    <th className="py-3 px-2 text-right">Lista</th>
                    {config.tiers.map((t) => {
                      const isHi = activeDisplayTier.id === t.id;
                      return (
                        <th
                          key={t.id}
                          className={`py-3 px-2 text-right ${
                            isHi ? "bg-teal-600 text-white" : "text-slate-700"
                          }`}
                        >
                          <div>{t.shortLabel}</div>
                          <div className={`text-[10px] font-extrabold ${isHi ? "text-teal-100" : "text-teal-700"}`}>
                            -{t.discountPct}%
                          </div>
                        </th>
                      );
                    })}
                    <th className="py-3 pl-2 pr-4 text-center">Cantidad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {visibleProducts.map((p) => {
                    const listPrice = Number(p.price_ars) || 0;
                    const qty = orderMap[p.id] || 0;
                    const stock = Number(p.stock) || 0;
                    return (
                      <tr
                        key={p.id}
                        className={`transition hover:bg-slate-50/90 ${qty > 0 ? "bg-teal-50/40" : ""}`}
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <div className="font-bold text-slate-900 leading-tight">{p.brand || "—"}</div>
                          <div className="text-xs text-slate-500 truncate max-w-[240px]" title={p.model || ""}>
                            {p.model || "—"} · <span className="text-[11px]">{formatCategoryLabel(p.category)}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-mono text-xs font-extrabold text-slate-800 whitespace-nowrap">
                          {p.size || "—"}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              stock > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {stock > 0 ? stock : "Cons."}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right text-xs text-slate-400 line-through whitespace-nowrap">
                          {formatArs(listPrice)}
                        </td>
                        {config.tiers.map((t) => {
                          const isHi = activeDisplayTier.id === t.id;
                          const unitNet = calcWholesalePrice(listPrice, t.discountPct);
                          return (
                            <td
                              key={t.id}
                              className={`py-2.5 px-2 text-right whitespace-nowrap tabular-nums ${
                                isHi
                                  ? "bg-teal-50/90 font-black text-teal-800"
                                  : "font-semibold text-slate-700"
                              }`}
                            >
                              {formatArs(unitNet)}
                            </td>
                          );
                        })}
                        <td className="py-2.5 pl-2 pr-4">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => addItemQty(p.id, -1)}
                              disabled={qty === 0}
                              className="h-7 w-7 flex items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={2000}
                              value={qty === 0 ? "" : qty}
                              placeholder="0"
                              onChange={(e) => setItemQty(p.id, Number(e.target.value))}
                              className="h-7 w-12 rounded-md border border-slate-300 bg-white text-center text-xs font-bold text-slate-900 focus:border-teal-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => addItemQty(p.id, 1)}
                              className="h-7 w-7 flex items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => addItemQty(p.id, 4)}
                              title="Sumar 4 unidades"
                              className="h-7 px-1.5 rounded-md bg-slate-100 hover:bg-teal-600 hover:text-white text-[11px] font-bold text-slate-700 transition cursor-pointer"
                            >
                              +4
                            </button>
                            <button
                              type="button"
                              onClick={() => addItemQty(p.id, 10)}
                              title="Sumar 10 unidades"
                              className="h-7 px-1.5 rounded-md bg-slate-100 hover:bg-teal-600 hover:text-white text-[11px] font-bold text-slate-700 transition cursor-pointer"
                            >
                              +10
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-slate-200">
              {visibleProducts.map((p) => {
                const listPrice = Number(p.price_ars) || 0;
                const qty = orderMap[p.id] || 0;
                const stock = Number(p.stock) || 0;
                return (
                  <div key={p.id} className={`p-4 space-y-3 ${qty > 0 ? "bg-teal-50/40" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                          {p.brand || "—"}
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900 font-mono">
                          {p.size || "—"}
                        </h3>
                        <p className="text-xs text-slate-600">{p.model || "—"}</p>
                      </div>
                      <div className="text-right">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            stock > 0 ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {stock > 0 ? `Stock: ${stock}` : "A consultar"}
                        </span>
                        <div className="mt-1 text-[11px] text-slate-400 line-through">
                          Lista: {formatArs(listPrice)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {config.tiers.map((t) => {
                        const isHi = activeDisplayTier.id === t.id;
                        return (
                          <div
                            key={t.id}
                            className={`rounded-lg border px-2.5 py-1.5 ${
                              isHi
                                ? "border-teal-500 bg-teal-50 text-teal-900"
                                : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            <div className="text-[10px] font-bold uppercase text-slate-500">
                              {t.shortLabel} (-{t.discountPct}%)
                            </div>
                            <div className="text-sm font-black tabular-nums">
                              {formatArs(calcWholesalePrice(listPrice, t.discountPct))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-bold text-slate-600">Sumar al pedido:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => addItemQty(p.id, -1)}
                          disabled={qty === 0}
                          className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-35"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={2000}
                          value={qty === 0 ? "" : qty}
                          placeholder="0"
                          onChange={(e) => setItemQty(p.id, Number(e.target.value))}
                          className="h-8 w-14 rounded-lg border border-slate-300 bg-white text-center text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => addItemQty(p.id, 1)}
                          className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => addItemQty(p.id, 4)}
                          className="h-8 px-2.5 rounded-lg bg-slate-900 text-xs font-bold text-white"
                        >
                          +4
                        </button>
                        <button
                          type="button"
                          onClick={() => addItemQty(p.id, 10)}
                          className="h-8 px-2.5 rounded-lg bg-teal-600 text-xs font-bold text-white"
                        >
                          +10
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Paginación */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <span className="text-slate-600 font-medium">
                  Página <strong>{page}</strong> de <strong>{totalPages}</strong> ({filteredProducts.length.toLocaleString("es-AR")} neumáticos)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Barra flotante inferior cuando hay productos en el pedido */}
      {totalUnits > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800 bg-[#0e1117]/95 backdrop-blur-md text-white px-4 py-3 shadow-2xl">
          <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 sm:gap-5">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-white/60 font-bold">
                  Pedido Mayorista
                </div>
                <div className="text-sm sm:text-base font-extrabold">
                  {totalUnits} neumáticos{" "}
                  <span className="ml-1 rounded-md bg-teal-500/20 border border-teal-400/30 px-2 py-0.5 text-xs font-black text-teal-300">
                    -{tierStatus.active.discountPct}% OFF
                  </span>
                </div>
              </div>
              <div className="border-l border-white/15 pl-4">
                <div className="text-[11px] uppercase tracking-wider text-white/60 font-bold">
                  Total Neto Estimado
                </div>
                <div className="text-base sm:text-lg font-black text-teal-300 tabular-nums">
                  {formatArs(totalNet)}
                  <span className="ml-2 text-xs font-semibold text-emerald-400">
                    (Ahorrás {formatArs(totalSavings)})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-400 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 transition cursor-pointer"
              >
                <Layers className="h-4 w-4" /> Revisar y enviar pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer lateral del Pedido Mayorista */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white h-full flex flex-col shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-[#0e1117] text-white">
              <div>
                <h2 className="text-base font-extrabold">Tu Pedido Mayorista</h2>
                <p className="text-xs text-white/65">
                  {totalUnits} neumáticos · Escala activa: {tierStatus.active.label} (-{tierStatus.active.discountPct}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {orderLines.length === 0 ? (
                <div className="py-16 text-center text-slate-500 text-sm">
                  Todavía no agregaste neumáticos a tu pedido. Usá los botones <strong>+4</strong> o{" "}
                  <strong>+10</strong> en la tabla para armarlo rápido.
                </div>
              ) : (
                <>
                  {/* Aviso de siguiente escalón */}
                  {tierStatus.next && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Sumando <strong>{tierStatus.missingForNext} neumáticos más</strong> desbloqueás{" "}
                      <strong>{tierStatus.next.discountPct}% OFF</strong> en todo el pedido.
                    </div>
                  )}

                  {/* Lista de ítems */}
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                    {orderLines.map(({ product, qty }) => {
                      const unitNet = calcWholesalePrice(
                        Number(product.price_ars) || 0,
                        tierStatus.active.discountPct
                      );
                      return (
                        <div key={product.id} className="p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                              {product.brand} · <span className="font-mono">{product.size}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{product.model}</div>
                            <div className="mt-0.5 text-xs font-bold text-teal-700">
                              {formatArs(unitNet)} c/u → {formatArs(unitNet * qty)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => addItemQty(product.id, -1)}
                              className="h-7 w-7 flex items-center justify-center rounded border border-slate-300"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={qty}
                              onChange={(e) => setItemQty(product.id, Number(e.target.value))}
                              className="h-7 w-12 rounded border border-slate-300 text-center text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => addItemQty(product.id, 1)}
                              className="h-7 w-7 flex items-center justify-center rounded border border-slate-300"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemQty(product.id, 0)}
                              className="ml-1 text-slate-400 hover:text-red-600 p-1"
                              title="Quitar"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Datos opcionales de la gomería */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Datos de tu gomería (opcional)
                    </p>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="Nombre de la gomería / Razón Social"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={shopCuit}
                        onChange={(e) => setShopCuit(e.target.value)}
                        placeholder="CUIT"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                      />
                      <input
                        type="text"
                        value={shopCity}
                        onChange={(e) => setShopCity(e.target.value)}
                        placeholder="Localidad / Expreso"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer resumen y acciones */}
            {orderLines.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 p-5 space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Precio de lista ({totalUnits} u.)</span>
                    <span className="line-through">{formatArs(totalList)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Descuento mayorista (-{tierStatus.active.discountPct}%)</span>
                    <span>-{formatArs(totalSavings)}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-slate-900 pt-1 border-t border-slate-200">
                    <span>Total Neto Mayorista</span>
                    <span>{formatArs(totalNet)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3 text-sm font-extrabold text-white transition cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" /> Enviar pedido por WhatsApp
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadWholesaleOrderCsv(orderLines, tierStatus.active, {
                        shopName,
                        cuit: shopCuit,
                        city: shopCity,
                      });
                      toast.success("Excel del pedido descargado");
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Bajar Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderMap({});
                      toast.info("Pedido vaciado");
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-2 text-xs font-bold text-red-700 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Vaciar pedido
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
