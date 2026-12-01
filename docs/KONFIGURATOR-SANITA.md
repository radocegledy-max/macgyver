# Dynamický konfigurátor 09 „Batérie / sanita / obklad / dlažba / radiátory“ – návrh stavby (kolo k17, skupina N1)

Stav k 28. 11. 2026. Zadanie: `…/podklady/k17/SPOLOCNE-NAVRH.md` (S1 – S14) a `…/podklady/k17/NAVRH-N1.md` (koncept
R1 – R6). Bez klikateľnej ukážky – kapitola §2.1 nahrádza ukážku a je záväzná pre obrazovku. Stavia sa na jadre 01 – 05
(`docs/KONFIGURATOR-DYNAMICKY.md` = 01, `…-MATERIAL.md` = 02, `…-ZDRAVOTECHNIKA.md` = 03, `…-ELEKTROINSTALACIA.md` = 04,
`…-PODLAHA.md` = 05 vrátane §10.1 a §11). Kde koncept nesedí s kódom alebo dátami, je to v texte **[Rozpor]** a v §8.

Kód som čítal vo worktree `k17-n1` (= `main` a4cc3a3, všetko po k16). Dáta: cenník a vzorová zákazka z výpisov
koordinátora, doplnené SELECTmi nad kópiou `macguyver_stavba_test` (`q.sh`: `katalog_polozka` + `katalog_cena` modulu 09,
`nastavenie_modulu`, `sablona_miestnosti`, miestnosti a položky 01 – 03 vzorovej zákazky). Nič som nespúšťal okrem
vlastného výpočtu `…/podklady/k17/n1/sumy.mjs` (BigInt, bez balíkov). Čo je **neoverené**, som v kóde nedohľadal.

Skratky: **plocha** = výskyt práce dlaždice `dlazba` alebo `obklad` konfigurátora 01 (napr. „60 × 60 · Kúpeľňa, WC ·
5,67 m²“); **karta** = voľba výrobku nakreslená ako karta (vzor 05); **vec** = dlaždica so zdrojom `kusyVMiestnostiach`
(vzor 03); **pás** = pás návrhu z iného konfigurátora (vzor 05 `PasPrepojenia`).

---

## 1. Zhrnutie

**Čo sa stavia**
- 09 je dynamický konfigurátor na tom istom jadre (S1): definícia `konfigurator_definicia` (`modulKod =
  'baterie-sanita-obklad-dlazba-radiatory'`), voľby v `Modul.konfig`, riadky s `konfigKluc`, ten istý strážca,
  operácie a `SkladanieDynamicke`. **Bez SQL migrácie.**
- **4 kroky, 15 dlaždíc:** *Dlažba a obklad* (karty výrobkov na plochy zo Stavby – práca), *Škáry a lišty*
  (škárovacia hmota, silikón, L lišta pri dverách, jolly profily – dopočítané), *Kúpeľňa a WC* (umývadlo, sprchový kút,
  vaňa, WC – veci po miestnostiach so súčasťami), *Radiátor a doplnky* (rebríkový radiátor, ventilátor, vešiak, polička,
  revízne dvierka). Rozpočet naživo po 7 sekciách cenníka (ako Excel), údaje výrobku do ponuky.
- **Zariaďovacie predmety sú sady (R1) bez nového jadra:** umývadlo = umývadlo + pileta + polsifón + batéria; typ
  batérie mení tri súčasti naraz cez `Sucast.podmienka` (vzor 03 umývadla), typ umývadla / zásteny / WC cez cenový
  parameter s cenou súčasti `podlaParametra` (vzor 03 radiátora), vlastný výrobok cez vlastnú voľbu, prepis ceny
  `prepisPodlaPolozky`, predaj firmy `predajZCennika` (k15).
- **Dlažba a obklad z prác 01 (R2) živo, ako 02:** m² plochy z 01 × (1 + rezerva) zaokrúhlené **nahor na celé balenia**
  (m² v krabici). Toto pravidlo dá **Excel firmy na cent**: 6,40 m² pokládky → 7,56 m² dlažby (7 × 1,08), 14,30 → 15,84
  (11 × 1,44), mozaika 2,50 → 3,00 (§2.4). 09 sa tým stáva **závislým modulom** od 01 (ako 02) – zosúladenie
  `doplnZavisle` je všeobecné, kód sa nemení (§2.8).
- **Návrhy z 03 a 01 (R3):** pás „V Zdravotechnike sa montuje WC (WC), umývadlo (Kúpeľňa) …“ s jedným tlačidlom
  a štart „Ako zdravotechnika“ – rozšírenie `prepojenie` (k16) o veci (kusy po miestnostiach), nie nový mechanizmus.
- **Jadro – 9 schopností** (§3): J-N1-1 zdroj *plochy práce* (`plochyPrace`) · J-N1-2 *balenie výskytu* · J-N1-3
  odvodené z viacerých dlaždíc a počet dverí · J-N1-4 *prepojenie pre veci* a pás za krok · J-N1-5 súvislosti
  prepojenia pre veci a plochy · J-N1-6 frázy rýchlych štartov · J-N1-7 otvorený konfigurátor nesúperí so svojimi
  dlaždicami (agent) · J-N1-8 cena firmy pri novej položke (seed) · J-N1-9 ✕ hlavného riadku veci odoberie vec.
- **Dáta:** 32 položkám vlastná prirážka (spoločný pomocník 04/05), 4 obnovené položky s cenami firmy z Excelu (import ich
  zlúčil – §4.1), 7 nových typov s cenou „príklad“, 2 existujúce položky bez ceny dostanú „príklad“.

**Čo sa nestavia:** druhý zdroj m² z plôch miestností pre dlažbu bez Stavby – práca (náhrada: vlastné m² a voliteľný
voliteľný návrh z miestností – §3, §8 bod 3), oprava zlúčených položiek cenníka seedom (S2 – §8 bod 1), zostavy 09 v dynamickom Skladaní
(precedens 05), prevod 37 pôvodných položiek vzoru na voľby, kuchynská sanita (drez, batéria – modul 12).

**Najväčšie riziká**
1. **Testy, ktoré berú 09 ako starý tabuľkový konfigurátor so 7 sekciami** – 12 e2e súborov (`SANITA` v
   `e2e/priprava/k4-skladanie.ts:25`: k4-skladanie, k4-zostavy, k4-drot, k4-bezpecnost, k4-asistent, k4-cesta, k4-export,
   k4-krok1, k4-ram, k10-agent-ai, k11-agent-prace, k12-suvislosti-prace) a DB testy (`lib/ai/moduly.db.test.ts`,
   `naplnenie`, `dotiahnutie`, `import`). Po k17 nebude **žiadny** modul bez definície so 7 sekciami ani so zostavami –
   koordinátor / skupina 18 musí rozhodnúť náhradu (§6.3). Toto je najväčšia práca mimo jadra.
2. **Dáta cenníka sú zo zlúčeného importu:** „Obklad“ má cenu mozaiky (135 €/m²) a údaje RAKO 60 × 120, „Súprava
   kotviaca“ cenu WC a kód umývadla, „Prahová lišta“ cenu sprchových dverí (507,58 € – E7). Bez §4.1 by prvá kúpeľňa
   vyšla o ~1 400 € drahšie.
3. **Polcentové stavy** – riadky `own` (prirážka na 10 miest) dávajú pri súčte, ktorý je presne na pol cente, cent
   menej: umývadlo so stojankovou batériou 179,27 € (cenník 179,28 €), stav F 374,27 € (§2.4). Zlatá sada ich musí mať.
4. **Druhý závislý modul od 01** – každá zmena v 01 prepočíta aj 09; šev strážcu a obchodu nad dvoma závislými modulmi
   (02 aj 09) nebol nikdy testovaný (§2.8).
5. **Kolízia mien s 03 a s názvom konfigurátora** – „pridaj radiátor“, „pridaj dlažbu“ sedí na dlaždicu aj na
   samotný konfigurátor 09 („… dlažba / radiátory“) – J-N1-7.

---

## 2. Konfigurátor 09

### 2.1 Ako to vidí rozpočtár (S12)

Rám, nadpis „Batérie / sanita / obklad / dlažba / radiátory“, Vrátiť (Ctrl Z), ⋯, pás „Miestnosti zákazky“
(`PasMiestnosti`, mená a značky stačia – rozmery treba iba 01, z ktorej sa berú plochy), rýchle štarty, záložky krokov
so sumou, rozpočet naživo vpravo (1 440), v dialógu (1 024), v hárku zdola (390) – všetko ako 03 – 05.

**Úvod (nič pridané) – „Začnite jedným klikom“** (`RychleStarty`, tri karty, popis zaokrúhlene):

| Karta | Ikona | Popis nad miestnosťami vzoru, 01 = štart „Kúpeľňa“, 03 = „Iba kúpeľňa a WC“ | Stíšená, keď … |
|---|---|---|---|
| Kúpeľňa so sprchou | `sprcha` | „23 položiek · 3 561 €“ | nikdy (bez plôch 01 pridá iba predmety) |
| Kúpeľňa s vaňou | `vana` | „23 položiek · 3 205 €“ | nikdy |
| Ako zdravotechnika | `prepoj` | „15 položiek · 1 700 €“ | „V Zdravotechnike zatiaľ nie je nič, k čomu by patril predmet.“ |

Štart iba pridáva (`pridajZoStartu`), jedna dávka, oznam „Nastavené: Dlažba, Obklad, … · Vrátiť“.

**Krok 1 „Dlažba a obklad“ – „Aká dlažba a obklad sa kúpia?“**

- **Pás návrhu** (keď 01 má plochy, ktoré ešte nemajú výrobok): „V Stavbe – práca sa kladie dlažba (Kúpeľňa, WC ·
  5,67 m²) a obkladá (Kúpeľňa · 20,24 m²).“ · vedľajšie tlačidlo „Dlažba 60 × 60 a obklad 60 × 120 na tie isté plochy“.
  Klik = pre každú plochu karta podľa formátu v 01 (mozaika → Mozaika, ostatné → prvá karta); pás zmizne, oznam
  „Pridané: Dlažba 60 × 60 – Kúpeľňa, WC; Obklad 60 × 120 – Kúpeľňa · Vrátiť“.
- **Dve mriežky kariet** (`KartyVolieb` – dve dlaždice s kartami v jednom kroku, každá so svojím nadpisom):
  - *Dlažba:* „Dlažba 60 × 60 · RAKO · svetlo béžová · 600 × 600 mm · 32,00 € / m²“, „+ Iná dlažba“ („Ak nie je
    v cenníku – zadáte názov, m² v balení a cenu za m²“).
  - *Obklad:* „Obklad 60 × 120 · RAKO · svetlo béžová · 600 × 1200 mm · 45,50 € / m²“, „Mozaika 30 × 30 · ALFA LUX ·
    biela matná · 30 × 30 (5 × 15) · 135,00 € / m²“, „+ Iný obklad“.
- **Ťuk na kartu** pridá výrobok a dá mu **voľné plochy, ktoré mu patria podľa formátu v 01** (bez mapovania všetky
  voľné); blok sa otvorí. Keď voľná plocha nie je, blok povie „Ťuknite na plochu zo Stavby – práca, kam pôjde.“
