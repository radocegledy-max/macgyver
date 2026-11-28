# Rozhranie Správy a cenníka pre obrazovky

Základ pre obrazovky Správy (Cenník, Ceny a prirážky, Konfigurátory a nastavenia jedného konfigurátora so zostavami,
Dodávatelia, Číselníky, Firmy a ponuka, História zmien) a pre pohľad **Konfigurátor** v module
(docs/KONCEPT-2.md §3–4, §7.2). Stav k 14. 11. 2026 po kole k5 (Vzhľad B – menu Správy v bočnom paneli, tabuľky
a formuláre v boxoch, skladanie so záložkami a tabuľkou položiek; `docs/VZHLAD-B.md`); predtým kolo k4 (Koncept 3)
a migrácie 0010 – zostavy, 0011 – obrázky cenníka, 0012 – predvýber konfigurátorov. Server actions a dátová vrstva
sa v kole k4 nemenili okrem významu `predvoleneZapnuty` a v kole k5 vôbec (časti „Kolo k4“ a „Kolo k5“ na konci).

| Kde | Čo | Kto ho importuje |
|---|---|---|
| `lib/sprava/akcie.ts` | **server actions** (`'use server'`) – jediný vstup z obrazoviek do DB Správy | klientske aj serverové komponenty |
| `lib/sprava/typy.ts` | typy výstupov (bez serverových závislostí) | UI |
| `lib/sprava/vstupy.ts` | Zod schémy vstupov so slovenskými hláškami + typy vstupov (tie isté pravidlá vo formulári aj na serveri) | UI (validácia formulára), server |
| `lib/cennik/` (`@/lib/cennik`) | čisté funkcie cenníka (prehliadač aj server); `lib/cennik/obrazok.ts` pravidlá obrázka, `zmensenie.ts` zmenšenie v prehliadači | konfigurátor, obrazovka Cenník |
| `lib/zostavy/` (`@/lib/zostavy`) | čisté funkcie zostáv: rozvinutie nad cenníkom a výmerami, výber, počet zostáv, súhrn cez engine, jedna dávka operácií, výber → nová zostava, texty | panel zostavy v konfigurátore, Správa zostáv, server |
| `lib/data/sprava/*.ts` | dátová vrstva bez kontroly oprávnení (`…Db(tx, …)`) | iba server (route handler, PDF, iné jadro) – **nie** z klienta |
| `lib/data/jadro/naplnenie-spravy.ts` | naplnenie Správy zo vzoru (`db:napln-spravu`) | skripty, testy, E2E príprava |

## Spoločné pravidlá

- **Odpoveď** každej server action: `Odpoved<T>` z `lib/data/odpovede.ts` = `{ ok: true, …T }` alebo
  `{ ok: false, dovod: 'pristup' | 'neexistuje' | 'zamknute' | 'neplatne' | 'konflikt' | 'chyba', sprava: string,
  pole?: string, konflikt?: 'duplicita' | 'subezna' }`. `sprava` je hotová slovenská veta na zobrazenie (nikdy SQL ani
  stack). `pole` = ktoré pole vstupu je zlé (cesta Zod spojená bodkou, napr. `cena.nakupMj`, `platnostOd`, `kod`) –
  formulár chybu ukáže pri ňom, nie podľa textu hlášky. `konflikt` rozlišuje obsadený názov / kód / značku
  (`duplicita` – opraviť vstup) od súbežnej úpravy (`subezna` – obnoviť záznam). Neprihlásený používateľ = presmerovanie na
  /prihlasenie (výnimka Next.js, nezachytávať).
- **Oprávnenia**: zapisuje iba **Admin** – výnimky: **„Uložiť do cenníka“** (`ulozDoCennika`) a **„Uložiť výber ako
  zostavu“** (`ulozVyberAkoZostavu`) z konfigurátora smie aj **Rozpočtár** (nová položka cenníka alebo nový cenový
  záznam so zdrojom `zakazka`, história cien ostáva; nová zostava – upraviť a zmazať ju smie iba Admin).
  **Rozpočtár** číta cenník, dodávateľov, číselníky, cenník modulu, zostavy konfigurátora, obrázky cenníka a hľadanie
  v cenníku (a exportuje cenník). **Čitateľ** zo Správy nedostane nič (`pristup`) – okrem textov ponuky
  a poradia a popisu dlaždíc (tie potrebuje každý). Nastavenia konfigurátorov, Ceny a prirážky a História zmien číta
  iba Admin. Čo konfigurátor potrebuje pri práci, dostane aj Rozpočtár cez existujúce volania: minimálnu prirážku
  (spoločnú aj konfigurátora) `nacitajAktivnyRozpocet().minimalnaPrirazka`, prah starej ceny `cennikModulu().staraCena`.
- **Čísla** sú desatinné reťazce s bodkou (`Cislo`, napr. `"12.5"`, prirážka a rabat ako podiel `"0.2"` = 20 %).
  **Vstupy z polí** (ceny, množstvá, percentá) sa posielajú **tak, ako ich používateľ napísal** (`"12,50"`,
  `"1 200 €"`, `"12 %"`) – parsuje ich server (`vstupy.ts`); prázdny reťazec = bez hodnoty. Percentá v poliach
  (rabat, predvolená prirážka) sú v %, výstupy v podieloch.
- **Dátumy** `YYYY-MM-DD` (vstup aj `D. M. RRRR`, `1.3.2027` – `datumZTextu` v `vstupy.ts` volá `parseDatum`
  z `lib/kalkulacia/format.ts`, ten istý ako pole dátumu `components/ui/PoleDatumu`), časy ISO 8601. Platnosť cien sa
  počíta v Europe/Bratislava. Obrazovky posielajú dátum vždy `YYYY-MM-DD` z `PoleDatumu`; formulár cenníka
  (`PoleDatumuCennika`) odovzdá aj neplatný text (`onNeplatny`), aby ho odmietlo overenie s hláškou pri poli. Deň,
  ktorý v kalendári nie je, ale má správny tvar (`jeTvarDatumu` – „31. 2. 2027“), dostane v poli aj vo vstupoch Správy
  hlášku „Taký dátum neexistuje.“, iný tvar hlášku o tvare.
- **Súbežná úprava**: úpravy berú voliteľnú `ocakavanaVerzia` (= `verziaRiadku`, ktorú obrazovka zobrazila); keď
  záznam medzitým niekto zmenil, odpoveď je `konflikt` (`konflikt: 'subezna'`) s jeho menom a časom; zmenu
  z naplnenia alebo importu hlási ako „systém (naplnenie / import)“. Bez nej sa neoveruje.
- **AuditLog**: každý zápis (zdroj `rucne`, import `import`, naplnenie `system`) – jedno pole = jeden záznam;
  História zmien ho číta. Operácie: `cennik.zaloz | uprav | archivuj | obnov | duplikuj | cena | zmenaCien | presun |
  import | zZakazky | zmaz | obrazok` (obrázok iba so súhrnom – id, typ, rozmery, veľkosť – bez dát),
  `dodavatel.zaloz | uprav | deaktivuj | aktivuj | zmaz`, `mj.*`, `sablonaSekcie.*`, `sablonaMiestnosti.*` (`zaloz |
  uprav | zorad | zmaz`), `konfigurator.uprav | zorad`, `zostava.zaloz | uprav | duplikuj | zorad | zmaz |
  zKonfiguratora` (entita `zostava`; položky zostavy sú jedno pole `polozky` so starým a novým zoznamom),
  `nastavenia.ponuka`, `nastavenia.ceny` (Ceny a prirážky), `sprava.naplnenie` (aj úvodné zostavy).
- Po úspešnom zápise server zavolá `revalidatePath('/', 'layout')`.
- Server actions nie sú v `components/` ani `app/` – importujte ich z `@/lib/sprava/akcie`.

## Server actions (`lib/sprava/akcie.ts`)

Typy vstupov sú v `lib/sprava/vstupy.ts`, výstupov v `lib/sprava/typy.ts`. „A“ = Admin, „R“ = Rozpočtár,
„Č“ = Čitateľ.

### Cenník

| Funkcia | Vstup | Výstup (`ok: true`) | Kto | Čo robí |
|---|---|---|---|---|
| `zoznamCennika(filter?)` | `VstupFiltraCennika`: `modul?` (kód), `sekcia?` (názov, `''` = nezaradené), `dodavatelId?` (id alebo `'bez'`), `bezCeny?`, `archivovane?: 'aktivne' \| 'archivovane' \| 'vsetky'` (predvolene aktívne), `hladat?`, `strana?` (od 1), `naStranu?` (1–500, predvolene 50) | `Strana<PolozkaCennika>` = `{ polozky, spolu, strana, naStranu, pocetStran }` | A, R | Cenník s filtrami a stránkovaním; poradie modul (1 – 18) → sekcia podľa šablóny (mimo šablóny, nezaradené na konci) → `poradie` → názov (slovenské poradie) → id. Filter, poradie aj strana sa robia v databáze; plné riadky (ceny, použitie) sa skladajú iba pre stranu. Hľadá v názve, kóde, výrobcovi, kóde produktu, materiáli / popise a type bez diakritiky. |
| `poctyCennika(filter?, { modul? })` | `VstupFiltraPoctov` = `FilterPoctov` (`modul, sekcia, dodavatel` – id alebo `'bez'` –, `zobrazenie: 'aktivne' \| 'bezCeny' \| 'archivovane'`, `hladat`; chýbajúce = null / aktívne / ''); `modul` v možnostiach = počítať iba cenník jedného konfigurátora | `{ pocty: PoctyCennika }` = `PoctyFiltrov` (`zobrazenie`, `moduly`, `sekcie`, `dodavatelia`, `skupiny`, `spolu`, súčty) + `suhrn: { aktivne, bezCeny }` + `vazby` (kódy predvolených väzieb) | A, R | Čísla pri filtroch obrazovky Cenník (každý filter pri ostatných zvolených) jedným ľahkým dotazom bez cien a histórie – obrazovka nenačítava celý cenník. |
| `detailPolozkyCennika(id)` | id položky | `{ polozka: DetailPolozkyCennika }` (`ceny` = celá história, najnovšia prvá; `zakazky` = najviac 50 zákaziek, ktoré ju používajú) | A, R | Detail s históriou cien a použitím. |
| `zalozPolozkuCennika(vstup)` | `VstupPolozkyCennika`: `nazov`, `modulKod` (povinné), `mj?`, `sekcia?`, `kod?`, `popis?`, `udaje?` (iba `vyrobca, popis, typ, orientacia, rozmer, kodProduktu, profesia`), `poradie?` (vynechané = na koniec sekcie), `predvoleneMnozstvo?` (text, `''` = 1), `predvolenaVazba?` (kód výmery), `poznamka?`, `dodavatelId?`, `cena?: VstupNovejCeny` | `{ polozka: DetailPolozkyCennika }` | A | Nová položka cenníka, voliteľne s prvou cenou (zdroj „ručne“). Kód je jedinečný (`konflikt`). |
| `upravPolozkuCennika(id, zmeny, ocakavanaVerzia?)` | `VstupZmienPolozkyCennika` = ľubovoľná podmnožina polí založenia (bez ceny) | `{ polozka }` | A | Zmení iba polia, ktoré sa naozaj líšia (audit stará → nová). |
| `archivujPolozkyCennika(ids, archivovat = true)` | `string[]`, `boolean` (false = obnoviť) | `VysledokHromadnejAkcie` = `{ zmenene, preskocene: { id, nazov, dovod }[] }` | A | Archivácia / obnova (aj hromadne). Archivovanú položku nevidí konfigurátor ani AI. |
| `duplikujPolozkuCennika(id)` | id | `{ polozka }` (nová kópia) | A | Kópia „… (kópia)“ bez kódu, tá istá sekcia, aktuálna cena platná od dnes. |
| `novaCenaPolozky(id, cena)` | `VstupNovejCeny`: `nakupMj?`, `cennikovaCena?` (aspoň jedna), `rabat?` (v %), `platnostOd?` (prázdne = dnes), `zdrojPopis?`, `dodavatelId?` | `{ polozka }` | A | Nový záznam histórie cien (zdroj „ručne“); budúca platnosť sa uplatní až od dátumu (`buducaCena`). |
| `zmenCenyOPercento(vstup)` | `VstupZmenyCien`: `ids`, `percento` (`"5"`, `"-3,5"`; −99,99 až 1 000, nie 0), `platnostOd?`, `zdrojPopis?` | `VysledokHromadnejAkcie` (bez ceny → preskočené) | A | Každej položke nová cena = cena platná k dátumu × (1 + p/100), 4 desatinné miesta, rabat ostáva. |
| `zmazPolozkuCennika(id, ocakavanaVerzia?)` | id | `{}` | A | Zmaže položku aj s históriou cien, iba ak ju nemá žiadna zákazka (aj archivovaná a vzor) ani zostava – inak `neplatne` („používa 1 zákazka a 2 zostavy – … môžete ju archivovať“). Audit `cennik.zmaz`; nepoužitý obrázok zmaže až `db:uprac`. |
| `nahrajObrazokPolozky(formular)` | `FormData`: `id`, `obrazok` (súbor), `verzia` | `{ polozka: DetailPolozkyCennika }` | A | Obrázok položky: typ (JPEG, PNG, WebP) a rozmery z obsahu (`lib/obrazky/hlavicka.ts`), najviac 1 MB a 4 000 px (prehliadač zmenší vopred na 1 200 px – `lib/cennik/zmensenie.ts`); uloží sa podľa obsahu (`obrazok_cennika`, id = SHA-256), nahradí doterajší; kontrola verzie; audit `cennik.obrazok`. SVG a iné súbory → `neplatne` s hláškou (`HLASKY_OBRAZKA`). |
| `odstranObrazokPolozky(id, ocakavanaVerzia?)` | id | `{ polozka }` | A | Odstráni obrázok položky (v sklade ostane, kým ho nezmaže `db:uprac`). |
| `presunDoSekcie(ids, sekcia)` | `string[]`, názov sekcie (`''` = nezaradené) | `VysledokHromadnejAkcie` | A | Presun do sekcie (poradie ostáva). |
| `nahladImportuCennika(formular)` | `FormData` s poľom `subor` (.xlsx / .csv, najviac 10 MB) | `{ nahlad: NahladImportuCennika }` = `{ nazovSuboru, stlpce: { rozpoznane, ignorovane }, nove, zmenene (s `rozdiel`), bezZmeny, chybne (s `dovod`), noviDodavatelia: { nazov, pocetRiadkov }[], odtlacok }` | A | Náhľad importu, nič neuloží (ani dodávateľov). `noviDodavatelia` = dodávatelia zo súboru, ktorí v Správe nie sú (podľa názvu); použitie ich založí. Formát: KONCEPT-2 „Formát importu cenníka“. |
| `pouziImportCennika(formular, odtlacok)` | ten istý `FormData` + `odtlacok` z náhľadu | `VysledokImportuCennika` = `{ nove, zmenene, bezZmeny, chybne, noveCeny, noviDodavatelia }` (`noviDodavatelia` = počet založených) | A | Založí nových dodávateľov a zapíše platné riadky v jednej transakcii (zdroj `import`); zmenený súbor alebo cenník od náhľadu → `konflikt`. |
| `exportCennika(format, filter?)` | `'xlsx' \| 'csv'`, `VstupFiltraCennika` (stránkovanie sa ignoruje) | `{ subor: SuborNaStiahnutie }` = `{ nazov, typ (MIME), base64 }` | A, R | Export v rovnakom formáte ako import (+ Predaj / MJ, Prirážka modulu %, Použitá v zákazkách). CSV: UTF-8 s BOM, `;`, desatinná čiarka. |
| `vzorImportuCennika()` | – | `{ subor: SuborNaStiahnutie }` (`cennik-vzor-importu.xlsx`) | A, R | „Stiahnuť vzor“: veta pre používateľa (riadok 1, import ho preskočí), hlavička = stĺpce importu (`STLPCE_CENNIKA`, bez stĺpcov iba pre export) a dva ukážkové riadky (nákup / MJ; cenník s rabatom) s konfigurátorom, prvou sekciou šablóny a MJ z číselníka, bez dodávateľa – náhľad importu je bez chýb a upozornení. |

