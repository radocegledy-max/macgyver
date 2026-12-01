# MacGuyver (v repozitári „Rozpočet v2“) – pravidlá pre vývoj

Interná aplikácia, ktorá nahrádza Excel rozpočet firmy na rekonštrukcie a zariadenie bytov. Celé UI, hlášky, e-maily, komentáre v kóde a správy commitov sú po slovensky.

## Čo si prečítať

| Súbor | Na čo |
|---|---|
| `docs/VZHLAD-B.md` | **záväzné zadanie vzhľadu, rámu a výberu položiek** (tmavý bočný panel, záložky sekcií, tabuľka položiek; §6 rozhodnutia pri stavbe) |
| `docs/dizajn/koncept-3/smer-b.png`, `smer-b.dc.html` | **vybraná predloha vzhľadu** (obrázok a jeho zdroj) |
| `docs/KONCEPT-3.md` | **záväzné zadanie postupu a funkcií** (sprievodca: Zákazky → Konfigurátory → Výmery → Skladanie → Ponuka); jeho §2, §3 a §4.4 nahrádza VZHLAD-B |
| `docs/AGENT.md` | **návrh a stav agenta** (panel Agent na každej obrazovke, skripty firmy, poradie skript → pravidlo bez AI → AI, zvyklosti; §9 odchýlky) |
| `docs/KONFIGURATOR-DYNAMICKY.md`, `docs/dizajn/konfigurator-dynamicky/` | **záväzný návrh dynamického konfigurátora** (konfigurátor s definíciou – dnes 01 Stavba – práca: miestnosti, dlaždice, voľby, generované riadky, Dlaždice a voľby v Správe) a schválená ukážka so snímkami |
| `docs/KONFIGURATOR-MATERIAL.md` | **návrh a stav konfigurátora 02 Stavba – materiál** (materiál z prác 01: skupiny, spotreba, väzba 01 → 02, Správa; §11 rozhodnutia, §12 odchýlky pri stavbe) |
| `docs/KONFIGURATOR-ZDRAVOTECHNIKA.md` | **návrh a stav konfigurátora 03 Zdravotechnika** (veci po miestnostiach: kusy, „Inde“, riadky montáže, prepis ceny podľa položky, odporúčanie z iného konfigurátora, Správa, agent; §10.1 rozhodnutia, §11 odchýlky pri stavbe) |
| `docs/KONFIGURATOR-ELEKTROINSTALACIA.md` | **návrh a stav konfigurátora 04 Elektroinštalácia** (mriežka miestnosti × veci, zvyčajné počty, číslo pravidla v zákazke, deliteľ, zlúčené riadky, predaj podľa cenníka s vlastnou prirážkou položky – migrácia 0017; §10.1 rozhodnutia, §11 odchýlky pri stavbe) |
| `docs/KONFIGURATOR-PODLAHA.md` | **návrh a stav konfigurátora 05 Podlaha** (karty výrobkov z cenníka, rezerva výskytu, podložka v baleniach, lišty z obvodu, prepojenie na pokládku v 01, údaje výrobku do ponuky, Správa, agent; §10.1 rozhodnutia, §11 odchýlky pri stavbe) |
| `docs/KOLO-K25.md` | **kolo k25**: materiál zo spotreby, ceny dodávateľa a kúrenie (pripomienky zadávateľa 1. 12. 2026) – rozhodnutia R1 – R10 (§1): cenníkové ceny zadávané s DPH (nastavenie firmy, migrácia 0018, import „S DPH“), marža pri prirážke, cena z cenníka ako nákup (`cennikAkoNakup`), riadok v jednotke spotreby (`riadokV`), číslo pri práci s rozsahom (`cisloPrace`, min / max / návrhy), raster SDK, radiátor z výkonu (`vykonNaM3`, pásma objemu a výkonu), polia pri každej dlaždici (R8), doplnenie obsahu do aktívnej revízie (`lib/data/jadro/doplnenie`); §3 odchýlky B1 – B4, §5 fáza C (návrat na k24 so `scripts/db/navrat-k25.sql`) |
| `docs/KOLO-K24.md` | **kolo k24**: šiesty prechod očami – nový človek a správca do hĺbky (36 nálezov, §4): koniec prihlásenia nestratí prácu (server action nepresmeruje, stav `neprihlaseny`, prihlásenie v novej karte), vzor firmy, adresa pri dočasnom hesle, našepkávanie klienta, „správca“; dve kúpeľne („Pridať to isté aj do …“), oznam vypnutia so sumou, dlaždica medzi pôvodnými, druh vlastnej miestnosti, pás miestností pri 390, voľná zhoda podľa dĺžky, prázdny konfigurátor = najnovšia podoba; editor bez predvolieb, položka iného konfigurátora s cenou „tu“; sekcie, Zvyklosti bez položiek dlaždíc, import s „09“ a budúcou cenou, údaje firmy „koho sa týka“ + Vrátiť, logo WebP; §3 odchýlky B1 – B4, §5 fáza C (stráž v každej server action – test a živá skúška) |
| `docs/KOLO-K23.md` | **kolo k23**: piaty prechod očami mimo stola a za správcu (35 nálezov, §4) – bez signálu (samo-uloženie, stav pri lište), dvaja naraz (čerstvý stav, konflikt ako oznam, „upravoval aj“, „Otvoriť verziu N“), rozmer v cm, náhľad ako papier, „vypnutý“; súvislosť a zvyklosť pridajú vec tam, kde vznikla, vlastná položka zo súvislosti, jeden beh agenta naraz; súčasti s podmienkou, plochy v inom konfigurátore, ceny v zákazke („Načítať všetky“), prenesenie DPH v Kontrole; Správa – import voči dnešnej cene, Vrátiť ceny a importu, premenovanie sekcie v definícii, parameter bez účinku; §3 odchýlky B1 – B4, §5 fáza C |
| `docs/KOLO-K22.md` | **kolo k22**: štvrtý prechod očami (celá zákazka od nuly – 23 nálezov, §4); skript v inej zákazke s kusmi po miestnostiach (pole `miesta`), „pridaj“ pripočíta, skript zo zvyklosti a dlaždice, vypni otvorený konfigurátor, slovosled; editor bez predvoleného textu a predoznačenia (názov riadku za dlaždicou, `bezPredvolenej`), Zvyčajné počty ľudsky, cenník pri 390, rozpis nákladu AI; najnovšia verzia zo zoznamu a pás „Otvoriť verziu 2“, termín ako v PDF, čísla 01 – 18 a „6. zo 17“, porovnanie pri 390, jedno meno súboru; ručná miestnosť iba pri výbere do izieb, kam vec išla, kontrola prívodu a podhľadu klimatizácie; §3 odchýlky B1 – B4, §5 fáza C |
| `docs/KOLO-K21.md` | **kolo k21**: tretí prechod očami (Správa do hĺbky – 30 nálezov, §4) a nestály test histórie (príčina v ráme – kontexty po hydratácii); editor konfigurátora (otázka pri „Upraviť v cenníku“, vety o dopade na rýchle štarty), Sekcie ponuky a bez Zostáv, kód šablóny miestnosti z názvu, premenovanie v importe, História zmien s rozdielom, ručná miestnosť v štarte, Čitateľ; §3 odchýlky balíkov T, B1 – B3, §5 fáza C |
| `docs/KOLO-K20.md` | **kolo k20**: druhý prechod očami nad dátami firmy (24 nálezov, §4) – import pôvodného zošita, sprievodca so vzorom s dlaždicou a odhad zo zapnutých, odoslanie a „Vytvoriť novú verziu“ v Skladaní a Výmerách, pásy prác bez miestností a s 0 ks, agent „odober“ bez vypnutia iného konfigurátora, Správa (skripty, miestnosti, tabuľky podľa šírky); §3 odchýlky balíkov, §5 fáza C |
| `docs/KOLO-K19.md` | **kolo k19**: prechod očami nad dátami firmy (23 nálezov, §4) a dorobky agenta – štart aj podľa názvu (S1), agent a pôvodné položky (S2); §3 odchýlky balíkov, §5 fáza C |
| `docs/KOLO-K18.md` | **dorobky kola k18**: agent odoberie a zmení bez AI, spätná súvislosť prepojení, štarty povedia, čo nepridajú, „Vrátiť“ z oznamu = krok späť, panel Agent pri 768 – 1 279 px, XLSX 06 – 18; §4 fáza C |
| `docs/KOLO-K17.md` | **konfigurátory 06 – 18 (kolo k17)**: rozhodnutia K1 – K11, zjednotené schopnosti jadra U1 – U28, odchýlky pri stavbe po balíkoch; návrhy skupín `docs/KONFIGURATOR-SANITA.md` (09), `-KLIMATIZACIE.md` (17), `-OKNA-DVERE.md` (07, 11), `-SVIETIDLA-KUCHYNA.md` (10, 12, 14), `-VYROBKY.md` (06, 08, 13, 15, 16), `-REZIA.md` (18) |
| `docs/dizajn/koncept-3/navrh-sprievodca.dc.html` | schválená predloha postupu a textov (vzhľad nahradil smer B) |
| `docs/KONCEPT-2.md` | dáta a pravidlá (Správa, cenník, konfigurátor ako výber z cenníka, ponuka a verzie) |
| `docs/ANALYZA.md` | rozhodnutia, architektúra (rozhranie prekonal Koncept 3) |
| `docs/analyza/excel.md`, `excel-sucty.json`, `excel-mapovanie.json` | rozbor Excelu, zlaté súčty, mapovanie importu |
| `docs/dizajn/artboardy/` | pôvodný dizajn prototypu – **iba história**, vzhľad a cestu nahradil Koncept 3 |

