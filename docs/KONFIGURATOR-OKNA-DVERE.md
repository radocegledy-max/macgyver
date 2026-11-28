# Dynamické konfigurátory 07 „Okná“ a 11 „Dvere“ – návrh stavby (kolo k17, skupina N3)

Stav k 28. 11. 2026. Zadanie: `…/podklady/k17/SPOLOCNE-NAVRH.md` (S1 – S14, záväzné) a `…/podklady/k17/NAVRH-N3.md`
(koncept koordinátora R1 – R5). Kód som čítal vo vetve `k17-n3` (= `main` a4cc3a3, konfigurátory 01 – 05 postavené).
Dáta: cenník a vzorová zákazka zo súborov koordinátora (`cennik-06-18.txt`, `vzorova-zakazka-06-18.txt`), ďalšie iba
SELECT nad kópiou `macguyver_stavba_test` cez `q.sh` (ceny v `katalog_cena`, `nastavenie_modulu`, šablóny miestností,
miestnosti a riadky vzorovej zákazky 2026-001, aktívna revízia 01, zostavy) a Excel `docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx`
(hárky Okná a Dvere, vzorce aj hodnoty – `…/podklady/k17/n3/excel.py`). Nič som nespúšťal okrem vlastných skriptov
v `…/podklady/k17/n3/`: **`sumy.mjs`** (kontrolné sumy na cent, vlastná desatinná aritmetika nad BigInt, pravidlá enginu
prepísané z `lib/kalkulacia/polozka.ts` a `lib/kalkulacia/konfigurator/ceny.ts`) a `tokeny.mjs` (dĺžka textu pre AI).
Čo je označené **neoverené**, som v kóde nedohľadal alebo by to treba vyskúšať behom.

Skratky: **vec** = dlaždica so zdrojom `kusyVMiestnostiach` (vzor 03 – WC, radiátor); **súprava** = dlaždica bez hlavného
riadku so zdrojom `vypinac` (vzor 03 Rozvody, 04 Nový rozvádzač); **MAT** = časť názvu `{ material: true }`, **M** =
`{ miestnosti: true }`; **‹názov›** = UUID položky cenníka s týmto názvom (seed ju dohľadá ako 03 – 05, pri zhode
najmenšie id); `own` / `inherit` / `list` = režim generovaného riadku. Čísla v € sú bez DPH.

---

## 1. Zhrnutie

**Čo sa stavia**

- **07 Okná** (`okna`, prirážka modulu 0) – dva kroky. *Okná:* jedna vec **Okno** s typom ako čipy s cenou (3-dielne
  z cenníka firmy; 2-krídlové, 1-krídlové, balkónové dvere – nové „príklad“; „+ iné okno“ s cenou), kusy po miestnostiach
  a návrh **„Podľa okien v miestnostiach · 4“** z počtu okien miestností (existujúci `navrhMnozstva` `velicina: 'okna'`).
  Vnútorný parapet je vypnutá súčasť („Ešte sa hodí“). *Montáž:* súprava **Montáž a demontáž** s voľbou „Za každé okno“
  (nová položka, počet = okná zákazky – `kusyDlazdic`) alebo „Jednou sumou za zákazku“ (set firmy 277,01 €) – presne vzor
  03 Rozvody („Paušálom za byt / Podľa počtu pripojení“). Cena za m² a rozmer okna sa nezadávajú (§2.1, §9 bod 1).
- **11 Dvere** (`dvere`, prirážka modulu 0,25) – tri kroky. *Vstupné dvere:* súprava **Vstupné bezpečnostné dvere** (dvere
  DPB 2, oceľová zárubňa, bezpečnostná kľučka, vložka, prah – riadky s prepínačom). *Interiérové dvere:* dve veci –
  **Otočné dvere** (krídlo + obložková zárubňa + kľučka) s návrhom **„Do každej izby, kuchyne, kúpeľne a WC · 6“** (značka
  `izba` – to isté pravidlo ako 01 „Interiérové dvere“) a **Posuvné dvere do púzdra** (púzdro Aktive + krídlo KLASIK +
  mušľa; obložková zárubňa ako „Ešte sa hodí“). *Na záver:* **Doprava**.
- Obe definície: `predajZCennika`, `prepisPodlaPolozky`, `udajeDoRiadku` (výrobca, rozmer, kód z cenníka do ponuky ako 05);
  sekcia riadku = sekcia položky cenníka (členenie Excelu). Rýchle štarty: 07 „Všetky okná bytu“, „Okná v izbách“; 11
  „Celý byt“, „Iba interiérové dvere“, „Iba vstupné dvere“. Odporúčania z 01 (`Odporucanie.zKonfiguratora` – existuje):
  osadenie dverí, púzdro, demontáž parapetov / špalety → „Pridať …“.
- **Kontrola Excelu sedí na cent** (`sumy.mjs`): Okná 2 078,69 € (2 riadky), Dvere 2 739,80 € (12 riadkov namiesto 14 –
  dvoje otočné dvere s rovnakým nastavením sú jeden riadok × 2).
- **Naplnenie:** 6 nových položiek „príklad“ (5 v Oknách, 1 v Dverách), vlastná prirážka 1 položke firmy v Oknách (+ 4 nové
  okná a parapet s maržou 14 %) a 7 položkám Dverí (spoločný pomocník `doplnVlastnePrirazky` z 04 / 05, nie kópia), žiadna
  položka bez ceny, **žiadna migrácia**.
- **Jadro – 8 malých schopností** (§4), väčšina S: návrh „do miestností s dverami“ (J-N3-1), **zhoda počtov s iným
  konfigurátorom** (J-N3-2, M – „Interiérové dvere – tu 6, v Stavbe – práca 3.“), frázy rýchleho štartu pre agenta
  (J-N3-3), slová návrhu pre agenta (J-N3-4), cena vypnutej súpravy „138,51 € za okno“ (J-N3-5), voľba typu veci
  v príkaze „pridaj 2-krídlové okno do kuchyne“ (J-N3-6), skript „návrh vo výbere“ (J-N3-7), pomocník seedu nových položiek
  (J-N3-8). **Bez nich sa dá stavať** – každá má v §4 napísané, čo sa stratí; povinná pre meradlo nie je žiadna, najväčší
  prínos má J-N3-2.

**Čo sa nestavia:** cena okna za m² a rozmer okna, šírka a orientácia dverí (§9 bod 4), karty volieb (05) pre dvere,
mriežka miestnosti × typy (04), živá väzba na 01, súvislosť v paneli 01 (opačný smer – ako odložené v 05), prevod pôvodných
položiek vzoru na voľby.

**Najväčšie riziká**

1. **Pol cent pri `own` s prirážkou na 10 miest** – obložková zárubňa 195,10 € je v engine 195,0999999980 €. Štart „Iba
   interiérové dvere“ (6 dverí) je presne 1 844,625 € → **engine 1 844,62 €** (Excel by ukázal 1 844,63 €); tlačidlo
   odporúčania „Pridať dvere podľa miestností“ 1 826,62 € (presne 1 826,625). Druhý skutočný prípad po 05 (§3.4, §9 bod 8).
2. **Text pre AI agenta rastie so všetkými zapnutými dynamickými konfigurátormi** – `lib/ai/agent.ts:78` dáva do
   cachovanej predpony bloky **všetkých zapnutých** dynamických modulov zákazky (poradca iba otvorený). 07 a 11 pridajú
   ~0,3 tis. tokenov každý; s 13 novými konfigurátormi v zákazke so všetkými modulmi zapnutými to môže byť niekoľko tisíc
   tokenov – rozhodnutie pre koordinátora naprieč skupinami (§2.7, §9 bod 10).
3. **Testy, ktoré počítajú položky cenníka Okien a Dverí**: `lib/data/sprava/cennik.db.test.ts:229 – 262` (sekcie Dverí,
   počet 12 → 13, predaj zárubne pri prirážke 0,25 → vlastná), `lib/data/sprava/import.db.test.ts:79, 86` (export Dverí
   11 → 12 riadkov), `e2e/k4-sprava-cennik.spec.ts:80 – 95` („07 Okná (2)“ → (7), „plastove“ 1 → 4) po seede padnú (§7.2).
4. **Súvislosť k12 „Dvere nemajú zárubňu alebo púzdro“** by pri samých posuvných dverách hlásila chybu – riadok púzdra
   „Aktive Standard s prípravou na DTDL dvere do SDK priečky“ slovo „púzdro“ nemá. Riešené dátami: názov riadku
   „Stavebné púzdro ‹položka› – ‹miestnosti›“ (§3.2, §3.8).
5. **Výklad firemných položiek z jedného bytu** – „Montáž a demontáž“ je set na 2 okná (nie „1 set na 1 okno“ ako v koncepte),
   „Kovanie – PR - Mušľa WC“ je podľa môjho výkladu kovanie posuvných dverí so zámkom WC a vzor má pri posuvných dverách
   obložkovú zárubňu, hoci púzdro je „bezobložkové“ – riešené tak, aby sa Excel dal zopakovať a nič nebolo predoznačené
   navyše; otázky pre zadávateľa §9.1.

---

## 2. Konfigurátor 07 Okná

### 2.1 Ako to vidí rozpočtár (S12)

Obrazovka `KonfiguratorModulu` → `SkladanieDynamicke` (rovnaký rám ako 03): hlavička „07 Okná“, Vrátiť (Ctrl Z), ⋯.

**Prázdny konfigurátor (zákazka so 7 miestnosťami vzoru):**
- pás **„Miestnosti zákazky · 7 miestností · 4 s oknom“** so štítkami (ikona okna pri Obývačke, Kuchyni, Spálni, Detskej
  izbe) a odkazom **„Upraviť miestnosti“** (krok 2 – editor miestností má počet okien) – `PasMiestnosti` (`okna: true`
  sa zapne sám, lebo návrh dlaždice je `velicina: 'okna'` – `pasMiestnosti`, `pohlad.ts:1276`);
- **„Začnite jedným klikom“** – dve karty: **„Všetky okná bytu · 3 položky · 3 233 €“** a **„Okná v izbách · 3 položky
  · 2 502 €“**; v zákazke bez okien stíšené s vetou „Zákazka nemá miestnosť s oknom.“ / „Zákazka nemá izbu s oknom.“;
- kroky **„Okná“** a **„Montáž“** so sumou; otázka kroku 1 **„Ktoré okná sa vymenia?“**;
- ak je v Stavbe – práca zapnutá demontáž parapetov alebo úprava špaliet: odporúčanie **„V Stavbe – práca sa demontujú
  parapety alebo upravujú špalety – okná sa pri tom zvyčajne menia.“** s tlačidlom **„Pridať okná podľa miestností ·
  2 925,24 €“** (4 × 2-krídlové + montáž za každé okno);
- dlaždica **Okno** (vypnutá): „od 376,20 € za kus“ a „+“ (`DlazdicaVeci`, `cenaZaKus` – najlacnejšia kombinácia volieb).

**Ťuknutie na Okno:** pridá 1 kus do prvej miestnosti s oknom (Obývačka) s predvoleným typom 2-krídlové, rozbalí editor:
- riadok výskytu **„Obývačka · 2-krídlové · 1 ks · 592,80 €“** (✕ iba pri viacerých výskytoch);
- **„Kde a koľko“** – čipy miestností „Obývačka · 1“ (stlačený), „Kuchyňa“, „Spálňa“, „Detská izba“, „Kúpeľňa“, „WC“,
  „Chodba“ a čiarkovaný „Inde“; veta „Ťuknutím na miestnosť pridáte jeden kus.“; pri stlačenom čipe „−“; návrh
  **„Podľa okien v miestnostiach · 4“** (+, po splnení ✓) – pridá kus tam, kde ešte okno nie je (`rozmiestniPodlaNavrhu`);
- **„Typ okna“** – čipy s cenou za kus: „3-dielne 900,84 €“, „2-krídlové 592,80 €“ ✓, „1-krídlové 376,20 €“,
  „Balkónové dvere 547,20 €“ a posledný „+ iné okno“ (formulár názov + cena za kus; Enter pridá, Esc zruší);
- **„Z čoho sa to skladá“** – prepínač, ľudský názov „Okno“, pod ním položka „Plastové okno 2-krídlové – 6 komorové
  s trojsklom“ a tichý druhý riadok údajov („6-komorový profil, trojsklo, vrátane vonkajšieho parapetu, cca 1500 × 1500
  mm“), „1 × [592,80] € / ks“ so štítkom **príklad**, suma; Admin „Uložiť do Správy“ pri zmenenej cene;
- **„Ešte sa hodí“** – čip „Vnútorný parapet“ (pri balkónových dverách sa neukáže) a „+ Vlastná položka“;
- päta „Spolu za 1 ks · 592,80 € za kus“; pod dlaždicou **„+ Pridať ďalší typ okna“** (nový výskyt: prvý kus do miestnosti
  s oknom, kde okno ešte nie je, inak do ďalšej miestnosti).

**Krok 2 „Montáž“ – „Ako sa ráta montáž a demontáž?“:**
- odporúčanie **„K novým oknám patrí montáž a demontáž starých okien.“** – „Pridať · 554,04 €“ (iba keď je okno a montáž
  nie);
- dlaždica **Montáž a demontáž** (vypnutá): **„138,51 € za okno“** (J-N3-5; bez nej dnešné „od 277,01 €“); zapnutá:
  voľba **„Ako sa ráta: Za každé okno · Jednou sumou za zákazku“**, pri „Za každé okno“ veta **„4 okná – podľa toho, čo
  ste vybrali.“** s rozpisom „Okno 4“ (`vetaOdvodenehoPoctu`, `pohlad.ts:1429` – krok okien je pred montážou, takže bez
  „v ďalších krokoch“) a riadok „Montáž a demontáž okna – 4 × [138,51] € / ks príklad · 554,04 €“; pri „Jednou sumou“
  riadok „Montáž a demontáž – 1 set × [277,01] €“ (cenu za celú zákazku rozpočtár prepíše podľa ponuky dodávateľa);
- „+ Vlastná položka“ (žalúzie, sieťky, …).

**Rozpočet naživo** (po krokoch, ako 03): „Okná“ – „Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm – Obývačka ·
1 ks × 900,84 €“, „Plastové okno 2-krídlové – 6 komorové s trojsklom – Kuchyňa, Spálňa, Detská izba · 3 ks × 592,80 €“;
„Montáž“ – „Montáž a demontáž okna · 4 ks × 138,51 €“; spolu **3 233,28 €** (štart A). ✕ pri riadku okna vypne súčasť
(ako 03 – UKS bod 11 kola k14), Vrátiť v oznáme.

