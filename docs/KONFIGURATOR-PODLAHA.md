# Dynamický konfigurátor 05 „Podlaha“ – návrh stavby (kolo k16)

Stav k 27. 11. 2026. Predloha správania, tabuliek a cien: zadanie ukážky `…/podklady/ukazka05/ZADANIE.md`, klikateľná
ukážka `…/podklady/ukazka05/ukazka-05-podlaha.html` (snímky 01 – 14, `x-*`), kontrolné súčty `…/ukazka05/sumy.mjs` a
**správa ukážky s rozhodnutiami koordinátora `…/podklady/k16/UKAZKA-SPRAVA.md` (platí pred zadaním ukážky; v texte
„UKS bod N“)**. Stavia sa na jadre 01 – 04 (`docs/KONFIGURATOR-DYNAMICKY.md` = návrh 01, `…-MATERIAL.md` = 02,
`…-ZDRAVOTECHNIKA.md` = 03, `…-ELEKTROINSTALACIA.md` = 04 vrátane §10.1 a §11). Rozhodnutia R1 – R16 zo zadania kola
sú záväzné; kde nesedia s kódom, je to v texte **[Rozpor]** a zhrnuté v §10.

Kód som čítal vo vetve `k16` (= `main` 806d0d1, konfigurátory 01 – 04 postavené); databázu som nečítal (dáta cenníka sú
zo zadania kola), nič som nespúšťal okrem `node sumy.mjs` ukážky a dvoch vlastných prepočtov v `…/podklady/k16/navrh/`
(`stavy.mjs` – ďalšie stavy ukážky a presnosť riadku `own`, `tokeny.mjs` – dĺžka textu pre AI). Čo je označené
**neoverené**, som v kóde nedohľadal alebo by to treba vyskúšať.

Skratky:
- **podlaha** – výskyt dlaždice `podlaha` (jedna pridaná podlaha = jeden výskyt, výrobok = voľba parametra `vyrobok`);
- **karta** – voľba parametra `vyrobok` nakreslená ako karta výrobku (laminát, vinyl, drevená, „+ Iná podlaha“);
- **doplnky** – tri dlaždice kroku 2 (Podložka pod podlahu, Soklové lišty, Prechodové lišty);
- **miestnosti podláh** – zjednotenie miestností všetkých výskytov dlaždice `podlaha` (bez vlastného množstva);
- **prepojenie** – návrh podláh z výskytov dlaždice `plavajuca` konfigurátora 01 (iba na čítanie, nie živá väzba).

---

## 1. Zhrnutie

**Čo sa stavia**
- 05 je dynamický konfigurátor na tom istom jadre (R1): definícia `konfigurator_definicia` (`modulKod = 'podlaha'`),
  voľby v `Modul.konfig`, riadky s `konfigKluc` (`<výskyt>:hl`, `<výskyt>:<súčasť>`), ten istý strážca, operácie
  a `SkladanieDynamicke`. **Bez SQL migrácie** – všetko nové je v JSONB (definícia, voľby) a v dátach seedu;
  `katalog_polozka.vlastna_prirazka` (migrácia 0017, k15) a `udaje` / `obrazok_id` položky cenníka už existujú.
- Do jadra pribudne **desať všeobecných schopností** (každá podľa tvaru definície, žiadna vetva „ak modul = podlaha“):
  1. **karty volieb** (`Dlazdica.kartyVolieb`) – výskyty dlaždice ako karty volieb cenového parametra; jedna voľba má
     najviac jeden výskyt, ďalšia karta = ďalší výskyt;
  2. **rezerva výskytu z miestností** – `ParameterRezervy` smie byť aj mimo skupiny materiálu: hlavné množstvo =
     r2(Σ miestností × (1 + r)); `ParameterRezervy.vlastna` = vlastné percento výskytu (pole %);
  3. **vypnutý hlavný riadok** (`Vyskyt.hlavnyVypnuty`) – „neráta sa“, výskyt a všetko, čo sa z neho ráta, ostáva;
  4. **kusy dlaždíc nad množstvom s podmienkou** – `kusyDlazdic.ak` (iba výskyty, ktorých voľby spĺňajú podmienku),
     desatinný deliteľ, rozpis po výskytoch, texty vety (`textDelitela`, `textMimo`);
  5. **odvodené množstvo z miestností inej dlaždice** – `odvodene.velicina` aj `obvodBezDveri` a `pocetMiestnosti`
     (− `menej`), vynechané miestnosti výskytu (`Vyskyt.vynechane`), živý návrh (`VysledokVyskytu.navrh`);
  6. **rezerva a deliteľ pri pravidle `hlavne`** – ⌈r2(obvod × (1 + 5 %)) ÷ 2,4⌉; obe čísla upraviteľné v zákazke
     (`StavSucasti.rezerva`, `delitel`) a „Uložiť do Správy“ (`druh: 'pravidlo'`);
  7. **prepojenie na iný konfigurátor** (`Dlazdica.prepojenie`) – miestnosti a voľba z výskytov dlaždice iného
     konfigurátora (pás návrhu, rýchly štart, „Naraz:“, agent, súvislosti); iba na čítanie, riadky od neho nezávisia;
  8. **výbery miestností** – `soZnackou.okrem` (izby = `izba` a nie `mokra` ani `kuchyna`), návrhy „Naraz:“
     (`Dlazdica.navrhyMiestnosti`), štart „nemá kam“ aj pri zdroji z miestností;
  9. **riadok a hlavička z položky** – `{ material: true }` (názov položky cenníka) v ľubovoľnom riadku, **hlavná
     súčasť** (`Sucast.hlavna` – ✕ v rozpočte odoberie dlaždicu, hlavička ukáže jej množstvo), poznámky výskytu
     (`Dlazdica.poznamky`), podmienka „s miestnosťou“;
  10. **rozpočet naživo po sekciách bez zlučovania** (`rozpocetPoSekciach`) s „odkiaľ“ pri dopočítaných riadkoch.
- Obrazovka z existujúcich komponentov 01 – 04 + nové: `KartyVolieb`, telo bloku podlahy (`KamPojde`, „Naraz:“,
  rezerva s poľom %, hlavný riadok s prepínačom a vetou výpočtu), `PasPrepojenia`, čipy „Kde“ pri lištách, počítadlo
  s návrhom, veta pravidla s dvoma poľami, tri ikony (§5).
- Správa: karty volieb, rezerva, „ráta sa do …“ pri voľbe, pravidlá podložky a líšt, odvodené množstvo, návrhy „Naraz:“,
  prepojenie s mapovaním typov, poznámky, rozpočet po sekciách – formuláre z dnešných prvkov, žiadny JSON (§6).
- Seed: definícia 05 (2 kroky, 4 dlaždice), 2 nové položky s cenou „príklad“, vlastná prirážka štyrom položkám
  spoločným pomocníkom s 04, 3 rýchle štarty, 1 odporúčanie, prepojenie na 01 (§7). Agent bez AI, AI `navrhni_prace`,
  skripty (§8).

**Čo sa nestavia:** „Začať odznova“ z ukážky (UKS 1), hárok s typom miestnosti (UKS 3 – typ = značky šablóny), voľby
podláh priamo z cenníka (R3 cesta b, §6.1), živá väzba na 01 (R9), dve rezervy pre ten istý výrobok (jeden výrobok =
jeden výskyt, R2), skript s vynechanými miestnosťami líšt (§8.1), zvyklosti z odoslaných ponúk, prevod pôvodných
položiek na voľby (R14).

**Najväčšie riziká**
1. **Rozsah jadra** – desať schopností naraz; každá je voliteľné pole alebo nový člen únie, ale dotýkajú sa
   `generuj.ts`, `volby.ts`, `akcie.ts`, `pohlad.ts` aj zod. Prvý krok fázy A je **snímka 04** (§9.1); 01 – 03 strážia
   `snimka-0102.test.ts` a `snimka-03.test.ts`.
2. **Presnosť riadku `own` na pol cente** – stav ukážky „kombinácia, lišta 2,5 m“ je presne 2 091,2250 €; engine
   s prirážkou na 10 miest dá 2 091,2250000033 → 2 091,23 € (zhoda len vďaka kladnej chybe laminátu). Zlatá sada musí
   tieto stavy obsahovať (§3.5, §10 bod 13).
3. **Testy, ktoré dnes berú Podlahu ako starý tabuľkový konfigurátor a jej zostavu** (`k4-skladanie`, `k4-cesta`,
   `k8-vymery`, `k4-vymery` …) po seede padnú – presun je samostatná práca (§8.5), nie drobnosť.
4. **Údaje výrobku v ponuke** – generované riadky majú `udaje: {}`; ponuka 05 neukáže výrobcu, dekor ani rozmer, ktoré
   dnes nesú ručné položky (§8.3, §10 bod 10 – rozhodne koordinátor).
5. **Šev prepojenia** – stav 01 má dnes iba pohľad (`ZakladPohladu.ine`), nie akcie; pás, štart, agent a súvislosti ho
   musia brať z jedného miesta (§4.2, §9.2).

---

## 2. Typy a schémy

### 2.1 Princíp a R1 (bez migrácie)

- Nové polia zdieľaných typov sú **voliteľné** (`?:`, `.optional()`); uložené definície a voľby 01 – 04 prejdú bez
  úpravy, `KontrolaDefinicie` a `KontrolaSchem` strážia zhodu typov so zodom ďalej.
- **Aditívnosť:** generátor, pohľad aj snímka cien sa pre definíciu bez nových polí správajú bajtovo rovnako (nové polia
  výsledku vznikajú iba pri nových poliach definície alebo volieb – vzor 02 – 04).
- `Vyskyt.vynechane`, `Vyskyt.hlavnyVypnuty`, `StavSucasti.rezerva` sú JSONB vo voľbách, vlastné prirážky a 2 položky sú
  riadky existujúcich tabuliek. **Migrácia netreba** (ani pri §10 bod 10 – `polozka.udaje` existuje).

### 2.2 Typy (`lib/kalkulacia/konfigurator/typy.ts`)

```ts
// ── nové ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Návrh „Naraz:“ v bloku výskytu: miestnosti podľa výberu alebo podľa prepojenia (`Izby · 3`). */
export type NavrhMiestnosti = { id: Id; text: string; vyber: VyberMiestnosti | { druh: 'podlaPrepojenia' }; slova?: string[] }
/** Návrh výskytov z iného konfigurátora (R9): miestnosti a voľba z výskytov `dlazdica` konfigurátora `modul`. */
export type Prepojenie = {
  modul: string; dlazdica: Id
  /** parameter tam (typ pokládky) → parameter tu (výrobok); voľba tam bez mapovania → `inak` (null = výskyt sa neráta) */
  podla: Id; parameter: Id; volby: Record<Id, Id>; inak: Id | null
  /** „V Stavbe – práca sa kladie plávajúca podlaha“; tlačidlo „{volby} do tých istých miestností“ */
  veta: string; tlacidlo: string
  /** frázy agenta („podlaha ako pokladka“) – normalizované */
  frazy?: string[]
}
/** Tichá veta v bloku výskytu podľa jeho voľby, voliteľne iba kým platí podmienka stavu („kým podložka nie je“). */
export type PoznamkaVyskytu = { ak: PodmienkaVyskytu; text: string; kym?: PodmienkaStavu }
/** Číslo pravidla vo výsledku: použité, z definície a či je upravené v zákazke (vzor `naKus`, `zDlazdic.delitel`). */
export type CisloPravidla = { hodnota: Cislo; povodne: Cislo; upravene: boolean }

// ── zmenené (iba pridané členy a voliteľné polia) ───────────────────────────────────────────────────────────
DefiniciaKonfiguratora & { rozpocetPoSekciach?: boolean; udajeDoRiadku?: boolean /* iba pri rozhodnutí §10 bod 10 */ }
Dlazdica          & { kartyVolieb?: { parameter: Id; nadpis: string }; navrhyMiestnosti?: NavrhMiestnosti[]; prepojenie?: Prepojenie; poznamky?: PoznamkaVyskytu[] }
ParameterRezervy  & { vlastna?: { text: string } }                       // čip „vlastná“ + pole %
ZdrojMnozstva       { druh: 'odvodene'; velicina: 'obvod' | 'obvodBezDveri' | 'pocetMiestnosti'; zDlazdice: Id; menej?: Cislo; popis?: string; popisJedna?: string }
PravidloSucasti     { druh: 'hlavne'; krat?: Cislo; rezerva?: Cislo; delitel?: Cislo; textDelitela?: string }
PravidloSucasti     { druh: 'kusyDlazdic'; …; delitel?: Cislo /* desatinný */; ak?: PodmienkaVyskytu; textDelitela?: string; textMimo?: string }
Sucast            & { hlavna?: true }
VyberMiestnosti     { druh: 'soZnackou'; znacky: string[]; okrem?: string[] }
VyskytStartu      & { podlaPrepojenia?: true }
Odporucanie       & { frazy?: string[] }
PodmienkaStavu      { dlazdica: Id; ak?: PodmienkaVyskytu; sMiestnostou?: true }
Vyskyt            & { hlavnyVypnuty?: true; vynechane?: string[] }
StavSucasti       & { rezerva?: Cislo }                                   // `delitel` smie byť desatinný
VysledokVyskytu   & { rezerva?: { percento: Cislo; zaklad: Cislo }; navrh?: Cislo; vynechane?: RozpisMiestnosti[]; hlavnyVypnuty?: true }
SucastVyskytu     & { zHlavneho?: { zaklad: Cislo; sRezervou: Cislo; rezerva?: CisloPravidla; delitel?: CisloPravidla } }
SucastVyskytu.zDlazdic & { vyskyty?: { vyskyt: string; dlazdica: Id; pocet: Cislo; rata: boolean }[] }
PolozkaDefinicie  & { udaje?: { vyrobca?: string; popis?: string; rozmer?: string }; obrazok?: string | null }
```

### 2.3 Vysvetlenie polí

- `kartyVolieb { parameter, nadpis }` – dlaždica (musí mať `opakovanie`) sa v kroku nekreslí ako dlaždica, ale ako
  mriežka kariet: karta = voľba parametra `parameter` (typ `cena`, z definície aj vlastné voľby zákazky) a „+ Iná …“
  z `parameter.vlastna`. Klik na kartu bez výskytu pridá výskyt s tou voľbou (bez miestností – `predvoleneMiestnosti:
  ziadne`) a otvorí ho; klik na kartu s výskytom ho iba otvorí (UKS 4). `nadpis` = „Pridané podlahy“ nad blokmi.
  Jedinečnosť (voľba najviac v jednom výskyte) držia akcie (`pridajKartu`, agent, AI, štart); generátor ju nevyžaduje.
- `ParameterRezervy` mimo skupiny – pri dlaždici so zdrojom `miestnosti` je to **rezerva výskytu**: hlavné množstvo
  výskytu (a teda hlavný riadok, `kusyDlazdic` z neho, súhrny) = r2(Σ miestností × (1 + r ÷ 100)), ROUND_HALF_UP.
  `vlastna` – výskyt smie mať namiesto id voľby **kanonické číslo 0 – 100** („8“); `hodnotaParametra` z neho urobí
  voľbu `{ id: '8', nazov: '8 %', percento: '8' }` s `vlastna: true` (podmienky na ňu `je` neplatí). Vlastná voľba zo
  zoznamu `vlastneVolby` sa pre rezervu nepoužije (zdieľala by sa medzi podlahami, §10 bod 2).
- `Vyskyt.hlavnyVypnuty` – hlavný riadok výskytu nevznikne („neráta sa – podlahu kupuje klient“); množstvo, miestnosti,
  cena aj súčasti sa rátajú ďalej, `kusyDlazdic` a `odvodene` výskyt vidia (R4).
- `odvodene` – miestnosti = zjednotenie miestností aktívnych výskytov `zDlazdice` bez vlastného množstva (dnešné
  `mnozstvoOdvodene`, silikón 01), mínus `Vyskyt.vynechane`. `obvodBezDveri` = Σ veličiny; `pocetMiestnosti` =
  max(0, počet − `menej`), ráta sa aj miestnosť bez rozmeru. `popis` / `popisJedna` – vety pri návrhu („o jednu menej než
  miestností s novou podlahou“, „Jedna miestnosť – prechodová lišta zvyčajne netreba.“). `VysledokVyskytu.navrh` =
  hodnota pravidla (iba `pocetMiestnosti`, aj pri vlastnom množstve – „upravené · návrh 4“), `vynechane` = vynechané
  existujúce miestnosti (iba keď výskyt pole má – čipy „Kde“ ich kreslia vypnuté).
- `hlavne.rezerva` / `hlavne.delitel` – q = hlavné × krat → r2(× (1 + rezerva ÷ 100)) → ⌈÷ deliteľ⌉ (celé, nahor);
  poradie zaokrúhlení je záväzné (`sumy.mjs`: dĺžka s rezervou na 2 miesta, potom nahor). `textDelitela` = „lišta má“.
  Pri upraviteľnej súčasti platí `StavSucasti.rezerva` / `delitel` (vzor `krat`, §11 fáza A bod 4 návrhu 04).
