import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ExternalLink,
  MessageCircle,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  ALL_BRAND_GUIDES,
  FEATURED_BRAND_GUIDES,
  REVISTA_CATEGORY_LABELS,
  extractAllMeasures,
  getBrandGuide,
} from "@/data/revista";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";

export const Route = createFileRoute("/revista/$marca")({
  head: ({ params }) => {
    const brand = getBrandGuide(params.marca);
    if (!brand) {
      return {
        meta: [{ title: "Marca no encontrada — Revista Le Radial" }],
      };
    }
    const pageUrl = `${SITE_URL}/revista/${brand.slug}`;
    const ogImage = brand.coverImage ? `${SITE_URL}${brand.coverImage}` : DEFAULT_OG_IMAGE;
    const title = `Neumáticos para ${brand.name} — Medidas por Modelo y Año | Revista Le Radial`;
    const description = `Guía completa de medidas originales delantera y trasera para ${brand.name} (${brand.tagline}). Comprá neumáticos Michelin en Le Radial SRL con envíos a toda la Argentina.`;

    const breadcrumbJsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Revista de Medidas", item: `${SITE_URL}/revista` },
        { "@type": "ListItem", position: 3, name: brand.name, item: pageUrl },
      ],
    };

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:image", content: ogImage },
        { property: "og:url", content: pageUrl },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: pageUrl }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(breadcrumbJsonLd),
        },
      ],
    };
  },
  component: BrandRevistaPage,
});

function MeasureLinks({ raw, emptyLabel }: { raw?: string; emptyLabel?: string }) {
  if (!raw) {
    return (
      <span className="text-xs italic text-muted-foreground">
        {emptyLabel ?? "Igual en los 4 ejes"}
      </span>
    );
  }
  const measures = extractAllMeasures(raw);
  if (measures.length === 0) {
    return <span className="font-mono text-xs font-semibold text-secondary">{raw}</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {measures.map((m) => (
        <Link
          key={m.label}
          to="/"
          search={{ medida: m.query }}
          title={`Ver stock y precio de ${m.query} en Le Radial`}
          className="inline-flex items-center gap-1 rounded-lg border border-primary/25 bg-primary/[0.06] px-2.5 py-1 font-mono text-xs font-bold text-secondary transition hover:border-primary hover:bg-primary hover:text-primary-foreground"
        >
          {m.label}
          <ExternalLink className="h-3 w-3 opacity-70" />
        </Link>
      ))}
    </div>
  );
}

