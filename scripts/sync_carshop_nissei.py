#!/usr/bin/env python3
"""
Descarga y cruza dos catálogos de Paraguay contra leradial.com.ar:
  1. CarShop (https://carshop.com.py/crm/public-api.php?action=catalog) -> económicas con foto + desc,
     marcando las mejores ofertas económicas en medidas variadas como is_featured=true para inicio.
  2. Nissei (https://nissei.com/py/accesorios-para-auto-moto/neumaticos-llantas-y-tren-delantero/cubiertas-para-auto)
     -> todas las marcas EXCEPTO XBRI / Sunset / motos / bicicletas, con foto HD y descripción real.

Fórmula Le Radial (1 ARS = 5 PYG):
  - Autos:               (PYG / 5 +  75.000) / 0.85 -> Precio Lista (Transf -15% = PYG/5 +  75.000)
  - Camionetas / SUV:    (PYG / 5 +  85.000) / 0.85 -> Precio Lista (Transf -15% = PYG/5 +  85.000)
  - Camiones:            (PYG / 5 + 100.000) / 0.85 -> Precio Lista (Transf -15% = PYG/5 + 100.000)
  - Agrícola/Industrial: (PYG / 5 + 170.000) / 0.85 -> Precio Lista (Transf -15% = PYG/5 + 170.000)

Regla de cruce:
  - Importa modelos nuevos (EXCLUYENTE: con foto real y descripción real).
  - Si coincide con una cubierta existente en Le Radial: SOLO baja precio si queda más barato (>= $500 abajo),
    y completa foto/descripción si faltaban.
"""

import concurrent.futures
import html as html_lib
import json
import re
import sys
import time
import unicodedata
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
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"}

PYG_PER_ARS = 5.0
SURCHARGE_BY_CAT = {
    "autos": 75000,
    "camionetas": 85000,
    "suv": 85000,
    "camiones": 100000,
    "agricolas": 170000,
    "industriales": 170000,
}

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
MOTO_BICI_NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|bicicleta|bici|mtb|bmx|ciclismo|camara|cámara|protector|valvula|válvula|llanta|amortiguador|taza|parche|inflador|compresor|aceite|bateria|batería|cuatriciclo|atv)\b",
    re.I,
)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|rf|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_RE = re.compile(r"(?:\bLT\b|R\d{2}(?:\.\d)?C\b)", re.I)

