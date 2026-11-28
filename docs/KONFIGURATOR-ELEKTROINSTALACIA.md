# Dynamický konfigurátor 04 „Elektroinštalácia“ – návrh stavby (kolo k15)

Stav k 26. 11. 2026. Predloha správania a dát: zadanie ukážky `…/podklady/ukazka04/ZADANIE.md` (záväzné tabuľky vecí,
riadkov, cien a kontrolných súm), klikateľná ukážka `…/podklady/ukazka04/ukazka-04-elektroinstalacia.html` so
snímkami 01 – 17 a **správa ukážky s rozhodnutiami koordinátora `…/podklady/k15/UKAZKA-SPRAVA.md` (platí pred
zadaním ukážky; v texte „UKS bod N“)**. Stavia sa na jadre 01 – 03 (`docs/KONFIGURATOR-DYNAMICKY.md` = **návrh 01**,
`docs/KONFIGURATOR-MATERIAL.md` = **návrh 02**, `docs/KONFIGURATOR-ZDRAVOTECHNIKA.md` = **návrh 03**). Rozhodnutia
R1 – R16 zo zadania kola sú záväzné; kde nesedia s kódom, je to v texte označené **[Rozpor]** a zhrnuté v §10.

Kód som čítal vo vetve `k15` (= `main` 2c9faf1, konfigurátory 01 – 03 postavené), vzorový Excel
`docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx` a rozbor `docs/analyza/excel-mapovanie.json`; databázu som nečítal, nič som
nespúšťal. Čo je označené **neoverené**, som v kóde nedohľadal alebo by to treba vyskúšať.

Skratky:
- **mriežka** – krok so zobrazením `mriezka` (miestnosti × stĺpce); **stĺpec** = jeden výskyt veci v mriežke;
- **vec** – dlaždica so zdrojom `kusyVMiestnostiach` (Zásuvky, Vypínače, Svetlá, Internet, Indukčná doska …);
- **časť riadku** – riadok súčasti jedného výskytu pred zlúčením (`<výskyt>:<súčasť>`); **zlúčený riadok** – riadok
  rozpočtu, ktorý vznikol z častí s rovnakou položkou cenníka a sekciou (`k-<uuid položky>:<sekcia>`);
- **vlastná cena položky** – predaj cenníka iný, než dá prirážka modulu (sekcia „Zásuvky a vypínače“ 38 %).

---

## 1. Zhrnutie

**Čo sa stavia**
- 04 je dynamický konfigurátor na tom istom jadre (R1): definícia `konfigurator_definicia` (`modulKod =
  'elektroinstalacia'`), voľby v `Modul.konfig`, riadky s `konfigKluc`, ten istý strážca, operácie, `SkladanieDynamicke`.
  **Bez SQL migrácie** – všetko nové je v JSONB (definícia, voľby, snímka cien) a v dátach seedu; `polozka.rezim`
  `own`, `vlastna_prirazka`, `katalog_cena.predaj_mj` a tvar `konfig_kluc` (`^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,60}$`)
  už existujú.
- Do jadra pribudne **deväť všeobecných schopností** (každá podľa tvaru definície, žiadna vetva „ak modul = …“):
  1. **zobrazenie kroku „mriežka“** (`Krok.zobrazenie`) – ten istý zdroj `kusyVMiestnostiach`, iný pohľad; stĺpec smie
     mať 0 kusov; jedna akcia „nastav počet v miestnosti“;
  2. **zvyčajné počty** (`Dlazdica.zvycajne`) – návrh počtu podľa značiek miestnosti, akcia „Vyplniť zvyčajné počty“,
     výskyt štartu `mnozstvo: zvycajne`;
  3. **množstvo na kus upraviteľné v zákazke** (`StavSucasti.krat`) a „Uložiť do Správy“ (`druh: 'pravidlo'`);
  4. **dopočítaný počet s deliteľom** (`kusyDlazdic.delitel`, nahor) a **z riadkov, ktoré naozaj vznikli**
     (`kusyDlazdic.zRiadkov` nad `Sucast.znacky`), deliteľ upraviteľný v zákazke (`StavSucasti.delitel`);
  5. **predajná cena z cenníka** pri položke s vlastnou cenou (`predajZCennika`, `SnimkaCeny.predaj`, riadok `own`);
  6. **zlúčené riadky** (`zlucitRiadky`) – rovnaká položka + sekcia + ceny = jeden riadok, rozpis „odkiaľ“, rozpočet
     naživo po sekciách;
  7. **podmienka stavu nad voľbou výskytu** (`{ dlazdica, ak }` – „aspoň jeden nový vývod“) a vec bez kusu sa neráta
     ako pridaná;
  8. **odporúčanie, ktoré pridá viac dlaždíc** (`Odporucanie.aj`) a **podmienený výskyt štartu** (`VyskytStartu.ak`,
     `RychlyStart.bezMiesta`);
  9. **súhrn riadkov so značkou v kroku** (`Krok.suhrnRiadkov` – box „Káble sa rátajú samy“).
- Obrazovka z existujúcich komponentov 03 + nové: `MriezkaVeci` (tabuľka / karty), `PasZvycajnych`, `PoleNaKus`,
  `RozpocetPoSekciach` (rozšírenie `RozpocetNazivo`), ikony (§5).
- Správa: zobrazenie kroku, tabuľka zvyčajných počtov, deliteľ, „z riadkov so značkou“, tvary, zlučovanie, predaj
  z cenníka – formuláre z dnešných prvkov editora, žiadny JSON (§6).
- Seed: definícia 04 (5 krokov, 19 dlaždíc), 5 nových položiek s cenou „príklad“ (nákup + predaj × 1,38), značka
  `chodba` šablóne Chodba, 3 rýchle štarty, 6 odporúčaní (§7). Agent bez AI („pridaj 6 zásuviek do obývačky“, „vyplň
  zvyčajné počty“), AI `navrhni_prace`, skripty (§8).

**Čo sa nestavia:** hárok „Zvyčajné počty“ a hárok so simuláciou miestností z ukážky (R3, UKS 10), „Začať odznova“
z ukážky (UKS 11 – aplikácia ho má ako dnes v ponuke ⋯), zmena pravidla starého generického konfigurátora pri
vložení položky cenníka (§3.3), zvyklosti z odoslaných ponúk pre zvyčajné počty (iba návrh, §8.3), prevod pôvodných
položiek na voľby (R14).

**Najväčšie riziká**
1. **[Rozpor R7] Predajná cena z cenníka** – aplikácia dnes všade (Správa → Cenník, starý konfigurátor
   `polozkaZCennika`, 01 – 03) ráta predaj = nákup × (1 + prirážka modulu); `katalog_cena.predaj_mj` je iba história
   („za koľko sa položka reálne predala“). „Držať sa pravidla starého konfigurátora“ by dalo Kryt zásuvky **0,9655**,
   nie 1,2112. Navrhujem vlastnú cenu položky iba pod voľbou definície (§3.3, §10 bod 1). Hrebeň 30,80 € je navyše
   **chyba Excelu** zapísaná v rozbore importu (§10 bod 2).
2. **Zlúčené riadky** menia, odkiaľ sa berú sumy vecí, krokov a odhady (dnes sa sčítajú riadky zákazky podľa
   `konfigKluc` výskytu) – sumy sa musia rátať z častí (§3.4). Strážca, zosúladenie a Vrátiť sa nemenia.
3. **Výstup 01 – 03 sa nesmie zmeniť** – každé rozšírenie je voliteľné pole, nový člen únie alebo voľba definície;
   prvý krok fázy A je snímka 03 (§9.1).
4. **Prázdny výskyt** (stĺpec s 0 kusmi) – podmienky stavu, rýchle štarty a odporúčania dnes rátajú „zapnutá
   s výskytom“; bez úpravy by zmena voľby v prázdnom stĺpci skryla rýchle štarty a ukázala odporúčania (§4.3).

---

## 2. Typy a schémy

### 2.1 Princíp a R1 (bez migrácie)

- Všetko nové je v dokumente definície (`konfigurator_definicia.dokument`) alebo vo voľbách (`modul.konfig` vrátane
  snímky `ceny`) – JSONB validované zodom. Nové polia v zdieľaných typoch sú **voliteľné** (`?:`, `.optional()`);
  uložené definície a voľby 01 – 03 prejdú bez úpravy, `KontrolaDefinicie` a `KontrolaSchem` strážia zhodu ďalej.
- **Aditívnosť:** generátor, pohľad aj snímka cien sa pre definíciu bez nových polí správajú bajtovo rovnako (nové
  polia výsledku vznikajú iba pri nových poliach definície – vzor 02 a 03).
- Riadok `own` s `vlastna_prirazka`, zlúčený `konfigKluc` a nové položky cenníka sú dnešné stĺpce a riadky.
  **Migrácia netreba.**

### 2.2 Typy (`lib/kalkulacia/konfigurator/typy.ts`)

```ts
// ── nové ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Zvyčajné počty veci podľa značky miestnosti: pravidlá v poradí (prvá zhoda vyhráva), inak `inak`. */
export type ZvycajnePocty = { pravidla: { znacka: string; pocet: Cislo }[]; inak: Cislo }

/** Box „Káble sa rátajú samy“: zlúčené riadky, ktorých niektorá časť má súčasť so značkou `znacka`. */
export type SuhrnRiadkov = { znacka: string; nadpis: string; veta: string }

/** Časť zlúčeného riadku (riadok súčasti jedného výskytu pred zlúčením). */
export type CastRiadku = { kluc: string; vyskyt: string; dlazdica: Id; krok: Id; sucast: Id | null; mnozstvo: Cislo }

// ── zmenené (iba pridané členy a voliteľné polia) ───────────────────────────────────────────────────────────
DefiniciaKonfiguratora & { zlucitRiadky?: boolean; predajZCennika?: boolean }
Krok            & { zobrazenie?: 'mriezka'; suhrnRiadkov?: SuhrnRiadkov }
Dlazdica        & { zvycajne?: ZvycajnePocty; tvary?: [string, string, string] }
PravidloSucasti    { druh: 'kusyDlazdic'; znacka; tvary; delitel?: Cislo; zRiadkov?: true }
Sucast.znacky      // dnes „iba v skupine materiálu“ – smie aj inde (značka riadku pre `zRiadkov` a súhrn)
PodmienkaStavu     { dlazdica: Id; ak?: PodmienkaVyskytu }               // aspoň jeden výskyt s kusmi spĺňa `ak`
VyskytStartu    & { ak?: PodmienkaStavu }; VyskytStartu.mnozstvo |= { druh: 'zvycajne' }
RychlyStart     & { bezMiesta?: string }                                 // „Zákazka nemá kuchyňu.“
Odporucanie     & { aj?: VyskytStartu[] }                                // ďalšie výskyty toho istého kliku
SnimkaCeny      & { predaj?: Cislo }                                     // vlastná cena položky (§3.3)
StavSucasti     & { krat?: Cislo; delitel?: Cislo }                      // „4 m na kus“, „na každé [5]“ v zákazke
RezimGenerovaneho |= 'own'
GenerovanyRiadok & { vlastnaPrirazka?: Cislo; zlozenie?: CastRiadku[] }
SucastVyskytu   & { naKus?: { krat: Cislo; povodne: Cislo; upravene: boolean } }
SucastVyskytu.zDlazdic & { delitel?: { hodnota: Cislo; povodne: Cislo; upravene: boolean }; zRiadkov?: true }  // pocet = N (ako 03), množstvo = ⌈N ÷ d⌉
```

### 2.3 Vysvetlenie polí

- `Krok.zobrazenie: 'mriezka'` – veci kroku (zdroj `kusyVMiestnostiach`) sa ukážu ako stĺpce mriežky miestnosti ×
  výskyty; **iba pohľad a dve pravidlá akcií** (§4.3): výskyt smie mať 0 kusov a „−“ pri poslednom kuse výskyt nezruší.
  Ostatné dlaždice kroku (bez veci) sa kreslia pod mriežkou ako dnes. Meno podľa zadania.
- `Dlazdica.zvycajne` – pre miestnosť sa vezme **prvé** pravidlo, ktorého značku miestnosť má, inak `inak`; miestnosť
  bez značiek = `inak`. Počty celé 0 – 99. Vec bez `zvycajne` sa nevypĺňa (Spotrebiče). Tabuľka je pri dlaždici
  (R3) – Správa ju ukazuje ako jednu maticu kroku a drží rovnaké poradie značiek vo všetkých veciach kroku (§6).
- `Dlazdica.tvary` – „zásuvka / zásuvky / zásuviek“ pre vety s počtom (pás návrhu „25 zásuviek, 12 vypínačov …“, karta
  miestnosti na mobile „6 zásuviek · 2 vypínače“, „Zatiaľ žiadne zásuvky …“). Chýba = „kus / kusy / kusov“. Gramatika je
  dáto definície (vzor `kusyDlazdic.tvary` z 03). Hlavička stĺpca a rozpis „odkiaľ“ berú `Dlazdica.nazov`
  („Zásuvky“ → „zásuvky 25“) – názvy vecí mriežky sú preto v množnom čísle.
- `kusyDlazdic.delitel` – počet = ⌈N ÷ delitel⌉ (nahor, celé); chýba = N (03 bez zmeny). `zRiadkov: true` – N = súčet
  množstiev **častí riadkov, ktoré naozaj vznikli** (uplatnená, zapnutá súčasť, množstvo > 0) zo súčastí so značkou
  `znacka` (`Sucast.znacky`) v celom module; bez `zRiadkov` = súčet kusov dlaždíc so značkou (`Dlazdica.znacky`, ako
  03). Krabica pri „Iba výmena prístroja“ nevznikne (súčasť má podmienku) → sadra sa jej nedopočíta.
- `PodmienkaStavu { dlazdica, ak }` – bez `ak` ako dnes; s `ak` platí, keď má dlaždica výskyt s kusmi, ktorého voľby
  spĺňajú `ak` (`platiPodmienkaVyskytu` nad `hodnotyVyskytu`). Potrebné pre „aspoň jeden nový vývod“ (odporúčanie
  rozvádzača a drážkovania); `{ krok }` dnes nevie povedať, či ide o nový vývod alebo iba výmenu prístroja.
- `VyskytStartu.mnozstvo: zvycajne` – kusy podľa `Dlazdica.zvycajne` v každej miestnosti výberu (`miestnosti: null` =
  všetky miestnosti zákazky); miestnosti s počtom 0 sa vynechajú; nič = výskyt sa nevloží (`bezMiesta`, vzor k14).
  `VyskytStartu.ak` – výskyt sa vloží, iba ak podmienka platí nad voľbami **po** ostatných výskytoch štartu (Skrinka pre
  dátové rozvody iba pri internete, Trojfázový prívod iba pri doske). `RychlyStart.bezMiesta` – veta stíšenej karty,
  keď štart nemá čo pridať pre chýbajúce miestnosti (inak dnešné „Najprv pridajte …“).
- `Odporucanie.aj` – klik pridá `vyskyt` (alebo zapne dlaždicu) **a** výskyty `aj` jedným `pridajZoStartu` (jedna
  dávka, jedno Vrátiť); odhad na tlačidle = súčet dlaždíc `dlazdica` + `aj` („Pridať oboje · 711,70 €“). Dnes
  odporúčanie pridá iba jednu dlaždicu (`startOdporucania` skladá štart s jediným výskytom) – **overené: nejde**.
- `predajZCennika` + `SnimkaCeny.predaj` – §3.3. `zlucitRiadky` + `zlozenie` – §3.4.
- `StavSucasti.krat` / `delitel` – prepis čísla pravidla pre tento výskyt (iba pri `Sucast.upravitelna` a pravidle
  `hlavne` **s `krat`** alebo `kusyDlazdic` **s `delitel`**); chýba = z definície. Výsledok to nesie v `naKus` /
  `zDlazdic.delitel` (`upravene`, `povodne` pre štítok „upravené · pôvodne 1 na 4“). `upravitelna` pri `hlavne` bez
  `krat` (01 „Skrátenie dverí“) ďalej prepisuje celkové množstvo (`StavSucasti.mnozstvo`) – 01 bez zmeny.

**[Rozhodnutie R4 – zjednotenie]** `StavSucasti.mnozstvo` (01) je **celkové** množstvo – pri zásuvke by po pridaní
26. kusu ostalo 100 m. `PrepisSpotreby` (02) je prepis spotreby na jednotku základu po variantoch a jeho „Uložiť do
Správy“ (`druh: 'spotreba'`) zapisuje iba do pravidla `spotreba`. Najmenšie zjednotenie: **jedno pole na výskyte
podľa pravidla** (`krat` / `delitel` vedľa dnešného `mnozstvo`) a **jedna nová vetva „Uložiť do Správy“
`druh: 'pravidlo'`** (`{ dlazdica, sucast, krat | delitel }` → nová revízia s novým číslom v pravidle súčasti, vzor
`ulozSpotrebuDoDefinicie`). `ako` (02) sa nemení – variantná spotreba je iný pojem.

### 2.4 Zod schémy (čo kde pribudne)

| Súbor | Schéma | Zmena |
|---|---|---|
| `lib/konfigurator/dynamicky/definicia.ts` | `krokSchema` | `zobrazenie: z.literal('mriezka').optional()`, `suhrnRiadkov: z.strictObject({ znacka: znackaSchema, nadpis: neprazdny(80), veta: text(200) }).optional()`; odporúčanie `aj: z.array(vyskytStartuSchema).max(5).optional()` |
| tamže | `dlazdicaSchema` | `zvycajne: z.strictObject({ pravidla: z.array(z.strictObject({ znacka: znackaSchema, pocet: celé0až99 })).max(20), inak: celé0až99 }).optional()`, `tvary: z.tuple([neprazdny(40) ×3]).optional()` |
| tamže | `pravidloSucastiSchema` | `kusyDlazdic`: `delitel: celé1až999.optional()`, `zRiadkov: z.literal(true).optional()` |
| tamže | `podmienkaStavuSchema` | `{ dlazdica: id, ak: podmienkaVyskytuSchema.optional() }` (strictObject s voliteľným `ak`) |
| tamže | `vyskytStartuSchema` | `mnozstvo` + `z.strictObject({ druh: z.literal('zvycajne') })`; `ak: podmienkaStavuSchema.optional()` |
| tamže | `definiciaSchema` | `zlucitRiadky`, `predajZCennika: z.boolean().optional()`; rýchly štart `bezMiesta: neprazdny(120).optional()` |
| `lib/operacie/schemy-konfiguratora.ts` | `stavSucastiSchema` | `krat: kladneMnozstvo().optional()`, `delitel: celé1až999.optional()` |
| tamže | snímka cien | `predaj: cena().optional()` |
| tamže | `vyskytSchema.id` | zakázať tvar `^k-` (zlúčený kľúč `k-<uuid>:…` sa nesmie zraziť s výskytom – dnes ho klient nikdy nevytvorí, `crypto.randomUUID()`) |
| `lib/konfigurator/dynamicky/ulozenie.ts` | `vstupUlozeniaDoSpravySchema` | nový člen `druh: 'pravidlo'` `{ dlazdica, sucast, krat: kladneMnozstvo.nullable(), delitel: celé.nullable() }` |

