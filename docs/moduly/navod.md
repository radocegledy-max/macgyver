# Návod pre rozpočtára: ponuka od nuly

Zákazka má štyri kroky – **1 Konfigurátory · 2 Výmery · 3 Skladanie · 4 Ponuka**. Každá zmena sa hneď uloží.
Návod pre majiteľa a administrátora (cenník, zostavy, texty ponuky, firma, používatelia) je
v `docs/moduly/navod-sprava.md`.

## Ako sa v aplikácii pohybujete

- **Bočný panel vľavo** (tmavý) je jediné menu. Mimo zákazky má **Zákazky** a – ak ju vaša rola vidí – **Správa**.
  V zákazke má hore **‹ Zákazky**, číslo a názov zákazky (klik otvorí Údaje zákazky), pod nimi štyri kroky – na
  ktorýkoľvek môžete kedykoľvek kliknúť. Pod krokom **Skladanie** sú vybrané konfigurátory so sumou bez DPH („—“ =
  zatiaľ bez položiek); klik otvorí skladanie toho konfigurátora. Dole je **Zákazka spolu** (suma bez DPH a počet
  položiek) a vaše meno – ponuka účtu.
- **Na mobile a v úzkom okne** je namiesto panela hore tmavá lišta: logo, názov zákazky a tlačidlo ponuky (tri
  čiarky). To otvorí ten istý panel ako zásuvku; zavriete ju krížikom, klávesom Esc alebo klikom vedľa. Pod lištou
  je pás štyroch krokov.
- **Prvý riadok obsahu:** vľavo kde práve ste (napr. „Výmery · krok 2 zo 4“), vpravo tlačidlá **Asistent** (iba
  v skladaní, číslo = počet upozornení), **Vrátiť zmenu** (šípka späť; vráti vždy jeden krok – aj Ctrl + Z, keď
  nepíšete do poľa) a **Hľadať** (lupa, Ctrl + K – nájde krok, konfigurátor, položku zákazky, dlaždicu Stavby –
  práca (otvorí jej krok), obrazovku Správy aj Môj účet; na obrazovke Zákazky aj zákazku).
- **Spodná lišta** v krokoch 1 – 3: vľavo stav, vpravo **Späť** a hlavné tlačidlo s tým, čo nasleduje (napr.
  **Ďalej: Výmery**).
- Otázky typu „Naozaj …?“ zavriete bez zmeny klávesom Esc. Logo **macguyver** vás vždy vráti na Zákazky.

## 1. Založte zákazku

1. Na obrazovke **Zákazky** kliknite na **Nová zákazka**.
2. Vyplňte **Názov zákazky** (napr. „Byt Nováková – kúpeľňa“). **Klient** a **Adresa** sú nepovinné – doplniť ich
   môžete aj neskôr (pred odoslaním vám ich pripomenie kontrola).
3. Keď ponuky vystavuje viac firiem (administrátor ich má v Správe → Firmy a ponuka aspoň dve aktívne), je v dialógu
   aj **Ponuku vystavuje** – predvybraná je predvolená firma, inú zvolíte jedným klikom. Platí aj pre **Zo vzoru**
   a **Z Excelu**; sprievodca použije predvolenú firmu (zmeniť ju môžete na Ponuke). S jednou firmou sa na nič nepýta.
   Číslo zákazky je z radu vybranej firmy – s predponou firmy (napr. „AB-2026-001“), ak ju firma v Správe má.
4. Kliknite na **Založiť zákazku**. Otvorí sa krok 1.

Iné spôsoby sú pod tichým odkazom **Iný spôsob založenia**:
- **Zo vzoru** – kópia vzorovej zákazky firmy (s položkami a výmerami),
- **Z Excelu** – rozpočet zo zošita `.xlsx`: **Vybrať súbor** → **Skontrolovať súbor** (ukáže, čo sa našlo) →
  **Založiť zákazku z Excelu**,
