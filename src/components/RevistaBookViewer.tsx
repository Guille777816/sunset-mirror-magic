import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  List,
  MessageCircle,
  Search,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  MAGAZINE_PAGES,
  REVISTA_CATEGORY_LABELS,
  extractAllMeasures,
  getMagazinePageIndex,
  type BrandGuide,
} from "@/data/revista";
import { SITE_URL } from "@/lib/seo.constants";

interface RevistaBookViewerProps {
  /** null = Tapa / Portada de la revista; BrandGuide = Hoja de esa marca */
  brand: BrandGuide | null;
}

function padPage(n: number): string {
  return String(n).padStart(2, "0");
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function EditorialMeasurePills({ raw }: { raw?: string }) {
  if (!raw) {
    return <span className="text-xs italic text-stone-400">Igual en los 4 ejes</span>;
  }
  const measures = extractAllMeasures(raw);
  if (measures.length === 0) {
    return <span className="font-mono text-xs font-semibold text-stone-800">{raw}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {measures.map((m) => (
        <Link
          key={m.label}
          to="/"
          search={{ medida: m.query }}
          title={`Ver precio y stock de ${m.query} en Le Radial`}
          className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-stone-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-primary hover:bg-primary hover:text-white"
        >
          {m.label}
          <ExternalLink className="h-3 w-3 opacity-55" />
        </Link>
      ))}
    </div>
  );
}

export function RevistaBookViewer({ brand }: RevistaBookViewerProps) {
  const navigate = useNavigate();
  const [indexOpen, setIndexOpen] = useState(false);
  const [indexQuery, setIndexQuery] = useState("");
  const [activeChapter, setActiveChapter] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const totalPages = MAGAZINE_PAGES.length;
  const currentIdx = brand ? getMagazinePageIndex(brand.slug) : -1;
  const pageNumber = currentIdx >= 0 ? currentIdx + 1 : 0;

  const prevTarget: { label: string; to: "/revista" | "/revista/$marca"; marca?: string } | null =
    currentIdx === -1
      ? null
      : currentIdx === 0
        ? { label: "Tapa", to: "/revista" }
        : {
            label: MAGAZINE_PAGES[currentIdx - 1].name,
            to: "/revista/$marca",
            marca: MAGAZINE_PAGES[currentIdx - 1].slug,
          };

  const nextTarget: { label: string; to: "/revista/$marca"; marca: string } | null =
    currentIdx === -1
      ? {
          label: MAGAZINE_PAGES[0].name,
          to: "/revista/$marca",
          marca: MAGAZINE_PAGES[0].slug,
        }
      : currentIdx < totalPages - 1
        ? {
            label: MAGAZINE_PAGES[currentIdx + 1].name,
            to: "/revista/$marca",
            marca: MAGAZINE_PAGES[currentIdx + 1].slug,
          }
        : null;

  // Resetear sub-hoja y subir al inicio al cambiar de marca
  useEffect(() => {
    setActiveChapter(0);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [brand?.slug]);

  const goPrev = () => {
    if (!prevTarget) return;
    if (prevTarget.to === "/revista") {
      navigate({ to: "/revista" });
    } else if (prevTarget.marca) {
      navigate({ to: "/revista/$marca", params: { marca: prevTarget.marca } });
    }
  };

  const goNext = () => {
    if (!nextTarget) return;
    navigate({ to: "/revista/$marca", params: { marca: nextTarget.marca } });
  };

  // Navegación con flechas del teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (indexOpen) {
        if (e.key === "Escape") setIndexOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [indexOpen, currentIdx]);

  const filteredIndexPages = useMemo(() => {
    const q = normalizeText(indexQuery.trim());
    return MAGAZINE_PAGES.map((b, i) => ({ brand: b, page: i + 1 })).filter(({ brand: b, page }) => {
      if (!q) return true;
      if (String(page) === q || padPage(page) === q) return true;
      if (normalizeText(`${b.name} ${b.origin} ${b.tagline}`).includes(q)) return true;
      return b.models.some((m) =>
        normalizeText(`${m.name} ${m.rows.map((r) => `${r.generation} ${r.versions} ${r.front}`).join(" ")}`).includes(q)
      );
    });
  }, [indexQuery]);

  const handleShare = () => {
    if (typeof window === "undefined") return;
    const url = brand ? `${SITE_URL}/revista/${brand.slug}` : `${SITE_URL}/revista`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    });
  };

  const waHref = brand
    ? `https://wa.me/5491123951455?text=${encodeURIComponent(
        `Hola Le Radial, vi la Revista de Marcas y consulto por neumáticos Michelin para mi ${brand.name}`
      )}`
    : `https://wa.me/5491123951455?text=${encodeURIComponent(
        "Hola Le Radial, consulto por neumáticos desde la Revista de Marcas"
      )}`;

  // Para marcas con varias familias (ej: Porsche, Ferrari, Audi), dividir en sub-hojas limpias
  const hasMultipleChapters = Boolean(brand && brand.models.length > 2);
  const visibleModels = useMemo(() => {
    if (!brand) return [];
    if (!hasMultipleChapters) return brand.models;
    if (activeChapter === -1) return brand.models;
    return [brand.models[activeChapter] ?? brand.models[0]];
  }, [brand, hasMultipleChapters, activeChapter]);

  return (
    <div
      className="min-h-screen bg-[#121316] text-stone-900 selection:bg-primary selection:text-white"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || indexOpen) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (delta < -70) goNext();
        if (delta > 70) goPrev();
      }}
    >
      {/* Barra superior minimalista del lector de revista */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#121316]/95 text-white backdrop-blur-md">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center">
              <img
                src="/images/logo-leradial.png"
                alt="Le Radial SRL"
                className="h-9 w-auto object-contain brightness-0 invert"
              />
            </Link>
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-300 transition hover:border-white/40 hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" />
              Tienda
            </Link>
          </div>

          {/* Indicador central de hoja (abre el Índice) */}
          <button
            type="button"
            onClick={() => setIndexOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-bold tracking-wider text-stone-100 transition hover:border-amber-300/60 hover:bg-white/10 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-300" />
            {brand ? (
              <span>
                HOJA {padPage(pageNumber)} <span className="text-stone-400">/ {totalPages}</span>
                <span className="hidden sm:inline text-amber-300"> · {brand.name.toUpperCase()}</span>
              </span>
            ) : (
              <span>
                TAPA <span className="text-stone-400">· {totalPages} HOJAS</span>
              </span>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIndexOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/15 cursor-pointer"
            >
              <List className="h-3.5 w-3.5" />
              <span>Índice</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              title="Copiar link de esta hoja"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-bold text-stone-200 transition hover:border-white/40 hover:text-white cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
              <span>{copied ? "Copiado" : "Link"}</span>
            </button>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp Le Radial"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden md:inline">WhatsApp</span>
            </a>
          </div>
        </div>
      </header>

      {/* Escenario del libro / revista con flechas laterales en desktop */}
      <div className="relative mx-auto flex max-w-[1220px] items-center justify-center px-3 py-6 sm:px-6 sm:py-10 md:px-14">
        {/* Flecha lateral izquierda (Desktop) */}
        {prevTarget && (
          <button
            type="button"
            onClick={goPrev}
            title={`Hoja anterior: ${prevTarget.label}`}
            className="hidden xl:flex fixed left-5 top-1/2 -translate-y-1/2 z-30 h-14 w-14 flex-col items-center justify-center rounded-full border border-white/15 bg-black/60 text-white shadow-2xl backdrop-blur-md transition hover:scale-105 hover:border-amber-300 hover:bg-black/85 cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {/* Flecha lateral derecha (Desktop) */}
        {nextTarget && (
          <button
            type="button"
            onClick={goNext}
            title={`Hoja siguiente: ${nextTarget.label}`}
            className="hidden xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-30 h-14 w-14 flex-col items-center justify-center rounded-full border border-white/15 bg-black/60 text-white shadow-2xl backdrop-blur-md transition hover:scale-105 hover:border-amber-300 hover:bg-black/85 cursor-pointer"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}

        {/* LA HOJA FÍSICA DE LA REVISTA */}
        <div
          key={brand ? brand.slug : "cover"}
          className="animate-revista-page relative w-full max-w-[980px] rounded-sm sm:rounded-md bg-[#faf9f5] shadow-[0_30px_90px_-15px_rgba(0,0,0,0.85),6px_6px_0_rgba(255,255,255,0.08),12px_12px_0_rgba(255,255,255,0.04)] overflow-hidden"
        >
          {/* ================= MODO 1: TAPA DE LA REVISTA (/revista) ================= */}
          {!brand ? (
            <article className="px-6 py-8 sm:px-12 sm:py-12 md:px-16 md:py-14">
              {/* Cabecera clásica de tapa de revista */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-stone-900 pb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-stone-600">
                <span>EDICIÓN OFICIAL 2026 · ARGENTINA</span>
                <span>N.º 01 · {totalPages} MARCAS</span>
              </div>

              {/* Masthead gigante estilo revista impresa */}
              <div className="py-6 sm:py-8 text-center">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.35em] text-primary">
                  Revista de Marcas &amp; Medidas Originales
                </p>
                <h1 className="font-editorial mt-2 text-5xl font-bold tracking-tight text-stone-950 sm:text-7xl md:text-8xl leading-none">
                  LE RADIAL
                </h1>
                <p className="mt-3 text-xs sm:text-sm font-semibold uppercase tracking-[0.25em] text-stone-500">
                  Ultra High Performance · Michelin · Continental · Pirelli (OE)
                </p>
              </div>

              {/* Foto central protagonista enmarcada como tapa de revista */}
              <div className="relative overflow-hidden border border-stone-200 bg-stone-950 shadow-xl">
                <img
                  src="/images/revista/ferrari.jpg"
                  alt="Tapa Revista Le Radial — Ferrari Purosangue V12"
                  className="aspect-[16/10] w-full object-cover object-center"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-5 sm:p-8 text-white">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.25em] text-amber-300">
                    En esta edición · Hoja por Hoja
                  </div>
                  <p className="font-editorial mt-1 text-xl sm:text-3xl font-bold leading-snug">
                    Ferrari · Audi · BMW · Chevrolet · Porsche · Lamborghini y 76 marcas más
                  </p>
                  <p className="mt-1.5 text-xs sm:text-sm text-stone-200 max-w-2xl">
                    Cada marca en su propia hoja con medidas originales delantera y trasera año por
                    año, homologaciones de fábrica y acceso directo al stock de Le Radial SRL.
                  </p>
                </div>
              </div>

              {/* Pie de tapa con dos botones limpios */}
              <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-stone-300 pt-7 sm:flex-row">
                <div className="text-center sm:text-left">
                  <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-stone-900">
                    Pasá las hojas o elegí tu marca
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Usá las flechas, deslizá en el celular o abrí el índice completo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIndexOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full border border-stone-900 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-stone-900 transition hover:bg-stone-900 hover:text-white cursor-pointer"
                  >
                    <List className="h-4 w-4" />
                    Índice ({totalPages} marcas)
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 cursor-pointer"
                  >
                    Abrir Hoja 01 ({MAGAZINE_PAGES[0].name})
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ) : (
            /* ================= MODO 2: HOJA INDIVIDUAL DE MARCA (/revista/$marca) ================= */
            <article className="px-5 py-7 sm:px-11 sm:py-10 md:px-14 md:py-12">
              {/* Encabezado de hoja (Running Header de revista) */}
              <div className="flex items-center justify-between gap-2 border-b border-stone-300 pb-3 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-stone-500">
                <span>REVISTA LE RADIAL · {REVISTA_CATEGORY_LABELS[brand.category]}</span>
                <span className="font-mono font-extrabold text-stone-900">
                  HOJA {padPage(pageNumber)} / {totalPages}
                </span>
              </div>

              {/* Apertura editorial de la hoja */}
              <div className="mt-7 grid items-center gap-8 lg:grid-cols-12">
                {brand.coverImage ? (
                  <>
                    <div className="lg:col-span-7">
                      <figure className="overflow-hidden border border-stone-200 bg-stone-950 shadow-md">
                        <img
                          src={brand.coverImage}
                          alt={`${brand.name} — Revista Le Radial`}
                          className="aspect-[16/10] w-full object-cover object-center"
                        />
                      </figure>
                      {brand.coverCaption && (
                        <p className="mt-2 text-[11px] italic text-stone-500">
                          {brand.coverCaption}
                        </p>
                      )}
                    </div>

                    <div className="lg:col-span-5 space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">
                          {brand.origin}
                        </span>
                        {brand.homologationCode && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-700/25 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                            <ShieldCheck className="h-3 w-3" />
                            {brand.homologationCode}
                          </span>
                        )}
                      </div>

                      <h1 className="font-editorial text-4xl font-bold tracking-tight text-stone-950 sm:text-5xl leading-[1.03]">
                        {brand.name}
                      </h1>

                      <p className="text-sm font-semibold text-stone-700 leading-snug">
                        {brand.tagline}
                      </p>

                      <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                        {brand.intro}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="lg:col-span-12 border-b border-stone-200 pb-7">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-[0.25em] text-primary">
                        {brand.origin}
                      </span>
                      {brand.homologationCode && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-700/25 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                          <ShieldCheck className="h-3 w-3" />
                          Homologación {brand.homologationCode}
                        </span>
                      )}
                    </div>
                    <h1 className="font-editorial mt-2 text-4xl font-bold tracking-tight text-stone-950 sm:text-6xl">
                      {brand.name}
                    </h1>
                    <p className="mt-2 text-base font-semibold text-stone-700 max-w-3xl">
                      {brand.tagline}
                    </p>
                    <p className="mt-3 text-sm text-stone-600 max-w-3xl leading-relaxed">
                      {brand.intro}
                    </p>
                  </div>
                )}
              </div>

              {/* Recuadro editorial de homologación (si aplica) */}
              {brand.homologationNote && (
                <div className="mt-7 border-l-2 border-primary bg-stone-100/90 px-4 py-3 text-xs text-stone-700 leading-relaxed">
                  <strong className="font-extrabold uppercase tracking-wider text-stone-900">
                    Sello de fábrica {brand.name} ({brand.homologationCode}):{" "}
                  </strong>
                  {brand.homologationNote}
                </div>
              )}

              {/* Sub-hojas limpias cuando la marca tiene muchos modelos (ej: Porsche / Ferrari / Audi) */}
              {hasMultipleChapters && (
                <div className="mt-8 border-y border-stone-200 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-stone-400">
                      Secciones de {brand.name}:
                    </span>
                    {brand.models.map((sec, idx) => {
                      const shortName = sec.name
                        .replace(new RegExp(`^${brand.name}\\s+`, "i"), "")
                        .split("—")[0]
                        .trim();
                      const active = activeChapter === idx;
                      return (
                        <button
                          key={sec.name}
                          type="button"
                          onClick={() => setActiveChapter(idx)}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                            active
                              ? "bg-stone-900 text-white"
                              : "bg-stone-200/70 text-stone-700 hover:bg-stone-300/80"
                          }`}
                        >
                          {padPage(idx + 1)} · {shortName.length > 26 ? `${shortName.slice(0, 25)}…` : shortName}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setActiveChapter(-1)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        activeChapter === -1
                          ? "bg-primary text-white"
                          : "border border-stone-300 text-stone-600 hover:border-stone-900 hover:text-stone-900"
                      }`}
                    >
                      Ver todas
                    </button>
                  </div>
                </div>
              )}

              {/* Tablas editoriales espaciosas y aireadas */}
              <div className="mt-8 space-y-10">
                {visibleModels.map((section) => (
                  <section key={section.name}>
                    <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <div>
                        <h2 className="font-editorial text-2xl font-bold text-stone-950">
                          {section.name}
                        </h2>
                        {section.subtitle && (
                          <p className="mt-0.5 text-xs text-stone-500">{section.subtitle}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-stone-400">
                        Tocá una medida para ver stock y precio →
                      </span>
                    </div>

                    {/* Desktop: tabla editorial aireada estilo catálogo impreso */}
                    <div className="hidden md:block overflow-x-auto border-t-2 border-stone-900">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-stone-300 text-[10px] font-extrabold uppercase tracking-[0.16em] text-stone-500">
                            <th className="py-3.5 pr-4">Modelo / Versión</th>
                            <th className="px-3 py-3.5">Años</th>
                            <th className="px-3 py-3.5 text-center">Rodado</th>
                            <th className="px-3 py-3.5">Delantero</th>
                            <th className="px-3 py-3.5">Trasero</th>
                            <th className="py-3.5 pl-3">Equipo Original (OE)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200 text-sm">
                          {section.rows.map((row, idx) => (
                            <tr
                              key={`${row.generation}-${row.years}-${idx}`}
                              className="transition hover:bg-stone-100/70"
                            >
                              <td className="py-4 pr-4 align-top">
                                <div className="font-bold text-stone-900">{row.generation}</div>
                                <div className="mt-0.5 text-xs text-stone-500 max-w-[230px]">
                                  {row.versions}
                                </div>
                              </td>
                              <td className="px-3 py-4 align-top whitespace-nowrap font-mono text-xs font-semibold text-stone-600">
                                {row.years}
                              </td>
                              <td className="px-3 py-4 align-top text-center whitespace-nowrap">
                                <span className="inline-block rounded border border-stone-300 bg-white px-2 py-0.5 font-mono text-xs font-bold text-stone-800">
                                  {row.rim}
                                </span>
                              </td>
                              <td className="px-3 py-4 align-top">
                                <EditorialMeasurePills raw={row.front} />
                              </td>
                              <td className="px-3 py-4 align-top">
                                <EditorialMeasurePills raw={row.rear} />
                              </td>
                              <td className="py-4 pl-3 align-top space-y-1.5">
                                <div className="text-xs font-semibold text-stone-800 leading-snug">
                                  <span className="mr-1.5 inline-block rounded bg-blue-950 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
                                    Michelin
                                  </span>
                                  {row.recommended.replace(/^Michelin\s+/i, "")}
                                </div>
                                {row.continentalOE && (
                                  <div className="text-xs font-semibold text-stone-800 leading-snug">
                                    <span className="mr-1.5 inline-block rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-stone-950">
                                      Continental OE
                                    </span>
                                    {row.continentalOE}
                                  </div>
                                )}
                                {row.pirelliOE && (
                                  <div className="text-xs font-semibold text-stone-800 leading-snug">
                                    <span className="mr-1.5 inline-block rounded bg-red-700 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-yellow-300">
                                      Pirelli OE
                                    </span>
                                    {row.pirelliOE}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile: fichas editoriales limpias con aire */}
                    <div className="divide-y divide-stone-200 border-t-2 border-stone-900 md:hidden">
                      {section.rows.map((row, idx) => (
                        <div key={`${row.generation}-${idx}-m`} className="py-5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-base text-stone-950">
                                {row.generation}
                              </div>
                              <div className="text-xs text-stone-500">
                                {row.years} · {row.versions}
                              </div>
                            </div>
                            <span className="shrink-0 rounded border border-stone-300 bg-white px-2 py-0.5 font-mono text-xs font-bold text-stone-800">
                              {row.rim}
                            </span>
                          </div>

                          <div className="grid gap-2.5 bg-stone-100/80 p-3 rounded-lg">
                            <div>
                              <span className="block text-[10px] font-extrabold uppercase tracking-widest text-stone-500 mb-1">
                                {row.rear ? "Delantero" : "Medida (4 ejes)"}
                              </span>
                              <EditorialMeasurePills raw={row.front} />
                            </div>
                            {row.rear && (
                              <div>
                                <span className="block text-[10px] font-extrabold uppercase tracking-widest text-stone-500 mb-1">
                                  Trasero
                                </span>
                                <EditorialMeasurePills raw={row.rear} />
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5 text-xs text-stone-700">
                            <div>
                              <span className="mr-1.5 inline-block rounded bg-blue-950 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
                                Michelin
                              </span>
                              <span className="font-semibold">{row.recommended.replace(/^Michelin\s+/i, "")}</span>
                            </div>
                            {row.continentalOE && (
                              <div>
                                <span className="mr-1.5 inline-block rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-stone-950">
                                  Continental OE
                                </span>
                                <span className="font-semibold">{row.continentalOE}</span>
                              </div>
                            )}
                            {row.pirelliOE && (
                              <div>
                                <span className="mr-1.5 inline-block rounded bg-red-700 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-yellow-300">
                                  Pirelli OE
                                </span>
                                <span className="font-semibold">{row.pirelliOE}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              {/* Botón rápido a la siguiente sub-sección si está viendo capítulos */}
              {hasMultipleChapters && activeChapter >= 0 && activeChapter < brand.models.length - 1 && (
                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveChapter(activeChapter + 1)}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-primary hover:underline cursor-pointer"
                  >
                    Siguiente sección de {brand.name} ({padPage(activeChapter + 2)}/{padPage(brand.models.length)})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Pie de hoja con consulta rápida + pase de página */}
              <footer className="mt-12 border-t-2 border-stone-900 pt-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Consultar por {brand.name}
                    </a>
                    <Link
                      to="/"
                      search={{ marca: "MICHELIN" }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-800 transition hover:border-stone-900"
                    >
                      Ver Michelin
                    </Link>
                    <Link
                      to="/"
                      search={{ marca: "CONTINENTAL" }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/60 bg-amber-50 px-4 py-2.5 text-xs font-bold text-stone-900 transition hover:bg-amber-400"
                    >
                      Ver Continental
                    </Link>
                    <Link
                      to="/"
                      search={{ marca: "PIRELLI" }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-700/40 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-950 transition hover:bg-red-700 hover:text-yellow-300"
                    >
                      Ver Pirelli
                    </Link>
                  </div>

                  <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-stone-400">
                    Le Radial SRL · Pág. {padPage(pageNumber)} / {totalPages}
                  </span>
                </div>

                {/* Navegación Hoja Anterior / Hoja Siguiente */}
                <div className="mt-6 grid grid-cols-2 gap-3 border-t border-stone-200 pt-5">
                  {prevTarget ? (
                    <button
                      type="button"
                      onClick={goPrev}
                      className="group flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-4 py-3 text-left transition hover:border-stone-900 cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5 shrink-0 text-stone-400 transition group-hover:-translate-x-0.5 group-hover:text-stone-900" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
                          Hoja anterior
                        </div>
                        <div className="truncate text-sm font-black text-stone-900">
                          {prevTarget.label}
                        </div>
                      </div>
                    </button>
                  ) : (
                    <div />
                  )}

                  {nextTarget ? (
                    <button
                      type="button"
                      onClick={goNext}
                      className="group flex items-center justify-end gap-2.5 rounded-xl border border-stone-900 bg-stone-900 px-4 py-3 text-right text-white transition hover:bg-primary hover:border-primary cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-stone-300">
                          Hoja siguiente
                        </div>
                        <div className="truncate text-sm font-black">{nextTarget.label}</div>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0 transition group-hover:translate-x-0.5" />
                    </button>
                  ) : (
                    <Link
                      to="/revista"
                      className="flex items-center justify-end gap-2 rounded-xl border border-stone-900 bg-stone-900 px-4 py-3 text-right text-sm font-black text-white hover:bg-primary hover:border-primary transition"
                    >
                      Volver a la Tapa →
                    </Link>
                  )}
                </div>
              </footer>
            </article>
          )}
        </div>
      </div>

      {/* ================= DRAWER DESPLEGABLE: ÍNDICE DE LA REVISTA (82 HOJAS) ================= */}
      {indexOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
          onClick={() => setIndexOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col bg-[#faf9f5] text-stone-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary">
                  Revista Le Radial
                </span>
                <h2 className="font-editorial text-xl font-bold text-stone-950">
                  Índice de Marcas ({totalPages} hojas)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIndexOpen(false)}
                aria-label="Cerrar índice"
                className="rounded-full p-2 text-stone-500 transition hover:bg-stone-200 hover:text-stone-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-stone-200 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  autoFocus
                  value={indexQuery}
                  onChange={(e) => setIndexQuery(e.target.value)}
                  placeholder="Buscar marca, modelo o n.º de hoja..."
                  className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-xs font-medium text-stone-900 placeholder:text-stone-400 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {/* Acceso a la Tapa */}
              {!indexQuery.trim() && (
                <Link
                  to="/revista"
                  onClick={() => setIndexOpen(false)}
                  className={`mb-2 flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                    !brand
                      ? "bg-stone-900 text-white"
                      : "bg-stone-200/60 text-stone-800 hover:bg-stone-200"
                  }`}
                >
                  <span>TAPA · Portada de la Revista</span>
                  <span className="font-mono text-[10px] opacity-70">00</span>
                </Link>
              )}

              <ul className="divide-y divide-stone-200/70">
                {filteredIndexPages.map(({ brand: b, page }) => {
                  const isCurrent = brand?.slug === b.slug;
                  return (
                    <li key={b.slug}>
                      <Link
                        to="/revista/$marca"
                        params={{ marca: b.slug }}
                        onClick={() => setIndexOpen(false)}
                        className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition ${
                          isCurrent
                            ? "bg-primary text-white"
                            : "hover:bg-stone-200/60 text-stone-900"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-mono text-xs font-extrabold ${
                              isCurrent ? "text-amber-200" : "text-stone-400"
                            }`}
                          >
                            {padPage(page)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold">{b.name}</div>
                            <div
                              className={`truncate text-[10px] ${
                                isCurrent ? "text-white/80" : "text-stone-500"
                              }`}
                            >
                              {b.origin} · {REVISTA_CATEGORY_LABELS[b.category]}
                            </div>
                          </div>
                        </div>

                        {b.coverImage && (
                          <span
                            title="Con foto oficial Le Radial"
                            className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isCurrent
                                ? "bg-white/20 text-white"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            <Camera className="h-3 w-3" />
                            Foto
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