**[Narazí na kód]** `lib/operacie/konfig.ts` (`normalizujVyskyt` a kanonický tvar súčastí) skladá výskyt pole po poli –
`krat` a `delitel` musí doplniť (kanonické číslo), inak by ich `konfig.nastav` potichu zahodil (to isté varovanie ako
návrh 02 §2.3 a 03 §2.3). Prázdne rozmiestnenie `{ miestnosti: {}, inde: '0' }` schéma už pustí (`z.record` bez
minima) – overiť testom round-trip.

### 2.5 Validácia (`overDefiniciu`)

1. `zobrazenie: 'mriezka'` – krok má aspoň jednu vec; vec v mriežke má `opakovanie` (stĺpec „+ Pridať ďalšie …“) – inak
   upozornenie, nie chyba.
2. `zvycajne` – bez duplicitných značiek v pravidlách; iba pri zdroji `kusyVMiestnostiach`.
3. `kusyDlazdic.zRiadkov` – značku má aspoň jedna súčasť definície (`Sucast.znacky`); súčasť so `zRiadkov` značku, ktorú
   ráta, sama nemá a nemá ju ani žiadna súčasť s pravidlom `zRiadkov` (bez cyklov – §3.2 krok 5). Dnešné pravidlo
   „značky riadku patria iba do materiálu k práci“ (riadok 610) sa uvoľní: mimo skupiny smie mať súčasť značky,
   ktoré ráta niektoré `zRiadkov` alebo `Krok.suhrnRiadkov`.
4. `zlucitRiadky` ⇒ `prepisPodlaPolozky` (chyba „Zlučovanie riadkov potrebuje, aby prepísaná cena platila pre položku
   v celom konfigurátore.“) – inak by dve časti tej istej položky mali rôzne ceny a nezlúčili sa.
5. `Odporucanie.aj` – dlaždice existujú, sú iné ako `dlazdica`; `VyskytStartu.ak` – `overStav` nad dlaždicami definície;
   `mnozstvo: zvycajne` pri dlaždici bez `zvycajne` = chyba (vzor 03 §2.4 bod 8).
6. `PodmienkaStavu.ak` – `overVyskytu(dl, ak)` nad parametrami tej dlaždice.

### 2.6 Príklad: päť dlaždíc v schéme

`‹…›` = UUID položky cenníka s týmto názvom (seed ju dohľadá, §7). `vec`, `sucast`, `volba`, `vCena` (voľba
cenového parametra bez položky) ako v `lib/data/jadro/definicie/zdravotechnika.ts` (vec = `bezHlavnehoRiadku: true`,
`cena: ziadna`, MJ `ks`); `S(x)` / `MJ(x)` = sekcia / MJ položky cenníka z DB; `M` sa v 04 **nepoužije** – zlúčený riadok
nemá miestnosti v predmete a jeho predmet je názov položky zo snímky, `nazovRiadku` súčasti je iba záloha pre riadok
bez položky.

```ts
const riadok = (id: Id, nazov: string, polozka: string, x: Partial<Sucast> = {}) =>
  sucast({ id, nazov, nazovRiadku: [polozka], cena: { druh: 'katalog', katalog: `‹${polozka}›` }, sekcia: S(polozka), mj: MJ(polozka), ...x })
const novy: PodmienkaVyskytu = { parameter: 'co', je: ['novy'] }
const co = { typ: 'info', id: 'co', nazov: 'Čo sa robí', podmienka: null, predvolena: 'novy',
  volby: [volba('novy', 'Nový vývod', { neutralna: true }), volba('vymena', 'Iba výmena prístroja', { kratko: 'iba výmena' })] }
const stena = { typ: 'cena', id: 'stena', nazov: 'Do čoho sa osádza', podmienka: novy, predvolena: 'bet', pravidlo: null,
  ukazCenu: true, vlastna: null, volby: [vCena('bet', 'Betón alebo panel', { neutralna: true }), vCena('sdk', 'Sadrokartón', { kratko: 'sadrokartón' })] }
const krabica = (k = 'krabica') => [   // spoločné tri riadky nového vývodu (zásuvka, vypínač, internet, TV)
  riadok(k, 'Krabica', 'krabičky univerzálne', { podmienka: novy, znacky: ['krabica'] }),
  sucast({ id: 'otvor', nazov: 'Otvor pre krabicu', nazovRiadku: ['Otvor pre krabicu'], podmienka: novy, sekcia: S('vykruženie otvoru pre inštalačnú krabicu do betónu'),
    cena: { druh: 'podlaParametra', parameter: 'stena', volby: { bet: '‹…do betónu›', sdk: '‹…do sadrokartónu›' }, pravidlo: null, inak: null } }),
  riadok('osadenie', 'Osadenie krabice', 'osadenie krabičiek do muriva', { podmienka: novy }) ]

// 1) Zásuvky – stĺpec mriežky, zvyčajné počty, kábel 4 m na kus (upraviteľný), značka pre ističe
const zasuvky = vec({ id: 'zasuvky', nazov: 'Zásuvky', ikona: 'zasuvka', znacky: ['zasuvka'], tvary: ['zásuvka', 'zásuvky', 'zásuviek'],
  mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [] }, opakovanie: { pridatText: 'ďalšie zásuvky s iným nastavením' },
  zvycajne: { pravidla: [['wc', 0], ['kupelna', 2], ['mokra', 0], ['kuchyna', 7], ['obyvacka', 6], ['izba', 4], ['chodba', 2]].map(([znacka, pocet]) => ({ znacka, pocet: String(pocet) })), inak: '1' },
  parametre: [co, stena],
  sucasti: [ ...krabica(),
    riadok('pristroj', 'Prístroj zásuvky', 'Prístroj zásuvky s clonkami'), riadok('kryt', 'Kryt zásuvky', 'Kryt zásuvky s clonkami'),
    riadok('ramcek', 'Rámček', 'Rámček 1-násobný'), riadok('montaz', 'Montáž zásuvky', 'montáž zásuviek'),
    riadok('kabel', 'Kábel k zásuvke', 'CYKY 3Cx2,5', { podmienka: novy, mnozstvo: { druh: 'hlavne', krat: '4' }, upravitelna: true, znacky: ['kabel'] }) ] })

// 2) Vypínače – typ mení prístroj, kryt aj montáž (cena podľa parametra typu info)
const typ = (mapa: Record<string, string>) => ({ druh: 'podlaParametra', parameter: 'typ', volby: mapa, pravidlo: null, inak: null }) as const
const vypinace = vec({ id: 'vypinace', nazov: 'Vypínače', ikona: 'vypinac', tvary: ['vypínač', 'vypínače', 'vypínačov'], /* zvyčajné 1·1·1·2·2·2·2 / inak 1 */
  parametre: [co, stena, { typ: 'info', id: 'typ', nazov: 'Typ', podmienka: null, predvolena: 'c1', volby: [volba('c1', 'Jednoduchý', { neutralna: true }),
    volba('c5', 'Sériový – dve svetlá', { kratko: 'sériový' }), volba('c6', 'Schodiskový – z dvoch miest', { kratko: 'schodiskový' }), volba('c66', 'Dvojitý schodiskový', { kratko: 'dvojitý schodiskový' })] }],
  sucasti: [ ...krabica(),
    sucast({ id: 'pristroj', nazov: 'Prístroj vypínača', cena: typ({ c1: '‹Prístroj spínača č. 1 jednopólový›', c5: '‹… č. 5 sériový›', c6: '‹… č. 6 striedavý›', c66: '‹Prístroj spínača›' }), /* sekcia Zásuvky */ }),
    sucast({ id: 'kryt', nazov: 'Kryt vypínača', cena: typ({ c1: '‹Kryt spínača 1-tlačidlový›', c5: '‹Kryt spínača›', c6: '‹Kryt spínača 1-tlačidlový›', c66: '‹Kryt spínača›' }) }),
    riadok('ramcek', 'Rámček', 'Rámček 1-násobný'),
    sucast({ id: 'montaz', nazov: 'Montáž vypínača', cena: typ({ c1: '‹montáž vypínačov 1 a 5›', c5: '‹montáž vypínačov 1 a 5›', c6: '‹montáž vypínačov 6›', c66: '‹montáž vypínačov 6+6›' }) }),
    riadok('kabel', 'Kábel k vypínaču', 'CYKY 3x1,5 O', { podmienka: novy, mnozstvo: { druh: 'hlavne', krat: '3' }, upravitelna: true, znacky: ['kabel'] }) ] })

// 3) Svetlá – svietidlo s cenou montáže na čipe, „Bez montáže“ = riadok nie je
const svetla = vec({ id: 'svetla', nazov: 'Svetlá', ikona: 'svetlo', znacky: ['svetlo'], tvary: ['svetlo', 'svetlá', 'svetiel'], /* zvyčajné 1·3·1·3·2·2·3 / inak 1 */
  parametre: [{ typ: 'cena', id: 'svietidlo', nazov: 'Svietidlo', podmienka: null, predvolena: 'strop', pravidlo: null, ukazCenu: true, vlastna: null,
    volby: [vCena('strop', 'Stropné', { neutralna: true }), vCena('zaves', 'Závesné'), vCena('nast', 'Nástenné'), vCena('pris', 'Stropné prisadené'), vCena('bez', 'Bez montáže – iba vývod')] }],
  sucasti: [ riadok('kabel', 'Kábel k svetlu', 'CYKY 3Cx1,5', { mnozstvo: { druh: 'hlavne', krat: '5' }, upravitelna: true, znacky: ['kabel'] }),
    sucast({ id: 'montaz', nazov: 'Montáž svietidla', podmienka: { nie: { parameter: 'svietidlo', je: ['bez'] } },
      cena: { druh: 'podlaParametra', parameter: 'svietidlo', volby: { strop: '‹montáž a zapojenie stropného svietidla›', zaves: '‹…závesného, stropného…›', nast: '‹…nástenného, prisadeného…›', pris: '‹…stropného, prisadeného…›' }, pravidlo: null, inak: null } }) ] })

// 4) Nový rozvádzač – vypínač, ističe dopočítané z vecí so značkou s deliteľom (nahor), RCD 2 upraviteľné
const rozvadzac = vec({ id: 'rozvadzac', nazov: 'Nový rozvádzač', ikona: 'rozvadzac', mj: 'set', mnozstvo: { druh: 'vypinac' },
  sucasti: [ riadok('vyroba', 'Osadenie a výroba rozvádzača', 'osadenie a výroba rozvádzača'), riadok('skrina', 'Skriňa rozvádzača', '24 modulová ovrchová skriňa'),
    riadok('b16', 'Ističe zásuvkových okruhov', 'B16', { upravitelna: true, mnozstvo: { druh: 'kusyDlazdic', znacka: 'zasuvka', tvary: ['zásuvka', 'zásuvky', 'zásuviek'], delitel: '4' } }),
    riadok('b10', 'Ističe svetelných okruhov', 'B10', { upravitelna: true, mnozstvo: { druh: 'kusyDlazdic', znacka: 'svetlo', tvary: ['svetlo', 'svetlá', 'svetiel'], delitel: '6' } }),
    riadok('rcd', 'Prúdové chrániče', 'RCD 40/1', { mnozstvo: { druh: 'hlavne', krat: '2' }, upravitelna: true }), riadok('hreben', 'Prepojovací hrebeň', 'hrebeň prepojovací 1F'),
    riadok('nzb', 'N zbernice', '"N" zbernice', { mnozstvo: { druh: 'hlavne', krat: '2' } }),
    riadok('podr', 'Drobný materiál rozvádzača', 'podružný materiál', { sekcia: 'Rozvádzač' }) ] })   // sekcia výslovne (§7.1 bod 4)

// 5) Pomocný materiál – sadra jedna na každé 3 krabice, ktoré naozaj vznikli
const pomocny = vec({ id: 'pomocny', nazov: 'Pomocný materiál', ikona: 'balik', mj: 'set', mnozstvo: { druh: 'vypinac' },
  sucasti: [ riadok('drobny', 'Drobný materiál', 'podružný materiál'), riadok('pena', 'Montážna pena', 'nehorľavá montážna pena'),
    riadok('sadra', 'Sadra', 'sádra inštalatérska', { upravitelna: true, mnozstvo: { druh: 'kusyDlazdic', znacka: 'krabica', tvary: ['krabica', 'krabice', 'krabíc'], delitel: '3', zRiadkov: true } }) ] })
```

(Zvyčajné počty vypínačov a svetiel sú v tabuľke §7.2.) Ističe „podľa značky dlaždice“ (`zasuvka`, `svetlo`) rátajú **všetky stĺpce** vrátane „Iba výmena“ (ukážka);
sadra „podľa značky riadku“ iba krabice, ktoré vznikli.

---

## 3. Generátor

### 3.1 Vstup a nové čisté funkcie

`VstupGenerovania` sa **nemení**. Nové čisté funkcie (engine, 100 % pokrytie):
- `lib/kalkulacia/konfigurator/kusy.ts`: `zvycajnyPocet(z: ZvycajnePocty, m: MiestnostKusu): number`,
  `rozdelenieZvycajne(dl, miestnosti, vyber?)`, `prazdneMiestnosti(definicia, konfig, krok, miestnosti): string[]`
  (riadok mriežky celý prázdny – žiadny výskyt vecí kroku tam nemá kus), `sucetKusov(v: Vyskyt): Cislo`
  (bez miestností – súčet čísel rozmiestnenia).
- `lib/kalkulacia/konfigurator/zlucenie.ts` *(nový)*: `zlucRiadky(definicia, riadky, konfig)`, `klucZluceneho(katalog,
  sekcia)`, `castiRiadkov(gen): GenerovanyRiadok[]` (zlúčené riadky späť na časti – pre sumy vecí, krokov a odhad).
- `lib/kalkulacia/konfigurator/ceny.ts`: `poliaCeny(…, predajZCennika = false)` (§3.3).

### 3.2 Algoritmus `generujModul` (iba nové kroky; ostatné ako návrh 01 §4.2, 02 §3.2, 03 §3.2)

1. **Príprava** ako dnes. Výskyt veci s prázdnym rozmiestnením je pripravený (q = 0, súčasti s množstvom 0, žiadny
   riadok) – rozhranie z neho kreslí stĺpec a „Z čoho sa skladá“ (cena za kus z `cenaJednehoKusu`).
2. **Kusy dlaždíc so značkou** (`kusyZnaciek`) ako 03 – N pre pravidlá **bez** `zRiadkov`.
3. **Riadky všetkých výskytov** (`vyrobVyskyt`) v poradí definície; súčasť `kusyDlazdic` bez `zRiadkov` má množstvo
   ⌈N ÷ d⌉ (d = `StavSucasti.delitel ?? pravidlo.delitel ?? 1`, nahor, decimal.js `ROUND_CEIL` na celé); `hlavne` má
   q × (`StavSucasti.krat ?? pravidlo.krat ?? 1`); súčasti so `zRiadkov` sa v tomto prechode **odložia** (množstvo
   zatiaľ 0, riadok nevznikne).
4. **Riadky so značkou** – pre každú značku pravidiel `zRiadkov`: N = Σ množstiev častí z kroku 3, ktorých súčasť má
   `znacky ∋ znacka` (iba vzniknuté riadky).
5. **Dopočítanie odložených** – výskyty so súčasťou `zRiadkov` sa vyrobia znova s N z kroku 4 a ich riadky nahradia
   riadky z kroku 3 na tom istom mieste (poradie sa nemení). Bez cyklov: riadok `zRiadkov` sám do N nevstupuje
   (overDefiniciu §2.5 bod 3), preto stačí jeden prechod; poradie krokov definície nerozhoduje.
6. **Ceny riadku** (`poliaCeny`) – pri `predajZCennika` riadok s vlastnou cenou položky ide ako `own` (§3.3).
7. **Zlúčenie** (iba `zlucitRiadky`, §3.4) – riadky s položkou cenníka sa zlúčia; `VysledokVyskytu.riadky` ostáva
   zoznam **kľúčov častí** (tak ako dnes), `VysledokGenerovania.riadky` sú zlúčené riadky v poradí prvej časti.
8. **Sekcia** ako dnes: súčasť → dlaždica → krok; seed dá súčastiam sekciu položky cenníka (§7.1).

**Bez zlučovania a bez nových polí je výstup 01 – 03 bajtovo rovnaký** (kroky 4, 5, 7 sa nevykonajú, pole
`vlastnaPrirazka` a `zlozenie` vo výstupe nie je, kľúče sa nemenia).

### 3.3 Predajná cena z cenníka (R7)

**Čo ukázal kód.** Predaj sa v aplikácii **nikde** neberie z cenníka:
- generátor: `poliaCeny` → `inherit` (nákup × (1 + prirážka modulu)), `list`, pri prepise `fixed`; `SnimkaCeny` predaj
  nenesie (`cenyKatalogovDb` v `lib/data/jadro/definicie.ts` číta iba nákup, cenník, rabat);
- **starý generický konfigurátor** pri vložení položky (`pridanieZCennika` → `polozkaZCennika` → `cenyPolozky` v
  `lib/cennik/cena.ts`): `list`, inak `inherit` s nákupom – `predaj_mj` **ignoruje**;
- Správa → Cenník (`zostav` v `lib/data/sprava/cennik.ts`, `CenaPolozky.tsx`): „Predaj / MJ pri prirážke 10 %“ =
  `predajCennika(cena, prirážka modulu)`, aj v histórii cien (`predajZaznamu`); formulár novej ceny `predaj_mj`
  nezapisuje;
- `katalog_cena.predaj_mj` je podľa schémy „predajná cena, za ktorú sa položka reálne predala (história zákaziek)“ –
  zapisuje ju seed vzoru (výsledok enginu nad Excelom, kde je sekcia 38 % importovaná ako `own` – `lib/import/harok.ts`
  krok 8), „Uložiť do cenníka“ zo zákazky a „Uložiť do Správy“.

