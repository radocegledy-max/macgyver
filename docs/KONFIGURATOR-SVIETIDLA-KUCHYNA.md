# Dynamické konfigurátory 10 „Svietidlá“, 12 „Drez, batéria a vybavenie kuchyne“, 14 „Elektrospotrebiče“ – návrh stavby (kolo k17, skupina N4)

Stav k 28. 11. 2026. Zadanie: `…/podklady/k17/NAVRH-N4.md` (koncept R1 – R5) a spoločná časť
`…/podklady/k17/SPOLOCNE-NAVRH.md` (S1 – S14). Kód som čítal vo vetve `k17-n4` (= `main` a4cc3a3, konfigurátory 01 – 05
postavené). Dáta: cenník a vzorová zákazka zo súborov koordinátora (`cennik-06-18.txt`, `vzorova-zakazka-06-18.txt`)
a niekoľko SELECT nad kópiou `macguyver_stavba_test` (`q.sh`): `nastavenie_modulu`, `katalog_polozka`, `katalog_cena`,
`zostava`, `sablona_miestnosti`, miestnosti a položky vzorovej zákazky. Nič som nespúšťal okrem vlastného skriptu
kontrolných súm `…/podklady/k17/n4/sumy.mjs` (presné zlomky nad BigInt, bez balíkov). Čo je označené
**neoverené**, som v kóde nedohľadal alebo by to treba vyskúšať behom.

Skratky:
- **karta** – voľba cenového parametra dlaždice s `kartyVolieb` nakreslená ako karta výrobku (05);
- **vec** – dlaždica so zdrojom `kusyVMiestnostiach` (kusy po miestnostiach a „Inde“, 03 / 04);
- **karta veci** – nové: dlaždica s `kartyVolieb` **a** zdrojom `kusyVMiestnostiach` (10 Svietidlá);
- **prepojenie** – `Dlazdica.prepojenie` (05 → 01), návrh z iného konfigurátora, iba na čítanie (S5);
- **odporúčanie z iného** – `Odporucanie.zKonfiguratora` (03 → 01), podmienka nad iným konfigurátorom.

Moduly: `svietidla` (poradie 10, prirážka 0,5), `drez-bateria-a-vybavenie-kuchyne` (12, prirážka 0,2),
`elektrospotrebice` (14, prirážka 0,25) – všetky skupina `interier`, žiadna nemá definíciu ani zostavu (overené v kópii
DB: tabuľka `zostava` má 6 zostáv, žiadnu pre 10 / 12 / 14).

---

## 1. Zhrnutie

**Čo sa stavia**

- Tri definície v `konfigurator_definicia` nad tým istým jadrom (S1), všetky s `predajZCennika`, `prepisPodlaPolozky`
  a `udajeDoRiadku` (k16) – **bez SQL migrácie** (nové polia sú voliteľné v JSONB definície, vlastné prirážky
  a nové položky sú riadky existujúcich tabuliek).
- **10 Svietidlá** – krok „Svietidlá“: **karty typov svietidiel** z cenníka (7 typov – plafoniéra 10 W a 30 W, bodové,
  dve závesné, závesné s dvoma textilnými tienidlami ako jedna sada, nástenné kúpeľňové) + „+ Iné svietidlo“; ťuk na kartu
  otvorí blok **„Kde a koľko“** (kusy po miestnostiach ako 03). Pás **„V Elektroinštalácii sú vývody pre svetlá …“**
  navrhne svietidlá do tých istých miestností **s tými istými počtami** a typom podľa typu svetla v 04, pri „Stropné“
  podľa značky miestnosti (kúpeľňa a WC → nástenné kúpeľňové, kuchyňa → bodové, inak plafoniéra). Krok „LED pásy“:
  dve veci (LED pás, LED pás do kúpeľne) – pásy po miestnostiach, metre „m na pás“ upraviteľné, napájací zdroj na pás.
- **12 Drez, batéria** – jeden krok „Drez a batéria“: tri veci (Drez, Batéria, Odpadkový kôš pod drez) do kuchyne, typ
  drezu a batérie čipmi s cenou naživo (vzor 03 umývadlo / radiátor). Odporúčanie z 03 („montuje sa kuchynský drez“),
  z 13 (kuchynská linka – podľa N5) a vnútorné (kôš k drezu).
- **14 Elektrospotrebiče** – kroky „Kuchyňa“, „Kúpeľňa“, „Doprava“: veci (umývačka 60 / 45 cm, rúra, indukčná doska,
  odsávač, chladnička, mikrovlnka; práčka, sušička), každá s čipom modelu a „+ iný model“; „Vynáška a doprava“ raz na
  zákazku s odporúčaním. Odporúčania z 03 (umývačka, práčka) a zo 04 (indukčná doska).
- **Päť všeobecných schopností jadra** (§6): J-N4-1 prepojenie s kusmi po miestnostiach (M), J-N4-2 voľba podľa značky
  miestnosti a „nenavrhovať“ v prepojení (S), J-N4-3 karty veci (M), J-N4-4 „Naraz:“ pri kartách veci (S, odložiteľné),
  J-N4-5 frázy rýchleho štartu pre agenta (S). 12 a 14 nepotrebujú nič nové – stavajú sa celé z dnešných schopností.
- Naplnenie: **9 nových položiek** s cenou „príklad“ (3 + 3 + 3), **8 vlastných prirážok** (4 v 10, 4 v 14) cez
  existujúci `doplnVlastnePrirazky`, 0 v 12; dve položky „LED pás …“ (ks, bez ceny) sa **nemenia** (§3.2, §11 bod 1).
- Zlatá sada na cent (§3.4, §4.4, §5.4) a kontrola Excelu: **10 → 983,61 €**, **12 → 653,35 €**, **14 → 2 798,58 €**
  (vzorová zákazka zadaná v konfigurátore dá ten istý predaj ako Excel).

**Čo sa nestavia:** mriežka miestnosti × typy svetla (vybral som karty – §3.1), živá väzba na 04 / 03 (S5), LED pás
v metroch po miestnostiach na desatiny (pásy celé + „m na pás“), dávkovač saponátu a kombinovaná rúra (otázka
§11), montáž v 12 (montuje inštalatér v 03 a stolár v 13 – Excel montáž v 12 nemá), prepis zostáv (pre 10 / 12 / 14
žiadne nie sú), skript s ručne rozmiestnenými kusmi kariet presne na miestnosť (veta ako k14).

**Najväčšie riziká**

1. **Karty dnes nevedia kusy.** `pridajKartuStartu` / `pridajDoKariet` (`volby.ts:370`, `:495`) zlučujú iba
   `Vyskyt.miestnosti` – výskyt veci (miestnosti `[]`) by štart **zahodil**; `uberKus` (`akcie.ts:813`) a
   `nastavKusyVMiestnosti` (`akcie.ts:946`) pri 0 kusoch výskyt odoberú a kartu zrušia; `kartyVolieb` v pohľade
   (`pohlad.ts:2042`) píše „zatiaľ bez miestností“ aj pri kusoch pod „Inde“. J-N4-3 musí všetky štyri miesta opraviť
   naraz, inak 10 nefunguje.
2. **Prepojenie dnes kusy nečíta.** `vyskytySPrepojenia` (`volby.ts:179`) berie `v.miestnosti` – svetlá 04 (vec v mriežke)
   majú kusy v `rozmiestnenie`, takže pás 10 by bol vždy prázdny (J-N4-1).
3. **Poradie seedu a odporúčanie z 13.** 12 sa plní pred 13; odporúčanie „zKonfiguratora 13“ by `overDefiniciu` so
   `zdroje` odmietol (13 ešte nemá definíciu) a seed by ho vynechal s hlásením (vzor `odporucaniaSChybou`). Treba buď
   plniť 13 pred 12, alebo druhý prechod krížových odkazov (rozhodne koordinátor – §11 bod 6).
4. **Miestnosti vzorovej zákazky v DB nemajú značky šablón po k15**: WC = `mokra, izba` (bez `wc`), Chodba = bez značky.
   Zlatá sada nad značkami zo spoločnej časti (Chodba `chodba`) dá pri štarte „Podľa elektroinštalácie“ 526,21 €, nad
   miestnosťami vzoru v DB 453,70 € (04 dá Chodbe 1 svetlo namiesto 3). E2E musí značky zadať (§3.4).
5. **`e2e/k4-asistent.spec.ts:123`** berie Svietidlá ako konfigurátor bez definície (AI položka do sekcie, záložky) –
   po seede 10 padne (§9.2, S13 rieši skupina 18).

---

## 2. Spoločné pre všetky tri konfigurátory

### 2.1 Princíp (S1, S2, S4)

- Dlaždice všetkých troch sú **veci po miestnostiach** (zdroj `kusyVMiestnostiach`; jediná výnimka je „Vynáška
  a doprava“ s vypínačom) – miestnosti stačia s názvami a značkami, **rozmery netreba** (krok 2 Výmery netreba; pás
  miestností bez plôch „7 miestností“ – `pasMiestnosti(definicia)` dá `plochy: false`, `okna: false`, ako 04). Zákazka
  bez miestností: všetko ide pod „Inde“ (03), pás prepojenia a štarty podľa miestností sú stíšené.
- `predajZCennika: true` (S2): položky s predajom, ktorý nezodpovedá prirážke modulu, dostanú pri prvom naplnení
  `vlastna_prirazka` spoločným pomocníkom `doplnVlastnePrirazky` (`definicie-seed.ts:651` – **už je všeobecný**, iba ho
  zavolať s kódom modulu, kópiu netreba). Riadok s takou položkou ide ako `own`, ostatné `inherit`.
- `prepisPodlaPolozky: true` – prepísaná cena platí pre položku v celom module (karta, čip, riadok ukazujú to isté).
- `udajeDoRiadku: true` – výrobca, popis, typ, rozmer a kód položky idú do generovaného riadku (ponuka, XLSX „popis“
  pri Svietidlách – `lib/export/xlsx/rozlozenie.ts:96`); ručné položky vzoru ich majú, nový konfigurátor nesmie dať
  horšiu ponuku (k16 §10.1 bod 2). 14 údaje v cenníku nemá – nič sa nestane.
- Každý modul má v cenníku **jednu sekciu** (`Svietidlá`, `Drez, batéria a vybavenie kuchyne`, `Elektrospotrebiče`) –
  sekcia riadkov = sekcia položky (vzor 03 / 04), nové položky do tej istej sekcie. Rozpočet naživo ide **po krokoch**
  (`rozpocetPoSekciach` netreba – jedna sekcia by kroky zlepila).
- Texty definícií: `{ vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti',
  vlastnaPraca: 'Vlastná položka', inde: 'Inde' }` (03 / 04).
- Nič podľa kódu modulu ani kódov miestností – iba značky (`kuchyna`, `mokra`, `kupelna`, `izba`, `obyvacka`,
  `vonkajsia`) a tvar definície (S3).

### 2.2 Výstup 01 – 05 sa nemení

Všetky nové polia sú voliteľné a uplatnia sa **iba pri novom tvare** (karta veci, prepojenie medzi vecami,
`podlaMiestnosti`, `null` v mapovaní, `RychlyStart.frazy`). 05 má prepojenie plocha → plocha a karty z miestností – jeho
výstup ostáva bajtovo rovnaký (zlaté sady 05, `snimka-0102`, `snimka-03`, `snimka-04` bez prepísania odtlačkov).

---

## 3. 10 Svietidlá

### 3.1 Rozhodnutie: karty s kusmi, nie mriežka (R1)

| | Mriežka miestnosti × typy (04) | Karty typov + „Kde a koľko“ (navrhujem) |
|---|---|---|
| čo vidí rozpočtár | 7 miestností × až 7 stĺpcov typov (stĺpec = výskyt, typ volí hlavička) – 49 buniek, pri 390 px vodorovné rolovanie | 7 kariet s názvom, výrobcom, cenou za kus (a obrázkom, keď ho firma nahrá); otvorený jeden blok s počítadlami miestností |
| výber výrobku | typ sa volí v hlavičke stĺpca – bez výrobcu a obrázka | karta je výrobok (05) – výrobca, popis, cena „za kus“ |
| návrh zo 04 | po stĺpcoch, typ voľbou hlavičky | jedna voľba = jedna karta → prepojenie mapuje typy 04 na karty (dnešný tvar `Prepojenie`) |
| „+ Iné svietidlo“ | nový stĺpec s vlastnou voľbou | karta vlastnej voľby (05 – existuje) |
| nové v jadre | zvyčajné počty po typoch (nie po dlaždici) | J-N4-3 (karty veci) |

Mriežka je pri 11 položkách cenníka tabuľka na odklikávanie (meradlo S). Karty dávajú to, čo rozpočtár naozaj volí –
**aký výrobok** – a počty vypĺňa po jednom type. Vyberám karty.

### 3.2 Rozhodnutie: LED pás (R1)

- V cenníku sú „LED pás kúpeľňa“ a „LED pás izba“ – **MJ `ks`, bez záznamu ceny** (overené v DB: 0 záznamov
  `katalog_cena`), vo vzore po 1 ks. `doplnMjPoloziek` dopĺňa iba **prázdnu** MJ (`definicie-seed.ts:347`), MJ `ks` by
  ostala – cena „príklad“ za meter na položke s MJ `ks` by v Cenníku aj v ručnom použití znela „16,50 € / ks“ (chyba).
- Preto **dve nové položky v metroch** (IP20 a IP65) + **napájací zdroj** (ks) s cenou „príklad“; staré dve položky sa
  **nemenia** (ostanú v cenníku bez ceny, vzor ich má ako pôvodné položky; test `lib/ai/moduly.db.test.ts` ráta 2 položky
  Svietidiel bez ceny – ostane). Zadávateľ ich môže deaktivovať (otázka §11.2 bod 1).
- Tvar: **vec „LED pás“** – kusy = počet pásov po miestnostiach (prvý do kuchyne), súčasť „LED pás“ = pásy × **[2] m na
  pás** (`hlavne.krat`, upraviteľné v zákazke – vzor „4 m na kus“ káblov 04), súčasť „Napájací zdroj“ = 1 na pás. Druhá
  vec „LED pás do kúpeľne“ (IP65, prvý do kúpeľne, 1,5 m na pás). Rôzne dĺžky = „+ ďalší LED pás s inou dĺžkou“
  (opakovanie – vlastné „m na pás“ výskytu). Desatinné metre po miestnostiach zdroj nevie a netreba ich (pás sa ráta
  na pásy, ako ho firma ráta v Exceli a v 04 – montáž 2 ks).

### 3.3 Ako to vidí rozpočtár (S12)

**Rám a pás miestností.** Nadpis „Svietidlá“, Vrátiť (Ctrl Z), ⋯ (`HlavickaRamu`, `PonukaDynamicka`). Pás
miestností „7 miestností“ so štítkami mien, bez plôch a okien (`PasMiestnosti`, `suhrnMiestnostiBezPloch(…, false)`),
„Upraviť miestnosti“ otvorí editor miestností (03 / 04).

**Začnite jedným klikom** (kým nie je nič pridané – `nicNiePridane`):