- `kusyDlazdic.ak` – N = Σ hlavných množstiev výskytov dlaždíc so značkou, ktorých voľby `ak` spĺňajú (podložka iba
  pod podlahy so značkou voľby `podlozka`); `zDlazdic.vyskyty` = rozpis každého výskytu (aj nespĺňajúceho – `rata: false`,
  pohľad z neho urobí „Vinyl SPC má podložku v sebe“ s `textMimo`). `textDelitela` = „jedno vystačí na“ (chýba =
  dnešné „1 na každé“). Bez `ak` výstup ako 03 / 04.
- `Sucast.hlavna` – súčasť nesie dlaždicu bez hlavného riadku: ✕ jej riadku v rozpočte odoberie výskyt (nie iba vypne
  súčasť) a hlavička dlaždice ukáže jej množstvo („4 bal · 197,78 €“). Najviac jedna v dlaždici.
- `{ material: true }` mimo skupiny – text = `SnimkaCeny.nazov` položky riadku → názov zvolenej voľby (hlavný riadok:
  víťazná voľba `cenaVyskytu`; súčasť: voľba parametra jej ceny `podlaParametra`) → názov súčasti / dlaždice. Riadok
  podlahy „Podlaha laminátová HOME Classic, klik sys. – Obývačka, Spálňa, Detská izba“, vlastná „Korok – Detská izba“.
- `soZnackou.okrem` – miestnosť má aspoň jednu z `znacky` a žiadnu z `okrem`. Ostatné druhy výberu bez zmeny.
- `navrhyMiestnosti` – tiché čipy „Naraz:“ v bloku výskytu s počtom („Izby · 3“); `podlaPrepojenia` = miestnosti
  výskytov dlaždice prepojenia; `slova` = tvary pre agenta („izby“, „izieb“). Čip bez miestnosti sa nekreslí.
- `prepojenie` – §2.2; číta stav iného modulu z `ine` (§4.2). `VyskytStartu.podlaPrepojenia` = výskyt štartu sa rozpadne
  na jeden výskyt za každú mapovanú voľbu (01 s laminátom a vinylom = dve podlahy) s miestnosťami tých výskytov 01.
- `PodmienkaStavu.sMiestnostou` – aspoň jeden pridaný výskyt má miestnosť (kód) alebo vlastné množstvo; odporúčanie
  „Pridať všetky tri“ sa bez podlahy s miestnosťou neukáže (ukážka `vys.sPodl.length`).
- `poznamky` – „Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.“ (`kym: { nie: { dlazdica: 'podlozka' } }`)
  a „Podložka je súčasťou podlahy.“; pohľad ich vyhodnotí `platiPodmienkaVyskytu` a `platiStav`.
- `rozpocetPoSekciach` – rozpočet naživo po sekciách modulu (dnes iba pri `zlucitRiadky`, `pohlad.ts:736`) bez zlučovania.
- `PolozkaDefinicie.udaje` / `obrazok` – druhý riadok karty a obrázok; načítajú sa so stránkou (`cenyKatalogovDb` –
  dnes `nazov`, `mj`, `aktivna`, `vlastnaPrirazka`), **do volieb zákazky sa neukladajú** (§6.1).

### 2.4 Zod schémy (čo kde pribudne)

| Súbor | Schéma | Zmena |
|---|---|---|
| `lib/konfigurator/dynamicky/definicia.ts` | `vyberMiestnostiSchema` | `soZnackou`: `okrem: z.array(znackaSchema).min(1).max(20).optional()` |
| tamže | `zdrojMnozstvaSchema` | `odvodene`: `velicina: z.enum(['obvod', 'obvodBezDveri', 'pocetMiestnosti'])`, `menej: cele(0, 99).optional()`, `popis`, `popisJedna: text(160).optional()` |
| tamže | `parameterSchema` (rezerva) | `vlastna: z.strictObject({ text: neprazdny(40) }).optional()` |
| tamže | `pravidloSucastiSchema` | `hlavne`: `rezerva: percento0až100.optional()`, `delitel: kladneMnozstvo().optional()`, `textDelitela: neprazdny(60).optional()`; `kusyDlazdic`: `delitel: kladneMnozstvo()` (dnes `cele(1, 999)`, riadok 184), `ak: podmienkaVyskytuSchema.optional()`, `textDelitela`, `textMimo: neprazdny(80).optional()` |
| tamže | `sucastSchema` | `hlavna: z.literal(true).optional()` |
| tamže | `dlazdicaSchema` | `kartyVolieb`, `navrhyMiestnosti` (max 10), `prepojenie` (`volby: z.record(id, id)`, `frazy` max 10), `poznamky` (max 10) |
| tamže | `podmienkaStavuSchema` | leaf `{ dlazdica, ak?, sMiestnostou: z.literal(true).optional() }` |
| tamže | `vyskytStartuSchema`, odporúčanie | `podlaPrepojenia: z.literal(true).optional()`; odporúčanie `frazy: z.array(text(120)).max(10).optional()` |
| tamže | `definiciaSchema` | `rozpocetPoSekciach`, `udajeDoRiadku: z.boolean().optional()` |
| `lib/operacie/schemy-konfiguratora.ts` | `vyskytSchema` | `hlavnyVypnuty: z.literal(true).optional()`, `vynechane: z.array(kodMiestnostiSchema).max(200).optional()` |
| tamže | `stavSucastiSchema`, `delitelSchema` | `rezerva: percento 0 – 100 .optional()`; `delitelSchema` kladné desatinné číslo (celé 1 – 999 prejdú ďalej) |
| `lib/konfigurator/dynamicky/ulozenie.ts` | `pravidlo` | `rezerva: percento.nullable()` vedľa `krat`, `delitel` (desatinný) |

**[Narazí na kód]** `lib/operacie/konfig.ts` (`normalizujVyskyt`, `stavSucasti`) skladá výskyt pole po poli –
`hlavnyVypnuty`, `vynechane` (zoradené kódy) a `rezerva` musí doplniť, inak by ich `konfig.nastav` potichu zahodil
(rovnaké varovanie ako 02 – 04). `kodyVoVolbach` (`kusy.ts:145`) musí rátať aj `vynechane` – kód odobratej miestnosti
by inak nová miestnosť zdedila a lišty by ju potichu vynechali. Test round-trip v `konfig.test.ts`.

### 2.5 Validácia (`overDefiniciu`)

1. Rezerva mimo skupiny iba pri zdroji `miestnosti` (dnes chyba „Rezerva patrí iba do materiálu k práci.“,
   `definicia.ts:658`), najviac jedna na dlaždici, percentá do 100.
2. `kartyVolieb.parameter` = parameter typu `cena` tej dlaždice; dlaždica má `opakovanie` a nemá `navrhMnozstva`.
3. `kusyDlazdic` nad dlaždicou so zdrojom `miestnosti` **iba s deliteľom** (dnes chyba „… sa neráta na kusy“, `NA_KUSY`,
   riadok 762); `ak` sa overí nad parametrami každej dlaždice so značkou (`overVyskytu`).
4. `hlavne.rezerva` / `delitel` – kladné, rezerva do 100; `Sucast.hlavna` najviac raz a iba pri `bezHlavnehoRiadku`.
5. `odvodene.zDlazdice` so zdrojom `miestnosti` (ako dnes); `menej` iba pri `pocetMiestnosti`.
6. `navrhyMiestnosti.podlaPrepojenia` a `VyskytStartu.podlaPrepojenia` iba pri dlaždici s `prepojenie`.
7. `prepojenie` – iný modul; so `zdroje` (aktívne definície, ako `zKonfiguratora` k14): dlaždica tam existuje, `podla` je
   parameter s voľbami, kľúče `volby` sú jeho voľby a hodnoty voľby `parameter` tu; chybné prepojenie seed vynechá
   s hlásením (vzor odporúčaní 03).
8. `{ material: true }` mimo skupiny povolený (dnes `overSablonuMaterialu`, riadok 722, iba v skupine).
9. `poznamky[].ak` nad parametrami dlaždice, `kym` cez `overStav`.

### 2.6 Príklad: štyri dlaždice v schéme

`‹…›` = UUID položky cenníka s týmto názvom (seed ju dohľadá, §7); `sucast`, `vCena`, `vs` ako v
`lib/data/jadro/definicie/{stavba-praca,elektroinstalacia}.ts`; `vRez(id, nazov, percento, x)` = voľba rezervy
(`VolbaPriplatku`, vzor `vRezerva` v `stavba-material.ts`); `M` = `{ miestnosti: true }`, `MAT` = `{ material: true }`.

```ts
const PODLOZKA = 'podlozka'                                  // značka voľby: podlaha potrebuje podložku (R5)
const potrebuje: PodmienkaVyskytu = { parameter: 'vyrobok', znacka: PODLOZKA }

// 1) Podlaha – karty výrobkov, miestnosti s plochou, rezerva, vypínateľný hlavný riadok (Vyskyt.hlavnyVypnuty)
const podlaha = dlazdica({ id: 'podlaha', nazov: 'Podlaha', ikona: 'parkety', mj: 'm²', nazovHlavnej: 'Podlaha', znacky: ['podlaha'],
  mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'ziadne' }, odhadPriVlastnom: null },
  parametre: [
    { typ: 'cena', id: 'vyrobok', nazov: 'Podlaha', podmienka: null, predvolena: 'laminat', pravidlo: null, ukazCenu: false,
      vlastna: { druh: 'nazovCena', text: 'Iná podlaha', znacky: [PODLOZKA] },                        // UKS 10
      volby: [vCena('laminat', 'Laminát HOME Classic', '‹Podlaha laminátová HOME Classic, klik sys.›', { kratko: 'laminát', znacky: [PODLOZKA] }),
              vCena('vinyl', 'Vinyl SPC, klik', '‹Podlaha vinylová SPC, klik sys.›', { kratko: 'vinyl' }),
              vCena('drevena', 'Drevená trojvrstvová', '‹Podlaha drevená trojvrstvová›', { kratko: 'drevená', znacky: [PODLOZKA] })] },
    { typ: 'rezerva', id: 'rezerva', nazov: 'Rezerva na prerez', podmienka: null, predvolena: 'r5', vlastna: { text: 'vlastná' },
      volby: [vRez('r5', '5 % · rovné kladenie', '5', { kratko: '5 %', neutralna: true }), vRez('r10', '10 % · šikmo alebo členité miestnosti', '10', { kratko: '10 %' })] } ],
  nazovRiadku: [MAT, M], opakovanie: { pridatText: 'ďalšiu podlahu' }, skupinaMiestnosti: 'podlaha',
  kartyVolieb: { parameter: 'vyrobok', nadpis: 'Pridané podlahy' },
  navrhyMiestnosti: [
    { id: 'izby', text: 'Izby', vyber: { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }, slova: ['izby', 'izieb', 'izbach'] },
    { id: 'byt', text: 'Celý byt okrem kúpeľne a WC', vyber: { druh: 'bezZnaciek', znacky: ['mokra'] }, slova: ['cely byt okrem kupelne a wc'] },
    { id: 'pokladka', text: 'Ako pokládka v Stavbe – práca', vyber: { druh: 'podlaPrepojenia' } } ],
  prepojenie: { modul: 'stavba-praca', dlazdica: 'plavajuca', podla: 'typ', parameter: 'vyrobok', volby: { lam: 'laminat', vin: 'vinyl', drev: 'drevena' }, inak: null,
    veta: 'V Stavbe – práca sa kladie plávajúca podlaha', tlacidlo: '{volby} do tých istých miestností', frazy: ['podlaha ako pokladka', 'podlaha podla stavby'] },
  poznamky: [{ ak: potrebuje, text: 'Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.', kym: { nie: { dlazdica: 'podlozka' } } },
             { ak: { nie: potrebuje }, text: 'Podložka je súčasťou podlahy.' }] })

// 2) Podložka – bez hlavného riadku; balenia z m² podláh s rezervou, ktoré podložku potrebujú (R5, R6)
const podlozka = dlazdica({ id: 'podlozka', nazov: 'Podložka pod podlahu', ikona: 'podlozka', mj: 'bal', mnozstvo: { druh: 'vypinac' }, bezHlavnehoRiadku: true,
  sucasti: [sucast({ id: 'podlozka', nazov: 'Podložka', nazovRiadku: [MAT], cena: { druh: 'katalog', katalog: '‹Podložka Silenzio Duo›' }, upravitelna: true, hlavna: true,
    mnozstvo: { druh: 'kusyDlazdic', znacka: 'podlaha', tvary: ['m²', 'm²', 'm²'], delitel: '15', ak: potrebuje, textDelitela: 'jedno vystačí na', textMimo: 'má podložku v sebe' } })] })

// 3) Soklové lišty – obvod bez dverí miestností podláh (živo, s vynechanými), rezerva a dĺžka lišty (R7)
const sokel = dlazdica({ id: 'sokel', nazov: 'Soklové lišty', ikona: 'lista', mj: 'm', bezHlavnehoRiadku: true,
  mnozstvo: { druh: 'odvodene', velicina: 'obvodBezDveri', zDlazdice: 'podlaha' },
  sucasti: [sucast({ id: 'lista', nazov: 'Soklová lišta', nazovRiadku: [MAT], mj: 'ks', cena: { druh: 'katalog', katalog: '‹Soklová lišta›' }, upravitelna: true, hlavna: true,
    mnozstvo: { druh: 'hlavne', rezerva: '5', delitel: '2.4', textDelitela: 'lišta má' } })] })

// 4) Prechodové lišty – počítadlo s živým návrhom „počet miestností podláh − 1“ (R8); vlastné množstvo = „upravené“
const prechod = dlazdica({ id: 'prechod', nazov: 'Prechodové lišty', ikona: 'prechod', mj: 'ks', cena: { druh: 'katalog', katalog: '‹Lišta prechodová›' }, nazovRiadku: [MAT],
  mnozstvo: { druh: 'odvodene', velicina: 'pocetMiestnosti', zDlazdice: 'podlaha', menej: '1',
    popis: 'o jednu menej než miestností s novou podlahou', popisJedna: 'Jedna miestnosť – prechodová lišta zvyčajne netreba.' } })
```

---

## 3. Generátor

### 3.1 Vstup a nové čisté funkcie

`VstupGenerovania` sa **nemení** – prepojenie do generátora nevstupuje (R9: návrh, nie väzba). Nové čisté funkcie
(100 % pokrytie):
- `lib/kalkulacia/konfigurator/miestnosti.ts`: `kodyOdvodene(k, zDlazdice, vsetky, vynechane)` (zjednotenie, poradie
  verzie, bez vynechaných) – `mnozstvoOdvodene` ho použije pre všetky tri veličiny;
- `lib/kalkulacia/konfigurator/volby.ts`: `vyberMiestnosti` s `okrem`; `vyskytySPrepojenia(definicia, dl, ine, miestnosti)`
  → `{ volba: Id; kody: string[] }[]` (výskyty dlaždice prepojenia zapnutej dlaždice zapnutého modulu, bez vlastného
  množstva, existujúce miestnosti, zoskupené podľa mapovanej voľby; nemapovaná voľba = `inak`);
- `lib/kalkulacia/konfigurator/podmienky.ts`: `hodnotaParametra` pre vlastné percento rezervy; `platiPodmienkaStavu`
  dostane celý leaf (kvôli `sMiestnostou`).

### 3.2 Algoritmus `generujModul` (iba nové kroky; ostatné ako návrh 01 §4.2, 02 – 04 §3.2)

1. **Príprava** (`priprav`) ako dnes; hodnoty výskytu s vlastnou rezervou (`hodnotaParametra`).
2. **Hlavné množstvo** (`mnozstvoVyskytu`):
   - `miestnosti` bez vlastného množstva: Σ miestností po odpočtoch (dnes); ak má dlaždica viditeľný parameter typu
     rezerva: q = r2(Σ × (1 + r ÷ 100)) a výsledok `rezerva: { percento, zaklad: Σ }` (aj pri 0 %). Pri vlastnom
     množstve sa rezerva neuplatní. Rozpis po miestnostiach ostáva bez rezervy (46,24 m² = 21,84 + 13,60 + 10,80).
   - `odvodene`: kódy = `kodyOdvodene`; `obvod` / `obvodBezDveri` = Σ veličiny (2 miesta po miestnostiach – ako dnes
     obvod); `pocetMiestnosti` = max(0, n − menej) a `navrh` (aj pri vlastnom množstve); `vynechane` = rozpis vynechaných.
3. **Kusy dlaždíc so značkou** (`kusyZnaciek`, `generuj.ts:862`): kľúč mapy = značka **a** `JSON.stringify(ak)` (dnes iba
   značka – dve pravidlá s rôznym `ak` by si prepisovali súčet); N = Σ r2(q) pripravených výskytov, ktoré spĺňajú `ak`
   (q už s rezervou; `hlavnyVypnuty` nerozhoduje); pri `ak` aj `vyskyty`.
4. **Riadky** (`vyrobVyskyt`): hlavný riadok nevznikne pri `hlavnyVypnuty` (výsledok `hlavnyVypnuty: true`, `riadky`
   bez `:hl`); súčasť `hlavne` s `rezerva` / `delitel` podľa §2.3 (decimal.js, `ROUND_CEIL` na celé) a `zHlavneho`;
   `kusyDlazdic` s desatinným deliteľom ⌈N ÷ d⌉ ako dnes (`generuj.ts:435`); `{ material: true }` podľa §2.3.
5. **Ceny** (`poliaCeny`) ako 04: pri `predajZCennika` riadok položky s vlastnou prirážkou ide ako `own` (§3.3).
6. **Kľúče a poradie** ako dnes (`<výskyt>:hl`, `<výskyt>:<súčasť>`), **bez zlučovania**; sekcia súčasť → dlaždica → krok.

