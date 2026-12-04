import React from "react";
import { Instagram, Facebook } from "lucide-react";

interface SocialCollageSectionProps {
  instagramUrl?: string;
  facebookUrl?: string;
}

export function SocialCollageSection({
  instagramUrl = "https://www.instagram.com/leradialneumaticos",
  facebookUrl = "https://www.facebook.com/profile.php?id=61592486653896",
}: SocialCollageSectionProps) {
  return (
    <section className="relative overflow-hidden bg-slate-950 py-16 text-white border-t border-slate-800">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-8 md:p-12 text-center shadow-2xl">
          <span className="inline-block rounded-full bg-red-500/15 border border-red-500/30 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-red-400">
            Comunidad Le Radial
          </span>
          <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-white md:text-4xl">
            Seguinos en nuestras redes
          </h2>
          <p className="mt-3 text-sm md:text-base text-slate-300 max-w-xl mx-auto">
            Ofertas semanales, ingresos de stock en primeras marcas y consejos técnicos para cuidar tus cubiertas.
          </p>

          <div className="mt-7 flex flex-wrap justify-center items-center gap-4">
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] px-7 py-3 text-sm font-bold tracking-wide text-white shadow-lg transition hover:opacity-95"
            >
              <Instagram className="h-4 w-4" />
              <span>Instagram</span>
            </a>

            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#1877f2] px-7 py-3 text-sm font-bold tracking-wide text-white shadow-lg transition hover:bg-[#166fe5]"
            >
              <Facebook className="h-4 w-4" />
              <span>Facebook</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