| Karta štartu | Popis (engine) | Stíšená, keď … (veta) |
|---|---|---|
| Svietidlá podľa elektroinštalácie (`prepoj`) | „3 položky · 526 €“ (pri 04 „Kompletná“) | v 04 nie sú svetlá v miestnostiach – „V Elektroinštalácii zatiaľ nie sú svetlá v miestnostiach.“ |
| Jedno svietidlo do každej miestnosti (`svetlo`) | „2 položky · 243 €“ | zákazka nemá miestnosti – „Zákazka zatiaľ nemá miestnosti.“ |
| Jedno svietidlo do každej miestnosti a LED pás v kuchyni (`ledpas`) | „4 položky · 309 €“ | ako vyššie; bez kuchyne veta „LED pás sa nepridá – zákazka nemá vhodnú miestnosť“ (`nepridane`) |

(Ikony existujú.) Štart iba pridáva, jedna dávka, oznam „Nastavené: …“ s Vrátiť.

**Kroky** (`KrokyKonfiguratora`): „Svietidlá“ · „LED pásy“ so sumou kroku.

**Krok 1 „Svietidlá“ – otázka „Aké svietidlá pôjdu do ktorej miestnosti?“**

1. **Pás návrhu z Elektroinštalácie** (`PasPrepojenia`, iba keď 04 má svetlá v miestnostiach, kde 10 ešte nič nemá):
   „V Elektroinštalácii sú vývody pre svetlá v miestnostiach Obývačka 2, Kuchyňa 3, Spálňa 2, Detská izba 2, Kúpeľňa 3,
   WC 1 a Chodba 3 (16 svetiel).“ Tlačidlo (vedľajšie): **„Plafoniéra, bodové a nástenné do tých istých miestností“**.
   Ťuk → oznam „Plafoniéra LED 10 W: Obývačka 2×, Spálňa 2×, Detská izba 2×, Chodba 3× · Bodové stropné GU10:
   Kuchyňa 3× · Nástenné kúpeľňové IP44: Kúpeľňa 3×, WC · Vrátiť“; pás zmizne. Keď niektoré miestnosti už svietidlo
   majú: „… aj v miestnostiach Kúpeľňa 3 a WC 1 (4 svetlá).“ a navrhnú sa iba tie.
2. **Karty** (`KartyVolieb`; od 640 px šírky boxu dve vedľa seba, užšie jedna pod druhou; 05):

   | Karta (názov voľby) | 2. riadok (údaje položky, najviac 2 riadky) | Cena | Štítok |
   |---|---|---|---|
   | Plafoniéra LED 10 W | Rendl · Stropná kruhová LED plafoniera … 10W 800 lm Ra 80 | 36,26 € / ks | – |
   | Plafoniéra LED 30 W | Rendl · Stropná kruhová LED plafoniera … LED 30W 3000K | 86,25 € / ks | – |
   | Bodové stropné GU10 | NOWODVORSKI · Šírka 9.00cm · Výška 11.00cm · … | 25,75 € / ks | – |
   | Závesné Ø 33 cm | NOWODVORSKI · Priemer 33.00cm · … IP20 | 54,92 € / ks (bublinka „Presne 54,916 €“) | – |
   | Závesné malé Ø 13 cm | IDEAL LUX · Priemer: 130 mm · … | 53,00 € / ks | – |
   | Závesné s dvoma textilnými tienidlami | Rendl · Závesné svietidlo s centrálnou stropnou základňou … | 297,32 € / ks (sada: základňa, 2 tienidlá, 2 difuzéry) | – |
   | Nástenné kúpeľňové IP44 | NOWODVORSKI · Materiál pochrómovaná oceľ, sklo · … IP44 | 30,67 € / ks | – |
   | + Iné svietidlo (čiarkovaná) | „Ak nie je v cenníku – zadáte názov a cenu za kus“ | – | – |

   Vzorka: obrázok položky, keď ho firma nahrala (dnes žiadna – overené `obrazok_id` null), inak pokojná plôška
   s ikonou `svetlo`. Pridaná karta: „✓“ a „5 ks · 181,28 €“, bez kusu „pridaná · zatiaľ nikde“.
3. **Ťuk na kartu** bez výskytu pridá svietidlo **bez kusu** (nič sa nehádá) a otvorí jeho blok pod kartami
   (nadpis „Pridané svietidlá“); ťuk na pridanú kartu iba otvorí blok (05, UKS 4). Jeden blok otvorený naraz.
4. **Blok svietidla** (`BlokKarty` pre kartu veci):
   - hlavička: vzorka, názov, „7 ks · spolu 253,79 €“ (bez kusu „zatiaľ nikde“), ✕ (odoberie svietidlo, oznam
     s Vrátiť); zbalený riadok „Plafoniéra LED 10 W · Spálňa 2×, Detská izba 2×, Chodba 3× · 7 ks · 253,79 €“;
   - **„Kde a koľko“** (`KdeAKolko` z 03): čip za každú miestnosť v poradí a „Inde“, každý s − n +; tichá veta pri
     prázdnom bloku „Ťuknite na + pri miestnosti, kam svietidlo pôjde.“; pod tým **„Naraz:“** (J-N4-4) – „Izby · 4“,
     „Kúpeľňa a WC · 2“, „Každá miestnosť · 7“, „Ako svetlá v Elektroinštalácii · 5“ (iba keď 04 navrhuje túto kartu;
     čísla nad miestnosťami vzoru). Ťuk na „Naraz:“ dá po 1 kuse do každej miestnosti výberu, ktorá v tejto karte kus
     ešte nemá („Ako svetlá …“ = počty zo 04); `aria-pressed`, keď všetky kus majú;
   - **„Z čoho sa to skladá“**: hlavný riadok (prepínač „ráta sa“ – vypnutý „Neráta sa – napríklad keď to kupuje klient
     sám.“), „Prisadené stropné – LARISA R 12“, „7 ks ×“ [36,255] €, suma; pri karte s tienidlami pod ním súčasti
     „Textilné tienidlá – 2 na kus“ a „Difuzéry – 2 na kus“ s prepínačmi (`SucastiVyskytu` z 03); „pôvodná“ a „Uložiť
     do Správy“ pri prepísanej cene (Admin).
5. **„+ Iné svietidlo“** → formulár Názov („napr. Luster Maria“) + Cena za kus (€) → karta „vlastná · zadaná v tejto
   zákazke“ (05 `VlastnaVolba` vo variante karty, Enter pridá, Esc zruší).

**Krok 2 „LED pásy“ – otázka „Bude niekde LED pás?“**

- **Odporúčanie zo 04** (iba keď 04 má zapnutý LED pás a 10 nemá žiadny): „V Elektroinštalácii sa zapája LED pás –
  materiál k nemu sa ráta tu.“ [Pridať · 66,00 €] (`Odporucania`).
- Dlaždice vecí (`DlazdicaVeci`): **LED pás** („od 66,00 € za kus“) a **LED pás do kúpeľne** („od 64,50 € za kus“).
  Ťuk zapne vec s 1 pásom v predvolenej miestnosti (kuchyňa / kúpeľňa; bez nej „Inde“) a otvorí editor:
  „Kde a koľko“ (Kuchyňa 1) · „Z čoho sa to skladá“: „LED pás 24 V s hliníkovým profilom, IP20 – Kuchyňa“ –
  **„1 pás × [2] m na pás = 2 m“** × 16,50 €, „Napájací zdroj pre LED pás 24 V, 60 W – Kuchyňa“ – 1 ks × 33,00 €;
  pri zmenenom čísle „upravené · pôvodne 2 · pôvodné · Uložiť do Správy“ (k15 `naKusRiadku`). Päta „Spolu za 1 ks ·
  66,00 € za kus“. „+ ďalší LED pás s inou dĺžkou“ pridá výskyt s vlastným číslom metrov.
- „+ Vlastná položka“ na konci kroku (`VlastnaPraca`).

**Rozpočet naživo** (bočný panel 1 440, dialóg 1 024, hárok 390): dva kroky, riadky „Prisadené stropné – LARISA R 12 –
Obývačka 2×, Spálňa 2×, Detská izba 2×, Chodba 3× · 9 ks × 36,26 € · 326,30 €“, ✕ s Vrátiť; „Pôvodné položky (11)“
vo vzorovej zákazke. Spodná lišta „Spolu bez DPH“.

**Šírky.** 1 440: karty 2 × 4, blok pod nimi, rozpočet vpravo; 1 024: karty po dvoch (hranica `@container` 640 px – k16
fáza C bod 4), rozpočet v dialógu; 390: karty pod sebou, blok pod kartami, „Kde a koľko“ v jednom stĺpci čipov, ciele
≥ 44 px, bez vodorovného pretečenia. 2. riadok karty zalomí na 2 riadky (`line-clamp-2`), presný text v `title`.

### 3.4 Definícia (tabuľka)

Sekcia všetkých riadkov **„Svietidlá“**. `‹…›` = položka cenníka podľa názvu (`kat`), `«…»` = nová položka (`nova`).

| Krok | Dlaždica (ikona) | Zdroj množstva | Parametre a voľby | Súčasti / riadky (kľúč · pravidlo) | Položka · predaj / MJ |
|---|---|---|---|---|---|
| `svietidla` „Svietidlá“ – „Aké svietidlá pôjdu do ktorej miestnosti?“, bez „Vlastná položka“ | **`svietidlo`** Svietidlo (`svetlo`), karty `typ`, nadpis „Pridané svietidlá“, opakovanie „ďalšie svietidlo“, prepojenie na 04, návrhy „Naraz:“ | `kusyVMiestnostiach`, `predvolene: []` (karta bez kusu) | `typ` (cena, predvolená `plafon`, vlastná „Iné svietidlo“ – názov a cena): `plafon` Plafoniéra LED 10 W · `plafon30` Plafoniéra LED 30 W · `bodove` Bodové stropné GU10 · `zavesne` Závesné Ø 33 cm · `zavesneMale` Závesné malé Ø 13 cm · `tienidla` Závesné s dvoma textilnými tienidlami · `nastenne` Nástenné kúpeľňové IP44 | `:hl` Σ kusov ks, názov [položka, miestnosti] | ‹Prisadené stropné – LARISA R 12› 36,255 · ‹Stropné prisadené – RENDL LARISA R 30› 86,25 · ‹Stropné – NOWODVORSKI EYE 8930 + zdroj› 25,75 (`own`) · ‹Závesné stropné – NOWODVORSKI WORKS 6612 + zdroj› 54,9159999983 (`own`) · ‹Závesné stropné – IDEAL LUX 232690 A-LINE SP1 D13› 53,0000000011 (`own`) · ‹Doplnky k závesnému svietidlu – KOMBIX 2 + svetelný zdroj 2ks G13026› 113,175 · ‹Nástenné kúpeľňové – NOWODVORSKI BRAZOS 6948 + zdroj› 30,666 (`own`) |
| | | | | `:tienidlo` Textilné tienidlá – `hlavne krat 2`, iba pri `typ = tienidla` | ‹Závesné stropné tienidlo – RENDL DOUBLE KOMBIX 2 R11553› 75 |
| | | | | `:difuzer` Difuzéry – `hlavne krat 2`, iba pri `typ = tienidla` | ‹Doplnky k závesnému svietidlu – DIFFUSER R 40› 17,07 |
| `led` „LED pásy“ – „Bude niekde LED pás?“, „Vlastná položka“ | **`ledpas`** LED pás (`ledpas`), bez hlavného riadku, opakovanie „ďalší LED pás s inou dĺžkou“, tvary pás / pásy / pásov | `kusyVMiestnostiach` [`kuchyna`] | – | `:pas` LED pás – `hlavne krat 2` (upraviteľné „m na pás“), MJ m · `:zdroj` Napájací zdroj – `hlavne` | «LED pás 24 V s hliníkovým profilom, IP20» 16,50 · «Napájací zdroj pre LED pás 24 V, 60 W» 33,00 |
| | **`ledpasKupelna`** LED pás do kúpeľne (`ledpas`) | `kusyVMiestnostiach` [`kupelna`] | – | `:pas` `hlavne krat 1.5` (upraviteľné), MJ m · `:zdroj` `hlavne` | «LED pás 24 V s hliníkovým profilom, IP65» 21,00 · «Napájací zdroj …» 33,00 |

Odporúčanie kroku `led`: podmienka `{ vsetky: [{ nie: { dlazdica: 'ledpas' } }, { nie: { dlazdica: 'ledpasKupelna' } }] }`,
`zKonfiguratora: { modul: 'elektroinstalacia', podmienka: { dlazdica: 'led' } }`, text vyššie, dlaždica `ledpas`.

Prepojenie (J-N4-1, J-N4-2):

```ts
prepojenie: {
  modul: 'elektroinstalacia', dlazdica: 'svetla', podla: 'svietidlo', parameter: 'typ',
  // 04: strop „Stropné“ (neutrálna) · zaves · nast · pris · bez „Bez montáže – iba vývod“
  volby: { zaves: 'zavesne', nast: 'nastenne', pris: 'plafon', bez: null },      // null = nenavrhovať (J-N4-2)
  podlaMiestnosti: [{ znacka: 'mokra', volba: 'nastenne' }, { znacka: 'kuchyna', volba: 'bodove' }],  // „Stropné“ podľa miestnosti
  inak: 'plafon',
  veta: 'V Elektroinštalácii sú vývody pre svetlá', tlacidlo: '{volby} do tých istých miestností',
  frazy: ['svetla podla elektriky', 'svietidla podla elektriky', 'svetla podla elektroinstalacie', 'svietidla podla elektroinstalacie'],
}
```

Návrhy „Naraz:“ (J-N4-4): `izby` „Izby“ (`soZnackou izba okrem mokra, kuchyna`, slová „izby, izieb, izbach“) · `mokre`
„Kúpeľňa a WC“ (`soZnackou mokra`) · `vsetky` „Každá miestnosť“ (`vsetky`, „kazdej miestnosti“) · `elektro` „Ako svetlá
v Elektroinštalácii“ (`podlaPrepojenia`).

Náčrt (pomocníci `volba`, `vCena(id, nazov, katalog, x)`, `vec`, `riadok` ako 03 / 05; `MAT` = `{ material: true }`, `M` =
`{ miestnosti: true }`):

