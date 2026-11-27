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
- **Prvý riadok obsahu:** vľavo kde práve ste (napr. „Výmery · krok 2 zo 4“), vpravo tlačidlá **Agent** (na každej
  obrazovke – pozri časť „Agent“ nižšie; číslo v skladaní = počet upozornení), **Vrátiť zmenu** (šípka späť; vráti
  vždy jeden krok – aj Ctrl + Z, keď nepíšete do poľa) a **Hľadať** (lupa, Ctrl + K – nájde krok, konfigurátor,
  položku zákazky, dlaždicu Stavby – práca (otvorí jej krok), obrazovku Správy aj Môj účet; na obrazovke Zákazky aj
  zákazku).
- **Spodná lišta** v krokoch 1 – 3: vľavo stav, vpravo **Späť** a hlavné tlačidlo s tým, čo nasleduje (napr.
  **Ďalej: Výmery**).
- Otázky typu „Naozaj …?“ zavriete bez zmeny klávesom Esc. Logo **macguyver** vás vždy vráti na Zákazky.

## Agent – napíšte alebo kliknite, čo chcete

Na každej obrazovke je v prvom riadku vpravo tlačidlo **Agent** (na mobile iba ikona). Otvorí panel – na počítači pri
pravom okraji (obrazovka vedľa ostane ovládateľná), na mobile cez celú obrazovku. Panel je všade rovnaký:

1. **Čo mám spraviť?** – napíšte, čo chcete, a stlačte **Spustiť** (alebo Enter). Pod prázdnym poľom je **Napríklad**
   s príkazmi pre túto obrazovku – klik na príklad ho rovno spustí. Výsledok sa ukáže hneď pod poľom.
2. **Skripty** – postupy vašej firmy (napr. „Kúpeľňa komplet“), najpoužívanejšie prvé; keď ich je viac než šesť,
   ostatné ukáže **Ďalšie skripty (n)**. V zákazke klik na skript ho hneď použije; na obrazovke Zákazky otvorí Novú
   zákazku s týmto skriptom. V zákazke je pod skriptmi aj **Uložiť zákazku ako skript**. Kým firma skripty nemá,
   panel povie, ako vzniknú.
3. Pod tým časti podľa obrazovky: v skladaní **Návrhy cien**, **Súvislosti**, **Zvyčajne pridávate** a
   **Upozornenia** (číslo na tlačidle Agent hovorí, koľko toho je); na Ponuke **Texty pre klienta**; administrátor
   má na Zákazkách a v Správe riadok **Návrhy zo zvyklostí (n)**.
4. Dole tichá veta „Skripty a kontroly bežia bez AI. AI sa použije iba pri voľnom príkaze.“

Panel zavriete krížikom, tlačidlom **Agent** alebo klávesom Esc; otvorí ho aj **Hľadať** (Ctrl + K) → **Agent**.

Pri každom výsledku je malá značka **bez AI** alebo **AI**. Agent vždy skúsi najprv skript firmy, potom pravidlo
aplikácie a až potom AI – skripty a pravidlá nestoja nič a fungujú aj vtedy, keď je AI vypnutá alebo je dnešný limit
minutý (panel to povie jednou vetou). Čo agent v zákazke zmení, vráti jedným klikom **Vrátiť** pod výsledkom (alebo
**Vrátiť zmenu**, Ctrl + Z). Keď príkazu nerozumie, napíše „Toto zatiaľ neviem.“ a ponúkne príklady.

### Čo agent vie bez AI (príklady)

