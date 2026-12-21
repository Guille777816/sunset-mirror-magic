#!/usr/bin/env python3
"""
Descarga y sincroniza el catálogo completo de Nasser Cubiertas PY (https://nasser.com.py):
  - FASE 1 (Camiones): /categoria/camiones-buses -> public/data/nasser-camiones-sync.json
  - FASE 2 (Resto):    /categoria/utilitarios, /agricolas, /camionetas-suv, /autos -> public/data/nasser-resto-sync.json
  - Extrae código de fabricante real (MPN), SKU Nasser, origen, aplicación (direccional/tracción/etc.),
    foto WebP HD, precio en USD y disponibilidad/stock real de cada cubierta.
  - Excluye estrictamente XBRI, Sunset, motos y no-cubiertas (cámaras, protectores, válvulas, llantas).

Fórmula Le Radial (1 USD = 1.790 ARS, margen limpio en Transferencia -15%):
  - Autos:               (USD * 1.790 +  75.000) / 0.85 -> Precio Lista
  - Camionetas / SUV:    (USD * 1.790 +  85.000) / 0.85 -> Precio Lista
  - Camiones:            (USD * 1.790 + 100.000) / 0.85 -> Precio Lista
  - Agrícola/Industrial: (USD * 1.790 + 170.000) / 0.85 -> Precio Lista

Regla de cruce contra Le Radial:
  - Importa cubiertas nuevas con stock > 0, foto real y descripción técnica en español + MPN.
  - Si ya existe en Le Radial: SOLO baja el precio si Nasser queda más barato (>= $500 abajo),
    completa foto/descripción si faltaban, y SIEMPRE enriquece el código de fabricante (MPN).
"""

import concurrent.futures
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
NASSER_BASE = "https://nasser.com.py"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "es-PY,es;q=0.9",
}

ARS_PER_USD = 1790.0
SURCHARGE_BY_CAT = {
    "autos": 75000,
    "camionetas": 85000,
    "suv": 85000,
    "camiones": 100000,
    "agricolas": 170000,
    "industriales": 170000,
}

NASSER_CAT_MAP = {
    "camiones-buses": "camiones",
    "utilitarios": "camionetas",
    "agricolas": "agricolas",
    "camionetas-suv": "suv",
    "autos": "autos",
}

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|cuatriciclo|atv|utv|bicicleta|bici|"
    r"camara|cámara|protector|valvula|válvula|llanta|aro\s+de\s+hierro|"
    r"bateria|batería|aceite|filtro|servicio|alineacion|balanceo)\b",
    re.I,
)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)
PICKUP_MODEL_RE = re.compile(
    r"\b(a/t|at\b|m/t|mt\b|r/t|all[\s-]*terrain|mud|wrangler|destination|open\s*country|"
    r"grabber|ko2|ko3|rebok|adventuro|wildpeak|discoverer|geolandar|dueler\s*a/t|scorpion\s*atr)\b",
    re.I,
)
INDUSTRIAL_MODEL_RE = re.compile(
    r"\b(otr|vial|industrial|autoelevador|montacarga|bobcat|skid|forklift|maciza|cargadora|motoniveladora|grader|e-?3|l-?3|l-?2|g-?2)\b",
    re.I,
)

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
    "a-plus": "aplus",
    "aplus": "aplus",
    "road cruza": "roadcruza",
    "roadcruza": "roadcruza",
    "royal black": "royalblack",
    "royalblack": "royalblack",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "bmw", "mercedes", "benz", "audi", "porsche",
    "vw", "volkswagen", "volvo", "tesla", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "fr",
    "mfs", "fsl", "rp", "si", "seal", "inside", "hl", "b", "j", "lr", "extra", "load",
    "reforzada", "reforzado", "carretera", "terreno", "lodo", "todo", "con", "uso",
    "4pr", "6pr", "8pr", "10pr", "12pr", "14pr", "16pr", "18pr", "20pr",
    "4p", "6p", "8p", "10p", "12p", "14p", "16p", "18p", "20p", "aro", "set",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def clean_html_text(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s or "")
    s = html_lib.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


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
    m = re.search(r"(\d{2})\s*[X/]\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    m = re.search(r"(\d{2,4})\s*/\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)", raw)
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
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception as e:
            if attempt == retries - 1:
                raise e
            time.sleep(0.8 * (attempt + 1))
    return ""


