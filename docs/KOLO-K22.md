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

### Odchýlky pri stavbe – B2

Balík B2 (vetva `k22-b2`): Správa – A4, A5 (veta), B4, C5, C8, C10, k21 C11. Logika v `lib/sprava/definicia/upravy.ts`
(`premenujDlazdicu`, `premenujKrok`, `novyOdpocet`, `zmenDlazdicuOdpoctu`, `popisOdpoctu`), `chyby.ts` (nevybraná sekcia
a dlaždica odpočtu ľudsky), `texty.ts` (`vetaNazvuRiadku`), `lib/agent/zvyklosti.ts` (`VETA_ZDROJA_ZVYKLOSTI`),
`lib/ai/naklad.ts` (`rozpisNakladu`) a `lib/data/jadro/nastavenia.ts` (`nakladMesiacaPodlaUcelovDb`).

| Nález | Rozhodnutie (§1, §4) | Stav | Prečo |
|---|---|---|---|
| A4 | názov riadku ide za názvom dlaždice, kým ho admin neprepíše | prvý text šablóny sa pri premenovaní dlaždice zmení, keď je to text a rovná sa doterajšiemu názvu dlaždice alebo „Nová práca“ (bez medzier na okrajoch – tie ostávajú); hlavička „Riadok v rozpočte“ aj ukážka idú hneď; veta záložky Názov podľa toho, čo platí: „Prvý text ide za názvom dlaždice, kým ho nezmeníte. Agent podľa názvu riadku hľadá súvislosti – je dobré, keď sa začína ako položka cenníka (…).“ (bez prvej vety, keď text za názvom nejde). **Navyše otázka nového kroku** („Nový krok?“) ide za jeho názvom, kým ju admin neprepíše | ten istý predvolený text ako pri dlaždici (R7, snímka P4 112). Pravidlo platí aj pre existujúcu dlaždicu, ktorej prvý text sa rovná názvu – pri jej premenovaní (úprava admina odteraz); dáta v DB sa nemenia. Súčasti (`novaSucast`) mechanizmus nedostali – mimo nálezu |
| A5 | pravdivá veta | `VETA_ZDROJA_ZVYKLOSTI` pri prázdnom stave (namiesto „Návrhy pribudnú samé …“) aj nad zoznamom návrhov; veta o malom počte ponúk ostala | návrhy prirážky a textov ponuky sa učia zo všetkých odoslaných ponúk (aj z dlaždíc) – veta preto menuje iba skripty a „zvyčajne aj“ |
| B4 | popis ide za dlaždicou | popis = názov odpočítanej dlaždice malým začiatočným písmenom (skratka ako „SDK“ ostáva – predtým `toLowerCase` celého názvu); ide za dlaždicou, kým je prázdny alebo rovný popisu doterajšej dlaždice | – |
| C5 | nový krok bez sekcie, nový parameter bez predvolenej voľby, nový odpočet bez dlaždice | krok: voľba „— vyberte sekciu —“, chyba pri poli aj v pätke, „Pridať krok“ nepustí. Odpočet: „— vyberte dlaždicu —“, chyba pri poli, časti plochy a „Z jej výskytov“ až po výbere; „Od čoho“ ostáva prvá veličina dlaždice. Parameter „Voľby s cenou“ (mimo materiálu k práci): `predvolena: null` **a `bezPredvolenej: true`**; výber „Predvolená voľba“ v editore 01 – 05: „žiadna – vyberie rozpočtár“ = `bezPredvolenej`, parameter s `predvolena: null` bez neho = „prvá voľba v zozname“ | jadro dáva pri `predvolena: null` bez `bezPredvolenej` prvú voľbu (`predvolenaHodnota`) – „žiadna“ bola v 01 – 05 nepravda. `bezPredvolenej` už nie je znak polí k17 (`dlazdicaK17`, upravené očakávanie v `k17.test.ts`) – inak by jeden nový parameter prepol celý editor 01 na polia k17. Varianty materiálu a parametre bez ceny (info, príplatok, výška) ostali – jadro pre ne „nič“ nepozná |
| C8 | `nazovZnacky` | tučne meno značky s veľkým začiatočným písmenom („Kúpeľňa“, „Mokrá miestnosť“), miestnosti šablóny pod ním iba keď nie sú to isté slovo; ľudsky aj popisy buniek („Zásuvky – kuchyňa“), ponuka riadku, návrhy a vzor nového typu a rada | čítačka by inak čítala kód; nové znenie popisu bunky v `editor04.test.tsx`, `e2e/k15-elektroinstalacia.spec.ts`, `e2e/k15-sprava-elektro.spec.ts` (to isté správanie) |
| C10 | predaj pod názvom | „predaj 12,00 € / ks“ pod názvom, kým je box užší ako tabuľka (600 px – container query), položka bez ceny ho nemá; stĺpce sa nemenia | – |
| k21 C11 | rozpis podľa účelu | veta „AI tento mesiac stála 0,27 USD: sprievodca novej zákazky 0,20 USD, texty ponuky 0,05 USD a voľné príkazy agenta 0,02 USD.“ – celok aj časti z jedného dopytu (ten istý mesiac ako štatistika agenta), časti na 4 miesta najväčším zvyškom (súčet ukázaných častí = ukázaný celok), nulová časť sa vynechá. Názvy: texty ponuky = text, poznámky, e-mail, zhrnutie zmien; voľné príkazy agenta = `agent` a `poradca`; ďalej kontrola súvislostí, čítanie ponuky dodávateľa (PDF); neznámy účel (aj `evaluacia`, `overenie`) = „iné“. Rozpis ide v `PrehladSpotreby.mesiac` (`prehladSpotrebyDb`); bez neho veta `ZA_CO_AI` ako doteraz | dopyt štatistiky agenta (`lib/data/agent/ulohy.ts`) je mimo územia – nový dopyt je v `lib/data/jadro/nastavenia.ts`; E2E `k11-agent-prace` – nové znenie vety |

