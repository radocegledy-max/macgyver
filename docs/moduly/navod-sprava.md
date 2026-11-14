# Návod pre majiteľa a administrátora: nastavenie firmy

Všetko, z čoho rozpočtári skladajú ponuky, sa nastavuje v **Správe** – položka **Správa** v bočnom paneli vľavo
(na mobile v zásuvke, ktorú otvorí tlačidlo ponuky v hornej lište). Zapisuje iba Admin; Rozpočtár vidí v Správe iba
Položky a ceny, Dodávateľov a Jednotky a miestnosti (na čítanie), Čitateľ Správu nevidí. Zmeny platia pre nové
zákazky a pre výber v skladaní – zákazky, ktoré už sú, si svoje položky, ceny a texty nechajú. Každú zmenu nájdete
v **História zmien**. Návod pre rozpočtára je v `docs/moduly/navod.md`.

Keď ste v Správe, sú pod položkou **Správa** v bočnom paneli jej obrazovky v troch skupinách:
**Cenník** – Položky a ceny · Dodávatelia · Ceny a prirážky;
**Konfigurátory** – Konfigurátory · Jednotky a miestnosti;
**Firma** – Firma a ponuka · Používatelia · AI · História zmien.
Správa sa otvorí rovno na prvej obrazovke, ktorú vaša rola vidí (Položky a ceny).

Spoločné:
- Zoznamy sú tabuľky; kde riadok niečo otvára (položka cenníka, dodávateľ, konfigurátor), stačí kliknúť kamkoľvek
  do riadku.
- Formuláre sú v boxoch s tlačidlom **Uložiť …** dole; kým zmenu neuložíte, vedľa svieti „Neuložené zmeny“.
- Dátumy (**Platí od**, **Od** / **Do**) píšete v tvare D. M. RRRR (stačí `1.3.2027`) alebo ich vyberiete kalendárom;
  zlý dátum má hlášku priamo pri poli. Súbory (logo, import, obrázok) vyberiete tlačidlom alebo ich pretiahnete na
  pole. Otázky „Naozaj zmazať?“ zavrie Esc bez zmeny.

## Cenník

### Položky a ceny
- Nad tabuľkou je pole hľadania (názov, kód, výrobca), výber konfigurátora a sekcie a **Viac filtrov** (zobrazenie
  Aktívne / Bez ceny / Archív a dodávateľ); **Zrušiť filtre** ich vynuluje. Vpravo hore je **Pridať položku**
  a **Import a export**.
- Tabuľka je po konfigurátoroch a sekciách (riadok skupiny „konfigurátor · sekcia · počet“) so stĺpcami Položka, MJ,
  Nákup / MJ, Predaj / MJ, Dodávateľ a Platí od. Pod tabuľkou je počet („1–50 z 349 položiek“) a ďalšie strany.
- **Pridať položku** otvorí panel **Nová položka**: **Názov položky**, **Konfigurátor**, **Sekcia** (= záložka
  v skladaní), **MJ**, **Dodávateľ**, údaje (výrobca, rozmer, kód …), **Kód v cenníku**, **Predvolené množstvo**,
  **Väzba na výmeru**, **Popis** (pomáha asistentovi AI, do ponuky nejde), **Interná poznámka** a voliteľne prvá cena
  (**Nákup / MJ** alebo cenník a **Rabat**, **Platí od**). Uloží ju **Pridať do cenníka**; obrázok nahráte až potom.
- **Klik na riadok** otvorí panel položky: platná cena a **Zmeniť cenu** (nová cena s dátumom platnosti – budúca
  začne platiť sama), rozbalenie **História cien (N)** (pri každej cene dátum platnosti, nákup, cenník a rabat,
  predaj a pod nimi zdroj a autor), kde sa položka používa (zákazky, zostavy), údaje, **Obrázok**,
  **Duplikovať**, **Archivovať** (skladanie ju už neponúkne, zákazky ju majú ďalej) a nepoužitú **Zmazať**. Klik
  priamo na predajnú cenu v tabuľke otvorí panel rovno na novej cene; položka bez ceny má v tabuľke **+ Doplniť cenu**.