Pri rozpore platí: Vzhľad B a jeho predloha pre vzhľad, rám a výber položiek, Koncept 3 pre postup, texty a funkcie, pôvodné zadanie pre logiku a zlaté testy, staršie dokumenty len tam, kde prvé mlčia. Každý rozpor, ktorý nie je rozhodnutý v `docs/VZHLAD-B.md`, `docs/KONCEPT-3.md` alebo `docs/ANALYZA.md`, nahlás koordinátorovi a nerozhoduj ho potichu.

## Server je zdieľaný a ostrý

Na tomto stroji bežia ďalšie produkčné weby (ESPRO, Drevessio a iné). Preto:

- Pracuj iba v `/home/obrazkovo/MacGuyver` (prípadne vo svojom worktree), v `/srv/macguyver` a vo svojom scratch priečinku.
- **Nikdy** nemeň nginx, Hestiu, systemd, cron, firewall, SSH ani iné weby a databázy. Nič neinštaluj do systému (`apt`, `npm -g`, `corepack enable`). Ak niečo také treba, napíš to koordinátorovi.
- Ťažké príkazy (build, testy, Playwright) spúšťaj s nízkou prioritou: `nice -n 15 …`. Nespúšťaj ich viac naraz.
- Po sebe vždy ukonči vývojový server aj prehliadače, ktoré si spustil.

## Prostredie

```bash
export PATH=/opt/node22/bin:$PATH                       # Node 22
export PLAYWRIGHT_BROWSERS_PATH=/srv/macguyver/browsers # spoločné Chromium (testy aj PDF)
corepack pnpm <príkaz>                                  # pnpm (verzia z package.json), nie globálne
```

- Porty: **3310 a 3311 sú produkcia – nedotýkať sa.** Vývoj a testy iba na `127.0.0.1:3320–3329` (svoj port dostaneš v zadaní).
- Databáza: `DATABASE_URL` je ostrá databáza `macguyver`, `DATABASE_URL_TEST` je `macguyver_test`. Testy smú zapisovať iba do testovacej. Iné databázy na serveri sú tabu. Triedenie textu je `C.UTF-8`; kde treba slovenské poradie, použi `COLLATE "sk-x-icu"`.
- `.env` je mimo gitu a obsahuje tajomstvá: nevypisuj ho, necituj ho v správach ani v logoch. Nové premenné pridaj do `.env.example` (bez hodnôt) a nahlás koordinátorovi.
- Časové pásmo servera je UTC a nemení sa. Aplikácia počíta a zobrazuje čas v `Europe/Bratislava`.

## Technológie

Next.js (App Router, Server Components, Server Actions) · TypeScript strict · Tailwind CSS v4 · PostgreSQL 16 + Drizzle ORM · Better Auth · decimal.js · Zod · @anthropic-ai/sdk · Playwright (testy aj PDF) · ExcelJS · Vitest. (anime.js a three.js s 3D maketou Koncept 3 zrušil.)

Vždy najnovšia stabilná verzia. Viaceré vyšli po tom, čo si sa učil – API si over v oficiálnej dokumentácii alebo v `node_modules`, nehádaj z pamäti.

## Štruktúra (jedna aplikácia, nie monorepo)

