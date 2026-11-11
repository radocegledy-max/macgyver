# Rozpočet v2

Tento priečinok je koreň repozitára.

## Postup

2. Nahraj balík na server a rozbaľ ho:
   `scp rozpocet.zip root@IP_SERVERA:/opt/`
   `ssh root@IP_SERVERA`
   `cd /opt && unzip rozpocet.zip && cd rozpocet && git init`
4. Pri doméne nastav A záznam na IP servera.
5. Kľúč Claude API vlož sám do súboru `.env` (premenná `ANTHROPIC_API_KEY`). Do chatu ho nepíš.

Voliteľne: artboardy ulož ako PNG do `docs/dizajn/screens/`.

## Obsah

- `docs/dizajn/artboardy/` – záväzný dizajn z dizajnového nástroja (Main.dc.html, Handoff, Dizajnový systém, rozpocet.css, canvas.json)
- `docs/dizajn/assets/` – 19 izometrických ikon, maketa bytu (obrázok), 3D model `byt-maketa.glb` a jeho textúra
- `docs/dizajn/blob-mapa.json` – ktorý súbor zodpovedá odkazu `/_blob/…` v dizajne
- `docs/zdroj/` – opravený aj pôvodný Excel klienta, `stavba.seed.json`, zoznam chýb v Exceli
- `docs/predchadzajuce-prompty/` – staršie zadania (výpočty, AI, nasadenie); pre vzhľad platí iba dizajn
