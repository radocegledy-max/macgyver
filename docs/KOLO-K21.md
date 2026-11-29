# Kolo k21 – tretí prechod očami (Správa do hĺbky) a nestály test histórie

Kolo k20 je v ostrej od 29. 11. 2026 15:22 UTC (verzia 2bfa3a5). Prvé dva prechody očami nad kópiou dát firmy (k19 –
23 nálezov, k20 – 24 nálezov) nestihli: Správu do hĺbky (editor dlaždice – Parametre, Z čoho sa skladá, Návrhy,
poradie, úprava štartu; Kroky, Dodávatelia, Zostavy, Prirážka a zobrazenie, Texty ponuky konfigurátora, Zvyklosti,
AI a kredit; úprava šablón miestností a jej prejav vo Výmerách; import cenníka z XLSX s úpravou), Čitateľa v nových
oblastiach, konfigurátory 09, 10 a 17 v novej zákazke a XLSX do hĺbky. K tomu E2E `k4-sprava-historia` zlyháva na
konci celej sady desk-1440 (dva výbery „Druh zmeny“ po obnovení stránky; k19 raz, k20 2 z 2). Kolo k21:

1. **P3 – tretí prechod očami** týchto oblastí nad čerstvou kópiou ostrých dát → nálezy (`§4`);
2. **T – nestály test histórie:** nájsť príčinu (chyba aplikácie, alebo testu / prostredia) a opraviť ju v kóde, nie
   opakovaním testu;
3. **B – opravy** nálezov P3, ktoré nezávisia od zadávateľa (`§2` doplní koordinátor po P3).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady
zadávateľa platia celé. Otázky pre zadávateľa (k17, k19 §4, k20 §4) kolo **nerieši**.

## 1. Rozhodnutia

P3 našiel 30 vecí (A 2, B 14, C 14), plné znenie `K21/p/NALEZY.md`. Koordinátor rozhodol:

- **R1 – Opraví sa 24 nálezov v troch balíkoch** (tabuľka §4): B1 editor konfigurátora v Správe, B2 ostatná Správa,
  B3 zákazka (skladanie, agent, Čitateľ). Najmenšou zmenou, všeobecne (rozhoduje tvar definície, nie kód modulu ani
  vzorový byt), s testami.
- **R2 – Pravda namiesto nového správania tam, kde rozhoduje zadávateľ.** Ceny v starej zákazke pri opätovnom
  pridaní (B2), poradie v PDF podľa krokov (B4), druh ručnej miestnosti (B11) a jedna vec v dvoch konfigurátoroch
  (B13) ostávajú, ako sú. Rozhranie o nich ale povie pravdu (veta v cenníku, pravdivá záložka, oznam štartu,
  kontrola súvislostí).
- **R3 – Výstup sa v tomto kole nemení.** B14 (miestnosti v PDF „a 2 ďalšie“), C4 (40,6 m² vs. 40,60 m² v PDF)
  a C13 (prázdny stĺpec miestnosť v XLSX) menia PDF / XLSX. Idú do zoznamu pre kolo, ktoré výstup mení so súhlasom
  zadávateľa (B14 je aj otázka pre neho).
- **R4 – Zmena v Správe, ktorá zmení rýchle štarty, to povie (A2).** Bez potvrdzovacej otázky: veta pri odobratí
  voľby a pri skrytí dlaždice vymenuje dotknuté štarty a čo budú robiť inak. Vrátiť už existuje.
- **R5 – Rozpracovaná dlaždica sa nestratí (A1).** „Upraviť v cenníku“ pri neuložených zmenách nesmie editor zavrieť
  bez otázky, ktorú má krížik (tá je pri nevratnej strate práce povolená).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P3 – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k21-gen` (main 2bfa3a5) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K21/p/` – **kód nemení** |
| **T – nestály test** | `k21-t` · `/srv/macguyver/wt/k21-t` | 3324 · `macguyver_w3_test` | `components/sprava/historia/**` (okrem `popisy.ts`), `app/(rozpocet)/sprava/historia/**`, `e2e/k4-sprava-historia.spec.ts`, príčina inde len so zdôvodnením |
| **B1 – editor konfigurátora** | `k21-b1` · `/srv/macguyver/wt/k21-b1` | 3321 · `macguyver_w4_test` | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, hláška strážcu v `lib/konfigurator/dynamicky/definicia.ts`, `e2e/k21-b1*.spec.ts` |
| **B2 – ostatná Správa** | `k21-b2` · `/srv/macguyver/wt/k21-b2` | 3322 · `macguyver_w5_test` | `components/sprava/cennik/**`, `components/sprava/ciselniky/**`, `components/sprava/konfiguratory/*` mimo `definicia/`, `lib/sprava/**` mimo `definicia/`, server akcie cenníka a miestností, `components/sprava/historia/popisy.ts`, `e2e/k21-b2*.spec.ts` |
| **B3 – zákazka** | `k21-b3` · `/srv/macguyver/wt/k21-b3` | 3323 · `macguyver_w6_test` | `lib/konfigurator/dynamicky/**` (okrem hlášky strážcu), `components/modul/dynamicky/**`, `lib/agent/**`, `components/agent/**`, `lib/ai/suvislosti.ts`, `components/sprava/agent/**`, `lib/store/texty.ts`, `lib/pohlady/**`, `e2e/k21-b3*.spec.ts` |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – T

Balík T (vetva `k21-t`): príčina nestáleho `k4-sprava-historia` je **chyba aplikácie v ráme**, nie v Histórii zmien
ani v teste. Obsah stránky, ktorý server dostreamoval za hranicou `loading.tsx`, React odhalí až na najbližší snímok
prehliadača (`$RC` → `$RV` cez `requestAnimationFrame`). Pri veľkých dátach rámu (aktívna zákazka VZOR – HTML ~660 –
690 kB, ~640 kB dát rámu) príde hydratácia rámu skôr, a keď vtedy provider rámu zmení hodnotu kontextu, React hranicu
stránky nehydratuje, ale vykreslí nanovo na klientovi (id `_r_…`); serverová kópia ostane v `<div hidden id="S:0">`,
kým ju oneskorené odhalenie neodstráni – dva filtre v DOM (`getByLabel` vidí aj skryté prvky). Hodnoty sa menili
hneď po hydratácii bez činu používateľa na štyroch miestach – všetky opravené tak, aby hodnota kontextu ostala rovnaká:

