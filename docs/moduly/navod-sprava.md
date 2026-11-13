# Návod pre majiteľa a administrátora: nastavenie firmy

Všetko, z čoho rozpočtári skladajú ponuky, sa nastavuje v časti **Správa** (hlavná navigácia). Zapisuje iba Admin;
rozpočtár cenník, dodávateľov a číselníky iba číta, rola Len na čítanie Správu nevidí. Zmeny platia pre nové zákazky
a pre výber v konfigurátore – existujúce zákazky si svoje ceny a texty nechajú. Každú zmenu nájdete v **História zmien**.
Návod pre rozpočtára je v `docs/moduly/navod.md`.

Spoločné pre všetky obrazovky: dátumy (**Platí od**, **Od** / **Do**) píšete v tvare D. M. RRRR (stačí aj `1.3.2027`)
alebo ich vyberiete kalendárom; neplatný dátum má hlášku priamo pri poli. Súbory (logo, import, obrázok) vyberiete
tlačidlom alebo ich pretiahnete na pole. Otázky „Naozaj zmazať?“ sú okná, z ktorých Tab neodíde; Esc zruší iba otázku
(panel pod ňou ostane otvorený).

## Firma a ponuka

- **Údaje firmy do PDF ponuky:** logo (**Vybrať súbor** alebo pretiahnutie; PNG, JPG alebo SVG do 512 kB), **Názov
  firmy**, **Adresa**, **IČO**,
  **DIČ**, **IČ DPH** → **Uložiť údaje firmy**. Kým údaj chýba, PDF ukazuje zástupný text (napr. [NÁZOV FIRMY]) – žltý
  rámik hore vymenuje, čo chýba, a Kontrola pred odoslaním na obrazovke Ponuka na to upozorní. **Ukážkové PDF** stiahne
  ponuku otvorenej zákazky.
- **Texty ponuky:** **Úvod** (nad položkami), **Záver** (pod súčtami) a **Platnosť ponuky** v dňoch → **Uložiť texty
  ponuky**. Prázdny text sa do ponuky nevypíše.
- Zmena údajov firmy, loga a textov platí pre rozpracované a nové verzie. **Už odoslané ponuky sa nezmenia** – každá si
  pri odoslaní uložila údaje firmy, logo, texty, platnosť a klienta, takže jej PDF je stále presne to, čo klient
  dostal. (Výnimka: ponuky odoslané pred 13. 11. 2026 tieto údaje uložené nemajú a ukazujú aktuálne.)

## Ceny a prirážky

- **Prirážky:** **Predvolená prirážka** (dostane každý konfigurátor bez vlastnej) a **Minimálna prirážka** (pod ňou
  konfigurátor a Ponuka upozornia, nič nezmenia) → **Uložiť spoločné prirážky**.
- **Prirážky konfigurátorov:** v tabuľke predvolená a minimálna prirážka každého konfigurátora; ukladá sa hneď po
  opustení poľa alebo Enter. Prázdne pole = spoločná hodnota. **Nastaviť** otvorí nastavenia konfigurátora.
- **DPH:** sadzba pre nové zákazky → **Uložiť DPH**.
- **Platnosť cien:** **Upozorniť na cenu staršiu než … mesiacov** (prázdne = vypnuté) → **Uložiť platnosť cien**.
  Položky so staršou cenou majú v konfigurátore štítok „cena z D. M. RRRR“.
- **Rabaty dodávateľov:** predvolený rabat z cenníkovej ceny (ukladá sa po opustení poľa). Predvyplní sa pri novej cene
  „Cenník a rabat“ a pri importe riadku bez rabatu.

## Cenník

- **Filtre:** **Aktívne / Bez ceny / Archív**, **Konfigurátor**, **Sekcia**, **Dodávateľ**, hľadanie názvu, kódu,
  výrobcu. Čísla pri filtroch hovoria, koľko položiek zostane.
