# MacGuyver (v repozitári „Rozpočet v2“) – pravidlá pre vývoj

Interná aplikácia, ktorá nahrádza Excel rozpočet firmy na rekonštrukcie a zariadenie bytov. Celé UI, hlášky, e-maily, komentáre v kóde a správy commitov sú po slovensky.

## Čo si prečítať

| Súbor | Na čo |
|---|---|
| `docs/KONCEPT-3.md` | **záväzné zadanie rozhrania** (sprievodca krok za krokom: vzhľad, rám, obrazovky, rozhodnutia) |
| `docs/dizajn/koncept-3/navrh-sprievodca.dc.html` | **schválená predloha** vzhľadu, textov a postupu |
| `docs/KONCEPT-2.md` | dáta a pravidlá (Správa, cenník, konfigurátor ako výber z cenníka, ponuka a verzie) |
| `docs/ANALYZA.md` | rozhodnutia, architektúra (rozhranie prekonal Koncept 3) |
| `docs/analyza/excel.md`, `excel-sucty.json`, `excel-mapovanie.json` | rozbor Excelu, zlaté súčty, mapovanie importu |
| `docs/dizajn/artboardy/` | pôvodný dizajn prototypu – **iba história**, vzhľad a cestu nahradil Koncept 3 |

Pri rozpore platí: Koncept 3 a jeho predloha pre rozhranie (vzhľad, texty, postup), pôvodné zadanie pre logiku a zlaté testy, staršie dokumenty len tam, kde prvé dva mlčia. Každý rozpor, ktorý nie je rozhodnutý v `docs/KONCEPT-3.md` alebo `docs/ANALYZA.md`, nahlás koordinátorovi a nerozhoduj ho potichu.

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

Next.js (App Router, Server Components, Server Actions) · TypeScript strict · Tailwind CSS v4 · PostgreSQL 16 + Drizzle ORM · Better Auth · decimal.js · Zod · @anthropic-ai/sdk · Playwright (testy aj PDF) · ExcelJS · Vitest. (anime.js a three.js s 3D maketou Koncept 3 zrušil.)

Vždy najnovšia stabilná verzia. Viaceré vyšli po tom, čo si sa učil – API si over v oficiálnej dokumentácii alebo v `node_modules`, nehádaj z pamäti.

## Štruktúra (jedna aplikácia, nie monorepo)

```
app/            layout, globals.css (tokeny Konceptu 3), not-found, (rozpocet)/…, (ucet)/prihlasenie, api
components/     ui (prvky) · ram (horná lišta, pás krokov, spodná lišta) · zakazky · vyber-konfiguratorov (krok 1)
                · vymery (krok 2) · modul (krok 3 skladanie a tabuľka) · ponuka (krok 4) · asistent · sprava
                · nastavenia · pouzivatelia · ucet · sprievodca · shell (obchod, paleta, téma)
lib/kalkulacia  čistý výpočtový engine (decimal.js), format.ts (sk-SK)
lib/store       stav zákazky na klientovi + história (Vrátiť zmenu, Ctrl Z)
lib/db          schéma Drizzle, dotazy, migrácie
lib/operacie    Zod schémy operácií + ich aplikovanie (zdieľa klient, server, AI)
lib/pohlady     čisté pohľady obrazoviek (texty, zoznamy, súhra krokov)
lib/konfigurator kroky skladania, karty, skoky na položku
lib/ai          Claude API, nástroje, prompty
lib/import      importér Excelu a seed
lib/export      PDF a XLSX
lib/klient      objekt ponuky pre klienta (bez interných údajov)
public/assets   ikony/ikona-NN.webp (01–18, ilustrácie dlaždíc)
```

## Pravidlá kódu

- Peniaze a množstvá iba cez `decimal.js`, nikdy `number`. Cez hranicu server ↔ klient idú ako reťazce. V DB `numeric` (ceny MJ 4 desatinné miesta, množstvá 3).
- Výpočty robí výhradne `lib/kalkulacia`. Komponenty, server actions ani AI si nič nepočítajú samy.
- Každá zmena dát je **operácia** z `lib/operacie` (ručná úprava, Späť, AI návrh aj plán sprievodcu). Na serveri sa ukladá v jednej transakcii s kontrolou verzie riadku a zápisom do AuditLogu (zdroj „ručne“ alebo „AI“).
- Nákupné ceny, prirážky a zisk sa do náhľadu pre klienta ani do PDF nedostanú: tie sa vykresľujú z objektu, ktorý tieto polia vôbec nemá (zostavuje ho server).
- Vzhľad a texty sú podľa Konceptu 3 a jeho predlohy: jedna úloha a jeden hlavný čin na obrazovke, biele pozadie, jedno písmo (Inter), čierna a jedna modrá, tenké rámiky, žiadne tiene ani farby skupín. Prvky ber z `components/ui` (Button, Dialog, Pole, KartaPolozky, Rozbalenie, PonukaAkcii …) a rám z `components/ram`; čo chýba, poskladaj z nich a z tokenov v `app/globals.css`.
- Názvy v doméne po slovensky bez diakritiky podľa Handoffu (`Polozka`, `Modul`, `prirazka`, `nakupMj`, `rezim`).
- Prístupnosť: skutočné `button`/`a`/`label`, viditeľný focus, ovládanie klávesnicou, kontrast WCAG 2.2 AA.
- Pohyb: žiadne nábehy ani animácie čísel; iba prechod farby / rámika do 150 ms a rozbalenie do 200 ms, pri `prefers-reduced-motion` nič.
- Interné údaje (náklad, prirážka, zisk) sa ukazujú až po zapnutí „Zobraziť náklad a zisk“ – jedna voľba pre celú aplikáciu (`lib/interne-udaje.ts`, kľúč `macguyver.interne-udaje`).
- V aplikácii nesmie ostať žiadny odkaz `/_blob/`.

## Pred odovzdaním práce

```bash
nice -n 15 corepack pnpm typecheck && nice -n 15 corepack pnpm lint && nice -n 15 corepack pnpm test
```

Všetko musí prejsť. Commituj po menších logických krokoch so zrozumiteľnou správou v slovenčine. V správe o výsledku napíš pravdivo, čo je hotové, čo nie a prečo, a čo si neoveril.
