# Návod pre rozpočtára: ponuka od nuly

Krok za krokom od prázdnej zákazky po ponuku v PDF. Každá zmena sa hneď uloží („Všetky zmeny sú uložené.“).
**Späť** v lište konfigurátora (alebo Ctrl + Z, keď nepíšete do poľa) vráti vždy jeden krok. Otázky typu „Naozaj
odstrániť?“ (sekcia, odoslanie verzie, zmena stavu zákazky) zavriete bez zmeny klávesom Esc; kým sú otvorené, Tab
ostáva v nich. Dátumy píšete v tvare D. M. RRRR (stačí aj `1.3.2027`) alebo ich vyberiete kalendárom vedľa poľa.
Návod pre majiteľa a administrátora (cenník, ceny, zostavy, texty ponuky) je v `docs/moduly/navod-sprava.md`.

## 1. Založte zákazku

1. Kliknite na **Nová zákazka** – v hornej navigácii, na Prehľade zákaziek alebo v hľadaní (Ctrl + K). Všetky tri
   otvoria ten istý formulár.
2. Nechajte zvolené **Prázdna** (konfigurátory s krokmi a prirážkami firmy, zatiaľ bez položiek). **Zo vzoru**
   skopíruje vzorovú zákazku, **Z Excelu** načíta rozpočet zo zošita (súbor vyberiete tlačidlom **Vybrať súbor** alebo
   ho pretiahnete na pole). **S AI sprievodcom** otvorí sprievodcu: zadáte typ objektu, rozsah a plochu (pri type,
   rozsahu a štandarde stačí kliknúť na návrh) a AI navrhne konfigurátory, výmery a odhad sumy – plán pred založením
   skontrolujete. Rozsah **Kuchyňa** (plocha = plocha kuchyne) zapne konfigurátory kuchyne (stavebné práce, rozvody,
   obklad a dlažba, svietidlá, drez, linka, spotrebiče, réžia), **Podlahy a maľovanie** iba stavebné práce, podlahu
   a réžiu; kuchyňa či podlahy spolu s ďalšími prácami sa naplánujú ako čiastočná rekonštrukcia. Zo sprievodcu sa
   vrátite tlačidlom **Späť na novú zákazku**.
3. Vyplňte **Názov zákazky**, **Klient** a **Adresa** (dajú sa doplniť aj neskôr) a kliknite na **Založiť
   zákazku**. Otvorí sa rozcestník tejto zákazky.

## 2. Vyberte konfigurátor

Rozcestník („Vyberte konfigurátor“) ukazuje 18 konfigurátorov v štyroch skupinách. Na dlaždici je, čo sa
v konfigurátore skladá, a stav: **Nič nevybrané** alebo **N položiek v ponuke**. Dlaždicu otvoríte kliknutím, číslom
na klávesnici (napr. 9) alebo cez hľadanie **Hľadať konfigurátor**. Späť na rozcestník vás vráti **Rozcestník** (Esc).

## 3. Skladajte z cenníka

Konfigurátor má vľavo **kroky** (napr. 01 Dlažba / Obklad, 02 Umývadlá / Batérie …), v strede položky cenníka firmy
(nad nimi pás hotových **Zostáv**, ak ich firma pripravila) a vpravo súhrn (predaj, náklad, zisk, prirážka) – v nízkom
okne sa súhrn posúva vo vnútri. Na konci kroku vedie ďalej **Ďalej: 02 …**.

- **Pridať** pri položke ju dá do ponuky. Množstvo zmeníte tlačidlami **−** / **+** alebo ho napíšete do poľa
  (Enter). Množstvo 0 alebo **Odobrať** položku z ponuky vyradí.
- **Pridať ďalšiu** pridá tú istú položku ešte raz (napr. do inej miestnosti).
- **Hľadať v cenníku** hľadá v celom cenníku konfigurátora (názov, kód, výrobca), **Všetci dodávatelia** filtruje
  (dodávateľ vyradený v Správe je na konci s označením „(neaktívny)“).
- Keď administrátor medzitým zmení cenu v cenníku alebo zostavy, konfigurátor ich ukáže po návrate na jeho kartu
  prehliadača – netreba obnovovať stránku (otvorený panel zostavy ani rozpísané množstvo sa tým nezmenia). Položky,
  ktoré už v zákazke máte, si cenu nechajú (pri nich je „× stará cena“).
