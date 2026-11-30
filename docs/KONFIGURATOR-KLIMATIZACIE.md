# Dynamický konfigurátor 17 „Klimatizácie“ – návrh stavby (kolo k17, skupina N2)

Stav k 28. 11. 2026. Návrh bez klikateľnej ukážky (rozhodnutie Petra 28. 11. 2026) – kapitola §2.1 „Ako to vidí
rozpočtár“ ukážku nahrádza. Platí spoločné zadanie kola (`…/podklady/k17/SPOLOCNE-NAVRH.md`, v texte „S1 – S14“) a
koncept skupiny (`…/podklady/k17/NAVRH-N2.md`, v texte „R1 – R6“). Kde sa návrh od konceptu odchyľuje, je to v texte
**[Rozpor]** a zhrnuté v §8.

Kód som čítal vo worktree `k17-n2` (= `main` a4cc3a3, konfigurátory 01 – 05 postavené). Dáta: cenník a vzorová zákazka
z výťahu koordinátora (`cennik-06-18.txt`, `vzorova-zakazka-06-18.txt`), doplňujúce SELECTy nad kópiou
`macguyver_stavba_test` (`q.sh` – `nastavenie_modulu`, `katalog_cena`, `sablona_miestnosti`, `sablona_sekcie`,
`zostava`, miestnosti vzorovej zákazky) a hárok „Klimatizácie“ z `docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx`. Spustil som
iba vlastné skripty v scratch priečinku `…/podklady/k17/n2/` – `sumy.mjs` (kontrolné sumy, decimálna aritmetika
cez BigInt), `tokeny.mjs` (dĺžka textu pre AI), `excel.py` (čítanie hárku). Čo je označené **neoverené**, som v kóde
nedohľadal alebo by to treba vyskúšať.

Skratky: **jednotka** = klimatizačná súprava (vnútorná + vonkajšia), **výskyt** = jeden výskyt veci (rovnaké
nastavenie, kusy po miestnostiach), **trasa** = dĺžka potrubia od vnútornej po vonkajšiu jednotku, **pásmo** = rozsah
plochy miestnosti, ktorému zodpovedá výkon.

---

## 1. Zhrnutie

**Čo sa stavia**
- 17 je dynamický konfigurátor na tom istom jadre (S1): definícia `konfigurator_definicia` (`modulKod =
  'klimatizacie'`), voľby v `Modul.konfig`, riadky s `konfigKluc`, ten istý strážca a `SkladanieDynamicke`. **Bez SQL
  migrácie** – všetko nové je v JSONB definície a v dátach seedu.
- **Klimatizácia je vec v miestnosti ako WC alebo radiátor v 03** (zdroj `kusyVMiestnostiach`, dlaždica bez hlavného
  riadku): rozpočtár povie, kam pôjde, a z jednotky sa poskladá všetko – súprava podľa výkonu, medené rúry a kondenzát
  podľa dĺžky trasy, žľaby a tvarovky alebo škatuľa podľa vedenia, konzola podľa toho, kam ide vonkajšia jednotka,
  hmoždinky, silentbloky a šesť montážnych prác. Dve dlaždice: **Klimatizácia** (nástenná) a **Kazetová klimatizácia**.
- **Výkon sa navrhne sám podľa plochy miestnosti** (do 25 m² 2,5 kW, do 35 m² 3,5 kW, inak 5 kW – pravidlo
  v definícii, upraviteľné v Správe); miestnosti s iným výkonom dostanú vlastný výskyt.