| Kde | Čo sa menilo | Oprava | Prečo mimo územia T |
|---|---|---|---|
| `components/shell/PaletaProvider.tsx` | `doplnkove` – registrácie `usePolozkyPalety` (účet, Agent, položky zákazky) v efektoch | register `vytvorRegisterPalety` mimo hodnoty kontextu, paleta ho číta cez `useSyncExternalStore` (`useStavPalety` má rovnaký tvar) | príčina pri každej šírke |
| `components/agent/AgentKontext.tsx` | `kontajner` častí obrazovky (null → prvok po hydratácii) | prvok je v hodnote od prvého vykreslenia v prehliadači; portál vykreslí `useAgentObrazovky` až po hydratácii obrazovky (vlastný `useSyncExternalStore`) | príčina pri každej šírke |
| `components/agent/AgentKontext.tsx`, `components/asistent/AsistentKontext.tsx` | `modalny` pod 768 px (false → true) | nie je v hodnote kontextu Agenta; `useModalnyAgent()` si zistí každý sám (provider, Asistent); panel ho má ďalej v `KontextPanela` (neobaľuje stránku) | to isté pri 390 px |
| `components/shell/ThemeProvider.tsx` | `tema` pri voľbe „podľa systému“ v tmavom systéme (light → dark) | `tema` počíta až `useTema()` v komponente; hodnota kontextu `volba`, `nastav`, `prepni` | to isté v tmavom režime bez cookie témy (E2E nemajú cookie témy) |

**Znak hydratácie (`data-hydratovane`, efekt `ThemeProvider`) až po odhalení** – po oprave sa obsah stránky
nehydratuje hneď s rámom (predtým ho zmena kontextu „náhodou“ hneď vykreslila na klientovi), ale až po odhalení;
znak prišiel skôr a E2E klikol do kostry načítania (`loading.tsx` má tlačidlo Agent), React klik zahodil
(`k10-agent-panel` na `/sprava/cennik`, 1 z 246). Znak sa nastaví, až keď v DOM nie je neodhalená hranica
(`NEODHALENE_HRANICE` v `lib/hydratacia.ts`: `template[id^="B:"]`, skrytý `div[id^="S:"]` – značky streamu React DOM;
keby ich React premenoval, znak príde ako doteraz). Pre používateľa bez zmeny.

Vzhľad ani správanie filtra sa nemenia (`components/sprava/historia/**` bez zmeny). Pôvodný test ostal bez zmeny;
nový test v `e2e/k4-sprava-historia.spec.ts` („obnovenie stránky pri neskoro odhalenom obsahu zo servera“, každá šírka,
tmavý režim bez cookie témy) odloží `$RV` o 1,5 s a overí, že filter v DOM ani na chvíľu nie je dvakrát a stránka je
potom živá – na kóde pred opravou zlyhá pri všetkých troch šírkach (2 filtre), po oprave prejde. Ak by React premenoval
skript odhalenia, test zlyhá vetou „odhalenie obsahu zo servera sa neodložilo“. Jednotkový test
`components/shell/hodnoty-kontextu.test.tsx` (register palety, téma na serveri).

**Merania T:** typecheck a lint 0 / 0, `db:generate` bez migrácie, Vitest s pokrytím 317 súborov / 3 334 testov
(prahy 100 % prešli), build; `k4-sprava-historia` samostatne 5× (30 / 30); dotknuté specy (paleta, rám, účet,
asistent, agent, skladanie, história, súvislosti) pri troch šírkach 200 / 46 preskočených / 0; **celá sada desk-1440
na čerstvej DB 2×: 490 / 6 / 0 (20,2 min) a 490 / 6 / 0 (21,0 min)**. Prechod očami História zmien pri 1 440 a 390,
svetlý aj tmavý: jeden filter (hydratovaný, nie vykreslený nanovo), bez pretečenia, axe 0 porušení, bez chýb konzoly;
prepínač „Tmavý režim“ pri téme podľa systému správne zapnutý.

### Odchýlky pri stavbe – B1

Balík B1 (editor konfigurátora v Správe), vetva `k21-b1`. Logika v `lib/sprava/definicia/` (nové `starty.ts` –
dopad zmeny na rýchle štarty, `znacky.ts` – mená volieb a dlaždíc pre značky; `nahlad.ts`, `sablona.ts`, `chyby.ts`,
`texty.ts`), obrazovky v `components/sprava/konfiguratory/definicia/` (kontext panela `usePanelEditora`, meno značky
`useMenoZnacky` v `kontext.tsx`).

