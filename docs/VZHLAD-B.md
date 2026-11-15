# Vzhľad B – profesionálny nástroj s bočným panelom (MacGuyver)

Stav k 14. 11. 2026. Zadávateľ k nasadenému Konceptu 3: „je to oveľa lepšie, ale dizajnovo je to hrozné, aj z pohľadu
UX / UI“. Z troch vizuálnych smerov tej istej obrazovky vybral **smer B**. Predloha: `docs/dizajn/koncept-3/smer-b.png`
(obrázok – pozri si ho ako prvé) a `docs/dizajn/koncept-3/smer-b.dc.html` (zdroj: presné farby, rozmery, texty).

Tento dokument je záväzné zadanie prekreslenia. **Postup zákazky (4 kroky), dáta, operácie, server a funkcie sa
nemenia** (`docs/KONCEPT-3.md` §1, §4 – §7 platia ďalej). Mení sa vzhľad, rám a spôsob výberu položiek. Kde sa tento
dokument bije s KONCEPT-3 §2 (vzhľad), §3 (rám) a §4.4 (karty položiek, jeden krok bez prehľadu sekcií), **platí tento**.
Čo sa pri stavbe (kolo k5) rozhodlo inak alebo spresnilo, je v §6 – pri rozpore s §2 – §5 platí §6 (zodpovedá kódu).

## 1. Čo bolo zle (aby sa to nezopakovalo)

- Holá kostra: biele plochy, tenké sivé rámiky, žiadna hierarchia okrem veľkosti písma – pôsobí ako drôtený model.
- Textové položky ako **karty v mriežke** s prázdnym miestom a rôznou výškou – zle sa čítajú a porovnávajú.
- Päť vodorovných pásov nad sebou (lišta, pás krokov, tichý riadok, nadpis, spodná lišta) a úzky stĺpec.
- Nevidno celok: ktoré konfigurátory sú vybrané, koľko ktorý stojí, ktoré sekcie má konfigurátor.
- Množstvo sa mení iba tlačidlami − / + (pri m² nepoužiteľné).

## 2. Dizajnový systém B

- **Písmo:** Manrope (400, 500, 600, 700, 800), samohostované (`app/pisma`, `next/font/local`, licencia OFL priložená);
  Inter sa prestáva používať. Základ 14 px / 1,45. Nadpis obrazovky 30 px / 800, medzery −0,02 em; nadpis časti
  18 px / 800; štítok stĺpca a skupiny 11 px / 800, verzálky, medzery 0,06 em; čísla tabuľkové (`tabular-nums`).
- **Farby – obsah (svetlý režim):** pozadie `#F6F7FB`; plocha (box) `#FFFFFF`; hlavička tabuľky `#FAFAFD`; linka
  `#E4E6EF`, oddeľovač riadkov `#EEF0F6`, rámik poľa `#D5D8E6`, rámik prázdneho zaškrtnutia `#B9BED3` (v kóde
  `#858BA7` – §6); text `#101223`,
  druhý text `#5C6180`; **akcent** `#5B5BF0` (plné tlačidlo, zaškrtnutie, aktívna záložka), text na svetlej akcentovej
  ploche `#4338CA`, akcentová plocha `#EEF0FF`, vybraný riadok `#F5F5FF`; úspech `#15803D` / `#DCFCE7`; upozornenie
  `#92400E` / `#FEF3C7`; chyba `#B91C1C` / `#FEE2E2`.
- **Farby – bočný panel (v oboch režimoch tmavý):** pozadie `#0E1020`; text `#C9CCE0`; tichý text `#8389A8`; aktívna
  položka `#1C2040` s bielym textom; linka `#23264A`; akcent na tmavom `#A5B4FC`; kruh hotového kroku `#23264A`
  s fajkou `#A5B4FC`; kruh aktuálneho kroku `#5B5BF0` s bielym číslom; kruh budúceho kroku obrys `#3A3F63`.
- **Tmavý režim obsahu:** pozadie `#0B0D1A`, plocha `#14172B`, hlavička tabuľky `#181B33`, linky `#23264A`, text
  `#E8EAF6`, druhý text `#9BA1C2`, akcent `#7C7CFF` (text na ňom tmavý alebo biely podľa kontrastu), vybraný riadok
  `#1C2040`. Kontrast textu všade aspoň 4,5 : 1.
- **Tvary:** box = biela plocha s rámikom 1 px a polomerom 12 px, bez tieňa; tlačidlá a polia polomer 10 px;
  zaškrtnutie 22 px s polomerom 7 px; štítky 8 px; tieň iba pri dialógu, paneli a rozbaľovacej ponuke (mäkký).
- **Tlačidlá:** výška 44 px (hlavné v spodnej lište 48 px), písmo 14 px / 700. Hlavné = plný akcent s bielym textom
  (najviac jedno na obrazovke); vedľajšie = biele s rámikom; tiché = iba text; „+ Pridať“ v riadku = čiarkovaný rámik,
  text akcentom. Focus: obrys 2 px akcentom s odsadením 2 px.
