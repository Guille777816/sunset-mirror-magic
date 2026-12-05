#!/usr/bin/env python3
"""
Descarga el catálogo completo de cubiertas de Chacomer Paraguay
(https://www.chacomer.com.py/auto/cubiertas.html), con foto HD y descripción + ficha técnica,
convierte PYG -> ARS (1 ARS = 5 PYG), aplica la fórmula de Le Radial:
  - Autos:              (base_ars +  75.000) / 0.85 -> Precio Lista (Transf -15% = base_ars +  75.000)
  - Camionetas / SUV:   (base_ars +  85.000) / 0.85 -> Precio Lista (Transf -15% = base_ars +  85.000)
  - Camiones:           (base_ars + 100.000) / 0.85 -> Precio Lista (Transf -15% = base_ars + 100.000)
  - Agrícola/Industrial:(base_ars + 170.000) / 0.85 -> Precio Lista (Transf -15% = base_ars + 170.000)

Cruza contra leradial.com.ar (zentoxxhovjnqytrngrr):
  - Importa todos los modelos nuevos que tengan FOTO real y DESCRIPCIÓN (excluyente).
  - Si ya existe en Le Radial, actualiza el precio SOLO si Chacomer queda más barato
    (y opcionalmente completa descripción si la existente estaba vacía).
  - Excluye XBRI / Sunset y excluye artículos no-cubierta (cámaras, protectores, válvulas).
"""

import concurrent.futures
import html as html_lib
import json
import re
import sys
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
NON_TIRE_RE = re.compile(r"\b(camara|cámara|protector|valvula|válvula|llanta|taza|parche|kit|inflador|compresor|aceite|bateria|batería)\b", re.I)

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
    "a plus": "aplus",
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

RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|rf|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_RE = re.compile(r"(?:\bLT\b|R\d{2}(?:\.\d)?C\b)", re.I)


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


def collect_chacomer_urls() -> list[dict]:
    print("[1/4] Recorriendo páginas de https://www.chacomer.com.py/auto/cubiertas.html ...")
    found = {}
    p = 1
    while p <= 40:
        url = f"https://www.chacomer.com.py/auto/cubiertas.html?p={p}" if p > 1 else "https://www.chacomer.com.py/auto/cubiertas.html"
        html = fetch_url(url)
        # Split by product-item-details (avoids nested <li> badge truncation)
        parts = html.split('class="product details product-item-details"')
        page_new = 0
        for c in parts[1:]:
            chunk = c[:3500]
            link_m = re.search(r'class="product-item-link"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', chunk, re.S)
            if not link_m:
                continue
            href = html_lib.unescape(link_m.group(1).strip())
            title = html_lib.unescape(re.sub(r"<[^>]+>", "", link_m.group(2)).strip())
            title = re.sub(r"\s+", " ", title)
            pr_m = re.search(r'data-price-amount="(\d+(?:\.\d+)?)"', chunk)
            price_pyg = int(round(float(pr_m.group(1)))) if pr_m else 0
            if href not in found:
                found[href] = {"url": href, "title": title, "price_pyg": price_pyg, "thumb": ""}
                page_new += 1

        pages = [int(x) for x in re.findall(r'[?&]p=(\d+)', html)]
        mx = max(pages) if pages else p
        print(f"      Página {p} (max visible {mx}): +{page_new} nuevas (acumulado: {len(found)})")
        if p >= mx or page_new == 0:
            break
        p += 1

    print(f"      Total URLs detectadas en Chacomer: {len(found)}")
    return list(found.values())