```
app/            layout, globals.css (tokeny Vzhľadu B), pisma (Manrope), not-found, error, (rozpocet)/…, (ucet)/prihlasenie, api
components/     ui (prvky) · ram (bočný panel, mobilná lišta so zásuvkou, prvý riadok obsahu, spodná lišta) · zakazky
                  (k20: `NovaVerzia.tsx` – `useNovaVerzia`, `TlacidloNovejVerzie`: „Vytvoriť novú verziu“ v páse odoslanej
                  verzie v Skladaní a vo Výmerách, ten istý čin ako Ponuka; ponúkne ho shell `ZakazkaShellu.novaVerzia`)
                · vyber-konfiguratorov (krok 1)
                · vymery (krok 2) · miestnosti (editor miestností zákazky – krok 2 aj konfigurátor)
                · modul (krok 3 skladanie a tabuľka; modul/dynamicky = dynamický konfigurátor – kolo k19: veta
                  o pôvodných položkách pri štartoch, `PasNovejMiestnosti`, „bez množstva“ v lište a Rozpočte naživo) · ponuka (krok 4;
                  k19 riadok „Zaokrúhlenie“ a Čitateľ „Ukázať“) · miestnosti (k19: čipy šablón ostanú otvorené,
                  oznam „Pridaná miestnosť“ iba kým je jeho krok posledný)
                · agent (panel Agent) · asistent (časti Skladania v paneli Agent)
                · sprava (aj sprava/konfiguratory/definicia – Dlaždice a voľby, sprava/firmy – Firmy a ponuka,
                  sprava/agent – Správa → Agent; k20: `BoxTabulkySpravy.tsx` – `BoxTabulky` Správy s náznakom posunu,
                  stĺpce podľa šírky boxu (container query), `className` ide na obal; `ciselniky/znacky.ts` – značky
                  miestností ľudsky `nazovZnacky`, technický kód = názov bez diakritiky `kodZNazvu` – zoznam, čipy
                  aj História zmien; vety krokov skriptov s vecami `vetaKrokuSpravy(…, veci)` z aktívnych definícií;
                  k21: `konfiguratory/zalozky.ts` – `zalozkyKonfiguratora(maDefiniciu)` (konfigurátor s dlaždicami bez Zostáv,
                  „Sekcie ponuky“ namiesto „Kroky“; kľúč adresy `kroky` ostáva, `?zalozka=zostavy` presmeruje),
                  `NastavenieKonfiguratora.maDefiniciu`; cenník: import ponúkne pár „Premenovať X na Y?“ (iba súbor so stĺpcami
                  Sekcia a MJ – tvar exportu, aj CSV; nič predoznačené), zmenená cena s nezmeneným „Platí od“ = dnes; História
                  zmien – rozdiel časti definície („odstránená voľba Laminát“, „posunutý krok“), bez starej hodnoty iba nová
                  (bez šípky), filter „Zmazané zákazky“ iba keď také záznamy sú (`ENTITY_ZAKAZIEK` v `lib/sprava/vstupy.ts`))
                · sprava k22: `definicia/upravy.ts` – `premenujDlazdicu` / `nazovRiadkuIdeZaDlazdicou` (prvý text šablóny
                  názvu riadku ide za názvom dlaždice, kým ho admin neprepíše), `premenujKrok` (otázka za názvom kroku),
                  `novyOdpocet` / `bezDlazdiceOdpoctu` / `zmenDlazdicuOdpoctu` / `popisOdpoctu` (nový odpočet bez dlaždice,
                  popis za dlaždicou), `chyby.ts` – `CHYBA_SEKCIE_KROKU`, `CHYBA_DLAZDICE_ODPOCTU` (nový krok bez sekcie a
                  odpočet bez dlaždice sa neuložia), nový parameter s cenou `bezPredvolenej: true` („žiadna – vyberie
                  rozpočtár“; `dlazdicaK17` ho už nepovažuje za pole k17); Zvyčajné počty značkami ľudsky (`nazovZnacky`);
                  cenník pod 600 px boxu „predaj … / MJ“ pod názvom; AI a kredit – `textNakladuAi(naklad, rozpis)`
                  a `textStatistiky(s, rozpis)` (nadpis netvrdí opak rozpisu – fáza C)
                · nastavenia · pouzivatelia · ucet · sprievodca · shell (obchod, paleta, téma; k21 T: register palety
                  `vytvorRegisterPalety` mimo hodnoty kontextu, téma `useTema()`, Agent `useModalnyAgent()` – pravidlo
                  o kontextoch rámu nižšie)
                · vies (PoleIcDph – IČ DPH s „Overiť vo VIES“ pri firme, dodávateľovi a klientovi)
                · k22: `zakazky/NovaVerzia.tsx` – `TlacidloNovsejVerzie` („Otvoriť verziu 2 (rozpracovaná)“ v páse staršej
                  verzie – krok 1, Výmery, Skladanie cez `StavUkladania`, Ponuka; aktivuje najnovšiu a ostane na obrazovke);
                  `ram/kroky.ts` – `predponaKontextuSkladania` („Skladanie · 07 Okná“), `kratkyKontextSkladania` („6. zo 17“),
                  `susediaKonfiguratora` (Späť / „Ďalej: Okná“ aj na obrazovke vypnutého konfigurátora); číslo 01 – 18 na
                  dlaždici kroku 1; `modul/dynamicky/RychleStarty.tsx` – pás štartov pod 768 px sa posúva iba s kartou na
                  ťuknutie (inak karty pod sebou – axe, fáza C)
                · k23: `ram/SynchronizaciaZakazky` (v `StavUkladaniaRamu`) – po `online` a návrate do karty uloží neuložené,
                  kým niečo čaká, `beforeunload`; pri prechode a návrate do karty čerstvý stav zo servera
                  (`nacitajStavZakazky` → `Obchod.prevezmiStav`, rám sa obnoví iba pri inej verzii / režime);
                  `ram/PasUkladania.tsx` – `RiadokUlozenia` („Neuložené (N) – bez pripojenia · Skúsiť znova“) a `OznamUkladania`
                  (hláška obchodu `[data-rz="hlaska-ukladania"]` – konflikt, „Vrátiť sa nedalo“, „Zapnuté · Vrátiť“) pri
                  spodnej lište, `PasUkladaniaSamostatny` na obrazovkách bez lišty (Ponuka, Tabuľka); `[data-rz="ukladanie"]` je
                  už iba pás verzie; `ram/stavZoServera.ts`, `UpravovaliAj` („Zákazku pred chvíľou upravoval aj používateľ …“),
                  `HlavickaRamu bezUprav` (náhľad – iba Hľadať); `ponuka` – náhľad je papier (`data-papier`, svetlé tokeny
                  v tme), `BodCienVPaneli` (bod cien aj v paneli Agent – fáza C), tiché body Kontroly (`NalezHlavicky.tichy`);
                  `zakazky/NovaVerzia.tsx` – `useOtvorNajnovsiu`; `miestnosti/miestnosti.ts` – `HRANICE_ROZMERU`,
                  `nezvyclajnyRozmer`, `vetaRozmeru`, `opravaRozmeru` („Dĺžka 148 m – nemysleli ste 1,48 m? · Opraviť“);
                  `modul/dynamicky/PasPlochInde.tsx` (karty iného konfigurátora bez plôch, „Otvoriť konfigurátor …“ na krok);
                  `sprava/cennik/formular.ts` – `vetaRozpracovanych`, `textVratenia`, `textBezZmeny`; `sprava/ciselniky/sekcie.ts`
                  – `vetaPremenovaniaSekcie`; `sprava/konfiguratory/definicia/ikony.ts` – `nazovIkony`
                · k24: rám `RamProvider({ email, vzor })` (`useEmailRamu`, `useVzorRamu` – pás vzoru firmy v `HlavickaRamu`
                  každej obrazovky VZOR-u), zásuvka pod 1 024 px bez pevnej výšky, ☰ „Otvoriť menu“; `zakazky/PoleKlienta.tsx`
                  (našepkávanie klientov z predošlých zákaziek – Nová zákazka, Údaje zákazky); `ucet/PrihlasenyVNovejKarte.tsx`
                  („Ste prihlásený – vráťte sa do pôvodnej karty …“); `ui/RiadokStavu` – `Hlasenie.dalsia` (druhý čin oznamu
                  pred Vrátiť); `modul/dynamicky/KontextDynamicky` – `MoznostiZmeny.cin`; `ponuka/KontrolaPonuky` – `druhy`,
                  `onDruh` (tichý bod „Kúpeľňa 2 a WC 2 nemajú to, čo …“); `miestnosti` – voľba druhu vlastnej miestnosti
                  (`druhyMiestnosti`, `zmenaDruhu`), zbalený `PasMiestnosti` pod 768 px; `modul/dynamicky/PasPrepojenia` – pod
                  768 px `PasPrepojeniaPohlad.kratko` (fáza C); `agent` – `VysledokAgenta.cin` („Pridať to isté“ po štarte
                  frázou – fáza C); `sprava/ciselniky/EditorRiadku` – `bezZmazania`; `sprava/firmy/texty.ts` – `textUlozeniaFirmy`,
                  `TEXT_VRATENIA_FIRMY`; `sprava/agent/texty.ts` – `vetaPoloziekDlazdic`; `sprava/cennik/formular.ts` –
                  `vetaBuducejCeny`
                · k25: `modul/dynamicky/PoleVykonu.tsx` („Potrebný výkon na m³“ s čipmi a Vrátiť); `sprava/ceny/marza.ts`
                  (`textMarze`, `textPrirazkyAMarze`, `percenta`, `marzaPola` – „prirážka 25 % · marža 20 %“, aj naživo z poľa)
                  a `MarzaPola.tsx`; `sprava/cennik` – prepínač „bez DPH / s DPH“ (`FormularCeny.sDph`, `vetaCenySDph`,
                  `vetaDphImportu`, `KontextCennika.dph`), predaj položky 02 ako zákazka (`PolozkaCennika.cennikAkoNakup`,
                  `KontextCennika.cennikAkoNakup` – fáza C); `sprava/konfiguratory/definicia/PoliaK25.tsx` (`CisloSRozsahom`,
                  `NavrhyCisla`, `CenaZCennikaDodavatela`, `PotrebnyVykon`); R8 „Ďalšie možnosti“ pri každej dlaždici – kde pole
                  je, rozhoduje uložená podoba súčasti a parametra; `sprava/historia/popisy.ts` – „Doplnenie podľa pripomienok
                  (k25) – …“ (operácia `sprava.doplnenie`)
lib/kalkulacia  čistý výpočtový engine (decimal.js), format.ts (sk-SK); konfigurator/ = generátor riadkov
                z volieb, miestnosti, ceny, odhady (100 % pokrytie); `zaokruhlenieSuctu` = riadok „Zaokrúhlenie“
                na obrazovke Ponuka (súčet z enginu mínus sumy na centy – kolo k19 B1); `odhad.ts` = odhad sumy
                sprievodcu zo zapnutých konfigurátorov (`odhadZCasti` nad `PlanSprievodcu.odhadSumy.casti`,
                `porovnanieSRozpoctom` – kolo k20 B1; server aj obrazovka ten istý výpočet); k25: `dph-cennika.ts` –
                `cenaBezDph` (cena s DPH ÷ (1 + sadzba) na 4 miesta, cenník ostáva bez DPH), `marza.ts` – `marzaZPrirazky`;
                konfigurator/ – `rasterMiestnosti` / `zakladSpotreby` (raster SDK), `nasaCena` / `cenaZCennika`
                (`cennikAkoNakup`), `hodnotaPasma` / `vykonNaM3Modulu` (pásma objemu a výkonu), `sumaNaJednotku`
                („vychádza X € na m²“), `mimoRozsahu` / `cislaMimoRozsahu`, `RezimCenyDefinicie` (piaty argument `poliaCeny`)
lib/store       stav zákazky na klientovi + história (Vrátiť zmenu, Ctrl Z); `Obchod.poslednyKrok()` / `StavObchodu.poslednyKrok`
                = id kroku navrchu histórie – oznam s „Vrátiť“ aj výsledok panela Agent si pamätajú svoj krok a kým je
                posledný, Vrátiť = krok späť (kolo k18 R4; hĺbka histórie na to nestačí). Kolo k23: `Obchod.ohlas(text)` =
                oznam s Vrátiť pri spodnej lište ľubovoľnej obrazovky (patrí poslednému kroku), `znacka()` + `prevezmiStav(stav,
                znacka, kto)` = čerstvý stav tej istej verzie (iba keď nič nečaká a od žiadosti sa nič nezmenilo; kroky Vrátiť
                nad entitou, ktorú zmenil iný, zahodí a povie to), `Ukladanie.zmeny` („Neuložené (N)“); hláška obchodu
                (aj konflikt) zanikne pri ďalšej zmene; Vrátiť / Znova po konflikte „Vrátiť sa nedalo: …“ – oznamy obrazoviek
                s Vrátiť idú cez `spat()` (nikdy vlastná spätná operácia), konflikt povie „… spravte ju znova“. Kolo k24:
                `StavUkladania` `neprihlaseny` (dávka ostane prvá vo fronte, ďalšie sa hromadia, pri lište „Prihlásenie
                skončilo – zmeny sa neuložili · Prihlásiť sa“ – `StavPriListe.prihlasit`)
lib/auth        stráže `straz.ts` – **server action nikdy nepresmeruje** (k24 a-A3): `vyzadujPouzivatela` v nej vyhodí
                `ChybaPrihlasenia`, `pouzivatelAleboNic` vráti `null` (zoznam / detail vráti prázdny výsledok), reláciu
                overí najprv v DB; `cesty.ts` – `adresaPrihlasenia(…, { koniec })`, `adresaPrihlaseniaVNovejKarte`,
                `parametrePrihlasenia`, `adresaAplikacie`; `hlasky.ts` – `KONIEC_PRIHLASENIA`
lib/data        server actions a čítanie DB; k23: `pritomnost.ts` – `nacitajStavZakazky` (čerstvý stav a kto zákazku
                pred chvíľou upravoval – `jadro/pritomnost.ts` z AuditLogu, 15 minút), `konfigurator.ts` – `cenyCennikaZakazky`
                (dnešné ceny konfigurátorov rozpracovanej verzie pre bod cien), `sprava/vratenie.ts` – „Vrátiť“ zmeny cenníka
                (cena, prirážka, import) podľa dávky = čas transakcie admina v AuditLogu (bez migrácie; nové položky zmaže,
                použitú v zákazke archivuje), `rozpracovaneZakazkyDb` („koho sa týka“, bez vzoru); `jadro/ukladanie.ts` –
                pole generovaného riadku bez zmeny na presnosť Histórie sa do AuditLogu nezapíše (b-C3); k24: `spolocne.ts` –
                `pouzivatelAkcie` (prihlásenie skončilo → odpoveď „Prihlásenie skončilo – prihláste sa znova.“; volajú ho
                `zapis`, `akciaAdmina` a pomocníci Správy a agenta), `vzor.ts` (`VZOR_ZAKAZKA_ID`, `jeVzorFirmy`,
                `STITOK_VZORU`, `VETA_VZORU` – bez závislostí, číta ho aj prehliadač), `klienti.ts` (`zoznamKlientov`,
                `navrhyKlientov`, `vetaPrevzatychKontaktov`), `zakazky.ts` – `klientiZakaziek`; `sprava/pouzitie-sekcie.ts`
                (kto posiela riadky do sekcie – nezmazateľná sekcia, veta deaktivácie), `sprava/podoba-zakaziek.ts`
                (`zakazkyNaStarejPodobeDb`), `sprava/vratenie.ts` – `rozpracovaneZakazkyFirmyDb`, `sprava/import.ts` –
                konfigurátor číslom („09“), aliasy dodávateľa, `RiadokImportuNovy.buduca`
                k25: `jadro/doplnenie/` – **doplnenie obsahu do aktívnych definícií** pri naplnení Správy (`doplnObsah`,
                plán `k25.ts` – iba pridá podľa id `k25-…`, hodnoty zo zoznamu iba kým sa rovnajú seedu, zmazané správcom
                nevráti – stopa v revíziách a Histórii; ukladá cez `ulozDefiniciuDb`, AuditLog `sprava.doplnenie` so zdrojom
                system; `naplnSpravu(…, BEZ_DOPLNENIA)` v testoch nad revíziou 1); `sprava/definicie.ts` – `castiDefinicie`:
                nové pole definície, ktoré sa má dať uložiť samo, musí byť v niektorej časti (k25 `cennikAkoNakup`,
                `vykonNaM3`); `sprava/cennik.ts` – `modulySCennikomAkoNakupDb`, `sprava/ceny.ts` – `dphCennikaDb`,
                `sprava/import.ts` – stĺpec „S DPH“ (`STLPEC_S_DPH`) a voľba `sDph`
lib/db          schéma Drizzle, dotazy, migrácie (k25: 0018 `nastavenia.zadanie_cien_s_dph`) (lib/data/sprava/definicie.ts – `castDoAuditu`: zápis poradia a kroku
                do AuditLogu nesie od k21 aj názvy krokov, štartov a dlaždíc; porovnanie častí ich neráta)
lib/operacie    Zod schémy operácií + ich aplikovanie (zdieľa klient, server, AI)
lib/pohlady     čisté pohľady obrazoviek (texty, zoznamy, súhra krokov); k22: `verzia.ts` – `STAV_VERZIE`, `NovsiaVerzia`,
                `textNovsejVerzie`, `vetaVerzieNaCitanie` (pás staršej verzie), `ZakazkaShellu.novsia` (najnovšia verzia, keď je
                otvorená staršia; zo `AktivnyRozpocet.verzia.najnovsia`) – vety „Zmeny sa robia v najnovšej verzii.“ pásu aj
                panela Agent; `ponuka.ts` – `terminVSuhrne`, `vetaTerminuVPonuke` (súhrn a rozbalenie Textov ponuky berú
                `textTerminu` – to isté ako PDF a XLSX); `zakazky.ts` – `skratkaVerzie`, `uzkyRiadokPorovnania` (porovnanie
                pod 768 px „v1 … → v2 … (rozdiel)“); k21: `ZakazkaShellu.lenCitanie` (Čitateľ – vety
                bez nemožného činu `vetaIbaNaCitanie`, `vetaIbaNaCitanieVymer`); k20: `ZakazkaShellu.novaVerzia` (posledná
                verzia odoslaná a rola s úpravou), `bezInternych` (porovnanie verzií bez zisku a nákupu, kým nie sú
                zapnuté interné údaje), `rozpracovanaVerzia` („odoslaná · rozpracovaná v2“); k23: `ponuka.ts` – `nalezCien`
                (bod „N položiek má v cenníku inú cenu (±X €) · Načítať všetky“ – Kontrola aj panel Agent), `oznamNacitaniaCien`,
                tiché body Kontroly (`NalezHlavicky.tichy` – prenesenie DPH pri SK IČ DPH `NALEZ_ZAPNUT_PRENESENIE`, nebrzdia
                „Ponuka je pripravená“), `chybaNakup` / `vetaChybaNakup` (z `lib/konfigurator/riadok.ts` – štítok a Kontrola
                tými istými slovami); `zakazky.ts` – `jeSlovenskeIcDph`
lib/konfigurator sekcie a riadky skladania, skoky na položku; dynamicky/ = definícia (zod), zosúladenie, strážca,
                akcie a pohľad dynamického konfigurátora; dynamicky/nepridane.ts = čo rýchly štart v zákazke nepridá
                a prečo (`nepridaneZoStartu`, `vetyNepridania` – karta, oznam aj panel Agent, kolo k18 R3);
                dynamicky/suvislosti.ts = súvislosti prepojení (`suvislostiModulu` – panel aj Kontrola pred
                odoslaním, `suvislostiSpatne` – spätná súvislosť iba v paneli, kolo k18 R2); kolo k19: **pôvodné
                položky** (riadky modulu bez `konfigKluc`) – `povodnePolozky` v dynamicky/pohlad.ts (počet a suma
                z enginu: veta nad štartmi, dovetok oznamu po štarte a po prvej dlaždici), súvislosti, pás prepojenia
                a odporúčania pri module s pôvodnými položkami netvrdia „chýba“ („V konfigurátore Okná sú pôvodné
                položky – skontrolujte tam …“, „… návrh sa pridá k nim.“); `NepridaneZoStartu.uz` = zapnuté karty
                prepojenia, ktorým štart nič nepridal („Už sú v zákazke“); `pasNovejMiestnosti` + `doplnMiestnostiVyskytov`
                (akcie.ts) = pás „Komora zatiaľ nie je v: …“ (miestnosť pridaná neskôr, jedna zmena); lišta a Rozpočet
                naživo „N bez množstva“ (`ZoznamRozpoctu.bezMnozstva`, skok na prvú); cena MJ v Rozpočte naživo ako PDF
                (na 4 miesta, potom `fpr`); kolo k20: **pás prác bez miestností** `pasBezMiestnosti` +
                `priradMiestnostiVyskytom` (A3 – skript alebo štart v zákazke bez miestností, po doplnení miestností
                „… nemajú miestnosti · Priradiť miestnosti“, predvolené miestnosti dlaždice, iba prvý výskyt, množina
                `iba` – pás sa neukáže pod rukou) a hneď pod ním **pás prác s 0 ks** `pasBezKusov` + `doplnKusyPodlaNavrhu`
                (fáza C – práce na kusy s návrhom „podľa okien“ po takom skripte: „… majú 0 ks · Doplniť podľa návrhu“);
                obe jedna zmena s Vrátiť, nič sa nedopĺňa samo; **jedno odporúčanie na dlaždicu** v kroku (B2 – to,
                ktoré pridá viac vecí; jedinečný kľúč `OdporucaniePohladu.kluc`); kolo k21: cena MJ súčasti a riadku
                `cenaMjNaObrazovke` (2 – 4 miesta ako Rozpočet naživo a PDF), `vetaPresunu` („Obklad 60 × 120 → Mozaika
                30 × 30“), ručná miestnosť bez druhu v štarte `vetaBezDruhu` (časť `bezDruhu` v `nepridaneZoStartu` – karta,
                oznam aj panel Agent); kolo k22: `druhyRucnejMiestnosti` / `rucneBezDruhu` (druh, aký by ručná miestnosť mohla
                mať – značky šablón, z ktorých každá je aspoň v dvoch šablónach; jeden zdroj pre štart aj agenta), veta pri
                počte z návrhu `vetaNavrhuBezDruhu` / `vetaBezDruhuVPocte`; `kam.ts` – `kamPridane`, `vetaKam`, `dovetokKam`,
                `textUz`, `vetaKamAgenta` (kam pás, odporúčanie, dlaždica aj agent vec dali a čo rovnakého druhu tam už je –
                „Kúpeľňa už má otočné dvere“); `poznamky.ts` – `konfiguratoryVTexte` (tichá veta menuje iný konfigurátor →
                „Otvoriť konfigurátor …“); `suvislostiPoznamok` v `suvislosti.ts` (kontrola prívodu a podhľadu podľa slovníka
                `POTREBY_POZNAMOK` v `lib/ai/suvislosti.ts`, súčasť `suvislostiModulu`); kolo k23: `riadok.ts` – `chybaNakup`,
                `STITOK_CHYBA_NAKUP`, `VETA_CHYBA_NAKUP`, `vetaChybaNakup`, `stitokBezNakupu` (riadok s predajom bez nákupu –
                výpočet sa nemení, „chýba nákup – bez neho sa riadok neráta“); `skoky.ts` – žiadosť `{ druh: 'vlastna', krok,
                nazov }` (formulár vlastnej položky s názvom zo súvislosti); `dynamicky/ceny.ts` – `nacitanieCien` (dnešné ceny
                do všetkých konfigurátorov jednou dávkou, čo sa zmení povie engine pred a po), `maInuCenu`; `dynamicky/
                plochy-inde.ts` – `operaciePreviazania` (karty iného konfigurátora z plôch práce sa po „Začať odznova“ / štarte
                naviažu na nový výskyt v tých istých miestnostiach), `bezPlochInde`, `dovetokPlochInde`; `dynamicky/pohlad.ts`
                – `stitokZdroja` („v cenníku už …“), `vyberyVzniku` (pás novej miestnosti iba pri naozaj pridanej); kolo k24:
                `dynamicky/druh.ts` – `chybajuceVDruhu`, `pridajToIste`, `vetaRovnakehoDruhu`, `tlacidloDruhu`, `oznamDruhu`
                (miestnosti rovnakého druhu bez vecí prvej – karta, oznam, Kontrola, panel); `dynamicky/podoba.ts` –
                `maObsahZDlazdic` (**jediný zdroj** „obsahu z dlaždíc“ pre obrazovku, strážcu, editor aj skript agenta),
                `bezObsahuZDlazdic`, `podobaKonfiguratora`, `vPodobe` (prázdny konfigurátor = najnovšia podoba, R8);
                `dynamicky/katalogy.ts` – `katalogyDlazdic`; `dynamicky/pohlad.ts` – `oznamZapnutiaDlazdice` („… teraz je
                v ponuke dvakrát“), `PasPrepojeniaPohlad.kratko` / `MAX_MIEN_PASU` (fáza C)
lib/sprava      server actions Správy (k23: `vratZmenuCennika(davka)` – „Vrátiť“ pri cene, prirážke a importe; import
                porovnáva s dnešnou cenou, starší export nahradí dnešnú; náhľad ukáže predaj pred a po); definicia/ = čisté úpravy definície pre editor Dlaždíc a volieb (k17.ts – polia
                kola k17, ukáže ich iba definícia, ktorá ich má – `maPoliaK17`; k21: `starty.ts` – `dopadZmenyNaStarty`,
                `vetaDopaduNaStarty` = veta pri odobratí voľby a skrytí dlaždice, ktoré štarty ju budú dávať inak, jadrom pred
                zmenou a po nej); `vstupy-miestnosti.ts` – kód novej šablóny miestnosti z názvu `kodNovejMiestnosti` (bez
                diakritiky, najviac 20 znakov, pri zhode „-2“; vytvára ho server, pole Kód vo formulári nie je), `jeKodZNazvu`;
                k23: `definicia/ucinok.ts` – `parametreBezUcinku` (parameter, ktorý účinok mal a stratil – veta v pätke editora),
                `definicia/upravy.ts` – `premenujSekciu` (premenovanie sekcie aj v aktívnej definícii – nová revízia, staré
                zákazky na starej), `definicia/texty.ts` – `textPredvolenej`, `ukazkaTlacidlaNavrhu`; k24 (R7 – editor nič
                nepredoznačí): `definicia/podoba.ts` – `vetaStarejPodoby` (+ server action `zakazkyNaStarejPodobe`),
                `definicia/hladanie.ts` – položka iného konfigurátora s cenou „tu“ (`popisVysledku`, `zoradVysledky`),
                `definicia/veliciny.ts` (nová veličina prázdna, `vetaRovnakejVeliciny`), `definicia/k17.ts` –
                `prazdnePrepojenie`, `vetaIdeZaVyberom`, `definicia/upravy.ts` – `premenujSucast`, `nazovRiadkuIdeZaSucastou`,
                `definicia/nahlad.ts` – `predpokladyStartu`, `definicia/chyby.ts` – vety povinných názvov; k25:
                `definicia/k25.ts` (rozsah a návrhy pri čísle, veličina pásiem, potrebný výkon na m³, cena z cenníka),
                `definicia/formular.ts` (raster v mm, `riadokV`, číslo pri práci), `definicia/nahlad.ts` (raster na
                `MIESTNOST_NAHLADU` 5 × 4 m vetou jadra, riadok ceny `vychadza` / `cena`); `akcie.ts` – `dphCennika()`
lib/ai          Claude API, nástroje, prompty; suvislosti.ts – spúšťač pravidla bez množstva alebo s množstvom 0
                súvislosť nespustí (kolo k19 C9), `POTREBY_POZNAMOK` (k22 – prívod, podhľad); naklad.ts – `rozpisNakladu`,
                `nazovUcelu`, `NAZVY_UCELOV` (rozpis nákladu podľa `ai_spotreba.ucel`, časti dajú presne celok – k22);
                `lib/agent/zvyklosti.ts` – `VETA_ZDROJA_ZVYKLOSTI` (z čoho sa Zvyklosti učia)
lib/asistent    pohľad panela Agent v Skladaní; `pocetNaTlacidleAgenta` = číslo na tlačidle Agent bez položiek, ktoré
                majú iba „bez ceny“ / „bez množstva“ (ukazuje ich spodná lišta), a bez návrhov cien pre ne – server
                (`kontrolaModulu`) a Kontrola pred odoslaním rátajú ďalej `pocetNaTlacidle` (kolo k19 B7)
lib/agent       agent: kroky skriptu (zod), rozpoznanie príkazu bez AI (prikaz.ts), odobratie a zmena bez AI
                (upravy.ts – `odoberZPrikazu`, `zmenZPrikazu`, kolo k18 R1), spustenie skriptu, zvyklosti, server
                actions; databáza v lib/data/agent. Kolo k19: **názov štartu** z karty je aj jeho fráza
                (`startPodlaNazvu` – celý názov, slová aj v inom tvare `rovnakyTvar` v slova.ts; fráza z definície má
                prednosť); **pôvodné položky** – „odober …“ hľadá celými slovami aj medzi nimi (`zhodyPovodnych`,
                `KontextPrikazu.povodne`, `odoberZPrikazu(…, povodne)`): jedna zhoda, ktorú riadok menuje (`vecVHlaveNazvu`), = to isté ako ✕ v zozname
                Pôvodné položky, viac = čipy + „Všetky (N)“, „odober všetky pôvodné položky“ = `odobratPovodne`;
                v otvorenom konfigurátore „odober / zruš / daj preč <vec>“ ide cestou dlaždice aj keď slovo sedí na
                jeho názov a dlaždica v rozpočte nie je; celý konfigurátor vypne „vypni …“, „… konfigurátor …“ alebo
                príkaz na iný konfigurátor (fáza C k19); „zmeň …“ pôvodné nemení; iný konfigurátor bez tej veci, ale
                s pôvodnými položkami → veta „nie je zvolené nič, z čoho by sa to navrhlo – pôvodné položky sa
                nerátajú“ (karta štartu aj panel – `VstupNepridania.povodneIne`, `vetaPrepojeniaPriPovodnych`). Kolo
                k20: v otvorenom konfigurátore „odober / zruš / odstráň / daj preč …“, keď **ktorákoľvek** časť sedí na
                jeho dlaždicu, nikdy nevypne iný konfigurátor (B5 – iný vypne iba „vypni …“ / „odober konfigurátor …“);
                medzi pôvodnými položkami najprv **istá zhoda** = riadky s položkou cenníka hlavného riadku dlaždice
                (`katalogyDlazdic`, všetky naraz, jedno Vrátiť), zhoda iba slovom pri existujúcej dlaždici = čip (B6);
                vety krokov skriptu „v Stavbe – práca“, „do konfigurátora Okná“, veci ako „vecí“ (`vetaKroku(…, jeVec)`,
                `jeVecVZakazke`; Správa podá veci aktívnych definícií – `veciKonfiguratorovDb`); výsledok skriptu
                v zákazke bez miestností `VETA_BEZ_MIESTNOSTI`; uzamknutá verzia jedna veta, po „Vytvoriť novú verziu“
                sa zahodí (fáza C). Kolo k21: `druhDlazdice` – materiál a výrobky ako „položky“ (`vetaKroku(…, jeVec,
                jePolozka)`; Správa a História zmien z `polozkyKonfiguratorovDb`); Čitateľ – `jeSkriptFirmy` (server action,
                iba áno / nie) a „Skript mení zákazku – máte prístup len na čítanie.“; príklady agenta iba s miestnosťou,
                kde príkaz pôjde (`KartaPrikazu.volne`). Kolo k22: krok `rychlyStart` nesie voliteľné `start.miesta`
                (`MiestaKusov` – kde boli kusy vecí v pôvodnej zákazke; `miestaKusov` v zo-zakazky.ts, `rozmiestnenieZMiest`
                v spustenie.ts – rovnaký názov → druh → návrh, čo nemá kam, povie `vetyKusovZoSkriptu`; staré vydanie pole
                nepozná – `docs/NASADENIE.md`); „pridaj N hod“ pripočíta, „nastav / zmeň na“ prepíše (čip nejasnej práce nesie
                počet); skript zo zvyklosti nepridá položku, ktorú rieši dlaždica (`vetyVDlazdici`, `katalogyDlazdic(…,
                { vsetkySucasti })`); „vypni <otvorený>“ ho vypne a povie, že položky ostávajú uložené; miestnosť na začiatku
                vety `presunMiestnosti`, dlaždica bez miestností `DlazdicaPrikazu.bezMiest` + `vetaNeratanaPoMiestnostiach`;
                otázka bez volieb nikdy (`vetaBezVolieb`); `malymVolba`; `bez-druhu.ts` (ručná miestnosť pri „do každej izby“);
                `vetaBezPrava` / `vetaZakazane` s `novsia`, `rezimAgenta` (Čitateľ aj v staršej verzii). Kolo k23 (R6):
                `do-miestnosti.ts` – „Pridať prácu“ a „Zvyčajne aj → Pridať“ zapnú dlaždicu do miestností výskytu, ktorý
                súvislosť spustil (`miestaRiadkov`, `zapniDoMiestnosti`, `vetyDoMiestnosti`, `dlazdicaPolozky`,
                `polozkyZapnutychDlazdic`); `vlastna-polozka.ts` – „Pridať položku“ v konfigurátore s dlaždicami otvorí vlastnú
                položku kroku s názvom (žiadosť `vlastna`); `odkazy-suvislosti.ts` – „Otvoriť <konfigurátor>“ na krok
                (`otvorit` z `poznamky.ts` – jeden tvar pre všetky odkazy do iného konfigurátora); `beh.ts` – `strazBehu`
                (jeden beh príkazu naraz, pole po zmene zákazky prázdne); „zmeň … na …“ nevezme dlaždicu bez parametra
                s voľbami; `HodnotaAgenta.vykonajZmenu` (zmena z časti panela s vetou a Vrátiť); `zvycajne.ts` – riadok s
                úvodzovkami ako Správa → Zvyklosti. Kolo k24: `sucasti.ts` – `sucastiDlazdic`, `vetaSucasti` („Penetrácia je
                v dlaždici … – zmeníte ju tam.“ + Otvoriť), voľná zhoda iba pri rozdiele dĺžky najviac 2 (`zhodaVolnejsia`);
                `zvyklosti.ts` – `katalogyDlazdicDefinicie` (návrh skriptu bez položiek dlaždíc); skript na serveri berie
                pri prázdnom konfigurátore najnovšiu podobu (fáza C)
lib/import      importér Excelu a seed; k20: pevná cena z opravy vzorca zaokrúhlená na presnosť ceny MJ, kontrola pred
                založením `chybaUlozenia` (`ulozenie.ts` – číslo, ktoré DB neuloží bez straty presnosti, ľudskou vetou
                s hárkom a riadkom)
lib/export      PDF a XLSX; `subor.ts` – jedno meno súboru verzie „Ponuka-<názov zákazky>-v<N>.pdf“ /
                „Rozpocet-<názov zákazky>-v<N>.xlsx“ (Ponuka, Vydané ponuky aj zoznam verzií; číslo ponuky je iba v PDF – k22 C11)
lib/klient      objekt ponuky pre klienta (bez interných údajov); hlavička z firmy zákazky
lib/firmy       firmy, ktoré vystavujú ponuku: typy, vstupy (zod), výber firmy pre zákazku
lib/nastavenia  k24: `logo.ts` – logo WebP (aj SVG) prevedie Chromium (`vykresliPng`, ten istý prehliadač ako PDF) na PNG
                v rámci 1 200 × 400 px; `formaty-loga.ts` – `FORMATY_LOGA`
lib/vies        overenie IČ DPH vo VIES: normalizácia a tvar, služba (iba server, mock VIES_MOCK_SUBOR), server
                action overIcDph s obmedzením počtu volaní, texty výsledku
public/assets   ikony/ikona-NN.webp (01–18, ilustrácie dlaždíc)
```