### Odchýlky pri stavbe – B4

- **B1 – „druh, aký by ručná miestnosť mohla mať“ podľa šablón firmy.** Rozhoduje tvar dát, nie kód modulu: druh = značky
  šablóny, ktorá nemá vlastnú značku (každú jej značku má aj iná šablóna – dnes Detská izba `izba`;
  `druhyRucnejMiestnosti` v `lib/konfigurator/dynamicky/nepridane.ts`). Veta sa ukáže iba pri výbere štartu, do ktorého
  ten druh patrí. Firma bez takej šablóny vetu neuvidí nikde. Aj 17 „Obývačka a spálňa“ ju už nemá (konkrétne miestnosti
  – test k21 aj E2E `k21-b3` upravené).
- **B1 – počet z návrhu** sa ráta iba pri výskyte bez miestností (Interiérové dvere v 01). Vec po miestnostiach (11 Otočné
  dvere) vybavuje veta „štart ju vynecháva“ ako doteraz. Veta „Rátajú sa: … Šatník nemá druh miestnosti – neráta sa.“ je
  iba pri počítadle s čipom návrhu (`DlazdicaPrace`). V „Kde a koľko“ veci nie je, lebo čipy miestností to ukazujú samy.
- **B5 – „iná vec toho istého kroku“ zúžená na vec rovnakého druhu**: rovnaké podstatné meno v `tvary` („dvere“ /
  „posuvné dvere“, „klimatizácia“ / „kazetová klimatizácia“) alebo zhoda počtov v definícii. Doslovné znenie by hlásilo
  nezmysly: v 09 sú umývadlo, vaňa a WC v jednom kroku, v 12 drez a kôš, v 14 rúra a mikrovlnka.
  - Klik na dlaždicu veci má oznam iba vtedy, keď kus ide vedľa veci rovnakého druhu. Inak je bez oznamu ako doteraz.
  - Pás prepojenia (01 → 05, 01 → 09, 03 → 09, 04 → 10) sa nemení: miestnosti menuje už teraz a zrkadlí zdroj.
  - Príkaz agenta „pridaj kazetovú klimatizáciu“ (územie B1, `prace.ts`) to zatiaľ nehovorí. Na to slúži
    `kamPridane` / `dovetokKam`.
