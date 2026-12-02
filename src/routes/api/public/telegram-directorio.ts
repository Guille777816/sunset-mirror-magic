import { createFileRoute } from "@tanstack/react-router";
import {
  chatWithLeRadialDirectorio,
  fetchLeRadialCuratedCatalog,
  generateLeRadialWeeklyPlan,
} from "@/lib/directorio/engine.server";
import { publishPostToMeta } from "@/lib/directorio/meta-publisher.server";
import {
  loadLeRadialDirectorioStateServer,
  saveLeRadialDirectorioStateServer,
} from "@/lib/directorio/storage.server";
import {
  answerTelegramCallback,
  buildWeeklyInlineKeyboard,
  formatWeeklySummaryHtml,
  sendTelegramMessage,
  sendTelegramPhoto,
} from "@/lib/directorio/telegram.server";

function getTodayDateArt(): string {
  const art = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return art.toISOString().slice(0, 10);
}

async function handleTelegramUpdate(request: Request): Promise<Response> {
  const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
  if (expectedSecret) {
    const headerSecret = request.headers.get("x-telegram-bot-api-secret-token") || "";
    if (headerSecret !== expectedSecret) {
      return new Response("unauthorized", { status: 401 });
    }
  }

  let update: any;
  try {
    update = await request.json();
  } catch {
    return new Response("ok", { status: 200 });
  }

  const callbackQuery = update?.callback_query;
  const message = update?.message || callbackQuery?.message;
  const chatId = message?.chat?.id;
  if (!chatId) return new Response("ok", { status: 200 });

  const state = await loadLeRadialDirectorioStateServer();
  const allowedIds = (
    process.env.TELEGRAM_ALLOWED_CHAT_IDS ||
    state.settings.allowedTelegramChatIds.join(",")
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const chatIdStr = String(chatId);
  const incomingText = String(update?.message?.text || "").trim();

  if (incomingText === "/start" || incomingText === "/id") {
    await sendTelegramMessage({
      chatId,
      text: [
        "🛞 <b>¡Hola! Soy Martín, Director Comercial del Directorio de Le Radial (8 Agentes · 100% Sin Cámara).</b>",
        "",
        `Tu Chat ID es: <code>${chatIdStr}</code>`,
        "",
        "Comandos rápidos:",
        "• /semana — Armar los 7 días con tus 7.811 cubiertas reales",
        "• /hoy — Ver la publicación lista de hoy (foto + texto + hashtags)",
        "• O escribime cualquier pedido (ej: <i>«Cambiá el martes por 265/65R17 para Hilux»</i>).",
      ].join("\n"),
      replyMarkup: buildWeeklyInlineKeyboard(),
    });
    return new Response("ok", { status: 200 });
  }

  if (allowedIds.length > 0 && !allowedIds.includes(chatIdStr)) {
    await sendTelegramMessage({
      chatId,
      text: `Acceso privado de Le Radial. Agregá tu Chat ID (<code>${chatIdStr}</code>) en Piloto Auto para autorizarte.`,
    });
    return new Response("ok", { status: 200 });
  }

  try {
    if (callbackQuery) {
      const action = String(callbackQuery.data || "");
      if (action === "approve_all") {
        const nowIso = new Date().toISOString();
        const nextPosts = state.posts.map((p) =>
          p.status === "published" ? p : { ...p, status: "approved" as const, updatedAt: nowIso },
        );
        await saveLeRadialDirectorioStateServer({ ...state, posts: nextPosts, updatedAt: nowIso });
        await answerTelegramCallback({ callbackQueryId: callbackQuery.id, text: "✅ ¡Semana aprobada!" });
        await sendTelegramMessage({
          chatId,
          text: "✅ <b>¡Semana de Le Radial aprobada!</b> Los 7 días quedaron listos para salir automáticamente.",
        });
        return new Response("ok", { status: 200 });
      }

      if (action === "show_today") {
        await answerTelegramCallback({ callbackQueryId: callbackQuery.id, text: "Buscando post de hoy..." });
        const today = getTodayDateArt();
        const post = state.posts.find((p) => p.scheduledDate === today) || state.posts[0];
        if (!post) {
          await sendTelegramMessage({ chatId, text: "No hay semana armada todavía. Escribí /semana." });
        } else {
          const fullText = `${post.caption}\n\n${post.hashtags.join(" ")}`;
          const rawImg = post.posterImageUrl || post.productImageUrl || "";
          const photo = rawImg.startsWith("/") ? `https://leradial.com.ar${rawImg}` : rawImg;
          if (photo) {
            await sendTelegramPhoto({ chatId, photoUrl: photo, caption: fullText.slice(0, 990) });
          } else {
            await sendTelegramMessage({ chatId, text: fullText });
          }
        }
        return new Response("ok", { status: 200 });
      }

      if (action === "regen_week") {
        await answerTelegramCallback({ callbackQueryId: callbackQuery.id, text: "Regenerando semana..." });
        const catalog = await fetchLeRadialCuratedCatalog();
        const { posts, ceoSummary } = await generateLeRadialWeeklyPlan({
          products: catalog.products,
          settings: state.settings,
        });
        await saveLeRadialDirectorioStateServer({ ...state, posts, updatedAt: new Date().toISOString() });
        await sendTelegramMessage({
          chatId,
          text: `${ceoSummary}\n\n${formatWeeklySummaryHtml(posts)}`,
          replyMarkup: buildWeeklyInlineKeyboard(),
        });
        return new Response("ok", { status: 200 });
      }

      if (action === "publish_today") {
        await answerTelegramCallback({ callbackQueryId: callbackQuery.id, text: "Publicando en IG + FB..." });
        const today = getTodayDateArt();
        const post = state.posts.find((p) => p.scheduledDate === today) || state.posts[0];
        if (!post) {
          await sendTelegramMessage({ chatId, text: "No hay post armado para hoy. Usá /semana." });
          return new Response("ok", { status: 200 });
        }
        const rawImg = post.posterImageUrl || post.productImageUrl || "";
        const img = rawImg.startsWith("/") ? `https://leradial.com.ar${rawImg}` : rawImg;
        const res = await publishPostToMeta({
          imageUrl: img,
          caption: `${post.caption}\n\n${post.hashtags.join(" ")}`,
        });
        if (res.facebookPostId || res.instagramPostId) {
          const nowIso = new Date().toISOString();
          const nextPosts = state.posts.map((p) =>
            p.id === post.id
              ? {
                  ...p,
                  status: "published" as const,
                  publishedAt: nowIso,
                  facebookPostId: res.facebookPostId,
                  instagramPostId: res.instagramPostId,
                }
              : p,
          );
          await saveLeRadialDirectorioStateServer({ ...state, posts: nextPosts, updatedAt: nowIso });
          await sendTelegramMessage({
            chatId,
            text: `🚀 <b>¡Publicado ${post.dayName}!</b>\n${res.instagramPostId ? "• Instagram ✅\n" : ""}${res.facebookPostId ? "• Facebook ✅" : ""}`,
          });
        } else {
          await sendTelegramMessage({
            chatId,
            text: `⚠️ Todavía falta conectar Meta API: ${res.errors.join(" | ")}\n\nAcá tenés el texto listo:\n\n${post.caption}\n\n${post.hashtags.join(" ")}`,
          });
        }
        return new Response("ok", { status: 200 });
      }
    }

    if (incomingText === "/hoy") {
      const today = getTodayDateArt();
      const post = state.posts.find((p) => p.scheduledDate === today) || state.posts[0];
      if (!post) {
        await sendTelegramMessage({ chatId, text: "Todavía no hay semana armada. Escribí /semana." });
      } else {
        const fullText = `${post.caption}\n\n${post.hashtags.join(" ")}`;
        const rawImg = post.posterImageUrl || post.productImageUrl || "";
        const photo = rawImg.startsWith("/") ? `https://leradial.com.ar${rawImg}` : rawImg;
        if (photo) {
          await sendTelegramPhoto({ chatId, photoUrl: photo, caption: fullText.slice(0, 990) });
        } else {
          await sendTelegramMessage({ chatId, text: fullText });
        }
      }
      return new Response("ok", { status: 200 });
    }

    if (incomingText === "/semana") {
      const catalog = await fetchLeRadialCuratedCatalog();
      const { posts, ceoSummary } = await generateLeRadialWeeklyPlan({
        products: catalog.products,
        settings: state.settings,
      });
      await saveLeRadialDirectorioStateServer({ ...state, posts, updatedAt: new Date().toISOString() });
      await sendTelegramMessage({
        chatId,
        text: `${ceoSummary}\n\n${formatWeeklySummaryHtml(posts)}`,
        replyMarkup: buildWeeklyInlineKeyboard(),
      });
      return new Response("ok", { status: 200 });
    }

    if (incomingText) {
      const catalog = await fetchLeRadialCuratedCatalog(incomingText);
      const res = await chatWithLeRadialDirectorio({
        userMessage: incomingText,
        history: state.messages,
        currentPosts: state.posts,
        products: catalog.products,
        settings: state.settings,
      });
      const nowIso = new Date().toISOString();
      await saveLeRadialDirectorioStateServer({
        ...state,
        updatedAt: nowIso,
        posts: res.posts,
        messages: [
          ...state.messages,
          { id: `tg-u-${Date.now()}`, role: "user", content: incomingText, createdAt: nowIso, channel: "telegram" },
          {
            id: `tg-a-${Date.now() + 1}`,
            role: "assistant",
            agentId: "ceo",
            agentName: "Martín · Director Comercial (CEO)",
            content: res.reply,
            createdAt: nowIso,
            channel: "telegram",
            updatedPostIds: res.updatedPostIds,
          },
        ].slice(-40),
      });

      const showSummary = res.updatedPostIds.length >= 4;
      await sendTelegramMessage({
        chatId,
        text: showSummary ? `${res.reply}\n\n${formatWeeklySummaryHtml(res.posts)}` : res.reply,
        replyMarkup: buildWeeklyInlineKeyboard(),
      });
    }
  } catch (e: any) {
    await sendTelegramMessage({
      chatId,
      text: `⚠️ Error temporal en el Directorio Le Radial: ${e?.message || "Error interno"}.`,
    });
  }

  return new Response("ok", { status: 200 });
}

export const Route = createFileRoute("/api/public/telegram-directorio")({
  server: {
    handlers: {
      GET: async () => Response.json({ ok: true, service: "leradial-telegram-directorio" }),
      POST: async ({ request }) => handleTelegramUpdate(request),
    },
  },
});
