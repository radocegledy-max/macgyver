# Dynamické konfigurátory výrobkov na mieru a vybavenia – 06, 08, 13, 15, 16 (návrh kola k17, skupina N5)

Stav k 28. 11. 2026. Návrh stavby piatich konfigurátorov skupiny N5 – **06 Kamenárstvo**, **08 Kovovýroba**, **13 Vstavaný
nábytok**, **15 Čalúnenie**, **16 Mobiliár** – na jadre 01 – 05 (`docs/KONFIGURATOR-DYNAMICKY.md` = 01, `…-MATERIAL.md` = 02,
`…-ZDRAVOTECHNIKA.md` = 03, `…-ELEKTROINSTALACIA.md` = 04, `…-PODLAHA.md` = 05 vrátane §10.1 a §11). Platí spoločná časť
zadania kola (S1 – S14) a koncept skupiny (R1 – R8); kde nesedí s kódom, je to v texte **[Rozpor]** a zhrnuté v §13.

Kód som čítal vo vetve `k17-n5` (= `main` a4cc3a3, konfigurátory 01 – 05 postavené). Dáta: cenník a vzorová zákazka zo
zadania kola, doplnkové SELECTy nad kópiou `macguyver_stavba_test` (`q.sh`: `katalog_polozka` + posledná `katalog_cena`
modulov N5, `nastavenie_modulu`, `modul` vzorovej zákazky, `sablona_miestnosti`, `zostava`, `konfigurator_definicia`).
Nič som nespúšťal okrem vlastných skriptov v `…/podklady/k17/n5/` (`sumy.mjs` – kontrolné sumy BigInt, `tokeny.mjs` –
dĺžka textu pre AI). Čo je označené **neoverené**, som v kóde nedohľadal alebo by to treba vyskúšať behom.

Skratky:
- **vec** – dlaždica so zdrojom `kusyVMiestnostiach` a bez hlavného riadku (03: WC, radiátor); **výskyt** – jeden výrobok
  s nastavením (výskyt veci má kusy po miestnostiach a „Inde“);
- **„Ako naceniť“** – cenový parameter `ako` veci (§2.2); **odhad** – voľba „Odhad podľa dĺžky“ (príklad ceny za bm);
  **kusová voľba** – voľba so značkou `kus` (výrobok z cenníka firmy alebo „suma podľa výkresu“ – vlastná voľba);
- **príklad** – nová položka cenníka s cenou „príklad“ (štítok, upozornenie pred odoslaním);
- `‹…›` – UUID položky cenníka s týmto názvom (seed ju dohľadá ako 03 – 05).

---

## 1. Zhrnutie

**Čo sa stavia**
- Päť definícií `konfigurator_definicia` na **tom istom stroji** (S1) – voľby v `Modul.konfig`, riadky s `konfigKluc`,
  ten istý strážca, operácie a `SkladanieDynamicke`. **Bez SQL migrácie.** Všetky majú `predajZCennika`,
  `prepisPodlaPolozky` a `udajeDoRiadku` (dekor, rozmer a typ z cenníka idú do ponuky ako v Exceli).
- **Spoločný vzor „výrobok do miestnosti“ (R1) pokrývajú existujúce schopnosti** – nová schopnosť „cena výskytu“
  netreba (§2.2): typ výrobku = **vec** (03), miestnosť = kusy po miestnostiach so značkou, cena = jeden cenový
  parameter „Ako naceniť“ s voľbami **odhad podľa dĺžky** (príklad za bm) · **výrobky z cenníka firmy** · **„+ suma
  podľa výkresu“** (vlastná voľba s názvom a sumou – ako vlastný radiátor 03, cena sa viaže na výrobok, nie na
  dlaždicu). Dve MJ (bm pri odhade, ks pri sume) rozlišujú súčasti s podmienkou na značku voľby – tiež existuje.
- **Osem malých všeobecných schopností jadra** (§8, S; J-N5-3 S – M; voliteľné polia definície – 01 – 05 bajtovo rovnako):
  1. `ParameterText.udaj` – text výskytu („Materiál a dekor“) do údajov riadku → „Materiál / popis“ v ponuke;
  2. `MiestoKusu.okrem` – prvý kus do izby, ktorá nie je obývačka ani kuchyňa (šatník → Spálňa);
  3. `hlavne.parameter` – množstvo súčasti = kusy × číslo výskytu („Dĺžka linky [3,4] m“ – jedno pole pre tri riadky);
  4. rýchly štart „dlhšia strana miestnosti“ aj pri veci (dnes funguje iba pri zdroji z miestností);
  5. vety v bloku veci (`poznamky`) bez podmienky a s odkazom na iný konfigurátor („Drez pridáte v …“);
  6. `Dlazdica.slova` – slová pre agenta („gauč“, „záclony“);
  7. `ParameterCeny.cenaPriCipe: 'kus'` – pri čipe „Ako naceniť“ cena celého výrobku;
  8. `VlastnaVolbaDef.placeholder` – vzor v poli názvu vlastnej voľby.
- Obrazovka: šesť malých rozšírení existujúcich komponentov (§8.2) – najväčšie je telo dlaždice bez hlavného riadku so
  zdrojom z miestností (tapety: čipy miestností + veta „4 rol – steny 17,68 m² + [10] % · rolka vystačí na [5,3] m²“).
- Naplnenie: **13 nových položiek s cenou „príklad“** (odhady za bm / m² / výrez), **6 vlastných prirážok**
  spoločným pomocníkom `doplnVlastnePrirazky` (existuje, k16), 13 rýchlych štartov, 5 odporúčaní (z toho 2 z iného
  konfigurátora), 13 nových ikon.
- **Kontrola Excelu na cent pri všetkých piatich**: 06 **242,00 €** · 08 **574,65 €** · 13 **25 866,05 €** ·
  15 **500,00 €** · 16 **5 226,24 €** (§3 – §7 písm. d, skript `sumy.mjs`).

**Čo sa nestavia:** cena „za výskyt“ mimo vlastnej voľby, výkres ako parameter (výkres nesie názov vlastnej voľby,
`polozka.vykres` sa dá písať v Tabuľke – §2.9), m² kamennej dosky (dĺžka × hĺbka), príplatok za látku, montáž ako
percento z nábytku, prenos dĺžky linky do pracovnej dosky (návrh iba pridá dosku), živé väzby na 12 / 03 (S5),
„Iný výrobok“ ako vec (je „+ Vlastná položka“ kroku s našepkávaním z cenníka), príklady cien pre mobiliár.

**Najväčšie riziká**
1. **E2E testy starého konfigurátora stoja aj na mojich moduloch** – `calunenie` (k4-drot, k4-zostavy, k4-obrazky,
   k4-bezpecnost), `kovovyroba` (k10-agent-sprava, k4-sprava-konfiguratory), `kamenarstvo` (k4-sprava-konfiguratory,
   k4-krok1). Po seede padnú tie, ktoré otvárajú tabuľkové Skladanie (§11.3) – riešenie patrí N6 (S13).
2. **Predvolené voľby a S3** – cenník firmy je celý z jedného projektu; navrhujem jasné pravidlo „typ vs. konkrétny
   výrobok“ (§2.4). Dôsledok: mobiliár nemá predvolený výrobok a jeho štarty dajú riadky „bez ceny“ (§7.d).
3. **Montáž 2 350 € (13) a 418,50 € (16) sú paušály jedného projektu** – ponúkajú sa iba odporúčaním s viditeľnou
   sumou; otázka pre zadávateľa (§13.2).
4. **Text pre AI** – päť nových blokov spolu ~2,5 tis. tokenov (+ veta o veciach v každom), 0,3 – 0,8 tis. na
   konfigurátor, iba keď je modul v zákazke (§2.8).
5. **Poradie seedu** – odporúčania 06 z 13 a z 03 overuje `overDefiniciu` so `zdroje` → 13 sa musí naplniť pred 06 (§9.4).

---

## 2. Spoločný vzor „výrobok do miestnosti“ (R1) – platí pre všetkých päť

### 2.1 Ako to vidí rozpočtár (vzor)

Krok s otázkou („Čo sa ešte vyrobí na mieru?“) a dlaždicami typov výrobkov – **všeobecné typy** (Šatníková skriňa,
TV skrinka, Pracovná doska, Sedačka …), nikdy výrobky jedného bytu (S3).

1. **Vypnutá dlaždica**: ikona, názov, tichý text „od 3 240,00 € za kus“ (najnižšia cena kusu – `cenaZaKus`, existuje),
   „+“. Ťuk = jeden kus do miestnosti podľa značky (Šatník → prvá izba, ktorá nie je obývačka, kuchyňa ani mokrá =
   Spálňa; Kuchynská linka → Kuchyňa; TV skrinka → Obývačka; nič = „Inde“) a otvorí sa editor. Oznam „Pridané:
   Šatníková skriňa · Vrátiť“. Bez potvrdzovania.
2. **Riadok výskytu**: „Spálňa · 1 ks · 1 872,00 €“, ✕ odoberie (oznam s Vrátiť).
3. **Editor výskytu** (`EditorVeci`, existuje):
   - **Kde a koľko** – čipy miestností („Spálňa · 1“, „Inde“), ťuk pridá kus (`KdeAKolko`, existuje);
   - **Ako naceniť** – rádiové čipy: „Odhad podľa dĺžky · 1 872 €“ · „06_ŠATNÍKOVÁ SKRIŇA · 3 244,96 €“ ·
     „15_ŠATNÍKOVÁ SKRIŇA · 759,65 €“ · „+ suma podľa výkresu“ (formulár: Názov [napr. Šatník podľa výkresu 06] · Cena za
     ks [ ] € · Pridať). Cena pri čipe = cena celého výrobku pri tejto voľbe (J-N5-7);
   - **Šírka skrine [2,4] m** – iba pri odhade (číselný parameter, píše sa naživo – `CisloNazivo`);
   - **Materiál a dekor** [napr. korpus a fronty Kronospan 5981 Cashmere] – nepovinné; ide do „Materiál / popis“
     v ponuke (J-N5-1). Pri výrobku z cenníka je prázdne pole s jeho dekorom ako vzorom (placeholder);
   - **Z čoho sa to skladá** – riadky s prepínačom a cenou („Vstavaná skriňa na mieru – do stropu · 2,4 bm × [780,00]
     príklad … 1 872,00 €“); pri sume podľa výkresu jeden riadok „Šatník podľa výkresu 06 · 1 ks × [2 400,00] vlastná“
     s „Uložiť do Správy“ (Admin);
   - **Ešte sa hodí** (vypnuté súčasti ako čipy, existuje) a „+ Vlastná položka“ veci (existuje);
   - päta „Spolu za 1 ks · 1 872,00 €“.
4. **+ Pridať ďalšiu skriňu s iným nastavením** (opakovanie) – druhý šatník do Detskej izby s inou sumou.
5. **Odporúčanie** na konci kroku („K nábytku na mieru patrí montáž, vynáška a doprava.“ + „Pridať · 2 350 €“) a
   **rýchle štarty** v prázdnom module („Začnite jedným klikom“ – 2 – 3 karty „3 položky · 3 672 €“).
6. **Rozpočet naživo** po krokoch (`zoznamRozpoctu`, existuje), ✕ s Vrátiť; spodná lišta so sumou.

Texty sú ľudská reč bez technických slov („suma podľa výkresu“, nie „vlastná voľba“; „Odhad podľa dĺžky“, nie
„príklad za bm“). Jedno hlavné tlačidlo na obrazovke ostáva „Ďalej“ v spodnej lište (ako 03 – 05); „Pridať“
v odporúčaní a štarty sú vedľajšie.

**Šírky.** 1 440: mriežka dlaždíc 2 – 3 v riadku, zapnutá vec cez celý riadok, rozpočet vpravo. 1 024: dlaždice 2 v
riadku, rozpočet v dialógu (ako 03). 390: dlaždice pod sebou, editor celou šírkou, čipy sa zalamujú, ciele ≥ 44 px,
formulár vlastnej voľby pod čipmi v stĺpci (`VlastnaVolba` – existuje), bez vodorovného pretečenia aj pri dlhých
názvoch firmy („01_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM“ – čip zalomí text, `min-w-0`).

### 2.2 Ako to vyjadriť existujúcimi schopnosťami

| Čo rozpočtár chce | Existujúca schopnosť (súbor) | Poznámka |
|---|---|---|
| typ výrobku v miestnosti | vec: `kusyVMiestnostiach` + `bezHlavnehoRiadku` (`generuj.ts`, `kusy.ts`, `DlazdicaVeci`) | 03 |
| miestnosť podľa typu | `MiestoKusu { znacka }`, `{ okno }`, `{ kazda }` | + `okrem` (J-N5-2) |
| viac rovnakých typov s inou cenou | `opakovanie` („+ Pridať ďalšiu …“) | 03 umývadlo |
| (a) výrobok z cenníka firmy | voľba cenového parametra bez položky + mapa súčasti `cena.podlaParametra.volby` (`cenaPodlaVolby`, `ceny.ts:232`) | validácia vyžaduje mapu v súčasti, nie `VolbaCeny.katalog` (`definicia.ts`, „cenu nesie súčasť“) |
| (b) suma podľa výkresu | `VlastnaVolbaDef { druh: 'nazovCena', znacky: ['kus'] }` → voľba `x-…`, cena pod kľúčom `<dl>.ako.<x-…>` (`cenaSucasti`, `ceny.ts:245`) | cena sa viaže na výrobok – druhý šatník s inou sumou = druhá vlastná voľba; „Uložiť do Správy“ = nová voľba + položka (`lib/data/sprava/definicie.ts:574`) |
| (c) odhad z dĺžky | súčasť s pevnou položkou (príklad za bm) a podmienkou `{ nie: { parameter: 'ako', znacka: 'kus' } }` | množstvo z čísla výskytu – **J-N5-3** |
| dve MJ (bm pri odhade, ks pri sume) | `Sucast.podmienka` na značku voľby (`podmienky.ts:132`), MJ súčasti | neuplatnená súčasť nič nevyrobí ani sa neukáže |
| materiál / dekor | `ParameterText` (do názvu cez šablónu `{ parameter }`) | do údajov riadku – **J-N5-1** |
| prirážka firmy | `predajZCennika` + `vlastna_prirazka` + `doplnVlastnePrirazky` (`definicie-seed.ts:651`) | k15 / k16 |
| dekor a rozmer firmy v ponuke | `udajeDoRiadku` (k16) | |
| doplnky (výrezy, doprava koberca) | súčasť `hlavne` (kus na kus), `zapnuta: false` + `cip` = „Ešte sa hodí“ | 03 |
| doprava, montáž na zákazku | dlaždica s hlavným riadkom, zdroj `vypinac` / `rucne` | 03 „Doprava“ |
| odporúčanie montáže / dopravy | `Odporucanie` s podmienkou stavu | 03 |
| návrh z iného konfigurátora | `Odporucanie.zKonfiguratora` (k14) | S5 |
| ku každému oknu | `navrhMnozstva { velicina: 'okna' \| 'miestnostiSOknom' }` | 03 radiátor |
| tapety z plochy stien | zdroj `miestnosti` (`steny`, `jednaStena` + číslo) + súčasť `hlavne { rezerva, delitel }` + `Sucast.hlavna` | 01 maľba + 05 lišty; obrazovka O-1 |
| rýchle štarty | `RychlyStart`, `VyskytStartu { miestnosti: soZnackou … okrem, mnozstvo: pevne / navrh }`, `{ z: 'dlhsiaStranaMiestnosti' }` | štart pri veci – **J-N5-4** |

**Prečo nie nová schopnosť „cena výskytu zadaná rozpočtárom“ (R1).** Kľúč prepisu ceny je dnes voľba, dlaždica,
súčasť alebo položka cenníka – nikdy výskyt. Prepis pri definičnej voľbe „podľa výkresu“ by zdieľali všetky výskyty
tej voľby (dve kuchyne vzorovej zákazky 1.02 / 2.02 → jedna suma). Vlastná voľba má vlastný kľúč, takže **cenu
výrobku** dáva presne a navyše ju Admin uloží do Správy (výrobok sa ponúkne v ďalších zákazkách). Strata oproti „cene
výskytu“: rozpočtár musí napísať aj názov – predvyplní ho vzor (J-N5-8, „napr. Šatník podľa výkresu 06“).

