# Dynamický konfigurátor 02 „Stavba – materiál“ – návrh stavby (kolo k13)

Stav k 25. 11. 2026. Predloha správania a vzhľadu: schválená klikateľná ukážka
`…/podklady/k13/ukazka-02-stavba-material.html` a jej zadanie (tabuľka materiálu a výpočtov). Stavia sa na jadre
prvého dynamického konfigurátora (`docs/KONFIGURATOR-DYNAMICKY.md`, ďalej **návrh 01**). Rozhodnutia R1 – R10 zo
zadania kola sú záväzné; kde nesedia s kódom, je to v texte označené **[Rozpor]** a zhrnuté v §11.

Pri rozpore platí: tento dokument pre konfigurátor 02, návrh 01 pre všetko, čo 02 iba preberá, `docs/VZHLAD-B.md`
pre vzhľad. Kód som čítal vo vetve `k13` (= `main` 31c8bdf); nič som nespúšťal. Čo je označené **neoverené**, som
v kóde nedohľadal alebo by to treba vyskúšať.

Skratky:
- **zdroj** – zdrojový modul prác, dnes `stavba-praca` (01); **práca** – výskyt dlaždice 01 (napr. „Obklad stien –
  Kúpeľňa“);
- **skupina** – dlaždica 02 so zdrojom množstva `zPrace` (napr. „Materiál na obklad stien“) a jej jediný výskyt;
- **riadok materiálu** – súčasť skupiny (`Sucast`), z ktorej vzniká generovaný riadok `polozka`;
- **závislý modul** – modul s voľbami, ktorého definícia má aspoň jednu dlaždicu `zPrace` (dnes 02).

---

## 1. Zhrnutie

**Čo sa stavia**
- 02 je dynamický konfigurátor na tom istom jadre (R1): definícia v `konfigurator_definicia` (`modulKod =
  'stavba-material'`), voľby v `Modul.konfig`, riadky s `konfigKluc`, ten istý strážca, tie isté operácie, tá istá
  obrazovka `SkladanieDynamicke`. **Bez SQL migrácie** – všetko nové je v JSONB dokumentoch a v dátach seedu (§2.1).
- Nový zdroj množstva dlaždice `zPrace` (R2) a nové pravidlo súčasti `spotreba` (R3): spotreba na jednotku základu
  meraného na prácach zdroja, násobky, „navyše“, rezerva skupiny, celé balenia; výpočet slovami vracia čistá funkcia.
- Generátor dostane stav zdroja (`VstupGenerovania.zdroje`, povinné pole). Zmena volieb, zapnutia zdroja alebo
  miestností v tej istej dávke prepočíta aj závislé moduly – jedna spoločná funkcia `doplnZavisle` a strážca, ktorý
  to vynúti (R4, §4).
- Obrazovka podľa ukážky z existujúcich komponentov + 6 nových malých (pás prác, skupina, riadok materiálu, výpočet
  slovami, „Ako sa to ráta“, „Ešte sa hodí“) (R6, §6); Správa rozšírená o „Materiál k práci“, formulár spotreby,
  varianty a rezervu – formuláre, žiadny JSON (R7, §7).
- Seed definície 02 (12 skupín + 8 dlaždíc Ostatného materiálu), 5 nových položiek cenníka, 7 merných jednotiek
  balení, ceny „príklad“ iba tam, kde položka cenu nemá (R5, §8).

**Čo sa nestavia:** hárok so simuláciou prác z ukážky (R6), nové schopnosti AI pre materiál (R9), prevod pôvodných
položiek 02 na voľby (R8), „Použiť novú podobu“ definície, zdroj hlbší než 1, počet stojok „na výšku“ z ukážky, prepis
vrstiev / strán v zákazke (iba v Správe).

**Najväčšie riziká**
1. **Závislosť na `modul.zapnuty` zdroja** (R2 „zdrojový konfigurátor zapnutý“) – zapnutie 01 menia aj krok 1, Ponuka,
   pravidlá agenta, skripty a AI. Riešenie: hák v obchode + výslovné volania na serveri + strážca, ktorý zabudnutú
   cestu odmietne (§4.3). Zjednodušenie v §10.4.
2. **Strážca a súbežnosť** – zmena 01 mení riadky 02, ktorých sa používateľ nedotkol; pri súbehu dvoch ľudí musí
   prísť „konflikt“, nie hláška „Riadok vzniká z voľby…“ (§5.3).
3. **Výstup 01 sa nesmie zmeniť** – každé rozšírenie jadra je aditívne a riadené novými poľami; zlaté sumy 01 musia
   ostať (§3.6).
4. **Ceny „príklad“** – 40 položiek materiálu dostane príklad; dnes ho pred odoslaním ponuky nič nepripomenie (§8.5).
5. **E2E a DB testy**, ktoré berú `stavba-material` ako „konfigurátor bez definície“ alebo rátajú výsledok
   `naplnSpravu` (§10.1).

---

## 2. Typy a schémy

### 2.1 Princíp a R1 (bez migrácie)

- Všetko nové je v dokumente definície (`konfigurator_definicia.dokument`) alebo vo voľbách (`modul.volby`) – oba sú
  JSONB validované zodom. `konfig_kluc` 02 má tvar `<uuid výskytu>:<id súčasti>` a prejde CHECK aj
  `polozka_konfig_kluc_uq` z migrácie 0013. Merné jednotky a položky cenníka sú riadky seedu. **Migrácia netreba.**
- Nové polia v zdieľaných typoch sú **voliteľné** (`?:`, zod `.optional()`) – rovnaký vzor ako `Dlazdica.skryta`.
  Uložené voľby a definícia 01 tak prejdú bez úpravy; `KontrolaDefinicie` a `KontrolaSchem` strážia zhodu ďalej.
- **Aditívnosť:** generátor sa pre dlaždicu bez `zPrace` a súčasť bez `spotreba` správa bajtovo rovnako ako dnes.

### 2.2 Typy (`lib/kalkulacia/konfigurator/typy.ts`)

```ts
// ── nové ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Podmienka nad jedným výskytom práce zdroja: jeho parametre (ako PodmienkaVyskytu) alebo zapnutá súčasť. */
export type PodmienkaPrace =
  | { parameter: Id; je: Id[] } | { parameter: Id; znacka: string } | { parameter: Id; zapnuty: boolean }
  | { sucast: Id; zapnuta: boolean }                       // stierkovanie má sieťku
  | { nie: PodmienkaPrace } | { vsetky: PodmienkaPrace[] } | { niektora: PodmienkaPrace[] }

/** Na čom sa meria spotreba – na každom vyhovujúcom výskyte práce zvlášť, potom sa sčíta. */
export type ZakladSpotreby =
  | { druh: 'mnozstvo' }                                   // hlavné množstvo výskytu (m² obkladu, bm, ks drážok)
  | { druh: 'dlzka' }                                      // dĺžka výskytu so zdrojom rozmer (priečka)
  | { druh: 'miestnosti'; velicina: 'podlaha' | 'strop' | 'obvod' | 'steny' | 'obvodBezDveri'
      vyber: Extract<VyberMiestnosti, { druh: 'soZnackou' | 'bezZnaciek' }> | null }   // podlaha mokrých miestností

export type NasobokSpotreby =
  | { druh: 'cislo'; hodnota: Cislo; popis: string }       // „2“ · „strany“, „vrstvy“
  | { druh: 'volbaPrace'; parameter: Id; hodnoty: Record<Id, Cislo>; inak: Cislo | null; jednotka: string }
                                                           // hrúbka práce: h3 → 3 (mm); voľba mimo tabuľky → inak

export type PravidloSpotreby = {
  druh: 'spotreba'
  zaklad: ZakladSpotreby
  spotreba: Cislo          // na jednotku základu (5,5 kg na m²); pri `delit` základ ÷ spotreba (10 m² na liter, 0,6 m)
  delit: boolean
  jednotka: string         // jednotka potreby: „kg“, „l“, „m“, „m²“, „ks“ (výpočet slovami, veľkosť balenia)
  variant: Id | null       // parameter typu `cena` tej istej dlaždice: spotreba a balenie podľa zvoleného variantu
  nasobky: NasobokSpotreby[]
  navyse: Cislo | null     // pripočíta sa ku každému výskytu s kladným základom (stojky: + 1)
  zaVyskyt: boolean        // celé balenia za každý výskyt zvlášť (stojky každej priečky), inak zo súčtu
  rezerva: boolean         // počíta sa s rezervou skupiny (parameter typu `rezerva`)
  balenie: Cislo | null    // veľkosť balenia v `jednotka`; null = bez balenia (MJ riadku = jednotka)
  odporucane: { volba: Id; ak: PodmienkaPrace; text: string }[]   // „odporúčané pre veľký formát“ – iba text pri čipe
}

/** Rezerva skupiny: 0 / 5 / 10 / 15 % (voľby ako príplatok), predvolená v definícii. */
export type ParameterRezervy = ZakladParametra & { typ: 'rezerva'; volby: VolbaPriplatku[]; predvolena: Id | null }

/** „Ako sa to ráta“ v zákazke – prepis spotreby a veľkosti balenia. */
export type PrepisSpotreby = { spotreba?: Cislo; balenie?: Cislo }

// ── zmenené (iba pridané členy a voliteľné polia) ───────────────────────────────────────────────────────────
ZdrojMnozstva   |= { druh: 'zPrace'; modul: string; dlazdica: Id; ak: PodmienkaPrace | null }
PravidloSucasti |= PravidloSpotreby
Parameter       |= ParameterRezervy            // aj ParameterSVolbami, jeParameterSVolbami
VolbaCeny       &  { spotreba?: Cislo; balenie?: Cislo }   // variant (aj vlastný variant zákazky)
VlastnaVolbaDef.druh |= 'material'             // „+ vlastné“: názov, balenie, cena
Sucast          &  { ak?: PodmienkaPrace | null; znacky?: string[] }   // iba v skupine; znacky: „hmota“
CastSablony     |= { material: true }          // názov položky cenníka riadku (zo snímky), inak variant, inak názov súčasti
RychlyStart     &  { vsetkyZPrace?: { znacka: string | null } }        // „Materiál ku všetkým prácam“
TextyDefinicie  &  { vlastnaPraca?: string }   // „Vlastný materiál“ (predvolene „Vlastná práca“)
StavSucasti     &  { ako?: Record<string, PrepisSpotreby> }   // kľúč = id zvoleného variantu, „-“ = bez variantu
VlastnaDlazdica &  { skupina?: Id }            // „+ Vlastný materiál“ vnútri skupiny
SnimkaCeny      &  { nazov?: string }          // názov položky z času výberu (pre { material: true })
```

Výstup generátora (`generuj.ts`, `typy.ts`):

```ts
/** Stav zdroja v zákazke; generátor z neho spočíta práce (výskyty 01) sám, tým istým kódom. */
export type ZdrojPrac = { zapnuty: boolean; definicia: DefiniciaKonfiguratora | null; konfig: KonfigModulu | null }
VstupGenerovania & { zdroje: Readonly<Record<string, ZdrojPrac>> }   // POVINNÉ; 01 a testy: {}

/** Výskyt práce pre materiál (pripraví `praceZdroja`). */
export type VyskytPrace = {
  vyskyt: string; mnozstvo: Cislo; mj: string; kratko: string   // z VysledokVyskytu zdroja
  dlzka: Cislo | null                                           // zdroj rozmer
  miestnosti: string[]; vlastne: boolean                        // kódy miestností výskytu; vlastné množstvo
  hodnoty: HodnotyVyskytu; sucasti: ReadonlySet<Id>             // parametre a zapnuté súčasti práce
}
VysledokVyskytu & {
  praca: { existuje: boolean; dlazdica: Id; nazov: string; mnozstvo: Cislo; mj: string; vyskyty: number } | null
  odporucane: { parameter: Id; volba: Id; text: string }[]
}
SucastVyskytu & { uplatnena: boolean; vypocet: VypocetSpotreby | null }   // uplatnena = aspoň jeden výskyt spĺňa `ak`
ChybaGenerovania.kod |= 'chybaZdroj' | 'zavislyZdroj'           // chýba stav zdroja / zdroj sám závisí

export type PrispevokSpotreby = {
  vyskyt: string; kde: string                                   // krátky popis výskytu práce
  zaklad: Cislo; jednotkaZakladu: string                        // „m²“, „m“, „ks“
  nasobky: { hodnota: Cislo; popis: string }[]                  // „2 strany“, „10 cm“
  navyse: Cislo | null; potreba: Cislo; balenia: Cislo | null   // balenia iba pri zaVyskyt
  poznamka: 'bezMiestnosti' | 'bezRozmeru' | 'bezHodnoty' | null
}
export type VypocetSpotreby = {
  prispevky: PrispevokSpotreby[]
  spotreba: Cislo; delit: boolean; jednotka: string
  potreba: Cislo; rezerva: Cislo | null; sRezervou: Cislo       // rezerva = percento, iba ak sa uplatní (> 0)
  balenie: Cislo | null; mnozstvo: Cislo; mj: string            // mnozstvo = počet balení
  rucne: boolean; upravene: boolean                             // počítadlo prepísané / „Ako sa to ráta“
}
```

Vysvetlenie polí, ktoré nie sú zrejmé z komentárov:
- `zPrace.dlazdica` je id dlaždice v **pripnutej revízii zdroja zákazky** (`konfig.definiciaId` modulu 01), nie
  v aktívnej; ak ju stará revízia nemá, práca „neexistuje“. Id dlaždíc sa pri copy-on-write nemenia.
- `zPrace.ak` (R2 hovorí `PodmienkaVyskytu`) je `PodmienkaPrace` – nadmnožina; Maľba biela / farebná sú dve skupiny
  nad tou istou dlaždicou `malba` s `ak: { nie: farebna }` a `ak: farebna`.
- Variant je bežný `ParameterCeny` dlaždice skupiny; jeho voľby majú `katalog: null` a položku cenníka určuje
  `Sucast.cena = podlaParametra` (R3 – jediný zdroj pravdy). `VolbaCeny.spotreba / balenie` prepíšu hodnoty
  pravidla pre ten variant.
- `StavSucasti.ako` je kľúčovaný variantom, ako v ukážke (`s.nast[gid.rid.vid.k]`): prepis spotreby pre Štandardné
  sa po prepnutí na Flexibilné neuplatní a po návrate sa vráti. Nič sa nestratí ani neuplatní na iný výrobok.
- `{ material: true }`: názov položky cenníka zo snímky (`konfig.ceny[katalog].nazov`); bez položky (vlastný
  variant „Lepidlo Mapei“) názov zvoleného variantu; inak `Sucast.nazov`. Predmet riadku je tak „Lepidlo S-line
  LFLEX20 flex – obklad stien“ ako v ukážke a premenovanie v cenníku zákazku potichu nezmení (rovnako ako cena).
  Názov do snímky doplní `cenyKatalogovDb` (`lib/data/jadro/definicie.ts`, dnes vracia názvy zvlášť v `polozky`);
  existujúce snímky 01 sa nemenia (`snimkaVolieb` berie uloženú položku pred cenníkom), „Načítať aktuálne ceny“
  obnoví aj názvy.

