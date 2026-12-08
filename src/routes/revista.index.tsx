import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  ALL_BRAND_GUIDES,
  ALL_BRAND_GUIDES_ALPHA,
  FEATURED_BRAND_GUIDES,
  REVISTA_CATEGORY_LABELS,
  countBrandModels,
  type BrandCategory,
} from "@/data/revista";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";

export const Route = createFileRoute("/revista/")({
  head: () => ({
    meta: [
      {
        title: "Revista Le Radial — Guía de Medidas de Neumáticos por Marca y Año",
      },
      {
        name: "description",
        content:
          "Consultá las medidas originales de neumáticos Michelin para las 82 marcas de autos, SUVs, pickups y superdeportivos en Argentina: Ferrari, Porsche, Lamborghini, Toyota, VW, BMW, Mercedes-Benz y más.",
      },
      {
        property: "og:title",
        content: "Revista Le Radial — Guía de Medidas por Marca y Año",
      },
      {
        property: "og:description",
        content:
          "Buscá tu marca, modelo y año para conocer las medidas originales delantera y trasera con acceso directo al stock de Le Radial SRL.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: `${SITE_URL}/images/revista/ferrari.jpg` || DEFAULT_OG_IMAGE },
      { property: "og:url", content: `${SITE_URL}/revista` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/revista` }],
  }),
  component: RevistaIndexPage,
});

const CATEGORY_TABS: Array<BrandCategory | "todas"> = [
  "todas",
  "uhp",
  "populares",
  "pickups",
  "electricos",
  "emergentes",
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function RevistaIndexPage() {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<BrandCategory | "todas">("todas");
  const [selectedLetter, setSelectedLetter] = useState<string | null>(null);

  const letters = useMemo(() => {
    const set = new Set(ALL_BRAND_GUIDES_ALPHA.map((b) => b.name.charAt(0).toUpperCase()));
    return Array.from(set).sort();
  }, []);

  const filteredBrands = useMemo(() => {
    const q = normalizeText(query.trim());
    return ALL_BRAND_GUIDES_ALPHA.filter((brand) => {
      if (selectedCategory !== "todas" && brand.category !== selectedCategory) return false;
      if (selectedLetter && brand.name.charAt(0).toUpperCase() !== selectedLetter) return false;
      if (!q) return true;

      const brandHay = normalizeText(
        `${brand.name} ${brand.origin} ${brand.tagline} ${brand.homologationCode ?? ""}`
      );
      if (brandHay.includes(q)) return true;

      return brand.models.some((sec) => {
        if (normalizeText(`${sec.name} ${sec.subtitle ?? ""}`).includes(q)) return true;
        return sec.rows.some((row) =>
          normalizeText(
            `${row.generation} ${row.years} ${row.versions} ${row.front} ${row.rear ?? ""} ${row.recommended}`
          ).includes(q)
        );
      });
    });
  }, [query, selectedCategory, selectedLetter]);

  const showFeatured = !query.trim() && selectedCategory === "todas" && !selectedLetter;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header sticky coherente con Le Radial */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex items-center gap-2">
              <img
                src="/images/logo-leradial.png"
                alt="Le Radial SRL"
                className="h-11 w-auto object-contain"
              />
            </Link>
            <div className="hidden h-6 w-px bg-border sm:block" />
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-secondary">
              <BookOpen className="h-4 w-4 text-primary" />
              Revista de Medidas
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-secondary transition hover:border-primary hover:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ir a la Tienda
            </Link>
            <a
              href="https://wa.me/5491123951455?text=Hola%20Le%20Radial%2C%20consulto%20por%20neum%C3%A1ticos%20Michelin%20desde%20la%20Revista%20de%20Medidas"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-sm transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Editorial estilo Revista */}
      <section className="relative overflow-hidden bg-slate-950 text-white border-b border-slate-800">
        <div className="pointer-events-none absolute inset-0 opacity-30">
          <img
            src="/images/revista/ferrari.jpg"
            alt=""
            className="h-full w-full object-cover object-center blur-[2px] scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/90 to-slate-950/70" />
        </div>

        <div className="relative container mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Edición Digital · {ALL_BRAND_GUIDES.length} Marcas · Catálogo Michelin & UHP
            </span>
            <h1 className="mt-4 text-3xl font-black tracking-tight text-white sm:text-5xl leading-[1.08]">
              Revista Le Radial: Guía de Medidas por Marca y Año
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-2xl">
              Elegí tu marca para ver la ficha completa de cada modelo, generación y rodado —tanto
              eje delantero como trasero— y hacé clic en cualquier medida para ver el stock y precio
              actualizado en nuestra tienda.
            </p>

            {/* Buscador instantáneo de marca, modelo o medida */}
            <div className="mt-7 relative max-w-2xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value) setSelectedLetter(null);
                }}
                placeholder="Buscá por marca, modelo o medida (ej: Ferrari, Porsche 911, Hilux, Cronos, 245/35ZR20)..."
                className="w-full rounded-2xl border border-white/20 bg-white py-3.5 pl-12 pr-11 text-sm font-medium text-slate-900 shadow-xl placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <main className="container mx-auto max-w-6xl px-4 py-10">
        {/* Filtros por categoría */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_TABS.map((cat) => {
            const count =
              cat === "todas"
                ? ALL_BRAND_GUIDES.length
                : ALL_BRAND_GUIDES.filter((b) => b.category === cat).length;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setSelectedLetter(null);
                }}
                className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wide transition cursor-pointer ${
                  active
                    ? "bg-secondary text-secondary-foreground shadow-sm"
                    : "border border-border bg-card text-muted-foreground hover:border-secondary hover:text-secondary"
                }`}
              >
                {REVISTA_CATEGORY_LABELS[cat]}{" "}
                <span className={active ? "text-slate-300" : "text-muted-foreground/70"}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Portadas Destacadas (solo cuando no hay filtro activo) */}
        {showFeatured && (
          <section className="mt-10">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <span className="text-[11px] font-black uppercase tracking-widest text-primary">
                  Portadas de Edición
                </span>
                <h2 className="text-2xl font-black tracking-tight text-secondary">
                  Marcas Destacadas & Ultra High Performance
                </h2>
              </div>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {FEATURED_BRAND_GUIDES.map((brand, idx) => (
                <Link
                  key={brand.slug}
                  to="/revista/$marca"
                  params={{ marca: brand.slug }}
                  className={`group relative overflow-hidden rounded-3xl border border-border shadow-md transition hover:-translate-y-0.5 hover:shadow-xl flex flex-col justify-end ${
                    idx === 0 ? "md:col-span-2 min-h-[300px]" : "min-h-[240px]"
                  }`}
                  style={
                    brand.coverImage
                      ? undefined
                      : {
                          background: `linear-gradient(135deg, ${brand.accentFrom} 0%, ${brand.accentTo} 100%)`,
                        }
                  }
                >
                  {brand.coverImage ? (
                    <>
                      <img
                        src={brand.coverImage}
                        alt={`${brand.name} — Revista Le Radial`}
                        className="absolute inset-0 h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/10" />
                    </>
                  ) : (
                    <div className="pointer-events-none absolute -right-8 -top-8 text-[120px] font-black tracking-tighter text-white/[0.06] select-none">
                      {brand.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="relative z-10 p-6 text-white">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest backdrop-blur-sm">
                        {brand.origin}
                      </span>
                      {brand.homologationCode && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                          <ShieldCheck className="h-3 w-3" /> {brand.homologationCode}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-2xl font-black tracking-tight">{brand.name}</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-200 line-clamp-2">
                      {brand.tagline}
                    </p>
                    <div className="mt-4 flex items-center justify-between text-xs font-bold text-amber-300">
                      <span>{countBrandModels(brand)} configuraciones de modelos</span>
                      <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition">
                        Leer guía <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Índice A-Z */}
        <section className="mt-12">
          <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-primary">
                Directorio Completo A–Z
              </span>
              <h2 className="text-2xl font-black tracking-tight text-secondary">
                {selectedCategory === "todas"
                  ? `Todas las Marcas (${filteredBrands.length})`
                  : `${REVISTA_CATEGORY_LABELS[selectedCategory]} (${filteredBrands.length})`}
              </h2>
            </div>
            {(selectedLetter || query || selectedCategory !== "todas") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedCategory("todas");
                  setSelectedLetter(null);
                }}
                className="text-xs font-bold text-primary hover:underline self-start sm:self-auto cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {/* Barra alfabética */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedLetter(null)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                !selectedLetter
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-secondary"
              }`}
            >
              Todas
            </button>
            {letters.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => setSelectedLetter(selectedLetter === letter ? null : letter)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                  selectedLetter === letter
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-secondary"
                }`}
              >
                {letter}
              </button>
            ))}
          </div>

          {/* Grilla de tarjetas de las 82 marcas */}
          {filteredBrands.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-border bg-card p-10 text-center">
              <p className="text-base font-bold text-secondary">
                No encontramos marcas o modelos para "{query}".
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Probá buscar por marca (ej: Porsche, Ferrari, Toyota) o escribinos directo por WhatsApp.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredBrands.map((brand) => (
                <Link
                  key={brand.slug}
                  to="/revista/$marca"
                  params={{ marca: brand.slug }}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                >
                  {brand.coverImage && (
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950 border-b border-border/60">
                      <img
                        src={brand.coverImage}
                        alt={`${brand.name} — Le Radial SRL`}
                        loading="lazy"
                        className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
                      />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            {brand.origin} · {REVISTA_CATEGORY_LABELS[brand.category]}
                          </span>
                          <h3 className="mt-1 text-xl font-black tracking-tight text-secondary group-hover:text-primary transition">
                            {brand.name}
                          </h3>
                        </div>
                        <span
                          className="h-3 w-3 shrink-0 rounded-full mt-1.5"
                          style={{ backgroundColor: brand.accentFrom }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground line-clamp-2">
                        {brand.tagline}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs">
                      <span className="font-semibold text-secondary/80">
                        {countBrandModels(brand)}{" "}
                        {countBrandModels(brand) === 1 ? "configuración" : "configuraciones"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-primary group-hover:translate-x-0.5 transition">
                        Ver medidas <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