**[Rozpor R7]** „Drž sa pravidla starého konfigurátora“ a „riadok musí mať predaj podľa cenníka (1,2112)“ sa vylučujú:
pravidlo starého konfigurátora dá **0,9655**. Najbližšie existujúce pravidlo, ktoré dá 1,2112, je **import Excelu**
(položka s inou prirážkou než hárok = `own`). Odporúčam:

1. **Voľba definície `predajZCennika`** (Správa: „Predaj podľa cenníka – položky s vlastnou cenou si ju nechajú“),
   seed ju zapne iba v 04 → 01 – 03 bajtovo bez zmeny aj pri dátach, ktoré som nevidel (Excel má aj v 02 sedem
   položiek s inou prirážkou než hárok – YTONG, DULUX – §10 bod 1).
2. **Snímka** `SnimkaCeny.predaj` = `predaj_mj` platného záznamu, **iba** keď záznam nemá cenníkovú cenu, má nákup > 0
   a `round4(nákup × (1 + predvolená prirážka modulu))` ≠ `predaj_mj` (položka s vlastnou cenou). `cenyKatalogovDb`
   dostane prirážku modulu; `snimkaVolieb` pole `predaj` vynechá pri definícii bez `predajZCennika` (ako `nazov`) –
   uložené voľby 01 – 03 sa nezmenia ani o bajt.
3. **Riadok** pri `predajZCennika`, bez prepisu a so `snimka.predaj` = `rezim: 'own'`, `nakupMj` ako dnes,
   `vlastnaPrirazka = round10(predaj ÷ nákup − 1)` (stĺpec `podiel`, 10 desatinných miest). Predaj / MJ v engine
   = 1,21119999… → **súčty na cent ako ukážka**. **Nie** `own` s presnou prirážkou 0,38: nákup × 1,38 = 1,211226
   (Excel), čo dá Kompletnú **2 969,41 €** a Iba výmenu **451,70 €** namiesto 2 969,40 / 451,69 (prepočítané –
   `…/podklady/k15/calc/own.py`). **Nie** `fixed`: Kontrola pred odoslaním rozpozná prepísanú cenu podľa
   `rezim === 'fixed'` (`lib/kalkulacia/kontroly.ts:77`) – päť položiek „príklad“ by stratilo upozornenie.

| Situácia | Správanie s návrhom |
|---|---|
| zmena prirážky modulu v zákazke | riadky `inherit` sa prepočítajú, riadky s vlastnou cenou nie (ako položky `own` z Excelu a riadky `list`) |
| prepis ceny v zákazke (`PoleCeny`) | ako dnes `fixed` pod `k-<uuid>`; „pôvodná“ vráti `own` |
| „príklad“ (5 nových položiek) | seed zapíše nákup aj `predaj_mj` = round4(nákup × 1,38) → riadok `own`, štítok „príklad“ aj upozornenie pred odoslaním fungujú |
| Admin zmení cenu v Správe → Cenník | nový záznam **nemá `predaj_mj`** → položka dostane prirážku modulu (stratí 38 %) – **[Otvorené]** §10 bod 1: odporúčam, aby formulár novej ceny položky s vlastnou cenou zachoval jej prirážku (zapíše `predaj_mj = round4(nový nákup × (1 + vlastná))` a povie to vetou „Predaj bude 1,31 € – položka má vlastnú prirážku 38 %“), S, balík B2 |
| „Uložiť do Správy“ zo zákazky | pri položke s vlastnou cenou: nákup ostane zo snímky, `predaj_mj` = zadaný predaj (dnes by sa nákup dopočítal z predaja prirážkou modulu – zmenil by sa nákup dodávateľa); inak ako dnes |
| ponuka, PDF, XLSX | `own` je bežný režim: PDF predaj / MJ zaokrúhli `lib/klient/zostav.ts` na 4 miesta (1,2112), XLSX vzorec F × (1 + prirážka) (`lib/export/xlsx/zosit.ts:280`) |

Rozhranie: `riadokCeny` a `predajKatalogu` (pohlad), náhľad Správy (`lib/sprava/definicia/nahlad.ts`) a odhady volajú
`poliaCeny` s tou istou voľbou – cena v poli, na čipe aj „od X € za kus“ je 1,2112.

**Ktorých cenníkov sa to týka** (vzorový Excel; počty v DB po zlúčení variantov podľa koordinátora, mnou **neoverené**):
Elektroinštalácia 14 riadkov × 1,38 + hrebeň `fixed` (v DB 8 položiek); Batérie / sanita 34 riadkov s pevnou cenou
(DB 32); Dvere 6 pevných + 7 s inou prirážkou (DB 7); Podlaha 1 pevná + 3 rôzne (DB 4); Elektrospotrebiče 4 zo 7;
Kovovýroba 1; Mobiliár 3 pevné; Svietidlá 3 pevné; **Stavba – materiál 7 položiek × 1,1 pri hárku × 1,0** (v 02
s prirážkou modulu 10 % zrejme bez rozdielu – neoverené). Pri ďalších konfigurátoroch stačí zapnúť `predajZCennika`.

### 3.4 Zlúčené riadky (R8)

**Pravidlo** (`zlucRiadky`, iba `zlucitRiadky`): riadky **s položkou cenníka**, ktoré nie sú z vlastnej položky
zákazky, sa zoskupia podľa `(katalogPolozkaId, sekcia, mj, rezim, nakupMj, pevnaCena, cennikovaCena, rabat,
vlastnaPrirazka)`. Skupina = jeden riadok:
- `konfigKluc = k-<uuid položky>:<sekcia>` – sekcia ako slug (bez diakritiky, malé písmená, nealfanumerické → „-“, najviac
  60 znakov: `zasuvky-a-vypinace`, `montaz-svietidiel-a-pripojenie-inych-spotrebicov` = 48). **Stabilný** – nezávisí od
  toho, koľko a ktoré veci sa skladajú; **zlúčený kľúč dostane aj skupina s jedinou časťou** (pridanie ďalšej veci tak
  nezmení id riadku ani jeho poznámky). Prejde `RE_KONFIG_KLUC` aj CHECK `polozka_konfig_kluc_check`.
- `predmet` = názov položky cenníka zo snímky (`SnimkaCeny.nazov` – `snimkaVolieb` ho pri `zlucitRiadky` nechá pri
  všetkých položkách; chýba = predmet prvej časti), bez miestností; `mnozstvo` = Σ častí (každá na 2 desatinné miesta –
  súčet presný); ceny skupiny; `krok`, `dlazdica`, `vyskyt`, `sucast` = prvej časti (poradie, skok „bez ceny“);
  `zlozenie` = časti.
- Ďalšia skupina s **tou istou** položkou a sekciou, ale iným poľom ceny (iba bez `prepisPodlaPolozky` alebo pri
  príplatkoch – v 04 nenastane) ostane nezlúčená s kľúčmi častí; rovnaký slug dvoch rôznych sekcií (líšia sa iba
  diakritikou) dostane „-2“ podľa poradia – deterministicky.
- Riadky bez položky (vlastná voľba, vlastná položka bez cenníka) sa nezlučujú.

**Sumy vecí, krokov a odhady.** Dnes `suhrny` (pohlad) a `odhadVolieb` sčítajú riadky podľa `konfigKluc` výskytu – pri
zlúčení by suma Zásuviek zahŕňala aj krabice vypínačov. Nové: `castiRiadkov(gen)` vráti časti ako riadky s cenami
zlúčeného riadku (rovnaké polia ceny – podmienka skupiny), engine ich spočíta (Σ qᵢ × p = (Σ qᵢ) × p, riadky sa
nezaokrúhľujú) → sumy stĺpcov („25 ks · 743,57 €“), krokov (Miestnosti 1 631,56) a „Pridať · 443,08 €“ sedia s
rozpočtom. Počet položiek (34) = počet zlúčených riadkov (`modul.pocetPoloziek` nad `gen.riadky`).

| Kde | Čo to znamená |
|---|---|
| **strážca** (`overenie.ts`) | bez zmeny – porovnáva množinu `konfigKluc` a `POLIA_GENEROVANE` s `generujModul`; zlúčený riadok je bežný riadok |
| **zosúladenie** (`zosuladenie.ts`) | bez zmeny – zlúčený kľúč si drží id, mení sa `mnozstvo`; sekcia sa páruje podľa názvu (`klucSekcie`) |
| **Vrátiť** | bez zmeny (`aplikujDavku` vyrobí inverziu) |
| **✕ v rozpočte naživo** | UKS 7 (prednosť pred R8): ✕ zlúčeného riadku vypne súčasť vo **všetkých** častiach (`prepniSucast` za každú časť; časť hlavného riadku odoberie výskyt) – jedna zmena volieb, jedna dávka, jedno Vrátiť; oznam „Odobraté: krabičky univerzálne – pri zásuvkách, vypínačoch a internete“. Jadro to unesie: `odoberRiadok(konfig, kluc, zlozenie?)` dostane časti z `gen` |
| **prepis ceny** | `prepisPodlaPolozky` (zapnuté v 04) – jeden kľúč `k-<uuid>` pre všetky časti, skupina ostáva jedna |
| **skok z Ponuky / Kontroly** (`cielPolozky` v `lib/konfigurator/skoky.ts`) | dnes rozoberie kľúč na výskyt → pri `k-…` výskyt nenájde a skočí do tabuľky. Nové: pri kľúči `k-` výskyt prvej časti (generovanie z `definicie` v `moznosti`) – S |
| **názov súčasti v ozname ✕** (`RozpocetNazivo.tsx:51`) | pri zlúčenom riadku `predmet` |
| **pôvodné položky starších zákaziek** | bez zmeny – riadky bez `konfigKluc` sa nezlučujú ani nemenia; zlúčené riadky idú do tých istých sekcií podľa názvu (aj vedľa pôvodných – ako 01 – 03) |
| **Kontrola súvislostí** (`lib/ai/suvislosti.ts`, k12) | pravidlá elektro („Zásuvky a vypínače majú rámčeky a montáž“, „Svietidlá majú montáž“) hľadajú predmet – zlúčený predmet = názov položky, pravidlá sa splnia; „Pridať prácu“ sa pri dlaždici bez hlavného riadku neponúkne (ako 03) |

**[Lacnejšia cesta – iba pre rozhodnutie, neodporúčam]** zlučovať iba v rozpočte naživo (pohľad), riadky zákazky
nechať po častiach: jadro sa nemení, ale **stratí sa** zhoda s ukážkou v Ponuke a PDF (krabice 4×, každá s
miestnosťami), počet „34 položiek“ (bolo by ~60) a Iba výmena „8 položiek“ (9); ponuka nevyzerá ako doterajšie ponuky
firmy (jedna položka = jeden riadok). Úspora ~250 riadkov kódu. Odporúčam plné zlúčenie.

### 3.5 Hraničné prípady

| Prípad | Správanie |
|---|---|
| 0 kusov v celej veci | žiadny riadok; dopočítané ističe 0 → riadok nevznikne, veta „Zatiaľ žiadne zásuvky – dopočítajú sa, keď ich pridáte.“ |
| prázdny výskyt (stĺpec 0 ks) | pripravený, q = 0, žiadny riadok; vec sa neráta ako pridaná (§4.3) |
| zaniknutá miestnosť | kusy pod „Inde“ ako 03 (`kusyVyskytu`); zlúčené riadky nemajú miestnosti – predmet sa nemení |
| dva výskyty s rôznymi voľbami | betón a sadrokartón: otvory sú dve položky → dva riadky; krabice jedna položka → jeden riadok s dvoma časťami |
| prepis ceny pri zlúčenom riadku | `k-<uuid>` platí pre všetky časti → riadok `fixed`, ostáva jeden |
| položka bez ceny (TV krytka) | zlúčený riadok „bez ceny“, rozpočet „1 položka bez ceny“, skok na prvú časť (`cena:<výskyt>:<súčasť>`) |
| zákazka bez miestností | mriežka má iba riadok „Inde“, pás návrhu sa neukáže, štarty so `zvycajne` majú vec v `bezMiesta` |
| deliteľ prepísaný na 5 pri 29 zásuvkách | ⌈29/5⌉ = 6, štítok „upravené · pôvodne 1 na 4“ |
| `zRiadkov` a vypnutá krabica (✕ krabíc) | krabice nevznikli → sadra 0 → riadok nevznikne |
| položka s vlastnou cenou a príplatok | nákup × koeficient, `own` s tou istou prirážkou (v 04 príplatky nie sú) |

### 3.6 Zlatá sada 04 (kontrolné čísla ukážky, prepočítané `sumy.mjs` – sedia)

Za kus: zásuvka nový betón 29,74 / sadrokartón 23,14 / výmena 10,71 · vypínač 26,60 / 27,98 / 27,22 / 28,93 (výmena
10,92 / 12,30 / 11,54 / 13,25; sadrokartón o 6,60 menej) · svetlo 22,83 / 19,20 / 4,68 · internet 67,87 (sdk 61,27) ·
doska 77,11 · ventilátor 21,62 · LED 24,20 · TV 14,98 + krytka bez ceny. Rozvádzač 25/16 = 443,08, 0/0 = 405,68, 7/3
= 416,90 · prívod 310,75 · pospojovanie 16,50 · pomocný 40 krabíc 44,46, bez krabíc 29,37.
**Kompletná** nad 7 miestnosťami šablóny (Chodba so značkou `chodba`): **2 969,40 € / 34 položiek** (presne
2 969,4041); sekcie Materiál 369,62 · Rozvádzač 185,68 · Zásuvky a vypínače 271,41 · Práce 1 852,29 · Svietidlá 290,40;
kroky 1 631,56 · 0 · 462,88 · 764,50 · 110,46. **Iba výmena** 451,69 € / 8 (Rámček zlúčený zo zásuviek a vypínačov
37 ks). **Kuchyňa** 717,73 € / 21.
Pozor: nad **vzorovou zákazkou** a staršími zákazkami (Chodba bez značky `chodba` → „inak“ 1 / 1 / 1 / 0) vyjde
Kompletná inak – zlatá sada musí bežať nad miestnosťami **šablóny po seede** (§7.4).

### 3.7 Čo testovať (`zlucenie.test.ts`, `elektro.test.ts`, `generuj.test.ts`, `kusy.test.ts`, `ceny.test.ts`)

1. **01 – 03 bez zmeny:** `snimka-0102.test.ts` + nový `snimka-03.test.ts` (§9.1 krok 0) zelené bez prepísania
   odtlačkov; zlaté sumy 01 (11 478,86 €), 02 (1 244,32 €), 03 (3 008,17 €).
2. Zlatá sada §3.6 nad syntetickou definíciou 04 (`lib/testy/elektroinstalacia.ts` – preklad názvov na pevné id,
   snímka s `predaj` pri 8 + 5 položkách): každý súčet na kus, tri štarty, sekcie, kroky, 34 / 8 / 21 riadkov.
3. Deliteľ: 25 → 7, 29 → 8, prepis 5 → 6, 0 → bez riadku; `zRiadkov`: 40 krabíc → 14, výmena → 0, vypnutá krabica → 0;
   poradie krokov definície nerozhoduje; súčasť `zRiadkov` do N nevstupuje.
4. Zlúčenie: kľúč stabilný pri pridaní / odobratí veci, skupina s jednou časťou má zlúčený kľúč, rôzne ceny = dve
   skupiny, slug a kolízia „-2“, `castiRiadkov` = pôvodné časti, Σ častí = riadok.
5. Predaj: `own` s 10-miestnou prirážkou dá predaj ± 1e-10 a súčty na cent; bez `predajZCennika` `inherit`; prepis
   `fixed`; „príklad“ `own`; `cenaPriklad` (kontroly) nájde 5 položiek.
6. Zvyčajné počty nad šablónou (25 / 12 / 16 / 3), WC so značkami `mokra, izba` (staršia zákazka) = 0 / 1 / 1 / 0,
   Kúpeľňa (`mokra, kupelna, izba`) = kupelna, Kuchyňa (`kuchyna, izba`) = kuchyna, Balkón = inak.
7. Determinizmus a náhodné voľby (`nahodne.test.ts`) s prázdnymi výskytmi, zaniknutými kódmi a prepisom `krat`.

---

## 4. Operácie, ukladanie, strážca, Vrátiť, zmena miestností

### 4.1 Operácie a ukladanie

- **Nová operácia netreba.** Voľby 04 sú `konfig.nastav`, riadky `polozka.*`, sekcie `sekcia.pridaj`; nové polia výskytu
  v kanonickom tvare (§2.4).
- **Strážca a zosúladenie bez zmeny** (§3.4); 04 nie je závislý modul (`zdrojeDefinicie(def04) = []`).
- **Vrátiť** – každý klik, napísané číslo (jedna značka histórie za jedno písanie – `PoleCisla`), „Vyplniť zvyčajné
  počty“, rýchly štart aj odporúčanie = jedna dávka.

### 4.2 Nové a zmenené akcie (`lib/konfigurator/dynamicky/akcie.ts`)

| Akcia | Čo robí |
|---|---|
| `nastavKusyVMiestnosti(k, konfig, id, vyskyt \| null, kod \| null, n)` *(nová, všeobecná)* | počet kusov na mieste (null = „Inde“) presne na `n` (0 – 9 999), najprv `zlucZaniknute`. `vyskyt: null` = stĺpec bez výskytu: zapne dlaždicu s novým výskytom s predvolenými voľbami (zapamätaný výskyt vypnutej veci nahradí – ako `pridajKusy` k14). V mriežke pri 0 výskyt ostane. Meno: `nastavKusy` už existuje pre zdroj `kusy` (riadok 251) |
| `pridajKus` / `uberKus` | ostávajú (03 a agent); v mriežke volá rozhranie `nastavKusyVMiestnosti(n ± 1)`. `uberKus` mimo mriežky so svojou dnešnou vetvou „posledný kus vypne dlaždicu“, v mriežke posledný kus výskyt **nezruší** (R2) |
| `pridajVyskyt` | v mriežke nový výskyt **bez kusu** (`rozmiestnenie: { miestnosti: {}, inde: '0' }`) – nový stĺpec; inde ako dnes |
| `zvolParameter` na stĺpci bez výskytu | najprv založí prázdny výskyt (voľba sa zapamätá, kus nepribudne) |
| `odoberVyskyt` (✕ v hlavičke stĺpca) | bez zmeny – posledný výskyt dlaždicu vypne |
| `vyplnZvycajne(k, konfig, krok, kody?)` *(nová)* | do miestností `kody` (predvolene `prazdneMiestnosti`) pridá do **prvého** výskytu každej veci kroku so `zvycajne` jej zvyčajný počet (vec bez výskytu dostane nový, vypnutá sa zapne); miestnosti s počtom 0 sa preskočia. „Navrhnúť“ v riadku = to isté s jednou miestnosťou |
| `nastavCisloSucasti(konfig, id, vyskyt, sucast, krat \| delitel \| null)` *(nová)* | `StavSucasti.krat` / `delitel`; null = „pôvodné“ |
| `odoberRiadok(konfig, kluc, zlozenie?)` | pri zlúčenom kľúči vypne súčasť vo všetkých častiach (§3.4) |
| `pridajZoStartu` (`volby.ts`) | výskyt so `zvycajne` (§2.3), `VyskytStartu.ak` po ostatných výskytoch, „zapnutá s výskytom“ = vec s kusmi (prázdne výskyty štart nahradí); odporúčanie s `aj` |