def classify_chacomer_category(title: str, size: str, specs: dict) -> tuple[str, list[str]]:
    veh = strip_accents(specs.get("Tipo de Vehículo", "") or "").upper()
    app = strip_accents(specs.get("Aplicación", "") or "").upper()
    text = strip_accents(f"{title} {size} {veh} {app}").upper()
    ns = norm_size(size)

    # Agrícola
    if (
        re.search(r"\b(AGR|AGRIC|TRACTOR|IMPLEMENT|ARROCER|FARM|LS-?2|R-?1W?|R-?2|F-?2|F-?3|I-?1)\b", text)
        or re.search(r"\b(11L|12\.5L|14\.9|16\.9|18\.4|23\.1|13\.6|12\.4|11\.2|9\.5-24|600/50-22\.5|400/60|500/60)\b", ns)
    ):
        return "agricolas", ["agricolas"]

    # Industrial / Vial / OTR / Autoelevador
    if (
        re.search(r"\b(OTR|IND|INDUSTRIAL|VIAL|LOADER|FORKLIFT|AUTOELEVADOR|MINER|SKID|MACIZA|L-?2D?|L-?3A?|L-?5|E-?2|E-?3|G-?2|R-?4|GLR08|GLR09)\b", text)
        or re.search(r"\b(16/70-2[04]|17\.5-?R?25|20\.5-?R?25|23\.5-?R?25|29\.5-?R?25|19\.5L-24|14-17\.5|10-16\.5|12-16\.5|18X7-8|28X9-15|6\.00-9|7\.00-12|5\.00-8|6\.50-10)\b", ns)
    ):
        return "industriales", ["industriales"]

    # Camión / Ómnibus / TBR
    rim_m = re.search(r"R(\d{2}(?:\.\d)?)", ns)
    rim = float(rim_m.group(1)) if rim_m else 0.0
    if (
        re.search(r"\b(TBR|CAMION|OMNIBUS|BUS|PESADO|DIRECCIONAL|TRACCION|MIXTO|16PR|18PR|20PR|22PR)\b", text)
        or rim in (17.5, 19.5, 22.5, 24.5)
        or re.search(r"\b(295/80|315/80|275/80|385/65|11R22|12R22|10\.00R20|11\.00R20|12\.00-?R?20|9\.00-?R?20|7\.50-?R?16|8\.25-?R?16|8\.25-?R?20)\b", ns)
    ):
        return "camiones", ["camiones"]

    # Camioneta / 4x4 / Pick-up / Utilitario / LT / C
    width_m = re.match(r"(\d{3})/", ns)
    width = int(width_m.group(1)) if width_m else 0
    if (
        re.search(r"\b(LTR|LT|PICK|CAMIONETA|4X4|UTILITARIO|FURGON|VAN|CARGO|M/T|MT\b|MT51|MT71|A/T|AT\b|AT51|AT52|AT3|R/T|MUD|LODO|TODO TERRENO|ALL TERRAIN|WRANGLER|ADVENTURO|PORTRAN|CHRONO|AGILIS)\b", text)
        or re.search(r"\b(?:30|31|32|33|35|37)X\d", ns)
        or re.search(r"R1[23456]C\b", size.upper())
        or re.search(r"\b(8PR|10PR|12PR|14PR)\b", text)
    ):
        return "camionetas", ["camionetas", "suv"]

    # SUV
    if re.search(r"\b(SUV|CROSSOVER|4X2|H/T|CRUGEN|SCORPION|DUELER|GRANDTREK|CROSSCONTACT)\b", text) and (width >= 215 or rim >= 16):
        return "suv", ["suv"]

    return "autos", ["autos"]


def clean_chacomer_description(raw_desc: str, specs: dict, brand: str, model: str, size: str) -> str:
    # Clean HTML description
    text = html_lib.unescape(re.sub(r"<[^>]+>", "\n", raw_desc or ""))
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines()]
    cleaned_lines = []
    for ln in lines:
        if not ln or ln.lower() in ("detalles", "descripción", "descripcion"):
            continue
        # Remove Chacomer-specific references (Paraguay, Guaraníes, TYC, instalación local)
        if re.search(r"chacomer|guaran[ií]|gs\.|instalaci[oó]n|tyc|cont[aá]ctenos al chat|paraguay", ln, re.I):
            continue
        cleaned_lines.append(ln)

    desc_body = " ".join(cleaned_lines).strip()

    # Append clean technical specs (excluding Chacomer internal notes)
    spec_parts = []
    for k in ("Marca", "Modelo", "Diseño", "Tipo de Vehículo", "Aplicación", "Cantidad de Telas", "Indice de Velocidad", "Indice de Carga", "Índice de Velocidad", "Índice de Carga"):
        v = specs.get(k, "").strip()
        if v and not re.search(r"chacomer|gs\.|tyc|no aplica|sin datos", v, re.I):
            spec_parts.append(f"{k}: {v}")

    if desc_body and spec_parts:
        full = f"{desc_body}\n\nFicha técnica: " + " · ".join(spec_parts) + "."
    elif desc_body:
        full = desc_body
    elif spec_parts:
        full = f"Neumático {brand} {model} medida {size}. Ficha técnica: " + " · ".join(spec_parts) + "."
    else:
        full = ""
    return full[:1400].strip()