| Nález | Rozhodnutie (§4) | Stav | Prečo |
|---|---|---|---|
| A1 | otázka krížika, alebo cena v paneli nad editorom | **otázka krížika** (Uložiť a zavrieť / Zahodiť zmeny / Pokračovať, popis „… potom sa otvorí položka v cenníku“); po voľbe pokračuje na položku. Pri „Uložiť a zavrieť“ až po úspešnom uložení (panel sa zavrie, chyba uloženia odchod zruší). Bez zmien, mimo panela (Zhody počtov) a Ctrl / stredné tlačidlo (nová karta) ako doteraz. Späť v prehliadači vráti Dlaždice a voľby s uloženou, resp. pôvodnou dlaždicou | panel ceny nad editorom by vnášal panel cenníka (územie B2) do editora definície a druhý panel nad panelom – väčšia a menej pokojná zmena; otázka je tá istá, akú admin pozná z krížika |
| A2 | veta vymenuje štarty a čo budú robiť inak | „Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju budú pridávať s voľbou Vinyl.“ (nie „budú klásť“ – sloveso podľa druhu dlaždice by bolo napevno; „ju“ = dlaždica z vety pred ňou); skrytie „… ju prestanú pridávať.“, zobrazenie „… ju budú znova pridávať.“. Názvy štartov v úvodzovkách (názov s „a“ by sa v zozname zlial). Štarty sa vyhodnotia jadrom pred zmenou a po nej nad tými istými miestnosťami ako ich karty (`dopadZmenyNaStarty`); výskyt, ktorý voľbu menuje výslovne, sa nepočíta (stráži ho overenie – B7) | zmena predvolenej voľby výberom „Predvolená voľba“ vetu nemá (zadanie: iba odobratie a skrytie) |
| B1 | nepustiť; Zahodiť zahodí položku, ak to cenník vie bezpečne | **zmaže**: položku založenú v tejto úprave, ktorú nepoužíva uložená definícia tohto ani iného konfigurátora, zmaže existujúca cesta `zmazPolozkuCennika` (tá zmaže iba položku bez zákaziek a zostáv) pri Zahodiť zmeny aj pri krížiku bez zmien; čo zmazať nejde, = veta na stránke „Nová položka „…“ ostala v cenníku – nájdete ju v Položkách a cenách.“ Neplatný nákup: tlačidlo `aria-disabled` ako Uložiť, po kliku „Opravte označené číslo – až potom sa položka pridá.“ | položka je minúty stará a mimo definícií – zákazka ju mať nemôže; archivácia by nechala v cenníku skrytú sirotu |
| B6 | predpoklad podľa konfigurátora aj veci | aj veta: vec tam má miestnosti podľa kusov (predtým vždy „žiadnu miestnosť“), dlaždica tam na kusy bez miestností (vešiak 01) „… – tam sa ráta na kusy bez miestností.“, a „skontrolujte tabuľku“ iba keď tam miestnosti sú | inak by si veta protirečila ďalej (Umývadlo, Vešiak) |
| B7 | ľudská veta ako pri dlaždici | „Voľbu „Farebná“ ešte používa rýchly štart Kompletná rekonštrukcia bytu a ďalší výskyt dlaždice Maľba – najprv ju odtiaľ odoberte.“ („dlaždice Maľba“, nie „Maľby“ – názov sa nedá skloňovať všeobecne). Robí to editor (`chybyDefinicie` s pôvodnou definíciou), hláška strážcu v `definicia.ts` sa **nemenila** (server ju ukáže iba pri súbežnej zmene) | – |
| C7 | `nazovZnacky` v editore definície | čipy, návrhy (datalist), vzor v poli, „Teraz: …“, „Ako pri dlaždici: …“, šablóna názvu („má značku farebná“), podmienky stavu a rady s príkladmi (iba značky, ktoré šablóna pozná). Pre značky volieb navyše mená volieb a dlaždíc definície („farebna“ → „farebná“) – slovo šablóny a slovník majú prednosť. Napísané ľudsky („mokrá miestnosť“) sa uloží ako známa značka. Pole „Značka voľby“ v podmienke ostáva technické (píše sa doň uložená hodnota). Zvyčajné počty a Veci (03, 04 – „wc · WC“) a texty pravidiel súčastí bez zmeny | mimo oblastí zadania (Parametre, Názov, rýchly štart); zmena by menila aj ich E2E |
| C8 | ukážka z miestností, kam dlaždica ide | `ukazkaMiestnosti`: predvolené miestnosti nad `miestnostiNahladu` (odvodené množstvo = miestnosti zdroja, vec = miesto prvého kusu); nikam = prvé dve; bez šablóny Kúpeľňa a WC (server – názov novej položky – bez zmeny) | – |
| C9 | sloveso podľa čísla | aj „tá si nechá svoju“ pri 1 zákazke | „tie si nechajú“ pri jednej zákazke |
| C10 | druhú vetu pri skrytí vynechať | iba pri skrytí; pri zobrazení dovetok ostáva | zadanie |

### Odchýlky pri stavbe – B2

