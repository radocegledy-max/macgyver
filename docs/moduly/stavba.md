# Krok 3 Skladanie a Tabuľka – technický popis (stav po Vzhľade B)

Všetkých 18 konfigurátorov (modulov) používa jeden generický konfigurátor. Postup je z Konceptu 3
(`docs/KONCEPT-3.md` §4.4): zapnuté konfigurátory zákazky v poradí modulov a v každom sekcie ako kroky. Vzhľad
a výber položiek sú od kola k5 podľa `docs/VZHLAD-B.md` §4.4 a §6: **nadpis = názov konfigurátora, záložky sekcií
a tabuľka položiek so zaškrtnutím a poľom množstva**; karty položiek a prehľad krokov zanikli. Mriežka riadkov
(doterajší pohľad podľa prototypu) ostáva ako vedľajší pohľad **Tabuľka**. Tento dokument hovorí, kde čo je
v kóde; návod pre rozpočtára je v `docs/moduly/navod.md`, rozhranie Správy a cenníka v `docs/sprava-rozhranie.md`,
odchýlky v `docs/ODCHYLKY.md`. Peniaze počíta iba `lib/kalkulacia`, každá zmena je operácia z `lib/operacie`.

**Od kola k7 má konfigurátor s definíciou (dnes 01 Stavba – práca) vždy dynamický konfigurátor** – dlaždice, voľby
a miestnosti namiesto tabuľky položiek (záväzný návrh `docs/KONFIGURATOR-DYNAMICKY.md`, schválená ukážka
`docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html`). Opis nižšie v časti „Dynamický konfigurátor“;
ostatné časti platia pre konfigurátory bez definície (skladanie z cenníka) a pre tabuľkový pohľad všetkých.

## Adresy a koreň

- `/modul/<kód>` = prvá sekcia, `?krok=<n>` (od 1; neplatný → prvá a adresa sa opraví), `?krok=posledny`,
  `?pohlad=tabulka` (Tabuľka; zrušené `?pohlad=klient` = Skladanie). Krok a pohľad číta klient (`krokZAdresy`,
  `pohladZAdresy`, `adresaSkladania` v `lib/konfigurator/skladanie.ts`). Zmena sekcie stránku nenačítava – index je
  stav `KonfiguratorProvider`, do adresy ide cez `history.pushState` / `replaceState`; Späť / Vpred prehliadača
  funguje.
- Koreň `[data-rz="konfigurator"][data-pripravene]` s `data-pohlad` (`skladanie` | `tabulka` | `vypnuty`) a `data-krok`
  (`components/modul/KonfiguratorModulu.tsx`).
- Atribúty tabuľky položiek: riadok položky je `[role="rowgroup"]` s `data-row` (id položky zákazky – vybraný riadok),
  `data-karta` (id položky cenníka – riadok cenníka tejto sekcie, vybraný aj nevybraný), `data-karta-mimo` (id
  položky zákazky, ktorá nie je riadkom cenníka sekcie: mimo cenníka, z inej sekcie cenníka, archivovaná) a
  `data-vybrany`. V riadku: zaškrtnutie `[data-rz="vyber-polozky"]`, pole množstva `[data-k="q:<id>"]`, „+ Pridať“
  `[data-rz="pridat"]`, „z výmery“ `[data-rz="z-vymery"]` (výber pod riadkom `[data-rz="vymery-polozky"]`), Upraviť
  `[data-rz="upravit"]`. Pomocníci E2E: `e2e/priprava/k4-skladanie.ts` (spodná lišta v `e2e/priprava/k4.ts`).
- Vypnutý konfigurátor otvorený adresou ukáže jednu vetu a **Zapnúť v zákazke** (tá istá operácia ako dlaždica
  v kroku 1 a „Zapnúť“ v Ponuke).

## Kde čo je

