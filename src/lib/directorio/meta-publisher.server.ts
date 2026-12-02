export interface MetaPublishParams {
  imageUrl: string;
  caption: string;
  pageId?: string | null;
  igAccountId?: string | null;
  accessToken?: string | null;
}

export interface MetaPublishResult {
  facebookPostId: string | null;
  instagramPostId: string | null;
  errors: string[];
}

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

export async function publishPostToMeta(params: MetaPublishParams): Promise<MetaPublishResult> {
  const token = (params.accessToken || process.env.META_ACCESS_TOKEN || "").trim();
  const pageId = (params.pageId || process.env.META_PAGE_ID || "").trim();
  const igAccountId = (params.igAccountId || process.env.META_IG_ACCOUNT_ID || "").trim();

  if (!token) {
    return {
      facebookPostId: null,
      instagramPostId: null,
      errors: ["Falta META_ACCESS_TOKEN (configuralo en Piloto Auto o en Cloudflare Secrets)."],
    };
  }
  if (!params.imageUrl || !/^https?:\/\//i.test(params.imageUrl)) {
    return {
      facebookPostId: null,
      instagramPostId: null,
      errors: ["La publicación requiere una URL pública HTTPS de imagen para IG/FB."],
    };
  }

  let facebookPostId: string | null = null;
  let instagramPostId: string | null = null;
  const errors: string[] = [];

  if (pageId) {
    try {
      const fbBody = new URLSearchParams({
        url: params.imageUrl,
        message: params.caption,
        access_token: token,
      });
      const fbRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(pageId)}/photos`, {
        method: "POST",
        body: fbBody,
      });
      const fbJson = (await fbRes.json()) as any;
      if (!fbRes.ok || fbJson?.error) {
        errors.push(`Facebook: ${fbJson?.error?.message || `HTTP ${fbRes.status}`}`);
      } else {
        facebookPostId = String(fbJson.post_id || fbJson.id || "");
      }
    } catch (e: any) {
      errors.push(`Facebook: ${e?.message || "Error de red"}`);
    }
  }

  if (igAccountId) {
    try {
      const createBody = new URLSearchParams({
        image_url: params.imageUrl,
        caption: params.caption,
        access_token: token,
      });
      const createRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(igAccountId)}/media`, {
        method: "POST",
        body: createBody,
      });
      const createJson = (await createRes.json()) as any;
      if (!createRes.ok || !createJson?.id) {
        errors.push(`Instagram (media): ${createJson?.error?.message || `HTTP ${createRes.status}`}`);
      } else {
        await new Promise((r) => setTimeout(r, 2500));
        const pubBody = new URLSearchParams({
          creation_id: String(createJson.id),
          access_token: token,
        });
        const pubRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(igAccountId)}/media_publish`, {
          method: "POST",
          body: pubBody,
        });
        const pubJson = (await pubRes.json()) as any;
        if (!pubRes.ok || !pubJson?.id) {
          errors.push(`Instagram (publish): ${pubJson?.error?.message || `HTTP ${pubRes.status}`}`);
        } else {
          instagramPostId = String(pubJson.id);
        }
      }
    } catch (e: any) {
      errors.push(`Instagram: ${e?.message || "Error de red"}`);
    }
  }

  if (!pageId && !igAccountId) {
    errors.push("Configurá META_PAGE_ID y/o META_IG_ACCOUNT_ID para publicar automáticamente.");
  }

  return { facebookPostId, instagramPostId, errors };
}

export async function verifyMetaConnection(params?: {
  pageId?: string | null;
  igAccountId?: string | null;
  accessToken?: string | null;
}): Promise<{ ok: boolean; pageName?: string; igUsername?: string; error?: string }> {
  const token = (params?.accessToken || process.env.META_ACCESS_TOKEN || "").trim();
  const pageId = (params?.pageId || process.env.META_PAGE_ID || "").trim();
  const igAccountId = (params?.igAccountId || process.env.META_IG_ACCOUNT_ID || "").trim();

  if (!token) return { ok: false, error: "Falta META_ACCESS_TOKEN" };

  try {
    let pageName: string | undefined;
    let igUsername: string | undefined;

    if (pageId) {
      const r = await fetch(`${GRAPH_BASE}/${encodeURIComponent(pageId)}?fields=name&access_token=${encodeURIComponent(token)}`);
      const j = (await r.json()) as any;
      if (!r.ok || j?.error) return { ok: false, error: `Facebook: ${j?.error?.message || r.status}` };
      pageName = j.name;
    }
    if (igAccountId) {
      const r = await fetch(`${GRAPH_BASE}/${encodeURIComponent(igAccountId)}?fields=username&access_token=${encodeURIComponent(token)}`);
      const j = (await r.json()) as any;
      if (!r.ok || j?.error) return { ok: false, error: `Instagram: ${j?.error?.message || r.status}` };
      igUsername = j.username;
    }
    return { ok: true, pageName, igUsername };
  } catch (e: any) {
    return { ok: false, error: e?.message || "No se pudo conectar con Meta Graph API" };
  }
}