### 2.3 Zod schémy (čo kde pribudne)

| Súbor | Schéma | Zmena |
|---|---|---|
| `lib/operacie/schemy-konfiguratora.ts` | `podmienkaPraceSchema` (nová, `z.lazy` ako `podmienkaVyskytuSchema`) | 7 tvarov, `sucast: idDefinicieSchema` |
| tamže | `volbaCenySchema` | `spotreba`, `balenie`: `schemaCisla('mnozstvo')` `.optional()` |
| tamže | `vyskytSchema.sucasti` | `ako: z.record(kluc, z.strictObject({ spotreba?, balenie? })).optional()`; kľúč `idDefinicieSchema` alebo `'-'` (vlastný variant `x-<uuid>` regex prejde) |
| tamže | `vlastnaDlazdicaSchema` | `skupina: idDefinicieSchema.optional()` |
| tamže | `snimkaCenySchema` | `nazov: z.string().max(500).optional()` |
| `lib/konfigurator/dynamicky/definicia.ts` | `zdrojMnozstvaSchema` | člen `zPrace` (`modul: kodModuluSchema`, `dlazdica: id`, `ak: podmienkaPraceSchema.nullable()`) |
| tamže | `parameterSchema` | člen `rezerva` (`volby: volbaPriplatkuSchema[]`, `predvolena`) |
| tamže | `vlastnaVolbaDefSchema` | `druh` + `'material'` |
| tamže | `pravidloSucastiSchema` | člen `spotreba` (polia §2.2; `odporucane` max 10, `nasobky` max 5, `hodnoty` max 20) |
| tamže | `sucastSchema` | `ak: podmienkaPraceSchema.nullable().optional()`, `znacky: z.array(znackaSchema).max(10).optional()` |
| tamže | `sablonaSchema` | `z.strictObject({ material: z.literal(true) })` |
| tamže | rýchly štart, `texty` | `vsetkyZPrace: z.strictObject({ znacka: znackaSchema.nullable() }).optional()`, `vlastnaPraca: neprazdny(60).optional()` |
| `lib/konfigurator/dynamicky/ulozenie.ts` | `vstupUlozeniaDoSpravySchema` | druh `spotreba`: `{ dlazdica, sucast, variant: id \| null, spotreba: Cislo \| null, balenie: Cislo \| null }` |

**[Narazí na kód]** `lib/operacie/konfig.ts` (kanonický tvar volieb) zostavuje `StavSucasti`, vlastné dlaždice,
voľby a snímku **pole po poli** – nové polia (`ako`, `skupina`, `spotreba`, `balenie`, `nazov`) musí doplniť, inak by
ich `konfig.nastav` potichu zahodil. Test: voľby s každým novým poľom prejdú `aplikujDavku` → JSON → späť bez straty.

### 2.4 Validácia (`overDefiniciu` + server)

`overDefiniciu(vstup, { zdroje? })` – druhý argument je nový a voliteľný (editor, server a seed ho podajú;
`nacitajRevizie` ho nepotrebuje). Nové pravidlá:
1. Dlaždica `zPrace`: `opakovanie = null`, `skupinaMiestnosti = null`, `odpocty = []`, `navrhMnozstva = null`,
   `cena = ziadna`; `zPrace.modul ≠ def.modulKod`. `nazovRiadku` ostáva povinný (schéma), generátor ho nepoužije.
2. Súčasť skupiny má pravidlo `spotreba`, `pevne` alebo `hlavne`; `spotreba` a `Sucast.ak` sú povolené **iba**
   v skupine; `{ material: true }` iba v názve súčasti.
3. Spotreba: `spotreba > 0`, `balenie > 0`; `balenie = null` ⇒ `Sucast.mj = jednotka`; `variant` je parameter typu
   `cena` tej istej dlaždice a súčasť má cenu `katalog` alebo `podlaParametra` nad **tým istým** parametrom;
   `odporucane.volba` je voľba variantu; `rezerva: true` ⇒ dlaždica má parameter `rezerva`.
4. Najviac jeden parameter `rezerva`, iba v skupine, percentá ≤ 100. Druh vlastnej voľby `material` iba pri variante.
5. Rýchly štart s `vsetkyZPrace` má `vyskyty: []`.
6. So `zdroje` (aktívne definície zdrojov): `zPrace.dlazdica` existuje v zdroji; zdroj **nemá** žiadnu dlaždicu
   `zPrace` (hĺbka 1, R4); parametre, voľby a súčasti v `ak`, `Sucast.ak`, `odporucane.ak` a `volbaPrace` existujú
   v zdrojovej dlaždici; `dlzka` iba pri zdroji `rozmer`, `miestnosti` iba pri zdroji `miestnosti`.

Iba server (`overNaServeri` v `lib/data/sprava/definicie.ts`): načíta aktívne definície zdrojov (pravidlo 6) a **opačný
smer hĺbky 1** – definícia modulu M nesmie obsahovať `zPrace`, ak niektorá iná aktívna definícia má `zPrace.modul = M`.
Pri uložení **zdroja** (01) server vráti **varovanie** (nie chybu), ak závislá definícia odkazuje na dlaždicu alebo
voľbu, ktorá v novej podobe nie je („Materiál na nivelizáciu počíta s voľbou „do 5 mm“, ktorá už nie je.“).
MJ balení prejdú existujúcou kontrolou číselníka (`mjDefinicie` berie `Sucast.mj`).

### 2.5 Príklad: tri skupiny v schéme

`‹…›` = UUID položky cenníka s týmto názvom (seed ho dohľadá, §8). `spotreba({…})` je pomocník súboru definície
s predvolenými hodnotami (`delit: false, variant: null, nasobky: [], navyse: null, zaVyskyt: false, rezerva: true,
odporucane: []`), `sucast({…})` ako v `definicie/stavba-praca.ts` (`zapnuta: true, upravitelna: false`).

```ts
const MNOZSTVO = { druh: 'mnozstvo' } as const, DLZKA = { druh: 'dlzka' } as const
const MOKRE = { druh: 'soZnackou', znacky: ['mokra'] } as const
const STRANY = { druh: 'cislo', hodnota: '2', popis: 'strany' } as const
const M = (pripona: string): Sablona => [{ material: true }, ` – ${pripona}`]
const rezerva: ParameterRezervy = { typ: 'rezerva', id: 'rezerva', nazov: 'Rezerva', podmienka: null, predvolena: 'r10',
  volby: [r('r0', 0, { neutralna: true }), r('r5', 5), r('r10', 10), r('r15', 15)] }   // nazov „10 %“, percento '10'
const zPrace = (dlazdica: Id, ak: PodmienkaPrace | null = null) => ({ druh: 'zPrace', modul: 'stavba-praca', dlazdica, ak }) as const

// 1) Materiál na obklad stien – varianty lepidla, podlaha a obvod mokrých miestností
const matObklad: Dlazdica = {
  id: 'matObklad', nazov: 'Materiál na obklad stien', ikona: 'obklad', mj: 'm²', sekcia: null, nazovHlavnej: 'Materiál',
  mnozstvo: zPrace('obklad'), cena: { druh: 'ziadna' }, nazovRiadku: ['Materiál na obklad stien'],
  opakovanie: null, skupinaMiestnosti: null, odpocty: [], navrhMnozstva: null, novyVyskyt: {},
  parametre: [
    { typ: 'cena', id: 'lepidlo', nazov: 'Lepidlo', podmienka: null, predvolena: 'stan', pravidlo: null, ukazCenu: false,
      vlastna: { druh: 'material', text: 'vlastné', znacky: [] },
      volby: [ { ...volba('stan', 'Štandardné'), katalog: null, rozmer: null, spotreba: '4' },
               { ...volba('flex', 'Flexibilné'), katalog: null, rozmer: null, spotreba: '5.5' } ] },
    rezerva ],
  sucasti: [
    sucast({ id: 'lepidlo', nazov: 'Lepidlo na obklad', nazovRiadku: M('obklad stien'), mj: 'vrece', znacky: ['hmota'],
      cena: { druh: 'podlaParametra', parameter: 'lepidlo', pravidlo: null, inak: null,
              volby: { stan: '‹Lepidlo S-line LSTAN20 standard›', flex: '‹Lepidlo S-line LFLEX20 flex›' } },
      mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '4', jednotka: 'kg', variant: 'lepidlo', balenie: '25',
        odporucane: [ { volba: 'flex', ak: { parameter: 'format', je: ['f60x60', 'f120x60'] }, text: 'odporúčané pre veľký formát' },
                      { volba: 'flex', ak: { parameter: 'format', znacka: 'mozaika' }, text: 'odporúčané pre mozaiku' } ] }) }),
    sucast({ id: 'pen', nazov: 'Penetrácia', nazovRiadku: M('obklad stien'), mj: 'kanister', znacky: ['hmota'],
      cena: { druh: 'katalog', katalog: '‹Penetrácia hĺbková›' },
      mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '0.15', jednotka: 'l', balenie: '5' }) }),
    sucast({ id: 'hydro', nazov: 'Hydroizolácia', nazovRiadku: M('obklad stien'), mj: 'vedro', znacky: ['hmota'],
      cena: { druh: 'katalog', katalog: '‹Stierka hydroizolačná›' },
      mnozstvo: spotreba({ zaklad: { druh: 'miestnosti', velicina: 'podlaha', vyber: MOKRE }, spotreba: '1.2', jednotka: 'kg', balenie: '7' }) }),
    sucast({ id: 'paska', nazov: 'Tesniaca páska', nazovRiadku: M('obklad stien'), mj: 'rol',
      cena: { druh: 'katalog', katalog: '‹Hydroizolačná páska 12cm›' },
      mnozstvo: spotreba({ zaklad: { druh: 'miestnosti', velicina: 'obvod', vyber: MOKRE }, spotreba: '1', jednotka: 'm', balenie: '10' }) }),
  ],
}

// 2) Materiál na nové priečky – murovaná / sadrokartón, tvárnice podľa hrúbky, stojky
const mur = { parameter: 'mat', je: ['mur'] }, sdk = { parameter: 'mat', je: ['sdk'] }   // hr má hodnotu aj skrytý
const HRUBKY = ['h5', 'h75', 'h10', 'h125', 'h15']
const tvarnice = (id: Id, h: Id, polozka: string) => sucast({ id, nazov: 'Tvárnice', nazovRiadku: M('nové priečky'), mj: 'ks',
  ak: { vsetky: [mur, { parameter: 'hr', je: [h] }] }, cena: { druh: 'katalog', katalog: `‹${polozka}›` },
  mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '8.34', jednotka: 'ks', balenie: '1' }) })
const matPriecky: Dlazdica = { ...zakladSkupiny('matPriecky', 'Materiál na nové priečky', 'tehly'), mnozstvo: zPrace('novePriecky'),
  parametre: [rezerva],
  sucasti: [
    tvarnice('ytong50', 'h5', 'YTONG 50'), tvarnice('ytong75', 'h75', 'YTONG 75'), tvarnice('ytong100', 'h10', 'YTONG 100'),
    tvarnice('ytong125', 'h125', 'YTONG 125'), tvarnice('ytong150', 'h15', 'YTONG 150'),
    sucast({ id: 'tvarniceIne', nazov: 'Tvárnice', nazovRiadku: ['Tvárnice – nové priečky (vlastná hrúbka)'], mj: 'ks', cena: { druh: 'ziadna' },
      ak: { vsetky: [mur, { nie: { parameter: 'hr', je: HRUBKY } }] }, mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '8.34', jednotka: 'ks', balenie: '1' }) }),
    sucast({ id: 'lepidlo', nazov: 'Lepidlo na tvárnice', nazovRiadku: M('nové priečky'), mj: 'vrece', ak: mur, znacky: ['hmota'],
      cena: { druh: 'katalog', katalog: '‹Lepidlo YTONG›' },
      mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '0.25', jednotka: 'kg', balenie: '25',
        nasobky: [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: { h5: '5', h75: '7.5', h10: '10', h125: '12.5', h15: '15' }, inak: null, jednotka: 'cm' }] }) }),
    sucast({ id: 'pur', nazov: 'PUR pena', nazovRiadku: M('nové priečky'), mj: 'ks', ak: mur, zapnuta: false, upravitelna: true,
      cena: { druh: 'katalog', katalog: '‹PUR pena›' }, mnozstvo: { druh: 'pevne', mnozstvo: '1' } }),     // „Ešte sa hodí“
    sucast({ id: 'platne', nazov: 'Sadrokartónové platne', nazovRiadku: M('nové priečky'), mj: 'platňa', ak: sdk,
      cena: { druh: 'katalog', katalog: '‹SDK Rigips biely›' },
      mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '1', jednotka: 'm²', nasobky: [STRANY], balenie: '2.4' }) }),
    sucast({ id: 'uw', nazov: 'Vodiace profily', nazovRiadku: M('nové priečky'), mj: 'ks', ak: sdk,
      cena: { druh: 'katalog', katalog: '‹UW - 100 profil›' },
      mnozstvo: spotreba({ zaklad: DLZKA, spotreba: '2', jednotka: 'm', balenie: '4' }) }),
    sucast({ id: 'cd', nazov: 'Stojky', nazovRiadku: M('nové priečky'), mj: 'ks', ak: sdk,
      cena: { druh: 'katalog', katalog: '‹CD - 100 profil›' },
      mnozstvo: spotreba({ zaklad: DLZKA, spotreba: '0.6', delit: true, jednotka: 'ks', navyse: '1', zaVyskyt: true, rezerva: false, balenie: '1' }) }),
    // … rohovnik (ako pur), tmel (0,35 kg × STRANY, vrece 25), paska (1,5 m × STRANY, rol 45),
    //   spoj (× STRANY ÷ 20, set 1, bez rezervy) – úplný zoznam v §8.2
  ],
}

// 3) Materiál na nivelizáciu – hrúbka práce ako násobok
const matNivelizacia: Dlazdica = { ...zakladSkupiny('matNivelizacia', 'Materiál na nivelizáciu', 'vodovaha'), mnozstvo: zPrace('nivelizacia'),
  parametre: [rezerva],
  sucasti: [
    sucast({ id: 'hmota', nazov: 'Samonivelizačná hmota', nazovRiadku: M('nivelizácia'), mj: 'vrece', znacky: ['hmota'],
      cena: { druh: 'katalog', katalog: '‹Samonivelizačná hmota›' },
      mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '1.6', jednotka: 'kg', balenie: '25',
        nasobky: [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: { h3: '3', h5: '5', h10: '10' }, inak: null, jednotka: 'mm' }] }) }),
    sucast({ id: 'pen', nazov: 'Penetrácia', nazovRiadku: M('nivelizácia'), mj: 'kanister', znacky: ['hmota'],
      cena: { druh: 'katalog', katalog: '‹Penetrácia hĺbková›' }, mnozstvo: spotreba({ zaklad: MNOZSTVO, spotreba: '0.15', jednotka: 'l', balenie: '5' }) }),
  ],
}
```

