# Modul „1 · Stavba – práca“ – vzor pre konfigurátory 2 – 18

Stavba je zatiaľ jediný konfigurátor s obsahom (ANALYZA R41). Moduly 2 – 18 majú rovnaký rám, hlavičku so živými
súčtami a dáta v DB, ale namiesto mriežky zástupný blok (`ZastupnyObsahModulu`). Tento dokument hovorí, čo zo Stavby
sa dá použiť znova bez zmeny, čo je pre Stavbu špecifické a ako postaviť ďalší modul.

Záväzné ostáva: `docs/PRAVIDLA-VYVOJA.md` (pravidlá kódu), dizajn `docs/dizajn/artboardy/Main.dc.html` (Stavba = riadky 362 – 668),
rozhodnutia `docs/ANALYZA.md` §4 a architektúra §5.

## Ako je Stavba poskladaná

```
app/(rozpocet)/(hub)/modul/[kod]/page.tsx     server: aktívna zákazka; Stavba → KonfiguratorStavby, inak RamModulu + zástupný blok
└─ KonfiguratorStavby                          StavbaProvider okolo celého rámu (stav vidí hlavička aj asistent)
   └─ RamModulu → RamKonfiguratora             prekrytie nad rozcestníkom, zdieľaný prechod z dlaždice, Esc, hlavička
      ├─ ModuleHeader + LiveTotals             názov, stav, súčty modulu z enginu (pretáčajú sa)
      ├─ Stavba                                obsah pod hlavičkou
      │  ├─ MarkupControl · ViewToggle · UndoButton     lišta: prirážka modulu, Interné / Pre klienta, Späť
      │  ├─ StavUkladania · UpozorneniePrirazky          tiché riadky (ukladá sa, konflikt, pod minimom)
      │  ├─ VymeryBytu (VymeraChip)                      čipy výmer, väzby, zvýraznenie riadkov
      │  ├─ SectionCard → ItemRow → ItemCell / ItemDetail / PriceModeEditor / GhostRow
      │  └─ NotesCard · TermCard · PaymentsTimeline      spodné karty
      └─ slot plavajuce: MiestoAsistenta → AsistentStavby (AssistantFab, AssistantPanel)
   náhľad pre klienta: NahladPreKlientaVObchode → ClientPreview (objekt zo servera bez nákupu a prirážok)
```

Dáta tečú vždy rovnako (ANALYZA §5): komponent → **operácia** (`lib/operacie`) → **obchod** (`lib/store`, optimisticky,
história Späť / Znova) → engine (`lib/kalkulacia`) prepočíta súčty → `ulozDavku` na serveri (transakcia, verzia riadku,
AuditLog). Komponenty nič nepočítajú, iba formátujú výsledok enginu.

## Čo je generické (použiť znova bez zmeny)

