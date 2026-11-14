# Vzhľad B – profesionálny nástroj s bočným panelom (MacGuyver)

Stav k 14. 11. 2026. Zadávateľ k nasadenému Konceptu 3: „je to oveľa lepšie, ale dizajnovo je to hrozné, aj z pohľadu
UX / UI“. Z troch vizuálnych smerov tej istej obrazovky vybral **smer B**. Predloha: `docs/dizajn/koncept-3/smer-b.png`
(obrázok – pozri si ho ako prvé) a `docs/dizajn/koncept-3/smer-b.dc.html` (zdroj: presné farby, rozmery, texty).

Tento dokument je záväzné zadanie prekreslenia. **Postup zákazky (4 kroky), dáta, operácie, server a funkcie sa
nemenia** (`docs/KONCEPT-3.md` §1, §4 – §7 platia ďalej). Mení sa vzhľad, rám a spôsob výberu položiek. Kde sa tento
dokument bije s KONCEPT-3 §2 (vzhľad), §3 (rám) a §4.4 (karty položiek, jeden krok bez prehľadu sekcií), **platí tento**.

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
  `#E4E6EF`, oddeľovač riadkov `#EEF0F6`, rámik poľa `#D5D8E6`, rámik prázdneho zaškrtnutia `#B9BED3`; text `#101223`,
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
vybraná = rámik 2 px akcentom, plocha `#F5F5FF`, zaškrtnutie vpravo hore. Spodná lišta: „Vybrané: 3 konfigurátory“,
**Ďalej: Výmery**.

### 4.3 Krok 2 – Výmery
Otázka a polia v boxe (mriežka dvoch až troch stĺpcov, pole = číslo + jednotka v rámiku); „Viac výmer a úpravy“ ako
rozbalenie pod boxom; spodná lišta **Ďalej: Skladanie**.

### 4.4 Krok 3 – Skladanie (podľa predlohy)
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