- **S AI sprievodcom** – **Otvoriť sprievodcu**: zadáte typ objektu, rozsah, plochu a štandard a kliknete na
  **Navrhnúť plán**. V druhom kroku plán skontrolujete (konfigurátory s dôvodom, výmery, odhad sumy) a **Založiť
  zákazku** ho použije. Hláška nad krokom 1 ho ešte jedným klikom vráti (**Späť**).

## 2. Krok 1 – Konfigurátory: „Čo sa bude v tejto zákazke robiť?“

1. Nová prázdna zákazka nemá nič vybrané (iba ak administrátor niektoré konfigurátory nastavil ako predvybrané).
2. Kliknite na dlaždice konfigurátorov, ktoré zákazka potrebuje – vybraná má farebný rámik a zaškrtnutie vpravo hore.
   Druhý klik výber hneď zruší, bez otázky – položky ostanú v zákazke, len nepôjdu do ponuky. Ak konfigurátor položky
   má, nad spodnou lištou sa ukáže napr. „Konfigurátor Podlaha je vypnutý · 4 položky ostávajú uložené“
   s **Vrátiť**.
3. Dole vidíte „Vybrané: 3 konfigurátory“. Kliknite na **Ďalej: Výmery**. Kým nič nevyberiete, tlačidlo nejde
   stlačiť a lišta píše „Vyberte aspoň jeden konfigurátor“.

Chcete si zo zákazky so všetkými konfigurátormi (napr. zo vzoru) nechať iba niektoré? Kliknite v spodnej lište na
**Zrušiť výber** (je tam, keď sú vybrané aspoň dva) – vypne všetky naraz a ukáže „Výber zrušený · položky ostávajú
uložené“. Potom vyberte tie, ktoré chcete. **Vrátiť** v ozname alebo **Vrátiť zmenu** (Ctrl Z) vráti celý výber
jedným krokom.

Ďalšie konfigurátory pridáte kedykoľvek neskôr – stačí sa vrátiť na krok 1. **Zákazky** v spodnej lište vás vráti na
zoznam zákaziek.

## 3. Krok 2 – Výmery: „Aké sú výmery bytu?“

**Miestnosti** (box hore) – z nich si konfigurátor Stavba – práca sám vypočíta plochy:

1. Nová zákazka miestnosti nemá. Kliknite na čip **Obývačka**, **Kuchyňa**, **Kúpeľňa** … – miestnosť pribudne
   s rozmermi, dverami a oknami zo Správy; ďalšiu pridáte cez **Pridať miestnosť**. **Vlastný názov** pridá miestnosť
   bez rozmerov a dá kurzor do názvu. Rovnaký názov dostane číslo („Spálňa 2“).
2. Rozmery prepíšte priamo v riadku (Dĺžka · Šírka · Výška · Dvere · Okná, čísla s čiarkou aj bodkou). **Prepočíta
   sa už počas písania** – súhrn „7 miestností · 68,4 m² podlahy · 195 m² stien“, výpočet pod riadkom aj ceny
   v konfigurátore. Opustenie poľa číslo naformátuje, **Esc** vráti hodnotu spred písania. Prázdna výška = predvolená
   výška miestnosti (Správa).
3. **✕** miestnosť odoberie hneď, bez otázky – dole sa ukáže „Odobratá miestnosť: WC · **Vrátiť**“ (vráti ju aj
   **Vrátiť zmenu** / Ctrl Z).
4. Pod tabuľkou je vzorec, podľa ktorého sa plochy počítajú (plocha dverí a okna je zo Správy).

**Ďalšie výmery** (box pod Miestnosťami) – iba pre vybrané konfigurátory, ktoré sa skladajú z cenníka. Box ponúkne
len výmery, ktoré tieto konfigurátory naozaj potrebujú (predvolená väzba položky ich cenníka alebo výmera ich
zostavy – napr. pri Podlahe **Podlaha – laminát**), a výmery, ktoré zákazka už má. Zákazka iba s konfigurátorom
Stavba – práca (počíta z miestností) tento box nemá – stačia miestnosti.

