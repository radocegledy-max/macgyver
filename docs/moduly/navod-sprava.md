# Návod pre majiteľa a administrátora: nastavenie firmy

Všetko, z čoho rozpočtári skladajú ponuky, sa nastavuje v **Správe** (odkaz v hornej lište). Zapisuje iba Admin;
Rozpočtár vidí v Správe iba Položky a ceny, Dodávateľov a Jednotky a miestnosti (na čítanie), Čitateľ Správu nevidí.
Zmeny platia pre nové zákazky a pre výber v skladaní – zákazky, ktoré už sú, si svoje položky, ceny a texty nechajú.
Každú zmenu nájdete v **História zmien**. Návod pre rozpočtára je v `docs/moduly/navod.md`.

Menu Správy má tri skupiny (na mobile výber hore):
**Cenník** – Položky a ceny · Dodávatelia · Ceny a prirážky;
**Konfigurátory** – Konfigurátory · Jednotky a miestnosti;
**Firma** – Firma a ponuka · Používatelia · AI · História zmien.

Spoločné: dátumy (**Platí od**, **Od** / **Do**) píšete v tvare D. M. RRRR (stačí `1.3.2027`) alebo ich vyberiete
kalendárom; zlý dátum má hlášku priamo pri poli. Súbory (logo, import, obrázok) vyberiete tlačidlom alebo ich
pretiahnete na pole. Otázky „Naozaj zmazať?“ zavrie Esc bez zmeny.

## Cenník

### Položky a ceny
- Nad zoznamom jedno pole hľadania (názov, kód, výrobca), výber konfigurátora a **Viac filtrov** (sekcia, dodávateľ,
  aktívne / bez ceny / archív). Import a export sú v jednej ponuke vedľa **Nová položka**.
- **Nová položka**: **Názov položky**, **Konfigurátor**, **Sekcia** (= krok skladania), **MJ**, **Dodávateľ**, údaje
  (výrobca, rozmer, kód …), **Predvolené množstvo**, **Väzba na výmeru**, **Popis** (pomáha asistentovi AI, do ponuky
  nejde), **Interná poznámka** a voliteľne prvá cena (**Nákup / MJ** alebo cenník a rabat, **Platí od**).
- **Klik na položku** otvorí panel: platná cena a **Zmeniť cenu** (nová cena s dátumom platnosti – budúca začne platiť
  sama), **História cien**, kde sa položka používa (zákazky, zostavy), údaje, **Obrázok**, **Duplikovať**,
  **Archivovať** (skladanie ju už neponúkne, zákazky ju majú ďalej) a nepoužitú **Zmazať**.
- **Obrázok položky**: **Nahrať obrázok** (alebo pretiahnutie, alebo Ctrl + V). JPEG, PNG alebo WebP; veľkú fotku
  aplikácia zmenší. Obrázok vidí rozpočtár na karte v skladaní, do ponuky pre klienta (náhľad, PDF, Excel) nejde.
- **Hromadne**: začiarknite položky → zmena ceny o %, presun do sekcie, archivácia.
- **Import**: Excel (.xlsx) alebo CSV; náhľad ukáže nové, zmenené a chybné riadky a nových dodávateľov – nič sa
  neuloží, kým nekliknete **Použiť import**. **Stiahnuť vzor** dá prázdny súbor v správnom tvare. Najjednoduchšia
  úprava cien: export → úprava v Exceli → import.

### Dodávatelia
Názov, IČO, kontakt, e-mail, telefón, web, poznámka a predvolený rabat; ich položky v cenníku. Dodávateľa bez položiek
zmažete, s položkami ho deaktivujte (v novej položke sa neponúkne).

### Ceny a prirážky
**Spoločné prirážky a DPH** (predvolená a minimálna prirážka, sadzba DPH novej zákazky), **Prirážky konfigurátorov**
(predvolená a minimálna pre každý konfigurátor; prázdne = spoločná), **Stará cena** (upozorniť na cenu staršiu než
N mesiacov – v skladaní štítok „cena z D. M. RRRR“) a **Rabaty dodávateľov**.

## Konfigurátory

### Konfigurátory
Zoznam 18 konfigurátorov; vpravo iba výnimky („predvybraný v novej zákazke“, „skrytý“). Riadok otvorí nastavenie
konfigurátora v záložkách; v riadku nad nadpisom je **‹ Konfigurátory** a odkazy na predošlý a ďalší konfigurátor
(číslo a názov).

