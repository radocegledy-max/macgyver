# MacGyver

Interná webová aplikácia firmy na rekonštrukcie a zariadenie bytov, ktorá nahrádza Excel rozpočet (v repozitári
historicky „Rozpočet v2“). Rozpočtár založí zákazku a prejde ju ako sprievodcu v štyroch krokoch – **Konfigurátory ·
Výmery · Skladanie · Ponuka** –, poskladá ponuku z cenníka firmy (s množstvami z výmer bytu), skontroluje ju
a klientovi pošle PDF bez nákupných cien; zmeny robí v ďalších verziách. Majiteľ (Admin) v Správe nastaví cenník,
ceny a prirážky, konfigurátory, texty a údaje firmy do ponuky. Celé UI je po slovensky. Záväzné zadanie rozhrania:
postup a obrazovky `docs/KONCEPT-3.md` (sprievodca krok za krokom), vzhľad, rám a výber položiek `docs/VZHLAD-B.md`
(profesionálny nástroj s tmavým bočným panelom – platí pred KONCEPT-3 §2, §3 a §4.4); dáta a pravidlá sú
z `docs/KONCEPT-2.md`.

- **Rám:** tmavý bočný panel (mimo zákazky Zákazky a Správa, v zákazke štyri kroky, zapnuté konfigurátory so sumou,
  Zákazka spolu a ponuka účtu), pod 1 024 px horná lišta so zásuvkou a pásom krokov; v prvom riadku obsahu Agent
  (na každej obrazovke), Vrátiť zmenu (Ctrl Z) a Hľadať (Ctrl K); v krokoch 1 – 3 spodná lišta Späť / „Ďalej: <čo
  nasleduje>“.
- **Rozpočtár:** Zákazky (tabuľka; Nová zákazka ako krátky dialóg, zo vzoru, z Excelu alebo s AI sprievodcom),
  krok 1 Konfigurátory (výber dlaždicami, nová prázdna zákazka bez výberu), krok 2 Výmery (jednoduché polia,
  odvodené výmery vznikajú samy, „Viac výmer a úpravy“ s tabuľkou), krok 3 Skladanie (záložky sekcií konfigurátora,
  tabuľka položiek cenníka so zaškrtnutím, poľom množstva a obrázkami, hotové zostavy jedným tlačidlom, množstvo
  z výmery, vlastná položka uložiteľná do cenníka, tabuľka ako vedľajší pohľad, agent), krok 4 Ponuka (súčty,
  náklad a zisk na vyžiadanie, kontrola pred odoslaním s opravou, texty ponuky, náhľad pre klienta, PDF, Excel,
  odoslanie a uzamknutie verzie, vydané ponuky) a Údaje zákazky (klient, stav, verzie a porovnanie, vydané ponuky,
  posledné zmeny, archivácia). Agent spraví skript firmy alebo pravidlo bez AI; AI iba navrhuje (zapíše sa až po
  Prijať).
- **Admin – Správa** (v bočnom paneli skupiny Cenník · Konfigurátory · Firma): Položky a ceny (filtre, ceny
  s platnosťou a históriou, obrázky, hromadná zmena, import a export Excel / CSV), Dodávatelia, Ceny a prirážky,
  Konfigurátory (záložky Položky a ceny · Zostavy · Kroky · Prirážka a zobrazenie · Texty ponuky), Jednotky
  a miestnosti (záložky), Firma a ponuka, Používatelia, Agent (skripty, zvyklosti, AI a kredit) a História zmien.
- **Klient** dostane v náhľade a PDF iba predajné ceny a údaje položiek – nikdy nákup, prirážku, zisk, dodávateľa,
  internú poznámku ani obrázky položiek (filtruje server, strážne testy).
