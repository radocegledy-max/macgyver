# Dynamický konfigurátor 03 „Zdravotechnika“ – návrh stavby (kolo k14)

Stav k 26. 11. 2026. Predloha správania a dát: zadanie ukážky `…/podklady/ukazka03/ZADANIE.md` (záväzné tabuľky vecí,
riadkov montáže a cien), klikateľná ukážka `…/podklady/ukazka03/ukazka-03-zdravotechnika.html` so snímkami 01 – 12
a **správa ukážky s rozhodnutiami koordinátora `…/podklady/k14/UKAZKA-SPRAVA.md` (platí pred zadaním ukážky;
v texte „UKS bod N“)**. Stavia sa na jadre 01
(`docs/KONFIGURATOR-DYNAMICKY.md`, ďalej **návrh 01**) a 02 (`docs/KONFIGURATOR-MATERIAL.md`, ďalej **návrh 02**).
Rozhodnutia R1 – R12 zo zadania kola sú záväzné; kde nesedia s kódom, je to v texte označené **[Rozpor]** a zhrnuté
v §10.

Kód som čítal vo vetve `k14` (= `main` e853cc2, konfigurátory 01 a 02 postavené); nič som nespúšťal. Čo je
označené **neoverené**, som v kóde nedohľadal alebo by to treba vyskúšať.

Skratky:
- **vec** – dlaždica 03 so zdrojom množstva `kusyVMiestnostiach` (WC závesné, Umývadlo, Radiátor …) a jej výskyt;
- **kus** – jeden kus veci v miestnosti alebo „Inde“ (bez miestnosti);
- **riadok montáže** – súčasť (`Sucast`) veci, z ktorej vzniká generovaný riadok `<výskyt>:<súčasť>`;
- **dlaždica bez hlavného riadku** – dlaždica s `bezHlavnehoRiadku: true`: všetky jej riadky sú súčasti s prepínačom.

---

## 1. Zhrnutie

**Čo sa stavia**
- 03 je dynamický konfigurátor na tom istom jadre (R1): definícia v `konfigurator_definicia` (`modulKod =
  'zdravotechnika'`), voľby v `Modul.konfig`, riadky s `konfigKluc`, ten istý strážca, tie isté operácie a obrazovka
  `SkladanieDynamicke`. **Bez SQL migrácie** – všetko nové je v JSONB dokumentoch (definícia, voľby) a v dátach seedu.
- Do jadra pribudne **osem všeobecných schopností** (každá bez vetvy „ak modul = zdravotechnika“, každú použije aj
  Elektroinštalácia – zásuvka, vypínač, svietidlo):
  1. zdroj množstva `kusyVMiestnostiach` – kusy po miestnostiach + „Inde“, predvolené miesto podľa značiek a okien;
  2. dlaždica **bez hlavného riadku** (`bezHlavnehoRiadku`) – všetky riadky sú súčasti s prepínačom;
  3. súčasť **iba pri voľbe** (`Sucast.podmienka` nad vlastným výskytom) a **počet na kus** (`hlavne.krat`);
  4. pravidlo **kusy dlaždíc so značkou** (`kusyDlazdic`, Rozvody „podľa počtu pripojení“) a `Dlazdica.znacky`;
  5. **cena súčasti podľa voľby** v dlaždici bez hlavného riadku viazaná na voľbu (vlastný radiátor, „Uložiť do Správy“);
  6. **odporúčanie z iného konfigurátora** (`Odporucanie.zKonfiguratora`) s **predvyplneným výskytom** (`Odporucanie.vyskyt`);
  7. **„Ešte sa hodí“ s viacerými riadkami** (`Sucast.cip`) a **vlastná položka veci** × počet kusov (`VlastnaDlazdica.vyskyt`);
  8. voľba definície **„prepísaná cena platí pre položku cenníka v celom konfigurátore“** (`prepisPodlaPolozky`, UKS
     bod 2) – pre 03 zapnutá, 01 a 02 ju nemajú a správajú sa ako dnes (§4.6).
- Obrazovka z existujúcich komponentov (výskyt, voľby, riadok materiálu z 02, „Ešte sa hodí“, pás miestností,
  odporúčania, rýchle štarty, rozpočet naživo) + 2 nové malé (`DlazdicaVeci`, `KdeAKolko`) a 11 ikon vecí (§5).
- Správa: nový zdroj, predvolené miesto, „bez hlavného riadku“, „iba pri voľbe“, „počet na kus“, značky, odporúčanie
  z iného konfigurátora – formuláre z dnešných prvkov editora, žiadny JSON (§6).
- Seed: definícia 03 (5 krokov, 14 dlaždíc), 3 nové položky cenníka s cenou „príklad“, značka `wc` šablóne „WC“,
  3 rýchle štarty, 2 odporúčania (§7). Agent bez AI („pridaj 4 radiátory“), AI `navrhni_prace`, skripty (§8).

**Čo sa nestavia:** hárok so simuláciou miestností z ukážky (R8, UKS bod 7 – „Upraviť miestnosti“ vedie do kroku
Výmery a späť do tej istej veci),
„Použiť novú podobu“ definície, zvyklosti z volieb (agent sa učí iba z položiek), výrobky (misa, batérie – patria do
konfigurátora Batérie a sanita), prepočet 03 pri zmene 01 (R5), prevod pôvodných položiek 03 na voľby (R10).

**Najväčšie riziká**
1. **Zaniknutá miestnosť a kód miestnosti** – kód novej miestnosti sa dnes berie ako prvý voľný `m<i>` a znovu sa
   použije po odobratí; kusy z odobratej miestnosti by sa „presťahovali“ do novej. Riešenie §4.3 (kódy sa neopakujú,
   generátor ráta kusy z neznámej miestnosti pod „Inde“).
2. **Výstup 01 a 02 sa nesmie zmeniť** – každé rozšírenie je voliteľné pole alebo nový člen únie; zlaté sumy 01
   (11 478,86 €) a 02 (1 244,32 €) musia ostať (§3.6).
3. **Kľúč ceny súčasti podľa voľby** – bez zmeny `klucCenyRiadku` by cena vlastného radiátora padla na kľúč súčasti
   a po prepnutí voľby by „cestovala“ (§3.2 krok 7).
4. **E2E, ktoré berú 03 ako konfigurátor bez definície** (`e2e/k4-vymery.spec.ts` – presunutý sem v k13 B3) – po seede
   03 prestanú platiť (§9.2 B3).

---

## 2. Typy a schémy

### 2.1 Princíp a R1 (bez migrácie)

- Všetko nové je v dokumente definície (`konfigurator_definicia.dokument`) alebo vo voľbách (`modul.konfig`) – oba
  JSONB validované zodom. `konfigKluc` má dnešný tvar `<uuid výskytu>:<id súčasti>` (prejde CHECK aj
  `polozka_konfig_kluc_uq` z migrácie 0013). Nové položky cenníka a značka šablóny sú riadky seedu. **Migrácia netreba.**
- Nové polia v zdieľaných typoch sú **voliteľné** (`?:`, zod `.optional()`) ako `Dlazdica.skryta` a polia z 02;
  uložené voľby a definície 01 / 02 prejdú bez úpravy; `KontrolaDefinicie` a `KontrolaSchem` strážia zhodu ďalej.
- **Aditívnosť:** generátor sa pre dlaždicu bez nových polí správa bajtovo rovnako ako dnes (nové polia výsledku
  vznikajú iba pri nových poliach definície – vzor fázy A 02, návrh 02 §12 bod 1).

### 2.2 Typy (`lib/kalkulacia/konfigurator/typy.ts`)

```ts
// ── nové ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Kritérium miesta prvého kusu: miestnosť so značkou · miestnosť s oknom (okna > 0) · ktorákoľvek miestnosť. */
export type MiestoKusu = { znacka: string } | { okno: true } | { kazda: true }

/** Kusy výskytu po miestnostiach: KÓD miestnosti → počet (celé ≥ 1) a „Inde“ (bez miestnosti, celé ≥ 0). */
export type Rozmiestnenie = { miestnosti: Record<string, Cislo>; inde: Cislo }

/** Odporúčanie podľa stavu iného konfigurátora zákazky (iba na čítanie – riadky 03 od neho nezávisia). */
export type PodmienkaInehoModulu = { modul: string; podmienka: PodmienkaStavu }

// ── zmenené (iba pridané členy a voliteľné polia) ───────────────────────────────────────────────────────────
ZdrojMnozstva   |= { druh: 'kusyVMiestnostiach'; predvolene: MiestoKusu[] }
PravidloSucasti    { druh: 'hlavne'; krat?: Cislo }                          // počet na kus (2 rohové ventily)
PravidloSucasti |= { druh: 'kusyDlazdic'; znacka: string; tvary: [string, string, string] }
NavrhMnozstva.velicina |= 'miestnostiSOknom'                                // „Do každej miestnosti s oknom · 4“
Dlazdica        &  { bezHlavnehoRiadku?: boolean; znacky?: string[] }
Sucast          &  { podmienka?: PodmienkaVyskytu | null; cip?: string }
Odporucanie     &  { zKonfiguratora?: PodmienkaInehoModulu; vyskyt?: VyskytStartu; tlacidlo?: string }
TextyDefinicie  &  { inde?: string }                                        // „Inde“ (čip aj názov riadku)
DefiniciaKonfiguratora & { prepisPodlaPolozky?: boolean }                   // prepis ceny pod kľúčom `k-<uuid položky>`
Vyskyt          &  { rozmiestnenie?: Rozmiestnenie }
VlastnaDlazdica &  { vyskyt?: string }                                      // vlastná položka veci
ZdrojVlastnejPrace |= 'kusyVeci'                                            // množstvo = kusy výskytu `vyskyt`
```

Výstup generátora a kontexty:

```ts
VysledokVyskytu & { inde?: { kusy: Cislo; zOdobratych: Cislo } }            // iba zdroj kusyVMiestnostiach
SucastVyskytu   & { uplatnena?: boolean                                      // dnes iba skupina; teraz aj pri `podmienka`
                  , zDlazdic?: { pocet: Cislo; tvary: [string, string, string]; dlazdice: { id: Id; nazov: string; pocet: Cislo }[] } }
MiestnostiNazvu & { pocty?: readonly number[]; inde?: number }              // „Kúpeľňa 2×, WC“, „Inde“ (nazov.ts)
ZakladPohladu   & { ine?: Readonly<Record<string, ZdrojPrac>> }             // stav modulov odporúčaní (pohlad.ts)
```

Vysvetlenie polí, ktoré nie sú zrejmé z komentárov:
- `predvolene` – kritériá v poradí; vyberie sa prvá miestnosť zákazky (v poradí miestností), ktorá spĺňa **prvé**
  kritérium, ktoré spĺňa aspoň jedna miestnosť; žiadne = „Inde“. WC: `[{znacka:'wc'},{znacka:'kupelna'}]`; drez:
  `[{znacka:'kuchyna'}]`; radiátor: `[{okno:true},{kazda:true}]`. **Ďalší výskyt** („+ Pridať ďalšie s iným
  nastavením“) dostane prvú miestnosť v poradí kritérií, v ktorej ešte nie je kus tejto dlaždice (druhé umývadlo →
  WC, druhý radiátor → ďalšia miestnosť s oknom); keď taká nie je, „Inde“ (UKS bod 4). Napevno podľa názvu nič –
  značky sú dáta šablóny (R2, UKS bod 10).
- `Rozmiestnenie` je samostatné pole, **nie** `Vyskyt.miestnosti` s opakovaním: `miestnosti` čítajú desiatky funkcií
  ako množinu (`cipyMiestnosti`, `obsadeneMiestnosti`, `popisVyskytu`, `vyskytStartu`). Pri tomto zdroji ostáva
  `miestnosti: []`, `kusy: null`, `vlastne: null`, `rozmer: null`. Kód, ktorý v miestnostiach zákazky nie je, je
  **zaniknutá miestnosť** (§4.3) – jej kusy generátor ráta pod „Inde“.
- `Sucast.podmienka` (nad vlastným výskytom, `PodmienkaVyskytu`) – **nie** rozšírenie `Sucast.ak`. `ak` je v 02
  podmienka nad výskytom **práce zdroja** (`PodmienkaPrace`); keby to isté pole znamenalo raz prácu a raz vlastný
  výskyt, Správa aj overenie by museli hádať podľa zdroja. Názov sleduje zvyk kódu: `Parameter.podmienka`
  a `ClenPlochy.podmienka` sú tiež nad vlastným výskytom. Funguje v každej dlaždici (aj v skupine 02 nad vlastnými
  parametrami – variant). **[Rozpor R3]** – §10 bod 4.
- `hlavne.krat` – počet na jednotku hlavného množstva (na kus); chýba = 1. Menšie než nový člen únie: dnešné
  `textPravidla`, `PRAVIDLA_SUCASTI` a generátor ho poznajú, stačí jedno pole. V skupine 02 násobí súčet prác.
- `kusyDlazdic` – množstvo = súčet hlavných množstiev výskytov zapnutých dlaždíc **toho istého modulu**, ktoré majú
  `znacky ∋ znacka` (každý kus WC = 1 pripojenie, radiátor značku nemá). `tvary` = „1 pripojenie / 2 pripojenia /
  5 pripojení“ pre vetu (gramatika je dáto definície, nie kód). Riadok s N = 0 nevznikne, `SucastVyskytu` ostane.
- `bezHlavnehoRiadku` – riadok `<výskyt>:hl` nevznikne; `Dlazdica.cena` musí byť `ziadna`; aspoň jedna súčasť.
  Implicitne to dnes robí iba skupina 02 (`zPrace`); nové pole to dá aj iným zdrojom (vec, Rozvody s `vypinac`).
- `cip` – text čipu „Ešte sa hodí“: súčasti s `zapnuta: false` a rovnakým `cip` tvoria **jeden čip**, ktorý zapne všetky
  (Práčka: „Rohový ventil s montážou“ = Montáž ventilu + Ventil rohový). Bez `cip` = čip s názvom súčasti (ako 02).
- `Odporucanie.vyskyt` – čo klik pridá (dnes iba `zapniDlazdicu`); `tlacidlo` – text tlačidla (dnes „Pridať“);
  `zKonfiguratora` – podmienka nad pripnutou revíziou a voľbami iného modulu (modul musí byť zapnutý). Nepridáva sa do
  `PodmienkaStavu` (tá je aj v `Krok.detaily` – riadky by potom záviseli od 01, R5 to zakazuje).
- `VlastnaDlazdica.vyskyt` + `'kusyVeci'` – „+ Vlastná položka“ vnútri editora veci: patrí výskytu (Umývadlo
  v Kúpeľni a Umývadlo v Kúpeľni 2 majú vlastné), množstvo = jeho kusy, vzniká iba pri aktívnom výskyte. `skupina` =
  id dlaždice (poradie riadkov hneď za ňou – `dlazdiceModulu` to už vie). Rozšírenie 02 `skupina` nestačí: tá je za
  dlaždicu a má vlastný počet.

### 2.3 Zod schémy (čo kde pribudne)

| Súbor | Schéma | Zmena |
|---|---|---|
| `lib/konfigurator/dynamicky/definicia.ts` | `zdrojMnozstvaSchema` | člen `kusyVMiestnostiach` (`predvolene: z.array(union(strictObject({znacka}), strictObject({okno: literal(true)}), strictObject({kazda: literal(true)}))).max(10)`) |
| tamže | `pravidloSucastiSchema` | `hlavne`: `krat: kladneMnozstvo().optional()`; člen `kusyDlazdic` (`znacka: znackaSchema`, `tvary: z.tuple([neprazdny(40) ×3])`) |
| tamže | `dlazdicaSchema` | `bezHlavnehoRiadku: z.boolean().optional()`, `znacky: z.array(znackaSchema).max(10).optional()`, `navrhMnozstva.velicina` + `'miestnostiSOknom'` |
| tamže | `sucastSchema` | `podmienka: podmienkaVyskytuSchema.nullable().optional()`, `cip: neprazdny(60).optional()` |
| tamže | odporúčanie v `krokSchema` | `zKonfiguratora: z.strictObject({ modul: kodModuluSchema, podmienka: podmienkaStavuSchema }).optional()`, `vyskyt: vyskytStartuSchema.optional()`, `tlacidlo: neprazdny(40).optional()` |
| tamže | `texty`, koreň | `inde: neprazdny(30).optional()`; `prepisPodlaPolozky: z.boolean().optional()` |
| `lib/operacie/schemy-konfiguratora.ts`, `lib/konfigurator/dynamicky/ulozenie.ts` | `RE_KLUC_PREPISU` (2 kópie) | + tvar `k-<uuid>` (`^k-[0-9a-f]{8}-…-[0-9a-f]{12}$`); `overDefiniciu` zakáže id dlaždice v tomto tvare |
| `lib/operacie/schemy-konfiguratora.ts` | `vyskytSchema` | `rozmiestnenie: z.strictObject({ miestnosti: z.record(kodMiestnostiSchema, kusy(1)).refine(≤ 200 kľúčov), inde: kusy(0) }).optional()`; `kusy(min)` = celé číslo `min` – 9 999 |
| tamže | `zdrojVlastnejPraceSchema` | `z.literal('kusyVeci')` |
| tamže | `vlastnaDlazdicaSchema` | `vyskyt: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).optional()` (tvar id výskytu) |