- **Blok výrobku** (`EditorKarty`): hlavička so vzorkou (obrázok položky alebo plôška s ikonou `dlazba` / `obklad`),
  „6,48 m² · 207,36 €“, ✕ (odoberie, Vrátiť).
  - „Na ktoré plochy:“ čipy plôch 01 (`aria-pressed`): „60 × 60 · Kúpeľňa, WC · 5,67 m²“; plocha iného výrobku tlmene
    „60 × 60 · Kuchyňa · 9,52 m² · teraz Iná dlažba“ – ťuk ju presunie (oznam „Kuchyňa: z Iná dlažba do Dlažba 60 × 60“).
    Plocha, ktorú 01 zmazala: tichá veta „Jedna plocha zo Stavby – práca už nie je – nič sa z nej neráta.“
  - „Rezerva na prerez:“ 5 % · **10 % · rovné kladenie** (predvolená) · 15 % · diagonálne alebo členité · vlastná [ %].
  - „Z čoho sa to skladá“: prepínač riadku; veta „5,67 m² + 10 % = 6,24 m² → 6 balení po 1,08 m² = 6,48 m²“; pole ceny
    „32,00 € / m²“ so štítkom (cenník / príklad / upravené), „Uložiť do Správy“ (Admin). Vypnutý: „Neráta sa – napríklad
    keď dlažbu kupuje klient sám. Škárovacia hmota a lišty sa rátajú ďalej.“
  - Bez plôch v 01 (01 vypnutá alebo bez dlažby): „V Stavbe – práca sa dlažba nekladie. Zadajte, koľko m² sa kúpi:“
    pole m² (`PoleCisla`, vlastné množstvo výskytu – rezerva a balenia platia ďalej).
- Sumy: záložka „Dlažba a obklad · 1 255,68 €“ (stav A).

**Krok 2 „Škáry a lišty“ – „Čo ešte treba k dlažbe a obkladu?“**

- **Odporúčanie** (`Odporucania`, k15): „K dlažbe a obkladu patrí škárovacia hmota, silikón a lišty pri dverách.“ ·
  „Pridať všetky tri · 69,30 €“ (iba keď je aspoň jedna dlažba alebo obklad s plochou alebo m²).
- **Škárovacia hmota** (vypnutá „15,25 € / ks“ +; zapnutá „2 ks · 30,50 €“): veta s poľom „2 ks – jedno balenie
  vystačí na [15] m² · dlažba a obklad 29,52 m²“, rozpis „Dlažba 60 × 60 6,48 m² · Obklad 60 × 120 23,04 m²“;
  „upravené · pôvodne 15 · pôvodné · Uložiť do Správy“ (k15/k16).
- **Silikón** (počítadlo s návrhom, vzor 05 prechodových líšt): „2 ks · Návrh: 2 – jedna kartuša na každú miestnosť
  s dlažbou alebo obkladom“; zmena = „upravené · návrh 2 · podľa návrhu“.
- **Lišta pri dverách** („Ukončovacia L lišta“): „2 ks · Návrh: 2 – jedna na každé dvere miestností s dlažbou“.
- **Jolly profily** (počítadlo, „2 ks · 21,60 €“ so štítkom „príklad“): „Kovový profil na vonkajšie hrany obkladu
  (2,5 m).“
- „+ Vlastná položka“.

**Krok 3 „Kúpeľňa a WC“ – „Čo sa namontuje do kúpeľne a na WC?“** (dlaždice vecí ako 03 – `DlazdicaVeci`, `KdeAKolko`,
`EditorVeci`)

- **Pás návrhu z 03**: „V Zdravotechnike sa montuje WC závesné (WC), umývadlo (Kúpeľňa) a sprchový kút (Kúpeľňa).“ ·
  „Pridať to isté“ – jedno tlačidlo pre všetky veci kroku, jedno Vrátiť; pridá iba kusy, ktoré tu ešte nie sú.
- **Umývadlo** (vypnuté „od 179,27 €“; zapnuté „1 ks · Kúpeľňa · 179,27 €“): „Kde a koľko“ (čipy miestností s − 1 +,
  „Inde“); „Umývadlo:“ Na dosku · Závesné · Nábytkové · „+ iné umývadlo“ (názov a cena); „Batéria:“ **Stojanková** ·
  Podomietková · Bez batérie; „Z čoho sa to skladá“ – riadky s prepínačom: Umývadlo na dosku 75,00 €, Pileta 18,04 €,
  Polsifón nábytkový 8,23 €, Batéria umývadlová stojanková 78,00 € *príklad*. Podomietková prepne batériu na
  „Batéria umývadlová podom.“ a pridá „Modul podomietkový“ a „Súpravu kotviacu“ (veta pod voľbou „K podomietkovej batérii
  patrí modul do steny a kotviaca súprava.“). „+ Pridať ďalšie umývadlo s iným nastavením“, „+ Vlastná položka“.
- **Sprchový kút**: „Zástena:“ **Posuvné dvere** · Walk-in stena · „+ iná zástena“; „Odtok:“ **Podlahový žľab** ·
  Sprchová vanička; „Batéria:“ **Podomietkový set** · Nástenná batéria; riadky: Sprchové dvere posuvné, Podlahový žľab,
  Rošt, Sprchový set podomietkový, Sprchová hlavica; „Ešte sa hodí:“ „Prahová lišta“ (čip, vypnutá – §8 bod 2).
- **Vaňa**: „Vaňa:“ **Akrylátová 130 × 70** · „+ iná vaňa“; riadky Vaňa, Podstavec, Sifón automat, Páska, Vaňová batéria.
- **WC**: „WC:“ **Závesné** · Kombi · „+ iné WC“; závesné = Modul podomietkový, Súprava kotviaca k WC, Súprava zvukovej
  izolácie, Tlačítko, Závesné WC, Sedátko; kombi = WC kombi so sedátkom *príklad*. Prvý kus do miestnosti so značkou `wc`,
  inak do kúpeľne, inak „Inde“.

**Krok 4 „Radiátor a doplnky“ – „Čo ešte patrí do kúpeľne?“**

- **Pás návrhu** (03 a 01): „V Zdravotechnike je elektrický rebríkový radiátor (Kúpeľňa); v Stavbe – práca sa osádzajú
  vešiaky (2) a polička pod obklad (1).“ · „Pridať to isté“.
- **Rebríkový radiátor**: „Radiátor:“ **Rebríkový 600 × 790** · „+ iný radiátor“; prepínač „S elektrickou tyčou“
  (vypnutý; zapnutý pridá „Vykurovacia tyč HT2 190,13 €“); riadky Radiátor rebrík 481,20 €, Záslepka 2,03 €.
- **Ventilátor**, **Vešiak**, **Polička do sprchy**, **Revízne dvierka** – veci s jedným riadkom („1 ks · Kúpeľňa ·
  52,54 €“; dvierka so štítkom „príklad“).

**Rozpočet naživo** (`rozpocetPoSekciach`, stav A – 23 riadkov · 3 561,03 €):

```
Dlažba / Obklad                                        1 324,98 €
  Dlažba – Kúpeľňa, WC              6,48 m² × 32,00 €     207,36 €   tlmene: 5,67 m² + 10 %, balenie 1,08 m²
  Obklad 60 × 120 cm – Kúpeľňa     23,04 m² × 45,50 €   1 048,32 €   tlmene: 20,24 m² + 10 %, balenie 1,44 m²
  Škárovacia hmota                      2 ks × 15,25 €      30,50 €   tlmene: 1 ks na 15 m²
  Silikón                               2 ks ×  9,13 €      18,27 €   tlmene: návrh
  Ukonč. lista L na dver. otvor         2 ks × 10,27 €      20,53 €   tlmene: návrh
Umývadlá / Batérie                                       179,27 €
Sprchový kút / Batéria                                 1 157,61 €
WC                                                       363,40 €
Radiátor / Ventilátor                                    535,77 €
```

Každý riadok má ✕ s Vrátiť; ✕ hlavného riadku výrobku (Umývadlo na dosku, Sprchové dvere …) odoberie celú vec
(`Sucast.hlavna` pri veci – J-N1-9), ✕ iného riadku vypne iba ten riadok (03).

**Šírky.** 1 440: karty dvoch dlaždíc 2 × 2 nad sebou, bloky pod nimi, veci v mriežke dlaždíc ako 03; 1 024: karty dve
vedľa seba (`@container` 640 px – k16 C bod 4), rozpočet v dialógu; 390: karty v stĺpci, čipy plôch zalomené, ciele
≥ 44 px, žiadne vodorovné pretečenie ani so štyrmi blokmi a otvoreným hárkom. Prístupnosť ako 05: karty `button`
s `aria-expanded`, čipy `aria-pressed` s názvom „60 × 60, Kúpeľňa a WC, 5,67 m², teraz Iná dlažba – presunúť sem“,
rezerva `radiogroup`, prepínače `role="switch"`, polia s prístupným názvom („Koľko m² vystačí jedno balenie
škárovacej hmoty“).

### 2.2 Definícia (S1, tabuľka)

Ceny = predaj / MJ cenníka (`own` s vlastnou prirážkou, *príklad* = `inherit` 20 %). `M` = `{ miestnosti: true }`,
`MAT` = `{ material: true }`. Sekcia riadku = sekcia dlaždice (sekcia hlavnej položky cenníka, záloha konštanta
`SEKCIE_09`) – **nie** sekcia položky súčasti (zlúčená „Súprava kotviaca“ je v cenníku v „Umývadlá / Batérie“, riadok WC
patrí do „WC“).

