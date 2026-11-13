# Návod pre rozpočtára: ponuka od nuly

Krok za krokom od prázdnej zákazky po ponuku v PDF. Každá zmena sa hneď uloží („Všetky zmeny sú uložené.“).
**Späť** v lište konfigurátora (alebo Ctrl + Z, keď nepíšete do poľa) vráti vždy jeden krok. Návod pre majiteľa
a administrátora (cenník, ceny, texty ponuky) je v `docs/moduly/navod-sprava.md`.

## 1. Založte zákazku

1. Kliknite na **Nová zákazka** – v hornej navigácii, na Prehľade zákaziek alebo v hľadaní (Ctrl + K). Všetky tri
   otvoria ten istý formulár.
2. Nechajte zvolené **Prázdna** (konfigurátory s krokmi a prirážkami firmy, zatiaľ bez položiek). **Zo vzoru**
   skopíruje vzorovú zákazku, **Z Excelu** načíta rozpočet zo zošita. **S AI sprievodcom** otvorí sprievodcu: zadáte
   typ objektu, rozsah a plochu (pri type, rozsahu a štandarde stačí kliknúť na návrh) a AI navrhne konfigurátory,
   výmery a odhad sumy – plán pred založením skontrolujete. Zo sprievodcu sa vrátite tlačidlom **Späť na novú zákazku**.
3. Vyplňte **Názov zákazky**, **Klient** a **Adresa** (dajú sa doplniť aj neskôr) a kliknite na **Založiť
   zákazku**. Otvorí sa rozcestník tejto zákazky.

## 2. Vyberte konfigurátor

Rozcestník („Vyberte konfigurátor“) ukazuje 18 konfigurátorov v štyroch skupinách. Na dlaždici je, čo sa
v konfigurátore skladá, a stav: **Nič nevybrané** alebo **N položiek v ponuke**. Dlaždicu otvoríte kliknutím, číslom
na klávesnici (napr. 9) alebo cez hľadanie **Hľadať konfigurátor**. Späť na rozcestník vás vráti **Rozcestník** (Esc).

## 3. Skladajte z cenníka

Konfigurátor má vľavo **kroky** (napr. 01 Dlažba / Obklad, 02 Umývadlá / Batérie …), v strede položky cenníka firmy
a vpravo súhrn (predaj, náklad, zisk, prirážka). Na konci kroku vedie ďalej **Ďalej: 02 …**.

- **Pridať** pri položke ju dá do ponuky. Množstvo zmeníte tlačidlami **−** / **+** alebo ho napíšete do poľa
  (Enter). Množstvo 0 alebo **Odobrať** položku z ponuky vyradí.
- **Pridať ďalšiu** pridá tú istú položku ešte raz (napr. do inej miestnosti).
- **Hľadať v cenníku** hľadá v celom cenníku konfigurátora (názov, kód, výrobca), **Všetci dodávatelia** filtruje
  (dodávateľ vyradený v Správe je na konci s označením „(neaktívny)“).
- Keď administrátor medzitým zmení cenu v cenníku, konfigurátor ju ukáže po návrate na jeho kartu prehliadača – netreba
  obnovovať stránku. Položky, ktoré už v zákazke máte, si cenu nechajú (pri nich je „× stará cena“).
- **Podrobnosti** otvoria detail položky: režim ceny, **Výkres**, **Dodávateľ**, údaje (napr. **Miestnosť** – pole
  ponúkne miestnosti firmy), internú **Poznámku**, väzbu na výmeru, presun a odstránenie.
- Štítok **bez ceny** znamená, že cenník položku nemá ocenenú – cenu doplníte v Podrobnostiach (**Doplniť cenu**).
  Štítok **cena z D. M. RRRR** upozorňuje, že cena v cenníku je stará – overte ju u dodávateľa.

### Množstvo z výmery

Pri položkách v m², m a bm je tlačidlo **z výmery**: ponúkne výmery zákazky (napr. „Podlaha kúpeľne 6,20 m²“) a po
výbere sa množstvo berie z výmery (**↔ Podlaha kúpeľne**, krížik väzbu zruší).

Keď zákazka výmeru ešte nemá: kliknite na **Výmery zákazky** (alebo **Pridať výmeru** pod ponúknutými výmerami).
Otvorí sa stránka Výmery s formulárom **Nová výmera** – jednotka je už nastavená podľa položky (m² plocha, m alebo bm
dĺžka). Vyplňte **Názov** a **Hodnotu**, kliknite **Pridať výmeru** a potom **Späť do konfigurátora …** – vrátite sa
na tú istú položku a výmera je hneď na výber.

Rezervu na materiál (napr. 10 % na prerez) dajte do výmery: **Pridať výmeru** → **Odvodená** → výraz „pôvodná ×
1,1“. Keď sa pôvodná výmera zmení, rezerva sa prepočíta.

