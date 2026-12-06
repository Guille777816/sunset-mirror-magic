import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Phone, ShoppingCart, User, Users, Search, Truck, AlertTriangle, MapPin, Plus, Instagram, Facebook, Star, ChevronDown, Camera, CreditCard, CheckCircle2, ShieldCheck, Lock, ExternalLink } from "lucide-react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import heroTire from "@/assets/hero-tire.jpg";
import tireCar from "@/assets/tire-car.jpg";
import tireSuv from "@/assets/tire-suv.jpg";
import tireTruck from "@/assets/tire-truck.jpg";
import tireAgro from "@/assets/tire-agro.jpg";
import tireMoto from "@/assets/tire-moto.jpg";
import { supabase } from "@/integrations/supabase/client";
import { listPublicProducts } from "@/lib/products.functions";
import { getSettings, parseBranches } from "@/lib/settings.functions";
import { listPublicBanners } from "@/lib/banners.functions";
import { listApprovedTestimonials, submitTestimonial } from "@/lib/testimonials.functions";
import { useCart } from "@/lib/cart";
import { useCurrency, CURRENCIES, type Currency } from "@/lib/currency";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";
import { TireSizeGuide } from "@/components/TireSizeGuide";
import { FeaturedWhiteSection } from "@/components/FeaturedWhiteSection";
import { FloatingSearchButton } from "@/components/FloatingSearchButton";
import { SocialCollageSection } from "@/components/SocialCollageSection";
import { BranchLocationSection } from "@/components/BranchLocationSection";
import { cleanTireSize } from "@/lib/utils";
import { SunsetStoreView } from "@/components/SunsetStoreView";
import { AllSizesBrowser } from "@/components/AllSizesBrowser";
import { BrandLogo } from "@/components/BrandLogo";
import { InteractiveTireSearch } from "@/components/InteractiveTireSearch";
import { DocLeRadialSearchLoader } from "@/components/DocLeRadialSearchLoader";
import { getBrandPromoDiscount, getBrandReferencePrice } from "@/lib/brand-promos";

const HEADER_LOGO_URL = "/images/logo-leradial.png";
const CIRCLE_LOGO_URL = "/images/logo-leradial.png";

