import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export const Route = createFileRoute("/api/public/product-img/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const id = String(params.id || "").trim();
        if (!UUID_RE.test(id)) {
          return new Response("Not found", { status: 404 });
        }

        const { data, error } = await supabase
          .from("products")
          .select("image_url")
          .eq("id", id)
          .maybeSingle();

        if (error || !data?.image_url) {
          return new Response("Not found", { status: 404 });
        }

        const raw = String(data.image_url).trim();
        if (raw.startsWith("data:")) {
          const commaIdx = raw.indexOf(",");
          if (commaIdx === -1) return new Response("Invalid image", { status: 404 });
          const header = raw.slice(5, commaIdx);
          const mime = header.split(";")[0] || "image/webp";
          const b64 = raw.slice(commaIdx + 1);
          try {
            const bytes = decodeBase64ToBytes(b64);
            return new Response(bytes as unknown as BodyInit, {
              status: 200,
              headers: {
                "Content-Type": mime,
                "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
                "Cross-Origin-Resource-Policy": "cross-origin",
              },
            });
          } catch {
            return new Response("Invalid base64 image", { status: 500 });
          }
        }

        if (raw.startsWith("http://") || raw.startsWith("https://")) {
          return Response.redirect(raw, 302);
        }

        return new Response("Not found", { status: 404 });
      },
    },
  },
});
