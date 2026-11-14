# Rozpočet v2 – analýza, rozhodnutia a plán

> **Koncept 3 (`docs/KONCEPT-3.md`, 13. 11. 2026) nahrádza všetko o vzhľade, animáciách, 3D a obrazovkách z prototypu** (dizajn `Main.dc.html` už nie je záväzný); rozhodnutia o dátach, výpočtoch, bezpečnosti a architektúre (R-čísla mimo vzhľadu) platia ďalej.

Stav k 11. 11. 2026. Podrobné rozbory sú v `docs/analyza/`:

- `dizajn.md` – rozbor dizajnu (formát `.dc.html`, mapa `Main.dc.html` po riadkoch, obrazovky, dáta, logika, animácie, 3D, tokeny, 42 rozporov)
- `excel.md`, `excel-sucty.json`, `excel-mapovanie.json`, `skripty/over_excel.py` – rozbor Excelu, zlaté súčty a mapovanie importu

Tento súbor je ich zhrnutie a zároveň miesto, kde sú **rozhodnutia**. Čo je tu rozhodnuté, platí pre všetkých, kto na projekte pracujú.

---

## 1. Server a nasadenie

Zadanie predpokladá čistý server (Ubuntu 24.04, Docker, Caddy, ufw). Skutočnosť: zdieľaná ostrá Hestia (Ubuntu 22.04, 8 jadier, 15 GB RAM, 16 webov, pošta, DNS), nginx drží porty 80 a 443, PostgreSQL 16 beží na localhoste. Zadávateľ rozhodol: zachovať, čo je, a nerozbiť ostatné weby.

| Zadanie | Riešenie na tomto serveri | Prečo |
|---|---|---|
| Caddy s automatickým HTTPS | Hestia nginx + Let's Encrypt (šablóny `deploy/hestia/`) | porty 80/443 má nginx |
| Docker Compose `web`, `db` | systemd služba (Next.js standalone) + databáza v existujúcom PostgreSQL 16 | Docker a firewall Hestie si prepisujú iptables |
| ufw, vypnutie root SSH, časové pásmo | nemení sa; čas rieši aplikácia (`Europe/Bratislava`) | zásah do celého servera, crony ostatných webov bežia v UTC |
| používateľ `deploy` | systémový používateľ `macguyver` bez prihlásenia, aplikácia beží pod ním | menšie oprávnenia než `deploy` so sudo |
| nasadenie bez výpadku | dva porty 3310/3311 (modro-zelené), nginx pri nedostupnom porte prejde na druhý | bez reloadu nginx |
| zálohy | nočný `pg_dump`, 30 dní lokálne v `/srv/macguyver/zalohy` | Storage Box zatiaľ nie je |

Hotové: doména `https://macguyver.napadovo.sk` (certifikát, vynútené HTTPS, HSTS, stránka údržby), rola a databázy `macguyver` / `macguyver_test` (limit 20 spojení), používateľ `macguyver`, priečinky v `/srv/macguyver`, `.env` s vygenerovanými tajomstvami. Kontrola ostatných webov pred a po: `scripts/server/kontrola-webov.sh`.

---

## 2. Dizajn – prehľad

Zdroj: `docs/dizajn/artboardy/Main.dc.html` (1 872 riadkov, jeden komponent so stavom v pamäti), `Handoff.dc.html`, `Dizajnovy-system.dc.html`, `rozpocet.css` (Tailwind v4.3.5 – zdroj pravdy pre tokeny).

### Obrazovky

| Obrazovka | Trasa | Poznámka |
|---|---|---|
| Rozcestník | `/` | hero s pretáčaním sumy, štítky, pás skupín, 3D maketa, „Zostáva doriešiť“, filtre, 4 skupiny dlaždíc, dlaždica Zhrnutie |
| Konfigurátor | `/modul/[kod]` | prekrytie nad rozcestníkom; jeden generický konfigurátor pre všetkých 18 modulov (R49), Stavba – práca je jeho inštancia |
| Zhrnutie | `/zhrnutie` | v dizajne „modul 19“ v tom istom prekrytí (štatistiky, prstenec skupín, tabuľka modulov) |
| Výmery zákazky | `/vymery` | zadané a odvodené výmery, väzby |
| Prehľad zákaziek | `/zakazky` | karty zákaziek |
| Sprievodca | `/novy` | vstupné hodnoty a AI plán |
| Shell | – | horná lišta, navigácia, mini súčty (od 1 360 px), paleta Ctrl K, prepínač témy |

### Komponenty (podľa Handoffu)

`shell/` TopBar, NavPills, TotalsMini, ThemeToggle, CommandPalette · `hub/` Hero, SumCountUp, StatChips, GroupStrip, TodoCard, HubFilters, GroupSection, ModuleTile, SummaryTile, MaketaScene, MaketaFallback · `modul/` ModuleHeader, LiveTotals, MarkupControl, ViewToggle, UndoButton, VymeraChip, SectionCard, ItemRow, ItemCell, ItemDetail, PriceModeEditor, GhostRow, NotesCard, TermCard, PaymentsTimeline, ClientPreview · `asistent/` AssistantFab, AssistantPanel, CommandLine, PriceSuggestions, RelationChecks, WarningList, AiTag · `zhrnutie/` SummaryStats, GroupDonut, ModuleTable, ShareBar · `ui/` Card, Badge, Segmented, NumberInput, Kbd, Icon.