- **Ikony:** doterajšia sada (čiara 2 px). Ilustrácie konfigurátorov ostávajú iba na dlaždiciach kroku 1.
- **Pohyb:** prechod farby a rámika do 150 ms, rozbalenie do 200 ms; pri `prefers-reduced-motion` nič.

## 3. Rám aplikácie

- **Bočný panel** (272 px, celá výška okna, lepkavý, tmavý) je jediná navigácia aplikácie. Horná lišta a pás krokov
  zanikajú.
  - Hore logo: štyri štvorčeky (tri biele, jeden `#7C7CFF`) a „macguyver“ (800). Vedie na Zákazky.
  - **Mimo zákazky** (Zákazky, Správa, účet): položky **Zákazky** a **Správa** (podľa roly); v Správe sú pod ňou jej
    obrazovky v troch skupinách (Cenník · Konfigurátory · Firma) – vlastné bočné menu Správy zaniká, je to tento panel.
  - **V zákazke:** tichý odkaz „‹ Zákazky“, štítok „ZÁKAZKA 2026-003“, názov zákazky (klik = údaje zákazky), pod tým
    štyri kroky zvisle – 1 Konfigurátory („3 vybrané“), 2 Výmery („7 vyplnených“), 3 Skladanie a pod ním **zapnuté
    konfigurátory** (číslo, názov, vpravo suma bez DPH alebo „—“; aktuálny zvýraznený), 4 Ponuka. Hotový krok má
    fajku, aktuálny plný kruh, budúci obrys. Dlhý zoznam konfigurátorov sa posúva vo vlastnom boxe.
  - Dole: „Zákazka spolu“, suma 28 px / 800, „bez DPH · N položiek“ (iba v zákazke) a používateľ (iniciály, meno) –
    ponuka účtu: Môj účet, Tmavý režim, Odhlásiť sa.
- **Obsah** vpravo od panela: okraj 24 px hore, 40 px po stranách, šírka do 1 200 px (zarovnaná vľavo).
  - Prvý riadok: vľavo tichý kontext (napr. „Skladanie · konfigurátor 1 z 3“), vpravo tlačidlá **Asistent** (s počtom),
    **Vrátiť zmenu**, **Hľadať** (iba v zákazke; mimo nej iba Hľadať).
  - Nadpis obrazovky (30 px / 800), prípadne jedna veta pod ním.
- **Spodná lišta** (lepkavá, biela, horná linka; iba v krokoch 1 – 3): vľavo stav („V tomto konfigurátore 2 položky ·
  479,02 €“), vpravo **Späť** (tiché) a hlavné tlačidlo (**Ďalej: Ostatné práce** – s názvom toho, čo nasleduje).
- **Mobil a úzke okno (pod 1 024 px):** bočný panel sa zmení na hornú lištu (logo, názov zákazky, tlačidlo ponuky,
  ktoré panel vysunie ako zásuvku cez celú výšku) a pod ňou tenký pás štyroch krokov (čísla, aktuálny s názvom).
  Spodná lišta ostáva. Nič nepreteká vodorovne.

## 4. Obrazovky

### 4.1 Zákazky
Nadpis „Zákazky“, vpravo hlavné **Nová zákazka**. Jeden box s tabuľkou: Zákazka (názov, pod ním číslo · klient),
Stav (štítok: rozpracovaná = akcentová plocha, odoslaná = upozornenie, schválená = úspech …), Suma bez DPH, Posledná
zmena, ⋯. Celý riadok otvára zákazku. Hľadanie a filter stavu nad tabuľkou (od 9 zákaziek). Dialóg Nová zákazka
v novom vzhľade.

### 4.2 Krok 1 – Konfigurátory
Nadpis-otázka a veta ako dnes. Dlaždice v skupinách: biely box 12 px, ilustrácia, názov, tichý počet položiek;
vybraná = rámik 2 px akcentom, plocha `#F5F5FF`, zaškrtnutie vpravo hore. Spodná lišta: „Vybrané: 3 konfigurátory“
(od dvoch vybraných s tichým „Zrušiť výber“), **Ďalej: Výmery**. Klik výber prepne hneď, bez otázky (§6).

### 4.3 Krok 2 – Výmery
Otázka a polia v boxe (mriežka dvoch až troch stĺpcov, pole = číslo + jednotka v rámiku); „Viac výmer a úpravy“ ako
rozbalenie pod boxom; spodná lišta **Ďalej: Skladanie**.

### 4.4 Krok 3 – Skladanie (podľa predlohy)

> **Poznámka (kolo k7, 15. 11. 2026):** konfigurátor s definíciou (dnes 01 Stavba – práca) nemá záložky sekcií ani
> tabuľku položiek – má **dynamický konfigurátor** podľa `docs/KONFIGURATOR-DYNAMICKY.md` §6 a schválenej ukážky
> (pás krokov ako `ZalozkyOdkazy`, dlaždice v boxoch 12 px, čipy `components/ui/Volba`, prepínače
> `components/ui/Prepinac`, rozpočet naživo vpravo od 1 280 px, inak dialóg-hárok). Rám, tokeny, spodná lišta
> s jediným hlavným tlačidlom a pravidlá pohybu platia (výnimka – tiché zvýraznenie zmeny do 700 ms – je v §6).
> Text nižšie platí pre konfigurátory bez definície.

