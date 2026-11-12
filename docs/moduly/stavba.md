# Konfigurátor modulov 1 – 18 (vzor „1 · Stavba – práca“)

Všetkých 18 modulov používa jeden generický konfigurátor (ANALYZA R49 – R52). Stavba je jeho inštancia, nie osobitná
vetva kódu; dizajn má artboard iba pre Stavbu (Main.dc.html, riadky 362 – 668), preto pre moduly 2 – 18 platí jej vzor
1 : 1 (triedy, texty, rozostupy). Tento dokument hovorí, ako je konfigurátor poskladaný, čo ostáva špecifické pre
Stavbu a kam patria ďalšie údaje položky.

Záväzné ostáva: `docs/PRAVIDLA-VYVOJA.md` (pravidlá kódu), dizajn `docs/dizajn/artboardy/Main.dc.html`, rozhodnutia
`docs/ANALYZA.md` §4 a architektúra §5.

## Ako je konfigurátor poskladaný

```
app/(rozpocet)/(hub)/modul/[kod]/page.tsx     server: aktívna zákazka; pre každý kód
└─ KonfiguratorModulu kod                      KonfiguratorProvider key={kod} okolo celého rámu (stav vidí hlavička aj asistent)
   └─ RamModulu → RamKonfiguratora             prekrytie nad rozcestníkom, zdieľaný prechod z dlaždice, Esc, hlavička
      ├─ ModuleHeader + LiveTotals             názov, štítok stavu (tlačidlo na ďalšiu položku s upozornením), súčty z enginu
      ├─ Konfigurator                          obsah pod hlavičkou (data-rz="konfigurator" data-modul={kod})
      │  ├─ MarkupControl · ViewToggle · UndoButton     lišta: prirážka modulu, Interné / Pre klienta, Späť
      │  ├─ StavUkladania · UpozorneniePrirazky          tiché riadky (ukladá sa, konflikt, pod minimom)
      │  ├─ VymeryBytu (VymeraChip)                      iba v module s väzbou na výmeru (R50)
      │  ├─ SectionCard → ItemRow → ItemCell / ItemDetail / PriceModeEditor / GhostRow
      │  └─ NotesCard · TermCard · PaymentsTimeline      spodné karty
      └─ slot plavajuce: MiestoAsistenta → AsistentModulu (AssistantFab, AssistantPanel)
   náhľad pre klienta: NahladPreKlientaVObchode kod → ClientPreview (objekt zo servera bez nákupu a prirážok)
```

Dáta tečú vždy rovnako (ANALYZA §5): komponent → **operácia** (`lib/operacie`) → **obchod** (`lib/store`, optimisticky,
história Späť / Znova) → engine (`lib/kalkulacia`) prepočíta súčty → `ulozDavku` na serveri (transakcia, verzia riadku,
AuditLog). Komponenty nič nepočítajú, iba formátujú výsledok enginu.

## Hlavné časti