Poradie krokov definície nerozhoduje: Podložka aj lišty rátajú z pripravených výskytov Podlahy pred výrobou riadkov
(ako `kusyZnaciek` a silikón 01). **Bez nových polí je výstup 01 – 04 bajtovo rovnaký.**

### 3.3 Ceny a predaj z cenníka (R11)

- Definícia 05 má `predajZCennika: true` a `prepisPodlaPolozky: true` (prepísaná cena platí pre položku v celom module –
  karta, blok aj rozpočet ukazujú to isté). Mechanizmus k15 bez zmeny: snímka `predaj` = round4(nákup × (1 + vlastná))
  iba pri položke s `vlastna_prirazka` (`cenyKatalogovDb`), riadok `own` s prirážkou round10(predaj ÷ nákup − 1).
- Štyri položky cenníka dostanú vlastnú prirážku pri prvom naplnení 05 (§7.3); predaj v engine = 21,7080000003 ·
  49,4461999986 · 8,0643999998 · 30,5244999998 (prepočet `stavy.mjs`) – súčty ukážky na cent sedia (§3.5).
- Dve nové položky (vinyl 24,0000 / 28,8000, drevená 41,0000 / 49,2000) **vlastnú prirážku nemajú** – riadok `inherit`
  s prirážkou modulu 0,2 (28,8 a 49,2 presne); štítok „príklad“ zo snímky (`priklad`), upozornenie pred odoslaním ich
  nájde (nie sú `fixed`).
- Vlastná podlaha (`x-…`) má cenu iba z prepisu pod kľúčom voľby `podlaha.vyrobok.x-…` (`klucPrepisu` pri položke
  null, `ceny.ts:191`) – ako vlastný typ plávajúcej podlahy v 01.
- Karta berie cenu z `cenyOdhadu` (snímka volieb má prednosť pred `cenyDefinicie`, `pohlad.ts:162`) cez
  `predajKatalogu(…, predajZCennika)` – „21,71 € / m²“, presná cena v bublinke, štítok `stitokCeny`.

### 3.4 Hraničné prípady

| Prípad | Správanie |
|---|---|
| podlaha bez miestností | q = 0, žiadny riadok; výskyt je „pridaný“ (rýchle štarty sa skryjú – ukážka `jePrazdne`), karta „pridaná · zatiaľ bez miestností“, veta „Ťuknite na miestnosti, kam táto podlaha pôjde.“; odporúčanie kroku 2 sa neukáže (`sMiestnostou`) |
| miestnosť bez rozmerov | plocha 0, obvod 0 (`chybaRozmer`); čip „Komora · bez rozmeru“, rozpis „(chýba rozmer)“ ako 01; v prechodových lištách **sa ráta** (miestnosť je, prechod treba) |
| zaniknutá miestnosť | kód ostane vo `Vyskyt.miestnosti` / `vynechane`, generátor ho vynechá (`miestnostiVyskytu`); `kodyVoVolbach` ho nedá novej miestnosti; oznam „Odobratá miestnosť …“ ako 01 |
| presun miestnosti medzi podlahami | `prepniMiestnost` / „Naraz:“ presunie (`uvolniMiestnost`, `akcie.ts:211`); lišty sa nemenia (miestnosť ostáva v zjednotení), vynechanie v lištách si miestnosť pamätá |
| vypnutý riadok podlahy | `hlavnyVypnuty`: riadok podlahy zmizne, podložka (m² s rezervou) a lišty ostávajú; v bloku „Neráta sa – …“, „+ 1 053,92 €“ |
| všetky podlahy bez podložky | N = 0 → riadok podložky nevznikne; veta „Zatiaľ žiadna podlaha, ktorá potrebuje podložku – dopočíta sa, keď ju pridáte.“ a rozpis „Vinyl SPC má podložku v sebe“ |
| vlastná podlaha („Korok“, 35 €) | voľba `x-…` so značkou `podlozka` (z `vlastna.znacky`) → podložka ju ráta; riadok „Korok – Detská izba“, cena z prepisu, štítok „vlastná“, „Uložiť do Správy“ |
| položka bez ceny | karta „—“ + „doplňte“, riadok „bez ceny“, skok na pole ceny v bloku (`cielPolozky` – kľúč `<výskyt>:hl`) |
| zákazka bez miestností | pás „Zákazka zatiaľ nemá miestnosti …“, štarty stíšené (`bezMiesta`), pás prepojenia sa neukáže, karta pridá podlahu bez miestností |
| 01 vypnutý alebo bez plávajúcej podlahy | pás prepojenia a čip „Ako pokládka …“ sa neukážu, štart stíšený „V Stavbe – práca sa podlaha nekladie.“ |
| jedna miestnosť s podlahou | prechod návrh 0, riadok nevznikne, veta `popisJedna` |
| rezerva 0 % / vlastná 8 % | 46,24 m² / 49,94 m² (r2 z 49,9392) |

### 3.5 Zlatá sada 05 (nad `MIESTNOSTI_VZORU_01` so značkami `ZNACKY_MIESTNOSTI`, 01 s `plavajuca` lam v m1, m3, m4, m7)

Prvých osem riadkov = kontrolné súčty ukážky (`sumy.mjs`, sedia); ďalšie = stavy overovacieho skriptu ukážky
(`over.mjs`), prepočítané `…/podklady/k16/navrh/stavy.mjs` presne aj so zaokrúhlením riadku `own`.

| Stav | Riadky | Spolu bez DPH |
|---|---|---|
| A Laminát do izieb (štart) | 48,55 m² · 4 bal · 20 ks · 2 ks | **1 474,05 €** / 4 (presne 1 474,0452) |
| B celý byt okrem kúpeľne a WC (štart) | 65,90 · 5 · 28 · 4 | **2 025,69 €** / 4 |
| C ako pokládka v Stavbe – práca (štart) | 55,90 · 4 · 23 · 3 | **1 688,32 €** / 4 |
| laminát Obývačka (iba podlaha) | 22,93 | 497,76 € / 1 |
| laminát izby, rezerva 10 % + tri doplnky | 50,86 · 4 · 20 · 2 | 1 524,19 € |
| vinyl Kuchyňa + Chodba + tri doplnky | 17,35 · (0) · 9 · 1 | 602,78 € / 3 |
| laminát izby + vinyl Kuchyňa, Chodba + tri doplnky | 48,55 · 17,35 · 4 · 28 · 4 | **2 099,29 €** / 5 |
| drevená Obývačka + podložka + sokel (prechod návrh 0) | 22,93 · 2 · 8 | 1 291,56 € / 3 |
| kombinácia, „jedno vystačí na“ 12 | 5 bal | 2 148,74 € |
| kombinácia, lišta 2,5 m | 27 ks | **2 091,23 €** (presne 2 091,2250 – pol cent; engine 2 091,2250000033) |
| kombinácia, lišty bez Chodby | 55,20 m + 5 % = 57,96 → 25 ks | 2 075,10 € |
| kombinácia, prechodové 5 (upravené · návrh 4) | 5 ks | 2 129,81 € |
| laminát izby, vlastná rezerva 8 % | 49,94 m² | 1 084,10 € / 1 |

Odhady na tlačidlách: štarty „4 položky · 1 474 €“, „4 položky · 2 026 €“, „4 položky · 1 688 €“; „Pridať všetky tri ·
420,12 €“ (izby), „· 545,69 €“ (kombinácia); kroky pri A „1 · 1 054 €“ a „3 · 420 €“. Vzorová zákazka:
3 pôvodné položky **898,59 €** bez zmeny. **Pozor:** zlatá sada beží nad `MIESTNOSTI_VZORU_01` (Obývačka 5,2 × 4,2,
Chodba 5 dverí), nie nad `SABLONY_MIESTNOSTI_01` (Obývačka 5 × 4, Chodba 3 dvere) – E2E musí miestnosti zadať s týmito
rozmermi.

### 3.6 Čo testovať (`podlaha.test.ts`, `generuj.test.ts`, `volby.test.ts`, `miestnosti.test.ts`, `podmienky.test.ts`)

1. **01 – 04 bez zmeny:** `snimka-0102`, `snimka-03` a nový `snimka-04.test.ts` (§9.1 krok 0) bez prepísania odtlačkov;
   zlaté sumy 01 11 478,86 €, 02 1 244,32 €, 03 3 008,17 €, 04 2 969,40 € / 34.
2. Zlatá sada §3.5 nad `lib/testy/podlaha.ts` (preklad názvov na pevné id, snímka s `predaj` pri 4 položkách, 2 príklady,
   stav 01 s `plavajuca`): každý riadok a súčet, štarty, odporúčanie, kroky, počty položiek.
3. Rezerva: 46,24 × 1,05 = 48,552 → 48,55; vlastné percento, 0 %, vlastné množstvo bez rezervy; vypnutý hlavný riadok
   ponechá podložku a lišty.
4. `kusyDlazdic.ak`: vinyl sa neráta, vlastná podlaha áno, rozpis výskytov, kľúč mapy podľa `ak`, desatinný deliteľ
   (48,55 ÷ 12 → 5), bez `ak` výstup 04.
5. Odvodené: zjednotenie, vynechanie, zaniknutý kód, presun medzi podlahami, `pocetMiestnosti` 0 / 1 / 5, `navrh` pri
   vlastnom; lišty: r2 pred nahor (stav 2,5 m), rezerva a deliteľ zo zákazky.
6. `soZnackou.okrem` nad šablónou aj staršími zákazkami (WC `mokra, izba` bez `wc` – izby ho vylúčia cez `mokra`).
7. `vyskytySPrepojenia`: 01 vypnutý, dlaždica vypnutá, lam + vin = dve skupiny, vlastný typ 01 = `inak` (null → nič).
8. Determinizmus a náhodné voľby (`nahodne.test.ts`) s `vynechane`, `hlavnyVypnuty`, vlastnou rezervou a kartami.

---

## 4. Operácie, ukladanie, strážca, Vrátiť, zmena miestností

### 4.1 Operácie a ukladanie

- **Nová operácia netreba.** Voľby 05 sú `konfig.nastav`, riadky `polozka.*`; nové polia výskytu v kanonickom tvare (§2.4).
- **Strážca** (`overenie.ts`) a **zosúladenie** bez zmeny – porovnávajú množinu `konfigKluc` a `POLIA_GENEROVANE`
  s `generujModul`, ktorý prepojenie nečíta. 05 nie je závislý modul (`zdrojeDefinicie(def05) = []`).
- **Vrátiť** – každý klik (karta, čip, návrh „Naraz:“, presun, pás prepojenia, štart, odporúčanie, prepínač riadku,
  vynechanie v lištách) = jedna dávka; písanie čísla (rezerva %, m² v balení, rezerva a dĺžka lišty, počet prechodov)
  = jedna značka histórie (`PoleCisla`).

### 4.2 Nové a zmenené akcie (`lib/konfigurator/dynamicky/akcie.ts`)

| Akcia | Čo robí |
|---|---|
| `pridajKartu(k, konfig, id, volba)` *(nová)* | výskyt s voľbou `volba` parametra karty; existujúci výskyt s tou voľbou vráti bez zmeny (otvorí sa); vypnutá dlaždica so zapamätaným výskytom tej voľby sa zapne. Vráti `{ konfig, vyskyt, novy }` |
| `pridajVlastnuKartu(k, konfig, id, vstup, zaklad)` *(nová)* | `vlastnaVolba` + `pridajVlastnuVolbu` (dnes, `akcie.ts:403, 444`) + nový výskyt s ňou – jedna dávka |
| `prepniMiestnost` | **bez zmeny** – presun z inej podlahy už robí (`akcie.ts:233`); oznam v komponente „Kuchyňa: z Vinyl SPC do Laminát HOME Classic“ |
| `pridajMiestnosti(definicia, konfig, id, vyskyt, kody)` *(nová)* | „Naraz:“ – pridá chýbajúce kódy (iba pridáva, na rozdiel od prepínacieho `vsetkyMiestnosti`), presunie z iných podláh; vráti presunuté `{ kod, z: Presun }[]` |
| `pridajPodlaPrepojenia(k, konfig, id, ine)` *(nová)* | pás návrhu: `vyskytySPrepojenia` mínus miestnosti, ktoré už nejakú podlahu majú; za každú voľbu `pridajKartu` + `pridajMiestnosti` – jedna dávka; vráti pridané pre oznam „Laminát: Obývačka, Spálňa, Detská izba a Chodba“ |
| `prepniHlavnyRiadok(konfig, id, vyskyt)` *(nová)* | `hlavnyVypnuty` zapne / zruší |
| `prepniVynechanu(konfig, id, vyskyt, kod)` *(nová)* | čip „Kde“ pri lištách – kód do / z `vynechane` (prázdne pole zanikne) |
| `zvolRezervu(konfig, id, vyskyt, parameter, percento \| null)` *(nová)* | vlastné percento výskytu (kanonicky, 0 – 100); null = predvolená voľba |
| `nastavCisloSucasti` | dostane `pole: 'krat' \| 'delitel' \| 'rezerva'` (dnes si pole vyberá podľa pravidla, k15 §11 A bod 3 – lišty majú dve čísla) |
| `odoberRiadok` | riadok **hlavnej súčasti** odoberie výskyt (`odoberVyskyt`), inak ako dnes (`akcie.ts:577`) |
| `nastavKusy` | bez zmeny (min 1); prechod nepoužíva zdroj `kusy`, ale vlastné množstvo odvodeného (`nastavVlastneMnozstvo`, 0 dovolené), „podľa návrhu“ = `prepniVlastneMnozstvo` (dnes „ručne · vrátiť na výpočet“) |
| `pridajZoStartu` / `konfigZRychlehoStartu` (`volby.ts`) | `VyskytStartu.podlaPrepojenia` (nový voliteľný parameter `ine`, vzor `zdroje`); výskyt z miestností s výberom bez miestnosti sa pri štarte s `bezMiesta` nevloží a ide do `preskocene` s dôvodom `bezMiesta` (dnes iba veci, `volby.ts:336`); karta: výskyt štartu s voľbou, ktorú dlaždica už má, sa zlúči do jej výskytu |

`KontextAkcie` dostane voliteľné `ine` (dnes má iba `zdroje`, `KontextDynamicky.tsx:185`); `modulyOdporucani`
(`praca.ts:65`) bude rátať aj moduly prepojení (premenovať na `modulyNaCitanie`, staré meno ostane ako alias pre 03).

### 4.3 Zmena miestností

Ako 01 bez zmeny: pás a editor miestností s rozmermi (`PasMiestnosti`, `plochy: true` – definícia má zdroj
`miestnosti`), zmena rozmeru prepočíta všetko naživo, nová miestnosť nie je v žiadnej podlahe, odobratá zmizne
z podlahy aj z líšt (kód sa ignoruje), „Vrátiť“ z oznamu je spätná zmena (k15 §11 fáza C). Súbeh dvoch okien ako 01.

### 4.4 Práva

Bez zmeny: voľby mení, kto smie meniť zákazku; „Uložiť do Správy“ (cena, vlastná podlaha, m² v balení, rezerva
a dĺžka lišty, rezerva voľby) vidí iba Admin; Čitateľ vidí iba pridané podlahy (karty bez ceny cenníka – `cenyDefinicie`
null) a doplnky na čítanie.

### 4.5 Všetky miesta v kóde

| Súbor | Funkcia | Čo sa mení |
|---|---|---|
| `lib/kalkulacia/konfigurator/typy.ts` | typy | §2.2 |
| `…/konfigurator/generuj.ts` | `mnozstvoVyskytu`, `mnozstvoOdvodene`, `mnozstvoSucasti`, `kusyZnaciek`, `kusyZnacky`, `vyrobVyskyt` | §3.2 |
| `…/konfigurator/miestnosti.ts`, `volby.ts`, `podmienky.ts`, `kusy.ts`, `nazov.ts` | `kodyOdvodene`; `vyberMiestnosti`, `vyskytySPrepojenia`, štarty; rezerva, `sMiestnostou`; `kodyVoVolbach`; `material` mimo skupiny | §3.1 |
| `lib/konfigurator/dynamicky/definicia.ts`, `ulozenie.ts` | schémy, `overDefiniciu`, `pravidlo.rezerva` | §2.4, §2.5 |
| `lib/operacie/schemy-konfiguratora.ts`, `konfig.ts` | výskyt, stav súčasti, deliteľ, kanonický tvar | §2.4 |
| `lib/konfigurator/dynamicky/akcie.ts` | §4.2 | §4.2 |
| `lib/konfigurator/dynamicky/zosuladenie.ts` | `katalogyVolieb` – `nazvy` aj pre `{ material }` v názve dlaždice | §2.3 |
| `lib/konfigurator/dynamicky/pohlad.ts` | `karty`, `cipyKamPojde`, `navrhyKarty`, `pasPrepojenia`, `vetaRezervy`, `vetaHlavneho`, `vetaDelitela` (text), `cipyVynechania`, `vetaNavrhu`, `poznamkyVyskytu`, `zoznamRozpoctu` (`rozpocetPoSekciach`), `odkialRiadku`, `cenaHlavicky` (hlavná súčasť) | §5 |
| `lib/data/jadro/definicie.ts` | `cenyKatalogovDb` – `udaje`, `obrazokId` do `PolozkaDefinicie` | §2.3 |
| `lib/data/jadro/definicie-seed.ts`, `…/definicie/podlaha.ts` *(nový)*, `lib/testy/podlaha.ts` *(nový)* | seed, `doplnVlastnePrirazky` (z 04) | §7 |
| `lib/data/sprava/definicie.ts` | „Uložiť do Správy“ `pravidlo.rezerva`, vlastná podlaha (`material`) | §6 |
| `overenie.ts`, `lib/store/obchod.ts`, `lib/data/jadro/ukladanie.ts` | – | **bez zmeny** |