- **Technológie:** Next.js 16 (App Router, server actions), TypeScript, Tailwind CSS 4, PostgreSQL 16 + Drizzle,
  Better Auth, decimal.js, Zod, Claude API (`@anthropic-ai/sdk`), Playwright (testy aj PDF), ExcelJS, Vitest. Písmo
  rozhrania Manrope je samohostované (`app/pisma`, licencia SIL OFL 1.1 v `app/pisma/OFL-Manrope.txt`) – za behu sa
  nič nenačítava z cudzích domén; Inter sa v rozhraní od Vzhľadu B nepoužíva. PDF ponuky má vlastné statické rezy
  Inter a Sora (`lib/export/pdf/pisma`, vzhľad PDF sa nemení).
- **Prevádzka:** https://macguyver.napadovo.sk – systemd služba v dvoch striedajúcich sa slotoch za nginx, nočná
  záloha, nasadzovací skript; podrobne v `docs/NASADENIE.md`.

## Dokumentácia

| Súbor | Na čo |
|---|---|
| `docs/dizajn-manual/MACGYVER_Dizajn_Manual.pdf` | **dizajn manuál značky MACGYVER by SPRÁVCOVIA** (logo Skladací meter M, farby Správcovia, SVG/PNG podklady v `public/brand/`, interaktívna verzia v `macgyver-dizajn-manual.html`) |
| `docs/PRAVIDLA-VYVOJA.md` | **záväzné pravidlá vývoja** (zdieľaný ostrý server, porty, databázy, pravidlá kódu) |
| `docs/KONCEPT-3.md` | **záväzné zadanie rozhrania**: sprievodca krok za krokom, obrazovky, rozhodnutia prestavby (vzhľad, rám a výber položiek nahrádza VZHLAD-B) |
| `docs/VZHLAD-B.md` | **záväzné zadanie vzhľadu**: dizajnový systém B, bočný panel, obrazovky, rozhodnutia pri stavbe (§6) |
| `docs/dizajn/koncept-3/` | predlohy: Vzhľad B (`smer-b.png`, `smer-b.dc.html`) a postup Konceptu 3 (`navrh-sprievodca.dc.html`) |
| `docs/KONCEPT-2.md` | dáta a pravidlá: Správa, cenník, konfigurátor ako výber z cenníka, ponuka a verzie (rozhranie prekonal Koncept 3) |
| `docs/AGENT.md` | agent: panel na každej obrazovke, skripty firmy, poradie skript → pravidlo bez AI → AI, zvyklosti, rozhrania a odchýlky (§9) |
| `docs/moduly/navod.md` | **návod pre rozpočtára**: ponuka od prázdnej zákazky po odoslané PDF a novú verziu |
| `docs/moduly/navod-sprava.md` | **návod pre majiteľa a administrátora**: firma, ceny, cenník a obrázky, import, konfigurátory a zostavy, číselníky, používatelia |
| `docs/ANALYZA.md` | rozhodnutia k rozporom (R1 – R59), architektúra, dáta, bezpečnosť |
| `docs/sprava-rozhranie.md` | rozhranie Správy a cenníka pre obrazovky (server actions, typy, chyby, oprávnenia) |
| `docs/moduly/stavba.md` | technický popis kroku 3 (skladanie a tabuľka): sekcie a záložky, tabuľka položiek, výber z cenníka, väzby, súhra s Ponukou |
| `docs/NASADENIE.md` | ako aplikácia beží, aktualizácia, zálohy a obnova, logy, čo robiť pri výpadku |
| `docs/ODCHYLKY.md` | odchýlky od zadania a merania prístupnosti a výkonu po kolách (novšie navrchu; staršie časti prekonané) |
| `docs/analyza/` | rozbor dizajnu a Excelu, zlaté súčty a mapovanie importu |
| `docs/dizajn/artboardy/` | pôvodný dizajn prototypu (história – vzhľad a cestu nahradil Koncept 3) |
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

### Rozhranie (Vzhľad B)

