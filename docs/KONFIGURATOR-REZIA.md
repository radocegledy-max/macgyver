# Dynamický konfigurátor 18 „Režijné náklady“ – návrh stavby (kolo k17, skupina N6)

Stav k 28. 11. 2026. Zadanie: `…/podklady/k17/NAVRH-N6.md` (koncept R1 – R5) a spoločná časť
`…/podklady/k17/SPOLOCNE-NAVRH.md` (S1 – S14). Stavia sa na jadre 01 – 05 (`docs/KONFIGURATOR-DYNAMICKY.md` = 01,
`…-MATERIAL.md` = 02, `…-ZDRAVOTECHNIKA.md` = 03, `…-ELEKTROINSTALACIA.md` = 04, `…-PODLAHA.md` = 05 vrátane §10.1
a §11). Kód som čítal vo worktree `k17-n6` (= `main` a4cc3a3); dáta z kópie ostrej databázy cez `q.sh` (iba SELECT)
a z Excelu firmy (`docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx`, hárok „Režijne náklady“). Nič som nespúšťal okrem
vlastných skriptov v `…/podklady/k17/n6/` (`sumy.mjs` – kontrolné sumy, `tokeny.mjs` – dĺžka textu pre AI,
`excel.py` – čítanie hárku, `vzor-obsah.json` – položky vzorovej zákazky z kópie). Čo je označené **neoverené**, som
v kóde nedohľadal alebo by to treba vyskúšať.

Skratky:
- **činnosť** – jedna z 21 položiek cenníka modulu 18 (koordinácia / dohľad, MJ hod) = jedna dlaždica;
- **väzba** – nové pole dlaždice `kZakazke`: k čomu v zákazke činnosť patrí (napr. Okná);
- **obsah modulu** – zapnutý konfigurátor zákazky má aspoň jednu započítanú položku s kladným množstvom (generovanú
  aj ručnú – „Pôvodné položky“);
- **doplnenie** – pás „Podľa zákazky ešte chýba …“, keď réžia už niečo má a v zákazke pribudlo niečo, k čomu patrí;
- **generický konfigurátor** – starý tabuľkový konfigurátor pre modul bez definície (sekcie ako kroky, karty
  položiek z cenníka, zostavy, „z výmery“).

---

## 1. Zhrnutie

**Čo sa stavia**
- 18 je dynamický konfigurátor na tom istom jadre (S1): definícia `modulKod = 'rezijne-naklady'`, 5 krokov podľa etáp
  stavby, **21 dlaždíc = 21 činností** (zdroj `kusy`, MJ hod, predvolené hodiny z Excelu, cena = položka cenníka,
  riadok = názov položky cenníka, profesia do riadku cez `udajeDoRiadku`). **Generátor, strážca, operácie ani
  ukladanie sa nemenia** – riadky réžie sú obyčajné kusové dlaždice (ako „Parapety“ v 01).
- Nové je to, čo robí réžiu „podľa zákazky“ bez odklikávania 21 riadkov – šesť malých všeobecných schopností jadra
  (§3), všetky riadené tvarom definície, všetky iba na čítanie (S5):
  1. **väzba dlaždice na obsah zákazky** (`Dlazdica.kZakazke`) – „hodí sa, keď je v zákazke Okná“ alebo „… položka
     Stavby – práca, ktorej názov začína ‚nivel‘“; vyhodnotí sa nad položkami ostatných modulov (aj „Pôvodné
     položky“ z Excelu), nie nad ich definíciami;
  2. **rýchly štart „Podľa zákazky“** (`RychlyStart.podlaZakazky`) – pridá každú dlaždicu, ktorej väzba platí
     (vzor `vsetkyZPrace` z 02);
  3. **pás doplnenia** – keď réžia niečo má a v zákazke pribudlo niečo nové: „Podľa zákazky ešte chýba réžia:
     Osádzanie okien (okná) · 2 hod“ + „Doplniť · 70 €“; dlaždicu, ktorú rozpočtár odobral, už neponúkne;
  4. **súvislosti zákazky** – „Osádzanie okien je v réžii, ale v zákazke chýba, čoho sa to týka: okná.“ (panel
     Agent, Kontrola pred odoslaním; nič neblokuje);
  5. **súčty v hodinách** (`sucetMnozstva: { mj: 'hod' }`) – „4 hod · 140 €“ na dlaždici, „8 hod · 280 €“ v páse
     krokov, „52 hod · 1 820,00 €“ v rozpočte naživo a na karte štartu;
  6. **frázy agenta pri dlaždici a štarte** + počet s jednotkou za názvom („pridaj dohľad pri osádzaní okien
     3 hodiny“ – vypnutú pridá, zapnutej nastaví).
- Seed: definícia 18, **0 nových položiek, 0 cien „príklad“, 0 vlastných prirážok** (17,50 × (1 + 1,0) = 35,00 – predaj
  cenníka sedí s prirážkou modulu), 2 rýchle štarty, 5 nových ikon. Bez SQL migrácie.
- **R4 – testy generického konfigurátora:** po k17 nemá žiadny z 18 modulov tabuľkový konfigurátor. Odporúčam jeden
  pomocník `bezDefinicie(kody)` (dočasne `nastavenie_modulu.definicia_id = null`, vráti obnovu – vzor
  `docasnaPolozkaCennika` a `konfigurator.db.test.ts:557`), ktorým si testy generického konfigurátora, zostáv a výmer
  samy pripravia modul bez definície. `GENERICKY = 'rezijne-naklady'` ostáva. Zoznam všetkých dotknutých testov
  (18 aj 06 – 17) je v §6.3 – §6.5.

**Čo sa nestavia:** škálovanie hodín podľa plochy alebo počtu kusov (R2 – §2.2.4), tretí rýchly štart (§2.1.2), živá
väzba na iné konfigurátory (hodiny sa po pridaní samy nemenia – S5), prevod „Pôvodných položiek“ na voľby (precedens
R14 v 05), réžia pre 06 Kamenárstvo, 08 Kovovýrobu a 17 Klimatizácie (Excel ju nemá – otázka §8.2), zjednotenie s
pravidlami réžie sprievodcu (`lib/ai/rozsah-odhadu.ts` – §8.1 bod 8), zrušenie generického konfigurátora.

**Najväčšie riziká**
1. **Testy generického konfigurátora** – po seede definícií 06 – 18 padne ~25 E2E a DB testov naraz (§6.3 – §6.4),
   nielen tie s `GENERICKY`: aj tie, ktoré berú ako tabuľkový Batérie / sanita (SANITA), Čalúnenie, Okná, Dvere.
   Pomocník a úpravy testov musia prísť **v tej istej dávke ako seed definícií**, inak je fáza B červená.
2. **Väzby cez názvy položiek iných skupín** – väzba „Kladenie dlažby“ ↔ 09 („dlazb“, „obklad“), „Bezpečnostné dvere“
   ↔ 11 („bezpecnost“, „vstupn“), „Tieniaca technika“ ↔ 16 („kolajnic“, „zaves“ …) predpokladá, že definície N1, N3,
   N5 vyrobia riadky s takými slovami v predmete alebo sekcii. Vo vzorovej zákazke platí všetkých 20 väzieb (`sumy.mjs`);
   pre nové definície to musí strážiť test nad ich zlatými sadami (§6.1 bod 6).
3. **Duplicita s „Pôvodnými položkami“** – zákazka z Excelu (vzor, kópie, sprievodca) má 21 ručných riadkov réžie;
   štart pridá 21 generovaných vedľa nich (rovnako ako 01 – 05 dnes). Rozpočtár ich odoberie „Odobrať všetky“.

---

## 2. Konfigurátor 18 „Režijné náklady“

### 2.1 Ako to vidí rozpočtár (S12)

Obrazovka je `SkladanieDynamicke` (rám, nadpis „Režijné náklady“, Vrátiť, ⋯) **bez pásu miestností** (`pasMiestnosti`
vráti `ukaz: false` – definícia nemá zdroj z miestností; `pohlad.ts:1276`). Réžia miestnosti nepotrebuje (S4): zákazka
bez miestností funguje úplne rovnako.

#### 2.1.1 Kroky

| # | Krok (pás krokov) | Otázka (nadpis kroku) | Dlaždice | Zvyčajne |
|---|---|---|---|---|
| 1 | Búranie a rozvody | Na čo bude treba dohliadať pri búraní a rozvodoch? | Demontáž elektroinštalácie · Demontáž vodoinštalácie · Búracie práce · Vymeranie vývodov vody · Vymeranie elektrických vývodov | 8 hod · 280 € |
| 2 | Stavba a povrchy | Ktoré stavebné práce budete koordinovať a kontrolovať? | Murárske práce · Stierky a maľovanie · Príprava podlahy a nivelizácia · Kladenie dlažby a obkladu · Kladenie podlahy | 14 hod · 490 € |
| 3 | Okná a dvere | Pri osádzaní čoho budete na stavbe? | Osádzanie okien · Bezpečnostné dvere · Stavebné púzdro | 6 hod · 210 € |
| 4 | Nábytok a vybavenie | Pri čom budete pri nábytku a vybavení? | Zameranie nábytku · Montáž nábytku · Elektrika v nábytku a spotrebiče · Tieniaca technika · Mobiliár | 16 hod · 560 € |
| 5 | Odovzdanie | Čo patrí k dokončeniu a odovzdaniu? | Dokončovacie práce · Vypínače a svietidlá · Odovzdanie stavby | 8 hod · 280 € |

Každý krok má na konci „+ Vlastná činnosť“ (`vlastnaPraca: true`, `texty.vlastnaPraca = 'Vlastná činnosť'`) – napr.
„Dohľad pri montáži klimatizácie, 2 hod“. Pás krokov ukazuje pri kroku s výberom „8 hod · 280 €“ (dnes „počet
výskytov · suma“ – mení sa iba pri `sucetMnozstva`, §3 J-N6-5).

#### 2.1.2 Prázdna réžia – „Začnite jedným klikom“ (dve karty)

| Karta | Ikona | Popis na karte | Druhý riadok | Klik |
|---|---|---|---|---|
| **Podľa zákazky** | `prepoj` | „33 hod · 1 155 €“ (zákazka §2.4 stav C) | tichý: „Podľa: Stavba – práca, Zdravotechnika, Elektroinštalácia, Podlaha“ (konfigurátory, ktorých obsah niečo pridal, v poradí modulov) | pridá všetky dlaždice, ktorých väzba platí, s predvolenými hodinami |
| **Celá rekonštrukcia ako vo vzore** | `domov` | „52 hod · 1 820 €“ | – | pridá všetkých 21 činností s hodinami z Excelu |

- Zákazka, ktorá okrem réžie nič nemá: „Podľa zákazky · 1 hod · 35 €“ a druhý riadok „V zákazke zatiaľ nie je nič
  iné – pribudne iba odovzdanie stavby.“ (karta nie je stíšená – odovzdanie má zmysel vždy).
- Oznam po kliku (existujúci vzor štartov): „Pridané: 14 činností · 33 hod“ s Vrátiť; obrazovka ostane na kroku 1.
- **Tretí štart nenavrhujem.** Každá podmnožina, ktorá dáva zmysel pre bežný byt (iba kúpeľňa, iba zariadenie,
  iba podlahy), vyjde zo štartu „Podľa zákazky“ sama (stavy D, E v §2.4); štart „Iba zariadenie bytu“ by duplikoval
  krok 4. S6 dovoľuje 2 – 3 štarty.

#### 2.1.3 Dlaždica činnosti

- **Vypnutá:** ikona, názov („Vymeranie elektrických vývodov“), pod ním „4 hod · 140 €“ (predvolené hodiny × cena
  odhadom enginu – §3 J-N6-5; dnes by tam bolo „35,00 € / hod“), vpravo „+“.
- **Klik na hlavičku** = zapnutie s predvolenými hodinami (`prepniDlazdicu`, existuje). Zapnutá: ✓, „4 hod ·
  140,00 €“, telo: počítadlo **„− 4 + hod“** (min. 1, iba celé hodiny – `nastavKusy`, existuje) a päta „4 hod ×
  [35,00 €] … 140,00 €“ (`PoleCeny`, prepis ceny so „Uložiť do Správy“ pre Admina – existuje). Druhý klik na
  hlavičku dlaždicu vypne (hodiny si pamätá) – Vrátiť / Ctrl Z, žiadna otázka.