**Vety a texty (presne):** otázky krokov vyššie; `texty` definície ako 03 (`vsetkyMiestnosti: 'celý byt'`, `vlastneMnozstvo`,
`bezMiestnosti`, `vlastnaPraca: 'Vlastná položka'`, `inde: 'Inde'`); `opakovanie.pridatText: 'ďalší typ okna'`;
`vlastna.text: 'iné okno'`; čip „Ešte sa hodí“ `cip: 'Vnútorný parapet'`.

**Šírky.** 1 440: dlaždice v dvoch stĺpcoch, zapnutá vec cez celý riadok, rozpočet vpravo; 1 024: to isté v užšom obsahu,
rozpočet v dialógu; 390: jeden stĺpec, čipy „Kde“ a typy sa zalamujú, ciele ≥ 44 px, rozpočet v hárku spodnej lišty
(všetko existujúce správanie 03 – nič nové).

### 2.2 Definícia (tabuľka)

Sekcia všetkých riadkov **„Materiál a montáž“** (obe položky firmy aj nové sú v nej). Ceny = predaj / MJ podľa enginu.

| Krok · dlaždica (ikona) | Zdroj · miesta | Parametre a voľby | Súčasti → riadky (kľúč · pravidlo) | Položka cenníka · predaj / MJ · režim |
|---|---|---|---|---|
| `okna` „Okná“ – „Ktoré okná sa vymenia?“ · **`okno`** Okno (`okno`), vec bez hlavného riadku, `znacky: ['okno']`, `tvary: ['okno','okná','okien']`, opakovanie „ďalší typ okna“ | `kusyVMiestnostiach`, `predvolene: [{ okno: true }, { kazda: true }]`; `navrhMnozstva: { text: 'Podľa okien v miestnostiach', velicina: 'okna', znacka: null }` | `typ` „Typ okna“ (cena, `ukazCenu`, predvolená `dvoj`, `vlastna: { druh: 'nazovCena', text: 'iné okno' }`): `troj` 3-dielne · `dvoj` 2-krídlové · `jedno` 1-krídlové · `balkon` Balkónové dvere – voľby bez položky (cenu nesie súčasť, `definicia.ts:901`) | `okno` „Okno“ `[MAT, M]` · `hlavne` (= kusy) · cena `podlaParametra typ` `{troj, dvoj, jedno, balkon}`, `inak: null`; `parapet` „Vnútorný parapet“ `[MAT, M]` · `hlavne` · `zapnuta: false`, `cip: 'Vnútorný parapet'`, `podmienka: { nie: { parameter: 'typ', je: ['balkon'] } }` | ‹Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm› **900,8399999607** `own` · ‹Plastové okno 2-krídlové …› 592,80 `own` · ‹… 1-krídlové …› 376,20 `own` · ‹Plastové balkónové dvere …› 547,20 `own` · ‹Vnútorný parapet plastový› 54,72 `own` (nové – príklad, §5) |
| `montaz` „Montáž“ – „Ako sa ráta montáž a demontáž?“ (`vlastnaPraca: true`) · **`montazOkien`** Montáž a demontáž (nová ikona `montazOkna`), súprava, `mj: 'ks'` | `vypinac`, bez hlavného riadku, cena `ziadna` | `ako` „Ako sa ráta“ (info, predvolená `zaOkno`): `zaOkno` Za každé okno (neutrálna) · `spolu` Jednou sumou za zákazku | `zaOkno` „Montáž a demontáž okien“ `[MAT]` · `kusyDlazdic { znacka: 'okno', tvary: ['okno','okná','okien'] }`, `podmienka: { parameter: 'ako', je: ['zaOkno'] }`; `spolu` „Montáž a demontáž – celá zákazka“ `[MAT]`, `mj: 'set'` · `hlavne` (= 1), `podmienka: { parameter: 'ako', je: ['spolu'] }` | ‹Montáž a demontáž okna› 138,51 `inherit` (nová – príklad) · ‹Montáž a demontáž› 277,01 `inherit` |

Oba kroky majú `vlastnaPraca: true` („+ Vlastná položka“ na konci kroku ako 03; vec má navyše vlastnú položku v editore
– „Ešte sa hodí“). Definícia: `format: 1`,
`modulKod: 'okna'`, `prepisPodlaPolozky: true`, `predajZCennika: true`, `udajeDoRiadku: true`, bez `zlucitRiadky`
a `rozpocetPoSekciach` (rozpočet po krokoch ako 03), `zhodyPoctov` §2.8 (iba s J-N3-2).

**Odporúčania**
- krok `okna`: `podmienka: { nie: { dlazdica: 'okno' } }`, `zKonfiguratora: { modul: 'stavba-praca', podmienka:
  { niektora: [{ dlazdica: 'parapety' }, { dlazdica: 'spalety' }] } }`, text vyššie, `dlazdica: 'okno'`, `vyskyt: vs('okno',
  { mnozstvo: NAVRH })`, `aj: [vs('montazOkien')]`, `tlacidlo: 'Pridať okná podľa miestností'`. (Id dlaždíc 01 sú
  overené v aktívnej revízii 1 kópie ostrej: `parapety`, `spalety` – obe `kusy`.)
- krok `montaz`: `podmienka: { vsetky: [{ dlazdica: 'okno' }, { nie: { dlazdica: 'montazOkien' } }] }`, „K novým oknám
  patrí montáž a demontáž starých okien.“, `dlazdica: 'montazOkien'`, `frazy: ['montaz okien', 'montaz a demontaz okien']`.

**Rýchle štarty** (`vs` ako v `zdravotechnika.ts`; `NAVRH = { druh: 'navrh' }`)

| id · názov (ikona) | Výskyty | `bezMiesta` | Frázy (J-N3-3) |
|---|---|---|---|
| `vsetky` Všetky okná bytu (`domov`) | `okno { typ: troj }` v `soZnackou ['obyvacka']` podľa návrhu · `okno { typ: dvoj }` v `bezZnaciek ['obyvacka']` podľa návrhu · `montazOkien` s `ak: { dlazdica: 'okno' }` | „Zákazka nemá miestnosť s oknom.“ | „vymen vsetky okna“, „vsetky okna“, „nove okna“, „okna v celom byte“ |
| `izby` Okná v izbách (`okno`) | `okno { typ: troj }` v obývačke podľa návrhu · `okno { typ: dvoj }` v `soZnackou ['izba'] okrem ['obyvacka','mokra','kuchyna']` podľa návrhu · `montazOkien` s `ak` | „Zákazka nemá izbu s oknom.“ | „okna v izbach“, „vymen okna v izbach“ |

Dva výskyty tej istej veci v jednom štarte a „návrh iba vo vybraných miestnostiach“ jadro už vie (`konfigZRychlehoStartu`
pridáva výskyty do poľa, `rozmiestnenieStartu` – „Výber s návrhom = návrh iba vo vybraných miestnostiach“,
`volby.ts:140 – 172`). **Prečo 3-dielne v obývačke:** obývačka má v paneláku najväčšie okno a firma rátala 3-dielne
(jediný typ v jej cenníku); rozhoduje značka `obyvacka`, nie názov ani kód; byt bez obývačky dostane všade 2-krídlové
(prvý výskyt sa nevloží, druhý áno). Jeden typ všade by bol jednoduchší, ale skoro vždy zlý pre obývačku – rozpočtár by
ho menil v každej zákazke. Štart „Okná v izbách“ zodpovedá konceptu „Iba výmena okien v izbách“ (izby = výber 05 `IZBY_05`
+ obývačka zvlášť pre typ).

**Náčrt definície** (`lib/data/jadro/definicie/okna.ts`, pomocníci `volba`, `vCena`, `vec`, `riadok`, `vs`, `najcastejsiaSekcia`
ako v `zdravotechnika.ts`; `nova(…)` = `NOVE_POLOZKY_07` – §5):

```ts
const okno = vec({ id: 'okno', nazov: 'Okno', ikona: 'okno', znacky: ['okno'], tvary: ['okno', 'okná', 'okien'],
  mnozstvo: kusyV({ okno: true }, { kazda: true }), opakovanie: { pridatText: 'ďalší typ okna' },
  navrhMnozstva: { text: 'Podľa okien v miestnostiach', velicina: 'okna', znacka: null /*, slova – J-N3-4 */ },
  parametre: [{ typ: 'cena', id: 'typ', nazov: 'Typ okna', podmienka: null, predvolena: 'dvoj', pravidlo: null, ukazCenu: true,
    vlastna: { druh: 'nazovCena', text: 'iné okno', znacky: [] },
    volby: [vCena('troj', '3-dielne', { kratko: '3-dielne' }), vCena('dvoj', '2-krídlové', { kratko: '2-krídlové' }),
            vCena('jedno', '1-krídlové', { kratko: '1-krídlové' }), vCena('balkon', 'Balkónové dvere', { kratko: 'balkónové dvere' })] }],
  sucasti: [
    riadok('okno', 'Okno', O3, { nazovRiadku: [MAT, M], cena: podla('typ', { troj: O3, dvoj: O2, jedno: O1, balkon: BD }) }),
    riadok('parapet', 'Vnútorný parapet', VP, { nazovRiadku: [MAT, M], zapnuta: false, cip: 'Vnútorný parapet',
      podmienka: { nie: { parameter: 'typ', je: ['balkon'] } } })] })
const montaz = vec({ id: 'montazOkien', nazov: 'Montáž a demontáž', ikona: 'montazOkna', mnozstvo: { druh: 'vypinac' },
  parametre: [{ typ: 'info', id: 'ako', nazov: 'Ako sa ráta', podmienka: null, predvolena: 'zaOkno',
    volby: [volba('zaOkno', 'Za každé okno', { neutralna: true }), volba('spolu', 'Jednou sumou za zákazku', { kratko: 'jednou sumou' })] }],
  sucasti: [
    riadok('zaOkno', 'Montáž a demontáž okien', MO, { nazovRiadku: [MAT], mj: 'ks', podmienka: { parameter: 'ako', je: ['zaOkno'] },
      mnozstvo: { druh: 'kusyDlazdic', znacka: 'okno', tvary: ['okno', 'okná', 'okien'] } }),
    riadok('spolu', 'Montáž a demontáž – celá zákazka', MS, { nazovRiadku: [MAT], mj: 'set', podmienka: { parameter: 'ako', je: ['spolu'] } })] })
```

### 2.3 Generátor – hraničné prípady a čo testovať

Generátor sa pre 07 **nemení** – všetko sú tvary 03 / 05 (vec s cenou podľa parametra = radiátor, súprava s voľbou
a `kusyDlazdic` = Rozvody, `{ material: true }` v súčasti = 05, `predajZCennika` = 04 / 05).

| Prípad | Správanie |
|---|---|
| zákazka bez miestností | kus ide pod „Inde“ (riadok „… – Inde“), návrh sa neukáže (`navrhVyskytu` – počet 0 → null), štarty stíšené („Zákazka nemá miestnosť s oknom.“ – oba výskyty sa nevložia, montáž má `ak` okno); pás „Zákazka zatiaľ nemá miestnosti …“ ako 03 |
| miestnosť bez okna / bez rozmerov | rozmery 07 netreba (S4 – stačia počty okien a značky); miestnosť s 0 oknami do návrhu nepatrí, ťuknutím na jej čip sa okno dá pridať (krídlo do chodby) |
| zaniknutá miestnosť | kusy idú pod „Inde“ (`kusyVyskytu`, `zlucZaniknute`), veta „1 kus pod „Inde“ je z odobratej miestnosti.“; kód sa nedá novej miestnosti (`kodyVoVolbach`) |
| vypnutý riadok | prepínač súčasti (okno bez okna = iba parapet – ostáva možné ako 03), ✕ v rozpočte vypne súčasť; montáž pri „Za každé okno“ ráta kusy dlaždíc so značkou `okno` – vypnutá súčasť okna kusy nemení (N je počet kusov, nie riadkov – ako 03 pripojenia) |
| položka bez ceny | ak seed položku nenájde: voľba typu bez ceny → riadok „bez ceny“, čip „—“ + „doplňte“, skok na pole ceny (`cielPolozky`) |
| vlastná voľba „iné okno“ | voľba `x-…`, cena = prepis pod kľúčom voľby `okno.typ.x-…` (`cenaSucasti` – `cenaPodlaVolby`, ako vlastný radiátor), riadok „<názov voľby> – <miestnosti>“ (MAT bez položky = názov voľby), štítok „vlastná“, Admin „Uložiť do Správy“ = nová voľba + položka |
| viac výskytov | dva typy v rôznych miestnostiach = dva výskyty, dva riadky okien; montáž ráta kusy oboch (N = Σ kusov dlaždice) |
| balkónové dvere | parapet sa pri nich neuplatní (`uplatnena: false` – v „Ešte sa hodí“ nie je) |
| montáž bez okien | `zaOkno`: N = 0 → riadok nevznikne, veta „Zatiaľ 0 okien – rátajú sa: Okno.“; odporúčanie montáže sa neukáže |
| „Jednou sumou“ | 1 set, kusy okien sa nerátajú; zmena voľby späť vráti riadok za okná (jedno Vrátiť) |

**Testy** (`lib/kalkulacia/konfigurator/okna.test.ts` nad `lib/testy/okna.ts`): zlatá sada §2.4 (každý riadok, MJ, režim,
predaj / MJ na 10 miest, súčet presne a na cent), štarty bez obývačky a bez okien (`preskocene` s `bezMiesta`), montáž
s 0 / 4 / 5 oknami a „Jednou sumou“, parapet pri balkónových dverách neuplatnený, vlastná voľba s prepisom, zaniknutá
miestnosť, determinizmus (`nahodne.test.ts` s definíciou 07), snímka výstupu (§7.1).

### 2.4 Zlatá sada 07 a kontrola Excelu (S10)

Nad `MIESTNOSTI_VZORU_01` (Obývačka 1 okno, Kuchyňa 1, Spálňa 1, Detská izba 1, ostatné 0). Rovnaké výsledky dáva
variant „zo šablóny“ (Chodba so značkou `chodba`) aj „staršia zákazka“ (WC bez `wc`) – pravidlá 07 na tieto značky
nereagujú (`sumy.mjs` to overuje).

| Stav | Riadky (množstvo × predaj / MJ) | Riadkov | Spolu (presne) |
|---|---|---|---|
| **A** štart „Všetky okná bytu“ | 3-dielne 1 × 900,8399999607 · 2-krídlové 3 × 592,80 · montáž za okno 4 × 138,51 | 3 | **3 233,28 €** (3 233,2799999607) |
| **B** štart „Okná v izbách“ | 3-dielne 1 · 2-krídlové 2 (Spálňa, Detská izba) · montáž 3 | 3 | **2 501,97 €** (2 501,9699999607) |
| C = A + vnútorné parapety v oboch výskytoch + balkónové dvere v Obývačke (nový výskyt) | 3-dielne 1 · parapet 1 · 2-krídlové 3 · parapet 3 · balkónové dvere 1 (bez parapetu) · montáž 5 | 6 | **4 137,87 €** |
| D 2-krídlové podľa návrhu všade, montáž „Jednou sumou“ | 2-krídlové 4 · Montáž a demontáž 1 set | 2 | **2 648,21 €** |
| **E kontrola Excelu** – 3-dielne 2 ks (napr. Obývačka, Spálňa), montáž „Jednou sumou za zákazku“ | 2 × 900,8399999607 · 1 × 277,01 | **2** | **2 078,69 €** = hárok Okná `K9` 2 078,69 (presne 2 078,6899999214) |

