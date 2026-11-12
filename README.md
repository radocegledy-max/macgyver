# Rozpočet v2 (MacGuyver)

Interná webová aplikácia firmy na rekonštrukcie a zariadenie bytov, ktorá nahrádza Excel rozpočet. Rozpočtár v nej
pripraví zákazku (zo vzoru, prázdnu, z Excelu alebo sprievodcom s AI plánom), upraví položky v konfigurátoroch
1 – 18, vidí živé súčty, prirážku, maržu a zisk, porovná verzie a klientovi pošle ponuku v PDF bez nákupných cien.
AI asistent (Claude API) iba navrhuje – každý návrh sa zobrazí ako rozdiel z výpočtového enginu a zapíše sa až po
Prijať. Celé UI je po slovensky.

- **Obrazovky:** rozcestník s 3D maketou bytu, konfigurátory 1 – 18 (jeden konfigurátor podľa vzoru „1 · Stavba –
  práca“: mriežka, režimy ceny, výmery a väzby, poznámky, termín, splátky, asistent, náhľad pre klienta), Zhrnutie,
  Výmery, Prehľad zákaziek a verzií, sprievodca nového rozpočtu, Nastavenia, Používatelia, Môj účet.
- **Moduly 2 – 18** vedia všetko, čo Stavba: živé súčty a prirážku, štyri režimy ceny, Späť / Znova, skoky z palety
  Ctrl K, zo „Zostáva doriešiť“ aj zo stránky Výmery, asistenta s kontrolami a návrhmi cien a náhľad aj PDF pre klienta. Navyše v každom
  module: ďalšie údaje položky z hárku Excelu (miestnosť, výrobca, materiál / popis, rozmer, kód produktu …) v riadku
  aj v detaile – klient ich vidí v náhľade a PDF; väzba množstva na výmeru zákazky výberom v detaile (rezerva cez
  odvodenú výmeru); ručné pridanie, premenovanie a odstránenie sekcií; odstránenie a presun položky do inej sekcie.
  Návod pre rozpočtára: `docs/moduly/navod.md`.
- **Technológie:** Next.js 16 (App Router, server actions), TypeScript, Tailwind CSS 4, PostgreSQL 16 + Drizzle,
  Better Auth, decimal.js, Zod, Claude API (`@anthropic-ai/sdk`), Playwright (testy aj PDF), ExcelJS, Vitest.
- **Prevádzka:** https://macguyver.napadovo.sk – systemd služba v dvoch striedajúcich sa slotoch za nginx, nočná
  záloha, nasadzovací skript; podrobne v `docs/NASADENIE.md`.

## Dokumentácia

| Súbor | Na čo |
|---|---|
| `docs/PRAVIDLA-VYVOJA.md` | **záväzné pravidlá vývoja** (zdieľaný ostrý server, porty, databázy, pravidlá kódu) |
| `docs/ANALYZA.md` | rozhodnutia k rozporom (R1 – R58), architektúra, dáta, bezpečnosť |
| `docs/NASADENIE.md` | ako aplikácia beží, aktualizácia, zálohy a obnova, logy, čo robiť pri výpadku |
| `docs/moduly/stavba.md` | generický konfigurátor modulov 1 – 18 (Stavba ako vzor): ako je poskladaný, detail riadku, sekcie, údaje položky a väzby, čo ostáva špecifické pre Stavbu |
| `docs/moduly/navod.md` | krátky návod pre rozpočtára: sekcie, položky, údaje, väzba na výmeru a rezerva, čo vidí klient |
| `docs/ODCHYLKY.md` | odchýlky aplikácie od dizajnu (opravené, zámerné, otvorené) a merania prístupnosti |
| `docs/analyza/` | rozbor dizajnu a Excelu, zlaté súčty a mapovanie importu |
| `docs/dizajn/artboardy/` | záväzný dizajn (`Main.dc.html`, `Handoff.dc.html`, `rozpocet.css`) a referenčné snímky |
| `docs/zdroj/` | Excel klienta (vzorová zákazka), `stavba.seed.json`, chyby v Exceli |

