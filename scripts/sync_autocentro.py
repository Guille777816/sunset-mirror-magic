#!/usr/bin/env python3
"""
Descarga el catálogo en stock de Auto Centro Paraguay (https://autocentro.com.py/tienda/)
— precios en PYG, fotos reales WebP/JPG, 0% XBRI/Sunset/motos.

Fórmula Le Radial (1 ARS = 5 PYG):
  - Autos:               (PYG / 5 +  75.000) / 0.85 -> Precio Lista
  - Camionetas / SUV:    (PYG / 5 +  85.000) / 0.85 -> Precio Lista
  - Camiones:            (PYG / 5 + 100.000) / 0.85 -> Precio Lista
  - Agrícola/Industrial: (PYG / 5 + 170.000) / 0.85 -> Precio Lista
"""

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
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36",
    "Accept": "application/json",
    "Connection": "close",
}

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
NON_TIRE_RE = re.compile(r"\b(moto|motocicleta|scooter|bicicleta|bici|camara|cámara|protector|valvula|válvula|llanta|bateria|batería|aceite)\b", re.I)
RUNFLAT_RE = re.compile(r"\b(run\s*-?\s*flat|rft|ssr|zp|rof|emt|hrs|dsst|moe)\b", re.I)
CARGO_C_RE = re.compile(r"R\s*\d{2}(?:\.\d)?C\b", re.I)

KNOWN_BRANDS = {
    "GT RADIAL": "GT RADIAL",
    "BRIDGESTONE": "BRIDGESTONE",
    "PIRELLI": "PIRELLI",
    "HANKOOK": "HANKOOK",
    "DUNLOP": "DUNLOP",
    "DURATURN": "DURATURN",
    "DURABLE": "DURABLE",
    "BILLSTONE": "BILLSTONE",
    "TORNEL": "TORNEL",
    "ROADX": "ROADX",
    "HYFLY": "HIFLY",
    "HIFLY": "HIFLY",
}

NOISE_TOKENS = {
    "xl", "mo", "ao", "owl", "wl", "tl", "tt", "lt", "c", "pr", "p", "cubierta",
    "cubiertas", "neumatico", "neumaticos", "letras", "blancas", "rf", "extra", "load",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn")


def norm_brand(b: str) -> str:
    return re.sub(r"[^a-z0-9]", "", strip_accents(b or "").lower())


def norm_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = raw.replace(",", ".").replace("–", "-").replace("—", "-")
    raw = re.sub(r"\bLT\s*", "", raw)
    m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})\s*[ZVP]?R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}/{m.group(2)}R{m.group(3)}"
    m = re.search(r"(\d{2})\s*X\s*(\d{1,2}(?:\.\d{1,2})?)\s*R\s*(\d{2})", raw)
    if m:
        w = m.group(2).rstrip("0").rstrip(".") if "." in m.group(2) else m.group(2)
        return f"{m.group(1)}X{w}R{m.group(3)}"
    m = re.search(r"(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}R{m.group(2)}"
    m = re.search(r"(\d{1,2}(?:\.\d{1,2})?)\s*-\s*(\d{1,2}(?:\.\d)?)", raw)
    if m:
        return f"{m.group(1)}-{m.group(2)}"
    return re.sub(r"\s+", "", raw)


def clean_display_size(s: str) -> str:
    raw = strip_accents(s or "").upper().strip()
    raw = re.sub(r"\s+R\s*", "R", raw)
    raw = re.sub(r"R\s+(\d)", r"R\1", raw)
    return re.sub(r"\s+", "", raw)


def model_tokens(model: str, brand: str = "") -> set[str]:
    s = strip_accents(model or "").lower()
    b = strip_accents(brand or "").lower().strip()
    if b and s.startswith(b):
        s = s[len(b):]
    s = re.sub(r"\b\d{3}\s*/\s*\d{2,3}\s*[zvp]?r\s*\d{2}(?:\.\d)?[a-z]*\b", " ", s)
    s = re.sub(r"\b\d{2,3}(?:/\d{2,3})?\s*\(?[a-z]{1,2}\)?\b", " ", s)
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
    parsed = urllib.parse.urlsplit(u)
    safe_path = urllib.parse.quote(urllib.parse.unquote(parsed.path), safe="/:@!$&'()*+,;=-._~")
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, safe_path, parsed.query, parsed.fragment))


