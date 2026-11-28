# Kolo k18 – dorobky po 18 dynamických konfigurátoroch

Kolo k17 (všetkých 13 konfigurátorov 06 – 18) je v ostrej od 28. 11. 2026 (verzia d3984ae). Kolo k18 dorába veci,
ktoré nečakajú na odpovede zadávateľa: agent vie aj odobrať a zmeniť, štarty povedia, čo nepridajú, spätná
súvislosť prepojení, „Vrátiť“ z oznamu ako krok späť, panel Agent pri 1 024 px a export XLSX. Bez SQL migrácie, bez
novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady zadávateľa platia celé (nič
predoznačené, žiadne potvrdenia pri vratných činoch, ľudská reč, nič napevno podľa kódu modulu – rozhoduje tvar
definície).

Otázky, na ktoré sa čaká (kolo k18 ich **nerieši**): ceny „príklad“, staré nahradené položky, doplnenie značiek
`chodba` / `wc` / `spalna` do starých zákaziek, odložené K9 z kola k17, súvislosti `drez-montaz` a
`spotrebice-zapojenie`, ✕ pri drezu a spotrebičoch (`docs/ODCHYLKY.md` k17, otázky pre zadávateľa).

## 1. Rozhodnutia

**R1 – Agent odoberie a zmení bez AI.** Doteraz agent v Skladaní dynamického konfigurátora vedel iba pridať
(„pridaj radiátor do spálne“, karty, čísla s MJ). Pribudne odobratie a zmena tými istými prostriedkami (slová
z definície – názvy dlaždíc, kariet, volieb a miestností zákazky; nič napevno):
- odobratie: „odober radiátor zo spálne“, „odober 2 zásuvky z kuchyne“, „odober klimatizáciu“, „vypni sušičku“,
  „zruš búracie práce“ → odoberie kusy / výskyt alebo vypne dlaždicu. Vec v jednej miestnosti → tá; vec vo viacerých
  miestnostiach bez miestnosti v príkaze → otázka čipmi miestností, **kde vec je** (+ „Všade“); nič sa nehádá. Počet
  väčší, než je, odoberie všetky a povie to. Čo v konfigurátore nie je, povie vetou („Sušička v rozpočte nie je.“).
- zmena: „zmeň batériu v kúpeľni na podomietkovú“, „laminát v obývačke zmeň na vinyl“, „dlažbu na 60 × 120“,
  „dohľad nastav na 5 hodín“ → voľba / karta / číslo existujúceho výskytu. Pri viacerých výskytoch bez miestnosti
  otázka čipmi; nejasná voľba (rovnako silná zhoda) → čipy volieb.
- každý príkaz = jedna zmena volieb = **jedno Vrátiť**; panel povie, čo urobil, rovnakými slovami ako oznamy
  obrazovky („Odobraté: Radiátor – Spálňa“ · Vrátiť). Žiadne potvrdzovanie.
- platí pre všetkých 18 dynamických konfigurátorov podľa tvaru definície (dlaždice s kusmi po miestnostiach, karty,
  karty veci, voľby, číselné parametre, mriežka 04), v zákazke s miestnosťami aj bez nich.
- **AI sa nemení:** schéma nástrojov, predpona AI a zlaté reťazce blokov ostávajú bajtovo rovnaké; voľný text, ktorý
  pravidlá nerozpoznajú, ide ďalej ako doteraz. Odoberanie cez AI je odložené. Skripty sa nemenia.

**R2 – Spätná súvislosť prepojenia.** Prepojenia z dát definície (`prepojenie` – 01 → 05 pokládka podlahy, 04 → 10,
03 → 09 / 12 / 14, 01 → 09 / 07 / 11, 13 → 06 / 12) dnes rozpočtár vidí iba v cieľovom konfigurátore (pás návrhu).
V paneli Agent → súvislosti **zdrojového** konfigurátora pribudne jedna veta, keď je cieľ v zákazke zapnutý a nič
z prepojenia v ňom nie je (napr. v 01: „Pokládka podlahy je v rozpočte, v Podlahe ešte podlaha nie je.“), s akciou
„Otvoriť <cieľ>“ (tam čaká pás návrhu). Najviac jedna veta za cieľový konfigurátor. **Iba v paneli** – Kontrola pred
odoslaním, PDF ani staré zákazky sa nemenia. Všeobecne z dát (rovnaká rodina ako súvislosti v `suvislosti.ts`).