### 4.3 Prázdny výskyt a „vec je pridaná“ (R2, UKS 12)

**Odporúčanie (najmenšia zmena):** prázdny výskyt **iba v kroku s mriežkou** (03 ostáva: „−“ pri poslednom kuse vypne
vec, editor 03 stĺpce nemá). Aby prázdny stĺpec neznamenal „niečo je pridané“, jedno pravidlo **„vec bez kusu sa
neráta ako pridaná“** v štyroch miestach:
- `platiStav` / `aktivneDlazdice` pre podmienky (odporúčania, detaily): vec je pridaná pri Σ kusov > 0;
- `bezVyskytu` (pohlad – rýchle štarty sa ukážu): bez pridanej veci a bez iného výskytu;
- `zapnutaSVyskytom` v `pridajZoStartu`: prázdne výskyty štart nahradí (Vrátiť ich vráti);
- `jeZapnuta` v `odporucaniaKroku` (cieľ odporúčania) – bez zmeny (cieľmi sú vypínačové dlaždice).

Generovanie (`aktivneDlazdice` pre výrobu) ostáva „zapnutá s výskytom“ – prázdny výskyt sa pripraví (q = 0), aby mal
editor výsledok. 03 sa zmena týka iba okrajovo (vec s 0 kusmi vie vzniknúť len z AI / skriptu) a riadky 03 sa
nemenia (snímka 03 to postráži). Uloženie: prázdny výskyt prejde schémou; **skript** (`vyskytStartu`) a **text pre
AI** (`textPracZakazky`) prázdne výskyty vynechajú; „Uložiť zákazku ako skript“ ich nespomína.

### 4.4 Zmena miestností

Ako 03 bez zmeny (§4.3 návrhu 03): kód miestnosti sa neopakuje (`kodyVoVolbach`), kusy odobratej miestnosti generátor
ráta pod „Inde“, prvá úprava výskytu ich zlúči (`zlucZaniknute` – volá ho aj `nastavKusyVMiestnosti`), oznam
„Odobratá miestnosť … – N kusov je teraz pod „Inde““ (`kusyVMiestnosti`). Nová miestnosť = nový prázdny riadok
mriežky s „Navrhnúť“. Pás a editor miestností ako 01 / 03 (§10.1 návrhu 03).

### 4.5 Práva

Bez zmeny: voľby mení, kto smie meniť zákazku; „Uložiť do Správy“ (cena, „na kus“, deliteľ) a odkaz „Zvyčajné počty“
vidí iba Admin; Čitateľ vidí mriežku na čítanie (bunky ako text, bez − / +).

### 4.6 Všetky miesta v kóde

| Súbor | Funkcia | Čo sa mení |
|---|---|---|
| `lib/kalkulacia/konfigurator/typy.ts` | typy | §2.2 |
| `…/konfigurator/generuj.ts` | `vyrobVyskyt`, `mnozstvoSucasti`, `kusyZnaciek`, `generujModul`, `aktivneDlazdice`, `platiStav`, `polozkaZRiadku` (`vlastnaPrirazka`) | §3.2, §4.3 |
| `…/konfigurator/zlucenie.ts` *(nový)* | `zlucRiadky`, `klucZluceneho`, `castiRiadkov` | §3.4 |
| `…/konfigurator/ceny.ts` | `poliaCeny`, `cenaSucasti` | §3.3 |
| `…/konfigurator/kusy.ts` | `zvycajnyPocet`, `rozdelenieZvycajne`, `prazdneMiestnosti`, `sucetKusov` | §3.1 |
| `…/konfigurator/podmienky.ts` | `platiPodmienkaStavu` (leaf s `ak`) | §2.3 |
| `…/konfigurator/volby.ts` | `rozmiestnenieStartu` (`zvycajne`), `konfigZRychlehoStartu`, `pridajZoStartu` (`ak`, `bezMiesta`, prázdne výskyty), `novyVyskyt` (prázdny v mriežke) | §4.2 |
| `…/konfigurator/odhad.ts` | `odhadVolieb` – sumy z `castiRiadkov` | §3.4 |
| `lib/konfigurator/dynamicky/definicia.ts`, `ulozenie.ts` | schémy, `overDefiniciu`, `druh: 'pravidlo'` | §2.4, §2.5 |
| `lib/operacie/schemy-konfiguratora.ts`, `konfig.ts` | `StavSucasti`, snímka `predaj`, id výskytu bez `k-`, kanonický tvar | §2.4 |
| `lib/konfigurator/dynamicky/akcie.ts` | §4.2 | §4.2 |
| `lib/konfigurator/dynamicky/zosuladenie.ts` | `snimkaVolieb` (`nazov` pri zlučovaní, `predaj` pri `predajZCennika`) | §3.3, §3.4 |
| `lib/konfigurator/dynamicky/pohlad.ts` | `suhrny`, `zoznamRozpoctu` (sekcie), `riadokCeny`, `bezVyskytu`, `odporucaniaKroku` (`aj`), `rychleStarty` (`bezMiesta`), nové `mriezka`, `pasZvycajnych`, `nazvyStlpcov`, `rozpisOdkial`, `suhrnRiadkovKroku`, `vetaDelitela` | §5 |
| `lib/konfigurator/skoky.ts` | `cielPolozky` pri kľúči `k-` | §3.4 |
| `lib/data/jadro/definicie.ts` | `cenyKatalogovDb(…, { prirazka })` – `predaj` | §3.3 |
| `lib/data/sprava/definicie.ts` | „Uložiť do Správy“ `pravidlo`, cena pri vlastnej cene položky | §6 |
| `lib/data/jadro/definicie-seed.ts`, `…/definicie/elektroinstalacia.ts` *(nový)*, `…/definicie/stavba-praca.ts` (`ZNACKY_MIESTNOSTI.Chodba`) | seed | §7 |
| `overenie.ts`, `lib/store/obchod.ts`, `lib/data/jadro/ukladanie.ts` | – | **bez zmeny** |

---

## 5. Rozhranie v zákazke (R12)

`KonfiguratorModulu` → `SkladanieDynamicke`; krok so `zobrazenie: 'mriezka'` vykreslí `MriezkaVeci` namiesto dlaždíc
vecí (ostatné dlaždice kroku pod ňou). Logika v `pohlad.ts` a `akcie.ts`, komponent nič nepočíta. Snímky ukážky:
01 východzí, 02 vyplnené, 03 Kompletná, 04 editor zásuvky, 05 vypínač, 06 druhý stĺpec, 07 rozvádzač, 08 spotrebiče, 09
káble, 10 zvyčajné počty (nestavia sa), 11 tmavá, 12 – 13 pri 1 024, 14 – 17 mobil.

| Prvok ukážky | Stav | Komponent / funkcia |
|---|---|---|
| rám, nadpis, Vrátiť (Ctrl Z), ⋯ | existuje | `HlavickaRamu`, `PonukaDynamicka` („Začať odznova“ ukážky sa nestavia – UKS 11) |
| pás „Miestnosti zákazky“ + editor miestností | existuje | `PasMiestnosti` (definícia bez plôch – štítky, súhrn, rozbaľovací editor 01 – §10.1 návrhu 03). Typ miestnosti = značky (UKS 10). **[Odchýlka]** tlmený typ pod názvom miestnosti v mriežke („kúpeľňa“) sa nestavia – značky sú slová Admina bez diakritiky (`textZnaciek`); riadok má iba názov miestnosti |
| „Začnite jedným klikom“ (3 štarty, „34 položiek · 2 969 €“, stíšená „Zákazka nemá kuchyňu.“) | existuje, rozšíriť | `RychleStarty`; `rychleStarty` – `bezMiesta` štartu, počet = zlúčené riadky; viditeľné, kým nie je žiadny kus ani dlaždica (`bezVyskytu` §4.3) |
| kroky so sumou, otázka, „Ďalej: …“ | existuje | `KrokyKonfiguratora`, `SpodnaListaDynamicka`; suma kroku z častí (§3.4) |
| **pás návrhu** („Zvyčajne býva v takomto byte 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.“ / „V miestnosti Pracovňa …“ / „V 4 prázdnych miestnostiach …“; „Vyplniť zvyčajné počty“; pre Admina tichý odkaz „Zvyčajné počty“) | **nový** (malý) | `PasZvycajnych` z `pasZvycajnych(z, krok)` (texty UKS 3; čísla cez `Dlazdica.tvary`); vzhľad `Odporucania`; klik `vyplnZvycajne`, oznam „Vyplnené zvyčajné počty · Vrátiť“; nič na vyplnenie = pás zmizne. Odkaz vedie do Správy na definíciu 04, krok s mriežkou (trasa ako „Upraviť v Správe“ dnes – **neoverené** meno) |
| **mriežka** – tabuľka od 600 px šírky **boxu** (UKS 1, `@container`), karty užšie | **nový** | `MriezkaVeci`: `<table>` s `th scope="col"` (stĺpce) a `th scope="row"` (miestnosti), riadok „Inde“ čiarkovaný, pätka „Spolu“; bunka = `Pocitadlo` vzoru (`RiadokMaterialu`) s `PoleCisla` (`stred`, `inputMode="numeric"`), 0 tlmená, „−“ pri 0 vypnuté, ciele ≥ 44 px. Viac ako 5 stĺpcov roluje vodorovne **vo vlastnom obale** (`overflow-x-auto` na obale tabuľky, stránka nie); pri 1 024 sa 4 stĺpce zmestia (UKS 1) |
| písanie čísla bez straty focusu | existuje | `PoleCisla` platí naživo s jednou značkou histórie; prekreslenie nesmie meniť `key` bunky (kľúč = `vyskyt:kod`) – **neoverené** pri vzniku nového výskytu (stĺpec bez výskytu dostane id pri prvom čísle → kľúč stĺpca berie `dlazdica:index`, nie id výskytu) |
| klávesnica v mriežke | **nový** (malý) | Tab po bunkách (prirodzené poradie); šípky hore / dole menia počet (`onSipka` – dnes v `PoleCisla`); **šípky medzi bunkami nestaviame** – kolidujú so šípkami počtu; Enter = ďalší riadok toho istého stĺpca (zváženie: S, B1 ho smie vynechať) |
| hlavička stĺpca (ikona, „Zásuvky“, „od 29,74 € za kus“ / „25 ks · 743,57 €“, druhý stĺpec „Zásuvky · sadrokartón“ + ✕) | **nový** | `HlavickaStlpca` – `button aria-expanded`; texty `nazvyStlpcov` (UKS 5, „(2)“ pri zhode), cena `cenaJednehoKusu` výskytu (UKS 2), suma výskytu z častí; ✕ `odoberVyskyt` s oznamom |
| „Navrhnúť“ v prázdnom riadku | **nový** (čip) | `Button variant="pridat"` v `th` riadku; `vyplnZvycajne(…, [kod])` |
| karty na mobile (súhrn „6 zásuviek · 2 vypínače …“ / „zatiaľ nič“ + „Navrhnúť“, rozbalená jedna, hlavičky vecí ako rad tlačidiel „Zásuvky · 25“) | **nový** | v `MriezkaVeci` pod 600 px; `details`/`button aria-expanded`, počítadlá ako v tabuľke |
| **editor veci pod mriežkou** (stĺpec zvýraznený, druhý klik zavrie) | existuje, rozšíriť | `EditorVeci` (03) **bez** `KdeAKolko`; voľby `ParameterVolby` (cena na čipe pri `ukazCenu` – `cenyVariantov`), blik `useZvyraznenie`, „+ Vlastná položka“ (vlastná položka veci × kusy – existuje), „Spolu za 25 ks · 29,74 € za kus“, „+ Pridať ďalšie zásuvky s iným nastavením“ (`pridajVyskyt` → nový stĺpec, otvorí jeho editor). Nadpis „Z čoho sa to skladá“ ako 03 (ukážka „…jedna zásuvka“ – drobná odchýlka) |
| riadok „Z čoho sa skladá“ (prepínač, ľudský názov, položka, cena s štítkom, suma, „Uložiť do Správy“) | existuje | `RiadokMaterialu` (rozloženie `montaz`), `PoleCeny` bez zmeny (UKS 8), prepis platí pre položku (`prepisPodlaPolozky`) |
| **pole „4 m na kus“** (štítok „upravené“, „pôvodné“, „Uložiť do Správy“, „→ 100 m × 1,54 €“) | **nový** (malý) | `PoleNaKus` v slote riadku pri `naKus` (`upravitelna` + `krat`); `nastavCisloSucasti`; dialóg `UlozitDoSpravy` s `druh: 'pravidlo'` („4 m na kus sa uloží do Správy – nové zákazky to budú rátať takto.“) |
| **veta dopočítaného riadku** („7 ks – 1 na každé [4] zásuvky · máte 25“, „upravené · pôvodne 1 na 4 · pôvodné · Uložiť do Správy“, „Zatiaľ žiadne zásuvky – dopočítajú sa, keď ich pridáte.“) | rozšíriť | `vetaOdvodenehoPoctu` (03) + `vetaDelitela`; malé pole deliteľa = `PoleNaKus`. **[Odchýlka]** „1 na každé / každých“ číslicou namiesto „jeden / jedna“ (rod výrobku nepoznáme); „každé“ 2 – 4, „každých“ 5+, pri 1 „rovnako ako zásuvky“ |
| RCD „[2] ks“, prívod „[15] m“, pospojovanie „[15] m“ | existuje + nové pole | súčasť vypínačovej dlaždice s `hlavne.krat` a `upravitelna` → `PoleNaKus` (q výskytu = 1) |
| dlaždice Spotrebičov (od … za kus, editor s čipmi „Kde a koľko“) | existuje | `DlazdicaVeci`, `EditorVeci`, `KdeAKolko` (03 bez zmeny) |
| dlaždice bez miestností (Nový rozvádzač, prívod, skrinka, pospojovanie, sekanie, záver) | existuje | `DlazdicaPrace` / `VyskytDlazdice` (vypínač, kusy, ručne – Cestovné ako Doprava 03: prázdne pole s focusom, kým nie je číslo, riadok nevznikne, veta „Doplňte počet výjazdov – kým nie je, neráta sa.“; v rozpočte bez upozornenia – 03 ho nemá, UKS 6) |
| odporúčania (živá suma, „Pridať oboje · 711,70 €“) | existuje, rozšíriť | `Odporucania`; `aj` v štarte odporúčania, suma dlaždíc `dlazdica` + `aj` |
| **box „Káble sa rátajú samy“** | **nový** (malý) | `SuhrnRiadkov` z `suhrnRiadkovKroku(z, krok)` – zlúčené riadky so značkou `kabel`, rozpis „zásuvky 25 × 4 m“; iba keď je aspoň jeden |
| **rozpočet naživo po sekciách** (sekcia so sumou, riadok: názov položky, „100 m × 1,54 €“, tlmene „odkiaľ“, suma; „Vlastné položky“ na konci; ✕) | rozšíriť | `zoznamRozpoctu` pri `zlucitRiadky`: skupiny = sekcie modulu zákazky v ich poradí (nová zákazka má sekcie zo `sablona_sekcie` v poradí cenníka – `sablonaNovejZakazkyDb`), riadky vlastnej práce v skupine „Vlastné položky“; `rozpisOdkial` (UKS 14: „zásuvky 25 · vypínače 12 · internet 3“, „zásuvky 25 × 4 m“, „1 na 4 zásuvky“, „nový rozvádzač“) skladá pohľad zo `zlozenie`. `RozpocetNazivo` dostane variant skupín; 01 – 03 po krokoch ako dnes |
| ikony (zásuvka, vypínač, svetlo, internet, varná doska, ventilátor, LED pás, TV, rozvádzač, prívod, drážka, skrinka, sadra) | **nové** | čiarové v `components/ui/Icon.tsx` (`IKONY_KONFIGURATORA`, tvary z ukážky) |

**Šírky a prístupnosť.** 390: karty, editor pod nimi, rozpočet v hárku spodnej lišty („Rozpočet (34)“). 1 024: tabuľka
4 stĺpcov bez rolovania, rozpočet v dialógu. Tmavý režim iba tokeny. axe: mriežka (prázdna, vyplnená, editor, karty).
Čitateľ: bunky ako text. `prefers-reduced-motion` bez bliku.

**Výkon (meranie vo fáze C pri 4× spomalenom CPU).** Každé písanie = generátor + engine + strážca na serveri; pohľad
navyše ráta `cenaJednehoKusu` pre hlavičky (vypínač 2 × 2 × 4 kombinácie pri Spotrebičoch `cenaZaKus`), 3 štarty,
odporúčania a engine nad časťami. Memoizovať `cenaJednehoKusu` podľa (revízia, voľby výskytu, snímka) – nie podľa kusov
(cena za kus od kusov nezávisí); štarty sa počítajú iba pri `bezVyskytu`. Cieľ: písanie čísla bez viditeľného oneskorenia
(< 50 ms na úlohu v Performance pri 4× CPU) – **neoverené**, či to dnešný `KontextDynamicky` splní bez memoizácie.

---

## 6. Správa (R13)

**Čo editor vie po k14** (`components/sprava/konfiguratory/definicia/*`, `lib/sprava/definicia/*`): kroky (`PanelKroku`
– odporúčania s „Iba keď v inom konfigurátore“, „Čo pridá“, text tlačidla), karty dlaždíc s „od … za kus“, panel
dlaždice – Základ (8 zdrojov vrátane „Kusy po miestnostiach“ s „Kam ide prvý kus“ `Veci.tsx`, návrh množstva, „Bez
hlavného riadku“, značky dlaždice), Názov riadku (tokeny), Parametre (9 typov, vlastná voľba), Súčasti („Počet na kus“
pri `hlavne` – `SucastiDlazdice.tsx:141`, „Počet kusov dlaždíc so značkou“ s tvarmi, „Iba pri voľbe“, text čipu, cena
katalóg / podľa parametra / bez ceny, „Pridá sa sám“, „Množstvo sa dá prepísať“), rýchle štarty s „Kde“ a náhľadom nad
šablónou miestností, `prepisPodlaPolozky`, „Uložiť do Správy“ (cena, voľba, vlastná položka veci, spotreba).