- **Tokeny a globálne štýly:** `app/globals.css` (farby obsahu a bočného panela, tmavý režim, zhustená škála písma
  a polomerov, vzhľad každého checkboxu); hodnoty a kontrast stráži `app/globals.test.ts`. Písmo Manrope načíta
  `app/layout.tsx` cez `next/font/local` zo súborov v `app/pisma` (pôvod a licencia v `app/pisma/README.md`).
- **`components/ram`** – rám aplikácie: `RamAplikacie` (obal), `BocnyPanel` (tmavý panel od 1 024 px: logo, Zákazky
  a Správa s obrazovkami, v zákazke kroky a konfigurátory so sumou, Zákazka spolu, `PonukaUctu`), `HornaListaMobil`
  (pod 1 024 px horná lišta, zásuvka s obsahom panela a pás krokov), `RiadokRamu` (prvý riadok obsahu – kontext
  a nástroje Agent, Vrátiť zmenu, Hľadať; `HlavickaRamu`), `kroky.ts` (kroky zákazky, stav kroku, `kontextTrasy`),
  `RamKontext` (je komponent v ráme – `useVRame`), `Stranka` (obal obsahu, šírka do 1 200 px),
  `SpodnaLista` (lepkavá lišta krokov 1 – 3), `FocusPoPrechode`, `Logo`, `useKrokyZakazky`. Chyby a 404 mimo rámu:
  `components/shell/RamMimoAplikacie.tsx` a `ChybaAplikacie.tsx`.
- **Agent** (`docs/AGENT.md`): `components/agent` (panel Agent – `AgentProvider` v ráme, `AgentPanel`, Uložiť zákazku
  ako skript, Zvyčajne pridávate), `components/sprava/agent` (Správa → Agent), `lib/agent` (kroky skriptu, príkaz,
  spustenie, zvyklosti, server actions), `lib/data/agent` (databáza).
- **`components/ui`** – prvky (export v `components/ui/index.ts`); nové vo Vzhľade B: `HlavickaObrazovky` (prvý riadok
  obsahu a nadpis), `Tabulka` (`Tabulka`, `BoxTabulky`, `TABULKA` – box so skutočným rámikom), `Zaskrtnutie`
  (natívny checkbox s cieľom 44 px), `PoleMnozstva` (pole množstva s MJ), `Zalozky` / `ZalozkyOdkazy` (záložky
  s počtom a bodkou nálezu); ďalej `Button` (varianty `primary`, `secondary`, `quiet`, `link`, `pridat`), `Chip`,
  `TichyBlok`, `Dialog`, `Potvrdenie`, `PonukaAkcii`, `Rozbalenie`, `Pole`, `PoleDatumu`, `VyberSuboru`,
  `DlazdicaVyberu`, `Obrazok`, `Kbd`, `Icon` a ďalšie. Spoločné prvky Správy sú v `components/sprava/prvky.tsx`,
  nastavovacích obrazoviek v `components/nastavenia/spolocne.tsx`.

## Testy

```bash
nice -n 15 corepack pnpm typecheck           # next typegen + tsc
nice -n 15 corepack pnpm lint                # ESLint
nice -n 15 corepack pnpm test                # Vitest: jednotkové + integračné *.db.test.ts nad testovacou DB
nice -n 15 corepack pnpm test:pokrytie       # pokrytie v8; lib/kalkulacia, lib/operacie a lib/store musia mať 100 %
nice -n 15 corepack pnpm build               # standalone build
PORT=3325 nice -n 15 corepack pnpm test:e2e  # Playwright 1440 / 1024 / 390 px; obnoví testovaciu DB, spustí a ukončí server
```