| č. | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| B2 / B3 | veta v paneli položky | „Zákazky si ceny nechajú. Novú cenu dostane iba riadok, ktorý rozpočtár pridá znova, alebo celý konfigurátor cez ⋯ → Načítať aktuálne ceny z cenníka.“; navyše hlavička nastavenia konfigurátora („… si nechajú svoje položky, ceny a texty“) doplnená „Novú cenu z cenníka v nich dostane iba riadok, ktorý rozpočtár pridá znova.“ | tá istá nepravda v Správe; overené v kóde – snímka cien drží iba používané položky (`snimkaVolieb`), „Načítať aktuálne ceny“ zahodí snímku položiek definície (`bezSnimkyCien`) |
| B4 | pravdivý názov a veta | záložka „Sekcie ponuky“ (kľúč adresy ostal `?zalozka=kroky`), veta o Tabuľke, PDF a Exceli s odkazom „Dlaždiciach a voľbách“; bez definície „Kroky“ ako doteraz | staré odkazy a záložky v adrese platia ďalej |
| B5 | Zostavy skryť | záložka nie je a `?zalozka=zostavy` presmeruje na Položky a ceny (stránka `app/(rozpocet)/sprava/konfiguratory/[kod]/page.tsx`); zostava položky v paneli cenníka pri konfigurátore s dlaždicami bez odkazu („· skladá sa dlaždicami“); zoznam načíta zostavy iba konfigurátorov bez definície; nové pole `NastavenieKonfiguratora.maDefiniciu` (`nastavenie_modulu.definicia_id`, 1 riadok v `lib/data/sprava/konfiguratory.ts`) | skrytá záložka by inak ostala dostupná odkazom; dáta zostáv sa nemenia |
| B8 | kód z názvu, pole skryť | kód = názov bez diakritiky (`znackaZTextu`) skrátený na 20 znakov, pri zhode „-2“, „-3“; vytvára ho server v transakcii (súbežné založenie skúsi znova); v zozname aj v Histórii sa navyše nepíše kód v tvare „slovo-slovo“ po premenovaní šablóny (k20 C7 skrýval iba kód = názov); úprava smie nechať názov prázdny (kódy bez názvu z Excelu) | kód sa po B8 nedá vidieť ani zmeniť – po premenovaní by v zozname ostal technický kód, ktorý admin nemá ako opraviť |
| B9 | pár „Premenovať X na Y?“ | pár iba v súbore so stĺpcami Sekcia a MJ (tvar exportu) a iba aktívna položka bez kódu (ak má súbor stĺpec Kód); riadok páru je v skupine „Možno premenované“ (nie v Nových položkách), dlaždica „Nové“ ho bez voľby ráta; „Vrátiť“ voľbu zruší; výsledok „1 premenovaná položka“ | súbor dodávateľa bez sekcií by pri skupine s jedinou položkou ponúkal falošné páry; „Platí od“ = dnes iba pri existujúcej položke so zmenenou cenou a dátumom doterajšej platnej ceny |
| B10 | rozdiel namiesto „z X → na X“ | riadky vykresľuje `HistoriaZmien.tsx` (územie T) vždy ako „stará → nová“ – rozdiel je preto v poli riadku („Dlaždica Plávajúca podlaha – odobratá voľba Laminát, bez predvolenej voľby“) a stará / nová sú konkrétne hodnoty prvej zmeny („Laminát, Vinyl → Vinyl“, „3. z 4 → 2. z 4“); zápis AuditLogu definície: poradie a krok nesú od k21 aj názvy krokov, štartov a dlaždíc (`castDoAuditu` v `lib/data/sprava/definicie.ts`, iba zápis – porovnanie častí ich neráta), staršie záznamy povedia poradie a počet; „revízia N“ → „podoba N“; riadky podoby sa nezlučujú, iba sa pomenujú („Dlaždice a voľby pre nové zákazky · doterajšia podoba – zákazky si ju nechali → upravená podoba“, v zákazke „Dlaždice a voľby zo Správy · — → podoba k tomuto dňu“); snímka ceny „Cena z cenníka zapamätaná automaticky · Cena v zákazke“ | posunutý krok sa z uloženého poradia (iba id) nedá pomenovať; zlúčiť riadky by znamenalo meniť zoznam histórie (územie T) |

### Odchýlky pri stavbe – B3

Balík B3 (vetva `k21-b3`): zákazka – skladanie, agent, Čitateľ (B11, B12, B13, C1, C2, C3, C5, C6, C11, C12, C14).

