#!/usr/bin/env python3
"""
Statické rezy písiem pre PDF ponuku (lib/export/pdf/pisma/*.woff2) z variabilných písiem app/pisma.

Chromium (Skia) vkladá variabilné písma do PDF ako Type 3 (obrysy bez hintingu, väčší súbor, horšie vyhľadávanie
textu v niektorých prehliadačoch PDF). Statické rezy vloží ako TrueType s podmnožinou znakov.

Spustenie z koreňa repozitára (potrebuje fontTools a brotli, na serveri sú):
    python3 scripts/pisma-pdf.py
Licencia: SIL OFL 1.1 (lib/export/pdf/pisma/OFL-Inter.txt, OFL-Sora.txt) – úprava (inštancia rezu) je dovolená,
písma nemajú vyhradený názov.

Pozor: variabilné písma Inter a Sora už v app/pisma nie sú (aplikácia má od Vzhľadu B písmo Manrope). Hotové rezy
v lib/export/pdf/pisma sa nemenia; ak ich treba vyrobiť znova, variabilné súbory (podmnožiny latin a latin-ext
z Google Fonts) najprv vráť z histórie repozitára (commit 0601db5, app/pisma/inter-*.woff2 a sora-*.woff2).
"""
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

KOREN = Path(__file__).resolve().parent.parent
ZDROJ = KOREN / "app" / "pisma"
CIEL = KOREN / "lib" / "export" / "pdf" / "pisma"

REZY = {
    "inter": [400, 500, 600],
    "sora": [700, 800],
}

CIEL.mkdir(parents=True, exist_ok=True)
for rodina, vahy in REZY.items():
    for podmnozina in ("latin", "latin-ext"):
        zdroj = ZDROJ / f"{rodina}-{podmnozina}.woff2"
        for vaha in vahy:
            pismo = TTFont(zdroj)
            staticke = instancer.instantiateVariableFont(pismo, {"wght": vaha}, updateFontNames=False)
            staticke.flavor = "woff2"
            cesta = CIEL / f"{rodina}-{vaha}-{podmnozina}.woff2"
            staticke.save(cesta)
            print(cesta.relative_to(KOREN), cesta.stat().st_size)
