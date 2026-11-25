# Návod pre majiteľa a administrátora: nastavenie firmy

Všetko, z čoho rozpočtári skladajú ponuky, sa nastavuje v **Správe** – položka **Správa** v bočnom paneli vľavo
(na mobile v zásuvke, ktorú otvorí tlačidlo ponuky v hornej lište). Zapisuje iba Admin; Rozpočtár vidí v Správe iba
Položky a ceny, Dodávateľov a Jednotky a miestnosti (na čítanie), Čitateľ Správu nevidí. Zmeny platia pre nové
zákazky a pre výber v skladaní – zákazky, ktoré už sú, si svoje položky, ceny a texty nechajú. Každú zmenu nájdete
v **História zmien**. Návod pre rozpočtára je v `docs/moduly/navod.md`.

Keď ste v Správe, sú pod položkou **Správa** v bočnom paneli jej obrazovky v troch skupinách:
**Cenník** – Položky a ceny · Dodávatelia · Ceny a prirážky;
**Konfigurátory** – Konfigurátory · Jednotky a miestnosti;
**Firma** – Firmy a ponuka · Používatelia · AI · História zmien.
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
Hľadanie nájde dodávateľa aj podľa IČO, DIČ a IČ DPH.
**Nový dodávateľ** otvorí panel (názov, IČO, DIČ, IČ DPH, adresa, kontakt, e-mail, telefón, web, poznámka, predvolený
rabat) – uloží ho **Pridať dodávateľa**. Klik na riadok otvorí panel dodávateľa s jeho položkami: **Uložiť zmeny**,
**Deaktivovať** (v novej položke sa neponúkne) a dodávateľa bez položiek **Zmazať**.

**Overiť vo VIES** (pri poli IČ DPH): aplikácia sa spýta registra EÚ (VIES, zadarmo) a pod poľom ukáže jeden riadok:
- „**Platné IČ DPH** · NÁZOV, adresa · overené 24. 11. 2026“ a čin **Použiť názov a adresu** – prázdne polia Názov
  a Adresa vyplní hneď; keď sú vyplnené inak, ukáže, čo sa prepíše, a zmení ich až **Prepísať** (**Nechať** = bez
  zmeny). Niektoré krajiny (napr. Nemecko) názov a adresu neposkytujú – vtedy je iba „Platné IČ DPH“;
- „**IČ DPH nie je vo VIES platné**“ – upozornenie, uložiť sa dá;
- „**VIES práve neodpovedá, skúste to o chvíľu.**“ – služba alebo krajina je chvíľu nedostupná (to neznamená
  neplatné, nič sa neuloží);