## Pravidlá kódu

- Peniaze a množstvá iba cez `decimal.js`, nikdy `number`. Cez hranicu server ↔ klient idú ako reťazce. V DB `numeric` (ceny MJ 4 desatinné miesta, množstvá 3).
- Výpočty robí výhradne `lib/kalkulacia`. Komponenty, server actions ani AI si nič nepočítajú samy.
- Konfigurátor, ktorý počíta z iného (02 Stavba – materiál z prác 01): každá cesta, ktorá mení zapnutie alebo voľby zdroja, pošle v tej istej dávke aj prepočet závislého (`doplnZavisle` z `lib/konfigurator/dynamicky/zosuladenie.ts`; v prehliadači ho robí hák obchodu v `ObchodRozpoctu`, na serveri ho treba zavolať) – inak dávku strážca odmietne konfliktom (`docs/KONFIGURATOR-MATERIAL.md` §4).
- Dynamický konfigurátor sa rozhoduje podľa **tvaru definície**, nikdy podľa kódu modulu (`zdravotechnika`, `stavba-praca`, `elektroinstalacia` …): vec = zdroj `kusyVMiestnostiach`, dlaždica bez hlavného riadku, značky, `prepisPodlaPolozky`, krok `zobrazenie: 'mriezka'`, `zlucitRiadky`, `predajZCennika`, `kartyVolieb`, `plochyPrace`, `kZakazke` (kolo k17 – všetky nové polia sú voliteľné; definícia bez nich dáva bajtovo rovnaký výstup; kolo k25 rovnako: `cennikAkoNakup`, `vykonNaM3`, `riadokV`, základ `raster`, násobok `cisloPrace`, min / max / návrhy pri čísle, pásma `objem` / `vykon`). Výstup 01 a 02 stráži `lib/kalkulacia/konfigurator/snimka-0102.test.ts`, výstup 03 `snimka-03.test.ts`, výstup 04 `snimka-04.test.ts`, výstup 06 – 18 `snimka-07-11`, `snimka-09`, `snimka-10`, `snimka-12`, `snimka-14`, `snimka-17`, `snimka-18` a `snimka-vyrobky.test.ts` (spoločný pomocník `lib/testy/snimka-vystupu.ts`); odtlačky sa neprepisujú – keď zlyhá, zmenil sa výstup a chyba je v kóde.
- Definície konfigurátorov 06 – 18 sú čisté dáta v `lib/data/jadro/definicie/<modul>.ts` (nad `OdkazyNaplnenia`, vzor výrobkov `vyrobky.ts`); plnia sa z **registra naplnení** `lib/data/jadro/naplnenie/register.ts` – jeden súbor na modul (`naplnenie/<modul>.ts`), spoločný pomocník `naplnenie/pomocnik.ts` (dvojprechod: definície všetkých modulov behu, potom overenie so zdrojmi; nové položky s cenou „príklad“ alebo cenou firmy, vlastné prirážky iba pri `predajZCennika`, značky šablón, revízia 1). Plní sa iba modul bez akejkoľvek revízie; chybná definícia zastaví celé naplnenie. Nový konfigurátor = nový súbor + jeden riadok registra, `definicie-seed.ts` (01 – 05) sa nemení.
- Test, ktorý berie konfigurátor 06 – 18 ako tabuľkový (starý generický konfigurátor), si definíciu zruší: DB `bezDefinicie(db, [kod])` (`lib/db/testy/bez-definicie.ts`), E2E `modulyBezDefinicie([kod])` pre celý súbor (`e2e/priprava/bez-definicie.ts`; globálna príprava E2E ukazovatele po teste vráti). Počty položiek cenníka a definícií v testoch 01 – 05 odrátajú prírastky registra (`polozkyZNaplnenia`, `KODY_REGISTRA`, `bezRegistra`).
- **E2E beží ako ostrá** (kolo k25): globálna príprava volá naplnenie Správy s doplnením k25, nová zákazka berie doplnenú podobu 01 / 02 / 03 / 09. Spec, ktorý ukladá testovacie definície, si zálohuje a obnoví **dokument** aktívnej revízie (`zalohaDefinicie` / `obnovDefiniciu` z `e2e/priprava/k7-sprava.ts`, po upratovaní zákaziek) – nepoužitú revíziu `ulozDefiniciuDb` mení na mieste a samotné vrátenie ukazovateľa nestačí. Specy správania vecí kola k14 bežia na 03 bez pásiem výkonu a kroku Podlahové kúrenie (`zdravotechnikaVTvareK14` v `e2e/priprava/k14-skladanie.ts`).
- Vlastnú prirážku položky cenníka (`katalog_polozka.vlastna_prirazka`) berie iba konfigurátor, ktorého aktívna definícia má `predajZCennika` (dnes 04, 05 a všetky 06 – 18); ostatné rátajú predaj ako nákup × prirážka konfigurátora a `predaj_mj` je pre ne iba história. Pri zlúčených riadkoch (`zlucitRiadky`) sa sumy vecí, krokov a odhady rátajú z častí (`castiRiadkov`), nie z riadkov podľa kľúča výskytu.
- **Server action nepresmeruje a stráž je povinná v každej akcii** (kolo k24 a-A3): proxy pustí POST s `Next-Action` bez
  cookie ďalej, kontrolu drží iba stráž. Každá exportovaná funkcia v súbore so `'use server'` začína stražou (`zapis`,
  `akciaAdmina`, `zapisSpravy` / `citanieSpravy` …, `pouzivatelAkcie`, `pouzivatelAleboNic`, `ziskajPouzivatela`) skôr,
  než siahne do DB, a pri skončenom prihlásení vráti odpoveď („Prihlásenie skončilo – prihláste sa znova.“, `neprihlaseny`,
  prázdny výsledok) – nikdy výnimku (HTTP 500) ani `redirect`. Stráži to DB test `lib/auth/server-akcie.db.test.ts`
  (prejde všetky moduly so `'use server'` aj nové).
