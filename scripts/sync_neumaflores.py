#!/usr/bin/env python3
"""
Descarga el catálogo público de neumáticos de neumaflores.com.ar (/collections/neumaticos),
lo cruza contra la base de datos en vivo de leradial.com.ar (Supabase) y genera:
  1. public/data/neumaflores-sync.json  -> payload listo para aplicar desde /admin
  2. supabase/migrations/20261205140000_sync_neumaflores_prices.sql -> migración SQL equivalente
  3. reporte CSV/JSON de diferencias en scripts/neumaflores_reporte.json

Regla de precio:
  - Igualar en Transferencia: Le Radial muestra 15% OFF sobre price_ars (Lista).
  - price_ars = round((neumaflores_efectivo / 0.85) / 100) * 100
  - Se excluyen estrictamente XBRI y Sunset Tires.
"""

import concurrent.futures
import html as html_lib
import json
import os
import re
import time
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUPABASE_URL = "https://zentoxxhovjnqytrngrr.supabase.co"
SUPABASE_ANON_KEY = (
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
    "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplbnRveHhob3ZqbnF5dHJuZ3JyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMTU0NTksImV4cCI6MjEwNjU5MTQ1OX0."
    "cVLFCOGmtv1Ra6V8mdZ84eLM3VvlHqneMpmtdBqgcP8"
)
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; LeRadialPriceSync/1.0)"}

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)

BRAND_ALIASES = {
    "bf goodrich": "bfgoodrich",
    "bfgoodrich": "bfgoodrich",
    "west lake": "westlake",
    "westlake": "westlake",
    "gt radial": "gtradial",
    "gtradial": "gtradial",
    "general tire": "general",
    "general": "general",
    "formula (pirelli)": "formula",
    "formula": "formula",
    "double star": "doublestar",
    "doublestar": "doublestar",
    "good year": "goodyear",
    "goodyear": "goodyear",
    "ling long": "linglong",
    "linglong": "linglong",
    "wind force": "windforce",
    "windforce": "windforce",
    "fire max": "firemax",
    "firemax": "firemax",
    "max trek": "maxtrek",
    "maxtrek": "maxtrek",
    "good ride": "goodride",
    "goodride": "goodride",
    "sun full": "sunfull",
    "sunfull": "sunfull",
    "tvs eurogrip": "tvs",
}


def strip_accents(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn"
    )


def norm_brand(b: str) -> str:
    b = strip_accents(b or "").lower().strip()
    b = re.sub(r"\s+", " ", b)
    if b in BRAND_ALIASES:
        return BRAND_ALIASES[b]
    b_compact = re.sub(r"[^a-z0-9]", "", b)
    return BRAND_ALIASES.get(b_compact, b_compact)