**Prečo nie karty volieb (05, R1 „karty typov“).** `kartyVolieb` = jedna voľba najviac v jednom výskyte s plochami
miestností. Výrobok sa ráta na kusy, ten istý typ sa opakuje s inou cenou a v jednej miestnosti môžu byť dva. Dlaždice
vecí (03) sú karty typov už dnes – s „od … za kus“, kusmi po miestnostiach a „+ Pridať ďalšie …“.

### 2.3 Tvar definície (spoločný pomocník `vyrobok(…)`)

Nový súbor dát `lib/data/jadro/definicie/vyrobky.ts` (iba pomocníci definícií, bez DB – vzor `zdravotechnika.ts`):

```ts
export const ZNACKA_KUS = 'kus'                                   // voľba = celá suma za kus (cenník firmy, podľa výkresu)
const jeKus: PodmienkaVyskytu = { parameter: 'ako', znacka: ZNACKA_KUS }
export const ODHAD: PodmienkaVyskytu = { nie: jeKus }
const M: CastSablony = { miestnosti: true }, MAT: CastSablony = { material: true }

/** Voľba „Odhad podľa dĺžky“ (neutrálna – v krátkom popise výskytu sa neukáže). */
const vOdhad = (nazov = 'Odhad podľa dĺžky'): VolbaCeny => ({ ...volba('odhad', nazov, { neutralna: true }), katalog: null, rozmer: null })
/** Kusová voľba – výrobok z cenníka firmy (cenu nesie mapa súčasti `kus`). */
const vKus = (id: Id, nazov: string): VolbaCeny => ({ ...volba(id, nazov, { znacky: [ZNACKA_KUS] }), katalog: null, rozmer: null })

/** Cenový parameter „Ako naceniť“: odhad (ak je), výrobky firmy, „+ suma podľa výkresu“. */
function ako(volby: VolbaCeny[], predvolena: Id | null, vzor: string): ParameterCeny {
  return { typ: 'cena', id: 'ako', nazov: 'Ako naceniť', podmienka: null, predvolena, pravidlo: null, ukazCenu: true,
    cenaPriCipe: 'kus',                                                       // J-N5-7
    vlastna: { druh: 'nazovCena', text: 'suma podľa výkresu', znacky: [ZNACKA_KUS], placeholder: vzor },  // J-N5-8
    volby }
}
/** Súčasť „celý výrobok“ (ks) – výrobok z cenníka alebo vlastná suma. */
const kus = (nazov: string, mapa: Record<Id, Uuid | null>): Sucast => ({ id: 'kus', nazov, nazovRiadku: [MAT, M], mj: null,
  sekcia: SEKCIA, cena: { druh: 'podlaParametra', parameter: 'ako', volby: bezNull(mapa), pravidlo: null, inak: null },
  mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false, podmienka: jeKus })
/** Súčasť odhadu – príklad za bm × číslo výskytu (J-N5-3). */
const zDlzky = (id: Id, nazov: string, katalog: Uuid | null, x: Partial<Sucast> = {}): Sucast => ({ id, nazov,
  nazovRiadku: [MAT, M], mj: 'bm', sekcia: SEKCIA, cena: cenaKat(katalog), mnozstvo: { druh: 'hlavne', parameter: 'dlzka' },
  zapnuta: true, upravitelna: false, podmienka: ODHAD, ...x })
/** Číslo výskytu (dĺžka) – viditeľné iba pri odhade. */
const dlzka = (nazov: string, predvolene: Cislo, popis: string): ParameterCislo => ({ typ: 'cislo', id: 'dlzka', nazov,
  jednotka: 'm', predvolene, popis, podmienka: ODHAD })
/** Materiál / dekor do ponuky (J-N5-1); v krátkom popise výskytu sa neukáže. */
const popis = (nazov: string, placeholder: string): ParameterText => ({ typ: 'text', id: 'popis', nazov, placeholder,
  podmienka: null, udaj: { pole: 'popis' } })
```

Pravidlá vzoru: poradie súčastí **`kus` prvá** (Správa berie pri „Uložiť do Správy“ MJ a sekciu prvej súčasti s cenou
podľa voľby – `riadkyVariantu(dl, p)[0]`, `lib/data/sprava/definicie.ts:593`); súčasti odhadu majú **pevnú** položku
(nie mapu) – mapu vlastnej voľby tak dostane iba `kus` (`nastavPolozkuVariantu` mapuje do všetkých súčastí s cenou
podľa voľby, `lib/sprava/definicia/upravy.ts:581`). Validácia „voľby parametra nemajú položku, cenu nesie súčasť“
(`definicia.ts`, blok vecí) je splnená.

### 2.4 Predvolené voľby a S3 – pravidlo „typ vs. konkrétny výrobok“

Cenník firmy je celý z importu jedného rozpočtu, ale nie každá položka je „z jedného projektu“ v zmysle S3. Navrhujem
pravidlo, ktoré definície uplatnia výslovne (`predvolena` v dátach, Admin ju zmení v Správe – editor to vie):

| Položka firmy | Príklad | Predvolená? |
|---|---|---|
| **konkrétny výrobok** – číslo výkresu v názve, značka a model, rozmer „podľa výkresu“ jedného bytu | „06_ŠATNÍKOVÁ SKRIŇA“, „Sedačka … – Sira“, „Koberec – FOCUS 3382“, „TECHNICKÝ KAMEŇ Cosentino – SIRIUS SOLID“ | **nikdy** – iba čip na výber |
| **typ** – všeobecný názov | „HÁČIKY“, „Zrkadlo“, „RÁM PRE ZRKADLO“, „ČALÚNENÉ PANELY - POSTEĽ“ | áno, ak typ nemá odhad |
| **služba a sadzba** | „Doprava BB-BS-BB (2x100km)“ 0,40 €/km, „Doprava koberec“, montáže | áno (cena firmy) |

Kde je **odhad** (13 linka, skrine, komoda; 06 dosky; 08 zábradlie; 15 panely, lavica), je predvolený odhad – číslo
hneď sedí s bežnou cenou na Slovensku a štítok „príklad“ hovorí, že sa má overiť. Kde odhad nedáva zmysel (toaletný
stolík, zástena, celý mobiliár), **predvolená voľba nie je žiadna**: riadok „bez ceny“ a v bloku veta „Vyberte
výrobok alebo pridajte vlastný s cenou.“ (O-5). Nie je to predoznačenie – je to otázka.

### 2.5 Ceny (S2)

- `predajZCennika: true` – položky, ktorých `predaj_mj` ≠ round4(nákup × (1 + prirážka modulu)), dostanú pri prvom
  naplnení `vlastna_prirazka` pomocníkom `doplnVlastnePrirazky(tx, kod, …)` (existuje, `definicie-seed.ts:651` – volá
  ho 04 aj 05; nič nové). Položka s cenníkovou cenou (`list`) sa preskočí – sedačka Sira ostáva `list` 2 142 €.
- Výsledok (prepočet `sumy.mjs`, presne ako `najkratsiaPrirazka`):

| Modul (prirážka) | Položka | Nákup → predaj | `vlastna_prirazka` | Predaj / MJ v engine |
|---|---|---|---|---|
| 08 (0,1) | HÁČIKY | 6,60 → 7,59 | **0,15** | 7,59 |
| 13 (0,2) | Montáž, vynáška a doprava | 2 350 → 2 350 | **0** | 2 350 |
| 15 (0,2) | Doprava BB-BS-BB (2x100km) | 0,40 → 0,40 | **0** | 0,40 |
| 16 (0) | Stolička jedálenská – Melody Chair 361-Dote | 226,50 → 333,00 | **0,4701986755** | 333,00000000075 |
| 16 (0) | Koľajnice – Kovová koľajnica Giada 2 exkluziv | 62,90 → 75,48 | **0,2** | 75,48 |
| 16 (0) | Tapety – Marbug EARTH 99112 | 78,20 → 92,00 | **0,1764705882** | 91,99999999724 |

  Ostatné položky modulov N5 sedia s prirážkou modulu (06 všetky, 08 zrkadlo a rám, 13 všetkých 13 výrobkov, 15 panely,
  16 stôl, koberec, stolík, držiak, doprava koberca, doprava a montáž) – `inherit`. 6 položiek 13 bez ceny (Blanco)
  pomocník preskočí (nemajú cenu) a definícia ich nepoužije (§3.h).
- **Príklady** (§9.1) majú nákup aj predaj pri prirážke modulu (vzor 04 / 05), bez vlastnej prirážky → `inherit`.
- **Vlastná voľba** („suma podľa výkresu“) má cenu iba z prepisu pod kľúčom voľby (`zdroj: 'vlastna'`, štítok
  „vlastná“); nákup dopočíta rozhranie pri prirážke modulu (`nakupZPredaja`, existuje).

### 2.6 Generátor – spoločné hraničné prípady

| Prípad | Správanie |
|---|---|
| zákazka bez miestností | veci idú do „Inde“ (03); riadok „… – Inde“; `KdeAKolko`: „Zákazka nemá miestnosti – ťuknutím na „Inde“ pridáte jeden kus.“; štart, ktorého vec nemá predvolené miesto, je stíšený vetou `bezMiesta` („Zákazka nemá kuchyňu.“); tapety (16) nevyrobia nič – veta „Zákazka zatiaľ nemá miestnosti …“ (01) |
| miestnosť bez rozmerov | veci a ich dĺžky ju nepotrebujú (dĺžka je číslo výskytu); štart „dlhšia strana miestnosti“ nechá predvolenú dĺžku (J-N5-4); tapety: 0 m² a čip „bez rozmeru“ (01) |
| zaniknutá miestnosť | kusy sa presunú pod „Inde“ (`zlucZaniknute`, 03), oznam „1 kus je teraz pod „Inde““ |
| vypnutý riadok | prepínač súčasti (03): vypnuté horné skrinky, výrez; riadok zmizne, „+ 1 080,00 €“ |
| ✕ riadku v rozpočte | súčasť sa vypne (03); hlavná súčasť tapiet odoberie výskyt (05 `Sucast.hlavna`) |
| položka bez ceny | voľba bez zvolenej položky (mobiliár) → riadok „bez ceny“, skok na blok (`cielPolozky`); pole ceny sa pri súčasti s cenou podľa voľby bez voľby **neukáže** (O-5 – cena by sa inak zapísala pod kľúč súčasti a „Uložiť do Správy“ by skončil chybou „Cena súčasti … závisí od voľby“, `definicie.ts:655`) |
| vlastná voľba | `x-…` so značkou `kus` → súčasť `kus` (ks) s cenou z prepisu, odhad sa skryje; skript ju nenesie (§2.8) |
| viac výskytov | každý výskyt vlastný riadok (`<výskyt>:<súčasť>`); ten istý príklad v dvoch výskytoch = dva riadky, jedna cena (`k-<uuid>`) |
| prepnutie odhad ↔ výrobok | podmienky súčastí prepnú riadky; zadaná dĺžka a stav súčastí ostávajú vo voľbách (návrat vráti odhad) |
| číslo výskytu 0 / prázdne | `hodnotaParametra` vráti predvolené (`RE_CISLO`); 0 → riadky odhadu nevzniknú (množstvo 0) |

**Bez nových polí je výstup 01 – 05 bajtovo rovnaký** (snímky `snimka-0102`, `snimka-03`, `snimka-04`, zlatá sada 05).

### 2.7 Rozhranie – spoločné prvky

| Prvok | Stav | Komponent / funkcia |
|---|---|---|
| rám, kroky so sumou, Vrátiť, spodná lišta, pôvodné položky | existuje | `HlavickaRamu`, `KrokyKonfiguratora`, `SpodnaListaDynamicka`, `PovodnePolozky` |
| pás miestností | existuje | `PasMiestnosti` (bez plôch – definícia nemá zdroj z miestností; 16 s plochami kvôli tapetám) |
| rýchle štarty | existuje, rozšíriť | `RychleStarty`; popis s riadkami bez ceny „3 položky · ceny doplníte“ / „5 položiek · 2 350 € · 2 bez ceny“ (**O-4**) |
| dlaždica veci, riadok výskytu, editor | existuje | `DlazdicaVeci`, `VyskytDlazdice`, `EditorVeci`, `KdeAKolko` |
| čipy „Ako naceniť“ s cenou kusu | rozšíriť | `ParameterVolby` + `cenyVolieb` (`pohlad.ts:277`) – pri `cenaPriCipe: 'kus'` cena = `cenaJednehoKusu` s danou voľbou (**J-N5-7**) |
| „+ suma podľa výkresu“ | existuje, rozšíriť | `VlastnaVolba` (druh `nazovCena`, vec) – placeholder z definície (**J-N5-8**), MJ ceny podľa súčasti (**O-3**) |
| číslo výskytu („Šírka skrine [2,4] m“) | existuje | `ParameterVolby` typ `cislo` (`PoleCisla`, jedna značka histórie) |
| „Materiál a dekor“ | existuje, rozšíriť | `ParameterVolby` typ `text`; placeholder = popis položky zvoleného výrobku (`PolozkaDefinicie.udaje.popis`) |
| riadky „Z čoho sa to skladá“ | existuje | `RiadokMaterialu` (rozloženie `montaz`): „2,4 bm × [cena] príklad = 1 872 €“; horné skrinky s poľom množstva a „prepočítať“ (upraviteľná) |
| tiché vety v editore veci | rozšíriť | `PoznamkyVyskytu` aj v `EditorVeci` + odkaz na konfigurátor (**O-2**, J-N5-5) |
| veta „Vyberte výrobok …“ pri voľbe bez ceny | nový (malý) | v `EditorVeci` namiesto poľa ceny (**O-5**) |
| odporúčanie | existuje | `Odporucania` (aj `zKonfiguratora`) |
| „+ Vlastná položka“ kroku | existuje | `VlastnaPraca` s našepkávaním z cenníka |
| ikony | nové | §10 |

Prístupnosť ako 03: dlaždice `button aria-pressed`, čipy „Ako naceniť“ `radiogroup`, čísla s prístupným názvom
(„Dĺžka linky v metroch – Kuchynská linka, Kuchyňa“), písanie čísla nestratí focus (kľúč `<výskyt>:<parameter>`),
tmavý režim iba tokeny, `prefers-reduced-motion` bez bliku.

### 2.8 Agent, AI, skripty – spoločné (S7)