**R3 – Štart povie, čo nepridá.** Každý rýchly štart 01 – 18, ktorý v otvorenej zákazke pridá menej, než by pridal
v zákazke so šablónami firmy (chýba miestnosť so značkou, zdrojový konfigurátor je prázdny, zákazka nemá
miestnosti), to povie: vetou na karte štartu pred ťukom (vzor 13 „Chodbová skriňa sa nepridá – zákazka nemá vhodnú
miestnosť“, 10 „V Elektroinštalácii zatiaľ nie sú svetlá …“) a v ozname po ťuku. Všeobecne z tvaru definície (štart →
dlaždice → miesta, značky, zdroje), nie zoznamom štartov. Príklad: 17 „Obývačka a spálňa“ v zákazke bez značky
`spalna` – „Do spálne sa nepridá – v zákazke nie je miestnosť označená ako spálňa.“ (presné slová podľa existujúcich
viet). Značky sa do starých zákaziek nedopĺňajú. Štart, ktorý by nepridal nič, sa správa ako dnes (veta namiesto
čísla).

**R4 – „Vrátiť“ z oznamu je krok späť.** Dnes je „Vrátiť“ z oznamu odobratej miestnosti spätná zmena (miestnosť sa
pridá znova) a Ctrl Z po ňom miestnosť znova odoberie (od k7, `docs/KONFIGURATOR-ELEKTROINSTALACIA.md` „Zistené
správanie, ktoré ostáva“). Nové: ak oznam patrí k poslednému kroku histórie, „Vrátiť“ urobí to isté ako Ctrl Z
(krok späť) – Ctrl Z potom pokračuje ďalším starším krokom. Ak medzitým pribudol iný krok, ostáva spätná zmena ako
dnes. Prejsť všetky oznamy s „Vrátiť“ (miestnosti v kroku 2 aj pás miestností, odobratá dlaždica / vec / riadok,
„Pridané: …“ z pásov) a zjednotiť.

**R5 – Panel Agent pri 768 – 1 279 px nezakryje prácu.** Od 1 280 px panel zúži obsah (k15). Pod 1 280 px ho prekrýva –
pri 1 024 × 768 skrýva časť dlaždíc, rozpočtu a lišty. Nové: pri otvorenom paneli pri 1 024 px vidno celé dlaždice
kroku, spodnú lištu so súčtom a „Späť“ / „Ďalej“ (obsah sa zúži alebo preusporiada – voľba vrstvy, pokojne a bez
skákania). Platí v spoločnom ráme pre všetky konfigurátory 01 – 18 aj ostatné obrazovky s panelom. Pod 768 px ostáva
modálny panel ako dnes.

**R6 – Export XLSX s riadkami 06 – 18.** XLSX ponuky / rozpočtu s konfigurátormi 06 – 18 (veci po miestnostiach,
hodiny réžie, „bez ceny“, „príklad“, Pôvodné položky, zlúčené riadky) prejsť očami (LibreOffice headless → PDF → PNG,
ak je na serveri, inak čítanie buniek skriptom) a opraviť, čo je nečitateľné, orezané alebo iné než v PDF ponuky.
Mení sa iba XLSX, PDF nie.

**R7 – Testy.** Nové specy `e2e/k18-agent.spec.ts` (A) a `e2e/k18-obrazovka.spec.ts` (B); jednotkové testy pri
kóde. Existujúce snímky a zlaté sady 01 – 18 bez úpravy očakávaní.

**R8 – Bez migrácie, bez závislosti, bez volania Claude API** (mock), nič sa nenasadzuje.

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie | Rozhodnutia |
|---|---|---|---|---|
| **A – agent** | `k18-a` · `/srv/macguyver/wt/k18-a` | 3324 · `macguyver_w3_test` | `lib/agent/**`, `components/agent/**`, `lib/konfigurator/dynamicky/suvislosti.ts`, súvislosti v paneli (`components/asistent/**`), `e2e/k18-agent*.spec.ts` | R1, R2 |
| **B – obrazovka** | `k18-b` · `/srv/macguyver/wt/k18-b` | 3323 · `macguyver_w4_test` | `components/modul/**`, `lib/konfigurator/dynamicky/**` okrem `suvislosti.ts`, `lib/store/**`, `components/ram/**`, `lib/export/**`, `e2e/k18-obrazovka*.spec.ts` | R3 – R6 |