Odhady na tlačidlách (zaokrúhlené ako dnes): „3 položky · 3 233 €“, „3 položky · 2 502 €“; odporúčanie z 01 „Pridať okná
podľa miestností · 2 925,24 €“ (4 × 592,80 + 4 × 138,51); montáž „Pridať · 554,04 €“. Vzorová zákazka: 2 pôvodné položky
**2 078,69 €** bez zmeny. Excel má okno v režime `fixed` (J6 = 900,84 ručne), konfigurátor `own` s vlastnou prirážkou
0,1416188267 – rozdiel 3,9·10⁻⁸ € na kus, na cent bez vplyvu.

### 2.5 Rozhranie (existuje / rozšíriť / nový)

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| rám, Vrátiť, ⋯, kroky so sumou, „Ďalej: Montáž“ | existuje | `HlavickaRamu`, `KrokyKonfiguratora`, `SpodnaListaDynamicka` |
| pás miestností „7 miestností · 4 s oknom“ | existuje | `PasMiestnosti` (`pasMiestnosti` – `okna` z návrhu `velicina: 'okna'`) |
| rýchle štarty (2, stíšené s vetou) | existuje | `RychleStarty`, `pridajZoStartu` |
| odporúčanie z 01 s výskytom a „aj“ | existuje | `Odporucania` (`zKonfiguratora` k14, `aj` k15) |
| dlaždica veci „od 376,20 € za kus“ / „4 ks · spolu 2 679,24 €“ | existuje | `DlazdicaVeci`, `cenaZaKus`, `textZapnutejVeci` |
| „Kde a koľko“ + návrh „Podľa okien v miestnostiach · 4“ | existuje | `KdeAKolko`, `navrhVyskytu`, `rozmiestniPodlaNavrhu` |
| čipy typu s cenou + „+ iné okno“ | existuje | `ParameterVolby`, `VlastnaVolba` (`nazovCena`), cena čipu z mapy súčasti (03 radiátor) |
| „Z čoho sa to skladá“ s údajmi položky, „Ešte sa hodí“, „Spolu za N ks“ | existuje | `EditorVeci`, `RiadokMaterialu`, `EsteSaHodi`, `udajePolozky` |
| súprava montáže s voľbou a vetou „4 okná – podľa toho, čo ste vybrali.“ | existuje | `DlazdicaVeci` → `VyskytDlazdice` → `EditorVeci` (vzor Rozvody), `vetaOdvodenehoPoctu` |
| hlavička vypnutej montáže „138,51 € za okno“ | **rozšíriť** (J-N3-5) | `cenaZaKus` (`pohlad.ts:1354`) |
| ikona „Montáž a demontáž“ | **nová** | `montazOkna` v `Icon.tsx` (§6) |
| súvislosť počtu v paneli asistenta a v Kontrole pred odoslaním | **rozšíriť** (J-N3-2) | tie isté miesta ako `suvislostiPrepojenia` (`AsistentKontext.tsx:252`, `ObrazovkaPonuky.tsx:190`) |

Prístupnosť a pohyb bez zmeny oproti 03 (čipy `aria-pressed`, „−“ samostatné tlačidlo ≥ 44 px, `radiogroup` typov,
`prefers-reduced-motion` bez bliku).

### 2.6 Správa (S8)

Editor Dlaždice a voľby už vie všetko, čo definícia 07 používa (k14: zdroj „Kusy po miestnostiach“ s „Kam ide prvý kus“,
návrh „Počet okien“ (`NAVRHY_MNOZSTVA`, `lib/sprava/definicia/texty.ts:107`), „Bez hlavného riadku“, značky a tvary veci,
cena súčasti podľa parametra s voľbami bez položky, „Iba pri voľbe“, text čipu „Ešte sa hodí“; k13 – k16: info voľba,
pravidlo „Počet kusov dlaždíc so značkou“, odporúčanie „Iba keď v inom konfigurátore“ s výskytom a „Pridá aj“, rýchle štarty
s „Kde“ a „podľa návrhu“, box „Ceny a riadky v zákazke“ s `predajZCennika` a `udajeDoRiadku`, tokeny názvu s „názov
položky“). Najmenšie doplnky sú iba pre nové polia jadra: frázy štartu (J-N3-3 – pole „Frázy agenta“ v paneli štartu,
vzor `Odporucanie.frazy`), slová návrhu (J-N3-4 – pole pod textom čipu), zhoda počtov (J-N3-2 – box, §4). **Zostavy:**
modul `okna` žiadne nemá (kópia ostrej), nič sa nerozbije. **Správa → Cenník:** pole „Prirážka: podľa konfigurátora /
vlastná“ sa pri Oknách ukáže samo (`modulySPredajomZCennikaDb`).

### 2.7 Agent, AI, skripty (S7)

| Príkaz / miesto | Dnes | Treba |
|---|---|---|
| „pridaj okno do kuchyne“, „pridaj 2 okná do obývačky“, „pridaj 4 okná“ (návrh má 4 → podľa návrhu) | funguje (k14 – vec, koncovka miestnosti, počet) | – |
| „pridaj okná podľa okien“, „… do všetkých miestností s oknom“ | nesedí – koncovka návrhu potrebuje predložku a presný text čipu (`koncovkaMiestnosti`, `prikaz.ts:390`); „do každej miestnosti“ dá 1 kus do **všetkých** miestností (`VSETKY_MIESTNOSTI`) | J-N3-4 slová `['podla okien', 'do vsetkych miestnosti s oknom', 'do kazdej miestnosti s oknom']` |
| „vymeň všetky okná“, „okná v celom byte“ | ide AI | J-N3-3 – fráza = klik na štart „Všetky okná bytu“ |
| „pridaj 2-krídlové okno do kuchyne“, „pridaj balkónové dvere do obývačky“ | ide AI (slovo typu nesedí na názov veci) | J-N3-6 – voľby typu ako kandidáti |
| „pridaj montáž okien“ | fráza odporúčania kroku 2 (`Odporucanie.frazy` – existuje k16) | – |
| „pridaj okno“ bez miestnosti a bez počtu | kus ide na predvolené miesto (prvá miestnosť s oknom – aj keď tam okno už je, `pridajKusy`), veta „Pridané: Okno – Obývačka (spolu 5 ks).“; otázka čipmi miestností (k15) sa nekladie, lebo vec má predvolené miesto – vedome ako 03 („pridaj umývadlo“) | – |
| AI `navrhni_prace` | funguje (vec s cenovým parametrom ako radiátor 03, súprava ako Rozvody) | – schéma nástroja bez zmeny |
| text pre AI | blok vznikne z dát (`dlazdicaVeci`, `kontext.ts:443`): **1 044 znakov ≈ 0,32 – 0,37 tis. tokenov** (`tokeny.mjs`), iba keď je 07 v zozname; bloky 01 – 05 bajtovo rovnaké | – (pozor riziko 2 v §1) |
| „Uložiť zákazku ako skript“ | vec: predvolené miesto → presne návrh → značky + rovnaký počet (`miestoVeci`, `zo-zakazky.ts:207`); súprava s voľbou ako Rozvody | J-N3-7 – výskyt „3-dielne v obývačke podľa návrhu“ sa dnes uloží ako „obývačka × 1“ a v zákazke s dvoma oknami v obývačke dá 1 |
| príklad pod poľom | „pridaj 4× okno“ (vec s návrhom – `prikladPrace`) | – |

### 2.8 Prepojenia a súvislosti (S5)

- **01 → 07 návrh:** 01 má `parapety` („Demontáž parapetných dosiek“) a `spalety` („Úprava okenných špaliet a parapetov“)
  so zdrojom `kusy` a návrhom „podľa okien“ – miestnosti nemajú, preto `Prepojenie` (05, po miestnostiach) nesedí. Návrh
  dáva **odporúčanie s `zKonfiguratora`** (§2.2) – existuje, číta iba voľby 01, po pridaní sa nič samo nemení. V zákazke,
  kde 01 má iba pôvodné (ručné) položky, sa neukáže (`platiStav` potrebuje voľby 01).
- **Zhoda počtov (J-N3-2):** `{ id: 'okna', nazov: 'Okná', dlazdice: ['okno'], modul: 'stavba-praca', polozky:
  [‹Úprava okenných špaliet a parapetov›], dlazdicaTam: 'spalety' }` → „Okná – tu 4, v Stavbe – práca 2.“ + „Otvoriť Stavbu
  – práca“. Ráta riadky 01 podľa položky cenníka, takže funguje aj s pôvodnými položkami vzoru (vzor: 2 = 2, bez nálezu).
  S demontážou parapetov sa neporovnáva (balkónové dvere parapet nemajú).
- **Súvislosť k12:** pre okná pravidlo v `lib/ai/suvislosti.ts` nie je a **nenavrhujem ho** – chýbajúcu montáž pokryje
  odporúčanie kroku 2 a štarty; pravidlo by zmenilo Kontrolu aj v starých zákazkách a „Pridať prácu“ by súpravu bez hlavnej
  súčasti aj tak neponúklo (`praceSuvislosti`).

### 2.9 Ponuka, PDF, exporty (S9)

Generované riadky sú bežné položky – **netreba nič meniť**: predmet = názov položky + miestnosti, sekcia „Materiál
a montáž“, `own` / `inherit` (PDF predaj / MJ, XLSX vzorec – ako 04 / 05), údaje z položky cez `udajeDoRiadku` (okná
ukazujú iba „popis“ – `IBA_POPIS`, `lib/konfigurator/udaje.ts:32`; 12-riadkový popis okna INCON ide do ponuky ako dnes pri
ručnej položke). Kontrola pred odoslaním nájde „príklad“ (nové položky nie sú `fixed`). Vzorová zákazka: „Pôvodné položky
(2)“, 2 078,69 € bez zmeny; generované riadky pôjdu do tej istej sekcie vedľa pôvodných (okno dvakrát, kým pôvodné
neodoberie – precedens 01 – 05). XLSX: `rozlozenie.ts:79, 96` má pre `okna` stĺpec „popis“ a „veľkoobchod“ – platí aj pre
generované riadky.

---

## 3. Konfigurátor 11 Dvere

### 3.1 Ako to vidí rozpočtár (S12)

**Prázdny konfigurátor:**
- pás **„Miestnosti zákazky · 7 miestností“** (bez ikon okien – 11 okná nepoužíva), „Upraviť miestnosti“;
- **„Začnite jedným klikom“**: **„Celý byt · 9 položiek · 2 619 €“**, **„Iba interiérové dvere · 4 položky · 1 845 €“**,
  **„Iba vstupné dvere · 6 položiek · 792 €“**;
- kroky **„Vstupné dvere“** · **„Interiérové dvere“** · **„Na záver“**.

**Krok 1 „Vstupné dvere“ – „Budú nové vstupné dvere?“**
- odporúčanie (01 má osadenie bezpečnostných dverí alebo demontáž vchodových): **„V Stavbe – práca sa osádzajú nové
  vchodové dvere – samotné dvere sa rátajú tu.“** · „Pridať vstupné dvere · 774,15 €“;
- dlaždica **Vstupné bezpečnostné dvere** (ikona zámku): vypnutá „774,15 €“ a „+“; ťuk zapne a rozbalí **„Z čoho sa to
  skladá“**: päť riadkov s prepínačom – „Dvere“ (Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2 · Solodoor · CPL -šedé,
  trieda RC2 - DPB 2 · 1970 × 800 mm · 1 × 482,00 €), „Zárubňa“ (Oceľová zárubňa pre dvere DPB2 · 183,00 €), „Bezpečnostná
  kľučka“ (49,43 €), „Vložka“ (Vložka obojstranná 40,14 €), „Prah“ (DREVENÝ PRAH · DUB 12 - Bielený lakovaný · 800 × 150 mm ·
  19,58 €); „+ Vlastná položka“ (kukátko, retiazka …); hlavička zapnutej „spolu 774,15 €“. Odobratie ťukom na hlavičku
  s Vrátiť.

**Krok 2 „Interiérové dvere“ – „Aké dvere pôjdu do miestností?“**
- odporúčania z 01: **„V Stavbe – práca sa osádzajú interiérové dvere – samotné dvere a zárubne sa rátajú tu.“** · „Pridať
  dvere podľa miestností · 1 826,62 €“ (6 otočných podľa návrhu) a **„V Stavbe – práca sa montuje stavebné púzdro –
  posuvné dvere do neho sa rátajú tu.“** · „Pridať posuvné dvere · 1 203,68 €“;
- dlaždica **Otočné dvere**: vypnutá „od 304,44 € za kus“; ťuk dá 1 kus do prvej miestnosti so značkou `izba` (Obývačka)
  a rozbalí editor veci: riadok „Obývačka · 1 ks · 304,44 €“, **„Kde a koľko“** s čipmi miestností a návrhom **„Do každej
  izby, kuchyne, kúpeľne a WC · 6“**, **„Z čoho sa to skladá“** – „Dverné krídlo“ (Interiérové dvere · Solodoor · 79,34 €),
  „Zárubňa“ (ZÁRUBŇA OBLÔŽKOVÁ · Solodoor · 110 · 1970 × 600 mm · CPL 60 biela · 195,10 €), „Kľučka“ (Kľučka interiérová
  s rozetami · 30,00 € · príklad); päta „Spolu za 1 ks · 304,44 € za kus“;
- dlaždica **Posuvné dvere do púzdra**: vypnutá „od 1 203,68 € za kus“; ťuk dá 1 kus do Kúpeľne (`kupelna` → `wc` →
  ktorákoľvek); editor: „Kde a koľko“ (bez návrhu), voľba **„Stavebné púzdro: Do sadrokartónu (Aktive Standard)
  1 045,00 € · + iné púzdro“**, „Z čoho sa to skladá“ – „Stavebné púzdro“ (Aktive Standard s prípravou na DTDL dvere do
  SDK priečky · JAP · 800mm/št. výška · 1 045,00 €), „Posuvné krídlo“ (Interiérové dvere posuvné do púzdra – KLASIK plné ·
  79,34 €), „Mušľa“ (Kovanie – PR - Mušľa WC · Nikel matný · 2647Z · 79,34 €); **„Ešte sa hodí“**: „Obložková zárubňa“;
