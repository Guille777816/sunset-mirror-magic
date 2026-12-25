#!/usr/bin/env python3
"""
Descarga y sincroniza el catálogo de YOKOHAMA Brasil (Guaporé Pneus, Paraná)
hacia Le Radial (Supabase), cargando ÚNICAMENTE los modelos/medidas que NO
existen todavía en Le Radial.

Reglas (idénticas a sync_brasil_catalogs.py):
  - Cotización Brasil: 1 BRL = 300.5 ARS (PIX/libre).
  - Precio base: precio PIX de Guaporé Pneus (si existe en payment_option_details,
    si no promotional_price > 0, si no price).
  - Fórmula solicitada: precio_transferencia = costo_ars + 130.000
    -> price_ars (lista) = round((costo_ars + 130.000) / 0.85)
    Con el 15% OFF por transferencia del sitio queda exacto: costo + $130.000.
  - Prefijo de slug `brasil-` para mostrar el cartelito "🇧🇷 Brasil" en /producto/$slug.
  - Excluye kits (is_kit, "kit 2/4 pneus"), motos, cámaras, llantas y no-cubiertas.
  - Respeta al 100% las cubiertas Yokohama ya cargadas en Le Radial sin tocarlas.
"""

import concurrent.futures
import html as html_lib
import json
import math
import re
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

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "pt-BR,pt;q=0.9,es;q=0.8",
}

ARS_PER_BRL = 300.5
SURCHARGE_ARS = 130000

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|quadriciclo|cuatriciclo|atv|utv|bicicleta|bici|"
    r"camara|cámara|camera|protetor|protector|valvula|válvula|llanta|roda|aro\s+de\s+ferro|"
    r"bateria|batería|aceite|filtro|servicio|alineacion|balanceo|m/c|mc\b|"
    r"kit\s+(?:com\s+)?\d+\s*pneus?|conjunto\s+\d+|par\s+de\s+pneus|jogo\s+de\s+pneus|"
    r"empilhadeira|industrial|otr|agricola|agrícola|trator)\b|"
    r"estepe\s+tempor|somente\s+\d+\s+unidade",
    re.I,
)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe|zps)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)
MOTO_SIZE_RE = re.compile(r"^(?:80|90|100|110|120|130|140|150|160)/\d{2}-\d{2}\b|^[234]\.\d{2}-\d{2}\b")

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "bmw", "mercedes", "benz", "audi", "porsche",
    "vw", "volkswagen", "volvo", "tesla", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "pneu", "pneus",
    "fr", "mfs", "fsl", "rp", "si", "seal", "inside", "hl", "b", "j", "lr", "extra", "load",
    "4pr", "6pr", "8pr", "10pr", "12pr", "14pr", "16pr", "18pr", "20pr", "aro", "runflat",
    "br", "yokohama", "tire", "tires", "lona", "lonas", "letras", "brancas", "preta", "pretas",
    "rpb", "zps", "rf", "original", "oem", "oe", "suv", "van",
}

MODEL_CASING = {
    "GEOLANDAR": "Geolandar",
    "BLUEARTH": "BluEarth",
    "ADVAN": "ADVAN",
    "PARADA": "Parada",
    "SPEC-X": "Spec-X",
    "NEOVA": "Neova",
    "FLEVA": "Fleva",
    "SPORT": "Sport",
    "APEX": "Apex",
    "DB": "dB",
    "ICEGUARD": "iceGUARD",
    "AVID": "AVID",
    "ASCEND": "Ascend",
    "TOURING": "Touring",
    "ALLIANCE": "Alliance",
    "ASPEC": "Aspec",
    "YOKOHAMA": "Yokohama",
    "RUNFLAT": "RunFlat",
    "WINTER": "Winter",
    "DRIVE": "Drive",
    "ENVIGOR": "ENVigor",
    "S.DRIVE": "S.drive",
    "A.DRIVE": "A.drive",
    "C.DRIVE": "C.drive",
    "BLUEARTH-ES": "BluEarth-ES",
    "BLUEARTH-GT": "BluEarth-GT",
    "BLUEARTH-XT": "BluEarth-XT",
    "BLUEARTH-VAN": "BluEarth-Van",
    "BLUEARTH-RV": "BluEarth-RV",
    "BLUEARTH-4S": "BluEarth-4S",
    "BLUEARTH-A": "BluEarth-A",
}