**[Narazí na kód]** `lib/operacie/konfig.ts` (`normalizujVyskyt`, `vlastnaDlazdica`) skladá kanonický tvar pole po
poli – `rozmiestnenie` (kľúče zoradené `zoradenyZaznam`, čísla `kanonicke`) a `vyskyt` musí doplniť, inak by ich
`konfig.nastav` potichu zahodil (to isté varovanie ako návrh 02 §2.3). Test: voľby s každým novým poľom prejdú
`aplikujDavku` → JSON → späť bez straty.

### 2.4 Validácia (`overDefiniciu`)

Nové pravidlá (s `moznosti.zdroje` = aktívne definície ostatných modulov – server ich už podáva, `overNaServeri`
v `lib/data/sprava/definicie.ts` volá `overDefiniciu(dokument, { zdroje: ine })`):
1. `kusyVMiestnostiach`: `skupinaMiestnosti = null`, `odpocty = []`; `predvolene` bez duplicít.
2. `navrhMnozstva` sa uplatní iba pri zdroji `kusy` a `kusyVMiestnostiach` – **nie ako chyba**: Správa dnes pri
   zmene zdroja návrh nevymaže (`ZakladDlazdice`), uložená revízia 01 ho tak môže mať pri inom zdroji a nové pravidlo by
   ju nepustilo uložiť; Správa ho pri zmene zdroja vymaže (B2), generátor ho pri inom zdroji nečíta.
3. `bezHlavnehoRiadku`: `cena.druh = 'ziadna'`, aspoň jedna súčasť, nie pri zdroji `zPrace` (tam je implicitné).
4. `Sucast.podmienka` → `overVyskytu(dl, …)` (parametre a voľby vlastnej dlaždice).
5. `kusyDlazdic`: značku má aspoň jedna iná dlaždica definície; dlaždica s pravidlom značku sama nemá (kruh);
   označené dlaždice majú zdroj `kusy`, `kusyVMiestnostiach` alebo `vypinac` (počty, nie m²).
6. Cena súčasti `podlaParametra` nad parametrom typu `cena` v dlaždici bez hlavného riadku: voľby parametra majú
   `katalog: null` (cenu nesie mapa súčasti – ako variant 02; inak by ju čítal neexistujúci hlavný riadok).
7. Odporúčanie: `vyskyt.dlazdica = dlazdica`, `overHodnoty` parametrov; `zKonfiguratora.modul ≠ def.modulKod`;
   so `zdroje`: modul má aktívnu definíciu a dlaždice / kroky podmienky v nej existujú (`overStav` nad jej dlaždicami).
8. Výskyt štartu (`rychleStarty`, odporúčanie) s `mnozstvo: navrh` pri dlaždici bez `navrhMnozstva` = chyba.

### 2.5 Príklad: štyri dlaždice v schéme

`‹…›` = UUID položky cenníka s týmto názvom (seed ju dohľadá, §7). `vec({…})` je pomocník súboru definície
(`lib/data/jadro/definicie/zdravotechnika.ts`) s predvolenými hodnotami (`mj: 'ks'`, `sekcia: null`, `nazovHlavnej:
'Montáž'`, `cena: ziadna`, `bezHlavnehoRiadku: true`, `nazovRiadku: [nazov]`, `parametre: []`, `opakovanie: null`,
`skupinaMiestnosti: null`, `odpocty: []`, `navrhMnozstva: null`, `novyVyskyt: {}`); `sucast({…})` ako
v `definicie/stavba-praca.ts` (`zapnuta: true`, `upravitelna: false`, `mnozstvo: { druh: 'hlavne' }`); `S(x)` =
sekcia položky cenníka z DB (§7.1 bod 4).

```ts
const M: CastSablony = { miestnosti: true }
const kusyV = (...predvolene: MiestoKusu[]): ZdrojMnozstva => ({ druh: 'kusyVMiestnostiach', predvolene })
const naKus = (krat: string) => ({ druh: 'hlavne', krat }) as const
const riadok = (id: Id, nazov: string, polozka: string, x: Partial<Sucast> = {}) =>
  sucast({ id, nazov, nazovRiadku: [polozka, M], cena: { druh: 'katalog', katalog: `‹${polozka}›` }, sekcia: S(polozka), ...x })

// 1) WC závesné – päť riadkov, prvý kus do WC, inak do kúpeľne, inak „Inde“
const wc = vec({ id: 'wc', nazov: 'WC závesné', ikona: 'wc', znacky: ['pripojenie'],
  mnozstvo: kusyV({ znacka: 'wc' }, { znacka: 'kupelna' }),
  sucasti: [
    riadok('misa', 'Osadenie misy', 'Montáž záchodovej misy keramickej zavesenej s rovným odpadom'),
    riadok('predstena', 'Predstenový systém', 'Montáž predstenového systému záchodov do ľahkých stien s kovovou konštrukciou'),
    riadok('tlacidlo', 'Splachovacie tlačidlo', 'Montáž tlakového tlačidlového splachovača'),
    riadok('rvMont', 'Rohový ventil – montáž', 'Montáž ventilu rohového s pripojovacou rúrkou G 1/2'),
    riadok('rv', 'Rohový ventil', 'Ventil rohový') ] })

// 2) Umývadlo – voľba batérie mení zloženie (podmienka) a počet ventilov na kus (krat)
const stoj: PodmienkaVyskytu = { parameter: 'bat', je: ['stoj'] }
const umyvadlo = vec({ id: 'umyvadlo', nazov: 'Umývadlo', ikona: 'umyvadlo', znacky: ['pripojenie'],
  mnozstvo: kusyV({ znacka: 'kupelna' }, { znacka: 'wc' }), opakovanie: { pridatText: 'ďalšie umývadlo s iným nastavením' },
  parametre: [{ typ: 'info', id: 'bat', nazov: 'Batéria', podmienka: null, predvolena: 'stoj', volby: [
    volba('stoj', 'Stojanková', { kratko: 'stojanková batéria' }), volba('podom', 'Podomietková', { kratko: 'podomietková batéria' }),
    volba('bez', 'Bez batérie', { kratko: 'bez batérie' }) ] }],
  sucasti: [
    riadok('osadenie', 'Osadenie umývadla', 'Montáž nábytkového umývadla'),
    riadok('batMont', 'Batéria – montáž', 'Montáž batérie umývadlovej podomietkovej a drezovej stojankovej, pákovej',
      { podmienka: { nie: { parameter: 'bat', je: ['bez'] } } }),
    riadok('rvMont', 'Rohové ventily – montáž', 'Montáž ventilu rohového s pripojovacou rúrkou G 1/2', { podmienka: stoj, mnozstvo: naKus('2') }),
    riadok('rv', 'Rohové ventily', 'Ventil rohový', { podmienka: stoj, mnozstvo: naKus('2') }),
    riadok('modul', 'Podomietkový modul', 'Montáž podomietkového modulu pre umývadlo', { podmienka: { parameter: 'bat', je: ['podom'] } }) ] })

// 3) Radiátor – dve voľby, vlastný radiátor, „Dodá klient“ (riadok nie je), návrh do miestností s oknom
const nieZlozit: PodmienkaVyskytu = { nie: { parameter: 'co', je: ['zlozit'] } }
const radiator = vec({ id: 'radiator', nazov: 'Radiátor', ikona: 'radiator',
  mnozstvo: kusyV({ okno: true }, { kazda: true }), opakovanie: { pridatText: 'ďalší radiátor s iným nastavením' },
  navrhMnozstva: { text: 'Do každej miestnosti s oknom', velicina: 'miestnostiSOknom', znacka: null },
  parametre: [
    { typ: 'info', id: 'co', nazov: 'Čo sa s ním robí', podmienka: null, predvolena: 'vymena', volby: [
      volba('vymena', 'Výmena za nový', { kratko: 'výmena za nový' }), volba('zlozit', 'Zložiť a vrátiť späť', { kratko: 'zložiť a vrátiť späť' }),
      volba('novy', 'Iba nový', { kratko: 'iba nový' }) ] },
    { typ: 'cena', id: 'typ', nazov: 'Radiátor', podmienka: nieZlozit, predvolena: 'd21', pravidlo: null, ukazCenu: true,
      vlastna: { druh: 'nazovCena', text: 'vlastný', znacky: [] },
      volby: [ { ...volba('d21', 'Doskový typ 21, 600 × 1600', { neutralna: true }), katalog: null, rozmer: null },
               { ...volba('klient', 'Dodá klient', { kratko: 'radiátor dodá klient' }), katalog: null, rozmer: null } ] } ],
  sucasti: [
    riadok('dem', 'Zloženie starého radiátora', 'Demontáž vykurovacích telies', { podmienka: { nie: { parameter: 'co', je: ['novy'] } } }),
    riadok('mont', 'Montáž radiátora', 'Montáž vykurovacieho telesa'),
    sucast({ id: 'teleso', nazov: 'Radiátor', nazovRiadku: ['Teleso vykurovacie doskové typ 21 600x1600', M], sekcia: S('Teleso vykurovacie doskové typ 21 600x1600'),
      podmienka: { vsetky: [nieZlozit, { nie: { parameter: 'typ', je: ['klient'] } }] },
      cena: { druh: 'podlaParametra', parameter: 'typ', volby: { d21: '‹Teleso vykurovacie doskové typ 21 600x1600›' }, pravidlo: null, inak: null } }),
    riadok('tvMont', 'Termostatický ventil – montáž', 'Montáž ventilu závitového termostatického rohového jednoregulačného G 1/2', { podmienka: nieZlozit }),
    riadok('tv', 'Termostatický ventil', 'Ventil termostatický jednoregulačný rohový 1/2”', { podmienka: nieZlozit }),
    riadok('spiat', 'Spiatočková armatúra – montáž', 'Montáž spiatočkovej armatúry', { podmienka: nieZlozit }),
    riadok('hlavMont', 'Termostatická hlavica – montáž', 'Montáž termostatickej hlavice kvapalinovej jednoduchej', { podmienka: nieZlozit }),
    riadok('hlav', 'Termostatická hlavica', 'Termostatická hlavica kvapalinová, M30x1,5, biela', { podmienka: nieZlozit }),
    riadok('pripojka', 'Prerobenie prípojky', 'Prerobenie prípojky k radiátoru', { zapnuta: false }) ] })   // „Ešte sa hodí“

// 4) Rozvody – bez miestností, voľba „Ako počítať“ vyberie jeden z dvoch riadkov, N z vecí so značkou
const rozvody = vec({ id: 'rozvody', nazov: 'Nové rozvody vody a kanalizácie', ikona: 'rura', mj: 'set',
  mnozstvo: { druh: 'vypinac' },
  parametre: [{ typ: 'info', id: 'ako', nazov: 'Ako počítať', podmienka: null, predvolena: 'pausal', volby: [
    volba('pausal', 'Paušálom za byt', { neutralna: true }), volba('pripojenia', 'Podľa počtu pripojení', { kratko: 'podľa pripojení' }) ] }],
  sucasti: [
    riadok('byt', 'Rozvody vody a kanalizácie – celý byt', 'Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu',
      { mj: 'set', nazovRiadku: ['Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu'], podmienka: { parameter: 'ako', je: ['pausal'] } }),
    riadok('pripojenia', 'Rozvod vody a odpadu k pripojeniu', 'Rozvod vody a odpadu k jednému pripojeniu',
      { nazovRiadku: ['Rozvod vody a odpadu k jednému pripojeniu'], podmienka: { parameter: 'ako', je: ['pripojenia'] },
        mnozstvo: { druh: 'kusyDlazdic', znacka: 'pripojenie', tvary: ['pripojenie', 'pripojenia', 'pripojení'] } }) ] })
```

Id dlaždíc 01 použité v odporúčaní (`stierkovanie`, `malba`) sú overené v `lib/data/jadro/definicie/stavba-praca.ts`.

---

## 3. Generátor

### 3.1 Vstup a nové čisté funkcie

`VstupGenerovania` sa **nemení** – 03 nemá zdroje (`zdroje: {}`), odporúčanie z 01 generátor nečíta (R5, §4.5).
Nové čisté funkcie (engine, 100 % pokrytie):
- `lib/kalkulacia/konfigurator/kusy.ts` *(nový)*: `miestoKusu(predvolene, miestnosti, obsadene?)`,
  `rozdelenieNavrhu(navrh, miestnosti): Record<kod, Cislo>`, `kusyVyskytu(v, miestnosti)` → `{ podla: [kod, n][];
  inde; zOdobratych; spolu }`, `zlucZaniknute(v, miestnosti): Vyskyt` (kusy zaniknutých miestností do „Inde“),
  `kodyVoVolbach(r: Pick<Rozpocet,'moduly'>): Set<string>` (kódy miestností vo voľbách všetkých modulov – §4.3).
- `lib/kalkulacia/konfigurator/ceny.ts`: `cenaPodlaVolby(dl, s)` (predikát pre kľúč ceny aj Správu – krok 7).
- `lib/kalkulacia/konfigurator/praca.ts`: `zdrojeGenerovania` dostane voliteľný 4. argument `kody` (bez neho ako dnes
  zo `zdrojeDefinicie`) – tá istá funkcia dá `ZakladPohladu.ine` (§4.5); nová `modulyOdporucani(def): string[]`.

### 3.2 Algoritmus (iba nové vetvy; ostatné ako §4.2 návrhu 01 a §3.2 návrhu 02)

1. **Príprava** (`priprav`): pri zdroji `kusyVMiestnostiach` `Pripraveny.miestnosti` = kódy z `rozmiestnenie.miestnosti`
   s počtom > 0, ktoré v zákazke sú, v poradí miestností (`miestnostiVyskytu`); `cleny = []`.
2. **Hlavné množstvo** (`mnozstvoVyskytu`, nový `case`): `q = Σ všetkých počtov + inde` (aj zaniknuté kódy – nič sa
   nestratí), celé číslo ≥ 0; `rozpis` = `RozpisMiestnosti` za existujúce miestnosti (`hodnota = hruba = počet`,
   `odpocty: []`); `VysledokVyskytu.inde = { kusy: inde + zaniknuté, zOdobratych: zaniknuté }`.
3. **Pre každú súčasť skupiny 02 aj bežnej dlaždice** sa počítajú ďalšie dve veci (aditívne):
   - `uplatnena = podmienka == null || platiPodmienkaVyskytu(podmienka, hodnoty)` (v skupine `&&` s dnešným `ak`);
     pole `uplatnena` sa do `SucastVyskytu` zapíše iba pri skupine (ako dnes) alebo pri súčasti s `podmienka` –
     výstup 01 ostane bajtovo rovnaký;
   - neuplatnená súčasť: v zozname ostane (rozhranie ju neukáže), riadok nevznikne.
4. **Množstvo súčasti** (`mnozstvoSucasti`): `hlavne` → `q × (krat ?? 1)`; v skupine `Σ vyhovujúcich × (krat ?? 1)`;
   `kusyDlazdic` → `Σ q` výskytov zapnutých aktívnych dlaždíc so značkou (predpočíta sa raz v `generujModul` z
   `pripravene` pred výrobou riadkov – poradie krokov tak nerozhoduje; Rozvody v 1. kroku vidia veci z 2. – 4.);
   `SucastVyskytu.zDlazdic` = počet, tvary a rozpis po dlaždiciach (veta „6 pripojení – podľa toho, čo ste vybrali:
   WC závesné 1 · Umývadlo 1 …“).
