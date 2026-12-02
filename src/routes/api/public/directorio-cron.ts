import { createFileRoute } from "@tanstack/react-router";
import {
  fetchLeRadialCuratedCatalog,
  generateLeRadialWeeklyPlan,
} from "@/lib/directorio/engine.server";
import { publishPostToMeta } from "@/lib/directorio/meta-publisher.server";
import {
  loadLeRadialDirectorioStateServer,
  saveLeRadialDirectorioStateServer,
} from "@/lib/directorio/storage.server";
import {
  buildWeeklyInlineKeyboard,
  formatWeeklySummaryHtml,
  sendTelegramMessage,
} from "@/lib/directorio/telegram.server";

function getTodayDateArt(): string {
  const art = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return art.toISOString().slice(0, 10);
}

async function handleCron(request: Request): Promise<Response> {
  const secret = (process.env.CRON_SECRET || "").trim();
  const url = new URL(request.url);
  const provided =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    url.searchParams.get("secret") ||
    "";

  if (!secret || provided !== secret) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const action = (url.searchParams.get("action") || "publish").toLowerCase();
  const state = await loadLeRadialDirectorioStateServer();
  if (!state.settings.autopilotEnabled) {
    return Response.json({ ok: true, skipped: "autopilot_disabled" });
  }

  const notifyIds = (
    process.env.TELEGRAM_ALLOWED_CHAT_IDS ||
    state.settings.allowedTelegramChatIds.join(",")
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (action === "weekly") {
    const catalog = await fetchLeRadialCuratedCatalog();
    const { posts, ceoSummary, usedAi } = await generateLeRadialWeeklyPlan({
      products: catalog.products,
      settings: state.settings,
    });
    const nowIso = new Date().toISOString();
    const saveRes = await saveLeRadialDirectorioStateServer({
      ...state,
      updatedAt: nowIso,
      settings: { ...state.settings, lastWeeklyRunAt: nowIso },
      posts,
    });

    for (const chatId of notifyIds) {
      await sendTelegramMessage({
        chatId,
        text: `☀️ <b>¡Semana de Le Radial armada!</b>\n\n${ceoSummary}\n\n${formatWeeklySummaryHtml(posts)}`,
        replyMarkup: buildWeeklyInlineKeyboard(),
      });
    }

    return Response.json({
      ok: true,
      action: "weekly",
      usedAi,
      postsCount: posts.length,
      persisted: saveRes.saved,
    });
  }

  const today = getTodayDateArt();
  const duePost = state.posts.find(
    (p) =>
      p.scheduledDate === today &&
      (p.status === "approved" || (state.settings.autoApproveOnSunday && p.status === "draft")),
  );

  if (!duePost) {
    return Response.json({ ok: true, action: "publish", skipped: "no_approved_post_for_today", today });
  }

  const rawImg = duePost.posterImageUrl || duePost.productImageUrl || "";
  const imageUrl = rawImg.startsWith("/") ? `https://leradial.com.ar${rawImg}` : rawImg;
  const fullCaption = `${duePost.caption}\n\n${duePost.hashtags.join(" ")}`.trim();
  const pubRes = await publishPostToMeta({ imageUrl, caption: fullCaption });

  const nowIso = new Date().toISOString();
  const succeeded = Boolean(pubRes.facebookPostId || pubRes.instagramPostId);
  const nextPosts = state.posts.map((p) =>
    p.id === duePost.id
      ? {
          ...p,
          status: succeeded ? ("published" as const) : ("error" as const),
          publishedAt: succeeded ? nowIso : p.publishedAt,
          facebookPostId: pubRes.facebookPostId,
          instagramPostId: pubRes.instagramPostId,
          errorMessage: pubRes.errors.length ? pubRes.errors.join(" | ") : null,
          updatedAt: nowIso,
        }
      : p,
  );
  await saveLeRadialDirectorioStateServer({ ...state, posts: nextPosts, updatedAt: nowIso });

  for (const chatId of notifyIds) {
    await sendTelegramMessage({
      chatId,
      text: succeeded
        ? `🚀 <b>Le Radial · Publicación automática de ${duePost.dayName}</b>\n• ${duePost.productName}\n• ${pubRes.instagramPostId ? "Instagram ✅" : ""} ${pubRes.facebookPostId ? "Facebook ✅" : ""}`
        : `⚠️ <b>No se pudo auto-publicar ${duePost.dayName}</b>\nMotivo: ${pubRes.errors.join(" | ")}`,
    });
  }

  return Response.json({
    ok: succeeded,
    action: "publish",
    postId: duePost.id,
    facebookPostId: pubRes.facebookPostId,
    instagramPostId: pubRes.instagramPostId,
    errors: pubRes.errors,
  });
}

export const Route = createFileRoute("/api/public/directorio-cron")({
  server: {
    handlers: {
      GET: async ({ request }) => handleCron(request),
      POST: async ({ request }) => handleCron(request),
    },
  },
});