```ts
const tienidla: PodmienkaVyskytu = { parameter: 'typ', je: ['tienidla'] }
const svietidlo = dlazdica({ id: 'svietidlo', nazov: 'Svietidlo', ikona: 'svetlo', mj: 'ks', nazovHlavnej: 'Svietidlo',
  mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [] },
  parametre: [{ typ: 'cena', id: 'typ', nazov: 'Svietidlo', podmienka: null, predvolena: 'plafon', pravidlo: null, ukazCenu: false,
    vlastna: { druh: 'nazovCena', text: 'Iné svietidlo', znacky: [] },
    volby: [vCena('plafon', 'Plafoniéra LED 10 W', kat('Prisadené stropné – LARISA R 12'), { kratko: 'plafoniéra' }),
            vCena('plafon30', 'Plafoniéra LED 30 W', kat('Stropné prisadené – RENDL LARISA R 30'), { kratko: 'veľká plafoniéra' }),
            vCena('bodove', 'Bodové stropné GU10', kat('Stropné – NOWODVORSKI EYE 8930 + zdroj'), { kratko: 'bodové' }),
            vCena('zavesne', 'Závesné Ø 33 cm', kat('Závesné stropné – NOWODVORSKI WORKS 6612 + zdroj'), { kratko: 'závesné' }),
            vCena('zavesneMale', 'Závesné malé Ø 13 cm', kat('Závesné stropné – IDEAL LUX 232690 A-LINE SP1 D13'), { kratko: 'malé závesné' }),
            vCena('tienidla', 'Závesné s dvoma textilnými tienidlami', kat('Doplnky k závesnému svietidlu – KOMBIX 2 + svetelný zdroj 2ks G13026'), { kratko: 'závesné s tienidlami' }),
            vCena('nastenne', 'Nástenné kúpeľňové IP44', kat('Nástenné kúpeľňové – NOWODVORSKI BRAZOS 6948 + zdroj'), { kratko: 'nástenné' })] }],
  sucasti: [sucast({ id: 'tienidlo', nazov: 'Textilné tienidlá', nazovRiadku: [MAT, M], cena: katalog('Závesné stropné tienidlo – RENDL DOUBLE KOMBIX 2 R11553'), mnozstvo: { druh: 'hlavne', krat: '2' }, podmienka: tienidla }),
            sucast({ id: 'difuzer', nazov: 'Difuzéry', nazovRiadku: [MAT, M], cena: katalog('Doplnky k závesnému svietidlu – DIFFUSER R 40'), mnozstvo: { druh: 'hlavne', krat: '2' }, podmienka: tienidla })],
  nazovRiadku: [MAT, M], opakovanie: { pridatText: 'ďalšie svietidlo' },
  kartyVolieb: { parameter: 'typ', nadpis: 'Pridané svietidlá' }, navrhyMiestnosti: NAVRHY_10, prepojenie: PREPOJENIE_10 })
```

Rýchle štarty:

| id · názov (ikona) | Výskyty | `bezMiesta` | `frazy` (J-N4-5) |
|---|---|---|---|
| `elektro` Svietidlá podľa elektroinštalácie (`prepoj`) | `svietidlo` `podlaPrepojenia` | „V Elektroinštalácii zatiaľ nie sú svetlá v miestnostiach.“ | – (frázy nesie prepojenie) |
| `jedno` Jedno svietidlo do každej miestnosti (`svetlo`) | `svietidlo` {typ: plafon} `bezZnaciek mokra, vonkajsia` · `svietidlo` {typ: nastenne} `soZnackou mokra` | „Zákazka zatiaľ nemá miestnosti.“ | „svetlo do kazdej miestnosti“, „svietidlo do kazdej miestnosti“ |
| `jednoLed` Jedno svietidlo do každej miestnosti a LED pás v kuchyni (`ledpas`) | ako `jedno` + `ledpas` `soZnackou kuchyna` | ako `jedno` | – |

Kusy štartu: výber miestností bez množstva = 1 kus v každej (`rozmiestnenieStartu`, `volby.ts:165`); „podľa prepojenia“
= počty 04 (J-N4-1). Balkón (`vonkajsia`) sa v štarte vynechá – vonku treba IP44 a firma v cenníku vonkajšie svietidlo
nemá (otázka §11.2 bod 4).

Vlastné prirážky (seed, `doplnVlastnePrirazky`): IDEAL LUX A-LINE **0,4285714286** (53,00 z 37,10 – na 2 ani 4 miesta
nedá presne), BRAZOS **0,25**, WORKS **0,2497951752** (54,916 z 43,94), EYE **0,25**. Ostatných 5 položiek s cenou má
predaj presne × 1,5 (`inherit`).

### 3.5 Generátor – hraničné prípady

Generátor sa pre 10 **nemení** (vec s hlavným riadkom a súčasťami s podmienkou je dnešný tvar; hlavný riadok pri veci
dnes žiadna definícia nemá – **neoverené behom**, kryje to zlatá sada).

| Prípad | Správanie |
|---|---|
| zákazka bez miestností | karta pridá svietidlo bez kusu, „Kde a koľko“ má iba „Inde“; pás prepojenia sa neukáže (kusy 04 pod „Inde“ sa nenavrhujú – J-N4-1); štarty stíšené vetami §3.3; LED pás ide pod „Inde“ |
| miestnosť bez rozmerov | nerozhoduje (svietidlá rozmery nepotrebujú) |
| zaniknutá miestnosť | kusy sa zlúčia pod „Inde“ s vetou „1 kus pod „Inde“ je z odobratej miestnosti.“ (03 `zlucZaniknute`); prepojenie ju nenavrhne |
| karta bez kusu | výskyt ostáva (karta „pridaná · zatiaľ nikde“), žiadny riadok; „−“ na poslednom kuse kartu **nezruší** (J-N4-3) – zruší ju ✕ |
| vypnutý riadok | prepínač hlavného riadku (`hlavnyVypnuty`) – svietidlo sa neráta, kusy ostanú; súčasti tienidiel majú vlastné prepínače |
| položka bez ceny / neaktívna | karta „— / ks“ + „doplňte“, riadok „bez ceny“, skok na pole ceny v bloku (05 `cielPolozky`) |
| vlastná voľba („Luster Maria“, 180 €) | karta „vlastná“, cena z prepisu `svietidlo.typ.x-…`, riadok „Luster Maria – Obývačka“, „Uložiť do Správy“ = nová voľba + položka (k16) |
| viac výskytov | jedna karta = jeden výskyt (akcie); LED pásy – viac výskytov s vlastným „m na pás“ |
| 04 vypnutý / bez svetiel / iba „Bez montáže – iba vývod“ | pás zmizne, štart `elektro` stíšený, „Naraz: Ako svetlá …“ sa nekreslí |
| 04 „Stropné“ v kúpeľni / kuchyni / inde | nástenné kúpeľňové / bodové / plafoniéra (`podlaMiestnosti`, potom `inak`) |
| 04 závesné v kuchyni | závesné Ø 33 cm (mapovanie má prednosť pred pravidlom miestnosti) |
| miestnosť už má svietidlo v 10 | prepojenie ju nenavrhne (iba pridáva); veta „aj v miestnostiach …“ pri ostatných |
| štart do pridanej karty | iba miestnosti, kde karta kus nemá (nič sa nezdvojí – J-N4-3) |

**Čo testovať** (`lib/kalkulacia/konfigurator/svietidla.test.ts` nad `lib/testy/svietidla.ts`): zlatá sada §3.6
(každý riadok, súčet, počty riadkov, odhady štartov); sada s tienidlami (3 riadky, 297,315 € za kus); karta bez kusu
bez riadku; vypnutý hlavný riadok so zapnutými súčasťami; vlastná karta; zaniknutá miestnosť; LED pás „m na pás“
2 → 2,4 (39,60 €); prepojenie nad stavom 04 z `lib/testy/elektroinstalacia.ts` (štart „Kompletná“) vrátane voľby
`bez`, závesného v kuchyni a zákazky bez WC (495,54 €).

### 3.6 Zlatá sada a kontrola Excelu (S10)

Nad `MIESTNOSTI_VZORU_01` so značkami zo spoločnej časti (Obývačka `izba, obyvacka` · Kuchyňa `kuchyna, izba` · Spálňa,
Detská izba `izba` · Kúpeľňa `mokra, kupelna, izba` · WC `mokra, izba, wc` · Chodba `chodba`). Stav 04 = štart
„Kompletná elektroinštalácia bytu“ (zvyčajné počty svetiel: WC 1, Kúpeľňa 3, Kuchyňa 3, Obývačka 2, izby 2, Chodba 3 –
spolu 16, voľba „Stropné“). Vypočítané `…/podklady/k17/n4/sumy.mjs`.

| Stav | Riadky (množstvá) | Spolu bez DPH |
|---|---|---|
| A štart „Svietidlá podľa elektroinštalácie“ | 3 – plafoniéra 9 · bodové 3 · nástenné 4 | **526,21 €** (presne 526,209) · štart „3 položky · 526 €“ |
| B štart „Jedno svietidlo do každej miestnosti“ | 2 – plafoniéra 5 · nástenné 2 | **242,61 €** (242,607) · „2 položky · 243 €“ |
| C štart „… a LED pás v kuchyni“ | 4 – plafoniéra 5 · nástenné 2 · LED pás 2 m · zdroj 1 | **308,61 €** (308,607) · „4 položky · 309 €“ |
| D vzorová zákazka (Excel) | 9 – malé závesné 2 · nástenné 2 · závesné 1 · bodové 2 · plafoniéra 9 · sada s tienidlami 1 (= KOMBIX 1, tienidlo 2, difuzér 2) · plafoniéra 30 W 1 | **983,61 €** (presne 983,608000000408) |
| E A + v Obývačke sada s tienidlami a plafoniéra 30 W namiesto 2 plafoniér + LED pás kuchyňa 2,4 m + LED pás kúpeľňa | 11 | **974,36 €** (974,364) |
| F jedna sada s tienidlami (cena karty) | 3 | **297,32 €** (297,315) |
| G A v zákazke bez WC | 3 – plafoniéra 9 · bodové 3 · nástenné 3 | 495,54 € |
| H A nad miestnosťami vzoru v kópii DB (WC `mokra, izba`, Chodba bez značky → 04 dá Chodbe 1) | 3 – plafoniéra 7 · bodové 3 · nástenné 4 | 453,70 € |

**Kontrola Excelu:** hárok „Svietidlá“ – 4 položky `fixed` (53 · 30,666 · 54,916 · 25,75), 7 `inherit` (× 1,5),
2 LED pásy bez ceny; predaj 983,608 → **983,61 €** (`excel.md` §0 tabuľka). Konfigurátor dá tie isté množstvá ako
9 riadkov s cenou (LED pásy vzoru sú bez ceny – v konfigurátore sa nezadajú) – štyri pevné ceny idú ako `own`
s vlastnou prirážkou, riadky sa líšia o menej ako 1·10⁻⁸ € (IDEAL LUX 106,00000000212, WORKS 54,915999998288), súčet
983,608000000408 → **983,61 € na cent**. Vzorová zákazka po nasadení: **11 pôvodných položiek, 983,61 €** bez zmeny.

### 3.7 Rozhranie – prvok po prvku

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| rám, Vrátiť, ⋯, kroky, spodná lišta, rozpočet naživo | existuje | `HlavickaRamu`, `KrokyKonfiguratora`, `SpodnaListaDynamicka`, `RozpocetNazivo` |
| pás miestností bez plôch | existuje | `PasMiestnosti` (`plochy: false` – definícia bez zdroja z miestností) |
| rýchle štarty so stíšením | existuje | `RychleStarty`, `rychleStarty` v pohľade (jadro J-N4-1 pre `podlaPrepojenia` s kusmi) |
| **pás návrhu z 04 s počtami** | rozšíriť | `PasPrepojenia` bez zmeny; text z `pasPrepojenia` (J-N4-1): miestnosti s počtom a súčet s tvarom zdroja („16 svetiel“) namiesto m² |
| **karty s cenou za kus** | rozšíriť | `KartyVolieb` bez zmeny; `kartyVolieb` v pohľade: cena karty veci = `cenaJednehoKusu` („297,32 € / ks“), suma „7 ks · 253,79 €“ / „pridaná · zatiaľ nikde“ (J-N4-3); 2. riadok bez zalomení (`udajePolozky` zlúči `\s+` – 05 údaje zalomenia nemajú, výstup 05 rovnaký) + `line-clamp-2` |
| „+ Iné svietidlo“ | existuje | `VlastnaVolba` vo variante karty, text „Ak nie je v cenníku – zadáte názov a cenu za kus“ (MJ z dlaždice) |
| **blok karty veci** | rozšíriť | `BlokKarty` (`EditorKarty.tsx:62`): pri zdroji kusy namiesto `KamPojde` → `KdeAKolko` (03), pod hlavným riadkom `SucastiVyskytu` (súčasti s podmienkou); veta prázdneho bloku z `malym(dl.nazov)` |
| „Naraz:“ pri kusoch | rozšíriť | čipy ako 05 (`navrhyKarty`), klik = `pridajMiestnosti` pre vec (J-N4-4) |
| hlavný riadok s prepínačom | existuje | `HlavnyRiadokKarty` (05) – množstvo „7 ks ×“ |
| dlaždice LED pásov, editor veci, „m na pás“ | existuje | `DlazdicaVeci`, `EditorVeci`, `PoleNaKus` (04 káble) |
| odporúčanie zo 04 | existuje | `Odporucania` (`zKonfiguratora`) |
| ikony | existujú | `svetlo` (dlaždica a plôška karty), `ledpas`, `prepoj` – nové netreba |

Selektory pre agenta ako 05: karta `[data-rz="karta"][data-dlazdica="svietidlo"][data-volba]`, blok
`[data-rz="vyskyt"][data-vyskyt]`, čip kusu `CipKusu` (03).

### 3.8 Správa (S8)

**Editor už vie** (k16): „Zoznam / Karty výrobkov“ v Základe dlaždice, box „Svietidlo: karty na výber (7)“ s pridaním
karty z cenníka (`KartyVyrobkov.tsx` – text tlačidla podľa názvu dlaždice – **neoverené**, či nie je napevno „Podlaha“),
podmienka súčasti „Iba pri voľbe …“, „Počet na kus“ s „Číslo sa dá zmeniť v zákazke“ (LED pás), záložka „Návrhy“
(Naraz, prepojenie s tabuľkou mapovania, vety), rýchle štarty s „Kde“, „Ako v konfigurátore …“ a náhľadom, odporúčanie
„Iba keď v inom konfigurátore“, box „Ceny a riadky v zákazke“, „Uložiť do Správy“.

**Najmenšie doplnenie:**

1. **Prepojenie** (`NavrhyDlazdice.tsx:175 PrepojenieEditor`): v riadku mapovania „Pri voľbe Bez montáže – iba vývod
   navrhnúť: [nenavrhovať ▾]“ (`null`, J-N4-2); pod tabuľkou blok **„Keď voľba tam nemá pár – podľa miestnosti“**: riadky
   „Miestnosť so značkou [mokrá ▾] → [Nástenné kúpeľňové IP44 ▾]“, „+ pravidlo“, ↑↓ poradie (prvá zhoda), veta „Ostatné
   miestnosti → [Plafoniéra LED 10 W ▾]“ (= `inak`). Náhľad nad šablónami („Kúpeľňa → Nástenné kúpeľňové IP44 · Kuchyňa →
   Bodové stropné GU10 · Obývačka, Spálňa … → Plafoniéra LED 10 W“). Hláška pri prepojení plochy s kusmi (§6 J-N4-1).
2. **Rýchly štart** (`RychleStarty.tsx`): pole „Frázy pre agenta“ ako pri odporúčaní (k16 B2 bod 4 – normalizované po
   opustení poľa) – J-N4-5.
3. Karty veci v náhľade Správy: cena karty „za kus“ (`kartyNahladu` – vzorec ako pohľad).

Správa → Cenník: pole „Prirážka: podľa konfigurátora / vlastná“ sa pri Svietidlách ukáže samo (`predajZCennika`, k15 B2);
Admin uvidí vlastnú prirážku 42,86 % pri IDEAL LUX. Zostavy 10 nie sú – nič sa nerozbije.

### 3.9 Agent, AI, skripty (S7)

