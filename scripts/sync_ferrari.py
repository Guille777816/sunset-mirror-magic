#!/usr/bin/env python3
"""
Descarga todo el catálogo de cubiertas de Ferrari Autocentro Paraguay
(https://ferrari.com.py/es-py/) en sus 5 categorías principales:
  - cat 56: AUTOS (90)
  - cat 59: CAMIONETAS (174)
  - cat 58: UTILITARIOS (6)
  - cat 57: CAMIONES (26)
  - cat 2:  MAQUINAS AGRICOLAS / INDUSTRIALES (55)
(Excluye motos cat 24, bicicletas, XBRI y Sunset; INCLUYE las que no tienen foto tal como pidió el usuario).

Fórmula Le Radial (1 ARS = 5 PYG):
  - Autos:               (PYG / 5 +  75.000) / 0.85 -> Precio Lista
  - Camionetas / SUV:    (PYG / 5 +  85.000) / 0.85 -> Precio Lista
  - Camiones:            (PYG / 5 + 100.000) / 0.85 -> Precio Lista
  - Agrícola/Industrial: (PYG / 5 + 170.000) / 0.85 -> Precio Lista

Regla de cruce:
  - Importa todas las cubiertas nuevas (con foto full-res cuando existe, o image_url=null si no tiene foto).
  - Si ya existe en Le Radial: SOLO baja el precio si Ferrari queda más barato (>= $500 abajo)
    y completa foto si la existente estaba vacía.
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
NON_TIRE_RE = re.compile(r"\b(camara|cámara|protector|valvula|válvula|llanta|bateria|batería|aceite|filtro|bicicleta|bici|moto|cuatriciclo)\b", re.I)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|rf|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_RE = re.compile(r"(?:\bLT\b|R\d{2}(?:\.\d)?C\b)", re.I)

FERRARI_CATS = [
    (56, "autos"),
    (59, "camionetas"),
    (58, "camionetas"),
    (57, "camiones"),
    (2, "agricolas"),
]

KNOWN_BRANDS = [
    "BFGOODRICH", "BF GOODRICH", "BRIDGESTONE", "CONTINENTAL", "MICHELIN", "PIRELLI",
    "GOODYEAR", "FIRESTONE", "YOKOHAMA", "DUNLOP", "HANKOOK", "KUMHO", "TOYO",
    "FALKEN", "NEXEN", "COOPER", "KENDA", "COMPASAL", "DURABLE", "DURATURN",
    "LINGLONG", "WESTLAKE", "WEST LAKE", "GT RADIAL", "GITI", "MAXTREK", "FIREMAX",
    "TRIANGLE", "WANLI", "WINDFORCE", "OVATION", "GOODRIDE", "HIFLY", "SUNFULL",
    "LANVIGATOR", "DOUBLESTAR", "HAIDA", "KAPSEN", "ADVANCE", "ARMOUR", "FATE",
    "GENERAL TIRE", "GENERAL", "SAILUN", "APLUS", "MAXXIS", "SUMITOMO", "ACCELERA",
    "FORMULA", "FORCEUM", "ZEETEX", "ROADX", "BLACKLION", "TORNEL", "JK TYRE",
    "BKT", "ALLIANCE", "GALAXY", "TRELLEBORG", "CEAT", "APOLLO", "MRF", "TVS",
    "AEOLUS", "DOUBLE COIN", "CHAOYANG", "GOODTIRE", "MAGNUM", "PROMETEON",
]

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
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "bmw", "mercedes", "benz", "audi", "porsche",
    "vw", "volkswagen", "volvo", "tesla", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "fr",
    "mfs", "fsl", "rp", "si", "seal", "inside", "hl", "b", "j", "lr", "extra", "load",
    "reforzada", "reforzado", "telas", "4telas", "6telas", "8telas", "10telas",
    "12telas", "14telas", "16telas", "18telas", "4pr", "6pr", "8pr", "10pr", "12pr",
    "14pr", "16pr", "18pr", "20pr", "4p", "6p", "8p", "10p", "12p", "14p", "16p",
    "18p", "20p", "set", "ks", "s-i", "pncs", "elect",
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
    raw = re.sub(r"\s+([ZVP]?R)", r"\1", raw)
    return re.sub(r"\s+", " ", raw).strip()


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b and s.startswith(b):
        s = s[len(b):]
    s = re.sub(r"\b\d{3}\s*/\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    s = re.sub(r"\b\d{1,2}(?:pr|p|l|telas)\b", " ", s)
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


def refine_category(base_cat: str, title: str, size: str) -> tuple[str, list[str]]:
    text = strip_accents(f"{title} {size}").upper()
    ns = norm_size(size)
    if base_cat == "agricolas":
        if re.search(r"\b(OTR|IND|INDUSTRIAL|LOADER|FORKLIFT|SKID|L-?2|L-?3|L-?5|E-?2|E-?3|G-?2|R-?4|17\.5-?25|20\.5-?25|23\.5-?25|19\.5L-24|10-16\.5|12-16\.5|16/70-2[04])\b", text):
            return "industriales", ["industriales"]
        return "agricolas", ["agricolas"]
    if base_cat == "camiones":
        return "camiones", ["camiones"]
    # Within autos/camionetas, refine C/LT/SUV
    if re.search(r"\b(CARRIER|CHRONO|AGILIS|PORTRAN|VAN|CARGO|LTR|LT\d|R1[23456]C|8TELAS|10TELAS|8PR|10PR|A/T|AT\b|ATR|M/T|MT\b|MTR|WRANGLER|ALL TERRAIN)\b", text) or re.search(r"\b(?:30|31|32|33|35|37)X\d", ns):
        return "camionetas", ["camionetas", "suv"]
    if base_cat == "camionetas":
        if re.search(r"\b(SUV|SCORPION VERDE|SCORPION ZERO|SCORPION HT|CROSSCONTACT|DUELER H/T|GRANDTREK|CRUGEN)\b", text):
            return "suv", ["suv", "camionetas"]
        return "camionetas", ["camionetas", "suv"]
    return "autos", ["autos"]


def calc_price_ars(price_pyg: int, category: str) -> int:
    base_ars = price_pyg / PYG_PER_ARS
    surcharge = SURCHARGE_BY_CAT.get(category, 75000)
    target_transfer = base_ars + surcharge
    return int(round((target_transfer / 0.85) / 100.0) * 100)


def upgrade_ferrari_img(img_url: str) -> str | None:
    if not img_url:
        return None
    u = html_lib.unescape(img_url).strip()
    if any(bad in u.lower() for bad in ("placeholder", "no_image", "sin-imagen", "default", "frente-200x200")):
        return None
    # Try upgrading /image/cache/catalog/foo-228x228.png -> /image/catalog/foo.png
    m = re.match(r"^(https://ferrari\.com\.py)/image/cache/(.+)-\d+x\d+(\.[a-zA-Z0-9]+)$", u)
    if m:
        orig = f"{m.group(1)}/image/{m.group(2)}{m.group(3)}"
        try:
            req = urllib.request.Request(orig, headers=HEADERS, method="HEAD")
            with urllib.request.urlopen(req, timeout=8) as r:
                if r.status == 200:
                    return orig
        except Exception:
            pass
    return u


def fetch_all_ferrari() -> list[dict]:
    print("[1/3] Descargando las 5 categorías de Ferrari Autocentro (Autos, Camionetas, Utilitarios, Camiones, Agrícola/Industrial)...")
    raw_by_url = {}

    for cid, base_cat in FERRARI_CATS:
        page = 1
        cat_count = 0
        while page <= 10:
            u = f"https://ferrari.com.py/index.php?route=product/search&search=+&category_id={cid}" + (f"&page={page}" if page > 1 else "")
            h = fetch_url(u, retries=3)
            # Parse product cards: each has an <img ...> + <h6 class="montserrat-medium ...">TITLE</h6> + G$PRICE
            # Split around each <h6 class="montserrat-medium
            blocks = re.findall(
                r'<a\s+href="(https://ferrari\.com\.py/es-py/[^"?]+(?:\?[^"]*)?)"[^>]*>\s*<img\s+src="([^"]*)"[^>]*>.*?<h6[^>]*>(.*?)</h6>.*?<strong[^>]*>\s*(G\$[\d,\.]+)',
                h,
                re.S | re.I,
            )
            page_new = 0
            for href_raw, img_raw, title_raw, price_raw in blocks:
                href = html_lib.unescape(href_raw).split("?")[0].strip()
                title = html_lib.unescape(re.sub(r"<[^>]+>", "", title_raw)).strip()
                title = re.sub(r"\s+", " ", title)
                p_digits = re.sub(r"[^\d]", "", price_raw)
                price_pyg = int(p_digits) if p_digits else 0
                if href not in raw_by_url:
                    raw_by_url[href] = {
                        "url": href,
                        "title": title,
                        "price_pyg": price_pyg,
                        "img_raw": img_raw,
                        "base_cat": base_cat,
                    }
                    page_new += 1
                    cat_count += 1

            tot = re.search(r"(?:Mostrando|Showing|Exibindo)\s+\d+\s+(?:a|to)\s+\d+\s+(?:de|of)\s+(\d+)\s+\((\d+)", h, re.I)
            total_pages = int(tot.group(2)) if tot else page
            if page >= total_pages or page_new == 0:
                break
            page += 1
        print(f"      Categoría {cid} ({base_cat}): {cat_count} cubiertas")

    print(f"      Total únicas descargadas de Ferrari: {len(raw_by_url)}")

    # Upgrade image URLs to full-res in parallel (keeping image_url=None when placeholder/missing!)
    entries = list(raw_by_url.values())
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        img_futs = {ex.submit(upgrade_ferrari_img, e["img_raw"]): e for e in entries}
        for fut in concurrent.futures.as_completed(img_futs):
            e = img_futs[fut]
            e["image_url"] = fut.result()

    parsed = []
    skipped = 0
    for e in entries:
        title = e["title"]
        price_pyg = e["price_pyg"]
        if price_pyg <= 50000:
            skipped += 1
            continue
        if BLOCKED_RE.search(f"{title} {e['url']}") or NON_TIRE_RE.search(title):
            skipped += 1
            continue

        clean_title = re.sub(r"^(?:CUBIERTAS?|NEUM[AÁ]TICOS?|PNEUS?)\s+", "", title, flags=re.I).strip()

        # Brand
        brand = ""
        up = clean_title.upper()
        for kb in sorted(KNOWN_BRANDS, key=len, reverse=True):
            if up.startswith(kb + " ") or f" {kb} " in f" {up} ":
                brand = kb
                break
        if not brand:
            brand = clean_title.split()[0].upper() if clean_title else ""
        if not brand or BLOCKED_RE.search(brand):
            skipped += 1
            continue

        # Size
        m_sz = re.search(
            r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?(?:LT)?\b"
            r"|\b(?:LT)?\d{2}(?:\.\d)?X\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT)?\b"
            r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
            r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?\s*-\s*\d{1,2}(?:\.\d)?\b"
            r"|\b\d{2,3}/\d{2,3}-\d{2}(?:\.\d)?\b",
            clean_title,
            re.I,
        )
        if not m_sz:
            skipped += 1
            continue
        size = clean_display_size(m_sz.group(0))

        # Model
        tmp = re.sub(rf"\b{re.escape(brand)}\b", "", clean_title, count=1, flags=re.I)
        tmp = re.sub(re.escape(m_sz.group(0)), "", tmp, count=1, flags=re.I)
        model = re.sub(r"\s+", " ", tmp).strip(" -/")
        if not model:
            model = "Standard"

        cat, cats = refine_category(e["base_cat"], clean_title, size)
        price_ars = calc_price_ars(price_pyg, cat)
        cat_label = {
            "autos": "auto",
            "camionetas": "camioneta y utilitario",
            "suv": "SUV y camioneta",
            "camiones": "camión y transporte pesado",
            "agricolas": "maquinaria agrícola",
            "industriales": "maquinaria industrial y vial",
        }.get(cat, "vehículo")

        desc = (
            f"Neumático {brand.title()} {model} medida {size}, diseñado para {cat_label}. "
            f"Excelente agarre, durabilidad y estabilidad en todo tipo de caminos. "
            f"Disponible en Le Radial con garantía oficial, 15% OFF por transferencia, 6 cuotas fijas y envíos a todo el país."
        )

        parsed.append({
            "url": e["url"],
            "title": title,
            "brand": brand,
            "model": model,
            "size": size,
            "category": cat,
            "categories": cats,
            "price_pyg": price_pyg,
            "price_ars": price_ars,
            "image_url": e["image_url"],  # Puede ser None si no tiene foto (el usuario pidió subirlas igual!)
            "description": desc,
        })

    with_img = sum(1 for x in parsed if x["image_url"])
    no_img = len(parsed) - with_img
    print(f"      Válidas parseadas: {len(parsed)} (con foto: {with_img} | sin foto incluidas: {no_img} | descartadas: {skipped})")
    print(f"      Marcas principales: {Counter(x['brand'] for x in parsed).most_common(12)}")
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


def match_and_build(ferrari_items: list[dict], lr_rows: list[dict]):
    print("[3/3] Cruzando Ferrari Autocentro vs Le Radial...")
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

    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}
    matched_urls = set()

    for fe in ferrari_items:
        cand_slug = slugify(f"{fe['brand']}-{fe['model']}-{fe['size']}")
        if cand_slug in lr_by_slug:
            r_ex = lr_by_slug[cand_slug]
            matched_urls.add(fe["url"])
            matched_lr_best[r_ex["id"]] = (1.0, r_ex, fe)
            continue

        nb = norm_brand(fe["brand"])
        ns = norm_size(fe["size"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        f_toks = model_tokens(fe["model"], fe["brand"])
        f_rf = bool(RUNFLAT_RE.search(f"{fe['model']} {fe['size']}"))
        f_cargo = bool(CARGO_RE.search(f"{fe['model']} {fe['size']}"))

        best = []
        for r in candidates:
            if r["_rf"] != f_rf or r["_cargo"] != f_cargo:
                continue
            lr_toks = r["_tokens"]
            if not f_toks or not lr_toks:
                continue
            inter = f_toks & lr_toks
            if not inter:
                continue
            jacc = len(inter) / len(f_toks | lr_toks)
            f_nums = {t for t in f_toks if re.search(r"\d", t)}
            lr_nums = {t for t in lr_toks if re.search(r"\d", t)}
            if f_nums != lr_nums and not (f_nums and lr_nums and (f_nums <= lr_nums or lr_nums <= f_nums) and jacc >= 0.72):
                continue
            if jacc >= 0.68 or (len(inter) >= 2 and len(inter) / min(len(f_toks), len(lr_toks)) >= 0.85):
                best.append((jacc, r))

        if best:
            matched_urls.add(fe["url"])
            best.sort(key=lambda x: x[0], reverse=True)
            top = best[0][0]
            for sc, r in best:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and fe["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, fe)

    updates = []
    skipped_higher = 0
    for lr_id, (sc, r, fe) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = fe["price_ars"]
        if old_price > 0 and new_price >= old_price - 500:
            skipped_higher += 1
            continue
        upd = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "category": fe["category"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "pyg": fe["price_pyg"],
            "diff_ars": new_price - old_price,
        }
        if not r.get("image_url") and fe["image_url"]:
            upd["image_url"] = fe["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = fe["description"]
        updates.append(upd)

    inserts = []
    seen_new_keys = set()
    for fe in ferrari_items:
        if fe["url"] in matched_urls:
            continue
        slug = slugify(f"{fe['brand']}-{fe['model']}-{fe['size']}")
        if not slug or slug in existing_slugs:
            continue
        dedup_key = (norm_brand(fe["brand"]), norm_size(fe["size"]), fe["model"].lower())
        if dedup_key in seen_new_keys:
            continue
        seen_new_keys.add(dedup_key)
        existing_slugs.add(slug)

        inserts.append({
            "brand": fe["brand"],
            "model": fe["model"],
            "size": fe["size"],
            "category": fe["category"],
            "categories": fe["categories"],
            "price_ars": fe["price_ars"],
            "stock": 8,
            "image_url": fe["image_url"],
            "description": fe["description"],
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
        })

    updates.sort(key=lambda x: x["diff_ars"])
    ins_cats = dict(Counter(x["category"] for x in inserts))
    ins_brands = Counter(x["brand"] for x in inserts).most_common(10)
    ins_no_img = sum(1 for x in inserts if not x["image_url"])

    print(f"      Coincidencias totales: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio (Ferrari más barato): {len(updates)}")
    print(f"        - Respetadas sin tocar (Le Radial ya era más barato): {skipped_higher}")
    print(f"      Modelos NUEVOS para importar: {len(inserts)} (con foto: {len(inserts) - ins_no_img} | sin foto: {ins_no_img})")
    print(f"        - Por categoría: {ins_cats}")
    print(f"        - Top marcas nuevas: {ins_brands}")

    print("\n      TOP 10 BAJADAS CON FERRARI:")
    for u in updates[:10]:
        print(f"        {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (₲{u['pyg']:,}) | Dif: ${u['diff_ars']:,}")

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = "ferrari-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "ferrari.com.py",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_pyg": PYG_PER_ARS,
        "summary": {
            "ferrari_total": len(ferrari_items),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
            "inserts_count": len(inserts),
            "inserts_with_photo": len(inserts) - ins_no_img,
            "inserts_without_photo": ins_no_img,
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
        "inserts": inserts,
    }
    sync_path = out_dir / "ferrari-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261206020000_sync_ferrari_catalog.sql"
    lines = [
        f"-- Sincronización Ferrari Autocentro PY (1 ARS = {PYG_PER_ARS} PYG) | Updates: {len(updates)} | Inserts: {len(inserts)}",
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
    raw_cache = ROOT / "scripts" / "ferrari_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/3] Usando caché local {raw_cache}...")
        fe = json.loads(raw_cache.read_text(encoding="utf-8"))
    else:
        fe = fetch_all_ferrari()
        raw_cache.write_text(json.dumps(fe, ensure_ascii=False), encoding="utf-8")
    lr = fetch_all_leradial()
    match_and_build(fe, lr)
    print("\n¡Listo!")