| Miesto | Dnes / treba | Ako |
|---|---|---|
| „pridaj šatník do spálne“, „pridaj 2 skrine do spálne a detskej izby“, „pridaj sedačku do obývačky“ | **funguje** (k14 veci) | `pridajKusy`, koncovka miestností; „šatník“ ~ „Šatníková skriňa“ zhodou začiatku slova (**neoverené** `silaZhody`) |
| „pridaj kuchynskú linku 3,6 m“, „parapety 1,2 m“ | **treba** (A-1) | číslo s jednotkou parametra typu číslo dlaždice („3,6 m“ → `dlzka`) – vstup `volby.dlzka`, ktorý `prace.ts:160` už vie; veta „Kuchynská linka – Kuchyňa · dĺžka 3,6 m“ |
| „pridaj gauč“, „záclony do spálne“ | **treba** (J-N5-6) | `Dlazdica.slova` ako ďalší kandidáti v `kandidatiDlazdic`; nejasné → čipy (dnes) |
| „kamenná doska do kuchyne“ | funguje ako nejasné | „doska“ sedí na Pracovnú dosku aj Dosku pod umývadlo → čipy; nič sa nehádá |
| „pridaj montáž nábytku“, „pridaj dopravu“ | funguje (k11) | zapnutie dlaždice; „dopravu 150 km“ – číslo pri dlaždici `rucne` (**neoverené**, ako 03 Doprava) |
| príkaz bez miestnosti („pridaj komodu“) | funguje (k15) | vec bez miesta → otázka čipmi miestností |
| suma v príkaze („šatník za 2 400 €“) | **vedome nie** | cenu povie rozpočtár v bloku („+ suma podľa výkresu“); pravidlo ani AI ceny nepíšu |
| AI `navrhni_prace` | funguje (veci k14) | voľby `ako` (id voľby), `dlzka` a `popis` cez `volby` – **schéma nástroja sa nemení** |
| text pre AI (`textKonfiguratorovPrac`) | **treba** (malé) | `dlazdicaVeci` dnes nesie `kde`, `navrh`, `parametre`, `doplnky`; pridať iba „okrem“ do textu miesta (`textMiesta`) – zvyšok je dnešný tvar. **Odhad** (`tokeny.mjs`): 06 ≈ 0,32 · 08 ≈ 0,33 · 13 ≈ 0,82 · 15 ≈ 0,34 · 16 ≈ 0,70 tis. tokenov + veta o veciach (`VETA_VECI`, ~0,12 tis.) v každom bloku; spolu ~3,1 tis., iba moduly v zákazke. Bloky 01 – 05 a schéma bajtovo rovnako (zlaté reťazce) |
| „Uložiť zákazku ako skript“ (`zo-zakazky.ts`) | funguje (veci) + **treba** (A-2) | vlastná voľba (x-…) sa nezaradí (dnes, `zo-zakazky.ts:188`) – veta „Šatník podľa výkresu 06 – uložte ho do Správy“; **text s `udaj` (dekor) sa do skriptu nezaradí** (patrí jednej zákazke); číslo výskytu (dĺžka) ide ako parameter (dnes) |
| súvislosti (k12, `lib/ai/suvislosti.ts`) | funguje + 2 nové pravidlá dátami | §3.h, §6.h |

### 2.9 Ponuka, PDF, exporty – spoločné (S9)

Generované riadky sú bežné položky – **netreba meniť**: predmet „06_ŠATNÍKOVÁ SKRIŇA – Spálňa“ / „Vstavaná skriňa na mieru
– do stropu – Spálňa“, sekcia položky cenníka, `udaje` z cenníka (`udajeDoRiadku`) a z textu výskytu (J-N5-1) → PDF a
náhľad „Materiál / popis“, „Rozmer (mm)“, „Typ“ (`udajePreKlienta`, `lib/klient/zostav.ts:129`), XLSX stĺpce hárku
(`zosit.ts`). Príklady nájde Kontrola pred odoslaním (nie sú `fixed`). **Výkres:** generátor `vykres` nevyrába a
zosúladenie ho nemení (rozhodnutie 8) – rozpočtár ho napíše v Tabuľke (`?pohlad=tabulka`) ku generovanému riadku a PDF
ho ukáže „Výkres 06“ (`lib/export/pdf/sablona.ts:323`). Pôvodné položky vzorovej zákazky ostávajú „Pôvodné položky (N)“
a suma sa nasadením nemení: 06 (1) 242,00 · 08 (3) 574,65 · 13 (20) 25 866,05 · 15 (2) 500,00 · 16 (10) 5 226,24 €.

---

## 3. 13 Vstavaný nábytok (`vstavany-nabytok`, prirážka 0,2)

### 3.a Ako to vidí rozpočtár

**Krok 1 „Kuchyňa“ – „Bude kuchynská linka na mieru?“** Jedna dlaždica **Kuchynská linka** („od 3 240,00 € za kus“).
Ťuk → kus do Kuchyne, odhad pri dĺžke 3 m: „Kuchyňa · 1 ks · 3 240,00 €“. Editor:
- Kde a koľko: „Kuchyňa · 1“, ostatné miestnosti, „Inde“.
- **Ako naceniť**: „Odhad podľa dĺžky · 3 240 €“ (zvolený) · „02_KUCHYNSKÁ LINKA · 4 799,45 €“ · „11_KUCHYNSKÁ LINKA ·
  3 781,14 €“ · „+ suma podľa výkresu“.
- **Dĺžka linky [3] m** – tichý text „dolné skrinky a pracovná doska“.
- **Materiál a dekor** [napr. dolné skrinky Egger H3156, pracovná doska F041].
- Z čoho sa to skladá: „Dolné skrinky · 3 bm × [624,00] príklad · 1 872,00 €“ · „Pracovná doska laminovaná · 3 bm ×
  [96,00] príklad · 288,00 €“ · „Horné skrinky · [3] bm (prepočítať) × [360,00] príklad · 1 080,00 €“ (prepínač –
  vypnuté = „+ 1 080,00 €“).
- Tiché vety: „Drez, batériu a košový systém pridáte v konfigurátore Drez, batéria a vybavenie kuchyne. *Otvoriť*“ ·
  pri odhade „Kamennú pracovnú dosku pridáte v Kamenárstve – laminovanú dosku potom tu vypnite. *Otvoriť*“.
- Päta „Spolu za 1 ks · 3 240,00 €“; „+ Pridať ďalšiu kuchynskú linku“.

Po napísaní „3,4“ do dĺžky sa riadky a sumy prepočítajú počas písania (3 672,00 €). Po ťuku na „02_KUCHYNSKÁ LINKA“
ostane jeden riadok „02_KUCHYNSKÁ LINKA – Kuchyňa · 1 ks × [4 799,45] · 4 799,45 €“, dĺžka sa skryje, materiál z cenníka
ide do ponuky (placeholder ho ukáže). „+ suma podľa výkresu“ → „Linka podľa výkresu 02 · 3 900 €“ → čip vlastnej voľby,
riadok so štítkom „vlastná“ a „Uložiť do Správy“ (Admin).

**Krok 2 „Skrine a nábytok“ – „Čo sa ešte vyrobí na mieru?“** Dlaždice: **Šatníková skriňa** (Spálňa, odhad „Šírka
skrine [2,4] m“ × 780 €/bm) · **Chodbová skriňa** (Chodba, [2] m × 780) · **TV skrinka** (Obývačka, [2,4] m × 540) ·
**Komoda** (Spálňa, [1,2] m × 540) · **Toaletný stolík** (Spálňa, bez odhadu: „07_ TOALETNÝ STOLÍK · 979,07 €“ · „+ suma
podľa výkresu“) · **Obkladová zástena** (Spálňa, bez odhadu: „16_ ZÁSTENA ZA POSTEĽOU · 786,60 €“ · „17_ZÁSTENA TV STENY ·
522,72 €“ · „18_ZÁSTENA S NOČNÝM STOLÍKOM · 901,07 €“ · „+ …“). Toaletný stolík a zástena po ťuku: riadok „bez ceny“ a
veta „Vyberte výrobok alebo pridajte vlastný s cenou.“ „+ Vlastná položka“ (iný výrobok, s našepkávaním z cenníka).

**Krok 3 „Montáž a doprava“ – „Kto nábytok dovezie, vynesie a zmontuje?“** Dlaždica **Montáž, vynáška a doprava**
(„2 350,00 €“). Odporúčanie, keď je v kroku 1 alebo 2 aspoň jeden výrobok a montáž nie: „K nábytku na mieru patrí
montáž, vynáška a doprava.“ + „Pridať · 2 350 €“. Suma sa dá prepísať v bloku (paušál – §13.2).

**Rozpočet naživo** po krokoch: „Kuchyňa 3 672,00 € · Skrine a nábytok 5 304,00 € · Montáž a doprava 2 350,00 €“.

**Rýchle štarty** (§3.d): „Kuchynská linka podľa dĺžky kuchyne · 3 položky · 3 672 €“ · „Vstavané skrine do spální a
chodby · 2 položky · 5 304 €“ · „Kuchyňa, skrine a montáž · 7 položiek · 12 622 €“.

### 3.b Definícia

Sekcia všetkých riadkov = sekcia položiek cenníka **„Stolárske výrobky_výroba, dodanie, montáž“** (príklady sa založia
v nej). `IZBY_SPALNE = { znacka: 'izba', okrem: ['obyvacka', 'kuchyna', 'mokra'] }` (J-N5-2).

| Krok · dlaždica (ikona) | Zdroj · miesto | Parametre a voľby | Súčasti (pravidlo) → položka · predaj / MJ |
|---|---|---|---|
| `kuchyna` „Kuchyňa“ · **`linka`** Kuchynská linka (`linka`), opakovanie „ďalšiu kuchynskú linku“, tvary linka / linky / liniek | vec · `[{ znacka: 'kuchyna' }]` | `ako`: `odhad` (predvolená) · `k02` 02_KUCHYNSKÁ LINKA · `k11` 11_KUCHYNSKÁ LINKA · vlastná „suma podľa výkresu“ (vzor „napr. Linka podľa výkresu 02“); `dlzka` Dĺžka linky m **3** („dolné skrinky a pracovná doska“, pri odhade); `popis` Materiál a dekor (`udaj: popis`) | `kus` [MAT, M] ks, hlavne, mapa `k02` ‹02_KUCHYNSKÁ LINKA› 4 799,448 · `k11` ‹11_KUCHYNSKÁ LINKA› 3 781,14 · `dolne` Dolné skrinky bm, hlavne × `dlzka` → *Kuchynská linka na mieru – dolné skrinky* **624,00** (príklad) · `doska` Pracovná doska laminovaná bm × `dlzka` → *… – pracovná doska laminovaná* **96,00** · `horne` Horné skrinky bm × `dlzka`, upraviteľná → *… – horné skrinky* **360,00** |
| `skrine` „Skrine a nábytok“ · **`satnik`** Šatníková skriňa (`skrina`) | vec · `[IZBY_SPALNE]` | `ako`: `odhad` · `k06` 06_ŠATNÍKOVÁ SKRIŇA · `k15` 15_ŠATNÍKOVÁ SKRIŇA · vlastná; `dlzka` Šírka skrine **2,4**; `popis` | `kus` (mapa ‹06_…› 3 244,956 · ‹15_…› 759,648) · `skrina` bm × `dlzka` → *Vstavaná skriňa na mieru – do stropu* **780,00** |
| · **`chodbova`** Chodbová skriňa (`vesiak`) | vec · `[{ znacka: 'chodba' }]` | `ako`: `odhad` · `k01` 01_CHODBOVÁ SKRINKA … · `k09` 09_CHODBOVÁ SKRINKA … · vlastná; `dlzka` Šírka **2**; `popis` | `kus` (‹01_…› 1 916,076 · ‹09_…› 1 544,40) · `skrina` → *Vstavaná skriňa na mieru – do stropu* 780,00 |
| · **`tv`** TV skrinka (`komoda`) | vec · `[{ znacka: 'obyvacka' }]` | `ako`: `odhad` · `k04` 04_ TV SKRINKA · `k14` 14_TV SKRINKA · vlastná; `dlzka` Šírka **2,4**; `popis` | `kus` (‹04_…› 1 307,244 · ‹14_…› 1 681,248) · `skrinka` → *Nízka skrinka na mieru – TV skrinka, komoda* **540,00** |
| · **`komoda`** Komoda (`komoda`) | vec · `[IZBY_SPALNE]` | `ako`: `odhad` · `k19` 19_KOMODA · vlastná; `dlzka` Šírka **1,2**; `popis` | `kus` (‹19_KOMODA› 1 292,436) · `skrinka` → *Nízka skrinka …* 540,00 |
| · **`toaletny`** Toaletný stolík (`stolik`) | vec · `[IZBY_SPALNE]` | `ako` (predvolená **žiadna**): `k07` 07_ TOALETNÝ STOLÍK · vlastná; `popis` | `kus` bez podmienky (‹07_…› 979,068) |
| · **`zastena`** Obkladová zástena (`zastena`) | vec · `[IZBY_SPALNE]` | `ako` (žiadna): `k16` 16_ ZÁSTENA ZA POSTEĽOU · `k17` 17_ZÁSTENA TV STENY · `k18` 18_ZÁSTENA S NOČNÝM STOLÍKOM · vlastná; `popis` | `kus` bez podmienky (‹16_›786,60 · ‹17_› 522,72 · ‹18_› 901,068) |
| `montaz` „Montáž a doprava“ · **`montaz`** Montáž, vynáška a doprava (`auto`) | `vypinac` (1 set) | – | hlavný riadok → *Montáž, vynáška a doprava* 2 350 (`own` 0) |

Krok `skrine` má `vlastnaPraca: true` („+ Vlastná položka“), kroky `kuchyna` a `montaz` nie. Opakovanie všetkých vecí
(„ďalšiu skriňu s iným nastavením“ …). Odporúčanie kroku `montaz`: `{ vsetky: [{ niektora: [{ krok: 'kuchyna' }, { krok:
'skrine' }] }, { nie: { dlazdica: 'montaz' } }] }`, text „K nábytku na mieru patrí montáž, vynáška a doprava.“,
`dlazdica: 'montaz'`, `frazy: ['montaz nabytku', 'montaz a dopravu']`. Poznámky dlaždice `linka` (J-N5-5): bez `ak`
„Drez, batériu a košový systém pridáte v konfigurátore Drez, batéria a vybavenie kuchyne.“ s odkazom na
`drez-bateria-a-vybavenie-kuchyne`; `ak: ODHAD` „Kamennú pracovnú dosku pridáte v Kamenárstve – laminovanú dosku potom
tu vypnite.“ s odkazom na `kamenarstvo`. Slová agenta (J-N5-6): linka `['linka', 'kuchyna na mieru']`, satnik
`['satnik', 'satnikova skrina', 'vstavana skrina']`, chodbova `['vesiakova stena', 'predsienova stena']`, tv
`['tv stena']`. Texty definície ako 03 (`inde: 'Inde'`, `vlastnaPraca: 'Vlastná položka'`).

**Prečo pracovná doska laminovaná zvlášť:** kamenná doska (06) ju nahrádza – bez samostatného riadku by sa doska
rátala dvakrát (laminovaná v cene linky + kameň). Spolu 624 + 96 + 360 = **1 080 €/bm** (§9.1).

### 3.c Generátor – hraničné prípady 13 a čo testovať

- Dĺžka 0 alebo vypnuté všetky tri riadky odhadu → výskyt bez riadku („Spolu za 1 ks · 0,00 €“), dlaždica ostáva.
- Horné skrinky s ručným množstvom (upraviteľná, „prepočítať“) – pri zmene dĺžky ostáva ručné (03 správanie).
- Dve kuchyne (vzor 1.02 / 2.02): dva výskyty s rôznymi voľbami → dva riadky; dve vlastné sumy = dve vlastné voľby.
- Kuchyňa bez kuchyne v zákazke → linka „Inde“; štart A stíšený „Zákazka nemá kuchyňu.“.
- Testy (`lib/testy/vyrobky.ts` + `vstavany-nabytok.test.ts`): zlatá sada §3.d, prepnutie odhad ↔ výrobok, vlastná voľba
  s cenou (kľúč `linka.ako.x-…`, zdroj `vlastna`), `udaj` popisu v riadku a prednosť pred popisom z cenníka, IZBY_SPALNE
  pri šablónach aj starších zákazkách (Chodba bez `chodba` → chodbová skriňa „Inde“), štart s dlhšou stranou kuchyne,
  determinizmus a náhodné voľby (`nahodne.test.ts`).

### 3.d Zlatá sada a kontrola Excelu (`sumy.mjs`, miestnosti `MIESTNOSTI_VZORU_01` + Chodba `chodba`)

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Kuchynská linka podľa dĺžky kuchyne“ (dĺžka = dlhšia strana kuchyne 3,4 m) | 3,4 bm × 624 · 3,4 × 96 · 3,4 × 360 | **3 672,00 €** / 3 |
| A0 klik na Kuchynskú linku (predvolená dĺžka 3 m) | 3 × 624 · 3 × 96 · 3 × 360 | 3 240,00 € / 3 |
| B štart „Vstavané skrine do spální a chodby“ | Spálňa + Detská izba 2 ks × 2,4 = 4,8 bm × 780 · Chodba 2 bm × 780 | **5 304,00 €** / 2 |
| C štart „Kuchyňa, skrine a montáž“ | A + B + TV skrinka Obývačka 2,4 bm × 540 + montáž 2 350 | **12 622,00 €** / 7 |
| T1 linka 3,4 m, šatník Spálňa 2,8 m, komoda Detská izba 1,2 m, montáž | 3 672 + 2 184 + 648 + 2 350 | 8 854,00 € / 6 |
| **E kontrola Excelu** – 13 výrobkov voľbou „z cenníka“ (dve linky, dve chodbové, dve TV, dva šatníky, tri zásteny, toaletný stolík, komoda) + montáž | 13 × 1 ks + 1 set | **25 866,05 €** / 14 (presne 25 866,052; náklad 21 946,71 = Excel) |