function optimizeImg(url: string | undefined | null, width: number, quality = 70): string {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("/")) return url;
  if (url.includes("/storage/v1/object/public/")) {
    const rewritten = url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/");
    const sep = rewritten.includes("?") ? "&" : "?";
    return `${rewritten}${sep}width=${width}&quality=${quality}&resize=contain`;
  }
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${width}&output=webp&q=${quality}&fit=contain`;
  }
  return url;
}

export const Route = createFileRoute("/")({
  head: ({ loaderData }) => {
    const s = (loaderData as any)?.settings as Record<string, any> | null;
    const logoUrl = s?.logo_url || DEFAULT_OG_IMAGE;
    const heroImgUrl = optimizeImg(s?.hero_image_url, 800, 60);

    // Schema.org Organization JSON-LD
    const orgJsonLd: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Le Radial SRL",
      url: SITE_URL,
      logo: logoUrl,
      image: logoUrl,
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
          ],
          opens: "08:00",
          closes: "17:00",
        },
      ],
    };
    if (s?.phone) orgJsonLd.telephone = s.phone;
    if (s?.email) orgJsonLd.email = s.email;
    if (s?.address) {
      orgJsonLd.address = {
        "@type": "PostalAddress",
        streetAddress: s.address,
        addressCountry: "AR",
      };
    }
    const sameAs: string[] = [];
    if (s?.instagram) sameAs.push(s.instagram);
    if (s?.facebook) sameAs.push(s.facebook);
    if (sameAs.length) orgJsonLd.sameAs = sameAs;

    return {
      meta: [
        { title: "Le Radial — Cubiertas y neumáticos en Buenos Aires" },
        { name: "description", content: "Venta de cubiertas para autos, camionetas, camiones y maquinaria agrícola. Buscá por medida, elegí tu moneda y comprá online. Envíos a toda la Argentina." },
        { property: "og:title", content: "Le Radial — Cubiertas y neumáticos" },
        { property: "og:description", content: "Cubiertas para autos, camionetas, camiones y agro. Envíos a toda la Argentina." },
        { property: "og:type", content: "website" },
        { property: "og:image", content: logoUrl },
        { property: "og:url", content: SITE_URL },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: logoUrl },
      ],
      links: [
        { rel: "canonical", href: SITE_URL },
        ...(heroImgUrl ? [{ rel: "preload", as: "image", href: heroImgUrl, fetchPriority: "high" as any }] : []),
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(orgJsonLd),
        },
      ],
    };
  },
  // Carga los datos en el servidor: la portada llega al navegador con los
  // productos ya renderizados, sin la espera de 3-5 s del fetch en el cliente.
  loader: async () => {
    // Si el backend no responde, la portada igual se muestra y el navegador reintenta.
    const [products, settings, banners, testimonials] = await Promise.all([
      listPublicProducts().catch((err) => {
        console.error("Error loading products in loader:", err);
        return [];
      }),
      getSettings().catch(() => null),
      listPublicBanners().catch(() => []),
      listApprovedTestimonials().catch(() => []),
    ]);
    return {
      products: Array.isArray(products) ? products : [],
      settings: settings ?? null,
      banners: Array.isArray(banners) ? banners : [],
      testimonials: Array.isArray(testimonials) ? testimonials : [],
    };
  },

  validateSearch: (search: Record<string, unknown>): { categoria?: string; medida?: string; marca?: string; q?: string } => ({
    categoria: (search?.categoria as string) || (search?.cat as string) || undefined,
    medida: (search?.medida as string) || (search?.size as string) || undefined,
    marca: (search?.marca as string) || (search?.brand as string) || undefined,
    q: (search?.q as string) || (search?.buscar as string) || undefined,
  }),
  staleTime: 60_000,
  errorComponent: ({ error }: { error: unknown }) => (
    <div role="alert" className="p-8 text-center">{(error as Error)?.message ?? "Error"}</div>
  ),
  component: Index,
});


const CATEGORY_CONFIG = [
  { slug: "autos",        label: "Autos",        img: tireCar },
  { slug: "camionetas",   label: "Camionetas",   img: tireSuv },
  { slug: "suv",          label: "SUV",          img: tireSuv },
  { slug: "camiones",     label: "Camiones",     img: tireTruck },
  { slug: "agricolas",    label: "Agrícolas",    img: tireAgro },
  { slug: "industriales", label: "Industriales", img: tireTruck },
  { slug: "motos",        label: "Motos",        img: tireMoto },
];

const categoryImg: Record<string, string> = {
  autos: tireCar, camionetas: tireSuv, suv: tireSuv, camiones: tireTruck, agricolas: tireAgro, industriales: tireTruck, motos: tireMoto,
};

const NORMALIZE_CAT: Record<string, string> = {
  auto: "autos",
  autos: "autos",
  pasajero: "autos",
  camioneta: "camionetas",
  camionetas: "camionetas",
  "camioneta-comercial": "camionetas",
  suv: "suv",
  camion: "camiones",
  camiones: "camiones",
  transporte: "camiones",
  agricola: "agricolas",
  agricolas: "agricolas",
  industrial: "industriales",
  industriales: "industriales",
  vial: "industriales",
  construccion: "industriales",
  mineria: "industriales",
  moto: "motos",
  motos: "motos",
  motocicleta: "motos",
  motocicletas: "motos",
  bateria: "baterias",
  baterias: "baterias",
  lona: "lonas",
  lonas: "lonas",
  aceite: "aceites",
  aceites: "aceites",
  lubricante: "aceites",
  lubricantes: "aceites",
};

const MOTO_KEYWORDS = [
  "starcross", "scorcher", "road 6", "pilot road", "commander",
  "anakee", "ac 10", "city grip", "bib mouse", "bib mousse", "reggae", "tourance"
];

function isMotoItem(p: any): boolean {
  const m = String(p?.model || "").toLowerCase();
  const b = String(p?.brand || "").toLowerCase();
  return MOTO_KEYWORDS.some((kw) => m.includes(kw)) || (b.includes("michelin") && m.includes("tracker"));
}

// Un producto puede pertenecer a varias categorías (columna `categories`).
export function productCategories(p: any): string[] {
  if (isMotoItem(p)) return ["motos"];
  const list = Array.isArray(p?.categories) ? p.categories.filter(Boolean) : [];
  const raw = list.length ? list : (p?.category ? [p.category] : []);
  const res = raw.map((c: any) => {
    const s = String(c).toLowerCase().trim();
    return NORMALIZE_CAT[s] || s;
  });
  if (p?.size && (p.size.toUpperCase().includes("11L") || p.size.toUpperCase().includes("12.5L"))) {
    if (!res.includes("agricolas")) res.push("agricolas");
  }
  return res;
}
function inCategory(p: any, slug: string): boolean {
  return productCategories(p).includes(slug);
}
function primaryCategory(p: any): string {
  return productCategories(p)[0] ?? "";
}

const widths = [
  "Todos",
  "145","155","165","175","185","195","205","215","225","235","245","255","265","275","285","295","305","315","320","385","400","405","460","600","650","850",
  "05.00","06.00","06.50","07.00","07.50","08.25","08.30","09.00","09.50",
  "10.00","10.5","10.5/80","11.00","11L","12.00","12.4","12.5","12.5L","12.5/80","13.00","13.6","14.00","14.9","15.5",
  "16.70","16.90","17.5","18.4","19.5","20.5","20.8","21.00","23.1","23.5","24.5",
  "27","28.00","30.5","31.00","32.00","33.00","35.00",
];
const heights = ["Todos","8.50","10.50","12.50","25","30","35","40","45","50","55","60","65","70","75","80","85"];
const rims = [
  "Todos",
  "08","09","10","11","12","13","14","15","15.3","15.5","16","16.5","17","17.5","18","19","19.5","20","21","22","22.5",
  "24","24.5","25","26","28","30","30.5","32","34","36","38","42",
];

const VALID_NAV_CATEGORIES = new Set([
  "autos",
  "camionetas",
  "suv",
  "camiones",
  "agricolas",
  "industriales",
  "motos",
  "baterias",
  "lonas",
  "ofertas",
]);

function parseCategoryAndMeasureFromPath(pathname: string): { category?: string; medida?: string } | null {
  const clean = pathname.replace(/^\/+|\/+$/g, "");
  if (!clean) return null;
  const parts = clean.split("/");

  if (parts.length === 1) {
    const first = parts[0].toLowerCase();
    if (VALID_NAV_CATEGORIES.has(first)) {
      return { category: first };
    }
    if (/\d/.test(first) && (first.includes("r") || first.includes("x") || first.includes("-"))) {
      return { medida: first };
    }
  } else if (parts.length === 2) {
    const first = parts[0].toLowerCase();
    const second = parts[1].toLowerCase();
    if (VALID_NAV_CATEGORIES.has(first)) {
      return { category: first, medida: second };
    }
    if (first === "medida") {
      return { medida: second };
    }
  }
  return null;
}

function parseMeasureDetails(raw?: string | null): { w?: string; h?: string; r?: string } {
  if (!raw) return {};
  let s = String(raw).trim();
  try {
    s = decodeURIComponent(s);
  } catch {}
  s = s.replace(/%2f/gi, "/").replace(/%20/g, " ").trim();
  s = s.replace(/(\d+),(\d+)/g, "$1.$2");

  // 3-part Imperial / decimal / metric: 31x10.50xr15, 31x10.50r15, 33x12.50R15, 10.5/65R16, 10.5/65-16
  const m3Part = s.match(/^(\d{1,3}(?:\.\d+)?)\s*(?:[\/\-xX\s]+)\s*(\d{1,2}(?:\.[0-9]+)?)\s*(?:Z?R\s*|[\/\-xX\s]+)\s*(\d{1,2}(?:\.[0-9])?)\b/i);
  if (m3Part) {
    return { w: m3Part[1], h: m3Part[2], r: m3Part[3] };
  }

  // Metric: 205/55R16, 205-55r16, 185 60 15, 245/30ZR20, 235/75R15
  const mMet = s.match(/(\d{3})\s*(?:[\/\-\s]+)\s*(\d{2}(?:\.\d+)?)\s*(?:Z?R|\-|\s)?\s*(\d{2}(?:\.[0-9])?)\b/i);
  if (mMet) {
    return { w: mMet[1], h: mMet[2], r: mMet[3] };
  }

  // Implement / Agro: 11L-15, 11L 15, 11L 15L, 11L15, 11L-15SL, 12.5L-15
  const mAgro = s.match(/(\d{1,2}(?:\.\d+)?L)\s*(?:[\/\-\sx]*)\s*(\d{1,2})(?:SL|TL|L)?\b/i);
  if (mAgro) {
    return { w: mAgro[1].toUpperCase(), h: "STD", r: mAgro[2] };
  }

  // 2-part measures: 10.5 x 16, 10.5x16, 10.5-16, 10.5 16, 14.9-28, 18.4-34, 12.4-24, 7.50-16
  const m2Part = s.match(/^(\d{1,2}(?:\.\d+)?)\s*(?:[\/\-xX\s]+)\s*(\d{1,2}(?:\.[0-9])?)\b/i);
  if (m2Part) {
    return { w: m2Part[1], h: "STD", r: m2Part[2] };
  }

  return {};
}

function formatMeasureSlug(w?: string, h?: string, r?: string): string {
  if (!w || w === "Todos") return "";
  const cleanW = w.trim();
  const cleanH = h && h !== "Todos" && h !== "STD" ? h.trim() : "";
  const cleanR = r && r !== "Todos" ? r.trim() : "";
  if (cleanW.includes(".") || (cleanH && cleanH.includes("."))) {
    return `${cleanW}x${cleanH || cleanR}${cleanH && cleanR ? `r${cleanR}` : ""}`.toLowerCase();
  }
  return `${cleanW}${cleanH ? `-${cleanH}` : ""}${cleanR ? `r${cleanR}` : ""}`.toLowerCase();
}

function syncUrl(
  category: string | null,
  w?: string,
  h?: string,
  r?: string,
  brand?: string | null,
  q?: string | null
) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  if (category && category !== "todos") {
    params.set("categoria", category);
  }
  if (w && w !== "Todos") {
    const cleanW = w.trim();
    const cleanH = h && h !== "Todos" && h !== "STD" ? h.trim() : "";
    const cleanR = r && r !== "Todos" ? r.trim() : "";
    const measureStr = `${cleanW}${cleanH ? `/${cleanH}` : ""}${cleanR ? `R${cleanR}` : ""}`;
    params.set("medida", measureStr);
  }
  if (brand && brand.trim()) {
    params.set("marca", brand.trim());
  }
  if (q && q.trim()) {
    params.set("q", q.trim());
  }
  const queryStr = params.toString();
  const targetUrl = queryStr ? `/?${queryStr}` : "/";
  const currentUrl = `${window.location.pathname}${window.location.search}`;
  if (currentUrl !== targetUrl) {
    window.history.replaceState({ category, w, h, r, brand, q }, "", targetUrl);
  }
}

function Index() {
  const navigate = useNavigate();
  const searchParams = Route.useSearch();
  const rawCat = searchParams?.categoria || null;
  const rawMed = searchParams?.medida || null;
  const rawBrand = searchParams?.marca || null;
  const rawQ = searchParams?.q || "";
  const initMeasure = rawMed ? parseMeasureDetails(rawMed) : {};

  const [w, setW] = useState(() => initMeasure.w || "Todos");
  const [h, setH] = useState(() => initMeasure.h || "Todos");
  const [r, setR] = useState(() => initMeasure.r || "Todos");
  const [searchActive, setSearchActive] = useState(() => !!initMeasure.w);
  const [authed, setAuthed] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(() => rawCat);
  const [activeBrand, setActiveBrand] = useState<string | null>(() => rawBrand);
  const [activeTextQuery, setActiveTextQuery] = useState<string>(() => rawQ);
  const [viewAllSizes, setViewAllSizes] = useState(false);
  const isCatalogOpen = Boolean(searchActive || activeCategory || activeBrand || activeTextQuery.trim());
  const [isSearchingTires, setIsSearchingTires] = useState(false);
  const triggerDocSearch = (duration = 700) => {
    setIsSearchingTires(true);
    setTimeout(() => setIsSearchingTires(false), duration);
  };
  const cart = useCart();
  const { currency, setCurrency, setRates } = useCurrency();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuthed(!!data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setAuthed(!!s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let targetCat: string | null = searchParams?.categoria || null;
    let targetMed: string | null = searchParams?.medida || null;
    let targetBrand: string | null = searchParams?.marca || null;
    let targetQ: string = searchParams?.q || "";

    if (typeof window !== "undefined") {
      const fromPath = parseCategoryAndMeasureFromPath(window.location.pathname);
      if (fromPath?.category && !targetCat) targetCat = fromPath.category;
      if (fromPath?.medida && !targetMed) targetMed = fromPath.medida;
      const urlParams = new URLSearchParams(window.location.search);
      if (!targetMed) {
        const qMed = urlParams.get("medida") || urlParams.get("size");
        if (qMed) targetMed = qMed;
      }
      if (!targetBrand) {
        const qBrand = urlParams.get("marca") || urlParams.get("brand");
        if (qBrand) targetBrand = qBrand;
      }
      if (!targetQ) {
        const qText = urlParams.get("q") || urlParams.get("buscar");
        if (qText) targetQ = qText;
      }
    }

    if (targetMed) {
      triggerDocSearch(650);
      const m = parseMeasureDetails(targetMed);
      if (m.w) {
        setW(m.w);
        setH(m.h || "Todos");
        setR(m.r || "Todos");
        setSearchActive(true);
        setActiveCategory(targetCat || null);
        setActiveBrand(targetBrand || null);
        setActiveTextQuery(targetQ || "");
        setViewAllSizes(false);
        syncUrl(targetCat, m.w, m.h, m.r, targetBrand, targetQ);
        setTimeout(() => {
          document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
        return;
      }
    }
    if (targetBrand || targetQ) {
      triggerDocSearch(650);
      setSearchActive(false);
      setViewAllSizes(false);
      setActiveCategory(targetCat || null);
      setActiveBrand(targetBrand || null);
      setActiveTextQuery(targetQ || "");
      syncUrl(targetCat, undefined, undefined, undefined, targetBrand, targetQ);
      setTimeout(() => {
        document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
      return;
    }
    if (targetCat) {
      triggerDocSearch(650);
      setSearchActive(false);
      setViewAllSizes(false);
      setActiveBrand(null);
      setActiveTextQuery("");
      setActiveCategory(targetCat);
      syncUrl(targetCat);
      setTimeout(() => {
        document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  }, [searchParams?.categoria, searchParams?.medida, searchParams?.marca, searchParams?.q]);

  useEffect(() => {
    function handlePopState() {
      const url = new URL(window.location.href);
      const cat = url.searchParams.get("categoria");
      const med = url.searchParams.get("medida");
      const brand = url.searchParams.get("marca");
      const q = url.searchParams.get("q") || "";
      const fromPath = parseCategoryAndMeasureFromPath(window.location.pathname);
      const targetCat = cat || fromPath?.category || null;
      const targetMed = med || fromPath?.medida || null;

      setActiveCategory(targetCat);
      setActiveBrand(brand || null);
      setActiveTextQuery(q);
      if (targetMed) {
        const m = parseMeasureDetails(targetMed);
        if (m.w) {
          setW(m.w);
          setH(m.h || "Todos");
          setR(m.r || "Todos");
          setSearchActive(true);
          return;
        }
      }
      setSearchActive(false);
      setW("Todos");
      setH("Todos");
      setR("Todos");
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const initial = Route.useLoaderData();
  const fetchProducts = useServerFn(listPublicProducts);
  const fetchSettings = useServerFn(getSettings);
  const fetchBanners = useServerFn(listPublicBanners);
  const { data: rawProducts = [], isLoading: productsLoading } = useQuery({
    queryKey: ["public-products"],
    queryFn: () => fetchProducts().catch(() => []),
    initialData: (initial?.products && Array.isArray(initial.products) && initial.products.length > 0)
      ? (initial.products as any)
      : undefined,
    staleTime: 60_000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 3000),
  });
  const products = useMemo(() => (Array.isArray(rawProducts) ? rawProducts : []), [rawProducts]);
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: () => fetchSettings().catch(() => null),
    initialData: (initial?.settings as any) ?? null,
    staleTime: 60_000,
  });
  const { data: banners = [] } = useQuery({
    queryKey: ["public-banners"],
    queryFn: () => fetchBanners().catch(() => []),
    initialData: (initial?.banners as any) ?? [],
    staleTime: 60_000,
  });
  const fetchTestimonials = useServerFn(listApprovedTestimonials);
  const { data: testimonials = [] } = useQuery({
    queryKey: ["public-testimonials"],
    queryFn: () => fetchTestimonials().catch(() => []),
    initialData: (initial?.testimonials as any) ?? [],
    staleTime: 60_000,
  });


  // Sync rates from settings so the currency switcher converts using admin-managed values
  useEffect(() => {
    if (!settings) return;
    const s: any = settings;
    setRates({
      rate_usd: Number(s.rate_usd) || 1450,
      rate_brl: Number(s.rate_brl) || 279,
      rate_pyg: Number(s.rate_pyg) || 5.5,
    });
  }, [settings, setRates]);

  const phone = settings?.phone ?? "";
  const phoneHref = phone ? "tel:" + phone.replace(/\s/g, "") : "";
  const whatsappHref = settings?.whatsapp ? `https://wa.me/${settings.whatsapp}` : "https://wa.me/5491123951455";
  const businessHours = settings?.hours || (settings as any)?.business_hours || "Lunes a Viernes de 8:00 a 17:00";

  // Search filter (Soporte integral para medidas métricas e implementos 11L, 12.5L, etc.)
  const searchResults = useMemo(() => {
    if (!searchActive) return [];
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const norm = (s: string) => String(s || "").replace(/\s+/g, " ").trim();
    const widthRe = w === "Todos" ? null : new RegExp(`(^|[\\s/\\-x]|LT)${esc(w)}(?=[\\s/\\-x]|$)`, "i");
    const heightRe = (h === "Todos" || h === "STD" || !h) ? null : new RegExp(`(?:/|x)\\s*${esc(h)}(?=\\s*[R\\-\\s])`, "i");
    const rimStripped = r.replace(/^0+(?=\d)/, "");
    const rimRe = r === "Todos" ? null : new RegExp(`(R|-|\\s)${esc(rimStripped)}(?![0-9.])`, "i");
    return products.filter((p) => {
      const size = norm(p.size);
      if (widthRe && !widthRe.test(size)) return false;
      if (heightRe && !heightRe.test(size)) return false;
      if (rimRe && !rimRe.test(size)) return false;
      return true;
    });
  }, [products, w, h, r, searchActive]);

  // Solo productos destacados en la portada
  const featured = useMemo(
    () => products.filter((p) => p.is_featured),
    [products]
  );
  // Productos de Oferta y Envío Gratis para el carrusel en movimiento
  const ofertasYEnvio = useMemo(
    () => products.filter((p) => p.is_featured || p.free_shipping),
    [products]
  );
  // Carruseles auto-scroll por categoría
  const autos = useMemo(() => products.filter((p) => inCategory(p, "autos")), [products]);
  const camionetas = useMemo(() => products.filter((p) => inCategory(p, "camionetas")), [products]);
  const suv = useMemo(() => products.filter((p) => inCategory(p, "suv")), [products]);
  const camiones = useMemo(() => products.filter((p) => inCategory(p, "camiones")), [products]);
  const agricolas = useMemo(() => products.filter((p) => inCategory(p, "agricolas")), [products]);
  const motos = useMemo(() => products.filter((p) => inCategory(p, "motos")), [products]);

  // Handle nav category click
  function handleCategoryNav(slug: string) {
    triggerDocSearch(650);
    setSearchActive(false);
    setViewAllSizes(false);
    setActiveBrand(null);
    setActiveTextQuery("");
    setActiveCategory(slug);
    syncUrl(slug);
    setTimeout(() => {
      document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top bar */}
      <div className="bg-secondary text-secondary-foreground text-xs">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <div className="flex flex-wrap items-center gap-4">
            {settings?.address && (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{settings.address}</span>
              </div>
            )}
            {phone && (
              <a href={phoneHref} className="flex items-center gap-1.5 hover:text-primary transition-colors">
                <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{phone}</span>
              </a>
            )}
          </div>
          <div className="hidden gap-4 md:flex items-center">
            <span>{businessHours}</span>
          </div>
        </div>
      </div>

      {/* Barra informativa Le Radial */}
      <div className="bg-slate-900 text-slate-100 text-xs py-2 px-4 border-b border-slate-800">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <span className="font-bold bg-[#E3151A] text-white px-2 py-0.5 rounded text-[10px] tracking-wider uppercase">Le Radial</span>
            <span><strong>15% OFF</strong> por transferencia bancaria · <strong>Envíos a toda la Argentina</strong> · Primeras marcas con garantía.</span>
          </div>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 bg-white text-slate-900 hover:bg-slate-100 font-bold px-3 py-1 rounded-full text-xs shadow transition"
          >
            Consultar por WhatsApp →
          </a>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto flex items-center justify-between gap-4 px-4 py-4">
          <a href="/" className="flex items-center gap-2">
            <img
              src={optimizeImg(settings?.logo_url, 200, 75) || settings?.logo_url || HEADER_LOGO_URL}
              alt={settings?.business_name || "Le Radial"}
              width={140}
              height={56}
              loading="eager"
              decoding="async"
              className="h-14 w-auto max-w-[240px] object-contain"
            />
          </a>
          <div className="hidden items-center gap-6 lg:flex">
            {phone && (
              <a href={phoneHref} className="flex items-center gap-2 text-sm font-semibold">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground">
                  <Phone className="h-4 w-4" />
                </span>
                {phone}
              </a>
            )}
            <CurrencySelect value={currency} onChange={setCurrency} />
            <button onClick={cart.open} aria-label="Carrito" className="relative grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground hover:scale-105 transition">
              <ShoppingCart className="h-5 w-5" />
              {cart.count > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-secondary px-1 text-[10px] font-bold text-secondary-foreground">{cart.count}</span>}
            </button>
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <CurrencySelect value={currency} onChange={setCurrency} compact />
            <button onClick={cart.open} aria-label="Carrito" className="relative grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground">
              <ShoppingCart className="h-5 w-5" />
              {cart.count > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-secondary px-1 text-[10px] font-bold text-secondary-foreground">{cart.count}</span>}
            </button>
            {phone && (
              <a href={phoneHref} aria-label="Llamar" className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-secondary-foreground">
                <Phone className="h-5 w-5" />
              </a>
            )}
          </div>
        </div>
        {/* Nav — Inicio + categorías clickeables + Todas las medidas */}
        <nav className="border-t bg-muted">
          <div className="container mx-auto flex items-center overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              onClick={() => {
                setActiveCategory(null);
                setActiveBrand(null);
                setActiveTextQuery("");
                setSearchActive(false);
                setViewAllSizes(false);
                syncUrl(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`whitespace-nowrap px-4 py-3 text-sm font-semibold uppercase tracking-wide transition ${
                !isCatalogOpen && !viewAllSizes
                  ? "border-b-2 border-primary text-primary"
                  : "text-secondary hover:text-primary"
              }`}
            >
              Inicio
            </button>
            <button
              onClick={() => {
                triggerDocSearch(600);
                setActiveCategory("ofertas");
                setActiveBrand(null);
                setActiveTextQuery("");
                setSearchActive(false);
                setViewAllSizes(false);
                syncUrl("ofertas");
                setTimeout(() => {
                  document.getElementById("auto-ofertas")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 50);
              }}
              className="whitespace-nowrap px-4 py-3 text-sm font-bold uppercase tracking-wide text-emerald-600 hover:text-emerald-700 transition flex items-center gap-1.5"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Ofertas
            </button>
            {CATEGORY_CONFIG.map((c) => (
              <button
                key={c.slug}
                onClick={() => handleCategoryNav(c.slug)}
                className={`whitespace-nowrap px-4 py-3 text-sm font-semibold uppercase tracking-wide transition ${
                  activeCategory === c.slug && !viewAllSizes
                    ? "border-b-2 border-primary text-primary"
                    : "text-secondary hover:text-primary"
                }`}
              >
                {c.label}
              </button>
            ))}
            <button
              onClick={() => {
                setViewAllSizes(true);
                setActiveCategory(null);
                setActiveBrand(null);
                setActiveTextQuery("");
                setSearchActive(false);
                setTimeout(() => {
                  document.getElementById("todas-las-medidas")?.scrollIntoView({ behavior: "smooth" });
                }, 50);
              }}
              className={`whitespace-nowrap px-4 py-3 text-sm font-semibold uppercase tracking-wide transition ${
                viewAllSizes
                  ? "border-b-2 border-primary text-primary"
                  : "text-secondary hover:text-primary"
              }`}
            >
              Todas las medidas
            </button>
            <Link
              to="/politica-devoluciones"
              className="whitespace-nowrap px-4 py-3 text-sm font-semibold uppercase tracking-wide text-secondary transition hover:text-primary"
            >
              Envíos y Devoluciones
            </Link>
          </div>
        </nav>
      </header>

      <main id="main-content">
        {/* Hero propio de Le Radial con video de fondo y buscador traslúcido */}
        <section id="buscador" className="relative overflow-visible min-h-[560px] md:min-h-[640px] flex items-center justify-center bg-slate-950 py-12 md:py-16 z-20 border-b border-slate-800">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <video
              autoPlay
              loop
              muted
              playsInline
              poster="/videos/leradial-hero-poster.jpg"
              className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
            >
              <source src="/videos/leradial-hero.mp4" type="video/mp4" />
            </video>
            <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/45 to-slate-950/80" />
          </div>

          <div className="relative container mx-auto px-4 z-10 flex flex-col items-center">
            <div className="mb-8 text-center max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-slate-200">
                Catálogo Multimarca · Le Radial SRL
              </span>
              <h1 className="mt-4 text-3xl font-black tracking-tight text-white md:text-5xl">
                Encontrá el neumático exacto para tu vehículo
              </h1>
              <p className="mt-3 text-sm md:text-base text-slate-300">
                Michelin, Continental, Pirelli, Bridgestone, Goodyear, Firestone, Fate y más · Stock real con envíos a todo el país.
              </p>
            </div>

            <InteractiveTireSearch
              products={products as any[]}
              onSearch={({ width, aspect, rim }) => {
                triggerDocSearch(650);
                const newW = width || "Todos";
                const newH = aspect || "Todos";
                const newR = rim || "Todos";
                setW(newW);
                setH(newH);
                setR(newR);
                setActiveBrand(null);
                setActiveTextQuery("");
                setSearchActive(true);
                setViewAllSizes(false);
                syncUrl(activeCategory, newW, newH, newR, null, null);
                setTimeout(() => {
                  document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth" });
                }, 50);
              }}
              onSelectBrand={(brand) => {
                triggerDocSearch(550);
                setW("Todos");
                setH("Todos");
                setR("Todos");
                setSearchActive(false);
                setActiveCategory(null);
                setActiveTextQuery("");
                setActiveBrand(brand);
                setViewAllSizes(false);
                syncUrl(null, undefined, undefined, undefined, brand, null);
                setTimeout(() => {
                  document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 50);
              }}
              onBrandAndRimSearch={(brand, rim) => {
                triggerDocSearch(600);
                const newR = rim || "Todos";
                setW("Todos");
                setH("Todos");
                setR(newR);
                setSearchActive(Boolean(rim));
                setActiveCategory(null);
                setActiveTextQuery("");
                setActiveBrand(brand);
                setViewAllSizes(false);
                syncUrl(null, undefined, undefined, rim || undefined, brand, null);
                setTimeout(() => {
                  document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 50);
              }}
              onSelectProduct={(product) => {
                if (product?.slug) {
                  navigate({ to: "/producto/$slug", params: { slug: product.slug } });
                }
              }}
              onTextSearch={(query) => {
                triggerDocSearch(550);
                setW("Todos");
                setH("Todos");
                setR("Todos");
                setSearchActive(false);
                setActiveCategory(null);
                setActiveBrand(null);
                setActiveTextQuery(query);
                setViewAllSizes(false);
                syncUrl(null, undefined, undefined, undefined, null, query);
                setTimeout(() => {
                  document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 50);
              }}
            />
          </div>
        </section>

      {/* Vista de tienda y catálogo (Sólo visible cuando el usuario busca o filtra) */}
      {isCatalogOpen && (
        <SunsetStoreView
          products={products as any[]}
          selectedCategory={activeCategory}
          onSelectCategory={(cat) => {
            setActiveCategory(cat);
            syncUrl(cat, w, h, r, activeBrand, activeTextQuery);
            if (!cat && !searchActive && !activeBrand && !activeTextQuery.trim()) {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
          selectedMeasure={
            searchActive
              ? {
                  width: w !== "Todos" ? w : undefined,
                  aspect: h !== "Todos" ? h : undefined,
                  rim: r !== "Todos" ? r : undefined,
                }
              : null
          }
          onClearMeasure={() => {
            setSearchActive(false);
            setW("Todos");
            setH("Todos");
            setR("Todos");
            syncUrl(activeCategory, undefined, undefined, undefined, activeBrand, activeTextQuery);
          }}
          selectedBrand={activeBrand}
          onSelectBrand={(brand) => {
            setActiveBrand(brand);
            syncUrl(activeCategory, searchActive ? w : undefined, searchActive ? h : undefined, searchActive ? r : undefined, brand, activeTextQuery);
          }}
          searchQuery={activeTextQuery}
          onSearchQueryChange={(q) => {
            setActiveTextQuery(q);
            syncUrl(activeCategory, searchActive ? w : undefined, searchActive ? h : undefined, searchActive ? r : undefined, activeBrand, q);
          }}
          onBackToHome={() => {
            setActiveCategory(null);
            setActiveBrand(null);
            setActiveTextQuery("");
            setSearchActive(false);
            setViewAllSizes(false);
            setW("Todos");
            setH("Todos");
            setR("Todos");
            syncUrl(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}

      {/* Vista 'Todas las medidas' */}
      {viewAllSizes && (
        <AllSizesBrowser
          products={products as any[]}
          onSelectSize={(size) => {
            const m = parseMeasureDetails(size);
            if (m.w) {
              setW(m.w);
              setH(m.h || "Todos");
              setR(m.r || "Todos");
              syncUrl(null, m.w, m.h, m.r);
            }
            setViewAllSizes(false);
            setSearchActive(true);
            setActiveCategory(null);
            setActiveBrand(null);
            setActiveTextQuery("");
            setTimeout(() => {
              document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth" });
            }, 50);
          }}
        />
      )}

      {/* Banner */}
      <section className="bg-primary py-4 text-primary-foreground">
        <div className="container mx-auto grid gap-3 px-4 text-center text-sm md:grid-cols-3 md:text-left">
          <div className="flex items-center justify-center gap-2 md:justify-start">
            <span className="rounded-full bg-[#009EE3] px-2 py-0.5 text-xs font-black uppercase text-white">6 CUOTAS</span>
            <span><strong>6 cuotas fijas sin interés</strong> con todas las tarjetas.</span>
          </div>
          <div className="flex items-center justify-center gap-2 md:justify-start">
            <CreditCard className="h-4 w-4 shrink-0" />
            <span>Mercado Pago · Tarjetas de crédito, débito y transferencias.</span>
          </div>
          <div className="flex items-center justify-center gap-2 md:justify-start">
            <Truck className="h-4 w-4 shrink-0" />
            <span>Envíos a todo el país · <strong>Venta directa online</strong>.</span>
          </div>
        </div>
      </section>

      {/* Guía práctica de lectura de medidas */}
      {!isCatalogOpen && !viewAllSizes && (
        <TireSizeGuide />
      )}

      {/* Productos Destacados */}
      {!isCatalogOpen && !viewAllSizes && (
        <FeaturedWhiteSection products={products as any[]} />
      )}

      {/* Showcase audiovisual 4x4 propio Le Radial (fondo blanco, letra negra y botones verdes) */}
      {!isCatalogOpen && !viewAllSizes && (
        <section id="banners" className="w-full bg-white py-14 md:py-20 text-neutral-900 border-y border-neutral-200">
          <div className="container mx-auto px-4 max-w-6xl">
            <div className="grid items-center gap-10 md:grid-cols-12">
              <div className="md:col-span-7 space-y-5 text-center md:text-left">
                <span className="inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-neutral-100 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-neutral-800">
                  Línea 4x4 · SUV · All-Terrain
                </span>
                <h2 className="text-3xl font-black tracking-tight text-neutral-950 md:text-5xl leading-tight">
                  Rendimiento real en asfalto y todo terreno
                </h2>
                <p className="text-sm md:text-base text-neutral-700 max-w-xl mx-auto md:mx-0">
                  Equipá tu camioneta o SUV con cubiertas de primeras marcas: Yokohama Geolandar, Continental, Michelin, Bridgestone, Firestone, Pirelli y Goodyear con entrega a todo el país.
                </p>
                <div className="grid gap-3 sm:grid-cols-2 pt-2 text-left max-w-xl mx-auto md:mx-0">
                  <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-neutral-950">15% OFF Transferencia</div>
                    <p className="mt-1 text-xs text-neutral-700">O pagá en 6 cuotas fijas con todas las tarjetas a través de Mercado Pago.</p>
                  </div>
                  <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-neutral-950">Envíos a toda Argentina</div>
                    <p className="mt-1 text-xs text-neutral-700">Despacho rápido a domicilio o sucursal y envío gratis llevando el juego de 4.</p>
                  </div>
                </div>
                <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleCategoryNav("camionetas")}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-md transition cursor-pointer"
                  >
                    Ver cubiertas para Camionetas →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setW("Todos");
                      setH("Todos");
                      setR("Todos");
                      setSearchActive(false);
                      setActiveCategory(null);
                      setActiveTextQuery("");
                      setActiveBrand("YOKOHAMA");
                      setViewAllSizes(false);
                      syncUrl(null, undefined, undefined, undefined, "YOKOHAMA", null);
                      setTimeout(() => {
                        document.getElementById("tienda-catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }, 50);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-md transition cursor-pointer"
                  >
                    Ver catálogo Yokohama
                  </button>
                </div>
              </div>

              <div className="md:col-span-5 flex justify-center">
                <div className="relative w-full max-w-[320px] sm:max-w-[340px] aspect-[9/16] overflow-hidden rounded-[28px] border border-neutral-200 bg-black shadow-xl">
                  <video
                    src="/videos/leradial-showcase.mp4"
                    poster="/videos/leradial-showcase-poster.jpg"
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                    aria-label="Video destacado neumáticos 4x4 Le Radial"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Carruseles auto-scroll por categoría */}
      {!isCatalogOpen && !viewAllSizes && (
        <>
          {ofertasYEnvio.length > 0 && (
            <AutoCarousel
              id="auto-ofertas"
              eyebrow="Oportunidades Destacadas"
              title="Ofertas y Envío Gratis"
              items={ofertasYEnvio}
              bg="bg-background border-y border-neutral-200/80"
              direction="left"
            />
          )}
          {autos.length > 0 && (
            <AutoCarousel id="auto-autos" eyebrow="Autos" title="Cubiertas para autos" items={autos} bg="bg-muted" direction="left" onSeeAll={() => handleCategoryNav("autos")} />
          )}
          {camionetas.length > 0 && (
            <AutoCarousel id="auto-camionetas" eyebrow="Camionetas" title="Cubiertas para camionetas" items={camionetas} bg="bg-background" direction="right" onSeeAll={() => handleCategoryNav("camionetas")} />
          )}
          {suv.length > 0 && (
            <AutoCarousel id="auto-suv" eyebrow="SUV" title="Cubiertas para SUV" items={suv} bg="bg-muted" direction="left" onSeeAll={() => handleCategoryNav("suv")} />
          )}
          {camiones.length > 0 && (
            <AutoCarousel id="auto-camiones" eyebrow="Camiones" title="Cubiertas para camiones" items={camiones} bg="bg-muted" direction="left" onSeeAll={() => handleCategoryNav("camiones")} />
          )}
        </>
      )}

      {/* Sección Redes Sociales */}
      {!isCatalogOpen && !viewAllSizes && (
        <SocialCollageSection
          instagramUrl={(settings as any)?.instagram || "https://www.instagram.com/leradialneumaticos"}
          facebookUrl={(settings as any)?.facebook || "https://www.facebook.com/profile.php?id=61592486653896"}
        />
      )}

      {/* Sucursales */}
      {!isCatalogOpen && !viewAllSizes && (
        <BranchLocationSection
          branches={parseBranches(settings?.category_images)}
          address={settings?.address || "Bartolomé Mitre 480, C1036AAH, Ciudad Autónoma de Buenos Aires, Argentina"}
          hours={businessHours}
          phone={phone}
          image={settings?.category_images?.sucursal || (settings as any)?.branch_image_url || "/images/sucursal-mitre.jpg"}
        />
      )}

      {/* Estado vacío */}
      {!isCatalogOpen && !viewAllSizes && productsLoading && (
        <section className="py-12 text-center text-muted-foreground">
          <p>Cargando productos...</p>
        </section>
      )}
      {!isCatalogOpen && !viewAllSizes && !productsLoading && featured.length === 0 && autos.length === 0 && camionetas.length === 0 && camiones.length === 0 && (
        <section className="py-12 text-center text-muted-foreground">
          <p>Todavía no hay productos cargados. Agregalos desde el panel admin.</p>
        </section>
      )}

      {/* Testimonios */}
      {!isCatalogOpen && (
        <TestimonialsSection testimonials={testimonials as any[]} />
      )}

      {/* Preguntas frecuentes */}
      {!isCatalogOpen && <FaqSection whatsappHref={whatsappHref} />}

      {/* Beneficios */}
      <section className="container mx-auto grid gap-6 px-4 py-16 md:grid-cols-3">
        {[
          { icon: Truck, title: "Envíos a toda la Argentina", desc: "Coordinamos con transportadoras de confianza a cualquier provincia." },
          { icon: ShoppingCart, title: "Compra 100% online", desc: "Reservá tu cubierta en minutos y retirá en local o recibí en tu domicilio." },
          { icon: Users, title: "Plan revendedores", desc: "Precios mayoristas y soporte dedicado para gomerías y talleres." },
        ].map((b) => (
          <div key={b.title} className="rounded-2xl border bg-card p-6">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary text-primary-foreground">
              <b.icon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-secondary">{b.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{b.desc}</p>
          </div>
        ))}
      </section>
      </main>

      {/* Footer */}
      <footer className="bg-secondary text-secondary-foreground">
        <div className="container mx-auto grid gap-8 px-4 py-12 md:grid-cols-4">
          <div>
            <img
              src={optimizeImg(settings?.logo_url, 200, 80) || settings?.logo_url || CIRCLE_LOGO_URL}
              alt={settings?.business_name || "Le Radial"}
              width={140}
              height={80}
              loading="lazy"
              decoding="async"
              className="h-20 w-auto object-contain"
            />
            <p className="mt-3 text-sm opacity-70">Cubiertas y neumáticos para autos, camionetas, camiones y agro.</p>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-primary">Categorías</h4>
            <ul className="space-y-2 text-sm opacity-80">
              {CATEGORY_CONFIG.map((c) => (
                <li key={c.slug}>
                  <button onClick={() => handleCategoryNav(c.slug)} className="hover:text-primary hover:opacity-100">
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-primary">Empresa</h4>
          <ul className="space-y-2 text-sm opacity-80">
  <li>Revendedores</li>
  <li>Contacto</li>
  <li>
    <a href="/politica-devoluciones" className="hover:text-primary hover:opacity-100">
      Política de Envíos y Devoluciones
    </a>
  </li>
</ul>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-primary">Atención</h4>
            <p className="text-sm opacity-80">{phone}</p>
            {settings?.email && <p className="text-sm opacity-80">{settings.email}</p>}
            {settings?.address && <p className="mt-2 text-sm opacity-80">{settings.address}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
              >
                WhatsApp
              </a>
              {(settings as any)?.instagram && (
                <a
                  href={(settings as any).instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] text-white hover:opacity-90"
                >
                  <Instagram className="h-4 w-4" />
                </a>
              )}
              {(settings as any)?.facebook && (
                <a
                  href={(settings as any).facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="grid h-9 w-9 place-items-center rounded-full bg-[#1877F2] text-white hover:opacity-90"
                >
                  <Facebook className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs opacity-60">
          © {new Date().getFullYear()} Le Radial · Todos los derechos reservados
        </div>
      </footer>
      <FloatingSearchButton />
      <DocLeRadialSearchLoader active={isSearchingTires} />
    </div>
  );
}

function ProductCard({ p, eager = false }: { p: any; eager?: boolean }) {
  const cart = useCart();
  const { format } = useCurrency();
  const priceArs = Number(p.price_ars) || 0;
  const promoDiscount = priceArs > 0 ? getBrandPromoDiscount(p.brand) : null;
  const promoRefPrice = promoDiscount ? getBrandReferencePrice(priceArs, promoDiscount) : null;
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-product)] transition hover:-translate-y-1">
      <Link to="/producto/$slug" params={{ slug: p.slug }} aria-label={`Ver ${p.brand} ${p.model}${p.size ? ` ${p.size}` : ""}`} className="relative block aspect-square overflow-hidden bg-muted">
        {p.is_featured && (
          <span className="absolute left-3 top-3 z-10 rounded-full bg-emerald-600 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-md">
            Oferta
          </span>
        )}
        {(promoDiscount || p.free_shipping) && (
          <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1">
            {promoDiscount && (
              <span className="rounded-lg bg-[#E3151A] px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-md border border-white/25">
                {promoDiscount}% OFF
              </span>
            )}
            {p.free_shipping && (
              <span className="flex items-center gap-1 rounded-full bg-green-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md">
                <Truck className="h-3 w-3" /> Envío gratis
              </span>
            )}
          </div>
        )}
        {Number(p.price_ars) > 0 && (
          <div className="absolute bottom-2.5 left-2.5 z-10 rounded-lg bg-[#009EE3] backdrop-blur-md px-2 py-1 text-white shadow-md border border-white/20">
            <span className="text-[9px] font-black uppercase tracking-wider text-white block leading-tight">
              6 Cuotas Sin Interés
            </span>
            <span className="text-xs font-black tracking-tight text-white block">
              6x {format(Math.round(Number(p.price_ars) / 6))}
            </span>
          </div>
        )}
        <img
          src={optimizeImg(p.image_url, 400, 70) || categoryImg[primaryCategory(p)] || tireCar}
          alt={`${p.brand} ${p.model}`}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          width={400}
          height={400}
          onError={(e) => {
            const el = e.currentTarget;
            const original = p.image_url || "";
            const placeholder = categoryImg[primaryCategory(p)] || tireCar;
            if (original && el.src !== original && !el.dataset.triedOriginal) {
              el.dataset.triedOriginal = "1";
              el.src = original;
            } else if (el.src !== placeholder) {
              el.src = placeholder;
            }
          }}
          className="h-full w-full object-cover transition group-hover:scale-105"
        />
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <Link to="/producto/$slug" params={{ slug: p.slug }} className="block">
          <div className="mb-1 flex items-center">
            <BrandLogo brand={p.brand} className="h-6 w-auto max-w-[125px]" />
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm font-bold text-secondary hover:text-primary">{p.model}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{cleanTireSize(p.size)}</p>
        </Link>
        <div className="mt-auto pt-4">
          {promoDiscount && promoRefPrice && (
            <div className="flex items-center justify-between text-[11px] text-neutral-400 mb-0.5">
              <span className="rounded bg-[#E3151A] px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                {promoDiscount}% OFF
              </span>
              <span className="line-through font-semibold">{format(promoRefPrice)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between text-xs text-muted-foreground">
            <span>Lista / Tarjetas</span>
            <span className="line-through">{format(Number(p.price_ars))}</span>
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-lg font-black text-emerald-600">{format(Math.round(Number(p.price_ars) * 0.85))}</span>
            <span className="text-[9px] font-black uppercase text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">15% OFF Transf.</span>
          </div>
          <p className="mt-1 text-[11px] font-bold text-[#0081b8]">
            o 6 cuotas fijas de {format(Math.round(Number(p.price_ars) / 6))}
          </p>
          <div className="mt-3 flex gap-2">
            <Link
              to="/producto/$slug"
              params={{ slug: p.slug }}
              aria-label={`Ver ${p.brand} ${p.model}${p.size ? ` ${cleanTireSize(p.size)}` : ""}`}
              className="flex-1 rounded-full border border-secondary/20 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-secondary hover:bg-secondary hover:text-secondary-foreground transition"
            >
              Ver
            </Link>
            <button
              onClick={() => {
                cart.add({ id: p.id, brand: p.brand, model: p.model, size: p.size, price_ars: Number(p.price_ars), image_url: p.image_url });
                cart.open();
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[#00A859] py-2 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm hover:bg-[#008f4c] hover:scale-[1.02] transition"
            >
              <ShoppingCart className="h-3.5 w-3.5" /> Comprar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-secondary">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-full border border-input bg-background px-5 text-sm font-semibold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
      >
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

function PromoCarousel({ id, eyebrow, title, items, bg }: { id: string; eyebrow: string; title: string; items: any[]; bg: string }) {
  const displayItems = useMemo(() => items.slice(0, 12), [items]);
  function scroll(dir: -1 | 1) {
    const el = document.getElementById(`${id}-scroller`);
    if (!el) return;
    el.scrollBy({ left: dir * (el.clientWidth * 0.85), behavior: "smooth" });
  }
  return (
    <section id={id} className={`py-12 ${bg}`}>
      <div className="container mx-auto px-4">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">{eyebrow}</p>
            <h2 className="mt-1 text-2xl font-black text-secondary md:text-3xl">{title}</h2>
          </div>
          <div className="hidden gap-2 md:flex">
            <button onClick={() => scroll(-1)} aria-label="Anterior" className="grid h-10 w-10 place-items-center rounded-full border bg-card hover:bg-primary hover:text-primary-foreground transition">‹</button>
            <button onClick={() => scroll(1)} aria-label="Siguiente" className="grid h-10 w-10 place-items-center rounded-full border bg-card hover:bg-primary hover:text-primary-foreground transition">›</button>
          </div>
        </div>
        <div
          id={`${id}-scroller`}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:thin]"
        >
          {displayItems.map((p) => (
            <div key={p.id} className="w-[70%] shrink-0 snap-start sm:w-[45%] md:w-[32%] lg:w-[24%]">
              <ProductCard p={p} eager={false} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CategorySection({ slug, label, items, onBack }: { slug: string; label: string; items: any[]; onBack: () => void }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;
    const tokens = term.split(/\s+/).filter(Boolean);
    return items.filter((p) => {
      const hay = `${p.brand ?? ""} ${p.model ?? ""} ${p.size ?? ""}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [items, q]);
  return (
    <section id={`cat-${slug}`} className="bg-muted py-12">
      <div className="container mx-auto px-4">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Categoría</p>
            <h2 className="mt-1 text-2xl font-black text-secondary md:text-3xl">{label}</h2>
            <p className="text-sm text-muted-foreground">{filtered.length} producto{filtered.length !== 1 ? "s" : ""}{q ? ` de ${items.length}` : ""}</p>
          </div>
          <button onClick={onBack} className="rounded-full border px-4 py-2 text-xs font-bold uppercase text-secondary hover:bg-background">
            ← Volver al inicio
          </button>
        </div>
        <div className="mb-6">
          <div className="relative max-w-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por marca o medida (ej: Michelin, 285/45R22, 285)"
              className="w-full rounded-full border bg-background py-3 pl-10 pr-10 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {q && (
              <button
                onClick={() => setQ("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
              >
                ✕
              </button>
            )}
          </div>
        </div>
        {items.length === 0 ? (
          <p className="rounded-2xl bg-background p-8 text-center text-sm text-muted-foreground">
            Todavía no hay productos en esta categoría.
          </p>
        ) : filtered.length === 0 ? (
          <p className="rounded-2xl bg-background p-8 text-center text-sm text-muted-foreground">
            No se encontraron productos con esa búsqueda.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        )}
      </div>
    </section>
  );
}

function AutoCarousel({
  id,
  eyebrow,
  title,
  items,
  bg,
  direction = "left",
  onSeeAll,
}: {
  id: string;
  eyebrow: string;
  title: string;
  items: any[];
  bg: string;
  direction?: "left" | "right";
  onSeeAll?: () => void;
}) {
  const displayItems = useMemo(() => items.slice(0, 18), [items]);
  // Duplicamos solo 10 items para conseguir el efecto de scroll infinito fluido y súper liviano
  const loop = [...displayItems, ...displayItems];
  const animClass = direction === "left" ? "animate-marquee-left" : "animate-marquee-right";
  const durationSec = Math.max(20, displayItems.length * 3.5);
  return (
    <section id={id} className={`overflow-hidden py-12 ${bg}`}>
      <div className="container mx-auto px-4">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">{eyebrow}</p>
            <h2 className="mt-1 text-2xl font-black text-secondary md:text-3xl">{title}</h2>
          </div>
          {onSeeAll && items.length > 10 && (
            <button
              onClick={onSeeAll}
              className="rounded-full border border-secondary/20 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-secondary hover:bg-secondary hover:text-secondary-foreground transition"
            >
              Ver todos ({items.length}) →
            </button>
          )}
        </div>
      </div>
      <div className="group relative">
        <div
          className={`flex w-max gap-4 px-4 ${animClass} group-hover:[animation-play-state:paused]`}
          style={{ animationDuration: `${durationSec}s` }}
        >
          {loop.map((p, idx) => (
            <div key={`${p.id}-${idx}`} className="w-[260px] shrink-0 sm:w-[280px] md:w-[300px]">
              <ProductCard p={p} eager={false} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

type BannerRow = { id: string; title: string; subtitle: string; image_url: string; link_url: string };

const DEFAULT_BANNERS: BannerRow[] = [];

function BannerCarousel({ banners, circleLogoUrl }: { banners: BannerRow[]; circleLogoUrl: string }) {
  const autoplay = useMemo(
    () => Autoplay({ delay: 5000, stopOnInteraction: false, stopOnMouseEnter: true }),
    []
  );
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" }, [autoplay]);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (!emblaApi) return;
    const onSel = () => setSelected(emblaApi.selectedScrollSnap());
    onSel();
    emblaApi.on("select", onSel);
    return () => { emblaApi.off("select", onSel); };
  }, [emblaApi]);

  const snaps = emblaApi?.scrollSnapList() ?? banners.map((_, i) => i);

  return (
    <div className="relative">
      <div className="overflow-hidden rounded-3xl" ref={emblaRef}>
        <div className="flex">
          {banners.map((b, idx) => {
            const inner = (
              <div className="relative h-[220px] w-full overflow-hidden bg-secondary md:h-[360px] lg:h-[440px]">
                <img
                  src={optimizeImg(b.image_url, 1200, 75) || b.image_url || circleLogoUrl}
                  alt={b.title || "Banner"}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    const el = e.currentTarget;
                    const fallback = b.image_url || circleLogoUrl;
                    if (el.src !== fallback) el.src = fallback;
                  }}
                />

                {(b.title || b.subtitle) && (
                  <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/70 via-black/20 to-transparent p-6 md:p-10">
                    {b.title && (
                      <h3 className="max-w-xl text-2xl font-black uppercase tracking-tight text-white md:text-4xl">
                        {b.title}
                      </h3>
                    )}
                    {b.subtitle && (
                      <p className="mt-2 max-w-xl text-sm text-white/90 md:text-base">{b.subtitle}</p>
                    )}
                  </div>
                )}
              </div>
            );
            return (
              <div key={b.id} className="min-w-0 shrink-0 grow-0 basis-full">
                {b.link_url ? (
                  <a href={b.link_url} target={b.link_url.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="block">
                    {inner}
                  </a>
                ) : (
                  inner
                )}
              </div>
            );
          })}
        </div>
      </div>
      {banners.length > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {snaps.map((_, i) => (
            <button
              key={i}
              aria-label={`Ir al banner ${i + 1}`}
              onClick={() => emblaApi?.scrollTo(i)}
              className={`h-2 rounded-full transition-colors ${
                selected === i ? "w-8 bg-primary" : "w-2 bg-muted-foreground/40 hover:bg-muted-foreground/70"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}


/* ─────────── CURRENCY SELECT ─────────── */
function CurrencySelect({ value, onChange, compact = false }: { value: Currency; onChange: (c: Currency) => void; compact?: boolean }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Moneda</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Currency)}
        aria-label="Elegir moneda"
        className={`appearance-none rounded-full border border-input bg-background pr-7 text-xs font-bold uppercase tracking-wider text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 ${
          compact ? "h-10 pl-2.5" : "h-10 pl-3"
        }`}
      >
        {CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>{c.flag} {c.code}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-muted-foreground" />
    </label>
  );
}

/* ─────────── TESTIMONIOS ─────────── */
type Testi = { id: string; name: string; message: string; image_url: string | null; rating: number; created_at: string };

function TestimonialsSection({ testimonials }: { testimonials: Testi[] }) {
  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: testimonials.length > 1, align: "start" },
    testimonials.length > 1 ? [Autoplay({ delay: 6000, stopOnInteraction: false, stopOnMouseEnter: true })] : []
  );
  const [showForm, setShowForm] = useState(false);

  function scroll(dir: -1 | 1) {
    if (!emblaApi) return;
    dir === -1 ? emblaApi.scrollPrev() : emblaApi.scrollNext();
  }

  return (
    <section id="testimonios" className="bg-muted py-16">
      <div className="container mx-auto px-4">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Opiniones</p>
            <h2 className="mt-1 text-2xl font-black text-secondary md:text-3xl">Lo que dicen nuestros clientes</h2>
          </div>
          <div className="flex items-center gap-2">
            {testimonials.length > 1 && (
              <>
                <button onClick={() => scroll(-1)} aria-label="Anterior" className="grid h-10 w-10 place-items-center rounded-full border bg-card hover:bg-primary hover:text-primary-foreground transition">‹</button>
                <button onClick={() => scroll(1)} aria-label="Siguiente" className="grid h-10 w-10 place-items-center rounded-full border bg-card hover:bg-primary hover:text-primary-foreground transition">›</button>
              </>
            )}
            <button
              onClick={() => setShowForm(true)}
              className="rounded-full bg-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-[var(--shadow-primary)] hover:scale-[1.02] transition"
            >
              <Plus className="mr-1 inline h-3 w-3" /> Dejar mi opinión
            </button>
          </div>
        </div>

        {testimonials.length === 0 ? (
          <div className="rounded-2xl bg-card p-10 text-center text-sm text-muted-foreground shadow-[var(--shadow-product)]">
            Todavía no hay opiniones publicadas. ¡Sé el primero en dejar tu experiencia!
          </div>
        ) : (
          <div className="overflow-hidden" ref={emblaRef}>
            <div className="flex gap-4">
              {testimonials.map((t) => (
                <div key={t.id} className="min-w-0 shrink-0 grow-0 basis-full sm:basis-1/2 lg:basis-1/3">
                  <TestimonialCard t={t} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showForm && <TestimonialForm onClose={() => setShowForm(false)} />}
    </section>
  );
}

function TestimonialCard({ t }: { t: Testi }) {
  const initial = (t.name || "C").trim().charAt(0).toUpperCase();
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-border/60 bg-card p-6 shadow-[var(--shadow-product)] transition hover:shadow-md">
      <div>
        <div className="flex items-center gap-3">
          {t.image_url ? (
            <img
              src={t.image_url}
              alt={t.name}
              width={56}
              height={56}
              className="h-14 w-14 rounded-full object-cover border-2 border-primary/30"
              loading="lazy"
            />
          ) : (
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary/15 font-black text-primary text-lg">
              {initial}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-bold text-secondary truncate">{t.name}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="flex text-primary" role="img" aria-label={`${t.rating} de 5 estrellas`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`h-3.5 w-3.5 ${i < t.rating ? "fill-current" : "opacity-30"}`} />
                ))}
              </div>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Verificado
              </span>
            </div>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground italic">"{t.message}"</p>
      </div>
    </div>
  );
}

function TestimonialForm({ onClose }: { onClose: () => void }) {
  const submit = useServerFn(submitTestimonial);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState(5);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleFile(f: File | null) {
    if (!f) return;
    setUploading(true);
    setErr(null);
    try {
      const ext = f.name.split(".").pop() || "jpg";
      const path = `testimonials/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("site-assets").upload(path, f, { upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("site-assets").getPublicUrl(path);
      setImageUrl(data.publicUrl);
    } catch (e: any) {
      setErr(e?.message ?? "No se pudo subir la foto");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      await submit({ data: { name: name.trim(), message: message.trim(), rating, image_url: imageUrl || null } });
      setOk(true);
    } catch (e: any) {
      setErr(e?.message ?? "Error al enviar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {ok ? (
          <div className="text-center">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-primary/15 text-primary">
              <Star className="h-7 w-7 fill-current" />
            </div>
            <h3 className="text-lg font-bold text-secondary">¡Gracias por tu opinión!</h3>
            <p className="mt-2 text-sm text-muted-foreground">La revisaremos y publicaremos pronto.</p>
            <button onClick={onClose} className="mt-5 rounded-full bg-primary px-6 py-2 text-sm font-bold uppercase text-primary-foreground">Cerrar</button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-secondary">Dejá tu opinión</h3>
              <button type="button" onClick={onClose} className="text-muted-foreground hover:text-secondary">✕</button>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-semibold text-secondary">Nombre</span>
              <input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)}
                className="h-11 w-full rounded-full border border-input bg-background px-4 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-semibold text-secondary">Tu opinión</span>
              <textarea required minLength={5} maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)}
                rows={4}
                className="w-full rounded-2xl border border-input bg-background px-4 py-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </label>
            <div>
              <span className="mb-1 block text-sm font-semibold text-secondary">Puntuación</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} estrellas`}>
                    <Star className={`h-6 w-6 transition ${n <= rating ? "fill-primary text-primary" : "text-muted-foreground/40"}`} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-sm font-semibold text-secondary">Foto (opcional)</span>
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-input bg-muted/50 p-3 text-sm text-muted-foreground hover:bg-muted">
                <Camera className="h-5 w-5" />
                {uploading ? "Subiendo..." : imageUrl ? "Cambiar foto" : "Elegir foto"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0] ?? null)} />
                {imageUrl && <img src={imageUrl} alt="preview" className="ml-auto h-10 w-10 rounded-full object-cover" />}
              </label>
            </div>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <button type="submit" disabled={saving || uploading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 text-sm font-bold uppercase tracking-wider text-primary-foreground shadow-[var(--shadow-primary)] disabled:opacity-60">
              {saving ? "Enviando..." : "Enviar opinión"}
            </button>
            <p className="text-center text-[11px] text-muted-foreground">
              Tu opinión pasa por moderación antes de publicarse.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

/* ─────────── FAQ & COMPRA PROTEGIDA ─────────── */
function FaqSection({ whatsappHref }: { whatsappHref: string }) {
  const [open, setOpen] = useState<number | null>(0);
  const items = [
    {
      q: "¿Cómo protege Mercado Pago mi compra en Le Radial?",
      a: "Al abonar a través de Mercado Pago, tu operación está 100% resguardada por su Programa Oficial de Protección al Comprador. Esto significa que la plataforma actúa como garante de la transacción: si el producto no llegara a destino o difiriera de la medida y modelo acordado, podés iniciar un reclamo directamente desde tu aplicación de Mercado Pago y obtener el reintegro de tu dinero. Comprás con la misma seguridad y tranquilidad que en las plataformas más grandes del país.",
    },
    {
      q: "¿El sitio cuenta con candado de seguridad SSL y es seguro ingresar mis datos?",
      a: "Sí, absolutamente. Todo nuestro sitio web opera bajo protocolo HTTPS con Certificado SSL activo (el candado de seguridad que ves en la barra de tu navegador), lo que garantiza que todos tus datos viajan con encriptación de 256 bits de punta a punta. Además, los pagos se procesan en los servidores seguros y blindados de Mercado Pago y las redes bancarias oficiales. En Le Radial jamás almacenamos números de tarjeta de crédito, débito ni claves bancarias.",
    },
    {
      q: "¿Qué medios de pago seguros y con respaldo puedo utilizar?",
      a: "Podés elegir entre múltiples métodos con protección ante fraudes o errores:\n• Mercado Pago (dinero en cuenta): Pago inmediato con soporte y mediación directa desde la app.\n• Tarjetas de crédito y débito: Posibilidad de pagar en cuotas fijas, con respaldo de tu banco emisor y derecho a contracargo.\n• Tarjetas virtuales: Podés generar una tarjeta digital temporal o de uso único desde la app de tu banco (Galicia, Santander, BBVA, Mercado Pago, etc.) para pagar online sin exponer los números de tu plástico físico.\n• Transferencia bancaria directa: Con comprobante oficial y seguimiento de pedido en tiempo real.",
    },
    {
      q: "¿Cómo es el envío y qué respaldo tengo si se demora o no llega?",
      a: "Realizamos envíos a toda la Argentina a través de transportes y empresas de encomienda de primera línea. Apenas se despachan tus cubiertas, te enviamos por WhatsApp el número de guía y remito para el seguimiento en tiempo real. En el caso eventual de cualquier demora o inconveniente con la empresa transportista, contás tanto con nuestro soporte personalizado por WhatsApp para resolverlo o gestionar el reenvío, como con el respaldo del reclamo en Mercado Pago.",
    },
    {
      q: "¿Tienen garantía oficial de fábrica y factura?",
      a: "Sí. Todas nuestras cubiertas son 100% nuevas de fábrica y cuentan con garantía oficial de cada fabricante contra defectos de fabricación. Emitimos la factura correspondiente y te brindamos asesoramiento técnico ante cualquier consulta.",
    },
    {
      q: "¿Cómo sé qué medida exacta lleva mi vehículo?",
      a: "Podés verificar el flanco lateral de tu neumático actual (por ejemplo: 235/75R15 o 205/55R16) o fijarte en la etiqueta que se encuentra en el parante de la puerta del conductor. Luego ponés esa medida en nuestro buscador de Le Radial y el sistema te ordenará todas las marcas disponibles desde la más económica hasta la más alta para que elijas la mejor opción.",
    },
  ];

  return (
    <section id="faq" className="bg-background py-16">
      <div className="container mx-auto max-w-4xl px-4">
        <div className="mb-8 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Ayuda y Seguridad</p>
          <h2 className="mt-1 text-2xl font-black text-secondary md:text-3xl">Preguntas frecuentes</h2>
          <p className="mt-2 text-sm text-muted-foreground max-w-xl mx-auto">
            Comprá con total confianza. Tu dinero y tus datos cuentan con protección integral en cada pedido.
          </p>
        </div>

        {/* Banner destacado: Compra protegida con Mercado Pago & Conexión SSL */}
        <div className="mb-10 overflow-hidden rounded-3xl border border-blue-200/80 bg-gradient-to-br from-blue-50/90 via-white to-sky-50/70 p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-blue-100 pb-6 mb-6">
            <div className="flex items-center gap-4">
              <div className="grid h-13 w-13 sm:h-14 sm:w-14 shrink-0 place-items-center rounded-2xl bg-[#009EE3] text-white shadow-md shadow-blue-500/20">
                <ShieldCheck className="h-7 w-7 sm:h-8 sm:w-8" />
              </div>
              <div>
                <span className="inline-block rounded-full bg-blue-100 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#009EE3]">
                  Respaldo Oficial
                </span>
                <h3 className="mt-1 text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                  Tu compra 100% protegida con Mercado Pago
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 mt-0.5">
                  Protegemos tu dinero de principio a fin ante cualquier eventualidad.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-bold text-emerald-700 shrink-0">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              Conexión SSL Cifrada (HTTPS)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white p-4 border border-blue-100 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 font-bold text-sm text-neutral-900 mb-1.5">
                  <Lock className="h-4 w-4 text-[#009EE3] shrink-0" />
                  Privacidad absoluta
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Encriptamos los datos con los más altos estándares online (TLS y certificación PCI-DSS). Nadie ve tus datos financieros. Jamás. A Le Radial solo se le envía la acreditación del pago y tu e-mail.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 border border-blue-100 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 font-bold text-sm text-neutral-900 mb-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  Contás con nuestra ayuda
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Aunque no es común, si tuvieras algún problema con la compra, Mercado Pago interviene y te acompaña para seguir tu caso y ayudarte a resolverlo rápidamente.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 border border-blue-100 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 font-bold text-sm text-neutral-900 mb-1.5">
                  <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0" />
                  100% de tu dinero protegido
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Si tu pedido no llegara a destino o difiriera de lo acordado, tu compra está siempre protegida y Mercado Pago te devuelve el 100% de tu dinero.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
            <span>Operaciones procesadas mediante la pasarela segura de Mercado Pago Argentina.</span>
            <a
              href="https://www.mercadopago.com.ar/ayuda/proteccion-a-compradores_283"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#009EE3] hover:underline"
            >
              Conocé el Programa de Protección al Comprador en Mercado Pago
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Acordeón de preguntas */}
        <div className="space-y-3">
          {items.map((it, i) => {
            const isOpen = open === i;
            return (
              <div key={i} className="overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:border-neutral-300">
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                  aria-expanded={isOpen}
                >
                  <span className="text-sm font-bold text-secondary md:text-base">{it.q}</span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="border-t bg-muted/40 px-5 py-4 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                    {it.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          ¿Tenés otra duda o querés consultar stock por WhatsApp?{" "}
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline">
            Chatear con un asesor
          </a>
        </p>
      </div>
    </section>
  );
}



