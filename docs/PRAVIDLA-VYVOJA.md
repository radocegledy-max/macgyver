# Rozpočet v2 (MacGuyver) – pravidlá pre vývoj

Interná aplikácia, ktorá nahrádza Excel rozpočet firmy na rekonštrukcie a zariadenie bytov. Celé UI, hlášky, e-maily, komentáre v kóde a správy commitov sú po slovensky.

## Čo si prečítať

| Súbor | Na čo |
|---|---|
| `docs/ANALYZA.md` | rozhodnutia, architektúra, plán práce |
| `docs/analyza/dizajn.md` | rozbor dizajnu s odkazmi na riadky `Main.dc.html` |
| `docs/analyza/excel.md`, `excel-sucty.json`, `excel-mapovanie.json` | rozbor Excelu, zlaté súčty, mapovanie importu |
| `docs/dizajn/artboardy/` | **záväzný dizajn** (`Main.dc.html`, `Handoff.dc.html`, `rozpocet.css`) |

Pri rozpore platí: dizajn pre vzhľad a texty, pôvodné zadanie pre logiku a zlaté testy, staršie podklady len tam, kde prvé dva mlčia. Každý rozpor, ktorý nie je rozhodnutý v `docs/ANALYZA.md`, nahlás koordinátorovi a nerozhoduj ho potichu.

## Server je zdieľaný a ostrý

Na tomto stroji bežia ďalšie produkčné weby (ESPRO, Drevessio a iné). Preto:

- Pracuj iba v `/home/obrazkovo/MacGuyver` (prípadne vo svojom worktree), v `/srv/macguyver` a vo svojom scratch priečinku.
- **Nikdy** nemeň nginx, Hestiu, systemd, cron, firewall, SSH ani iné weby a databázy. Nič neinštaluj do systému (`apt`, `npm -g`, `corepack enable`). Ak niečo také treba, napíš to koordinátorovi.
- Ťažké príkazy (build, testy, Playwright) spúšťaj s nízkou prioritou: `nice -n 15 …`. Nespúšťaj ich viac naraz.
- Po sebe vždy ukonči vývojový server aj prehliadače, ktoré si spustil.

## Prostredie

```bash
export PATH=/opt/node22/bin:$PATH                       # Node 22
export PLAYWRIGHT_BROWSERS_PATH=/srv/macguyver/browsers # spoločné Chromium (testy aj PDF)
corepack pnpm <príkaz>                                  # pnpm (verzia z package.json), nie globálne
```

- Porty: **3310 a 3311 sú produkcia – nedotýkať sa.** Vývoj a testy iba na `127.0.0.1:3320–3329` (svoj port dostaneš v zadaní).
- Databáza: `DATABASE_URL` je ostrá databáza `macguyver`, `DATABASE_URL_TEST` je `macguyver_test`. Testy smú zapisovať iba do testovacej. Iné databázy na serveri sú tabu. Triedenie textu je `C.UTF-8`; kde treba slovenské poradie, použi `COLLATE "sk-x-icu"`.
- `.env` je mimo gitu a obsahuje tajomstvá: nevypisuj ho, necituj ho v správach ani v logoch. Nové premenné pridaj do `.env.example` (bez hodnôt) a nahlás koordinátorovi.
- Časové pásmo servera je UTC a nemení sa. Aplikácia počíta a zobrazuje čas v `Europe/Bratislava`.

## Technológie

Next.js (App Router, Server Components, Server Actions) · TypeScript strict · Tailwind CSS v4 · anime.js v4 · three.js + @react-three/fiber + drei · PostgreSQL 16 + Drizzle ORM · Better Auth · decimal.js · Zod · @anthropic-ai/sdk · Playwright (testy aj PDF) · ExcelJS · Vitest.

Vždy najnovšia stabilná verzia. Viaceré vyšli po tom, čo si sa učil – API si over v oficiálnej dokumentácii alebo v `node_modules`, nehádaj z pamäti.

## Štruktúra (podľa `Handoff.dc.html`, jedna aplikácia, nie monorepo)

```
app/            layout, globals.css, (rozpocet)/…, prihlasenie, nastavenia, api
components/     shell · hub · modul · asistent · zhrnutie · ui
lib/kalkulacia  čistý výpočtový engine (decimal.js), format.ts (sk-SK)
lib/anim        useAnime, useRoll, useSharedTransition
lib/store       stav modulu na klientovi + história (Ctrl Z)
lib/db          schéma Drizzle, dotazy, migrácie
lib/operacie    Zod schémy operácií + ich aplikovanie (zdieľa klient, server, AI)
lib/ai          Claude API, nástroje, prompty
lib/import      importér Excelu a seed
lib/export      PDF a XLSX
public/assets   ikony/ikona-NN.webp · maketa/byt-maketa.{webp,glb} · maketa/byt-maketa-textura.webp
```

## Pravidlá kódu

- Peniaze a množstvá iba cez `decimal.js`, nikdy `number`. Cez hranicu server ↔ klient idú ako reťazce. V DB `numeric` (ceny MJ 4 desatinné miesta, množstvá 3).
- Výpočty robí výhradne `lib/kalkulacia`. Komponenty, server actions ani AI si nič nepočítajú samy.
- Každá zmena dát je **operácia** z `lib/operacie` (ručná úprava, Späť, AI návrh aj plán sprievodcu). Na serveri sa ukladá v jednej transakcii s kontrolou verzie riadku a zápisom do AuditLogu (zdroj „ručne“ alebo „AI“).
- Nákupné ceny, prirážky a zisk sa do náhľadu pre klienta ani do PDF nedostanú: tie sa vykresľujú z objektu, ktorý tieto polia vôbec nemá (zostavuje ho server).
- Vzhľad sa prenáša z `Main.dc.html` 1 : 1 vrátane tried Tailwindu a textov. Nevymýšľaj komponenty ani texty, ktoré dizajn má. Čo dizajn nemá, poskladaj z jeho existujúcich prvkov a tokenov.
- Názvy v doméne po slovensky bez diakritiky podľa Handoffu (`Polozka`, `Modul`, `prirazka`, `nakupMj`, `rezim`).
- Prístupnosť: skutočné `button`/`a`/`label`, viditeľný focus, ovládanie klávesnicou, kontrast WCAG 2.2 AA.
- Animácie iba cez `useAnime` (rešpektuje `prefers-reduced-motion`, pri odpojení `revert()`, skrytý počiatočný stav nastavuje skript, nie CSS).
- V aplikácii nesmie ostať žiadny odkaz `/_blob/`.

## Pred odovzdaním práce

```bash
nice -n 15 corepack pnpm typecheck && nice -n 15 corepack pnpm lint && nice -n 15 corepack pnpm test
```

Všetko musí prejsť. Commituj po menších logických krokoch so zrozumiteľnou správou v slovenčine. V správe o výsledku napíš pravdivo, čo je hotové, čo nie a prečo, a čo si neoveril.