def clean_image_url(url: str) -> str:
    if not url:
        return ""
    url = html_lib.unescape(url).replace("\\/", "/").strip()
    if "placeholder" in url.lower() or "no_selection" in url.lower():
        return ""
    # Strip ugly Magento query params that have empty height=&width=&canvas=:
    base = url.split("?")[0]
    if base.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
        return base
    return url


def parse_product_detail(entry: dict) -> dict | None:
    url = entry["url"]
    if BLOCKED_RE.search(f"{entry['title']} {url}") or NON_TIRE_RE.search(entry["title"]):
        return None
    try:
        phtml = fetch_url(url, retries=3)
    except Exception as e:
        return None

    # Price in PYG
    pr_m = re.search(r'data-price-amount="(\d+(?:\.\d+)?)"', phtml)
    price_pyg = int(round(float(pr_m.group(1)))) if pr_m else entry.get("price_pyg", 0)
    if price_pyg <= 50000:  # < $10.000 ARS no es cubierta real
        return None

    # Full HD photo (excluyente!)
    gal = re.findall(r'"full"\s*:\s*"(https:[^"]+)"', phtml)
    img_url = ""
    for g in gal:
        cand = clean_image_url(g)
        if cand:
            img_url = cand
            break
    if not img_url:
        og = re.search(r'property="og:image"\s+content="([^"]+)"', phtml)
        if og:
            img_url = clean_image_url(og.group(1))
    if not img_url:
        img_url = clean_image_url(entry.get("thumb", ""))
    if not img_url:
        return None  # Excluyente: con foto

    # Specs table
    specs = {}
    rows = re.findall(r'<th[^>]*class="col label"[^>]*>(.*?)</th>\s*<td[^>]*class="col data"[^>]*>(.*?)</td>', phtml, re.S)
    for k, v in rows:
        kk = html_lib.unescape(re.sub(r"<[^>]+>", "", k).strip())
        vv = html_lib.unescape(re.sub(r"<[^>]+>", "", v).strip())
        if kk and vv:
            specs[kk] = vv

    # Raw description
    desc_m = re.search(r'class="product attribute description"[^>]*>(.*?)</div>\s*</div>', phtml, re.S)
    if not desc_m:
        desc_m = re.search(r'id="description"[^>]*>(.*?)</div>', phtml, re.S)
    raw_desc = desc_m.group(1) if desc_m else ""

    title = entry["title"]
    brand = (specs.get("Marca") or "").strip().upper()
    if not brand:
        m_br = re.match(r"^(?:CUBIERTA|NEUM[AÁ]TICO)S?\s+([A-Z0-9\-]+)", title.upper())
        brand = m_br.group(1) if m_br else ""
    if not brand or BLOCKED_RE.search(brand):
        return None

    # Build clean size from specs or title
    ancho = specs.get("Ancho", "").strip()
    perfil = specs.get("Perfíl", specs.get("Perfil", "")).strip()
    aro = specs.get("Aro", "").strip().upper()
    size = ""
    if ancho and perfil and aro and ancho.isdigit() and perfil.isdigit():
        aro_clean = aro if aro.startswith("R") else f"R{aro}"
        size = f"{ancho}/{perfil}{aro_clean}"
    else:
        m_sz = re.search(
            r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?\b"
            r"|\b(?:LT)?\d{2}X\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}\b"
            r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
            r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?-\d{1,2}(?:\.\d)?\b",
            title,
            re.I,
        )
        if m_sz:
            size = re.sub(r"\s+([ZVP]?R)", r"\1", m_sz.group(0).upper().strip())
    if not size:
        return None

    # Build clean model from specs (Modelo + Diseño + Telas) or title
    mod_spec = specs.get("Modelo", "").strip()
    dis_spec = specs.get("Diseño", "").strip()
    telas = specs.get("Cantidad de Telas", "").strip()
    app = specs.get("Aplicación", "").strip()
    parts = []
    if mod_spec and mod_spec.upper() != brand:
        parts.append(mod_spec)
    if dis_spec and dis_spec.lower() not in (mod_spec or "").lower():
        parts.append(dis_spec)
    if not parts:
        # Extract from title minus CUBIERTA, brand, size
        tmp = re.sub(r"^CUBIERTAS?\s+", "", title, flags=re.I)
        tmp = re.sub(rf"^{re.escape(brand)}\s+", "", tmp, flags=re.I)
        tmp = re.sub(re.escape(size), "", tmp, flags=re.I)
        tmp = re.sub(r"\b\d{2,3}/\d{2,3}\s*R\s*\d{2}(?:\.\d)?\b", "", tmp, flags=re.I)
        tmp = re.sub(r"\s+", " ", tmp).strip(" -/")
        if tmp:
            parts.append(tmp)
    if telas and telas.lower() not in " ".join(parts).lower() and not re.match(r"^4PR$", telas, re.I):
        parts.append(telas)
    model = re.sub(r"\s+", " ", " ".join(parts)).strip()
    if not model:
        model = app.split("-")[0].strip() if app else "Standard"

    cat, cats = classify_chacomer_category(title, size, specs)
    description = clean_chacomer_description(raw_desc, specs, brand, model, size)
    if not description or len(description) < 25:
        return None  # Excluyente: con descripción

    # Precio: PYG / 5 -> + recargo por categoría -> / 0.85 (Lista, para que con -15% transf quede exacto!)
    base_ars = price_pyg / PYG_PER_ARS
    surcharge = SURCHARGE_BY_CAT.get(cat, 75000)
    target_transfer = base_ars + surcharge
    price_list_ars = int(round((target_transfer / 0.85) / 100.0) * 100)

    return {
        "url": url,
        "title": title,
        "brand": brand,
        "model": model,
        "size": size,
        "category": cat,
        "categories": cats,
        "price_pyg": price_pyg,
        "base_ars": round(base_ars),
        "surcharge": surcharge,
        "target_transfer_ars": round(target_transfer),
        "price_ars": price_list_ars,
        "image_url": img_url,
        "description": description,
        "specs": specs,
    }