- Nadpis = názov konfigurátora. Pod ním **záložky sekcií** (podčiarknutá aktívna, pri sekcii s položkami počet
  v akcentovom štítku, pri sekcii s nálezom bodka upozornenia); záložky sa posúvajú vodorovne. Sekcia je v adrese
  (`?krok=<n>` ostáva). Doterajší „prehľad krokov“ ako samostatný dialóg zaniká (sú to záložky a bočný panel);
  správa sekcií (pridať, premenovať, odstrániť) a „Upraviť v tabuľke“, „Uložiť výber ako zostavu“, „Zobraziť náklad
  a zisk“ sú v ponuke ⋯ vpravo v riadku záložiek.
- **Zostava** (ak má sekcia zostavu): box s ikonou, „Hotová zostava · <názov>“, popis, vedľajšie tlačidlo
  **Pridať zostavu** (otvára doterajší panel zostavy).
- **Tabuľka položiek** v boxe: hlavička (Položka, Cena / MJ, Množstvo, Spolu); riadok ≥ 64 px:
  - **zaškrtnutie** (cieľ 44 px): zaškrtnúť = pridať položku s predvoleným množstvom / väzbou; odškrtnúť = odobrať;
  - názov (15 px / 700) a tichý riadok údajov; ak má aspoň jedna položka sekcie obrázok, je pred názvom náhľad 40 px
    (klik = väčší náhľad), ostatné riadky majú prázdne miesto rovnakej šírky; štítky „mimo cenníka“, „bez ceny“;
  - cena / MJ vpravo;
  - množstvo: **pole na písanie** (číslo + jednotka v rámiku, slovenské čísla, Enter / Tab potvrdí, Esc vráti, šípky
    hore / dole ± 1) a pri väzbe štítok **„z výmery“** (klik = výber výmery / zrušenie väzby ako dnes); nevybraný
    riadok má namiesto poľa **„+ Pridať“**;
  - spolu vpravo (15 px / 800), pri nevybranej „—“; vybraný riadok má plochu `#F5F5FF`;
  - na konci vybraného riadku tiché tlačidlo **Upraviť** (ikona ceruzky s názvom pre čítačku) – doterajšie Podrobnosti.
  - Zapnuté „Zobraziť náklad a zisk“: pribudnú stĺpce Nákup / MJ a Zisk a v spodnej lište zisk a prirážka konfigurátora.
  - Pod tabuľkou v boxe tiché „+ Vlastná položka“ a „Hľadať v celom cenníku“.
  - Na mobile sa riadok zalomí: zaškrtnutie + názov, pod tým cena, množstvo a spolu v jednom riadku.
- **Spodná lišta:** „V tomto konfigurátore 2 položky · 479,02 €“ (+ tiché „2 bez ceny“ ako skok), Späť, **Ďalej:
  <názov ďalšej sekcie>** / **Ďalej: <ďalší konfigurátor>** / **Ďalej: Ponuka**.
- Tabuľkový pohľad (`?pohlad=tabulka`), Čitateľ, vypnutý konfigurátor, asistent (panel vpravo): to isté správanie,
  nový vzhľad.

### 4.5 Krok 4 – Ponuka
Nadpis, klient · adresa · číslo. Box s tabuľkou konfigurátorov (číslo, názov, položiek, [náklad, zisk, prirážka –
iba so zapnutým „Zobraziť náklad a zisk“], predaj bez DPH, Upraviť, ⋯) a pod ňou súčty (Spolu bez DPH, DPH, **Spolu
s DPH** 26 px / 800). Vpravo od tabuľky (od 1 280 px, inak pod ňou) úzky stĺpec: box **Kontrola pred odoslaním** a box
**Odoslanie** (Stiahnuť ponuku (PDF) – hlavné, Odoslať klientovi, Náhľad pre klienta, Excel). Texty ponuky ako
rozbalenie pod tabuľkou. Bez spodnej lišty.

### 4.6 Údaje zákazky, 4.7 Správa, 4.8 ostatné
Ten istý systém: nadpis, boxy, tabuľky s hlavičkou `#FAFAFD`, záložky ako v skladaní (nastavenie konfigurátora),
panely a dialógy s mäkkým tieňom. Správa nemá vlastné menu – je v bočnom paneli. Prihlásenie: vľavo tmavý panel
s logom a jednou vetou o systéme, vpravo formulár (na mobile iba formulár s logom). Paleta Ctrl K a panel asistenta
v tom istom vzhľade.

## 5. Čo sa nemení

Trasy a adresy, kroky zákazky a ich poradie, operácie a Vrátiť zmenu, ukladanie a konflikty, výmery a väzby, zostavy
(panel, počet, alternatívy), obrázky cenníka, vlastná položka, kontrola a odoslanie ponuky, snímka vydanej ponuky,
PDF a XLSX (vzhľad PDF sa nemení), AI, roly, R40 (klient nikdy nedostane interné údaje), prístupnosť WCAG 2.2 AA,
šírky 1440 / 1024 / 390 px, názov MacGuyver.

