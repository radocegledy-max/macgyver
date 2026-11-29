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

### Odchýlky pri stavbe – A

Balík A (S1, S2), vetva `k19-a`. Rozpoznanie `lib/agent/prikaz.ts` (`startPodlaNazvu`, `zhodyPovodnych`,
`KontextPrikazu.povodne`, `odobrat.povodne`, druh `odobratPovodne`), slová `lib/agent/slova.ts` (`rovnakyTvar`),
vykonanie `lib/agent/upravy.ts` (`odoberZPrikazu` s pôvodnými položkami, `povodnePolozky`, `vetaOdobratychPovodnych`),
panel `components/agent/AgentKontext.tsx` a `AgentPanel.tsx` (čip `povodne`). Obrazovka sa nemenila – panel posiela
operácie `odobratVsetky` z `components/modul/dynamicky/PovodnePolozky.tsx` (tie isté ako ✕ a „Odobrať všetky“).

| S | Čo | Prečo |
|---|---|---|
| S1 | Zhoda názvu = **významné slová** (bez spojok a predložiek) v tom istom poradí, každé to isté slovo alebo iná koncovka (`rovnakyTvar`: dĺžka ±2 znaky, slová do 4 znakov ±1, nikdy iba začiatok slova); úvod „spusti / daj / štart / rýchly štart“. „obývačku a spálňu“, „obývačka, spálňa“ sedia; „obýv a spál“, „obývačka“, „obývačka a kuchyňa“ nie. | Interpunkcia v názvoch („Obývačka: sedačka, …“, „Kuchyňa – všetky spotrebiče“); skratka by bola „časť názvu“. |
| S1 | 10 „Svietidlá podľa elektroinštalácie“: holý názov je zároveň fráza prepojenia dlaždice Svietidlo (`svietidla podla elektroinstalacie`) – vyhrá fráza (pás návrhu podľa Elektroinštalácie, to isté pridanie ako štart `podlaPrepojenia`); „spusti / štart …“ spustí štart. | Prednosť fráza z definície > názov (S1). Ostatných 46 štartov 01 – 18 sa názvom spustí. |
| S1 | 01 „Kúpeľňa“: názov je aj názvom miestnosti; holé „kúpeľňa“ v Skladaní 01 doteraz išlo AI (alebo ponuku skriptu podľa časti názvu), teraz spustí štart. Celý názov alebo fráza skriptu firmy má prednosť (skripty idú prvé), ponuka skriptu podľa časti názvu až za štartom. | Rozpočtár napísal presne to, čo je na karte; „kúpeľňa 2x3“ ostáva miestnosť. |
| S1 | Názov rovnaký ako dlaždica (aj tvar, ďalšie meno, karta) alebo konfigurátor: v dátach 01 – 18 nie je; pravidlo stráži test so syntetickými štartmi. Dva štarty s rovnakým názvom = nič (nehádá sa). | – |
| S2 | Riadok sa hľadá **celými slovami** (`rovnakyTvar`): všetky významné slová veci (bez „prácu“, „pôvodnú položku“) sú v názve riadku; pri dlaždiciach stačí začiatok slova. Počet pred vecou („odober 2 hadice“) sa na pôvodné položky nepoužije – časť sa číta celá. | Zadanie „celé slová“ („klíma“ ≠ „klimatizácia“); riadok nemá kusy na odobratie. |
| S2 | **Miestnosť v príkaze:** sedia iba riadky, ktoré ju v názve menujú („odober LED pás z kúpeľne“ = „LED pás kúpeľňa“); inak nič a veta „Pôvodné položky nie sú rozdelené po miestnostiach – riadok „…“ upravíte v zozname Pôvodné položky.“ | Riadok sa ráta pre všetky miestnosti – odobrať ho celý by bolo hádanie. Generálka „odober klimatizáciu z obývačky“ (2026-001) by inak odobrala jediný riadok so slovom klimatizácia – „Podomietková … škatula na prípravu pod klimatizáciu“. |
| S2 | **Prednosť konfigurátora z k18 ostáva:** príkaz, ktorý sedí na konfigurátor, keď dlaždica v rozpočte nie je („odober klimatizáciu“ v 17 iba s pôvodnými položkami, „odober dlažbu“ v 01 vzoru = konfigurátor 09), vypne konfigurátor ako doteraz. Pôvodné položky vtedy odoberie „odober pôvodnú položku …“ alebo „odober prácu …“. | Zmena prednosti by zmenila k18 správanie (odchýlka A2 k18); výsledok má jedno Vrátiť. Rozhodnutie ponechávam na zadávateľa (otázka nižšie). |
| S2 | Viac častí: pôvodné položky sa odoberú jednou dávkou, iba keď sa v tom istom príkaze nemenia voľby („odober umývačku a odsávač“); s časťou v konfigurátore veta „„umývačku“ je medzi pôvodnými položkami – napíšte samostatne „odober umývačku“.“, pri viacerých zhodách popri iných častiach veta namiesto otázky. | Jeden príkaz = jeden krok Vrátiť (voľby a riadky idú inou cestou obchodu). |
| S2 | Čip pôvodnej položky ju odoberie **priamo podľa id** (`AkciaVolby` `povodne`); text do poľa „odober <celý názov>“ / „odober všetky <vec>“ pravidlom prejde. | Riadky s rovnakým názvom („cestovné náklady“ 2× v 04, „Obklad“ 2× v 09) by príkaz nerozlíšil. |
| S2 | „Skrátený ako v zozname“: zoznam Pôvodné položky názvy neskracuje – čip skráti názov na 44 znakov na celé slovo s „…“ (celý v title), množstvo ako v zozname (`textMnozstvaRiadku`; riadky 17 vzoru bez množstva „0 m“) tichým písmom v jednom riadku. | Pri 390 px sa „· 0 m“ lámalo za bodkou. |
| S2 | Vety: „Odobraté z pôvodných položiek: <celý názov>.“, od štyroch „… (N): A, B, C a ďalšie N.“; „odober všetky pôvodné položky“ = „Odobraté pôvodné položky (N).“ (slová oznamu obrazovky); vec v konfigurátore aj v pôvodných „V pôvodných položkách je aj: … – upravíte ich v zozname Pôvodné položky.“; bez zhody pri „odober“ namiesto k18 „Pôvodné položky (N) agent nemení – …“ veta „Nenašiel som to ani medzi pôvodnými položkami (N) – upravíte ich v zozname Pôvodné položky.“ („zmeň …“ ostáva k18); dlaždica mimo rozpočtu pred otázkou čipmi „V konfigurátore nie je: X. Ktorú pôvodnú položku mám odobrať?“. | Bez zhody slovesa s názvom (k18 fáza C); veta nesľubuje, čo agent nevie. |
| S2 | Vedľajší nález: `castiPrikazu` delilo pôvodný text podľa spojky „a“ / „i“ aj vnútri slova s diakritikou (`\b` je iba ASCII – „sušičku“ → „suš“ + „čku“, „kúpeľňa“ → „kúpeľň“), časti vo vetách potom boli bez diakritiky. Opravené (Unicode hranice slova); normalizovaný text sa delí rovnako. | Veta „„umyvacku“ je …“ namiesto „„umývačku“ …“. |
| C7 | „zmeň výkon na 5 kW“ / „zmeň čerpadielko na …“, keď vec v rozpočte nie je: „Voľba „výkon“ patrí k veciam, ktoré v konfigurátore nie sú: Klimatizácia a Kazetová klimatizácia.“ (jedna vec: „… k veci, ktorá v konfigurátore nie je: Klimatizácia.“) + pri pôvodných položkách veta k18 „Pôvodné položky (N) agent nemení – …“. Vec mimo rozpočtu menovaná názvom = najsilnejšia zhoda („zmeň klimatizáciu …“ = Klimatizácia, nie „„klimatizáciu““). | Návrh koordinátora „Výkon je voľba klimatizácie“ potrebuje 2. pád názvu – definícia pády nemá (vzor k18 fáza C: názov za dvojbodku). |
| C2 | Príklad „zapni …“, ktorý by nič nespravil (konfigurátor zapnutý), sa nahradí prvým vypnutým konfigurátorom s jednoslovným názvom, ktorý sa vo 4. páde nemení (nie ženský rod na -a): „zapni kamenárstvo“, „zapni okná“; keď taký nie je, príklad sa vynechá. Overí sa rozpoznaním (zapne práve ten konfigurátor). „zapni podlahy a elektro“ (elektro = otázka) ostáva. Panel sleduje zapnuté konfigurátory (príklady sa zmenia hneď po „zapni …“). | „zapni podlaha“ / „zapni zdravotechnika“ by znelo neprirodzene. |
| B8 | Odpoveď AI bez návrhu po navrhovacom nástroji (`navrhni_*` – udalosť `nastroj` v streame): hlavná veta **„V rozpočte sa nič nezmenilo.“**, veta modelu pod ňou (aj značka AI); bez navrhovacieho nástroja (otázka, vysvetlenie) iba veta modelu. | Navrhnutá veta „Všetko z návrhu už v rozpočte je.“ by bola nepravdivá, keď nástroj návrh odmietol (neznáma voľba – mock „dlažba 100 × 100 … Nič som nepridal.“) alebo vec iba presunul; prehliadač výsledok nástroja nedostane a AI / server sa nemenia. |
| B7 | **Číslo na tlačidle Agent** (`pocetNaTlacidleAgenta`): nerátajú sa položky, ktorých upozornenia sú iba „bez ceny“ / „bez množstva“ (aj s cenou mimo rozsahu alebo iným upozornením sa rátajú ďalej), ani návrhy cien pre ne. VZOR: 01 „Agent 1“ (súvislosť), 02 a 17 bez čísla, 09 „Agent 6“ (mimo súčtu). Server (`kontrolaModulu` – `pocetNaTlacidle`) a Kontrola pred odoslaním sa nemenia. | Rozhodnutie koordinátora. Návrh ceny je k položke, ktorú ukazuje lišta – nový „problém“ to nie je. |
| B7 | **Návrhy cien:** riadky bez navrhnutej ceny sú jedna tichá veta pod návrhmi („3 položky bez podkladu na cenu“, „2 položky – hľadá sa zdroj ceny…“, „4 položky bez návrhu ceny“); nadpis ostáva „Návrhy cien pre položky bez ceny (N)“ s počtom všetkých položiek bez ceny (= lišta). **Upozornenia:** položka s návrhom ceny (Prijať, Ukázať položku) sa medzi upozorneniami neopakuje; položka bez navrhnutej ceny ostáva (odkaz na riadok má iba upozornenie). | Súhrnná veta riadok neotvorí – upozornenie áno. |
| B7 | E2E `k10-agent-panel` (číslo na tlačidle: Svietidlá vzoru – iba bez ceny – číslo nemajú) a `k4-asistent` (upozornenie „Revízne dvierka“ zmizne, keď dobehne návrh ceny – test klikne na upozornenie mimo súčtu „Sifón vaňový automat“) upravené na nové správanie. | Bez úpravy by k4-asistent závisel od toho, kedy dobehne hľadanie cien. |