- **Tichá veta** v tele zapnutej dlaždice, keď jej väzba neplatí: „V zákazke zatiaľ chýba, čoho sa to týka: okná.“
  (text `co` z väzby; dlaždica „Odovzdanie stavby“ má väzbu `vzdy` a vetu nikdy).
- Prístupné názvy počítadla pri MJ hod: „O hodinu menej – Osádzanie okien“, „O hodinu viac – …“, pole „Hodiny –
  Osádzanie okien“ (dnes „O kus menej“ – zmena iba pri MJ `hod`, 01 – 05 ju nemajú).

#### 2.1.4 Pás doplnenia (réžia už niečo má)

Nad dlaždicami **každého** kroku (to isté miesto ako `PasPrepojenia` v 05, vzhľad `Odporucania`), iba pri úpravách:

- jedna chýbajúca: „Podľa zákazky ešte chýba réžia: Osádzanie okien (okná) · 2 hod.“ – vedľajšie tlačidlo
  **„Pridať · 70 €“**;
- viac: „Podľa zákazky ešte chýba réžia k: okná, vstavaný nábytok – Osádzanie okien, Zameranie nábytku, Montáž nábytku
  · 12 hod.“ – **„Doplniť · 420 €“**.
- Ponúkne iba dlaždice, ktorých väzba platí a ktoré v réžii **nemajú žiadny stav** (rozpočtár ich nikdy nepridal ani
  neodobral) – odobratá činnosť sa nevracia. Po kliku oznam „Pridané: Osádzanie okien · Vrátiť“, pás zmizne.
- Tlačidlo je vedľajšie (hlavné tlačidlo obrazovky ostáva „Ďalej“ – rovnako ako pás prepojenia v 05).

#### 2.1.5 Rozpočet naživo, lišta, Čitateľ

- Rozpočet naživo po krokoch (predvolené – nie `rozpocetPoSekciach`): skupiny „Búranie a rozvody · 8 hod ·
  280,00 €“, riadky „Koordinácia prác a dohľad pri demontáži elektro zariadení · 1 hod × 35,00 € · 35,00 €“ s ✕
  (odoberie výskyt = vypne dlaždicu, oznam s Vrátiť – existuje); súčet modulu „**52 hod · 1 820,00 €**“. „Pôvodné
  položky (21) · 1 820,00 €“ zákazky z Excelu ostávajú ako dnes.
- Spodná lišta: „V tomto konfigurátore 14 položiek · 33 hod · 1 155,00 €“ (od 768 px; na 390 px bez hodín –
  hodiny sú v hárku rozpočtu); „Ďalej: Ponuka“.
- Čitateľ vidí iba zapnuté dlaždice s hodinami na čítanie (bez štartov, pásu, počítadla); odoslaná verzia rovnako.

#### 2.1.6 Príklad (zákazka C z §2.4: 01 Kompletná rekonštrukcia, 03, 04, 05)

Rozpočtár príde na réžiu ako posledný konfigurátor → karta „Podľa zákazky · 33 hod · 1 155 €“ → klik → kroky „8 hod ·
280 €“, „14 hod · 490 €“, „3 hod · 105 €“ (iba Bezpečnostné dvere – v 01 je ich osadenie), krok 4 prázdny, „8 hod ·
280 €“. Zníži „Dokončovacie práce“ z 5 na 3 hodiny dvoma „−“ → „31 hod · 1 085,00 €“. Neskôr pridá v zákazke Okná →
vráti sa na réžiu → pás „Podľa zákazky ešte chýba réžia: Osádzanie okien (okná) · 2 hod“ → „Pridať · 70 €“.

#### 2.1.7 Šírky

- **1 440:** obsah + pravý stĺpec rozpočtu naživo; dlaždice v mriežke ako 01 (jednoduchá dlaždica nie je cez celý
  riadok – `jeZlozita` je false: bez parametrov, opakovania, miestností); štarty dve vedľa seba.
- **1 024:** rozpočet v dialógu (tlačidlo v lište), dlaždice v dvoch stĺpcoch, pás doplnenia s tlačidlom pod textom.
- **390:** dlaždice v jednom stĺpci, počítadlo − / + ciele 44 px (existuje), štarty pod sebou, hárok rozpočtu od spodu
  (`Dialog vzhlad="harok"`), bez vodorovného pretečenia ani s dlhým názvom „Elektrika v nábytku a spotrebiče“.

### 2.2 Definícia

#### 2.2.1 Definícia ako celok

| Pole | Hodnota | Prečo |
|---|---|---|
| `modulKod` | `rezijne-naklady` | |
| `predajZCennika` | `true` | S2; žiadna položka nemá vlastnú prirážku → všetky riadky `inherit` s prirážkou modulu 1,0 |
| `udajeDoRiadku` | `true` | profesia (`udaje.profesia`) ide do riadku → ponuka a XLSX (stĺpec C „profesia“, `KONFIGURACIA_HARKOV`) ako Excel a vzorová zákazka (`zostav.test.ts:171`) |
| `sucetMnozstva` *(nové)* | `{ mj: 'hod' }` | súčty a hlavičky v hodinách (J-N6-5) |
| `prepisPodlaPolozky`, `zlucitRiadky`, `rozpocetPoSekciach` | chýbajú | 21 rôznych položiek, každá raz; rozpočet po krokoch |
| `texty` | `vsetkyMiestnosti: 'celý byt'`, `vlastneMnozstvo: 'vlastné množstvo'`, `bezMiestnosti: 'bez miestnosti'`, `vlastnaPraca: 'Vlastná činnosť'` | povinné texty (miestnosti sa nepoužijú) |
| `kroky[].sekcia` | `'Práca'` (všetkých 5) | jediná sekcia cenníka aj Excelu |
| `kroky[].odporucania` | `[]` | doplnenie robí pás (§2.1.4), nie 21 odporúčaní |
| `kroky[].detaily` | `null` | |

#### 2.2.2 Kroky a dlaždice

Spoločné pre všetkých 21: `mj: 'hod'`, `sekcia: null` (= Práca), `nazovHlavnej: 'Koordinácia'`, `mnozstvo: { druh:
'kusy', predvolene: <hod> }`, `cena: { druh: 'katalog', katalog: ‹názov položky› }`, `parametre: []`, `sucasti: []`,
`nazovRiadku: [{ material: true }]` (názov položky cenníka zo snímky – k16 §2.3), `opakovanie: null`,
`skupinaMiestnosti: null`, `odpocty: []`, `navrhMnozstva: null`, `novyVyskyt: {}`. Pravidlo (číslo) = predvolené
hodiny – upraviteľné v zákazke počítadlom a v Správe poľom „Predvolené množstvo“ (existuje,
`ZakladDlazdice.tsx:311`). Excel = riadok hárku (D7 – D27).

| Krok | id | Dlaždica (názov) | Ikona | Hod | Položka cenníka (= riadok) | Profesia | Excel |
|---|---|---|---|---|---|---|---|
| `rozvody` | `demElektro` | Demontáž elektroinštalácie | `zasuvka` | 1 | Koordinácia prác a dohľad pri demontáži elektro zariadení | elektrikári | r. 7 |
| | `demVoda` | Demontáž vodoinštalácie | `rura` | 1 | Koordinácia prác a dohľad pri demontáži vodoinštalačného zariadenia | vodári | r. 8 |
| | `buranie` | Búracie práce | `buranie` | 1 | Koordinácia prác a dohľad pri búracích a demontážnych prácach | stavbári | r. 9 |
| | `vyvodyVoda` | Vymeranie vývodov vody | `rozvody` | 1 | Vymeranie a zakreslenie vývodov vody, odpadu a koordinácia prác | vodári | r. 12 |
| | `vyvodyElektro` | Vymeranie elektrických vývodov | `kabel` | 4 | Vymeranie a zakreslenie elektroinštalačných vývodov a koordinácia prác | elektrikári | r. 13 |
| `stavba` | `murovanie` | Murárske práce | `tehly` | 4 | Koordinácia a kontrola stavby, etapa murárske práce | stavbári | r. 10 |
| | `povrchy` | Stierky a maľovanie | `valcek` | 2 | Koordinácia a kontrola stavby (povrchy) | stavbári | r. 14 |
| | `nivelizacia` | Príprava podlahy a nivelizácia | `vodovaha` | 2 | Koordinácia a kontrola pri príprave povrchu podlahy a zameranie (nivelizácia) | podlahári | r. 15 |
| | `dlazba` | Kladenie dlažby a obkladu | `dlazba` | 3 | Koordinácia a kontrola pri kladení dlažby | stavbári | r. 16 |
| | `podlaha` | Kladenie podlahy | `parkety` | 3 | Koordinácia a kontrola pri kladení podlahy | podlahári | r. 17 |
| `oknaDvere` | `okna` | Osádzanie okien | `okno` | 2 | Koordinácia prác a dohľad pri osádzaní okien | oknári | r. 11 |
| | `bezpDvere` | Bezpečnostné dvere | `zamok` | 3 | Koordinácia prác a dohľad pri osádzaní bezpečnostných dverí | montážnici dverí | r. 19 |
| | `puzdro` | Stavebné púzdro | `posuv` | 1 | Koordinácia prác a dohľad pri osádzaní stavebného púzdra | stavbári | r. 20 |
| `nabytok` | `zameranie` | Zameranie nábytku | **`meter`** *(nová)* | 3 | Dohľad pri zameraní nábytku | stolári | r. 18 |
| | `montazNabytku` | Montáž nábytku | **`nabytok`** *(nová)* | 7 | Dohľad pri montáži nábytku | stolári | r. 23 |
| | `spotrebice` | Elektrika v nábytku a spotrebiče | `umyvacka` | 1 | Dohľad pri montáži elektriky v nábytku a spustení spotrebičov do prevádzky | elektrikári | r. 24 |
| | `tienenie` | Tieniaca technika | `garniza` | 2 | Tieniaca technika zameranie a inštalácia | – | r. 25 |
| | `mobiliar` | Mobiliár | **`sedacka`** *(nová)* | 3 | Mobiliár dodanie a inštalácia | – | r. 26 |
| `odovzdanie` | `finalizacia` | Dokončovacie práce | **`prilba`** *(nová)* | 5 | Dohľad pri finalizovaní stavby a ukončovacích prácach | stavbári | r. 21 |
| | `finalElektro` | Vypínače a svietidlá | `vypinac` | 2 | Dohľad pri finalizovaní stavby a ukončovacích prácach (vypínače, svietidlá) | elektrikári | r. 22 |
| | `odovzdanie` | Odovzdanie stavby | **`protokol`** *(nová)* | 1 | Odovzdanie stavby, preberacie protokoly a revízne správy | – | r. 27 |

Spolu 52 hod (Excel D3 `=SUM(D7:D27)`). Poradie riadkov v zákazke je poradie krokov (1, 2, 3, 6, 7, 4, 8 – 11, 5, 13,
14, 12, 17 – 20, 15, 16, 21 v číslach Excelu), nie poradie hárku – sumy to nemení (§2.9).

**Prečo 21 dlaždíc, nie zlúčené** (koncept to pripúšťal): (1) každá činnosť má vlastnú položku cenníka, profesiu
a hodiny – zlúčenie do dlaždice so súčasťami („Elektro: demontáž 1 h, vývody 4 h, finalizácia 2 h“) by hodiny skrylo
do riadkov súčastí, ktoré sa dnes nedajú upraviť počítadlom (`StavSucasti.mnozstvo` je pole, nie počítadlo) a ktoré
patria do rôznych etáp (krokov); (2) väzby sú rôzne aj v rámci profesie (demontáž elektro ↔ 04, dokončenie elektro ↔
04 alebo 10, elektrika v nábytku ↔ 14 alebo 13); (3) agent a skript pomenujú činnosť priamo („pridaj montáž nábytku
5 hodín“); (4) rozpočtár neklikne 21-krát – na to je štart „Podľa zákazky“ a pás doplnenia. Kroky s 3 – 5 dlaždicami
sú kratšie ako kroky 01.

#### 2.2.3 Väzby (R1) – presné mapovanie všetkých 21

