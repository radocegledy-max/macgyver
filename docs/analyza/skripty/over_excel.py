#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Overenie rozboru Excelu ROZPOCET_VZOR_opraveny.xlsx pre aplikáciu Rozpočet v2.

Skript prečíta opravený zošit dvakrát (vzorce aj uložené hodnoty), podľa
konfigurácie nižšie rozpozná v každom z 18 hárkov sekcie, hlavičky a položky,
z vzorcov odvodí režim ceny každej položky (inherit / own / fixed / list),
spočíta modul pravidlami enginu v desatinnej aritmetike (Decimal, ROUND_HALF_UP
až na súčtoch) a porovná výsledok s hárkom Zhrnutie a so zlatými hodnotami.
Ďalej spočíta položky bez ceny a bez množstva, porovná stavba.seed.json
s hárkom Stavba a opravený zošit s pôvodným.

Spustenie z koreňa repozitára:
    python3 docs/analyza/skripty/over_excel.py           # iba overenie a výpis
    python3 docs/analyza/skripty/over_excel.py --zapis   # navyše prepíše
        docs/analyza/excel-mapovanie.json a docs/analyza/excel-sucty.json

Bez --zapis skript porovná vygenerovaný obsah s existujúcimi JSON súbormi
a ohlási, ak sa líšia (zastaralé súbory).

Návratový kód 0 = všetko sedí podľa očakávania (vrátane známych
a zdokumentovaných odchýlok), 1 = niečo nesedí.