| Časť | Kde | Poznámka |
|---|---|---|
| Stránka | `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` → `KonfiguratorModulu` | server: aktívna zákazka, cenník konfigurátora (`cennikModulu`), zostavy, MJ, miestnosti, práva (`ulozitDoCennika`, `ulozitZostavu` – Admin a Rozpočtár, `spravaCennika` – Admin) → `DataVyberu`; asistent `AsistentModulu` |
| Stav konfigurátora | `components/modul/KonfiguratorKontext.tsx` (`KonfiguratorProvider`, `useKonfigurator`) | sekcie (kroky), aktívna sekcia, `prejdi` (`bezFokusu`, `nahradit`), detail (Podrobnosti), zostava, interné údaje (`lib/interne-udaje.ts`), skoky, akcie palety, Ctrl Z |
| Sekcie a navigácia | `lib/konfigurator/skladanie.ts`, `lib/konfigurator/vyber.ts` | `krokySkladania` (sekcie cenníka v poradí šablóny + sekcie zákazky mimo cenníka), `navigaciaKroku` (Späť / Ďalej), `textDalej` („Ďalej: <sekcia>“ / „Ďalej: <konfigurátor>“ / „Ďalej: Ponuka“), `castiStavu`, `maPlochuObrazka`, `textInternych`; `obsahKroku`, `suhrnKroku` (počet pri záložke), `sekcieSNalezom` (bodka), `pridanieZCennika`, `krokMnozstva`, `operacieMnozstva` |
| Obrazovka | `components/modul/Skladanie.tsx` | `HlavickaRamu` (prvý riadok „Skladanie · konfigurátor 1 z 3“, nadpis = názov konfigurátora, sekcia iba pre čítačku), záložky sekcií `ZalozkyOdkazy` (`components/ui/Zalozky.tsx` – počet, bodka nálezu, `?krok=<n>`; klik bez načítania, focus ostane na záložke, oznámenie čítačke), zostavy sekcie, tabuľka položiek alebo prázdna sekcia (veta, Admin „Doplniť cenník“), v päte „+ Vlastná položka“ a „Hľadať v celom cenníku“; `VypnutyKonfigurator` |
| Tabuľka položiek | `components/modul/vyber/TabulkaPoloziek.tsx` | ARIA `table` › `rowgroup` › `row` › `cell`; stĺpce Položka · Cena / MJ · Množstvo · Spolu · Upraviť; zaškrtnutie `components/ui/Zaskrtnutie.tsx` (pridá s `fokus: false` – focus ostane), „+ Pridať“ (focus do poľa množstva), pole množstva `components/ui/PoleMnozstva.tsx` (Enter / Tab potvrdí, Esc vráti, šípky ± 1, 0 = odobrať), štítok / výber „z výmery“ pod riadkom (`ZoznamVymer`), štítky stavu (`stitkyRiadku` z `lib/konfigurator/riadok.ts` – „ručne prepísané“, „vrátiť väzbu ↔ …“, „mimo súčtu“, „Doplniť cenu“), náhľad 40 px (`NahladRiadku`), tichý riadok údajov (`UdajePolozky`), duchový riadok návrhu asistenta (`GhostRowPolozky`). Box je `@container`: pod 768 px zalomený riadok, od 1 024 px so zapnutými internými údajmi stĺpce Nákup / MJ a Zisk (užšie tichý riadok pod názvom). Tá istá položka cenníka viackrát = viac riadkov (`KartaVyberu.instancie`) |
| Akcie | `components/modul/vyber/useAkcieVyberu.ts` | `pridajZCennika` (voľba `fokus`), `pridajVlastnu`, `krok`, `zapisMnozstvo`, `odober`, `naviaz`; každá akcia je jedna dávka operácií (Vrátiť zmenu, AuditLog, kontrola verzií) a oznámenie čítačke |
| Podrobnosti | `components/modul/vyber/DialogPodrobnosti.tsx`, `ItemDetail.tsx`, `PriceModeEditor.tsx` | dialóg z ceruzky Upraviť: režim ceny, údaje, väzba, „Presunúť do sekcie“, „Odobrať z ponuky“; v pätke „Pridať ďalšiu“, pri položke mimo cenníka „Uložiť do cenníka“ / „Aktualizovať cenník touto cenou“, „Hotovo“ |
| Zostavy | `ZostavyKroku.tsx`, `PanelZostavy.tsx`, `UlozitAkoZostavu.tsx`, `@/lib/zostavy` | box „Hotová zostava · <názov>“ s „Pridať zostavu“ v každej sekcii, kde má zostava položku (`zostavyPasu(…).vKroku`), viac zostáv pod sebou; panel = riadky ako tabuľka položiek, pole Počet, „Pridať do ponuky“ = jedna dávka, jedno Vrátiť zmenu; veta „Pridaná zostava …“ zmizne po ďalšej zmene alebo po 10 s |
| Ponuka ⋯ | `components/modul/vyber/PonukaSkladania.tsx` | vpravo v riadku záložiek („Ďalšie akcie – <konfigurátor>“): Upraviť v tabuľke, Uložiť výber ako zostavu, Zobraziť náklad a zisk, Pridať / Premenovať / Odstrániť sekciu, (Admin) Nastavenia konfigurátora |
| Spodná lišta | `SpodnaListaSkladania.tsx` → `components/ram/SpodnaLista.tsx` | „V tomto konfigurátore 5 položiek · 436,13 €“ (+ „N bez ceny“ / „N bez množstva“ ako skok), s internými údajmi od 768 px druhý tichý riadok „zisk … · prirážka …“ (dialóg „Prirážka konfigurátora“ – `DialogPrirazky`); Späť a „Ďalej: …“ |
| Hľadanie a vlastná položka | `HladanieVCenniku.tsx`, `VlastnaPolozka.tsx` | hľadanie ukáže výsledky po sekciách ako `TabulkaPoloziek` (zaškrtnutie alebo „+ Pridať“ pridá do sekcie položky); vlastná položka najprv hľadá v cenníku, inak „Pridať položku“ mimo cenníka („Uložiť aj do cenníka“) |
| Tabuľka | `TabulkaKonfiguratora.tsx`, `SectionCard.tsx`, `ItemRow.tsx`, `ItemCell.tsx`, `SpravaSekcii.tsx`, `lib/konfigurator/{mriezka,riadok,sekcie,detail,udaje}.ts` | `?pohlad=tabulka`, v prvom riadku „Späť na skladanie“; sekcie v boxoch so súčtom (predaj, s internými údajmi náklad) – súčet sekcie je iba tu; mriežka Množstvo · MJ · Nákup / MJ · Predaj / MJ · Spolu, detail riadku, vloženie stĺpca zo schránky – jedna dávka |
| Agent | `components/agent/*` (panel), `components/asistent/*` (časti Skladania), `lib/asistent/*`, trasy `/api/ai/*` | tlačidlo „Agent“ s počtom v prvom riadku obsahu (`NastrojeRamu`; `AsistentModulu` prihlási cez `useAgentObrazovky` počet, poradcu, ukážkový príkaz a časti Návrhy cien, Súvislosti, Zvyčajne pridávate, Upozornenia), panel vpravo (pod 768 px cez celé okno); navrhuje, zapíše až Prijať – `docs/AGENT.md` |
| Skoky | `lib/konfigurator/skoky.ts`, `components/modul/useSkokVModule.ts` | žiadosti `upozornenie`, `polozka`, `zostava` – otvoria sekciu položky, zvýraznia riadok a dajú focus do množstva (`q:`), do Nákup / MJ v Podrobnostiach (`c:`) alebo do výberu výmery pod riadkom |