Id prác, parametrov a volieb (`obklad.format` f30x60 / f60x60 / f120x60 / moz so značkou `mozaika`, `novePriecky.mat`
mur / sdk, `novePriecky.hr` h5 … h15 viditeľný iba pri `mur`, `nivelizacia.hr` h3 / h5 / h10, `stierkovanie` súčasti
`pen` a `siet`, `malba.farba` so značkou `farebna`, `malba` súčasti `penSt` a `penSp`) sú overené v
`lib/data/jadro/definicie/stavba-praca.ts`.

---

## 3. Generátor

### 3.1 Vstup a nové čisté funkcie

Nový súbor `lib/kalkulacia/konfigurator/praca.ts` (engine, 100 % pokrytie):
- `zdrojeDefinicie(def): string[]` – kódy zdrojov (z dlaždíc `zPrace`); prázdne = definícia nie je závislá.
- `zdrojeGenerovania(r: Rozpocet, definicie, def): Record<string, ZdrojPrac>` – stav zdrojov z rozpočtu
  (`zapnuty`, `konfig`, `definicie[konfig.definiciaId] ?? null`). Volá ho každý, kto generuje závislý modul.
- `praceZdroja(zdroj, miestnosti, vypocet): Map<Id, VyskytPrace[]>` – `generujModul` zdroja s `zdroje: {}`,
  z `VysledokVyskytu` (množstvo, MJ, kratko, rozmer, kódy z rozpisu miestností, zapnuté súčasti) a z
  `hodnotyVyskytu` zdroja; po dlaždiciach v poradí generovania.
- `platiPodmienkaPrace(p, v: VyskytPrace)` – `platiPodmienkaVyskytu` + list `sucast`.
- `vypocetSpotreby(pravidlo, prace, k): VypocetSpotreby` (§3.2 krok 6) – aj pre náhľad v Správe.

`VstupGenerovania.zdroje` je **povinné** pole: kompilátor prinúti každé volanie rozhodnúť (01 a testy podajú `{}`).
Chýbajúci kľúč zdroja pri závislej definícii = chyba `chybaZdroj` a skupina nevyrobí nič; zosúladenie vtedy vyhodí
`ChybaZosuladenia` a strážca dávku odmietne – **riadky sa nikdy nezmažú pre chýbajúci vstup**.

### 3.2 Algoritmus (iba nové vetvy; ostatné dlaždice ako dnes, §4.2 návrhu 01)

1. Pre každý kód zo `zdrojeDefinicie` raz: kľúč chýba → `chybaZdroj`; `!zapnuty || konfig = null || definicia =
   null` → žiadne práce; zdrojová definícia má `zPrace` → `zavislyZdroj`, žiadne práce (ochrana pred rekurziou);
   inak `praceZdroja`.
2. Poradie riadkov ako dnes: kroky → dlaždice → výskyty → súčasti v poradí definície; vlastné dlaždice so `skupina`
   idú hneď za riadky svojej skupiny (`dlazdiceModulu`).
3. Aktívna skupina = zapnutá dlaždica `zPrace` s výskytom; berie sa **prvý** výskyt, ďalšie sú chyba
   `duplicitnyVyskyt` (rozhranie viac nevytvorí – `opakovanie = null`).
4. `prace` = výskyty práce `zPrace.dlazdica`, ktoré spĺňajú `zPrace.ak`. **Existuje** ⇔ aspoň jeden (aj s
   množstvom 0 – dlaždica neblikne, kým sa vyberajú miestnosti). Neexistuje → `VysledokVyskytu.praca.existuje =
   false`, všetky súčasti `uplatnena: false`, `riadky: []` (stíšená skupina, R2). Koniec.
5. Hlavné množstvo `q0 = Σ v.mnozstvo` (už na 2 desatinné miesta zo zdroja), MJ zo zdrojovej dlaždice – **iba na
   zobrazenie a odhad, hlavný riadok nevznikne** (R2). Hodnoty vlastných parametrov skupiny (`hodnotyVyskytu`):
   variant, `rezervaPct` = percento zvolenej voľby parametra `rezerva` (bez parametra 0).
6. Každá súčasť:
   1. `vyhovujuce = prace` filtrované `Sucast.ak`; `uplatnena = vyhovujuce.length > 0` – neuplatnená sa neukáže
      a nič nevyrobí (R3). `zapnuta = stav.zapnuta ?? s.zapnuta`.
   2. množstvo: `hlavne` = Σ množstiev vyhovujúcich; `pevne` = hodnota; `spotreba` = `vypocetSpotreby`:
      - spotreba / balenie: `stav.ako[kľúč]` → `VolbaCeny.spotreba / balenie` zvoleného variantu → pravidlo;
        kľúč `ako` = id zvoleného variantu, bez variantu `'-'`;
      - za každý vyhovujúci výskyt: základ (`mnozstvo` · `dlzka`, inde 0 + poznámka `bezRozmeru` · Σ veličiny
        `hodnotaVeliciny` cez jeho miestnosti filtrované značkami, pri vlastnom množstve 0 + `bezMiestnosti`);
        `n = Π násobkov` (`volbaPrace`: `hodnoty[voľba.id] ?? inak`, null → príspevok 0 + `bezHodnoty`);
        `p = (základ × n) × spotreba` alebo `÷ spotreba` pri `delit`; pri `základ > 0` `+ navyse`;
      - `zaVyskyt`: `balenia_v = ceil6(p_v × (1 + r) ÷ balenie)`, množstvo = Σ `balenia_v`;
      - inak `potreba = Σ p`, `sRezervou = potreba × (1 + r)`, množstvo = `ceil6(sRezervou ÷ balenie)`, bez balenia
        `r2(sRezervou)`; `r = rezervaPct / 100` iba pri `rezerva: true`.
   3. ručný počet (`upravitelna` a `stav.mnozstvo`) nahradí výsledok, `vypocet.rucne = true` (počítadlo zakrývania).
   4. cena: `katalog = katalogCeny(s.cena, hodnoty)`; **kľúč prepisu** = `<dlaždica>.<variant>.<voľba>`, ak má súčasť
      spotrebu s variantom a cenu `podlaParametra`, inak `<dlaždica>/<súčasť>` (nový `klucCenyRiadku` v `ceny.ts`;
      01 nemá spotrebu, jeho kľúče sa nemenia). Kľúč variantu je ten istý, pod ktorý `pridajVlastnuVolbu` uloží
      cenu vlastného variantu – cena sa viaže na výrobok, nie na riadok (ako v ukážke). Polia `poliaCeny(katalog,
      prepis, konfig, JEDNA)`, zdroj ceny `vlastna` pri vlastnom variante.
   5. predmet `nazovZoSablony` (§2.2 `{ material: true }`), MJ `s.mj ?? dl.mj`, sekcia súčasť → dlaždica → krok.
   6. riadok vznikne iba pri `uplatnena && zapnuta && množstvo > 0`; `konfigKluc = <výskyt>:<súčasť>`.
7. `odporucane`: pre každú spotrebu s variantom a každé `odporucane`, ktoré spĺňa aspoň jeden výskyt práce (nie iba
   vyhovujúci `Sucast.ak`), `{ parameter, volba, text }` bez duplicít. **Zvolený variant sa sám nemení** (R3).
8. Vlastná dlaždica so `skupina`: generuje sa iba pri aktívnej skupine s existujúcou prácou.

### 3.3 Zaokrúhľovanie

- Veličiny miestností ostávajú na 2 desatinné miesta po miestnostiach (`velicinyMiestnosti`), hlavné množstvá zdroja
  tiež; spotreba sa počíta **presne** v decimal.js bez medzizaokrúhlenia.
- `ceil6(x) = x.toDecimalPlaces(6, ROUND_HALF_UP).toDecimalPlaces(0, ROUND_CEIL)` – delenie (3,5 ÷ 0,6) nedá
  „6,0000000000000000001“ → 7. Bez balenia `r2`. Výsledok ≥ 0 a vojde do `mnozstvo` (3 desatinné miesta).
- Ceny ako dnes (4 desatinné miesta, súčty iba engine). Čísla do textu formátuje `fcislo` (bez `Intl`).

### 3.4 Čo dostane rozhranie – výpočet slovami

`SucastVyskytu.vypocet` (štruktúra §2.2) formátuje `textVypoctu(v): { text: string; tucne: boolean }[]` v
`lib/konfigurator/dynamicky/pohlad.ts`; komponent iba vykreslí časti. Príklady:
- jeden výskyt: „38,2 m² × 5,5 kg = 210,1 kg + 10 % rezerva → **10 vriec** po 25 kg“;
- delenie a navyše: „3,5 m ÷ 0,6 m + 1 = 6,83 → **7 ks**“ (bez rezervy: „· bez rezervy“, ak skupina rezervu má);
- dva výskyty s rôznou voľbou: „Kúpeľňa, WC 5,67 m² × 1,6 kg × 3 mm + Obývačka 21,84 m² × 1,6 kg × 10 mm =
  376,66 kg + 10 % rezerva → **17 vriec** po 25 kg“;
- poznámka: „Obklad má zadané vlastné množstvo – podlahu mokrých miestností nevieme zistiť.“ / „Hrúbka „9 cm“ nemá
  v Správe spotrebu.“

Tvary balení („1 vrece, 2 vrecia, 5 vriec“) dá `tvarBalenia(mj, n)` v `lib/kalkulacia/format.ts` (tabuľka pre ks,
set, sada, vrece, kanister, vedro, plechovka, kartuša, platňa, rol; neznáma MJ ostane bez skloňovania). V riadku
`polozka`, PDF a XLSX je MJ v základnom tvare („vrece“), ako „ks“ dnes.

### 3.5 Hraničné prípady

| Prípad | Správanie |
|---|---|
| práca bez miestností (výskyt bez vybraných miestností) | práca existuje, `q0 = 0`, riadky s množstvom 0 nevzniknú; skupina „0 m² · zatiaľ bez množstva“ |
| vlastné množstvo práce | `mnozstvo` aj `dlzka` fungujú; základ `miestnosti` = 0 a poznámka `bezMiestnosti` (hydroizolácia, páska) |
| vypnutý zdrojový konfigurátor / zdroj bez volieb | práce neexistujú: pridané skupiny stíšené, nepridané sa neponúknu; „Ostatný materiál“ ide |
| zaniknutá práca (vypnutá dlaždica 01, posledný výskyt preč, `ak` už neplatí) | skupina ostane zapnutá, stíšená, **nič nevyrobí**; „Odobrať“ = vypnúť dlaždicu (výskyt si pamätá, vrátenie práce ju ponúkne s pôvodným stavom) |
| dva výskyty práce s rôznymi voľbami | každý výskyt s vlastnými násobkami, `Sucast.ak` po výskytoch – dve priečky 10 a 15 cm = dva riadky tvárnic (YTONG 100, YTONG 150), lepidlo jeden riadok so súčtom |
| vlastná voľba práce bez spotreby (vlastná hrúbka) | násobok `inak`, inak príspevok 0 + poznámka; tvárnice vlastnej hrúbky = riadok `tvarniceIne` bez ceny |
| práca odkazuje na miestnosť, ktorá už nie je | ako dnes – zdroj ju vynechá |
| pripnutá revízia 01 nemá dlaždicu zo `zPrace` | práca neexistuje (stíšená skupina) |
| prepis `ako` pre iný variant | neuplatní sa; po návrate na ten variant platí znova |

### 3.6 Čo testovať (`lib/kalkulacia/konfigurator/praca.test.ts`, `generuj.test.ts`)

1. **01 bez zmeny:** všetky dnešné testy generátora so `zdroje: {}` a zlaté sumy §4.3 návrhu 01 (Kompletná
   rekonštrukcia 30 riadkov / 11 478,86 €) prejdú bez úpravy čísel.
2. **Riadky z ukážky** (syntetické práce, prirážka 10 %): obklad 38,2 m², flex → 210,1 kg → 231,11 → **10 vriec**;
   nivelizácia 72,5 m² × 1,6 × 3 mm = 348 kg → 382,8 → **16 vriec**; priečka 3,5 × 2,6 = 9,1 m² murovaná 10 cm:
   tvárnice 75,894 → 83,4834 → **84 ks**, lepidlo 22,75 kg → 25,025 → **2 vrecia**; tá istá SDK: stojky 6,83 →
   **7 ks**, spojky 18,2 ÷ 20 → **1 set**, platne 18,2 → 20,02 ÷ 2,4 → **9 platní**; biela maľba 271,6 m² × 2 ÷ 10 =
   54,32 l → 59,752 → **6 vedier**; stará omietka 214,8 × 0,5 = **108 ks** (bez rezervy); obklad penetrácia → **2
   kanistre**, hydroizolácia 5,9 m² → **2 vedrá**; silikón 24 bm → 2,64 → **3 kartuše**.
3. **Zlatá sada nad VZOR** (7 miestností, Kompletná rekonštrukcia 01 → „Materiál ku všetkým prácam“): počet riadkov,
   bez ceny a suma – zmrazí sa po ručnom overení koordinátorom (ako pri 01).
4. Prípady z §3.5, odporúčanie (60 × 60 áno, 30 × 60 nie, mozaika áno, vlastný formát nie), `ako` po variantoch,
   `zaVyskyt`, `ceil6` na hranici (presne 10,000000 balení = 10), `delit` s delením bez konca.
5. Determinizmus a náhodné voľby (ako `nahodne.test.ts`) aj so zdrojom; `chybaZdroj` a `zavislyZdroj`.
6. **Invariant snímky cien:** `pouziteKatalogy` skupiny obsahuje položky **všetkých** súčastí bez ohľadu na `ak`
   (dnes to platí – `katalogCeny` sa volá pre každú súčasť). Zmena hrúbky v 01 tak prepne tvárnice na YTONG 150
   s cenou, hoci snímka 02 sa pri závislom zosúladení nemení. Test to musí strážiť.

---

## 4. Väzba medzi modulmi (R4)

### 4.1 Model

Generované riadky závislého modulu sú funkciou **(jeho voľby, miestnosti a konštanty verzie, a za každý zdroj jeho
`zapnuty`, `konfig` a pripnutá revízia)**. Riadky zdroja do výpočtu nevstupujú, preto poradie zosúladenia modulov
v dávke nerozhoduje. Hĺbka 1 sa validuje (§2.4) a generátor ju istí (`zavislyZdroj`).

Nové funkcie v `lib/konfigurator/dynamicky/zosuladenie.ts`:
- `zavisleModuly(r, definicie, kody?): string[]` – moduly s voľbami, ktorých definícia má zdroj z `kody` (bez `kody`
  všetky závislé);
- `doplnZavisle(r, definicie, ops, noveId): Operacia[]` – aplikuje `ops`, pripojí `zosuladModul` každého závislého
  modulu. **Idempotentné:** pri zhode vráti `ops` bez zmeny. Jediná funkcia pre klienta aj server.