function BrandRevistaPage() {
  const { marca } = Route.useParams();
  const brand = getBrandGuide(marca);
  const [filterText, setFilterText] = useState("");
  const [copied, setCopied] = useState(false);

  const filteredSections = useMemo(() => {
    if (!brand) return [];
    const q = filterText.trim().toLowerCase();
    if (!q) return brand.models;

    return brand.models
      .map((sec) => {
        const secMatch =
          sec.name.toLowerCase().includes(q) || (sec.subtitle ?? "").toLowerCase().includes(q);
        if (secMatch) return sec;
        const rows = sec.rows.filter((r) =>
          `${r.generation} ${r.years} ${r.versions} ${r.rim} ${r.front} ${r.rear ?? ""} ${r.recommended}`
            .toLowerCase()
            .includes(q)
        );
        return { ...sec, rows };
      })
      .filter((sec) => sec.rows.length > 0);
  }, [brand, filterText]);

  const relatedBrands = useMemo(() => {
    if (!brand) return [];
    const sameCat = ALL_BRAND_GUIDES.filter(
      (b) => b.category === brand.category && b.slug !== brand.slug
    ).slice(0, 6);
    if (sameCat.length >= 6) return sameCat;
    const extras = FEATURED_BRAND_GUIDES.filter(
      (b) => b.slug !== brand.slug && !sameCat.some((s) => s.slug === b.slug)
    );
    return [...sameCat, ...extras].slice(0, 6);
  }, [brand]);

  if (!brand) {
    return (
      <div className="min-h-screen bg-muted px-4 py-16">
        <div className="container mx-auto max-w-xl rounded-3xl bg-card p-8 text-center shadow-md">
          <h1 className="text-2xl font-black text-secondary">Marca no encontrada</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No encontramos la guía solicitada en nuestra revista. Podés buscar entre las 82 marcas
            disponibles.
          </p>
          <Link
            to="/revista"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a la Revista
          </Link>
        </div>
      </div>
    );
  }

  const waMessage = encodeURIComponent(
    `Hola Le Radial, vi la Revista de Medidas y consulto por neumáticos Michelin para mi ${brand.name}`
  );
  const waHref = `https://wa.me/5491123951455?text=${waMessage}`;

  const handleCopyLink = () => {
    if (typeof window === "undefined") return;
    const url = `${SITE_URL}/revista/${brand.slug}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Barra superior fija */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center">
              <img
                src="/images/logo-leradial.png"
                alt="Le Radial SRL"
                className="h-10 w-auto object-contain"
              />
            </Link>
            <Link
              to="/revista"
              className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-bold text-secondary transition hover:bg-secondary hover:text-secondary-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Revista ({ALL_BRAND_GUIDES.length} marcas)
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-bold text-secondary transition hover:border-primary hover:text-primary cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Link copiado</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Compartir</span>
                </>
              )}
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Consultar</span>
            </a>
          </div>
        </div>

        {/* Barra rápida de marcas destacadas */}
        <div className="border-t border-border/70 bg-muted/60">
          <div className="container mx-auto flex items-center gap-1.5 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="mr-1 shrink-0 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Saltar a:
            </span>
            {FEATURED_BRAND_GUIDES.map((b) => (
              <Link
                key={b.slug}
                to="/revista/$marca"
                params={{ marca: b.slug }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                  b.slug === brand.slug
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-secondary hover:bg-secondary hover:text-secondary-foreground"
                }`}
              >
                {b.name}
              </Link>
            ))}
            <Link
              to="/revista"
              className="shrink-0 rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-primary hover:bg-primary hover:text-primary-foreground transition"
            >
              Ver las 82 →
            </Link>
          </div>
        </div>
      </header>

      {/* Portada Editorial de la Marca */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background: `linear-gradient(135deg, ${brand.accentFrom} 0%, ${brand.accentTo} 100%)`,
        }}
      >
        <div className="container mx-auto max-w-6xl px-4 py-10 md:py-14">
          <div
            className={`grid items-center gap-8 ${brand.coverImage ? "lg:grid-cols-12" : ""}`}
          >
            <div className={brand.coverImage ? "lg:col-span-6" : "max-w-3xl"}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest backdrop-blur-sm">
                  <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                  Revista Le Radial · {brand.origin}
                </span>
                <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-200">
                  {REVISTA_CATEGORY_LABELS[brand.category]}
                </span>
                {brand.homologationCode && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-3 py-1 text-[11px] font-extrabold text-emerald-200">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Homologación: {brand.homologationCode}
                  </span>
                )}
              </div>

              <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl leading-[1.06]">
                ¿Sos dueño de un {brand.name}?
              </h1>
              <p className="mt-2 text-lg font-semibold text-amber-200">{brand.tagline}</p>
              <p className="mt-4 text-sm sm:text-base text-slate-200 leading-relaxed">
                {brand.intro}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-600"
                >
                  <MessageCircle className="h-4 w-4" />
                  Consultar juego para {brand.name}
                </a>
                <Link
                  to="/"
                  search={{ marca: "MICHELIN" }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  Ver catálogo Michelin
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {brand.coverImage && (
              <div className="lg:col-span-6">
                <figure className="overflow-hidden rounded-3xl border border-white/20 bg-black/30 shadow-2xl">
                  <img
                    src={brand.coverImage}
                    alt={`${brand.name} en Le Radial SRL`}
                    className="aspect-[16/11] w-full object-cover object-center"
                  />
                  {brand.coverCaption && (
                    <figcaption className="border-t border-white/10 bg-black/55 px-4 py-2.5 text-xs text-slate-300">
                      {brand.coverCaption}
                    </figcaption>
                  )}
                </figure>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Cuerpo Editorial con Tablas de Medidas */}
      <main className="container mx-auto max-w-6xl px-4 py-10">
        {/* Nota técnica de homologación OE si existe */}
        {brand.homologationNote && (
          <div className="mb-8 flex items-start gap-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-emerald-950">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="text-sm leading-relaxed">
              <strong className="font-extrabold">
                Homologación de fábrica {brand.name} ({brand.homologationCode}):{" "}
              </strong>
              {brand.homologationNote}
            </div>
          </div>
        )}

        {/* Aviso interactivo + filtro rápido de modelos */}
        <div className="mb-8 flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between shadow-sm">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-secondary">
            <Sparkles className="h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong>Tip:</strong> tocá cualquier medida de la tabla para abrir directo el stock y
              precio en <strong className="text-primary">leradial.com.ar</strong>.
            </span>
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filtrar modelo de ${brand.name}...`}
              className="w-full rounded-xl border border-input bg-background py-2 pl-9 pr-3 text-xs font-medium text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
        </div>

        {/* Secciones por modelo */}
        {filteredSections.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center">
            <p className="font-bold text-secondary">
              No encontramos resultados para "{filterText}" en {brand.name}.
            </p>
            <button
              type="button"
              onClick={() => setFilterText("")}
              className="mt-3 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              Ver todos los modelos de {brand.name}
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {filteredSections.map((section) => (
              <article
                key={section.name}
                className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
              >
                <div className="border-b border-border bg-muted/50 px-6 py-5">
                  <h2 className="text-xl font-black tracking-tight text-secondary sm:text-2xl">
                    {section.name}
                  </h2>
                  {section.subtitle && (
                    <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                      {section.subtitle}
                    </p>
                  )}
                </div>

                {/* Vista Desktop: Tabla prolija estilo revista */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                        <th className="px-6 py-3.5">Modelo / Generación</th>
                        <th className="px-4 py-3.5">Años</th>
                        <th className="px-4 py-3.5">Versiones</th>
                        <th className="px-4 py-3.5 text-center">Rodado</th>
                        <th className="px-4 py-3.5">Delantero</th>
                        <th className="px-4 py-3.5">Trasero</th>
                        <th className="px-6 py-3.5">Michelin Recomendado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70 text-sm">
                      {section.rows.map((row, idx) => (
                        <tr
                          key={`${row.generation}-${row.years}-${idx}`}
                          className="transition hover:bg-muted/35"
                        >
                          <td className="px-6 py-4 font-bold text-secondary">{row.generation}</td>
                          <td className="px-4 py-4 whitespace-nowrap font-semibold text-muted-foreground">
                            {row.years}
                          </td>
                          <td className="px-4 py-4 text-xs text-foreground/85 max-w-[230px]">
                            {row.versions}
                          </td>
                          <td className="px-4 py-4 text-center whitespace-nowrap">
                            <span className="inline-block rounded-full bg-secondary/10 px-2.5 py-0.5 text-xs font-extrabold text-secondary">
                              {row.rim}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <MeasureLinks raw={row.front} />
                          </td>
                          <td className="px-4 py-4">
                            <MeasureLinks raw={row.rear} />
                          </td>
                          <td className="px-6 py-4 text-xs font-semibold text-secondary">
                            {row.recommended}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Vista Mobile: Tarjetas ordenadas y cómodas al pulgar */}
                <div className="divide-y divide-border md:hidden">
                  {section.rows.map((row, idx) => (
                    <div key={`${row.generation}-${row.years}-m-${idx}`} className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-black text-base text-secondary">
                            {row.generation}
                          </div>
                          <div className="text-xs font-semibold text-muted-foreground">
                            Años: {row.years}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-secondary/10 px-2.5 py-0.5 text-xs font-extrabold text-secondary">
                          Rodado {row.rim}
                        </span>
                      </div>

                      <p className="text-xs text-foreground/80">{row.versions}</p>

                      <div className="grid gap-2.5 rounded-2xl bg-muted/40 p-3.5">
                        <div>
                          <span className="block text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">
                            {row.rear ? "Eje Delantero" : "Medida (4 ejes)"}
                          </span>
                          <MeasureLinks raw={row.front} />
                        </div>
                        {row.rear && (
                          <div>
                            <span className="block text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">
                              Eje Trasero
                            </span>
                            <MeasureLinks raw={row.rear} />
                          </div>
                        )}
                      </div>

                      <div className="text-xs text-muted-foreground">
                        <strong className="text-secondary">Recomendado:</strong> {row.recommended}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Banner de cierre y asesoramiento directo */}
        <section className="mt-12 rounded-3xl bg-slate-950 p-7 text-white md:p-10 shadow-xl">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <span className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                Le Radial SRL — Ultra High Performance
              </span>
              <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
                ¿Querés confirmar la medida y homologación exacta de tu {brand.name}?
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Mandanos el modelo, año o una foto del flanco de tu cubierta por WhatsApp y te
                confirmamos stock, precio en cuotas o transferencia y envío a todo el país.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row md:flex-col shrink-0">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-white transition hover:bg-emerald-600"
              >
                <MessageCircle className="h-4 w-4" />
                Escribir por WhatsApp
              </a>
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
              >
                Ir al buscador de la tienda
              </Link>
            </div>
          </div>
        </section>

        {/* Seguir explorando otras marcas */}
        <section className="mt-12">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-xl font-black tracking-tight text-secondary">
              Seguí explorando la Revista Le Radial
            </h2>
            <Link
              to="/revista"
              className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
            >
              Ver las {ALL_BRAND_GUIDES.length} marcas <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {relatedBrands.map((b) => (
              <Link
                key={b.slug}
                to="/revista/$marca"
                params={{ marca: b.slug }}
                className="group flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 transition hover:border-primary/50 hover:shadow-sm"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {b.origin}
                  </div>
                  <div className="text-base font-black text-secondary group-hover:text-primary transition">
                    {b.name}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-primary transition" />
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