### Stavy

Dlaždica (hover s naklopením, focus, „N bez ceny“, „chýbajú množstvá“, Hotové, skrytá filtrom) · bunka mriežky (focus, rozpracovaná, potvrdená Enter/Tab/blur, zrušená Esc, iba na čítanie) · riadok (naviazaný, ručne prepísaný, vlastná prirážka, pevná cena, cenník − rabat, bez ceny, zvýraznený čipom výmery, duchový riadok AI, otvorený detail) · sekcia (zbalená, otvorená, s upozornením) · čip výmery (úprava, odvodený výraz) · zobrazenie Interné / Pre klienta · asistent (zatvorený s počtom, otvorený, návrh čaká, nerozpoznaný príkaz, žiadne návrhy) · platby (100 %, chyba súčtu) · 3D (načítava sa, beží, zvýraznená skupina, ťahanie, záložný obrázok) · svetlý / tmavý režim.

### Čo je pre stavbu podstatné

- Stavba aj Zhrnutie sú **prekrytie nad rozcestníkom**, ktorý ostáva vykreslený (kvôli prechodu dlaždica → konfigurátor a späť: `clip-path inset`, 430 ms, `inOutCubic`, návrat 400 ms).
- Všetky editovateľné polia majú kľúč `data-k="typ:id"` a spracúva ich jedna čistá funkcia – vzor pre `lib/store`.
- 3D model má jediný mesh bez skupín a textúru zvlášť. „Zvýraznenie skupiny“ je natočenie kamery na azimut skupiny a farebný štítok, nie farbenie modelu.
- Formát čísel: `sk-SK`, pevná medzera pred `€` a `%`, ceny MJ na 2 alebo 4 desatinné miesta podľa hodnoty.
- Runtime `support.js` v balíku chýba a `docs/dizajn/screens/` je prázdny. Zadávateľ dal odkaz na živý dizajn v dizajnovom nástroji: jeho súbory sú bajt po bajte zhodné s balíkom a obsahuje aj pôvodný runtime. Nástroj `tools/dc-render/` ním artboardy vykreslí a referenčné screenshoty uloží do `docs/dizajn/screens-referencia/`.

---

## 3. Excel – prehľad a mapovanie importu

Zdroj: `docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx` – 18 hárkov modulov, hárok Zhrnutie a hárok Opravy; sadzba DPH je iba v `Zhrnutie!H3`. Spolu **365 položiek**. Podrobnosti po hárkoch (rozsah, hlavička, stĺpce, sekcie, vzorce) sú v `docs/analyza/excel.md` kap. 3 – 6, strojové mapovanie vrátane očakávaného výsledku importu každej položky v `excel-mapovanie.json`, zlaté hodnoty v `excel-sucty.json`. Overenie sa dá zopakovať: `python3 docs/analyza/skripty/over_excel.py` (545 kontrol, 0 nezhôd).

### Moduly a zlaté súčty (bez DPH, všetky sedia so Zhrnutím na cent)

| # | Kód | Hárok | Položiek | Náklad | Predaj | Zisk | Prirážka modulu | Režimy cien | Na doriešenie |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `stavba-praca` | Stavba | 51 | 7 411,32 | 8 893,58 | 1 482,26 | 20 % | inherit 51 | 4 bez ceny |
| 2 | `stavba-material` | Stavba_materiál | 53 | 1 710,00 | 1 881,00 | 171,00 | 10 % | inherit 53 | 46 bez ceny |
| 3 | `zdravotechnika` | Zdravotechnika | 27 | 2 293,40 | 2 522,74 | 229,34 | 10 % | inherit 27 | — |
| 4 | `elektroinstalacia` | Elektroinštalácia | 63 | 3 218,49 | 3 615,49 | 397,00 | 10 % | inherit 48, own 14, fixed 1 | 1 bez ceny |
| 5 | `podlaha` | Podlaha | 4 | 738,58 | 955,04 | 216,46 | — | own 3, fixed 1 | — |
| 6 | `kamenarstvo` | Kamenárstvo | 1 | 220,00 | 242,00 | 22,00 | 10 % | inherit 1 | — |
| 7 | `okna` | Okná | 2 | 1 855,19 | 2 078,69 | 223,50 | 0 % | fixed 1, inherit 1 | — |
| 8 | `kovovyroba` | Kovovýroba | 3 | 519,11 | 574,65 | 55,54 | 10 % | inherit 2, own 1 | — |
| 9 | `baterie-sanita-obklad-dlazba-radiatory` | Bateria_sanita_dlažba | 37 | 3 995,50 | 4 780,38 | 784,88 | 20 % | fixed 34, inherit 3 | 2 bez ceny, 6 mimo súčtu |
| 10 | `svietidla` | Svietidlá | 11 | 681,65 | 983,61 | 301,96 | 50 % | inherit 7, fixed 4 | 2 bez ceny |
| 11 | `dvere` | Dvere | 14 | 2 376,39 | 2 739,80 | 363,41 | 25 % | fixed 5, own 4, inherit 4, list 1 | — |
| 12 | `drez-bateria-a-vybavenie-kuchyne` | Drez a bateria | 3 | 544,46 | 653,35 | 108,89 | 20 % | inherit 3 | — |
| 13 | `vstavany-nabytok` | Vstavaný nábytok | 20 | 21 946,71 | 25 866,05 | 3 919,34 | 20 % | inherit 19, own 1 | 6 bez ceny |
| 14 | `elektrospotrebice` | Elektrospotrebiče | 7 | 2 277,48 | 2 798,58 | 521,10 | 25 % | own 4, inherit 3 | — |
| 15 | `calunenie` | Čalúnenie | 2 | 430,00 | 500,00 | 70,00 | — | own 2 | — |
| 16 | `mobiliar` | Mobiliár | 10 | 4 343,73 | 5 226,24 | 882,51 | 0 % | inherit 6, fixed 2, list 1, own 1 | — |
| 17 | `klimatizacie` | Klimatizácie | 36 | 0,00 | 0,00 | 0,00 | 10 % | inherit 36 | 6 bez ceny, 36 bez množstva |
| 18 | `rezijne-naklady` | Režijne náklady | 21 | 910,00 | 1 820,00 | 910,00 | 100 % | inherit 21 | — |

