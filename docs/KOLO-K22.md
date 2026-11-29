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