- E2E (`e2e/k4-*.spec.ts`) beží proti zostavenej aplikácii (najprv `build`) nad testovacou DB; `e2e/k4-cesta.spec.ts`
  prejde celú cestu rozpočtára (prázdna zákazka → konfigurátory → výmery → skladanie → Ponuka s kontrolou → PDF →
  odoslanie → nová verzia) pri 1440 a 1024 px, skrátene pri 390 px, a AI sprievodcu s prihlásením. Každý test stráži
  spoločná príprava (`e2e/priprava/test.ts`): žiadne porušenie CSP, cudzia doména ani odkaz prototypu. AI je vždy
  z nahraných odpovedí `e2e/ai-mock.json`, s `E2E_AI=bez` bez AI. Prihlásenie troch rol pripraví `e2e/priprava`;
  predvolene je test prihlásený ako rozpočtár. Proti bežiacemu serveru:
  `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3320 corepack pnpm exec playwright test`.
- Pomocníci E2E (`e2e/priprava/k4*.ts`): `k4.ts` (rám – bočný panel, zásuvka pod 1 024 px, prvý riadok obsahu,
  spodná lišta, Zákazky a kroky zákazky), `k4-kroky12.ts` (krok 1 a 2), `k4-skladanie.ts` (skladanie – dáta
  v testovacej DB, riadok tabuľky položiek, záložky sekcií, ⋯), `k4-ponuka.ts` (Ponuka a Údaje zákazky),
  `k4-sprava.ts` (Správa, účet, paleta a testovacie dáta cenníka) a `k4-nastavenia.ts` (menu Správy v bočnom paneli,
  boxy častí, tabuľka konfigurátorov, paleta).
- **Pozor – testovacia databáza je jedna:** Vitest projekt `databaza` (súbory `*.db.test.ts`, spúšťa ho aj
  `corepack pnpm test`) pred behom **vymaže a zmigruje `DATABASE_URL_TEST`** (`lib/db/testy/globalna-priprava.ts`).
  Nespúšťajte ho súbežne s E2E nad tou istou databázou a po ňom znova spustite prípravu E2E (spustí ju každý nový beh
  Playwrightu – `e2e/priprava/globalna-priprava.ts`: migrácie, používatelia troch rol, vzorová zákazka, Správa
  a prihlásenia); bez nej E2E proti už bežiacemu serveru nemá používateľov ani dáta. Tá istá databáza je pod
  `next dev` – po behu projektu `databaza` treba vývojový účet založiť znova (`vytvor-admina … --test`).
- Evaluácie AI proti skutočnému Claude API (stoja peniaze, spúšťať zriedka): `corepack pnpm ai:evaluacie` – tri
  prípady sprievodcu a príkaz poradcu, vypíše kontroly a spotrebu; beží iba nad testovacou DB.

## Databáza a údržba

```bash
corepack pnpm db:generate        # nová migrácia zo schémy lib/db/schema (súbory lib/db/migracie do gitu)
corepack pnpm db:migrate         # migrácie ostrej DB – pri nasadení (scripts/deploy.sh)
corepack pnpm db:migrate:test    # migrácie testovacej DB
corepack pnpm db:test:obnov      # vymaže a zmigruje testovaciu DB (iba názov …_test)
corepack pnpm db:seed            # vzorová zákazka z docs/zdroj (opakovanie nič nezmení); db:seed:test do testovacej
corepack pnpm db:napln-spravu    # Správa zo vzoru (sekcie, MJ, miestnosti, nastavenia konfigurátorov, 6 úvodných
                                 # zostáv – každá iba raz); nič ručné neprepíše
corepack pnpm db:uprac           # zmaže dávky ukladania staršie než 30 dní, vybavené AI návrhy staršie než 180 dní
                                 # a obrázky cenníka, ktoré nemá žiadna položka (po výmene, odstránení, zmazaní položky)
```

Nasadenie (`scripts/deploy.sh`), zálohy (`scripts/zaloha.sh` – každú noc, potom `db:uprac`), obnovu
(`scripts/obnova.sh`) a návrat na predchádzajúcu verziu (`scripts/navrat.sh`) opisuje `docs/NASADENIE.md`.
