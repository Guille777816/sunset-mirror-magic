import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen } from "lucide-react";
import { MAGAZINE_PAGES } from "@/data/revista";

export function RevistaShowcaseSection() {
  const firstBrand = MAGAZINE_PAGES[0];
  const samplePills = MAGAZINE_PAGES.slice(0, 6);

  return (
    <section
      id="revista-medidas"
      className="w-full border-y border-stone-200 bg-[#141518] py-16 md:py-24 text-white"
    >
      <div className="container mx-auto max-w-6xl px-4">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Izquierda: propuesta editorial limpia y aireada */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              <BookOpen className="h-3.5 w-3.5" />
              Edición Digital · {MAGAZINE_PAGES.length} Hojas
            </span>

            <h2 className="font-editorial text-4xl font-bold tracking-tight text-white sm:text-5xl leading-[1.08]">
              Revista de Marcas Le Radial
            </h2>

            <p className="text-sm sm:text-base text-stone-300 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Pasá hoja por hoja como en una revista impresa: cada marca tiene su propia ficha
              dedicada con foto de portada, modelos, años y medidas originales delantera y trasera.
              Tocá cualquier medida y comprala al instante en nuestra tienda.
            </p>

            {/* Acceso limpio a las primeras hojas */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
              {samplePills.map((b, idx) => (
                <Link
                  key={b.slug}
                  to="/revista/$marca"
                  params={{ marca: b.slug }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-stone-200 transition hover:border-amber-300/70 hover:text-white"
                >
                  <span className="font-mono text-[10px] text-amber-300">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {b.name}
                </Link>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
              <Link
                to="/revista"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-xs font-extrabold uppercase tracking-widest text-white shadow-xl transition hover:brightness-110"
              >
                Abrir la Revista
                <ArrowRight className="h-4 w-4" />
              </Link>
              {firstBrand && (
                <Link
                  to="/revista/$marca"
                  params={{ marca: firstBrand.slug }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-100 transition hover:bg-white/10"
                >
                  Ir directo a Hoja 01 ({firstBrand.name})
                </Link>
              )}
            </div>
          </div>

          {/* Derecha: mockup físico elegante de la tapa de la revista */}
          <div className="lg:col-span-6 flex justify-center">
            <Link
              to="/revista"
              className="group relative block w-full max-w-[440px] rounded-sm bg-[#faf9f5] p-5 sm:p-6 text-stone-900 shadow-[0_30px_80px_-15px_rgba(0,0,0,0.85),8px_8px_0_rgba(255,255,255,0.12),15px_15px_0_rgba(255,255,255,0.05)] transition duration-300 hover:-translate-y-1"
            >
              <div className="flex items-center justify-between border-b-2 border-stone-900 pb-2 text-[9px] font-extrabold uppercase tracking-[0.22em] text-stone-500">
                <span>REVISTA OFICIAL · 2026</span>
                <span>{MAGAZINE_PAGES.length} MARCAS</span>
              </div>

              <div className="py-3 text-center">
                <div className="font-editorial text-4xl font-bold tracking-tight text-stone-950 leading-none">
                  LE RADIAL
                </div>
                <div className="mt-1 text-[9px] font-extrabold uppercase tracking-[0.28em] text-primary">
                  Guía de Medidas por Marca y Año
                </div>
              </div>

              <div className="overflow-hidden border border-stone-200 bg-stone-950">
                <img
                  src="/images/revista/ferrari.jpg"
                  alt="Tapa Revista Le Radial — Ferrari Purosangue"
                  loading="lazy"
                  className="aspect-[16/11] w-full object-cover object-center transition duration-500 group-hover:scale-105"
                />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-3 text-[11px] font-bold text-stone-700">
                <span>Hoja 01: Ferrari · 02: Audi · 03: BMW…</span>
                <span className="text-primary group-hover:translate-x-0.5 transition">
                  Leer →
                </span>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