### Položka, ktorá v cenníku nie je

Dole v kroku je **Vlastná položka**. Napíšte názov – najprv sa hľadá v cenníku celej firmy. Keď nič nesedí, kliknite
**Pridať ako novú položku „…“**, skontrolujte **MJ** (predvolene ks), **Množstvo** a **Nákup / MJ (€)**. So
začiarknutým **Uložiť aj do cenníka** ju nabudúce nájdete v cenníku. **Pridať položku** ju dá do ponuky.

Položka z importu alebo od AI, ktorá v cenníku nie je, má tichý štítok **mimo cenníka** a akciu **Uložiť do cenníka**.

### Vypnutý konfigurátor

Ak má firma konfigurátor v nových zákazkách vypnutý, konfigurátor to povie pruhom „Konfigurátor je v tejto zákazke
vypnutý – jeho položky do ponuky pre klienta nepôjdu.“ Kliknite **Zapnúť do ponuky** (rovnako **Zapnúť** na dlaždici
rozcestníka).

### Poznámky, termín, splátky

Pod výberom sú karty **Poznámky**, **Termín** a **Platobné podmienky** – predvyplní ich firma, v zákazke ich môžete
zmeniť (**Pridať poznámku**, **Pridať splátku**, **Dohodou** / **Dátumy**). Klient ich dostane pod konfigurátorom.

## 4. Pripravte ponuku

**Ponuka pre klienta** (v súhrne konfigurátora alebo **Ponuka** v navigácii):

- **Čo ponuka obsahuje** – konfigurátory s položkami a ich predaj bez DPH. Odškrtnutý konfigurátor ostane v zákazke,
  klient ho nedostane. Konfigurátory bez položiek sú zbalené pod zoznamom („Bez položiek – do ponuky nepôjdu“).
- **Kontrola pred odoslaním** – položky bez ceny alebo bez množstva, prirážka pod minimom, chýbajúce meno alebo adresa
  klienta (v PDF by bolo [KLIENT] / [ADRESA]) a chýbajúce údaje firmy. **Doplniť** vás pošle priamo na miesto:
  do Nákup / MJ položky v konfigurátore, alebo do poľa klienta v hlavičke.
- **Hlavička ponuky** – klient, adresa, číslo ponuky (číslo zákazky / verzia), dátum a platnosť; **Upraviť klienta**.
  Pri odoslanej verzii ukazuje údaje z času odoslania; zmena klienta sa prejaví až v novej verzii.
- **Náhľad pre klienta** – presne to, čo klient dostane. **Stiahnuť ponuku (PDF)**, interný **Rozpočet (XLSX)**.

## 5. Odošlite a meňte vo verziách

- **Odoslať verziu N** → **Odoslať a uzamknúť**. Verzia sa uzamkne a ostane presne taká, akú dostal klient – položky
  a ceny aj údaje firmy, logo, úvod, záver, platnosť a meno a adresa klienta z času odoslania (PDF z **Vydané ponuky**
  sa nezmení, ani keď neskôr zmeníte firmu alebo klienta). Zákazka prejde do stavu **Odoslaná**. Pod nadpisom Ponuky je
  potom jeden pruh „Verzia N je odoslaná …“ s tlačidlom **Vytvoriť novú verziu**.
- Keď klient chce zmenu: **Vytvoriť novú verziu** (v pruhu na obrazovke Ponuka) alebo v **Zákazky** → **Detail** →
  **Nová verzia**. Zmeny robte v novej verzii (má už aktuálne údaje firmy a klienta), potom ju odošlite rovnako.
- **Porovnať** v detaile zákazky ukáže rozdiel verzií (súčty, konfigurátory, položky „Množstvo: 4 → 5“).
- **Posledné zmeny** v detaile hovoria, čo sa menilo („Pridané položky · „Dlažba““).

## Jemné doladenie v Tabuľke

Prepínač v lište konfigurátora **Konfigurátor · Tabuľka · Pre klienta**. Tabuľka je mriežka všetkých položiek po
sekciách – rýchle prepisovanie množstiev a cien klávesnicou, **Pridať položku**, správa sekcií (⋯ sekcie:
**Premenovať sekciu**, **Odstrániť sekciu**, **Pridať sekciu**) a ⋯ na konci riadku pre detail.

## Čo vidí klient

- **Vidí:** konfigurátory a ich kroky, názvy položiek, množstvo, mernú jednotku, predajnú cenu za jednotku a sumy,
  údaje položky (miestnosť, výrobca, materiál / popis, rozmer, kód produktu …), poznámky, termín a splátky, úvod
  a záver ponuky a údaje firmy.
- **Nevidí:** nákupné ceny, prirážky, zisk a maržu, dodávateľa, internú poznámku ani upozornenia.

Pozor: pole **Výrobca** klient vidí. Obchod, kde tovar kupujete, patrí do poľa **Dodávateľ**.