## 6. Rozhodnutia pri stavbe (kolo k5, 14. 11. 2026)

Čo sa oproti §2 – §5 urobilo inak, spresnilo alebo doplnilo. Overené v kóde vetvy `k5`; merania prístupnosti
a výkonu patria do `docs/ODCHYLKY.md`.

### Dizajnový systém a prvky
- **Písmo:** Manrope (`app/pisma`, `next/font/local`, `app/pisma/OFL-Manrope.txt`) je jediné písmo rozhrania; Inter
  zo `app/pisma` zmizol. PDF ponuky (vzhľad sa nemení, §5) má ďalej vlastné statické rezy Inter a Sora
  v `lib/export/pdf/pisma`.
- **Zaškrtnutie je natívny checkbox**, nie tlačidlo s `aria-pressed` ako v predlohe: výber položky je stav (vybraná /
  nevybraná), čítačka ho oznámi sama, prístupný názov (názov položky) sa pri prepnutí nemení a Medzera ho prepne.
  `components/ui/Zaskrtnutie` = checkbox bez viditeľného štítku v `label` 44 × 44 px. Vzhľad 22 px / polomer 7 px
  (plný akcent s fajkou, aj neurčitý stav) má **každý** `input[type="checkbox"]` v aplikácii z `app/globals.css`.
  Rámik prázdneho zaškrtnutia je token `zaskrtnutie` `#858BA7` (tmavý režim `#666C99`), nie `#B9BED3` – ten nemá
  proti bielej 3 : 1 (WCAG 1.4.11); `#B9BED3` ostal ako `ramik-2` (čiarkovaný rámik „+ Pridať“). Dlaždice kroku 1
  ostali prepínacie tlačidlá s `aria-pressed` (`components/ui/DlazdicaVyberu`).
- **Text na akcentovej ploche** (štítky, počet pri záložke, „z výmery“, „+ Pridať“, odkazy v tichých boxoch) je
  `accent-ink` `#4338CA` (tmavý režim `#C3C6FF`). `accent` `#5B5BF0` ako text iba na bielej a neutrálnych plochách
  (box, pozadie, hlavička tabuľky, vybraný riadok) – na akcentovej ploche `#EEF0FF` nemá 4,5 : 1. Páry text × plocha
  stráži `app/globals.test.ts`.
- **Škála Tailwindu je zhustená globálne** (`@theme` v `app/globals.css`): `text-base` 14 px / 1,45, `text-sm`
  13 px, `text-xs` 12 px, `rounded-xl` 10 px (tlačidlo, pole), `rounded-card` 12 px (box); aj `rounded-2xl`
  a `rounded-3xl` sú 12 px. Obrazovky preto nemenia triedy, menia sa hodnoty.
- **Box tabuľky má skutočný rámik** (`border border-line` – `TABULKA.box` v `components/ui/Tabulka.tsx`), nie vnútorný
  tieň `ramik`, ktorý prekrývala plocha hlavičky a vybraného riadku. Box je `relative`, aby texty pre čítačku
  (`sr-only`) v posúvanej tabuľke nerozširovali stránku na mobile. **Riadok tabuľky má najmenej 64 px** (`h-16` na
  bunke – `TABULKA.bunka`), **hlavička 36 px** (štítky 11 px / 800, odsadenie 10 px).
- **Pravidlo pätiek** (predloha ukazuje iba spodnú lištu): **tlačidlá vpravo, vedľajšie (Zrušiť, Späť) vľavo od
  hlavného, stav vľavo** – v pätke dialógu (`Dialog paticka`, `PATA_DIALOGU`, pre formulár v tele dialógu
  `PATA_DIALOGU_V_TELE`), vo formulári v boxe (`components/ui/PataFormulara` – „Neuložené zmeny“ vľavo, riadok stavu
  pod tlačidlami) aj v pätke zadania AI sprievodcu (tie isté triedy, priebeh a chyba vľavo pod tlačidlami). **Uložiť
  je hlavné tlačidlo iba pri neuložených zmenách**, inak vedľajšie – na obrazovke s viacerými formulármi nie sú dve
  hlavné tlačidlá naraz.
- **Nadpisy pod nadpisom obrazovky** sú triedy `components/ui/Nadpisy`: `NADPIS_CASTI` 18 px / 800 (časť obrazovky,
  nadpis dialógu a panela), `NADPIS_BLOKU` 15 px / 800 (blok vnútri časti alebo panela). Nadpis obrazovky
  (30 px / 800) kreslí `HlavickaObrazovky`.
- **Odkaz späť v prvom riadku obsahu** („‹ Zákazky“, „Späť na skladanie“, „Späť na ponuku“) je
  `components/ui/OdkazSpat` – ten istý vzhľad ako „‹ Zákazky“ v bočnom paneli (13 px / 600, cieľ 44 px).
- **Ponuka ⋯ (`components/ui/PonukaAkcii`) je `position: fixed`** pri tlačidle (prepočíta sa pri posune a zmene
  okna) – neoreže ju žiadny box ani posúvaná tabuľka; keď pod tlačidlom nie je miesto (spodok okna, spodná lišta),
  otvorí sa nahor.