- **B6 – kontrola stojí na slovníku, nie na pravidle modulu.** Či a kde sa kontroluje, rozhodne veta definície:
  - musí platiť pre výskyt;
  - musí menovať iný konfigurátor zákazky – katalógový názov s veľkým písmenom za „v / vo“
    (`lib/konfigurator/dynamicky/poznamky.ts`).

  Čo sa hľadá, povie slovník `POTREBY_POZNAMOK` v `lib/ai/suvislosti.ts`: prívod, podhľad = sadrokartónový strop.
  - Do `PRAVIDLA` sa nepridalo nič, inak by panel ukázal ten istý bod dvakrát.
  - Kontrola je za celý konfigurátor, nie za miestnosť. Podhľad v inej miestnosti ju tiež umlčí (žiadny falošný poplach).
  - Prívod musí menovať vec dlaždice („Prívod ku klimatizácii“, „Zapojenie klimatizácie“). Trojfázový prívod k varnej
    doske nestačí. Zásuvka v mriežke 04 alebo „Kábel CYKY“ bez slova klimatizácia kontrolu neumlčí.
  - Veta o drážke dostala oba odkazy. Novú kontrolu nemá, panel ju má z pravidla `klimatizacia-drazka` ako doteraz.
  - Kľúč súvislosti je `poznamka:<potreba>:<cieľ>`: klimatizácia aj kazetová bez prívodu dajú jeden bod. Body pribudnú aj
    v čísle na tlačidle Agent.
- **B6 – text odkazu:** vygenerovaný odkaz je „Otvoriť konfigurátor Elektroinštalácia“ / „Otvoriť Stavbu – práca“ ako
  ostatné súvislosti. Odkaz z definície (garniža v 16) ostáva „Otvoriť“.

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

### Odchýlky pri stavbe – B1

- **A1 – kde boli kusy:** krok skriptu `rychlyStart` (vložené výskyty) nesie nové voliteľné pole `miesta` (paralelné
  s výskytmi, JSONB bez migrácie): pri veci, ktorej rozmiestnenie nepovie výber značkami ani návrh, názov, značky a kusy
  každej miestnosti a kusy „Inde“. Pri spustení: rovnaký názov → rovnaké značky (druh šablóny – Detská izba → Izba) →
  miestnosť z návrhu dlaždice, kam ešte nejde kus tej veci; čo nemá kam, sa nepridá a veta to povie bez zhody rodu
  („Šatník v tejto zákazke nie je – vynechané: Šatníková skriňa 1 ks.“ namiesto „… vynechaná“). Zákazka bez miestností
  ako doteraz („Inde“). Jadru sa rozmiestnenie podá vo výskyte štartu tou istou cestou ako výskyt podľa prepojenia
  (`VyskytStartuSKodmi` v `lib/kalkulacia/konfigurator/volby.ts`, U4) – typ jadra sa nemenil, cestu strážia testy.
- **A1 – skript spred k22:** nemá `miesta`; pri veci s počtom na predvolenom mieste (`pevne ≥ 2`) jediný výskyt veci
  s návrhom dostane kusy podľa návrhu („Radiátor: v skripte 5, tu 3 miestnosti s oknom – dal som 3.“), inak kusy
  ostanú na predvolenom mieste a veta to povie. Aby sa nový skript od starého rozlíšil, pole `miesta` ide (aj samé null)
  vždy, keď štart má taký tvar výskytu – aj zo „Uložiť ako skript“ z návrhu AI.