`PolozkaCennika` (riadok): `id, kod, nazov, mj, popis` (voľný popis pre AI), `modulKod, sekcia, udaje, poradie,
predvoleneMnozstvo, predvolenaVazba, poznamka` (interná), `dodavatel: { id, nazov } | null, aktivna`,
`cena: CenaPolozkyCennika | null` (aktuálna k dnešku), `buducaCena`, `rezim: 'list' | 'inherit' | 'bezCeny'`,
`prirazka` (predvolená prirážka modulu), `nakupMj` (efektívny), `predajMj` (pri predvolenej prirážke, počíta engine),
`pouzitaVZakazkach` (počet zákaziek vrátane archivovaných a vzoru), `pouzitaVZostavach`, `obrazok: { id, typ, sirka,
vyska, velkost } | null`, `verziaRiadku`, `zmenene: { kedy, kto }`. `DetailPolozkyCennika` navyše `zostavy: { id,
nazov, modulKod }[]` (panel položky: „V 1 zostave konfigurátorov“ s odkazom). Kópia položky (`duplikujPolozkuCennika`)
zdieľa ten istý obrázok.
`CenaPolozkyCennika`: `id, platnostOd, nakupMj, cennikovaCena, rabat, predajMj, zdroj, zdrojPopis, vytvorene,
dodavatel, zdrojZakazka: { id, nazov } | null, vytvoril` (meno).

### Konfigurátor (výber z cenníka)

| Funkcia | Vstup | Výstup | Kto | Čo robí |
|---|---|---|---|---|
| `cennikModulu(modulKod, { prirazka? })` | kód modulu; `prirazka` = prirážka modulu **zákazky** ako podiel (`"0.25"`), vynechaná = predvolená zo Správy | `CennikModulu` = `{ modulKod, prirazka, datum, sekcie: SekciaKonfiguratora[], dodavatelia: DodavatelFiltra[]` (`{ id, nazov, aktivny }` – aktívni podľa názvu, deaktivovaní v Správe na konci)`, pocetPoloziek, staraCena: { mesiacov, hranica } \| null }` | A, R | Celý cenník modulu jedným volaním (bez N+1): sekcie šablóny v poradí (aj prázdne), potom sekcie mimo šablóny, nakoniec „nezaradené“ (iba ak niečo majú); v sekcii položky podľa `poradie` a názvu; iba aktívne položky s aktuálnou cenou. `staraCena` = upozornenie na starú cenu zo Správy (null = vypnuté); položka má `staraCena: true`, keď jej cena platí od dňa pred `hranica`. |
| `hladajVCenniku(dotaz, { modulKod?, limit?, prirazka? })` | text, kód modulu (jeho položky prvé), limit 1–100 (20) | `{ polozky: PolozkaKonfiguratora[] }` | A, R | Našepkávanie pre „Vlastná položka“ z cenníka celej firmy. Prázdny dotaz → `[]`. |
| `ulozDoCennika(vstup)` | `VstupUlozeniaDoCennika`: `verziaId, modulKod, polozkaId` (položka zákazky), `ciel: { druh: 'nova', katalogPolozkaId?, sekcia? } \| { druh: 'existujuca', katalogPolozkaId }`, `platnostOd?`, `zapisatOdkaz?: { davkaId, ocakavanaVerziaPolozky }` | `VysledokUlozeniaDoCennika` = `{ katalogPolozkaId, cenaId \| null, novaPolozka, operacie, ulozenie }` | **A, R** | „Uložiť do cenníka“ / „Aktualizovať cenník touto cenou“: nová položka cenníka s cenou zo zákazky (zdroj `zakazka`), alebo nová cena existujúcej (iba ak sa líši). Viď nižšie. |

`PolozkaKonfiguratora` = `PolozkaCennikaZaklad` (`id, nazov, mj, udaje, dodavatel, predvoleneMnozstvo,
predvolenaVazba, cena: { nakupMj, cennikovaCena, rabat } | null`) + `kod, modulKod, sekcia, poradie, cenaPlatiOd,
rezim, nakupMj` (efektívny), `predajMj` (pri prirážke volania), `staraCena` (cena staršia než nastavený počet
mesiacov; aj v `hladajVCenniku`), `obrazok: { id, sirka, vyska } | null` (adresa `adresaObrazka(id)` z
`@/lib/cennik/obrazok`; aj v `hladajVCenniku`). Objekt nesie nákup – smie do prehliadača
rozpočtára, **nie** do náhľadu Pre klienta / PDF (tie sa skladajú zo zákazky na serveri, nezmenené).

**Pridanie položky z cenníka** (klient): `polozkaZCennika(p, { id: crypto.randomUUID(), vymery: rozpocet.vymery })`
→ `NovaPolozka`; potom `pridajPolozku(modulKod, sekciaId, nova)` z `@/lib/operacie` a `obchod.vykonaj(…)`. Ak
zákazka sekciu ešte nemá, v tej istej dávke najprv `{ typ: 'sekcia.pridaj', modul, sekcia: { id, nazov } }`
(sekciu zákazky k sekcii cenníka nájde `sekciaZakazky(m.sekcie, nazov)`). Odkaz `katalogPolozkaId` ide s operáciou
až do `polozka.katalog_polozka_id`; Späť ho zachová.

**Uložiť do cenníka – dva režimy**:
1. bez `zapisatOdkaz` (odporúčané v konfigurátore): server založí položku / cenu a vráti `operacie`
   (`polozka.uprav { katalogPolozkaId }`); klient ich spustí `obchod.vykonaj(operacie)` – uloží sa riadnou dávkou,
   Späť funguje. Pri `druh: 'nova'` pošlite `katalogPolozkaId: crypto.randomUUID()` – opakované odoslanie
   (výpadok siete) druhú položku nezaloží.
2. so `zapisatOdkaz`: server uloží odkaz v tej istej transakcii (`ulozenie` = `VysledokUlozenia` s novými verziami
   riadkov); pri konflikte sa vráti všetko (aj položka cenníka) a odpoveď je `konflikt`. Obchod na klientovi potom
   treba obnoviť (`nahradStav`), lebo dávku neposielal on.

Cena do cenníka: režim `list` → cenníková cena a rabat (nákup = efektívny z enginu); inak nákup / MJ; `predajMj` =
predaj z enginu. Dodávateľ sa spáruje podľa názvu (text položky). Položka bez ceny: pri `existujuca` → `neplatne`.
Smie **Admin aj Rozpočtár** (KONCEPT-2 §4); Čitateľ dostane `pristup` („Máte prístup len na čítanie – položku ani
cenu do cenníka uložiť nemôžete.“). Ostatná správa cenníka (úprava, archivácia, ceny, import, hromadné zmeny) ostáva
iba Adminovi – preto v konfigurátore Rozpočtár položku cenníka iba založí alebo jej pridá cenu, neupravuje ju.

### Zostavy konfigurátorov (migrácia 0010)

| Funkcia | Vstup | Výstup (`ok: true`) | Kto | Čo robí |
|---|---|---|---|---|
| `zostavyKonfiguratora(modulKod, { ibaAktivne? })` | kód konfigurátora | `ZostavyKonfiguratora` = `{ zostavy: Zostava[], bezneVymery: BeznaVymera[] }` | A, R | Zostavy v poradí s položkami (aj archivovanými – `aktivna`, `modulKod` položky cenníka) a bežné výmery firmy (výmery vzorovej zákazky s názvom, potom kódy z predvolených väzieb cenníka a zo zostáv). Konfigurátor berie `ibaAktivne` (stránka modulu aj obnova pri návrate na kartu). |
| `zalozZostavu(vstup)` | `VstupZostavy`: `modulKod`, `nazov` (jedinečný v konfigurátore bez ohľadu na veľkosť písmen), `popis?` (≤ 300), `polozky?: VstupPolozkyZostavy[]` | `{ zostavy, zostava }` | A | Nová zostava na koniec poradia. Položky: `katalogPolozkaId` (aktívna položka cenníka tohto konfigurátora, každá raz), `pravidlo` = `{ druh: 'cennik' }` \| `{ druh: 'pevne', mnozstvo }` (text ako v poli, > 0) \| `{ druh: 'vymera', kod, koeficient? }` (kód výmery, koeficient 0 – 100, prázdny = 1), `predvolene?` (predvolene true), `skupina?` (≤ 100). |
| `upravZostavu(id, zmeny, ocakavanaVerzia?)` | `VstupZmienZostavy` = `nazov?`, `popis?`, `aktivna?`, `polozky?` (celý zoznam v poradí – nahradí doterajší) | `{ zostavy, zostava }` | A | Zapíše iba skutočné zmeny; aj zmena položiek zvýši verziu riadku zostavy (jedna verzia na zostavu). Položka, ktorú zostava už má, smie ostať aj archivovaná; nová musí byť aktívna a z tohto konfigurátora. |
| `duplikujZostavu(id)` | id | `{ zostavy, zostava }` (kópia) | A | „… (kópia)“, „… (kópia 2)“ na koniec poradia, rovnaké položky a aktivita. |
| `zoradZostavy(modulKod, ids)` | zoznam id | `{ zostavy, zostava: null }` | A | Nové poradie (neuvedené za nimi). |
| `zmazZostavu(id, ocakavanaVerzia?)` | id | `{ zostavy, zostava: null }` | A | Zmaže zostavu aj s položkami; zákazky sa nemenia. |
| `ulozVyberAkoZostavu(vstup)` | ako `zalozZostavu` (aspoň jedna položka) | `{ zostavy (aktívne), zostava }` | A, R | „Uložiť výber ako zostavu“ z konfigurátora (výnimka ako „Uložiť do cenníka“). |

Typy (`lib/sprava/typy.ts`, `lib/zostavy/typy.ts`): `Zostava` = `{ id, modulKod, nazov, popis, poradie, aktivna,
polozky: PolozkaZostavy[], verziaRiadku, zmenene }`; `PolozkaZostavy` = `{ id, katalogPolozkaId, poradie, pravidlo:
PravidloMnozstva, predvolene, skupina, nazov, mj, sekcia, modulKod, aktivna }`; `BeznaVymera` = `{ kod, nazov, mj }`.
Úvodné zostavy (`lib/data/jadro/uvodne-zostavy.ts`, 6 zostáv s pevnými id) vkladá `db:napln-spravu` iba raz – ak k id
existuje akýkoľvek záznam v AuditLogu, nevloží ju znova.