Odhady na tlačidlách: štarty „3 položky · 3 672 €“, „2 položky · 5 304 €“, „7 položiek · 12 622 €“; odporúčanie
„Pridať · 2 350 €“. **Rozdiel oproti Excelu:** 14 riadkov namiesto 20 – šesť položiek bez ceny (Blanco drezy, batérie,
koše; Excel ich mal v bloku „… VYBAVENIE“) patrí do 12 (R2); predaj je rovnaký, lebo Excel ich nerátal. MJ riadku
06_ŠATNÍKOVÁ SKRIŇA je „ks“ (definícia), v cenníku „set“ – pri množstve 1 bez vplyvu na sumu.

### 3.e Rozhranie 13

Všetko zo §2.7. Navyše nič. Dlaždica Montáž je jednoduchá (hlavný riadok, „2 350,00 €“, ✓ / +) – `DlazdicaPrace`
(existuje).

### 3.f Správa 13 (S8)

Existujúci editor Dlaždíc a volieb vie: veci (miesto prvého kusu, opakovanie, tvary), parametre (cena s voľbami a
vlastnou voľbou, číslo, text), súčasti s podmienkou „Iba pri voľbe“, mapu cien podľa voľby (`CenaEditor` – „Podľa voľby
parametra“), odporúčania, štarty, box „Ceny a riadky v zákazke“, „Uložiť do Správy“ (cena, vlastná voľba – §2.2).
Najmenšie doplnky pre N5 (všetko ľudskou rečou, bez JSON):
1. **Text parametra**: „Kam pôjde text: do názvu riadku / do „Materiál / popis“ v ponuke“ (J-N5-1) – `ParametreDlazdice.tsx:256`.
2. **Miesto prvého kusu**: pri značke „… ale nie …“ (zaškrtávačky značiek, J-N5-2) – `Veci.tsx`.
3. **Súčasť → Množstvo „Podľa počtu kusov“**: „× [Dĺžka linky ▾]“ – výber číselného parametra (J-N5-3) – `SucastiDlazdice.tsx:152`.
4. **Vety v bloku** aj pri veciach (dnes záložka „Návrhy“ iba pri dlaždici z miestností s kartami, B2 k16 bod 2) s voľbou
   „Kedy: vždy / pri voľbe …“ a „Odkaz na konfigurátor [▾]“ (J-N5-5) – `NavrhyDlazdice.tsx:332`.
5. **Slová pre agenta** pri dlaždici (J-N5-6) – Základ dlaždice.
6. **„Pri čipe ukázať cenu celého výrobku“** a „Vzor v poli názvu vlastnej voľby“ (J-N5-7, J-N5-8) – Parametre.
7. **„+ Výrobok z cenníka“** pri cenovom parametri veci s cenou podľa voľby – zovšeobecnený „+ Podlaha z cenníka“
   (`KartyVyrobkov.tsx`, k16 B2 bod 1): výber položky → voľba (názov z položky, značky podľa súčasti, ktorej podmienka ju
   má prijať – zaškrtávačka „Celá suma za kus (riadok „Linka podľa výkresu alebo cenníka“)“ = značka `kus`) a mapa v tej
   súčasti. Dnes to Admin urobí na dvoch miestach (voľba v Parametroch + mapa v `CenaEditor` súčasti).

Zostavy 13: v kópii ostrej žiadne (`zostava` – 0 riadkov) – nič sa nerozbije.

### 3.g Agent, AI, skripty 13

Zo §2.8. Príklady pod poľom: „pridaj kuchynskú linku 3,6 m“, „pridaj šatník do spálne“. Pravidlo „pridaj montáž a
dopravu“ = frázy odporúčania (`Odporucanie.frazy`, k16). AI: „linka podľa výkresu 02“ → voľba `k02` alebo otázka na
sumu (AI ceny nepíše).

### 3.h Prepojenia a súvislosti 13 (S5)

- **Drez, batéria, kôš → 12** (R2): 13 ich nerozpočítava; veta s odkazom v bloku linky. Šesť položiek Blanco ostáva
  v cenníku 13 (seed nič nemaže) a definícia ich nepoužije. **Návrh „zapnúť 12“ nie** – zapnutie konfigurátora je krok 1
  a návrh patrí prijímateľovi: 12 (N4) môže mať `Odporucanie.zKonfiguratora { modul: 'vstavany-nabytok', podmienka:
  { dlazdica: 'linka' } }` („Vo Vstavanom nábytku je kuchynská linka – drez a batéria k nej“). Stabilné id dlaždíc
  13 pre iné skupiny: `linka`, `satnik`, `chodbova`, `tv`, `komoda`, `toaletny`, `zastena`, `montaz`.
- **Súvislosti (k12)** – existujúce pravidlá fungujú bez zmeny nad generovanými riadkami: `nabytok-montaz-doprava`
  (spúšťač „skrin, link, komod, zasten …“, požiadavky montáž a doprava – splní ich „Montáž, vynáška a doprava“; „Pridať
  prácu“ zapne dlaždicu `montaz`), `drez-bateria`. **Nové pravidlo dátami** (B3): `linka-drez` – spúšťač `{ vzory:
  ['kuchynsk'], aj: ['link'] }` v 13, požiadavka „drez“ v moduloch `['drez-bateria-a-vybavenie-kuchyne']` → tichý riadok
  „Kuchynská linka nemá drez – patrí do konfigurátora Drez, batéria a vybavenie kuchyne.“ (bez tlačidla – požiadavka
  iného konfigurátora). **Neoverené:** či `normalizuj` delí „02_kuchynska“ na slová (inak spúšťač na názvy firmy nesedí –
  týka sa aj dnešného `nabytok-montaz-doprava`).
- **18 Réžia (N6)** môže brať „zameranie a montáž nábytku“ zo zapnutých dlaždíc 13 (`zKonfiguratora`).

### 3.i Ponuka 13

Zo §2.9. Dekor firmy (popis položky) ide do ponuky cez `udajeDoRiadku`, dekor napísaný v zákazke cez J-N5-1. Poznámka
modulu „Nábytok vrátane dovozu, vynášky a montáže.“ a platby 50 / 45 / 5 % ostávajú v nastavení modulu.

---

## 4. 06 Kamenárstvo (`kamenarstvo`, prirážka 0,1)

### 4.a Ako to vidí rozpočtár

**Jeden krok „Kamenné dosky“ – „Kde bude kameň?“** Dlaždice:
- **Pracovná doska** („od 1 259,50 € za kus“) → Kuchyňa. Ako naceniť: „Odhad podľa dĺžky · 1 259,50 €“ · „+ suma podľa
  výkresu“. **Dĺžka dosky [3] m**. **Kameň a povrch** [napr. Silestone Calacatta Gold, leštený]. Z čoho sa to skladá:
  „Pracovná doska z technického kameňa, hr. 20 mm · 3 bm × [363,00] príklad · 1 089,00 €“ · „Výrez pre drez alebo
  umývadlo · 1 ks × [110,00] · 110,00 €“ · „Výrez pre varnú dosku · 1 ks × [60,50] · 60,50 €“ (prepínače). Tichá veta
  „Doska z iného kameňa (žula, keramika): napíšte ho do „Kameň a povrch“ a upravte cenu za bm.“
- **Doska pod umývadlo** → Kúpeľňa. Ako naceniť: „Odhad podľa dĺžky · 453,20 €“ · „TECHNICKÝ KAMEŇ Cosentino – SIRIUS
  SOLID · 242,00 €“ · „+ suma podľa výkresu“. Dĺžka [1,2] m. Riadky: doska 1,2 bm × 286 + výrez 110.
- **Kamenné parapety** → miestnosti s oknom; čip „Ku každému oknu · 4“ (návrh – 03); Dĺžka parapetu [1,5] m („na
  jedno okno“). Riadok „Kamenný parapet z technického kameňa – Obývačka, Kuchyňa a 2 ďalšie · 6 bm × [154,00] · 924,00 €“.
- „+ Vlastná položka“ (obklad, schod, sokel – s našepkávaním z cenníka).

Odporúčania (z iného konfigurátora, S5): „Vo Vstavanom nábytku je kuchynská linka – kamenná pracovná doska nahradí
laminovanú.“ + „Pridať pracovnú dosku“; „V Zdravotechnike je umývadlo – ak bude na doske, pridajte kamennú dosku pod
umývadlo.“ + „Pridať dosku“. Pod krokom tichá veta modulu „V cene je materiál, výroba a montáž.“ (poznámka modulu –
kamenár ráta zameranie, dopravu a montáž v cene bm; §13.1 R3).

**Rýchle štarty:** „Pracovná doska do kuchyne · 3 položky · 1 405 €“ · „Kuchyňa a kúpeľňa · 5 položiek · 1 858 €“ ·
„Kamenné parapety ku všetkým oknám · 1 položka · 924 €“.

### 4.b Definícia

Sekcia riadkov **„Kamenárstvo“** (sekcia položky firmy).

| Dlaždica (ikona) | Zdroj · miesto | Parametre a voľby | Súčasti → položka · predaj / MJ |
|---|---|---|---|
| **`pracovna`** Pracovná doska (`kamen`) | vec · `[{ znacka: 'kuchyna' }]` | `ako`: `odhad` (predvolená) · vlastná („napr. Doska podľa výkresu kamenára“); `dlzka` Dĺžka dosky **3**; `popis` Kameň a povrch (`udaj: popis`) | `kus` (mapa prázdna – iba vlastná) · `doska` bm × dlzka → *Pracovná doska z technického kameňa, hr. 20 mm* **363,00** · `vyrezDrez` hlavne (1 na kus), ODHAD → *Výrez pre drez alebo umývadlo* **110,00** · `vyrezVarna` → *Výrez pre varnú dosku* **60,50** |
| **`umyvadlova`** Doska pod umývadlo (`umyvadlo`) | vec · `[{ znacka: 'kupelna' }, { znacka: 'wc' }]` | `ako`: `odhad` · `sirius` TECHNICKÝ KAMEŇ Cosentino – SIRIUS SOLID · vlastná; `dlzka` **1,2**; `popis` | `kus` (‹SIRIUS› 242) · `doska` → *Umývadlová doska z technického kameňa, hr. 20 mm* **286,00** · `vyrez` → *Výrez pre drez alebo umývadlo* 110,00 |
| **`parapet`** Kamenné parapety (`okno`) | vec · `[{ okno: true }]`, `navrhMnozstva { text: 'Ku každému oknu', velicina: 'okna' }` | `ako`: `odhad` · vlastná; `dlzka` Dĺžka parapetu **1,5** („na jedno okno“); `popis` | `kus` · `parapet` → *Kamenný parapet z technického kameňa, hĺbka do 300 mm* **154,00** |

Výrezy sú iba pri odhade (suma podľa výkresu ich obsahuje). Odporúčania kroku: `{ podmienka: { nie: { dlazdica:
'pracovna' } }, zKonfiguratora: { modul: 'vstavany-nabytok', podmienka: { dlazdica: 'linka' } }, … dlazdica: 'pracovna',
tlacidlo: 'Pridať pracovnú dosku' }` a `{ podmienka: { nie: { dlazdica: 'umyvadlova' } }, zKonfiguratora: { modul:
'zdravotechnika', podmienka: { dlazdica: 'umyvadlo' } }, … }` (03 umývadlo = „Montáž nábytkového umývadla“). `vlastnaPraca:
true`. Slová: pracovna `['kuchynska doska', 'kamenna doska do kuchyne']`, parapet `['parapety']`.

**[Rozpor] R3 „m² alebo bm“ – odporúčam bm.** Pracovné dosky majú bežnú hĺbku (600 – 650 mm) a kamenári ich na Slovensku
bežne cenia za bežný meter; rozpočtár pozná dĺžku linky, hĺbku nie. m² by potrebovali druhé číslo vo výskyte a súčin
dvoch čísel (nová schopnosť) a parapety či umývadlové dosky by mali tri rôzne hĺbky. Hĺbku nesie názov príkladu
(„hĺbka do 300 mm“) a dlaždica (pracovná / umývadlová / parapet). **Iné materiály** (žula, keramika – R3) ako ďalšie
príklady nestavám: 3 materiály × 3 dosky = 9 položiek; namiesto toho „Kameň a povrch“ (ide do ponuky) + úprava ceny
za bm (prepis ceny voľby, štítok „upravené“). **Leštená hrana** nie – je v cene bm (štandard kamenárov).

### 4.c Generátor 06 – hraničné prípady

Zo §2.6. Navyše: parapety v zákazke bez okien → návrh 0, čip sa neukáže, kus ide do „Inde“; zmena počtu okien
miestnosti návrh prepočíta, kusy už rozmiestnené sa nemenia (03). Testy: výrezy iba pri odhade, `navrhMnozstva okna`,
odporúčania z 13 a 03 (zapnutý / vypnutý modul, bez dlaždice) – `odporucaniaKroku`.

### 4.d Zlatá sada a kontrola Excelu

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Pracovná doska do kuchyne“ (dĺžka = dlhšia strana kuchyne 3,4 m) | 3,4 bm × 363 · výrez 110 · výrez 60,50 | **1 404,70 €** / 3 |
| A0 klik na Pracovnú dosku (3 m) | 3 × 363 + 110 + 60,50 | 1 259,50 € / 3 |
| B štart „Kuchyňa a kúpeľňa“ | A + Kúpeľňa 1,2 bm × 286 + výrez 110 | **1 857,90 €** / 5 |
| C štart „Kamenné parapety ku všetkým oknám“ | 4 okná × 1,5 m = 6 bm × 154 | **924,00 €** / 1 |
| T1 pracovná doska 3,6 m + doska pod umývadlo z cenníka firmy | 1 306,80 + 110 + 60,50 + 242 | 1 719,30 € / 4 |
| **E kontrola Excelu** – Doska pod umývadlo, voľba „TECHNICKÝ KAMEŇ Cosentino – SIRIUS SOLID“, 1 ks | 1 × 242 | **242,00 €** / 1 (náklad 220,00 = Excel) |

### 4.e – 4.i Rozhranie, Správa, agent, prepojenia, ponuka 06

Rozhranie a Správa zo §2.7 a §3.f (nič navyše). Agent: „pridaj pracovnú dosku 3,4 m“, „parapety ku všetkým oknám“
(návrh veci – k14, **neoverené**, či pravidlo pozná text návrhu „ku každému oknu“), „kamenná doska do kuchyne“ (nejasné
→ čipy). **Prepojenia:** dve odporúčania z iného konfigurátora (S5, existujúca schopnosť k14). **Prenos dĺžky linky
z 13 do dosky nestavám** – prepojenie 05 prenáša miestnosti a voľbu, nie čísla (bola by to nová schopnosť M); doska
dostane dĺžku z kuchyne v štarte, v odporúčaní predvolenú (3 m). Výrez pre drez ↔ 12: nie (výrez je pri odhade
predvolene). 09 umývadlo (N1) – ids dlaždíc 09 nepoznám; odporúčanie z 03 stačí (umývadlo do nábytku je v 03). Ponuka:
poznámka modulu „V cene je materiál, výroba a montáž“ ostáva v nastavení modulu.

---

## 5. 08 Kovovýroba (`kovovyroba`, prirážka 0,1)

### 5.a Ako to vidí rozpočtár