`ObsahModulu = { modul, predmet?, sekcia?, okrem?, co }` (§3 J-N6-1); položka sedí, keď (predmet chýba alebo predmet
obsahuje niektorý zo začiatkov slov) **a** (sekcia chýba alebo názov sekcie obsahuje niektorý) **a** predmet nemá
žiadny zo `okrem`; normalizácia bez diakritiky a interpunkcie ako `lib/ai/text.ts` `normalizuj`, zhoda **začiatku
slova** ako `zodpoveda` v `lib/ai/suvislosti.ts:336`. Väzba platí, keď sedí aspoň jeden obsah (OR). Moduly: 01
`stavba-praca`, 03 `zdravotechnika`, 04 `elektroinstalacia`, 05 `podlaha`, 07 `okna`, 09
`baterie-sanita-obklad-dlazba-radiatory`, 10 `svietidla`, 11 `dvere`, 13 `vstavany-nabytok`, 14 `elektrospotrebice`,
15 `calunenie`, 16 `mobiliar`.

| Dlaždica | Väzba (OR) – `co` v zátvorke | Vo vzorovej zákazke platí cez (prvá zhoda, `sumy.mjs`) |
|---|---|---|
| demElektro | 04 (elektroinštalácia) | 04 „CYKY 3Cx2,5“ |
| demVoda | 03 (zdravotechnika) · 09 (batérie a sanita) | 03 „Izolácie tepelné …“ |
| buranie | 01 sekcia `prace burac` (búracie práce) · 01 predmet `demont`, `odstran`, `buran`, `vybur` (búracie práce) | 01 „Demontáž časti nenosných murovaných stien …“ |
| vyvodyVoda | 03 (zdravotechnika) | 03 |
| vyvodyElektro | 04 (elektroinštalácia) | 04 |
| murovanie | 01 sekcia `prace murar` (murárske práce) | 01 „Murovanie do hrúbky 50 mm“ |
| povrchy | 01 sekcia `prace maliar` (maľovanie) · 01 predmet `stierk` (stierky) | 01 „Penetrovanie maliarske, steny“ |
| nivelizacia | 01 predmet `nivel` (nivelizácia) · 05 (nová podlaha) | 01 „Nivelizácia do hr. 3 mm“ |
| dlazba | 01 predmet `dlazb`, `obklad` okrem `demont`, `odstran` (dlažba alebo obklad) · 09 predmet `dlazb`, `obklad` (dlažba alebo obklad) | 01 „Pokládka dlažby 60 x 60cm“ |
| podlaha | 05 (nová podlaha) · 01 predmet `plavajuc` (plávajúca podlaha) | 05 „Podlaha laminátová HOME Classic …“ |
| okna | 07 (okná) | 07 „Plastové okno 3-dielne DESIGN …“ |
| bezpDvere | 11 predmet `bezpecnost`, `vstupn` · 11 sekcia `vstupn` · 01 predmet `bezpecnost` (bezpečnostné dvere) | 11 „Vstupné dvere bezpečnostné – plné bezfalcové …“ |
| puzdro | 11 predmet `puzdr` · 11 sekcia `puzdr` · 01 predmet `puzdr` (stavebné púzdro) | 11 „Interiérové dvere posuvné do púzdra …“ |
| zameranie | 13 (vstavaný nábytok) | 13 „01_CHODBOVÁ SKRINKA …“ |
| montazNabytku | 13 (vstavaný nábytok) | 13 |
| spotrebice | 14 (spotrebiče) · 13 (vstavaný nábytok) | 14 „Vstavaná umývačka riadu 45 …“ |
| tienenie | 16 predmet `kolajnic`, `zaves`, `zaluz`, `rolet`, `tienia`, `garniz` · 01 predmet `garniz` · 07 predmet `zaluz`, `rolet`, `tienia` (tieniaca technika) | 16 „Koľajnice – Kovová koľajnica Giada …“ |
| mobiliar | 16 (mobiliár) · 15 (čalúnenie) | 16 „Jedálenský stôl …“ |
| finalizacia | 01 (stavebné práce) | 01 |
| finalElektro | 04 (elektroinštalácia) · 10 (svietidlá) | 04 |
| odovzdanie | `{ vzdy: true }` | – |

Rozdiely od konceptu (zdôvodnené v §8.1): „Tieniaca technika“ má väzbu (koncept: iba ručne) – vzorová zákazka má
garniže (01) aj koľajnice (16), takže „Podľa zákazky“ nad vzorom dá presne Excel (52 h); „Demontáž elektro“ je iba 04
(koncept: 01 búranie / 04) – bez novej elektroinštalácie sa staré zariadenia elektrikári nedemontujú, búranie má
vlastnú činnosť; „Kladenie dlažby“ berie aj obklad (Excel rátal obkladačské práce 01 do tej istej činnosti – iná
činnosť pre obklad v cenníku nie je). Väzby iných skupín (09, 11, 16, 07) sú opísané z cenníka a vzorovej zákazky; po
stavbe ich definícií ich overí test (§6.1 bod 6).

#### 2.2.4 Hodiny podľa rozsahu (R2) – odporúčam pevné zvyčajné hodiny

Zvážil som tri pravidlá a žiadne neodporúčam:

| Pravidlo | Čo by dalo | Prečo nie |
|---|---|---|
| úmerne ploche bytu (52 h pri 68,43 m² vzoru) | byt 40 m² → 30,4 h, 100 m² → 76 h | hodiny dohľadu sú návštevy stavby, nie m² – kúpeľňa 4,3 m² by mala 3 h (dnes 11 h v stave D, čo zodpovedá 5 návštevám); desatinné hodiny, ktoré počítadlo nevie (`nastavKusy` zaokrúhli na celé) |
| podľa počtu kusov (okná 2 ks → 2 h, dvere …) | 6 okien → 6 h | Excel to nepotvrdzuje: 2 okná = 2 h, 1 bezpečnostné dvere = 3 h, 1 púzdro = 1 h; osádzanie 6 okien je jeden deň dohľadu, nie šesť |
| pásma „malá / bežná / veľká stavba“ | násobok 0,75 / 1 / 1,5 | ďalšia otázka a nová schopnosť (zvyčajné hodiny podľa pásma plochy) bez dát firmy – rozpočtár by nevedel, odkiaľ číslo je |

**Odporúčanie:** pevné zvyčajné hodiny z Excelu, ktoré firma nastaví raz v Správe (pole „Predvolené množstvo“
dlaždice), na dlaždici viditeľné pred klikom („4 hod · 140 €“) a v zákazke upraviteľné jedným „−“ / „+“. Väzby už
rozsah riešia hrubo (kúpeľňa nemá murárske, okná, nábytok). Ak zadávateľ povie pravidlo, dá sa doplniť neskôr
čipom návrhu ako „podľa okien: 4“ (`navrhMnozstva` – existuje pre kusy) – otázka §8.2.

### 2.3 Generátor – hraničné prípady

Generátor sa **nemení** – riadok réžie je hlavný riadok kusovej dlaždice: `q = kusy ?? predvolene`, cena z položky
(`inherit`, nákup zo snímky, predaj = nákup × (1 + prirážka modulu)), `udaje` zo snímky (`udajeDoRiadku`, k16).
Väzby, štart „Podľa zákazky“ ani doplnenie do `VstupGenerovania` nevstupujú (S5) – strážca (`overenie.ts`) a
zosúladenie ich nevidia.

| Prípad | Správanie |
|---|---|
| zákazka bez miestností / miestnosť bez rozmerov / zaniknutá miestnosť | nič sa nemení – réžia miestnosti nečíta |
| zákazka bez iných konfigurátorov | „Podľa zákazky“ = iba Odovzdanie stavby (1 hod · 35 €); pás doplnenia neukáže nič |
| iný modul zapnutý, ale prázdny / iba položky mimo súčtu / bez množstva | jeho obsah sa nepočíta (väzba neplatí); pribudne pás, keď dostane položku s množstvom |
| iný modul vypnutý v kroku 1 | jeho položky sa nepočítajú (ako engine) |
| modul s „Pôvodnými položkami“ z Excelu | počítajú sa (vzorová zákazka: všetkých 20 väzieb platí) |
| vypnutý riadok (✕ v rozpočte, klik na hlavičku) | `odoberVyskyt` → dlaždica vypnutá s pamäťou hodín; pás doplnenia ju **neponúkne** (má stav) |
| položka bez ceny (iná firma bez položky v cenníku) | seed dá dlaždici `cena: ziadna` + hlásenie (`chybajucePolozky`); dlaždica „bez ceny“, päta s „doplňte“ (`PoleCeny`), Kontrola pred odoslaním ju nájde |
| vlastná voľba | žiadne parametre → nie je; „Vlastná činnosť“ v kroku (`VlastnaDlazdica`, zdroj kusy) |
| viac výskytov | `opakovanie: null` – jeden výskyt; druhý dohľad tej istej činnosti = viac hodín, iný = vlastná činnosť |
| prirážka zákazky iná ako 1,0 (rozpočtár ju zmení v Skladaní) | `inherit` – 52 hod × 17,50 × 1,8 = 1 638,00 € (`sumy.mjs` A2) |
| Admin zmení predvolené hodiny v Správe | nová revízia; rozpracované zákazky ostanú pri pripnutej (ako 01 – 05) |
| dlaždica skrytá v Správe | štart ani pás ju nepridajú; zákazka, ktorá ju má, si ju nechá (`skryta`, existuje) |
| zmena v inom module počas otvorenej réžie | nedeje sa (jedna obrazovka); obsah sa prepočíta pri návrate (obchod) |

**Čo testovať:** iba nové čisté funkcie (§3) a výstup definície 18 nad zlatou sadou (§2.4); 01 – 05 strážia
`snimka-0102`, `snimka-03`, `snimka-04` a zlaté sady 05 bez prepísania.

### 2.4 Zlatá sada a kontrola Excelu (S10)

Nezávislý prepočet `…/podklady/k17/n6/sumy.mjs` (BigInt, škála 4, ROUND_HALF_UP; väzby nad položkami vzorovej
zákazky z kópie `vzor-obsah.json` a nad riadkami štartov 01 – 05 opísanými z definícií). Nákup 17,5000, prirážka
modulu 1,0 → predaj 35,0000 / hod. Zákazky C a D nad `MIESTNOSTI_VZORU_01` (miestnosti réžia nečíta – rozhodujú
riadky 01 – 05; v teste ich vyrobí skutočný generátor 01 – 05, nie opis).

| Stav | Riadky | Hod | Spolu bez DPH | Dlaždice |
|---|---|---|---|---|
| A štart „Celá rekonštrukcia ako vo vzore“ (akákoľvek zákazka) | 21 | 52 | **1 820,00 €** | všetky |
| A2 to isté pri prirážke zákazky 0,8 | 21 | 52 | 1 638,00 € | všetky |
| B „Podľa zákazky“ nad vzorovou zákazkou (17 modulov z Excelu, „Pôvodné položky“) | 21 | 52 | **1 820,00 €** | všetky |
| C „Podľa zákazky“ – 01 Kompletná rekonštrukcia bytu, 02 Materiál ku všetkým prácam, 03 Kompletná zdravotechnika bytu, 04 Kompletná elektroinštalácia bytu, 05 Laminát do izieb | 14 | 33 | **1 155,00 €** | kroky 1 a 2 celé, bezpDvere, finalizacia, finalElektro, odovzdanie |
| D „Podľa zákazky“ – 01 Kúpeľňa, 03 Iba kúpeľňa a WC | 5 | 11 | 385,00 € | demVoda, vyvodyVoda, dlazba, finalizacia, odovzdanie |
| E „Podľa zákazky“ – zariadenie (10, 12 – 16 zo vzoru) | 7 | 19 | 665,00 € | krok 4 celý, finalElektro, odovzdanie |
| F „Podľa zákazky“ – prázdna zákazka | 1 | 1 | 35,00 € | odovzdanie |
| G stav C + pás doplnenia po pridaní 07 Okná | 15 | 35 | 1 225,00 € | C + okna |
| H stav C, Murárske práce 6 hod, Bezpečnostné dvere odobraté | 13 | 32 | 1 120,00 € | |