Spoločné jadro (`lib/konfigurator/dynamicky/akcie.ts`, `lib/operacie/**`): A smie pridať čistú akciu, ktorú
obrazovka nemá (napr. odobratie kusov podľa miestnosti), B smie upraviť históriu / oznamy; obaja čo najmenej,
s testom, a napíšu to do správy. Konflikt pri zlúčení rieši koordinátor.

## 3. Odchýlky pri stavbe

Každý balík pripíše na koniec „§ Odchýlky pri stavbe – A“ / „– B“: čo sa urobilo inak než tu a prečo.

### § Odchýlky pri stavbe – A

Balík A (R1, R2), vetva `k18-a`. Rozpoznanie `lib/agent/prikaz.ts` (druhy `odobrat`, `zmenit`), vykonanie
`lib/agent/upravy.ts` (`odoberZPrikazu`, `zmenZPrikazu`, `zmenyPrikazu`), panel `components/agent/AgentKontext.tsx`
(`vykonajUpravu`), jadro `presunDoVyskytu` v `lib/konfigurator/dynamicky/akcie.ts`, R2 `suvislostiSpatne`
v `lib/konfigurator/dynamicky/suvislosti.ts` a jedno zapojenie v `components/asistent/AsistentKontext.tsx`.

1. **Odobratie proti konfigurátoru – presnejšia zhoda jednej veci rozhodne.** Doterajšia prednosť (otvorený
   konfigurátor nesúperí, slovo „prácu“ / „konfigurátor“, celý príkaz, inak otázka čipmi) platí, ale keď príkaz menuje
   jednu vec a jeden konfigurátor, vyhrá presnejšia zhoda slov (rovnaké slovo > začiatok slova > iná koncovka –
   `presnostZhody`). Bez toho by „odober radiátor“ v 03 bol otázka „práca, alebo konfigurátor Batérie / … / radiátory?“
   a „odober práčku“ by vypol Stavbu – práca („práčku“ ~ „práca“ – rovnaký jav je dnes pri „pridaj …“, ten sa nemení).
   Rovnako presná zhoda ostáva ako doteraz („odober dlažbu“ v 01 s dlažbou = otázka, ako k11 „pridaj dlažbu“).
2. **Dlaždica mimo rozpočtu nesúperí.** „vypni dlažbu“ v 01 bez dlažby ostáva vypnutie konfigurátora 09 (existujúci
   test); otvorený konfigurátor s dlaždicou rovnakého mena v rozpočte – „vypni klimatizácie“ v 17 – odoberie dlaždicu
   (k17 J-N1-7 „otvorený konfigurátor nesúperí“), modul vypne „vypni konfigurátor klimatizácie“. Bez klimatizácie
   v rozpočte vypne modul ako doteraz.
3. **„odober nivelizáciu“ (práca mimo rozpočtu) už nie je `nic`, ale veta „Nivelizácia v rozpočte nie je.“** – zámer R1;
   existujúce očakávanie v `lib/agent/prikaz.test.ts` upravené (mimo Skladania ostáva `nic`).
4. **Zmena v časti miestností výskytu = presun do výskytu s novou voľbou** (`presunDoVyskytu` – rovnaký výskyt už je →
   doň, inak kópia so súčasťami). Obrazovka to robí dvoma klikmi; dlaždica bez opakovania sa po miestnostiach rozdeliť
   nedá – veta „… je jeden pre … – voľbu zmeníte pre všetky naraz: „zmeň … všade na …““. Karta (05, 09, 10): presun do
   karty s tou voľbou, ak je; celá karta bez inej karty tej voľby = zmena voľby karty.