**Jeden krok „Kovové výrobky“ – „Čo sa vyrobí z kovu?“** Dlaždice:
- **Háčiky a vešiaky** („od 7,59 € za kus“) → Chodba (bez chodby Kúpeľňa). Ako naceniť: „HÁČIKY · 7,59 €“ (predvolená –
  typ, §2.4) · „+ suma podľa výkresu“. **Povrch** [napr. čierna prášková farba RAL 9005]. Kusy +/– v „Kde a koľko“.
- **Zrkadlo** → Kúpeľňa: „Zrkadlo · 102,52 €“ · „+ …“.
- **Kovový rám zrkadla** → Kúpeľňa: „RÁM PRE ZRKADLO · 388,64 €“ · „+ …“.
- **Zábradlie** → „Inde“ (byt nemá značku pre schody ani balkón v šablónach okrem `vonkajsia`): „Odhad podľa dĺžky ·
  495 €“ · „+ …“; **Dĺžka zábradlia [3] m**.
- „+ Vlastná položka“ (polica, podnož, mreža – s našepkávaním z cenníka).

**Rýchle štarty:** „Háčiky do chodby a kúpeľne · 1 položka · 46 €“ · „Zrkadlo s kovovým rámom do kúpeľne · 2 položky ·
491 €“.

### 5.b Definícia

Sekcia riadkov **„Kovovýroba“**.

| Dlaždica (ikona) | Zdroj · miesto | Parametre a voľby | Súčasti → položka · predaj / MJ |
|---|---|---|---|
| **`haciky`** Háčiky a vešiaky (`vesiak`) | vec · `[{ znacka: 'chodba' }, { znacka: 'kupelna' }]` | `ako`: `haciky` HÁČIKY (predvolená, `kus`) · vlastná; `popis` Povrch (`udaj: popis`) | `kus` (‹HÁČIKY› 7,59 `own` 0,15) |
| **`zrkadlo`** Zrkadlo (`zrkadlo`) | vec · `[{ znacka: 'kupelna' }, { znacka: 'chodba' }]` | `ako`: `zrkadlo` Zrkadlo (predvolená) · vlastná; `popis` | `kus` (‹Zrkadlo› 102,52) |
| **`ram`** Kovový rám zrkadla (`zrkadlo`) | vec · `[{ znacka: 'kupelna' }]` | `ako`: `ram` RÁM PRE ZRKADLO (predvolená) · vlastná; `popis` | `kus` (‹RÁM PRE ZRKADLO› 388,641) |
| **`zabradlie`** Zábradlie (`zabradlie`) | vec · `[{ znacka: 'vonkajsia' }]` (inak Inde) | `ako`: `odhad` · vlastná; `dlzka` **3**; `popis` | `kus` · `zabradlie` bm × dlzka → *Zábradlie oceľové na mieru, prášková farba* **165,00** |

Typ materiálu firmy („PÁSOVINA HR. 2“) ide do ponuky z položky (`udaje.typ`, `udajeDoRiadku`); textom sa prepisuje
iba popis (povrch). `vlastnaPraca: true`. Slová: haciky `['vesiak', 'vesiaky', 'hacik']`, zabradlie `['zabradlie']`.
Rám ako samostatná vec (nie súčasť zrkadla): vo vzore sú v iných miestnostiach a štart ho nevie zapnúť ako súčasť.

### 5.c – 5.i

Generátor zo §2.6. **Zlatá sada:**

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Háčiky do chodby a kúpeľne“ (po 3 – `miestnosti: soZnackou [chodba, kupelna]`, pevne 3) | 6 ks × 7,59 | **45,54 €** / 1 |
| B štart „Zrkadlo s kovovým rámom do kúpeľne“ | 102,52 + 388,641 | **491,16 €** / 2 (presne 491,161) |
| T1 háčiky 4 do chodby, zrkadlo, zábradlie 2,5 m | 30,36 + 102,52 + 412,50 | 545,38 € / 3 |
| **E kontrola Excelu** – háčiky 11, zrkadlo 1, rám 1 | 83,49 + 102,52 + 388,641 | **574,65 €** / 3 (presne 574,651; náklad 519,11 = Excel) |

Rozhranie, Správa a agent zo §2.7 – §2.8. Prepojenia: žiadne. **Súvislosť:** „Zrkadlo Float s opracovaním“ (m²) je
v 02 Stavba – materiál – rozpočtár nemá rátať zrkadlo dvakrát; navrhujem tichú vetu v bloku Zrkadla „Zrkadlo na mieru
podľa m² je v Stavbe – materiál – rátajte ho iba na jednom mieste.“ s odkazom (J-N5-5). Ponuka zo §2.9 (typ a popis
firmy ostávajú).

---

## 6. 15 Čalúnenie (`calunenie`, prirážka 0,2)

### 6.a Ako to vidí rozpočtár

**Krok 1 „Čalúnenie“ – „Čo sa bude čalúniť?“**
- **Čalúnená posteľ a panely** („od 420,00 € za kus“) → Spálňa. Ako naceniť: „ČALÚNENÉ PANELY - POSTEĽ · 420,00 €“
  (predvolená – typ) · „+ suma podľa výkresu“. **Látka** [napr. III. cenová kategória, Aquaclean] – do ponuky (prázdne =
  popis firmy „látka III. cenová kategória“).
- **Čalúnené nástenné panely** → Spálňa: „Odhad podľa plochy · 288,00 €“ · „+ …“; **Plocha panelov [2] m²**.
- **Čalúnená lavica** → Kuchyňa (jedálenská lavica): „Odhad podľa dĺžky · 396,00 €“ · „+ …“; **Dĺžka lavice [1,5] m**.
- „+ Vlastná položka“.

**Krok 2 „Doprava“ – „Koľko kilometrov bude doprava?“** Dlaždica **Doprava** – pole „[200] km × 0,40 €“ (predvolene 2 ×
100 km, cena firmy). Odporúčanie, keď je v kroku 1 výrobok a doprava nie: „K čalúneniu sa ráta doprava čalúnnika (2 ×
100 km).“ + „Pridať · 80 €“.

**Rýchle štarty:** „Čalúnená posteľ do spálne s dopravou · 2 položky · 500 €“ · „Čalúnené panely za posteľ s dopravou ·
2 položky · 368 €“.

### 6.b Definícia

Sekcia riadkov **„Čalúnenie“**.

| Krok · dlaždica (ikona) | Zdroj · miesto | Parametre a voľby | Súčasti / riadok → položka · predaj / MJ |
|---|---|---|---|
| `calunenie` · **`postel`** Čalúnená posteľ a panely (`postel`) | vec · `[IZBY_SPALNE]` | `ako`: `panely` ČALÚNENÉ PANELY - POSTEĽ (predvolená) · vlastná; `popis` Látka (`udaj: popis`) | `kus` (‹ČALÚNENÉ PANELY - POSTEĽ› 420) |
| · **`panel`** Čalúnené nástenné panely (`zastena`) | vec · `[IZBY_SPALNE]` | `ako`: `odhad` („Odhad podľa plochy“) · vlastná; `dlzka` → **`plocha`** Plocha panelov m² **2** (J-N5-3 s parametrom `plocha`); `popis` | `kus` · `panel` m² × plocha → *Čalúnený nástenný panel na mieru* **144,00** |
| · **`lavica`** Čalúnená lavica (`sedacka`) | vec · `[{ znacka: 'kuchyna' }, { znacka: 'chodba' }]` | `ako`: `odhad` · vlastná; `dlzka` Dĺžka lavice **1,5**; `popis` | `kus` · `lavica` bm × dlzka → *Čalúnená lavica na mieru* **264,00** |
| `doprava` · **`doprava`** Doprava (`auto`) | `rucne` predvolene **200** km | – | hlavný riadok → *Doprava BB-BS-BB (2x100km)* 0,40 (`own` 0) |

Odporúčanie kroku `doprava`: `{ vsetky: [{ krok: 'calunenie' }, { nie: { dlazdica: 'doprava' } }] }`. `vlastnaPraca:
true` v kroku 1. Slová: postel `['postel', 'celo postele']`, panel `['calunene panely', 'obklad steny latkou']`.

**[Rozpor] R5 látka – text, nie príplatok.** Príplatok (`ParameterPriplatku`) násobí iba hlavný riadok (`ceny.ts:281`);
vec hlavný riadok nemá, cenu nesú súčasti – príplatok by nič neurobil a nová schopnosť „príplatok pre súčasti“ by sa
dotkla 03 (vlastný radiátor). Cenová kategória látky je u čalúnnika súčasťou ceny výrobku – rozpočtár ju napíše do
„Látka“ (ide do ponuky) a sumu upraví, alebo zadá sumu podľa výkresu.

### 6.c – 6.i

Generátor zo §2.6 (doprava 0 km → riadok nevznikne, dlaždica ostáva). **Zlatá sada:**

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Čalúnená posteľ do spálne s dopravou“ | 420 + 200 km × 0,40 | **500,00 €** / 2 |
| B štart „Čalúnené panely za posteľ s dopravou“ | 2 m² × 144 + 80 | **368,00 €** / 2 |
| T1 posteľ + lavica 1,6 m do kuchyne + doprava | 420 + 422,40 + 80 | 922,40 € / 3 |
| **E kontrola Excelu** – posteľ 1, doprava 200 km | 420 + 80 | **500,00 €** / 2 (náklad 430,00 = Excel) |

Rozhranie: Doprava je jednoduchá dlaždica s ručným množstvom (`JednoduchaDlazdica`, existuje – „[200] km × [0,40] …
80,00 €“). Správa, agent („pridaj čalúnenú posteľ do spálne“, „doprava 150 km“) zo §2.7 – §2.8. **Nová súvislosť dátami**
(B3): `calunenie-doprava` – spúšťač `{ vzory: ['calun', 'postel', 'lavic'], vylucit: ['doprav'] }`, požiadavka doprava
(`DOPRAVA`) → „Čalúnenie nemá dopravu“ s „Pridať prácu“ (zapne dlaždicu `doprava`). Ponuka zo §2.9.

---

## 7. 16 Mobiliár (`mobiliar`, prirážka 0)

### 7.a Ako to vidí rozpočtár

**Krok 1 „Nábytok“ – „Aký nábytok pôjde do bytu?“** Dlaždice (všetko kúpené výrobky – bez odhadu, bez predvolenej voľby,
§2.4): **Sedačka** (Obývačka) · **Konferenčný stolík** (Obývačka) · **Koberec** (Obývačka; „Ešte sa hodí: Doprava
koberca“) · **Držiak na TV** (Obývačka) · **Jedálenský stôl** (Kuchyňa, inak Obývačka) · **Jedálenské stoličky**
(Kuchyňa, inak Obývačka). Každá vec má jeden parameter s výrobkami firmy ako čipmi s cenou („Sedačka dvojboký modul +
otoman – Sira · 2 142,00 €“) a „+ iný výrobok“ (názov a cena za ks). Po ťuku na dlaždicu: riadok „bez ceny“ a veta
„Vyberte výrobok alebo pridajte iný s cenou.“; po výbere riadok „Sedačka dvojboký modul + otoman – Sira – Obývačka · 1 ks ×
2 142,00 €“. Stoličky: kusy +/– („Kuchyňa · 4“). „+ Vlastná položka“.

**Krok 2 „Tapety a záclony“ – „Budú tapety alebo koľajnice na záclony?“**
- **Tapety** – ťuk otvorí blok bez miestností: „Ťuknite na miestnosti, kde bude tapeta.“ Čipy miestností („Obývačka ·
  43,88 m² stien“ …), **Kde**: „Jedna stena“ (predvolená) · „Všetky steny“, **Dĺžka steny [4] m** (pri jednej stene),
  **Tapeta**: „Tapety – Marbug EARTH 99112 · 92,00 € / rol“ · „+ iná tapeta (názov a cena za rol)“. Veta „**4 rol** –
  steny 17,68 m² + [10] % · rolka vystačí na [5,3] m²“ (obe čísla upraviteľné, „upravené · pôvodne …“, „Uložiť do
  Správy“ – 05). Riadok „Tapety – Marbug EARTH 99112 – Obývačka, Kuchyňa · 4 rol × [92,00] · 368,00 €“. „+ Pridať ďalšiu
  tapetu“.
- **Koľajnice na záclony** → miestnosti s oknom; čip „Do každej miestnosti s oknom · 4“; **Dĺžka koľajnice [3] m** („na
  jedno okno“); výrobok „Koľajnice – Kovová koľajnica Giada 2 exkluziv · 75,48 € / bm“ · „+ iná“. Tichá veta „Montáž
  garniže je v Stavbe – práca (Garniža). *Otvoriť*“.

**Krok 3 „Doprava a montáž“ – „Kto nábytok dovezie a zmontuje?“** Dlaždica **Doprava a montáž nábytku** („418,50 €“)
+ odporúčanie, keď je v kroku 1 kus nábytku: „K nábytku patrí doprava a montáž.“ + „Pridať · 419 €“.

**Rýchle štarty** (bez cien – výrobky vyberá rozpočtár, §13.1 bod 9): „Obývačka: sedačka, stolík, koberec a držiak na TV
· 4 položky · ceny doplníte“ · „Jedáleň: stôl a 4 stoličky · 2 položky · ceny doplníte“ · „Koľajnice na záclony do
miestností s oknom · 1 položka · cenu doplníte“ (O-4).

### 7.b Definícia

Sekcia riadkov **„Mobiliár“**. Pomocník `kusovy(id, nazov, ikona, miesto, volby, vlastnaText)` – vec s parametrom
`vyrobok` (`predvolena: null`, `cenaPriCipe` netreba – jedna súčasť) a súčasťou `kus` bez podmienky.

| Krok · dlaždica (ikona) | Zdroj · miesto | Parametre a voľby | Súčasti → položka · predaj / MJ |
|---|---|---|---|
| `nabytok` · **`sedacka`** Sedačka (`sedacka`) | vec · `[{ znacka: 'obyvacka' }]` | `vyrobok`: `sira` Sedačka dvojboký modul + otoman – Sira · vlastná „iná sedačka“ | `kus` (‹…Sira› **list** 2 142, rabat 15 %) |
| · **`stolik`** Konferenčný stolík (`stolik`) | `[{ znacka: 'obyvacka' }]` | `claris` Konferenčný stolík – Claris · vlastná | `kus` (‹…Claris› 233,33) |
| · **`koberec`** Koberec (`koberec`) | `[{ znacka: 'obyvacka' }]` | `focus` Koberec – FOCUS 3382 krémový · vlastná | `kus` (‹…FOCUS› 74,08) · `doprava` „Doprava koberca“, hlavne, `zapnuta: false`, `cip` → *Doprava koberec* 5,00 |
| · **`tv`** Držiak na TV (`tv`) | `[{ znacka: 'obyvacka' }]` | `alza` Držiak na TV nástenný sklopný – AlzaErgo · vlastná | `kus` (‹…AlzaErgo› 24,08) |
| · **`stol`** Jedálenský stôl (`stol`) | `[{ znacka: 'kuchyna' }, { znacka: 'obyvacka' }]` | `schickeria` Jedálenský stôl - podnož – Schickeria / Invitation Ø60cm · vlastná | `kus` (149,20) |
| · **`stolicky`** Jedálenské stoličky (`stol`) | `[{ znacka: 'kuchyna' }, { znacka: 'obyvacka' }]` | `melody` Stolička jedálenská – Melody Chair 361-Dote · vlastná | `kus` (333,00 `own` 0,4701986755) |
| `steny` · **`tapety`** Tapety (`tapeta`), opakovanie | `miestnosti`: členy `steny` (Kde = všetky) a `jednaStena` s parametrom `stena` (Kde = jedna), predvolené **žiadne**, `bezHlavnehoRiadku` | `rozsah` (info) Jedna stena (predvolená) · Všetky steny; `stena` číslo m **4** („dĺžka × výška miestnosti“, pri jednej stene); `tapeta` (cena): `marburg` Tapety – Marbug EARTH 99112 · vlastná „iná tapeta“ | `rolky` Tapeta [MAT, M], mj rol, **hlavná**, upraviteľná, `hlavne { rezerva: 10, delitel: 5,3, textDelitela: 'rolka vystačí na' }`, mapa `marburg` → *Tapety – Marbug EARTH 99112* 92,00 (`own` 0,1764705882) |
| · **`kolajnice`** Koľajnice na záclony (`garniza`) | vec · `[{ okno: true }]`, `navrhMnozstva { text: 'Do každej miestnosti s oknom', velicina: 'miestnostiSOknom' }` | `vyrobok`: `giada` Koľajnice – Kovová koľajnica Giada 2 exkluziv · vlastná „iná koľajnica“; `dlzka` Dĺžka koľajnice **3** („na jedno okno“) | `kus` mj bm, hlavne × dlzka (‹…Giada› 75,48 `own` 0,2) |
| `doprava` · **`montaz`** Doprava a montáž nábytku (`auto`) | `vypinac` | – | hlavný riadok → *Doprava a montáž nábytok* 418,50 |