---

## 5. Rozhranie v zákazke (R12)

`KonfiguratorModulu` → `SkladanieDynamicke`; dlaždica s `kartyVolieb` sa v kroku kreslí ako `KartyVolieb` + bloky
výskytov, ostatné dlaždice kroku ako dnes. Logika v `pohlad.ts` a `akcie.ts`, komponent nič nepočíta. Snímky ukážky:
01 východzí, 02 laminát s miestnosťami, 03 dve podlahy, 04 – 05 krok 2, 06 hárok, 07 po štarte, 08 tmavá, 09 – 10 pri
1 024, 11 – 14 mobil.

| Prvok ukážky | Stav | Komponent / funkcia |
|---|---|---|
| rám, nadpis, Vrátiť (Ctrl Z), ⋯ | existuje | `HlavickaRamu`, `PonukaDynamicka` („Začať odznova“ ukážky sa nestavia – UKS 1) |
| pás „Miestnosti zákazky“ s plochami + editor miestností | existuje | `PasMiestnosti` (01: „7 miestností · 68,43 m² podlahy“, štítky s plochou, editor s dĺžkou, šírkou, dverami); typ miestnosti = značky šablóny (UKS 3) |
| „Začnite jedným klikom“ (3 štarty, stíšený s vetou) | existuje, rozšíriť | `RychleStarty`; jadro §4.2 (`podlaPrepojenia`, `bezMiesta` pri zdroji z miestností, `ak` k15); popis „4 položky · 1 474 €“ zaokrúhlene (UKS 7) |
| kroky so sumou („Podlaha“ · „Podložka a lišty“) | existuje | `KrokyKonfiguratora`, `SpodnaListaDynamicka` |
| **pás návrhu z 01** („V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach … (53,24 m²).“ + jedno tlačidlo) | **nový** (malý) | `PasPrepojenia` z `pasPrepojenia(z, krok)` – vzhľad `Odporucania`; veta z `prepojenie.veta` + miestnosti, ktoré podlahu ešte nemajú („aj v miestnostiach …“, keď niektoré už majú); tlačidlo z `tlacidlo` (`{volby}` = kratko mapovaných volieb s veľkým písmenom – „Laminát“, „Laminát a vinyl“); klik `pridajPodlaPrepojenia`; všetky majú podlahu = pás zmizne |
| **karty podláh** (vzorka, názov, výrobca · dekor · rozmer, „21,71 € / m²“ + štítok, „+“ / „✓“, „48,55 m² · 1 053,92 €“) | **nový** | `KartyVolieb` z `karty(z, dl)`: `button` (pridaná s `aria-expanded`), dve vedľa seba od 720 px šírky boxu (`@container`), užšie jedna; vzorka = `<img alt="">` obrázka položky (`/api/cennik/obrazok/<id>`, vpísaný na bielej ploche ako k3), inak pokojná plôška s ikonou `parkety` (UKS 9); druhý riadok `vyrobca · popis · rozmer` z `PolozkaDefinicie.udaje` (rozmer „1292x193x10“ → „1292 × 193 × 10 mm“); „+“ vpravo dole (UKS 5); karta vlastnej voľby „vlastná podlaha · zadaná v tejto zákazke“ |
| „+ Iná podlaha“ (čiarkovaná karta → formulár názov + cena za m²) | rozšíriť | `VlastnaVolba` (druh `nazovCena`, placeholder „napr. Korok“) vo variante karty; `pridajVlastnuKartu`; Enter pridá, Esc zruší |
| **blok podlahy** (hlavička so vzorkou, „48,55 m² · spolu 1 053,92 €“, ✕; zbalený riadok „Vinyl SPC, klik · Kuchyňa, Chodba · 17,35 m² · 499,68 €“) | rozšíriť | `VyskytDlazdice` (riadok, ✕ `odoberVyskyt` – existuje) + nové telo `EditorKarty` (jeden otvorený) |
| **„Kam pôjde“** – čipy s plochou, `aria-pressed`, tlmený čip „Kuchyňa · vinyl“ s presunom | rozšíriť | `cipyKamPojde(z, dl, vyskyt)` *(nová – `cipyMiestnosti` 01 ostáva)*: plocha z `velicinyMiestnosti`, meno inej podlahy = kratko jej voľby; `CipPrepinaca` (`inde`); bez „Všetky“ a „Vlastné množstvo“ (nahrádzajú ich návrhy „Naraz:“); prístupný názov „Kuchyňa, 9,52 m², teraz vinyl – presunúť sem“ |
| **„Naraz:“** („Izby · 3“, „Celý byt okrem kúpeľne a WC · 5“, „Ako pokládka v Stavbe – práca · 4“) | **nový** (čip) | `navrhyKarty(z, dl, vyskyt)` – tiché čipy, `aria-pressed` keď sú v podlahe všetky; klik `pridajMiestnosti`, oznam s presunutými |
| **rezerva na prerez** (5 % · 10 % · vlastná [pole %]) | rozšíriť | `ParameterVolby` pre typ rezerva (rádiové čipy) + čip „vlastná“ s `PoleCisla` (`jednotka="%"`, focus a výber po kliku, jedna značka histórie) – `zvolRezervu` |
| **„Z čoho sa to skladá“** (prepínač, „Podlaha“, položka, „46,24 m² + 5 % = 48,55 m² ×“ [cena] štítok, suma; „pôvodná“, „Uložiť do Správy“) | rozšíriť | `RiadokMaterialu` (rozloženie `montaz`) pre hlavný riadok: prepínač = `prepniHlavnyRiadok`, veta `vetaRezervy` (z `VysledokVyskytu.rezerva`), `PoleCeny` bez zmeny; vypnutý: „Neráta sa – napríklad keď si podlahu kupuje klient sám. Podložka a lišty sa k nej rátajú ďalej.“ a „+ 1 053,92 €“ |
| tichá veta podľa podlahy | **nový** (malý) | `PoznamkyVyskytu` z `poznamkyVyskytu(z, dl, vyskyt)` |
| **odporúčanie kroku 2** („K novej podlahe patrí podložka a lišty.“ + „Pridať všetky tri · 420,12 €“) | existuje | `Odporucania` (`aj`, k15); podmienka `sMiestnostou` |
| **dlaždice kroku 2** (vypnutá „od 49,45 € za balenie“ +; zapnutá „4 bal · 197,78 €“ ✓; klik na hlavičku odoberie s Vrátiť) | existuje, rozšíriť | `DlazdicaPrace` (UKS 2); hlavička zapnutej podľa hlavnej súčasti (`cenaHlavicky`); dlaždica bez opakovania s hlavnou súčasťou kreslí telo **hneď** (bez riadku výskytu – na rozdiel od Nového rozvádzača 04) |
| **veta podložky s poľom** („4 bal – jedno vystačí na [15] m² · podlaha 48,55 m²“, rozpis „Laminát HOME Classic 48,55 m² · Vinyl SPC má podložku v sebe“) | rozšíriť | `vetaDelitela` (`pohlad.ts:1676`) s `textDelitela`, desatinným deliteľom a súčtom m² namiesto „máte 25“; rozpis z `zDlazdic.vyskyty` (názov voľby, `textMimo`); `PoleNaKus`; „upravené · pôvodne 15 · pôvodné · Uložiť do Správy“ (k15) |
| **veta líšt s dvoma poľami** („20 ks – obvod miestností bez dverí 43,60 m + [5] % · lišta má [2,4] m“) | **nový** (malý) | `vetaHlavneho(s)` z `zHlavneho`; dva `PoleNaKus`; každé pole vlastné „upravené · pôvodne …“ a „Uložiť do Správy“ (`pravidlo` s `rezerva` alebo `delitel`) |
| **čipy „Kde“ pri lištách** („Obývačka 17,20 m“, ťuk vypne) | **nový** (malý) | `cipyVynechania(gen, vyskyt)` (rozpis + `vynechane`), `prepniVynechanu`; veta „Ťuknutím vypnete miestnosť, kde lišty netreba.“ |
| **počítadlo s návrhom** (− 2 +, „Návrh: 2 – o jednu menej než …“ / „upravené · návrh 2 · podľa návrhu“) | rozšíriť | `JednoduchaDlazdica` (`DlazdicaPrace.tsx:269`) pri `odvodene.pocetMiestnosti`: počítadlo (min 0) nad `vlastne`, veta `vetaNavrhu` (`navrh`, `popis`, `popisJedna`) |
| „+ Vlastná položka“ | existuje | `VlastnaPraca` (`krok.vlastnaPraca`) |
| **rozpočet naživo** (jedna sekcia „Materiál“, riadok podlahy s miestnosťami, „48,55 m² × 21,71 €“, tlmene „odkiaľ“, ✕ s Vrátiť) | rozšíriť | `zoznamRozpoctu` pri `rozpocetPoSekciach` (bez zlučovania); `odkialRiadku` z výsledku („46,24 m² + 5 %“, „1 balenie na 15 m²“, „obvod 43,60 m + 5 %, lišta 2,4 m“, „návrh“ / „zadané“) iba pri riadkoch s novými poliami – 01 – 04 bez zmeny; ✕ hlavného riadku a hlavnej súčasti odoberie výskyt (oznam „Odobraté: Podložka pod podlahu · Vrátiť“) |
| ikony | **nové** | `podlozka` (rola), `prechod` (prechodová lišta), `prepoj` (pás návrhu); karta bez obrázka a sokel berú existujúce `parkety` a `lista` (nové meno pre 01 by zmenilo 01 – poučenie k15) |
| mobil 390 | existuje | spodná lišta a hárok rozpočtu ako 04; karty jedna pod druhou, blok pod kartami |

Riadok položky v doplnkoch („Podložka Silenzio Duo · EGGER“, „Soklová lišta · EGGER · Dub white · 60 × 17 × 2400 mm“)
berie údaje z `PolozkaDefinicie.udaje` tým istým formátovaním ako karta (`RiadokMaterialu` – slot pod názvom).

**[Odchýlky – drobné]** „4 bal“ (formát 01 – 04, `BALENIA` nemá „bal“; ukážka „4 balenia“); na karte nového vinylu bez
„· s podložkou“ (údaj nie je v položke; blok to povie vetou); tlačidlo pásu prepojenia je vedľajšie (ukážka plné – jedno
hlavné tlačidlo na obrazovke, rovnako ako „Vyplniť zvyčajné počty“ v k15); karta štartu bez riadku s miestnosťami (UKS 7).

**Šírky a prístupnosť.** 1 440: karty 2 × 2, blok pod nimi; 1 024: karty 2 vedľa seba v užšom obsahu, rozpočet
v dialógu; 390: karty v stĺpci, ciele ≥ 44 px, bez vodorovného pretečenia ani s tromi podlahami a otvoreným hárkom.
Karty sú `button`, čipy `aria-pressed`, rezerva `radiogroup`, prepínač `role="switch"`, polia s prístupným názvom
(„Koľko m² vystačí jedno balenie podložky“, „Dĺžka jednej lišty v metroch“); písanie čísla nestratí focus (kľúč poľa
`<výskyt>:<pole>`); `prefers-reduced-motion` bez bliku; tmavý režim iba tokeny, vzorka s tenkým okrajom tokenom.

**Výkon.** Štyri dlaždice, najviac niekoľko výskytov – generátor je lacný; navyše tri štarty a odporúčanie sa rátajú iba
pri `bezVyskytu` / zobrazení kroku, karty berú cenu jedným `predajKatalogu`. Cieľ < 50 ms na úlohu pri 4× CPU je pri
04 nesplnený (80 – 112 ms – zosúladenie a validácia dávky); 05 má byť pod 04 – meria fáza C.

---

## 6. Správa (R13)

**Čo editor vie po k15** (`components/sprava/konfiguratory/definicia/*`, `lib/sprava/definicia/*`): kroky a odporúčania
(„Pridá aj“, „Iba keď v inom konfigurátore“, podmienka „jej voľba je …“), dlaždice (8 zdrojov, značky, „Bez hlavného
riadku“, zvyčajné počty, tvary), parametre (9 typov – **rezerva iba pri materiáli k práci**, `ParametreDlazdice.tsx:42`;
voľby so **značkami** – `PoleZnaciek` „Značky voľby“, riadok 290; vlastná voľba so značkami), súčasti (počet na kus
s jednotkou, kusy dlaždíc so značkou s deliteľom a „Rátať kusy / riadky“, „Iba pri voľbe“, cena, „Číslo sa dá zmeniť
v zákazke“), rýchle štarty s „Kde“, „Pridať iba keď“ a náhľadom nad šablónou miestností, box „Ceny a riadky v zákazke“
(`prepisPodlaPolozky`, `zlucitRiadky`, `predajZCennika`), „Uložiť do Správy“ (cena, voľba, vlastná položka, spotreba,
pravidlo).

### 6.1 Ako sa nová podlaha firmy dostane do konfigurátora (R3) – odporúčam cestu (a)

| | (a) voľby v definícii (dnes) | (b) voľby z cenníka |
|---|---|---|
| nová podlaha | Správa → Konfigurátory → Podlaha → „+ Podlaha z cenníka“ (`VyberPolozky` – vyberie alebo založí položku, názov karty, „ráta sa do Podložka“) alebo „Uložiť do Správy“ z „+ Iná podlaha“ (dnes: nová voľba + nová položka + jej cena, `lib/data/sprava/definicie.ts:615`) | každá aktívna položka cenníka modulu s príznakom „je podlaha“ je karta – nič v Konfigurátoroch |
| príznak | značka voľby (`VolbaZaklad.znacky` – je) | **chýba**: stĺpec `katalog_polozka` (migrácia) alebo zneužitie `udaje` (ide ku klientovi) – sekcia nepomôže (všetky 4 položky sú v sekcii „Materiál“) |
| „potrebuje podložku“ | značka voľby | ďalší príznak položky (ďalší stĺpec) |
| snímka volieb a generátor | bez zmeny (voľba je v revízii) | voľba nie je v definícii → generátor a strážca by ju museli dostať zo snímky (napr. pri výbere zapísať ako vlastnú voľbu s položkou) |
| staršie zákazky | pripnutá revízia – nová karta sa ukáže v nových zákazkách a v zákazkách bez volieb 05 (ako 01 – 04) | rozpracovaná zákazka ju uvidí hneď |
| vypnutá položka | karta sa v novej zákazke neukáže (`PolozkaDefinicie.aktivna`), existujúci výskyt ostáva | karta zmizne; výskyt drží snímka |
| agent, AI, skripty, prepojenie | stabilné id volieb (`laminat`) – „pridaj laminát“, skript, mapovanie `lam → laminat` | id = UUID položky; skript a mapovanie v definícii by odkazovali na položky cenníka |
| testy a skúšobné položky | nič | každá testovacia položka modulu `podlaha` (`e2e/priprava/k4-sprava.ts:114`) by bola karta |

**Odporúčanie (a)** – jedno miesto nastavenia, žiadna migrácia, stabilné id pre skripty a prepojenie, rovnaké správanie
ako 01 – 04. Aby to bolo „raz v Správe“ bez JSON: „+ Podlaha z cenníka“ je jeden krok (výber položky → karta s jej
názvom bez prípony „, klik sys.“ upraviteľným, značka podložky zaškrtnutím) a v Správe → Cenník pri položke modulu, ktorý
má karty, tichý odkaz „Ponúknuť v konfigurátore“ (otvorí ten istý formulár s vybranou položkou). Strata oproti (b):
rozpracovaná zákazka novú podlahu nevidí (dnes platí pre všetky definície). „+ Iná podlaha“ ostáva vlastná voľba
s cenou (štítok „vlastná“, „Uložiť do Správy“).

### 6.2 Najmenšie rozšírenie editora (ľudská reč, žiadny JSON)

1. **Dlaždica → Základ:** „Ako sa ukážu výskyty: zoznam / karty výrobkov podľa [parametra]“ (`kartyVolieb`, nadpis
   „Pridané podlahy“); pri kartách „+ Podlaha z cenníka“ (§6.1).
2. **Parametre:** rezerva aj pri dlaždici z miestností („Rezerva na prerez – pripočíta sa k ploche miestností“),
   zaškrtávačka „Dá sa zadať vlastná (%)“ (`vlastna`).
3. **Voľba:** značky, na ktoré sa pýtajú pravidlá definície, ako zaškrtávačky s ľudským menom („Ráta sa do Podložka pod
   podlahu“ = značka `podlozka` z `kusyDlazdic.ak`); ostatné značky ako dnes `PoleZnaciek`.
4. **Súčasti:** „Počet z množstva“ (`hlavne`) s poľami „+ [5] % rezerva“ a „jeden kus na [2,4] m“ + text „lišta má“;
   „Počet dlaždíc so značkou“ s desatinným deliteľom, textom „jedno vystačí na“, „Iba pri voľbe …“ (`ak` –
   `PodmienkaVyskytuEditor`) a textom pre ostatné („má podložku v sebe“); „Riadok nesie dlaždicu“ (`hlavna`).