## Dynamický konfigurátor (modul s definíciou, kolo k7)

Rozhodnutie o ovládaní: `modul.konfig !== null || aktivneDefinicie[kód] !== undefined` (`jeDynamicky`
v `lib/konfigurator/ciel.ts`) – aj s pôvodnými položkami. Koreň má navyše `data-ovladanie="dynamicke"`.

| Časť | Kde | Poznámka |
|---|---|---|
| Dáta stránky | `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` → `nacitajKonfiguratorModulu` (`lib/data/konfigurator.ts`) | id revízie (pripnutá, inak aktívna), ceny položiek definície (`cenyDefinicie`, Čitateľ null), názvy položiek, šablóna miestností, `admin`, `verziaId`. **Definície idú na klienta jedinou cestou – z rámu** (`AktivnyRozpocet.definicie` v layoute → `useKonfiguratoryZakazky`); stránka ich neposiela |
| Obrazovka | `components/modul/dynamicky/SkladanieDynamicke.tsx` | `HlavickaRamu` + nadpis (`data-rz="nadpis-konfiguratora"`), `PasMiestnosti`, `RychleStarty` (kým modul nemá výskyt), `KrokyKonfiguratora` (`ZalozkyOdkazy`, `?krok=<n>`, ⋯ `PonukaDynamicka`), otázka kroku (`data-rz="nadpis-kroku"`), `Odporucania`, mriežka `DlazdicaPrace`, `VlastnaPraca`, detaily kroku; vpravo od 1 280 px `RozpocetNazivo` (inak dialóg „Rozpočet naživo“ – hárok), `SpodnaListaDynamicka`; obsluha žiadostí zvonka (`vyskyt`, `polozka`, `bezCeny`, `pridat`) |
| Stav | `components/modul/dynamicky/KontextDynamicky.tsx` | voľby z obchodu, `generujModul` a `suhrny` (engine), `zmen(konfig)` = `operacieKonfiguratora` → `vykonaj` (jeden klik = jedna dávka = jedno Vrátiť), oznam s Vrátiť, `zmenMiestnosti` (hák `useMiestnostiZakazky` – ten istý ako krok 2), `pisanie` (značka práve písaného poľa) |
| Dlaždica, výskyt, voľby | `DlazdicaPrace.tsx`, `VyskytDlazdice.tsx`, `ParameterVolby.tsx` (`components/ui/Volba` – rádio ako čip vo `fieldset`), `VlastnaVolba.tsx`, `SucastiVyskytu.tsx` (`components/ui/Prepinac` – `role="switch"`), `PoleCeny.tsx`, `PoleCisla.tsx` | logika prechodov `lib/konfigurator/dynamicky/akcie.ts`, texty a stavy `pohlad.ts` (`ponukaDlazdicu` – skrytá dlaždica sa ponúka iba zapnutá) |
| Polia čísel | `components/ui/CisloNazivo.tsx` (cez `PoleCisla` a editor miestností) | platia naživo: písanie zapíše hneď (jedna značka = jeden krok Vrátiť), opustenie / Enter naformátuje, Esc vráti hodnotu spred písania, šípky ± 1 pri kusoch |
| Miestnosti | `components/miestnosti/EditorMiestnosti.tsx` (+ `SuhrnMiestnosti`), `miestnosti.ts`, `useMiestnostiZakazky.ts` | zdieľané krokom 2 (`components/vymery/MiestnostiZakazky.tsx`) a pásom konfigurátora; pás je zbalený (štítky), „Upraviť miestnosti“ ho rozbalí |
| Rozpočet naživo | `RozpocetNazivo.tsx`, `PovodnePolozky.tsx` | riadky po krokoch so ✕, „N položky bez ceny – doplňte ich“, skupina „Pôvodné položky (N) · suma“ (akcie Odobrať všetky / Upraviť v tabuľke nad zoznamom) |
| Zvýraznenie zmeny | `components/ui/useZvyraznenie.ts`, token `--color-zvyraznenie` | tiché podfarbenie zmeneného čísla do 700 ms (suma výskytu, dlaždice, kroku, modulu, riadok rozpočtu, rozpis, súhrn a výpočet miestností); nie pri prvom vykreslení, na poli s focusom ani pri `prefers-reduced-motion` |
| Uložiť do Správy | `components/sprava/konfiguratory/definicia/UlozitDoSpravy.tsx` cez slot v `KonfiguratorModulu` | iba Admin (stráži `DynamickyProvider` aj server – `ulozVolbuDoSpravy`) |
| Skoky | `lib/konfigurator/ciel.ts`, `components/modul/useSkokNaCiel.ts` | generovaný riadok → krok a výskyt (pri „bez ceny“ focus do poľa ceny), pôvodná položka → tabuľkový pohľad, klasický konfigurátor → riadok skladania; používa ich Ponuka, paleta, asistent (aj po prijatí príkazu) a tabuľka („Upraviť v konfigurátore“) |
| Tabuľkový pohľad | `TabulkaKonfiguratora.tsx`, `ItemRow.tsx`, `ItemCell.tsx` | generované riadky iba na čítanie so štítkom „z konfigurátora“ (okrem poznámok a výkresu), pôvodné sa upravujú |

