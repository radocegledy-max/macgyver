# Kolo k22 – štvrtý prechod: celá zákazka od nuly a oblasti, ktoré prechody nestihli

Kolo k21 je v ostrej od 29. 11. 2026 20:24 UTC (verzia 069432e). Tri prechody očami nad kópiou dát firmy (k19 – 23,
k20 – 24, k21 – 30 nálezov) išli po oblastiach: staršie zákazky, založenie, Správa do hĺbky. **Nikto ešte neprešiel
celú zákazku od nuly tak, ako ju urobí rozpočtár:** nový byt so všetkými miestnosťami, 18 konfigurátorov za sebou,
Ponuka, PDF a Excel pre klienta, odoslanie, klient chce zmeny, nová verzia, porovnanie. Až tam vidno, či sa čísla
a vety zhodujú naprieč obrazovkami a koľko práce zákazka naozaj dá.

Ostali aj oblasti, ktoré prechody nestihli (`K21/p/NALEZY.md` §4, `K20/…` §4, `K19/…` §4): Zvyklosti s návrhmi
(Prijať / Zamietnuť), nová dlaždica a nový krok od nuly (podmienky, odpočty, šablóna názvu), 04 Veci a Zvyčajné počty,
09 Karty výrobkov, 10 LED pásy, 17 Kazetová klimatizácia a „Na záver“, 03 → 09 „Ako zdravotechnika“ po vyplnení 03,
klient súkromná osoba, tmavý režim cenníka a importu pri 390. A zvyšky k21: B11 pri príkaze agenta s návrhom kusov,
C11 rozpis nákladu AI podľa účelu, B13 nesúlad formátu obkladu a montáže (iba ak sa dá všeobecne).

Kolo k22:

1. **P4 – štvrtý prechod očami** nad čerstvou kópiou ostrých dát (kód sa nemení) → nálezy (`§4`);
2. **B – opravy** nálezov P4 a zvyškov k21, ktoré nezávisia od zadávateľa (`§2` doplní koordinátor po P4);
3. **C** – šev, celá sada E2E pri troch šírkach, dokumentácia; generálka nad kópiou ostrej. Nasadenie až po súhlase.

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zmeny výstupu
(k21 B14 – všetky miestnosti v PDF, C4 – 40,6 vs. 40,60 m², C13 – prázdny stĺpec miestnosť v Exceli) čakajú na
súhlas zadávateľa. Otázky pre zadávateľa (k17, k19 – k21 §4) kolo **nerieši**.

## 1. Rozhodnutia

P4 našiel 23 vecí (A 5 · B 7 · C 11), plné znenie `K22/p/NALEZY.md`. Celá zákazka od nuly (8 miestností vrátane
ručného Šatníka, 16 zo 18 konfigurátorov, v1 odoslaná, v2 so 4 zmenami od klienta) dáva **rovnaké čísla v Skladaní,
Rozpočte naživo, Ponuke, PDF aj XLSX** (v1 57 886,52 €, v2 54 655,37 €), porovnanie verzií hovorí pravdu a v1 sa po v2
nezmení. Koordinátor rozhodol:

- **R1 – Opraví sa 19 nálezov a 2 zvyšky k21 v štyroch balíkoch** (tabuľka §4): B1 agent a skripty, B2 Správa,
  B3 zákazky a Ponuka, B4 štarty, pásy a súvislosti. Najmenšou zmenou, všeobecne (rozhoduje tvar definície, nie kód
  modulu ani vzorový byt), s testami.
- **R2 – Výstup sa v tomto kole nemení.** B7 (súhrn platieb na strane 1 PDF), C1 (skloňované balenia v PDF), C2 (cent
  DPH v XLSX) a C9 (názov montáže zásteny v 03 vs. dvere v 09) menia PDF / XLSX alebo dáta cenníka. Pridávajú sa
  k zoznamu pre kolo, ktoré výstup mení so súhlasom zadávateľa (k21 B14, C4, C13). B7 a C9 sú aj otázky pre neho.