- Dva kroky: **Jednotky** („Kam pôjdu klimatizácie?“) a **Na záver** (cestovné, likvidácia sute). Rozpočet naživo po
  sekciách cenníka so zlúčenými riadkami (rúra 3/8" z troch jednotiek = jeden riadok), predaj z cenníka (S2).
- Do jadra pribudnú **tri malé všeobecné schopnosti** (každá iba podľa tvaru definície): číslo parametra ako násobok
  v pravidle súčasti (`hlavne.zParametra` – „× dĺžka trasy“), **návrh voľby podľa plochy miestnosti**
  (`podlaMiestnosti` s rozdelením miestností do výskytov podľa pásma) a **„okrem“ pri mieste kusu a návrhu**
  („izby bez kuchyne a mokrých“). K tomu drobnosti obrazovky, Správy a agenta (§3).
- Seed: definícia 17 (2 kroky, 4 dlaždice, 3 rýchle štarty, 1 odporúčanie), **5 nových položiek** s cenou „príklad“
  (súpravy 2,5 / 3,5 / 5 kW nástenná, 3,5 / 5 kW kazetová), **ceny „príklad“ šiestim prácam bez ceny**, značka `spalna`
  šablóne „Spálňa“. Vlastná prirážka netreba nikomu (všetkých 30 cien = nákup × 1,1 presne, overené).
- Zlatá sada na cent nad `MIESTNOSTI_VZORU_01` (§2.4): štarty **2 254,35 € / 22 riadkov**, **3 353,27 € / 22**,
  **1 172,62 € / 22**; rozpis jednej jednotky **1 098,92 € / 20 riadkov**.

**Čo sa nestavia:** multisplit (jedna vonkajšia pre viac miestností – §8 bod 4), parapetná jednotka, živá väzba ani
kontrola súvislostí s 04 po miestnostiach (prívod – §2.8), prepojovací kábel medzi jednotkami (nie je v cenníku –
otázka pre zadávateľa), živý prepočet výkonu pri zmene rozmeru miestnosti (návrh je pri vložení – §2.3), prevod 36
pôvodných položiek vzorovej zákazky na voľby.

**Najväčšie riziká**
1. **Návrh výkonu podľa plochy sa dotýka všetkých ciest, ktoré kladú kusy** (`novyVyskyt`, `pridajKusy`,
   `rozmiestniPodlaNavrhu`, rýchly štart, nový stĺpec mriežky, agent, AI). Ak ho jedna cesta vynechá, dá kus do
   výskytu so zlým výkonom. Jedna spoločná čistá funkcia (§3, J-N2-2) a test „každá cesta“ (§6).
2. **Dlhý blok jednotky** – „Z čoho sa to skladá“ má pri predvolených voľbách 20 riadkov. Poradie súčastí podľa témy
   (jednotka · potrubie · kondenzát · vedenie · vonkajšia jednotka · práce) a tiché názvy; overiť očami pri 390 px (C).
3. **Značka `spalna`** – staršie zákazky (aj vzorová 2026-001) ju v miestnostiach nemajú; štart „Obývačka a spálňa“
   tam dá iba obývačku (§2.3, §8 bod 9).
4. **Ceny „príklad“ šiestim prácam** zmenia očakávanie DB testu poradcu cien (`lib/ai/moduly.db.test.ts:116`
   „klimatizacie 6 bez zdroja“) – katalóg bude mať ten istý predmet s cenou (§6.2, §8 bod 14).

---

## 2. Konfigurátor 17 Klimatizácie

### 2.1 Ako to vidí rozpočtár (S12)

Obrazovka je `SkladanieDynamicke` s prvkami 03 (veci) – nič nové okrem dvoch viet a jedného čipu (§2.5).

**Hore:** rám a nadpis „Klimatizácie“, Vrátiť (Ctrl Z), ⋯. Pás miestností **s plochami** („7 miestností · 68,43 m²“,
štítky „Obývačka 21,84 m²“ …, „Upraviť miestnosti“ – editor s dĺžkou a šírkou ako 01) – výkon sa navrhuje z plochy,
preto pás ukáže plochy aj pri definícii, ktorá má iba veci (§3 J-N2-2, `pasMiestnosti`).

**Prázdny konfigurátor:** „Začnite jedným klikom“ – tri karty rýchlych štartov s odhadom (`RychleStarty`):

| Karta (ikona) | Popis na karte | Čo pridá |
|---|---|---|
| **Obývačka a spálňa** (`klima`) | „22 položiek · 2 254 €“ | nástenná do 2,5 kW v Obývačke a Spálni, cestovné, suť |
| **Do každej izby** (`domov`) | „22 položiek · 3 353 €“ | nástenná do každej izby (izba okrem kuchyne a mokrých): Obývačka, Spálňa, Detská izba |
| **Jedna do obývačky** (`klima`) | „22 položiek · 1 173 €“ | jedna nástenná do Obývačky, cestovné, suť |

Stíšená karta s vetou, keď nemá kam: „Zákazka nemá obývačku ani spálňu.“ / „Zákazka nemá izby.“ / „Zákazka nemá
obývačku.“ Štart iba pridáva, jedna dávka, oznam „Nastavené: Klimatizácia – Obývačka, Spálňa · Cestovné · Likvidácia
stavebnej sute“ s Vrátiť. Výkon každej miestnosti podľa jej plochy (miestnosti s iným pásmom = ďalší výskyt).

**Krok 1 „Jednotky“ – otázka „Kam pôjdu klimatizácie?“** – dve dlaždice veci (`DlazdicaVeci`):

| Dlaždica | Vypnutá | Ťuk na vypnutú | Zapnutá |
|---|---|---|---|
| **Klimatizácia** (`klima`) | „od 987,80 € za kus“ a „+“ | pridá jeden kus do Obývačky (inak Spálne, inak prvej izby bez kuchyne a mokrých, inak „Inde“), výkon podľa jej plochy, rozbalí blok | „2 ks · spolu 2 180,65 €“ a „✓“ (ťuk odoberie bez otázky – oznam „Odobraté: Klimatizácia“ s Vrátiť) |
| **Kazetová klimatizácia** (`kazeta`) | „od 1 729,26 € za kus“ | pridá kus do Obývačky (inak prvej izby bez mokrých), 3,5 alebo 5 kW podľa plochy | „1 ks · spolu 1 745,76 €“ |

Pod zapnutou dlaždicou riadky výskytov (`VyskytDlazdice`): „Obývačka, Spálňa · 2,5 kW · 2 ks · 2 180,65 €“ (neutrálne
voľby – na stenu, v žľabe, samospádom – sa v riadku neopakujú; iné áno: „Spálňa · 2,5 kW · v drážke · s čerpadielkom“)
a tlačidlo „+ Pridať ďalšiu klimatizáciu s iným nastavením“ (nový výskyt s kusom v ďalšej miestnosti, kde ešte
klimatizácia nie je, výkon podľa jej plochy).

**Blok výskytu (otvorený – `EditorVeci`)**, zhora nadol:

1. **Kde a koľko** (`KdeAKolko`): čip za každú miestnosť zákazky a „Inde“ („Obývačka · 1“ zvýraznený, „−“ pri ňom),
   ťuk = +1 kus; pod čipmi „Ťuknutím na miestnosť pridáte jeden kus.“ a návrh na jeden klik **„Do každej izby · 3“**
   (čip `navrh-vyskytu` – pridá kus do každej izby, kde ešte nie je; izby s iným pásmom výkonu idú do vlastného
   výskytu a oznam to povie: „Do každej izby: Spálňa, Detská izba (2,5 kW) · Obývačka (5 kW) – zvlášť“).
2. **Výkon** – rádiové čipy s cenou súpravy: „do 2,5 kW 616,00 €“ · „do 3,5 kW 704,00 €“ · „do 5 kW 1 012,00 €“
   (kazetová: „do 3,5 kW 1 375,00 €“ · „do 5 kW 1 705,00 €“). Pod nimi tichá veta (§3 J-N2-5):
   - výkon zodpovedá ploche: „Podľa plochy: Obývačka 21,84 m², Spálňa 13,60 m² – do 2,5 kW.“
   - nezodpovedá (rozpočtár zvolil inak alebo pridal miestnosť z iného pásma): „Obývačka má 32,00 m² – zvyčajne sa
     tam dáva do 3,5 kW.“ a jeden tichý čip **„Obývačka zvlášť · do 3,5 kW“** (rozdelí výskyt – jedna dávka, Vrátiť);
     pri jedinej miestnosti výskytu čip **„Zmeniť na do 3,5 kW“**. Rozpočtár, ktorý chce väčší výkon zámerne, čip
     ignoruje – veta je tichá, nič neblokuje.
   - miestnosť bez rozmerov: „Spálňa nemá rozmery – výkon sa nenavrhol, zvoľte ho sami.“
3. **Vonkajšia jednotka** – čipy „Na stenu“ (predvolená) · „Pod strop“ · „Na strechu“ · „Na zem alebo balkón“.
4. **Dĺžka trasy** – pole `[5] m` (`ParameterVolby` typ číslo – existuje) a vedľa „na jednotku – od vnútornej po
   vonkajšiu“. Písanie čísla = jedna značka histórie, číslo platí počas písania.
5. **Vedenie potrubia** – „V žľabe na stene“ (predvolená) · „V drážke pod omietkou“ (kazetová navyše „Nad podhľadom“,
   tam predvolená).
6. **Odvod kondenzátu** (iba nástenná) – „Samospádom“ (predvolená) · „Čerpadielkom“.
7. **Tiché vety** (`PoznamkyVyskytu` – existuje v 05, vo veci sa kreslí novo): pri drážke „Drážku pre potrubie a jej
   vyspravenie zarátajte v Elektroinštalácii (Drážkovanie do panelu) alebo v Stavbe – práca (Drážky po rozvodoch).“;
   vždy „Elektrický prívod ku klimatizácii (kábel a istič) sa ráta v Elektroinštalácii.“; pri kazetovej vždy „Kazetová
   jednotka sa osádza do podhľadu – podhľad sa ráta v Stavbe – práca.“
8. **Z čoho sa to skladá** (`RiadokMaterialu` rozloženie `montaz` – existuje): riadok = ľudský názov, položka cenníka,
   „2 × [cena] štítok“, suma, prepínač. Pri predvolených voľbách (2 ks, trasa 5 m):

   | Riadok | Položka cenníka | Množstvo |
   |---|---|---|
   | Jednotka – vnútorná a vonkajšia | Klimatizácia nástenná 2,5 kW – súprava … (príklad) | 2 ks |
   | Medená rúra 1/4" · Medená rúra 3/8" | Medená rúra Ebrille Coveral … 1/4 / 3/8 | 10 m · 10 m – „2 ks × 5 m trasy“ |
   | Kladenie potrubia | Kladenie medeného potrubia, izolácia a spoje … (príklad) | 10 m |
   | Hadica kondenzátu · Montáž odvodu kondenzátu | PVC Hadica 16mm … · Montáž odvodu kondenzátu … (príklad) | 10 m · 2 ks |
   | Žľab | Žľab PVC 80x60x2000mm | 5 ks – „trasa 10 m · žľab má [2] m“ (pole) |
   | Prechod do steny · Kryt prechodu · Ploché koleno · Vnútorný kút | PVC … 80x60 | 2 ks každé |
   | Spojka žľabu | PVC spojka žľabu 80x60 | 4 ks – „[2] ks na kus“ (pole) |
   | Montáž žľabov | Montáž PVC žľabov a prechodov cez stenu (príklad) | 10 m |
   | Konzola vonkajšej jednotky · Hmoždinky ku konzole · Silentbloky | Konzola na stenu 465x800 … · Hmoždinka … · Antivibračné silentbloky … | 2 ks · 8 ks – „[4] ks na kus“ · 2 bal |
   | Montáž vonkajšej jednotky · Montáž vnútornej jednotky | (príklad) | 2 ks · 2 ks |
   | Prieraz steny | prieraz stien-betón | 2 ks – „[1] ks na kus“ (pole) |
   | Tlaková skúška a uvedenie do prevádzky | tlaková skúška, vákuovanie … (príklad) | 2 ks |

   Prepnutý riadok: „Neráta sa.“ (napríklad jednotku kupuje klient – rozpočtár vypne riadok Jednotka).
9. **Ešte sa hodí** (`EsteSaHodi`): „Vonkajší roh žľabu“ · „Ľavý vertikálny uhol žľabu“ · „Pravý vertikálny uhol
   žľabu“ (iba pri žľabe) a „+ Vlastná položka“ (× počet kusov – existuje z 03).
10. **Päta:** „Spolu za 2 ks · 1 098,92 € za kus“ a suma výskytu **2 180,65 €** (cena kusu je odhad jedného kusu –
    žľaby sa pri dvoch kusoch rátajú zo súčtu trás, preto 2 × 1 098,92 ≠ 2 180,65; rovnaký princíp ako 04).

**Odporúčanie kroku 2** (`Odporucania`, ukáže sa, keď je aspoň jedna klimatizácia a chýba cestovné aj suť): „K montáži
klimatizácie sa ráta cestovné a likvidácia sute z prierazov.“ s tlačidlom „Pridať oboje · 73,70 €“.

**Krok 2 „Na záver“ – otázka „Čo ešte patrí ku klimatizácii?“:** dlaždica **Cestovné** (`auto`, počítadlo − 1 +,
„7,70 € / ks“ – 1 ks = jeden výjazd), **Likvidácia stavebnej sute** (`sut`, „66,00 €“, vypínač) a „+ Vlastná
položka“.

**Rozpočet naživo** (`RozpocetNazivo` pri `zlucitRiadky` – po sekciách cenníka, zlúčené riadky, ✕ s Vrátiť) po štarte
„Obývačka a spálňa“:

```
Klimatizácie – príslušenstvo a materiál                       1 534,29 €
  Klimatizácia nástenná 2,5 kW – súprava (vnútorná + vonkajšia)  2 ks × 616,00 €   1 232,00 €
  Medená rúra Ebrille Coveral s uv ochranou 1/4 …               10 m × 3,19 €        31,90 €
  Medená rúra Ebrille Coveral s uv ochranou 3/8 do 3,5kw        10 m × 4,51 €        45,10 €
  PVC Hadica 16mm na odvod kondenzátu …                        10 m × 1,08 €        10,78 €
  Žľab PVC 80x60x2000mm                                          5 ks × 17,19 €       85,97 €
  … (prechod, kryt, koleno, kút, spojka, konzola, hmoždinky, silentbloky)
Montážne práce – klimatizácie                                    720,06 €
  Montáž vnútornej jednotky (nástenná/kazetová)                  2 ks × 66,00 €     132,00 €
  … (vonkajšia, kladenie 10 m, kondenzát, žľaby 10 m, prieraz, tlaková skúška, cestovné, suť)
Spolu bez DPH                                                  2 254,35 €
```

Kroky v páse krokov (`KrokyKonfiguratora`): „Jednotky · 2 180,65 €“, „Na záver · 73,70 €“.

**Šírky.** 1 440: dlaždice dve vedľa seba, otvorený blok cez celú šírku, rozpočet vpravo; 1 024: rozpočet v dialógu
zo spodnej lišty; 390: dlaždice pod sebou, blok jedným stĺpcom, čipy sa zalamujú, ciele ≥ 44 px, rozpočet v hárku
(`SpodnaListaDynamicka`). Všetko existuje z 03 / 04 – bez nového rozloženia.

**Zákazka bez miestností (S4):** pás „Zákazka zatiaľ nemá miestnosti – pridajte ich, výkon sa navrhne podľa plochy.“,
štarty stíšené, ťuk na dlaždicu dá kus pod „Inde“ s predvoleným výkonom 3,5 kW, „Kde a koľko“ má iba „Inde“ a vetu
„Zákazka nemá miestnosti – ťuknutím na „Inde“ pridáte jeden kus.“ (03). Rozmery miestností treba iba na návrh výkonu;
bez nich všetko ostatné funguje.

### 2.2 Definícia (S1, tabuľka)

Definícia `definiciaKlimatizacie(k)` v novom súbore `lib/data/jadro/definicie/klimatizacie.ts` (vzor
`elektroinstalacia.ts`: `kat('…')` = položka cenníka modulu `klimatizacie` podľa názvu, `nova('…')` = nová položka
§4.1, sekcia a MJ súčasti = sekcia a MJ položky z DB). Koreň: `prepisPodlaPolozky: true`, `zlucitRiadky: true`,
`predajZCennika: true`; texty `{ vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti:
'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' }`. Sekcie: **M** = „Klimatizácie – príslušenstvo
a materiál“, **P** = „Montážne práce – klimatizácie“ (zo `sablona_sekcie` aj z položiek).

| Krok (otázka, sekcia) | Dlaždica (ikona) | Zdroj množstva | Parametre a voľby |
|---|---|---|---|
| `jednotky` „Jednotky“ – „Kam pôjdu klimatizácie?“ · M (najčastejšia) · bez „Vlastnej položky“ v kroku | `klima` **Klimatizácia** (`klima`), vec, `bezHlavnehoRiadku`, `tvary` klimatizácia / klimatizácie / klimatizácií, `opakovanie` „ďalšiu klimatizáciu s iným nastavením“ | `kusyVMiestnostiach`, `predvolene`: `{ znacka: 'obyvacka' }` → `{ znacka: 'spalna' }` → `{ znacka: 'izba', okrem: ['kuchyna', 'mokra'] }` (J-N2-3) → „Inde“; `navrhMnozstva` „Do každej izby“ (`miestnostiSoZnackou`, `izba`, `okrem: ['kuchyna','mokra']`) | `vykon` cena „Výkon“ (ukazCenu): `k25` do 2,5 kW (kratko „2,5 kW“, značka `do35`) · `k35` do 3,5 kW (`do35`) · `k5` do 5 kW (`do5`); predvolená `k35`; **`podlaMiestnosti`** podlaha: ≤ 25 → k25, ≤ 35 → k35, inak k5 (J-N2-2) · `vonku` info „Vonkajšia jednotka“: `stena` Na stenu (neutrálna, predvolená) · `strop` Pod strop · `strecha` Na strechu · `zem` Na zem alebo balkón · `trasa` číslo „Dĺžka trasy“ m, predvolene 5, popis „na jednotku – od vnútornej po vonkajšiu“ · `vedenie` info: `zlab` V žľabe na stene (neutrálna, predvolená) · `drazka` V drážke pod omietkou (kratko „v drážke“) · `kondenzat` info: `spad` Samospádom (neutrálna) · `cerpadlo` Čerpadielkom (kratko „s čerpadielkom“) |
| (ten istý krok) | `kazeta` **Kazetová klimatizácia** (`kazeta`), vec, `tvary` kazetová klimatizácia / …, `opakovanie` | `predvolene`: `obyvacka` → `izba` okrem `mokra` → „Inde“; bez návrhu | `vykon`: `k35` (`do35`) · `k5` (`do5`), predvolená `k35`, pásma ≤ 35 → k35, inak k5 · `vonku`, `trasa` ako vyššie · `vedenie`: `podhlad` Nad podhľadom (neutrálna, predvolená) · `zlab` · `drazka` · bez parametra kondenzátu |
| `zaver` „Na záver“ – „Čo ešte patrí ku klimatizácii?“ · P · „+ Vlastná položka“ | `cestovne` **Cestovné** (`auto`) | `kusy`, predvolene 1 | – |
| (ten istý krok) | `sut` **Likvidácia stavebnej sute** (`sut`) | `vypinac` | – |

Súčasti dlaždice **Klimatizácia** v poradí (= poradie v bloku). `T` = hodnota parametra `trasa`, `N` = kusy výskytu.
Všetky okrem `hlavne` s číslom sú `upravitelna: false`. Cena = `{ druh: 'katalog', katalog: kat(…) }`, ak nie je
uvedené inak.

| # | Súčasť (id) – ľudský názov | Podmienka (`Sucast.podmienka`) | Pravidlo množstva | Položka cenníka · MJ · sekcia |
|---|---|---|---|---|
| 1 | `jednotka` Jednotka – vnútorná a vonkajšia | – | `hlavne` (N) | `podlaParametra` `vykon`: k25 → *nova* súprava 2,5 kW, k35 → 3,5 kW, k5 → 5 kW · ks · M |
| 2 | `rura14` Medená rúra 1/4" | – | `hlavne`, **`zParametra: 'trasa'`** (N × T) | Medená rúra … 1/4 pre všetky do 5kw · m · M |
| 3 | `rura38` Medená rúra 3/8" | `vykon` značka `do35` | N × T | … 3/8 do 3,5kw · m · M |
| 4 | `rura12` Medená rúra 1/2" | `vykon` značka `do5` | N × T | … 1/2 od 3,5-5kw · m · M |
| 5 | `kladenie` Kladenie potrubia | – | N × T | Kladenie medeného potrubia, izolácia a spoje … · m · P |
| 6 | `hadica` Hadica kondenzátu | `kondenzat` je `spad` | N × T | PVC Hadica 16mm … nástenné … · m · M |
| 7 | `cerpadlo` Čerpadielko kondenzátu | `kondenzat` je `cerpadlo` | N | Čerpadielko kondenzátu Wipcool P22i Slim · ks · M |
| 8 | `hadicka` Hadička k čerpadielku | `kondenzat` je `cerpadlo` | N × T | PVC Hadička 6mm … · m · M |
| 9 | `montazKond` Montáž odvodu kondenzátu | – | N | Montáž odvodu kondenzátu (hadica / čerpadielko) · ks · P |
| 10 | `zlab` Žľab | `vedenie` je `zlab` | `hlavne`, `zParametra: 'trasa'`, `delitel: '2'`, `textDelitela: 'žľab má'`, **upraviteľná** (⌈N × T ÷ 2⌉) | Žľab PVC 80x60x2000mm · ks · M |
| 11 – 14 | `prechod` Prechod do steny · `kryt` Kryt prechodu · `koleno` Ploché koleno · `kut` Vnútorný kút | `vedenie` je `zlab` | N | PVC prechod do steny · PVC Kryt prechodu stenou · PVC ploché koleno · PVC vnútorný kút (80x60) · ks · M |
| 15 | `spojka` Spojka žľabu | `vedenie` je `zlab` | `hlavne`, `krat: '2'`, upraviteľná | PVC spojka žľabu 80x60 · ks · M |
| 16 – 18 | `roh` Vonkajší roh žľabu · `uholL` Ľavý vertikálny uhol žľabu · `uholP` Pravý vertikálny uhol žľabu – **`zapnuta: false`** („Ešte sa hodí“) | `vedenie` je `zlab` | N | PVC vonkajší roh · ľavý / pravý vertikálny uhol (80x60) · ks · M |
| 19 | `montazZlabov` Montáž žľabov | `vedenie` je `zlab` | N × T | Montáž PVC žľabov a prechodov cez stenu · m · P |
| 20 | `skatula` Podomietková škatuľa | `vedenie` je `drazka` | N | Podomietkova inštalačná PVC škatula … · ks · M |
| 21 | `vykruzenie` Vykruženie otvoru pre škatuľu | `vedenie` je `drazka` | N | vykruženie otvoru pre inštalačnú krabicu do betónu · ks · P |
| 22 | `konzola35` Konzola vonkajšej jednotky | `do35` a nie `vonku` = `zem` | N | `podlaParametra` `vonku` (info – ako vypínače 04): stena → Konzola na stenu 465x800 … do 3,5kw, strop → Stropná konzola Rodigas MC700, strecha → Strešná konzola 420x800 … · ks · M |
| 23 | `konzola5` Konzola vonkajšej jednotky | `do5` a nie `zem` | N | stena → Konzola na stenu 550x800 … do 5 kw, strop → Rodigas MC700, strecha → Strešná konzola 520x800 … · ks · M |
| 24 | `podstavec35` Podstavec vonkajšej jednotky | `do35` a `zem` | N | Antivibračný podstavec 450mm … 2ks · bal · M |
| 25 | `podstavec5` Podstavec vonkajšej jednotky | `do5` a `zem` | N | Antivibračný podstavec 600mm … 2ks · bal · M |
| 26 | `hmozdinky` Hmoždinky ku konzole | `vonku` je `stena` | `hlavne`, `krat: '4'`, upraviteľná | Hmoždinka so šróbom rámová 10x290mm … (4ks na konzolu) · ks · M |
| 27 | `silentbloky` Silentbloky | nie `zem` | N | Antivibračné silentbloky 19x40mm … 4ks · bal · M |
| 28 | `montazVonk` Montáž vonkajšej jednotky | – | N | Montáž vonkajšej jednotky na konzolu / podstavec · ks · P |
| 29 | `montazVnut` Montáž vnútornej jednotky | – | N | Montáž vnútornej jednotky (nástenná/kazetová) · ks · P |
| 30 | `prieraz` Prieraz steny | – | `hlavne`, `krat: '1'`, upraviteľná | prieraz stien-betón · ks · P |
| 31 | `tlakova` Tlaková skúška a uvedenie do prevádzky | – | N | tlaková skúška, vákuovanie, uvedenie do prevádzky · ks · P |

**Kazetová klimatizácia** má tie isté súčasti (pomocník súboru definície `sucastiJednotky(typ)`), s rozdielmi: jednotka
k35 → súprava kazetová 3,5 kW, k5 → 5 kW; namiesto 6 – 8 jedna súčasť `hadica` PVC Hadica 20mm … kazetové (N × T, bez
podmienky – kazeta má čerpadlo zabudované); súčasti 10 – 21 podľa `vedenie` (`podhlad` nepridá nič). 29 súčastí.

Názov riadku súčasti = `[názov položky]` (záloha zlúčeného riadku, ako 04); zlúčený riadok má predmet = názov položky
zo snímky. Rúry a hadica 16 / 20 mm sú spoločné pre obe dlaždice – v rozpočte jeden riadok.

**Tiché vety (`Dlazdica.poznamky`, existuje z 05):** drážka (`{ parameter: 'vedenie', je: ['drazka'] }`), prívod
(`{ parameter: 'vykon', je: [všetky voľby] }` – podmienka, ktorá platí vždy, bez novej schopnosti), pri kazetovej
podhľad (tiež vždy). Texty v §2.1 bod 7.

**Odporúčanie kroku `zaver`:** `{ podmienka: { vsetky: [{ niektora: [{ dlazdica: 'klima' }, { dlazdica: 'kazeta' }]
}, { nie: { dlazdica: 'cestovne' } }, { nie: { dlazdica: 'sut' } }] }, text: 'K montáži klimatizácie sa ráta cestovné
a likvidácia sute z prierazov.', dlazdica: 'cestovne', aj: [vs('sut')], tlacidlo: 'Pridať oboje', frazy: ['cestovne
a sut', 'cestovne aj sut'] }`.

**Rýchle štarty (S6):**

| id · názov (ikona) | Výskyty štartu | `bezMiesta` |
|---|---|---|
| `obyvackaSpalna` Obývačka a spálňa (`klima`) | `klima` (`soZnackou ['obyvacka', 'spalna']`, bez parametra výkonu – podľa plochy) · `cestovne` (`ak: { dlazdica: 'klima' }`) · `sut` (`ak` to isté) | „Zákazka nemá obývačku ani spálňu.“ |
| `izby` Do každej izby (`domov`) | `klima` (`soZnackou ['izba'] okrem ['kuchyna','mokra']`) · `cestovne`, `sut` s `ak` | „Zákazka nemá izby.“ |
| `obyvacka` Jedna do obývačky (`klima`) | `klima` (`prvaSoZnackou 'obyvacka'`) · `cestovne`, `sut` s `ak` | „Zákazka nemá obývačku.“ |

Čísla pravidiel a ich pôvod sú v §4.4.

#### Príklad v schéme (skrátene)

```ts
const do35: PodmienkaVyskytu = { parameter: 'vykon', znacka: 'do35' }
const do5: PodmienkaVyskytu = { parameter: 'vykon', znacka: 'do5' }
const zlab: PodmienkaVyskytu = { parameter: 'vedenie', je: ['zlab'] }
const zem: PodmienkaVyskytu = { parameter: 'vonku', je: ['zem'] }
const naTrase = (x: Partial<Extract<PravidloSucasti, { druh: 'hlavne' }>> = {}) => ({ druh: 'hlavne', zParametra: 'trasa', ...x }) as const

const klima = vec({ id: 'klima', nazov: 'Klimatizácia', ikona: 'klima', tvary: ['klimatizácia', 'klimatizácie', 'klimatizácií'],
  mnozstvo: kusyV({ znacka: 'obyvacka' }, { znacka: 'spalna' }, { znacka: 'izba', okrem: ['kuchyna', 'mokra'] }),
  opakovanie: { pridatText: 'ďalšiu klimatizáciu s iným nastavením' },
  navrhMnozstva: { text: 'Do každej izby', velicina: 'miestnostiSoZnackou', znacka: 'izba', okrem: ['kuchyna', 'mokra'] },
  parametre: [
    { typ: 'cena', id: 'vykon', nazov: 'Výkon', podmienka: null, predvolena: 'k35', pravidlo: null, ukazCenu: true, vlastna: null,
      volby: [vCena('k25', 'do 2,5 kW', { kratko: '2,5 kW', znacky: ['do35'] }), vCena('k35', 'do 3,5 kW', { kratko: '3,5 kW', znacky: ['do35'] }),
              vCena('k5', 'do 5 kW', { kratko: '5 kW', znacky: ['do5'] })],
      podlaMiestnosti: { velicina: 'podlaha', pasma: [{ do: '25', volba: 'k25' }, { do: '35', volba: 'k35' }, { do: null, volba: 'k5' }] } },
    { typ: 'info', id: 'vonku', nazov: 'Vonkajšia jednotka', podmienka: null, predvolena: 'stena', volby: [volba('stena', 'Na stenu', { neutralna: true }),
      volba('strop', 'Pod strop', { kratko: 'pod strop' }), volba('strecha', 'Na strechu', { kratko: 'na strechu' }), volba('zem', 'Na zem alebo balkón', { kratko: 'na zemi' })] },
    { typ: 'cislo', id: 'trasa', nazov: 'Dĺžka trasy', podmienka: null, jednotka: 'm', predvolene: '5', popis: 'na jednotku – od vnútornej po vonkajšiu' },
    { typ: 'info', id: 'vedenie', nazov: 'Vedenie potrubia', podmienka: null, predvolena: 'zlab', volby: [volba('zlab', 'V žľabe na stene', { neutralna: true }), volba('drazka', 'V drážke pod omietkou', { kratko: 'v drážke' })] },
    { typ: 'info', id: 'kondenzat', nazov: 'Odvod kondenzátu', podmienka: null, predvolena: 'spad', volby: [volba('spad', 'Samospádom', { neutralna: true }), volba('cerpadlo', 'Čerpadielkom', { kratko: 's čerpadielkom' })] } ],
  poznamky: [{ ak: { parameter: 'vedenie', je: ['drazka'] }, text: 'Drážku pre potrubie …' }, { ak: { parameter: 'vykon', je: ['k25', 'k35', 'k5'] }, text: 'Elektrický prívod …' }],
  sucasti: [
    riadokPodla('jednotka', 'Jednotka – vnútorná a vonkajšia', 'vykon', { k25: SUPRAVA_N25, k35: SUPRAVA_N35, k5: SUPRAVA_N50 }, M),
    riadok('rura14', 'Medená rúra 1/4"', RURA_14, M, { mnozstvo: naTrase() }),
    riadok('rura38', 'Medená rúra 3/8"', RURA_38, M, { mnozstvo: naTrase(), podmienka: do35 }),
    // … (tabuľka vyššie)
    riadok('zlab', 'Žľab', ZLAB, M, { mnozstvo: naTrase({ delitel: '2', textDelitela: 'žľab má' }), upravitelna: true, podmienka: zlab }),
    riadokPodla('konzola35', 'Konzola vonkajšej jednotky', 'vonku', { stena: KONZOLA_465, strop: MC700, strecha: STRECHA_420 }, M, { podmienka: { vsetky: [do35, { nie: zem }] } }),
    riadok('hmozdinky', 'Hmoždinky ku konzole', HMOZDINKA, M, { mnozstvo: { druh: 'hlavne', krat: '4' }, upravitelna: true, podmienka: { parameter: 'vonku', je: ['stena'] } }),
    /* … */ ] })
```

### 2.3 Generátor – hraničné prípady a čo testovať

Algoritmus `generujModul` sa pre 17 nemení okrem J-N2-1 (násobok parametrom). Návrh výkonu (J-N2-2) je v **akciách**
(kladenie kusov), nie v generátore – generátor ráta s voľbou uloženou vo výskyte (R1 „návrh“, nie živá väzba).

| Prípad | Správanie |
|---|---|
| zákazka bez miestností | kus pod „Inde“, výkon = predvolená voľba (3,5 kW); riadky ako inde; štarty stíšené; veta pod výkonom sa nekreslí |
| miestnosť bez rozmerov (`chybaRozmer`) | pásmo sa neurčí → predvolená voľba; veta „Spálňa nemá rozmery – výkon sa nenavrhol, zvoľte ho sami.“ |
| zaniknutá miestnosť | kusy idú pod „Inde“ (03 – `kusyVyskytu`), suma sa nemení, oznam „1 kus pod „Inde“ je z odobratej miestnosti.“; výkon ostáva |
| zmena rozmeru miestnosti po vložení | výkon sa sám nemení; veta pod výkonom povie nesúlad a ponúkne „… zvlášť“ / „Zmeniť na …“ (J-N2-5) |
| vypnutý riadok (prepínač súčasti) | riadok nevznikne, „Neráta sa.“; ostatné riadky ostávajú (vypnutá jednotka = klient si kupuje súpravu sám) |
| položka bez ceny | dnes 6 prác – seed im dá „príklad“ (§4.2); ak by ostali bez ceny: riadok „bez ceny“, skok na pole ceny (03) |
| vlastná voľba | nie je (výkon, vonkajšia jednotka, vedenie ani kondenzát nemajú „+ vlastné“) – iná súprava = prepis ceny riadku Jednotka (platí pre položku v celej zákazke – `prepisPodlaPolozky`) alebo vypnúť riadok a „+ Vlastná položka“ |
| viac výskytov | každý výskyt vlastné riadky (`<výskyt>:<súčasť>`), v rozpočte zlúčené podľa položky; žľaby ⌈N × T ÷ 2⌉ za výskyt (dve miestnosti v jednom výskyte 5 žľabov, v dvoch výskytoch 3 + 3) |
| trasa 0 alebo prázdna | rúry, kladenie, hadica, žľab, montáž žľabov = 0 → riadky nevzniknú; ostatné áno |
| trasa desatinná (5,5 m) | N × 5,5 presne; žľab ⌈11 ÷ 2⌉ = 6 |
| skrytý parameter so `zParametra` | násobí sa hodnotou parametra aj keď je skrytý (ako `jednaStena` – `hodnotyVyskytu` dá predvolenú) |
| prepis množstva | rúry a práce na trase nie sú upraviteľné (mení sa trasa); žľab, spojka, hmoždinky, prieraz majú číslo pravidla v zákazke („žľab má [2] m“, „[2] ks na kus“) |

**Čo testovať** (`lib/kalkulacia/konfigurator/klimatizacie.test.ts` *nový*, `generuj.test.ts`, `kusy.test.ts`):
zlatá sada §2.4 riadok po riadku; `zParametra` (násobok, s `krat`, s deliteľom a rezervou, skrytý parameter,
hodnota 0, `SucastVyskytu.zParametra` vo výsledku); zlúčené riadky dvoch dlaždíc (rúra 1/4 nástennej aj kazetovej =
jeden riadok s dvoma časťami); 01 – 05 bez zmeny (snímky `snimka-0102`, `snimka-03`, `snimka-04`, zlaté sady 05 –
nové polia chýbajú, výstup bajtovo rovnaký).

### 2.4 Zlatá sada (S10) a rozpis jednotky namiesto kontroly Excelu

Vypočítané nezávislým skriptom `…/podklady/k17/n2/sumy.mjs` (BigInt, mierka 10⁻¹²) nad `MIESTNOSTI_VZORU_01` so
značkami `ZNACKY_MIESTNOSTI` **a značkou `spalna` pri Spálni** (§4.3). Ceny = nákup × 1,1 (všetky presne na 4 miesta,
riadok `inherit`, žiadny `own` ani polcent). Plochy: Obývačka 21,84 · Kuchyňa 9,52 · Spálňa 13,60 · Detská izba 10,80
m² – všetky v pásme do 25 m² → 2,5 kW. Spoločné predvolené voľby: na stenu, trasa 5 m, v žľabe, samospádom.

| Stav | Riadky (zlúčené) | Spolu bez DPH | Sekcie M / P |
|---|---|---|---|
| **A štart „Obývačka a spálňa“** (1 výskyt k25, 2 ks) + cestovné + suť | 22 | **2 254,35 €** (presne 2 254,3510) | 1 534,29 / 720,06 |
| **B štart „Do každej izby“** (k25, 3 ks: Obývačka, Spálňa, Detská izba) + cestovné + suť | 22 | **3 353,27 €** (3 353,2730) | 2 310,03 / 1 043,24 |
| **C štart „Jedna do obývačky“** (k25, 1 ks) + cestovné + suť | 22 | **1 172,62 €** (1 172,6220) | 775,74 / 396,88 |
| **Rozpis 1 jednotky** (k25, 1 ks, bez Na záver) | 20 | **1 098,92 €** (1 098,9220) | 775,74 / 323,18 |
| T1 Obývačka 3,5 kW (ručne) trasa 3 m + Spálňa 2,5 kW trasa 8 m, drážka, čerpadielko + Na záver | 27 | **2 303,08 €** (2 303,0810) | 1 621,74 / 681,34 |
| T2 kazetová 3,5 kW Obývačka (nad podhľadom, pod strop, trasa 6 m) + nástenná 2,5 kW Spálňa na zem + Na záver | 24 | **2 926,24 €** (2 926,2420) | 2 236,98 / 689,26 |
| T3 štart B s Obývačkou 7 × 6 m (42 m² → 5 kW): výskyty k5 {Obývačka} + k25 {Spálňa, Detská izba} | 25 | **3 758,40 €** (3 758,4030) | 2 715,16 / 1 043,24 |
| Z0 zákazka bez miestností – 1 kus „Inde“, 3,5 kW | 20 | 1 186,92 € | 863,74 / 323,18 |
| hlavička vypnutej Klimatizácie „od … za kus“ (najlacnejšia zo 48 kombinácií: 2,5 kW, na zem, drážka, samospádom) | – | **987,80 €** | – |
| hlavička vypnutej Kazetovej (najlacnejšia z 24: 3,5 kW, na zem, nad podhľadom) | – | **1 729,26 €** | – |
| kazetová pri predvolených voľbách (3,5 kW, na stenu, nad podhľadom, 5 m) | 13 | 1 745,76 € | 1 466,58 / 279,18 |

Ďalšie kontrolné čísla: čipy výkonu 616,00 · 704,00 · 1 012,00 € (kazetová 1 375,00 · 1 705,00 €), odporúčanie
„Pridať oboje · 73,70 €“, hlavička zapnutej Klimatizácie po štarte A „2 ks · spolu 2 180,65 €“, krok Na záver 73,70 €.
Plocha 6 × 5,5 = 33,00 m² → 3,5 kW (hranica ≤ 35 vrátane).

**Rozpis jednej jednotky po riadkoch (R5 – náhrada kontroly Excelu):**

| Riadok | Množstvo × predaj / MJ | Suma |
|---|---|---|
| Klimatizácia nástenná 2,5 kW – súprava (príklad) | 1 ks × 616,0000 | 616,0000 |
| Medená rúra … 1/4 | 5 m × 3,1900 | 15,9500 |
| Medená rúra … 3/8 | 5 m × 4,5100 | 22,5500 |
| PVC Hadica 16mm … | 5 m × 1,0780 | 5,3900 |
| Žľab PVC 80x60x2000mm (⌈5 ÷ 2⌉) | 3 ks × 17,1930 | 51,5790 |
| PVC prechod do steny 80x60 | 1 ks × 4,7630 | 4,7630 |
| PVC Kryt prechodu stenou 80x60 | 1 ks × 2,7500 | 2,7500 |
| PVC ploché koleno nastaviteľné 80x60 | 1 ks × 4,4000 | 4,4000 |
| PVC vnútorný kút nastaviteľný 80x60 | 1 ks × 2,7500 | 2,7500 |
| PVC spojka žľabu 80x60 | 2 ks × 1,4300 | 2,8600 |
| Konzola na stenu 465x800mm … do 3,5kw | 1 ks × 19,2500 | 19,2500 |
| Hmoždinka … 10x290mm (4 na konzolu) | 4 ks × 5,5000 | 22,0000 |
| Antivibračné silentbloky … 4ks | 1 bal × 5,5000 | 5,5000 |
| Montáž vnútornej jednotky (príklad) | 1 ks × 66,0000 | 66,0000 |
| Montáž vonkajšej jednotky (príklad) | 1 ks × 66,0000 | 66,0000 |
| Kladenie medeného potrubia … (príklad) | 5 m × 13,2000 | 66,0000 |
| Montáž odvodu kondenzátu (príklad) | 1 ks × 16,5000 | 16,5000 |
| Montáž PVC žľabov a prechodov cez stenu (príklad) | 5 m × 8,8000 | 44,0000 |
| prieraz stien-betón | 1 ks × 9,6800 | 9,6800 |
| tlaková skúška, vákuovanie, uvedenie do prevádzky (príklad) | 1 ks × 55,0000 | 55,0000 |
| **Spolu (20 riadkov)** | | **1 098,92 €** |

**Kontrola Excelu (S10):** neaplikuje sa – hárok „Klimatizácie“ (`A1:L60`) má všetkých 36 položiek bez množstva
(žlté C) a 6 prác bez ceny (F38 – F42, F45, E „doplniť cenu“); súčet modulu je 0,00 € (`excel.md` §4.17, §9).
Vzorová zákazka: 36 pôvodných položiek, 0,00 € – po nasadení bez zmeny (§2.9).

### 2.5 Rozhranie – prvok po prvku (S12)

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| rám, nadpis, Vrátiť, ⋯, kroky, spodná lišta | existuje | `HlavickaRamu`, `KrokyKonfiguratora`, `SpodnaListaDynamicka` |
| pás miestností **s plochami** pri definícii s vecami | rozšíriť (S) | `pasMiestnosti` (`pohlad.ts:1276`): `plochy = … \|\| niektorý parameter s podlaMiestnosti` – dnes iba zdroj `miestnosti` / `odvodene`; `PasMiestnosti` bez zmeny |
| rýchle štarty so stíšenou kartou | existuje | `RychleStarty`, `rychleStarty(z)`; rozdelenie výskytu štartu podľa pásma robí jadro (J-N2-2) |
| dlaždice vecí (vypnutá „od … za kus“, zapnutá „2 ks · spolu …“) | existuje | `DlazdicaVeci`, `cenaZaKus`, `textZapnutejVeci` |
| riadok výskytu, „+ Pridať ďalšiu …“ | existuje | `VyskytDlazdice`, `riadokVeci`, `pridajVyskyt` (ďalší výskyt do neobsadenej miestnosti – `miestoKusu` s `obsadene`) |
| „Kde a koľko“ s návrhom „Do každej izby · 3“ | existuje | `KdeAKolko`, `kdeAKolko`, `navrhVyskytu`; `rozmiestniPodlaNavrhu` rozdelí podľa pásma (J-N2-2); oznam s presunutými do iného výskytu (B1 – text) |
| čipy výkonu s cenou súpravy | existuje | `ParameterVolby` + `cenyVolieb` → `cenyVariantov` súčasti `jednotka` (prvá súčasť s cenou podľa `vykon`) |
| **veta „Podľa plochy …“ a čip „… zvlášť“ / „Zmeniť na …“** | **nový** (malý) | `vetaPodlaPlochy(z, dl, vyskyt)` (B1) nad čistou funkciou jadra `navrhPodlaMiestnosti`; čip = `CipPrepinaca` → akcia `rozdelPodlaMiestnosti` (J-N2-5); kreslí sa ako `poznamkaPod` parametra s `podlaMiestnosti` |
| pole „Dĺžka trasy [5] m na jednotku …“ | existuje | `ParameterVolby` typ `cislo` (`ParameterVolby.tsx:148`) |
| čipy vonkajšej jednotky, vedenia, kondenzátu | existuje | `ParameterVolby` (rádiá `Volba`) |
| tiché vety vo veci | rozšíriť (S) | `PoznamkyVyskytu` (05) sa dnes kreslí iba v `EditorKarty` – pridať do `EditorVeci` (za parametre) |
| „Z čoho sa to skladá“, prepínač, „Neráta sa.“, pole ceny, štítok „príklad“ | existuje | `RiadokMaterialu` (rozloženie `montaz`), `skupinaPohladu`, `PoleCeny` |
| pole „[2] ks na kus“ (spojka, hmoždinky, prieraz) | existuje | `NaKus` / `PoleNaKus` (`naKusRiadku`) |
| **veta riadku na trase** („10 m – 2 ks × 5 m trasy“) | rozšíriť (S) | nová `vetaNaTrase(s)` z `SucastVyskytu.zParametra` (J-N2-1); v `RiadokMaterialu` ako tichý text pod položkou |
| **veta žľabu s poľom** („5 ks – trasa 10 m · žľab má [2] m“) | rozšíriť (S) | `vetaHlavneho` (`pohlad.ts:2310`) dnes iba v `TeloDoplnku` (05) a základ berie z odvodeného množstva; doplniť základ z `zParametra` („trasa 10 m“, jednotka parametra) a kresliť ju aj v `RiadokMaterialu` |
| „Ešte sa hodí“ + „+ Vlastná položka“ | existuje | `EsteSaHodi`, `VlastnaDlazdica.vyskyt` (`kusyVeci`) |
| päta „Spolu za 2 ks · … za kus“ | existuje | `textSpoluVeci`, `cenaJednehoKusu` |
| odporúčanie „Pridať oboje“ | existuje | `Odporucania` (`aj`, `tlacidlo`) |
| dlaždice Na záver (počítadlo, vypínač), „+ Vlastná položka“ | existuje | `DlazdicaPrace` (`JednoduchaDlazdica`), `VlastnaPraca` |
| rozpočet naživo po sekciách so zlúčenými riadkami, „Pôvodné položky (36)“ | existuje | `RozpocetNazivo`, `zoznamRozpoctu` (`zlucitRiadky`), `PovodnePolozky` („Odobrať všetky“) |
| ikony `klima`, `kazeta` | **nové** | `components/ui/Icon.tsx` (§5) |

Texty sú z definície (názvy, voľby, tvary, vety); kód nemá nič napevno o klimatizácii. Prístupnosť ako 03: čipy
`aria-pressed`, rádiá vo `fieldset`, pole trasy s názvom „Dĺžka trasy (m)“, čip „Obývačka zvlášť · do 3,5 kW“ je
`button` s prístupným názvom „Dať Obývačke vlastnú klimatizáciu do 3,5 kW“.

### 2.6 Správa (S8)

Editor Dlaždíc a volieb (`components/sprava/konfiguratory/definicia/*`, `lib/sprava/definicia/*`) **už vie**: vec
(`Veci.tsx` – miesto prvého kusu značka / okno / ktorákoľvek, „Inde“), bez hlavného riadku, parametre všetkých typov
vrátane čísla (`ParametreDlazdice.tsx:249`), voľby so značkami, súčasti (cena podľa voľby, „Iba pri voľbe“, „Počet na
kus“ s „Číslo sa dá zmeniť v zákazke“, rezerva a dĺžka kusu – `RezervaADlzka`), „Ešte sa hodí“ (vypnutá súčasť), návrh
množstva, tvary, odporúčania s „Pridá aj“, rýchle štarty s „Kde“ (aj „okrem“), box „Ceny a riadky v zákazke“, „Uložiť
do Správy“ (cena, `krat`, `delitel`).

**Najmenšie doplnenie (B2):**
1. **Súčasť → „Počet z množstva“:** výber „× [Dĺžka trasy (m) ▾] na kus“ (`zParametra` – iba číselné parametre
   dlaždice; prázdne = bez násobku). Veta náhľadu „2 ks × 5 m = 10 m“. Pri `zParametra` s deliteľom ukázať existujúce
   pole „jeden kus na [2] m“ (`RezervaADlzka`) aj pri veci (dnes podmienka `podlahova` – `SucastiDlazdice.tsx:172`).
2. **Parameter → „Navrhnúť podľa plochy miestnosti“** (zaškrtávačka + tabuľka pásiem): „do [25] m² → [do 2,5 kW ▾]“,
   „+ pásmo“, posledné „väčšia → [do 5 kW ▾]“; overenie ako `overPravidlo` (vzostupne, posledné bez hranice). Náhľad
   nad šablónami firmy: „Obývačka 20,00 m² → do 2,5 kW · Spálňa 13,60 m² → do 2,5 kW“ (šablóny bez názvu sa nerátajú –
   poučenie k15). Iba pri veci a parametri s voľbami.
3. **Miesto prvého kusu a návrh „Do každej miestnosti so značkou“ s „okrem“** (`Veci.tsx`, `ZakladDlazdice` – návrh
   množstva): čipy značiek „okrem: kuchyna, mokra“ (`PoleZnaciek`).
4. **Vety v bloku (`poznamky`) aj pri veci** – záložka „Návrhy“ (`PanelDlazdice.tsx:121`) sa dnes ukáže iba pri dlaždici
   z miestností s kartami; pri veci ukázať iba časť „Vety v bloku“.
5. „Uložiť do Správy“ zo zákazky: cena súpravy alebo práce (existuje), „[2] m žľab“, „[4] ks“, „[2] ks“, „[1] ks“
   (existuje – `pravidlo` s `krat` / `delitel`). Trasa a pásma sa menia iba v Správe (parameter, nie číslo súčasti).

Zostavy modulu 17 v databáze **nie sú** (`zostava` – 0 riadkov) – precedens 05 nič nerozbije. Cenník (Správa → Cenník)
bez zmeny; pole „Prirážka: podľa konfigurátora / vlastná“ sa pri 17 ukáže samo (`predajZCennika`).

### 2.7 Agent, AI, skripty (S7)

| Príkaz / miesto | Dnes / treba | Ako |
|---|---|---|
| „pridaj klimatizáciu do spálne“, „pridaj 2 klimatizácie do obývačky“, „pridaj kazetovú klimatizáciu do obývačky“ | **funguje bez zmeny** (k14) | `castiDlazdic` → vec → `pridajZPrikazu` → `pridajKusy`; „klimatizáciu“ vyhrá nad „Kazetová klimatizácia“ prvým slovom (`najsilnejsieZhody` +1); výkon podľa plochy dá jadro (J-N2-2) |
| „pridaj klimu do spálne“ | funguje | `zhodaSlova('klimu', 'klimatizacia')` – spoločný začiatok 4 znaky |
| „pridaj klimu do každej izby“ | funguje s J-N2-3 | koncovka = text návrhu veci „Do každej izby“ (`koncovkaMiestnosti` → `'navrh'`) → `pridajKusy(…, miestnosti: 'navrh')`, izby s iným pásmom vlastný výskyt; veta „Pridané: Klimatizácia – Obývačka, Spálňa, Detská izba (2,5 kW).“ |
| „pridaj klimatizáciu 3,5 kW do obývačky“, „… s čerpadielkom do spálne“, „pridaj 3,5 kW do obývačky“ | **treba** (J-N2-4, B3) | voľby veci v príkaze: slová za názvom veci musia sedieť na voľbu jej parametra (názov alebo krátky názov, `najsilnejsieZhody`); bez názvu veci voľba v jedinej veci = tá vec, vo viacerých → nejasné (čipy dlaždíc) – inak AI ako dnes |
| „pridaj klimatizáciu“ (bez miestnosti) | funguje | predvolené miesto (Obývačka) – vec má `predvolene`, otázka čipmi je iba pri veci bez predvoleného miesta (k15); veta povie miestnosť, Vrátiť |
| „pridaj cestovné a suť“ | funguje | dlaždice; frázy odporúčania „cestovné a suť“ = klik na odporúčanie (k16) |
| príklad pod poľom | funguje | vec bez návrhu kusov → „pridaj klimatizáciu“; s návrhom a zákazkou „pridaj 3× klimatizáciu“ (počet = kusy návrhu) – musí prejsť pravidlom (test) |
| AI `navrhni_prace` | funguje + **treba** (S) | veci s voľbami a miestnosťami (k14); `pridajKusy` vráti aj `dalsie` výskyty (J-N2-2) – `pridajVec` ich pridá do `pridane`; schéma nástroja sa nemení |
| text pre AI (`textKonfiguratorovPrac`, `kontext.ts:389`) | **treba** (S) | `parameterKontextu` pri parametri s `podlaMiestnosti` pridá `podlaPlochy: [["25","k25"],["35","k35"],[null,"k5"]]` a blok modulu jednu vetu `plochy`: „Parameter s „podlaPlochy“: keď ho príkaz nepovie, voľba sa vyberie podľa podlahovej plochy každej miestnosti (pásma do m²) a miestnosti s inou voľbou dostanú vlastný výskyt – zadaj ho iba, keď ho príkaz povie.“; `textMiesta` pri `okrem` „izba-kuchyna-mokra“. **Odhad bloku 17: 2 638 znakov ≈ 0,75 – 0,9 tis. tokenov** v cachovanej predpone, iba keď je 17 v zozname (`tokeny.mjs`); bloky 01 – 05 a schéma nástrojov bajtovo rovnaké (pole a veta iba pri novom tvare) |
| „Uložiť zákazku ako skript“ (`zo-zakazky.ts`) | funguje + **treba** (S) | vec: kusy podľa značiek (`miestoVeci`, `vyberZMiestnosti` – Obývačka + Spálňa = `soZnackou ['obyvacka','spalna']`); **parameter s `podlaMiestnosti` sa do skriptu nezapíše, keď sa zhoduje s návrhom pre všetky miestnosti výskytu** (v inej zákazke sa výkon navrhne podľa jej plôch); ručne zvolený výkon sa zapíše; trasa (číslo) sa zapíše |
| krok skriptu `rychlyStart` | funguje | štart sa rozdelí podľa pásiem v cieľovej zákazke (jadro) |
| súvislosti k12 (`lib/ai/suvislosti.ts`) | **nové pravidlo** (S, B3) | `klimatizacia-drazka`: spúšťač „podomietkov“ (škatuľa) v module 17, požiadavka „drazk“ v moduloch `elektroinstalacia`, `stavba-praca` – „Potrubie klimatizácie v drážke nemá drážkovanie – patrí do Elektroinštalácie alebo Stavby – práca.“ (bez „Pridať položku“ – iný modul) |
| paleta Ctrl K, zvyklosti | bez zmeny | generované riadky sa do zvyklostí nerátajú |

### 2.8 Prepojenia a súvislosti (S5, R4)

- **Prívod v 04 (R4) – teraz iba tichá veta v bloku** („Elektrický prívod … sa ráta v Elektroinštalácii.“). 04
  prívod pre klimatizáciu **vyjadriť nevie**: jej veci sú zásuvky, vypínače, svetlá, internet, doska, ventilátor, LED,
  TV – žiadna nie je „prívod pre spotrebič“; kontrola „v Spálni je klimatizácia, ale prívod pre ňu nie je“ by nemala
  čo hľadať. **Čo by bolo treba:** (1) revízia 2 definície 04 s vecou „Prívod pre klimatizáciu“ (kábel CYKY 3Cx2,5
  napr. 10 m na kus, istič B16, krabica) – mení definíciu 04, ktorú stráži `snimka-04` (nová revízia nie je zmena
  výstupu revízie 1, ale testovací prípravok 04 by sa musel rozdeliť); (2) **prepojenie nad vecami** – `Prepojenie`
  z 05 číta výskyty s miestnosťami (`Vyskyt.miestnosti`), veci majú `rozmiestnenie` → nová schopnosť „miestnosti
  a kusy z vecí iného konfigurátora“ (S – M); (3) súvislosť po miestnostiach v tvare `suvislostiPrepojenia` (05).
  **Odporúčanie: nerobiť v k17** – 04 nie je v žiadnej skupine kola, zmena jej definície je mimo meradla „01 – 05 bez
  zmeny“ a firma možno prívod rieši zásuvkou pri jednotke (otázka pre zadávateľa §8.2). Prepojenie podľa S5 patrí 04
  (prijíma návrh), nie 17.
- **Drážka → drážkovanie v 04 / 01:** tichá veta v bloku + pravidlo súvislostí `klimatizacia-drazka` (§2.7) –
  existujúci mechanizmus k12 (vzory v predmete riadkov), bez novej schopnosti.
- **Kazetová → podhľad v 01:** 01 podhľad nemá (žiadna dlaždica) – iba tichá veta.
- 17 nie je závislý modul (`zdrojeDefinicie(def17) = []`), nič nečíta zo zdrojov ani z `ine`.

### 2.9 Ponuka, PDF, exporty (S9)

Generované riadky sú bežné položky – **netreba nič meniť**: predmet = názov položky (zlúčený riadok), sekcie M a P,
režim `inherit` (všetky položky nákup × 1,1 – žiadny `own`), štítok „príklad“ pri 11 položkách (5 súprav, 6 prác) a
Kontrola pred odoslaním ich nájde (nie sú `fixed`). Ponuka nemá miestnosti pri zlúčenom riadku („Klimatizácia nástenná
2,5 kW … 2 ks“ – ako zásuvky 04); `udajeDoRiadku` netreba (súpravy nemajú údaje výrobcu – §8 bod 12). XLSX, kópia verzie
a porovnanie ako 03 / 04. **Vzorová zákazka 2026-001:** modul má 36 ručných položiek bez množstva (0,00 €), ostanú
„Pôvodné položky (36) · 0,00 €“ (zbalené, „Odobrať všetky“ existuje) a suma zákazky sa nasadením nemení.

---

## 3. Schopnosti jadra (S1, S14)

Všetky sú voliteľné polia; definícia bez nich sa správa bajtovo rovnako (01 – 05 bez zmeny – snímky).

| ID | Názov | Popis (typy, zod) | Dlaždice | Veľ. | Bez nej sa stratí | Test | Rozširuje |
|---|---|---|---|---|---|---|---|
| **J-N2-1** | Číslo parametra ako násobok | `PravidloSucasti` `hlavne` & `{ zParametra?: Id }`: q = hlavné × (`krat` ?? 1) × hodnota parametra typu `cislo` tej istej dlaždice, potom rezerva a ⌈÷ deliteľ⌉ ako dnes (`vypocetZHlavneho`). Výsledok `SucastVyskytu.zParametra?: { parameter: Id; nazov: string; hodnota: Cislo; jednotka: string }`. Zod `hlavne`: `zParametra: id.optional()`. `overDefiniciu`: parameter existuje a je typu `cislo`; nie v skupine materiálu (`zPrace`). `maCisloPravidla` sa nemení (súčasť so `zParametra` bez krat / deliteľa nie je „s číslom pravidla“). | rúry, kladenie, hadice, žľab, montáž žľabov (obe vecí) | S | jedna trasa pre 6 riadkov – bez nej by rozpočtár menil „5 m na kus“ v šiestich poliach (04 vzor `krat`) | `generuj.test.ts` (násobok, s krat, s deliteľom 2, skrytý parameter, 0), `definicia.test.ts`, zlatá sada | `hlavne.krat` (k14), `vypocetZHlavneho` (k16) |
| **J-N2-2** | Návrh voľby podľa plochy miestnosti | `ParameterCeny` a `ParameterInfo` & `{ podlaMiestnosti?: { velicina: 'podlaha'; pasma: { do: Cislo \| null; volba: Id }[] } }`. Čisté funkcie (`kusy.ts`): `volbaPodlaMiestnosti(p, m, vypocet): Id \| null` (≤ `do` vrátane; bez rozmeru / „Inde“ = null → predvolená) a `skupinyPodlaMiestnosti(dl, miesta, miestnosti, vypocet, zadane): { volby: Record<Id, Id>; miesta: [kod \| null, n][] }[]`. Akcie (**každá cesta, ktorá kladie kusy**): `novyVyskyt` (voľba podľa miestnosti prvého kusu, ak ju `moznosti` nezadali), `pridajKusy` (miesta zoskupí podľa pásma, keď `volby` parameter nezadali; každá skupina hľadá zhodný výskyt s doplnenou voľbou alebo založí nový; `VysledokKusov` ok & `dalsie?: { vyskyt; novyVyskyt; pridane }[]`), `rozmiestniPodlaNavrhu` (miestnosti návrhu s iným pásmom do zodpovedajúceho výskytu – potrebuje `KontextAkcie` namiesto `KontextKusov`), `pridajZoStartu` / `konfigZRychlehoStartu` (výskyt štartu veci bez zadaného parametra sa rozpadne na výskyty podľa pásiem), `nastavKusyVMiestnosti` a `vyplnZvycajne` (nový výskyt). `pridajKus` (ťuk na čip v bloku) **nemení** voľbu – výslovný čin. Zod: parameter `cena` / `info` `podlaMiestnosti: z.strictObject({ velicina: z.literal('podlaha'), pasma: z.array(z.strictObject({ do: cislo.nullable(), volba: id })).min(1).max(10) }).optional()`. `overDefiniciu`: iba pri zdroji `kusyVMiestnostiach`, voľby existujú, pásma vzostupne, posledné `do: null` (logika `overPravidlo`), najviac jeden taký parameter na dlaždicu. Pohľad: `pasMiestnosti.plochy` aj pri tomto parametri. | `vykon` (obe veci) | M | výkon by bol vždy predvolený – rozpočtár by pri každej miestnosti počítal plochu a menil čip; štart „Do každej izby“ by dal 2,5 kW aj 42 m² obývačke | `kusy.test.ts` (pásma, hranice 25 / 35, bez rozmeru, Inde), `akcie-klimatizacie.test.ts` *nový* (každá cesta: ťuk na dlaždicu, „+ ďalšiu“, `pridajKusy` s 3 miestnosťami a 2 pásmami → 2 výskyty, `rozmiestniPodlaNavrhu`, štart, nový stĺpec mriežky, zadaný výkon = bez rozdelenia, Vrátiť jedným krokom), 01 – 05 snímky | `novyVyskyt` / `pridajKusy` (k14), `PravidloRozsahu` (pásma, k7) |
| **J-N2-3** | „Okrem“ pri mieste kusu a návrhu | `MiestoKusu` `{ znacka: string; okrem?: string[] }`; `NavrhMnozstva` & `{ okrem?: string[] }` (iba `velicina: 'miestnostiSoZnackou'`). `splnaMiesto`, `rozdelenieNavrhu`, `navrhMnozstva` (`volby.ts:66`) – miestnosť so značkou a bez žiadnej z `okrem`. Zod: `okrem: z.array(znackaSchema).min(1).max(20).optional()` v oboch; `overDefiniciu`: `okrem` bez `znacka` nie, prienik značiek nie. | `klima` (miesto 3, návrh „Do každej izby“), `kazeta` | S | „izba“ má aj kuchyňa, kúpeľňa a WC (šablóny) – „Do každej izby“ by dalo klimatizáciu do kúpeľne a WC | `kusy.test.ts`, `volby.test.ts`, agent „do každej izby“ | `soZnackou.okrem` (k16) |
| **J-N2-4** | Voľby veci v príkaze (agent bez AI) | `DlazdicaPrikazu.vec` & `{ volby?: { parameter: Id; id: Id; nazov: string; kratko: string \| null }[] }` (`dlazdicePrikazu`); v `castiDlazdic` (`prikaz.ts:465`) časť veci: slová, ktoré nesedia na názov / tvary veci, musia sedieť na **práve jednu** voľbu niektorého jej parametra (`najsilnejsieZhody` nad názvom a krátkym názvom; desatinná čiarka a bodka rovnako – „3.5“ = „3,5“); `KusyPrikazu` & `{ volby?: Record<Id, Id> }` → `pridajZPrikazu` ich dá do `pridajKusy`. Časť bez názvu veci („3,5 kW do obývačky“): voľba sedí v jedinej veci = tá vec, vo viacerých = nejasné (čipy veci; čip zopakuje príkaz s názvom veci). Nič nesedí = ako dnes (AI). | `klima`, `kazeta`; aj 03 / 04 („pridaj podomietkové umývadlo do kúpeľne“, „stropné svetlo do obývačky“) | M | „3,5 kW do obývačky“, „s čerpadielkom“ pôjde cez AI (0,01 – 0,08 USD a čakanie) | `prikaz.test.ts` (nové frázy, nejasné, nič nesedí = null), existujúce frázy 03 / 04, ktoré dnes idú do AI, prejsť a vypísať zmenu | `kartaCasti` (k16) |
| **J-N2-5** | Nesúlad výkonu s plochou: veta a rozdelenie | Čistá `navrhPodlaMiestnosti(dl, vyskyt, miestnosti, vypocet, konfig): { parameter: Id; zhoda: { kod; nazov; plocha; volba }[]; nesedi: … ; bezRozmeru: … } \| null` (jadro, `kusy.ts`) a akcia `rozdelPodlaMiestnosti(k, konfig, id, vyskyt)`: všetky miestnosti výskytu s rovnakým iným pásmom → zmení voľbu; inak kusy miestností s iným pásmom presunie do výskytov s ich voľbou (zhodný existujúci s rovnakými ostatnými voľbami a trasou, inak nový – kópia parametrov a stavu súčastí, bez vlastných položiek výskytu); „Inde“ ostáva. Jedna dávka. Pohľad (B1): `vetaPodlaPlochy` – texty §2.1 bod 2. | `vykon` | S – M | po zmene rozmeru alebo ťuku na miestnosť z iného pásma by zlý výkon ostal nepovšimnutý | `kusy.test.ts`, `akcie-klimatizacie.test.ts`, `pohlad-klimatizacie.test.ts` | J-N2-2 |
| **J-N2-6** | Tiché vety aj vo veci | žiadny nový typ – `EditorVeci` kreslí `PoznamkyVyskytu` (B1); Správa záložka „Návrhy“ → „Vety v bloku“ aj pri veci (B2) | obe veci | S | drážka, prívod a podhľad by rozpočtárovi nikto nepovedal | RTL `EditorVeci`, `editor17.test.tsx` | `Dlazdica.poznamky` (k16) |
| **J-N2-7** | Spoločný pomocník naplnenia (pre koordinátora) | potreby 17 pre zjednotený pomocník seedu (S2): nové položky `nova(…)` s nákupom aj predajom „príklad“, **ceny „príklad“ existujúcim položkám bez akéhokoľvek záznamu ceny** (nákup aj predaj, `zdroj: 'rucne'`, `POPIS_PRIKLADU`), `doplnVlastnePrirazky` (17 → 0), značka šablóne podľa názvu (iba pridať – vzor `chodba` v 04), `overDefiniciu` so `zdroje`, `doplnMjPoloziek`, `nastavenie_modulu.definicia_id`, riadok `popisDefinicii` | – | S | – | `naplnenie.db.test.ts`, DB test seedu 17 | `naplnDefiniciu04` / `05` (`definicie-seed.ts:549 – 775`) |

**Čo netreba** (overené v kóde): nová operácia, zmena strážcu (`overenie.ts`) a zosúladenia, nový zdroj množstva,
nový typ parametra, zmena `Vyskyt` / `StavSucasti` / `schemy-konfiguratora.ts` (`podlaMiestnosti` a `zParametra` sú iba
v definícii), cena podľa info parametra (konzola – už vie, 04 vypínače), tiché vety (05), „Ešte sa hodí“ (03),
zlúčené riadky a rozpočet po sekciách (04).

---

## 4. Naplnenie dát (S2)

Postup `naplnDefiniciu17` v `definicie-seed.ts` (za 05 v `naplnDefinicie`, tá istá transakcia, audit `system`):
ak má `klimatizacie` akúkoľvek revíziu, nič; `doplnVlastnePrirazky` (výsledok 0 – overené: všetkých 30 cien = round4(nákup
× 1,1)); dohľadanie položiek podľa názvu (aktívne, `trim()`, pri zhode najmenšie id), chýbajúca = hlásenie a riadok bez
ceny; nové položky; ceny „príklad“; značka `spalna`; definícia revízia 1 nad aktívnymi definíciami (`zdroje`);
`doplnMjPoloziek`; `nastavenie_modulu.definicia_id`. Existujúce ceny, položky, názvy, MJ, údaje ani nastavenie modulu
(prirážka 0,1, poradie 17, platby 50 / 50) sa nikdy neprepíšu.

### 4.1 Nové položky s cenou „príklad“ (5)

Sekcia „Klimatizácie – príslušenstvo a materiál“, MJ `ks`, bez vlastnej prirážky (predaj = nákup × 1,1 → riadok
`inherit`), bez údajov.

| Názov | Nákup | Predaj | Zdôvodnenie odhadu |
|---|---|---|---|
| Klimatizácia nástenná 2,5 kW – súprava (vnútorná + vonkajšia jednotka) | 560,0000 | 616,0000 | stredná trieda R32, A++ (Daikin Sensira / Comfora, Mitsubishi Electric MSZ-HR, Samsung AR35 / Wind-Free Comfort) – maloobchod na Slovensku 2025 – 2026 asi 700 – 850 € s DPH, t. j. 570 – 690 € bez DPH; nákup firmy u veľkoobchodu o 5 – 15 % nižšie |
| Klimatizácia nástenná 3,5 kW – súprava (vnútorná + vonkajšia jednotka) | 640,0000 | 704,0000 | tie isté rady 3,5 kW – maloobchod asi 800 – 950 € s DPH |
| Klimatizácia nástenná 5 kW – súprava (vnútorná + vonkajšia jednotka) | 920,0000 | 1 012,0000 | tie isté rady 5 kW – maloobchod asi 1 150 – 1 350 € s DPH |
| Klimatizácia kazetová 3,5 kW – súprava (vnútorná kazeta s panelom + vonkajšia jednotka) | 1 250,0000 | 1 375,0000 | kompaktná 4-cestná kazeta 600 × 600 (Daikin FFA, Mitsubishi SLZ-M, Samsung Wind-Free 4-way mini) s panelom – maloobchod asi 1 600 – 1 900 € s DPH |
| Klimatizácia kazetová 5 kW – súprava (vnútorná kazeta s panelom + vonkajšia jednotka) | 1 550,0000 | 1 705,0000 | tie isté rady 5 kW – maloobchod asi 1 900 – 2 300 € s DPH |

Odhady sú z mojej znalosti trhu (stav do polovice 2026), **neoverené v e-shope** – štítok „príklad“ to hovorí;
zadávateľ ich prepíše svojimi (§8.2).

### 4.2 Položky bez ceny, ktoré dostanú „príklad“ (6)

V kópii ostrej nemajú **žiadny** záznam `katalog_cena` (overené SELECTom) – seed im zapíše cenu (nákup aj predaj,
`zdroj: 'rucne'`, popis `POPIS_PRIKLADU`). Dodávateľ položiek je SECAM (subdodávka montáže).

| Položka (MJ) | Nákup | Predaj | Zdôvodnenie |
|---|---|---|---|
| Montáž vnútornej jednotky (nástenná/kazetová) (ks) | 60,0000 | 66,0000 | balík „montáž klimatizácie do 3 m trasy“ stojí na Slovensku 2026 bežne 250 – 350 € bez DPH; rozpis: vnútorná 60, vonkajšia 60, trasa 12 €/m, kondenzát 15, vákuovanie a uvedenie 50 → pri 3 m 281 €, pri 5 m s žľabom 285 € nákup |
| Montáž vonkajšej jednotky na konzolu / podstavec (ks) | 60,0000 | 66,0000 | to isté |
| Kladenie medeného potrubia, izolácia a spoje (rozvod chladiva) (m) | 12,0000 | 13,2000 | príplatok za meter nad základnú trasu býva 10 – 20 €/m |
| Montáž odvodu kondenzátu (hadica / čerpadielko) (ks) | 15,0000 | 16,5000 | to isté |
| Montáž PVC žľabov a prechodov cez stenu (m) | 8,0000 | 8,8000 | montáž žľabu 5 – 10 €/m |
| tlaková skúška, vákuovanie, uvedenie do prevádzky (ks) | 50,0000 | 55,0000 | to isté |

Štyri práce s cenou z Excelu („cena ako v Elektroinštalácii“ – vykruženie 8,80, prieraz 8,80, cestovné 7,00, suť
60,00) sa nemenia.

### 4.3 Vlastné prirážky, značky, sekcie

- **Vlastná prirážka: žiadna** – všetkých 30 položiek s cenou má `predaj_mj` = nákup × 1,1 presne (skontrolované
  nad výťahom cenníka), prirážka modulu 0,1 (`nastavenie_modulu`). `predajZCennika: true` ostáva (S2) – bez vlastných
  prirážok sa správa ako prirážka modulu.
- **Značka `spalna`** šablóne miestnosti s názvom „Spálňa“ (`trim().toLowerCase() === 'spálňa'`, iba pridať; premenovaná
  šablóna = nič) – vzor `wc` (03) a `chodba` (04). `ZNACKY_MIESTNOSTI` v kóde sa **nemení** (prípravky 01 – 05 bez
  zmeny – ako `chodba`); prípravok 17 (`lib/testy/klimatizacie.ts`) si značku pridá sám. Miestnosti existujúcich zákaziek
  sa nemenia (vzorová 2026-001 má Spálňu iba s `izba`).
- **Sekcie:** súpravy idú do existujúcej sekcie „Klimatizácie – príslušenstvo a materiál“ – bez novej `sablona_sekcie`
  a bez otázky poradia sekcií v starších zákazkách (§8 bod 11).

### 4.4 Čísla pravidiel a ich pôvod

| Číslo | Hodnota | Pôvod | Kde sa mení |
|---|---|---|---|
| dĺžka trasy na jednotku | 5 m | predpoklad (koncept R1; trhové balíky montáže rátajú 3 – 5 m) | zákazka (pole), Správa (predvolená hodnota parametra) |
| pásma výkonu | ≤ 25 m² → 2,5 kW · ≤ 35 m² → 3,5 kW · inak 5 kW (kazeta ≤ 35 → 3,5 · inak 5) | predpoklad (koncept R1; pravidlo asi 100 W/m² pri bežnej výške a izolácii) | Správa |
| výkon bez rozmeru / „Inde“ | 3,5 kW | predpoklad – stredná voľba, skôr viac než menej | Správa (predvolená voľba) |
| žľab má | 2 m | názov položky „Žľab PVC 80x60x2000mm“ | zákazka (pole), Správa, „Uložiť do Správy“ |
| hmoždinky na konzolu | 4 ks | názov položky „(4ks na konzolu)“ | zákazka, Správa |
| spojky žľabu na jednotku | 2 ks | predpoklad: 5 m trasy = 3 žľaby = 2 spoje | zákazka, Správa |
| prieraz na jednotku | 1 ks | predpoklad (prestup obvodovou stenou) | zákazka, Správa |
| koleno, kút, prechod, kryt na jednotku | 1 ks | predpoklad (trasa s jedným ohybom a jedným kútom) | Správa (nová súčasť / počet na kus) |
| silentbloky | 1 bal (4 ks) na jednotku, nie pri podstavci | názov „4ks“ (4 nohy jednotky); podstavec je antivibračný sám | Správa |
| podstavec | 1 bal (2 ks) na jednotku | názov „2ks“ | Správa |
| cestovné | 1 výjazd | predpoklad (cena 7,00 €/ks z Excelu = výjazd) | zákazka (počítadlo), Správa |
| kondenzát | dĺžka = trasa | predpoklad (hadica ide v žľabe s potrubím von) | Správa (iné pravidlo súčasti) |

---

## 5. Ikony (S11)

| Názov | Čo kreslí | Dlaždice / štarty |
|---|---|---|
| `klima` *(nová)* | nástenná jednotka: vodorovný obdĺžnik so zaoblenými rohmi, tenká lamela pri spodnej hrane a pod ňou dve krátke zvlnené čiary prúdu vzduchu | Klimatizácia; štarty „Obývačka a spálňa“, „Jedna do obývačky“ |
| `kazeta` *(nová)* | stropná kazeta zhora: štvorec so zaoblenými rohmi, menší štvorec v strede (mriežka) a štyri krátke čiarky výduchov pri stranách | Kazetová klimatizácia |
| `auto` *(existuje)* | – | Cestovné (ako 04) |
| `sut` *(existuje)* | – | Likvidácia stavebnej sute (ako 04) |
| `domov` *(existuje)* | – | štart „Do každej izby“ |

`vietor` (01 – vzduchotechnika) sa pre klimatizáciu nepoužije – iné meno by zmenilo 01 (poučenie k15).

---

## 6. Testy

### 6.1 Nové

| Test | Čo overí | Vlastník |
|---|---|---|
| `lib/kalkulacia/konfigurator/klimatizacie.test.ts` | zlatá sada §2.4 (každý riadok, súčet na cent, počet riadkov, sekcie), rozpis jednotky po riadkoch, štarty cez `pridajZoStartu` nad prípravkom, „od“ hlavičky, ceny čipov, zlúčené riadky dvoch dlaždíc | definičný balík N2 |
| `lib/testy/klimatizacie.ts` *(prípravok)* | definícia s pevnými id položiek, snímka cien (11 „príklad“), `MIESTNOSTI_VZORU_01` so značkami + `spalna` | definičný balík N2 |
| `generuj.test.ts`, `kusy.test.ts`, `volby.test.ts`, `definicia.test.ts` (doplnky) | J-N2-1 – J-N2-3, J-N2-5 jednotkovo, `overDefiniciu` nových polí, zod round-trip definície | A |
| `lib/konfigurator/dynamicky/akcie-klimatizacie.test.ts` | J-N2-2 na každej ceste kladenia kusov, J-N2-5, Vrátiť = jedna dávka | A |
| `pohlad-klimatizacie.test.ts`, RTL `EditorVeci` | veta „Podľa plochy …“, čip „… zvlášť“, veta riadku na trase, veta žľabu, tiché vety vo veci, pás s plochami | B1 |
| `lib/sprava/definicia/klimatizacie.test.ts`, `editor17.test.tsx` | `zParametra`, pásma s náhľadom nad šablónou, „okrem“, vety pri veci | B2 |
| `prikaz.test.ts`, `prace-veci.test.ts`, `kontext.test.ts`, `skript-klimatizacie.test.ts`, `suvislosti.test.ts` | frázy §2.7, `dalsie` v AI, text pre AI (dĺžka bloku 17, zlaté reťazce 01 – 05 a schéma nástrojov bez zmeny), skript s výkonom podľa návrhu / ručným, pravidlo drážky | B3 |
| DB: `lib/data/jadro/klimatizacie.db.test.ts` | seed dvakrát = ten istý stav; 5 nových položiek; 6 cien „príklad“ iba položkám bez záznamu ceny (položka s cenou ostane); 0 vlastných prirážok; značka `spalna` (aj druhý beh nič nepridá); definícia rev. 1 prejde `overDefiniciu`; štart A nad miestnosťami vzoru = 2 254,35 € (strážca prijme); vzorová zákazka 17 = 0,00 € bez zmeny | definičný balík N2 |
| E2E `e2e/k17-klimatizacie.spec.ts` | §7 fáza C | C |

### 6.2 Existujúce testy, ktorých sa 17 dotýka

| Test | Prečo | Čo s ním |
|---|---|---|
| `lib/ai/moduly.db.test.ts:116` (návrhy cien, „klimatizacie 6 bez zdroja“) | po seede majú 6 položiek katalógu cenu „príklad“ s tým istým predmetom – poradca (`kandidatiCeny`, `lib/ai/ceny.ts:200`) ich nájde | upraviť očakávanie (návrh z katalógu s popisom „Príklad …“) alebo rozhodnúť, že poradca ceny „príklad“ neponúka (zmena `lib/ai/ceny.ts` – mimo N2, §8 bod 14) |
| `lib/data/sprava/cennik.db.test.ts:88, 104` (počet položiek 380) | +5 položiek (a nové položky ďalších skupín) | koordinátor zjednotí jedno číslo |
| `lib/data/sprava/naplnenie.db.test.ts` | výsledok naplnenia, audit | doplniť 17 (A) |
| `lib/ai/suvislosti.test.ts:109` (moduly bez pravidiel vrátane `klimatizacie`) | nové pravidlo `klimatizacia-drazka` | vyňať 17 zo zoznamu (B3) |
| `lib/konfigurator/udaje.test.ts`, `modul.test.ts`, `klient/zostav.test.ts`, `ai/prikaz.test.ts`, `pohlady/*`, `sprievodca/*`, `zlate.test.ts` | berú 17 ako dáta prípravku VZOR (bez definície) | bez zmeny (**neoverené** behom) |
| `e2e/k4-krok1` (poradie dlaždíc), `k4-sprievodca` (17 vypnutý), `k4-zakazky`, `k4-export`, `k9-zakazka-firmy`, `k4-sprava-*` | názov vzorovej zákazky, poradie a zapnutie modulu – nie konfigurátor | bez zmeny (**neoverené** behom) |
| testy starého generického konfigurátora | 17 sa v nich nepoužíva (`GENERICKY = 'rezijne-naklady'`) | bez zmeny (S13) |

---

## 7. Postup stavby pre skupinu N2 (S14)

| Fáza | Čo | Súbory (vlastník) | Veľ. |
|---|---|---|---|
| **A – jadro** | J-N2-1 (typ, zod, `overDefiniciu`, `mnozstvoSucasti` / `vypocetZHlavneho` / `vyrobVyskyt`), J-N2-2 (typ, zod, `kusy.ts`, `volby.ts`, `akcie.ts` – všetky cesty), J-N2-3, J-N2-5 (čistá funkcia + akcia), J-N2-7 (príspevok do spoločného pomocníka seedu) | `lib/kalkulacia/konfigurator/{typy,generuj,kusy,volby}.ts`, `lib/konfigurator/dynamicky/{definicia,akcie}.ts`, **spoločné** `lib/data/jadro/definicie-seed.ts` | M (~450 r. kódu, ~500 r. testov) |
| **B1 – obrazovka** | §2.5: pás s plochami, veta „Podľa plochy …“ s čipom, veta riadku na trase, veta žľabu v `RiadokMaterialu`, `PoznamkyVyskytu` v `EditorVeci`, oznam rozdelenia, dve ikony | `lib/konfigurator/dynamicky/pohlad.ts`, `components/modul/dynamicky/{EditorVeci,RiadokMaterialu,ParameterVolby,KdeAKolko}.tsx`, **spoločné** `components/ui/Icon.tsx` | S – M (~250 r.) |
| **B2 – Správa** | §2.6 body 1 – 4 | `components/sprava/konfiguratory/definicia/{SucastiDlazdice,ParametreDlazdice,Veci,ZakladDlazdice,PanelDlazdice,NavrhyDlazdice}.tsx`, `lib/sprava/definicia/{upravy,texty,nahlad}.ts` | S – M (~300 r.) |
| **B3 – agent, AI, skripty** | J-N2-4, `dalsie` v `pridajZPrikazu` / `pridajVec`, text pre AI (`podlaPlochy`, `okrem` v `kde`), skript (parameter podľa návrhu vynechať), pravidlo `klimatizacia-drazka` | `lib/agent/{prikaz,zo-zakazky,texty}.ts`, `lib/konfigurator/dynamicky/prace.ts`, **spoločné** `lib/ai/kontext.ts`, `lib/ai/suvislosti.ts` | M (~350 r.) |
| **B – definičný balík N2** | definícia, nové položky, ceny „príklad“, štarty, odporúčanie, frázy; prípravok; zlatá sada; DB test seedu; `naplnDefiniciu17` + riadok `popisDefinicii` | `lib/data/jadro/definicie/klimatizacie.ts` *(nový)*, `lib/testy/klimatizacie.ts` *(nový)*, `lib/kalkulacia/konfigurator/klimatizacie.test.ts` *(nový)*, `lib/data/jadro/klimatizacie.db.test.ts` *(nový)*; zápis do **spoločných** `definicie-seed.ts`, `naplnenie-spravy.ts` (pridelí koordinátor) | M (~450 r. definície, ~350 r. testov) |
| **C – záver** | E2E pri 1 440 / 1 024 / 390: nová zákazka so 7 miestnosťami vzoru (zo šablón – so `spalna`) → štart „Obývačka a spálňa“ (2 254,35 € / 22) → Vrátiť → ťuk na Klimatizáciu (Obývačka, 2,5 kW) → „Do každej izby · 3“ → výkon 3,5 kW a veta + čip „Zmeniť na do 2,5 kW“ → trasa 8 → drážka (tichá veta) → čerpadielko → vypnúť Jednotku a späť → „[2] m žľab“ na 2,5 → „+ ďalšiu“ → kazetová do Obývačky → Na záver „Pridať oboje“ → rozmer Obývačky 7 × 6 a čip „Obývačka zvlášť · do 5 kW“ → Ponuka (PDF, XLSX, „príklad“) → agent „pridaj klimu do každej izby“, „pridaj klimatizáciu 3,5 kW do obývačky“ → skript a jeho spustenie v zákazke s inými plochami; zákazka bez miestností; Čitateľ; axe 1 440 / 390 svetlý aj tmavý; vzorová zákazka 0,00 € | `e2e/k17-klimatizacie.spec.ts`, `docs/ODCHYLKY.md`, tento dokument §9 | S – M |

Pravidlá súbežnosti ako k16: `akcie.ts`, `volby.ts`, `generuj.ts`, `kusy.ts` mení iba A; `pohlad.ts` a `components/ui`
iba B1. Šev agent ↔ obrazovka: agent aj čip volajú tie isté funkcie jadra (`pridajKusy`, `rozdelPodlaMiestnosti`).

**Ak stavba narastie – poradie odkladania:** (1) J-N2-4 voľby veci v príkaze (pôjde cez AI), (2) J-N2-5 veta a čip
nesúladu (ostane návrh pri vložení), (3) pravidlo súvislostí drážky, (4) kazetová klimatizácia ako `skryta` dlaždica
(zapne ju Admin). **Nikdy:** J-N2-1, J-N2-2, J-N2-3, presnosť na cent, Vrátiť jedným krokom.

---

## 8. Rozpory a otvorené otázky

### 8.1 Rozpory s konceptom a rozhodnutia (moje odporúčanie platí, ak sa nerozhodne inak)

| # | Koncept | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R1 „vec v miestnosti – kusy po miestnostiach, alebo výskyty s miestnosťou“ | `kusyVMiestnostiach` (03) už má všetko: čipy miestností, „Inde“, zaniknuté miestnosti, zlúčené riadky, agent, AI, skripty podľa značiek; „výskyt = jedna miestnosť“ by potreboval nový režim akcií, agenta, AI aj skriptov | **kusy po miestnostiach** – výskyt = rovnaké nastavenie (výkon, trasa, vedenie …) pre jednu alebo viac miestností; iná trasa alebo výkon = ďalší výskyt (J-N2-2 to pri výkone spraví sám). Trasa je „na jednotku“ – pre rozpočet rozhoduje súčet metrov, priemer stačí | kusy po miestnostiach |
| 2 | R1 typ „nástenná / kazetová / parapetná – zváž“ | cena súpravy závisí od typu aj výkonu – jedna cenová mapa je nad jedným parametrom; typ ako parameter by potreboval podmienky cez dva parametre, opravu cien čipov (`cenyVolieb` berie prvú súčasť) a pre kazetu 2,5 kW položku, ktorú cenník nemá | **dve dlaždice**: Klimatizácia (nástenná) a Kazetová klimatizácia – čisté predvolené voľby (kazeta nad podhľadom), jednoduché podmienky. **Parapetná nie** – zriedkavá, cenník pre ňu nič nemá; pokryje ju vypnutá Jednotka + „+ Vlastná položka“ | dve dlaždice, bez parapetnej |
| 3 | R1 výkon „návrh podľa plochy … ak to jadro nevie, navrhni najmenšiu schopnosť“ | jadro to nevie | J-N2-2: **návrh pri vložení kusov** (nie živý – živý by vyžadoval miestnosti v `hodnotyVyskytu`, ktoré volajú desiatky miest) + J-N2-5 veta a čip pri nesúlade | J-N2-2 + J-N2-5 |
| 4 | R1 multisplit „ak by to zložilo jadro, odlož“ | jadro by nezložil (dve dlaždice: vonkajšia multisplit s počtom výstupov a vnútorná jednotka k multisplitu + odporúčanie), ale cenník ani Excel nemajú nič, pribudlo by ~6 položiek „príklad“ a kontrola „vnútorných ≤ výstupov“ (nová súvislosť) | **odložiť** do kola po odpovedi zadávateľa (§8.2 bod 6); dovtedy vypnutá Jednotka + „+ Vlastná položka“ | bez multisplitu |
| 5 | R4 kontrola prívodu v 04 | 04 prívod nevyjadrí (§2.8) | teraz tichá veta; neskôr revízia 04 + prepojenie nad vecami (S – M) | tichá veta |
| 6 | R3 kroky | všetko, čo sa týka jednotky, je na jednotke (trasa, kondenzát, vedenie sú na výskyte) – druhý krok „Trasa a kondenzát“ by rozpočtára posielal späť k tej istej jednotke | **dva kroky: Jednotky · Na záver** | dva kroky |
| 7 | R2 cestovné a suť „na zákazku (odporúčanie)“ | 04 dáva suť do štartu „Kompletná“ | v štartoch (s `ak` – iba keď štart pridal klimatizáciu) **aj** odporúčanie v kroku Na záver | obe |
| 8 | R2 tvarovky „návrh, upraviteľné“ | – | zapnuté: koleno 1, kút 1, prechod 1, kryt 1, spojka 2 na jednotku; roh a vertikálne uhly v „Ešte sa hodí“; spojka s poľom „[2] ks na kus“ | podľa tabuľky §2.2 |
| 9 | R5 štart „Spálňa a obývačka“ | spálňu nevie nič vybrať – šablóna „Spálňa“ má iba `izba` (ako Detská izba) | **nová značka `spalna`** šablóne (seed, iba pridať); v starších zákazkách (aj vzorovej) dá štart iba obývačku a ďalší kus ide do prvej izby | značka `spalna` |
| 10 | R2 silentbloky „1 bal“, hmoždinky „4 ks na nástennú konzolu“ | podstavec je antivibračný, hmoždinky sú v názve „pre nástenné konzoly“ | silentbloky pri stene, strope, streche (nie pri podstavci); hmoždinky iba pri stene; stropná konzola bez hmoždiniek (otázka §8.2 bod 8) | tak |
| 11 | sekcia súprav | nová sekcia by sa v starších zákazkách založila na konci (za montážou – `zosuladenie.ts:204`), poradie v nových **neoverené** | súpravy v **existujúcej** sekcii „… príslušenstvo a materiál“ (riadok súpravy je v nej prvý) | existujúca sekcia |
| 12 | R1 súpravy s „realistickými cenami“ | – | 5 položiek bez údajov výrobcu (príklad nie je konkrétny výrobok); `udajeDoRiadku` netreba | bez údajov |
| 13 | R6 „3,5 kW do obývačky“ | pravidlo bez AI voľby veci nepozná | J-N2-4 (B3, M) – všeobecné, pomôže aj 03 / 04 | stavať, prvé na odloženie |
| 14 | S2 ceny „príklad“ prácam bez ceny | poradca cien (AI) ich ponúkne aj pre 6 prázdnych položiek vzorovej zákazky (test §6.2) | prijať (poradca povie „Príklad … – overte“) a upraviť test; ak koordinátor nechce, poradca má ceny s popisom `POPIS_PRIKLADU` vynechať – rozhodnutie pre všetky skupiny | upraviť test |
| 15 | kondenzát „× dĺžka“ | – | dĺžka hadice = trasa (jedno číslo); iná dĺžka = iné pravidlo v Správe | trasa |

### 8.2 Otázky pre zadávateľa (čo sa z dát nedá zistiť)

1. **Dodávate klimatizačné jednotky vy, alebo ich kupuje klient?** Ak klient – Admin v Správe vypne súčasť Jednotka
   (ostane v „Ešte sa hodí“). Akú značku a triedu bežne montujete (ceny „príklad“ §4.1)?
2. **Ceny šiestich montážnych prác** (SECAM) – Excel ich mal prázdne; seed dá príklad §4.2.
3. **Ako zvyčajne vediete potrubie pri rekonštrukcii – v žľabe alebo v drážke?** (predvolené je v žľabe – všetky
   náklady sú v tomto module; drážkovanie sa ráta v 04 / 01).
4. **Prepojovací kábel medzi vnútornou a vonkajšou jednotkou** (napr. H07RN-F 4G1,5 × trasa) v cenníku nie je – ráta
   sa v „Kladení potrubia“, v Elektroinštalácii, alebo ho treba doplniť?
5. **Elektrický prívod ku klimatizácii** – zásuvka pri jednotke, alebo samostatný okruh s ističom? (rozhodne, či má
   04 dostať vec „Prívod pre klimatizáciu“ – §2.8).
6. **Multisplit** – montujete ho? Ak áno, aké vonkajšie jednotky (2 / 3 / 4 výstupy)?
7. **Tvarovky žľabu na jednotku** – zvyčajne 1 koleno, 1 kút, 2 spojky? Pravé / ľavé vertikálne uhly a vonkajší roh
   kedy?
8. **Stropná konzola Rodigas MC700** – kotvíte ju hmoždinkami z cenníka (sú „pre nástenné konzoly“)?
9. **Cestovné** – koľko výjazdov zvyčajne (predvolený 1)?
10. **Pásma výkonu** (do 25 / 35 m²) a **trasa 5 m** – sedia s vašou praxou?

### 8.3 Pre koordinátora

- J-N2-2 a J-N2-3 sú všeobecné – môžu ich chcieť aj iné skupiny (radiátor podľa plochy, svietidlá „izby bez …“); zod a
  názvy zjednotiť vo fáze A.
- J-N2-7 – 17 potrebuje „príklad“ pre **existujúce** položky bez ceny (02 to vie – `CENY_PRIKLADU_02`, 03 – 05 iba
  pre nové); pomocník musí mať oboje.
- Spoločné súbory: `definicie-seed.ts`, `naplnenie-spravy.ts`, `Icon.tsx`, `lib/ai/kontext.ts`, `lib/ai/suvislosti.ts`,
  `typy.ts`, `definicia.ts`, `akcie.ts`, `pohlad.ts`.

### 8.4 Neoverené

Behom nič (testy, build ani aplikácia nebežali). Overené čítaním: neuplatnená súčasť sa v bloku ani v „Ešte sa hodí“
neukáže (`skupinaPohladu`, `pohlad.ts:1124`); počet na karte štartu je zo zlúčených riadkov (`odhad.ts:69`); „2 bal“
(formát 04 / 05); nová sekcia sa v starších zákazkách pridá na koniec (`sekcia.pridaj` bez `za`). **Neoverené:** poradie
sekcií v novej zákazke; presné texty `kratkyPopis` pri neutrálnych voľbách a čísle (riadok výskytu „Obývačka, Spálňa ·
2,5 kW“ je odhad); správanie existujúcich DB a E2E testov z §6.2 po seede; ceny súprav na trhu (§4.1 – odhad bez
overenia v e-shope); obsah ostrej databázy (čítal som iba kópiu).

---

## § Odchýlky pri stavbe – D2

Stavba kola k17, definičný balík D2 (vetva `k17-d2`). Zlatá sada vyšla **na cent presne podľa `sumy.mjs`** vo všetkých
stavoch §2.4 (štarty 2 254,35 / 3 353,27 / 1 172,62 € · 22 riadkov, rozpis jednotky 1 098,92 € · 20, T1 2 303,08 · 27,
T2 2 926,24 · 24, T3 3 758,40 · 25, Z0 1 186,92 · 20, kazetová 1 745,76 · 13, sekcie materiál / práce) – v testoch aj
nad cenníkom a šablónami miestností testovacej DB po naplnení.

| # | Návrh | Stavba | Prečo |
|---|---|---|---|
| 1 | §4 `naplnDefiniciu17` v `definicie-seed.ts` (J-N2-7) | riadok registra `lib/data/jadro/naplnenie/klimatizacie.ts` nad spoločným pomocníkom A2 (nové súpravy, `priklady` 6 prácam, `znackySablon: { Spálňa: ['spalna'] }`); definícia `lib/data/jadro/definicie/klimatizacie.ts` nad `OdkazyNaplnenia` | rozhodnutie koordinátora K5 |
| 2 | J-N2-2 `podlaMiestnosti` pri parametri | `podlaPlochy` (meno A1 – U7) | `Prepojenie.podlaMiestnosti` je iné pole |
| 3 | §5 ikona `kazeta` pri Kazetovej klimatizácii | `klima` | `K17/ik/IKONY.md` – jedna ikona pre ten istý predmet |
| 4 | §2.2 tiché vety „vždy“ cez podmienku `vykon je [všetky voľby]` | veta bez `ak` (U15 – `ak` je voliteľné) | jednoduchšie, rovnaký výsledok |
| 5 | §2.2 kazetová – vedenie `zlab` bez textu | `zlab` „V žľabe na stene“ s krátkym textom „v žľabe“ (nie neutrálna) | pri kazetovej je predvolené „Nad podhľadom“ – žľab sa musí v riadku výskytu povedať |
| 6 | §2.2 31 / 29 súčastí | rovnako (31 / 29) – zod jadra dovoľoval 20 súčastí na dlaždicu; A1 limit zvýšil na 40 (hlásenie D2 č. 3, pokyn koordinátora) | návrh limit nepoznal |
| 7 | §6.1 testy | `lib/kalkulacia/konfigurator/klimatizacie.test.ts` (zlatá sada, rozpis, typické zostavenia, hraničné prípady), `lib/data/jadro/definicie/klimatizacie.test.ts` (overenie aj so zdrojmi 01 – 05, zod, tvar, štarty nad šablónami firmy, riadok registra), `snimka-17.test.ts` (odtlačky výstupu), `lib/data/sprava/definicie-klimatizacie.db.test.ts` (naplnenie, ceny „príklad“ iba bez ceny, značka šablóny, štarty nad šablónami z DB, vzor 0,00 € / 36 položiek bez zmeny, druhé naplnenie bez zmeny); prípravok `lib/testy/klimatizacie.ts` | `akcie-klimatizacie.test.ts` (každá cesta kladenia kusov) a `pohlad-klimatizacie.test.ts` sú vrstvy A1 / B-obr |

Existujúci test mimo územia: `lib/data/sprava/miestnosti.db.test.ts` – zoznam značiek šablón má po naplnení aj `spalna`
(K3). `lib/ai/moduly.db.test.ts` („klimatizacie 6 bez zdroja“, §6.2) netreba meniť – nad databázou bez naplnenia
registra; v zákazke po naplnení poradca ponúkne ceny „príklad“ šiestim prácam vzoru (K4, overené v prechode očami).

Kontrola Excelu sa neaplikuje (§2.4 – hárok nemá množstvá ani ceny prác); DB test overuje, že vzorová zákazka ostáva
0,00 € s 36 pôvodnými položkami.

## § Stav po kole k17

Postavené a zlúčené v kole k17 (28. 11. 2026) – definícia, naplnenie, obrazovka, Správa a agent podľa tohto návrhu
s odchýlkami vyššie a v `docs/KOLO-K17.md`; zhrnutie kola, čo je odložené (K9) a merania: `docs/ODCHYLKY.md` „Kolo k17“.

## § Kolo k22 – kontrola prívodu a podhľadu, kam kus išiel

Nálezy B5 a B6 štvrtého prechodu očami (`docs/KOLO-K22.md` §4, R6, odchýlky B4 a §5 Fáza C). Definícia
`lib/data/jadro/definicie/klimatizacie.ts` sa **nemení** (je v ostrej DB ako revízia 1) – opravy sú v kóde, ktorý skladá
vety a kontroly. Výstup 17 (snímka `snimka-17.test.ts`) bez zmeny.

**Tiché vety s „Otvoriť“:** veta bloku, ktorá menuje iný konfigurátor zákazky (katalógový názov s veľkým písmenom za
„v / vo“ – `konfiguratoryVTexte` v `lib/konfigurator/dynamicky/poznamky.ts`), má odkaz „Otvoriť konfigurátor
Elektroinštalácia“ / „Otvoriť Stavbu – práca“; veta o drážke oba. Odkaz z definície (garniža v 16) ostáva „Otvoriť“.

**Kontrola prívodu a podhľadu** (`suvislostiPoznamok` v `lib/konfigurator/dynamicky/suvislosti.ts`, súčasť
`suvislostiModulu` – panel Agent → Kontrola súvislostí aj Kontrola pred odoslaním, jeden bod s kľúčom
`poznamka:<potreba>:<cieľ>`, aj v čísle na tlačidle Agent; do `PRAVIDLA` sa nepridalo nič, bod sa nezdvojí):
- či a kde sa kontroluje, rozhodne veta definície – musí platiť pre výskyt (`ak`, `kym`) a menovať iný konfigurátor;
  čo hľadať, povie slovník `POTREBY_POZNAMOK` v `lib/ai/suvislosti.ts` (prívod; podhľad = sadrokartónový strop);
- **prívod** – „V miestnostiach Obývačka a Spálňa je klimatizácia, ale v konfigurátore Elektroinštalácia sa elektrický
  prívod neráta.“ Mlčí, keď v zapnutej Elektroinštalácii je položka, ktorá menuje vec dlaždice (klimatizácia, kazetová)
  a slovo prívodu: prívod, kábel, istič, okruh, zapojenie, pripojenie, **fáza C:** aj napojenie, vývod, zásuvka,
  elektro… – 04 nemá dlaždicu prívodu ku klimatizácii, rozpočtár ho dáva vlastnou položkou („Zásuvka pre
  klimatizáciu“, „Vývod pre klimatizáciu“; overené v prehliadači – bod zmizne v paneli aj v Kontrole). Všeobecný
  „Kábel CYKY 3x2,5“, zásuvka v mriežke 04 či trojfázový prívod k doske bez mena veci kontrolu neumlčia (nedá sa
  povedať, že sú pre klimatizáciu);
- **podhľad** – pri kazetovej: „V miestnosti Obývačka je kazetová klimatizácia, ale v Stavbe – práca sa podhľad
  neráta.“ s odkazom na krok Sadrokartónového stropu; mlčí pri dlaždici Sadrokartónový strop (aj v inej miestnosti –
  kontrola je za celý konfigurátor) alebo pôvodnej položke „SDK podhľad“;
- cieľ vypnutý: „… konfigurátor Elektroinštalácia je v tejto zákazke vypnutý.“; cieľ s pôvodnými položkami: „… –
  v Stavbe – práca sú pôvodné položky, skontrolujte tam, či je medzi nimi: podhľad.“; klimatizácia aj kazetová bez
  prívodu = jedna súvislosť s oboma vecami.

**Kam kus išiel (B5):** klik na Kazetovú klimatizáciu, ktorej prvý kus ide do Obývačky vedľa nástennej: oznam „Pridané:
Kazetová klimatizácia, do miestnosti Obývačka – Obývačka už má klimatizáciu“ s Vrátiť (`kamPridane`, `dovetokKam`
v `lib/konfigurator/dynamicky/kam.ts`; „rovnaký druh“ = to isté podstatné meno v `tvary`). Agent „pridaj kazetovú
klimatizáciu“ to od fázy C povie rovnako („Obývačka už má klimatizáciu.“ – `vetaKamAgenta`). Miesto, kam kus ide, sa
nemení.
