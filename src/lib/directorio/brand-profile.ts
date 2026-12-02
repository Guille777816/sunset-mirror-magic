import type { DirectorioAgentProfile, DirectorioSettings } from "./types";

export const LE_RADIAL_AGENTS: DirectorioAgentProfile[] = [
  {
    id: "ceo",
    name: "Martín · Director Comercial (CEO)",
    role: "Tu Punto Único en el Chat",
    shortDesc: "Coordina a todo el directorio, recibe tus pedidos y deja la semana entera resuelta.",
    accent: "text-[#E3151A]",
  },
  {
    id: "catalogo",
    name: "Diego · Analista de 7.811 Cubiertas",
    role: "Medidas, Precios y Cuotas",
    shortDesc: "Selecciona en vivo las cubiertas más vendidas y calcula 15% OFF transferencia y 6 cuotas fijas.",
    accent: "text-emerald-600",
  },
  {
    id: "estratega",
    name: "Camila · Estratega Semanal",
    role: "Grilla Lunes a Domingo",
    shortDesc: "Equilibra Autos, 4x4/Camionetas, SUV, Camiones/Flotas, Agrícolas, Juego x4 y Doc Le Radial.",
    accent: "text-sky-600",
  },
  {
    id: "copywriter",
    name: "Franco · Copywriter de Conversión",
    role: "Textos Orientados a Ventas",
    shortDesc: "Escribe ofertas claras con precio real, cuotas, garantía 5 años y CTA directo a WhatsApp y tienda.",
    accent: "text-orange-600",
  },
  {
    id: "etiquetas",
    name: "Paula · SEO Automotor & Etiquetas",
    role: "Hashtags por Marca y Rodado",
    shortDesc: "Genera hashtags optimizados por marca, medida, camioneta/auto/camión y alcance en toda Argentina.",
    accent: "text-violet-600",
  },
  {
    id: "arte",
    name: "Ramiro · Director de Arte Automotor",
    role: "Placas Luminosas de Showroom",
    shortDesc: "Diseña placas 1080×1080 y 9:16 luminosas con la foto real de la cubierta, el vehículo y las cuotas.",
    accent: "text-rose-600",
  },
  {
    id: "video",
    name: "Nico · Productor Faceless (Sin Cámara)",
    role: "Reels 100% Sin Mostrar la Cara",
    shortDesc: "Arma guiones de 15–25s usando solo tomas de cubiertas, texto en pantalla, placas y Doc Le Radial.",
    accent: "text-fuchsia-600",
  },
  {
    id: "publicador",
    name: "Laura · Auditora y Publicadora",
    role: "Precios y Piloto Automático",
    shortDesc: "Verifica exactitud de precios/cuotas y publica toda la semana automáticamente en Instagram y Facebook.",
    accent: "text-teal-600",
  },
];

export const DEFAULT_LE_RADIAL_SETTINGS: DirectorioSettings = {
  autopilotEnabled: true,
  autoApproveOnSunday: false,
  publishTime: "11:00",
  brandVoice:
    "Directo, confiable, técnico pero fácil de entender, español argentino real. Enfatiza precio transparente (15% OFF transferencia + 6 cuotas fijas Mercado Pago), garantía oficial 5 años y envíos a todo el país.",
  cityFocus: "Buenos Aires y envíos a toda la Argentina",
  defaultCta:
    "Comprá online en leradial.com.ar con 15% OFF transferencia o 6 cuotas fijas, o pedinos tu medida por WhatsApp.",
  allowedTelegramChatIds: [],
  lastWeeklyRunAt: null,
};