- **Pridať položku:** **Názov položky**, **Konfigurátor**, **Sekcia** (krok), **MJ**, **Dodávateľ**, údaje (výrobca,
  rozmer, kód produktu …), **Predvolené množstvo**, **Väzba na výmeru**, **Popis** (nepovinný voľný opis – pomáha
  asistentovi AI, do ponuky nejde), **Interná poznámka**; **Cena (nepovinné)**:
  **Nákup / MJ** alebo **Cenník a rabat** (rabat dodávateľa sa predvyplní), **Platí od** → **Pridať do cenníka**.
- **Klik na položku** otvorí panel: platná cena, **Nová cena** (s dátumom platnosti – budúca cena začne platiť sama)
  → **Uložiť cenu**, **História cien**, v ktorých zákazkách a **zostavách** je, údaje položky, **Duplikovať**,
  **Archivovať** (konfigurátor ju už neponúkne, zákazky ju majú ďalej, zostava ju pri použití vynechá). Položku, ktorú
  nemá žiadna zákazka ani zostava, môžete **Zmazať** (aj s históriou cien, po potvrdení); položku zo zostavy iba
  archivovať.
- **Obrázok položky:** v paneli položky časť **Obrázok** → **Nahrať obrázok** (alebo súbor pretiahnite na túto časť,
  alebo ho vložte klávesmi Ctrl + V). JPEG, PNG alebo WebP; veľkú fotku z mobilu aplikácia pred nahratím zmenší
  (dlhšia strana 1 200 px). SVG a iné súbory sa nahrať nedajú. **Vymeniť** dá nový obrázok, **Odstrániť obrázok** ho
  zruší (bez otázky – obrázok sa dá kedykoľvek nahrať znova). Jedna položka má jeden obrázok, kópia položky
  (**Duplikovať**) má ten istý. Obrázok vidí rozpočtár v konfigurátore (karta, panel zostavy, návrhy vlastnej položky)
  a v cenníku (40 px náhľad v zozname); do ponuky pre klienta (náhľad, PDF, Excel) nejde. Import ani export cenníka
  obrázky nemení. Novej položke nahráte obrázok po jej pridaní (**Pridať do cenníka** → panel).
- **Hromadne:** začiarknite položky (alebo všetky nadpisom stĺpca) → **Zmeniť cenu o %** (napr. 5 = zdraženie o 5 %,
  −3,5 = zlacnenie; **Platí od**, **Zdroj**) → **Zmeniť ceny**; ďalej **Presunúť do sekcie** a **Archivovať**. Položky
  bez ceny sa preskočia (hláška ich spočíta).
- **Import:** **Import** → **Vybrať súbor** (alebo súbor pretiahnite) Excel (.xlsx) alebo CSV. Náhľad ukáže nové
  položky s cenou, ako ju prečítal, zmenené
  (stará → nová), bez zmeny, chybné s dôvodom a **nových dodávateľov**, ktorých import založí. Nič sa neuloží, kým
  nekliknete **Použiť import**. Formát: hlavička so stĺpcom „Názov“, ďalej napr. Konfigurátor, Sekcia, MJ, Nákup / MJ,
  Cenníková cena, Rabat %, Platí od, Dodávateľ, Výrobca, Popis (podrobne `docs/KONCEPT-2.md`). **Stiahnuť vzor** dá
  prázdny súbor v správnom tvare s dvoma ukážkovými riadkami (prepíšte ich alebo zmažte). Najjednoduchšie pre úpravu
  cien: **Export** → upraviť v Exceli → **Import**.

## Konfigurátory

Zoznam 18 konfigurátorov (poradie dlaždíc na rozcestníku). **Nastaviť** (aj tichá skratka **Nastaviť** na dlaždici
rozcestníka) otvorí stránku jedného konfigurátora:

- **Základ:** **Popis na dlaždici** (čo sa v konfigurátore skladá, do 160 znakov), **Zapnutý v novej zákazke**,
  **Skrytý na rozcestníku** → **Uložiť základ**. Skrytá dlaždica, ktorá má v zákazke položky, ostane viditeľná so
  štítkom „skrytá v Správe“; vypnutý konfigurátor nejde do ponuky ani PDF, kým ho rozpočtár nezapne.
- **Ceny:** predvolená a minimálna prirážka konfigurátora → **Uložiť prirážky**.
- **Kroky (sekcie):** poradie šípkami, **Upraviť** (premenovanie premenuje aj sekciu položiek v cenníku,
  **Deaktivovať**, krok bez položiek **Zmazať**), **Nová sekcia** → **Pridať**.