5. **Zdroj „Odvodené z miestností inej dlaždice“:** dlaždica, veličina (obvod / obvod bez dverí / počet miestností),
   „o [1] menej“, vety návrhu.
6. **Návrhy „Naraz:“** pri dlaždici: zoznam (text, výber miestností – všetky / so značkou … okrem … / bez značiek / ako
   v prepojení, slová pre agenta) s náhľadom nad šablónou („Izby · 3: Obývačka, Spálňa, Detská izba“).
7. **Prepojenie na iný konfigurátor:** konfigurátor, dlaždica, parameter tam; tabuľka mapovania („Laminát → [Laminát HOME
   Classic ▾]“, „Vinyl → …“, „Iné → nenavrhovať“); veta a text tlačidla; frázy agenta.
8. **Poznámky v bloku:** „Pri voľbe … ukázať vetu …, kým …“ (`poznamky`).
9. **Rýchly štart:** „Kde“ s „okrem“ a „ako v Stavbe – práca“ (`podlaPrepojenia`); náhľad nad šablónou (§6.3).
10. **Odporúčanie:** podmienka „dlaždica má miestnosť“ (`sMiestnostou`); frázy agenta.
11. **Box „Ceny a riadky v zákazke“:** „Rozpočet naživo po sekciách cenníka“ (`rozpocetPoSekciach`); pri §10 bod 10
    „Údaje výrobku do ponuky“.
12. **„Uložiť do Správy“ zo zákazky** (`ulozVolbuDoSpravyDb`): `pravidlo` s `rezerva` a desatinným deliteľom („15 m²
    v balení“, „lišta 2,5 m“, „rezerva 8 %“ ako nová voľba rezervy); vlastná podlaha = voľba + položka (názov z `{ material }`
    = názov voľby – **neoverené**, či `nazovPolozkyVolby` dá „Korok“ bez prípony).
13. **Správa → Cenník:** údaje položky (výrobca, materiál / popis, rozmer (mm), kód) Admin upraví v `FormularUdajov`
    (podlaha má v `KONFIGURACIA_HARKOV` stĺpce F – I) a obrázok v `ObrazokPolozky` – **existuje**; karta berie výrobcu,
    popis (dekor), rozmer a obrázok. Pole „Prirážka: podľa konfigurátora / vlastná“ sa pri podlahe ukáže samo (05 má
    `predajZCennika`, k15 B2).

### 6.3 Náhľady nad šablónou (poučenie k15)

Náhľad štartov a návrhov ráta nad šablónami zo Správy (bez šablón bez názvu – d6c934a); v ostrej žiadna šablóna nie je
„v novej zákazke“, šablóny majú rozmery `SABLONY_MIESTNOSTI_01` (Obývačka 5 × 4) – čísla sa od ukážky líšia a veta
znie „Na N miestnostiach zo šablóny: …“. Náhľad „ako pokládka“ predpokladá pokládku v predvolených miestnostiach
dlaždice prepojenia (01 `NA_LAMINAT` – bez mokrých, kuchyne a vonkajších).

---

## 7. Naplnenie dát (R11)

### 7.1 Postup (`naplnDefiniciu05` v `definicie-seed.ts`, zdroj `lib/data/jadro/definicie/podlaha.ts`)

Volá sa v `naplnDefinicie` za 04, v tej istej transakcii, audit so zdrojom `system`:
1. Ak má `podlaha` akúkoľvek revíziu, **nerobí nič**.
2. **Vlastné prirážky** – nový spoločný pomocník `doplnVlastnePrirazky(tx, kodModulu, audit, zaznam, ktoId)` vytiahnutý
   z `naplnDefiniciu04` (`definicie-seed.ts:529 – 543`; 04 ho volá tiež – test, že 04 dá ten istý stav). Aktívnym
   položkám modulu bez vlastnej prirážky, ktorých platný predaj ≠ round4(nákup × (1 + prirážka konfigurátora)), zapíše
   `najkratsiaPrirazka`: laminát **0,2987137302** (na 2 ani 4 miesta nedá 21,7080), podložka **0,266**, soklová lišta
   **0,31**, prechodová **0,265**. Beží **pred** založením nových položiek (tie predaj pri prirážke modulu majú).
3. Položky `kat('…')` v cenníku `podlaha` (aktívne, `trim()`, pri zhode najmenšie id): 4 zo zadania; chýbajúca sa
   nezaloží – hlásenie, karta / riadok bez ceny.
4. **Nové položky** (§7.3) v sekcii „Materiál“, MJ `m2`, bez vlastnej prirážky, `udaje` iba novým položkám; ceny
   „príklad“ iba položkám bez záznamu ceny, zdroj `rucne`, popis `POPIS_PRIKLADU_CENY`. Existujúce ceny, položky, názvy,
   MJ, údaje ani nastavenia modulu sa nikdy neprepisujú.
5. Definícia (§7.2), `prepisPodlaPolozky`, `predajZCennika`, `rozpocetPoSekciach: true`, texty (`vsetkyMiestnosti: 'celý
   byt'`, `vlastneMnozstvo`, `bezMiestnosti`, `vlastnaPraca: 'Vlastná položka'`), revízia 1; `overDefiniciu(def, { zdroje })`
   nad aktívnymi definíciami (prepojenie na 01) – neprejdené prepojenie sa vynechá s hlásením, ostatné ostáva.
6. `doplnMjPoloziek`, `nastavenie_modulu.definicia_id`; `VysledokDefinicii.podlaha` + riadok `popisDefinicii`.
7. Šablóny miestností a miestnosti vzoru sa **nemenia** (značky `izba`, `mokra`, `kuchyna` už majú).

### 7.2 Definícia 05

Sekcia všetkých riadkov **„Materiál“** (sekcia položiek cenníka; krok má sekciu „Materiál“). Ceny = predaj na MJ.

| Krok · dlaždica (ikona) | Zdroj · miesta | Voľby / čísla | Riadky (kľúč · pravidlo) → položka · cena |
|---|---|---|---|
| `podlaha` „Podlaha“ – „Aká podlaha kam pôjde?“ · **`podlaha`** Podlaha (`parkety`), karty, značka `podlaha`, skupina `podlaha` | miestnosti (plocha podlahy), predvolené žiadne; rezerva výskytu | `vyrobok`: `laminat` Laminát HOME Classic (`podlozka`) · `vinyl` Vinyl SPC, klik · `drevena` Drevená trojvrstvová (`podlozka`) · „+ Iná podlaha“ (`podlozka`); `rezerva`: 5 % (predvolená) · 10 % · vlastná | `:hl` r2(plocha × (1 + r)) m² → *Podlaha laminátová HOME Classic, klik sys.* 21,7080 (`own`) / *Podlaha vinylová SPC, klik sys.* 28,8000 / *Podlaha drevená trojvrstvová* 49,2000 (`inherit`, príklad); názov „<položka> – <miestnosti>“; vypínateľný |
| `doplnky` „Podložka a lišty“ – „Čo treba pod podlahu a okolo nej?“ · **`podlozka`** Podložka pod podlahu (`podlozka`) | vypínač, bez hlavného riadku | 15 m² v balení (upraviteľné) | `:podlozka` (hlavná) ⌈Σ m² podláh s `podlozka` ÷ 15⌉ bal → *Podložka Silenzio Duo* 49,4462 (`own`) |
| `doplnky` · **`sokel`** Soklové lišty (`lista`) | odvodené – obvod bez dverí miestností podláh, vynechané miestnosti | rezerva 5 %, dĺžka 2,4 m (upraviteľné) | `:lista` (hlavná) ⌈r2(obvod × 1,05) ÷ 2,4⌉ ks → *Soklová lišta* 8,0644 (`own`) |
| `doplnky` · **`prechod`** Prechodové lišty (`prechod`) | odvodené – počet miestností podláh − 1, vlastné = „upravené“ | – | `:hl` ks → *Lišta prechodová* 30,5245 (`own`); 0 = bez riadku |

Krok `doplnky` má `vlastnaPraca: true` („+ Vlastná položka“); krok `podlaha` nie (vlastnú podlahu dáva „+ Iná podlaha“).

### 7.3 Nové položky cenníka a prirážky

**Podlaha vinylová SPC, klik sys.** (m2, nákup 24,0000, predaj 28,8000, `udaje` { popis: „Dub prírodný“, rozmer:
„1220x180x5“ }) · **Podlaha drevená trojvrstvová** (m2, 41,0000 / 49,2000, { popis: „Dub“, rozmer: „2200x180x14“ }) –
sekcia „Materiál“, cena „príklad“. Údaje sú z ukážky (`TYPY_P`); výrobcu nemajú (karta „príklad · Dub prírodný · 1220 ×
180 × 5 mm“ – štítok „príklad“ je pri cene). Čísla pravidiel v definícii: **15 m²** v balení podložky (predpoklad
koordinátora – 3 balenia na 33,155 m² vo vzore; zadávateľ ho má potvrdiť, §10 bod 14), **2,4 m** lišta (z rozmeru
60x17x2400), **5 %** rezerva líšt.

### 7.4 Rýchle štarty

| id · názov (ikona) | Výskyty štartu | `bezMiesta` |
|---|---|---|
| `izby` Laminát do izieb (`domov`) | podlaha (`vyrobok: laminat`, `soZnackou izba okrem mokra, kuchyna`) · podlozka, sokel, prechod (každý `ak: { dlazdica: 'podlaha' }`) | „Zákazka nemá izby.“ |
| `byt` Laminát v celom byte okrem kúpeľne a WC (`parkety`) | podlaha (`laminat`, `bezZnaciek mokra`) · tri doplnky s `ak` | „Zákazka nemá miestnosti mimo kúpeľne a WC.“ |
| `pokladka` Podlaha ako pokládka v Stavbe – práca (`prepoj`) | podlaha (`podlaPrepojenia`) · tri doplnky s `ak` | „V Stavbe – práca sa podlaha nekladie.“ |

Štart iba pridáva (`pridajZoStartu`), jedna dávka, oznam „Nastavené: …“ ako 01 – 04; bez miestnosti výberu sa podlaha
nevloží, doplnky pre `ak` tiež → karta stíšená s vetou.

### 7.5 Odporúčanie a poznámky

- Krok `doplnky`: `{ vsetky: [{ dlazdica: 'podlaha', sMiestnostou: true }, { nie: { dlazdica: 'podlozka' } }, { nie:
  { dlazdica: 'sokel' } }, { nie: { dlazdica: 'prechod' } }] }` – „K novej podlahe patrí podložka a lišty.“, `dlazdica:
  'podlozka'`, `aj: [sokel, prechod]`, `tlacidlo: 'Pridať všetky tri'`, `frazy: ['podlozku a listy', 'podlozka a listy']`.
  Pri samom vinyle sa podložka pridá s 0 balení (riadok nevznikne – ukážka).
- Poznámky dlaždice Podlaha podľa §2.6.

### 7.6 Prepojenie na 01

`stavba-praca` · `plavajuca` · parameter `typ`: `lam` → `laminat`, `vin` → `vinyl`, `drev` → `drevena`, vlastný typ 01
(„x-…“) → `inak: null` (do návrhu sa neráta – rozpočtár ho pridá kartou). Vzorová zákazka a 01 štart „Kompletná“ majú
plávajúcu podlahu `lam` v `NA_LAMINAT` = Obývačka, Spálňa, Detská izba, Chodba = ukážka `POKLADKA_01` (55,90 m²).

---

## 8. Agent, AI, skripty, súvislosti, ponuka, exporty (R9, R14, R15, R16)

### 8.1 Agent, AI, skripty

| Miesto | Dnes / treba / vedome nie | Ako |
|---|---|---|
| „pridaj laminát do obývačky a spálne“, „pridaj vinyl do kuchyne“ | **treba** | `DlazdicaPrikazu.karty` (`prace.ts:716`) – názvy a kratko volieb karty ako ďalší kandidáti (`kandidatiDlazdic`, kľúč `<dlaždica>.<voľba>`); koncovka miestností ako k14 (`koncovkaMiestnosti`); vykoná jadro `pridajKartu` + `pridajMiestnosti` (presun z inej podlahy povie veta). Dnes by „laminát“ nesedel na žiadnu dlaždicu |
| „pridaj podlahu do izieb“, „… v celom byte okrem kúpeľne a WC“ | **treba** | „podlahu“ = dlaždica s kartami → predvolená voľba (`laminat`, oznam povie ktorá); koncovka pozná `navrhyMiestnosti[].slova` |
| „podlaha ako pokládka“ / „podlaha podľa stavby“ | **nové pravidlo** | frázy z `prepojenie.frazy` (nič napevno); vykoná `pridajPodlaPrepojenia`; bez 01 „V Stavbe – práca sa podlaha nekladie.“ |
| „pridaj podložku a lišty“ | **treba** | frázy odporúčania (`Odporucanie.frazy`) = klik na odporúčanie (jedno Vrátiť); samé „pridaj lišty“ = nejasné → čipy „Soklové lišty · Prechodové lišty“ (`nejasne`, dnes) |
| „pridaj laminát“ bez miestnosti | **treba** | vzor k15 `bezMiesta`: otázka čipmi miestností zákazky + návrhy „Naraz:“; čip zopakuje príkaz „… do <miestnosť>“ – nič sa nehádá |
| príklad pod poľom, háčik `uprav` | **treba** (malé) | príklad „pridaj laminát do <miestnosť>“ (musí prejsť pravidlom – test); `uprav` otvorí blok podlahy výskytu a posunie ho do pohľadu |
| AI `navrhni_prace` (`lib/ai/prace.ts`, jadro `pridajPrace`) | funguje výber definície; **treba** | dlaždica s kartami: výskyt s danou voľbou sa nájde a dostane miestnosti (nie druhý laminát); miestnosti povinné (chyba pre model); miestnosť inej podlahy sa nepresúva (`prace.ts:251 – 263`, pravidlo k11 – veta `vynechane`); rezerva voľba alebo číslo; **schéma nástroja sa nemení** |
| text pre AI (`textKonfiguratorovPrac`, `kontext.ts:374`) | **treba** (malé) | Podlaha má hlavný riadok → tvar 01 (`predvoleneMiestnosti`, `viacVyskytov`, `miestnostNajviacVJednej`) + `jedenVyskytNaVolbu: 'vyrobok'` a jedna veta; rezerva `vlastna: 'číslo v %'`; doplnky skrátene. **Odhad:** ~1 100 znakov ≈ **0,3 – 0,4 tis. tokenov** navyše v cachovanej predpone, iba keď je 05 v zozname (`tokeny.mjs`); bloky 01, 03, 04 a schéma nástrojov bajtovo rovnaké (zlaté reťazce) |
| `textPracZakazky` | bez zmeny | výskyty slovami (`popisVyskytu` – kratko „laminát · Obývačka, Spálňa, Detská izba“) |
| **„Uložiť zákazku ako skript“** (`lib/agent/zo-zakazky.ts`) | **treba** | podlaha: `parametre` (voľba, rezerva vrátane vlastného čísla); miestnosti = `podlaPrepojenia`, keď sa presne zhodujú s výskytmi 01, inak `vyberZMiestnosti` rozšírený o `okrem` (izby = `izba` okrem `kuchyna`, `mokra` aj pri Chodbe so značkou `chodba`); vlastná podlaha (`x-…`) sa do skriptu **nezaradí** – `Nezahrnute` „Vlastná podlaha „Korok“ – uložte ju do Správy“ (dnes by sa z nej stal laminát, `zo-zakazky.ts:124`); prechod s vlastným počtom → `mnozstvo: pevne` (štart pre odvodené zapíše `vlastne`); vynechané miestnosti líšt a upravené čísla pravidiel → `Nezahrnute.upravy` |
| krok skriptu `rychlyStart` (`spustenie.ts`) | funguje | `podlaPrepojenia` v inej zákazke podľa jej 01 (spustenie musí dať `ine` – S) |
| skripty s krokom „Pridať zostavu / položky“ do Podlahy | funguje | pridajú ručné položky aj do dynamického modulu (`spustenie.ts:285 – 295` definíciu nekontroluje – **neoverené** behom) |
| paleta Ctrl K, zvyklosti | bez zmeny | generované riadky sa do zvyklostí nerátajú |

### 8.2 Súvislosti (R9, k12)

- **Úroveň modulu existuje:** pravidlo `laminat-podlozka-lista-pokladka` (`lib/ai/suvislosti.ts:212 – 231`) – spúšťač
  „lamin“ sedí na riadok „Podlaha laminátová …“, podložku, soklovú lištu a pokládku (aj v 01 – `moduly: [STAVBA,
  'podlaha']`) nájde v predmetoch generovaných riadkov. Bez zmeny. „Pridať prácu“ (k12) podložku neponúkne – dlaždica
  bez hlavného riadku (`konfigurator/dynamicky/suvislosti.ts:116`, ako 03 / 04); pokrýva to odporúčanie kroku 2.
