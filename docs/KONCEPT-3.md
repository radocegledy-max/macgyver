# Koncept 3 – sprievodca krok za krokom (MacGuyver)

> **Poznámka (14. 11. 2026, kolo k5):** vzhľad (§2), rám (§3) a výber položiek v skladaní (§4.4) nahrádza
> `docs/VZHLAD-B.md` – tmavý bočný panel namiesto hornej lišty a pásu krokov, záložky sekcií a tabuľka položiek so
> zaškrtnutím namiesto kariet a prehľadu krokov, menu Správy v bočnom paneli. Postup zákazky (4 kroky), adresy, dáta,
> operácie a funkcie z tohto dokumentu platia ďalej. Miesta, ktoré už neplatia, sú nižšie označené odkazom na VZHLAD-B.

Stav k 13. 11. 2026 večer. Zadávateľ po nasadení tretieho kola: „je to veľmi dizajnovo aj funkčne chaotické“. Na otázku,
čo konkrétne, vybral: **priveľa vecí naraz, nejasný postup, nepokojný vzhľad** – a smer **Sprievodca krok za krokom**.
Klikateľný návrh schválil („áno, to je fajn“) s jednou opravou: **systém sa volá MacGuyver**, v logu nemá byť „rozpočet“.

Tento dokument je záväzné zadanie prestavby. Kde sa bije s `KONCEPT-2.md`, `ANALYZA.md`, pôvodným dizajnom
(`docs/dizajn/artboardy/`) alebo `ODCHYLKY.md`, **platí tento dokument**. Predloha vzhľadu, textov a postupu:
`docs/dizajn/koncept-3/navrh-sprievodca.dc.html` (jeden súbor: štýly v `<style>`, obrazovky v `<sc-if>`, logika v triede
`Component` – čítaj ho ako špecifikáciu, nie ako kód na skopírovanie).

Funkcie sa **nepridávajú ani neuberajú** – mení sa cesta, rozloženie a vzhľad. Dátový model, operácie (`lib/operacie`),
engine (`lib/kalkulacia`), obchod (`lib/store`), server actions Správy, exporty a AI ostávajú.

## 1. Zásady (podľa nich rozhoduj všetko, čo tu nie je napísané)

1. **Jedna vec na obrazovke.** Každá obrazovka má jednu otázku alebo jednu úlohu a jeden hlavný čin. Čo nie je k úlohe
   treba, je schované za jedným klikom (podrobnosti, interné údaje, tabuľka, asistent).
2. **Vždy je jasné, kde som a čo je ďalej.** Zákazka má štyri kroky a ich pás je stále hore (od Vzhľadu B v bočnom
   paneli, na mobile tenký pás pod hornou lištou – VZHLAD-B §3). Dole je vždy „Späť“ a jeden ďalší krok.
3. **Peniaze raz.** Na obrazovke je jedna suma, ktorá sa týka práve robenej veci (dole: suma konfigurátora), a hore
   malá suma zákazky (od Vzhľadu B „Zákazka spolu“ dole v bočnom paneli a sumy konfigurátorov pod krokom Skladanie). Žiadne karty s predajom / nákladom / ziskom / maržou / DPH naraz. Náklad, prirážka a zisk sú
   **interné údaje** – zobrazia sa až po zapnutí (voľba si pamätá prehliadač).
4. **Pokojný vzhľad.** Biele pozadie, jedno písmo, čierna a jedna modrá, tenké rámiky. Žiadne bodkované pozadie, tiene,
   farby skupín, veľké ozdobné nadpisy, plávajúce tlačidlá, nábehové animácie ani 3D maketa. (Farby, písmo a tvary
   nahrádza VZHLAD-B §2; zákaz farieb skupín, plávajúcich tlačidiel, animácií a 3D makety platí ďalej.)
5. **Vyberá sa, nepíše** (ostáva z Konceptu 2): položky z cenníka firmy, množstvá z výmer, zostavy jedným tlačidlom.

