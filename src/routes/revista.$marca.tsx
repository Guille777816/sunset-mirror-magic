import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { RevistaArticleView } from "@/components/RevistaNewspaper";
import { getRevistaArticle } from "@/data/revista-articulos";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.constants";

export const Route = createFileRoute("/revista/$marca")({
  head: ({ params }) => {
    const article = getRevistaArticle(params.marca);
    if (!article) {
      return {
        meta: [{ title: "Nota no encontrada — Revista Le Radial" }],
      };
    }

    const pageUrl = `${SITE_URL}/revista/${article.slug}`;
    const ogImage = article.coverImage
      ? `${SITE_URL}${article.coverImage}`
      : DEFAULT_OG_IMAGE;
    const title = `${article.title} | Revista Le Radial`;
    const description = article.subtitle;

    const articleJsonLd = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.title,
      description: article.subtitle,
      image: [ogImage],
      datePublished: article.publishedIso,
      dateModified: article.publishedIso,
      author: {
        "@type": "Organization",
        name: article.author,
        url: SITE_URL,
      },
      publisher: {
        "@type": "Organization",
        name: "Le Radial SRL",
        url: SITE_URL,
      },
      mainEntityOfPage: pageUrl,
    };

    const faqJsonLd = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: article.faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer,
        },
      })),
    };

    const breadcrumbJsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
        {
          "@type": "ListItem",
          position: 2,
          name: "Revista Le Radial",
          item: `${SITE_URL}/revista`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: article.title,
          item: pageUrl,
        },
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
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: pageUrl }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(articleJsonLd),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(faqJsonLd),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify(breadcrumbJsonLd),
        },
      ],
    };
  },
  component: RevistaArticlePage,
});

function RevistaArticlePage() {
  const { marca } = Route.useParams();
  const article = getRevistaArticle(marca);

  if (!article) {
    return (
      <div className="min-h-screen bg-[#f4f1ea] px-4 py-20 text-stone-900">
        <div className="mx-auto max-w-lg border border-stone-300 bg-[#faf9f5] p-10 text-center shadow-lg">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-primary">
            Revista Le Radial
          </div>
          <h1 className="mt-2 font-editorial text-2xl font-bold text-stone-950">
            Nota no encontrada
          </h1>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            Esa edición ya no está disponible o cambió de dirección. Podés
            volver a la portada de la Revista Le Radial para leer todos los
            informes técnicos.
          </p>
          <Link
            to="/revista"
            className="mt-6 inline-flex items-center gap-2 bg-stone-900 px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-primary"
          >
            <ArrowLeft className="h-4 w-4" /> Ir a la Revista Le Radial
          </Link>
        </div>
      </div>
    );
  }

  return <RevistaArticleView article={article} />;
}