| Fráza / miesto | Dnes / treba | Ako |
|---|---|---|
| „pridaj plafoniéru do spálne“, „pridaj 3 bodové do kuchyne“, „pridaj nástenné do kúpeľne a WC“ | **treba (S)** | `DlazdicaPrikazu.karty` (k16) dá kandidátov podľa názvov a `kratko` volieb; pri **karte veci** vykoná `pridajKusy(…, { kusy, miestnosti, volby: { typ } })` (`akcie.ts:877` nájde výskyt karty podľa voľby) namiesto `pridajKartu` + `pridajMiestnosti`. Veta „Pridané: Plafoniéra LED 10 W – Spálňa (spolu 3 ks).“; obrazovka otvorí blok karty (`ukazanieZmeny`) |
| „pridaj svietidlo“ / „pridaj plafoniéru“ bez miestnosti | **treba (S)** | karta veci nemá predvolené miesto → otázka „Kam mám pridať plafoniéru?“ s čipmi miestností, „Inde“ a návrhov „Naraz:“ (k15 / k16); čip zopakuje príkaz |
| „pridaj plafoniéru do izieb“, „… do každej miestnosti“ | **treba** | slová návrhov „Naraz:“ (`navrhyMiestnosti[].slova`) – 1 kus do každej (J-N4-4) |
| „svetlá podľa elektriky“, „svietidlá podľa elektroinštalácie“ | funguje po J-N4-1 | `prepojenie.frazy` → `pridajPodlaPrepojenia` (k16); bez 04 „V Elektroinštalácii zatiaľ nie sú svetlá …“ |
| „svetlo do každej miestnosti“ | **treba (J-N4-5)** | fráza štartu `jedno` = klik na štart |
| „pridaj LED pás do kuchyne“, „pridaj 2 LED pásy“ | funguje | pravidlo vecí k14 (`pridajZPrikazu`); „3 metre LED pásu“ sa nehádá – veta „Metre na pás upravíte v konfigurátore.“ (B3) |
| AI `navrhni_prace` | **treba (S)** | karta veci: `volby.typ` = karta, `miestnosti` + `kusy` ako pri veciach (k14); tá istá karta dostane kusy, nová voľba = nová karta; schéma nástroja bajtovo rovnaká |
| text pre AI (`textKonfiguratorovPrac`) | **treba (malé)** | jedna veta „karta veci: voľba Svietidlo = karta, kusy po miestnostiach“; blok 10 **≈ 1 100 znakov ≈ 0,33 – 0,4 tis. tokenov** (odhad zo 05: 1 197 znakov / 4 dlaždice), iba keď je 10 v zozname; bloky 01 – 05 a schéma bajtovo rovnaké |
| „Uložiť zákazku ako skript“ (`zo-zakazky.ts`) | **treba (S)** | karta veci: výskyt štartu s voľbou karty; kusy presne ako prepojenie → `podlaPrepojenia`; inak miestnosti vymedzené značkami (+ počet v každej) ako k14; inak `Nezahrnute` („ručné rozmiestnenie pri 2 svietidlách“); vlastná karta → „uložte ju do Správy“ (k16); LED pásy ako veci k14, upravené „m na pás“ → `Nezahrnute.upravy` |
| krok skriptu `rychlyStart` | funguje | spustenie dá `ine` (k16) – `podlaPrepojenia` podľa 04 tej zákazky |

### 3.10 Prepojenia a súvislosti (S5)

- **04 → 10 (prepojenie s kusmi):** §3.4, návrh, nie väzba – po pridaní sa pri zmene 04 nič nemení; pás sa znova
  ukáže iba pre miestnosti, kde 10 nič nemá.
- **04 → 10 LED pás:** odporúčanie z iného konfigurátora (§3.4), nie prepojenie – 04 ráta pásy, 10 metre.
- **Súvislosť k12 `svietidla-montaz`** (`lib/ai/suvislosti.ts:236`) funguje bez zmeny: generované riadky („Prisadené
  stropné – LARISA R 12 – …“) spustia pravidlo („prisaden“), montáž hľadá v 04. Riadky „Doplnky k závesnému …“ sa
  vylučujú („doplnk“). „Pridať prácu“ (k12) ju v 10 neponúkne – montáž patrí do 04 (poznámka ako dnes).
- **Navrhujem (B3, S, odložiteľné):** súvislosť prepojenia po miestnostiach (vzor k16 `suvislostiPrepojenia`): „V Kuchyni
  sú 3 svietidlá, ale v Elektroinštalácii tam nie je žiadny vývod pre svetlo.“ (odkaz „Otvoriť Elektroinštaláciu“).

### 3.11 Ponuka a exporty (S9)

Generované riadky sú bežné položky – kód netreba meniť. `udajeDoRiadku` prenesie popis, výrobcu a kód (ako ručné
položky vzoru – „Ďalšie údaje“ v ponuke, XLSX stĺpec „popis“). `own` riadky (4 položky) – PDF predaj / MJ na 4 miesta
(„53,0000“, „54,9160“), XLSX vzorec s prirážkou. Kontrola pred odoslaním nájde „príklad“ pri LED páse a zdroji.

---

## 4. 12 Drez, batéria a vybavenie kuchyne

### 4.1 Rozhodnutie: veci s čipmi, nie karty (R2)

Kuchyňa má zvyčajne **jeden** drez a **jednu** batériu – rozpočtár volí typ (2 – 3 možnosti), nie zbiera výrobky. Tri
dlaždice vecí s čipmi typu a cenou naživo sú vzor 03 (umývadlo s batériou, radiátor s typom) a **nepotrebujú nič nové
v jadre**. Karty by dali tri mriežky kariet pod sebou a potrebovali J-N4-3. Údaje výrobku (Blanco · silgranit/biela ·
1000 × 510 mm) ukáže riadok v „Z čoho sa to skladá“ (`RiadokMaterialu` – slot pod názvom, k16) a ponuka.

Košový systém je **samostatná dlaždica** (nie súčasť drezu) – je viditeľný, dá sa pridať aj bez drezu a štart „Kuchynský
drez so všetkým“ ho zapne. Dávkovač saponátu nepridávam (otázka §11.2 bod 5; dá sa pridať ako „Vlastná položka“).

Montáž: Excel ju v 12 nemá – drez a batériu montuje inštalatér (03: „Montáž kuchynských drezov …“, „Montáž batérie …
drezovej“), kôš osadí stolár s linkou (13 „Montáž, vynáška a doprava“). 12 je čistý materiál.

### 4.2 Ako to vidí rozpočtár (S12)

- Rám „Drez, batéria a vybavenie kuchyne“, pás miestností (bez plôch).
- **Začnite jedným klikom:** „Kuchynský drez so všetkým · 3 položky · 554 €“ (ikona `drez`), „Iba batéria · 1 položka ·
  90 €“ (ikona `bateria`). Bez kuchyne sa veci dajú pod „Inde“ (štart nie je stíšený – drez sa ráta aj tak).
- Jeden krok **„Drez a batéria“** – otázka **„Čo pôjde ku kuchynskému drezu?“**
- **Odporúčania** (`Odporucania`, najviac dve naraz):
  - zo 03 (montuje sa drez, 12 nemá drez ani batériu): „V Zdravotechnike sa montuje kuchynský drez – drez a batéria sa
    rátajú tu.“ [Pridať drez a batériu · 444,05 €];
  - z 13 (kuchynská linka podľa N5, 12 nemá drez): „Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa
    rátajú tu.“ [Pridať · 553,55 €];
  - vnútorné (drez je, kôš nie): „K drezu sa zvyčajne hodí odpadkový kôš do skrinky.“ [Pridať · 109,50 €].
- **Dlaždice** (`DlazdicaVeci`): **Drez** („od 102,00 € za kus“), **Batéria** („od 90,00 € za kus“), **Odpadkový kôš pod
  drez** („od 109,50 € za kus“ – formát vecí 03). Ťuk na vypnutú dlaždicu zapne vec s 1 kusom v kuchyni (prvá miestnosť
  so značkou `kuchyna`, inak „Inde“), hlavička „1 ks · spolu 354,05 €“ a otvorí editor (`EditorVeci`); ťuk na hlavičku
  zapnutej ju odoberie s oznamom „Odobraté: Drez · Vrátiť“ (bez potvrdzovacej otázky):
  - Drez: „Kde a koľko“ (Kuchyňa 1, Inde); **„Drez“** čipy (`ParameterVolby`, `ukazCenu`): „Granitový s malou vaničkou,
    100 × 51 cm · 354,05 €“ · „Nerezový jednodrez s odkvapom · 102,00 € príklad“ · „+ iný drez“ (názov a cena); „Z čoho
    sa to skladá“: „Drez s vaničkou vľavo – Kuchyňa“ 1 ks × 354,048 € (pod názvom „Blanco · silgranit/biela · 1000 × 510
    mm“); päta „Spolu za 1 ks · 354,05 € za kus“;
  - Batéria: čipy „Stojanková páková · 90,00 € príklad“ · „S vyťahovacou sprškou · 168,00 € príklad“ · „Sklopná pod okno ·
    189,80 €“ · „+ iná batéria“;
  - Odpadkový kôš: „Kde a koľko“, riadok „Košový systém s krytom – Kuchyňa“ (Blanco · čierna · 600).
- „+ Vlastná položka“ (dávkovač, sifón …) na konci kroku.
- Rozpočet naživo: jeden krok, 3 riadky; „Pôvodné položky (3)“ vo vzore.
- Šírky: 1 440 tri dlaždice v rade; 1 024 dve; 390 pod sebou; editor veci ako 03.

### 4.3 Definícia (tabuľka)

Sekcia **„Drez, batéria a vybavenie kuchyne“**. Všetky tri dlaždice: vec, `kusyVMiestnostiach` [`kuchyna`], bez hlavného
riadku (cenu nesie súčasť – vzor 03 radiátor), bez opakovania.

| Krok | Dlaždica (ikona) | Parametre a voľby | Súčasť (kľúč · pravidlo) | Položka · predaj / MJ |
|---|---|---|---|---|
| `drez` „Drez a batéria“ – „Čo pôjde ku kuchynskému drezu?“, „Vlastná položka“ | **`drez`** Drez (`drez`) | `typ` (cena, `ukazCenu`, predvolená `granit`, vlastná „iný drez“): `granit` Granitový s malou vaničkou, 100 × 51 cm · `nerez` Nerezový jednodrez s odkvapom | `:drez` Drez – `hlavne`, cena podľa `typ`, názov [položka, miestnosti] | ‹Drez s vaničkou vľavo› 354,048 · «Drez nerezový jednodrez s odkvapom» 102,00 |
| | **`bateria`** Batéria (`bateria` – nová) | `typ` (predvolená `stojankova`, vlastná „iná batéria“): `stojankova` Stojanková páková · `sprska` S vyťahovacou sprškou · `okno` Sklopná pod okno | `:bateria` Batéria – `hlavne`, cena podľa `typ` | «Drezová batéria stojanková páková» 90,00 · «Drezová batéria s vyťahovacou sprškou» 168,00 · ‹Vodovodná batéria pod okno› 189,7992 |
| | **`kos`** Odpadkový kôš pod drez (`kos` – nová) | – | `:kos` Košový systém – `hlavne` | ‹Košový systém s krytom› 109,50 |

Voľby čipov sú bez položky (cenu nesie mapa súčasti – `overDefiniciu`, `definicia.ts:903`). Predvolená batéria je
všeobecný typ (S3) – „Sklopná pod okno“ je typ z jedného bytu (drez pod oknom), ostáva voľbou.

Odporúčania kroku:

```ts
{ podmienka: { vsetky: [{ nie: { dlazdica: 'drez' } }, { nie: { dlazdica: 'bateria' } }] },
  zKonfiguratora: { modul: 'zdravotechnika', podmienka: { dlazdica: 'drez' } },
  text: 'V Zdravotechnike sa montuje kuchynský drez – drez a batéria sa rátajú tu.', dlazdica: 'drez', aj: [vs('bateria')], tlacidlo: 'Pridať drez a batériu' }
{ podmienka: { nie: { dlazdica: 'drez' } }, zKonfiguratora: { modul: 'vstavany-nabytok', podmienka: { dlazdica: '<linka podľa N5>' } },
  text: 'Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa rátajú tu.', dlazdica: 'drez', aj: [vs('bateria'), vs('kos')] }
{ podmienka: { vsetky: [{ dlazdica: 'drez' }, { nie: { dlazdica: 'kos' } }] }, text: 'K drezu sa zvyčajne hodí odpadkový kôš do skrinky.', dlazdica: 'kos' }
```

Rýchle štarty: `vsetko` „Kuchynský drez so všetkým“ (`drez`) – `drez`, `bateria`, `kos` s predvolenými voľbami; frázy
„kuchynsky drez so vsetkym“, „drez so vsetkym“, „drez s bateriou“ (pridá aj kôš – veta to povie) · `bateria` „Iba batéria“
(`bateria`) – `bateria`; frázy „iba bateriu“, „len bateriu“.

Vlastné prirážky: **žiadne** (všetky tri položky majú predaj presne × 1,2).

### 4.4 Generátor, zlatá sada, Excel

Generátor bez zmeny (veci 03).

| Prípad | Správanie |
|---|---|
| zákazka bez miestností / bez kuchyne | kus pod „Inde“ (riadok „Drez s vaničkou vľavo – Inde“); štarty nie sú stíšené |
| miestnosť bez rozmerov | nerozhoduje |
| zaniknutá kuchyňa | kus sa zlúči pod „Inde“ s vetou o odobratej miestnosti (03) |
| vypnutý riadok | prepínač súčasti v „Z čoho sa to skladá“ – riadok nevznikne, vec ostane (napr. batériu dodá klient) |
| položka bez ceny | čip bez ceny, riadok „bez ceny“, skok na pole ceny v editore |
| vlastná voľba („Franke Maris“, 260 €) | cena z prepisu pod kľúčom voľby `drez.typ.x-…` (03 radiátor), riadok „Franke Maris – Kuchyňa“, štítok „vlastná“, „Uložiť do Správy“ |
| viac výskytov | vec nemá opakovanie – dva drezy (ostrovček) = „+“ v „Kde a koľko“ (2 ks, riadok „… – Kuchyňa 2×“); iný typ druhého drezu = „+ Vlastná položka“ |
| 03 / 13 vypnutý alebo bez drezu / linky | odporúčanie sa neukáže |

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Kuchynský drez so všetkým“ (granit, stojanková, kôš) | 3 | **553,55 €** (553,548) · „3 položky · 554 €“ |
| B štart „Iba batéria“ (stojanková) | 1 | **90,00 €** · „1 položka · 90 €“ |
| C vzorová zákazka (granit, pod okno, kôš) | 3 | **653,35 €** (653,3472) |
| D nerez, so sprškou, kôš | 3 | 379,50 € |

**Kontrola Excelu:** hárok „Drez a bateria“ – 3 položky `inherit` × 1,2: 653,3472 → **653,35 €** = stav C na cent
(všetko `inherit`, žiadna odchýlka). Vzor po nasadení: **3 pôvodné položky, 653,35 €**.

Testy: `lib/kalkulacia/konfigurator/drez.test.ts` (sada, vlastná voľba, „Inde“, zaniknutá kuchyňa, dva kusy).

### 4.5 Rozhranie, Správa, agent, prepojenia, ponuka