- **Podrobnosti** otvoria detail položky: režim ceny, **Výkres**, **Dodávateľ**, údaje (napr. **Miestnosť** – pole
  ponúkne miestnosti firmy), internú **Poznámku**, väzbu na výmeru, presun a odstránenie.
- Štítok **bez ceny** znamená, že cenník položku nemá ocenenú – cenu doplníte v Podrobnostiach (**Doplniť cenu**).
  Štítok **cena z D. M. RRRR** upozorňuje, že cena v cenníku je stará – overte ju u dodávateľa.
- **Obrázok položky:** ak majú položky kroku obrázok, je pri karte vľavo náhľad (položka bez obrázka má prázdny
  štvorec). Klik alebo Enter na náhľad ho zväčší, Esc alebo krížik ho zavrie. Obrázky nahráva administrátor v Správe;
  do ponuky pre klienta nejdú.

### Množstvo z výmery

Pri položkách v m², m a bm je tlačidlo **z výmery**: ponúkne výmery zákazky (napr. „Podlaha kúpeľne 6,20 m²“) a po
výbere sa množstvo berie z výmery (**↔ Podlaha kúpeľne**, krížik väzbu zruší).

Keď zákazka výmeru ešte nemá: kliknite na **Výmery zákazky** (alebo **Pridať výmeru** pod ponúknutými výmerami).
Otvorí sa stránka Výmery s formulárom **Nová výmera** – jednotka je už nastavená podľa položky (m² plocha, m alebo bm
dĺžka). Vyplňte **Názov** a **Hodnotu**, kliknite **Pridať výmeru** a potom **Späť do konfigurátora …** – vrátite sa
na tú istú položku a výmera je hneď na výber.

Rezervu na materiál (napr. 10 % na prerez) dajte do výmery: **Pridať výmeru** → **Odvodená** → výraz „pôvodná ×
1,1“. Keď sa pôvodná výmera zmení, rezerva sa prepočíta.

### Hotové zostavy (viac položiek naraz)

Zostava je hotová sada položiek z cenníka, ktorú pripravila firma – napr. **Maľovanie bytu** (zakrytie, penetrácia,
maľba) alebo **WC závesné – komplet** (modul, izolácia, tlačidlo, misa, sedátko). Namiesto piatich „Pridať“ ju pridáte
naraz a pred pridaním si vyberiete, čo z nej chcete.

**Kde ju nájdete:** nad položkami cenníka je pás **Zostavy** („Hotové sady položiek …“) so všetkými zostavami
konfigurátora – v každom kroku. Prvé sú zostavy, ktoré majú položku v otvorenom kroku („najprv tie pre tento krok“),
potom ostatné. Pri veľa zostavách vidíte na počítači prvé dva riadky a tlačidlo **Zobraziť všetky zostavy (N)**; na
mobile pás posúvate prstom do strany. Pri hľadaní v cenníku je pás skrytý. Konfigurátor, pre ktorý firma zostavy
nepripravila, pás nemá.

**Postup:**

1. Kliknite na kartu zostavy. Otvorí sa panel s jej položkami – zatiaľ sa nič nepridalo.
2. Ak zostava počíta množstvá z výmer, ktoré zákazka ešte nemá (napr. **Plocha stien**), panel hore ponúkne časť
   **Výmery zákazky**. Zadajte ich (napr. 72,8) – pridajú sa do zákazky spolu so zostavou. Ostatné výmery (aj odvodené)
   nastavíte cez **Doplniť výmery** na stránke Výmery; tlačidlom **Späť do konfigurátora …** sa vrátite do panela.
3. **Počet** (pri zostavách s kusovými položkami): napr. 5 pri „Vypínač – komplet“ vynásobí množstvá položiek
   s pevným množstvom alebo množstvom z cenníka – pri riadku je potom „1 ks × 5 zostáv“. Položky z výmery sa
   nenásobia (výmera je už za celú zákazku); panel to povie vetou pri poli.