- keď je miestnosť v otočných aj posuvných (napr. Kúpeľňa po návrhu a ťuku na posuvné), nič sa samo nepresúva – „−“ pri
  Kúpeľni v otočných (Kúpeľňa môže mať aj dvoje dvere).

**Krok 3 „Na záver“ – „Čo ešte patrí k dverám?“:** odporúčanie **„K dodávke dverí sa ráta doprava.“** · „Pridať · 18,00 €“;
dlaždica **Doprava** (ikona auta, vypínač, „18,00 €“); „+ Vlastná položka“.

**Rozpočet naživo** (po krokoch) pri štarte „Celý byt“: „Vstupné dvere“ – 5 riadkov súpravy (774,15 €); „Interiérové
dvere“ – „Interiérové dvere – Obývačka, Kuchyňa a 4 ďalšie · 6 ks × 79,34 €“ (476,03), „ZÁRUBŇA OBLÔŽKOVÁ – Obývačka,
Kuchyňa a 4 ďalšie · 6 ks × 195,10 €“ (1 170,60), „Kľučka interiérová s rozetami – … · 6 ks × 30,00 €“ (180,00, príklad);
„Na záver“ – „Doprava · 1 ks × 18,00 €“; spolu **2 618,78 €**.

**Texty:** `texty` ako 07; otázky krokov vyššie; `cip: 'Obložková zárubňa'`; `vlastna.text: 'iné púzdro'`; ľudské názvy
súčastí „Dverné krídlo“, „Zárubňa“, „Kľučka“, „Stavebné púzdro“, „Posuvné krídlo“, „Mušľa“, „Obložková zárubňa“, „Dvere“,
„Bezpečnostná kľučka“, „Vložka“, „Prah“. Šírky a prístupnosť ako 07 / 03.

### 3.2 Definícia (tabuľka)

Sekcia riadku = sekcia položky cenníka (`sekcia(nazov)` ako 03 / 04): „Vstupné dvere bezpečnostné“, „Bezobložkové stavebné
púzdro“, „Interiérové dvere“, „Interiérové dvere posuvné do púzdra“, „Kovanie“ (mušľa, nová kľučka aj doprava – doprava je
v cenníku firmy v sekcii Kovanie, ako v Exceli). Sekcia kroku = najčastejšia sekcia jeho riadkov.

| Krok · dlaždica (ikona) | Zdroj · miesta | Parametre a voľby | Súčasti → riadky (pravidlo) | Položka · predaj / MJ · režim |
|---|---|---|---|---|
| `vstupne` „Vstupné dvere“ – „Budú nové vstupné dvere?“ · **`vstupneDvere`** Vstupné bezpečnostné dvere (`zamok`), súprava, `mj: 'ks'` | `vypinac`, bez hlavného riadku | – | `dvere` „Dvere“, `zarubna` „Zárubňa“, `klucka` „Bezpečnostná kľučka“, `vlozka` „Vložka“, `prah` „Prah“ – všetky `[MAT]`, `hlavne` (= 1), zapnuté | ‹Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2› 481,9999999859 `own` · ‹Oceľová zárubňa pre dvere DPB2› 182,9999999942 `own` · ‹Bezpečnostná kľučka› 49,4256 `own` · ‹Vložka obojstranná› 40,144 `own` · ‹DREVENÝ PRAH› 19,5845 `own` |
| `interierove` „Interiérové dvere“ – „Aké dvere pôjdu do miestností?“ · **`otocne`** Otočné dvere (`dvere`), vec, `tvary: ['dvere','dvere','dverí']`, bez opakovania | `kusyVMiestnostiach`, `predvolene: [{ znacka: 'izba' }, { kazda: true }]`; `navrhMnozstva: { text: 'Do každej izby, kuchyne, kúpeľne a WC', velicina: 'miestnostiSoZnackou', znacka: 'izba' }` (s J-N3-1 `'miestnostiSDverami'`) | – | `dvere` „Dverné krídlo“, `zarubna` „Zárubňa“, `klucka` „Kľučka“ – `[MAT, M]`, `hlavne`, zapnuté | ‹Interiérové dvere› 79,3375 `inherit` · ‹ZÁRUBŇA OBLÔŽKOVÁ› 195,0999999980 `own` · ‹Kľučka interiérová s rozetami› 30,00 `inherit` (nová – príklad) |
| `interierove` · **`posuvne`** Posuvné dvere do púzdra (`posuv`), vec, `tvary: ['posuvné dvere','posuvné dvere','posuvných dverí']`, bez opakovania | `kusyVMiestnostiach`, `predvolene: [{ znacka: 'kupelna' }, { znacka: 'wc' }, { kazda: true }]`, bez návrhu | `typPuzdra` „Stavebné púzdro“ (cena, `ukazCenu`, predvolená `sdk`, `vlastna: { druh: 'nazovCena', text: 'iné púzdro' }`): `sdk` „Do sadrokartónu (Aktive Standard)“ – bez položky | `puzdro` „Stavebné púzdro“ `['Stavebné púzdro ', MAT, M]` cena `podlaParametra typPuzdra { sdk }`; `dvere` „Posuvné krídlo“ `[MAT, M]`; `musla` „Mušľa“ `[MAT, M]`; `zarubna` „Obložková zárubňa“ `[MAT, M]` `zapnuta: false`, `cip: 'Obložková zárubňa'` – všetky `hlavne` | ‹Aktive Standard s prípravou na DTDL dvere do SDK priečky› 1 045,00 `list` (rabat 15 %) · ‹Interiérové dvere posuvné do púzdra – KLASIK plné› 79,3375 `inherit` · ‹Kovanie – PR - Mušľa WC› 79,3375 `inherit` · ‹ZÁRUBŇA OBLÔŽKOVÁ› 195,10 `own` |
| `zaver` „Na záver“ – „Čo ešte patrí k dverám?“ · **`doprava`** Doprava (`auto`), `mj: 'ks'` | `vypinac`, hlavný riadok `[MAT]` | – | – | ‹Doprava› 18,00 `own` (vlastná prirážka 0) |

Všetky kroky `vlastnaPraca: true`. Definícia: `prepisPodlaPolozky`, `predajZCennika`, `udajeDoRiadku`, `zhodyPoctov` (§3.8).

**Odporúčania**
- `vstupne`: `{ nie: { dlazdica: 'vstupneDvere' } }` + `zKonfiguratora: { modul: 'stavba-praca', podmienka: { niektora:
  [{ dlazdica: 'bezpDvere' }, { dlazdica: 'vchodDem' }] } }` → `dlazdica: 'vstupneDvere'`, `tlacidlo: 'Pridať vstupné dvere'`.
- `interierove` (1): `{ vsetky: [{ nie: { dlazdica: 'otocne' } }, { nie: { dlazdica: 'posuvne' } }] }` + `zKonfiguratora
  { dlazdica: 'intDvere' }` → `vyskyt: vs('otocne', { mnozstvo: NAVRH })`, `tlacidlo: 'Pridať dvere podľa miestností'`.
- `interierove` (2): `{ nie: { dlazdica: 'posuvne' } }` + `zKonfiguratora { dlazdica: 'puzdro' }` → `dlazdica: 'posuvne'`,
  `tlacidlo: 'Pridať posuvné dvere'`.
- `zaver`: `{ vsetky: [{ niektora: [{ krok: 'vstupne' }, { krok: 'interierove' }] }, { nie: { dlazdica: 'doprava' } }] }` →
  „K dodávke dverí sa ráta doprava.“, `dlazdica: 'doprava'`.
(Id `bezpDvere`, `vchodDem`, `intDvere`, `puzdro` overené v aktívnej revízii 01 kópie ostrej.)

**Rýchle štarty**

| id · názov (ikona) | Výskyty | `bezMiesta` | Frázy (J-N3-3) |
|---|---|---|---|
| `byt` Celý byt (`domov`) | `vstupneDvere` · `otocne` podľa návrhu · `doprava` | – (vstupné sa pridajú vždy) | „dvere v celom byte“, „vsetky dvere“, „dvere do celeho bytu“ |
| `interierove` Iba interiérové dvere (`dvere`) | `otocne` podľa návrhu · `doprava` s `ak: { dlazdica: 'otocne' }` | „Zákazka nemá izbu, kuchyňu, kúpeľňu ani WC.“ | „interierove dvere“, „vsetky interierove dvere“ |
| `vstupne` Iba vstupné dvere (`zamok`) | `vstupneDvere` · `doprava` | – | – („pridaj vstupné dvere“ zapne dlaždicu – k11) |

**Prečo takto (oproti konceptu R2, §9):**
- **Vstupné dvere bez miestnosti (vypínač).** Vstupné dvere sú v byte jedny a vždy pri vstupe – miestnosť cenu ani text
  ponuky nezlepší (Excel ju v názve nemá). Vec s miestom `chodba` by v starších zákazkách (vzorová zákazka v kópii ostrej:
  Chodba **bez značiek**, WC bez `wc`) dala dvere pod „Inde“ („… – Inde“ v ponuke) a pri `{ kazda: true }` do Obývačky.
  Počítadlo pri dlaždici bez hlavného riadku dnes nie je (`EditorVeci` má počet iba pri veci) – druhé vstupné dvere sú
  „+ Vlastná položka“. 01 ráta osadenie vstupných dverí tiež bez miestnosti (`bezpDvere` – `kusy`).
- **Dve veci namiesto kariet.** Karty volieb (05) sú postavené pre zdroj `miestnosti` (plochy, „Naraz:“, rezerva –
  `EditorKarty`); pre kusy po miestnostiach by boli novou kombináciou jadra aj obrazovky. Typy dverí sa líšia **súčasťami**
  (zárubňa a kľučka vs. púzdro a mušľa), nie iba cenou – dve veci s vlastnými riadkami sú čistejšie než jedna vec
  s podmienkami pri každej súčasti, majú vlastné miesto prvého kusu (posuvné → kúpeľňa) a agent ich rozlíši slovom
  („posuvné dvere do kuchyne“). Bezobložkové otočné dvere firma v cenníku nemá – tretí typ nie je.
- **Mušľa patrí k posuvným dverám.** „Kovanie – PR - Mušľa WC“ (Nikel matný, 2647Z) čítam ako zapustenú mušľu posuvných
  dverí so zámkom WC (posuvné dvere nemajú kľučku); vo vzore je jediné kovanie pri jediných posuvných dverách. Krok
  „Kovanie“ z konceptu preto odpadá; otočné dvere dostanú **kľučku** (nová položka „príklad“) – 01 vo vzore ráta
  „Montáž kovania“ 3 ks pri 3 dverách a súčasť 01 „Montáž kovania“ je pri interiérových dverách zapnutá, kovanie otočných
  dverí vo vzore 11 teda chýba (otázka §9.1).
- **Kľučka zapnutá, obložková zárubňa pri posuvných vypnutá.** Kľučka je bežná súčasť otočných dverí (bez nej je
  rozpočet neúplný – rovnako ako rohový ventil pri umývadle v 03). Obložková zárubňa pri „bezobložkovom“ púzdre si
  protirečí, hoci ju vzor má – je v „Ešte sa hodí“, aby ju nikto neodklikával, a Excel sa dá zopakovať jedným ťukom.
- **Púzdro s voľbou.** Firma má iba púzdro do sadrokartónu; „+ iné púzdro“ (do muriva, dvojkrídlové) dá vlastnú cenu bez
  zmeny jadra (vzor vlastný radiátor). Názov riadku „Stavebné púzdro …“ zároveň splní súvislosť k12 (§3.8).

**Náčrt** (`lib/data/jadro/definicie/dvere.ts`, pomocníci ako `zdravotechnika.ts` + `MAT`):

```ts
const vstupne = vec({ id: 'vstupneDvere', nazov: 'Vstupné bezpečnostné dvere', ikona: 'zamok', mnozstvo: { druh: 'vypinac' },
  sucasti: [riadok('dvere', 'Dvere', VD), riadok('zarubna', 'Zárubňa', ZD), riadok('klucka', 'Bezpečnostná kľučka', BK),
            riadok('vlozka', 'Vložka', VL), riadok('prah', 'Prah', PR)].map((s) => ({ ...s, nazovRiadku: [MAT] })) })
const otocne = vec({ id: 'otocne', nazov: 'Otočné dvere', ikona: 'dvere', tvary: ['dvere', 'dvere', 'dverí'],
  mnozstvo: kusyV({ znacka: 'izba' }, { kazda: true }),
  navrhMnozstva: { text: 'Do každej izby, kuchyne, kúpeľne a WC', velicina: 'miestnostiSoZnackou', znacka: 'izba' },
  sucasti: [riadok('dvere', 'Dverné krídlo', ID), riadok('zarubna', 'Zárubňa', ZO), riadok('klucka', 'Kľučka', nova(KL))] /* [MAT, M] */ })
const posuvne = vec({ id: 'posuvne', nazov: 'Posuvné dvere do púzdra', ikona: 'posuv', tvary: ['posuvné dvere', 'posuvné dvere', 'posuvných dverí'],
  mnozstvo: kusyV({ znacka: 'kupelna' }, { znacka: 'wc' }, { kazda: true }),
  parametre: [{ typ: 'cena', id: 'typPuzdra', nazov: 'Stavebné púzdro', podmienka: null, predvolena: 'sdk', pravidlo: null, ukazCenu: true,
    vlastna: { druh: 'nazovCena', text: 'iné púzdro', znacky: [] }, volby: [vCena('sdk', 'Do sadrokartónu (Aktive Standard)', { kratko: 'do sadrokartónu', neutralna: true })] }],
  sucasti: [riadok('puzdro', 'Stavebné púzdro', AK, { nazovRiadku: ['Stavebné púzdro ', MAT, M], cena: podla('typPuzdra', { sdk: AK }) }),
            riadok('dvere', 'Posuvné krídlo', PD), riadok('musla', 'Mušľa', MU),
            riadok('zarubna', 'Obložková zárubňa', ZO, { zapnuta: false, cip: 'Obložková zárubňa' })] })
const doprava = polozkova('doprava', 'Doprava', 'auto', DO, { druh: 'vypinac' }, 'ks') // nazovRiadku [MAT]
```

### 3.3 Generátor – hraničné prípady a čo testovať

Generátor sa pre 11 **nemení** (súprava ako Nový rozvádzač 04, veci ako 03, `list` z cenníkovej ceny ako dnes –
`poliaCeny`, `ceny.ts:159`).