Odporúčanie kroku `doprava`: `{ vsetky: [{ krok: 'nabytok' }, { nie: { dlazdica: 'montaz' } }] }`, `frazy: ['dopravu a
montaz nabytku']`. Poznámka `kolajnice` (J-N5-5): „Montáž garniže je v Stavbe – práca (Garniža).“ s odkazom na
`stavba-praca` (01 sa nemení – S1). Slová: sedacka `['gauc', 'pohovka', 'sedaciu supravu']`, kolajnice `['zaclony',
'garnize', 'kolajnicu']`, tapety `['tapetu', 'tapety']`, stolicky `['stolicky', 'stolicku']`, tv `['drziak']`.

**[Rozpor] R6 koľajnice „z dĺžky okien / stien“ – odporúčam vec po miestnostiach s oknom × dĺžka.** Miestnosť má počet
okien, nie ich šírku; dĺžka steny s oknom sa z rozmerov nedá určiť (nevieme, ktorá stena). Vzor: 3,426 + 2,934 m v dvoch
izbách = 2 kusy × 3,18 m (rovnaký súčet). Rôzne dĺžky v izbách = „+ Pridať ďalšiu koľajnicu“. **Stôl a stoličky** sú
dve veci (nie jedna s „4 stoličky na stôl“): príkaz „pridaj 4 stoličky“ dá 4 kusy, barové stoličky bez stola fungujú,
počítadlo stoličiek je „Kde a koľko“.

### 7.c Generátor 16 – hraničné prípady

Zo §2.6. Navyše: tapety bez miestností → q = 0, žiadny riadok, veta „Ťuknite na miestnosti …“; miestnosť bez rozmerov →
0 m² („bez rozmeru“ v čipe); jedna stena dlhšia než steny miestnosti → `min(steny, d × výška)` (01); rolky ⌈r2(m² × 1,1) ÷
5,3⌉ – poradie zaokrúhlení ako lišty 05 (r2 pred nahor); ručný počet rolí (upraviteľná) – „prepočítať“. Štyri stoličky dá
štart `pevne 4` (zvyčajné počty netreba – 16 nemá mriežku). Testy: tapety (jedna stena, všetky steny, dve
miestnosti, rezerva 0 a 15 %, rolka 5,0), koľajnice s návrhom okien, `list` sedačky (rabat ostáva), `own` stoličiek a
tapiet na cent, riadky bez ceny v štartoch (popis O-4).

### 7.d Zlatá sada a kontrola Excelu

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A štart „Obývačka: sedačka, stolík, koberec a držiak na TV“ | 4 × 1 ks, všetky bez ceny | **0,00 €** / 4 (4 bez ceny) |
| B štart „Jedáleň: stôl a 4 stoličky“ (`stolicky` pevne 4) | 1 + 4 ks bez ceny | **0,00 €** / 2 (2 bez ceny) |
| C štart „Koľajnice na záclony do miestností s oknom“ | návrh 4 ks × 3 m = 12 bm bez ceny | **0,00 €** / 1 (1 bez ceny) |
| T1 obývačka a jedáleň z cenníka firmy (sedačka, stolík, koberec + doprava, držiak, stôl, 4 stoličky), koľajnica Obývačka 4,2 m, tapety Obývačka + Kuchyňa jedna stena 3,4 m (17,68 m² + 10 % = 19,45 → **4 rol**), doprava a montáž | 2 142 + 233,33 + 74,08 + 5 + 24,08 + 149,20 + 1 332,000000003 + 317,016 + 367,99999998896 + 418,50 | **5 063,21 €** / 10 |
| T2 tapety Spálňa, jedna stena 4 m (10,40 m² + 10 % = 11,44 → 3 rol) | 3 × 91,99999999724 | 276,00 € / 1 |
| **E kontrola Excelu** – 10 položiek vzoru (stoličky 4, koľajnice 2 ks × 3,18 m = 6,36 bm, tapety výpočtom 4 rol, doprava koberca súčasťou) | ako T1 s 6,36 bm koľajníc | **5 226,24 €** / 10 (presne 5 226,24279999196; náklad 4 343,73 = Excel) |

Presnosť: riadky `own` stoličiek (333,00000000075) a tapiet (91,99999999724) sa odchyľujú od cenníka o < 1e-9 / MJ; suma
na cent sedí (§10.1 bod 6 k16 – engine sa nemení).

### 7.e Rozhranie 16

Zo §2.7 a navyše **O-1** – telo dlaždice Tapety (bez hlavného riadku, zdroj z miestností, opakovanie) v `EditorVeci`:
čipy miestností s plochou stien (vzor `cipyKamPojde` / 01 `cipyMiestnosti` – výber, nie vynechanie), parametre, veta
hlavného (`vetaHlavneho`, `TeloDoplnku` 05) s dvoma poľami v riadku `RiadokMaterialu` a základom „steny 17,68 m²“ (O-6),
pole ceny za rol. Pás miestností s plochami (`plochy: true` – definícia má zdroj z miestností). Stoličky – počítadlo
v „Kde a koľko“ (existuje).

### 7.f – 7.i

Správa zo §3.f (tapety: rezerva a „rolka vystačí na“ pri pravidle „Počet z množstva“ – existuje od k16). Agent: „pridaj
4 stoličky do kuchyne“, „tapety v spálni“ (01 koncovka miestností – **neoverené** predložka „v“), „záclony do všetkých
izieb“ (slová + návrh – **neoverené**). AI: tapety ako dlaždica z miestností (01 tvar), ostatné veci. Prepojenia: žiadne
prichádzajúce; 18 (N6) môže brať „Mobiliár dodanie a inštalácia“ zo zapnutých dlaždíc 16. Súvislosť `mobiliar-doprava`
(existuje) splní „Doprava a montáž nábytok“ aj „Doprava koberec“. Ponuka zo §2.9.

---

## 8. Schopnosti jadra (ID, tvar, veľkosť)

Všetky sú voliteľné polia (`?:`, `.optional()`), rozhodujú sa podľa tvaru definície, bez vetvy „ak modul = …“;
definícia bez nich dáva bajtovo ten istý výstup (S1). Žiadna migrácia.

### 8.1 Jadro (fáza A)

| ID | Názov | Presný tvar (typy.ts / zod) | Kto | Veľkosť | Bez nej by sa stratilo | Test |
|---|---|---|---|---|---|---|
| **J-N5-1** | text výskytu do údajov riadku | `ParameterText & { udaj?: { pole: 'vyrobca' \| 'popis' \| 'typ' \| 'rozmer' \| 'kodProduktu'; sucasti?: Id[] } }`; zod `udaj: z.strictObject({ pole: z.enum([...]), sucasti: z.array(id).min(1).max(20).optional() }).optional()`. Generátor: neprázdny orezaný text viditeľného parametra → `riadok.udaje = { ...(snímka pri udajeDoRiadku), [pole]: text }` pre riadky výskytu (hlavný + súčasti, pri `sucasti` iba tie); `kratkyPopis` text s `udaj` vynechá (dlhý dekor nie je popis výskytu). `overDefiniciu`: `sucasti` existujú | 13, 06, 08, 15 | S | dekor zadaný v zákazke by nešiel do „Materiál / popis“ – iba do názvu riadku (dlhé názvy, Excel ho mal v stĺpci popis) | `generuj.test.ts`: prednosť pred popisom z cenníka, prázdny text = cenník, skrytý parameter nič, bez `udajeDoRiadku`; strážca porovná `udaje` (`POLIA_GENEROVANE`) |
| **J-N5-2** | miesto kusu „okrem“ | `MiestoKusu = { znacka: string; okrem?: string[] } \| …`; zod `okrem: z.array(znackaSchema).min(1).max(20).optional()`; `splnaMiesto` (`kusy.ts:34`): značka a žiadna z `okrem`; `textMiesta` (validácia, AI) „miestnosť so značkou izba okrem obyvacka, kuchyna, mokra“ | 13, 15 | S | šatník, komoda, posteľ by išli do Obývačky (prvá `izba`) – rozpočtár by ich presúval | `kusy.test.ts`: vzor, šablóna, staršia zákazka; `miestoKusu` s obsadenými |
| **J-N5-3** | množstvo súčasti z čísla výskytu | `PravidloSucasti { druh: 'hlavne'; …; parameter?: Id }` – q = hlavné × krat × hodnota parametra typu `cislo` (pri skrytom parametri jeho hodnota – súčasť je skrytá podmienkou); zod `parameter: id.optional()`; `overDefiniciu`: parameter je typu `cislo` tej dlaždice („Množstvo na kus odkazuje na parameter, ktorý nie je číslo.“) | 13, 06, 08, 15, 16 | S – M | odhad dĺžky by potreboval `krat` v každej súčasti zvlášť (linka 3× to isté číslo), štart by dĺžku nevedel nastaviť z miestnosti a agent / AI by ju nevedeli povedať (`volby.dlzka` už vedia) | `generuj.test.ts`: tri súčasti z jedného čísla, 0, ručné množstvo upraviteľnej súčasti; snímky 01 – 05 bez zmeny |
| **J-N5-4** | štart „dlhšia strana miestnosti“ pri veci | `konfigZRychlehoStartu` (`volby.ts:327`): pri `{ z: 'dlhsiaStranaMiestnosti' }` vec berie prvú miestnosť s kusom (poradie miestností), dnes `vyskyt.miestnosti[0]` (pri veci prázdne – parameter ostane predvolený) | 13, 06 | S | štart „linka podľa dĺžky kuchyne“ by dal vždy 3 m | `volby.test.ts`: vec v kuchyni 3,4 m, Inde = predvolené, 01 farebná stena bez zmeny |
| **J-N5-5** | vety v bloku bez podmienky a s odkazom | `PoznamkaVyskytu = { ak?: PodmienkaVyskytu; text: string; kym?: PodmienkaStavu; odkaz?: { modul: string; text: string } }` (`ak` dnes povinná); zod `ak: …optional()`, `odkaz: z.strictObject({ modul: kodModuluSchema, text: neprazdny(80) }).optional()`; `poznamkyVyskytu` (`pohlad.ts`) bez `ak` = vždy, odkaz → `cesty.modul(kod)` | 13, 08, 16 (a ktokoľvek) | S | „Drez pridáte v …“ by potrebovalo umelú podmienku (zod `vsetky` min 1) a nedalo by sa kliknúť | `pohlad.test.ts`, zod round-trip; 05 poznámky bez zmeny |
| **J-N5-6** | slová pre agenta | `Dlazdica & { slova?: string[] }` (normalizované, max 10, `text(60)`); `kandidatiDlazdic` (`lib/agent/prikaz.ts`) ich berie ako ďalšie mená dlaždice | 13, 16, 06, 08, 15 | S | „gauč“, „záclony“, „vešiak“ by nenašli dlaždicu (dnes zhoda iba s názvom) | `prikaz.test.ts`: synonymum, nejasné s 01 „Garniža“ → čipy |
| **J-N5-7** | cena pri čipe = celý výrobok | `ParameterCeny & { cenaPriCipe?: 'kus' }`; `cenyVolieb` (`pohlad.ts:277`): pri `'kus'` cena čipu = `cenaJednehoKusu(z, dl, { parametre: { ...vyskyt.parametre, [p.id]: voľba } })` (engine, s číslami výskytu) | 13, 06, 08, 15 | S | čip „Odhad podľa dĺžky“ by bol bez ceny (mapa súčasti `kus` odhad nemá) a čipy výrobkov by neboli porovnateľné s odhadom | `pohlad.test.ts`; 03 radiátor (bez poľa) bez zmeny |
| **J-N5-8** | vzor v poli vlastnej voľby | `VlastnaVolbaDef & { placeholder?: string }` (`text(80)`); `VlastnaVolba.tsx:66` ho použije namiesto pevných vzorov podľa id parametra (`parameter === 'farba'` …) | všetky | S | „napr. iný typ a rozmer“ namiesto „napr. Šatník podľa výkresu 06“ | RTL `prvky.test.tsx` |

### 8.2 Obrazovka (fáza B1) – bez zmeny typov

| ID | Čo | Kde | Veľkosť |
|---|---|---|---|
| **O-1** | telo dlaždice bez hlavného riadku so zdrojom `miestnosti` v `EditorVeci`: čipy miestností (výber) s veličinou, parametre, riadok hlavnej súčasti s vetou hlavného (rezerva + deliteľ ako `TeloDoplnku`) | `EditorVeci.tsx`, `RiadokMaterialu.tsx`, `pohlad.ts` (`cipyMiestnosti` / `cipyKamPojde`) | S – M |
| **O-2** | `EditorVeci` kreslí `dl.poznamky` (`PoznamkyVyskytu` 05) s odkazom (J-N5-5) | `EditorVeci.tsx`, `PoznamkyVyskytu.tsx` | S |
| **O-3** | MJ ceny vo formulári vlastnej voľby = MJ súčasti s cenou podľa tohto parametra (koľajnica „Cena za bm“, tapeta „Cena za rol“), inak MJ dlaždice | `VlastnaVolba.tsx:66` | S |
| **O-4** | popis rýchleho štartu s riadkami bez ceny: všetky bez ceny „N položiek · ceny doplníte“, časť „N položiek · X € · K bez ceny“ | `rychleStarty` (`pohlad.ts:659`) – **neoverené**, či niektorý štart 01 – 05 má riadok bez ceny (01 má 4 položky bez ceny v cenníku); ak áno, text 01 sa zmení – vtedy iba pri všetkých bez ceny | S |
| **O-5** | súčasť s cenou podľa voľby bez zvolenej voľby: bez poľa ceny, veta „Vyberte výrobok alebo pridajte iný s cenou.“ | `RiadokMaterialu.tsx`, `EditorVeci.tsx` | S |
| **O-6** | `vetaHlavneho` pri zdroji z miestností: základ podľa veličiny členov („steny 17,68 m²“, „jedna stena …“) namiesto „množstvo …“ | `pohlad.ts:2310` | S |

### 8.3 Agent (fáza B3) a Správa (fáza B2)

| ID | Čo | Veľkosť |
|---|---|---|
| **A-1** | pravidlo bez AI: „<číslo> m / m² / bm“ pri dlaždici s číselným parametrom tej jednotky → `volby.<parameter>` („pridaj kuchynskú linku 3,6 m“) | S |
| **A-2** | skript: text s `udaj` sa nezaradí; veta o vlastných voľbách veci („uložte ho do Správy“) | S |
| **A-3** | text pre AI: `okrem` v texte miesta; žiadny nový kľúč | S |
| **A-4** | súvislosti dátami: `linka-drez`, `calunenie-doprava` (`lib/ai/suvislosti.ts`) | S |
| **S-1 – S-7** | editor: §3.f body 1 – 7 | M spolu |

---

## 9. Naplnenie dát

### 9.1 Nové položky s cenou „príklad“ (13)

