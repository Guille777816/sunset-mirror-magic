#!/usr/bin/env python3
"""
Descarga el catálogo completo de NEUPAR Paraguay (https://neupar.com.py):
  - Todos los NEUMÁTICOS (autos, camionetas, SUV, camiones, agrícolas/industriales)
  - Todas las LLANTAS (aluminio y acero)
Excluye XBRI, Sunset y lonas/accesorios no solicitados.

Precio según pedido exacto del cliente:
  - Lee la cotización real en Pesos Argentinos que muestra Neupar (actualmente 1 USD = 1.630 ARS)
  - Precio final = round(USD * ARS_PER_USD) + 75.000 ARS (para todos)

Genera:
  1) public/data/neupar-full-sync.json  (para aplicar en 1 clic desde /admin)
  2) public/data/neupar-catalogo-completo.csv (lista completa en Excel/CSV)
  3) supabase/migrations/20261210185000_sync_neupar_full.sql
"""

import csv
import html as html_lib
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "https://neupar.com.py"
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

DEFAULT_NEUPAR_ARS_PER_USD = 1630.0
FIXED_SURCHARGE_ARS = 75000

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
EXCLUDED_NON_TIRE_WHEEL_RE = re.compile(
    r"\b(lona|carpa|camara|cámara|valvula|válvula|bateria|batería|aceite|filtro|bicicleta|bici|servicio|alineacion|balanceo)\b",
    re.I,
)
WHEEL_RE = re.compile(r"\b(llanta|llantas|roda|rodas)\b", re.I)

BRAND_FIX = {
    "MINELL": "MINNELL",
    "MINNELL": "MINNELL",
    "FRZTRAC": "FAZTRAC",
    "FAZTRAC": "FAZTRAC",
    "ZEXTOU": "ZEXTOUR",
    "ZEXTOUR": "ZEXTOUR",
    "COTECHOO": "COTECHOO",
    "HICIY": "HIFLY",
    "HIFLY": "HIFLY",
    "THREE-A": "THREE-A",
    "THREE A": "THREE-A",
    "ROYAL BLACK": "ROYALBLACK",
    "ROYALBLACK": "ROYALBLACK",
    "ROAD CRUZA": "ROADCRUZA",
    "ROADCRUZA": "ROADCRUZA",
    "SUN FULL": "SUNFULL",
    "SUNFULL": "SUNFULL",
    "LANDSAIL": "LANDSAIL",
    "TRIANGLE": "TRIANGLE",
    "LINGLONG": "LINGLONG",
    "LANVIGATOR": "LANVIGATOR",
    "FIREMAX": "FIREMAX",
    "NEUPAR": "NEUPAR",
    "AUSTONE": "AUSTONE",
    "FORTUNE": "FORTUNE",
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
    "PRINX": "PRINX",
    "CHAOYANG": "CHAOYANG",
    "MIRAGE": "MIRAGE",
    "BLACKHAWK": "BLACKHAWK",
    "CROSSLEADER": "CROSSLEADER",
    "LUXXAN": "LUXXAN",
    "MOMO": "MOMO",
    "RADAR": "RADAR",
    "TORNEL": "TORNEL",
    "CONSTANCY": "CONSTANCY",
    "ARIVO": "ARIVO",
    "GRENLAND": "GRENLANDER",
    "ROADX": "ROADX",
    "TRISTAR": "TRISTAR",
    "IMPERIAL": "IMPERIAL",
    "MINERVA": "MINERVA",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "cub",
    "rf", "fr", "mfs", "extra", "load", "reforzada", "reforzado", "suv", "van",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def slugify(s: str) -> str:
    s = strip_accents(s).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")[:110]


def encode_image_url(url: str) -> str | None:
    if not url:
        return None
    p = urllib.parse.urlsplit(url.strip())
    path = urllib.parse.quote(urllib.parse.unquote(p.path), safe="/-_.~")
    return urllib.parse.urlunsplit((p.scheme, p.netloc, path, p.query, p.fragment))


def norm_size_key(raw: str) -> str:
    s = strip_accents(raw or "").upper().replace(",", ".")
    s = re.sub(r"\s+", "", s)
    s = s.replace("ZR", "R").replace("VR", "R").replace("PR", "R")
    s = re.sub(r"^LT", "", s)
    s = re.sub(r"(?:LT|C)$", "", s)
    return s


def clean_display_size(raw: str) -> str:
    s = re.sub(r"\s+", "", raw.upper()).replace(",", ".")
    s = s.replace("×", "X").replace("*", "X")
    s = re.sub(r"(\d)/(\d+)[ZVP]R(\d+)", r"\1/\2ZR\3", s)
    return s


def detect_live_neupar_ars_rate(sample_url: str, sample_usd: float) -> float:
    """Lee la cotización real en P$ (ARS) que muestra Neupar en su página."""
    if not sample_url or sample_usd <= 0:
        return DEFAULT_NEUPAR_ARS_PER_USD
    try:
        req = urllib.request.Request(sample_url, headers={**HEADERS, "Accept": "text/html"})
        html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "ignore")
        m = re.search(r"wca-multi-currency-price[^>]*>(.*?)</small>", html, re.S | re.I)
        if m:
            txt = re.sub(r"<[^>]+>", " ", m.group(1))
            pm = re.search(r"P\$\s*([\d\.,]+)", txt)
            if pm:
                ars_val = float(pm.group(1).replace(".", "").replace(",", "."))
                rate = round(ars_val / sample_usd, 2)
                if 800 <= rate <= 3000:
                    print(f"      Cotización ARS en vivo detectada en Neupar: 1 USD = {rate:,.2f} ARS (ej. USD {sample_usd} -> P$ {ars_val:,.0f})")
                    return rate
    except Exception as e:
        print(f"      Aviso: no se pudo leer cotización en vivo ({e}), usando {DEFAULT_NEUPAR_ARS_PER_USD}")
    return DEFAULT_NEUPAR_ARS_PER_USD