- **Obrázok položky**: **Nahrať obrázok** (alebo pretiahnutie, alebo Ctrl + V). JPEG, PNG alebo WebP; veľkú fotku
  aplikácia zmenší. Obrázok vidí rozpočtár v riadku položky v skladaní (klik ho zväčší), do ponuky pre klienta
  (náhľad, PDF, Excel) nejde.
- **Hromadne**: zaškrtnite položky (políčko vľavo v riadku, v hlavičke všetky na strane) → dole sa ukáže pás
  „Vybrané: N položiek“ s činmi **Zmeniť cenu o %**, **Presunúť do sekcie** a **Archivovať**; **Zrušiť výber** ho
  zavrie.
- **Import**: **Import a export** → **Importovať z Excelu alebo CSV…**. Náhľad ukáže nové, zmenené a chybné riadky
  a nových dodávateľov – nič sa neuloží, kým nekliknete **Použiť import**. **Stiahnuť vzor** dá prázdny súbor
  v správnom tvare. Najjednoduchšia úprava cien: export → úprava v Exceli → import.

### Dodávatelia
Tabuľka: Dodávateľ (pod ním IČO), Kontakt, Rabat, Položky v cenníku a Stav (na mobile iba Dodávateľ a Položky).
**Nový dodávateľ** otvorí panel (názov, IČO, kontakt, e-mail, telefón, web, poznámka, predvolený rabat) – uloží ho
**Pridať dodávateľa**. Klik na riadok otvorí panel dodávateľa s jeho položkami: **Uložiť zmeny**, **Deaktivovať**
(v novej položke sa neponúkne) a dodávateľa bez položiek **Zmazať**.

### Ceny a prirážky
**Spoločné prirážky a DPH** (predvolená a minimálna prirážka, sadzba DPH novej zákazky), **Prirážky konfigurátorov**
(predvolená a minimálna pre každý konfigurátor; prázdne = spoločná), **Rabaty dodávateľov** (za tlačidlom **Zobraziť
rabaty**) a **Stará cena** (upozorniť na cenu staršiu než N mesiacov – v skladaní štítok „cena z D. M. RRRR“).

## Konfigurátory

### Konfigurátory
Tabuľka 18 konfigurátorov: číslo, názov (so štítkom „skrytý v kroku 1“), skupina, počet položiek a zostáv,
prirážka a či je **Predvybraný v novej zákazke**. Klik na riadok otvorí nastavenie konfigurátora v záložkách; ⋯ pri
riadku skočí rovno na vybranú záložku. Nad nadpisom nastavenia je **‹ Konfigurátory** a odkazy na predošlý a ďalší
konfigurátor.

- **Položky a ceny** – cenník tohto konfigurátora (ten istý ako v Položkách a cenách).
- **Zostavy** – hotové sady položiek, ktoré rozpočtár pridá jedným tlačidlom (**Pridať zostavu**). Pod tabuľkou
  zostáv kliknite na **Nová zostava**, vyplňte **Názov zostavy** a **Krátky popis (nepovinný)** (rozpočtár ho vidí
  v skladaní) a kliknite na **Založiť zostavu**. Otvorí sa panel zostavy: aktívna, pridanie položky z cenníka; pri
  každej položke množstvo *ako v cenníku*, **Pevné množstvo** alebo *z výmery* (**Kód výmery**, **Koeficient** –
  1 = položka sa na výmeru naviaže, 1,1 = rezerva 10 %), predvolene vybraná alebo voliteľná, **Skupina alternatív**
  (z rovnakej skupiny rozpočtár vyberá jednu). Existujúcu zostavu otvorí **Upraviť**, poradie menia šípky hore /
  dole v riadku. Zatvorenie s neuloženými zmenami sa opýta. Zákazky, do ktorých sa zostava už pridala, sa jej zmenou
  nemenia. Úvodné zostavy z nasadenia kola 3 (Maľovanie bytu, Pokládka podláh, Laminátová podlaha – materiál, WC
  závesné – komplet, Umývadlo s podomietkovou batériou, Vypínač – komplet) prejdite – množstvá a kódy výmer patrili
  vzorovému bytu.