def parse_listing_cards(html: str, nasser_cat: str) -> tuple[list[dict], int]:
    max_page = 1
    m_de = re.search(r"P[aá]gina\s*\d+\s*de\s*(\d+)", html, re.I)
    if m_de:
        max_page = int(m_de.group(1))
    else:
        pnums = [int(x) for x in re.findall(r"[?&]page=(\d+)", html)]
        if pnums:
            max_page = max(pnums)

    cards = []
    for block in re.findall(r'<article class="pcard">(.*?)</article>', html, re.S):
        m_href = re.search(r'class="pcard-title"[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', block, re.S)
        if not m_href:
            continue
        href = m_href.group(1).strip()
        title_model = clean_html_text(m_href.group(2))

        m_img = re.search(r'<img[^>]*src="([^"]+)"', block)
        img_rel = m_img.group(1).strip() if m_img else ""
        img_url = (NASSER_BASE + img_rel) if img_rel.startswith("/") else img_rel

        m_brand = re.search(r'<p class="pcard-brand">(.*?)</p>', block, re.S)
        brand_raw = ""
        app_raw = ""
        if m_brand:
            b_inner = m_brand.group(1)
            m_sp = re.search(r"<span>(.*?)</span>", b_inner, re.S)
            if m_sp:
                app_raw = clean_html_text(m_sp.group(1))
                b_inner = b_inner.replace(m_sp.group(0), "")
            brand_raw = clean_html_text(b_inner)

        m_size = re.search(r'<p class="pcard-size">(.*?)</p>', block, re.S)
        size_raw = ""
        load_speed = ""
        if m_size:
            s_inner = m_size.group(1)
            m_sp = re.search(r"<span>(.*?)</span>", s_inner, re.S)
            if m_sp:
                load_speed = clean_html_text(m_sp.group(1))
                s_inner = s_inner.replace(m_sp.group(0), "")
            size_raw = clean_html_text(s_inner)

        m_price = re.search(r'<div class="pcard-price">.*?<strong>\s*US\$\s*([\d.,]+)\s*</strong>', block, re.S | re.I)
        price_usd = 0.0
        if m_price:
            p_str = m_price.group(1).replace(".", "").replace(",", ".")
            try:
                price_usd = float(p_str)
            except ValueError:
                price_usd = 0.0

        m_origin = re.search(r"origen\s+([^<]+)</small>", block, re.I)
        origin = clean_html_text(m_origin.group(1)) if m_origin else ""

        m_stock = re.search(r'<p class="stock([^"]*)">(.*?)</p>', block, re.S)
        stock_cls = m_stock.group(1) if m_stock else ""
        stock_txt = clean_html_text(m_stock.group(2)) if m_stock else ""
        stock_qty = 0
        if "stock-ok" in stock_cls or "en stock" in stock_txt.lower():
            stock_qty = 12
        elif "stock-low" in stock_cls or "ultimas" in strip_accents(stock_txt).lower():
            m_u = re.search(r"(\d+)", stock_txt)
            stock_qty = int(m_u.group(1)) if m_u else 2
        elif "sin stock" in stock_txt.lower() or "agotado" in stock_txt.lower():
            stock_qty = 0

        m_cart = re.search(r'data-add-cart="(\d+)"', block)
        nasser_id = m_cart.group(1) if m_cart else ""

        cards.append({
            "url": NASSER_BASE + href if href.startswith("/") else href,
            "nasser_slug": href.split("/")[-1],
            "nasser_cat": nasser_cat,
            "nasser_id": nasser_id,
            "brand": brand_raw,
            "model_base": title_model,
            "application": app_raw,
            "size": size_raw,
            "load_speed": load_speed,
            "price_usd": price_usd,
            "origin": origin,
            "stock": stock_qty,
            "stock_text": stock_txt,
            "image_url": img_url,
        })

    return cards, max_page


