# Kolo k23 – piaty prechod: mimo stola a za správcu

Kolo k22 je v ostrej od 30. 11. 2026 02:06 UTC (verzia 9eba762). Štyri prechody očami nad kópiou dát firmy (k19 – 23,
k20 – 24, k21 – 30, k22 – 23 nálezov) išli **pri stole**: myš, veľká obrazovka, stále spojenie, jeden človek. Celá
zákazka od nuly (k22) dáva rovnaké čísla na všetkých obrazovkách.

Skutočný život vyzerá inak:

- rozpočtár je na obhliadke **iba s telefónom**;
- spojenie na stavbe vypadáva;
- na jednej zákazke môžu byť **dvaja naraz** (brat na telefóne, zadávateľ na počítači);
- klient býva aj **firma**;
- správca mení ceny a importuje cenník, kým sú zákazky rozpracované aj odoslané.

Ostali aj oblasti, ktoré prechody nestihli (`K22/p/NALEZY.md` §5 a staršie):

- editor (nový rýchly štart, podmienka „Počíta sa“, Návrhy dlaždice, Sekcie ponuky);
- Zvyklosti „Zvyčajne aj“;
- tmavý režim pri 1 440 a 1 024;
- klávesnica a prístupnosť;
- Čitateľ v Skladaní.

Kolo k23:

1. **P5 – piaty prechod očami** v dvoch súbežných častiach nad dvoma čerstvými kópiami ostrých dát (kód sa nemení):
   - **P5a** – mobil na stavbe, výpadok siete, dvaja naraz, klient firma;
   - **P5b** – zmena cien a import, editor, Zvyklosti, tma, klávesnica, Čitateľ.

   Výsledok sú nálezy (§4).
2. **B – opravy** nálezov P5, ktoré nezávisia od zadávateľa (§2 doplní koordinátor po P5).
3. **C** – šev, celá sada E2E pri troch šírkach, dokumentácia; generálka nad kópiou ostrej; nasadenie (Peter súhlasil
   30. 11. 2026: „ok pokracuj, a ked to bude hotove tak nasad“).

Pravidlá kola:

- bez SQL migrácie a bez novej závislosti;
- **výstup 01 – 18 (snímky výstupu a zlaté sady) sa nemení.** Zmeny výstupu čakajú na súhlas zadávateľa: k21 B14, C4,
  C13 a k22 B7, C1, C2, C9;
- otázky pre zadávateľa (k17, k19 – k22 §4) kolo **nerieši**.

Od nasadenia k22 zadávateľ v ostrej nič nerobil: posledná ručná zmena je z 28. 11. V ostrej sú iba traja používatelia
s rolou správca, rozpočtár ešte nemá účet.

## 1. Rozhodnutia

P5a našiel 18 vecí (A 3 · B 10 · C 5), P5b 17 vecí (A 3 · B 4 · C 10). Plné znenie je v `K23/p/NALEZY.md` (predpona
`a-`) a `K23/p2/NALEZY.md` (predpona `b-`). Čísla sedia všade: Skladanie, Rozpočet naživo, Ponuka, PDF a XLSX dávajú
rovnaké súčty (v1 8 833,38 €, v2 8 050,30 €; po zmene cien 17 598,43 € a 18 146,61 €). Odoslaná v1 sa po zmene cenníka
nezmenila. axe (WCAG 2.2 AA) našiel 0 porušení v 67 behoch a cesta bez myši pri 1 440 prejde celá.

Chyby sú tam, kde prechody pri stole nemohli byť: bez signálu, dvaja naraz, správca mení ceny. Koordinátor rozhodol:

- **R1 – Opraví sa všetkých 35 nálezov v štyroch balíkoch** (a-A1 a a-B9 iba časťou, ktorá nemení výstup) (tabuľka §4): B1 ukladanie a dvaja naraz, B2 agent a súvislosti,
  B3 konfigurátory a ceny v zákazke, B4 Správa. Najmenšou zmenou, všeobecne (rozhoduje tvar definície, nie kód modulu
  ani vzorový byt), s testami.
