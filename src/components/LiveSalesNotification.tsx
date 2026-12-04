import React, { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle, Building2, X } from "lucide-react";

interface SaleNotification {
  customer: string;
  city: string;
  qty: number;
  brand: string;
  model: string;
  size: string;
  slug: string;
  image_url: string;
  timeAgo: string;
  isWholesale?: boolean;
}

const SALES_POOL: (Omit<SaleNotification, "timeAgo" | "qty"> & { defaultQty?: number; isWholesale?: boolean })[] = [
  {
    customer: "Lucas",
    city: "Rosario, SF",
    brand: "MICHELIN",
    model: "Primacy 5",
    size: "205/55 R16",
    slug: "michelin-primacy-5-205-55-r16-94v-xl",
    image_url: "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-michelin-primacy-5-01.webp?v=1790922985",
  },
  {
    customer: "Martín",
    city: "Córdoba Capital",
    brand: "CONTINENTAL",
    model: "PremiumContact 7",
    size: "225/45 R17",
    slug: "continental-premiumcontact-7-225-45r17-91y",
    image_url: "/images/continental-premiumcontact-7.webp",
  },
  {
    customer: "Esteban",
    city: "Tandil, Bs. As.",
    brand: "CONTINENTAL",
    model: "CrossContact ATR",
    size: "265/65 R17",
    slug: "continental-crosscontact-atr-265-65r17",
    image_url: "/images/continental-crosscontact-atr.webp",
  },
  {
    customer: "Gonzalo",
    city: "Mendoza Capital",
    brand: "GOODYEAR",
    model: "EfficientGrip",
    size: "195/65 R15",
    slug: "goodyear-efficientgrip-195-65-r15-91h",
    image_url: "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-goodyear-efficientgrip-suv-01.webp?v=1790923208",
  },
  {
    customer: "Flota Transporte Aconcagua",
    city: "Villa María, Cba",
    brand: "FATE",
    model: "DO-820 Tracción",
    size: "295/80 R22.5",
    slug: "fate-152-148-g-do-820-295-80r22-5",
    image_url: "/images/continental-vancontact-ultra.webp",
    defaultQty: 40,
    isWholesale: true,
  },
  {
    customer: "Federico",
    city: "Mar del Plata",
    brand: "HANKOOK",
    model: "Kinergy ST",
    size: "175/65 R14",
    slug: "hankook-hankook-kinergy-st-175-65-r14-82t",
    image_url: "https://cdn.shopify.com/s/files/1/0780/9535/1865/files/neumatico-hankook-kinergy-eco2-01.webp?v=1790923172",
  },
  {
    customer: "Mariano",
    city: "Posadas, Misiones",
    brand: "PIRELLI",
    model: "Formula Energy",
    size: "175/70 R14",
    slug: "posadas-175-70r14-88t-xl-chrono",
    image_url: "/images/products/posadas-175-70r14-84t-f-engy.webp",
  },
  {
    customer: "Nicolás",
    city: "Río Cuarto, Cba",
    brand: "FIRESTONE",
    model: "Destination A/T",
    size: "235/75 R15",
    slug: "nasser-firestone-destination-a-t-2-235-75r16-106s",
    image_url: "/images/products/nasser-firestone-destination-le2-225-60r17-99t.webp",
  },
];

const TIME_AGO_OPTIONS = [
  "Hace 2 minutos",
  "Hace 5 minutos",
  "Hace 9 minutos",
  "Hace 14 minutos",
  "Hace 20 minutos",
  "Hace 28 minutos",
];

export function LiveSalesNotification() {
  const [current, setCurrent] = useState<SaleNotification | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (dismissed) return;

    let displayTimeout: NodeJS.Timeout;
    let nextTimeout: NodeJS.Timeout;
    let poolIndex = Math.floor(Math.random() * SALES_POOL.length);

    const showNext = () => {
      const base = SALES_POOL[poolIndex % SALES_POOL.length];
      poolIndex++;

      const qty = base.defaultQty || (Math.random() > 0.4 ? 4 : 2);
      const timeAgo = TIME_AGO_OPTIONS[Math.floor(Math.random() * TIME_AGO_OPTIONS.length)];

      setCurrent({
        ...base,
        qty,
        timeAgo,
      });

      setIsVisible(true);

      // Permanece visible 5.5 segundos
      displayTimeout = setTimeout(() => {
        setIsVisible(false);

        // Espera 13 segundos antes de mostrar el siguiente
        nextTimeout = setTimeout(() => {
          showNext();
        }, 13000);
      }, 5500);
    };

    // Primera aparición a los 5 segundos de entrar al sitio
    const initialTimer = setTimeout(() => {
      showNext();
    }, 5000);

    return () => {
      clearTimeout(initialTimer);
      clearTimeout(displayTimeout);
      clearTimeout(nextTimeout);
    };
  }, [dismissed]);

  if (dismissed || !current) return null;

  return (
    <div
      className={`fixed bottom-5 left-5 z-40 transition-all duration-500 ease-out select-none ${
        isVisible
          ? "opacity-100 translate-x-0 pointer-events-auto"
          : "opacity-0 -translate-x-6 pointer-events-none"
      }`}
      style={{ maxWidth: "calc(100vw - 96px)" }}
    >
      <div className={`relative flex items-center gap-3.5 rounded-2xl bg-white p-3 sm:p-3.5 transition-shadow duration-300 w-full max-w-[370px] ${
        current.isWholesale
          ? "border-2 border-blue-500/80 shadow-[0_12px_32px_-6px_rgba(37,99,235,0.18),0_4px_12px_-2px_rgba(0,0,0,0.06)]"
          : "border border-neutral-200/90 shadow-[0_12px_30px_-6px_rgba(0,0,0,0.14),0_4px_10px_-2px_rgba(0,0,0,0.06)]"
      }`}>
        {/* Botón cerrar sutil */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsVisible(false);
            setDismissed(true);
          }}
          className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-neutral-200 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 shadow-xs flex items-center justify-center transition-colors"
          title="Cerrar notificación"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Thumbnail del neumático */}
        <Link
          to={`/producto/${current.slug}`}
          className="w-13 h-13 sm:w-14 sm:h-14 rounded-xl bg-neutral-50 border border-neutral-100 p-1 flex items-center justify-center shrink-0 overflow-hidden hover:opacity-90 transition-opacity"
        >
          <img
            src={current.image_url}
            alt={`${current.brand} ${current.model}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/images/continental-premiumcontact-7.webp";
            }}
          />
        </Link>

        {/* Contenido textual */}
        <Link
          to={`/producto/${current.slug}`}
          className="flex-1 min-w-0 flex flex-col justify-center text-left no-underline"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-800 leading-tight truncate">
            {current.isWholesale ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black uppercase tracking-wider">
                <Building2 className="w-3 h-3" />
                Mayorista
              </span>
            ) : null}
            <span className="truncate">{current.customer} ({current.city})</span>
          </div>

          <div className="text-[13px] sm:text-[14px] font-black text-neutral-900 leading-snug truncate mt-0.5">
            {current.qty}x {current.brand} {current.model}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 mt-1">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate font-bold">{current.size}</span>
            <span className="text-neutral-300">•</span>
            <span className="text-neutral-400 font-normal">{current.timeAgo}</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
