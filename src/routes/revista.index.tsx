import { createFileRoute } from "@tanstack/react-router";
import { RevistaBookViewer } from "@/components/RevistaBookViewer";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";

export const Route = createFileRoute("/revista/")({
  head: () => ({
    meta: [
      {
        title: "Revista de Marcas Le Radial — Guía de Medidas Hoja por Hoja",
      },
      {
        name: "description",
        content:
          "Pasá hoja por hoja la Revista de Marcas de Le Radial SRL: medidas originales de neumáticos Michelin, Continental y Pirelli OE para las 87 marcas de autos, SUVs, pickups y superdeportivos en Argentina.",
      },
      {
        property: "og:title",
        content: "Revista de Marcas Le Radial — Guía de Medidas Hoja por Hoja",
      },
      {
        property: "og:description",
        content:
          "Una hoja por marca con medidas originales delantera y trasera por año y acceso directo al stock de Le Radial SRL.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: `${SITE_URL}/images/revista/ferrari.jpg` || DEFAULT_OG_IMAGE },
      { property: "og:url", content: `${SITE_URL}/revista` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/revista` }],
  }),
  component: () => <RevistaBookViewer brand={null} />,
});