| nález | rozhodnutie pri stavbe | prečo |
|---|---|---|
| B11 | „Bez druhu“ = miestnosť bez značky, ktorej názov nesedí na žiadnu šablónu firmy (`sablonaMiestnosti`); bez šablón (aj prázdny zoznam) sa nehodnotí. Vynechaná = štart do nej nedal nič, hoci s druhom niektorého výberu štartu (`soZnackou` vo výskyte, predvolené miestnosti dlaždice, návrh kusov so značkou – každá skupina značiek zvlášť) by niečo dal. Výber „prvá so značkou“ sa nepočíta. Veta „Pracovňa nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím“ (karta pred ťukom, oznam po ňom aj panel Agent – rovnaké slová); stíšená karta ju má za vetou definície. | Chodba a Komora sú šablóny bez značiek – druh majú („žiadny“), nemajú sa hlásiť. „Vynecháva“ (nie „vynechal“) platí pred ťukom aj po ňom. Štart, ktorý Pracovni niečo dal (01 Kompletná – maľba, podlaha), nič nehlási. |
| B11 | Veta platí pre rýchle štarty (karta, oznam, panel Agent cez `vetyNepridania`). Príkaz agenta s návrhom kusov („pridaj klimatizáciu do každej izby“) vetu nemá. | Kontext príkazu (`KontextAkcie`) šablóny miestností nemá – bez nich sa ručná miestnosť od Chodby nerozlíši; prenos šablón do príkazov prác je väčšia zmena mimo nálezu. |
| B12 | Súčin na obrazovke sedí až na zaokrúhlenie 4. miesta ceny MJ (pri 195 m² o 1 cent) – rovnako ako Rozpočet naživo a PDF. | Cena MJ je na 4 miesta (`cenaMjNaObrazovke` – tá istá funkcia ako Rozpočet naživo), suma z enginu. |
| B13 | Spúšťač súvislosti podľa tvaru voľby: hlavný riadok výskytu z plôch práce iného konfigurátora (`Vyskyt.plochy`) spustí pravidlo, ktorého požiadavku spĺňa riadok práce zdroja (v jej module). Slovo ostáva druhou cestou. Karty z miestností (05) a veci (10) sa nemenia – nemajú `plochy`. | 05 by inak pri vinyle dostal vetu „Laminátová podlaha nemá …“ (text pravidla); 09 dlažba / obklad sa od seba rozlíšia požiadavkou (aj „dlazb“ / „obklad“). |
| B13 | Upozornenie na nesúlad formátu (A × B v názve materiálu vs. montáže) **nepribudlo**. | Formát je iba text v názvoch položiek a voľieb (09 „Mozaika 30 × 30“, 01 „120 × 60 cm“), definícia ho ako údaj nenesie – porovnanie by bolo podľa slov. Namiesto toho agent po zmene karty z plôch povie, ktorá práca ostáva (riadok zdroja): „V Stavbe – práca ostáva „Montáž obkladu 120 × 60 cm, po strop – Kúpeľňa“ – ak sa má zmeniť aj práca, zmeňte ju tam.“ |
| C2 | Karta z plôch práce nesie v `dlazdicePrikazu` miestnosti s voľnou plochou zdroja (`KartaPrikazu.volne` – to isté ako `pridajPlochyPrace`); príklad berie prvú takú miestnosť zákazky, bez nej (alebo bez stavu zdroja) sa vynechá. | Príklad potom po ťuknutí vždy pridá („pridaj Dlažba 60 × 60 do miestnosti Kúpeľňa“). |
| C3 | „Kúpeľňa: Obklad 60 × 120 → Mozaika 30 × 30.“ – pred šípkou nezlomiteľná medzera (`vetaPresunu`), aj oznam obrazovky (Kam pôjde, Na ktoré plochy, Naraz). | Šípka nezačne riadok na mobile. |
| C5 | Čitateľa pozná obrazovka z `ZakazkaShellu.lenCitanie` (shell – používateľ nesmie zákazku meniť); agent mapuje odoslanú verziu u Čitateľa na „len na čítanie“ (`rezimAgenta`). Výmery a výber konfigurátorov: „Táto verzia je odoslaná. Máte prístup iba na čítanie – výmery nemôžete meniť.“ | Obchod rozpočtu rolu nepozná (režim `zamknute` má prednosť pred rolou v `app/(rozpocet)/layout.tsx`); veta sa vyberá na obrazovke, režim sa nemení. |
| C6 | Zhodu s názvom skriptu overí server action `jeSkriptFirmy` (názov, frázy, časť názvu ako rozpoznanie) – vráti iba áno / nie; volá sa iba pri príkaze Čitateľa, ktorý nič bez AI nerozpoznalo. | Čitateľ skripty v paneli ďalej nedostane ani nevidí. |
| C11 | „Tento mesiac agent spravil 6 úloh bez AI (skripty a pravidlá) a žiadny voľný príkaz s AI.“ a „AI tento mesiac stála 0,27 USD – platí sa pri sprievodcovi novej zákazky, textoch ponuky, návrhoch cien a voľných príkazoch agenta.“; poznámka Spotreby bez „cache“. Rozpis nákladu podľa účelu nepribudol. | Rozpis by chcel zmenu dotazu štatistiky (`lib/data/agent/ulohy.ts`) – mimo územia, nález ho nevyžaduje. Pole limitu tokenov ostalo vecné (zadanie). |
| C12 | `druhDlazdice`: vec = kusy po miestnostiach; **položka** = dlaždica konfigurátora, ktorý má skupinu materiálu k práci (`zPrace` – 02 aj jeho Ostatný materiál) alebo údaje výrobku v riadku (`udajeDoRiadku` – 05, 06 – 16, 18); inak práca (01, 03, 04, 17). Krok skriptu „Zvoliť 10 položiek v Stavbe – materiál“, výsledok „Zvolené 2 položky …“, Správa „Položky (10)“. | Definícia druh konfigurátora nenesie; tieto dva príznaky sú v tvare definície a sedia na materiál a výrobky. 03, 04 a 17 ostávajú „práce a veci“ ako v k20. |
| C12 | História zmien (`components/sprava/historia/popisy.ts`, B2) volá `vetaKroku` bez `jePolozka` – materiál tam ostáva „práce“. | Územie B2 / T; stačí podať štvrtý argument (napr. z `polozkyKonfiguratorovDb`). |
| C14 | Jediné miesto bez čísla („v miestnosti Chodba (3 svetlá)“); viac miest „Obývačka 2×, WC a Chodba 3× (6 svetiel)“ – číslo iba pri viac kusoch, ako „Kúpeľňa 2×“ v agentovi a v názve riadku. | „Chodba 3“ aj pri viac miestnostiach znelo ako názov. |
| mimo územia | `components/modul/StavUkladania.tsx`, `components/vymery/VymeryZakazky.tsx`, `components/vyber-konfiguratorov/VyberKonfiguratorov.tsx` (C5 – jeden riadok, `lenCitanie`); `lib/data/agent/zvyklosti.ts` (C12 – `polozky` editora, `polozkyDlazdic` Zvyklostí, `polozkyKonfiguratorovDb`); `components/nastavenia/SpotrebaAi.tsx` (C11 – veta o tokenoch); E2E `k11-agent-prace`, `k16-integracie`, `k16-podlaha`, `k16-skladanie-podlaha`, `k20-zakazky` (nové znenie). | Bez nich by obrazovky / Správa vetu nedostali, staré znenie by zlyhalo; správanie testov sa nemení. |

## 4. Nálezy prechodu očami a čo sa opraví

Plné znenie (čo admin / rozpočtár vidí, príčina `súbor:riadok`, snímky): `K21/p/NALEZY.md`.