**Najmenšie rozšírenie** (ľudská reč, žiadny JSON):
1. **Krok → „Ako sa ukážu veci“**: „Dlaždice“ / „Mriežka miestností – riadky miestnosti, stĺpce veci“ (`Segmented`);
   „Súhrn riadkov pod krokom“ (značka + nadpis + veta – voliteľné, `Blok`).
2. **Krok s mriežkou → „Zvyčajné počty“**: matica typ miestnosti × veci kroku (číselné polia 0 – 99). Riadky = značky
   v poradí pravidiel (`TlacidlaRiadku` hore / dole – poradie platí pre všetky veci kroku naraz), popis značky so
   šablónami („kupelna · Kúpeľňa“, `popisZnacky` z `Veci.tsx`), posledný riadok „Iná miestnosť“ (`inak`); „+ Typ
   miestnosti“ (`PoleZnaciek` s jednou značkou, nové bunky = hodnota „inak“). Veta „Pre miestnosť platí prvý typ, ktorý
   má.“ Náhľad pod maticou nad šablónou: „V novej zákazke so 7 miestnosťami: 25 zásuviek, 12 vypínačov …“.
3. **Vec → „Ako sa to volá“** (`tvary`, tri polia „1 zásuvka / 2 zásuvky / 5 zásuviek“, vzor `PravidloKusovDlazdic`).
4. **Súčasti**: „Počet na kus“ s desatinným číslom a **jednotkou súčasti** („4 m na kus“, `PoleCisla` s `jednotka`);
   pri „Počet kusov dlaždíc so značkou“ prepínač **„Rátať kusy vecí / Rátať riadky, ktoré vzniknú“** (`zRiadkov`) a pole
   **„Jeden na každých [ ]“** (`delitel`, prázdne = rovnako); „Značky riadku“ pri súčasti (`PoleZnaciek`, napoveda
   „Podľa značky sa riadky rátajú inde – napríklad krabice pre sadru.“); „Množstvo sa dá prepísať“ pri `krat` /
   `delitel` = „Číslo sa dá zmeniť v zákazke“ (napoveda podľa pravidla).
5. **Odporúčanie → „Pridá aj“** (`aj`, výber dlaždíc kroku z `PanelRychlehoStartu`); podmienka „dlaždica je pridaná
   **a jej voľba je …**“ (`PodmienkaVyskytuEditor` z `Podmienka.tsx` v leafe `PodmienkaStavuEditor`).
6. **Rýchly štart**: „Kde“ + voľba „podľa zvyčajných počtov“, „Pridať iba keď …“ (`ak`), „Veta, keď štart nemá kam“.
7. **Texty a ceny definície**: `Zaskrtni` „Rovnaké položky v jednom riadku rozpočtu“ (`zlucitRiadky`, napoveda „Riadky
   s tou istou položkou cenníka sa v rozpočte a ponuke spoja – krabice zo zásuviek aj vypínačov.“; zapnutie zapne aj
   `prepisPodlaPolozky`) a „Predaj podľa cenníka“ (`predajZCennika`, napoveda „Položky, ktoré majú v cenníku vlastnú
   prirážku, si ju nechajú.“).
8. **Texty a hlášky** (`texty.ts`, `chyby.ts`, `KartaDlazdice`): „1 na každé 4 · kusy so značkou zasuvka“, „1 na
   každé 3 · riadky so značkou krabica“, „4 m na kus“; pravidlá §2.5.
9. **Server „Uložiť do Správy“** (`ulozVolbuDoSpravyDb`): `druh: 'pravidlo'` – nové číslo do súčasti aktívnej revízie
   (copy-on-write, „Správa už má tieto hodnoty“ pri zhode); cena pri položke s vlastnou cenou (§3.3).
10. **Správa → Cenník** (odporúčané, §10 bod 1): pri položke s vlastnou cenou „Predaj / MJ 1,2112 – vlastná prirážka
    38 %“ a nová cena prirážku zachová (`CenaPolozky.tsx`, `formular.ts`, `vlozCenuDb` s `predajMj`) – S.

Hárok „Zvyčajné počty“ z ukážky sa v zákazke nestavia; v zákazke iba odkaz pre Admina (§5).

---

## 7. Naplnenie dát (R11)

### 7.1 Postup (`naplnDefiniciu04` v `lib/data/jadro/definicie-seed.ts`, zdroj `lib/data/jadro/definicie/elektroinstalacia.ts`)

Volá sa v `naplnDefinicie` za 03, v tej istej transakcii, audit so zdrojom `system` (vzor `naplnDefiniciu03`):
1. Ak má `elektroinstalacia` akúkoľvek revíziu, **nerobí nič**.
2. Položky `kat('…')` v cenníku `elektroinstalacia` (aktívne, názov po `trim()`; pri zhode viac položiek najmenšie id –
   ako 03); chýbajúca sa nezaloží – hlásenie, riadok bez ceny. Názvy sú z Excelu po normalizácii importu (nové riadky,
   dvojité medzery → jedna): „úprava chodbového RE rozvádzača pre trojfáz. prívod“, „montáž novej prípojky pre trojfázový
   prívod+prieraz muriva, osadenie ochrannej lišty“, „Demontáž pvodných svietidiel, zásuviek a vypínačov“ (preklep
   ostáva) – presné texty v DB **neoverené**.
3. Nové položky `nova('…')` (§7.3) v sekcii „Zásuvky a vypínače“, MJ `ks`.
4. **Sekcie riadkov = sekcie cenníka** (`katalog_polozka.sekcia` = prvý výskyt položky vo vzore – `naplnenie-spravy.ts`):
   „podružný materiál“ má sekciu „Elektroinštalačný materiál“ (riadok 18 vzoru), „cestovné náklady“ „Elektromontážne
   práce“. **Výnimka:** „Drobný materiál rozvádzača“ v Novom rozvádzači dostane výslovne `sekcia: 'Rozvádzač'` – inak by
   sa s Pomocným materiálom zlúčil do jedného riadku (33 namiesto 34 položiek). Krok má sekciu najčastejšiu.
5. **Ceny „príklad“** iba novým položkám bez akéhokoľvek záznamu ceny: `nakup_mj` zo zadania (4 desatinné miesta),
   `predaj_mj = round4(nákup × 1,38)` (2,1133 · 2,4532 · 3,3773 · 2,6330 · 0,9668), zdroj `rucne`, popis
   `POPIS_PRIKLADU_CENY`. Existujúce ceny, položky, názvy a MJ sa nikdy neprepisujú.
6. **MJ** – `doplnMjPoloziek` (iba prázdne MJ); „Drážkovanie do panelu - železobetón“ ostáva `m` s množstvom 1.
7. `prepisPodlaPolozky: true`, `zlucitRiadky: true`, `predajZCennika: true`, `texty.inde: 'Inde'`, revízia 1 (musí prejsť
   `overDefiniciu(def, { zdroje })`; neprejdené odporúčanie sa vynechá s hlásením – vzor 03), `nastavenie_modulu.definicia_id`.
8. **Značka `chodba`** (§7.4); `VysledokDefinicii.elektroinstalacia` = definícia, nové položky, ceny príklad, doplnené
   MJ, chýbajúce položky, `znackaChodba`, vynechané odporúčania; `popisDefinicii` riadok pre 04.

### 7.2 Definícia 04

Kroky (otázky zo zadania ukážky): `miestnosti` „Miestnosti“ (mriežka) · `spotrebice` „Spotrebiče“ · `rozvadzac`
„Rozvádzač a prívod“ · `sekanie` „Sekanie a príprava“ (`suhrnRiadkov: { znacka: 'kabel', nadpis: 'Káble sa rátajú
samy', veta: 'Metre na kus upravíte pri zásuvke, vypínači alebo svetle.' }`) · `zaver` „Na záver“ (`vlastnaPraca: true`).
Sekcie: **M** Elektroinštalačný materiál · **R** Rozvádzač · **Z** Zásuvky a vypínače · **P** Elektromontážne práce ·
**S** Montáž svietidiel a pripojenie iných spotrebičov. Ceny = predaj (× 1,1; v **Z** × 1,38; `*` nová položka).
Spoločné riadky nového vývodu **K** = Krabica *krabičky univerzálne* (M, 0,33, značky `krabica`) · Otvor *vykruženie …
do betónu* 9,68 / *… do sadrokartónu* 3,08 (P, podľa `stena`) · Osadenie *osadenie krabičiek do muriva* (P, 2,86) – všetky
`podmienka: co = novy` (pri TV a internete bez podmienky).

| Krok · dlaždica (ikona) | Zdroj · miesto · zvyčajné (wc·kupelna·mokra·kuchyna·obyvacka·izba·chodba / inak) | Voľby | Riadky (id · pravidlo · podmienka) → položka · sekcia · cena |
|---|---|---|---|
| miestnosti · **zasuvky** Zásuvky (`zasuvka`), opakovanie, značka `zasuvka` | veci, bez miesta · 0·2·0·7·6·4·2 / 1 | `co` novy / vymena; `stena` bet / sdk (iba novy, cena na čipe) | K; pristroj → *Prístroj zásuvky s clonkami* Z 1,9981; kryt → *Kryt zásuvky s clonkami* Z 1,2112; ramcek → *Rámček 1-násobný** Z 2,1133; montaz → *montáž zásuviek* P 5,39; kabel × 4 m (upr., `kabel`, novy) → *CYKY 3Cx2,5* M 1,54 |
| miestnosti · **vypinace** Vypínače (`vypinac`), opakovanie | veci · 1·1·1·2·2·2·2 / 1 | `co`, `stena`, `typ` c1 / c5 / c6 / c66 | K; pristroj podľa `typ` → *Prístroj spínača č. 1 jednopólový** 2,4532 / *č. 5 sériový** 3,3773 / *č. 6 striedavý** 2,6330 / *Prístroj spínača* 3,8869 (Z); kryt → *Kryt spínača 1-tlačidlový** 0,9668 (c1, c6) / *Kryt spínača* 1,4199 (c5, c66); ramcek → *Rámček 1-násobný** ; montaz → *montáž vypínačov 1 a 5* 5,39 (c1, c5) / *6* 5,83 / *6+6* 5,83 (P); kabel × 3 m → *CYKY 3x1,5 O* M 0,935 |
| miestnosti · **svetla** Svetlá (`svetlo`), opakovanie, značka `svetlo` | veci · 1·3·1·3·2·2·3 / 1 | `svietidlo` strop / zaves / nast / pris / bez (cena na čipe) | kabel × 5 m → *CYKY 3Cx1,5* M 0,935; montaz podľa voľby (≠ bez) → *montáž a zapojenie stropného svietidla* 18,15 / *…závesného, stropného…* 18,15 / *…nástenného, prisadeného…* 14,52 / *…stropného, prisadeného…* 14,52 (S) |
| miestnosti · **internet** Internet (`internet`), opakovanie | veci · 0·0·0·0·1·1·0 / 0 | `stena` | K; datova → *Ethernetové pripojenie* Z 3,6297; kryt → *Kryt 2xRJ* Z 18,2395; ramcek → *Rámček 1-násobný**; montaz → *montáž a zapojenie RJ45 dátových zásuviek* P 14,52; kabel × 20 m → *FTP dátový kábel* M 0,825 |
| spotrebice · **doska** Indukčná varná doska (400 V) (`doska`) | veci, `kuchyna` → Inde | – | zapojenie → *zapojenie indukčnej varnej dosky 400V* S 19,36; kabel × 15 m (upr.) → *CYKY 5x2,5* M 2,86; istic → *B16/3* R 14,85 |
| spotrebice · **ventilator** Ventilátor (`ventilator`) | veci, `kupelna` → `wc` → Inde | – | montaz → *montáž a zapojenie ventilátora* S 16,94; kabel × 5 m (upr.) → *CYKY 3Cx1,5* M 0,935 |
| spotrebice · **led** LED pás (`ledpas`) | veci, `kuchyna` → Inde | – | montaz → *montáž a zapojenie Led pásu obklad a SDK podhľad* S 24,20 |
| spotrebice · **tv** TV zásuvka (`tv`) | veci, `obyvacka` → Inde | `stena` | K; krytka → *TV krytka* Z **bez ceny**; ramcek → *Rámček 1-násobný** |
| rozvadzac · **rozvadzac** Nový rozvádzač (`rozvadzac`) | vypínač, bez hlavného, MJ set | – | §2.6 bod 4: vyroba P 257,40; skrina R 27,28; b16 ⌈zásuvky ÷ 4⌉ R 3,74; b10 ⌈svetlá ÷ 6⌉ R 3,74; rcd × 2 (upr.) R 37,40; hreben R 30,80 (§10 bod 2); nzb × 2 R 2,20; podr R 11,00 (sekcia R výslovne) |
| rozvadzac · **privod** Trojfázový prívod (`privod`) | vypínač, bez hlavného | – | uprava → *úprava chodbového RE rozvádzača pre trojfáz. prívod* P 83,60; montaz → *montáž novej prípojky …* P 129,80; kabel × 15 m (upr.) → *CYKY 5x2,5 prípojka* M 5,61; lista × 10 m (upr.) → *lišta ochranná 30x30 pre prípojku* M 1,32 |
| rozvadzac · **skrinka** Skrinka pre dátové rozvody (`skrinka`) | vypínač, hlavný riadok | – | *osadenie plastovej skrinky pre dátové rozvody* P 19,80 |
| rozvadzac · **pospojovanie** Pospojovanie kúpeľne (`pospojovanie`) | vypínač, bez hlavného | – | vodic × 15 m (upr.) → *CY 6* M 1,10 |
| sekanie · **drazkovanie** Drážkovanie do panelu (`drazka`) | vypínač, hlavný, MJ m | – | *Drážkovanie do panelu - železobetón* P 294,80 (1 m = celý byt) |
| sekanie · **pokladka** Pokládka kabeláže do drážok (`kabel`) | vypínač, hlavný | – | *pokládka kabeláže do drážky a jeho uchytenie* P 416,90 |
| sekanie · **prierazy** Prierazy stien (`prieraz`) | kusy (1), hlavný | – | *prieraz stien-betón* P 9,68 / ks |
| sekanie · **demontaz** Demontáž pôvodných svietidiel, zásuviek a vypínačov (`demontaz`) | vypínač, hlavný, MJ set | – | *Demontáž pvodných svietidiel, zásuviek a vypínačov* P 52,80 |
| zaver · **pomocny** Pomocný materiál (`balik`) | vypínač, bez hlavného | – | drobny → *podružný materiál* M 11,00; pena → *nehorľavá montážna pena* M 18,37; sadra ⌈krabice ÷ 3⌉ z riadkov (upr.) → *sádra inštalatérska* M 1,078 |
| zaver · **cestovne** Cestovné (`auto`) | ručne (predvolené 0, „Koľko výjazdov?“), MJ ks | – | *cestovné náklady* P 7,70 / výjazd |
| zaver · **sut** Likvidácia stavebnej sute (`sut`) | vypínač, hlavný | – | *likvidácia stavebnej sute* P 66,00 |

### 7.3 Nové položky cenníka (5)

V sekcii „Zásuvky a vypínače“, MJ `ks`, cena „príklad“ (nákup / predaj): **Rámček 1-násobný** 1,5314 / 2,1133 ·
**Prístroj spínača č. 1 jednopólový** 1,7777 / 2,4532 · **Prístroj spínača č. 5 sériový** 2,4473 / 3,3773 · **Prístroj
spínača č. 6 striedavý** 1,9080 / 2,6330 · **Kryt spínača 1-tlačidlový** 0,7006 / 0,9668 (nákupy sú zo vzorového Excelu,
riadky 39 – 45 hárku Elektroinštalácia – overené). Definícia použije **51 z 52** existujúcich položiek (50 s cenou,
TV krytka bez ceny); nepoužitá ostane „Rámček“ (zlúčený variant s cenou 4-násobného).

### 7.4 Značky miestností

Šablóna „Chodba“ má `[]` (`ZNACKY_MIESTNOSTI` v `definicie/stavba-praca.ts`) → v `naplnDefiniciu04` (iba pri prvom
naplnení) sa šablóne s názvom „Chodba“ (trim, bez veľkosti písmen) **pridá** `chodba`, ak ju nemá – nič sa neodoberie,
audit, premenovaná šablóna = nič; `ZNACKY_MIESTNOSTI.Chodba = ['chodba']` pre nové inštalácie. **Zákazky sa nemenia:**
Chodba starších zákaziek dostane „inak“ (1 / 1 / 1 / 0), WC bez `wc` cez pravidlo `mokra` počty WC. **Overené na
šablónach:** pravidlo `mokra` za `kupelna` zmení iba miestnosti so značkou `mokra` bez `wc` a `kupelna` – v šablóne žiadna
(Kúpeľňa má `kupelna`, WC má `wc`); Kuchyňa má `kuchyna, izba` a Obývačka `izba, obyvacka` – poradie `kuchyna`,
`obyvacka` pred `izba` je nutné; Balkón (`vonkajsia`) a Komora = „inak“. Snímka 01 / 02 (`snimka-0102.test.ts` –
funkcia `vzor()`) musí značku `chodba` odfiltrovať ako dnes `wc`.

### 7.5 Rýchle štarty

| id · názov (ikona) | Výskyty štartu |
|---|---|
| `kompletna` Kompletná elektroinštalácia bytu (`domov`) | zasuvky, vypinace, svetla, internet (`mnozstvo: zvycajne`) · rozvadzac · skrinka (`ak: { dlazdica: 'internet' }`) · drazkovanie · pokladka · demontaz · pomocny · sut |
| `vymena` Iba výmena zásuviek a vypínačov (`zasuvka`) | zasuvky, vypinace (`co: vymena`, `zvycajne`) · demontaz |
| `kuchyna` Kuchyňa s indukčnou doskou (`doska`) | zasuvky, vypinace, svetla (`miestnosti: soZnackou kuchyna`, `zvycajne`) · doska (`miestnosti: prvaSoZnackou kuchyna`) · privod (`ak: { dlazdica: 'doska' }`); `bezMiesta: 'Zákazka nemá kuchyňu.'` |

Štart iba pridáva (`pridajZoStartu`), jedna dávka, oznam „Nastavené: …“ ako 01 – 03. Bez kuchyne nepridá nič → karta
stíšená s vetou štartu (bez `ak` pri prívode by štart pridal prívod a stíšený by nebol).

### 7.6 Odporúčania