- **Položky a ceny:** cenník tohto konfigurátora (rovnaký ako v Cenníku).
- **Zostavy:** hotové sady položiek cenníka tohto konfigurátora, ktoré rozpočtár pridá jedným výberom (popis práce
  rozpočtára je v jeho návode). Zoznam (názov, popis, počet položiek, aktívna) s poradím šípkami; **Nová zostava**
  (**Názov zostavy**, **Krátky popis**) → **Založiť zostavu** otvorí panel. V paneli:
  - **Názov zostavy**, **Krátky popis** (rozpočtár ho vidí na karte), **Aktívna** (neaktívnu konfigurátor neponúka);
  - **Pridať položku z cenníka** hľadaním (názov, kód, výrobca) → **Pridať**;
  - pri každej položke **Množstvo**: *Ako v cenníku* (predvolené množstvo a predvolená väzba položky – ako „Pridať“
    v konfigurátore), *Pevné množstvo* (napr. 1 ks; rozpočtár ho v paneli môže zmeniť a pole **Počet** ho násobí),
    *Z výmery zákazky* – **Kód výmery** (napr. `steny`; pole ponúkne výmery firmy) a **Koeficient** (prázdny alebo 1 =
    položka sa na výmeru naviaže a mení sa s ňou; napr. 1,1 = rezerva 10 % ako vypočítané číslo); výmeru, ktorú zákazka
    nemá, zadá rozpočtár priamo v paneli zostavy;
  - **Predvolene vybraná** (inak voliteľná – rozpočtár ju zaškrtne sám), **Skupina alternatív** (rovnaký text pri
    viacerých položkách = rozpočtár vyberie jednu, predvolená je prvá označená), šípky poradia a **Odobrať**;
  - **Uložiť zostavu**. **Duplikovať** a **Zmazať** sú v časti **Akcie** (zmazanie po potvrdení „Zmazať natrvalo“).
    Zatvorenie s neuloženými zmenami (krížik, Esc, klik vedľa) sa opýta: **Uložiť a zavrieť**, **Zahodiť zmeny** alebo
    **Pokračovať v úprave** – bez odpovede sa panel nezavrie.

  Zákazky, do ktorých sa zostava už pridala, sa jej zmenou ani zmazaním nezmenia (sú v nich bežné položky). Rozpočtár
  si môže v konfigurátore uložiť vlastný výber ako novú zostavu (**Uložiť výber ako zostavu**) – nájdete ju tu a môžete
  ju upraviť alebo zmazať. Otvorený konfigurátor ukáže zmenené zostavy po návrate na jeho kartu prehliadača.

  **Úvodné zostavy:** pri nasadení pribudlo 6 zostáv poskladaných z cenníka vzorovej zákazky. Prejdite ich (hlavne
  množstvá a kódy výmer – patrili vzorovému bytu) a upravte alebo zmažte; zmazaná či upravená úvodná zostava sa ďalším
  nasadením nevráti.

  | Konfigurátor | Zostava | Čo obsahuje | Čo si skontrolovať |
  |---|---|---|---|
  | 01 Stavba – práca | **Maľovanie bytu** | zakrývanie 1 ks; penetrácia stien (`steny`) a stropov (`stropy`); biela maľba (`malba_biela`); farebná stena (`malba_zelena`, voliteľná) | farbu a odtieň maľby, či zakrývanie účtujete kusom; výmery sa v novej zákazke zadávajú v paneli |
  | 01 Stavba – práca | **Pokládka podláh** | nivelizácia (`podlahy_spolu`), pokládka plávajúcej podlahy (`podlaha_laminat`), dlažba 60 × 60 a špárovanie (`dlazba`, voliteľné) | hrúbku nivelizácie a formát dlažby |
  | 05 Podlaha | **Laminátová podlaha – materiál** | laminát z výmery `podlaha_laminat` × 1,1 (rezerva 10 %), podložka a soklová lišta (ako v cenníku), prechodová lišta (voliteľná) | výrobok laminátu, rezervu a predvolené množstvá podložky a líšt v cenníku |
  | 09 Batérie / sanita / obklad … | **WC závesné – komplet** | modul podomietkový, súprava zvukovej izolácie, ovládacie tlačidlo, závesné WC, sedátko – po 1 ks | výrobky a ceny (vzorový byt) |
  | 09 Batérie / sanita / obklad … | **Umývadlo s podomietkovou batériou** | umývadlo na dosku, pileta, polsifón, podomietkový modul, kotviaca súprava, batéria – po 1 ks | či ponúkate umývadlo na dosku, alebo závesné |
  | 04 Elektroinštalácia | **Vypínač – komplet** | krabica, osadenie krabice, prístroj, kryt, rámček – po 1 ks; montáž podľa typu (skupina „Typ vypínača“: 1 a 5 / 6 / 6+6) | rozpočtár zadá počet vypínačov poľom **Počet**; skontrolujte, či montáž zodpovedá typu |