UPPER_KEEP = {
    "XL", "SUV", "AT", "A/T", "MT", "M/T", "HT", "H/T", "X-AT", "X-MT", "X-CV", "CV", "A/T-S",
    "GT", "ES", "XT", "RV", "4S", "RS", "EV", "ST", "LT", "ZPS", "RPB", "RFT", "MO", "MOE", "AO",
    "N0", "N1", "N2", "B", "J", "LR", "T", "II", "III", "IV", "V",
    "G015", "G016", "G018", "G003", "G056", "G057", "G058", "G033", "G038", "G055", "G075", "G91", "G91A",
    "G94", "G95", "G95A", "G98", "G012", "G039", "G051", "G071", "G073", "G900", "G902", "G92", "G96",
    "AE01", "AE50", "AE51", "AE61", "ES32", "RY55", "RY023", "TY607", "RV02", "RV03", "AW21", "E70", "E70B", "E75", "E51", "E51B",
    "V103", "V105", "V107", "V35", "V551", "V552", "V553", "V601", "V61", "V701", "V905", "AD08R", "AD08RS", "AD09",
    "A052", "A048", "A008P", "A539", "A349", "A460", "A680", "AS01", "PA02", "S306", "S35A", "S70", "S71",
    "Y354", "Y356", "RY818", "TY285", "MY507", "104ZR", "703ZL", "902L", "A/T4", "MUD", "OEM",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def slugify(text: str) -> str:
    s = strip_accents(text or "").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:110]


def norm_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = raw.replace(",", ".").replace("–", "-").replace("—", "-")
    # 1. Imperial off-road (31X10.5R15, 33X12.50R17, 35X12.5R20)
    m = re.search(r"\b(\d{2})\s*X\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})\b", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    # 2. Standard metric radial (205/55R16, 215/50ZR17, 275/80R22.5, 225/65R16C)
    m = re.search(r"\b(?:LT|P)?(\d{3})\s*[/\s]\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)(C)?\b", raw)
    if m:
        c_suf = "C" if m.group(4) else ""
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}{c_suf}"
    # 3. High-profile radial (185R14C, 195R15C, 11R22.5)
    m = re.search(r"\b(\d{2,3})\s*R\s*(\d{2}(?:\.\d)?)(C)?\b", raw)
    if m:
        c_suf = "C" if m.group(3) else ""
        return f"{m.group(1)}R{m.group(2)}{c_suf}"
    return ""


def extract_yoko_codes(text: str) -> set[str]:
    """Extrae códigos de modelo Yokohama específicos (G015, AE51, V107, ES32, AD09, etc.)."""
    s = strip_accents(text or "").upper()
    # Remove size first so numbers in size don't pollute
    s = re.sub(r"\b(?:LT|P)?\d{2}\s*X\s*\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT|C)?\b", " ", s)
    s = re.sub(r"\b(?:LT|P)?\d{3}\s*[/\s]\s*\d{2,3}\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)C?\b", " ", s)
    s = re.sub(r"\b\d{2,3}\s*R\s*\d{2}(?:\.\d)?C?\b", " ", s)
    # Remove load/speed indices like 91V, 106/104S, 115R
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?[A-Z]{1,2}\b", " ", s)
    codes = set(re.findall(
        r"\b(?:G0\d{2}[A-Z]?|G9\d[A-Z]?|AE\d{2}[A-Z]?|ES\d{2}|RY\d{2,3}|RV0\d|AW21|E\d{2}[A-Z]?|"
        r"V\d{2,3}[A-Z]?|AD0\d[A-Z]{0,2}|A0\d{2}[A-Z]?|A\d{3}|AS01|PA02|S\d{2,3}[A-Z]?|Y\d{3}|"
        r"IG\d{2}[A-Z]?|TY\d{3}|MY\d{3}|GT|XT|AT|MT|HT|XAT|XMT|XCV|CV)\b",
        s,
    ))
    # Normalize G091A -> G91A, G095A -> G95A, G094 -> G94
    normed = set()
    for c in codes:
        m = re.match(r"^G0(9\d[A-Z]?)$", c)
        normed.add(f"G{m.group(1)}" if m else c)
    codes = normed
    # Normalize A/T -> AT, M/T -> MT, X-AT -> XAT, X-MT -> XMT, X-CV -> XCV
    if re.search(r"\bX[\s-]?A/?T\b", s):
        codes.add("XAT")
    elif re.search(r"\bA/?T(?:-S)?\b", s):
        codes.add("AT")
    if re.search(r"\bX[\s-]?M/?T\b", s):
        codes.add("XMT")
    elif re.search(r"\bM/?T\b", s):
        codes.add("MT")
    if re.search(r"\bX[\s-]?CV\b", s):
        codes.add("XCV")
    elif re.search(r"\bH/?T\b", s):
        codes.add("HT")
    return codes


