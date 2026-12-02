import type { DirectorioPost } from "./types";

const TG_BASE = "https://api.telegram.org";

export async function sendTelegramMessage(params: {
  chatId: string | number;
  text: string;
  replyMarkup?: unknown;
  token?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const token = (params.token || process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!token) return { ok: false, error: "Falta TELEGRAM_BOT_TOKEN" };

  try {
    const res = await fetch(`${TG_BASE}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.text.slice(0, 4000),
        parse_mode: "HTML",
        disable_web_page_preview: true,
        ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
      }),
    });
    const json = (await res.json()) as any;
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Error conectando con Telegram" };
  }
}

export async function sendTelegramPhoto(params: {
  chatId: string | number;
  photoUrl: string;
  caption: string;
  replyMarkup?: unknown;
  token?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const token = (params.token || process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!token) return { ok: false, error: "Falta TELEGRAM_BOT_TOKEN" };

  try {
    const res = await fetch(`${TG_BASE}/bot${token}/sendPhoto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId,
        photo: params.photoUrl,
        caption: params.caption.slice(0, 1000),
        ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
      }),
    });
    const json = (await res.json()) as any;
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Error enviando foto a Telegram" };
  }
}

export async function answerTelegramCallback(params: {
  callbackQueryId: string;
  text: string;
  token?: string | null;
}) {
  const token = (params.token || process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!token) return;
  await fetch(`${TG_BASE}/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: params.callbackQueryId,
      text: params.text.slice(0, 180),
    }),
  }).catch(() => {});
}

export async function setTelegramWebhook(params: {
  webhookUrl: string;
  secretToken?: string | null;
  token?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const token = (params.token || process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!token) return { ok: false, error: "Falta TELEGRAM_BOT_TOKEN" };

  try {
    const res = await fetch(`${TG_BASE}/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: params.webhookUrl,
        ...(params.secretToken ? { secret_token: params.secretToken } : {}),
      }),
    });
    const json = (await res.json()) as any;
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Error registrando webhook" };
  }
}

function escTg(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function formatWeeklySummaryHtml(posts: DirectorioPost[]): string {
  const icon = (s: DirectorioPost["status"]) =>
    s === "published" ? "🚀" : s === "approved" ? "✅" : s === "error" ? "⚠️" : "📝";

  const lines = [
    "🛞 <b>Directorio Le Radial · Plan Semanal</b>",
    "",
    ...posts.map((p) => {
      const transf = p.productPriceArs
        ? ` ($${Math.round(p.productPriceArs * 0.85).toLocaleString("es-AR")} transf.)`
        : "";
      return `${icon(p.status)} <b>${escTg(p.dayName)} (${escTg(p.scheduledDate)} · ${escTg(p.scheduledTime)})</b>\n   <i>${escTg(p.format.toUpperCase())}</i> — ${escTg(p.headline)}\n   ${escTg(p.productName)}${transf}`;
    }),
    "",
    "Tocá un botón o escribime cambios (ej: <i>«Cambiá el martes por 265/65R17 para Hilux»</i>).",
  ];
  return lines.join("\n");
}

export function buildWeeklyInlineKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "✅ Aprobar toda la semana", callback_data: "approve_all" },
        { text: "📅 Ver post de hoy", callback_data: "show_today" },
      ],
      [
        { text: "🔄 Regenerar semana", callback_data: "regen_week" },
        { text: "🚀 Publicar hoy ahora", callback_data: "publish_today" },
      ],
    ],
  };
}