Zákazka: náklad 55 472,01 €, bez DPH **66 131,21 €**, DPH 15 210,18 €, s DPH **81 341,39 €**, zisk **10 659,20 €**; z toho réžia 1 820,00 € (zobrazuje sa zvlášť).

### Ako sa importuje (spoločné pravidlá)

- **Hlavička** je riadok s textom „množstvo“ v stĺpci množstva a má vždy dva riadky. **Sekcia** je podfarbený riadok pred hlavičkou s textom v stĺpci predmetu a bez množstva. **Položka** je každý neprázdny riadok medzi prvou hlavičkou a riadkom „CELKOVÁ SUMA bez DPH“.
- Každý hárok má iné stĺpce (matica písmeno → pole je v `excel.md` kap. 3). Spoločné polia idú do položky, ostatné (miestnosť, výrobca, materiál, rozmer, kód produktu, orientácia, typ, profesia) do voľných údajov položky.
- **Množstvo a nákup**: číslo; vzorec z konštánt sa vyhodnotí (Mobiliár `=3.426+2.934` → 6,36). Prázdne je `null`. V hárku Stavba_materiál znamená 0 € „bez ceny“, teda `null`.
- **Režim ceny** sa určí zo vzorca predajnej ceny: nákup × (1 + prirážka hárku) → `inherit`; iná prirážka → `own`; číslo zadané ručne → `fixed`; cenník − rabat → `list`.
- **Dodávateľ**: stĺpec položky, inak dodávateľ z hlavičky sekcie.
- **Texty pod tabuľkou**: „POZNÁMKA“ → poznámky, „TERMÍN“ → termín, „PLATOBNÉ PODMIENKY“ → splátky (`NN % udalosť`).
- **Súčty, DPH a Zhrnutie sa neimportujú.** Počíta ich engine z položiek; Excel slúži iba na kontrolu.

### Zaokrúhľovanie, pri ktorom sedí všetko naraz

- Riadok sa nezaokrúhľuje. Modul = zaokrúhlený súčet nezaokrúhlených riadkov (nie súčet zaokrúhlených sekcií: tak by Stavba vyšla 7 411,33).
- Zákazka = zaokrúhlený súčet **nezaokrúhlených** modulov (zo zaokrúhlených by vyšlo 66 131,20).
- Suma s DPH = nezaokrúhlený základ × (1 + sadzba), zaokrúhlená. Splátky sa počítajú z nezaokrúhlenej sumy s DPH.
- Predajná cena MJ sa neukladá, vždy sa počíta (už zaokrúhlenie na 4 miesta by dalo Stavbu 8 893,59). Prirážka sa ukladá na 10 desatinných miest (cieľ 9 000 € potrebuje 0,2143587…).

### Rozhodnutia k Excelu