- **Prepínač dvoch či troch možností** (`components/ui/Segmented`, variant `raised` – predvolený) má tichú dráhu
  `card-2` (v tmavom režime `card-3`, inak by aktívny segment na ploche dialógu splýval) a aktívny segment = biela plocha s rámikom (Spôsob založenia zákazky, Zadaná / Odvodená výmera, Režim ceny
  v Podrobnostiach položky, Termín Dohodou / Dátumy, Druh ceny v cenníku, Obdobie spotreby AI); plný akcent má iba
  hlavné tlačidlo. Variant `filter` (akcentová plocha, voliteľný počet) je pre filtre zoznamov (Zobraziť v cenníku).
- **Pole množstva v tabuľke položiek má jednu šírku 88 px** (`min-w-[5.5rem]`, predloha „72,80 m²“) – číslo vľavo,
  MJ vpravo.
- **Panel asistenta** (460 px pri pravom okraji) **od 1 280 px zúži obsah** o svoju šírku (`components/shell/Obsah.tsx`
  – tabuľka položiek prejde do zalomených riadkov, spodná lišta sa skráti); pod 1 280 px obsah prekrýva, pod 768 px
  je cez celé okno.
- **Zvýraznenie zmeny** (dynamický konfigurátor, rozhodnutie 7 v `docs/KONFIGURATOR-DYNAMICKY.md` §6.2) – výslovná
  výnimka z „prechod farby do 150 ms“: číslo alebo riadok, ktorého hodnota sa zmenila činom používateľa (suma výskytu,
  dlaždice, kroku a modulu, riadok rozpočtu naživo, rozpis miestností, riadok výskytu, z ktorého sa presunula
  miestnosť), okamžite dostane plochu tokenu `zvyraznenie` (`#DFE2FF`, tmavý režim `#2D3163`), ktorá **dozneje do
  700 ms**. Text, rozmer ani poloha sa nemenia. Nie pri prvom vykreslení, na poli, do ktorého sa práve píše, a pri
  `prefers-reduced-motion`. Pomocník `useZvyraznenie(kluc, hodnota)` v `components/modul/dynamicky/`.

### Rám
- **Prvý riadok obsahu kreslí `HlavickaObrazovky`** (rozloženie `HlavickaRamu` v `components/ram/RiadokRamu.tsx`) –
  obrazovka ho dostane bez vlastnej práce. Tichý kontext vľavo dá obrazovka, inak sa vezme z trasy (`kontextTrasy`
  v `components/ram/kroky.ts`): „Konfigurátory · krok 1 zo 4“, „Výmery · krok 2 zo 4“, „Skladanie · konfigurátor 1 z 3“,
  „Ponuka · krok 4 zo 4“, „Správa · Cenník“, „Účet“. Vlastný kontext majú napr. Údaje zákazky („‹ Zákazky“), Tabuľka
  („Späť na skladanie“), nastavenie konfigurátora („‹ Konfigurátory“ a susedné konfigurátory) a AI sprievodca.
  **Obrazovka bez kontextu (Zákazky)** prázdny prvý riadok nemá – Hľadať stojí v riadku nadpisu vľavo od „Nová zákazka“.
- **Nástroje prvého riadku:** Hľadať všade, Vrátiť zmenu iba na obrazovkách krokov 1 – 4 a **Asistent iba na
  obrazovke, ktorá ho prihlási** (`useAsistentVListe`) – dnes iba krok 3 (Skladanie aj Tabuľka). Vrátiť zmenu
  a Hľadať sú ikonové tlačidlá 44 px s prístupným názvom; Asistent má na mobile iba ikonu a počet.
- **Bočný panel:** stav kroku je podľa poradia – kroky pred aktuálnym majú fajku, aktuálny plný kruh, ďalšie obrys
  (či je krok naozaj hotový, sa nesleduje). „Skladanie“ vedie na prvý zapnutý konfigurátor (bez neho na krok 1).
  Tichý údaj majú kroky 1 a 2 („3 vybrané“, „7 vyplnených“ – zadané výmery s hodnotou inou než 0). Konfigurátory pod
  Skladaním sú na jednom riadku (číslo, názov skrátený bodkami, suma 12 px), aktuálny sa posunie do výhľadu. Údaje
  zákazky (`/zakazky/<id>`) nie sú obrazovka zákazky – panel ukazuje Zákazky a Správu. Obrazovky Správy (tri skupiny)
  sú pod „Správa“ iba v Správe. Ponuka účtu je na spodku panela vždy, aj v zákazke (KONCEPT-3 §7 „Účet v zákazke“
  tým neplatí).
- **Mobil a okno pod 1 024 px** (`components/ram/HornaListaMobil.tsx`): tmavá horná lišta – logo, v zákazke názov
  zákazky (odkaz na údaje zákazky) a ikonové tlačidlo „Ponuka“, ktoré vysunie obsah bočného panela ako zásuvku zľava
  (modálny `<dialog>` najviac 320 px; „Zavrieť ponuku“, Esc, klik vedľa; zavrie sa aj prechodom na inú obrazovku
  a rozšírením okna na 1 024 px). V zákazke je pod lištou tmavý pás štyroch krokov (kruhy spojené linkou, aktuálny
  s názvom). Asistent, Vrátiť zmenu a Hľadať ostávajú v prvom riadku obsahu.