| Časť | Kde | Poznámka |
|---|---|---|
| Rám a prekrytie | `components/modul/RamModulu.tsx`, `RamKonfiguratora.tsx`, `ModuleHeader.tsx`, `LiveTotals.tsx` | hlavička a súčty už idú pre všetkých 18 modulov z `pohladHlavickyModulu` (`lib/pohlady/rozcestnik.ts`); obsah je `children`, nábeh `data-rise`, plávajúce prvky slot `plavajuce` |
| Obchod rozpočtu | `lib/store` (`vytvorObchod`, `useRozpocet`, `useVysledok`, `useObchod`), `components/shell/ObchodRozpoctu.tsx` | jeden obchod pre celú zákazku (všetky moduly, výmery, lišta); `vykonaj(operacie, { znacka })` = jeden krok Späť, front ukladania, konflikty, režim iba na čítanie |
| Operácie | `lib/operacie` | `zapisBunku(r, kod, kluc, text)` už pozná všetky kľúče buniek pre ľubovoľný modul (`q:`, `c:`, `s:`, `om:`, `fp:`, `lp:`, `rb:`, `vy:`, `do:`, `nt:`, `mk:m`, `pl:`, `pu:`, `note:`, `v:`); `pridajPolozku`, `upravModul`, `zmenTermin`, `pridajPoznamku` / `odstranPoznamku`, `pridajSplatkuDoSuctu` / `odstranSplatku`, `zmenRezim`, `vratVazbu`, `vlozZoSchranky`, `cielovaPrirazka`; 100 % pokrytie |
| Engine | `lib/kalkulacia` | `vypocitajZakazku` počíta všetky moduly (sekcie, upozornenia, splátky, výmery a väzby); modul nič nové nepotrebuje, kým nemá nový režim ceny |
| Pole | `components/modul/Pole.tsx` (`Pole`, `PoleTextu`) | rozpracovaný text, potvrdenie pri blur / Enter, Esc zahodí, F2 režim úpravy, focus (aj kliknutím) označí celý text bez časovača |
| Mriežka a klávesnica | `lib/konfigurator/mriezka.ts`, obsluha `naKlaves` / `naVlozenie` v `Stavba.tsx` | bunky s `data-r` / `data-c`; Enter / šípky / F2 / vloženie stĺpca zo schránky ako jeden krok |
| Sekcia, riadok, detail | `SectionCard.tsx`, `ItemRow.tsx`, `ItemCell.tsx`, `ItemDetail.tsx`, `lib/konfigurator/riadok.ts` | sekcia s počtom, „bez ceny“, podielom a sumami; riadok so štítkami stavu (väzba, prepísané, vlastná prirážka, pevná cena, cenník, bez ceny, mimo súčtu); detail s výkresom, dodávateľom a internou poznámkou; „Pridať položku“ (R23) |
| Režimy ceny | `PriceModeEditor.tsx` | inherit / own / fixed / list (R7) – zápis cez kľúče `om:`, `fp:`, `lp:`, `rb:` a `zmenRezim` |
| Výmery a väzby | `VymeraChip.tsx` (`VymeryBytu`), `lib/konfigurator/vymery.ts`, `lib/kalkulacia/vymery.ts` | výmery sú na zákazke, nie na module – každý modul môže položky naviazať (`vazba`); čip zvýrazní naviazané riadky |
| Spodné karty | `NotesCard.tsx`, `TermCard.tsx`, `PaymentsTimeline.tsx` | poznámky, termín a splátky modulu (pridať / odobrať, súčet 100 % kontroluje engine) – závisia iba od `kod` |
| Lišta | `MarkupControl.tsx` (prirážka modulu, posuvník = jeden krok), `ViewToggle.tsx`, `UndoButton.tsx`, `StavUkladania.tsx`, `UpozorneniePrirazky.tsx` | |
| Asistent | `components/asistent/*`, `lib/asistent/*`, `lib/ai/*` | panel kontroly a príkazov, návrhy cien (duchový riadok `GhostRow`), súvislosti; trasy `/api/ai/asistent`, `/api/ai/prikaz`, `/api/ai/navrhy-cien` berú `modul` v tele – fungujú pre ľubovoľný kód |
| Náhľad pre klienta | `ClientPreview.tsx`, `lib/klient/zostav.ts`, `lib/klient/akcie.ts` (`nahladModuluPreKlienta(kod)`) | objekt pre klienta zostavuje server a nemá nákup, prirážku ani zisk (R40) |
| Export | `lib/export/pdf`, `lib/export/xlsx`, trasy `/api/export/pdf?modul=<kod>`, `/api/export/xlsx` | PDF modulu aj celej ponuky z toho istého objektu ako náhľad |
| Skoky | `lib/konfigurator/skoky.ts`, `useSkokVStavbe.ts` | skok na riadok, ďalšia položka bez ceny, pridanie položky zvonka (paleta Ctrl K, rozcestník, Výmery) |

## Čo je špecifické pre Stavbu

- **Kód modulu natvrdo:** `KOD_STAVBY = 'stavba-praca'` (`lib/konfigurator/stavba.ts`) používa `StavbaProvider`
  (`const kod = KOD_STAVBY`), `KonfiguratorStavby`, stránka `modul/[kod]`, `useSkokVStavbe`, `ObchodRozpoctu`
  (položky Stavby v palete Ctrl K) a `VymeryZakazky` (skok na položku a zápis výmery). Skoky
  (`lib/konfigurator/skoky.ts`) majú jedného spracovateľa – otvorenú Stavbu.