| Prípad | Správanie |
|---|---|
| zákazka bez miestností | vstupné dvere a doprava fungujú (miestnosti netreba); dvere v miestnostiach idú pod „Inde“; štart „Celý byt“ pridá vstupné a dopravu, otočné sú v `preskocene` („Nepridané: Otočné dvere – zákazka nemá vhodnú miestnosť.“, s J-N3-1 „… miestnosť s dverami.“); „Iba interiérové“ stíšený |
| miestnosť bez dverí (dvere = 0, napr. otvorená kuchyňa) | **bez J-N3-1** ju návrh „Do každej izby …“ ráta (rovnako ako 01 „podľa miestností“) – rozpočtár ubere „−“; **s J-N3-1** ju návrh vynechá; ťuk na čip ju pridá vždy |
| miestnosť bez značiek (Komora, šablóny 1.01 – 2.03, Chodba v staršej zákazke) | do návrhu nepatrí; prvý kus otočných ide do prvej miestnosti so značkou `izba`, inak do prvej miestnosti; Balkón (`vonkajsia`) návrh nedostane – balkónové dvere sú v Oknách |
| zaniknutá miestnosť | kusy pod „Inde“ s vetou ako 03 |
| vypnutý riadok | súčasť s prepínačom (vstupné bez prahu, otočné bez kľučky); ✕ v rozpočte vypne súčasť |
| položka bez ceny / chýbajúca | riadok „bez ceny“ + „doplňte“ (napr. ak by Admin vymazal kľučku); `kat()` pri dvoch položkách „Interiérové dvere“ (testovacia DB – `zakladanie.db.test.ts:195`) berie najmenšie id |
| vlastná voľba „iné púzdro“ | cena prepisom pod `posuvne.typPuzdra.x-…`, riadok „Stavebné púzdro <názov voľby> – Kúpeľňa“ |
| viac výskytov | veci 11 nemajú opakovanie – všetky otočné dvere majú rovnaké súčasti (iné nastavenie = „+ Vlastná položka“ alebo prepínač); jeden výskyt = jeden riadok na súčasť |
| cenníková cena púzdra | `list`: predaj 1 045, nákup = 1 045 × 0,85 = 888,25 (engine `polozka.ts:33`); seed jej vlastnú prirážku nedá (`doplnVlastnePrirazky` preskočí cenu s cenníkovou cenou) |

**Testy** (`lib/kalkulacia/konfigurator/dvere.test.ts` nad `lib/testy/dvere.ts`): zlatá sada §3.4 vrátane polcentového
stavu B, štarty v zákazke bez miestností a bez izieb, `list` púzdra, `own` 0 % dopravy, zárubňa pri posuvných z čipu,
miestnosť v otočných aj posuvných, vlastné púzdro, staršia zákazka (Chodba bez značiek), snímka výstupu (§7.1).

### 3.4 Zlatá sada 11 a kontrola Excelu (S10)

Nad `MIESTNOSTI_VZORU_01`; návrh otočných = 6 (Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC – značka `izba` vo
všetkých troch variantoch miestností), prvý kus posuvných = Kúpeľňa.

| Stav | Riadky | Riadkov | Spolu (presne) |
|---|---|---|---|
| **A** štart „Celý byt“ | súprava 5 · krídlo 6 × 79,3375 · zárubňa 6 × 195,0999999980 · kľučka 6 × 30 · doprava | 9 | **2 618,78 €** (2 618,7790999684) |
| **B** štart „Iba interiérové dvere“ | krídlo 6 · zárubňa 6 · kľučka 6 · doprava | 4 | **1 844,62 €** (1 844,6249999883 – presne by bolo 1 844,625 → 1 844,63; §9 bod 8) |
| **C** štart „Iba vstupné dvere“ | súprava 5 · doprava | 6 | **792,15 €** (792,1540999801) |
| D „Celý byt“, Kúpeľňa posuvné namiesto otočných | súprava 5 · otočné 5 (3 riadky) · púzdro 1 045 · krídlo KLASIK · mušľa · doprava | 12 | **3 518,02 €** |
| **E kontrola Excelu** – vstupné, otočné 2 ks bez kľučky, posuvné 1 ks so zárubňou (čip), doprava | súprava 5 · krídlo 2 · zárubňa 2 · púzdro · KLASIK · mušľa · zárubňa 1 · doprava | **12** | **2 739,80 €** = hárok Dvere `N30` 2 739,8041 (presne 2 739,8040999743) |

Rozdiel oproti Excelu iba v počte riadkov: Excel má dvoje otočné dvere v dvoch blokoch (4 riadky), konfigurátor jeden
výskyt × 2 (2 riadky) – predaj rovnaký. Excel `fixed` (482, 183, 195,10) je v konfigurátore `own` s vlastnou prirážkou
(predaj o 1,4·10⁻⁸ až 5,8·10⁻⁹ € nižší), `list` púzdra rovnaký. Odhady: štarty „9 položiek · 2 619 €“, „4 položky ·
1 845 €“, „6 položiek · 792 €“; odporúčania „Pridať vstupné dvere · 774,15 €“, „Pridať dvere podľa miestností · 1 826,62 €“,
„Pridať posuvné dvere · 1 203,68 €“, „Pridať · 18,00 €“. Vzorová zákazka: 14 pôvodných položiek **2 739,80 €** bez zmeny.

**Súlad s 01:** štart 01 „Kompletná rekonštrukcia bytu“ dá `intDvere` podľa návrhu (značka `izba` = 6), `bezpDvere` 1,
`parapety` a `spalety` podľa okien (4) – rovnaké počty ako štarty 07 A a 11 A; zhoda počtov (J-N3-2) nič nenahlási.
Vzor (pôvodné položky): osadenie 3 = 2 otočné + 1 posuvné, púzdro 1, špalety 2 = 2 okná – po zadaní ako Excel tiež nič.

### 3.5 Rozhranie (existuje / rozšíriť / nový)

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| pás „7 miestností“ bez ikon okien | existuje | `PasMiestnosti` (`okna: false`) |
| štarty, kroky, odporúčania z 01 s výskytom | existuje | `RychleStarty`, `KrokyKonfiguratora`, `Odporucania` |
| súprava vstupných dverí (5 riadkov s prepínačom, údaje položky) | existuje | `DlazdicaVeci` → `VyskytDlazdice` → `EditorVeci` (vzor Rozvody / Nový rozvádzač) |
| veci Otočné a Posuvné („od 304,44 € za kus“, „Kde a koľko“, návrh, „Ešte sa hodí“) | existuje | `DlazdicaVeci`, `KdeAKolko`, `EditorVeci`, `EsteSaHodi` |
| voľba púzdra s cenou + „+ iné púzdro“ | existuje | `ParameterVolby`, `VlastnaVolba` |
| Doprava (vypínač s hlavným riadkom) | existuje | `DlazdicaPraceZakladna` |
| súvislosť počtu v paneli asistenta / Kontrole pred odoslaním | rozšíriť (J-N3-2) | ako 07 |
| ikony | existujú | `zamok`, `dvere`, `posuv`, `auto`, `domov` (§6) |

### 3.6 Správa (S8)

Rovnako ako 07: editor vie všetko (súprava bez hlavného riadku, veci, návrh „Miestnosti so značkou“ s `PoleZnaciek`,
cena súčasti podľa parametra, „Iba pri voľbe“ netreba, čip „Ešte sa hodí“, odporúčania z iného konfigurátora). Doplnky iba
pre J-N3-1 (voľba návrhu „Miestnosti s dverami“ + „iba so značkou“), J-N3-2, J-N3-3, J-N3-4. Zostavy modulu `dvere` nie sú.
Správa → Cenník: pole vlastnej prirážky sa pri Dverách ukáže samo (predaj z cenníka); **pozor** – `cennikModulu` po seede
ukáže pri zárubni predaj 195,10 aj pri prirážke 0,25 (vlastná prirážka, `cennik.ts:203`) – správne, ale test to mení (§7.2).

### 3.7 Agent, AI, skripty (S7)

| Príkaz | Dnes | Treba |
|---|---|---|
| „pridaj vstupné dvere“ | funguje (k11 – zapne dlaždicu, „Vstupné bezpečnostné dvere“ – zhoda slov **neoverená** behom) | – |
| „pridaj posuvné dvere do kuchyne“ | funguje (k14 – vec + koncovka) | – |
| „pridaj 2 dvere do spálne a detskej izby“ | funguje, ak „dvere“ vyhrá Otočné cez tvar (`tvary` sú ďalšie názvy – k15) pred „Posuvné dvere …“ a „Vstupné … dvere“ – **neoverené** (`silaZhody`); inak čipy dlaždíc (nič sa nehádá) | test v B (agent) |
| „dvere do každej izby“, „pridaj dvere do izieb“ | koncovka nesedí – sedí iba celý text čipu („… do každej izby, kuchyne, kúpeľne a WC“); „do každej miestnosti“ dá dvere do **všetkých** miestností vrátane Chodby | J-N3-4 slová `['do kazdej izby', 'do vsetkych izieb', 'do izieb']` |
| „dvere v celom byte“, „pridaj interiérové dvere“ | ide AI | J-N3-3 frázy štartov |
| „pridaj dopravu“ | funguje (k11) | – |
| „pridaj posuvné dvere“ bez miestnosti | predvolené miesto Kúpeľňa (otázka čipmi sa nekladie – ako 07) | – |
| AI `navrhni_prace`, text pre AI | funguje; blok **926 znakov ≈ 0,28 – 0,33 tis. tokenov** | – |
| skript | súprava a veci ako 03; otočné „presne návrh“ → `mnozstvo: navrh` (skript v inej zákazke rozdelí podľa jej izieb) | – |

### 3.8 Prepojenia a súvislosti (S5)

- **01 → 11 návrhy:** odporúčania so `zKonfiguratora` (§3.2) – existujúci mechanizmus k14; 01 ráta dvere ako `kusy` bez
  miestností, preto miestnosti dá návrh 11, nie 01.
- **Zhoda počtov (J-N3-2):** `interierove` – dlaždice `['otocne', 'posuvne']` ↔ ‹Osadenie interiérových dverí› (`intDvere`);
  `puzdra` – `['posuvne']` ↔ ‹Montáž stavebného púzdra› (`puzdro`); `vstupne` – `['vstupneDvere']` ↔ ‹Osadenie
  a nastavenie bezpečnostných dverí› (`bezpDvere`). Veta „Interiérové dvere – tu 6, v Stavbe – práca 3.“ + „Otvoriť Stavbu
  – práca“ (krok dverí). Iba keď sú oba počty kladné a líšia sa (chýbajúce osadenie hlási k12).
- **Súvislosť k12 `dvere-zarubna-kovanie-osadenie`** (`lib/ai/suvislosti.ts:260`) funguje s generovanými riadkami bez
  zmeny kódu: spúšťač „dver“ (krídla, vstupné dvere), zárubňa „ZÁRUBŇA OBLÔŽKOVÁ“ / „Oceľová zárubňa“, **púzdro iba vďaka
  názvu riadku „Stavebné púzdro …“** (položka firmy slovo „púzdro“ nemá – samé posuvné dvere by inak hlásili „Dvere nemajú
  zárubňu alebo púzdro“), kovanie „kľučka“ / „Mušľa“, osadenie v 01 („Osadenie … dverí“). Otočné bez kľučky a bez posuvných
  → „Dvere nemajú kovanie“ – správne. Pozor: riadok púzdra „Aktive Standard s prípravou na DTDL **dvere** …“ je zároveň
  spúšťač pravidla (obsahuje „dvere“) – neškodí.
- **11 ↔ 05 Podlaha:** nie (R3).

### 3.9 Ponuka, PDF, exporty (S9)

Netreba meniť (ako 07): sekcie Excelu, `own` / `inherit` / `list` (PDF a XLSX ako pri ručnej položke `list`), údaje
z položky (výrobca, popis / hrúbka ostenia, rozmer, kód, orientácia – stĺpce hárku Dvere). **[Medzera – dáta]** zárubňa má
v cenníku rozmer „1970x600“ a kód „CPL 60 biela“ – v ponuke ich uvidí pri každých otočných dverách (aj 80 cm); rovnako to
mal Excel (3 × 1970x600). Riešenie je v dátach firmy, nie v kóde (§9.1 otázka 4). Vzorová zákazka: „Pôvodné položky
(14)“, 2 739,80 € bez zmeny.

### 3.10 Spoločné pre 07 a 11 – operácie, Vrátiť, práva, zmena miestností

- **Operácie a strážca bez zmeny.** Voľby sú `konfig.nastav`, riadky `polozka.*` s `konfigKluc` `<výskyt>:<súčasť>`
  (veci a súpravy nemajú hlavný riadok) a `<výskyt>:hl` (Doprava). Ani 07, ani 11 nie je závislý konfigurátor
  (`zdrojeDefinicie = []`) – odporúčania a zhody iba čítajú 01 (`ZakladPohladu.ine`, rozpočet), riadky od 01 nezávisia;
  zmena 01 neprepočíta 07 / 11 (S5). Nová operácia ani kanonický tvar voľby netreba (J-N3 nemenia voľby zákazky).
- **Vrátiť:** každý ťuk (dlaždica, čip miestnosti, „−“, návrh, typ, prepínač súčasti, „Ešte sa hodí“, štart, odporúčanie,
  „Jednou sumou“) = jedna dávka; písanie ceny = jedna značka histórie (`PoleCeny`) – ako 03.
- **Práva:** rozpočtár mení voľby; „Uložiť do Správy“ (cena typu okna, cena položky, vlastná voľba „iné okno“ / „iné
  púzdro“ → nová voľba + položka) vidí iba Admin; Čitateľ a odoslaná verzia vidia zapnuté veci a súpravy na čítanie
  (`DlazdicaVeci` bez ovládania), bez cien cenníka pri vypnutých dlaždiciach.
- **Zmena miestností** (krok 2 alebo „Upraviť miestnosti“): nová miestnosť nemá kus; zmena počtu okien zmení iba návrh
  (čip „Podľa okien … · 5“), nie zadané kusy (návrh je jeden klik, nie živá väzba – rovnako 03); odobratá miestnosť → kusy
  pod „Inde“ s oznamom „1 kus je teraz pod „Inde““ (`kusyVMiestnosti`); premenovanie sa prejaví v názve riadku. Pri
  11 sa zmena značiek (napr. Komora dostane `izba`) prejaví iba v návrhu.
- **Výkon:** 07 má 2 dlaždice, 11 štyri – generátor aj odhady sú lacnejšie než 03; meria fáza C spolu s ostatnými.

**Riadky zlatej sady A (kľúč, predmet, sekcia)** – pre `lib/testy` a snímku (`v01`, `v02` … z `idVyskytov`):

