#!/usr/bin/env python3
"""
Descarga el catálogo completo de cubiertas de Avenida Paraguay (https://avenida.com.py/cubiertas)
— Representante oficial DUNLOP, FALKEN y SUMITOMO — con fotos PNG HD, stock real y precios en PYG.
Excluye estrictamente XBRI, Sunset, motos y bicicletas.

Fórmula Le Radial (1 ARS = 5 PYG):
  - Autos:               (PYG / 5 +  75.000) / 0.85 -> Precio Lista
  - Camionetas / SUV:    (PYG / 5 +  85.000) / 0.85 -> Precio Lista
  - Camiones:            (PYG / 5 + 100.000) / 0.85 -> Precio Lista
  - Agrícola/Industrial: (PYG / 5 + 170.000) / 0.85 -> Precio Lista

Regla de cruce:
  - Expande códigos internos de Avenida (SPTR1L, SPLM705, MAX060+, WPAT4W, LNVN01, etc.)
    a nombres oficiales de Dunlop / Falken / Sumitomo para evitar duplicados y maximizar
    bajadas de precio exactas contra el catálogo actual de Le Radial.
  - Si ya existe en Le Radial: SOLO baja el precio si Avenida queda más barato (>= $500 abajo)
    y completa foto/descripción si faltaban.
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
NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|bicicleta|bici|camara|cámara|protector|valvula|válvula|llanta|bateria|batería|aceite|filtro|cuatriciclo|atv)\b",
    re.I,
)
# Nota: En Avenida "RF" en camión/AT significa Reinforced (Reforzada), NO RunFlat. Los RunFlat siempre llevan "RFT".
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)

ORIGIN_MAP = {
    "JAP": "Japón",
    "JAPON": "Japón",
    "THAI": "Tailandia",
    "TAIL": "Tailandia",
    "IND": "Indonesia",
    "INDO": "Indonesia",
    "TUR": "Turquía",
    "BRA": "Brasil",
    "BRZ": "Brasil",
    "CHI": "China",
    "MAL": "Malasia",
    "USA": "Estados Unidos",
    "ALE": "Alemania",
    "EUR": "Europa",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "n0", "n1", "n2", "bmw", "mercedes", "benz", "audi", "porsche",
    "vw", "volkswagen", "volvo", "tesla", "owl", "wl", "rwl", "bsw", "tl", "tt", "lt",
    "ltr", "c", "pr", "p", "neumatico", "neumaticos", "cubierta", "cubiertas", "cub",
    "fr", "mfs", "fsl", "rp", "si", "seal", "inside", "hl", "b", "j", "lr", "extra",
    "load", "reforzada", "reforzado", "rf", "lb", "jap", "thai", "ind", "tur", "bra",
    "brz", "chi", "mal", "08t", "4t", "6t", "8t", "10t", "12t", "14t", "16t", "18t",
    "20t", "c/p", "cp", "4pr", "6pr", "8pr", "10pr", "12pr", "14pr", "16pr", "18pr",
    "20pr", "set", "pico", "largo",
}

# Mapeo oficial de códigos internos de Avenida -> Nombre comercial oficial (ordenado de más específico a más general)
OFFICIAL_MODEL_RULES: list[tuple[str, str, str]] = [
    # DUNLOP
    ("DUNLOP", r"\bSP\s*MAXX\s*GT600A\b", "SP Sport Maxx GT 600A"),
    ("DUNLOP", r"\bSP\s*MAXTT\b", "SP Sport Maxx TT"),
    ("DUNLOP", r"\bMAX060\+", "SP Sport Maxx 060+"),
    ("DUNLOP", r"\bMAX060\b", "SP Sport Maxx 060"),
    ("DUNLOP", r"\bMAX050\+", "SP Sport Maxx 050+"),
    ("DUNLOP", r"\bMAX050\b", "SP Sport Maxx 050"),
    ("DUNLOP", r"\bSPTR1L\b", "SP Touring R1"),
    ("DUNLOP", r"\bSPT1\b", "SP Touring T1"),
    ("DUNLOP", r"\bSPLM705\b", "SP Sport LM705"),
    ("DUNLOP", r"\bFM800\b", "SP Sport FM800"),
    ("DUNLOP", r"\bDZ102\b", "Direzza DZ102"),
    ("DUNLOP", r"\bEC350\+", "Enasave EC350+"),
    ("DUNLOP", r"\bEC300\+", "Enasave EC300+"),
    ("DUNLOP", r"\bEC300\b", "Enasave EC300"),
    ("DUNLOP", r"\bSP-?9000\b", "SP Sport 9000"),
    ("DUNLOP", r"\bSP270\b", "SP Sport 270"),
    ("DUNLOP", r"\bAT3GM\b", "Grandtrek AT3G"),
    ("DUNLOP", r"\bAT30\b", "Grandtrek AT30"),
    ("DUNLOP", r"\bAT25\b", "Grandtrek AT25"),
    ("DUNLOP", r"\bAT22\b", "Grandtrek AT22"),
    ("DUNLOP", r"\bAT20\b", "Grandtrek AT20"),
    ("DUNLOP", r"\bAT5\b", "Grandtrek AT5"),
    ("DUNLOP", r"\bAT3\b", "Grandtrek AT3"),
    ("DUNLOP", r"\bPT5A\b", "Grandtrek PT5A"),
    ("DUNLOP", r"\bPT5\b", "Grandtrek PT5"),
    ("DUNLOP", r"\bPT3A\b", "Grandtrek PT3A"),
    ("DUNLOP", r"\bPT3\b", "Grandtrek PT3"),
    ("DUNLOP", r"\bST30\b", "Grandtrek ST30"),
    ("DUNLOP", r"\bMT2\b", "Grandtrek MT2"),
    ("DUNLOP", r"\bSPVAN01\b", "SP VAN01"),
    ("DUNLOP", r"\bLT30\b", "SP LT30"),
    ("DUNLOP", r"\bLT5\b", "SP LT5"),
    ("DUNLOP", r"\bPL\s*WT\b", "PL WT Montacarga"),
    # FALKEN
    ("FALKEN", r"\bWP\s*AT4W\b|\bWPAT4W\b", "Wildpeak A/T4W"),
    ("FALKEN", r"\bWP\s*AT3W\b|\bWPAT3W\b", "Wildpeak A/T3W"),
    ("FALKEN", r"\bWP\s*MT01\b|\bWPMT01\b", "Wildpeak M/T01"),
    ("FALKEN", r"\bWP\s*RT01\b|\bWPRT01\b", "Wildpeak R/T01"),
    ("FALKEN", r"\bZE310EC\b", "Ziex ZE310 Ecorun"),
    ("FALKEN", r"\bZE310R\b", "Ziex ZE310R Ecorun"),
    ("FALKEN", r"\bZE914ER\b", "Ziex ZE914 Ecorun"),
    ("FALKEN", r"\bZE912\b", "Ziex ZE912"),
    ("FALKEN", r"\bFK510SV\b", "Azenis FK510 SUV"),
    ("FALKEN", r"\bFK520L\b", "Azenis FK520L"),
    ("FALKEN", r"\bRT615K\+", "Azenis RT615K+"),
    ("FALKEN", r"\bLNVN01\b", "Linam VAN01"),
    # SUMITOMO
    ("SUMITOMO", r"\bHTR\s*SPORT\s*HP\b", "HTR Sport HP"),
    ("SUMITOMO", r"\bHTR900\b", "HTR 900"),
    ("SUMITOMO", r"\bENCAT\b", "Encounter AT"),
    ("SUMITOMO", r"\bBC20\b", "BC20"),
]


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def norm_brand(b: str) -> str:
    return re.sub(r"[^a-z0-9]", "", strip_accents(b or "").lower())


def norm_size(s: str) -> str:
    """Normaliza medida para cruce. Orden estricto: métrica primero (conserva .5), luego flotación X."""
    raw = strip_accents(s or "").upper().strip()
    raw = raw.replace(",", ".").replace("–", "-").replace("—", "-")
    raw = re.sub(r"\bLT\s*", "", raw)
    raw = re.sub(r"\bL(\d{3}/)", r"\1", raw)
    # 1. Métrica estándar (ej: 315/80R22.5, 235/40R18, 265/60R18)
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}"
    # 2. Flotación con X (SOLO X, nunca /!) (ej: 31X10.50R15, 33X12.50R17)
    m = re.search(r"(\d{2})\s*X\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    # 3. Diagonal con barra (ej: 205/70-15)
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*-\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}-{m.group(3)}"
    # 4. Comercial / camión sin perfil (ej: 195R14C, 8.25R16, 10R17.5, 11R22.5)
    m = re.search(r"(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}R{m.group(2)}"
    # 5. Industrial / montacarga / agro (ej: 28X9-15, 5.00-8, 6.50-10)
    m = re.search(r"(\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?)\s*-\s*(\d{1,2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}-{m.group(2)}"
    return re.sub(r"\s+", "", raw)


def clean_display_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = re.sub(r"([ZVP]?R)\s+(\d)", r"\1\2", raw)
    raw = re.sub(r"\s+([ZVP]?R)", r"\1", raw)
    return re.sub(r"\s+", " ", raw).strip()


def canonical_family(brand: str, model: str) -> str | None:
    """Devuelve un código canónico exacto de diseño para cruzar nombres largos (Le Radial) vs cortos (Avenida)."""
    b = norm_brand(brand)
    s = strip_accents(model or "").upper()
    s_compact = re.sub(r"[\s\-/]+", "", s)

    if b == "dunlop":
        if "GT600A" in s_compact:
            return "gt600a"
        if "MAXTT" in s_compact or "MAXXTT" in s_compact:
            return "maxxtt"
        if re.search(r"MAX(?:X)?060\+", s_compact):
            return "maxx060+"
        if re.search(r"MAX(?:X)?060(?![\+\d])", s_compact):
            return "maxx060"
        if re.search(r"MAX(?:X)?050\+", s_compact):
            return "maxx050+"
        if re.search(r"MAX(?:X)?050(?![\+\d])", s_compact):
            return "maxx050"
        if "TOURINGR1" in s_compact or "SPTR1" in s_compact:
            return "touringr1"
        if "TOURINGT1" in s_compact or "SPT1" in s_compact:
            return "touringt1"
        if "LM705" in s_compact:
            return "lm705"
        if "FM800" in s_compact:
            return "fm800"
        if "DZ102" in s_compact:
            return "dz102"
        if "EC350+" in s_compact:
            return "ec350+"
        if "EC300+" in s_compact:
            return "ec300+"
        if re.search(r"EC300(?![\+\d])", s_compact):
            return "ec300"
        if "AT3G" in s_compact:
            return "at3g"
        for code in ("AT30", "AT25", "AT22", "AT20", "AT5", "AT3", "PT5A", "PT5", "PT3A", "PT3", "ST30", "MT2"):
            if re.search(rf"(?<![A-Z0-9]){code}(?![A-Z0-9])", s_compact) or (
                code in ("AT5", "AT25", "AT20", "AT22", "AT30", "AT3", "PT5A", "PT5", "PT3A", "PT3", "ST30", "MT2")
                and re.search(rf"(?:GRANDTREK|[^A-Z0-9]|^){code}(?:\b|\d{{2,3}}[A-Z]|XL|OWL|RF|BRZ|$)", s_compact)
            ):
                return code.lower()
        if "LT30" in s_compact:
            return "lt30"
        if "LT5" in s_compact:
            return "lt5"
        if "VAN01" in s_compact:
            return "van01"
        m_sp = re.search(r"\bSP-?(\d{3,4}[A-Z]?)\b", s)
        if m_sp:
            return f"sp{m_sp.group(1).lower()}"

    elif b == "falken":
        if "AT4W" in s_compact:
            return "wpat4w"
        if "AT3W" in s_compact:
            return "wpat3w"
        if "ATTRAIL" in s_compact:
            return "wpattrail"
        if "MT01" in s_compact:
            return "wpmt01"
        if "RT01" in s_compact:
            return "wprt01"
        if "ZE310" in s_compact:
            return "ze310"
        if "ZE914" in s_compact:
            return "ze914"
        if "ZE912" in s_compact:
            return "ze912"
        if "ZE950" in s_compact:
            return "ze950"
        if "FK510SV" in s_compact or "FK510SUV" in s_compact:
            return "fk510suv"
        if "FK510" in s_compact:
            return "fk510"
        if "FK520L" in s_compact:
            return "fk520l"
        if "RT615K" in s_compact:
            return "rt615k+"
        if "VAN01" in s_compact or "LNVN01" in s_compact:
            return "van01"

    elif b == "sumitomo":
        if "SPORTHP" in s_compact:
            return "htrsporthp"
        if "HTR900" in s_compact:
            return "htr900"
        if "ENCAT" in s_compact or "ENCOUNTERAT" in s_compact:
            return "encounterat"
        if "BC20" in s_compact:
            return "bc20"
        if "ST770" in s_compact:
            return "st770"

    return None


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b and s.startswith(b):
        s = s[len(b):]
    s = re.sub(r"\b\d{3}\s*/\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
    s = re.sub(r"\b\d{1,2}(?:pr|p|l|t)\b", " ", s)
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


def build_clean_model(brand: str, raw_remainder: str) -> str:
    """Convierte el resto del título de Avenida (ej: '110Y MAX060+ XL') en nombre oficial limpio ('SP Sport Maxx 060+ 110Y XL')."""
    txt = re.sub(r"\s+", " ", raw_remainder).strip(" -/.")
    # Extraer sufijos técnicos (índice carga/velocidad, XL, RFT, OWL, PR/T)
    load_speed = []
    for m in re.finditer(r"\b(\d{2,3}(?:/\d{2,3})?[A-Z])\b", txt):
        tok = m.group(1)
        if not re.match(r"^(?:0?\d|1\d|20)[TL]$", tok) or int(re.match(r"\d+", tok).group(0)) >= 60:
            load_speed.append(tok)
    has_xl = bool(re.search(r"\bXL\b", txt, re.I))
    has_rft = bool(re.search(r"\bRFT\b", txt, re.I))
    has_owl = bool(re.search(r"\bOWL\b", txt, re.I))
    ply_m = re.search(r"\b0?(\d{1,2})\s*(?:T|PR)\b", txt, re.I)
    ply_str = f"{int(ply_m.group(1))}PR" if ply_m else ""

    # Identificar nombre oficial
    base_name = None
    for rb, pat, official in OFFICIAL_MODEL_RULES:
        if rb == brand and re.search(pat, txt, re.I):
            base_name = official
            break

    if not base_name:
        # Limpiar tokens de carga/tacos/origen y dejar el código comercial (ej: SP320, SP160, ST770)
        cleaned = re.sub(r"\b\d{2,3}(?:/\d{2,3})?[A-Z]\b", " ", txt)
        cleaned = re.sub(r"\b0?\d{1,2}\s*(?:T|PR)\b", " ", cleaned, flags=re.I)
        cleaned = re.sub(r"\b(XL|RFT|RF|OWL|LB|C/P|PICO|LARGO|MONTACARGA)\b", " ", cleaned, flags=re.I)
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" -/.")
        base_name = cleaned or txt

    parts = [base_name]
    if load_speed:
        parts.append(load_speed[0])
    if ply_str and ("SP1" in base_name or "SP3" in base_name or "SP4" in base_name or "SP8" in base_name or "ST7" in base_name or "VAN" in base_name or "LT" in base_name or "Montacarga" in base_name):
        parts.append(ply_str)
    if has_xl and "XL" not in base_name:
        parts.append("XL")
    if has_rft:
        parts.append("RFT")
    if has_owl:
        parts.append("OWL")
    return " ".join(parts).strip()


def classify_category(title: str, model: str, size: str) -> tuple[str, list[str]]:
    text = strip_accents(f"{title} {model} {size}").upper()
    ns = norm_size(size)
    rim_m = re.search(r"R(\d{2}(?:\.\d)?)", ns)
    rim = float(rim_m.group(1)) if rim_m else 0.0
    wm = re.match(r"(\d{3})/(\d{2,3})R", ns)
    width = int(wm.group(1)) if wm else 0
    aspect = int(wm.group(2)) if wm else 0

    if re.search(r"\b(MONTACARGA|AUTOELEVADOR|FORKLIFT|INDUSTRIAL|OTR|LOADER|SKID|MACIZA|PL\s*WT)\b", text) or re.search(
        r"\b(28X9-15|18X7-8|6\.00-9|7\.00-12|5\.00-8|6\.50-10|8\.25-15|10-16\.5|12-16\.5|17\.5-?25|20\.5-?25|23\.5-?25)\b",
        ns,
    ):
        return "industriales", ["industriales"]

    if re.search(r"\b(AGR|AGRIC|TRACTOR|IMPLEMENT|FARM)\b", text) or re.search(r"\b(11L|12\.5L|14\.9|16\.9|18\.4|23\.1)\b", ns):
        return "agricolas", ["agricolas"]

    if (
        rim in (17.5, 19.5, 22.5, 24.5)
        or re.search(
            r"\b(SP120|SP150|SP160|SP176|SP185|SP320|SP350|SP391|SP431A?|SP442|SP462|SP581|SP831|SP835|ST770|ST719|ST727|ST788|ST908|ST918|16T|18T|20T|16PR|18PR|20PR)\b",
            text,
        )
        or re.search(r"\b(295/80|315/80|275/80|385/65|11R22|12R22|10\.00R20|11\.00R20|6\.50R16|7\.00R15|7\.00R16|7\.50R16|8\.25R16|9\.5R17\.5|10R17\.5)\b", ns)
    ):
        return "camiones", ["camiones"]

    if (
        re.search(
            r"\b(A/T|AT3G?|AT3GM|AT3W|AT4W|AT5|AT20|AT22|AT23|AT25|AT30|M/T|MT01|MT2|R/T01|WILDPEAK|ENCOUNTER|ENCAT|WPAT|WPRT|SP\s*VAN01|SPVAN01|LNVN01|LINAM|VAN01|SP\s*LT30|SP\s*LT5|LT30|LT5|08T|8T|10T|8PR|10PR)\b",
            text,
        )
        or re.search(r"\b(?:30|31|32|33|35|37)X\d", ns)
        or re.search(r"R\s*1[23456]C\b", size.upper())
        or size.upper().startswith("LT")
    ):
        return "camionetas", ["camionetas", "suv"]

    if (
        re.search(r"\b(GRANDTREK\s*PT|GRANDTREK\s*ST|PT3A?|PT5A?|ST30|SUV|FK510\s*SUV|FK510SV|HTR\s*SPORT\s*HP)\b", text)
        or (re.search(r"\b(MAXX\s*060|MAXX\s*050|FK520L)\b", text) and ((width >= 255 and rim >= 18) or (rim >= 19 and aspect >= 50)))
    ):
        return "suv", ["suv"]

    return "autos", ["autos"]


def calc_price_ars(price_pyg: int, category: str) -> int:
    base_ars = price_pyg / PYG_PER_ARS
    surcharge = SURCHARGE_BY_CAT.get(category, 75000)
    target_transfer = base_ars + surcharge
    return int(round((target_transfer / 0.85) / 100.0) * 100)


def normalize_avenida_item(raw: dict) -> dict | None:
    """Re-normaliza medida, modelo oficial, categoría, precio ARS y descripción a partir del título crudo de Avenida."""
    title = raw.get("title", "").strip()
    brand = raw.get("brand", "").upper().strip()
    price_pyg = int(raw.get("price_pyg") or 0)
    stock = int(raw.get("stock") or 8)
    img_url = encode_image_url(raw.get("image_url") or "")

    if not title or not brand or price_pyg <= 50000:
        return None
    if BLOCKED_RE.search(title) or BLOCKED_RE.search(brand) or NON_TIRE_RE.search(title):
        return None

    clean_title = re.sub(r"^CUB\.?\s*", "", title, flags=re.I).strip()
    # Normalizar abreviatura "L265/75R 16" -> "LT265/75R 16"
    clean_title_sz = re.sub(r"\bL(\d{3}/\d{2,3}\s*[ZVP]?R\s*\d{2})", r"LT\1", clean_title, flags=re.I)

    m_sz = re.search(
        r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?(?:LT)?\b"
        r"|\b(?:LT)?\d{2}(?:\.\d)?\s*X\s*\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT)?\b"
        r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
        r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?\s*-\s*\d{1,2}(?:\.\d)?\b"
        r"|\b\d{2,3}/\d{2,3}-\d{2}(?:\.\d)?\b",
        clean_title_sz,
        re.I,
    )
    if not m_sz:
        return None
    size = clean_display_size(m_sz.group(0))

    origin = ""
    for code, country in ORIGIN_MAP.items():
        if re.search(rf"\b{code}\b", clean_title_sz.upper()):
            origin = country
            break

    tmp = re.sub(rf"\b{re.escape(brand)}\b", "", clean_title_sz, count=1, flags=re.I)
    tmp = re.sub(re.escape(m_sz.group(0)), "", tmp, count=1, flags=re.I)
    for code in ORIGIN_MAP.keys():
        tmp = re.sub(rf"\b{code}\b", "", tmp, count=1, flags=re.I)
    model = build_clean_model(brand, tmp)

    cat, cats = classify_category(clean_title_sz, model, size)
    price_ars = calc_price_ars(price_pyg, cat)

    cat_label = {
        "autos": "auto",
        "camionetas": "camioneta y utilitario",
        "suv": "SUV y camioneta",
        "camiones": "camión y transporte pesado",
        "agricolas": "maquinaria agrícola",
        "industriales": "autoelevador y maquinaria industrial",
    }.get(cat, "vehículo")

    origin_txt = f" Origen: {origin}." if origin else ""
    desc = (
        f"Neumático {brand.title()} {model} medida {size}, diseñado para {cat_label}.{origin_txt} "
        f"Calidad oficial japonesa con excelente agarre, durabilidad y seguridad. "
        f"Disponible en Le Radial con 15% OFF por transferencia, 6 cuotas fijas y envíos a todo el país."
    )

    return {
        "url": raw["url"],
        "title": title,
        "brand": brand,
        "model": model,
        "size": size,
        "category": cat,
        "categories": cats,
        "price_pyg": price_pyg,
        "price_ars": price_ars,
        "stock": min(stock, 50),
        "image_url": img_url,
        "description": desc,
    }


def collect_avenida_urls() -> list[str]:
    print("[1/3] Recorriendo páginas de https://avenida.com.py/cubiertas ...")
    urls = []
    seen = set()
    page = 1
    while page <= 30:
        u = f"https://avenida.com.py/cubiertas?page={page}" if page > 1 else "https://avenida.com.py/cubiertas"
        h = fetch_url(u, retries=3)
        links = re.findall(r'https://avenida\.com\.py/cubiertas/[^\s"\'<>]+/\d+', h)
        new_count = 0
        for lk in links:
            if lk not in seen:
                seen.add(lk)
                urls.append(lk)
                new_count += 1
        print(f"      Página {page}: +{new_count} cubiertas (acumulado: {len(urls)})")
        if new_count == 0:
            break
        page += 1
    return urls


def parse_avenida_detail(url: str) -> dict | None:
    try:
        dh = fetch_url(url, retries=3)
    except Exception:
        return None

    h1_m = re.search(r"<h1[^>]*>(.*?)</h1>", dh, re.S)
    title = html_lib.unescape(re.sub(r"<[^>]+>", " ", h1_m.group(1))).strip() if h1_m else ""
    title = re.sub(r"\s+", " ", title)
    if not title or BLOCKED_RE.search(title) or NON_TIRE_RE.search(title):
        return None

    st_m = re.search(r"En\s+stock\s*\((\d+)\)", dh, re.I)
    stock = int(st_m.group(1)) if st_m else 0
    if stock <= 0 and re.search(r"Sin\s+stock|Agotado", dh, re.I):
        return None
    if stock <= 0:
        stock = 8

    br_m = re.search(r"Marca:\s*([^<\n]+)", dh, re.I)
    brand = html_lib.unescape(br_m.group(1).strip()).upper() if br_m else ""
    if not brand:
        for kb in ("DUNLOP", "FALKEN", "SUMITOMO"):
            if kb in title.upper():
                brand = kb
                break
    if not brand or BLOCKED_RE.search(brand):
        return None

    wa_m = re.search(r'href="https://wa\.me/[^"]*?text=([^"]+)"', dh)
    price_pyg = 0
    if wa_m:
        decoded_wa = urllib.parse.unquote_plus(html_lib.unescape(wa_m.group(1)))
        pm = re.search(r"Gs\.?\s*([\d\.]+)", decoded_wa, re.I)
        if pm:
            price_pyg = int(pm.group(1).replace(".", ""))
    if price_pyg <= 50000:
        return None

    img_m = re.search(r'src="(https://avenida\.com\.py/storage/products/[^"]+)"', dh)
    img_url = encode_image_url(img_m.group(1)) if img_m else None

    return normalize_avenida_item({
        "url": url,
        "title": title,
        "brand": brand,
        "price_pyg": price_pyg,
        "stock": stock,
        "image_url": img_url,
    })


def fetch_all_avenida() -> list[dict]:
    urls = collect_avenida_urls()
    results = []
    skipped = 0
    print(f"      Descargando detalle (precio ₲ + stock + foto PNG) de {len(urls)} cubiertas de Avenida...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(parse_avenida_detail, u): u for u in urls}
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            done += 1
            if res:
                results.append(res)
            else:
                skipped += 1
            if done % 60 == 0 or done == len(urls):
                print(f"      Detalle Avenida: {done}/{len(urls)} (válidas: {len(results)}, descartadas: {skipped})")
    print(f"      Marcas Avenida: {dict(Counter(x['brand'] for x in results))}")
    return results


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


def match_and_build(av_items: list[dict], lr_rows: list[dict]):
    print("[3/3] Cruzando Avenida (Dunlop/Falken/Sumitomo) vs Le Radial...")
    lr_index: dict[tuple[str, str], list[dict]] = {}
    lr_by_slug: dict[str, dict] = {}
    existing_slugs = set()

    for r in lr_rows:
        if r.get("slug"):
            sl = r["slug"].lower()
            existing_slugs.add(sl)
            lr_by_slug[sl] = r
        key = (norm_brand(r.get("brand", "")), norm_size(r.get("size", "")))
        r["_fam"] = canonical_family(r.get("brand", ""), r.get("model", ""))
        r["_tokens"] = model_tokens(r.get("model", ""), r.get("brand", ""))
        r["_rf"] = bool(RUNFLAT_RE.search(f"{r.get('model','')} {r.get('size','')}"))
        r["_cargo_c"] = bool(CARGO_C_RE.search(f"{r.get('model','')} {r.get('size','')}"))
        lr_index.setdefault(key, []).append(r)

    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}
    matched_urls = set()

    for av in av_items:
        cand_slug = slugify(f"{av['brand']}-{av['model']}-{av['size']}")
        if cand_slug in lr_by_slug:
            r_ex = lr_by_slug[cand_slug]
            matched_urls.add(av["url"])
            matched_lr_best[r_ex["id"]] = (1.0, r_ex, av)
            continue

        nb = norm_brand(av["brand"])
        ns = norm_size(av["size"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        a_fam = canonical_family(av["brand"], av["model"])
        a_toks = model_tokens(av["model"], av["brand"])
        a_rf = bool(RUNFLAT_RE.search(f"{av['model']} {av['size']}"))
        a_cargo_c = bool(CARGO_C_RE.search(f"{av['model']} {av['size']}"))

        best = []
        for r in candidates:
            if r["_rf"] != a_rf or r["_cargo_c"] != a_cargo_c:
                continue
            # 1) Match exacto por familia canónica (ej: Grandtrek AT5 == AT5 == AT-5; SP Sport Maxx 060+ == MAX060+ XL)
            if a_fam and r["_fam"] and a_fam == r["_fam"]:
                best.append((0.98, r))
                continue
            # Si ambos tienen familia canónica definida y son distintas (ej: AT5 vs AT25, Maxx 060+ vs Maxx 050), NO cruzar
            if a_fam and r["_fam"] and a_fam != r["_fam"]:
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
            if a_nums != lr_nums and not (a_nums and lr_nums and (a_nums <= lr_nums or lr_nums <= a_nums) and jacc >= 0.72):
                continue
            if jacc >= 0.65 or (len(inter) >= 2 and len(inter) / min(len(a_toks), len(lr_toks)) >= 0.85):
                best.append((jacc, r))

        if best:
            matched_urls.add(av["url"])
            best.sort(key=lambda x: x[0], reverse=True)
            top = best[0][0]
            for sc, r in best:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and av["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, av)

    updates = []
    skipped_higher = 0
    for lr_id, (sc, r, av) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = av["price_ars"]
        if old_price > 0 and new_price >= old_price - 500:
            skipped_higher += 1
            continue
        upd = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "category": av["category"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "pyg": av["price_pyg"],
            "diff_ars": new_price - old_price,
        }
        if not r.get("image_url") and av["image_url"]:
            upd["image_url"] = av["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = av["description"]
        updates.append(upd)

    inserts = []
    seen_new_keys = set()
    # Ordenar por precio más barato primero para que si Avenida trae el mismo modelo de 2 orígenes (BRZ y THAI), entre el más barato
    for av in sorted(av_items, key=lambda x: x["price_ars"]):
        if av["url"] in matched_urls:
            continue
        slug = slugify(f"{av['brand']}-{av['model']}-{av['size']}")
        if not slug or slug in existing_slugs:
            continue
        fam = canonical_family(av["brand"], av["model"]) or av["model"].lower()
        rf_flag = bool(RUNFLAT_RE.search(f"{av['model']} {av['size']}"))
        c_flag = bool(CARGO_C_RE.search(f"{av['model']} {av['size']}"))
        dedup_key = (norm_brand(av["brand"]), norm_size(av["size"]), fam, rf_flag, c_flag)
        if dedup_key in seen_new_keys:
            continue
        seen_new_keys.add(dedup_key)
        existing_slugs.add(slug)

        inserts.append({
            "brand": av["brand"],
            "model": av["model"],
            "size": av["size"],
            "category": av["category"],
            "categories": av["categories"],
            "price_ars": av["price_ars"],
            "stock": av["stock"],
            "image_url": av["image_url"],
            "description": av["description"],
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
        })

    updates.sort(key=lambda x: x["diff_ars"])
    ins_cats = dict(Counter(x["category"] for x in inserts))
    ins_brands = dict(Counter(x["brand"] for x in inserts))
    ins_no_img = sum(1 for x in inserts if not x["image_url"])

    print(f"      Coincidencias totales: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio (Avenida más barato): {len(updates)}")
    print(f"        - Respetadas sin tocar (Le Radial ya era más barato): {skipped_higher}")
    print(f"      Modelos NUEVOS para importar: {len(inserts)} (con foto: {len(inserts) - ins_no_img} | sin foto: {ins_no_img})")
    print(f"        - Por marca: {ins_brands}")
    print(f"        - Por categoría: {ins_cats}")

    print("\n      TOP 15 BAJADAS CON AVENIDA:")
    for u in updates[:15]:
        print(f"        {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (₲{u['pyg']:,}) | Dif: ${u['diff_ars']:,}")

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = "avenida-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "avenida.com.py",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_pyg": PYG_PER_ARS,
        "summary": {
            "avenida_total": len(av_items),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
            "inserts_count": len(inserts),
            "inserts_by_brand": ins_brands,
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
    sync_path = out_dir / "avenida-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261206030000_sync_avenida_catalog.sql"
    lines = [
        f"-- Sincronización Avenida PY (Dunlop/Falken/Sumitomo | 1 ARS = {PYG_PER_ARS} PYG) | Updates: {len(updates)} | Inserts: {len(inserts)}",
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
    raw_cache = ROOT / "scripts" / "avenida_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/3] Re-normalizando caché local {raw_cache}...")
        raw_list = json.loads(raw_cache.read_text(encoding="utf-8"))
        av = [x for x in (normalize_avenida_item(r) for r in raw_list) if x]
        print(f"      Total válidas normalizadas: {len(av)} | Marcas: {dict(Counter(x['brand'] for x in av))}")
    else:
        av = fetch_all_avenida()
        raw_cache.write_text(json.dumps(av, ensure_ascii=False), encoding="utf-8")
    lr = fetch_all_leradial()
    match_and_build(av, lr)
    print("\n¡Listo!")
