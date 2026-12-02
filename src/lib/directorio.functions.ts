import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  chatWithLeRadialDirectorio,
  fetchLeRadialCuratedCatalog,
  generateLeRadialWeeklyPlan,
} from "@/lib/directorio/engine.server";
import { publishPostToMeta, verifyMetaConnection } from "@/lib/directorio/meta-publisher.server";
import {
  loadLeRadialDirectorioStateServer,
  saveLeRadialDirectorioStateServer,
} from "@/lib/directorio/storage.server";
import {
  buildWeeklyInlineKeyboard,
  formatWeeklySummaryHtml,
  sendTelegramMessage,
  setTelegramWebhook,
} from "@/lib/directorio/telegram.server";
import type { DirectorioEnvStatus, DirectorioPost, DirectorioState } from "@/lib/directorio/types";

export const getDirectorioBootstrap = createServerFn({ method: "GET" }).handler(async () => {
  const [catalog, state] = await Promise.all([
    fetchLeRadialCuratedCatalog(),
    loadLeRadialDirectorioStateServer(),
  ]);

  const envStatus: DirectorioEnvStatus = {
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasTelegramToken: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    hasMetaConfig: Boolean(
      process.env.META_ACCESS_TOKEN?.trim() &&
        (process.env.META_PAGE_ID?.trim() || process.env.META_IG_ACCOUNT_ID?.trim()),
    ),
    hasCronSecret: Boolean(process.env.CRON_SECRET?.trim()),
    hasAccessPin: Boolean(process.env.DIRECTORIO_ACCESS_CODE?.trim()),
  };

  return {
    envStatus,
    products: catalog.products,
    totalCatalogCount: catalog.totalCatalogCount,
    state,
  };
});

export const verifyDirectorioPin = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ pin: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const expected = (process.env.DIRECTORIO_ACCESS_CODE || "").trim();
    if (!expected) {
      return {
        ok: false,
        error: "Iniciá sesión con tu email y contraseña de administrador de Le Radial.",
      };
    }
    const provided = data.pin.trim();
    if (provided.length !== expected.length) return { ok: false, error: "Clave incorrecta." };
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
    }
    return diff === 0 ? { ok: true } : { ok: false, error: "Clave incorrecta." };
  });

export const generateDirectorioWeekFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        instruction: z.string().max(1000).optional(),
        state: z.any(),
        geminiApiKeyOverride: z.string().max(260).optional(),
        userAccessToken: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const catalog = await fetchLeRadialCuratedCatalog(data.instruction);
    const currentState = data.state as DirectorioState;
    const { posts, ceoSummary, usedAi } = await generateLeRadialWeeklyPlan({
      instruction: data.instruction,
      products: catalog.products,
      settings: currentState.settings,
      apiKey: data.geminiApiKeyOverride || null,
    });

    const nowIso = new Date().toISOString();
    const nextState: DirectorioState = {
      ...currentState,
      updatedAt: nowIso,
      settings: {
        ...currentState.settings,
        lastWeeklyRunAt: nowIso,
      },
      posts,
      messages: [
        ...currentState.messages,
        ...(data.instruction
          ? [
              {
                id: `u-${Date.now()}`,
                role: "user" as const,
                content: data.instruction,
                createdAt: nowIso,
                channel: "web" as const,
              },
            ]
          : []),
        {
          id: `a-${Date.now() + 1}`,
          role: "assistant" as const,
          agentId: "ceo" as const,
          agentName: "Martín · Director Comercial (CEO)",
          content: ceoSummary,
          createdAt: nowIso,
          channel: "web" as const,
          updatedPostIds: posts.map((p) => p.id),
        },
      ].slice(-40),
    };

    const persist = await saveLeRadialDirectorioStateServer(nextState, data.userAccessToken);
    return { state: nextState, usedAi, persisted: persist.saved, persistError: persist.error };
  });

export const chatDirectorioFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        message: z.string().min(1).max(2000),
        state: z.any(),
        geminiApiKeyOverride: z.string().max(260).optional(),
        userAccessToken: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const catalog = await fetchLeRadialCuratedCatalog(data.message);
    const currentState = data.state as DirectorioState;
    const result = await chatWithLeRadialDirectorio({
      userMessage: data.message,
      history: currentState.messages || [],
      currentPosts: currentState.posts || [],
      products: catalog.products,
      settings: currentState.settings,
      apiKey: data.geminiApiKeyOverride || null,
    });

    const nowIso = new Date().toISOString();
    const nextState: DirectorioState = {
      ...currentState,
      updatedAt: nowIso,
      posts: result.posts,
      messages: [
        ...currentState.messages,
        {
          id: `u-${Date.now()}`,
          role: "user" as const,
          content: data.message,
          createdAt: nowIso,
          channel: "web" as const,
        },
        {
          id: `a-${Date.now() + 1}`,
          role: "assistant" as const,
          agentId: "ceo" as const,
          agentName: "Martín · Director Comercial (CEO)",
          content: result.reply,
          createdAt: nowIso,
          channel: "web" as const,
          updatedPostIds: result.updatedPostIds,
        },
      ].slice(-40),
    };

    const persist = await saveLeRadialDirectorioStateServer(nextState, data.userAccessToken);
    return { state: nextState, usedAi: result.usedAi, persisted: persist.saved, persistError: persist.error };
  });

export const saveDirectorioStateFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ state: z.any(), userAccessToken: z.string().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    return saveLeRadialDirectorioStateServer(data.state as DirectorioState, data.userAccessToken);
  });

export const publishDirectorioPostFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        post: z.any(),
        metaAccessTokenOverride: z.string().optional(),
        metaPageIdOverride: z.string().optional(),
        metaIgIdOverride: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const post = data.post as DirectorioPost;
    const rawImg = post.posterImageUrl || post.productImageUrl || "";
    const imageUrl = rawImg.startsWith("/") ? `https://leradial.com.ar${rawImg}` : rawImg;
    const fullCaption = `${post.caption}\n\n${(post.hashtags || []).join(" ")}`.trim();

    return publishPostToMeta({
      imageUrl,
      caption: fullCaption,
      accessToken: data.metaAccessTokenOverride || null,
      pageId: data.metaPageIdOverride || null,
      igAccountId: data.metaIgIdOverride || null,
    });
  });

export const testMetaConnectionFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        metaAccessTokenOverride: z.string().optional(),
        metaPageIdOverride: z.string().optional(),
        metaIgIdOverride: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    return verifyMetaConnection({
      accessToken: data.metaAccessTokenOverride || null,
      pageId: data.metaPageIdOverride || null,
      igAccountId: data.metaIgIdOverride || null,
    });
  });

export const registerTelegramWebhookFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        origin: z.string().url(),
        telegramTokenOverride: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const webhookUrl = `${data.origin.replace(/\/$/, "")}/api/public/telegram-directorio`;
    return setTelegramWebhook({
      webhookUrl,
      secretToken: process.env.TELEGRAM_WEBHOOK_SECRET || undefined,
      token: data.telegramTokenOverride || null,
    });
  });

export const sendWeekToTelegramFn = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        chatId: z.string().min(1),
        posts: z.any(),
        telegramTokenOverride: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    return sendTelegramMessage({
      chatId: data.chatId.trim(),
      text: formatWeeklySummaryHtml((data.posts || []) as DirectorioPost[]),
      replyMarkup: buildWeeklyInlineKeyboard(),
      token: data.telegramTokenOverride || null,
    });
  });
