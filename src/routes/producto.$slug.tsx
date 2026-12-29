import { useState } from "react";
import { createFileRoute, Link, useParams, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Phone, ArrowLeft, ShoppingCart, MessageCircle, Download, CreditCard, Minus, Plus, Plane, Copy, Check, Truck } from "lucide-react";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { getSettings } from "@/lib/settings.functions";
import { useCart } from "@/lib/cart";
import { PaymentMethodsWidget } from "@/components/PaymentMethodsWidget";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";
import tireCar from "@/assets/tire-car.jpg";
import tireSuv from "@/assets/tire-suv.jpg";
import tireTruck from "@/assets/tire-truck.jpg";
import tireAgro from "@/assets/tire-agro.jpg";
import tireMoto from "@/assets/tire-moto.jpg";
import { cleanTireSize } from "@/lib/utils";
import {
  buildSiblingImageLookup,
  normalizeImageBrand,
  normalizeImageModelKey,
  resolveDirectProductImage,
  resolveProductImageWithLookup,
} from "@/lib/product-image-resolver";
import {
  buildRichTireDescription,
  buildRichTireSpecs,
  isWeakOrMissingDescription,
  resolveVehicleBackdrop,
} from "@/lib/product-enrichment";
import { openPrintableCatalogSheet } from "@/lib/catalog-sheet";
import { getCachedCatalogByModel, getCachedSiblingImageLookup } from "@/lib/products.functions";
import { isBlockedAssetUrl, isBlockedProduct } from "@/lib/blocked-brands";
import { getBrandPromoDiscount, getBrandReferencePrice } from "@/lib/brand-promos";
import { getProductIdentifiers, getSchemaGtinProperty } from "@/lib/product-sku";
import { reclassifyMisclassifiedTruck } from "@/lib/tire-search";

function cleanSlugCandidate(raw: string): string {
  let s = (raw || "").toLowerCase().trim();
  s = s.replace(/^(?:gys|nasser|posadas|neupar|protyres|calzetta|neumaflores|berelejis|alvarez|neumater|chacomer)-/g, "");
  s = s.replace(/-(?:gys|nasser|posadas|neupar|protyres|calzetta|neumaflores)(?=-|$)/g, "");
  s = s.replace(/^([a-z0-9]+)-\1-/, "$1-");
  s = s.replace(/-neumatico-/g, "-");
  s = s.replace(/-cubierta-/g, "-");
  s = s.replace(/michelin-michelin-/g, "michelin-");
  s = s.replace(/pirelli-pirelli-/g, "pirelli-");
  s = s.replace(/goodyear-goodyear-/g, "goodyear-");
  s = s.replace(/continental-continental-/g, "continental-");
  s = s.replace(/-pirelli$/, "");
  s = s.replace(/-bkt$/, "");
  s = s.replace(/-continental$/, "");
  s = s.replace(/-michelin$/, "");
  s = s.replace(/continental-ccatr-crosscontact-atr/g, "continental-crosscontact-atr");
  s = s.replace(/continental-pc6-premiumcontact-6/g, "continental-premiumcontact-6");
  s = s.replace(/continental-sc7-sportcontact-7/g, "continental-sportcontact-7");
  s = s.replace(/-+/g, "-");
  return s.replace(/^-|-$/g, "");
}

async function hydrateResolvedProductImage(product: any) {
  if (!product) return null;
  const fixedCat = reclassifyMisclassifiedTruck(product);
  const normalizedProduct = fixedCat
    ? { ...product, category: fixedCat, categories: [fixedCat] }
    : product;
  const cachedLookup = getCachedSiblingImageLookup();
  const cachedCatalogMap = getCachedCatalogByModel();
  const normBrand = normalizeImageBrand(normalizedProduct.brand);
  const normModel = normalizeImageModelKey(normalizedProduct.model);
  const familyKey = normBrand && normModel ? `${normBrand}::${normModel}` : "";

  let resolvedImage: string | null = cachedLookup
    ? resolveProductImageWithLookup(normalizedProduct, cachedLookup)
    : resolveDirectProductImage(normalizedProduct);

  let resolvedCatalog: string | null =
    typeof normalizedProduct.catalog_url === "string" && /^https?:\/\//i.test(normalizedProduct.catalog_url.trim())
      ? normalizedProduct.catalog_url.trim()
      : (familyKey && cachedCatalogMap?.get(familyKey)) || null;

  let resolvedDescription: string | null =
    !isWeakOrMissingDescription(normalizedProduct.description, product) ? String(normalizedProduct.description).trim() : null;

  const needsSiblingLookup = (!resolvedImage && !cachedLookup) || !resolvedDescription || !resolvedCatalog;

  if (needsSiblingLookup && normalizedProduct.brand) {
    const { data: siblings } = await supabase
      .from("products")
      .select("brand,model,size,category,categories,image_url,description,catalog_url")
      .ilike("brand", String(normalizedProduct.brand).trim())
      .eq("is_active", true)
      .limit(400);

    if (siblings && siblings.length > 0) {
      if (!resolvedImage) {
        const localLookup = buildSiblingImageLookup(siblings);
        resolvedImage = resolveProductImageWithLookup(normalizedProduct, localLookup);
      }

      if (familyKey && (!resolvedDescription || !resolvedCatalog)) {
        for (const sib of siblings as any[]) {
          const sibKey = `${normalizeImageBrand(sib.brand)}::${normalizeImageModelKey(sib.model)}`;
          if (sibKey !== familyKey) continue;
          if (!resolvedDescription && !isWeakOrMissingDescription(sib.description, product)) {
            resolvedDescription = String(sib.description).trim();
          }
          if (!resolvedCatalog && typeof sib.catalog_url === "string" && /^https?:\/\//i.test(sib.catalog_url.trim())) {
            resolvedCatalog = sib.catalog_url.trim();
          }
          if (resolvedDescription && resolvedCatalog) break;
        }
      }
    }
  }

  if (!resolvedImage) {
    resolvedImage = resolveProductImageWithLookup(normalizedProduct, null);
  }

  if (!resolvedDescription) {
    resolvedDescription = buildRichTireDescription(normalizedProduct);
  }

  return {
    ...normalizedProduct,
    image_url: resolvedImage,
    catalog_url: resolvedCatalog,
    description: resolvedDescription,
  };
}