def extract_brand(name: str, api_brands: list[str], is_wheel: bool) -> str:
    if api_brands:
        b = strip_accents(api_brands[0]).upper().strip()
        if b in BRAND_FIX:
            return BRAND_FIX[b]
        if b:
            return b
    up = strip_accents(name).upper()
    for kb in sorted(BRAND_FIX.keys(), key=len, reverse=True):
        if re.search(rf"\b{re.escape(kb)}\b", up):
            return BRAND_FIX[kb]
    if is_wheel:
        return "NEUPAR"
    # Fallback: tomar primera palabra alfabética que no sea ruido
    for tok in re.findall(r"[A-Z][A-Z0-9-]{2,}", up):
        if tok not in ("LLANTA", "RODAS", "CUBIERTA", "NEUMATICO", "SUV", "VAN", "HT", "AT", "MT", "XL", "PR"):
            return BRAND_FIX.get(tok, tok)
    return "NEUPAR"


def classify_tire_category(name: str, model: str, size: str, cats_raw: list[str]) -> tuple[str, list[str]]:
    text = strip_accents(f"{name} {model} {' '.join(cats_raw)}").upper()
    ns = norm_size_key(size)

    rim_m = re.search(r"(?:R|-)(\d{2}(?:\.\d)?)\b", ns)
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
        or re.search(r"\b(CAMION|TRUCK|16PR|18PR|20PR|16T|18T|20T)\b", text)
        or re.search(r"\b(295/80|315/80|275/80|385/65|11R22|12R22|10\.00R20|11\.00R20|7\.50R16|8\.25R16|9\.5R17\.5|10R17\.5)\b", ns)
    ):
        return "camiones", ["camiones"]

    if (
        re.search(
            r"\b(A/T|AT\b|M/T|MT\b|R/T|RT\b|AT606|AT601|A/T601|RA1100|RA3200|WILDTRAC|SUMTIRA\s*VAN|VAN\b|CARGO|VIGOROUS|MUD|ALL\s*TERRAIN|RUGGED|08PR|8PR|10PR|6PR|PICKUP)\b",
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


def fetch_all_neupar() -> tuple[list[dict], float]:
    print("[1/3] Descargando TODO el catálogo de Neupar PY (neumáticos + llantas)...")
    raw_items = []
    for page in range(1, 30):
        url = f"{BASE_URL}/wp-json/wc/store/v1/products?per_page=50&page={page}"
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
                time.sleep(1.5 * (attempt + 1))
        if not batch:
            break
        raw_items.extend(batch)
        if len(batch) < 50:
            break
        time.sleep(0.25)

    print(f"      Total bruto en API Neupar: {len(raw_items)} productos")

    # Detectar cotización ARS en vivo desde un producto muestra con precio > 0
    ars_rate = DEFAULT_NEUPAR_ARS_PER_USD
    for p in raw_items:
        pr = p.get("prices") or {}
        mu = int(pr.get("currency_minor_unit") or 2)
        usd = int(pr.get("price") or 0) / (10 ** mu)
        if usd >= 50 and p.get("permalink"):
            ars_rate = detect_live_neupar_ars_rate(p["permalink"], usd)
            break

    parsed = []
    skipped_blocked = 0
    skipped_lonas_other = 0
    skipped_no_price = 0
    skipped_out_of_stock = 0

    for p in raw_items:
        name = html_lib.unescape(p.get("name") or "").strip()
        name = re.sub(r"\s+", " ", name)
        cats_raw = [html_lib.unescape(c.get("name") or "") for c in (p.get("categories") or [])]
        cat_slugs = [str(c.get("slug") or "").lower() for c in (p.get("categories") or [])]
        api_brands = [html_lib.unescape(b.get("name") or "") for b in (p.get("brands") or [])]
        full_check = f"{name} {' '.join(api_brands)} {' '.join(cats_raw)}"

        if BLOCKED_RE.search(full_check):
            skipped_blocked += 1
            continue

        is_wheel = ("llanta" in cat_slugs) or bool(WHEEL_RE.search(name))
        is_tire_cat = any(c in cat_slugs for c in ("cubiertas", "autos", "suv-pickup", "camiones", "agricolas"))
        is_lona = ("lonas" in cat_slugs) or (not is_tire_cat and not is_wheel and bool(EXCLUDED_NON_TIRE_WHEEL_RE.search(full_check)))
        if is_lona and not is_wheel:
            skipped_lonas_other += 1
            continue

        pr = p.get("prices") or {}
        mu = int(pr.get("currency_minor_unit") or 2)
        price_usd = int(pr.get("price") or 0) / (10 ** mu)
        if price_usd <= 0:
            skipped_no_price += 1
            continue

        in_stock = bool(p.get("is_in_stock"))
        mx = (p.get("add_to_cart") or {}).get("maximum")
        if not in_stock:
            skipped_out_of_stock += 1
            continue
        stock_val = min(int(mx), 50) if (mx is not None and int(mx) > 0) else 10

        neupar_ars = int(round(price_usd * ars_rate))
        final_price_ars = neupar_ars + FIXED_SURCHARGE_ARS

        imgs = p.get("images") or []
        img_url = encode_image_url(imgs[0].get("src") or "") if imgs else None

        brand = extract_brand(name, api_brands, is_wheel)
        if BLOCKED_RE.search(brand):
            skipped_blocked += 1
            continue

        if is_wheel:
            # Extraer medida de llanta (ej: 8.25X22.5, 7.50X22.50, 17.5*6.00, 6.00×17.50, 11.75X22.50)
            m_w = re.search(
                r"\b\d{1,2}(?:[.,]\d{1,2})?\s*[xX×*]\s*\d{1,2}(?:[.,]\d{1,2})?\b",
                name,
            )
            size = clean_display_size(m_w.group(0)) if m_w else "22.5"
            # Normalizar modelo descriptivo claro empezando con "Llanta"
            clean_title = re.sub(r"^RODAS\b", "Llanta", name, flags=re.I)
            if not re.match(r"^LLANTA\b", clean_title, re.I):
                clean_title = f"Llanta {clean_title}"
            # Quitar la marca repetida y la medida para dejar el modelo prolijo
            model = clean_title
            if m_w:
                model = re.sub(re.escape(m_w.group(0)), "", model, count=1, flags=re.I)
            model = re.sub(rf"\b{re.escape(brand)}\b", "", model, count=1, flags=re.I)
            model = re.sub(r"\s+", " ", model).strip(" -/.|")
            if not model.lower().startswith("llanta"):
                model = f"Llanta {model}".strip()
            cat = "camiones"
            cats = ["camiones"]
            kind = "llanta"
            desc = (
                f"{model} marca {brand.title()} medida {size} para camión y transporte pesado. "
                f"Alta resistencia y terminación de primera calidad. "
                f"Disponible en Le Radial SRL con envíos a todo el país."
            )
        else:
            # Neumático (acepta XL pegado al rodado ej: 225/50R18XL)
            m_sz = re.search(
                r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?(?:LT)?(?=(?:XL)?\b)"
                r"|\b(?:LT)?\d{2}(?:\.\d)?\s*[xX×]\s*\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT)?(?=(?:XL)?\b)"
                r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?(?=(?:XL)?\b)"
                r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|[xX×]\d{1,2}(?:\.\d)?)?\s*-\s*\d{1,2}(?:\.\d)?\b"
                r"|\b\d{2,3}/\d{2,3}-\d{2}(?:\.\d)?\b",
                name,
                re.I,
            )
            if not m_sz:
                skipped_lonas_other += 1
                continue
            size = clean_display_size(m_sz.group(0))
            tmp = re.sub(re.escape(m_sz.group(0)), "", name, count=1, flags=re.I)
            for alias, canon in BRAND_FIX.items():
                if canon == brand:
                    tmp = re.sub(rf"\b{re.escape(alias)}\b", "", tmp, count=1, flags=re.I)
            tmp = re.sub(rf"\b{re.escape(brand)}\b", "", tmp, count=1, flags=re.I)
            model = re.sub(r"\s+", " ", tmp).strip(" -/.|")
            if model and model == model.lower():
                model = model.upper()
            if not model or len(model) < 2:
                model = "Touring"
            cat, cats = classify_tire_category(name, model, size, cats_raw)
            kind = "neumatico"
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
                f"Disponible en Le Radial SRL con envíos a todo el país."
            )

        parsed.append({
            "kind": kind,
            "source": "Neupar",
            "url": p.get("permalink") or f"{BASE_URL}/?p={p.get('id')}",
            "title": name,
            "brand": brand,
            "model": model,
            "size": size,
            "category": cat,
            "categories": cats,
            "price_usd": round(price_usd, 2),
            "neupar_ars": neupar_ars,
            "price_ars": final_price_ars,
            "stock": stock_val,
            "image_url": img_url,
            "description": desc,
        })

    kind_counts = dict(Counter(x["kind"] for x in parsed))
    print(
        f"      Neupar procesados: {len(parsed)} ({kind_counts}) | "
        f"sin_stock={skipped_out_of_stock} | xbri_bloqueadas={skipped_blocked} | lonas_otros={skipped_lonas_other} | sin_precio={skipped_no_price}"
    )
    return parsed, ars_rate