Kroky stavu A: 8 / 14 / 6 / 16 / 8 hod = 280 / 490 / 210 / 560 / 280 €; stavu C: 8 / 14 / 3 / 0 / 8 hod. Karty štartov
v stave C: „33 hod · 1 155 €“ a „52 hod · 1 820 €“; pás v stave G pred klikom: „Pridať · 70 €“.

**Kontrola Excelu (hárok „Režijne náklady“):** 21 riadkov (r. 7 – 27), D3 = 52 hod, F = 17,50, H = F × 2 = 35,00,
I = H × D, I29 = **1 820,00 €**, náklad G29 = 910,00 €, zisk 910,00 € (`excel.md` §4.18). Konfigurátor so štartom A
alebo B dá po riadkoch tie isté hodiny (`sumy.mjs`: „Hodiny dlaždíc = Excel po riadkoch: áno“) a ten istý predaj na
cent; Excel tu chybu nemá (§4.18 opravil iba A1 '18'). Vzorová zákazka: 21 pôvodných položiek **1 820,00 €** bez
zmeny (ponuka, PDF a XLSX testy – `ponuka.test.ts:61`, `sablona.test.ts:56`, `zostav.test.ts:98`).

### 2.5 Rozhranie – prvky

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| rám, nadpis, Vrátiť, ⋯ | existuje | `HlavickaRamu`, `PonukaDynamicka` |
| pás miestností | **nekreslí sa** | `pasMiestnosti` (`ukaz: false` – iba zdroj `kusy`) |
| pás krokov so „8 hod · 280 €“ | rozšíriť (S) | `KrokyKonfiguratora` – pri `sucetMnozstva` hodiny kroku namiesto počtu výskytov (`hodinyKroku` z `GenerovanyRiadok` s MJ) |
| „Začnite jedným klikom“ (2 karty, popis s hodinami, riadok „Podľa: …“) | rozšíriť (S) | `RychleStarty` + `rychleStarty(z)` (`pohlad.ts:634`): popis `${hod} · ${eur0}` pri `sucetMnozstva`, `zdrojeStartu` z `VysledokPridaniaZoStartu.zdroje` |
| dlaždica činnosti (vypnutá „4 hod · 140 €“, zapnutá „4 hod · 140,00 €“) | rozšíriť (S) | `DlazdicaPraceZakladna` + `cenaHlavicky` / `textZapnutej` (`pohlad.ts:246`, `302`) – pri `sucetMnozstva` a zhodnej MJ |
| počítadlo „− 4 + hod“, päta s `PoleCeny` | existuje | `JednoduchaDlazdica` (`DlazdicaPrace.tsx:288`); prístupné názvy pri MJ hod (`O hodinu menej …`) – rozšíriť (S) |
| tichá veta väzby v tele dlaždice | **nový** (malý) | `vetaVazby(z, dl)` → `<p className="text-[13px] text-ink-2">` (vzor `PoznamkyVyskytu`) |
| pás doplnenia | **nový** (malý) | `PasDoplnenia` z `doplnenieZakazky(z)` (vzhľad `Odporucania` / `PasPrepojenia`), klik `doplnPodlaZakazky` |
| „+ Vlastná činnosť“ | existuje | `VlastnaPraca` (`krok.vlastnaPraca`); predvolená MJ hod – voliteľne `texty.mjVlastnej` (J-N6-7) |
| rozpočet naživo „52 hod · 1 820,00 €“, skupiny krokov s hodinami | rozšíriť (S) | `RozpocetNazivo` / `zoznamRozpoctu` – súčet MJ z jadra |
| „Pôvodné položky (21)“ s „Odobrať všetky“ | existuje | `PovodnePolozky` |
| spodná lišta s hodinami | rozšíriť (S) | `SpodnaListaDynamicka` / `castiStavu` (`skladanie.ts:165`) – voliteľné `hodiny` |
| súvislosti v paneli Agent (čin „Odobrať“, „Doplniť“) | rozšíriť (S) | `RelationChecks.tsx`, `AsistentKontext.tsx:252` (`suvislostiZakazky` vedľa `suvislostiPrepojenia`) |
| Kontrola pred odoslaním | rozšíriť (S) | `ObrazovkaPonuky.tsx:190` – riadky `suvislostiZakazky`, odkaz do 18 |
| ikony | 5 nových | §5 |

Prístupnosť: hlavička dlaždice ostáva `button aria-pressed`, pás doplnenia `role="status"` netreba (oznam po kliku
číta `oznamCitacke`), tlačidlo pásu s prístupným názvom „Doplniť réžiu – 3 činnosti, 12 hodín, 420 €“; tmavý režim iba
tokeny.

### 2.6 Správa (S8)

**Editor dnes vie** (`components/sprava/konfiguratory/definicia/*`, `lib/sprava/definicia/*`): kroky (názov, otázka,
sekcia, vlastná práca), dlaždice so zdrojom „Kusy“ a poľom „Predvolené množstvo“ v MJ (`ZakladDlazdice.tsx:311`),
cenu z položky (`CenaEditor`, `VyberPolozky`), názov riadku s tokenom „názov z cenníka“ (`SablonaNazvu`, k16), skrytie
dlaždice, ikonu, rýchle štarty s výskytmi a „Pridať iba keď“, box „Ceny a riadky v zákazke“ (`predajZCennika`,
`udajeDoRiadku`), „Uložiť do Správy“ ceny. **Réžiu 18 teda Admin upraví bez nového editora vo všetkom okrem nových
polí:**

1. **Dlaždica → Základ → „Kedy sa hodí k zákazke“** (`kZakazke`): voľba „Iba keď ju rozpočtár pridá“ / „Vždy“ /
   „Keď je v zákazke …“; pri tretej zoznam riadkov „[konfigurátor ▾] · ktoré položky: [všetky | názov obsahuje slovo
   začínajúce … | sekcia začínajúca …] · okrem … · vo vete: [okná]“ (`PoleZnaciek` ako pole slov, `Select` modulov z
   `MODULY` bez vlastného) a tichá veta „Hodí sa, keď je v zákazke: okná (Okná – akákoľvek položka).“ (M)
2. **Rýchly štart → „Podľa zákazky“** – zaškrtávačka ako „ku všetkým prácam“ (`RychleStarty.tsx:432`): štart nemá
   vlastné výskyty, náhľad „závisí od zákazky – v náhľade sa neráta“. (S)
3. **Box „Ceny a riadky v zákazke“ → „Súčty aj v hodinách“** (`sucetMnozstva`, výber MJ z číselníka). (S)
4. **Frázy agenta** pri dlaždici a pri štarte – zoznam krátkych viet (vzor frázy odporúčania k16). (S)
5. *(voliteľné)* **Texty → „Predvolená MJ vlastnej činnosti“** (`texty.mjVlastnej`). (S)

Zostavy modulu 18: v Správe nie sú (kópia databázy – tabuľka `zostava` nemá 18), nič sa nerozbije. Hodinová sadzba
sa mení v Správe → Cenník (21 položiek) alebo prirážkou konfigurátora (1,0 = 35 €) – jedno miesto pre všetky činnosti.

### 2.7 Agent, AI, skripty (S7, R5)

| Príkaz | Bez AI? | Čo sa stane | Treba |
|---|---|---|---|
| „pridaj réžiu podľa zákazky“, „réžia podľa zákazky“, „doplň réžiu“ | áno | prázdna réžia = štart „Podľa zákazky“ (`pridajZoStartu`); réžia s niečím = doplnenie (to isté ako pás); veta „Pridané: Osádzanie okien (2 hod). Réžia podľa zákazky: Stavba – práca, Okná.“ / „Réžia už má všetko, čo sa k zákazke hodí.“ | `RychlyStart.frazy` + rozpoznanie `{ druh: 'start' }` vo `frazaDlazdice` (`prikaz.ts:584`) – J-N6-6 |
| „pridaj odovzdanie stavby“, „pridaj montáž nábytku a zameranie nábytku“ | áno (dnes) | `zapniDlazdicu` s predvolenými hodinami (k11 §10.3) | nič |
| „pridaj 3 hodiny tieniacej techniky“, „pridaj 3 h osádzanie okien“ | áno | vypnutá dlaždica s 3 hod (cesta `kusy` – `prikaz.ts:523`) | jednotky `h`, `hod`, `hodina`, `hodiny`, `hodín` v `RE_POCET` (`prikaz.ts:304`) |
| „pridaj dohľad pri osádzaní okien 3 hodiny“ | áno | vypnutú pridá s 3 hod, **zapnutej nastaví 3 hod** (dnes `pocetNepouzity: 'zapnuta'`) – veta „Osádzanie okien: 2 → 3 hod.“ | počet s jednotkou MJ dlaždice **za** názvom (`pocetCasti` – nový tvar, iba s jednotkou) + `Dlazdica.frazy` (J-N6-6) |
| „dohľad pri oknách“, „okná“ (v Skladaní 18) | áno | to isté ako názov dlaždice | `frazy: ['koordinácia prác a dohľad pri osádzaní okien', 'dohľad pri oknách', 'okná']` – kandidáti `kandidatiDlazdic` (`prikaz.ts:424`) |
| „odovzdanie stavby“ (bez slovesa) | nie | ide AI (`navrhni_prace` – `{ dlazdica: 'odovzdanie' }`) | nič; príklad pod poľom „pridaj odovzdanie stavby“ |
| „uber hodiny pri montáži nábytku na 5“ | nie | AI vysvetlí, že zmena je v konfigurátore (AI iba pridáva – k11 §10.1) | nič |

- **AI `navrhni_prace`** nad definíciou 18 funguje bez zmeny schémy (`kusy` = hodiny pri MJ hod). Text pre AI
  (`textKonfiguratorovPrac`, `kontext.ts:389`): blok 18 má **2 357 znakov ≈ 0,7 – 0,85 tis. tokenov** (`tokeny.mjs`;
  05 mal 1 197 znakov). Väzby, frázy ani štarty do textu nejdú. Ak fáza A nameria viac, voliteľné zhutnenie:
  pri definícii, ktorej všetky dlaždice majú tú istú MJ a zdroj `kusy`, uviesť `mj` a `mnozstvo` raz pri module
  (~ − 600 znakov; bloky 01 – 05 bajtovo rovnaké, lebo žiadna to nespĺňa). Zlaté reťazce 01 – 05 a schéma nástrojov
  ostávajú bajtovo rovnaké.
- **„Uložiť zákazku ako skript“** (`zo-zakazky.ts:494`): réžia, ktorá je **presne** výsledkom štartu „Podľa zákazky“
  nad zákazkou (tie isté dlaždice, predvolené hodiny, bez prepisov cien), sa uloží ako krok `rychlyStart` so `start:
  { druh: 'definicia', id: 'podlaZakazky' }` – v inej zákazke sa réžia prispôsobí jej obsahu (skript spúšťa kroky
  v poradí modulov, 18 je posledný – `spustenie.ts:237` zostaví obsah z už vykonaných krokov). Inak ako dnes:
  výskyty s pevnými hodinami (`vyskytStartu`) a veta „réžia sa uloží s pevnými hodinami – v inej zákazke sa
  neprispôsobí“.
- **Evaluácia** `prace-rezia` (suchý beh nad mockom): „pridaj dohľad pri montáži klimatizácie 2 hodiny“ → AI nenájde
  dlaždicu, povie „Vlastná činnosť“; „pridaj zameranie nábytku 4 hodiny“ → `kusy: 4`.

### 2.8 Prepojenia a súvislosti (S5)

- **Väzba je návrh, nie živá väzba:** po pridaní sa hodiny samy nemenia; keď v zákazke niečo zmizne, réžia ostane
  a ozve sa súvislosť. Prepojenie definuje konfigurátor, ktorý návrh dostáva (18).
- **Súvislosti zákazky** (`suvislostiZakazky(r, definicie, '18')` vedľa `suvislostiPrepojenia`,
  `suvislosti.ts:206`) – iba pri zapnutej réžii s voľbami:
  1. `zakazka:<dlaždica>:bezObsahu` – zapnutá dlaždica, ktorej väzba neplatí: „Osádzanie okien je v réžii, ale
     v zákazke chýba, čoho sa to týka: okná.“ – čin **„Odobrať“** (vypne dlaždicu jednou dávkou, Vrátiť; nový druh
     činu `odobrat`);
  2. `zakazka:doplnenie` – to isté ako pás doplnenia: „Podľa zákazky ešte chýba réžia: Osádzanie okien (okná).“ –
     čin **„Doplniť“** (nový druh `doplnit`).
  Panel Agent v 18 ukáže oboje; Kontrola pred odoslaním (`ObrazovkaPonuky.tsx:190`) oboje s odkazom do 18. Nič
  neblokuje PDF ani odoslanie (ako súvislosti 05).