- **Po miestnostiach mechanizmus neunesie:** porovnáva vzory v predmete na úrovni modulu; predmet skracuje miestnosti
  („a 3 ďalšie“, „celý byt“) a miestnosť sa dá premenovať. Navrhujem novú čistú funkciu `suvislostiPrepojenia(r,
  definicie, modulKod)` v `lib/konfigurator/dynamicky/suvislosti.ts` nad `prepojenie`: miestnosti podláh 05 bez
  pokládky v 01 → „V Kuchyni je nová podlaha, ale v Stavbe – práca sa tam pokládka neráta.“ (odkaz „Otvoriť Stavbu –
  práca“, krok podláh) a naopak „V Stavbe – práca sa kladie plávajúca podlaha v Chodbe, ale podlaha pre ňu nie je.“
  (tlačidlo = pás prepojenia). Výsledok v tvare `KontrolaSuvislosti` (`povod: 'prepojenie'`, bez „Pridať položku“)
  pridá panel asistenta a Kontrola pred odoslaním pri otvorenom 05; v 01 cez spätné vyhľadanie definícií, ktoré na 01
  odkazujú (01 sa nemení). Veľkosť S – M (B3); opačný smer v 01 je prvý na odloženie (§9.4).

### 8.3 Ponuka, PDF, exporty, kontroly (R16)

Generované riadky sú bežné položky – **netreba meniť**: predmet „Podlaha laminátová HOME Classic, klik sys. – Obývačka,
Spálňa, Detská izba“, sekcia „Materiál“, `own` s vlastnou prirážkou (PDF predaj / MJ na 4 miesta – `lib/klient/zostav.ts`,
XLSX vzorec), `inherit` pri príkladoch; Kontrola pred odoslaním nájde 2 položky „príklad“ (nie sú `fixed`); kópia
a porovnanie verzií, odoslaná verzia bez zmeny. **[Medzera]** `polozkaZRiadku` dáva `udaje: {}` (`generuj.ts:932`) –
ponuka nebude mať „Ďalšie údaje“ (výrobca EGGER, dekor, rozmer, kód), ktoré majú ručné položky z cenníka; pri podlahe
je dekor pre klienta podstatný. Odporúčanie a cena v §10 bod 10.

### 8.4 Krok 2 Výmery, existujúce zákazky, zostavy Podlahy (R14)

- `bezneVymeryKroku` (`lib/pohlady/vymery.ts:235`) berie dynamický modul ako taký, čo výmery nepotrebuje – po seede 05
  krok 2 **prestane ponúkať „Podlaha – laminát“** (výmera úvodnej zostavy Podlahy); zákazka, ktorá ju má, ju má ďalej.
- 05 potrebuje miestnosti s rozmermi ako 01; tvrdá požiadavka nie je – miestnosť bez rozmerov = 0 m² s vetou „(chýba
  rozmer)“ v rozpise a „bez rozmeru“ v čipe, krok 2 má editor miestností s rozmermi (k7).
- Vzorová zákazka: 3 ručné položky ostávajú „Pôvodné položky (3)“, **898,59 €** bez zmeny (modul nemá voľby, kým
  rozpočtár neklikne; zosúladenie riadky bez `konfigKluc` nemení). Generované riadky pôjdu do tej istej sekcie „Materiál“
  vedľa pôvodných (laminát dvakrát, kým pôvodné neodoberie) – ako 01 – 04.
- **Zostavy Podlahy:** úvodná zostava „Laminátová podlaha – materiál“ (`uvodne-zostavy.ts:49 – 56`) a zostavy firmy
  ostanú v Správe, ale v Skladaní sa nedajú použiť (dynamický konfigurátor zostavy nemá) – precedens 01 („Maľovanie
  bytu“, „Pokládka podláh“, `ODCHYLKY.md` riadok 796). Odporúčam ich nemazať; zápis do ODCHYLKY a Admin ich môže
  deaktivovať. Skript s krokom zostavy ich pridá ako ručné položky (§8.1).

### 8.5 Testy, ktoré dnes používajú modul `podlaha`

Rozdelenie podľa toho, čo potrebujú (prešiel som výskyty v `e2e/*` a `*.db.test.ts`; jednotkové testy berú kód modulu
ako dáta a nemenia sa – `skladanie.test.ts`, `sprievodca.test.ts`, `kontext.test.ts` …). **Cieľový modul** pre testy
starého konfigurátora: bez definície, **jedna sekcia, čo najďalej v poradí** – `rezijne-naklady` (18, sekcia „Práca“,
21 položiek vo vzore; k15 tam už presunul `k4-vymery:72`), záložne `mobiliar` (16). Jedna konštanta v `e2e/priprava`
(`GENERICKY`), aby ďalšie kolá menili jedno miesto.

| Test | Na čo potrebuje Podlahu | Po seede 05 | Návrh |
|---|---|---|---|
| `e2e/k4-skladanie.spec.ts` (celý) | starý tabuľkový konfigurátor s jednou sekciou, položka LAMINAT, predaj 20,06 € (16,715 × 1,2), Čitateľ, záložky, ⋯ | `/modul/podlaha` je dynamický – padne | presun na `GENERICKY` (položka a čísla zo vzoru); SANITA ostáva druhým modulom |
| `e2e/k4-cesta.spec.ts` (krok 2 – 3) | pole „Podlaha – laminát“ 30,24 a zostava + „z výmery“ na Podlahe | padne | 05 dlaždicou (štart „Laminát do izieb“, miestnosti s rozmermi); zostavu a „z výmery“ na SANITA alebo zostava založená testom v `GENERICKY` |
| `e2e/k8-vymery.spec.ts:79` | „01 + Podlaha: jediné pole Podlaha – laminát“ | padne (0 polí) | 01 + Podlaha = žiadne pole; pôvodný zámer cez dočasnú položku s väzbou `podlaha_laminat` v `GENERICKY` (vzor `docasnaPolozkaCennika`, k15) |
| `e2e/k4-vymery.spec.ts:72` | 4 polia vrátane „Podlaha – laminát“ (zostava Podlahy) | 3 polia – padne | druhá dočasná položka s väzbou `podlaha_laminat` v `rezijne-naklady` (pokrytie ostane) |
| `e2e/k4-sprievodca.spec.ts:397 – 421` | sprievodca zapne Podlahu, výmera `podlaha_laminat` 52,00 m² | výmeru zakladá sprievodca – pravdepodobne prejde (**neoverené**) | nechať, overiť behom |
| `lib/data/sprava/zostavy.db.test.ts` | úvodná zostava Podlahy, `podlaha_laminat.moduly` | dáta ostávajú – prejde (testuje dáta Správy) | nechať s poznámkou; ak padne, zostavu založiť v teste v `GENERICKY` |
| `lib/data/konfigurator.db.test.ts:583` | `aktivneDefinicieDb(['stavba-praca','podlaha'])` = iba 01 | padne | druhý kód = `GENERICKY` |
| `lib/data/sprava/naplnenie.db.test.ts` | počty auditu, výsledok naplnenia, nastavenie Podlahy | zmení sa | A doplní 05 (definícia, 2 položky, 4 prirážky, idempotencia) |
| `lib/data/agent/agent.db.test.ts`, `e2e/k10-agent-zakazka.spec.ts` | skript s položkami / zostavou do Podlahy | pravdepodobne prejde (§8.1, **neoverené**) | nechať; ak padne → `kovovyroba` (8, jedna sekcia) |
| `k4-krok1`, `k4-ram`, `k4-sprava-*`, `k10-agent-panel/sprava`, `cennik.db`, `konfiguratory-a-ceny.db`, `dotiahnutie`, `zakladanie`, `ai/moduly.db` | dlaždica kroku 1, navigácia, nastavenia, cenník, texty, poradca nad pôvodnými položkami | bez zmeny (**neoverené** behom) | – |

---

## 9. Postup stavby

### 9.1 Fáza A – základ (jeden agent, zlúči sa pred B) · **L** (~1 200 r. kódu, ~1 100 r. testov)

Vlastní: `lib/kalkulacia/**`, `lib/operacie/{schemy-konfiguratora,konfig}.ts`,
`lib/konfigurator/dynamicky/{definicia,ulozenie,zosuladenie,akcie}.ts`, `lib/data/jadro/{definicie,definicie-seed}.ts`,
`lib/data/jadro/definicie/**`, `lib/testy/podlaha.ts`, testy z §8.5 v `lib/**` (nie e2e).
0. **Snímka 04** `lib/kalkulacia/konfigurator/snimka-04.test.ts` nad `main` 806d0d1 **pred akoukoľvek zmenou**: SHA-256
   `generujModul`, `odhadVolieb`, `zlucRiadky`, `pridajZoStartu` (3 štarty, aj bez kuchyne a bez miestností),
   `vyplnZvycajne`, `nastavKusyVMiestnosti`, `nastavCisloSucasti`, `odoberRiadok` (zlúčený), `snimkaVolieb` a 40 náhodných
   volieb nad `lib/testy/elektroinstalacia.ts`; `snimka-0102` a `snimka-03` doplniť o `vyberMiestnosti`, `odoberRiadok`
   a štarty bez miestností. Zmena odtlačku = chyba v kóde.
1. Typy, zod, kanonický tvar, `kodyVoVolbach`, `overDefiniciu` §2.5.
2. Generátor §3.2 a funkcie §3.1; `poliaCeny` bez zmeny.
3. Akcie §4.2, `pridajZoStartu` (`podlaPrepojenia`, `bezMiesta`, karty), `KontextAkcie.ine`, `modulyNaCitanie`.
4. `cenyKatalogovDb` (`udaje`, `obrazok`), `doplnVlastnePrirazky`, seed §7, vstup „Uložiť do Správy“ `pravidlo.rezerva`
   (server iba hláška „ešte nie je hotové“ ako k15 – zápis B2; poučenie k15: typ vstupu patrí A, aby B1 a B2 nezávisli).
5. Pri rozhodnutí §10 bod 10: `udajeDoRiadku` (snímka `udaje` pri položkách definície s voľbou, riadok → `polozka.udaje`).

Testy, ktoré fázu uzavrú: §3.6; `akcie.test.ts` (karta jedinečná, vlastná karta, „Naraz:“ s presunom, pás prepojenia
jednou dávkou, vypnutý riadok, vynechanie, vlastná rezerva, ✕ hlavnej súčasti), `volby.test.ts` (štarty §7.4 vrátane
stíšených a dvoch podláh z 01), zod round-trip (`vynechane`, `hlavnyVypnuty`, `rezerva`, desatinný deliteľ, vlastné
percento), `definicia.test.ts` (§2.5), DB: `konfigurator.db.test.ts` (seed dvakrát = rovnaký stav, 2 položky, 4 prirážky,
04 s vytiahnutým pomocníkom rovnako, `overDefiniciu`, 1 474,05 € nad miestnosťami vzoru, vzor 898,59 € bez zmeny),
`naplnenie.db.test.ts`. `typecheck`, `lint`, `test` zelené; e2e výber ako k15 (§11 A bod 12) – zlyhania len zo §8.5.

### 9.2 Fáza B – súbežne (každý vlastní svoje súbory)

| Balík | Vlastní | Obsah | Testy | Veľkosť |
|---|---|---|---|---|
| **B1 Skladanie 05** | `components/modul/dynamicky/**` (nové `KartyVolieb`, `EditorKarty`, `KamPojde`, `PasPrepojenia`, `PoznamkyVyskytu`, `CipyVynechania`), `lib/konfigurator/dynamicky/pohlad.ts`, `KontextDynamicky.tsx` (`ine` do akcií), `components/ui/Icon.tsx` | celé §5 | jednotkové `pohlad` (karty, čipy, „Naraz:“, pás prepojenia – texty, `vetaRezervy`, `vetaHlavneho`, `vetaDelitela` s m², `vetaNavrhu`, `odkialRiadku`, rozpočet po sekciách), RTL (focus pri písaní %, kariet, počítadla); `e2e/k16-skladanie-podlaha.spec.ts` | **L** (~1 100 r.) |
| **B2 Správa** | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, `lib/data/sprava/definicie.ts`, `components/sprava/cennik/PanelPolozky.tsx` (iba odkaz „Ponúknuť v konfigurátore“) | celé §6 | `formular` / `upravy` / `texty` / `nahlad` (návrhy nad šablónou, prepojenie, karty); DB: `pravidlo.rezerva` a desatinný deliteľ do Správy, vlastná podlaha = voľba + položka, „+ Podlaha z cenníka“; `e2e/k16-sprava-podlaha.spec.ts` | **M** (~800 r.) |
| **B3 Integrácie** | `lib/agent/{prikaz,zo-zakazky,spustenie,texty}.ts`, `components/agent/AgentKontext.tsx`, `lib/konfigurator/dynamicky/{prace,suvislosti}.ts`, `lib/ai/{prace,kontext,suvislosti}.ts`, `components/asistent/**` (iba súvislosti prepojenia), presun e2e testov §8.5 | §8.1, §8.2, §8.5 | jednotkové (pravidlá „pridaj laminát do …“, „do izieb“, „podlaha ako pokládka“, „pridaj podložku a lišty“, otázka bez miestnosti, karta v AI, skript s `okrem` / `podlaPrepojenia` / vlastnou podlahou, text AI – zlaté reťazce 01, 03, 04 bez zmeny, dĺžka bloku 05); DB: AI návrh s kartou prijatý strážcom | **M** (~700 r.) |

Pravidlá súbežnosti: `akcie.ts`, `volby.ts`, `generuj.ts` mení iba A (B volajú); `pohlad.ts` a `components/ui` iba B1.
**Šev panel agenta ↔ obrazovka** (poučenie k15, 73399e6): agent a pás volajú tie isté funkcie jadra (`pridajKartu`,
`pridajMiestnosti`, `pridajPodlaPrepojenia`) a `uprav` otvorí blok cez ten istý stav `otvoreny` ako klik – B1 vystaví
selektory bloku a karty (`data-rz="karta"`, `data-vyskyt`), B3 ich použije; šev overí C.

### 9.3 Fáza C – záverečný agent · **M**

1. `e2e/k16-podlaha.spec.ts` (port pridelí koordinátor) podľa `over.mjs`: zákazka so 7 miestnosťami s rozmermi vzoru
   a 01 s plávajúcou podlahou → štart „Laminát do izieb“ (1 474,05 € / 4) → Vrátiť → pás prepojenia (55,90 m², 1 213,48 €;
   pás zmizne) → Vrátiť → karta Laminát (blok bez miestností) → Obývačka (497,76) → „Izby · 3“ (1 053,92) → 10 % a späť →
   vlastná 8 % (49,94 m²) a späť → cena (upravené, pôvodná, Uložiť do Správy ako Admin) → Vinyl: Kuchyňa, Chodba
   (499,68) → presun Obývačky (oznam, Vrátiť) → krok 2 „Pridať všetky tri“ (2 099,29 / 5) → 15 → 12 (5 bal) → 2,4 → 2,5
   (27 ks, 2 091,23) → Chodba v lištách (25 ks) → prechod + (5, upravené · návrh 4) a „podľa návrhu“ → ✕ laminátu
   (podložka nula, Vrátiť) → „+ Iná podlaha“ Korok 35 € do Detskej izby → „Upraviť miestnosti“ (Obývačka 6 × 4,2,
   Pracovňa, odobrať Spálňu) → štart B (2 025,69) a C (1 688,32) v nových zákazkách → drevená Obývačka + podložka +
   lišty (1 291,56) → Ctrl Z → Ponuka (PDF, XLSX, upozornenie „príklad“) → agent „pridaj laminát do obývačky a spálne“,
   „podlaha ako pokládka“ → skript a jeho spustenie v zákazke s inými miestnosťami. Čitateľ. Vzorová zákazka 898,59 €.
2. Celá sada E2E pri `desk-1440`, `lap-1024`, `mobil-390` (s presunmi §8.5); axe (karty, blok s tromi podlahami, krok 2
   rozbalený, hárok, Správa – prepojenie a návrhy) 1 440 / 390 svetlý aj tmavý, 1 024 svetlý; výkon pri 4× CPU (písanie %,
   klik na čip, „Pridať všetky tri“).
3. Prechod očami vedľa snímok ukážky 01 – 14; 01 – 04 ako pred kolom. Generálku nad kópiou ostrej DB robí koordinátor
   (seed 05, 4 prirážky, vzorová zákazka bez zmeny, 3 vypnuté moduly bez zmeny).
4. Dokumentácia: `docs/ODCHYLKY.md` (k16), `docs/moduly/navod.md`, `navod-sprava.md`, `docs/sprava-rozhranie.md`,
   `docs/AGENT.md` (podlahy, prepojenie), `docs/PRAVIDLA-VYVOJA.md` (riadok o 05), tento dokument §11.

### 9.4 Čo zjednodušiť alebo odložiť, ak stavba narastie

| Zjednodušenie | Čo sa ušetrí | Čo sa stratí |
|---|---|---|
| súvislosť prepojenia v paneli 01 (opačný smer) | spätné vyhľadanie (S) | v 01 sa rozpočtár o chýbajúcej podlahe dozvie až v 05 (pás) |
| `udajeDoRiadku` (§10 bod 10) nestavať | S – M | ponuka podlahy bez výrobcu a dekoru |
| vlastná rezerva (pole %) | ~120 r. | iba 5 % / 10 % (ukážka má „vlastná“) |
| „Naraz: Ako pokládka“ v bloku | S | ostáva pás a štart |
| `Sucast.hlavna` | S | ✕ v rozpočte nechá zapnutú podložku s 0 € (rozpočtár ju odoberie v kroku 2) |
| `rozpocetPoSekciach` | S | rozpočet po krokoch „Podlaha“ / „Podložka a lišty“ namiesto „Materiál“ |
| odkaz „Ponúknuť v konfigurátore“ v Cenníku | S | Admin ide do Konfigurátorov |
| agent „pridaj podložku a lišty“ cez frázy | S | „lišty“ sa opýta čipmi |