Pomocníci E2E: `e2e/priprava/k7.ts` (zákazka so 7 miestnosťami, `nastavVolbyModulu`), `k7-skladanie.ts`
(lokátory obrazovky), `k7-miestnosti.ts`, `k7-integracie.ts`, `k7-sprava.ts` (záloha a obnova definície).

## Súhra s ostatnými krokmi

- **Bočný panel** (`components/ram/BocnyPanel.tsx`): pod krokom Skladanie zapnuté konfigurátory so sumou bez DPH
  (odkaz na `/modul/<kód>`), aktuálny zvýraznený; „Skladanie“ vedie na prvý zapnutý konfigurátor.
- **Ponuka → Doplniť** (kontrola pred odoslaním): `poziadajModul(kód, { druh: 'upozornenie' | 'polozka' })` →
  skladanie otvorí sekciu položky a Podrobnosti s focusom v Nákup / MJ (bez ceny) alebo pole množstva (bez množstva).
- **z výmery → Pridať výmeru** → `TRASY.vymeryZKonfiguratora(kód, { polozka, mj, zostava })` → krok 2 s „Späť do
  konfigurátora …“ → späť na tú istú položku s otvoreným výberom výmery pod riadkom (alebo do znova otvoreného
  panela zostavy).
- **Asistent a paleta** (Ctrl K) skáču rovnakým mechanizmom; paleta má kroky zákazky, konfigurátory, položky
  a akcie „Pridať sekciu“ a „Upraviť v tabuľke“ / „Späť na skladanie“.
