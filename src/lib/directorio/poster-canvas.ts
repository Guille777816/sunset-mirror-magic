import type { DirectorioPost, PosterTheme } from "./types";
import { resolveVehicleBackdrop } from "@/lib/product-enrichment";

export const DIRECTORIO_VEHICLE_PRESETS = [
  { id: "auto", label: "Auto", image: "/images/vehicles/sport-uhp.webp", tag: "Auto Urbano / Ruta" },
  { id: "suv", label: "SUV", image: "/images/vehicles/suv-highway.webp", tag: "SUV / Crossover Ruta" },
  { id: "4x4", label: "4x4", image: "/images/vehicles/pickup-mud-mt.webp", tag: "Camioneta 4x4 All-Terrain" },
  { id: "van", label: "Furgón", image: "/images/vehicles/van-cargo.webp", tag: "Utilitario / Furgón Carga" },
  { id: "camion", label: "Camión", image: "/images/vehicles/truck-highway.webp", tag: "Camión / Transporte Pesado" },
  { id: "agro", label: "Agro", image: "/images/vehicles/tractor-agro.webp", tag: "Tractor / Uso Agrícola" },
  { id: "industrial", label: "Vial", image: "/images/vehicles/industrial-loader.webp", tag: "Vial / Maquinaria Industrial" },
  { id: "moto", label: "Moto", image: "/images/vehicles/moto-street.webp", tag: "Motocicleta" },
  { id: "none", label: "Solo goma", image: "none", tag: "Neumático Oficial" },
] as const;

export function resolveSmartPostVehicle(post: DirectorioPost): { image: string | null; label: string } {
  if (post.vehicleImageUrl === "none") {
    return { image: null, label: post.vehicleLabel || "Neumático Oficial" };
  }
  const smart = resolveVehicleBackdrop({
    brand: post.productBrand,
    model: post.productModel,
    size: post.productSize,
  });
  const stored = (post.vehicleImageUrl || "").trim();
  // Si el post tenía guardado el viejo fallback genérico de SUV/Van pero el producto es claramente otro segmento,
  // actualizamos automáticamente al vehículo correcto.
  if (
    !stored ||
    (stored === "/images/vehicles/suv-highway.webp" && smart.segment !== "suv") ||
    (stored === "/images/vehicles/van-cargo.webp" && smart.segment === "camion")
  ) {
    return { image: smart.image, label: smart.label };
  }
  return { image: stored, label: post.vehicleLabel || smart.label };
}

let fontsReadyPromise: Promise<void> | null = null;

function ensureAutomotiveFonts(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (fontsReadyPromise) return fontsReadyPromise;

  fontsReadyPromise = (async () => {
    const id = "lr-showroom-fonts";
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800;900&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap";
      document.head.appendChild(link);
    }
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('900 68px "Barlow Condensed"'),
          document.fonts.load('700 28px "Plus Jakarta Sans"'),
        ]),
        new Promise((r) => setTimeout(r, 1200)),
      ]);
    } catch {}
  })();
  return fontsReadyPromise;
}