Nikdy neodkladať: karty, rezervu výskytu, podložku s `ak`, lišty s vynechaním, živý návrh prechodov, presnosť na cent.

---

## 10. Rozpory a otvorené otázky

| # | Rozhodnutie | Čo ukázal kód / dáta | Odporúčanie | Ak sa nerozhodne inak |
|---|---|---|---|---|
| 1 | R2 / R4 „vypnutý riadok podlahy“ | hlavný riadok sa dnes vypnúť nedá (`StavSucasti` iba pre súčasti); podlaha ako súčasť dlaždice bez hlavného riadku by ✕ v rozpočte iba vypla a AI by ju opisovala ako vec | hlavný riadok + `Vyskyt.hlavnyVypnuty` (výskyt sa ráta ďalej) | §2.3 |
| 2 | R4 rezerva „vlastná (pole %)“ | `ParameterRezervy` iba v skupine (`definicia.ts:658`) a bez vlastnej voľby; vlastná voľba (`vlastneVolby`) je zdieľaná medzi výskytmi a skript ju zahodí (`x-…`) | rezerva výskytu mimo skupiny; vlastné percento ako číslo vo výskyte (`vlastna`) – ide aj do skriptu | §2.3 |
| 3 | R6 `kusyDlazdic` nad m² | zakázané nad zdrojom z miestností (`NA_KUSY`), deliteľ celé 1 – 999, žiadny filter podľa voľby, N bez rezervy, rozpis po dlaždiciach, veta „1 na každé“ | `ak`, desatinný deliteľ, povolenie s deliteľom, `zDlazdic.vyskyty`, texty; rezerva v hlavnom množstve výskytu (tie isté m² ako riadok) | §2.3, §3.2 |
| 4 | R7 „miestnosti iných dlaždíc so značkou“ | `odvodene` (silikón 01) už berie miestnosti výskytov **jednej** dlaždice; 05 má jednu dlaždicu Podlaha | `zDlazdice` (bez značky) + `obvodBezDveri` + `vynechane`; značka až keď bude druhá podlahová dlaždica | §2.3 |
| 5 | R8 návrh „ako 03 / 01“ | `navrhMnozstva` a „Do každej miestnosti s oknom“ sa uplatnia **raz klikom** (`nastavKusy`, `rozmiestniPodlaNavrhu`) – nie sú živé; `nastavKusy` min 1 | `odvodene.pocetMiestnosti` (živé) + vlastné množstvo = „upravené“, „podľa návrhu“ = dnešné „vrátiť na výpočet“ | §2.3 |
| 6 | R9 „Odporucanie.zKonfiguratora / zPrace“ | `zKonfiguratora` je iba podmienka; `odporucaniaKroku` skryje odporúčanie zapnutej dlaždice (`pohlad.ts:577`) a `pridajZoStartu` zapnutú preskočí – miestnosti do existujúcej podlahy nedá; `zPrace` je vstup generátora (živá väzba) | `Dlazdica.prepojenie` nad `ine` + `VyskytStartu.podlaPrepojenia` + `pridajPodlaPrepojenia`; `ine` aj do akcií | §2.3, §4.2 |
| 7 | R10 „izby = izba a nie mokrá ani kuchyňa“ | `soZnackou` = aspoň jedna, `bezZnaciek` = žiadna – kombinácia nejde; `vyberZMiestnosti` ju nevyrobí | `soZnackou.okrem`; skript ho vie vyrobiť | §2.3 |
| 8 | R12 „jedna sekcia firmy“ v rozpočte | po sekciách iba pri `zlucitRiadky` (`pohlad.ts:736`); zlučovanie 05 nechce (riadok podlahy má miestnosti) | `rozpocetPoSekciach` | rozpočet po krokoch |
| 9 | R12 ✕ pri podložke / lištách | ✕ súčasti ju iba vypne (`akcie.ts:594`) – dlaždica ostane zapnutá s 0 € | `Sucast.hlavna` (definícia, 03 / 04 bez zmeny) | §2.3 |
| 10 | R16 „netreba nič meniť“ | generovaný riadok má `udaje: {}` (`generuj.ts:932`) – ponuka bez výrobcu, dekoru, rozmeru (ručné položky ich majú) | **treba**: voľba definície `udajeDoRiadku` – snímka `udaje` položky, riadok ich prenesie (strážca porovná – `udaje` je v `POLIA_GENEROVANE`); 01 – 04 bez zmeny; A, S – M; bez migrácie | ponuka 05 bez údajov výrobku (zápis do ODCHYLKY) |
| 11 | R3 dve cesty | §6.1 | cesta (a) + „+ Podlaha z cenníka“ a odkaz z Cenníka | §6.1 |
| 12 | R15 „pridaj podložku a lišty“ | „lišty“ sedí rovnako na dve dlaždice → dnes nejasné (čipy) | frázy odporúčania (`Odporucanie.frazy`) = klik „Pridať všetky tri“ | čipy |
| 13 | R11 „na cent“ | `own` s prirážkou na 10 miest; stav 2,5 m je presne pol cent (2 091,2250) – vyjde 2 091,23 iba vďaka kladnej chybe laminátu | zlatá sada so stavmi §3.5; ak by iný stav padol, zaokrúhliť predaj / MJ riadku `own` na 4 miesta v engine pri `predajZCennika` (zmena enginu – rozhodne koordinátor, overiť 04) | sumy podľa engine |
| 14 | R11 15 m² v balení | odvodené z Excelu (3 balenia na 33,155 m²); balenie Silenzio Duo v cenníku nie je | seed 15, zadávateľovi povedať; Admin zmení v Správe alebo uloží zo zákazky | 15 m² |
| 15 | R2 „jeden výrobok = jeden výskyt“ | dôsledok: jedna rezerva pre všetky miestnosti výrobku (šikmá chodba a rovná izba s tým istým laminátom) | prijať; inak by musela karta pridávať druhý výskyt (proti UKS 4) | jedna rezerva na výrobok |
| 16 | R14 zostavy Podlahy | v Skladaní dynamického modulu nie sú; krok 2 prestane ponúkať „Podlaha – laminát“ | nechať v Správe (precedens 01), zápis do ODCHYLKY, testy §8.5 | – |
| 17 | R9 vlastný typ v 01 | mapovanie pozná iba voľby definície 01 | `inak: null` (nenavrhovať); Správa ho zmení | vlastná pokládka sa nenavrhne |
| 18 | testy | §8.5 – sedem súborov zlyhá alebo zmení očakávania | `GENERICKY = 'rezijne-naklady'`, presun v B3 (e2e) a A (db) | §8.5 |

**Neoverené:** obsah ostrej DB (názvy 4 položiek po normalizácii, ich sekcia „Materiál“, `predaj_mj`, prirážka modulu
0,2, šablóny – preberám zo zadania kola); či `nazovPolozkyVolby` pri `{ material: true }` dá „Korok“; či existuje prechod
rozpracovanej zákazky na novšiu revíziu definície (nenašiel som ho); správanie skriptu so zostavou / položkami
v dynamickom module (`spustenie.ts`), `k4-sprievodca`, `agent.db`, `zostavy.db` a ostatných testov §8.5 po seede –
odhad z čítania, nie z behu; zhoda slov „laminát“ / „laminátová“ / „Laminát HOME Classic“ v `silaZhody`; texty
`jednotkaPoctu` pre „bal“; výkon pri 4× CPU; zo snímok ukážky som pozrel 01, 02 a 05 (ostatné podľa zadania ukážky,
UKS a kódu stránky – `vypocitaj`, `AKCIE`, `html*`).

### 10.1 Rozhodnutia koordinátora (27. 11. 2026) – majú prednosť pred tabuľkou

Overené koordinátorom v kópii ostrej DB (iba čítanie, 27. 11. 2026): cenník `podlaha` má presne 4 aktívne položky
v sekcii „Materiál“ s názvami, MJ, nákupom, `predaj_mj` a údajmi (výrobca, dekor, rozmer, kód) podľa zadania kola;
`vlastna_prirazka` nemá žiadna; predvolená prirážka modulu 0,2; vzorová zákazka má v module 3 ručné položky
(898,59 €). Šablóny miestností: 17 aktívnych, z toho 8 bez názvu (kódy 1.01 – 2.03), žiadna „v novej zákazke“.

1. **Vypnutý riadok podlahy, rezerva výskytu, `kusyDlazdic` nad m², odvodené množstvo, živý návrh prechodov,
   prepojenie, `soZnackou.okrem`, `rozpocetPoSekciach`, `Sucast.hlavna` (body 1 – 9):** prijaté podľa odporúčania.
2. **Údaje výrobku v ponuke (bod 10): stavia sa** – `udajeDoRiadku` (výrobca, dekor, rozmer, kód z položky cenníka do
   generovaného riadku). Dôvod: dekor je pri podlahe pre klienta podstatný a ručné položky firmy ho v ponuke majú;
   bez neho by nový konfigurátor dával horšiu ponuku než Excel. 01 – 04 bez zmeny (voľba definície). Nepatrí medzi
   prvé veci na odloženie.
3. **Ako sa nová podlaha dostane do konfigurátora (bod 11):** cesta (a) – voľby v definícii, „+ Podlaha z cenníka“
   v Správe → Konfigurátory → Podlaha a „Uložiť do Správy“ z vlastnej podlahy v zákazke. Odkaz „Ponúknuť
   v konfigurátore“ zo Správa → Cenník sa stavia, ak B2 stíha (druhý na odloženie).
4. **Karta podlahy (R3, UKS 9):** obrázok položky cenníka, ak ho firma nahrala; inak pokojná neutrálna plôška
   s ikonou podlahy. Drevné vzorky z ukážky sa do aplikácie neprenášajú (pri skutočnej položke by boli vymyslené).
5. **Agent „pridaj podložku a lišty“ (bod 12):** frázy odporúčania. Prijaté.
6. **Presnosť (bod 13):** engine sa v k16 nemení (riadok `own` s prirážkou na 10 miest ako v 04). Zlatá sada obsahuje
   stavy §3.5 vrátane polcentových. Ak niektorý stav ukážky vyjde o cent inak, platí číslo enginu, fáza to **napíše**
   (nie potichu upraví) a ide to do `docs/ODCHYLKY.md`. Zaokrúhlenie predaja / MJ riadku `own` na 4 miesta je
   samostatné rozhodnutie pre ďalšie kolo (dotklo by sa 04 a exportu XLSX).
7. **15 m² v balení podložky (bod 14):** seed 15; zadávateľ je o predpoklade informovaný, zmení sa v Správe alebo
   „Uložiť do Správy“ zo zákazky.
8. **Jedna rezerva na výrobok, zostavy Podlahy ostávajú v Správe, vlastná pokládka v 01 sa nenavrhuje (body 15 – 17):**
   prijaté. Zostavy a zmiznutie výmery „Podlaha – laminát“ z kroku 2 zapíše C do ODCHYLKY a koordinátor ich povie
   zadávateľovi.
9. **Testy (bod 18):** `GENERICKY = 'rezijne-naklady'` (jedna konštanta v `e2e/priprava`), DB testy presunie A, e2e B3.
   Fáza A smie odovzdať so zlyhaniami e2e iba zo zoznamu §8.5 a vypíše ich.
10. **Náhľady v Správe nad šablónami:** platí oprava z k15 (`miestnostiNahladu` neráta šablóny bez názvu); náhľady
    05 musia dať nad šablónami firmy zmysluplné čísla aj vetu, keď žiadna šablóna nie je „v novej zákazke“.
11. **Poradie odkladania pri náraste:** (1) súvislosť prepojenia v paneli 01 (opačný smer), (2) odkaz „Ponúknuť
    v konfigurátore“ v Cenníku, (3) „Naraz: Ako pokládka“ v bloku (pás a štart ostávajú). Nikdy: karty, rezerva
    výskytu vrátane vlastného %, podložka s `ak`, lišty s vynechaním, živý návrh prechodov, `Sucast.hlavna`,
    `rozpocetPoSekciach`, `udajeDoRiadku`, presnosť na cent.
12. **Rozsah:** stavia sa všetko z §5 – §8 okrem vecí vymenovaných v §1 „Čo sa nestavia“. Stavba sa spustí až po
    reakcii zadávateľa na ukážku 05.

---

## 11. Odchýlky pri stavbe

### Fáza A – jadro

Stav 27. 11. 2026 (vetva `k16`). Kde sa jadro od textu §2 – §9 odchýlilo a prečo.

1. **Výstup 01 – 04 bez zmeny** stráži nový `snimka-04.test.ts` (generátor, odhady, zlúčenie, štarty aj bez kuchyne
   a bez miestností, nové výskyty, Vyplniť zvyčajné počty, počty v mriežke, číslo pravidla, ✕ zlúčeného riadku,
   odporúčania ako štart, snímka cien, 40 náhodných volieb) a doplnené `snimka-0102` / `snimka-03` (výbery miestností,
   ✕ v rozpočte nad riadkami štartov, štarty bez miestností) – odtlačky nad `k16` 2567918 pred zmenou jadra, zhodné.
2. **Deliteľ.** `delitelSchema` (stav súčasti v zákazke, „Uložiť do Správy“, `hlavne.delitel`) = kladné číslo do 999
   s najviac 3 desatinnými miestami. `kusyDlazdic.delitel` je v zod schéme nezáporné číslo a kladnosť stráži
   `overDefiniciu`: pri kusoch (všetky dlaždice so značkou majú zdroj kusov alebo `zRiadkov`) celé 1 – 999 s hláškou 04,
   pri ploche kladné do 999. `nastavCisloSucasti` zaokrúhľuje deliteľ kusov na celé ako 04, deliteľ plochy a dĺžky ide
   na presnosť množstva. Testy schémy v `konfig.test.ts` a vstupu Uložiť do Správy v `elektroinstalacia.test.ts`
   (deliteľ „1.5“) sú upravené na nové pravidlo – výstup 04 sa nemení.
3. **Hlášky `overDefiniciu`:** rezerva mimo skupiny a mimo dlaždice z miestností „Rezerva patrí iba do materiálu
   k práci alebo k dlaždici z miestností.“; dve rezervy mimo skupiny „Dlaždica smie mať najviac jednu rezervu.“; názov
   položky (`{ material: true }`) je dovolený v hlavnom riadku aj súčasti mimo skupiny, v názve dlaždice skupiny (nemá
   hlavný riadok) ostáva zakázaný; pravidlo `hlavne` s rezervou alebo deliteľom v skupine materiálu je chyba (skupina
   má vlastnú rezervu). Dva testy 02 v `definicia.test.ts` upravené (hláška rezervy, názov materiálu mimo skupiny).
4. **Podpisy a mená:** `vyskytySPrepojenia(dl, ine, miestnosti)` (bez definície – netreba), nové `navrhPrepojenia`
   (skupiny bez miestností, ktoré už podlahu majú – pás aj `pridajPodlaPrepojenia`), `volbaKarty`, `parameterKariet`;
   `kodyOdvodene(vyskyty, poradie, vynechane?)` nad jednoduchým vstupom; `platiPodmienkaStavu` odovzdá volajúcemu
   `(dlazdica, ak, sMiestnostou)` namiesto celého leafu; `cisloSucasti(s, stav, pole)`; `volbaVyskytu` (víťazná voľba
   ceny, inak zvolená voľba – vlastná podlaha bez ceny); `maMiestnost`; `vlastnaRezerva`; `modulyNaCitanie`
   (`modulyOdporucani` je ten istý objekt). Akcie: `nastavCisloSucasti(…, hodnota, pole?)` a `odoberRiadok(konfig, kluc,
   zlozenie?, definicia?)` – nové parametre voliteľné, bez nich správanie 04; ✕ hlavnej súčasti iba s definíciou.
   `pridajPodlaPrepojenia(k, konfig, id, ine?)` – bez `ine` berie `KontextAkcie.ine`. `zvolRezervu(…, null)` hodnotu
   parametra zmaže (platí predvolená voľba). `pridajKartu` pri vypnutej dlaždici so zapamätaným výskytom tej voľby
   zapne dlaždicu iba s ním (ostatné zapamätané nahradí – Vrátiť ich vráti).
5. **Rezerva výskytu** násobí iba hlavné množstvo `q`; mapa členov (pravidlo súčasti `cleny`) ostáva bez rezervy
   (05 ju nepoužíva). Vlastné percento je hodnota parametra (kanonické číslo 0 – 100); voľba z neho má `kratko: null`
   a názov „8 %“ / „8,5 %“.
6. **Vynechané miestnosti:** `VysledokVyskytu.vynechane` vznikne iba pri neprázdnom `Vyskyt.vynechane` – kanonický tvar
   prázdne pole zahodí a výsledok musí byť pred aj po `konfig.nastav` ten istý.