## 2. Vzhľad (nový dizajnový systém – nahrádza tokeny z prototypu)

> **Neplatí – nahrádza VZHLAD-B §2** (Manrope namiesto Interu, akcent `#5B5BF0`, plocha `#F6F7FB`, boxy s rámikom,
> tlačidlá 44 px, tmavý bočný panel). Text nižšie ostáva ako záznam Konceptu 3.

- **Písmo:** Inter (400, 500, 600, 700) na všetko; Sora sa prestáva používať. Základ 16 px / 1,5.
  Nadpis obrazovky 30 px / 700; nadpis časti 18 px / 700; pomocný text 14 px.
- **Farby (svetlý režim):** pozadie `#FFFFFF`; plocha `#F4F5F7` (tiché bloky), `#FAFAFB` (pás krokov); linka `#E5E7EB`,
  rámik poľa a sekundárneho tlačidla `#D9DCE3`; text `#12141C`, druhý text `#5B6272`; akcent `#3550E6` s plochou
  `#F3F5FF` (vybrané); úspech `#0B7A4C` / `#DFF5EA`; upozornenie `#6B4A00` / `#FFF6DD`; chyba `#C62828` / `#FDE8E8`.
  Tmavý režim ostáva (prepínač v ponuke účtu): tie isté úlohy farieb, kontrast aspoň 4,5 : 1.
  Farby skupín konfigurátorov (modrá / ružová / zelená / fialová) sa **nepoužívajú** – ilustrácie dlaždíc ostávajú.
- **Tvary:** polomer 12 px (tlačidlá, polia), 14 px (karty, dlaždice); karta = biela plocha s rámikom 1 px (`inset`
  tieňom, aby vybraný stav 2 px modrý neposunul rozloženie); žiadne vrhnuté tiene.
- **Tlačidlá:** výška 48 px (v hustých riadkoch 44 px); hlavné čierne s bielym textom (na obrazovke najviac jedno),
  vedľajšie biele s rámikom, tiché iba text. Focus: obrys 2 px akcentom s odsadením.
- **Pohyb:** žiadne nábehy, naklápanie ani pretáčanie čísel. Povolené: prechod farby / rámika do 150 ms a rozbalenie
  do 200 ms; pri `prefers-reduced-motion` nič.
- **Šírka obsahu:** jeden stĺpec, najviac 960 px (Správa a tabuľky najviac 1 200 px), okraj 24 px (mobil 16 px).

## 3. Rám aplikácie

> **Neplatí – nahrádza VZHLAD-B §3 a §6:** horná lišta a pás krokov zanikli; jediná navigácia je tmavý bočný panel
> (kroky, konfigurátory so sumou, Zákazka spolu, ponuka účtu – aj v zákazke), pod 1 024 px horná lišta so zásuvkou
> a pásom krokov. Vrátiť zmenu, Asistent a Hľadať sú v prvom riadku obsahu; hlavné tlačidlo spodnej lišty má názov
> toho, čo nasleduje („Ďalej: Výmery“). Text nižšie ostáva ako záznam Konceptu 3.

- **Horná lišta** (64 px, spodná linka): logo – štyri štvorčeky a slovo **macguyver** (vedie na Zákazky). Názov
  systému v titulkoch stránok a textoch: **MacGuyver**.
  - mimo zákazky: vpravo **Zákazky**, **Správa** (podľa roly) a ponuka účtu (meno → Môj účet, tmavý režim, Odhlásiť sa);
  - v zákazke: vedľa loga názov zákazky (klik = údaje zákazky), vpravo „Zákazka spolu **1 160,83 €**“ (bez DPH),
    tiché tlačidlá **Vrátiť zmenu** (Ctrl Z; doterajšie „Späť“ histórie – premenované, lebo „Späť“ je teraz krok dozadu),
    **Asistent** (s počtom upozornení; otvára doterajší panel) a **Hľadať** (Ctrl K).
  Pätička „Prihlásený: …“ sa ruší (je v ponuke účtu).