def enrich_detail_page(card: dict) -> dict:
    """Obtiene MPN (código de fábrica), SKU Nasser, disponibilidad y especificaciones del detalle."""
    try:
        html = fetch_url(card["url"])
    except Exception:
        return card

    mpn = ""
    nasser_sku = ""
    avail_in_stock = None
    ld_price = 0.0
    ld_image = ""

    for ld_raw in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', html, re.S):
        if '"@type":"Product"' in ld_raw or '"@type": "Product"' in ld_raw:
            try:
                ld = json.loads(ld_raw)
                mpn = str(ld.get("mpn") or "").strip()
                nasser_sku = str(ld.get("sku") or "").strip()
                ld_image = str(ld.get("image") or "").strip()
                offers = ld.get("offers") or {}
                if isinstance(offers, dict):
                    ld_price = float(offers.get("price") or 0)
                    av = str(offers.get("availability") or "")
                    if "InStock" in av:
                        avail_in_stock = True
                    elif "OutOfStock" in av:
                        avail_in_stock = False
            except Exception:
                pass

    # Extraer tabla de especificaciones (Origen, Código de fábrica, Capas/PR, Aplicación, etc.)
    specs = {}
    for th, td in re.findall(r"<th[^>]*>(.*?)</th>\s*<td[^>]*>(.*?)</td>", html, re.S):
        k = clean_html_text(th)
        v = clean_html_text(td)
        if k and v:
            specs[k] = v

    if not mpn:
        for k, v in specs.items():
            if "fabrica" in strip_accents(k).lower() or "mpn" in k.lower():
                mpn = v.strip()
                break

    if not card["origin"]:
        for k, v in specs.items():
            if "origen" in k.lower():
                card["origin"] = v.strip()
                break

    if ld_price > 0 and card["price_usd"] <= 0:
        card["price_usd"] = ld_price
    if ld_image and (not card["image_url"] or "placeholder" in card["image_url"].lower()):
        card["image_url"] = ld_image
    if avail_in_stock is False:
        card["stock"] = 0
    elif avail_in_stock is True and card["stock"] == 0:
        card["stock"] = 8

    card["mpn"] = mpn.upper()[:70] if mpn else ""
    card["nasser_sku"] = nasser_sku
    card["specs"] = specs
    return card


def scrape_nasser_categories(categories: list[str], workers: int = 12) -> list[dict]:
    all_cards: list[dict] = []
    seen_urls: set[str] = set()

    for cat in categories:
        first_url = f"{NASSER_BASE}/categoria/{cat}"
        print(f"  -> Escaneando {first_url} ...", flush=True)
        h1 = fetch_url(first_url)
        c1, total_pages = parse_listing_cards(h1, cat)
        for c in c1:
            if c["url"] not in seen_urls:
                seen_urls.add(c["url"])
                all_cards.append(c)

        if total_pages > 1:
            page_urls = [f"{NASSER_BASE}/categoria/{cat}?page={p}" for p in range(2, total_pages + 1)]
            with concurrent.futures.ThreadPoolExecutor(max_workers=min(8, len(page_urls))) as ex:
                for html in ex.map(fetch_url, page_urls):
                    cp, _ = parse_listing_cards(html, cat)
                    for c in cp:
                        if c["url"] not in seen_urls:
                            seen_urls.add(c["url"])
                            all_cards.append(c)
        print(f"     {cat}: {total_pages} páginas -> acumulado {len(all_cards)} cubiertas", flush=True)

    # Enriquecer detalles (MPN, origen, specs) en paralelo
    print(f"  -> Obteniendo Código de Fabricante (MPN) y ficha de {len(all_cards)} productos...", flush=True)
    enriched: list[dict] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for idx, item in enumerate(ex.map(enrich_detail_page, all_cards), 1):
            enriched.append(item)
            if idx % 100 == 0 or idx == len(all_cards):
                print(f"     {idx}/{len(all_cards)} fichas procesadas", flush=True)
    return enriched