- **A1 – uloženie:** veta pod prehľadom „Kusy N vecí po miestnostiach dá skript v inej zákazke do miestností
  s rovnakým názvom alebo druhom – čo tam nebude, vynechá a povie to.“; „ručné rozmiestnenie“ vecí je teraz „ručné
  úpravy pri N veciach (prepnuté riadky alebo kusy mimo miestností …)“ – kusy po miestnostiach sa už nestratia.
- **A3:** čip nejasnej práce nesie počet a číslo s jednotkou z príkazu („pridaj 2 hodiny kontroly“ → čip
  „Murárske práce“ = „pridaj 2 hodiny Murárske práce“ → „6 → 8 hod.“); bez počtu ako doteraz (zapne ako klik).
- **A5:** pravidlo platí pre **skript zo zvyklosti** (pôvod `zvyklost`) – skript zo zákazky nesie svoje pôvodné
  položky verne (inak by skript zo staršej zákazky v konfigurátore s dlaždicami nepridal nič). Dlaždica rieši položku,
  ak je položka cenníka v jej hlavnom riadku, súčastiach alebo cenových voľbách (`katalogyDlazdic(…, { vsetkySucasti })`);
  skrytá dlaždica a skupina materiálu z prác iného konfigurátora iba vtedy, keď ich zákazka má. Keď dlaždica už v zákazke
  je, veta „… je v dlaždici Montáž a demontáž – tá už je v zákazke.“. Pôvod skriptu podá aj Nová zákazka so skriptom
  (`lib/data/agent/nova-zakazka.ts`, jeden riadok mimo územia).
- **B2:** rozhoduje, či v rozpočte je dlaždica s **tým istým slovom** (aj v inom tvare – „klimatizácie“ = Klimatizácia,
  k17 ostáva); podobné slovo („kamenárstvo“ ~ „Kamenné parapety“) nestačí a „vypni …“ vypne otvorený konfigurátor
  aj vtedy, keď v ňom niečo je (ako z iného konfigurátora, s Vrátiť). „odober kamenárstvo“ bez dlaždice v rozpočte =
  „V konfigurátore nie je: Pracovná doska ani Kamenné parapety.“; panel neukáže otázku bez volieb nikde (odobratie,
  zmena, miesto veci, karta) – namiesto nej veta, čo napísať.
- **C3:** malé je iba prvé písmeno, keď je prvé slovo bežné slovo (`malymVolba`); názov s druhým slovom veľkým
  písmenom alebo s kódom („Aktive Standard“, „Electrolux EW7W368SI“, „Laminát HOME Classic“) ostáva celý. Samotná značka
  jedným slovom by sa zmenšila – v dátach firmy taká voľba nie je.
- **C4:** veta „Po miestnostiach sa neráta: Stavebné púzdro pre posuvné dvere – pridal som 1 ks.“ (názov za dvojbodkou –
  bez zhody slovesa s názvom v množnom čísle, ako pri „odober“). Po miestnostiach sa neráta dlaždica na kusy, s ručným
  množstvom a s rozmerom (`DlazdicaPrikazu.bezMiest` pre ručné množstvo a rozmer); práca po miestnostiach („pridaj
  nivelizáciu do kúpeľne“) ostáva ako doteraz (AI). Miestnosť na začiatku: predložka a miestnosti zákazky pred slovesom
  pridaj / odober / vypni / zmeň / nastav / prepni / daj preč (`presunMiestnosti`).
- **k21 B11:** veta „Šatník nemá druh miestnosti – vynechal som ju, pridajte ju ťuknutím.“ (zámeno „ju“ = miestnosť ako
  pri štarte, nie „ho“ – rod miestnosti z názvu nepoznáme). Príde pri návrhu kusov so značkou („do každej izby“) a pri
  „Naraz:“ s výberom podľa značky, iba pri druhu, aký môže ručná miestnosť mať (značky šablón, ktoré sú aspoň v dvoch
  šablónach – izba áno, kúpeľňa nie; to isté pravidlo ako `druhyRucnejMiestnosti` balíka B4 pre štart, kým sa vetvy
  nezlúčia, je zdvojené); pri menovanej miestnosti nie. Pomocník `lib/agent/bez-druhu.ts` (nepridane.ts sa nemenil –
  iba číta `sablonaMiestnosti`).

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