| Konfigurátor | `konfigKluc` | Predmet | MJ · množstvo | Sekcia |
|---|---|---|---|---|
| 07 | `v01:okno` | Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm – Obývačka | ks · 1 | Materiál a montáž |
| 07 | `v02:okno` | Plastové okno 2-krídlové – 6 komorové s trojsklom – Kuchyňa, Spálňa, Detská izba | ks · 3 | Materiál a montáž |
| 07 | `v03:zaOkno` | Montáž a demontáž okna | ks · 4 | Materiál a montáž |
| 11 | `v01:dvere`, `v01:zarubna`, `v01:klucka`, `v01:vlozka`, `v01:prah` | Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2 · Oceľová zárubňa pre dvere DPB2 · Bezpečnostná kľučka · Vložka obojstranná · DREVENÝ PRAH | ks · 1 | Vstupné dvere bezpečnostné |
| 11 | `v02:dvere`, `v02:zarubna` | Interiérové dvere – Obývačka, Kuchyňa a 4 ďalšie · ZÁRUBŇA OBLÔŽKOVÁ – Obývačka, Kuchyňa a 4 ďalšie | ks · 6 | Interiérové dvere |
| 11 | `v02:klucka` | Kľučka interiérová s rozetami – Obývačka, Kuchyňa a 4 ďalšie | ks · 6 | Kovanie |
| 11 | `v03:hl` | Doprava | ks · 1 | Kovanie |

Pri štarte D (Kúpeľňa posuvná): `v04:puzdro` „Stavebné púzdro Aktive Standard s prípravou na DTDL dvere do SDK priečky –
Kúpeľňa“ (sekcia Bezobložkové stavebné púzdro), `v04:dvere` „Interiérové dvere posuvné do púzdra – KLASIK plné –
Kúpeľňa“ (Interiérové dvere posuvné do púzdra), `v04:musla` „Kovanie – PR - Mušľa WC – Kúpeľňa“ (Kovanie). Formát
mien miestností („a 4 ďalšie“ pri viac ako troch, „Obývačka 2×“, „celý byt“ iba pri jednom kuse vo všetkých miestnostiach)
je dnešný `textKusov` / `kdeVyskytu` (`nazov.ts:46 – 60`).

**Hlášky `overDefiniciu` pre nové polia** (texty pre `lib/konfigurator/dynamicky/definicia.ts`, Správa ich ukáže pri poli):
- J-N3-1: „Návrh „Miestnosti s dverami“ patrí iba veci po miestnostiach.“ (ako ostatné návrhy pri veci – dnes bez hlášky,
  zdroj `kusy` návrh smie mať);
- J-N3-2: „Porovnanie počtu „{nazov}“ potrebuje aspoň jednu dlaždicu tohto konfigurátora.“, „Dlaždica „{id}“ v porovnaní
  počtu „{nazov}“ neexistuje.“, „Porovnanie počtu musí odkazovať na iný konfigurátor.“, „V konfigurátore „{modul}“ nie je
  dlaždica „{dlazdicaTam}“.“ (iba so `zdroje`), „Porovnanie počtu „{id}“ je dvakrát.“;
- J-N3-3 / J-N3-4: frázy a slová sa ukladajú normalizované (bez diakritiky, malými) – hláška netreba, prázdne sa zahodia;
- J-N3-6: „Voľby pre agenta môže mať v dlaždici iba jeden cenový parameter.“

---

## 4. Schopnosti jadra

Všetky sú voliteľné polia (`?:`, `.optional()`); definícia bez nich dáva bajtovo rovnaký výstup 01 – 05 (snímky
`snimka-0102`, `snimka-03`, `snimka-04`, zlaté sady 05 – odtlačky sa neprepisujú). Žiadna nepotrebuje migráciu.
„Časť“ = kam patrí podľa S14 (A = fáza jadra; B-obr / B-spr / B-ag = balíky fázy B).

| ID | Názov | Popis (typy, zod) | Dlaždice | Veľkosť · časť | Čo sa stratí bez nej | Test |
|---|---|---|---|---|---|---|
| **J-N3-1** | Návrh „do miestností s dverami“ | rozširuje `NavrhMnozstva.velicina` o `'miestnostiSDverami'` = 1 kus do každej miestnosti s `dvere > 0`, pri `znacka ≠ null` iba so značkou: `rozdelenieNavrhu` (`kusy.ts:59`) `n = m.dvere > 0 && (znacka === null \|\| m.znacky.includes(znacka)) ? 1 : 0`, `navrhMnozstva` (`volby.ts:66`) počet, `miestoVyskytuVeci` → `'sDverami'` (text „miestnosť s dverami“ už je – `TEXT_MIESTA_VECI`); zod `velicina: z.enum([…, 'miestnostiSDverami'])`, `znacka` povolená pri `miestnostiSoZnackou` aj `miestnostiSDverami`; Správa `NAVRHY_MNOZSTVA` + „Miestnosti s dverami“, `PoleZnaciek` aj pre túto voľbu | 11 `otocne` | S · A (+ B-spr 1 voľba) | otvorená kuchyňa (0 dverí) dostane v návrhu dvere – rozpočtár ich ubere; veta štartu „vhodnú miestnosť“ | `kusy.test` (Kuchyňa 0 dverí → bez kusu, Chodba 5 dverí bez `izba` → 0, `znacka: null`), `volby.test` (štart „podľa návrhu“), snímky 01 – 05 |
| **J-N3-2** | Zhoda počtov s iným konfigurátorom | nový typ `ZhodaPoctov = { id: Id; nazov: string; dlazdice: Id[]; modul: string; polozky: Uuid[]; dlazdicaTam?: Id }`, `DefiniciaKonfiguratora.zhodyPoctov?: ZhodaPoctov[]`; zod `z.array(z.strictObject({ id, nazov: neprazdny(60), dlazdice: z.array(id).min(1).max(10), modul: kodModuluSchema, polozky: z.array(uuid).min(1).max(10), dlazdicaTam: id.optional() })).max(10).optional()`; `overDefiniciu`: dlaždice tu existujú, `modul ≠ def.modulKod`, jedinečné id, so `zdroje` `dlazdicaTam` v definícii modulu. Čistá `suvislostiPoctov(r: Rozpocet, definicie: Definicie, modulKod: string): SuvislostPrepojenia[]` v `lib/konfigurator/dynamicky/suvislosti.ts`: **tu** = Σ cez aktívne výskyty zapnutých `dlazdice` (vec `sucetKusov`, vypínač 1, kusy `v.kusy ?? predvolene`) – iba z volieb, bez generátora; **tam** = Σ `mnozstvo` započítaných riadkov zapnutého modulu `modul` s `katalogPolozkaId ∈ polozky` (generované aj pôvodné); nález iba pri tu > 0, tam > 0, tu ≠ tam: `${nazov} – tu ${tu}, ${vKonfiguratore(názov)} ${tam}.` a čin odkaz `otvorit(názov)` na `adresaKroku` (krok `dlazdicaTam`, inak modul) – pomocníci 05 v tom istom súbore; zapojenie vedľa `suvislostiPrepojenia` (`AsistentKontext.tsx:252`, `ObrazovkaPonuky.tsx:190`); Správa box „Porovnať počet s iným konfigurátorom“ (názov, dlaždice tu – zaškrtnutím, konfigurátor, položky jeho cenníka – `VyberPolozky`) | 07 `okno`; 11 `vstupneDvere`, `otocne`, `posuvne` (pravdepodobne aj 10 ↔ 04 svetlá, 12 ↔ 03 drez) | M · A (funkcia, typy) + B-obr (2 miesta) + B-spr (box) | 6 dverí v 11 a 3 osadenia v 01 nikto nezbadá (podcenená práca); k12 hlási iba „chýba“, nie „nesedí počet“ | `suvislosti.test` (rovnaké, tu ≠ tam, tam 0, modul vypnutý, riadok mimo súčtu, pôvodné položky podľa položky cenníka, vypnutá dlaždica tu), DB: vzor zadaný ako Excel bez nálezu |
| **J-N3-3** | Frázy rýchleho štartu | `RychlyStart.frazy?: string[]` (normalizované, zod `z.array(text(120)).max(10).optional()`); pravidlo agenta: celý príkaz bez úvodného slovesa = fráza → `pridajZoStartu` (iba pridáva, „Nastavené: …“, „Nepridané: …“, jedno Vrátiť) – vzor `Odporucanie.frazy` (k16, `prikaz.ts:581`); poradie: frázy pred zhodou dlaždíc; Správa pole „Frázy agenta“ v `PanelRychlehoStartu` (normalizácia po opustení poľa ako k16 B2 bod 4) | štarty 07 a 11 | S · A (typ, zod) + B-ag + B-spr | „vymeň všetky okná“, „dvere v celom byte“ idú AI | `prikaz.test` (fráza, fráza s „pridaj“, fráza v inom konfigurátore nie, štart už pridaný – „Už je v zákazke“) |
| **J-N3-4** | Slová návrhu množstva pre agenta | `NavrhMnozstva.slova?: string[]` – koncovka príkazu s predložkou aj bez nej („do každej izby“, „podľa okien“) = miestnosti návrhu (`pridajKusy(…, { miestnosti: 'navrh' })`); porovnanie slovo po slove voľnejšou zhodou ako návrhy „Naraz:“ (`navrhKoncovky`, `prikaz.ts:374`) – vzor `NavrhMiestnosti.slova` (05); zod `z.array(text(60)).max(10).optional()` | 07 `okno`, 11 `otocne` | S · A (typ, zod) + B-ag + B-spr | „pridaj dvere do každej izby“ ide AI / nesedí | `prikaz.test`, `prace-veci.test` |
| **J-N3-5** | Cena vypnutej súpravy s riadkom na kus inej dlaždice | `cenaZaKus` (`pohlad.ts:1354`): dlaždica, ktorá nie je vec, ktorej predvolené voľby nedajú žiadny riadok a uplatnená súčasť predvolených volieb má pravidlo `kusyDlazdic` → text `${eur(predaj MJ položky súčasti)} za ${tvary[0]}` („138,51 € za okno“); inak ako dnes | 07 `montazOkien` | S · B-obr (pohľad) | hlavička „od 277,01 €“ (najlacnejšia iná voľba) – zavádza | `pohlad.test` (03 Rozvody bez zmeny – paušál 580 €; 07 „138,51 € za okno“) |
| **J-N3-6** | Typ veci v príkaze | zovšeobecnenie kandidátov kariet k16 (`DlazdicaPrikazu.karty`, `prace.ts:852`) na vec: názvy a `kratko` volieb cenového parametra veci s novým príznakom **`ParameterCeny.vPrikaze?: true`** (zod `z.literal(true).optional()`; bez príznaku sa 03 / 04 – typ radiátora, svietidlo, „Do čoho sa osádza“ – nemenia) ako ďalší kandidáti s kľúčom `<dlaždica>.<voľba>` → `pridajKusy(…, { volby: { [parameter]: voľba } })` (zapnutá vec s inou voľbou dostane nový výskyt – k14); voľba sama („balkónové dvere“) aj s menom veci („2-krídlové okno“); Správa zaškrtávačka „Voľby sa dajú povedať agentovi“ | 07 `okno.typ` | S – M · A (príznak) + B-ag | „pridaj 2-krídlové okno do kuchyne“ ide AI | `prikaz.test`, `prace-veci.test`; príkazy 03 / 04 zo zlatých testov bez zmeny |
| **J-N3-7** | Skript: návrh vo výbere | `miestoVeci` (`zo-zakazky.ts:207`) – nový krok pred „značky + rovnaký počet“: kusy = rozdelenie návrhu obmedzené výberom značiek (`vyberZMiestnosti`) → `{ miestnosti: výber, mnozstvo: { druh: 'navrh' } }` (vzor kroku 0 so zvyčajnými počtami); v tej istej zákazke dá skript rovnaké kusy ako dnes, v inej presnejšie – skripty 03 (radiátory podľa okien v časti miestností) sa môžu zmeniť | 07 `okno` (3-dielne v obývačke) | S · B-ag | skript „3-dielne v obývačke“ dá v zákazke s dvoma oknami v obývačke 1 okno | `skript-*.test` (dva výskyty okien → štart A v inej zákazke), testy skriptov 03 / 04 prejsť a zmeny vysvetliť |
| **J-N3-8** | Pomocník seedu nových položiek | `zalozNovePolozky(tx, kodModulu, nove: { nazov; mj; sekcia; nakup: Cislo; predaj: Cislo; udaje?: Record<string, string> }[], audit, zaznam, ktoId)` v `definicie-seed.ts`: založí chýbajúce položky (sekcia, poradie za poslednou, `udaje` iba nové), cenu „príklad“ iba položke bez záznamu ceny (`zdroj: 'rucne'`, `POPIS_PRIKLADU`), potom `doplnVlastnePrirazky(tx, kodModulu, …)` (`definicie-seed.ts:651` – nová položka s predajom ≠ nákup × (1 + prirážka modulu) dostane najkratšiu prirážku sama: okná 0,14) | všetky nové položky 07, 11 | S · A (spoločný pre 06 – 18) | každá skupina skopíruje kus `naplnDefiniciu04/05` | DB: seed dvakrát = ten istý stav, existujúca cena sa neprepíše |

**Čo jadro nepotrebuje (overené čítaním):** dva výskyty tej istej veci v štarte, návrh vo výbere štartu, cena súčasti
podľa parametra s vlastnou voľbou, `{ material: true }` v súčasti, `list` zo snímky, `own` 0 %, `udajeDoRiadku`,
odporúčanie z iného konfigurátora s výskytom a „aj“, `kusyDlazdic` nad vecou, `Sucast.podmienka` nad typom.

---

## 5. Naplnenie dát

### 5.1 Postup (`naplnDefiniciu07`, `naplnDefiniciu11` v `definicie-seed.ts`, zdroje `definicie/okna.ts`, `definicie/dvere.ts`)

Volajú sa v `naplnDefinicie` za 05 (poradie podľa čísla modulu, rozhodne koordinátor), tá istá transakcia, audit `system`:
1. Modul má akúkoľvek revíziu → nič.
2. `kat('…')` v cenníku modulu (aktívne, `trim()`, pri zhode najmenšie id), chýbajúca sa nezaloží – hlásenie, riadok bez ceny.
3. Nové položky a ich ceny „príklad“ + vlastné prirážky – J-N3-8 (bez neho: postup `naplnDefiniciu04`, potom
   `doplnVlastnePrirazky`). Existujúce ceny, položky, názvy, MJ, údaje ani nastavenia modulu sa nikdy neprepisujú.
4. Definícia dvakrát (po založení nových položiek s ich id), `overDefiniciu(def, { zdroje })` nad aktívnymi definíciami
   (odporúčania z 01, `zhodyPoctov.dlazdicaTam`); chybné odporúčanie sa vynechá s hlásením (`odporucaniaSChybou` – 03 / 04),
   chybná zhoda počtov tiež; položky 01 pre `zhodyPoctov.polozky` cez `katalog01PodlaNazvu` (`definicie-seed.ts:833`) –
   chýbajúca položka 01 = zhoda sa vynechá s hlásením.