### 4.2 Hák v obchode (zmena zapnutia zdroja z ľubovoľnej obrazovky)

`lib/store/obchod.ts`: `MoznostiObchodu.doplnDavku?: (r: Rozpocet, ops: readonly Operacia[]) => Operacia[]` a
`obchod.nastavDoplnenieDavky(fn | null)` (vzor `nastavPlatitelaDph`). `vykonaj` ho zavolá pre dávky **bez**
`navrhId` (prijatie AI návrhu musí niesť presne operácie návrhu – tie zložil server úplné) a nie pre Späť / Znova.
Zapojí ho `components/shell/KonfiguratoryZakazky.tsx` s definíciami rámu (`doplnZavisle`). Tým pokryje krok 1,
Skladanie, Ponuku aj pravidlá agenta naraz a aj budúce cesty. Strážca zostáva poistkou.

### 4.3 Všetky miesta v kóde

| Súbor | Funkcia | Čo sa mení |
|---|---|---|
| `lib/kalkulacia/konfigurator/typy.ts` | typy | §2.2 |
| `lib/kalkulacia/konfigurator/praca.ts` *(nový)* | `zdrojeDefinicie`, `zdrojeGenerovania`, `praceZdroja`, `platiPodmienkaPrace`, `vypocetSpotreby` | §3.1 |
| `lib/kalkulacia/konfigurator/generuj.ts` | `VstupGenerovania`, `generujModul`, `dlazdiceModulu` | povinné `zdroje`; vetva `zPrace`; vlastné so `skupina` za skupinou |
| `…/konfigurator/ceny.ts` | nový `klucCenyRiadku` | kľúč variantu (§3.2 krok 6.4) |
| `…/konfigurator/nazov.ts` | `nazovZoSablony`, `KontextNazvu` | `{ material: true }` (`material?: string` v kontexte) |
| `…/konfigurator/podmienky.ts` | `jeParameterSVolbami` | + `rezerva` |
| `…/konfigurator/volby.ts` | `konfigZRychlehoStartu(…, prace?)` | `vsetkyZPrace` a vynechanie skupín bez práce |
| `…/konfigurator/odhad.ts` | `odhadVolieb` | typ vstupu (podáva `zdroje`) |
| `…/konfigurator/index.ts` | exporty | nové funkcie |
| `lib/kalkulacia/format.ts` | nový `tvarBalenia` | §3.4 |
| `lib/konfigurator/dynamicky/zosuladenie.ts` | `zosuladModul` | `zdroje = zdrojeGenerovania(r, definicie, def)`; `chybaZdroj` → `ChybaZosuladenia` |
| tamže | `operacieKonfiguratora` | pri zmene volieb modulu X `moduly = [X, …zavisleModuly(r, definicie, [X])]` (pri miestnostiach ostáva „všetky s voľbami“) |
| tamže | nové `zavisleModuly`, `doplnZavisle` | §4.1 |
| `lib/konfigurator/dynamicky/overenie.ts` | `naKontrolu`, `potrebneNaOverenie`, `overGenerovaneRiadky` | §5.2 |
| `lib/data/jadro/ukladanie.ts` | `ulozDavkuDb` | definície všetkých modulov s voľbami; konflikt pri závislom module (§5.3) |
| `lib/store/obchod.ts` | `MoznostiObchodu`, `vykonaj`, nové `nastavDoplnenieDavky` | §4.2 |
| `components/shell/KonfiguratoryZakazky.tsx` (+ `ObchodRozpoctu.tsx`) | provider | zapojí hák s definíciami rámu |
| `components/modul/dynamicky/KontextDynamicky.tsx` | `DynamickyProvider` | `gen` so `zdroje` (moduly z obchodu); `z.zdroje`; `zmen` bez zmeny (závislé pridá `operacieKonfiguratora`) |
| `lib/konfigurator/dynamicky/pohlad.ts` | `ZakladPohladu`, `rychleStarty`, `odporucaniaKroku`, `cenaHlavicky` | `zdroje` do odhadov; nové funkcie §6 |
| `lib/konfigurator/dynamicky/akcie.ts` | `rychlyStart`, `sSucastou`, `pridajVlastnuPracu`, `vlastnaVolba` | práce zdroja; `ako` (nemazať stav s `ako`); `skupina`; druh `material`; nové `nastavAko` |
| `components/miestnosti/useMiestnostiZakazky.ts`, `components/agent/AgentKontext.tsx` (miestnosti), `lib/ai/prace.ts` `navrhniMiestnosti` | `operacieKonfiguratora({ miestnosti })` | **bez zmeny kódu** – zosúladí všetky moduly s voľbami vrátane 02; iba test |
| `components/vyber-konfiguratorov/VyberKonfiguratorov.tsx`, `components/modul/Skladanie.tsx` (zapnúť v ponuke), `components/agent/pohlad.ts` (zapni / vypni), `lib/pohlady/vyber.ts`, `lib/pohlady/ponuka.ts` `zmenaVPonuke` | `modul.uprav { zapnuty }` cez `obchod.vykonaj` | **bez zmeny kódu** – hák §4.2; test na každú cestu |
| `lib/ai/nastroje.ts` | `navrhni_moduly.spusti` | `ops = doplnZavisle(k.pracovny, k.definicie, ops, k.noveId)`, keď `k.definicie` je |
| `lib/ai/prace.ts` | `navrhni_prace.spusti` | **poradie:** najprv `zapnut`, potom `operacieKonfiguratora` nad stavom so zapnutým modulom (dnes sa počíta nad vypnutým – 02 by videl prácu ako zaniknutú) |
| `lib/agent/spustenie.ts` | `spustiSkript`, `rychlyStartKroku` | na konci `doplnZavisle` (zapnutie zdroja krokom `konfiguratory`); skupina bez práce → preskočená, `vsetkyZPrace` (§9) |
| `lib/data/agent/nova-zakazka.ts`, `lib/agent/akcie.ts` | volajú `spustiSkript` | bez zmeny (dávka ide cez `ulozDavkuDb` – strážca) |
| `lib/ai/sprievodca.ts` | plán novej zákazky | bez zmeny – nová zákazka nemá voľby 02 |
| „Vrátiť“ (`obchod.spat`) | inverzia z `aplikujDavku` | **bez zmeny** – pôvodná dávka bola úplná, inverzia vráti aj riadky 02 (§5.4) |

---

## 5. Operácie, ukladanie, strážca, Vrátiť

### 5.1 Operácie a ukladanie

- **Nová operácia netreba.** Voľby 02 sú `konfig.nastav`, riadky `polozka.*`, sekcie `sekcia.pridaj`.
- `lib/operacie/konfig.ts` – kanonický tvar nových polí (§2.3), inak by sa stratili.
- `zapisZmeny` (audit po dlaždiciach), kópia verzie, porovnanie verzií a vydaná ponuka – bez zmeny (voľby aj
  riadky sú v existujúcich stĺpcoch).
- Závislé zosúladenie nemení snímku cien 02 (zosúladenie ju nemení, iba `konfig.nastav`) – stačí invariant §3.6 bod 6.

### 5.2 Strážca (`overenie.ts`)

1. `potrebneNaOverenie(stary, novy)` – `kontrola` aj vtedy, keď sa zmenil `konfig` **alebo `zapnuty`** niektorého
   modulu a existuje iný modul s voľbami; `definicie` = revízie **všetkých** modulov s voľbami v novom stave (dnes
   najviac 2 – stačí jeden dotaz a strážca má aj definíciu zdroja).
2. `naKontrolu(stary, novy, definicie)` – k dnešným modulom pribudne každý závislý modul, ktorého zdroj zmenil
   `konfig` alebo `zapnuty`. Presný výber robí s definíciami (`zdrojeDefinicie`).
3. `overGenerovaneRiadky` generuje so `zdroje: zdrojeGenerovania(novy, definicie, definicia)`; `chybaZdroj` =
   odmietnutie. Vráti `{ sprava, modul } | null` (dnes `string | null`).

### 5.3 Konflikt namiesto „Riadok vzniká z voľby…“

V `ulozDavkuDb`: ak strážca zlyhá na module, ktorého voľby ani riadky dávka nemenila (iba jeho zdroj), vráti
`konflikt(tx, stav, klucModulu(modul))` – klient prevezme stav servera a ukáže „kto a kedy“. Rieši súbeh (A mení
01, B medzitým pridal skupinu v 02 – riadky B nie sú v `ocakavaneVerzie` dávky A) aj zabudnutú cestu (radšej
konflikt než nekonzistentné dáta). Zámok verzie `for update` zostáva; `ocakavaneVerzie` sa nemení.

### 5.4 Vrátiť

Bez zmeny. Dávka zmeny 01 obsahuje aj riadky 02, `aplikujDavku` vyrobí inverziu všetkých – Vrátiť ich obnoví naraz,
aj zlúčené kroky (rovnaká značka do 900 ms). Hák §4.2 Späť / Znova nepreháňa. **Test:** zmena hrúbky nivelizácie →
riadok hmoty 02 sa zmení → Ctrl Z → oba späť, server prijme (strážca prejde), po obnovení stránky rovnaké sumy.

### 5.5 Práva

Bez zmeny: voľby 02 a „Ako sa to ráta“ zapisuje, kto smie meniť zákazku; „Uložiť aj do Správy“ iba Admin; Čitateľ
vidí skupiny a riadky na čítanie.

---

## 6. Rozhranie v zákazke (R6)

`KonfiguratorModulu` → `SkladanieDynamicke` už dnes vyberie dynamické ovládanie podľa definície – 02 ho dostane bez
zmeny vetvy. Logika je v `lib/konfigurator/dynamicky/pohlad.ts` a `akcie.ts`, komponent nič nepočíta.

| Prvok ukážky | Stav | Komponent / funkcia |
|---|---|---|
| prvý riadok, nadpis, Vrátiť, „Začať odznova“, Ponuka ⋯ | existuje | `HlavickaRamu`, `PonukaDynamicka` (Začať odznova, Načítať aktuálne ceny) |
| pás Miestnosti | skryť v 02 | `PasMiestnosti` iba ak definícia má dlaždicu so zdrojom `miestnosti` |
| **pás „Práce zo Stavby – práca“** (čipy „Obklad stien 38,2 m²“, súhrn „9 prác · materiál pri 3 z 9“, „Upraviť práce“) | **nový** | `PasPrac` (vzhľad štítkov `PasMiestnosti`, box s rámikom); `pasPrac(z)` v `pohlad.ts` – čip za zdrojovú dlaždicu (Maľba biela + farebná = jeden čip „Maľba“); „Upraviť práce“ = odkaz `adresaSkladania('stavba-praca', { krok })` na krok prvej práce; bez prác veta z ukážky |
| „Začnite jedným klikom“ (2 voľby so živým odhadom, jedno Vrátiť, oznam „Pridaný materiál ku všetkým prácam“) | existuje, rozšíriť | `RychleStarty`; `rychleStarty(z)` s `zdroje` a `vsetkyZPrace`; `akcie.rychlyStart` s prácami |
| kroky so sumou (iba kroky s prácami + Ostatný materiál) | rozšíriť | `KrokyKonfiguratora` zobrazí iba `viditelneKroky(z)`: krok bez dlaždíc `zPrace` vždy, inak keď ponúka alebo má zapnutú skupinu, a vždy otvorený krok. `kroky` ostávajú všetky (stabilné `?krok=n`); „Krok N zo M“ v `ObsahKroku` a `navigaciaKroku(…, viditelne)` v `lib/konfigurator/skladanie.ts` preskočia skryté; číslo v páse = počet riadkov kroku (ukážka) |
| otázka kroku, prázdny krok („V Stavbe – práca nie sú práce…“ + „Upraviť práce“) | rozšíriť | `ObsahKroku` v `SkladanieDynamicke.tsx` |
| dlaždica za prácu („Materiál na obklad stien“, „38,2 m² · 120 × 60 · asi 412 €“, +/✓) | existuje, rozšíriť | `DlazdicaPrace`: `ponukaDlazdicu` = zapnutá alebo (úpravy ∧ nie skrytá ∧ práca existuje); hlavička `cenaHlavicky` / `textZapnutej` s množstvom práce; telo zapnutej = `SkupinaMaterialu` namiesto `VyskytDlazdice` |
| **skupina s riadkami** | **nový** | `SkupinaMaterialu` (riadky, rezerva, Ešte sa hodí, + Vlastný materiál, „Spolu za …“); neuplatnené súčasti sa nekreslia |
| **riadok materiálu** (prepínač „dodá klient“, názov + položka cenníka, suma, „Neráta sa – dodá klient alebo netreba.“, „+ 32,00 €“ pri vypnutom) | **nový** | `RiadokMaterialu` zo vzoru `SucastiVyskytu`: `Prepinac`, `prepniSucast`; položka z `polozkyDefinicie` / snímky; suma `sumaKlucov` |
| varianty (čipy s cenou za balenie, „+ vlastné“ s názvom, balením a cenou) | existuje, rozšíriť | `ParameterVolby` (rádiá `Volba`) – cena čipu `cenyVariantov(z, dl, sucast)` z mapy `podlaParametra`; `VlastnaVolba` druh `material` (pole Balenie) |
| „odporúčané pre veľký formát“ | rozšíriť | `Chip` pri voľbe z `VysledokVyskytu.odporucane` |
| **výpočet slovami** | **nový** | `VypocetSlovami` – vykreslí `textVypoctu` (§3.4) |
| cena za balenie so štítkom (z cenníka / príklad / upravené / bez ceny, „pôvodná“) | existuje | `PoleCeny` s `klucCeny` zo `SucastVyskytu` a `nastavPrepisCeny`; pole má `data-k="cena:<výskyt>:<súčasť>"` (skok „bez ceny“) |
| počítadlo (zakrývanie, „Ešte sa hodí“) + „prepočítať podľa práce“ | existuje | `PoleMnozstva` + `nastavMnozstvoSucasti` (`upravitelna`) |
| **„Ako sa to ráta“** (spotreba, balenie, veta o Správe, „Uložiť aj do Správy“, „vrátiť predvolené hodnoty“) | **nový** | `AkoSaRata` (`Rozbalenie`, `CisloNazivo` – platí počas písania, jedno písanie = jeden krok Vrátiť); `akcie.nastavAko`; slot `ulozitDoSpravy` s druhom `spotreba` (iba Admin) |
| rezerva 0 / 5 / 10 / 15 % („iba pre materiál z plochy a dĺžky“) | existuje, rozšíriť | `ParameterVolby` pre typ `rezerva` (text „10 %“ bez „+“); iba ak niektorá uplatnená súčasť má `rezerva: true` |
| **„Ešte sa hodí“** | **nový** (malý) | `EsteSaHodi` – čipy `Button variant="pridat"` pre uplatnené súčasti s `zapnuta: false`; klik `prepniSucast(true)` |
| „+ Vlastný materiál“ (názov, MJ, množstvo, cena) | existuje, rozšíriť | `VlastnaPraca` so `skupina` (zdroje množstva iba kusy / ručne), text z `definicia.texty.vlastnaPraca` |
| stíšená skupina („Táto práca už v zákazke nie je – materiál sa neráta.“, Odobrať, Upraviť práce) | rozšíriť | stav v `DlazdicaPrace` (`TichyBlok`, `Button`); Odobrať = `prepniDlazdicu` + oznam s Vrátiť |
| odobratie skupiny klikom na ✓ (oznam s Vrátiť, bez otázky) | existuje | `prepniDlazdicu` |
| Ostatný materiál (počítadlo / zadané množstvo, Vlastný materiál) | existuje | kusové a ručné dlaždice (`JednoduchaDlazdica`), `VlastnaPraca` |
| rozpočet naživo („Lepidlo S-line LFLEX20 flex – obklad stien“, „10 vriec × 13,90 €“, bez ceny so skokom, po krokoch) | existuje, rozšíriť | `RozpocetNazivo`, `zoznamRozpoctu` – text množstva `tvarBalenia`; Pôvodné položky ako pri 01 |
| zvýraznenie zmeny (blik po zmene práce v 01, variantu, rezervy) | existuje | `useZvyraznenie` |
| spodná lišta (stav, Späť, „Ďalej: Zdravotechnika“) | existuje | `SpodnaListaDynamicka` + `navigaciaKroku` s viditeľnými krokmi |