export const getProductBySlug = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().min(1) }).parse(i))
  .handler(async ({ data }) => {
    const raw = (data.slug || "").trim().toLowerCase();
    if (/xbri|sunset/i.test(raw)) return null;

    // 1. Exact match
    const { data: p, error } = await supabase
      .from("products")
      .select("*")
      .eq("slug", raw)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (p) {
      if (isBlockedProduct(p)) return null;
      return hydrateResolvedProductImage({
        ...p,
        image_url: isBlockedAssetUrl(p.image_url) ? null : p.image_url,
        catalog_url: isBlockedAssetUrl(p.catalog_url) ? null : p.catalog_url,
      });
    }

    // 2. Normalized match (recovering from old urls or cleaned urls)
    const cleaned = cleanSlugCandidate(raw);
    if (cleaned && cleaned !== raw) {
      const { data: pClean } = await supabase
        .from("products")
        .select("*")
        .eq("slug", cleaned)
        .eq("is_active", true)
        .maybeSingle();
      if (pClean && !isBlockedProduct(pClean)) {
        return hydrateResolvedProductImage({
          ...pClean,
          image_url: isBlockedAssetUrl(pClean.image_url) ? null : pClean.image_url,
          catalog_url: isBlockedAssetUrl(pClean.catalog_url) ? null : pClean.catalog_url,
        });
      }
    }

    // 3. Partial / ilike match
    if (cleaned.length >= 4) {
      const { data: pLike } = await supabase
        .from("products")
        .select("*")
        .ilike("slug", `%${cleaned}%`)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      if (pLike && !isBlockedProduct(pLike)) {
        return hydrateResolvedProductImage({
          ...pLike,
          image_url: isBlockedAssetUrl(pLike.image_url) ? null : pLike.image_url,
          catalog_url: isBlockedAssetUrl(pLike.catalog_url) ? null : pLike.catalog_url,
        });
      }
    }

    return null;
  });

function optimizeImg(url: string | undefined | null, _width = 900, _quality = 80): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  // Cargar directamente sin proxy wsrv.nl ni render/image para evitar timeouts, 403 y fotos que desaparecen
  return trimmed;
}

