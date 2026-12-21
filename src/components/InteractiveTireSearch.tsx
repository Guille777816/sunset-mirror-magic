import React, { useState, useMemo, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ChevronDown, X, ArrowRight, Tag, Disc, SlidersHorizontal, Sparkles } from "lucide-react";
import { cleanTireSize } from "@/lib/utils";
import { useCurrency } from "@/lib/currency";
import { getSettings } from "@/lib/settings.functions";
import { getProductSku } from "@/lib/product-sku";
import { BrandLogo } from "./BrandLogo";
import {
  buildSmartSearchIndex,
  getEffectiveSizeText,
  parseSizeParts,
  resolveSmartSearch,
  type SearchableTireProduct,
} from "@/lib/tire-search";

interface InteractiveTireSearchProps {
  products: SearchableTireProduct[];
  onSearch: (measure: { width?: string; aspect?: string; rim?: string }) => void;
  onSelectBrand?: (brand: string) => void;
  onBrandAndRimSearch?: (brand: string, rim?: string) => void;
  onSelectProduct?: (product: SearchableTireProduct) => void;
  onTextSearch?: (query: string, measure?: { width?: string; aspect?: string; rim?: string } | null) => void;
  className?: string;
}

const DEFAULT_WIDTHS = [
  "155", "165", "175", "185", "195", "205", "215", "225", "235", "245", "255", "265", "275", "285", "295", "305", "315",
];
const DEFAULT_ASPECTS = ["25", "30", "35", "40", "45", "50", "55", "60", "65", "70", "75", "80", "85"];
const DEFAULT_RIMS = ["13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "22.5", "24"];

function numericSort(a: string, b: string): number {
  const na = parseFloat(a);
  const nb = parseFloat(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, "es");
}

function cleanBrandDisplay(raw?: string | null): string {
  return String(raw || "").trim();
}

export function InteractiveTireSearch({
  products,
  onSearch,
  onSelectBrand,
  onBrandAndRimSearch,
  onSelectProduct,
  onTextSearch,
  className = "",
}: InteractiveTireSearchProps) {
  const { format } = useCurrency();
  const { data: settings } = useQuery<any>({
    queryKey: ["settings"],
    queryFn: () => getSettings().catch(() => null),
    staleTime: 60_000,
  });

  // Cuadrante 1: Por medida (Ancho -> Altura -> Aro)
  const [mWidth, setMWidth] = useState("");
  const [mAspect, setMAspect] = useState("");
  const [mRim, setMRim] = useState("");

  // Cuadrante 2: Por marca (Marca -> Aro disponible)
  const [bBrand, setBBrand] = useState("");
  const [bRim, setBRim] = useState("");

  // Cuadrante 3: Por aro (Aro -> Ancho/Altura)
  const [rRim, setRRim] = useState("");
  const [rWidthAspect, setRWidthAspect] = useState("");

  // Cuadrante 4: Búsqueda inteligente
  const [smartQuery, setSmartQuery] = useState("");
  const [smartOpen, setSmartOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const smartBoxRef = useRef<HTMLDivElement>(null);
  const smartInputRef = useRef<HTMLInputElement>(null);

  // Cerrar dropdown inteligente al clickear afuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (smartBoxRef.current && !smartBoxRef.current.contains(event.target as Node)) {
        setSmartOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Parseo estructurado de todo el catálogo (una sola vez)
  const parsedCatalog = useMemo(() => {
    const entries: Array<{
      brand: string;
      brandUpper: string;
      w: string;
      h: string;
      r: string;
    }> = [];

    for (const p of products || []) {
      const parts = parseSizeParts(getEffectiveSizeText(p));
      const brand = cleanBrandDisplay(p.brand);
      if (!parts.w || !parts.r) continue;
      entries.push({
        brand,
        brandUpper: brand.toUpperCase(),
        w: parts.w,
        h: parts.h || "STD",
        r: parts.r,
      });
    }
    return entries;
  }, [products]);

  // ── Cuadrante 1: opciones en cascada por Medida ──
  const availableWidths = useMemo(() => {
    const set = new Set<string>();
    for (const e of parsedCatalog) set.add(e.w);
    const arr = Array.from(set).sort(numericSort);
    return arr.length > 0 ? arr : DEFAULT_WIDTHS;
  }, [parsedCatalog]);

  const availableAspects = useMemo(() => {
    const set = new Set<string>();
    for (const e of parsedCatalog) {
      if (mWidth && e.w !== mWidth) continue;
      if (e.h && e.h !== "STD") set.add(e.h);
    }
    const arr = Array.from(set).sort(numericSort);
    return arr.length > 0 ? arr : (mWidth ? [] : DEFAULT_ASPECTS);
  }, [parsedCatalog, mWidth]);

  const availableRimsForMeasure = useMemo(() => {
    const set = new Set<string>();
    for (const e of parsedCatalog) {
      if (mWidth && e.w !== mWidth) continue;
      if (mAspect && e.h !== mAspect) continue;
      set.add(e.r);
    }
    const arr = Array.from(set).sort(numericSort);
    return arr.length > 0 ? arr : DEFAULT_RIMS;
  }, [parsedCatalog, mWidth, mAspect]);

  // ── Cuadrante 2: opciones en cascada por Marca -> Aro ──
  const availableBrands = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const p of products || []) {
      const raw = cleanBrandDisplay(p.brand);
      if (!raw) continue;
      const key = raw.toUpperCase();
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { label: raw, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [products]);

  const availableRimsForBrand = useMemo(() => {
    const set = new Set<string>();
    const targetUpper = bBrand.toUpperCase();
    for (const e of parsedCatalog) {
      if (targetUpper && e.brandUpper !== targetUpper) continue;
      set.add(e.r);
    }
    return Array.from(set).sort(numericSort);
  }, [parsedCatalog, bBrand]);

  // ── Cuadrante 3: opciones en cascada por Aro -> Ancho/Altura ──
  const allAvailableRims = useMemo(() => {
    const set = new Set<string>();
    for (const e of parsedCatalog) set.add(e.r);
    const arr = Array.from(set).sort(numericSort);
    return arr.length > 0 ? arr : DEFAULT_RIMS;
  }, [parsedCatalog]);

  const availableWidthAspectForRim = useMemo(() => {
    if (!rRim) return [];
    const map = new Map<string, { value: string; label: string; w: string; h: string }>();
    for (const e of parsedCatalog) {
      if (e.r !== rRim) continue;
      const value = `${e.w}|${e.h}`;
      if (!map.has(value)) {
        const label = e.h === "STD" ? `${e.w} (Comercial/Agro)` : `${e.w} / ${e.h}`;
        map.set(value, { value, label, w: e.w, h: e.h });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const cw = numericSort(a.w, b.w);
      if (cw !== 0) return cw;
      return numericSort(a.h, b.h);
    });
  }, [parsedCatalog, rRim]);

  // ── Cuadrante 4: Índice de búsqueda inteligente ──
  const smartIndex = useMemo(
    () => buildSmartSearchIndex(products || [], settings?.category_images),
    [products, settings?.category_images],
  );
  const smartResult = useMemo(
    () => resolveSmartSearch(smartIndex, smartQuery, 6),
    [smartIndex, smartQuery]
  );

  const navigableItems = useMemo(() => {
    const items: Array<
      | { kind: "brand"; brand: string; count: number }
      | { kind: "product"; product: SearchableTireProduct }
    > = [];
    if (smartQuery.trim().length > 0) {
      for (const b of smartResult.brandMatches) {
        items.push({ kind: "brand", brand: b.brand, count: b.count });
      }
      for (const m of smartResult.suggestions) {
        items.push({ kind: "product", product: m.product });
      }
    }
    return items;
  }, [smartQuery, smartResult]);

  useEffect(() => {
    setHighlightedIdx(-1);
  }, [smartQuery]);

  // ── Handlers ──
  const handleMeasureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mWidth && !mAspect && !mRim) return;
    onSearch({
      width: mWidth || undefined,
      aspect: mAspect || undefined,
      rim: mRim || undefined,
    });
  };

  const handleBrandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bBrand && !bRim) return;
    if (bBrand && onBrandAndRimSearch) {
      onBrandAndRimSearch(bBrand, bRim || undefined);
      return;
    }
    if (bBrand && onSelectBrand) {
      onSelectBrand(bBrand);
      return;
    }
    if (bRim) {
      onSearch({ rim: bRim });
    }
  };

  const handleRimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rRim) return;
    if (rWidthAspect) {
      const [wPart, hPart] = rWidthAspect.split("|");
      onSearch({
        width: wPart || undefined,
        aspect: hPart && hPart !== "STD" ? hPart : undefined,
        rim: rRim,
      });
      return;
    }
    onSearch({ rim: rRim });
  };

  const triggerBrandPick = (brand: string) => {
    setSmartQuery(brand);
    setSmartOpen(false);
    if (onSelectBrand) {
      onSelectBrand(brand);
    } else if (onTextSearch) {
      onTextSearch(brand, null);
    }
  };

  const triggerProductPick = (product: SearchableTireProduct) => {
    setSmartOpen(false);
    if (onSelectProduct) {
      onSelectProduct(product);
    }
  };

  const handleSmartSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = smartQuery.trim();
    if (!q) {
      smartInputRef.current?.focus();
      setSmartOpen(true);
      return;
    }

    if (highlightedIdx >= 0 && highlightedIdx < navigableItems.length) {
      const picked = navigableItems[highlightedIdx];
      if (picked.kind === "brand") triggerBrandPick(picked.brand);
      else triggerProductPick(picked.product);
      return;
    }

    setSmartOpen(false);

    if (smartResult.intent === "brand" && smartResult.exactBrand && onSelectBrand) {
      onSelectBrand(smartResult.exactBrand.brand);
      return;
    }
    if (smartResult.intent === "direct_product" && smartResult.directProduct && onSelectProduct) {
      onSelectProduct(smartResult.directProduct);
      return;
    }
    if (smartResult.intent === "measure" && smartResult.measure) {
      onSearch({
        width: smartResult.measure.width,
        aspect: smartResult.measure.aspect,
        rim: smartResult.measure.rim,
      });
      return;
    }
    if (onTextSearch) {
      onTextSearch(
        q,
        smartResult.measure
          ? {
              width: smartResult.measure.width,
              aspect: smartResult.measure.aspect,
              rim: smartResult.measure.rim,
            }
          : null
      );
    }
  };

  const handleSmartKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setSmartOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSmartOpen(true);
      if (navigableItems.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % navigableItems.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSmartOpen(true);
      if (navigableItems.length > 0) {
        setHighlightedIdx((prev) => (prev <= 0 ? navigableItems.length - 1 : prev - 1));
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      handleSmartSubmit();
    }
  };

  const selectCls =
    "w-full appearance-none rounded-full border border-slate-300 bg-white pl-4 pr-9 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 focus:border-[#E3151A] focus:outline-none focus:ring-2 focus:ring-[#E3151A]/20 disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer";

  const actionBtnCls =
    "inline-flex shrink-0 items-center justify-center rounded-full bg-[#E3151A] hover:bg-red-700 active:scale-[0.98] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-md shadow-red-900/20 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed";

  return (
    <div className={`relative w-full max-w-6xl mx-auto z-30 ${className}`}>
      <div className="overflow-visible rounded-3xl border border-white/30 bg-white/80 backdrop-blur-md shadow-2xl shadow-black/45">
        {/* ═══ FILA SUPERIOR: POR MEDIDA + POR MARCA ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 bg-white/75 rounded-t-3xl">
          {/* CUADRANTE 1: BUSCÁ POR MEDIDA */}
          <form
            onSubmit={handleMeasureSubmit}
            className="p-6 sm:p-7 border-b border-slate-200 lg:border-r"
          >
            <div className="mb-4 flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#E3151A]" />
              <h2 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-slate-600">
                Buscá neumáticos por <span className="font-black text-slate-950">Medida</span>
              </h2>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2.5 items-end">
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Ancho
                </label>
                <div className="relative">
                  <select
                    aria-label="Ancho del neumático"
                    value={mWidth}
                    onChange={(e) => {
                      setMWidth(e.target.value);
                      setMAspect("");
                      setMRim("");
                    }}
                    className={selectCls}
                  >
                    <option value="">Ancho</option>
                    {availableWidths.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Altura
                </label>
                <div className="relative">
                  <select
                    aria-label="Altura o perfil del neumático"
                    value={mAspect}
                    onChange={(e) => {
                      setMAspect(e.target.value);
                      setMRim("");
                    }}
                    disabled={Boolean(mWidth) && availableAspects.length === 0}
                    className={selectCls}
                  >
                    <option value="">{mWidth && availableAspects.length === 0 ? "Estándar" : "Altura"}</option>
                    {availableAspects.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Aro
                </label>
                <div className="relative">
                  <select
                    aria-label="Aro o rodado del neumático"
                    value={mRim}
                    onChange={(e) => setMRim(e.target.value)}
                    className={selectCls}
                  >
                    <option value="">Aro</option>
                    {availableRimsForMeasure.map((r) => (
                      <option key={r} value={r}>
                        R{r}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <button
                type="submit"
                disabled={!mWidth && !mAspect && !mRim}
                className={`${actionBtnCls} col-span-3 sm:col-span-1 h-[42px]`}
              >
                Buscar
              </button>
            </div>
          </form>

          {/* CUADRANTE 2: BUSCÁ POR MARCA */}
          <form onSubmit={handleBrandSubmit} className="p-6 sm:p-7 border-b border-slate-200">
            <div className="mb-4 flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#E3151A]" />
              <h2 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-slate-600">
                Buscá neumáticos por <span className="font-black text-slate-950">Marca</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_auto] gap-2.5 items-end">
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Marca
                </label>
                <div className="relative">
                  <select
                    aria-label="Seleccionar marca de neumático"
                    value={bBrand}
                    onChange={(e) => {
                      setBBrand(e.target.value);
                      setBRim("");
                    }}
                    className={selectCls}
                  >
                    <option value="">Elegí la marca</option>
                    {availableBrands.map((b) => (
                      <option key={b.label} value={b.label}>
                        {b.label} ({b.count})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Aro disponible
                </label>
                <div className="relative">
                  <select
                    aria-label="Aro disponible para la marca"
                    value={bRim}
                    onChange={(e) => setBRim(e.target.value)}
                    disabled={!bBrand}
                    className={selectCls}
                  >
                    <option value="">{bBrand ? "Todos los aros" : "Seleccione"}</option>
                    {availableRimsForBrand.map((r) => (
                      <option key={r} value={r}>
                        Rodado {r}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <button
                type="submit"
                disabled={!bBrand && !bRim}
                className={`${actionBtnCls} h-[42px]`}
              >
                Buscar
              </button>
            </div>
          </form>
        </div>

        {/* ═══ FILA INFERIOR: POR ARO + BÚSQUEDA INTELIGENTE ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 bg-slate-100/75 rounded-b-3xl">
          {/* CUADRANTE 3: BUSCÁ POR ARO */}
          <form
            onSubmit={handleRimSubmit}
            className="p-6 sm:p-7 border-b border-slate-200 lg:border-b-0 lg:border-r"
          >
            <div className="mb-4 flex items-center gap-2">
              <Disc className="h-4 w-4 text-[#E3151A]" />
              <h2 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-slate-600">
                Buscá neumáticos por <span className="font-black text-slate-950">Aro</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[0.9fr_1.3fr_auto] gap-2.5 items-end">
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Aro / Rodado
                </label>
                <div className="relative">
                  <select
                    aria-label="Seleccionar rodado o aro"
                    value={rRim}
                    onChange={(e) => {
                      setRRim(e.target.value);
                      setRWidthAspect("");
                    }}
                    className={selectCls}
                  >
                    <option value="">Aro</option>
                    {allAvailableRims.map((r) => (
                      <option key={r} value={r}>
                        Rodado {r}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
                  Ancho / Altura
                </label>
                <div className="relative">
                  <select
                    aria-label="Seleccionar ancho y altura del rodado"
                    value={rWidthAspect}
                    onChange={(e) => setRWidthAspect(e.target.value)}
                    disabled={!rRim}
                    className={selectCls}
                  >
                    <option value="">{rRim ? "Todas las medidas" : "Seleccione"}</option>
                    {availableWidthAspectForRim.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E3151A]" />
                </div>
              </div>

              <button type="submit" disabled={!rRim} className={`${actionBtnCls} h-[42px]`}>
                Buscar
              </button>
            </div>
          </form>

          {/* CUADRANTE 4: BÚSQUEDA INTELIGENTE */}
          <div ref={smartBoxRef} className="relative p-6 sm:p-7">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#E3151A]" />
              <h2 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-slate-600">
                Búsqueda <span className="font-black text-slate-950">Inteligente de Neumáticos</span>
              </h2>
            </div>

            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500 pl-2">
              Medida, marca, modelo o código SKU
            </label>
            <form
              onSubmit={handleSmartSubmit}
              className="relative flex items-center rounded-full border border-slate-300 bg-white pl-4 pr-2 py-1 shadow-sm focus-within:border-[#E3151A] focus-within:ring-2 focus-within:ring-[#E3151A]/20 transition"
            >
              <input
                ref={smartInputRef}
                type="text"
                value={smartQuery}
                onFocus={() => setSmartOpen(true)}
                onChange={(e) => {
                  setSmartQuery(e.target.value);
                  setSmartOpen(true);
                }}
                onKeyDown={handleSmartKeyDown}
                placeholder="Buscá por medida, marca, modelo o código (ej: 205/55R16 o LR-FIR-17-...)"
                aria-label="Búsqueda inteligente de neumáticos"
                autoComplete="off"
                className="w-full bg-transparent py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {smartQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSmartQuery("");
                    setHighlightedIdx(-1);
                    smartInputRef.current?.focus();
                  }}
                  aria-label="Limpiar búsqueda"
                  className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Ejecutar búsqueda inteligente"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E3151A] text-white hover:bg-red-700 transition cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            </form>

            {/* Dropdown predictivo en vivo */}
            {smartOpen && smartQuery.trim().length > 0 && (
              <div className="absolute left-6 right-6 top-[calc(100%-8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                {navigableItems.length > 0 ? (
                  <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
                    {smartResult.brandMatches.length > 0 && (
                      <div className="p-2.5 bg-slate-50/90">
                        <div className="px-2 pb-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                          Marcas encontradas
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {smartResult.brandMatches.map((b, bIdx) => (
                            <button
                              key={b.brand}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => triggerBrandPick(b.brand)}
                              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                                highlightedIdx === bIdx
                                  ? "border-[#E3151A] bg-red-50 text-[#E3151A]"
                                  : "border-slate-200 bg-white text-slate-800 hover:border-[#E3151A]"
                              }`}
                            >
                              <BrandLogo brand={b.brand} className="h-4 w-auto max-w-[54px] object-contain" />
                              <span>{b.brand}</span>
                              <span className="text-[10px] font-semibold text-slate-400">({b.count})</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {smartResult.suggestions.length > 0 && (
                      <div className="p-1.5">
                        <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                          {smartResult.strictMatches.length > 0 ? "Coincidencias exactas" : "Sugerencias"}
                        </div>
                        {smartResult.suggestions.map((m, idx) => {
                          const flatIdx = smartResult.brandMatches.length + idx;
                          const p = m.product;
                          const thumb = p.image_url || "/images/continental-premiumcontact-7.webp";
                          const priceNum = Number(p.price_ars) || 0;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => triggerProductPick(p)}
                              className={`w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                                highlightedIdx === flatIdx ? "bg-red-50" : "hover:bg-slate-50"
                              }`}
                            >
                              <img
                                src={thumb}
                                alt={`${p.brand} ${p.model}`}
                                className="h-11 w-11 rounded-lg bg-slate-100 object-contain p-1 shrink-0"
                                onError={(e) => {
                                  const el = e.currentTarget;
                                  if (!el.src.endsWith("/images/continental-premiumcontact-7.webp")) {
                                    el.src = "/images/continental-premiumcontact-7.webp";
                                  }
                                }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-extrabold text-slate-900">
                                  {p.brand} {p.model}
                                </div>
                                <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5 flex-wrap">
                                  <span>{cleanTireSize(p.size)}</span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    · {getProductSku(p, settings?.category_images)}
                                  </span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                {priceNum > 0 && (
                                  <div className="text-xs font-black text-[#E3151A]">
                                    {format(priceNum)}
                                  </div>
                                )}
                                <ArrowRight className="ml-auto mt-0.5 h-3.5 w-3.5 text-slate-400" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No encontramos coincidencias exactas para <strong>"{smartQuery}"</strong>. Probá buscar por medida (ej: 205/55R16) o marca (ej: Continental, Michelin, Pirelli).
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