1. Vyplňte, čo viete. Výmery sú nepovinné; množstvá položiek sa z nich predvyplnia a pri zmene výmery sa prepočítajú.
2. Odvodené výmery (napr. **Maľba biela** = steny + stropy − maľba zelená, **Podlahy spolu**) nepočítate – vzniknú
   samy, hneď ako vyplníte prvú výmeru, z ktorej sa skladajú; ostatné jej výmery dostanú 0 (napr. Maľba zelená)
   a prepíšete ich, keď ich poznáte. Výmeru, ktorú žiadny vybraný konfigurátor nepotrebuje, krok 2 nezaloží.
3. Kliknite na **Ďalej: Skladanie** – otvorí sa prvý vybraný konfigurátor.

**Viac výmer a úpravy** pod poľami rozbalí tabuľku všetkých výmer zákazky (názov, kód, hodnota, výraz a koľko
položiek ju používa). Pod tabuľkou je **Pridať výmeru** (zadaná alebo odvodená výrazom, v m², m alebo bm). Ponuka ⋯
pri výmere: **Premenovať**, **Upraviť výraz** (pri odvodenej) a **Odstrániť výmeru** – názov a výraz meníte v malom
okne.

## 4. Krok 3 – Skladanie

Skladáte konfigurátor po konfigurátore. **01 Stavba – práca** sa skladá z dlaždíc práce (časť 4a), ostatné
konfigurátory z položiek cenníka (časť 4b).

### 4a. Stavba – práca: dlaždice, voľby a miestnosti

Obrazovka má hore pás **Miestnosti** (súhrn a štítky miestností; **Upraviť miestnosti** rozbalí ten istý editor ako
v kroku 2 a **Hotovo** ho zbalí), pod ním **Začnite jedným klikom** (rýchle štarty, kým nič nie je vybrané) a **pás
krokov** Búranie · Murovanie a omietky · Dvere · Podlahy · Obklady · Maľovanie · Na záver. Pri kroku s vybranou
prácou je počet a suma („3 · 1 244 €“). Vpravo (od šírky 1 280 px) je **Rozpočet naživo**, na užšej obrazovke ho
otvorí tlačidlo **Rozpočet (30)** v spodnej lište.

- **Rýchly štart** (napr. **Kompletná rekonštrukcia bytu · 30 položiek · 11 479 €**) zapne naraz všetky práce
  podľa miestností zákazky. Dole sa ukáže „Nastavené: … · **Vrátiť**“. Ďalej sa dá všetko meniť po jednom.
- **Dlaždica** (Priečky, Stará omietka, Dlažba …) sa zapína klikom na celú hlavičku. Pod názvom je cena („od 60,00 €
  / m²“), po zapnutí „spolu 258,55 €“. Ďalší klik ju vypne (voľby si pamätá).
- Zapnutá dlaždica s miestnosťami má **výskyty** – riadky ako „60 × 60 · Kúpeľňa, WC · 5,67 m² · 258,55 €“. Klik na
  riadok rozbalí jeho voľby, **✕** výskyt odoberie (s Vrátiť). **+ Pridať ďalšiu dlažbu** pridá druhý výskyt (napr.
  iný formát v kuchyni).
- V rozbalenom výskyte:
  - **čipy volieb** (Formát, Kladenie, Farba …) – vybraný je zvýraznený; príplatok je pri čipe („Diagonálne +15 %“);
  - **+ vlastný** pridá voľbu, ktorú definícia nemá (napr. formát 90 × 90 s cenou 50 €) – ostane v tejto zákazke;
  - **Kde:** čipy miestností. Miestnosť, ktorá je už v inej podlahe, je tichá s prerušovaným rámikom – klik ju sem
    presunie a dole sa ukáže „Kúpeľňa presunutá z … · **Vrátiť**“. **Všetky** vyberie všetky, **Vlastné množstvo**
    prepne na číslo, ktoré napíšete;
  - **Množstvo:** rozpis „Kúpeľňa **4,32** + WC **1,35** = **5,67 m²**“ (pri maľbe aj odpočet obkladu a farebnej
    steny);
  - **Cena:** predajná cena za jednotku so štítkom pôvodu – **z cenníka**, **príklad** (cena z ukážky, overte ju
    v cenníku), **upravené · pôvodne 42,00 €** (s tichým **pôvodná**, ktoré prepis zruší), **vaša cena** (vlastná
    voľba), **doplnené**, **bez ceny** (pole je žlté s „doplňte“). Príplatky a výsledná cena sú vedľa („+ 15 %
    diagonálne = 57,50 € / m²“);
  - **Súčasti** (Špárovanie, Sokel z dlažby, Penetrácia …) s prepínačom; vypnutá ukazuje, koľko by pridala
    („+ 139,20 €“);
  - dole „Spolu so súčasťami“.