## 5. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k22`, B1 – B4, HEAD 7fad498) prešiel ako celok: brány, šev balíkov v prehliadači nad testovacou DB
(zákazka s 8 miestnosťami vrátane ručného Šatníka a šablónami; zákazka s klimatizáciou a Kompletnou v 01 a 04; skript
z bytu s 8 miestnosťami spustený v menšej zákazke s inými názvami miestností; zákazka bez miestností s 07 Okná; kópia
VZOR s odoslanou v1 a rozpracovanou v2), Správa (editor 01 – nová dlaždica, nový krok, nový parameter, nový odpočet;
04 Zvyčajné počty; cenník; Zvyklosti; AI a kredit), Čitateľ v odoslanej v1 a rozpracovanej v2, pri 1 440, 1 024 (aj
s panelom Agent) a 390 px, svetlý aj tmavý, a celá sada E2E pri troch šírkach. Opravené najmenšou zmenou:

| Šev | Čo | Prečo |
|---|---|---|
| 1 – AI a kredit (B2) | `textStatistiky(s, rozpis)`: keď rozpis nákladu má voľné príkazy agenta a úloha s AI zapísaná nie je, nadpis povie, čo ráta – „Tento mesiac agent nespravil žiadnu úlohu bez AI (skripty a pravidlá).“ / „… spravil 3 úlohy bez AI (skripty a pravidlá).“; bez nákladov ako doteraz („… zatiaľ nič nerobil.“), s úlohami s AI ako doteraz | nadpis ráta `agent_uloha`, rozpis `ai_spotreba` – „nič nerobil“ vedľa „voľné príkazy agenta 0,0217 USD“ si protirečilo (zrušený príkaz sa ráta ako úloha bez výsledku) |
| 4 – kam vec išla (B1 × B4 B5) | `vetaKamAgenta` (`kam.ts`) vo vete agenta: „pridaj kazetovú klimatizáciu“ → „Pridané: Kazetová klimatizácia – Obývačka · 3,5 kW.“ + „Obývačka už má klimatizáciu.“; vec zapnutá ako klik + „Do miestnosti Obývačka – Obývačka už má klimatizáciu.“ | klik na dlaždicu to hovoril, agent nie |
| 5 – verzia s novšou (B3 × panel) | `vetaBezPrava` / `vetaZakazane` s `novsia` (`ZakazkaShellu.novsia`): „Verzia je odoslaná – agent ju nemení. Zmeny sa robia v najnovšej verzii.“; `rezimAgenta` – Čitateľ aj v staršej neodoslanej verzii „len na čítanie“; veta starého režimu sa po „Otvoriť verziu 2“ zahodí (obe podoby) | panel posielal „vytvoriť novú verziu“, hoci pás hovoril „Zmeny sa robia v najnovšej verzii.“ |
| 6 – kontrola klimatizácie (B4 B6) | slovník prívodu aj „napoj“, „vyvod“, „zasuv“, „elektr“ – vlastná položka 04 „Zásuvka pre klimatizáciu“ / „Vývod pre klimatizáciu“ bod umlčí (overené v prehliadači: panel aj Kontrola bez bodu) | 04 nemá dlaždicu prívodu ku klimatizácii – rozpočtár ho dáva vlastnou položkou; „Zásuvka pre klimatizáciu“ bola falošný poplach. Všeobecný „Kábel CYKY“ či zásuvka v mriežke bez mena veci ostávajú bez umlčania (B4) |
| 7 – axe rýchle štarty (B3 §5) | `RychleStarty.tsx`: pás pod 768 px sa posúva iba s kartou na ťuknutie, samé stíšené karty idú pod seba | rad bez fokusovateľného obsahu bol posuvný (`scrollable-region-focusable` na 07 v zákazke bez miestností) |
| 10 – návrat a skript (B1 A1) | `scripts/db/navrat-k22-miesta.sql` – pred návratom odstráni `start.miesta` zo skriptov, krokov prijatých príkazov AI a návrhov zvyklostí | schéma krokov 069432e je `strictObject`: skript uložený v k22 by vrátila ako neplatný (overené schémou zo 069432e nad skriptom z prehliadača); po SQL ho prečíta, k22 ho spustí ako skript spred k22 |
| 11 – jeden zdroj druhu (B1 × B4) | `lib/agent/bez-druhu.ts` používa `druhyRucnejMiestnosti` a `rucneBezDruhu` z `nepridane.ts` | zdvojené pravidlo; správanie bez zmeny |
| 12 – vypni s obsahom (B1 B2) | `zmenaKonfiguratorov` – `ModulPrikazu.polozky`: „Vypnuté: Kamenárstvo.“ + „V konfigurátore Kamenárstvo ostávajú uložené 3 položky – do ponuky nepôjdu, kým ho nezapnete.“ (ako oznam kroku 1); Vrátiť vráti konfigurátor aj s položkami | veta mlčala o položkách |