- **R3 – Skript nesmie potichu nasypať kusy do prvej miestnosti (A1).** Pri spustení v inej zákazke idú kusy do
  miestností tejto zákazky podľa toho, kde boli v pôvodnej (rovnaký názov alebo šablóna miestnosti, inak návrh
  dlaždice). Čo sa nedá umiestniť, výsledok skriptu povie vetou („Šatník v tejto zákazke nie je – šatníková skriňa
  1 ks vynechaná“; „Radiátor: v skripte 5, tu 3 miestnosti s oknom – dal som 3“). Skript ako recept bez kusov (k20
  nápad 2, k22 nápad 1) sa nerobí.
- **R4 – „pridaj“ vždy pridáva (A3).** „pridaj 2 hodiny …“ pri zapnutej dlaždici pripočíta („4 → 6 hod.“). Prepisuje
  iba „nastav / zmeň … na N“.
- **R5 – Zvyklosti z dlaždíc sa v tomto kole neučia (A5).** Čo sa majú učiť, je otázka pre zadávateľa (k22 nápad 2).
  Obrazovka Zvyklostí povie pravdu, z čoho sa učia. Skript zo zvyklosti v konfigurátore s dlaždicami nepridá pôvodnú
  položku, ktorú už rieši dlaždica, a povie to („Montáž a demontáž je v dlaždici Montáž – pridajte ju tam“).
- **R6 – Pravda namiesto nového správania pri pásoch a súvislostiach (B5, B6).** Pás a jeho výsledok povedia,
  do ktorej miestnosti vec dali. Ak tam už je iná vec toho istého kroku, veta to povie (s Vrátiť). Klimatizácia
  dostane kontrolu súvislosti s „Otvoriť“ (prívod v Elektroinštalácii, pri kazetovej podhľad v Stavbe – práca). Kam
  pás vec dá, sa nemení. **Opravy idú do kódu, ktorý skladá vety a kontroly, nie do `lib/data/jadro/definicie/*.ts`**
  (definície sú v ostrej DB ako revízia 1).
- **R7 – Editor nenechá predvolený text ani predoznačenie (A4, B4, C5).** Názov riadku novej dlaždice a popis
  odpočtu idú za tým, z čoho vznikli, kým ich admin sám neprepíše. Nový krok nemá predvolenú sekciu, nový parameter
  nemá predvolenú voľbu a nový odpočet nemá predvolenú dlaždicu.
- **R8 – Zvyšky k21.** C11 – rozpis nákladu AI podľa účelu (`ai_spotreba.ucel`, bez migrácie) ide do B2. B11 – agent
  „… do každej izby“ povie vynechanú ručnú miestnosť ako štart – ide do B1. B13 – nesúlad formátu obkladu a montáže
  sa **nerobí**: formát je iba text v názvoch, definícia ho ako údaj nenesie, porovnanie by stálo na slovách.

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P4 – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k22-gen` (main 069432e) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K22/p/` – **kód nemení** |
| **B1 – agent a skripty** | `k22-b1` · `/srv/macguyver/wt/k22-b1` | 3321 · `macguyver_w3_test` | `lib/agent/**` (okrem `zvyklosti.ts`), `components/agent/**`, `lib/konfigurator/dynamicky/prace.ts`, `e2e/k22-b1*.spec.ts` |
| **B2 – Správa** | `k22-b2` · `/srv/macguyver/wt/k22-b2` | 3322 · `macguyver_w4_test` | `components/sprava/**`, `lib/sprava/**`, `lib/agent/zvyklosti.ts`, `components/nastavenia/NastaveniaAi.tsx`, čítanie `ai_spotreba` (`lib/ai/naklad.ts`, `lib/data/jadro/nastavenia.ts`), `e2e/k22-b2*.spec.ts` |
| **B3 – zákazky a Ponuka** | `k22-b3` · `/srv/macguyver/wt/k22-b3` | 3323 · `macguyver_w5_test` | `components/zakazky/**`, `components/ponuka/**`, `components/ram/**`, `components/vyber-konfiguratorov/**`, `components/modul/*.tsx` (mimo `dynamicky/`), `lib/pohlady/**`, `lib/store/texty.ts`, `lib/export/subor.ts`, `e2e/k22-b3*.spec.ts` |
| **B4 – štarty, pásy a súvislosti** | `k22-b4` · `/srv/macguyver/wt/k22-b4` | 3324 · `macguyver_w6_test` | `lib/konfigurator/dynamicky/**` (okrem `prace.ts`), `components/modul/dynamicky/**`, `lib/ai/suvislosti.ts`, `e2e/k22-b4*.spec.ts` |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – B3