| Napíšete | Kde | Čo sa stane |
|---|---|---|
| názov skriptu, napr. „Kúpeľňa komplet“, alebo jeho spúšťaciu frázu | v zákazke | skript pridá svoje položky; výsledok povie, čo pribudlo a čo preskočil |
| časť názvu skriptu, napr. „kúpeľňa“ | v zákazke | ponúkne skripty s tým slovom – kliknete na ten správny |
| „zapni podlahy a elektroinštaláciu“, „vypni konfigurátor svietidlá“ | v zákazke | zapne alebo vypne konfigurátory; pri „elektro“ sa opýta, či Elektroinštaláciu, alebo Elektrospotrebiče |
| „obývačka 4x5, kúpeľňa 2 × 2,5, výška 2,6“ | v zákazke | pridá miestnosti s rozmermi (dvere, okná a značky zo šablóny miestností) a prepočíta plochy |
| „ponuka“, „výmery“, „otvor ponuku“ | v zákazke | prejde na krok zákazky |
| „choď na cenník“, „zákazky“ | kdekoľvek | prejde na obrazovku |
| „otvor 2026-004“, „otvor zákazku Nováková“ | kdekoľvek | otvorí zákazku (viac zhôd → vyberiete kliknutím) |
| „nová zákazka Byt Nováková“ | kdekoľvek | otvorí Novú zákazku s vyplneným názvom |
| „nová zákazka rekonštrukcia kúpeľne 6 m2 s vaňou a novou dlažbou“ | kdekoľvek | dlhší popis otvorí AI sprievodcu s týmto popisom |
| „zaokrúhli predaj na 9 000 €“ | v skladaní | návrh novej prirážky, **Prijať** / **Zamietnuť** |
| „pridaj maľbu“, „zapni dlažbu“ | v konfigurátore s dlaždicami (Stavba – práca, materiál, Zdravotechnika) | zapne prácu ako klik a ukáže ju v jej kroku |
| „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“, „pridaj wc“ | v Zdravotechnike | pridá kusy veci: počet bez miestnosti podľa návrhu („do každej miestnosti s oknom“), s miestnosťou do nej; vec, ktorá už je, dostane kus („spolu 2 ks“); obrazovka ukáže vec v jej kroku |
| „vyplň zvyčajné počty“ (aj „do spálne“) | v Elektroinštalácii | vyplní zvyčajné počty iba do prázdnych miestností, povie koľko („25 zásuviek, 12 vypínačov …“) a ktoré miestnosti ostali, ako boli; obrazovka ukáže mriežku |
| „pridaj 6 zásuviek do obývačky“, „pridaj 4 zásuvky“ | v Elektroinštalácii | pridá kusy do miestnosti, ukáže mriežku a otvorí nastavenie stĺpca; bez miestnosti sa opýta „Kam mám pridať 4 zásuvky?“ a ponúkne miestnosti zákazky a **Inde** |
| „ulož ako skript Kúpeľňa Novák“ | v zákazke | otvorí Uložiť zákazku ako skript s týmto názvom |
| „text ponuky“, „e-mail klientovi“ | na Ponuke | pripraví text pre klienta (AI), **Kopírovať** |
| „zhrnutie zmien“ | na Ponuke | zhrnie zmeny oproti minulej verzii (bez AI; keď má zákazka aspoň dve verzie) |

Iný príkaz v zákazke (napr. „priprav kúpeľňu“) agent pošle AI: tá navrhne zmenu so starou a novou sumou
a **Prijať** / **Zamietnuť** – nič sa nezapíše, kým neprijmete. Mimo zákazky AI nepoužije.

### Skripty firmy

- Skript je postup vašej firmy, ktorý agent spraví jedným klikom a bez AI: zapne konfigurátory, pridá položky
  z cenníka (s množstvom z výmer, pevným alebo z cenníka), zvolí práce v Stavbe – práca, nastaví prirážku, poznámky,
  termín a splátky. Nič nemaže ani neprepisuje: čo už v zákazke je, preskočí a povie prečo (**Preskočené (N)**);
  keď chýba výmera, pridá ju prázdnu a povie „Doplňte výmeru …“.
- **Uložiť zákazku ako skript** (pod skriptmi v paneli alebo príkaz „ulož ako skript“): okno ukáže **Čo skript
  spraví** – kroky ako vety (položky v rozbalení). Krok vyhodíte krížikom (**Vrátiť** ho vráti), upravíte **Názov
  skriptu** a kliknete na **Uložiť skript**. Ručné položky mimo cenníka, vlastné voľby a opakované položky sa do
  skriptu nedostanú – povie to veta pod krokmi.