| Krok · dlaždica (ikona) | Zdroj · miesta | Parametre a voľby | Súčasti / riadky (kľúč · pravidlo · podmienka) → položka · cena |
|---|---|---|---|
| `obklad` · **`dlazba`** Dlažba (`dlazba`), karty, značka `obklad`, opakovanie, sekcia *Dlažba / Obklad* | **`plochyPrace`** 01 `dlazba` (J-N1-1); prepojenie 01 `dlazba`, `format` → karty, `inak: dlazba60` | `vyrobok` (cena): `dlazba60` „Dlažba 60 × 60“ (balenie **1,08**) · vlastná `material` „Iná dlažba“; `rezerva`: r5 · **r10** · r15 · vlastná | `:hl` ⌈r2(Σ plôch × (1 + r)) ÷ b⌉ × b m² (J-N1-2), názov `[MAT, M]` → *Dlažba* 32,0000 |
| `obklad` · **`obklad`** Obklad (`obklad`), karty, značka `obklad` | `plochyPrace` 01 `obklad`; prepojenie `format`: `moz → mozaika`, `inak: obklad120` | `vyrobok`: `obklad120` „Obklad 60 × 120“ (1,44) · `mozaika` „Mozaika 30 × 30“ (1) · vlastná „Iný obklad“; `rezerva` ako dlažba | `:hl` ako dlažba → *Obklad 60 × 120 cm* 45,5000 / *Mozaika 30 × 30 (5 × 15) cm* 135,0000 (obnovené – §4.1) |
| `doplnky` · **`skarovacia`** Škárovacia hmota (`skarovanie` – nová) | vypínač, bez hlavného riadku | 15 m² na balenie (upraviteľné) | `:hmota` (hlavná) `kusyDlazdic` značka `obklad`, deliteľ **15**, „jedno balenie vystačí na“ → *Škárovacia hmota* 15,2500 |
| `doplnky` · **`silikon`** Silikón (`silikon`) | `odvodene` `pocetMiestnosti` z `dlazba` + `aj: [obklad]` (J-N1-3), vlastné = „upravené“ | – | `:hl` ks → *Silikón* 9,1330 |
| `doplnky` · **`listaL`** Lišta pri dverách (`lista`) | `odvodene` veličina **`dvere`** z `dlazba` (J-N1-3) | – | `:hl` ks → *Ukonč. lista L na dver. otvor* 10,2670 |
| `doplnky` · **`jolly`** Jolly profily (`jolly`) | `kusy`, predvolene 2 | – | `:hl` ks → *Ukončovacie profily jolly* 10,80 *príklad* |
| `kupelna` · **`umyvadlo`** Umývadlo (`umyvadlo`), opakovanie, sekcia *Umývadlá / Batérie* | `kusyVMiestnostiach` [`kupelna`, `wc`]; prepojenie 03 `umyvadlo`, `bat → bat` | `typ` (cena): `doska` · `zavesne` · `nabytkove` · vlastná „iné umývadlo“; `bat` (info): **`stoj`** · `podom` · `bez` | `umyvadlo` (hlavná, `podlaParametra typ`) → *Umývadlo na dosku* 75 / *Umývadlo závesné* 90 / *Umývadlo nábytkové* 108; `pileta` → *Pileta umývadlová*; `sifon` → *Polsifón nábytkový*; `batStoj` (`bat = stoj`) → *Batéria umývadlová stojanková* 78; `batPodom` (`podom`) → *Batéria umývadlová podom.* 220,50; `modul` (`podom`) → *Modul podom. pre umývadlo*; `kotva` (`podom`) → *Súprava kotviaca k umývadlu* 13,792 – všetko `hlavne` (1 na kus), názov `[MAT, M]` |
| `kupelna` · **`sprcha`** Sprchový kút (`sprcha`), opakovanie, *Sprchový kút / Batéria* | `kusyVMiestnostiach` [`kupelna`]; prepojenie 03 `sprcha` | `zastena` (cena): `posuvne` · `walkin` · vlastná; `odtok` (info): **`zlab`** · `vanicka`; `bat` (info): **`set`** · `nastenna` | `zastena` (hlavná) → *Sprchové dvere posuvné* 507,583 / *Sprchová stena walk-in* 348; `prah` (`zlab`, **vypnutá**, „Ešte sa hodí“) → *Prahová lišta*; `zlab` (`zlab`) → *Podlahový žľab*; `rost` (`zlab`) → *Rošt pre podlahový žľab*; `vanicka` (`vanicka`) → *Sprchová vanička so sifónom* 156; `set` (`set`) → *Sprchový set podomietkový*; `hlavica` (`set`) → *Sprchová hlavica*; `batNast` (`nastenna`) → *Sprchová batéria nástenná so sprchovou súpravou* 114 |
| `kupelna` · **`vana`** Vaňa (`vana`), *Vaňa / Batéria* | `kusyVMiestnostiach` [`kupelna`]; prepojenie 03 `vana` | `typ` (cena): `akryl` „Akrylátová 130 × 70“ · vlastná | `vana` (hlavná) → *Vaňa*; `podstavec`; `sifon` → *Sifón vaňový automat*; `paska` → *Páska k vani*; `bateria` → *Vaňová batéria* |
| `kupelna` · **`wc`** WC (`wc`), opakovanie, *WC* | `kusyVMiestnostiach` [`wc`, `kupelna`]; prepojenie 03 `wc`, `parametre: { typ: zavesne }` | `typ` (cena): **`zavesne`** · `kombi` · vlastná „iné WC“ | `misa` (hlavná) → *Závesné WC* / *WC kombi so sedátkom* 180; pri `nie kombi`: `modul` → *Modul podomietkový*, `kotva` → *Súprava kotviaca k WC* 32,60, `izolacia`, `tlacidlo` → *Tlačítko ovládacie*, `sedatko` → *Sedátko pomalé sklápanie* |
| `radiator` · **`radiator`** Rebríkový radiátor (`rebrik`), *Radiátor / Ventilátor* | `kusyVMiestnostiach` [`kupelna`]; prepojenie 03 `rebrik`, `parametre: { tyc: true }` | `typ` (cena): `rebrik` „Rebríkový 600 × 790“ · vlastná; `tyc` (prepínač) „S elektrickou tyčou“ | `radiator` (hlavná) → *Radiátor rebrík*; `tyc` (`tyc` zapnutý) → *Vykurovacia tyč HT2*; `zaslepka` → *Záslepka* |
| `radiator` · **`ventilator`** Ventilátor (`ventilator`) | `kusyVMiestnostiach` [`kupelna`] | – | `ventilator` (hlavná) → *Ventilátor axiálny s časov.* |
| `radiator` · **`vesiak`** Vešiak (`vesiak`), *Doplnky* | `kusyVMiestnostiach` [`kupelna`]; prepojenie 01 `vesiak` (zdroj kusy) | – | `vesiak` (hlavná) → *Vešiaky* |
| `radiator` · **`policka`** Polička do sprchy (`policka`), *Doplnky* | `kusyVMiestnostiach` [`kupelna`]; prepojenie 01 `policka` | – | `policka` (hlavná) → *Polička do sprchy pod obklad* 180,768 (`inherit`) |
| `radiator` · **`revizne`** Revízne dvierka (`revizne` – nová), *Radiátor / Ventilátor* | `kusyVMiestnostiach` [`kupelna`] | – | `dvierka` (hlavná) → *Revízne dvierka* 36 *príklad* |

Cenové parametre vecí (`typ`, `zastena`) majú voľby s `katalog: null` – cenu nesie mapa súčasti `podlaParametra`
(`overDefiniciu` 03 bod 6, vzor radiátora 03); vlastná voľba má cenu iba z prepisu pod variantným kľúčom. Cenový parameter
kariet (`vyrobok`) má naopak `katalog` vo voľbe (hlavný riadok – vzor 05).

Koreň definície: `prepisPodlaPolozky`, `predajZCennika`, `rozpocetPoSekciach`, `udajeDoRiadku`: true; texty ako 05 +
`inde: 'Inde'`; kroky `kupelna`, `radiator`, `doplnky` majú `vlastnaPraca: true`, krok `obklad` nie („+ Iná dlažba /
obklad“). Mapovanie prepojenia dlažby `volby: {}` (všetky formáty 01 → `dlazba60`); umývadla `{ stoj, podom, bez }` na
tie isté id (03 a 09 majú zhodné id volieb batérie – zámerne).

**Rýchle štarty** (S6) – `vs(…)` ako 03 / 05:

| id · názov (ikona) | Výskyty | `bezMiesta` |
|---|---|---|
| `sprcha` Kúpeľňa so sprchou (`sprcha`) | `dlazba` + `obklad` (`podlaPrepojenia`), `skarovacia` (`ak: niektorá dlazba / obklad`), `silikon` (to isté), `listaL` (`ak: dlazba`), `umyvadlo`, `sprcha`, `wc`, `radiator`, `ventilator` | – (veci bez kúpeľne idú „Inde“ ako 03) |
| `vana` Kúpeľňa s vaňou (`vana`) | to isté s `vana` namiesto `sprcha` | – |
| `zdravotechnika` Ako zdravotechnika (`prepoj`) | `umyvadlo`, `sprcha`, `vana`, `wc`, `radiator` – každý `podlaPrepojenia` (J-N1-4) | „V Zdravotechnike zatiaľ nie je nič, k čomu by patril predmet.“ |

Frázy štartov (J-N1-6): „kupelna so sprchou“, „kupelnu so sprchou“, „kupelna s vanou“, „kupelnu s vanou“, „ako
zdravotechnika“, „podla zdravotechniky“.

**Odporúčanie** kroku `doplnky`: podmienka `{ vsetky: [{ niektora: [{ dlazdica: 'dlazba', sMiestnostou }, { dlazdica:
'obklad', sMiestnostou }] }, nie skarovacia, nie silikon, nie listaL] }`, `dlazdica: 'skarovacia'`, `aj: [silikon,
listaL]`, „Pridať všetky tri“, frázy „skary a listy“, „skarovaciu hmotu a listy“.

### 2.3 Generátor – hraničné prípady a čo testovať

| Prípad | Správanie |
|---|---|
| zákazka bez miestností | plochy 01 sú bez rozpisu (01 ráta 0 m² alebo vlastné množstvo) – karta pridá výrobok, m² z plôch s vlastným množstvom platia; veci idú „Inde“ (03); silikón a lišta návrh 0 |
| miestnosť bez rozmerov | ráta ju 01 (0 m², „bez rozmeru“) – čip plochy ukáže 0 m² a vetu „Doplňte rozmery v Stavbe – práca“; počet miestností a dverí (silikón, lišta) ju **ráta** |
| zaniknutá miestnosť | veci: kusy pod „Inde“ (03 `zlucZaniknute`); plochy: rieši 01 (plocha stratí miestnosť a m²) |
| zaniknutá plocha (výskyt 01 odobratý) | id ostane vo `Vyskyt.plochy`, generátor ho vynechá, `VysledokVyskytu.zanikle = 1` → tichá veta; pás ponúkne novú plochu |
| 01 vypnutá / bez volieb | `praceZdroja` vráti nič → výrobky bez plôch, riadky zmiznú (ako skupina 02); veta „Stavba – práca je vypnutá – m² sa nedajú zistiť. Zapnite ju alebo zadajte m² ručne.“ |
| plocha 01 s vlastným množstvom | m² platia (6,40 m²), miestnosti nie sú – silikón a lišta ju nerátajú (návrh menší – rozpočtár upraví) |
| tá istá plocha v dvoch výrobkoch | akcie to nedovolia (presun); generátor by rátal obe (žiadna chyba – ako 05 karty) |
| vypnutý hlavný riadok výrobku | `hlavnyVypnuty` (k16): riadok nevznikne, škárovacia hmota ráta ďalej m² výskytu |
| vypnutý riadok veci | `StavSucasti.zapnuta: false` (03) – riadok nevznikne, ostatné súčasti áno |
| položka bez ceny / chýbajúca v cenníku | riadok „bez ceny“, skok na pole ceny (`cielPolozky`); seed hlási `chybajucePolozky` |
| vlastná voľba (Iná dlažba 18 € / m², 1,44 m² v balení) | `VolbaZakazky` druhu `material` s `balenie`; cena iba z prepisu pod kľúčom voľby (`klucPrepisu`); bez balenia m² na 2 miesta |
| vlastný výrobok veci (iné umývadlo) | cena pod variantným kľúčom `umyvadlo.typ.x-…` (03 `cenaPodlaVolby`); názov riadku = názov voľby |
| viac výskytov | umývadlo, sprcha, WC s opakovaním („+ ďalšie s iným nastavením“, 03); karty: jedna voľba = jeden výskyt (05) |
| podomietková → stojanková | `podmienka` súčastí – 3 riadky zmiznú, 1 pribudne, prepis ceny pod `k-<uuid>` ostáva pre položku |
| 03 vypnutá | pás kroku 3 / 4 a štart „Ako zdravotechnika“ sa neukážu / stíšia; riadky 09 sa nemenia (iba návrh) |
| rezerva 0 % / vlastná 12 % | 5,67 m² → 5,67 → 6 bal → 6,48; 12 %: 6,35 → 6 bal → 6,48 (balenie prekryje rozdiel – veta to ukáže) |

**Čo testovať** (`lib/kalkulacia/konfigurator/sanita.test.ts`, `generuj.test.ts`, `volby.test.ts`, `akcie.test.ts`):
1. 01 – 05 bez zmeny: `snimka-0102`, `snimka-03`, `snimka-04`, zlatá sada 05 (`podlaha.test.ts`) – odtlačky sa
   neprepisujú.
2. Zlatá sada §2.4 nad `lib/testy/sanita.ts` (preklad názvov na pevné id, snímka s `predaj` pri 32 položkách, stav 01
   štart „Kúpeľňa“, stav 03 štart „Iba kúpeľňa a WC“ a „Kompletná“): každý riadok, súčet, počet, odhady tlačidiel.
3. Plochy: zaniknutá, vlastné množstvo 01, presun medzi kartami, mapovanie formátu (mozaika), 01 vypnutá.
4. Balenie: r2 pred nahor (5,67 → 6,237 → 6,24 → 6 bal), bez balenia, vlastná voľba s balením, vlastné množstvo.
5. Odvodené: `aj` (zjednotenie miestností dvoch dlaždíc), `dvere`, miestnosti plôch.
6. Prepojenie vecí: rozmiestnenie z 03 (Kúpeľňa 1 + WC 1 = jeden výskyt so 2 kusmi), dve voľby batérie = dva výskyty,
   zdroj `kusy` (01 vešiak 2) na predvolené miesto, už pridané kusy sa nenavrhnú, 03 vypnutá.
7. Determinizmus a 40 náhodných volieb (`nahodne.test.ts`) s `plochy`, balením a vlastnou rezervou.