- **Čísla platia už počas písania** (množstvo, rozmer, cena, kusy): suma výskytu, dlaždice, kroku aj rozpočet naživo
  sa menia hneď. Opustenie poľa (Tab) alebo Enter číslo naformátuje, **Esc** vráti hodnotu spred písania. Jedno
  písanie je jeden krok Vrátiť zmenu. Pri kusoch pridá alebo uberie 1 aj **šípka hore / dole** (a tlačidlá − / +);
  čip „podľa okien: 4“ nastaví navrhnutý počet.
- Zmenené čísla sa na chvíľu jemne podfarbia, aby bolo vidno, čo sa prepočítalo.
- **Odporúčanie** nad dlaždicami („Pod novú podlahu sa zvyčajne robí nivelizácia · 533,18 €“) pridá prácu jedným
  klikom **Pridať**.
- **Vlastná práca** (posledná dlaždica kroku): názov, jednotka, cena a odkiaľ sa berie množstvo (kusy, miestnosti
  alebo číslo); našepkáva z cenníka.
- **Detaily k obkladu** (Jolly hrana, Ukončovacie lišty, Silikónovanie …) sa ukážu, keď je zapnutý obklad.
- **Rozpočet naživo:** suma bez DPH, počet položiek, DPH a s DPH, riadky po krokoch („5,67 m² × 57,50 €“) so **✕**
  (riadok práce odoberie výskyt, riadok súčasti ju vypne), upozornenie „2 položky bez ceny – doplňte ich“ skočí do
  poľa ceny. So zapnutým „Zobraziť náklad a zisk“ aj nákup a zisk.
- **Pôvodné položky (51) · 8 893,58 €:** zákazka, ktorá mala v Stavbe – práca položky ešte pred dlaždicami (vzorová
  zákazka, kópie, import, sprievodca, položky od asistenta), ich má v rozpočte naživo v zbalenej skupine. Rátajú sa do
  súčtu. Po rozbalení je hore **Odobrať všetky** (jeden klik, dole „Vrátiť“) a **Upraviť v tabuľke**, pod nimi
  riadky so ✕. Ak k nim pridáte dlaždice, nezabudnite pôvodné odobrať – inak by bola práca v súčte dvakrát.
- **⋯ vpravo v páse krokov:** **Upraviť v tabuľke** (všetky riadky konfigurátora; riadky z dlaždíc sú iba na čítanie
  so štítkom „z konfigurátora“ a tlačidlom **Upraviť v konfigurátore**, dopísať im môžete poznámku, internú poznámku
  a výkres; pôvodné položky sa tu upravujú ako doteraz), **Zobraziť náklad a zisk**, **Načítať aktuálne ceny
  z cenníka**, **Začať odznova** (všetko odoberie bez otázky, dole „Vrátiť“) a pre administrátora **Nastavenia
  konfigurátora**.
- Administrátor vidí pri vlastnej voľbe, vlastnej práci a upravenej cene tichý odkaz **Uložiť do Správy** – voľba
  alebo cena sa uloží do Správy a ponúkne sa v ďalších zákazkách (táto zákazka sa nemení).