**Panel zostavy v konfigurátore** (`components/modul/vyber/PanelZostavy.tsx`) skladá všetko z `@/lib/zostavy`:
`rozvinZostavu` (návrh riadkov nad cenníkom konfigurátora a výmerami zákazky – množstvo podľa pravidla, väzba,
alternatívy, „už v ponuke“, vynechané), `vymeryNavrhu` / `operacieVymer` (výmery doplnené v paneli),
`navrhSPoctom` (pole **Počet**: pevné a cenníkové množstvá × počet, riadky z výmery nie – `nasobiPocet`, `maPocet`,
`pocetZTextu` 1 – 999, `krokPoctu`; pri riadku `naJednu` → `textNasobku` „1 ks × 5 zostáv“, veta `textPoctu`),
`vybraneRiadky` / `vyberRiadok` / `zmenMnozstvo` (výber používateľa), `suhrnVyberu` (súčet a riadky počíta engine
`vypocitajModul`), `operacieZostavy` (jedna dávka: výmery, chýbajúce sekcie, `polozka.pridaj` – jedno Späť) a
`hlavnaSekcia` (po pridaní sa otvorí krok, kam pribudlo najviac položiek). Náhľady obrázkov v riadkoch podľa pravidla
tabuľky položiek (`maPlochuObrazka` – ak má obrázok aspoň jedna položka zostavy, miesto majú všetky riadky).

### Dodávatelia

| Funkcia | Vstup | Výstup | Kto | Čo robí |
|---|---|---|---|---|
| `zoznamDodavatelov(filter?)` | `{ stav?: 'aktivni' \| 'neaktivni' \| 'vsetci', hladat? }` | `{ dodavatelia: Dodavatel[] }` | A, R | Podľa názvu (slovenské poradie), s `pocetPoloziek` a `pocetAktivnychPoloziek`. |
| `detailDodavatela(id)` | id | `{ dodavatel: DetailDodavatela }` (+ `polozky` cenníka) | A, R | Detail so zoznamom položiek. |
| `zalozDodavatela(vstup)` | `VstupDodavatela`: `nazov` + voliteľne `ico` (6–8 číslic), `kontakt, email, telefon, web, poznamka`, `predvolenyRabat` (v %, `''` = žiadny) | `{ dodavatel }` | A | Názov je jedinečný bez ohľadu na veľkosť písmen (`konflikt`). `Dodavatel.predvolenyRabat` = podiel alebo null. |
| `upravDodavatela(id, zmeny, ocakavanaVerzia?)` | podmnožina polí | `{ dodavatel }` | A | Úprava údajov. |
| `nastavAktivnehoDodavatela(id, aktivny, ocakavanaVerzia?)` | `boolean`, verzia riadku | `{ dodavatel }` | A | Deaktivácia / aktivácia (so súbežnou kontrolou ako úprava). |
| `zmazDodavatela(id)` | id | `{}` | A | Zmaže iba dodávateľa bez položiek cenníka; inak `neplatne` („deaktivujte ho“). |

### Číselníky

| Funkcia | Vstup | Výstup | Kto | Čo robí |
|---|---|---|---|---|
| `zoznamMernychJednotiek({ ibaAktivne? })` | – | `{ jednotky: MernaJednotka[] }` (`znacka, nazov, poradie, aktivna, verziaRiadku, zmenene`) | A, R | Merné jednotky v poradí. |
| `zalozMernuJednotku({ znacka, nazov? })` | značka ≤ 20 znakov | `{ jednotky }` | A | Značka jedinečná bez ohľadu na veľkosť písmen; poradie na koniec. Značka sa potom nemení. |
| `upravMernuJednotku(znacka, { nazov?, aktivna? }, ocakavanaVerzia?)` | | `{ jednotky }` | A | Názov a deaktivácia. |
| `zmazMernuJednotku(znacka, ocakavanaVerzia?)` | | `{ jednotky }` | A | Iba MJ, ktorú nemá žiadna položka cenníka ani zákazky – inak `neplatne` („deaktivujte ju“). |
| `zoradMerneJednotky(znacky)` | `string[]` v novom poradí (neuvedené za nimi) | `{ jednotky }` | A | Poradie. |
| `zoznamSablonSekcii(modulKod?)` | kód modulu alebo nič (všetky) | `{ sablony: SablonaSekcie[] }` (`id, modulKod, nazov, poradie, aktivna, pocetPoloziek, …`) | A, R | Šablóna sekcií = kroky konfigurátora a sekcie novej zákazky. |
| `zalozSablonuSekcie({ modulKod, nazov })` | | `{ sablony }` (modulu) | A | Názov v module jedinečný bez ohľadu na veľkosť písmen; na koniec. |
| `upravSablonuSekcie(id, { nazov?, aktivna? }, ocakavanaVerzia?)` | | `{ sablony, premenovanePolozky }` | A | Premenovanie **premenuje aj sekciu položiek cenníka** modulu (inak by vypadli); neaktívna sa nedáva do nových zákaziek. |
| `zoradSablonySekcii(modulKod, ids)` | | `{ sablony }` | A | Poradie krokov. |
| `zmazSablonuSekcie(id, ocakavanaVerzia?)` | | `{ sablony }` (modulu) | A | Iba krok bez položiek cenníka; inak `neplatne`. Sekcie existujúcich zákaziek ostanú. |
| `zoznamSablonMiestnosti({ ibaAktivne? })` | | `{ miestnosti: SablonaMiestnosti[] }` (`id, kod, nazov, poradie, aktivna, …`) | A, R | Šablóna miestností (1.01 Chodba …). |
| `zalozSablonuMiestnosti({ kod, nazov? })`, `upravSablonuMiestnosti(id, { kod?, nazov?, aktivna? }, v?)`, `zoradSablonyMiestnosti(ids)` | | `{ miestnosti }` | A | Kód jedinečný bez ohľadu na veľkosť písmen. |
| `zmazSablonuMiestnosti(id, ocakavanaVerzia?)` | | `{ miestnosti }` | A | Iba miestnosť, ktorú nemá žiadna položka zákazky v údaji Miestnosť (kód sám alebo „kód názov“); inak `neplatne`. |

### Konfigurátory, texty ponuky, história

| Funkcia | Vstup | Výstup | Kto | Čo robí |
|---|---|---|---|---|
| `nastaveniaKonfiguratorov()` | – | `NastaveniaKonfiguratorov` = `{ predvolenaPrirazka, minimalnaPrirazka, moduly: NastavenieKonfiguratora[] }` (v poradí dlaždíc; `verziaRiadku: null` = ešte bez riadku) | A | 18 konfigurátorov: poradie, skrytie, zapnutý v novej zákazke, predvolená a minimálna prirážka (`null` = spoločná) s `efektivnaPrirazka` / `efektivnaMinimalnaPrirazka`, `popis` na dlaždici, `predvolenePoznamky`, `predvolenyTermin` (`Termin`), `predvolenePlatby` (`Platba[]`). |
| `detailKonfiguratora(kod)` | kód modulu | `{ detail: DetailKonfiguratora }` = `{ nastavenie, spolocne: { predvolenaPrirazka, minimalnaPrirazka }, cennik: { pocetPoloziek, bezCeny }, predchadzajuci, dalsi }` (susedia v poradí čísel 1 – 18, `{ kod, nazov, cislo }` alebo null) | A | Stránka `/sprava/konfiguratory/<kód>`. Neznámy kód → `neexistuje`. |
| `upravNastavenieKonfiguratora(kod, zmeny, ocakavanaVerzia?)` | `{ skryty?, predvoleneZapnuty?, predvolenaPrirazka?, minimalnaPrirazka?` (v %, `''` = spoločná)`, popis?` (≤ 160 znakov, medzery sa zlúčia)`, predvolenePoznamky?: string[]` (prázdne sa vynechajú, ≤ 50)`, predvolenyTermin?: { text, rezim?, od?, do? }` (predvolene dohodou)`, predvolenePlatby?: { podiel (v %), udalost }[]` (≤ 20, súčet 100 % alebo žiadne) `}` | `NastaveniaKonfiguratorov` | A | Úprava (chýbajúci riadok sa založí); AuditLog po poliach (`konfigurator.uprav`), rovnaké hodnoty sa nezapisujú. |
| `zoradKonfiguratory(kody)` | kódy modulov | `NastaveniaKonfiguratorov` | A | Poradie dlaždíc. Poradie modulov **v zákazke a ponuke** (1–18) sa nemení. |
| `zobrazenieKonfiguratorov()` | – | `{ konfiguratory: { kod, poradie, skryty, popis }[] }` | A, R, Č | Pre krok 1: poradie a skrytie dlaždíc (`popis` sa od Konceptu 3 nezobrazuje). |
| `cenyAPrirazky()` | – | `CenyAPrirazky` = `{ pravidla: PravidlaCien, konfiguratory` (18 v poradí čísel)`, dodavatelia` (aktívni s rabatom)`, datumyCien` (dátumy platnosti aktuálnych cien aktívnych položiek)`, bezCeny, dnes }` | A | Obrazovka Ceny a prirážky. `PravidlaCien` = `{ sadzbaDph, predvolenaPrirazka, minimalnaPrirazka, staraCenaMesiacov, verziaRiadku, zmenene }`. |
| `ulozPravidlaCien(vstup, ocakavanaVerzia)` | `{ sadzbaDph?, predvolenaPrirazka?, minimalnaPrirazka?` (v %, minimum `''` = bez kontroly)`, staraCenaMesiacov?` (1 – 120, `''` = vypnuté) `}`; verzia = `verziaRiadku` nastavení (spoločná s Firma a ponuka) | `{ pravidla }` | A | Spoločné pravidlá cien; AuditLog entita `nastavenia`, operácia `nastavenia.ceny`. |
| `textyPonuky()` | – | `{ texty: TextyPonuky }` = `{ uvod, zaver, platnostDni, verziaRiadku }` | A, R, Č | Texty ponuky (predvolene prázdne, platnosť 30 dní). |
| `ulozTextyPonuky(vstup, ocakavanaVerzia)` | `{ uvod, zaver, platnostDni }` (1–365); verzia = `verziaRiadku` nastavení (spoločná s `udajeNastaveni`) | `{ texty }` | A | Uloží texty (audit entita `nastavenia`); náhľad a PDF ich berú cez `nastaveniaPonuky()`. |
| `historiaZmien(filter?)` | `VstupFiltraHistorie`: `zakazkaId?, mimoZakaziek?` (iba zmeny Správy), `ktoId?, od?, do?` (dátumy, Europe/Bratislava, vrátane), `operacia?` (presne, alebo s bodkou na konci predpona: `'cennik.'`), `operacie?` (viac naraz, stačí jedna zhoda – napr. „Celý rozpočet“), `entita?`, `zdroj?`, `strana?, naStranu?` | `Strana<ZaznamHistorie>` | A | AuditLog najnovšie prvé: kto, kedy, zákazka (`{ id, nazov, cislo }`), číslo verzie, entita a jej **`nazovEntity`** (položka, sekcia „Názov · Konfigurátor“, výmera, položka cenníka, dodávateľ, miestnosť, zákazka, používateľ – zo servera, aj keď záznam medzitým zmizol, inak null), pole, stará → nová hodnota (JSON, čísla ako reťazce), operácia, dávka, AI návrh, Späť / Znova. |
| `filtreHistorie()` | – | `FiltreHistorie` = `{ operacie, entity, pouzivatelia, zakazky }` (zákazky s `cislo`) | A | Hodnoty pre výbery filtrov. |

Názvy polí v histórii pre UI: `nazovPola` a `hodnotaPola` v `lib/pohlady/zakazky.ts` (pre položky zákazky); polia
cenníka sa volajú ako v `PolozkaCennika` (`sekcia`, `udaje`, `cena` …); obrazovka ich prekladá v
`components/sprava/historia/popisy.ts` (aj predvolené poznámky, termín, splátky, prah starej ceny, rabat).

## Čisté funkcie (`@/lib/cennik`)