5. `doplnMjPoloziek`, `nastavenie_modulu.definicia_id`, `VysledokDefinicii.okna` / `.dvere` a riadky `popisDefinicii`
   („definícia konfigurátora 07 Okná: revízia 1 (nové položky cenníka: 5, ceny „príklad“: 5, vlastná prirážka položkám
   cenníka: 5, …)“ – 1 položka firmy a 4 nové s maržou 14 %; pri 11 „… nové položky cenníka: 1, vlastná prirážka: 7“).
6. Šablóny miestností a miestnosti zákaziek sa nemenia (07 / 11 nepotrebujú nové značky).

### 5.2 Nové položky s cenou „príklad“ (S2 – tabuľka pre zadávateľa)

| Konfigurátor · sekcia | Názov | MJ | Nákup | Predaj | Režim | Údaje | Zdôvodnenie |
|---|---|---|---|---|---|---|---|
| 07 · Materiál a montáž | Plastové okno 2-krídlové – 6 komorové s trojsklom | ks | 520,00 | 592,80 | `own` 14 % | popis „6-komorový profil, trojsklo, vrátane vonkajšieho parapetu, cca 1500 × 1500 mm“ | odhad 2025/26 bez DPH pre panelák (450 – 700 €); pomer k oknu firmy (789,09 € nákup za 3-dielne ~2,4 × 1,5 m ≈ 217 €/m² – menšie okno je drahšie na m²); predaj s maržou firmy na okne (900,84 ÷ 789,09 ≈ 1,14) |
| 07 · Materiál a montáž | Plastové okno 1-krídlové – 6 komorové s trojsklom | ks | 330,00 | 376,20 | `own` 14 % | „… cca 900 × 1200 mm“ | odhad 300 – 450 € |
| 07 · Materiál a montáž | Plastové balkónové dvere – 6 komorové s trojsklom | ks | 480,00 | 547,20 | `own` 14 % | „… cca 900 × 2200 mm“ | odhad 450 – 700 € |
| 07 · Materiál a montáž | Vnútorný parapet plastový | ks | 48,00 | 54,72 | `own` 14 % | popis „komôrkový, hĺbka do 300 mm, dĺžka do 1,6 m, vrátane osadenia“ | odhad 40 – 80 € za kus; firma ho v cenníku nemá (01 má iba „Úprava okenných špaliet a parapetov“) |
| 07 · Materiál a montáž | Montáž a demontáž okna | ks | 138,51 | 138,51 | `inherit` 0 % | popis „montáž okna do otvoru a vonkajšieho parapetu, demontáž, odvoz a likvidácia starého okna“ | **z dát firmy**: set „Montáž a demontáž“ 277,01 € pri 2 oknách vzoru = 138,505 → 138,51 €; marža 0 ako set firmy |
| 11 · Kovanie | Kľučka interiérová s rozetami | ks | 24,00 | 30,00 | `inherit` 25 % | popis „kľučka s rozetami na kľúč / WC / vložku“ | odhad 20 – 40 € bez DPH; vo vzore kovanie otočných dverí chýba, hoci 01 ráta „Montáž kovania“ 3 ks |

Ceny sú **odhady** (nie cenové ponuky dodávateľov – neoverené); Kontrola pred odoslaním ich hlási („príklad“), Admin ich
zmení v Správe → Cenník. Položky bez ceny, ktoré by konfigurátor potreboval: **žiadne**.

### 5.3 Vlastné prirážky (S2, `doplnVlastnePrirazky` – `najkratsiaPrirazka`)

| Konfigurátor · položka | Nákup | Predaj | Vlastná prirážka | Predaj / MJ v engine |
|---|---|---|---|---|
| 07 · Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm | 789,09 | 900,84 | **0,1416188267** (na 2 ani 4 miesta nedá 900,84) | 900,8399999607 |
| 11 · Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2 | 431,80 | 482,00 | **0,1162575266** | 481,9999999859 |
| 11 · Oceľová zárubňa pre dvere DPB2 | 165,65 | 183,00 | **0,1047389073** | 182,9999999942 |
| 11 · Bezpečnostná kľučka | 44,13 | 49,4256 | **0,12** (Excel `=K7*1.12`) | 49,4256 |
| 11 · Vložka obojstranná | 30,88 | 40,144 | **0,3** | 40,144 |
| 11 · DREVENÝ PRAH | 17,03 | 19,5845 | **0,15** | 19,5845 |
| 11 · ZÁRUBŇA OBLÔŽKOVÁ | 175,59 | 195,10 | **0,1111111111** | 195,0999999980 |
| 11 · Doprava | 18,00 | 18,00 | **0** | 18 |
| 07 · nové okná a parapet (§5.2) | – | – | 0,14 (J-N3-8 / pri založení) | presne |

Bez vlastnej prirážky: Montáž a demontáž (277,01 = nákup × 1), Interiérové dvere, KLASIK, Mušľa (79,3375 = 63,47 × 1,25),
Aktive (`list` – cenníková cena 1 045, rabat 0,15). Overené v kópii ostrej: `vlastna_prirazka` nemá žiadna položka Okien
ani Dverí; prirážka modulu `okna` 0, `dvere` 0,25.

### 5.4 Čísla pravidiel a ich pôvod

| Číslo | Hodnota | Pôvod |
|---|---|---|
| návrh okien | počet okien miestnosti | dáta miestností (krok 2) |
| návrh otočných dverí | 1 do každej miestnosti so značkou `izba` | pravidlo 01 `intDvere` (`stavba-praca.ts:364`), šablóny firmy (izba = Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC) |
| 3-dielne v obývačke | značka `obyvacka` | predpoklad (najväčšie okno; vzor) |
| montáž za okno | 138,51 € | set firmy ÷ 2 okná vzoru |
| marža nových okien | 14 % | okno firmy 900,84 ÷ 789,09 |
| posuvné prvý kus | `kupelna` → `wc` | vzor (mušľa so zámkom WC) |

---

## 6. Ikony (S11)

| Názov | Čo kreslí | Pre |
|---|---|---|
| `montazOkna` *(nová)* | rám okna (ako `okno`) so šípkou dovnútra a krátkou šípkou von – výmena okna | 07 dlaždica „Montáž a demontáž“ |
| existujúce | `okno` (07 Okno, štart „Okná v izbách“), `domov` (štarty „Všetky okná bytu“, „Celý byt“), `zamok` (vstupné dvere, štart „Iba vstupné“), `dvere` (otočné, štart „Iba interiérové“), `posuv` (posuvné), `auto` (doprava) | – |

`Icon.tsx` je spoločný súbor – jedna nová ikona pre agenta obrazovky (S14).

---

## 7. Testy

### 7.1 Nové

1. **Zlaté sady** `lib/kalkulacia/konfigurator/okna.test.ts`, `dvere.test.ts` nad `lib/testy/okna.ts`, `lib/testy/dvere.ts`
   (preklad názvov na pevné id, snímka cien s `predaj` pri položkách s vlastnou prirážkou, `list` pri púzdre, `priklad` pri
   nových, miestnosti vzoru v troch variantoch značiek, stav 01 pre odporúčania): stavy §2.4 a §3.4 – každý riadok (kľúč,
   predmet, MJ, množstvo, režim, predaj / MJ), súčet presne aj na cent, počet riadkov, odhady štartov a odporúčaní.
2. **Snímka výstupu** `lib/kalkulacia/konfigurator/snimka-07-11.test.ts` (vzor `snimka-04.test.ts`): SHA-256 výstupu
   `generujModul`, `odhadVolieb`, `pridajZoStartu` (všetky štarty aj bez miestností a v staršej zákazke), `rozmiestniPodlaNavrhu`,
   `odoberRiadok`, `snimkaVolieb` a 40 náhodných volieb – zapísaná po stavbe, odvtedy sa neprepisuje (stráži 07 / 11 pred
   ďalšími kolami).
3. **Jednotkové** pre J-N3-1 až J-N3-7 (§4 stĺpec Test); `pohlad.test` – cena vypnutej veci 07 / 11, veta montáže.
4. **DB** `lib/data/konfigurator.db.test.ts`: seed 07 a 11 dvakrát = rovnaký stav, 5 + 1 nových položiek, vlastné prirážky
   5 (1 firmy + 4 nové) + 7, existujúca cena sa neprepíše, `overDefiniciu` so zdrojmi, štart A nad miestnosťami vzoru 3 233,28 € a 2 618,78 €,
   vzorová zákazka 2 078,69 € a 2 739,80 € bez zmeny (v testovacej DB over aj počet pôvodných položiek – môže sa líšiť od
   ostrej ako pri 05); `naplnenie.db.test.ts` (výsledok `okna`, `dvere`).
5. **E2E (fáza C)** `e2e/k17-okna-dvere.spec.ts` (alebo časť spoločného k17 testu): zákazka so 7 miestnosťami vzoru →
   07 štart A (3 233,28) → Vrátiť → Okno ťukom, návrh 4, typ 3-dielne pre Obývačku cez „+ Pridať ďalší typ okna“ → montáž
   „Jednou sumou“ → kontrola Excelu E (2 078,69) → 11 štart „Celý byt“ (2 618,78) → Kúpeľňa posuvná (D 3 518,02) → zárubňa
   z čipu → Excel E (2 739,80) → odporúčanie z 01 → zhoda počtov v paneli asistenta → Ponuka (PDF, XLSX, „príklad“) → agent
   „pridaj posuvné dvere do kuchyne“, „vymeň všetky okná“ → skript v zákazke bez obývačky. Čitateľ, tri šírky, axe.

### 7.2 Existujúce testy, ktorých sa 07 / 11 dotýkajú

| Test | Čo predpokladá | Po seede | Návrh |
|---|---|---|---|
| `lib/data/sprava/cennik.db.test.ts:229 – 262` | Dvere: Kovanie 2 položky, spolu 12 (11 po archivácii), zárubňa pri prirážke 0,25 predaj = nákup × 1,25 | Kovanie 3, spolu 13 / 12; zárubňa má vlastnú prirážku → predaj 195,10 | upraviť čísla (A – DB testy seedu), predaj zárubne očakávať z vlastnej prirážky alebo vziať položku bez nej (Interiérové dvere) |
| `lib/data/sprava/import.db.test.ts:79, 86` | export cenníka Dverí 11 riadkov | 12 (kľučka) | 12; alebo počet z DB |
| `e2e/k4-sprava-cennik.spec.ts:80 – 95` | „07 Okná (2)“, „2 položky“, „plastove“ → 1 | (7), 7 položiek, „plastove“ → 4 | presun na čísla z dát / iný reťazec hľadania (B-ag pri presunoch ako k16) |
| `lib/data/sprava/naplnenie.db.test.ts:82 – 97` | výsledok naplnenia bez 07 / 11 | pribudnú `okna`, `dvere` | doplniť (A) |
| DB testy, ktoré vymenúvajú aktívne definície (`definicie-*.db`, `ai/material.db`, `konfigurator.db.test.ts:583`) | 01 – 05 | + 07, 11 | ako k16 (A) |
| `e2e/k4-ponuka.spec.ts`, `k4-bezpecnost.spec.ts` | Okná s pôvodnými položkami vzoru v ponuke, „Upraviť v tabuľke“ → `/modul/okna?pohlad=tabulka` | pôvodné položky ostávajú; ⋯ ponuky je rovnaké pre dynamické moduly (01 je dynamický) – **neoverené** behom | nechať, overiť v C |
| `e2e/k4-krok1`, `k10-agent-sprava`, `k4-sprievodca`, `k4-sprava-konfiguratory`, `zakladanie.db`, `dotiahnutie.db`, `zostavy.db:104`, `konfiguratory-a-ceny.db:136 – 316`, `lib/paleta.test`, `lib/export/**` | moduly Okná / Dvere ako dlaždica kroku 1, text skriptu, sekcie novej zákazky, nastavenia | bez zmeny (nové položky idú do existujúcich sekcií) – **neoverené** behom | – |

07 ani 11 nie sú moduly testov starého generického konfigurátora (S13 – `GENERICKY = 'rezijne-naklady'`).

---

## 8. Postup stavby pre skupinu N3 (S14)

| Fáza / balík | Obsah N3 | Vlastní (súbory) | Veľkosť |
|---|---|---|---|
| **A – jadro** | J-N3-1 (typ, zod, `kusy.ts`, `volby.ts`), J-N3-2 typ, zod, `overDefiniciu`, `suvislostiPoctov`, `modulyNaCitanie` (+ moduly `zhodyPoctov` pre `dlazdicaTam` – iba Správa / overenie), J-N3-3, J-N3-4 a J-N3-6 typy a zod, J-N3-8; úpravy DB testov §7.2 | `lib/kalkulacia/konfigurator/{typy,kusy,volby}.ts`, `lib/konfigurator/dynamicky/{definicia,suvislosti}.ts`, `lib/data/jadro/definicie-seed.ts` (**spoločný**) | M (~350 r. kódu, ~400 r. testov) |
| **B-obr – obrazovka** | J-N3-5, zapojenie `suvislostiPoctov` do panela asistenta a Kontroly pred odoslaním, ikona `montazOkna` | `lib/konfigurator/dynamicky/pohlad.ts`, `components/asistent/AsistentKontext.tsx`, `components/ponuka/ObrazovkaPonuky.tsx`, `components/ui/Icon.tsx` (**spoločný**) | S (~120 r.) |
| **B-spr – Správa** | voľba návrhu „Miestnosti s dverami“, pole frázy štartu, slová návrhu, box zhody počtov | `components/sprava/konfiguratory/definicia/{ZakladDlazdice,RychleStarty,PanelEditora}.tsx`, `lib/sprava/definicia/{texty,upravy}.ts` | S – M (~300 r.) |
| **B-ag – agent** | J-N3-3, J-N3-4, J-N3-6 v pravidlách, J-N3-7 v skripte; presun `k4-sprava-cennik` | `lib/agent/{prikaz,zo-zakazky}.ts`, `lib/konfigurator/dynamicky/prace.ts`, `e2e/k4-sprava-cennik.spec.ts` | M (~350 r.) |
| **B – definičný balík N3** | `definicie/okna.ts`, `definicie/dvere.ts`, `NOVE_POLOZKY_07/11`, `naplnDefiniciu07/11` (cez J-N3-8), `lib/testy/{okna,dvere}.ts`, zlaté sady, snímka 07 / 11, DB test seedu, frázy v definícii | `lib/data/jadro/definicie/{okna,dvere}.ts`, `lib/testy/{okna,dvere}.ts`, `lib/kalkulacia/konfigurator/{okna,dvere,snimka-07-11}.test.ts`; registrácia v `definicie-seed.ts` (**spoločný** – riadok volania a `VysledokDefinicii`) | M (~450 r. dát, ~500 r. testov) |
| **C – záver** | E2E §7.1 bod 5, tri šírky, axe, `docs/ODCHYLKY.md` (k17 – pol cent, zmena testov cenníka), `docs/AGENT.md`, tento dokument (kapitola „Odchýlky pri stavbe“) | – | S – M |

