# Kolo k19 – prechod očami nad dátami firmy a dorobky agenta

Kolo k18 je v ostrej od 28. 11. 2026 20:06 UTC (verzia c81b26c). Generálka k18 nad kópiou dát firmy našla chybu,
ktorú žiadny test nemal (agent pri veci iba v pôvodných položkách písal „V rozpočte nie je“). Kolo k19 preto:

1. **P – prechod očami** celou aplikáciou ako rozpočtár, nad čerstvou kópiou ostrých dát (zákazky firmy aj nová
   zákazka od nuly), pri 1 440 / 1 024 / 390, svetlý aj tmavý režim → zoznam nálezov (`§4`), z ktorých koordinátor
   vyberie, čo sa opraví v tomto kole (balík B);
2. **A – dorobky agenta** známe z kola k18 (S1, S2).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady
zadávateľa platia celé (nič predoznačené, žiadne potvrdenia pri vratných činoch, ľudská reč, nič napevno podľa kódu
modulu – rozhoduje tvar definície). Otázky, na ktoré sa čaká (25 otázok z kola k17 – ceny „príklad“, staré nahradené
položky, značky `chodba` / `wc` / `spalna` v starých zákazkách, odložené K9), kolo **nerieši**.

## 1. Rozhodnutia

**S1 – Štart aj podľa názvu.** Agent dnes spustí rýchly štart iba frázou z definície (`RychlyStart.frazy` – majú ich
07, 09, 10, 11, 12, 14, 18). Štarty bez fráz (napr. 08 „Háčiky do chodby a kúpeľne“, 13, 17 „Obývačka a spálňa“)
pošle AI. Pribudne: **názov štartu** (to, čo je na karte) je vždy aj fráza štartu otvoreného konfigurátora.
- Zhoda **celého názvu** po normalizácii ako pri frázach (bez diakritiky, malé písmená, skloňovanie ako pri frázach
  a miestnostiach), voliteľne s „spusti“ / „štart“ / „daj“ na začiatku. Časť názvu nestačí („obývačka“ ≠ „Obývačka
  a spálňa“) – nesmie súperiť s „pridaj …“, menom dlaždice ani miestnosti.
- Odpoveď a výsledok sú presne ako pri fráze (k18 šev: tá istá veta ako karta vrátane „čo štart nepridá“, jedno
  Vrátiť, `rozbalit: false`).
- Prednosť: fráza z definície > názov štartu > doterajšie pravidlá (dlaždica, karta, „pridaj“). Keď sa názov štartu
  zhoduje s názvom dlaždice alebo konfigurátora, platí doterajšie správanie (otvorený konfigurátor nesúperí – k17)
  a odchýlku zapíš.
- Bez zmeny AI (schéma nástrojov, zlaté reťazce) a bez zmeny definícií v DB.

**S2 – Agent a pôvodné položky.** Pôvodné položky (riadky modulu bez kľúča konfigurátora – zákazky spred
dynamického konfigurátora, položky z AI) dnes agent iba spomenie vetou (k18 generálka). Pribudne odobratie **tým
istým činom ako ✕ v zozname Pôvodné položky** (jedna operácia cez obchod, jedno Vrátiť):
- „odober …“ / „vypni …“ / „zruš …“ / „daj preč …“: keď vec **medzi položkami konfigurátora nie je** a medzi
  pôvodnými položkami modulu je riadok, ktorého názov ju obsahuje (rovnaké porovnanie slov ako pri dlaždiciach –
  bez diakritiky, skloňovanie, celé slová): jedna zhoda → odoberie ju hneď, veta „Odobraté z pôvodných položiek:
  <názov riadku>.“ · Vrátiť; viac zhôd → otázka čipmi (názov riadku, skrátený ako v zozname, + množstvo) a čip
  „Všetky (N)“; nič sa nehádá, kým rozpočtár nevyberie.
- Vec je v konfigurátore aj v pôvodných položkách → odoberie sa z konfigurátora ako doteraz (k18), pôvodné ostanú
  a veta to povie („V pôvodných položkách je aj: … – upravíte ich v zozname Pôvodné položky.“).