| Funkcia | Vstup → výstup | Čo robí |
|---|---|---|
| `aktualnaCena(ceny, datum?)` | `{ id, platnostOd, vytvorene }[]`, `YYYY-MM-DD` (predvolene dnes v Bratislave) → cena \| `null` | Posledná cena s `platnostOd ≤ dátum` (pri zhode neskôr zapísaná). |
| `dnesnyDatum(teraz?)` | → `YYYY-MM-DD` | Dnešok v Europe/Bratislava. |
| `rezimCeny(cena)` | `ZakladCeny \| null` → `'list' \| 'inherit' \| 'bezCeny'` | Cenníková cena → list, inak nákup → inherit. |
| `cenyPolozky(cena)` | → `{ rezim, nakupMj, cennikovaCena, rabat }` | Polia ceny pre položku zákazky. |
| `predajCennika(cena, prirazkaModulu)` | → `{ rezim, nakupMj, predajMj, prirazka }` | Predaj / MJ cez engine (`vypocitajPolozku`). |
| `cenaZmenenaOPercento(cena, percento)` | → `ZakladCeny \| null` | Nákup aj cenník × (1 + p/100). |
| `rovnakaCena(a, b)` | → `boolean` | „12.5“ = „12.50“, rabat null = 0. |
| `polozkaZCennika(p, { id, vymery? })` | `PolozkaCennikaZaklad` → `NovaPolozka` | Položka zákazky z cenníka (predmet, MJ, údaje bez miestnosti, dodávateľ, ceny a režim, `katalogPolozkaId`, množstvo predvolené alebo 1, väzba na výmeru pri zhodnej MJ). |
| `vazbaZCennika(p, vymery)` | → `Vymera \| null` | Výmera, na ktorú sa položka naviaže. |
| `udajeCennika(udaje)` | → údaje bez miestnosti a interných kľúčov | Údaje do cenníka. |
| `rovnakaMj(a, b)`, `znackaMj(mj)`, `jeMjVymery(mj)` | | Porovnanie MJ (m² = m2), značka do číselníka, plošná / dĺžková MJ (výber „z výmery“). |
| `rovnakaJednotkaVymery(mjPolozky, mjVymery)`, `jednotkaNovejVymery(mj)` | | Smie sa položka naviazať na výmeru (ako `rovnakaMj`, navyše m = bm); jednotka novej výmery pre položku (`'m2' \| 'm' \| 'bm'`). |
| `poctyFiltrov(polozky, filter)`, `klucSkupiny(modul, sekcia)` | `PolozkaFiltra[]`, `FilterPoctov` → `PoctyFiltrov` | Počty pri filtroch Cenníka (počíta ich `poctyCennikaDb`; čisté pre testy a prehliadač). |
| `zoskupDoSekcii(polozky, sablona)` | → `SkupinaCennika<T>[]` | Sekcie v poradí šablóny + mimo šablóny + nezaradené. |
| `klucSekcie(nazov)`, `sekciaZakazky(sekcie, nazov)`, `chybajuceSekcie(sablona, sekcie)`, `operacieChybajucichSekcii(rozpocet, sekcie, noveId)` | | Párovanie sekcií podľa názvu (bez ohľadu na veľkosť písmen), sekcia zákazky k sekcii cenníka, `sekcia.pridaj` pre chýbajúce sekcie šablóny. |
| `hladajVCenniku(polozky, dotaz)`, `zhodaHladania(p, dotaz)` | | Hľadanie (názov, kód, výrobca, kód produktu, materiál / popis, typ; bez diakritiky; všetky slová). |
| `parovanieModulu(polozky, cennikIds)` | → `{ podlaCennika: Record<katalogId, polozkaId[]>, mimoCennika: { polozkaId, dovod }[] }` | Ktoré položky modulu sú z cenníka (aj viackrát) a ktoré „mimo cenníka“. |
| `najdiVCenniku(polozka, cennik)` | → položka cenníka \| `null` | Návrh existujúcej položky pre „Aktualizovať cenník touto cenou“ (názov a MJ). |

## Zmeny mimo Správy, ktoré obrazovky ovplyvnia

- **Doménová položka** (`Polozka` v `lib/kalkulacia/typy.ts`) má pole `katalogPolozkaId: string | null`; operácie
  `polozka.pridaj` a `polozka.uprav` ho prenášajú, `novaPolozka(id)` ho dáva `null`. Na vstupe schém je pole
  nepovinné: v novej položke a v celom rozpočte vynechané = `null` (uložené AI návrhy a plány spred zavedenia cenníka
  prejdú), v `polozka.uprav` vynechané = bez zmeny. Výstup schémy (`Operacia`, `Polozka`) ho má vždy.
- **Nová prázdna zákazka** (`zalozZakazku(…, 'prazdna')`, sprievodca) dostane moduly zapnuté a s prirážkou podľa
  Správy → Konfigurátory a **sekcie zo šablóny** (konfigurátor nie je prázdny). Sprievodca: modul vypnutý v Správe
  ponúkne vypnutý, prirážka zo Správy má prednosť pred vzorom, chýbajúce sekcie šablóny sa doplnia pri použití plánu.
- `lib/data/sprava/*Db` funkcie sú pre server (napr. PDF ponuky: `nacitajTextyPonukyDb(tx)` z
  `lib/data/sprava/ponuka.ts`).

## Číslo zákazky, číslo ponuky a texty ponuky (migrácia 0007)

Od kola k10 (migrácia 0015) má každá firma vlastný rad: číslo zákazky `PREDPONA-RRRR-NNN` (`firma.predpona_cisla`,
prázdna = `RRRR-NNN`), počítadlo `cislovanie_zakazok(predpona, rok)`, rezervácie `zakazka_cislo_firmy` (zmena firmy
zákazky = číslo z radu novej firmy, návrat = to isté číslo; trigger `pridel_cislo` aj pri `UPDATE OF firma_id`).
`upravZakazku` vracia aj `cislo`, audit poľa `cislo`. Čisté funkcie predpony a tvaru čísla: `lib/firmy/cislovanie.ts`.

- **Číslo zákazky** `RRRR-NNN` (rok založenia v Europe/Bratislava + poradie v roku, aspoň 3 číslice, jedinečné) prideľuje
  trigger `pridel_cislo` pri každom vložení zákazky (prázdna, zo vzoru, import, sprievodca, seed) z počítadla
  `cislovanie_zakazok`; súbežné založenia dostanú rôzne čísla. Číslo sa nemení. Pribudlo v:
  `PrehladZakazky.cislo` (`lib/data/typy.ts` – `zoznamZakaziek`, `detailZakazky`), `KartaZakazky.cislo`
  (`lib/pohlady/zakazky.ts`), `AktivnyRozpocet.zakazka.cislo` (`lib/data/rozpocet.ts`),
  `HladanaZakazka.cislo?` (`lib/pohlady/evidencia.ts` – hľadanie v evidencii hľadá aj podľa čísla).
- **Číslo ponuky** = `<číslo zákazky>/<číslo verzie>` (`cisloPonukyZakazky` v `lib/klient/zostav.ts`). Rozpracovaná
  verzia ho má odvodené (náhľad, PDF, obrazovka Ponuka); `odosliVerziuDb` ho uloží do `verzia_rozpoctu.cislo_ponuky`
  (audit pole `cisloPonuky`), takže vydaná ponuka sa už neprečísluje. Verzia odoslaná pred zavedením čísel ho má
  odvodené (číslo zákazky sa nemení). `PrehladVerzie.cisloPonuky` je teraz vždy vyplnené (uložené, inak odvodené).
  Názov súboru PDF / XLSX berie číslo ponuky iba po odoslaní (`subor.cisloPonuky`), dovtedy názov zákazky.
- **Texty ponuky** z Nastavení: `HlavickaPonuky.platnostDni` (platnosť do = dátum + dni, predvolene 30),
  `PonukaPreKlienta.texty: { uvod, zaver }` (`TextyPonukyPreKlienta`; prázdne = nič sa nekreslí), `VstupPonuky.texty`,
  `nastaveniaPonuky()` v `lib/klient/server.ts` (aktuálna firma, texty, platnosť – rozpracovaná verzia, kontrola
  hlavičky). Odoslaná verzia sa kreslí zo snímky (ďalšia časť, migrácia 0009). PDF
  (`lib/export/pdf/sablona.ts`): úvod za titulom (pred Zhrnutím), záver za súčtami Zhrnutia (pri ponuke jedného modulu
  za modulom). Náhľad (`components/ponuka/NahladPonuky`) rovnako; obrazovka Ponuka dostane `texty` zo stránky.

## Snímka vydanej ponuky (migrácia 0009, vetva `k2-dotiahnutie`)

- **Dáta**: `verzia_rozpoctu.snimka_ponuky` (jsonb `SnimkaPonukyJson` v `lib/db/schema/rozpocet.ts` = `{ format: 1,
  firma: { nazov, adresa, ico, dic, icDph }, zakazka, klient, adresa, platnostDni, texty: { uvod, zaver } }`, prázdny
  text = nevyplnené) a `verzia_rozpoctu.snimka_logo_id` → `logo_ponuky(id)` (`on delete restrict`). `logo_ponuky` =
  `{ id: SHA-256 typu a dát (hex), typ, data (bytea), vytvorene }` – rovnaké logo sa uloží iba raz, riadok je nemenný
  (trigger `logo_ponuky_nemenne`). Kontroly: snímka iba pri uzamknutej verzii, logo iba so snímkou. Strážca verzie
  (`rozpocet_strazit_verziu`) po uzamknutí nedovolí zmeniť ani snímku, ani logo (RZ001).
- **Zápis**: `odosliVerziuDb` v tom istom `UPDATE` ako uzamknutie uloží snímku z `vytvorSnimkuPonukyDb(tx, zakazkaId)`
  (`lib/data/jadro/snimka-ponuky.ts`: aktuálne Nastavenia + názov zákazky + meno a adresa klienta, logo do
  `logo_ponuky`). Do AuditLogu snímka nejde (osobné údaje klienta, ako pri úprave klienta).
- **Čítanie**: `hlavickaPonukyVerzie({ verzia, zakazka })` v `lib/klient/server.ts` – uzamknutá verzia so snímkou
  (`snimkaZJson` – iba známe polia, neznámy formát = bez snímky) skladá hlavičku a texty zo snímky a loga
  (`logoPonukyDb`), inak z aktuálnych Nastavení a klienta. Používa ju `nacitajPodkladyPonuky` (aktívna verzia –
  náhľad, PDF, Pre klienta v konfigurátore, obrazovka Ponuka) aj `nacitajPodkladyVerzie` (PDF vydanej verzie).
  `PodkladyPonuky.zoSnimky` (obrazovka Ponuka: veta pod hlavičkou). Verzie odoslané pred migráciou snímku nemajú
  (`null`) a berú aktuálne údaje – nič sa nedopĺňa spätne. Číslo ponuky a dátum vystavenia ostávajú v stĺpcoch verzie
  (`cislo_ponuky`, `uzamknuta_kedy`), termín a splátky v moduloch verzie.

## Kompletné nastavenia (KONCEPT-2 §7.2, migrácia 0008)

- **Dáta**: `nastavenie_modulu` + `popis` (≤ 160), `minimalna_prirazka` (podiel, null = spoločná),
  `predvolene_poznamky` (jsonb pole textov), `predvoleny_termin` (jsonb ako `modul.termin`, Správa ukladá dohodou
  s textom), `predvolene_platby` (jsonb ako `modul.platby`); `dodavatel.predvoleny_rabat` (podiel 0 – 1, null =
  žiadny); `nastavenia.stara_cena_mesiacov` (1 – 120, null = vypnuté). Migrácia iba pridáva stĺpce s predvolenými
  hodnotami (existujúce dáta sa nemenia).
- **Naplnenie** (`db:napln-spravu`) doplní predvolené poznámky, termín (dohodou s textom vzoru, bez dátumov) a splátky
  každého konfigurátora z modulu vzorovej zákazky – iba pole s predvolenou hodnotou a bez záznamu v AuditLogu (ručne
  zmenené alebo vyprázdnené sa nedopĺňa). Výsledok `VysledokNaplnenia.predvoleneTexty = { moduly, poznamky, terminy,
  platby }`.
- **Nová zákazka** (`zalozPrazdnuZakazkuDb`, sprievodca): `SablonaNovejZakazky.moduly[kod].texty` = predvolené
  poznámky, termín a splátky zo Správy (`prazdnyRozpocet`); v pláne sprievodcu majú prednosť pred textami modulu vzoru
  (`SpravaPrePlan.texty`). Existujúce zákazky sa nemenia.
- **Minimálna prirážka v engine**: `MinimalnaPrirazka = Cislo | null | { spolocna, moduly }` (`lib/kalkulacia`);
  `vypocitajZakazku(r, { minimalnaPrirazka })` dá každému modulu `minimumModulu(m, kod)` – vlastné minimum
  konfigurátora, inak spoločné. `minimalnaPrirazkaDb` vracia čisté `Cislo | null`, kým žiadny konfigurátor nemá
  vlastné (zlaté súčty a upozornenia vzoru bez zmeny). Obchod na klientovi porovnáva minimum podľa hodnoty
  (`rovnakeMinimum`), takže obnovenie stránky obchod nezahodí. AI dostane to isté minimum (`lib/ai/poziadavka.ts`).
- **Rabat dodávateľa**: nová cena „Cenník a rabat“ v paneli položky predvyplní predvolený rabat dodávateľa položky
  (inak rabat platnej ceny); import: riadok s cenníkovou cenou bez rabatu (stĺpec chýba alebo je prázdny) dostane rabat
  dodávateľa riadku (stĺpec Dodávateľ, inak dodávateľ položky) – v náhľade `rabatDodavatela: { dodavatel, rabat }` pri
  novom aj zmenenom riadku.
- **Stará cena**: `hranicaStarejCeny(mesiacov, dnes?)` a `jeStaraCena(platnostOd, hranica)` v `@/lib/cennik`.
- **Obrazovky**: `/sprava/konfiguratory/<kód>` (Základ, Ceny, Kroky – zdieľaný `SekcieModulu`, Položky a ceny – vložený
  `ObrazovkaCennika` s `vlozeny`, filter v adrese bez `modul`, Predvolené texty), `/sprava/ceny`; Firma a ponuka má
  namiesto DPH a prirážok odkaz. Skratky v pohľade Konfigurátor (iba Admin, `DataVyberu.spravaCennika`):
  „Nastavenia konfigurátora“ v ⋯ v riadku záložiek skladania (`PonukaSkladania`; skratka „Upraviť v cenníku“ na karte zanikla v Koncepte 3); štítok „cena z D. M. RRRR“
  pri starej cene vidí Admin aj Rozpočtár.

## Kontrola celku (vetva `k2-kontrola`)