def fetch_all_chacomer() -> list[dict]:
    listing = collect_chacomer_urls()
    print(f"[2/4] Descargando detalle (foto HD + descripción + ficha) de {len(listing)} cubiertas de Chacomer...")
    results = []
    skipped = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futures = {ex.submit(parse_product_detail, item): item for item in listing}
        done = 0
        for fut in concurrent.futures.as_completed(futures):
            res = fut.result()
            done += 1
            if res:
                results.append(res)
            else:
                skipped += 1
            if done % 100 == 0 or done == len(listing):
                print(f"      Progreso detalle: {done}/{len(listing)} (válidas con foto+desc: {len(results)}, descartadas: {skipped})")
    return results


def fetch_all_leradial() -> list[dict]:
    print("[3/4] Descargando catálogo en vivo de Le Radial (zentoxxhovjnqytrngrr)...")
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


JUNK_MODEL_VALS = {"no aplica", "n/a", "-", "--", "sin dato", "sin datos", "sin modelo", "none", "null", "0"}


def clean_model_value(val: str) -> str:
    v = re.sub(r"\s+", " ", (val or "").strip()).strip(" -/")
    if not v or v.lower() in JUNK_MODEL_VALS:
        return ""
    # Strip embedded "NO APLICA"
    v = re.sub(r"\bNO\s+APLICA\b", "", v, flags=re.I)
    v = re.sub(r"\s+-\s*$", "", v)
    v = re.sub(r"^\s*-\s+", "", v)
    v = re.sub(r"\s+", " ", v).strip(" -/")
    if not v or v.lower() in JUNK_MODEL_VALS:
        return ""
    return v


