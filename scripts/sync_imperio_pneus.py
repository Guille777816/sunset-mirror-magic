#!/usr/bin/env python3
"""
Descarga y sincroniza el catálogo completo de Império Pneus PY (https://imperiopneus.com):
  - API pública: https://adm.imperiopneus.com/api/products
  - Solo productos con stock real (> 0) y precio USD > 0.
  - Excluye estrictamente: XBRI, Sunset, motos, cuatriciclos (ATV/UTV), bicicletas, cámaras, protectores y accesorios.
  - Para productos NUEVOS exige foto real (image_is_placeholder == False).
  - Cotización solicitada: 1 USD = 1.790 ARS.

Fórmula Le Radial — Opción 1 (margen limpio en Transferencia -15%):
  - Autos:               (USD * 1.790 +  75.000) / 0.85 -> Precio Lista
  - Camionetas / SUV:    (USD * 1.790 +  85.000) / 0.85 -> Precio Lista
  - Camiones:            (USD * 1.790 + 100.000) / 0.85 -> Precio Lista
  - Agrícola/Industrial: (USD * 1.790 + 170.000) / 0.85 -> Precio Lista

Regla de cruce contra Le Radial:
  - Importa todas las cubiertas nuevas con foto real y descripción limpia en español.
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

IMPERIO_API_BASE = "https://adm.imperiopneus.com/api"
IMPERIO_API_KEY = "wXKguj9iWPO+EEVwvUnsDvcvC4V27ibGp2iNhL0xwgQ="
IMPERIO_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36",
    "Accept": "application/json",
    "X-API-Key": IMPERIO_API_KEY,
    "Origin": "https://imperiopneus.com",
    "Referer": "https://imperiopneus.com/",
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

BLOCKED_RE = re.compile(r"\b(xbri|sunset)\b", re.I)
NON_TIRE_RE = re.compile(
    r"\b(moto|motocicleta|scooter|quadriciclo|quadricilo|cuatriciclo|atv|utv|bicicleta|bici|"
    r"camara|cámara|camera|protetor|protector|valvula|válvula|llanta|roda|aro\s+de\s+ferro|"
    r"bateria|batería|aceite|filtro|servicio|alineacion|balanceo|m/c|mc\b)\b",
    re.I,
)
MOTO_MODEL_RE = re.compile(
    r"\b(rinaldi|levorin|metzeler|vipal|technic|yuanxing|cordial|kontrol|"
    r"gpr300|gpr\s*300|mixtour|battlax|diablo|angel\s*(gt|ct|st)|mt\s*60|mt\s*90|supercorsa|"
    r"sportmax|roadsmart|trailmax|pilot\s*road|pilot\s*street|city\s*grip|city\s*extra|anakee|"
    r"karoo|tourance|scorpion\s*trail|scorpion\s*rally|scorpion\s*mx|kenda\s*k\d|duro\s*hf|"
    r"shinko|heidenau|mitas\s*e-|trelleborg\s*moto|enduro|motocross|cross\s*pro|ss48|r34|rw33|wh21|rt36|pd29|hb37)\b",
    re.I,
)
MOTO_BRANDS = {
    "RINALDI", "LEVORIN", "METZELER", "VIPAL", "TECHNIC", "IRA", "YUANXING",
    "CORDIAL", "KONTROL", "SHINKO", "HEIDENAU", "TIMSUN", "MAGGION",
}
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)

BRAND_FIX = {
    "COOPER TIRES USA": "COOPER",
    "COOPER TIRES": "COOPER",
    "COOPER": "COOPER",
    "MINNEL": "MINNELL",
    "MINNELL": "MINNELL",
    "FRZTRAC": "FAZTRAC",
    "FAZTRAC": "FAZTRAC",
    "FORTUNER": "FORTUNE",
    "FORTUNE": "FORTUNE",
    "ZEXTOU": "ZEXTOUR",
    "ZEXTOUR": "ZEXTOUR",
    "HICIY": "HIFLY",
    "HIFLY": "HIFLY",
    "THREE-A": "THREE-A",
    "ROYAL BLACK": "ROYALBLACK",
    "ROYALBLACK": "ROYALBLACK",
    "ROAD CRUZA": "ROADCRUZA",
    "ROADCRUZA": "ROADCRUZA",
    "SUN FULL": "SUNFULL",
    "SUNFULL": "SUNFULL",
    "GT RADIAL": "GT RADIAL",
    "BF GOODRICH": "BFGOODRICH",
    "BFGOODRICH": "BFGOODRICH",
    "BRIDGESTONE": "BRIDGESTONE",
    "FIRESTONE": "FIRESTONE",
    "PIRELLI": "PIRELLI",
    "MICHELIN": "MICHELIN",
    "CONTINENTAL": "CONTINENTAL",
    "GOODYEAR": "GOODYEAR",
    "DUNLOP": "DUNLOP",
    "FALKEN": "FALKEN",
    "YOKOHAMA": "YOKOHAMA",
    "TOYO": "TOYO",
    "HANKOOK": "HANKOOK",
    "KUMHO": "KUMHO",
    "NEXEN": "NEXEN",
    "SUMITOMO": "SUMITOMO",
    "GENERAL": "GENERAL",
    "MAXXIS": "MAXXIS",
    "LINGLONG": "LINGLONG",
    "WESTLAKE": "WESTLAKE",
    "GOODRIDE": "GOODRIDE",
    "CHAOYANG": "CHAOYANG",
    "TRIANGLE": "TRIANGLE",
    "SAILUN": "SAILUN",
    "LANDSAIL": "LANDSAIL",
    "LANVIGATOR": "LANVIGATOR",
    "DURABLE": "DURABLE",
    "KUNLUN": "KUNLUN",
    "GRANDSTONE": "GRANDSTONE",
    "ROADWING": "ROADWING",
    "ADERENZA": "ADERENZA",
    "EVERGREEN": "EVERGREEN",
    "NEUPAR": "NEUPAR",
    "DURATURN": "DURATURN",
    "WANDA": "WANDA",
    "WOKIPRO": "WOKIPRO",
    "GRIPMAX": "GRIPMAX",
    "FIREMAX": "FIREMAX",
    "MAZZINI": "MAZZINI",
    "CHARMHOO": "CHARMHOO",
    "VINMAX": "VINMAX",
    "APTANY": "APTANY",
    "CHENGSHAN": "CHENGSHAN",
    "HABILEAD": "HABILEAD",
    "TRANSMATE": "TRANSMATE",
    "WINDFORCE": "WINDFORCE",
    "COMFORSER": "COMFORSER",
    "DOUBLESTAR": "DOUBLESTAR",
    "KAPSEN": "KAPSEN",
    "APLUS": "APLUS",
    "AOTELI": "AOTELI",
    "AUSTONE": "AUSTONE",
    "ROVELO": "ROVELO",
    "AUTOGREEN": "AUTOGREEN",
    "TRACMAX": "TRACMAX",
    "JOYROAD": "JOYROAD",
    "JINYU": "JINYU",
    "ROCKSTONE": "ROCKSTONE",
    "WANLI": "WANLI",
    "AGATE": "AGATE",
    "FARROAD": "FARROAD",
    "ONYX": "ONYX",
    "CACHLAND": "CACHLAND",
    "OVATION": "OVATION",
    "DOUBLE COIN": "DOUBLE COIN",
    "AEOLUS": "AEOLUS",
    "ADVANCE": "ADVANCE",
    "ARMOUR": "ARMOUR",
    "BKT": "BKT",
    "CEAT": "CEAT",
    "FATE": "FATE",
    "CST": "CST",
    "PROMETEON": "PROMETEON",
    "MARRIS": "MARRIS",
    "ARDENT": "ARDENT",
    "WYNSTAR": "WYNSTAR",
    "SEIBERLING": "SEIBERLING",
    "KELLY": "KELLY",
    "UNIROYAL": "UNIROYAL",
    "KLEBER": "KLEBER",
    "LAUFENN": "LAUFENN",
    "TORNEL": "TORNEL",
    "EUZKADI": "EUZKADI",
    "SENTURY": "SENTURY",
    "DELINTE": "DELINTE",
    "FULLRUN": "FULLRUN",
    "MIRAGE": "MIRAGE",
    "GRENLANDER": "GRENLANDER",
    "COMPASAL": "COMPASAL",
    "HAIDA": "HAIDA",
    "MILEKING": "MILEKING",
    "ANTARES": "ANTARES",
    "BLACKLION": "BLACKLION",
    "BOTO": "BOTO",
    "CONSTANCY": "CONSTANCY",
    "CROSSWIND": "CROSSWIND",
    "GOLDWAY": "GOLDWAY",
    "HEADWAY": "HEADWAY",
    "HILO": "HILO",
    "ILINK": "ILINK",
    "JILUTONG": "JILUTONG",
    "KINGRUN": "KINGRUN",
    "LEAO": "LEAO",
    "LONGMARCH": "LONGMARCH",
    "LUXXAN": "LUXXAN",
    "NANKANG": "NANKANG",
    "NITTO": "NITTO",
    "OPALS": "OPALS",
    "PACE": "PACE",
    "PETLAS": "PETLAS",
    "POWERTRAK": "POWERTRAK",
    "PRINX": "PRINX",
    "RADAR": "RADAR",
    "RAPID": "RAPID",
    "ROADSTONE": "ROADSTONE",
    "ROADX": "ROADX",
    "ROTALLA": "ROTALLA",
    "SONAR": "SONAR",
    "STARFIRE": "STARFIRE",
    "SUNWIDE": "SUNWIDE",
    "SUPERIA": "SUPERIA",
    "TAURUS": "TAURUS",
    "TIGAR": "TIGAR",
    "TOURADOR": "TOURADOR",
    "VIKING": "VIKING",
    "VREDESTEIN": "VREDESTEIN",
    "WINRUN": "WINRUN",
    "ZEETEX": "ZEETEX",
    "BARUM": "BARUM",
    "MATADOR": "MATADOR",
    "SAVA": "SAVA",
    "DEBICA": "DEBICA",
    "FULDA": "FULDA",
    "KORMORAN": "KORMORAN",
    "RIKEN": "RIKEN",
    "SEMPERIT": "SEMPERIT",
    "GTR": "GT RADIAL",
}

GENERIC_MODEL_TOKENS = {
    "NEUMATICO", "CUBIERTA", "PNEU", "LLANTA", "TUBELESS", "TL", "TT", "XL",
    "EXTRA", "LOAD", "REINFORCED", "RF", "LT", "PR", "TELAS", "LONAS",
    "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P", "Q",
    "R", "S", "T", "U", "V", "W", "Y", "Z", "ZR", "OWL", "RWL", "BSW",
    "BLT", "MFS", "FR", "MO", "MO1", "MOE", "AO", "NO", "N0", "N1", "N2",
    "BMW", "STAR", "JLR", "VOL", "MERCEDES", "AUDI", "PORSCHE", "FERRARI",
    "K1", "K2", "B1", "E1", "T0", "T1", "S1", "M+S", "MS", "3PMSF", "SET",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def slugify(s: str) -> str:
    s = strip_accents(s).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return re.sub(r"-{2,}", "-", s)


def norm_brand(b: str) -> str:
    up = strip_accents(b or "").upper().strip()
    up = re.sub(r"\s+", " ", up)
    return BRAND_FIX.get(up, up)


def clean_display_size(raw: str) -> str:
    s = raw.upper().strip()
    s = re.sub(r"\s+", "", s)
    s = s.replace("ZR", "R")
    # Normalizar 750R16 -> 7.50R16, 750-16 -> 7.50-16, 825R16 -> 8.25R16, 900R20 -> 9.00R20
    s = re.sub(r"^750([R\-X])(\d{2})", r"7.50\1\2", s)
    s = re.sub(r"^825([R\-X])(\d{2})", r"8.25\1\2", s)
    s = re.sub(r"^900([R\-X])(\d{2})", r"9.00\1\2", s)
    s = re.sub(r"^1000([R\-X])(\d{2})", r"10.00\1\2", s)
    s = re.sub(r"^1100([R\-X])(\d{2})", r"11.00\1\2", s)
    s = re.sub(r"^1200([R\-X])(\d{2})", r"12.00\1\2", s)
    s = re.sub(r"^LT", "", s)
    s = re.sub(r"LT$", "", s)
    return s


def norm_size(sz: str) -> str:
    s = strip_accents(sz or "").upper().strip()
    s = re.sub(r"\s+", "", s)
    s = s.replace("ZR", "R").replace("PR", "")
    s = re.sub(r"^LT", "", s)
    s = re.sub(r"LT$", "", s)
    # Normalizar 7.50R16 == 750R16
    s = re.sub(r"^7\.50([R\-X])", r"750\1", s)
    s = re.sub(r"^8\.25([R\-X])", r"825\1", s)
    s = re.sub(r"^9\.00([R\-X])", r"900\1", s)
    s = re.sub(r"^10\.00([R\-X])", r"1000\1", s)
    s = re.sub(r"^11\.00([R\-X])", r"1100\1", s)
    s = re.sub(r"^12\.00([R\-X])", r"1200\1", s)
    return s


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").upper()
    nb = norm_brand(brand)
    if nb:
        s = re.sub(rf"\b{re.escape(nb)}\b", " ", s)
    # Quitar índices de carga/velocidad tipo 95Y, 112/109S, 122/118L
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?[A-Z]{1,2}\b", " ", s)
    s = re.sub(r"\b\d{1,2}PR\b", " ", s)
    toks = re.findall(r"[A-Z0-9]+", s)
    return {t for t in toks if (len(t) >= 2 or t.isdigit()) and t not in GENERIC_MODEL_TOKENS}


def is_moto_size(size: str, name: str) -> bool:
    s = size.upper()
    # Medidas métricas de moto (ancho <= 140)
    m = re.match(r"^(\d{2,3})/(\d{2,3})[R\-](\d{2})$", s)
    if m:
        w, aspect, rim = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if w <= 140:
            return True
        # Moto deportiva/trail trasera: 150-200 en aro 17/18/19 con índice de carga moto (<= 80)
        lm = re.search(r"\b(\d{2,3})\s*[VWHZSRMNPJ]\b", name.upper())
        if lm and int(lm.group(1)) <= 78 and rim >= 16:
            return True
    # Medidas diagonales de moto tipo 2.75-18, 3.00-18, 4.10-18, 3.50-10
    if re.match(r"^[234]\.\d{2}\-\d{2}$", s):
        return True
    # Medidas ATV tipo 25X8-12, 25X10-12, 22X11-10
    if re.match(r"^\d{2}X\d{1,2}(?:\.\d)?\-\d{1,2}$", s):
        return True
    return False


def classify_category(name: str, model: str, size: str) -> tuple[str, list[str]]:
    text = f"{name} {model} {size}".upper()
    s = size.upper()

    # Agrícola
    if (
        re.search(r"\b(F-?2|R-?1|R-?2|R-?4|I-?1|TRATOR|TRACTOR|AGRICOL|IMPLEMENT|3\s*GUIAS|GUIA)\b", text)
        or re.search(r"R(24|26|28|30|32|34|36|38|42)\b", s)
        or re.search(r"-(24|26|28|30|32|34|36|38)\b", s)
    ):
        return "agricolas", ["agricolas"]

    # Industrial / Vial / Autoelevador
    if re.search(r"\b(EMPILHADEIRA|AUTOELEVADOR|FORKLIFT|SKID|RETRO|PALA|OTR|INDUSTRIAL|COMPACTAD|L-?3|E-?3|G-?2)\b", text):
        return "industriales", ["industriales"]

    # Camiones / Transporte pesado
    if (
        re.search(r"R(17\.5|19\.5|22\.5|24\.5)\b", s)
        or re.search(r"^(7\.50|8\.25|9\.00|10\.00|11\.00|12\.00|275/80|295/80|315/80|385/65)", s)
        or re.search(r"\b(14PR|16PR|18PR|20PR|TBR|TRUCK|CAMION|CARRETA|DIRECIONAL|TRACAO|TRACCION)\b", text)
    ):
        return "camiones", ["camiones"]

    # Extraer dimensiones métricas
    width, aspect, rim = 0, 0, 0
    m = re.match(r"^(\d{3})/(\d{2,3})R(\d{2})", s)
    if m:
        width, aspect, rim = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m2 = re.match(r"^(\d{2})X(\d{1,2}(?:\.\d)?)R(\d{2})", s)
        if m2:
            return "camionetas", ["camionetas", "suv"]

    # Camionetas / Utilitarios / Off-road (A/T, M/T, R/T, Carga C, LT, 8PR/10PR)
    if (
        CARGO_C_RE.search(s)
        or re.search(r"\b(LT|8PR|10PR|12PR|A/T|AT\b|AT3|AT4|AT5|ATR|M/T|MT\b|R/T|MUD|ALL\s*TERRAIN|TERRAIN|CARGO|AGILIS|VANCO|VAN|CHRONO|DUELER|SCORPION\s*ATR|OPEN\s*COUNTRY\s*A|WILDPEAK|GRABBER|DISCOVERER|TRAIL\s*TERRAIN)\b", text)
        or (width >= 245 and aspect >= 65 and rim in (15, 16, 17, 18))
        or (width >= 265 and aspect >= 60 and rim in (16, 17, 18, 20))
    ):
        return "camionetas", ["camionetas", "suv"]

    # SUV
    if (
        re.search(r"\b(H/T|HT\b|SUV|CROSSOVER|ALENZA|SCORPION\s*VERDE|SCORPION\s*ZERO|SCORPION\s*MS|LATITUDE|PILOT\s*SPORT\s*4\s*SUV|GRANDTREK|PT5|PT3|CRUGEN|PROXES\s*ST|DYNAPRO)\b", text)
        or (width >= 225 and aspect >= 60 and rim >= 17)
        or (width >= 235 and aspect >= 50 and rim >= 18)
        or (width >= 255 and rim >= 19)
    ):
        return "suv", ["suv"]

    return "autos", ["autos"]


def calc_price_ars(price_usd: float, category: str) -> int:
    base_ars = price_usd * ARS_PER_USD
    surcharge = SURCHARGE_BY_CAT.get(category, 75000)
    target_transfer = base_ars + surcharge
    return int(round((target_transfer / 0.85) / 100.0) * 100)


def extract_brand(name: str, api_brand: str) -> str:
    b = strip_accents(api_brand or "").upper().strip()
    if b and b not in ("DIVERSAS", "OUTRAS", "GENERICA", "SEM MARCA", "NONE"):
        return BRAND_FIX.get(b, b)
    up = strip_accents(name).upper()
    for kb in sorted(BRAND_FIX.keys(), key=len, reverse=True):
        if re.search(rf"\b{re.escape(kb)}\b", up):
            return BRAND_FIX[kb]
    return ""


def clean_model_name(name: str, matched_size_raw: str, brand: str) -> str:
    # Limpiar nombres duplicados típicos de ERP de Império Pneus (ej: "750R16 16PR KUNLUN MIXTO N 16PR  MIXTO")
    tmp = re.sub(re.escape(matched_size_raw), " ", name, count=1, flags=re.I)
    # Quitar segunda repetición de la medida si existe
    tmp = re.sub(re.escape(matched_size_raw), " ", tmp, flags=re.I)
    for alias, canon in BRAND_FIX.items():
        if canon == brand:
            tmp = re.sub(rf"\b{re.escape(alias)}\b", " ", tmp, flags=re.I)
    tmp = re.sub(rf"\b{re.escape(brand)}\b", " ", tmp, flags=re.I)
    # Limpiar fragmentos rotos tipo "STONE14PR" o "ONG" sobrante de LINGLONG cortado
    tmp = re.sub(r"\bSTONE(\d+PR)\b", r"\1", tmp, flags=re.I)
    tmp = re.sub(r"\b(ONG|ELLI|OP|ONE|TONE|STONE)\b$", "", tmp, flags=re.I)
    tmp = re.sub(r"\s+", " ", tmp).strip(" -/.|,;")

    # Eliminar duplicación de palabras consecutivas o bloques duplicados
    words = tmp.split()
    dedup_words = []
    seen_exact = set()
    for w in words:
        wu = w.upper()
        # Si ya aparece la misma palabra (o número repetido), evitar repetirla
        if wu in seen_exact and (len(wu) >= 2 or wu.isdigit()):
            continue
        # Descartar letra suelta sobrante tipo "N" pegada tras cortar marca
        if len(wu) == 1 and wu in ("N", "S", "E", "A", "P") and dedup_words:
            continue
        seen_exact.add(wu)
        dedup_words.append(w)

    model = " ".join(dedup_words).strip(" -/.|,;")
    if not model or len(model) < 2:
        model = "Touring"
    return model


def encode_image_url(url: str) -> str | None:
    if not url:
        return None
    u = url.strip()
    if not u.startswith("http"):
        return None
    p = urllib.parse.urlsplit(u)
    path = urllib.parse.quote(urllib.parse.unquote(p.path), safe="/-_.~")
    return urllib.parse.urlunsplit((p.scheme, p.netloc, path, p.query, p.fragment))


def fetch_imperio_api() -> list[dict]:
    print("[1/3] Descargando catálogo completo desde https://adm.imperiopneus.com/api/products ...")
    def get_page(page: int) -> dict:
        url = f"{IMPERIO_API_BASE}/products?page={page}&per_page=100"
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers=IMPERIO_HEADERS)
                with urllib.request.urlopen(req, timeout=20) as r:
                    return json.loads(r.read().decode("utf-8", "ignore"))
            except Exception:
                if attempt == 3:
                    raise
                time.sleep(1.5 * (attempt + 1))
        return {}

    first = get_page(1)
    last_page = int((first.get("meta") or {}).get("last_page") or 1)
    all_items = list(first.get("data") or [])
    for page in range(2, last_page + 1):
        res = get_page(page)
        all_items.extend(res.get("data") or [])
        if page % 10 == 0 or page == last_page:
            print(f"      Página {page}/{last_page} ({len(all_items)} items)")
    return all_items


def parse_imperio_items(raw_items: list[dict]) -> list[dict]:
    parsed = []
    stats = Counter()

    for p in raw_items:
        stock = int(p.get("stock") or 0)
        price_usd = float(p.get("price_usd") or 0)
        if not p.get("active") or stock <= 0 or price_usd < 15.0:
            stats["sin_stock_o_precio"] += 1
            continue

        name = html_lib.unescape(p.get("name") or p.get("system_name") or "").strip()
        name = re.sub(r"\s+", " ", name)
        cat_name = ((p.get("category") or {}).get("name") or "").strip()
        seg_obj = p.get("segment")
        seg_name = (seg_obj.get("name") if isinstance(seg_obj, dict) else str(seg_obj or "")).strip()
        api_brand = ((p.get("brand") or {}).get("name") or "").strip()
        slug_raw = (p.get("slug") or "").strip()

        full_check = f"{name} {api_brand} {cat_name} {seg_name} {slug_raw}"

        # 1) Bloqueo estricto XBRI / Sunset
        if BLOCKED_RE.search(full_check):
            stats["xbri_sunset_bloqueadas"] += 1
            continue

        # 2) Bloqueo estricto motos, cuatriciclos, cámaras, protectores, accesorios
        if NON_TIRE_RE.search(full_check) or MOTO_MODEL_RE.search(full_check):
            stats["motos_o_accesorios"] += 1
            continue

        brand = extract_brand(name, api_brand)
        if not brand or BLOCKED_RE.search(brand):
            stats["sin_marca_o_bloqueada"] += 1
            continue
        if brand in MOTO_BRANDS:
            stats["motos_o_accesorios"] += 1
            continue

        # 3) Extraer medida
        m_sz = re.search(
            r"\b(?:LT)?\d{2,3}/\d{2,3}\s*[ZVP]?R\s*\d{2}(?:\.\d)?C?(?:LT)?\b"
            r"|\b(?:LT)?\d{2}(?:\.\d)?\s*X\s*\d{1,2}(?:\.\d{1,2})?\s*R\s*\d{2}(?:LT)?\b"
            r"|\b(?:LT)?750\s*[R\-X]\s*16(?:LT)?\b"
            r"|\b(?:LT)?\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?(?:LT)?\b"
            r"|\b\d{1,2}(?:\.\d{1,2})?(?:L|X\d{1,2}(?:\.\d)?)?\s*-\s*\d{1,2}(?:\.\d)?\b"
            r"|\b\d{2,3}/\d{2,3}-\d{2}(?:\.\d)?\b",
            name,
            re.I,
        )
        if not m_sz:
            stats["sin_medida"] += 1
            continue

        size = clean_display_size(m_sz.group(0))
        if is_moto_size(size, name):
            stats["motos_o_accesorios"] += 1
            continue

        model = clean_model_name(name, m_sz.group(0), brand)
        cat, cats = classify_category(name, model, size)
        price_ars = calc_price_ars(price_usd, cat)

        has_real_img = bool(p.get("image") and not p.get("image_is_placeholder"))
        img_url = encode_image_url(p.get("image") or "") if has_real_img else None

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
            f"Disponible en Le Radial SRL con 15% OFF por transferencia, cuotas y envíos a todo el país."
        )

        parsed.append({
            "id_src": p.get("id"),
            "url": f"https://imperiopneus.com/producto/{slug_raw}" if slug_raw else f"https://imperiopneus.com/?p={p.get('id')}",
            "title": name,
            "brand": brand,
            "model": model,
            "size": size,
            "category": cat,
            "categories": cats,
            "price_usd": round(price_usd, 2),
            "price_ars": price_ars,
            "stock": min(stock, 50),
            "image_url": img_url,
            "has_real_img": has_real_img,
            "description": desc,
        })

    print(f"      Império Pneus válidas (con stock y sin XBRI/motos): {len(parsed)} | con foto real: {sum(1 for x in parsed if x['has_real_img'])}")
    print(f"      Descartadas: {dict(stats)}")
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
    print("[3/3] Cruzando Império Pneus PY (USD $1.790 · Opción 1) vs Le Radial...")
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

    # Deduplicar dentro de Império Pneus priorizando foto real y luego menor precio
    items_sorted = sorted(items, key=lambda x: (0 if x["has_real_img"] else 1, x["price_ars"]))
    deduped = []
    seen = []
    for it in items_sorted:
        nb = norm_brand(it["brand"])
        ns = norm_size(it["size"])
        toks = model_tokens(it["model"], it["brand"])
        rf = bool(RUNFLAT_RE.search(f"{it['model']} {it['size']}"))
        cc = bool(CARGO_C_RE.search(f"{it['model']} {it['size']}"))
        is_dup = False
        for prev in seen:
            if prev[0] == nb and prev[1] == ns and prev[3] == rf and prev[4] == cc:
                pt = prev[2]
                if not toks or not pt:
                    is_dup = True
                    break
                inter = toks & pt
                if inter and (len(inter) / len(toks | pt) >= 0.55 or toks <= pt or pt <= toks):
                    is_dup = True
                    break
        if not is_dup:
            seen.append((nb, ns, toks, rf, cc))
            deduped.append(it)

    print(f"      Catálogo deduplicado: {len(deduped)} cubiertas (desde {len(items)})")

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
    for lr_id, (_sc, r, it) in matched_lr_best.items():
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
        }
        if not r.get("image_url") and it["image_url"]:
            upd["image_url"] = it["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = it["description"]
        updates.append(upd)

    inserts = []
    skipped_no_img = 0
    for it in deduped:
        if it["url"] in matched_urls:
            continue
        if not it["has_real_img"] or not it["image_url"]:
            skipped_no_img += 1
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
            "_usd": it["price_usd"],
        })

    updates.sort(key=lambda x: x["diff_ars"])
    ins_cats = dict(Counter(x["category"] for x in inserts))
    ins_brands = Counter(x["brand"] for x in inserts).most_common(15)

    print(f"      Coincidencias totales: {len(matched_lr_best)}")
    print(f"        - Bajadas de precio: {len(updates)}")
    print(f"        - Respetadas sin tocar (Le Radial ya era más barato): {skipped_higher}")
    print(f"      Modelos NUEVOS con foto real para importar: {len(inserts)} (descartados sin foto: {skipped_no_img})")
    print(f"        - Por categoría: {ins_cats}")
    print(f"        - Top marcas nuevas: {dict(ins_brands)}")

    print("\n      CUBIERTAS 7.50R16 / 7.50-16 EN INSERTS/UPDATES:")
    for ins in inserts:
        if "7.50" in ins["size"] or "750" in ins["size"]:
            print(f"        [NEW] {ins['brand']} {ins['model']} ({ins['size']}) [{ins['category']}]: ${ins['price_ars']:,} lista / ${round(ins['price_ars']*0.85):,} transf (USD {ins['_usd']:.2f} · stk {ins['stock']})")
    for u in updates:
        if "7.50" in str(u["size"]) or "750" in str(u["size"]):
            print(f"        [UPD] {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,}")

    print("\n      TOP 10 BAJADAS:")
    for u in updates[:10]:
        print(f"        {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (USD {u['usd']:.2f}) | Dif: ${u['diff_ars']:,}")

    print("\n      TOP 10 NUEVAS MÁS ECONÓMICAS:")
    for ins in sorted(inserts, key=lambda x: x["price_ars"])[:10]:
        print(f"        {ins['brand']} {ins['model']} ({ins['size']}) [{ins['category']}]: ${ins['price_ars']:,} lista / ${round(ins['price_ars']*0.85):,} transf (USD {ins['_usd']:.2f} · stk {ins['stock']})")

    # Verificación de seguridad: 0 XBRI / Sunset / Motos
    for x in inserts:
        assert not BLOCKED_RE.search(f"{x['brand']} {x['model']} {x['slug']}"), f"LEAK XBRI: {x}"
        assert x["brand"] not in MOTO_BRANDS, f"LEAK MOTO BRAND: {x}"

    clean_inserts = [{k: v for k, v in ins.items() if not k.startswith("_")} for ins in inserts]

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    version = "imperio-pneus-1790-" + time.strftime("%Y%m%d-%H%M")
    payload = {
        "version": version,
        "source": "imperiopneus.com",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_ars_usd": ARS_PER_USD,
        "summary": {
            "chacomer_total": len(deduped),
            "total_source": len(deduped),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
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
    sync_path = out_dir / "imperio-pneus-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261211201500_sync_imperio_pneus.sql"
    lines = [
        f"-- Sincronización Império Pneus PY (1 USD = {ARS_PER_USD} ARS · Opción 1 por categoría · 0% XBRI/motos) | Updates: {len(updates)} | Inserts: {len(clean_inserts)}",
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
    raw_cache = ROOT / "scripts" / "imperio_pneus_raw.json"
    if "--use-cache" in sys.argv and raw_cache.exists():
        print(f"[1/3] Usando caché local {raw_cache}...")
        raw = json.loads(raw_cache.read_text(encoding="utf-8"))
    else:
        raw = fetch_imperio_api()
        raw_cache.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    items = parse_imperio_items(raw)
    lr = fetch_all_leradial()
    match_and_build(items, lr)
    print("\n¡Listo!")
