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

## Vývoj

Pravidlá sú v `docs/PRAVIDLA-VYVOJA.md` (zdieľaný ostrý server: iba `127.0.0.1:3320–3329`, ťažké príkazy cez `nice -n 15`, po sebe všetko ukončiť).

```bash
export PATH=/opt/node22/bin:$PATH
corepack pnpm install                        # závislosti (pnpm z poľa packageManager)
PORT=3320 corepack pnpm dev                  # vývojový server na 127.0.0.1:$PORT (predvolene 3320)

nice -n 15 corepack pnpm typecheck           # next typegen + tsc
nice -n 15 corepack pnpm lint                # ESLint (flat config, eslint-config-next)
nice -n 15 corepack pnpm test                # Vitest (jednotkové testy, prostredie node)
nice -n 15 corepack pnpm test:pokrytie       # Vitest s pokrytím v8; lib/kalkulacia/** musí mať 100 %

nice -n 15 corepack pnpm build               # standalone build + skopírovanie public/ a .next/static/
PORT=3320 corepack pnpm start                # spustí .next/standalone/server.js na 127.0.0.1:$PORT
nice -n 15 corepack pnpm test:e2e            # Playwright 1440 / 1024 / 390 px; sám spustí a ukončí `pnpm start`
```

- E2E testy proti už bežiacemu serveru: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3320 corepack pnpm test:e2e`. Prehliadač je spoločné Chromium v `/srv/macguyver/browsers`.
- Tokeny dizajnu sú v `app/globals.css` (1 : 1 z `docs/dizajn/artboardy/rozpocet.css`, zhodu stráži `app/globals.test.ts`). Téma: `useTema()` z `components/shell/ThemeProvider.tsx`. Cesty k assetom: `lib/assety.ts`.
- `GET /api/zdravie` → `{ ok, verzia, cas }` (verzia = krátky git hash z buildu alebo `APP_VERZIA`).
- Dokumentácia nainštalovanej verzie Next.js je v `node_modules/next/dist/docs/` (pozri `AGENTS.md`).