def fetch_all_leradial() -> list[dict]:
    print("[2/3] Descargando catálogo actual de Le Radial (Supabase)...")
    all_rows = []
    page_size = 1000
    offset = 0
    while True:
        url = (
            f"{SUPABASE_URL}/rest/v1/products"
            f"?select=id,slug,brand,model,size,category,categories,price_ars,stock,image_url,description,is_active"
            f"&order=id.asc&limit={page_size}&offset={offset}"
        )
        req = urllib.request.Request(
            url,
            headers={
                "apikey": SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as r:
            batch = json.loads(r.read().decode("utf-8"))
        if not batch:
            break
        all_rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    print(f"      Total en Le Radial: {len(all_rows)} productos")
    return all_rows


def model_tokens(s: str) -> set[str]:
    cleaned = strip_accents(s or "").lower()
    cleaned = re.sub(r"[^a-z0-9]+", " ", cleaned)
    return {t for t in cleaned.split() if len(t) >= 2 and t not in NOISE_TOKENS}


def score_model(a: str, b: str) -> float:
    ta, tb = model_tokens(a), model_tokens(b)
    if not ta or not tb:
        return 0.0
    inter = ta & tb
    if not inter:
        return 0.0
    return len(inter) / max(len(ta), len(tb))


def build_outputs(items: list[dict], lr_rows: list[dict], ars_rate: float):
    print("[3/3] Cruzando contra Le Radial y generando archivos...")

    # Deduplicar dentro de Neupar por (kind, brand, size, model)
    by_key: dict[tuple[str, str, str, str], dict] = {}
    for it in items:
        k = (it["kind"], it["brand"].upper(), norm_size_key(it["size"]), slugify(it["model"]))
        prev = by_key.get(k)
        if prev is None or it["price_ars"] < prev["price_ars"]:
            by_key[k] = it
    deduped = list(by_key.values())

    # 1. Guardar CSV completo descargable de Neupar (todos los neumáticos + llantas)
    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    csv_path = out_dir / "neupar-catalogo-completo.csv"
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow([
            "Tipo",
            "Marca",
            "Medida",
            "Modelo",
            "Categoría",
            "Stock",
            "Precio Neupar USD",
            f"Precio Neupar ARS (x{int(ars_rate)})",
            "Precio Final (+75.000 ARS)",
            "Foto URL",
            "URL Neupar",
        ])
        for it in sorted(deduped, key=lambda x: (0 if x["kind"] == "llanta" else 1, x["brand"], x["size"])):
            w.writerow([
                "Llanta" if it["kind"] == "llanta" else "Neumático",
                it["brand"],
                it["size"],
                it["model"],
                it["category"],
                it["stock"],
                f"{it['price_usd']:.2f}",
                it["neupar_ars"],
                it["price_ars"],
                it["image_url"] or "",
                it["url"],
            ])
    print(f"      -> {csv_path} ({len(deduped)} filas)")

    # 2. Cruzar contra Le Radial
    existing_slugs = {str(r.get("slug") or "").lower() for r in lr_rows if r.get("slug")}
    lr_index: dict[tuple[str, str], list[dict]] = {}
    for r in lr_rows:
        b = strip_accents(str(r.get("brand") or "")).upper().strip()
        b = BRAND_FIX.get(b, b)
        sz = norm_size_key(str(r.get("size") or ""))
        if b and sz:
            lr_index.setdefault((b, sz), []).append(r)

    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}
    matched_urls: set[str] = set()

    for it in deduped:
        b = it["brand"].upper()
        sz = norm_size_key(it["size"])
        cands = lr_index.get((b, sz), [])
        scored = []
        for r in cands:
            r_is_wheel = bool(WHEEL_RE.search(f"{r.get('model') or ''} {r.get('slug') or ''}"))
            if (it["kind"] == "llanta") != r_is_wheel:
                continue
            sc = score_model(it["model"], str(r.get("model") or ""))
            if sc >= 0.45:
                scored.append((sc, r))
        if scored:
            scored.sort(key=lambda x: x[0], reverse=True)
            top = scored[0][0]
            matched_urls.add(it["url"])
            for sc, r in scored:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and it["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, it)

    updates = []
    skipped_same_or_higher = 0
    for lr_id, (_sc, r, it) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = it["price_ars"]
        if old_price > 0 and new_price >= old_price - 500:
            skipped_same_or_higher += 1
            continue
        upd = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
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
            "_kind": it["kind"],
            "_usd": it["price_usd"],
            "_neupar_ars": it["neupar_ars"],
        })

    updates.sort(key=lambda x: x["diff_ars"])
    ins_cats = dict(Counter(x["category"] for x in inserts))
    ins_kinds = dict(Counter(x["_kind"] for x in inserts))
    clean_inserts = [{k: v for k, v in ins.items() if not k.startswith("_")} for ins in inserts]

    print(f"      Coincidencias con Le Radial: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio: {len(updates)}")
    print(f"        - Sin tocar (Le Radial ya era más barato): {skipped_same_or_higher}")
    print(f"      NUEVOS para importar: {len(clean_inserts)} (por tipo: {ins_kinds} | por cat: {ins_cats})")

    print("\n      === LLANTAS DESCARGADAS ===")
    for it in [x for x in deduped if x["kind"] == "llanta"]:
        print(f"        {it['brand']} | {it['size']} | {it['model']} -> Neupar ARS ${it['neupar_ars']:,} + $75.000 = ${it['price_ars']:,}")

    print("\n      === TOP 10 BAJADAS DE PRECIO ===")
    for u in updates[:10]:
        print(f"        {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (Dif: ${u['diff_ars']:,})")

    version = "neupar-full-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "neupar.com.py (neumáticos + llantas, ARS Neupar + $75.000)",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_pyg": ars_rate,
        "summary": {
            "chacomer_total": len(deduped),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_same_or_higher,
            "inserts_count": len(clean_inserts),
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
    sync_path = out_dir / "neupar-full-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    raw_cache = ROOT / "scripts" / "neupar_full_raw.json"
    raw_cache.write_text(json.dumps(deduped, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"      -> {raw_cache} ({raw_cache.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    items, rate = fetch_all_neupar()
    lr = fetch_all_leradial()
    build_outputs(items, lr, rate)
    print("\n¡Descarga completa de Neupar finalizada!")