function formatDescription(desc: string | null | undefined): string {
  if (!desc) return "";
  return desc
    .replace(/:\s*\n\s*/g, ": ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanText(str?: string | null): string {
  return cleanTireSize(str);
}

function getCleanFullName(
  p?: { brand?: string | null; model?: string | null; size?: string | null } | null,
): string {
  if (!p) return "Producto";
  const brand = cleanText(p.brand);
  const model = cleanText(p.model);
  const size = cleanText(p.size);
  return [brand, model, size].filter(Boolean).join(" ").replace(/\s+/g, " ").trim() || "Producto";
}

interface ProductMetaInput {
  brand?: string | null;
  model?: string | null;
  size?: string | null;
  category?: string | null;
  categories?: string[] | null;
  description?: string | null;
}

function normalizeSize(s?: string | null): string {
  return (s || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function extractSafeIndices(
  p?: ProductMetaInput | null,
): { formattedMeta: string; formattedFicha: string } | null {
  if (!p) return null;
  const model = cleanText(p.model);
  const size = cleanText(p.size);
  const desc = p.description || "";
  const normSize = normalizeSize(size);

  // 1. Check if model name has an explicit index (e.g. 111V, 121/118Q, 149/146L, 108T)
  if (model) {
    const mModel = model.match(/\b([0-9]{2,3}(?:\/[0-9]{2,3})?[A-Z])\b/);
    if (mModel) {
      const idx = mModel[1];
      return {
        formattedMeta: `Índice ${idx}.`,
        formattedFicha: `índice ${idx}`,
      };
    }
  }

  if (!desc) return null;

  // Detect all tire measures mentioned in the description
  const allSizesInDesc = Array.from(
    new Set(
      (desc.match(/\b\d{2,3}(?:\/\d{2,3})?\s*(?:R|RF|ZR|D|B|-)\s*\d{1,2}(?:\.5)?\b/gi) || []).map(
        normalizeSize,
      ),
    ),
  );

  // 2. Conflict check: if description mentions a single size that contradicts the product size
  if (allSizesInDesc.length === 1 && normSize && allSizesInDesc[0] !== normSize) {
    return null;
  }

  // 3. Multi-row table or multiple measures in description:
  // Must match the row corresponding to product size with certainty
  if (allSizesInDesc.length > 1) {
    if (!normSize) return null;
    const lines = desc
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const matchingLine = lines.find((l) => normalizeSize(l).includes(normSize));
    if (!matchingLine) {
      return null;
    }
    const mRow = matchingLine.match(/([0-9]{2,3}(?:\/[0-9]{2,3})?\s*[A-Z])/i);
    if (mRow) {
      const val = mRow[1].replace(/\s+/g, "");
      return {
        formattedMeta: `Índice ${val}.`,
        formattedFicha: `índice ${val}`,
      };
    }
    return null;
  }

  // 4. Single-measure description matching product size (or generic specs format)
  const mCargaTable = desc.match(
    /Indice de Carga[^:]*:\s*\n?\s*([0-9]{2,3}(?:\/[0-9]{2,3})?(?:\s*\([0-9\s.,]+(?:kg|kilos)?\))?)/i,
  );
  const mVelTable = desc.match(/Indice de Velocidad[^:]*:\s*\n?\s*([A-Z](?:\s*\([^)]+\))?)/i);
  if (mCargaTable || mVelTable) {
    const partsMeta: string[] = [];
    const partsFicha: string[] = [];
    if (mCargaTable) {
      const cleanVal = cleanText(mCargaTable[1]);
      partsMeta.push(`Índice de carga ${cleanVal}`);
      partsFicha.push(`índice de carga ${cleanVal}`);
    }
    if (mVelTable) {
      const cleanVal = cleanText(mVelTable[1]);
      partsMeta.push(`índice de velocidad ${cleanVal}`);
      partsFicha.push(`índice de velocidad ${cleanVal}`);
    }
    return {
      formattedMeta: `${partsMeta.join(" e ")}.`,
      formattedFicha: partsFicha.join(" e "),
    };
  }

  const mCombined = desc.match(
    /Índice de carga y velocidad:\s*([0-9]{2,3}(?:\/[0-9]{2,3})?\s*[A-Z])/i,
  );
  if (mCombined) {
    const val = mCombined[1].replace(/\s+/g, "");
    return {
      formattedMeta: `Índice ${val}.`,
      formattedFicha: `índice ${val}`,
    };
  }

  const mCarga = desc.match(/Índice de carga:\s*([0-9]{2,3}(?:\/[0-9]{2,3})?)/i);
  const mVel = desc.match(/Índice de velocidad:\s*([A-Z])/i);
  if (mCarga && mVel) {
    const val = `${mCarga[1].trim()}${mVel[1].trim()}`;
    return {
      formattedMeta: `Índice ${val}.`,
      formattedFicha: `índice ${val}`,
    };
  } else if (mCarga) {
    const val = mCarga[1].trim();
    return {
      formattedMeta: `Índice de carga ${val}.`,
      formattedFicha: `índice de carga ${val}`,
    };
  }

  return null;
}

function isGenericVendorDescription(desc?: string | null): boolean {
  if (!desc) return true;
  return (
    /las especificaciones del producto son dadas por el fabricante/i.test(desc) &&
    !/DESCRIPCIÓN/i.test(desc) &&
    !/Neumático de/i.test(desc)
  );
}

function buildFichaBriefDescription(p?: ProductMetaInput | null): string {
  if (!p) return "";
  const brand = cleanText(p.brand);
  const model = cleanText(p.model);
  const size = cleanText(p.size);
  const catRaw =
    (Array.isArray(p.categories) && p.categories.length ? p.categories[0] : p.category) || "";
  const catMap: Record<string, string> = {
    autos: "autos",
    camionetas: "camionetas",
    suv: "SUV",
    camiones: "camiones",
    agricolas: "agrícolas",
    industriales: "industriales",
    motos: "motos",
  };
  const cat = catMap[catRaw.toLowerCase()] || catRaw.toLowerCase();

  const titleParts = [brand, model, size].filter(Boolean).join(" ");
  const intro = titleParts ? `Neumático ${titleParts}` : "Neumático";
  const forCat = cat ? ` para ${cat}` : "";
  const safeIdx = extractSafeIndices(p);
  const indicesText = safeIdx ? `, con ${safeIdx.formattedFicha}` : "";

  return `${intro}${forCat}${indicesText}. Diseñado para brindar excelente rendimiento, seguridad y durabilidad.`;
}

function buildProductMetaDescription(p?: ProductMetaInput | null): string {
  if (!p) {
    return "Cubiertas y neumáticos para autos, camionetas, camiones y agro. Envíos a todo el país. Comprá online en Le Radial.";
  }

  const brand = cleanText(p.brand);
  const model = cleanText(p.model);
  const size = cleanText(p.size);

  const nameParts = [brand, model, size].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const intro = nameParts ? `Cubierta ${nameParts}` : "Cubierta";

  const catRaw =
    (Array.isArray(p.categories) && p.categories.length ? p.categories[0] : p.category) || "";
  const catMap: Record<string, string> = {
    autos: "autos",
    camionetas: "camionetas",
    suv: "SUV",
    camiones: "camiones",
    agricolas: "agrícolas",
    industriales: "industriales",
    motos: "motos",
  };
  const catText = catMap[catRaw.toLowerCase()] || catRaw.toLowerCase();
  const forCat = catText ? ` para ${catText}` : "";

  const safeIdx = extractSafeIndices(p);
  const indexStr = safeIdx?.formattedMeta || "";

  const baseSentence = `${intro}${forCat}.`;
  const tail = "Envíos a todo el país. Comprá online en Le Radial.";

  let desc = [baseSentence, indexStr, tail].filter(Boolean).join(" ");
  if (desc.length > 155) {
    desc = [baseSentence, tail].filter(Boolean).join(" ");
  }
  if (desc.length > 155) {
    desc = [baseSentence, "Envíos a todo el país. Le Radial."].filter(Boolean).join(" ");
  }
  if (desc.length > 155) {
    desc = desc.slice(0, 152).trim() + "...";
  }

  return desc;
}

const categoryImg: Record<string, string> = {
  autos: tireCar,
  camionetas: tireSuv,
  camiones: tireTruck,
  agricolas: tireAgro,
  industriales: tireTruck,
  motos: tireMoto,
};

export const Route = createFileRoute("/producto/$slug")({
  beforeLoad: ({ params }) => {
    const rawSlug = (params.slug || "").trim().toLowerCase();
    if (!rawSlug || rawSlug === "producto" || rawSlug === "undefined" || rawSlug === "null") {
      throw redirect({ to: "/", statusCode: 301 });
    }
  },
  loader: async ({ params }) => {
    const [product, settings] = await Promise.all([
      getProductBySlug({ data: { slug: params.slug } }).catch(() => null),
      getSettings().catch(() => null),
    ]);
    return { product, settings };
  },
  head: ({ loaderData }) => {
    const p = loaderData?.product as any;
    const settings = (loaderData as any)?.settings as any;
    if (!p) {
      return {
        meta: [
          { title: "Producto no encontrado — Le Radial" },
          { name: "robots", content: "noindex, nofollow" },
        ],
      };
    }
    const fullName = getCleanFullName(p);
    const title = `${fullName} — Le Radial`;
    const description = buildProductMetaDescription(p);
    const productUrl = `${SITE_URL}/producto/${p.slug}`;
    const imageUrl = p?.image_url || DEFAULT_OG_IMAGE;
    const ids = getProductIdentifiers(p, settings?.category_images);

    const scripts: Array<{ type: string; children: string }> = [];

    if (p) {
      // Schema.org Product + Offer JSON-LD (con SKU, MPN y GTIN/EAN-13 real si está cargado)
      const categoryLabel =
        (Array.isArray(p.categories) && p.categories.length ? p.categories[0] : p.category) || "";
      const productJsonLd: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: fullName,
        description: p.description ? formatDescription(p.description) : `Neumático ${fullName}.`,
        image: imageUrl,
        sku: ids.sku,
        mpn: ids.mpn || ids.sku,
        ...(ids.hasValidGtin && ids.gtin ? { [getSchemaGtinProperty(ids.gtin)]: ids.gtin } : {}),
        brand: {
          "@type": "Brand",
          name: p.brand,
        },
        offers: {
          "@type": "Offer",
          url: productUrl,
          priceCurrency: "ARS",
          price: Number(p.price_ars),
          itemCondition: "https://schema.org/NewCondition",
          availability: "https://schema.org/InStock",
          ...(p.free_shipping
            ? {
                shippingDetails: {
                  "@type": "OfferShippingDetails",
                  shippingRate: {
                    "@type": "MonetaryAmount",
                    value: 0,
                    currency: "ARS",
                  },
                  shippingDestination: {
                    "@type": "DefinedRegion",
                    addressCountry: "AR",
                  },
                },
              }
            : {}),
          seller: {
            "@type": "Organization",
            name: "Le Radial SRL",
          },
        },
      };

      // Schema.org BreadcrumbList JSON-LD
      const breadcrumbJsonLd = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Inicio",
            item: SITE_URL,
          },
          ...(categoryLabel
            ? [
                {
                  "@type": "ListItem" as const,
                  position: 2,
                  name: categoryLabel.charAt(0).toUpperCase() + categoryLabel.slice(1),
                  item: `${SITE_URL}/#catalogo`,
                },
              ]
            : []),
          {
            "@type": "ListItem",
            position: categoryLabel ? 3 : 2,
            name: fullName,
          },
        ],
      };

      scripts.push(
        { type: "application/ld+json", children: JSON.stringify(productJsonLd) },
        { type: "application/ld+json", children: JSON.stringify(breadcrumbJsonLd) },
      );
    }

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { property: "og:image", content: imageUrl },
        { property: "og:url", content: productUrl },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: fullName },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: imageUrl },
      ],
      links: [{ rel: "canonical", href: productUrl }],
      scripts,
    };
  },
  component: ProductDetail,
});