- **Predvolené texty novej zákazky:** **Poznámky** (**Pridať poznámku**), **Termín** a **Platobné podmienky**
  (**Pridať splátku**, súčet 100 %) → **Uložiť texty novej zákazky**. Texty prevzaté zo vzorovej zákazky pri
  naplnení (napr. „Nivelácia do hrúbky 3 mm.“) prečítajte a upravte – patrili konkrétnemu bytu.

## Číselníky

**Merné jednotky**, **Sekcie konfigurátorov** a **Miestnosti** (napr. 1.05 Kúpeľňa – rozpočtár ich dostane na výber
v poli Miestnosť). Pridanie na konci zoznamu (**Pridať**), **Upraviť** → **Uložiť**, **Deaktivovať** (neponúka sa,
existujúce položky a zákazky ju majú ďalej) a nepoužitý záznam **Zmazať**. Poradie šípkami.

## Dodávatelia

Názov, IČO, kontakt, e-mail, telefón, web, poznámka a predvolený rabat; zoznam ich položiek v cenníku. Dodávateľa bez
položiek zmažete, s položkami ho **Deaktivujte** (v novej položke sa neponúkne; vo filtri konfigurátora ostane na konci
s označením „(neaktívny)“, kým má položky v cenníku).

## Používatelia

**Pridať používateľa** → **Meno a priezvisko**, **E-mail**, **Rola** (Admin, Rozpočtár, Len na čítanie) → **Založiť
používateľa**. Dočasné heslo sa zobrazí iba raz (**Kopírovať**) – odovzdajte ho osobne a kliknite **Hotovo, heslo som
odovzdal**. Pri prvom prihlásení si ho používateľ zmení. **Upraviť** pri používateľovi: rola, reset hesla, deaktivácia.

## AI

Vypínač asistenta pre celú aplikáciu, denné limity a spotreba.

## História zmien

Kto, kedy a čo zmenil – stará → nová hodnota, s názvom položky, sekcie alebo výmery a číslom zákazky; aj zostavy
(založenie, úprava položiek, poradie, kópia, zmazanie) a obrázky cenníka (nahratie, výmena, odstránenie – bez dát
obrázka). Filtre: **Zákazka** (aj **Mimo zákaziek (Správa)**), **Kto**, **Druh zmeny** (napr. **Celý rozpočet**,
**Cenník**, **Nastavenia konfigurátorov**) a obdobie **Od** / **Do** (D. M. RRRR alebo kalendár).

## Ako overiť, že zmeny platia

1. Rozcestník: dlaždica má nový popis, skrytá dlaždica chýba (alebo je so štítkom, ak má položky).
2. **Nová zákazka** (Prázdna): konfigurátor má nové kroky, prirážku a ceny, nad cenníkom pás **Zostavy** s aktívnymi
   zostavami (karta zostavy ukáže položky s obrázkami a množstvami); pod výberom predvolené poznámky, termín
   a splátky; Ponuka a PDF majú logo, údaje firmy, úvod a záver (bez obrázkov položiek). Otvorený konfigurátor ukáže
   novú cenu z cenníka aj zmenené zostavy po návrate na jeho kartu prehliadača.
3. **História zmien** → **Kto** = vy: každá zmena so starou a novou hodnotou.