- **Pás krokov zákazky** (pod lištou, iba v zákazke): `1 Konfigurátory · 2 Výmery · 3 Skladanie · 4 Ponuka`; aktuálny
  krok čierny, hotové modré, dá sa naň kliknúť.
- **Spodná lišta** (lepkavá, iba v krokoch 1 – 3): vľavo **Späť**, v strede jeden riadok stavu (napr. „09 Batérie
  a sanita: 436,13 € · 5 položiek“), vpravo jedno hlavné tlačidlo (**Ďalej** / **Ďalší konfigurátor** / **Na ponuku**).

## 4. Obrazovky

### 4.1 Zákazky (`/zakazky`, domov po prihlásení)
Nadpis, **Nová zákazka**, zoznam riadkov: názov, pod ním číslo · klient · stav slovom, vpravo suma bez DPH a šípka
(od Vzhľadu B tabuľka v boxe so stĺpcami Zákazka · Stav · Suma bez DPH · Posledná zmena · ⋯ – VZHLAD-B §4.1).
Klik otvorí zákazku tam, kde pokračovať: zákazku s ocenenými položkami na **Ponuke** (prehľad, kontrola
s tým, čo chýba, Upraviť pri každom konfigurátore), prázdnu na kroku 1 (posledný krok sa nesleduje – rozhodnutie celku). Nad zoznamom jedno pole hľadania a výber
stavu (zobrazia sa, až keď je zákaziek viac než 8). Akcie riadku (Údaje a verzie, Zmeniť stav, Archivovať) v ponuke ⋯.
**Nová zákazka** = krátky dialóg: názov, klient, adresa (nepovinné) → krok 1. Ostatné spôsoby (zo vzoru, z Excelu,
s AI sprievodcom) sú pod tichým „Iný spôsob založenia“.

### 4.2 Krok 1 – Konfigurátory (`/`)
Otázka **„Čo sa bude v tejto zákazke robiť?“**, veta „Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr.“
Nová prázdna zákazka má **nič vybrané** (nastavenie Správy „Predvybraný v novej zákazke“, predvolene nie –
migrácia 0012). Dlaždice 18 konfigurátorov v štyroch tichých skupinách (ilustrácia 72 px, názov; vybraná = modrý rámik 2 px, plocha
`#F3F5FF`, fajka vpravo hore; pod názvom tichý počet „5 položiek“, ak nejaké má). Výber = zapnutie modulu v zákazke
(`zapnuty`); vypnutie je okamžité, bez otázky (položky ostanú, len nepôjdu do ponuky; pri module s položkami oznam
s **Vrátiť** – VZHLAD-B §6). Poradie a skrytie dlaždíc zo Správy platí. Spodná lišta: „Vybrané: 2 konfigurátory“,
od dvoch vybraných tiché **Zrušiť výber** (vypne všetky naraz, jeden krok Vrátiť zmenu), **Ďalej** (od Vzhľadu B
„Ďalej: Výmery“, bez výberu neaktívne; vzhľad dlaždíc – VZHLAD-B §4.2, §6).

### 4.3 Krok 2 – Výmery (`/vymery`)

> **Poznámka (kolo k7, 15. 11. 2026):** nad výmerami je box **Miestnosti** (názov, rozmery, dvere, okná; čipy zo
> šablóny Správy, písanie prepočíta hneď) – z nich počítajú plochy dynamické konfigurátory. Záväzne opisuje
> `docs/KONFIGURATOR-DYNAMICKY.md` §6.4 a §7.3; veta obrazovky: „Zadajte miestnosti – konfigurátory z nich vypočítajú
> plochy.“ Výmery nižšie platia ďalej pre konfigurátory bez definície.

