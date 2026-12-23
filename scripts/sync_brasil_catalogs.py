#!/usr/bin/env python3
"""
Descarga y sincroniza catálogos de Brasil (Pneufree: Continental, General Tire, Barum, Michelin 2026)
y Continental de Compras Paraguai (CDE) hacia Le Radial (Supabase).

Reglas:
  - Cotización Brasil: 1 BRL = 300.5 ARS (PIX/libre).
  - Cotización CDE USD: 1 USD = 1.705 ARS.
  - Fórmula solicitada: precio_transferencia = costo_ars + 130.000
    -> price_ars (lista) = round((costo_ars + 130.000) / 0.85)
    De ese modo, con el 15% OFF por transferencia del sitio queda exacto: precio + $130.000.
  - Productos de Brasil llevan prefijo de slug `brasil-` para mostrar el cartelito "Brasil"
    en la página de detalle (/producto/$slug).
  - Solo importa modelos/medidas NUEVOS que no existan ya en Le Radial (con stock > 0 y foto real).
  - Excluye estrictamente XBRI, Sunset, motos y no-cubiertas.
"""

import concurrent.futures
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
ARS_PER_USD = 1705.0
SURCHARGE_ARS = 130000

PNEUFREE_BRANDS = [
    ("continental", "CONTINENTAL"),
    ("general-tire", "GENERAL TIRE"),
    ("barum", "BARUM"),
    ("michelin", "MICHELIN"),
]

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|quadriciclo|cuatriciclo|atv|utv|bicicleta|bici|"
    r"camara|cámara|camera|protetor|protector|valvula|válvula|llanta|roda|aro\s+de\s+ferro|"
    r"bateria|batería|aceite|filtro|servicio|alineacion|balanceo|m/c|mc\b|kit\s+\d+\s+pneus|"
    r"starcross|pilot\s*street|pilot\s*road|road\s*6|city\s*grip|anakee|scorcher|commander|bib\s*mousse)\b",
    re.I,
)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)
MOTO_SIZE_RE = re.compile(r"^(?:80|90|100|110|120|130|140|150|160)/\d{2}-\d{2}\b|^[234]\.\d{2}-\d{2}\b")