- zlý tvar čísla (napr. málo číslic) – hláška hneď, do VIES sa nič neposiela.
IČ DPH píšte s kódom krajiny (SK2012345678); medzery a malé písmená nevadia, samých 10 číslic sa berie ako slovenské.
Výsledok sa uloží s dodávateľom (**Pridať dodávateľa** / **Uložiť zmeny**) – po otvorení je pri IČ DPH znova vidieť,
kedy bolo overené. Zmena IČ DPH overenie zruší. Overiť sa dá najviac 10 čísel za minútu. Rozpočtár vidí DIČ, IČ DPH
so stavom overenia a adresu iba na čítanie.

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
- **Dlaždice a voľby** (iba 01 Stavba – práca, iba administrátor) – ako sa konfigurátor skladá v zákazke. Hore je
  „Naposledy zmenené … (revízia N)“ a koľko zákaziek túto podobu používa. Pod tým kroky (Búranie, Murovanie
  a omietky …) s kartami dlaždíc, ktoré vyzerajú ako v zákazke (cena na čítanie, štítok **príklad** pri cene
  z ukážky, ktorú treba overiť).
  - **Upraviť krok** – názov, otázka („Čo sa bude búrať a odstraňovať?“), sekcia rozpočtu, „Vlastná práca“, detaily
    kroku a odporúčania („keď je vybraná X a nie je Y“ → text a dlaždica).
  - Klik na kartu otvorí **panel dlaždice** so záložkami **Základ** (názov, ikona, jednotka, krok, odkiaľ množstvo –
    kusy, miestnosti, rozmer, ručne … –, predvolené miestnosti podľa značiek, opakovanie, skupina miestností, návrh
    množstva), **Názov** (šablóna názvu riadku s náhľadom), **Parametre** (voľby – názov, krátky text, rozmer, príplatok
    %, výška; pri každej cenovej voľbe položka cenníka s cenou na čítanie a **Upraviť v cenníku**, **Nová položka
    cenníka**; cenové pásma „do 60 cm → položka“), **Súčasti** a **Odpočty**. Hore je náhľad „Takto ju uvidí
    rozpočtár“ a názov riadku v rozpočte. **Uložiť dlaždicu** v päte panela.
  - **⋯ pri karte:** Upraviť, Parametre a voľby, Posunúť vyššie / nižšie, **Skryť v nových zákazkách** (karta dostane
    štítok „skrytá“; nová zákazka ju neponúkne v kroku, rýchlom štarte, odporúčaní ani v hľadaní, zákazka, ktorá ju má
    zapnutú, si ju nechá; **Zobraziť v zákazkách** ju vráti) a **Odstrániť** (dlaždicu, na ktorú odkazuje rýchly štart
    alebo odporúčanie, nepustí a povie odkiaľ). Každá zmena sa uloží hneď a oznam má **Vrátiť**.
  - **Rýchle štarty** – názov, ikona a zoznam prác (dlaždica, miestnosti podľa značiek, voľby, kusy); náhľad počtu
    položiek a sumy na vzorových miestnostiach.
  - **Ceny sa tu neupravujú** – menia sa v cenníku (**Upraviť v cenníku** otvorí tú istú položku). Nová cena v cenníku
    platí pre nové voľby hneď.
  - **Revízie:** zmena platí pre nové zákazky. Ak podobu už používa nejaká zákazka, uloží sa ako nová revízia a tá
    zákazka ostane na svojej (nič sa v nej nemení, nikto nič nepotvrdzuje).
  - **Uložiť do Správy zo zákazky:** administrátor vidí v konfigurátore zákazky pri vlastnej voľbe (napr. formát
    90 × 90 za 50 €), vlastnej práci a upravenej cene tichý odkaz **Uložiť do Správy**. Malé okno povie, čo sa uloží
    („Voľba „90 × 90“ (90 × 90 cm) pribudne v Správe – ďalšie zákazky ju ponúknu.“); voľba sa pridá do Dlaždíc
    a volieb s položkou cenníka, cena ide do cenníka. Zákazka, z ktorej ste ukladali, sa nemení.
- **Kroky** – sekcie konfigurátora = záložky skladania v tomto poradí (pridať, premenovať – premenuje aj sekciu
  položiek v cenníku –, poradie, deaktivovať). Existujúce zákazky sa nemenia.
- **Prirážka a zobrazenie** – predvolená a minimálna prirážka konfigurátora, **Predvybraný v novej zákazke** (nová
  prázdna zákazka ho bude mať v kroku 1 už vybraný; po nasadení Konceptu 3 nie je predvybraný žiadny), **Skrytý
  v kroku 1** (dlaždica sa neukáže; ak má zákazka v konfigurátore položky, ostane) a **Poradie v kroku 1** (posun
  v skupine).
- **Texty ponuky** – poznámky, termín a platobné podmienky (splátky so súčtom 100 %), ktoré dostane nová zákazka.
  Texty prevzaté zo vzorovej zákazky prečítajte a upravte – patrili konkrétnemu bytu.

### Jednotky a miestnosti
Dve záložky: **Merné jednotky** a **Miestnosti**. Pridáte ich tlačidlom **Nová merná jednotka** / **Nová miestnosť**;
ďalej upraviť, poradie (šípky hore / dole v riadku), deaktivovať a nepoužitý záznam zmazať.

- **Šablóna miestností** (záložka Miestnosti): názov, predvolená dĺžka a šírka, dvere, okná, **značky** (napr.
  `mokra`, `kupelna`, `izba`, `obyvacka` – podľa nich dlaždice vyberajú predvolené miestnosti: dlažba do mokrých,
  farebná stena do obývačky) a **V novej zákazke** (takú miestnosť dostane každá nová zákazka hneď; predvolene
  žiadna). Poradie šablóny je poradie čipov v kroku 2. Kódy z Excelu bez názvu (1.01, 1.02 …) slúžia iba údaju
  „Miestnosť“ položiek a ako čip sa neponúkajú.
- **Výpočet plôch:** plocha dverí, plocha okna, šírka a výška dverí a predvolená výška miestnosti. Nové zákazky
  počítajú s novými hodnotami, existujúca si nechá svoje (vzorec pod miestnosťami v kroku 2 ukazuje hodnoty
  zákazky).

## Firma

### Firmy a ponuka
Firma, ktorá vystavuje ponuku – jej údaje a logo sú v hlavičke a päte PDF, jej úvod, záver a platnosť v každej ponuke.
Ponuku môžete vystavovať za viac firiem (napr. 3 – 4 firmy majiteľa).