| č. | čo | rozhodnutie | balík |
|---|---|---|---|
| A1 | „Upraviť v cenníku“ v editore dlaždice zahodí neuložené zmeny bez otázky | pri neuložených zmenách tá istá otázka ako krížik (alebo cena v paneli nad editorom, ak je to menšia zmena), bez zmien ako doteraz | B1 |
| A2 | odobratie predvolenej voľby / skrytie dlaždice potichu zmení rýchle štarty | veta vymenuje dotknuté štarty a čo budú robiť inak (R4); karty štartov v Správe ukážu nový stav | B1 |
| B1 | nová položka cenníka zo zápornou cenou vznikne bez ceny, po „Zahodiť zmeny“ ostane | s chybným poľom „Pridať do cenníka a vybrať“ nepustiť; „Zahodiť zmeny“ zahodí aj položku založenú v tejto úprave, ak ju nič nepoužíva (inak pravdivá veta) | B1 |
| B2 | stará zákazka dostane po vypnutí a zapnutí dlaždice dnešnú cenu | správanie nechať (otázka pre zadávateľa, k20); veta v cenníku povie pravdu (s B3) | B2 |
| B3 | „Načítať aktuálne ceny z cenníka“ existuje, Správa o ňom mlčí | veta v paneli položky: existujúce riadky si ceny nechajú, nový riadok dostane dnešnú cenu, celá zákazka cez … → Načítať aktuálne ceny | B2 |
| B4 | záložka „Kroky“ ≠ kroky v Dlaždiciach a voľbách | pri konfigurátore s dlaždicami pravdivý názov a veta (sekcie Tabuľky, PDF a Excelu); poradie v PDF podľa krokov = otázka pre zadávateľa | B2 |
| B5 | Zostavy pri dynamických konfigurátoroch mŕtve | pri konfigurátore s dlaždicami záložku Zostavy skryť (stĺpec v zozname, keď ich nepoužíva žiadny); dáta ostanú | B2 |
| B6 | náhľad Návrhov pri Sprchovom kúte, Vani, WC hovorí o Umývadle | predpoklad hľadať podľa konfigurátora aj veci | B1 |
| B7 | zablokované odobratie voľby – technická hláška, pod ňou stará zelená veta | ľudská veta ako pri dlaždici (kto voľbu používa, čo urobiť); pri novej zmene stará veta zmizne | B1 |
| B8 | nová šablóna miestnosti chce povinný Kód, rada „1.01“ už existuje | kód vytvoriť z názvu (jedinečný), pole Kód skryť, Názov povinný | B2 |
| B9 | premenovanie v Exceli = duplikát; „Platí od“ z exportu | v náhľade pár „Premenovať X na Y“ ako jedna voľba (bez voľby = ako doteraz); zmenená cena s nezmeneným „Platí od“ platí od dnes | B2 |
| B10 | história definície „z X → na X“, „revízia“, „pripnutá podoba“, snímky cien ako zmena rozpočtára | popis rozdielu (odobratá voľba, skrytá dlaždica, posunutý krok); technické záznamy pomenovať ľudsky alebo zlúčiť | B2 |
| B11 | ručná miestnosť nemá druh – štart „Do každej izby“ ju potichu vynechá | druh nedávať (otázka pre zadávateľa); oznam štartu povie, ktorú miestnosť vynechal a prečo | B3 |
| B12 | cena MJ súčasti na 2 miesta (70,64 × 1,87 = 132,21) | `fpr` ako v Rozpočte naživo | B3 |
| B13 | mozaika v 09 vs. montáž 120 × 60 v 01, kontrola potichu zmizne | kontrola obklad ↔ montáž sa po zmene na mozaiku nevypne (podľa tvaru definície, nie slova); nesúlad formátu iba ak všeobecne | B3 |
| B14 | „Obývačka, Spálňa a 2 ďalšie“ v PDF | R3 – mení výstup, otázka pre zadávateľa | – |
| C1 | karta štartu v zákazke bez „· 2 bez ceny“ | doplniť ako v Správe | B3 |
| C2 | príklad agenta „pridaj Dlažba 60 × 60 do miestnosti Obývačka“ nič nespraví | príklad iba s miestnosťou, kde to pôjde, alebo vynechať | B3 |
| C3 | „z Obklad 60 × 120 do Mozaika 30 × 30“ | „Obklad 60 × 120 → Mozaika 30 × 30“ | B3 |
| C4 | 40,6 m² vs. 40,60 m² v PDF | R3 – mení výstup | – |
| C5 | Čitateľa posiela „urobiť zmeny v novej verzii“ | veta pre Čitateľa bez nemožného činu | B3 |
| C6 | Čitateľ + názov skriptu → „Toto zatiaľ neviem.“ | „Skript mení zákazku – máte prístup len na čítanie.“ | B3 |
| C7 | značky bez diakritiky v editore definície | `nazovZnacky` ako v šablónach miestností | B1 |
| C8 | ukážka názvu riadku vždy „– Kúpeľňa, WC“ | ukážka z miestností, kam dlaždica ide | B1 |
| C9 | „Túto podobu používa 2 zákazky“ | sloveso podľa čísla | B1 |
| C10 | veta pri skrytí dlaždice dvakrát | druhú vynechať | B1 |
| C11 | „0 s AI“ vedľa nákladu za AI, tokeny a cache | ľudská veta (čo AI stála a za čo) | B3 |
| C12 | materiál sa volá „práce“ | podľa tvaru definície „položky“ / „veci“ / „práce“ | B3 |
| C13 | prázdny stĺpec miestnosť v XLSX | R3 – mení výstup | – |
| C14 | „v miestnosti Chodba 3 (3 svetlá)“ | „v miestnosti Chodba (3 svetlá)“ – v kóde skladania vety, nie v definícii | B3 |

**Pre zadávateľa (pribudne k otázkam k17, k19, k20):** B2 (ceny pri opätovnom pridaní), B4 (poradie v PDF podľa
krokov skladania), B11 (druh ručnej miestnosti), B13 (jedna vec v dvoch konfigurátoroch – k19 nápad 5), B14 (všetky
miestnosti v PDF). Dáta firmy: prahová lišta v 09 za 507,58 € (cena ako posuvné sprchové dvere) – overiť v cenníku.

## 5. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k21`, T + B1 + B2 + B3, HEAD e2b496a) prešiel ako celok: brány, šev balíkov v prehliadači nad
testovacou DB (VZOR a jeho kópia – všetko pôvodné položky; zákazka s 8 miestnosťami vrátane ručnej Pracovne a štartmi
Kompletná v 01 a 04; odoslaná kópia VZOR; nová zákazka založená cez rozhranie; skripty s materiálom), Správa (editor 01
a 09, Sekcie ponuky, šablóny miestností, cenník s importom XLSX / CSV, História zmien, Agent → AI a kredit), Čitateľ
v rozpracovanej aj odoslanej verzii, pri 1 440, 1 024 (zákazka aj s panelom Agent) a 390 px, svetlý, tmavý aj „podľa
systému“, a celá sada E2E pri troch šírkach. Opravené najmenšou zmenou:

| Šev / nález | Čo | Prečo |
|---|---|---|
| B3 C12 × História (2.4) | História zmien píše kroky skriptov s materiálom „Zvoliť 3 položky v Stavbe – materiál“ – stránka podá položky aktívnych definícií (`polozky:<kód>` ako `veci:<kód>`; server action `veciKonfiguratorov` vracia aj `polozky` z `polozkyKonfiguratorovDb`), `popisy.ts` podá `vetaKroku` štvrtý argument `jePolozka` | História písala „Zvoliť 3 práce v Stavbe – materiál“, editor skriptu a panel Agent „3 položky“ |
| B1 A2 × B2 B10 (2.2) | rozdiel v Histórii „odstránená voľba Laminát“ (predtým „odobratá“) – to isté slovo ako veta editora „Voľba „Laminát“ je odstránená – uloží sa s dlaždicou.“; editor „Naposledy zmenené … (podoba 2)“ namiesto „(revízia 2)“ ako História „Stavba – práca · podoba 2“ (E2E `k7-sprava-definicia`, `k14-sprava-zdravotechnika` – nové znenie, to isté správanie) | jedna zmena dvoma slovami; „revízia“ B2 v Histórii nahradil, editor ju mal ďalej |
| B2 návrh × T (2.2) | `HistoriaZmien` pri `stara === null` ukáže iba novú hodnotu bez šípky; `null` dáva rozdiel pridanej časti definície, prvá podoba („prvá podoba“, v zákazke „podoba k tomuto dňu“) a voľby konfigurátora v zákazke bez predošlej hodnoty (prvá snímka ceny, prvý stav dlaždice) | „— → prvá podoba“ ukazovalo starú hodnotu, ktorá nebola; ostatné polia (kód, množstvo …) „— →“ nechávajú – tam „—“ znamená „prázdne“ |
| B1 B1 × História (2.2) | operácia `cennik.zmaz` = „Zmazaná položka cenníka“ (predtým všeobecné „Zmazané – položka cenníka“) | položka, ktorú „Zahodiť zmeny“ v Dlaždiciach a voľbách zmazalo, je v Histórii „Nová položka cenníka“ a hneď „Zmazaná položka cenníka“ – pravda; nová operácia by staré vydanie po návrate nepomenovalo |
| T postreh (2.8) | filter „Zmazané zákazky“ (hodnota `zmazane`, ponúkne sa iba, keď také záznamy sú – `FiltreHistorie.zmazaneZakazky`): záznamy entít zákazky (`ENTITY_ZAKAZIEK` v `lib/sprava/vstupy.ts` – zákazka, klient, verzia, konfigurátor, sekcia, položka, výmera, voľby, miestnosť) bez zákazky; „Mimo zákaziek (Správa)“ ich už neukazuje; záznamy sa nemažú (DB test `dotiahnutie`) | zmazaná zákazka nastaví `audit_log.zakazka_id` na null – jej záznamy sa miešali so zmenami Správy („zákazka už neexistuje“) |
| B2 B9 × CSV (2.7) | veta v dialógu importu: „… keď v súbore so stĺpcami Sekcia a MJ (ako v exporte) chýba práve jedna položka toho istého konfigurátora, sekcie a MJ, náhľad ponúkne jej premenovanie.“ | CSV z exportu pár ponúkne (overené: export CSV → premenovaná položka → „Možno premenované (1)“, nezmenený export „Bez zmeny 424“), súbor bez stĺpcov Sekcia a MJ nie – veta sľubovala opak |
| B2 B5 × B3 (2.5) | `lib/pohlady/sprava.ts` – popis obrazovky Konfigurátory, ktorý ukáže iba zoznam, keď niektorý konfigurátor nemá dlaždice: „Položky, dlaždice a voľby so sekciami ponuky alebo zostavy a kroky, prirážka a texty ponuky každého konfigurátora.“ | inde sa popis neukazuje (paleta, rám ani loading ho nečítajú); keď majú dlaždice všetky (ostrá), platí B2 `POPIS_BEZ_ZOSTAV` |
| B3 C14 × E2E `k17-obrazovka` | očakávanie vety pásu svetiel v novom znení „Obývačka 2×, Kuchyňa 3×, …, WC a Chodba 3× (16 svetiel).“ (ab20bdc) | spec balík B3 nespúšťal; v celej sade desk-1440 jediné zlyhanie – správanie testu rovnaké |

**Overené bez zmeny:**

- **Rám (T) + agent (B3), 2.1:** pri 1 440 / 1 024 / 390 × svetlý / tmavý / podľa systému (bez cookie, tmavý systém
  → `data-theme="dark"`) VZOR Skladanie a Ponuka, po načítaní aj po obnovení: jeden `h1`, žiadna skrytá kópia `S:…`
  ani na chvíľu (sonda MutationObserver), obsah hydratovaný (id `_R_`, žiadne `_r_`), bez pretečenia; História zmien
  (admin) – skrytá kópia iba pred odhalením streamu, potom jeden filter, hydratovaný. Panel Agent v Skladaní s časťami
  obrazovky (portál `casti-obrazovky`), pri 390 `aria-modal`, Esc zatvorí a focus sa vráti na Agent; paleta Ctrl K
  („maľ“ → akcia, dlaždice a položky zákazky, „heslo“ → Môj účet, „agent“ → Agent); prepínač témy prepne a po obnovení
  ostane.
- **Veta o cenách (B2) ↔ ponuka ⋯ (B3 / k20), 2.3:** panel položky „… alebo celý konfigurátor cez ⋯ → Načítať aktuálne
  ceny z cenníka.“ – v zákazke tlačidlo s ikonou ⋯ („Ďalšie akcie – Stavba – práca“) a položka „Načítať aktuálne ceny
  z cenníka“ doslova.