- **Návrat z Výmer**: `TRASY.vymeryZKonfiguratora(kod, { polozka?, mj? })` (`lib/moduly.ts`) = `/vymery?z=<kód>&polozka=…&mj=…`;
  stránka Výmery ukáže „Späť do konfigurátora NN …“ a s `mj` otvorí formulár novej výmery s jednotkou položky.
  Návrat ide cez `skocNaPolozku(kod, polozkaId, { vymery: true })` → `ZiadostKonfiguratora.polozka.vymery`: pohľad
  Konfigurátor otvorí krok, položku a výber „z výmery“ s focusom na prvej výmere (`data-rz="vymery-polozky"`).
- **Výmera s jednotkou**: `NovaVymera.mj?: JednotkaVymery` (`'m2' | 'm' | 'bm'`, `lib/pohlady/vymery.ts`); väzba
  m ↔ bm je povolená (`rovnakaJednotkaVymery`, aj upozornenie „MJ nesedí“ v detaile).
- **`DataVyberu.miestnosti?`**: aktívne miestnosti zo Správy pre pole Miestnosť v detaile položky (datalist), stránka
  modulu ich načíta `zoznamSablonMiestnosti({ ibaAktivne: true })`.
- **Evidencia**: `ZmenaZakazky.predmet?` (názov prvej zmenenej položky / sekcie / výmery) a `entit?` (koľko ich dávka
  zmenila) – „Pridané položky · „Dlažba“ a ďalšie (2)“ v Posledných zmenách.
- **Zrušené**: `ulozNastaveniaRozpoctov` (`lib/data/nastavenia.ts`) – nahradila ho `ulozPravidlaCien` (Ceny a
  prirážky); nikto ju už nevolal.
- **Paleta Ctrl K**: `lib/paleta.ts` má voľbu `novy` (bez „Nová zákazka“ pre rolu Len na čítanie); paleta sa kreslí
  do `body` a zvyšok stránky je počas nej `inert` (`components/shell/pozadie.ts`, rovnaké ako panel Správy).

## Obrázky položiek cenníka (migrácia 0011)

- **Dáta**: `obrazok_cennika` = `{ id: SHA-256 dát (hex), typ: image/jpeg | image/png | image/webp, data (bytea,
  STORAGE EXTERNAL), sirka, vyska (1 – 4 000), velkost (≤ 1 MB), vytvorene }` – riadok je nemenný (trigger
  `obrazok_cennika_nemenny`, RZ001); `katalog_polozka.obrazok_id` → `obrazok_cennika(id)` `ON DELETE restrict`.
  Rovnaký obrázok sa uloží raz; kópia položky ho zdieľa.
- **Trasa** `GET /api/cennik/obrazok/[id]` (Admin, Rozpočtár): 401 neprihlásený, 403 Čitateľ a dočasné heslo, 404
  neplatné aj neznáme id; `Content-Type` z uloženého typu, `X-Content-Type-Options: nosniff`, `Content-Disposition:
  inline`, vlastná CSP `default-src 'none'; sandbox`, `private, max-age=31536000, immutable` a ETag (obsah pod id sa
  nemení).
- **Upratovanie**: `db:uprac` (`lib/db/upratovanie.ts`) maže obrázky, ktoré nemá žiadna položka (po výmene,
  odstránení obrázka alebo zmazaní položky); nahratie drží riadok zámkom `for share`, upratovanie preskočí zamknuté
  (`skip locked`) – súbeh nezmaže práve nahratý obrázok.
- **Obrazovky**: `components/ui/Obrazok.tsx` (`NahladObrazka` – vpísaný na bielej ploche aj v tmavom režime, `alt=""`,
  názov je vedľa; `VacsiNahlad` – modálny `<dialog>` so spoločnou obsluhou Esc; bez obrázka nič – riadok tabuľky
  položiek má prázdne miesto rovnakej šírky, bez sivej plochy), časť Obrázok v paneli
  položky (`components/sprava/cennik/ObrazokPolozky.tsx` – výber súboru, pretiahnutie, Ctrl V), 40 px náhľad v zozname
  cenníka, riadky tabuľky položiek v skladaní a riadky panela zostavy (`NahladRiadku` v
  `components/modul/vyber/TabulkaPoloziek.tsx` – 40 px, klik = väčší náhľad; karty konfigurátora zanikli v kole k5)
  a návrhy „Vlastná položka“ (40 px, bez zväčšenia – návrh je celý tlačidlo). Klient (náhľad, PDF, XLSX) obrázky nedostane –
  objekt pre klienta ich nemá.

## Kolo k3 – spoločné prvky a súhra (vetva `k3-celok`)

- **Potvrdenia**: `components/ui/Potvrdenie.tsx` – modálny `alertdialog` (`aria-modal`, názov a popis, pasca focusu,
  Esc = zrušiť iba potvrdenie, nie panel pod ním, návrat focusu na prvok, ktorý ho otvoril, inak na `navrat`). Používajú
  ho všetky potvrdenia vrátane Správy zostáv (zmazanie; zatvorenie panela s neuloženými zmenami – „Uložiť a zavrieť“,
  „Zahodiť zmeny“, „Pokračovať v úprave“; s neuloženými zmenami sa panel nezavrie ani druhým Esc či krížikom).
  (Voľba `lepenaPata` panela `PanelSpravy` už v kóde nie je.)
- **Polia**: `components/ui/PoleDatumu.tsx` (D. M. RRRR v každom jazyku prehliadača, kalendár cez `showPicker()`,
  hodnota `RRRR-MM-DD`, min / max s hláškou) a `components/ui/VyberSuboru.tsx` („Vybrať súbor“, názov alebo „Nie je
  vybraný žiadny súbor“, pretiahnutie). Natívne `type="date"` ani text výberu súboru nikde viditeľné nie sú (obrázok
  položky má vlastné tlačidlo a skrytý vstup). História zmien skladá druhú zmenu filtra (Od → Do) z naposledy
  požadovaných filtrov, nie z adresy pred prvou navigáciou.
- **Obnova pri návrate na kartu**: `DataVyberuProvider` (`useObnovaPriNavrate`) obnoví cenník modulu
  (`cennikModulu`) aj zostavy s bežnými výmerami (`zostavyKonfiguratora(kod, { ibaAktivne: true })`) – najviac raz za
  sekundu, iba pri skutočnej zmene (porovnanie JSON); nové dáta stránky ich nahradia. Otvorený panel zostavy drží
  zostavu, s ktorou sa otvoril (dnes `components/modul/Skladanie.tsx`), takže sa neprekreslí, nezavrie a voľby ostanú.
- **Esc v konfigurátore** (`lib/klavesnica/esc.ts`): paleta → väčší náhľad obrázka → panel konfigurátora (zostava,
  uloženie výberu) → asistent → detail riadku (aj výber výmery pod riadkom v skladaní) → modul. Rozpísané pole (pole
  množstva, Počet s neplatným textom) Esc spotrebuje samo.
- **Súhrn konfigurátora** (`useVyskaNadAsistentom` v `SuhrnKonfiguratora.tsx`) – zanikol s plávajúcim tlačidlom
  asistenta v Koncepte 3; súbor už v kóde nie je.

## Dotiahnutie (vetva `k2-dotiahnutie`)

- **Nová zákazka**: `TRASY.novaZakazka = '/zakazky?nova=1'` – navigácia, paleta a návrat zo sprievodcu otvoria formulár
  na Prehľade zákaziek (`ZdrojZakazky` má štvrtý zdroj `'sprievodca'` = odkaz na `/novy`).
- **Cenník v otvorenom konfigurátore**: `DataVyberuProvider` pri návrate na kartu (`visibilitychange` / `focus`, najviac
  raz za sekundu) zavolá `cennikModulu(kod)`; zmenený cenník nahradí ten zo stránky (porovnanie JSON), nezmenený nič
  neprekreslí. Nové dáta stránky (router) obnovený cenník zahodia.
- **Formulár položky cenníka**: `FormularPolozky.popis` (do `polozkaCennikaSchema.popis` / zmeny `popis`).

## Kolo k4 – Koncept 3 (vetvy `k4-*`, celok `k4`)

- **Obrazovky Správy:** menu v troch skupinách (`SKUPINY_SPRAVY`, `skupinySpravy(rola)` v `lib/pohlady/sprava.ts`),
  úvod `/sprava` presmeruje na prvú obrazovku roly; hlavička `components/sprava/HlavickaSpravy.tsx`, časti a prvky
  `components/sprava/prvky.tsx`, panel `components/sprava/dodavatelia/PanelSpravy.tsx` (Dialog `vzhlad="panel"`),
  záložky `components/ui/Zalozky.tsx`. Polia sú priamo `Pole` / `TextovePole` (`components/ui/Pole.tsx`), rozbaľovač
  `components/ui/Rozbalenie.tsx`, focus na prvé chybné pole `components/ui/useFocusNaChybu.ts`.
- **Nastavenie konfigurátora:** `/sprava/konfiguratory/<kód>?zalozka=polozky|zostavy|kroky|prirazka|texty`; odkazy
  na susedné konfigurátory s číslom a názvom v riadku s „‹ Konfigurátory“.
- **`predvoleneZapnuty` = „Predvybraný v novej zákazke“** (migrácia 0012): predvolene `false`, chýbajúci riadok
  `false` (`sablonaNovejZakazkyDb` dopĺňa všetkých 18 modulov), `naplnSpravu` vkladá `false`; existujúce riadky
  migrácia jednorazovo prepla na `false`. Nová prázdna zákazka má zapnuté iba predvybrané moduly; zákazka zo vzoru,
  z Excelu a zo sprievodcu podľa obsahu (`spravaPrePlan` predvýber neberie). V zozname konfigurátorov výnimka
  „predvybraný v novej zákazke“. `BEZ_SABLONY` (testy, evaluácie) ostáva „všetko zapnuté“.
- **Bežné výmery** (`bezneVymeryDb`) nesú `vyraz` odvodených výmer vzoru; krok 2 z nich robí polia iba pre zadané
  a odvodené pridá sám (`navrhBeznejVymery` v `lib/pohlady/vymery.ts`).
- **Zmazané:** server action `nahladModuluPreKlienta` (`lib/klient/akcie.ts`) – náhľad pre klienta je iba v Ponuke
  (`nahladPonuky` v `lib/pohlady/nahlad-ponuky.ts`).

## Kolo k5 – Vzhľad B (vetva `k5`, 14. 11. 2026)

Server actions, typy a dátová vrstva Správy sa nemenili (`lib/sprava`, `lib/data`, `lib/cennik`, `lib/zostavy`); mení
sa iba rozhranie (`docs/VZHLAD-B.md` §4.7 a §6).

- **Menu Správy je v bočnom paneli aplikácie:** `skupinySpravy(rola)` (`lib/pohlady/sprava.ts`) zostaví
  `app/(rozpocet)/layout.tsx` a pošle ho ako `sprava` do `components/ram/BocnyPanel.tsx` a `HornaListaMobil.tsx`
  (pod 1 024 px v zásuvke). Obrazovky Správy sú pod položkou „Správa“ iba na trasách `/sprava/…`, aktívna má
  `aria-current="page"` (`klucZCesty`). `app/(rozpocet)/sprava/layout.tsx` je iba obal `Stranka` – vlastné menu
  Správa nemá. Kontext prvého riadku „Správa · <skupina>“ dáva `kontextTrasy` (`components/ram/kroky.ts`).
- **`components/sprava/HlavickaSpravy.tsx`** = `HlavickaRamu` (prvý riadok s kontextom a Hľadať, nadpis 30 px / 800,
  veta, tichý riadok `pod`, akcie vpravo).
- **`components/sprava/prvky.tsx`:** `TABULKA`, `BoxTabulky` a `Zaskrtnutie` sú tenké obaly `components/ui/Tabulka`
  a `components/ui/Zaskrtnutie` s doterajším API; `CastSpravy` (nadpis časti 18 px / 800 a veta nad boxom),
  `FormularSpravy` + `PataFormulara` (pätka boxu – Uložiť, „Neuložené zmeny“, riadok stavu), `PrazdnySpravy`
  (tichý box).
- **`components/nastavenia/spolocne.tsx`** (Firma a ponuka, AI, nastavenie konfigurátora, Môj účet, sprievodca):
  `BoxCasti`, `TeloBoxu`, `STLPCE_NASTAVENI` (od 1 280 px úzky stĺpec 340 px vpravo), `SIRKA_FORMULARA`,
  `RiadokUdaja`, `Upozornenie`; pätka formulára v boxe je `components/ui/PataFormulara` (Uložiť je hlavné tlačidlo
  iba pri neuložených zmenách). Tabuľka s ⋯ nepotrebuje osobitnú triedu – `PonukaAkcii` je `position: fixed`, box ju
  neoreže.
- **Položky a ceny** (`components/sprava/cennik/ObrazovkaCennika.tsx`, `ZoznamCennika.tsx`, `HromadneAkcie.tsx`): jedna
  tabuľka v boxe s riadkami skupín, rozsah a stránkovanie v pätke boxu, klik kamkoľvek do riadku otvorí panel,
  hromadné činy v lepkavom páse dole; hlavné tlačidlo „Pridať položku“.
- **Jednotky a miestnosti** (`components/sprava/ciselniky/Ciselniky.tsx`): záložky Merné jednotky · Miestnosti
  (`components/ui/Zalozky`, ručná aktivácia), vybraná v adrese `?zalozka=miestnosti` (bez parametra Merné jednotky).
- **Zoznam konfigurátorov** (`components/sprava/konfiguratory/SpravaKonfiguratorov.tsx`): tabuľka, celý riadok
  otvorí nastavenie, ⋯ skočí na záložku (`adresaZalozky` v `components/sprava/konfiguratory/zalozky.ts`).