- **Uložiť ako skript – nabudúce bez AI:** keď prijmete návrh AI, ktorý sa dá zopakovať (zapnutie konfigurátorov,
  položky z cenníka, prirážka, texty), pod „Prijaté: …“ je pole **Názov skriptu** a toto tlačidlo. Ten istý príkaz
  potom spustí skript bez AI a bez kreditu.
- Skripty upravuje, vypína a maže administrátor v Správe → Agent → Skripty. Čitateľ skripty nevidí.

### Nová zákazka so skriptom

V dialógu **Nová zákazka** je pri prázdnej zákazke riadok **Začať skriptom (nepovinné)** s čipmi skriptov firmy –
nič nie je vybrané. Klik skript vyberie (veta pod čipmi povie, čo spraví), druhý klik výber zruší. **Založiť
zákazku** ju založí aj so skriptom; nad krokom 1 je veta „Zákazka je založená so skriptom …“ a **Vrátiť** (vráti
zákazku do prázdna). Pri Zo vzoru, Z Excelu a sprievodcovi riadok nie je.

### Zvyčajne pridávate (skladanie)

Agent sa bez AI učí z odoslaných ponúk vašej firmy. Keď administrátor prijme jeho návrh „zvyčajne aj“, v paneli Agent
v skladaní sa pod Súvislosťami ukáže **Zvyčajne pridávate**, napr. „K ‚Obklad stien‘ zvyčajne pridávate
‚Silikónovanie‘ (v 5 zo 6 ponúk).“ – **Pridať** položku hneď pridá (**Vrátiť zmenu** ju vráti). Riadok zmizne, keď
položka v konfigurátore je.

## 1. Založte zákazku

1. Na obrazovke **Zákazky** kliknite na **Nová zákazka**.
2. Vyplňte **Názov zákazky** (napr. „Byt Nováková – kúpeľňa“). **Klient** a **Adresa** sú nepovinné – doplniť ich
   môžete aj neskôr (pred odoslaním vám ich pripomenie kontrola).
3. Keď ponuky vystavuje viac firiem (administrátor ich má v Správe → Firmy a ponuka aspoň dve aktívne), je v dialógu
   aj **Ponuku vystavuje** – predvybraná je predvolená firma, inú zvolíte jedným klikom. Platí aj pre **Zo vzoru**
   a **Z Excelu**; sprievodca použije predvolenú firmu (zmeniť ju môžete na Ponuke). S jednou firmou sa na nič nepýta.
   Číslo zákazky je z radu vybranej firmy – s predponou firmy (napr. „AB-2026-001“), ak ju firma v Správe má.
4. Keď firma má skripty, je v dialógu aj **Začať skriptom (nepovinné)** – pozri „Nová zákazka so skriptom“ vyššie.
5. Kliknite na **Založiť zákazku**. Otvorí sa krok 1.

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

Skladáte konfigurátor po konfigurátore. **01 Stavba – práca** sa skladá z dlaždíc práce (časť 4a), **02 Stavba –
materiál** z prác, ktoré sú v 01 (časť 4a2), **03 Zdravotechnika** z vecí po miestnostiach (časť 4a3), ostatné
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
  zákazka, kópie, import, sprievodca, položky z návrhu AI), ich má v rozpočte naživo v zbalenej skupine. Rátajú sa do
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

### 4a2. Stavba – materiál: materiál k prácam

Materiál sa ráta sám z prác v 01 – lepidlo z m² obkladu, hmota z plochy a hrúbky nivelizácie, tvárnice z priečky.

- Hore je pás **Práce zo Stavby – práca** (čipy prác s množstvom, „10 prác · materiál pri 2 z 10“) a **Upraviť práce**
  (otvorí 01). Bez prác veta, že treba najprv zvoliť práce v 01; pri vypnutej 01 veta, že materiál sa neráta.
- **Začnite jedným klikom:** **Materiál ku všetkým prácam** alebo **Iba lepidlá, hmoty a farby** (počet položiek
  a suma vopred). V krokoch sú iba tie, kde je práca, a **Ostatný materiál**.