`novyVyvod` = `{ niektora: [{ dlazdica: 'zasuvky', ak: { parameter: 'co', je: ['novy'] } }, { dlazdica: 'vypinace', ak: … },
{ dlazdica: 'svetla' }, { dlazdica: 'internet' }, { dlazdica: 'tv' }] }`.
- `rozvadzac`: `{ vsetky: [novyVyvod, { nie: { dlazdica: 'rozvadzac' } }] }` – „K novým vývodom sa zvyčajne robí nový
  rozvádzač.“ **[Spresnenie]** ukážka: „v mriežke je aspoň jeden kus“; pri samej výmene prístrojov by veta o nových
  vývodoch neplatila → podmienka nového vývodu (§10 bod 9).
- `rozvadzac` aj `spotrebice` (UKS 4): `{ vsetky: [{ dlazdica: 'doska' }, { nie: { dlazdica: 'privod' } }] }` – „Indukčná
  varná doska na 400 V potrebuje trojfázový prívod.“, `dlazdica: 'privod'`.
- `rozvadzac`: `{ vsetky: [{ dlazdica: 'internet' }, { nie: { dlazdica: 'skrinka' } }] }` – „K internetovým zásuvkám sa
  hodí skrinka pre dátové rozvody.“
- `sekanie`: `{ vsetky: [novyVyvod, { nie: { dlazdica: 'drazkovanie' } }, { nie: { dlazdica: 'pokladka' } }] }` – „Nové
  káble idú do drážok – zvyčajne sa ráta drážkovanie aj pokládka kabeláže.“, `dlazdica: 'drazkovanie'`, `aj: [pokladka]`,
  `tlacidlo: 'Pridať oboje'`.
- `zaver`: `{ vsetky: [{ niektora: [krok miestnosti, spotrebice, rozvadzac, sekanie] }, { nie: { dlazdica: 'pomocny' } }] }`
  – „K montáži sa zvyčajne ráta pomocný materiál.“

---

## 8. Agent, AI, skripty, ponuka, exporty (R15, R16)

### 8.1 Agent, AI, skripty

| Miesto | Dnes bez zmeny / treba / vedome nie | Ako |
|---|---|---|
| „pridaj 6 zásuviek do obývačky“, „pridaj 3 svetlá do kuchyne“ (`lib/agent/prikaz.ts` `dlazdice`, `castiDlazdic`, jadro `pridajZPrikazu` → `pridajKusy`) | **funguje** (k14: počet + „do / v <miestnosť>“, vec dostane kusy do prvého výskytu so zhodnými voľbami – aj do prázdneho stĺpca) | **neoverené:** zhoda „zásuviek“ ~ „Zásuvky“ vs. „TV zásuvka“ (`silaZhody` – pri rovnakej sile čipy „Zásuvky · TV zásuvka“, nič sa nehádá); B3 pridá testy |
| „pridaj rozvádzač“ | funguje (zapnutie ako klik) | – |
| „pridaj 4 zásuvky“ bez miestnosti | **treba** | vec bez `predvolene` (zásuvky) by išla pod „Inde“; **odporúčam otázku**: rozpoznanie vráti `bezMiesta: [{ id, kusy }]`, panel ukáže čipy miestností zákazky + „Inde“ a čip zopakuje príkaz „… do <miestnosť>“ (mechanizmus `nejasne`) – nič sa nehádá, bez AI. Vec s miestom (doska → kuchyňa) ide ako dnes na predvolené miesto |
| **„vyplň zvyčajné počty“** | **nové pravidlo** | `RE_ZVYCAJNE = /^(?:vypln\|vyplnit\|navrhni\|daj)\s+(?:mi\s+)?(?:zvycajne\|obvykle)\s+pocty(?:\s+(?:do\|v\|vo)\s+(.+))?$/` → `{ druh: 'zvycajne', miestnosti? }` iba v Skladaní definície s `zvycajne`; vykoná `vyplnZvycajne` (prázdne miestnosti, alebo menovanú), veta „Vyplnené zvyčajné počty: 25 zásuviek, 12 vypínačov …“, jedno Vrátiť; nič na vyplnenie = „Všetky miestnosti už niečo majú.“ |
| príklad pod poľom (k14 `DlazdicaPrikazu.vec`) | **treba** (malé) | prázdna mriežka → „vyplň zvyčajné počty“; inak „pridaj 2 zásuvky do <miestnosť>“ – tvar miestnosti z dát; príklad musí pravidlom prejsť (test) |
| háčik `uprav` (`ObsluhaDlazdic.uprav`) | **treba** (malé) | pri veci mriežky otvorí editor stĺpca výskytu a posunie mriežku do pohľadu |
| AI `navrhni_prace` (`lib/ai/prace.ts`, jadro `pridajPrace`) | funguje výber definície; **treba** | „v kuchyni 8 zásuviek a indukcia, v izbách po 4“: `miestnosti` = kódy, `kusy` = počet v každej; **pri veci v mriežke je počet cieľový** (`nastavKusyVMiestnosti`, karta „Kuchyňa 7 → 8“) – inak by „8 zásuviek“ v kuchyni so 7 dalo 15; nová hodnota `["zvycajne"]` v `miestnosti` (ako `["navrh"]` k14) – **schéma nástroja sa nemení** (cache 01) |
| text pre AI (`textKonfiguratorovPrac`, `dlazdicaVeci`) | **treba** (malé) | veci mriežky skrátene ako 03 + kľúč `zvycajne: true` pri veci so `zvycajne` a jedna veta do `VETA_VECI`-bloku („V mriežke je kusy cieľový počet v miestnosti; ["zvycajne"] = podľa zvyčajných počtov.“). **Odhad:** 19 dlaždíc, 5 parametrov s 17 voľbami ≈ 3 000 – 3 400 znakov ≈ **0,9 – 1,1 tis. tokenov** navyše v cachovanej predpone, iba keď je 04 zapnutý / otvorený (03: 2 356 znakov ≈ 0,7 – 0,85 tis.); popis nástroja + 0 |
| `textPracZakazky` | treba (malé) | prázdne výskyty vynechať; zlúčené riadky AI nevidí (výskyty slovami) |
| **„Uložiť zákazku ako skript“** (`lib/agent/zo-zakazky.ts` `miestoVeci`) | **treba** | nový krok pred návrhom: rozmiestnenie = **presne zvyčajné počty** (všetky miestnosti zákazky, alebo miestnosti, ktoré vymedzia značky – `vyberZMiestnosti`) → `mnozstvo: zvycajne` (s výberom); prázdne výskyty sa vynechajú; ručne upravené počty → dnešný krok 4 a `Nezahrnute.upravyVeci` („skript ho nezopakuje presne“); prepis `krat` / `delitel` → `upravy` |
| krok skriptu `rychlyStart` (`lib/agent/spustenie.ts`) | funguje (cez `pridajZoStartu`) | v inom byte rozmiestni podľa jeho značiek |
| „Uložiť ako skript – nabudúce bez AI“ (`krokyZOperacii`) | funguje (ten istý `vyskytStartu`) | – |
| paleta Ctrl K, `dlazdicePrikazu` | bez zmeny | – |
| zvyklosti (`lib/agent/zvyklosti.ts`) | bez zmeny | generované riadky sa nerátajú; zvyčajné počty §8.3 |

### 8.2 Ponuka, PDF, exporty, kontroly (R16)

Generované riadky sú bežné položky – **netreba nič meniť**: zlúčený riadok má predmet, MJ, množstvo a ceny ako každá
položka; sekcie sú sekcie modulu (nová zákazka v poradí šablóny sekcií), PDF a náhľad ich kreslia z `lib/klient`
(4 desatinné miesta predaja), XLSX zapíše `own` vzorcom; porovnanie verzií, kópia verzie (voľby s kódmi miestností)
a vydaná ponuka bez zmeny. Kontrola pred odoslaním: 5 položiek „príklad“ (riadky `own`, nie `fixed`), TV krytka bez
ceny; skok `cielPolozky` pri `k-` (§3.4). **Krok 2 Výmery (R14)** bez zmeny: dynamický modul výmery nepotrebuje
(`bezneVymeryKroku` v `lib/pohlady/vymery.ts`), zapnutý 04 potrebuje iba miestnosti; existujúca zákazka s 63 ručnými
položkami ich má ako „Pôvodné položky (63)“, nič sa nemigruje ani nemaže, suma sa nasadením nemení. **Pozor:** v existujúcej zákazke s 63 pôvodnými položkami pôjdu zlúčené riadky
do tých istých sekcií ako pôvodné (napr. „krabičky univerzálne“ 41 ručne + 40 generovaných) – ako pri 01 – 03.

### 8.3 Návrh (nestavia sa): zvyklosti navrhnú zvyčajný počet

Nový druh zvyklosti `pocet` v `rozborZvyklosti` nad poslednou odoslanou verziou zákaziek (prahy ako ostatné: aspoň
3 ponuky a 60 %): pre konfigurátor s `zvycajne` a každú vec mriežky sa miestnostiam určí typ tým istým pravidlom
(`zvycajnyPocet` – prvá zhodná značka) a porovná sa súčet kusov výskytov v miestnosti s tabuľkou; rovnaká iná hodnota
pre typ v ≥ 60 % miestností toho typu aspoň v 3 ponukách → návrh „V kuchyni dávate zvyčajne 9 zásuviek (v 4 z 5
ponúk) – zvyčajný počet je 7.“ Odtlačok `pocet:<modul>:hash(dlaždica|značka|hodnota)`. Prijatie = nová revízia
definície s upravenou bunkou (copy-on-write, ako „Uložiť do Správy“), „Vrátiť“ = revízia späť (`vratRozhodnutieDb`).
Veľkosť M (rozbor S, prijatie S, karta v Správe → Agent S).

---

## 9. Postup stavby

### 9.1 Fáza A – základ (jeden agent, zlúči sa pred B) · **L** (~1 400 r. kódu, ~1 200 r. testov)

Vlastní: `lib/kalkulacia/**`, `lib/operacie/{schemy-konfiguratora,konfig}.ts`,
`lib/konfigurator/dynamicky/{definicia,ulozenie,zosuladenie}.ts`, `lib/konfigurator/dynamicky/akcie.ts` (§4.2), `lib/konfigurator/skoky.ts`,
`lib/data/jadro/{definicie,definicie-seed}.ts`, `lib/data/jadro/definicie/**`, `lib/testy/elektroinstalacia.ts`.
0. **Snímka 03** `lib/kalkulacia/konfigurator/snimka-03.test.ts` nad `main` 2c9faf1 **pred akoukoľvek zmenou**:
   SHA-256 výstupu `generujModul`, `odhadVolieb`, `pridajZoStartu` (3 štarty, aj bez miestností), `novyVyskyt`,
   `snimkaVolieb` a 40 náhodných volieb 03 (rozmiestnenie, zaniknuté kódy, „Inde“, vlastná voľba, prepis `k-`) nad
   `lib/testy/zdravotechnika.ts`; do `snimka-0102.test.ts` pridať `snimkaVolieb` 01 / 02 a filter značky `chodba`.
   Odtlačky vyrobené nad pôvodným kódom; zmena = chyba v kóde.
1. Typy, zod, kanonický tvar, `KontrolaDefinicie` / `KontrolaSchem`, `overDefiniciu` §2.5.
2. Generátor §3.2 (deliteľ, `zRiadkov`, `krat` / `delitel` zo stavu), `poliaCeny` §3.3, `zlucenie.ts` §3.4, `odhad.ts`.
3. Akcie §4.2, „pridaná vec“ §4.3, `pridajZoStartu` (`zvycajne`, `ak`, `bezMiesta`, `aj`), `odoberRiadok`, `cielPolozky`.
4. `cenyKatalogovDb` s `predaj`, `snimkaVolieb`, seed §7 (definícia, 5 položiek, `chodba`).

Testy, ktoré fázu uzavrú: §3.7; `akcie.test.ts` (nastav / uber v mriežke, prázdny stĺpec, `vyplnZvycajne`, Navrhnúť,
✕ zlúčeného riadku jednou dávkou), `volby.test.ts` (štart so `zvycajne`, `ak`, `bezMiesta`), zod round-trip
(`krat`, `delitel`, prázdne rozmiestnenie), `definicia.test.ts` (§2.5), `zosuladenie.test.ts` (zlúčený kľúč si drží id
pri pridaní veci), DB: `konfigurator.db.test.ts` (seed dvakrát = rovnaký stav, 5 položiek, 5 príkladov s `predaj_mj`,
`chodba`, `overDefiniciu`, súčty vzoru bez zmeny, 2 969,40 € nad šablónou), úprava `naplnenie.db.test.ts` (počet
auditu + 04, `VysledokDefinicii`). `typecheck`, `lint`, `test` zelené. Medzi A a C sa nenasadzuje.

### 9.2 Fáza B – súbežne (každý vlastní svoje súbory)

| Balík | Vlastní | Obsah | Testy | Veľkosť |
|---|---|---|---|---|
| **B1 Skladanie 04** | `components/modul/dynamicky/**` (nové `MriezkaVeci`, `HlavickaStlpca`, `PasZvycajnych`, `PoleNaKus`, `SuhrnRiadkov`), `lib/konfigurator/dynamicky/pohlad.ts`, `KontextDynamicky.tsx` (časti, memo), `components/ui/Icon.tsx` | celé §5 | jednotkové `pohlad` (`mriezka`, `pasZvycajnych` – texty UKS 3, `nazvyStlpcov`, `rozpisOdkial`, `zoznamRozpoctu` po sekciách, `suhrny` z častí = sumy ukážky, `vetaDelitela`), RTL mriežky (focus pri písaní, nový stĺpec, karty); `e2e/k15-skladanie-elektro.spec.ts` | **L** (~1 400 r.) |
| **B2 Správa** | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, `lib/data/sprava/definicie.ts`, `components/sprava/cennik/{CenaPolozky,formular}.ts(x)` + `lib/data/sprava/cennik.ts` (iba §6 bod 10) | celé §6 | `formular` / `upravy` / `texty` / `nahlad` (matica zvyčajných počtov, poradie pre všetky veci kroku); DB: `pravidlo` do Správy (copy-on-write), cena pri vlastnej cene, nová cena v cenníku zachová prirážku; `e2e/k15-sprava-elektro.spec.ts` | **M** (~900 r.) |
| **B3 Integrácie** | `lib/agent/{prikaz,zo-zakazky,texty}.ts`, `components/agent/AgentKontext.tsx`, `lib/konfigurator/dynamicky/prace.ts`, `lib/ai/{prace,kontext}.ts`, presun `e2e/k4-vymery.spec.ts:72` | §8.1 | jednotkové (rozpoznanie „vyplň zvyčajné počty“, „pridaj 6 zásuviek do obývačky“, „pridaj 4 zásuvky“ → čipy, cieľový počet v mriežke, `miestoVeci` → `zvycajne`, text AI – zlatý reťazec 01 a 03 bez zmeny, dĺžka bloku 04); DB: AI návrh s mriežkou prijatý strážcom | **M** (~600 r.) |

Pravidlá súbežnosti: `akcie.ts`, `volby.ts`, `generuj.ts` mení iba A (B iba volajú); `pohlad.ts` iba B1;
`components/ui` iba B1. **`e2e/k4-vymery.spec.ts:72`** („prázdna zákazka: polia potrebných bežných výmer“) dnes dáva
dočasnú položku s väzbou `malba_biela` do `elektroinstalacia` ako konfigurátora bez definície (k14 ho presunul zo
zdravotechniky) – po seede 04 prestane platiť; B3 ho presunie na **`podlaha`** (bez definície, v prázdnej zákazke
zapnutý – dáva aj „Podlaha – laminát“; očakávané 4 polia ostanú – **neoverené** spustením). Ostatné výskyty
`elektroinstalacia` v testoch: `e2e/k4-ram.spec.ts:158` a `k4-krok1.spec.ts:260/269` iba navigujú / radia (overí C);
`lib/ai/moduly.db.test.ts` (počty `elektroinstalacia: 1`, „Rámček“ vo vzore) pracuje s pôvodnými položkami vzoru – mal
by ostať (03 rovnako), **neoverené**; `lib/data/sprava/naplnenie.db.test.ts:185` (počet auditu) upraví A.

### 9.3 Fáza C – záverečný agent · **M**

1. E2E `e2e/k15-elektroinstalacia.spec.ts` (port pridelí koordinátor z 3320 – 3329) podľa skriptu overenia ukážky:
   prázdna zákazka so 7 miestnosťami zo šablóny → „Kompletná“ (34 položiek, 2 969,40 €, sekcie a kroky) → Vrátiť →
   „Vyplniť zvyčajné počty“ (25 / 12 / 16 / 3; 1 631,56 €) → „+“ v Obývačke a napísať 10 do Kuchyne (focus ostal) →
   sadrokartón (23,14), výmena (10,71), „5 m na kus“ (31,28, „upravené“, „Uložiť do Správy“ ako Admin) → druhý stĺpec
   (sadrokartón, 6 ks v Kúpeľni) → odobrať → štyri typy vypínača → svietidlá → rozvádzač 25 → 7, 29 → 8, deliteľ 5 →
   doska (77,11) → odporúčanie prívodu → TV zásuvka (bez ceny, skok, doplniť) → pomocný (sadra) → cestovné → „Upraviť
   miestnosti“: Pracovňa (Navrhnúť 4 / 2 / 2 / 1), odobrať miestnosť s kusmi („Inde“) → Iba výmena (451,69 / 8) →
   Kuchyňa (717,73 / 21; zákazka bez kuchyne = stíšená) → ✕ zlúčeného riadku (jedno Vrátiť) → Ctrl Z → Ponuka (PDF,
   XLSX, upozornenie „príklad“) → agent „vyplň zvyčajné počty“, „pridaj 6 zásuviek do obývačky“ → uložiť ako skript
   a pustiť v zákazke s inými miestnosťami. Čitateľ. Staršia zákazka s 63 pôvodnými položkami: „Pôvodné položky (63)“,
   suma bez zmeny.
2. Celá sada E2E pri `desk-1440`, `lap-1024`, `mobil-390`; axe (mriežka prázdna / vyplnená, editor stĺpca, karty,
   Správa – zvyčajné počty), 1 440 a 390 svetlý aj tmavý, 1 024 svetlý; **výkon mriežky pri 4× spomalenom CPU**
   (Performance trace písania do bunky, cieľ §5).
3. Prechod očami vedľa snímok ukážky 01 – 17. **Generálka nad kópiou ostrej DB** (vzor kôl Drevessio): seed 04,
   existujúca zákazka s 63 položkami (3 218,49 € nákup) – suma a položky bez zmeny, 3 vypnuté moduly bez zmeny.