| Časť | Kde | Poznámka |
|---|---|---|
| Stav konfigurátora | `components/modul/KonfiguratorKontext.tsx` (`KonfiguratorProvider kod`, `useKonfigurator`) | zobrazenie, otvorené sekcie, detail, čip výmery, nové položky, zápis buniek, skoky, akcie palety s názvom modulu; `katalog` = číslo, názov a skupina modulu (`lib/moduly`). `key={kod}` v `KonfiguratorModulu`: iný modul = nový stav, nič nepretečie (dlaždica → modul, riadok Zhrnutia, paleta) |
| Čisté funkcie | `lib/konfigurator/modul.ts` | `predvoleneOtvoreneSekcie` (R51), `polozkySUpozornenim` (R52, pole na focus), `polozkyModulovVPalete` (R52), `nazvyRegionovSekcii` (jedinečné názvy regiónov sekcií) |
| Skoky | `lib/konfigurator/skoky.ts` (`poziadajModul`, `registrujModul`, `prevezmiCakajucu`, `vratCakajucu`), `components/modul/useSkokVModule.ts` | otvorený je najviac jeden konfigurátor; žiadosť pre iný modul čaká, kým sa jeho konfigurátor otvorí (520 ms po prechode dlaždice), zastaraná žiadosť iného modulu sa zahodí. Druhy: `polozka` (aj `fokus` = Doplniť cenu), `bezCeny`, `upozornenie` (bez ceny alebo bez množstva), `pridat` |
| Kto skáče | `ObchodRozpoctu` (položky všetkých modulov v palete, od 2 znakov), `Rozcestnik` („Zostáva doriešiť“ → `upozornenie` od začiatku), `VymeryZakazky` (naviazaná položka v jej module), hlavička (štítok stavu), asistent (upozornenia, Ukázať riadok) | |
| Rám a prekrytie | `RamModulu.tsx`, `RamKonfiguratora.tsx`, `ModuleHeader.tsx`, `LiveTotals.tsx` | hlavička z `pohladHlavickyModulu` (`lib/pohlady/rozcestnik.ts`); štítok stavu je tlačidlo, keď sú položky bez ceny alebo bez množstva |
| Obchod rozpočtu | `lib/store`, `components/shell/ObchodRozpoctu.tsx` | jeden obchod pre celú zákazku (všetky moduly, výmery, lišta); `vykonaj(operacie, { znacka })` = jeden krok Späť |
| Operácie | `lib/operacie` | `zapisBunku(r, kod, kluc, text)` pre ľubovoľný modul (`q:`, `c:`, `s:`, `om:`, `fp:`, `lp:`, `rb:`, `vy:`, `do:`, `nt:`, `mk:m`, `pl:`, `pu:`, `note:`, `v:`); `pridajPolozku`, `upravPolozku`, `vratVazbu`, `zmenRezim` …; 100 % pokrytie |
| Mriežka | `lib/konfigurator/mriezka.ts`, `naKlaves` / `naVlozenie` v `Konfigurator.tsx` | bunky s `data-r` / `data-c`; Enter / šípky / F2 / vloženie stĺpca zo schránky ako jeden krok |
| Sekcia, riadok, detail | `SectionCard.tsx`, `ItemRow.tsx`, `ItemCell.tsx`, `ItemDetail.tsx`, `lib/konfigurator/riadok.ts` | stĺpce Množstvo · Nákup / MJ · Predaj / MJ (`data-c` 0 – 2), šírky `MRIEZKA_RIADKU` / `MRIEZKA_HLAVICKY` (< 768 px karta, od 768 px 7 stĺpcov, od 1 280 px 8) |
| Výmery a väzby | `VymeraChip.tsx` (`VymeryBytu`), `lib/konfigurator/vymery.ts` (`maVazbyNaVymery`, `pocetVazieb`, `zvyraznenyRiadok`) | výmery sú na zákazke; čip, zvýraznenie riadkov, „vrátiť väzbu“ a prerušenie väzby prepísaním množstva fungujú v každom module (test nad modulom Podlaha v `lib/konfigurator/modul.test.ts`) |
| Asistent | `components/asistent/*` (`AsistentModulu`, `AsistentProvider`), `lib/asistent/*`, trasy `/api/ai/asistent`, `/api/ai/prikaz`, `/api/ai/navrhy-cien` | kód a názov modulu z `useKonfigurator()`; pravidlá súvislostí a prompty pre moduly sú v `lib/ai` |
| Náhľad pre klienta | `ClientPreview.tsx`, `lib/klient/zostav.ts`, `lib/klient/akcie.ts` (`nahladModuluPreKlienta(kod)`) | objekt zostavuje server, nemá nákup, prirážku ani zisk (R40) |

## Čo ostáva špecifické pre Stavbu

- **Vzorová zákazka:** Stavba sa seeduje z `docs/zdroj/stavba.seed.json` s väzbami a poznámkami podľa dizajnu
  (`vzorovaZakazkaZExcelu`, `KOD_STAVBY`, `VAZBY_STAVBY`, `VYMERY_VZORU` v `lib/import/vzor.ts`); ostatné moduly sú čistý
  import hárku. Preto má pás „Výmery bytu“ vo vzorovej zákazke iba Stavba (R50).
- **Krátke názvy výmer** v čipoch výrazu (`KRATKE_NAZVY` v `lib/konfigurator/vymery.ts`: Steny, Stropy, Laminát …) – sú
  pri výmerach, nie pri module, platia všade.
- **Texty súvislostí Stavby podľa dizajnu** (stierkovanie → penetrácia, obklad → špárovanie a silikón, dlažba →
  nivelácia, sprcha → hydroizolácia). Pravidlá súvislostí už nie sú iba pre Stavbu: `lib/ai/suvislosti.ts` má
  pravidlá aj pre Batérie a sanitu, Elektroinštaláciu, Podlahu, Svietidlá, Dvere, kuchyňu, Vstavaný nábytok,
  Elektrospotrebiče a Mobiliár vrátane požiadaviek cez dva konfigurátory (dvere → osadenie v Stavbe – práca: poznámka
  bez „Pridať položku“). Vlastní ich `lib/ai` spolu s úvodnými položkami sprievodcu (`lib/ai/rozsah-odhadu.ts`);
  panel asistenta ukáže, čo pre otvorený modul vrátia (modul bez pravidiel: „Žiadne súvislosti na kontrolu.“).