| č. | návrh / zadanie | ako je postavené | prečo |
|---|---|---|---|
| A2 | odkaz „Otvoriť verziu 2 (rozpracovaná)“ v páse staršej verzie | **tlačidlo** (vedľajšie) v páse kroku 1, Výmer, Skladania (aj Tabuľky a dynamického konfigurátora – spoločný `StavUkladania`) a Ponuky: aktivuje zákazku bez pevnej verzie (ten istý čin ako „Otvoriť zákazku“ a klik v zozname) a obnoví **tú istú obrazovku**, focus dostane nadpis. Veta odoslanej verzie s novšou: „… Zmeny sa robia v najnovšej verzii.“ (nie „v novej verzii“) | čin mení voľbu verzie (cookie), nie je to prechod na inú adresu; rozpočtár ostane tam, kde bol |
| A2 | Čitateľ bez nemožného činu (k21 C5) | aj v **staršej neodoslanej** verzii: „Prezeráte staršiu verziu … Máte prístup iba na čítanie …“ (`TEXTY.staraCitanie`, vety kroku 1 a Výmer) – predtým „Zmeny robte v poslednej verzii“ | k21 C5 riešil iba odoslanú verziu; odkaz na najnovšiu Čitateľ má |
| A2 | údaj o najnovšej verzii | `AktivnyRozpocet.verzia.najnovsia` (číslo a stav) z dotazu, ktorý `zistiAktivnu` už robil (`lib/data/jadro/aktivna.ts`, `lib/data/rozpocet.ts` – server zákaziek a verzií), shell `ZakazkaShellu.novsia` | bez neho obrazovka nevie, že novšia verzia je a v akom stave |
| A2 | „vytvorte novú verziu“ všade | vety agenta (`components/agent/pohlad.ts` – „Pre zmeny vytvorte novú verziu.“) som **nemenil** (územie B1) | v staršej verzii s novšou ostáva v paneli Agent stará veta – na zváženie vo fáze C |
| B3 | „Do ponuky: cca. 5 týždňov“ | „V ponuke bude: „cca. 5 týždňov““ (ten istý tvar ako Správa → Texty ponuky), bez textu „V ponuke bude: „Termín bude určený vzájomnou dohodou.““; pri voľbe **Dátumy** s textom „V ponuke bude text termínu „cca. 5 týždňov“, nie dátumy.“; pod tým „Text termínu sa v zákazke nedá zmeniť.“ + rozpočtár „Predvolený text pre nové zákazky nastavuje administrátor v Správe.“, Admin odkaz „Predvolený text v Správe“ (`?zalozka=texty`) | text termínu má v PDF prednosť aj pred dátumami (`textTerminu`, logika PDF sa nemení); čin na zmazanie textu v zákazke zadanie nežiada |
| B3 | súhrn ako PDF | súhrn berie `textTerminu` (tá istá funkcia ako PDF a XLSX): chýbajúci dátum „[UKONČENIE]“ / „[ZAČIATOK]“ (predtým „…“), dlhý text skrátený na 60 znakov „…“ (celý po rozbalení) | „presne to, čo pôjde do PDF“ |
| C6 | „Skladanie · 07 Okná · 6. z 17“ | „Skladanie · 07 Okná · 6. zo 17“ (predložka `zZo`), pod 768 px „6. zo 17“ (k19 C4 „6 zo 17“ – pribudla bodka radovej číslovky); pri nedostatku miesta (1 024 s panelom) sa bodkami skracuje názov, poradie ostáva celé | radová číslovka sa nepomýli s číslom konfigurátora |
| C6 | „Ďalej“ na obrazovke vypnutého | spodná lišta ako pri ostatných: Späť = posledná sekcia predošlého zapnutého (inak Výmery), hlavné „Ďalej: <ďalší zapnutý v poradí modulov>“ (inak Ponuka); **„Zapnúť v zákazke“ je vedľajšie** | jedno hlavné tlačidlo na obrazovke |
| C6 | číslo na karte kroku 1 | vľavo hore oproti zaškrtnutiu (13 px / 800, `ink-2`), prístupný názov „05 Podlaha …“; `DlazdicaVyberu` (components/ui) sa nemení – číslo ide cez `nazov`. E2E pomocník `dlazdica()` (`e2e/priprava/k4-kroky12.ts`) pripúšťa číslo pred názvom | bez zmeny prvku UI a všetkých testov, ktoré dlaždicu hľadajú názvom |
| C7 | „v1 … → v2 … (rozdiel)“ | pod 768 px pod popisom riadku súčtov aj **zmenených konfigurátorov**, časti sa zalamujú celé; 1 024 a 1 440 bez zmeny | konfigurátory mali ten istý problém (bez sumy v1) |
| C11 | jeden tvar mena vydanej verzie | **jeden tvar pre každú verziu**: „Ponuka-<názov zákazky>-v<N>.pdf“, „Rozpocet-<názov zákazky>-v<N>.xlsx“ – číslo ponuky sa do mena nedáva; vydaná berie názov zákazky z času odoslania (ako hlavička PDF). Rozpracovaná ostáva ako doteraz | rozpočtár hľadá súbor podľa zákazky (tak ju vidí v Zákazkách), „v1“ = „Verzia 1“; PDF stiahnuté pred odoslaním, po ňom aj z Vydaných ponúk má jedno meno (P4 videl dve mená práve pred a po odoslaní); číslo ponuky je v PDF. Pri vydanej verzii premenovanej zákazky má XLSX aktuálny názov (route XLSX som nemenil) |