| # | Zistenie | Rozhodnutie |
|---|---|---|
| E1 | **Batérie / sanita:** súčet hárku vynecháva sekciu „Vaňa / Batéria“ (riadky 41 – 45) a riadok 35. V ponuke chýba predaj 853,51 € (náklad 700,63 €). Nie je to v `chyby_v_exceli.md`. | Položky sa importujú, ale s príznakom **„mimo súčtu“** (`zapocitana: false`). Zlaté súčty zadania tak platia, položky sa nestratia a kontrola na ne upozorní. Či ich započítať, rozhodne rozpočtár jedným prepnutím (zákazka by potom bola 66 984,72 € bez DPH). Potvrdené 12. 11. 2026: vzor ostáva verný Excelu. |
| E2 | **Elektroinštalácia, riadok 29:** vzorec berie množstvo z vedľajšieho riadka, predaj je 30,80 € namiesto 15,40 €. | Importuje sa ako pevná cena 30,80 € (zhoda so Zhrnutím) s internou poznámkou o chybe vzorca. Potvrdené 12. 11. 2026: vzor ostáva verný Excelu. |
| E3 | Podlaha a Čalúnenie nemajú prirážku hárku (žiadna položka nededí); Okná a Mobiliár ju majú 0 %. | Kde hárok prirážku nemá, modul dostane predvolenú prirážku z Nastavení (20 %). Súčty to nemení. |
| E4 | Termín je v 11 hárkoch text („cca. 5 týždňov“). | Termín má okrem režimov dohoda / dátumy aj voľný text. |
| E5 | Klimatizácie: všetkých 36 položiek bez množstva a chýba 6 cien práce (nie 5, ako píše zoznam chýb). | Import s `null`, modul má stav „chýbajú množstvá“. |
| E6 | Seed Stavby sa zhoduje s Excelom (51 položiek, 9 sekcií). | Texty predmetov ostávajú v pôvodnom pravopise, poznámky v znení dizajnu („nie je“, „zárubne“, „Nivelácia“). |
| E7 | **Batérie / sanita, „Prahová lišta“** (Sanswiss ANNEA, miestnosť 1.08): nákup 400,99 € aj predaj 507,58 € sú rovnaké ako pri položke „Sprchové dvere posuvné“ o riadok vyššie – pravdepodobne skopírovaný riadok. Správnu cenu z Excelu nezistíme. | Hodnoty ostávajú ako v Exceli (zlaté súčty platia). Vo vzorovej zákazke na ostrej databáze má položka internú poznámku „Overiť cenu …“ (zapísaná operáciou 12. 11. 2026); nový seed ju nemá. |

---

## 4. Rozhodnutia k rozporom

Čísla R sú z `docs/analyza/dizajn.md` §9. Pravidlo: vzhľad a texty podľa dizajnu, logika a zlaté testy podľa zadania.

### Výpočty

| # | Rozpor | Rozhodnutie |
|---|---|---|
| R1, R2 | Prototyp má tri ukážkové riadky v inom stave (r25 prerušená väzba, r42 pevná cena, r94 vlastná prirážka). S nimi dá cieľ 9 000 € prirážku 21,48 % a zmena stien zmení 4 položky; zadanie žiada 21,44 % a 5 položiek. | Vzorová zákazka = Excel: všetky položky Stavby `inherit`, r25 naviazaná. Ukážkové stavy sú v testovacej fixtúre. Screenshot Stavby sa preto od artboardu líši v troch riadkoch (súčty sú rovnaké). |
| R3 | Splátky: prototyp 5 469,56 + 5 469,55, zadanie 5 469,55 + 5 469,56. | Podiel sa počíta z nezaokrúhlenej sumy s DPH, zaokrúhli sa, posledná splátka je zvyšok do zaokrúhlenej sumy. |
| R4 | Stavba: 8 893,58 + 2 045,52 = 10 939,10, ale suma s DPH je 10 939,11. | Základ a suma s DPH sa zaokrúhľujú z nezaokrúhleného základu; **DPH = suma s DPH − základ** (tu 2 045,53 €). Doklad vždy sedí a zlaté testy platia. |
| R5, R6 | Prototyp počíta vo float a pri nulovom náklade vracia 0. | decimal.js; prirážka a marža pri nulovom náklade `null`, v UI „—“. |
| R7 | Režim `list`: dizajn „predaj = cenníková cena“, starší prompt „predaj podľa prirážky“. | Podľa dizajnu: predaj = cenníková cena, nákup = cenník × (1 − rabat). |
| R8 | Počty „bez ceny“ sú v prototype natvrdo (20, 3), zadanie uvádza 46, 6, 2, 2, 1. | Počíta engine z dát. Rozcestník bude mať viac modulov s upozornením než artboard. **Rozcestník nahradený Konceptom 2 (KONCEPT-2 §7.1):** na rozcestníku počty bez ceny nie sú; počíta ich engine ďalej pre konfigurátor a Kontrolu pred odoslaním na obrazovke Ponuka. |
| R9 | Dedenie prirážky cez sekciu a projekt (starší prompt). | Podľa dizajnu: prirážka modulu + vlastná na položke. |
| R10, R11 | Výrazy výmer sú v prototype natvrdo; kódy výmer sa líšia. | Všeobecný bezpečný parser (+ − × /, zátvorky, čiarka aj bodka, bez `eval`, detekcia cyklu). Kódy: `steny`, `stropy`, `podlaha_laminat`, `dlazba`, `podlahy_spolu`, `obklad_120x60`, `mozaika`, `malba_zelena`, `malba_biela`. Názvy na obrazovke podľa dizajnu. |

### Trasy, štruktúra, assety