- **Rozhranie – prvok po prvku:**

  | Prvok | Stav | Komponent / funkcia |
  |---|---|---|
  | rám, pás miestností, kroky, spodná lišta, rozpočet naživo | existuje | ako §3.7 |
  | rýchle štarty | existuje | `RychleStarty` |
  | odporúčania (zo 03, z 13, vnútorné) | existuje | `Odporucania` (`zKonfiguratora`, `aj`, `tlacidlo`) |
  | dlaždice vecí, editor, „Kde a koľko“ | existuje | `DlazdicaVeci`, `EditorVeci`, `KdeAKolko` |
  | čipy typu s cenou a „+ iný drez“ | existuje | `ParameterVolby` (`ukazCenu`, `cenyVolieb` → `cenyVariantov` pri veci bez hlavného riadku), `VlastnaVolba` (`nazovCena`) |
  | riadok s údajmi položky | existuje | `RiadokMaterialu` – slot údajov pod názvom (k16 B1) |
  | „+ Vlastná položka“ | existuje | `VlastnaPraca` |
  | ikony `bateria`, `kos` | nové | §8 |

- **Správa:** veci (`Veci.tsx`), voľby s položkou cenníka a „Iba pri voľbe“ (`ParametreDlazdice.tsx`, `SucastiDlazdice.tsx`),
  odporúčanie „Iba keď v inom konfigurátore“ (k14) – existuje. Nové iba frázy štartu (J-N4-5). Nový typ drezu firmy
  pridá Admin ako voľbu s položkou cenníka (alebo „Uložiť do Správy“ z „+ iný drez“ v zákazke – k16). Zostavy 12 nie sú.
- **Agent:** „pridaj drez a batériu (do kuchyne)“ – pravidlo vecí k14 (`castiPrikazu` delí „a“, `prikaz.ts:273`; viac
  vecí v jednom príkaze `pridajZPrikazu` – **neoverené behom**); „drez s batériou“ – fráza štartu (J-N4-5; „s“ ako spojka
  sa nepridáva – v 03 je „umývadlo s batériou“ voľba, nie druhá vec); „pridaj nerezový drez“ – voľba slovom pravidlo vecí
  dnes nevie (**neoverené**; AI áno – `volby`). AI `navrhni_prace` funguje bez zmeny (veci k14); blok pre AI ≈ 700 znakov
  ≈ 0,2 tis. tokenov. Skript – veci k14 bez zmeny.
- **Prepojenia:** 03 → 12 a 13 → 12 odporúčaním (vyššie). **Dvojité rátanie s 13 (odporúčanie pre N5):** cenník 13 má pri
  dvoch linkách drez, batériu a kôš **bez ceny** (R12 – 14, R35 – 37 – len špecifikácia). Linka v 13 nemá tieto riadky
  generovať; ak ich chce firma v ponuke 13 vidieť, iba ako text v popise linky, nie ako položky. Tichá veta v 13 pri linke
  „Drez, batéria a kôš sa rátajú v konfigurátore Drez, batéria a vybavenie kuchyne.“ Súvislosť k12 `drez-bateria`
  (`suvislosti.ts:284`, moduly 12 a 13) ostáva – nájde batériu v 12.
- **Navrhujem súvislosť (B3, S):** „Drez v kuchyni nemá montáž v Zdravotechnike.“ (spúšťač „drez“ v 12, požiadavka
  „montaz“ + „drez“ v 03) – rovnaký tvar ako `svietidla-montaz`.
- **Ponuka:** bežné riadky, `udajeDoRiadku` (typ, popis, rozmer, výrobca, kód – ako ručné položky vzoru); príklady
  (nerez, dve batérie) v Kontrole pred odoslaním.

---

## 5. 14 Elektrospotrebiče

### 5.1 Rozhodnutie: veci s čipom modelu (R3)

Každý spotrebič je iná vec s inou miestnosťou (kuchyňa / kúpeľňa) – presne tvar 03 (umývačka, práčka v 03). Karty
(jedna dlaždica, voľba = spotrebič) by miešali rúru a práčku do jedného výberu a potrebovali J-N4-3. Veci dávajú dnes:
predvolenú miestnosť podľa značky, „od … € za kus“, agenta „pridaj umývačku“ (k14) a odporúčania z 03 / 04. Každá vec má
čip **modelu** (voľby z cenníka; viac modelov pridá Admin v Správe) a „+ iný model“ (názov a cena – rozpočtár zadá model,
ktorý si klient vybral).

### 5.2 Ako to vidí rozpočtár (S12)

- **Začnite jedným klikom:** „Kuchyňa – všetky spotrebiče · 6 položiek · 2 177 €“ (`doska`), „Iba varná doska a rúra ·
  3 položky · 627 €“ (`pec` – nová), „Práčka do kúpeľne · 2 položky · 811 €“ (`pracka`). Všetky pridajú aj vynášku
  a dopravu. Bez kuchyne / kúpeľne sú veci pod „Inde“.
- Kroky **„Kuchyňa“** („Aké spotrebiče pôjdu do kuchyne?“) · **„Kúpeľňa“** („Bude v kúpeľni práčka alebo sušička?“) ·
  **„Doprava“** („Ako sa spotrebiče dostanú do bytu?“).
- **Kuchyňa** – dlaždice (hlavička vo formáte vecí „od … € za kus“): Umývačka riadu (od 445,49 €), Rúra na pečenie
  (od 261,14 €), Indukčná varná doska (od 256,26 €), Odsávač pár (od 320,35 €), Chladnička s mrazničkou (od 704,18 €),
  Mikrovlnná rúra (od 287,50 € · štítok príklad). Ťuk zapne vec s 1 kusom v kuchyni a otvorí editor; zapnutá hlavička
  „1 ks · spolu 525,00 €“.
  Editor veci: „Kde a koľko“ (Kuchyňa 1), čipy **„Model“**: pri umývačke „Vstavaná 60 cm · 525,00 € príklad“ ·
  „Vstavaná 45 cm – Electrolux EEG62310L · 445,49 €“ · „+ iný model“; pri ostatných jeden model z cenníka
  („Electrolux LFG516X · 320,35 €“) a „+ iný model“. Riadok „Odsávač pár – Electrolux LFG516X – Kuchyňa“.
  Odporúčania (najviac dve): „V Zdravotechnike sa zapája umývačka riadu – ak ju dodávate, pridajte ju aj sem.“ [Pridať ·
  525,00 €] · „V Elektroinštalácii sa zapája indukčná varná doska – ak ju dodávate, pridajte ju aj sem.“ [Pridať ·
  256,26 €].
- **Kúpeľňa** – Práčka (701,16 €), Sušička bielizne (600,00 € · príklad); odporúčanie zo 03 „V Zdravotechnike sa zapája
  práčka – ak ju dodávate, pridajte ju aj sem.“ [Pridať · 701,16 €].
- **Doprava** – Vynáška a doprava (dlaždica s vypínačom, „110,00 €“); odporúčanie, keď je aspoň jeden spotrebič a vynáška
  nie: „So spotrebičmi sa ráta vynáška a doprava.“ [Pridať · 110,00 €].
- Rozpočet naživo po krokoch; „Pôvodné položky (7)“ vo vzore.
- Šírky: 1 440 dlaždice po troch, 1 024 po dvoch, 390 pod sebou (ako 03).

### 5.3 Definícia (tabuľka)

Sekcia **„Elektrospotrebiče“**. Veci bez hlavného riadku, súčasť `:spotrebic` (`hlavne`, cena podľa parametra `model`,
názov [položka, miestnosti]); `model` (cena, `ukazCenu`, vlastná „iný model“ – názov a cena). Voľba modelu = text za
„ – “ v názve položky („Electrolux LFG516X“), aby čip nemal celý názov.

| Krok | Dlaždica (ikona) | Miesto prvého kusu | `model` – voľby | Položka · predaj / MJ |
|---|---|---|---|---|
| `kuchyna` „Kuchyňa“, „Vlastná položka“ | **`umyvacka`** Umývačka riadu (`umyvacka`) | `kuchyna` | `v60` Vstavaná 60 cm (predvolená) · `v45` Vstavaná 45 cm – Electrolux EEG62310L | «Vstavaná umývačka riadu 60 cm» 525,00 · ‹Vstavaná umývačka riadu 45 – Electrolux EEG62310L› 445,4948 (`own` 0,24) |
| | **`rura`** Rúra na pečenie (`pec` – nová) | `kuchyna` | `el` Electrolux EOF3H50BK | ‹Zabudovateľná rúra – Electrolux EOF3H50BK› 261,1375 |
| | **`doska`** Indukčná varná doska (`doska`) | `kuchyna` | `el` Electrolux LIR60433B | ‹Indukčný varný panel – Electrolux LIR60433B› 256,26 (`own` 0,2) |
| | **`odsavac`** Odsávač pár (`odsavac` – nová) | `kuchyna` | `el` Electrolux LFG516X | ‹Odsávač pár – Electrolux LFG516X› 320,3464 (`own` 0,18) |
| | **`chladnicka`** Chladnička s mrazničkou (`chladnicka` – nová) | `kuchyna` | `el` Vstavaná – Electrolux ENS6TE19S | ‹Vstavaná chladnička s mrazničkou – Electrolux ENS6TE19S› 704,175 |
| | **`mikrovlnka`** Mikrovlnná rúra (`mikrovlnka` – nová) | `kuchyna` | `vstavana` Vstavaná | «Vstavaná mikrovlnná rúra» 287,50 |
| `kupelna` „Kúpeľňa“, „Vlastná položka“ | **`pracka`** Práčka (`pracka`) | `kupelna` | `el` Vstavaná – Electrolux EW7W368SI | ‹Vstavaná práčka – Electrolux EW7W368SI› 701,1625 |
| | **`susicka`** Sušička bielizne (`susicka` – nová) | `kupelna` | `tc` S tepelným čerpadlom | «Sušička bielizne s tepelným čerpadlom» 600,00 |
| `doprava` „Doprava“ | **`vynaska`** Vynáška a doprava (`auto`) – hlavný riadok, `vypinac`, MJ set | – | – | ‹Vynáška a doprava› 110,00 (`own` 0,1) |

Odporúčania: krok `kuchyna` – `umyvacka` ← 03 `{ dlazdica: 'umyvacka' }`, `doska` ← 04 `{ dlazdica: 'doska' }` (každé
s podmienkou `{ nie: { dlazdica: … } }` a `tlacidlo` „Pridať“); krok `kupelna` – `pracka` ← 03 `{ dlazdica: 'pracka' }`;
krok `doprava` – `{ vsetky: [{ niektora: [{ krok: 'kuchyna' }, { krok: 'kupelna' }] }, { nie: { dlazdica: 'vynaska' } }] }`
→ `vynaska` (vzor 03 „pomocný materiál“).

Rýchle štarty: `kuchyna` „Kuchyňa – všetky spotrebiče“ – umyvacka, rura, doska, odsavac, chladnicka, vynaska; frázy „vsetky
spotrebice do kuchyne“, „spotrebice do kuchyne“, „kuchyna vsetky spotrebice“ · `varenie` „Iba varná doska a rúra“ – doska,
rura, vynaska; fráza „iba varnu dosku a ruru“ · `pracka` „Práčka do kúpeľne“ – pracka, vynaska (bez frázy – „pridaj práčku
do kúpeľne“ ostáva pravidlu vecí, ktoré vynášku nepridá).

Vlastné prirážky (seed): umývačka 45 **0,24**, odsávač **0,18**, indukčný panel **0,2**, vynáška **0,1** (= Excel `L5 =J5*1.24`,
`L11 *1.18`, `L17 *1.2`, `L23 *1.1`); práčka, rúra, chladnička × 1,25 = `inherit`.

### 5.4 Generátor, zlatá sada, Excel

Generátor bez zmeny (veci 03, polozková dlaždica s vypínačom 03 / 04).

| Prípad | Správanie |
|---|---|
| zákazka bez miestností / bez kuchyne či kúpeľne | spotrebič pod „Inde“; štarty nie sú stíšené; vynáška bez miestnosti (vypínač) |
| miestnosť bez rozmerov | nerozhoduje |
| zaniknutá miestnosť | kus pod „Inde“ s vetou (03) |
| vypnutý riadok | prepínač súčasti – riadok nevznikne (spotrebič klienta), vec ostane |
| položka bez ceny | čip „Model“ bez ceny, riadok „bez ceny“, skok na pole ceny |
| vlastný model („Bosch SMV4HCX48E“, 520 €) | cena z prepisu `umyvacka.model.x-…`, riadok „Bosch SMV4HCX48E – Kuchyňa“, štítok „vlastná“ |
| viac výskytov | dve chladničky = „+“ (2 ks); iný model druhej = „+ Vlastná položka“ (vec bez opakovania) |
| vynáška bez spotrebiča | smie sa pridať; odporúčanie vynášky sa ukáže iba so spotrebičom |
| 03 / 04 vypnutý alebo bez zapojenia | odporúčanie zmizne; zmizne aj keď je vec pridaná |

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Kuchyňa – všetky spotrebiče“ (umývačka 60 cm) | 6 | **2 176,92 €** (2 176,9189) · „6 položiek · 2 177 €“ |
| B štart „Iba varná doska a rúra“ | 3 | **627,40 €** (627,3975) · „3 položky · 627 €“ |
| C štart „Práčka do kúpeľne“ | 2 | **811,16 €** (811,1625) · „2 položky · 811 €“ |
| D vzorová zákazka (umývačka 45 cm a všetko ostatné) | 7 | **2 798,58 €** (2 798,5762) |
| E A + mikrovlnka + práčka + sušička | 9 | 3 765,58 € |
| F tri odporúčania 03 / 04 (umývačka 60, indukčný panel, práčka) | 3 | 1 482,42 € |

**Kontrola Excelu:** hárok „Elektrospotrebiče“ – prirážka každej položky zvlášť (4 `own`, 3 `inherit`): 2 798,5762 →
**2 798,58 €** = stav D na cent (vlastné prirážky na 2 miesta dávajú predaj presne). Vzor: **7 pôvodných položiek,
2 798,58 €** bez zmeny.

Testy: `lib/kalkulacia/konfigurator/elektrospotrebice.test.ts` (sada, own riadky, vlastný model, odporúčania nad stavom
03 z `lib/testy/zdravotechnika`* a 04 z `lib/testy/elektroinstalacia.ts` – *pomocník 03 v `lib/testy` **neoverené**).

### 5.5 Rozhranie, Správa, agent, prepojenia, ponuka

- **Rozhranie – prvok po prvku:**

  | Prvok | Stav | Komponent / funkcia |
  |---|---|---|
  | rám, pás miestností, tri kroky so sumou, spodná lišta, rozpočet po krokoch | existuje | ako §3.7 |
  | rýchle štarty (3) | existuje | `RychleStarty` |
  | dlaždice spotrebičov s „od … € za kus“, editor veci, „Kde a koľko“ | existuje | `DlazdicaVeci`, `EditorVeci`, `KdeAKolko`, `cenaZaKus` |
  | čip „Model“ s cenou, „+ iný model“ | existuje | `ParameterVolby` (`ukazCenu`), `VlastnaVolba` (`nazovCena`) |
  | odporúčania zo 03 / 04 a vynášky | existuje | `Odporucania` (`zKonfiguratora`); veta končí „– ak ju dodávate, pridajte ju aj sem.“ (zapojenie v 03 / 04 ešte neznamená, že spotrebič dodáva firma) |
  | Vynáška a doprava (vypínač, „110,00 €“) | existuje | `DlazdicaPrace` / `JednoduchaDlazdica` (03 „Pomocný materiál“) |
  | ikony `pec`, `odsavac`, `chladnicka`, `mikrovlnka`, `susicka` | nové | §8 |

  Texty pri vypnutej dlaždici a oznamy ako 03: ťuk na hlavičku zapnutej veci ju odoberie („Odobraté: Odsávač pár ·
  Vrátiť“), „−“ na poslednom kuse vec vypne s pamäťou (03 `uberKus` – výskyt vecí 14 nie je karta).