function ProductDetail() {
  const { slug } = useParams({ from: "/producto/$slug" });
  const fetchP = useServerFn(getProductBySlug);
  const fetchS = useServerFn(getSettings);
  const initial = Route.useLoaderData();
  const { data: p, isLoading } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => fetchP({ data: { slug } }),
    initialData: initial?.product as any,
  });
  const { data: s } = useQuery({
    queryKey: ["settings"],
    queryFn: () => fetchS(),
    initialData: (initial as any)?.settings ?? undefined,
  });
  const cart = useCart();
  const [selectedQty, setSelectedQty] = useState(1);
  const [activePhotoTab, setActivePhotoTab] = useState<"tire" | "vehicle">("tire");
  const [copiedSku, setCopiedSku] = useState(false);

  if (!p) {
    const wa = (s?.whatsapp || "5491178292980").replace(/[^0-9]/g, "");
    const waMsg = encodeURIComponent(`Hola Le Radial! Estoy buscando el neumático de la página "${slug}", ¿tendrán opciones y precios disponibles?`);
    const waHref = `https://wa.me/${wa}?text=${waMsg}`;

    return (
      <div className="container mx-auto max-w-xl p-12 text-center">
        <h1 className="text-2xl font-bold text-secondary">Neumático no disponible en este enlace</h1>
        <p className="mt-3 text-sm text-neutral-600">
          El enlace puede haber cambiado o el producto fue renovado en el catálogo. Consultanos directamente por WhatsApp o buscá en el catálogo completo:
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold uppercase text-white hover:bg-emerald-700 transition shadow-sm"
          >
            Consultar por WhatsApp
          </a>
          <Link
            to="/"
            className="w-full sm:w-auto rounded-full bg-primary px-6 py-2.5 text-sm font-bold uppercase text-primary-foreground hover:bg-primary/90 transition shadow-sm"
          >
            Ver catálogo completo
          </Link>
        </div>
      </div>
    );
  }

  const phone = s?.phone ?? "";
  const wa = s?.whatsapp ?? "";
  const fullName = getCleanFullName(p);
  const ids = getProductIdentifiers(p, s?.category_images);
  const isImportacion =
    Boolean(p.slug?.startsWith("importacion-")) ||
    String((p as any).vehicle_tag || "").toLowerCase().includes("importaci");
  const isBrasil = Boolean(p.slug?.startsWith("brasil-"));
  const msg = encodeURIComponent(
    isImportacion
      ? `Hola! Estoy interesado en ${fullName} (Código: ${ids.sku} — Importación a pedido, entrega 2 semanas).`
      : `Hola! Estoy interesado en ${fullName} (Código: ${ids.sku}).`,
  );
  function handleCopySku() {
    try {
      navigator.clipboard?.writeText(ids.sku);
      setCopiedSku(true);
      setTimeout(() => setCopiedSku(false), 2000);
    } catch {
      // ignore clipboard errors on older browsers
    }
  }
  const rawCatalog = cleanText(p.catalog_url);
  const catalogUrl = /^https?:\/\//i.test(rawCatalog) ? rawCatalog : "";
  const autoBackdrop = resolveVehicleBackdrop(p);
  const customVehicleImg =
    (p as any).vehicle_image_url ||
    s?.category_images?.[`vehicle:${p.id}`] ||
    (p.slug ? s?.category_images?.[`vehicle:${p.slug}`] : null);
  const customVehicleLabel =
    (p as any).vehicle_tag ||
    s?.category_images?.[`vehicle_label:${p.id}`] ||
    (p.slug ? s?.category_images?.[`vehicle_label:${p.slug}`] : null);
  const vehicleImg = customVehicleImg || autoBackdrop.image;
  const vehicleLabel = customVehicleLabel || autoBackdrop.label;
  const tireDisplaySrc =
    optimizeImg(p.image_url, 900) ||
    categoryImg[
      (Array.isArray((p as any).categories) && (p as any).categories.length
        ? (p as any).categories[0]
        : p.category) as string
    ] ||
    tireCar;
  const tireSpecs = buildRichTireSpecs({
    ...p,
    sku: ids.sku,
    gtin: ids.gtin,
    mpn: ids.mpn,
    vehicle_tag: vehicleLabel,
  });
  const displayDescription = isWeakOrMissingDescription(p.description, p)
    ? buildRichTireDescription(p)
    : p.description;
  const priceArs = Number(p.price_ars) || 0;
  const promoDiscount = !isImportacion && priceArs > 0 ? getBrandPromoDiscount(p.brand) : null;
  const promoRefPrice = promoDiscount ? getBrandReferencePrice(priceArs, promoDiscount) : null;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> Volver
        </Link>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl bg-muted shadow-[var(--shadow-product)]">
              {isImportacion ? (
                <span className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F2942] to-[#1D4ED8] px-3.5 py-1.5 text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-lg border border-sky-300/40">
                  <Plane className="h-4 w-4 text-amber-300" /> IMPORTACIÓN · 2 SEMANAS
                </span>
              ) : promoDiscount ? (
                <span className="absolute right-4 top-4 z-10 rounded-xl bg-[#E3151A] px-3.5 py-1.5 text-sm font-black uppercase tracking-wider text-white shadow-lg border border-white/25">
                  {promoDiscount}% OFF
                </span>
              ) : null}
              {Number(p.price_ars) > 0 && (
                <div className="absolute bottom-4 left-4 z-10 rounded-xl bg-black/85 backdrop-blur-md px-3.5 py-2 text-white shadow-lg border border-white/15">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block leading-tight">
                    15% OFF Transferencia
                  </span>
                  <span className="text-lg font-black tracking-tight text-white block">
                    $ {Math.round(Number(p.price_ars) * 0.85).toLocaleString("es-AR")}
                  </span>
                </div>
              )}
              {activePhotoTab === "vehicle" && (
                <div className="absolute top-4 left-4 z-10 rounded-lg bg-black/75 backdrop-blur-md px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white border border-white/20">
                  {vehicleLabel}
                </div>
              )}
              <img
                src={activePhotoTab === "vehicle" ? vehicleImg : tireDisplaySrc}
                alt={activePhotoTab === "vehicle" ? `${fullName} — ${vehicleLabel}` : fullName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const el = e.currentTarget;
                  if (activePhotoTab === "vehicle") {
                    if (!el.src.endsWith(autoBackdrop.image)) el.src = autoBackdrop.image;
                    return;
                  }
                  const original = p.image_url || "";
                  const placeholder =
                    categoryImg[
                      (Array.isArray((p as any).categories) && (p as any).categories.length
                        ? (p as any).categories[0]
                        : p.category) as string
                    ] || tireCar;
                  if (original && el.src !== original && !el.dataset.triedOriginal) {
                    el.dataset.triedOriginal = "1";
                    el.src = original;
                  } else if (el.src !== placeholder) {
                    el.src = placeholder;
                  }
                }}
                className={
                  activePhotoTab === "vehicle"
                    ? "aspect-square w-full object-cover"
                    : "aspect-square w-full object-contain bg-neutral-50 p-4"
                }
              />
            </div>

            {/* Selector visual: Neumático / Puesto en vehículo */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActivePhotoTab("tire")}
                className={`flex items-center gap-3 rounded-xl border p-2 text-left transition ${
                  activePhotoTab === "tire"
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-neutral-200 bg-white hover:border-neutral-300"
                }`}
              >
                <img
                  src={tireDisplaySrc}
                  alt="Diseño de banda"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const el = e.currentTarget;
                    const placeholder =
                      categoryImg[
                        (Array.isArray((p as any).categories) && (p as any).categories.length
                          ? (p as any).categories[0]
                          : p.category) as string
                      ] || tireCar;
                    if (el.src !== placeholder) el.src = placeholder;
                  }}
                  className="h-12 w-12 rounded-lg object-contain bg-neutral-50 p-1 shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] font-black uppercase tracking-wider text-secondary">
                    Diseño de banda
                  </span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    Vista del neumático
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActivePhotoTab("vehicle")}
                className={`flex items-center gap-3 rounded-xl border p-2 text-left transition ${
                  activePhotoTab === "vehicle"
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-neutral-200 bg-white hover:border-neutral-300"
                }`}
              >
                <img
                  src={vehicleImg}
                  alt={vehicleLabel}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] font-black uppercase tracking-wider text-secondary">
                    En vehículo
                  </span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    {vehicleLabel}
                  </span>
                </div>
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">
              {cleanText(p.brand)}
            </p>
            <h1 className="mt-2 text-3xl font-black text-secondary md:text-4xl">
              {cleanText(p.model)}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-white shadow-xs">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                STOCK
              </span>
              {p.free_shipping && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-white shadow-xs">
                  <Truck className="h-3.5 w-3.5" />
                  Envío gratis
                </span>
              )}
              {isBrasil && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-yellow-400/70 bg-emerald-950 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-yellow-300 shadow-xs">
                  🇧🇷 Brasil
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-100/90 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-neutral-700">
                <span className="text-neutral-500 font-sans text-[10px] font-bold uppercase tracking-wider">SKU</span>
                {ids.sku}
              </span>
              <button
                type="button"
                onClick={handleCopySku}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-bold text-neutral-700 hover:bg-neutral-100 active:scale-95 transition cursor-pointer"
                title="Copiar código de producto"
              >
                {copiedSku ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">¡Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-neutral-500" />
                    <span>Copiar código</span>
                  </>
                )}
              </button>
              {ids.hasValidGtin && ids.gtin && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-neutral-500">
                  EAN: {ids.gtin}
                </span>
              )}
              {ids.mpn && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-neutral-500">
                  MPN: {ids.mpn}
                </span>
              )}
            </div>
            {p.size ? (
              <p className="mt-2 text-lg text-muted-foreground">
                Medida: <strong>{cleanText(p.size)}</strong>
              </p>
            ) : null}
            <p className="mt-1 text-sm capitalize text-muted-foreground">
              Categoría:{" "}
              {(Array.isArray((p as any).categories) && (p as any).categories.length
                ? (p as any).categories
                : [p.category]
              ).join(", ")}
            </p>
            {isImportacion && (
              <div className="mt-4 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 p-3.5 text-blue-950 shadow-2xs">
                <Plane className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                <div className="text-xs sm:text-sm leading-snug">
                  <p className="font-black uppercase tracking-wide text-blue-900">
                    Importación directa de EE. UU. · Entrega estimada: 2 semanas
                  </p>
                  <p className="mt-0.5 text-blue-800/90">
                    Neumático 100% nuevo de fábrica. Precio final todo incluido puesto en Argentina (flete internacional, gestión aduanera e impuestos).
                  </p>
                </div>
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-baseline gap-4">
              <div>
                {promoDiscount && promoRefPrice && (
                  <div className="flex items-center gap-2 mb-1">
                    <span className="rounded-md bg-[#E3151A] px-2 py-0.5 text-[11px] font-black uppercase text-white">
                      {promoDiscount}% OFF
                    </span>
                    <span className="text-sm font-bold text-neutral-400 line-through">
                      $ {promoRefPrice.toLocaleString("es-AR")}
                    </span>
                  </div>
                )}
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">Precio de lista (Tarjetas)</span>
                <span className="text-2xl font-black text-secondary line-through">
                  $ {Number(p.price_ars).toLocaleString("es-AR")}
                </span>
              </div>
              <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-2 shadow-xs">
                <span className="text-xs font-black uppercase tracking-wider text-emerald-800 block">
                  15% OFF Pagando por Transferencia
                </span>
                <span className="text-3xl font-black text-emerald-700">
                  $ {Math.round(Number(p.price_ars) * 0.85).toLocaleString("es-AR")}
                </span>
              </div>
              <div className="rounded-2xl bg-[#009EE3]/10 border border-[#009EE3]/30 px-4 py-2 shadow-xs">
                <span className="text-xs font-black uppercase tracking-wider text-[#0081b8] block">
                  Financiación Mercado Pago
                </span>
                <span className="text-2xl font-black text-[#0081b8]">
                  6 cuotas fijas de $ {Math.round(Number(p.price_ars) / 6).toLocaleString("es-AR")}
                </span>
              </div>
            </div>

            {/* Selector de Cantidad (1, 2 o 4 cubiertas) */}
            <div className="mt-6 rounded-2xl border border-neutral-200 bg-neutral-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Cantidad de neumáticos:
                </span>
                <div className="flex items-center gap-1.5 bg-white border border-neutral-300 rounded-xl p-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-neutral-100 text-secondary hover:bg-neutral-200 active:scale-95 transition"
                    title="Restar una unidad"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center font-black text-base text-secondary">{selectedQty}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedQty((q) => Math.min(99, q + 1))}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-neutral-100 text-secondary hover:bg-neutral-200 active:scale-95 transition"
                    title="Sumar una unidad"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Botones de acceso rápido para cantidades habituales */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: "1 cubierta", q: 1 },
                  { label: "2 cubiertas (par)", q: 2 },
                  { label: "3 cubiertas", q: 3 },
                  { label: "4 cubiertas (juego completo)", q: 4 },
                ].map((item) => (
                  <button
                    key={item.q}
                    type="button"
                    onClick={() => setSelectedQty(item.q)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-black transition ${
                      selectedQty === item.q
                        ? "bg-secondary text-white shadow-xs"
                        : "bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {p.free_shipping && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-bold text-emerald-800">
                  <Truck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Envío GRATIS a todo el país llevando 1, 2, 3 o 4 cubiertas.</span>
                </div>
              )}

              {selectedQty > 1 && (
                <div className="border-t border-neutral-200/80 pt-2 flex items-baseline justify-between text-xs">
                  <span className="text-muted-foreground font-medium">Subtotal ({selectedQty} cubiertas):</span>
                  <span className="font-black text-sm text-secondary">
                    $ {(Number(p.price_ars) * selectedQty).toLocaleString("es-AR")}
                    <span className="ml-1.5 text-emerald-700 font-bold">
                      ($ {Math.round(Number(p.price_ars) * 0.85 * selectedQty).toLocaleString("es-AR")} transf.)
                    </span>
                    <span className="ml-1.5 text-[#009EE3] font-bold">
                      (6 cuotas de $ {Math.round((Number(p.price_ars) * selectedQty) / 6).toLocaleString("es-AR")})
                    </span>
                  </span>
                </div>
              )}
            </div>

            {/* Botones de Compra y Pago Directo */}
            <div className="mt-5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    cart.setItem(
                      {
                        id: p.id,
                        sku: ids.sku,
                        brand: cleanText(p.brand),
                        model: cleanText(p.model),
                        size: cleanText(p.size),
                        price_ars: Number(p.price_ars),
                        image_url: p.image_url,
                      },
                      selectedQty
                    );
                    cart.setPaymentMethod("card");
                    cart.open();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#009EE3] px-6 py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-md shadow-sky-500/25 hover:bg-[#0087c2] active:scale-[0.99] transition"
                >
                  <CreditCard className="h-4 w-4" /> Pagar en 6 cuotas MP
                </button>

                <button
                  type="button"
                  onClick={() => {
                    cart.setItem(
                      {
                        id: p.id,
                        sku: ids.sku,
                        brand: cleanText(p.brand),
                        model: cleanText(p.model),
                        size: cleanText(p.size),
                        price_ars: Number(p.price_ars),
                        image_url: p.image_url,
                      },
                      selectedQty
                    );
                    cart.open();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00A859] px-6 py-3.5 text-sm font-black uppercase tracking-wider text-white shadow-md shadow-emerald-500/25 hover:bg-[#008f4c] active:scale-[0.99] transition"
                >
                  <ShoppingCart className="h-4 w-4" /> Comprar ({selectedQty})
                </button>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={`https://wa.me/${wa}?text=${msg}`}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex items-center gap-2 rounded-full border border-secondary/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-secondary hover:bg-secondary/5 transition"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Consultar por WhatsApp
                </a>
                {phone && (
                  <a
                    href={`tel:${phone.replace(/\s/g, "")}`}
                    className="inline-flex items-center gap-2 rounded-full border border-secondary/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-secondary hover:bg-secondary/5 transition"
                  >
                    <Phone className="h-3.5 w-3.5" /> {phone}
                  </a>
                )}
                {catalogUrl ? (
                  <a
                    href={catalogUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-emerald-800 hover:bg-emerald-100 transition"
                  >
                    <Download className="h-3.5 w-3.5" /> Catálogo PDF
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      openPrintableCatalogSheet(
                        {
                          ...p,
                          sku: ids.sku,
                          gtin: ids.gtin,
                          mpn: ids.mpn,
                          image_url: p.image_url || tireDisplaySrc,
                          vehicle_image_url: vehicleImg,
                          vehicle_tag: vehicleLabel,
                          description: displayDescription,
                        },
                        { whatsapp: wa, phone },
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-emerald-800 hover:bg-emerald-100 transition"
                  >
                    <Download className="h-3.5 w-3.5" /> Ficha / Catálogo PDF
                  </button>
                )}
              </div>
            </div>

            {/* Widget de medios de pago estilizado y sin tapar */}
            {Number(p.price_ars) > 0 && (
              <PaymentMethodsWidget
                priceArs={Number(p.price_ars)}
                compact
                className="mt-5"
              />
            )}

            {/* Envío GRATIS a todo el país (cotizador oculto) */}
            {p.free_shipping && (
              <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 shadow-2xs">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white shadow-xs">
                  <Truck className="h-5 w-5" />
                </div>
                <div className="text-xs sm:text-sm leading-snug">
                  <p className="font-black uppercase tracking-wider text-emerald-900">
                    Envío GRATIS a toda la Argentina desde 1 unidad
                  </p>
                  <p className="mt-1 text-emerald-800/90">
                    Sin costo adicional llevando 1, 2, 3 o 4 neumáticos. Despacho rápido a domicilio o sucursal con número de seguimiento por WhatsApp.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-black uppercase tracking-wider text-white shadow-xs">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                STOCK
              </span>
              {isBrasil && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-yellow-400/70 bg-emerald-950 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-yellow-300 shadow-xs">
                  🇧🇷 Brasil
                </span>
              )}
            </div>

            {/* Ficha técnica estructurada automática */}
            <div className="mt-6 rounded-2xl border border-neutral-200 bg-white overflow-hidden">
              <div className="bg-neutral-50 px-4 py-2.5 border-b border-neutral-200">
                <h2 className="text-xs font-black uppercase tracking-wider text-secondary">
                  Especificaciones técnicas
                </h2>
              </div>
              <dl className="divide-y divide-neutral-100 text-sm">
                {tireSpecs.map((row) => (
                  <div key={row.label} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5">
                    <dt className="font-semibold text-neutral-500">{row.label}</dt>
                    <dd className="sm:col-span-2 font-bold text-neutral-900">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {displayDescription && (
              <div className="mt-5">
                <h2 className="text-xs font-black uppercase tracking-wider text-secondary mb-2">
                  Descripción del neumático
                </h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/85">
                  {formatDescription(displayDescription)}
                </p>
              </div>
            )}
            <div className="mt-8 flex items-center gap-6 border-t border-border/60 pt-6">
              <img src="/inmetro.webp" alt="INMETRO" className="h-14 w-auto object-contain" />
              <img src="/tuv.webp" alt="TÜV SÜD" className="h-14 w-auto object-contain" />
              <img
                src="/garantia.webp"
                alt="Garantía 5 años"
                className="h-14 w-auto object-contain"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