**Otázka pre zadávateľa (S2):** v zákazke, kde má konfigurátor iba pôvodné položky (2026-001: 17 Klimatizácie),
„odober klimatizáciu“ bez miestnosti vypne celý konfigurátor (k18). Ponechať, alebo má mať pôvodná položka
prednosť pred vypnutím otvoreného konfigurátora?

### Odchýlky pri stavbe – B2

| Nález | Rozhodnutie (§4) | Stav | Prečo |
|---|---|---|---|
| B1 | rovnaký tichý riadok ako Náhľad | **jeden** riadok „Zaokrúhlenie“ nad Spolu bez DPH (pri neplatiteľovi nad Spolu) = súčet z enginu mínus sumy konfigurátorov v ponuke; Náhľad a PDF ho majú rozdelený (pod konfigurátormi a pod réžiou) | obrazovka Ponuka má réžiu v tej istej tabuľke; rozdiel ráta nová `zaokruhlenieSuctu` v `lib/kalkulacia` (100 % pokrytie), `obsahPonuky` ju iba podá (`sucty.zaokruhlenie`); VZOR aj vzor z Excelu 0,01 € |
| B4 | pole bez rozpísanej zmeny → história | aj Enter v poli, ktoré platí naživo (názov miestnosti), je potvrdenie; pole, kde Ctrl Z prehliadača vrátil text spred písania, je znova bez rozpísanej zmeny; **pole v dialógu** (panel Agent, dialógy) ostáva prehliadaču ako doteraz | Späť pod dialógom by menilo zákazku, ktorú nevidno |
| B6 | oznam zmizne pri ďalšej zmene | po Vrátiť zmenu / Ctrl Z, keď je pridanie (odobratie) znova posledným krokom, sa oznam s Vrátiť vráti; spätná zmena z oznamu ostala iba ako poistka (z rozhrania sa už nedá vyvolať) | rovnaký princíp ako oznamy konfigurátora (R4); platí v kroku 2 aj v páse miestností konfigurátora (spoločný hák) |
| B9 | čipy viditeľné **alebo** menu otvorené po výbere | **menu ostane otvorené po výbere** (čipy po pridaní nezmiznú, focus ostáva na čipe a čip ostane vo výhľade; zavrie ich „Pridať miestnosť“) | pokojnejšie – čipy nie sú stále pod tabuľkou v kroku 2 ani v páse konfigurátora; pri sérii rovnaký počet klikov (každá ďalšia miestnosť 1 klik, 6 miestností = 6 klikov namiesto 11); navyše 1 klik iba pri prvej miestnosti po načítaní stránky v zákazke, ktorá už miestnosti má |
| C3 | „9 miestností“, staré výmery iba navyše | „7 miestností · 7 výmer“; bez miestností iba výmery („7 výmer“ namiesto „7 vyplnených“) | pri 272 px paneli sa zmestí aj VZOR |
| C4 | „1 z 10“ a „Ďalej“ na mobile | kontext pod 768 px „1 z 10“ („Skladanie · konfigurátor“ iba pre čítačku); hlavné tlačidlo **každej** spodnej lišty pod 768 px „Ďalej“ (aj krok 1 a 2), text iný než „Ďalej: …“ („Vybrať konfigurátory“) ostáva celý; prístupný názov tlačidla = celý text | jedno pravidlo rámu (`SpodnaLista`); text iba pre čítačku v tlačidle Chromium čítal „Ďalej : …“ |
| C5 | „a ďalších N“ | „a ďalší 1“ / „a ďalšie 2 – 4“ / „a ďalších 5+“ – konfigurátory, ktoré pod viditeľnou časťou nevidno celé; iba vizuálne (čítačka má celý zoznam); aj v zásuvke pod 1 024 px | prechod do farby panela ostal |
| C8 | „Na doplnenie:“, „Ukázať“, polia odlíšené | „Ukázať“ iba namiesto „Doplniť“ („Skontrolovať“, „Otvoriť“ ostali); tichá plocha `card-2` bez rámika pre bunky Tabuľky, keď sa nedá upravovať (Čitateľ aj odoslaná verzia) – rozpočtárovi sa Tabuľka nemení | rovnaký vzhľad ako polia iba na čítanie v detaile riadku |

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