Otázka **„Aké sú výmery bytu?“**, veta „Nepovinné. Množstvá sa z nich predvyplnia a doplniť ich môžete aj neskôr.“
Polia zadaných výmer zákazky (názov, jednotka, hodnota) v mriežke; prázdna zákazka ponúkne bežné výmery (tie, ktoré
používa cenník a zostavy – `bezneVymeryDb`). Odvodené bežné výmery (výraz vzoru – Podlahy spolu,
Maľba biela) pole nemajú: vzniknú samy ako odvodené, hneď ako je vyplnený prvý operand; chýbajúce operandy sa založia s hodnotou 0
(jedna dávka, jedno Vrátiť zmenu; logika obrazovky Výmery, nie engine). Všetky výmery,
naviazané položky a pridanie vlastnej výmery sú pod tichým „Viac výmer a úpravy“ (`?vsetky=1`; miestnosti zákazka
v rozhraní nemá). Návrat z konfigurátora („z výmery“) ostáva.

### 4.4 Krok 3 – Skladanie (`/modul/[kod]`, krok v adrese)

> **Poznámka (kolo k7, 15. 11. 2026):** konfigurátor s definíciou (dnes 01 Stavba – práca) sa skladá
> v **dynamickom konfigurátore** – miestnosti, rýchle štarty, pás krokov, dlaždice s výskytmi a voľbami, rozpočet
> naživo, „Pôvodné položky (N)“ pre riadky zo starého skladania. Záväzne opisuje `docs/KONFIGURATOR-DYNAMICKY.md`
> (§6, §8) a schválená ukážka `docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html`. Postup krokov
> (`?krok=<n>`, „Ďalej: <čo nasleduje>“) a Tabuľka platia aj preň; text nižšie platí pre konfigurátory bez definície.


> **Výber položiek nahrádza VZHLAD-B §4.4 a §6:** nadpis je názov konfigurátora, pod ním záložky sekcií (počet
> vybraných, bodka nálezu) s ponukou ⋯; tichý riadok s prehľadom krokov, nadpis-otázka a karty položiek zanikli –
> položky sú tabuľka so zaškrtnutím, poľom množstva, štítkom „z výmery“, „+ Pridať“ a ceruzkou Upraviť; zostava je box
> „Hotová zostava · …“ s „Pridať zostavu“; dole „Ďalej: <čo nasleduje>“. Postup (zapnuté konfigurátory v poradí,
> sekcie ako kroky, `?krok=<n>`), Podrobnosti, zostavy, vlastná položka, hľadanie v cenníku a Tabuľka platia ďalej.

Prechádza **zapnuté konfigurátory v poradí** a v každom **sekcie ako kroky** – vždy jeden na obrazovke:
- nad nadpisom tichý riadok „09 Batérie a sanita · krok 3 z 7 · konfigurátor 2 z 4“ (na mobile bez názvu
  konfigurátora: „09 · krok 3 zo 7 · konfigurátor 2 zo 4“) (klik naň otvorí zoznam krokov
  tohto konfigurátora a ostatných konfigurátorov – skok kamkoľvek);
- nadpis-otázka **„WC – čo pôjde do ponuky?“** (názov sekcie + „ – čo pôjde do ponuky?“);
- ak má krok zostavy: tichý blok „Hotová zostava: WC závesné – komplet“ s popisom a tlačidlom **Pridať celú zostavu**
  (otvorí doterajší panel zostavy s výberom, počtom a výmerami; viac zostáv = viac riadkov v bloku);
- **karty položiek cenníka** tejto sekcie v mriežke (od 260 px): obrázok alebo zástupná plocha, názov, tichý riadok
  údajov, cena / MJ, **Pridať**; vybraná karta má modrý rámik, stepper množstva (pri výmere čip „z výmery“), sumu
  riadku a tiché **Upraviť** (otvorí doterajšie Podrobnosti v dialógu: režim ceny, miestnosť, poznámka, väzba, presun,
  „Pridať ďalšiu“, odobratie). Položky zákazky mimo cenníka sú medzi kartami ako vybrané so štítkom „mimo cenníka“;