- **Stĺpce mriežky:** Množstvo · Nákup / MJ · Predaj / MJ (`data-c` 0 – 2), šírky `MRIEZKA_RIADKU` /
  `MRIEZKA_HLAVICKY` v `ItemRow.tsx` (< 768 px karta, od 768 px 7 stĺpcov, od 1 280 px 8). Iné hárky Excelu majú
  ďalšie stĺpce (`udaje`: miestnosť, výrobca, rozmer, kód produktu … – `docs/analyza/excel-mapovanie.json`); tie sa
  dnes zobrazia iba v náhľade pre klienta.
- **Pravidlá súvislostí:** `lib/ai/suvislosti.ts` – stierkovanie → penetrácia, obklad → špárovanie a silikón,
  dlažba → nivelizácia, sprcha → hydroizolácia; každé pravidlo má `moduly: ['stavba-praca']`.
- **Krátke názvy výmer** v čipoch výrazu (`KRATKE_NAZVY` v `lib/konfigurator/vymery.ts`: Steny, Stropy, Laminát …)
  a väzby položiek vzoru (`VAZBY_STAVBY`, `VYMERY_VZORU` v `lib/import/vzor.ts`).
- **Vzorová zákazka:** Stavba sa seeduje z `docs/zdroj/stavba.seed.json` s väzbami a poznámkami podľa dizajnu
  (`vzorovaZakazkaZExcelu`); ostatné moduly sú čistý import hárku.
- **Úvodné položky sprievodcu:** pravidlá zúženia podľa rozsahu (`lib/ai/rozsah-odhadu.ts`) sú napísané nad
  sekciami a predmetmi vzoru každého modulu – nový obsah modulu ich nemení, nové sekcie vzoru však treba zaradiť.
- **Asistent** je zapojený iba v `KonfiguratorStavby` (slot `plavajuce`) a `AsistentStavby` číta `useStavba()`.

## Ako pridať ďalší modul

1. **Kód a názov** sú hotové v `lib/moduly.ts` (R19). Dáta modulu už existujú (import Excelu, `lib/import/konfiguracia.ts`).
2. **Zovšeobecni kontext:** `StavbaProvider` dostane `kod` ako prop (namiesto `KOD_STAVBY`) – zvyšok kontextu je
   na kóde nezávislý. Premenovanie na `KonfiguratorProvider` / `useKonfigurator` je vhodné, ale nie nutné.
3. **Komponent konfigurátora:** podľa `KonfiguratorStavby` – `Provider kod={…}` → `RamModulu kod={…}` → obsah
   (`Stavba` sa dá použiť priamo, ak modulu stačia stĺpce Stavby; inak vlastná kópia s inými stĺpcami).
4. **Stránka:** v `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` vetva pre nový kód (alebo mapa kód → komponent),
   s `asistent={<AsistentStavby />}` a `nahladPreKlienta={<NahladPreKlientaVObchode kod={kod} />}`.
5. **Stĺpce:** ak sú iné, nová mriežka (`MRIEZKA_RIADKU`), `ItemCell` so `stlpec` a kľúče buniek. Nový stĺpec, ktorý sa
   ukladá, potrebuje kľúč v `zapisBunku` (`lib/operacie/bunka.ts`) s testom (pokrytie 100 %) a pole v schéme
   (`lib/operacie/schemy.ts`, prípadne `udaje`).
6. **Skoky a paleta:** spracovateľ skokov (`registrujStavbu` / `poziadajStavbu`) a položky palety v `ObchodRozpoctu`
   rozšír o kód modulu; dnes vedú iba do Stavby.
7. **Súvislosti:** pravidlá pre modul pridaj do `lib/ai/suvislosti.ts` (`moduly: [kod]`), alebo nič (kontrola potom
   ukáže iba upozornenia enginu).
8. **Testy:** jednotkové pre nové čisté funkcie, E2E podľa `e2e/stavba.spec.ts` (súčty zo zlatých testov
   `docs/analyza/excel-sucty.json`, mriežka, detail, spodné karty, Späť, uloženie po obnovení, Len na čítanie,
   rozloženie 1440 / 1024 / 390). Zástupný text modulu (`zastupnyTextModulu`) a test, ktorý ho čaká, odstráň.