| # | Rozhodnutie |
|---|---|
| R12 | Trasy podľa Handoffu (`/`, `/modul/[kod]`, `/zhrnutie`, `/vymery`, `/zakazky`, `/novy`). Aktívna zákazka a verzia sú v cookie; `/zakazky/[id]` zákazku aktivuje a presmeruje na rozcestník. **Doplnené Konceptom 2 (KONCEPT-2 §4, §5):** pribudli `/ponuka`, `/sprava/…` (cenník, ceny, konfigurátory a `/sprava/konfiguratory/[kod]`, dodávatelia, číselníky, firma, používatelia, AI, história); `/zakazky/[id]` je **nahradené** detailom zákazky (verzie, vydané ponuky, posledné zmeny) – zákazku aktivuje až `/zakazky/[id]/otvorit`. |
| R13 | `/modul/[kod]` aj `/zhrnutie` sa z rozcestníka otvárajú v prekrytí (zachytená trasa), pri priamom otvorení URL fungujú samostatne. |
| R14 | Jedna aplikácia (`lib/…`), nie monorepo. |
| R15 – R17 | Assety `.webp` z balíka v `public/assets/ikony/` a `public/assets/maketa/`, cesty v jednej konštante. Textúra modelu sa načíta zvlášť (`flipY = false`, sRGB). |
| R18 | Zvýraznenie skupiny v 3D ako v prototype (kamera + štítok). |
| R19 | Kódy modulov: `stavba-praca`, `stavba-material`, `zdravotechnika`, `elektroinstalacia`, `podlaha`, `kamenarstvo`, `okna`, `kovovyroba`, `baterie-sanita-obklad-dlazba-radiatory`, `svietidla`, `dvere`, `drez-bateria-a-vybavenie-kuchyne`, `vstavany-nabytok`, `elektrospotrebice`, `calunenie`, `mobiliar`, `klimatizacie`, `rezijne-naklady`. Čísla 1 – 18 podľa hárku Zhrnutie. |
| R25 | Rozloženie stránok cez `md / lg / xl` (768 / 1024 / 1280), container queries iba pre vnorené prvky. |
| R26 | Téma podľa systému, voľba v cookie, `data-theme` nastavený pred hydratáciou. |

### Čo zadanie chce a dizajn nemá