## Kolo k7 – dynamický konfigurátor (vetva `k7`, 15. 11. 2026)

Záväzný návrh je `docs/KONFIGURATOR-DYNAMICKY.md` (§7 Správa). Nové akcie sú v nových súboroch, `lib/sprava/akcie.ts`
sa nemenil.

- **Dlaždice a voľby** (`lib/sprava/akcie-definicie.ts` → `lib/data/sprava/definicie.ts`, iba Admin – `zapisSpravy`,
  `citanieAdmina`):
  - `nacitajDefiniciuSpravy(kod)` – definícia, revízia, počet zákaziek na revízii, položky a ceny cenníka definície,
    MJ, sekcie;
  - `ulozDefiniciu(kod, dokument, ocakavanaVerzia?)` – zod + `overDefiniciu` (klient aj server), na serveri existencia
    položiek cenníka a MJ; zamykanie `nastavenie_modulu.verzia_riadku`; **copy-on-write**: revíziu, ktorú používa
    zákazka, nemení – vznikne `revizia + 1` a ukazovateľ sa presunie; audit po častiach definície;
  - `polozkyPreDefiniciu(kod, ids)` – názvy a ceny vybraných položiek cenníka (výber položky pri voľbe);
  - `ulozVolbuDoSpravy(vstup)` (`lib/konfigurator/dynamicky/ulozenie.ts`: `cena` | `volba` | `dlazdica`) – v jednej
    transakcii cena do cenníka (`zdroj: 'zakazka'`), pri voľbe bez položky nová položka cenníka, voľba alebo práca do
    aktívnej definície; zákazka sa nemení. Rozhranie: `components/sprava/konfiguratory/definicia/UlozitDoSpravy.tsx`
    (slot `ulozitDoSpravy` dynamického konfigurátora, zapojený v `components/modul/KonfiguratorModulu.tsx`).
  - Čisté úpravy definície pre editor: `lib/sprava/definicia/upravy.ts` (aj `prepniSkrytie` – voliteľné
    `Dlazdica.skryta`: nová zákazka skrytú dlaždicu neponúkne, zákazka so zapnutou si ju nechá), náhľady cez engine
    `nahlad.ts`, ľudské hlášky overenia `chyby.ts`, šablóna názvu `sablona.ts`, podmienky `podmienky.ts`.
- **Šablóna miestností a výpočet plôch** (`lib/sprava/akcie-miestnosti.ts` → `lib/data/sprava/ciselniky.ts`,
  `vypocet-miestnosti.ts`): `sablonaMiestnostiSpravy`, `zalozMiestnostSablony`, `upravMiestnostSablony` (rozmery,
  dvere, okná, značky, „v novej zákazke“), `vypocetMiestnosti` / `ulozVypocetMiestnosti` (Admin zapisuje, Rozpočtár
  číta), `sablonaMiestnostiZakazky` (čipy kroku 2 – aktívne šablóny s názvom).
- **História zmien** opisuje aj časti definície („Dlaždica – parametre a voľby“), voľby a miestnosti zákazky
  (`lib/data/sprava/historia.ts`, `components/sprava/historia/popisy.ts`).

## Kolo k9 – viac firiem, ktoré vystavujú ponuku, a overenie IČ DPH vo VIES (vetva `k9`, 24. 11. 2026)

Migrácia **0014** (`0014_firmy_a_vies.sql`): tabuľka `firma` (údaje, logo, texty a platnosť ponuky, `vies`, `aktivna`,
`predvolena` – najviac jedna a vždy aktívna, `poradie`), `zakazka.firma_id` (NOT NULL, DEFAULT
`predvolena_firma_id()`, FK restrict), dodávateľ `dic` / `ic_dph` / `adresa` / `vies`, klient zákazky `ico` / `dic` /
`ic_dph` / `vies`. `nastavenia.firma_*` a `ponuka_*` sú zastarané (aplikácia ich nepoužíva, zmazať v ďalšom kole).

- **Firmy** (`lib/data/firmy.ts` → `lib/data/sprava/firmy.ts`, typy a zod `lib/firmy/vstupy.ts`): iba Admin
  (`akciaAdmina`) – `zoznamFiriem`, `detailFirmy`, `zalozFirmu(vstup)` (od kola k10 prázdne texty a platnosť 30 dní;
  `vstup.predponaCisla` / `platitelDph` voliteľné), `ulozUdajeFirmy(id, vstup s vies, platitelDph, predponaCisla,
  verzia)` (obsadená predpona = chyba s `pole: 'predponaCisla'`), `cislovanieFiriem()` (rok, počítadlá a predpony
  firiem pre formuláre – `lib/firmy/cislovanie.ts`), `ulozTextyPonukyFirmy`,
  `nahrajLogoFirmy(FormData: id, verzia, logo)`, `odstranLogoFirmy`, `vytvorKopiuFirmy` (údaje, logo, texty, vies),
  `nastavPredvolenuFirmu` (iba aktívna; vráti všetky), `nastavAktivnuFirmu` (predvolenú nie), `zmazFirmu` (nie
  predvolenú, poslednú ani použitú v zákazke). Každý prihlásený: `firmyNaVyber()` → `{ id, nazov, aktivna, predvolena,
  platitelDph }`.
  Súbežná úprava cez verziu riadku firmy, AuditLog entita `firma` (operácie `firma.*`, migrácia `firma.migracia`).
  Nahradili akcie `ulozUdajeFirmy` / `nahrajLogoFirmy` / `odstranLogoFirmy` v `lib/data/nastavenia.ts` a
  `textyPonuky` / `ulozTextyPonuky` v `lib/sprava/akcie.ts` (zmazané) – `NastaveniaAplikacie` už údaje firmy nemá.
- **Obrazovka** `/sprava/firma` (kľúč obrazovky ostal `firma`): jedna firma = rovno jej úprava, viac firiem = zoznam;
  `/sprava/firma/<id>` = úprava firmy (pri jedinej firme presmeruje na `/sprava/firma`); `?nova=` / `?odstranena=`
  = tichá hláška po pridaní / kópii / odstránení. Komponenty `components/sprava/firmy/*` (ZoznamFiriem, UpravaFirmy,
  UdajeFirmy, TextyPonuky, StavFirmy, NovaFirma). Odkaz na firmu zákazky: `adresaFirmyVSprave(id)` v
  `lib/pohlady/sprava.ts`.
- **Ukážkové PDF firmy:** `GET /api/export/pdf?firma=<id>` – iba Admin (inak 403, neznáma firma 404, spolu s `verzia`
  400): aktívna zákazka ako rozpracovaná s touto firmou (`nacitajPodkladyPonuky({ firmaId })`).
- **Zákazka:** `zalozZakazku({ …, firmaId? })`, Excel `FormData.firmaId`, `upravZakazku(id, { firmaId?, klient: { …,
  ico, dic, icDph, vies } })` → `{ verziaRiadku, firmaId }` (neaktívnu firmu nechá iba zákazke, ktorá ju má; audit
  `firmaId` ako `{ id, nazov }`, pri klientovi iba názvy polí). `PrehladZakazky.firma` a `klient.ico/dic/icDph/vies`.
  Výber firmy ukazovať iba pri `ukazatVyberFirmy(firmy, aktualnaId)` (≥ 2 aktívne alebo zákazka s neaktívnou),
  ponúkať `firmyVoVybere(firmy, aktualnaId)`.
- **Ponuka:** hlavička z firmy zákazky (`firmaPonuky(firmaId)`, `firmaAOdberatelZakazky(zakazkaId)` v
  `lib/klient/server.ts`), `HlavickaPonuky.odberatel` (IČO / DIČ / IČ DPH klienta – prázdne sa nevypíšu, bez
  zástupného textu); snímka odoslanej verzie má doplnkové pole `odberatel` (formát ostáva 1).
- **VIES** (`lib/vies/`): `overIcDph(icDph)` (`'use server'`, Admin a Rozpočtár, najviac 10 overení za minútu na
  používateľa v `obmedzenie_pokusov` s kľúčom `vies|<id>`; `VIES_MAX_OVERENI` ho zvýši iba s mockom) →
  `{ vysledok: { stav: 'platne' | 'neplatne', icDph, kedy, nazov, adresa } | { stav: 'nedostupne' | 'zly-tvar' |
  'limit', sprava } }`. Výsledok sa ukladá so záznamom (`vies` vo vstupe firmy, dodávateľa a klienta – zod
  `viesSchema`); uloží sa iba k rovnakému IČ DPH a zmena IČ DPH ho zruší (`viesPreIcDph`). Polia `icoSchema`,
  `dicSchema`, `icDphSchema` (`lib/vies/vstupy.ts`; 10 číslic = SK, GR → EL). Prvky `components/vies/PoleIcDph`
  (pole + „Overiť vo VIES“ + riadok výsledku + „Použiť názov a adresu“) a `components/vies/StavVies` (stav na čítanie).
  Mock pre testy `VIES_MOCK_SUBOR` (`e2e/vies-mock.json`), Vitest vstrekuje `fetch`.

## Kolo k10 – platiteľ DPH a vlastné číslovanie každej firmy (vetva `k10`, 25. 11. 2026)

Migrácia **0015** (`0015_firmy_dph_a_cislovanie.sql`): `firma.platitel_dph` (predvolene áno), `firma.predpona_cisla`
(0 – 6 znakov `A–Z0–9`, jedinečná aj prázdna), `cislovanie_zakazok.predpona` (PK `predpona, rok`), tabuľka
`zakazka_cislo_firmy` a trigger `pridel_cislo` aj pri zmene firmy (pozri „Číslo zákazky…“ vyššie).

- **Engine:** `vypocitajZakazku(rozpocet, { minimalnaPrirazka, platitelDph })` – neplatiteľ: sadzba 0, prenesenie sa
  neuplatní; `VysledokZakazky.platitelDph` a `prenesenieDanovejPovinnosti` (uplatnené). Obchod: `vytvorObchod(…,
  { platitelDph })` a `obchod.nastavPlatitelaDph(p)` (bez nového obchodu, história ostane); rám ho dáva z
  `AktivnyRozpocet.platitelDph` (rozpracovaná verzia = živá firma zákazky, odoslaná = `snimka_ponuky.platitelDph`,
  bez údaja = platiteľ; `platitelDphVerzie` v `lib/data/jadro/snimka-ponuky.ts`).
- **Pohľady:** `SumyShellu`, `SumyZakazky`, `SuctyPonuky` a `PonukaPreKlienta` / `ModulPreKlienta` majú `platitelDph`;
  `SuctyPreKlienta` (`components/modul/ClientPreview.tsx`) kreslí trojicu alebo jednu sumu „Spolu“ s vetou
  `VETA_NEPLATITELA`; `vetaNeplatitela(nazov)` pri súčtoch Ponuky (`lib/pohlady/ponuka.ts`). Hlavička neplatiteľa bez
  IČ DPH nemá zástupný text (`zostavHlavicku({ platitelDph })`), `chybajuceUdajeFirmy({ …, platitelDph })` IČ DPH
  nevyžaduje. Interný XLSX neplatiteľa: „CELKOVÁ SUMA“ bez riadkov DPH a sadzby (importér ho načíta).
- **AI:** `KontextPoziadavky.platitelDph`, `KontextBehu.platitelDph`, `textKontextu(r, modul, platitelDph)`;
  neplatiteľ = `VETA_NEPLATITELA_PRE_MODEL` v kontexte zákazky aj v kontexte textov pre klienta.
- **Správa:** prepínač Platiteľ DPH a pole Predpona čísla ponuky (`PolePredpony`) v Údajoch firmy, Nová firma
  s návrhom predpony (`navrhPredpony`); `Prepinac` má voliteľný `popis` (`aria-describedby`).

## Kolo k10 – Agent: skripty firmy, zvyklosti, úlohy (vetva `k10-agent`, 25. 11. 2026, migrácia 0016)

Návrh, poradie príkazu a odchýlky: `docs/AGENT.md` (§2 dáta, §3 kroky, §6 rozhrania, §9 stav po stavbe). Migrácia
**0016** (`0016_agent.sql`, schéma `lib/db/schema/agent.ts`) pridáva iba nové tabuľky:

| Tabuľka | Polia (stručne) |
|---|---|
| `agent_skript` | `nazov` (≤ 120, jedinečný `lower(nazov)`), `popis` (≤ 300), `frazy text[]` (≤ 10), `kroky jsonb` (pole, `krokySkriptuSchema` v `lib/agent/kroky.ts`), `format`, `aktivny`, `povod` (`rucne` / `zakazka` / `ai` / `zvyklost`), `vytvoril_id`, verzia riadku |
| `agent_uloha` | `kedy`, `kto_id`, `obrazovka`, `druh` (`skript` / `pravidlo` / `ai`), `vysledok` (`hotovo` / `navrh` / `prijaty` / `zamietnuty` / `nic` / `chyba`), `skript_id`, `zakazka_id`, `ai_navrh_id` (set null), `text` (≤ 2000), `kluc` (≤ 300), `obsah jsonb` |
| `agent_navrh` | `druh` (`skript` / `zvycajne` / `prirazka` / `texty` / `prikaz`), `odtlacok` (jedinečný), `stav` (`caka` / `prijaty` / `zamietnuty` / `neplatny`), `modul_kod`, `obsah`, `dokaz`, `prepocitane`, `rozhodol_id`, `rozhodnute`, `vysledok_id` |
| `agent_pravidlo` | `modul_kod`, `ak_katalog_polozka_id` a `pridat_katalog_polozka_id` (cascade, jedinečná dvojica), `pravidlo jsonb` (`PravidloMnozstva`), `pocet`, `z`, `aktivne`, `navrh_id`, verzia riadku |