export const LE_RADIAL_WEEKLY_PILLARS = [
  {
    dayIndex: 0,
    dayName: "Lunes",
    format: "feed" as const,
    pillar: "Oferta Semanal Autos (Medida Clave)",
    defaultTheme: "showroom" as const,
    categoryFocus: "autos",
    focus: "Cubierta popular de auto (ej. 175/70R13, 185/65R15, 205/55R16) destacando 15% OFF transferencia y 6 cuotas.",
  },
  {
    dayIndex: 1,
    dayName: "Martes",
    format: "carrusel" as const,
    pillar: "Camionetas 4x4 & All-Terrain",
    defaultTheme: "vehiculo" as const,
    categoryFocus: "camionetas",
    focus: "Neumático A/T o M/T para Hilux, Amarok, Ranger o Frontier con vista en vehículo y ahorro por juego x4.",
  },
  {
    dayIndex: 2,
    dayName: "Miércoles",
    format: "reel" as const,
    pillar: "Reel Faceless · Consejo Doc Le Radial",
    defaultTheme: "doc" as const,
    categoryFocus: "autos",
    focus: "Video corto 100% sin salir en cámara (solo cubiertas + texto en pantalla + Doc Le Radial): cómo leer la medida o cuidar tus cubiertas.",
  },
  {
    dayIndex: 3,
    dayName: "Jueves",
    format: "feed" as const,
    pillar: "Flotas, Camiones & Mayoristas",
    defaultTheme: "oferta" as const,
    categoryFocus: "camiones",
    focus: "Neumáticos de camión / transporte pesado o venta mayorista para gomerías y flotas con envíos a todo el país.",
  },
  {
    dayIndex: 4,
    dayName: "Viernes",
    format: "feed" as const,
    pillar: "Combo Juego x4 · 15% OFF Transferencia",
    defaultTheme: "oferta" as const,
    categoryFocus: "suv",
    focus: "Oferta fuerte de viernes para SUV / auto resaltando el precio pagando por transferencia y 6 cuotas fijas MP.",
  },
  {
    dayIndex: 5,
    dayName: "Sábado",
    format: "historia" as const,
    pillar: "Agro / Industrial o Ruta de Finde",
    defaultTheme: "vehiculo" as const,
    categoryFocus: "agricolas",
    focus: "Cubiertas agrícolas, viales o SUV listas para ruta y campo con stock inmediato y envíos.",
  },
  {
    dayIndex: 6,
    dayName: "Domingo",
    format: "feed" as const,
    pillar: "Buscador por Medida 24 hs + Garantía 5 Años",
    defaultTheme: "showroom" as const,
    categoryFocus: "autos",
    focus: "Invitar a buscar la medida exacta en leradial.com.ar las 24 hs (INMETRO, TÜV SÜD, Garantía 5 años).",
  },
];

export const LE_RADIAL_BRAND_BRIEF = `
EMPRESA: Le Radial — Cubiertas y Neumáticos (https://leradial.com.ar)
CATÁLOGO: Más de 7.800 neumáticos activos (Autos, Camionetas 4x4, SUV, Camiones, Agrícolas, Industriales y Motos). Marcas: XBRI, Pirelli, Continental, Michelin, Goodyear, Bridgestone, Firestone, Dunlop, Hankook, Kumho, BKT, Westlake, Fate, etc.
CONDICIONES COMERCIALES REALES:
- 15% OFF pagando por Transferencia Bancaria (calculado sobre priceArs: Math.round(priceArs * 0.85)).
- 6 cuotas fijas con Mercado Pago (Math.round(priceArs / 6)).
- Garantía oficial de fábrica 5 años · Certificaciones INMETRO y TÜV SÜD.
- Envíos a todo el país desde Buenos Aires · Venta minorista y mayorista para gomerías y flotas.
REGLA CLAVE DE VIDEO (100% FACELESS / SIN SALIR EN CÁMARA):
- El dueño NO quiere salir en cámara. TODOS los guiones de video/Reels/Historias (creados por Nico) deben ser 100% SIN MOSTRAR LA CARA: usar solo planos cortos de cubiertas (dibujo de banda, medida en el lateral, pila de cubiertas en depósito), placas animadas con precio y cuotas, texto grande en pantalla, música dinámica y el personaje "Doc Le Radial".
REGLAS ESTRICTAS:
- Español argentino natural ("vos", "buscá tu medida", "pedilo por WhatsApp", "envíos a todo el país").
- Usar ÚNICAMENTE productos, medidas y precios reales del catálogo provisto. NUNCA inventar precios ni medidas.
- Incluir 12 a 16 hashtags automotores relevantes (marca, medida sin barras ej. #20555R16, #NeumaticosArgentina, #Cubiertas, #LeRadial) y 4 a 6 etiquetas temáticas.
- Titulares cortos y potentes (máx 5-6 palabras) para que brillen en la placa de showroom.
`.trim();