- Pravidlá súvislostí k12 (`lib/ai/suvislosti.ts`, `PRAVIDLA`) sa **nemenia** – 18 ich ďalej nemá
  (`suvislosti.test.ts:109` ostáva).
- Opačný smer (v 07 Okná pás „k oknám patrí dohľad v réžii“) sa nestavia – o chýbajúcej réžii sa rozpočtár dozvie
  v 18 a v Kontrole pred odoslaním (rovnako ako 05 → 01).

### 2.9 Ponuka a exporty (S9)

- Generované riadky sú bežné položky sekcie „Práca“ modulu 18 (skupina `rezia`) – ponuka a PDF ich dávajú do bloku
  „Režijné náklady“ (`sablona.ts:263`, `NahladPonuky.tsx:133`, `zostav.ts:281`) ako dnes; **netreba nič meniť**.
- Profesia: `udajeDoRiadku` prenesie `udaje.profesia` → klient vidí „Profesia: elektrikári“ ako pri ručných riadkoch
  (`zostav.test.ts:171`), XLSX vyplní stĺpec C „profesia“ (`rozlozenie.ts`, `konfiguracia.ts:315`). Bez neho by bol
  stĺpec prázdny – preto `udajeDoRiadku: true` (§2.2.1).
- Poradie riadkov v ponuke = poradie krokov (nie hárku Excelu) – súčty rovnaké.
- Vzorová zákazka: 21 „Pôvodných položiek“, 1 820,00 € – nasadením sa suma nemení (S9).

---

## 3. Schopnosti jadra

Všetky nové polia sú voliteľné; **generátor sa nemení**, preto sú výstupy 01 – 05 bajtovo rovnaké bez ďalšieho
opatrenia (snímky 01 – 04, zlaté sady 05). Žiadna SQL migrácia (definícia a voľby sú JSONB).

### 3.1 Typy (`lib/kalkulacia/konfigurator/typy.ts`)

```ts
// ── nové ─────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Čo z iného konfigurátora zákazky stačí, aby sa dlaždica hodila: modul je zapnutý a má aspoň jednu započítanú
 * položku s kladným množstvom (generovanú aj ručnú); `predmet` / `sekcia` = začiatky slov (bez diakritiky, ako pravidlá
 * súvislostí), ktoré musí predmet / názov sekcie položky obsahovať (niektoré), `okrem` = predmety s týmito začiatkami
 * sa nerátajú; `co` = ako to povie veta („okná“, „dlažba alebo obklad“).
 */
export type ObsahModulu = { modul: string; predmet?: string[]; sekcia?: string[]; okrem?: string[]; co: string }
/** Väzba dlaždice na zákazku: vždy, alebo keď sedí aspoň jeden obsah. Iba na čítanie – riadky od nej nezávisia. */
export type VazbaNaZakazku = { vzdy: true } | { obsah: ObsahModulu[] }
/** Obsah ostatných konfigurátorov zákazky (`obsahZakazky`): kód zapnutého modulu → názov a jeho položky s množstvom. */
export type ObsahZakazky = Readonly<Record<string, { nazov: string; polozky: readonly { predmet: string; sekcia: string }[] }>>
/** Vyhodnotená väzba (`platiVazba`): platí a ktoré obsahy ju splnili (vety pásu, súvislostí, karty štartu). */
export type VysledokVazby = { plati: boolean; zdroje: { modul: string; co: string }[] }

// ── zmenené (iba voliteľné polia) ───────────────────────────────────────────────────────────────────────────
DefiniciaKonfiguratora & { sucetMnozstva?: { mj: string } }
TextyDefinicie         & { mjVlastnej?: string }                        // voliteľné (J-N6-7)
Dlazdica               & { kZakazke?: VazbaNaZakazku; frazy?: string[] }
RychlyStart            & { podlaZakazky?: true; frazy?: string[] }
VysledokPridaniaZoStartu & { zdroje?: { modul: string; co: string }[] } // iba pri štarte `podlaZakazky`
```

### 3.2 Tabuľka schopností

| ID | Názov | Presný popis | Rozširuje | Potrebujú | Veľkosť | Bez nej by sa stratilo | Test |
|---|---|---|---|---|---|---|---|
| **J-N6-1** | Väzba dlaždice na obsah zákazky | Typy §3.1. Nový súbor `lib/kalkulacia/konfigurator/zakazka.ts` (100 % pokrytie): `obsahZakazky(r: Pick<Rozpocet,'moduly'>, kody: readonly string[]): ObsahZakazky` – iba zapnuté moduly z `kody`, položky `zapocitana` s `mnozstvo > 0`, predmet a názov sekcie (`m.sekcie`); `zodpovedaZaciatku(text, slova)` – `norm` (`format.ts:137`) + nealfanumerické → medzera, ` ${text}` obsahuje ` ${slovo}` (tá istá sémantika ako `zodpoveda`, `lib/ai/suvislosti.ts:336` – odporúčam, aby ju `zodpoveda` volala); `platiVazba(v, obsah): VysledokVazby`; `modulyVazieb(def): string[]` (kódy z `kZakazke.obsah`, bez duplicít, v poradí definície). `ZakladPohladu.obsah?` a `KontextAkcie.obsah?` (vedľa `ine`); zostaví ich každý, kto dnes zostavuje `ine`: `KontextDynamicky.tsx:159 – 166` (sledovať moduly aj pri `modulyVazieb(def).length > 0`), `AgentKontext.tsx:522`, `zo-zakazky.ts:404`, `spustenie.ts:237`. | `PodmienkaInehoModulu` (k14) – tá vyžaduje definíciu a voľby iného modulu, vidí iba dlaždice; väzba vidí položky | všetkých 20 väzieb (§2.2.3) | M | „podľa zákazky“ by sa nedalo vyjadriť: zákazka z Excelu (vzor, kópie, sprievodca) nemá voľby v 01 – 17, `zKonfiguratora` by bolo vždy false; a väzba na dlaždice 06 – 17 by závisela od id, ktoré navrhujú N1 – N5 súbežne | `zakazka.test.ts`: vypnutý modul, mimo súčtu, množstvo 0 / null, pôvodné položky, sekcia, `okrem`, OR, `vzdy`, diakritika („Pokládka dlažby“ ↔ `dlazb`), začiatok slova („demontáž“ nesedí na „montaz“) |
| **J-N6-2** | Rýchly štart „Podľa zákazky“ | `RychlyStart.podlaZakazky: true` (štart bez vlastných výskytov): `konfigZRychlehoStartu(…, ine?, obsah?)` (`volby.ts:281`) pridá každú dlaždicu definície (poradie krokov, nie skrytú, nie už vloženú) s `kZakazke`, ktorej `platiVazba` je true, s výskytom `novyVyskyt` (predvolené hodiny); bez `obsah` nepridá nič (vzor `vsetkyZPrace` bez `zdroje`). `pridajZoStartu(…, ine?, obsah?)` (`volby.ts:430`) – **iba pridáva**; nový výstup `zdroje` (obsahy, ktoré niečo pridali – riadok „Podľa: …“ na karte). Volajú ho: `rychleStarty`, `odporucaniaKroku` (`pohlad.ts:594, 638`), `Odporucania.tsx:26`, `rychlyStart` (`akcie.ts:615 – 617`), skript (`spustenie.ts:249`). | `vsetkyZPrace` (02) | štart „Podľa zákazky“, agent „réžia podľa zákazky“, skript | M | bez neho by „Podľa zákazky“ musel byť štart s 21 výskytmi s podmienkou – a `VyskytStartu.ak` vidí iba vlastný modul | štart nad stavmi B – F (§2.4), nad prázdnou zákazkou, bez `obsah`, skrytá dlaždica, „iba pridáva“ (zapnutá ostane) |
| **J-N6-3** | Pás doplnenia | `doplnenieZakazky(z): { dlazdice: { id: Id; nazov: string; hodiny: Cislo; zdroje: VysledokVazby['zdroje'] }[]; odhad: Suma } \| null` (`pohlad.ts`) – iba pri úpravách, keď modul niečo má (`!nicNiePridane`) a existujú dlaždice s platnou väzbou **bez stavu** v `konfig.dlazdice` (nie skryté); odhad tým istým `pridajZoStartu` nad syntetickým štartom s týmito výskytmi + `odhadVolieb`. Akcia `doplnPodlaZakazky(k, konfig): { konfig; pridane: Id[] }` (`akcie.ts`) – ten istý syntetický štart, jedna dávka. Texty §2.1.4. | `pridajZoStartu`, `odporucaniaKroku` | pás, agent „doplň réžiu“, súvislosť `doplnenie` | S | rozpočtár by o novom okne v zákazke nevedel – štart je iba pri prázdnom module; odporúčanie (`Odporucanie`) je viazané na krok a hlavnú dlaždicu (`jeZapnuta(o.dlazdica)` ho skryje, `pohlad.ts:587`) | G (§2.4); odobratá dlaždica sa neponúkne; prázdny modul pás nemá; Čitateľ nemá |
| **J-N6-4** | Súvislosti zákazky | `suvislostiZakazky(r, definicie, modulKod): SuvislostPrepojenia[]` (`suvislosti.ts`) – dva kódy §2.8; `SuvislostPrepojenia.cin` dostane druhy `{ druh: 'odobrat'; dlazdica: Id; text: string }` a `{ druh: 'doplnit'; text: string }`. Panel (`RelationChecks.tsx`, `AsistentKontext.tsx`) a Kontrola pred odoslaním (`ObrazovkaPonuky.tsx:190`). | `suvislostiPrepojenia` (k16) | kontrola „Dohľad pri osádzaní okien, ale Okná nie sú v zákazke“ | S | nesedí réžia a zákazka (okná vypadli z ponuky, dohľad ostal) by si nikto nevšimol | bez obsahu, `vzdy`, vypnutá réžia, odoslaná verzia, čin Odobrať = vypnutie s Vrátiť |
| **J-N6-5** | Súčty v MJ | `DefiniciaKonfiguratora.sucetMnozstva: { mj }`: (a) `sucetMnozstiev(polozky, mj): Cislo` v `lib/kalkulacia` (decimal, iba započítané, MJ porovnaná `rovnakaMj`); (b) pohľad – hlavička vypnutej dlaždice so zdrojom `kusy` a MJ = `mj`: „${textMnozstva(predvolene)} · ${eur(odhad)}“ (odhad `odhadVolieb` nad `zapniDlazdicu`, vzor `hlavickaSkupiny`), zapnutej „${q} · ${eur(suma)}“; pás krokov, rozpočet naživo, lišta (od md), popis štartu „52 hod · 1 820 €“. Bez poľa = dnešné texty. | `textZapnutej`, `cenaHlavicky`, `castiStavu` | všetky dlaždice 18 | S – M | rozpočtár by hodiny réžie videl iba sčítaním riadkov; „35,00 € / hod“ na 21 dlaždiciach nehovorí, čo klik pridá | hlavičky pri `predvolene` 1 / 4, kroky A, C, lišta, karta štartu; 01 – 05 texty bez zmeny (`pohlad*.test.ts`) |
| **J-N6-6** | Frázy agenta pri dlaždici a štarte; hodiny za názvom | `Dlazdica.frazy` → `DlazdicaPrikazu.frazy` (`prace.ts:844`) → ďalší kandidáti v `kandidatiDlazdic` (`prikaz.ts:424`); `RychlyStart.frazy` → `KontextPrikazu.starty?: { id; nazov; frazy }[]` → `frazaDlazdice` vráti `{ druh: 'start'; id }` (prázdny modul = štart, inak doplnenie); `RE_POCET` s jednotkami hod; nový tvar „<názov> N <jednotka MJ>“ (jednotky podľa MJ dlaždice: `hod` → h, hod, hodina, hodinu, hodiny, hodín; iba s jednotkou) – vypnutú pridá s N, **zapnutú nastaví na N** (`nastavKusy`); veta „Osádzanie okien: 2 → 3 hod.“ | k11 „pridaj <práca>“, k14 kusy, k16 frázy | agent 18 | M | „pridaj réžiu podľa zákazky“ a „… 3 hodiny“ by išli AI (kredit, čas) – zadávateľ chce agenta bez AI | `prikaz.test.ts`: frázy, nejasné („dohľad“ = 21 čipov), hodiny pred aj za názvom, zapnutá s jednotkou, 01 – 05 bez zmeny („pridaj 2 ks parapety“ pri zapnutej ostáva `pocetNepouzity`) |
| **J-N6-7** | *(voliteľné)* MJ vlastnej činnosti; prístupné názvy počítadla | `TextyDefinicie.mjVlastnej` → predvolená MJ formulára `VlastnaPraca.tsx:55` (dnes `ks`); `aria-label` počítadla pri MJ `hod` „O hodinu menej / viac“ | `TextyDefinicie` | vlastná činnosť | S | rozpočtár prepne MJ ručne; čítačka povie „o kus“ | `prvky.test.tsx` |