Vedome ako pri 01 (návrh 01 §6.2): bez pretáčania sumy, bez plávajúceho toastu (oznam v spodnej lište), bez druhého
hlavného tlačidla v pravom stĺpci, bez tichého pásu „Ukážka…“ (štítok „príklad“ je pri cene).

---

## 7. Správa (R7)

**Čo editor vie dnes** (`components/sprava/konfiguratory/definicia/*`, čisté úpravy `lib/sprava/definicia/*`):
kroky (panel kroku, poradie), karty dlaždíc, panel dlaždice so záložkami Základ (6 zdrojov množstva) · Názov riadku
(tokeny) · Parametre (8 typov, voľby, vlastná voľba, cenové pásma) · Súčasti (5 pravidiel, `CenaEditor` katalóg /
podľa parametra / bez ceny, predvolene zapnutá, upraviteľná) · Odpočty; rýchle štarty; výber položky cenníka
(`VyberPolozky`); podmienky výberom (`Podmienka.tsx`); uloženie s overením a copy-on-write revízie.

**Najmenšie rozšírenie** (všetko formuláre, ľudská reč, žiadny JSON):
1. **Základ → „Materiál k práci“** (nový druh v `ZDROJE_MNOZSTVA`): pole „Práca“ (výber dlaždíc zdroja po krokoch:
   „Murovanie a omietky › Nové priečky“) a „Iba pri“ (`PodmienkaPraceEditor` – dnešný editor podmienky nad
   parametrami **zdrojovej** dlaždice + riadok „práca má zapnuté: Sieťka“). Pri tomto druhu sa skryjú MJ (doplní sa
   zo zdroja), opakovanie, skupina miestností, návrh množstva, cena hlavného riadku a záložky Názov riadku a Odpočty;
   `novaDlazdicaZPrace` predvyplní „Materiál na <práca>“ a ikonu zdroja.
2. **Súčasti = „Riadky materiálu“** – pravidlo „Spotreba z práce“ (iba v skupine) otvorí `FormularSpotreby`:
   „Počíta sa z“ (množstvo práce · dĺžka · podlaha / strop / obvod / steny / obvod bez dverí miestností práce +
   „iba miestnosti so značkou / bez značky“) · „Spotreba“ číslo + „na jednotku“ / „jednotka vystačí na“ + jednotka ·
   „Podľa variantu“ (parameter) · „Násobky“ (pevné číslo s popisom, alebo „podľa voľby práce“ – tabuľka voľba →
   číslo + jednotka) · „Navyše na každú prácu“ · „Celé kusy za každú prácu“ · „Počíta sa s rezervou“ · „Balenie“
   veľkosť + MJ riadku z číselníka (alebo „bez balenia“) · „Iba keď“ (`Sucast.ak`) · „Patrí medzi lepidlá, hmoty
   a farby“ (`znacky: ['hmota']`). Pod formulárom **náhľad vety** z `vypocetSpotreby` na vzorovom množstve („Pri 10 m²:
   10 m² × 5,5 kg = 55 kg + 10 % rezerva → 3 vrecia po 25 kg“). Položka cenníka a „predvolene zapnutý“ ostávajú
   v dnešnom riadku súčasti (`CenaEditor`, `Zaskrtni`).
3. **Parametre = „Varianty a rezerva“** v skupine: typ „Rezerva“ (voľby v %, predvolená) a pri variante (typ cena) ku
   každej voľbe „Spotreba“ a „Balenie“; vlastná voľba druhu „materiál“. Položky variantov sa vyberajú v cene riadku
   (`CenaEditor` podľa parametra – dnes to vie).
4. **Rýchle štarty:** zaškrtnutie „Materiál ku všetkým prácam“ (+ „iba riadky so značkou“) namiesto zoznamu výskytov;
   náhľad počtu a sumy pri takom štarte nahradí veta „Závisí od prác v zákazke“ (`lib/sprava/definicia/nahlad.ts`).
5. **Texty:** „Názov vlastnej dlaždice“ (`texty.vlastnaPraca`).
6. **Server** (`lib/data/sprava/definicie.ts`): `nacitajDefiniciuSpravyDb` vráti aj `zdroje` (aktívne definície
   zdrojov) pre výbery a náhľad; `overNaServeri` podľa §2.4; `ulozVolbuDoSpravyDb`:
   - druh `cena` s kľúčom variantu `<dl>.<variant>.<voľba>` v skupine → položka z mapy `podlaParametra` súčasti
     (dnes by hľadal `VolbaCeny.katalog` a založil zbytočnú položku); vlastný variant → nová položka cenníka
     doplnená do mapy;
   - nový druh `spotreba` → zapíše spotrebu / balenie do pravidla alebo do voľby variantu aktívnej definície, nová
     revízia copy-on-write (§7.2 návrhu 01). Zákazka ostáva na svojej revízii a svojom `ako`.
7. Texty a hlášky: `lib/sprava/definicia/texty.ts` (`textZdroja` „Materiál k práci Obklad stien (Stavba – práca)“,
   `textPravidla` „5,5 kg na m² · vrece 25 kg · s rezervou“), `chyby.ts` (pravidlá §2.4), `KartaDlazdice` („Materiál
   k práci · 4 riadky“), história zmien bez zmeny (časti `dlazdica:<id>`).

---

## 8. Naplnenie dát (R5)

### 8.1 Postup (`naplnDefiniciu02` v `lib/data/jadro/definicie-seed.ts`, zdroj `lib/data/jadro/definicie/stavba-material.ts`)

Volá sa v `naplnDefinicie` za 01, v tej istej transakcii, audit `sprava.naplnenie` so zdrojom `system`:
1. Ak má `stavba-material` akúkoľvek revíziu, **nerobí nič** (aj keby ju Admin zmenil).
2. Definícia sa skladá **nad aktívnou definíciou 01**; skupina, ktorej práca tam nie je, sa vynechá s hlásením
   (nasadenie nespadne pre Adminom upravenú 01). `overDefiniciu(def, { zdroje: { 'stavba-praca': def01 } })` musí prejsť.
3. Položky `kat('…')` sa hľadajú v cenníku `stavba-material` (aktívne, názov porovnaný po `trim()` – Excel má miestami
   koncové medzery, **neoverené** pre tento hárok); chýbajúca sa nezaloží znova – hlásenie, riadok bez ceny.
4. Nové položky `nova('…')` (§8.3) sa založia v sekcii „Materiál stavebný“ s MJ balenia.
5. **Ceny „príklad“:** položka dostane cenu, **iba ak nemá žiadny záznam v `katalog_cena`** (existujúce ceny firmy
   sa nikdy neprepisujú – YTONG 50 a 100 ostanú). Cena z tabuľky je predaj za balenie, uloží sa nákup =
   predaj ÷ (1 + predvolená prirážka `stavba-material` z `nastavenie_modulu`, inak z Nastavení), na desaťcenty, zdroj
   `rucne`, popis `POPIS_PRIKLADU_CENY` (štítok „príklad“ ako pri 01). `nakupPrikladu` dnes delí napevno 1,2 –
   dostane parameter prirážky (01 ostane na 0,2).
6. Merné jednotky balení, ktoré číselník nemá (porovnanie bez veľkosti): **vrece, kanister, vedro, plechovka,
   kartuša, platňa, sada** (rolky = existujúca „rol“). Bez nich by `overNaServeri` odmietol prvé uloženie 02
   v Správe. Návrh: pridať ich do `ZAKLADNE_MJ` v `naplnenie-spravy.ts` (dopĺňa iba chýbajúce).
7. Revízia 1, `nastavenie_modulu.definicia_id`; výstup `popisDefinicii` hlási 02 zvlášť. Šablóny a miestnosti vzoru
   sa nemenia.

### 8.2 Definícia 02

Kroky: `buranie` · `murovanie` · `podlahy` · `obklady` · `malovanie` (sekcia „Materiál stavebný“) · `ostatne`
(„Aký ďalší materiál treba?“, sekcia „Materiál ostatný“, `vlastnaPraca: true`). Rezerva: skupiny s riadkom
„rezerva áno“ majú parameter `rezerva` s predvolenými **10 %**. Ceny = predaj za balenie z tabuľky ukážky
(príklad), „cenník“ = cena firmy (nákup), `*` = nová položka. „Ešte sa hodí“ = `zapnuta: false`, `pevne 1`,
upraviteľné.

| Skupina (práca 01, `ak`) | Riadok (id · názov) | Pravidlo (`Sucast.ak`) | Balenie · MJ · rez. | Položka cenníka | Cena |
|---|---|---|---|---|---|
| **matOmietka** (`omietka`) | vrecia · Vrecia na suť | množstvo × 0,5 ks | 1 · ks · nie | Vrecia na odpad | 0,35 |
| **matPriecky** (`novePriecky`) | ytong50 … ytong150 · Tvárnice | množstvo × 8,34 ks (mur ∧ hr = h5 / h75 / h10 / h125 / h15) | 1 · ks · áno | YTONG 50 · YTONG 75* · YTONG 100 · YTONG 125* · YTONG 150* | cenník 1,846 n. · 2,20 · cenník 2,50 n. · 3,10 · 3,70 |
| | tvarniceIne · Tvárnice (vlastná hrúbka) | množstvo × 8,34 ks (mur ∧ hr mimo tabuľky) | 1 · ks · áno | — | bez ceny |
| | lepidlo · Lepidlo na tvárnice | množstvo × 0,25 kg × hr {5; 7,5; 10; 12,5; 15} cm (mur) | 25 kg · vrece · áno | Lepidlo YTONG* | 8,90 |
| | pur, rohovnik (Ešte sa hodí, mur) | pevne 1 | ks | PUR pena · Rohovník plastový so sieťkou | 6,90 · 1,20 |
| | platne · Sadrokartónové platne | množstvo × 1 m² × 2 strany (sdk) | 2,4 m² · platňa · áno | SDK Rigips biely | 7,20 |
| | uw · Vodiace profily | dĺžka × 2 m (sdk) | 4 m · ks · áno | UW - 100 profil | 7,60 |
| | cd · Stojky | dĺžka ÷ 0,6 + 1, celé za priečku (sdk) | 1 · ks · nie | CD - 100 profil | 6,90 |
| | tmel · Tmel | množstvo × 2 × 0,35 kg (sdk) | 25 kg · vrece · áno | Tmel SDK hrubý | 14,90 |
| | paska · Páska na škáry | množstvo × 2 × 1,5 m (sdk) | 45 m · rol · áno | Páska na škáry SDK | 4,50 |
| | spoj · Skrutky a spojky | množstvo × 2 ÷ 20 (sdk) | 1 · set · nie | Spojovací material SDK | 18,00 |
| **matSdkStrop** (`sdkStrop`) | platneB / platneZ · Platne – suché / mokré miestnosti | strop miestností bez / so značkou `mokra` × 1 m² | 2,4 m² · platňa · áno | SDK Rigips biely / zelený | 7,20 / 10,80 |
| | cd60 · Nosné profily; ud30 · Obvodové profily | množstvo × 3,2 m; × 1,1 m | 4 m / 3 m · ks · áno | CD - 60 profil; UD-30 profil | 4,20; 2,60 |
| | tmel; paska; spoj | × 0,25 kg; × 1,5 m; ÷ 20 | 20 kg vedro; 45 m rol; 1 set (bez rez.) | Tmel SDK jemný; Páska na škáry SDK; Spojovací material SDK | 16,50; 4,50; 18,00 |
| **matStierkovanie** (`stierkovanie`) | stierka · Stierka | množstvo × 0,8 kg | 30 kg · vrece · áno | Omietka sádrová | 9,80 |
| | pen · Penetrácia | × 0,15 l (súčasť `pen` zapnutá) | 5 l · kanister · áno | Penetrácia hĺbková | 12,50 |
| | siet · Sieťka | × 1,1 m² (súčasť `siet` zapnutá) | 50 m² · rol · áno | Sklotextilná sieťka | 39,00 |
| | rohovnik, tmelStuk (Ešte sa hodí) | pevne 1 | ks | Rohovník plastový so sieťkou · Tmel akryl štukový biely | 1,20 · 3,40 |
| **matNivelizacia** (`nivelizacia`) | hmota; pen | × 1,6 kg × hr {3; 5; 10} mm; × 0,15 l | 25 kg vrece; 5 l kanister · áno | Samonivelizačná hmota; Penetrácia hĺbková | 14,50; 12,50 |
| **matDrazky** (`drazky`) | sadra · Sadra | množstvo (ks) × 5 kg | 5 kg · vrece · nie | Sadra stavebná | 4,20 |
| **matDlazba** (`dlazba`) | lepidlo · Lepidlo na dlažbu – variant Štandardné 4 kg / Flexibilné 5,5 kg; flex odporúčané pri f60x60, f80x80, f120x60, f120x120 | množstvo × spotreba variantu | 25 kg · vrece · áno | Lepidlo S-line LSTAN20 standard / LFLEX20 flex | 6,90 / 13,90 |
| | pen | × 0,15 l | 5 l · kanister · áno | Penetrácia hĺbková | 12,50 |
| **matObklad** (`obklad`) | lepidlo (ako dlažba; flex odporúčané pri f60x60, f120x60, mozaike); pen; hydro; paska | §2.5 | §2.5 | §2.5 | 6,90 / 13,90; 12,50; 32,00; 16,00 |
| **matSilikon** (`silikon`) | sil · Silikón – variant Biely / Transparentný | množstvo ÷ 10 bm | 1 · kartuša · áno | Silikón sanitárny biely / transparentný | 6,50 |
| **matMalbaBiela** (`malba`, `ak: { nie: farebna }`) | farba · Farba | množstvo × 2 vrstvy ÷ 10 m² na liter | 10 l · vedro · áno | Farba na steny biela Dulux | 38,00 |
| | pen · Penetrácia | × 0,1 l (súčasť `penSt` alebo `penSp` zapnutá) | 5 l · kanister · áno | Penetrácia hĺbková | 12,50 |
| | tmelAkryl, paskaMal (Ešte sa hodí) | pevne 1 | ks / rol | Tmel akryl biely · Páska maliarska | 2,90 · 3,20 |
| **matMalbaFarebna** (`malba`, `ak: farebna`) | farba · Farba v odtieni; pen; tmelAkryl, paskaMal | × 2 ÷ 10; ako biela | 2,5 l · plechovka · áno | Farba na steny – odtieň DULUX K 5.07.77* | 24,00 |
| **matZakryvanie** (`zakryvanie`, sekcia „Materiál ostatný“) | folia; papier; paska (upraviteľné – počítadlo) | množstvo (ks) × 6; × 3; × 1 ks | 1 · ks · nie | Fólia zakrývacia; Papier zakrývací; Páska stavebná ochranná | 2,40; 7,50; 5,90 |