**Overené bez zmeny:**

- **2 – ručná miestnosť jedny slová:** 17 „Do každej izby“ – „Šatník nemá druh miestnosti – štart ju vynecháva, pridajte
  ju ťuknutím“; agent „pridaj klimatizáciu do každej izby“ – „Šatník nemá druh miestnosti – vynechal som ju, pridajte ju
  ťuknutím.“; 01 Kompletná – „Šatník nemá druh miestnosti – v počte Interiérové dvere (6) sa neráta“; štart Kúpeľňa,
  17 „Obývačka a spálňa“, 04 Kuchyňa, 08 Háčiky a agent „do kúpeľne“ bez vety.
- **3 – skript × štarty × Zvyklosti:** skript z bytu s 8 miestnosťami (radiátory Obývačka 2, Kuchyňa, Spálňa, Detská
  izba, Šatník) v zákazke „Denná izba, Kuchynský kút, Izba pre hostí, Kúpeľňa s WC“ dal 2 / 1 / 1 podľa druhu a povedal
  „Detská izba v tejto zákazke nie je – vynechané: Radiátor 1 ks.“ a to isté o Šatníku (nič do prvej miestnosti); skript
  zo zvyklosti v 07 – „Skript nič nepridal. Montáž a demontáž okna je v dlaždici Montáž a demontáž – pridajte ju tam.“;
  Zvyklosti – „Skripty a „zvyčajne aj“ sa učia iba z položiek pridaných mimo dlaždíc … Práca zložená dlaždicami sa
  nepočíta.“ – hovoria o tom istom.
- **6 – klimatizácia:** 04 Kompletná bez prívodu – jeden bod v paneli aj v Kontrole (kľúč `poznamka:privod:…`, nič
  dvakrát); kazetová bez Sadrokartónového stropu bod podhľadu, so stropom bez neho.
- **8 – príklady:** príklady v paneli hodiny ani km neponúkajú; v 18 „pridaj demontáž elektroinštalácie“ prácu zapne,
  „zvýš prirážku na 105 %“ dá návrh.
- **9 – čísla:** „Skladanie · 07 Okná · 4. z 8“ pri vypnutom 06 (pod 768 px „4. z 8“), bočný panel 01, 03, 04, 07 …,
  karty kroku 1 „07 Okná“; meno PDF v1 z Ponuky, Vydaných ponúk aj zoznamu verzií „Ponuka-C-sev-verzie-v1.pdf“, XLSX
  „Rozpocet-C-sev-verzie-v1.xlsx“.
- **10 – opačne:** skript bez `miesta` (ako spred k22) v k22 – „Radiátor: v skripte 6, tu 3 miestnosti s oknom – dal som
  3.“ a kusy 1 / 1 / 1.