## Vývoj

Server je zdieľaný a ostrý: vývoj iba na `127.0.0.1:3320–3329` (3310 a 3311 sú produkcia), ťažké príkazy cez
`nice -n 15` a nie viac naraz, po sebe ukončiť server aj prehliadače. Tajomstvá sú iba v `.env` (vzor `.env.example`).

```bash
export PATH=/opt/node22/bin:$PATH
corepack pnpm install --frozen-lockfile                 # závislosti (pnpm z poľa packageManager)
PORT=3320 corepack pnpm dev                             # vývojový server na 127.0.0.1:$PORT, vždy nad testovacou DB
corepack pnpm vytvor-admina vy@firma.sk "Meno" --test   # účet na prihlásenie vo vývoji (heslo vypíše raz)
```

- `next dev` a Vitest pracujú vždy s `DATABASE_URL_TEST` (databáza `…_test`); do ostrej DB zapisuje iba produkčný
  server, `db:migrate`, `db:seed` a `db:uprac`.
- Výpočty robí iba `lib/kalkulacia` (decimal.js); každá zmena dát je operácia z `lib/operacie` (ručne, Späť, AI aj
  plán sprievodcu); komponenty nič nepočítajú.
- Skripty, ktoré importujú kód z `lib/` s aliasom `@/`, bežia so zavádzačom `scripts/zavadzac.mjs` (pozri `db:seed`).
- Dokumentácia nainštalovanej verzie Next.js je v `node_modules/next/dist/docs/` (pozri `AGENTS.md`).

## Testy

```bash
nice -n 15 corepack pnpm typecheck           # next typegen + tsc
nice -n 15 corepack pnpm lint                # ESLint
nice -n 15 corepack pnpm test                # Vitest: jednotkové + integračné *.db.test.ts nad testovacou DB
nice -n 15 corepack pnpm test:pokrytie       # pokrytie v8; lib/kalkulacia, lib/operacie a lib/store musia mať 100 %
nice -n 15 corepack pnpm build               # standalone build
PORT=3325 nice -n 15 corepack pnpm test:e2e  # Playwright 1440 / 1024 / 390 px; obnoví testovaciu DB, spustí a ukončí server
```

- E2E beží proti zostavenej aplikácii (najprv `build`) nad testovacou DB; AI je vždy z nahraných odpovedí
  `e2e/ai-mock.json`, s `E2E_AI=bez` bez AI. Prihlásenie troch rol pripraví `e2e/priprava`; predvolene je test
  prihlásený ako rozpočtár. Proti bežiacemu serveru: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3320 corepack pnpm test:e2e`.
- Evaluácie AI proti skutočnému Claude API (stoja peniaze, spúšťať zriedka): `corepack pnpm ai:evaluacie` – tri
  prípady sprievodcu a príkaz poradcu, vypíše kontroly a spotrebu; beží iba nad testovacou DB.

## Databáza a údržba

```bash
corepack pnpm db:generate        # nová migrácia zo schémy lib/db/schema (súbory lib/db/migracie do gitu)
corepack pnpm db:migrate         # migrácie ostrej DB – pri nasadení (scripts/deploy.sh)
corepack pnpm db:migrate:test    # migrácie testovacej DB
corepack pnpm db:test:obnov      # vymaže a zmigruje testovaciu DB (iba názov …_test)
corepack pnpm db:seed            # vzorová zákazka z docs/zdroj (opakovanie nič nezmení); db:seed:test do testovacej
corepack pnpm db:uprac           # zmaže dávky ukladania staršie než 30 dní a vybavené AI návrhy staršie než 180 dní
```

Nasadenie (`scripts/deploy.sh`), zálohy (`scripts/zaloha.sh` – každú noc, potom `db:uprac`), obnovu
(`scripts/obnova.sh`) a návrat na predchádzajúcu verziu (`scripts/navrat.sh`) opisuje `docs/NASADENIE.md`.