Dole je stav („V tomto konfigurátore 30 položiek · 11 478,86 € · 2 bez ceny“ – „bez ceny“ skočí do poľa ceny prvej
takej položky), **Späť** a **Ďalej: <ďalší krok>**, na poslednom kroku **Ďalej: <ďalší konfigurátor>**.

### 4b. Ostatné konfigurátory: položky cenníka

Nadpis je názov konfigurátora a pod ním sú **záložky sekcií** (napr.
Príprava · Maliarske · …). Číslo pri záložke hovorí, koľko položiek z nej je v ponuke; bodka znamená, že asistent
v sekcii niečo našiel. Klik na záložku prepne sekciu.

**Tabuľka položiek** sekcie – v každom riadku jedna položka cenníka (názov, údaje, Cena / MJ, Množstvo, Spolu):

- **Pridanie a odobratie:** zaškrtnite políčko vľavo – položka ide do ponuky s predvoleným množstvom (alebo
  z výmery). Odškrtnutím ju odoberiete. To isté robí **+ Pridať** v stĺpci Množstvo; po ňom môžete hneď písať
  množstvo.
- **Množstvo** píšete priamo do poľa (s čiarkou aj bodkou). **Enter** alebo **Tab** ho potvrdí, **Esc** vráti
  pôvodné, **šípka hore / dole** pridá alebo uberie 1. Množstvo 0 položku odoberie.
- **z výmery** (pri položkách v m², m a bm): klik otvorí pod riadkom výmery zákazky – vyberte jednu a množstvo sa
  jej bude držať (štítok „z výmery“ je potom podfarbený). **Zrušiť väzbu** ju zruší. Ak výmera chýba, **Pridať
  výmeru** (alebo **Výmery zákazky**) otvorí krok 2 a **Späť do konfigurátora …** vás vráti na tú istú položku.
- Ak naviazané množstvo prepíšete, väzba sa preruší: pod názvom uvidíte „ručne prepísané“ a tlačidlo **vrátiť väzbu
  ↔ …**, ktoré ju obnoví.
- **Upraviť** (ceruzka na konci vybraného riadku) otvorí podrobnosti položky: režim ceny (**Nákup + prirážka**,
  **Pevná predajná**, **Cenník − rabat**) a nákup, údaje položky (napr. miestnosť, výrobca, popis), dodávateľa,
  internú poznámku, väzbu na výmeru, **Presunúť do sekcie** a **Odobrať z ponuky**; dole **Pridať ďalšiu** (tá istá
  položka ešte raz, napr. do inej miestnosti – v tabuľke bude mať vlastný riadok) a **Hotovo**.
- Položka bez ceny má pri cene štítok „bez ceny“ a pod názvom **Doplniť cenu**. Položka zákazky, ktorá v cenníku nie
  je, má štítok „mimo cenníka“ (v Upraviť ju môžete **Uložiť do cenníka**).

Ďalej na obrazovke:

- **Hotová zostava · <názov>** (box nad tabuľkou, ak ju firma pre sekciu pripravila): **Pridať zostavu** otvorí
  panel s rovnakým nadpisom – jej položky s množstvami (z výmer, pevné alebo z cenníka), pole **Počet** a súčet;
  **Pridať do ponuky** ich pridá naraz –
  jedno Vrátiť zmenu vráti celú zostavu. Zostava je v každej sekcii, kde má položku.
- Pod tabuľkou: **+ Vlastná položka** (najprv hľadá v cenníku; inak **Pridať položku** mimo cenníka, so zaškrtnutím
  **Uložiť aj do cenníka** ju zapíše do cenníka firmy) a **Hľadať v celom cenníku** (všetky sekcie konfigurátora,
  filter dodávateľa).
- **⋯ vpravo v riadku záložiek:** **Upraviť v tabuľke** (všetky položky konfigurátora v riadkoch; späť cez **Späť
  na skladanie**), **Uložiť výber ako zostavu**, **Zobraziť náklad a zisk** (nákup, prirážka a zisk – vidíte iba
  vy, klient nikdy; prehliadač si voľbu pamätá a platí aj na Ponuke), **Pridať sekciu**, **Premenovať sekciu**,
  **Odstrániť sekciu**.