- **Skupina** („Materiál na obklad stien · 20,24 m² · 120 × 60“) sa zapína klikom na hlavičku. V nej **riadky
  materiálu**: prepínač (vypnutý = „dodá klient alebo netreba“), varianty výrobku s cenou za balenie (pri pridaní sa
  zvolí odporúčaný – napr. Flexibilné pri veľkom formáte – potom sa sám nemení), výpočet slovami („20,24 m² × 5,5 kg
  = 111,32 kg + 10 % rezerva → **5 vriec** po 25 kg“), cena so štítkom (**príklad** = cena z ukážky, overte ju)
  a **Ako sa to ráta** – spotreba a balenie pre túto zákazku (administrátor ich môže **Uložiť do Správy** pre nové
  zákazky). Pod riadkami **Rezerva** 0 / 5 / 10 / 15 %, **Ešte sa hodí** (riadky, ktoré sa nepridajú samé)
  a **+ Vlastný materiál**.
- Keď práca v 01 zanikne (alebo je 01 vypnutá), skupina je **stíšená** – materiál sa neráta, **Odobrať** ju odoberie
  (s Vrátiť). Keď sa práca vráti, skupina ožije.
- Zmena v 01 (napr. hrúbka nivelizácie, priečka na sadrokartón) materiál prepočíta hneď; jedno Vrátiť vráti oboje.
- Rovnaký výrobok vo viacerých skupinách (napr. penetrácia) sa zaokrúhľuje na celé balenia v každej skupine zvlášť.

### 4a3. Zdravotechnika: veci po miestnostiach

Vyberáte veci – **WC závesné, Umývadlo, Sprchový kút, Vaňa, Práčka, Drez, Umývačka, Radiátor …** – a ťuknete, v ktorej
miestnosti sú. Montážne riadky (osadenie, ventily, batéria …) sa z cenníka poskladajú samy.

- Hore je pás **Miestnosti zákazky** („7 miestností · 4 s oknom“, štítky s ikonou okna); **Upraviť miestnosti** rozbalí
  ten istý editor ako v Stavbe – práca. Zákazka bez miestností: veta, že kusy pôjdu pod **Inde**, a **Pridať miestnosti**.
- **Začnite jedným klikom:** **Kompletná zdravotechnika bytu** (28 položiek · 3 008 € pri 7 miestnostiach), **Iba kúpeľňa
  a WC**, **Iba výmena radiátorov**. Keď zákazka nemá miestnosť s oknom, karta povie „Radiátor sa nepridá – zákazka nemá
  miestnosť s oknom“; štart, ktorý by nepridal nič, je stíšený s vetou „Najprv pridajte miestnosť s oknom.“
- **Vypnutá vec** ukazuje „od 141,57 € za kus“ a **+**. Klik ju zapne – prvý kus ide tam, kam patrí (WC do WC, inak do
  kúpeľne; radiátor do prvej miestnosti s oknom), bez miestností pod **Inde**. Zapnutá: „2 ks · spolu 283,14 €“.
- **Kde a koľko:** ťuk na miestnosť pridá jeden kus („Kúpeľňa · 1“), **−** pri nej kus uberie; čip **Inde** je pre kus
  bez miestnosti. Presun = ťuk na novú miestnosť a **−** pri starej. Posledný ubratý kus vec vypne (dole „Vrátiť“).
  Radiátor má návrh **Do každej miestnosti s oknom · 4** – jeden klik dá kus do každej.
- **Voľby ako čipy** (batéria, čo sa s radiátorom robí, typ radiátora s cenou telesa, **Dodá klient**, **+ vlastný**
  radiátor s názvom a cenou za kus).
- **Z čoho sa to skladá:** každý riadok s prepínačom (vypnutý „Neráta sa.“ a koľko by pridal), ľudský názov, pod ním
  položka cenníka, „2 × 18,70 € / ks“ so štítkom (**z cenníka**, **príklad**, **upravené**, **vaša cena**) a suma.
  Prepísaná cena platí pre tú položku v celej Zdravotechnike (ten istý ventil pri WC, umývadle aj dreze).
- **Ešte sa hodí:** riadky, ktoré sa nepridajú samé (Prerobenie prípojky; pri práčke jeden čip pridá ventil aj montáž)
  a **+ Vlastná položka** (názov, cena za kus – ráta sa × počet kusov).