def normalize_chacomer_item_model(ch: dict) -> dict:
    specs = ch.get("specs") or {}
    brand = ch.get("brand", "").strip().upper()
    title = ch.get("title", "")
    size = ch.get("size", "")
    mod_spec = clean_model_value(specs.get("Modelo", ""))
    dis_spec = clean_model_value(specs.get("Diseño", ""))
    telas = clean_model_value(specs.get("Cantidad de Telas", ""))
    app = clean_model_value(specs.get("Aplicación", ""))

    parts = []
    if mod_spec and mod_spec.upper() != brand:
        parts.append(mod_spec)
    if dis_spec and dis_spec.lower() not in (mod_spec or "").lower():
        parts.append(dis_spec)
    if not parts:
        tmp = re.sub(r"^CUBIERTAS?\s+", "", title, flags=re.I)
        tmp = re.sub(rf"^{re.escape(brand)}\s+", "", tmp, flags=re.I)
        tmp = re.sub(re.escape(size), "", tmp, flags=re.I)
        tmp = re.sub(r"\b\d{2,3}/\d{2,3}\s*R\s*\d{2}(?:\.\d)?\b", "", tmp, flags=re.I)
        tmp = re.sub(r"\b\d{1,2}(?:\.\d{1,2})?\s*[-R]\s*\d{2}(?:\.\d)?\b", "", tmp, flags=re.I)
        tmp = clean_model_value(tmp)
        if tmp:
            parts.append(tmp)
    if telas and telas.lower() not in " ".join(parts).lower() and not re.match(r"^4PR$", telas, re.I):
        parts.append(telas)
    model = clean_model_value(" ".join(parts))
    if not model:
        model = clean_model_value(app.split("-")[0]) if app else "Standard"
    ch["model"] = model
    return ch