- **R2 – Výstup sa ani v tomto kole nemení.** Do zoznamu pre kolo, ktoré mení výstup so súhlasom zadávateľa, pribudnú:
  - a-B9 – „DPH 0 %“ a „Spolu s DPH“ pri prenesení daňovej povinnosti v PDF a XLSX;
  - a-A1 – XLSX riadok s pevnou predajnou cenou bez nákupu ukazuje sumu, ktorá nie je v súčte.

  Bod Kontroly pred odoslaním o prenesení (a-B9) výstup nemení, robí sa.
- **R3 – Bez signálu sa práca nesmie stratiť potichu (a-A2).**
  - Po návrate siete (udalosť `online`) a po návrate do karty sa neuložené zmeny uložia samy.
  - Kým sú zmeny neuložené, zatvorenie alebo obnovenie stránky sa opýta prehliadačom (`beforeunload`).
  - Stav ukladania a jeho chyba sú vidno pri spodnej lište (kde je suma) na každej šírke, nie iba navrchu stránky.
  - Fronta zmien v prehliadači, ktorá prežije obnovenie, sa **nerobí** (nápad).
- **R4 – Dvaja naraz: každý vidí pravdu (a-A3, a-B6).**
  - Pri prechode na iný konfigurátor alebo obrazovku a pri návrate do karty sa načíta čerstvý stav zo servera, ak
    nie sú neuložené zmeny.
  - Konflikt je oznam pri lište, nie riadok navrchu: kto a čo zmenil, že moja zmena sa neuložila a čo obrazovka teraz
    ukazuje.
  - Tichý riadok „Zákazku pred chvíľou upravoval aj <meno>“ z histórie zmien (bez migrácie, bez zámku).
  - Odoslaná / uzamknutá verzia u druhého povie, ktorá verzia je najnovšia, a ponúkne „Otvoriť verziu N“.
- **R5 – Pevná predajná cena bez nákupu: výpočet sa nemení, obrazovka povie pravdu (a-A1).**
  - Riadok bez nákupu nemá zisk a do súčtu nevstupuje. Toto pravidlo `lib/kalkulacia` ostáva (v dátach firmy taký
    riadok nie je).
  - Štítok a Kontrola nepovedia „bez ceny“ pri zadanej cene. Povedia „chýba nákup – bez neho sa riadok neráta“.
  - Formulár „Doplniť cenu“ pri „Pevná predajná“ ukáže, že nákup je potrebný.
  - Cesta, ktorá k tomu viedla (a-B8), sa v konfigurátore s dlaždicami zmení na vlastnú položku konfigurátora.
- **R6 – Súvislosť a zvyklosť pridá vec tam, kam patrí, a povie to (a-B3, a-B8, b-A3).**
  - „Pridať prácu“ ide do miestností výskytu, ktorý súvislosť spustil, a veta ich menuje.
  - „Pridať položku“ v konfigurátore s dlaždicami otvorí vlastnú položku konfigurátora s predvyplneným názvom
    a ostane v Skladaní.
  - „Zvyčajne aj → Pridať“ zapne dlaždicu, ak položku rieši dlaždica (rovnako ako k22 R5 pri skriptoch). Ostane
    v Skladaní a dá oznam s Vrátiť.
- **R7 – Ceny v zákazke na jednom mieste (b-B2, b-C1, b-C3).** Snímka cien v zákazke ostáva (k21 B2), chýba však
  pravda o tom, že sa cenník zmenil.
  - Kontrola pred odoslaním a panel Agent majú bod „N položiek má v cenníku inú cenu (±X €) · Načítať všetky“. Načítanie
    je jedna zmena s Vrátiť pre celú verziu.
  - Štítok „príklad“ pri položke, ktorej cenník už má skutočnú cenu, to povie.
  - Oznam po načítaní menuje, čo sa zmenilo, a História nezapíše pole bez zmeny.
