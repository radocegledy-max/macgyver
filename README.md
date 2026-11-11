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
nice -n 15 corepack pnpm test                # Vitest: jednotkové testy + integračné *.db.test.ts nad testovacou DB
nice -n 15 corepack pnpm test:pokrytie       # Vitest s pokrytím v8; lib/kalkulacia/** musí mať 100 %

nice -n 15 corepack pnpm build               # standalone build + skopírovanie public/ a .next/static/
PORT=3320 corepack pnpm start                # spustí .next/standalone/server.js na 127.0.0.1:$PORT
nice -n 15 corepack pnpm test:e2e            # Playwright 1440 / 1024 / 390 px; sám spustí a ukončí `pnpm start`

corepack pnpm db:generate                    # nová migrácia zo schémy lib/db/schema (súbory do gitu)
corepack pnpm db:migrate                     # migrácie ostrej DB (DATABASE_URL) – pri nasadení
corepack pnpm db:migrate:test                # migrácie testovacej DB (DATABASE_URL_TEST)
corepack pnpm db:test:obnov                  # vymaže a zmigruje testovaciu DB (iba názov …_test)
corepack pnpm db:seed                        # vzorová zákazka z docs/zdroj (ostrá DB, po db:migrate; opakovanie nič nezmení)
corepack pnpm db:seed:test                   # to isté do testovacej DB
corepack pnpm vytvor-admina <e-mail> "<Meno>"  # prvý admin (heslo vypíše raz); --test = testovacia DB
```

- E2E testy proti už bežiacemu serveru: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3320 corepack pnpm test:e2e`. Prehliadač je spoločné Chromium v `/srv/macguyver/browsers`.
- Tokeny dizajnu sú v `app/globals.css` (1 : 1 z `docs/dizajn/artboardy/rozpocet.css`, zhodu stráži `app/globals.test.ts`). Téma: `useTema()` z `components/shell/ThemeProvider.tsx`. Cesty k assetom: `lib/assety.ts`.
- `GET /api/zdravie` → `{ ok, db, verzia, cas }` (verzia = krátky git hash z buildu alebo `APP_VERZIA`; nedostupná DB → 503).
- Databáza: schéma `lib/db/schema`, klient `db()` z `lib/db/klient.ts`, typy riadkov `lib/db/typy.ts`. `next dev` a Vitest idú vždy na `DATABASE_URL_TEST`; do ostrej DB zapisuje iba produkčný server a `db:migrate`.
- Dátová vrstva: `lib/data` (iba server). Aktívna zákazka a verzia sú v cookie `rozpocet.zakazka` (`/zakazky/[id]` ju nastaví), `nacitajAktivnyRozpocet()` vráti rozpočet, verzie riadkov a právo upravovať; zápis zákaziek a verzií v `lib/data/zakazky.ts` a `lib/data/verzie.ts`, ukladanie operácií `ulozDavku` v `lib/data/ukladanie.ts`. Jadro bez stráží (pre skripty a testy) je v `lib/data/jadro`. Skripty, ktoré importujú kód z `lib/` s aliasom `@/`, bežia so zavádzačom `scripts/zavadzac.mjs` (pozri `db:seed`).
- Prihlásenie: Better Auth (`lib/auth`). Každý layout, stránka, route handler a server action volá stráž z `lib/auth/straz.ts` (`vyzadujPouzivatela`, `vyzadujRolu`, `vyzadujUpravu`, `smieUpravovat`); `proxy.ts` iba presmeruje bez cookie a posiela CSP s nonce.
- Vo vývoji sa prihlásite účtom z testovacej DB: `corepack pnpm vytvor-admina vy@firma.sk "Meno" --test`.
- E2E: každý test je predvolene prihlásený ako rozpočtár (spoločná príprava `e2e/priprava`); iná rola `test.use({ storageState: STAV_PRIHLASENIA.admin })`, bez prihlásenia `BEZ_PRIHLASENIA`. Testy s prihlasovaním cez formulár importujú `test` z `e2e/priprava/test` (vlastná IP kvôli obmedzeniu pokusov).
- Dokumentácia nainštalovanej verzie Next.js je v `node_modules/next/dist/docs/` (pozri `AGENTS.md`).