Hlavné množstvá skupín sú dané prácou – napr. Maľba „Len steny“ v 01 dá bielu bez stropov sama, nič sa nezadáva.
Názvy riadkov `[{ material: true }, ' – <práca malými>']`. Značka `hmota` (rýchly štart „Iba lepidlá, hmoty a farby“):
lepidlá, penetrácie, stierky, tmely, hmota, sadra, hydroizolácia, farby, silikón.

**Ostatný materiál** (bez väzby, dlaždice ako kusové práce 01): Vodoinštalačný materiál (set, kusy, sekcia
„Materiál vodoinštalačný“, bez ceny) · Rohový ventil (ks, 4,90) · Rohový ventil práčkový (ks, 6,50) · Sifón práčkový
(ks, 8,90; položka „Sifon práčkový“) – tri v sekcii vodoinštalačnej · Kurenársky materiál (set, „Materiál
kurenársky“, bez ceny) · PUR pena (ks, 6,90) · Vrtáky (sada, 12,00) · Zrkadlo Float s opracovaním (m², `rucne`,
predvolene 1, bez ceny).

**Rýchle štarty:** `vsetko` „Materiál ku všetkým prácam“ (`vsetkyZPrace: { znacka: null }`) a `hmoty` „Iba lepidlá,
hmoty a farby“ (`{ znacka: 'hmota' }` – súčasti bez značky vypnuté, skupina bez uplatnenej súčasti so značkou sa
nepridá, ako v ukážke).

### 8.3 Nové položky cenníka (5) a ceny „príklad“ (40)

Nové: **YTONG 75, YTONG 125, YTONG 150** (MJ ks), **Lepidlo YTONG** (vrece), **Farba na steny – odtieň DULUX K
5.07.77** (plechovka). Ostatných 40 položiek z tabuľky v cenníku `stavba-material` je (overené v
`docs/analyza/excel-mapovanie.json`, 53 položiek; cenu z nich majú iba YTONG 50 a YTONG 100). Príklad dostane 35
existujúcich bez ceny + 5 nových; bez ceny ostanú Vodoinštalačný a Kurenársky materiál a Zrkadlo (tak aj v ukážke). Položky „set“ z Excelu s cenou (Farba
DULUX biela 120 €, Nivelizácia 185 € …) definícia nepoužíva – ostávajú pôvodnými položkami vzoru.

### 8.4 Cena „príklad“ v zákazke

Pole ceny ukazuje **predaj za balenie** (rozhodnutie 1 návrhu 01). Pri prirážke 10 % dá príklad presne cenu
z ukážky (6,90 € za vrece). **[Rozpor]** ukážka ukazuje pri YTONG 50 „1,846 € z cenníka“ – to je nákup; aplikácia
ukáže predaj 2,0306 € (pole 4 desatinné miesta, čip 2,03 €, ako pri 01 v ODCHYLKY k7). Je to správne.

### 8.5 Či štítok „príklad“ pred odoslaním stačí

Dnes je „príklad“ iba štítok pri poli ceny v konfigurátore (`zdrojCeny` zo `SnimkaCeny.priklad`) a v Správe;
**Kontrola pred odoslaním ani `lib/kalkulacia/kontroly.ts` ho nepoznajú** (overené – `brzdy` v `lib/pohlady/ponuka.ts`
berú iba upozornenia enginu). Pri 01 bolo príkladov 16, pri 02 ich bude 40 → **nestačí**. Odporúčanie: nové
upozornenie enginu `cenaPriklad` (varovanie, neblokuje) v `kontroly.ts` – generovaný riadok s `katalogPolozkaId`,
ktorého snímka má `priklad` a riadok nemá prepis (`rezim ≠ fixed`). Ponuka ho ukáže ako ostatné upozornenia modulu
so skokom na riadok („3 položky majú cenu „príklad“ – overte ju“). Dotkne sa aj 01 (v jeho prospech). Veľkosť S.

---

## 9. Agent, AI, skripty, ponuka, exporty (R9, R10)

| Miesto | Čo treba | Prečo |
|---|---|---|
| `navrhni_prace` (`lib/ai/prace.ts`, `lib/ai/data.ts` `podkladyPracDb`) | definícia so `zdrojeDefinicie ≠ []` sa **nedostane do `dynamicke`**; `definicie` ostávajú všetky | žiadna nová schopnosť AI pre materiál (R9); cachovaná predpona a nástroje poradcu ostanú bajtovo rovnaké. V Skladaní 02 poradca funguje ako pri klasickom module – položky z AI sú „Pôvodné položky“ |
| návrh AI v 01 | `operacieKonfiguratora` pridá riadky 02; oprava poradia `zapnut` (§4.3) | prijatie musí niesť úplnú dávku; karta návrhu (`praceNavrhu`) ukáže práce, sumy zahrnú aj materiál |
| `navrhni_moduly` (`lib/ai/nastroje.ts`) | `doplnZavisle` | vypnutie / zapnutie 01 návrhom |
| pravidlo „pridaj <práca>“ (`lib/konfigurator/dynamicky/prace.ts` `dlazdicePrikazu`) | v 02 iba ponúknuté skupiny (práca existuje) a dlaždice Ostatného materiálu | inak by zaplo stíšenú skupinu; v 01 bez zmeny |
| `pridajPrace` | dlaždica `zPrace` = `ChybaPrace` | poistka (AI 02 nedostane) |
| `textKonfiguratorovPrac`, `textPracZakazky`, `kodyPrac` (`lib/ai/kontext.ts`) | bez zmeny | 02 v zozname nie je |
| „Uložiť zákazku ako skript“ (`lib/agent/zo-zakazky.ts` `skriptZoZakazky`) | funguje: skupina → `rychlyStart` s výskytom (variant a rezerva sú parametre, miestnosti žiadne); prepnuté súčasti, `ako` a vlastné varianty sa nedostanú – pripočítať do `nezahrnute.vlastne` | skript nemá súčasti; nový druh kroku netreba |
| „Uložiť ako skript – nabudúce bez AI“ (`krokyZOperacii`) | **[Narazí na kód]** `polozka.*` na generovaných riadkoch modulu, ktorý nie je v `sVolbami`, dnes vráti `null` → každý návrh v 01 so skupinami 02 by tlačidlo stratil. Preskočiť `polozka.*` na generovaných riadkoch **ľubovoľného** modulu s voľbami | riadky 02 sú dôsledok, skript ich vyrobí sám |
| krok `rychlyStart` (`lib/agent/spustenie.ts`) | skupina, ktorej práca neexistuje → preskočená s dôvodom `bezPrace` („Materiál na nivelizáciu – práca v Stavbe – práca nie je“, `lib/agent/texty.ts`); štart `vsetkyZPrace` sa rozvinie nad aktuálnymi prácami; na konci skriptu `doplnZavisle` | poradie krokov (01 pred 02) dáva `skriptZoZakazky` podľa poradia konfigurátorov |
| zvyklosti (`lib/agent/zvyklosti.ts`) | bez zmeny | generované riadky sa nerátajú |
| ponuka, PDF, náhľad, `lib/klient` | bez zmeny | riadky 02 sú bežné položky (predmet, MJ, množstvo, ceny z enginu); voľby, výpočet slovami ani štítky do objektu klienta nejdú |
| XLSX, porovnanie verzií (`kluc`, `konfigKluc`), kópia verzie, vydaná ponuka | bez zmeny | rovnako ako 01 |
| kontroly a skoky (`kontroly.ts`, `KontrolaPonuky`, `cielPolozky`) | bez zmeny; nové `cenaPriklad` (§8.5) | skok `konfigKluc` → výskyt → krok funguje aj pre súčasti skupiny |
| paleta Ctrl K (`lib/paleta.ts`) | iba ponúknuté skupiny | inak by otvorila krok bez dlaždice |

---

## 10. Postup stavby

### 10.1 Fáza A – základ (jeden agent, zlúči sa pred B) · **L** (~1 800 r. kódu, ~1 500 r. testov)

Vlastní: `lib/kalkulacia/**`, `lib/operacie/{schemy-konfiguratora,konfig}.ts`, `lib/konfigurator/dynamicky/
{definicia,zosuladenie,overenie,ulozenie}.ts`, `lib/data/jadro/{ukladanie,definicie-seed,naplnenie-spravy}.ts`,
`lib/data/jadro/definicie/**`, `lib/store/obchod.ts`, `lib/data/sprava/definicie.ts` (iba `overNaServeri`).
1. Typy, zod, `KontrolaSchem`, kanonický tvar (§2); `zdroje: {}` do všetkých volaní a testov 01.
2. `praca.ts`, generátor, `ceny.ts`, `nazov.ts`, `volby.ts`, `tvarBalenia`, `cenaPriklad` (§3, §8.5).
3. Zosúladenie (`zavisleModuly`, `doplnZavisle`, `operacieKonfiguratora`), strážca, konflikt v `ulozDavkuDb`, hák
   obchodu (§4, §5).
4. `overDefiniciu` + server (§2.4); definícia 02 ako dáta, seed, MJ, ceny (§8).

Testy, ktoré fázu uzavrú: §3.6; `zosuladenie.test.ts` (zmena 01 → riadky 02 v tej istej dávke, idempotencia,
miestnosti); `overenie.test.ts` (zmena 01 bez riadkov 02 → odmietnutie s modulom 02); `obchod.test.ts` (hák pri
`modul.uprav`, nie pri Späť ani pri `navrhId`); DB: `ukladanie.db.test.ts` (konflikt namiesto neplatne, Vrátiť),
`konfigurator.db.test.ts` (seed dvakrát = rovnaký stav, 5 položiek, 40 príkladov, 7 MJ, súčty vzoru bez zmeny);
úprava `naplnenie.db.test.ts` (`merneJednotky` a tvar výsledku `definicie`). `typecheck`, `lint`, `test` zelené.

### 10.2 Fáza B – súbežne (každý vlastní svoje súbory)

| Balík | Vlastní | Obsah | Testy | Veľkosť |
|---|---|---|---|---|
| **B1 Skladanie 02** | `components/modul/dynamicky/**` (nové `PasPrac`, `SkupinaMaterialu`, `RiadokMaterialu`, `VypocetSlovami`, `AkoSaRata`, `EsteSaHodi`), `lib/konfigurator/dynamicky/{pohlad,akcie}.ts`, `lib/konfigurator/skladanie.ts` (`navigaciaKroku`), `components/modul/KonfiguratorModulu.tsx` | celé §6 | jednotkové `pohlad` (viditeľné kroky, pás prác, `textVypoctu`, ponuka dlaždice), `akcie` (`nastavAko`, rýchly štart, vlastný variant, `skupina`); RTL prvkov; `e2e/k13-skladanie-material.spec.ts` | **L** (~1 800 r.) |
| **B2 Správa** | `components/sprava/konfiguratory/definicia/**` (nový `FormularSpotreby`, `PodmienkaPraceEditor`), `lib/sprava/definicia/**`, `lib/data/sprava/definicie.ts` (okrem `overNaServeri`), `lib/sprava/akcie-definicie.ts` | celé §7 | `formular`/`upravy`/`texty` testy, `nahlad`; DB: druh `spotreba`, cena variantu, copy-on-write; `e2e/k13-sprava-material.spec.ts` | **M** (~1 000 r.) |
| **B3 Integrácie** | `lib/ai/{prace,data,nastroje}.ts`, `lib/agent/{spustenie,zo-zakazky,texty}.ts`, `lib/konfigurator/dynamicky/prace.ts`, `lib/paleta.ts`, `components/shell/KonfiguratoryZakazky.tsx` (zapojenie háku), presun `e2e/k4-vymery` | §4.3 cesty zapnutia, §9 | jednotkové (podklady bez 02, `krokyZOperacii` so skupinami, skript `bezPrace`, `vsetkyZPrace`); DB: AI návrh v 01 so skupinami prijatý; E2E krok 1 vypne 01 → skupina stíšená → Vrátiť | **M** (~600 r.) |

Pravidlá súbežnosti: `components/ui` sa nemení (všetko je); `pohlad.ts` a `akcie.ts` iba B1 – B3 potrebuje
`ponukaDlazdicu` pre paletu a `dlazdicePrikazu`, dostane ju z A (A pridá do `praca.ts` čistú `pracaExistuje`).
**`e2e/k4-vymery.spec.ts`** (test „prázdna zákazka: polia potrebných bežných výmer“) dnes používa `stavba-material`
ako konfigurátor bez definície – po seede 02 prestane platiť; B3 ho presunie na iný modul bez definície (dočasná
položka cenníka s väzbou `malba_biela` funguje v ľubovoľnom module). Ostatné E2E so `stavba-material` (`k4-ram`,
`k4-krok1`) iba navigujú – overí C. Po zlúčení A ukáže 02 skupiny ešte starým editorom výskytu, kým nepríde B1 –
medzi A a C sa preto nenasadzuje a celá E2E sada nie je brána (ako v kole k7).

### 10.3 Fáza C – záverečný agent · **M**

1. E2E `e2e/k13-material.spec.ts` (port 3320 – 3329): prázdna zákazka → miestnosti → 01 „Kompletná rekonštrukcia“ →
   02 „Materiál ku všetkým prácam“ (počet a suma zo zlatej sady) → Vrátiť → Obklad: variant, rezerva, vypnúť riadok,
   „Ako sa to ráta“ → v 01 hrúbka nivelizácie (riadok hmoty sa zmení), priečka na Sadrokartón (zoznam sa vymení),
   vypnúť prácu (stíšená skupina, Odobrať, Vrátiť) → krok 1 vypne 01 (stíšené) → Ostatný materiál → bez ceny
   (skok, doplnenie) → Ponuka (PDF, XLSX, náhľad bez interných údajov, upozornenie „príklad“) → nová verzia
   a porovnanie bez „nové / odstránené“. Čitateľ. Súbeh dvoch kontextov (01 a 02) → konflikt, nie chyba.
