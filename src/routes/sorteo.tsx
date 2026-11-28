import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { 
  CheckCircle2, 
  Ticket, 
  Car, 
  ShieldCheck, 
  Share2, 
  Truck, 
  Sparkles, 
  Calendar, 
  AlertCircle,
  HelpCircle,
  ChevronDown
} from "lucide-react";

export const Route = createFileRoute("/sorteo")({
  head: () => ({
    meta: [
      { title: "Gran Sorteo 4 Neumáticos XBRI Ecology — Le Radial" },
      {
        name: "description",
        content:
          "Participá por 4 neumáticos nuevos XBRI Ecology a elección para tu Sedán o SUV. Sortea el 23 de diciembre por Lotería Nacional.",
      },
    ],
  }),
  component: SorteoPage,
});

function SorteoPage() {
  const [formData, setFormData] = useState({
    nombre_completo: "",
    dni: "",
    whatsapp: "",
    email: "",
    tipo_vehiculo: "Sedán",
    vehiculo_modelo: "",
    medida_neumatico: "",
    usuario_redes: "",
  });

  const [loading, setLoading] = useState(false);
  const [ticketAsignado, setTicketAsignado] = useState<number | null>(null);
  const [mensajeDuplicado, setMensajeDuplicado] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [mostrarBases, setMostrarBases] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setMensajeDuplicado(false);

    try {
      const dniLimpio = formData.dni.replace(/\D/g, "").trim();
      if (!dniLimpio || dniLimpio.length < 7) {
        setErrorMsg("Por favor ingresá un DNI válido (mínimo 7 dígitos).");
        setLoading(false);
        return;
      }

      // 1. Consultar si ya existe este DNI
      const { data: existente, error: searchError } = await supabase
        .from("sorteo_participantes")
        .select("ticket_number")
        .eq("dni", dniLimpio)
        .maybeSingle();

      if (searchError && !searchError.message?.includes("PGRST116")) {
        console.warn("Consulta existente:", searchError);
      }

      if (existente?.ticket_number) {
        setTicketAsignado(existente.ticket_number);
        setMensajeDuplicado(true);
        setLoading(false);
        return;
      }

      // 2. Insertar nuevo participante
      const { data, error } = await supabase
        .from("sorteo_participantes")
        .insert([
          {
            nombre_completo: formData.nombre_completo.trim(),
            dni: dniLimpio,
            whatsapp: formData.whatsapp.trim(),
            email: formData.email.trim() || null,
            tipo_vehiculo: formData.tipo_vehiculo,
            vehiculo_modelo: formData.vehiculo_modelo.trim(),
            medida_neumatico: formData.medida_neumatico.trim() || "No especificada / A convenir",
            usuario_redes: formData.usuario_redes.trim() || null,
          },
        ])
        .select("ticket_number")
        .single();

      if (error) {
        // En caso de que el código de error sea violación de unicidad por DNI
        if (error.code === "23505") {
          const { data: yaExiste } = await supabase
            .from("sorteo_participantes")
            .select("ticket_number")
            .eq("dni", dniLimpio)
            .maybeSingle();
          if (yaExiste?.ticket_number) {
            setTicketAsignado(yaExiste.ticket_number);
            setMensajeDuplicado(true);
            setLoading(false);
            return;
          }
        }
        throw error;
      }

      if (data?.ticket_number) {
        setTicketAsignado(data.ticket_number);
      } else {
        throw new Error("No se pudo obtener el número de ticket asignado.");
      }
    } catch (err: any) {
      console.error("Error al registrarse en el sorteo:", err);
      setErrorMsg(
        err?.message ||
          "Ocurrió un inconveniente al procesar tu registro. Por favor verificá tus datos o probá nuevamente en unos minutos."
      );
    } finally {
      setLoading(false);
    }
  };

  const formatearTicket = (num: number) => String(num).padStart(4, "0");

  const compartirWhatsApp = () => {
    const texto = encodeURIComponent(
      `¡Ya estoy participando en el Gran Sorteo Navideño de Le Radial por las 4 cubiertas XBRI Ecology! 🚗💨\n\nMi número de la suerte para la Lotería Nacional del 23/12 es el #${formatearTicket(
        ticketAsignado!
      )}.\n\n¡Anotate vos también acá! 👇\nhttps://leradial.com.ar/sorteo`
    );
    window.open(`https://api.whatsapp.com/send?text=${texto}`, "_blank");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      {/* Barra superior con logo */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl font-black tracking-tighter text-red-500">LE</span>
            <span className="text-2xl font-black tracking-tighter text-white">RADIAL</span>
            <span className="hidden sm:inline-block ml-2 text-[10px] uppercase font-bold tracking-widest text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700">
              Ezeiza Hub
            </span>
          </Link>
          <Link
            to="/"
            className="text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg transition"
          >
            ← Volver a la Tienda
          </Link>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 py-10 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto">
          {/* Header del Sorteo */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-red-600/20 text-red-400 border border-red-500/30 uppercase tracking-widest mb-3">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Sorteo Navideño 2026
            </div>
            
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-3">
              4 Neumáticos Nuevos <br />
              <span className="bg-gradient-to-r from-red-500 via-orange-400 to-amber-400 bg-clip-text text-transparent">
                XBRI Ecology
              </span>
            </h1>
            
            <p className="text-slate-300 text-sm sm:text-base max-w-lg mx-auto leading-relaxed">
              Para tu <strong>Sedán, Hatchback o SUV</strong>. Sortea el <strong>23 de Diciembre</strong> por <strong>Lotería Nacional (Nocturna)</strong>.
            </p>

            {/* Badges de confianza */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
              <span className="flex items-center gap-1 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                100% Transparente por Lotería
              </span>
              <span className="flex items-center gap-1 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
                <Truck className="w-3.5 h-3.5 text-blue-400" />
                Despacho directo desde depósito Ezeiza
              </span>
              <span className="flex items-center gap-1 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                Sorteo 23/12
              </span>
            </div>
          </div>

          {/* Tarjeta de Ticket Asignado */}
          {ticketAsignado ? (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 text-center shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-300">
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500"></div>
              
              <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-400">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-white mb-2">
                {mensajeDuplicado ? "¡Ya estás participando!" : "¡Inscripción Exitosa!"}
              </h2>
              <p className="text-slate-400 text-sm max-w-md mx-auto mb-6">
                Guardá tu número oficial. La primera ubicación de la Lotería Nacional (Nocturna) del 23/12 definirá al ganador.
              </p>

              {/* Billete Dorado / Ticket */}
              <div className="bg-gradient-to-br from-red-600 via-red-700 to-amber-700 rounded-2xl p-6 sm:p-8 text-white shadow-xl relative border border-white/20 max-w-sm mx-auto mb-6">
                <div className="flex items-center justify-between border-b border-white/20 pb-2 mb-4">
                  <div className="flex items-center gap-1">
                    <span className="font-black text-sm tracking-tight">LE RADIAL</span>
                    <span className="text-[10px] bg-black/30 px-1.5 py-0.5 rounded font-mono">OFICIAL</span>
                  </div>
                  <Ticket className="w-5 h-5 opacity-90" />
                </div>
                
                <span className="text-xs uppercase tracking-widest text-amber-200 font-semibold">TICKET DE LA SUERTE</span>
                <div className="text-5xl sm:text-6xl font-black tracking-widest my-3 drop-shadow font-mono">
                  #{formatearTicket(ticketAsignado)}
                </div>
                
                <div className="text-[11px] text-white/90 border-t border-white/20 pt-2 flex items-center justify-between">
                  <span>4 XBRI Ecology</span>
                  <span>23 DIC 2026</span>
                </div>
              </div>

              {/* Botones de acción */}
              <div className="space-y-3 max-w-sm mx-auto">
                <button
                  onClick={compartirWhatsApp}
                  className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 px-4 rounded-xl transition duration-200 shadow-lg shadow-emerald-950/30"
                >
                  <Share2 className="w-4 h-4" />
                  Compartir mi Ticket por WhatsApp
                </button>

                <Link
                  to="/"
                  className="block w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-3.5 px-4 rounded-xl transition duration-200 text-sm border border-slate-700"
                >
                  Ver Catálogo con Precios Mayoristas
                </Link>
              </div>

              <div className="mt-6 pt-6 border-t border-slate-800/80 text-xs text-slate-400">
                <p>
                  📍 Despachos a todo el país desde Parque Industrial Ezeiza.
                </p>
              </div>
            </div>
          ) : (
            /* Formulario de Registro */
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-sm">
              <div className="mb-6 pb-4 border-b border-slate-800">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Car className="w-5 h-5 text-red-500" />
                  Completá tus datos para obtener tu Ticket
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  1 ticket por persona/DNI. Es 100% gratuito.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Nombre y Apellido */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    Nombre y Apellido *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Ej: Juan Carlos Pérez"
                    value={formData.nombre_completo}
                    onChange={(e) => setFormData({ ...formData, nombre_completo: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                  />
                </div>

                {/* DNI y WhatsApp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                      DNI (Sin puntos) *
                    </label>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      placeholder="Ej: 34567890"
                      value={formData.dni}
                      onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                      WhatsApp con código de área *
                    </label>
                    <input
                      required
                      type="tel"
                      placeholder="Ej: 11 2345 6789"
                      value={formData.whatsapp}
                      onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                    />
                  </div>
                </div>

                {/* Email y Tipo de Vehículo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                      Email (Opcional)
                    </label>
                    <input
                      type="email"
                      placeholder="tuemail@ejemplo.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                      Tipo de Vehículo *
                    </label>
                    <select
                      value={formData.tipo_vehiculo}
                      onChange={(e) => setFormData({ ...formData, tipo_vehiculo: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white outline-none transition"
                    >
                      <option value="Sedán">Sedán (4 puertas)</option>
                      <option value="Hatchback">Hatchback (5 puertas)</option>
                      <option value="SUV">SUV / Camioneta Urbana</option>
                    </select>
                  </div>
                </div>

                {/* Modelo y Medida */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                      Marca, Modelo y Año *
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="Ej: Ford Focus 2017 / Tracker 2020"
                      value={formData.vehiculo_modelo}
                      onChange={(e) => setFormData({ ...formData, vehiculo_modelo: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                      Medida de Neumático actual
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: 205/55 R16 (o dejá vacío)"
                      value={formData.medida_neumatico}
                      onChange={(e) => setFormData({ ...formData, medida_neumatico: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                    />
                  </div>
                </div>

                {/* Usuario de Redes */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    Tu usuario de Instagram o Facebook (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: @tu_usuario"
                    value={formData.usuario_redes}
                    onChange={(e) => setFormData({ ...formData, usuario_redes: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-4 py-3 text-white placeholder-slate-500 outline-none transition"
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-center gap-2 text-red-300 bg-red-950/50 border border-red-800/80 p-3.5 rounded-xl text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white font-extrabold py-4 px-6 rounded-xl transition duration-200 text-base shadow-lg shadow-red-950/40 disabled:opacity-50 tracking-wide mt-2"
                >
                  {loading ? "PROCESANDO TU TICKET..." : "OBTENER MI NÚMERO DE SORTEO"}
                </button>

                <p className="text-center text-[11px] text-slate-400 pt-2">
                  🔒 Tus datos están protegidos. No enviamos spam. 1 inscripción por DNI.
                </p>
              </form>
            </div>
          )}

          {/* Desplegable de Bases y Condiciones */}
          <div className="mt-8 bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 text-xs text-slate-400">
            <button
              onClick={() => setMostrarBases(!mostrarBases)}
              className="w-full flex items-center justify-between font-bold text-slate-300 hover:text-white transition"
            >
              <span className="flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-slate-400" />
                Ver Bases y Condiciones del Sorteo
              </span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mostrarBases ? "rotate-180" : ""}`} />
            </button>

            {mostrarBases && (
              <div className="mt-4 pt-4 border-t border-slate-800 space-y-2 text-slate-300 leading-relaxed animate-in fade-in">
                <p><strong>1. Organizador:</strong> Sorteo organizado por Le Radial SRL, depósito y logística en Parque Industrial Ezeiza, Provincia de Buenos Aires.</p>
                <p><strong>2. Premio:</strong> Cuatro (4) neumáticos nuevos marca XBRI modelo Ecology para vehículos particulares (Sedán, Hatchback o SUV) en las medidas comerciales disponibles en stock de Le Radial.</p>
                <p><strong>3. Mecánica:</strong> El sorteo se realizará el 23 de diciembre de 2026, tomando las últimas cuatro (4) cifras del primer premio del sorteo Nocturno de la Lotería de la Ciudad / Nacional. En caso de quedar vacante, se tomará la segunda ubicación, y así sucesivamente hasta encontrar un participante registrado.</p>
                <p><strong>4. Entrega:</strong> Los neumáticos se entregan sin cargo por encomienda/despacho en Argentina o pueden ser retirados por turno en el centro logístico de Ezeiza. No incluye servicios de armado, colocación, alineación ni válvulas.</p>
                <p><strong>5. Participación:</strong> Gratuita, válida para mayores de 18 años con DNI argentino. Se asigna un único número correlativo por persona.</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer simple */}
      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-400">
        <p>© 2026 Le Radial SRL — Ultra High Performance Tires. Parque Industrial Ezeiza.</p>
      </footer>
    </div>
  );
}