4. Dokumentácia: `docs/ODCHYLKY.md` (k15), `docs/moduly/navod.md`, `navod-sprava.md`, `docs/sprava-rozhranie.md`,
   `docs/AGENT.md` §14, `docs/PRAVIDLA-VYVOJA.md` (riadok o 04), tento dokument §11.

### 9.4 Čo zjednodušiť alebo odložiť, ak stavba narastie

| Zjednodušenie | Čo sa ušetrí | Čo sa stratí |
|---|---|---|
| zlučovať iba v rozpočte naživo (§3.4) | `zlucenie.ts`, časti, `odoberRiadok` (~250 r.) | Ponuka a PDF po častiach, 34 → ~60 položiek |
| ✕ pri zlúčenom riadku nedať (R8) | vetva `odoberRiadok` (S) | rozpočtár vypína riadok v editore veci (UKS 7 nesplnený) |
| karty na mobile = tabuľka v obale s rolovaním | ~250 r. B1 | mobil roluje tabuľku vodorovne (ukážka 14 – 15 nie) |
| `PoleNaKus` bez „Uložiť do Správy“ (`druh: 'pravidlo'`) | vetva servera + dialóg (S) | Admin zmení metre / deliteľ v Správe ručne |
| Správa → Cenník bez zachovania vlastnej prirážky (§6 bod 10) | S | nová cena v Správe vráti položku na prirážku modulu (veta v ODCHYLKY) |
| `VyskytStartu.ak` vynechať | ~60 r. | Kompletná pridá skrinku aj bez internetu; Kuchyňa bez kuchyne nie je stíšená (pridá prívod) |
| `Krok.suhrnRiadkov` (box káblov) vynechať | ~120 r. | „Káble sa rátajú samy“ (iba pohľad) |
| AI cieľový počet v mriežke odložiť | vetva `pridajPrace` | „v kuchyni 8 zásuviek“ pripočíta |
| zvyklosti §8.3 | – (nestavia sa) | – |

---

## 10. Rozpory a otvorené otázky

| # | Rozhodnutie | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R7 predaj z cenníka „ako starý konfigurátor“ | starý konfigurátor (`polozkaZCennika` → `cenyPolozky`) aj Správa → Cenník `predaj_mj` ignorujú (Kryt zásuvky 0,9655); `predaj_mj` je história; Excel má iné prirážky aj v 02 (7 položiek) | voľba `predajZCennika` iba v 04, snímka `predaj` pri položke s vlastnou cenou, riadok `own` s 10-miestnou prirážkou; Správa → Cenník zachová vlastnú prirážku pri novej cene (S); starý konfigurátor a ostatné moduly zjednotiť v samostatnom kole | 04 = 1,2112, Správa ukazuje 0,9655, nová cena v Správe 38 % zruší |
| 2 | R7 / R10 hrebeň 30,80 € | `excel-mapovanie.json`: I29 = H29 × C30 berie množstvo 2 z riadku 30 – „správne (inherit 10 %) by bolo 15,40 €“; import ho dal `fixed` 30,80 kvôli zhode so Zhrnutím | aplikácia ráta to, čo je v cenníku (30,80) – kontrolné sumy ostávajú; **zadávateľovi povedať**, že ide o chybu Excelu – Admin opraví cenu v Správe (potom Kompletná 2 954,00 €, rozvádzač 427,68 €, sekcia Rozvádzač 170,28 €) | 30,80 € v každej zákazke |
| 3 | R7 `own` vs `fixed` | `own` s presnou 0,38 dá 2 969,41 / 451,70 (Excel ráta nezaokrúhlený predaj); `fixed` vypne upozornenie „príklad“ (`kontroly.ts:77`) | `own` s prirážkou z `predaj_mj ÷ nákup` (10 miest) | sumy na cent podľa ukážky |
| 4 | R2 prázdny výskyt | `uberKus` pri poslednom kuse vypne vec; podmienky, štarty a odporúčania rátajú „zapnutá s výskytom“ | prázdny výskyt iba v mriežke + „vec bez kusu sa neráta ako pridaná“ (§4.3) | §4.3 |
| 5 | R2 `nastavKusy` | meno je obsadené (zdroj `kusy`, `akcie.ts:251`) | `nastavKusyVMiestnosti`, `pridajKus` / `uberKus` ostávajú ako obaly | §4.2 |
| 6 | R4 zjednotenie | `StavSucasti.mnozstvo` je celkové; `PrepisSpotreby` iba pre spotrebu s variantmi | `StavSucasti.krat` / `delitel` + „Uložiť do Správy“ `druh: 'pravidlo'` | §2.3 |
| 7 | R5 sadra „riadky, ktoré vznikli“ | `Sucast.znacky` dnes mimo skupiny zakázané (`definicia.ts:610`); `kusyDlazdic` ráta iba kusy dlaždíc | `zRiadkov` + značky riadku, druhý prechod generátora bez cyklov | §3.2 |
| 8 | R8 kľúč a sumy | sumy vecí / krokov / odhady sa dnes berú z riadkov podľa výskytu | `k-<uuid>:<slug sekcie>` aj pre jednu časť; sumy z častí (`castiRiadkov`) | §3.4 |
| 9 | R10 odporúčania „nový vývod“ | `PodmienkaStavu` nepozná voľbu výskytu | leaf `{ dlazdica, ak }`; aj odporúčanie rozvádzača podľa nového vývodu (ukážka: akýkoľvek kus) | rozvádzač sa neodporučí pri samej výmene |
| 10 | R10 „jedno tlačidlo pridá dve dlaždice“ | `Odporucanie.vyskyt` = jeden výskyt – **dnes nejde** | `Odporucanie.aj` | §2.3 |
| 11 | R10 Kompletná „skrinka iba pri internete“, Kuchyňa „stíšená bez kuchyne“ | výskyt štartu nemá podmienku; prívod by sa pridal aj bez kuchyne | `VyskytStartu.ak`, `RychlyStart.bezMiesta` | §7.5 |
| 12 | R3 „značka `mokra`“ | overené na šablónach – mení iba WC bez `wc` | pravidlo za `kupelna` | §7.4 |
| 13 | R3 vzorová zákazka | jej Chodba (aj starších zákaziek) nemá `chodba` → Kompletná nad vzorom ≠ 2 969,40 | zlatá sada a E2E nad novou zákazkou zo šablóny | §3.6 |
| 14 | R8 sekcia „podružný materiál“ | jedna položka cenníka (sekcia Materiál), ukážka ju má v dvoch sekciách | `sekcia: 'Rozvádzač'` výslovne v Novom rozvádzači | 33 položiek namiesto 34 |
| 15 | R12 šípky medzi bunkami | `PoleCisla` šípky menia počet | šípky = počet, Tab = bunky | §5 |
| 16 | R12 texty | rod („jeden / jedna“) a tvar „jedna zásuvka“ nie sú v dátach | číslica „1 na každé 4 zásuvky“, nadpis „Z čoho sa to skladá“ (03), `Dlazdica.tvary` pre počty | drobné odchýlky do ODCHYLKY |
| 17 | R15 „pridaj 4 zásuvky“ | zásuvky nemajú predvolené miesto | otázka čipmi miestností + „Inde“ | §8.1 |
| 18 | R15 AI „v kuchyni 8 zásuviek“ | `pridajPrace` iba pridáva | v mriežke cieľový počet, schéma nástroja bez zmeny | §8.1 |
| 19 | R16 pôvodné + generované v jednej sekcii | zosúladenie páruje sekcie podľa názvu | bez zmeny (ako 01 – 03) | duplicitné krabice v starej zákazke, kým rozpočtár pôvodné neodoberie |
| 20 | testy | `e2e/k4-vymery.spec.ts:72` berie 04 ako bez definície | presun na `podlaha` (B3) | §9.2 |

### 10.1 Rozhodnutia koordinátora (26. 11. 2026) – majú prednosť pred tabuľkou

Overené koordinátorom v ostrej DB (iba čítanie, 26. 11. 2026): cenník `elektroinstalacia` má 52 aktívnych položiek
(51 s cenou, „TV krytka“ bez ceny), prirážka modulu 0,1; **8 položiek má `predaj_mj` ≠ nákup × 1,1** (sedem v sekcii
„Zásuvky a vypínače“ s 38 % + „hrebeň prepojovací 1F“ 14,00 → 30,80); cenníky `stavba-praca`, `stavba-material`
a `zdravotechnika` takú položku **nemajú** (0 / 0 / 0) – 01 – 03 sa teda zmenou nedotknú ani dátami. Názvy položiek
v DB sú presne tie zo zadania ukážky (vrátane „Demontáž pvodných …“, „"N" zbernice“, „24 modulová ovrchová skriňa“);
sekcie: „podružný materiál“ = Elektroinštalačný materiál, „cestovné náklady“ = Elektromontážne práce. Šablóny
miestností v ostrej: Obývačka `izba, obyvacka` · Kuchyňa `kuchyna, izba` · Spálňa, Detská izba `izba` · Kúpeľňa
`mokra, kupelna, izba` · WC `mokra, izba` (značku `wc` pridá až nasadenie k14) · Chodba, Komora bez značiek · Balkón
`vonkajsia`; žiadna nie je „v novej zákazke“.

1. **Predaj z cenníka (bod 1, 3) – prijaté podľa odporúčania:** voľba definície `predajZCennika` (zapnutá iba v 04),
   snímka `predaj` iba pri položke s vlastnou cenou, riadok `own` s prirážkou `predaj ÷ nákup − 1` na 10 miest.
   Dôvod: sekcia mala 38 % už v Exceli firmy a ukážka ju tak ukazuje. **Správa → Cenník (B2) ide ďalej než §6 bod 10:**
   (a) údaj „vlastná prirážka 38 %“ pri položke sa ukáže **iba v cenníku modulu, ktorého aktívna definícia má
   `predajZCennika`** (inde by klamal – starý konfigurátor predaj neberie); (b) formulár novej ceny takej položky má
   voľbu „Predaj: s vlastnou prirážkou 38 % (X €) / s prirážkou konfigurátora 10 % (Y €)“, predvolená prvá; druhá
   zapíše cenu bez `predaj_mj` (položka sa vráti k prirážke modulu) – tým Admin opraví aj hrebeň. Starý generický
   konfigurátor a ostatné cenníky sa v k15 nemenia.
2. **Hrebeň 30,80 € (bod 2):** aplikácia ráta to, čo je v cenníku (30,80; kontrolné sumy ukážky ostávajú). Cenu firmy
   seed neprepisuje. Koordinátor to oznámi zadávateľovi ako chybu Excelu; oprava = jeden krok v Správe podľa bodu 1b.
3. **Prázdny výskyt, `nastavKusyVMiestnosti`, `krat` / `delitel`, `zRiadkov`, zlúčený kľúč a sumy z častí, `aj`,
   `VyskytStartu.ak`, `bezMiesta`, pravidlo `mokra`, sekcia „Rozvádzač“ pri drobnom materiáli (body 4 – 8, 10 – 12, 14):**
   prijaté podľa odporúčania. ✕ pri zlúčenom riadku vypne všetky časti jednou dávkou (UKS 7).
4. **Odporúčanie rozvádzača a drážkovania podľa „nového vývodu“ (bod 9):** prijaté (presnejšie než ukážka).
5. **Zlatá sada a E2E nad novou zákazkou z miestností šablóny po seede (bod 13):** prijaté. Staršia zákazka (Chodba
   bez `chodba`, WC bez `wc`) má vlastný test: Chodba „inak“ 1 / 1 / 1 / 0, WC cez `mokra` 0 / 1 / 1 / 0.
6. **Klávesnica a texty (body 15, 16):** šípky menia počet, Tab chodí po bunkách; „1 na každé 4 zásuvky“ číslicou;
   nadpis „Z čoho sa to skladá“; typ miestnosti pod názvom sa nekreslí. Oznam po vyplnení má text ukážky:
   „Vyplnené zvyčajnými počtami · Vrátiť“.
7. **Agent a AI (body 17, 18):** „pridaj 4 zásuvky“ bez miestnosti = otázka čipmi miestností + „Inde“; AI počet
   v mriežke je cieľový. Prijaté.
8. **Presun `e2e/k4-vymery.spec.ts:72` (bod 20):** nie na `podlaha` (je ďalší v poradí – test by sa sťahoval znova),
   ale na konfigurátor **čo najďalej v poradí** (18 `rezijne-naklady`, 17 `klimatizacie` …), s ktorým očakávania testu
   vyjdú; ak vyjdú iba s `podlaha`, ostane tam s poznámkou v teste. Rozhodne B3 podľa behu.
9. **Rozsah:** stavia sa všetko z §5 – §8.1 okrem §8.3 (zvyklosti – iba návrh). Zjednodušenia z §9.4 sa nepoužijú,
   kým to fáza nepovie koordinátorovi; prvé na rade by bolo „`PoleNaKus` bez Uložiť do Správy“, nikdy nie zlučovanie.
10. **Poradie odkladania pri náraste** (ak by fáza B1 nestíhala): Enter = ďalší riadok → memoizácia nad rámec
    potreby → nič z toho, čo je na snímkach ukážky 01 – 17.
11. **Vlastná prirážka je údaj položky cenníka (rozhodnutie počas fázy A – má prednosť pred bodom 1, §3.3 a §6 bod
    10):** návrh rozpoznával položku s vlastnou cenou porovnaním `predaj_mj` s nákupom × (1 + predvolená prirážka
    modulu). `predaj_mj` je však história – pri 44 z 52 položiek cenníka je to nákup × 1,1 z importu; po zmene
    predvolenej prirážky konfigurátora v Správe (10 → 15 %) by sa všetky tvárili ako „vlastná prirážka 10 %“ a 04 by
    zmenu ignoroval. Preto: stĺpec `katalog_polozka.vlastna_prirazka` (migrácia `0017_vlastna_prirazka`, jediná
    v kole; `null` = prirážka konfigurátora), snímka `predaj` = round4(nákup × (1 + vlastná prirážka)), riadok ostáva
    `own` s prirážkou round10(predaj ÷ nákup − 1) – zlatá sada bez zmeny. Seed pri prvom naplnení 04 označí položky,
    ktorých `predaj_mj` nesedí s prirážkou modulu (v ostrej 7 × 0,38 a hrebeň 1,2), a 5 nových (0,38); záznamy cien
    sa nemenia a neskoršie naplnenia stĺpec neprepisujú. **Správa → Cenník (B2):** pole položky „Prirážka: podľa
    konfigurátora / vlastná [38] %“ a údaj „vlastná prirážka 38 %“ pri cene – iba v cenníku konfigurátora, ktorého
    aktívna definícia má `predajZCennika`; voľba pri novej cene z bodu 1b sa nestavia (nová nákupná cena prirážku
    položky zachová sama). Hrebeň firma opraví prepnutím na „podľa konfigurátora“ (15,40 €).

**Neoverené:** obsah ostrej DB – názvy položiek po normalizácii (dvojité medzery, nové riadky), `katalog_polozka.sekcia`
(najmä „podružný materiál“, „cestovné náklady“), `predaj_mj` 8 položiek a ich počty v ostatných cenníkoch (batérie 32,
dvere 7, podlaha 4), predvolená prirážka `elektroinstalacia` = 0,1, šablóny sekcií a miestností v DB; či 02 má v cenníku
položky s `predaj_mj` ≠ nákup × prirážka modulu (preto voľba definície); zhoda slov „zásuviek“ / „TV zásuvka“ v
`silaZhody`; stabilita `key` bunky pri vzniku výskytu; výkon pohľadu pri 4× CPU; presun `k4-vymery` na `podlaha`
(4 polia); `lib/ai/moduly.db.test.ts` po seede 04; trasa odkazu „Zvyčajné počty“ do Správy; snímky ukážky 12 – 17
a `x-*` som videl iba 14 (videl som 04, 07, 14; ostatné podľa zadania ukážky a UKS).

---

## 11. Odchýlky pri stavbe

### Fáza A – jadro

Stav 26. 11. 2026 (vetva `k15`). Kde sa jadro od textu §2 – §9 odchýlilo a prečo.

1. **Vlastná prirážka je stĺpec položky cenníka (rozhodnutie koordinátora počas fázy A, prednosť pred §3.3, §7.1 a
   §10.1 bod 1).** Porovnanie `predaj_mj` s predvolenou prirážkou modulu by sa pokazilo pri zmene prirážky
   konfigurátora (44 položiek s historickým `predaj_mj` = nákup × 1,1 by sa tvárilo ako „vlastná 10 %“). Nový stĺpec
   `katalog_polozka.vlastna_prirazka` (`podiel`, nullable, CHECK null alebo 0 – 100) – **migrácia
   `0017_vlastna_prirazka`** (iba stĺpec a CHECK; jediná migrácia kola). `cenyKatalogovDb(tx, ids, datum)` dáva
   `SnimkaCeny.predaj` = round4(nákup × (1 + vlastná)) pri položke s vlastnou prirážkou, cene bez cenníkovej ceny
   a nákupe > 0 (`predajPriVlastnejPrirazke`); prirážky modulov nečíta. Seed 04 iba pri prvom naplnení zapíše vlastnú
   prirážku položkám bez nej, ktorých platný predaj ≠ round4(nákup × (1 + prirážka konfigurátora)) – najkratšia
   prirážka, ktorá dá ich predaj (`najkratsiaPrirazka`: 2, potom 4, inak 10 miest; vo vzore 7 × 0,38 vrátane
   nepoužitej „Rámček“ a hrebeň 1,2); 5 nových položiek vznikne s 0,38. Záznamy cien sa nemenia, ručne zmenenú
   prirážku seed neprepíše. Riadok `own` (prirážka round10(predaj ÷ nákup − 1)) a zlatá sada bez zmeny.
2. **„Vec bez kusu sa neráta ako pridaná“ (§4.3) iba pri veci v kroku s mriežkou** (`jeVecVMriezke`). Mimo mriežky
   (03, Spotrebiče 04) ostáva „zapnutá s výskytom“ – výstup 03 je bajtovo rovnaký aj pri výskytoch bez kusu z AI alebo
   skriptu (snímka 03 ich obsahuje). Jadro: `jePridana`, `pridaneVyskyty`, `nicNiePridane` (pre `bezVyskytu` v pohľade
   – B1), `platiStav` (leaf s `ak` nad pridanými výskytmi), `pridajZoStartu` (prázdne stĺpce nahradí). To isté platí pre
   prázdny výskyt: `pridajVyskyt` a `uberKus` majú novú vetvu iba v mriežke; `pridajVyskyt` na stĺpci bez výskytu
   (vec vypnutá) založí prázdny prvý výskyt **a** nový stĺpec (používateľ vidí stĺpec bez výskytu – „pridať ďalší“ má
   pribudnúť vedľa neho).