- „odober všetky pôvodné položky“ = tlačidlo „Odobrať všetky“ v zozname (ak ho obrazovka ponúka).
- „zmeň …“ pôvodné položky nemení (nemajú voľby) – veta k18 ostáva.
- Bez zhody → veta k18 („V konfigurátore nie je: … Pôvodné položky (N) agent nemení – …“) sa upraví tak, aby
  nesľubovala niečo iné, než agent vie („… agent nenašiel medzi pôvodnými položkami“ alebo podobne – krátko, ľudsky).
- Čitateľ (iba na čítanie) nič neodoberie – rovnaká veta ako pri iných príkazoch.

**S3 – Nálezy prechodu očami.** Koordinátor po správe P zapíše do `§4`, čo sa opraví (balík B) a čo nie (a prečo).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k19-gen` (main c81b26c) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K19/p/` – **kód nemení** |
| **A – agent** | `k19-a` · `/srv/macguyver/wt/k19-a` | 3324 · `macguyver_w3_test` | `lib/agent/**`, `components/agent/**`, `e2e/k19-agent*.spec.ts`; pôvodné položky iba cez existujúce operácie / akcie obrazovky |
| **B1 – konfigurátor** | `k19-b1` · `/srv/macguyver/wt/k19-b1` | 3323 · `macguyver_w4_test` | `lib/konfigurator/dynamicky/**`, `components/modul/dynamicky/**`, `e2e/k19-konfigurator*.spec.ts` – nálezy A1 – A5, B2, B3, C1, C9 |
| **B2 – obrazovky** | `k19-b2` · `/srv/macguyver/wt/k19-b2` | 3322 · `macguyver_w5_test` | `components/ponuka/**`, `components/vymery/**`, `components/miestnosti/**`, `components/ram/**`, `components/modul/useKlavesyHistorie.ts`, `components/modul/TabulkaKonfiguratora.tsx`, `e2e/k19-obrazovky*.spec.ts` – nálezy B1, B4 – B6, B9, C3 – C5, C8 |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – B1

Balík B1 (vetva `k19-b1`): pôvodné položky a pravdivé vety dynamického konfigurátora – `lib/konfigurator/dynamicky/`
(`pohlad.ts`, `nepridane.ts`, `suvislosti.ts`, `akcie.ts`), `components/modul/dynamicky/`, C9 v `lib/ai/suvislosti.ts`.