5. **Hlavný riadok** vznikne iba pri `!dl.bezHlavnehoRiadku && q0 > 0` (dnes vždy pri `q0 > 0`). `VysledokVyskytu.cena`
   sa počíta ďalej (rozhranie ho pri dlaždici bez hlavného riadku nečíta – pozor na `navrhni_prace`, §8).
6. **Riadok súčasti** vznikne pri `uplatnena && zapnuta && q > 0`; `konfigKluc = <výskyt>:<súčasť>` (bez zmeny);
   sekcia súčasť → dlaždica → krok (bez zmeny; seed dá súčastiam sekciu položky cenníka – §7.1).
7. **Kľúč ceny súčasti** (`klucCenyRiadku`): dnes variantný kľúč `<dl>.<param>.<voľba>` iba pri spotrebe s variantom.
   Nové: aj pri `cenaPodlaVolby(dl, s)` = `dl.bezHlavnehoRiadku && s.cena.druh === 'podlaParametra'` nad parametrom typu
   `cena` – cena sa viaže na voľbu (vlastný radiátor má cenu pod `radiator.typ.x-<uuid>` – kľúč, pod ktorý ju dnes
   ukladá `pridajVlastnuVolbu`). Bez hlavného riadku nehrozí zrážka s kľúčom hlavného riadku (01 `obklad.format.*`
   má hlavný riadok – kľúče 01 sa nemenia). `zdrojCeny` dostane `vlastna = true` pri vlastnej voľbe (štítok „vaša
   cena“) – logika `vlastnyVariant` z `vyrobSkupinu` sa vytiahne do spoločnej funkcie. **Pred tým všetkým** pri
   `definicia.prepisPodlaPolozky` a riadku s položkou cenníka (súčasť aj hlavný riadok, nie vlastná dlaždica) kľúč
   `k-<uuid položky>` (§4.6); variantný kľúč ostáva iba riadku bez položky (vlastný radiátor).
8. **Názov riadku** (`nazovZoSablony`, `kratkyPopis`): pri tomto zdroji `KontextNazvu.miestnosti = { nazvy, pocty,
   inde, pocetVsetkych, vlastne: false }`; `{ miestnosti: true }` dá „ – Kúpeľňa 2×, WC“ (2× iba pri počte > 1),
   „ – Inde“ / „, Inde“ podľa `texty.inde ?? 'Inde'`, „ – celý byt“ iba keď majú kus **všetky** miestnosti po 1 kuse,
   žiadny nie je „Inde“ a miestností je aspoň 2; viac ako 3 mená „Obývačka, Kuchyňa a 2 ďalšie“ (dnešný
   `textMiestnosti`). Krátky popis výskytu: voľby + miestnosti („podomietková batéria · Kúpeľňa“).
9. **Vlastná položka veci** (`VlastnaDlazdica` s `vyskyt` a `kusyVeci`): generuje sa hneď za svojou dlaždicou, iba
   keď je jej výskyt aktívny; množstvo = `q` toho výskytu, názov `[nazov, { miestnosti: true }]` s miestnosťami
   výskytu; cena = položka cenníka alebo prepis pod jej id (ako dnes). `existujuce` v `generujModul` (dnes iba skupiny
   `zPrace`) sa rozšíri o aktívne dlaždice bez zdroja `zPrace`.

### 3.3 Zaokrúhľovanie a čísla

Kusy sú celé (zod aj akcie); `q × krat` presne (decimal.js), `krat` na 3 desatinné miesta (`schemaCisla('mnozstvo')`).
Ceny ako dnes (4 desatinné miesta, súčty iba engine). Čísla do textu `fcislo`, pády cez `plural` (bez `Intl`).

### 3.4 Hraničné prípady

| Prípad | Správanie |
|---|---|
| 0 kusov (rozmiestnenie prázdne, `inde = 0` – rozhranie to neuloží, skript / AI áno) | `q = 0`, žiadny riadok; editor „Ťuknite na miestnosť – pridáte jeden kus.“ |
| zaniknutá miestnosť (kód vo voľbách, miestnosť v zákazke nie je) | kusy sa rátajú pod „Inde“ (`inde.zOdobratych`), suma sa nezmení, názov riadku „– …, Inde“; vrátenie miestnosti s tým istým kódom ich vráti; prvá úprava výskytu ich zlúči do `inde` (§4.3) |
| dva výskyty s rôznymi voľbami (Umývadlo stojanková v Kúpeľni, podomietková v Kúpeľni 2) | dva výskyty = dve sady riadkov s vlastným `konfigKluc` a miestnosťami v názve |
| vlastná voľba (vlastný radiátor) | súčasť `teleso` bez položky (`inak: null`), cena z prepisu pod kľúčom voľby, štítok „vaša cena“; bez ceny = riadok „bez ceny“ |
| „Dodá klient“ / „Zložiť a vrátiť“ | podmienka súčasti neplatí → riadok nevznikne, v editore sa nekreslí |
| N = 0 pripojení | riadok `pripojenia` nevznikne, `zDlazdic.pocet = 0` – editor povie „Zatiaľ 0 pripojení – rátajú sa: WC závesné, Umývadlo …“ |
| vypnutá vec so značkou | nepočíta sa do N (iba zapnuté dlaždice s výskytom) |
| zákazka bez miestností | prvý kus ide do „Inde“, návrh sa neponúkne, čipy iba „Inde“; riadky „– Inde“ |
| kus v miestnosti, ktorá stratila okno | nič sa nepresúva (okno rozhoduje iba o mieste prvého kusu a o návrhu) |
| miestnosť premenovaná | kód sa nemení – kusy ostávajú, názov riadku sa zmení pri ďalšom zosúladení (ako 01) |

### 3.5 Kontrolné čísla (z tabuliek zadania ukážky, prirážka 10 %, ceny cenníka = nákup × 1,1 presne)

Na kus: WC 141,57 · Umývadlo stojanková 103,84 / podomietková 111,10 / bez batérie 61,60 · Sprchový kút 154,00 ·
Vaňa 133,50 · Práčka 55,00 (+ ventil s montážou 12,87) · Drez 69,74 · Umývačka 55,00 · Radiátor výmena 352,88 /
dodá klient 176,99 / zložiť a vrátiť 93,50 / iba nový 314,38 · Rebríkový 55,00. **Kompletná zdravotechnika** nad 7
miestnosťami vzoru: 880,00 + 141,57 + 103,84 + 154,00 + 55,00 + 69,74 + 55,00 + 4 × 352,88 + 55,00 + 82,50 =
**3 008,17 €** (prepočítané – sedí so zadaním), **28 položiek** (1 + 5 + 4 + 2 + 1 + 4 + 1 + 8 + 1 + 1).
Odporúčanie v Kúrení: 4 × 93,50 = **374,00 €**.

### 3.6 Čo testovať (`kusy.test.ts`, `generuj.test.ts`, `nazov.test.ts`)

1. **01 a 02 bez zmeny:** všetky dnešné testy generátora a zlaté sumy (11 478,86 € / 30 riadkov; 1 244,32 €) bez
   úpravy čísel; výstup pre definície 01 a 02 bajtovo rovnaký (snapshot `JSON.stringify(generujModul(…))`).
2. Kontrolné čísla §3.5 nad syntetickou definíciou 03 (preklad názvov na pevné id) – každý súčet na kus, Kompletná
   (3 008,17 € / 28), radiátor pri všetkých voľbách, vlastný radiátor s cenou aj bez nej.
3. Rozvody: paušál 1 × 880,00; pripojenia N = Σ kusov vecí so značkou (WC 2 + drez 1 = 3 → 435,00), N = 0 bez riadku,
   vypnutá vec sa nepočíta, poradie krokov nerozhoduje.
4. Hraničné prípady §3.4 (zaniknutá miestnosť, zákazka bez miestností, „celý byt“, 2×, viac ako 3 mená).
5. `miestoKusu` (poradie kritérií, ďalší výskyt do neobsadenej miestnosti), `rozdelenieNavrhu`, `zlucZaniknute`.
6. Kľúč ceny: bez `prepisPodlaPolozky` `teleso` = `radiator.typ.d21` / `radiator.typ.x-…`; s voľbou `k-<uuid>` pri
   každom riadku s položkou (rohový ventil vo WC, umývadle a dreze – jeden prepis, tri riadky), vlastný radiátor ďalej
   `radiator.typ.x-…`; súčasť 01 `obklad/spar` a kľúče 02 sa nemenia.
7. Invariant snímky cien: `pouziteKatalogy` obsahuje položky **všetkých** súčastí bez ohľadu na `podmienka` (prepnutie
   batérie nesmie nechať riadok bez ceny – dnes to platí, `katalogyVolieb` volá `katalogCeny` pre každú súčasť).
8. Determinizmus a náhodné voľby (`nahodne.test.ts`) aj s rozmiestnením a zaniknutými kódmi.

---

## 4. Operácie, ukladanie, strážca, Vrátiť, zmena miestností

### 4.1 Operácie a ukladanie

- **Nová operácia netreba.** Voľby 03 sú `konfig.nastav`, riadky `polozka.*`, sekcie `sekcia.pridaj`; kanonický tvar
  nových polí v `lib/operacie/konfig.ts` (§2.3).
- **Strážca** (`lib/konfigurator/dynamicky/overenie.ts`) – bez zmeny: 03 nie je závislý modul (`zdrojeDefinicie(def03)
  = []`), pri zmene volieb alebo miestností sa riadky 03 porovnajú s generátorom ako pri 01. Zmena 01 riadky 03
  nemení (R5) – `doplnZavisle`, hák obchodu ani `zavisleModuly` 03 neuvidia.
- **Vrátiť** – bez zmeny: každý klik = jedna dávka (`operacieKonfiguratora`), inverziu vyrobí `aplikujDavku`.

### 4.2 Nové akcie (`lib/konfigurator/dynamicky/akcie.ts`)

| Akcia | Čo robí |
|---|---|
| `novyVyskyt` (`volby.ts`) | pri zdroji `kusyVMiestnostiach` `rozmiestnenie = { miestnosti: { [miestoKusu]: '1' }, inde: '0' }`, bez miestnosti `inde: '1'`; ďalší výskyt do neobsadenej miestnosti |
| `pridajKus(konfig, dl, vyskyt, kod \| null)` | ťuknutie na čip (null = „Inde“): +1 (najviac 9 999); najprv `zlucZaniknute` |
| `uberKus(konfig, dl, vyskyt, kod \| null)` | „−“ na čipe: −1; keby súčet klesol na 0 – pri viacerých výskytoch výskyt odoberie, pri poslednom **vypne dlaždicu bez ubratia** (výskyt si pamätá posledný kus – opätovné zapnutie ho vráti); vráti `{ konfig, odobrate: 'vyskyt' \| 'dlazdica' \| null }` pre oznam s Vrátiť |
| `rozmiestniPodlaNavrhu(k, konfig, dl, vyskyt)` | „Do každej miestnosti s oknom · 4“: +1 v každej miestnosti návrhu, ktorá ešte nemá kus v **žiadnom** výskyte dlaždice (ukážka `navrhOkna`); `navrhVyskytu` v pohľade povie „hotovo“ |
| `pridajKusy(k, konfig, dl, { kusy?, miestnosti?, volby? })` | jadro pre pravidlo „pridaj …“ a `pridajPrace` (§8): kusy do zadaných miestností / návrhu / predvoleného miesta; zapne dlaždicu alebo pridá do existujúceho výskytu |
| `pridajZoStartu(def, start, konfig, …)` (`volby.ts`) | rýchly štart **iba pridáva**: nové dlaždice zo štartu, zapnuté dlaždice zákazky ostávajú – presne dnešné zlúčenie v `lib/agent/spustenie.ts` `rychlyStartKroku` vytiahnuté do jadra; používa ho `akcie.rychlyStart`, skript aj odporúčanie s výskytom |

Výskyt štartu (`VyskytStartu`, typ sa nemení) pri zdroji `kusyVMiestnostiach` (`konfigZRychlehoStartu`): `miestnosti:
null` = predvolené miesto; `mnozstvo: { druh: 'navrh' }` = `rozdelenieNavrhu` (bez miestnosti s oknom sa výskyt
nevloží – ukážka `stavRychly`); `miestnosti: výber` = `pevne n` (predvolene 1) kusov v **každej** vybranej miestnosti,
prázdny výber = výskyt sa nevloží (ako dnes `prvaSoZnackou`); `miestnosti: null, mnozstvo: pevne n` = n kusov
v predvolenom mieste. Tým istým výskytom štartu sa vyjadrí rýchly štart, odporúčanie aj krok skriptu (R6, R11).

### 4.3 Zaniknutá miestnosť (R2) – kde a ako

**[Rozpor R2]** Zadanie navrhuje presun kusov pod „Inde“ v zosúladení pri zmene miestností. Kód ukázal dve veci:
- oznam „Odobratá miestnosť … · **Vrátiť**“ v kroku 2 aj v páse (`components/miestnosti/useMiestnostiZakazky.ts`,
  `oznamMiestnosti`) **nie je Späť** – je to nová operácia `miestnost.pridaj` s tým istým kódom. Keby zosúladenie
  presunulo kusy do `inde` (zmena volieb), „Vrátiť“ z oznamu by miestnosť vrátil, ale kusy by ostali pod „Inde“;
- kód novej miestnosti je prvý voľný `m<i>` (`dalsiKodMiestnosti` v `components/miestnosti/miestnosti.ts`,
  `components/agent/pohlad.ts`; `dalsiKod` v `lib/ai/prace.ts`) – po odobratí `m7` dostane ďalšia nová miestnosť zase
  `m7`. (Výskyty 01 sa tak dnes potichu „pridajú“ do novej miestnosti – existujúca nepresnosť.)

**Odporúčanie (najmenšia všeobecná zmena):**
1. **Generátor** ráta kusy kódu, ktorý v zákazke nie je, pod „Inde“ (§3.2 krok 2) – suma sa nezmení, nič sa nemaže,
   žiadna cesta (krok 2, pás, agent, AI, skript) nemusí nič robiť a strážca ostáva bez zmeny.
2. **Kódy miestností sa neopakujú:** tri funkcie dostanú množinu kódov vo voľbách (`kodyVoVolbach(r)`) a vynechajú ich
   (`dalsiKodMiestnosti(miestnosti, pouzite)`); „Vrátiť“ z oznamu použije pôvodný kód zámerne → kusy sa vrátia samy.
   Ctrl Z vráti všetko tiež (voľby sa nemenili).
3. **Zlúčenie pri ďalšej úprave výskytu:** každá akcia nad výskytom veci najprv zavolá `zlucZaniknute` (kusy zaniknutých
   kódov do `inde`) – voľby sa „vyčistia“ až vtedy, keď používateľ výskyt mení, v tej istej dávke, jedno Vrátiť.
4. Oznam pri odobratí miestnosti s kusmi: „Odobratá miestnosť Kúpeľňa 2 – 1 kus je teraz pod „Inde““ – počet spočíta
   `useMiestnostiZakazky` z volieb pred dávkou (nová čistá `kusyVMiestnosti(r, definicie, kod)`).

Ak sa rozhodne inak (presun v zosúladení): `operacieKonfiguratora({ miestnosti })` pridá `konfig.nastav` s presunom pre
každý modul s vecami a oznam v kroku 2 bude musieť pri „Vrátiť“ vrátiť aj voľby – nebezpečné, keď sa medzitým
zmenilo niečo iné; preto neodporúčam.

### 4.4 Práva

Bez zmeny: voľby 03 mení, kto smie meniť zákazku; „Uložiť do Správy“ iba Admin; Čitateľ vidí veci a riadky na čítanie.

### 4.5 Odporúčanie z iného konfigurátora (R5)

**[Spresnenie R5]** `VstupGenerovania.zdroje` sa pre 03 **nepoužije**: generátor, zosúladenie a strážca by ho brali
ako závislosť (02 vzor) a zmena 01 by musela prepočítať 03 – R5 to zakazuje. Mechanizmus z k13 sa použije iba na
čítanie: `zdrojeGenerovania(r, definicie, def, kody)` (§3.1) → `ZakladPohladu.ine`; `KontextDynamicky` sleduje
`rozpocet.moduly` iba pri definícii s `modulyOdporucani(def) ≠ []` (ako dnes `zavisla`). `odporucaniaKroku` (pohlad.ts)
vyhodnotí `zKonfiguratora` cez `platiStav(ine.definicia, ine.konfig, podmienka)` nad pripnutou revíziou zdroja
(vypnutý modul / bez volieb / chýbajúca dlaždica v revízii = odporúčanie sa neukáže) a odhad spočíta nad
`pridajZoStartu(…, vyskyt)`.