- **13 – čip nejasnej práce pri 390:** „pridaj 2 hodiny kontroly“ → čip „Murárske práce“ → „6 → 8 hod.“, „nastav … na 4
  hodiny“ → „8 → 4 hod.“.
- **Prechod očami:** editor 01 (nová dlaždica „Riadok v rozpočte: Záverečné upratovanie“, nový krok s prázdnou sekciou
  a chybou, parameter „žiadna – vyberie rozpočtár“, odpočet „— vyberte dlaždicu —“), 04 Zvyčajné počty, cenník pri 390
  s predajom pod názvom, štarty 01 / 04 / 08 / 11 / 17, 11 odporúčanie a oznam „Kúpeľňa už má otočné dvere“, 17 kazetová
  „Obývačka a Spálňa už majú klimatizáciu“, slovosled „v obývačke zmeň výkon klimatizácie na 3,5 kW“ bez AI, verzie (klik
  v zozname → v2, pás, porovnanie pri 390 „v1 66 131,21 € → v2 66 447,46 € (+316,25 €)“, termín „cca. 5 týždňov“ v súhrne
  aj „V ponuke bude“), Čitateľ v1 / v2. Kópia VZOR v1 66 131,21 € (zlatý súčet).

**Ostalo vedome:** pri 1 440 s otvoreným panelom Agent prekryje panel pravú časť spodnej lišty v kroku 1, vo Výmerách aj
na obrazovke vypnutého konfigurátora („Ďalej“ je pod panelom) – tak sa správa rám aj pred k22, Skladanie s časťami
obrazovky obsah zúži. axe `target-size` na kartách mriežky 04 pri 390 („čiastočne zakryté“) iba pri polohe karty pod
lepiacou spodnou lištou; po posunutí karty do zorného poľa 0 – nejde o zmenu k22.

**Merania** (podrobne `docs/ODCHYLKY.md` „Kolo k22“): brány nad zlúčeným stavom 7fad498 – typecheck a lint 0 / 0, `db:generate` bez novej migrácie („No schema changes“), Vitest s pokrytím 332 súborov / 3 470 testov, prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,15 / 87,38 / 94,68 / 96,42 %), build; po opravách fázy C Vitest s pokrytím 332 súborov / 3 472 testov, prahy prešli (celkovo 94,15 / 87,38 / 94,68 / 96,42 %) (nové testy v `components/agent/pohlad.test.ts`, `components/sprava/agent/texty.test.ts`, `lib/konfigurator/dynamicky/k22.test.ts`; nové očakávanie v `lib/agent/k21.test.ts` – Čitateľ v staršej verzii), snímky 01 – 18 a zlaté sady bez úpravy očakávaní. **E2E celá sada** (build s opravami fázy C, čerstvá testovacia databáza pri každom projekte; prešlo / preskočené / zlyhalo): desk-1440 **520 / 6 / 0** (23,2 min), lap-1024 **230 / 296 / 0** (12,5 min), mobil-390 **321 / 205 / 0** (15,8 min); preskočené = testy viazané na inú šírku; žiadny nestály test. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 82 behov – Správa (editor 01: nová dlaždica, nový krok, parameter, odpočet; 04 Zvyčajné počty; cenník; Zvyklosti; AI a kredit) pri 1 440 svetlý, 1 024 tmavý, 390 svetlý aj tmavý; zákazka (štarty 01 / 04 / 08 / 11, 07 bez miestností, 11 odporúčanie, 17 kazetová, 17 s panelom pri 1 024, 18 čipy, Kontrola, porovnanie, Texty ponuky) a Čitateľ (v1 / v2 – krok 1, Výmery, Skladanie s panelom, Ponuka) – 80 bez porušenia, bez vodorovného pretečenia; 2× `target-size` na karte mriežky 04 pri 390 (svetlý aj tmavý) iba v polohe pod lepiacou spodnou lištou (po posunutí do zorného poľa 0 – prvok aj lišta sú spred k22). `db:napln-spravu` nad naplnenou testovacou databázou po celej sade: „Nič nebolo treba doplniť.“