def model_tokens(model: str) -> set[str]:
    s = strip_accents(model or "").lower()
    s = s.replace("yokohama", " ")
    s = re.sub(r"\b(?:lt|p)?\d{2}\s*x\s*\d{1,2}(?:\.\d{1,2})?\s*r\s*\d{2}(?:lt|c)?\b", " ", s)
    s = re.sub(r"\b(?:lt|p)?\d{2,3}\s*[/\s]\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    s = re.sub(r"\b\d{1,2}(?:pr|p|l)\b", " ", s)
    s = re.sub(r"\b([ahmtrx])\s*[/\-]\s*([tacv]{1,2})\b", r"\1\2", s)
    s = re.sub(r"bluearth[\s\-]+([a-z0-9]+)", r"bluearth \1", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return {t for t in s.split() if t and t not in NOISE_TOKENS}


def infer_category(size: str, model: str) -> tuple[str, list[str]]:
    su = (size or "").upper()
    mu = (model or "").upper()
    if any(r in su for r in ("R22.5", "R17.5", "R19.5", "R24.5")) or re.search(r"\b(TY285|MY507|104ZR|703ZL|902L)\b", mu):
        return "camiones", ["camiones"]
    if re.search(r"R\d{2}C\b|\bRY55\b|\bRY818\b|\bY354\b|\bY356\b|\bBLUEARTH-VAN\b|\bCARGO\b|\bVAN\b", f"{su} {mu}"):
        return "camionetas", ["camionetas"]
    if re.search(r"\b(GEOLANDAR|A/T|AT\b|M/T|MT\b|X-AT|X-MT|H/T|HT\b|G015|G016|G003|G056|G057|G058|G055|G075|G033|G91|G98|SUV|4X4|XT\b|AE61|PARADA)\b", mu):
        if re.search(r"\b(A/T|AT\b|M/T|MT\b|X-AT|X-MT|G015|G016|G003|G056|LT)\b", mu) or re.search(r"^(?:245|255|265|275|285|305|31X|32X|33X|35X)", su):
            return "camionetas", ["camionetas", "suv"]
        return "suv", ["suv"]
    m = re.match(r"(\d{3})/(\d{2})R(\d{2})", su)
    if m:
        w, a, rim = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if w >= 235 and a >= 60 and rim >= 16:
            return "camionetas", ["camionetas", "suv"]
        if w >= 225 and a >= 55 and rim >= 17:
            return "suv", ["suv"]
    return "autos", ["autos"]


def clean_model_from_title(title: str) -> str:
    t = html_lib.unescape(title or "").strip()
    t = re.sub(r"^\s*pneu\s+", "", t, flags=re.I)
    # Remove size string variants (supporting both . and , decimal separators)
    t = re.sub(r"\b(?:LT|P)?\d{2}\s*[xX]\s*\d{1,2}(?:[.,]\d{1,2})?\s*R\s*\d{2}(?:LT|C)?\b", " ", t, flags=re.I)
    t = re.sub(r"\b(?:LT|P)?\d{3}\s*[/\s]\s*\d{2,3}\s*[ZVP]?R\s*\d{2}(?:[.,]\d)?C?\b", " ", t, flags=re.I)
    t = re.sub(r"\b\d{2,3}\s*R\s*\d{2}(?:[.,]\d)?C?\b", " ", t, flags=re.I)
    t = re.sub(r"\bYOKOHAMA\b", " ", t, flags=re.I)
    # Translate/clean Portuguese phrases and empty parens
    t = re.sub(r"\(\s*\)", " ", t)
    t = re.sub(r"\(\s*letra\s+branca\s*\)", "Letras Blancas", t, flags=re.I)
    t = re.sub(r"\brun\s+flat\b", "RunFlat", t, flags=re.I)
    t = re.sub(r"\bz\.p\.s\.?\b", "ZPS", t, flags=re.I)
    t = re.sub(r"\bliso\b", "Direccional", t, flags=re.I)
    t = re.sub(r"\bborrachudo\b", "Tracción", t, flags=re.I)
    t = re.sub(r"\bh[ií]brido\s*/\s*hybrid\b", "Híbrido", t, flags=re.I)
    t = re.sub(r"\s+", " ", t).strip(" -/|")
    idx_tokens = []
    words = []
    for w in t.split():
        wu = w.upper().rstrip("*")
        if re.match(r"^\d{2,3}(?:/\d{2,3})?[A-Z]{1,2}$", wu) and wu not in {"4S", "5HM", "6HM", "V35", "E70", "E51", "S70", "S71"}:
            idx_tokens.append(wu)
        elif wu in MODEL_CASING:
            words.append(MODEL_CASING[wu])
        elif wu in UPPER_KEEP:
            words.append(wu)
        elif w.isupper() and len(w) > 3:
            words.append(w.title())
        else:
            words.append(w)
    res = " ".join(words + idx_tokens).strip()
    res = re.sub(r"\(\s*\)", "", res)
    res = re.sub(r"\s+", " ", res).strip()
    return res[:80] if res else "Radial"


def calc_list_price(cost_ars: float) -> int:
    return int(round((cost_ars + SURCHARGE_ARS) / 0.85))


def fetch_json(url: str, retries: int = 3) -> dict:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            if attempt == retries - 1:
                raise e
            time.sleep(0.8 * (attempt + 1))
    return {}


def scrape_guapore_yokohama() -> list[dict]:
    base = "https://www.guaporepneus.com.br/web_api/products?brand=Yokohama&available=1&limit=50"
    p1 = fetch_json(f"{base}&page=1")
    paging = p1.get("paging") or {}
    total = int(paging.get("total") or 0)
    limit = int(paging.get("limit") or 50)
    max_page = max(1, math.ceil(total / limit))
    print(f"  [Guaporé Pneus PR] YOKOHAMA disponibles: {total} ({max_page} páginas)...")

    raw_products = list(p1.get("Products") or [])
    if max_page > 1:
        def fetch_p(pnum: int) -> list[dict]:
            try:
                d = fetch_json(f"{base}&page={pnum}")
                return list(d.get("Products") or [])
            except Exception as e:
                print(f"    WARN page {pnum}: {e}")
                return []

        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
            for batch in ex.map(fetch_p, range(2, max_page + 1)):
                raw_products.extend(batch)

    items = []
    skipped = Counter()
    for entry in raw_products:
        pr = entry.get("Product") or {}
        if str(pr.get("is_kit") or "0") == "1":
            skipped["kit_flag"] += 1
            continue
        if str(pr.get("available") or "0") != "1":
            skipped["unavailable"] += 1
            continue
        name = str(pr.get("name") or "").strip()
        if not name or "yokohama" not in name.lower():
            skipped["not_yokohama"] += 1
            continue
        if BLOCKED_RE.search(name) or NON_TIRE_RE.search(name):
            skipped["non_tire_or_kit"] += 1
            continue
        sz = norm_size(name)
        if not sz or MOTO_SIZE_RE.search(sz):
            skipped["no_or_moto_size"] += 1
            continue

        # Extract PIX price (lowest cash price in BRL)
        price_brl = 0.0
        for po in pr.get("payment_option_details") or []:
            if "pix" in str(po.get("display_name") or "").lower():
                try:
                    price_brl = float(str(po.get("value") or "0").replace(",", "."))
                except Exception:
                    pass
                break
        if price_brl <= 50:
            promo = float(str(pr.get("promotional_price") or "0").replace(",", "."))
            base_p = float(str(pr.get("price") or "0").replace(",", "."))
            price_brl = promo if promo > 50 else base_p
        if price_brl <= 100 or price_brl > 15000:
            skipped["bad_price"] += 1
            continue

        # Image URL (full HD https)
        imgs = pr.get("ProductImage") or []
        img = ""
        for im in imgs:
            cand = str(im.get("https") or im.get("http") or "").strip()
            if cand.startswith("http"):
                img = cand.replace("http://", "https://")
                break
        if not img:
            skipped["no_image"] += 1
            continue

        model = clean_model_from_title(name)
        cat, cats = infer_category(sz, model)
        cost_ars = round(price_brl * ARS_PER_BRL)
        price_ars = calc_list_price(cost_ars)
        prod_url = (pr.get("url") or {}).get("https") or ""
        desc = (
            f"Neumático YOKOHAMA {model} en medida {sz}, categoría {cat}. "
            f"Ingeniería japonesa de catálogo oficial de Brasil (línea actualizada), 100% nuevo con certificación INMETRO. "
            f"Máxima precisión de manejo, excelente agarre en seco y mojado y larga vida útil."
        )
        items.append({
            "source": "brasil",
            "source_site": "guaporepneus.com.br",
            "brand": "YOKOHAMA",
            "model": model,
            "size": sz,
            "category": cat,
            "categories": cats,
            "cost_orig": f"R$ {price_brl:.2f} (PIX)",
            "cost_ars": cost_ars,
            "price_ars": price_ars,
            "stock": 8,
            "image_url": img,
            "description": desc,
            "url": prod_url,
            "raw_name": name,
        })

    print(f"    -> {len(items)} cubiertas Yokohama válidas en stock | omitidas: {dict(skipped)}")
    return items


def fetch_existing_leradial() -> list[dict]:
    print("[2/3] Descargando catálogo actual de Le Radial (Supabase)...")
    rows = []
    offset = 0
    step = 1000
    while True:
        url = (
            f"{SUPABASE_URL}/rest/v1/products"
            f"?select=id,slug,brand,model,size,category,price_ars,is_active"
            f"&order=id.asc&offset={offset}&limit={step}"
        )
        req = urllib.request.Request(url, headers={
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
        })
        with urllib.request.urlopen(req, timeout=25) as r:
            batch = json.loads(r.read().decode("utf-8"))
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < step:
            break
        offset += step
    print(f"    -> {len(rows)} productos totales en Supabase.")
    return rows


def is_same_yoko_model(model_a: str, model_b: str) -> bool:
    codes_a = extract_yoko_codes(model_a)
    codes_b = extract_yoko_codes(model_b)
    # If both have specific model codes (e.g., G015, AE51, V107), match strictly by codes
    spec_a = {c for c in codes_a if re.search(r"\d", c)}
    spec_b = {c for c in codes_b if re.search(r"\d", c)}
    if spec_a and spec_b:
        return bool(spec_a & spec_b)
    # Otherwise compare tokens
    ta = model_tokens(model_a)
    tb = model_tokens(model_b)
    if not ta or not tb:
        return False
    inter = ta & tb
    if not inter:
        return False
    # Keep distinct numeric model codes separate
    na = {t for t in ta if re.search(r"\d", t)}
    nb = {t for t in tb if re.search(r"\d", t)}
    if na and nb and na != nb:
        return False
    jacc = len(inter) / len(ta | tb)
    return jacc >= 0.60 or (len(inter) >= 2 and len(inter) / min(len(ta), len(tb)) >= 0.85)


def main():
    print("=" * 72)
    print("  SYNC YOKOHAMA BRASIL (GUAPORÉ PNEUS PR) -> LE RADIAL (SOLO FALTANTES)")
    print("=" * 72)

    print("[1/3] Scrapeando Yokohama Brasil...")
    scraped = scrape_guapore_yokohama()

    # Deduplicate internal scraped list (keep cheapest PIX price per size+model+rf+cargo)
    scraped.sort(key=lambda x: x["price_ars"])
    deduped = []
    for it in scraped:
        ns = norm_size(it["size"])
        rf = bool(RUNFLAT_RE.search(f"{it['model']} {it['size']}"))
        cc = bool(CARGO_C_RE.search(f"{it['model']} {it['size']}"))
        dup = False
        for ex in deduped:
            if ex["_ns"] == ns and ex["_rf"] == rf and ex["_cc"] == cc and is_same_yoko_model(it["model"], ex["model"]):
                dup = True
                break
        if not dup:
            it["_ns"] = ns
            it["_rf"] = rf
            it["_cc"] = cc
            deduped.append(it)
    print(f"  Deduplicado interno: {len(deduped)} Yokohama únicas en Brasil.")

    lr_rows = fetch_existing_leradial()
    existing_slugs = {str(r.get("slug") or "").lower() for r in lr_rows}
    yoko_lr: dict[str, list[dict]] = {}
    yoko_total_lr = 0
    for r in lr_rows:
        if not r.get("is_active"):
            continue
        if "yokohama" not in (r.get("brand") or "").lower():
            continue
        yoko_total_lr += 1
        ns = norm_size(r.get("size") or "")
        if not ns:
            continue
        r["_rf"] = bool(RUNFLAT_RE.search(f"{r.get('model') or ''} {r.get('size') or ''}"))
        r["_cc"] = bool(CARGO_C_RE.search(f"{r.get('model') or ''} {r.get('size') or ''}"))
        yoko_lr.setdefault(ns, []).append(r)

    print(f"    -> Yokohama activas actuales en Le Radial: {yoko_total_lr}")
    print("[3/3] Cruzando contra Le Radial (solo modelos/medidas que NO tenemos)...")

    inserts = []
    matched_existing = 0
    for it in deduped:
        ns = it["_ns"]
        rf = it["_rf"]
        cc = it["_cc"]

        already = False
        for r in yoko_lr.get(ns, []):
            if r["_rf"] != rf or r["_cc"] != cc:
                continue
            if is_same_yoko_model(it["model"], r.get("model") or ""):
                already = True
                break
        if already:
            matched_existing += 1
            continue

        slug = slugify(f"brasil-yokohama-{it['model']}-{it['size']}")
        if not slug or slug in existing_slugs:
            slug = slugify(f"brasil-yokohama-{it['model']}-{it['size']}-{len(inserts)}")
        if slug in existing_slugs:
            continue
        existing_slugs.add(slug)

        inserts.append({
            "brand": "YOKOHAMA",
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
            "_source": it["source_site"],
            "_cost_orig": it["cost_orig"],
            "_cost_ars": it["cost_ars"],
            "_raw_name": it["raw_name"],
        })

    print(f"\n  Ya existían en Le Radial (intactas): {matched_existing}")
    print(f"  NUEVAS Yokohama Brasil para subir:   {len(inserts)}")
    print(f"    Por categoría: {dict(Counter(x['category'] for x in inserts))}")

    # Summarize model families
    fams = Counter()
    for x in inserts:
        m = x["model"].upper()
        codes = sorted(c for c in extract_yoko_codes(m) if re.search(r"\d", c))
        if codes:
            fams[codes[0]] += 1
        else:
            fams[m.split()[0]] += 1
    print(f"    Por código/línea (top 20): {dict(fams.most_common(20))}")

    print("\n  Muestra de las primeras 20 nuevas Yokohama Brasil:")
    for x in inserts[:20]:
        print(
            f"    {x['model']} ({x['size']}) [{x['category']}]: "
            f"{x['_cost_orig']} -> Lista ${x['price_ars']:,} / Transf ${round(x['price_ars']*0.85):,}"
        )

    out_json = ROOT / "scripts" / "yokohama_brasil_inserts.json"
    out_json.write_text(json.dumps(inserts, ensure_ascii=False, indent=2), encoding="utf-8")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261225104500_sync_yokohama_brasil.sql"
    lines = [
        "-- Sincronización Yokohama Brasil (Guaporé Pneus PR) - SOLO modelos/medidas faltantes en Le Radial",
        f"-- Fórmula: (costo_pix_ars + 130.000) / 0.85 -> Lista (15% OFF Transferencia = costo + 130.000) | Nuevas: {len(inserts)}",
        "BEGIN;",
        "",
    ]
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
    print(f"\n  -> Guardado JSON: {out_json}")
    print(f"  -> Guardado SQL:  {mig_path} ({mig_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