### 4.6 Prepis ceny: pri veci, alebo pri položke cenníka (UKS bod 2)

Ukážka uplatní prepísanú cenu na **položku cenníka v celej zákazke** („Ventil rohový“ za 6,00 € vo WC, umývadle,
dreze aj práčke); aplikácia dnes prepis viaže na kľúč dlaždice / súčasti (§3.6 návrhu 01) – v 03 by sa ten istý ventil
v ponuke objavil raz za 6,00 € a raz za 5,94 €. Možnosti:
- **(a) ostať pri pravidle enginu** – nula kódu, ale rozpočtár musí tú istú cenu prepísať pri každej veci zvlášť
  (v 03 je rohový ventil v 4 veciach, montáž batérie v 2) a nechápe, prečo sa nezmenila všade;
- **(b) prepis podľa položky cenníka v rámci modulu** – **odporúčam**. Voľba definície `prepisPodlaPolozky`
  (Správa: „Prepísaná cena platí pre položku cenníka v celom konfigurátore zákazky“), seed 03 ju zapne, 01 a 02 ju
  nemajú → ich kľúče, správanie aj uložené prepisy sa nemenia. S voľbou je kľúč prepisu riadku s položkou
  `k-<uuid položky>` (§3.2 krok 7): `PoleCeny` zapisuje pod `klucCeny` / `cena.kluc` z generátora, takže rozhranie sa
  nemení; „pôvodná“ vráti cenu všade naraz; „Uložiť do Správy“ s kľúčom `k-…` = nová cena tej položky (nová krátka
  vetva v `ulozVolbuDoSpravyDb`); funkcie pohľadu, ktoré dnes skladajú kľúč samy (`cenaHlavicky`, `cenyVolieb`,
  `cenyVariantov`), použijú spoločný `klucPrepisu(def, dl, …)` z `ceny.ts`. Cena vlastnej voľby a vlastnej položky
  ostáva pri voľbe / položke (nemajú položku cenníka). Veľkosť S (A ~80 r. + testy, B1 pohľad, B2 prepínač a server).

### 4.7 Všetky miesta v kóde

| Súbor | Funkcia | Čo sa mení |
|---|---|---|
| `lib/kalkulacia/konfigurator/typy.ts` | typy | §2.2 |
| `…/konfigurator/kusy.ts` *(nový)* | `miestoKusu`, `rozdelenieNavrhu`, `kusyVyskytu`, `zlucZaniknute`, `kodyVoVolbach` | §3.1 |
| `…/konfigurator/generuj.ts` | `priprav`, `mnozstvoVyskytu`, `mnozstvoSucasti`, `vyrobVyskyt`, `vyrobSkupinu`, `generujModul` | §3.2 |
| `…/konfigurator/ceny.ts` | `klucCenyRiadku`, `cenaVyskytu`, nové `cenaPodlaVolby`, `klucPrepisu` | §3.2 krok 7, §4.6 |
| `…/konfigurator/nazov.ts` | `MiestnostiNazvu`, `textMiestnosti`, `kdeVyskytu` | počty, „Inde“ |
| `…/konfigurator/volby.ts` | `novyVyskyt`, `navrhMnozstva`, `konfigZRychlehoStartu`, nový `pridajZoStartu` | §4.2 |
| `…/konfigurator/praca.ts` | `zdrojeGenerovania(…, kody?)`, nový `modulyOdporucani` | §4.5 |
| `lib/konfigurator/dynamicky/definicia.ts` | schéma, `overDefiniciu`, `mjDefinicie` | §2.3, §2.4 |
| `lib/operacie/schemy-konfiguratora.ts`, `lib/operacie/konfig.ts` | `vyskytSchema`, vlastná dlaždica, kanonický tvar | §2.3 |
| `lib/konfigurator/dynamicky/akcie.ts` | nové akcie §4.2, `jeZlozita` (+ zdroj), `rychlyStart` → `pridajZoStartu`, `pridajVlastnuPracu` (`vyskyt`, `kusyVeci`) | §4.2 |
| `lib/konfigurator/dynamicky/pohlad.ts` | `cenaHlavicky`, `textZapnutej`, `odporucaniaKroku`, `skupinaPohladu` (položka z `polozkyDefinicie`, `zDlazdic`), nové `kdeAKolko`, `navrhVyskytu`, `cenaZaKus`, `esteSaHodi` (skupiny `cip`) | §5 |
| `components/miestnosti/miestnosti.ts`, `components/agent/pohlad.ts`, `lib/ai/prace.ts` | `dalsiKodMiestnosti` / `dalsiKod` | kódy vo voľbách sa neopakujú (§4.3) |
| `components/miestnosti/useMiestnostiZakazky.ts` | oznam | „– N kusov je teraz pod „Inde““ |
| `lib/agent/spustenie.ts` | `rychlyStartKroku` | zlúčenie → `pridajZoStartu` (bez zmeny správania) |
| `lib/moduly.ts`, `lib/pohlady/vymery.ts`, `components/vymery/VymeryZakazky.tsx` | `vymeryZKonfiguratora`, `navratZAdresy`, `useNavratDoKonfiguratora` | návrat z kroku 2 do výskytu (`vyskyt`, §5) |
| `lib/data/sprava/definicie.ts`, `lib/sprava/definicia/upravy.ts` | `ulozVolbuDoSpravyDb`, `riadkyVariantu` | kľúč `k-…`, `cenaPodlaVolby`, vlastná položka veci (§6 bod 10) |
| `lib/data/jadro/definicie-seed.ts`, `…/definicie/zdravotechnika.ts` *(nový)*, `…/definicie/stavba-praca.ts` (`ZNACKY_MIESTNOSTI.WC`) | seed | §7 |
| `lib/konfigurator/dynamicky/zosuladenie.ts`, `overenie.ts`, `lib/store/obchod.ts`, `lib/data/jadro/ukladanie.ts` | – | **bez zmeny** (03 nie je závislý) |

---

## 5. Rozhranie v zákazke (R8)

`KonfiguratorModulu` → `SkladanieDynamicke` vyberie dynamické ovládanie podľa definície – 03 ho dostane bez novej vetvy.
Logika v `pohlad.ts` a `akcie.ts`, komponent nič nepočíta. Snímky ukážky (`…/podklady/ukazka03/snimky/`): 01
východzí stav, 02 po Kompletnej, 03 WC závesné, 04 Umývadlo, 05 Radiátor, 06 Rozvody podľa pripojení, 07 hárok
miestností (nestavia sa), 08 tmavá, 09 – 1024, 10 – 12 mobil (krok, editor, rozpočet).

| Prvok ukážky | Stav | Komponent / funkcia |
|---|---|---|
| rám, nadpis, Vrátiť (Ctrl Z), „Začať odznova“, ⋯ | existuje | `HlavickaRamu`, `PonukaDynamicka` |
| pás „Miestnosti zákazky“ (čipy na čítanie, „7 miestností · 4 s oknom“, „Upraviť miestnosti“) | rozšíriť | `PasMiestnosti` sa ukáže aj pri dlaždici `kusyVMiestnostiach` (`zMiestnosti` v `SkladanieDynamicke`). Podľa R8 a UKS bod 7: pri definícii **bez** zdroja `miestnosti` / `odvodene` (plochy sa nerátajú) pás iba so štítkami (ikona okna) a súhrnom „N miestností · M s oknom“; „Upraviť miestnosti“ = odkaz `TRASY.vymeryZKonfiguratora(kod, { vyskyt })` – návrat do tej istej veci: `navratZAdresy` a `useNavratDoKonfiguratora` (`lib/pohlady/vymery.ts`, `components/vymery/VymeryZakazky.tsx`) dostanú `vyskyt` → `poziadajModul(kod, { druh: 'vyskyt', vyskyt })` (žiadosť `vyskyt` existuje, `lib/konfigurator/skoky.ts`); box „Späť do konfigurátora …“ v kroku 2 už je. Pás 01 s plochami ostáva s rozbaľovacím editorom (§10 bod 14). Hárok so simuláciou sa nestavia |
| „Začnite jedným klikom“ (3 štarty, „28 položiek · 3 008 €“, oznam s Vrátiť) | existuje | `RychleStarty` (zobrazí sa iba bez výskytu – ako 01 / 02 a ukážka, UKS bod 1); `akcie.rychlyStart` → `pridajZoStartu` |
| kroky so sumou, otázka kroku, „Ďalej: …“ | existuje | `KrokyKonfiguratora`, `ObsahKroku`, `SpodnaListaDynamicka` |
| **dlaždica veci** („od 141,57 € za kus“ / „2 ks · spolu 283,14 €“, + / ✓, odobratie bez otázky s Vrátiť) | **nový** (malý) | `DlazdicaVeci` – vetva v `DlazdicaPrace` pre `kusyVMiestnostiach` alebo `bezHlavnehoRiadku` (vzor `DlazdicaSkupiny`); hlavička `cenaZaKus(z, dl)` = najnižší súčet jedného kusu cez kombinácie volieb (bez riadkov `kusyDlazdic`; najviac 64 kombinácií, inak predvolené voľby; pri `vypinac` bez „za kus“), zapnutá `textZapnutej` s „N ks“ |
| riadok výskytu („Kúpeľňa · podomietková batéria · 1 ks · 111,10 €“, Rozvody „Podľa počtu pripojení · 4 pripojenia“, zobáčik, ✕ pri opakovaní) | existuje, rozšíriť | `VyskytDlazdice` (obal, rozbalenie, ✕) – telo pre vec = `EditorVeci` namiesto `EditorVyskytu`; množstvo v riadku: „N ks“ pri kusoch, pri vypínači bez hlavného riadku počet uplatnenej súčasti so `zDlazdic` („4 pripojenia“), inak nič |
| **„Kde a koľko“** (čipy miestností ako počítadlá, „Kúpeľňa · 1“ + „−“, čip „Inde“ čiarkovaný, „Ťuknutím na miestnosť pridáte jeden kus.“, súčet „2 ks“) | **nový** | `KdeAKolko` z `kdeAKolko(z, dl, vyskyt, vysledok)`; čip = `button aria-pressed` + samostatné tlačidlo „− <miestnosť>: ubrať kus“ (≥ 44 px, vzor `Pocitadlo` v `RiadokMaterialu`); zaniknuté kusy tichou vetou „1 kus z odobratej miestnosti“ |
| návrh „Do každej miestnosti s oknom · 4“ (+ / ✓) | **nový** (čip) | `Button variant="pridat"` v `KdeAKolko`; `navrhVyskytu` + `rozmiestniPodlaNavrhu` |
| voľby ako čipy (Batéria, Čo sa s ním robí, Radiátor + „+ vlastný“ posledný – UKS bod 3), blik pri zmene | existuje | `ParameterVolby`, `VlastnaVolba` (druh `nazovCena`), `useZvyraznenie`; cena pri čipe „Doskový typ 21 175,89 €“ (UKS bod 8) z mapy súčasti – `cenyVariantov` (02) pre parameter, podľa ktorého sa riadi `cenaPodlaVolby` |
| **„Z čoho sa to skladá“** (prepínač, ľudský názov, položka cenníka, „2 × [pole] € / ks“, štítok, suma, „Uložiť aj do Správy“) | existuje, rozšíriť | `RiadokMaterialu` + `skupinaPohladu` (02) – funguje pre každý výskyt nad `vysledok.sucasti` s `uplatnena !== false`; doplniť položku z `polozkyDefinicie` (snímka nesie názov iba pri `{ material: true }`) a vetu `zDlazdic` do slotu `VypocetSlovami` |
| Rozvody „**4 pripojenia** – podľa toho, čo ste vybrali v ďalších krokoch.“ + rozpis „WC závesné 1 · Umývadlo 2 · Drez 1“ / „Zatiaľ 0 pripojení – rátajú sa: WC závesné, Umývadlo …“, blik pri zmene | rozšíriť | veta z `zDlazdic` (`vetaOdvodenehoPoctu` v `pohlad.ts`) cez dnešný prop `poznamka` v `ParameterVolby` **pod parametrom, od ktorého súčasť závisí** (jej `podmienka` odkazuje na jediný parameter – „Ako počítať“), inak pod riadkom (slot `VypocetSlovami`); UKS bod 8 „postaviť“. Riadok s N = 0 sa v „Z čoho sa to skladá“ nekreslí (riadok nevznikol) – veta to povie |
| **„Ešte sa hodí“** (čipy, jeden čip = dva riadky) + „+ Vlastná položka“ (názov, cena za kus) | existuje, rozšíriť | `EsteSaHodi` – čipy zoskupené podľa `Sucast.cip` (klik zapne všetky súčasti čipu, jedno Vrátiť); formulár vlastnej položky s `vyskyt` a zdrojom `kusyVeci` (bez poľa množstva – „ráta sa × počet kusov“) |
| „Spolu za 2 ks · 141,57 € za kus“ | rozšíriť | `textSpolu` pre vec (suma výskytu ÷ kusy z enginu `sucetRiadkov` – nie delením v komponente) |
| „+ Pridať ďalšie umývadlo s iným nastavením“ | existuje | `pridajVyskyt` (opakovanie); prvý kus do neobsadenej miestnosti |
| odporúčanie „V Stavbe – práca sa stierkuje a maľuje …“ + „Zložiť a vrátiť · 374,00 €“ | rozšíriť | `Odporucania`: tlačidlo `o.tlacidlo ?? 'Pridať'`, klik `pridajZoStartu` s `o.vyskyt` (inak `zapniDlazdicu`), oznam „Pridané: Radiátor – zložiť a vrátiť (4 ks)“ |
| Presun meračov (počítadlo, minimum 1, odobratie fajkou – UKS bod 5), Pomocný materiál (1, MJ položky – UKS bod 6), Doprava (km) | existuje | kusová / vypínačová / ručná dlaždica (`DlazdicaPraceZakladna`). **[Odchýlka]** Doprava bez kilometrov: pole prázdne s focusom a veta „doplňte kilometre“ v dlaždici, ale **riadok s 0 € v rozpočte naživo nevznikne** (generátor nevyrába riadok s množstvom 0 – §4.2 návrhu 01) |
| Vlastná položka na konci kroku (názov, MJ, množstvo, cena) | existuje | `VlastnaPraca` |
| rozpočet naživo (po krokoch, „N bez ceny – doplňte“ so skokom, DPH, ✕ pri riadku) | existuje | `RozpocetNazivo`, `zoznamRozpoctu`; skok `data-k="cena:<výskyt>:<súčasť>"` je v `RiadokMaterialu`. ✕ pri riadku súčasti = vypnutie riadku (`odoberRiadok`) aj pri veci s jediným riadkom – podľa 01 / 02 (UKS bod 11; ukážka by vec odobrala) |
| vypnutý riadok („neráta sa“, „+ 55,00 €“) | existuje, rozšíriť | `RiadokMaterialu` má napevno „Neráta sa – dodá klient alebo netreba.“ (text materiálu 02) → prop vety: skupina `zPrace` ako dnes, iná dlaždica „Neráta sa.“ |
| ikony vecí (WC, umývadlo, sprcha, vaňa, práčka, drez, umývačka, radiátor, rebrík, merač, balík) | **nové** | 11 čiarových ikon v `components/ui/Icon.tsx` (`IKONY_KONFIGURATORA`, tvary z ukážky); `ikonaDlazdice` neznámu dá `nastroj` |

**Predmet riadku.** **[Rozpor s ukážkou]** Ukážka v rozpočte píše „WC závesné – predstenový systém · WC“; aplikácia
ukazuje predmet položky (ten ide aj do PDF). Odporúčam predmet = **názov položky cenníka + miestnosti** („Montáž
predstenového systému záchodov do ľahkých stien s kovovou konštrukciou – WC“) – tak ako 01 a 02 a ako doterajšie
ponuky firmy (UKS bod 11: kde sa ukážka líši, platí správanie 01 / 02); ľudský názov („Predstenový systém“) je
v editore nad položkou. Je to iba dáto (`Sucast.nazovRiadku`, Správa ho upraví tokenmi) – ak zadávateľ chce ľudské
názvy aj v ponuke („WC závesné – predstenový systém – WC“), zmení sa iba seed.