5. **Veta R2 bez zhody v čísle:** „V konfigurátore Podlaha ešte chýba: podlaha – podľa toho, čo je tu (Plávajúca
   podlaha).“ (príklad v R1 „Pokládka podlahy je v rozpočte, …“ by pri názvoch v množnom čísle – „Parapety“, „Interiérové
   dvere“ – nesedel). Rodina = `Dlazdica.prepojenie` **aj** `Odporucanie.zKonfiguratora` (zoznam v R2 má aj 03 → 12 / 14,
   01 → 07 / 11, 13 → 06 / 12 – to sú odporúčania z iného konfigurátora); veta sa ukáže, keď by pás návrhu alebo
   odporúčanie v cieli naozaj niečo pridali a dlaždica tam nie je zapnutá. Veta je aj v počte na tlačidle Agent (ako
   ostatné súvislosti panela).
6. **Čip miestnosti s počtom kusov** („Spálňa · 2 ks“, ako „Kuchyňa · vinyl“ pri kartách); „Inde“ čip nemá – pokrýva ho
   „Všade“.
7. **Čo zámerne nie:** odoberanie a zmena cez AI (odložené), súčasti (prepínače „Špárovanie“, „S elektrickou tyčou“),
   prepisy cien, „m na kus“, dĺžky líšt, presun kusu medzi miestnosťami, počet pri viacerých výskytoch v tej istej
   miestnosti (veta – zmení sa v konfigurátore), plocha práce spoločná pre viac miestností (09 – veta), zmena vlastnej
   práce zákazky (iba ju odoberie).

## § Odchýlky pri stavbe – B