- **Ukážkový príkaz asistenta** „zaokrúhli predaj na 9 000 €“ (placeholder a prázdne pole, R27) je text dizajnu Stavby
  a ostáva rovnaký vo všetkých moduloch.
- **Testy zlatých súčtov Stavby** (`e2e/stavba.spec.ts`, `lib/import/vzor.test.ts`).

## Špecifiká dát modulov 2 – 18 (overené E2E `e2e/moduly.spec.ts`)

| Modul | Čo je iné | Ako to konfigurátor ukáže |
|---|---|---|
| 11 modulov s jedinou sekciou (Podlaha, Kamenárstvo, Okná, Kovovýroba, Svietidlá, Drez, Vstavaný nábytok, Elektrospotrebiče, Čalúnenie, Mobiliár, Réžia) | sekcia z hárku, alebo – keď hárok sekciu nemá – jedna sekcia, ktorú vytvorí importér | jedna sekcia, otvorená (R51) |
| Klimatizácie | 36 položiek bez množstva, 6 bez ceny, súčty 0,00 € | stav „chýbajú množstvá“ (tlačidlo → Množstvo ďalšej položky), všetky sekcie otvorené, prirážka a marža „—“ |
| Batérie a sanita | 6 položiek mimo súčtu (E1), 34 pevných cien | „mimo súčtu“ + „započítať do súčtu“, sekcie s nimi otvorené (aj „Vaňa / Batéria“ s 0,00 €) |
| Dvere, Mobiliár | režim cenník − rabat | štítok „cenník − rabat N %“, v detaile Cenníková cena, Rabat, vypočítaný Nákup / MJ |
| Podlaha, Čalúnenie | bez prirážky hárku (E3) | prirážka modulu z Nastavení (20 %), súčty bez zmeny |
| Elektroinštalácia | 63 položiek, ceny MJ na 4 desatinné miesta, pevná cena 30,80 € s chybou vzorca (E2) | bunky 112 px hodnotu zmestia (overené aj pri 1024 a 390 px) |
| Dvere | dve sekcie s rovnakým názvom „Interiérové dvere“ (dáta z Excelu, nemenené) | prístupný názov regiónu s poradovým číslom („03 Interiérové dvere“, `nazvyRegionovSekcii`), viditeľný text bez zmeny |
| Réžia | prirážka 100 %, zobrazuje sa v Zhrnutí zvlášť | konfigurátor ako ostatné |
| moduly 10, 12 – 16 (skupina Interiér) | farba skupiny #0B7F5A na sivej ploche má kontrast 4,39 : 1 | **otvorené** – tlačidlá „Pridať …“, „Ukázať riadok“, „vrátiť väzbu“ sú pod limitom 4,5 : 1 (`docs/ODCHYLKY.md`, „Ostáva – otvorené“) |
| Elektrospotrebiče, Elektroinštalácia | dlhý jednoslovný názov | pri 390 px sa nadpis hlavičky zalomí (`wrap-break-word`) |

## Kam patria ďalšie údaje položky (ďalšia úloha)

Položka má okrem stĺpcov Stavby voľné údaje `udaje` (miestnosť, výrobca, rozmer, kód produktu, typ, orientácia, profesia,
popis – `docs/analyza/excel-mapovanie.json`), dnes ich ukazuje iba náhľad pre klienta. Miesto pre ich zobrazenie a úpravu:

- **detail riadku** `ItemDetail.tsx` – pravý stĺpec s poľami Výkres / Dodávateľ / Poznámka (`textove(popis, kluc, …)`);
  nové pole potrebuje kľúč bunky v `zapisBunku` (`lib/operacie/bunka.ts`, test so 100 % pokrytím) a pole v schéme
  (`lib/operacie/schemy.ts`, `udaje`);
- **riadok** `ItemRow.tsx` – pod názvom položky sú štítky stavu (`stitkyRiadku`); prípadný krátky údaj (napr. miestnosť)
  patrí tam ako štítok, stĺpce mriežky (`MRIEZKA_RIADKU`) sú zatiaľ rovnaké pre všetky moduly.

Nič z toho zatiaľ nie je postavené.