Vedome ako 01 / 02: oznam s Vrátiť v spodnej lište (nie plávajúci toast), jediné hlavné tlačidlo „Ďalej: …“ (bez
„Pokračovať na ponuku“ v pravom stĺpci), bez tichého pásu „Ukážka…“ (štítok „príklad“ je pri cene). Pridaná vlastná
voľba (vlastný radiátor) sa zaradí za voľby definície, teda **za** „Dodá klient“ (`volbyParametra`); ukážka ju dáva
pred „Dodá klient“ – „+ vlastný“ je v oboch posledný (UKS bod 3).

**Šírky a prístupnosť.** 390: dlaždice v jednom stĺpci, čipy „Kde“ sa zalamujú, riadok montáže dvojriadkový ako
`RiadokMaterialu` (detail pod názvom), rozpočet v hárku spodnej lišty. 1024: dva stĺpce dlaždíc, rozpočet vpravo. Tmavý
režim iba tokeny. Klávesnica: čip = Enter / medzera pridá kus, Tab na „−“, oznam s Vrátiť, focus po odobratí na
hlavičku dlaždice (`selDlazdice`). `prefers-reduced-motion` bez bliku.

---

## 6. Správa (R9)

**Čo editor vie po k13** (`components/sprava/konfiguratory/definicia/*`, `lib/sprava/definicia/*`): kroky, karty
dlaždíc, panel dlaždice (Základ – 7 zdrojov, návrh množstva pri kusoch, sekcia, „Hlavný riadok medzi súčasťami“;
Názov riadku – tokeny; Parametre – 9 typov, vlastná voľba; Súčasti – pravidlá, `CenaEditor` katalóg / podľa parametra
/ bez ceny, „Pridá sa sám“, „Počet sa dá prepísať“; v skupine `PodmienkaPraceEditor` „Iba keď“; Odpočty), odporúčania
kroku (`PodmienkaStavuEditor` v `PanelKroku`), rýchle štarty s náhľadom (`PanelRychlehoStartu`, `nahlad.ts`),
`VyberMiestnostiEditor`, `PoleZnaciek`, uloženie s overením a copy-on-write revízie.

**Najmenšie rozšírenie** (formuláre z týchto prvkov, ľudská reč, žiadny JSON):
1. **Základ → Zdroj množstva „Kusy po miestnostiach“** (`ZDROJE_MNOZSTVA`, popis „Veci v miestnostiach – WC,
   radiátor. Rozpočtár ťuká miestnosti, kus po kuse.“): blok **„Kam ide prvý kus“** – zoradený zoznam kritérií
   (`TlacidlaRiadku`): „miestnosť so značkou …“ (`PoleZnaciek` s jednou značkou), „miestnosť s oknom“, „ktorákoľvek
   miestnosť“ + tichá veta „inak Inde“. Pri tomto zdroji sa skryje skupina miestností a Odpočty.
2. **Návrh množstva** sa ponúkne aj pri tomto zdroji; nová voľba „Miestnosti s oknom“ (`NAVRHY_MNOZSTVA`); text čipu
   ostáva („Do každej miestnosti s oknom“). Pri veci napoveda „Klik dá jeden kus do každej takej miestnosti.“
3. **„Bez hlavného riadku – cenu tvoria súčasti“** (`Zaskrtni` v Základe): skryje cenu hlavného riadku, „Hlavný riadok
   medzi súčasťami“ a záložku Názov riadku; nová dlaždica so zdrojom „Kusy po miestnostiach“ ju má zapnutú.
4. **„Značky dlaždice“** (`PoleZnaciek`, napoveda „Podľa značky sa dá rátať počet v inej dlaždici – napríklad
   pripojenie“).
5. **Súčasti** (mimo skupiny): pravidlo „Rovnaké ako množstvo“ dostane pole **„Počet na kus“** (`krat`, predvolene 1);
   nové pravidlo **„Počet kusov dlaždíc so značkou“** (značka + „Ako sa to volá: 1 … / 2 … / 5 …“); **„Iba pri voľbe“**
   = `PodmienkaVyskytuEditor` nad parametrami dlaždice (`Podmienka.tsx`, „Vždy“) pre `Sucast.podmienka`; pri vypnutej
   súčasti **„Text čipu Ešte sa hodí“** (`cip`, napoveda „Riadky s rovnakým textom pridá jeden čip“).
6. **Odporúčania kroku** (`PanelKroku`): „**Iba keď v inom konfigurátore**“ – výber konfigurátora (aktívne definície
   iných modulov – `nacitajDefiniciuSpravyDb` vráti zoznam podobne ako `zdroje`, bez obmedzenia hĺbky) +
   `PodmienkaStavuEditor` s `def` toho konfigurátora; „**Čo pridá**“ – editor výskytu štartu z `PanelRychlehoStartu`
   (dlaždica = cieľ odporúčania; voľby; „Kde“: ako pri dlaždici / podľa návrhu / miestnosti); „Text tlačidla“.
7. **Rýchle štarty:** výskyt veci má „Kde“ (ako pri dlaždici · podľa návrhu · vybrané miestnosti + „kusov v každej“);
   náhľad počtu a sumy nad šablónou miestností (`nahladStartu` – šablóna má okná aj značky, overené v `SablonaMiestnosti`).
8. **Texty a ceny:** „Názov miesta bez miestnosti“ (`texty.inde`, predvolene „Inde“); `Zaskrtni` „Prepísaná cena
   platí pre položku cenníka v celom konfigurátore zákazky“ (`prepisPodlaPolozky`, §4.6; napoveda „Zmena platí pre
   nové zákazky – rozpracované ostávajú na svojej podobe.“).
9. **Texty a hlášky:** `lib/sprava/definicia/texty.ts` (`textZdroja` „Kusy po miestnostiach – najprv WC, potom kúpeľňa“,
   `textPravidla` „2 na kus · iba pri Stojanková“, „počet dlaždíc so značkou pripojenie“), `chyby.ts` (pravidlá §2.4),
   `KartaDlazdice` („Kusy po miestnostiach · 5 riadkov“), história zmien bez zmeny (časti `dlazdica:<id>`).
10. **Server „Uložiť do Správy“** (`lib/data/sprava/definicie.ts` `ulozVolbuDoSpravyDb`): kľúč `k-<uuid>` = nová
    cena tej položky (`novaCena`, nová krátka vetva pred `rozlozKluc`); prepísaná cena súčasti
    s položkou = nová cena položky (funguje dnes); cena a vlastná voľba nad `cenaPodlaVolby` (vlastný radiátor) – dnes
    ich vetva variantu berie iba pri spotrebe (`riadkyVariantu` v `lib/sprava/definicia/upravy.ts` žiada pravidlo
    `spotreba`) → `riadkyVariantu` rozšíriť o `cenaPodlaVolby`, potom `cenaVariantu` / `ulozVariant` fungujú bez ďalšej
    zmeny (nová voľba + položka cenníka do mapy súčasti). **Vlastná položka veci** → nová vetva: nová súčasť dlaždice
    (`zapnuta: false`, `cip` = názov, cena položka cenníka) – veľkosť S, dá sa odložiť (§9.4).

---

## 7. Naplnenie dát (R7)

### 7.1 Postup (`naplnDefiniciu03` v `lib/data/jadro/definicie-seed.ts`, zdroj `lib/data/jadro/definicie/zdravotechnika.ts`)

Volá sa v `naplnDefinicie` za 02, v tej istej transakcii, audit so zdrojom `system`:
1. Ak má `zdravotechnika` akúkoľvek revíziu, **nerobí nič** (aj keby ju Admin zmenil).
2. Položky `kat('…')` v cenníku `zdravotechnika` (aktívne, názov po `trim()` ako 02); chýbajúca sa nezaloží – hlásenie,
   riadok bez ceny. Názvy sú z `docs/analyza/excel-mapovanie.json` (27 položiek, všetky s nákupom).
3. Nové položky `nova('…')` (§7.3) v sekcii zo zadania, MJ `ks`.
4. **Sekcie riadkov = sekcie cenníka:** seed prečíta `katalog_polozka.sekcia` použitých položiek a dá ich do
   `Sucast.sekcia` (krok má sekciu najčastejšej); tak sa v ponuke zachová členenie Excelu (Ústredné kúrenie –
   armatúry / vykurovacie telesá …). Sekciu cenníka plní `naplnSpravu` z názvov sekcií vzoru (overené v
   `naplnenie-spravy.ts`); presné texty v DB **neoverené**.
5. **Ceny „príklad“** iba položkám **bez akéhokoľvek záznamu** v `katalog_cena` (dnes iba 3 nové); nákup = predaj ÷
   (1 + predvolená prirážka `zdravotechnika` z `nastavenie_modulu` – vo vzore 0,1), zdroj `rucne`, popis
   `POPIS_PRIKLADU_CENY` (štítok „príklad“, upozornenie `cenaPriklad` v Kontrole pred odoslaním – existuje od k13).
   Presnosť `nakupPrikladu(predaj, prirážka, 4)`: 145 → 131,8182 → predaj 145,0000; 95 → 86,3636 → 95,0000; 38,50 → 35
   → 38,50 – v zákazke presne ceny zo zadania. **[Rozhodnutie]** s centami (ako 01) by pole ukázalo „145,002“, s
   desaťcentami (ako 02) 144,98 / 95,04.
6. **MJ:** položke „Prerobenie prípojky k radiátoru“ (vo vzore bez MJ) doplní `doplnMjPoloziek` MJ riadku `ks` –
   existujúca funkcia z k13 (vyplnenú MJ nikdy neprepíše). `ks`, `set`, `km` sú v `ZAKLADNE_MJ`.
7. **Značka `wc`** (§7.4), `prepisPodlaPolozky: true`, `texty.inde: 'Inde'`, revízia 1 (musí prejsť
   `overDefiniciu(def, { zdroje: aktívne definície })`), `nastavenie_modulu.definicia_id`; výstup `popisDefinicii`
   hlási 03 zvlášť (`VysledokDefinicii.zdravotechnika`: definícia, nové položky, ceny príklad, chýbajúce položky, `wc`).

### 7.2 Definícia 03

Kroky (sekcia kroku = sekcia prvej položky): `rozvody` „Rozvody“ · `kupelna` „Kúpeľňa a WC“ · `kuchyna` „Kuchyňa“ ·
`kurenie` „Kúrenie“ · `zaver` „Na záver“ (otázky zo zadania, `vlastnaPraca: true`). Veci majú `bezHlavnehoRiadku`,
MJ `ks`, súčasti `hlavne` (× `krat`), názov riadku `[<položka>, M]`, značku `pripojenie` majú WC, Umývadlo, Sprchový
kút, Vaňa, Práčka, Drez, Umývačka. Ceny = predaj z cenníka (nákup × 1,1), `*` = nová položka (príklad).

| Krok · dlaždica (ikona) | Zdroj · miesto / návrh | Voľby | Riadok (id · ľudsky) | Pravidlo · podmienka | Položka cenníka | Cena |
|---|---|---|---|---|---|---|
| rozvody · **rozvody** Nové rozvody vody a kanalizácie (`rura`) | vypínač, bez hlavného riadku, MJ set | `ako`: pausal (predv.) / pripojenia | byt · Rozvody – celý byt | 1 · ako = pausal | Izolácie tepelné, vnútorná kanalizácia, vnútorný vodovod spolu (set) | 880,00 |
| | | | pripojenia · Rozvod k pripojeniu | `kusyDlazdic` pripojenie · ako = pripojenia | Rozvod vody a odpadu k jednému pripojeniu* | 145,00 |
| rozvody · **merace** Presun meračov (`merac`) | kusy (1), hlavný riadok | – | hlavný | – | Presun meračov v kúpeľni do výšky cca 1400mm | 55,00 |
| kupelna · **wc** WC závesné (`wc`) | wc → kupelna → Inde | – | misa, predstena, tlacidlo, rvMont, rv | 1 / kus | §2.5 | 18,70 · 93,50 · 16,50 · 6,93 · 5,94 |
| kupelna · **umyvadlo** Umývadlo (`umyvadlo`), opakovanie | kupelna → wc → Inde | `bat`: stoj (predv.) / podom / bez | osadenie; batMont; rvMont, rv; modul | 1; ≠ bez; 2 / kus pri stoj; pri podom | §2.5 | 61,60 · 16,50 · 6,93 · 5,94 · 33,00 |
| kupelna · **sprcha** Sprchový kút (`sprcha`) | kupelna → Inde | – | bat · Sprchová batéria (podomietkový set); zastena | 1 / kus | Montáž batérie sprchového podomietkového setu, jednopákového; Montáž sprchovej zásteny … 1100 mm | 49,50 · 104,50 |
| kupelna · **vana** Vaňa (`vana`) | kupelna → Inde | – | osadenie; bat · Vaňová batéria | 1 / kus | Montáž vane*; Montáž batérie vaňovej* | 95,00 · 38,50 |
| kupelna · **pracka** Práčka (`pracka`) | kupelna → Inde | – | zapojenie; rvMont + rv (Ešte sa hodí, `cip` „Rohový ventil s montážou“) | 1 / kus | Zapojenie do prevádzky vstavanej práčky; ventil (2 položky) | 55,00 · 6,93 + 5,94 |
| kuchyna · **drez** Drez (`drez`) | kuchyna → Inde | – | osadenie; batMont · Drezová batéria – montáž; rvMont, rv | 1; 1; 2 / kus | Montáž kuchynských drezov … bez výtokových armatúr; batéria; ventil | 27,50 · 16,50 · 6,93 · 5,94 |
| kuchyna · **umyvacka** Umývačka riadu (`umyvacka`) | kuchyna → Inde | – | zapojenie | 1 / kus | Zapojenie do prevádzky vstavanej umývačky riadu | 55,00 |
| kurenie · **radiator** Radiátor (`radiator`), opakovanie | okno → ktorákoľvek; návrh „Do každej miestnosti s oknom“ | `co`: vymena (predv.) / zlozit / novy; `typ` (iba ≠ zlozit): d21 (predv.) / + vlastný / klient | dem; mont; teleso; tvMont, tv; spiat; hlavMont, hlav; pripojka (Ešte sa hodí) | §2.5 | §2.5 | 38,50 · 55,00 · 175,89 · 16,50 · 31,46 · 16,50 · 2,75 · 16,28 · 27,50 |
| kurenie · **rebrik** Elektrický rebríkový radiátor (`rebrik`) | kupelna → Inde | – | mont | 1 / kus | Montáž vykurovacieho telesa rúrkového elektrického výšky 900 mm | 55,00 |
| zaver · **pomocny** Pomocný materiál (`balik`) | vypínač, hlavný riadok | – | hlavný | – | Pomocný materiál | 82,50 |
| zaver · **doprava** Doprava (`auto`) | ručne (predvolené 0, pole „Koľko kilometrov spolu?“), MJ km | – | hlavný | – | Doprava | 0,44 / km |

Doprava s predvoleným 0 potrebuje drobnosť v `DlazdicaPraceZakladna`: pri `vlastne === null` a predvolenom 0 prázdne
pole s focusom po pridaní (dnes pole ukáže predvolené číslo) – **neoverené**, či to `PoleCisla` vie bez zmeny.

### 7.3 Nové položky cenníka (3)

**Rozvod vody a odpadu k jednému pripojeniu** (ks, sekcia „Izolácie tepelné, zdravotechnika - vnútorná kanalizácia,
zdravotechnika - vnútorný vodovod“, predaj 145,00), **Montáž vane** (ks, „Zdravotechnika - zariaďovacie predmety“, 95,00),
**Montáž batérie vaňovej** (ks, tamže, 38,50). Ostatných 24 použitých položiek cenník má s cenou – nemení sa nič.

### 7.4 Značky miestností