2. Celá sada E2E pri `desk-1440`, `lap-1024`, `mobil-390`; axe skriptami z kola k5 (02 prázdny, so skupinami,
   „Ako sa to ráta“, stíšená skupina, Správa – formulár spotreby), 1440 a 390 svetlý aj tmavý, 1024 svetlý.
3. Prechod očami vedľa snímok ukážky; výkon písania v 01 so zapnutými skupinami 02 (generátor beží dvakrát).
4. Dokumentácia: `docs/ODCHYLKY.md` (kolo k13), `docs/moduly/navod.md`, `navod-sprava.md`, `docs/sprava-rozhranie.md`,
   odkaz z návrhu 01 §9.4 („Vytvoriť dlaždice z cenníka“ – druhý konfigurátor má vlastné kolo).

### 10.4 Čo zjednodušiť alebo odložiť, ak stavba narastie

| Zjednodušenie | Čo sa ušetrí | Čo sa stratí |
|---|---|---|
| závislosť iba na voľbách 01, nie na `zapnuty` | hák obchodu, `navrhni_moduly`, záverečný `doplnZavisle` skriptu (~150 r. + testy ciest) | pri vypnutej 01 by materiál ostal v ponuke (R2 nesplnené – treba súhlas) |
| „+ Vlastný materiál“ iba na konci kroku (dnešná `VlastnaPraca`), bez `skupina` | `VlastnaDlazdica.skupina`, vetva generátora | vlastný materiál nestíchne so zaniknutou prácou |
| „Uložiť aj do Správy“ pri spotrebe odložiť | druh `spotreba`, server | Admin upraví spotrebu v Správe ručne |
| odporúčanie variantu odložiť | `odporucane`, čip | rada „flex pri veľkom formáte“ |
| rýchly štart „Iba lepidlá, hmoty a farby“ odložiť | `znacka`, `Sucast.znacky` | jedna z dvoch rýchlych volieb ukážky |
| výpočet slovami bez rozpisu po výskytoch (iba súčet) | časť `textVypoctu` | pri dvoch hrúbkach nevidno, odkiaľ súčet je |
| `zaVyskyt` odložiť | jedno pole | stojky sa zaokrúhlia zo súčtu (pri viacerých priečkach o kus menej) |
| `cenaPriklad` samostatne neskôr | §8.5 | pripomienka príkladov pred odoslaním |

---

## 11. Rozpory a otvorené otázky

**Rozhodnutia koordinátora (25. 11. 2026) – záväzné pre stavbu:** všetky odporúčania v tabuľke platia, s jednou
zmenou a tromi upresneniami:

- **Bod 7 (odporúčaný variant) – inak než odporúčanie:** pri **pridaní skupiny** (klik na dlaždicu, rýchly štart,
  skript) sa ako počiatočný variant zvolí odporúčaný (prvé `odporucane`, ktorého podmienka nad prácami platí), inak
  predvolený z definície – tak sa správa schválená ukážka (Obklad 120 × 60 začne na Flexibilnom). **Potom sa variant
  sám nikdy nemení** – keď sa práca zmení, presunie sa iba text „odporúčané …“ pri čipe.
- **Bod 1:** závislosť aj na zapnutí zdrojového konfigurátora sa stavia celá (hák obchodu, server, strážca s konfliktom)
  – zjednodušenie z §10.4 sa nepoužije.
- **Bod 13:** ceny „príklad“ dostanú iba položky bez akejkoľvek ceny; existujúca cena firmy sa nikdy neprepíše.
  Upozornenie `cenaPriklad` v Kontrole pred odoslaním je podmienkou (fáza A).
- **Bod 5:** vrstvy a strany iba v Správe (odchýlka od ukážky) – zapísať do `docs/ODCHYLKY.md`.

Zjednodušenia z §10.4 sa bez nového rozhodnutia nepoužijú; ak fáza narastie, agent to napíše do správy a pokračuje.

| # | Rozhodnutie | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R2 „zdrojový konfigurátor zapnutý“ | `modul.zapnuty` mení 7 ciest (krok 1, Skladanie, Ponuka, pravidlo agenta, skript, `navrhni_moduly`, `navrhni_prace`); dnes zapnutie nemení riadky nikde | hák obchodu + server + konflikt (§4.2, §5.3) | stavia sa podľa §4 |
| 2 | R2 `ak: PodmienkaVyskytu` | sieťka a penetrácia sú v 01 **súčasti**, nie parametre | `PodmienkaPrace` (nadmnožina, list `sucast`) pre `zPrace.ak`, `Sucast.ak`, `odporucane` | `PodmienkaPrace` |
| 3 | R3 základ „kusy“ | pri kusových prácach je hlavné množstvo = kusy (zdroj `kusy`) | samostatný druh netreba; „za každý výskyt“ by bol `{ druh: 'vyskyty' }`, tabuľka ho nepotrebuje | bez druhu `kusy` |
| 4 | R3 násobky a „konštanta navyše“ | spotreba má 3 desatinné miesta (`schemaCisla`) – 1 ÷ 0,6 sa nedá zapísať; ukážka delí (výdatnosť, rozostup, „1 set na 20 m²“) | `delit` v pravidle; `navyse` po výskytoch; `zaVyskyt` pre stojky; počet stojok „na výšku“ z ukážky sa nerobí | §2.2 |
| 5 | R3 „Ako sa to ráta“ = spotreba a balenie | ukážka dovolí meniť aj vrstvy, strany, násobok, rozostup, „jeden set na“ – rozostup a „set na“ sú v návrhu spotreba (s `delit`), vrstvy a strany pevný násobok | vrstvy a strany iba v Správe | odchýlka od ukážky, zapísať do ODCHYLKY |
| 6 | R3 varianty cez `podlaParametra` | prepis súčasti 01 má kľúč `<dl>/<súčasť>` – cena by po prepnutí variantu ostala starému výrobku; `ulozVolbuDoSpravyDb` cenu súčasti `podlaParametra` dnes odmieta | kľúč variantu `<dl>.<variant>.<voľba>` iba pre spotrebu s variantom (§3.2), server upraviť (§7 bod 6) | §3.2 |
| 7 | R3 odporúčaný variant | ukážka pri pridaní skupiny zvolí odporúčaný variant; R3: „zvolený variant sa sám nemení“ | predvolený variant z definície, odporúčanie iba text (prísne R3) | Obklad 120 × 60 začne na Štandardnom s čipom „odporúčané“ |
| 8 | R3 „prepis spotreby = stav súčasti“ | ukážka kľúčuje prepis aj variantom | `StavSucasti.ako` po variantoch (§2.2) | §2.2 |
| 9 | názov riadku (R3 nehovorí) | generátor nepozná názvy položiek cenníka; ukážka má v rozpočte názov položky | `SnimkaCeny.nazov` + `{ material: true }` | §2.2 |
| 10 | R4 hĺbka 1 | `overDefiniciu` vidí iba jednu definíciu | druhý argument `zdroje` + opačný smer na serveri + `zavislyZdroj` v generátore | §2.4 |
| 11 | R4 strážca | pri zmene 01 sa riadky 02 menia bez zmeny ich verzií v `ocakavaneVerzie` | konflikt modulu 02 namiesto „neplatné“ (§5.3) | §5.3 |
| 12 | R5 ceny príklad ako pri 01 | `nakupPrikladu` delí napevno 1,2; 02 má v cenníku vzoru prirážku 10 %; ukážka ukazuje nákup YTONG ako cenu | prepočet prirážkou modulu zo Správy; pole ukáže predaj (§8.4) | §8.1 bod 5 |
| 13 | R5 „existujúce ceny sa neprepisujú“ | 35 použitých položiek cenu nemá | príklad iba položke bez akejkoľvek ceny (pridanie, nie prepis); alternatíva: nechať bez ceny (35 riadkov „bez ceny“) | príklad pridať |
| 14 | R5 merné jednotky | `overNaServeri` odmietne MJ mimo číselníka; tvary „vriec“ číselník nemá | 7 MJ do `ZAKLADNE_MJ`; skloňovanie `tvarBalenia` v `format.ts` (gramatika, nie dáta firmy) | §8.1 bod 6, §3.4 |
| 15 | R5 „príklad pred odoslaním“ | Kontrola pred odoslaním príklad nepozná | `cenaPriklad` (§8.5) | postaviť vo fáze A |
| 16 | R6 kroky „iba s prácami“ | adresa kroku je index `?krok=n` | všetky kroky v `kroky`, skryté sa iba nekreslia a preskočia | §6 |
| 17 | R8 vzorová zákazka | 01 vzoru nemá voľby (51 pôvodných položiek) → v 02 práce „neexistujú“; 02 vzoru má 53 pôvodných položiek | správne podľa R8: 02 vzoru ukáže pôvodné položky a iba Ostatný materiál, kým 01 nedostane voľby | bez zmeny |
| 18 | R9 AI v 02 | poradca by bez úpravy dostal 02 do `dynamicke` a mohol zapínať skupiny | vylúčiť (§9); položky z AI v 02 = pôvodné položky | §9 |
| 19 | farebná maľba | 01 dovolí viac farebných výskytov s rôznym odtieňom; položka „odtieň K 5.07.77“ je jedna | jeden riadok so súčtom; odtieň z práce v názve (`{ parameterPrace }`) až neskôr | jeden riadok |
| 20 | E2E / DB testy | `k4-vymery` berie 02 ako konfigurátor bez definície; `naplnenie.db.test.ts` a `konfigurator.db.test.ts` rátajú výsledky seedu presne | presun / úprava v A a B3 (§10) | stavia sa |

**Neoverené:** správanie hlbšie v Ponuke pri prepínaní „v ponuke“ mimo `lib/pohlady/vyber.ts` a `Skladanie.tsx` (iné
miesta s `modul.uprav { zapnuty }` som v komponentoch nenašiel, hák ich pokryje tak či tak); koncové medzery v názvoch
položiek hárku Stavba_materiál; či `kontextSpusteniaDb` načíta ceny definície 02 pre krok `rychlyStart` (komentár
to tvrdí); výkon generovania na slabom zariadení; čísla zlatej sady nad VZOR (treba spočítať prvým behom).

---

## 12. Odchýlky pri stavbe – fázy A, B a C

Čo sa pri stavbe (kolo k13) urobilo inak než v §2 – §9 a prečo. Všetko ostatné je podľa návrhu. Zhrnutie pre
používateľa a merania kola sú v `docs/ODCHYLKY.md` (kolo k13).

### Fáza A – jadro

1. **Výstup generátora pre 01 bajtovo rovnaký:** nové polia výsledku sú voliteľné a vznikajú iba pri skupine materiálu –
   `VysledokVyskytu.praca` / `odporucane`, `SucastVyskytu.uplatnena` / `vypocet` (pri 01 chýbajú). `vypocet` je null aj pri
   neuplatnenej súčasti skupiny (práca jej `ak` nespĺňa). `DlazdicaVKroku.skupina` je iba pri vlastnom materiáli skupiny.
2. **Strážca:** `overGenerovaneRiadky` ostáva (`string | null`, existujúce testy bez zmeny); pribudol `chybaStrazcu` →
   `{ sprava, modul, zavisla }`. Konflikt (§5.3) = závislý modul, ktorého voľby dávka nemenila, a zmenil sa jeho zdroj
   (zapnutie alebo voľby); úprava generovaného riadku 02 ostáva „neplatné“. Revízia závislého modulu, ktorá sa
   nenačítala (neprejde schémou), sa nepovažuje za závislú. `potrebneNaOverenie.definicie` = revízie všetkých modulov
   s voľbami, len keď treba kontrolu.
3. **Chýbajúca revízia zdroja:** `zdrojeGenerovania` zdroj s voľbami, ktorého revízia nie je v `definicie`, **vynechá**
   (generátor ohlási `chybaZdroj`, zosúladenie vyhodí `ChybaZosuladenia`) – nie `definicia: null`, ktoré by skupinu
   stíšilo a riadky zmazalo pre chýbajúci vstup.
4. **`doplnZavisle`** zosúladí iba závislé moduly, ktorým dávka zmenila zdroj (zapnutie alebo voľby) – inú dávku vráti
   bez zmeny (aj prázdnu a neplatnú). Tabuľková úprava riadku 02 sa tak potichu „neopraví“ (strážca ju odmietne ako dnes).
   Hák v ráme (`ObchodRozpoctu`) pri `ChybaZosuladenia` pošle dávku bez doplnenia (server → konflikt).
5. **`SnimkaCeny.nazov`:** `cenyKatalogovDb` vracia názov pri každej položke; `snimkaVolieb` ho vo voľbách nechá iba pri
   položkách, ktorých názov ide do riadku (`{ material: true }`) – snímky 01 ostávajú bajtovo rovnaké.
6. **`cenaPriklad`:** jedno varovanie za modul („3 položky majú cenu „príklad“ – overte ich.“, skok na prvý taký riadok),
   iba generované riadky v súčte bez prepisu. Dotkne sa aj 01: konfigurátor s príkladmi má štítok „1 upozornenie“
   namiesto „Hotové“ a riadok v Kontrole pred odoslaním (v jeho prospech, §8.5).
7. **Ceny „príklad“ 02:** nákup = predaj z ukážky ÷ (1 + prirážka 02) **na desaťcenty** (`nakupPrikladu(predaj,
   prirážka, 1)`; 01 ostáva na centy, ako je v prevádzke) – nákup v cenníku je okrúhly (12,60 €) a predaj v zákazke
   vyjde na centy (13,86 €; ukážka mala 13,90 €). Fáza A ich mala na centy (predaj 13,904 €), skúška so 4 miestami
   dala pri niektorých cenách 16,0001 €; koordinátor to po prechode obrazovky zmenil. Tvrdenie §8.4 „presne“ neplatí.
8. **Seed 02:** bez aktívnej definície 01 sa 02 nezaloží. Okrem skupín, ktorých práca v 01 nie je, sa vynechá aj skupina,
   ktorej odkaz (voľba, parameter, súčasť práce) neprejde overením so zdrojom 01. Výsledok je v
   `VysledokDefinicii.material` (definícia, nové položky, ceny príklad, chýbajúce položky, vynechané skupiny).
   Ceny príklad dostane položka, ktorá nemá **žiadny** záznam v `katalog_cena`.
9. **Definícia 02:** „Materiál na zakrývanie“ je v kroku Maľovanie (ako ukážka) so sekciou „Materiál ostatný“; ikony
   Ostatného materiálu sú z existujúcich (rura, nastroj, okno). Pravidlá sú podľa §8.2 (stojky `zaVyskyt`, spojky
   ÷ 20 bez rezervy, zakrývanie × 6 / 3 / 1 ks upraviteľné).
10. **Overenie definície:** variant spotreby s cenou „bez ceny“ je chyba (cena musí byť položka alebo podľa variantu);
    spotreba a balenie (pravidlo, voľba variantu, `ako`) musia byť **kladné** (zod `kladneMnozstvo`); odporúčanie bez
    variantu je chyba; rezerva najviac 10 volieb. Server pri uložení zdroja vracia varovania závislej definície ako
    „Stavba – materiál: <hláška overenia>“.
