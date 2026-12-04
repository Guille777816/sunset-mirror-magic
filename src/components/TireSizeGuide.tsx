import React, { useState } from "react";

const PARTS = [
  {
    id: 1,
    code: "205",
    title: "Ancho de sección (mm)",
    short: "Ancho",
    desc: "Es el ancho del neumático medido de flanco a flanco en milímetros (ejemplo: 205 mm).",
  },
  {
    id: 2,
    code: "55",
    title: "Perfil o serie (%)",
    short: "Alto / Perfil",
    desc: "Porcentaje de la altura del costado respecto del ancho (55% de 205 mm). A menor número, perfil más bajo y deportivo.",
  },
  {
    id: 3,
    code: "R16",
    title: "Construcción radial y rodado (pulgadas)",
    short: "Aro / Rodado",
    desc: "La R indica construcción radial y el número es el diámetro de la llanta en pulgadas (ejemplo: rodado 16).",
  },
];

export function TireSizeGuide() {
  const [active, setActive] = useState<number>(1);
  const current = PARTS.find((p) => p.id === active) || PARTS[0];

  return (
    <section id="tire-size-guide" className="w-full bg-white py-16 border-t border-slate-200 text-slate-900">
      <div className="container mx-auto px-4 max-w-5xl">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-block rounded-md bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-600">
            Guía práctica
          </span>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 md:text-3xl">
            ¿Cómo leer la medida en tu cubierta?
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Tocá cada bloque para identificar los 3 números grabados en el lateral de tu neumático.
          </p>
        </div>

        {/* Diagrama interactivo original en código / SVG */}
        <div className="mt-10 rounded-3xl border border-slate-200 bg-slate-950 p-6 md:p-10 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-center gap-2 md:gap-4 font-mono">
            <button
              type="button"
              onClick={() => setActive(1)}
              className={`rounded-2xl px-5 py-3 text-3xl md:text-5xl font-black transition border-2 ${
                active === 1
                  ? "bg-[#E3151A] border-red-400 text-white scale-105 shadow-lg shadow-red-900/40"
                  : "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
              }`}
            >
              205
            </button>
            <span className="text-3xl md:text-5xl font-light text-slate-500">/</span>
            <button
              type="button"
              onClick={() => setActive(2)}
              className={`rounded-2xl px-5 py-3 text-3xl md:text-5xl font-black transition border-2 ${
                active === 2
                  ? "bg-[#E3151A] border-red-400 text-white scale-105 shadow-lg shadow-red-900/40"
                  : "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
              }`}
            >
              55
            </button>
            <button
              type="button"
              onClick={() => setActive(3)}
              className={`rounded-2xl px-5 py-3 text-3xl md:text-5xl font-black transition border-2 ${
                active === 3
                  ? "bg-[#E3151A] border-red-400 text-white scale-105 shadow-lg shadow-red-900/40"
                  : "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
              }`}
            >
              R16
            </button>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {PARTS.map((part) => {
              const isSelected = part.id === active;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setActive(part.id)}
                  className={`text-left rounded-2xl p-4 border transition ${
                    isSelected
                      ? "bg-white/10 border-[#E3151A] text-white"
                      : "bg-white/5 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-red-400">
                      {part.short}
                    </span>
                    <span className="font-mono text-sm font-bold text-white">{part.code}</span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-white">{part.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{part.desc}</p>
                </button>
              );
            })}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            Seleccionado: <strong className="text-white">{current.code}</strong> — {current.title}
          </p>
        </div>
      </div>
    </section>
  );
}