- **Editor (A2) ↔ História (B10), 2.2:** „Voľba „Laminát“ je odstránená … ju budú pridávať s voľbou Vinyl.“ ↔ „Dlaždica
  Plávajúca podlaha – odstránená voľba Laminát · Laminát, Vinyl, Drevená → Vinyl, Drevená“; „Dlaždica „Zakrývanie“ je
  skrytá …“ ↔ „Dlaždica Zakrývanie – skrytá v nových zákazkách · ponúka sa → skrytá“; „Krok „Na záver“ je vyššie.“ ↔
  „Poradie – posunutý krok Na záver · 7. z 7 → 6. z 7“; „Existujúce zákazky si nechali pôvodnú podobu.“ ↔ „Dlaždice
  a voľby pre nové zákazky · doterajšia podoba – zákazky si ju nechali → upravená podoba“.
- **Ručná miestnosť (B11) × šablóna z názvu (B8), 2.6:** zákazka s ručnou Pracovňou – 17 „Do každej izby“: „Pracovňa
  nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím“ (karta aj oznam); admin pridá „Pracovňa“ so značkou
  izba (kód `pracovna` z názvu, v zozname bez kódu); nová zákazka (cez rozhranie, Obývačka, Spálňa, Pracovňa z čipov) –
  karta bez vety a klimatizácie „Obývačka, Spálňa, Pracovňa“ (3 ks); stará zákazka – veta k18 „Do miestnosti Pracovňa sa
  nepridá – nie je označená ako pracovňa“ a štart do nej nedá nič. Obe vety sú pravda podľa toho, čo štart urobí.
- **Prechod očami:** zákazka (17 s ručnou miestnosťou, 01 Maľba – „189,16 m² × 1,7968 € = 339,88 €“, 09 „Kúpeľňa:
  Obklad 60 × 120 → Mozaika 30 × 30.“ + práca, ktorá ostala, „✓ Obklad má montáž“, 10 „Obývačka 2×, …, WC, Chodba
  a Pracovňa (15 svetiel)“, VZOR 01 „Kompletná rekonštrukcia bytu 30 položiek · 11 479 € · 2 bez ceny“, príklady 05 / 09 /
  10 / 17 s miestnosťou, kde pôjdu), Čitateľ (rozpracovaná aj odoslaná: krok 1, Výmery, Skladanie, panel – skripty
  nevidí, „C byt komplet“ → „Skript mení zákazku – máte prístup len na čítanie.“, „pridaj priečky“ → „Zákazku nemením
  …“), Správa (zoznam bez Zostáv, `?zalozka=zostavy` → Položky a ceny, Sekcie ponuky, A1 otázka, B7, B1 záporná cena,
  A2 skrytie s Vrátiť, B6 Návrhy v 09, nová šablóna, panel položky, História, AI a kredit). Zákazky bez zmien zo Správy
  rátajú ako pred kolom: kópia VZOR 66 131,21 € (zlatý súčet), štart Kompletná 11 478,86 €.

**Ostalo vedome:** karta „Obývačka a spálňa“ v 17 má pri ručnej Pracovni tiež vetu „Pracovňa nemá druh miestnosti –
štart ju vynecháva …“ (B11 ráta každý výber podľa druhu – s druhom spálne by ju štart dostal); pravda, ale pre
pracovňu nadbytočná – druh ručnej miestnosti je otázka pre zadávateľa (B11). Staršia zákazka s ručnou miestnosťou
po pridaní šablóny s tým istým názvom hovorí vetou k18 („nie je označená ako pracovňa“), nie vetou B11. Riadok „Nová
položka cenníka · Cena · — → nákup 3,00 €“ ostal so šípkou (pole položky cenníka, nie časť definície). História pri
„Zahodiť zmeny“ ukáže dva riadky (nová a zmazaná položka) – nezlučujú sa.

**Merania** (podrobne `docs/ODCHYLKY.md` „Kolo k21“): brány nad zlúčeným e2b496a – typecheck a lint 0 / 0,
`db:generate` bez migrácie („No schema changes“), Vitest s pokrytím 324 súborov / 3 390 testov, prahy 100 %
`lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,06 / 87,34 / 94,61 / 96,36 %), build; po opravách
fázy C Vitest s pokrytím znova 324 / 3 390 (nové očakávania v existujúcich testoch – `popisy`, `dotiahnutie`), prahy
prešli, typecheck a lint 0 / 0, build. **E2E celá sada** (build s opravami b918505 + 7d00a22, čerstvá testovacia DB pri
každom projekte; prešlo / preskočené / zlyhalo): desk-1440 **499 / 6 / 1** (22,3 min – `k17-obrazovka` „10 Svietidlá“
čakal vetu pásu pred C14 „WC 1 a Chodba 3“, dva ďalšie testy toho súboru sa v sériovom režime preskočili; opravené
očakávanie ab20bdc), lap-1024 **223 / 285 / 0** (9,9 min), mobil-390 **307 / 201 / 0** (12,4 min); preskočené = testy
viazané na inú šírku. `k4-sprava-historia` v celej sade desk prešiel (nestály jav k19 / k20 sa neukázal). Po oprave
očakávania a filtri „Zmazané zákazky“ (1d011cb, nový build) dotknuté specy `k17-obrazovka`, `k4-sprava-historia`,
`k21-b1`, `k21-b2`, `k20-sev`, `k10-agent-sprava`, `k7-sprava-definicia`, `k14-sprava-zdravotechnika` pri troch
šírkach **77 / 43 / 0** (3,1 min). **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 91 behov, 0 porušení, bez
vodorovného pretečenia – zákazka (17, 01 Maľba, 09 s panelom, 10) pri 1 440 / 1 024 s panelom / 1 024 / 390 svetlý
aj tmavý, Čitateľ (rozpracovaná, odoslaná) 1 440 / 1 024 / 390, Správa (zoznam, Sekcie ponuky, A1, B7, B1, A2, B6, nová
šablóna, panel položky, História – Zmazané zákazky, AI a kredit) 1 440 svetlý aj tmavý, 1 024, 390 svetlý aj tmavý,
import (výber, pár XLSX aj CSV) 1 440 a 390 tmavý. `db:napln-spravu` nad naplnenou testovacou DB po celej sade: „Nič
nebolo treba doplniť.“