function loadImageCorsSafe(src?: string | null): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (/^https?:\/\//i.test(src) && !src.includes("wsrv.nl")) {
        const proxy = new Image();
        proxy.crossOrigin = "anonymous";
        proxy.onload = () => resolve(proxy);
        proxy.onerror = () => resolve(null);
        proxy.src = `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1080&output=png`;
      } else {
        resolve(null);
      }
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawContain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxW) {
      cur = t;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

export function normalizeLeRadialTheme(theme?: PosterTheme | string | null): PosterTheme {
  if (theme === "showroom" || theme === "vehiculo" || theme === "oferta" || theme === "doc") {
    return theme;
  }
  return "showroom";
}

function drawPriceSplitCards(
  ctx: CanvasRenderingContext2D,
  priceArs: number,
  x: number,
  y: number,
  w: number,
  h: number,
  SANS: string,
) {
  const transferPrice = Math.round(priceArs * 0.85);
  const cuota6 = Math.round(priceArs / 6);
  const gap = 16;
  const leftW = Math.round(w * 0.52);
  const rightW = w - leftW - gap;

  // Left card: 15% OFF Transferencia (Bright Emerald)
  drawRoundedRect(ctx, x, y, leftW, h, 22);
  ctx.fillStyle = "#ECFDF5";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#10B981";
  ctx.stroke();

  ctx.fillStyle = "#047857";
  ctx.font = `800 17px ${SANS}`;
  ctx.fillText("15% OFF TRANSFERENCIA", x + 22, y + 32);

  ctx.fillStyle = "#065F46";
  ctx.font = `900 44px ${SANS}`;
  ctx.fillText(`$ ${transferPrice.toLocaleString("es-AR")}`, x + 22, y + 82);

  ctx.fillStyle = "#059669";
  ctx.font = `700 16px ${SANS}`;
  ctx.fillText(`Juego x4: $ ${(transferPrice * 4).toLocaleString("es-AR")}`, x + 22, y + h - 18);

  // Right card: 6 Cuotas Fijas Mercado Pago (Crisp Sky Blue)
  const rx = x + leftW + gap;
  drawRoundedRect(ctx, rx, y, rightW, h, 22);
  ctx.fillStyle = "#F0F9FF";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#009EE3";
  ctx.stroke();

  ctx.fillStyle = "#0369A1";
  ctx.font = `800 17px ${SANS}`;
  ctx.fillText("6 CUOTAS FIJAS · MP", rx + 22, y + 32);

  ctx.fillStyle = "#0C4A6E";
  ctx.font = `900 40px ${SANS}`;
  ctx.fillText(`$ ${cuota6.toLocaleString("es-AR")}`, rx + 22, y + 80);

  ctx.fillStyle = "#0284C7";
  ctx.font = `700 16px ${SANS}`;
  ctx.fillText(`Lista: $ ${priceArs.toLocaleString("es-AR")}`, rx + 22, y + h - 18);
}

/**
 * High-impact luminous automotive showroom poster generator (1080x1080 Feed / 1080x1920 Story).
 * 4 crisp bright agency styles: Showroom Blanco, Revista en Ruta, Oferta Flash, Consejo Doc Le Radial.
 */
export async function renderLeRadialPosterDataUrl(
  post: DirectorioPost,
  overrideFormat?: "square" | "story",
): Promise<{ dataUrl: string; blob: Blob | null }> {
  await ensureAutomotiveFonts();

  const isStory =
    overrideFormat === "story" ||
    (!overrideFormat && (post.format === "historia" || post.format === "reel"));
  const W = 1080;
  const H = isStory ? 1920 : 1080;
  const theme = normalizeLeRadialTheme(post.posterTheme);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas no disponible");

  const smartVehicle = resolveSmartPostVehicle(post);
  const [logoImg, tireImg, vehicleImg, docImg] = await Promise.all([
    loadImageCorsSafe("/images/logo-leradial.webp"),
    loadImageCorsSafe(post.productImageUrl || "/images/continental-premiumcontact-7.webp"),
    smartVehicle.image ? loadImageCorsSafe(smartVehicle.image) : Promise.resolve(null),
    theme === "doc" ? loadImageCorsSafe("/images/doc-leradial-thumb.jpg") : Promise.resolve(null),
  ]);

  const DISPLAY = '"Barlow Condensed", "Arial Narrow", Impact, sans-serif';
  const SANS = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const pad = 54;
  const priceArs = Number(post.productPriceArs) || 0;
  const badge = (post.badgeText || "OFERTA LE RADIAL").toUpperCase();
  const titleText = (post.headline || post.productName || "LE RADIAL").toUpperCase();
  const subText = (post.subheadline || `${post.productBrand} ${post.productModel} ${post.productSize}`).trim();

  // =========================================================================
  // STYLE 1: "VEHICULO" — Full-bleed action vehicle hero + popped tire + white card
  // =========================================================================
  if (theme === "vehiculo") {
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, W, H);

    // Top 58% vehicle-in-action photo
    const heroH = isStory ? 1020 : 570;
    if (vehicleImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, heroH);
      ctx.clip();
      drawCover(ctx, vehicleImg, 0, 0, W, heroH);
      // Soft light vignette at top & smooth fade into white showroom below
      const topShade = ctx.createLinearGradient(0, 0, 0, 180);
      topShade.addColorStop(0, "rgba(15, 23, 42, 0.48)");
      topShade.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, W, 180);

      const botFade = ctx.createLinearGradient(0, heroH - 180, 0, heroH);
      botFade.addColorStop(0, "rgba(248, 250, 252, 0)");
      botFade.addColorStop(1, "#F8FAFC");
      ctx.fillStyle = botFade;
      ctx.fillRect(0, heroH - 180, W, 180);
      ctx.restore();
    }

    // Crisp white floating logo pill top-left
    drawRoundedRect(ctx, pad, 42, 238, 72, 18);
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.fill();
    if (logoImg) {
      drawContain(ctx, logoImg, pad + 16, 50, 206, 56);
    }

    // Red promo ribbon top-right
    ctx.font = `800 21px ${SANS}`;
    const bW = Math.min(Math.max(ctx.measureText(badge).width + 58, 220), 420);
    drawRoundedRect(ctx, W - pad - bW, 48, bW, 56, 28);
    ctx.fillStyle = "#E3151A";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.fillText(badge, W - pad - bW / 2, 83);
    ctx.textAlign = "left";

    // White circular spotlight card with isolated tire overlapping hero right
    const tireBoxSize = isStory ? 440 : 370;
    const tireBoxX = W - pad - tireBoxSize;
    const tireBoxY = heroH - tireBoxSize * 0.72;
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    drawRoundedRect(ctx, tireBoxX, tireBoxY, tireBoxSize, tireBoxSize, 32);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#E2E8F0";
    ctx.stroke();
    ctx.restore();

    if (tireImg) {
      drawContain(ctx, tireImg, tireBoxX + 20, tireBoxY + 20, tireBoxSize - 40, tireBoxSize - 40);
    }

    // Vehicle segment pill on left side of hero
    const vTag = (smartVehicle.label || "AUTO / CAMIONETA").toUpperCase();
    ctx.font = `800 18px ${SANS}`;
    const vW = Math.min(ctx.measureText(vTag).width + 44, 420);
    drawRoundedRect(ctx, pad, heroH - 134, vW, 44, 22);
    ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(vTag, pad + 22, heroH - 106);

    // Title block on left below hero
    const textMaxW = W - pad * 2 - tireBoxSize - 26;
    const titleTop = heroH - 42;
    ctx.fillStyle = "#E3151A";
    ctx.font = `800 22px ${SANS}`;
    ctx.fillText((post.productBrand || "LE RADIAL").toUpperCase(), pad, titleTop);

    ctx.fillStyle = "#0F172A";
    ctx.font = `900 ${isStory ? 74 : 64}px ${DISPLAY}`;
    const tLines = wrapText(ctx, titleText, textMaxW, 2);
    let cy = titleTop + 62;
    for (const ln of tLines) {
      ctx.fillText(ln, pad, cy);
      cy += isStory ? 72 : 62;
    }

    ctx.fillStyle = "#475569";
    ctx.font = `600 24px ${SANS}`;
    const sLines = wrapText(ctx, subText, W - pad * 2, 2);
    const subY = Math.max(cy + 10, tireBoxY + tireBoxSize + 34);
    sLines.forEach((ln, idx) => ctx.fillText(ln, pad, subY + idx * 32));

    // Price cards
    if (priceArs > 0) {
      drawPriceSplitCards(ctx, priceArs, pad, H - 246, W - pad * 2, 126, SANS);
    }

    // Crisp footer bar
    drawRoundedRect(ctx, pad, H - 96, W - pad * 2, 58, 16);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 22px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText("leradial.com.ar  ·  Garantía 5 años  ·  Envíos a todo el país", W / 2, H - 59);
    ctx.textAlign = "left";
  }

  // =========================================================================
  // STYLE 2, 3, 4: BRIGHT LUMINOUS SHOWROOM STUDIO (Showroom / Oferta / Doc)
  // =========================================================================
  else {
    // Bright luminous background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (theme === "doc") {
      bg.addColorStop(0, "#FFFDF9");
      bg.addColorStop(1, "#F3F1EA");
    } else if (theme === "oferta") {
      bg.addColorStop(0, "#FFFFFF");
      bg.addColorStop(1, "#FEF2F2");
    } else {
      bg.addColorStop(0, "#FFFFFF");
      bg.addColorStop(1, "#EEF2F7");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Dynamic red racing header or subtle diagonal accent
    if (theme === "oferta") {
      ctx.fillStyle = "#E3151A";
      ctx.fillRect(0, 0, W, 134);
    } else {
      // Crisp subtle diagonal showroom light stripe
      ctx.save();
      ctx.fillStyle = theme === "doc" ? "rgba(227, 21, 26, 0.06)" : "rgba(227, 21, 26, 0.08)";
      ctx.beginPath();
      ctx.moveTo(W * 0.56, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H * 0.45);
      ctx.lineTo(W * 0.72, H * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Top Header: Logo left + Badge right
    if (theme === "oferta") {
      drawRoundedRect(ctx, pad, 28, 232, 76, 16);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      if (logoImg) drawContain(ctx, logoImg, pad + 14, 36, 204, 60);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = `900 32px ${DISPLAY}`;
      ctx.textAlign = "right";
      ctx.fillText(`🔥 ${badge}`, W - pad, 78);
      ctx.textAlign = "left";
    } else {
      if (logoImg) {
        drawContain(ctx, logoImg, pad, 40, 230, 68);
      } else {
        ctx.fillStyle = "#0F172A";
        ctx.font = `900 42px ${DISPLAY}`;
        ctx.fillText("LE RADIAL", pad, 86);
      }

      ctx.font = `800 20px ${SANS}`;
      const bW = Math.min(Math.max(ctx.measureText(badge).width + 58, 220), 420);
      drawRoundedRect(ctx, W - pad - bW, 46, bW, 54, 27);
      ctx.fillStyle = theme === "doc" ? "#0F172A" : "#E3151A";
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.fillText(badge, W - pad - bW / 2, 80);
      ctx.textAlign = "left";
    }

    // Center Showroom Stage (bright studio card with isolated tire + inset badge)
    const stageTop = theme === "oferta" ? 168 : 142;
    const stageH = isStory ? 840 : 420;
    const stageW = W - pad * 2;

    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.09)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, pad, stageTop, stageW, stageH, 32);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme === "oferta" ? "rgba(227,21,26,0.22)" : "#E2E8F0";
    ctx.stroke();
    ctx.restore();

    // Soft studio radial floor shadow beneath tire
    const showRightPanel = !isStory && ((theme === "doc" && !!docImg) || !!vehicleImg);
    const tireZoneW = showRightPanel ? stageW * 0.56 : stageW - 60;
    const tireX = showRightPanel ? pad + 26 : pad + 30;
    const tireY = stageTop + 22;
    const tireH = stageH - 44;

    const floorShadow = ctx.createRadialGradient(
      tireX + tireZoneW / 2,
      stageTop + stageH - 42,
      20,
      tireX + tireZoneW / 2,
      stageTop + stageH - 42,
      tireZoneW * 0.36,
    );
    floorShadow.addColorStop(0, "rgba(15, 23, 42, 0.22)");
    floorShadow.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = floorShadow;
    ctx.fillRect(tireX, stageTop + stageH - 80, tireZoneW, 70);

    if (tireImg) {
      drawContain(ctx, tireImg, tireX + 16, tireY, tireZoneW - 32, tireH - 18);
    }

    // Right side inside stage (for Square): Vehicle preview / Doc Le Radial + Spec highlights
    if (showRightPanel) {
      const rightX = pad + Math.round(stageW * 0.58);
      const rightW = stageW - Math.round(stageW * 0.58) - 28;

      if (theme === "doc" && docImg) {
        // Doc Le Radial circular medallion
        const cx = rightX + rightW / 2;
        const cy = stageTop + 128;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 88, 0, Math.PI * 2);
        ctx.clip();
        drawCover(ctx, docImg, cx - 88, cy - 88, 176, 176);
        ctx.restore();
        ctx.beginPath();
        ctx.arc(cx, cy, 90, 0, Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#E3151A";
        ctx.stroke();

        ctx.fillStyle = "#0F172A";
        ctx.font = `800 22px ${SANS}`;
        ctx.textAlign = "center";
        ctx.fillText("DOC LE RADIAL", cx, stageTop + 252);
        ctx.fillStyle = "#475569";
        ctx.font = `600 18px ${SANS}`;
        const docSub = wrapText(ctx, "Asesoramiento real en cubiertas, seguridad y ahorro", rightW - 10, 3);
        docSub.forEach((ln, i) => ctx.fillText(ln, cx, stageTop + 286 + i * 26));
        ctx.textAlign = "left";
      } else if (vehicleImg) {
        // Crisp rounded preview of the tire's matching wide scenic vehicle!
        const vh = 215;
        ctx.save();
        drawRoundedRect(ctx, rightX, stageTop + 26, rightW, vh, 22);
        ctx.clip();
        drawCover(ctx, vehicleImg, rightX, stageTop + 26, rightW, vh);
        ctx.restore();

        // Segment label pill
        drawRoundedRect(ctx, rightX + 12, stageTop + 26 + vh - 46, rightW - 24, 34, 12);
        ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 15px ${SANS}`;
        ctx.textAlign = "center";
        ctx.fillText((smartVehicle.label || "AUTO / RUTA").toUpperCase(), rightX + rightW / 2, stageTop + 26 + vh - 23);
        ctx.textAlign = "left";

        // 3 clean trust checkmarks below vehicle preview
        const checks = [
          "✓ Stock inmediato",
          "✓ Garantía oficial 5 años",
          "✓ Envíos a todo el país",
        ];
        ctx.fillStyle = "#334155";
        ctx.font = `700 20px ${SANS}`;
        checks.forEach((c, i) => ctx.fillText(c, rightX + 6, stageTop + 282 + i * 36));
      }
    }

    // Bold Brand + Model + Size headline block
    const textTop = stageTop + stageH + (isStory ? 62 : 48);
    ctx.fillStyle = "#E3151A";
    ctx.font = `800 22px ${SANS}`;
    ctx.fillText(
      `${(post.productBrand || "LE RADIAL").toUpperCase()}${post.productSize ? `  ·  MEDIDA ${post.productSize}` : ""}`,
      pad,
      textTop,
    );

    ctx.fillStyle = "#0F172A";
    ctx.font = `900 ${isStory ? 80 : 66}px ${DISPLAY}`;
    const hLines = wrapText(ctx, titleText, W - pad * 2, 2);
    let cy = textTop + (isStory ? 74 : 62);
    for (const ln of hLines) {
      ctx.fillText(ln, pad, cy);
      cy += isStory ? 78 : 62;
    }

    ctx.fillStyle = "#475569";
    ctx.font = `600 ${isStory ? 28 : 23}px ${SANS}`;
    const sLines = wrapText(ctx, subText, W - pad * 2, 2);
    sLines.forEach((ln, idx) => ctx.fillText(ln, pad, cy + 4 + idx * 34));

    // Story 9:16 middle showcase strip: fills the gap cleanly with matching vehicle lifestyle + trust checks
    if (isStory) {
      const stripTop = Math.max(cy + sLines.length * 34 + 34, 1280);
      const stripH = Math.min(340, H - 246 - 28 - stripTop);
      if (stripH >= 170) {
        drawRoundedRect(ctx, pad, stripTop, stageW, stripH, 28);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#E2E8F0";
        ctx.stroke();

        const hasVisual = (theme === "doc" && !!docImg) || !!vehicleImg;
        const innerPad = 20;
        const imgW = hasVisual ? Math.round(stageW * 0.52) : 0;
        const imgH = stripH - innerPad * 2;

        if (theme === "doc" && docImg) {
          const rad = Math.min(92, imgH / 2 - 8);
          const cx = pad + innerPad + imgW / 2;
          const cyDoc = stripTop + stripH / 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cyDoc, rad, 0, Math.PI * 2);
          ctx.clip();
          drawCover(ctx, docImg, cx - rad, cyDoc - rad, rad * 2, rad * 2);
          ctx.restore();
          ctx.beginPath();
          ctx.arc(cx, cyDoc, rad + 2, 0, Math.PI * 2);
          ctx.lineWidth = 4;
          ctx.strokeStyle = "#E3151A";
          ctx.stroke();
        } else if (vehicleImg) {
          ctx.save();
          drawRoundedRect(ctx, pad + innerPad, stripTop + innerPad, imgW, imgH, 20);
          ctx.clip();
          drawCover(ctx, vehicleImg, pad + innerPad, stripTop + innerPad, imgW, imgH);
          ctx.restore();

          // Segment label pill
          const pillW = Math.min(imgW - 24, 340);
          drawRoundedRect(ctx, pad + innerPad + 12, stripTop + stripH - innerPad - 46, pillW, 34, 12);
          ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = `800 15px ${SANS}`;
          ctx.fillText((smartVehicle.label || "AUTO / RUTA").toUpperCase(), pad + innerPad + 26, stripTop + stripH - innerPad - 23);
        }

        const infoX = hasVisual ? pad + innerPad + imgW + 28 : pad + 34;
        ctx.fillStyle = "#0F172A";
        ctx.font = `900 24px ${SANS}`;
        ctx.fillText(theme === "doc" ? "DOC LE RADIAL" : "COMPRA SEGURA LE RADIAL", infoX, stripTop + 56);

        const checks = [
          "✓ Stock real e inmediato",
          "✓ Garantía oficial de fábrica 5 años",
          "✓ Envíos rápidos a todo el país",
        ];
        ctx.fillStyle = "#334155";
        ctx.font = `700 21px ${SANS}`;
        checks.forEach((c, i) => ctx.fillText(c, infoX, stripTop + 104 + i * 44));

        // Accent CTA pill
        drawRoundedRect(ctx, infoX, stripTop + stripH - 72, Math.min(350, stageW - (infoX - pad) - 24), 46, 23);
        ctx.fillStyle = "#E3151A";
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 18px ${SANS}`;
        ctx.fillText("PEDILA EN LERADIAL.COM.AR →", infoX + 22, stripTop + stripH - 43);
      }
    }

    // Price cards (15% OFF Transferencia + 6 Cuotas Fijas MP)
    if (priceArs > 0) {
      drawPriceSplitCards(ctx, priceArs, pad, H - 246, W - pad * 2, 126, SANS);
    }

    // Clean Footer Bar
    drawRoundedRect(ctx, pad, H - 96, W - pad * 2, 58, 16);
    ctx.fillStyle = theme === "oferta" ? "#E3151A" : "#0F172A";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 22px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText("leradial.com.ar  ·  INMETRO · TÜV SÜD  ·  Envíos a todo el país", W / 2, H - 59);
    ctx.textAlign = "left";
  }

  const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.94),
  );
  return { dataUrl, blob };
}
