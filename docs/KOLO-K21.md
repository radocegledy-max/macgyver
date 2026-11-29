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