Závislosti: Python 3.10+, openpyxl (čítanie .xlsx). Nič iné.
"""
from __future__ import annotations

import argparse
import ast
import json
import re
import sys
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal, getcontext
from pathlib import Path

import openpyxl

getcontext().prec = 60

KOREN = Path(__file__).resolve().parents[3]
ZDROJ = KOREN / "docs" / "zdroj"
ANALYZA = KOREN / "docs" / "analyza"
XLSX_OPR = ZDROJ / "ROZPOCET_VZOR_opraveny.xlsx"
XLSX_POV = ZDROJ / "ROZPOCET_VZOR.xlsx"
SEED = ZDROJ / "stavba.seed.json"
JSON_MAP = ANALYZA / "excel-mapovanie.json"
JSON_SUM = ANALYZA / "excel-sucty.json"

CENT = Decimal("0.01")
NULA = Decimal(0)
JEDNA = Decimal(1)

# --------------------------------------------------------------------------
# Zlaté hodnoty zo zadania (pôvodné zadanie bod 4, 04_stavba bod 6)
# --------------------------------------------------------------------------
ZLATE_STAVBA = {"naklad": "7411.32", "predaj": "8893.58", "zisk": "1482.26", "sDph": "10939.11",
                "dph": "2045.53",  # ANALYZA R4: s DPH − základ (round(základ × 0,23) by dalo 2045.52)
                "splatky": ["5469.55", "5469.56"], "ciel": "9000.00", "cielPrirazka": "21.44"}
ZLATE_ZAKAZKA = {"bezDph": "66131.21", "dph": "15210.18", "sDph": "81341.39", "zisk": "10659.20"}
ZLATE_SEKCIE_STAVBY = [  # (názov, náklad, predaj) – staršie zadanie bod 6
    ("Práce búracie", "682.20", "818.64"), ("Práce murárske", "3326.50", "3991.79"),
    ("Montáž dverí", "320.00", "384.00"), ("Montáž podláh", "510.37", "612.44"),
    ("Práce obkladačské", "1235.20", "1482.24"), ("Práce maliarske", "517.06", "620.47"),
    ("Ostatné práce", "450.00", "540.00"), ("Montáž doplnkov", "60.00", "72.00"),
    ("Iné náklady", "310.00", "372.00"),
]
OCAKAVANE_BEZ_CENY = {"stavba-praca": 4, "stavba-material": 46, "vstavany-nabytok": 6,
                      "svietidla": 2, "baterie-sanita-obklad-dlazba-radiatory": 2, "elektroinstalacia": 1}

# --------------------------------------------------------------------------
# Konfigurácia hárkov (poradie = poradie v hárku Zhrnutie a v Handoff.dc.html)
# Roly stĺpcov: cislo, predmet, mnozstvo, mj, mjAleboMnozstvo, vykresAleboPopis,
# vykres, popis, vykresAleboKod, miestnost, vyrobca, rozmer, kodProduktu, typ,
# orientacia, profesia, nakupMj, nakupCelkom, predajMj, predajCelkom,
# dodavatel, poznamkaInterna, ziskRiadku, prirazkaRiadku
# --------------------------------------------------------------------------
S_STAVBA = {"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "vykresAleboPopis",
            "F": "nakupMj", "G": "nakupCelkom", "H": "predajMj", "I": "predajCelkom", "J": "dodavatel"}
S_PODLAHA = {"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vyrobca",
             "G": "popis", "H": "rozmer", "I": "kodProduktu", "J": "nakupMj", "K": "nakupCelkom",
             "L": "predajMj", "M": "predajCelkom", "N": "dodavatel"}

KONFIG = [
    dict(poradie=1, kod="stavba-praca", nazov="Stavba – práca", harok="Stavba", skupina="stavba",
         zhrnutie=6, stlpce={**S_STAVBA, "K": "poznamkaInterna"}, sucet=dict(riadok=97, naklad="G", predaj="I", zisk="K", prirazka="L"),
         dph=98, sDph=99, sekcieSucty=dict(naklad="G", predaj="I", zisk="K", prirazka="L")),
    dict(poradie=2, kod="stavba-material", nazov="Stavba – materiál", harok="Stavba_materiál", skupina="stavba",
         zhrnutie=7, stlpce={"A": "cislo", "B": "predmet", "D": "mnozstvo", "E": "mjAleboMnozstvo", "F": "nakupMj",
                             "G": "nakupCelkom", "H": "predajMj", "I": "predajCelkom", "J": "dodavatel"},
         stlpceMnozstva=["D", "E"], nulaJeBezCeny=True,
         sucet=dict(riadok=76, naklad="G", predaj="I", zisk="K", prirazka="L"), dph=77, sDph=78,
         sekcieSucty=dict(naklad="G", predaj="I")),
    dict(poradie=3, kod="zdravotechnika", nazov="Zdravotechnika", harok="Zdravotechnika", skupina="stavba",
         zhrnutie=8, stlpce=S_STAVBA, sucet=dict(riadok=54, naklad="G", predaj="I", zisk="K", prirazka="L"),
         dph=55, sDph=56, sekcieSucty=dict(naklad="G", predaj="I", zisk="K", prirazka="L")),
    dict(poradie=4, kod="elektroinstalacia", nazov="Elektroinštalácia", harok="Elektroinštalácia", skupina="stavba",
         zhrnutie=9, stlpce=S_STAVBA, sucet=dict(riadok=90, naklad="G", predaj="I", zisk="K", prirazka="L"),
         dph=91, sDph=92, sekcieSucty=dict(naklad="G", predaj="I", zisk="K", prirazka="L"),
         vynimky={29: dict(rezim="fixed", pevnaCena="30.8",
                           dovod="I29 = H29*C30 berie množstvo z riadku 30 (2 ks) namiesto C29 (1 ks): Excel predáva "
                                 "hrebeň za 2 × 15,40 = 30,80 € pri náklade 14,00 €. Pre zhodu so Zhrnutím je položka "
                                 "importovaná ako pevná cena 30,80 €/ks; správne (inherit 10 %) by bolo 15,40 €.",
                           spravne=dict(rezim="inherit"))}),
    dict(poradie=5, kod="podlaha", nazov="Podlaha", harok="Podlaha", skupina="povrchy",
         zhrnutie=10, stlpce=S_PODLAHA, sucet=dict(riadok=12, naklad="K", predaj="M", zisk="O", prirazka="P"),
         dph=13, sDph=14),
    dict(poradie=6, kod="kamenarstvo", nazov="Kamenárstvo", harok="Kamenárstvo", skupina="povrchy",
         zhrnutie=11, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "popis",
                              "G": "rozmer", "H": "nakupMj", "I": "nakupCelkom", "J": "predajMj", "K": "predajCelkom",
                              "L": "dodavatel"},
         sucet=dict(riadok=7, naklad="I", predaj="K", zisk="M", prirazka="N"), dph=8, sDph=9),
    dict(poradie=7, kod="okna", nazov="Okná", harok="Okná", skupina="povrchy",
         zhrnutie=12, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vyrobca",
                              "G": "popis", "H": "nakupMj", "I": "nakupCelkom", "J": "predajMj", "K": "predajCelkom",
                              "L": "dodavatel"},
         sucet=dict(riadok=9, naklad="I", predaj="K", zisk="M", prirazka="N"), dph=10, sDph=11),
    dict(poradie=8, kod="kovovyroba", nazov="Kovovýroba", harok="Kovovýroba", skupina="povrchy",
         zhrnutie=13, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vykres",
                              "G": "popis", "H": "typ", "I": "rozmer", "J": "nakupMj", "K": "nakupCelkom",
                              "L": "predajMj", "M": "predajCelkom", "N": "dodavatel"},
         sucet=dict(riadok=10, naklad="K", predaj="M", zisk="O", prirazka="P"), dph=11, sDph=12),
    dict(poradie=9, kod="baterie-sanita-obklad-dlazba-radiatory", nazov="Batérie / sanita / obklad / dlažba / radiátory",
         harok="Bateria_sanita_dlažba", skupina="povrchy", zhrnutie=14, stlpce=S_PODLAHA,
         sucet=dict(riadok=76, naklad="K", predaj="M", zisk="O", prirazka="P"), dph=77, sDph=78,
         sekcieSucty=dict(naklad="K", predaj="M", zisk="O", prirazka="P")),
    dict(poradie=10, kod="svietidla", nazov="Svietidlá", harok="Svietidlá ", skupina="interier",
         zhrnutie=15, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vyrobca",
                              "G": "popis", "H": "kodProduktu", "I": "nakupMj", "J": "nakupCelkom", "K": "predajMj",
                              "L": "predajCelkom", "M": "dodavatel"},
         sucet=dict(riadok=37, naklad="J", predaj="L", zisk="N", prirazka="O"), dph=38, sDph=39),
    dict(poradie=11, kod="dvere", nazov="Dvere", harok="Dvere", skupina="povrchy",
         zhrnutie=16, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vyrobca",
                              "G": "popis", "H": "orientacia", "I": "rozmer", "J": "kodProduktu", "K": "nakupMj",
                              "L": "nakupCelkom", "M": "predajMj", "N": "predajCelkom", "O": "dodavatel"},
         sekcieZBlokov=True, sucet=dict(riadok=30, naklad="L", predaj="N", zisk="P", prirazka="Q"), dph=31, sDph=32),
    dict(poradie=12, kod="drez-bateria-a-vybavenie-kuchyne", nazov="Drez, batéria a vybavenie kuchyne",
         harok="Drez a bateria", skupina="interier", zhrnutie=17,
         stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vyrobca", "G": "popis",
                 "H": "typ", "I": "rozmer", "J": "kodProduktu", "K": "nakupMj", "L": "nakupCelkom", "M": "predajMj",
                 "N": "predajCelkom", "O": "dodavatel"},
         sucet=dict(riadok=10, naklad="L", predaj="N", zisk="P", prirazka="Q"), dph=11, sDph=12),
    dict(poradie=13, kod="vstavany-nabytok", nazov="Vstavaný nábytok", harok="Vstavaný nábytok", skupina="interier",
         zhrnutie=18, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "popis",
                              "G": "vykresAleboKod", "H": "nakupMj", "I": "nakupCelkom", "J": "predajMj",
                              "K": "predajCelkom", "L": "dodavatel"},
         sucet=dict(riadok=57, naklad="I", predaj="K", zisk="M", prirazka="N"), dph=58, sDph=59),
    dict(poradie=14, kod="elektrospotrebice", nazov="Elektrospotrebiče", harok="Elektrospotrebiče", skupina="interier",
         zhrnutie=19, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vyrobca",
                              "G": "popis", "H": "rozmer", "I": "kodProduktu", "J": "nakupMj", "K": "nakupCelkom",
                              "L": "predajMj", "M": "predajCelkom", "N": "ziskRiadku", "O": "prirazkaRiadku"},
         sucet=dict(riadok=25, naklad="K", predaj="M", zisk="N", prirazka="O"), dph=26, sDph=27),
    dict(poradie=15, kod="calunenie", nazov="Čalúnenie", harok="Čalúnenie", skupina="interier",
         zhrnutie=20, stlpce={"A": "cislo", "B": "predmet", "C": "mnozstvo", "D": "mj", "E": "miestnost", "F": "vykres",
                              "G": "popis", "H": "rozmer", "I": "nakupMj", "J": "nakupCelkom", "K": "predajMj",
                              "L": "predajCelkom", "M": "dodavatel"},
         sucet=dict(riadok=9, naklad="J", predaj="L", zisk="N", prirazka="O"), dph=10, sDph=11),
    dict(poradie=16, kod="mobiliar", nazov="Mobiliár", harok="Mobiliár", skupina="interier",
         zhrnutie=21, stlpce={**S_PODLAHA, "O": "ziskRiadku", "P": "prirazkaRiadku", "Q": "poznamkaInterna"},
         sucet=dict(riadok=30, naklad="K", predaj="M", zisk="O", prirazka="P"), dph=31, sDph=32),
    dict(poradie=17, kod="klimatizacie", nazov="Klimatizácie", harok="Klimatizácie", skupina="stavba",
         zhrnutie=22, stlpce={**S_STAVBA, "E": "poznamkaInterna"},
         sucet=dict(riadok=49, naklad="G", predaj="I", zisk="K", prirazka="L"), dph=50, sDph=51,
         sekcieSucty=dict(naklad="G", predaj="I", zisk="K", prirazka="L")),
    dict(poradie=18, kod="rezijne-naklady", nazov="Režijné náklady", harok="Režijne náklady", skupina="rezia",
         zhrnutie=28, stlpce={"A": "cislo", "B": "predmet", "C": "profesia", "D": "mnozstvo", "E": "mj", "F": "nakupMj",
                              "G": "nakupCelkom", "H": "predajMj", "I": "predajCelkom"},
         sucet=dict(riadok=29, naklad="G", predaj="I", zisk="J", prirazka="K"), dph=30, sDph=31),
]

HLAVICKA_SLOVA = {"predmet", "popis činnosti", "č.", "č"}
NADPIS_POZNAMKA = "POZNÁMKA:"
NADPIS_TERMIN = ("TERMÍN REALIZÁCIE:", "TERMÍN DODANIA:")
NADPIS_PLATBY = "PLATOBNÉ PODMIENKY:"

# --------------------------------------------------------------------------
# Pomocné funkcie
# --------------------------------------------------------------------------
REF_RE = re.compile(r"\$?([A-Z]{1,3})\$?(\d+)")
RNG_RE = re.compile(r"\$?([A-Z]{1,3})\$?(\d+):\$?([A-Z]{1,3})\$?(\d+)")
WS_RE = re.compile(r"\s+")
VYKRES_RE = re.compile(r"^\d{2}_\d{2}(\s*,\s*\d{2}_\d{2})*$")
PLATBA_RE = re.compile(r"^\s*(\d+(?:[.,]\d+)?)\s*%\s*(.*)$")


def r2(x: Decimal) -> Decimal:
    return x.quantize(CENT, rounding=ROUND_HALF_UP)


def dph_r4(zaklad: Decimal, sadzba: Decimal) -> Decimal:
    """DPH podľa ANALYZA R4: zaokrúhlená suma s DPH − zaokrúhlený základ (obe z nezaokrúhleného základu),
    aby doklad vždy sedel (základ + DPH = s DPH). Nie round(základ × sadzba)."""
    return r2(zaklad * (1 + sadzba)) - r2(zaklad)


def dnum(v):
    """Číslo z openpyxl → Decimal (float cez repr = najkratší presný zápis)."""
    if v is None:
        return None
    if isinstance(v, bool):
        raise TypeError("bool")
    if isinstance(v, int):
        return Decimal(v)
    if isinstance(v, float):
        return Decimal(repr(v))
    if isinstance(v, Decimal):
        return v
    raise TypeError(f"nie je číslo: {v!r}")


def ds(x):
    """Decimal → reťazec s bodkou bez exponentu ('7411.31936')."""
    if x is None:
        return None
    t = format(x.normalize(), "f")
    return "0" if t in ("-0", "") else t


def d2(x):
    return None if x is None else format(r2(x), "f")


def je_cislo(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def je_vzorec(v):
    return isinstance(v, str) and v.startswith("=")


def je_konst_vzorec(v):
    return je_vzorec(v) and re.fullmatch(r"[0-9.+\-*/() ]+", v[1:]) is not None


def eval_konst(vzorec: str) -> Decimal:
    """Bezpečné vyhodnotenie vzorca zloženého iba z čísel a + − × / ()."""
    body = vzorec[1:]
    strom = ast.parse(body, mode="eval")

    def ev(n):
        if isinstance(n, ast.Expression):
            return ev(n.body)
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
            return Decimal(ast.get_source_segment(body, n))
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.USub, ast.UAdd)):
            v = ev(n.operand)
            return -v if isinstance(n.op, ast.USub) else v
        if isinstance(n, ast.BinOp):
            a, b = ev(n.left), ev(n.right)
            if isinstance(n.op, ast.Add):
                return a + b
            if isinstance(n.op, ast.Sub):
                return a - b
            if isinstance(n.op, ast.Mult):
                return a * b
            if isinstance(n.op, ast.Div):
                return a / b
        raise ValueError(f"nepodporovaný vzorec {vzorec}")

    return ev(strom)


def txt(v):
    """Text jedného riadku: odstráni okrajové medzery, \\n, \\t, NBSP a zlúči medzery."""
    if v is None:
        return None
    if je_cislo(v):
        return cislo_na_text(v)
    s = str(v).replace("\xa0", " ").replace("_x0002_", " ")
    s = WS_RE.sub(" ", s).strip()
    return s or None


def txt_viacriadkovy(v):
    if v is None:
        return None
    if je_cislo(v):
        return cislo_na_text(v)
    s = str(v).replace("\xa0", " ").replace("_x0002_", " ")
    riadky = [WS_RE.sub(" ", r).strip() for r in s.splitlines()]
    s = "\n".join(r for r in riadky if r)
    return s or None


def cislo_na_text(v):
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v) if isinstance(v, int) else repr(v)


def miestnost_text(v):
    if v is None:
        return None
    if je_cislo(v):
        return f"{v:.2f}"
    return txt(v)


def refs(vzorec: str):
    """Zoznam (stĺpec, riadok) odkazov vo vzorci; rozsahy sa rozbalia po riadkoch."""
    out = []
    zvysok = vzorec
    for m in RNG_RE.finditer(vzorec):
        c1, r1, c2, r2_ = m.group(1), int(m.group(2)), m.group(3), int(m.group(4))
        for r in range(r1, r2_ + 1):
            out.append((c1, r))
        zvysok = zvysok.replace(m.group(0), " ")
    for m in REF_RE.finditer(zvysok):
        if "!" in zvysok[max(0, m.start() - 1):m.start()]:
            continue
        out.append((m.group(1), int(m.group(2))))
    return out


def hodnota(wv, adr):
    return wv[adr].value


# --------------------------------------------------------------------------
# Rozbor jedného hárku
# --------------------------------------------------------------------------
def rozober_harok(wbf, wbv, k):
    ws, wv = wbf[k["harok"]], wbv[k["harok"]]
    st = k["stlpce"]
    rola = {v: c for c, v in st.items()}
    qcols = k.get("stlpceMnozstva") or [rola["mnozstvo"]]
    c_nak, c_pre = rola["nakupMj"], rola["predajMj"]
    c_nakc, c_prec = rola["nakupCelkom"], rola["predajCelkom"]
    c_pred = rola["predmet"]
    sucet_r = k["sucet"]["riadok"]
    skryte = sorted(r for r, d in ws.row_dimensions.items() if d.hidden)

    def bunka(c, r):
        return ws[f"{c}{r}"].value

    def prazdny_riadok(r):
        for c in st:
            v = bunka(c, r)
            if v is not None and not (isinstance(v, str) and not v.strip()):
                return False
        return True

    # 1) hlavičky = riadok so slovom „množstvo“ v stĺpci množstva + riadok pod ním
    hlavicky = []
    for r in range(2, sucet_r):
        for c in qcols:
            v = bunka(c, r)
            if isinstance(v, str) and v.strip().lower().startswith("množstvo"):
                hlavicky.append(r)
                break
    hl_set = set(hlavicky) | {r + 1 for r in hlavicky}
    prva_hl = hlavicky[0]

    def mnozstvo_je_cislo(r):
        for c in qcols:
            v = bunka(c, r)
            if je_cislo(v) or je_konst_vzorec(v):
                return True
        return False

    def dalsi_neprazdny(r):
        for x in range(r + 1, sucet_r):
            if not prazdny_riadok(x):
                return x
        return None

    # 2) triedenie riadkov
    druh = {}
    for r in range(2, sucet_r):
        if r in hl_set:
            druh[r] = "hlavicka" if r in hlavicky else "podhlavicka"
            continue
        if prazdny_riadok(r):
            continue
        b = txt(bunka(c_pred, r))
        nx = dalsi_neprazdny(r)
        if b and not mnozstvo_je_cislo(r) and nx in hlavicky:
            druh[r] = "sekcia"
        elif r > prva_hl:
            druh[r] = "polozka"
        else:
            druh[r] = "mimo"

    # 3) bloky (pomenované hlavičky) a sekcie
    bloky = []
    for h in hlavicky:
        nazov = txt(bunka(c_pred, h))
        if nazov and nazov.lower() in HLAVICKA_SLOVA:
            nazov = None
        pod = txt(bunka(c_pred, h + 1))
        bloky.append(dict(riadok=h, nazov=nazov, podnazov=pod))

    sekcie = []
    if k.get("sekcieZBlokov"):
        for b in bloky:
            sekcie.append(dict(riadok=b["riadok"], nazov=b["nazov"], zdroj="blok"))
    else:
        for r in sorted(x for x, d in druh.items() if d == "sekcia"):
            sekcie.append(dict(riadok=r, nazov=txt(bunka(c_pred, r)), zdroj="riadok sekcie"))
    if not sekcie:
        sekcie.append(dict(riadok=None, nazov=k["nazov"], zdroj="implicitná (hárok nemá riadok sekcie)"))

    ss = k.get("sekcieSucty")
    for s in sekcie:
        if ss and s["riadok"] and s["zdroj"] == "riadok sekcie":
            s["sucty"] = {kl: f"{c}{s['riadok']}" for kl, c in ss.items() if bunka(c, s["riadok"]) is not None}
        # dodávateľ sekcie z podhlavičky (napr. Stavba_materiál J5 „MVBB“)
        s["dodavatel"] = None
    if "dodavatel" in rola:
        for h in hlavicky:
            dv = txt(bunka(rola["dodavatel"], h + 1))
            if dv:
                sek = sekcia_pre_riadok(sekcie, h)
                sekcie[sek]["dodavatel"] = dv
                sekcie[sek]["dodavatelBunka"] = f"{rola['dodavatel']}{h + 1}"

    # 4) položky
    polozky = []
    for r in sorted(x for x, d in druh.items() if d == "polozka"):
        polozky.append(rozober_polozku(ws, wv, k, r, rola, qcols, bloky, sekcie, skryte))

    # 4b) pokrytie súčtovým vzorcom hárku: položky mimo SUM nevstupujú do súčtu Excelu ani do Zhrnutia
    pol_r = {p["riadok"] for p in polozky}
    su = k["sucet"]
    for kl in ("naklad", "predaj"):
        c = su[kl]
        pokr = pokrytie(ws, c, sucet_r, pol_r)
        for p in polozky:
            if p["riadok"] in pokr:
                continue
            p.setdefault("_mimo", []).append(c)
    for p in polozky:
        if not p.get("_mimo"):
            continue
        dovody = [dovod_mimo(ws, k, sekcie, p, c, pol_r) for c in p["_mimo"]]
        nacenena = (p["nakupMj"] is not None or p["_cennik"] is not None) and p["mnozstvo"] is not None
        if nacenena:
            p["mimoSuctuExcelu"] = True
            p["anomalie"].append("MIMO SÚČTU EXCELU: " + "; ".join(dovody))
        else:
            p["anomalie"].append("bez ceny, mimo súčtu Excelu (po doplnení ceny by ju Excel nezapočítal): " + "; ".join(dovody))

    # 5) prirážka modulu: najčastejšia prirážka z násobiacich vzorcov naceňených položiek
    pr = Counter()
    for p in polozky:
        if p["_k"] is not None and p["nakupMj"] is not None and not p.get("_vynimka"):
            pr[p["_k"] - 1] += 1
    prirazka = None
    if pr:
        naj = pr.most_common()
        if len(naj) == 1 or naj[0][1] > naj[1][1]:
            prirazka = naj[0][0]
    for p in polozky:
        urci_rezim(p, prirazka)
    return dict(ws=ws, wv=wv, hlavicky=hlavicky, druh=druh, bloky=bloky, sekcie=sekcie,
                polozky=polozky, prirazka=prirazka, prirazkyCetnost=pr, skryte=skryte)


def dovod_mimo(ws, k, sekcie, p, c, pol_r):
    sr = k["sucet"]["riadok"]
    f_tot = ws[f"{c}{sr}"].value
    s = sekcie[p["sekcia"]]
    s_row = s["riadok"] if s.get("zdroj") == "riadok sekcie" else None
    if s_row and je_vzorec(ws[f"{c}{s_row}"].value):
        f_sek = ws[f"{c}{s_row}"].value
        if p["riadok"] in pokrytie(ws, c, s_row, pol_r):
            return f"súčet sekcie „{s['nazov']}“ {c}{s_row} chýba v {c}{sr} {f_tot}"
        return f"riadok {p['riadok']} nie je v súčte sekcie {c}{s_row} {f_sek}"
    return f"riadok {p['riadok']} nie je v {c}{sr} {f_tot}"


def sekcia_pre_riadok(sekcie, r):
    idx = 0
    for i, s in enumerate(sekcie):
        if s["riadok"] is not None and s["riadok"] <= r:
            idx = i
    return idx


def rozober_polozku(ws, wv, k, r, rola, qcols, bloky, sekcie, skryte):
    def b(rol):
        c = rola.get(rol)
        return None if c is None else ws[f"{c}{r}"].value

    def bv(rol):
        c = rola.get(rol)
        return None if c is None else wv[f"{c}{r}"].value

    p = dict(riadok=r, anomalie=[])
    p["sekcia"] = sekcia_pre_riadok(sekcie, r)
    blok = None
    for bl in bloky:
        if bl["riadok"] < r:
            blok = bl
    p["blok"] = blok["nazov"] if blok else None
    p["cislo"] = txt(b("cislo"))

    # predmet
    pred = txt(b("predmet"))
    if pred:
        p["predmet"] = pred
        p["predmetZdroj"] = f"{rola['predmet']}{r}"
    elif blok and (blok["nazov"] or blok["podnazov"]):
        casti = [x for x in (blok["nazov"], blok["podnazov"]) if x]
        p["predmet"] = " – ".join(casti)
        p["predmetZdroj"] = " + ".join(f"{rola['predmet']}{x}" for x, t in
                                      ((blok["riadok"], blok["nazov"]), (blok["riadok"] + 1, blok["podnazov"])) if t)
    else:
        p["predmet"] = None
        p["predmetZdroj"] = None
        p["anomalie"].append("chýba predmet")

    # množstvo a MJ
    mnozstvo, vyraz, mj = None, None, None
    if k["kod"] == "stavba-material":
        d_, e_ = ws[f"D{r}"].value, ws[f"E{r}"].value
        casti = []
        if je_cislo(d_):
            casti.append(("D", dnum(d_)))
        if je_cislo(e_):
            casti.append(("E", dnum(e_)))
        elif isinstance(e_, str) and e_.strip():
            mj = txt(e_)
        if casti:
            mnozstvo = sum((x for _, x in casti), NULA)
            if len(casti) == 1 and casti[0][0] == "E":
                vyraz = "E (stĺpec m2/bm)"
        if mj is None:
            p["anomalie"].append("chýba MJ (množstvo je v stĺpci " + ("D = ks/kg" if casti and casti[0][0] == "D" else "E = m2/bm") + ")")
    else:
        v = b("mnozstvo")
        if je_cislo(v):
            mnozstvo = dnum(v)
        elif je_konst_vzorec(v):
            mnozstvo = eval_konst(v)
            vyraz = v
        elif v is not None and not (isinstance(v, str) and not v.strip()):
            p["anomalie"].append(f"text v poli množstva: {v!r}")
        mj = txt(b("mj"))
        if mj is None:
            p["anomalie"].append("chýba MJ")
    p["mnozstvo"] = mnozstvo
    p["mnozstvoVyraz"] = vyraz
    p["mj"] = mj

    # popisné polia
    for rol in ("miestnost", "vyrobca", "rozmer", "kodProduktu", "typ", "orientacia", "profesia", "dodavatel",
                "poznamkaInterna"):
        if rol in rola:
            val = b(rol)
            p[rol] = miestnost_text(val) if rol == "miestnost" else txt(val)
    if "popis" in rola:
        p["popis"] = txt_viacriadkovy(b("popis"))
    if "vykres" in rola:
        p["vykres"] = txt(b("vykres"))
    if "vykresAleboPopis" in rola:
        t = txt(b("vykresAleboPopis"))
        if t and VYKRES_RE.match(t):
            p["vykres"] = t
        elif t:
            p["popis"] = t
    if "vykresAleboKod" in rola:
        t = txt(b("vykresAleboKod"))
        hl = blok_hlavicka_g(ws, rola["vykresAleboKod"], blok)
        if t:
            if hl == "kód produktu":
                p["kodProduktu"] = t
            else:
                p["vykres"] = t
    if p.get("dodavatel") is None and sekcie[p["sekcia"]].get("dodavatel"):
        p["dodavatel"] = sekcie[p["sekcia"]]["dodavatel"]
        p["dodavatelZoSekcie"] = sekcie[p["sekcia"]]["dodavatelBunka"]
    if r in skryte:
        p["skryty"] = True

    # ceny
    c_nak, c_pre = rola["nakupMj"], rola["predajMj"]
    f_nak, f_pre = ws[f"{c_nak}{r}"].value, ws[f"{c_pre}{r}"].value
    f_nakc, f_prec = ws[f"{rola['nakupCelkom']}{r}"].value, ws[f"{rola['predajCelkom']}{r}"].value
    p["vzorce"] = {"nakupMj": f_nak, "predajMj": f_pre, "nakupCelkom": f_nakc, "predajCelkom": f_prec}
    p["excel"] = {"nakupMj": dnum(bv("nakupMj")) if je_cislo(bv("nakupMj")) else None,
                  "predajMj": dnum(bv("predajMj")) if je_cislo(bv("predajMj")) else None,
                  "nakupCelkom": dnum(bv("nakupCelkom")) if je_cislo(bv("nakupCelkom")) else None,
                  "predajCelkom": dnum(bv("predajCelkom")) if je_cislo(bv("predajCelkom")) else None}

    nakup, nakup_vyraz, cennik, rabat = None, None, None, None
    if je_cislo(f_nak):
        nakup = dnum(f_nak)
        if nakup == 0 and k.get("nulaJeBezCeny"):
            nakup = None
            p["anomalie"].append("nákup 0 € v Exceli → import ako bez ceny (null)")
    elif je_konst_vzorec(f_nak):
        nakup = eval_konst(f_nak)
        nakup_vyraz = f_nak
    elif je_vzorec(f_nak):
        m = re.fullmatch(rf"=\$?{c_pre}\$?{r}\s*-\s*\(\s*\$?{c_pre}\$?{r}\s*\*\s*([0-9.]+)\s*\)", f_nak)
        if m and je_cislo(f_pre):
            cennik, rabat = dnum(f_pre), Decimal(m.group(1))
            nakup = cennik * (JEDNA - rabat)
        else:
            p["anomalie"].append(f"nerozpoznaný vzorec nákupu {f_nak}")
    p["nakupMj"] = nakup
    p["nakupVyraz"] = nakup_vyraz
    p["_cennik"], p["_rabat"] = cennik, rabat

    kk, pevna = None, None
    if cennik is not None:
        pass
    elif f_pre is None:
        pass
    elif je_cislo(f_pre):
        pevna = dnum(f_pre)
    elif je_konst_vzorec(f_pre):
        pevna = eval_konst(f_pre)
        p["predajVyraz"] = f_pre
    else:
        m = re.fullmatch(rf"=\$?{c_nak}\$?{r}\s*\*\s*([0-9.]+)", f_pre)
        m1 = re.fullmatch(rf"=\$?{c_nak}\$?{r}", f_pre)
        if m:
            kk = Decimal(m.group(1))
        elif m1:
            kk = JEDNA
        else:
            p["anomalie"].append(f"nerozpoznaný vzorec predaja {f_pre}")
    p["_k"], p["_pevna"] = kk, pevna

    # kontrola vzorcov „celkom“ – odkazy na iný riadok
    for nazov, f, c_cena in (("nakupCelkom", f_nakc, c_nak), ("predajCelkom", f_prec, c_pre)):
        if je_vzorec(f):
            for (c, rr) in refs(f):
                if rr != r:
                    p["anomalie"].append(f"{nazov} {rola[nazov]}{r} {f} odkazuje na riadok {rr}")
                    break

    vyn = (k.get("vynimky") or {}).get(r)
    if vyn:
        p["_vynimka"] = vyn
    return p


def blok_hlavicka_g(ws, c, blok):
    if not blok:
        return None
    return txt(ws[f"{c}{blok['riadok']}"].value)


def urci_rezim(p, prirazka):
    """Režim ceny podľa pravidiel enginu z Handoff.dc.html."""
    vyn = p.get("_vynimka") or {}
    p["vlastnaPrirazka"] = p["pevnaCena"] = p["cennikovaCena"] = p["rabat"] = None
    if p["_cennik"] is not None:
        p["rezim"] = "list"
        p["cennikovaCena"], p["rabat"] = p["_cennik"], p["_rabat"]
    elif p["_pevna"] is not None:
        p["rezim"] = "fixed"
        p["pevnaCena"] = p["_pevna"]
    elif p["_k"] is not None:
        m = p["_k"] - 1
        if p["nakupMj"] is None:
            p["rezim"] = "inherit"
            if prirazka is not None and m != prirazka:
                p["excelPrirazka"] = m
                p["anomalie"].append(f"bez ceny; Excel by predával s prirážkou {ds(m)} (modul {ds(prirazka)})")
        elif prirazka is not None and m == prirazka:
            p["rezim"] = "inherit"
        else:
            p["rezim"] = "own"
            p["vlastnaPrirazka"] = m
    else:
        p["rezim"] = "inherit"
        if p["nakupMj"] is not None:
            p["anomalie"].append("chýba vzorec predaja")
    if vyn.get("rezim") == "fixed":
        p["excelRezimZoVzorca"] = p["rezim"]
        p["rezim"] = "fixed"
        p["pevnaCena"] = Decimal(vyn["pevnaCena"])
        p["vlastnaPrirazka"] = None
        p["anomalie"].append(vyn["dovod"])
    p["bezCeny"] = p["nakupMj"] is None and p["rezim"] != "list"
    p["bezMnozstva"] = p["mnozstvo"] is None


def riadok_engine(p, prirazka, zahrn_mimo=False, oprav=False):
    """(náklad, predaj) riadka podľa enginu alebo None, ak do súčtu nevstupuje.

    zahrn_mimo – započítať aj položky, ktoré Excel vynechal zo súčtu (mimoSuctuExcelu)
    oprav      – použiť správny režim namiesto náhradného pre chybný vzorec (Elektro R29)
    """
    if p.get("mimoSuctuExcelu") and not zahrn_mimo:
        return None
    rezim = p["rezim"]
    pevna = p["pevnaCena"]
    if oprav and p.get("_vynimka", {}).get("spravne"):
        rezim = p["_vynimka"]["spravne"]["rezim"]
        pevna = None
    if p["mnozstvo"] is None:
        return None
    if rezim == "list":
        nak = p["cennikovaCena"] * (JEDNA - p["rabat"])
        pre = p["cennikovaCena"]
    else:
        nak = p["nakupMj"]
        if nak is None:
            return None
        if rezim == "inherit":
            pre = nak * (JEDNA + (prirazka if prirazka is not None else NULA))
        elif rezim == "own":
            pre = nak * (JEDNA + p["vlastnaPrirazka"])
        else:
            pre = pevna
    q = p["mnozstvo"]
    return q * nak, q * pre


def sucet_modulu(rozbor, zahrn_mimo=False, oprav=False, sekcia=None, riadky=None):
    n = s = NULA
    for p in rozbor["polozky"]:
        if sekcia is not None and p["sekcia"] != sekcia:
            continue
        if riadky is not None and p["riadok"] not in riadky:
            continue
        x = riadok_engine(p, rozbor["prirazka"], zahrn_mimo, oprav)
        if x:
            n += x[0]
            s += x[1]
    return n, s


# --------------------------------------------------------------------------
# Texty pod tabuľkou: poznámky, termín, platby
# --------------------------------------------------------------------------
def texty_harku(ws, start, koniec=None):
    koniec = koniec or ws.max_row
    riadky = []
    for r in range(start, koniec + 1):
        t = txt(ws[f"B{r}"].value)
        if t:
            riadky.append((r, t))
    out = dict(poznamky=None, termin=None, platby=None, nezaradene=[])
    aktual = None
    posledny = None
    for r, t in riadky:
        if t == NADPIS_POZNAMKA:
            aktual = "poznamky"
            out["poznamky"] = dict(nadpis=f"B{r}", riadky=[])
        elif t in NADPIS_TERMIN:
            aktual = "termin"
            out["termin"] = dict(nadpis=f"B{r}", nazov=t.rstrip(":"), bunka=None, text=None, rezim=None)
        elif t == NADPIS_PLATBY:
            aktual = "platby"
            out["platby"] = dict(nadpis=f"B{r}", riadky=[])
        else:
            if posledny is not None and r - posledny > 2:
                aktual = None
            if aktual == "poznamky":
                out["poznamky"]["riadky"].append(dict(bunka=f"B{r}", text=t))
            elif aktual == "termin" and out["termin"]["text"] is None:
                out["termin"].update(bunka=f"B{r}", text=t,
                                     rezim="dohoda" if "dohod" in t.lower() else "text (nie je dohoda ani dátumy)")
            elif aktual == "platby":
                m = PLATBA_RE.match(t)
                if m:
                    out["platby"]["riadky"].append(dict(bunka=f"B{r}", text=t,
                                                        podiel=ds(Decimal(m.group(1).replace(",", ".")) / 100),
                                                        udalost=m.group(2).strip()))
                else:
                    out["nezaradene"].append(dict(bunka=f"B{r}", text=t))
            else:
                out["nezaradene"].append(dict(bunka=f"B{r}", text=t))
        posledny = r
    if out["platby"]:
        out["platby"]["sucetPodielov"] = ds(sum((Decimal(x["podiel"]) for x in out["platby"]["riadky"]), NULA))
    return out


# --------------------------------------------------------------------------
# Hlavný beh
# --------------------------------------------------------------------------
class Vysledok:
    def __init__(self):
        self.chyby = []
        self.ok = 0

    def over(self, podmienka, sprava):
        if podmienka:
            self.ok += 1
        else:
            self.chyby.append(sprava)
        return podmienka


def tab(riadky, hlavicka):
    sirky = [len(h) for h in hlavicka]
    for r in riadky:
        for i, v in enumerate(r):
            sirky[i] = max(sirky[i], len(str(v)))
    def fmt(r):
        return " | ".join(str(v).ljust(sirky[i]) if i < 2 else str(v).rjust(sirky[i]) for i, v in enumerate(r))
    print(fmt(hlavicka))
    print("-+-".join("-" * s for s in sirky))
    for r in riadky:
        print(fmt(r))


def eur(x):
    return "—" if x is None else format(r2(x), ",.2f").replace(",", " ")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--zapis", action="store_true", help="prepíše excel-mapovanie.json a excel-sucty.json")
    ap.add_argument("--podrobne", action="store_true", help="vypíše aj všetky položky s režimom ceny")
    args = ap.parse_args()

    V = Vysledok()
    wbf = openpyxl.load_workbook(XLSX_OPR)
    wbv = openpyxl.load_workbook(XLSX_OPR, data_only=True)
    zf, zv = wbf["Zhrnutie"], wbv["Zhrnutie"]
    sadzba = dnum(zv["H3"].value)

    print("=" * 100)
    print(f"Zdroj: {XLSX_OPR.relative_to(KOREN)}   sadzba DPH Zhrnutie!H3 = {ds(sadzba)}")
    print("=" * 100)

    rozbory = []
    for k in KONFIG:
        rb = rozober_harok(wbf, wbv, k)
        rb["k"] = k
        rozbory.append(rb)

    # ---------------------------------------------------------------- 1. moduly vs Zhrnutie
    print("\n1) MODULY: engine z položiek vs. Zhrnutie (opravený zošit)\n")
    riadky = []
    for rb in rozbory:
        k = rb["k"]
        zr = k["zhrnutie"]
        # odkaz Zhrnutia musí mieriť na súčtový riadok hárku
        exp_c = f"{k['sucet']['predaj']}{k['sucet']['riadok']}"
        exp_d = f"{k['sucet']['naklad']}{k['sucet']['riadok']}"
        fc, fd = zf[f"C{zr}"].value, zf[f"D{zr}"].value
        V.over(fc.replace("'", "").endswith(f"!{exp_c}") and fd.replace("'", "").endswith(f"!{exp_d}"),
               f"Zhrnutie riadok {zr} neodkazuje na {k['harok']}!{exp_c}/{exp_d} ({fc}, {fd})")
        ex_p, ex_n = dnum(zv[f"C{zr}"].value), dnum(zv[f"D{zr}"].value)
        en_n, en_p = sucet_modulu(rb)
        rb["engine"] = (en_n, en_p)
        rb["excelZhrnutie"] = (ex_n, ex_p)
        zhoda = r2(en_n) == r2(ex_n) and r2(en_p) == r2(ex_p) and r2(en_p - en_n) == r2(ex_p - ex_n)
        V.over(zhoda, f"Modul {k['poradie']} {k['nazov']}: engine {eur(en_n)}/{eur(en_p)} ≠ Zhrnutie {eur(ex_n)}/{eur(ex_p)}")
        rozdiel_presny = max(abs(en_n - ex_n), abs(en_p - ex_p))
        rez = Counter(p["rezim"] for p in rb["polozky"])
        riadky.append([k["poradie"], k["nazov"][:28], eur(ex_n), eur(en_n), eur(ex_p), eur(en_p), eur(ex_p - ex_n),
                       eur(en_p - en_n), "áno" if zhoda else "NIE", f"{float(rozdiel_presny):.1e}",
                       "-" if rb["prirazka"] is None else ds(rb["prirazka"]),
                       " ".join(f"{x}:{rez[x]}" for x in ("inherit", "own", "fixed", "list") if rez[x])])
    tab(riadky, ["#", "modul", "Excel náklad", "engine náklad", "Excel predaj", "engine predaj", "Excel zisk",
                 "engine zisk", "zhoda", "|Δ| nezaokr.", "prir. modulu", "režimy"])

    # ---------------------------------------------------------------- 1b. kontrola riadkov a sekcií proti Excelu
    print("\n1b) Kontrola riadkov a sekcií: engine vs. uložené hodnoty buniek Excelu\n")
    pred_1b = len(V.chyby)
    pocet_riadkov = pocet_sekcii = 0
    for rb in rozbory:
        k = rb["k"]
        pol_r = {p["riadok"] for p in rb["polozky"]}
        for p in rb["polozky"]:
            x = riadok_engine(p, rb["prirazka"], zahrn_mimo=True)
            exn = p["excel"]["nakupCelkom"] or NULA
            exp = p["excel"]["predajCelkom"] or NULA
            en = (x[0], x[1]) if x else (NULA, NULA)
            pocet_riadkov += 1
            V.over(abs(en[0] - exn) <= Decimal("1e-6") and abs(en[1] - exp) <= Decimal("1e-6"),
                   f"{k['harok']}!{p['riadok']}: riadok engine {en} ≠ Excel {exn}/{exp}")
        # sekcie: engine nad riadkami, ktoré súčet sekcie skutočne zahŕňa
        for i, s in enumerate(rb["sekcie"]):
            if not s.get("sucty"):
                continue
            for kl in ("naklad", "predaj"):
                if kl not in s["sucty"]:
                    continue
                adr = s["sucty"][kl]
                col = re.match(r"[A-Z]+", adr).group(0)
                pokr = pokrytie(rb["ws"], col, s["riadok"], pol_r)
                n, pr = sucet_modulu(rb, zahrn_mimo=True, riadky=pokr)
                hod = n if kl == "naklad" else pr
                ex = dnum(rb["wv"][adr].value)
                pocet_sekcii += 1
                V.over(abs(ex - hod) <= Decimal("1e-6"), f"{k['harok']} sekcia {s['nazov']} {adr}: engine {hod} ≠ Excel {ex}")
                vsek = {p["riadok"] for p in rb["polozky"] if p["sekcia"] == i}
                if vsek - pokr:
                    print(f"   {k['harok']} sekcia „{s['nazov']}“ {adr} = {rb['ws'][adr].value} nezahŕňa riadky "
                          f"{kompakt(sorted(vsek - pokr))}")
        # súčtový riadok hárku
        su = k["sucet"]
        vn = dnum(rb["wv"][f"{su['naklad']}{su['riadok']}"].value)
        vp = dnum(rb["wv"][f"{su['predaj']}{su['riadok']}"].value)
        en_n, en_p = rb["engine"]
        V.over(abs(vn - en_n) < Decimal("1e-6") and abs(vp - en_p) < Decimal("1e-6"),
               f"{k['harok']} súčtový riadok {su['riadok']}: Excel {vn}/{vp} ≠ engine {en_n}/{en_p}")
    print(f"   {pocet_riadkov} riadkov (náklad aj predaj celkom), {pocet_sekcii} súčtov sekcií, 18 súčtových riadkov: " +
          ("bez rozdielu (tolerancia 1e-6 voči float hodnotám Excelu)" if len(V.chyby) == pred_1b
           else "ROZDIELY – pozri koniec výpisu"))

    # ---------------------------------------------------------------- 1c. anomálie položiek
    print("\n1c) Anomálie položiek (vzorce, chýbajúce údaje, výnimky)\n")
    for rb in rozbory:
        k = rb["k"]
        vypis = Counter()
        for p in rb["polozky"]:
            for a in p["anomalie"]:
                kluc = (re.sub(r"\d+([.,]\d+)?", "#", a)
                        if a.startswith(("chýba MJ", "nákup 0", "bez ceny;", "bez ceny, mimo")) else None)
                if kluc:
                    vypis[kluc] += 1
                else:
                    print(f"   {k['harok']}!{p['riadok']}: {a}")
        for kl, n in vypis.items():
            print(f"   {k['harok']}: {n}× {kl}")

    # ---------------------------------------------------------------- 2. pokrytie súčtových vzorcov
    print("\n2) Pokrytie súčtových vzorcov Excelu (položky mimo SUM)\n")
    for rb in rozbory:
        k = rb["k"]
        ws = rb["ws"]
        su = k["sucet"]
        polozky_r = {p["riadok"] for p in rb["polozky"]}
        for kl in ("naklad", "predaj"):
            c = su[kl]
            nas = pokrytie_nasobnost(ws, c, su["riadok"], polozky_r)
            mimo = sorted(r for r in polozky_r if r not in nas)
            if mimo:
                ceny = [p for p in rb["polozky"] if p["riadok"] in mimo and p["nakupMj"] is not None]
                print(f"   {k['harok']}!{c}{su['riadok']} ({kl}) = {ws[c + str(su['riadok'])].value} "
                      f"nezahŕňa riadky {kompakt(mimo)} – z toho naceňených: {[p['riadok'] for p in ceny] or 'žiadny'}")
            dvoj = sorted(r for r, n in nas.items() if n > 1)
            if dvoj:
                ceny = [p["riadok"] for p in rb["polozky"] if p["riadok"] in dvoj and p["nakupMj"] is not None]
                rb.setdefault("dvojitySucet", {})[c] = dvoj
                print(f"   {k['harok']}!{c}{su['riadok']} ({kl}) = {ws[c + str(su['riadok'])].value} počíta riadky "
                      f"{kompakt(dvoj)} DVAKRÁT (priamo aj cez súčet sekcie) – naceňených: {ceny or 'žiadny (dnes bez vplyvu)'}")

    # ---------------------------------------------------------------- 3. zákazka a zaokrúhľovanie
    print("\n3) ZÁKAZKA – zlaté hodnoty a spôsob zaokrúhľovania\n")
    mod = [rb for rb in rozbory if rb["k"]["poradie"] <= 17]
    rez = [rb for rb in rozbory if rb["k"]["poradie"] == 18][0]
    sum_p = sum((rb["engine"][1] for rb in rozbory), NULA)
    sum_n = sum((rb["engine"][0] for rb in rozbory), NULA)
    sum_p_r = sum((r2(rb["engine"][1]) for rb in rozbory), NULA)
    sum_n_r = sum((r2(rb["engine"][0]) for rb in rozbory), NULA)
    sum_z_r = sum((r2(rb["engine"][1] - rb["engine"][0]) for rb in rozbory), NULA)
    varianty = {
        "A: nezaokrúhlené moduly → súčet → zaokrúhliť; DPH = s DPH − základ (R4)": dict(
            bezDph=r2(sum_p), dph=dph_r4(sum_p, sadzba), sDph=r2(sum_p * (1 + sadzba)), zisk=r2(sum_p - sum_n)),
        "B: zaokrúhlené moduly → súčet; DPH zo zaokr. základu; s DPH = základ + DPH": dict(
            bezDph=sum_p_r, dph=r2(sum_p_r * sadzba), sDph=sum_p_r + r2(sum_p_r * sadzba), zisk=sum_p_r - sum_n_r),
        "C: zaokrúhlené moduly; zisk = Σ zaokr. ziskov modulov": dict(
            bezDph=sum_p_r, dph=r2(sum_p_r * sadzba), sDph=r2(sum_p_r * (1 + sadzba)), zisk=sum_z_r),
    }
    riadky = []
    for nazov, v in varianty.items():
        zh = all(d2(v[x]) == ZLATE_ZAKAZKA[x] for x in ZLATE_ZAKAZKA)
        riadky.append([nazov[:78], "", d2(v["bezDph"]), d2(v["dph"]), d2(v["sDph"]), d2(v["zisk"]), "áno" if zh else "nie"])
    riadky.append(["zlaté hodnoty zo zadania", "", ZLATE_ZAKAZKA["bezDph"], ZLATE_ZAKAZKA["dph"], ZLATE_ZAKAZKA["sDph"],
                   ZLATE_ZAKAZKA["zisk"], ""])
    riadky.append(["Excel Zhrnutie C30 / C31 / C32 / E30 (nezaokrúhlené)", "",
                   ds(dnum(zv["C30"].value)), ds(dnum(zv["C31"].value)), ds(dnum(zv["C32"].value)),
                   ds(dnum(zv["E30"].value)), ""])
    tab(riadky, ["variant", "", "bez DPH", "DPH", "s DPH", "zisk", "zlaté"])
    va = varianty["A: nezaokrúhlené moduly → súčet → zaokrúhliť; DPH = s DPH − základ (R4)"]
    for x in ZLATE_ZAKAZKA:
        V.over(d2(va[x]) == ZLATE_ZAKAZKA[x], f"Zákazka {x}: {d2(va[x])} ≠ zlaté {ZLATE_ZAKAZKA[x]}")
    V.over(va["bezDph"] + va["dph"] == va["sDph"], "Zákazka: základ + DPH ≠ s DPH (R4)")
    print(f"\n   DPH zákazky podľa R4 = {d2(va['dph'])}; round(Σ × sadzba) = {d2(sum_p * sadzba)} "
          f"(pri zákazke zhodné; rozdiel pri Stavbe a ďalších moduloch vypíše časť 4)")
    print(f"\n   Σ nezaokrúhlených predajov = {ds(sum_p)}; Σ zaokrúhlených = {ds(sum_p_r)}; "
          f"Σ nezaokr. nákladov = {ds(sum_n)}; Σ zaokr. = {ds(sum_n_r)}")
    print(f"   Excel C23 (bez réžie) = {ds(dnum(zv['C23'].value))}, engine = {ds(sum_p - rez['engine'][1])}; "
          f"réžia C28 = {ds(dnum(zv['C28'].value))}")
    print(f"   Prirážka zákazky E1 = E30/D30 = {ds(dnum(zv['E1'].value))} ≈ {float(dnum(zv['E1'].value)) * 100:.2f} %")

    # ---------------------------------------------------------------- 4. Stavba: sekcie, DPH, splátky, cieľ
    st = rozbory[0]
    print("\n4) STAVBA – sekcie (04_stavba bod 6), DPH, splátky, cieľová suma\n")
    riadky = []
    sum_sek_n_r = sum_sek_p_r = NULA
    for i, (nazov, gn, gp) in enumerate(ZLATE_SEKCIE_STAVBY):
        s = st["sekcie"][i]
        n, p = sucet_modulu(st, sekcia=i)
        zh = s["nazov"] == nazov and d2(n) == gn and d2(p) == gp
        V.over(zh, f"Stavba sekcia {nazov}: {d2(n)}/{d2(p)} ≠ {gn}/{gp}")
        sum_sek_n_r += r2(n)
        sum_sek_p_r += r2(p)
        poc = sum(1 for x in st["polozky"] if x["sekcia"] == i)
        riadky.append([s["riadok"], nazov, poc, gn, d2(n), gp, d2(p), "áno" if zh else "NIE"])
    tab(riadky, ["riadok", "sekcia", "pol.", "zlaté náklad", "engine", "zlaté predaj", "engine", "zhoda"])
    n, p = st["engine"]
    s_dph_presne = p * (1 + sadzba)
    print(f"\n   modul: náklad {d2(n)} predaj {d2(p)} zisk {d2(p - n)} prirážka {ds((p - n) / n)}; "
          f"Σ zaokrúhlených sekcií: náklad {ds(sum_sek_n_r)} / predaj {ds(sum_sek_p_r)}")
    print(f"   s DPH: round(predaj × 1,23) = {d2(s_dph_presne)};  round(predaj) + round(round(predaj) × 0,23) = "
          f"{d2(r2(p) + r2(r2(p) * sadzba))};  DPH (R4) = s DPH − základ = {d2(dph_r4(p, sadzba))} "
          f"(round(predaj × 0,23) = {d2(p * sadzba)} by doklad o cent nezatvoril); Excel I98 = "
          f"{ds(dnum(st['wv']['I98'].value))}, I99 = {ds(dnum(st['wv']['I99'].value))}")
    for x, hod in (("naklad", n), ("predaj", p), ("zisk", p - n), ("sDph", s_dph_presne), ("dph", dph_r4(p, sadzba))):
        V.over(d2(hod) == ZLATE_STAVBA[x], f"Stavba {x}: {d2(hod)} ≠ {ZLATE_STAVBA[x]}")
    # doklad sedí v každom module: základ + DPH = s DPH (R4); kde sa R4 líši od round(základ × sadzba), vypíše sa
    odlisne = []
    for rb in rozbory:
        zm = rb["engine"][1]
        V.over(r2(zm) + dph_r4(zm, sadzba) == r2(zm * (1 + sadzba)), f"{rb['k']['harok']}: základ + DPH ≠ s DPH")
        if dph_r4(zm, sadzba) != r2(zm * sadzba):
            odlisne.append(f"{rb['k']['harok']} {d2(dph_r4(zm, sadzba))} (nie {d2(zm * sadzba)})")
    print(f"   moduly, kde DPH podľa R4 ≠ round(základ × sadzba): {', '.join(odlisne) or 'žiadne'}")
    sdph_r = r2(s_dph_presne)
    spl_a1 = r2(s_dph_presne * Decimal("0.5"))
    spl_b1 = r2(sdph_r * Decimal("0.5"))
    print(f"   splátky 50/50 z nezaokrúhlenej sumy s DPH: {ds(spl_a1)} + {ds(sdph_r - spl_a1)}   "
          f"| zo zaokrúhlenej {ds(sdph_r)}: {ds(spl_b1)} + {ds(sdph_r - spl_b1)}   | zlaté {' + '.join(ZLATE_STAVBA['splatky'])}")
    V.over([d2(spl_a1), d2(sdph_r - spl_a1)] == ZLATE_STAVBA["splatky"], "Stavba splátky nesedia")
    # cieľ 9000
    ciel = Decimal(ZLATE_STAVBA["ciel"])
    inh_n = sum((riadok_engine(x, st["prirazka"])[0] for x in st["polozky"]
                 if x["rezim"] == "inherit" and riadok_engine(x, st["prirazka"])), NULA)
    vlast = sum((riadok_engine(x, st["prirazka"])[1] for x in st["polozky"]
                 if x["rezim"] != "inherit" and riadok_engine(x, st["prirazka"])), NULA)
    nova = (ciel - vlast) / inh_n - 1
    pred_nova = inh_n * (1 + nova) + vlast
    print(f"   cieľ 9 000,00 €: nová prirážka = (9000 − {ds(vlast)}) / {ds(inh_n)} − 1 = {nova:.10f} → "
          f"{(nova * 100).quantize(CENT, ROUND_HALF_UP)} %; predaj = {d2(pred_nova)}")
    for des in range(2, 12):
        pz = nova.quantize(Decimal(1).scaleb(-des), ROUND_HALF_UP)
        if d2(inh_n * (1 + pz) + vlast) == "9000.00":
            print(f"   prirážku treba uložiť aspoň na {des} desatinných miest (0,{str(pz).split('.')[1]}), inak predaj ≠ 9 000,00 "
                  f"(napr. 0,2144 → {d2(inh_n * Decimal('1.2144') + vlast)})")
            break
    V.over(format((nova * 100).quantize(CENT, ROUND_HALF_UP), "f") == ZLATE_STAVBA["cielPrirazka"] and d2(pred_nova) == "9000.00",
           "Stavba cieľ 9000 nedáva 21,44 %")
    # prototyp: R42 fixed 75, R94 own 0.2
    proto_vlast = Decimal("75") + Decimal("160") * Decimal("1.2")
    proto_inh = inh_n - Decimal("62.5") - Decimal("160")
    proto = (ciel - proto_vlast) / proto_inh - 1
    print(f"   (prototyp Main.dc.html má R42 fixed 75 € a R94 own 20 % → cieľ by dal {(proto * 100).quantize(CENT, ROUND_HALF_UP)} %)")

    # výmery a väzby (04_stavba bod 3)
    vym = {"steny": Decimal("72.8"), "stropy": Decimal("36"), "podlaha_laminat": Decimal("30.24"),
           "dlazba": Decimal("6.4"), "obklad_120x60": Decimal("14.3"), "mozaika": Decimal("2.5"),
           "malba_zelena": Decimal("13.2")}
    vym["nivelacia"] = vym["podlaha_laminat"] + vym["dlazba"]
    vym["malba_biela"] = vym["steny"] + vym["stropy"] - vym["malba_zelena"]
    vazby = {10: "steny", 25: "steny", 26: "steny", 27: "steny", 70: "steny", 22: "stropy", 73: "stropy",
             49: "podlaha_laminat", 50: "dlazba", 51: "dlazba", 29: "nivelacia", 56: "obklad_120x60",
             57: "obklad_120x60", 58: "mozaika", 59: "mozaika", 71: "malba_zelena", 72: "malba_biela"}
    zle = [(r, v) for r, v in vazby.items() if next(x for x in st["polozky"] if x["riadok"] == r)["mnozstvo"] != vym[v]]
    V.over(not zle, f"Stavba väzby výmer nesedia: {zle}")
    print(f"   väzby výmer (04 bod 3): {len(vazby)} položiek, množstvá = výmery: {'áno' if not zle else zle}; "
          f"nivelácia = {ds(vym['nivelacia'])}, biela = {ds(vym['malba_biela'])}; steny → 80 zmení riadky "
          f"{sorted(r for r, v in vazby.items() if v == 'steny')} + biela (R72)")

    # presnosť vstupov a citlivosť na zaokrúhlenie ceny MJ
    def desat(x):
        return max(0, -x.normalize().as_tuple().exponent) if x is not None else 0
    pres = Counter()
    for rb in rozbory:
        for p in rb["polozky"]:
            for kl in ("nakupMj", "pevnaCena", "cennikovaCena", "mnozstvo", "vlastnaPrirazka", "rabat"):
                pres[kl] = max(pres[kl], desat(p.get(kl)))
    print(f"\n   najviac desatinných miest vo vstupoch: " + ", ".join(f"{kl} {n}" for kl, n in pres.items()))
    for dp in (2, 4):
        odch = []
        for rb in rozbory:
            n = s_ = NULA
            for p in rb["polozky"]:
                x = riadok_engine(p, rb["prirazka"])
                if not x or p["mnozstvo"] is None:
                    continue
                pmj = (x[1] / p["mnozstvo"]).quantize(Decimal(1).scaleb(-dp), ROUND_HALF_UP)
                s_ += p["mnozstvo"] * pmj
            if r2(s_) != r2(rb["engine"][1]):
                odch.append(f"{rb['k']['poradie']} {rb['k']['nazov']} ({d2(s_)} vs {d2(rb['engine'][1])})")
        print(f"   ak by sa predaj MJ zaokrúhlil na {dp} des. miesta pred násobením, predaj nesedí v moduloch: "
              f"{'; '.join(odch) or 'žiadny'}")

    # ---------------------------------------------------------------- 5. bez ceny / bez množstva
    print("\n5) POLOŽKY BEZ CENY A BEZ MNOŽSTVA\n")
    riadky = []
    for rb in rozbory:
        k = rb["k"]
        bc = [p["riadok"] for p in rb["polozky"] if p["bezCeny"]]
        bm = [p["riadok"] for p in rb["polozky"] if p["bezMnozstva"]]
        bmj = [p["riadok"] for p in rb["polozky"] if p["mj"] is None]
        oc = OCAKAVANE_BEZ_CENY.get(k["kod"], 0)
        zh = len(bc) == oc
        if k["kod"] != "klimatizacie":
            V.over(zh, f"{k['nazov']}: bez ceny {len(bc)} ≠ očakávané {oc} ({bc})")
        riadky.append([k["poradie"], k["nazov"][:30], len(rb["polozky"]), len(bc), oc if k["kod"] != "klimatizacie" else "?",
                       len(bm), len(bmj), kompakt(bc), kompakt(bm)])
    tab(riadky, ["#", "modul", "položiek", "bez ceny", "očak.", "bez množ.", "bez MJ", "riadky bez ceny", "riadky bez množstva"])

    # ---------------------------------------------------------------- 6. seed
    print("\n6) stavba.seed.json vs. hárok Stavba\n")
    porovnaj_seed(st, V)

    # ---------------------------------------------------------------- 7. pôvodný vs. opravený
    print("\n7) Pôvodný vs. opravený zošit\n")
    porovnaj_zosity(V)

    # ---------------------------------------------------------------- 8. alternatívy
    print("\n8) Alternatívy (ak sa známe chyby Excelu opravia v dátach)\n")
    alt = alternativy(rozbory, sadzba)
    for nazov, a in alt.items():
        print(f"   {nazov}: {a['popis']}")
        m = a["modul"]
        print("      " + (f"modul náklad {m['naklad']} predaj {m['predaj']} zisk {m['zisk']}; " if m else "") +
              f"zákazka bez DPH {a['zakazka']['bezDph']} DPH {a['zakazka']['dph']} s DPH {a['zakazka']['sDph']} "
              f"zisk {a['zakazka']['zisk']}")

    if args.podrobne:
        print("\n9) Položky s režimom ceny\n")
        for rb in rozbory:
            for p in rb["polozky"]:
                print(f"   {rb['k']['harok']}!{p['riadok']:>3} {p['rezim']:7} "
                      f"q={ds(p['mnozstvo'])} n={ds(p['nakupMj'])} own={ds(p['vlastnaPrirazka'])} fix={ds(p['pevnaCena'])} "
                      f"list={ds(p['cennikovaCena'])}/{ds(p['rabat'])} | {p['predmet']}")

    # ---------------------------------------------------------------- JSON výstupy
    mapovanie = vytvor_mapovanie(rozbory, wbf, wbv)
    sucty = vytvor_sucty(rozbory, sadzba, varianty, alt, st)
    for cesta, obsah in ((JSON_MAP, mapovanie), (JSON_SUM, sucty)):
        text = json.dumps(obsah, ensure_ascii=False, indent=2) + "\n"
        if args.zapis:
            cesta.write_text(text, encoding="utf-8")
            print(f"\n   zapísané: {cesta.relative_to(KOREN)}")
        elif cesta.exists():
            V.over(cesta.read_text(encoding="utf-8") == text,
                   f"{cesta.relative_to(KOREN)} je zastaraný – spusti s --zapis")

    print("\n" + "=" * 100)
    print(f"Kontroly: {V.ok} v poriadku, {len(V.chyby)} nezhôd")
    for c in V.chyby:
        print("   NEZHODA:", c)
    return 0 if not V.chyby else 1


def kompakt(rows):
    if not rows:
        return "—"
    out, start, prev = [], rows[0], rows[0]
    for r in rows[1:] + [None]:
        if r is not None and r == prev + 1:
            prev = r
            continue
        out.append(f"{start}" if start == prev else f"{start}–{prev}")
        if r is not None:
            start = prev = r
    return ", ".join(out)


def pokrytie_nasobnost(ws, c, riadok, polozky_r, hlbka=0):
    """Counter riadkov položiek, ktoré súčtová bunka c{riadok} zahŕňa (rekurzívne cez súčty sekcií), s násobnosťou."""
    f = ws[f"{c}{riadok}"].value
    out = Counter()
    if not je_vzorec(f) or hlbka > 5:
        return out
    for (cc, rr) in refs(f):
        if cc != c:
            continue
        if rr in polozky_r:
            out[rr] += 1
        else:
            out.update(pokrytie_nasobnost(ws, c, rr, polozky_r, hlbka + 1))
    return out


def pokrytie(ws, c, riadok, polozky_r):
    return set(pokrytie_nasobnost(ws, c, riadok, polozky_r))


def porovnaj_seed(st, V):
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    ws = st["ws"]
    sp = [(si, s["nazov"], p) for si, s in enumerate(seed["sekcie"]) for p in s["polozky"]]
    print(f"   seed: {len(seed['sekcie'])} sekcií, {len(sp)} položiek; Excel: {len(st['sekcie'])} sekcií, {len(st['polozky'])} položiek")
    V.over(len(sp) == len(st["polozky"]) == 51, "seed/Excel počet položiek ≠ 51")
    V.over([s["nazov"] for s in seed["sekcie"]] == [s["nazov"] for s in st["sekcie"]], "seed: názvy sekcií sa líšia")
    exc = {p["riadok"]: p for p in st["polozky"]}
    rozdiely = []
    for si, sn, p in sp:
        e = exc.get(p["riadok"])
        if not e:
            rozdiely.append(f"R{p['riadok']}: nie je v Exceli")
            continue
        if e["sekcia"] != si:
            rozdiely.append(f"R{p['riadok']}: sekcia {si} vs {e['sekcia']}")
        raw_b = ws[f"B{p['riadok']}"].value
        if p["predmet"] != raw_b:
            if p["predmet"] == raw_b.strip():
                rozdiely.append(f"R{p['riadok']}: predmet orezaný o medzery na konci ({raw_b!r})")
            else:
                rozdiely.append(f"R{p['riadok']}: predmet {p['predmet']!r} vs Excel {raw_b!r}")
        if dnum(p["mnozstvo"]) != e["mnozstvo"]:
            rozdiely.append(f"R{p['riadok']}: množstvo {p['mnozstvo']} vs {e['mnozstvo']}")
        if p["mj"] != e["mj"]:
            rozdiely.append(f"R{p['riadok']}: MJ {p['mj']} vs {e['mj']}")
        if p["vykres"] != e.get("vykres"):
            rozdiely.append(f"R{p['riadok']}: výkres {p['vykres']} vs {e.get('vykres')}")
        sn_ = dnum(p["nakup_cena_mj"]) if p["nakup_cena_mj"] is not None else None
        if sn_ != e["nakupMj"]:
            rozdiely.append(f"R{p['riadok']}: nákup {p['nakup_cena_mj']} vs {e['nakupMj']}")
        if p["dodavatel"] != e.get("dodavatel"):
            rozdiely.append(f"R{p['riadok']}: dodávateľ {p['dodavatel']} vs {e.get('dodavatel')}")
        if p["poznamka"] != e.get("poznamkaInterna"):
            rozdiely.append(f"R{p['riadok']}: poznámka {p['poznamka']} vs {e.get('poznamkaInterna')}")
        h_vzorec = ws["H" + str(p["riadok"])].value
        if p["predaj_vzorec_excel"] != h_vzorec:
            rozdiely.append(f"R{p['riadok']}: vzorec predaja {p['predaj_vzorec_excel']} vs {h_vzorec}")
    for r in rozdiely:
        print("   ", r)
    ost = [r for r in rozdiely if "orezaný" not in r]
    V.over(not ost, "seed: vecné rozdiely položiek voči Excelu")
    tx = texty_harku(ws, 100)
    ex_pozn = [x["text"] for x in tx["poznamky"]["riadky"]]
    print(f"   poznámky seed: {seed['poznamky']}")
    print(f"   poznámky Excel (opravený): {ex_pozn}")
    print(f"   termín seed = Excel: {seed['termin_realizacie'] == tx['termin']['text']}; "
          f"platby seed = Excel: {[(x['podiel'], x['udalost']) for x in seed['platobne_podmienky']] == [(float(x['podiel']), x['udalost']) for x in tx['platby']['riadky']]}")
    ks = seed["kontrolne_sucty_excel"]
    print(f"   kontrolné súčty seed: náklad {ks['naklad_bez_dph']} predaj {ks['predaj_bez_dph']} "
          f"(Excel G97 {st['wv']['G97'].value}, I97 {st['wv']['I97'].value}); "
          f"dph_excel = {seed['dph_excel']} (Zhrnutie!H3 = 0.23); kod = {seed['kod']!r}; prirazka_default = {seed['prirazka_default']}")


def porovnaj_zosity(V):
    a = openpyxl.load_workbook(XLSX_POV)
    b = openpyxl.load_workbook(XLSX_OPR)
    av = openpyxl.load_workbook(XLSX_POV, data_only=True)
    zmeny = []
    for name in a.sheetnames:
        wa, wb = a[name], b[name]
        for r in range(1, max(wa.max_row, wb.max_row) + 1):
            for c in range(1, max(wa.max_column, wb.max_column) + 1):
                x, y = wa.cell(r, c), wb.cell(r, c)
                if x.value != y.value:
                    zmeny.append((name, y.coordinate, x.value, y.value, y.comment is not None))
    dph = [z for z in zmeny if isinstance(z[2], str) and z[2].endswith("*0.2") and "Zhrnutie!$H$3" in str(z[3])]
    ine = [z for z in zmeny if z not in dph]
    print(f"   nové hárky: {[s for s in b.sheetnames if s not in a.sheetnames]}; zmenených buniek: {len(zmeny)} "
          f"(z toho DPH 0,2 → Zhrnutie!$H$3: {len(dph)})")
    for z in ine:
        print(f"   {z[0]}!{z[1]}: {z[2]!r} → {z[3]!r}{'  [komentár]' if z[4] else ''}")
    V.over(len(dph) == 40, f"DPH buniek {len(dph)} ≠ 40 (Opravy!B6)")
    # hárok Opravy
    op = b["Opravy"]
    uvedene = set()
    for r in range(5, 20):
        h, c = op[f"A{r}"].value, op[f"B{r}"].value
        if h and c and h != "Všetky hárky":
            uvedene.add((h, c))
    neuvedene = [z for z in ine if (z[0], z[1]) not in uvedene]
    print(f"   zmeny mimo DPH, ktoré nie sú v hárku Opravy: {[(z[0], z[1]) for z in neuvedene] or 'žiadne'}")
    V.over(all(z[1] == "G3" and z[0] == "Zhrnutie" for z in neuvedene), "zmeny neuvedené v hárku Opravy")
    bez_kom = [z for z in ine if not z[4] and not (z[0] == "Zhrnutie" and z[1] == "G3")]
    print(f"   zmenené bunky (mimo DPH) bez komentára: {[(z[0], z[1]) for z in bez_kom] or 'žiadne'}")
    zp = av["Zhrnutie"]
    print(f"   pôvodné Zhrnutie: bez DPH C30 = {zp['C30'].value} (≈ {eur(dnum(zp['C30'].value))}), zisk E30 = "
          f"{eur(dnum(zp['E30'].value))}, DPH C31 = {eur(dnum(zp['C31'].value))} (20 %), C18 = {eur(dnum(zp['C18'].value))}, "
          f"D28 = {zp['D28'].value}")


def alternativy(rozbory, sadzba):
    """Súčty, ak by sa známe chyby vzorcov Excelu opravili v dátach (nie sú to zlaté hodnoty zadania)."""
    def zakazka(nahrady):
        tot_n = tot_p = NULA
        for rb in rozbory:
            n, p = nahrady.get(rb["k"]["kod"], rb["engine"])
            tot_n += n
            tot_p += p
        return dict(bezDph=d2(tot_p), dph=d2(dph_r4(tot_p, sadzba)), sDph=d2(tot_p * (1 + sadzba)), zisk=d2(tot_p - tot_n))

    rb_b = next(rb for rb in rozbory if rb["k"]["kod"].startswith("baterie"))
    rb_e = next(rb for rb in rozbory if rb["k"]["kod"] == "elektroinstalacia")
    b_all = sucet_modulu(rb_b, zahrn_mimo=True)
    e_opr = sucet_modulu(rb_e, oprav=True)
    mimo = [p["riadok"] for p in rb_b["polozky"] if p.get("mimoSuctuExcelu")]
    out = {
        "baterieVsetkyPolozky": dict(
            popis=f"Batérie: započítať aj položky, ktoré Excel vynechal zo súčtu (riadky {kompakt(mimo)})",
            modul=dict(naklad=d2(b_all[0]), predaj=d2(b_all[1]), zisk=d2(b_all[1] - b_all[0])),
            zakazka=zakazka({rb_b["k"]["kod"]: b_all})),
        "elektroR29PodlaVzorca": dict(
            popis="Elektroinštalácia: riadok 29 podľa vzorca H29 (inherit 10 %, predaj 15,40 € namiesto 30,80 €)",
            modul=dict(naklad=d2(e_opr[0]), predaj=d2(e_opr[1]), zisk=d2(e_opr[1] - e_opr[0])),
            zakazka=zakazka({rb_e["k"]["kod"]: e_opr})),
        "oboje": dict(popis="obe opravy naraz", modul=None,
                      zakazka=zakazka({rb_b["k"]["kod"]: b_all, rb_e["k"]["kod"]: e_opr})),
    }
    return out


# --------------------------------------------------------------------------
# JSON
# --------------------------------------------------------------------------
POLE_POLOZKY = ["riadok", "sekcia", "blok", "cislo", "predmet", "predmetZdroj", "mnozstvo", "mnozstvoVyraz", "mj",
                "vykres", "popis", "miestnost", "vyrobca", "rozmer", "kodProduktu", "typ", "orientacia", "profesia",
                "dodavatel", "dodavatelZoSekcie", "poznamkaInterna", "rezim", "nakupMj", "nakupVyraz",
                "vlastnaPrirazka", "pevnaCena", "predajVyraz", "cennikovaCena", "rabat", "bezCeny", "bezMnozstva",
                "skryty", "mimoSuctuExcelu", "excelRezimZoVzorca", "excelPrirazka"]


def polozka_json(p):
    o = {}
    for kl in POLE_POLOZKY:
        if kl not in p:
            continue
        v = p[kl]
        if isinstance(v, Decimal):
            v = ds(v)
        if v is None and kl not in ("nakupMj", "mnozstvo", "mj", "predmet"):
            continue
        if v is False and kl not in ("bezCeny", "bezMnozstva"):
            continue
        o[kl] = v
    o["excelVzorce"] = {kl: (v if not isinstance(v, (int, float)) else cislo_na_text(v)) for kl, v in p["vzorce"].items() if v is not None}
    o["excelHodnoty"] = {kl: ds(v) for kl, v in p["excel"].items() if v is not None}
    if p["anomalie"]:
        o["anomalie"] = p["anomalie"]
    return o


def vytvor_mapovanie(rozbory, wbf, wbv):
    harky = []
    for rb in rozbory:
        k = rb["k"]
        ws = rb["ws"]
        su = k["sucet"]
        texty = texty_harku(ws, k["sDph"] + 1)
        pol = rb["polozky"]
        rez = Counter(p["rezim"] for p in pol)
        rola = {v: c for c, v in k["stlpce"].items()}
        h = {
            "poradie": k["poradie"], "kod": k["kod"], "nazov": k["nazov"], "harok": k["harok"], "skupina": k["skupina"],
            "nadpisHarku": {"cislo": txt(ws["A1"].value), "nazov": txt(ws["B1"].value)},
            "rozsah": ws.dimensions,
            "riadokHlavicky": rb["hlavicky"][0],
            "hlavicky": [{"riadok": b["riadok"], "podhlavicka": b["riadok"] + 1, "blok": b["nazov"], "podnazov": b["podnazov"]}
                         for b in rb["bloky"]],
            "rozsahPoloziek": {"od": min(p["riadok"] for p in pol), "do": max(p["riadok"] for p in pol)},
            "stlpce": k["stlpce"],
            "stlpceMnozstva": k.get("stlpceMnozstva") or [rola["mnozstvo"]],
            "skryteRiadky": kompakt(rb["skryte"]) if rb["skryte"] else None,
            "pravidloSekcie": ("sekcia = hlavička bloku (riadok so slovom „množstvo“ v stĺpci množstva; názov v stĺpci predmetu)"
                               if k.get("sekcieZBlokov") else
                               "sekcia = riadok s textom v stĺpci predmetu, bez číselného množstva, po ktorom nasleduje riadok hlavičky"
                               if any(s["zdroj"] == "riadok sekcie" for s in rb["sekcie"]) else
                               "hárok nemá riadky sekcií – jedna implicitná sekcia s názvom modulu"),
            "sekcie": [{kk: vv for kk, vv in s.items() if vv is not None} for s in rb["sekcie"]],
            "suctovyRiadok": {"riadok": su["riadok"], "naklad": f"{su['naklad']}{su['riadok']}",
                              "predaj": f"{su['predaj']}{su['riadok']}", "zisk": f"{su['zisk']}{su['riadok']}",
                              "prirazka": f"{su['prirazka']}{su['riadok']}",
                              "vzorecNaklad": ws[f"{su['naklad']}{su['riadok']}"].value,
                              "vzorecPredaj": ws[f"{su['predaj']}{su['riadok']}"].value},
            "dph": {"riadok": k["dph"], "naklad": f"{su['naklad']}{k['dph']}", "predaj": f"{su['predaj']}{k['dph']}",
                    "vzorecPredaj": ws[f"{su['predaj']}{k['dph']}"].value},
            "sDph": {"riadok": k["sDph"], "naklad": f"{su['naklad']}{k['sDph']}", "predaj": f"{su['predaj']}{k['sDph']}"},
            "zhrnutie": {"riadok": k["zhrnutie"], "predaj": f"C{k['zhrnutie']}", "naklad": f"D{k['zhrnutie']}",
                         "zisk": f"E{k['zhrnutie']}"},
            "poznamky": texty["poznamky"], "termin": texty["termin"], "platby": texty["platby"],
            "nezaradeneTexty": texty["nezaradene"] or None,
            "rezimCeny": {
                "prirazkaModulu": ds(rb["prirazka"]) if rb["prirazka"] is not None else None,
                "pravidloPrirazkyModulu": "najčastejšia prirážka (k − 1) zo vzorcov predaj = nákup × k medzi naceňenými položkami; "
                                          "pri remíze null (žiadna položka nededí, súčty to neovplyvní)",
                "cetnostPrirazok": {ds(m): n for m, n in sorted(rb["prirazkyCetnost"].items())},
                "pocty": {x: rez[x] for x in ("inherit", "own", "fixed", "list") if rez[x]},
            },
            "polozky": [polozka_json(p) for p in pol],
        }
        harky.append(h)
    zf = wbf["Zhrnutie"]
    zhr = {
        "harok": "Zhrnutie", "sadzbaDph": "H3", "sadzbaDphHodnota": ds(dnum(wbv["Zhrnutie"]["H3"].value)),
        "hlavicka": 3, "stlpce": {"A": "poradie", "B": "nazov", "C": "predaj", "D": "naklad", "E": "zisk"},
        "moduly": [{"poradie": rb["k"]["poradie"], "riadok": rb["k"]["zhrnutie"], "nazovVZhrnuti": txt(zf[f"B{rb['k']['zhrnutie']}"].value),
                    "vzorecPredaj": zf[f"C{rb['k']['zhrnutie']}"].value, "vzorecNaklad": zf[f"D{rb['k']['zhrnutie']}"].value}
                   for rb in rozbory],
        "suctyBezRezie": {"bezDph": "C23", "dph": "C24", "sDph": "C25", "naklad": "D23", "zisk": "E23"},
        "rezia": {"riadok": 28, "hlavicka": 27},
        "celkom": {"bezDph": "C30", "dph": "C31", "sDph": "C32", "naklad": "D30", "zisk": "E30", "prirazka": "E1"},
        "nezaradeneTexty": [{"bunka": f"B{r}", "text": txt(zf[f"B{r}"].value)} for r in range(33, zf.max_row + 1) if txt(zf[f"B{r}"].value)],
    }
    return {
        "popis": "Mapovanie importu hárkov ROZPOCET_VZOR_opraveny.xlsx pre Rozpočet v2. Vygenerované skriptom "
                 "docs/analyza/skripty/over_excel.py --zapis; ručne needitovať. Sumy a ceny sú reťazce s bodkou.",
        "zdroj": "docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx",
        "spolocnePravidla": SPOLOCNE_PRAVIDLA,
        "zhrnutie": zhr,
        "harky": harky,
    }


SPOLOCNE_PRAVIDLA = {
    "hlavicka": "Riadok, v ktorom je v stĺpci množstva text začínajúci „množstvo“ (aj „množstvo/MJ“); hlavička má vždy 2 riadky "
                "(druhý: „bez DPH“, „veľkoobchod“, „mm“, „ks/kg“ …). Text v stĺpci predmetu hlavičky, ak nie je „predmet“/"
                "„popis činnosti“, je názov bloku; text v stĺpci predmetu druhého riadka je podnázov bloku.",
    "sekcia": "Riadok pred hlavičkou s textom v stĺpci predmetu a bez číselného množstva (Excel ho má podfarbený a so SUM). "
              "Hárky bez takého riadka majú jednu sekciu s názvom modulu; Dvere berú sekcie z blokov.",
    "polozka": "Každý neprázdny riadok medzi prvou hlavičkou a súčtovým riadkom, ktorý nie je hlavička ani sekcia. "
               "Text mimo mapovaných stĺpcov (napr. P25 ' ') sa ignoruje.",
    "predmet": "Text v stĺpci predmetu (orezaný, \\n/\\t/NBSP → medzera, viac medzier → jedna). Ak je prázdny, predmet = "
               "„blok – podnázov“ z hlavičky bloku nad položkou.",
    "mnozstvo": "Číslo alebo vzorec z konštánt (Mobiliár C23 =3.426+2.934 → 6.36, uložiť aj výraz). Prázdne = null (bez množstva). "
                "Stavba_materiál: množstvo = D + E (D = ks/kg, E = m2/bm); text v E je MJ.",
    "nakupMj": "Číslo; vzorec z konštánt (=21.2664+3.2664) sa vyhodnotí a výraz sa uloží; prázdne = null (bez ceny). "
               "Stavba_materiál: 0 = null (bez ceny). Vzorec =M12-(M12*0.15) = režim list (cenník M12, rabat 0.15).",
    "rezimCeny": [
        "predaj MJ = list: nákupný vzorec =<predajMj>-(<predajMj>*r) a predaj MJ je číslo → cennikovaCena = predaj MJ, rabat = r",
        "predaj MJ = číslo alebo vzorec z konštánt → fixed, pevnaCena = hodnota",
        "predaj MJ = <nakupMj>*k → prirážka k − 1; rovná prirážke modulu → inherit, inak own (vlastnaPrirazka = k − 1)",
        "predaj MJ = <nakupMj> (bez násobenia) → prirážka 0 → inherit pri module 0, inak own 0",
        "bez vzorca a bez ceny → inherit (položka bez ceny)",
        "výnimky: Elektroinštalácia R29 (fixed 30.8 kvôli chybe I29) a Batérie R35 (mimo súčtov Excelu) – pozri anomálie",
    ],
    "popisnePolia": "miestnosť: číslo 1.01 → '1.01', text sa oreže; kód produktu a rozmer, ak sú čísla, sa prevedú na text bez .0; "
                    "výkres = text v tvare 00_00 (aj viac, oddelené čiarkou), iný text v stĺpci „výkres / popis“ = popis.",
    "dodavatel": "Stĺpec dodávateľa položky; ak je prázdny a druhý riadok hlavičky sekcie má v ňom text (Stavba_materiál J5 „MVBB“, "
                 "Elektro J5 „SECAM“ …), použije sa dodávateľ sekcie (dodavatelZoSekcie).",
    "texty": "Pod súčtami: „POZNÁMKA:“ → nasledujúce riadky = poznámky; „TERMÍN REALIZÁCIE:“/„TERMÍN DODANIA:“ → nasledujúci riadok; "
             "„PLATOBNÉ PODMIENKY:“ → riadky „NN% udalosť“. Texty oddelené ≥ 2 prázdnymi riadkami = nezaradené.",
    "dph": "Všetky DPH bunky v opravenom zošite = základ × Zhrnutie!$H$3; importér berie sadzbu zo Zhrnutie!H3, nie z hárkov.",
}


def vytvor_sucty(rozbory, sadzba, varianty, alt, st):
    moduly = []
    for rb in rozbory:
        k = rb["k"]
        n, p = rb["engine"]
        pol = rb["polozky"]
        moduly.append({
            "poradie": k["poradie"], "kod": k["kod"], "nazov": k["nazov"], "harok": k["harok"], "skupina": k["skupina"],
            "prirazkaModulu": ds(rb["prirazka"]) if rb["prirazka"] is not None else None,
            "naklad": d2(n), "predaj": d2(p), "zisk": d2(p - n),
            "pocetPoloziek": len(pol),
            "bezCeny": sum(1 for x in pol if x["bezCeny"]),
            "bezMnozstva": sum(1 for x in pol if x["bezMnozstva"]),
            "bezMj": sum(1 for x in pol if x["mj"] is None),
            "mimoSuctuExcelu": [x["riadok"] for x in pol if x.get("mimoSuctuExcelu")],
            "nakladNezaokruhleny": ds(n), "predajNezaokruhleny": ds(p),
            "prirazkaEfektivna": ds((p - n) / n) if n else None,
            "dph": d2(dph_r4(p, sadzba)), "sDph": d2(p * (1 + sadzba)),
            "pocetPodlaRezimu": {x: c for x, c in Counter(y["rezim"] for y in pol).items()},
            "zhrnutieRiadok": k["zhrnutie"],
        })
    sum_p = sum((rb["engine"][1] for rb in rozbory), NULA)
    sum_n = sum((rb["engine"][0] for rb in rozbory), NULA)
    rez = rozbory[-1]["engine"]
    sek = []
    for i, s in enumerate(st["sekcie"]):
        n, p = sucet_modulu(st, sekcia=i)
        sek.append({"poradie": i + 1, "nazov": s["nazov"], "riadok": s["riadok"], "naklad": d2(n), "predaj": d2(p),
                    "pocetPoloziek": sum(1 for x in st["polozky"] if x["sekcia"] == i)})
    n, p = st["engine"]
    sdph = p * (1 + sadzba)
    spl1 = r2(sdph * Decimal("0.5"))
    return {
        "popis": "Očakávané hodnoty pre zlaté testy (Rozpočet v2). Vygenerované skriptom docs/analyza/skripty/over_excel.py "
                 "--zapis z ROZPOCET_VZOR_opraveny.xlsx; ručne needitovať. Sumy sú reťazce s bodkou, zaokrúhlené ROUND_HALF_UP.",
        "zaokruhlovanie": {
            "riadok": "množstvo × cena MJ bez zaokrúhlenia",
            "modul": "náklad a predaj = zaokrúhlený súčet nezaokrúhlených riadkov; zisk = round(predaj − náklad) "
                     "(pri týchto dátach = round(predaj) − round(náklad) pre všetky moduly)",
            "zakazka": "bez DPH = round(Σ nezaokrúhlených predajov 18 modulov vrátane réžie); s DPH = round(Σ × (1 + sadzba)); "
                       "DPH = s DPH − bez DPH; zisk = round(Σ predajov − Σ nákladov) – variant A vo výpise skriptu",
            "dph": "ANALYZA R4: DPH = zaokrúhlená suma s DPH − zaokrúhlený základ (doklad vždy sedí); v moduloch aj v zákazke. "
                   "Stavba: 10939.11 − 8893.58 = 2045.53 (round(základ × 0,23) by dalo 2045.52)",
            "sDphModulu": "round(nezaokrúhlený predaj × (1 + sadzba)); Stavba: 10939.11 (z round(predaj) by vyšlo 10939.10)",
            "splatky": "podiel × nezaokrúhlená suma s DPH, zaokrúhliť; posledná = zaokrúhlená suma s DPH − Σ predchádzajúcich",
        },
        "sadzbaDph": ds(sadzba),
        "moduly": moduly,
        "zakazka": {
            "bezDph": d2(sum_p), "dph": d2(dph_r4(sum_p, sadzba)), "sDph": d2(sum_p * (1 + sadzba)), "zisk": d2(sum_p - sum_n),
            "naklad": d2(sum_n), "sadzba": ds(sadzba),
            "bezDphNezaokruhlene": ds(sum_p), "nakladNezaokruhleny": ds(sum_n),
            "bezRezie": {"bezDph": d2(sum_p - rez[1]), "naklad": d2(sum_n - rez[0]), "zisk": d2(sum_p - rez[1] - sum_n + rez[0])},
            "rezia": {"predaj": d2(rez[1]), "naklad": d2(rez[0]), "zisk": d2(rez[1] - rez[0])},
            "prirazka": ds(((sum_p - sum_n) / sum_n).quantize(Decimal("1e-6"), ROUND_HALF_UP)),
        },
        "stavba": {
            "sekcie": sek,
            "sDph": d2(sdph), "dph": d2(dph_r4(p, sadzba)),
            "splatky": [d2(spl1), d2(r2(sdph) - spl1)],
            "ciel9000": {"prirazka": ds(((Decimal("9000") / n) - 1).quantize(Decimal("1e-10"), ROUND_HALF_UP)),
                         "prirazkaZobrazena": "21.44", "predaj": "9000.00"},
        },
        "alternativy": alt,
    }


if __name__ == "__main__":
    sys.exit(main())