- Každá zmena dát je **operácia** z `lib/operacie` (ručná úprava, Späť, AI návrh aj plán sprievodcu). Na serveri sa ukladá v jednej transakcii s kontrolou verzie riadku a zápisom do AuditLogu (zdroj „ručne“ alebo „AI“).
- Nákupné ceny, prirážky a zisk sa do náhľadu pre klienta ani do PDF nedostanú: tie sa vykresľujú z objektu, ktorý tieto polia vôbec nemá (zostavuje ho server).
- Vzhľad je podľa Vzhľadu B a jeho predlohy (`smer-b.png`), texty a postup podľa Konceptu 3: jedna úloha a najviac jedno hlavné tlačidlo na obrazovke, tmavý bočný panel ako jediná navigácia, obsah na `#F6F7FB` v bielych boxoch s rámikom 1 px a polomerom 12 px, tabuľky s hlavičkou a číslami vpravo, jedno písmo (Manrope), akcent `#5B5BF0`, tieň iba pri dialógu, paneli a ponuke, žiadne farby skupín. Prvky ber z `components/ui` (Button, Tabulka, Zalozky, Zaskrtnutie, PoleMnozstva, TichyBlok, HlavickaObrazovky, Dialog – aj `vzhlad="harok"` (na mobile od spodu), Pole, Rozbalenie, PonukaAkcii, Volba (rádio ako čip vo `fieldset`), Prepinac (`role="switch"`), CisloNazivo (číslo, ktoré platí počas písania), useZvyraznenie …) a rám z `components/ram` (Stranka, SpodnaLista); čo chýba, poskladaj z nich a z tokenov v `app/globals.css` – vlastné farby ani tiene nepíš.
- Názvy v doméne po slovensky bez diakritiky podľa Handoffu (`Polozka`, `Modul`, `prirazka`, `nakupMj`, `rezim`).
- Prístupnosť: skutočné `button`/`a`/`label`, viditeľný focus, ovládanie klávesnicou, kontrast WCAG 2.2 AA.
- Pohyb: žiadne nábehy ani animácie čísel; iba prechod farby / rámika do 150 ms a rozbalenie do 200 ms, pri `prefers-reduced-motion` nič. Jediná výnimka: tiché zvýraznenie zmeneného čísla alebo riadku plochou `--color-zvyraznenie`, ktorá dozneje do 700 ms (`components/ui/useZvyraznenie`; nie pri prvom vykreslení, na poli, do ktorého sa píše, ani pri `prefers-reduced-motion`) – `docs/VZHLAD-B.md` §6, `docs/KONFIGURATOR-DYNAMICKY.md` §6.2.
- Klávesy histórie (`components/modul/useKlavesyHistorie.ts`, kolo k19 B4): Ctrl Z / Ctrl Shift Z v poli **bez
  rozpísanej zmeny** (po Enter alebo Tab) patrí histórii zákazky (Vrátiť zmenu), kým je v poli rozpísaný text,
  prehliadaču; polia v dialógu (panel Agent, dialógy) ostávajú vždy prehliadaču. Rám (k19 C4, C5): `SpodnaLista` pod
  768 px skráti „Ďalej: …“ na „Ďalej“ (prístupný názov celý), kontext Skladania „1 z 10“; bočný panel pod pretečeným
  zoznamom konfigurátorov tichý text „a ďalších N“; krok Výmery „7 miestností · 7 výmer“ (`textKrokuVymery`).