BRAND_ALIASES = {
    "bf goodrich": "bfgoodrich",
    "bfgoodrich": "bfgoodrich",
    "west lake": "westlake",
    "westlake": "westlake",
    "gt radial": "gtradial",
    "gtradial": "gtradial",
    "general tire": "general",
    "general": "general",
    "double star": "doublestar",
    "doublestar": "doublestar",
    "good year": "goodyear",
    "goodyear": "goodyear",
    "ling long": "linglong",
    "linglong": "linglong",
    "toyo tires": "toyo",
    "toyo": "toyo",
    "a-plus": "aplus",
    "aplus": "aplus",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "bmw", "mercedes", "benz", "audi", "porsche",
    "vw", "volkswagen", "volvo", "tesla", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "fr",
    "mfs", "fsl", "rp", "si", "seal", "inside", "hl", "b", "j", "lr", "extra", "load",
    "reforzada", "reforzado", "4pr", "6pr", "8pr", "10pr", "12pr", "14pr", "16pr",
    "18pr", "20pr", "4p", "6p", "8p", "10p", "12p", "14p", "16p", "18p", "20p", "set",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def norm_brand(b: str) -> str:
    b = strip_accents(b or "").lower().strip()
    b = re.sub(r"\s+", " ", b)
    if b in BRAND_ALIASES:
        return BRAND_ALIASES[b]
    c = re.sub(r"[^a-z0-9]", "", b)
    return BRAND_ALIASES.get(c, c)


def norm_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = raw.replace(",", ".").replace("–", "-").replace("—", "-")
    # Handle CarShop's weird "31.10/50R15" -> "31X10.5R15"
    m_cs = re.search(r"\b(3[012357])\.(\d{2})/(\d{2})\s*R\s*(\d{2})\b", raw)
    if m_cs:
        w = f"{m_cs.group(2)}.{m_cs.group(3)}".rstrip("0").rstrip(".")
        return f"{m_cs.group(1)}X{w}R{m_cs.group(4)}"
    m = re.search(r"(\d{2})\s*[X/]\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}"
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*-\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}-{m.group(3)}"
    m = re.search(r"(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}R{m.group(2)}"
    m = re.search(r"(\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?)\s*-\s*(\d{1,2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}-{m.group(2)}"
    return re.sub(r"\s+", "", raw)


def clean_display_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = re.sub(r"\b(3[012357])\.(\d{2})/(\d{2})\s*R\s*(\d{2})\b", r"\1X\2.\3R\4", raw)
    raw = re.sub(r"\s+([ZVP]?R)", r"\1", raw)
    return re.sub(r"\s+", " ", raw).strip()


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b and s.startswith(b):
        s = s[len(b):]
    s = re.sub(r"\b\d{3}\s*/\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    s = re.sub(r"\b\d{1,2}(?:pr|p|l)\b", " ", s)
    s = re.sub(r"\b([ahmtr])\s*/\s*([ta])\b", r"\1\2", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return {t for t in s.split() if t and t not in NOISE_TOKENS}


def slugify(text: str) -> str:
    s = strip_accents(text or "").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:110]


def fetch_url(url: str, retries: int = 3) -> str:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception as e:
            if attempt == retries - 1:
                raise e
            time.sleep(1.5 * (attempt + 1))
    return ""


def classify_category(title: str, size: str, vehicle_hint: str = "") -> tuple[str, list[str]]:
    text = strip_accents(f"{title} {size} {vehicle_hint}").upper()
    ns = norm_size(size)
    rim_m = re.search(r"R(\d{2}(?:\.\d)?)", ns)
    rim = float(rim_m.group(1)) if rim_m else 0.0
    width_m = re.match(r"(\d{3})/", ns)
    width = int(width_m.group(1)) if width_m else 0

    if (
        re.search(r"\b(AGR|AGRIC|TRACTOR|IMPLEMENT|ARROCER|FARM|LS-?2|R-?1W?|R-?2|F-?2|F-?3|I-?1)\b", text)
        or re.search(r"\b(11L|12\.5L|14\.9|16\.9|18\.4|23\.1|13\.6|12\.4|11\.2|600/50-22\.5)\b", ns)
    ):
        return "agricolas", ["agricolas"]

    if (
        re.search(r"\b(OTR|IND|INDUSTRIAL|VIAL|LOADER|FORKLIFT|AUTOELEVADOR|SKID|MACIZA|L-?2D?|L-?3A?|L-?5|E-?2|E-?3|G-?2|R-?4)\b", text)
        or re.search(r"\b(16/70-2[04]|17\.5-?R?25|20\.5-?R?25|23\.5-?R?25|29\.5-?R?25|19\.5L-24|14-17\.5|10-16\.5|12-16\.5|18X7-8|28X9-15)\b", ns)
    ):
        return "industriales", ["industriales"]

    if (
        re.search(r"\b(TBR|CAMION|OMNIBUS|BUS|PESADO|16PR|18PR|20PR|22PR)\b", text)
        and not re.search(r"\b(195R1[45]|205R16|185R14)\b", ns)
    ) or rim in (17.5, 19.5, 22.5, 24.5) or re.search(r"\b(295/80|315/80|275/80|385/65|11R22|12R22|10\.00R20|11\.00R20|12\.00-?R?20|7\.50-?R?16)\b", ns):
        return "camiones", ["camiones"]

    if (
        re.search(r"\b(PICKUP|PICK-UP|CAMIONETA|4X4|UTILITARIO|FURGON|VAN|CARGO|M/T|MT\b|MTR|MT601|MT51|MT71|A/T|AT\b|AT601|AT51|AT52|AT3|R/T|MUD|ALL TERRAIN|WRANGLER|ADVENTURO|SCORPION ATR|SCORPION MTR|SCORPION A/T|GEOLANDAR|PORTRAN|CHRONO|AGILIS|SP-102)\b", text)
        or re.search(r"\b(?:30|31|32|33|35|37)X\d", ns)
        or re.search(r"R1[23456]C\b", size.upper())
        or re.search(r"\b(195R1[45]|185R14|8PR|10PR|12PR|14PR)\b", text)
    ):
        return "camionetas", ["camionetas", "suv"]

    if re.search(r"\b(SUV|CROSSOVER|H/T|HT\b|CRUGEN|SCORPION|DUELER|GRANDTREK|CROSSCONTACT)\b", text) and (width >= 215 or rim >= 16):
        return "suv", ["suv"]

    return "autos", ["autos"]


def calc_price_ars(price_pyg: int, category: str) -> int:
    base_ars = price_pyg / PYG_PER_ARS
    surcharge = SURCHARGE_BY_CAT.get(category, 75000)
    target_transfer = base_ars + surcharge
    return int(round((target_transfer / 0.85) / 100.0) * 100)


def clean_carshop_description(desc: str, brand: str, model: str, size: str) -> str:
    s = html_lib.unescape(re.sub(r"<[^>]+>", " ", desc or ""))
    s = re.sub(r"\bCARSHOP\b", "Le Radial", s, flags=re.I)
    s = re.sub(r"\ben Paraguay\b", "en Argentina", s, flags=re.I)
    s = re.sub(r"\bParaguay\b", "Argentina", s, flags=re.I)
    s = re.sub(r"\bAsunci[oó]n\b", "Buenos Aires", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) < 25:
        return f"Neumático {brand} {model} medida {size} disponible en Le Radial con garantía oficial y envíos a todo el país."
    return s[:1200]


def fetch_carshop() -> list[dict]:
    print("[1/4] Descargando catálogo público de CarShop (carshop.com.py)...")
    raw = fetch_url("https://carshop.com.py/crm/public-api.php?action=catalog")
    data = json.loads(raw)
    items = []
    for x in data.get("items", []):
        brand = str(x.get("brand") or "").strip().upper()
        model = str(x.get("model") or "").strip()
        size = clean_display_size(str(x.get("size") or ""))
        veh = str(x.get("vehicle_type") or "")
        price_pyg = int(round(float(x.get("price") or 0)))
        img = str(x.get("image_url") or "").strip()
        desc = clean_carshop_description(str(x.get("description") or ""), brand, model, size)

        if not brand or not model or not size or price_pyg <= 50000:
            continue
        if BLOCKED_RE.search(f"{brand} {model}") or MOTO_BICI_NON_TIRE_RE.search(f"{brand} {model} {veh}"):
            continue
        if not img or "tire-product.png" in img or "placeholder" in img.lower():
            continue

        cat, cats = classify_category(f"{brand} {model}", size, veh)
        price_ars = calc_price_ars(price_pyg, cat)
        items.append({
            "source": "carshop",
            "url": f"carshop:{x.get('id')}",
            "brand": brand,
            "model": model,
            "size": size,
            "category": cat,
            "categories": cats,
            "price_pyg": price_pyg,
            "price_ars": price_ars,
            "image_url": img,
            "description": desc,
            "is_economic_offer": True,
        })
    print(f"      CarShop válidas con foto HD + descripción: {len(items)}")
    return items


def collect_nissei_listings() -> list[dict]:
    print("[2/4] Recorriendo páginas de Nissei (/cubiertas-para-auto, excluyendo XBRI/motos/bicis)...")
    base = "https://nissei.com/py/accesorios-para-auto-moto/neumaticos-llantas-y-tren-delantero/cubiertas-para-auto"
    found = {}

    def fetch_page(p: int):
        u = f"{base}?p={p}" if p > 1 else base
        try:
            h = fetch_url(u, retries=3)
        except Exception as e:
            print(f"      [WARN] Nissei p={p} error: {e}")
            return [], 0
        # Total count from toolbar
        tnums = [int(n) for n in re.findall(r'class="toolbar-number">(\d+)<', h)]
        total = max(tnums) if tnums else 0
        parts = h.split('class="product details product-item-details"')
        page_items = []
        for c in parts[1:]:
            chunk = c[:3500]
            lm = re.search(r'class="product-item-link"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', chunk, re.S)
            if not lm:
                continue
            href = html_lib.unescape(lm.group(1).strip())
            title = html_lib.unescape(re.sub(r"<[^>]+>", "", lm.group(2)).strip())
            title = re.sub(r"\s+", " ", title)
            pm = re.search(r'data-price-amount="(\d+(?:\.\d+)?)"', chunk)
            price_pyg = int(round(float(pm.group(1)))) if pm else 0
            if BLOCKED_RE.search(f"{title} {href}") or MOTO_BICI_NON_TIRE_RE.search(title):
                continue
            if price_pyg <= 50000:
                continue
            page_items.append({"url": href, "title": title, "price_pyg": price_pyg})
        return page_items, total

    p1_items, total = fetch_page(1)
    for it in p1_items:
        found[it["url"]] = it
    max_pages = max(1, (total + 19) // 20) if total else 52
    print(f"      Total listado en Nissei: {total} (~{max_pages} páginas). Descargando páginas 2..{max_pages}...")

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(fetch_page, p): p for p in range(2, max_pages + 1)}
        done = 1
        for fut in concurrent.futures.as_completed(futs):
            its, _ = fut.result()
            for it in its:
                found[it["url"]] = it
            done += 1
            if done % 15 == 0 or done == max_pages:
                print(f"      Páginas Nissei: {done}/{max_pages} (no-XBRI con precio acumuladas: {len(found)})")

    print(f"      Total cubiertas NO-XBRI en Nissei para descargar detalle: {len(found)}")
    return list(found.values())


KNOWN_BRANDS = [
    "BFGOODRICH", "BF GOODRICH", "BRIDGESTONE", "CONTINENTAL", "MICHELIN", "PIRELLI",
    "GOODYEAR", "FIRESTONE", "YOKOHAMA", "DUNLOP", "HANKOOK", "KUMHO", "TOYO TIRES",
    "TOYO", "FALKEN", "NEXEN", "COOPER", "KENDA", "COMPASAL", "DURABLE", "DURATURN",
    "LINGLONG", "WESTLAKE", "WEST LAKE", "GT RADIAL", "GITI", "MAXTREK", "FIREMAX",
    "TRIANGLE", "WANLI", "WINDFORCE", "OVATION", "GOODRIDE", "HIFLY", "SUNFULL",
    "LANVIGATOR", "DOUBLESTAR", "HAIDA", "KAPSEN", "ADVANCE", "ARMOUR", "FATE",
    "GENERAL TIRE", "GENERAL", "SAILUN", "APLUS", "A-PLUS", "MAXXIS", "SUMITOMO",
    "ROADSTONE", "LAUFENN", "MARSHAL", "KELLY", "DAYTON", "BARUM", "SEMPERIT",
]


def parse_nissei_detail(entry: dict) -> dict | None:
    url = entry["url"]
    title = entry["title"]
    if BLOCKED_RE.search(f"{title} {url}") or MOTO_BICI_NON_TIRE_RE.search(title):
        return None
    try:
        ph = fetch_url(url, retries=3)
    except Exception:
        return None

    # Check out of stock on detail page
    if re.search(r'class="stock unavailable"', ph, re.I):
        return None

    # Price
    pm = re.search(r'data-price-amount="(\d+(?:\.\d+)?)"', ph)
    price_pyg = int(round(float(pm.group(1)))) if pm else entry.get("price_pyg", 0)
    if price_pyg <= 50000:
        return None

    # Photo HD (excluyente!)
    gal = re.findall(r'"full"\s*:\s*"(https:[^"]+)"', ph)
    img_url = ""
    for g in gal:
        g_clean = html_lib.unescape(g).replace("\\/", "/").strip()
        if "placeholder" not in g_clean.lower() and "no_selection" not in g_clean.lower():
            img_url = g_clean
            break
    if not img_url:
        return None

    # Description (excluyente!)
    desc_m = re.search(r'class="product attribute description"[^>]*>(.*?)</div>\s*</div>', ph, re.S)
    if not desc_m:
        desc_m = re.search(r'id="description"[^>]*>(.*?)</div>', ph, re.S)
    raw_desc = desc_m.group(1) if desc_m else ""
    desc = html_lib.unescape(re.sub(r"<[^>]+>", " ", raw_desc))
    desc = re.sub(r"\bNissei\b", "Le Radial", desc, flags=re.I)
    desc = re.sub(r"\bParaguay\b", "Argentina", desc, flags=re.I)
    desc = re.sub(r"\s+", " ", desc).strip()
    if len(desc) < 30:
        return None

    # Clean title: strip trailing internal code like "-(207-3)" or "- (544-9)"
    clean_title = re.sub(r"\s*-\s*\(\d+[\-\d]*\)\s*$", "", title).strip()
    clean_title = re.sub(r"^Cubiertas?\s+", "", clean_title, flags=re.I).strip()

    # Extract brand
    brand = ""
    up = clean_title.upper()
    for kb in sorted(KNOWN_BRANDS, key=len, reverse=True):
        if up.startswith(kb + " ") or f" {kb} " in f" {up} ":
            brand = "TOYO" if kb == "TOYO TIRES" else kb
            break
    if not brand:
        brand = clean_title.split()[0].upper() if clean_title else ""
    if not brand or BLOCKED_RE.search(brand):
        return None

    # Extract size
    m_sz = re.search(
        r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?(?:LT)?\b"
        r"|\b(?:LT)?\d{2}X\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT)?\b"
        r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
        r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?-\d{1,2}(?:\.\d)?\b",
        clean_title,
        re.I,
    )
    if not m_sz:
        return None
    size = clean_display_size(m_sz.group(0))

    # Extract model: title minus brand and size
    tmp = re.sub(rf"\b{re.escape(brand)}\b", "", clean_title, count=1, flags=re.I)
    tmp = re.sub(r"\bTIRES\b", "", tmp, flags=re.I)
    tmp = re.sub(re.escape(m_sz.group(0)), "", tmp, count=1, flags=re.I)
    model = re.sub(r"\s+", " ", tmp).strip(" -/")
    if not model:
        return None

    cat, cats = classify_category(clean_title, size, desc[:250])
    price_ars = calc_price_ars(price_pyg, cat)

    return {
        "source": "nissei",
        "url": url,
        "brand": brand,
        "model": model,
        "size": size,
        "category": cat,
        "categories": cats,
        "price_pyg": price_pyg,
        "price_ars": price_ars,
        "image_url": img_url,
        "description": desc[:1400],
        "is_economic_offer": False,
    }


def fetch_nissei() -> list[dict]:
    listings = collect_nissei_listings()
    results = []
    skipped = 0
    print(f"      Descargando detalle (foto HD + descripción) de {len(listings)} cubiertas Nissei...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(parse_nissei_detail, item): item for item in listings}
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            done += 1
            if res:
                results.append(res)
            else:
                skipped += 1
            if done % 80 == 0 or done == len(listings):
                print(f"      Detalle Nissei: {done}/{len(listings)} (válidas con foto+desc: {len(results)}, descartadas: {skipped})")
    return results


def fetch_all_leradial() -> list[dict]:
    print("[3/4] Descargando catálogo en vivo de Le Radial (zentoxxhovjnqytrngrr)...")
    all_rows = []
    offset = 0
    while True:
        url = (
            f"{SUPABASE_URL}/rest/v1/products"
            f"?select=id,brand,model,size,category,categories,price_ars,stock,image_url,description,slug,is_active,is_featured"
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


def pick_featured_economic_offers(inserts: list[dict]) -> set[str]:
    """Elige las 6 mejores ofertas económicas variadas de CarShop (por medida/segmento) para destacar en inicio."""
    carshop_ins = [x for x in inserts if x.get("_source") == "carshop"]
    carshop_ins.sort(key=lambda x: x["price_ars"])
    chosen = []
    seen_buckets = set()
    # Primero intentar 1 por rodado/categoría distinta (R13, R14, R15, R16, R17 camioneta, 4x4 MT/AT)
    for it in carshop_ins:
        rim_m = re.search(r"R(\d{2})", it["size"])
        rim = rim_m.group(1) if rim_m else "X"
        bucket = f"{it['category']}-R{rim}"
        if bucket in seen_buckets:
            continue
        seen_buckets.add(bucket)
        chosen.append(it["slug"])
        if len(chosen) >= 6:
            break
    # Completar hasta 6 si faltan
    for it in carshop_ins:
        if len(chosen) >= 6:
            break
        if it["slug"] not in chosen:
            chosen.append(it["slug"])
    return set(chosen)


def match_and_build(all_source_items: list[dict], lr_rows: list[dict]):
    print("[4/4] Cruzando CarShop + Nissei vs Le Radial...")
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
        r["_cargo"] = bool(CARGO_RE.search(f"{r.get('model','')} {r.get('size','')}"))
        lr_index.setdefault(key, []).append(r)

    # If both CarShop & Nissei have same tire, prefer cheaper
    all_source_items.sort(key=lambda x: x["price_ars"])

    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}
    matched_src_urls = set()

    for src in all_source_items:
        cand_slug = slugify(f"{src['brand']}-{src['model']}-{src['size']}")
        if cand_slug in lr_by_slug:
            r_ex = lr_by_slug[cand_slug]
            matched_src_urls.add(src["url"])
            prev = matched_lr_best.get(r_ex["id"])
            if prev is None or src["price_ars"] < prev[2]["price_ars"]:
                matched_lr_best[r_ex["id"]] = (1.0, r_ex, src)
            continue

        nb = norm_brand(src["brand"])
        ns = norm_size(src["size"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        s_toks = model_tokens(src["model"], src["brand"])
        s_rf = bool(RUNFLAT_RE.search(f"{src['model']} {src['size']}"))
        s_cargo = bool(CARGO_RE.search(f"{src['model']} {src['size']}"))

        best = []
        for r in candidates:
            if r["_rf"] != s_rf or r["_cargo"] != s_cargo:
                continue
            lr_toks = r["_tokens"]
            if not s_toks or not lr_toks:
                continue
            inter = s_toks & lr_toks
            if not inter:
                continue
            jacc = len(inter) / len(s_toks | lr_toks)
            s_nums = {t for t in s_toks if re.search(r"\d", t)}
            lr_nums = {t for t in lr_toks if re.search(r"\d", t)}
            if s_nums != lr_nums and not (s_nums and lr_nums and (s_nums <= lr_nums or lr_nums <= s_nums) and jacc >= 0.72):
                continue
            if jacc >= 0.68 or (len(inter) >= 2 and len(inter) / min(len(s_toks), len(lr_toks)) >= 0.85):
                best.append((jacc, r))

        if best:
            matched_src_urls.add(src["url"])
            best.sort(key=lambda x: x[0], reverse=True)
            top = best[0][0]
            for sc, r in best:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and src["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, src)

    updates = []
    skipped_higher = 0
    for lr_id, (sc, r, src) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = src["price_ars"]
        if old_price > 0 and new_price >= old_price - 500:
            skipped_higher += 1
            continue
        upd = {
            "id": lr_id,
            "source": src["source"],
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "category": src["category"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "pyg": src["price_pyg"],
            "diff_ars": new_price - old_price,
        }
        if not r.get("image_url"):
            upd["image_url"] = src["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = src["description"]
        updates.append(upd)

    inserts = []
    seen_new_keys = set()
    for src in all_source_items:
        if src["url"] in matched_src_urls:
            continue
        slug = slugify(f"{src['brand']}-{src['model']}-{src['size']}")
        if not slug or slug in existing_slugs:
            continue
        dedup_key = (norm_brand(src["brand"]), norm_size(src["size"]), src["model"].lower())
        if dedup_key in seen_new_keys:
            continue
        seen_new_keys.add(dedup_key)
        existing_slugs.add(slug)

        inserts.append({
            "_source": src["source"],
            "brand": src["brand"],
            "model": src["model"],
            "size": src["size"],
            "category": src["category"],
            "categories": src["categories"],
            "price_ars": src["price_ars"],
            "stock": 8,
            "image_url": src["image_url"],
            "description": src["description"],
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
        })

    # Mark top 6 diverse economic CarShop offers as is_featured = True!
    featured_slugs = pick_featured_economic_offers(inserts)
    featured_preview = []
    for ins in inserts:
        if ins["slug"] in featured_slugs:
            ins["is_featured"] = True
            featured_preview.append(ins)

    updates.sort(key=lambda x: x["diff_ars"])
    ins_by_src = dict(Counter(x["_source"] for x in inserts))
    ins_by_cat = dict(Counter(x["category"] for x in inserts))
    upd_by_src = dict(Counter(x["source"] for x in updates))

    print(f"      Coincidencias totales: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio (más barato en CarShop/Nissei): {len(updates)} por fuente: {upd_by_src}")
    print(f"        - Respetadas sin tocar (Le Radial ya era más barato): {skipped_higher}")
    print(f"      Modelos NUEVOS con foto HD + descripción: {len(inserts)} | por fuente: {ins_by_src} | por cat: {ins_by_cat}")
    print(f"\n      6 OFERTAS ECONÓMICAS DESTACADAS EN INICIO (is_featured=true):")
    for f in featured_preview:
        print(f"        🔥 [{f['category']}] {f['brand']} {f['model']} ({f['size']}): Lista ${f['price_ars']:,} / Transf ${round(f['price_ars']*0.85):,}")

    print("\n      TOP 10 BAJADAS (CarShop + Nissei):")
    for u in updates[:10]:
        print(f"        [{u['source']}] {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (₲{u['pyg']:,}) | Dif: ${u['diff_ars']:,}")

    clean_inserts = [{k: v for k, v in ins.items() if k != "_source"} for ins in inserts]

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = "paraguay-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "carshop.com.py + nissei.com",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_pyg": PYG_PER_ARS,
        "summary": {
            "total_analyzed": len(all_source_items),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
            "inserts_count": len(clean_inserts),
            "inserts_by_source": ins_by_src,
            "inserts_by_category": ins_by_cat,
            "updates_by_source": upd_by_src,
            "featured_offers_count": len(featured_preview),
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
    sync_path = out_dir / "paraguay-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261206010000_sync_carshop_nissei.sql"
    lines = [
        f"-- Sincronización CarShop + Nissei PY (1 ARS = {PYG_PER_ARS} PYG) | Updates: {len(updates)} | Inserts: {len(clean_inserts)}",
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
        feat_sql = "true" if ins["is_featured"] else "false"
        lines.append(
            "INSERT INTO public.products (brand, model, size, category, categories, price_ars, stock, image_url, description, is_active, is_featured, free_shipping, slug) "
            f"SELECT {sql_str(ins['brand'])}, {sql_str(ins['model'])}, {sql_str(ins['size'])}, "
            f"{sql_str(ins['category'])}, {cats_arr}, {ins['price_ars']}, {ins['stock']}, "
            f"{sql_str(ins['image_url'])}, {sql_str(ins['description'])}, true, {feat_sql}, false, {sql_str(ins['slug'])} "
            f"WHERE NOT EXISTS (SELECT 1 FROM public.products WHERE slug = {sql_str(ins['slug'])});"
        )
    lines.append("")
    lines.append("COMMIT;")
    mig_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"      -> {mig_path} ({mig_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    raw_cache = ROOT / "scripts" / "paraguay_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/4] Usando caché local {raw_cache}...")
        items = json.loads(raw_cache.read_text(encoding="utf-8"))
    else:
        cs = fetch_carshop()
        ns = fetch_nissei()
        items = cs + ns
        raw_cache.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
    lr = fetch_all_leradial()
    match_and_build(items, lr)
    print("\n¡Listo!")