### 2.4 Zlatá sada a kontrola Excelu (S10)

Nezávislý výpočet `…/podklady/k17/n1/sumy.mjs` (BigInt; pravidlá enginu: veličiny r2, rezerva r2(Σ × (1 + r)),
balenie ⌈÷ b⌉ × b, `own` = q × nákup × (1 + round10(round4(nákup × (1 + v)) ÷ nákup − 1)), v = `najkratsiaPrirazka`).
Miestnosti `MIESTNOSTI_VZORU_01` so značkami `ZNACKY_MIESTNOSTI` (WC so značkou `wc`), výška 2,6. **01 = štart
„Kúpeľňa“**: dlažba Kúpeľňa + WC = 4,32 + 1,35 = **5,67 m²** (60 × 60), obklad Kúpeľňa po strop = 8,40 × 2,6 − 0,8 × 2 ×
1 = **20,24 m²** (120 × 60).

| Stav | Riadky | Spolu bez DPH (engine) | presne |
|---|---|---|---|
| **A** štart „Kúpeľňa so sprchou“ – dlažba 6,48 m², obklad 23,04 m², škárovacia 2, silikón 2, lišta 2, umývadlo (stojanková), sprchový kút, WC závesné, radiátor bez tyče, ventilátor | **23** | **3 561,03 €** | 3 561,0330000454 |
| **B** štart „Kúpeľňa s vaňou“ | **23** | **3 205,26 €** | 3 205,2620000001 |
| **C** štart „Ako zdravotechnika“, 03 = „Iba kúpeľňa a WC“ (umývadlo Kúpeľňa, sprcha Kúpeľňa, WC) | **15** | **1 700,29 €** | 1 700,2860000270 |
| **C2** „Ako zdravotechnika“, 03 = „Kompletná“ (+ elektrický rebrík → radiátor s tyčou) | 18 | 2 373,64 € | 2 373,6360000255 |
| **D** A + tyč, 2 vešiaky, polička, revízne dvierka, 2 jolly | 28 | 4 016,44 € | 4 016,4420000409 |
| **E** A + mozaika 2,50 m² (01 vlastné množstvo → 3,00 m²) + podomietková batéria (škárovacia 3) | 26 | 4 234,95 € | 4 234,9500000375 |
| **F** WC kombi + závesné umývadlo so stojankovou batériou vo WC | 5 | **374,27 €** | 374,2749999998 – **pol cent**: s predajom cenníka 374,275 → 374,28 € |
| **X** kontrola Excelu (nižšie) | 35 | **5 633,89 €** | 5 633,8940000342 |
| X2 = X + jolly 2 ks + revízne dvierka 1 ks (príklad) | 37 | 5 691,49 € | – |

Medzivýsledky A: krok 1 1 255,68 € · krok 2 69,30 € · krok 3 1 700,29 € · krok 4 535,77 €; sekcie §2.1. Hlavičky vecí:
umývadlo stojanková **179,27 €** (presne 179,2749999968 – cenník by dal 179,28 – druhý polcentový prípad, platí engine,
k16 §10.1 bod 6), podomietková 432,94 €, sprchový kút 1 157,61 € (s prahovou lištou 1 665,20 €), vaňa 801,84 €, WC
363,40 €, radiátor 483,23 € / s tyčou 673,35 €. Odporúčanie kroku 2 „Pridať všetky tri · 69,30 €“. Karty „32,00 € /
m²“, „45,50 € / m²“, „135,00 € / m²“.

**Kontrola Excelu (37 položiek vzorovej zákazky).** Zadané tie isté veci a množstvá: plochy 01 s vlastným množstvom
podľa ručných položiek 01 vzoru (pokládka dlažby 6,40 m², obklad 120 × 60 14,30 m², mozaika 2,50 m²), rezerva 10 %,
silikón a lišta upravené na 2, umývadlo s podomietkovou batériou, sprchový kút s prahovou lištou, vaňa, WC závesné,
radiátor s tyčou, ventilátor, 2 vešiaky, polička:
- tile riadky z pravidla vyjdú **presne ako Excel**: 6,40 → 7,04 → 7 bal × 1,08 = **7,56 m²**; 14,30 → 15,73 → 11 × 1,44
  = **15,84 m²**; 2,50 → 2,75 → 3 × 1 = **3,00 m²**; škárovacia ⌈26,40 ÷ 15⌉ = **2**;
- **predaj 5 633,89 € = súčet všetkých 37 položiek vzoru na cent** (nákup 4 696,13 € tiež) – rozdiel 0,0000000342 €
  (`own` na 10 miest). Excel / Zhrnutie má **4 780,38 €**, lebo vynecháva sprchovú hlavicu a celú sekciu Vaňa (853,51 €,
  `excel.md` §0 bod 2, §7.3, E1) – konfigurátor ráta všetko (zadanie);
- Jolly profily a Revízne dvierka sú v Exceli bez ceny (0 €); v konfigurátore „príklad“ 21,60 € + 36,00 € = 57,60 € (X2);
- zhoda platí iba s **obnovenými položkami** §4.1 (Obklad 60 × 120 45,50 €, Súprava kotviaca k umývadlu 13,792 €);
  s dnešnou zlúčenou „Obklad“ (135 €) by obklad vyšiel 2 138,40 € namiesto 720,72 € (+1 417,68 €) a kotva +18,81 €.

### 2.5 Rozhranie – prvok po prvku (S12, pre agenta obrazovky)

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| rám, nadpis, Vrátiť, ⋯, pás miestností, záložky krokov so sumou, spodná lišta, „+ Vlastná položka“ | existuje | `HlavickaRamu`, `PasMiestnosti`, `KrokyKonfiguratora`, `SpodnaListaDynamicka`, `VlastnaPraca` |
| rýchle štarty (3, stíšený s vetou) | existuje, rozšíriť | `RychleStarty`; jadro: `podlaPrepojenia` pre veci a plochy (J-N1-1, J-N1-4) |
| **pás návrhu za krok** (viac prepojení, jedno tlačidlo) | rozšíriť | `PasPrepojenia` z `pasPrepojenia(z, krok)` – dnes prvá dlaždica s návrhom (`pohlad.ts:2188`); nové: zoznam všetkých dlaždíc kroku s návrhom, veta zložená z ich `veta` + miest, tlačidlo `pridajPodlaPrepojeniaKroku` |
| dve mriežky kariet v kroku | existuje (overiť) | `SkladanieDynamicke.tsx:294` už mapuje všetky dlaždice s `kartyVolieb` – nadpis každej mriežky = názov dlaždice (nový malý `h3`) |
| karta výrobku, „+ Iná dlažba“ s poľom „m² v balení“ | rozšíriť | `KartyVolieb`, `VlastnaVolba` (druh `material` – dnes názov, balenie, cena v skupine 02) |
| **čipy plôch** („Na ktoré plochy:“) | nový (malý) | `cipyPloch(z, dl, vyskyt)` v `pohlad.ts` + `CipPrepinaca` (vzhľad `KamPojde`); prepni = `prepniPlochu` |
| veta rezervy a balenia | rozšíriť | `vetaRezervy` + `VysledokVyskytu.balenie` („→ 6 balení po 1,08 m² = 6,48 m²“) |
| m² bez plôch (vlastné množstvo karty) | rozšíriť | `PoleCisla` nad `nastavVlastneMnozstvo` v `EditorKarty` (dnes karty vlastné množstvo neponúkajú) |
| škárovacia hmota (veta s poľom, rozpis) | existuje | 05 podložka: `vetaDelitela`, `PoleNaKus`, `zDlazdic.vyskyty` |
| silikón, lišta (počítadlo s návrhom) | existuje | 05 prechodové lišty (`JednoduchaDlazdica`, `vetaNavrhu`); popisy z definície |
| veci (Kde a koľko, voľby, riadky, Ešte sa hodí, ďalší výskyt) | existuje | 03 `DlazdicaVeci`, `KdeAKolko`, `EditorVeci`, `ParameterVolby`, `RiadokMaterialu`, `EsteSaHodi` |
| tichá veta pod voľbou batérie | existuje | `poznamky` (k16) s `ak: { parameter: 'bat', je: ['podom'] }` |
| rozpočet po sekciách s „odkiaľ“, ✕ hlavnej súčasti | existuje, rozšíriť | `zoznamRozpoctu` (`rozpocetPoSekciach`), `odkialRiadku` + text balenia |
| ikony | nové | `skarovanie`, `revizne` (§5) |

### 2.6 Správa (S8)

Editor (`components/sprava/konfiguratory/definicia/*`, `lib/sprava/definicia/*`) po k16 vie: veci (`Veci.tsx`), karty a
„+ Podlaha z cenníka“ (`KartyVyrobkov.tsx`), rezervu pri dlaždici z miestností, súčasti s podmienkou, `kusyDlazdic`
s deliteľom a „Iba pri voľbe“, odvodené množstvo (`ZakladDlazdice.tsx`), prepojenie s mapovaním a vety v bloku
(`NavrhyDlazdice.tsx`), štarty s „Kde“ a „Ako v konfigurátore …“ (`RychleStarty.tsx`), box „Ceny a riadky v zákazke“.
Najmenšie doplnky (ľudská reč, žiadny JSON):
1. **Zdroj „Plochy z iného konfigurátora“** (`ZDROJE_MNOZSTVA` v `lib/sprava/definicia/texty.ts`): konfigurátor,
   práca („Dlažba“), „Iba plochy, kde …“ (`PodmienkaPrace.tsx` – existuje pre 02); ponúka sa iba pri dlaždici s kartami.
2. **Karta:** pole „m² v balení (nepovinné)“ (`VolbaCeny.balenie`); vlastná voľba „s balením“ pri kartách.
3. **Prepojenie bez parametra a s pevnými voľbami** (veci): „Podľa voľby tam: – / [Batéria ▾]“, „Navrhnuté veci
   dostanú: S elektrickou tyčou – áno“; pri plochách mapovanie formátov („Mozaika 30 × 30 → [Mozaika 30 × 30 ▾]“,
   „Iné → [Obklad 60 × 120 ▾]“).
4. **Odvodené:** „aj z dlaždice …“ (zaškrtávačky) a veličina „počet dverí“ (`VELICINY_ODVODENE`).
5. **Rýchly štart:** „Ako v konfigurátore Zdravotechnika“ aj pri veciach (dnes pri kartách – **neoverené**, či je
   prepínač viazaný na karty) a frázy agenta (normalizované po opustení poľa, k16 B2 bod 4).
6. **Cenník:** údaje položky (výrobca, popis, rozmer, kód) a obrázok upraví Admin vo `FormularUdajov` / `ObrazokPolozky`
   – existuje; „Prirážka: podľa konfigurátora / vlastná“ sa ukáže sama (09 má `predajZCennika`).

**Zostavy 09** (úvodné „WC závesné – komplet“, „Umývadlo s podomietkovou batériou“ – `lib/data/jadro/uvodne-zostavy.ts:61,
74`) ostávajú v Správe, v dynamickom Skladaní sa nedajú použiť (precedens 05, `ODCHYLKY.md` k16). Rozbije to
`e2e/k4-zostavy.spec.ts` (zostavy sa tam skúšajú práve na 09 – §6.3); obsahovo ich nahrádzajú veci WC a Umývadlo.

### 2.7 Agent, AI, skripty (S7)