4. Prejdite riadky:
   - **zaškrtnutie** rozhoduje, čo pôjde do ponuky; voliteľné položky sú predvolene nezaškrtnuté;
   - pri **Vyberte jednu: …** (napr. Typ vypínača) vyberiete jednu možnosť alebo **Žiadnu z nich**;
   - **množstvo** je predvyplnené (pevné zo zostavy, z cenníka alebo z výmery) a zmeníte ho tlačidlami − / + alebo
     napíšete. Pri väzbe na výmeru je čip **↔ Plocha stien 72,80 m²** – množstvo sa mení s výmerou, krížik väzbu zruší.
     Pri rezerve (napr. „Podlaha – laminát 30,24 m² × 1,1“) sa vloží vypočítané číslo, ktoré sa so zmenou výmery
     neprepočíta. Ručne zmenené množstvo vrátite tlačidlom **Podľa zostavy** (alebo **Naviazať na výmeru**);
   - riadok povie aj „bez ceny“ (cenu doplníte po pridaní v Podrobnostiach) a „**Už je v ponuke** – zaškrtnutím
     pribudne ďalší riadok“ (taká položka je predvolene nezaškrtnutá). Položku, ktorú firma v cenníku archivovala,
     zostava vynechá a hore to povie;
   - náhľad obrázka pri riadku (ak ho položky majú) zväčšíte klikom ako na karte.
5. Dole je živý súčet **Spolu predaj bez DPH**. Kliknite **Pridať do ponuky (N položiek)**. Položky sa zaradia do
   krokov podľa cenníka (chýbajúce kroky sa doplnia), konfigurátor otvorí krok, kde pribudli, a nad položkami povie
   „Pridaná zostava … – N položiek“. **Späť** (Ctrl + Z) vráti celú zostavu naraz, aj s výmerami zadanými v paneli.

Panel zavriete bez pridania krížikom alebo Esc (najprv sa zavrie zväčšený obrázok, ak je otvorený). Po pridaní sú to
bežné položky – meníte ich ako ostatné a v ponuke ani v PDF sa zostava nespomína.

**Uložiť výber ako zostavu** (dole v kroku, keď sú v ňom položky z cenníka): z vybraných položiek kroku – alebo celého
konfigurátora – vznikne nová zostava, ktorú nabudúce pridáte jedným výberom. Zadajte **Názov zostavy** (povinný)
a krátky popis a kliknite **Uložiť zostavu**; zostava je hneď v páse. Množstvá sa uložia ako pevné, položky naviazané na
výmeru ostanú „z výmery“, položky mimo cenníka sa vynechajú (panel to povie). Upraviť alebo zmazať zostavu môže
administrátor v Správe.

### Položka, ktorá v cenníku nie je

Dole v kroku je **Vlastná položka**. Napíšte názov – najprv sa hľadá v cenníku celej firmy (návrh s obrázkom má malý
náhľad). Keď nič nesedí, kliknite
**Pridať ako novú položku „…“**, skontrolujte **MJ** (predvolene ks), **Množstvo** a **Nákup / MJ (€)**. So
začiarknutým **Uložiť aj do cenníka** ju nabudúce nájdete v cenníku. **Pridať položku** ju dá do ponuky.

Položka z importu alebo od AI, ktorá v cenníku nie je, má tichý štítok **mimo cenníka** a akciu **Uložiť do cenníka**.

### Vypnutý konfigurátor

Ak má firma konfigurátor v nových zákazkách vypnutý, konfigurátor to povie pruhom „Konfigurátor je v tejto zákazke
vypnutý – jeho položky do ponuky pre klienta nepôjdu.“ Kliknite **Zapnúť do ponuky** (rovnako **Zapnúť** na dlaždici
rozcestníka).

### Poznámky, termín, splátky

Pod výberom sú karty **Poznámky**, **Termín** a **Platobné podmienky** – predvyplní ich firma, v zákazke ich môžete
zmeniť (**Pridať poznámku**, **Pridať splátku**, **Dohodou** / **Dátumy**). Pri **Dátumoch** napíšte Začiatok
a Ukončenie (D. M. RRRR) alebo ich vyberte kalendárom; Ukončenie nesmie byť pred Začiatkom. Klient ich dostane pod
konfigurátorom.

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
- **Nevidí:** nákupné ceny, prirážky, zisk a maržu, dodávateľa, internú poznámku, upozornenia, obrázky položiek
  (sú iba pre vás v konfigurátore) ani to, či položky prišli zo zostavy.

Pozor: pole **Výrobca** klient vidí. Obchod, kde tovar kupujete, patrí do poľa **Dodávateľ**.