### Krok 1 – Konfigurátory
- Mriežka dlaždíc: na mobile dve v riadku, od 768 px dlaždice aspoň 160 px (pri okne 1 440 px šesť v riadku).
- Bez výberu je hlavné tlačidlo „Ďalej: Výmery“ neaktívne a lišta povie prečo („Vyberte aspoň jeden konfigurátor“);
  pri prístupe iba na čítanie ostáva aktívne. Späť v lište je „Zákazky“.
- **Vypnutie bez potvrdenia** (kolo k6, po skúške zadávateľa so vzorom – 18 zapnutých konfigurátorov): klik na
  vybranú dlaždicu ju vypne hneď, aj keď má konfigurátor položky – položky ostanú v zákazke, opätovné zapnutie ich
  vráti do ponuky. Pri konfigurátore s položkami sa nad riadkom spodnej lišty ukáže nemodálny oznam „Konfigurátor
  Podlaha je vypnutý · 4 položky ostávajú uložené“ (1 položka ostáva uložená, 5 položiek ostáva uložených; slovo
  „Konfigurátor“ drží rod nezávisle od názvu) s **Vrátiť** (doterajší `RiadokStavu`, ako Archivovať na Zákazkách
  a Vypnúť z ponuky v Ponuke; Vrátiť zapne konfigurátor novou operáciou, focus späť na dlaždicu). Pri konfigurátore bez položiek je iba
  prepnutie. Oznam nahradí ďalšie prepnutie a zmizne, keď už nič z neho nie je vypnuté (Vrátiť zmenu, Ctrl Z);
  sám od seba nezmizne (čin s Vrátiť nemá časový limit).
- **Zrušiť výber:** od dvoch vybraných je za stavom v lište tiché „Zrušiť výber“ (podčiarknutý odkaz `ink-2`,
  `ODKAZ_STAVU` – ten istý ako „2 bez ceny“ v skladaní; mimo živej oblasti stavu). Vypne všetky zapnuté konfigurátory
  zákazky jednou dávkou bez otázky – **jeden krok histórie** (jedno Vrátiť zmenu vráti všetkých) – s oznamom „Výber
  zrušený · položky ostávajú uložené“ (bez položiek iba „Výber zrušený“) a Vrátiť; focus prejde na Vrátiť (odkaz
  zanikol), po Vrátiť späť na „Zrušiť výber“. Pri verzii iba na čítanie a role Čitateľ odkaz nie je. Na 390 px sa
  stav a odkaz môžu zalomiť pod seba.
- Spodná lišta má na to dve voliteľné časti (`components/ram/SpodnaLista`): `cinStavu` (tichý čin hneď za stavom)
  a `oznam` (`Hlasenie` nad riadkom lišty, `data-rz="oznam-listy"`, živá oblasť ostáva v DOM aj prázdna). S oznamom
  je lišta vyššia – `scroll-padding-bottom` v `app/globals.css` sa vtedy zväčší, aby focus Tabom neskončil pod ňou.

### Krok 2 – Výmery
- „Viac výmer a úpravy“ je rozbalenie (`?vsetky=1`) s tabuľkou v boxe: Názov · Kód · Hodnota · Výraz · Kde sa
  používa · ⋯ (Premenovať, Upraviť výraz, Odstrániť výmeru). Premenovanie („Premenovať výmeru“) a editor výrazu
  („Upraviť výraz“) sú v dialógu; „Pridať výmeru“ v pätke boxu otvorí formulár pod ním.
- Spodná lišta: „Výmery môžete doplniť aj neskôr“ a „Ďalej: Skladanie“; bez zapnutého konfigurátora „Najprv vyberte
  aspoň jeden konfigurátor“ a „Vybrať konfigurátory“. Veta stavu je v každej spodnej lište tichá (`ink-2`), tmavé sú
  iba zvýraznené čísla („**51 položiek** · **8 893,58 €**“, „**3 konfigurátory**“).

### Krok 3 – Skladanie
- Nadpis = názov konfigurátora (názov sekcie je v ňom iba pre čítačku). Záložka sekcie je odkaz `?krok=<n>` (funguje
  aj nová karta), bežný klik ju **prepne bez načítania stránky** (`history.pushState`), focus ostane na záložke
  a čítačka dostane „Sekcia Maliarske, 2 z 5.“; Ďalej a Späť v lište dajú focus nadpisu.
- **Zaškrtnutie focus nepresúva** (dá sa zaškrtávať rad za radom); **„+ Pridať“** pridá to isté a focus dá do poľa
  množstva novej položky. Odškrtnutie, množstvo 0 aj šípka dole pod 1 položku odoberú.
- **Tá istá položka cenníka viackrát v zákazke = viac riadkov** pod sebou (ďalšiu pridá „Pridať ďalšiu“
  v Podrobnostiach); prístupný názov riadku má miestnosť alebo poradie.
