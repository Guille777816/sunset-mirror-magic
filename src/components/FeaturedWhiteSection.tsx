import React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ShoppingCart, Truck, Plane } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getSettings } from "@/lib/settings.functions";
import { useCurrency } from "@/lib/currency";
import { useCart } from "@/lib/cart";
import { BrandLogo } from "./BrandLogo";
import { cleanTireSize } from "@/lib/utils";
import { resolveVehicleBackdrop } from "@/lib/product-enrichment";
import { getBrandPromoDiscount, getBrandReferencePrice } from "@/lib/brand-promos";
import { getProductSku } from "@/lib/product-sku";

interface Product {
  id: string;
  slug: string;
  brand: string;
  model: string;
  size: string;
  category: string;
  categories?: string[];
  price_ars: number;
  stock: number;
  image_url?: string | null;
  is_featured?: boolean;
  free_shipping?: boolean;
}

interface FeaturedWhiteSectionProps {
  products: Product[];
}

export function FeaturedWhiteSection({ products }: FeaturedWhiteSectionProps) {
  const { format } = useCurrency();
  const cart = useCart();

  const { data: settings } = useQuery<any>({
    queryKey: ["settings"],
    queryFn: () => getSettings().catch(() => null),
    staleTime: 60_000,
  });

  // 1) Ofertas Económicas (marcas económicas destacadas en stock con precios súper competitivos)
  const ECON_BRAND_RE = /^(CHEVRON|GEPORMAX|TRANSMATE|HIFLY|ROADWING|COMPASAL|SUNFULL|FIREMAX|AUSTONE|COTECHOO|ROADCRUZA|ROADCROSS|PALLYKING|NEUPAR|LINGLONG|WEST\s*LAKE|OVATION|WINDFORCE|MAXTREK|LANVIGATOR)$/i;
  const economicPool = (products || [])
    .filter(
      (p) =>
        Number(p.price_ars) > 50000 &&
        Number(p.price_ars) <= 280000 &&
        p.image_url &&
        ECON_BRAND_RE.test(String(p.brand || "").trim())
    )
    .sort((a, b) => {
      if (!!a.is_featured !== !!b.is_featured) return a.is_featured ? -1 : 1;
      return Number(a.price_ars) - Number(b.price_ars);
    });

  // Elegir 6 ofertas variadas (distintas medidas/segmentos para cubrir R13, R14, R15, R16 y camioneta)
  const economicOffers: Product[] = [];
  const seenEconBuckets = new Set<string>();
  for (const p of economicPool) {
    const rimMatch = String(p.size || "").toUpperCase().match(/R(\d{2})/);
    const bucket = `${p.category || "autos"}-R${rimMatch ? rimMatch[1] : "X"}`;
    if (seenEconBuckets.has(bucket) && economicOffers.length < 4) continue;
    seenEconBuckets.add(bucket);
    economicOffers.push(p);
    if (economicOffers.length >= 6) break;
  }
  const econIds = new Set(economicOffers.map((p) => p.id));

  // 2) Selección destacada multimarca (primeras marcas en stock)
  const featuredFlagged = (products || []).filter(
    (p) => p.is_featured && Number(p.price_ars) > 0 && !econIds.has(p.id)
  );
  const topBrandFallback = (products || []).filter(
    (p) =>
      Number(p.price_ars) > 0 &&
      !econIds.has(p.id) &&
      !p.slug?.startsWith("importacion-") &&
      /^(CONTINENTAL|MICHELIN|PIRELLI|BRIDGESTONE|GOODYEAR|YOKOHAMA|FATE)$/i.test(String(p.brand || "").trim())
  );
  const displayList =
    featuredFlagged.length >= 6
      ? featuredFlagged.slice(0, 6)
      : [...featuredFlagged, ...topBrandFallback.filter((p) => !featuredFlagged.some((f) => f.id === p.id))].slice(0, 6);

  if (displayList.length === 0 && economicOffers.length === 0) return null;

  const renderCard = (p: Product, isEconomicOffer: boolean) => {
    const isPickup = p.category === "camionetas" || p.category === "suv";
    const isTruck = p.category === "camiones" || p.category === "pesados";

    const tireImg = p.image_url || (isPickup
      ? "/images/continental-crosscontact-atr.webp"
      : isTruck
      ? "/images/tire-truck.jpg"
      : "/images/continental-premiumcontact-7.webp");

    const customVehicleBg = (p as any).vehicle_image_url || settings?.category_images?.[`vehicle:${p.id}`] || (p.slug ? settings?.category_images?.[`vehicle:${p.slug}`] : null);
    const customVehicleLabel = (p as any).vehicle_tag || settings?.category_images?.[`vehicle_label:${p.id}`] || (p.slug ? settings?.category_images?.[`vehicle_label:${p.slug}`] : null);

    const isImportacion =
      Boolean(p.slug?.startsWith("importacion-")) ||
      String((p as any).vehicle_tag || "").toLowerCase().includes("importaci");
    const autoBackdrop = resolveVehicleBackdrop(p);
    const vehicleBg = customVehicleBg || autoBackdrop.image;
    const vehicleLabel = customVehicleLabel || autoBackdrop.label;
    const priceArs = Number(p.price_ars) || 0;
    const promoDiscount = !isImportacion && priceArs > 0 ? getBrandPromoDiscount(p.brand) : null;
    const promoRefPrice = promoDiscount ? getBrandReferencePrice(priceArs, promoDiscount) : null;
    const sku = getProductSku(p, settings?.category_images);

    return (
      <div
        key={p.id}
        className={`group relative flex min-h-[460px] flex-col justify-between overflow-hidden rounded-3xl border p-6 transition-all duration-500 hover:border-neutral-900 hover:shadow-2xl ${
          isEconomicOffer
            ? "border-red-200/80 bg-white shadow-sm"
            : "border-neutral-200 bg-neutral-50/70"
        }`}
      >
        {/* 1. Fondo del Vehículo (Oculto normalmente, aparece en hover con zoom sutil) */}
        <div className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-hidden">
          <img
            src={vehicleBg}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover opacity-0 transition-all duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/35 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        </div>

        {/* 2. Top Badges */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider shadow-sm backdrop-blur-sm transition-colors ${
              isEconomicOffer
                ? "border-[#E3151A]/30 bg-[#E3151A] text-white"
                : "border-neutral-300 bg-white/90 text-neutral-800 group-hover:border-white/40 group-hover:bg-black/50 group-hover:text-white"
            }`}
          >
            {isEconomicOffer ? "🔥 Oferta económica" : "Más elegido"}
          </span>
          {p.free_shipping && (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-green-700 group-hover:bg-green-600/90 group-hover:text-white">
              <Truck className="h-3 w-3" /> Envío gratis
            </span>
          )}
        </div>

        {/* 3. Neumático Aislado */}
        <Link
          to="/producto/$slug"
          params={{ slug: p.slug }}
          className="relative z-10 my-4 block aspect-square w-full select-none"
        >
          {isImportacion ? (
            <span className="absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#0F2942] to-[#1D4ED8] px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-md border border-sky-300/40">
              <Plane className="h-3.5 w-3.5 text-amber-300" /> IMPORTACIÓN
            </span>
          ) : promoDiscount ? (
            <span className="absolute right-2 top-2 z-20 rounded-lg bg-[#E3151A] px-2.5 py-1 text-xs font-black uppercase tracking-wider text-white shadow-md border border-white/25">
              {promoDiscount}% OFF
            </span>
          ) : null}
          {Number(p.price_ars) > 0 && (
            <div className="absolute bottom-2 left-2 z-20 rounded-lg bg-black/85 backdrop-blur-md px-2.5 py-1 text-white shadow-md border border-white/10">
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 block leading-tight">
                15% OFF Transferencia
              </span>
              <span className="text-xs font-black tracking-tight text-white block">
                {format(Math.round(Number(p.price_ars) * 0.85))}
              </span>
            </div>
          )}
          <img
            src={tireImg}
            alt={`${p.brand} ${p.model} ${p.size}`}
            className="h-full w-full object-contain drop-shadow-xl transition-all duration-500 ease-out group-hover:scale-95 group-hover:opacity-0"
            loading="lazy"
            decoding="async"
          />
        </Link>

        {/* 4. Información y Detalles */}
        <div className="relative z-10 transition-transform duration-300">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <div className="rounded-lg bg-neutral-200/90 px-2 py-0.5 group-hover:bg-white/90 transition-colors">
              <BrandLogo brand={p.brand} className="h-6 w-auto max-w-[125px]" />
            </div>
            <span className="rounded-full bg-neutral-200/80 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-neutral-800 transition-colors group-hover:bg-white/20 group-hover:text-white">
              {vehicleLabel}
            </span>
          </div>

          <Link to="/producto/$slug" params={{ slug: p.slug }} className="block">
            <h3 className="text-2xl font-black uppercase tracking-tight text-neutral-900 transition-colors group-hover:text-white md:text-3xl">
              {cleanTireSize(p.size) || p.model}
            </h3>
            <p className="mt-1 line-clamp-1 text-sm font-semibold text-neutral-600 transition-colors group-hover:text-neutral-300">
              {p.brand} {p.model}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xs">
                STOCK
              </span>
              <span className="font-mono text-[10px] font-bold tracking-wider text-neutral-400 transition-colors group-hover:text-neutral-300">
                CÓD: {sku}
              </span>
            </div>
          </Link>

          <div className="mt-4 flex items-baseline justify-between border-t border-neutral-200/60 pt-3 transition-colors group-hover:border-white/20">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 transition-colors group-hover:text-emerald-300">
                Transferencia (15% OFF)
              </p>
              <p className="text-2xl font-black text-emerald-600 transition-colors group-hover:text-emerald-300">
                {format(Math.round(Number(p.price_ars) * 0.85))}
              </p>
              <p className="mt-0.5 text-xs font-medium text-neutral-500 transition-colors group-hover:text-neutral-300">
                {promoDiscount && promoRefPrice && (
                  <>
                    <span className="line-through opacity-75 mr-1.5">{format(promoRefPrice)}</span>
                    <span className="inline-block rounded bg-[#E3151A] px-1.5 py-0.5 text-[10px] font-black text-white mr-1.5">
                      {promoDiscount}% OFF
                    </span>
                  </>
                )}
                Lista: {format(Number(p.price_ars))} · 6 cuotas fijas de {format(Math.round(Number(p.price_ars) / 6))}
              </p>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <Link
              to="/producto/$slug"
              params={{ slug: p.slug }}
              className="flex-1 rounded-full border border-neutral-900 py-2.5 text-center text-xs font-black uppercase tracking-wider text-neutral-900 transition duration-300 hover:bg-neutral-900 hover:text-white group-hover:border-white group-hover:text-white group-hover:hover:bg-white group-hover:hover:text-black"
            >
              Ver detalle
            </Link>
            <button
              onClick={() => {
                cart.add({
                  id: p.id,
                  sku,
                  brand: p.brand,
                  model: p.model,
                  size: p.size,
                  price_ars: Number(p.price_ars),
                  image_url: p.image_url,
                });
                cart.open();
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#00A859] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-md transition hover:bg-[#008f4c] hover:scale-[1.03]"
              title="Comprar ahora"
              aria-label="Comprar"
            >
              <ShoppingCart className="h-4 w-4" />
              Comprar
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section id="productos-destacados" className="w-full bg-slate-50 py-16 lg:py-20 border-t border-slate-200 text-neutral-900">
      <div className="container mx-auto px-4 max-w-6xl space-y-16">
        {economicOffers.length > 0 && (
          <div>
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
              <div>
                <span className="inline-block rounded-md bg-[#E3151A] px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white">
                  🔥 Ofertas Económicas
                </span>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 md:text-4xl">
                  Precios de oportunidad en stock
                </h2>
              </div>
              <p className="text-sm text-slate-600 max-w-md">
                Opciones accesibles para auto y camioneta con 15% OFF por transferencia o 6 cuotas fijas y envíos a todo el país.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {economicOffers.map((p) => renderCard(p, true))}
            </div>
          </div>
        )}

        {displayList.length > 0 && (
          <div>
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
              <div>
                <span className="inline-block rounded-md bg-red-50 border border-red-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#E3151A]">
                  Selección Le Radial
                </span>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 md:text-4xl">
                  Neumáticos más buscados
                </h2>
              </div>
              <p className="text-sm text-slate-600 max-w-md">
                Primeras marcas con garantía de fábrica, 15% OFF por transferencia bancaria y envíos a todo el país.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {displayList.map((p) => renderCard(p, false))}
            </div>
          </div>
        )}

        <div className="pt-2 text-center">
          <a
            href="#buscador"
            className="inline-flex items-center gap-2 rounded-full border-2 border-neutral-900 px-8 py-3.5 text-xs font-black uppercase tracking-wider text-neutral-900 hover:bg-neutral-900 hover:text-white transition duration-200 shadow-sm"
          >
            Ver todos los modelos en catálogo <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