def match_and_build(chacomer_items: list[dict], lr_rows: list[dict]):
    chacomer_items = [normalize_chacomer_item_model(dict(x)) for x in chacomer_items]
    print("[4/4] Cruzando Chacomer vs Le Radial (solo bajar si Chacomer es más barato + importar nuevas)...")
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
    matched_ch_urls = set()

    for ch in chacomer_items:
        cand_slug = slugify(f"{ch['brand']}-{ch['model']}-{ch['size']}")
        if cand_slug in lr_by_slug:
            r_ex = lr_by_slug[cand_slug]
            matched_ch_urls.add(ch["url"])
            matched_lr_best[r_ex["id"]] = (1.0, r_ex, ch)
            continue

        nb = norm_brand(ch["brand"])
        ns = norm_size(ch["size"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        ch_toks = model_tokens(f"{ch['model']} {ch['title']}", ch["brand"])
        ch_rf = bool(RUNFLAT_RE.search(f"{ch['model']} {ch['title']}"))
        ch_cargo = bool(CARGO_RE.search(f"{ch['size']} {ch['title']}"))

        best = []
        for r in candidates:
            if r["_rf"] != ch_rf or r["_cargo"] != ch_cargo:
                continue
            lr_toks = r["_tokens"]
            if not ch_toks or not lr_toks:
                continue
            inter = ch_toks & lr_toks
            if not inter:
                continue
            jacc = len(inter) / len(ch_toks | lr_toks)
            ch_nums = {t for t in ch_toks if re.search(r"\d", t)}
            lr_nums = {t for t in lr_toks if re.search(r"\d", t)}
            if ch_nums != lr_nums and not (ch_nums and lr_nums and (ch_nums <= lr_nums or lr_nums <= ch_nums) and jacc >= 0.7):
                continue
            if jacc >= 0.65 or (len(inter) >= 2 and len(inter) / min(len(ch_toks), len(lr_toks)) >= 0.85):
                best.append((jacc, r))

        if best:
            matched_ch_urls.add(ch["url"])
            best.sort(key=lambda x: x[0], reverse=True)
            top = best[0][0]
            for sc, r in best:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and ch["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, ch)

    updates = []
    skipped_more_expensive = 0
    for lr_id, (sc, r, ch) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = ch["price_ars"]
        # Regla A2: SOLO bajar precio si Chacomer queda más barato (al menos $500 abajo)
        if old_price > 0 and new_price >= old_price - 500:
            skipped_more_expensive += 1
            continue
        upd = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "category": ch["category"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "ch_pyg": ch["price_pyg"],
            "diff_ars": new_price - old_price,
        }
        # Si le faltaba foto o descripción en Le Radial, la completamos también
        if not r.get("image_url"):
            upd["image_url"] = ch["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = ch["description"]
        updates.append(upd)

    inserts = []
    seen_new_keys = set()
    for ch in chacomer_items:
        if ch["url"] in matched_ch_urls:
            continue
        slug = slugify(f"{ch['brand']}-{ch['model']}-{ch['size']}")
        if not slug or slug in existing_slugs:
            continue
        dedup_key = (norm_brand(ch["brand"]), norm_size(ch["size"]), ch["model"].lower())
        if dedup_key in seen_new_keys:
            continue
        seen_new_keys.add(dedup_key)
        existing_slugs.add(slug)

        inserts.append({
            "brand": ch["brand"],
            "model": ch["model"],
            "size": ch["size"],
            "category": ch["category"],
            "categories": ch["categories"],
            "price_ars": ch["price_ars"],
            "stock": 8,
            "image_url": ch["image_url"],
            "description": ch["description"],
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
        })

    updates.sort(key=lambda x: x["diff_ars"])
    from collections import Counter
    ins_cats = dict(Counter(x["category"] for x in inserts))
    upd_cats = dict(Counter(x["category"] for x in updates))

    print(f"      Coincidencias totales: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio (Chacomer más barato): {len(updates)} por cat: {upd_cats}")
    print(f"        - Respetadas sin tocar (Le Radial ya era más barato): {skipped_more_expensive}")
    print(f"      Modelos NUEVOS con foto HD + descripción para importar: {len(inserts)} por cat: {ins_cats}")

    print("\n      TOP 10 BAJADAS CON CHACOMER:")
    for u in updates[:10]:
        print(f"        {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (₲{u['ch_pyg']:,}) | Dif: ${u['diff_ars']:,}")

    print("\n      EJEMPLOS DE NUEVOS A IMPORTAR:")
    for ins in inserts[:10]:
        print(f"        [{ins['category']}] {ins['brand']} {ins['model']} ({ins['size']}): Lista ${ins['price_ars']:,} / Transf ${round(ins['price_ars']*0.85):,}")

    # Write payload JSON + SQL migration
    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = "chacomer-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "chacomer.com.py",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_pyg": PYG_PER_ARS,
        "summary": {
            "chacomer_total": len(chacomer_items),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_more_expensive,
            "inserts_count": len(inserts),
            "inserts_by_category": ins_cats,
            "updates_by_category": upd_cats,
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
            {
                k: v
                for k, v in u.items()
                if k in ("id", "price_ars", "image_url", "description")
            }
            for u in updates
        ],
        "inserts": inserts,
    }
    sync_path = out_dir / "chacomer-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261205210000_sync_chacomer_catalog.sql"
    lines = [
        f"-- Sincronización catálogo Chacomer PY (1 ARS = {PYG_PER_ARS} PYG) | Updates: {len(updates)} | Inserts: {len(inserts)}",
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
    raw_cache = ROOT / "scripts" / "chacomer_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/4] Usando caché local {raw_cache}...")
        ch = json.loads(raw_cache.read_text(encoding="utf-8"))
    else:
        ch = fetch_all_chacomer()
        raw_cache.write_text(json.dumps(ch, ensure_ascii=False), encoding="utf-8")
    lr = fetch_all_leradial()
    match_and_build(ch, lr)
    print("\n¡Listo!")
