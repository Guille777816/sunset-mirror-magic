import { Link } from "@tanstack/react-router";
import { BookOpen, ArrowRight, Sparkles, ShieldCheck } from "lucide-react";
import { FEATURED_BRAND_GUIDES, ALL_BRAND_GUIDES } from "@/data/revista";

export function RevistaShowcaseSection() {
  const ferrari = FEATURED_BRAND_GUIDES.find((b) => b.slug === "ferrari");
  const quickBrands = FEATURED_BRAND_GUIDES.filter((b) => b.slug !== "ferrari").slice(0, 8);

  return (
    <section
      id="revista-medidas"
      className="w-full border-y border-neutral-200 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 py-14 md:py-20 text-white"
    >
      <div className="container mx-auto max-w-6xl px-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
              <BookOpen className="h-3.5 w-3.5" />
              Revista Le Radial · Guía Oficial por Marca
            </span>
            <h2 className="mt-4 text-3xl font-black tracking-tight text-white md:text-4xl leading-tight">
              Conocé las medidas originales de cada marca y año
            </h2>
            <p className="mt-3 text-sm md:text-base text-slate-300">
              Armamos nuestra revista interactiva con las{" "}
              <strong className="text-white">{ALL_BRAND_GUIDES.length} marcas</strong> del mercado
              argentino —desde <strong className="text-white">Ferrari, Porsche y Lamborghini</strong>{" "}
              hasta pickups, SUVs y autos urbanos—. Tocá tu modelo y entrá directo a comprar tu medida.
            </p>
          </div>

          <Link
            to="/revista"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-primary-foreground shadow-lg transition hover:brightness-110"
          >
            Visitar nuestra Revista
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          {/* Portada destacada: Ferrari Purosangue real en Le Radial */}
          {ferrari && (
            <Link
              to="/revista/$marca"
              params={{ marca: ferrari.slug }}
              className="group relative overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-2xl lg:col-span-6 flex flex-col justify-end min-h-[340px] md:min-h-[400px]"
            >
              <img
                src={ferrari.coverImage}
                alt="Ferrari Purosangue V12 en Le Radial SRL Ultra High Performance"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/15" />
              <div className="relative z-10 p-6 md:p-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white">
                    <Sparkles className="h-3 w-3" /> Edición Destacada
                  </span>
                  <span className="rounded-full border border-white/25 bg-black/50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-200 backdrop-blur-sm">
                    Homologación Ferrari K1 / K2
                  </span>
                </div>
                <h3 className="mt-3 text-2xl font-black tracking-tight text-white md:text-3xl">
                  Ferrari — Purosangue V12, 12Cilindri, SF90, 296 y clásicos
                </h3>
                <p className="mt-2 text-sm text-slate-200 line-clamp-2">
                  Tabla completa de medidas escalonadas delantera/trasera con neumáticos Michelin Ultra High Performance.
                </p>
                <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-amber-300 group-hover:translate-x-1 transition">
                  Abrir guía Ferrari <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          )}

          {/* Grilla rápida de marcas destacadas */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
              {quickBrands.map((brand) => (
                <Link
                  key={brand.slug}
                  to="/revista/$marca"
                  params={{ marca: brand.slug }}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-white/30 hover:bg-white/[0.09]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        {brand.origin}
                      </span>
                      <h3 className="mt-0.5 text-lg font-black tracking-tight text-white group-hover:text-amber-300 transition">
                        {brand.name}
                      </h3>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300 line-clamp-2">
                    {brand.tagline}
                  </p>
                  {brand.homologationCode && (
                    <span className="mt-2.5 inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                      <ShieldCheck className="h-3 w-3 text-emerald-400" />
                      {brand.homologationCode}
                    </span>
                  )}
                </Link>
              ))}
            </div>

            <Link
              to="/revista"
              className="flex items-center justify-between rounded-2xl border border-dashed border-white/25 bg-white/[0.03] px-5 py-4 transition hover:border-primary hover:bg-primary/15"
            >
              <div>
                <div className="text-sm font-extrabold text-white">
                  ¿Buscás otra marca? Explorá las {ALL_BRAND_GUIDES.length} marcas completas
                </div>
                <p className="text-xs text-slate-300">
                  Jeep, RAM, Fiat, Peugeot, Renault, Honda, Nissan, Hyundai, Kia, Chery, BAIC, Haval y más.
                </p>
              </div>
              <span className="ml-4 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-slate-950 font-black">
                →
              </span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