- **Asistent** v prvom riadku skontroluje konfigurátor, navrhne chýbajúce ceny (**Prijať** / **Zamietnuť**, **Prijať
  všetky**) a vykoná príkaz, napr. „zaokrúhli predaj na 9 000 €“.

Dole je stav konfigurátora („V tomto konfigurátore 5 položiek · 436,13 €“; „2 bez ceny“ alebo „1 bez množstva“
skočí na prvú takú položku), **Späť** a **Ďalej: <ďalšia sekcia>** – na poslednej sekcii **Ďalej: <ďalší
konfigurátor>**, úplne na konci **Ďalej: Ponuka**.

## 5. Krok 4 – Ponuka pre klienta

- Pod nadpisom je klient · adresa · číslo ponuky; **Upraviť** otvorí údaje klienta a platnosť ponuky.
- Pri viacerých firmách je pod tým riadok **Ponuku vystavuje** s firmami – inú firmu zvolíte **jedným klikom**
  (bez potvrdzovania); oznam „Ponuku vystavuje … Číslo ponuky je teraz AB-2026-003/1.“ má **Vrátiť** (zákazka dostane
  číslo z radu vybranej firmy; Vrátiť vráti aj pôvodné číslo a opakované prepínanie čísla nemíňa). Hlavička, logo,
  úvod, záver, platnosť a súčty sa hneď prekreslia (aj v **Náhľade pre klienta**, kde je ten istý riadok). Odoslaná
  verzia ukáže iba „Ponuku vystavila: …“ (firma aj číslo ponuky sú v nej uložené pri odoslaní); nová verzia vezme
  firmu zákazky. Čitateľ vidí iba názov firmy.
- **Firemný odberateľ:** v **Upraviť** (aj v Údajoch zákazky → Klient a adresa) je tiché rozbalenie **Firemné údaje**
  – **IČO**, **DIČ**, **IČ DPH** a **Overiť vo VIES** (register EÚ, zadarmo): „Platné IČ DPH · NÁZOV, adresa ·
  overené …“ s **Použiť názov a adresu** (vyplní Klient a Adresa; keď sú vyplnené inak, ukáže, čo sa prepíše,
  a prepíše až **Prepísať**), „IČ DPH nie je vo VIES platné“ (iba upozornenie) alebo „VIES práve neodpovedá, skúste
  to o chvíľu.“ Výsledok sa uloží so zákazkou, zmena IČ DPH ho zruší. Pri fyzickej osobe rozbalenie nechajte
  zatvorené. Vyplnené IČO, DIČ a IČ DPH klienta sú v ponuke v bloku Odberateľ (náhľad aj PDF). V tom istom dialógu je
  pri viacerých firmách aj **Ponuku vystavuje**.
- **Tabuľka konfigurátorov** s položkami: počet položiek, predaj bez DPH, **Upraviť** (späť do jeho skladania) a ⋯
  (**Vypnúť z ponuky**, **Upraviť v tabuľke**, **PDF iba tohto konfigurátora**). Pod ňou **Spolu bez DPH**, DPH
  (**Zmeniť** – sadzba, prenesenie daňovej povinnosti) a **Spolu s DPH**. Keď firma zákazky nie je platiteľ DPH, je
  tam jedna suma **Spolu** a veta „<Firma> nie je platiteľ DPH – ponuka je bez DPH.“ (DPH sa nemení, prenesenie sa
  neuplatní); v náhľade a PDF je pod súčtom „Dodávateľ nie je platiteľ DPH.“ Vypnuté konfigurátory sú pod tabuľkou vo
  **Vypnuté z ponuky** (tlačidlo **Zapnúť** ich vráti).
- **Zobraziť náklad a zisk (vidíte iba vy, klient nie)** v spodku tabuľky pridá náklad, zisk a prirážku (klikom ju
  zmeníte) a zisk spolu.