| # | Rozhodnutie |
|---|---|
| R20 | Prihlásenie, Môj účet, Nastavenia (údaje firmy do PDF, DPH, minimálna prirážka, AI a limity) a Používatelia vzniknú z komponentov a tokenov dizajnu. Nastavenia vidí iba Admin. **Nahradené Konceptom 2 (KONCEPT-2 §4, §7.2):** Nastavenia sú časť Správa – Firma a ponuka (údaje firmy, logo, texty ponuky), Ceny a prirážky (DPH, prirážky, platnosť cien, rabaty), AI, Používatelia; Správu zapisuje iba Admin. |
| R21 | Text „DPH 23 %“ je dynamický podľa sadzby zákazky. Prepínač „Prenesenie daňovej povinnosti“ je v nastavení zákazky a v Zhrnutí. |
| R22 | PDF ponuka sa odvodí od náhľadu pre klienta (rovnaká štruktúra a typografia, A4). |
| R23 | Riadok „Pridať položku“ na konci sekcie a akcia v palete Ctrl K. |
| R24 | Znova (Ctrl+Shift+Z) a F2 iba klávesmi, bez nového UI. Zoskupenie, zmena poradia riadkov, hromadná prirážka a virtualizácia sú mimo tohto zadania (presun položky do inej sekcie pribudol neskôr – R58). |
| R27 | Hláška „Prototyp pozná príkaz…“ sa nahradí vecnou: „Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zaokrúhli predaj na 9 000 €“.“ Jediný vedome zmenený text dizajnu. |
| R28, R42 | Stavy, ktoré dizajn nemá (AI premýšľa, AI nedostupná, limit, ukladá sa, súbežná úprava, chyba siete), sú tiché riadky `role="status"` vo farbách `warn-soft` / `error-soft`. |
| R29, R36 – R38 | Podľa dizajnu: Prijať / Zamietnuť, stĺpce mriežky, „Doplniť cenu“, opravené texty poznámok. |
| R30 | Zoznam upozornení je všeobecný: bez ceny, bez množstva, prirážka pod minimom, súčet splátok, text v číselnom poli, chýbajúca súvisiaca položka. |
| R31 | Vypnutý modul: stlmená dlaždica s tlačidlom „Zapnúť“. |
| R33 | „Rozpracované“ = modul má aspoň jedno upozornenie (ako prototyp). **Nahradené Konceptom 2 (KONCEPT-2 §7.1):** dlaždica rozcestníka má stav „Nič nevybrané“ / „N položiek v ponuke“; upozornenia sú v konfigurátore a v Kontrole pred odoslaním. |
| R34 | Prehľad zákaziek: zoznam kariet podľa dizajnu, počet so skloňovaním. **Nahradené Konceptom 2 (KONCEPT-2 §5):** Zákazky sú evidencia s číslom, stavom, filtrami, hľadaním, archívom a detailom zákazky. |
| R35 | Sprievodca: polia ostávajú ako v dizajne, hodnoty ponúka `datalist` (typ: byt / dom / komerčný priestor; rozsah: kompletná / čiastočná / iba zariadenie; štandard: základný / stredný / vyšší). Pribudne pole Poznámka. |
| R40 | Náhľad pre klienta a PDF sa vykresľujú z objektu, ktorý nákup, prirážku ani zisk vôbec neobsahuje. Zostavuje ho server. |
| R41 | Asistent je vo všetkých moduloch (FAB a panel, kontrola, príkazy, návrhy cien a duchové riadky pre otvorený modul; texty s názvom modulu). |
| R43 | Pod 768 px začína prekrytie konfigurátora a Zhrnutia na 116 px (pod oboma riadkami navigácie), nie na 64 px: v prototype je tlačidlo „Rozcestník“ a hlavička panela asistenta trvalo pod druhým riadkom lišty. |
| R44 | Prístupný názov dlaždíc rozcestníka a riadkov tabuľky Zhrnutia je ich viditeľný text v poradí (WCAG 2.5.3), napr. „01 13,4 % zákazky Stavba – práca 8 893,58 € 4 bez ceny“; `aria-label` z dizajnu (Main:1444, Main:1492), ktorý viditeľný text neobsahoval, sa nepoužíva. Vzhľad bez zmeny. **Pri dlaždiciach nahradené Konceptom 2 (KONCEPT-2 §7.1):** dlaždica nemá sumu ani percento; prístupný názov je jej viditeľný text (číslo, názov, popis, stav). Pre riadky Zhrnutia platí ďalej. |
| R45 | Výmery zákazky: tlačidlo ⋯ na karte (úprava výrazu, odstránenie výmery) a „Pridať výmeru“ – operácie `vymera.*` potrebujú ovládanie; poskladané z prvkov dizajnu. |
| R46 | Sprievodca: pole „Názov zákazky“ pred založením (nová zákazka potrebuje názov, AI sa neposiela) a časť „Poradie krokov“ v pláne. PROMPT §6 poradie krokov nemenuje, žiada ho starší prompt (staršie zadanie, riadok 50) – doplnok plánu, dizajn ho nemá. |
| R47 | Náhľad pre klienta a PDF: sumy riadkov sa rozpočítajú na centy metódou najväčších zvyškov (`lib/klient/zaokruhlenie.ts`), aby súčet riadkov dal súčet sekcie z enginu; riadok sa preto môže líšiť o 0,01 € od samostatne zaokrúhlenej hodnoty (napr. 130,81 € namiesto 130,80 €). Platí (12. 11. 2026 – zadávateľ nechal rozhodnutie na koordinátora): súčet riadkov v ponuke musí dať súčet sekcie. |
| R48 | Stavba: „Pridať poznámku“ a „Pridať splátku“ (riadok ako „Pridať položku“, R23), odstránenie krížikom (ghost + ikona ako Zavrieť) a viacriadkové pole udalosti splátky (písmo, riadkovanie a zalomenie ako text pod podielom v dizajne). Sprievodca: tiché riadky upozornení nad plánom (R28), čo sa z odhadu nedá určiť. |
| R49 | Jeden generický konfigurátor pre všetkých 18 modulov (`KonfiguratorModulu`, `KonfiguratorProvider` s kódom modulu): rovnaká lišta (prirážka, Interné / Pre klienta, Späť), mriežka so stĺpcami Stavby (Množstvo · Nákup / MJ · Predaj / MJ), sekcie, detail riadku s režimom ceny, duchové riadky, Poznámky, Termín, Platobné podmienky, náhľad Pre klienta a asistent. Stavba je jeho inštancia, nie osobitná vetva; zástupný blok modulov 2 – 18 (Main:663 – 668) sa nepoužíva. Artboard pre moduly 2 – 18 nie je – platí vzor Stavby 1 : 1 (triedy, texty, rozostupy). **Doplnené Konceptom 2 (KONCEPT-2 §3):** predvolený pohľad každého konfigurátora je **Konfigurátor** (kroky a výber z cenníka); mriežka opísaná tu je pohľad **Tabuľka** (`docs/moduly/stavba.md`). |
| R50 | Pás „Výmery bytu“ sa zobrazí iba v module, ktorý má aspoň jednu položku s väzbou na výmeru (vo vzorovej zákazke iba Stavba); počíta sa z obchodu, takže sa objaví s prvou väzbou a zmizne s poslednou bez obnovenia stránky. Väzbu vytvára rozpočtár v detaile riadku (R53). |
| R51 | Predvolene sú otvorené sekcie s upozornením (ako v Stavbe, Handoff:188) – sekcia s položkou, ktorú hlási engine (bez ceny, bez množstva, mimo súčtu, prirážka pod minimom, chybná väzba); ak modul žiadnu takú nemá, otvorí sa prvá sekcia. **Od Konceptu 2 (KONCEPT-2 §3)** platí pre pohľad Tabuľka; pohľad Konfigurátor otvorí prvý krok. |
| R52 | Skoky fungujú pre každý modul: paleta Ctrl K hľadá položky všetkých modulov („Položka · Dvere“) a otvorí správny modul na riadku; „Zostáva doriešiť“ na rozcestníku otvorí modul na prvej položke s upozornením (bez ceny alebo bez množstva; focus do Množstva, ak chýba, inak do Nákup / MJ); Výmery skočia na naviazanú položku v jej module; „Doplniť cenu“ a ďalšia položka bez ceny fungujú v každom module. Štítok stavu v hlavičke („N položiek bez ceny“ aj „chýbajú množstvá“) je tlačidlo na ďalšiu položku s upozornením. **„Zostáva doriešiť“ na rozcestníku nahradené Konceptom 2 (KONCEPT-2 §7.1):** rovnaký skok robí „Doplniť“ v Kontrole pred odoslaním na obrazovke Ponuka; ostatné skoky platia (Výmery aj s návratom „Späť do konfigurátora“). |
| R53 | Väzbu množstva na výmeru vytvára rozpočtár v detaile riadku v každom module: výber z výmer zákazky (zadané aj odvodené, s hodnotou a jednotkou), zrušenie tým istým výberom („Bez väzby“). Rezerva na materiál sa rieši odvodenou výmerou (výraz), nie koeficientom pri položke. |
| R54 | Ďalšie údaje položky z hárkov Excelu (miestnosť, výrobca, materiál / popis, typ, orientácia, rozmer, kód produktu, profesia; `lib/konfigurator/udaje.ts`) nie sú nové stĺpce mriežky: zobrazujú sa ako tichý riadok pod názvom položky a upravujú sa v detaile riadku; každý modul má polia svojho hárku. Vidí ich aj klient (náhľad Pre klienta a PDF). Interné kľúče (`cislo`, `blok`, výrazy), dodávateľ, interná poznámka a nákup sa ku klientovi nedostanú. Kde je v Exceli v stĺpci výrobca tá istá firma ako dodávateľ (INCON, Rendl, LED Eco), klient ju vidí ako výrobcu – je to značka výrobku a v Exceli ju videl tiež; dáta sa neupravujú. |
| R55 | Farba textu skupiny Interiér vo svetlom režime (`--color-interier-ink`) je o odtieň tmavšia než v `rozpocet.css` (#0B7F5A má na `card-2` 4,39 : 1 a na `--g-soft` 4,43 : 1): použije sa najbližší odtieň s kontrastom aspoň 4,5 : 1 na oboch podkladoch, v celej aplikácii (jedna farba skupiny všade). Vedomá odchýlka od dizajnu kvôli WCAG 2.2 AA. |
| R56 | Ukážkový príkaz asistenta na cieľovú sumu sa mimo Stavby riadi súčtom otvoreného modulu (okrúhla suma blízko jeho predaja); v Stavbe ostáva text dizajnu. Ukážka na cieľovú sumu sa použije iba vtedy, keď ju engine vie dosiahnuť prirážkou modulu najviac 100 %; inak (aj pri nulovom predaji) sa ukáže príkaz na prirážku („zvýš prirážku na N %“) a v module, kde prirážku modulu nededí žiadna položka, „pridaj položku Doprava“. |
| R57 | Sekcie sa dajú spravovať ručne (operáciu `sekcia.pridaj` doteraz volala iba AI, `sekcia.uprav` a `sekcia.odstran` nemali ovládanie): „Pridať sekciu“ pod zoznamom sekcií a v prázdnom module, v tele sekcie vedľa „Pridať položku“ tlačidlo ⋯ (v stĺpci ⋯ riadkov, ponuka ovládaná ako menu) s „Premenovať sekciu“ a „Odstrániť sekciu“; „Pridať sekciu“ je aj akcia palety Ctrl K. Hlavička sekcie ostáva podľa dizajnu. Odstránenie neprázdnej sekcie žiada potvrdenie a je jeden krok histórie (Späť vráti sekciu aj položky). Poradie sekcií sa ručne nemení. |
| R58 | Detail riadku má „Odstrániť položku“ (jeden krok histórie) a pri module s viac sekciami „Presunúť do sekcie“. Dizajn ich nemá; operácie `polozka.odstran` a `polozka.presun` inak nemali ovládanie. |
| R59 | **Koncept 2** (12. 11. 2026, po odmietnutí mriežky zadávateľom): konfigurátor skladá ponuku výberom z cenníka firmy, Tabuľka je druhý pohľad; pribúda Správa (cenník, dodávatelia, číselníky, konfigurátory, história zmien), evidencia zákaziek a obrazovka Ponuka. Záväzné zadanie je `docs/KONCEPT-2.md`; kde sa bije so staršími riadkami tejto tabuľky, platí ono. |

---

## 5. Architektúra

### Vrstvy

```
prehliadač   komponenty → lib/store (stav modulu, história) → lib/kalkulacia (živé súčty)
                                   │ operácie (optimisticky)
server       server actions → lib/operacie (validácia Zod, aplikovanie) → lib/db (transakcia, verzia riadku, AuditLog)
             lib/ai (Claude, iba návrh operácií) ─┘        lib/export (PDF, XLSX) ← objekt pre klienta
```

### Operácie – jediný spôsob zmeny dát

Ručná úprava bunky, Späť, prijatý AI návrh aj plán sprievodcu sú zoznam operácií (`polozka.uprav`, `polozka.pridaj`, `polozka.odstran`, `vymera.uprav`, `modul.uprav`, `zakazka.uprav`, …). `lib/operacie` má Zod schémy a čistú funkciu, ktorá operáciu aplikuje na stav a vráti aj inverznú operáciu. Vďaka tomu:

- klient ukáže zmenu okamžite a engine prepočíta súčty,
- server uloží dávku v jednej transakcii, skontroluje verziu riadku (pri konflikte vráti, kto a kedy riadok zmenil) a zapíše AuditLog so zdrojom „ručne“ alebo „AI“,
- AI nikdy nezapisuje: vráti operácie, engine z nich spočíta rozdiel (stará → nová hodnota, rozdiel v €) a zapíše sa až po Prijať,
- Späť je inverzná dávka; plán sprievodcu je jedna dávka, teda jedno Späť.

### Engine (`lib/kalkulacia`, čisté funkcie, 100 % pokrytie)

`vyhodnotVymery` (parser výrazov, závislosti, cykly) · `vypocitajPolozku` · `vypocitajModul` (sekcie, náklad, predaj, zisk, prirážka, marža, upozornenia) · `vypocitajZakazku` (moduly, réžia zvlášť, základ, DPH, suma s DPH) · `splatky` · `prirazkaPreCiel` (cieľový predaj alebo zisk) · `format` (sk-SK). Riadok sa nezaokrúhľuje, zaokrúhľuje sa až súčet (ROUND_HALF_UP).

### Dáta (PostgreSQL, Drizzle)

Zákazka → VerziaRozpočtu (odoslaná je uzamknutá, nová zmena = nová verzia, porovnanie verzií) → Modul → Sekcia → Položka; Výmera a Miestnosť na verzii; Katalóg s históriou cien, Dodávateľ, Výkres, AuditLog, AI návrhy a spotreba, Nastavenia, používatelia a relácie (Better Auth) s rolami Admin, Rozpočtár, Len na čítanie.

### Bezpečnosť

Všetko za prihlásením (kontrola na serveri v každej trase a akcii, nie iba v middleware). CSP s nonce posiela aplikácia, ostatné hlavičky nginx. Obmedzenie pokusov o prihlásenie. Tajomstvá iba v `.env`. Modelu sa neposiela meno, adresa ani kontakty klienta.

---

## 6. Plán práce

Naraz bežia najviac traja, lebo server je zdieľaný.

| Fáza | Obsah | Výstup na kontrolu |
|---|---|---|
| 0 | Otázky, kontrola servera, doména, databáza, rozbory, kostra projektu, referenčné screenshoty | tento dokument |
| 1 | Engine so zlatými testami, operácie, importér Excelu s testom súčtov · súbežne schéma DB, migrácie, prihlásenie a roly · súbežne shell, základné prvky UI, hooky animácií | testy na cent, prihlásenie |
| 2 | Dátová vrstva (načítanie, ukladanie operácií, audit, seed vzorovej zákazky) · rozcestník s 3D maketou, prechodom a animáciami · služba systemd a skript nasadenia | **odkaz na rozcestník na doméne** |
| 3 | Konfigurátor Stavba (kompletný) · moduly 2 – 18 (hlavička a súčty), Zhrnutie, Výmery, Zákazky · Nastavenia, Používatelia, Môj účet | Stavba na doméne |
| 4 | AI: nástroje, poradca, kontrola súvislostí, návrhy cien, sprievodca, generovanie textov, limity, evaluácie | asistent a sprievodca |
| 5 | PDF a XLSX export, zálohy s vyskúšanou obnovou, `docs/NASADENIE.md` | ponuka v PDF |
| 6 | Celý tok v Playwrighte, porovnanie screenshotov 1440 / 1024 / 390 vo svetlom a tmavom režime, Lighthouse, opravy | záverečný zoznam |

---

## 7. Čo potrebujem od zadávateľa

Nič z toho prácu neblokuje.

1. **Rozhodnutie k dvom ďalším chybám Excelu** (E1, E2): Batérie / sanita majú v ponuke o 853,51 € nižší predaj, než dávajú položky; Elektroinštalácia má jeden riadok o 15,40 € vyšší. Aplikácia zatiaľ drží čísla Excelu a na oba prípady upozorňuje.
2. **Údaje firmy** sa vyplnia v Nastaveniach po nasadení; dovtedy sú v PDF zástupné texty.
3. Voliteľne prístup na **Hetzner Storage Box** pre zálohy mimo servera a slovo k oprave **fail2ban** (spadnutý od 7. 11.).

Kľúč `ANTHROPIC_API_KEY` je vložený a overený (11. 11. 2026).