def classify_category(title: str, model: str, size: str) -> tuple[str, list[str]]:
    text = strip_accents(f"{title} {model} {size}").upper()
    ns = norm_size(size)
    rim_m = re.search(r"R(\d{2}(?:\.\d)?)", ns)
    rim = float(rim_m.group(1)) if rim_m else 0.0
    wm = re.match(r"(\d{3})/(\d{2,3})R", ns)
    width = int(wm.group(1)) if wm else 0

    if re.search(r"\b(ANTEO|7\.50-16|7\.00-15|6\.50R15)\b", text) or re.search(r"\b(7\.50-16|7\.00-15|6\.50R15)\b", ns):
        return "camiones", ["camiones"]
    if re.search(r"\b(CARGA|AT\b|A/T|R1[23456]C)\b", text) or re.search(r"R1[23456]C\b", size.upper()) or re.search(r"\b235/75R15\b", ns):
        return "camionetas", ["camionetas", "suv"]
    if re.search(r"\b(SCORPION|HT\b|H/T)\b", text) or (width >= 215 and rim >= 16 and not re.search(r"205/55|195/65", ns)):
        if re.search(r"\b(265/65R17|265/50R20|255/50R19|225/65R17|225/60R17|215/60R17|215/65R16)\b", ns):
            return "suv", ["suv"]
    return "autos", ["autos"]


def calc_price_ars(price_pyg: int, category: str) -> int:
    base_ars = price_pyg / PYG_PER_ARS
    surcharge = SURCHARGE_BY_CAT.get(category, 75000)
    target_transfer = base_ars + surcharge
    return int(round((target_transfer / 0.85) / 100.0) * 100)