- **+ Pridať ďalšie umývadlo s iným nastavením** – druhý výskyt (iná batéria, iná miestnosť).
- **Rozvody:** paušálom za byt alebo **Podľa počtu pripojení** – počet sa ráta z vecí v ďalších krokoch („4 pripojenia –
  WC závesné 1 · Umývadlo 2 · Drez 1“).
- **Kúrenie:** keď je v Stavbe – práca stierkovanie a maľba, odporúčanie ponúkne **Zložiť a vrátiť · 374,00 €** (radiátory
  sa zložia a vrátia späť).
- **Na záver:** Pomocný materiál, Presun meračov, **Doprava** – bez kilometrov sa v rozpočte neráta (veta to povie).
- Odobratá miestnosť s kusmi: dole „Odobratá miestnosť: WC – 2 kusy prešli pod „Inde““ s **Vrátiť** (kusy sa vrátia);
  suma sa nemení.
- **Pôvodné položky (N):** zákazka, ktorá mala v Zdravotechnike ručné položky (napr. vzorová), ich má v rozpočte naživo
  v zbalenej skupine – rátajú sa do súčtu, ako v Stavbe – práca.
- Administrátor vidí pri upravenej cene, vlastnom radiátore a vlastnej položke tichý **Uložiť do Správy** (ďalšie zákazky
  dostanú novú cenu, voľbu alebo riadok; táto zákazka sa nemení).

### 4a4. Elektroinštalácia: mriežka miestností a zvyčajné počty

Vyplníte, koľko **zásuviek, vypínačov, svetiel a internetových zásuviek** bude v ktorej miestnosti. Krabice, otvory,
káble, prístroje, ističe, sekanie a sadra sa dopočítajú; rovnaké položky cenníka sú v rozpočte jeden riadok
(„krabičky univerzálne 40 ks – zásuvky 25 · vypínače 12 · internet 3“).

- **Začnite jedným klikom:** **Kompletná elektroinštalácia bytu** (34 položiek · 2 969 € pri 7 miestnostiach), **Iba
  výmena zásuviek a vypínačov**, **Kuchyňa s indukčnou doskou** (zákazka bez kuchyne: karta je stíšená s vetou „Zákazka
  nemá kuchyňu.“). Štarty sa ukazujú, kým v Elektroinštalácii nie je nič pridané.
- **Mriežka** (krok Miestnosti): riadky sú miestnosti zákazky a „Inde / mimo miestností“, stĺpce veci; dole **Spolu**.
  Do bunky napíšete počet (focus ostane, šípky hore / dole pridajú a uberú kus, Tab ide na ďalšiu bunku, Enter o riadok
  nižšie) alebo ťuknete **−** / **+**. Na mobile sú miestnosti karty („6 zásuviek · 2 vypínače …“), rozbalená je jedna;
  veci sú nad nimi ako tlačidlá „Zásuvky · 25“.
- **Pás zvyčajných počtov** nad mriežkou: „Zvyčajne býva v takomto byte 25 zásuviek, 12 vypínačov …“ a **Vyplniť
  zvyčajné počty** (vyplní iba prázdne miestnosti; dole „Vyplnené zvyčajnými počtami · Vrátiť“). Prázdna miestnosť má
  v riadku **Navrhnúť**. Čísla nastavuje administrátor v Správe (tichý odkaz **Zvyčajné počty** vidí iba on).
- **Hlavička stĺpca** („Zásuvky – od 29,74 € za kus“ / „25 ks · 743,57 €“) otvorí pod mriežkou nastavenie stĺpca:
  voľby ako čipy s cenou (Nový vývod / Iba výmena prístroja, Betón alebo panel / Sadrokartón, typ vypínača, svietidlo),
  **Z čoho sa to skladá** (riadky s prepínačom a cenou; kábel „[4] m na kus → 100 m × 1,54 €“ – číslo sa dá zmeniť,
  potom **upravené · pôvodne 4 m na kus · pôvodné**), „Spolu za 25 ks · 29,74 € za kus“ a **+ Pridať ďalšie zásuvky
  s iným nastavením** (ďalší stĺpec „Zásuvky · sadrokartón“, odoberie sa krížikom alebo **Odobrať tento stĺpec**).