7. **Karty v rýchlom štarte:** `pridajZoStartu` pridanú dlaždicu s kartami nepreskočí (`zapnuta`), ale výskyty štartu
   do nej zlúči – tá istá voľba dostane iba voľné miestnosti (nič sa nepresúva, vlastné množstvo ustúpi), nová voľba =
   nový výskyt, výskyt bez voľnej miestnosti nič nepridá; skrytá dlaždica s kartami sa preskočí ako doteraz.
   V `konfigZRychlehoStartu` sa výskyty tej istej voľby zlúčia a miestnosť obsadená inou podlahou štartu sa vynechá.
   Výskyt z miestností bez miestnosti pri štarte s `bezMiesta` je v `preskocene` ako `{ dovod: 'bezMiesta', miesto:
   'vhodna' }` (podlaha aj pri `podlaPrepojenia` bez pokládky v 01).
8. **Údaje položky:** snímka cien nesie `udaje` = `udajeCennika` (všetky polia cenníka – výrobca, popis, typ,
   orientácia, rozmer, kód, profesia), riadok ich prenesie celé; `PolozkaDefinicie.udaje` (karta) = výrobca, popis,
   rozmer; `udaje` a `obrazok` položky definície chýbajú, keď ich položka nemá. Snímka volieb údaje nechá iba pri
   `udajeDoRiadku` (01 – 04 bez nich).
9. **Uložiť do Správy:** `rezerva` vo vstupe `pravidlo` je `nullable().optional()` (vstupy 04 pole nemajú); server pri
   rezerve alebo deliteľovi pravidla `hlavne` s rezervou / deliteľom odpovie „Uloženie rezervy a dĺžky kusu do Správy
   ešte nie je hotové …“ – zápis dorobí B2 (04 – „ráta sa inak“ – bez zmeny).
10. **Seed 05:** ceny „príklad“ nových položiek majú nákup aj predaj (24 / 28,80, 41 / 49,20 – ako 04); chybné
    prepojenie na 01 vynechá prepojenie, návrh „Ako pokládka …“ aj štart „pokladka“ (`bezPrepojenia`) s hlásením.
    MJ dlaždíc a riadkov sú z definície (m², bal, m, ks), nie z cenníka (m2 – rovnako ako 01); sekcia krokov =
    najčastejšia sekcia použitých položiek, záloha „Materiál“. `nazovHlavnej`: Podlaha, Podložka, Soklová lišta,
    Lišta prechodová.
11. **Vzorová zákazka v testovacej DB** má v Podlahe 4 pôvodné položky (aj Soklová lišta 7 ks) = 955,04 €; ostrá
    (§10.1) 3 = 898,59 €. DB test overuje 955,04 € a bez líšt 898,59 € – po seede 05 bez zmeny.
12. **Zlatá sada** §3.5 na cent bez výnimky; presne 1 474,0452000048 (Laminát do izieb), lišta 2,5 m 2 091,2250000033
    → 2 091,23 € (stav ukážky presne 2 091,2250 – pol cent; zaokrúhlenie ROUND_HALF_UP dá to isté).
13. **Mimo územia fázy A**, iba aby sa aplikácia zostavila a Správa odpovedala: `components/modul/dynamicky/
    ParameterVolby.tsx` (parameter rezervy s vlastným percentom neponúkne formulár vlastnej voľby – vlastné % kreslí
    B1) a `lib/data/sprava/definicie.ts` (hláška bodu 9). DB testy Správy a AI, ktoré vymenúvajú aktívne definície
    (`definicie-material`, `definicie-zdravotechnika`, `cennik` – počet položiek 380, `ai/material`), rátajú s 05.
    `lib/konfigurator/dynamicky/pohlad.ts` zmenu nepotreboval.
14. **E2E po fáze A** (`desk-1440`, výber zo zadania fázy: k7-*, k13-*, k14-*, k15-*, k11-agent-prace,
    k12-suvislosti-prace, k4-krok1, k4-vymery, k4-ram, k10-agent-panel, k4-skladanie, k4-cesta, k8-vymery): 176 prešlo,
    5 preskočených, 8 zlyhalo – všetky preto, že Podlaha je po seede dynamická (§8.4, §8.5): `k4-skladanie` :94, :385,
    :501 (starý tabuľkový konfigurátor Podlahy), `k4-cesta` :71 (pole „Podlaha – laminát“ v kroku 2), `k4-vymery` :72
    (3 polia namiesto 4), `k8-vymery` :79 a :108 (pole „Podlaha – laminát“ / veta s výmerami) a navyše `k7-miestnosti`
    :43 (prázdna zákazka s 01 a Podlahou nemá žiadnu bežnú výmeru – box výmer sa nekreslí; tá istá príčina, v §8.5
    chýbal). Presun na `GENERICKY` urobí B3. Dočasný dymový test (zmazaný): 05 sa otvorí dnešnými prvkami, štarty
    „4 položky · 1 474 €“, „4 položky · 2 026 €“ (tretí stíšený – pohľad ešte neodovzdáva `ine`), Laminát do izieb =
    4 riadky · 1 474,05 € (strážca prijal), krok 2 s dlaždicami, Vrátiť, bez chyby v konzole.
    **Pre B1:** `rychleStarty` v pohľade a `KontextDynamicky` (akcie) musia odovzdať `ine` (`pridajZoStartu(…, zdroje,
    ine)`, `KontextAkcie.ine`) – `modulyOdporucani` už vracia aj moduly prepojení, takže `ine` v `ZakladPohladu` je;
    `odoberRiadok` potrebuje 4. parameter `definicia` (✕ hlavnej súčasti) a `nastavCisloSucasti` pole (`rezerva` /
    `delitel` pri lištách).

### Fáza B – B1 obrazovka, B2 Správa, B3 integrácie

Stav 27. 11. 2026 (vetvy `k16-b1`, `k16-b2`, `k16-b3` zlúčené do `k16` bez konfliktov – d0b9657).

**B1 – obrazovka v zákazke (§5).** Postavené všetko z tabuľky §5 (karty, „+ Iná podlaha“, blok s „Kam pôjde“, „Naraz:“,
rezervou a „Z čoho sa to skladá“, pás návrhu, tiché vety, krok 2 s telom doplnkov, rozpočet po sekciách s „odkiaľ“, tri
ikony, Čitateľ a odoslaná verzia). Selektory pre agenta: karta `[data-rz="karta"][data-dlazdica][data-volba]`, blok
`[data-rz="vyskyt"][data-vyskyt][data-volba]`, čipy `[data-rz="kam-miestnost"]`, „Naraz:“ `[data-rz="naraz-navrh"]`, pás
`[data-rz="pas-prepojenia"]`; háčik `uprav` – `ukazanieZmeny` pri dlaždici s kartami vráti `otvorit` a `blok` (blok sa
otvorí tým istým `otvor` ako klik a posunie do pohľadu).

1. **Texty z tvaru definície, nie napevno „podlaha“** (rod a pády názvov definícia nemá): „Ťuknite na miestnosti, kam
   podlaha pôjde.“ (`malym(dl.nazov)`); vypnutý riadok „Neráta sa – napríklad keď to kupuje klient sám. Podložka pod
   podlahu, soklové lišty a prechodové lišty sa rátajú ďalej.“; podložka bez podlahy „Zatiaľ nie je z čoho rátať –
   dopočíta sa samo.“; lišty bez miestnosti „Zatiaľ žiadna miestnosť v dlaždici „Podlaha“.“ (veta 01); „+ Iná podlaha“
   „Ak nie je v cenníku – zadáte názov a cenu za m²“, tlačidlo „Pridať“; „Ťuknutím vypnete miestnosť, kde soklové lišty
   netreba.“
2. **Celé názvy volieb z definície**: „Vinyl SPC, klik má podložku v sebe“, „Obývačka: z Laminát HOME Classic do Vinyl
   SPC, klik“ (ukážka „Vinyl SPC“).
3. **Formát 01 – 04**: „4 bal“ (ukážka „4 balenia“), „1 bal na 15 m²“, „lišta má 2,4 m“ v „odkiaľ“; hlavička vypnutých
   doplnkov „49,45 € / bal“, „8,06 € / ks“, „30,52 € / ks“ (ukážka „od 49,45 € za balenie“); pole ceny so 4 desatinnými
   miestami („21,708“), karta „21,71 €“ s bublinkou presnej ceny; prechodové lišty ako jednoduchá dlaždica (pol šírky);
   kroky ako záložky a pás miestností prvkov 01.
4. **Druhý riadok karty** bez „príklad ·“ (štítok je pri cene) a bez „· s podložkou“ (údaj nie je v položke).
5. **Tiché vety bez ikony ⓘ** (ikona `info` v sade nie je); poznámky aj v bloku bez miestností.
6. **Hlavný riadok** je vlastný prvok v `EditorKarty` (z `HlavaRiadku` a mriežky riadku montáže), nie `RiadokMaterialu`
   (jeho prepínač vypína súčasť a kľúč poľa je `cena:<výskyt>:<súčasť>`).
7. Booleovské `data-*` majú hodnotu „true“ ako v 01 – 04.

**B2 – Správa (§6).** Postavené všetkých 14 bodov rozsahu (karty výrobkov, „+ Podlaha z cenníka“, rezerva pri dlaždici
z miestností, značky pravidiel pri voľbe, súčasti s rezervou / dĺžkou kusu / plochou, zdroj „Z inej dlaždice“, návrhy
„Naraz:“, prepojenie s mapovaním, vety v bloku, štart „Ako v konfigurátore Stavba – práca“, box „Ceny a riadky
v zákazke“, hlášky §2.5, „Uložiť do Správy“ zo zákazky na serveri, odkaz z Cenníka, História zmien).

1. **„+ Podlaha z cenníka“** je na stránke Dlaždice a voľby pod kartou dlaždice s kartami (box „Podlaha: karty na výber
   (N)“) – priamy jeden klik; v Základe dlaždice iba prepínač „Zoznam / Karty výrobkov“ a veta, kde karty pribúdajú.
2. **Nová záložka „Návrhy“** v paneli dlaždice (Naraz, prepojenie, vety v bloku) – iba pri dlaždici z miestností
   s kartami alebo s niektorým z týchto polí.
3. **Karta dlaždice podložky / líšt** v Správe ukazuje cenu riadku („49,45 € / bal“), nie „4 bal“ (v Správe nie je
   zákazka s miestnosťami).
4. **Frázy a slová agenta** sa ukladajú normalizované (bez diakritiky, malými) po opustení poľa – Admin vidí „podlozku
   a listy“.
5. **Nová položka cenníka z vlastnej podlahy** má predaj z nákupu dopočítaného pri prirážke 20 % na 4 miesta (35 € →
   nákup 29,1667 → predaj 35,00004) – to isté správanie ako 01 – 04, rozdiel pod pol centa na m².
6. **Podmienka „Pri voľbe“** pri vete v bloku je povinná (schéma `ak` ju vyžaduje).
7. **„Inde“** v Textoch sa ukáže iba pri veciach po miestnostiach (03, 04).
8. Opravené pri tom: úprava odporúčania v Správe potichu zahodila `sMiestnostou`; „Počet na kus“ by zahodil rezervu
   a dĺžku kusu.

**B3 – integrácie (§8).** Agent bez AI (karty, „Naraz:“, „podlaha ako pokládka“, „pridaj podložku a lišty“, otázka čipmi
pri „pridaj laminát“, príklad pod poľom), AI `navrhni_prace` s kartami (schéma nástroja bajtovo rovnaká), text pre AI
(blok 05 1 197 znakov, 01 / 03 / 04 bez zmeny), „Uložiť zákazku ako skript“ a spustenie, súvislosti prepojenia po
miestnostiach v paneli asistenta aj v Kontrole pred odoslaním, presun testov starého konfigurátora na `GENERICKY =
'rezijne-naklady'`, testy „bez zmeny kódu“ (ponuka, PDF, XLSX s údajmi výrobku, príklad, kópia verzie, paleta,
zvyklosti).

1. Vety miestností sa neskloňujú: „V miestnosti Kuchyňa je nová podlaha …“ (návrh „V Kuchyni …“); slovo pokládky
   z definície 01 („… sa tam plávajúca podlaha neráta“); tlačidlo z `prepojenie.tlacidlo`.
2. Úvod vety pri „podlaha ako pokládka“ = text návrhu „Naraz:“ podľa prepojenia („Ako pokládka v Stavbe – práca: …“).
3. Čip návrhu v otázke opakuje príkaz „pridaj laminát pre izby“ / „pridaj laminát ako pokládka v Stavbe – práca“
   (predložka „pre“ a text návrhu – pravidlo ich pozná iba pri dlaždici s kartami).
4. „Štart pre odvodené zapíše `vlastne`“ (§8.1) jadro nerobí – skript to rieši vo svojom území (`vlastneZoStartu`
   v `zo-zakazky.ts`, volá ho aj `spustenie.ts`); rýchle štarty definície bez zmeny.
5. Spustenie skriptu v definícii s kartami nastaví štartu `bezMiesta` (podlaha bez miestnosti výberu sa nevloží);
   doplnky v skripte majú podmienku `ak: { dlazdica: 'podlaha' }`.
6. Pomenované úpravy vo vete skriptu iba pri definícii s kartami (04 má vlastnú vetu).
7. **Súvislosť prepojenia v paneli 01 (opačný smer) odložená** (§10.1 bod 11, prvá na odloženie).
8. Mimo územia: `components/ponuka/ObrazovkaPonuky.tsx` a `KontrolaPonuky.tsx` (voliteľný prop `suvislosti` – nálezy
   so skokom „Otvoriť“, neblokujú PDF ani odoslanie; bez propu bez zmeny).

### Fáza C – spojenie, celá kontrola a dokumenty

Stav 27. 11. 2026 (vetva `k16`, nad zlúčením d0b9657).

**Opravené pri spojení (chyby kódu):**

1. **„+ Podlaha z cenníka“ v Správe** ukazovalo pri otvorení prázdneho formulára „Neuložené zmeny“ aj červenú vetu
   „Vyberte položku cenníka alebo založte novú.“ – chyba je teraz až po pokuse pridať kartu, „Neuložené zmeny“ až keď
   je vybraná položka alebo niečo napísané; prázdny formulár sa zavrie bez otázky (`KartyVyrobkov.tsx`).
2. **Súvislosť k12 „Laminátová podlaha nemá podložku a soklovú lištu“** ponúkala v paneli Agent „Pridať položku“ –
   ručnú položku bez množstva vedľa konfigurátora. Dlaždica bez hlavného riadku s hlavnou súčasťou (`Sucast.hlavna`)
   má v `praceSuvislosti` za hlavný riadok riadok tej súčasti → riadok ponúkne „Pridať prácu“ (Podložka pod podlahu,
   potom Soklové lišty – zapnutie dlaždice ako v kroku 2, jedno Vrátiť). 01 – 04 hlavnú súčasť nemajú.
3. **Obrázok položky na karte:** obrázok na výšku natiahol kartu (aj susednú) – plôška dáva výšku, obrázok je vpísaný
   absolútne (`Vzorka` v `EditorKarty.tsx`).
4. **Karty pri 1 024 px:** hranica `@container` 720 → 640 px – pri 1 024 px (box 672 px vedľa bočného panela) dve karty
   vedľa seba ako ukážka 09 a §5; otvorený panel Agent pri 1 440 px (box 616 px) ostáva pri jednej.

**Upravené očakávanie testu:** `components/modul/dynamicky/podlaha.test.tsx` – trieda mriežky `@min-[640px]` namiesto
`@min-[720px]` (bod 4). Žiadne iné existujúce očakávanie sa nemenilo; 01 – 04 (E2E, snímky, zlaté sumy) bez úpravy.

**Švy overené testami:** nový `e2e/k16-podlaha.spec.ts` (celá cesta v jednom ťahu, Uložiť do Správy zo zákazky,
Správa → nová zákazka, agent na obrazovke kariet, karta bez ceny, vzor a miestnosť bez rozmerov, súbeh dvoch okien,
odoslaná verzia) a `k16-integracie` (B3 – nad novou obrazovkou prešiel bez úpravy).

**Zistené a ponechané:**

- Miestnosť bez rozmerov má v „Kam pôjde“ čip „bez rozmeru“ a ráta sa 0 m² (riadok nevznikne); samostatná veta
  „(chýba rozmer)“ ako v rozpise 01 v bloku podlahy nie je.
- Súbeh dvoch okien (jedno zmení rozmer miestnosti, druhé ťukne na čip podlahy): druhé dostane konflikt s vetou
  „Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.“ a nový ťuk prejde – nič sa nestratí, ťuk treba
  zopakovať (riadky 05 závisia od miestností – na rozdiel od 04).
- Veta podložky píše plochu bez koncovej nuly („podlaha 55,9 m²“), rozpis pod ňou „48,55 m²“ – formát čísel 01 – 04.
- Karta dlaždice Podlaha v Správe „od 21,71 € / m²“ má štítok „príklad“, lebo príklad majú iné karty (vinyl, drevená).

**Merania fázy C:** typecheck, lint 0 / 0; `db:generate` bez migrácie; Vitest 244 súborov / 2 575 testov; pokrytie
100 % `lib/kalkulacia` (2 000 / 1 759 / 421), `lib/operacie`, `lib/store`; build OK; E2E celá sada desk-1440 416 / 6 / 0,
lap-1024 178 / 244 / 0, mobil-390 239 / 183 / 0; axe 53 behov 0 porušení; výkon pri 4× CPU medián 64 – 112 ms, max
200 ms (podrobne `docs/ODCHYLKY.md` kolo k16).