Všetky: bez vlastnej prirážky (`inherit` pri prirážke modulu), sekcia = sekcia položiek firmy modulu, zdroj ceny `rucne`
s `POPIS_PRIKLADU_CENY`, `udaje.popis` = čo príklad predpokladá (ide do ponuky). Ceny bez DPH, Slovensko 2026.

| Modul | Názov | MJ | Nákup | Predaj | `udaje.popis` | Zdôvodnenie |
|---|---|---|---|---|---|---|
| 13 | Kuchynská linka na mieru – dolné skrinky | bm | 520,00 | 624,00 | korpus a fronty laminovaná DTD, výsuvy s tlmením | linky firmy 3 781,14 a 4 799,45 € pri kuchyni 3,4 m = 1 112 – 1 412 €/bm celkom; trh (lamino na mieru) 700 – 1 300 €/bm; 1 080 €/bm spolu |
| 13 | Kuchynská linka na mieru – pracovná doska laminovaná | bm | 80,00 | 96,00 | laminovaná pracovná doska 38 mm | Egger / Kronospan 38 mm s hranou a montážou 70 – 120 €/bm |
| 13 | Kuchynská linka na mieru – horné skrinky | bm | 300,00 | 360,00 | korpus a fronty laminovaná DTD | horné ~ 1/3 ceny linky |
| 13 | Vstavaná skriňa na mieru – do stropu | bm | 650,00 | 780,00 | korpus a fronty laminovaná DTD, posuvné alebo otváravé dvere | šatníky / chodbové firmy 759 – 3 245 € (rôzne šírky); trh 500 – 900 €/bm |
| 13 | Nízka skrinka na mieru – TV skrinka, komoda | bm | 450,00 | 540,00 | korpus a fronty laminovaná DTD | TV skrinky a komoda firmy 1 292 – 1 681 € ≈ 2,4 – 3 m; trh 350 – 650 €/bm |
| 06 | Pracovná doska z technického kameňa, hr. 20 mm | bm | 330,00 | 363,00 | technický kameň (kremenný kompozit), hĺbka do 650 mm, vrátane zamerania a montáže | trh 300 – 450 €/bm |
| 06 | Umývadlová doska z technického kameňa, hr. 20 mm | bm | 260,00 | 286,00 | hĺbka do 550 mm | firma: doska pod umývadlo 220 € nákup (~0,8 – 1 m) |
| 06 | Kamenný parapet z technického kameňa, hĺbka do 300 mm | bm | 140,00 | 154,00 | technický kameň 20 mm | trh 120 – 180 €/bm |
| 06 | Výrez pre drez alebo umývadlo | ks | 100,00 | 110,00 | podstavný, leštený | trh 80 – 150 € |
| 06 | Výrez pre varnú dosku | ks | 55,00 | 60,50 | – | trh 40 – 80 € |
| 08 | Zábradlie oceľové na mieru, prášková farba | bm | 150,00 | 165,00 | oceľ, prášková farba | trh jednoduché oceľové 120 – 250 €/bm |
| 15 | Čalúnený nástenný panel na mieru | m2 | 120,00 | 144,00 | látka podľa výberu | trh 100 – 180 €/m² |
| 15 | Čalúnená lavica na mieru | bm | 220,00 | 264,00 | látka podľa výberu, molitan, drevená kostra | trh 200 – 350 €/bm |

Položky bez ceny, ktoré konfigurátor potrebuje: **žiadne** (6 Blanco položiek 13 definícia nepoužije). Existujúce ceny,
názvy, MJ, údaje ani nastavenia modulov seed nemení.

### 9.2 Vlastné prirážky (6) – §2.5

### 9.3 Čísla pravidiel s pôvodom

| Číslo | Kde | Pôvod |
|---|---|---|
| 3 m linka, 2,4 m šatník / TV, 2 m chodbová, 1,2 m komoda | predvolené čísla výskytu 13 | predpoklad (bežný panelák); štart berie dĺžku kuchyne |
| 3 m doska, 1,2 m umývadlová, 1,5 m parapet | 06 | predpoklad (kuchyňa vzoru 3,4 m, okno 1,2 – 1,5 m) |
| 3 m zábradlie | 08 | predpoklad |
| 2 m² panely, 1,5 m lavica | 15 | predpoklad (čelo postele 1,6 – 2 m × 1 m) |
| **200 km** doprava | 15 | cenník a Excel (2 × 100 km) |
| 4 m stena, **10 %** rezerva, **5,3 m²** rolka | 16 tapety | rolka 0,53 × 10,05 m = 5,33 m²; rezerva na raport – predpoklad; vzor 4 rol overený výpočtom (Kuchyňa + Obývačka, 3,4 m) |
| 3 m koľajnica na okno | 16 | vzor 6,36 bm v 2 izbách (≈ 3,18 m) |
| 4 stoličky | 16 štart | Excel (4 ks) |

### 9.4 Postup seedu (`definicie-seed.ts`)

Pre každý modul `naplnDefiniciuNN` ako 03 – 05 (ak modul má revíziu, nerobí nič; `doplnVlastnePrirazky` pred novými
položkami; `kat(…)` / `nova(…)`; ceny „príklad“ iba položkám bez záznamu ceny; `overDefiniciu(def, { zdroje })`;
`doplnMjPoloziek`; `nastavenie_modulu.definicia_id`; audit `system`). **Poradie: 13 pred 06** (odporúčanie 06 z 13
overuje `zdroje` – inak by sa vynechalo s hlásením ako prepojenie 05). Neprejdené odporúčanie z iného konfigurátora seed
vynechá s hlásením (pomocník `bezPrepojenia` k16 rozšíriť o `zKonfiguratora` – S). Šablóny miestností sa nemenia.
Zdroje dát: `lib/data/jadro/definicie/{vyrobky,kamenarstvo,kovovyroba,vstavany-nabytok,calunenie,mobiliar}.ts`.

### 9.5 Rýchle štarty (13) – prehľad

| Modul | id · názov (ikona) | Výskyty | `bezMiesta` |
|---|---|---|---|
| 13 | `linka` Kuchynská linka podľa dĺžky kuchyne (`linka`) | linka (`dlzka: { z: 'dlhsiaStranaMiestnosti' }`) | „Zákazka nemá kuchyňu.“ |
| 13 | `skrine` Vstavané skrine do spální a chodby (`skrina`) | satnik (`miestnosti: IZBY_SPALNE` ako výber) · chodbova | „Zákazka nemá spálňu ani chodbu.“ |
| 13 | `vsetko` Kuchyňa, skrine a montáž (`domov`) | linka (`dlzka` z kuchyne) · satnik (IZBY_SPALNE) · chodbova · tv · montaz (`ak: { niektora: [{ krok: 'kuchyna' }, { krok: 'skrine' }] }`) | – |
| 06 | `pracovna` Pracovná doska do kuchyne (`kamen`) | pracovna (`dlzka` z kuchyne) | „Zákazka nemá kuchyňu.“ |
| 06 | `kuchynaKupelna` Kuchyňa a kúpeľňa (`domov`) | pracovna (`dlzka` z kuchyne) · umyvadlova | – |
| 06 | `parapety` Kamenné parapety ku všetkým oknám (`okno`) | parapet (`mnozstvo: navrh`) | „Zákazka nemá okná.“ |
| 08 | `haciky` Háčiky do chodby a kúpeľne (`vesiak`) | haciky (`soZnackou [chodba, kupelna]`, pevne 3) | „Zákazka nemá chodbu ani kúpeľňu.“ |
| 08 | `zrkadlo` Zrkadlo s kovovým rámom do kúpeľne (`zrkadlo`) | zrkadlo · ram | „Zákazka nemá kúpeľňu.“ |
| 15 | `postel` Čalúnená posteľ do spálne s dopravou (`postel`) | postel · doprava | „Zákazka nemá spálňu.“ |
| 15 | `panely` Čalúnené panely za posteľ s dopravou (`zastena`) | panel · doprava | „Zákazka nemá spálňu.“ |
| 16 | `obyvacka` Obývačka: sedačka, stolík, koberec a držiak na TV (`sedacka`) | sedacka · stolik · koberec · tv | „Zákazka nemá obývačku.“ |
| 16 | `jedalen` Jedáleň: stôl a 4 stoličky (`stol`) | stol · stolicky (pevne 4) | – |
| 16 | `zaclony` Koľajnice na záclony do miestností s oknom (`garniza`) | kolajnice (`mnozstvo: navrh`) | „Zákazka nemá okná.“ |

Štarty iba pridávajú (`pridajZoStartu`), jedna dávka, oznam „Nastavené: …“ ako 03 – 05; nič ďalšie nepredoznačia.

---

## 10. Ikony (S11)

Existujúce: `vesiak` (Chodbová skriňa, Háčiky), `umyvadlo` (Doska pod umývadlo), `okno` (Parapety), `tv` (Držiak na TV),
`garniza` (Koľajnice), `auto` (Doprava, Montáž a doprava), `domov` (štarty „všetko“). **`doska`** (indukčná varná doska) a
**`skrinka`** (dátová skrinka) sa **nepoužijú** – kreslia niečo iné (`Icon.tsx:393, 435`).

| Nová ikona | Čo kreslí (mriežka 24, čiara 2, zaoblené) | Dlaždice / štarty |
|---|---|---|
| `linka` | kuchynská linka – dolné skrinky s doskou a dve horné skrinky | Kuchynská linka (13), štart |
| `skrina` | vysoká dvojdverová skriňa s úchytkami | Šatníková skriňa (13), štart |
| `komoda` | nízka skrinka s tromi zásuvkami na nožičkách | TV skrinka, Komoda (13) |
| `stolik` | malý stolík so štyrmi nohami (bočný pohľad) | Toaletný stolík (13), Konferenčný stolík (16) |
| `zastena` | stena z troch zvislých panelov | Obkladová zástena (13), Čalúnené panely (15) |
| `kamen` | doska s hranou a kresbou žilky | Pracovná doska (06), štart |
| `zrkadlo` | oválne zrkadlo s rámom a odleskom | Zrkadlo, Kovový rám (08) |
| `zabradlie` | madlo so zvislými priečkami | Zábradlie (08) |
| `postel` | posteľ s čelom (bočný pohľad) | Čalúnená posteľ (15), štart |
| `sedacka` | pohovka s operadlom a dvoma vankúšmi | Sedačka (16), Čalúnená lavica (15), štart |
| `stol` | stôl so stoličkou | Jedálenský stôl, Stoličky (16), štart |
| `koberec` | obdĺžnik so strapcami na kratších stranách | Koberec (16) |
| `tapeta` | rolka tapety s rozvinutým pásom so vzorom | Tapety (16) |

Kreslí ich jeden agent obrazovky pre všetky skupiny (S11); `Icon.tsx` je spoločný súbor.

---

## 11. Testy

### 11.1 Nové

- **Zlatá sada** `lib/kalkulacia/konfigurator/vyrobky.test.ts` (+ `lib/testy/vyrobky.ts`: preklad názvov na pevné id,
  snímka cien s `predaj` pri 6 položkách s vlastnou prirážkou, `list` sedačky, 13 príkladov, `miestnostiVzoru()` +
  Chodba `chodba`): každý riadok a súčet §3.d – §7.d na cent, počty riadkov, odhady štartov a odporúčaní.
- **Snímka výstupu** `snimka-vyrobky.test.ts` – odtlačok `generujModul`, `odhadVolieb`, `pridajZoStartu` (aj bez miestností),
  vlastná voľba, 40 náhodných volieb pre 5 definícií (vzor `snimka-04`) – stráži ďalšie kolá.
- **Jadro**: J-N5-1 – J-N5-8 (§8.1 stĺpec Test); zod round-trip (`udaj`, `okrem`, `parameter`, `odkaz`, `slova`,
  `cenaPriCipe`, `placeholder`); `definicia.test.ts` (nové hlášky).
- **DB** `konfigurator.db.test.ts` / `naplnenie.db.test.ts`: seed dvakrát = rovnaký stav; 13 príkladov; 6 vlastných
  prirážok (presné hodnoty §2.5); sedačka bez vlastnej prirážky; 6 Blanco položiek nedotknutých; poradie 13 → 06
  (odporúčanie z 13 v 06 ostane); vzorová zákazka 06 242,00 · 08 574,65 · 13 25 866,05 · 15 500,00 · 16 5 226,24 € bez
  zmeny; 05 a 04 s pomocníkom rovnako.
- **Agent** (`prikaz.test.ts`, `prace-*.test.ts`): A-1, J-N5-6, „pridaj 4 stoličky do kuchyne“, otázka bez miestnosti,
  skript bez textu `udaj` a s vetou o vlastnej voľbe; AI text – zlaté reťazce 01, 03, 04, 05 bez zmeny, dĺžka blokov N5.
- **Obrazovka** (RTL): O-1 – O-6; **E2E** fázy C `e2e/k17-vyrobky.spec.ts` (§12).

### 11.2 Existujúce testy, ktoré sa mojich modulov dotýkajú (S13 – rieši N6)

| Test | Na čo modul potrebuje | Po seede N5 | Návrh |
|---|---|---|---|
| `e2e/k4-drot.spec.ts:116 – 149` | `calunenie` ako tabuľkové Skladanie s testovacou sekciou (`otvorSkladanie`, nadpis „Čalúnenie – <sekcia>“) | padne (dynamické Skladanie) | presun na modul bez definície (N6, `GENERICKY`) |
| `e2e/k4-zostavy.spec.ts:110 – 130` | `calunenie` – zostava s 5 testovacími položkami v Skladaní | padne | to isté |
| `e2e/k4-obrazky.spec.ts:40 – 89` | `calunenie` – obrázky položiek v tabuľke Skladania, aktívna záložka „Čalúnenie“ | padne | to isté |
| `e2e/k4-bezpecnost.spec.ts:31` | `calunenie` – iba položka cenníka s obrázkom (API) | prejde (**neoverené**) | nechať |
| `e2e/priprava/k10-agent-sprava.ts:13` + `e2e/k10-agent-sprava.spec.ts` | `kovovyroba` – ručné položky v 6 odoslaných ponukách, zvyklosti → skript „Pridať 2 položky do Kovovýroba“ | pravdepodobne prejde (zvyklosti z ručných položiek, krok skriptu pridá ručné položky aj do dynamického modulu – 05 §8.1 **neoverené**) | overiť behom; ak padne → `GENERICKY` |
| `e2e/k4-sprava-konfiguratory.spec.ts:112 – 172` | `kovovyroba` – stránka konfigurátora v Správe, poradie, predvybraný | prejde (nastavenia modulu sa nemenia; **neoverené**, či nadpis stránky s definíciou ostáva „08 Kovovýroba“) | overiť |
| `e2e/k4-sprava-konfiguratory.spec.ts:267` | `kamenarstvo` – záložka Zostavy v Správe | prejde (zostavy ostávajú v Správe – S8; **neoverené**) | overiť |
| `e2e/k4-krok1.spec.ts:60, 172, 267 – 275` | `kamenarstvo`, `mobiliar` – dlaždice kroku 1 („1 položka“) | prejde | – |
| `e2e/k4-sprievodca.spec.ts:262 – 394` | 15, 16, 8, 13 – výber konfigurátorov, popis 13 | prejde (sprievodca pracuje s modulmi, nie s definíciou) | – |
| `lib/ai/agent.db.test.ts:63`, `ai.db.test.ts:424`, `moduly.db.test.ts:114 – 175` | `calunenie` zapnutie, `mobiliar` vypnutie, `vstavany-nabytok` návrhy cien z histórie (6 bez ceny) | prejde (pôvodné položky ostávajú) | – |
| `naplnenie.db.test.ts:186` | platby 13 | prejde; počty auditu a výsledok naplnenia sa zmenia | doplniť N5 |
| `lib/export/pdf/sablona.test.ts`, `klient/zostav.test.ts`, `import/importer.test.ts`, `udaje.test.ts`, `kalkulacia/zlate.test.ts` | dáta modulov (import, export, údaje) | bez zmeny | – |

---

## 12. Postup stavby pre skupinu N5 (S14)