**Validácia (`overDefiniciu`, `definicia.ts:541`):** `kZakazke.obsah[].modul` je kód z `MODULY` a nie vlastný modul;
slová `predmet` / `sekcia` / `okrem` po normalizácii neprázdne, najviac 10; `co` neprázdne do 60 znakov; štart
`podlaZakazky` nemá výskyty, nie je zároveň `vsetkyZPrace` a definícia má aspoň jednu dlaždicu s `kZakazke`;
`sucetMnozstva.mj` má aspoň jedna dlaždica; frázy najviac 10 × 120 znakov.

### 3.3 Zod (čo kde pribudne)

| Súbor | Schéma | Zmena |
|---|---|---|
| `lib/konfigurator/dynamicky/definicia.ts` | nová `obsahModuluSchema` | `z.strictObject({ modul: kodModuluSchema, predmet: z.array(text(40)).min(1).max(10).optional(), sekcia: …, okrem: …, co: neprazdny(60) })` |
| tamže | `dlazdicaSchema` | `kZakazke: z.union([z.strictObject({ vzdy: z.literal(true) }), z.strictObject({ obsah: z.array(obsahModuluSchema).min(1).max(10) })]).optional()`, `frazy: z.array(text(120)).max(10).optional()` |
| tamže | rýchly štart (`definicia.ts:427`) | `podlaZakazky: z.literal(true).optional()`, `frazy` |
| tamže | `definiciaSchema`, `textySchema` | `sucetMnozstva: z.strictObject({ mj: neprazdny(20) }).optional()`; `mjVlastnej: text(20).optional()` |
| `lib/operacie/schemy-konfiguratora.ts` | – | **bez zmeny** (voľby zákazky sa nemenia) |
| `lib/agent/kroky.ts` | `rychlyStart` | **bez zmeny** (`{ druh: 'definicia', id }` existuje, `kroky.ts:98`) |

`KontrolaDefinicie` / `KontrolaSchem` strážia zhodu typov so zodom ďalej.

---

## 4. Naplnenie dát

**`naplnDefiniciu18`** (`lib/data/jadro/definicie-seed.ts`, krok 8 za 05; vzor 05 bez šablón a miestností) – iba ak
`rezijne-naklady` ešte nemá žiadnu revíziu:
1. `doplnVlastnePrirazky(tx, 'rezijne-naklady', …)` (`definicie-seed.ts:651`) → **0** (17,5000 × 2 = 35,0000 =
   `predaj_mj` všetkých 21 položiek; kópia: `vlastna_prirazka` prázdna, 1 cena `import` na položku);
2. 21 odkazov `kat(…)` v cenníku `rezijne-naklady` (aktívne, názov po `trim()` – Excel má koncové medzery v r. 17
   a 27, cenník už nie); chýbajúca → dlaždica `cena: ziadna` + `chybajucePolozky`;
3. nové položky **0**, ceny „príklad“ **0**, `doplnMjPoloziek` → 0 (všetky `hod`);
4. revízia 1 (`overDefiniciu` s aktívnymi definíciami ostatných – väzby sa na definície neodkazujú, nič sa
   nevynechá) a `nastavenie_modulu.definicia_id`.
5. Výsledok `VysledokDefinicii.rezia = { definicia, novePolozky: 0, cenyPrikladu: 0, vlastnePrirazky: 0, doplneneMj:
   0, chybajucePolozky: [] }` – `naplnenie.db.test.ts:82 – 97` (`toEqual`) dostane nový kľúč.

Existujúcu cenu, položku, názov, MJ, údaje ani nastavenie firmy seed neprepíše (S2). Prirážka modulu 1,0, termín
(Excel nemá), platby 50 / 50 – `nastavenie_modulu` už má (kópia), seed ich nemení.

| Čo | Hodnota | Pôvod |
|---|---|---|
| hodiny 21 činností | 1 · 1 · 1 · 4 · 2 · 1 · 4 · 2 · 2 · 3 · 3 · 3 · 3 · 1 · 5 · 2 · 7 · 1 · 2 · 3 · 1 (r. 7 – 27) | Excel D7 – D27 = vzorová zákazka (množstvá) |
| nákup / predaj | 17,50 / 35,00 € za hod | cenník (import), Excel F, H = F × 2 |
| prirážka | 1,0 | `nastavenie_modulu.predvolena_prirazka` |
| profesia | 18 položiek, 3 bez (r. 25 – 27) | cenník `udaje` |
| väzby | §2.2.3 | cenník a vzorová zákazka 01 – 17 (predpoklad pre definície N1 – N5) |

**Nové položky s cenou „príklad“: žiadne.** Typy, ktoré cenník nemá (dohľad pri klimatizácii, kamenárstve,
kovovýrobe), nepridávam – Excel ich nerátal; pokryje ich „Vlastná činnosť“ (otázka §8.2).

---

## 5. Ikony (S11)

Existujúce: `zasuvka`, `rura`, `buranie`, `rozvody`, `kabel`, `tehly`, `valcek`, `vodovaha`, `dlazba`, `parkety`,
`okno`, `zamok`, `posuv`, `umyvacka`, `garniza`, `vypinac`, štarty `prepoj` a `domov`.

| Nová | Čo kreslí | Dlaždice | Poznámka |
|---|---|---|---|
| `meter` | zvinovací meter s vytiahnutým pásom | Zameranie nábytku | |
| `nabytok` | skriňa s dvoma dvierkami a úchytkami | Montáž nábytku | zdieľať s N5 (13), ak navrhne skriňu |
| `sedacka` | pohovka z boku | Mobiliár | zdieľať s N5 (16) |
| `prilba` | stavebná prilba | Dokončovacie práce | |
| `protokol` | podložka s papierom a fajkou | Odovzdanie stavby | |

---

## 6. Testy

### 6.1 Nové testy (skupina 18)

1. `lib/kalkulacia/konfigurator/zakazka.test.ts` – J-N6-1 (prípady v tabuľke §3.2), 100 % pokrytie.
2. `lib/kalkulacia/konfigurator/rezia.test.ts` nad `lib/testy/rezia.ts` (definícia 18 s pevnými id položiek, snímka
   cien 17,5 / bez `predaj`, obsahy B – H): zlatá sada §2.4 – riadky, hodiny, sumy, kroky, štarty; stavy C a D
   z **generátora 01 – 05** (štarty `kompletna`, `kupelna` 01, 03, 04, 05 nad `MIESTNOSTI_VZORU_01`), nie z opisu.
3. `lib/kalkulacia/konfigurator/snimka-18.test.ts` – odtlačok riadkov štartov A a C (vzor `snimka-04.test.ts`; po fáze
   B sa neprepisuje).
4. `lib/konfigurator/dynamicky/pohlad-rezia.test.ts`, `akcie-rezia.test.ts`, `suvislosti-rezia.test.ts` – štart,
   pás doplnenia (G, odobratá dlaždica), hlavičky v hodinách, vety, súvislosti a činy.
5. `lib/agent/rezia.test.ts` – frázy štartu a dlaždíc, hodiny pred aj za názvom, zapnutá dlaždica; skript
   „podľa zákazky“ ↔ pevné hodiny.
6. **Väzby nad zlatými sadami ostatných skupín** (`rezia-vazby.test.ts`, fáza C): pre typický štart 07, 09, 10, 11,
   13 – 16 (ich `lib/testy/*.ts`) platia väzby, ktoré majú (napr. 11 bezpečnostné dvere → `bezpDvere`) – stráži, že
   názvy riadkov N1 – N5 sedia na slová väzieb.
7. `lib/data/sprava/definicie-rezia.db.test.ts` – seed (0 / 0 / 0, 21 odkazov, revízia, idempotencia), vzorová
   zákazka 1 820,00 € bez zmeny, **kontrola Excelu nad skutočnou databázou**: „Podľa zákazky“ nad vzorom = 21 · 52 hod
   · 1 820,00 €.
8. E2E `e2e/k17-rezia.spec.ts` (fáza C, 1 440 / 1 024 / 390): prázdna réžia → „Podľa zákazky“ → hodiny − / + →
   Vrátiť → pás doplnenia po zapnutí Okien → súvislosť „Odobrať“ → ponuka s profesiou; axe.

### 6.2 R4 – ako zachovať pokrytie generického konfigurátora, zostáv a sprievodcu

**Kedy modul nemá definíciu (overené v kóde):** stránka modulu ukáže dynamický konfigurátor, keď modul zákazky má
voľby alebo `nastavenie_modulu.definicia_id` (`konfigurator.ts:31`, `page.tsx` modulu). Admin definíciu v Správe
**vypnúť nevie** – žiadna akcia nenastaví `definicia_id = null` (iba testy: `konfigurator.db.test.ts:557, 586, 631,
669, 690, 703`); Správa vie iba uložiť novú revíziu. Naplnenie (`naplnSpravu` pri nasadení aj v globálnej príprave
testov) založí definíciu každému modulu, ktorý ešte žiadnu revíziu nemá (01, 03 – 05 aj bez položiek cenníka – voľby
„bez ceny“; 02 iba pri aktívnej 01; 18 navrhujem ako 05). **Po k17 je generický konfigurátor v produkcii iba záchranná cesta** (definícia, ktorú seed nezaložil, lebo
`overDefiniciu` zlyhala; revízia iného modulu). Kód ostáva (S13) a jeho testy musia bežať nad modulom, ktorý si
definíciu dočasne zruší.

| Cesta | Ako | Za | Proti |
|---|---|---|---|
| **A – pomocník `bezDefinicie(kody)`** (odporúčam) | test pred sebou nastaví `definicia_id = null` pre dané moduly, po sebe vráti pôvodné id (vráti funkciu obnovy – vzor `docasnaPolozkaCennika`, `e2e/priprava/k8.ts:35`); zákazka založená počas toho má modul bez volieb = generický | žiadna zmena produkčného kódu; presne stav „modul bez definície“; precedens v DB testoch (`konfigurator.db.test.ts:557`); testy ostávajú na svojich moduloch (SANITA s 7 sekciami a zostavami, Čalúnenie s obrázkami, `GENERICKY` s jednou sekciou) | globálny stav – bezpečné iba preto, že E2E aj DB testy bežia za sebou (`workers: 1`, `fullyParallel: false`; `fileParallelism: false`); spadnutý beh bez obnovy (pozri poistku) |
| B – premenná prostredia `MODULY_BEZ_DEFINICIE` čítaná v `aktivneDefinicieDb` | server pod testom „nevidí“ definície daných modulov | žiadny globálny zápis | testovací háčik v produkčnom kóde; E2E 18 (fáza C) by na tom istom serveri nevideli 18 |
| C – druhý projekt Playwright s databázou bez definícií 06 – 18 | seed s voľbou „bez definícií“ | čisté oddelenie | druhý server a databáza, dvojnásobný čas; DB testy by potrebovali to isté |
| D – prepísať testy generického na testy komponentov | `KonfiguratorModulu` s dátami | rýchle | stratí sa celá cesta (server, ukladanie, výmery, zostavy) – nie je to pokrytie |