| R | Čo | Prečo |
|---|---|---|
| R3 | „Menej než v zákazke so šablónami firmy“ = štart sa zopakuje nad **tými istými miestnosťami so značkami ich šablón** (miestnosť sa volá ako šablóna alebo „Šablóna 2“ – rovnako ako ju pomenuje `nazovNovejMiestnosti`); čo by tam pribudlo navyše, chýba pre označenie. Čistá funkcia `nepridaneZoStartu` (`lib/konfigurator/dynamicky/nepridane.ts`) nad `pridajZoStartu`; vety `vetyNepridania`. Šablóny idú do pohľadu ako voliteľné `ZakladPohladu.sablony` (bez nich sa označenie neporovnáva – testy 01 – 05 bez zmeny). | Iba porovnanie s tou istou zákazkou rozlíši staršiu zákazku (Spálňa bez `spalna`) od bytu, ktorý spálňu naozaj nemá (tam nič nové – veta by bola šum). Rozhoduje tvar definície cez jadro, nie zoznam štartov. |
| R3 | Vety bez skloňovania: „Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“, „Do miestnosti Chodba sa pridá menej – …“ (zvyčajné počty 04), „Chodbová skriňa sa nepridá – v zákazke nie je miestnosť označená ako chodba“ (vec celá); stíšená karta pri chýbajúcom označení „V zákazke nie je miestnosť označená ako kuchyňa.“ namiesto vety definície. Názov značky = názov šablóny malým (skratka „WC“ ostane). | Príklad z R3 („Do spálne …“) potrebuje 2. pád; definícia ani šablóna pády nemá (precedens k17 B-ag). Veta definície „Zákazka nemá kuchyňu.“ by v staršej zákazke s Kuchyňou bola nepravdivá. |
| R3 | Vec, ktorá iba prejde do inej miestnosti (WC závesné bez `wc` → Kúpeľňa, rovnaký počet), sa nepripomína. | Štart nepridá menej. |
| R3 | Zákazka bez miestností: dlaždice z plôch (aj plochy práce 09) „… sa nerátajú – zákazka nemá miestnosti“ (najviac tri názvy, „a ďalšie N“); vec s výberom miestností „… sa nepridá – zákazka nemá miestnosti“ (namiesto „vhodnú miestnosť“); vec podľa okien / dverí ostáva „zákazka nemá miestnosť s oknom / s dverami“; štart bez vety definície „Najprv pridajte miestnosti.“ | „s oknom“ je pravda aj bez miestností a stráži ju existujúci test aj E2E k14 (`toHaveText`). |
| R3 | Iný konfigurátor bez zdroja sa povie iba v štarte, ktorý pridáva aj iné veci (09 „Kúpeľňa so sprchou“ bez dlažby v 01: „Dlažba a Obklad sa nepridajú – v konfigurátore „Stavba – práca“ zatiaľ nie je dlažba ani obklad stien“ / „… je v tejto zákazke vypnutý“); štart iba „ako v inom konfigurátore“ (09 Ako zdravotechnika, 10, 05, 02) jeho obsah zrkadlí a mlčí, kým nepridá nič (veta definície). | Rozhodnutie k17 B-obr (vec, ktorú zdroj nemá, nie je „menej“). Názov konfigurátora v úvodzovkách – „Stavba – práca“ má vlastnú pomlčku. |
| R3 | Sloveso podľa počtu názvov („sa nepridá“ / „sa nepridajú“) ako doteraz – názov v množnom čísle („Otočné dvere“) dostane „sa nepridá“. Oznam po ťuku = „Nastavené: <štart>. <veta>.“ | Definícia gramatické číslo názvu nemá (známe z k14); existujúce testy vetu strážia. |
| R4 | Obchod: id kroku navrchu histórie (`Obchod.poslednyKrok()`, `StavObchodu.poslednyKrok`); zlúčená zmena (značka) id nemení, Späť / Znova ho posunú. Oznamy konfigurátora sa ukazujú, kým je ich krok posledný (doteraz podľa hĺbky histórie) – Vrátiť = `spat()`. Oznam miestností (`useMiestnostiZakazky`, krok 2 aj pás) Vrátiť = krok späť, keď je zmena posledným krokom, inak spätná zmena ako doteraz. | Hĺbka histórie nestačí (strop 80 krokov, Späť + nová zmena). Návratová hodnota `vykonaj` sa nemení (`{ ok: true }` strážia testy). |
| R4 | Krok 1 (výber konfigurátorov), Ponuka („… je vypnutý z ponuky“ · Vrátiť) a výsledok v paneli Agent sa nemenili. | Mimo konfigurátorov a kroku Miestnosti (R4), panel je územie A – `poslednyKrok` mu je k dispozícii. |
| R5 | Rám (`RamAplikacie`, `data-agent`): 1 024 – 1 279 px obsah o 472 px užší a **bočný panel sa, kým je panel Agent otvorený, skryje** (horná lišta sa neukáže); 768 – 1 023 px panel `min(460 px, 100vw − 408 px)` (šírku nastaví rám – panel je jeho súrodenec v `body`, súbor panela sa nemenil) a obsah o neho + 12 px užší; spodná lišta tam má stav nad tlačidlami. Od 1 280 px a pod 768 px bez zmeny. | Pri 1 024 px by vedľa bočného panela (272 px) a panela (472 px) ostalo obsahu 280 px; bez bočného panela 552 px – rovnako ako overené Skladanie od 1 280 px (536 px). Horná lišta by obsah ešte posunula nadol. |
| R5 | Ponuka pri 1 024 px s panelom: tabuľka konfigurátorov (512 px) sa vo svojom boxe (472 px) posúva vodorovne (stĺpec ⋯ na okraji) – správanie `Tabulka`, nemenené. V `components/shell/Obsah.tsx` ostalo mŕtve pravidlo `xl:has-[[data-rz=asst]]` (panel tú značku od k10 nemá). | Mimo územia; od 1 280 px sa nemá nič meniť. |
| R6 | XLSX: zalomenie názvu a popisu sa strácalo (zarovnanie riadku `vertical: top` prepísalo už zapísané bunky – aj 01 – 05) – riadok sa zarovná najprv a dlhý riadok dostane výšku podľa odhadu (`riadkyTextu`, ~1,1 znaku na jednotku šírky, 15 pt na riadok; hárok má pevnú predvolenú výšku); riadok bez ceny / bez množstva ukáže „—“ (formát bunky, vzorec ostáva – import bez zmeny) ako PDF ponuky. | Svietidlá (popis na 5 riadkov) a dlhé názvy 17 sa prekrývali / boli orezané; „0,00 €“ pri výrobku bez voľby (16) vyzeralo ako cena. |
| R6 | Nemenené: prázdne sekcie zo šablóny modulu (spiatočná cesta importu), prázdny stĺpec „miestnosť“ pri generovaných riadkoch (miestnosť je v predmete ako v PDF), cena MJ na 4 miesta (PDF tiež „1,0780 €“), „príklad“ sa v XLSX ani v PDF nevyznačuje, súčet hodín réžie (nie je ani v PDF), polcentové rozdiely riadku pri prepočte Excelom (K1). LibreOffice ukazuje oddeľovače podľa svojho jazyka (en-US). | Mení sa iba to, čo je nečitateľné, orezané alebo iné než PDF. |