Spoločné súbory (pridelí koordinátor jednému vlastníkovi): `definicie-seed.ts` (`naplnDefinicie`, `VysledokDefinicii`,
`popisDefinicii`), `naplnenie-spravy.ts` (bez zmeny pre N3), `Icon.tsx`, `typy.ts`, `definicia.ts`, `lib/testy/konfigurator.ts`
(miestnosti vzoru vo variantoch – 04 ich má v `lib/testy/elektroinstalacia.ts:160 – 168`, oplatí sa ich presunúť sem).

**Čo zjednodušiť alebo odložiť pri náraste (poradie):** (1) J-N3-7 skript (stratí sa presnosť skriptu pri dvoch oknách
v obývačke), (2) J-N3-6 typ v príkaze (ide AI), (3) J-N3-4 slová návrhu, (4) J-N3-1 (otvorená kuchyňa dostane návrh dverí),
(5) J-N3-5 (hlavička „od 277,01 €“), (6) box zhody v Správe (zhody iba zo seedu). **Neodkladať:** definície, ceny na cent,
kontrolu Excelu, odporúčania z 01, J-N3-8 (spoločný pre všetky skupiny), J-N3-2 aspoň bez Správy.

---

## 9. Rozpory a otvorené otázky

| # | Koncept / zadanie | Čo ukázal kód a dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R1 rozmer okna (š × v, cena za m²?) | vec nemá rozmer po miestnostiach; firma ráta okno na kus (cena typu ~2,4 × 1,5 m) | **typ s cenou za kus**; iný rozmer = „+ iné okno“ s cenou alebo prepis ceny typu; stratí sa presnosť pri netypických oknách (do ponuky ide cena dodávateľa) | kus |
| 2 | R1 „Montáž a demontáž – Excel: 1 set na 1 okno“ | Excel `C6 = 2` okná, `C7 = 1` set (277,01 € za oba) | súprava s voľbou „Za každé okno“ (predvolená, nová položka 138,51 €) / „Jednou sumou za zákazku“ (set firmy); Excel = druhá voľba | §2.2 |
| 3 | R1 vonkajší parapet ako súčasť | v cene okna firmy je („Hliníkový parapet 1mm … dl.: 2420mm“ v popise), montáž parapetov je v sete | vonkajší parapet nie je súčasť; nové typy „vrátane vonkajšieho parapetu“; vnútorný parapet ako „Ešte sa hodí“ | §2.2 |
| 4 | R2 šírka dverí 60 / 70 / 80 / 90 ako info do názvu, WC a kúpeľňa 60 podľa značky | cenu nemení; parameter je na výskyte, nie na miestnosti – „60 v kúpeľni“ by rozdelil otočné dvere na dva výskyty (štart áno, ručné ťuky nie); údaje zárubne v cenníku hovoria 1970x600 pre všetky | **nestaviať v k17** (zameranie a objednávka sú neskôr, rozpočet sa nemení, rozpočtár by mal dve voľby navyše bez účinku); ak firma chce šírky, založí zárubne podľa šírky a Správa z nich urobí cenovú voľbu (existuje) | bez šírky |
| 5 | R2 vstupné dvere v miestnosti `chodba` | staršie zákazky (vzorová v kópii ostrej) majú Chodbu bez značiek → „Inde“; počet pri súprave nie je | súprava bez miestnosti (§3.2) | súprava |
| 6 | R2 karty typov interiérových dverí | karty (05) sú pre zdroj `miestnosti`; typy sa líšia súčasťami | dve veci Otočné / Posuvné | dve veci |
| 7 | R2 krok „Kovanie“ – „WC kovanie mušľa do `wc` miestností“ | mušľa = kovanie posuvných dverí (môj výklad); vo vzore jediné kovanie pri jediných posuvných | mušľa ako súčasť posuvných, kľučka (nová) pri otočných, doprava v „Na záver“ | §3.2 |
| 8 | S10 „na cent“ | `own` s prirážkou na 10 miest: zárubňa 195,0999999980; štart „Iba interiérové dvere“ presne 1 844,625 → engine **1 844,62** (Excel 1 844,63), odporúčanie 6 otočných 1 826,62 (presne 1 826,625) | podľa rozhodnutia k16 (bod 6) platí číslo enginu a zlatá sada ho obsahuje; je to **druhý skutočný prípad** – odporúčam v ďalšom kole rozhodnúť zaokrúhlenie predaja / MJ riadku `own` na 4 miesta pri `predajZCennika` (všetky stavy N3 by boli presné). Alternatíva bez zmeny enginu: `najkratsiaPrirazka` by pri 10 miestach zaokrúhľovala nahor (predaj ≥ cenník) – mení však seed 04 / 05 v testoch | engine, zápis do ODCHYLKY |
| 9 | R3 prepojenie 11 → 01 a 07 → 01 | 01 má dvere a špalety ako `kusy` bez miestností – `Prepojenie` (po miestnostiach) nesedí; 01 sa nemení (seed revíziu nemení, výstup stráži snímka) | odporúčania `zKonfiguratora` (existuje) + J-N3-2 zhoda počtov; smer „01 dostane návrh z 07 / 11“ nie (S5 – návrh definuje ten, kto ho dostáva, a 01 by potreboval novú revíziu) | odporúčania bez zhody |
| 10 | S7 „text pre AI nesmie výrazne zväčšiť predponu“ | agent (`lib/ai/agent.ts:78`) dáva bloky **všetkých zapnutých** dynamických modulov; 07 + 11 ≈ 0,6 tis. tokenov, 13 nových spolu odhadom 5 – 10 tis. | rozhodnutie naprieč skupinami: agent iba otvorený modul + moduly s výskytmi (alebo skrátený blok „iba názvy dlaždíc“ pre ostatné) | rast predpony |
| 11 | Excel – obložková zárubňa pri posuvných dverách | vzor ju má, púzdro je „bezobložkové“ | „Ešte sa hodí“ (vypnutá), otázka zadávateľovi | vypnutá |
| 12 | Excel – kovanie otočných dverí chýba | 01 vzoru ráta „Montáž kovania“ 3 ks, súčasť 01 je zapnutá | kľučka zapnutá (príklad 30 €); Excel E ju vypne | zapnutá |
| 13 | Excel režimy (`fixed` 482, 183, 195,10, 900,84) | konfigurátor dáva `own` s vlastnou prirážkou (S2) | prijať – predaj rovnaký na cent (okrem bodu 8) | `own` |
| 14 | k12 pravidlo dverí a púzdro | položka púzdra nemá slovo „púzdro“ | názov riadku „Stavebné púzdro …“ (dáta) | – |
| 15 | testy cenníka (§7.2) | počty a predaj zárubne sa zmenia | upraviť v A (DB) a B-ag (e2e) | – |

**Neoverené:** správanie obrazovky som odvodil z kódu, nič som nespustil (hlavičky „od … € za kus“, veta montáže,
`cenaZaKus` pri súprave, zhoda „dvere“ → Otočné v `silaZhody`, „pridaj vstupné dvere“ v k11 pravidle); test DB (počty položiek
Dverí 12, dve „Interiérové dvere“) poznám iba z testov; ceny nových položiek sú odhady; význam „PR - Mušľa WC“; „Upraviť
v tabuľke“ v ponuke pri dynamických Oknách; sprievodca (plán zo vzoru dáva do Dverí a Okien ručné položky vzoru – v novej
zákazke budú „Pôvodné položky“ ako pri 01 – 05); výkon (2 – 4 dlaždice, lacné).

### 9.1 Otázky pre zadávateľa (z dát sa nedajú zistiť)

1. **Montáž okien** – ráta ju dodávateľ okien jednou sumou za zákazku, alebo za okno? Konfigurátor ponúka obe; predvolené je
   „za každé okno“ s cenou 138,51 € (polovica vášho setu pri 2 oknách).
2. **„Kovanie – PR - Mušľa WC“** je kovanie posuvných dverí so zámkom WC? A kľučky k otočným interiérovým dverám – kupujete
   ich zvlášť (vo vzore chýbajú, 01 ráta ich montáž)? Konfigurátor dáva kľučku k otočným dverám s cenou „príklad“ 30 €.
3. **Posuvné dvere do bezobložkového púzdra** – patrí k nim obložková zárubňa (vo vzore je)? Konfigurátor ju ponúka ako
   „Ešte sa hodí“.
4. **Zárubňa 1970 × 600 (CPL 60 biela)** je jediná v cenníku – ponuka ju tak ukáže pri všetkých dverách. Chcete zárubne
   podľa šírky (60 / 70 / 80 / 90) ako samostatné položky, alebo zárubňu bez rozmeru?
5. **Ceny „príklad“** okien 2-krídlových (592,80 €), 1-krídlových (376,20 €), balkónových dverí (547,20 €), vnútorného
   parapetu (54,72 €) a kľučky (30 €) – nahradíte ich cenníkom dodávateľa? Marža nových okien je 14 % ako pri vašom okne.
6. **3-dielne okno v obývačke, 2-krídlové inde** – zodpovedá to vašim bytom, alebo chcete v štarte jeden typ všade?

---

## § Odchýlky pri stavbe – D2

Stavba kola k17, definičný balík D2 (vetva `k17-d2`). Zlatá sada vyšla **na cent presne podľa `sumy.mjs`** vo všetkých
stavoch §2.4 a §3.4 (07 A 3 233,28 · B 2 501,97 · C 4 137,87 · D 2 648,21 · Excel 2 078,69; 11 A 2 618,78 · B 1 844,62 ·
C 792,15 · D 3 518,02 · Excel 2 739,80) – v testoch aj nad cenníkom testovacej DB po naplnení.

| # | Návrh | Stavba | Prečo |
|---|---|---|---|
| 1 | §5.1 `naplnDefiniciu07`, `naplnDefiniciu11` v `definicie-seed.ts` (J-N3-8) | riadky registra `lib/data/jadro/naplnenie/okna.ts`, `dvere.ts` nad spoločným pomocníkom A2 (K5, U25); definície `lib/data/jadro/definicie/okna.ts`, `dvere.ts` nad `OdkazyNaplnenia` (`kat(…)` vidí aj nové položky) | rozhodnutie koordinátora K5 |
| 2 | §5.1 bod 4 – chybná zhoda počtov sa vynechá s hlásením | vlastný `vynechaj` riadku – `vynechajZhody` (`lib/data/jadro/naplnenie/zhody-poctov.ts`, spoločný pre 07 a 11): zhoda, ktorej `dlazdicaTam` v aktívnej 01 nie je, sa vynechá s vetou „porovnanie počtu „…“ s konfigurátorom 01 Stavba – práca“; zhoda, ktorej položku 01 cenník nemá (`kat(…, 'stavba-praca')` → null), sa do definície vôbec nedá (a pomocník ju zapíše medzi chýbajúce položky) | spoločný pomocník pozná iba odporúčania a prepojenia (MILNIK-1 A2) |
| 3 | §5.3 vlastná prirážka nových okien 0,14 „pri založení“ | dopočíta ju pomocník (`doplnVlastnePrirazky` z predaja „príklad“ 592,80 / 376,20 / 547,20 / 54,72) – výsledok rovnaký (0,1400000000) | `NovaPolozkaModulu.vlastnaPrirazka` netreba |
| 4 | §3.2 návrh otočných `miestnostiSoZnackou` (bez J-N3-1) | rovno `velicina: 'miestnostiSDverami'`, `znacka: 'izba'` (U9 je v jadre) – otvorená kuchyňa (0 dverí) návrh nedostane; štart bez miestnosti hovorí „miestnosť s dverami“ | návrh to uvádza „s J-N3-1“ |
| 5 | §5.2 údaje balkónových dverí „… vrátane vonkajšieho parapetu …“ | „6-komorový profil, trojsklo, cca 900 × 2200 mm“ | balkónové dvere vonkajší parapet nemajú (pri nich sa neponúka ani vnútorný) |
| 6 | §2.3 / §3.3 „položka bez ceny → riadok bez ceny“ | riadok bez ceny nesie názov zvolenej voľby („2-krídlové – Kuchyňa“) alebo názov súčasti („Kľučka – Spálňa“) – `{ material: true }` bez položky | správanie jadra (MAT bez snímky) |
| 7 | §2.3 štart bez miestností – „oba výskyty sa nevložia“ | `preskocene` má pri dvoch výskytoch tej istej veci jednu vetu (`pridajZoStartu` ich zlúči) | správanie jadra |
| 8 | J-N3-3 – J-N3-6 (frázy štartov, slová návrhu, `vPrikaze`) | sú v dátach definície (`RychlyStart.frazy`, `NavrhMnozstva.slova`, `ParameterCeny.vPrikaze` pri type okna) – pravidlá agenta stavia B-ag | U18 |
| 9 | testy | `lib/kalkulacia/konfigurator/okna.test.ts`, `dvere.test.ts` (zlatá sada, hraničné prípady), `lib/data/jadro/definicie/okna-dvere.test.ts` (overenie aj so zdrojmi 01 – 05, zod, štarty nad šablónami firmy, riadky registra, `vynechajZhody`), `snimka-07-11.test.ts` (odtlačky výstupu), `lib/data/sprava/definicie-okna-dvere.db.test.ts` (naplnenie, druhé bez zmeny, zmenená cena sa neprepíše, štarty nad vzorom, vzor 2 078,69 / 2 739,80 bez zmeny); prípravky `lib/testy/okna.ts`, `dvere.ts`, `snimka-vystupu.ts` | §7.1 – snímka je v jednom súbore pre oba moduly |

Existujúce testy (§7.2): počty v `konfigurator.db.test.ts`, `cennik.db.test.ts`, `import.db.test.ts` urobil A2 nezávislé
od registra (K6). Po zlúčení D2 upravil najmenšou zmenou ešte: `konfigurator.db.test.ts` (test seedu 04 overuje
vlastné prirážky iba pri 01 – 03 – 07 a 11 ich majú), `e2e/k4-sprava-cennik.spec.ts` (riadky „Plastové“ – balkónové
dvere nie sú „Plastové okno“; počty „plast“ / „plastove“ z dát) a v oboch `e2e/k4-sprava-{cennik,konfiguratory}.spec.ts`
regulárny výraz počtu („polož(ka|ky|iek)“ – Okná majú 7 položiek).

## § Stav po kole k17

Postavené a zlúčené v kole k17 (28. 11. 2026) – definícia, naplnenie, obrazovka, Správa a agent podľa tohto návrhu
s odchýlkami vyššie a v `docs/KOLO-K17.md`; zhrnutie kola, čo je odložené (K9) a merania: `docs/ODCHYLKY.md` „Kolo k17“.
