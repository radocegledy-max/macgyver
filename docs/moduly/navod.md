# Návod pre rozpočtára: ponuka od nuly

Zákazka má štyri kroky – **1 Konfigurátory · 2 Výmery · 3 Skladanie · 4 Ponuka**. Ich pás je vždy hore; na krok sa
dá kedykoľvek kliknúť. Dole je vždy **Späť** a jedno hlavné tlačidlo (**Ďalej**, **Ďalší konfigurátor**, **Na
ponuku**). Každá zmena sa hneď uloží. **Vrátiť zmenu** v hornej lište (alebo Ctrl + Z, keď nepíšete do poľa) vráti
vždy jeden krok. **Hľadať** (lupa, Ctrl + K) nájde zákazku, krok, konfigurátor aj položku. Otázky typu „Naozaj …?“
zavriete bez zmeny klávesom Esc. Logo **macguyver** vás vždy vráti na Zákazky. Návod pre majiteľa a administrátora
(cenník, zostavy, texty ponuky, firma, používatelia) je v `docs/moduly/navod-sprava.md`.

## 1. Založte zákazku

1. Na obrazovke **Zákazky** kliknite na **Nová zákazka**.
2. Vyplňte **Názov zákazky** (napr. „Byt Nováková – kúpeľňa“). **Klient** a **Adresa** sú nepovinné – doplniť ich
   môžete aj neskôr (pred odoslaním vám ich pripomenie kontrola).
3. Kliknite na **Založiť zákazku**. Otvorí sa krok 1.

Iné spôsoby sú pod tichým odkazom **Iný spôsob založenia**:
- **Zo vzoru** – kópia vzorovej zákazky firmy (s položkami a výmerami),
- **Z Excelu** – rozpočet zo zošita `.xlsx`: **Vybrať súbor** → **Skontrolovať súbor** (ukáže, čo sa našlo) →
  **Založiť zákazku z Excelu**,
- **S AI sprievodcom** – **Otvoriť sprievodcu**: zadáte typ objektu, rozsah, plochu a štandard a kliknete na
  **Navrhnúť plán**. V druhom kroku plán skontrolujete (konfigurátory s dôvodom, výmery, odhad sumy) a **Založiť
  zákazku** ho použije. Hláška nad krokom 1 ho ešte jedným klikom vráti (**Späť**).

## 2. Krok 1 – Konfigurátory: „Čo sa bude v tejto zákazke robiť?“

Nová prázdna zákazka nemá nič vybrané (iba ak administrátor niektoré konfigurátory nastavil ako predvybrané). Kliknite
na dlaždice konfigurátorov, ktoré zákazka potrebuje – vybraná má modrý rámik a fajku. Druhý klik výber zruší; ak už
má konfigurátor položky, aplikácia sa spýta (položky ostanú v zákazke, len nepôjdu do ponuky). Dole vidíte
„Vybrané: 3 konfigurátory“ a **Ďalej**. Ďalšie konfigurátory pridáte kedykoľvek neskôr – stačí sa vrátiť na krok 1.

## 3. Krok 2 – Výmery: „Aké sú výmery bytu?“

Vyplňte, čo viete (napr. **Plocha stien**, **Plocha stropov**, **Podlaha – laminát**). Výmery sú nepovinné;
množstvá položiek sa z nich predvyplnia a pri zmene výmery sa prepočítajú. Odvodené výmery (napr. **Maľba biela**
= steny + stropy − maľba zelená, **Podlahy spolu**) nepočítate – vzniknú samy, hneď ako vyplníte prvú výmeru, z ktorej
sa skladajú; ostatné jej výmery dostanú 0 (napr. Maľba zelená) a prepíšete ich, keď ich poznáte. Pod poľami je **Viac výmer a úpravy**: všetky výmery
zákazky aj odvodené, ku ktorým položkám sú naviazané, **Pridať výmeru** (zadaná alebo odvodená výrazom) a ponuka ⋯
pri výmere (premenovať, upraviť výraz, odstrániť). **Ďalej** otvorí prvý vybraný konfigurátor.

## 4. Krok 3 – Skladanie: „WC – čo pôjde do ponuky?“

Skladáte konfigurátor po konfigurátore, v každom krok po kroku (kroky = sekcie cenníka). Na obrazovke je vždy jeden
krok:

- **Tichý riadok nad nadpisom** („09 Batérie … · krok 3 zo 7 · konfigurátor 2 z 3“) otvorí **prehľad krokov** –
  všetky kroky tohto konfigurátora s počtom a sumou, zostavy konfigurátora a ostatné vybrané konfigurátory;
  kliknutím skočíte kamkoľvek.
- **Hotová zostava** (sivý blok, ak ju firma pre krok pripravila): **Pridať celú zostavu** otvorí jej položky
  s množstvami (z výmer, pevné alebo z cenníka), počtom zostáv a súčtom; **Pridať do ponuky** ich pridá naraz – jedno
  Vrátiť zmenu vráti celú zostavu. Zostava je v kroku, kde má položky; všetky zostavy konfigurátora sú v prehľade
  krokov.