- **Správa:** veci, voľby s položkou, odporúčania „Iba keď v inom konfigurátore“ – existuje; nové iba frázy štartu
  (J-N4-5). Nový model (napr. druhá chladnička firmy) pridá Admin ako voľbu „Model“ s položkou cenníka, z zákazky cez
  „Uložiť do Správy“ pri „+ iný model“ (k16). Zostavy 14 nie sú.
- **Agent:** „pridaj umývačku“ (do kuchyne podľa značky), „pridaj práčku do kúpeľne“, „pridaj chladničku a rúru“ – pravidlo
  vecí k14 (funguje; viac vecí cez „a“ **neoverené behom**); „všetky spotrebiče do kuchyne“ – fráza štartu (J-N4-5);
  „pridaj umývačku 60“ – voľba slovom pravidlo dnes nevie (**neoverené**), AI áno. AI `navrhni_prace` bez zmeny; blok pre
  AI ≈ 1 900 znakov ≈ 0,55 – 0,65 tis. tokenov (9 vecí – odhad z 03: 2 356 znakov / 12 dlaždíc). Skript – veci k14.
- **Prepojenia:** 03 → 14 (umývačka, práčka) a 04 → 14 (indukčná doska) odporúčaním z iného konfigurátora (existuje,
  `pohlad.ts:577`); prívod pre rúru 04 nemá (iba indukčná doska 400 V a trojfázový prívod) – nič sa nenavrhuje.
- **Navrhujem súvislosť (B3, S, odložiteľné):** `spotrebice-zapojenie` – umývačka / práčka v 14 bez zapojenia v 03,
  indukčná doska bez zapojenia v 04 („Umývačka riadu nemá zapojenie v Zdravotechnike.“). Existujúca `spotrebice-doprava`
  (`suvislosti.ts:306`) funguje bez zmeny – riadok „Vynáška a doprava“ ju splní.
- **Ponuka:** bežné riadky; `own` pri 4 položkách (PDF predaj / MJ na 4 miesta, XLSX vzorec); príklady (umývačka 60 cm,
  mikrovlnka, sušička) v Kontrole pred odoslaním – **štart „Kuchyňa“ má príklad v predvolenej umývačke** (§11 bod 3).

---

## 6. Schopnosti jadra

Všetky sú voliteľné polia alebo správanie viazané na **tvar** (karta veci, zdroj `kusyVMiestnostiach` na oboch stranách
prepojenia); bez nich výstup 01 – 05 bajtovo rovnaký.

| ID | Názov | Nové / zmenené polia | Rozširuje | Dlaždice | Veľkosť | Bez nej sa stratí |
|---|---|---|---|---|---|---|
| J-N4-1 | Prepojenie s kusmi po miestnostiach | `SkupinaPrepojenia.kusy?`, `PridaneZPrepojenia.kusy?`; tvar vec ↔ vec | `Prepojenie`, `vyskytySPrepojenia`, `navrhPrepojenia`, `pridajPodlaPrepojenia`, `VyskytStartu.podlaPrepojenia`, `pasPrepojenia` (k16) | 10 `svietidlo` (zo 04 `svetla`) | M | pás, štart a fráza „svetlá podľa elektriky“ – hlavné prepojenie 04 → 10 |
| J-N4-2 | Voľba podľa značky miestnosti, „nenavrhovať“ | `Prepojenie.volby: Record<Id, Id \| null>`, `Prepojenie.podlaMiestnosti?` | `Prepojenie` (k16) | 10 `svietidlo` | S | správny typ v kúpeľni / kuchyni, vynechanie „iba vývod“ |
| J-N4-3 | Karty veci | žiadne pole – tvar `kartyVolieb` + `kusyVMiestnostiach` | `pridajKartu`, `uberKus`, `nastavKusyVMiestnosti`, `pridajKartuStartu`, `pridajDoKariet`, `kartyVolieb`, `blokKarty`, `udajePolozky`, `overDefiniciu` | 10 `svietidlo` | M | karty svietidiel (iba 7 samostatných vecí alebo mriežka) |
| J-N4-4 | „Naraz:“ pri kartách veci | žiadne pole – `navrhyMiestnosti` pri karte veci | `pridajMiestnosti`, `navrhyKarty` (k16) | 10 `svietidlo` | S | 1 ťuk na „Izby“ (inak 4 ťuky „+“) – prvé na odloženie |
| J-N4-5 | Frázy rýchleho štartu | `RychlyStart.frazy?: string[]` | `Odporucanie.frazy` (k16), pravidlá `prikaz.ts` | štarty 10 `jedno`, 12 `vsetko` / `bateria`, 14 `kuchyna` / `varenie` | S | „všetky spotrebiče do kuchyne“, „drez s batériou“ bez AI |

### J-N4-1 Prepojenie s kusmi po miestnostiach · **M** · rozširuje `Prepojenie` (k16) a `VyskytStartu.podlaPrepojenia`

- **Tvar, nie pole:** keď dlaždica tam (`prepojenie.dlazdica`) aj tu majú zdroj `kusyVMiestnostiach`, návrh nesie
  **počty**. Plocha ↔ plocha ako 05. Plocha ↔ kusy = chyba `overDefiniciu` (so `zdroje`): „Prepojenie spája miestnosti
  s miestnosťami alebo kusy s kusmi – „Svetlá“ sa ráta na kusy.“
- Typy (`lib/kalkulacia/konfigurator/volby.ts`):

  ```ts
  /** Skupina návrhu z prepojenia: voľba tu, kódy miestností (v poradí) a pri kusoch počty po miestnostiach. */
  export type SkupinaPrepojenia = { volba: Id; kody: string[]; kusy?: Record<string, Cislo> }
  ```
- `vyskytySPrepojenia`: pri veci tam sčíta `rozmiestnenie.miestnosti` výskytov dlaždice (existujúce miestnosti; „Inde“
  a zaniknuté kódy sa **nenavrhujú**), voľbu určí po miestnostiach (J-N4-2) a zoskupí po voľbách tu; výskyty v mriežke
  s 0 kusmi nič nedajú.
- `navrhPrepojenia`: pri karte veci vypadnú miestnosti, kde **dlaždica tu** má kus v ktoromkoľvek výskyte
  (`obsadeneKusmi`, `kusy.ts:121`) – iba pridáva.
- `pridajPodlaPrepojenia` (`akcie.ts:556`): za skupinu `pridajKartu` + pripočítanie kusov (`pripocitajKusy`) – jedna
  dávka; `PridaneZPrepojenia` dostane `kusy?`. `konfigZRychlehoStartu` (`volby.ts:296`): výskyt štartu `podlaPrepojenia`
  pri veci dostane rozmiestnenie zo skupiny.
- Pohľad `pasPrepojenia` (`pohlad.ts:2188`): pri kusoch veta „… v miestnostiach Obývačka 2, Kuchyňa 3 … a Chodba 3
  (16 svetiel).“ – tvar čísla z `tvary` dlaždice tam (04 `['svetlo', 'svetlá', 'svetiel']`), bez `tvary` „ks“; „aj v …“
  ako 05. `navrhyKarty` s `podlaPrepojenia`: kódy a počty skupiny **tejto** voľby karty.
- **Bez toho:** pás 10 je vždy prázdny (dnes číta `v.miestnosti`), štart „Podľa elektroinštalácie“ a fráza „svetlá podľa
  elektriky“ nič nepridajú – stráca sa hlavné prepojenie skupiny.
- **Test:** `volby.test.ts` – 04 Kompletná → 3 skupiny s počtami §3.6 A; mriežka s prázdnym stĺpcom; kusy „Inde“ sa
  nenavrhnú; zaniknutý kód; 10 už má kus v Kúpeľni → bez Kúpeľne; 05 (plochy) bajtovo rovnaké; `akcie.test.ts` – jedna
  dávka, Vrátiť; `definicia.test.ts` – plocha ↔ kusy chyba.

### J-N4-2 Voľba podľa značky miestnosti a „nenavrhovať“ v prepojení · **S** · rozširuje `Prepojenie`

```ts
export type Prepojenie = {
  …
  /** voľba tam → voľba tu; null = túto voľbu nenavrhovať („Bez montáže – iba vývod“); voľba bez kľúča → podlaMiestnosti → inak */
  volby: Record<Id, Id | null>
  /** voľby tam bez mapovania: voľba tu podľa značky miestnosti (prvá zhoda v poradí), inak `inak` */
  podlaMiestnosti?: { znacka: string; volba: Id }[]
  inak: Id | null
}
```

zod (`definicia.ts:306`): `volby: z.record(id, id.nullable())`, `podlaMiestnosti: z.array(z.strictObject({ znacka:
znackaSchema, volba: id })).min(1).max(20).optional()`. `overDefiniciu`: voľby tu existujú (vrátane pravidiel), značky
pravidiel jedinečné. Pri ploche (05) pravidlo platí rovnako – miestnosti výskytu tam sa rozdelia po voľbách.
`vyskytySPrepojenia` hodnotí voľbu **po miestnostiach** (dnes po výskytoch). Správa §3.8 bod 1. `bezPrepojenia`
(`definicie-seed.ts:673`) netreba meniť.

- **Bez toho:** „Stropné“ zo 04 by šlo všade ako plafoniéra IP20 – aj do kúpeľne (chybný návrh, ktorý treba odklikávať);
  „iba vývod“ by navrhol svietidlo, ktoré tam nemá byť.
- **Test:** WC a Kúpeľňa → nástenné, Kuchyňa → bodové, ostatné → plafoniéra; `zaves` v kuchyni → závesné (mapovanie
  pred pravidlom); `bez` → nič; zod round-trip `null`; 05 bez poľa bez zmeny.

### J-N4-3 Karty veci (`kartyVolieb` + `kusyVMiestnostiach`) · **M** · rozširuje karty (k16) a veci (k14)

Žiadne nové pole – správanie podľa tvaru „dlaždica s kartami a zdrojom kusy“ (`jeKartaVeci(dl)`):

1. `pridajKartu` (`akcie.ts:515`): nový výskyt veci **bez kusu**, keď `predvolene` je prázdne (inak prvý kus podľa
   `predvolene` ako 03 – rozhoduje definícia).
2. `uberKus`, `nastavKusyVMiestnosti` (`akcie.ts:813`, `:946`): výskyt karty veci pri 0 kusoch **ostane** (ako vec
   v mriežke – predikát `jeVecVMriezke(def, id) || jeKartaVeci(dl)`); zruší ho ✕ (`odoberVyskyt`). `pridaneVyskyty`
   (`generuj.ts:201`) ho ráta ako pridaný (05: karta bez miestností je pridaná).
3. Štart (`pridajKartuStartu`, `pridajDoKariet`, `volby.ts:370`, `:495`): pri veci zlučuje **rozmiestnenie** – tá istá
   voľba dostane kusy iba do miestností, kde ešte nemá kus (nič sa nezdvojí), nová voľba = nový výskyt, výskyt bez kusu
   nič nepridá. Dnes sa výskyt veci (miestnosti `[]`) zahodí.
4. Pohľad: `kartyVolieb` – suma „7 ks · 253,79 €“ / „pridaná · zatiaľ nikde“ podľa množstva (dnes `r.miestnosti.length`);
   **cena karty veci = `cenaJednehoKusu(z, dl, { parametre: { [p]: v } })`** („297,32 € / ks“ pri sade s tienidlami;
   bez súčastí = predaj položky); bublinka „Presne …“ sa rozhoduje nad **round4** ceny (engine dá pri `own`
   53,00000000106 – bez toho by karta IDEAL LUX ukázala zbytočnú bublinku „Presne 53,00 €“); `blokKarty` – `kde`
   z kusov (`kdeVyskytu` s `pocty`), `meta` „7 ks · spolu …“; `udajePolozky` zlúči biele znaky (`\s+` → medzera – údaje
   Svietidiel majú zalomenia, 05 nie).
5. `overDefiniciu`: karta veci nesmie mať `skupinaMiestnosti` (vec ju nemá už dnes) ani `zvycajne` (zvyčajné počty sú
   po dlaždici, nie po karte – hláška „Karty s kusmi nemajú zvyčajné počty – použite návrhy „Naraz:“.“).

- **Bez toho:** 10 by sa dalo postaviť iba ako 7 samostatných vecí (bez obrázka a výrobcu na karte, bez „+ Iné svietidlo“
  ako karty, prepojenie by nemalo kam mapovať typ) alebo ako mriežka 7 × 7.
- **Test:** `akcie.test.ts` (karta bez kusu, „−“ na 0 kartu nechá, ✕ ju odoberie, štart do pridanej karty iba do
  prázdnych miestností, dve výskyty štartu tej istej voľby sa zlúčia), `pohlad.test.ts` (suma, cena za kus 297,315, kde),
  `nahodne.test.ts` s kartami veci; 05 (`podlaha.test.ts`, `pohlad-podlaha.test.ts`) bez zmeny.

### J-N4-4 „Naraz:“ pri kartách veci · **S** · rozširuje `navrhyMiestnosti` (k16) – prvé na odloženie

`pridajMiestnosti(definicia, konfig, id, vyskyt, kody)` pri veci: +1 kus do každej miestnosti `kody`, ktorá v tomto
výskyte kus nemá; „Ako v Elektroinštalácii“ (`podlaPrepojenia`) = počty skupiny voľby (J-N4-1); `navrhyKarty.zapnuty` =
všetky kódy majú kus. Agent: slová návrhov („do izieb“).
- **Bez toho:** rozpočtár ťuká „+“ po miestnostiach (7 ťukov namiesto 1); štart a pás ostávajú.
- **Test:** `akcie.test.ts` – „Izby“ dá 1 kus do 4 izieb, druhý ťuk nič, „Ako v Elektroinštalácii“ s počtami.

### J-N4-5 Frázy rýchleho štartu · **S** · rozširuje `RychlyStart` (vzor `Odporucanie.frazy`, k16)

```ts
export type RychlyStart = { …; /** frázy agenta („vsetky spotrebice do kuchyne“) – normalizované; príkaz s frázou = klik na štart */ frazy?: string[] }
```

zod `frazy: z.array(neprazdny(120)).max(10).optional()`; pravidlo v `lib/agent/prikaz.ts` vedľa frázy prepojenia
a odporúčania (`prikaz.ts:581`) – celý príkaz bez slovesa sa zhoduje s frázou → `pridajZoStartu` (iba pridáva, jedna
dávka, veta „Pridané: …“, preskočené „Už je v zákazke: …“); Správa – pole pri štarte (§3.8 bod 2).
- **Bez toho:** „všetky spotrebiče do kuchyne“, „drez s batériou“, „svetlo do každej miestnosti“ idú do AI (alebo
  „Toto zatiaľ neviem“ bez AI) – zadávateľ chce agenta bez AI.