def classify_nasser_item(it: dict) -> str:
    nc = it["nasser_cat"]
    model_only = (it["model_base"] or "").strip()
    model = f"{model_only} {it.get('application','')}".strip()
    size = it["size"].upper()

    if nc == "camiones-buses":
        return "camiones"
    if nc == "agricolas":
        if "agricol" not in strip_accents(model_only).lower() and (
            INDUSTRIAL_MODEL_RE.search(model_only)
            or re.search(r"\b(17\.5-25|20\.5-25|23\.5-25|10-16\.5|12-16\.5|6\.00-9|6\.50-10|7\.00-12)\b", size)
        ):
            return "industriales"
        return "agricolas"
    if nc == "utilitarios":
        return "camionetas"
    if nc == "camionetas-suv":
        if PICKUP_MODEL_RE.search(model) or "LT" in size or "X" in size:
            return "camionetas"
        return "suv"
    return "autos"


def calc_list_price_ars(price_usd: float, category: str) -> int:
    surcharge = SURCHARGE_BY_CAT.get(category, 85000)
    transfer_target = price_usd * ARS_PER_USD + surcharge
    list_price = round(transfer_target / 0.85 / 100) * 100
    return int(list_price)


def build_clean_description(it: dict, category: str) -> str:
    brand = it["brand"].upper()
    model_full = it["model_full"]
    size = it["size"]
    cat_labels = {
        "camiones": "camión y transporte pesado",
        "autos": "auto de pasajeros",
        "suv": "SUV y crossover",
        "camionetas": "camioneta y utilitario",
        "agricolas": "maquinaria agrícola",
        "industriales": "maquinaria vial e industrial",
    }
    cat_txt = cat_labels.get(category, "vehículo")
    parts = [f"Neumático {brand} {model_full} medida {size}, diseñado para {cat_txt}."]
    details = []
    if it.get("application"):
        details.append(f"Aplicación: {it['application']}")
    if it.get("origin"):
        details.append(f"Origen: {it['origin']}")
    if it.get("mpn"):
        details.append(f"Código de fabricante (MPN): {it['mpn']}")
    specs = it.get("specs") or {}
    for k in ("Capas (PR)", "Capas", "Construcción", "Tipo"):
        if specs.get(k):
            details.append(f"{k}: {specs[k]}")
    if details:
        parts.append(" · ".join(details) + ".")
    parts.append(
        "Producto 100% nuevo con garantía oficial de 5 años, 15% OFF por transferencia bancaria o 6 cuotas fijas con Mercado Pago. Envíos a todo el país desde Le Radial SRL."
    )
    return "\n\n".join(parts)


def fetch_all_leradial() -> list[dict]:
    rows = []
    for offset in range(0, 25000, 1000):
        url = (
            f"{SUPABASE_URL}/rest/v1/products"
            f"?select=id,slug,brand,model,size,category,categories,price_ars,stock,image_url,description,is_active"
            f"&order=id.asc&offset={offset}&limit=1000"
        )
        req = urllib.request.Request(url, headers={"apikey": SUPABASE_ANON_KEY})
        chunk = json.loads(urllib.request.urlopen(req, timeout=25).read().decode("utf-8"))
        rows.extend(chunk)
        if len(chunk) < 1000:
            break
    return rows


