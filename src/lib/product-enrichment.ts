import { cleanTireSize } from "@/lib/utils";
import { normalizeImageCategory, type ProductImageInput } from "@/lib/product-image-resolver";

export interface ProductEnrichmentInput extends ProductImageInput {
  id?: string;
  size?: string | null;
  price_ars?: number | null;
  stock?: number | null;
  description?: string | null;
  catalog_url?: string | null;
  vehicle_tag?: string | null;
  free_shipping?: boolean | null;
}

export interface VehicleBackdrop {
  image: string;
  label: string;
  segment:
    | "moto"
    | "agro"
    | "industrial"
    | "camion"
    | "van-cargo"
    | "pickup-mt"
    | "pickup-at"
    | "suv"
    | "sport-uhp"
    | "auto";
}

export interface TireSpecRow {
  label: string;
  value: string;
}

const SPEED_RATING_KMH: Record<string, string> = {
  J: "100 km/h",
  K: "110 km/h",
  L: "120 km/h",
  M: "130 km/h",
  N: "140 km/h",
  P: "150 km/h",
  Q: "160 km/h",
  R: "170 km/h",
  S: "180 km/h",
  T: "190 km/h",
  U: "200 km/h",
  H: "210 km/h",
  V: "240 km/h",
  W: "270 km/h",
  Y: "300 km/h",
  Z: "+240 km/h",
};

