import React, { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, RotateCcw, Trash2, Filter, ChevronDown, SlidersHorizontal, X, Plane } from "lucide-react";
import { SunsetProductCard } from "./SunsetProductCard";
import { useCurrency } from "@/lib/currency";
import { getSettings } from "@/lib/settings.functions";
import { cleanTireSize } from "@/lib/utils";
import { matchProductByCode } from "@/lib/product-sku";
import {
  extractMeasureFromQuery,
  getEffectiveSizeText,
  isAgroItem,
  matchesNumericBoundary,
  normalizeCompact,
  normalizeSearchText,
  reclassifyMisclassifiedTruck,
} from "@/lib/tire-search";

interface Product {
  id: string;
  slug: string;
  brand: string;
  model: string;
  size: string;
  category: string;
  categories?: string[];
  price_ars: number;
  stock?: number;
  image_url?: string | null;
  is_featured?: boolean;
  free_shipping?: boolean;
}

interface SunsetStoreViewProps {
  products: Product[];
  isLoadingFullCatalog?: boolean;
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
  selectedMeasure?: { width?: string; aspect?: string; rim?: string } | null;
  onClearMeasure?: () => void;
  selectedBrand?: string | null;
  onSelectBrand?: (brand: string | null) => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  onBackToHome?: () => void;
}

const CATEGORY_NAMES: Record<string, string> = {
  autos: "Autos",
  camionetas: "Camionetas",
  suv: "SUV",
  camiones: "Camiones",
  agricolas: "Agrícolas",
  industriales: "Industriales",
  motos: "Motos",
};

const NORMALIZE_CAT: Record<string, string> = {
  auto: "autos",
  autos: "autos",
  pasajero: "autos",
  camioneta: "camionetas",
  camionetas: "camionetas",
  "camioneta-comercial": "camionetas",
  suv: "suv",
  camion: "camiones",
  camiones: "camiones",
  transporte: "camiones",
  agricola: "agricolas",
  agricolas: "agricolas",
  industrial: "industriales",
  industriales: "industriales",
  vial: "industriales",
  construccion: "industriales",
  mineria: "industriales",
  moto: "motos",
  motos: "motos",
  motocicleta: "motos",
  motocicletas: "motos",
  bateria: "baterias",
  baterias: "baterias",
  lona: "lonas",
  lonas: "lonas",
  aceite: "aceites",
  aceites: "aceites",
  lubricante: "aceites",
  lubricantes: "aceites",
};

const MOTO_KEYWORDS = [
  "starcross", "scorcher", "road 6", "pilot road", "commander",
  "anakee", "ac 10", "city grip", "bib mouse", "bib mousse", "reggae", "tourance"
];

function isMotoItem(p: any): boolean {
  const m = String(p?.model || "").toLowerCase();
  const b = String(p?.brand || "").toLowerCase();
  return MOTO_KEYWORDS.some((kw) => m.includes(kw)) || (b.includes("michelin") && m.includes("tracker"));
}

function getProductCategories(p: any): string[] {
  if (isMotoItem(p)) return ["motos"];
  if (isAgroItem(p)) return ["agricolas"];
  const fixedFromTruck = reclassifyMisclassifiedTruck(p);
  if (fixedFromTruck) return [fixedFromTruck];
  const list = Array.isArray(p?.categories) ? p.categories.filter(Boolean) : [];
  const raw = list.length ? list : (p?.category ? [p.category] : []);
  const res = raw.map((c: any) => {
    const s = String(c).toLowerCase().trim();
    return NORMALIZE_CAT[s] || s;
  });
  if (p?.size && (p.size.toUpperCase().includes("11L") || p.size.toUpperCase().includes("12.5L"))) {
    if (!res.includes("agricolas")) res.push("agricolas");
  }
  return res;
}

