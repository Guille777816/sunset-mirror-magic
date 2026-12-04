import React, { useState, useMemo, useRef, useEffect } from "react";
import { Search, ChevronDown, ChevronUp, X, ArrowRight, Tag } from "lucide-react";
import { cleanTireSize } from "@/lib/utils";
import { useCurrency } from "@/lib/currency";
import { BrandLogo } from "./BrandLogo";
import {
  buildSmartSearchIndex,
  resolveSmartSearch,
  type SearchableTireProduct,
} from "@/lib/tire-search";

interface InteractiveTireSearchProps {
  products: SearchableTireProduct[];
  onSearch: (measure: { width?: string; aspect?: string; rim?: string }) => void;
  onSelectBrand?: (brand: string) => void;
  onSelectProduct?: (product: SearchableTireProduct) => void;
  onTextSearch?: (query: string, measure?: { width?: string; aspect?: string; rim?: string } | null) => void;
  className?: string;
}

// Medidas estándar de neumáticos Mercosur para garantizar que el buscador SIEMPRE
// tenga opciones operativas incluso si la base de datos está cargando o tarda en responder.
const DEFAULT_PASSENGER_WIDTHS = [
  "145", "155", "165", "170", "175", "185", "195", "205", "215", "225", "235", "245", "255", "265", "275", "285", "295", "305", "315"
];
const DEFAULT_COMMERCIAL_WIDTHS = [
  "7.50", "8.25", "9.00", "10.00", "10.5", "11.00", "11L", "11.2", "12.00", "12.4", "12.5", "12.5L", "13.6", "14.9", "16.9", "18.4", "23.1", "295", "315", "385"
];
const DEFAULT_ASPECTS = [
  "25", "30", "35", "40", "45", "50", "55", "60", "65", "70", "75", "80", "85"
];
const DEFAULT_RIMS = [
  "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "22.5", "24"
];