def norm_size(s: str) -> str:
    """Normaliza medidas métricas, comerciales, flotación, industriales, agro y motos."""
    raw = strip_accents(s or "").upper().strip()
    raw = raw.replace(",", ".").replace("–", "-").replace("—", "-")
    # Flotation: 31X10.50R15, 33X12.5R18, LT31X10.50 R15
    m = re.search(r"(\d{2})\s*[X/]\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    # Metric: 225/55 R17, 225/55ZR17, 195/70R15C, LT265/70R16
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}"
    # Bias moto / industrial slash-dash: 130/70-16, 16/70-24, 90/90-18
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*-\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}-{m.group(3)}"
    # Commercial / OTR / radial without aspect ratio: 195R14C, 7.50R16, 11R22.5, 29.5R25, 17.5R25
    m = re.search(r"(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}R{m.group(2)}"
    # Industrial / Agro / Forklift / Moto dash: 17.5-25, 20.5-25, 19.5L-24, 14-17.5, 18X7-8, 6.00-9, 2.75-18
    m = re.search(r"(\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?)\s*-\s*(\d{1,2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}-{m.group(2)}"
    return re.sub(r"\s+", "", raw)


def clean_display_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = re.sub(r"\b\d{1,2}PR\b", "", raw)
    raw = re.sub(r"\s+([ZVP]?R)", r"\1", raw)
    raw = re.sub(r"\s+", " ", raw).strip()
    return raw


NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2",
    "bmw", "mercedes", "benz", "audi", "porsche", "vw", "volkswagen", "volvo", "tesla",
    "ferrari", "amg", "alfa", "romeo", "jaguar", "maserati", "bentley", "aston", "martin",
    "owl", "wl", "rwl", "bsw", "tl", "tt", "lt", "ltr", "c", "pr", "p", "neumatico",
    "neumaticos", "cubierta", "cubiertas", "fr", "mfs", "fsl", "rp", "si", "seal",
    "inside", "s-i", "ncs", "pn", "pncs", "hl", "b", "j", "lr", "t0",
    "t1", "k1", "k2", "star", "extra", "load", "reforzada", "reforzado",
    "8pr", "10pr", "6pr", "12pr", "14pr", "16pr", "18pr", "20pr", "8p", "10p", "6p",
}

RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|rf|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_RE = re.compile(r"(?:\bLT\b|R\d{2}(?:\.\d)?C\b)", re.I)


def is_runflat(text: str) -> bool:
    return bool(RUNFLAT_RE.search(text or ""))


def is_cargo(text: str) -> bool:
    return bool(CARGO_RE.search(text or ""))


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b and s.startswith(b):
        s = s[len(b):]
    # Remove sizes embedded in model
    s = re.sub(r"\b\d{3}\s*/\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    # Remove load/speed ratings like 97w, 99(y), 104/102s, 112/109r, 91v
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    # Remove ply ratings like 10pr, 8l
    s = re.sub(r"\b\d{1,2}(?:pr|p|l)\b", " ", s)
    # Normalize A/T -> at, H/T -> ht, M/T -> mt, T/A -> ta, R/T -> rt
    s = re.sub(r"\b([ahmtr])\s*/\s*([ta])\b", r"\1\2", s)
    # Remove punctuation
    s = re.sub(r"[^a-z0-9]+", " ", s)
    tokens = [t for t in s.split() if t and t not in NOISE_TOKENS and len(t) > 0]
    return set(tokens)


def infer_category(model: str, size: str, full_title: str = "", collection: str = "") -> tuple[str, list[str]]:
    text = f"{model} {size} {full_title}".upper()
    ns = norm_size(size)
    rim_m = re.search(r"R(\d{2}(?:\.\d)?)", ns)
    rim = float(rim_m.group(1)) if rim_m else 15.0
    width_m = re.match(r"(\d{3})/", ns)
    width = int(width_m.group(1)) if width_m else 0

    if collection == "neumaticos-de-moto" or re.search(r"\b(MOTO|SCOOTER|ENDURO|MOTOCROSS|DIABLO|PILOT ROAD|PILOT STREET|ROAD 6|STARCROSS|CITY GRIP|TOURANCE|ANAKEE|SERVIS)\b", text) or re.match(r"^(?:80|90|100|110|120|130|140|150|160)/\d{2}-\d{2}", ns) or re.match(r"^[234]\.\d{2}-\d{2}\b", ns):
        # El trigger validate_product_categories() en producción acepta 'autos' y el frontend/server los clasifica en 'motos'
        return "autos", ["autos"]
    if collection in ("neumaticos-industriales", "neumaticos-de-autoelevador") or re.search(r"\b(L-?2D?|L-?3A?|L-?5|E-?3|G-?2|R-?4|GLR08|GLR09|CL619|FORKLIFT|SKID|OTR|AUTOELEVADOR)\b", text) or re.search(r"\b(16/70-2[04]|17\.5-?R?25|20\.5-?R?25|23\.5-?R?25|29\.5-?R?25|19\.5L-24|14-17\.5|10-16\.5|12-16\.5|18X7-8|28X9-15|6\.00-9|7\.00-12)\b", text):
        return "industriales", ["industriales"]
    if re.search(r"\b(FARM|AGRI|IMPLEMENT|11L|12\.5L|18\.4-|23\.1-|14\.9-|16\.9-)\b", text):
        return "agricolas", ["agricolas"]
    if collection == "neumaticos-camion" or rim in (17.5, 19.5, 22.5, 24.5) or re.search(r"\b(295/80|315/80|275/80|385/65|11R22|12R22|10\.00R20|7\.50R16|7\.50-16)\b", ns):
        return "camiones", ["camiones"]
    if re.search(r"\b(A/T|AT|AT3|M/T|MT|R/T|RT|MUD|ALL TERRAIN|WRANGLER|SCORPION ATR|DUELER|DESTINATION|OPEN COUNTRY|GEOLANDAR|WILDPEAK|GRABBER|DISCOVERER|KO2|KO3|KM3|RUGGED|TERRA|ADVENTURO)\b", text):
        if width >= 235 or rim >= 16 or "LT" in text or "X" in ns:
            return "camionetas", ["camionetas", "suv"]
        return "suv", ["suv", "camionetas"]
    if re.search(r"\b(CARGO|VAN|CHRONO|AGILIS|TRANSPORTER|PORTRAN|VANTRA|CARRIER|CITYNET|LT\d|R1[456]C|\d{2}C\b)\b", text):
        return "camionetas", ["camionetas"]
    if re.search(r"\b(SUV|4X4|SCORPION|CROSSCONTACT|DUELER|ALENZA|CRUGEN|LATITUDE)\b", text):
        return "suv", ["suv"]
    if re.search(r"\b(PILOT SPORT|SPORT CUP|POTENZA|P ZERO|ADVAN|EAGLE F1|VENTUS|PRIMACY|TURANZA|BLUEARTH|ECOCONTACT|POWERCONTACT)\b", text):
        return "autos", ["autos"]
    if width >= 235 and rim >= 17:
        return "suv", ["suv", "autos"]
    return "autos", ["autos"]


def fix_nf_item(nf: dict) -> dict:
    """Corrige casos donde data-medida traía el índice de carga (ej. 121/118S) o model vacío."""
    med = nf.get("medida", "").strip()
    model = nf.get("model", "").strip()
    full_title = nf.get("full_title", "").strip()
    brand = nf.get("brand", "").strip()

    # Si medida parece índice de carga (ej. 121/118S) o no tiene R / - / X, buscar la medida real en model/full_title
    if re.match(r"^\d{2,3}/\d{2,3}[A-Z]{1,2}$", med, re.I) or not re.search(r"(?:R\d{2}|-\d{2}|X\d)", med, re.I):
        m_real = re.search(
            r"\b(?:LT)?\d{3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?\b|\b(?:LT)?\d{3}\s*R\s*\d{2}C?\b|\b\d{2}X\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}\b|\b\d{1,2}(?:\.\d{1,2})?/\d{2}-\d{2}\b|\b\d{1,2}\.\d{2}-\d{2}(?:\.\d)?\b",
            f"{model} {full_title}",
            re.I,
        )
        if m_real:
            real_med = m_real.group(0).strip()
            old_med = med
            med = real_med
            if old_med and old_med not in nf.get("load_speed", ""):
                nf["load_speed"] = f"{nf.get('load_speed', '')} {old_med}".strip()
            model = re.sub(re.escape(real_med), "", model, flags=re.I).strip()
            model = re.sub(r"\s+", " ", model)

    if not model and full_title:
        tmp = re.sub(rf"^{re.escape(brand)}\s+", "", full_title, flags=re.I).strip()
        if med:
            tmp = re.sub(re.escape(med), "", tmp, flags=re.I).strip()
        model = re.sub(r"\s+", " ", tmp).strip()

    nf["medida"] = med
    nf["model"] = model
    return nf


def slugify(text: str) -> str:
    s = strip_accents(text or "").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:110]


def calc_list_price_from_nf_cash(cash_ars: float) -> int:
    # Igualar en transferencia (Le Radial aplica 15% OFF sobre price_ars)
    return int(round((cash_ars / 0.85) / 100.0) * 100)


def parse_collection_page(page: int, collection: str = "neumaticos") -> tuple[list[dict], int]:
    url = f"https://neumaflores.com.ar/collections/{collection}?page={page}"
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = resp.read().decode("utf-8", "ignore")
            break
        except Exception as e:
            if attempt == 2:
                print(f"[WARN] {collection} page {page} failed: {e}")
                return [], 0
            time.sleep(1.5 * (attempt + 1))

    pages = [int(p) for p in re.findall(r"page=(\d+)", body)]
    max_page = max(pages) if pages else page

    cards = re.findall(r'<article[^>]*class="nfc[^"]*"[^>]*>.*?</article>', body, re.S)
    items = []
    for c in cards:
        med_m = re.search(r'data-medida="([^"]*)"', c)
        href_m = re.search(r'class="nfc__media"\s+href="([^"]*)"', c)
        img_m = re.search(r'class="nfc__media"[^>]*>\s*<img[^>]*src="([^"]*)"', c)
        alt_m = re.search(r'class="nfc__media"[^>]*>\s*<img[^>]*alt="([^"]*)"', c)
        brand_m = re.search(r'class="nfc__v[^"]*"[^>]*>.*?alt="([^"]+)"', c, re.S)
        if not brand_m:
            brand_m = re.search(r'class="nfc__v[^"]*"[^>]*>(.*?)</p>', c, re.S)
        mod_m = re.search(r'class="nfc__t-mod"[^>]*>(.*?)</span>', c, re.S)
        line_m = re.search(r'class="nfc__t-line"[^>]*>(.*?)</span>', c, re.S)
        unit_m = re.search(r'data-unit="(\d+)"', c)
        cash_m = re.search(r'data-cash="(\d+)"', c)
        id_m = re.search(r'name="id"\s+value="(\d+)"', c)

        brand = html_lib.unescape(re.sub(r"<[^>]+>", "", brand_m.group(1)).strip()) if brand_m else ""
        model = html_lib.unescape(re.sub(r"<[^>]+>", "", mod_m.group(1)).strip()) if mod_m else ""
        line = html_lib.unescape(re.sub(r"<[^>]+>", "", line_m.group(1)).strip()) if line_m else ""
        medida = html_lib.unescape(med_m.group(1).strip()) if med_m else ""
        full_title = html_lib.unescape(alt_m.group(1).strip()) if alt_m else f"{brand} {model} {line}".strip()
        href = href_m.group(1).strip() if href_m else ""
        image = img_m.group(1).strip() if img_m else ""
        if image and "?width=" in image:
            image = re.sub(r"\?width=\d+", "?width=800", image)

        cash_ars = round(int(cash_m.group(1)) / 100.0) if cash_m else 0
        unit_ars = round(int(unit_m.group(1)) / 100.0) if unit_m else 0

        if cash_ars <= 0:
            p_cash = re.search(r'nfc__ap-cash.*?nfc__ap-price">\$([\d\.]+)', c, re.S)
            if p_cash:
                cash_ars = int(p_cash.group(1).replace(".", ""))
        if unit_ars <= 0:
            p_card = re.search(r'nfc__ap-card.*?nfc__ap-price">\$([\d\.]+)', c, re.S)
            if p_card:
                unit_ars = int(p_card.group(1).replace(".", ""))

        in_stock = bool(id_m)

        load_speed = ""
        if line and medida:
            rem = line.replace(medida, "").strip()
            load_speed = rem

        if not brand and full_title:
            brand = full_title.split()[0]
        if not medida:
            m_sz = re.search(
                r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?\b"
                r"|\b(?:LT)?\d{2}X\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}\b"
                r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
                r"|\b\d{2,3}/\d{2,3}-\d{2}(?:\.\d)?\b"
                r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?-\d{1,2}(?:\.\d)?\b",
                f"{line} {full_title}",
                re.I,
            )
            if m_sz:
                medida = m_sz.group(0).strip()

        if BLOCKED_RE.search(f"{brand} {model} {href}"):
            continue
        if cash_ars <= 0 or not brand or not medida:
            continue

        items.append({
            "nf_id": id_m.group(1) if id_m else "",
            "url": href,
            "collection": collection,
            "brand": brand,
            "model": model,
            "load_speed": load_speed,
            "medida": medida,
            "full_title": full_title,
            "cash_ars": cash_ars,
            "card_ars": unit_ars,
            "in_stock": in_stock,
            "image_url": image,
        })
    return items, max_page


def fetch_all_neumaflores() -> list[dict]:
    print("[1/4] Descargando colecciones de neumáticos de Neumaflores (general + industriales + autoelevador + motos + camión)...")
    first_items, max_page = parse_collection_page(1, "neumaticos")
    print(f"      /collections/neumaticos -> {max_page} páginas (página 1 trajo {len(first_items)} cubiertas)")
    all_items = list(first_items)

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futures = {ex.submit(parse_collection_page, p, "neumaticos"): p for p in range(2, max_page + 1)}
        done = 1
        for fut in concurrent.futures.as_completed(futures):
            items, _ = fut.result()
            all_items.extend(items)
            done += 1
            if done % 25 == 0 or done == max_page:
                print(f"      Progreso: {done}/{max_page} páginas ({len(all_items)} cubiertas)...")

    # Colecciones especializadas (industriales, autoelevador, motos, camión)
    for extra_col in ("neumaticos-industriales", "neumaticos-de-autoelevador", "neumaticos-de-moto", "neumaticos-camion"):
        p1_items, extra_max = parse_collection_page(1, extra_col)
        all_items.extend(p1_items)
        for p in range(2, extra_max + 1):
            more, _ = parse_collection_page(p, extra_col)
            all_items.extend(more)
        print(f"      /collections/{extra_col} -> {extra_max} pág(s), {len(p1_items)}+ cubiertas")

    seen = set()
    unique = []
    for it in all_items:
        key = it["url"] or f"{norm_brand(it['brand'])}|{norm_size(it['medida'])}|{it['model'].lower()}"
        if key in seen:
            continue
        seen.add(key)
        unique.append(it)
    print(f"      Total Neumaflores descargadas (únicas, válidas, sin XBRI): {len(unique)}")
    return unique


def fetch_all_leradial() -> list[dict]:
    print("[2/4] Descargando catálogo actual de Le Radial (zentoxxhovjnqytrngrr)...")
    all_rows = []
    page_size = 1000
    offset = 0
    while True:
        url = (
            f"{SUPABASE_URL}/rest/v1/products"
            f"?select=id,brand,model,size,category,categories,price_ars,stock,image_url,slug,is_active"
            f"&order=id.asc"
        )
        req = urllib.request.Request(
            url,
            headers={
                "apikey": SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
                "Range": f"{offset}-{offset + page_size - 1}",
                "Prefer": "count=exact",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.loads(resp.read().decode("utf-8"))
        if not batch:
            break
        all_rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size

    # Exclude XBRI / Sunset
    filtered = [r for r in all_rows if not BLOCKED_RE.search(f"{r.get('brand','')} {r.get('model','')} {r.get('slug','')}")]
    print(f"      Total Le Radial (sin XBRI/Sunset): {len(filtered)} (total bruto en DB: {len(all_rows)})")
    return filtered


def match_catalogs(nf_items: list[dict], lr_rows: list[dict]):
    print("[3/4] Cruzando Neumaflores vs Le Radial por Marca + Medida + Modelo...")
    # Index Le Radial by (norm_brand, norm_size) and by exact slug
    lr_index: dict[tuple[str, str], list[dict]] = {}
    lr_by_slug: dict[str, dict] = {}
    existing_slugs = set()
    for r in lr_rows:
        if r.get("slug"):
            s_low = r["slug"].lower()
            existing_slugs.add(s_low)
            lr_by_slug[s_low] = r
        key = (norm_brand(r.get("brand", "")), norm_size(r.get("size", "")))
        r["_tokens"] = model_tokens(r.get("model", ""), r.get("brand", ""))
        r["_rf"] = is_runflat(f"{r.get('model', '')} {r.get('size', '')}")
        r["_cargo"] = is_cargo(f"{r.get('model', '')} {r.get('size', '')}")
        lr_index.setdefault(key, []).append(r)

    # For each Le Radial row, keep best Neumaflores match (if multiple NF entries match same LR row, pick closest/lowest cash)
    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}  # lr_id -> (score, lr_row, nf_item)
    matched_nf_urls = set()

    nf_items = [fix_nf_item(dict(x)) for x in nf_items]
    nf_items = [x for x in nf_items if x.get("model") and x.get("medida") and x.get("brand")]

    for nf in nf_items:
        # 1) Direct exact slug match first (guarantees idempotency on re-runs!)
        brand_clean_tmp = nf["brand"].strip().upper()
        model_full_tmp = f"{nf['model']} {nf['load_speed']}".strip() if nf["load_speed"] else nf["model"].strip()
        size_clean_tmp = clean_display_size(nf["medida"])
        cand_slug = slugify(f"{brand_clean_tmp}-{model_full_tmp}-{size_clean_tmp}")
        if cand_slug in lr_by_slug:
            r_exact = lr_by_slug[cand_slug]
            matched_nf_urls.add(nf["url"])
            matched_lr_best[r_exact["id"]] = (1.0, r_exact, nf)
            continue

        nb = norm_brand(nf["brand"])
        ns = norm_size(nf["medida"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        nf_toks = model_tokens(nf["model"], nf["brand"])
        nf_rf = is_runflat(nf["full_title"])
        nf_cargo = is_cargo(f"{nf['medida']} {nf['full_title']}")
        best_matches = []
        for r in candidates:
            # RunFlat must strictly match RunFlat (prevents underpricing RunFlat tires!)
            if r["_rf"] != nf_rf:
                continue
            # Cargo/LT/C must strictly match Cargo/LT/C
            if r["_cargo"] != nf_cargo:
                continue

            lr_toks = r["_tokens"]
            if not nf_toks or not lr_toks:
                continue
            inter = nf_toks & lr_toks
            if not inter:
                continue
            union = nf_toks | lr_toks
            jacc = len(inter) / len(union)
            cov_nf = len(inter) / len(nf_toks)
            cov_lr = len(inter) / len(lr_toks)
            score = jacc

            # Any numeric token mismatch (e.g. ES32 vs AE51, Pilot Sport 4 vs 5, KO2 vs KO3) disqualifies match
            nf_nums = {t for t in nf_toks if re.search(r"\d", t)}
            lr_nums = {t for t in lr_toks if re.search(r"\d", t)}
            if nf_nums != lr_nums and not (nf_nums and lr_nums and (nf_nums <= lr_nums or lr_nums <= nf_nums) and jacc >= 0.75):
                continue

            if jacc >= 0.72 or (len(inter) >= 2 and cov_nf >= 0.8 and cov_lr >= 0.8):
                best_matches.append((score, r))

        if best_matches:
            matched_nf_urls.add(nf["url"])
            # Update all matching variants of that exact model in LR (e.g. duplicate rows or slight index variants)
            best_matches.sort(key=lambda x: x[0], reverse=True)
            top_score = best_matches[0][0]
            for score, r in best_matches:
                if score < top_score - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or score > prev[0] or (score == prev[0] and nf["cash_ars"] < prev[2]["cash_ars"]):
                    matched_lr_best[r["id"]] = (score, r, nf)

    updates = []
    diffs_down = []
    diffs_up = []
    unchanged = 0

    for lr_id, (score, r, nf) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = calc_list_price_from_nf_cash(nf["cash_ars"])
        diff = new_price - old_price
        old_cash = round(old_price * 0.85)
        new_cash = round(new_price * 0.85)
        cash_diff = new_cash - old_cash

        if abs(diff) < 500:
            unchanged += 1
            continue

        entry = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "old_price_ars": old_price,
            "new_price_ars": new_price,
            "nf_cash_ars": nf["cash_ars"],
            "old_cash_ars": old_cash,
            "new_cash_ars": new_cash,
            "diff_ars": diff,
            "cash_diff_ars": cash_diff,
            "nf_title": nf["full_title"],
            "match_score": round(score, 3),
        }
        updates.append(entry)
        if diff < 0:
            diffs_down.append(entry)
        else:
            diffs_up.append(entry)

    # New products from Neumaflores not in Le Radial
    inserts = []
    nf_items = [fix_nf_item(dict(x)) for x in nf_items]
    nf_items = [x for x in nf_items if x.get("model") and x.get("medida") and x.get("brand")]

    for nf in nf_items:
        if nf["url"] in matched_nf_urls:
            continue
        if not nf["in_stock"]:
            continue  # Solo importar modelos nuevos con stock en Neumaflores
        new_price = calc_list_price_from_nf_cash(nf["cash_ars"])
        if new_price <= 20000:
            continue

        brand_clean = nf["brand"].strip().upper()
        model_full = f"{nf['model']} {nf['load_speed']}".strip() if nf["load_speed"] else nf["model"].strip()
        size_clean = clean_display_size(nf["medida"])
        cat, cats = infer_category(model_full, size_clean, nf["full_title"], nf.get("collection", ""))

        base_slug = slugify(f"{brand_clean}-{model_full}-{size_clean}")
        if base_slug in existing_slugs:
            continue
        slug = base_slug
        existing_slugs.add(slug)

        inserts.append({
            "brand": brand_clean,
            "model": model_full,
            "size": size_clean,
            "category": cat,
            "categories": cats,
            "price_ars": new_price,
            "stock": 8,
            "image_url": nf["image_url"] or None,
            "description": f"Neumático {nf['brand']} {model_full} medida {size_clean}. Envío a todo el país y asesoramiento experto en Le Radial.",
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
            "nf_cash_ars": nf["cash_ars"],
        })

    diffs_down.sort(key=lambda x: x["diff_ars"])  # most negative first (biggest savings)
    diffs_up.sort(key=lambda x: x["diff_ars"], reverse=True)

    print(f"      Coincidencias totales en Le Radial: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio (estabas más caro): {len(diffs_down)}")
    print(f"        - Subidas de precio (estabas más barato): {len(diffs_up)}")
    print(f"        - Sin cambios (< $500): {unchanged}")
    print(f"      Modelos nuevos de Neumaflores con stock para importar: {len(inserts)}")
    print("\n      TOP 15 MAYORES BAJADAS (donde estabas mucho más caro):")
    for d in diffs_down[:15]:
        print(
            f"        {d['brand']} {d['model']} ({d['size']}): "
            f"Lista ${d['old_price_ars']:,} -> ${d['new_price_ars']:,} | "
            f"Transf ${d['old_cash_ars']:,} -> ${d['new_cash_ars']:,} (NF ${d['nf_cash_ars']:,}) | "
            f"Dif Lista: ${d['diff_ars']:,}"
        )

    return updates, inserts, {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "neumaflores_total": len(nf_items),
        "leradial_total": len(lr_rows),
        "matched_total": len(matched_lr_best),
        "updates_count": len(updates),
        "price_drops_count": len(diffs_down),
        "price_increases_count": len(diffs_up),
        "unchanged_count": unchanged,
        "inserts_count": len(inserts),
        "top_drops": diffs_down[:30],
        "top_increases": diffs_up[:15],
    }


def sql_str(v) -> str:
    if v is None:
        return "NULL"
    return "'" + str(v).replace("'", "''") + "'"


def write_outputs(updates: list[dict], inserts: list[dict], summary: dict):
    print("[4/4] Escribiendo payload JSON, reporte y migración SQL...")
    out_data_dir = ROOT / "public" / "data"
    out_data_dir.mkdir(parents=True, exist_ok=True)

    # Compact sync payload for /admin (keeps file small and fast)
    sync_payload = {
        "version": time.strftime("%Y%m%d-%H%M"),
        "generated_at": summary["generated_at"],
        "rule": "igualar_transferencia_div_085",
        "summary": {k: v for k, v in summary.items() if k not in ("top_drops", "top_increases")},
        "top_drops": summary["top_drops"][:15],
        "updates": [
            {"id": u["id"], "price_ars": u["new_price_ars"], "old_price_ars": u["old_price_ars"]}
            for u in updates
        ],
        "inserts": [
            {k: v for k, v in ins.items() if k != "nf_cash_ars"}
            for ins in inserts
        ],
    }

    sync_json_path = out_data_dir / "neumaflores-sync.json"
    sync_json_path.write_text(json.dumps(sync_payload, ensure_ascii=False), encoding="utf-8")
    print(f"      -> {sync_json_path} ({sync_json_path.stat().st_size / 1024:.1f} KB)")

    report_path = ROOT / "scripts" / "neumaflores_reporte.json"
    report_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"      -> {report_path}")

    # SQL migration (idempotent)
    mig_path = ROOT / "supabase" / "migrations" / "20261205140000_sync_neumaflores_prices.sql"
    lines = [
        "-- Sincronización de precios y catálogo nuevo desde Neumaflores (igualando precio Transferencia = NF Efectivo, price_ars = NF / 0.85)",
        f"-- Generado: {summary['generated_at']} | Updates: {len(updates)} | Inserts: {len(inserts)}",
        "BEGIN;",
        "",
    ]
    for u in updates:
        lines.append(
            f"UPDATE public.products SET price_ars = {u['new_price_ars']}, updated_at = now() "
            f"WHERE id = {sql_str(u['id'])};"
        )
    lines.append("")
    for ins in inserts:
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
    import sys
    raw_cache = ROOT / "scripts" / "neumaflores_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/4] Usando caché local {raw_cache}...")
        nf = json.loads(raw_cache.read_text(encoding="utf-8"))
    else:
        nf = fetch_all_neumaflores()
        raw_cache.write_text(json.dumps(nf, ensure_ascii=False), encoding="utf-8")
    lr = fetch_all_leradial()
    updates, inserts, summary = match_catalogs(nf, lr)
    write_outputs(updates, inserts, summary)
    print("\n¡Listo!")
