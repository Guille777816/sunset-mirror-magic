import React from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";

interface Props {
  whatsappNumber?: string;
}

export function DocLeRadialFloatingWidget({ whatsappNumber = "5491123951455" }: Props) {
  const { data: settings } = useQuery<any>({ queryKey: ["settings"] });
  const effectiveNumber = settings?.whatsapp || whatsappNumber || "5491123951455";
  const cleanNumber = String(effectiveNumber).replace(/\D/g, "");
  const waText = encodeURIComponent(
    "¡Hola Le Radial! Estaba viendo la web y quería consultar precio y stock de neumáticos."
  );
  const waHref = `https://wa.me/${cleanNumber}?text=${waText}`;

  return (
    <a
      href={waHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Consultar por WhatsApp con Le Radial"
      className="fixed bottom-5 right-5 z-50 group flex items-center gap-3 rounded-full bg-[#25D366] pl-2 pr-4 py-2 text-white shadow-xl shadow-black/25 transition-transform duration-200 hover:scale-105 hover:bg-[#1ebe5d]"
    >
      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-white bg-white">
        <img
          src="/images/doc-leradial-thumb.jpg"
          alt="Asesor Le Radial"
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </span>
      <span className="flex flex-col text-left leading-tight">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-white/90">
          ¿Dudas con tu medida?
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-extrabold">
          <MessageCircle className="h-4 w-4 fill-current" />
          Escribinos por WhatsApp
        </span>
      </span>
    </a>
  );
}