| Príkaz / miesto | Dnes / treba | Ako |
|---|---|---|
| „pridaj umývadlo do kúpeľne“, „pridaj WC“, „pridaj vaňu“, „pridaj 2 vešiaky do kúpeľne“, „pridaj sprchový kút“ | **funguje** (k14 – veci: počet, koncovka miestností, predvolené miesto) | `pridajZPrikazu` → `pridajKusy`; obrazovka rozbalí vec |
| „pridaj radiátor“, „pridaj dlažbu“, „pridaj obklad“ v Skladaní 09 | **treba** (J-N1-7) | slovo sedí na dlaždicu aj na názov konfigurátora 09 („… dlažba / radiátory“) → dnes čipy „Práca / Konfigurátor“ (`pracaAleboKonfigurator`); otvorený zapnutý konfigurátor nemá súperiť so svojimi dlaždicami (**neoverené**, či k16 „pridaj podlahu“ v 05 to už rieši) |
| „pridaj mozaiku“, „pridaj dlažbu 60 × 60“, „pridaj inú dlažbu“ | **treba** (malé) | karty k16 (`DlazdicaPrikazu.karty`); pri plochách `pridajKartu` dá voľné plochy podľa mapovania; koncovka „do kúpeľne“ = plochy, ktorých miestnosti obsahujú Kúpeľňu |
| „dlažba a obklad podľa stavby“, „obklad podľa stavby“ | **treba** (malé) | frázy prepojenia (`Prepojenie.frazy`, k16) → pás kroku |
| „predmety podľa zdravotechniky“, „ako zdravotechnika“ | **treba** | fráza prepojenia veci (pás kroku 3 + 4) / fráza štartu (J-N1-6) |
| „kúpeľňa so sprchou“, „kúpeľňa s vaňou“ | **treba** (J-N1-6) | `RychlyStart.frazy` – celý príkaz = fráza → `pridajZoStartu`, jedno Vrátiť |
| „pridaj škáry a lišty“ | **funguje** (k16) | `Odporucanie.frazy` |
| AI `navrhni_prace` | veci funguje (k14); **treba** karty s plochami | `miestnosti` z nástroja → plochy s tými miestnosťami; bez miestností voľné plochy; schéma nástroja **bez zmeny** |
| text pre AI (`textKonfiguratorovPrac`, `lib/ai/kontext.ts:389`) | **treba** (malé) | `MNOZSTVO_DLAZDICE['plochyPrace']` (exhaustívny záznam – A), dlaždice s plochami: jedna veta „m² sa berú z plôch Stavby – práca“; veci tvarom 03. Odhad bloku 09 ≈ 2 400 znakov ≈ **0,7 – 0,8 tis. tokenov** (blok 03 má 2 356 zn.), iba keď je 09 v zozname; zlaté reťazce 01 – 05 a schéma nástrojov bajtovo rovnaké |
| „Uložiť zákazku ako skript“ (`lib/agent/zo-zakazky.ts`) | **treba** | plochy → výskyt štartu `podlaPrepojenia` (karta podľa mapovania); priradenie inej plochy, vlastná voľba, vlastné m² → `Nezahrnute` („Dlažba Kuchyne je ručne priradená – skript ju dá podľa formátu.“); veci k14 |
| krok skriptu `rychlyStart`, `spustenie.ts` | funguje / S | spustenie odovzdá `ine` (k16) aj pre veci |

### 2.8 Prepojenia a súvislosti (S5)

- **01 → 09 plochy – živé** (zdroj `plochyPrace`, J-N1-1): m² priradenej plochy sa menia s 01 (ako materiál 02).
  **Nová plocha v 01 je iba návrh** (pás), nič sa samo nepridá. **[Rozpor so S5]** – S5 hovorí „návrhy, nie živé
  väzby“; koncept R2 chce `zPrace` „ako 02“. Odporúčam živé m² (rozpočtár by inak musel ručne dorovnávať m² po každej
  zmene 01 a Excel kontrola by nesedela); §8 bod 4.
- **Závislý modul:** `zdrojeDefinicie` dostane aj moduly zdroja `plochyPrace` → `zavisleModuly` / `doplnZavisle`
  (`zosuladenie.ts:140 – 174`) a strážca zosúladia 09 pri každej zmene 01 bez zmeny kódu. Hĺbka 1 platí (01 nie je
  závislá). Nový šev: dávka v 01 musí zosúladiť **dva** závislé moduly (02 aj 09) – test v A a E2E v C. Dôsledok pre
  ostatné skupiny: z 09 nesmie nikto počítať `zPrace` / `plochyPrace` (hĺbka 1).
- **03 → 09 a 01 → 09 veci – návrh** (J-N1-4): pás kroku a štart; riadky 09 od 03 nezávisia.
- **Súvislosti (J-N1-5)** – `suvislostiPrepojenia` (`lib/konfigurator/dynamicky/suvislosti.ts:206`) pre veci a plochy,
  oboma smermi z definície 09 (09 pozná 03 aj 01): „V Zdravotechnike sa montuje umývadlo v Kúpeľni, ale umývadlo pre ňu
  tu nie je.“ (tlačidlo = pás) · „Vaňa v Kúpeľni nemá montáž v Zdravotechnike.“ (odkaz „Otvoriť Zdravotechniku“) · „V Stavbe
  – práca sa kladie dlažba v Kuchyni, ale dlažba pre ňu tu nie je.“ Panel asistenta a Kontrola pred odoslaním (k16 B3).
- **Pravidlá k12 na úrovni modulu** (`lib/ai/suvislosti.ts:129 – 195` – umývadlo / batéria / sifón, sprchový kút /
  batéria / odtok, závesné WC / modul / tlačidlo, dlažba / pokládka, obklad / montáž) ostávajú a na generovaných
  riadkoch sedia: názvy riadkov sú názvy položiek („Umývadlo na dosku – Kúpeľňa“, „Sprchový set podomietkový“,
  „Podlahový žľab“, „Modul podomietkový“). Preto nové položky **„Umývadlo nábytkové“** (nie „do skrinky“ – `skrin`
  spúšťač vylučuje) a **„Sprchová vanička so sifónom“** (odtok hľadá `sifon`). Kombi WC (bez „závesné“) pravidlo WC
  nespustí – správne.

### 2.9 Ponuka, PDF, exporty (S9)

Generované riadky sú bežné položky – **netreba nič meniť**: predmet „Umývadlo na dosku – Kúpeľňa“, 7 sekcií Excelu,
`own` s vlastnou prirážkou (PDF predaj / MJ na 4 miesta, XLSX vzorec), `inherit` pri príkladoch; údaje výrobku
(`udajeDoRiadku` – výrobca, popis, rozmer, kód) v „Ďalších údajoch“ ako ručné položky; Kontrola pred odoslaním nájde
príklady (do 9 položiek). Rozdiel oproti Excelu: generované riadky majú `zapocitana: true` – vaňa a hlavica sú v ponuke
aj v súčte (E1 opravená pre nové zákazky). **Vzorová zákazka:** 37 ručných položiek ostáva „Pôvodné položky (37)“,
**4 780,38 €** (6 mimo súčtu) bez zmeny – modul nemá voľby, kým rozpočtár neklikne. Krok 2 Výmery: 09 výmery nepotrebuje;
sprievodca (`lib/ai/sprievodca.ts:157 – 219`, `rozsah-odhadu.ts:152`) plní 09 ručnými položkami vzoru ako pri 01 – 05
(**neoverené** behom).

---

## 3. Schopnosti jadra

Všetky polia sú voliteľné; bez nich je výstup 01 – 05 bajtovo rovnaký (snímky, zlaté sady).