Šablóna „WC“ má dnes `['mokra', 'izba']` (`ZNACKY_MIESTNOSTI` v `definicie/stavba-praca.ts`) – rovnaké značky ako
Kúpeľňa okrem `kupelna`, takže WC sa značkou nedá nájsť → **nová značka `wc` je potrebná**. Ako bez prepísania nastavení
firmy: v `naplnDefiniciu03` (iba pri prvom naplnení 03) sa šablóne s názvom „WC“ (trim, bez veľkosti písmen) **pridá**
`wc`, ak ju nemá – nič sa neodoberie ani nezmení, audit; premenovaná šablóna = nič (záloha funguje). `ZNACKY_MIESTNOSTI.WC`
dostane `wc` pre nové inštalácie. **Zákazky sa nemenia** (R10): miestnosti existujúcich zákaziek (aj vzoru) značku
nemajú → prvý kus WC ide do Kúpeľne (záloha `kupelna`), inak „Inde“. Nové zákazky dostanú `wc` zo šablóny.

### 7.5 Rýchle štarty

| id · názov (ikona) | Výskyty štartu |
|---|---|
| `kompletna` Kompletná zdravotechnika bytu (`domov`) | rozvody (ako = pausal) · wc · umyvadlo · sprcha · pracka · drez · umyvacka · radiator (`mnozstvo: navrh`) · rebrik · pomocny |
| `kupelna` Iba kúpeľňa a WC (`wc`) | wc · umyvadlo · sprcha · pracka |
| `radiatory` Iba výmena radiátorov (`radiator`) | radiator (`mnozstvo: navrh`) |

Miesto = predvolené miesto veci (`miestnosti: null`). Štart iba pridáva (`pridajZoStartu`), jedna dávka, jedno Vrátiť,
oznam „Nastavené: …“ ako 01 / 02. **[Odchýlka]** ukážka hľadá WC a kúpeľňu podľa názvu, aplikácia podľa značiek (§7.4).

### 7.6 Odporúčania

- Krok `kurenie`: `podmienka: { nie: { dlazdica: 'radiator' } }`, `zKonfiguratora: { modul: 'stavba-praca', podmienka:
  { vsetky: [{ dlazdica: 'stierkovanie' }, { dlazdica: 'malba' }] } }`, text „V Stavbe – práca sa stierkuje a maľuje –
  radiátory sa pri tom zvyčajne zložia a vrátia späť.“, `dlazdica: 'radiator'`, `vyskyt: { dlazdica: 'radiator',
  miestnosti: null, parametre: { co: 'zlozit' }, mnozstvo: { druh: 'navrh' } }`, `tlacidlo: 'Zložiť a vrátiť'`.
- Krok `zaver`: `podmienka: { vsetky: [{ niektora: [{ krok: 'rozvody' }, { krok: 'kupelna' }, { krok: 'kuchyna' },
  { krok: 'kurenie' }] }, { nie: { dlazdica: 'pomocny' } }] }`, text „K montáži sa zvyčajne ráta pomocný materiál“,
  `dlazdica: 'pomocny'` (dnešné `Odporucanie`).

---

## 8. Agent, AI, skripty, ponuka, exporty (R11, R12)

| Miesto | Dnes bez zmeny / treba / vedome nie | Ako |
|---|---|---|
| **pravidlo bez AI „pridaj <vec>“** (`lib/agent/prikaz.ts` `dlazdice`, `components/agent/AgentKontext.tsx` `vykonajDlazdice`) | **treba rozšíriť** | „pridaj wc“ funguje dnes (zhoda slova „wc“ = „WC závesné“, zapne ako klik). Nové: z časti príkazu sa oddelí počet na začiatku („4 radiátory“ – `zhodaSlova` už berie „radiatory“ ~ „Radiátor“) a koncovka „do / v / vo <miestnosť zákazky>“ (názvy miestností zákazky do `KontextPrikazu`, dnes tam sú iba šablóny); rozpoznanie dostane `{ id, kusy?, miestnost? }`. Pri veci sa vykoná `pridajKusy` (aj keď je zapnutá – pridá kusy, neodpovie „už je“); počet bez miestnosti = návrh, ak má presne toľko miestností, inak predvolené miesto; veta povie kam („Pridané: Radiátor – Obývačka, Kuchyňa, Spálňa, Detská izba“). Pri dlaždici `kusy` (01 Parapety) počet nastaví `nastavKusy` – všeobecné; inde počet ignoruje s vetou |
| **AI `navrhni_prace`** (`lib/ai/prace.ts`, `lib/konfigurator/dynamicky/prace.ts` `pridajPrace`) | funguje bez zmeny pre výber definície (`podkladyPracDb` berie každú definíciu bez zdrojov – 03 je v `dynamicke`, keď je zapnutý / otvorený); **treba rozšíriť** `pridajPrace` | pri veci: `miestnosti` = kde, `kusy` = počet v každej (predvolene 1), nový enum `'navrh'` („do každej miestnosti s oknom“); zapnutá vec bez opakovania dostane kusy do existujúceho výskytu, ak príkaz nemení jeho voľby (inak `ChybaPrace` „… už je s inou voľbou“); s opakovaním a inými voľbami nový výskyt. Iba pridáva, karta návrhu (`praceNavrhu` → `popisVyskytu` s vetvou pre vec: „Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový“), jedno Vrátiť. **[Narazí na kód]** výsledok nástroja hlási `bezCeny` podľa ceny hlavného riadku (`r?.cena.zdroj === 'chyba'`) – pri dlaždici bez hlavného riadku by bol vždy „bez ceny“; nahradiť „niektorý riadok výskytu je bez ceny“ (engine) |
| `textKonfiguratorovPrac`, `kodyPrac`, `MNOZSTVO_DLAZDICE` (`lib/ai/kontext.ts`) | **treba rozšíriť** (malé) | nový druh „kusy po miestnostiach“, `predvoleneMiesto` krátko („wc>kupelna>inde“), `navrh` (text čipu); `kodyPrac` bez zmeny. **Odhad:** blok 03 ~4 000 znakov ≈ **1 200 – 1 450 tokenov** navyše v cachovanej predpone, iba keď je 03 v zákazke zapnutý (agent) alebo otvorený (poradca); s vynechaním „zapnutá“ pri súčastiach a skráteným miestom ~1 000. Popis nástroja + ~40 tokenov. Veľkosť bloku 01 som nemeral (**neoverené**) |
| `textPracZakazky` | treba (cez `popisVyskytu`) | výskyty vecí slovami ako karta návrhu |
| **„Uložiť zákazku ako skript“** (`lib/agent/zo-zakazky.ts` `vyskytStartu`, `vyskytyZoZakazky`) | **treba rozšíriť** | výskyt veci → výskyt štartu **podľa značiek, nie kódov**: rozmiestnenie = návrh → `mnozstvo: navrh`; = predvolené miesto s 1 kusom → `miestnosti: null`; rovnaký počet vo všetkých miestnostiach, ktoré značky vymedzia (`vyberZMiestnosti`) → `miestnosti: výber, mnozstvo: pevne n`; inak predvolené miesto s celkovým počtom a výskyt sa započíta do `Nezahrnute.upravy` (veta „skript ho nezopakuje presne“). Prepnuté súčasti a vlastné položky veci → `upravy` / `vlastne` ako 02 |
| „Uložiť ako skript – nabudúce bez AI“ (`krokyZOperacii`) | funguje (ten istý `vyskytStartu`, `ibaJednaZnacka`) | – |
| **krok skriptu `rychlyStart`** (`lib/agent/spustenie.ts`) | funguje (už dnes iba pridáva, zapnutú dlaždicu preskočí s dôvodom `dlazdicaUzMaVyskyt`) | skript pustený v zákazke s inými miestnosťami umiestni kusy podľa značiek a okien danej zákazky (§4.2); zlúčenie presunuté do `pridajZoStartu` |
| zvyklosti (`lib/agent/zvyklosti.ts`) | bez zmeny | generované riadky sa nerátajú; **vedome nie:** zvyklosti z volieb („k WC zvyčajne …“) |
| paleta Ctrl K (`lib/paleta.ts`), `dlazdicePrikazu` | bez zmeny | veci sú bežné dlaždice |
| ponuka, PDF, náhľad, `lib/klient`, XLSX, porovnanie verzií, kópia verzie, vydaná ponuka | bez zmeny | riadky 03 sú bežné položky (predmet, MJ, množstvo, ceny z enginu); `rozmiestnenie` je vo voľbách, kópia verzie ho skopíruje s tými istými kódmi miestností |
| kontroly a skoky (`kontroly.ts` `cenaPriklad`, `KontrolaPonuky`, `cielPolozky`) | bez zmeny | 3 položky „príklad“ (Rozvod k pripojeniu, Vaňa) dostanú upozornenie; skok `konfigKluc` → výskyt → krok funguje pre súčasti |
| **Kontrola súvislostí „Pridať prácu“ (k12)** (`lib/konfigurator/dynamicky/suvislosti.ts`) | bez zmeny | `lib/ai/suvislosti.ts` nemá pre `zdravotechnika` žiadne pravidlo (WC / umývadlo / sprcha sú v module Batérie a sanita) – nič sa neponúkne. Poznámka: dlaždica bez hlavného riadku by sa „Pridať prácu“ neponúkla nikdy (pravidlo žiada hlavný riadok) – bezpečné, „Pridať položku“ ostáva |
| krok 2 Výmery (`lib/pohlady/vymery.ts` `bezneVymeryKroku`) | bez zmeny (R10) | dynamický modul výmery nepotrebuje; potrebné sú iba miestnosti |
| existujúce zákazky | bez zmeny (R10) | modul s definíciou má nové ovládanie, ručné riadky = „Pôvodné položky (N)“ (návrh 01 §8.1); nič sa nemigruje, suma sa nemení |

---

## 9. Postup stavby

### 9.1 Fáza A – základ (jeden agent, zlúči sa pred B) · **L** (~1 300 r. kódu, ~1 100 r. testov)

Vlastní: `lib/kalkulacia/**`, `lib/operacie/{schemy-konfiguratora,konfig}.ts`, `lib/konfigurator/dynamicky/
{definicia,ulozenie}.ts`, `lib/konfigurator/dynamicky/akcie.ts` (iba nové akcie §4.2 a `rychlyStart`),
`lib/data/jadro/{definicie-seed,naplnenie-spravy}.ts`,
`lib/data/jadro/definicie/**`, `components/miestnosti/miestnosti.ts` + jeho volania v `components/miestnosti/*` a
`components/agent/pohlad.ts` (iba `dalsiKodMiestnosti`), `lib/agent/spustenie.ts` (iba presun zlúčenia).
1. Typy, zod (aj `RE_KLUC_PREPISU` s `k-<uuid>`), kanonický tvar, `KontrolaDefinicie` / `KontrolaSchem` (§2).
2. `kusy.ts`, generátor, `ceny.ts` (`cenaPodlaVolby`, `prepisPodlaPolozky`, `klucPrepisu`), `nazov.ts`, `volby.ts`
   (`novyVyskyt`, `pridajZoStartu`, výskyt štartu), `praca.ts` (§3, §4.6).
3. Akcie §4.2, kódy miestností §4.3, `overDefiniciu` §2.4.
4. Definícia 03 ako dáta, seed, značka `wc`, 3 položky s príkladom (§7).

Testy, ktoré fázu uzavrú: §3.6; `akcie.test.ts` (pridaj / uber kus, posledný kus vypne dlaždicu, návrh, zlúčenie
zaniknutých, `pridajKusy`, rýchly štart iba pridáva); `volby.test.ts` (miesto, ďalší výskyt, výskyt štartu); zod
round-trip; `definicia.test.ts` (pravidlá §2.4); `miestnosti.test.ts` (kód sa neopakuje); DB: `konfigurator.db.test.ts`
(seed dvakrát = rovnaký stav, 3 položky, 3 príklady, `wc` v šablóne, `overDefiniciu` prejde, súčty vzoru bez zmeny),
úprava `naplnenie.db.test.ts` (tvar `VysledokDefinicii`). `typecheck`, `lint`, `test` zelené.

### 9.2 Fáza B – súbežne (každý vlastní svoje súbory)

| Balík | Vlastní | Obsah | Testy | Veľkosť |
|---|---|---|---|---|
| **B1 Skladanie 03** | `components/modul/dynamicky/**` (nové `DlazdicaVeci`, `KdeAKolko`, `EditorVeci`), `lib/konfigurator/dynamicky/pohlad.ts`, `components/modul/dynamicky/KontextDynamicky.tsx` (`ine`), `components/ui/Icon.tsx` (11 ikon), `components/miestnosti/useMiestnostiZakazky.ts` (oznam), návrat z Výmer do veci (`lib/moduly.ts` `vymeryZKonfiguratora`, `lib/pohlady/vymery.ts` `navratZAdresy`, `components/vymery/VymeryZakazky.tsx`) | celé §5 | jednotkové `pohlad` (`kdeAKolko`, `cenaZaKus`, `navrhVyskytu`, „Ešte sa hodí“ s `cip`, `odporucaniaKroku` so `zKonfiguratora`), RTL prvkov; `e2e/k14-skladanie-zdravotechnika.spec.ts` | **L** (~1 200 r.) |
| **B2 Správa** | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, `lib/data/sprava/definicie.ts` | celé §6 vrátane `riadkyVariantu` a „Uložiť do Správy“ | `formular`/`upravy`/`texty`/`nahlad`; DB: cena a vlastná voľba nad `cenaPodlaVolby`, copy-on-write; `e2e/k14-sprava-zdravotechnika.spec.ts` | **M** (~800 r.) |
| **B3 Integrácie** | `lib/agent/{prikaz,zo-zakazky,texty}.ts`, `components/agent/AgentKontext.tsx`, `lib/konfigurator/dynamicky/prace.ts`, `lib/ai/{prace,kontext}.ts` (vrátane `dalsiKod`), presun `e2e/k4-vymery.spec.ts` | §8 | jednotkové (rozpoznanie „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“, `pridajPrace` s vecami, `popisVyskytu`, `vyskytStartu` z rozmiestnenia, text AI – zlatý reťazec 01 bez zmeny); DB: AI návrh s vecami prijatý strážcom | **M** (~600 r.) |

Pravidlá súbežnosti: `akcie.ts` mení iba A (B1 a B3 iba volajú); `pohlad.ts` iba B1; `components/ui` iba B1 (ikony).
**`e2e/k4-vymery.spec.ts`** (test „prázdna zákazka: polia potrebných bežných výmer“) dnes používa `zdravotechnika`
ako konfigurátor bez definície (dočasná položka s väzbou `malba_biela`) – po seede 03 prestane platiť; B3 ho presunie
na `elektroinstalacia` (bez definície). Ostatné E2E so `zdravotechnika` (`k4-ram`, `k4-krok1`) iba navigujú – overí C;
`lib/ai/moduly.db.test.ts` (počet kontroly `zdravotechnika: 0`) by sa meniť nemal (vzor nemá voľby) – **neoverené**.
Medzi A a C sa nenasadzuje (03 by ukázal veci starým editorom výskytu).

### 9.3 Fáza C – záverečný agent · **M**

1. E2E `e2e/k14-zdravotechnika.spec.ts` (port 3320 – 3329) podľa skriptu overenia ukážky: prázdna zákazka so 7
   miestnosťami zo šablóny → „Kompletná zdravotechnika bytu“ (28 položiek, 3 008,17 €) → Vrátiť → WC (WC · 1, 141,57 €)
   → Kúpeľňa (2 ks) → ubrať → Umývadlo Podomietková (111,10 €) a späť → ďalšie umývadlo → vypnúť riadok → prepísať cenu
   („upravené“, „Uložiť do Správy“ ako Admin) → Rozvody „podľa pripojení“ (N sedí, po pridaní drezu +1) → Radiátor:
   návrh, „Zložiť a vrátiť“ (4 × 93,50), „Dodá klient“, vlastný radiátor → odporúčanie v Kúrení (v 01 stierkovanie
   a maľba) → Doprava → „Upraviť miestnosti“ (krok 2): pridať „Kúpeľňa 2“, Detská izba bez okna, odobrať miestnosť
   s kusmi → „Späť do konfigurátora“ do tej istej veci (Kúpeľňa 2 v čipoch, návrh 3, kusy pod „Inde“, suma rovnaká) →
   v kroku 2 „Vrátiť“ z oznamu (kusy späť do miestnosti) → Ctrl Z → bez ceny (skok) → Ponuka (PDF, XLSX,
   upozornenie „príklad“) → agent „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“ → uložiť ako skript a pustiť
   v zákazke s inými miestnosťami. Čitateľ.