BRAND_ALIASES = {
    "general tire": "general",
    "generaltire": "general",
    "general": "general",
    "continental": "continental",
    "barum": "barum",
    "michelin": "michelin",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "bmw", "mercedes", "benz", "audi", "porsche",
    "vw", "volkswagen", "volvo", "tesla", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "pneu", "pneus",
    "fr", "mfs", "fsl", "rp", "si", "seal", "inside", "hl", "b", "j", "lr", "extra", "load",
    "4pr", "6pr", "8pr", "10pr", "12pr", "14pr", "16pr", "18pr", "20pr", "aro", "runflat",
    "br", "continental", "michelin", "barum", "general", "tire", "tires", "lona", "lonas",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def slugify(text: str) -> str:
    s = strip_accents(text or "").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:110]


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
    # 1. Imperial off-road (31X10.5R15, 33X12.50R17) - strictly X with word boundary
    m = re.search(r"\b(\d{2})\s*X\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})\b", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    # 2. Standard metric radial (205/55R16, 215/50R17, 275/80R22.5, 225 40R19)
    m = re.search(r"\b(?:LT|P)?(\d{3})\s*[/\s]\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)(C)?\b", raw)
    if m:
        c_suf = "C" if m.group(4) else ""
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}{c_suf}"
    # 3. Commercial / truck high-profile radial (185R14C, 195R15C, 11R22.5)
    m = re.search(r"\b(\d{2,3})\s*R\s*(\d{2}(?:\.\d)?)(C)?\b", raw)
    if m:
        c_suf = "C" if m.group(3) else ""
        return f"{m.group(1)}R{m.group(2)}{c_suf}"
    return ""


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b:
        s = s.replace(b, " ")
    s = re.sub(r"\b\d{2,3}\s*[/\s]\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    s = re.sub(r"\b\d{1,2}(?:pr|p|l)\b", " ", s)
    s = re.sub(r"\b([ahmtr])\s*/\s*([ta])\b", r"\1\2", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return {t for t in s.split() if t and t not in NOISE_TOKENS}


def infer_category(size: str, model: str, brand: str) -> tuple[str, list[str]]:
    su = (size or "").upper()
    mu = (model or "").upper()
    if any(r in su for r in ("R22.5", "R17.5", "R19.5", "R20", "R24.5")) and (
        "275/80" in su or "295/80" in su or "215/75R17.5" in su or "235/75R17.5" in su or "11R22" in su or "12R22" in su or "315/80" in su or "385/65" in su
    ):
        return "camiones", ["camiones"]
    if re.search(r"R\d{2}C\b|\bVANCONTACT\b|\bAGILIS\b|\bCARGO\b|\bTRANSPRO\b", f"{su} {mu}"):
        return "camionetas", ["camionetas"]
    if re.search(r"\b(CROSSCONTACT|TERRAINCONTACT|GRABBER|LTX|LATITUDE|PRIMACY\s*SUV|PILOT\s*SPORT\s*SUV|A/T|AT\b|M/T|MT\b|ATR|SUV|4X4)\b", mu):
        if re.search(r"\b(A/T|AT\b|M/T|MT\b|ATR|GRABBER|TERRAIN|LTX)\b", mu) or re.search(r"^(?:245|255|265|275|285|31X|32X|33X)", su):
            return "camionetas", ["camionetas", "suv"]
        return "suv", ["suv"]
    # Wide/tall SUV sizes
    m = re.match(r"(\d{3})/(\d{2})R(\d{2})", su)
    if m:
        w, a, rim = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if w >= 235 and a >= 60 and rim >= 16:
            return "camionetas", ["camionetas", "suv"]
        if w >= 225 and a >= 55 and rim >= 17:
            return "suv", ["suv"]
    return "autos", ["autos"]


MODEL_CASING = {
    "POWERCONTACT": "PowerContact",
    "CONTIPOWERCONTACT": "ContiPowerContact",
    "ULTRACONTACT": "UltraContact",
    "ECOCONTACT": "EcoContact",
    "CONTIECOCONTACT": "ContiEcoContact",
    "PREMIUMCONTACT": "PremiumContact",
    "CONTIPREMIUMCONTACT": "ContiPremiumContact",
    "SPORTCONTACT": "SportContact",
    "CONTISPORTCONTACT": "ContiSportContact",
    "EXTREMECONTACT": "ExtremeContact",
    "CROSSCONTACT": "CrossContact",
    "CONTICROSSCONTACT": "ContiCrossContact",
    "TERRAINCONTACT": "TerrainContact",
    "VANCONTACT": "VanContact",
    "CONTIVANCONTACT": "ContiVanContact",
    "BRAVURIS": "Bravuris",
    "PRIMACY": "Primacy",
    "ENERGY": "Energy",
    "AGILIS": "Agilis",
    "PILOT": "Pilot",
    "LATITUDE": "Latitude",
    "GRABBER": "Grabber",
    "ALTIMAX": "Altimax",
    "RUNFLAT": "RunFlat",
}


def clean_model_from_title(title: str, brand: str, size: str) -> str:
    t = html_lib.unescape(title or "").strip()
    t = re.sub(r"^\s*pneu\s+", "", t, flags=re.I)
    # Remove size string variants
    t = re.sub(r"\b(?:LT|P)?\d{2}\s*X\s*\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT|C)?\b", " ", t, flags=re.I)
    t = re.sub(r"\b(?:LT|P)?\d{3}\s*[/\s]\s*\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?\b", " ", t, flags=re.I)
    t = re.sub(r"\b\d{2,3}\s*R\s*\d{2}(?:\.\d)?C?\b", " ", t, flags=re.I)
    # Remove brand name at end/start
    for bvar in [brand, "GENERAL TIRE", "CONTINENTAL", "MICHELIN", "BARUM", "TIRE"]:
        t = re.sub(rf"\b{re.escape(bvar)}\b", " ", t, flags=re.I)
    t = re.sub(r"\s+", " ", t).strip(" -/|")
    # Extract load/speed index to place neatly at the end (e.g., "Primacy 5 95W XL")
    idx_tokens = []
    words = []
    for w in t.split():
        wu = w.upper()
        if re.match(r"^\d{2,3}(?:/\d{2,3})?[A-Z]{1,2}$", wu) and wu not in {"5HM", "6HM", "3HM", "2S"}:
            idx_tokens.append(wu)
        elif wu in MODEL_CASING:
            words.append(MODEL_CASING[wu])
        elif wu in {
            "XL", "SUV", "AT", "A/T", "MT", "M/T", "HT", "H/T", "ATR", "LX2", "MO", "MOE", "AO",
            "SSR", "ZP", "RFT", "FR", "TL", "TT", "ST", "GT", "RS", "EV", "BSW", "OWL", "SC5", "SC6", "SC7",
            "PC6", "PC7", "UC6", "EC6", "LTX", "PS4", "PS5", "5HM", "6HM", "II", "III", "IV", "V", "S1", "S2",
        }:
            words.append(wu)
        elif w.isupper() and len(w) > 3:
            words.append(w.title())
        else:
            words.append(w)
    res = " ".join(words + idx_tokens).strip()
    return res[:80] if res else "Radial"


def calc_list_price(cost_ars: float) -> int:
    transfer_price = cost_ars + SURCHARGE_ARS
    return int(round(transfer_price / 0.85))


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


def scrape_pneufree_brand(brand_slug: str, brand_display: str) -> list[dict]:
    items = []
    base = f"https://www.pneufree.com.br/pneus/marcas/{brand_slug}"
    html1 = fetch_url(base)
    pages = [int(x) for x in re.findall(r"page=(\d+)", html1)]
    max_page = max(pages) if pages else 1
    print(f"  [Pneufree] {brand_display}: {max_page} página(s)...")

    def parse_page(html_text: str) -> list[dict]:
        out = []
        jsonlds = re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', html_text, re.S)
        for j in jsonlds:
            try:
                data = json.loads(j)
            except Exception:
                continue
            if data.get("@type") != "CollectionPage":
                continue
            elems = data.get("mainEntity", {}).get("itemListElement", [])
            for el in elems:
                prod = el.get("item") or {}
                name = prod.get("name") or ""
                offers = prod.get("offers") or {}
                avail = str(offers.get("availability") or "")
                if "OutOfStock" in avail:
                    continue
                try:
                    price_brl = float(str(offers.get("price") or "0").replace(",", "."))
                except Exception:
                    price_brl = 0.0
                if price_brl <= 50:
                    continue
                img = str(prod.get("image") or "").strip()
                if not img or not img.startswith("http"):
                    continue
                if BLOCKED_RE.search(name) or NON_TIRE_RE.search(name):
                    continue
                sz = norm_size(name)
                if not sz or MOTO_SIZE_RE.search(sz):
                    continue
                model = clean_model_from_title(name, brand_display, sz)
                cat, cats = infer_category(sz, model, brand_display)
                cost_ars = round(price_brl * ARS_PER_BRL)
                price_ars = calc_list_price(cost_ars)
                url = el.get("url") or offers.get("url") or base
                sku_src = str(prod.get("sku") or "").strip()
                desc = (
                    f"Neumático {brand_display} {model} en medida {sz}, categoría {cat}. "
                    f"Modelo de catálogo oficial de Brasil (línea actualizada), 100% nuevo con certificación INMETRO. "
                    f"Excelente agarre en piso seco y mojado, confort de marcha y alta durabilidad."
                )
                out.append({
                    "source": "brasil",
                    "source_site": "pneufree.com.br",
                    "brand": brand_display,
                    "model": model,
                    "size": sz,
                    "category": cat,
                    "categories": cats,
                    "cost_orig": f"R$ {price_brl:.2f}",
                    "cost_ars": cost_ars,
                    "price_ars": price_ars,
                    "stock": 8,
                    "image_url": img,
                    "description": desc,
                    "url": url,
                    "sku_src": sku_src,
                })
        return out

    items.extend(parse_page(html1))
    if max_page > 1:
        def fetch_p(pnum: int) -> list[dict]:
            try:
                h_p = fetch_url(f"{base}?page={pnum}")
                return parse_page(h_p)
            except Exception as e:
                print(f"    WARN page {pnum} {brand_slug}: {e}")
                return []

        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
            for res in ex.map(fetch_p, range(2, max_page + 1)):
                items.extend(res)

    print(f"    -> {len(items)} cubiertas válidas en stock ({brand_display})")
    return items


def scrape_compras_paraguai_continental() -> list[dict]:
    items = []
    base = "https://www.comprasparaguai.com.br/busca/?q=pneu+continental"
    html1 = fetch_url(base)
    pages = [int(x) for x in re.findall(r"page=(\d+)", html1)]
    max_page = min(max(pages) if pages else 1, 10)
    print(f"  [Compras Paraguai CDE] CONTINENTAL: {max_page} página(s)...")

    def parse_cp(html_text: str) -> list[dict]:
        out = []
        blocks = re.split(r'<div class="promocao-produtos-item\b', html_text)[1:]
        for b in blocks:
            name_m = re.search(r'class="promocao-item-nome"[^>]*>.*?<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', b, re.S)
            if not name_m:
                continue
            href = name_m.group(1).strip()
            name = html_lib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", name_m.group(2))).strip())
            if "continental" not in name.lower():
                continue
            if BLOCKED_RE.search(name) or NON_TIRE_RE.search(name):
                continue
            usd_m = re.search(r"US\$\s*([\d.]+,\d{2})", b)
            if not usd_m:
                continue
            price_usd = float(usd_m.group(1).replace(".", "").replace(",", "."))
            if price_usd < 30 or price_usd > 1500:
                continue
            img_m = re.search(r'<img[^>]+(?:data-src|src)="(https?://[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"', b, re.I)
            img = img_m.group(1).strip() if img_m else ""
            if not img or "logo" in img.lower() or "placeholder" in img.lower():
                continue
            sz = norm_size(name)
            if not sz or MOTO_SIZE_RE.search(sz):
                continue
            model = clean_model_from_title(name, "CONTINENTAL", sz)
            cat, cats = infer_category(sz, model, "CONTINENTAL")
            cost_ars = round(price_usd * ARS_PER_USD)
            price_ars = calc_list_price(cost_ars)
            desc = (
                f"Neumático CONTINENTAL {model} en medida {sz}, categoría {cat}. "
                f"Ingeniería alemana de alto rendimiento, 100% nuevo. "
                f"Seguridad superior en frenado sobre piso mojado, confort y durabilidad."
            )
            out.append({
                "source": "brasil",  # Frontera Foz/CDE — marcado con cartel Brasil para búsqueda en frontera
                "source_site": "comprasparaguai.com.br",
                "brand": "CONTINENTAL",
                "model": model,
                "size": sz,
                "category": cat,
                "categories": cats,
                "cost_orig": f"US$ {price_usd:.2f}",
                "cost_ars": cost_ars,
                "price_ars": price_ars,
                "stock": 8,
                "image_url": img,
                "description": desc,
                "url": f"https://www.comprasparaguai.com.br{href}",
                "sku_src": "",
            })
        return out

    items.extend(parse_cp(html1))
    if max_page > 1:
        def fetch_p(pnum: int) -> list[dict]:
            try:
                return parse_cp(fetch_url(f"{base}&page={pnum}"))
            except Exception as e:
                print(f"    WARN CP page {pnum}: {e}")
                return []

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            for res in ex.map(fetch_p, range(2, max_page + 1)):
                items.extend(res)

    print(f"    -> {len(items)} cubiertas válidas (Compras Paraguai Continental)")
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
    print(f"    -> {len(rows)} productos existentes en Supabase.")
    return rows


def main():
    print("=" * 70)
    print("  SYNC CATÁLOGOS BRASIL (PNEUFREE + COMPRAS PARAGUAI) -> LE RADIAL")
    print("=" * 70)

    print("[1/3] Scrapeando catálogos...")
    all_scraped = []
    for bslug, bname in PNEUFREE_BRANDS:
        all_scraped.extend(scrape_pneufree_brand(bslug, bname))
    all_scraped.extend(scrape_compras_paraguai_continental())
    print(f"  Total bruto scrapeado: {len(all_scraped)}")

    # Deduplicate scraped items (prefer Pneufree Brasil over CP, and cheaper price if duplicate)
    all_scraped.sort(key=lambda x: (0 if x["source_site"] == "pneufree.com.br" else 1, x["price_ars"]))
    deduped = []
    seen_scraped = []
    for it in all_scraped:
        nb = norm_brand(it["brand"])
        ns = norm_size(it["size"])
        toks = model_tokens(it["model"], it["brand"])
        rf = bool(RUNFLAT_RE.search(f"{it['model']} {it['size']}"))
        cc = bool(CARGO_C_RE.search(f"{it['model']} {it['size']}"))
        is_dup = False
        for snb, sns, stoks, srf, scc in seen_scraped:
            if snb == nb and sns == ns and srf == rf and scc == cc:
                inter = toks & stoks
                union = toks | stoks
                if (not toks and not stoks) or (union and len(inter) / len(union) >= 0.70):
                    is_dup = True
                    break
        if not is_dup:
            seen_scraped.append((nb, ns, toks, rf, cc))
            deduped.append(it)
    print(f"  Deduplicado interno: {len(deduped)} cubiertas únicas.")

    # Load Le Radial existing catalog
    lr_rows = fetch_existing_leradial()
    existing_slugs = {str(r.get("slug") or "").lower() for r in lr_rows}
    lr_index: dict[tuple[str, str], list[dict]] = {}
    for r in lr_rows:
        if not r.get("is_active"):
            continue
        nb = norm_brand(r.get("brand") or "")
        ns = norm_size(r.get("size") or "")
        if not nb or not ns:
            continue
        r["_tokens"] = model_tokens(r.get("model") or "", r.get("brand") or "")
        r["_rf"] = bool(RUNFLAT_RE.search(f"{r.get('model') or ''} {r.get('size') or ''}"))
        r["_cc"] = bool(CARGO_C_RE.search(f"{r.get('model') or ''} {r.get('size') or ''}"))
        lr_index.setdefault((nb, ns), []).append(r)

    print("[3/3] Cruzando contra Le Radial (solo modelos/medidas NUEVOS)...")
    inserts = []
    matched_existing = 0

    for it in deduped:
        nb = norm_brand(it["brand"])
        ns = norm_size(it["size"])
        toks = model_tokens(it["model"], it["brand"])
        rf = bool(RUNFLAT_RE.search(f"{it['model']} {it['size']}"))
        cc = bool(CARGO_C_RE.search(f"{it['model']} {it['size']}"))

        # Check if already exists in Le Radial
        already = False
        for r in lr_index.get((nb, ns), []):
            if r["_rf"] != rf or r["_cc"] != cc:
                continue
            rtoks = r["_tokens"]
            if not toks or not rtoks:
                continue
            inter = toks & rtoks
            if not inter:
                continue
            jacc = len(inter) / len(toks | rtoks)
            # Keep generation numbers strict (e.g., Primacy 5 != Primacy 4, PowerContact 2 != ContiPowerContact)
            a_nums = {t for t in toks if re.search(r"\d", t)}
            r_nums = {t for t in rtoks if re.search(r"\d", t)}
            if a_nums != r_nums:
                continue
            if jacc >= 0.60 or (len(inter) >= 2 and len(inter) / min(len(toks), len(rtoks)) >= 0.85):
                already = True
                break

        if already:
            matched_existing += 1
            continue

        slug = slugify(f"brasil-{it['brand']}-{it['model']}-{it['size']}")
        if not slug or slug in existing_slugs:
            # Make unique if model had slight variant
            slug = slugify(f"brasil-{it['brand']}-{it['model']}-{it['size']}-{len(inserts)}")
        if slug in existing_slugs:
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
            "_source": it["source_site"],
            "_cost_orig": it["cost_orig"],
            "_cost_ars": it["cost_ars"],
        })

    print(f"\n  Ya existían en Le Radial (respetados sin tocar): {matched_existing}")
    print(f"  NUEVOS para insertar con cartel 'Brasil':        {len(inserts)}")
    print(f"    Por marca:     {dict(Counter(x['brand'] for x in inserts))}")
    print(f"    Por categoría: {dict(Counter(x['category'] for x in inserts))}")
    print(f"    Por origen:    {dict(Counter(x['_source'] for x in inserts))}")

    # Show Primacy 5 and sample Continental models
    p5 = [x for x in inserts if "primacy 5" in x["model"].lower()]
    print(f"\n  Michelin Primacy 5 (2026) nuevos: {len(p5)}")
    for x in p5[:8]:
        print(f"    {x['brand']} {x['model']} ({x['size']}): {x['_cost_orig']} -> Lista ${x['price_ars']:,} / Transf ${round(x['price_ars']*0.85):,}")

    print("\n  Muestra Continental / General / Barum nuevos:")
    for x in [i for i in inserts if i["brand"] != "MICHELIN"][:12]:
        print(f"    {x['brand']} {x['model']} ({x['size']}) [{x['category']}]: {x['_cost_orig']} -> Lista ${x['price_ars']:,} / Transf ${round(x['price_ars']*0.85):,}")

    # Save JSON report and SQL migration
    out_json = ROOT / "scripts" / "brasil_catalogs_inserts.json"
    out_json.write_text(json.dumps(inserts, ensure_ascii=False, indent=2), encoding="utf-8")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261222230000_sync_brasil_catalogs.sql"
    lines = [
        f"-- Sincronización Catálogos Brasil (Pneufree: Continental/General/Barum/Michelin 2026 + CDE Continental)",
        f"-- Fórmula: (costo_ars + 130.000) / 0.85 -> Lista (15% OFF Transferencia = costo + 130.000) | Nuevos: {len(inserts)}",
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