| ID | Názov | Popis (typy, zod) | Dlaždice | Veľ. | Bez nej sa stratí | Test |
|---|---|---|---|---|---|---|
| **J-N1-1** | Plochy práce iného konfigurátora (rozširuje `zPrace` 02 + `kartyVolieb` / `prepojenie` 05) | `ZdrojMnozstva \|= { druh: 'plochyPrace'; modul: string; dlazdica: Id; ak: PodmienkaPrace \| null }` · `Vyskyt & { plochy?: string[] }` (id výskytov práce zdroja, kanonicky zoradené) · `VysledokVyskytu & { plochy?: { vyskyt: string; kratko: string; mnozstvo: Cislo; mj: string; miestnosti: string[] }[]; zanikle?: number }`. Generátor: q = vlastné ?? r2(Σ m² existujúcich plôch) → rezerva výskytu (05) → balenie (J-N1-2); miestnosti výskytu (názov `M`, odvodené) = zjednotenie miestností plôch v poradí verzie. `zdrojeDefinicie` + `praceZdrojov` berú aj tento zdroj (závislosť, `chybaZdroj`). Akcie: `pridajKartu` dá voľné plochy podľa `prepojenie.volby / inak` (bez prepojenia všetky voľné), `prepniPlochu(k, konfig, id, vyskyt, plocha)` s presunom, `pridajPodlaPrepojenia` a štart `podlaPrepojenia` nad plochami; `maMiestnost` = plochy alebo vlastné. Zod: člen zdroja (`kodModuluSchema`, `id`, `podmienkaPraceSchema.nullable()`), `vyskytSchema.plochy: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,100}$/)).max(200).optional()`; `normalizujVyskyt` ho musí niesť (inak `konfig.nastav` zahodí). `overDefiniciu`: iný modul, zdroj existuje a nie je závislý, dlaždica s kartami a opakovaním, bez skupiny miestností / odpočtov / návrhu, prepojenie (ak je) = ten istý modul a dlaždica; `kusyDlazdic` smie rátať tieto dlaždice s deliteľom (ako `miestnosti`, `definicia.ts:888`). `MNOZSTVO_DLAZDICE` (AI), `ZDROJE_MNOZSTVA` (Správa). | dlazba, obklad | **L** (A ~450 r. + B1 čipy, B2 formulár) | m² dlažby / obkladu z 01 (mozaika, vlastné m² v 01, výška obkladu, presnosť Excelu) – rozpočtár by m² prepisoval ručne | zlatá sada A, E, X; zaniknutá plocha; presun; 01 vypnutá; round-trip `plochy`; strážca s dvoma závislými |
| **J-N1-2** | Balenie výskytu (rozširuje rezervu výskytu 05 a `VolbaCeny.balenie` 02) | pri dlaždici so zdrojom `miestnosti` alebo `plochyPrace` a voľbe ceny (víťaznej) s `balenie > 0`: q = ⌈q_rezerva ÷ b⌉ × b (decimal, `ROUND_CEIL` na celé balenia, potom × b). `VysledokVyskytu & { balenie?: { balenie: Cislo; pocet: Cislo; pred: Cislo } }`. Vlastná voľba druh `material` (názov, balenie, cena) povolená aj pri kartách (`definicia.ts:748` dnes iba variant). Zod: bez zmeny (`balenie` je v `VolbaCeny`). | dlazba, obklad | **S** (~80 r.) | celé krabice (Excel 7,56 / 15,84) – bez nich o 0,52 + 1,62 m² menej, než sa kúpi | 5,67 → 6,48; 20,24 → 23,04; bez balenia; vlastná s 1,44 |
| **J-N1-3** | Odvodené z viacerých dlaždíc a počet dverí (rozširuje `odvodene` 05) | `{ druh: 'odvodene'; …; velicina: … \| 'dvere'; aj?: Id[] }`: miestnosti = `kodyOdvodene` nad výskytmi `zDlazdice` a `aj` (bez vlastného množstva, mínus `vynechane`); pri zdroji `plochyPrace` kódy = miestnosti plôch; `dvere` = Σ `dvere` miestností. Zod `aj: z.array(id).max(10).optional()`, enum + `'dvere'`; `overDefiniciu`: `aj` existujú a majú zdroj `miestnosti` / `plochyPrace`. | silikon, listaL | **S** (~60 r.) | silikón a lišta z miestností s obkladom – iba ručné počítadlo | {Kúpeľňa, WC} = 2; dvere 2; `aj` bez duplicít |
| **J-N1-4** | Prepojenie pre veci a pás za krok (rozširuje `prepojenie` 05) | `Prepojenie & { podla?: Id; parameter?: Id /* oba alebo žiadny */; parametre?: Record<Id, HodnotaParametra> }`. Pri dlaždici so zdrojom `kusyVMiestnostiach`: `SkupinaPrepojenia & { rozmiestnenie?: Rozmiestnenie }` = súčet kusov výskytov tam po miestnostiach (zdroj tam `kusyVMiestnostiach`) alebo kusy (zdroj `kusy`, `vypinac`) na predvolené miesto tu; `navrhPrepojenia` odpočíta kusy, ktoré tu už sú v tej miestnosti. Akcie `pridajPodlaPrepojenia` (vec: nový výskyt s voľbou a rozmiestnením alebo kusy navyše do výskytu s tou voľbou) a nová `pridajPodlaPrepojeniaKroku(k, konfig, krok, ine)` (všetky dlaždice kroku, jedna dávka); štart `podlaPrepojenia` pre veci (`konfigZRychlehoStartu`, `volby.ts:296`). Pohľad `pasPrepojenia` → zoznam za krok. Zod: `podla`, `parameter` `.optional()`, `parametre: z.record(id, hodnotaSchema).optional()`; `overDefiniciu` (k16 bod 7) – parametre tu existujú, `podla` iba s `parameter`. | umyvadlo, sprcha, vana, wc, radiator, vesiak, policka | **M** (~250 r.) | návrh predmetov podľa montáže 03 a štart „Ako zdravotechnika“ – rozpočtár by veci zadával druhýkrát | C, C2; dve batérie = dva výskyty; už pridané sa nenavrhnú; zdroj kusy |
| **J-N1-5** | Súvislosti prepojenia pre veci a plochy (rozširuje `suvislostiPrepojenia` k16 B3) | `SuvislostPrepojenia` aj pre dlaždice J-N1-4 (miestnosť s kusom tam bez kusu tu a naopak) a J-N1-1 (plocha bez výrobku). Veta z definície (`veta`), tlačidlo = pás. | všetky s prepojením | **S** (~120 r.) | upozornenie „WC bez misy“ pred odoslaním (pravidlá k12 vidia iba názvy riadkov, nie miestnosti) | vety; obe strany; 03 vypnutá |
| **J-N1-6** | Frázy rýchleho štartu (rozširuje `Odporucanie.frazy` 05) | `RychlyStart & { frazy?: string[] }` (normalizované, max 10); `rozpoznajPrikaz` v Skladaní toho konfigurátora: celý príkaz = fráza → `pridajZoStartu`. Zod `frazy: z.array(text(120)).max(10).optional()`. | štarty 09 (a ostatných skupín) | **S** (~40 r.) | „kúpeľňa so sprchou“ bez AI | fráza, nejasné, stíšený štart |
| **J-N1-7** | Otvorený konfigurátor nesúperí so svojimi dlaždicami (agent) | v Skladaní dynamického konfigurátora X sa zhoda časti príkazu s názvom **X** (zapnutý, otvorený) pri zhode s dlaždicou X nepočíta (`pracaAleboKonfigurator`, `lib/agent/prikaz.ts`) | radiator, dlazba, obklad | **S** (~20 r.) | „pridaj radiátor“ v 09 sa opýta čipmi namiesto pridania | „pridaj radiátor“ v 09 pridá; v 01 „pridaj dlažbu“ ostáva čipy (k11) |
| **J-N1-8** | Cena firmy pri novej položke (seed, rozširuje `NovaPolozkaCennika`) | `NovaPolozkaCennika & { cenaFirmy?: { nakup: Cislo; predaj: Cislo; zdrojPopis: string } }` – položka dostane cenu so zdrojom `import` (nie „príklad“) a `doplnVlastnePrirazky` sa zavolá **aj po** založení nových položiek (idempotentný; príklady majú predaj = nákup × 1,2 a preskočí ich) | obnovené 4 položky (§4.1) | **S** (~30 r.) | obnovené ceny firmy by mali štítok „príklad“ alebo predaj podľa 20 % (45,50 → 47,24 €) | seed dvakrát = ten istý stav; prirážky obnovených |
| **J-N1-9** | ✕ hlavného riadku veci odoberie vec (rozširuje `Sucast.hlavna` k16) | `Sucast.hlavna` smie mať aj vec (zdroj `kusyVMiestnostiach`): `odoberRiadok` s definíciou odoberie výskyt (dnes, `akcie.ts:743`), ale `teloHned` a `hlavickaDoplnku` (`pohlad.ts:2372, 2381`) ho pri veci **ignorujú** – vec sa kreslí a hlavičkuje ako v 03 (inak by sa vec bez opakovania – vaňa, ventilátor – kreslila ako podložka 05 a hlavička by ukazovala iba jeden riadok) | všetky veci 09 | **S** (~15 r.) | ✕ „Umývadlo na dosku“ v rozpočte by nechal piletu, sifón a batériu | ✕ hlavného riadku vane odoberie vec, ✕ piletu iba vypne; vzhľad vecí 03 bez zmeny (akcia A, pohľad B1) |

**Voliteľné, odložiteľné:** *návrh m² bez Stavby – práca* (`Dlazdica.navrhyPlochy?: { text; velicina: 'podlaha' \|
'obkladStien'; vyber: VyberMiestnosti; vyska?: Cislo }[]` – tichý čip „Podlaha mokrých miestností · 5,67 m²“ nastaví
vlastné m² raz, S). Bez neho rozpočtár m² napíše. Odporúčam odložiť (§8 bod 3).

Čo **netreba** (overené v kóde): typ batérie mení viac súčastí – `Sucast.podmienka` nad `info` parametrom
(`definicie/zdravotechnika.ts:233 – 236`); cena výrobku podľa voľby a vlastný výrobok – `podlaParametra` v dlaždici bez
hlavného riadku a `cenaPodlaVolby` (03); názov položky v riadku súčasti – `{ material: true }` mimo skupiny (k16);
predaj firmy – `predajZCennika` + `vlastna_prirazka` (k15); údaje do ponuky –
`udajeDoRiadku` (k16); škárovacia hmota z m² – `kusyDlazdic` s desatinným deliteľom (k16).

---

## 4. Naplnenie dát

`naplnDefiniciu09` v `lib/data/jadro/definicie-seed.ts` (zdroj `lib/data/jadro/definicie/sanita.ts`, testy
`lib/testy/sanita.ts`), za 05 v tej istej transakcii, audit `system`; ak má modul akúkoľvek revíziu, nerobí nič.
Poradie: vlastné prirážky existujúcim → nové položky (§4.1, §4.2) → ceny „príklad“ položkám bez ceny (§4.3) → vlastné
prirážky obnoveným (J-N1-8) → definícia (`overDefiniciu(def, { zdroje })` nad 01 a 03 – neprejdené prepojenie sa vynechá
s hlásením, vzor `bezPrepojenia`) → `doplnMjPoloziek`, `nastavenie_modulu.definicia_id`, `VysledokDefinicii.sanita`.
Existujúce ceny, položky, názvy, MJ, údaje a nastavenia modulu (prirážka 0,2, termín „cca. 5 týždňov“) sa neprepisujú.
Šablóny miestností sa nemenia (značky `kupelna`, `wc`, `mokra` už majú – po k14).

### 4.1 Obnovené položky – riadky Excelu, ktoré import zlúčil (kľúč `modul + názov + MJ`, `lib/data/jadro/seed.ts:50`)

| Nová položka | MJ | Sekcia | Nákup / predaj (cena firmy, zdroj `import`) | Údaje | Pôvod |
|---|---|---|---|---|---|
| Obklad 60 × 120 cm | m2 | Dlažba / Obklad | 39,3680 / 45,5000 | RAKO · svetlo béžová · 600 x 1200 · DAKV1793 | Excel R8 (vzor poradie 2) |
| Mozaika 30 × 30 (5 × 15) cm | m2 | Dlažba / Obklad | 116,9500 / 135,0000 | ALFA LUX · biela matná · 30x30 (5x15) · T222817 | Excel R9 (vzor poradie 3) |
| Súprava kotviaca k umývadlu | set | Umývadlá / Batérie | 10,3400 / 13,7920 | WERIT · 135x175 · 1733001000000 | Excel R23 (vzor 12) |
| Súprava kotviaca k WC | set | WC | 25,7500 / 32,6000 | WERIT · do jadra · 1733009010000 | Excel R52 (vzor 26) |

Dnešné „Obklad“ (135 €, údaje RAKO) a „Súprava kotviaca“ (32,60 €, kód umývadla) definícia **nepoužíva**; ostávajú
aktívne – Admin ich po kontrole deaktivuje (§8 bod 1).

### 4.2 Nové typy s cenou „príklad“ (S2) – predaj = nákup × 1,2, `inherit`, štítok „príklad“

Odhad: bežné ceny slovenských e-shopov a stavebnín (SIKO, Hornbach, Bauhaus, kupelne-shop) 2025 – 2026, prepočet bez DPH
a mierna zľava firmy; žiadna cena nie je overená v konkrétnom obchode.

| Položka | MJ | Sekcia | Nákup | Predaj | Zdôvodnenie |
|---|---|---|---|---|---|
| Umývadlo závesné | ks | Umývadlá / Batérie | 75,00 | 90,00 | keramické 55 – 60 cm (Jika, Ideal Standard) ~ 90 – 130 € s DPH |
| Umývadlo nábytkové | ks | Umývadlá / Batérie | 90,00 | 108,00 | keramické 60 cm do skrinky ~ 110 – 150 € s DPH |
| Batéria umývadlová stojanková | ks | Umývadlá / Batérie | 65,00 | 78,00 | páková chróm (Grohe Eurosmart, Hansgrohe Logis) ~ 70 – 100 € s DPH |
| Sprchová stena walk-in | ks | Sprchový kút / Batéria | 290,00 | 348,00 | sklo 8 mm, 100 cm, s držiakom ~ 330 – 450 € s DPH |
| Sprchová vanička so sifónom | ks | Sprchový kút / Batéria | 130,00 | 156,00 | liaty mramor / akrylát 90 × 90 – 120 × 80 + sifón ~ 150 – 230 € s DPH |
| Sprchová batéria nástenná so sprchovou súpravou | ks | Sprchový kút / Batéria | 95,00 | 114,00 | páková + tyč s ručnou sprchou ~ 110 – 160 € s DPH |
| WC kombi so sedátkom | ks | WC | 150,00 | 180,00 | kombi set so sedátkom softclose ~ 170 – 250 € s DPH |

### 4.3 Položky firmy bez ceny – dostanú „príklad“ (iba keď nemajú žiadny záznam ceny)

| Položka | Nákup / predaj | Zdôvodnenie |
|---|---|---|
| Ukončovacie profily jolly (MJ **ks**, nie bm – [Rozpor R2]) | 9,00 / 10,80 | hliníkový profil 10 mm, 2,5 m ~ 10 – 14 € s DPH |
| Revízne dvierka | 30,00 / 36,00 | pod obklad 30 × 30, magnetické ~ 35 – 55 € s DPH |

### 4.4 Vlastné prirážky (spoločný pomocník `doplnVlastnePrirazky`, `definicie-seed.ts:651`)