- **Spotrebiče** (doska, ventilátor, LED pás, TV zásuvka) ako veci v Zdravotechnike; odporúčanie **Trojfázový prívod**
  pri doske. **Rozvádzač a prívod:** nový rozvádzač s ističmi, ktoré sa dopočítajú („7 ks – 1 na každé [4] zásuvky ·
  máte 25“ – číslo v poli sa dá zmeniť). **Sekanie a príprava:** **Pridať oboje** (drážkovanie aj pokládka) a box
  **Káble sa rátajú samy** („CYKY 3Cx2,5 · 100 m – zásuvky 25 × 4 m“). **Na záver:** pomocný materiál (sadra
  „1 na každé [3] krabice“ z krabíc, ktoré naozaj vznikli), cestovné (bez počtu výjazdov sa neráta), odvoz sute.
- **Rozpočet naživo** je po sekciách cenníka (Elektroinštalačný materiál, Rozvádzač, Zásuvky a vypínače,
  Elektromontážne práce, Montáž svietidiel …), pod položkou tlmene „odkiaľ“. Krížik pri zlúčenom riadku ho vypne vo
  všetkých veciach naraz („Odobraté: krabičky univerzálne – zásuvky, vypínače a internet“, jedno **Vrátiť**).
- Zásuvky a vypínače sa predávajú s vlastnou prirážkou z cenníka (38 %), ostatné položky prirážkou konfigurátora.
- Odobratá miestnosť s kusmi: kusy prejdú pod „Inde“, suma sa nemení (**Vrátiť** ich vráti). Zákazka, ktorá mala
  v Elektroinštalácii ručné položky, ich má v rozpočte v zbalenej skupine **Pôvodné položky (N)**.
- Administrátor vidí pri zmenenom čísle (metre na kus, „1 na každých 5“) a pri upravenej cene tichý **Uložiť do
  Správy**; dialóg povie, čo sa uloží („5 m na kus sa uloží do Správy – nové zákazky to budú rátať takto.“). Táto
  zákazka sa nemení.

### 4a5. Podlaha: karty podláh, miestnosti, podložka a lišty

Vyberiete **kartu podlahy** (laminát, vinyl, drevená …) a ťuknete na miestnosti, kam pôjde. Plocha je z miestností
zákazky, rezerva na prerez sa pripočíta, podložka v baleniach a soklové a prechodové lišty sa dopočítajú samy.

- **Začnite jedným klikom:** **Laminát do izieb** (4 položky · 1 474 € pri 7 miestnostiach), **Laminát v celom byte okrem
  kúpeľne a WC**, **Podlaha ako pokládka v Stavbe – práca** (miestnosti, kde sa v Stavbe – práca kladie plávajúca podlaha;
  bez nej je karta stíšená s vetou „V Stavbe – práca sa podlaha nekladie.“). Štarty sa ukazujú, kým v Podlahe nie je
  nič pridané.
- **Pás návrhu:** keď sa v Stavbe – práca kladie plávajúca podlaha, nad kartami je veta „V Stavbe – práca sa kladie
  plávajúca podlaha v miestnostiach … (53,24 m²).“ a tlačidlo **Laminát do tých istých miestností** (jedno Vrátiť);
  keď majú podlahu všetky tie miestnosti, pás zmizne.
- **Karty podláh:** názov, výrobca · dekor · rozmer, cena za m² so štítkom (z cenníka / príklad / vlastná / upravené /
  bez ceny), obrázok položky, ak ho firma nahrala v cenníku. Ťuk pridá podlahu a otvorí jej **blok**; ťuk na pridanú
  kartu blok iba otvorí. Otvorený je jeden blok, ostatné sú zbalené do riadku („Vinyl SPC, klik · Kuchyňa, Chodba ·
  17,35 m² · 499,68 €“), krížik podlahu odoberie (s **Vrátiť**).