## 5. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k19`, A + B1 + B2) prešiel ako celok: brány, šev balíkov v prehliadači nad vzorovou zákazkou
VZOR (všetko pôvodné položky) a nad novou zákazkou založenou cez rozhranie (01, 02, 03, 04, 09, 17, 18; miestnosti
čipmi šablón aj „Vlastný názov“), prechod očami pri 1 440, 1 024 (s panelom Agent) a 390 px, svetlý aj tmavý, Čitateľ,
celá sada E2E pri troch šírkach. Opravené najmenšou zmenou:

| Šev / nález | Čo | Prečo |
|---|---|---|
| S2 × prednosť konfigurátora (A, otázka §3) | **rozhodnutie koordinátora:** v otvorenom konfigurátore, keď slovo sedí na jeho dlaždicu aj na jeho názov a dlaždica v rozpočte nie je, „odober / zruš / odstráň / daj preč …“ ide cestou dlaždice (pôvodné položky S2, bez zhody veta „V konfigurátore nie je: …“); celý konfigurátor vypne „vypni …“, „vypni / odober konfigurátor …“ alebo príkaz, ktorý sedí na iný konfigurátor (k18 – „odober dlažbu“ v 01 vypne 09, keď dlažba v 01 nie je) | „odober klimatizáciu“ vo VZOR 17 vypínalo celý konfigurátor. Teraz odoberie jediný riadok so slovom „klimatizáciu“ – „Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu“ (S2: celé slová, jedna zhoda hneď) s vetou a Vrátiť. Test `povodne.test.ts` upravený iba v teste, ktorý overoval práve toto vypnutie; „vypni klimatizácie“ ostáva vypnutie (k18) |
| A3 × panel (B1 × A) | `vykonajStart` pridá k „Už sú v zákazke“ zapnuté karty prepojenia (`NepridaneZoStartu.uz`): „Pridané: Vaňa. Už sú v zákazke: Škárovacia hmota, …, Dlažba a Obklad.“; aj keď štart nepridá nič (druhé „kúpeľňa s vaňou“) | panel hovoril menej než karta; E2E `k19-konfigurator` A3 to overuje |
| A1 × panel (B1 × A) | štart z panela (fráza alebo názov) v module s pôvodnými položkami povie ten istý dovetok ako oznam po kliku: „Pridané: Plávajúca podlaha, Maľba, … Pôvodné položky (51 · 8 893,58 €) ostali – ak ich chcete nahradiť, odoberte ich.“ | štart agentom pridal práce k pôvodným položkám bez upozornenia – presne to, čo A1 rieši pri kliku |
| B5 × detail položky | väzba na výmeru v zákazke s miestnosťami: „Ďalšie výmery (mimo miestností) zatiaľ nie sú. Pridáte ich na stránke Výmery zákazky.“ (bez miestností ostáva „Zákazka zatiaľ nemá žiadne výmery.“) | tá istá zavádzajúca veta ako B5 |
| Pôvodné položky × štarty iných konfigurátorov (nové pri prechode) | VZOR: karta „Kúpeľňa so sprchou / s vaňou“ (09) „Nepridané: Dlažba a Obklad – v konfigurátore „Stavba – práca“ zatiaľ nie je nič“, „Ako zdravotechnika“ „V Zdravotechnike zatiaľ nie je nič …“, 05 „V Stavbe – práca sa podlaha nekladie.“, 10 „V Elektroinštalácii zatiaľ nie sú svetlá …“ a frázy prepojenia v paneli („dlažba a obklad podľa stavby“ → „V druhom konfigurátore zatiaľ nie je nič …“, „podlaha ako pokládka“, „svietidlá podľa elektroinštalácie“) – hoci 01, 03, 04 majú 51, 27, 63 pôvodných položiek. Zdroj bez tej veci, ale s pôvodnými položkami: „v konfigurátore „Stavba – práca“ nie je zvolené nič, z čoho by sa to navrhlo – pôvodné položky sa nerátajú“ (karta, oznam, panel – `VstupNepridania.povodneIne`, `vetaPrepojeniaPriPovodnych`) | ten istý druh nepravdivej vety ako A2 / A4 a generálka k18; v ostrej sú všetky zákazky firmy staršie. Zdroj s vecou alebo vypnutý – vety k18 bez zmeny |
| „zmeň …“ × dva výskyty v jednej miestnosti (nové pri prechode) | „zmeň maľbu v obývačke na farebnú“ po štarte Kompletná rekonštrukcia (biela celý byt + farebná stena v obývačke): „farba biela → farebná.“ a hneď „farba už je farebná.“ → veta „už je“ iba keď sa nič nezmenilo, rovnaká veta raz | dve vety si odporovali (k18 R1) |
| B2 × celá sada E2E (`k14-zdravotechnika`) | cena MJ v Rozpočte naživo sa pred formátom zaokrúhli na 4 miesta ako `cenaMj` objektu ponuky (PDF): „3 ks × 145,00 €“ namiesto „145,0000 €“ (engine 144,99996) | `fpr` nad nezaokrúhlenou cenou ukázal 4 nuly; Tabuľka má ten istý formát bez zaokrúhlenia ako pred kolom (nemení sa) |
| A5 × celá sada E2E (`k7-skladanie`) | „miestnosť pridaná neskôr“ iba keď sú nové miestnosti v poradí zákazky za všetkými použitými a je ich menej ako ostatných | dlažba iba v Kúpeľni a WC (štart Kúpeľňa) ukazovala „celý byt okrem: Obývačka, Kuchyňa, Spálňa, Detská izba a Chodba“ a pás „… zatiaľ nie sú v: Dlažba“ – výber časti bytu |
| C4 × šírka ≥ 768 px (B2) | „Ďalej: Skladanie“ v kroku 1 a 2 stálo „Ďalej : Skladanie“ – skrátené „Ďalej“ a zvyšok v jednom obale | tlačidlo je flex s medzerou medzi deťmi; prístupný názov sa nemení |

