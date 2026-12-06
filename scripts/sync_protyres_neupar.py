#!/usr/bin/env python3
"""
Descarga y combina el catálogo de:
  1) Protyres CDE (https://protyres.com.py) — SOLO cubiertas con stock real >= 4 unidades (juegos completos, sin saldos sueltos de 1-3 u.)
  2) Neupar PY (https://neupar.com.py) — catálogo completo con stock real (4+ unidades)

Excluye estrictamente XBRI, Sunset, motos, bicicletas y accesorios.
Prioriza el precio más económico entre Protyres y Neupar cuando comparten marca+medida+modelo.

Fórmula Le Radial (1 USD = 1.500 ARS, equivalente a 7.500 PYG / 5):
  - Autos:               (USD * 1.500 +  75.000) / 0.85 -> Precio Lista
  - Camionetas / SUV:    (USD * 1.500 +  85.000) / 0.85 -> Precio Lista
  - Camiones:            (USD * 1.500 + 100.000) / 0.85 -> Precio Lista
  - Agrícola/Industrial: (USD * 1.500 + 170.000) / 0.85 -> Precio Lista

Regla de cruce contra Le Radial:
  - Importa todas las cubiertas nuevas con foto y descripción en español.
  - Si ya existe en Le Radial: SOLO baja el precio si queda más barato (>= $500 abajo)
    y completa foto/descripción si faltaban.
"""

import html as html_lib
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUPABASE_URL = "https://zentoxxhovjnqytrngrr.supabase.co"
SUPABASE_ANON_KEY = (
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
    "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplbnRveHhob3ZqbnF5dHJuZ3JyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMTU0NTksImV4cCI6MjEwNjU5MTQ1OX0."
    "cVLFCOGmtv1Ra6V8mdZ84eLM3VvlHqneMpmtdBqgcP8"
)
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36",
    "Accept": "application/json",
    "Connection": "close",
}

ARS_PER_USD = 1500.0
SURCHARGE_BY_CAT = {
    "autos": 75000,
    "camionetas": 85000,
    "suv": 85000,
    "camiones": 100000,
    "agricolas": 170000,
    "industriales": 170000,
}

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|bicicleta|bici|camara|cámara|protector|valvula|válvula|llanta|bateria|batería|aceite|filtro|cuatriciclo|atv|servicio|alineacion|balanceo)\b",
    re.I,
)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)

