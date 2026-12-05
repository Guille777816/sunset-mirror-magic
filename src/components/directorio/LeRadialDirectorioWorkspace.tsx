import React, { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Hash,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Palette,
  RefreshCw,
  Rocket,
  Send,
  Settings,
  Sparkles,
  Tag,
  Users,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  chatDirectorioFn,
  generateDirectorioWeekFn,
  getDirectorioBootstrap,
  publishDirectorioPostFn,
  registerTelegramWebhookFn,
  saveDirectorioStateFn,
  sendWeekToTelegramFn,
  testMetaConnectionFn,
} from "@/lib/directorio.functions";
import { LE_RADIAL_AGENTS } from "@/lib/directorio/brand-profile";
import {
  DIRECTORIO_VEHICLE_PRESETS,
  normalizeLeRadialTheme,
  renderLeRadialPosterDataUrl,
  resolveSmartPostVehicle,
} from "@/lib/directorio/poster-canvas";
import type {
  DirectorioCatalogItem,
  DirectorioEnvStatus,
  DirectorioPost,
  DirectorioState,
} from "@/lib/directorio/types";

const LOCAL_STATE_KEY = "lr_directorio_state_v1";
const LOCAL_KEYS_STORAGE = "lr_directorio_local_keys_v1";

interface LocalOverrideKeys {
  geminiKey: string;
  telegramToken: string;
  telegramChatId: string;
  metaToken: string;
  metaPageId: string;
  metaIgId: string;
}

const EMPTY_KEYS: LocalOverrideKeys = {
  geminiKey: "",
  telegramToken: "",
  telegramChatId: "",
  metaToken: "",
  metaPageId: "",
  metaIgId: "",
};

const QUICK_PROMPTS = [
  {
    label: "✨ Armar toda la semana",
    text: "Armá los 7 días completos de Le Radial con productos reales en stock (autos, 4x4, SUV, camiones, agro y consejo Doc Le Radial), precios con 15% OFF transferencia, 6 cuotas fijas, placas, hashtags y guiones sin salir en cámara.",
  },
  {
    label: "🎬 Reel SIN salir en cámara",
    text: "Nico, armame un guión de Reel de 20 segundos 100% sin mostrar la cara (solo planos de cubiertas, placa con 15% OFF transferencia + 6 cuotas y Doc Le Radial) con un neumático muy buscado de nuestro catálogo.",
  },
  {
    label: "🚙 Foco Camionetas 4x4",
    text: "Cambiá el martes y el viernes por ofertas potentes de cubiertas All-Terrain y Mud-Terrain para camionetas 4x4 (Hilux, Amarok, Ranger) destacando el ahorro en juego x4 por transferencia.",
  },
  {
    label: "🚛 Flotas, Camiones y Agro",
    text: "Ajustá el jueves y sábado para impulsar venta mayorista, flotas de camiones y cubiertas agrícolas con envíos a todo el país.",
  },
  {
    label: "✅ Aprobar toda la semana",
    text: "Aprobá toda la semana para dejarla lista para publicar.",
  },
];