- **Karty položiek cenníka**: **Pridať** dá položku do ponuky. Vybraná karta má modrý rámik, množstvo (**−** / **+**
  alebo napíšete číslo a Enter), sumu riadku a tiché **Upraviť**. Pri položke v m², m a bm je **z výmery** – vyberte
  výmeru zákazky (množstvo sa potom drží výmery, čip „z výmery …“, krížik väzbu zruší). Ak výmera ešte nie je,
  **Pridať výmeru** otvorí krok 2 a **Späť do konfigurátora** vás vráti na tú istú položku.
- **Upraviť** otvorí podrobnosti položky: režim ceny (**Nákup + prirážka**, **Pevná predajná**, **Cenník − rabat**),
  nákup, miestnosť, poznámka pre klienta, interná poznámka, presun do inej sekcie, **Pridať ďalšiu** (tá istá položka
  ešte raz) a **Odobrať z ponuky**. Položka bez ceny má pri cene štítok „bez ceny“ a pod ním **Doplniť cenu**.
- Pod kartami: **Hľadať v celom cenníku** (všetky kroky konfigurátora, filter dodávateľa) a **Vlastná položka**
  (najprv hľadá v cenníku; **Uložiť aj do cenníka** ju zapíše do cenníka firmy). Položka mimo cenníka je medzi
  kartami so štítkom „mimo cenníka“.
- **⋯ vpravo hore**: **Zobraziť náklad a zisk** (nákup a prirážka na kartách, zisk a prirážka konfigurátora v lište
  – vidíte iba vy, klient nikdy; prehliadač si voľbu pamätá a platí aj na Ponuke), **Upraviť v tabuľke** (všetky
  položky konfigurátora v riadkoch), **Uložiť výber ako zostavu**, **Pridať sekciu**, **Premenovať sekciu**,
  **Odstrániť sekciu**.
- **Asistent** v hornej lište (číslo = počet upozornení) skontroluje konfigurátor, navrhne chýbajúce ceny (**Prijať**
  / **Zamietnuť**) a vykoná príkaz, napr. „zaokrúhli predaj na 9 000 €“.

Dole je stav konfigurátora („09 · 436,13 € · 5 položiek“; „2 bez ceny“ skočí na prvú takú položku), **Späť**
a **Ďalej** – na poslednom kroku **Ďalší konfigurátor**, úplne na konci **Na ponuku**.

## 5. Krok 4 – Ponuka pre klienta

- Pod nadpisom je klient · adresa · číslo ponuky; **Upraviť** otvorí údaje klienta a platnosť ponuky.
- **Zoznam konfigurátorov** s položkami: počet položiek, predaj bez DPH, **Upraviť** (späť do jeho skladania) a ⋯
  (**Vypnúť z ponuky**, **Upraviť v tabuľke**, **PDF iba tohto konfigurátora**). Pod ním **Spolu bez DPH**, DPH
  (**Zmeniť** – sadzba, prenesenie daňovej povinnosti) a **Spolu s DPH**.
- **Zobraziť náklad a zisk (vidíte iba vy, klient nie)** pridá k riadkom náklad, zisk a prirážku (dá sa zmeniť).
- **Kontrola pred odoslaním**: buď „Ponuka je pripravená.“, alebo zoznam toho, čo chýba – každý nález má tlačidlo,
  ktoré ho opraví (**Doplniť** pri položkách bez ceny otvorí tú položku s kurzorom v nákupe; **Doplniť adresu
  klienta** otvorí údaje klienta; zlý súčet splátok otvorí texty konfigurátora). Údaje firmy a logo dopĺňa
  administrátor v Správe.
- **Texty ponuky** (zbalené): úvod a záver, poznámky, termín a platobné podmienky po konfigurátoroch – predvyplnené
  zo Správy.
- **Stiahnuť ponuku (PDF)**, **Odoslať klientovi** (uzamkne verziu – potvrdenie; ďalšie zmeny až v novej verzii),
  tiché **Náhľad pre klienta** a **Excel**. Pod tým **Vydané ponuky** (PDF každej odoslanej verzie presne tak, ako
  odišla) a pri odoslanej verzii **Vytvoriť novú verziu**.

## 6. Návrat k rozpracovanej zákazke

Na obrazovke **Zákazky** kliknite na zákazku: zákazka s položkami sa otvorí na **Ponuke** (prehľad, kontrola s tým,
čo ešte chýba, a **Upraviť** pri každom konfigurátore), prázdna na kroku 1. Ponuka ⋯ pri zákazke: **Údaje a verzie**
(klient, stav, verzie a ich porovnanie, vydané ponuky, posledné zmeny, archivácia), **Zmeniť stav**, **Archivovať**.
Údaje zákazky otvoríte aj kliknutím na názov zákazky v hornej lište.

## 7. Prístup iba na čítanie

Rola **Čitateľ**, odoslaná verzia a staršia verzia sa prechádzajú tou istou cestou, ale bez **Pridať**, stepperov
a úprav – jedna veta na obrazovke povie prečo. PDF, náhľad pre klienta a náklad a zisk sú dostupné.

## 8. Účet

Ponuka s vaším menom vpravo hore (mimo zákazky): **Môj účet** (heslo, dvojstupňové overenie, prihlásené zariadenia),
**Tmavý režim**, **Odhlásiť sa**. V zákazke sa k nim dostanete cez logo (Zákazky) alebo cez **Hľadať** (Ctrl + K).