export function SunsetStoreView({
  products,
  isLoadingFullCatalog = false,
  selectedCategory,
  onSelectCategory,
  selectedMeasure,
  onClearMeasure,
  selectedBrand,
  onSelectBrand,
  searchQuery,
  onSearchQueryChange,
  onBackToHome,
}: SunsetStoreViewProps) {
  const { format } = useCurrency();
  const { data: settings } = useQuery<any>({
    queryKey: ["settings"],
    queryFn: () => getSettings().catch(() => null),
    staleTime: 60_000,
  });

  // Filter states
  const [filterWidth, setFilterWidth] = useState(selectedMeasure?.width || "");
  const [filterAspect, setFilterAspect] = useState(selectedMeasure?.aspect || "");
  const [filterRim, setFilterRim] = useState(selectedMeasure?.rim || "");
  const [filterBrand, setFilterBrand] = useState<string>(selectedBrand || "");
  const [brandSearchText, setBrandSearchText] = useState<string>("");
  const [textSearch, setTextSearch] = useState<string>(searchQuery || "");
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [onlyImported, setOnlyImported] = useState(false);
  const [sortBy, setSortBy] = useState<"price-asc" | "price-desc" | "brand-asc">("price-asc");
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Sync when selectedMeasure prop changes
  useEffect(() => {
    if (selectedMeasure) {
      setFilterWidth(selectedMeasure.width || "");
      setFilterAspect(selectedMeasure.aspect || "");
      setFilterRim(selectedMeasure.rim || "");
    } else {
      setFilterWidth("");
      setFilterAspect("");
      setFilterRim("");
    }
  }, [selectedMeasure]);

  // Sync when selectedBrand prop changes
  useEffect(() => {
    if (selectedBrand !== undefined) {
      setFilterBrand(selectedBrand || "");
    }
  }, [selectedBrand]);

  // Sync when searchQuery prop changes
  useEffect(() => {
    if (searchQuery !== undefined) {
      setTextSearch(searchQuery || "");
    }
  }, [searchQuery]);

  const updateBrandFilter = (brand: string) => {
    setFilterBrand(brand);
    if (onSelectBrand) onSelectBrand(brand || null);
  };

  const updateTextFilter = (q: string) => {
    setTextSearch(q);
    if (onSearchQueryChange) onSearchQueryChange(q);
  };

  // Extract unique widths, aspects, rims, and brands scoped to the active category (so Camiones never lists 145 or Aro 12)
  const { availableWidths, availableAspects, availableRims, availableBrands, minCatalogPrice, maxCatalogPrice } = useMemo(() => {
    const widths = new Set<string>();
    const aspects = new Set<string>();
    const rims = new Set<string>();
    const brands = new Set<string>();
    let minP = Infinity;
    let maxP = 0;

    const normSelectedCat =
      selectedCategory && selectedCategory !== "todas"
        ? NORMALIZE_CAT[selectedCategory.toLowerCase().trim()] || selectedCategory.toLowerCase().trim()
        : null;

    const scopedProducts = normSelectedCat
      ? products.filter((p) => getProductCategories(p).includes(normSelectedCat))
      : products;

    scopedProducts.forEach((p) => {
      const price = Number(p.price_ars) || 0;
      if (price > 0 && price < minP) minP = price;
      if (price > maxP) maxP = price;

      if (p.brand) brands.add(p.brand.trim());

      const s = cleanTireSize(p.size);
      // Match 185/70R13, 265/70 R16, 295/80R22.5, 245/30ZR20, 10.5/65-16, 10.5/80-18, 31x10.50R15
      const m = s.match(/([0-9]{1,3}(?:\.[0-9]+)?)\s*(?:\/|x|\s*-\s*)\s*([0-9]{1,2}(?:\.[0-9]+)?)\s*(?:Z?R|\-|\s|x)\s*([0-9]{1,2}(?:\.[0-9]+)?)/i);
      if (m) {
        widths.add(m[1]);
        aspects.add(m[2]);
        rims.add(m[3]);
      } else {
        // Implement and agro sizing (ej: 11L-15, 11L 15, 12.5L-15, 14.9-28, 11R22.5, 10.00R20)
        const mTruckRad = s.match(/\b([0-9]{1,2}(?:\.[0-9]+)?)\s*R\s*([0-9]{2}(?:\.5)?)\b/i);
        if (mTruckRad) {
          widths.add(mTruckRad[1]);
          rims.add(mTruckRad[2]);
        } else {
          const mAgroL = s.match(/([0-9]{1,2}(?:\.[0-9]+)?L)\s*(?:-|x|\/|\s)\s*([0-9]{1,2}(?:\.[0-9]+)?)/i);
          if (mAgroL) {
            widths.add(mAgroL[1].toUpperCase());
            rims.add(mAgroL[2]);
          } else {
            const mAgroStd = s.match(/([0-9]{1,2}(?:\.[0-9]+)?)\s*(?:-|\/)\s*([0-9]{1,2}(?:\.[0-9]+)?)/i);
            if (mAgroStd && parseFloat(mAgroStd[2]) >= 12) {
              widths.add(mAgroStd[1]);
              rims.add(mAgroStd[2]);
            }
          }
        }
      }
    });

    return {
      availableWidths: Array.from(widths).sort((a, b) => parseFloat(a) - parseFloat(b)),
      availableAspects: Array.from(aspects).sort((a, b) => parseInt(a) - parseInt(b)),
      availableRims: Array.from(rims).sort((a, b) => parseFloat(a) - parseFloat(b)),
      availableBrands: Array.from(brands).sort(),
      minCatalogPrice: minP === Infinity ? 0 : minP,
      maxCatalogPrice: maxP === 0 ? 500000 : maxP,
    };
  }, [products, selectedCategory]);

  // Count products by category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { total: products.length };
    products.forEach((p) => {
      const cats = getProductCategories(p);
      cats.forEach((cat) => {
        counts[cat] = (counts[cat] || 0) + 1;
      });
    });
    return counts;
  }, [products]);

  const importedCount = useMemo(
    () =>
      products.filter(
        (p) =>
          p.slug?.startsWith("importacion-") ||
          String((p as any).vehicle_tag || "").toLowerCase().includes("importaci"),
      ).length,
    [products],
  );

  // Filtered and sorted products logic
  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      // 0. Solo Importación
      if (onlyImported) {
        const isImp =
          p.slug?.startsWith("importacion-") ||
          String((p as any).vehicle_tag || "").toLowerCase().includes("importaci");
        if (!isImp) return false;
      }

      // 1. Category
      if (selectedCategory && selectedCategory !== "todas") {
        const normSelected = NORMALIZE_CAT[selectedCategory.toLowerCase().trim()] || selectedCategory.toLowerCase().trim();
        const cats = getProductCategories(p);
        if (!cats.includes(normSelected)) {
          return false;
        }
      }

      // 2. Measure filters
      const effectiveSize = getEffectiveSizeText(p);
      const sizeStr = effectiveSize.toLowerCase();
      const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (filterWidth) {
        const fw = filterWidth.toLowerCase().trim().replace(/^0+(?=\d)/, "");
        const wRegex = new RegExp(`(^|[\\s/\\-x])(?:if|vf|lt|p)?${esc(fw)}(?=[\\s/\\-xr]|$)`, "i");
        if (!wRegex.test(sizeStr)) return false;
      }
      if (filterAspect && filterAspect !== "STD") {
        const fa = filterAspect.toLowerCase().trim().replace(/^0+(?=\d)/, "");
        const hRegex = new RegExp(`(?:/|x|\\-|\\s)${esc(fa)}(?=[\\sr\\-x/]|$)`, "i");
        if (!hRegex.test(sizeStr)) return false;
      }
      if (filterRim) {
        const rimNorm = filterRim.replace(/^r/i, "").trim().replace(/^0+(?=\d)/, "");
        const rimPattern = new RegExp(`(?:r|\\-|\\s|x)${esc(rimNorm)}(?![0-9.])`, "i");
        if (!rimPattern.test(sizeStr)) {
          return false;
        }
      }

      // 3. Brand (comparación canónica tolerante a espacios/guiones/mayúsculas)
      if (filterBrand && normalizeCompact(p.brand) !== normalizeCompact(filterBrand)) {
        return false;
      }

      // 4. Text search (Soporte inteligente para códigos SKU/EAN/MPN, medidas 225/75R16, 1050/50R32, modelos, marcas y stopwords)
      const safeTextSearch = String(textSearch ?? "").trim();
      if (safeTextSearch) {
        if (matchProductByCode(p, safeTextSearch, settings?.category_images)) {
          // Coincidencia directa por SKU / EAN / MPN
        } else {
        const STOP_WORDS = new Set([
          "cubierta", "cubiertas", "neumatico", "neumaticos", "goma", "gomas",
          "de", "del", "para", "en", "el", "la", "los", "las", "un", "una",
          "marca", "modelo", "medida", "aro", "rodado", "x", "r"
        ]);
        const extractedMeasure = extractMeasureFromQuery(safeTextSearch);
        const catsList = getProductCategories(p);
        // No incluir p.slug para evitar falsos positivos con IDs numéricos del proveedor (ej: "...-11050744")
        const hayRaw = `${p.brand} ${p.model} ${effectiveSize} ${p.category} ${catsList.join(" ")}`;
        const hayNorm = normalizeSearchText(hayRaw);
        const hayCompact = normalizeCompact(hayRaw);

        if (extractedMeasure) {
          const wTarget = extractedMeasure.width.replace(/^0+(?=\d)/, "");
          const wRe = new RegExp(`(^|[\\s/\\-x]|if|vf|lt|p)${esc(wTarget)}(?=[\\s/\\-xr]|$)`, "i");
          if (!wRe.test(sizeStr)) return false;
          if (extractedMeasure.aspect && extractedMeasure.aspect !== "STD") {
            const hTarget = extractedMeasure.aspect.replace(/^0+(?=\d)/, "");
            const hRe = new RegExp(`(?:/|x|\\-|\\s)${esc(hTarget)}(?=[\\sr\\-x/]|$)`, "i");
            if (!hRe.test(sizeStr)) return false;
          }
          if (extractedMeasure.rim) {
            const rTarget = extractedMeasure.rim.replace(/^0+(?=\d)/, "");
            const rRe = new RegExp(`(?:r|\\-|\\s|x)${esc(rTarget)}(?![0-9.])`, "i");
            if (!rRe.test(sizeStr)) return false;
          }
        }

        let q = normalizeSearchText(extractedMeasure ? extractedMeasure.remainder : safeTextSearch);
        // Normalizar 10.5 x 16 o 10.5x16 -> 10.5 16
        q = q.replace(/(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/g, "$1 $2");
        // Normalizar expresiones típicas de clientes como 11L 15L o 11L-15
        q = q.replace(/(\d+l)\s*(\d+)l\b/gi, "$1 $2");
        q = q.replace(/(\d+l)(\d{2})\b/gi, "$1 $2");
        const tokens = q.split(/\s+/).filter((t) => t && !STOP_WORDS.has(t));

        if (tokens.length > 0) {
          const matches = tokens.every((t) => {
            if (/^\d+l$/i.test(t) && !["11l", "12l", "10l", "14l", "16l", "19l", "21l", "30l"].includes(t)) {
              const num = t.slice(0, -1);
              return matchesNumericBoundary(hayNorm, num) || hayNorm.includes(t);
            }
            if (/^\d+(?:\.\d+)?$/.test(t)) {
              return matchesNumericBoundary(hayNorm, t);
            }
            const tCompact = normalizeCompact(t);
            return hayNorm.includes(t) || (tCompact.length > 0 && hayCompact.includes(tCompact));
          });
          if (!matches) return false;
        }
        }
      }

      // 5. Max price
      if (maxPrice > 0 && Number(p.price_ars) > maxPrice) {
        return false;
      }

      return true;
    });

    // Ordenar: por defecto desde el precio más económico al más alto
    return list.sort((a, b) => {
      const priceA = Number(a.price_ars) > 0 ? Number(a.price_ars) : Infinity;
      const priceB = Number(b.price_ars) > 0 ? Number(b.price_ars) : Infinity;
      if (sortBy === "price-desc") {
        return (priceB === Infinity ? -1 : priceB) - (priceA === Infinity ? -1 : priceA);
      }
      if (sortBy === "brand-asc") {
        return (a.brand || "").localeCompare(b.brand || "");
      }
      // Por defecto: menor precio primero (price-asc)
      return priceA - priceB;
    });
  }, [products, onlyImported, selectedCategory, filterWidth, filterAspect, filterRim, filterBrand, textSearch, maxPrice, sortBy, settings?.category_images]);

  const hasActiveFilters = Boolean(
    selectedCategory || onlyImported || filterWidth || filterAspect || filterRim || filterBrand || textSearch || maxPrice > 0
  );

  // Paginación eficiente para carga instantánea sin congelar el navegador
  const [visibleCount, setVisibleCount] = useState(24);

  // Reiniciar paginación al cambiar cualquier filtro
  useEffect(() => {
    setVisibleCount(24);
  }, [selectedCategory, onlyImported, filterWidth, filterAspect, filterRim, filterBrand, textSearch, maxPrice, sortBy]);

  const displayedProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  const hasMore = visibleCount < filteredProducts.length;
  const loadMore = () => {
    setVisibleCount((prev) => Math.min(prev + 24, filteredProducts.length));
  };

  const clearAllFilters = () => {
    setFilterWidth("");
    setFilterAspect("");
    setFilterRim("");
    updateBrandFilter("");
    updateTextFilter("");
    setMaxPrice(0);
    setOnlyImported(false);
    onSelectCategory(null);
    if (onClearMeasure) onClearMeasure();
  };

  const clearMeasureOnly = () => {
    setFilterWidth("");
    setFilterAspect("");
    setFilterRim("");
    if (onClearMeasure) onClearMeasure();
  };

  // Header Title
  const pageTitle = useMemo(() => {
    const safeText = String(textSearch ?? "").trim();
    if (safeText) {
      return `Resultados para "${safeText}"`;
    }
    if (filterBrand && filterWidth && filterAspect && filterRim) {
      return `${filterBrand} ${filterWidth}/${filterAspect}R${filterRim}`;
    }
    if (filterBrand) {
      return `Neumáticos ${filterBrand} en Argentina`;
    }
    if (filterWidth && filterAspect && filterRim) {
      return `Cubiertas medida ${filterWidth}/${filterAspect}R${filterRim}`;
    }
    if (filterRim) {
      return `Cubiertas Aro ${filterRim}`;
    }
    if (selectedCategory && CATEGORY_NAMES[selectedCategory]) {
      return `Cubiertas para ${CATEGORY_NAMES[selectedCategory]} en Argentina`;
    }
    return "Cubiertas en Argentina";
  }, [textSearch, filterWidth, filterAspect, filterRim, selectedCategory, filterBrand]);

  return (
    <div id="tienda-catalogo" className="w-full bg-[#f8f9fa] py-8 sm:py-12 border-t border-neutral-200">
      <div className="container mx-auto px-4 max-w-7xl">
        {/* Cabecera del catálogo Le Radial */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <nav className="text-xs text-neutral-400 flex items-center gap-1.5 font-medium">
              <button onClick={onBackToHome} className="hover:text-neutral-700 transition">
                Inicio
              </button>
              <span>›</span>
              <span className="text-neutral-700">Cubiertas en Argentina</span>
              {selectedCategory && (
                <>
                  <span>›</span>
                  <span className="text-neutral-900 font-semibold capitalize">
                    {CATEGORY_NAMES[selectedCategory] || selectedCategory}
                  </span>
                </>
              )}
            </nav>
            {onBackToHome && (
              <button
                onClick={onBackToHome}
                className="text-xs font-bold text-neutral-600 hover:text-neutral-900 transition flex items-center gap-1"
              >
                ← Volver a la portada
              </button>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-neutral-900">
            {pageTitle}
          </h1>
          <p className="mt-2 text-sm text-neutral-500 max-w-3xl leading-relaxed">
            {filterWidth && filterAspect && filterRim
              ? `Tenemos ${filteredProducts.length} cubierta${filteredProducts.length !== 1 ? "s" : ""} disponible${filteredProducts.length !== 1 ? "s" : ""} en la medida ${filterWidth}/${filterAspect}R${filterRim}. Desde ${filteredProducts.length > 0 ? format(Number(filteredProducts[0].price_ars)) : ""} con IVA incluido. Envío y despacho a toda la Argentina.`
              : `En Le Radial somos especialistas en cubiertas y neumáticos para auto, camioneta, camión y maquinaria en Argentina. Entrega inmediata y despacho a todo el país.`}
          </p>
        </div>

        {/* Botón filtros en móvil */}
        <div className="mb-6 flex md:hidden items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowMobileFilters(!showMobileFilters)}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-white border border-neutral-300 py-3 text-sm font-bold text-neutral-800 shadow-sm"
          >
            <SlidersHorizontal className="h-4 w-4" />
            {showMobileFilters ? "Ocultar filtros" : "Filtros y Medidas"}
          </button>
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-600"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Layout en 2 Columnas */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* ────────────────── COLUMNA IZQUIERDA: SIDEBAR DE FILTROS ────────────────── */}
          <aside className={`md:col-span-4 lg:col-span-3 space-y-6 ${showMobileFilters ? "block" : "hidden md:block"}`}>
            {/* 1. Medidas (Ancho / Perfil / Aro) */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h3 className="text-sm font-black uppercase tracking-wide text-neutral-900">
                  Buscá tu cubierta por medida
                </h3>
              </div>

              {/* Ancho */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">
                  Ancho
                </label>
                <div className="relative">
                  <select
                    value={filterWidth}
                    onChange={(e) => setFilterWidth(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-neutral-200 bg-neutral-50/50 py-2.5 px-3.5 text-xs font-semibold text-neutral-800 focus:border-neutral-900 focus:bg-white focus:outline-none transition"
                  >
                    <option value="">Todos los anchos</option>
                    {availableWidths.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                </div>
              </div>

              {/* Perfil */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">
                  Perfil
                </label>
                <div className="relative">
                  <select
                    value={filterAspect}
                    onChange={(e) => setFilterAspect(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-neutral-200 bg-neutral-50/50 py-2.5 px-3.5 text-xs font-semibold text-neutral-800 focus:border-neutral-900 focus:bg-white focus:outline-none transition"
                  >
                    <option value="">Todos los perfiles</option>
                    {availableAspects.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                </div>
              </div>

              {/* Aro */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5 block">
                  Aro
                </label>
                <div className="relative">
                  <select
                    value={filterRim}
                    onChange={(e) => setFilterRim(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-neutral-200 bg-neutral-50/50 py-2.5 px-3.5 text-xs font-semibold text-neutral-800 focus:border-neutral-900 focus:bg-white focus:outline-none transition"
                  >
                    <option value="">Todos los aros</option>
                    {availableRims.map((r) => (
                      <option key={r} value={r}>
                        Aro {r}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                </div>
              </div>

              {(filterWidth || filterAspect || filterRim) && (
                <button
                  type="button"
                  onClick={clearMeasureOnly}
                  className="mt-2 text-xs font-bold uppercase tracking-wider text-[#E3151A] hover:underline flex items-center gap-1"
                >
                  <RotateCcw className="h-3 w-3" /> Limpiar medida
                </button>
              )}
            </div>

            {/* 2. Categorías */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wide text-neutral-900 border-b border-neutral-100 pb-3">
                Categorías
              </h3>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => onSelectCategory(null)}
                  className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    !selectedCategory
                      ? "bg-neutral-900 text-white"
                      : "text-neutral-600 hover:bg-neutral-100"
                  }`}
                >
                  <span>Todas</span>
                  <span className="text-[11px] opacity-70">({categoryCounts.total || 0})</span>
                </button>
                {Object.entries(CATEGORY_NAMES).map(([slug, name]) => {
                  const isSelected = selectedCategory === slug;
                  const count = categoryCounts[slug] || 0;
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => onSelectCategory(isSelected ? null : slug)}
                      className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold uppercase tracking-wider transition ${
                        isSelected
                          ? "bg-neutral-900 text-white"
                          : "text-neutral-600 hover:bg-neutral-100"
                      }`}
                    >
                      <span>{name}</span>
                      <span className="text-[11px] opacity-70">({count})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Marcas */}
            {availableBrands.length > 0 && (
              <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <h3 className="text-sm font-black uppercase tracking-wide text-neutral-900">
                    Marca
                  </h3>
                  {filterBrand && (
                    <button
                      type="button"
                      onClick={() => updateBrandFilter("")}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                {availableBrands.length > 8 && (
                  <input
                    type="text"
                    placeholder="Filtrar marcas..."
                    value={brandSearchText}
                    onChange={(e) => setBrandSearchText(e.target.value)}
                    className="w-full rounded-lg border border-neutral-200 px-2.5 py-1 text-xs focus:border-neutral-900 focus:outline-none"
                  />
                )}

                <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
                  <button
                    type="button"
                    onClick={() => updateBrandFilter("")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase transition ${
                      !filterBrand ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                    }`}
                  >
                    Todas
                  </button>
                  {availableBrands
                    .filter((b) => !brandSearchText || b.toLowerCase().includes(brandSearchText.toLowerCase().trim()))
                    .map((b) => {
                      const isSelected = normalizeCompact(filterBrand) === normalizeCompact(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => updateBrandFilter(isSelected ? "" : b)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase transition ${
                            isSelected ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </aside>

          {/* ────────────────── COLUMNA DERECHA: RESULTADOS Y LISTADO ────────────────── */}
          <main className="md:col-span-8 lg:col-span-9 space-y-4">
            {/* Buscador rápido por marca, modelo o medida dentro del catálogo */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                type="text"
                value={textSearch}
                onChange={(e) => updateTextFilter(e.target.value)}
                placeholder="Filtrar por marca, modelo o medida (ej: Continental, EcoContact, 225/75R16)..."
                className="w-full rounded-2xl border border-neutral-200/90 bg-white py-3 pl-11 pr-10 text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 shadow-sm focus:border-[#E3151A] focus:outline-none transition"
              />
              {textSearch && (
                <button
                  type="button"
                  onClick={() => updateTextFilter("")}
                  aria-label="Limpiar búsqueda de texto"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Barra superior de resultados y filtro activo */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200/80 bg-white px-5 py-3.5 shadow-sm">
              <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                Mostrando {filteredProducts.length === 0 ? 0 : 1}-{Math.min(visibleCount, filteredProducts.length)} de {filteredProducts.length} resultado{filteredProducts.length !== 1 ? "s" : ""}
              </span>

              <div className="flex flex-wrap items-center gap-3">
                {importedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyImported((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-black uppercase tracking-wider transition ${
                      onlyImported
                        ? "border-blue-700 bg-gradient-to-r from-[#0F2942] to-[#1D4ED8] text-white shadow-sm"
                        : "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    <Plane className={`h-3.5 w-3.5 ${onlyImported ? "text-amber-300" : "text-blue-600"}`} />
                    Importación ({importedCount})
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider hidden sm:inline">
                    Ordenar:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="rounded-xl border border-neutral-200 bg-neutral-50 py-1.5 px-3 text-xs font-bold text-neutral-800 focus:border-neutral-900 focus:bg-white focus:outline-none transition cursor-pointer"
                  >
                    <option value="price-asc">Menor precio primero</option>
                    <option value="price-desc">Mayor precio primero</option>
                    <option value="brand-asc">Marca (A-Z)</option>
                  </select>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-3.5 py-1.5 text-xs font-bold text-neutral-700 transition hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Limpiar filtros
                  </button>
                )}
              </div>
            </div>

            {/* Listado de tarjetas de catálogo */}
            {filteredProducts.length === 0 && isLoadingFullCatalog ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center shadow-sm space-y-3">
                <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-neutral-200 border-t-[#E3151A]" />
                <h3 className="text-lg font-bold text-neutral-900">
                  Buscando en el catálogo completo...
                </h3>
                <p className="text-sm text-neutral-500 max-w-md mx-auto">
                  Estamos cargando más de 10.000 neumáticos disponibles para mostrarte todas las opciones.
                </p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center shadow-sm space-y-4">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-neutral-100 text-neutral-400">
                  <Search className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-bold text-neutral-900">
                  No se encontraron neumáticos con los filtros seleccionados
                </h3>
                <p className="text-sm text-neutral-500 max-w-md mx-auto">
                  Probá limpiar o cambiar la medida, categoría o marca para ver más resultados.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="rounded-full bg-neutral-900 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:bg-neutral-800"
                  >
                    Ver todo el catálogo
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {displayedProducts.map((p, idx) => (
                  <SunsetProductCard key={p.id} product={p} eager={idx < 3} />
                ))}

                {hasMore && (
                  <div className="pt-6 pb-4 text-center border-t border-neutral-200/80">
                    <p className="text-xs text-neutral-500 mb-3 font-medium">
                      Mostrando {displayedProducts.length} de {filteredProducts.length} neumáticos disponibles
                    </p>
                    <button
                      type="button"
                      onClick={loadMore}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-neutral-900 px-8 py-3 text-xs font-black uppercase tracking-wider text-white shadow-md hover:bg-[#E3151A] hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                    >
                      Cargar más neumáticos ({filteredProducts.length - displayedProducts.length} restantes) ↓
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