## 4. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k18`) prešiel ako celok: brány, prechod očami v zákazke so šablónami firmy (všetkých 18
zapnutých a naplnených prvým štartom), v staršej zákazke (miestnosti bez `chodba`, `wc`, `spalna`) a v zákazke bez
miestností pri 1 440, 1 024, 800 a 390 px, svetlý aj tmavý, XLSX cez LibreOffice a celá sada E2E pri troch šírkach.
Opravené najmenšou zmenou:

| Šev / nález | Čo | Prečo |
|---|---|---|
| R3 × fráza štartu v paneli (B × A, k17 U18) | `vykonajStart` povie **vetu karty štartu** (`nepridaneZoStartu` / `vetyNepridania` nad tým istým vstupom; šablóny firmy dá obrazovka – `ObsluhaDlazdic.sablony`) namiesto viet o veciach bez miesta (`vetyStartu(…, nepridane)`); štart, ktorý nepridá nič, vetu stíšenej karty | panel hovoril menej než karta (miestnosť bez označenia, zákazka bez miestností, iný konfigurátor bez zdroja); 11 „dvere v celom byte“ bez miestností: „Pridané: Vstupné bezpečnostné dvere a Doprava. Nepridané: Otočné dvere – zákazka nemá miestnosť s dverami.“ = karta |
| R3 texty | sloveso sa neriadi počtom názvov: „**Nepridané:** Otočné dvere – zákazka nemá miestnosť s dverami“ (viac dôvodov v jednej vete bodkočiarkou), dlaždice z plôch bez miestností „**Bez výmery:** Dlažba a Obklad stien – zákazka nemá miestnosti“, miestnosť bez označenia ostáva „Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“; druhy oddelí bodka | „Otočné dvere sa nepridá“ – definícia gramatické číslo nemá; dvojbodka je ten istý tvar ako oznamy („Pridané: …“) a panel („Nepridané: …“ od k17), takže karta a panel majú rovnaké slová. Mení aj vetu 03 z k14 v zákazke bez miestností („Nepridané: Radiátor – zákazka nemá miestnosť s oknom“) |
| R1 texty (A) | rovnaký jav: „V konfigurátore nie je: Búracie práce.“, „V miestnosti Kuchyňa nie je: Radiátor. Nájdete v miestnostiach …“, „Po miestnostiach sa neráta: …“, „V miestnosti … je vo viacerých výskytoch: …“, pri jednom kuse „bol iba 1 kus – je odobratý“ (od piatich „bolo iba N“), dlaždica bez opakovania „…: Obývačka a Spálňa majú spoločnú voľbu – …“, otázka pri viacerých možnostiach „Čo presne mám zmeniť?“ | „Búracie práce v rozpočte nie je“, „Zásuvky v miestnosti Spálňa nie je“ (04 – časté), „Klimatizácia je jeden pre …“, „bol iba jeden“ pri klimatizácii; „Na čo mám zmeniť dohľad?“ nad čipmi dvanástich rôznych dohľadov pýtal hodnotu, nie vec |
| R4 × R1 Vrátiť v paneli | výsledok panela si pamätá **id kroku** (`Obchod.poslednyKrok`), nie hĺbku histórie; Vrátiť je, kým je zmena panela posledným krokom | po Späť a novej zmene (aj pri strope 80 krokov) dáva hĺbka to isté číslo – Vrátiť v paneli by vrátil cudzí krok |
| R1 `ukaz.rozbalit: false` | `ukazanieZmeny` ho rešpektuje aj mimo mriežky a kariet: odobratie z panela a fráza štartu editor výskytu neotvoria; zmena („zmeň …“) ho otvorí ako doteraz | pokojnejšie; klik na štart editor tiež zatvorí – fráza štartu sa správa ako klik |
| R2 × počet na tlačidle Agent | spätná súvislosť ostáva v paneli, **do počtu na tlačidle sa nepočíta** | v zákazke so všetkými 18 po prvom štarte 01 svietilo „Agent 5“, v 03 „Agent 4“ – pripomienky na konfigurátory, ku ktorým sa rozpočtár ešte nedostal (tie majú vlastný pás návrhu) |
| R5 lišta pri 1 024 px | s otvoreným panelom Agent popis „V tomto konfigurátore“ iba pre čítačku (ako so stĺpcom rozpočtu od 1 280 px) | obsah má 552 px – stav sa lámal na tri riadky, lišta zaberala tretinu okna 1 024 × 768 |