2. Celá sada E2E pri `desk-1440`, `lap-1024`, `mobil-390`; axe skriptami z kola k5 (03 prázdny, s vecami, editor veci,
   Správa – vec), 1440 a 390 svetlý aj tmavý, 1024 svetlý.
3. Prechod očami vedľa snímok ukážky 01 – 12.
4. Dokumentácia: `docs/ODCHYLKY.md` (kolo k14), `docs/moduly/navod.md`, `navod-sprava.md`, `docs/sprava-rozhranie.md`,
   `docs/AGENT.md` §13, `docs/PRAVIDLA-VYVOJA.md` (riadok o 03), tento dokument §11 (odchýlky pri stavbe).

### 9.4 Čo zjednodušiť alebo odložiť, ak stavba narastie

| Zjednodušenie | Čo sa ušetrí | Čo sa stratí |
|---|---|---|
| vlastná položka veci bez `vyskyt` (dnešná `VlastnaPraca` na konci kroku) | `VlastnaDlazdica.vyskyt`, `kusyVeci`, vetva generátora (~120 r.) | položka sa neráta × kusy veci a nepatrí výskytu |
| „Uložiť do Správy“ pri vlastnej položke veci odložiť | nová vetva servera (S) | Admin ju pridá v Správe ručne |
| `cip` odložiť (dve súčasti = dva čipy) | zoskupenie v `EsteSaHodi` a Správe | Práčka má v „Ešte sa hodí“ dva čipy namiesto jedného |
| prepis ceny pri veci (a) namiesto `prepisPodlaPolozky` (b) | voľba definície, kľúč `k-…`, vetva servera (~150 r. + testy) | tú istú cenu treba prepísať pri každej veci; ukážka sa správa inak (UKS bod 2) |
| „od X € za kus“ podľa predvolených volieb (bez kombinácií) | `cenaZaKus` s kombináciami | Umývadlo „od 103,84 €“ namiesto „od 61,60 €“, Radiátor 352,88 namiesto 93,50 |
| odporúčanie z iného konfigurátora odložiť | `zKonfiguratora`, `ine`, Správa výberu konfigurátora (~250 r.) | rada „radiátory sa pri maľovaní zložia“ |
| počet a miestnosť v pravidle „pridaj …“ odložiť (iba zapnutie ako klik) | parsovanie v `prikaz.ts` | „pridaj 4 radiátory“ zapne 1 radiátor; zvyšok cez AI |
| oznam s počtom kusov pri odobratí miestnosti | `kusyVMiestnosti` | oznam iba „Odobratá miestnosť: …“ (kusy sa aj tak nestratia) |

---

## 10. Rozpory a otvorené otázky

| # | Rozhodnutie | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R2 zaniknutá miestnosť v zosúladení | „Vrátiť“ z oznamu miestnosti je nová operácia `miestnost.pridaj`, nie Späť – kusy presunuté v zosúladení by ostali pod „Inde“ | generátor ráta neznámy kód pod „Inde“, zlúčenie pri ďalšej úprave výskytu (§4.3) | §4.3 |
| 2 | R2 (skryté) | kód novej miestnosti je prvý voľný `m<i>` – po odobratí sa opakuje (3 miesta v kóde) | kódy z volieb sa neopakujú (`kodyVoVolbach`); opraví aj tichú nepresnosť 01 | §4.3 bod 2 |
| 3 | R2 značka `wc` | WC má `['mokra','izba']`, nedá sa nájsť značkou; zákazky (aj vzor) `wc` mať nebudú | jednorazovo pridať `wc` šablóne „WC“; zákazky nemeniť (záloha `kupelna`) | WC vo vzore a starých zákazkách ide do Kúpeľne |
| 4 | R3 `ak: PodmienkaVyskytu` | `Sucast.ak` je v 02 podmienka nad prácou zdroja (`PodmienkaPrace`) a mimo skupiny je zakázaná | nové `Sucast.podmienka` nad vlastným výskytom (zvyk `Parameter.podmienka`) | §2.2 |
| 5 | R3 počet na kus | `hlavne` nemá parameter | `hlavne.krat` (voliteľné) namiesto nového pravidla | §2.2 |
| 6 | R3 voľba mení položku súčasti | `klucCenyRiadku` dáva variantný kľúč iba pri spotrebe; `riadkyVariantu` (server „Uložiť do Správy“) tiež | `cenaPodlaVolby` pre dlaždicu bez hlavného riadku v oboch | §3.2 krok 7, §6 bod 10 |
| 7 | R3 / R4 hlavný riadok | „Z čoho sa to skladá“ má prepínač pri každom riadku; Rozvody nemajú hlavný riadok; dnes ho vynechá iba `zPrace` | `Dlazdica.bezHlavnehoRiadku` | §2.2 |
| 8 | R3 jeden čip = dva riadky | `EsteSaHodi` robí čip za súčasť | `Sucast.cip` | §2.2 |
| 9 | R3 vlastná položka × kusy | `VlastnaDlazdica.skupina` (02) je za dlaždicu a má vlastný počet | `VlastnaDlazdica.vyskyt` + `kusyVeci` | §2.2 (zjednodušenie §9.4) |
| 10 | R4 | – | súčasť s pravidlom `kusyDlazdic` + `Dlazdica.znacky` (nie `odvodene` – to určuje hlavné množstvo a nevie prepnúť položku) | §2.5 bod 4 |
| 11 | R5 `VstupGenerovania.zdroje` | `zdroje` = závislosť (zosúladenie, strážca, AI ich vyradí z `dynamicke`) | iba `ZakladPohladu.ine` a `Odporucanie.zKonfiguratora`, nie leaf v `PodmienkaStavu` | §4.5 |
| 12 | R6 „iba pridávajú“ | `konfigZRychlehoStartu` nahradí všetky dlaždice (01 / 02), skript už zlučuje | jedno `pridajZoStartu` pre UI, skript aj odporúčanie; štarty ostávajú iba v prázdnom module (ako ukážka) | §4.2 |
| 13 | R7 príklad „ako pri 01 / 02“ | 01 nákup na centy, 02 na desaťcenty – pri 10 % ani jedno nedá 145,00 / 95,00 | 4 desatinné miesta (§7.1 bod 5) | pole ukáže presne ceny zo zadania |
| 14 | R8 / UKS bod 7 „Upraviť miestnosti = prechod do Výmer a späť“ | pás 01 má **rozbaľovací editor kroku 2** priamo v konfigurátore (rozhodnutie celku k7); návrat z kroku 2 do konfigurátora existuje (`?z=<kód>`, položka / zostava), výskyt v ňom nie je | stavia sa podľa R8 (malé: `vyskyt` v návrate); rozlíšenie podľa dát – pás s plochami (01) editor, pás bez plôch (03) odkaz. Moja rada: aj 03 by mohol mať editor v páse (nulový kód, rovnaký produkt ako 01) | prechod do Výmer s návratom do veci |
| 15 | R8 Doprava „0 € v rozpočte“ | generátor nevyrába riadok s množstvom 0 | veta v dlaždici, v rozpočte nič | odchýlka v ODCHYLKY |
| 16 | predmet riadku (zadanie mlčí) | rozpočet naživo a PDF ukazujú `predmet`; ukážka ľudské názvy | názov položky cenníka + miestnosti (01 / 02, doterajšie ponuky) | §5 |
| 17 | R11 AI | `navrhni_prace` hlási „bez ceny“ podľa hlavného riadku | podľa riadkov výskytu (engine) | §8 |
| 18 | R11 „pridaj 4 radiátory“ | pravidlo dnes iba zapína, počet ani miestnosť nepozná | počet + „do <miestnosť>“; počet bez miestnosti = návrh pri zhode počtu, inak predvolené miesto | §8 |
| 19 | R12 súvislosti | pre `zdravotechnika` nie je pravidlo; dlaždicu bez hlavného riadku by k12 neponúkol | bez zmeny | §8 |
| 20 | testy | `e2e/k4-vymery.spec.ts` berie 03 ako konfigurátor bez definície | presun na `elektroinstalacia` (B3) | §9.2 |
| 21 | ukážka | pridaná vlastná voľba pred „Dodá klient“, hľadanie WC podľa názvu, ✕ pri jedinom riadku odoberie vec, MJ „kpl“ | poradie `volbyParametra`, značky (§7.4), ✕ a MJ podľa 01 / 02 a cenníka (UKS body 6, 10, 11) | odchýlky v ODCHYLKY |
| 22 | UKS bod 2 prepis ceny | engine viaže prepis na dlaždicu / súčasť; ukážka na položku cenníka v zákazke | voľba definície `prepisPodlaPolozky` (b), 01 / 02 bez nej (§4.6) | prepis platí pre položku v celom 03 |

### 10.1 Rozhodnutia koordinátora (26. 11. 2026) – majú prednosť pred tabuľkou

Všetky odporúčania v tabuľke platia, s týmito spresneniami:

- **Bod 14 – „Upraviť miestnosti“:** 03 dostane **ten istý rozbaľovací editor miestností v páse ako 01** (žiadny
  prechod do kroku Výmery, žiadny nový návrat do veci – riadok o `lib/moduly.ts`, `lib/pohlady/vymery.ts`
  a `components/vymery/VymeryZakazky.tsx` v §4.7 a v balíku B1 sa **nestavia**). Pás pri definícii bez plôch ukáže
  štítky miestností s ikonou okna a súhrn „N miestností · M s oknom“; rozbalený editor je komponent 01 bez zmeny
  správania. Dôvod: rovnaký produkt ako 01, ukážka má úpravu miestností tiež na mieste, menej kódu.
- **Bod 13 – ceny „príklad“ 03:** nákup na 4 desatinné miesta (predaj presne 145,00 / 95,00 / 38,50 €). Ceny 01 a 02
  sa nemenia.
- **Bod 15 – Doprava bez kilometrov:** veta v dlaždici, v rozpočte naživo riadok nevznikne (odchýlka od ukážky do
  `docs/ODCHYLKY.md`).
- **Bod 16 – predmet riadku:** názov položky cenníka + miestnosti, ako 01 / 02. Ľudský názov ostáva v editore.
- **Bod 22 – prepis ceny:** možnosť (b), `prepisPodlaPolozky` zapnuté iba v definícii 03.
- **Text pre AI:** skrátený variant bloku 03 (~1 000 tokenov); zlatý reťazec bloku 01 sa nemení.
- **Rozsah:** vopred sa neodkladá nič z §9.4. Ak fáza A narastie nad odhad, odkladá sa v tomto poradí a napíše sa to
  do správy: „Uložiť do Správy“ pri vlastnej položke veci → oznam s počtom kusov pri odobratí miestnosti.
- **Nasadenie (pre záverečnú správu):** naplnenie pri nasadení pridá do cenníka 3 položky s cenou „príklad“
  a šablóne miestnosti „WC“ značku `wc`; nič iné v nastaveniach firmy sa nemení.

**Neoverené:** presné texty `katalog_polozka.sekcia` a názvov položiek 03 v ostrej DB (typografická úvodzovka „1/2”“,
koncové medzery); `nastavenie_modulu.predvolena_prirazka` pre `zdravotechnika` = 0,1 (podľa vzoru a Excelu); či
niektorý E2E počíta s opakovaným kódom miestnosti (`m7`); veľkosť bloku `<konfiguratory_prac>` pre 01 (porovnanie
odhadu §8); či `PoleCisla` ukáže prázdne pole pri predvolenom 0 (Doprava); výkon `cenaZaKus` s kombináciami volieb na
slabom zariadení; počet kontroly v `lib/ai/moduly.db.test.ts` po seede 03; či `poziadajModul(kod, { druh: 'vyskyt' })`
po návrate z kroku 2 rozbalí výskyt aj v inom než otvorenom kroku (žiadosť existuje pre skoky, s Výmerami nevyskúšaná);
snímky ukážky 07 – 10 a 12 som nevidel (videl som 01 – 06 a 11; ostatné podľa kódu ukážky a UKS).

---

## 11. Odchýlky pri stavbe

Stav 26. 11. 2026 (vetva `k14`). Kde sa stavba od textu §2 – §8 odchýlila a prečo – po fázach.

### Fáza A – jadro (bez obrazovky)

1. **Kľúč prepisu – spoločná funkcia.** Namiesto `klucPrepisu(def, dl, …)` sú v `ceny.ts` dve: `klucPrepisu(def,
   zaklad, katalog, vlastna)` (dnešný kľúč → `k-<uuid>` pri `prepisPodlaPolozky` a položke cenníka; vlastná voľba
   a vlastná dlaždica vždy svoj kľúč) a `cenaSucasti(def, dl, s, hodnoty)` (položka, kľúč a „vaša cena“ súčasti –
   generátor, pohľad aj Správa). `cenaVyskytu` dostal 5. parameter `prepisPodlaPolozky`. Vlastný formát s pásmom
   (01) ostáva pri kľúči voľby aj pri zapnutej voľbe definície.
2. **`RE_KLUC_PREPISU`** – tvar `k-<uuid>` prechádzal aj doterajším regulárnym výrazom (ako id dlaždice); pridaný je
   výslovne a exportovaný (`RE_KLUC_PREPISU`, `RE_KLUC_POLOZKY` z `lib/operacie`). Id dlaždice v tomto tvare zakáže
   `overDefiniciu`.
3. **Kusy v schéme** – `^\d{1,4}$` (miestnosť ≥ 1, „Inde“ ≥ 0, ≤ 9 999); nekanonické „02“ prejde a operácia ho ustáli
   (ako ostatné čísla volieb). Najviac 200 miestností v rozmiestnení.
4. **Názov riadku „Radiátor“ (súčasť `teleso`)** nie je pevný text položky, ale `[„Radiátor “ ak voľba ≠ d21,
   parameter `typ`, miestnosti]`, voľba d21 má `nazovVRiadku` = názov položky. Doskový typ 21 tak má v ponuke názov
   položky cenníka (§10.1 bod 16), vlastný radiátor svoj názov („Radiátor Korado 22 – Obývačka“), nie názov telesa 21.
5. **Text „Inde“** má pri viac kusoch počet ako miestnosti („WC, Inde 2×“); pri viac ako 3 menách „Obývačka,
   Kuchyňa a 5 ďalších, Inde“.
6. **Rozpis kusov** (`VysledokVyskytu.miestnosti`) má `chybaRozmer: false` (kusy nezávisia od rozmeru miestnosti);
   pravidlo `pocetMiestnosti` ráta miestnosti s kusmi.
7. **`zDlazdic.dlazdice`** = všetky dlaždice definície so značkou v poradí definície aj s počtom 0 (veta „Zatiaľ 0
   pripojení – rátajú sa: WC závesné, Umývadlo …“); skrytá dlaždica iba s kusmi.
8. **Vlastná položka veci** – `dlazdicaVlastnejPrace` mapuje `kusyVeci` na zdroj `kusyVMiestnostiach` a generátor jej
   dá rozmiestnenie výskytu `VlastnaDlazdica.vyskyt` (názov „Zrkadlo – Kúpeľňa 2×“). Príprava týchto položiek čaká,
   kým sú pripravené všetky výskyty (výskyt veci môže byť v neskoršom kroku), riadok ide na miesto položky v poradí.
   `vyskyt` s iným zdrojom iba podmieňuje (riadok iba pri aktívnom výskyte). `existujuce` v `generujModul` = aktívne
   dlaždice definície (nie vlastné). „Uložiť do Správy“ vlastnej položky veci zatiaľ uloží kusovú dlaždicu (B2).
9. **`pridajZoStartu`** vracia `{ konfig, pridane: { dlazdica, vyskyty }[], preskocene: { dlazdica, dovod:
   'zapnuta' | 'bezPrace' }[] }` – skript (`lib/agent/spustenie.ts`) z neho skladá svoje dôvody s rovnakým poradím
   a bez duplicít ako doteraz. `akcie.rychlyStart` ho volá tiež: rozhranie ponúka štarty iba v module bez výskytu,
   riadky sú rovnaké ako pri nahradení; vypnuté dlaždice mimo štartu si nechajú zapamätané výskyty.
10. **Akcie nad kusmi** berú ako prvý argument kontext `{ definicia, miestnosti }` (`KontextKusov`, stačí `akcia`
    rozhrania) – potrebujú zdroj dlaždice a miestnosti na zlúčenie zaniknutých: `pridajKus(k, konfig, id, vyskyt,
    kod | null)`, `uberKus(…) → { konfig, odobrate }`, `rozmiestniPodlaNavrhu(k, konfig, id, vyskyt)`.