export function resolveVehicleBackdrop(p: ProductEnrichmentInput): VehicleBackdrop {
  const cat = normalizeImageCategory(p);
  const modelLow = String(p.model || "").toLowerCase();
  const sizeUp = String(p.size || "").toUpperCase();
  const combined = `${modelLow} ${sizeUp.toLowerCase()}`;

  if (
    cat === "motos" ||
    /\b(tourance|metzeler|super\s*city|mt60|city\s*grip|starcross|anakee|pilot\s*road|road\s*6)\b/i.test(
      modelLow,
    )
  ) {
    return {
      image: "/images/vehicles/moto-street.webp",
      label: "Motocicleta",
      segment: "moto",
    };
  }

  if (
    cat === "agricolas" ||
    /\b(tractor|trator|implemento|agribib|arrocera|tm95|tm-95|pd22|r-1w?|r-2|f-2|f-3|i-1)\b/i.test(
      modelLow,
    ) ||
    /\b(11L|12\.5L|14\.9|16\.9|18\.4|23\.1)\b/.test(sizeUp)
  ) {
    return {
      image: "/images/vehicles/tractor-agro.webp",
      label: "Tractor / Uso Agrícola",
      segment: "agro",
    };
  }

  if (
    cat === "industriales" ||
    /\b(otr|industrial|loader|l-2|e-2|g-2|skid|forklift|maciza)\b/i.test(modelLow)
  ) {
    return {
      image: "/images/vehicles/industrial-loader.webp",
      label: "Vial / Maquinaria Industrial",
      segment: "industrial",
    };
  }

  if (
    cat === "camiones" ||
    /\b(xcurve|robusto|ecomix|ecocity|trans\s*master|traccion|tracción|direccional|liso|18pr|20pr|16pr)\b/i.test(
      modelLow,
    ) ||
    /R22\.5|R17\.5|R19\.5|R20\b/.test(sizeUp)
  ) {
    return {
      image: "/images/featured/xcurve-bg.jpg",
      label: "Camión / Transporte Pesado",
      segment: "camion",
    };
  }

  if (
    /\b(van|vancontact|cargo|chrono|agilis|primevan|portran|vanco|duravis|transforce|commercial)\b/i.test(
      modelLow,
    ) ||
    /R1[456]C\b/.test(sizeUp)
  ) {
    return {
      image: "/images/vehicles/van-cargo.webp",
      label: "Utilitario / Furgón Carga",
      segment: "van-cargo",
    };
  }

  if (
    /\b(m\/t|mud|mtr|stt|boulder\s*mt|crawler|mud-terrain)\b/i.test(modelLow)
  ) {
    return {
      image: "/images/vehicles/pickup-mud-mt.webp",
      label: "4x4 Off-Road Mud-Terrain",
      segment: "pickup-mt",
    };
  }

  if (
    /\b(a\/t|at\b|atr|all[\s-]*terrain|brutus|r\/t|grabber|wrangler|open\s*country|destination|wildpeak|terra|primemax)\b/i.test(
      modelLow,
    ) ||
    cat === "camionetas"
  ) {
    return {
      image: "/images/featured/brutus-bg.jpg",
      label: "Camioneta 4x4 All-Terrain",
      segment: "pickup-at",
    };
  }

  if (
    cat === "suv" ||
    /\b(suv|h\/t|ht\b|crugen|grandtrek|crosscontact|dueler|scorpion|verde|primacy\s*suv|sierra)\b/i.test(
      modelLow,
    )
  ) {
    return {
      image: "/images/vehicles/suv-highway.webp",
      label: "SUV / Crossover Ruta",
      segment: "suv",
    };
  }

  const lowProfileMatch = combined.match(/\b\d{3}\/(25|30|35|40|45)\s*z?r\s*(1[789]|2[012])\b/i);
  if (
    lowProfileMatch ||
    /\b(sport|pilot|p[\s-]*zero|pzero|eagle\s*f1|potenza|ecsta|proxes|vento|uhp|asymmetric|advan|ps71|dz102|maxx|firehawk|sportcontact|n['’]?fera)\b/i.test(
      modelLow,
    )
  ) {
    return {
      image: "/images/vehicles/sport-uhp.webp",
      label: "Auto Deportivo / UHP",
      segment: "sport-uhp",
    };
  }

  return {
    image: "/images/featured/fastway-bg.jpg",
    label: "Auto Urbano / Ruta",
    segment: "auto",
  };
}

export function isWeakOrMissingDescription(desc?: string | null): boolean {
  if (!desc) return true;
  const trimmed = desc.trim();
  if (trimmed.length < 35) return true;
  if (
    /las especificaciones del producto son dadas por el fabricante/i.test(trimmed) &&
    !/DESCRIPCIÓN/i.test(trimmed) &&
    !/Neumático de/i.test(trimmed)
  ) {
    return true;
  }
  return false;
}

export function extractModelTechnicalBadges(p: ProductEnrichmentInput): {
  loadSpeedIndex: string | null;
  speedRatingLabel: string | null;
  plyRating: string | null;
  constructionTags: string[];
} {
  const model = cleanTireSize(p.model);
  const size = cleanTireSize(p.size);
  const combined = `${model} ${size}`;

  const idxMatch = model.match(/\b(\d{2,3}(?:\/\d{2,3})?)([A-Z])\b/);
  const loadSpeedIndex = idxMatch ? `${idxMatch[1]}${idxMatch[2]}` : null;
  const speedLetter = idxMatch ? idxMatch[2].toUpperCase() : null;
  const speedRatingLabel =
    speedLetter && SPEED_RATING_KMH[speedLetter]
      ? `${speedLetter} (hasta ${SPEED_RATING_KMH[speedLetter]})`
      : null;

  const prMatch = combined.match(/\b(\d{1,2})\s*PR\b/i);
  const plyRating = prMatch ? `${prMatch[1]} PR (${prMatch[1]} telas)` : null;

  const constructionTags: string[] = [];
  if (/\bXL\b/i.test(combined)) constructionTags.push("XL (Extra Load — capacidad reforzada)");
  if (/\b(RUNFLAT|RUN\s*FLAT|ROF|SSR|ZPS|ZP|RFT)\b/i.test(combined)) {
    constructionTags.push("RunFlat (permite circular ante pérdida de presión)");
  }
  if (/\b(LT|LTR)\b/i.test(combined) || /R1[456]C\b/i.test(size)) {
    constructionTags.push("Estructura reforzada para carga (LT / C)");
  }
  if (/\bTL\b/i.test(combined)) constructionTags.push("TL (Sin cámara / Tubeless)");
  if (/\bTT\b/i.test(combined)) constructionTags.push("TT (Para uso con cámara)");
  if (/\b(RWL|OWL|WL)\b/i.test(combined)) constructionTags.push("Letras blancas en lateral (WL/RWL)");

  return { loadSpeedIndex, speedRatingLabel, plyRating, constructionTags };
}

function getSegmentProfile(segment: VehicleBackdrop["segment"]): {
  application: string;
  summary: string;
  highlights: string[];
} {
  switch (segment) {
    case "sport-uhp":
      return {
        application: "Alto Desempeño (UHP) — Asfalto seco y mojado",
        summary:
          "Diseñado para conductores que buscan máxima precisión en curvas, frenado corto y estabilidad a altas velocidades tanto en ciudad como en autopista.",
        highlights: [
          "Respuesta de dirección precisa y excelente agarre lateral en curvas",
          "Canales circunferenciales optimizados para evacuación rápida de agua",
          "Compuesto de alto rendimiento que equilibra tracción y desgaste parejo",
        ],
      };
    case "suv":
      return {
        application: "SUV / Crossover — Ruta y ciudad (H/T)",
        summary:
          "Pensado para SUVs y crossovers modernos, combinando marcha silenciosa en ruta, estabilidad superior en frenado y mayor vida útil frente al peso del vehículo.",
        highlights: [
          "Conducción estable y confortable en viajes largos de ruta y uso urbano",
          "Estructura optimizada para soportar el centro de gravedad de vehículos SUV",
          "Buen desempeño en piso mojado y desgaste uniforme de la banda",
        ],
      };
    case "pickup-at":
      return {
        application: "All-Terrain (A/T) — Uso mixto asfalto, ripio y tierra",
        summary:
          "Neumático todo terreno versátil para camionetas y 4x4, con diseño equilibrado para circular cómodamente en ruta sin resignar tracción en caminos de tierra, ripio o barro leve.",
        highlights: [
          "Versatilidad real para ruta pavimentada, ripio, tierra y caminos rurales",
          "Bloques reforzados y hombros robustos que resisten cortes e impactos",
          "Carcasa preparada para el trabajo diario y carga de camionetas",
        ],
      };
    case "pickup-mt":
      return {
        application: "Mud-Terrain (M/T) — Off-Road extremo, barro y piedra",
        summary:
          "Construido con tacos profundos de gran agarre y autolimpieza para tracción superior en barro, arena, piedra y terrenos exigentes fuera de ruta.",
        highlights: [
          "Tacos agresivos de gran profundidad con excelente evacuación de barro",
          "Flancos reforzados para mayor protección contra piedras y rasgaduras",
          "Máxima tracción en travesías 4x4 y caminos rurales complejos",
        ],
      };
    case "van-cargo":
      return {
        application: "Utilitario / Furgón — Carga comercial y reparto",
        summary:
          "Desarrollado para vehículos comerciales, utilitarios y furgones de trabajo, priorizando alta capacidad de carga, resistencia estructural y elevado rendimiento kilométrico.",
        highlights: [
          "Carcasa reforzada diseñada para soportar cargas frecuentes y trabajo intensivo",
          "Mayor durabilidad kilométrica para reducir el costo operativo por kilómetro",
          "Frenado seguro y estabilidad incluso con el vehículo cargado",
        ],
      };
    case "camion":
      return {
        application: "Transporte Pesado — Camiones y acoplados",
        summary:
          "Neumático de construcción robusta para transporte de cargas pesadas en ruta y recorridos regionales, enfocado en durabilidad, seguridad y recauchutabilidad de la carcasa.",
        highlights: [
          "Estructura de acero de alta resistencia para uso continuo en largas distancias",
          "Desgaste parejo y baja generación de calor bajo carga exigente",
          "Excelente relación costo por kilómetro para flotas y transportistas",
        ],
      };
    case "agro":
      return {
        application: "Agrícola — Tractores e implementos de campo",
        summary:
          "Diseñado para maquinaria agrícola y labores rurales, ofreciendo elevada tracción en suelo blando, autolimpieza de la banda y baja compactación del terreno.",
        highlights: [
          "Barras profundas orientadas para maximizar la fuerza de tracción en campo",
          "Compuesto resistente a rastrojos, cortes y trabajo prolongado a la intemperie",
          "Estabilidad y capacidad de carga para tractores e implementos",
        ],
      };
    case "industrial":
      return {
        application: "Vial / Industrial (OTR) — Obra y movimiento de suelos",
        summary:
          "Construcción reforzada de servicio pesado para maquinaria vial, palas cargadoras y equipos industriales sometidos a impactos, abrasión y altas cargas.",
        highlights: [
          "Compuesto de alta resistencia a cortes, desgarros y abrasión en obra",
          "Carcasa reforzada para máxima estabilidad operativa con carga pesada",
          "Larga vida útil en canteras, pisos de ripio, hormigón y movimiento de suelo",
        ],
      };
    case "moto":
      return {
        application: "Motocicleta — Estabilidad y agarre",
        summary:
          "Perfil diseñado para brindar seguridad en inclinación, frenado confiable y durabilidad en el uso diario en ciudad o ruta.",
        highlights: [
          "Buena adherencia en piso seco y mojado para maniobras seguras",
          "Perfil equilibrado que facilita el control y la estabilidad en curvas",
          "Compuesto duradero pensado para el uso cotidiano",
        ],
      };
    default:
      return {
        application: "Touring / Urbano — Ciudad y ruta",
        summary:
          "Neumático equilibrado para autos de pasajeros, pensado para ofrecer seguridad en frenado, confort de marcha silencioso y excelente rendimiento kilométrico en el uso diario.",
        highlights: [
          "Buen desempeño de frenado y estabilidad en asfalto seco y mojado",
          "Rodar confortable y bajo nivel de ruido en ciudad y ruta",
          "Desgaste uniforme orientado a prolongar la vida útil del neumático",
        ],
      };
  }
}

export function buildRichTireSpecs(p: ProductEnrichmentInput): TireSpecRow[] {
  const brand = cleanTireSize(p.brand) || "Le Radial";
  const model = cleanTireSize(p.model);
  const size = cleanTireSize(p.size);
  const backdrop = resolveVehicleBackdrop(p);
  const profile = getSegmentProfile(backdrop.segment);
  const badges = extractModelTechnicalBadges(p);

  const rows: TireSpecRow[] = [{ label: "Marca", value: brand }];
  if (model) rows.push({ label: "Modelo", value: model });
  if (size) rows.push({ label: "Medida", value: size });
  rows.push({ label: "Segmento", value: p.vehicle_tag?.trim() || backdrop.label });
  rows.push({ label: "Aplicación", value: profile.application });
  if (badges.loadSpeedIndex) {
    rows.push({
      label: "Índice carga / velocidad",
      value: badges.speedRatingLabel
        ? `${badges.loadSpeedIndex} — Vel. máx. ${badges.speedRatingLabel}`
        : badges.loadSpeedIndex,
    });
  }
  if (badges.plyRating) {
    rows.push({ label: "Capacidad de telas", value: badges.plyRating });
  }
  if (badges.constructionTags.length > 0) {
    rows.push({ label: "Construcción", value: badges.constructionTags.join(" · ") });
  }
  rows.push({ label: "Garantía", value: "Garantía oficial de fábrica 5 años" });
  rows.push({ label: "Envíos", value: "Despachos a todo el país desde Buenos Aires" });

  return rows;
}

export function buildRichTireDescription(p: ProductEnrichmentInput): string {
  const brand = cleanTireSize(p.brand);
  const model = cleanTireSize(p.model);
  const size = cleanTireSize(p.size);
  const fullName = [brand, model, size].filter(Boolean).join(" ");
  const backdrop = resolveVehicleBackdrop(p);
  const profile = getSegmentProfile(backdrop.segment);
  const badges = extractModelTechnicalBadges(p);

  if (model.toLowerCase().includes("cámara") || model.toLowerCase().includes("camara")) {
    return [
      `${fullName} fabricada en caucho de alta resistencia para máxima retención de aire y durabilidad en servicio.`,
      "",
      "Características destacadas:",
      "• Excelente hermeticidad y resistencia a altas temperaturas de rodaje.",
      "• Válvula reforzada para montaje seguro y larga vida útil.",
      "• Producto nuevo con respaldo de Le Radial y envíos a todo el país.",
    ].join("\n");
  }

  const techBits: string[] = [];
  if (badges.loadSpeedIndex) {
    techBits.push(
      badges.speedRatingLabel
        ? `índice ${badges.loadSpeedIndex} (${badges.speedRatingLabel})`
        : `índice ${badges.loadSpeedIndex}`,
    );
  }
  if (badges.plyRating) techBits.push(`construcción ${badges.plyRating}`);
  if (badges.constructionTags.length > 0) techBits.push(badges.constructionTags[0]);

  const techLine =
    techBits.length > 0 ? ` Cuenta con ${techBits.join(", ")}.` : "";

  return [
    `El neumático ${fullName} pertenece al segmento ${backdrop.label} (${profile.application}). ${profile.summary}${techLine}`,
    "",
    "Ventajas principales:",
    ...profile.highlights.map((h) => `• ${h}.`),
    "",
    "Producto 100% nuevo con garantía oficial de 5 años, certificaciones internacionales (INMETRO / TÜV SÜD) y envío a todo el país con Le Radial.",
  ].join("\n");
}