- **Test:** `prikaz.test.ts` (fráza = štart, iná veta nie, štart s preskočenou dlaždicou), `zod` round-trip.

### Spoločné (koordinátor zjednotí so skupinami N1 – N6)

- **Seed pomocník:** naplnenie 10 / 12 / 14 = dnešný tvar `naplnDefiniciu05` (vlastné prirážky → odkazy `kat` → nové
  položky s `prikladNakup`, `prikladPredaj`, `udaje` → definícia so `zdroje` → `doplnMjPoloziek` → revízia 1 →
  `nastavenie_modulu.definicia_id`). Navrhujem jeden všeobecný `naplnDefiniciuModulu(tx, { kod, definicia, nove,
  vynechatPriChybe })`, ktorý okrem prepojenia vynechá aj odporúčanie z iného konfigurátora, ktoré neprejde (03 dnes
  `odporucaniaSChybou`).

---

## 7. Naplnenie dát

### 7.1 Postup (pre každý modul, v `naplnDefinicie` za 05, jedna transakcia, audit `system`)

1. Modul má revíziu → nič. 2. `doplnVlastnePrirazky(tx, kod, …)` (10: 4, 12: 0, 14: 4). 3. Odkazy `kat('…')` v cenníku
modulu (aktívne, `trim()`, pri zhode najmenšie id) – chýbajúca → hlásenie, voľba / riadok bez ceny. 4. Nové položky
(§7.2) v sekcii modulu, cena „príklad“ (nákup aj predaj, zdroj `rucne`, `POPIS_PRIKLADU_CENY`) iba bez záznamu ceny.
5. Definícia (§3.4, §4.3, §5.3), `overDefiniciu(def, { zdroje })` – nevyhovujúce prepojenie / odporúčanie z iného sa
vynechá s hlásením. 6. `doplnMjPoloziek`, `definicia_id`, riadok `popisDefinicii`. Šablóny miestností, miestnosti vzoru,
existujúce ceny, položky, názvy, MJ, údaje ani nastavenia modulu sa **nemenia** (S2). Poradie: **13 pred 12** (§11 bod 6).

### 7.2 Nové položky s cenou „príklad“ (pre zadávateľa)

Ceny sú **odhady** slovenských cien 2026 bez DPH: maloobchodná cena bežných e-shopov (rad / značka uvedená v zdôvodnení)
÷ 1,23, nákup firmy približne o 10 – 20 % nižšie; predaj = nákup × (1 + prirážka modulu). Zadávateľ ich má potvrdiť alebo
prepísať v Cenníku – kým nie, majú štítok „príklad“ a Kontrola pred odoslaním na ne upozorní.

| Modul · položka | MJ | Sekcia | Nákup | Predaj | Údaje | Zdôvodnenie |
|---|---|---|---:|---:|---|---|
| 10 · LED pás 24 V s hliníkovým profilom, IP20 | m | Svietidlá | 11,00 | 16,50 | popis „24 V · 10 W/m · 3000 K · profil s mliečnym difúzorom“ | pás 24 V 10 W/m 4 – 7 €/m, ALU profil s difúzorom 2 m 9 – 16 € (4,5 – 8 €/m); 2 m = pás pod linku |
| 10 · LED pás 24 V s hliníkovým profilom, IP65 | m | Svietidlá | 14,00 | 21,00 | popis „24 V · 10 W/m · 3000 K · IP65 do kúpeľne“ | silikónový pás IP65 o 2 – 4 €/m drahší |
| 10 · Napájací zdroj pre LED pás 24 V, 60 W | ks | Svietidlá | 22,00 | 33,00 | popis „24 V · 60 W“ | zdroj 24 V 60 W 15 – 30 € (Mean Well a podobné) |
| 12 · Drez nerezový jednodrez s odkvapom | ks | Drez, batéria … | 85,00 | 102,00 | popis „nerez“, rozmer „860 x 500“ | nerezový jednodrez s odkvapom (Blanco Tipo, Franke) 90 – 140 € s DPH |
| 12 · Drezová batéria stojanková páková | ks | Drez, batéria … | 75,00 | 90,00 | popis „chróm“ | stojanková páková (Grohe Eurosmart, Hansgrohe) 80 – 110 € s DPH |
| 12 · Drezová batéria s vyťahovacou sprškou | ks | Drez, batéria … | 140,00 | 168,00 | popis „chróm“ | Grohe Minta, Blanco Linus-S 160 – 260 € s DPH |
| 14 · Vstavaná umývačka riadu 60 cm | ks | Elektrospotrebiče | 420,00 | 525,00 | – | plne vstavaná 60 cm stredná trieda (Electrolux rad 600) 550 – 650 € s DPH; firma má 45 cm za 359,27 |
| 14 · Vstavaná mikrovlnná rúra | ks | Elektrospotrebiče | 230,00 | 287,50 | – | Electrolux LMS4253TMX a podobné 280 – 320 € s DPH |
| 14 · Sušička bielizne s tepelným čerpadlom | ks | Elektrospotrebiče | 480,00 | 600,00 | – | 8 kg s tepelným čerpadlom 550 – 700 € s DPH |

Položky bez ceny, ktoré dostanú príklad: **žiadne** – dve „LED pás kúpeľňa / izba“ (ks, bez ceny) konfigurátor nepoužíva.

### 7.3 Vlastné prirážky (seed, `najkratsiaPrirazka`)

| Modul · položka | Nákup | Predaj (cenník) | Vlastná prirážka | Pôvod |
|---|---:|---:|---:|---|
| 10 · Závesné stropné – IDEAL LUX 232690 A-LINE SP1 D13 | 37,10 | 53,00 | 0,4285714286 | Excel K5 = 53 (pevná cena) |
| 10 · Nástenné kúpeľňové – NOWODVORSKI BRAZOS 6948 + zdroj | 24,5328 | 30,666 | 0,25 | Excel K8 `=26.583+4.083` |
| 10 · Závesné stropné – NOWODVORSKI WORKS 6612 + zdroj | 43,94 | 54,916 | 0,2497951752 | Excel K11 = 54,916 |
| 10 · Stropné – NOWODVORSKI EYE 8930 + zdroj | 20,60 | 25,75 | 0,25 | Excel K14 = 25,75 |
| 14 · Vstavaná umývačka riadu 45 – Electrolux EEG62310L | 359,27 | 445,4948 | 0,24 | Excel `L5 =J5*1.24` |
| 14 · Odsávač pár – Electrolux LFG516X | 271,48 | 320,3464 | 0,18 | `L11 =J11*1.18` |
| 14 · Indukčný varný panel – Electrolux LIR60433B | 213,55 | 256,26 | 0,2 | `L17 =J17*1.2` |
| 14 · Vynáška a doprava | 100,00 | 110,00 | 0,1 | `L23 =J23*1.1` |

### 7.4 Čísla pravidiel

| Číslo | Hodnota | Pôvod |
|---|---|---|
| tienidlá a difuzéry na sadu KOMBIX 2 | 2 + 2 | Excel vzoru (KOMBIX 1, tienidlo 2, difuzér 2) a popis „dvomi … textilnými závesmi“ |
| m na LED pás (izba / kuchyňa) | 2 | predpoklad (pás pod kuchynskú linku); upraviteľné v zákazke, Správa |
| m na LED pás (kúpeľňa) | 1,5 | predpoklad (zrkadlo, nika) |
| napájací zdroj na pás | 1 | predpoklad (každé miesto vlastný zdroj) |
| „Stropné“ zo 04 podľa miestnosti | mokrá → nástenné kúpeľňové, kuchyňa → bodové, inak plafoniéra 10 W | koncept R1 (koordinátor); zadávateľ potvrdí |
| zvyčajný počet kusov | 1 na miestnosť | vecný (drez, batéria, spotrebič) |

---

## 8. Ikony (S11)

| Názov | Čo kreslí | Pre ktoré dlaždice / štarty |
|---|---|---|
| `bateria` | drezová batéria – stojan s pákou a výtokom (bez drezu; `drez` ostáva drez s batériou) | 12 Batéria, štart „Iba batéria“ |
| `kos` | odpadkový kôš / výsuvný košový systém – nádoba s vekom vo výsuvnej zásuvke | 12 Odpadkový kôš pod drez |
| `pec` | rúra na pečenie – dvierka s oknom a dvoma gombíkmi (`rura` je potrubie 01 / 02) | 14 Rúra na pečenie, štart „Iba varná doska a rúra“ |
| `odsavac` | digestor – lichobežníkový komín nad lištou | 14 Odsávač pár |
| `chladnicka` | vysoká dvojdverová chladnička s úchytkami | 14 Chladnička s mrazničkou |
| `mikrovlnka` | mikrovlnná rúra – nízka skrinka s oknom vľavo a panelom vpravo | 14 Mikrovlnná rúra |
| `susicka` | sušička – predná práčka s mriežkou / vlnkami v okne (odlíšiť od `pracka`) | 14 Sušička bielizne |

Existujúce: `svetlo` (Svietidlo, plôška kariet bez obrázka, štart „Jedno svietidlo“), `ledpas` (oba LED pásy, štart),
`prepoj` (štart „Podľa elektroinštalácie“), `drez` (Drez, štart „Kuchynský drez so všetkým“), `umyvacka`, `pracka`,
`doska` (štart „Kuchyňa“), `auto` (Vynáška a doprava).

---

## 9. Testy

### 9.1 Nové

| Test | Obsah | Fáza |
|---|---|---|
| `lib/testy/svietidla.ts`, `lib/testy/drez.ts`, `lib/testy/elektrospotrebice.ts` | preklad názvov na pevné id, snímka cien s `predaj` pri `own` (4 + 4), príklady (9), miestnosti vzoru so značkami spoločnej časti | definičný balík |
| `lib/kalkulacia/konfigurator/svietidla.test.ts`, `drez.test.ts`, `elektrospotrebice.test.ts` | zlaté sady §3.6, §4.4, §5.4 (každý riadok, súčet na cent, počet riadkov, odhady štartov a odporúčaní), kontrola Excelu, hraničné prípady | definičný balík |
| `lib/kalkulacia/konfigurator/snimka-n4.test.ts` | odtlačok výstupu 10 / 12 / 14 (generátor, odhady, štarty, prepojenie) – strážca pre ďalšie kolá, vzniká po definičnom balíku | definičný balík |
| jadro: `volby.test.ts`, `akcie.test.ts`, `definicia.test.ts`, `pohlad.test.ts`, `nahodne.test.ts` | J-N4-1 – 5 (§6) | A |
| `lib/agent/prikaz.test.ts`, `lib/konfigurator/dynamicky/prace-*.test.ts`, `lib/agent/zo-zakazky.test.ts`, `lib/ai/kontext.test.ts` | karta veci v agentovi a AI, frázy štartov, skript, dĺžka blokov 10 / 12 / 14 a zlaté reťazce 01 – 05 | B agent |
| DB `lib/data/jadro/definicie-n4.db.test.ts` | seed dvakrát = rovnaký stav; 9 nových položiek s cenou príklad; 8 vlastných prirážok s presnými hodnotami §7.3, 0 v 12; staré LED pásy bez zmeny (ks, bez ceny); `overDefiniciu` so `zdroje` (prepojenie na 04, odporúčania na 03 / 04 / 13); odporúčanie z 13 vynechané s hlásením, keď 13 nemá dlaždicu; vzor 983,61 / 653,35 / 2 798,58 bez zmeny; štart A 10 nad stavom 04 v DB | definičný balík |
| komponenty `components/modul/dynamicky/karty-veci.test.tsx` | blok karty veci (`KdeAKolko` v bloku, „−“ na 0 nechá blok, cena za kus, focus po Vrátiť) | B obrazovka |
| e2e `e2e/k17-svietidla.spec.ts`, `k17-drez.spec.ts`, `k17-spotrebice.spec.ts` | celá cesta (§3.3, §4.2, §5.2) pri 1 440 / 1 024 / 390, 04 s Kompletnou → pás → Vrátiť → karty → „Kde a koľko“ → sada s tienidlami → LED pás 2,4 m → Ponuka (PDF, XLSX, príklad); **miestnosti zadať so značkami šablón** (WC `wc`, Chodba `chodba` – §1 riziko 4) | C |

### 9.2 Existujúce testy, ktorých sa moduly dotýkajú

| Test | Na čo potrebuje modul | Po seede | Návrh |
|---|---|---|---|
| `e2e/k4-asistent.spec.ts:123` | Svietidlá ako konfigurátor bez definície (AI „pridaj montáž LED pásu“ → riadok v sekcii, záložky) | `/modul/svietidla` je dynamický – AI položka ide do tabuľkového pohľadu (ako 01, §6.5) – **padne** | presun na `GENERICKY` (S13 – skupina 18) |
| `e2e/k10-agent-panel.spec.ts:168, :194` | Skladanie Svietidiel, cieľ predaja „983,61 € → 1 000,00 €“, prirážka skriptom | vzor má iba pôvodné položky (983,61 €) – pravdepodobne prejde (**neoverené**) | nechať, overiť behom C |
| `e2e/k10-agent-ai.spec.ts:106`, `k10-agent-panel` (prirážka Svietidiel 50 % → 31 %) | prirážka modulu | bez zmeny (pôvodné položky `fixed` / `inherit`) | – |
| `e2e/k4-krok1.spec.ts:388`, `k4-sprievodca.spec.ts:395` | dlaždica kroku 1, sprievodca | bez zmeny | – |
| `lib/ai/moduly.db.test.ts:113, :236` | Svietidlá majú 2 položky bez ceny | bez zmeny (staré LED pásy sa nemenia) | – |
| `lib/data/sprava/cennik.db.test.ts` | počet položiek cenníka (380) | +9 z N4 (+ ostatné skupiny) | A / definičný balík upraví číslo |
| `lib/data/sprava/naplnenie.db.test.ts`, `definicie-*.db.test.ts`, `ai/material.db.test.ts` | audit, výsledok naplnenia, zoznam aktívnych definícií | zmení sa | doplniť 10 / 12 / 14 |
| `lib/data/sprava/zakladanie.db.test.ts:178` | Svietidlá zapnuté v pláne | bez zmeny | – |
| jednotkové (`skladanie.test.ts`, `prikaz.test.ts`, `udaje.test.ts`, `ukazka.test.ts`, `mock.test.ts`) | kód modulu ako dáta | bez zmeny | – |

---

## 10. Postup stavby (S14)