**Odporúčanie A**, konkrétne:
- `lib/db/testy/bez-definicie.ts`: `export async function bezDefinicie(db: DbAleboTransakcia, kody: readonly string[]):
  Promise<() => Promise<void>>` (prečíta `definicia_id` modulov, nastaví `null`, obnova zapíše pôvodné);
  `e2e/priprava/bez-definicie.ts`: to isté cez `sDatabazou` (`k4-skladanie.ts:35`). Použitie `test.beforeAll` /
  `test.afterAll` celého súboru alebo `try { … } finally { await obnov() }` v teste.
- **Poistka:** `e2e/priprava/globalna-priprava.ts` po `naplnSpravu` nastaví `definicia_id` na poslednú revíziu modulom,
  ktoré revíziu majú a ukazovateľ nie (spadnutý beh bez obnovy by inak nechal 18 bez definície – `naplnDefinicie`
  ho nezaloží znova, lebo revíziu má). DB testy to nepotrebujú (globálna príprava databázu zakladá znova).
- `GENERICKY = 'rezijne-naklady'` ostáva (jedna sekcia „Práca“, 21 položiek, posledný v poradí – dôvody k16
  `KONFIGURATOR-PODLAHA.md` §8.5 platia); komentár v `e2e/priprava/k4-skladanie.ts:28 – 32` povie „bez definície iba
  s `bezDefinicie`“.
- **Pomocník a úpravy testov idú v tej istej dávke ako seed definícií 06 – 18** (inak je fáza B červená) – vlastník:
  agent testov generického (fáza B, §7).

### 6.3 Testy s `rezijne-naklady` / `GENERICKY` – úplný zoznam a zmena

| Súbor : riadok | Čo robí | Po seede 18 | Zmena |
|---|---|---|---|
| `e2e/priprava/k4-skladanie.ts:28 – 33` | konštanta `GENERICKY`, komentár | – | komentár (bez definície iba s `bezDefinicie`) |
| `e2e/priprava/k8.ts:11` | komentár príkladu `docasnaPolozkaCennika` v `GENERICKY` | – | komentár |
| `e2e/k4-skladanie.spec.ts` (celý: r. 101, 177, 280, 337, 385, 400, 432, 483, 502, 517, 562, 602, 613) | starý konfigurátor: sekcie ako kroky, tabuľka položiek, zostavy, ⋯, Čitateľ, súčet | padne (18 aj SANITA dynamické) | `test.beforeAll(bezDefinicie([GENERICKY, SANITA]))` + `afterAll` obnova |
| `e2e/k4-cesta.spec.ts:89` (celá cesta) | krok 1 so 4 konfigurátormi, „Okná – Materiál a montáž“, `GENERICKY` so zostavou a „z výmery“, SANITA „chýbajúca výmera“, vlastná položka do cenníka | padne (07, 09, 18 dynamické) | `bezDefinicie([GENERICKY, SANITA, 'okna'])` v teste (try / finally); *alternatíva fázy C:* cestu viesť cez dynamické 07 a 09 a generické kroky presunúť do `k4-skladanie` |
| `e2e/k4-cesta.spec.ts:310` (mobil) | `GENERICKY` s položkou na laminát, karta „Pridať“, „Ďalej: Ponuka“ | padne | `bezDefinicie([GENERICKY])` |
| `e2e/k4-cesta.spec.ts:350` (AI sprievodca) | plán → založenie → Skladanie 01 | prejde (neoverené) | nič |
| `e2e/k4-vymery.spec.ts:73` | prázdna zákazka: polia bežných výmer z položiek `GENERICKY` s väzbou | padne (dynamický výmery nepotrebuje – `vymery.ts:229`) | `bezDefinicie([GENERICKY])` |
| `e2e/k8-vymery.spec.ts:83, 117` | „01 + konfigurátor bez definície: jediné pole Podlaha – laminát“, výmery ostávajú | padne | `bezDefinicie([GENERICKY])` |
| `e2e/k7-miestnosti.spec.ts:45` | box výmer pod Miestnosťami (položka `GENERICKY` na laminát) | padne | `bezDefinicie([GENERICKY])` |
| `e2e/k4-ram.spec.ts:168 – 176` | `/modul/rezijne-naklady` – aktuálny konfigurátor v paneli v dohľade, `data-pripravene` | prejde (koreň `KonfiguratorModulu.tsx:81` je spoločný) – neoverené | nič |
| `e2e/k4-krok1.spec.ts:133 – 138` | krok 1 iba Réžia → Výmery → „Ďalej“ na `/modul/rezijne-naklady` | prejde – neoverené (navigácia nezávisí od definície) | nič |
| `lib/data/konfigurator.db.test.ts:741 – 742` | `aktivneDefinicieDb(['stavba-praca','rezijne-naklady'])` = iba 01 | padne | `bezDefinicie(db(), ['rezijne-naklady'])` okolo očakávania (zámer „modul bez definície sa vynechá“) |
| `lib/data/sprava/konfiguratory-a-ceny.db.test.ts:131` | detail 18: predchádzajúci 17, ďalší žiadny | prejde | nič |
| `lib/konfigurator/udaje.test.ts:12, 43, 63, 73 – 74` | polia údajov modulu (profesia) | prejde (čisté, `KONFIGURACIA_HARKOV`) | nič |
| `lib/ai/ocista.test.ts:35` | kód → názov v texte AI | prejde | nič |
| `lib/ai/moduly.db.test.ts:245` | počty nad vzorom (`'rezijne-naklady': 0`) | prejde – vzor nemá voľby (neoverené, či kontrola modulu s definíciou nepridá nález) | nič; ak padne, nález je zo „Pôvodných položiek“ |
| `lib/ai/rozsah-odhadu.test.ts:130 – 131, 174, 204` | sprievodca: réžia iba za zapnuté konfigurátory | prejde (čisté nad vzorom) | nič |
| `lib/ai/sprievodca.test.ts:44 – 50, 90 – 95, 202` | šablóny konfigurátorov, voľba pri použití plánu | prejde | nič |
| `lib/ai/suvislosti.test.ts:109` | 18 nemá pravidlá súvislostí | prejde (súvislosti zákazky nie sú v `PRAVIDLA`) | nič |
| `lib/ai/ukazka.test.ts:125` | ukážkový príkaz „zaokrúhli predaj na 1 800 €“ | prejde (čisté nad vzorom) | nič |
| `lib/ai/evaluacie/pripady.ts:61, 78, 89, 104, 119` | zapnuté moduly prípadov | prejde | nič; nový prípad `prace-rezia` |
| `lib/klient/zostav.test.ts:98, 171` | réžia 1 820,00, profesia v údajoch | prejde (pôvodné položky) | nič |
| `lib/pohlady/vyber.test.ts:232` | skrytý modul v kroku 1 | prejde | nič |

### 6.4 Testy, ktoré berú iné moduly 06 – 17 ako konfigurátor bez definície

Riešia ich skupiny týchto modulov, **ale tým istým pomocníkom** (S13 – aby nevznikli tri rôzne cesty). Zoznam zo
`grep` nad `e2e/` a `*.db.test.ts`; čo iba naviguje, mení prirážku, číta cenník alebo Správu, nechávam bez zmeny
(neoverené – overí fáza C).

| Súbor : riadok | Modul | Čo potrebuje z generického | Zmena |
|---|---|---|---|
| `e2e/k4-asistent.spec.ts:52 – 57, 166, 187` | 09 SANITA | Skladanie z cenníka (záložky sekcií, karty, `?krok=n`) | `bezDefinicie([SANITA])` v súbore |
| `e2e/k12-suvislosti-prace.spec.ts:227 – 232` | 09 | „konfigurátor bez definície: Pridať položku pridá ručné položky“ | `bezDefinicie([SANITA])` v teste |
| `e2e/k4-zostavy.spec.ts:62 – 71, 110 – 130, 167` | 09, 15 | zostavy v Skladaní, krok 3 / 5 | `bezDefinicie([SANITA, 'calunenie'])` |
| `e2e/k4-drot.spec.ts:54, 116 – 131, 217` | 09, 15 | tabuľka položiek, zostava | `bezDefinicie([SANITA, 'calunenie'])` |
| `e2e/k4-bezpecnost.spec.ts:130 – 131, 185 – 186` | 09 | dve okná nad krokom 5 (súbeh), tabuľka | `bezDefinicie([SANITA])` |
| `e2e/k4-obrazky.spec.ts:40 – 45, 88` | 15 | karty položiek s obrázkom v Skladaní | `bezDefinicie(['calunenie'])` |
| `e2e/k10-agent-panel.spec.ts:168, 194` | 10 | panel Agent v Skladaní, cieľ predaja, skript prirážky | pravdepodobne prejde aj nad dynamickým (prirážka modulu) – neoverené; ak nie, `bezDefinicie(['svietidla'])` |
| `e2e/k4-sprava-konfiguratory.spec.ts:233, 267 – 269` | 06 | Správa → Kroky (sekcie) a Zostavy | prejde – záložky Správy sú pri každom module (`[kod]/page.tsx:25`) – neoverené |
| `e2e/k4-ponuka.spec.ts:103`, `e2e/k4-export.spec.ts:74, 125` | 07 | odkaz „Upraviť v tabuľke“, PDF modulu | prejde (Tabuľka a export sú pri každom module) |
| `e2e/k11-agent-prace.spec.ts:218 – 225` | 09 | „pridaj dlažbu“ = práca či konfigurátor | po 09 s definíciou môže pribudnúť tretia zhoda (dlaždica dlažby v 09) – skupina N1 |
| `lib/data/sprava/definicie.db.test.ts:103, 157` | 07 | `nacitajDefiniciuSpravy('okna')` = bez definície | `bezDefinicie(db(), ['okna'])` alebo iný kód (skupina N3) |
| `lib/ai/prace.db.test.ts:148, 408 – 413`, `lib/ai/material.db.test.ts:96` | 11 | AI v module bez dlaždíc („Dvere nemajú dlaždice prác“) | `bezDefinicie(db(), ['dvere'])` (skupina N3) |
| `lib/ai/agent.db.test.ts:63` | 15 | cieľ príkazu v module | neoverené (skupina N5) |
| `lib/data/sprava/naplnenie.db.test.ts:82 – 97` | všetky | `toEqual` výsledku naplnenia | každá skupina pridá svoj kľúč (18: `rezia`, §4 bod 5) – spoločný súbor, jeden vlastník |

### 6.5 Produkčný kód s `rezijne-naklady` – čo sa zmení, keď 18 dostane definíciu

| Miesto | Čo robí | Zmena |
|---|---|---|
| `lib/moduly.ts:56` | katalóg modulov (18, skupina `rezia`) | žiadna |
| `lib/export/xlsx/rozlozenie.ts:84` | hlavička „popis činnosti“ | žiadna (generované riadky sú položky; profesia z `udajeDoRiadku`) |
| `lib/import/konfiguracia.ts:315 – 330` | import hárku „Režijne náklady“ (stĺpec C profesia) | žiadna – import vyrába ručné riadky („Pôvodné položky“) |
| `lib/ai/rozsah-odhadu.ts:191 – 205` | sprievodca: réžia zo vzoru iba pri zapnutých moduloch (`modul:<kód>`) | žiadna; plán ďalej kopíruje ručné riadky (ako pri 01 – 05). Je to **druhé miesto** s väzbami réžie na moduly – §8.1 bod 8 |
| `lib/ai/sprievodca.ts:148` | réžia „patrí ku každej zákazke“ | žiadna |
| `lib/klient/zostav.ts:280`, `lib/kalkulacia/zakazka.ts:76`, `sablona.ts:263`, `zosit.ts:426` | réžia ako skupina `rezia` (súčet s / bez réžie) | žiadna (podľa skupiny, nie definície) |

---

## 7. Postup stavby (S14)