11. **Návrh** – `rozmiestniPodlaNavrhu` pridá v miestnosti počet z rozdelenia návrhu (`rozdelenieNavrhu`: miestnosti
    s oknom 1, okná počet okien, dvere počet dverí, miestnosti so značkou 1) iba do miestností bez kusu v žiadnom
    výskyte (`zvysokNavrhu` – prázdny = „hotovo“). `pridajKusy` s `miestnosti: 'navrh'` pridá celé rozdelenie × kusy
    (príkaz „pridaj …“ iba pridáva, aj tam, kde už kus je).
12. **`pridajKusy`** – vypnutá vec so zapamätaným výskytom dostane nový výskyt (zapamätaný sa nahradí, jedno Vrátiť);
    zhoda volieb sa porovnáva aj s predvolenou hodnotou parametra; chyby sú dôvody (`neznamaDlazdica`, `nieJeVec`,
    `zlyPocet`, `neznamaMiestnost`, `bezNavrhu`, `inaVolba`), vety a `ChybaPrace` skladá volajúci (B3).
13. **Kódy miestností (§4.3 bod 2)** – `EditorMiestnosti` si kódy vo voľbách prečíta z obchodu v čase kliku
    (`useObchodAkJe` + `kodyVoVolbach`), takže pás 01 / 03 ani krok 2 nemenia volanie; agent: `pridanieMiestnosti(…,
    pouzite)` a jeden riadok v `components/agent/AgentKontext.tsx`; AI: `obsadene` v `navrhni_miestnosti`
    (`lib/ai/prace.ts`). `kodyVoVolbach` berie aj `Vyskyt.miestnosti` (01) – opravuje tichú nepresnosť 01 (výskyt 01
    sa už nepridá do novej miestnosti s opakovaným kódom).
14. **Seed 03** – sekcia kroku = najčastejšia sekcia jeho riadkov (§7.1 bod 4; §7.2 „sekcia prvej položky“ dá pri
    dátach vzoru to isté); dlaždice s hlavným riadkom (Presun meračov, Pomocný materiál, Doprava) majú sekciu svojej
    položky. Definícia odkazuje na **všetkých 27** položiek cenníka 03 + 3 nové (nie 24 + 3). Cena „príklad“ iba
    položkám z `nova(…)` bez záznamu ceny (aj keď už podľa názvu v cenníku sú). Odporúčanie z iného konfigurátora, ktoré
    pri naplnení neprejde `overDefiniciu` (01 nie je aktívna alebo Admin zmenil dlaždice), sa vynechá s hlásením
    (`vynechaneOdporucania`) – nasadenie nespadne. Nová inštalácia dostane `wc` šablóne WC už zo `ZNACKY_MIESTNOSTI`
    (`znackaWc: false`), existujúca ju dostane pri prvom naplnení 03. `VysledokDefinicii.zdravotechnika` = definícia,
    nové položky, ceny príklad, doplnené MJ, chýbajúce položky, `znackaWc`, vynechané odporúčania.
15. **Mimo územia fázy A, iba aby sa dal typ zostaviť** (B2 / B3 dorobia, správanie 01 / 02 bez zmeny):
    `SucastiDlazdice.novePravidlo('kusyDlazdic')`, `ZakladDlazdice.novyZdroj('kusyVMiestnostiach')`,
    `lib/sprava/definicia/texty.ts` (`textZdroja`, `textPravidla` – najkratšie texty), `lib/ai/kontext.ts`
    (`MNOZSTVO_DLAZDICE.kusyVMiestnostiach`), `lib/data/sprava/definicie.ts` (vlastná práca `kusyVeci` → kusová
    dlaždica). `lib/konfigurator/dynamicky/pohlad.ts` zmenu nepotreboval.
16. **Nestavané vo fáze A (podľa §9.1 a §10.1):** `ZakladPohladu.ine` a funkcie pohľadu (B1 – jadro dáva
    `zdrojeGenerovania(r, definicie, def, modulyOdporucani(def))`), oznam s počtom kusov pri odobratí miestnosti (B1 –
    jadro dáva `kusyVMiestnosti(r, kod)`), návrat z Výmer do veci (§10.1 bod 14 – nestavia sa).
17. **Výstup 01 a 02** stráži `lib/kalkulacia/konfigurator/snimka-0102.test.ts`: SHA-256 výstupu generátora,
    rýchlych štartov, odhadov, nových výskytov a 40 náhodných volieb 01 → 02 nad rovnakými vstupmi ako pôvodný kód
    (odtlačky vyrobené nad `k14` pred zmenou) – zhodné.
18. **E2E po fáze A** (`desk-1440`, výber zo zadania fázy: k4-krok1, k4-vymery, k7-*, k10-agent-panel,
    k11-agent-prace, k12-suvislosti-prace, k13-*): 93 prešlo, 3 preskočené, 1 zlyhal – `e2e/k4-vymery.spec.ts:72`
    („prázdna zákazka: polia potrebných bežných výmer“) podľa §9.2: berie `zdravotechnika` ako konfigurátor bez definície,
    po naplnení 03 výmery nepotrebuje (polia 1 namiesto 4). Presun na `elektroinstalacia` urobí B3. Dočasný dymový test
    (zmazaný): 03 sa otvorí dnešným editorom výskytu, Kompletná zdravotechnika = 28 položiek · 3 008,17 €, vypnutie
    veci a Ctrl Z, prechod krokmi – bez chyby v konzole.

### Fáza B1 – obrazovka v zákazke (§5)

1. **Súčasť Rozvodov `pripojenia` má `mj: 'ks'`** (zmena dát fázy A) – položka cenníka je v ks; bez toho rozpočet písal
   „3 sety × 145,00 €“. Sumy sa nemenia.
2. **Spoločné prvky 01 / 02 iba s voliteľnými propmi** (`RiadokMaterialu` – rozloženie „montaz“, veta vypnutého riadku,
   čip, parameter ceny pre „Uložiť do Správy“; `PoleCeny` v riadku; `ParameterVolby` – poznámka pod; `EsteSaHodi`,
   `VlastnaPraca`, `VlastnaVolba`, `Odporucania`, `PasMiestnosti`, `KontextDynamicky` – `ZakladPohladu.ine`); 01 a 02 sa
   nemenia.
3. Riadok montáže je v jednom riadku od 640 px šírky zoznamu (1 440), pri 1 280, 1 024 a 390 dvojriadkový.
4. Rýchly štart skočí na prvý krok (Rozvody) ako 01 / 02; oznam s Vrátiť je v spodnej lište; tlačidlo odporúčania je
   vedľajšie („Zložiť a vrátiť · 374,00 €“); hlavičky Presunu meračov a Dopravy v štýle 01 („55,00 € / ks“, „0,44 € /
   km“); „od … za kus“ aj pri veciach bez volieb; odobratie veci cez hlavičku s oznamom; placeholder vlastného radiátora
   „napr. iný typ a rozmer“.
5. Vlastná položka na konci kroku 03 má pole Množstvo (definícia bez plôch – ako materiál 02), nie „odkiaľ množstvo“;
   oznam „Pridaná položka“. Zákazka bez miestností: „Zákazka nemá miestnosti – ťuknutím na „Inde“ pridáte jeden kus.“
6. Nepostavené (§10.1): tichý pás „Ukážka…“ a hárok so simuláciou miestností.

### Fáza B2 – Správa (§6)

1. **Mení editor 01 a 02 iba možnosťami výberu:** „Kusy po miestnostiach“ v zdroji množstva a „Miestnosti s oknom“
   v návrhu sa ponúkajú pri každej definícii; ostatné polia vecí iba podľa tvaru (`maVeci`, `jeVec`) – test overuje, že
   01 a 02 ich nemajú. Vymazanie návrhu pri zmene zdroja platí aj v 01. Podnadpis rýchleho štartu je pre všetky
   definície „pridá … ponúka sa, kým v konfigurátore nič nie je“.
2. `DataDefinicieSpravy.ine` = všetky ostatné aktívne definície; editor overuje definíciu s nimi rovnako ako server.
3. Veta pravidla „iba keď Batéria je Stojanková“; prepínač „Stačí jedna / Všetky“ iba v podmienke nad iným
   konfigurátorom; cena súčasti veci nemá pásma ani „pri ostatných voľbách“, kým nie sú vyplnené.
4. Výber „Práca“ v 02 neponúka veci 03 bez hlavného riadku (dlaždice 03 s hlavným riadkom áno); box „bez definície“
   menuje aj 03.
5. Server „Uložiť do Správy“ pri vlastnej položke veci berie vec z jej výskytu (`VlastnaDlazdica.vyskyt`), `vstup.krok`
   ignoruje; vlastná položka veci = nová súčasť veci (vypnutá, čip s jej názvom), s cenou nová položka cenníka.

### Fáza B3 – integrácie (§8)

1. Návrh „do každej miestnosti s oknom“ v `navrhni_prace` ako `["navrh"]`, nie nový enum – schéma aj popis nástroja
   ostali bajtovo rovnaké (cache 01).
2. Blok 03 v texte pre AI je kratší (2 356 znakov ≈ 0,7 – 0,85 tis. tokenov): zapnuté súčasti sa neuvádzajú (vyplývajú
   z volieb), iba doplnky; neznámu súčasť nástroj odmietne so zoznamom všetkých súčastí.
3. „Bez ceny“ podľa riadkov iba pri dlaždici bez hlavného riadku (01 bez zmeny); vypnutá vec so zapamätaným výskytom
   dostane kusy jadrom `pridajKusy` (zapamätaný výskyt sa nahradí, Vrátiť ho vráti); počet bez miestnosti sa porovná so
   súčtom kusov návrhu; poradie výskytov v skripte = kanonický tvar volieb (ako 01).
4. Háčik `ObsluhaDlazdic.uprav` (v súbore B1 `SkladanieDynamicke.tsx`) – zmena volieb ako klik a ukázanie výskytu
   v jeho kroku; po zlúčení s B1 funguje aj s novým editorom veci (overené E2E vo fáze C).
5. Nad rámec: prípad evaluácie `prace-veci` (iba mock) a oprava starej chyby `kontrolyTextu` (suchý beh evaluácií padal
   od kola k11); `e2e/k4-vymery.spec.ts:72` presunutý na `elektroinstalacia`.

### Fáza C – spojenie a záverečná kontrola

1. **Vec bez miesta:** `pridajZoStartu` hlási vec, ktorú štart nemá kam dať, dôvodom `bezMiesta` s miestom (`MiestoVeci`:
   s oknom / s dverami / vhodná; `TEXT_MIESTA_VECI`). Rýchle štarty v zákazke rátajú tým istým `pridajZoStartu` ako klik
   (predtým `konfigZRychlehoStartu` – výsledok pri prázdnom module rovnaký): štart bez výsledku je stíšená karta bez
   kliku s vetou „Najprv pridajte miestnosť s oknom.“, štart, z ktorého vec vypadne, má pod sumou „Radiátor sa nepridá –
   zákazka nemá miestnosť s oknom“. 01 / 02 bez zmeny (vec nemajú).
2. **Skript v zákazke bez miestností:** „Veci sú pod „Inde“, kým zákazka nemá miestnosti – potom ich v konfigurátore
   presuniete.“ a „Nepridané: Radiátor – zákazka nemá miestnosť s oknom.“; veta o prácach („dostanú množstvo, keď vo
   Výmerach doplníte miestnosti“) ostáva iba pri definícii bez vecí alebo s plochami (01, 02 bez zmeny).
3. **Agent:** príklad pod poľom v definícii s vecami „pridaj 4× radiátor“ (vec s návrhom, počet = kusy návrhu v zákazke –
   `DlazdicaPrikazu.vec.kusyNavrhu`; množné číslo sa nehádá), bez miestností „pridaj wc závesné“; príklad musí pravidlom
   prejsť ako vec s tým počtom. „(spolu N ks)“ = kusy veci cez všetky výskyty. „Uložiť zákazku ako skript“: ručné
   rozmiestnenie pri veci jej rečou (`Nezahrnute.upravyVeci`).
4. **„Uložiť do Správy“ pri vlastnej položke veci** v rozhraní (riadok vlastnej položky v editore veci; dialóg „Položka …
   pribudne v Správe pri tejto veci – ďalšie zákazky ju ponúknu v „Ešte sa hodí“.“). Ďalšie uloženie do tej istej ešte
   nepoužitej revízie ju zmení na mieste (copy-on-write iba pri revízii, ktorú používa zákazka).
5. **Správa:** karta veci „od 141,57 € za kus · 5 riadkov“ (`cenaZaKus` nad definíciou s jednou dlaždicou); karta
   „Vlastná položka“ v definícii bez plôch (02, 03) „Názov, jednotka, množstvo a cena“ (`ratanieZPloch`); nápoveda „Počet
   na kus“ na šírku formulára; náhľad rýchleho štartu a odporúčania pri veciach ráta aj miestnosti šablóny bez rozmerov
   (`miestnostiNahladu(sablona, def)`).
6. **Texty a dáta:** chyba prázdneho názvu pri veci a v definícii s vecami „Doplňte názov položky.“; ikona Rozvodov
   `rozvody` z ukážky (`rura` 01 a 02 sa nemení); riadok Rozvodov „Pripojenia“ (predmet riadku sa nemení – `nazovRiadku`
   je položka cenníka).
7. **E2E švov** `e2e/k14-zdravotechnika.spec.ts` – čo specy balíkov nevideli spojené (Uložiť do Správy zo zákazky, agent
   na obrazovke veci, štarty bez miestností, „Vrátiť“ z oznamu miestnosti, kód miestnosti, bez ceny so skokom, vzorová
   zákazka, klávesnica, súbeh, odoslaná verzia). Upravené očakávanie: `e2e/k14-sprava-zdravotechnika.spec.ts` – karta WC
   „od 141,57 € za kus · 5 riadkov“ (predtým „Kusy po miestnostiach · 5 riadkov“ – zmena textu karty v bode 5).

## 12. Kolo k25 – radiátor z výkonu a kúrenie

Pripomienky zadávateľa z 1. 12. 2026 (`docs/KOLO-K25.md` R7). Nové voliteľné polia (bez nich bajtovo rovnaký výstup):

- **„Potrebný výkon na m³“** (`DefiniciaKonfiguratora.vykonNaM3` – predvolené 40 W/m³, návrhy novostavba 25 · zateplený
  35 · nezateplený 45) – v zákazke box pri kroku s pásmami výkonu, hodnotu pre celý konfigurátor zmení číslo alebo čip
  (`KonfigModulu.vykonNaM3`, operácia `konfig.nastav`, Vrátiť); hodnota z definície je predvolená v poli, nie predoznačená
  voľba;
- **pásma objemu a výkonu** (`VolbaPodlaPlochy.velicina: 'objem' | 'vykon'`) – výkon = podlaha × výška × W na m³; veta pri
  radiátore „Obývačka 52 m³ × 40 W = 2 080 W → Doskový typ 22, 600 × 1400.“; zmena W na m³ typ už pridaného radiátora
  nemení – veta ponúkne „Zmeniť na …“ (ako plocha pri klimatizácii k17). Výber konkrétneho radiátora z cenníka podľa W
  kolo nerobí.

**Obsah 03 po doplnení k25:** radiátor – pásma výkonu na type (doskový typ 22 600 × 600 / 1000 / 1400 / 1800 / 2000
do 1 000 / 1 700 / 2 400 / 3 100 W / nad), typ 21 ostáva voľbou; ventil rohový / priamy / termostatický (ručný ventil
bez hlavice), spodné pripojenie s H-šrúbením; dlaždice úprava stupačky, merače tepla, spustenie a napustenie, záložný
zdroj; nový krok **Podlahové kúrenie** (rúra AL-PEX 16 / 20 / 26 – 6,7 m na m² + 10 %, systémová doska, okrajová páska
z obvodu, termostat a 2 lisovania na miestnosť, rozdeľovač) so súvislosťou na elektrický prívod v 04; 73 tvaroviek HT a KG
bez ceny (katalóg – rozpočtár ich pridá vlastnou položkou). **„Kompletná zdravotechnika“ v novej zákazke dáva radiátory
typ 22 podľa výkonu – iná suma ako doteraz.**