| Fáza · balík | Čo z N4 | Súbory (vlastník) | Veľkosť |
|---|---|---|---|
| **A – jadro** | J-N4-1, J-N4-2, J-N4-3, J-N4-5 (typ, zod, pravidlo v `prikaz.ts` iba ako rozpoznanie – vykonanie B agent), J-N4-4; pohľad (`kartyVolieb`, `blokKarty`, `pasPrepojenia`, `navrhyKarty`, `udajePolozky`); testy §6 | `lib/kalkulacia/konfigurator/{typy,volby,kusy,generuj}.ts`, `lib/konfigurator/dynamicky/{definicia,akcie,pohlad}.ts` – **spoločné s ostatnými skupinami (jeden agent A)** | **M** (~600 r. kódu, ~700 r. testov) |
| **B – obrazovka** | `BlokKarty` pre kartu veci (`KdeAKolko`, `SucastiVyskytu`, veta prázdneho bloku), `line-clamp-2` na karte, 7 ikon | `components/modul/dynamicky/{EditorKarty,KartyVolieb}.tsx`, `components/ui/Icon.tsx` – **spoločný súbor, jeden vlastník ikon** | **S – M** (~250 r.) |
| **B – Správa** | prepojenie (`null`, „podľa miestnosti“ s náhľadom), frázy štartu, cena karty veci v náhľade | `components/sprava/konfiguratory/definicia/{NavrhyDlazdice,RychleStarty,KartyVyrobkov}.tsx`, `lib/sprava/definicia/{upravy,formular,nahlad}.ts` | **S** (~250 r.) |
| **B – agent / AI / skripty** | karta veci v `prace.ts` (pridajKusy s voľbou, otázka bez miestnosti, slová „Naraz:“), vykonanie frázy štartu, `zo-zakazky.ts` (karty veci, `podlaPrepojenia` s kusmi), text pre AI, súvislosti (voliteľné §3.10, §4.5, §5.5) | `lib/konfigurator/dynamicky/{prace,suvislosti}.ts`, `lib/agent/{prikaz,zo-zakazky,spustenie,texty}.ts`, `lib/ai/{kontext,prace,suvislosti}.ts` | **S – M** (~400 r.) |
| **B – definičný balík N4** | `lib/data/jadro/definicie/{svietidla,drez-bateria,elektrospotrebice}.ts` (+ `NOVE_POLOZKY_10/12/14`, štarty, frázy), `lib/testy/{svietidla,drez,elektrospotrebice}.ts`, zlaté sady, snímka N4, DB test seedu | vlastné súbory N4; **spoločné: `lib/data/jadro/definicie-seed.ts`, `naplnenie-spravy.ts`** (registrácia `naplnDefiniciu10/12/14` alebo všeobecný pomocník – pridelí koordinátor) | **M** (~600 r. dát, ~500 r. testov) |
| **C – záver** | e2e §9.1, presun `k4-asistent` (s 18), axe (karty veci s otvoreným blokom, krok spotrebičov, Správa – prepojenie „podľa miestnosti“) pri 1 440 / 390 svetlý aj tmavý, 1 024 svetlý; dokumentácia (`ODCHYLKY.md`, `AGENT.md` §k17, `docs/PRAVIDLA-VYVOJA.md` riadok o 10 / 12 / 14, tento dokument §12 odchýlky) | – | **M** |

Poradie vnútri A: najprv snímky 01 – 05 (existujú), potom J-N4-3 (karty veci) → J-N4-1 + 2 (prepojenie nad kartami veci)
→ J-N4-4 → J-N4-5. Definičný balík môže písať dáta hneď, testy prepojenia až po A.

**Čo odložiť pri náraste** (v tomto poradí): (1) J-N4-4 „Naraz:“ pri kusoch – ostane pás, štart a „+“; (2) navrhované
súvislosti §3.10 / §4.5 / §5.5 – ostanú odporúčania; (3) frázy štartu v 12 a 14 (10 ich má cez prepojenie). **Nikdy
neodkladať:** J-N4-1, J-N4-2, J-N4-3, vlastné prirážky, `udajeDoRiadku`, presnosť na cent.

---

## 11. Rozpory a otvorené otázky

### 11.1 Rozpory s konceptom a s kódom (moje odporúčanie platí, ak koordinátor nerozhodne inak)

| # | Téma | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R1 LED pás „bm, zmena MJ“ | staré položky MJ `ks`, bez ceny; `doplnMjPoloziek` mení iba prázdnu MJ; S2 MJ neprepíše | 2 nové položky v m + zdroj; staré nechať (zadávateľ ich môže deaktivovať) | §3.2 |
| 2 | R1 „predvolený typ podľa značky miestnosti“ | karty voľbu podľa miestnosti nemajú; štart a prepojenie áno | pravidlo v prepojení (J-N4-2) + výbery miestností v štartoch; karta pridá svietidlo **bez kusu** (nič predoznačené) | §3.4 |
| 3 | R3 / S3 predvolené varianty | firemné „45 cm“ a „batéria pod okno“ sú z jedného bytu | predvolené všeobecné typy (umývačka 60 cm, batéria stojanková) s cenou **príklad** – štarty majú príklad | štart „Kuchyňa“ 2 176,92 € s príkladom; Správa zmení predvolenú voľbu jedným klikom |
| 4 | R1 mriežka vs. karty | §3.1 | karty | §3.1 |
| 5 | R2 drez a batéria ako karty | jeden drez, jedna batéria; karty by potrebovali J-N4-3 a dali 3 mriežky | veci s čipmi (03), kôš samostatná dlaždica | §4.1 |
| 6 | odporúčanie 12 ← 13 | 12 sa plní pred 13 – `overDefiniciu` so `zdroje` ho odmietne | plniť 13 pred 12 alebo druhý prechod (všeobecný seed §6) | odporúčanie sa vynechá s hlásením – nič sa nepokazí |
| 7 | R3 „prívod pre rúru“ | 04 nemá dlaždicu prívodu pre rúru | nič nenavrhovať | – |
| 8 | R3 kombinovaná rúra, R2 dávkovač | „drž mieru“ | nepridávať (Vlastná položka / Správa) | otázka §11.2 bod 5 |
| 9 | vzor v DB bez značiek `wc`, `chodba` | k15 doplnil značky šablónam, nie miestnostiam vzoru | zlatá sada nad značkami spoločnej časti + stav H nad DB; E2E zadá značky | 526,21 € vs 453,70 € |
| 10 | 04 LED pás → 10 | 04 ráta pásy, 10 metre | odporúčanie z iného konfigurátora (nie prepojenie) | §3.4 |
| 11 | R5 „drez s batériou“ | pravidlo delí „a“, nie „s“ | fráza štartu (J-N4-5), pridá aj kôš (veta povie) | „pridaj drez a batériu“ ide pravidlom vecí |
| 12 | `own` namiesto `fixed` (Excel 10) | pevné ceny Excelu → vlastná prirážka na 10 miest | prijať (k15 / k16) – rozdiel < 1·10⁻⁸ €, súčet na cent | §3.6 |
| 13 | 14 vynáška v štartoch | R3 „dlaždica s odporúčaním“ | aj v štartoch (jedným klikom celá zákazka) + odporúčanie | – |
| 14 | balkón vo „Jedno svietidlo do každej miestnosti“ | firma nemá vonkajšie svietidlo | vynechať `vonkajsia` | otázka §11.2 bod 4 |
| 15 | hlavný riadok pri veci | žiadna definícia ho zatiaľ nemá (03 / 04 bez hlavného riadku) | kryť zlatou sadou 10; generátor by mal stačiť (**neoverené**) | – |

### 11.2 Otázky pre zadávateľa

1. **LED pás:** rátať v metroch s profilom a zdrojom (navrhujem) – a staré položky „LED pás kúpeľňa / izba“ (ks, bez
   ceny) deaktivovať? Sedí 2 m na pás v kuchyni a 1,5 m v kúpeľni?
2. **Ceny príkladov** (9 položiek, §7.2) – potvrdiť alebo dať ceny dodávateľa.
3. **Predvolené typy:** umývačka 60 cm a stojanková batéria (navrhujem) alebo firemné 45 cm a „pod okno“?
4. **Návrh svietidiel zo Elektroinštalácie:** „Stropné“ v kúpeľni a WC → nástenné kúpeľňové IP44, v kuchyni → bodové,
   inak plafoniéra 10 W – je to zvyklosť firmy? Chce firma stropné svietidlo IP44 do kúpeľne alebo vonkajšie svietidlo
   (balkón) v cenníku?
5. **Dávkovač saponátu, kombinovaná rúra** – ponúkať v konfigurátore?
6. **Vynáška a doprava** spotrebičov – vždy raz na zákazku 110 € (aj pri jednom spotrebiči)?
7. **Spotrebiče „ak ich dodávate“** – dodáva firma spotrebiče vždy, alebo často iba zapája klientove (potom by
   odporúčania z 03 / 04 mali byť tichšie)?

### 11.3 Neoverené

Behom nič (iba `sumy.mjs`). Konkrétne: hlavný riadok pri veci v generátore a pohľade; text tlačidla „+ … z cenníka“ pri
inej dlaždici než Podlaha (`KartyVyrobkov.tsx`); pravidlo bez AI s viacerými vecami cez „a“ a voľbou slovom; správanie
`k10-agent-panel` po seede 10; pomocník stavu 03 v `lib/testy`; výskyt „Inde“ v karte veci pri zákazke bez miestností
v pohľade; dĺžky blokov pre AI (odhad zo znakov 03 / 05, nie z `textKonfiguratorovPrac`); obsah ostrej DB (iba kópia
`macguyver_stavba_test`); ceny príkladov (odhad, nie cenník dodávateľa).

---

## 12. Odchýlky pri stavbe – D3

Stavba definícií, naplnenia a zlatých sád (kolo k17, balík D3, vetva `k17-d3`). Definície:
`lib/data/jadro/definicie/{svietidla,drez,elektrospotrebice}.ts`, naplnenie `lib/data/jadro/naplnenie/{svietidla,drez,
elektrospotrebice}.ts`, prípravky `lib/testy/{svietidla,drez,elektrospotrebice,cennik-modulu,snimka-modulu,
naplnenie-db}.ts`, zlaté sady `lib/kalkulacia/konfigurator/{svietidla,drez,elektrospotrebice}.test.ts`, odtlačky
`snimka-10/12/14.test.ts`, DB testy `lib/data/sprava/definicie-{svietidla,drez,elektrospotrebice}.db.test.ts`.

| # | Návrh | Stavba | Prečo |
|---|---|---|---|
| D3-1 | 10: návrhy „Naraz:“ pri karte svietidla (J-N4-4) | **bez `navrhyMiestnosti`** | K9 odložilo; `overDefiniciu` (A1, U10) karte veci „Naraz:“ zakazuje |
| D3-2 | 10: riadok „… – Obývačka 2×, Spálňa 2×, Detská izba 2×, Chodba 3×“ (§3.3 rozpočet naživo) | „… – Obývačka 2×, Spálňa 2× a 2 ďalšie“, kusy pod „Inde“ = „– Inde 3×“ | dnešné skracovanie názvu riadku veci (03) – generátor sa nemenil; sumy rovnaké |
| D3-3 | 10: „+ Iné svietidlo“ – formulár „napr. Luster Maria“ | `vlastna.placeholder: 'napr. Luster Maria'` (U17) | pole jadra k17 existuje |
| D3-4 | 10: tvary iba pri LED páse | aj Svietidlo `svietidlo / svietidlá / svietidiel`; LED pás `pás / pásy / pásov` | vety s počtom (pás prepojenia „16 svetiel“ berie tvary 04) |
| D3-5 | 12: ikona koša `kos` | **`sut`** | `K17/ik/IKONY.md` §1 (B-ik) |
| D3-6 | 12: voľby drezu a batérie bez `kratko` | `kratko` „granitový drez“, „nerezový drez“, „stojanková batéria“, „batéria so sprškou“, „batéria pod okno“ | krátky popis výskytu a agent; názvy volieb sú dlhé |
| D3-7 | 12: odporúčanie zo 13 (linka) | v definícii je; **pri naplnení bez 13 sa vynechá** (pomocník A2 – `vynechane`) | 13 definuje D4 v tom istom behu; dvojprechod A2 ho nechá, keď 13 má dlaždicu `linka` |
| D3-8 | 12, 14: súčasť výrobku | **bez `hlavna: true`** (U5 nepoužité) | vzor 03 (✕ riadku vypne súčasť, vec ostane); `hlavna` by ✕ odobralo celú vec – na rozhodnutie koordinátora / B-obr |
| D3-8a | 12 / 14: voľba slovom v príkaze „neoverené / AI“ | `vPrikaze: true` pri type drezu a batérie a pri modeli umývačky (iba parameter s viac voľbami) | schopnosť U18 / J-N3-6 je v jadre; vykonanie je posledné v poradí B-ag (K8) – dáta sú pripravené |
| D3-9 | 14: ikona štartu „Práčka do kúpeľne“ neuvedená | `pracka` | odporúčanie `K17/ik/IKONY.md` §3 |
| D3-10 | 14: krok „Doprava“ | bez „Vlastná položka“ | tabuľka §5.3 ju pri kroku Doprava nemá |
| D3-11 | 10 / 12 / 14: zlatá sada „nad značkami spoločnej časti“ | `miestnostiSablony04()` (WC `wc`, Chodba `chodba`) | ten istý vstup ako zlatá sada 04 (štart „Podľa elektroinštalácie“ nad stavom 04 z tých istých miestností) |
| D3-12 | §9.1 `snimka-n4.test.ts`, `definicie-n4.db.test.ts` | jeden súbor na modul (`snimka-10/12/14`, `definicie-<kod>.db.test.ts`) | zadanie D (`snimka-<NN>.test.ts`, `definicie-<kod>.db.test.ts`) |
| D3-13 | snímka 10 | štart „Podľa elektroinštalácie“, návrhy a akcie kariet veci v druhom teste (odtlačky po zlúčení jadra A1) | prvý test vznikol pred jadrom; oddelené, aby zmena jadra bola viditeľná |

**Zlatá sada – výsledky (všetko na cent so `sumy.mjs`):** 10 B 242,61 · C 308,61 · D (Excel) 983,61 (presne
983,608000000408) · E 974,36 · F 297,32 · LED kuchyňa 66,00 / kúpeľňa 64,50; 12 A 553,55 · B 90,00 · C (Excel) 653,35 ·
D 379,50 · odporúčania 444,05 / 553,55 / 109,50; 14 A 2 176,92 · B 627,40 · C 811,16 · D (Excel) 2 798,58 · E 3 765,58 ·
F 1 482,42 · odporúčania 525,00 / 256,26 / 701,16 / 110,00. Nad databázou (definícia a ceny po naplnení): 10 B 242,61 aj
nad šablónami firmy, D 983,61; 12 A 553,55, C 653,35; 14 A 2 176,92, D 2 798,58 – vzorová zákazka po naplnení bez zmeny
(11 / 3 / 7 pôvodných položiek, 983,61 / 653,35 / 2 798,58 €).

**Nad jadrom A1 (zlúčené `k17-vrstvy`):** 10 štart A „Podľa elektroinštalácie“ 526,21 € (presne 526,209 – plafoniéra 9,
bodové 3, nástenné 4), G bez WC 495,54 €, H nad miestnosťami vzoru 453,70 € (aj nad databázou), E po úpravách 974,36 €;
mapovanie „závesné“ pred značkou, „iba vývod“ a kusy „Inde“ sa nenavrhujú, obsadená miestnosť sa znova nenavrhne; karta
bez kusu, „−“ na poslednom kuse kartu nechá, štart do pridanej karty iba do prázdnych miestností. Odtlačky týchto ciest
sú v druhom teste `snimka-10.test.ts`.

## § Stav po kole k17

Postavené a zlúčené v kole k17 (28. 11. 2026) – definícia, naplnenie, obrazovka, Správa a agent podľa tohto návrhu
s odchýlkami vyššie a v `docs/KOLO-K17.md`; zhrnutie kola, čo je odložené (K9) a merania: `docs/ODCHYLKY.md` „Kolo k17“.