- pod kartami tiché **Hľadať v celom cenníku** (hľadanie naprieč sekciami konfigurátora) a **Vlastná položka**;
- prázdna sekcia cenníka: veta a (Admin) odkaz „Doplniť cenník“;
- interné údaje zapnuté: na karte pribudne nákup a prirážka, v spodnej lište zisk konfigurátora.
Spodná lišta: Späť (predošlý krok / konfigurátor / Výmery), stav „09 · 436,13 € · 5 položiek“ (iba číslo – názov je
v tichom riadku, stav sa nezalomí ani pri dlhom názve; interné údaje ako druhý tichý riadok od 768 px), Ďalej
(posledný krok konfigurátora „Ďalší konfigurátor“, úplne posledný „Na ponuku“).
**Tabuľka** (doterajšia mriežka riadkov) ostáva ako vedľajší pohľad konfigurátora v novom vzhľade – otvára sa z ponuky
⋯ pri konfigurátore („Upraviť v tabuľke“), nie je súčasťou postupu. Pohľad „Pre klienta“ v module sa ruší (náhľad je
iba v Ponuke).

### 4.5 Krok 4 – Ponuka (`/ponuka`; `/zhrnutie` sem presmeruje)
Nadpis **„Ponuka pre klienta“**, pod ním klient · adresa · číslo ponuky (tiché **Upraviť** otvorí údaje klienta).
Obsah platí; rozloženie (tabuľka v boxe, vpravo boxy Kontrola pred odoslaním a Odoslanie) je vo VZHLAD-B §4.5 a §6.
- zoznam: jeden riadok na konfigurátor s položkami – číslo, názov, počet položiek, predaj bez DPH, **Upraviť** (späť do
  jeho skladania) a ⋯ (vypnúť z ponuky, upraviť v tabuľke, PDF iba tohto konfigurátora); konfigurátory bez položiek sa
  nevypisujú; pod zoznamom Spolu bez DPH, DPH, **Spolu s DPH**;
- prepínač **„Zobraziť náklad a zisk (vidíte iba vy, klient nie)“** – pridá k riadkom náklad, zisk a prirážku
  konfigurátora (s možnosťou zmeniť ju) a súčet zisku; toto nahrádza Zhrnutie;
- **Texty ponuky** (zbalené): úvod a záver ponuky, poznámky, termín a platobné podmienky po konfigurátoroch
  (predvyplnené zo Správy) – doterajšie karty Poznámky / Termín / Platby z modulu;
- **Kontrola pred odoslaním** – jeden blok: buď zelené „Ponuka je pripravená“, alebo zoznam toho, čo chýba, každé
  s odkazom, ktorý to opraví (položky bez ceny / množstva → daný krok, údaje firmy → Správa, klient → údaje);
- činy: **Stiahnuť ponuku (PDF)** (hlavný), **Odoslať klientovi** (uzamkne verziu, potvrdenie), tiché Excel a
  **Náhľad pre klienta** (jediný náhľad v aplikácii); pod tým „Vydané ponuky“ (ak nejaké sú) a „Vytvoriť novú verziu“.

### 4.6 Údaje zákazky (`/zakazky/[id]`)
Klient, adresa, stav, verzie a ich porovnanie, vydané ponuky, archivácia – doterajší detail v novom vzhľade. Jediný
hlavný čin **Otvoriť zákazku** (s ocenenými položkami na Ponuku, inak krok 1). Odoslanie verzie je v Ponuke a v Zmeniť
stav (nie v zozname verzií).