- **R8 – Správa: vratné a pravdivé (b-A1, b-A2, b-B1, b-B3, b-B4).**
  - Import porovnáva s dnešnou cenou. Starý export cenník naozaj vráti.
  - Náhľad importu ukáže výsledný predaj a povie, že stĺpec „Predaj / MJ“ sa neimportuje.
  - Uloženie ceny a import majú „Vrátiť“. Výsledok importu povie, ktorých rozpracovaných zákaziek sa týka.
  - Premenovanie sekcie premenuje sekciu aj v aktívnych definíciách (nová revízia ako pri inej úprave definície, staré
    zákazky bez zmeny) a povie kde.
  - Editor upozorní na parameter, ktorý už nemení množstvo ani cenu.
- **R9 – Náhľad pre klienta je papier (a-C1, b-C8).** Vždy svetlý ako PDF, bez Vrátiť a Agenta v ráme.

Nerobí sa (nápady pre zadávateľa a ďalšie kolá):

- „Poslať klientovi“ cez zdieľanie telefónu (a nápad 1);
- fronta zmien prežijúca obnovenie (a nápad 3);
- zámok zákazky;
- sekcia ako odkaz namiesto textu (b nápad 3);
- „Zvyčajne aj“ ako učenie z dlaždíc (k22 nápad 2).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **B1 – ukladanie a dvaja naraz** | `k23-b1` · `/srv/macguyver/wt/k23-b1` | 3321 · `macguyver_w3_test` | `lib/store/**`, `components/modul/*.tsx` (mimo `dynamicky/`), `components/ram/**`, `components/ponuka/**`, `components/miestnosti/**`, `components/zakazky/**`, `lib/data/ukladanie.ts`, nové čítanie histórie pre „upravoval aj“ (`lib/data/pritomnost.ts`), `e2e/k23-b1*.spec.ts` |
| **B2 – agent a súvislosti** | `k23-b2` · `/srv/macguyver/wt/k23-b2` | 3322 · `macguyver_w4_test` | `lib/agent/**` (okrem `zvyklosti.ts`), `components/agent/**`, `components/asistent/**`, `lib/ai/suvislosti.ts`, `e2e/k23-b2*.spec.ts` |
| **B3 – konfigurátory a ceny v zákazke** | `k23-b3` · `/srv/macguyver/wt/k23-b3` | 3323 · `macguyver_w5_test` | `lib/konfigurator/dynamicky/**`, `components/modul/dynamicky/**`, `lib/pohlady/**`, `lib/operacie/konfig.ts` (načítanie cien), `e2e/k23-b3*.spec.ts` |
| **B4 – Správa** | `k23-b4` · `/srv/macguyver/wt/k23-b4` | 3324 · `macguyver_w6_test` | `components/sprava/**`, `lib/sprava/**`, `lib/data/sprava/**`, `lib/agent/zvyklosti.ts`, `e2e/k23-b4*.spec.ts` |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – B4