| Fáza | Balík | Obsah N5 | Vlastní súbory | Veľkosť |
|---|---|---|---|---|
| **A** jadro | jeden agent pre všetky skupiny | J-N5-1 – J-N5-8 (typy, zod, generátor, `kusy.ts`, `volby.ts`, `nazov.ts`, `podmienky.ts`, `overDefiniciu`), `bezPrepojenia` pre `zKonfiguratora` | `lib/kalkulacia/**`, `lib/konfigurator/dynamicky/definicia.ts`, `lib/operacie/*` (iba ak treba) | **M** (~350 r. kódu, ~400 r. testov) |
| **B1** obrazovka | spoločný agent | O-1 – O-6, J-N5-7 a J-N5-5 v pohľade, 13 ikon | `components/modul/dynamicky/**`, `lib/konfigurator/dynamicky/pohlad.ts`, **`components/ui/Icon.tsx` (spoločný)** | **M** (~450 r.) |
| **B2** Správa | spoločný agent | S-1 – S-7 (§3.f) | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, `lib/data/sprava/definicie.ts` | **M** (~500 r.) |
| **B3** agent / AI | spoločný agent | A-1 – A-4, J-N5-6 v `prikaz.ts`, text pre AI | `lib/agent/{prikaz,zo-zakazky,spustenie}.ts`, `lib/ai/{kontext,suvislosti}.ts`, `lib/konfigurator/dynamicky/prace.ts` | **S** (~200 r.) |
| **B-N5** definičný balík | agent skupiny N5 | 5 definícií + `vyrobky.ts`, naplnenie (§9), 13 príkladov, zlatá sada a snímka (§11.1), DB testy seedu, frázy a slová v definíciách | `lib/data/jadro/definicie/{vyrobky,kamenarstvo,kovovyroba,vstavany-nabytok,calunenie,mobiliar}.ts`, `lib/testy/vyrobky.ts`, testy; **spoločné: `definicie-seed.ts`, `naplnenie-spravy.ts` (poradie 13 → 06)** | **M – L** (~900 r. dát, ~600 r. testov) |
| **C** záver | spoločný agent | `e2e/k17-vyrobky.spec.ts` pri 1 440 / 1 024 / 390: 13 štart A (3 672 €) → Vrátiť → linka, dĺžka 3,4, voľba 02, „+ suma podľa výkresu“ 3 900 € (Uložiť do Správy ako Admin), šatník do spálne + druhý do detskej izby, montáž odporúčaním; 06 štart B (1 857,90 €), odporúčanie z 13; 08 Excel (574,65 €); 15 štart A (500 €); 16 tapety (Obývačka + Kuchyňa, 3,4 m → 4 rol), koľajnice ku oknám, sedačka z cenníka, štart „ceny doplníte“; ponuka (PDF s „Materiál / popis“, upozornenie „príklad“); agent „pridaj kuchynskú linku 3,6 m“, „pridaj gauč do obývačky“; skript a spustenie; Čitateľ; vzorová zákazka bez zmeny; axe | – | **M** |

Spoločné súbory na pridelenie koordinátorom: `components/ui/Icon.tsx` (B1), `lib/data/jadro/definicie-seed.ts` a
`lib/data/jadro/naplnenie-spravy.ts` (jeden vlastník – poradie naplnenia všetkých 13 definícií), `lib/ai/suvislosti.ts`
(B3), `lib/ai/kontext.ts` (B3). Definičný balík N5 jadro nevolá inak než cez typy z fázy A.

---

## 13. Rozpory a otvorené otázky

### 13.1 Rozpory s konceptom skupiny (R1 – R8) a odporúčania

| # | Koncept | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R1 karty typov výrobkov | `kartyVolieb` = voľba ↔ jeden výskyt s plochou miestností | **dlaždice vecí** (03) ako karty typov | §2.2 |
| 2 | R1 nová schopnosť „cena výskytu“? | kľúč prepisu nikdy nie je výskyt; vlastná voľba má vlastný kľúč a „Uložiť do Správy“ | **netreba** – „+ suma podľa výkresu“ = vlastná voľba (03 vlastný radiátor) | §2.2 |
| 3 | R1 číslo výkresu (stĺpec výkres?) | `polozka.vykres` generátor nevyrába, zosúladenie nemení (rozhodnutie 8); písať sa dá v Tabuľke | **bez parametra výkresu**: výkres je v názve vlastnej voľby („Šatník podľa výkresu 06“) alebo v Tabuľke; generovaný `vykres` by menil `POLIA_GENEROVANE` pre 01 – 05 | výkres v Tabuľke |
| 4 | R1 (c) odhad z rozmeru | `rozmer` zdroj nemá miestnosti a predvolená výška = výška miestnosti; `krat` je číslo súčasti | **číslo výskytu × príklad za bm** (J-N5-3) | §8 |
| 5 | R1 popis do predmetu alebo poznámky | text ide dnes iba do názvu | **do „Materiál / popis“** (J-N5-1) – ako stĺpec Excelu | názov |
| 6 | R2 vybavenie linky → 12, návrh zapnúť 12 | návrh patrí prijímateľovi (S5), zapnutie modulu je krok 1 | veta s odkazom v 13 + odporúčanie v 12 (N4) + súvislosť `linka-drez`; Blanco položky ostávajú v cenníku 13 | §3.h |
| 7 | R2 montáž na zákazku s odporúčaním, Excel bez prirážky | 2 350 € je paušál jedného projektu | odporúčanie s viditeľnou sumou, prepis v bloku; otázka 13.2 bod 1 | §3 |
| 8 | R3 m² / bm, žula a kompaktná doska, leštená hrana | §4.b | **bm**, iba technický kameň + text „Kameň a povrch“, hrana v cene | §4 |
| 9 | R3 prepojenia doska ↔ linka (dĺžka), výrez ↔ 12, doska ↔ 09 | prepojenie (05) prenáša miestnosti a voľbu, nie čísla; ids 09 nepoznám | odporúčania z 13 a z 03 (k14); prenos dĺžky **odložiť** (M) | §4 |
| 10 | R4 polica, rám / podnož ako príklady | výrobky „podľa výkresu“ | iba zábradlie (bm); ostatné „+ suma podľa výkresu“ / „+ Vlastná položka“ | §5 |
| 11 | R5 látka ako info alebo príplatok | príplatok nenásobí súčasti veci | **text** „Látka“ do ponuky | §6 |
| 12 | R6 tapety z plochy stien, jedna stena | 01 `steny` / `jednaStena` + 05 `hlavne { rezerva, delitel }` | presne tak; telo O-1 | §7 |
| 13 | R6 koľajnice z dĺžky okien / stien | okná nemajú šírku | vec v miestnostiach s oknom × dĺžka | §7 |
| 14 | R6 karty z cenníka bez predvolenej | S3 | predvolená žiadna → štarty 16 „ceny doplníte“ | §2.4 |
| 15 | R7 Excel na cent | `sumy.mjs` | všetkých päť sedí; 13 má 14 riadkov namiesto 20 (Blanco → 12) | §3.d |
| 16 | R8 „kuchynská linka 3,6 m“ | dnes sa číslo s jednotkou nečíta | A-1 | §8.3 |

### 13.2 Otázky pre zadávateľa (čo sa nedá zistiť z dát)

1. **Montáž nábytku:** „Montáž, vynáška a doprava“ 2 350 € (13) a „Doprava a montáž nábytok“ 418,50 € (16) sú sumy
   jedného projektu. Má konfigurátor ponúkať tento paušál (rozpočtár ho prepíše), alebo ho rátať ako percento z nábytku
   (vo vzore 10 %) či podľa počtu výrobkov? *Ak sa nerozhodne: paušál z cenníka s viditeľnou sumou v odporúčaní.*
2. **Odhady za bežný meter** (kuchyňa 1 080 €/bm, vstavaná skriňa 780, nízka skrinka 540, kameň 363, parapet 154,
   zábradlie 165, lavica 264 €/bm, čalúnený panel 144 €/m²) – zodpovedajú cenám dielne? *Admin ich zmení v Cenníku.*
3. **Doprava čalúnnika 2 × 100 km** – je to vždy tá istá trasa (dielňa), alebo sa líši podľa zákazky?
4. **Tapety:** kto tapetuje (práca v cenníku nie je)? Platí rolka 5,3 m² a rezerva 10 %?
5. **Mobiliár:** chce firma rozpočtové sumy („sedačka do 1 500 €“) ako príklady, alebo vždy konkrétny výrobok? *Odporúčam
   konkrétny výrobok (príklad pri kúpenom nábytku zavádza).*
6. **Kamenár** ceni pracovné dosky za bm alebo za m²? Výrezy zvlášť?
7. **Blanco drezy, batérie a koše** v cenníku Vstavaného nábytku – presunúť do „Drez, batéria a vybavenie kuchyne“?

### 13.3 Otázky pre koordinátora

1. **Pravidlo predvolených volieb** (§2.4 – typ vs. konkrétny výrobok) – prijať pre všetky skupiny?
2. **Poradie naplnenia** 13 pred 06 (a všeobecne: definície s `zKonfiguratora` po svojich zdrojoch) – vlastník
   `definicie-seed.ts`.
3. **O-4** mení text štartu iba pri riadkoch bez ceny – ak má niektorý štart 01 – 05 riadok bez ceny, obmedziť na „všetky
   bez ceny“ (rozhodne fáza A po behu `snimka-0102`).
4. **Text pre AI** – N5 pridá ~3,1 tis. tokenov, keď sú všetky moduly v zákazke; `VETA_VECI` sa opakuje v každom bloku
   s vecami. Skrátenie (jedna veta pre všetky nové bloky) by zmenilo blok 03 → nechávam.
5. **E2E testy na `calunenie`** (§11.2) – N6 rieši modul pre generický konfigurátor; ak po k17 nemá definíciu žiadny
   modul, testy potrebujú testovací modul bez definície.

**Neoverené:** zhoda „šatník“ ~ „Šatníková skriňa“ a „stoličky“ v `silaZhody`; predložka „v“ v koncovke miestností
(„tapety v spálni“); či pravidlo agenta pozná text návrhu veci („ku každému oknu“); delenie „02_kuchynska“ na slová
v súvislostiach; správanie skriptu so zostavou / položkami v dynamickom module a E2E testy §11.2 po seede (odhad
z čítania); či niektorý štart 01 – 05 obsahuje riadok bez ceny (O-4); nadpis stránky konfigurátora v Správe po definícii;
`kratkyPopis` pri dlhom texte bez J-N5-1; výkon (päť definícií, najviac ~8 vecí – generátor je lacný, cenaPriCipe ráta
engine pre každý čip – meria fáza C pri 4× CPU); obsah ostrej DB (čítal som kópiu `macguyver_stavba_test`).

---

## § Odchýlky pri stavbe – D4

Stavba definícií, naplnenia a testov (kolo k17, balík D4, vetva `k17-d4`). Platia typy A1 (`K17/a1/MILNIK-1.md`) –
kde sa volajú inak než v tomto návrhu, je to tu.

| # | Návrh | Postavené | Prečo |
|---|---|---|---|
| D4-1 | J-N5-3 `hlavne.parameter` | `hlavne.zParametra` | zjednotené U6 (meno N2) |
| D4-2 | J-N5-6 `Dlazdica.slova` | `Dlazdica.frazy` (normalizované) | zjednotené U18 / K8 – jedno pole pre synonymá aj frázy |
| D4-3 | štarty so stíšením `bezMiesta` bez výberu miestností | výskyt štartu má **výber miestností**: prvá kuchyňa / obývačka / kúpeľňa (`prvaSoZnackou`), spálne `soZnackou izba okrem obyvacka, kuchyna, mokra`, chodba `soZnackou chodba`, háčiky `soZnackou chodba, kupelna` | vec bez výberu ide pri chýbajúcej miestnosti „Inde“ a štart by sa nikdy nestíšil (`pridajZoStartu` vetu ukáže, iba keď vec nemá kam); `prvaSoZnackou` = jedna linka aj pri dvoch kuchyniach |
| D4-4 | štarty 15 s vetou „Zákazka nemá spálňu.“ | bez vety – posteľ a panely idú na predvolené miesto (prvá izba na spanie, inak „Inde“) | „prvá izba okrem …“ výber miestností nevie (`prvaSoZnackou` nemá `okrem`), výber `soZnackou izba okrem …` by dal posteľ do každej spálne (vzor: Spálňa + Detská izba) |
| D4-5 | štart 13 „Vstavané skrine do spální a chodby“ / „Kuchyňa, skrine a montáž“ | chodbová skriňa iba do miestnosti so značkou `chodba` | vzorová a staršie zákazky značku nemajú (K3) – skriňa sa nepridá s vetou „nemá vhodnú miestnosť“ (nie „Inde“); šatníky áno |
| D4-6 | odkaz vety J-N5-5 (text nešpecifikovaný) | `odkaz.text: 'Otvoriť'` | veta už konfigurátor menuje; odkaz je sloveso ako v §3.a („… *Otvoriť*“) |
| D4-7 | poznámka 06 „Doska z iného kameňa …“ bez podmienky | `ak: ODHAD` | hovorí o cene za bm – pri sume podľa výkresu nesedí |
| D4-8 | – | `tvary` vecí (linka, doska, parapet, háčik, stolička, koľajnica) | vety s počtom („2 linky“) – inak „kusy“ |
| D4-9 | názvy súčastí `kus` | súčasť `kus` má meno dlaždice („Kuchynská linka“), riadok `[MAT, M]` (názov výrobku firmy alebo vlastnej voľby + miestnosti) | prepínač v editore aj riadok bez výrobku („Toaletný stolík – Spálňa“ bez ceny) |
| D4-10 | MJ panelov 15 „m2“ | súčasť `m²` (značka číselníka), položka cenníka `m2` | ako 05 (dlaždica `m²`, cenník `m2`) |
| D4-11 | zlatá sada 08 A „HÁČIKY – Chodba 3×, Kúpeľňa 3×“, 16 T1 poradie riadkov | „HÁČIKY – Kúpeľňa 3×, Chodba 3×“; 16: tapety pred koľajnicou | poradie miestností zákazky a dlaždíc definície – sumy rovnaké na cent |
| D4-12 | kontrola Excelu iba nad cenníkom | navyše DB test: tie isté výrobky a množstvá nad definíciou a snímkou cien z databázy = predaj **a náklad** pôvodných položiek vzorovej zákazky na cent (06, 08, 13, 15, 16) | K1 – priame porovnanie s vzorom |
| D4-13 | „predvolená voľba žiadna“ = `predvolena: null` | `predvolena: null` + **`bezPredvolenej: true`** (13 Toaletný stolík, Obkladová zástena; 16 všetky výrobky, tapeta, koľajnica) | jadro bralo `null` ako prvú voľbu (výrobok jedného projektu by bol predoznačený); pole doplnilo A1 na hlásenie D4 (rozhodnutie koordinátora) – nezvolená voľba = kľúč vo výskyte chýba, súčasť je riadok „bez ceny“ |
| D4-14 | – | koľajnica 16: číslo „Dĺžka koľajnice“ bez podmienky (viditeľné vždy) | 16 nemá „Ako naceniť“ – dĺžka platí pri výrobku firmy aj inej koľajnici |

Overené: zlaté sady všetkých piatich (`lib/kalkulacia/konfigurator/{kamenarstvo,kovovyroba,vstavany-nabytok,calunenie,
mobiliar}.test.ts`) sedia na cent so `sumy.mjs`; kontrola Excelu aj proti pôvodným položkám vzorovej zákazky v DB
(`lib/data/sprava/definicie-vyrobky.db.test.ts`); odtlačky výstupu `snimka-vyrobky.test.ts`.

## § Stav po kole k17

Postavené a zlúčené v kole k17 (28. 11. 2026) – definícia, naplnenie, obrazovka, Správa a agent podľa tohto návrhu
s odchýlkami vyššie a v `docs/KOLO-K17.md`; zhrnutie kola, čo je odložené (K9) a merania: `docs/ODCHYLKY.md` „Kolo k17“.