BRAND_FIX = {
    "MINELL": "MINNELL",
    "FRZTRAC": "FAZTRAC",
    "FAZTRAC": "FAZTRAC",
    "ZEXTOU": "ZEXTOUR",
    "COTECHOO": "COTECHOO",
    "HICIY": "HIFLY",
    "THREE-A": "THREE-A",
    "ROYAL BLACK": "ROYALBLACK",
    "ROAD CRUZA": "ROADCRUZA",
    "SUN FULL": "SUNFULL",
    "LANDSAIL": "LANDSAIL",
    "TRIANGLE": "TRIANGLE",
    "LINGLONG": "LINGLONG",
    "LANVIGATOR": "LANVIGATOR",
    "FIREMAX": "FIREMAX",
    "HIFLY": "HIFLY",
    "NEUPAR": "NEUPAR",
    "AUSTONE": "AUSTONE",
    "FORTUNE": "FORTUNE",
    "ZEXTOUR": "ZEXTOUR",
    "SUNFULL": "SUNFULL",
    "CACHLAND": "CACHLAND",
    "GOPRO": "GOPRO",
    "GRIPMAX": "GRIPMAX",
    "ROADWING": "ROADWING",
    "CHENGSHAN": "CHENGSHAN",
    "ONYX": "ONYX",
    "APTANY": "APTANY",
    "FARROAD": "FARROAD",
    "DURABLE": "DURABLE",
    "FALKEN": "FALKEN",
    "BRIDGESTONE": "BRIDGESTONE",
    "CHEVRON": "CHEVRON",
    "WINDFORCE": "WINDFORCE",
    "WESTLAKE": "WESTLAKE",
    "GOODRIDE": "GOODRIDE",
    "SAILUN": "SAILUN",
    "DOUBLESTAR": "DOUBLESTAR",
    "COMFORSER": "COMFORSER",
    "KAPSEN": "KAPSEN",
    "HABILEAD": "HABILEAD",
    "APLUS": "APLUS",
    "AOTELI": "AOTELI",
    "TRANSMATE": "TRANSMATE",
    "ROVELO": "ROVELO",
    "AUTOGREEN": "AUTOGREEN",
    "TRACMAX": "TRACMAX",
    "JOYROAD": "JOYROAD",
    "JINYU": "JINYU",
    "ROCKSTONE": "ROCKSTONE",
    "WANLI": "WANLI",
    "WANDA": "WANDA",
    "CHARMHOO": "CHARMHOO",
    "AGATE": "AGATE",
    "SUMMAX": "SUMMAX",
    "TERAFLEX": "TERAFLEX",
    "INTERSTATE": "INTERSTATE",
    "MAXTREK": "MAXTREK",
    "MAZZINI": "MAZZINI",
    "ROTALLA": "ROTALLA",
    "GRENLANDER": "GRENLANDER",
    "ILINK": "ILINK",
    "BLACKLION": "BLACKLION",
    "HAIDA": "HAIDA",
    "ANTARES": "ANTARES",
    "BEARWAY": "BEARWAY",
    "FULLRUN": "FULLRUN",
    "SUPERIA": "SUPERIA",
    "DELINTE": "DELINTE",
    "SENTURY": "SENTURY",
    "POWERTRAC": "POWERTRAC",
    "TORQUE": "TORQUE",
    "OVATION": "OVATION",
    "TRI-ACE": "TRI-ACE",
    "DUNLOP": "DUNLOP",
    "PIRELLI": "PIRELLI",
    "MICHELIN": "MICHELIN",
    "YOKOHAMA": "YOKOHAMA",
    "HANKOOK": "HANKOOK",
    "KUMHO": "KUMHO",
    "NEXEN": "NEXEN",
    "TOYO": "TOYO",
    "GOODYEAR": "GOODYEAR",
    "CONTINENTAL": "CONTINENTAL",
    "FIRESTONE": "FIRESTONE",
    "FATE": "FATE",
    "BFGOODRICH": "BFGOODRICH",
    "MAXXIS": "MAXXIS",
    "GT RADIAL": "GT RADIAL",
    "GENERAL": "GENERAL",
    "COOPER": "COOPER",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "cub",
    "fr", "mfs", "fsl", "rp", "si", "hl", "extra", "load", "reforzada", "reforzado",
    "rf", "lb", "4pr", "6pr", "8pr", "10pr", "12pr", "14pr", "16pr", "18pr", "20pr",
    "04pr", "06pr", "08pr", "4t", "6t", "8t", "10t", "12t", "14t", "16t", "18t", "20t",
    "touring", "sport", "sports", "suv", "van", "ht", "at", "mt", "rt", "eco", "pro",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def norm_brand(b: str) -> str:
    return re.sub(r"[^a-z0-9]", "", strip_accents(b or "").lower())


def norm_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = raw.replace(",", ".").replace("–", "-").replace("—", "-")
    raw = re.sub(r"\bLT\s*", "", raw)
    # 1. Métrica estándar primero (conserva .5!)
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}"
    # 2. Flotación con X (SOLO X, nunca /)
    m = re.search(r"(\d{2})\s*X\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    # 3. Diagonal con barra
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*-\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}-{m.group(3)}"
    # 4. Comercial/camión sin perfil
    m = re.search(r"(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}R{m.group(2)}"
    # 5. Industrial / agro
    m = re.search(r"(\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?)\s*-\s*(\d{1,2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}-{m.group(2)}"
    return re.sub(r"\s+", "", raw)


def clean_display_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = re.sub(r"([ZVP]?R)\s+(\d)", r"\1\2", raw)
    raw = re.sub(r"\s+([ZVP]?R)", r"\1", raw)
    raw = re.sub(r"ZR", "R", raw)
    # Mover LT al principio si está al final (ej: 245/75R17LT -> LT245/75R17)
    m_lt = re.match(r"^(\d{2,3}/\d{2,3}R\d{2}(?:\.\d)?)LT$", raw)
    if m_lt:
        raw = "LT" + m_lt.group(1)
    return re.sub(r"\s+", " ", raw).strip()


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b and s.startswith(b):
        s = s[len(b):]
    s = re.sub(r"\b\d{3}\s*/\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    s = re.sub(r"\b0?\d{1,2}(?:pr|p|l|t)\b", " ", s)
    s = re.sub(r"\b([ahmtr])\s*/\s*([ta])\b", r"\1\2", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return {t for t in s.split() if t and t not in NOISE_TOKENS}


def slugify(text: str) -> str:
    s = strip_accents(text or "").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:110]


def encode_image_url(u: str) -> str | None:
    if not u:
        return None
    u = html_lib.unescape(u).strip()
    if any(bad in u.lower() for bad in ("placeholder", "no-image", "default", "logo")):
        return None
    parsed = urllib.parse.urlsplit(u)
    safe_path = urllib.parse.quote(urllib.parse.unquote(parsed.path), safe="/:@!$&'()*+,;=-._~")
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, safe_path, parsed.query, parsed.fragment))


def classify_category(title: str, model: str, size: str, cats_raw: list[str]) -> tuple[str, list[str]]:
    text = strip_accents(f"{title} {model} {size} {' '.join(cats_raw)}").upper()
    ns = norm_size(size)
    rim_m = re.search(r"R(\d{2}(?:\.\d)?)", ns)
    rim = float(rim_m.group(1)) if rim_m else 0.0
    wm = re.match(r"(\d{3})/(\d{2,3})R", ns)
    width = int(wm.group(1)) if wm else 0
    aspect = int(wm.group(2)) if wm else 0

    if re.search(r"\b(MONTACARGA|AUTOELEVADOR|FORKLIFT|INDUSTRIAL|OTR|LOADER|SKID|MACIZA|L-?3|E-?3|G-?2)\b", text) or re.search(
        r"\b(28X9-15|18X7-8|6\.00-9|7\.00-12|5\.00-8|6\.50-10|8\.25-15|10-16\.5|12-16\.5|17\.5-?25|20\.5-?25|23\.5-?25)\b",
        ns,
    ):
        return "industriales", ["industriales"]

    if re.search(r"\b(AGR|AGRIC|TRACTOR|IMPLEMENT|FARM)\b", text) or re.search(r"\b(11L|12\.5L|14\.9|16\.9|18\.4|23\.1)\b", ns):
        return "agricolas", ["agricolas"]

    if (
        rim in (17.5, 19.5, 22.5, 24.5)
        or re.search(r"\b(CAMION|CAMIÓN|TRUCK|16PR|18PR|20PR|16T|18T|20T)\b", text)
        or re.search(r"\b(295/80|315/80|275/80|385/65|11R22|12R22|10\.00R20|11\.00R20|7\.50R16|8\.25R16|9\.5R17\.5|10R17\.5)\b", ns)
    ):
        return "camiones", ["camiones"]

    if (
        re.search(
            r"\b(A/T|AT\b|M/T|MT\b|R/T|RT\b|AT606|AT601|A/T601|RA1100|RA3200|WILDTRAC|SUMTIRA\s*VAN|VAN\b|CARGO|VIGOROUS|MUD|ALL\s*TERRAIN|RUGGED|08PR|8PR|10PR|6PR)\b",
            text,
        )
        or re.search(r"\b(?:30|31|32|33|35|37)X\d", ns)
        or re.search(r"R\s*1[23456]C\b", size.upper())
        or size.upper().startswith("LT")
        or (width >= 235 and aspect >= 70 and rim in (15, 16, 17, 18))
    ):
        return "camionetas", ["camionetas", "suv"]

    if (
        re.search(r"\b(H/T|HT\b|HT782|SUV|CROSSOVER|ALENZA)\b", text)
        or (width >= 235 and rim >= 18 and aspect >= 50)
        or (width >= 255 and rim >= 19)
    ):
        return "suv", ["suv"]

    return "autos", ["autos"]


def calc_price_ars(price_usd: float, category: str) -> int:
    base_ars = price_usd * ARS_PER_USD
    surcharge = SURCHARGE_BY_CAT.get(category, 75000)
    target_transfer = base_ars + surcharge
    return int(round((target_transfer / 0.85) / 100.0) * 100)


def extract_brand(name: str, api_brands: list[str]) -> str:
    if api_brands:
        b = strip_accents(api_brands[0]).upper().strip()
        if b in BRAND_FIX:
            return BRAND_FIX[b]
        if b:
            return b
    up = strip_accents(name).upper()
    # Buscar marcas conocidas (más largas primero)
    for kb in sorted(BRAND_FIX.keys(), key=len, reverse=True):
        if re.search(rf"\b{re.escape(kb)}\b", up):
            return BRAND_FIX[kb]
    return ""


def fetch_wc_store(base_url: str, source_name: str, min_stock: int = 4, min_usd: float = 10.0) -> list[dict]:
    print(f"      Descargando {source_name} ({base_url}) ...")
    raw_items = []
    for page in range(1, 25):
        url = f"{base_url}/wp-json/wc/store/v1/products?per_page=50&page={page}"
        batch = []
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=30) as r:
                    batch = json.loads(r.read().decode("utf-8"))
                break
            except Exception as e:
                if attempt == 3:
                    raise e
                time.sleep(2.0 * (attempt + 1))
        if not batch:
            break
        raw_items.extend(batch)
        if len(batch) < 50:
            break
        time.sleep(0.4)

    parsed = []
    skipped_stock = 0
    skipped_blocked = 0
    skipped_other = 0

    for p in raw_items:
        if not p.get("is_in_stock"):
            skipped_stock += 1
            continue
        mx = (p.get("add_to_cart") or {}).get("maximum")
        if mx is not None and mx < min_stock:
            skipped_stock += 1
            continue
        stock_val = min(mx, 50) if (mx is not None and mx > 0) else 12

        pr = p.get("prices") or {}
        mu = int(pr.get("currency_minor_unit") or 2)
        price_usd = int(pr.get("price") or 0) / (10 ** mu)
        if price_usd < min_usd:
            skipped_other += 1
            continue

        name = html_lib.unescape(p.get("name") or "").strip()
        name = re.sub(r"\s+", " ", name)
        cats_raw = [html_lib.unescape(c.get("name") or "") for c in (p.get("categories") or [])]
        api_brands = [html_lib.unescape(b.get("name") or "") for b in (p.get("brands") or [])]
        full_check = f"{name} {' '.join(api_brands)} {' '.join(cats_raw)}"

        if BLOCKED_RE.search(full_check):
            skipped_blocked += 1
            continue
        if NON_TIRE_RE.search(full_check):
            skipped_other += 1
            continue

        brand = extract_brand(name, api_brands)
        if not brand or BLOCKED_RE.search(brand):
            skipped_other += 1
            continue

        # Extraer medida
        m_sz = re.search(
            r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?(?:LT)?\b"
            r"|\b(?:LT)?\d{2}(?:\.\d)?\s*X\s*\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT)?\b"
            r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
            r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?\s*-\s*\d{1,2}(?:\.\d)?\b"
            r"|\b\d{2,3}/\d{2,3}-\d{2}(?:\.\d)?\b",
            name,
            re.I,
        )
        if not m_sz:
            skipped_other += 1
            continue
        size = clean_display_size(m_sz.group(0))

        # Extraer modelo limpio (quitar medida y marca)
        tmp = re.sub(re.escape(m_sz.group(0)), "", name, count=1, flags=re.I)
        # Quitar también cualquier variante de marca (ej FRZTRAC, MINELL, ZEXTOU)
        for alias, canon in BRAND_FIX.items():
            if canon == brand:
                tmp = re.sub(rf"\b{re.escape(alias)}\b", "", tmp, count=1, flags=re.I)
        tmp = re.sub(rf"\b{re.escape(brand)}\b", "", tmp, count=1, flags=re.I)
        model = re.sub(r"\s+", " ", tmp).strip(" -/.|")
        # Normalizar capitalización si viene todo minúscula
        if model and model == model.lower():
            model = model.upper()
        if not model or len(model) < 2:
            # Usar categoría A/T, M/T, H/T o Touring si el título solo traía marca y medida
            if any("M/T" in c.upper() for c in cats_raw):
                model = "M/T"
            elif any("A/T" in c.upper() for c in cats_raw):
                model = "A/T"
            elif any("H/T" in c.upper() for c in cats_raw):
                model = "H/T"
            else:
                model = "Touring"

        # Foto
        imgs = p.get("images") or []
        img_url = encode_image_url(imgs[0].get("src") or "") if imgs else None
        if not img_url:
            skipped_other += 1
            continue

        cat, cats = classify_category(name, model, size, cats_raw)
        price_ars = calc_price_ars(price_usd, cat)

        cat_label = {
            "autos": "auto",
            "camionetas": "camioneta y utilitario",
            "suv": "SUV y camioneta",
            "camiones": "camión y transporte pesado",
            "agricolas": "maquinaria agrícola",
            "industriales": "maquinaria industrial",
        }.get(cat, "vehículo")

        desc = (
            f"Neumático {brand.title()} {model} medida {size}, ideal para {cat_label}. "
            f"Excelente relación precio-calidad, gran agarre en seco y mojado y larga vida útil. "
            f"Disponible en Le Radial con 15% OFF por transferencia, 6 cuotas fijas y envíos a todo el país."
        )

        parsed.append({
            "source": source_name,
            "url": p.get("permalink") or f"{base_url}/?p={p.get('id')}",
            "title": name,
            "brand": brand,
            "model": model,
            "size": size,
            "category": cat,
            "categories": cats,
            "price_usd": round(price_usd, 2),
            "price_ars": price_ars,
            "stock": stock_val,
            "image_url": img_url,
            "description": desc,
        })

    print(
        f"      {source_name}: total={len(raw_items)} | válidas={len(parsed)} | "
        f"descartadas_stock(<{min_stock})={skipped_stock} | xbri_bloqueadas={skipped_blocked} | otras={skipped_other}"
    )
    return parsed