### 4.7 Správa (`/sprava/...`)
Bežná administrácia v tom istom pokojnom vzhľade (šírka do 1 200 px). Bočné menu v troch skupinách:
**Cenník** (Položky a ceny, Dodávatelia, Ceny a prirážky) · **Konfigurátory** (Konfigurátory, Jednotky a miestnosti)
· **Firma** (Firma a ponuka, Používatelia, AI, História zmien). (Od Vzhľadu B nemá Správa vlastné menu – tie isté
skupiny sú pod „Správa“ v bočnom paneli aplikácie, VZHLAD-B §3. **Jednotky a miestnosti** sú záložky Merné jednotky ·
Miestnosti, vybraná v adrese `?zalozka=miestnosti`.) Stránka nastavení konfigurátora je rozdelená do
**záložiek**: Položky a ceny · Zostavy · Kroky · **Prirážka a zobrazenie** · Texty ponuky (namiesto jednej dlhej
stránky; `?zalozka=`). Popis na dlaždici sa nezobrazuje nikde (pole z formulára zmizlo, stĺpec v DB ostal).
V Správe nie je nikde názov ani suma zákazky.

### 4.8 Ostatné
Prihlásenie, zmena hesla, Môj účet, AI sprievodca (`/novy`), paleta Ctrl K, panel asistenta, dialógy a potvrdenia:
ten istý vzhľad a prvky. Rozcestník s 3D maketou, hero, dlaždice Zhrnutie / Ponuka a „Zhrnutie“ ako stránka zanikajú.

## 5. Čo sa ruší a čo ostáva

- **Ruší sa:** bodkované pozadie, farby skupín v rozhraní, Sora, tiene kariet, nábehové a naklápacie animácie, 3D maketa
  (`three`, `@react-three/*`), `animejs` ak po prestavbe nemá použitie, plávajúce tlačidlo asistenta, mini súčty v lište,
  pätička, hero konfigurátora so šiestimi číslami, tri pohľady modulu, stránka Zhrnutie, test zhody tokenov
  s prototypom (`app/globals.test.ts` – nahradiť testom nových tokenov).
- **Ostáva bez zmeny správania:** všetky operácie a Vrátiť zmenu / Znova, ukladanie a konflikty verzií, výmery a väzby,
  zostavy, obrázky cenníka, vlastná položka a uloženie do cenníka, AI asistent a sprievodca, kontrola verzií, vydaná
  ponuka ako presná kópia, PDF a XLSX (vzhľad PDF sa nemení), roly (Čitateľ prejde sprievodcu iba na čítanie – bez
  Pridať, stepperov a Ďalej mení iba obrazovku; od Vzhľadu B bez zaškrtnutí, „+ Pridať“ a poľa množstva), R40 (klient nikdy nedostane interné údaje), prístupnosť WCAG 2.2 AA,
  šírky 1440 / 1024 / 390 px.
- **Názov:** logo „macguyver“, titulky „… – MacGuyver“, texty „Nový rozpočet“ → „Nová zákazka“.

## 6. Poradie práce

1. **Základ** (jeden agent): tokeny a `components/ui` v novom vzhľade, rám (lišta, pás krokov, spodná lišta), logo
   a názov, Zákazky; po ňom sa celá aplikácia otvára v novom vzhľade bez rozbitých obrazoviek.
2. **Obrazovky** (súbežne): krok 1 a 2 + nová zákazka · krok 3 Skladanie · krok 4 Ponuka + údaje zákazky · Správa
   (menu, záložky) + účet a prihlásenie.
3. **Celok** (jeden agent): súhra, odstránenie mŕtveho kódu a závislostí, nová sada E2E pre novú cestu (staré testy
   starého rozhrania sa nahrádzajú, nie opravujú po jednom), prístupnosť, návody a dokumentácia, prechod očami
   používateľa oproti predlohe.

## 7. Rozhodnutia prestavby (vetvy a celok, 13. 11. 2026)

Čo sa oproti textu vyššie alebo zadaniu spravilo inak, a prečo:

- **Názvy:** kroky Konfigurátory · Výmery · Skladanie · Ponuka; „krok“ = sekcia konfigurátora v skladaní; „Vrátiť
  zmenu“ (história) vs. „Späť“ (krok dozadu); „Zobraziť náklad a zisk“ je jeden názov prepínača interných údajov
  v Ponuke aj v ⋯ skladania; „Upraviť v tabuľke“ v ⋯ skladania aj Ponuky; „Predvybraný v novej zákazke“ (Správa).
- **Adresy:** krok 1 `/`, krok 2 `/vymery` (`?vsetky=1`, návrat `?z=<kód>&polozka=…`), krok 3
  `/modul/<kód>?krok=<n>|posledny`, `?pohlad=tabulka`, krok 4 `/ponuka` (`?nahlad=1` náhľad pre klienta; `/zhrnutie`
  trvalo presmeruje), Údaje zákazky `/zakazky/<id>`, otvorenie `/zakazky/<id>/otvorit?ciel=ponuka|vymery`, nastavenie
  konfigurátora `/sprava/konfiguratory/<kód>?zalozka=…`; neznáma adresa má vlastnú stránku 404 v novom vzhľade.
- **Interné údaje:** jedna voľba pre celú aplikáciu – `lib/interne-udaje.ts`, kľúč `localStorage`
  `macguyver.interne-udaje` („1“ / „0“), zmena sa prejaví vo všetkých kartách; klient ich nedostane nikdy (server).
- **Nová prázdna zákazka = nič vybrané** (migrácia 0012): predvolená hodnota nastavenia je nie, chýbajúci riadok nie,
  naplnenie Správy nie; existujúce zákazky sa nemenia. Plán AI sprievodcu sa na predvýber neviaže (konfigurátory
  vyberá podľa zadania). Zákazka zo vzoru a z Excelu má konfigurátory podľa obsahu.
- **Zostavy v kroku:** krok ukáže iba zostavy s jeho položkou (aj v prázdnom konfigurátore); všetky zostavy
  konfigurátora sú v prehľade krokov. (Prehľad krokov od Vzhľadu B zanikol – zostava je v každej sekcii, kde má
  položku; VZHLAD-B §6.)
- **Otvorenie zákazky:** zákazka s ocenenými položkami sa otvorí na Ponuke, prázdna na kroku 1 (posledný krok sa
  nesleduje – Ponuka ukáže, čo chýba, a vedie späť do skladania).
- **Účet v zákazke:** horná lišta v zákazke ponuku účtu nemá (ako predloha) – Môj účet, tmavý režim a odhlásenie sú
  cez logo (Zákazky) alebo Hľadať (Ctrl K). (Neplatí od Vzhľadu B: ponuka účtu je na spodku bočného panela vždy, aj
  v zákazke.)
- **Ponuka ⋯** má všade prístupný názov „Ďalšie akcie – <čoho>“ (zákazka, konfigurátor, sekcia, výmera, používateľ).
- **AI sprievodca:** nezadané kúpeľne a WC (0 a 0) pri byte či dome v kompletnej alebo čiastočnej rekonštrukcii = 1
  kúpeľňa s WC ako vzor (ako izby: 0 = odhad z plochy).
- **Klávesnica:** po prechode na inú obrazovku dostane focus nadpis obrazovky (`components/ram/FocusPoPrechode.tsx`),
  ak ho obrazovka nepresunula sama; skladanie dáva focus nadpisu kroku pri každom kroku. (Vzhľad B: Ďalej a Späť
  v lište dajú focus nadpisu, klik na záložku sekcie ho nechá na záložke.)
- **Rozpočtár v Správe** vidí iba Položky a ceny, Dodávateľov a Jednotky a miestnosti (na čítanie); Môj účet už
  neopakuje odkaz na Správu.
- **Mŕtve po prestavbe zmazané:** rozcestník, maketa 3D, hlavička a súčty modulu, pohľad Pre klienta v module (aj server
  action `nahladModuluPreKlienta`), Zhrnutie, ikona 19, aliasy tlačidiel a farby skupín v CSS (tokeny skupín ostali iba
  pre PDF).