- **Hodnota kontextu providera v ráme** (`app/layout.tsx`, `app/(rozpocet)/layout.tsx` – téma, paleta, Agent, obchod) sa po
  hydratácii **nesmie zmeniť bez činu používateľa**. Registrácie (paleta – `usePolozkyPalety`) a hodnoty známe až
  v prehliadači (šírka – `useModalnyAgent()`, téma podľa systému – `useTema()`, prvok portálu) patria do registra alebo
  `useSyncExternalStore` v komponente, ktorý ich potrebuje. Inak React obsah stránky, ktorý server dostreamoval za
  hranicou `loading.tsx`, vykreslí nanovo na klientovi a v DOM je prechodne aj skrytá serverová kópia (dva filtre,
  zahodený klik – kolo k21 T). Znak hydratácie `data-hydratovane` (`lib/hydratacia.ts`) príde až po odhalení streamu –
  keď v DOM nie je `NEODHALENE_HRANICE`; E2E naň čakajú (`e2e/priprava/hydratacia.ts`).
- Interné údaje (náklad, prirážka, zisk) sa ukazujú až po zapnutí „Zobraziť náklad a zisk“ – jedna voľba pre celú aplikáciu (`lib/interne-udaje.ts`, kľúč `macguyver.interne-udaje`).
- V aplikácii nesmie ostať žiadny odkaz `/_blob/`.

## Pred odovzdaním práce

```bash
nice -n 15 corepack pnpm typecheck && nice -n 15 corepack pnpm lint && nice -n 15 corepack pnpm test
```

Všetko musí prejsť. Commituj po menších logických krokoch so zrozumiteľnou správou v slovenčine. V správe o výsledku napíš pravdivo, čo je hotové, čo nie a prečo, a čo si neoveril.