- **Kroky** – sekcie konfigurátora = záložky skladania v tomto poradí (pridať, premenovať – premenuje aj sekciu
  položiek v cenníku –, poradie, deaktivovať). Existujúce zákazky sa nemenia.
- **Prirážka a zobrazenie** – predvolená a minimálna prirážka konfigurátora, **Predvybraný v novej zákazke** (nová
  prázdna zákazka ho bude mať v kroku 1 už vybraný; po nasadení Konceptu 3 nie je predvybraný žiadny), **Skrytý
  v kroku 1** (dlaždica sa neukáže; ak má zákazka v konfigurátore položky, ostane) a **Poradie v kroku 1** (posun
  v skupine).
- **Texty ponuky** – poznámky, termín a platobné podmienky (splátky so súčtom 100 %), ktoré dostane nová zákazka.
  Texty prevzaté zo vzorovej zákazky prečítajte a upravte – patrili konkrétnemu bytu.

### Jednotky a miestnosti
Dve záložky: **Merné jednotky** a **Miestnosti** (napr. 1.05 Kúpeľňa – rozpočtár ich dostane na výber v poli
Miestnosť). Pridáte ich tlačidlom **Nová merná jednotka** / **Nová miestnosť**; ďalej upraviť, poradie (šípky hore /
dole v riadku), deaktivovať a nepoužitý záznam zmazať.

## Firma

### Firma a ponuka
- **Údaje firmy** do PDF ponuky: **Názov firmy**, **Adresa**, **IČO**, **DIČ**, **IČ DPH**; vedľa (na úzkej obrazovke
  pod nimi) **Logo** (PNG, JPG alebo SVG do 512 kB). Kým niečo chýba, PDF má zástupný text (napr. [NÁZOV FIRMY])
  a Kontrola pred odoslaním na Ponuke na to upozorní.
- **Texty ponuky**: **Úvod** (nad položkami), **Záver** (pod súčtami), **Platnosť ponuky** v dňoch. **Stiahnuť
  ukážkové PDF** (časť Ukážka ponuky) stiahne PDF naposledy otvorenej zákazky.
- Už odoslané ponuky sa nezmenia – každá si pri odoslaní uložila údaje firmy, logo, texty a klienta.

### Používatelia
**Nový používateľ** → **Meno a priezvisko**, **E-mail**, **Rola** (Admin, Rozpočtár, Čitateľ). Dočasné heslo sa ukáže
iba raz – odovzdajte ho osobne; pri prvom prihlásení si ho používateľ zmení. Ponuka ⋯ pri používateľovi: **Zmeniť
rolu**, **Resetovať heslo** (nové dočasné heslo), **Deaktivovať** / **Aktivovať**; pri vás **Moje heslo a účet**.

### AI
**Asistent AI** – vypnutie asistenta pre celú aplikáciu a denné limity na používateľa; **Pripojenie** – **Kľúč Claude
API** (zobrazí sa iba, či je nastavený) a **Model**; **Spotreba**. Vypnutie pre jednu zákazku je v jej Údajoch
(**Klient a adresa** → **Upraviť** → AI asistent pre túto zákazku).

### História zmien
Kto, kedy a čo zmenil (stará → nová hodnota) – zákazky aj Správa. Filtre **Zákazka**, **Kto** a **Druh zmeny**,
obdobie **Od** / **Do** pod **Viac filtrov**; staršie záznamy cez **Staršie** / **Novšie** pod tabuľkou.

## Ako overiť, že zmeny platia

1. **Nová zákazka** → krok 1: predvybrané sú iba konfigurátory s „Predvybraný v novej zákazke“, skrytá dlaždica chýba.
2. Krok 3: konfigurátor má nové sekcie (záložky), ceny, obrázky a zostavy; Ponuka má predvolené texty, logo a údaje
   firmy.
3. **História zmien** → **Kto** = vy: každá zmena so starou a novou hodnotou.