**Overené bez zmeny:** pôvodné položky rovnakými slovami – veta nad štartmi a lišta „· 36 bez množstva“ (17), oznam po
štarte, vety agenta („Odobraté z pôvodných položiek: …“, čipy + „Všetky (N)“, „V pôvodných položkách je aj: …“,
„Pôvodné položky (36) agent nemení – …“ pri „zmeň výkon“), číslo na tlačidle (VZOR 01 „Agent 1“, 17 bez čísla); v paneli
VZOR 01 ostáva „3 položky bez podkladu na cenu“ pod návrhmi a tie isté tri položky v Upozorneniach (rozhodnutie B7 –
odkaz na riadok má iba upozornenie). História ako jeden krok: odobratie pôvodnej položky agentom → Ctrl Z mimo poľa ho
vráti a skryje Vrátiť v paneli, Ctrl Shift Z ho zopakuje a Vrátiť sa vráti; v Tabuľke 17 po čipe pôvodnej položky
Množstvo + Enter → Ctrl Z v poli (bez rozpísanej zmeny) vráti množstvo a Vrátiť v paneli sa ukáže, druhý Ctrl Z vráti
krok agenta, dva Ctrl Shift Z oba zopakujú; rozpísaný text + Ctrl Z ostáva poľu; Ctrl Z v poli panela Agent vráti iba
text poľa (dialóg – B4) a výsledok panela zmizne ako pri novom písaní. Pás „Komora zatiaľ nie je v: …“ po pridaní
miestnosti čipom vo Výmerách aj cez „Upraviť miestnosti“ v konfigurátore („Komora a Chodba zatiaľ nie sú v: …“), Pridať
= jedna zmena, Vrátiť z oznamu pás vráti, Vrátiť pridania Chodby pás zúži; oznam „Pridaná miestnosť“ zmizne po
premenovaní (B6). Ponuka VZOR: riadky 64 311,20 € + Zaokrúhlenie 0,01 € = 64 311,21 € (moduly 1 – 17), Spolu bez DPH
66 131,21 €, DPH 15 210,18 €, s DPH 81 341,39 € – rovnako ako PDF (Zaokrúhlenie 0,01 € pod modulmi); Rozpočet naživo
„Nivelizácia do hr. 3 mm 36,64 m² × 7,7916 € = 285,48 €“ = PDF. Čitateľ: „Zákazku nemením – máte prístup len na čítanie.“,
upozornenia bez „doplňte“. Zákazky bez pôvodných položiek (nová zákazka) bez viet o pôvodných položkách.