export function InteractiveTireSearch({
  products,
  onSearch,
  onSelectBrand,
  onSelectProduct,
  onTextSearch,
  className = "",
}: InteractiveTireSearchProps) {
  const { format } = useCurrency();
  const [selectedWidth, setSelectedWidth] = useState<string>("");
  const [selectedAspect, setSelectedAspect] = useState<string>("");
  const [selectedRim, setSelectedRim] = useState<string>("");

  // Smart search bar state (marca, medida + modelo, o búsqueda libre)
  const [smartQuery, setSmartQuery] = useState<string>("");
  const [smartOpen, setSmartOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const smartInputRef = useRef<HTMLInputElement>(null);

  // Which dropdown is open: "width" | "aspect" | "rim" | null
  const [openStep, setOpenStep] = useState<"width" | "aspect" | "rim" | null>(null);

  // Search filter query inside the currently open dropdown tray
  const [trayFilterQuery, setTrayFilterQuery] = useState("");

  const containerRef = useRef<HTMLDivElement>(null);

  // Índice inteligente precomputado para búsqueda instantánea por marca, medida y modelo
  const smartIndex = useMemo(() => buildSmartSearchIndex(products), [products]);
  const smartResult = useMemo(
    () => resolveSmartSearch(smartIndex, smartQuery, 6),
    [smartIndex, smartQuery]
  );

  // Lista plana de ítems navegables por teclado en el desplegable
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

  // Estado del "relojito" automático que rota entre Ancho (175) -> Alto (70) -> Aro (14)
  const [activeGuideIndex, setActiveGuideIndex] = useState<number>(1); // 0: Ancho, 1: Alto, 2: Aro
  const isInteracting = openStep !== null || smartOpen;

  useEffect(() => {
    if (isInteracting) return;
    const interval = setInterval(() => {
      setActiveGuideIndex((prev) => (prev + 1) % 3);
    }, 2800);
    return () => clearInterval(interval);
  }, [isInteracting]);

  // Si el usuario abre un paso manualmente, sincronizamos el dibujo
  useEffect(() => {
    if (openStep === "width") setActiveGuideIndex(0);
    else if (openStep === "aspect") setActiveGuideIndex(1);
    else if (openStep === "rim") setActiveGuideIndex(2);
  }, [openStep]);

  // Cerrar al clickear afuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenStep(null);
        setSmartOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const triggerBrandPick = (brand: string) => {
    setSmartQuery(brand);
    setSmartOpen(false);
    setOpenStep(null);
    if (onSelectBrand) {
      onSelectBrand(brand);
    } else if (onTextSearch) {
      onTextSearch(brand, null);
    }
  };

  const triggerProductPick = (product: SearchableTireProduct) => {
    setSmartOpen(false);
    setOpenStep(null);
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
      if (picked.kind === "brand") {
        triggerBrandPick(picked.brand);
      } else {
        triggerProductPick(picked.product);
      }
      return;
    }

    setSmartOpen(false);
    setOpenStep(null);

    if (smartResult.intent === "brand" && smartResult.exactBrand && onSelectBrand) {
      onSelectBrand(smartResult.exactBrand.brand);
      return;
    }

    if (smartResult.intent === "direct_product" && smartResult.directProduct && onSelectProduct) {
      onSelectProduct(smartResult.directProduct);
      return;
    }

    if (smartResult.intent === "measure" && smartResult.measure) {
      setSelectedWidth(smartResult.measure.width || "");
      setSelectedAspect(smartResult.measure.aspect || "");
      setSelectedRim(smartResult.measure.rim || "");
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

  // Parsear medidas de productos
  const parsedTires = useMemo(() => {
    const list: Array<{ w: string; h: string; r: string; isCommercial: boolean }> = [];
    products.forEach((p) => {
      const s = cleanTireSize(p.size);
      if (!s) return;

      const m1 = s.match(/([0-9]{3})\s*(?:\/|-)\s*([0-9]{2}(?:\.[0-9])?)\s*(?:R|Z?R|-)?\s*([0-9]{2}(?:\.[0-9])?)/i);
      if (m1) {
        const wNum = parseInt(m1[1]);
        const rNum = parseFloat(m1[3]);
        // Cubiertas de camionetas / 4x4 (ej: 285/70R17, 315/70R17) van en Pasajero/SUV/Pickup.
        // Solo aros de camión (>= 19.5 como 295/80R22.5) o anchos gigantes (>= 385) son comerciales.
        const isCommercial = rNum >= 19.5 || wNum >= 385;
        list.push({ w: m1[1], h: m1[2], r: m1[3], isCommercial });
        return;
      }

      const m2 = s.match(/([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*(?:X|\/)\s*([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*(?:R|-|\s)?\s*([0-9]{2}(?:\.[0-9])?)/i);
      if (m2) {
        const isAgroOrComm = p.category === "agricolas" || p.category === "industriales" || p.category === "camiones" || (p.categories && (p.categories.includes("agricolas") || p.categories.includes("industriales") || p.categories.includes("camiones")));
        const isCommercial = isAgroOrComm || parseFloat(m2[1]) <= 20;
        list.push({ w: m2[1], h: m2[2], r: m2[3], isCommercial: !!isCommercial });
        return;
      }

      const m3 = s.match(/([0-9]{1,2}(?:\.[0-9]{2})?)\s*R\s*([0-9]{2}(?:\.[0-9])?)/i);
      if (m3) {
        list.push({ w: m3[1], h: "STD", r: m3[2], isCommercial: true });
        return;
      }

      // Medidas agrícolas de implemento (ej: 11L-15, 11L 15, 11L-15SL, 12.5L-15)
      const mAgroL = s.match(/([0-9]{1,2}(?:\.[0-9]+)?L)\s*(?:-|x|\/|\s)\s*([0-9]{1,2}(?:\.[0-9]+)?)(?:SL|TL)?/i);
      if (mAgroL) {
        list.push({ w: mAgroL[1].toUpperCase(), h: "STD", r: mAgroL[2], isCommercial: true });
        return;
      }

      // Medidas agrícolas tradicionales (ej: 14.9-28, 18.4-34, 23.1-26, 12.4-24)
      const mAgroStd = s.match(/([0-9]{1,2}(?:\.[0-9]+)?)\s*(?:-|\/)\s*([0-9]{1,2}(?:\.[0-9]+)?)/i);
      if (mAgroStd && parseFloat(mAgroStd[2]) >= 12) {
        list.push({ w: mAgroStd[1], h: "STD", r: mAgroStd[2], isCommercial: true });
        return;
      }
    });
    return list;
  }, [products]);

  // Anchos disponibles con fallback robusto
  const { passengerWidths, commercialWidths } = useMemo(() => {
    const pass = new Set<string>();
    const comm = new Set<string>();
    parsedTires.forEach((t) => {
      if (t.isCommercial) comm.add(t.w);
      else pass.add(t.w);
    });
    const sortFn = (a: string, b: string) => parseFloat(a) - parseFloat(b);
    const passArr = Array.from(pass).sort(sortFn);
    const commArr = Array.from(comm).sort(sortFn);
    return {
      passengerWidths: passArr.length > 0 ? passArr : DEFAULT_PASSENGER_WIDTHS,
      commercialWidths: commArr.length > 0 ? commArr : DEFAULT_COMMERCIAL_WIDTHS,
    };
  }, [parsedTires]);

  // Perfiles disponibles con fallback robusto
  const availableAspects = useMemo(() => {
    const aspects = new Set<string>();
    parsedTires.forEach((t) => {
      if (!selectedWidth || t.w === selectedWidth) {
        if (t.h !== "STD") aspects.add(t.h);
      }
    });
    const arr = Array.from(aspects).sort((a, b) => parseFloat(a) - parseFloat(b));
    return arr.length > 0 ? arr : DEFAULT_ASPECTS;
  }, [parsedTires, selectedWidth]);

  // Aros disponibles con fallback robusto
  const availableRims = useMemo(() => {
    const rims = new Set<string>();
    parsedTires.forEach((t) => {
      const matchW = !selectedWidth || t.w === selectedWidth;
      const matchH = !selectedAspect || t.h === selectedAspect;
      if (matchW && matchH) rims.add(t.r);
    });
    const arr = Array.from(rims).sort((a, b) => parseFloat(a) - parseFloat(b));
    return arr.length > 0 ? arr : DEFAULT_RIMS;
  }, [parsedTires, selectedWidth, selectedAspect]);

  // Detección automática si el usuario escribe una medida completa (ej: 205/55R16, 10.5 x 16, 11L 15)
  const detectedFullMeasure = useMemo(() => {
    if (!trayFilterQuery || trayFilterQuery.trim().length < 4) return null;
    let clean = trayFilterQuery.trim();
    clean = clean.replace(/(\d+),(\d+)/g, "$1.$2");

    // Medidas de 3 partes métricas/decimales (ej: 205/55R16, 205 55 16, 10.5/65-16, 31x10.50R15)
    const m3Part = clean.match(/^(\d{1,3}(?:\.\d+)?)\s*(?:[\/\-xX\s]+)\s*(\d{1,2}(?:\.[0-9]+)?)\s*(?:Z?R\s*|[\/\-xX\s]+)\s*(\d{1,2}(?:\.[0-9])?)\b/i);
    if (m3Part) {
      return { width: m3Part[1], aspect: m3Part[2], rim: m3Part[3] };
    }

    // Detección de medidas agrícolas de implemento con L (ej: 11L 15L, 11L 15, 11L-15, 11L-15SL, 12.5L-15)
    const mAgroFull = clean.match(/^(\d{1,2}(?:\.\d+)?L)\s*(?:[\/\-\sx]*)\s*(\d{1,2})(?:[SL|TL|L|\s]*)$/i);
    if (mAgroFull) {
      return { width: mAgroFull[1].toUpperCase(), aspect: "STD", rim: mAgroFull[2] };
    }
    const mAgroFull2 = clean.match(/^(\d{1,2}L)[\s\-]*(\d{1,2})L?$/i);
    if (mAgroFull2) {
      return { width: mAgroFull2[1].toUpperCase(), aspect: "STD", rim: mAgroFull2[2] };
    }

    // Detección de medidas de 2 partes (ej: 10.5 x 16, 10.5x16, 10.5-16, 10.5 16, 14.9-28, 18.4-34, 12.4-24)
    const m2Part = clean.match(/^(\d{1,2}(?:\.\d+)?L?)\s*(?:[xX\/\-\s]+)\s*(\d{1,2}(?:\.[0-9])?)\s*(?:SL|TL|L)?$/i);
    if (m2Part) {
      return { width: m2Part[1].toUpperCase(), aspect: "STD", rim: m2Part[2] };
    }

    return null;
  }, [trayFilterQuery]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (detectedFullMeasure) {
        setSelectedWidth(detectedFullMeasure.width);
        setSelectedAspect(detectedFullMeasure.aspect);
        setSelectedRim(detectedFullMeasure.rim);
        setOpenStep(null);
        setTrayFilterQuery("");
        onSearch(detectedFullMeasure);
        return;
      }
      const q = trayFilterQuery.trim();
      if (!q) return;

      if (openStep === "width") {
        const matches = [...passengerWidths, ...commercialWidths].filter((w) => w.toUpperCase().includes(q.toUpperCase()));
        if (matches.length > 0) {
          handleSelectWidth(matches[0]);
        } else if (/^\d{1,3}(?:\.\d+)?L?$/i.test(q)) {
          handleSelectWidth(q.toUpperCase());
        }
      } else if (openStep === "aspect") {
        const matches = availableAspects.filter((h) => h.includes(q));
        if (matches.length > 0) {
          handleSelectAspect(matches[0]);
        } else if (/^\d{2}$/.test(q)) {
          handleSelectAspect(q);
        }
      } else if (openStep === "rim") {
        const matches = availableRims.filter((r) => r.includes(q));
        if (matches.length > 0) {
          handleSelectRim(matches[0]);
        } else if (/^\d{1,2}(?:\.\d+)?$/.test(q)) {
          handleSelectRim(q);
        }
      }
    }
  };

  // Manejo de selección secuencial automática
  const handleSelectWidth = (w: string) => {
    setSelectedWidth(w);
    setSelectedAspect("");
    setSelectedRim("");
    setTrayFilterQuery("");
    // Si es una medida agrícola de implemento con sufijo 'L' (ej: 11L, 12.5L), no lleva perfil -> saltar directo al Aro
    if (w.toUpperCase().endsWith("L")) {
      setTimeout(() => {
        setOpenStep("rim");
      }, 120);
    } else {
      setTimeout(() => {
        setOpenStep("aspect");
      }, 120);
    }
  };

  const handleSelectAspect = (h: string) => {
    setSelectedAspect(h);
    setSelectedRim("");
    setTrayFilterQuery("");
    setTimeout(() => {
      setOpenStep("rim");
    }, 120);
  };

  const handleSelectRim = (r: string) => {
    setSelectedRim(r);
    setOpenStep(null);
    setTrayFilterQuery("");
    const isAgroL = selectedWidth && selectedWidth.toUpperCase().endsWith("L");
    onSearch({
      width: selectedWidth || undefined,
      aspect: isAgroL ? "STD" : (selectedAspect || undefined),
      rim: r || undefined,
    });
  };

  const clearWidth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedWidth("");
    setSelectedAspect("");
    setSelectedRim("");
    setOpenStep("width");
  };

  const clearAspect = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedAspect("");
    setSelectedRim("");
    setOpenStep("aspect");
  };

  const clearRim = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedRim("");
    setOpenStep("rim");
  };

  const handleManualSearch = () => {
    setOpenStep(null);
    onSearch({
      width: selectedWidth || undefined,
      aspect: selectedAspect || undefined,
      rim: selectedRim || undefined,
    });
  };

  // Configuración de los 3 pasos de la infografía dinámica estilo reloj de XBRI
  const guideSteps = [
    {
      key: "width",
      val: selectedWidth || "175",
      label: "ANCHO",
      lineY: 62,
      targetX: 200,
      targetY: 62,
    },
    {
      key: "aspect",
      val: selectedAspect || "70",
      label: "ALTO",
      lineY: 82,
      targetX: 236,
      targetY: 82,
    },
    {
      key: "rim",
      val: selectedRim || "14",
      label: "ARO",
      lineY: 104,
      targetX: 270,
      targetY: 104,
    },
  ];

  const currentGuide = guideSteps[activeGuideIndex];

  return (
    <div ref={containerRef} className={`relative w-full max-w-5xl mx-auto z-30 px-2 sm:px-4 ${className}`}>
      {/* Marco principal Glassmorphism idéntico a XBRI */}
      <div className="relative overflow-visible rounded-[32px] sm:rounded-[38px] border border-white/20 bg-black/20 backdrop-blur-[6px] p-6 sm:p-10 md:p-12 shadow-[0_30px_70px_rgba(0,0,0,0.35)] transition-all">
        {/* Título idéntico a XBRI */}
        <h2 className="mb-6 text-center text-2xl sm:text-3xl md:text-[38px] font-black uppercase tracking-[0.06em] text-white drop-shadow-md">
          BUSCAR EL NEUMÁTICO IDEAL
        </h2>

        {/* ────────────────── BUSCADOR INTELIGENTE POR MARCA, MODELO O MEDIDA ────────────────── */}
        <div className="relative mb-6 z-40">
          <form
            onSubmit={handleSmartSubmit}
            className="flex items-center rounded-full bg-white p-1.5 pl-4 sm:pl-5 shadow-[0_12px_35px_rgba(0,0,0,0.35)] ring-2 ring-white/40 focus-within:ring-[#E3151A] transition"
          >
            <Search className="h-5 w-5 text-[#E3151A] shrink-0 mr-2.5" />
            <input
              ref={smartInputRef}
              type="text"
              value={smartQuery}
              onFocus={() => {
                setOpenStep(null);
                setSmartOpen(true);
              }}
              onChange={(e) => {
                setSmartQuery(e.target.value);
                setSmartOpen(true);
              }}
              onKeyDown={handleSmartKeyDown}
              placeholder="Buscá por marca o modelo (ej: Continental, XBRI, 225/75R16 Ecocontact Premium)"
              aria-label="Buscar neumáticos por marca, modelo o medida"
              autoComplete="off"
              className="w-full bg-transparent py-2 text-sm sm:text-[15px] font-semibold text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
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
                className="p-1.5 mr-1 rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800 transition"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              className="shrink-0 flex items-center gap-1.5 rounded-full bg-[#E3151A] hover:bg-red-700 px-5 sm:px-6 py-2.5 text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-md transition active:scale-[0.98]"
            >
              <Search className="h-3.5 w-3.5 sm:hidden" />
              <span className="hidden sm:inline">Buscar</span>
            </button>
          </form>

          {/* Desplegable instantáneo de Marcas y Modelos Directos */}
          {smartOpen && (
            <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl bg-white border border-neutral-200 shadow-[0_24px_60px_rgba(0,0,0,0.4)] overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150">
              {!smartQuery.trim() ? (
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-black uppercase tracking-widest text-neutral-400">
                      Marcas disponibles (clic para ver todos los modelos)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSmartOpen(false)}
                      className="text-xs font-bold text-neutral-400 hover:text-neutral-700"
                    >
                      Cerrar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {smartIndex.brands.slice(0, 12).map((b) => (
                      <button
                        key={b.brand}
                        type="button"
                        onClick={() => triggerBrandPick(b.brand)}
                        className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:border-[#E3151A] hover:bg-red-50 px-3 py-1.5 text-xs font-extrabold uppercase text-neutral-800 transition"
                      >
                        <span>{b.brand}</span>
                        <span className="text-[10px] font-bold text-neutral-400">({b.count})</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] text-neutral-500">
                    Tip: escribí una marca como <strong>Continental</strong> o una medida + modelo como{" "}
                    <strong>225/75R16 Ecocontact Premium</strong> para ir directo.
                  </p>
                </div>
              ) : (
                <div className="max-h-[400px] overflow-y-auto divide-y divide-neutral-100">
                  {/* 1. Marcas coincidentes */}
                  {smartResult.brandMatches.length > 0 && (
                    <div className="p-3 bg-neutral-50/80">
                      <div className="px-2 pb-1.5 text-[10px] font-black uppercase tracking-widest text-neutral-400">
                        Marcas encontradas
                      </div>
                      <div className="space-y-1">
                        {smartResult.brandMatches.map((b, idx) => {
                          const isActive = highlightedIdx === idx;
                          return (
                            <button
                              key={b.brand}
                              type="button"
                              onClick={() => triggerBrandPick(b.brand)}
                              className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                                isActive
                                  ? "bg-red-50 ring-1 ring-[#E3151A]"
                                  : "hover:bg-white hover:shadow-xs"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white border border-neutral-200 text-[#E3151A]">
                                  <Tag className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <BrandLogo brand={b.brand} className="h-4 w-auto max-w-[80px]" />
                                    <span className="text-sm font-black uppercase text-neutral-900 truncate">
                                      {b.brand}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-neutral-500">
                                    Ver todos los neumáticos de {b.brand}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-neutral-900 px-3 py-1 text-[11px] font-bold text-white">
                                {b.count} modelos <ArrowRight className="h-3 w-3" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. Modelos directos */}
                  {smartResult.suggestions.length > 0 && (
                    <div className="p-3">
                      <div className="px-2 pb-1.5 flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                          {smartResult.strictMatches.length > 0
                            ? "Modelos encontrados (clic para ir directo)"
                            : "Coincidencias cercanas"}
                        </span>
                        {smartResult.strictMatches.length > 0 && (
                          <span className="text-[10px] font-bold text-emerald-600">
                            {smartResult.strictMatches.length} coincidencia
                            {smartResult.strictMatches.length !== 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {smartResult.suggestions.map((m, idx) => {
                          const flatIdx = smartResult.brandMatches.length + idx;
                          const isActive = highlightedIdx === flatIdx;
                          const p = m.product;
                          const priceArs = Number(p.price_ars) || 0;
                          const transferPrice = Math.round(priceArs * 0.85);
                          const thumb = p.image_url || "/images/featured/fastway.webp";
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => triggerProductPick(p)}
                              className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition ${
                                isActive
                                  ? "bg-red-50 ring-1 ring-[#E3151A]"
                                  : "hover:bg-neutral-50"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="h-11 w-11 shrink-0 rounded-lg border border-neutral-200 bg-neutral-50 p-1 flex items-center justify-center overflow-hidden">
                                  <img
                                    src={thumb}
                                    alt={`${p.brand || ""} ${p.model || ""}`}
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    className="max-h-full max-w-full object-contain"
                                    onError={(e) => {
                                      const el = e.currentTarget;
                                      if (!el.src.endsWith("/images/featured/fastway.webp")) {
                                        el.src = "/images/featured/fastway.webp";
                                      }
                                    }}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {p.brand && (
                                      <span className="text-[10px] font-black uppercase tracking-wide text-[#E3151A]">
                                        {p.brand}
                                      </span>
                                    )}
                                    {p.size && (
                                      <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                        {cleanTireSize(p.size)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-sm font-bold text-neutral-900 truncate">
                                    {p.model || p.size}
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                {priceArs > 0 && (
                                  <div className="text-xs sm:text-sm font-black text-emerald-600">
                                    {format(transferPrice)}
                                  </div>
                                )}
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-neutral-500">
                                  Ir al modelo <ArrowRight className="h-3 w-3 text-[#E3151A]" />
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. Sin resultados */}
                  {smartResult.brandMatches.length === 0 && smartResult.suggestions.length === 0 && (
                    <div className="p-5 text-center space-y-2">
                      <p className="text-sm font-bold text-neutral-800">
                        No encontramos un modelo exacto para "{smartQuery.trim()}"
                      </p>
                      <p className="text-xs text-neutral-500">
                        Probá escribir solo la marca (ej: Continental, XBRI, Pirelli) o la medida (ej: 225/75R16).
                      </p>
                    </div>
                  )}

                  {/* 4. Pie: Ver todos los resultados en el catálogo */}
                  {(smartResult.strictMatches.length > 1 ||
                    (smartResult.strictMatches.length === 0 && smartResult.measure)) && (
                    <div className="p-2.5 bg-neutral-50 flex flex-wrap items-center justify-between gap-2">
                      {smartResult.strictMatches.length > 1 && onTextSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setSmartOpen(false);
                            onTextSearch(
                              smartQuery.trim(),
                              smartResult.measure
                                ? {
                                    width: smartResult.measure.width,
                                    aspect: smartResult.measure.aspect,
                                    rim: smartResult.measure.rim,
                                  }
                                : null
                            );
                          }}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-neutral-900 hover:bg-[#E3151A] px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition"
                        >
                          Ver los {smartResult.strictMatches.length} resultados para "{smartQuery.trim()}"
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {smartResult.strictMatches.length === 0 && smartResult.measure && (
                        <button
                          type="button"
                          onClick={() => {
                            setSmartOpen(false);
                            onSearch({
                              width: smartResult.measure!.width,
                              aspect: smartResult.measure!.aspect,
                              rim: smartResult.measure!.rim,
                            });
                          }}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-neutral-900 hover:bg-[#E3151A] px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition"
                        >
                          Ver todas las cubiertas medida {smartResult.measure.width}
                          {smartResult.measure.aspect && smartResult.measure.aspect !== "STD"
                            ? `/${smartResult.measure.aspect}`
                            : ""}
                          {smartResult.measure.rim ? `R${smartResult.measure.rim}` : ""}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Separador sutil entre búsqueda libre y selector por medida */}
        <div className="flex items-center gap-3 mb-5">
          <div className="h-px flex-1 bg-white/15" />
          <span className="text-[10px] font-bold uppercase tracking-[1.6px] text-white/75">
            o buscá por medida paso a paso
          </span>
          <div className="h-px flex-1 bg-white/15" />
        </div>

        {/* Fila de Selectores */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[1fr_1fr_1fr_180px] gap-3.5 items-end">
          {/* 1. ANCHO */}
          <div className="relative">
            <span className="block text-[11px] font-bold uppercase tracking-[1.2px] text-white/90 mb-1.5 ml-2.5">
              ANCHO
            </span>
            <button
              type="button"
              onClick={() => {
                setSmartOpen(false);
                setTrayFilterQuery("");
                setOpenStep(openStep === "width" ? null : "width");
              }}
              className={`w-full flex items-center justify-between rounded-full bg-white px-5 py-3 text-sm font-semibold text-neutral-900 shadow-md transition hover:bg-neutral-50 ${
                openStep === "width" ? "ring-2 ring-white" : ""
              }`}
            >
              <span className="truncate">{selectedWidth || "Seleccionar"}</span>
              <div className="flex items-center gap-1.5 shrink-0 ml-1">
                {selectedWidth && (
                  <span
                    onClick={clearWidth}
                    className="p-0.5 rounded-full hover:bg-neutral-200 text-neutral-400 hover:text-neutral-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </span>
                )}
                {openStep === "width" ? (
                  <ChevronUp className="h-4 w-4 text-neutral-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-neutral-400" />
                )}
              </div>
            </button>
          </div>

          {/* 2. ALTURA */}
          <div className="relative">
            <span className="block text-[11px] font-bold uppercase tracking-[1.2px] text-white/90 mb-1.5 ml-2.5">
              ALTURA
            </span>
            <button
              type="button"
              onClick={() => {
                setSmartOpen(false);
                setTrayFilterQuery("");
                setOpenStep(openStep === "aspect" ? null : "aspect");
              }}
              className={`w-full flex items-center justify-between rounded-full bg-white px-5 py-3 text-sm font-semibold text-neutral-900 shadow-md transition hover:bg-neutral-50 ${
                openStep === "aspect" ? "ring-2 ring-white" : ""
              }`}
            >
              <span className="truncate">{selectedAspect || "Seleccionar"}</span>
              <div className="flex items-center gap-1.5 shrink-0 ml-1">
                {selectedAspect && (
                  <span
                    onClick={clearAspect}
                    className="p-0.5 rounded-full hover:bg-neutral-200 text-neutral-400 hover:text-neutral-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </span>
                )}
                {openStep === "aspect" ? (
                  <ChevronUp className="h-4 w-4 text-neutral-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-neutral-400" />
                )}
              </div>
            </button>
          </div>

          {/* 3. ARO */}
          <div className="relative">
            <span className="block text-[11px] font-bold uppercase tracking-[1.2px] text-white/90 mb-1.5 ml-2.5">
              ARO
            </span>
            <button
              type="button"
              onClick={() => {
                setSmartOpen(false);
                setTrayFilterQuery("");
                setOpenStep(openStep === "rim" ? null : "rim");
              }}
              className={`w-full flex items-center justify-between rounded-full bg-white px-5 py-3 text-sm font-semibold text-neutral-900 shadow-md transition hover:bg-neutral-50 ${
                openStep === "rim" ? "ring-2 ring-white" : ""
              }`}
            >
              <span className="truncate">{selectedRim ? `Aro ${selectedRim}` : "Seleccionar"}</span>
              <div className="flex items-center gap-1.5 shrink-0 ml-1">
                {selectedRim && (
                  <span
                    onClick={clearRim}
                    className="p-0.5 rounded-full hover:bg-neutral-200 text-neutral-400 hover:text-neutral-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </span>
                )}
                {openStep === "rim" ? (
                  <ChevronUp className="h-4 w-4 text-neutral-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-neutral-400" />
                )}
              </div>
            </button>
          </div>

          {/* 4. BOTÓN BUSCAR */}
          <div>
            <button
              type="button"
              onClick={handleManualSearch}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-white py-3 px-6 text-sm font-black uppercase tracking-wider text-neutral-900 shadow-lg hover:bg-neutral-100 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              <Search className="h-4 w-4 text-neutral-700" />
              BUSCAR
            </button>
          </div>
        </div>

        {/* ────────────────── INFOGRAFÍA DINÁMICA IDÉNTICA A XBRI CON RELOJ AUTOMÁTICO ────────────────── */}
        <div className="mt-12 pt-6 flex flex-col md:flex-row items-center justify-between gap-6 border-t border-white/10 relative">
          {/* Ilustración de neumático idéntica a XBRI */}
          <div className="flex items-center gap-4 w-full md:w-auto relative">
            <svg viewBox="0 0 340 180" className="w-72 sm:w-84 md:w-96 h-auto shrink-0 select-none overflow-visible" fill="none">
              <defs>
                {/* Arco exacto que recorre el flanco del neumático */}
                <path id="tireTextArc" d="M 50 170 A 135 135 0 0 1 290 170" fill="none" />
              </defs>

              {/* Banda de rodamiento externa con ranuras */}
              <path
                d="M 15 170 A 170 170 0 0 1 325 170"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.9"
              />
              <path
                d="M 28 170 A 155 155 0 0 1 312 170"
                stroke="white"
                strokeWidth="2"
                strokeDasharray="4 6"
                opacity="0.5"
              />
              {/* Flanco exterior donde va escrita la medida */}
              <path
                d="M 42 170 A 142 142 0 0 1 298 170"
                stroke="white"
                strokeWidth="2"
                opacity="0.85"
              />

              {/* Texto en el flanco con el resaltado dinámico en ROJO */}
              <text fontSize="14" fontWeight="900" letterSpacing="2">
                <textPath href="#tireTextArc" startOffset="18%">
                  <tspan
                    fill={activeGuideIndex === 0 ? "#E3151A" : "white"}
                    className="transition-colors duration-500 font-black"
                  >
                    175
                  </tspan>
                  <tspan fill="white">/</tspan>
                  <tspan
                    fill={activeGuideIndex === 1 ? "#E3151A" : "white"}
                    className="transition-colors duration-500 font-black"
                  >
                    70
                  </tspan>
                  <tspan fill="white">R</tspan>
                  <tspan
                    fill={activeGuideIndex === 2 ? "#E3151A" : "white"}
                    className="transition-colors duration-500 font-black"
                  >
                    14
                  </tspan>
                  <tspan fill="white" opacity="0.8" fontSize="12" letterSpacing="1">
                    {" "}84T FASTWAY
                  </tspan>
                </textPath>
              </text>

              {/* Borde inferior del flanco */}
              <path
                d="M 62 170 A 120 120 0 0 1 278 170"
                stroke="white"
                strokeWidth="1.5"
                opacity="0.75"
              />
              {/* Aro de la llanta */}
              <path
                d="M 75 170 A 108 108 0 0 1 265 170"
                stroke="white"
                strokeWidth="2.5"
                opacity="0.95"
              />

              {/* Línea horizontal continua blanca que va desde la cubierta hacia el número (idéntica a XBRI) */}
              <line
                x1={currentGuide.targetX}
                y1={currentGuide.lineY}
                x2="380"
                y2={currentGuide.lineY}
                stroke="white"
                strokeWidth="2"
                className="transition-all duration-700 ease-in-out"
              />
            </svg>
          </div>

          {/* Bloque dinámico de la derecha: Título + Número Gigante único (relojito) */}
          <div className="flex flex-col items-center sm:items-end justify-center w-full md:w-auto text-center sm:text-right pr-2 sm:pr-8">
            <span className="text-[11px] font-bold uppercase tracking-[1.4px] text-white/70 block mb-2">
              COMO CONOCER LA MEDIDA DE SUS CUBIERTAS
            </span>

            {/* Número que va cambiando automáticamente con animación */}
            <div
              key={activeGuideIndex}
              className="animate-in fade-in slide-in-from-right-4 duration-300 flex flex-col items-center sm:items-end"
            >
              <div className="text-6xl sm:text-7xl md:text-8xl font-black text-white tracking-tight leading-none">
                {currentGuide.val}
              </div>
              <div className="text-xs sm:text-sm font-black uppercase tracking-[2px] text-white/80 mt-2">
                {currentGuide.label}
              </div>
            </div>

            {/* Indicadores de bolitas/steps debajo del número */}
            <div className="flex items-center gap-2 mt-4">
              {[0, 1, 2].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveGuideIndex(idx)}
                  className={`h-2 rounded-full transition-all duration-500 ${
                    activeGuideIndex === idx ? "w-8 bg-[#E3151A]" : "w-2 bg-white/30 hover:bg-white/60"
                  }`}
                  aria-label={`Paso ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ────────────────── BANDEJA FLOTANTE INFERIOR ESTILO XBRI ────────────────── */}
        {openStep && (
          <div className="mt-6 rounded-2xl bg-white p-5 sm:p-6 shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-neutral-100 animate-in fade-in zoom-in-95 duration-150">
            {/* Input de filtro predictivo dentro de la bandeja con soporte para Enter y medida directa */}
            <div className="relative mb-4">
              <input
                type="text"
                autoFocus
                placeholder={
                  openStep === "width"
                    ? "Buscar Ancho (ej. 215, 265, 175) o escribe la medida..."
                    : openStep === "aspect"
                    ? "Buscar Altura (ej. 65, 70, 55)..."
                    : "Buscar Aro (ej. 16, 17, 18)..."
                }
                value={trayFilterQuery}
                onChange={(e) => setTrayFilterQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50/80 px-4 py-2.5 text-xs font-semibold text-neutral-800 placeholder-neutral-400 focus:border-[#E3151A] focus:bg-white focus:outline-none transition"
              />
              <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            </div>

            {/* Acceso directo si escribió una medida completa (ej: 205/55R16, 10.5 x 16) */}
            {detectedFullMeasure && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-neutral-600">Medida detectada: </span>
                  <span className="text-sm font-black text-neutral-900">
                    {detectedFullMeasure.width}
                    {detectedFullMeasure.aspect && detectedFullMeasure.aspect !== "STD" ? `/${detectedFullMeasure.aspect}` : ""}{" "}
                    R{detectedFullMeasure.rim}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWidth(detectedFullMeasure.width);
                    setSelectedAspect(detectedFullMeasure.aspect);
                    setSelectedRim(detectedFullMeasure.rim);
                    setOpenStep(null);
                    setTrayFilterQuery("");
                    onSearch(detectedFullMeasure);
                  }}
                  className="rounded-lg bg-[#E3151A] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition"
                >
                  Buscar medida directa ↵
                </button>
              </div>
            )}

            {/* OPCIONES DE ANCHO */}
            {openStep === "width" && (
              <div className="space-y-4 max-h-[300px] overflow-y-auto pr-1">
                <div>
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-2">
                    PASAJERO / SUV / PICKUP
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {passengerWidths
                      .filter((w) => !trayFilterQuery || w.includes(trayFilterQuery))
                      .map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleSelectWidth(w)}
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                            selectedWidth === w
                              ? "bg-neutral-900 text-white"
                              : "bg-neutral-100 text-neutral-800 hover:bg-[#E3151A] hover:text-white"
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                  </div>
                </div>

                {commercialWidths.length > 0 && (
                  <div className="pt-2 border-t border-neutral-100">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-2">
                      CAMIONES / PESADOS / AGRÍCOLAS
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {commercialWidths
                        .filter((w) => !trayFilterQuery || w.includes(trayFilterQuery))
                        .map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => handleSelectWidth(w)}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                              selectedWidth === w
                                ? "bg-neutral-900 text-white"
                                : "bg-neutral-100 text-neutral-800 hover:bg-[#E3151A] hover:text-white"
                            }`}
                          >
                            {w}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {/* Si no hubo ningún ancho que coincida con el texto tipeado */}
                {passengerWidths.filter((w) => !trayFilterQuery || w.includes(trayFilterQuery)).length === 0 &&
                  commercialWidths.filter((w) => !trayFilterQuery || w.includes(trayFilterQuery)).length === 0 && (
                    <div className="py-4 text-center">
                      <p className="text-xs text-neutral-500 mb-2">
                        No hay anchos estándar que contengan "{trayFilterQuery}".
                      </p>
                      <button
                        type="button"
                        onClick={() => setTrayFilterQuery("")}
                        className="text-xs font-bold text-[#E3151A] hover:underline"
                      >
                        Ver todos los anchos
                      </button>
                    </div>
                  )}
              </div>
            )}

            {/* OPCIONES DE ALTURA */}
            {openStep === "aspect" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                    {selectedWidth ? `ALTURAS DISPONIBLES PARA ANCHO ${selectedWidth}` : "TODAS LAS ALTURAS"}
                  </h4>
                  {selectedWidth && (
                    <button
                      type="button"
                      onClick={() => setOpenStep("width")}
                      className="text-[11px] font-bold text-[#E3151A] hover:underline"
                    >
                      ← Cambiar ancho
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 max-h-[240px] overflow-y-auto pr-1">
                  {selectedWidth && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAspect("STD");
                        setTrayFilterQuery("");
                        setOpenStep("rim");
                      }}
                      className="rounded-lg px-3.5 py-1.5 text-xs font-bold transition bg-neutral-200 text-neutral-800 hover:bg-[#E3151A] hover:text-white"
                    >
                      Cualquier perfil / STD
                    </button>
                  )}
                  {availableAspects
                    .filter((h) => !trayFilterQuery || h.includes(trayFilterQuery))
                    .map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => handleSelectAspect(h)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                          selectedAspect === h
                            ? "bg-neutral-900 text-white"
                            : "bg-neutral-100 text-neutral-800 hover:bg-[#E3151A] hover:text-white"
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  {availableAspects.length === 0 && (
                    <p className="text-xs text-neutral-500 py-3">No hay perfiles específicos para este ancho.</p>
                  )}
                </div>
              </div>
            )}

            {/* OPCIONES DE ARO */}
            {openStep === "rim" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                    {selectedWidth && selectedAspect
                      ? `AROS DISPONIBLES PARA ${selectedWidth}/${selectedAspect}`
                      : "AROS DISPONIBLES"}
                  </h4>
                  <div className="flex items-center gap-2">
                    {selectedAspect && (
                      <button
                        type="button"
                        onClick={() => setOpenStep("aspect")}
                        className="text-[11px] font-bold text-[#E3151A] hover:underline"
                      >
                        ← Cambiar altura
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 max-h-[240px] overflow-y-auto pr-1">
                  {availableRims
                    .filter((r) => !trayFilterQuery || r.includes(trayFilterQuery))
                    .map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleSelectRim(r)}
                        className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                          selectedRim === r
                            ? "bg-neutral-900 text-white"
                            : "bg-neutral-100 text-neutral-800 hover:bg-[#E3151A] hover:text-white"
                        }`}
                      >
                        Aro {r}
                      </button>
                    ))}
                  {availableRims.length === 0 && (
                    <p className="text-xs text-neutral-500 py-3">No se encontraron aros para esta combinación.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
