import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  List,
  MessageCircle,
  Newspaper,
  Share2,
  ShoppingBag,
} from "lucide-react";
import {
  REVISTA_ARTICLES,
  REVISTA_CATEGORY_META,
  type ArticleBlock,
  type RevistaArticle,
  type RevistaCategory,
} from "@/data/revista-articulos";
import { SITE_URL } from "@/lib/seo.constants";

const WHATSAPP_NUMBER = "5491123951455";

function NewspaperTopBar({
  backTo,
  backLabel,
  shareUrl,
}: {
  backTo: "/" | "/revista";
  backLabel: string;
  shareUrl: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleShare = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-stone-300 bg-[#faf9f5]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 rounded-sm border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-stone-800 transition hover:border-stone-900 hover:bg-stone-900 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>

          <Link
            to="/revista"
            className="hidden sm:inline-flex items-center gap-2 text-stone-900 hover:opacity-80"
          >
            <span className="font-editorial text-lg font-bold tracking-tight">
              REVISTA LE RADIAL
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-sm border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-stone-900 hover:text-stone-950"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Compartir</span>
              </>
            )}
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-sm bg-stone-900 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-primary"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Tienda</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

function NewspaperMasthead({ compact = false }: { compact?: boolean }) {
  return (
    <div className="border-b-2 border-stone-900 pb-4 pt-6 sm:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-stone-400/80 py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-stone-600">
        <span>LE RADIAL SRL · BUENOS AIRES, ARGENTINA</span>
        <span>EDICIÓN DIGITAL · {REVISTA_ARTICLES.length} {REVISTA_ARTICLES.length === 1 ? "NOTA PUBLICADA" : "NOTAS PUBLICADAS"}</span>
      </div>

      <div className={compact ? "py-4 text-center" : "py-6 sm:py-8 text-center"}>
        <Link to="/revista" className="inline-block group">
          <h1
            className={`font-editorial font-bold tracking-tight text-stone-950 leading-none ${
              compact
                ? "text-3xl sm:text-5xl"
                : "text-4xl sm:text-6xl md:text-7xl"
            }`}
          >
            REVISTA LE RADIAL
          </h1>
        </Link>
        <p className="mt-2.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.26em] text-primary">
          Diario Técnico de Neumáticos, Seguridad Vial y Oficio de Taller
        </p>
      </div>
    </div>
  );
}

function BlockRenderer({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p className="text-[16px] sm:text-[17px] leading-[1.78] text-stone-800">
          {block.text}
        </p>
      );

    case "callout":
      return (
        <aside
          className={`my-6 border-l-4 p-4 sm:p-5 ${
            block.tone === "warning"
              ? "border-primary bg-red-50/70 text-stone-900"
              : "border-stone-800 bg-stone-100 text-stone-900"
          }`}
        >
          <div className="flex items-start gap-3">
            {block.tone === "warning" ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            ) : (
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-stone-700" />
            )}
            <div className="space-y-1">
              {block.title && (
                <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-stone-950">
                  {block.title}
                </div>
              )}
              <p className="text-[15px] leading-relaxed text-stone-800 font-medium">
                {block.text}
              </p>
            </div>
          </div>
        </aside>
      );

    case "bullets":
      return (
        <ul className="my-4 space-y-3 border-l-2 border-stone-300 pl-5">
          {block.items.map((item, idx) => (
            <li
              key={idx}
              className="text-[15.5px] sm:text-[16.5px] leading-[1.72] text-stone-800"
            >
              {item.lead && (
                <strong className="font-bold text-stone-950">
                  {item.lead}{" "}
                </strong>
              )}
              {item.text}
            </li>
          ))}
        </ul>
      );

    case "timeline":
      return (
        <div className="my-6 border-y border-stone-300 bg-white/80 px-4 py-5 sm:px-6">
          <div className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.22em] text-stone-500">
            Cronología Histórica
          </div>
          <ol className="space-y-3">
            {block.items.map((item, idx) => (
              <li
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-[72px_1fr] gap-1 sm:gap-4 border-b border-stone-200/80 pb-3 last:border-b-0 last:pb-0"
              >
                <span className="font-mono text-sm font-extrabold text-primary">
                  {item.year}
                </span>
                <span className="text-[15px] leading-relaxed text-stone-800">
                  {item.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      );

    case "steps":
      return (
        <ol className="my-5 space-y-4">
          {block.items.map((step, idx) => (
            <li
              key={idx}
              className="flex gap-4 border border-stone-300/90 bg-white p-4 sm:p-5 shadow-xs"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-stone-900 font-editorial text-lg font-bold text-white">
                {idx + 1}
              </div>
              <div className="space-y-1">
                <h3 className="font-editorial text-lg font-bold text-stone-950 leading-snug">
                  {step.title}
                </h3>
                <p className="text-[15px] leading-relaxed text-stone-700">
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      );

    case "table":
      return (
        <div className="my-6 overflow-x-auto border border-stone-300 bg-white shadow-xs">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-stone-900 bg-stone-900 text-white">
                {block.headers.map((h, i) => (
                  <th
                    key={i}
                    className="px-3.5 py-3 text-[11px] font-extrabold uppercase tracking-[0.14em]"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {block.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={rIdx % 2 === 0 ? "bg-white" : "bg-[#f6f4ee]"}
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-3 align-top leading-relaxed ${
                        cIdx === 0
                          ? "font-semibold text-stone-950"
                          : cIdx === row.length - 1
                            ? "font-medium text-stone-900"
                            : "text-stone-700"
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "image":
      return (
        <figure className="my-8 border border-stone-300 bg-white p-2 sm:p-2.5 shadow-sm">
          <div className="overflow-hidden bg-stone-900">
            <img
              src={block.src}
              alt={block.alt}
              loading="lazy"
              className="aspect-[16/9] w-full object-cover object-center"
            />
          </div>
          <figcaption className="mt-2.5 px-1 text-xs sm:text-[13px] italic leading-relaxed text-stone-600">
            {block.caption}
          </figcaption>
        </figure>
      );
  }
}

export function RevistaHomeView() {
  const [selectedCategory, setSelectedCategory] = useState<
    RevistaCategory | "all"
  >("all");

  const filteredArticles =
    selectedCategory === "all"
      ? REVISTA_ARTICLES
      : REVISTA_ARTICLES.filter((a) => a.category === selectedCategory);

  const leadArticle = filteredArticles[0] ?? REVISTA_ARTICLES[0];
  const secondaryArticles = filteredArticles.slice(1);

  const availableCategories = Array.from(
    new Set(REVISTA_ARTICLES.map((a) => a.category))
  );

  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hola Le Radial, vengo desde la Revista y quiero hacer una consulta sobre neumáticos."
  )}`;

  return (
    <div className="min-h-screen bg-[#f4f1ea] text-stone-900 selection:bg-primary selection:text-white">
      <NewspaperTopBar
        backTo="/"
        backLabel="Volver a la Tienda"
        shareUrl={`${SITE_URL}/revista`}
      />

      <main className="mx-auto max-w-6xl px-4 pb-20">
        {/* Hoja principal estilo diario impreso */}
        <div className="mt-5 sm:mt-8 border border-stone-300 bg-[#faf9f5] px-5 pb-12 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.22)] sm:px-10 md:px-14">
          <NewspaperMasthead />

          {/* Barra de secciones de diario */}
          <nav
            aria-label="Secciones de la revista"
            className="flex flex-wrap items-center justify-center gap-2 border-b border-stone-300 py-3.5"
          >
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] transition ${
                selectedCategory === "all"
                  ? "bg-stone-900 text-white"
                  : "text-stone-700 hover:bg-stone-200/80"
              }`}
            >
              Portada ({REVISTA_ARTICLES.length})
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] transition ${
                  selectedCategory === cat
                    ? "bg-stone-900 text-white"
                    : "text-stone-700 hover:bg-stone-200/80"
                }`}
              >
                {REVISTA_CATEGORY_META[cat].label} (
                {REVISTA_ARTICLES.filter((a) => a.category === cat).length})
              </button>
            ))}
          </nav>

          {/* PRIMERA PLANA: Nota destacada */}
          {leadArticle && (
            <section className="border-b-2 border-stone-900 py-8 sm:py-10">
              <div className="grid items-start gap-8 lg:grid-cols-12">
                {/* Foto principal de tapa */}
                <div className="lg:col-span-7">
                  <Link
                    to="/revista/$marca"
                    params={{ marca: leadArticle.slug }}
                    className="group block border border-stone-300 bg-white p-2 shadow-sm"
                  >
                    <div className="overflow-hidden bg-stone-900">
                      <img
                        src={leadArticle.coverImage}
                        alt={leadArticle.coverAlt}
                        className="aspect-[16/10] w-full object-cover object-center transition duration-500 group-hover:scale-[1.02]"
                      />
                    </div>
                    <p className="mt-2 px-1 text-[11.5px] italic text-stone-600 leading-snug">
                      {leadArticle.coverCaption}
                    </p>
                  </Link>
                </div>

                {/* Columna editorial de Primera Plana */}
                <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em]">
                      <span className="bg-primary px-2 py-0.5 text-white">
                        Edición N° {leadArticle.editionNumber}
                      </span>
                      <span className="text-primary">
                        {REVISTA_CATEGORY_META[leadArticle.category].label}
                      </span>
                    </div>

                    <Link
                      to="/revista/$marca"
                      params={{ marca: leadArticle.slug }}
                      className="block group"
                    >
                      <h2 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 leading-[1.1] group-hover:text-primary transition">
                        {leadArticle.title}
                      </h2>
                    </Link>

                    <p className="text-[15.5px] leading-relaxed text-stone-700">
                      {leadArticle.subtitle}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-stone-300 py-2.5 text-xs text-stone-600">
                      <span className="font-semibold text-stone-800">
                        {leadArticle.author}
                      </span>
                      <span>· {leadArticle.publishedLabel}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {leadArticle.readingTime}
                      </span>
                    </div>

                    {/* Sumario rápido de puntos que trata la nota */}
                    <div className="pt-1">
                      <div className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-stone-500">
                        En este informe especial
                      </div>
                      <ul className="space-y-1.5 text-[13.5px] text-stone-700">
                        {leadArticle.sections.slice(0, 5).map((s) => (
                          <li key={s.id} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                            <span>{s.heading}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link
                      to="/revista/$marca"
                      params={{ marca: leadArticle.slug }}
                      className="inline-flex w-full sm:w-auto items-center justify-center gap-2 bg-stone-900 px-6 py-3 text-xs font-extrabold uppercase tracking-[0.18em] text-white transition hover:bg-primary"
                    >
                      <span>Leer la nota completa</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Grilla secundaria (crece automáticamente a medida que sumemos más notas) */}
          {secondaryArticles.length > 0 && (
            <section className="border-b border-stone-300 py-8">
              <div className="mb-6 flex items-center justify-between border-b border-stone-300 pb-2">
                <h3 className="font-editorial text-2xl font-bold text-stone-950">
                  Más notas de la Revista
                </h3>
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500">
                  Archivo Editorial
                </span>
              </div>

              <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                {secondaryArticles.map((art) => (
                  <article
                    key={art.slug}
                    className="flex flex-col border-b border-stone-300 pb-6 md:border-b-0 md:pb-0"
                  >
                    <Link
                      to="/revista/$marca"
                      params={{ marca: art.slug }}
                      className="group block border border-stone-300 bg-white p-1.5"
                    >
                      <div className="overflow-hidden bg-stone-900">
                        <img
                          src={art.coverImage}
                          alt={art.coverAlt}
                          loading="lazy"
                          className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                    </Link>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-primary">
                      <span>Edición N° {art.editionNumber}</span>
                      <span>·</span>
                      <span>{REVISTA_CATEGORY_META[art.category].shortLabel}</span>
                      <span className="text-stone-400">·</span>
                      <span className="font-semibold text-stone-500 normal-case tracking-normal">
                        {art.publishedLabel}
                      </span>
                    </div>
                    <Link
                      to="/revista/$marca"
                      params={{ marca: art.slug }}
                      className="mt-1.5 block"
                    >
                      <h4 className="font-editorial text-xl font-bold leading-snug text-stone-950 hover:text-primary transition">
                        {art.title}
                      </h4>
                    </Link>
                    <p className="mt-2 text-sm leading-relaxed text-stone-600 line-clamp-3">
                      {art.excerpt}
                    </p>
                    <div className="mt-auto pt-3 text-xs font-bold uppercase tracking-wider text-stone-800">
                      <Link
                        to="/revista/$marca"
                        params={{ marca: art.slug }}
                        className="inline-flex items-center gap-1 hover:text-primary"
                      >
                        Leer nota <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Pie editorial tipo diario + acceso a la tienda */}
          <section className="mt-8 grid gap-6 border border-stone-300 bg-white p-6 sm:p-8 md:grid-cols-12 md:items-center">
            <div className="md:col-span-8 space-y-2">
              <div className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary">
                <Newspaper className="h-3.5 w-3.5" />
                <span>Redacción Técnica Le Radial</span>
              </div>
              <h3 className="font-editorial text-2xl font-bold text-stone-950">
                Información clara para cuidar tus cubiertas y viajar seguro
              </h3>
              <p className="text-sm leading-relaxed text-stone-600">
                Cada semana sumamos guías técnicas reales sobre seguridad,
                mantenimiento, desgaste, medidas y tecnologías de neumáticos.
                ¿Tenés una duda sobre qué cubierta lleva tu vehículo? Escribinos
                y te asesoramos sin compromiso.
              </p>
            </div>
            <div className="md:col-span-4 flex flex-col gap-2.5">
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-2 bg-stone-900 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-primary"
              >
                <ShoppingBag className="h-4 w-4" />
                Ver Catálogo de Cubiertas
              </Link>
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 border border-stone-900 bg-white px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-stone-900 transition hover:bg-emerald-600 hover:border-emerald-600 hover:text-white"
              >
                <MessageCircle className="h-4 w-4" />
                Consultar por WhatsApp
              </a>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export function RevistaArticleView({ article }: { article: RevistaArticle }) {
  const [tocOpen, setTocOpen] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    article.ctaWhatsappText
  )}`;

  const tocItems = [
    ...article.sections.map((s) => ({ id: s.id, label: s.heading })),
    { id: "conclusion", label: "Conclusión" },
    { id: "puntos-clave", label: "Claves de la nota" },
    { id: "preguntas-frecuentes", label: "Preguntas Frecuentes" },
  ];

  const otherArticles = REVISTA_ARTICLES.filter((a) => a.slug !== article.slug);

  return (
    <div className="min-h-screen bg-[#f4f1ea] text-stone-900 selection:bg-primary selection:text-white">
      <NewspaperTopBar
        backTo="/revista"
        backLabel="Todas las Notas"
        shareUrl={`${SITE_URL}/revista/${article.slug}`}
      />

      <main className="mx-auto max-w-5xl px-3 sm:px-5 pb-20">
        <article className="animate-revista-page mt-5 sm:mt-8 border border-stone-300 bg-[#faf9f5] px-5 py-7 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.22)] sm:px-10 sm:py-10 md:px-16 md:py-12">
          {/* Cabecera compacta de diario */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-stone-900 pb-3 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-stone-600">
            <nav aria-label="Migas de pan" className="flex items-center gap-1.5">
              <Link to="/" className="hover:text-primary">
                Inicio
              </Link>
              <span>/</span>
              <Link to="/revista" className="hover:text-primary">
                Revista Le Radial
              </Link>
              <span>/</span>
              <span className="text-primary">
                {REVISTA_CATEGORY_META[article.category].label}
              </span>
            </nav>
            <span>Edición N° {article.editionNumber}</span>
          </div>

          {/* Titular principal editorial */}
          <header className="mx-auto max-w-3xl pt-7 pb-6">
            <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-primary">
              {article.kicker}
            </div>

            <h1 className="mt-2.5 font-editorial text-3xl sm:text-5xl font-bold tracking-tight text-stone-950 leading-[1.08]">
              {article.title}
            </h1>

            <p className="mt-4 text-lg sm:text-[19px] leading-relaxed text-stone-700 font-normal">
              {article.subtitle}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-stone-300 py-3 text-xs text-stone-600">
              <div>
                <span className="font-bold text-stone-950">
                  {article.author}
                </span>
                <span className="hidden sm:inline"> · {article.authorRole}</span>
              </div>
              <div className="flex items-center gap-3">
                <time dateTime={article.publishedIso}>
                  {article.publishedLabel}
                </time>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-stone-800">
                  <Clock className="h-3.5 w-3.5" />
                  {article.readingTime}
                </span>
              </div>
            </div>
          </header>

          {/* Contenido de la nota (Índice navegable igual al estilo referencia) */}
          <div className="mx-auto max-w-3xl">
            <div className="mb-8 border border-stone-300 bg-white">
              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-extrabold uppercase tracking-[0.18em] text-stone-900 hover:bg-stone-50"
              >
                <span className="inline-flex items-center gap-2">
                  <List className="h-4 w-4 text-primary" />
                  Contenido de la nota
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    tocOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {tocOpen && (
                <ol className="grid gap-x-6 gap-y-1.5 border-t border-stone-200 px-5 py-4 text-sm sm:grid-cols-2">
                  {tocItems.map((item, i) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className="inline-flex items-baseline gap-2 text-stone-700 hover:text-primary hover:underline"
                      >
                        <span className="font-mono text-[11px] font-bold text-stone-400">
                          {String(i + 1).padStart(2, "0")}.
                        </span>
                        <span>{item.label}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Foto principal con epígrafe de diario */}
            <figure className="mb-8 border border-stone-300 bg-white p-2 sm:p-2.5 shadow-sm">
              <div className="overflow-hidden bg-stone-900">
                <img
                  src={article.coverImage}
                  alt={article.coverAlt}
                  className="aspect-[16/9] w-full object-cover object-center"
                />
              </div>
              <figcaption className="mt-2.5 px-1 text-xs sm:text-[13px] italic leading-relaxed text-stone-600">
                {article.coverCaption}
              </figcaption>
            </figure>

            {/* Introducción editorial */}
            <div className="space-y-4 border-b border-stone-300 pb-8">
              {article.introParagraphs.map((p, idx) => (
                <p
                  key={idx}
                  className={`text-[16.5px] sm:text-[17.5px] leading-[1.8] text-stone-800 ${
                    idx === 0
                      ? "first-letter:float-left first-letter:mr-3 first-letter:font-editorial first-letter:text-5xl first-letter:font-bold first-letter:leading-[0.88] first-letter:text-stone-950"
                      : ""
                  }`}
                >
                  {p}
                </p>
              ))}
            </div>

            {/* Secciones principales */}
            <div className="divide-y divide-stone-300/80">
              {article.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-20 py-8 space-y-4"
                >
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 leading-snug">
                    {section.heading}
                  </h2>
                  <div className="space-y-4">
                    {section.blocks.map((block, bIdx) => (
                      <BlockRenderer key={bIdx} block={block} />
                    ))}
                  </div>
                </section>
              ))}
            </div>

            {/* Conclusión */}
            <section
              id="conclusion"
              className="scroll-mt-20 border-t-2 border-stone-900 py-8 space-y-4"
            >
              <h2 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-stone-950">
                Conclusión
              </h2>
              {article.conclusionParagraphs.map((p, idx) => (
                <p
                  key={idx}
                  className="text-[16px] sm:text-[17px] leading-[1.78] text-stone-800"
                >
                  {p}
                </p>
              ))}
            </section>

            {/* Claves de la nota (Key Takeaways) */}
            <section
              id="puntos-clave"
              className="scroll-mt-20 my-4 border-2 border-stone-900 bg-white p-6 sm:p-7"
            >
              <div className="mb-4 flex items-center gap-2 border-b border-stone-300 pb-3">
                <BookOpen className="h-4 w-4 text-primary" />
                <h2 className="font-editorial text-xl sm:text-2xl font-bold text-stone-950">
                  Puntos clave para recordar
                </h2>
              </div>
              <ul className="space-y-3">
                {article.keyTakeaways.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-[15px] sm:text-[15.5px] leading-relaxed text-stone-800"
                  >
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Preguntas Frecuentes (FAQ) */}
            <section
              id="preguntas-frecuentes"
              className="scroll-mt-20 pt-8 pb-6"
            >
              <div className="mb-5 border-b-2 border-stone-900 pb-2">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary">
                  Consultorio Técnico
                </div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-950">
                  Preguntas Frecuentes
                </h2>
              </div>

              <div className="divide-y divide-stone-300 border-b border-stone-300">
                {article.faqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={idx} className="py-3.5">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 text-left"
                      >
                        <h3 className="font-editorial text-lg font-bold text-stone-950 leading-snug">
                          {faq.question}
                        </h3>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-stone-500 transition-transform ${
                            isOpen ? "rotate-180 text-primary" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-2.5 pr-6 text-[15.5px] leading-relaxed text-stone-700">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Cierre comercial discreto de Le Radial */}
            <section className="mt-8 border border-stone-900 bg-stone-950 p-6 sm:p-8 text-white">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
                Le Radial SRL · Asesoramiento en Neumáticos
              </div>
              <h3 className="mt-2 font-editorial text-2xl font-bold text-white">
                {article.ctaTitle}
              </h3>
              <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-stone-300">
                {article.ctaText}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 bg-primary px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:brightness-110"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Buscar mi medida en la tienda
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 border border-white/30 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/10"
                >
                  <MessageCircle className="h-4 w-4" />
                  Consultar por WhatsApp
                </a>
              </div>
            </section>

            {/* Otras notas (cuando haya más de una) */}
            {otherArticles.length > 0 && (
              <section className="mt-10 border-t-2 border-stone-900 pt-6">
                <h3 className="font-editorial text-xl font-bold text-stone-950">
                  Seguí leyendo en Revista Le Radial
                </h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {otherArticles.slice(0, 4).map((other) => (
                    <Link
                      key={other.slug}
                      to="/revista/$marca"
                      params={{ marca: other.slug }}
                      className="group border border-stone-300 bg-white p-4 transition hover:border-stone-900"
                    >
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-primary">
                        Edición N° {other.editionNumber} ·{" "}
                        {REVISTA_CATEGORY_META[other.category].shortLabel}
                      </div>
                      <div className="mt-1 font-editorial text-lg font-bold text-stone-950 group-hover:text-primary">
                        {other.title}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </article>
      </main>
    </div>
  );
}