**Merania** (build c20e420, podrobne `docs/ODCHYLKY.md` „Kolo k19“): Vitest 309 súborov, 3 271 testov, prahy pokrytia 100 % prešli
(nad zlúčeným a051d2c pred fázou C 309 súborov / 3 267 testov); E2E celá sada desk-1440 466 / 6 / 0, lap-1024
208 / 264 / 0, mobil-390 280 / 192 / 0 (prešlo / preskočené / zlyhalo; `k4-sprava-historia` raz nestály v behu
na medzistave); axe 14 behov, 0 porušení; `db:napln-spravu` „Nič nebolo treba doplniť.“

**Ostalo vedome:** „odober klimatizáciu“ vo VZOR 17 odoberie škatulu „… pod klimatizáciu“ (pravidlo S2 – ak to
zadávateľ nechce, zmena by bola v zhode celých slov, napr. iba hlavné slovo názvu); „3 položky bez podkladu na cenu“ pod
návrhmi a tie isté položky v Upozorneniach (B7); v Tabuľke (`?pohlad=tabulka`) pravidlá dlaždíc neplatia – „odober žľab“
ide AI ako doteraz; C6 PDF „Moduly 1 – 17 spolu“; otázky pre zadávateľa z §3 (štart nahrádza pôvodné?, „celý byt“ rastie
sám?) a §4.

**Generálka (koordinátor):** fáza C upozornila, že „odober klimatizáciu“ v 17 VZOR odoberie hneď jediný riadok so
slovom – „Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu“ (riadok klimatizáciu iba spomína). Oprava:
pôvodná položka sa odoberie hneď iba vtedy, keď ju riadok **menuje** – prvé slovo veci je v hlave názvu (pred prvou
predložkou, pomlčkou, zátvorkou alebo čiarkou; `vecVHlaveNazvu` v `lib/agent/prikaz.ts`: „umývačku“ = „Vstavaná
umývačka riadu 45 – …“, „hadicu“ = „PVC Hadica 16mm na odvod …“). Jediný riadok, ktorý vec iba spomína, agent ponúkne
čipom („„klimatizáciu“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:“), nič neodoberie sám.

