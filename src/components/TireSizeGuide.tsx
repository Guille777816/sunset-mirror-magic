import React, { useState } from "react";

interface GuidePart {
  id: number;
  code: string;
  short: string;
  title: string;
  desc: string;
  left: string;
  top: string;
}

const PARTS: GuidePart[] = [
  {
    id: 1,
    code: "225",
    short: "Ancho",
    title: "Ancho de sección (225 mm)",
    desc: "Es el ancho del neumático de flanco a flanco expresado en milímetros.",
    left: "36.6%",
    top: "51.3%",
  },
  {
    id: 2,
    code: "40",
    short: "Perfil / Alto",
    title: "Relación de perfil (40%)",
    desc: "Porcentaje de la altura del costado respecto del ancho. A menor número, perfil más bajo y deportivo.",
    left: "51.9%",
    top: "50.1%",
  },
  {
    id: 3,
    code: "R",
    short: "Radial",
    title: "Construcción Radial (R)",
    desc: "Indica estructura interna radial, el estándar moderno de seguridad, confort y durabilidad.",
    left: "58.9%",
    top: "50.8%",
  },
  {
    id: 4,
    code: "18",
    short: "Aro / Rodado",
    title: "Diámetro de llanta (18 pulgadas)",
    desc: "Tamaño del aro o llanta en el que se monta la cubierta (por ejemplo: rodado 14, 15, 16, 17 o 18).",
    left: "65.5%",
    top: "52.3%",
  },
  {
    id: 5,
    code: "92Y",
    short: "Carga y Vel.",
    title: "Índice de carga (92) y velocidad (Y)",
    desc: "Peso máximo soportado por rueda (92 = 630 kg) y velocidad máxima certificada (Y = hasta 300 km/h).",
    left: "78.7%",
    top: "57.6%",
  },
];

export function TireSizeGuide() {
  const [active, setActive] = useState<number>(1);
  const current = PARTS.find((p) => p.id === active) || PARTS[0];

  return (
    <section id="tire-size-guide" className="w-full bg-white py-16 border-t border-slate-200 text-slate-900">
      <div className="container mx-auto px-4 max-w-5xl">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-block rounded-full bg-slate-100 border border-slate-200 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-slate-600">
            Guía práctica
          </span>
          <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 md:text-4xl">
            ¿Cómo leer la medida de tu cubierta?
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Tocá cualquier punto sobre la cubierta para ver qué significa cada número del costado.
          </p>
        </div>

        {/* Imagen real del flanco con puntos interactivos */}
        <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-lg">
          <div className="relative w-full overflow-hidden">
            <img
              src="/images/guia-medida-neumatico.jpg"
              alt="Cómo leer la medida en el flanco de un neumático 225/40R18 92Y"
              className="block w-full h-auto object-cover select-none"
              loading="lazy"
              decoding="async"
            />
            {/* Sutil gradiente inferior para integración prolija */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 to-transparent" />

            {/* Etiqueta limpia de Le Radial en esquina superior izquierda */}
            <div className="absolute left-[1%] top-[9%] rounded-xl bg-white px-3.5 py-2 shadow-md border border-slate-200/90">
              <span className="text-[11px] sm:text-xs font-extrabold tracking-wide text-slate-900">
                Le Radial · <span className="font-mono text-[#E3151A]">225/40 R18 92Y</span>
              </span>
            </div>

            {/* Hotspots interactivos alineados sobre los 5 puntos */}
            {PARTS.map((part) => {
              const isSelected = part.id === active;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setActive(part.id)}
                  onMouseEnter={() => setActive(part.id)}
                  style={{ left: part.left, top: part.top }}
                  aria-label={`${part.code}: ${part.title}`}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 z-20 cursor-pointer focus:outline-none"
                >
                  <span
                    className={`relative flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full transition-transform duration-200 ${
                      isSelected ? "scale-125" : "scale-100 hover:scale-115"
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute inset-0 rounded-full bg-white/80 animate-ping" />
                    )}
                    <span
                      className={`relative h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full border-2 border-white shadow-md transition-colors ${
                        isSelected ? "bg-[#E3151A]" : "bg-[#E3151A]/85 group-hover:bg-[#E3151A]"
                      }`}
                    />
                  </span>

                  {/* Tooltip flotante del punto activo */}
                  {isSelected && (
                    <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-900 shadow-lg border border-slate-200">
                      <span className="font-mono text-[#E3151A] mr-1">{part.code}</span>
                      {part.short}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Barra de explicación activa sobre el pie de la foto */}
            <div className="absolute inset-x-3 bottom-3 sm:inset-x-5 sm:bottom-4 z-10 rounded-2xl bg-white/95 backdrop-blur-md px-4 py-3 shadow-lg border border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs sm:text-sm font-black text-white">
                  {current.code}
                </span>
                <span className="text-sm font-extrabold text-slate-900">{current.title}</span>
              </div>
              <p className="text-xs text-slate-600 sm:text-right max-w-md">{current.desc}</p>
            </div>
          </div>

          {/* Pestañas claras debajo de la imagen */}
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white border-t border-slate-200">
            {PARTS.map((part) => {
              const isSelected = part.id === active;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setActive(part.id)}
                  className={`px-3 py-3.5 text-left transition cursor-pointer ${
                    isSelected
                      ? "bg-slate-50 border-t-2 border-t-[#E3151A]"
                      : "bg-white hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-base font-black text-slate-900">{part.code}</span>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${isSelected ? "text-[#E3151A]" : "text-slate-400"}`}>
                      {part.short}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-500 line-clamp-2">
                    {part.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