def fetch_all_leradial() -> list[dict]:
    print("[2/3] Descargando catálogo en vivo de Le Radial (zentoxxhovjnqytrngrr)...")
    all_rows = []
    offset = 0
    while True:
        url = (
            f"{SUPABASE_URL}/rest/v1/products"
            f"?select=id,brand,model,size,category,categories,price_ars,stock,image_url,description,slug,is_active"
            f"&order=id.asc"
        )
        req = urllib.request.Request(
            url,
            headers={
                "apikey": SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
                "Range": f"{offset}-{offset + 999}",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.loads(resp.read().decode("utf-8"))
        if not batch:
            break
        all_rows.extend(batch)
        if len(batch) < 1000:
            break
        offset += 1000
    print(f"      Total productos en Le Radial: {len(all_rows)}")
    return all_rows


def match_and_build(items: list[dict], lr_rows: list[dict]):
    print("[3/3] Cruzando Protyres (4+ u.) + Neupar vs Le Radial...")
    lr_index: dict[tuple[str, str], list[dict]] = {}
    lr_by_slug: dict[str, dict] = {}
    existing_slugs = set()

    for r in lr_rows:
        if r.get("slug"):
            sl = r["slug"].lower()
            existing_slugs.add(sl)
            lr_by_slug[sl] = r
        key = (norm_brand(r.get("brand", "")), norm_size(r.get("size", "")))
        r["_tokens"] = model_tokens(r.get("model", ""), r.get("brand", ""))
        r["_rf"] = bool(RUNFLAT_RE.search(f"{r.get('model','')} {r.get('size','')}"))
        r["_cargo_c"] = bool(CARGO_C_RE.search(f"{r.get('model','')} {r.get('size','')}"))
        lr_index.setdefault(key, []).append(r)

    # Deduplicar combo Protyres+Neupar primero (si ambos tienen misma marca+medida+modelo similar, queda el más barato!)
    items_sorted = sorted(items, key=lambda x: x["price_ars"])
    deduped = []
    seen_combo = []
    for it in items_sorted:
        nb = norm_brand(it["brand"])
        ns = norm_size(it["size"])
        toks = model_tokens(it["model"], it["brand"])
        rf = bool(RUNFLAT_RE.search(f"{it['model']} {it['size']}"))
        cc = bool(CARGO_C_RE.search(f"{it['model']} {it['size']}"))
        is_dup = False
        for prev in seen_combo:
            if prev[0] == nb and prev[1] == ns and prev[3] == rf and prev[4] == cc:
                pt = prev[2]
                if not toks or not pt:
                    is_dup = True
                    break
                inter = toks & pt
                if inter and (len(inter) / len(toks | pt) >= 0.5 or toks <= pt or pt <= toks):
                    is_dup = True
                    break
        if not is_dup:
            seen_combo.append((nb, ns, toks, rf, cc))
            deduped.append(it)

    print(f"      Combo deduplicado (priorizando precio más bajo): {len(deduped)} cubiertas (desde {len(items)})")

    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}
    matched_urls = set()

    for it in deduped:
        cand_slug = slugify(f"{it['brand']}-{it['model']}-{it['size']}")
        if cand_slug in lr_by_slug:
            r_ex = lr_by_slug[cand_slug]
            matched_urls.add(it["url"])
            matched_lr_best[r_ex["id"]] = (1.0, r_ex, it)
            continue

        nb = norm_brand(it["brand"])
        ns = norm_size(it["size"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        a_toks = model_tokens(it["model"], it["brand"])
        a_rf = bool(RUNFLAT_RE.search(f"{it['model']} {it['size']}"))
        a_cargo_c = bool(CARGO_C_RE.search(f"{it['model']} {it['size']}"))

        best = []
        for r in candidates:
            if r["_rf"] != a_rf or r["_cargo_c"] != a_cargo_c:
                continue
            lr_toks = r["_tokens"]
            if not a_toks or not lr_toks:
                continue
            inter = a_toks & lr_toks
            if not inter:
                continue
            jacc = len(inter) / len(a_toks | lr_toks)
            a_nums = {t for t in a_toks if re.search(r"\d", t)}
            lr_nums = {t for t in lr_toks if re.search(r"\d", t)}
            if a_nums != lr_nums and not (a_nums and lr_nums and (a_nums <= lr_nums or lr_nums <= a_nums) and jacc >= 0.65):
                continue
            if jacc >= 0.55 or (len(inter) >= 2 and len(inter) / min(len(a_toks), len(lr_toks)) >= 0.80):
                best.append((jacc, r))

        if best:
            matched_urls.add(it["url"])
            best.sort(key=lambda x: x[0], reverse=True)
            top = best[0][0]
            for sc, r in best:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and it["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, it)

    updates = []
    skipped_higher = 0
    for lr_id, (sc, r, it) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = it["price_ars"]
        if old_price > 0 and new_price >= old_price - 500:
            skipped_higher += 1
            continue
        upd = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "source": it["source"],
            "usd": it["price_usd"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "diff_ars": new_price - old_price,
        }
        if not r.get("image_url") and it["image_url"]:
            upd["image_url"] = it["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = it["description"]
        updates.append(upd)

    inserts = []
    for it in deduped:
        if it["url"] in matched_urls:
            continue
        slug = slugify(f"{it['brand']}-{it['model']}-{it['size']}")
        if not slug or slug in existing_slugs:
            continue
        existing_slugs.add(slug)
        inserts.append({
            "brand": it["brand"],
            "model": it["model"],
            "size": it["size"],
            "category": it["category"],
            "categories": it["categories"],
            "price_ars": it["price_ars"],
            "stock": it["stock"],
            "image_url": it["image_url"],
            "description": it["description"],
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
            "_source": it["source"],
            "_usd": it["price_usd"],
        })

    updates.sort(key=lambda x: x["diff_ars"])
    ins_cats = dict(Counter(x["category"] for x in inserts))
    ins_sources = dict(Counter(x["_source"] for x in inserts))
    ins_brands = Counter(x["brand"] for x in inserts).most_common(15)
    upd_sources = dict(Counter(x["source"] for x in updates))

    print(f"      Coincidencias totales: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio: {len(updates)} (por origen: {upd_sources})")
    print(f"        - Respetadas sin tocar (Le Radial ya era más barato): {skipped_higher}")
    print(f"      Modelos NUEVOS para importar: {len(inserts)} (por origen: {ins_sources})")
    print(f"        - Por categoría: {ins_cats}")
    print(f"        - Top marcas nuevas: {dict(ins_brands)}")

    print("\n      TOP 15 BAJADAS:")
    for u in updates[:15]:
        print(f"        [{u['source']:8s}] {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (USD {u['usd']:.2f}) | Dif: ${u['diff_ars']:,}")

    print("\n      TOP 10 NUEVAS MÁS ECONÓMICAS:")
    for ins in sorted(inserts, key=lambda x: x["price_ars"])[:10]:
        print(f"        [{ins['_source']:8s}] {ins['brand']} {ins['model']} ({ins['size']}) [{ins['category']}]: ${ins['price_ars']:,} lista / ${round(ins['price_ars']*0.85):,} transf (USD {ins['_usd']:.2f} · stk {ins['stock']})")

    clean_inserts = [{k: v for k, v in ins.items() if not k.startswith("_")} for ins in inserts]

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = "protyres-neupar-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "protyres.com.py + neupar.com.py",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_ars_usd": ARS_PER_USD,
        "summary": {
            "total_source": len(deduped),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
            "inserts_count": len(clean_inserts),
            "inserts_by_source": ins_sources,
            "inserts_by_category": ins_cats,
        },
        "top_drops": [
            {
                "brand": u["brand"],
                "model": u["model"],
                "size": u["size"],
                "old_price_ars": u["old_price_ars"],
                "new_price_ars": u["price_ars"],
                "diff_ars": u["diff_ars"],
            }
            for u in updates[:15]
        ],
        "updates": [
            {k: v for k, v in u.items() if k in ("id", "price_ars", "image_url", "description")}
            for u in updates
        ],
        "inserts": clean_inserts,
    }
    sync_path = out_dir / "protyres-neupar-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261206040000_sync_protyres_neupar.sql"
    lines = [
        f"-- Sincronización Protyres (4+ u.) + Neupar PY (1 USD = {ARS_PER_USD} ARS) | Updates: {len(updates)} | Inserts: {len(clean_inserts)}",
        "BEGIN;",
        "",
    ]
    for u in updates:
        sets = [f"price_ars = {u['price_ars']}", "updated_at = now()"]
        if u.get("image_url"):
            sets.append(f"image_url = {sql_str(u['image_url'])}")
        if u.get("description"):
            sets.append(f"description = {sql_str(u['description'])}")
        lines.append(f"UPDATE public.products SET {', '.join(sets)} WHERE id = {sql_str(u['id'])};")
    lines.append("")
    for ins in clean_inserts:
        cats_arr = "ARRAY[" + ",".join(sql_str(c) for c in ins["categories"]) + "]::text[]"
        lines.append(
            "INSERT INTO public.products (brand, model, size, category, categories, price_ars, stock, image_url, description, is_active, is_featured, free_shipping, slug) "
            f"SELECT {sql_str(ins['brand'])}, {sql_str(ins['model'])}, {sql_str(ins['size'])}, "
            f"{sql_str(ins['category'])}, {cats_arr}, {ins['price_ars']}, {ins['stock']}, "
            f"{sql_str(ins['image_url'])}, {sql_str(ins['description'])}, true, false, false, {sql_str(ins['slug'])} "
            f"WHERE NOT EXISTS (SELECT 1 FROM public.products WHERE slug = {sql_str(ins['slug'])});"
        )
    lines.append("")
    lines.append("COMMIT;")
    mig_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"      -> {mig_path} ({mig_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    raw_cache = ROOT / "scripts" / "protyres_neupar_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/3] Usando caché local {raw_cache}...")
        items = json.loads(raw_cache.read_text(encoding="utf-8"))
    else:
        print("[1/3] Descargando Protyres (stock >= 4) y Neupar (stock full)...")
        pro = fetch_wc_store("https://protyres.com.py", "Protyres", min_stock=4, min_usd=10.0)
        neu = fetch_wc_store("https://neupar.com.py", "Neupar", min_stock=4, min_usd=10.0)
        items = pro + neu
        raw_cache.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
    lr = fetch_all_leradial()
    match_and_build(items, lr)
    print("\n¡Listo!")