**Server actions** (`Odpoved<…>`; A = Admin, R = Rozpočtár, Č = Čitateľ) – `lib/agent/akcie.ts`:

| Funkcia | Výstup (`ok: true`) | Kto | Čo robí |
|---|---|---|---|
| `stavAgenta()` | `{ stav: StavAgenta }` | A, R, Č | `rola`, `spusta`, `skripty: SkriptPanela[]` (`{ id, nazov, popis, frazy, moduly, pouzity }`, iba aktívne s platnými krokmi, najpoužívanejšie prvé; Č prázdne), `navrhyZvyklosti` (iba A), `sablonyMiestnosti`, `cisloZakazky` (naposledy zmenená nearchivovaná zákazka okrem vzorovej). Volá ho aj `/zakazky` (skripty pre „Začať skriptom“) |
| `spustiSkriptAkcia(skriptId, { obrazovka, text? })` | `{ nazov, operacie, vety, ulohaId }` | A, R | nad uloženým stavom aktívnej zákazky; bez zákazky `neexistuje`, odoslaná / staršia verzia `zamknute`, neplatné kroky `neplatne`; zapíše úlohu `skript` / `hotovo` |
| `zapisUlohu(vstup)` | `{ ulohaId }` | A, R, Č | `{ obrazovka, druh, vysledok, text?, skriptId?, aiNavrhId?, vZakazke?, obsah? }` – zákazku vezme server z aktívnej |
| `oznacUlohu(id, vysledok, { kroky }?)` | – | A, R, Č | `prijaty` / `zamietnuty` / `chyba` / `hotovo` iba vlastnej úlohy; platné `kroky` sa zlúčia do `obsah` |
| `navrhSkriptuZoZakazky()` | `{ navrh: { kroky, nezahrnute }, nazov }` | A, R | prehľad „Uložiť zákazku ako skript“ nad aktívnou zákazkou, nič neukladá |
| `ulozSkript(vstup, povod)` | `{ skript: { id, nazov } }` | `rucne`: A; `zakazka`, `ai`: A, R | `VstupSkriptu` = `{ nazov, popis?, frazy?, kroky }`; rovnaký názov → `neplatne` s `pole: 'nazov'` |
| `zalozZakazkuSoSkriptom(vstup, skriptId)` | `{ zakazkaId, verziaId, nazovSkriptu, vety, inverzne }` | A, R | `VstupNovejZakazky` ako `zalozZakazku`; prázdna zákazka a dávka skriptu (zdroj `rucne`) v jednej transakcii, zákazka sa aktivuje; chyba skriptu zruší aj založenie; `inverzne` → „Vrátiť“ na kroku 1 (`odlozVratenie`) |
| `hladajZakazky(text)` | `{ zakazky: { id, cislo, nazov }[] }` | A, R, Č | „otvor …“: celé číslo má prednosť, potom jeho koniec, inak všetky slová názvu; nearchivované aj vzorová, najviac 6 |
| `pravidlaZvycajne(modulKod)` | `{ pravidla: PravidloZvycajne[] }` | A, R, Č | aktívne pravidlá konfigurátora s názvami položiek (B aktívna v cenníku) |
| `zoznamSkriptov()` · `detailSkriptu(id)` | `{ skripty: Skript[] }` · `{ skript }` | A | `Skript` = `{ id, nazov, popis, frazy, kroky \| null, aktivny, povod, pouzity, naposledy, verziaRiadku, zmenene }` (`kroky: null` = neplatný dokument) |
| `upravSkript(id, zmeny, ocakavanaVerzia?)` | `{ skript }` | A | `zmeny` = podmnožina `nazov`, `popis`, `frazy`, `kroky`, `aktivny`; súbežná zmena → `konflikt` |
| `zmazSkript(id, ocakavanaVerzia?)` | – | A | úlohy si nechajú záznam bez odkazu |
| `duplikujSkript(id)` | `{ skript }` | A | „… (kópia)“, „… (kópia 2)“ – rovnaké kroky, aktivita a pôvod, bez fráz |

`lib/agent/akcie-zvyklosti.ts` – iba A (inak „Nemáte oprávnenie. Agenta v Správe spravuje iba administrátor.“):

| Funkcia | Výstup (`ok: true`) | Čo robí |
|---|---|---|
| `zvyklosti()` | `{ stav: StavZvyklosti }` | čakajúce návrhy (`NavrhVSprave` s `veta` a `textDokazu`), prijaté pravidlá (aj vypnuté), `pocetPonuk`, `vetaMalaPonuk`, `prepocitane`, položky a bežné výmery pre texty |
| `prepocitajZvyklosti()` | `{ stav, prepocet: { nove, obnovene, neplatne, pocetPonuk } }` | rozbor odoslaných ponúk bez AI (zámok proti súbežnému prepočtu) |
| `prijmiNavrh(id, upraveny?)` | `{ vysledok, stav }` | `vysledok` = `{ druh: 'skript', skriptId, nazov }` \| `{ druh: 'pravidlo', pravidloId }` \| `{ druh: 'konfigurator', modul }`; `upraveny` (`VstupSkriptu`) iba pri skripte a príkaze; rozhodnutý návrh → `konflikt` |
| `zamietniNavrh(id)` · `vratRozhodnutie(id)` | `{ stav }` | zamietnutie; „Vrátiť“ po rozhodnutí (prijatý a medzitým upravený skript → `konflikt`) |
| `nastavPravidlo(id, aktivne, ocakavanaVerzia?)` | `{ stav }` | prepínač pravidla „zvyčajne aj“ |
| `pocetNavrhovZvyklosti()` | `{ pocet }` | štítok záložky Zvyklosti |
| `podkladyEditoraSkriptov(kroky[][])` | `{ podklady: PodkladyEditora }` | konfigurátory (`dynamicky`, rýchle štarty, názvy dlaždíc), bežné výmery, položky z krokov (`{ nazov, mj, aktivna, modulKod }`) |
| `navrhNaUpravu(id)` | `{ navrh }` | predvyplnený koncept „Upraviť a prijať“; návrh, ktorý už nečaká → `neexistuje` |
| `statistikaAgenta()` | `{ statistika: { bezAi, sAi, skripty, pravidla } }` | úlohy od začiatku mesiaca (Europe/Bratislava); nerozpoznané príkazy bez AI sa nerátajú |

Panel kroku editora načítava cenník a zostavy konfigurátora doterajšími `cennikModulu` a `zostavyKonfiguratora`.
Prepočet zvyklostí po odoslaní verzie: `odosliVerziu` (`lib/data/verzie.ts`) ho spustí cez `after()` mimo transakcie
odoslania (`prepocitajZvyklostiPoOdoslani`, chyba sa iba zaloguje).

**Adresy:** obrazovka Správy kľúč `agent` (`/sprava/agent`, iba A, skupina Firma) so záložkami `?zalozka=skripty`
(predvolená, bez parametra) · `zvyklosti` · `ai` (`ZALOZKY_AGENTA`, `trasaZalozkyAgenta`, `zalozkaAgentaZAdresy`
v `lib/pohlady/sprava.ts`); server načíta iba údaje vybranej záložky. Detail skriptu `/sprava/agent/<id>` (neznámy →
404), nový skript `/sprava/agent/novy`, „Upraviť a prijať“ `/sprava/agent/novy?navrh=<id>` (`trasaSkriptu`); `?hlaska=`
= tichá hláška po návrate. `/sprava/ai` a `/nastavenia/ai` trvalo presmerujú na `/sprava/agent?zalozka=ai`
(`STARE_ADRESY_SPRAVY`). Paleta Ctrl K má obrazovku Agent aj jej tri záložky. Nová zákazka z panela agenta:
`/zakazky?nova=1&skript=<id>` a `&nazov=<názov>`; sprievodca s popisom `/novy?popis=<text>`.

**`POST /api/ai/agent`** (`app/api/ai/agent/route.ts`, `vykonajPrikazAgenta` v `lib/ai/agent.ts`): telo
`{ "obrazovka": "vymery", "text": "…" }` (iný než JSON → 422), stream NDJSON ako `/api/ai/prikaz`; vyžaduje aktívnu
zákazku, právo upravovať a neuzamknutú verziu. Výsledok `VysledokPrikazu`: návrh za celú zákazku (`navrh.modul =
null`, uložený ako AI návrh), odpoveď bez zmeny, nerozpoznaný príkaz alebo stav bez AI. Účel `agent` v
`lib/ai/konfiguracia.ts` (ako `poradca`), mock scenáre v `e2e/ai-mock.json`, prípady evaluácií v
`lib/ai/evaluacie/pripady.ts`.

**História zmien:** entita `agent_skript` (operácie `agent_skript.rucne` / `.zakazka` / `.ai` / `.zvyklost` / `.uprav`
/ `.kopia` / `.zmaz`; kroky ako vety, frázy a pôvod slovami), entita `agent_pravidlo` (`agent_pravidlo.zaloz` /
`.uprav` – pole `aktivne` / `.zmaz`), prijatá prirážka alebo texty zo zvyklostí ako `nastavenie_modulu` s operáciou
`konfigurator.zvyklost`. Filter Druh zmeny „Agent – skripty a zvyklosti“ (`components/sprava/historia/popisy.ts`).

## Kolo k14 – 03 Zdravotechnika: veci v Správe (vetva `k14`, 26. 11. 2026)

Záväzný návrh `docs/KONFIGURATOR-ZDRAVOTECHNIKA.md` §6 (Správa) a §11 (odchýlky). Bez migrácie, bez nových akcií –
rozšírené sú existujúce:

- **`ulozVolbuDoSpravy(vstup)`** (`lib/data/sprava/definicie.ts`): `druh: 'cena'` s kľúčom `k-<uuid>`
  (`prepisPodlaPolozky`) = nová cena tej položky cenníka (položka mimo konfigurátora sa odmietne vetou); cena a vlastná
  voľba nad súčasťou s cenou podľa voľby (vlastný radiátor) = nová voľba bez položky + nová položka cenníka v mape
  súčasti; `druh: 'dlazdica'` pri vlastnej položke veci (`VlastnaDlazdica.vyskyt`) = nová súčasť veci (vypnutá, čip s jej
  názvom), s cenou nová položka cenníka. Revízia sa mení copy-on-write (nová iba pri revízii, ktorú používa zákazka).
  Rozhranie: slot `ulozitDoSpravy` aj v riadku vlastnej položky veci (`RiadokVlastnehoMaterialu`); veta dialógu pri
  `zdroj: 'kusyVeci'` („Položka … pribudne v Správe pri tejto veci …“).
- **`nacitajDefiniciuSpravyDb`:** `DataDefinicieSpravy.ine` = ostatné aktívne definície (odporúčanie „Iba keď v inom
  konfigurátore“, overenie rovnako ako server); 02 má medzi zdrojmi aj 03.
- **Čisté funkcie editora** (`lib/sprava/definicia/`): `upravy.ts` – `maVeci`, `jeVec`, `naKusyPoMiestnostiach`,
  `nastavBezHlavnehoRiadku`, `novaSucastVeci`, `riadkyVariantu` (aj cena podľa voľby), `ratanieZPloch` (karta „Vlastná
  položka“ – „…, množstvo a cena“ v definícii bez plôch); `nahlad.ts` – `cenaDlazdice` pri veci „od … € za kus · N
  riadkov“ (`cenaZaKus` z pohľadu zákazky), `nahladVyskytuStartu`, `miestnostiNahladu(sablona, def)` (pri veciach bez
  plôch aj miestnosti šablóny bez rozmerov); `texty.ts` a `chyby.ts` – vety zdroja, pravidiel a overenia §2.4.

## Kolo k15 – 04 Elektroinštalácia: mriežka v Správe a vlastná prirážka položky (vetva `k15`, 26. 11. 2026, migrácia 0017)

Záväzný návrh `docs/KONFIGURATOR-ELEKTROINSTALACIA.md` §6 (Správa), §10.1 bod 11 (vlastná prirážka) a §11 (odchýlky).
Jediná migrácia kola: **`0017_vlastna_prirazka`** – `katalog_polozka.vlastna_prirazka numeric(14, 10)` (nullable, CHECK
null alebo 0 – 100; `null` = položka sa ráta prirážkou konfigurátora). Starý kód s ňou funguje.

- **Vlastná prirážka položky** platí iba v konfigurátore, ktorého **aktívna definícia má `predajZCennika`**
  (`modulySPredajomZCennikaDb(tx)` – dnes iba `elektroinstalacia`). `PolozkaCennika.vlastnaPrirazka?: Cislo | null`
  (pole **chýba** = konfigurátor ju neberie – pole „Prirážka“ ani údaj sa nekreslia); `predajMj` je pri nej
  round4(nákup × (1 + vlastná)) – v detaile, zozname, budúcej cene, histórii cien a exporte („Predaj / MJ“; stĺpec
  „Prirážka modulu %“ ostáva prirážkou modulu). `upravPolozkuCennika(id, { vlastnaPrirazka })` (`vlastnaPrirazkaSchema`
  v `lib/sprava/vstupy.ts`; percentá 0 – 1 000 v poli, podiel v DB) – audit a súbeh ako ostatné polia; mimo konfigurátora
  s predajom z cenníka server odmietne vetou. Nová nákupná cena (`novaCenaPolozky`, import existujúcej položky) vlastnú
  prirážku zachová. Seed 04 ju zapíše iba pri prvom naplnení (7 × 0,38, hrebeň 1,2, 5 nových 0,38).