export function LeRadialDirectorioWorkspace({ standalone = false }: { standalone?: boolean }) {
  const bootstrapFn = useServerFn(getDirectorioBootstrap);
  const generateWeekFn = useServerFn(generateDirectorioWeekFn);
  const chatFn = useServerFn(chatDirectorioFn);
  const saveStateFn = useServerFn(saveDirectorioStateFn);
  const publishFn = useServerFn(publishDirectorioPostFn);
  const testMetaFn = useServerFn(testMetaConnectionFn);
  const registerTgFn = useServerFn(registerTelegramWebhookFn);
  const sendTgWeekFn = useServerFn(sendWeekToTelegramFn);

  const [tab, setTab] = useState<"chat" | "calendario" | "equipo" | "config">("chat");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const [envStatus, setEnvStatus] = useState<DirectorioEnvStatus>({
    hasGeminiKey: false,
    hasTelegramToken: false,
    hasMetaConfig: false,
    hasCronSecret: false,
    hasAccessPin: false,
  });
  const [products, setProducts] = useState<DirectorioCatalogItem[]>([]);
  const [totalCatalogCount, setTotalCatalogCount] = useState(7811);
  const [state, setState] = useState<DirectorioState | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [posterPreviews, setPosterPreviews] = useState<Record<string, string>>({});
  const [renderingPosterId, setRenderingPosterId] = useState<string | null>(null);
  const [localKeys, setLocalKeys] = useState<LocalOverrideKeys>(EMPTY_KEYS);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAccessToken(data.session?.access_token || null);
    });
    try {
      const raw = localStorage.getItem(LOCAL_KEYS_STORAGE);
      if (raw) setLocalKeys({ ...EMPTY_KEYS, ...JSON.parse(raw) });
    } catch {}
  }, []);

  const updateLocalKeys = (patch: Partial<LocalOverrideKeys>) => {
    setLocalKeys((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(LOCAL_KEYS_STORAGE, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await bootstrapFn();
        if (!active) return;
        setEnvStatus(res.envStatus);
        setProducts(res.products || []);
        setTotalCatalogCount(res.totalCatalogCount || 7811);

        let merged = res.state as DirectorioState;
        try {
          const localRaw = localStorage.getItem(LOCAL_STATE_KEY);
          if (localRaw) {
            const localParsed = JSON.parse(localRaw) as DirectorioState;
            if (
              localParsed?.posts?.length > 0 &&
              (!merged.posts?.length ||
                new Date(localParsed.updatedAt).getTime() > new Date(merged.updatedAt).getTime())
            ) {
              merged = localParsed;
            }
          }
        } catch {}

        setState(merged);
        if (merged.posts?.[0]) setSelectedPostId(merged.posts[0].id);
      } catch (e: any) {
        toast.error(e?.message || "No se pudo cargar el Directorio de Le Radial.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [bootstrapFn]);

  useEffect(() => {
    if (tab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [state?.messages?.length, tab]);

  const persistLocalAndRemote = async (nextState: DirectorioState, silent = true) => {
    setState(nextState);
    try {
      localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(nextState));
    } catch {}
    try {
      const res = await saveStateFn({
        data: { state: nextState, userAccessToken: accessToken || undefined },
      });
      if (!silent && res.saved) toast.success("Cambios guardados en la nube.");
    } catch {}
  };

  const selectedPost = useMemo(() => {
    if (!state?.posts?.length) return null;
    return state.posts.find((p) => p.id === selectedPostId) || state.posts[0];
  }, [state?.posts, selectedPostId]);

  useEffect(() => {
    if (tab !== "calendario" || !selectedPost) return;
    let cancelled = false;
    (async () => {
      setRenderingPosterId(selectedPost.id);
      try {
        const { dataUrl } = await renderLeRadialPosterDataUrl(selectedPost);
        if (!cancelled) {
          setPosterPreviews((prev) => ({ ...prev, [selectedPost.id]: dataUrl }));
        }
      } catch {
      } finally {
        if (!cancelled) setRenderingPosterId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    tab,
    selectedPost?.id,
    selectedPost?.headline,
    selectedPost?.subheadline,
    selectedPost?.badgeText,
    selectedPost?.posterTheme,
    selectedPost?.format,
    selectedPost?.productImageUrl,
    selectedPost?.vehicleImageUrl,
    selectedPost?.productPriceArs,
  ]);

  const handleGenerateWeek = async (instruction?: string) => {
    if (!state || busy) return;
    setBusy(true);
    try {
      const res = await generateWeekFn({
        data: {
          instruction:
            instruction ||
            "Armá los 7 días de Le Radial con cubiertas reales en stock, 15% OFF transferencia, 6 cuotas y guiones sin salir en cámara.",
          state,
          geminiApiKeyOverride: localKeys.geminiKey || undefined,
          userAccessToken: accessToken || undefined,
        },
      });
      setState(res.state);
      try {
        localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(res.state));
      } catch {}
      if (res.state.posts?.[0]) setSelectedPostId(res.state.posts[0].id);
      toast.success(
        res.usedAi
          ? "¡Los 8 agentes de Le Radial armaron toda la semana con Gemini IA!"
          : "Semana armada con tus cubiertas reales (pegá tu Gemini API Key en Piloto Auto para redacción IA completa).",
      );
    } catch (e: any) {
      toast.error(e?.message || "Error generando la semana.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (customText?: string) => {
    const text = (customText ?? chatInput).trim();
    if (!text || !state || busy) return;
    setChatInput("");
    setBusy(true);
    try {
      const res = await chatFn({
        data: {
          message: text,
          state,
          geminiApiKeyOverride: localKeys.geminiKey || undefined,
          userAccessToken: accessToken || undefined,
        },
      });
      setState(res.state);
      try {
        localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(res.state));
      } catch {}
      if (res.state.posts?.length && !selectedPostId) {
        setSelectedPostId(res.state.posts[0].id);
      }
    } catch (e: any) {
      toast.error(e?.message || "No se pudo enviar el mensaje al Directorio.");
    } finally {
      setBusy(false);
    }
  };

  const updatePost = (postId: string, patch: Partial<DirectorioPost>) => {
    if (!state) return;
    const nowIso = new Date().toISOString();
    const nextState: DirectorioState = {
      ...state,
      updatedAt: nowIso,
      posts: state.posts.map((p) => (p.id === postId ? { ...p, ...patch, updatedAt: nowIso } : p)),
    };
    persistLocalAndRemote(nextState, true);
  };

  const handleApproveAll = () => {
    if (!state || !state.posts.length) return;
    const nowIso = new Date().toISOString();
    const nextState: DirectorioState = {
      ...state,
      updatedAt: nowIso,
      posts: state.posts.map((p) =>
        p.status === "published" ? p : { ...p, status: "approved", updatedAt: nowIso },
      ),
    };
    persistLocalAndRemote(nextState, false);
    toast.success("¡Los 7 días de Le Radial quedaron aprobados!");
  };

  const handleDownloadPoster = async (post: DirectorioPost, format?: "square" | "story") => {
    try {
      const { dataUrl } = await renderLeRadialPosterDataUrl(post, format);
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `le-radial-${post.dayName.toLowerCase()}-${post.scheduledDate}.jpg`;
      a.click();
      toast.success(`Placa de ${post.dayName} descargada.`);
    } catch (e: any) {
      toast.error(e?.message || "No se pudo generar la placa.");
    }
  };

  const handleCopyFullPost = async (post: DirectorioPost) => {
    const full = `${post.caption}\n\n${(post.hashtags || []).join(" ")}`.trim();
    try {
      await navigator.clipboard.writeText(full);
      toast.success("Texto + hashtags copiados al portapapeles.");
    } catch {
      toast.error("No se pudo copiar automáticamente.");
    }
  };

  const handlePublishNow = async (post: DirectorioPost) => {
    if (!state) return;
    setPublishingId(post.id);
    try {
      let publicPosterUrl = post.posterImageUrl;

      if (!publicPosterUrl && accessToken) {
        try {
          const { blob } = await renderLeRadialPosterDataUrl(post, "square");
          if (blob) {
            const path = `directorio-posters/${post.id}-${Date.now()}.jpg`;
            const { error: upErr } = await supabase.storage.from("product-images").upload(path, blob, {
              upsert: true,
              contentType: "image/jpeg",
            });
            if (!upErr) {
              const { data: pub } = supabase.storage.from("product-images").getPublicUrl(path);
              publicPosterUrl = pub?.publicUrl || null;
            }
          }
        } catch {}
      }

      const res = await publishFn({
        data: {
          post: { ...post, posterImageUrl: publicPosterUrl },
          metaAccessTokenOverride: localKeys.metaToken || undefined,
          metaPageIdOverride: localKeys.metaPageId || undefined,
          metaIgIdOverride: localKeys.metaIgId || undefined,
        },
      });

      if (res.facebookPostId || res.instagramPostId) {
        updatePost(post.id, {
          status: "published",
          posterImageUrl: publicPosterUrl,
          publishedAt: new Date().toISOString(),
          facebookPostId: res.facebookPostId,
          instagramPostId: res.instagramPostId,
          errorMessage: res.errors.length ? res.errors.join(" | ") : null,
        });
        toast.success(
          `¡Publicado ${post.dayName}! ${res.instagramPostId ? "IG ✅ " : ""}${res.facebookPostId ? "FB ✅" : ""}`,
        );
      } else {
        updatePost(post.id, {
          status: "error",
          errorMessage: res.errors.join(" | ") || "Error al publicar",
        });
        toast.error(res.errors[0] || "Falta configurar Meta API para publicar directo.");
      }
    } catch (e: any) {
      toast.error(e?.message || "Error publicando en redes.");
    } finally {
      setPublishingId(null);
    }
  };

  const approvedCount = (state?.posts || []).filter(
    (p) => p.status === "approved" || p.status === "published",
  ).length;
  const publishedCount = (state?.posts || []).filter((p) => p.status === "published").length;

  if (loading || !state) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-neutral-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#E3151A]" />
        Iniciando Directorio IA de Le Radial...
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${standalone ? "mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6" : ""}`}>
      {/* Header Showroom Banner (Luminoso) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src="/images/logo-leradial.webp"
              alt="Le Radial"
              className="h-12 w-auto max-w-[130px] rounded-xl border border-neutral-200 bg-neutral-50 object-contain p-1.5"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-neutral-900">
                  Directorio IA · Le Radial
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                  <Sparkles className="h-3 w-3" /> 8 Agentes · 100% Sin Cámara
                </span>
              </div>
              <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
                {totalCatalogCount.toLocaleString("es-AR")} cubiertas conectadas · {approvedCount}/7 días listos ·{" "}
                {publishedCount} publicados
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleGenerateWeek()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E3151A] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#c81015] disabled:opacity-50 transition"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              Armar toda la semana
            </button>
            {state.posts.length > 0 && (
              <button
                type="button"
                onClick={handleApproveAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-emerald-800 hover:bg-emerald-100 transition"
              >
                <CheckCircle2 className="h-4 w-4" /> Aprobar 7 días
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-xl bg-neutral-100 p-1 border border-neutral-200">
          {[
            { id: "chat", label: "Chat", icon: MessageSquare },
            { id: "calendario", label: `Semana (${state.posts.length})`, icon: CalendarDays },
            { id: "equipo", label: "8 Agentes", icon: Users },
            { id: "config", label: "Piloto Auto", icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs sm:text-sm font-bold transition ${
                  active
                    ? "bg-white text-[#E3151A] shadow-sm border border-neutral-200"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CHAT */}
      {tab === "chat" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_290px]">
          <div className="flex h-[68vh] min-h-[480px] flex-col rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50/50">
              {state.messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs ${
                      m.role === "user"
                        ? "bg-[#E3151A] text-white rounded-br-sm"
                        : "bg-white border border-neutral-200 text-neutral-900 rounded-bl-sm"
                    }`}
                  >
                    {m.role === "assistant" && (
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-[#E3151A]">
                        <Bot className="h-3.5 w-3.5" />
                        {m.agentName || "Martín · Director Comercial (CEO)"}
                      </div>
                    )}
                    <p className="whitespace-pre-line">{m.content}</p>
                    {m.updatedPostIds && m.updatedPostIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPostId(m.updatedPostIds![0]);
                          setTab("calendario");
                        }}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-bold text-[#E3151A] hover:bg-red-100 transition"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        Ver {m.updatedPostIds.length} día(s) en el calendario →
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-[#E3151A]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Los 8 agentes están consultando tus {totalCatalogCount.toLocaleString("es-AR")} cubiertas...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-t border-neutral-200 bg-white px-3 py-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSendChat(qp.text)}
                  className="shrink-0 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-xs font-semibold text-neutral-700 hover:border-[#E3151A] hover:text-[#E3151A] transition disabled:opacity-50"
                >
                  {qp.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex items-center gap-2 border-t border-neutral-200 bg-white p-3"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Escribile a Martín (ej: Cambiá el martes por 265/65R17 para Hilux)..."
                disabled={busy}
                className="flex-1 rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E3151A] focus:bg-white"
              />
              <button
                type="submit"
                disabled={busy || !chatInput.trim()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3151A] text-white shadow-sm hover:bg-[#c81015] disabled:opacity-40 transition"
                aria-label="Enviar"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-3">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2.5 shadow-xs">
              <h2 className="text-xs font-black uppercase tracking-wider text-neutral-500">
                Tu Directorio en línea
              </h2>
              <div className="space-y-2">
                {LE_RADIAL_AGENTS.map((a) => (
                  <div key={a.id} className="flex items-start gap-2.5 text-xs">
                    <span className="mt-1 h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className={`font-bold ${a.accent}`}>{a.name}</p>
                      <p className="text-neutral-500 leading-snug">{a.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2 text-xs shadow-xs">
              <p className="font-bold text-neutral-900">Estado de conexiones</p>
              <StatusLine ok={envStatus.hasGeminiKey || !!localKeys.geminiKey} label="Gemini IA (8 agentes)" />
              <StatusLine ok={envStatus.hasTelegramToken || !!localKeys.telegramToken} label="Bot de Telegram" />
              <StatusLine ok={envStatus.hasMetaConfig || !!localKeys.metaToken} label="Meta API (IG + FB)" />
              {!(envStatus.hasGeminiKey || localKeys.geminiKey) && (
                <button
                  type="button"
                  onClick={() => setTab("config")}
                  className="mt-2 w-full rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-bold text-[#E3151A] hover:bg-red-100"
                >
                  Pegar tu Gemini API Key →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CALENDAR & SHOWROOM POSTER STUDIO */}
      {tab === "calendario" && (
        <div className="space-y-4">
          {state.posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center space-y-3">
              <CalendarDays className="mx-auto h-10 w-10 text-[#E3151A]" />
              <h2 className="text-lg font-bold text-neutral-900">Todavía no armamos la semana de Le Radial</h2>
              <p className="text-sm text-neutral-500 max-w-md mx-auto">
                Tocá el botón para que los 8 agentes elijan cubiertas reales en stock, calculen 15% OFF transferencia + 6 cuotas y preparen los 7 días con placas luminosas.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleGenerateWeek()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#E3151A] px-5 py-2.5 text-sm font-bold text-white"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                Generar semana completa ahora
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {state.posts.map((p) => {
                  const active = selectedPost?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPostId(p.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? "border-[#E3151A] bg-red-50/70 ring-1 ring-[#E3151A]/30"
                          : "border-neutral-200 bg-white hover:border-neutral-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black uppercase text-neutral-900">{p.dayName}</span>
                        <StatusBadge status={p.status} compact />
                      </div>
                      <p className="mt-1 text-[11px] text-neutral-500">{p.scheduledDate}</p>
                      <p className="mt-1 line-clamp-1 text-xs font-semibold text-neutral-800">
                        {p.productBrand} {p.productSize || p.productModel}
                      </p>
                      <span className="mt-1 inline-block rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#E3151A]">
                        {p.format} · {p.scheduledTime}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedPost && (
                <div className="grid gap-5 lg:grid-cols-[400px_1fr] rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-xs">
                  {/* Left: Poster Preview */}
                  <div className="space-y-3">
                    <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 aspect-square flex items-center justify-center">
                      {posterPreviews[selectedPost.id] ? (
                        <img
                          src={posterPreviews[selectedPost.id]}
                          alt={selectedPost.headline}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                          <Loader2 className="h-6 w-6 animate-spin text-[#E3151A]" />
                          Renderizando placa 1080×1080...
                        </div>
                      )}
                      {renderingPosterId === selectedPost.id && (
                        <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                          Actualizando...
                        </span>
                      )}
                    </div>

                    {/* 4 Luminous Automotive Styles */}
                    <div className="flex items-center gap-1.5">
                      <Palette className="h-4 w-4 text-neutral-500 shrink-0" />
                      {(
                        [
                          { id: "showroom", label: "Showroom" },
                          { id: "vehiculo", label: "En Ruta" },
                          { id: "oferta", label: "Oferta" },
                          { id: "doc", label: "Doc" },
                        ] as const
                      ).map((th) => {
                        const isActive = normalizeLeRadialTheme(selectedPost.posterTheme) === th.id;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => updatePost(selectedPost.id, { posterTheme: th.id })}
                            className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold transition ${
                              isActive
                                ? "border-[#E3151A] bg-red-50 text-[#E3151A]"
                                : "border-neutral-200 bg-neutral-50 text-neutral-600 hover:text-neutral-900"
                            }`}
                          >
                            {th.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Selector rápido de escena de vehículo */}
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Escena de vehículo en la placa
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {DIRECTORIO_VEHICLE_PRESETS.map((vp) => {
                          const currentImg =
                            selectedPost.vehicleImageUrl === "none"
                              ? "none"
                              : resolveSmartPostVehicle(selectedPost).image;
                          const isSelected = currentImg === vp.image;
                          return (
                            <button
                              key={vp.id}
                              type="button"
                              onClick={() =>
                                updatePost(selectedPost.id, {
                                  vehicleImageUrl: vp.image,
                                  vehicleLabel: vp.tag,
                                })
                              }
                              className={`rounded-md border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                                isSelected
                                  ? "border-neutral-900 bg-neutral-900 text-white"
                                  : "border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900"
                              }`}
                            >
                              {vp.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadPoster(selectedPost, "square")}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
                      >
                        <Download className="h-3.5 w-3.5" /> Placa Feed
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPoster(selectedPost, "story")}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
                      >
                        <ImageIcon className="h-3.5 w-3.5" /> Historia 9:16
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyFullPost(selectedPost)}
                        className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#E3151A] hover:bg-red-100"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copiar texto + hashtags listos
                      </button>
                    </div>
                  </div>

                  {/* Right: Editor & Controls */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-black text-neutral-900">
                            {selectedPost.dayName} · {selectedPost.scheduledDate}
                          </h3>
                          <StatusBadge status={selectedPost.status} />
                        </div>
                        <p className="text-xs text-neutral-500">
                          {selectedPost.pillar} · <strong>{selectedPost.productName}</strong>
                          {selectedPost.productPriceArs
                            ? ` · Transf. $ ${Math.round(selectedPost.productPriceArs * 0.85).toLocaleString("es-AR")}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updatePost(selectedPost.id, {
                              status: selectedPost.status === "approved" ? "draft" : "approved",
                            })
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                            selectedPost.status === "approved"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                              : "bg-neutral-100 text-neutral-800 border border-neutral-300 hover:border-emerald-400"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {selectedPost.status === "approved" ? "Aprobado" : "Aprobar día"}
                        </button>
                        <button
                          type="button"
                          disabled={publishingId === selectedPost.id}
                          onClick={() => handlePublishNow(selectedPost)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E3151A] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#c81015] disabled:opacity-50"
                        >
                          {publishingId === selectedPost.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Rocket className="h-3.5 w-3.5" />
                          )}
                          Publicar IG + FB
                        </button>
                      </div>
                    </div>

                    {selectedPost.errorMessage && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                        {selectedPost.errorMessage}
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold uppercase text-neutral-500">
                          Titular de la placa
                        </label>
                        <input
                          type="text"
                          value={selectedPost.headline}
                          onChange={(e) => updatePost(selectedPost.id, { headline: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm font-bold text-neutral-900"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase text-neutral-500">
                          Etiqueta / Badge
                        </label>
                        <input
                          type="text"
                          value={selectedPost.badgeText}
                          onChange={(e) => updatePost(selectedPost.id, { badgeText: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="text-[11px] font-bold uppercase text-neutral-500">
                          Subtítulo de la placa
                        </label>
                        <input
                          type="text"
                          value={selectedPost.subheadline}
                          onChange={(e) => updatePost(selectedPost.id, { subheadline: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase text-neutral-500">
                          Horario (ART)
                        </label>
                        <input
                          type="time"
                          value={selectedPost.scheduledTime}
                          onChange={(e) => updatePost(selectedPost.id, { scheduledTime: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold uppercase text-neutral-500">
                        Texto de la publicación (Instagram & Facebook)
                      </label>
                      <textarea
                        rows={6}
                        value={selectedPost.caption}
                        onChange={(e) => updatePost(selectedPost.id, { caption: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-900"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="flex items-center gap-1 text-[11px] font-bold uppercase text-neutral-500">
                          <Hash className="h-3.5 w-3.5" /> Hashtags ({selectedPost.hashtags.length})
                        </label>
                        <textarea
                          rows={3}
                          value={selectedPost.hashtags.join(" ")}
                          onChange={(e) =>
                            updatePost(selectedPost.id, {
                              hashtags: e.target.value
                                .split(/\s+/)
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 p-2.5 text-xs text-[#E3151A] font-medium"
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1 text-[11px] font-bold uppercase text-neutral-500">
                          <Tag className="h-3.5 w-3.5" /> Etiquetas y Alt-Text SEO
                        </label>
                        <div className="mt-1 flex flex-wrap gap-1.5 rounded-xl border border-neutral-300 bg-neutral-50 p-2.5">
                          {selectedPost.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-[#E3151A]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                        <p className="mt-1.5 text-[11px] text-neutral-500">
                          <strong>Alt-text:</strong> {selectedPost.altText}
                        </p>
                      </div>
                    </div>

                    {selectedPost.reelScript ? (
                      <div className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-black text-fuchsia-900">
                            🎬 Guión Faceless · Nico (100% Sin Salir en Cámara)
                          </p>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(selectedPost.reelScript || "");
                                toast.success("Guión copiado.");
                              } catch {}
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300 bg-white px-2 py-1 text-[11px] font-bold text-fuchsia-800 hover:bg-fuchsia-100"
                          >
                            <Copy className="h-3 w-3" /> Copiar guión
                          </button>
                        </div>
                        <p className="whitespace-pre-line text-xs leading-relaxed text-neutral-800">
                          {selectedPost.reelScript}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setTab("chat");
                          handleSendChat(
                            `Nico, armame un guión de video corto 100% SIN SALIR EN CÁMARA para el ${selectedPost.dayName} sobre "${selectedPost.productName}" (solo planos de la cubierta, placa con 15% OFF transferencia + 6 cuotas y texto en pantalla) y guardalo en ese día.`,
                          );
                        }}
                        className="w-full rounded-xl border border-dashed border-fuchsia-300 bg-fuchsia-50/50 px-3.5 py-2.5 text-xs font-bold text-fuchsia-800 hover:bg-fuchsia-50 transition"
                      >
                        🎬 Pedirle a Nico guión 100% sin salir en cámara para esta cubierta
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: TEAM */}
      {tab === "equipo" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LE_RADIAL_AGENTS.map((a, i) => (
            <div
              key={a.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-2 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-neutral-500">
                  Agente #{i + 1}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> Activo
                </span>
              </div>
              <h3 className={`text-sm font-black ${a.accent}`}>{a.name}</h3>
              <p className="text-xs font-semibold text-neutral-900">{a.role}</p>
              <p className="text-xs text-neutral-500 leading-relaxed">{a.shortDesc}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: AUTOPILOT & CONNECTIONS */}
      {tab === "config" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 shadow-xs">
            <h2 className="text-base font-black text-neutral-900">Piloto Automático Semanal</h2>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 cursor-pointer">
              <div>
                <p className="text-sm font-bold text-neutral-900">Activar piloto automático 24/7</p>
                <p className="text-xs text-neutral-500">
                  Cada domingo arma los 7 días solos y todos los días publica los aprobados.
                </p>
              </div>
              <input
                type="checkbox"
                checked={state.settings.autopilotEnabled}
                onChange={(e) =>
                  persistLocalAndRemote(
                    { ...state, settings: { ...state.settings, autopilotEnabled: e.target.checked } },
                    false,
                  )
                }
                className="h-5 w-5 accent-[#E3151A]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 cursor-pointer">
              <div>
                <p className="text-sm font-bold text-neutral-900">Auto-aprobar sin pedir OK los domingos</p>
                <p className="text-xs text-neutral-500">
                  Si está desactivado, te manda el resumen por Telegram y espera tu toque en «Aprobar».
                </p>
              </div>
              <input
                type="checkbox"
                checked={state.settings.autoApproveOnSunday}
                onChange={(e) =>
                  persistLocalAndRemote(
                    { ...state, settings: { ...state.settings, autoApproveOnSunday: e.target.checked } },
                    false,
                  )
                }
                className="h-5 w-5 accent-[#E3151A]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-neutral-600">Horario diario (ART)</label>
                <input
                  type="time"
                  value={state.settings.publishTime}
                  onChange={(e) =>
                    persistLocalAndRemote(
                      { ...state, settings: { ...state.settings, publishTime: e.target.value } },
                      true,
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-neutral-600">Telegram Chat ID</label>
                <input
                  type="text"
                  placeholder="Ej: 123456789"
                  value={state.settings.allowedTelegramChatIds[0] || localKeys.telegramChatId}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    updateLocalKeys({ telegramChatId: val });
                    persistLocalAndRemote(
                      {
                        ...state,
                        settings: {
                          ...state.settings,
                          allowedTelegramChatIds: val ? [val] : [],
                        },
                      },
                      true,
                    );
                  }}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-neutral-600">Tono comercial de Le Radial</label>
              <textarea
                rows={3}
                value={state.settings.brandVoice}
                onChange={(e) =>
                  persistLocalAndRemote(
                    { ...state, settings: { ...state.settings, brandVoice: e.target.value } },
                    true,
                  )
                }
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 p-2.5 text-xs text-neutral-900"
              />
            </div>

            <button
              type="button"
              onClick={() => persistLocalAndRemote(state, false)}
              className="w-full rounded-xl bg-[#E3151A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#c81015]"
            >
              Guardar configuración del Directorio
            </button>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 shadow-xs">
            <h2 className="text-base font-black text-neutral-900">Conexiones (Gemini · Telegram · Meta)</h2>
            <p className="text-xs text-neutral-500">
              Pegá tu <strong>Gemini API Key</strong> acá abajo para usar a Martín y los 8 agentes hoy mismo (se guarda solo en tu navegador). Cuando recuperes Cloudflare, también la cargamos como Secret para el piloto automático 24/7.
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <StatusLine ok={envStatus.hasGeminiKey} label="Servidor: GEMINI_API_KEY" />
              <StatusLine ok={envStatus.hasTelegramToken} label="Servidor: TELEGRAM_BOT_TOKEN" />
              <StatusLine ok={envStatus.hasMetaConfig} label="Servidor: META_* (IG/FB)" />
              <StatusLine ok={envStatus.hasAccessPin} label="Servidor: DIRECTORIO_ACCESS_CODE" />
            </div>

            <div className="space-y-2.5 border-t border-neutral-200 pt-3">
              <input
                type="password"
                placeholder="Gemini API Key (ej: AQ.Ab8... o AIza...)"
                value={localKeys.geminiKey}
                onChange={(e) => updateLocalKeys({ geminiKey: e.target.value })}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-900"
              />
              <input
                type="password"
                placeholder="Telegram Bot Token (de @BotFather)"
                value={localKeys.telegramToken}
                onChange={(e) => updateLocalKeys({ telegramToken: e.target.value })}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Meta Facebook Page ID"
                  value={localKeys.metaPageId}
                  onChange={(e) => updateLocalKeys({ metaPageId: e.target.value })}
                  className="rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-900"
                />
                <input
                  type="text"
                  placeholder="Meta Instagram Account ID"
                  value={localKeys.metaIgId}
                  onChange={(e) => updateLocalKeys({ metaIgId: e.target.value })}
                  className="rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-900"
                />
              </div>
              <input
                type="password"
                placeholder="Meta Access Token (IG + FB)"
                value={localKeys.metaToken}
                onChange={(e) => updateLocalKeys({ metaToken: e.target.value })}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-900"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const res = await registerTgFn({
                    data: {
                      origin: window.location.origin,
                      telegramTokenOverride: localKeys.telegramToken || undefined,
                    },
                  });
                  if (res.ok) toast.success("¡Bot de Telegram conectado a leradial.com.ar!");
                  else toast.error(res.error || "Error conectando Telegram.");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Conectar Webhook Telegram
              </button>

              <button
                type="button"
                onClick={async () => {
                  const cid = state.settings.allowedTelegramChatIds[0] || localKeys.telegramChatId;
                  if (!cid) {
                    toast.error("Ingresá tu Telegram Chat ID primero.");
                    return;
                  }
                  const res = await sendTgWeekFn({
                    data: {
                      chatId: cid,
                      posts: state.posts,
                      telegramTokenOverride: localKeys.telegramToken || undefined,
                    },
                  });
                  if (res.ok) toast.success("Resumen semanal enviado a Telegram.");
                  else toast.error(res.error || "Error enviando a Telegram.");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
              >
                <Send className="h-3.5 w-3.5" /> Probar Telegram
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await testMetaFn({
                    data: {
                      metaAccessTokenOverride: localKeys.metaToken || undefined,
                      metaPageIdOverride: localKeys.metaPageId || undefined,
                      metaIgIdOverride: localKeys.metaIgId || undefined,
                    },
                  });
                  if (res.ok) {
                    toast.success(
                      `Conectado: ${res.pageName ? `FB ${res.pageName}` : ""} ${res.igUsername ? `IG @${res.igUsername}` : ""}`,
                    );
                  } else {
                    toast.error(res.error || "No se pudo validar Meta API.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Probar Meta IG/FB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-400"}`} />
      <span className={ok ? "text-neutral-900 font-medium" : "text-neutral-500"}>{label}</span>
    </div>
  );
}

function StatusBadge({ status, compact = false }: { status: DirectorioPost["status"]; compact?: boolean }) {
  const map = {
    draft: { cls: "bg-amber-50 text-amber-800 border-amber-300", txt: compact ? "Borr." : "Borrador" },
    approved: { cls: "bg-emerald-50 text-emerald-800 border-emerald-300", txt: compact ? "OK" : "Aprobado" },
    published: { cls: "bg-sky-50 text-sky-800 border-sky-300", txt: compact ? "Pub." : "Publicado" },
    error: { cls: "bg-rose-50 text-rose-800 border-rose-300", txt: "Error" },
  };
  const cfg = map[status] || map.draft;
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${cfg.cls}`}>
      {cfg.txt}
    </span>
  );
}