- **Prepísanie množstva naviazanej položky väzbu preruší:** pod názvom štítok „ručne prepísané“ a tlačidlo
  „vrátiť väzbu ↔ <výmera>“. Pod názvom sú iba stavy na vyriešenie (ručne prepísané, mimo súčtu / „započítať do
  súčtu“, „Doplniť cenu“), štítky „mimo cenníka“, „cena z D. M. RRRR“ a miestnosť; režim ceny je v Podrobnostiach.
- **Výber výmery sa otvára pod riadkom** (štítok „z výmery“ pri m², m a bm alebo pri väzbe): výmery zákazky so
  zhodnou jednotkou, „Zrušiť väzbu“, odkaz „Pridať výmeru“ / „Výmery zákazky“ s návratom na položku; celý sa posunie
  do výhľadu nad spodnú lištu, Esc ho zavrie.
- Mriežka riadku sa riadi **šírkou boxu** (container query), nie okna: pod 768 px sa riadok zalomí (zaškrtnutie,
  názov a Upraviť hore, cena, množstvo a spolu pod nimi; hlavička iba pre čítačku). **Stĺpce Nákup / MJ a Zisk** sú
  až od šírky boxu 1 024 px, v užšom boxe sú interné údaje tichým riadkom pod názvom („nákup … · prirážka … · zisk …“).
- **Viac zostáv = boxy „Hotová zostava · …“ pod sebou.** Zostava je v každej sekcii, kde má položku (prehľad krokov,
  ktorý ukazoval všetky, zanikol).
- **„Presunúť sekciu“ neexistuje** – položku presúva „Presunúť do sekcie“ v Podrobnostiach (Upraviť). **Súčet sekcie**
  (predaj, s internými údajmi aj náklad) je iba v tabuľkovom pohľade; záložka ukazuje iba počet vybraných položiek.
- **Ponuka ⋯ v riadku záložiek** (`components/modul/vyber/PonukaSkladania.tsx`, názov „Ďalšie akcie – <konfigurátor>“)
  v tomto poradí: Upraviť v tabuľke · Uložiť výber ako zostavu (iba keď má sekcia vybrané položky z cenníka) ·
  Zobraziť náklad a zisk (prepínač, „nákup a prirážka – vidíte iba vy, klient nie“) · Pridať sekciu · Premenovať
  sekciu · Odstrániť sekciu (prázdnu hneď, neprázdnu po potvrdení) · Nastavenia konfigurátora (iba Admin). Bez práva
  meniť (Čitateľ, odoslaná verzia) ostane Upraviť v tabuľke, Zobraziť náklad a zisk a pre Admina Nastavenia
  konfigurátora. „Pridať sekciu“ je aj v palete Ctrl K.
- Spodná lišta: popri „N bez ceny“ aj „N bez množstva“ (skok na prvú takú položku); so zapnutými internými údajmi od
  768 px druhý tichý riadok „zisk … · prirážka …“ (prirážka otvorí dialóg „Prirážka konfigurátora“).

### Krok 4 – Ponuka
- Stĺpec Kontrola / Odoslanie má **320 px a je vpravo od 1 280 px** (užšie pod tabuľkou, dva boxy vedľa seba od
  768 px). **So zapnutými internými údajmi ide vždy pod tabuľku** – tabuľka má celú šírku.
- Prepínač „Zobraziť náklad a zisk (vidíte iba vy, klient nie)“ je v pätke boxu tabuľky vľavo od súčtov; s ním
  pribudne „Zisk spolu“ s prirážkou a maržou. Vypnuté konfigurátory s položkami sú v tichom rozbalení „Vypnuté
  z ponuky (N)“ so „Zapnúť“.
- **Upraviť je iba ikona (ceruzka) v boxe užšom než 640 px** (container query – mobil a stĺpec vedľa Kontroly pri
  1 280 – 1 439 px); prístupný názov „Upraviť <konfigurátor>“.
- **Potvrdenie odoslania je v boxe Odoslanie** pri tlačidle („Odoslať verziu N klientovi a uzamknúť ju?“ –
  „Odoslať a uzamknúť“ / „Zrušiť“), nie v samostatnom okne. Excel (interný rozpočet) vidí iba Admin a Rozpočtár.
- **„Späť na skladanie“ je pod Textami ponuky**; pod všetkým tabuľka Vydané ponuky.
- Kontrola pred odoslaním je iba pri najnovšej neodoslanej verzii. Nález je celý riadok-tlačidlo s bodkou
  upozornenia a činom akcentom; **prístupný názov = čin a nález**, napr. „Doplniť – 01 Stavba – práca: 2 položky bez
  ceny“. Činy: Doplniť, Skontrolovať, Upraviť splátky, Zmeniť prirážku, Otvoriť, Doplniť v Správe (údaje firmy a logo,
  iba Admin – ostatným iba veta). **Pri 7 a viac nálezoch** je vidno prvých 5 a tiché „Zobraziť všetky (N)“ (focus
  potom na prvý doteraz skrytý nález) – úzky stĺpec vedľa krátkej tabuľky by bol inak niekoľkonásobne dlhší než ona.