**Overené bez zmeny:** história ako jeden krok – príkaz agenta (odober / zmeň), Ctrl Z skryje Vrátiť v paneli, Ctrl
Shift Z ho vráti, Vrátiť v paneli = krok späť, ďalší Ctrl Z vráti štart; ťuk na obrazovke s oznamom („Odobraté:
Práčka · Vrátiť“) → Vrátiť z oznamu → Vrátiť v paneli sa znova ukáže a Ctrl Z vráti zmenu agenta (03, 17). Panel
s otázkou čipmi (17) a so spätnou súvislosťou (01) pri 1 024 a 800 px neprekrýva dlaždice, štarty, pás miestností,
stav lišty ani Späť / Ďalej (merané `boundingBox`), bez vodorovného pretečenia; pri 390 px modálny ako doteraz. Spätná
súvislosť zmizne, keď sa cieľ vypne („vypni konfigurátor podlaha“), a vráti sa s Vrátiť. XLSX so všetkými 18 – dlhé
popisy svietidiel zalomené s výškou riadku, „—“ pri mobiliári bez ceny. 01 – 05 vyzerajú ako pred kolom, zlaté sumy
prvého štartu bez zmeny (01 11 478,86 €, 03 3 008,17 €, 04 2 969,40 €, 05 1 474,05 €); v staršej zákazke 04 2 862,60 €
s vetou „Do miestnosti Chodba sa pridá menej – nie je označená ako chodba“ (R3), 01, 03, 05 rovnako ako so šablónami.

**Merania** (build 46d73ce, podrobne `docs/ODCHYLKY.md` „Kolo k18“): Vitest 302 súborov / 3 186 testov, prahy pokrytia
100 % prešli; E2E celá sada desk-1440 452 / 6 / 0, lap-1024 201 / 257 / 0, mobil-390 266 / 192 / 0 (prešlo /
preskočené / zlyhalo); axe 17 behov, 0 porušení.

**Ostalo vedome:** frázu majú iba štarty s `RychlyStart.frazy` (07, 09, 10, 11, 12, 14, 18) – štarty 08 „Háčiky do
chodby a kúpeľne“, 13 a 17 „Obývačka a spálňa“, pri ktorých staršia zákazka dáva vetu R3, agent nespustí (frázy sú dáta
definície – doplní ich Admin v Správe alebo ďalšie kolo); dôvod iného konfigurátora „zatiaľ nie je dlažba ani obklad
stien“ ostáva so zápornou väzbou „nie je … ani …“ (zdrojové dlaždice prepojení sú dnes v jednotnom čísle); veta k17
„Koordinácia už má 4 hod.“ (aj R1 „Osádzanie okien už má 2 hod.“) ostáva – hodiny majú dnes dlaždice v jednotnom
čísle; pri 800 px s panelom má lišta tri riadky (stav, Rozpočet, Späť / Ďalej – B).

**Generálka nad kópiou dát firmy (koordinátor):** zákazka firmy má v 17 aj 14 iba pôvodné položky (36, 7) – „odober
klimatizáciu z obývačky“ odpovedalo „V rozpočte nie je: Klimatizácia.“, hoci ju rozpočtár v pôvodných položkách vidí.
Oprava: veta „V konfigurátore nie je: …“ a pri module s pôvodnými položkami ďalšia veta „Pôvodné položky (N) agent
nemení – upravíte ich v zozname Pôvodné položky.“ (`vetyPovodnych` v `lib/agent/upravy.ts`). Pôvodné položky agent
príkazom „odober / zmeň“ ďalej nemení (vedome – nemajú dlaždicu ani voľby).