- **Blok podlahy:** **Kam pôjde** – čipy miestností s plochou (miestnosť s inou podlahou je tlmená, „Kuchyňa · vinyl“;
  ťuk ju presunie a oznam to povie); **Naraz:** – „Izby · 3“, „Celý byt okrem kúpeľne a WC · 5“, „Ako pokládka
  v Stavbe – práca · 4“; **Rezerva na prerez** – 5 % rovné kladenie, 10 % šikmo alebo vlastná (pole %); **Z čoho sa to
  skladá** – riadok podlahy „46,24 m² + 5 % = 48,55 m² × cena“ s prepínačom (vypnutý = „Neráta sa – napríklad keď to
  kupuje klient sám“, podložka a lišty sa rátajú ďalej). Miestnosť bez rozmerov má na čipe „bez rozmeru“ a ráta sa
  0 m² – rozmery doplníte v **Upraviť miestnosti** v páse hore.
- **+ Iná podlaha:** podlaha, ktorá v cenníku nie je – názov a cena za m² (štítok „vlastná“; bez ceny ju lišta ponúkne
  v „N bez ceny – doplňte“).
- **Krok Podložka a lišty:** odporúčanie **Pridať všetky tri** (podložka, soklové a prechodové lišty naraz). Podložka
  „4 bal – jedno vystačí na [15] m² · podlaha 48,55 m²“ (vinyl s podložkou v sebe sa neráta); soklové lišty „28 ks –
  obvod miestností bez dverí 64,00 m + [5] % · lišta má [2,4] m“ s čipmi **Kde** (ťuk vypne miestnosť, kde lišty
  netreba); prechodové lišty s návrhom „o jednu menej než miestností s novou podlahou“ (− / +, „podľa návrhu“). Zmenené
  číslo má „upravené · pôvodne … · pôvodné“. 15 m² v balení je predpoklad z Excelu – administrátor ho zmení v Správe.
- **Rozpočet naživo** je jedna sekcia cenníka (Materiál), pod položkou tlmene „odkiaľ“ („46,24 m² + 5 %“, „1 bal na
  15 m²“, „obvod 43,60 m + 5 %, lišta má 2,4 m“). Krížik pri podložke alebo lištách odoberie celú dlaždicu (**Vrátiť**).
- V ponuke, PDF a Exceli majú riadky podlahy miestnosti a údaje výrobku (výrobca, dekor, rozmer, kód). Zákazka, ktorá
  mala v Podlahe ručné položky (napr. vzorová), ich má v rozpočte v zbalenej skupine **Pôvodné položky (N)** – suma sa
  nemení. Krok **Výmery** už nepýta „Podlaha – laminát“ (podlaha sa ráta z miestností).
- Administrátor vidí pri upravenej cene, m² v balení, rezerve a dĺžke lišty a pri vlastnej podlahe tichý **Uložiť do
  Správy** („Podložka – jedno vystačí na 12 m²: uloží sa do Správy, nové zákazky to budú rátať takto.“; vlastná podlaha
  pribudne ako nová karta s položkou cenníka). Táto zákazka sa nemení.

### 4b. Ostatné konfigurátory: položky cenníka

Nadpis je názov konfigurátora a pod ním sú **záložky sekcií** (napr.
Príprava · Maliarske · …). Číslo pri záložke hovorí, koľko položiek z nej je v ponuke; bodka znamená, že agent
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
- **Agent** v prvom riadku skontroluje konfigurátor, navrhne chýbajúce ceny (**Prijať** / **Zamietnuť**, **Prijať
  všetky**), pripomenie, čo zvyčajne pridávate (**Pridať**), a vykoná príkaz, napr. „zaokrúhli predaj na 9 000 €“.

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

Agent v takej zákazke nič nemení – pod poľom povie prečo (napr. „Verzia je odoslaná – agent ju nemení. Pre zmeny
vytvorte novú verziu.“). Prechody (napr. „ponuka“) a „otvor <zákazku>“ fungujú; Čitateľ skripty nevidí.

## 8. Účet

Ponuka s vaším menom na spodku bočného panela (na mobile v zásuvke) – aj v zákazke: **Môj účet** (prihlasovacie
údaje, zmena hesla, dvojstupňové overenie, prihlásené zariadenia), **Tmavý režim**, **Odhlásiť sa**.