**S jednou firmou** je obrazovka rovno úpravou tejto firmy (ako doteraz) – nikde v aplikácii sa na firmu nič nepýta:
- **Údaje firmy** do PDF ponuky: **Názov firmy**, **Adresa**, **IČO**, **DIČ**, **IČ DPH** (s **Overiť vo VIES** –
  rovnako ako pri dodávateľovi, „Použiť názov a adresu“ vyplní Názov firmy a Adresu); vedľa (na úzkej obrazovke pod
  nimi) **Logo** (PNG, JPG alebo SVG do 512 kB). Kým niečo chýba, PDF má zástupný text (napr. [NÁZOV FIRMY])
  a Kontrola pred odoslaním na Ponuke na to upozorní.
- V tom istom formulári **Platiteľ DPH** (prepínač, predvolene zapnutý). Vypnutý: ponuky tejto firmy sú bez DPH –
  na Ponuke, v náhľade a v PDF je jedna suma **Spolu** a v ponuke pre klienta veta „Dodávateľ nie je platiteľ DPH.“
  (IČ DPH firma mať nemusí). Už odoslané ponuky sa nezmenia.
- **Predpona čísla ponuky** (najviac 6 písmen A – Z a číslic; malé písmená a diakritika sa upravia samy): čísla
  zákaziek a ponúk firmy budú `PREDPONA-RRRR-NNN/verzia`, prázdna = `RRRR-NNN/verzia` ako doteraz. Pod poľom je
  ukážka („Ďalšia ponuka dostane číslo AB-2026-001/1.“). Predponu nesmú mať dve firmy (ani prázdnu). Zmena platí iba
  pre nové zákazky – existujúce si číslo nechajú.
- **Texty ponuky**: **Úvod** (nad položkami), **Záver** (pod súčtami), **Platnosť ponuky** v dňoch. **Stiahnuť
  ukážkové PDF** (časť Ukážka ponuky) stiahne PDF naposledy otvorenej zákazky **s údajmi upravovanej firmy**.
- **Stav**: **Vytvoriť kópiu** a tichý čin **Pridať ďalšiu firmu** hore.

**Ďalšia firma:**
- **Pridať ďalšiu firmu** / **Pridať firmu** – názov a **Predpona čísla ponuky** (navrhne sa z názvu – začiatočné
  písmená prvých dvoch slov, obsadená dostane číslicu; môžete ju prepísať). Nová firma začína prázdna (úvod a záver
  ponuky prázdne, platnosť 30 dní, platiteľ DPH) a otvorí sa jej úprava (údaje, IČ DPH, logo a texty doplníte tam);
- **Vytvoriť kópiu** – kópia so všetkým (údaje, logo, texty, overenie VIES, platiteľ DPH) pod názvom „… (kópia)“
  s vlastnou navrhnutou predponou čísla; zmeníte iba to, čím sa firmy líšia.

**S viacerými firmami** je obrazovka zoznamom firiem (logo, názov, IČO, počet zákaziek, štítok predvolená / aktívna /
neaktívna); klik na riadok otvorí úpravu firmy (**‹ Firmy a ponuka** späť). V úprave je časť **Stav**:
- **Nastaviť ako predvolenú** – predvolenú firmu dostane nová zákazka (v dialógu Nová zákazka je predvybraná), zákazka
  zo sprievodcu a import;
- **Deaktivovať** – firma sa novým zákazkám neponúka, zákazky, ktoré ju majú, si ju nechajú (**Aktivovať** ju vráti);
  predvolenú deaktivovať nejde;
- **Odstrániť** – iba firmu, ktorá nevystavuje ponuku v žiadnej zákazke a nie je predvolená ani posledná (inak je
  vysvetlené prečo – použitú stačí deaktivovať).

Keď sú aspoň dve aktívne firmy, rozpočtár pri zákazke vyberá, ktorá ponuku vystavuje (`docs/moduly/navod.md`);
zákazka potom dostane číslo z radu tej firmy. Už odoslané ponuky sa nezmenia – každá si pri odoslaní uložila údaje
firmy, logo, texty, klienta, číslo ponuky a to, či firma bola platiteľ DPH (zmena údajov firmy ani zmena firmy
zákazky odoslanú verziu neovplyvní).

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
2. Krok 3: konfigurátor má nové sekcie (záložky), ceny, obrázky a zostavy; Ponuka má texty, logo a údaje firmy,
   ktorá ju vystavuje (predvolenej, ak ste pri zákazke inú nevybrali).
3. **História zmien** → **Kto** = vy: každá zmena so starou a novou hodnotou.
