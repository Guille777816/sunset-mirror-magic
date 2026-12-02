import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { KeyRound, Loader2, Lock, LogIn, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { checkIsAdmin } from "@/lib/products.functions";
import { getDirectorioBootstrap, verifyDirectorioPin } from "@/lib/directorio.functions";
import { LeRadialDirectorioWorkspace } from "@/components/directorio/LeRadialDirectorioWorkspace";

const PIN_SESSION_KEY = "lr_directorio_pin_ok_v1";

export const Route = createFileRoute("/directorio")({
  head: () => ({
    meta: [
      { title: "Directorio IA — Le Radial" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: StandaloneLeRadialDirectorio,
});

function StandaloneLeRadialDirectorio() {
  const checkAdminFn = useServerFn(checkIsAdmin);
  const verifyPinFn = useServerFn(verifyDirectorioPin);
  const bootstrapFn = useServerFn(getDirectorioBootstrap);

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [hasAccessPin, setHasAccessPin] = useState(false);
  const [mode, setMode] = useState<"email" | "pin">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const refreshAdmin = async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setIsAdmin(false);
        return;
      }
      const res = await checkAdminFn();
      setIsAdmin(!!res?.isAdmin);
    } catch {
      setIsAdmin(false);
    }
  };

  useEffect(() => {
    let active = true;
    try {
      if (sessionStorage.getItem(PIN_SESSION_KEY) === "1") setPinUnlocked(true);
    } catch {}

    Promise.all([
      refreshAdmin(),
      bootstrapFn()
        .then((res) => {
          if (active && res?.envStatus?.hasAccessPin) {
            setHasAccessPin(true);
            setMode("pin");
          }
        })
        .catch(() => {}),
    ]).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [bootstrapFn]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50 gap-2 text-sm text-neutral-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#E3151A]" />
        Cargando Directorio Le Radial...
      </div>
    );
  }

  if (isAdmin || pinUnlocked) {
    return (
      <div className="min-h-screen bg-neutral-50 text-neutral-900">
        <LeRadialDirectorioWorkspace standalone />
      </div>
    );
  }

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      await refreshAdmin();
      toast.success("¡Bienvenido al Directorio de Le Radial!");
    } catch (err: any) {
      toast.error(err?.message || "Email o contraseña incorrectos.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await verifyPinFn({ data: { pin } });
      if (res.ok) {
        try {
          sessionStorage.setItem(PIN_SESSION_KEY, "1");
        } catch {}
        setPinUnlocked(true);
        toast.success("¡Bienvenido al Directorio de Le Radial!");
      } else {
        toast.error(res.error || "Clave incorrecta.");
      }
    } catch (err: any) {
      toast.error(err?.message || "No se pudo validar la clave.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-100 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-lg space-y-6">
        <div className="text-center space-y-2">
          <img
            src="/images/logo-leradial.webp"
            alt="Le Radial"
            className="mx-auto h-14 w-auto object-contain"
          />
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-[#E3151A] border border-red-200">
            <Sparkles className="h-3.5 w-3.5" /> 8 Agentes IA · 100% Sin Cámara
          </div>
          <h1 className="text-2xl font-black tracking-tight text-neutral-900">Directorio Le Radial</h1>
          <p className="text-xs text-neutral-500">
            Entrá directo para chatear con Martín (CEO) y generar toda la semana de publicaciones sobre tus 7.811 cubiertas.
          </p>
        </div>

        {hasAccessPin && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1 border border-neutral-200">
            <button
              type="button"
              onClick={() => setMode("pin")}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === "pin" ? "bg-[#E3151A] text-white" : "text-neutral-600"
              }`}
            >
              Clave rápida
            </button>
            <button
              type="button"
              onClick={() => setMode("email")}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === "email" ? "bg-[#E3151A] text-white" : "text-neutral-600"
              }`}
            >
              Email Admin
            </button>
          </div>
        )}

        {mode === "pin" && hasAccessPin ? (
          <form onSubmit={handlePinLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-neutral-600 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" /> Clave de acceso
              </label>
              <input
                type="password"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Ingresá tu clave..."
                className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E3151A]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E3151A] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#c81015] disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Entrar al Directorio
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-neutral-600">Email Admin de Le Radial</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@leradial.com.ar"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E3151A]"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-neutral-600">Contraseña</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E3151A]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E3151A] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#c81015] disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              Ingresar al Directorio
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