| Fáza | Práca | Súbory (vlastník) | Veľkosť |
|---|---|---|---|
| **A – jadro** | J-N6-1 – J-N6-5, validácia, zod, `KontextAkcie.obsah`, `ZakladPohladu.obsah`, `sucetMnozstiev`; testy §6.1 bod 1, 4 (jadro); snímky 01 – 05 sa neprepisujú | `typy.ts`, `definicia.ts`, `volby.ts`, `pohlad.ts`, `akcie.ts`, `suvislosti.ts`, nový `konfigurator/zakazka.ts`, `lib/kalkulacia` (súčet MJ) – **spoločné, agent jadra** | M |
| **B – obrazovka** | karty štartov, hlavičky a päta v hodinách, tichá veta väzby, `PasDoplnenia`, pás krokov, rozpočet, lišta, počítadlo (aria), súvislosti v paneli a Kontrole pred odoslaním; 5 ikon | `components/modul/dynamicky/*` (+ nový `PasDoplnenia.tsx`), `KontextDynamicky.tsx`, `RelationChecks.tsx`, `AsistentKontext.tsx`, `ObrazovkaPonuky.tsx`, **`components/ui/Icon.tsx` (spoločný – jeden vlastník pre všetky skupiny)** | M |
| **B – Správa** | „Kedy sa hodí k zákazke“, štart „Podľa zákazky“, „Súčty aj v hodinách“, frázy, MJ vlastnej | `components/sprava/konfiguratory/definicia/{ZakladDlazdice,RychleStarty,…}.tsx`, `lib/sprava/definicia/*` | M |
| **B – agent / AI / skripty** | J-N6-6, skript „podľa zákazky“, obsah v kontextoch agenta, evaluácia `prace-rezia`; voliteľné zhutnenie textu pre AI | `lib/agent/prikaz.ts` (spoločný), `lib/konfigurator/dynamicky/prace.ts`, `AgentKontext.tsx`, `zo-zakazky.ts`, `spustenie.ts`, `lib/ai/evaluacie/pripady.ts` | M |
| **B – definičný balík N6** | definícia 18 (frázy, väzby), seed `naplnDefiniciu18`, `lib/testy/rezia.ts`, zlatá sada, snímka 18, DB test seedu | nový `lib/data/jadro/definicie/rezia.ts`; **`definicie-seed.ts` a `naplnenie.db.test.ts` (spoločné – koordinátor pridelí)** | S – M |
| **B – testy generického (R4)** | pomocník `bezDefinicie` (DB aj E2E), poistka v globálnej príprave, úpravy §6.3 a §6.4 | `lib/db/testy/bez-definicie.ts`, `e2e/priprava/{bez-definicie,k4-skladanie,globalna-priprava}.ts`, spec súbory §6.3 – 6.4 – **jeden vlastník pre všetky skupiny**, zlúčiť spolu so seedom | M |
| **C – záver** | `e2e/k17-rezia.spec.ts` pri troch šírkach, axe, `rezia-vazby.test.ts`, dokumentácia (tento dokument §odchýlky, `AGENT.md`, riadok v `docs/PRAVIDLA-VYVOJA.md`) | – | S |

Poradie v rámci B: definičný balík potrebuje jadro (A); testy generického musia byť zlúčené pred alebo spolu so
seedom všetkých definícií.

---

## 8. Rozpory a otvorené otázky

### 8.1 Rozpory s konceptom a otvorené body (moje odporúčanie; čo platí, ak sa nerozhodne inak)

1. **Väzba cez položky, nie cez dlaždice iných definícií** (koncept: „modul X je zapnutý a má aspoň jeden riadok /
   dlaždica Y je zapnutá“). Prvá polovica = väzba bez slov; druhú nahrádzajú slová predmetu / sekcie, lebo (a)
   zákazky z Excelu nemajú voľby v 01 – 17, (b) id dlaždíc 06 – 17 navrhujú N1 – N5 súbežne, (c) generované aj ručné
   riadky sa dajú vyhodnotiť jedným pravidlom. Riziko: názvy riadkov iných definícií (test §6.1 bod 6). Platí väzba
   cez položky.
2. **21 dlaždíc, nezlúčené** (§2.2.2). Platí 21.
3. **Tieniaca technika s väzbou** (koncept: iba ručne) – 16 koľajnice / závesy / žalúzie, 01 garniže, 07 žalúzie;
   vzor tak dá Excel na cent. Ak to zadávateľ nechce, `kZakazke` sa vynechá (dlaždica ostane ručná). Platí väzba.
4. **Demontáž elektro iba pri 04** (koncept: 01 búranie / 04). Platí 04.
5. **Hodiny pevné** (R2, §2.2.4). Platí pevné z Excelu, upraviteľné v Správe a v zákazke.
6. **Dva štarty**, nie tri (§2.1.2). Platia dva.
7. **Pás doplnenia namiesto odporúčaní** (koncept: pás „V zákazke pribudli Okná …“ – to je on; nový mechanizmus,
   lebo `Odporucanie` je viazané na krok a hlavnú dlaždicu). Platí pás pre celý konfigurátor.
8. **Dve miesta pravdy o réžii podľa modulov** – `lib/ai/rozsah-odhadu.ts` (sprievodca, `modul:<kód>`) a väzby
   definície 18. Odporúčam neskôr nechať sprievodcu pri zapnutej réžii s definíciou použiť štart „Podľa zákazky“
   namiesto kopírovania ručných riadkov; v k17 nič (testy sprievodcu stabilné).
9. **Generický konfigurátor je po k17 v produkcii iba záchranná cesta** (§6.2). Ostáva (S13); či ho neskôr zrušiť
   (a s ním ~25 testov), rozhodne koordinátor / zadávateľ.
10. **„Pôvodné položky“ + štart = duplicita** (riziko 3) – existujúce správanie 01 – 05, „Odobrať všetky“. Platí bez
    zmeny.
11. **Pol hodiny nejde** – počítadlo `kusy` je celočíselné (`nastavKusy`). Ak treba 0,5 h, zdroj `rucne` (pole bez
    počítadla) – horšie pre rozpočtára. Platí celé hodiny.
12. **Poradie riadkov v ponuke podľa krokov**, nie hárku (§2.9). Platí podľa krokov.
13. **„odovzdanie stavby“ bez slovesa ide AI** (R5 príklad) – pravidlá bez AI vyžadujú „pridaj“ (k11). Platí.

### 8.2 Otázky pre zadávateľa (z dát sa nedajú zistiť)

1. Mení sa počet hodín dohľadu s veľkosťou bytu alebo počtom okien / dverí? Ak áno, aké pravidlo používate?
   (Dovtedy pevné hodiny z Excelu.)
2. Patrí réžia aj ku klimatizáciám, kamenárstvu a kovovýrobe (Excel ju nemá)? Ak áno, koľko hodín – pridali by sme
   položky s cenou „príklad“ 17,50 / 35,00 €.
3. Kedy rátate „Tieniacu techniku“ – pri garnižiach, koľajniciach, žalúziách, roletách? Alebo iba ručne?
4. Je hodinová sadzba 35 € (nákup 17,50 €) rovnaká pre všetky profesie a zostane jednotná?
5. Má klient v ponuke vidieť profesiu („elektrikári“) ako v Exceli?

### 8.3 Čo som neoveril

- Testy, build ani aplikáciu som nespúšťal; tvrdenia „prejde“ v §6.3 – 6.4 sú z čítania kódu.
- Presné názvy riadkov štartov 01 v stave C a D som opísal zo šablón definície 01 (`stavba-praca.ts`), nie
  z generátora – väzby závisia iba od sekcie a začiatkov slov, ktoré sú v šablónach doslova.
- Názvy riadkov a sekcií definícií 07, 09, 10, 11, 13 – 16 (N1, N3, N4, N5) nepoznám – väzby som overil iba nad
  vzorovou zákazkou (kópia, 2026-001).
- Odhad tokenov je zo znakov (2,8 – 3,3 znaku na token).

---

## 9. Odchýlky pri stavbe – D3

Stavba definície, naplnenia a zlatej sady (kolo k17, balík D3, vetva `k17-d3`): definícia
`lib/data/jadro/definicie/rezia.ts` (`CINNOSTI_18` – kroky, činnosti, hodiny, väzby, frázy), naplnenie
`lib/data/jadro/naplnenie/rezia.ts`, prípravok `lib/testy/rezia.ts` (cenník, rozpočet z riadkov generátora 01 – 05 alebo
ručných položiek), zlatá sada `lib/kalkulacia/konfigurator/rezia.test.ts`, odtlačok `snimka-18.test.ts`, DB test
`lib/data/sprava/definicie-rezia.db.test.ts`.

| # | Návrh | Stavba | Prečo |
|---|---|---|---|
| D3-1 | ikona Montáže nábytku `nabytok` | **`skrina`** | `K17/ik/IKONY.md` §1 (B-ik zjednotil so skriňou 13) |
| D3-2 | frázy dlaždíc – jeden príklad (Osádzanie okien) | 1 – 3 frázy pri každej z 21 činností („dohlad pri oknach“, „dohlad pri osadzani okien“ …), normalizované; žiadna nie je zhodná s názvom dlaždice ani s frázou 13 („montaz nabytku“) | agent bez AI (J-N6-6); „okná“ samé som nepridal – súperilo by s konfigurátorom 07 |
| D3-3 | frázy štartu „Podľa zákazky“ | `rezia podla zakazky`, `reziu podla zakazky`, `dopln reziu` | §2.7 (B-ag rozhodne, či sloveso „doplň“ berie ako doplnenie) |
| D3-4 | `texty.mjVlastnej` voliteľné | **`'hod'`** | J-N6-7 je v jadre (U21); „+ Vlastná činnosť“ predvolene v hodinách |
| D3-5 | zlatá sada C a D „Podľa zákazky“ | väzby overené nad riadkami **skutočného generátora** 01 (Kompletná / Kúpeľňa), 03, 04, 05 (02 sa vynecháva – žiadna väzba naň neodkazuje); B nad vzorovou zákazkou v DB – všetkých 21 väzieb platí (21 · 52 hod · 1 820,00 €) | §6.1 bod 2 a 7 |
| D3-6 | E „zariadenie zo vzoru“ | reprezentatívne ručné položky 10, 12 – 16 zo vzoru (nie všetky) | jednotkový test bez scratch súborov; úplný vzor je v DB teste (B) |
| D3-7 | snímka 18 | štart „Podľa zákazky“ a doplnenie v druhom teste `snimka-18.test.ts` (odtlačky po zlúčení jadra A1) | prvý test vznikol pred jadrom; oddelené, aby zmena jadra bola viditeľná |

**Zlatá sada – výsledky (na cent so `sumy.mjs`):** A 21 · 52 hod · 1 820,00 € (kroky 280 / 490 / 210 / 560 / 280, po
riadkoch = Excel D7 – D27, náklad 910,00) · A2 pri 0,8 1 638,00 € · C 14 · 33 hod · 1 155,00 € (kroky 280 / 490 / 105 /
– / 280) · D 5 · 11 hod · 385,00 € · E 7 · 19 hod · 665,00 € · F 1 hod · 35,00 € · G 15 · 35 hod · 1 225,00 € (doplní iba
Osádzanie okien 70 €) · H 13 · 32 hod · 1 120,00 €. Naplnenie: 0 / 0 / 0, 21 odkazov, revízia 1, druhé naplnenie bez zmeny;
vzorová zákazka 21 pôvodných položiek 1 820,00 € bez zmeny.

**Nad jadrom A1:** štart „Podľa zákazky“ (`pridajZoStartu(…, obsah)`) pridá presne dlaždice, ktorých väzba platí – C 14 ·
1 155,00 €, D 385,00 €, F 35,00 €, nad vzorom v databáze 21 · 1 820,00 €; iba pridáva (Murárske 6 hod ostanú),
`doplnPodlaZakazky` po pridaní Okien doplní iba Osádzanie okien (G 1 225,00 €) a odobratú činnosť nevráti.

## § Stav po kole k17

Postavené a zlúčené v kole k17 (28. 11. 2026) – definícia, naplnenie, obrazovka, Správa a agent podľa tohto návrhu
s odchýlkami vyššie a v `docs/KOLO-K17.md`; zhrnutie kola, čo je odložené (K9) a merania: `docs/ODCHYLKY.md` „Kolo k17“.
Testy starého generického konfigurátora (§6.2 – 6.4) sú hotové: `bezDefinicie` (`lib/db/testy/bez-definicie.ts`),
`modulyBezDefinicie` pre celý súbor E2E (`e2e/priprava/bez-definicie.ts`) a poistka v globálnej príprave E2E
(`docs/KOLO-K17.md` §5).