def build_sync_payload(raw_items: list[dict], lr_rows: list[dict], scope_name: str, out_filename: str, version_prefix: str):
    # Preparar índice de Le Radial
    lr_by_bs: dict[tuple[str, str], list[dict]] = {}
    existing_slugs: set[str] = set()
    for r in lr_rows:
        if r.get("slug"):
            existing_slugs.add(r["slug"])
        b_norm = norm_brand(r.get("brand") or "")
        s_norm = norm_size(r.get("size") or "")
        if not b_norm or not s_norm:
            continue
        r_copy = dict(r)
        r_copy["_tokens"] = model_tokens(r.get("model") or "", r.get("brand") or "")
        r_copy["_rf"] = bool(RUNFLAT_RE.search(f"{r.get('model','')} {r.get('size','')}"))
        r_copy["_cargo_c"] = bool(CARGO_C_RE.search(r.get("size") or ""))
        lr_by_bs.setdefault((b_norm, s_norm), []).append(r_copy)

    # Normalizar y filtrar Nasser
    cleaned = []
    for raw in raw_items:
        brand = (raw.get("brand") or "").strip().upper()
        model_base = (raw.get("model_base") or "").strip()
        load_speed = (raw.get("load_speed") or "").strip()
        size = (raw.get("size") or "").strip().upper()
        price_usd = float(raw.get("price_usd") or 0)
        stock = int(raw.get("stock") or 0)
        img = (raw.get("image_url") or "").strip()
        mpn = (raw.get("mpn") or "").strip()

        if not brand or not model_base or not size or price_usd <= 0 or stock <= 0:
            continue
        full_check = f"{brand} {model_base} {size} {raw.get('nasser_slug','')}"
        if BLOCKED_RE.search(full_check) or NON_TIRE_RE.search(full_check):
            continue

        cat = classify_nasser_item(raw)
        model_full = f"{model_base} {load_speed}".strip() if (load_speed and load_speed.lower() not in model_base.lower()) else model_base
        price_ars = calc_list_price_ars(price_usd, cat)
        has_real_img = bool(img and img.startswith("http") and "placeholder" not in img.lower() and "no-image" not in img.lower())

        it = {
            **raw,
            "brand": brand,
            "model_full": model_full,
            "size": size,
            "category": cat,
            "categories": [cat],
            "price_ars": price_ars,
            "has_real_img": has_real_img,
            "mpn": mpn,
        }
        it["description"] = build_clean_description(it, cat)
        cleaned.append(it)

    # Deduplicar por (brand, norm_size, model_full) quedándonos con el más económico con foto y MPN
    dedup_map: dict[tuple[str, str, str], dict] = {}
    for it in cleaned:
        key = (norm_brand(it["brand"]), norm_size(it["size"]), slugify(it["model_full"]))
        prev = dedup_map.get(key)
        if prev is None or it["price_ars"] < prev["price_ars"] or (it["price_ars"] == prev["price_ars"] and it["mpn"] and not prev["mpn"]):
            dedup_map[key] = it
    deduped = list(dedup_map.values())

    # Cruzar contra Le Radial
    matched_urls: set[str] = set()
    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}

    for it in deduped:
        b_norm = norm_brand(it["brand"])
        s_norm = norm_size(it["size"])
        candidates = lr_by_bs.get((b_norm, s_norm), [])
        if not candidates:
            continue
        a_toks = model_tokens(it["model_full"], it["brand"])
        a_rf = bool(RUNFLAT_RE.search(f"{it['model_full']} {it['size']}"))
        a_cargo_c = bool(CARGO_C_RE.search(it["size"]))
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
    mpn_updates: dict[str, str] = {}
    skipped_higher = 0
    for lr_id, (_sc, r, it) in matched_lr_best.items():
        if it.get("mpn"):
            mpn_updates[lr_id] = it["mpn"]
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
            "usd": it["price_usd"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "diff_ars": new_price - old_price,
            "stock": it["stock"],
        }
        if not r.get("image_url") and it["has_real_img"]:
            upd["image_url"] = it["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = it["description"]
        updates.append(upd)

    inserts = []
    mpn_by_slug: dict[str, str] = {}
    skipped_no_img = 0
    for it in deduped:
        if it["url"] in matched_urls:
            continue
        if not it["has_real_img"]:
            skipped_no_img += 1
            continue
        slug = slugify(f"nasser-{it['brand']}-{it['model_full']}-{it['size']}")
        if not slug or slug in existing_slugs:
            # try adding mpn or nasser_id for uniqueness
            extra = it.get("mpn") or it.get("nasser_id") or ""
            slug = slugify(f"nasser-{it['brand']}-{it['model_full']}-{it['size']}-{extra}")
        if not slug or slug in existing_slugs:
            continue
        existing_slugs.add(slug)
        if it.get("mpn"):
            mpn_by_slug[slug] = it["mpn"]
        inserts.append({
            "brand": it["brand"],
            "model": it["model_full"],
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
        })

    updates.sort(key=lambda x: x["diff_ars"])
    ins_cats = dict(Counter(x["category"] for x in inserts))
    with_mpn_total = sum(1 for x in deduped if x.get("mpn"))

    print(f"\n=== RESUMEN NASSER ({scope_name}) ===")
    print(f"  Total Nasser con stock: {len(deduped)} (con MPN fabricante: {with_mpn_total})")
    print(f"  Coincidencias con Le Radial: {len(matched_lr_best)}")
    print(f"    - Bajadas de precio: {len(updates)}")
    print(f"    - Sin tocar precio (Le Radial ya más barato): {skipped_higher}")
    print(f"    - MPNs a agregar a productos existentes: {len(mpn_updates)}")
    print(f"  Modelos NUEVOS a importar: {len(inserts)} (sin foto descartados: {skipped_no_img})")
    print(f"    - Por categoría: {ins_cats}")
    print(f"    - Nuevos con MPN fabricante: {len(mpn_by_slug)}")

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = f"{version_prefix}-{time.strftime('%Y%m%d-%H%M')}"
    payload = {
        "version": version,
        "source": "nasser.com.py",
        "scope": scope_name,
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_ars_usd": ARS_PER_USD,
        "summary": {
            "total_source": len(deduped),
            "with_mpn_count": with_mpn_total,
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
            "inserts_count": len(inserts),
            "inserts_by_category": ins_cats,
            "mpn_existing_count": len(mpn_updates),
            "mpn_new_count": len(mpn_by_slug),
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
            {k: v for k, v in u.items() if k in ("id", "price_ars", "stock", "image_url", "description")}
            for u in updates
        ],
        "inserts": inserts,
        "mpn_by_id": mpn_updates,
        "mpn_by_slug": mpn_by_slug,
    }
    sync_path = out_dir / out_filename
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"  -> Guardado {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")
    return payload


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    lr_rows = fetch_all_leradial()
    print(f"Catálogo actual Le Radial: {len(lr_rows)} filas")

    if mode in ("camiones", "all"):
        print("\n[FASE 1] Descargando CAMIONES Y BUSES de Nasser...")
        cam_raw = scrape_nasser_categories(["camiones-buses"], workers=12)
        (ROOT / "scripts" / "nasser_camiones_raw.json").write_text(
            json.dumps(cam_raw, ensure_ascii=False), encoding="utf-8"
        )
        build_sync_payload(cam_raw, lr_rows, "camiones", "nasser-camiones-sync.json", "nasser-camiones-1790")

    if mode in ("resto", "all"):
        rest_cache = ROOT / "scripts" / "nasser_resto_raw.json"
        if "--use-cache" in sys.argv and rest_cache.exists():
            print("\n[FASE 2] Usando caché local nasser_resto_raw.json...")
            rest_raw = json.loads(rest_cache.read_text(encoding="utf-8"))
        else:
            print("\n[FASE 2] Descargando RESTO DEL CATÁLOGO (Utilitarios, Agrícolas, Camionetas/SUV, Autos) de Nasser...")
            rest_raw = scrape_nasser_categories(["utilitarios", "agricolas", "camionetas-suv", "autos"], workers=14)
            rest_cache.write_text(json.dumps(rest_raw, ensure_ascii=False), encoding="utf-8")
        build_sync_payload(rest_raw, lr_rows, "resto", "nasser-resto-sync.json", "nasser-resto-1790")

    print("\n¡Sincronización Nasser generada con éxito!")