| Nález | Čo sa urobilo inak / navyše | Prečo |
|---|---|---|
| A1 | Do počtu pôvodných položiek sa rátajú **všetky** riadky bez `konfigKluc`, aj bez množstva a s množstvom 0 (VZOR 17: „36 · 0,00 €“) – rovnako ako nadpis „Pôvodné položky (N)“ v rozpočte naživo. | Rozpočtár ich v zozname vidí; iné číslo pri štarte ako v zozname by mätlo. |
| A1 | Oznam má kratší dovetok než karta: „Nastavené: Kompletná rekonštrukcia bytu. Pôvodné položky (51 · 9 133,58 €) ostali – ak ich chcete nahradiť, odoberte ich.“ Po dlaždici iba pri **prvej** dlaždici / veci / karte (kým nie je nič pridané – rovnaká podmienka ako rýchle štarty): „Pridané: Parapety. Pôvodné položky (…) ostali – …“. | Oznam v lište pri 390 px s celou vetou karty mal štyri riadky; pri každom ťuku by veta bola šum (pokojný vzhľad). Ďalšie dlaždice oznam nemajú ako doteraz. |
| A2 | Okrem spätnej súvislosti a pásu prepojenia sa veta pridala aj k **odporúčaniu z iného konfigurátora** (pás v 07 Okná zo snímky P je odporúčanie, nie prepojenie) a k **pásu doplnenia** („Podľa zákazky by sa hodilo: … V tomto konfigurátore sú pôvodné položky – návrh sa pridá k nim.“). Odporúčania kroku z vlastného konfigurátora („K búraniu sa hodí kontajner“) sa nemenili. | Všetko sú návrhy, ktoré o pôvodných položkách nevedia; odporúčanie kroku je mimo nálezu. |
| A2 | Spätná súvislosť pri cieli s pôvodnými položkami: „V konfigurátore Okná sú pôvodné položky – skontrolujte tam, či je medzi nimi: okno.“ (dvojbodka namiesto „či je medzi nimi okno, skontrolujte tam“). | Bez zhody v čísle ako k18 („V konfigurátore nie je: Búracie práce“) – názvy z dát môžu byť v množnom čísle („otočné dvere“). |
| A2 – prejdené súvislosti | V `suvislosti.ts` tvrdili „chýba / neráta sa“ ešte: podlaha bez pokládky (`bezPokladky`, o zdroji), vec tu bez zdroja (`tuBezTam`, o zdroji), pokládka bez podlahy (`bezPodlahy`) a vec v zdroji bez veci tu (`tamBezTu`, o tomto module) a doplnenie zákazky (`zakazka:doplnenie`, o tomto module). Pri module s pôvodnými položkami: o zdroji „… – v Stavbe – práca sú pôvodné položky, skontrolujte tam, či je medzi nimi: plávajúca podlaha.“, o tomto module „… – v tomto konfigurátore sú pôvodné položky, návrh sa pridá k nim.“, doplnenie „Podľa zákazky by sa hodilo: …“. Bez zmeny: zhoda počtov (ráta aj pôvodné položky), „Pri … v zákazke chýba, čoho sa to týka“ (obsah zákazky ráta aj pôvodné položky). Iba súvislosti, ktoré sa už ukazovali – nová súvislosť nepribudla. | Ten istý druh chyby ako A2 a generálka k18. |
| A3 | Jadro (`pridajZoStartu`) sa nemení – zapnutú kartu z plôch práce zlúči do kariet a medzi preskočené ju nedá; zmenu by ukázali odtlačky výstupu (`pridajNadZapnutymi`). `nepridaneZoStartu` ju preto nedá do „Nepridané“ a vráti v novom poli `uz` (Dlažba, Obklad). **Zaradenie do vety „Už sú v zákazke: …“ v paneli Agent je na balíku A** (`components/agent/AgentKontext.tsx` – `vykonajStart` pridá `n.uz` k `uz`); kým to nie je, panel povie „Pridané: Vaňa. Už sú v zákazke: Škárovacia hmota, …“ bez Dlažby a Obkladu (pravdivé, neúplné). | Výstup 01 – 18 sa nesmie zmeniť; súbory agenta patria A. |
| A4 | „V Stavbe – práca zatiaľ nie je zvolená práca, ku ktorej sa ráta materiál (napríklad Stará omietka, Nové priečky alebo Sadrokartónový strop). Materiál sa poskladá z prác, ktoré tam zvolíte – pôvodné ani ručne pridané položky sa nerátajú.“ Príklady sú prvé tri práce zdroja, ku ktorým má definícia 02 skupinu (z dát, nie zoznam v kóde); veta „pôvodné ani ručne pridané“ je vždy (o pôvodných položkách zdroja pohľad 02 nevie). | Pravdivé pre VZOR (iba pôvodné položky) aj pre „test tetete“ (iba Priečky bez materiálu). |
| A5 | Pás je nad krokmi pod pásom miestností (jeden pre celý konfigurátor). Podmienka: miestnosť nie je v **žiadnom** výskyte konfigurátora (miestnosti bez vlastného množstva, kusy po miestnostiach) a výskyt z plôch miestností má **všetky ostatné** (aspoň dve); zákazka aspoň s tromi miestnosťami. Pridať = jedna zmena („Naraz:“ do každého takého výskytu), oznam „Pridané: Komora – Stará omietka, …“ s Vrátiť. Popis „celý byt okrem: Komora“ iba v riadku výskytu v dlaždici – **názov riadku rozpočtu a PDF ostáva „Obývačka, Kuchyňa a 5 ďalších“** (je súčasťou výstupu 01 – 18). Úmyselne vynechaná miestnosť, ktorá je v inej práci, sa nehlási; miestnosť vynechaná zo všetkých prác zámerne (napr. balkón bez prác) **sa hlási** – bez zmeny tvaru uložených volieb sa nedá odlíšiť od pridanej neskôr. | Či má „celý byt“ rásť sám, je otázka pre zadávateľa (§4). |
| B2 | Cena MJ v riadkoch rozpočtu naživo (generované aj pôvodné) formátuje `fpr` – ten istý formát ako Tabuľka a PDF („7,7916 €“, „12,00 €“). | – |
| B3 | Rozpočet naživo: druhé upozornenie pod „bez ceny“ – „36 položiek bez množstva – doplňte ho“ (Čitateľ bez tlačidla); lišta „· 36 bez množstva“. Skok: generovaná položka → riadok výskytu, pôvodná → Tabuľka s focusom do Množstva cez existujúce `dalsiaBezMnozstva` (ďalší ťuk ďalšia položka, ako stará lišta). | Množstvo pôvodnej položky sa dá doplniť iba v Tabuľke. |
| C1 | „Podľa zákazky (elektroinštalácia, zdravotechnika, batérie a sanita) ešte chýba: Demontáž …“ – obsahy čiarkami. | Obsah „batérie a sanita“ má vlastné „a“. |
| C9 | Pravidlo sa nerieši v `suvislosti.ts` konfigurátora, ale v `lib/ai/suvislosti.ts` (`vyhodnotSuvislosti` – spúšťač s kladným množstvom, engine aj pre väzbu na výmeru); platí pre panel, Kontrolu pred odoslaním aj podklady AI. Nasucho (`stavPoziadaviek`, „Pridať prácu“) bez zmeny. Test vzoru klimatizácií očakáva teraz žiadnu súvislosť (vzor má 36 položiek bez množstva). Ručne pridaná položka bez množstva (napr. „Umývadlo“) súvislosť spustí, až keď dostane množstvo – E2E k12 („konfigurátor bez definície …“) preto pridáva umývadlo s množstvom 1 (`pridajRucnuPolozku` má voliteľné množstvo). | Pravidlo `klimatizacia-drazka` je dátami v `lib/ai/suvislosti.ts`; tam sa rozhoduje o spúšťači. |