| č. | odchýlka od návrhu | prečo |
|---|---|---|
| b-A1 | Od dnes ide zmenená cena, keď je „Platí od“ zo súboru prázdne, **rovnaké alebo staršie** ako dátum dnešnej ceny (veta „V súbore je staršia cena (platí od …) – nahradí dnešnú.“). Dátum novší ako dnešná cena (aj v minulosti) a budúci platí ako doteraz (k21 B9); budúci sa porovná s cenou platnou k nemu. Dva existujúce testy importu (`import.db.test.ts` – 1. 1. 2026 a 1. 2. 2026) majú dátum 2099, aby ďalej overovali „iný dátum platí“ | inak by sa každý dodávateľský cenník s minulým dátumom tváril ako starý export; staršie ako dnešná cena je presne prípad starého exportu |
| b-B1 | Predaj pred a po je samostatné pole riadku náhľadu (`predaj`), nie ďalší riadok `rozdiel`; veta o stĺpci „Predaj / MJ“ je jedna pre celý súbor (najviac 3 riadky menom, ďalšie počtom), aj pri riadku bez zmeny ceny | `rozdiel` overujú existujúce testy; admin, ktorý zmenil iba predaj, sa tak dozvie, že sa nič nestane |
| b-B4 | Dávka = čas transakcie (`now()`, mikrosekundy) v AuditLogu + admin + operácie `cennik.cena` / `cennik.uprav` / `cennik.import` (`lib/data/sprava/vratenie.ts`), bez migrácie. „Vrátiť import“ vráti aj polia (kým majú hodnotu z importu), zmaže nové položky (použitú v zákazke archivuje) a nových dodávateľov – nielen ceny. „Vrátiť“ dostalo aj „Uložiť prirážku“. Vzorová zákazka sa medzi rozpracované nerátá. „Vrátiť import“ je vedľa riadku stavu (mimo `role=status`) | `katalog_cena` (zdroj, čas vzniku) by vrátil iba ceny, `ulozena_davka` patrí zákazke; AuditLog nesie starú hodnotu každého poľa aj id ceny. Inak by cenník po „Vrátiť import“ nebol ako pred ním. Text stavu ostáva jedna veta (overuje ho aj k21 B2) |
| b-A2 | Premenujú sa sekcie kroku, dlaždice aj súčasti aktívnej definície toho konfigurátora (nová revízia, ak ju používa zákazka). Slová väzby na zákazku (`kZakazke.obsah.sekcia` – začiatky slov sekcií iného konfigurátora) sa nemenia | sú to slová na hľadanie v inom konfigurátore, nie názov sekcie |
| b-A2, b-C9 | „v konfigurátore Stavba – práca“ píše existujúci `vKonfiguratore` (k20 C2): pri Stavbe „v Stavbe – práca“, inak „v konfigurátore Kovovýroba“; veta prijatia „zvyčajne aj“ je „V Stavbe – práca vám agent v Skladaní pripomenie …“ | zhoda s vetami krokov skriptov a Správy; „v Skladaní Kovovýroba“ by bolo opäť nesklonené |
| b-C9 | „v 3 z 3 ponúk **s položkou „Zrkadlo“**“ namiesto „so Zrkadlom“ | inštrumentál ľubovoľného názvu položky („RÁM PRE ZRKADLO“) sa nedá vyskloňovať; agent v paneli (B2) ostáva pri „(v 3 z 3 ponúk)“ – názov A je vo vete |
| b-B3 | Hlási sa iba parameter, ktorý účinok **mal a stratil** (porovnanie s uloženou dlaždicou); veta je aj počas úpravy v pätke panela („Upozornenie – uloží sa aj tak“), nielen po uložení. Bez otázky „Odobrať ho?“ | informačný parameter, ktorý nikdy nič nerátal, by inak hlásil stále; nič potvrdzovacie |
| b-C4 | Bez predvoľby je iba ikona nového rýchleho štartu (dlaždica ostáva). Ikony majú aj `title`. „Odtieň“ a „Vzorka“ pri bielej sa nerobili | mimo bodov zadania |
| b-C5 | „{volby}“ ostáva v poli textom (nie čip); pod poľom ľudsky, čo z neho bude, a živá ukážka tlačidla; keď chýba, veta a „Vrátiť názvy volieb“. Značka voľby v podmienke je výber zo značiek volieb parametra menom (`nazovZnacky`; mená značiek berú aj hlavný riadok a súčasti – „podlozka“ = Podložka); parameter bez značiek volieb ostáva pri poli. Nadpis „Naraz: – návrhy miestností“ nemenený | čip by bol nový prvok editora; najmenšia zmena |
| b-C6 | Ukážkový riadok = kód začínajúci „UKAZKA-“ (bez ohľadu na veľkosť písmen). Existujúci test vzoru: vzor bez úprav nepridá nič, s prepísanými kódmi pridá 2 položky ako doteraz | ten istý kód dáva vzor |
| b-C10 | Prirážka hlavičky sa ráta zo všetkých položiek konfigurátora na strane (nie z prvej sekcie); cenníková cena nerozhoduje | hlavička patrí konfigurátoru |
| E2E | `k16-sprava-podlaha` vyberie ikonu nového štartu, `k10-agent-sprava` overuje nové vety Zvyklostí | ikona je povinná, texty podľa b-C9 |

## 4. Nálezy prechodu očami a čo sa opraví

Plné znenie (čo rozpočtár / admin vidí, príčina `súbor:riadok`, snímky): `K23/p/NALEZY.md` (a-) a `K23/p2/NALEZY.md` (b-).