def fetch_autocentro() -> list[dict]:
    print("[1/3] Descargando catálogo en stock de https://autocentro.com.py/tienda/ ...")
    req = urllib.request.Request("https://autocentro.com.py/wp-json/wc/store/v1/products?per_page=100&page=1", headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        raw = json.loads(r.read().decode("utf-8"))

    results = []
    skipped_oos = 0
    for p in raw:
        if not p.get("is_in_stock"):
            skipped_oos += 1
            continue
        price_pyg = int((p.get("prices") or {}).get("price") or 0)
        if price_pyg <= 50000:
            continue

        name = html_lib.unescape(p.get("name") or "").strip()
        name = re.sub(r"\s+", " ", name)
        if BLOCKED_RE.search(name) or NON_TIRE_RE.search(name):
            continue

        # Omitir las 2 Dunlop genéricas sin modelo porque Avenida tiene Dunlop oficiales con modelo exacto ~20% más baratas
        if re.search(r"\bDUNLOP\b", name, re.I) and not re.search(r"\b(PT5|AT5|MAX|DZ102|FM800|TOURING)\b", name, re.I):
            continue

        brand = ""
        up = strip_accents(name).upper()
        matched_alias = ""
        for alias in sorted(KNOWN_BRANDS.keys(), key=len, reverse=True):
            if re.search(rf"\b{re.escape(alias)}\b", up):
                brand = KNOWN_BRANDS[alias]
                matched_alias = alias
                break
        if not brand or BLOCKED_RE.search(brand):
            continue

        m_sz = re.search(
            r"\b\d{2,3}/\d{2,3}\s*R\s*\d{2}(?:\.\d)?C?\b"
            r"|\b\d{1,3}(?:\.\d{1,2})?\s*R\s*\d{2}(?:\.\d)?C?\b"
            r"|\b\d{1,2}\.\d{2}\s*-\s*\d{2}\b",
            name,
            re.I,
        )
        if not m_sz:
            continue
        size = clean_display_size(m_sz.group(0))

        tmp = re.sub(r"^CUBIERTA\s+", "", name, flags=re.I)
        tmp = re.sub(re.escape(m_sz.group(0)), "", tmp, count=1, flags=re.I)
        tmp = re.sub(rf"\b{re.escape(matched_alias)}\b", "", tmp, count=1, flags=re.I)
        model = re.sub(r"\s+", " ", tmp).strip(" -/.")

        # Si el nombre del archivo de imagen revela el modelo real (ej: DURATURN-MOZZO), aprovecharlo
        img_url = encode_image_url(p["images"][0]["src"]) if p.get("images") else None
        if not model:
            if img_url and "MOZZO" in img_url.upper():
                model = "Mozzo"
            elif brand == "PIRELLI":
                model = "Cinturato P1"
            elif brand == "HANKOOK":
                model = "Kinergy"
            elif brand == "GT RADIAL":
                model = "Champiro"
            elif brand in ("TORNEL", "ROADX"):
                model = "Carga"
            else:
                model = "Touring"
        else:
            model = model.title()
            model = re.sub(r"\bAt\b", "A/T", model)
            model = re.sub(r"\bHt\b", "H/T", model)

        cat, cats = classify_category(name, model, size)
        price_ars = calc_price_ars(price_pyg, cat)

        cat_label = {
            "autos": "auto",
            "camionetas": "camioneta y utilitario",
            "suv": "SUV y camioneta",
            "camiones": "camión liviano y transporte",
        }.get(cat, "vehículo")

        desc = (
            f"Neumático {brand.title()} {model} medida {size}, ideal para {cat_label}. "
            f"Excelente agarre, durabilidad y relación precio-calidad. "
            f"Disponible en Le Radial con 15% OFF por transferencia, 6 cuotas fijas y envíos a todo el país."
        )

        results.append({
            "url": p.get("permalink"),
            "title": name,
            "brand": brand,
            "model": model,
            "size": size,
            "category": cat,
            "categories": cats,
            "price_pyg": price_pyg,
            "price_ars": price_ars,
            "stock": 10,
            "image_url": img_url,
            "description": desc,
        })

    print(f"      Total Auto Centro: {len(raw)} | En stock válidas: {len(results)} | Agotadas omitidas: {skipped_oos}")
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


def match_and_build(ac_items: list[dict], lr_rows: list[dict]):
    print("[3/3] Cruzando Auto Centro PY vs Le Radial...")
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

    matched_lr_best: dict[str, tuple[float, dict, dict]] = {}
    matched_urls = set()

    for ac in ac_items:
        cand_slug = slugify(f"{ac['brand']}-{ac['model']}-{ac['size']}")
        if cand_slug in lr_by_slug:
            r_ex = lr_by_slug[cand_slug]
            matched_urls.add(ac["url"])
            matched_lr_best[r_ex["id"]] = (1.0, r_ex, ac)
            continue

        nb = norm_brand(ac["brand"])
        ns = norm_size(ac["size"])
        candidates = lr_index.get((nb, ns), [])
        if not candidates:
            continue

        a_toks = model_tokens(ac["model"], ac["brand"])
        a_rf = bool(RUNFLAT_RE.search(f"{ac['model']} {ac['size']}"))
        a_cargo_c = bool(CARGO_C_RE.search(f"{ac['model']} {ac['size']}"))

        # No cruzar modelos genéricos ("Touring", "Carga") contra modelos específicos de Le Radial
        if ac["model"] in ("Touring", "Carga"):
            continue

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
            if jacc >= 0.60 or (len(inter) >= 2 and len(inter) / min(len(a_toks), len(lr_toks)) >= 0.85):
                best.append((jacc, r))

        if best:
            matched_urls.add(ac["url"])
            best.sort(key=lambda x: x[0], reverse=True)
            top = best[0][0]
            for sc, r in best:
                if sc < top - 0.15:
                    continue
                prev = matched_lr_best.get(r["id"])
                if prev is None or sc > prev[0] or (sc == prev[0] and ac["price_ars"] < prev[2]["price_ars"]):
                    matched_lr_best[r["id"]] = (sc, r, ac)

    updates = []
    skipped_higher = 0
    for lr_id, (sc, r, ac) in matched_lr_best.items():
        old_price = round(float(r.get("price_ars") or 0))
        new_price = ac["price_ars"]
        if old_price > 0 and new_price >= old_price - 500:
            skipped_higher += 1
            continue
        upd = {
            "id": lr_id,
            "brand": r["brand"],
            "model": r["model"],
            "size": r["size"],
            "old_price_ars": old_price,
            "price_ars": new_price,
            "pyg": ac["price_pyg"],
            "diff_ars": new_price - old_price,
        }
        if not r.get("image_url") and ac["image_url"]:
            upd["image_url"] = ac["image_url"]
        if not r.get("description") or len(str(r.get("description") or "").strip()) < 35:
            upd["description"] = ac["description"]
        updates.append(upd)

    inserts = []
    for ac in ac_items:
        if ac["url"] in matched_urls:
            continue
        slug = slugify(f"{ac['brand']}-{ac['model']}-{ac['size']}")
        if not slug or slug in existing_slugs:
            continue
        existing_slugs.add(slug)
        inserts.append({
            "brand": ac["brand"],
            "model": ac["model"],
            "size": ac["size"],
            "category": ac["category"],
            "categories": ac["categories"],
            "price_ars": ac["price_ars"],
            "stock": ac["stock"],
            "image_url": ac["image_url"],
            "description": ac["description"],
            "is_active": True,
            "is_featured": False,
            "free_shipping": False,
            "slug": slug,
        })

    updates.sort(key=lambda x: x["diff_ars"])
    print(f"      Coincidencias totales: {len(matched_lr_best)} | Bajadas: {len(updates)} | Respetadas: {skipped_higher}")
    print(f"      Modelos NUEVOS: {len(inserts)} | Por categoría: {dict(Counter(x['category'] for x in inserts))}")
    for u in updates:
        print(f"        BAJADA: {u['brand']} {u['model']} ({u['size']}): ${u['old_price_ars']:,} -> ${u['price_ars']:,} (₲{u['pyg']:,}) | Dif: ${u['diff_ars']:,}")
    for ins in inserts:
        print(f"        NUEVA : {ins['brand']:11s} | {ins['model']:22s} | {ins['size']:11s} | {ins['category']:10s} | ${ins['price_ars']:,} lista / ${round(ins['price_ars']*0.85):,} transf")

    out_dir = ROOT / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": "autocentro-" + time.strftime("%Y%m%d-%H%M"),
        "source": "autocentro.com.py",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "rate_pyg": PYG_PER_ARS,
        "summary": {
            "total_source": len(ac_items),
            "matched_total": len(matched_lr_best),
            "updates_count": len(updates),
            "skipped_higher_count": skipped_higher,
            "inserts_count": len(inserts),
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
            for u in updates
        ],
        "updates": [
            {k: v for k, v in u.items() if k in ("id", "price_ars", "image_url", "description")}
            for u in updates
        ],
        "inserts": inserts,
    }
    sync_path = out_dir / "autocentro-sync.json"
    sync_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"\n      -> {sync_path} ({sync_path.stat().st_size / 1024:.1f} KB)")

    def sql_str(v):
        if v is None:
            return "NULL"
        return "'" + str(v).replace("'", "''") + "'"

    mig_path = ROOT / "supabase" / "migrations" / "20261206050000_sync_autocentro_catalog.sql"
    lines = [
        f"-- Sincronización Auto Centro PY (1 ARS = {PYG_PER_ARS} PYG) | Updates: {len(updates)} | Inserts: {len(inserts)}",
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
    ac = fetch_autocentro()
    lr = fetch_all_leradial()
    match_and_build(ac, lr)
    print("\n¡Listo!")