32 aktívnych položiek 09 s cenou, ktorých predaj ≠ round4(nákup × 1,2) – všetky okrem „Polička do sprchy pod obklad“
(150,64 × 1,2 = 180,768 → `inherit`). `najkratsiaPrirazka` dá na 4 miesta iba Polsifón **0,3322** a Vešiaky **0,3512**,
ostatným round10 (Dlažba 0,1559440812 · Obklad 0,1543394613 · Škárovacia 0,1355174981 · Silikón 0,1619592875 · L lišta
0,1503641457 · Umývadlo na dosku 0,0772766446 · Pileta 0,3159737418 · Modul podom. 0,0971830986 · Súprava kotviaca
0,2660194175 · Batéria podom. 0,2252722827 · Sprchové dvere a Prahová lišta 0,2658245842 · Žľab 0,1183436199 · Rošt
0,1110144928 · Sprchový set 0,2363502891 · Hlavica 0,1974507532 · Vaňa 0,2195121951 · Podstavec 0,2194877450 · Sifón
vaňový 0,0631067961 · Páska 0,3155348837 · Vaňová batéria 0,2227069805 · Modul podomietkový 0,2658227848 · Izolácia
0,3331140351 · Tlačítko 0,2658227848 · Sedátko 0,1237072395 · Závesné WC 0,1488724805 · Radiátor 0,1602169982 · Tyč
0,2658122503 · Záslepka 0,3322368421 · Ventilátor 0,2657672850). Obnoveným (J-N1-8): Obklad 60 × 120 0,1557610242 ·
Mozaika 0,1543394613 · kotva umývadla 0,3338491296 · kotva WC 0,2660194175. Predaj / MJ v engine sa od cenníka líši
najviac o 2 · 10⁻⁸ € (`sumy.mjs`, zoznam „Own vs. fixed“).

### 4.5 Čísla pravidiel

| Číslo | Hodnota | Pôvod |
|---|---|---|
| rezerva dlažby a obkladu | 10 % (5 / 15 / vlastná) | prax obkladačov (prerez, lom, rezerva šarže); s balením dá Excel na cent (§2.4) |
| m² v balení | Dlažba 60 × 60 **1,08** · Obklad 60 × 120 **1,44** · Mozaika **1** | rozmer položky (3 × 0,36 m², 2 × 0,72 m² – bežné balenie RAKO) a Excel (7,56 / 15,84 / 3,00); mozaika predpoklad |
| škárovacia hmota | 1 balenie na **15 m²** | Excel (2 ks na 26,40 m²) a spotreba CE 40 5 kg pri veľkom formáte; predpoklad |
| silikón | 1 na miestnosť s dlažbou alebo obkladom | Excel (2 ks, kúpeľňa + WC); predpoklad |
| lišta pri dverách | 1 na dvere miestností s dlažbou | Excel (2 ks); predpoklad |
| jolly profily | 2 ks pri zapnutí | Excel (2 ks); predpoklad |
| počty súčastí vecí | 1 na kus | cenník a Excel (1 pileta, 1 sifón … na umývadlo) |

---

## 5. Ikony (S11)

Existujúce: `dlazba`, `obklad`, `silikon`, `lista`, `jolly`, `umyvadlo`, `sprcha`, `vana`, `wc`, `rebrik`, `ventilator`,
`vesiak`, `policka`, `prepoj`, `parkety` (záloha karty).

| Nová ikona | Čo kreslí | Pre |
|---|---|---|
| `skarovanie` | štyri štvorce dlaždíc so zvýraznenou škárou a stierkou | Škárovacia hmota |
| `revizne` | štvorec v obklade s tenkým rámikom a malou úchytkou | Revízne dvierka |

---

## 6. Testy

### 6.1 Nové

- `lib/kalkulacia/konfigurator/sanita.test.ts` – zlatá sada §2.4 (A – F, X, X2) na cent s počtom riadkov a odhadmi
  tlačidiel; polcentové stavy F a umývadlo 179,27 výslovne.
- `lib/kalkulacia/konfigurator/snimka-09.test.ts` – snímka výstupu 09 (generátor, štarty, pás, odporúčanie, 40 náhodných
  volieb) **na konci fázy A**, aby ju B a C nemohli potichu zmeniť.
- jadro: `generuj.test.ts` / `volby.test.ts` / `akcie.test.ts` / `konfig.test.ts` / `definicia.test.ts` pre J-N1-1 – 4
  (§2.3 body 3 – 7), `zavisle.test.ts` – dávka v 01 zosúladí 02 aj 09.
- DB `lib/data/konfigurator.db.test.ts` – seed 09 dvakrát = ten istý stav; 4 obnovené (zdroj `import`, prirážka), 7
  príkladov, 2 ceny „príklad“, 36 prirážok; `overDefiniciu` so zdrojmi 01 a 03; vzorová zákazka 4 780,38 € bez zmeny;
  A nad miestnosťami vzoru 3 561,03 €.
- pohľad / RTL (B1): čipy plôch, pás za krok, veta balenia, dve mriežky kariet; e2e `k17-sanita.spec.ts` (C).

### 6.2 Existujúce, ktorých sa 09 dotýka

| Test | Na čo 09 používa | Po seede 09 |
|---|---|---|
| `e2e/k4-skladanie.spec.ts` (celý), `e2e/priprava/k4-skladanie.ts` (`SANITA`) | 09 = viacsekciový tabuľkový konfigurátor (7 krokov, „WC“, „Doplnky“, krok 7) | padne |
| `e2e/k4-zostavy.spec.ts` | zostavy na 09 | padne (zostavy v dynamickom Skladaní nie sú) |
| `e2e/k4-drot.spec.ts`, `k4-bezpecnost.spec.ts` (:130, :185), `k4-asistent.spec.ts` (`otvor` predvolene 09 „bez definície“), `k4-export.spec.ts`, `k4-cesta.spec.ts` (:175 – 288) | ručné položky, prirážka, poradca, export, nález „1 položka bez ceny“ | padnú alebo zmenia čísla |
| `e2e/k12-suvislosti-prace.spec.ts:227` | „konfigurátor bez definície (Batérie / sanita)“ – Pridať položku | padne |
| `e2e/k10-agent-ai.spec.ts:20`, `k11-agent-prace.spec.ts:218` | zapnutie 09 agentom, „pridaj dlažbu“ čipy | pravdepodobne prejdú (**neoverené**) |
| `e2e/k4-krok1.spec.ts:387`, `k4-ram.spec.ts:164` | dlaždica kroku 1 a panel (názov) | prejdú |
| `lib/ai/moduly.db.test.ts:34`, `lib/data/sprava/{naplnenie,dotiahnutie,import}.db.test.ts` | poradca nad ručnými položkami, počty auditu, nastavenie | naplnenie zmení počty (A doplní 09); ostatné **neoverené** |
| jednotkové (`prikaz`, `kontext`, `suvislosti`, `zlate`, `sprievodca`, `ukazka` …) | kód modulu ako dáto | bez zmeny |

### 6.3 Čo s testami starého konfigurátora (S13 – pre koordinátora a skupinu 18)

09 je dnes **jediný viacsekciový** modul, na ktorom e2e skúšajú tabuľkový konfigurátor (záložky sekcií, krok 7,
„posledny“), zostavy a poradcu nad ručnými položkami; `GENERICKY = 'rezijne-naklady'` má jednu sekciu. Keď všetkých 18
dostane definíciu, odporúčam testovaciu prípravu `modulBezDefinicie(id, kod)` v `e2e/priprava` (zákazka testu s modulom,
ktorý nemá `konfig` a definíciu – napr. vynulovaný `nastavenie_modulu.definicia_id` iba v testovacej DB pred založením
zákazky), a `SANITA` v týchto testoch ponechať ako dáta (7 sekcií z cenníka). Rozhodnutie a vlastníctvo: skupina 18.

---

## 7. Postup stavby (S14)

| Fáza | Čo z N1 | Súbory (vlastník) | Veľkosť |
|---|---|---|---|
| **A – jadro** | J-N1-1 (typy, zod, kanonický tvar, generátor, `zdrojeDefinicie`, akcie `pridajKartu` / `prepniPlochu` / prepojenie plôch, štart), J-N1-2, J-N1-3, J-N1-4 (typy, `vyskytySPrepojenia` / `navrhPrepojenia` pre veci, `pridajPodlaPrepojenia(Kroku)`, štart), J-N1-6 typ a zod, J-N1-8 seed pomocník, J-N1-9; `MNOZSTVO_DLAZDICE` záznam; snímky 01 – 05 nezmenené | `lib/kalkulacia/**`, `lib/operacie/{schemy-konfiguratora,konfig}.ts`, `lib/konfigurator/dynamicky/{definicia,akcie,zosuladenie}.ts`, **`lib/data/jadro/definicie-seed.ts`** (spoločný – A) | **L** (~900 r. kódu, ~900 r. testov) |
| **B1 – obrazovka** | §2.5: čipy plôch, pás za krok, veta balenia, m² bez plôch, nadpisy mriežok kariet, 2 ikony | `components/modul/dynamicky/**`, `lib/konfigurator/dynamicky/pohlad.ts`, **`components/ui/Icon.tsx`** (spoločný) | **M** (~400 r.) |
| **B2 – Správa** | §2.6 body 1 – 5 | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, `lib/data/sprava/definicie.ts` | **M** (~350 r.) |
| **B3 – agent / AI / skripty / súvislosti** | §2.7, J-N1-5, J-N1-6 (pravidlo), J-N1-7 | `lib/agent/{prikaz,zo-zakazky,spustenie}.ts`, `lib/ai/{prace,kontext}.ts`, `lib/konfigurator/dynamicky/{prace,suvislosti}.ts` | **M** (~400 r.) |
| **B – definičný balík N1** | `lib/data/jadro/definicie/sanita.ts` (definícia, `NOVE_POLOZKY_09`, `OBNOVENE_POLOZKY_09`, štarty, frázy), `naplnDefiniciu09` (volanie v `definicie-seed.ts` – **koordinátor pridelí jednému vlastníkovi**), `lib/testy/sanita.ts`, `sanita.test.ts`, `snimka-09.test.ts`, DB test seedu | `lib/data/jadro/definicie/sanita.ts`, `lib/testy/sanita.ts`, testy; spoločné `definicie-seed.ts`, `naplnenie-spravy.ts` (registre) | **M** (~600 r.) |
| **C – záver** | `e2e/k17-sanita.spec.ts` pri 1 440 / 1 024 / 390: štart A (3 561,03 / 23) → Vrátiť → pás kroku 1 → karta Mozaika na plochu 01 → rezerva 15 % a späť → balenie vo vete → krok 2 „Pridať všetky tri“ → umývadlo podomietkové (3 riadky) → pás 03 → WC kombi → radiátor s tyčou → zmena v 01 (dlažba do Kuchyne: pás) → ✕ umývadla → Ponuka (údaje výrobku, príklady) → agent „kúpeľňa so sprchou“, „pridaj radiátor“ → skript; axe; vzorová zákazka 4 780,38 € | `e2e/**`, dokumentácia (`ODCHYLKY.md`, `AGENT.md`, `docs/PRAVIDLA-VYVOJA.md` riadok o 09) | **M** |

Pravidlá súbežnosti ako k16: `generuj.ts`, `volby.ts`, `akcie.ts` mení iba A; `pohlad.ts` a `components/ui` iba B1;
definičný balík nevolá nič nové okrem typov A. Šev agent ↔ obrazovka: B1 vystaví `[data-rz="plocha"][data-vyskyt-prace]`
a pás `[data-rz="pas-prepojenia"]`, B3 ich použije.

Čo odložiť pri náraste: (1) J-N1-5 opačný smer (09 vec bez montáže 03), (2) pás za krok → pás za dlaždicu (dnešný
`pasPrepojenia`, viac pásov), (3) J-N1-6 (štart klikom ostáva). Nikdy: plochy, balenie, sady vecí, presnosť na cent,
obnovené položky.

---

## 8. Rozpory a otvorené otázky

