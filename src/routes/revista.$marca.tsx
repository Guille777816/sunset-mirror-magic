import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { RevistaBookViewer } from "@/components/RevistaBookViewer";
import { getBrandGuide } from "@/data/revista";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";

export const Route = createFileRoute("/revista/$marca")({
  head: ({ params }) => {
    const brand = getBrandGuide(params.marca);
    if (!brand) {
      return {
        meta: [{ title: "Hoja no encontrada — Revista Le Radial" }],
      };
    }
    const pageUrl = `${SITE_URL}/revista/${brand.slug}`;
    const ogImage = brand.coverImage ? `${SITE_URL}${brand.coverImage}` : DEFAULT_OG_IMAGE;
    const title = `${brand.name} — Medidas de Neumáticos por Año | Revista Le Radial`;
    const description = `Hoja oficial de ${brand.name} en la Revista Le Radial: medidas originales delantera y trasera (${brand.tagline}). Comprá neumáticos Michelin online con envío a toda Argentina.`;

    const breadcrumbJsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Revista de Marcas", item: `${SITE_URL}/revista` },
        { "@type": "ListItem", position: 3, name: brand.name, item: pageUrl },
      ],
    };

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:image", content: ogImage },
        { property: "og:url", content: pageUrl },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: pageUrl }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(breadcrumbJsonLd),
        },
      ],
    };
  },
  component: BrandRevistaPage,
});

function BrandRevistaPage() {
  const { marca } = Route.useParams();
  const brand = getBrandGuide(marca);

  if (!brand) {
    return (
      <div className="min-h-screen bg-[#121316] px-4 py-20 text-white">
        <div className="container mx-auto max-w-lg rounded-md bg-[#faf9f5] p-10 text-center text-stone-900 shadow-2xl">
          <h1 className="font-editorial text-2xl font-bold text-stone-950">
            Hoja no encontrada
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Esa marca no figura en esta edición. Podés volver a la tapa y elegir cualquiera de las
            85 hojas en el índice.
          </p>
          <Link
            to="/revista"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a la Tapa
          </Link>
        </div>
      </div>
    );
  }

  return <RevistaBookViewer brand={brand} />;
}