- **Kontrola pred odoslaním** (vpravo, na užšej obrazovke pod tabuľkou): buď „Ponuka je pripravená.“, alebo zoznam
  toho, čo chýba – klik na riadok to opraví (**Doplniť** pri položkách bez ceny alebo množstva otvorí tú položku
  s kurzorom v poli, ktoré chýba; **Doplniť** pri klientovi otvorí jeho údaje; **Upraviť splátky** otvorí texty
  konfigurátora). Údaje firmy a logo dopĺňa administrátor v Správe (odkaz vedie na firmu, ktorá ponuku vystavuje).
  Keď je zapnuté prenesenie daňovej povinnosti a IČ DPH klienta nie je platne overené vo VIES, kontrola to pripomenie
  jednou vetou (**Doplniť IČ DPH** / **Overiť vo VIES** otvorí firemné údaje klienta); odoslať sa dá aj tak. Pri 7
  a viac nálezoch je vidno prvých 5 a **Zobraziť všetky (N)** ukáže ostatné.
- **Odoslanie:** **Stiahnuť ponuku (PDF)**, **Odoslať klientovi** (otázka sa ukáže priamo pod tlačidlom – **Odoslať
  a uzamknúť** verziu uzamkne, ďalšie zmeny až v novej verzii), **Náhľad pre klienta** a **Excel** (interný rozpočet
  s nákupom a prirážkami).
- **Texty ponuky – úvod, poznámky, termíny a platby** (zbalené): úvod a záver, poznámky, termín a platobné podmienky
  po konfigurátoroch – predvyplnené zo Správy. Pod nimi **Späť na skladanie**.
- **Vydané ponuky:** PDF každej odoslanej verzie presne tak, ako odišla. Pri odoslanej verzii je hore **Vytvoriť novú
  verziu**.

## 6. Návrat k rozpracovanej zákazke

Na obrazovke **Zákazky** kliknite na riadok zákazky: zákazka s položkami sa otvorí na **Ponuke** (prehľad, kontrola
s tým, čo ešte chýba, a **Upraviť** pri každom konfigurátore), prázdna na kroku 1. Pri viacerých firmách má tabuľka
tichý stĺpec **Firma** (na mobile riadok pod stavom). Keď je zákaziek viac než 8, nad
tabuľkou je hľadanie a výber stavu. Ponuka ⋯ pri zákazke: **Údaje a verzie**, **Zmeniť stav**, **Archivovať**.

**Údaje zákazky** (aj klikom na názov zákazky v bočnom paneli alebo v hornej lište na mobile): **Klient a adresa**
(**Upraviť**; aj IČO, DIČ a IČ DPH so stavom overenia vo VIES a pri viacerých firmách „Ponuku vystavuje“), **Stav** s priebehom stavov (**Zmeniť stav**), **Verzie** (**Otvoriť** staršiu verziu na prezretie,
**Vytvoriť novú verziu**, **Porovnať verzie**), **Vydané ponuky** s PDF, **Posledné zmeny** a **Archivácia**.
Hlavné tlačidlo **Otvoriť zákazku** vás vráti do práce.

## 7. Prístup iba na čítanie

Rola **Čitateľ**, odoslaná verzia a staršia verzia sa prechádzajú tou istou cestou, ale bez zaškrtnutí, **+ Pridať**,
poľa množstva a úprav – v skladaní vidíte iba vybrané položky a ceruzka otvorí podrobnosti iba na čítanie. V Stavbe
– práca sú iba zapnuté dlaždice a ich výskyty bez ovládania, miestnosti iba na čítanie. Jedna veta na obrazovke povie
prečo. PDF, náhľad pre klienta a náklad a zisk sú dostupné; Excel iba pre Admina a Rozpočtára.

## 8. Účet

Ponuka s vaším menom na spodku bočného panela (na mobile v zásuvke) – aj v zákazke: **Môj účet** (prihlasovacie
údaje, zmena hesla, dvojstupňové overenie, prihlásené zariadenia), **Tmavý režim**, **Odhlásiť sa**.
