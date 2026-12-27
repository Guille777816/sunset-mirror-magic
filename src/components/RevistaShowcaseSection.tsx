import { Link } from "@tanstack/react-router";
import { ArrowRight, Clock, Newspaper } from "lucide-react";
import {
  REVISTA_ARTICLES,
  REVISTA_CATEGORY_META,
} from "@/data/revista-articulos";

export function RevistaShowcaseSection() {
  const lead = REVISTA_ARTICLES[0];
  if (!lead) return null;
  const recentHeadlines = REVISTA_ARTICLES.slice(1, 4);

  return (
    <section
      id="revista-medidas"
      className="w-full border-y border-stone-300 bg-[#f4f1ea] py-16 md:py-22 text-stone-900"
    >
      <div className="container mx-auto max-w-6xl px-4">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Izquierda: presentación editorial tipo diario */}
          <div className="lg:col-span-5 space-y-5 text-center lg:text-left">
            <span className="inline-flex items-center gap-2 border border-stone-900/20 bg-white px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.22em] text-primary">
              <Newspaper className="h-3.5 w-3.5" />
              Revista Le Radial · {REVISTA_ARTICLES.length} Notas Publicadas
            </span>

            <h2 className="font-editorial text-4xl font-bold tracking-tight text-stone-950 sm:text-5xl leading-[1.06]">
              Actualidad, técnica y seguridad en neumáticos
            </h2>

            <p className="text-sm sm:text-base text-stone-700 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Novedades globales del rubro, lanzamientos, mantenimiento de taller
              y seguridad vial explicados con claridad por nuestro equipo técnico.
            </p>

            {recentHeadlines.length > 0 && (
              <div className="border-t border-stone-300 pt-3.5 text-left space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-stone-500">
                  También en la edición de diciembre
                </div>
                <ul className="space-y-1.5">
                  {recentHeadlines.map((art) => (
                    <li key={art.slug}>
                      <Link
                        to="/revista/$marca"
                        params={{ marca: art.slug }}
                        className="group flex items-start gap-2 text-xs sm:text-[13px] font-bold text-stone-800 hover:text-primary transition leading-snug"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span className="line-clamp-1">{art.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
              <Link
                to="/revista/$marca"
                params={{ marca: lead.slug }}
                className="inline-flex items-center gap-2 bg-stone-900 px-6 py-3.5 text-xs font-extrabold uppercase tracking-[0.18em] text-white shadow-md transition hover:bg-primary"
              >
                Leer nota destacada
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/revista"
                className="inline-flex items-center gap-2 border border-stone-900 bg-white px-6 py-3.5 text-xs font-extrabold uppercase tracking-[0.16em] text-stone-900 transition hover:bg-stone-900 hover:text-white"
              >
                Ver las {REVISTA_ARTICLES.length} notas
              </Link>
            </div>
          </div>

          {/* Derecha: primera plana física estilo diario impreso */}
          <div className="lg:col-span-7 flex justify-center">
            <Link
              to="/revista/$marca"
              params={{ marca: lead.slug }}
              className="group relative block w-full max-w-[560px] border border-stone-300 bg-[#faf9f5] p-5 sm:p-7 text-stone-900 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.28),6px_6px_0_rgba(28,25,23,0.08)] transition duration-300 hover:-translate-y-1"
            >
              {/* Cabecera clásica de diario */}
              <div className="flex items-center justify-between border-y border-stone-400 py-1 text-[9px] font-extrabold uppercase tracking-[0.22em] text-stone-600">
                <span>DIARIO TÉCNICO · LE RADIAL</span>
                <span>{lead.publishedLabel}</span>
              </div>

              <div className="border-b-2 border-stone-900 py-2.5 text-center">
                <div className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 leading-none">
                  REVISTA LE RADIAL
                </div>
              </div>

              {/* Titular de tapa */}
              <div className="pt-4 pb-3">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-primary">
                  {REVISTA_CATEGORY_META[lead.category].label} · Informe Especial
                </div>
                <h3 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold leading-tight text-stone-950 group-hover:text-primary transition">
                  {lead.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-stone-600 line-clamp-2">
                  {lead.subtitle}
                </p>
              </div>

              {/* Foto editorial de taller */}
              <div className="border border-stone-300 bg-white p-1.5">
                <div className="overflow-hidden bg-stone-900">
                  <img
                    src={lead.coverImage}
                    alt={lead.coverAlt}
                    loading="lazy"
                    className="aspect-[16/9] w-full object-cover object-center transition duration-500 group-hover:scale-[1.03]"
                  />
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between border-t border-stone-300 pt-3 text-[11px] font-bold text-stone-700">
                <span className="inline-flex items-center gap-1.5 text-stone-500">
                  <Clock className="h-3.5 w-3.5" />
                  {lead.readingTime}
                </span>
                <span className="uppercase tracking-wider text-primary group-hover:translate-x-0.5 transition">
                  Leer nota completa →
                </span>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
