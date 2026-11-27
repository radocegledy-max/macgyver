# Návod pre majiteľa a administrátora: nastavenie firmy

Všetko, z čoho rozpočtári skladajú ponuky, sa nastavuje v **Správe** – položka **Správa** v bočnom paneli vľavo
(na mobile v zásuvke, ktorú otvorí tlačidlo ponuky v hornej lište). Zapisuje iba Admin; Rozpočtár vidí v Správe iba
Položky a ceny, Dodávateľov a Jednotky a miestnosti (na čítanie), Čitateľ Správu nevidí. Zmeny platia pre nové
zákazky a pre výber v skladaní – zákazky, ktoré už sú, si svoje položky, ceny a texty nechajú. Každú zmenu nájdete
v **História zmien**. Návod pre rozpočtára je v `docs/moduly/navod.md`.

Keď ste v Správe, sú pod položkou **Správa** v bočnom paneli jej obrazovky v troch skupinách:
**Cenník** – Položky a ceny · Dodávatelia · Ceny a prirážky;
**Konfigurátory** – Konfigurátory · Jednotky a miestnosti;
**Firma** – Firmy a ponuka · Používatelia · Agent · História zmien.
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
  **Väzba na výmeru**, **Popis** (pomáha AI vybrať položku správne, do ponuky nejde), **Interná poznámka**
  a voliteľne prvá cena (**Nákup / MJ** alebo cenník a **Rabat**, **Platí od**). Uloží ju **Pridať do cenníka**;
  obrázok nahráte až potom.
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
- **Dlaždice a voľby** (01 Stavba – práca, 02 Stavba – materiál, 03 Zdravotechnika, 04 Elektroinštalácia a 05 Podlaha, iba administrátor) – ako sa konfigurátor skladá
  v zákazke. Pri 02 je dlaždica **Materiál k práci** (ku ktorej práci z 01 patrí, „Iba pri“), záložky **Riadky
  materiálu** (spotreba z práce ľudskou rečou – z čoho sa počíta, koľko na m² alebo „vystačí na“, násobky, navyše na
  prácu, rezerva, balenie – s náhľadom vety výpočtu na 10 m²; pri položke cenníka v inej jednotke, než v akej riadok
  počíta, veta „skontrolujte cenu“) a **Varianty a rezerva**. Zmena vytvorí novú podobu – rozpracované zákazky ostávajú
  na svojej. Hore je „Naposledy zmenené … (revízia N)“ a koľko zákaziek túto podobu používa. Pod tým kroky (Búranie, Murovanie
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
  - **Veci (03 Zdravotechnika):** karta „od 141,57 € za kus · 5 riadkov“. V Základe zdroj **Kusy po miestnostiach**
    s blokom **Kam ide prvý kus** („1. Najprv miestnosť so značkou wc · 2. Potom kupelna“, „Inak pôjde pod „Inde““
    a náhľad na šablóne miestností), **Bez hlavného riadku – cenu tvoria súčasti**, **Značky dlaždice** (napr.
    pripojenie), návrh **Miestnosti s oknom**. Záložka **Z čoho sa skladá**: riadok s položkou cenníka, **Počet na kus**
    (2 rohové ventily pri umývadle), **Iba pri voľbe** (napr. iba pri stojankovej batérii), **Text čipu Ešte sa hodí**
    pri vypnutom riadku, pravidlo **Počet kusov dlaždíc so značkou** (Rozvody podľa počtu pripojení); pri type radiátora
    cenu určuje riadok Radiátor. Kroky: odporúčanie **Iba keď v inom konfigurátore** (v Stavbe – práca je stierkovanie
    a maľba) s výskytom („Zložiť a vrátiť“ do každej miestnosti s oknom) a textom tlačidla. Rýchly štart: pri veci **Kde**
    (ako pri dlaždici, podľa návrhu, vybrané miestnosti + kusov v každej) s náhľadom kusov. V Textoch „Názov miesta bez
    miestnosti“ (Inde) a **Prepísaná cena platí pre položku cenníka v celom konfigurátore**. Neplatné nastavenie povie
    veta pri poli (to isté miesto dvakrát, vec bez riadkov) a uložiť sa nedá.
  - **Mriežka a zvyčajné počty (04 Elektroinštalácia):** v **Upraviť krok** voľba **Ako sa ukážu veci** – Dlaždice /
    **Mriežka miestností** (riadky miestnosti, stĺpce veci) a **Súhrn riadkov pod krokom** (značka, nadpis a veta boxu
    „Káble sa rátajú samy“). Krok s mriežkou má tabuľku **Zvyčajné počty**: typ miestnosti (značka – pri nej miestnosti
    šablóny, napr. „kupelna · Kúpeľňa“) × veci kroku, posledný riadok **Iná miestnosť**. Pre miestnosť platí prvý typ,
    ktorý má; poradie typov meníte cez ⋯ (pre všetky veci naraz), **+ Typ miestnosti** pridá riadok. Prázdne políčko =
    pre tento typ pravidlo nie je (platí ďalší typ). Náhľad pod tabuľkou sa prepočíta hneď („V novej zákazke so 7
    miestnosťami: 25 zásuviek, 12 vypínačov …“; kým žiadna šablóna nie je „v novej zákazke“, „Na N miestnostiach zo
    šablóny: …“). Vec v mriežke má **Ako sa to volá** (zásuvka / zásuvky / zásuviek – vety v zákazke). Pri riadku:
    **Počet na kus** s jednotkou („4 m na kus“), pri dopočítanom počte **Rátať kusy vecí / Rátať riadky, ktoré
    vzniknú** a **Jeden na každých [ ]** (ističe 1 na každé 4 zásuvky, sadra 1 na každé 3 krabice), **Značky riadku**
    a **Číslo sa dá zmeniť v zákazke**. Odporúčanie má **Pridá aj** (jedno tlačidlo pridá drážkovanie aj pokládku)
    a podmienku „… a jej voľba je Nový vývod“; rýchly štart **Kde: Podľa zvyčajných počtov** (vo všetkých / iba vo
    vybraných miestnostiach), **Pridať iba keď …** a **Veta, keď štart nemá kam** („Zákazka nemá kuchyňu.“). Box
    **Ceny a riadky v zákazke**: **Rovnaké položky v jednom riadku rozpočtu** a **Predaj podľa cenníka**. Odkaz
    **Zvyčajné počty** zo zákazky otvorí rovno krok s tabuľkou.
  - **Vlastná prirážka položky (04):** v Položkách a cenách konfigurátora, ktorý predáva podľa cenníka, má položka
    v sekcii Cena pole **Prirážka: Podľa konfigurátora (10 %) / Vlastná [38] %** s náhľadom predaja a pri cene údaj
    „Predaj / MJ – vlastná prirážka 38 %“. Nová nákupná cena vlastnú prirážku zachová („Predaj bude 1,38 € – vlastná
    prirážka 38 % ostáva.“); zmena prirážky konfigurátora v **Prirážka a zobrazenie** prepočíta iba položky bez
    vlastnej prirážky. Po nasadení majú vlastnú prirážku zásuvky a vypínače (38 %) a hrebeň prepojovací 1F (120 % –
    30,80 € je chyba vzorového Excelu; prepnutím na **Podľa konfigurátora** bude 15,40 € a Kompletná 2 954,00 €).
    V ostatných konfigurátoroch pole nie je – predaj sa tam ráta prirážkou konfigurátora ako doteraz.
  - **Karty výrobkov (05 Podlaha):** pod dlaždicou Podlaha je box **Podlaha: karty na výber (N)** – karty tak, ako ich
    uvidí rozpočtár (obrázok položky, ak ho nahráte v cenníku, inak pokojná plôška s ikonou; výrobca · dekor · rozmer;
    cena za m²; štítok **príklad**; „Ráta sa do: Podložka pod podlahu“). **+ Podlaha z cenníka** otvorí jeden krok:
    vyberiete položku cenníka (alebo **+ Nová položka cenníka** s nákupom – predaj sa dopočíta prirážkou), názov karty
    sa doplní z položky (dá sa zmeniť), krátky názov pre agenta („laminát“) a zaškrtnutie **Ráta sa do Podložka pod
    podlahu** (laminát a drevená áno, vinyl s podložkou v sebe nie); náhľad ukáže kartu. Karta platí pre nové zákazky
    (rozpracované si nechajú pôvodnú podobu). Klik na kartu = úprava alebo **Odstrániť**. Výrobcu, dekor, rozmer, kód
    a obrázok upravíte v cenníku pri položke; pri položke podlahy, ktorú karty ešte neponúkajú, je tam odkaz
    **Ponúknuť v konfigurátore**. Podložka má v súčasti pravidlo **Jedno balenie vystačí na [15] m²** (predpoklad
    z Excelu – nastavte podľa svojej podložky) iba pri kartách so zaškrtnutím; soklové lišty **Rovnaké ako hlavné
    množstvo + [5] % · Jeden kus na [2,4] m** z obvodu miestností bez dverí; prechodové lišty o jednu menej než
    miestností. V paneli dlaždice Podlaha záložka **Návrhy**: čipy **Naraz:** (text, ktoré miestnosti – so značkou
    a „okrem miestností so značkou“, slová pre agenta; náhľad nad šablónou „Izby · 3: Obývačka, Spálňa, Detská izba“),
    **Návrh z iného konfigurátora** (plávajúca podlaha v Stavbe – práca: tabuľka „Laminát → Laminát HOME Classic …“,
    veta a tlačidlo pásu, frázy agenta) a **Vety v bloku** („Pod túto podlahu patrí podložka …“). Rýchly štart vie
    **Kde: Ako v konfigurátore Stavba – práca**; box **Ceny a riadky v zákazke** má **Rozpočet naživo po sekciách
    cenníka** a **Údaje výrobku do ponuky**. Zostavy Podlahy (napr. „Laminátová podlaha – materiál“) ostávajú v Správe,
    v Skladaní Podlahy sa nedajú použiť – môžete ich deaktivovať.
  - **Uložiť do Správy zo zákazky:** administrátor vidí v konfigurátore zákazky pri vlastnej voľbe (napr. formát
    90 × 90 za 50 €), vlastnej práci a upravenej cene tichý odkaz **Uložiť do Správy**. Malé okno povie, čo sa uloží
    („Voľba „90 × 90“ (90 × 90 cm) pribudne v Správe – ďalšie zákazky ju ponúknu.“); voľba sa pridá do Dlaždíc
    a volieb s položkou cenníka, cena ide do cenníka. Zákazka, z ktorej ste ukladali, sa nemení. V Zdravotechnike aj
    pri upravenej cene riadku (nová cena položky cenníka), vlastnom radiátore (nová voľba typu s položkou) a vlastnej
    položke veci (nový riadok veci, ponúkne sa v „Ešte sa hodí“). V Elektroinštalácii aj pri zmenenom čísle pravidla
    („5 m na kus sa uloží do Správy – nové zákazky to budú rátať takto.“, „1 na každých 5 zásuviek …“; keď Správa už to
    číslo má, povie „Správa už má tieto hodnoty – nič sa nezmenilo.“) a pri cene položky s vlastnou prirážkou (nákup
    ostane, zmení sa prirážka položky – okno to povie číslami; to isté povie „Aktualizovať cenník touto cenou“ pri
    položke v tabuľke). V Podlahe aj pri m² v balení podložky („Podložka – jedno vystačí na 12 m²: …“), rezerve a dĺžke
    lišty („Soklová lišta – rezerva 8 % …“, „… lišta má 2,5 m …“) a pri vlastnej podlahe (pribudne ako nová karta
    s položkou cenníka).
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

### Agent
Tri záložky: **Skripty** · **Zvyklosti** (číslo = čakajúce návrhy) · **AI a kredit**. Hľadať (Ctrl K) nájde každú
záložku aj zvlášť (napr. „kredit“); stará adresa Správa → AI vedie na AI a kredit. Rozpočtár a Čitateľ obrazovku
nevidia – rozpočtár skripty spúšťa a ukladá v paneli Agent v zákazke (`docs/moduly/navod.md`).

**Skripty** – postupy firmy, ktoré agent spraví jedným klikom a bez AI:
- Tabuľka **Skript** (názov, popis, počet krokov, tichý štítok odkiaľ vznikol – „zo zákazky“, „z AI“, „zo
  zvyklostí“, prípadne „vypnutý“ alebo „treba opraviť“), **Použitý** („3-krát · naposledy 24. 11. 2026“, „zatiaľ
  nepoužitý“) a **Aktívny** – prepínač platí hneď, oznam má **Vrátiť**; vypnutý skript agent neponúka ani nespustí
  príkazom. Pod tabuľkou počet („3 skripty · 1 vypnutý“). Kým firma skripty nemá, je tu veta, ako vznikajú (v zákazke
  Agent → „Uložiť zákazku ako skript“, návrh v Zvyklostiach, tlačidlo **Nový skript**).
- **Klik na riadok** otvorí detail skriptu (**‹ Agent** späť; pod nadpisom použitie, odkiaľ vznikol a „Naposledy
  zmenené …“):
  - **Názov a popis** – uloží ich **Uložiť**. Názov je čip skriptu v paneli Agent; dva skripty ho mať nesmú.
  - **Kroky** – každý krok ako veta: „Zapnúť konfigurátory: Stavba – práca a …“, „Pridať 4 položky do …“ (rozbalenie
    **Položky (4)** s množstvom slovami – „vždy 1 ks“, „z výmery …“), „Rýchly štart „Kúpeľňa“ v Stavba – práca“ alebo
    „Zvoliť 7 prác v …“ (**Práce (7)**), „Prirážka …: 25 %“, „Texty …: poznámky“. Pri kroku **Upraviť**, šípky hore
    / dole a krížik (odstrániť) – každá zmena platí hneď a oznam má **Vrátiť**; jediný krok sa odstrániť nedá.
    Položky, ktoré už nie sú v cenníku konfigurátora, označí štítok „… sa preskočí“.
  - **Pridať krok** (aj **Upraviť**) otvorí panel kroku. Pri novom kroku najprv **Čo má krok spraviť** (nič nie je
    vybrané): **Zapnúť konfigurátory** (zaškrtnutím; skript nič nevypína), **Pridať položky z cenníka** (konfigurátor,
    potom **Pridať položku z cenníka** s hľadaním a pri každej položke **Množstvo** – *Ako v cenníku*, *Pevné
    množstvo* alebo *Z výmery zákazky* s **Kódom výmery** a **Koeficientom** – 1,1 = rezerva 10 %; poradie šípkami),
    **Pridať zostavu** (zostavy konfigurátora), **Rýchly štart** (iba keď ho niektorý konfigurátor má), **Nastaviť
    prirážku** (v %) a **Texty ponuky** (zaškrtnete **Poznámky**, **Termín** alebo **Splátky** – ostatné texty
    zákazky ostanú). Uloží **Pridať krok** / **Uložiť krok**, **Zrušiť** nič nezmení. Práce uložené zo zákazky sa tu
    neupravujú – môžete ich nahradiť rýchlym štartom.
  - **Spúšťacie frázy** – vety, ktoré skript spustia aj bez presného názvu (napr. „kúpeľňa štandard“): **Nová fráza**
    + **Pridať**, krížik pri fráze ju odoberie (najviac 10). Bez fráz skript spustí jeho názov.
  - **Stav** – prepínač **Aktívny**, **Vytvoriť kópiu** (kópia „… (kópia)“ s rovnakými krokmi, bez fráz; otvorí sa
    jej detail) a **Zmazať skript** – jediná otázka „Zmazať skript „…“ natrvalo?“ s **Zmazať natrvalo** / **Nechať**.
    Zákazky, v ktorých sa skript použil, sa nezmenia; ak ho chcete iba skryť, vypnite ho.
- **Nový skript** (vpravo hore na záložke Skripty) – **Názov skriptu**, **Krátky popis (nepovinný)**, kroky a frázy;
  uloží ho **Založiť skript**.

**Zvyklosti** – návrhy, ktoré agent bez AI našiel v odoslaných ponukách (posledná odoslaná verzia každej zákazky
okrem vzorovej a archivovaných). Rozbor beží sám po každom odoslaní ponuky; **Prepočítať** ho spustí hneď
(„Prepočítané – 2 nové návrhy.“), dole je „Naposledy prepočítané …“. Kým nie sú odoslané aspoň 3 ponuky, obrazovka
povie „Agent sa učí z odoslaných ponúk. Zatiaľ sú 2 – návrhy pribudnú od 3.“
- Druhy návrhov (štítok): **Skript** – položky konfigurátora, ktoré dávate do ponuky spolu (nový skript „Zvyčajné
  položky – <konfigurátor>“, rozbalenie **Čo skript spraví**); **Zvyčajne aj** – „K „A“ zvyčajne aj „B““ a množstvo
  B; **Prirážka** – prirážka konfigurátora býva iná než predvolená; **Texty ponuky** – poznámky, termín alebo splátky
  píšete rovnako (**Navrhované** / **Doteraz**); **Opakovaný príkaz** – príkaz, ktorý ste s AI prijali aspoň dvakrát.
- **Dôkaz** „v 5 zo 6 ponúk“: v 5 odoslaných ponukách sa to opakovalo zo 6, v ktorých bol tento konfigurátor (pri
  „zvyčajne aj“ zo 6 ponúk s položkou A). **Z ktorých ponúk (n)** rozbalí zákazky s odkazmi. Pri opakovanom príkaze
  je namiesto dôkazu „Prijatý s AI N-krát“.
- Kedy návrh vznikne: skript – aspoň 2 položky, každá aspoň v 3 ponukách a v 60 % ponúk s konfigurátorom; zvyčajne
  aj – spolu aspoň v 3 ponukách a v 80 % ponúk s položkou A (nie pri položke, ktorá je v ponukách tak či tak);
  prirážka a texty – rovnaké aspoň v 3 ponukách a v 60 % a iné než predvolené.
- **Prijať** platí hneď (oznam s **Vrátiť**): skript pribudne v Skriptoch; „zvyčajne aj“ sa stane pravidlom, ktoré
  agent v skladaní pripomenie; prirážka alebo texty sa stanú predvolenými v konfigurátore (dostanú ich nové zákazky,
  existujúce sa nezmenia). **Upraviť a prijať** (iba skript) otvorí editor s predvyplnenými krokmi – uloží ho
  **Uložiť a prijať**. **Zamietnuť** – návrh sa už nevráti, ani po **Prepočítať** (hneď po zamietnutí ho **Vrátiť**
  vráti medzi čakajúce). Prijatý skript, ktorý ste medzitým upravili, **Vrátiť** nezmaže – zmažte ho v Skriptoch.
- **Pravidlá „zvyčajne aj“** pod návrhmi – tabuľka Pravidlo · Dôkaz · **Aktívne** (prepínač s **Vrátiť**); vypnuté
  pravidlo agent v skladaní nepripomína.

**AI a kredit** – hore „Tento mesiac: 41 úloh bez AI (skripty a pravidlá), 6 s AI.“ (skripty a pravidlá kredit
nemíňajú; príkazy, ktorým agent nerozumel, sa nerátajú). Pod tým **AI** – **Zapnúť AI v celej aplikácii** a denné
limity tokenov a nákladov na používateľa (prázdne = bez limitu), uloží ich **Uložiť nastavenia AI**; aj s vypnutou
AI bežia skripty a pravidlá agenta. **Pripojenie** – **Kľúč Claude API** (zobrazí sa iba, či je nastavený) a **Model**;
**Spotreba** po používateľoch. Vypnutie pre jednu zákazku je v jej Údajoch (**Klient a adresa** → **Upraviť** →
**AI pre túto zákazku**).

### História zmien
Kto, kedy a čo zmenil (stará → nová hodnota) – zákazky aj Správa. Filtre **Zákazka**, **Kto** a **Druh zmeny**,
obdobie **Od** / **Do** pod **Viac filtrov**; staršie záznamy cez **Staršie** / **Novšie** pod tabuľkou.

## Ako overiť, že zmeny platia

1. **Nová zákazka** → krok 1: predvybrané sú iba konfigurátory s „Predvybraný v novej zákazke“, skrytá dlaždica chýba.
2. Krok 3: konfigurátor má nové sekcie (záložky), ceny, obrázky a zostavy; Ponuka má texty, logo a údaje firmy,
   ktorá ju vystavuje (predvolenej, ak ste pri zákazke inú nevybrali).
3. **História zmien** → **Kto** = vy: každá zmena so starou a novou hodnotou.