### Údaje zákazky
- V prvom riadku „‹ Zákazky“, nadpis = názov zákazky, pod ním „číslo · stav“ a jediné hlavné „Otvoriť zákazku“.
- Boxy **Klient a adresa** (Upraviť → dialóg) a **Stav** (štítok, priebeh stavov ako zoznam, „Zmeniť stav“) vedľa seba
  od 1 024 px; tabuľka **Verzie** (Verzia · Stav · Zmena · Suma bez DPH · Otvoriť; „Vytvoriť novú verziu“, rozbalenie
  „Porovnať verzie“); tabuľka **Vydané ponuky** – číslo ponuky a PDF odoslanej verzie sú **iba v nej**, nie v tabuľke
  Verzie (tú istú tabuľku má aj Ponuka); rozbalenie „Posledné zmeny (N)“; box **Archivácia** („Archivovať zákazku“ /
  „Obnoviť zákazku“).

### Správa
- Časť stránky = **nadpis časti nad boxom** (18 px / 800) a tichá veta, pod nimi box; formulár v boxe má **pätku** cez
  celú šírku boxu (linka, Uložiť, „Neuložené zmeny“, riadok stavu). **Uložiť je hlavné tlačidlo iba pri neuložených
  zmenách** (`components/ui/PataFormulara` – Firma a ponuka, AI, Ceny a prirážky, Prirážka a zobrazenie, Texty
  ponuky a predvolené texty konfigurátora), inak vedľajšie.
- **Od 1 280 px úzky stĺpec vpravo (340 px):** Firma a ponuka (Logo, Ukážka ponuky), AI (Pripojenie), Môj účet
  (Prihlasovacie údaje), Prirážka a zobrazenie (Poradie v kroku 1), plán AI sprievodcu (Odhad sumy, Založenie zákazky).
- **Položky a ceny:** jedna tabuľka v boxe – stĺpce (zaškrtnutie iba Admin) Položka · MJ · Nákup / MJ · Predaj / MJ ·
  Dodávateľ · Platí od; **riadok skupiny** „konfigurátor · sekcia · počet“ ako podfarbený riadok; zaškrtnutie a názov
  sa pri vodorovnom posune držia vľavo; **pätka boxu** s rozsahom („1–50 z 349 položiek“) a stránkovaním; **hromadné
  činy v lepkavom boxe dole** („Vybrané: N položiek“, Zrušiť výber, Zmeniť cenu o %, Presunúť do sekcie, Archivovať /
  Obnoviť); **klik kamkoľvek do riadku** otvorí panel položky (klávesnica: tlačidlo s názvom). Hlavné „Pridať položku“,
  vedľajšie „Import a export“. V paneli položky je rozbalenie „História cien (N)“: záznam = dátum platnosti, nákup,
  cenník a rabat, predaj; **zdroj a autor ceny sú druhý riadok záznamu** cez celú šírku (tabuľka sa zmestí do panela
  432 px aj na mobil).
- **Dodávatelia:** stĺpce Dodávateľ (s IČO) · Kontakt · Rabat · Položky v cenníku · Stav; **pod 768 px iba dva
  stĺpce** (Dodávateľ, Položky) – kontakt a rabat sú v paneli. Celý riadok otvorí panel.
- **Ceny a prirážky v jednom stĺpci do 768 px** (formuláre aj tabuľky); rabaty dodávateľov za „Zobraziť rabaty“.
- **Jednotky a miestnosti ako záložky** Merné jednotky · Miestnosti; vybraná je v adrese (`?zalozka=miestnosti`).
- **Zoznam konfigurátorov** je tabuľka: Č. · Konfigurátor (s výnimkou „skrytý v kroku 1“) · Skupina (od 1 280 px) ·
  Položky · Zostavy · Prirážka · Predvybraný v novej zákazke (od 768 px, užšie pod názvom) · ⋯ so skokmi na záložky
  nastavenia (Položky a ceny, Zostavy, Kroky, Prirážka a zobrazenie, Texty ponuky). Celý riadok otvorí nastavenie.

### Paleta a chybové stránky
- **Paleta Ctrl K:** okno 640 px s mäkkým tieňom, výsledky v skupinách so štítkom 11 px / 800 (Zákazky, Kroky
  zákazky, Konfigurátory zákazky, Správa, Účet, Položky konfigurátorov), riadky 44 px; dole klávesové skratky
  (↑ ↓ výber · Enter otvoriť · Esc zavrieť · Ctrl K kedykoľvek), pod 768 px skryté.
- **Chyba aplikácie:** `app/(rozpocet)/error.tsx` v ráme (bočný panel a Hľadať ostanú), `app/error.tsx` mimo rámu
  (tmavý panel s logom – `components/shell/RamMimoAplikacie.tsx`); obsah `components/shell/ChybaAplikacie.tsx` –
  „Chyba aplikácie“, „Niečo sa pokazilo“, Skúsiť znova (hlavné), Na zákazky a kód chyby pre správcu (text chyby sa
  nezobrazuje).
- **Stránka 404** (`app/not-found.tsx`) má ten istý rám mimo aplikácie: „Chyba 404“, „Táto stránka neexistuje“,
  tichý box s „Na zákazky“.