11. **Rýchly štart:** `konfigZRychlehoStartu(…, zdroje?)` (nie `prace?`) – so zdrojmi vynechá skupiny bez práce a
    druhý výskyt skupiny, `vsetkyZPrace` pridá skupiny v poradí definície; bez zdrojov sa nič z toho nevyhodnocuje (01).
    Počiatočný variant: `novyVyskyt(…, { prace })` a čistá `odporucanyVariant`; `zapniDlazdicu` (akcie.ts, fáza B1) ich
    má použiť.
12. **Uloženie do Správy, druh `spotreba`:** schéma vstupu je hotová (`ulozenie.ts`), server ho zatiaľ odmietne
    („Uloženie spotreby do Správy zatiaľ nie je hotové…“) – zápis dorobí fáza B2.
13. **Nevyhnutné zásahy mimo územia A** (aby sa aplikácia skompilovala a 02 nespadlo pred fázou B): `ZakladPohladu.zdroje?`
    a odhady v `pohlad.ts` so `zdroje: z.zdroje ?? {}`; `KontextDynamicky` počíta zdroje zo zákazky (01 nesleduje
    moduly); `suvislosti.ts` voliteľné `zdroje`; Správa – nové druhy v prepínačoch (`SucastiDlazdice`, `ZakladDlazdice`,
    `ParametreDlazdice`, `SablonaNazvu`, `UlozitDoSpravy`, `lib/sprava/definicia/{sablona,texty,upravy,nahlad}`) s
    predvolenými hodnotami bez formulárov; `lib/ai/kontext.ts`, `lib/ai/prace.ts` (`zdroje: {}`),
    `lib/asistent/pohlad.ts` (popis `cenaPriklad`).

### Fáza B1 – obrazovka v zákazke (§6)

1. Zdroje idú do akcií a pohľadu (`KontextAkcie.zdroje`, nepovinné): `zapniDlazdicu` posiela `prace` do `novyVyskyt`
   (odporúčaný počiatočný variant), `rychlyStart` a `pohlad.rychleStarty` posielajú zdroje. Nová čistá funkcia jadra
   `mnozstvoPrac` (súčet množstiev prác pre pás a hlavičku skupiny).
2. Kroky 02: viditeľné sú iba kroky s prácami, Ostatný materiál a otvorený krok (`navigaciaKroku(…, viditelne)`);
   adresa skrytého kroku presmeruje na viditeľný. Pás miestností sa v 02 neukazuje.
3. Tlačidlo zo slotu Správy má text „Uložiť do Správy“ a ukazuje sa iba pri upravených hodnotách. Oznam po rýchlom
   štarte „Nastavené: Materiál ku všetkým prácam“ (ako v 01). Ikona stíšenej skupiny je trojuholník.
4. Pády názvu zdroja („zo Stavby – práca“, „v Stavbe – práca“) sú v malej tabuľke v `pohlad.ts`. Riadok bez rezervy
   v skupine s rezervou má dovetok „· bez rezervy“.
5. „Ako sa to ráta“ je vlastný odkaz s panelom, nie `Rozbalenie`. Čitateľ nevidí cenu pri variantoch, ktoré nie sú
   v snímke cien.

### Fáza B2 – Správa (§7)

1. Náhľad vety výpočtu na vzorovom množstve (10 jednotiek práce, dĺžka 4 m, predvolená rezerva skupiny). Pôvodne
   vlastná funkcia `vetaVypoctu` – vo fáze C zjednotená s obrazovkou (`textVypoctu`, nižšie).
2. Spotreba a balenie pri variante sa dajú upraviť na dvoch miestach nad tými istými dátami (riadok materiálu
   „Spotreba podľa variantu“ aj Varianty a rezerva).
3. Jednotka spotreby je voľný text s návrhmi (kg a l nie sú v číselníku MJ); riadok bez balenia potrebuje MJ
   z číselníka, inak server uloženie odmietne vetou.
4. Predvolený názov „Materiál na …“ skloňuje heuristika `akuzativ`. Nová položka pre variant bez položky dostane názov
   „<riadok> – <variant>“. „Nová dlaždica“ v kroku so skupinami = materiál k práci z rovnomenného kroku. Navyše editor
   odporúčaných variantov.
5. „Uložiť do Správy“ pri spotrebe (druh `spotreba`): bez variantu do pravidla riadku, s variantom do voľby variantu,
   nová revízia (copy-on-write), rovnaké hodnoty revíziu nevytvoria; vlastný variant zákazky a balenie pri riadku bez
   balenia server odmietne vetou. Cena variantu ide do položky z mapy ceny riadkov (kľúč `<dl>.<variant>.<voľba>`).

### Fáza B3 – integrácie (§4.3, §9)

1. Všetky cesty, ktoré menia zapnutie alebo voľby 01 (krok 1, Ponuka „Vypnúť z ponuky“ / „Zapnúť“, pravidlo agenta,
   skript, AI `navrhni_moduly` a `navrhni_prace`, scenár „čo ak“), prepočítajú 02 v tej istej dávke; jedno Vrátiť
   vráti oboje. `navrhni_prace` najprv zapne modul, potom zosúladí; `spustiSkript` volá na konci `doplnZavisle`.
2. AI: 02 nie je medzi dynamickými konfigurátormi poradcu (`podkladyPracDb`), `pridajPrace` pri `zPrace` vráti
   `ChybaPrace`. Pravidlo „pridaj <práca>“ aj paleta ponúkajú v 02 iba skupiny s existujúcou prácou a Ostatný
   materiál (ani zapnutú stíšenú skupinu). Karta návrhu AI v 01 ukáže aj riadok „predaj Stavba – materiál“, rozdiel
   je za celú zákazku.
3. Skripty: „Uložiť zákazku ako skript“ nesie skupiny 02 s variantom a rezervou; krok `rychlyStart` skupinu bez práce
   preskočí s dôvodom („… práca v Stavbe – práca nie je“) a rozvinie „Materiál ku všetkým prácam“. `krokyZOperacii`
   vynechá generované riadky každého modulu s voľbami. Test výmer `k4-vymery` presunutý na 03 Zdravotechnika.

### Zlúčenie fázy B (koordinátor)

1. Práce zdroja sa do pamäte zapíšu až po dokončení generovania (`praca.ts`).
2. Seed 02 doplní položkám cenníka bez MJ mernú jednotku riadku materiálu (38 položiek; vyplnenú MJ neprepíše).
3. `dlazdicePrikazu` dostáva práce z kontextu (`useDynamicky().prace`) – jedno generovanie pre obrazovku aj pravidlo.
4. Skript zo zákazky: `vyberZMiestnosti` vie viac značiek a doplnok („bez značiek“); `Nezahrnute.upravy` počíta
   práce, ktoré skript presne nezopakuje (vybrané miestnosti, vlastné množstvo, rozmer, prepnuté súčasti; v 02
   skupina s prepnutými riadkami, ručným počtom alebo „Ako sa to ráta“).
5. Ponuka: potvrdenie odoslania pri jedinom náleze „príklad“ netvrdí, že klient uvidí chýbajúce údaje (`Brzda.ibaPriklad`);
   oznam po vypnutí zdroja v kroku 1 má dovetok o položkách 02, ktoré sa po zapnutí vrátia.
6. Ceny „príklad“ 02 majú nákup na desaťcenty (bod 7 fázy A). Veta pásu prác bez prác: „V Stavbe – práca zatiaľ nie je
   zvolená žiadna práca. Materiál sa poskladá z prác, ktoré tam zvolíte – ručne pridané položky sa nerátajú.“

### Fáza C – spojenie a kontrola

1. **Jedna veta výpočtu:** náhľad v Správe (`nahladSpotreby`) skladá vetu tou istou funkciou ako riadok v zákazke
   (`textVypoctu` v `lib/konfigurator/dynamicky/pohlad.ts`); `vetaVypoctu` zanikla. Poradie ako v ukážke – spotreba
   pred násobkami („10 m² × 1,6 kg × 3 mm“; Správa mala predtým „× 3 mm × 1,6 kg“), spotreba a balenie na 3 desatinné
   miesta (predtým v zákazke 2), bez rezervy a balenia rovno výsledok („10 m² × 0,5 ks = 5 ks“), voľba práce bez čísla
   = veta na konci („· Voľba práce nemá v Správe spotrebu – materiál sa zaň neráta.“).
2. **Položka cenníka v inej MJ** než riadok materiálu (Správa, výber položky pri riadku aj pri variante): veta „Cena
   položky je za ks, riadok počíta vrecia – skontrolujte cenu.“ (`vetaInejMj`, `mjMnozne` v `format.ts`); neblokuje.
3. **Vlastný variant zo zákazky do Správy:** pri cene vlastného variantu je „Uložiť do Správy“ (druh `volba` – server
   ho uloží ako nový variant s položkou cenníka; B1 ho pri vlastnom variante neponúkal, hoci server to vedel). Spotreba
   vlastného variantu z „Ako sa to ráta“ ostáva odmietnutá; veta servera teraz ukazuje na skutočné tlačidlo („…
   („Uložiť do Správy“ pri jeho cene) – jeho spotrebu potom upravte v Správe.“; predtým „pri jeho názve“, kde nič
   nebolo). Slot „Uložiť do Správy“ má kľúč podľa toho, čo ukladá – po zmene hodnoty alebo variantu sa ponúkne znova.
4. **Agent a skripty v 02:** pravidlo „pridaj materiál na …“ hovorí „Pridaný materiál: …“ (nie „Pridaná práca“);
   krok skriptu pri skupine, ktorú zákazka už má, „materiál už je pridaný – skript ho nemení“ (nový dôvod
   `materialUzPridany`).
5. **Návrh AI → skript (k11) bez zovšeobecnenia miestností:** `krokyZOperacii` prevádza miestnosti iba ako „všetky“
   alebo jednou značkou (`vyberZMiestnosti(…, { ibaJednaZnacka: true })`); viac značiek a doplnok z bodu 4 zlúčenia
   platia iba pre „Uložiť zákazku ako skript“. Inak by „vymaľuj obývačku a spálňu“ v zákazke s jednou kúpeľňou dostalo
   „Uložiť ako skript“ s výberom „bez mokrých“ (docs/AGENT.md §10.4).
6. **Stíšená skupina pri vypnutom zdroji:** „Konfigurátor Stavba – práca je v tejto zákazke vypnutý – materiál sa
   neráta.“ namiesto „Táto práca už v zákazke nie je …“ (práca v 01 ostala, iba je vypnutá; `vetaStisenejSkupiny`).
7. **Overené E2E** (`e2e/k13-svy.spec.ts`): celá cesta cez rozhranie až po PDF, XLSX a porovnanie verzií, „Uložiť do
   Správy“ zo zákazky (spotreba, cena variantu, vlastný variant), zmena v Správe vs. rozpracovaná zákazka, veta pri inej
   MJ, Rozpočtár bez tlačidla, Agent v 02, súbeh dvoch okien (konflikt: „Položku „Samonivelizačná hmota – nivelizácia“
   medzitým zmenil používateľ … Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.“).
8. **Upravené očakávania E2E:** `k13-sprava-material` – náhľad vety po bode 1 má medzi číslom a jednotkou pevnú medzeru
   a množstvo v m² na dve desatinné miesta („→ 12,10 m²“, predtým „12,1 m²“). Ostatné specy kola k13, `k7-cela-cesta`
   a `k4-krok1` po zmenách koordinátora prešli bez úpravy.

## 13. Kolo k25 – materiál zo spotreby a obsah 02

Pripomienky zadávateľa z 1. 12. 2026 (`docs/KOLO-K25.md`). Nové voliteľné polia (bez nich bajtovo rovnaký výstup):

- **„Podľa čísla pri práci“** (`NasobokSpotreby` `cisloPrace`, R5) – spotreba × číselný parameter výskytu práce:
  „20 m² × 20 kg × 5 cm = 2 000 kg + 10 % rezerva → 88 vriec po 25 kg · vychádza 14,52 € na m²“; editor ho ponúkne, keď
  má práca číselný parameter („20 kg na m² × hrúbka (cm)“);
- **riadok v jednotke spotreby** (`PravidloSpotreby.riadokV: 'jednotke'`, R4, iba s balením) – riadok v bm / kg z celých
  balení s cenou za bm: „45 m → 12 ks po 4 m = 48 bm“; editor „V rozpočte: v baleniach / v jednotke spotreby“;
- **raster** (`ZakladSpotreby` `raster`, R6, rozmery v m, editor v mm) – rady, dĺžka radov alebo body závesov
  z rozmerov každej miestnosti: hlavné CD pozdĺž dlhšej strany po 500 mm, priečne po 800 mm, závesy po 800 mm, prvý
  a posledný rad 100 mm od steny – „Obývačka 5 × 4 m: 9 radov po 0,5 m × 5 m = 45 m → 12 ks po 4 m = 48 bm“; miestnosť
  bez rozmeru = 0 a veta; náhľad v editore na miestnosti 5 × 4 m;
- **cena z cenníka dodávateľa ako nákup** (`DefiniciaKonfiguratora.cennikAkoNakup`, R3) – cenník − rabat = naša cena,
  predaj = naša × (1 + prirážka); pri „Zobraziť náklad a zisk“ „cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj
  3,30 € (+ 10 %)“; Správa → Položky a ceny ukáže pri položkách 02 predaj tak isto („Predaj / MJ pri prirážke 10 % ·
  marža 9,09 %“ – fáza C); editor box „Cena z cenníka dodávateľa“ (nič predoznačené);
- **„vychádza X € na m²“** pri riadku a skupine so základom v m² (iba obrazovka).

**Obsah 02 po doplnení k25:** Materiál na poter (Baumit Estrich – poter 20 kg na m² a cm, vrece 25 kg), Materiál na
jadrovú omietku (1,4 kg na m² a mm), lepidlo na sieťku 5 kg na m² (Baumit StarContact) a sieťka s voľbou Sklotextilná /
Vertex (bez voľby ako doteraz), nivelačka 1,6 → 1,7 kg na m² a mm, tvárnice 8,34 → 8 ks na m², lepidlo na tvárnice
podľa hrúbky, Porfix, SDK strop – UD profil a páska z obvodu, CD hlavné a priečne rastrom („CD profil hlavný /
priečny – sadrokartónový strop“), priame závesy; zapnutá cena z cenníka ako nákup. Ceny zadávateľa s DPH: Estrich 4,10 €,
nivelák 14,19 €, StarContact 7,20 € a Vertex 1,07 €/m² (posledné dve brané s DPH ako ukážka – overiť u zadávateľa).
Kontrolné čísla (obývačka 5 × 4 m): UD 18 bm, páska 1 rolka, CD hlavné 48 bm, priečne 28 bm, 42 závesov, 10 platní;
poter 20 m² × 5 cm 88 vriec.