- **Vrátiť zmenu** je v prvom riadku obsahu na každom kroku (jeden obchod pre celú zákazku, `lib/store`).

## Dáta

Komponent → **operácia** (`lib/operacie`) → **obchod** (`lib/store`, optimisticky, história) → engine
(`lib/kalkulacia`) prepočíta súčty → `ulozDavku` na serveri (transakcia, verzia riadku, AuditLog; konflikt = hláška
„… medzitým zmenil používateľ …“ a stav zo servera). Komponenty nič nepočítajú, iba formátujú výsledok enginu.
Prepísanie množstva naviazanej položky (`zapisBunku`, bunka `q:`) nastaví `vazbaPrerusena`; „vrátiť väzbu“ ju zruší.

## Špecifiká dát modulov (zo vzoru)

- Klimatizácie: 36 položiek bez množstva → „bez množstva“ v lište a v kontrole ponuky.
- Batérie a sanita: položky mimo súčtu a pevné ceny; 7 sekcií.
- Dvere, Mobiliár: režim cenník − rabat; Podlaha, Čalúnenie: bez prirážky hárku (prirážka z Nastavení).
- Okná, Svietidlá: dlhé popisy a kódy – v riadku tabuľky tichý riadok údajov (najviac dva riadky), celý popis
  v Podrobnostiach, v náhľade a PDF.
- Réžia (18): prirážka 100 %.