## 4. Nálezy prechodu očami a čo sa opraví

Prechod očami (P, 28. 11. 2026 21:10 UTC, plné znenie so snímkami a príčinami v kóde v scratchi koordinátora
`k19/p/NALEZY.md`): 23 nálezov (A 5 · B 9 · C 9). Dáta firmy: všetky 4 zákazky, najmä 2026-001 „VZOR“ – 364 položiek,
všetky ako pôvodné položky.

| Nález | Čo | Rozhodnutie | Balík |
|---|---|---|---|
| A1 | v module s pôvodnými položkami štart / dlaždica pridajú tie isté práce druhýkrát, nič neupozorní | **veta** na kartách štartov (nad nimi) a v ozname po štarte / dlaždici: „V tomto konfigurátore sú pôvodné položky (51 · 9 133,58 €). Štart sa pridá k nim – ak ich chcete nahradiť, najprv ich odoberte.“ (krátko, pokojne); či má štart pôvodné nahradiť = otázka pre zadávateľa | B1 |
| A2 | spätná súvislosť (R2) a pás prepojenia tvrdia „ešte chýba: okno“, hoci okno je v pôvodných položkách cieľa | cieľ s pôvodnými položkami: veta „V konfigurátore Okná sú pôvodné položky – či je medzi nimi okno, skontrolujte tam.“ + Otvoriť; pás prepojenia v module s pôvodnými položkami povie, že návrh sa pridá k nim | B1 |
| A3 | „Nepridané: Dlažba a Obklad – v Stavbe – práca zatiaľ nie je nič …“, hoci dlažba aj obklad sú | `nepridane.ts` – zapnutá dlaždica prepojenia patrí do „Už sú v zákazke“ | B1 |
| A4 | 02: „V Stavbe – práca zatiaľ nie je zvolená žiadna práca“, hoci v 01 práce sú | pravdivá veta (práca, ku ktorej sa ráta materiál; pôvodné položky 01 sa do materiálu nerátajú) | B1 |
| A5 | miestnosť pridaná neskôr nie je v prácach „celý byt“, text sa potichu zmení | pás v konfigurátore, keď miestnosť nie je v žiadnom výskyte konfigurátora a iný výskyt má všetky ostatné: „Šatník zatiaľ nie je v: Stará omietka, Stierkovanie, Maľba – Pridať“ (jeden krok); popis výskytu „celý byt okrem: Šatník“; či má „celý byt“ rásť sám = otázka pre zadávateľa | B1 |
| B1 | Ponuka: súčet riadkov ≠ Spolu o 0,01 €, riadok „Zaokrúhlenie“ iba v PDF a Náhľade | rovnaký tichý riadok aj na obrazovke Ponuka | B2 |
| B2 | Rozpočet naživo: cena MJ na 2 miesta („64,19 m² × 7,79 € = 500,14 €“) | cena MJ ako v PDF / Tabuľke (2 – 4 desatinné miesta) | B1 |
| B3 | lišta a Rozpočet naživo nespomenú „bez množstva“ (VZOR 17: „36 položiek · 0,00 € · 6 bez ceny“) | „· 36 bez množstva“ so skokom na prvú, ako stará lišta | B1 |
| B4 | Ctrl Z po Enter / Tab v poli nerobí nič, vo Výmerách sa klávesnicou nedá vrátiť | pole bez rozpísanej zmeny → Ctrl Z / Ctrl Shift Z patria histórii zákazky | B2 |
| B5 | Výmery: „Zákazka zatiaľ nemá žiadne výmery.“ pod 9 miestnosťami | „Ďalšie výmery (mimo miestností) zatiaľ nie sú.“ | B2 |
| B6 | oznam „Pridaná miestnosť: Miestnosť 8 · Vrátiť“ ostane po premenovaní, Vrátiť zmaže celú miestnosť | oznam zmizne pri ďalšej zmene (Vrátiť iba k poslednému kroku – R4) | B2 |
| B7 | číslo na tlačidle Agent opakuje bez ceny / bez množstva, návrhy cien dvakrát | do čísla iba súvislosti; návrhy bez ceny zlúčiť, upozornenia neopakovať; Kontrola sa nemení | A |
| B8 | prázdny návrh AI bez vety | „Všetko z návrhu už v rozpočte je.“ | A |
| B9 | 2 kliky na každú ďalšiu miestnosť zo šablóny | čipy šablón ostanú viditeľné | B2 |
| C1 | 18: „ešte chýba k: elektroinštalácia …“ | veta bez predložky s 1. pádom | B1 |
| C2 | príklad „zapni podlahy“ pri zapnutej Podlahe | vynechať zapnuté | A |
| C3 | bočný panel „Výmery · 7 vyplnených“ ráta staré výmery | rátať miestnosti | B2 |
| C4 | 390 px: useknutá hlavička a „Ďalej: Murovanie a omie…“ | kratšie „1 z 10“ a „Ďalej“ na mobile | B2 |
| C5 | bočný panel: 11 konfigurátorov skrytých v posuvnom zozname | tichý text „a ďalších 11“ | B2 |
| C6 | PDF „Moduly 1 – 17 spolu“ | **neopravuje sa** – výstup PDF sa v kole nemení; otázka pre zadávateľa | – |
| C7 | „zmeň výkon …“ bez veci → cituje voľbu ako vec | veta o voľbe veci | A |
| C8 | Čitateľ: „Doplniť“, „bunky upravíte priamo“ | texty pre Čitateľa („Ukázať“, bez „upravíte“) | B2 |
| C9 | „✓ … má drážkovanie“ pri module, kde všetko má množstvo 0 | súvislosť nerátať pre položky s množstvom 0 | B1 |

Neopravuje sa: väčšie nápady P (prevod staršej zákazky na dlaždice, nová miestnosť naprieč konfigurátormi, upozornenie
na chýbajúci materiál k prácam, vypnutie konfigurátora za 0 € z ponuky, zhoda tej istej veci medzi konfigurátormi) –
na rozhodnutie zadávateľa. Dáta firmy v ostrej (názov, adresa, IČO, logo → PDF „[NÁZOV FIRMY]“) doplní zadávateľ
v Správe.

