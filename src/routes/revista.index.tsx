import { createFileRoute } from "@tanstack/react-router";
import { RevistaHomeView } from "@/components/RevistaNewspaper";
import { REVISTA_ARTICLES } from "@/data/revista-articulos";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";

const LEAD = REVISTA_ARTICLES[0];

export const Route = createFileRoute("/revista/")({
  head: () => {
    const ogImage = LEAD?.coverImage
      ? `${SITE_URL}${LEAD.coverImage}`
      : DEFAULT_OG_IMAGE;

    return {
      meta: [
        {
          title:
            "Revista Le Radial — Diario Técnico de Neumáticos y Seguridad Vial",
        },
        {
          name: "description",
          content:
            "Informes técnicos, seguridad vial, mantenimiento y cultura del neumático explicados con claridad y fotos reales de taller por el equipo de Le Radial SRL.",
        },
        {
          property: "og:title",
          content:
            "Revista Le Radial — Diario Técnico de Neumáticos y Seguridad Vial",
        },
        {
          property: "og:description",
          content:
            "Guías técnicas, seguridad vial y artículos a fondo sobre neumáticos y llantas en Argentina.",
        },
        { property: "og:type", content: "website" },
        { property: "og:image", content: ogImage },
        { property: "og:url", content: `${SITE_URL}/revista` },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: `${SITE_URL}/revista` }],
    };
  },
  component: RevistaHomeView,
});