- **Položky a ceny** – cenník tohto konfigurátora (ten istý ako v Položkách a cenách).
- **Zostavy** – hotové sady položiek, ktoré rozpočtár pridá jedným tlačidlom (**Pridať celú zostavu**). **Nová
  zostava** → panel: **Názov zostavy**, **Krátky popis** (rozpočtár ho vidí v skladaní), aktívna, pridanie položky
  z cenníka; pri každej položke množstvo *ako v cenníku*, **Pevné množstvo** alebo *z výmery* (**Kód výmery**,
  **Koeficient** – 1 = položka sa na výmeru naviaže, 1,1 = rezerva 10 %), predvolene vybraná alebo voliteľná,
  **Skupina alternatív** (z rovnakej skupiny rozpočtár vyberá jednu). Zatvorenie s neuloženými zmenami sa opýta.
  Zákazky, do ktorých sa zostava už pridala, sa jej zmenou nemenia. Úvodné zostavy z nasadenia kola 3 (Maľovanie
  bytu, Pokládka podláh, Laminátová podlaha – materiál, WC závesné – komplet, Umývadlo s podomietkovou batériou,
  Vypínač – komplet) prejdite – množstvá a kódy výmer patrili vzorovému bytu.
- **Kroky** – sekcie konfigurátora = kroky skladania v tomto poradí (pridať, premenovať – premenuje aj sekciu položiek
  v cenníku –, poradie, deaktivovať). Existujúce zákazky sa nemenia.
- **Prirážka a zobrazenie** – predvolená a minimálna prirážka konfigurátora, **Predvybraný v novej zákazke** (nová
  prázdna zákazka ho bude mať v kroku 1 už vybraný; po nasadení Konceptu 3 nie je predvybraný žiadny), **Skrytý
  v kroku 1** (dlaždica sa neukáže; ak má zákazka v konfigurátore položky, ostane) a **Poradie v kroku 1** (posun
  v skupine).
- **Texty ponuky** – poznámky, termín a platobné podmienky (splátky so súčtom 100 %), ktoré dostane nová zákazka.
  Texty prevzaté zo vzorovej zákazky prečítajte a upravte – patrili konkrétnemu bytu.

### Jednotky a miestnosti
**Merné jednotky** a **Miestnosti** (napr. 1.05 Kúpeľňa – rozpočtár ich dostane na výber v poli Miestnosť): pridať,
upraviť, poradie, deaktivovať; nepoužitý záznam zmazať.

## Firma

### Firma a ponuka
- **Údaje firmy** do PDF ponuky: **Logo** (PNG, JPG alebo SVG), **Názov firmy**, **Adresa**, **IČO**, **DIČ**,
  **IČ DPH**. Kým niečo chýba, PDF má zástupný text (napr. [NÁZOV FIRMY]) a Kontrola pred odoslaním na Ponuke na to
  upozorní.
- **Texty ponuky**: úvod (nad položkami), záver (pod súčtami), **Platnosť ponuky** v dňoch. **Ukážka ponuky** stiahne
  PDF otvorenej zákazky.
- Už odoslané ponuky sa nezmenia – každá si pri odoslaní uložila údaje firmy, logo, texty a klienta.

### Používatelia
**Nový používateľ** → **Meno a priezvisko**, **E-mail**, **Rola** (Admin, Rozpočtár, Čitateľ). Dočasné heslo sa ukáže
iba raz – odovzdajte ho osobne; pri prvom prihlásení si ho používateľ zmení. Ponuka ⋯ pri používateľovi: **Zmeniť
rolu**, nové dočasné heslo, deaktivácia.

### AI
Vypnutie asistenta pre celú aplikáciu, **Kľúč Claude API** (zobrazí sa iba, či je nastavený), **Model**, denné limity
a **Spotreba**. Vypnutie pre jednu zákazku je v jej Údajoch.

### História zmien
Kto, kedy a čo zmenil (stará → nová hodnota) – zákazky aj Správa. Filtre **Zákazka**, **Kto**, **Druh zmeny**,
**Od** / **Do**.

## Ako overiť, že zmeny platia

1. **Nová zákazka** → krok 1: predvybrané sú iba konfigurátory s „Predvybraný v novej zákazke“, skrytá dlaždica chýba.
2. Krok 3: konfigurátor má nové kroky, ceny, obrázky a zostavy; Ponuka má predvolené texty, logo a údaje firmy.
3. **História zmien** → **Kto** = vy: každá zmena so starou a novou hodnotou.