## 4. Nálezy prechodu očami a čo sa opraví

Plné znenie (čo rozpočtár / admin vidí, príčina `súbor:riadok`, snímky): `K22/p/NALEZY.md`.

| č. | čo | rozhodnutie | balík |
|---|---|---|---|
| A1 | skript z 3+1 v byte 2+1: „Radiátor – Obývačka 5×“, „okno – Kuchyňa 3×“, „Šatníková skriňa – Spálňa 2×“ (+~3 300 €) | kusy podľa miestností tejto zákazky, čo sa nedá, povie veta (R3) | B1 |
| A2 | po „Verzia 1 · Otvoriť“ otvorí každý klik v zozname znova uzamknutú v1 | klik v zozname vždy otvorí poslednú verziu; v starej verzii pás s odkazom na najnovšiu („Otvoriť verziu 2 – rozpracovaná“) | B3 |
| A3 | „pridaj 2 hodiny murárske práce“ → „4 → 2 hod.“ | „pridaj“ pripočíta, prepisuje iba „nastav / zmeň na“ (R4) | B1 |
| A4 | nová dlaždica „Záverečné upratovanie“ ide do ponuky ako „Nová práca – celý byt“ | názov riadku ide za názvom dlaždice, kým ho admin neprepíše (R7) | B2 |
| A5 | Zvyklosti sa učia iba z pôvodných položiek; prijatý skript zdvojí montáž okien (+277,01 €) | pravdivá veta, z čoho sa učia; skript nepridá položku, ktorú rieši dlaždica, a povie to (R5) | B2 veta · B1 skript |
| B1 | veta „Šatník nemá druh miestnosti …“ pri štarte pre kúpeľňu; pri „Kompletnej“ (dvere 6 namiesto 7) chýba | veta iba pri výbere do všetkých izieb / celého bytu; rátať aj návrhy množstva podľa značky | B4 |
| B2 | „vypni kamenárstvo“ v otvorenom Kamenárstve → otázka bez možností | vypne otvorený konfigurátor, ak z neho nič nie je v rozpočte; otázka bez volieb nikdy | B1 |
| B3 | Texty ponuky „termín dohodou“, PDF „cca. 5 týždňov“ pri 9 konfigurátoroch | súhrn a rozbalenie povedia text, ktorý pôjde do PDF | B3 |
| B4 | popis odpočtu ostane „stará omietka“ po zmene na dlažbu | popis ide za dlaždicou, kým ho admin neprepíše (R7) | B2 |
| B5 | pás dá posuvné dvere do Kúpeľne vedľa otočných, kazetovú do Obývačky vedľa nástennej | pás a výsledok povedia miestnosť; ak tam už je vec toho istého kroku, veta s Vrátiť (R6) | B4 |
| B6 | klimatizácia bez kontroly prívodu a podhľadu, poznámky bez „Otvoriť“ | kontrola súvislosti s „Otvoriť“ v kóde kontrol (R6) | B4 |
| B7 | 16 platobných podmienok v PDF bez súhrnu | R2 – mení výstup, otázka pre zadávateľa | – |
| C1 | „7 vrece“, „8 kanister“ v PDF | R2 – mení výstup | – |
| C2 | DPH konfigurátora o cent PDF vs. XLSX | R2 – mení výstup | – |
| C3 | „(aktive standard)“, „electrolux ew7w368si“ vo vetách agenta | voľba bez zmenšenia písmen (iba prvé písmeno) | B1 |
| C4 | „v detskej izbe zmeň laminát na vinyl“ → AI; „pridaj stavebné púzdro do kuchyne“ → AI | miestnosť na začiatku vety; pri dlaždici bez miestností miestnosť vynechať s vetou | B1 |
| C5 | nový krok „Práce búracie“, parameter „Možnosť A“, odpočet „Stará omietka“ predvolené | bez predvolenej sekcie (povinná), voľby a dlaždice odpočtu (R7) | B2 |
| C6 | karty v kroku 1 bez čísla 01 – 18; „konfigurátor 6 zo 17“ pri 07; vypnutý konfigurátor bez „Ďalej“ | číslo na karte, hlavička s číslom konfigurátora aj poradím, „Ďalej“ aj na obrazovke vypnutého | B3 |
| C7 | Porovnanie verzií pri 390 bez hlavičky a bez sumy v1 | pri úzkej šírke „v1 … → v2 … (rozdiel)“ | B3 |
| C8 | Zvyčajné počty „wc“, „kupelna“, „obyvacka“ | `nazovZnacky` | B2 |
| C9 | 03 „Montáž sprchovej zásteny jednokrídlovej“ vs. 09 „Sprchové dvere posuvné“ | R2 – dáta cenníka, otázka pre zadávateľa (k19 nápad 5) | – |
| C10 | cenník pri 390 bez ceny | predaj pod názvom položky | B2 |
| C11 | to isté PDF v1 raz „Ponuka-Byt-Kovacova-3-1-v1.pdf“, raz „Ponuka-2026-005-1-v1.pdf“ | jeden tvar mena pre vydanú verziu | B3 |
| k21 B11 | agent „… do každej izby“ potichu vynechá ručnú miestnosť | veta ako pri štarte (R8) | B1 |
| k21 C11 | náklad AI bez rozpisu | rozpis podľa účelu (sprievodca, texty ponuky, návrhy cien, príkazy agenta) z `ai_spotreba.ucel` (R8) | B2 |

**Pre zadávateľa (pribudne k otázkam k17, k19 – k21):** B7 (súhrn platieb na strane 1 PDF), C9 (názov montáže
zásteny / dverí v 03 vs. 09), A5 (z čoho sa majú Zvyklosti učiť – dlaždice a voľby, nápad 2), A1 / nápad 1 („Nová
zákazka z tejto“ s klientom a konfigurátormi ako pravidlami). Dáta cenníka firmy na overenie: „Drážkovanie do panelu –
železobetón 294,80 € / m“ a „pokládka kabeláže do drážky 416,90 € / ks“ (vyzerá na paušál so zlou MJ), „Kovanie – PR –
Mušľa WC 79,34 €“ (cena ako posuvné krídlo), „Osadenie interiérových dverí“ a „Montáž kovania“ bez ceny.