| č. | čo | rozhodnutie | balík |
|---|---|---|---|
| a-A1 | pevná predajná 15 € × 6 m² bez nákupu: „bez ceny“, mimo súčtu, v PDF „— —“ | výpočet bez zmeny; štítok a „Doplniť cenu“ (B1) a Kontrola (B3) povedia „chýba nákup“ (R5); XLSX riadok → R2 | B1 · B3 |
| a-A2 | bez signálu: hláška navrchu mimo obrazovky, po návrate siete nič, obnovenie zahodí zmeny | samo-uloženie po `online` a návrate do karty, `beforeunload`, stav pri lište (R3) | B1 |
| a-A3 | dvaja naraz: rôzne súčty, prvá zmena po zmene druhého zahodená bez viditeľnej vety | čerstvý stav pri prechode a návrate, konflikt ako oznam, „upravoval aj“ (R4) | B1 |
| a-B1 | 10 Svietidlá: „Textilné tienidlá 750 €“, „Difuzéry 170,70 €“ zapnuté, hoci sa nerátajú | súčasť s nesplnenou podmienkou sa v „Z čoho sa to skladá“ neukáže | B3 |
| a-B2 | po štarte „Kúpeľňa“ pás „Chodba zatiaľ nie je v: Dlažba“, hoci chodba bola od začiatku | pás iba pri miestnosti naozaj pridanej po výskyte | B3 |
| a-B3 | „Pridať prácu“ (nivelizácia) na celý byt, dlažba je iba v Kúpeľni a WC | do miestností výskytu, veta ich menuje (R6) | B2 |
| a-B4 | „zmeň batériu na podomietkovú“ trafí vlastnú položku „Bidet závesný s batériou“ | vlastná položka bez parametrov nie je cieľ „zmeň … na …“, keď iná dlaždica tú voľbu má | B2 |
| a-B5 | dvojťuk na Spustiť pridá vec dvakrát | po vykonanom príkaze bez AI pole prázdne, počas behu Spustiť nečinné | B2 |
| a-B6 | po novej verzii u druhého: hlavička „…/4“ a zároveň „odoslaná, vytvorte novú verziu“ | „Otvoriť verziu N“ podľa najnovšej verzie (R4) | B1 |
| a-B7 | „148“ (cm) vo Výmerách = 148 m bez upozornenia | tichá veta pri rozmere nad 15 m „nemysleli ste 1,48 m? · Opraviť“ | B1 |
| a-B8 | „Pridať položku“ zo súvislosti prepne telefón do Tabuľky so 7 poliami | v konfigurátore s dlaždicami vlastná položka konfigurátora s názvom (R6) | B2 |
| a-B9 | firme s platným SK IČ DPH ide 23 %, prenesenie nikto neponúkne | bod Kontroly „pri stavebných prácach sa zvyčajne prenáša · Zapnúť“; texty PDF → R2 | B3 |
| a-B10 | „Začať odznova“ v 01 + ten istý štart → 09 dlažba a obklad bez plôch (−1 325 €) potichu | karty naviazať na nový rovnaký výskyt, inak oznam povie, čo v inom konfigurátore ostalo bez plôch | B3 |
| a-C1 | Náhľad pre klienta má Vrátiť a Agenta – klient ťukne a ponuka sa zmení | v náhľade bez Vrátiť a Agenta (R9) | B1 |
| a-C2 | panel Agent pri 390 otvorí klávesnicu a zakryje Kontrolu | pod 768 px fokus na nadpis panela | B2 |
| a-C3 | „vlastná obklad“ | „vlastná voľba“ | B3 |
| a-C4 | „Dvere nemajú osadenie … doplňte položku tam“ bez „Otvoriť“ | „Otvoriť Stavbu – práca“ so skokom na krok, bez slova „položka“ | B2 |
| a-C5 | „vypnutý z ponuky“ / „v zákazke“ / „vypnutý“; „Zapnúť v zákazke“ bez oznamu a Vrátiť | jedno slovo, oznam „Zapnuté · Vrátiť“ | B1 |
| b-A1 | starý export cenníka: „Zmenené 0 · Bez zmeny 424“ – ceny sa nevrátia | porovnávať s dnešnou cenou (R8) | B4 |
| b-A2 | premenovaná sekcia ostane v kroku „Na záver“, PDF novej zákazky má staré meno a zlé poradie | premenovať aj v aktívnych definíciách, povedať kde (R8) | B4 |
| b-A3 | „Zvyčajne aj → Pridať“ pridá rám mimo dlaždíc, prepne na Tabuľku, dlaždica potom dá druhý (+388,64 €) | zapnúť dlaždicu alebo vetou, ostať v Skladaní, oznam s Vrátiť (R6) | B2 |
| b-B1 | import ticho zahodí „Predaj / MJ“ (650 → 638,40 €) | náhľad ukáže výsledný predaj a povie, že stĺpec sa neimportuje (R8) | B4 |
| b-B2 | zákazka sa o zmene cenníka nedozvie, „príklad – overte“ pri cene, ktorá už nie je príklad | bod Kontroly a panela „Načítať všetky“, štítok povie novú cenu (R7) | B3 |
| b-B3 | „Počíta sa: Vždy“ → prepínač „aj stropy“ nič nerobí, editor mlčí | veta pri uložení: parameter mení iba názov (R8) | B4 |
| b-B4 | uloženie ceny a import bez „Vrátiť“, bez „koho sa týka“ | Vrátiť pri cene aj importe, výsledok menuje rozpracované zákazky (R8) | B4 |
| b-C1 | „Ceny načítané“ bez rozpisu, aj keď sa nič nezmenilo | oznam menuje zmeny alebo „ceny sú aktuálne“ (R7) | B3 |
| b-C2 | porovnanie: „Režim ceny: prirážka modulu → vlastná prirážka“ pri vypnutých interných údajoch; „1 zmenené“ | `rezim` interné pole, skloňovanie | B3 |
| b-C3 | História „Vlastná prirážka 31,0 % → 31,0 %“ | pole bez zmeny sa nezapíše (R7) | B3 |
| b-C4 | nový rýchly štart: predvyplnený názov, predvolená ikona, „predvolená“ bez hodnoty, ikony „montazOkna“ | názov prázdny a povinný, ikona bez predvoľby, „predvolená (Biela)“, ikony ľudsky | B4 |
| b-C5 | Návrhy: „{volby}“, „Značka podlozka“, „kým nie je pridaná Soklové lišty“ | ľudské názvy značiek (`nazovZnacky`), vysvetlenie zástupného textu, gramatika | B4 |
| b-C6 | vzor importu sa dá naimportovať s 2 položkami „(ukážka)“ | ukážkové riadky náhľad vynechá s vetou | B4 |
| b-C7 | „Bez zmeny: 1 položka – ostanú, ako sú.“ | sloveso podľa čísla | B4 |
| b-C8 | tmavý náhľad pre klienta pod vetou „PDF vyzerá rovnako“ | náhľad dokumentu vždy svetlý (R9) | B1 |
| b-C9 | „51 položiek v Stavba – práca“, „Dôkaz: v 3 z 3 ponúk“, „nie je vybraná Kontajner“ | skloňovanie, „v 3 z 3 ponúk so Zrkadlom“, „dlaždica Kontajner“ | B4 |
| b-C10 | hlavička sekcie cenníka „predaj pri prirážke 20 %“ nad položkami s vlastnou prirážkou | „predaj podľa položky“ pri zmiešaných prirážkach | B4 |

**Pre zadávateľa (pribudne k otázkam k17, k19 – k22):**

- a-B9 – texty PDF a XLSX pri prenesení daňovej povinnosti; či je prenesenie pravidlom firmy pri platiteľovi DPH;
- a-A1 – či sa smie predávať bez nákupu (vlastná práca rozpočtára);
- bidet nie je v žiadnom konfigurátore;
- rebríkový radiátor do kúpeľne bez okna;
- b-B2 – či má „Vytvoriť novú verziu“ ponúknuť dnešné ceny;
- zámok zákazky alebo iba „upravoval aj“;
- rozpočtár (brat) ešte nemá v ostrej účet.
