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

### Odchýlky pri stavbe – B1

Balík B1 (vetva `k23-b1`): a-A2, a-A3, a-B6, a-B7, a-C1, a-C5, b-C8 a štítok a-A1. Obchod `lib/store` (`zmeny`,
`ohlas`, `znacka`, `prevezmiStav`, `verziaRozpoctuId`), server action `lib/data/pritomnost.ts` (`nacitajStavZakazky`)
s čítaním histórie `lib/data/jadro/pritomnost.ts`, rám `components/ram` (`SynchronizaciaZakazky`, `PasUkladania` –
`RiadokUlozenia`, `OznamUkladania`, `PasUkladaniaSamostatny`, `stavZoServera`, `UpravovaliAj`, `bezUprav`).

| Nález | Rozhodnutie / zadanie | Ako je postavené | Prečo |
|---|---|---|---|
| a-A2 | stav ukladania pri spodnej lište | tichý riadok nad lištou: chyba „Neuložené (3) – bez pripojenia · Skúsiť znova“ (bez siete podľa `navigator.onLine`, inak „nepodarilo sa uložiť“), „Ukladá sa…“ iba keď ukladanie trvá dlhšie ako 1 s alebo ide po chybe, „Uložené“ 3 s po uložení toho, čo bolo vidno; bežné rýchle uloženie nič. Obrazovky bez lišty (Ponuka, Tabuľka) majú pás pri spodku okna, ktorý sa kreslí, iba keď má čo povedať. Chyba a konflikt už nie sú navrchu (`StavUkladania` drží iba pás verzie) | na telefóne bola veta navrchu mimo obrazovky; „Ukladá sa“ pri každom ťuku by blikalo |
| a-A2 | „Neuložené (N)“ | N = zmeny, ktoré čakajú: krok Vrátiť (písanie do jedného poľa je jedna zmena), Späť, Znova; aspoň 1, kým niečo čaká | počet dávok klame (rýchle zmeny tej istej bunky sa zlučujú), počet ťukov pri písaní tiež |
| a-A2 | samo-uloženie po `online` a návrate do karty | aj po návrate do karty (`visibilitychange`); `beforeunload` vždy, keď niečo čaká (aj počas bežného ukladania) | zadanie |
| a-A3 | čerstvý stav pri prechode a návrate | server action (nie `router.refresh`) pri zmene adresy a návrate do karty; obchod ho prevezme, iba keď nič nečaká a od žiadosti sa nič nezmenilo (`znacka`); prevzaté sú entity s inou verziou riadku. Pri prvom načítaní stránky iba ľudia (rozpočet je čerstvý). Keď by stránka teraz otvorila inú verziu tej istej zákazky alebo sa zmenil režim (odoslaná), rám sa načíta znova (`router.refresh`); voľba na inú zákazku (iná karta) nič nemení | celý `router.refresh` pri každom prechode by stránku načítal dvakrát a stará odpoveď by po uložení prepísala novší stav; iná zákazka by sa prepla pod rukou |
| a-A3 | Vrátiť po konflikte povie pravdu | konflikt dávky Vrátiť / Znova: „Vrátiť sa nedalo: položku „Závesné WC“ medzitým zmenil používateľ … Zobrazuje sa aktuálny stav.“; keď čerstvý stav zahodí kroky Vrátiť (entitu zmenil iný), oznam „… medzitým zmenil používateľ X. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam už Vrátiť nevráti.“ (meno = posledný iný z histórie) | Vrátiť nad cudzou zmenou by ju prepísalo; pravda skôr, než rozpočtár ťukne |
| a-A3 | „Zopakovať moju zmenu“, ak to obchod vie | **nie je** | `konfig.nastav` nahrádza celé voľby modulu – zopakovanie by prepísalo zmenu druhého aj v inej časti konfigurátora; bez nového mechanizmu (zlúčenie volieb) to obchod bezpečne nevie |
| a-A3 | text konfliktu | ostáva „… medzitým zmenil používateľ X 30. 11. 2026 o 22:05. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.“, „modul“ → „konfigurátor“, miestnosť menom („Miestnosť „WC“ …“ – predtým „Údaje“); oznam pri lište so „Zavrieť“, zanikne pri ďalšej zmene (predtým ostával do Zavrieť – test obchodu upravený) | veta už hovorí kto, čo, kedy a že sa neuložila; oznam pri lište je ten istý prvok ako „Nastavené … · Vrátiť“, ktorý ďalší čin nahradí |
| a-A3 | „Zákazku pred chvíľou upravoval aj <meno> (<konfigurátor>)“ | „… upravoval aj **používateľ** Kópia Admin (Elektroinštalácia)“, viac ľudí „… upravovali aj používatelia A (Výmery) a B“ (najviac traja, miesto ich poslednej zmeny: konfigurátor, Výmery, Ponuka pri DPH, údaje zákazky); pod názvom zákazky v bočnom paneli (od 1 024 px) a vlastným riadkom hornej lišty pod jej názvom (pod 1 024 px – v riadku s názvom by bol orezaný); zmeny bez človeka (import) sa nerátajú | sloveso nezávisí od rodu mena (ako hláška konfliktu); „hlavička zákazky“ = miesto s jej názvom na každej šírke |
| a-B6 | pri „uzamknutá“ ukáž „<meno> vytvoril verziu N · Otvoriť verziu N“ | oznam pri lište „Verziu 2 medzitým vytvoril používateľ E2E Admin – vaša posledná zmena sa neuložila. · Otvoriť verziu 2“; voľba v prehliadači sa pripne na otvorenú verziu (`aktivujZakazku(z, v)`) a rám sa obnoví – pás navrchu „… Zmeny sa robia v najnovšej verzii. · Otvoriť verziu 2 (rozpracovaná)“, Ponuka po prechode ukazuje hlavičku tej istej verzie; bez novšej „Verziu 1 medzitým odoslal klientovi používateľ … – vaša posledná zmena sa neuložila.“ a pás ponúkne „Vytvoriť novú verziu“. Ponuka, ktorej obchod drží inú verziu než stránka, kým sa rám obnoví, ukáže „Načítava sa verzia N…“ | bez pripnutia by obnovenie rámu potichu prepol do novej verzie; zadanie chce ponuku, nie prepnutie |
| a-B7 | „148 m – nemysleli ste 1,48 m? · Opraviť“ | „Dĺžka 148 m – nemysleli ste 1,48 m? · Opraviť“ (názov poľa navyše – pod riadkom môžu byť dve vety); návrh ÷ 100, inak ÷ 1 000 (mm), inak „148 000 m je nezvyčajne veľa – rozmery sú v metroch.“ bez Opraviť; Opraviť = jedna zmena s oznamom „Opravené: WC – dĺžka 1,48 m · Vrátiť“ pri lište; Čitateľ vetu vidí bez Opraviť. Hranice 15 m / 5 m sú zdôvodnené pri `HRANICE_ROZMERU` | 15 m dĺžky / šírky nemá ani veľká obývačka s kuchyňou, 5 m výšky ani podkrovie; každý zápis v cm (90 – 999) je nad tým |
| a-C1, b-C8 | náhľad bez Vrátiť a Agenta, svetlý | v prvom riadku iba Hľadať (`HlavickaRamu bezUprav`), otvorený panel Agent sa pri vstupe zavrie; dokument má `data-papier` – svetlé tokeny pod `[data-theme="dark"] [data-papier]` v `app/globals.css` (stráž `components/ponuka/papier.test.ts`), rám okolo ostáva tmavý | Hľadať nič nemení; panel otvorený z Ponuky by inak ostal nad papierom |
| a-C5 | jedno slovo, oznam Zapnuté · Vrátiť | „vypnutý“: Ponuka „07 Okná je vypnutý – položky ostávajú uložené.“, menu „Vypnúť“, „Vypnuté konfigurátory (N)“, „Zapnúť <názov>“; obrazovka „Tento konfigurátor je vypnutý“ a „Zapnúť“; oznam „Zapnuté: Okná · Vrátiť“ ide cez obchod (`ohlas`), lebo obrazovka sa po zapnutí zmení na konfigurátor. „… je späť v ponuke.“ v Ponuke ostáva | oznam obrazovky by so zmenou obrazovky zanikol |
| a-A1 | štítok a formulár Doplniť cenu | štítok „chýba nákup – bez neho sa riadok neráta“ pri každom riadku s predajnou cenou bez nákupu (`chybaNakup` v `lib/konfigurator/riadok.ts`, aj generovaný riadok); formulár (detail riadku) veta „Bez nákupu sa riadok do súčtu neráta – doplňte aj Nákup / MJ.“ pod poľami a ako popis poľa Nákup / MJ. V Tabuľke od 1 024 px skočí Doplniť cenu do bunky „Nákup za MJ“ riadku – vysvetlí to štítok v tom istom riadku; štítok sekcie Tabuľky ich ráta zvlášť „1 bez nákupu“ (nie „bez ceny“). Ponuka: oznam s Vrátiť po čine, ktorý server odmietol (verzia medzitým odoslaná), zmizne | výpočet sa nemení (R5); Kontrolu robí B3 – `chybaNakup` a `STITOK_CHYBA_NAKUP` sú pre ňu pripravené |

Mimo územia (najmenej, ako sa dalo): `app/globals.css` (svetlé tokeny papiera), `lib/konfigurator/riadok.ts` + test
(štítok a-A1), nový `lib/data/jadro/pritomnost.ts` (čítanie histórie k server action), očakávanie hlášky
v `lib/ai/konfigurator.db.test.ts` (hláška nesie dôvod) a existujúce E2E specy (to isté správanie na novom mieste
a s novými slovami – k13-svy, k14-zdravotechnika, k15-elektroinstalacia, k16-podlaha, k4-bezpecnost, k4-ponuka,
k4-skladanie, k13-integracie, k22-b3).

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