- **Snímka cien konfigurátora** (`cenyKatalogovDb(tx, ids, datum)` v `lib/data/jadro/definicie.ts`): `SnimkaCeny.predaj`
  = predaj pri vlastnej prirážke (iba položka s ňou, bez cenníkovej ceny, nákup > 0); generátor z nej robí riadok `own`
  s prirážkou round10(predaj ÷ nákup − 1). Zmena prirážky konfigurátora v Správe preto prepočíta iba položky bez nej.
- **`predajSVlastnouPrirazkouDb(tx, id, { nakupMj, predajMj }, …)`** (`lib/data/sprava/cennik.ts`): predaj zo zákazky pri
  položke s vlastnou prirážkou – nákup ostane (iný nákup zo zákazky = nový záznam ceny), zmení sa vlastná prirážka;
  vráti `{ cenaId, nakupMj, prirazka, sprava }` alebo `null` (položka bez nej → cena ako doteraz). Volajú ju
  `ulozVolbuDoSpravy` (`druh: 'cena'`) a **`ulozDoCennika`** – `VysledokUlozeniaDoCennika.sprava?` nesie jej vetu
  („… nákup ostáva 0,8777 €, vlastná prirážka položky je teraz 48,11 % …“), dialóg podrobností položky ju ukáže pod
  tlačidlom (fáza C).
- **`ulozVolbuDoSpravy` – `druh: 'pravidlo'`** `{ dlazdica, sucast, krat, delitel }` (pole „5 m na kus“ / deliteľ zo
  zákazky): zapíše číslo do súčasti aktívnej revízie (copy-on-write); pri zhode „Správa už má tieto hodnoty – nič sa
  nezmenilo.“, pri inom pravidle súčasti odmietne vetou; `krat` 1 pole odstráni.
- **Adresa:** `/sprava/konfiguratory/<kód>?zalozka=dlazdice&krok=<id kroku>` otvorí panel kroku (odkaz „Zvyčajné počty“
  zo zákazky; po zatvorení parameter zmizne).
- **Audit definície:** nová časť `volby` (`prepisPodlaPolozky`, `zlucitRiadky`, `predajZCennika`) – predtým sa samotná
  zmena voľby ticho neuložila (chyba z k14); História zmien ju volá „Ceny a riadky v zákazke“.
- **Čisté funkcie editora** (`lib/sprava/definicia/`): `upravy.ts` – `veciMriezky`, `nastavZobrazenie`,
  `typyZvycajnych`, `bunkaZvycajnych`, `nastavBunkuZvycajnych`, `pridajTypZvycajnych`, `odoberTypZvycajnych`,
  `posunTypZvycajnych`, `nastavTvaryVeci`, `nastavDelitel`; `formular.ts` – „Kde“ štartu `zvycajne`, „Pridá aj“,
  „Pridať iba keď“; `nahlad.ts` – náhľad zvyčajných počtov a štartu nad šablónou miestností (zlúčené riadky, predaj
  z cenníka); `texty.ts` / `chyby.ts` – vety pravidiel („1 na každé 4 · kusy so značkou zasuvka“, „4 m na kus“)
  a overenia (typ dvakrát, značka riadku bez súčasti, zlučovanie bez prepisu); `upozornenia` z `overDefiniciu` sú
  v pätke panela (uloženie neblokujú).

## Kolo k16 – 05 Podlaha: karty výrobkov v Správe (vetva `k16`, 27. 11. 2026)

Záväzný návrh `docs/KONFIGURATOR-PODLAHA.md` §6 (Správa), §10.1 body 3 a 10 a §11 (odchýlky). Bez migrácie – všetko
nové je v JSONB definície.

- **Nová akcia `kartaPolozky(polozkaId)`** (`lib/sprava/akcie-definicie.ts`, iba čítanie Admina; databáza
  `kartaPolozkyDb` v `lib/data/sprava/definicie.ts`): pri položke konfigurátora, ktorého aktívna definícia má dlaždicu
  s kartami (05), vráti `{ karta: { kod, parameter, karta } }` – kód konfigurátora, názov parametra kariet („Podlaha“)
  a názov karty, ktorá položku už ponúka (`null` = zatiaľ žiadna); inak `{ karta: null }` (archivovaná položka, konfigurátor
  bez kariet). Volá ju odkaz **„Ponúknuť v konfigurátore“** v paneli položky cenníka (`PanelPolozky`, iba Admin).
- **Adresa:** `/sprava/konfiguratory/<kód>?zalozka=dlazdice&karta=<id položky>` otvorí formulár novej karty
  („+ Podlaha z cenníka“) s touto položkou (karta, ktorá ju už má, sa otvorí na úpravu); po zatvorení parameter zmizne.
- **`PolozkaDefinicieSpravy.udaje?`** `{ vyrobca?, popis?, rozmer? }` (druhý riadok karty výrobku – „EGGER · Dub
  Lausanne svetlý · 1292 × 193 × 10 mm“) a **`obrazok?`** (id obrázka pre `/api/cennik/obrazok/<id>`; chýba = bez
  obrázka) – rovnaké polia ako `PolozkaDefinicie` v zákazke (fáza A).
- **Audit definície – časť `volby`** má pri 05 navyše `rozpocetPoSekciach` a `udajeDoRiadku` (iba keď sú zapnuté – časť
  01 – 04 má tvar ako doteraz); História zmien ich volá „rozpočet naživo po sekciách cenníka“ a „údaje výrobku do
  ponuky“ (časť „Ceny a riadky v zákazke“). Nové polia dlaždice v Histórii: „karty výrobkov“, „návrhy „Naraz:““, „návrh
  z iného konfigurátora“, „vety v bloku“.
- **`ulozVolbuDoSpravy` (zo zákazky):** `druh: 'pravidlo'` s `rezerva` (nullable, vynechané = bez zmeny) a desatinným
  `delitel` – m² v balení podložky (`kusyDlazdic.delitel`), dĺžka lišty a rezerva pravidla „Počet z množstva“
  (`hlavne.delitel`, `hlavne.rezerva`); copy-on-write, ostatné polia pravidla ostanú, pri zhode („12“ = „12.0“) „Správa
  už má tieto hodnoty – nič sa nezmenilo.“, rezerva k pravidlu bez rezervy = „… sa v Správe ráta inak …“. `druh: 'volba'`
  pri vlastnej karte (`x-…`) = nová voľba (značky zo zákazky) + nová položka cenníka s názvom karty a predajom; druhýkrát
  konflikt. Cena položky s vlastnou prirážkou ako k15 (nákup ostane, zmení sa prirážka).
- **Čisté funkcie editora** (`lib/sprava/definicia/`): `upravy.ts` – `dlazdicaKariet`, `ulozKartu`, `odstranKartu`,
  `nazovKartyZPolozky` (bez prípony „…, klik sys.“), `znackyPravidiel` / `nastavZnacku` („Ráta sa do Podložka pod
  podlahu“), `ulozPravidloDoDefinicie` s rezervou a dĺžkou kusu; `nahlad.ts` – `kartyNahladu` (karta ako v zákazke),
  náhľady návrhov „Naraz:“ a štartu „ako v Stavbe – práca“ nad šablónou (iba pomenované šablóny – oprava k15);
  `texty.ts` / `chyby.ts` – vety pravidiel („rovnaké ako hlavné množstvo + 5 % · lišta má 2,4 m“, „jedno vystačí na
  15 m² · plocha dlaždíc so značkou podlaha“) a hlášky §2.5 s miestom, kde to Admin opraví.

## Kolo k17 – konfigurátory 06 – 18: nové polia definície v Správe (vetva `k17`, 28. 11. 2026)

Záväzné: docs/KOLO-K17.md (U1 – U22, odchýlky B-spr). Bez migrácie a bez novej server action – všetko nové je v JSONB
definície a v existujúcich akciách.

- **Editor Dlaždice a voľby** ukazuje polia kola k17 iba definícii, ktorá aspoň jedno má (`maPoliaK17` v
  `lib/sprava/definicia/k17.ts` – každá 06 – 18); 01 – 05 vyzerajú ako pred kolom. Čisté úpravy v `k17.ts`
  (`naPlochyPrace`, `zdrojePloch`, `novePrepojenieK17`, `nastavMapovanieVolby`, `nastavPodlaMiestnosti`,
  `nastavPevnyParameter`, `nastavZParametra` / `nahladZParametra`, `zapniPodlaPlochy` / `nastavPasmo` / `nahladPasiem`,
  `nastavDruhVazby` / `textVazby`, `nastavSucetMnozstva`, `nastavUdaj`, `nastavOdkazVety`, `nastavPredvolenuK17`,
  `novaZhoda` / `textZhody` / `polozkyZhod`, `pridajVyrobokZCennika`, `textKratZParametra`, `odkazyZInych`); komponenty
  `VazbaNaZakazku`, `ZhodyPoctov`, `ParametreK17` (`PasmaPlochy`, `UdajTextu`, `VyrobokZCennika`), `PoleFraz`.
- **Polia v editore** (kde ich Admin nájde): Základ – zdroj „Plochy z iného konfigurátora“ (sám zapne karty, zruší
  skupinu miestností, odpočty a návrh), „Aj z miestností dlaždíc“ a veličina „Počet dverí“, „Kedy sa hodí k zákazke“,
  „Ďalšie mená pre agenta“ (najviac 20, bez diakritiky), „Okrem miestností so značkou“; Parametre – „V balení
  (nepovinné)“, „Navrhnúť podľa plochy miestnosti“ (pásma, „+ Pásmo“, náhľad nad šablónami), „Kam pôjde text“ (údaj
  riadku ponuky), „Pri čipe ukázať cenu celého výrobku“, „Vzor v poli názvu“, „Voľby sa dajú povedať agentovi“,
  „Predvolená voľba: nič – vyberie rozpočtár“ (`bezPredvolenej`), „+ Výrobok z cenníka“ pod voľbami; Z čoho sa skladá –
  „Krát číslo pri veci“ s vetou „2 kusy × 5 m (dĺžka trasy) = 10 m“; Návrhy – návrh z iného konfigurátora pri veciach
  a plochách (nenavrhovať, podľa miestnosti, pevné voľby), návrh „Miestnosti s dverami“, vety v bloku s odkazom na
  konfigurátor; štart „Podľa zákazky“ a „Ako v konfigurátore …“ pri veciach, frázy štartu a odporúčaní; box „Ceny
  a riadky v zákazke“ – „Súčty aj v jednotkách“; box „Porovnať počet s iným konfigurátorom“ (vlastné „Uložiť
  porovnania“); Texty – „Jednotka vlastnej položky“.
- **Server (`ulozDefiniciu` / `ulozDefiniciuDb`):** súčty v MJ (`sucetMnozstva`) a zhody počtov (`zhodyPoctov`) sú časti auditu
  (inak by sa samy neuložili); položky zhôd sa overia (existujú, patria porovnávanému konfigurátoru alebo sú všeobecné –
  inak veta) a `nacitajDefiniciuSpravyDb` pridá ich názvy (`polozkyDefinicieDb` aj nad `polozkyZhod`).
- **Ochrana dlaždice:** dlaždicu, z ktorej iný konfigurátor ráta plochy, navrhuje alebo na ňu odkazuje zhoda počtov,
  nejde odstrániť (veta „používa iný konfigurátor: Sanita – výrobok Dlažba“) – inak by naplnenie aj uloženie iného
  konfigurátora zlyhali; materiál k práci (02) ako doteraz (server uloží s varovaním).
- **`ulozVolbuDoSpravy` – `druh: 'pravidlo'`** (zo zákazky): číslo s násobkom parametrom sa uloží s násobkom
  (`ulozPravidloDoDefinicie` ho ponechá); veta dialógu „Rúry – 1,5 m na 1 m (dĺžka trasy): …“, deliteľ na trase
  v jednotke čísla „Žľab – žľab má 3 m: …“ (fáza C). Iné nové čísla (trasa, pásma) zákazka do Správy neposiela.
- **Cenník:** štítok **„príklad“** v zozname a „príklad – overte“ pri cene, keď je platná cena príklad z ukážky
  konfigurátora (zdroj `rucne` s popisom `POPIS_PRIKLADU_CENY`; `jeCenaPrikladu` v `components/sprava/cennik/formular.ts`
  – konštanta pre prehliadač je zdvojená, test stráži zhodu). Vlastná prirážka, údaje a obrázok položky fungujú pri
  06 – 18 bez zmeny (`predajZCennika` majú všetky).
- **Naplnenie Správy** (`db:napln-spravu`): po 01 – 05 register naplnení 06 – 18 (`lib/data/jadro/naplnenie/register.ts`)
  v tej istej transakcii; výsledok `VysledokNaplnenia.moduly[kod]` (nové položky, ceny „príklad“, ceny firmy, vlastné
  prirážky, doplnené MJ, značky šablón, chýbajúce položky, vynechané krížové odkazy). Druhé naplnenie: „Nič nebolo
  treba doplniť.“