| # | Téma | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | Zlúčené položky (R1, R2) | import zlúčil riadky s rovnakým názvom (`klucKatalogu`): „Obklad“ = cena mozaiky R9 + údaje RAKO R8; „Súprava kotviaca“ = cena WC R52 + kód umývadla R23; S2 zakazuje prepis | 4 obnovené položky s cenou firmy (J-N1-8), staré nepoužiť; zadávateľovi povedať, aby ich deaktivoval | §4.1 |
| 2 | „Prahová lišta“ 507,58 € (E7, kópia ceny dverí) | ako súčasť zapnutá by každý sprchový kút zdražila o 507,58 € | súčasť vypnutá v „Ešte sa hodí“ (iba pri žľabe); po potvrdení ceny Admin jedným zaškrtnutím zapne | vypnutá |
| 3 | R2 „bez 01: m² z plôch miestností ako 05“ | druhý zdroj m² v tej istej dlaždici (plochy alebo miestnosti) by zdvojil rozhranie aj pravidlá; obklad z miestností potrebuje výšku a dvere | vlastné m² karty; voliteľný návrh z miestností (odložiteľné, §3) | vlastné m² |
| 4 | S5 „návrhy, nie živé väzby“ vs. R2 `zPrace` | 02 je živá väzba na 01 a funguje; plochy bez živých m² by po každej zmene 01 nesedeli | živé m² priradených plôch, nové plochy návrhom | živé |
| 5 | R2 karty „do miestností“ (vzor 05) | per-miestnosť m² z 01 nevie oddeliť mozaiku od obkladu v tej istej miestnosti ani vlastné m² v 01; plochy 01 to majú | karty priraďujú **plochy** 01 (výskyty prác), čipy plôch namiesto miestností | plochy |
| 6 | R4 päť krokov | 03 má umývadlo, sprchu, vaňu a WC v jednom kroku „Kúpeľňa a WC“ (schválené); päť krokov = viac klikania | 4 kroky (§2.2) | 4 |
| 7 | R2 jolly „bm“ | cenník aj vzor majú MJ **ks** | ks (kus = 2,5 m) | ks |
| 8 | predvolená batéria umývadla | 03 predvolí stojankovú, vzor má podomietkovú | stojanková (zhoda s 03, bežný byt) | stojanková |
| 9 | 09 závislý od 01 | `zavislyZdroj` (hĺbka 1): nikto nesmie počítať z 09 | prijať; povedať ostatným skupinám | – |
| 10 | Polcentové stavy (umývadlo 179,27, F 374,27) | `own` na 10 miest (k16 §10.1 bod 6) | platí engine, zlatá sada ich obsahuje, zápis do ODCHYLKY | engine |
| 11 | Silikón 09 vs. 02 | 02 ráta silikón sanitárny z prác (bm ÷ 10), 09 Ceresit (farebný k škáre) – vzor má oboje | nechať oboje (prax firmy), zadávateľovi povedať | oboje |
| 12 | Testy starého konfigurátora (S13) | 12 e2e berie 09 ako viacsekciový tabuľkový | §6.3 – rozhodne skupina 18 / koordinátor | – |
| 13 | E1 mimo súčtu | konfigurátor ráta vaňu a hlavicu (zadanie) | prijaté; nová zákazka bude o tieto položky vyššia než Excel | – |
| 14 | R2 silikón „na mokrú miestnosť“, lišta „dvere mokrých miestností“ | v bežnom byte sú dlažba a obklad práve v mokrých miestnostiach; filter značky by v `odvodene` bol nové pole | silikón = miestnosti s dlažbou alebo obkladom, lišta = dvere miestností s dlažbou (kuchyňa s dlažbou dostane návrh navyše, rozpočtár ho uberie) | bez filtra |

**Otázky pre zadávateľa** (nedajú sa zistiť z dát):
1. Aká je skutočná cena prahovej lišty Sanswiss ANNEA 1000 (v Exceli je cena sprchových dverí 507,58 €)?
2. Môžete po nasadení deaktivovať v cenníku zlúčené položky „Obklad“ a „Súprava kotviaca“ (nahrádzajú ich štyri
   obnovené s cenami z vášho Excelu)?
3. Balenia: RAKO 60 × 60 = 1,08 m², RAKO 60 × 120 = 1,44 m², mozaika po 1 m² – sedí to s vaším dodávateľom?
4. Zvyklosti: rezerva 10 %, škárovacia hmota 1 balenie na 15 m², silikón 1 na miestnosť, lišta 1 na dvere, jolly 2 ks –
   tak to rátate? (Admin ich zmení v Správe alebo „Uložiť do Správy“ zo zákazky.)
5. Ceny „príklad“ (§4.2, §4.3) – nahradiť vašimi?
6. Ráta sa pri umývadle bežne stojanková batéria (predvolená), alebo podomietková ako vo vzore?

**Neoverené:** behy testov a obrazovky (nič som nespúšťal); presný text `kratko` plôch 01 („120 × 60 · Po strop ·
Kúpeľňa“ – odvodené z `kratkyPopis`); či `SkladanieDynamicke` zvládne dve dlaždice s kartami v jednom kroku bez úprav
(kód mapuje pole, vzhľad nie); či k16 rieši „pridaj podlahu“ v 05 proti názvu konfigurátora (J-N1-7); správanie
sprievodcu a e2e §6.2 po seede; veľkosti balení RAKO a ceny príkladov v obchodoch; spotreba škárovacej hmoty.

---

## § Odchýlky pri stavbe – D1

Definičný balík D1 (kolo k17, vetva `k17-d1`): definícia `lib/data/jadro/definicie/sanita.ts`, naplnenie
`lib/data/jadro/naplnenie/sanita.ts` (riadok registra A2), testovacie dáta `lib/testy/sanita.ts`, testy
`lib/data/jadro/definicie/sanita.test.ts`, `lib/kalkulacia/konfigurator/sanita.test.ts`, `snimka-09.test.ts`,
`lib/data/sprava/definicie-sanita.db.test.ts`.

1. **Naplnenie nie je `naplnDefiniciu09` v `definicie-seed.ts` (§4), ale riadok registra spoločného pomocníka (K5, U25).**
   Poradie zápisu určuje pomocník (nové položky → ceny → revízia → vlastné prirážky → MJ); výsledok je ten istý ako
   §4: 11 nových položiek (4 s cenou firmy, zdroj `import`, popis „ROZPOCET_VZOR_opraveny.xlsx, hárok
   Bateria_sanita_dlažba, riadok 8 / 9 / 23 / 52“; 7 s cenou „príklad“), 2 príklady položkám firmy bez ceny,
   **36 vlastných prirážok** (32 položkám firmy + 4 obnoveným – presne §4.4), žiadna značka šablón.
2. **Prepojenia vecí bez voľby** (sprchový kút, vaňa, WC, radiátor, vešiak, polička) majú tvar A1 U4: bez `parameter`
   a `podla`, `volby: {}`, `inak: null`; WC dostane pevne `parametre: { typ: 'zavesne' }`, radiátor `{ tyc: true }`
   (03 `rebrik`). Umývadlo `podla: 'bat', parameter: 'bat'`, mapovanie `stoj / podom / bez` na tie isté id (nie `bez:
   null` z príkladu A1 – umývadlo bez batérie je stále umývadlo).
3. **Dlažba: prepojenie `podla: 'format'` s prázdnym mapovaním** (všetky formáty 01 → `dlazba60`), obklad `{ moz:
   'mozaika' }`, `inak: 'obklad120'` – ako §2.2. Tlačidlo pásu „{volby} na tie isté plochy“, vety „V Stavbe – práca sa
   kladie dlažba“ / „… sa obkladá“, frázy „dlazba podla stavby“, „dlazba a obklad podla stavby“, „obklad podla stavby“.
4. **Texty, ktoré návrh nemenoval** (rozhodol som najmenšou zmenou): nadpisy kariet „Pridaná dlažba“ / „Pridaný
   obklad“; deliteľ škárovacej hmoty „jedno balenie vystačí na“; návrhy silikónu a lišty „jedna kartuša na každú
   miestnosť s dlažbou alebo obkladom“ / „jedna na každé dvere miestností s dlažbou“; veta jolly „Kovový profil na
   vonkajšie hrany obkladu (2,5 m).“ je tichá veta výskytu (`poznamky` bez `ak`) – dlaždica nemá pole popisu; mená
   súčastí v „Z čoho sa to skladá“ (Umývadlo, Pileta, Polsifón, Batéria stojanková / podomietková, Modul do steny,
   Kotviaca súprava …); `kratko` volieb; vety prepojení vecí („V Zdravotechnike sa montuje umývadlo“ …, tlačidlo „Pridať
   to isté“); fráza prepojenia „predmety podla zdravotechniky“ pri umývadle (pás kroku 3).
5. **Neutrálne voľby:** rezerva 10 % (predvolená) a jediné voľby typu vane („Akrylátová 130 × 70“) a radiátora
   („Rebríkový 600 × 790“) – krátky popis výskytu ich vynechá.
6. **Ikony** podľa `K17/ik/IKONY.md` (`skarovanie`, `revizne` nakreslené, ostatné existujúce) – test definície stráži,
   že žiadna nespadne na záložný kľúč (vetva `k17-ik` zlúčená do `k17-d1`).
7. **Plochy práce bez vynechania:** keby 01 v Správe nemala dlaždicu `dlazba` / `obklad` (alebo by bola závislá),
   naplnenie 09 zlyhá s hláškou overenia a nasadenie zastaví (prepojenie pomocník vynechá sám, zdroj `plochyPrace`
   nie) – 09 bez dlažby a obkladu nemá zmysel; generálka nad kópiou ostrej to overí.
8. **Karty bez krátkeho názvu** (`kratko: null` pri Dlažba 60 × 60, Obklad 60 × 120, Mozaika 30 × 30): pás a oznam
   povedia celé meno („Dlažba 60 × 60 na tie isté plochy“, §2.1); s `kratko` „60 × 60“ by tlačidlo bolo iba „60 × 60 na
   tie isté plochy“.
9. **Riadok z plochy 01 s vlastným množstvom** (bez miestností – kontrola Excelu X, stav E) má v názve „– bez miestnosti“
   (`texty.bezMiestnosti` jadra), nie „– vlastné množstvo“ ako popis v `sumy.mjs` – 09 výskyt vlastné množstvo nemá,
   má plochu. Sumy na cent bez zmeny.
10. **Ďalší polcentový stav (K1):** vlastné umývadlo 150 € + pileta + polsifón = 176,275 € → engine 176,27 € (presne
    176,2749999…) – ten istý dôvod ako umývadlo 179,27 a stav F 374,27; zlatá sada nesie číslo enginu.
11. **Vlastné m² karty (bez plôch v 01)** sa podľa jadra (A1 U1, U2) rátajú presne, bez rezervy a balenia – §2.1 písal
    „rezerva a balenia platia ďalej“. Zlatá sada vlastné m² karty nepoužíva (X a E majú vlastné množstvo v 01).
12. **Zlatá sada nad jadrom vyšla na cent so `sumy.mjs` bez úpravy čísel:** A 3 561,03 / 23 · B 3 205,26 / 23 ·
    C 1 700,29 / 15 · C2 2 373,64 / 18 · D 4 016,44 / 28 · E 4 234,95 / 26 · F 374,27 / 5 · X 5 633,89 / 35 (= 37 položiek
    vzoru na cent, nákup 4 696,13) · X2 5 691,49 / 37; navyše presun plochy obkladu na Mozaiku 5 617,71 / 23 a štart
    nad definíciou a cenníkom z DB 3 561,03 / 23.

## § Stav po kole k17

Postavené a zlúčené v kole k17 (28. 11. 2026) – definícia, naplnenie, obrazovka, Správa a agent podľa tohto návrhu
s odchýlkami vyššie a v `docs/KOLO-K17.md`; zhrnutie kola, čo je odložené (K9) a merania: `docs/ODCHYLKY.md` „Kolo k17“.

## § Kolo k25 – dĺžka žľabu

Doplnenie k25 (`docs/KOLO-K25.md` R9) pridá pri sprchovom kúte parameter **Dĺžka žľabu 70 / 80 / 90 cm** (bez predvolenej
voľby) a riadky Podlahový žľab a Rošt podľa dĺžky (cena „príklad“ 125 / 140 / 155 € a 31 / 35 / 39 €); bez zvolenej dĺžky
ostávajú dnešné riadky žľabu a roštu. Nová revízia 09 je pre staré vydanie (k24) čitateľná – návrat ju nevracia.