3. **Mená a podpisy akcií:** `nastavKusyVMiestnosti(k, konfig, id, vyskyt | null, kod | null, n: number)` vracia
   `{ konfig, vyskyt, odobrate }` (mimo mriežky klesnutie na 0 ako „−“ pri poslednom kuse); voľba v stĺpci bez výskytu
   je nová `zvolParameterStlpca(k, konfig, id, vyskyt | null, parameter, hodnota)` (`zvolParameter` kontext nemá);
   `nastavCisloSucasti(k, konfig, id, vyskyt, sucast, hodnota | null)` si pole (`krat` / `delitel`) vyberie podľa
   pravidla súčasti, hodnota z definície = „pôvodné“ (prepis zanikne); `vyplnZvycajne` vracia
   `{ konfig, pridane: { dlazdica, vyskyt, kusy }[] }`, vypnutú vec zapne s novým výskytom (zapamätané nahradí – ako
   `nastavKusyVMiestnosti`), skrytú iba zapnutú; `odoberRiadok(konfig, kluc, zlozenie?)` vracia pri zlúčenom riadku aj
   `casti`. `zlucRiadky(riadky, konfig)` definíciu nepotrebuje; slug sekcie `slugSekcie`, kľúč `klucZluceneho(katalog,
   sekcia, pripona?)`.
4. **Upraviteľná súčasť s číslom pravidla** (`hlavne.krat`, `kusyDlazdic.delitel`) mení v zákazke iba to číslo –
   `StavSucasti.mnozstvo` sa pri nej neuplatní (01 – 03 takú súčasť nemajú). `SucastVyskytu.naKus` je iba pri
   upraviteľnej súčasti s `krat`; `zDlazdic.delitel` pri každom pravidle s deliteľom; pri `zRiadkov` je
   `zDlazdic.dlazdice` súčet riadkov so značkou po dlaždiciach definície, ktoré takú súčasť majú (aj s 0, skrytá iba
   s kusmi).
5. **Odporúčanie s „pridá aj“** skladá jadro: `startZOdporucania(o)` vo `volby.ts` (výskyt odporúčania alebo
   predvolený výskyt dlaždice + `aj`); `startOdporucania` v pohľade sa nemenil (B1 ho nahradí). **`VyskytStartu.ak`** sa
   vyhodnotí nad voľbami zákazky spolu s ostatnými výskytmi štartu (aj v `konfigZRychlehoStartu`) – prívod sa pridá aj
   vtedy, keď doska už v zákazke je.
6. **`overDefiniciu`** – mriežka bez veci a vec v mriežke bez opakovania sú `upozornenia` (pole výsledku iba keď
   nejaké sú, aj pri `ok: false`); zvyčajné počty a deliteľ sú kanonické celé čísla v zod schéme.
7. **Značka `chodba`: `ZNACKY_MIESTNOSTI.Chodba` ostáva `[]`** (odchýlka od §7.4). So zmenou by sa zmenili vstupy
   testov 01 – 03 (`miestnostiVzoru`, zlatý reťazec textu pre AI) a `naplnSablonyMiestnosti` by prázdnej šablóne Chodba
   značku dopĺňal pri každom nasadení (aj keď ju Admin odoberie). Novú inštaláciu pokryje seed 04 – beží v tej istej
   transakcii hneď po založení šablón a Chodbe značku pridá; miestnosti vzorovej zákazky ostávajú bez nej ako v ostrej.
8. **Definícia 04 – dáta:** MJ riadkov z cenníka (`OdkazyKatalogu04.mj`, záloha v definícii); „Vlastná položka“ na
   konci každého kroku okrem mriežky (ukážka `htmlNova`); sekcie krokov podľa najčastejšej sekcie riadkov – Miestnosti
   „Elektromontážne práce“, Spotrebiče „Montáž svietidiel …“, Rozvádzač „Rozvádzač“, Sekanie „Elektromontážne práce“,
   Na záver „Elektroinštalačný materiál“. Káble internetu, dosky a ventilátora sú upraviteľné a so značkou `kabel`
   (ukážka: `KABLE`); prívod a pospojovanie upraviteľné bez značky. Ikony sú názvy z §5 (kreslí ich B1).
9. **Zlatá sada:** všetky čísla §3.6 na cent; Kompletná presne 2 969,4041000018 (prirážky na 10 miest), Iba výmena
   451,6946000018, Kuchyňa 717,7298000003. Nad vzorovou zákazkou (Chodba bez `chodba`) dá Kompletná v Chodbe 1 / 1 / 1 / 0.
10. **Mimo územia fázy A, iba aby sa typ zostavil:** `components/sprava/konfiguratory/definicia/UlozitDoSpravy.tsx`
    (veta dialógu pre `druh: 'pravidlo'`) a `lib/data/sprava/definicie.ts` (`druh: 'pravidlo'` zatiaľ hláška „ešte nie
    je hotové“ – zápis do Správy dorobí B2). `lib/konfigurator/dynamicky/pohlad.ts` zmenu nepotreboval.
11. **Výstup 01 – 03** stráži `snimka-0102.test.ts` (doplnená o `snimkaVolieb` 01 / 02, miestnosti bez `chodba`)
    a nový `snimka-03.test.ts` (generátor, odhady, štarty aj bez miestností, nové výskyty, snímka cien, akcie nad
    kusmi, 40 náhodných volieb) – odtlačky vyrobené nad `k15` 1eb51b4 pred zmenou jadra, zhodné.
12. **E2E po fáze A** (`desk-1440`, výber zo zadania fázy: k4-krok1, k4-vymery, k4-ram, k7-*, k10-agent-panel,
    k11-agent-prace, k12-suvislosti-prace, k13-*, k14-*): 136 prešlo, 4 preskočené, 1 zlyhal –
    `e2e/k4-vymery.spec.ts:72` podľa §9.2 (berie `elektroinstalacia` ako konfigurátor bez definície; po seede 04 polia
    výmer 1 namiesto 4 – presun urobí B3). Dočasný dymový test (zmazaný): 04 sa otvorí dnešným editorom, rýchle štarty
    „34 položiek · 2 969 €“, „8 · 452 €“, „21 · 718 €“, Kompletná = 34 položiek · 2 969,40 €, Vrátiť, vec a kroky bez
    chyby v konzole. **Pre B1:** sumy vecí a krokov v dnešnom pohľade sú pri zlúčených riadkoch 0 € (`suhrny` sčítava
    riadky podľa kľúča výskytu) – treba ich rátať z `castiRiadkov` / `odhadVolieb` (§3.4).

### Fáza B – B1 obrazovka, B2 Správa, B3 integrácie

Stav 26. 11. 2026 (vetvy `k15-b1`, `k15-b2`, `k15-b3` zlúčené do `k15` bez konfliktov, šev obrazovka – agent 73399e6).

**B1 – obrazovka v zákazke (§5).**

1. **Sumy zo súčtov častí:** `zakladSum` v `pohlad.ts` = `castiRiadkov` + engine nad časťami (kontext `sumy`); kroky,
   veci a výskyty pri zlúčených riadkoch („4 · 1 632 €“, veci 743,57 · 319,18 · 365,20 · 203,62). Bez zlučovania (01 – 03)
   je základ ten istý objekt ako predtým. Rýchle štarty podľa `nicNiePridane`, „Pridať oboje“ cez `startZOdporucania`.
2. **Cena v poli editora a na čipe = predaj z cenníka** (`riadokCeny`, `predajKatalogu` volajú `poliaCeny`
   s `predajZCennika`) – Kryt zásuvky 1,2112 v poli, na čipe, v hlavičke stĺpca aj v rozpočte.
3. **Ikony:** 15 namiesto 13 (zásuvka, vypínač, svetlo, internet, doska, ventilátor, LED pás, TV, rozvádzač, prívod,
   skrinka, pospojovanie, kábel, prieraz, suť); „sadra“ sa nekreslí (definícia ju nemá); „drazka“ ostala tvarom z 01
   (zmena by zmenila 01 a 02).
4. **Texty:** ďalší stĺpec s rovnakými voľbami „Zásuvky (2)“ (UKS 5; ukážka „Zásuvky 2“); súhrn karty miestnosti
   tvarmi z definície („1 internetová zásuvka“, ukážka „1 internet“); veta deliteľa pri 1 „1 na [1] – rovnako ako
   zásuvky“; oznam ✕ zlúčeného riadku v 1. páde („– zásuvky, vypínače a internet“); Cestovné bez výjazdov – všeobecná
   veta „Doplňte množstvo – kým nie je, v rozpočte sa neráta.“ (ako Doprava v 03); riadok rozpočtu „40 ks × 0,33 €“
   (formát 01 – 03); pole ceny so 4 desatinnými miestami (existujúce `PoleCeny`).
5. **„Vyplniť zvyčajné počty“ je vedľajšie tlačidlo** (ako odporúčania 01 – 03; ukážka plné) – hlavné ostáva „Ďalej“.
6. **Klávesnica:** Tab ide po poliach a preskočí − / + (inak 96 zastávok), šípky menia počet, Enter = ďalší riadok
   toho istého stĺpca (iba tabuľka).
7. **Nový rozvádzač** sa kreslí ako Rozvody v 03 (riadok výskytu s rozbalením), ukážka ukazuje zloženie hneď.
8. **Pás miestností** pri definícii bez okien ukazuje „7 miestností“ bez ikon okna (`pasMiestnosti().okna` podľa tvaru
   definície; 01 a 03 s oknami).
9. **Prázdny stĺpec:** voľba alebo prepis ceny v editore prázdneho stĺpca ho „zhmotní“ (vec zapnutá bez kusu, UKS 12);
   kým sa nič nezmení, nič sa neuloží. Kľúč stĺpca je `<vec>:<poradie>` – prvé číslo v prázdnom stĺpci nestratí focus.
10. **Spoločné prvky 01 – 03** dostali iba voliteľné vetvy (`RiadokMaterialu` – pole na kus a veta pod riadkom,
    `PoleCisla` – voľba `upravene`, `PasMiestnosti` – `okna`, `EditorVeci`, `SkupinaMaterialu`, `RozpocetNazivo`);
    výstup a vzhľad 01 – 03 overujú E2E k7 / k13 / k14 a prechod očami fázy C.
11. **Výkon:** memo bunky (pole bez odberu kontextu, stabilné akcie cez ref) a riadkov rozpočtu; cieľ < 50 ms pri 4×
    CPU nesplnený (medián 80 – 100 ms) – fáza C pozri nižšie.

**B2 – Správa (§6).**

1. **Matica zvyčajných počtov:** prázdne políčko = pre typ pravidlo nie je (miestnosť sa riadi ďalším typom); prázdny
   stĺpec = vec sa nevypĺňa (prvé číslo zvyčajné počty zapne); „Iná miestnosť“ veci s pravidlami je povinná; nový typ
   bez čísla drží riadok, kým ho Admin neodoberie.
2. **Náhľad:** kým žiadna šablóna nie je „v novej zákazke“ (ostrá DB), veta znie „Na N miestnostiach zo šablóny: …“
   nad všetkými šablónami (aj Komora, Balkón – čísla sa líšia od 25 / 12 / 16 / 3); miestnosť šablóny bez mena sa volá
   kódom.
3. **Tvar, nie kód:** „Ako sa ukážu veci“ sa ukáže aj pri kroku 03 s vecami (03 sa nezmení, kým Admin neprepne);
   deliteľ a „Rátať kusy / riadky“ aj pri pravidle 03 Rozvody (predvolene ako doteraz); „Číslo sa dá zmeniť v zákazke“
   aj pri súčastiach 03 s `krat` (zodpovedá jadru, §11 fáza A bod 4).
4. **Vlastná prirážka** sa ukladá vlastným malým formulárom „Prirážka“ v sekcii Cena (nie v „Údaje položky“); voľba
   z §10.1 bodu 1b pri novej cene sa nestavala (bod 11 – nová nákupná cena prirážku zachová sama).
5. **`?krok=<id>`** pri `?zalozka=dlazdice` otvorí panel kroku (cieľ odkazu „Zvyčajné počty“); pravidlo zo zákazky
   s `krat` 1 pole `krat` odstráni (ako formulár).
6. **Chyba z k14 opravená:** voľby definície (`prepisPodlaPolozky`, `zlucitRiadky`, `predajZCennika`) neboli časťou
   auditu – samotná zmena voľby sa ticho neuložila; pribudla časť `volby`.

**B3 – agent, AI, skripty (§8.1).**

1. Príklad „vyplň zvyčajné počty“, kým má niektorá prázdna miestnosť zvyčajné počty (nie iba pri celej prázdnej
   mriežke); druhý príklad „pridaj 2 zásuvky do miestnosti Obývačka“ – pravidlo pozná aj „do miestnosti <názov>“
   a koncovku „inde“ (čip „Inde“).
2. „vyplň zvyčajné počty do <miestnosť>“ do miestnosti, ktorá už niečo má, nič nedá a povie to (počty by sa zdvojili).
3. AI pri veci v mriežke: miestnosti a kusy sú povinné (bez nich chyba pre model), 0 je dovolená (cieľ),
   `["zvycajne"]` dopĺňa iba miestnosti, kde vec ešte nie je; „nič sa nemení“ = veta `vynechane`, nie chyba.
4. Skript s ručne upravenými počtami v mriežke dá zvyčajné počty (nie k14 „predvolené miesto s celkovým počtom“ – pri
   zásuvkách bez miesta by všetko išlo pod „Inde“); nové pole `Nezahrnute.upravyZvycajne` a vlastná veta.
5. Tvary veci z definície sú ďalšie názvy v pravidle „pridaj …“ („internetové zásuvky“ by inak išli AI).
6. Blok 04 v texte pre AI bez `viacVyskytov` a s kratšou vetou o veciach (3 484 znakov); bloky 01 a 03 bajtovo rovnaké.
7. `e2e/k4-vymery.spec.ts` (polia výmer) presunutý na `rezijne-naklady` (posledný v poradí, bez definície; §10.1 bod 8).

### Fáza C – spojenie, celá kontrola a dokumenty

Stav 27. 11. 2026 (vetva `k15`). Švy medzi balíkmi overuje `e2e/k15-elektroinstalacia.spec.ts` (celá cesta v jednom
ťahu, „Uložiť do Správy“ pravidla a ceny, odkaz „Zvyčajné počty“ a zmena kuchyne 7 → 9, prirážka konfigurátora
10 → 15 %, agent na mriežke, staršie zákazky, súbeh, odoslaná verzia, XLSX); ostatné časti cesty `k15-skladanie-elektro`,
`k15-sprava-elektro`, `k15-integracie`.

**Opravené pri spojení:**

1. **História zmien** – časť definície `volby` (B2) mala popis „Časť definície · zmenené“; teraz „Ceny a riadky
   v zákazke – rovnaké položky v jednom riadku“ so zapnutými voľbami (`components/sprava/historia/popisy.ts`).
2. **„Aktualizovať cenník touto cenou“** (`DialogPodrobnosti`) pri položke s vlastnou prirážkou zmenil prirážku bez
   slova; `ulozDoCennikaDb` vracia vetu `predajSVlastnouPrirazkouDb` (`VysledokUlozeniaDoCennika.sprava`) a dialóg ju
   ukáže pod tlačidlami.
3. **Rámik boxu mriežky** – nepriehľadný sticky stĺpec miestností prekrýval vnútorný tieň `ramik` (box bez ľavého okraja
   a bez horného nad stĺpcom Miestnosť); obal tabuľky má `m-px`.
4. **Výkon** – zoznam prác pre panel Agent (`dlazdicePrikazu`, jeho prihlásenie do panela) a riadky rozpočtu naživo sa
   skladajú z odložených volieb (`useDeferredValue`); obrazovka a suma sa prekreslia hneď. Merania v ODCHYLKY (k15).

**Overené bez zmeny kódu:** agent „pridaj 6 zásuviek do obývačky“ prejde na krok s mriežkou, otvorí editor stĺpca
a ukáže mriežku; „vyplň zvyčajné počty“ editor neotvorí; „pridaj 4 zásuvky“ → čip miestnosti → kusy v bunke (aj pri 390).
„Uložiť do Správy“ zo zákazky: „5 m na kus sa uloží …“, „1 na každých 5 zásuviek …“, cena krytu s vlastnou prirážkou
(nákup ostane, zmení sa prirážka položky), nová revízia, nová zákazka ich ráta, rozpracovaná ostáva, zhoda „Správa už má tieto
hodnoty“; Rozpočtár tlačidlo nevidí. Odkaz „Zvyčajné počty“ otvorí panel kroku s maticou. Cena v poli = cena v rozpočte
aj po zmene v Správe. Staršia zákazka (Chodba bez `chodba` 1 / 1 / 1 / 0, WC iba s `mokra` 0 / 1 / 1 / 0; vzor s pôvodnými
položkami 04 – suma bez zmeny). Odoslaná verzia na čítanie. XLSX: zlúčené riadky 04 po sekciách, krabice jeden riadok
40 ks.

**Zistené správanie, ktoré ostáva (nie je to chyba švu):**

- ~~„Vrátiť“ z oznamu odobratej miestnosti je spätná zmena~~ – **od kola k18 (R4) neplatí:** kým je odobratie
  posledným krokom histórie, „Vrátiť“ z oznamu je krok späť (ako Ctrl Z) a Ctrl Z potom vráti staršiu zmenu; spätná
  zmena ostáva iba vtedy, keď medzitým pribudol iný krok (docs/KOLO-K18.md R4). Kusy v mriežke sa vrátia oboma cestami.
- **Súbeh zmeny miestností s mriežkou nevolá konflikt:** odobratá miestnosť nemení voľby 04 (kusy ostanú pod jej
  kódom, mriežka ich ukazuje pod „Inde“) ani zlúčené riadky (bez miestností) – zápis druhého okna prejde a nič sa
  nestratí; druhé okno ukazuje starý zoznam miestností, kým sa neobnoví. Súbeh v tej istej veci dá vetu „… medzitým
  zmenil … Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.“
- ~~Panel Agent od 768 px prekrýva pravú časť obsahu~~ – **od kola k18 (R5) neplatí:** pri 768 – 1 279 px rám obsahu
  uvoľní miesto (1 024 – 1 279 px sa skryje bočný panel, 768 – 1 023 px je panel užší), dlaždice, mriežka, spodná lišta
  ani Späť / Ďalej nie sú pod ním (docs/AGENT.md §6); mriežka 04 sa v užšom obsahu (552 px pri 1 024 px) ukáže ako na
  mobile – čipy vecí a zoznam miestností, bez vodorovného posunu (overené fázou C kola k18).
