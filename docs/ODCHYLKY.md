# Odchýlky aplikácie od zadania

**Pre konfigurátor s definíciou (01 Stavba – práca) platí časť „Dynamický konfigurátor“ nižšie, pre 02 Stavba –
materiál navyše kolo k13, pre 03 Zdravotechnika kolo k14, pre 04 Elektroinštalácia kolo k15, pre 05 Podlaha kolo k16,
pre 06 – 18 kolo k17, dorobky všetkých 18 kolo k18, staršie zákazky s pôvodnými položkami a nálezy prechodu očami kolo
k19, druhý prechod očami (zakladanie zákaziek, odoslanie a nová verzia, skripty, Správa) kolo k20, tretí prechod očami
(Správa do hĺbky, ručná miestnosť, Čitateľ) a kontexty rámu po hydratácii kolo k21, štvrtý prechod očami (celá zákazka
od nuly – skripty v inej zákazke, verzie, editor bez predoznačenia, klimatizácia) kolo k22, piaty prechod očami (mimo
stola a za správcu – bez signálu, dvaja naraz, ceny v zákazke, Vrátiť v Správe) kolo k23, šiesty prechod očami (nový
človek a správca do hĺbky – koniec prihlásenia, vzor firmy, dve kúpeľne, editor bez predvolieb, sekcie) kolo k24,
materiál zo spotreby, ceny dodávateľa s DPH a kúrenie z výkonu (pripomienky zadávateľa) kolo k25.** Inak
**platí časť „Vzhľad B“** (vzhľad, rám, výber položiek) a časť „Koncept 3“ pod ňou tam, kde ide o postup
zákazky a funkcie. Všetko ďalej (záverečná kontrola, moduly, kolo k3) opisuje zhodu s pôvodným prototypom
`docs/dizajn/artboardy/Main.dc.html` a je **prekonané Konceptom 3** (`docs/KONCEPT-3.md`) – rozcestník, konfigurátor
s tromi pohľadmi, Zhrnutie, farby skupín, tiene, 3D maketa a nábehy v aplikácii už nie sú. História ostáva kvôli
rozhodnutiam (R-čísla), meraniam a dátam, ktoré platia ďalej.

## Kolo k25 – materiál zo spotreby, ceny dodávateľa a kúrenie (pripomienky zadávateľa, 1. 12. 2026)

**Prečo:** zadávateľ 1. 12. 2026 poslal pripomienky „Stavebné práce a inštalácie“ – ako ráta rozpočtár suché zmesi zo
spotreby na celé vrecia s cenníkovou a „našou“ cenou a maržou, priečky Ytong / Porfix, SDK strop rastrom, radiátor
z výkonu, podlahové kúrenie a sprchový žľab. Rozhodnutia R1 – R10, balíky B1 (jadro a obrazovka zákazky), B2 (editor),
B3 (doplnenie obsahu), B4 (ceny s DPH a marža v Správe), ich odchýlky a fáza C: `docs/KOLO-K25.md`.

**Čo platí teraz:**

- **Ceny s DPH (R1, B4):** cenník ostáva bez DPH; nastavenie „Cenníkové ceny dodávateľov zadávam: bez / s DPH“ (migrácia
  0018, predvolené bez DPH), prepínač pri cene položky a voľba / stĺpec „S DPH“ pri importe prepočítajú sadzbou
  z Nastavení na 4 desatinné miesta („4,10 € s DPH = 3,33 € bez DPH …“); História zmien „zadané 4,10 € s DPH“.
- **Marža (R2):** pri každej prirážke (Správa, posuvník v zákazke, lišta, detail riadku) aj marža z predaja („prirážka
  25 % · marža 20 %“); zadávanie marže namiesto prirážky sa nerobí.
- **Jadro a zákazka (R3 – R7, B1):** cena z cenníka ako nákup (`cennikAkoNakup` – „cenník 3,3333 € · rabat 10 % → naša
  3,00 € · predaj 3,30 € (+ 10 %)“), riadok v jednotke spotreby z celých balení (`riadokV`), číslo pri práci s rozsahom
  a návrhmi (mimo rozsahu veta a bod v Kontrole, nič neblokuje), raster SDK z rozmerov miestnosti, pásma objemu a výkonu
  s „Potrebný výkon na m³“ v zákazke a „Zmeniť na …“, „vychádza X € na m²“.
- **Editor (B2, R8):** všetky nové polia, „Ďalšie možnosti“ pri každej dlaždici (kde ich jadro ráta), náhľad vety jadrom
  (raster na miestnosti 5 × 4 m), box „Cena z cenníka dodávateľa“ a „Potrebný výkon na m³“.
- **Doplnenie (R9, B3):** `db:napln-spravu` doplní do aktívnej revízie 01 / 02 / 03 / 09 obsah z pripomienok (iba pridá,
  hodnoty zo zoznamu iba kým sa rovnajú seedu, zmazané správcom nevráti); revízia, ktorú používa zákazka, sa nemení.
- **Šev (fáza C):** cenník v Správe pri 02 s cenou z cenníka ako nákupom ráta predaj a maržu ako zákazka; „Doplnenie
  podľa pripomienok (k25) – …“ v Histórii; agent „odober omietku“ medzi tým, čo v rozpočte je, a „pridaj 4 radiátory“
  bez zopakovaných predvolených volieb; Kontrola „V miestnosti WC je WC“ (nie „wC“); príklad 01 a názvy riadkov
  (Estrich, CD hlavný / priečny) v ponuke bez zdvojenia; `scripts/db/navrat-k25.sql` pre návrat na k24.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K25.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| R1 import | prepínač pri importe | voľba aj stĺpec „S DPH“ (prednosť stĺpca); súbor v tvare exportu sa neprepočíta | poistka proti dvojitému prepočtu |
| R2 | zadať aj maržu | marža sa ukazuje naživo, zadáva sa prirážka | číselná klávesnica, neokrúhle prirážky |
| R3 | cena z cenníka ako nákup | iba riadky z dlaždíc; vlastná položka z cenníka v 02 ostáva „predaj = cenníková“ | kontrakt (`poliaCeny`) – vlastná položka ide cez `cenyPolozky` |
| R4 | „13 profilov“ | „→ 12 ks po 4 m = 48 bm“ | definícia názov balenia nemá |
| R5 / B1 | „vychádza X € na m²“ | iba pri základe v m² | „€ na m“ / „€ na ks“ by nič nepovedali |
| R7 | zmena W na m³ | typ už pridaného radiátora sa nemení – „Zmeniť na …“ | ako plocha pri klimatizácii k17 |
| R8 | polia všade | balenie voľby a rezerva výskytu iba pri kartách (05 / 09) | rozhodnutie koordinátora – hranica kola |
| R9 | revízia 2 | na novej inštalácii (naplnenie a doplnenie v jednej transakcii) doplnenie upraví revíziu 1 na mieste; nad existujúcou DB vždy nová revízia, aj nepoužitá (generálka: 03 a 09 v ostrej) | návrat na k24 bez obnovy DB (`navrat-k25.sql`) |
| R9 ceny | ceny zadávateľa | StarContact 7,20 € a Vertex 1,07 €/m² brané s DPH (ako ukážka) | **na overenie u zadávateľa** |
| R10 / návrat | návrat k24 bez obnovy DB | s `scripts/db/navrat-k25.sql` (aktívna revízia 01 – 03 späť) | schéma definície k24 je `strictObject` |

**Známe hranice:** marža má v Ponuke („Zisk spolu – prirážka 16,5 % · marža 14,1 %“) jedno desatinné miesto a v lište
„prirážka 10,0 % · marža 9,09 %“ (E2E k4); cena MJ s cenníkom na 4 miesta („cenník 3,3333 €“ – pravidlo cien MJ);
„pridaj poter 6 cm do obývačky“ ide na AI (bez AI agent poter pridá, hrúbku nie); riadok SDK pre mokré miestnosti pri
0 m² ukáže „0 platní“; zákazky s obsahom na revízii k25 staré vydanie (k24) ukáže ako tabuľku položiek.

**Dáta:** **migrácia 0018** (`nastavenia.zadanie_cien_s_dph`), doplnenie obsahu do definícií 01 / 02 / 03 / 09 (nová
revízia, 126 nových položiek cenníka vrátane 73 tvaroviek bez ceny), bez novej závislosti a premennej `.env`; seed
definície v kóde, snímky výstupu a zlaté sady 01 – 18 bez úpravy očakávaní; PDF a XLSX existujúcich zákaziek sa nemenia
(VZOR overený textom PDF a hodnotami XLSX). Návrat na 00d21e4 so `scripts/db/navrat-k25.sql` (`docs/NASADENIE.md`).

**Merania** (fáza C): brány nad zlúčeným stavom 9b33206 – typecheck a lint 0 / 0, `db:generate` bez novej migrácie,
Vitest s pokrytím 370 súborov / 3 862 testov, build; po opravách fázy C Vitest s pokrytím **372 súborov / 3 870 testov**,
prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,48 / 87,86 / 95,13 / 96,64 %); snímky
výstupu 01 – 18 a zlaté sady bez úpravy očakávaní. **Doplnenie a návrat** nad testovacou DB v stave ostrej k24: prvý beh
„revízia 1 → 2“ pri 01 / 02 / 03 / 09, druhý „nič nebolo treba doplniť“; VZOR a zákazky k24 – text PDF a hodnoty XLSX
bez rozdielu; kód k24 (00d21e4) revíziu 2 01 – 03 neprečíta → `scripts/db/navrat-k25.sql`, po ňom k24 beží.
**E2E celá sada** (čerstvá DB pri každom projekte, doplnenie v globálnej príprave ako ostrá; prešlo / preskočené /
zlyhalo): desk-1440 **583 / 7 / 0** (26,3 min), lap-1024 **259 / 331 / 0** (12,0 min), mobil-390 **377 / 213 / 0**
(16,9 min), nestály test žiadny; specy, ktoré zlyhali iba kvôli novému obsahu, overujú to isté s novými číslami, specy
správania vecí k14 bežia na 03 v tvare k14 (`zdravotechnikaVTvareK14`), únik testovacích definícií `pripravDefinicieK25`
opravený. **axe** (WCAG 2.2 AA + best-practice) na obrazovkách fázy C 10 behov (1 440 svetlý, 390 tmavý) 0 porušení.
`db:napln-spravu` nad testovacou DB po sade E2E: „Nič nebolo treba doplniť.“ / „doplnenie k25: nič nebolo treba
doplniť“.

**Neoverené:** kópia ostrých dát (generálka koordinátora – skript `K25/c/skripty/novinky-k25.mjs`); skutočné AI (mock –
„pridaj poter 6 cm do obývačky“); skutočný telefón a Safari; čítačka obrazovky naživo.

## Kolo k24 – šiesty prechod očami: nový človek a správca do hĺbky (1. 12. 2026)

**Prečo:** päť prechodov išlo s človekom, ktorý aplikáciu poznal, a s bytom do 8 miestností. Hneď po nasadení príde brat
zadávateľa (nový rozpočtár bez účtu), prvá veľká zákazka domu (12 – 14 miestností, dve kúpeľne), po týždni veľa zákaziek
a opakovaní klienti a správca si začne aplikáciu prispôsobovať. Prechod P6 (P6a nový človek, P6b správca do hĺbky) našiel
36 nálezov (A 8 · B 13 · C 15); opravené všetky (a-B6, a-C2 a b-B6 iba časťou) v balíkoch B1 (účet, prihlásenie
a zákazky), B2 (Skladanie a štarty), B3 (editor konfigurátora), B4 (ostatná Správa). Rozhodnutia R1 – R9, odchýlky
balíkov a fáza C: `docs/KOLO-K24.md`; agent `docs/AGENT.md` §23.

**Čo platí teraz:**

- **Účet, prihlásenie a zákazky (B1):** **server action nepresmeruje** – pri skončenom prihlásení uloženie vráti
  `neprihlaseny` a obchod zmeny podrží („Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“ pri lište, prihlásenie
  v novej karte s dôvodom a e-mailom, po návrate sa zmeny uložia), ostatné akcie povedia vetu alebo vrátia prázdny
  výsledok; proxy pustí server action bez cookie k stráži. VZOR so štítkom „vzor firmy“ a pásom v každej obrazovke,
  archivovať a obnoviť ho smie iba správca. Dočasné heslo s adresou aplikácie a „Kopírovať prihlásenie“, rola bez
  predvoľby, jedno slovo „správca“, vynútená zmena hesla vysvetlí a potvrdí, našepkávanie klienta z predošlých zákaziek,
  zásuvka pod 1 024 px bez pevnej výšky, ☰ „Otvoriť menu“.
- **Skladanie a štarty (B2):** dve kúpeľne – karta, oznam, Kontrola aj panel Agent menujú Kúpeľňu 2 a WC 2 a ponúknu
  „Pridať to isté aj do …“ (jedna zmena s Vrátiť); oznam vypnutia a zapnutia konfigurátora so sumou (krok 1 aj Ponuka,
  pri 390 pri spodku okna); dlaždica, ktorej položka už je medzi pôvodnými („… teraz je v ponuke dvakrát“), a Kontrola
  oddelí nové bez ceny od pôvodných; druh vlastnej miestnosti vo Výmerách (`miestnost.znacky`); pás miestností pod 768 px
  v jednom riadku; voľná zhoda agenta iba pri podobnej dĺžke a veta o súčasti dlaždice; nadpis „Aké sú miestnosti
  a výmery?“; prázdny konfigurátor rozpracovanej zákazky berie najnovšiu podobu definície.
- **Editor konfigurátora (B3):** nič predoznačené (návrh z iného konfigurátora, miesto prvého kusu, nová veličina,
  názvy kroku, dlaždice a riadku – povinné, texty idú za výberom), nula v číslach pri poli, položka iného konfigurátora
  s jeho menom a cenou „tu“, predpoklady štartov pod štartom, po uložení veta, ktoré zákazky si nechajú starú podobu.
- **Ostatná Správa (B4):** sekciu, do ktorej posiela riadky dlaždica, nejde zmazať (veta a odkaz) a deaktivácia povie
  pravdu; Zvyklosti nenavrhnú skript z položiek dlaždíc; import s konfigurátorom číslom („09“), aliasmi dodávateľa,
  zdvojením iba medzi platnými a budúcou cenou v náhľade; údaje firmy povedia, pre ktoré rozpracované zákazky platia,
  a majú Vrátiť; logo WebP cez Chromium.
- **Šev (fáza C):** stráž v každej server action stráži DB test nad všetkými modulmi so `'use server'`; žiadna akcia pri
  skončenom prihlásení nevyhodí výnimku (predtým 10 akcií HTTP 500); Správa, agent a AI povedia „Prihlásenie skončilo –
  prihláste sa znova.“; jedno pravidlo „obsahu z dlaždíc“ a skript agenta berie podobu ako obrazovka; „Pridať to isté“
  aj v paneli Agent; pás prepojenia 05 pod 768 px s počtom miestností; „−“ v ozname vypnutia.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K24.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| a-A3 | uloženie nepresmeruje | nepresmeruje **žiadna** server action; navigácia so skončeným prihlásením presmeruje ako doteraz (neuložené vtedy zaniknú) | inak by agent či formulár potichu zahodil zmeny; zadanie nechalo stránky |
| a-A3 / fáza C | Správa | veta o prihlásení bez odkazu „Prihlásiť sa“ (ten je pri lište zákazky); rozpísané ostane, „Uložiť“ po prihlásení v inej karte uloží | formuláre Správy nemajú spoločnú lištu |
| a-A2 | archivovať vzor iba správca | aj obnoviť | obnovenie je opak archivácie |
| a-A1 | čin pri ozname a Kontrole | Kontrola – tichý bod (nebrzdí „Ponuka je pripravená“); fáza C pridala čin aj do panela Agent | vec iba v prvej kúpeľni môže byť zámer (otázka pre zadávateľa) |
| a-B1 | oznam so sumou | „Konfigurátor Stavba – práca nepôjde do ponuky ani PDF (−X €)“ so slovom „Konfigurátor“, mínus „−“ (fáza C) | sloveso sedí aj pri Okná, Dvere; mínus ako vety agenta |
| a-B4 / fáza C | pás pri 390 | pás miestností v jednom riadku; v 05 aj pás prepojenia s počtom miestností – prvá karta 05 v dome začína pri spodnej lište | celú kartu nad lištu by dostala iba zmena rozloženia |
| b-B3 | prázdny konfigurátor = najnovšia podoba | obsah = zapnutá alebo vlastná dlaždica (aj vlastná položka); jeden zdroj `maObsahZDlazdic`, aj skript agenta (fáza C) | zadanie písalo, že vlastné položky obsah nie sú – nič sa nesmie stratiť |
| b-C5 | nová veličina bez predvoľby | prázdna s vetou; „Počíta sa: Vždy“ ostáva | podmienka chýba = vždy, nie je to výber |
| b-A3 | „zmeňte ho“ | „zmeňte jej / mu / im sekciu“ | rod názvu dlaždice nepoznáme |
| b-A5 | návrh bez položiek dlaždíc | čakajúci návrh spred k24 zmizne až pri prepočte | rozbor beží pri prepočte a odoslaní ponuky |
| b-C10 | WebP, ak ho vie existujúci nástroj | Chromium (playwright-core – ako PDF), PNG do 1 200 × 400 px | bez novej závislosti |

**Známe hranice:** formuláre Správy pri skončenom prihlásení nemajú odkaz „Prihlásiť sa“; samozatvorenie karty po
prihlásení iba v Chromiu (inde veta „Ste prihlásený – vráťte sa do pôvodnej karty“); id kroku a dlaždice založených
v editore od nuly je technické („k“, „d“) – vidno ho iba v adrese; skript zo zvyklosti opakuje meno, keď sa dlaždica
volá ako položka („Zrkadlo (Zrkadlo)“).

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; `lib/db`, `lib/kalkulacia`,
schéma definície a tvar krokov skriptu sa nezmenili; `lib/operacie` iba nový dôvod odpovede `neprihlaseny` (neukladá sa).
Nové zápisy: značky vlastnej miestnosti v `miestnost.znacky`, najnovšia revízia v prázdnom konfigurátore rozpracovanej
zákazky, Vrátiť údajov firmy ako `firma.udaje`, logo z WebP ako PNG. Návrat na 95d9472 bez obnovy databázy a bez SQL
(`docs/NASADENIE.md`). Snímky výstupu a zlaté sady 01 – 18 bez úpravy očakávaní; PDF a XLSX sa nemenia.

**Merania** (fáza C): brány nad zlúčeným stavom 3e73731 – typecheck a lint 0 / 0, `db:generate` bez novej migrácie („No schema changes“), Vitest s pokrytím 352 súborov / 3 675 testov, prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,27 / 87,55 / 94,91 / 96,52 %), build; po opravách fázy C Vitest s pokrytím **355 súborov / 3 683 testov**, prahy prešli (celkovo 94,34 / 87,60 / 94,95 / 96,56 %) – nové `lib/auth/server-akcie.db.test.ts` (stráž v každej server action), `lib/agent/k24-c.test.ts` (podoba – jeden zdroj, skript), `lib/konfigurator/dynamicky/k24-c.test.ts` (krátka veta pásu), upravené `lib/pohlady/vyber.test.ts` („−“); snímky 01 – 18 a zlaté sady bez úpravy očakávaní. **Živá skúška stráže** (POST s `Next-Action` na 138 akcií bez cookie aj s neplatnou cookie): pred opravou 10 × HTTP 500, po oprave 0 × 500, 133 × veta o prihlásení, 5 × prázdny výsledok, neplatné ID 409, cudzí pôvod 403, DB bez zmeny. **E2E celá sada** (build so všetkými opravami aplikácie fázy C, čerstvá testovacia databáza pri každom projekte; prešlo / preskočené / zlyhalo): desk-1440 **560 / 7 / 2** (+ 2 nespustené v sériovom súbore po zlyhaní; 25,6 min), lap-1024 **253 / 318 / 0** (12,3 min), mobil-390 **360 / 209 / 1** (+ 1 nespustený; 15,6 min); zlyhania boli očakávania testov spred švu balíkov – `k15-elektroinstalacia` čakal starú podobu v **prázdnom** 04 rozpracovanej zákazky (R8 – teraz rozpracovaná s obsahom 7, prázdna 9), `k19-konfigurator` čakal dovetok prvej dlaždice pri Parapetoch, ktoré sú vo VZOR-e medzi pôvodnými (a-B2 – „… teraz je v ponuke dvakrát“), `k20-konfigurator` pri 390 meral polohu tlačidla pod spodnou lištou (zbalený pás miestností a-B4 – meria sa v okne); po úprave tieto tri specy pri troch šírkach na čerstvej DB **29 / 19 / 0**; preskočené = testy viazané na inú šírku; nestály test žiadny. Nový `e2e/k24-c.spec.ts` (panel „Pridať to isté“, pás 05 pri 390) pri troch šírkach 5 / 1 / 0. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 26 behov fázy C – koniec prihlásenia (editor, import, Skladanie 390), panel Agent s „Pridať to isté“ (1 440 svetlý, 390 tmavý, 1 024), 05 pri 390, sekcia, oznam vypnutia (krok 1 390 tmavý, Ponuka 1 440 / 390), Čitateľ (Ponuka, Výmery – 1 440 / 390), zmena hesla, Zákazky, návrhy klienta (390 tmavý), Výmery s druhom, 03 oznam, Ponuka (1 024 svetlý / tmavý), import a logo (1 440 tmavý) – 0 porušení, bez vodorovného pretečenia (obrazovky balíkov: B1 23, B3 24, B4 22 behov, B2 každá zmenená obrazovka – 0 porušení, ich správy). `db:napln-spravu` nad naplnenou testovacou databázou po sade E2E: „Nič nebolo treba doplniť.“

**Neoverené:** kópia ostrých dát (iba testovacia DB – generálka koordinátora); staré vydanie 95d9472 spustené nad dátami k24 (overené iba porovnanie kódu dát, schém a operácií); skutočný telefón, Safari / iOS a skutočné prepnutie kariet (udalosti `visibilitychange` / `focus` simulované); skutočné AI a VIES (mock); čítačka obrazovky naživo; uzamknutá verzia × nová podoba iba jednotkovo; výkon čítania sekcií s aktívnymi definíciami; animovaný a veľký WebP.

## Kolo k23 – piaty prechod očami: mimo stola a za správcu (30. 11. 2026)

**Prečo:** štyri prechody išli pri stole (myš, veľká obrazovka, stále spojenie, jeden človek). Skutočný život: rozpočtár
na obhliadke iba s telefónom, spojenie vypadáva, na zákazke sú dvaja naraz, klient býva firma, správca mení ceny
a importuje cenník, kým sú zákazky rozpracované. Prechod P5 (P5a mobil na stavbe, P5b Správa a ceny) našiel 35 nálezov
(A 6 · B 14 · C 15); opravené všetky (a-A1 a a-B9 iba časťou, ktorá nemení výstup) v balíkoch B1 (ukladanie a dvaja
naraz), B2 (agent a súvislosti), B3 (konfigurátory a ceny v zákazke), B4 (Správa). Rozhodnutia, odchýlky balíkov
a fáza C: `docs/KOLO-K23.md`; agent `docs/AGENT.md` §22.

**Čo platí teraz:**

- **Ukladanie a dvaja naraz (B1):** bez signálu tichý riadok pri spodnej lište „Neuložené (N) – bez pripojenia · Skúsiť
  znova“ (obrazovky bez lišty – pás pri spodku okna), po `online` a návrate do karty sa neuložené uložia samy, zatvorenie
  s neuloženými sa opýta prehliadačom; pri prechode a návrate do karty čerstvý stav zo servera (iba keď nič nečaká),
  konflikt ako oznam pri lište (kto, čo, kedy, že sa neuložilo – fáza C: „Ak ju ešte chcete, spravte ju znova.“),
  „Vrátiť sa nedalo: …“, „Zákazku pred chvíľou upravoval aj používateľ …“, „Verziu 2 medzitým vytvoril … · Otvoriť verziu 2“;
  „Dĺžka 148 m – nemysleli ste 1,48 m? · Opraviť“; náhľad pre klienta je papier (svetlý, bez Vrátiť a Agenta); jedno
  slovo „vypnutý“ a „Zapnuté: Okná · Vrátiť“; štítok „chýba nákup – bez neho sa riadok neráta“.
- **Agent a súvislosti (B2):** „Pridať prácu“ do miestností výskytu („Nivelizácia – Kúpeľňa, WC.“), „Pridať položku“ =
  vlastná položka kroku s názvom (ostane v Skladaní), „Zvyčajne aj → Pridať“ zapne dlaždicu, „Otvoriť <konfigurátor>“
  na krok, „zmeň … na …“ netrafí vlastnú položku bez volieb, jeden beh príkazu naraz (dvojťuk pridá raz), pod 768 px focus
  na nadpis panela.
- **Konfigurátory a ceny v zákazke (B3):** súčasť s nesplnenou podmienkou sa v „Z čoho sa to skladá“ neukáže, pás novej
  miestnosti iba pri naozaj pridanej, „vlastná voľba“, karty iného konfigurátora z plôch práce sa po „Začať odznova“ a tom
  istom štarte naviažu (inak oznam a pás „… sú bez plôch“), ceny v zákazke – bod „N položiek má v cenníku inú cenu (±X €)
  · Načítať všetky“ (jedna zmena s Vrátiť), štítok „v cenníku už …“, oznam menuje zmeny, História bez poľa bez zmeny,
  porovnanie bez interného „Režim ceny“, tichý bod prenesenia DPH pri SK IČ DPH, Kontrola „chýba nákup“.
- **Správa (B4):** import porovnáva s dnešnou cenou (starší export ju nahradí), náhľad s predajom pred a po a vetou
  o stĺpci „Predaj / MJ“, „Vrátiť“ pri cene, prirážke a importe a „koho sa týka“, premenovanie sekcie aj v aktívnej
  definícii, parameter bez účinku, nový rýchly štart bez predvolieb, Návrhy a Zvyklosti ľudsky, „predaj podľa položky“.
- **Šev (fáza C):** bod cien aj v paneli Agent na Ponuke (tá istá veta a čin, raz); pás plôch skočí na krok ako ostatné
  odkazy; „Zvyčajne aj“ s úvodzovkami ako Správa; „chýba nákup“ jedným zdrojom (štítok aj Kontrola); veta konfliktu povie,
  čo urobiť; História „Vrátená zmena cenníka“; „Vrátiť import“ pri novej položke, ktorú medzitým použila zákazka, povie
  iba „… je už v zákazke – ostala archivovaná.“ (nie „… si novú cenu medzitým načítala“).

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K23.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| a-A3 | „Zopakovať moju zmenu“, ak to obchod vie | nie je; fáza C – veta konfliktu „Ak ju ešte chcete, spravte ju znova.“ | voľby konfigurátora sa ukladajú celé – zopakovanie by prepísalo zmenu druhého |
| a-A3 | čerstvý stav pri prechode a návrate | server action `nacitajStavZakazky`, nie `router.refresh`; rám sa obnoví iba pri inej verzii / režime | celé obnovenie by stránku načítalo dvakrát a stará odpoveď by prepísala novší stav |
| a-A2 | stav pri lište | „Ukladá sa…“ iba po 1 s alebo po chybe, „Neuložené (N)“ = kroky Vrátiť | pri každom ťuku by blikalo, počet dávok klame |
| a-B2 | pás iba pri miestnosti pridanej po výskyte | podľa tvaru definície (`vyberyVzniku`), nie času | čas vzniku dáta nenesú |
| a-B10 | previazanie na nový výskyt | iba v tej istej dávke alebo po „Začať odznova“ v tej istej obrazovke; inak oznam a pás | starý výskyt po obnovení stránky nikto nepozná |
| b-B2 | bod cien v Kontrole aj v paneli | fáza C doplnila panel (iba obrazovka Ponuka); bod iba pre riadky z dlaždíc | dnešný cenník načítava Ponuka; pôvodné položky nemajú snímku cien |
| b-B4 | Vrátiť pri cene a importe | dávka = čas transakcie v AuditLogu, vráti aj polia, nové položky (použitú archivuje) a dodávateľov; operácia `cennik.vratit` | bez migrácie; inak by cenník po Vrátiť nebol ako pred ním |
| b-A1 | import voči dnešnej cene | „Platí od“ prázdne, rovnaké alebo staršie ako dnešná cena = od dnes | dodávateľský cenník s minulým dátumom by sa inak tváril ako starý export |
| b-C9 | „so Zrkadlom“ | „s položkou „Zrkadlo““ | inštrumentál ľubovoľného názvu sa nedá vyskloňovať |
| a-B3 | miestnosti výskytu | zjednotenie miestností všetkých spúšťačov pravidla, vec po kusoch spúšťača | rozhoduje, kde súvislosť vznikla |

**Známe hranice:** Safari na iOS pri zatvorení karty `beforeunload` spoľahlivo nevolá – neuložené zmeny tam chráni iba
samo-uloženie po návrate do karty / siete (fronta zmien, ktorá prežije zatvorenie, sa nerobí – R3). Bod cien v Ponuke
ukazuje cenník z času otvorenia Ponuky – po prechode na inú obrazovku a späť je aktuálny, po samom návrate do karty nie.
Bod cien nepozná pôvodné položky (zákazky zo vzoru, staršie) – veta pri uložení ceny ich ráta medzi „… si doterajšiu
cenu nechajú, kým ju rozpočtár nenačíta“ (pre zadávateľa).

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; `lib/db`, `lib/operacie`,
`lib/kalkulacia` a tvar krokov skriptu sa nezmenili. Nové zápisy: operácia AuditLogu `cennik.vratit` (Vrátiť v Správe –
zmaže ceny dávky, vráti polia, zmaže alebo archivuje nové položky), nové revízie definícií po premenovaní sekcie, menej
záznamov Histórie pri generovaných riadkoch (b-C3). Návrat na 9eba762 bez obnovy databázy a bez SQL (`docs/NASADENIE.md`).
Snímky výstupu a zlaté sady 01 – 18 bez úpravy očakávaní; PDF a XLSX sa nemenia.

**Merania** (fáza C): brány nad zlúčeným stavom e3b794e – typecheck a lint 0 / 0, `db:generate` bez novej migrácie („No schema changes“), Vitest s pokrytím 343 súborov / 3 566 testov, prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,16 / 87,40 / 94,78 / 96,45 %), build; po opravách fázy C Vitest s pokrytím 343 súborov / 3 567 testov, prahy prešli (celkovo 94,17 / 87,41 / 94,78 / 96,46 %) (nový DB test vrátenia importu s použitou položkou v `lib/data/sprava/k23.db.test.ts`; nové očakávania v `lib/konfigurator/konfigurator.test.ts`, `components/sprava/historia/popisy.test.ts`, `lib/konfigurator/dynamicky/k23.test.ts`; texty v `lib/store/*.test.ts` a `lib/agent/spustenie.test.ts`), snímky 01 – 18 a zlaté sady bez úpravy očakávaní. **E2E celá sada** (build s prvými opravami fázy C, čerstvá testovacia databáza pri každom projekte; prešlo / preskočené / zlyhalo): desk-1440 **540 / 7 / 0** (22,9 min), lap-1024 **238 / 308 / 1** (10,8 min), mobil-390 **342 / 205 / 0** (14,2 min); jediné zlyhanie lap-1024 – `k23-b1` a-A1 sa rozhodoval podľa šírky okna (< 1 024) a čakal bunku Nákup za MJ, ktorú box Tabuľky s bočným panelom pri 1 024 neukazuje (aplikácia správne otvorí detail riadku s focusom v Nákup / MJ ako mobil) – test opravený na viditeľnosť bunky; po poslednom builde (všetky opravy fázy C) `k23-b1`, `k23-b3`, `k23-b4` pri troch šírkach **37 / 5 / 0**; preskočené = testy viazané na inú šírku; nestály test žiadny. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 18 behov fázy C – Ponuka s bodom cien, Ponuka s panelom Agent a bodom, panel po „Načítať všetky“ pri 1 440 svetlý / tmavý, 1 024 svetlý / tmavý (panel otvorený), 390 svetlý / tmavý – 0 porušení, bez vodorovného pretečenia (obrazovky balíkov B1 – B4: 132 behov, 0 porušení – ich správy). `db:napln-spravu` nad naplnenou testovacou databázou po celej sade: „Nič nebolo treba doplniť.“

**Neoverené:** kópia ostrých dát (iba testovacia DB – generálka koordinátora); staré vydanie 9eba762 spustené nad dátami k23 (overené iba porovnanie kódu dát, schém a operácií); skutočný telefón, sieť a Safari / iOS (výpadok iba `setOffline` v Chromiu); skutočné AI (mock) a VIES (mock); čítačka obrazovky naživo; zákazky s pôvodnými položkami a bod cien (nemajú ho – pre zadávateľa); nová zákazka po premenovaní sekcie iba E2E (`k23-b4`), nie očami; Zvyklosti s návrhmi z odoslaných ponúk (pravidlo vložené do DB ako v E2E).

## Kolo k22 – štvrtý prechod očami (celá zákazka od nuly) (29. – 30. 11. 2026)

**Prečo:** tri prechody očami išli po oblastiach; nikto ešte neprešiel celú zákazku od nuly tak, ako ju urobí
rozpočtár (8 miestností vrátane ručného Šatníka, 16 zo 18 konfigurátorov, Ponuka, PDF a XLSX, odoslanie, v2 so zmenami
od klienta, porovnanie). Čísla sa naprieč obrazovkami zhodovali (v1 57 886,52 €, v2 54 655,37 €); prechod P4 našiel
23 nálezov (A 5 · B 7 · C 11). Opravených 19 a dva zvyšky k21 v balíkoch B1 (agent a skripty), B2 (Správa), B3 (zákazky
a Ponuka), B4 (štarty, pásy a súvislosti); B7, C1, C2, C9 menia PDF / XLSX alebo dáta cenníka (R2) a čakajú na súhlas
zadávateľa. Rozhodnutia, odchýlky balíkov a fáza C: `docs/KOLO-K22.md`; agent `docs/AGENT.md` §21; klimatizácia
`docs/KONFIGURATOR-KLIMATIZACIE.md` „Kolo k22“.

**Čo platí teraz:**

- **Agent a skripty (B1):** skript v inej zákazke dá kusy vecí do miestností s rovnakým názvom alebo druhom, čo nemá
  kam, povie vetou (krok nesie `start.miesta`); „pridaj N hod“ pripočíta, „nastav / zmeň na“ prepíše, čip nejasnej
  práce nesie počet; skript zo zvyklosti nepridá položku, ktorú rieši dlaždica; „vypni <otvorený konfigurátor>“ ho vypne;
  otázka bez volieb nikdy; voľby vo vetách bez zmenšenia značiek a kódov; miestnosť na začiatku vety bez AI, dlaždica
  bez miestností s vetou; „… do každej izby“ povie vynechanú ručnú miestnosť.
- **Správa (B2):** názov riadku novej dlaždice a otázka nového kroku idú za názvom, popis odpočtu za dlaždicou, kým ich
  admin neprepíše; nový krok bez sekcie, nový parameter s cenou „žiadna – vyberie rozpočtár“ (`bezPredvolenej`), nový
  odpočet bez dlaždice; Zvyklosti povedia, z čoho sa učia; Zvyčajné počty značkami ľudsky; cenník pod 600 px s predajom
  pod názvom; AI a kredit s rozpisom nákladu podľa účelu.
- **Zákazky a Ponuka (B3):** klik v zozname otvorí najnovšiu verziu, staršia má pás „Otvoriť verziu 2 (rozpracovaná)“
  (rozpočtár aj Čitateľ, bez nemožného činu); Texty ponuky povedia termín ako PDF; dlaždice kroku 1 s číslom 01 – 18,
  „Skladanie · 07 Okná · 6. zo 17“, „Ďalej“ aj pri vypnutom konfigurátore; porovnanie pri 390 „v1 … → v2 … (rozdiel)“;
  jedno meno súboru vydanej verzie.
- **Štarty, pásy a súvislosti (B4):** veta o ručnej miestnosti iba pri výbere, kam by mohla patriť (izby), počet z návrhu
  podľa značky; pás, odporúčanie a dlaždica povedia miestnosť a „… už má …“; klimatizácia s kontrolou prívodu
  a podhľadu (panel Agent aj Kontrola pred odoslaním, „Otvoriť konfigurátor …“).
- **Šev (fáza C):** AI a kredit – nadpis netvrdí opak rozpisu; agent v odoslanej verzii s novšou „Zmeny sa robia
  v najnovšej verzii.“ (ako pás) a Čitateľ aj v staršej verzii „len na čítanie“; „pridaj kazetovú klimatizáciu“ povie
  „Obývačka už má klimatizáciu.“ ako klik; „vypni <otvorený>“ s obsahom povie, že položky ostávajú uložené; kontrola
  prívodu spozná vlastnú položku 04 („Zásuvka pre klimatizáciu“); rad rýchlych štartov bez posunu, keď v ňom nie je
  karta na ťuknutie (axe); jeden zdroj druhu ručnej miestnosti; SQL pred návratom na vydanie spred k22.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K22.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| A1 | kusy podľa miestností tejto zákazky, inak veta | pole `start.miesta` v kroku (JSONB, bez migrácie); veta bez zhody rodu („vynechané: Radiátor 1 ks“); skript spred k22 podľa návrhu („v skripte 6, tu 3 … – dal som 3“) | výber značkami ani návrh rozmiestnenie nepovie; rod názvu z definície nepoznáme |
| A1 × návrat | – | staré vydanie pole `miesta` neprečíta (strictObject) – pred návratom `scripts/db/navrat-k22-miesta.sql` (fáza C) | bez migrácie nie je miesto, ktoré by stará schéma prijala |
| A5 | skript nepridá položku, ktorú rieši dlaždica | iba skript zo zvyklosti (pôvod `zvyklost`) | skript zo staršej zákazky by v konfigurátore s dlaždicami nepridal nič |
| B2 | vypnúť otvorený, ak z neho nič nie je v rozpočte | vypne aj s obsahom (Vrátiť), keď v rozpočte nie je dlaždica s tým istým slovom; fáza C – veta povie, že položky ostávajú uložené | zadanie B1 chcelo aj stav s obsahom; veta mlčala o položkách |
| C5 | „žiadna“ predvolená voľba | `predvolena: null` + `bezPredvolenej: true`; `bezPredvolenej` už nie je znak polí k17 | samotné null by v zákazke vybralo prvú voľbu |
| C11 | jeden tvar mena vydanej verzie | jeden tvar pre každú verziu, bez čísla ponuky | rozpočtár hľadá súbor podľa zákazky; číslo ponuky je v PDF |
| B5 | „už má“ pri veci toho istého kroku | iba vec rovnakého druhu (podstatné meno v `tvary` alebo zhoda počtov); fáza C – aj agent | umývadlo a vaňa v jednom kroku by hlásili nezmysel |
| B6 | kontrola prívodu a podhľadu | slovník viet `POTREBY_POZNAMOK`, kontrola za celý konfigurátor; fáza C – prívod spozná aj vlastnú položku so slovom zásuvka / vývod / napojenie / elektro a menom veci | 04 nemá dlaždicu prívodu ku klimatizácii; všeobecný kábel sa ku klimatizácii priradiť nedá |
| k21 C11 | rozpis nákladu | rozpis z `ai_spotreba.ucel`; fáza C – nadpis bez rozporu s rozpisom | nadpis ráta úlohy, rozpis volania AI |

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; schéma, `lib/operacie`
a `lib/kalkulacia` sa nezmenili, `lib/store` iba o texty. Nové zápisy: `start.miesta` v krokoch skriptu (aj v krokoch
prijatého príkazu AI a v návrhoch zvyklostí), `bezPredvolenej` pri novom parametri s cenou (pole k17), meno súboru
vydanej verzie. Návrat na 069432e bez obnovy databázy, ale so `scripts/db/navrat-k22-miesta.sql` (`docs/NASADENIE.md`).
Snímky výstupu a zlaté sady 01 – 18 bez úpravy očakávaní; PDF a XLSX sa nemenia (okrem mena súboru).

**Merania** (fáza C): brány nad zlúčeným stavom 7fad498 – typecheck a lint 0 / 0, `db:generate` bez novej migrácie („No schema changes“), Vitest s pokrytím 332 súborov / 3 470 testov, prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,15 / 87,38 / 94,68 / 96,42 %), build; po opravách fázy C Vitest s pokrytím 332 súborov / 3 472 testov, prahy prešli (celkovo 94,15 / 87,38 / 94,68 / 96,42 %) (nové testy v `components/agent/pohlad.test.ts`, `components/sprava/agent/texty.test.ts`, `lib/konfigurator/dynamicky/k22.test.ts`; nové očakávanie v `lib/agent/k21.test.ts` – Čitateľ v staršej verzii), snímky 01 – 18 a zlaté sady bez úpravy očakávaní. **E2E celá sada** (build s opravami fázy C, čerstvá testovacia databáza pri každom projekte; prešlo / preskočené / zlyhalo): desk-1440 **520 / 6 / 0** (23,2 min), lap-1024 **230 / 296 / 0** (12,5 min), mobil-390 **321 / 205 / 0** (15,8 min); preskočené = testy viazané na inú šírku; žiadny nestály test. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 82 behov – Správa (editor 01: nová dlaždica, nový krok, parameter, odpočet; 04 Zvyčajné počty; cenník; Zvyklosti; AI a kredit) pri 1 440 svetlý, 1 024 tmavý, 390 svetlý aj tmavý; zákazka (štarty 01 / 04 / 08 / 11, 07 bez miestností, 11 odporúčanie, 17 kazetová, 17 s panelom pri 1 024, 18 čipy, Kontrola, porovnanie, Texty ponuky) a Čitateľ (v1 / v2 – krok 1, Výmery, Skladanie s panelom, Ponuka) – 80 bez porušenia, bez vodorovného pretečenia; 2× `target-size` na karte mriežky 04 pri 390 (svetlý aj tmavý) iba v polohe pod lepiacou spodnou lištou (po posunutí do zorného poľa 0 – prvok aj lišta sú spred k22). `db:napln-spravu` nad naplnenou testovacou databázou po celej sade: „Nič nebolo treba doplniť.“

**Neoverené:** kópia ostrých dát (iba testovacia DB – generálka koordinátora); staré vydanie 069432e spustené nad dátami k22 (overená iba schéma krokov zo 069432e nad skriptom z k22 a SQL pred návratom); skutočný netechnický používateľ a čítačka obrazovky naživo; Safari / iOS a Firefox; skutočné AI (mock); zoznam návrhov v Zvyklostiach s odoslanými ponukami (testovacia DB ich nemá – prázdny stav a skript zo zvyklosti vložený do DB áno); vec zapnutá agentom ako klik bez úpravy kusov s vetou „Do miestnosti …“ (iba jednotkový test – v prehliadači išiel príkaz cestou úpravy kusov); Čitateľ v staršej neodoslanej verzii v paneli (iba jednotkový test – testovacie dáta takú verziu nemali); zákazka premenovaná po odoslaní (meno PDF a XLSX vydanej verzie sa vtedy líši – B3).

## Kolo k21 – tretí prechod očami (Správa do hĺbky) a nestály test histórie (29. 11. 2026)

**Prečo:** prvé dva prechody očami (k19, k20) nestihli Správu do hĺbky (editor dlaždice, Kroky, Zostavy, šablóny
miestností, import cenníka s úpravou), Čitateľa v nových oblastiach a konfigurátory 09, 10 a 17 v novej zákazke; E2E
`k4-sprava-historia` zlyhával na konci celej sady desk-1440. Tretí prechod nad čerstvou kópiou ostrých dát našiel
30 nálezov (A 2 · B 14 · C 14); opravených 24 v balíkoch B1 (editor konfigurátora), B2 (ostatná Správa), B3 (zákazka),
neopravené B14, C4, C13 (menia PDF / XLSX – R3) a otázky pre zadávateľa (B2, B4, B11, B13 – rozhranie o nich povie
pravdu). Príčinu nestáleho testu našiel balík T v ráme. Rozhodnutia, odchýlky balíkov T, B1, B2, B3 a fáza C:
`docs/KOLO-K21.md`; agent `docs/AGENT.md` §20.

**Čo platí teraz:**

- **Rám (T):** hodnoty kontextov rámu (paleta, Agent – prvok portálu a modálnosť, téma) sa po hydratácii nemenia; obsah
  stránky zo streamu sa hydratuje, nevykreslí sa nanovo (žiadne dva filtre ani zahodený klik); znak hydratácie až po
  odhalení streamu (`NEODHALENE_HRANICE`). Pravidlo pre ďalšie kolá je v `docs/PRAVIDLA-VYVOJA.md`.
- **Editor konfigurátora (B1):** „Upraviť v cenníku“ pri neuložených zmenách sa opýta ako krížik; odobratie predvolenej
  voľby a skrytie dlaždice povie, ktoré rýchle štarty ju budú dávať inak (`lib/sprava/definicia/starty.ts`); nová
  položka cenníka so zápornou cenou nevznikne, „Zahodiť zmeny“ zmaže položku z tejto úpravy, ktorú nič nepoužíva;
  zablokované odobratie voľby ľudskou vetou; Návrhy podľa konfigurátora aj veci; značky ľudsky; ukážka názvu riadku
  z miestností, kam dlaždica ide; sloveso podľa čísla; veta pri skrytí raz.
- **Ostatná Správa (B2):** veta o cenách v zákazkách v paneli položky aj v hlavičke nastavenia; „Sekcie ponuky“ namiesto
  „Kroky“ a bez Zostáv pri konfigurátore s dlaždicami (`zalozkyKonfiguratora`, `maDefiniciu`); kód šablóny miestnosti
  z názvu (`kodNovejMiestnosti`); import ponúkne pár „Premenovať X na Y?“ a zmenená cena s neupraveným „Platí od“ platí
  od dnes; História zmien pri definícii píše rozdiel, „podoba“ namiesto „revízia“, snímka ceny ľudsky.
- **Zákazka (B3):** ručná miestnosť bez druhu v štarte (karta, oznam, panel Agent), cena MJ súčasti na 4 miesta,
  kontrola obklad ↔ montáž podľa tvaru voľby a veta o práci, ktorá ostala, karta štartu „· N bez ceny“, príklady agenta
  iba s miestnosťou, kde pôjdu, „Obklad 60 × 120 → Mozaika 30 × 30“, Čitateľ bez nemožného činu a so „Skript mení
  zákazku …“, AI a kredit ľudskou vetou, materiál ako „položky“, „v miestnosti Chodba (3 svetlá)“.
- **Šev (fáza C):** História zmien hovorí ako editor a panel Agent – kroky skriptov s materiálom „položky“, „odstránená
  voľba“ (ako veta editora), editor „(podoba N)“ (ako História), pri novej časti bez starej hodnoty iba nová hodnota
  bez šípky, „Zmazaná položka cenníka“, filter „Zmazané zákazky“ (iba keď také záznamy sú; záznamy zákaziek, ktoré
  neexistujú, už nie sú medzi zmenami Správy); dialóg importu povie, že pár premenovania ponúkne iba súbor so stĺpcami Sekcia a MJ (aj CSV);
  popis zoznamu Konfigurátorov pri zmiešaných konfigurátoroch bez „zostavy, kroky“.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K21.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| T | oprava v Histórii alebo v teste | oprava v ráme (4 kontexty + znak hydratácie), História bez zmeny | príčina bola v hodnotách kontextov rámu po hydratácii – platila pre každú obrazovku s `loading.tsx` |
| A1 | otázka krížika alebo cena v paneli | otázka krížika (Uložiť a zavrieť / Zahodiť zmeny / Pokračovať) | panel ceny nad editorom = druhý panel nad panelom, väčšia a menej pokojná zmena |
| A2 | štarty a čo budú robiť inak | „… ju budú pridávať s voľbou Vinyl“ / „… ju prestanú pridávať“; zmena predvolenej voľby výberom vetu nemá | sloveso podľa druhu dlaždice by bolo napevno; zadanie menuje odobratie a skrytie |
| B1 | Zahodiť zahodí položku, ak to cenník vie bezpečne | položku zmaže (existujúca cesta), inak pravdivá veta | archivácia by nechala skrytú sirotu |
| B5 | Zostavy skryť | záložka nie je, `?zalozka=zostavy` presmeruje, stĺpec iba pri konfigurátore bez dlaždíc | skrytá záložka by ostala dostupná odkazom |
| B8 | kód z názvu, pole skryť | aj kód „slovo-slovo“ a s príponou sa v zozname a Histórii nepíše | kód sa nedá vidieť ani zmeniť |
| B9 | pár premenovania | iba súbor so stĺpcami Sekcia a MJ (tvar exportu, aj CSV – veta dialógu to od fázy C hovorí) | súbor dodávateľa bez sekcií by ponúkal falošné páry |
| B10 | rozdiel namiesto „z X → na X“ | rozdiel v poli riadku, stará / nová = hodnoty prvej zmeny; zápis AuditLogu poradia a kroku s názvami; riadky podoby iba pomenované | posunutý krok sa z uloženého poradia (iba id) nedá pomenovať |
| B11 | oznam štartu povie, ktorú miestnosť vynechal | „vynecháva“; príkaz agenta s návrhom kusov vetu nemá; veta aj pri štarte, ktorý by miestnosť dostal s druhom iného výberu („Obývačka a spálňa“) | kontext príkazu šablóny miestností nemá; každý výber podľa druhu sa ráta zvlášť |
| B13 | kontrola obklad ↔ montáž podľa tvaru, formát iba ak všeobecne | spúšťač podľa `Vyskyt.plochy`, nesúlad formátu sa nehlási – agent povie prácu, ktorá ostala | formát je iba text v názvoch |
| C11 | ľudská veta | rozpis nákladu podľa účelu nie je | chcel by zmenu dotazu štatistiky |
| Fáza C | – | „odstránená voľba“ (nie „odobratá“), editor „(podoba N)“, filter „Zmazané zákazky“, bez šípky pri novej časti | jedna zmena jedným slovom v editore aj v Histórii; záznamy zmazaných zákaziek sa miešali so zmenami Správy |

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; schéma, `lib/operacie`
a `lib/kalkulacia` sa nezmenili, `lib/store` iba o text; zápis AuditLogu poradia a kroku definície nesie navyše názvy
(`castDoAuditu`), import s premenovaním upraví existujúcu položku, kód šablóny miestnosti vytvorí server z názvu
(`docs/NASADENIE.md` – návrat na 2bfa3a5 bez obnovy databázy). Snímky výstupu a zlaté sady 01 – 18 bez úpravy
očakávaní; PDF a XLSX sa nemenia.

**Merania** (fáza C): brány nad zlúčeným stavom e2b496a – typecheck a lint 0 / 0, `db:generate` bez novej migrácie,
Vitest s pokrytím 324 súborov / 3 390 testov, prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli
(celkovo 94,06 / 87,34 / 94,61 / 96,36 %), build; po opravách fázy C Vitest 324 / 3 390 (snímky 01 – 18 a zlaté sady
bez úpravy očakávaní), prahy prešli. **E2E celá sada** na čerstvej testovacej databáze (prešlo / preskočené / zlyhalo):
desk-1440 499 / 6 / 1 (22,3 min; `k17-obrazovka` čakal vetu pásu svetiel pred C14 – očakávanie opravené, dva testy toho
súboru sa po zlyhaní preskočili), lap-1024 223 / 285 / 0 (9,9 min), mobil-390 307 / 201 / 0 (12,4 min); preskočené =
testy viazané na inú šírku; `k4-sprava-historia` v celej sade prešiel. Po opravách dotknuté specy pri troch šírkach
77 / 43 / 0. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 91 behov, 0 porušení, bez vodorovného pretečenia.
Rám po obnovení (VZOR Skladanie a Ponuka, História) pri 1 440 / 1 024 / 390 × svetlý / tmavý / podľa systému: obsah
hydratovaný, nič dvakrát. `db:napln-spravu` nad naplnenou databázou: „Nič nebolo treba doplniť.“

**Neoverené:** kópia ostrých dát (iba testovacia DB – generálka koordinátora); staré vydanie 2bfa3a5 nad dátami k21
(iba porovnanie kódu a vykonanie `zmeneneVCasti` zo 2bfa3a5); skutočný netechnický používateľ a čítačka obrazovky
naživo; Safari / iOS a Firefox; skutočné AI (mock); potvrdenie importu s premenovaním z CSV (náhľad a voľba áno –
zápis je tá istá cesta ako XLSX, ktorý overil B2).

## Kolo k20 – druhý prechod očami nad dátami firmy (29. 11. 2026)

**Prečo:** prvý prechod očami (k19) nestihol založenie zákazky „Zo vzoru“, „Z Excelu“ a „S AI sprievodcom“, skladanie
ďalších konfigurátorov v novej zákazke, skripty firmy, odoslanie a uzamknutie verzie, Správu do hĺbky a tmavý režim pri
1 440. Druhý prechod nad čerstvou kópiou ostrých dát našiel 24 nálezov (A 4 · B 8 · C 12); opravených 21, neopravené
A4 (text definície – admin v Správe), B7 (otázka pre zadávateľa) a B8 (dáta firmy). Rozhodnutia, odchýlky balíkov A,
B1, B2, B3 a fáza C: `docs/KOLO-K20.md`; agent `docs/AGENT.md` §19.

**Čo platí teraz:**

- **Zákazky (B2):** „Z Excelu“ založí aj pôvodný zošit firmy – pevná cena z opravy chybného vzorca sa zaokrúhli na
  4 desatinné miesta a riadok sa s Excelom porovná na centy; číslo, ktoré databáza neuloží, povie kontrola pred
  založením vetou s hárkom a riadkom. „S AI sprievodcom“ kopíruje zo vzoru iba pôvodné položky (VZOR s dlaždicou
  zákazku založí); odhad sumy sa ráta iba zo zapnutých konfigurátorov (časti plánu po konfigurátoroch,
  `lib/kalkulacia/odhad.ts`) s ľudskou vetou o rozptyle. Odoslanie: „Verzia 1 je uzamknutá ako odoslaná (…). PDF
  pošlite klientovi – …“, dialóg „PDF klientovi pošlete sami.“; v Skladaní aj vo Výmerách pás s „Vytvoriť novú verziu“
  (ten istý čin ako Ponuka); zoznam, hlavička a Stav údajov „odoslaná · rozpracovaná v2“; História zákazky pomenuje voľby
  konfigurátora a miestnosti (predmet v čase zmeny); náhľad importu a porovnanie verzií bez Zisku (a bez nákupu
  a prirážok) pri vypnutom „Zobraziť náklad a zisk“; čísla konfigurátorov „08 Kovovýroba“; prázdna zákazka „…
  poskladáte ich dlaždicami“.
- **Konfigurátor (B1, fáza C):** po skripte alebo štarte v zákazke bez miestností a doplnení miestností pás „Stará
  omietka, Stierkovanie, Nivelizácia a ďalšie 4 nemajú miestnosti. · Priradiť miestnosti“ (predvolené miestnosti
  dlaždice, jeden krok, Vrátiť) a pod ním „Parapety, Špalety a parapety okien a Interiérové dvere majú 0 ks. · Doplniť
  podľa návrhu“ (fáza C); nič sa nedopĺňa samo. Na jednu dlaždicu v kroku najviac jedno odporúčanie (12 Drez).
- **Agent (A, fáza C):** v otvorenom konfigurátore „odober / zruš / daj preč …“ na jeho dlaždicu nikdy nevypne iný
  konfigurátor; medzi pôvodnými položkami najprv riadky s položkou cenníka hlavného riadku dlaždice („odober parapety“ →
  „Demontáž parapetných dosiek“), zhoda iba slovom pri existujúcej dlaždici = čip; kroky skriptov „v Stavbe – práca“,
  „do konfigurátora Okná“, veci ako „veci“ (aj v Správe – fáza C); pravdivé vety pri skripte bez miestností, pri
  zdroji prepojenia bez miestností a pri vypnutých skriptoch; v uzamknutej verzii jedna veta, po novej verzii sa
  zahodí (fáza C).
- **Správa (B3, fáza C):** skript bez riadku „práca“, s prácami aj z detailov kroku a odlíšením viacerých výskytov
  („Maľba – Biela · celý byt“, „Maľba – Farebná · 1 stena · Obývačka“); Miestnosti bez technických kódov, značky
  ľudsky („mokrá miestnosť“, „pod strechou“ – aj v Histórii zmien, fáza C), kódy bez názvu zbalené pod zoznamom;
  cenník a História podľa šírky boxu (pri 1 024 bez useknutia), pri 390 px náznak posunu v každej tabuľke Správy;
  veta pri položke použitej v zákazkách bez sľubu aktualizácie.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K20.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| A3 pás – miestnosti | „Priradiť všetky miestnosti“ | predvolené miestnosti dlaždice; „všetky“ iba keď každá práca dostane všetky | obklad a dlažba by sa rátali v celom byte, podlahy by si miestnosti presúvali |
| A3 pás – kedy | výskyty bez miestností | iba prvý výskyt dlaždice a iba výskyty bez miestností pri otvorení / zmene miestností (`iba`) | „+ Pridať ďalšiu“ a ručné „Všetky“ by pás vyvolali pod rukou |
| Práce na kusy s 0 ks | – (nový nález B1, rozhodnutie koordinátora vo fáze C) | druhý pás „… majú 0 ks · Doplniť podľa návrhu“, jedna práca „X: zatiaľ 0 ks.“ | definícia nemá gramatické číslo |
| B2 odporúčania | jedno s viac vecami | viac = dlaždíc, ktoré klik naozaj pridá; texty tlačidiel definícií sa nezjednocovali | texty sú dáta v DB |
| B5 | odober nikdy nevypne iný konfigurátor | platí pre ktorúkoľvek časť príkazu; čipy k18 ostali iba pre „vypni …“ | ťuk na čip by bol vypnutím |
| B6 | istá zhoda podľa položky cenníka | iba hlavný riadok dlaždice; zhoda slovom = vždy čip (VZOR 14 „odober umývačku“ je od k20 čip) | špárovanie patrí k viacerým dlaždiciam |
| B1 odhad | zo zapnutých | nové voliteľné pole plánu `odhadSumy.casti` a výpočet v `lib/kalkulacia` | peniaze ráta iba engine; plán spred k20 „pri všetkých navrhnutých“ |
| B3 navyše | veta po odoslaní | aj Výmery a krok 1 „odoslaná (uzamknutá)“ | tá istá nepravdivá veta |
| B4 | pás v Skladaní a Výmerách | krok 1 bez tlačidla (veta ostáva) | rozhodnutie menuje Skladanie a Výmery |
| C4 navyše | Zisk iba pri interných údajoch | v porovnaní verzií skryté aj zmeny nákupu, prirážok a rabatu | interné údaje sú náklad, prirážka a zisk |
| C7 | kód skryť | skrytý iba kód = názov bez diakritiky, číslo miestnosti ostáva; „Kódy bez názvu (N)“ | kód bez názvu môže založiť aj admin |
| C8 | menej stĺpcov alebo posun | oboje, podľa šírky boxu (nie okna) | prah okna by pri 1 280 px tabuľku znova useknul |

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; `lib/operacie`,
`lib/db` a `lib/store` sa nezmenili, `lib/kalkulacia` iba o čistý `odhad.ts` (100 % pokrytie); `lib/data` iba čítania
(dotaz histórie, podklady editora skriptov s vecami, kontrola importu pred založením). Snímky výstupu a zlaté sady
01 – 18 bez úpravy očakávaní; PDF a XLSX sa nemenia.

**Merania** (fáza C): brány nad zlúčeným stavom 4ff0927 – typecheck a lint 0 / 0, `db:generate` bez novej migrácie,
Vitest 316 súborov / 3 326 testov, `test:pokrytie` – prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli,
build; po opravách fázy C Vitest 316 súborov / 3 330 testov (snímky 01 – 18 a zlaté sady bez úpravy očakávaní), prahy
prešli (celkovo 93,97 / 87,24 / 94,51 / 96,30 %). **E2E celá sada** na čerstvej testovacej databáze (build s opravami
fázy C; prešlo / preskočené / zlyhalo): desk-1440 488 / 6 / 1 (21,0 min; zlyhal `k4-sprava-historia` – po `reload` dva
výbery „Druh zmeny“ naraz, nestály jav známy z fázy C k19, samostatne 5 / 5 prešlo), lap-1024 217 / 278 / 0 (9,7 min),
mobil-390 297 / 198 / 0 (11,8 min); preskočené = testy viazané na inú šírku. Karty štartov po dvoch (2b5b00f, iba CSS,
po celej sade): `k18-obrazovka`, `k17-obrazovka`, `k19-konfigurator`, `k7-skladanie`, `k20-konfigurator`, `k20-sev`,
`k13-svy` pri troch šírkach 65 / 25 / 0 a desk-1440 celá sada znova 488 / 6 / 1 (20,1 min, znova iba `k4-sprava-historia` v tom istom mieste; samostatne 4× za sebou aj spolu s predchádzajúcimi specmi Správy prešiel; prejaví sa iba na konci celej sady nad veľkou testovacou DB – v k19 raz, teraz 2 z 2; v poslednej snímke stopy je jeden filter, druhý výber s klientskym id je iba prechodne; príčinu som nenašiel). **axe** (WCAG 2.2 AA + best-practice,
axe-core 4.14): 18 behov, 0 porušení, bez vodorovného pretečenia – 01 s pásmi bez miestností a 0 ks pri 1 440 / 1 024
/ 390 svetlý aj tmavý a 1 024 s panelom Agent, karty štartov VZOR 1 024 s panelom, Zákazky 1 024 tmavý, Údaje a verzie
a porovnanie 390 tmavý, Ponuka 390, Čitateľ v Skladaní s panelom 1 440, Správa – skript s vecami 1 440 tmavý, cenník
a História 1 024, Miestnosti a História 390 tmavý. `db:napln-spravu` nad naplnenou databázou: „Nič nebolo treba
doplniť.“

**Neoverené:** skutočný netechnický používateľ a čítačka obrazovky naživo; Safari / iOS a Firefox (container query,
zalomenie názvu štartu); skutočné AI (mock); skutočný skript firmy „Byt 2+1 kompletne“ (84 prác v 13 konfigurátoroch)
v zákazke bez miestností – overený skript so štartom Kompletná rekonštrukcia v 01; generálka nad kópiou ostrej po fáze
C (koordinátor).

## Kolo k19 – prechod očami nad dátami firmy, štart podľa názvu, agent a pôvodné položky (28. – 29. 11. 2026)

**Prečo:** generálka k18 nad kópiou dát firmy našla vetu agenta, ktorú žiadny test nemal (pri veci iba v pôvodných
položkách „V rozpočte nie je“). Kolo k19 prešlo celú aplikáciu očami rozpočtára nad kópiou ostrých dát (23 nálezov,
opravených 22 – okrem C6 PDF) a dorobilo agenta (S1, S2). Rozhodnutia, odchýlky balíkov A, B1, B2 a fáza C: `docs/KOLO-K19.md`;
agent `docs/AGENT.md` §18.

**Čo platí teraz:**

- **Pôvodné položky** (riadky modulu bez kľúča konfigurátora – všetky zákazky firmy spred dynamického konfigurátora)
  hovoria všade rovnako a pravdivo: nad štartmi „V tomto konfigurátore sú pôvodné položky (51 · 8 893,58 €). Štart sa
  pridá k nim – ak ich chcete nahradiť, najprv ich odoberte.“, oznam po štarte a po prvej dlaždici „… Pôvodné položky
  (…) ostali – …“; súvislosti, pás prepojenia, odporúčania a pás doplnenia netvrdia „chýba“ („V konfigurátore Okná sú
  pôvodné položky – skontrolujte tam, či je medzi nimi: okno.“, „… návrh sa pridá k nim.“); 02 povie, že pôvodné
  položky 01 sa do materiálu nerátajú; karta štartu o inom konfigurátore s pôvodnými položkami „… nie je zvolené nič,
  z čoho by sa to navrhlo – pôvodné položky sa nerátajú“ (fáza C); lišta a Rozpočet naživo „· 36 bez množstva“ so skokom
  na prvú; cena MJ v Rozpočte naživo ako v PDF („7,7916 €“).
- **Agent:** štart aj podľa celého názvu z karty („obývačka a spálňa“, „Háčiky do chodby a kúpeľne“ – 46 zo 47 štartov);
  „odober …“ odoberie aj pôvodnú položku tým istým činom ako ✕ v zozname (jedna zhoda, ktorú riadok menuje, hneď; riadok, ktorý vec iba spomína, a viac zhôd = čipy + „Všetky
  (N)“, „odober všetky pôvodné položky“); v otvorenom konfigurátore „odober / zruš / daj preč <vec>“ ide cestou veci,
  celý konfigurátor vypne „vypni …“ (fáza C); číslo na tlačidle Agent nerátá „bez ceny“ / „bez množstva“ (ukazuje ich
  lišta); prázdna odpoveď AI po návrhu „V rozpočte sa nič nezmenilo.“; „zmeň výkon …“ bez veci pomenuje vec; príklad
  „zapni …“ nenavrhne zapnutý konfigurátor.
- **Nová miestnosť pridaná neskôr:** pás „Komora zatiaľ nie je v: Stará omietka, Stierkovanie, Nivelizácia a Maľba. ·
  Pridať“ (jedna zmena, Vrátiť), výskyt „celý byt okrem: Komora“; názov riadku a PDF sa nemenia.
- **Obrazovky:** Ponuka má riadok „Zaokrúhlenie 0,01 €“ (súčty na cent ako PDF); Ctrl Z / Ctrl Shift Z po Enter alebo
  Tab v poli vráti / zopakuje zmenu zákazky (s rozpísaným textom ostáva poľu, v dialógu a v paneli Agent prehliadaču);
  oznam „Pridaná miestnosť“ zmizne pri ďalšej zmene a vráti sa s Vrátiť zmenu; čipy šablón miestností ostanú otvorené
  po výbere (každá ďalšia miestnosť 1 klik); Výmery „Ďalšie výmery (mimo miestností) zatiaľ nie sú.“ (aj pri väzbe
  položky na výmeru – fáza C); bočný panel „7 miestností · 7 výmer“ a „a ďalších N“ pod pretečeným zoznamom; pod 768 px
  „1 z 10“ a „Ďalej“; Čitateľ „Ukázať“ a bunky Tabuľky iba na čítanie bez rámika.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K19.md` §3 a §5):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| „odober klimatizáciu“ v 17 iba s pôvodnými položkami | balík A: vypne konfigurátor (k18), otázka pre zadávateľa | fáza C (rozhodnutie koordinátora): „odober / zruš / odstráň / daj preč“ ide cestou veci, konfigurátor vypne iba „vypni …“ alebo príkaz na iný konfigurátor; vo VZOR 17 odoberie jediný riadok so slovom („Podomietkova inštalačná PVC škatula na prípravu pod klimatizáciu“) | pravidlo celých slov S2 – veta riadok menuje celý, Vrátiť ho vráti |
| Zhoda názvu štartu | S1 „celý názov“ | významné slová v poradí, iná koncovka (`rovnakyTvar`) | interpunkcia v názvoch; skratka = časť názvu |
| Pôvodná položka a miestnosť | S2 | sedí iba riadok, ktorý miestnosť menuje; inak veta | riadok sa ráta pre všetky miestnosti |
| Veta B8 | „Všetko z návrhu už v rozpočte je.“ | „V rozpočte sa nič nezmenilo.“ | navrhnutá veta by klamala, keď nástroj návrh odmietol |
| Oznam A1 | veta karty | kratší dovetok, pri dlaždici iba prvý ťuk | štyri riadky pri 390 px, šum pri každom ťuku |
| A5 popis „celý byt okrem“ | v popise výskytu | iba v dlaždici, nie v názve riadku a PDF | výstup 01 – 18 sa nemení |
| A5 kedy je miestnosť „nová“ | nie je v žiadnom výskyte, iný výskyt má všetky ostatné | navyše (fáza C): nové miestnosti sú v poradí zákazky za všetkými použitými a je ich menej | inak by práce iba v Kúpeľni a WC hlásili „celý byt okrem: Obývačka, …“ |
| B2 cena MJ | ako PDF / Tabuľka | ako PDF: na 4 miesta, potom 2 – 4 desatinné miesta (fáza C) | „145,0000 €“ pri cene z enginu 144,99996 |
| B1 Zaokrúhlenie | ako Náhľad | jeden riadok nad Spolu (Náhľad a PDF dva) | réžia je v tej istej tabuľke |
| B9 čipy | viditeľné alebo menu otvorené | menu ostane otvorené po výbere | pokojnejšie, rovnaký počet klikov |
| C6 PDF „Moduly 1 – 17 spolu“ | – | neopravuje sa | výstup PDF sa v kole nemení (otázka pre zadávateľa) |

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; `lib/operacie`, `lib/db`,
`lib/data` ani `lib/sprava` sa nezmenili, `lib/kalkulacia` iba o čistú `zaokruhlenieSuctu` (100 % pokrytie). Agent
mení zákazku tými istými operáciami ako klik (✕ a „Odobrať všetky“ v zozname Pôvodné položky, pás miestnosti = výskyty
s doplnenou miestnosťou) – zákazky uložené po nasadení k19 má staré vydanie c81b26c v rovnakom tvare. Snímky výstupu
a zlaté sady 01 – 18 bez úpravy očakávaní.

**Merania** (fáza C, build c20e420): typecheck a lint 0 / 0; `db:generate` bez novej migrácie; Vitest 309 súborov, 3 271 testov (snímky
01 – 18 a zlaté sady bez úpravy očakávaní); `test:pokrytie` – prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store`
prešli (celkovo 93,99 / 87,26 / 94,54 / 96,32 %). **E2E celá sada** na čerstvej testovacej databáze (prešlo / preskočené / zlyhalo):
desk-1440 466 / 6 / 0 (19,2 min), lap-1024 208 / 264 / 0 (9,4 min), mobil-390 280 / 192 / 0 (11,4 min); preskočené =
testy viazané na inú šírku. Predchádzajúci beh desk-1440 na medzistave našiel dve chyby zlúčenia (B2 „145,0000 €“
v `k14-zdravotechnika`, A5 „celý byt okrem: …“ pri prácach iba v kúpeľni v `k7-skladanie` – opravené) a raz zlyhal
`k4-sprava-historia` (po `reload` dva výbery „Druh zmeny“ naraz – nestály, pri opakovaní aj v celej sade prešiel).
**axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 14 behov, 0 porušení, bez vodorovného pretečenia (17 VZOR čipy
pôvodných 1 440 / 390 tmavý, „odober klimatizáciu“ s panelom 1 024 tmavý, pás novej miestnosti 1 024 / 390 tmavý,
09 „kúpeľňa s vaňou“ 1 440 tmavý, Výmery 1 024 a s čipmi 1 440 tmavý, Ponuka VZOR 390 tmavý a 1 440, „zmeň maľbu“,
karty 09 VZOR 390, štart menom s dovetkom 1 024 tmavý, detail položky s väzbou). `db:napln-spravu` nad naplnenou
databázou: „Nič nebolo treba doplniť.“

**Neoverené:** skutočný netechnický používateľ a čítačka obrazovky naživo; Safari / iOS a Firefox (Ctrl Z v poli, focus
po ťuku na čip – iba Chromium); skutočné AI (mock); generálka nad kópiou ostrej po fáze C (koordinátor).

## Kolo k18 – dorobky po 18 dynamických konfigurátoroch (28. 11. 2026)

**Prečo:** Peter 28. 11. 2026 po nasadení k17 – dorobiť, čo nečaká na zadávateľa. Rozhodnutia R1 – R8, odchýlky pri
stavbe balíkov A (agent) a B (obrazovka) a §4 fáza C: `docs/KOLO-K18.md`. Agent: `docs/AGENT.md` §17 a §6 (miesto
panela podľa šírky).

**Čo platí teraz:**

- **Agent odoberie a zmení bez AI (R1)** vo všetkých 18 dynamických konfigurátoroch podľa tvaru definície: „odober
  radiátor zo spálne“, „odober 2 zásuvky z kuchyne“, „vypni sušičku“, „zmeň batériu v kúpeľni na podomietkovú“,
  „laminát v obývačke zmeň na vinyl“, „dohľad nastav na 5 hodín“; vec na viacerých miestach = otázka čipmi miestností,
  kde je, + „Všade“; jeden príkaz = jedno Vrátiť; AI sa nemení.
- **Spätná súvislosť prepojenia (R2):** v paneli zdrojového konfigurátora veta „V konfigurátore Podlaha ešte chýba:
  podlaha – podľa toho, čo je tu (Plávajúca podlaha).“ s odkazom do cieľa (najviac jedna za cieľ, iba keď je cieľ
  zapnutý); iba panel, nie počet na tlačidle, nie Kontrola pred odoslaním ani PDF.
- **Štart povie, čo nepridá (R3)** – na karte, v ozname po ťuku aj v paneli pri fráze štartu: „Nepridané: Otočné dvere –
  zákazka nemá miestnosť s dverami“, „Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“ (staršia zákazka),
  „Bez výmery: Dlažba a Obklad stien – zákazka nemá miestnosti“. Značky sa do starých zákaziek nedopĺňajú.
- **„Vrátiť“ z oznamu = krok späť (R4)**, kým je zmena posledným krokom histórie (oznamy konfigurátorov, miestnosti
  v kroku 2 aj v páse, výsledok panela Agent); inak spätná zmena ako doteraz.
- **Panel Agent pri 768 – 1 279 px neprekrýva prácu (R5):** 1 024 – 1 279 px obsah o 472 px užší a bočný panel skrytý,
  kým je panel otvorený; 768 – 1 023 px užší panel a lišta so stavom nad tlačidlami. Od 1 280 px a pod 768 px bez zmeny.
- **XLSX (R6):** dlhé názvy a popisy sa zalomia a riadok dostane výšku, riadok bez ceny ukáže „—“ ako PDF ponuky. PDF
  sa nemení.

**Odchýlky od rozhodnutí** (podrobne `docs/KOLO-K18.md` § Odchýlky – A, – B a §4):

| Čo | Rozhodnutie | Stav | Prečo |
|---|---|---|---|
| Veta štartu | R3 príklad „Do spálne sa nepridá …“ | „Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa“; veci „Nepridané: …“, plochy bez miestností „Bez výmery: …“ | definícia nemá pády ani gramatické číslo – „Otočné dvere sa nepridá“ (fáza C) |
| „Menej než so šablónami“ | R3 | štart sa zopakuje nad tými istými miestnosťami so značkami ich šablón | rozlíši staršiu zákazku od bytu, ktorý spálňu naozaj nemá |
| Veta „nie je v rozpočte“ | R1 príklad „Sušička v rozpočte nie je.“ | „V konfigurátore nie je: Sušička bielizne.“ (+ „Pôvodné položky (N) agent nemení – …“, keď ich modul má), „V miestnosti Kuchyňa nie je: Radiátor. Nájdete v …“ | „Búracie práce v rozpočte nie je“ (fáza C) |
| Veta R2 | R2 príklad „Pokládka podlahy je v rozpočte, …“ | „V konfigurátore Podlaha ešte chýba: podlaha – podľa toho, čo je tu (…)“ | bez zhody v čísle; rodina aj odporúčania z iného konfigurátora |
| Počet na tlačidle Agent | (A: veta R2 v počte) | R2 sa do počtu nepočíta | v zákazke so všetkými 18 „Agent 5“ po prvom štarte 01 (fáza C) |
| Panel pri 1 024 px | R5 „obsah sa zúži alebo preusporiada“ | obsah o 472 px užší a bočný panel skrytý, kým je panel otvorený; popis lišty „V tomto konfigurátore“ iba pre čítačku | vedľa bočného panela by obsahu ostalo 280 px |
| Fráza štartu | R3 + k17 U18 | frázu majú iba štarty s `frazy` (07, 09, 10, 11, 12, 14, 18) – 08, 13, 17 (vety R3 v staršej zákazke) agent nespustí | frázy sú dáta definície |
| Odobratie a zmena | R1 | nie cez AI; nie súčasti, prepisy cien, „m na kus“, dĺžky líšt, presun kusu medzi miestnosťami | odložené / obrazovka |

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti a bez novej premennej `.env`; `lib/operacie`,
`lib/kalkulacia`, `lib/db`, `lib/data` ani `lib/sprava` sa nezmenili – zákazky uložené k18 má staré vydanie
(d3984ae) v rovnakom tvare (zmena volieb agentom = tie isté operácie ako klik). Naplnenie Správy nič nepridáva.
Snímky výstupu a zlaté sady 01 – 18 bez úpravy očakávaní.

**Merania** (fáza C, build 46d73ce): typecheck a lint 0 / 0; `db:generate` bez novej migrácie; Vitest 302 súborov,
3 186 testov (snímky 01 – 18 a zlaté sady bez úpravy očakávaní); `test:pokrytie` – prahy 100 % `lib/kalkulacia`,
`lib/operacie`, `lib/store` prešli (celkovo 93,9 / 87,1 / 94,41 / 96,26 %). **E2E celá sada** na čerstvej testovacej
databáze (prešlo / preskočené / zlyhalo): desk-1440 452 / 6 / 0 (19,9 min), lap-1024 201 / 257 / 0 (9,3 min),
mobil-390 266 / 192 / 0 (11,1 min); preskočené = testy viazané na inú šírku; žiadny nestály test. **axe** (WCAG 2.2 AA
+ best-practice, axe-core 4.14): panel Agent s otázkou čipmi (17) a so spätnou súvislosťou (01) × 1 440 svetlý,
1 024 svetlý aj tmavý, 800 svetlý, 390 tmavý; karty štartov s vetou R3 (01 bez miestností 1 440, 17 staršia 390
tmavý) a oznam po ťuku (390 tmavý); 18 (1 440) a 03 (390) s novými vetami agenta; 03 a mriežka 04 s panelom pri 1 024 – 17 behov,
0 porušení, bez vodorovného pretečenia. `db:napln-spravu` nad naplnenou databázou: „Nič nebolo treba doplniť.“

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo; XLSX v skutočnom Exceli (iba LibreOffice –
odhad výšky riadku); R5 iba pri 800 a 1 024 px (nie každá šírka 768 – 1 279); skutočné AI (mock); generálka nad kópiou
ostrej (koordinátor).

## Kolo k17 – konfigurátory 06 – 18 naraz (28. 11. 2026)

**Prečo:** zadávateľ 28. 11. 2026 – všetkých 13 zvyšných konfigurátorov postaviť naraz, celé dynamicky a do konca, bez
ukážok. Rozhodnutia koordinátora (K1 – K11), zjednotené schopnosti jadra (U1 – U28) a odchýlky pri stavbe po balíkoch
(§4 A1, §5 A2, §6 B-spr, §7 B-ag, §8 B-obr, §9 fáza C): `docs/KOLO-K17.md`. Návrhy skupín a ich odchýlky: 09
`docs/KONFIGURATOR-SANITA.md`, 17 `-KLIMATIZACIE.md`, 07 a 11 `-OKNA-DVERE.md`, 10, 12, 14 `-SVIETIDLA-KUCHYNA.md`, 06,
08, 13, 15, 16 `-VYROBKY.md`, 18 `-REZIA.md`. Agent: `docs/AGENT.md` §16, Správa: `docs/sprava-rozhranie.md` „Kolo k17“.

**Čo platí teraz:**

- **Všetkých 18 konfigurátorov je dynamických** na jednom jadre; rozhoduje tvar definície. Jadro dostalo voliteľné
  schopnosti (definícia bez nich dáva bajtovo rovnaký výstup 01 – 05): **plochy práce** iného konfigurátora s kartami
  výrobku (09 dlažba a obklad nad 01), **balenie** výskytu, odvodené z viacerých dlaždíc a **počet dverí**, **prepojenie
  pre veci** (kusy po miestnostiach, voľba podľa značky miestnosti, pevné parametre, pás za krok), hlavná súčasť pri veci,
  **násobok číselným parametrom** (rúry × trasa, linka × dĺžka), **voľba podľa plochy miestnosti** (výkon klimatizácie)
  s vetou a čipom „Zmeniť na …“, „okrem“ pri mieste kusu, návrh „miestnosti s dverami“, **karty veci** (svietidlá),
  **väzba na obsah zákazky** a štart **„Podľa zákazky“** s doplnením (réžia), **súčty v MJ** (hodiny), text do údajov
  riadku ponuky, vety s odkazom na iný konfigurátor, cena celého výrobku pri čipe, vzor vlastnej voľby, frázy a slová
  agenta, zhoda počtov s iným konfigurátorom, MJ vlastnej položky, `bezPredvolenej` (nič predoznačené), najviac 40
  súčastí dlaždice.
- **Obrazovka:** čipy „Na ktoré plochy“, veta rezervy a balenia, pás za krok s počtami po miestnostiach („… (16
  svetiel)“), karty veci s „Kde a koľko“, veta podľa plochy, veta na trase, pás doplnenia a hodiny réžie, tvary vecí
  slovom („2 klimatizácie“, „1 pás“), „138,51 € za okno“, „ceny doplníte“, tapety po miestnostiach; 26 nových ikon.
- **Správa → Konfigurátory → Dlaždice a voľby:** polia kola k17 ľudskou rečou iba v definíciách, ktoré ich majú (01 – 05
  bez zmeny); Cenník so štítkom „príklad“; „Uložiť do Správy“ aj pri číslach s násobkom.
- **Agent a AI:** frázy štartov a dlaždíc, réžia podľa zákazky, voľby veci a čísla s jednotkou v príkaze, karty veci
  a plochy v príkaze, predpona AI podľa K2 (celé bloky iba 01 – 05 a otvorený modul), `navrhni_prace` pre nové tvary,
  skripty so štartom „Podľa zákazky“, rodina súvislostí (prepojenie, zhoda počtov, zákazka) v paneli a v Kontrole
  pred odoslaním.
- **Naplnenie:** register naplnení po moduloch (`lib/data/jadro/naplnenie/`), dvojprechod, ceny „príklad“ novým
  položkám aj existujúcim bez ceny (K4), vlastné prirážky pri predaji z cenníka, značka `spalna` šablóne Spálňa (K3).

**Odchýlky od návrhov (v skratke; podrobne v `docs/KOLO-K17.md` a v návrhoch skupín):**

| Kde | Čo | Prečo |
|---|---|---|
| jadro (A1) | prepojenie veci nesie `rozmiestnenie`, návrh vynechá miestnosti, kde vec už je (neodpočítava kusy); mená `zParametra`, `podlaPlochy`, `Dlazdica.frazy` (bez `slova`); vlastné m² plôch bez rezervy a balenia; `katalogyDefinicie` bez položiek zhôd | jedna schopnosť pre dva návrhy (K7, K8); spätná zhoda; zhoda s 05 |
| naplnenie (A2) | dvojprechod namiesto zoradenia podľa závislostí; chyba definície = chyba celého naplnenia; vlastné prirážky iba pri `predajZCennika`; výsledok `VysledokNaplnenia.moduly`; testy tabuľkového konfigurátora `modulyBezDefinicie` pre celý súbor | cyklus 12 ↔ 13; nasadenie nesmie prejsť s polovičnou definíciou |
| ikony (B-ik) | `kazeta` → `klima`, `nabytok` → `skrina`, `kos` → `sut`, čiara 1,6; štyri tvary inak než v opise | jeden predmet = jedna ikona; čitateľnosť pri 18 px |
| 09 (D1) | prepojenia vecí bez voľby, karty bez krátkeho názvu, riadok z plochy s vlastným množstvom „– bez miestnosti“, ďalší polcentový stav 176,27 € (K1) | tvar jadra; čitateľnejší pás |
| 07, 11, 17 (D2) | zhoda počtov s položkou, ktorú 01 nemá, sa do definície nedá; 11 návrh rovno „miestnosti s dverami“; 17 kazetová ikona `klima`, 31 / 29 súčastí (limit 40) | `vynechajZhody`; U9 je v jadre |
| 10, 12, 14, 18 (D3) | bez „Naraz:“ pri kartách veci; súčasti drezu a spotrebičov bez `hlavna` (✕ vypne riadok ako v 03); 18 1 – 3 frázy pri každej činnosti, MJ vlastnej činnosti „hod“ | K9; otázka pre zadávateľa |
| 06, 08, 13, 15, 16 (D4) | štarty majú výber miestností (chodbová skriňa iba do miestnosti `chodba`), štarty 15 bez vety „Zákazka nemá spálňu.“, `bezPredvolenej` pri výrobkoch bez predvolenej voľby, odkaz vety „Otvoriť“ | nič predoznačené; výber „prvá izba okrem …“ neexistuje |
| obrazovka (B-obr) | jedno tlačidlo „Pridať to isté“ pri páse s viacerými dlaždicami; pri rôznych pásmach plochy iba veta bez čipu; hodiny pod veľkou sumou (na 390 v lište skryté); „ceny doplníte“ iba keď sú bez ceny všetky riadky štartu; 4. pád tvarov pravidlom -a → -u | 01 – 05 bez zmeny; K9 |
| Správa (B-spr) | „Plochy z iného konfigurátora“ samo zapne karty; „Súčty aj v jednotkách“ (nie napevno hodiny); „+ Výrobok z cenníka“ bez zaškrtávačky; dlaždicu používanú iným konfigurátorom nejde odstrániť | jedna akcia namiesto troch krokov; naplnenie 09 by inak zlyhalo |
| agent (B-ag) | voľba veci v príkaze postavená (K8 dovoľovalo odložiť); otvorený konfigurátor nesúperí so svojimi dlaždicami všeobecne; súvislosti bez skloňovania miestností; pravidlá `drez-montaz`, `spotrebice-zapojenie` nepostavené | čas vyšiel; rod a pády definícia nemá; nové pravidlo by menilo Kontrolu starých zákaziek |
| fáza C | doplnenie podľa zákazky iba pásom na obrazovke (panel vedľa neho nie); „odkiaľ“ zlúčeného riadku veci mimo mriežky ako riadok výskytu („Obývačka, Spálňa · 2,5 kW“); veta „Uložiť do Správy“ pri deliteli na trase v m; lišta s hodinami bez zalomenia pri otvorenom paneli; vec bez vybraného výrobku „bez ceny“ namiesto „0,00 €“ | šev balíkov, postreh koordinátora z generálky (`docs/KOLO-K17.md` §9) |

**Odložené (K9 – povedať zadávateľovi):** „Naraz:“ pri kartách veci (svietidlá do viacerých miestností naraz); návrh m²
dlažby a obkladu bez Stavby – práca (bez 01 sa m² zadajú ručne); multisplit klimatizácie; kontrola prívodu klimatizácie
v 04; šírka dverí; skript „návrh vo výbere“ (J-N3-7); rozdelenie výskytu klimatizácie podľa pásiem (iba veta a čip
„Zmeniť na …“, keď celý výskyt patrí do iného pásma). Navyše nepostavené: evaluácie AI pre 06 – 18 (iba testy
`pridajPrace`, suchý beh doterajších evaluácií nad mockom prešiel), pravidlá súvislostí `drez-montaz`
a `spotrebice-zapojenie` (N4), náhľad plôch práce v Správe (plochy sú až v zákazke).

**Ostalo vedome:** škárovacia hmota v rozpočte „1 ks na 15 m²“ (MJ položky firmy je ks, text skladá aj 05); lišta pri
dverách po ručnej úprave bez čísla návrhu (jadro by muselo meniť výstup – odtlačky 09); štart 17 „Obývačka a spálňa“
v staršej zákazke bez značky `spalna` pridá iba Obývačku bez vety; existujúce zákazky nedostanú značky `chodba`, `wc`,
`spalna` (K3) – štarty 08 / 13 / 17 v nich dajú menej (08 háčiky iba do kúpeľne 22,77 €, 13 bez chodbovej skrine
s vetou).

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti. Naplnenie pridá 13 definícií (revízia 1, iba modulom bez
revízie), nad testovacou DB so vzorom 44 nových položiek, 48 cien „príklad“, 4 ceny firmy (09), 62 vlastných prirážok
a značku `spalna` šablóne Spálňa; existujúce ceny, položky ani zákazky nemení – ručné položky 06 – 18 ostávajú
„Pôvodné položky (N)“, suma zákazky sa nemení (K11). Návrat na vydanie pred k17 iba s obnovou zálohy databázy
(`docs/NASADENIE.md` „Kolo k17“).

**Merania:** typecheck a lint 0 / 0; `db:generate` bez novej migrácie; Vitest 297 súborov, 3 133 testov (snímky
01 – 18 a zlaté sady bez úpravy očakávaní); `test:pokrytie` – prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli. **E2E celá sada**
(prešlo / preskočené / zlyhalo; build fázy C pred poslednou opravou „bez ceny“ – po nej `k17-*` a `k14-*` pri desk
a mobil znova 85 / 19 / 0):
desk-1440 446 / 6 / 0, lap-1024 198 / 254 / 0, mobil-390 260 / 192 / 0 (preskočené = testy viazané na inú šírku);
žiadny nestály test (`k4-ponuka` „DPH z klávesnice“ prešiel vo všetkých troch). Nový spec `e2e/k17-konfiguratory.spec.ts`
overuje zlaté sumy štartov na cent pre všetkých 13: 06 1 404,70 € · 07 3 233,28 € · 08 45,54 € · 09 3 561,03 € / 23 ·
10 526,21 € · 11 2 618,78 € · 12 553,55 € · 13 3 672,00 € · 14 2 176,92 € · 15 500,00 € · 16 0,00 € (4 bez ceny) ·
17 2 254,35 € / 22 · 18 1 155,00 € / 14 (podľa zákazky); v staršej zákazke (bez `chodba`, `wc`, `spalna`) 08 22,77 €,
10 453,70 €, 17 1 172,62 €. Zlaté sumy 01 – 05 bez zmeny (01 11 478,86 €, 03 3 008,17 €, 04 2 969,40 €, 05 1 474,05 €).
**axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 36 stavov (13 konfigurátorov s voľbami a s otvoreným výskytom,
prázdne moduly so štartmi, réžia s pásom doplnenia a panelom Agent, Ponuka so všetkými 18, Správa – Dlaždice a voľby
šiestich konfigurátorov) × 1 440 svetlý, 390 tmavý, 1 024 svetlý = 108 behov + 6 po opravách fázy C (16 „bez ceny“,
réžia s panelom), 0 porušení, bez vodorovného pretečenia.
**Výkon** (CPU 4× cez CDP, Event Timing; zákazka so všetkými 18 s voľbami, ~200 položiek; medián / max): otvorenie
Skladania (navigácia → obrazovka pripravená, aj server) 2,0 – 2,1 s; ťuk na dlaždicu 112 / 208 ms (06), 128 / 224 ms
(11), 200 / 344 ms (17 – 31 súčastí); rýchly štart – interakcia 128 / 192 ms (13), 168 / 320 ms (09), 208 / 304 ms
(17), ťuk → uložené na serveri 525 – 588 ms. Cieľ < 50 ms nesplnený (ako 04 / 05); nič som nemenil. Prechod očami 1 440
a 390, svetlý aj tmavý, zákazka so šablónami aj staršia zákazka; 01 – 05 vyzerajú ako pred kolom.

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo; evaluácie AI so skutočným modelom (pre 06 – 18
nie sú – iba testy `pridajPrace` a suchý beh doterajších prípadov nad mockom); generálka naplnenia a aplikácie nad
kópiou ostrej (robí koordinátor – skorá generálka: sumy zákaziek bez zmeny); XLSX s riadkami 06 – 18 očami (iba PDF –
riadky, údaje výrobku v „Materiál / popis“, riadky bez ceny „—“); výkon na skutočnom slabom zariadení (iba CPU 4×
v Chromiu); návrat na vydanie pred k17 bez obnovy databázy; súbeh dvoch používateľov v 06 – 18.

## Kolo k16 – piaty dynamický konfigurátor 05 Podlaha (27. 11. 2026)

**Prečo:** podlaha sa v Exceli rátala ručnými riadkami cenníka (laminát v m², podložka v baleniach, lišty v kusoch),
ktoré rozpočtár prepočítaval z výmer. Zadávateľ schválil ukážku `…/podklady/ukazka05/ukazka-05-podlaha.html`:
rozpočtár vyberie **kartu podlahy** z cenníka a ťukne na miestnosti, rezerva na prerez sa pripočíta, **podložka
v baleniach** a **soklové a prechodové lišty** sa dopočítajú samy a návrh sa dá vziať z pokládky v Stavbe – práca.
Záväzný návrh, rozhodnutia koordinátora (§10.1) a odchýlky pri stavbe po fázach (§11): `docs/KONFIGURATOR-PODLAHA.md`.
Agent a skripty s kartami: `docs/AGENT.md` §15.

**Čo platí teraz:**

- **05 Podlaha** je dynamický konfigurátor na tom istom jadre ako 01 – 04. Jadro dostalo desať všeobecných schopností
  (rozhoduje tvar definície, nikde kód modulu): **karty volieb** (jedna voľba výrobku = jeden výskyt), **rezerva výskytu
  z miestností** s vlastným % (r2(Σ plôch × (1 + r))), **vypnutý hlavný riadok** („neráta sa“), **kusy dlaždíc nad m²
  s podmienkou** (podložka iba pod kartami so značkou, desatinný deliteľ „jedno vystačí na 15 m²“), **odvodené množstvo
  z miestností inej dlaždice** (obvod bez dverí, počet miestností − 1, vynechané miestnosti, živý návrh), **rezerva
  a dĺžka kusu pri pravidle „Počet z množstva“** (⌈r2(obvod × 1,05) ÷ 2,4⌉), **prepojenie na iný konfigurátor** (pás
  návrhu, štart, „Naraz:“, agent a súvislosti z plávajúcej podlahy v 01 – iba na čítanie), **výbery miestností**
  (`soZnackou.okrem`, návrhy „Naraz:“), **riadok a hlavička z položky** (hlavná súčasť – ✕ v rozpočte odoberie celú
  dlaždicu) a **rozpočet naživo po sekciách bez zlučovania** s „odkiaľ“. **Údaje výrobku** (výrobca, dekor, rozmer,
  kód) idú z položky cenníka do riadku ponuky, PDF a XLSX (`udajeDoRiadku`).
- **Obrazovka v zákazke:** tri rýchle štarty, pás návrhu zo Stavby – práca, karty podláh (obrázok položky alebo pokojná
  plôška, výrobca · dekor · rozmer, cena so štítkom), „+ Iná podlaha“, blok podlahy (Kam pôjde, Naraz:, rezerva,
  „Z čoho sa to skladá“ s prepínačom, tiché vety), krok **Podložka a lišty** s „Pridať všetky tri“, vetami s poľami
  („4 bal – jedno vystačí na [15] m²“, „28 ks – obvod … + [5] % · lišta má [2,4] m“), čipmi „Kde“ a počítadlom
  s návrhom; rozpočet naživo v sekcii Materiál; tri nové ikony.
- **Správa → Konfigurátory → Podlaha → Dlaždice a voľby:** box **karty na výber** s **„+ Podlaha z cenníka“** (vybrať
  alebo založiť položku cenníka, názov, „Ráta sa do Podložka pod podlahu“), rezerva na prerez pri dlaždici z miestností,
  pravidlá podložky a líšt ľudskou rečou, záložka **Návrhy** (Naraz:, návrh z iného konfigurátora s mapovaním typov,
  vety v bloku), štart „Ako v konfigurátore Stavba – práca“, box „Ceny a riadky v zákazke“ (rozpočet po sekciách,
  údaje výrobku do ponuky). V Cenníku pri položke podlahy odkaz **„Ponúknuť v konfigurátore“**. Admin uloží zo zákazky
  m² v balení, rezervu a dĺžku lišty, cenu a vlastnú podlahu (nová karta + položka cenníka).
- **Agent a skripty:** „pridaj laminát do obývačky a spálne“, „pridaj podlahu do izieb“, „podlaha ako pokládka“,
  „pridaj podložku a lišty“, „pridaj laminát“ (otázka čipmi) bez AI; AI `navrhni_prace` s kartami; „Uložiť zákazku ako
  skript“ s podlahami; súvislosti po miestnostiach (podlaha bez pokládky, pokládka bez podlahy) v paneli aj v Kontrole
  pred odoslaním.

**Odchýlky od návrhu a ukážky (fázy A – C; podrobne `docs/KONFIGURATOR-PODLAHA.md` §11):**

| Kde | Čo | Prečo |
|---|---|---|
| zostavy Podlahy | úvodná zostava „Laminátová podlaha – materiál“ a zostavy firmy **ostávajú v Správe**, v Skladaní 05 sa **nedajú použiť** (dynamický konfigurátor zostavy nemá); skript s krokom zostavy ich pridá ako ručné položky | precedens 01 („Maľovanie bytu“, „Pokládka podláh“); Admin ich môže deaktivovať (§10.1 bod 8) |
| krok 2 Výmery | **už nepýta „Podlaha – laminát“** (výmera úvodnej zostavy Podlahy); zákazka, ktorá ju má, ju má ďalej | podlaha sa ráta z miestností zákazky (§8.4) |
| podložka | **15 m² v balení je predpoklad** (odvodené z Excelu: 3 balenia na 33,155 m²); balenie Silenzio Duo v cenníku nie je | zadávateľ informovaný; zmení sa v Správe alebo „Uložiť do Správy“ zo zákazky (§10.1 bod 7) |
| rezerva | **jedna rezerva na výrobok** – šikmá chodba a rovná izba s tým istým laminátom majú tú istú rezervu | jeden výrobok = jeden výskyt (R2, UKS 4; §10.1 bod 8) |
| vzorky dekorov | drevné vzorky z ukážky sa **neprenášajú** – karta má obrázok položky cenníka, ak ho firma nahrala, inak pokojnú plôšku s ikonou | pri skutočnej položke by boli vymyslené (§10.1 bod 4, UKS 9) |
| vlastná pokládka v 01 | voľba „Iné“ v plávajúcej podlahe 01 sa do 05 nenavrhuje | mapovanie pozná iba voľby definície 01 (§10.1 bod 8) |
| súvislosť v 01 | opačný smer (v 01 „pokládka bez podlahy v 05“) **sa nestaval** – rozpočtár to uvidí v 05 (pás návrhu, panel) | prvé na odloženie (§10.1 bod 11) |
| testy starého konfigurátora | `k4-skladanie`, `k4-cesta`, `k4-vymery`, `k8-vymery`, `k7-miestnosti` bežia nad **`GENERICKY = 'rezijne-naklady'`** (Režijné náklady) – jedna konštanta v `e2e/priprava/k4-skladanie.ts` | Podlaha je po seede dynamická (§8.5, §10.1 bod 9) |
| texty obrazovky | vety z tvaru definície („Ťuknite na miestnosti, kam podlaha pôjde.“, „Neráta sa – napríklad keď to kupuje klient sám. Podložka pod podlahu, soklové lišty a prechodové lišty sa rátajú ďalej.“), celé názvy volieb („Vinyl SPC, klik má podložku v sebe“), formát 01 – 04 („4 bal“, „1 bal na 15 m²“, „49,45 € / bal“, pole ceny so 4 desatinnými miestami); vety súvislostí bez skloňovania („V miestnosti Kuchyňa …“) | rod a pády názvov definícia nemá; poučenie k15 – nič napevno podľa vzorového bytu |
| karta | druhý riadok bez „príklad ·“ (štítok je pri cene) a bez „· s podložkou“; tiché vety bez ikony ⓘ | údaj „s podložkou“ v položke nie je; ikona `info` v sade nie je |
| Správa | „+ Podlaha z cenníka“ je pod kartou dlaždice (box „karty na výber“), nie v Základe; nová záložka **Návrhy**; frázy agenta sa ukladajú bez diakritiky; nová položka z vlastnej podlahy má predaj dopočítaný pri prirážke na 4 miesta (35 € → 35,00004) | jeden priamy klik; ako seed a 01 – 04 |
| predmet riadku | od štyroch miestností skrátený („Obývačka, Kuchyňa a 3 ďalšie“) ako v 01 – aj v ponuke a PDF | UKS 7 |
| presnosť | všetky kontrolné sumy ukážky na cent (stav „lišta 2,5 m“ presne 2 091,2250 – engine 2 091,2250000033 → 2 091,23 €); rozdiel o cent sa nevyskytol | riadok `own` s prirážkou na 10 miest ako 04 (§10.1 bod 6) |
| PDF / náhľad | sumy riadkov sú rozpočítané na centy k súčtu modulu z enginu – pri troch podlahách má podložka v PDF 197,79 €, v rozpočte naživo 197,78 € (súčet 2 249,23 € v oboch) | existujúce pravidlo dokladu (R40, `lib/klient/zaokruhlenie.ts`), nie novinka 05 |
| šírky | pri 1 024 px dve karty vedľa seba (hranica boxu 640 px, fáza C); pri otvorenom paneli Agent na 1 440 px jedna (panel nič nezakrýva) | ukážka 09; návrh §5 mal 720 px, čo pri bočnom paneli aplikácie dalo pri 1 024 jednu kartu |

**Opravené pri spojení (fáza C):** „+ Podlaha z cenníka“ v Správe ukazovalo pri otvorení „Neuložené zmeny“ aj chybu;
súvislosť k12 „Laminátová podlaha nemá podložku a soklovú lištu“ ponúkala v 05 „Pridať položku“ (ručná položka vedľa
konfigurátora) – teraz „Pridať prácu“ (dlaždica Podložka, potom Soklové lišty); obrázok položky na výšku naťahoval
kartu podlahy; pri 1 024 px boli karty jedna pod druhou. Podrobne `docs/KONFIGURATOR-PODLAHA.md` §11 „Fáza C“.

**Dáta:** **bez migrácie** (posledná 0017), bez novej závislosti. Seed pridá definíciu 05 (iba keď Podlaha nemá
revíziu), 2 položky cenníka s cenou „príklad“ (vinyl SPC 24 / 28,80 €, drevená trojvrstvová 41 / 49,20 €) a pri prvom
naplnení vlastnú prirážku 4 existujúcim položkám podlahy tak, aby ich predaj ostal (29,87 · 26,6 · 31 · 26,5 %);
existujúce ceny, položky, údaje ani zákazky firmy nemení. Vzorová zákazka: 3 ručné položky ostávajú „Pôvodné položky
(3)“, 898,59 € bez zmeny (testovacia DB má 4 = 955,04 €).

**Merania (vetva `k16`, build z commitu caaff3e – po ňom už iba E2E a dokumentácia):** typecheck a lint 0 / 0;
`db:generate` bez novej migrácie; Vitest 244 súborov, 2 575 testov (snímky 01 – 04 bajtovo rovnaké); `test:pokrytie` –
prahy 100 % `lib/kalkulacia` (2 000 / 2 000 príkazov, 1 759 / 1 759 vetiev), `lib/operacie`, `lib/store` prešli
(celkovo 93,92 / 87,29 / 94,4 / 96,25 %). **E2E celá sada** (prešlo / preskočené / zlyhalo): desk-1440 416 / 6 / 0,
lap-1024 178 / 244 / 0, mobil-390 239 / 183 / 0 (preskočené = testy viazané na inú šírku). Pred novým specom fázy C
(zlúčené balíky + dve opravy) desk-1440 407 / 6 / 1 (`k4-sprava-historia` :35 – strict mode pri dvoch selectoch
„Druh zmeny“ hneď po obnovení stránky; samostatne aj v záverečnom behu prešiel, kód sa nemenil), lap-1024 177 / 237 / 0,
mobil-390 235 / 179 / 0. Zlaté sumy 01 11 478,86 €, 02 1 244,32 €, 03 3 008,17 € / 28 a 04 2 969,40 € / 34 overujú E2E
a snímkové testy; 05 na cent (E2E aj jadro nad DB): Laminát do izieb 1 474,05 € / 4, celý byt okrem kúpeľne a WC
2 025,69 €, ako pokládka 1 688,32 €, laminát + vinyl + doplnky 2 099,29 € / 5, lišta 2,5 m 2 091,23 €, drevená
Obývačka 1 291,56 €; vzor 955,04 € (testovacia DB) bez zmeny. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14):
10 stavov (karty, formulár „+ Iná podlaha“, blok s tromi podlahami, krok 2, krok 2 s odporúčaním, hárok rozpočtu pod
1 280 px, panel Agent so súvislosťami, Kontrola pred odoslaním; Správa – karty, „+ Podlaha z cenníka“, Návrhy
a prepojenie) × 1 440 a 390 svetlý / tmavý + 1 024 svetlý = 53 behov, 0 porušení, bez vodorovného pretečenia.
**Výkon** (tri podlahy + doplnky; CPU 4× cez CDP; Event Timing – od ťuku / klávesu po prekreslenie; medián / max):
čip miestnosti 64 / 104 ms (druhý beh 80 / 176), písanie % 64 / 80 ms, m² v balení 80 / 128 ms (88 / 168), „Pridať
všetky tri“ 104 / 200 ms (112 / 176). Všetko pod 300 ms; cieľ < 50 ms nesplnený (ako 04 – generovanie, engine,
zosúladenie a validácia dávky). Prechod očami 1 440 / 1 024 / 390, svetlý aj tmavý, vedľa snímok ukážky 01 – 14;
01 – 04 vyzerajú ako pred kolom (snímky porovnané so snímkami fázy C k15).

**Rozdiely oproti ukážke, ktoré ostali:** pás krokov sú záložky aplikácie a spodná lišta aplikácie (stav, Späť, Ďalej;
ukážka „Pokračovať na ponuku“ v pravom stĺpci), bez pásu „Ukážka…“ a „Začať odznova“; pás miestností „Obývačka
21,8 m²“ (prvok 01; ukážka 21,84); karty bez drevných vzoriek (plôška s ikonou, kým firma nenahrá obrázok); štart bez
riadku s miestnosťami a so sumou zaokrúhlene („4 položky · 1 474 €“); tlačidlo pásu návrhu vedľajšie (ukážka plné);
„4 bal“, „49,45 € / bal“, pole ceny so 4 desatinnými miestami; prechodové lišty ako jednoduchá dlaždica (pol šírky);
veta podložky „podlaha 55,9 m²“ (bez koncovej nuly, rozpis pod ňou s dvoma); miestnosť bez rozmerov iba čip „bez
rozmeru“ (bez vety „chýba rozmer“); karta Podlaha v Správe „od 21,71 € / m²“ so štítkom „príklad“ (príklad majú iné
karty).

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo; evaluácia `prace-karty` so skutočným modelom
(iba mock – púšťa koordinátor); generálka seedu a aplikácie nad kópiou ostrých dát (robí koordinátor); výkon na
skutočnom slabom zariadení (iba CPU 4× v Chromiu); XLSX očami (iba test – hárok Podlaha s výrobcom, dekorom, rozmerom
a kódom); návrat na vydanie pred k16 bez obnovy databázy; súbeh dvoch rôznych používateľov (overené dve okná toho
istého); druhé „Uložiť do Správy“ tej istej vlastnej podlahy (konflikt – iba DB test B2).

## Kolo k15 – štvrtý dynamický konfigurátor 04 Elektroinštalácia (26. – 27. 11. 2026)

**Prečo:** elektroinštalácia sa v Exceli rátala riadkami cenníka (krabice, otvory, káble, prístroje, ističe …), ktoré
rozpočtár musel spočítať po kusoch. Zadávateľ schválil ukážku `…/podklady/ukazka04/ukazka-04-elektroinstalacia.html`:
rozpočtár vyplní **mriežku miestnosti × veci** (zásuvky, vypínače, svetlá, internet) počtami alebo **zvyčajnými
počtami**, krabice, káble, ističe, sekanie a sadra sa dopočítajú a rovnaké položky cenníka sú v rozpočte jeden riadok.
Záväzný návrh, rozhodnutia koordinátora (§10.1) a odchýlky pri stavbe po fázach (§11):
`docs/KONFIGURATOR-ELEKTROINSTALACIA.md`. Agent a skripty s mriežkou: `docs/AGENT.md` §14.

**Čo platí teraz:**

- **04 Elektroinštalácia** je dynamický konfigurátor na tom istom jadre ako 01 – 03. Jadro dostalo všeobecné schopnosti
  (rozhoduje tvar definície, nikde kód modulu): krok so zobrazením **mriežka** (stĺpec smie mať 0 kusov), **zvyčajné
  počty** podľa značiek miestnosti, **číslo pravidla upraviteľné v zákazke** („4 m na kus“, „1 na každé 4 zásuvky“),
  **deliteľ** (nahor) a počet **z riadkov, ktoré naozaj vznikli** (sadra z krabíc), **predaj podľa cenníka**
  (položka s vlastnou prirážkou → riadok `own`), **zlúčené riadky** (rovnaká položka + sekcia = jeden riadok s rozpisom
  „odkiaľ“, sumy krokov a vecí z častí), podmienka „aspoň jeden **nový vývod**“, odporúčanie **„Pridá aj“** (jedno
  tlačidlo, dve dlaždice), podmienený výskyt štartu a stíšený štart („Zákazka nemá kuchyňu.“), box **súhrnu riadkov**
  („Káble sa rátajú samy“).
- **Obrazovka v zákazke:** mriežka (tabuľka od 600 px šírky boxu, užšie karty miestností), pás zvyčajných počtov
  s „Vyplniť zvyčajné počty“ a „Navrhnúť“ v prázdnom riadku, hlavička stĺpca („od 29,74 € za kus“ / „25 ks · 743,57 €“)
  s editorom stĺpca pod mriežkou (voľby s cenou, „Z čoho sa to skladá“, pole „na kus“, ďalší stĺpec „Zásuvky ·
  sadrokartón“), veta deliteľa s poľom, rozpočet naživo po sekciách firmy s „odkiaľ“ a ✕ zlúčeného riadku (vypne všetky
  časti jednou zmenou), 15 čiarových ikon.
- **Správa → Konfigurátory → Elektroinštalácia → Dlaždice a voľby:** „Ako sa ukážu veci“, matica zvyčajných počtov
  (typ miestnosti × veci, „Iná miestnosť“, náhľad), „Ako sa to volá“, „Počet na kus“ s jednotkou, deliteľ, „Rátať kusy
  vecí / riadky, ktoré vzniknú“, značky riadku, „Číslo sa dá zmeniť v zákazke“, odporúčanie „Pridá aj“ a podmienka
  „jej voľba je …“, rýchly štart „podľa zvyčajných počtov“ a „Pridať iba keď“, box „Ceny a riadky v zákazke“.
  Admin uloží zo zákazky do Správy číslo pravidla („5 m na kus“, „1 na každých 5 zásuviek“) aj cenu.
- **Vlastná prirážka položky** (Správa → Cenník, iba konfigurátor s predajom z cenníka): pole „Prirážka: podľa
  konfigurátora / vlastná [38] %“, údaj „vlastná prirážka 38 %“ pri cene; nová nákupná cena ju zachová, zmena prirážky
  konfigurátora prepočíta iba položky bez nej.
- **Agent a skripty:** „vyplň zvyčajné počty“, „pridaj 6 zásuviek do obývačky“, „pridaj 4 zásuvky“ (otázka čipmi
  miestností) bez AI; AI `navrhni_prace` s cieľovým počtom v miestnosti; „Uložiť zákazku ako skript“ so zvyčajnými
  počtami (v inej zákazke podľa jej značiek).

**Odchýlky od návrhu a ukážky (fázy A – C; podrobne `docs/KONFIGURATOR-ELEKTROINSTALACIA.md` §11):**

| Kde | Čo | Prečo |
|---|---|---|
| vlastná prirážka | stĺpec položky cenníka `katalog_polozka.vlastna_prirazka` – **migrácia 0017** (jediná v kole), nie porovnanie `predaj_mj` s prirážkou konfigurátora | `predaj_mj` je história – pri 44 z 52 položiek nákup × 1,1 z importu; po zmene prirážky konfigurátora by sa všetky tvárili ako „vlastná 10 %“ (§10.1 bod 11) |
| predaj podľa cenníka | **iba v 04** (voľba definície `predajZCennika`); údaj a pole vlastnej prirážky ukazuje Správa iba v cenníku takého konfigurátora | ostatné cenníky (01 – 03, starý konfigurátor) predávajú ďalej nákup × prirážka konfigurátora a `predaj_mj` je pre ne iba história; v ostrej DB nemajú položku s iným predajom (0 / 0 / 0). Zjednotenie ostatných cenníkov = samostatné kolo |
| hrebeň prepojovací 1F | ostáva **30,80 €** z cenníka (vlastná prirážka 120 %), seed ho neopravuje | chyba vzorového Excelu (správne 15,40 €); firma ho opraví v Správe prepnutím na „podľa konfigurátora“ – potom Kompletná 2 954,00 € |
| texty | „1 na každé 4 zásuvky“ **číslicou** („každé“ 2 – 4, „každých“ 5+; pri 1 „rovnako ako zásuvky“); nadpis „Z čoho sa to skladá“ ako 03; súhrn karty „1 internetová zásuvka“; „Zásuvky (2)“ | rod výrobku („jeden / jedna“) v dátach nie je; tvary sú dáto definície |
| mriežka | **typ miestnosti pod názvom sa nekreslí** (riadok má iba názov) | typ = značky Admina bez diakritiky („kupelna“) |
| zvyčajné počty | hárok „Zvyčajné počty“ z ukážky je v **Správe** (matica kroku); v zákazke iba pás návrhu a tichý odkaz pre Admina | R3 / UKS 3 – nastavenie firmy patrí do Správy |
| zvyklosti | návrh zvyčajných počtov zo zvyklostí odoslaných ponúk (§8.3) **sa nestaval** | rozsah kola (§10.1 bod 9) |
| „Vyplniť zvyčajné počty“ | vedľajšie tlačidlo (ukážka plné) | jedno hlavné tlačidlo na obrazovke („Ďalej“) |
| klávesnica | Tab preskočí − / + (inak 96 zastávok); šípky menia počet; Enter = ďalší riadok stĺpca | §10.1 bod 6 |
| ikony | 15 (nie 13); Drážkovanie má tvar drážky z 01, „sadra“ sa nekreslí | rovnaké meno ikony v 01 a 02 by zmenilo ich vzhľad |
| Nový rozvádzač | riadok výskytu s rozbalením ako Rozvody v 03 (ukážka zloženie hneď) | generické správanie 03 |
| Cestovné | bez výjazdov veta „Doplňte množstvo – kým nie je, v rozpočte sa neráta.“, v rozpočte bez upozornenia | ako Doprava v 03 (UKS 6) |
| riadok rozpočtu | „40 ks × 0,33 €“, pole ceny so 4 desatinnými miestami | formát 01 – 03, existujúce `PoleCeny` (UKS 8) |
| pás miestností | „7 miestností“ bez ikon okna | definícia 04 okná nepoužíva (01 a 03 ich majú) |
| Správa – matica | prázdne políčko = pravidlo pre typ nie je (platí ďalší typ); „Iná miestnosť“ povinná; náhľad bez šablóny „v novej zákazke“ znie „Na N miestnostiach zo šablóny“ (v ostrej DB iné čísla než 25 / 12 / 16 / 3) | ostrá DB nemá šablónu „v novej zákazke“ |
| Správa – tvar, nie kód | „Ako sa ukážu veci“, deliteľ a „Číslo sa dá zmeniť v zákazke“ sa ukážu aj pri 03 | prvky podľa tvaru definície; 03 sa nezmení, kým Admin neprepne |
| Správa – vlastná prirážka | vlastný malý formulár „Prirážka“ v sekcii Cena; voľba pri novej cene (§10.1 bod 1b) sa nestavala | nová nákupná cena prirážku zachová sama (§10.1 bod 11) |
| agent | „vyplň zvyčajné počty do <miestnosť>“, ktorá niečo má, nič nedá; „pridaj 2 zásuvky do miestnosti Obývačka“ (názov v 1. páde); tvary veci = ďalšie názvy | počty by sa zdvojili; skloňovanie sa nehádá |
| skript | ručne upravené počty v mriežke skript nezopakuje – dá zvyčajné počty a veta to povie | k14 „predvolené miesto s celkovým počtom“ by dal všetky zásuvky pod „Inde“ |
| AI | počet v mriežke je **cieľový** („Kuchyňa 7 → 8“), miestnosti a kusy povinné, `["zvycajne"]` iba kde vec nie je | §10.1 bod 7 |
| test výmer | `e2e/k4-vymery.spec.ts` (polia výmer) beží nad `rezijne-naklady` | 04 má po seede definíciu (§10.1 bod 8) |
| značka `chodba` | `ZNACKY_MIESTNOSTI.Chodba` ostáva `[]`; šablóne Chodba ju pridá seed 04 | inak by sa zmenili vstupy testov 01 – 03 a značka by sa dopĺňala pri každom nasadení |

**Opravené pri spojení (fáza C):** História zmien popisovala zmenu boxu „Ceny a riadky v zákazke“ ako „Časť definície ·
zmenené“; „Aktualizovať cenník touto cenou“ pri položke s vlastnou prirážkou zmenil prirážku bez slova (teraz veta
s nákupom a novou prirážkou); box mriežky nemal ľavý okraj a horný nad stĺpcom miestností (sticky stĺpec prekrýval
rámik); výkon – zoznam prác pre panel Agent a riadky rozpočtu naživo z odložených volieb. Podrobne
`docs/KONFIGURATOR-ELEKTROINSTALACIA.md` §11 „Fáza C“.

**Dáta:** migrácia **0017** (stĺpec `katalog_polozka.vlastna_prirazka`, nullable – starý kód s ním funguje); bez novej
závislosti. Seed pridá definíciu 04 (iba keď 04 nemá revíziu), 5 položiek cenníka s cenou „príklad“ (nákup a predaj ×
1,38), značku `chodba` šablóne Chodba a pri prvom naplnení vlastnú prirážku položkám, ktorých predaj nesedí
s prirážkou konfigurátora (vo vzore 7 × 38 % + hrebeň 120 %) a 5 novým (38 %); existujúce ceny, položky ani nastavenia
firmy neprepíše.

**Merania (vetva `k15`, build z commitu abdaea8 – po ňom už iba E2E a dokumentácia):** typecheck a lint 0 / 0;
`db:generate` bez novej migrácie; Vitest 227 súborov, 2 387 testov (snímky 01 – 03 bajtovo rovnaké); `test:pokrytie` –
prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 93,7 / 87,26 / 94,21 / 96,08 %). **E2E celá
sada** nad týmto buildom (prešlo / preskočené / zlyhalo): desk-1440 393 / 6 / 0, lap-1024 169 / 230 / 0, mobil-390
226 / 173 / 0 (preskočené = testy viazané na inú šírku). Pred fázou C (zlúčené balíky, build 73399e6, bez nového specu)
desk-1440 383 / 6 / 0, lap-1024 168 / 221 / 0, mobil-390 225 / 173 / 0. Zlaté sumy 01 11 478,86 €, 02
1 244,32 € a 03 3 008,17 € / 28 overujú E2E aj snímkové testy; 04 na cent: Kompletná 2 969,40 € / 34, Iba výmena
451,69 € / 8, Kuchyňa 717,73 € / 21, po prepnutí hrebeňa na prirážku konfigurátora 2 954,00 €. **axe** (WCAG 2.2 AA +
best-practice, axe-core 4.14): 7 stavov (04 prázdna, vyplnená, karta rozbalená pri 390, editor stĺpca, rozvádzač;
Správa – zvyčajné počty, cena s prirážkou a formulár novej ceny) × 1 440 a 390 svetlý / tmavý + 1 024 svetlý / tmavý =
44 behov bez vodorovného pretečenia; jediný nález `target-size` pri 390 v prázdnej zákazke na čipe „Vypínače · 0“, ktorý
v tej chvíli prekrýva pevná spodná lišta – po posunutí do pohľadu 0 porušení. **Výkon** (zákazka po Kompletnej + druhý
stĺpec zásuviek + doska, ventilátor, LED; CPU 4× cez CDP; Event Timing – od klávesu / ťuku po prekreslenie; mediány
dvoch behov pred → po fáze C): písanie čísla do bunky 112 / 112 → 96 / 112 ms (max 248 → 232 – prvý kláves), šípka
104 / 112 → 96 / 88, „+“ 104 / 104 → 80 / 88, zmena voľby v editore 152 / 152 → 136 / 128, prepnutie riadku 120 / 120 →
112 / 104, „Vyplniť zvyčajné počty“ 160 / 200 → 128 / 144 (max 288 → 224). Všetko pod 300 ms; cieľ návrhu < 50 ms pri
písaní nesplnený (zvyšok je generovanie, engine, zosúladenie a validácia dávky na každý kláves – zmena tých častí
je mimo bezpečných úprav kola). Prechod očami 1 440 / 1 024 / 390, svetlý aj tmavý, vedľa snímok ukážky 01 – 17; 01, 02
a 03 vyzerajú ako pred kolom.

**Rozdiely oproti ukážke, ktoré ostali:** pás krokov sú záložky aplikácie a spodná lišta aplikácie (stav, Späť, Ďalej;
ukážka „Pokračovať na ponuku“ v pravom stĺpci a Späť / Ďalej v obsahu), bez pásu „Ukážka…“ a „Začať odznova“; typ
miestnosti pod názvom v mriežke; dlaždice Sekania a prípravy s MJ z cenníka („1 m × 294,80 € / m“, „1 ks × 416,90 €“;
ukážka „294,80 € za byt“); Nový rozvádzač so zložením až po rozbalení; „Vyplniť zvyčajné počty“ ako vedľajšie tlačidlo;
hárok zvyčajných počtov v Správe; pri otvorenom paneli Agent (od 768 px) panel prekrýva pravú časť obsahu – pri
širokej mriežke stĺpce vpravo a ✕ editora (rovnako 01 – 03 od k10) – od kola k18 (R5) pri 768 – 1 279 px neplatí.

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo; evaluácia `prace-mriezka` so skutočným
modelom (iba mock – púšťa koordinátor); generálka seedu a aplikácie nad kópiou ostrých dát (robí koordinátor); výkon na
skutočnom slabom zariadení (iba CPU 4× v Chromiu); veta „Aktualizovať cenník touto cenou“ v rozhraní (server overený
DB testom; ručný riadok 04 mimo cenníka so zhodou názvu som naživo nevyrobil); súbeh dvoch rôznych používateľov (overené dve
okná toho istého).

## Kolo k14 – tretí dynamický konfigurátor 03 Zdravotechnika (26. 11. 2026)

**Prečo:** zdravotechnika sa v Exceli rátala riadkami cenníka (montáž misy, predstenový systém, ventily …), ktoré
rozpočtár musel poznať a spočítať po kusoch. Zadávateľ schválil ukážku `…/podklady/ukazka03/ukazka-03-zdravotechnika.html`:
rozpočtár vyberá **veci** (WC závesné, umývadlo, radiátor …), ťukne miestnosť a montážne riadky sa poskladajú samy.
Záväzný návrh, rozhodnutia koordinátora (§10.1) a odchýlky pri stavbe po fázach (§11): `docs/KONFIGURATOR-ZDRAVOTECHNIKA.md`.
Agent a skripty s vecami: `docs/AGENT.md` §13.

**Čo platí teraz:**

- **03 Zdravotechnika** je dynamický konfigurátor na tom istom jadre ako 01 a 02 (definícia, voľby, generované riadky,
  strážca, Vrátiť) – bez SQL migrácie. Jadro dostalo všeobecné schopnosti (rozhoduje tvar definície, nikde kód modulu):
  zdroj množstva **kusy po miestnostiach** (kusy v miestnostiach + „Inde“, kam ide prvý kus podľa značiek a okien),
  dlaždica **bez hlavného riadku** (všetky riadky sú súčasti s prepínačom), súčasť **iba pri voľbe** a **počet na kus**,
  pravidlo **počet kusov dlaždíc so značkou** (Rozvody „podľa počtu pripojení“), cena súčasti podľa voľby (vlastný
  radiátor), odporúčanie **z iného konfigurátora** s výskytom (v 01 stierkovanie a maľba → „Zložiť a vrátiť“), jeden čip
  „Ešte sa hodí“ za viac riadkov, vlastná položka veci × počet kusov, prepísaná cena platí pre **položku cenníka v celom
  03** (`prepisPodlaPolozky`).
- **Obrazovka v zákazke:** pás miestností (štítky s oknom, „7 miestností · 4 s oknom“, ten istý editor ako 01), rýchle
  štarty (Kompletná zdravotechnika bytu 28 položiek · 3 008 €; v zákazke bez miestností povedia, čo vypadne, a štart bez
  výsledku je stíšený), dlaždica veci („od 141,57 € za kus“ / „2 ks · spolu 283,14 €“), **Kde a koľko** (čip miestnosti
  = +1 kus, „−“, „Inde“, návrh „Do každej miestnosti s oknom · 4“), voľby s cenou na čipe, **Z čoho sa to skladá**
  (ľudský názov, položka cenníka, „2 × [cena] € / ks“, štítok, suma), Rozvody s vetou „4 pripojenia – podľa toho, čo
  ste vybrali …“, odporúčanie v Kúrení, Doprava, rozpočet naživo.
- **Správa → Konfigurátory → Zdravotechnika → Dlaždice a voľby:** „Kusy po miestnostiach“ s blokom „Kam ide prvý kus“,
  „Bez hlavného riadku“, značky, „Počet na kus“, „Iba pri voľbe“, pravidlo počtu kusov dlaždíc so značkou, text čipu,
  odporúčanie „Iba keď v inom konfigurátore“ s výskytom, rýchly štart s „Kde“ a náhľadom; karta veci „od … € za kus ·
  N riadkov“. Admin uloží zo zákazky do Správy prepísanú cenu položky, vlastný radiátor aj vlastnú položku veci.
- **Agent a skripty:** „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“ bez AI (obrazovka prejde na krok veci
  a rozbalí ju), AI `navrhni_prace` s vecami, „Uložiť zákazku ako skript“ s vecami (v inej zákazke kusy podľa jej
  značiek a okien).

**Odchýlky od návrhu a ukážky (fázy A – C; podrobne `docs/KONFIGURATOR-ZDRAVOTECHNIKA.md` §11):**

| Kde | Čo | Prečo |
|---|---|---|
| Doprava | bez kilometrov prázdne pole s focusom a veta „Doplňte kilometre – kým nie sú, v rozpočte sa neráta.“; v rozpočte naživo **žiadny riadok** (ukážka 0 €) | generátor nevyrába riadok s množstvom 0 (rozhodnutie koordinátora, §10.1 bod 15) |
| predmet riadku | rozpočet naživo a PDF píšu **názov položky cenníka + miestnosti** („Montáž predstenového systému … – Kúpeľňa, WC“); ľudský názov („Predstenový systém“) je v editore nad položkou | ako 01 / 02 a doterajšie ponuky (§10.1 bod 16); zmena by bola iba dáto |
| ✕ pri riadku | ✕ v rozpočte naživo **vypne riadok** (súčasť), aj pri veci s jediným riadkom; vec sa odoberá v dlaždici | ako 01 / 02 (UKS bod 11); ukážka by vec odobrala |
| vlastná voľba | pridaná voľba (vlastný radiátor) je **za** „Dodá klient“, „+ vlastný“ je posledný | poradie volieb definície (`volbyParametra`), ukážka ju dávala pred „Dodá klient“ |
| miestnosti | WC sa hľadá **značkou** `wc` (šablóne „WC“ ju pridal seed), nie názvom; staršie zákazky ju nemajú – prvé WC ide do Kúpeľne, ťuknutím sa presunie | nič napevno podľa názvu (R2) |
| kód miestnosti | kód novej miestnosti sa **neopakuje** po odobratí (ani v 01 – opravuje tichú nepresnosť 01: výskyt sa už neprilepí k novej miestnosti so starým kódom) | kusy odobratej miestnosti by sa inak „presťahovali“ do novej |
| úprava miestností | ten istý rozbaľovací editor v páse ako 01, nie prechod do kroku Výmery; ukazuje aj rozmery | §10.1 bod 14 – rovnaký produkt ako 01 |
| rýchly štart | po kliku skočí na prvý krok (Rozvody) ako 01 / 02; ukážka ostala na Kúpeľni | jedno správanie štartov |
| oznam s Vrátiť | v spodnej lište, nie plávajúci toast | ako 01 / 02 |
| „Uložiť do Správy“ | text slotu zo Správy (nie „Uložiť aj do Správy“), iba Admin | ako 01 / 02 |
| „od … za kus“ | aj pri veciach bez volieb; Rozvody pri predvolenej voľbe „880,00 €“ (bez „od“, bez „za kus“) | jedna funkcia `cenaZaKus` |
| odobratie veci | cez hlavičku dlaždice s oznamom a Vrátiť (v 01 vypnutie dlaždice oznam nemá) | ako skupina v 02 |
| zákazka bez miestností | veta v páse a pri „Kde a koľko“ („ťuknutím na „Inde“ pridáte jeden kus“); rýchly štart povie, čo vypadne („Radiátor sa nepridá – zákazka nemá miestnosť s oknom“), štart bez výsledku je stíšený s vetou „Najprv pridajte miestnosť s oknom.“ | nová zákazka u zadávateľa začína bez miestností (doplnok koordinátora, fáza C) |
| ikona Rozvodov | vlastná ikona `rozvody` z ukážky (rúry s kolenom); `rura` 01 a 02 sa nemení | fáza C – `rura` pripomínala „#“ |
| Rozvody – riadok | ľudský názov „Pripojenia“ nad položkou „Rozvod vody a odpadu k jednému pripojeniu“; MJ riadku `ks` („3 ks × 145,00 €“) | fáza B1 / C – predtým takmer duplicitný text a „3 sety“ |
| Správa | zdroj „Kusy po miestnostiach“ a návrh „Miestnosti s oknom“ sa ponúkajú aj v 01 / 02 (možnosti výberu); vymazanie návrhu pri zmene zdroja platí aj v 01; podnadpis rýchleho štartu je pre všetky definície rovnaký; karta „Vlastná položka / Vlastný materiál“ v definícii bez plôch (02, 03) píše „Názov, jednotka, množstvo a cena“ | B2 a fáza C – žiadne nové polia v 01 / 02, iba voľby a pravdivé texty |
| Správa – náhľady | náhľad rýchleho štartu a odporúčania pri veciach ráta aj miestnosti šablóny bez rozmerov | pri veciach rozmery nerozhodujú (fáza C) |
| agent – príklad | pod poľom „pridaj 4× radiátor“ (počet = kusy návrhu v zákazke), bez miestností „pridaj wc závesné“; množné číslo sa nehádá | príklad musí pravidlom naozaj prejsť; skloňovanie názvov z definície sa nehádá (ako k11) |
| AI | návrh „do každej miestnosti s oknom“ ako `["navrh"]`, nie nový enum; blok 03 skrátený (~0,7 – 0,85 tis. tokenov) | schéma a popis nástroja ostali bajtovo rovnaké (cache 01) |
| skript | vec, ktorú skript nezopakuje presne (kusy v iných miestnostiach, prepnuté riadky), veta povie jej rečou – „skript dá kusy na predvolené miesto s predvolenými riadkami“; v zákazke bez miestností „Veci sú pod „Inde“ …“ a „Nepridané: Radiátor – zákazka nemá miestnosť s oknom.“ | fáza C – predtým veta o prácach a o Výmerach |

**Opravené pri spojení (fáza C):** „Uložiť do Správy“ pri vlastnej položke veci chýbalo v rozhraní (server B2 ho vedel);
príklad pod poľom agenta v 03 ukazoval Rozvody namiesto veci; odpoveď agenta „(spolu N ks)“ rátala iba jeden výskyt
veci; veta skriptu v zákazke bez miestností hovorila o Výmerach a mlčala o nepridanom radiátore; rýchle štarty v zákazke
bez miestností ukazovali „0 položiek · 0 €“ ako bežnú ponuku; chyba „Doplňte názov práce.“ pri vlastnej položke veci;
nápoveda „Počet na kus“ v úzkom stĺpci; karta veci v Správe bez „od … € za kus“; karta „Vlastná položka“ v Správe s „odkiaľ
množstvo“. Podrobne `docs/KONFIGURATOR-ZDRAVOTECHNIKA.md` §11 „Fáza C“.

**Dáta:** bez migrácie (`db:generate` nič nevytvorí); bez novej závislosti. Seed pridá definíciu 03 (iba keď 03 nemá
revíziu), 3 položky cenníka s cenou „príklad“ (Rozvod k pripojeniu 145,00 €, Montáž vane 95,00 €, Montáž batérie
vaňovej 38,50 €), MJ `ks` jedinej položke, ktorá MJ nemala, a šablóne miestnosti „WC“ značku `wc`; existujúcu cenu,
položku, MJ ani nastavenie firmy neprepíše.

**Merania (vetva `k14`, záverečný build z commitu 6519e8e – po ňom už iba E2E a dokumentácia):** typecheck a lint
0 / 0; `db:generate` bez novej migrácie; Vitest 212 súborov, 2 195 testov (aj `snimka-0102.test.ts` – výstup 01 a 02
bajtovo rovnaký); `test:pokrytie` – prahy 100 % `lib/kalkulacia`, `lib/operacie`, `lib/store` prešli; build 2× (zámok).
**E2E celá sada** nad týmto buildom: desk-1440 358 prešlo / 6 preskočených / 1 zlyhal / 4 nespustené – zlyhal test
`e2e/k14-zdravotechnika.spec.ts` (zastaraný predpoklad, že vzorová zákazka nemá pri WC značku wc; v čerstvej DB ju má)
a sériový spec za ním nebežal; po rozdelení testu ten spec desk-1440 13 / 13 prešlo, teda desk 364 prešlo / 6
preskočených / 0 zlyhalo; lap-1024 154 / 216 / 0; mobil-390 206 / 164 / 0 (preskočené = testy viazané na inú šírku).
Pred fázou C (zlúčené balíky, build 020d213) desk-1440 351 / 6 / 0. Zlaté sumy 01 11 478,86 € / 30 riadkov a 02
1 244,32 € / 21 riadkov overuje E2E aj snímkový test. **axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 8 stavov
(03 prázdny, bez miestností so stíšeným štartom, s vecami, editor veci s vlastnou položkou, Rozvody, Kúrenie
s odporúčaním; Správa – stránka 03, riadok veci s „Počet na kus“) × 1 440 a 390 svetlý / tmavý + 1 024 svetlý = 40
behov bez porušenia a bez vodorovného pretečenia. **Výkon** (zákazka po Kompletnej + umývadlo, vaňa, WC navyše – 33
riadkov 03, CPU 4× spomalené cez CDP, čas od kliku po snímku s novým textom, 10 meraní): pridať kus medián 73 ms (max
124 ms – prvé), zmena voľby batérie 75 ms (max 107 ms), prepnutie riadku 64 ms (max 120 ms), vykreslenie kroku
s piatimi vypnutými vecami („od … za kus“ cez kombinácie volieb) 32 ms (max 58 ms), pridať kus pri štyroch vypnutých
veciach v kroku 73 ms (max 99 ms) – bez zapamätania `cenaZaKus` je všetko pod 300 ms. Suchý beh evaluácií nad mockom
(`prace-skladanie prace-vymery prace-nic prace-veci agent-kupelna`) 5 ✔. Prechod očami 1 440 / 1 024 / 390, svetlý
aj tmavý, vedľa snímok ukážky 01 – 12; 01 vyzerá ako pred kolom.

**Rozdiely oproti ukážke, ktoré ostali:** pás krokov sú záložky aplikácie (ako 01 / 02), bez tichého pásu „Ukážka…“,
bez hárku simulácie miestností a bez „Pokračovať na ponuku“ v pravom stĺpci; spodná lišta aplikácie (stav, Späť,
Ďalej) aj na mobile (ukážka „Spolu bez DPH“ a „Rozpočet (5)“); predmet riadku v rozpočte naživo je názov položky cenníka;
rýchly štart skočí na Rozvody; v zákazke bez miestností má karta Kompletnej o riadok viac (čo vypadne).

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo; súbeh dvoch rôznych používateľov (overené
dve okná toho istého používateľa); evaluácie AI so skutočným API (iba mock); generálka seedu nad kópiou ostrých dát
po fáze C (robí koordinátor); výkon na skutočnom slabom zariadení (iba CPU 4× v Chromiu); „Uložiť do Správy“ pri 390
(ukladacie toky iba pri 1 440).

## Kolo k13 – druhý dynamický konfigurátor 02 Stavba – materiál (26. 11. 2026)

**Prečo:** materiál k prácam (lepidlá, hmoty, tvárnice, farby, sadrokartón …) sa v Exceli rátal ručne; zadávateľ
schválil ukážku `…/podklady/k13/ukazka-02-stavba-material.html`, v ktorej sa materiál poskladá sám z prác prvého
konfigurátora. Záväzný návrh, rozhodnutia koordinátora (§11) a odchýlky pri stavbe po fázach (§12):
`docs/KONFIGURATOR-MATERIAL.md`. Agent a skripty s materiálom: `docs/AGENT.md` §12.

**Čo platí teraz:**

- **02 Stavba – materiál** je dynamický konfigurátor na tom istom jadre ako 01 (definícia, voľby, generované riadky,
  strážca, Vrátiť) – bez SQL migrácie. Skupina materiálu sa ponúkne iba pri práci, ktorá v 01 je; množstvo sa ráta zo
  spotreby na prácach 01 (násobky, „navyše“, rezerva skupiny 0 / 5 / 10 / 15 %, celé balenia) a výpočet je pri riadku
  slovami („38,2 m² × 5,5 kg = 210,1 kg + 10 % rezerva → 10 vriec po 25 kg“).
- **Obrazovka v zákazke:** pás „Práce zo Stavby – práca“ (čipy s množstvom, „Upraviť práce“), rýchle štarty „Materiál ku
  všetkým prácam“ a „Iba lepidlá, hmoty a farby“, kroky iba s prácami + Ostatný materiál, varianty výrobku s cenou za
  balenie a „odporúčané pre …“ (pri pridaní skupiny sa zvolí odporúčaný, potom sa variant sám nemení), „dodá klient“,
  „Ešte sa hodí“, „+ Vlastný materiál“, „Ako sa to ráta“ (spotreba a balenie pre túto zákazku), stíšená skupina, keď
  práca zanikne (Odobrať / Vrátiť), rozpočet naživo.
- **Väzba 01 → 02:** každá zmena prác alebo zapnutia 01 (obrazovka, krok 1, Ponuka, agent, skript, AI) prepočíta 02
  v tej istej dávke a jedno Vrátiť vráti oboje; server zmenu 01 bez riadkov 02 odmietne ako konflikt. Vypnutá 01 =
  skupiny 02 stíšené, suma 0, veta v páse prác.
- **Správa → Konfigurátory → Stavba – materiál → Dlaždice a voľby:** „Materiál k práci“ (práca, „Iba pri“), riadky
  materiálu s formulárom spotreby (ľudskou rečou, náhľad vety výpočtu na 10 m²), varianty, rezerva, odporúčania,
  rýchle štarty; zmena = nová revízia, rozpracované zákazky ostávajú na svojej. Admin uloží zo zákazky do Správy
  spotrebu a balenie („Ako sa to ráta“), cenu výrobku aj vlastný variant.
- **Ceny „príklad“:** 40 položiek materiálu bez akejkoľvek ceny dostalo cenu z ukážky so štítkom „príklad“; Kontrola
  pred odoslaním na ne upozorní (01 aj 02, neblokuje), skok vedie na riadok.

**Odchýlky od návrhu a ukážky (fázy A – C):**

| Kde | Čo | Prečo |
|---|---|---|
| „Ako sa to ráta“ | v zákazke iba spotreba a balenie; vrstvy, strany, rozostup a „set na“ iba v Správe (ukážka ich dovolila meniť v zákazke) | rozhodnutie koordinátora k bodu 5 návrhu – jedno miesto pre konštrukčné násobky |
| zaokrúhľovanie | rovnaký výrobok vo viacerých skupinách (Penetrácia hĺbková pri stierkovaní, nivelizácii, dlažbe, obklade, maľbe) sa zaokrúhľuje na celé balenia **za každú skupinu zvlášť** – nezlučuje sa | tak je to v schválenej ukážke (rozhodnutie koordinátora) |
| ceny „príklad“ 02 | nákup v cenníku na desaťcenty (12,60 €), predaj v zákazke na centy (13,86 €; ukážka 13,90 €); zlatá sada nad vzorom 1 244,32 € predaj / 1 131,20 € náklad | nákup na centy dával 13,904 €, na 4 miesta 16,0001 €; okrúhla cena v cenníku |
| odporúčaný variant | pri pridaní skupiny (klik, rýchly štart, skript) sa zvolí odporúčaný (Obklad 120 × 60 → Flexibilné), potom sa sám nemení – presúva sa iba text „odporúčané …“ | rozhodnutie koordinátora k bodu 7 (ukážka) namiesto prísneho R3 |
| kroky | viditeľné iba kroky s prácami, Ostatný materiál a otvorený krok; adresa skrytého kroku presmeruje | ukážka; adresa kroku ostáva index |
| pás miestností | v 02 nie je | materiál sa neráta z miestností, ale z prác |
| poznámka „Ukážka …“ a hárok simulácie prác | nie sú (štítok „príklad“ je pri cene; práce sa menia v 01) | R6, ako pri 01 |
| „Uložiť do Správy“ | text „Uložiť do Správy“, iba Admin, iba pri upravených hodnotách; vlastný variant sa ukladá pri jeho cene, jeho spotrebu potom Admin upraví v Správe | slot zo Správy ako v 01; spotreba vlastného variantu nemá v Správe kam ísť, kým variant nie je |
| veta výpočtu | v Správe aj v zákazke tá istá funkcia (`textVypoctu`): spotreba pred násobkami, spotreba a balenie na 3 desatinné miesta | fáza C – predtým mala Správa vlastnú vetu v inom poradí |
| jednotka spotreby | voľný text s návrhmi (kg, l nie sú v číselníku MJ); riadok bez balenia potrebuje MJ z číselníka | MJ riadku ide do rozpočtu, jednotka spotreby iba do vety |
| položka v inej MJ | Správa pri výbere položky pre riadok materiálu s inou MJ povie „Cena položky je za ks, riadok počíta vrecia – skontrolujte cenu.“; neblokuje | seed doplnil prázdne MJ položiek MJ riadku; iná MJ je možná zámerne (napr. cena za kus pri balení) |
| AI | AI nemení 02 (položky z AI v 02 sú pôvodné položky); mení práce v 01 a 02 sa prepočíta | R9 – návrh 01 sa nesmie zmeniť |
| pravidlo a paleta v 02 | ponúkajú iba skupiny, ktorých práca je, a Ostatný materiál (ani zapnutú stíšenú skupinu); „pridaj materiál na …“ hovorí „Pridaný materiál“ | skupina bez práce by sa nerátala |
| skripty | skupina, ktorú zákazka už má: „materiál už je pridaný – skript ho nemení“; prepnuté riadky, ručné počty a „Ako sa to ráta“ skript nenesie (veta ich spočíta medzi ručné úpravy) | krok skriptu je výskyt so voľbami, nie stav riadkov |
| skript z návrhu AI | miestnosti iba „všetky“ alebo jednou značkou; viac značiek a doplnok („bez mokrých“) iba „Uložiť zákazku ako skript“ | fráza príkazu by v inej zákazke vybrala iné miestnosti (docs/AGENT.md §10.4) |
| upozornenie „príklad“ | dotkne sa aj 01 – konfigurátor s príkladmi má „1 upozornenie“ namiesto „Hotové“ a riadok v Kontrole pred odoslaním | ceny „príklad“ sú vymyslené; upozornenie sa dá vyriešiť skutočnou cenou |

**Opravené pri spojení (fáza C):** pozri `docs/KONFIGURATOR-MATERIAL.md` §12 „Fáza C“ – jedna veta výpočtu, veta pri
položke v inej MJ, „Uložiť do Správy“ pri vlastnom variante (predtým chýbalo, hoci server to vedel, a veta pri
spotrebe odkazovala na neexistujúce tlačidlo), slot „Uložiť do Správy“ po zmene hodnoty ponúkne uloženie znova (predtým
ostal oznam „Uložené“ z predošlého uloženia aj pri inom variante), „Pridaný materiál“ a „materiál už je pridaný“,
skript z návrhu AI nezovšeobecní konkrétne miestnosti (regresia zo zlúčenia – padal `e2e/k11-agent-prace.spec.ts`).

**Dáta:** bez migrácie (`db:generate` nič nevytvorí); bez novej závislosti. Seed (`naplnSpravu`) založí definíciu
02, 5 nových položiek, 7 MJ balení, ceny „príklad“ iba položkám bez ceny a doplní prázdne MJ položiek 02 (idempotentne).

**Merania (vetva `k13`, záverečný build z commitu 5873210 – po ňom už iba E2E očakávania a dokumentácia):** typecheck
a lint 0 / 0; `db:generate` bez novej migrácie; Vitest 199 súborov, 2 021 testov; `test:pokrytie` – prahy 100 %
`lib/kalkulacia`, `lib/operacie`, `lib/store` prešli; build 3× (zámok). **E2E celá sada (337 testov)** nad týmto
buildom: desk-1440 329 prešlo / 6 preskočených / 2 zlyhali, lap-1024 149 / 186 / 2, mobil-390 190 / 147 / 0 – obe
zlyhania boli to isté zastarané očakávanie v `e2e/k13-sprava-material.spec.ts` (náhľad vety po zjednotení má pevné
medzery a „12,10 m²“), po úprave ten spec desk + lap 9 prešlo / 1 preskočený / 0 zlyhalo (mobil ho v celom behu už
mal upravený). Preskočené = testy viazané na inú šírku. Nový `e2e/k13-svy.spec.ts` (8 testov, desk). **axe** (WCAG 2.2
AA + best-practice): 14 stavov × 1 440 / 390 × svetlý / tmavý = 56 behov bez porušenia a bez vodorovného pretečenia –
02 prázdny, bez prác, so skupinami, „Ako sa to ráta“ + vlastný variant + vlastný materiál, stíšená skupina, 01 vypnutá,
Admin „Ako sa to ráta“ s „Uložiť do Správy“ a dialóg, Čitateľ; Správa – stránka, Základ, riadok so spotrebou, položka
v inej MJ, Varianty a rezerva. **Výkon** (zákazka s 12 skupinami / 30 riadkami 02 a 21 výskytmi prác 01, CPU 4×
spomalené cez CDP, čas od kliku po snímku s novým textom, 10 meraní): prepnutie variantu medián 79 ms (max 220 ms – prvé),
rezerva medián 55 ms (max 71 ms), hrúbka nivelizácie v 01 (prepočíta aj 02) medián 95 ms (max 169 ms). Prechod očami
1 440 / 1 024 / 390 vedľa snímok ukážky, poradie pri klávesnici v 02 (pás prác → kroky → skupina → riadky) logické.

**Rozdiely oproti ukážke, ktoré ostali:** ceny „príklad“ na centy (13,86 € namiesto 13,90 €, 8,91 € namiesto 8,90 €);
pás krokov sú záložky aplikácie – pri 1 024 px s bočným panelom je „Ostatný materiál“ čiastočne za okrajom (riadok sa
posúva vodorovne, ako v 01); rýchle štarty na mobile v posuvnom riadku a „Ďalej: Murovanie a omie…“ skrátené (ako v 01);
jednotka balenia sa pri cene ukazuje značkou z číselníka („€ / rol“); rozpočet naživo pri všetkých skupinách stíšených
hovorí „Zatiaľ nič. Pridajte materiál k práci …“; v Správe → Cenník majú 7 položiek 02, ktoré definícia nepoužíva, MJ
prázdnu („/ —“; seed dopĺňa MJ iba použitým).

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo; súbeh dvoch rôznych používateľov (overené dve
okná toho istého používateľa); evaluácie AI so skutočným API (iba mock); generálka nad kópiou ostrých dát (bez migrácie,
seed je idempotentný – nespúšťal som ho nad ostrou DB); výkon na skutočnom slabom zariadení (iba CPU 4× v Chromiu).

## Kolo k12 – súvislosti v dynamickom konfigurátore ponúknu prácu, veta bez AI aj v Skladaní (25. 11. 2026)

**Prečo:** v Skladaní 01 panel Agent pri „Obklad nemá silikón“ ponúkal „Pridať položku“ (ručná položka bez množstva,
MJ a ceny), hoci konfigurátor má prácu Silikónovanie s množstvom aj cenou – dve cesty k tej istej veci a tá z panela
horšia. Poznámka pri nedostupnej AI v Skladaní nehovorila, že skripty firmy a pravidlá bez AI fungujú ďalej. Návrh
a stav: docs/AGENT.md §11.

**Čo platí teraz:**

- **„Pridať prácu“** v Kontrole súvislostí dynamického konfigurátora (obrazovka konfigurátora, právo meniť): keď má
  konfigurátor na chýbajúcu vec prácu, ktorej zapnutie ju naozaj pridá, riadok ponúkne „Pridať prácu“ a pod textom
  „Práca: Silikónovanie (Obklady)“. Klik = čip práce pri „pridaj <práca>“: dlaždica zapnutá ako klik, jedna dávka,
  jedno „Vrátiť“ vo výsledku panela („Pridaná práca: Silikónovanie (Obklady).“, bez AI), konfigurátor na kroku práce
  (zložená rozbalená), riadok sa sám zmení na splnený, úloha `pravidlo`. Žiadny návrh AI, ručná položka ani volanie
  servera navyše. V 01: Silikónovanie (obklad → silikón) a Nivelizácia (dlažba → nivelácia); penetrácia, sieťka,
  špárovanie (súčasti) a hydroizolácia (bez práce) majú ďalej „Pridať položku“. Ostatné konfigurátory sa nemenia.
- **Veta bez AI v Skladaní:** poznámka pod poľom aj veta pod „Toto zatiaľ neviem.“ = „… Skripty firmy, pravidlá bez AI
  aj výpočty fungujú ďalej.“ – tá istá funkcia ako agent na ostatných obrazovkách (`bezAiAgenta`, `lib/ai/hlasky.ts`).

**Odchýlky od zadania a rozhodnutia nad jeho rámec:**

| Kde | Čo | Prečo |
|---|---|---|
| overenie nasucho | požiadavku musí splniť **hlavný riadok** novej práce, nie jej súčasť (navyše k vyhodnoteniu tým istým porovnaním) | súčasť Dlažby „Špárovanie dlažby“ sedí na vzor „špárov…“ – bez toho by sa pri „Obklad nemá špárovanie“ ponúkla Dlažba (hádanie) |
| riadok s viacerými chýbajúcimi | riadok ponúkne prácu prvej požiadavky, ktorá ju má; zvyšok ukáže po kliku („Obklad nemá špárovanie a silikón“ s vypnutým prepínačom Špárovanie → Pridať prácu Silikónovanie → „Obklad nemá špárovanie“ → Pridať položku) | zadanie hovorí o jednej požiadavke; jedno tlačidlo v riadku (390 px), každá vec najlepšou cestou |
| kandidáti | vlastné práce zákazky („Vlastná práca“) kandidátmi nie sú | zadanie: „ponúkané dlaždice definície“ |
| Tabuľka konfigurátora | riadky majú „Pridať položku“ ako doteraz | práce prihlasuje obrazovka konfigurátora (ako pri „pridaj <práca>“); druhá cesta zapínania by bola kópia |
| server | `POST /api/ai/asistent` prijme `suvislosti` aj ako zoznam pravidiel; návrh „Pridať položku“ (`ai_navrh`) sa pripraví iba pre pravidlá bez práce (kontrola na pozadí) alebo kliknuté pravidlo | inak by kontrola na pozadí uložila návrh AI aj pre pravidlo s „Pridať prácu“ (zadanie: žiadny `ai_navrh`) |
| pole a návrh | po kliku je v poli „pridaj Silikónovanie“ a čakajúci návrh AI sa zahodí (ako pri novom príkaze) | pole a výsledok panela majú hovoriť to isté; návrh by inak ostal visieť v obchode |
| focus | po kliku ide focus na riadok súvislosti (tlačidlo zmizne); veta s „Vrátiť“ je v oblasti stavu panela | focus by spadol na `body`; focus na „Vrátiť“ by pri podržanom Enter zmenu hneď vrátil |
| veta bez AI | `bezAiAgenta` aj pre vetu pod „Toto zatiaľ neviem.“ po príkaze poradcu v Skladaní (nielen poznámka); vetu, ktorá to už hovorí, nemení | v tom istom paneli by inak boli dve rôzne vety o tom istom stave |

**Opravené pri teste (stará chyba, nie z tohto kola):** panel skladal návrh „Pridať položku“ v prehliadači s jedným
id pre všetky nové položky, takže riadok s dvoma chýbajúcimi požiadavkami („Umývadlo nemá batériu a sifón“, „Obklad
nemá špárovanie a silikón“) tlačidlo nemal vôbec – v žiadnom konfigurátore. Teraz má každá položka iné id
(`idNavrhuSuvislosti` v `components/asistent/AsistentKontext.tsx`); uložený návrh dáva server so svojimi id ako doteraz.
Toto je jediná zmena, ktorú vidno aj v konfigurátoroch bez definície (riadok s dvoma chýbajúcimi má „Pridať položku“).

**Čo kolo nerieši (nestavalo sa):** súčasti prác v súvislostiach (požiadavky splniteľné iba súčasťou: penetrácia
a sieťka Stierkovania, špárovanie Obkladu), zmena a odobratie prác príkazom, nové pravidlá súvislostí, ďalšie
dynamické konfigurátory, zmena modelu AI, Správa.

**Dáta:** bez migrácie (`db:generate` nič nevytvorí); bez novej závislosti.

**Merania (vetva `k12`, záverečný build z commitu 9babd6c – po ňom už iba dokumentácia):** typecheck a lint 0 / 0;
`db:generate` bez novej migrácie; Vitest 188 súborov, 1 858 testov; `test:pokrytie` – prahy 100 % `lib/kalkulacia`,
`lib/operacie`, `lib/store` prešli (beh s `--testTimeout=60000`: server bol pod záťažou iných webov – load 23 – 26,
a dva behy s predvoleným limitom 5 s padli na časovom limite ťažkých testov, ktorých sa kolo nedotýka – `ukazka`,
`nahodne`, `zosit`, `pohlady/shell` – druhý beh bol zastavený pred koncom; bez neho prešiel aj bežný `pnpm test`); E2E celá sada (312 testov) nad týmto buildom desk-1440
306 prešlo / 6 preskočených / 0 zlyhalo, lap-1024 147 / 165 / 0, mobil-390 180 / 132 / 0 (preskočené = testy viazané
na inú šírku; nový `e2e/k12-suvislosti-prace.spec.ts` má 7 testov pri desk-1440 aj mobil-390); axe (WCAG 2.2 AA
+ best-practice) – panel Agent s Kontrolou súvislostí a „Pridať prácu“ v Skladaní 01 pred klikom aj po ňom, 1 440
a 390 px, svetlý aj tmavý: 8 behov bez porušenia a bez vodorovného pretečenia; prechod očami 1 440 (tmavý aj svetlý)
a 390 (tmavý) vrátane ovládania klávesnicou (Tab na „Pridať prácu“, Enter, viditeľný focus na riadku).

**Neoverené:** skutočný netechnický používateľ; čítačka obrazovky naživo (overené iba axe, mená a programový focus);
rýchlosť vyhodnotenia nasucho na pomalom počítači (meraná iba na serveri); generálka nad kópiou ostrých dát (kolo
sa ostrých dát netýka – pravidlá aj generátor sú bez zmeny); keď si Tabuľka konfigurátora vyžiada návrh „Pridať
položku“ a používateľ sa vráti na obrazovku konfigurátora, riadok ponúkne prácu a čakajúci návrh na serveri ostane
nevyužitý (ako pri iných zmenách doteraz). Popri tom videné, nemenené: pri otvorenom paneli na desktope môže byť
zapnutá dlaždica v pravom stĺpci mriežky pod panelom (rozloženie z k10 – rovnako pri „pridaj <práca>“).

## Kolo k11 – agent rozumie voľnému príkazu v dynamickom konfigurátore + tri drobnosti (25. 11. 2026)

**Prečo:** zadávateľ chce „šikovného agenta, aby to nežralo veľa kreditu, ale aby to bolo rozumné“; v dynamickom
konfigurátore (01 Stavba – práca) vedela AI doteraz pridať iba položku z cenníka alebo miestnosť, práce s voľbami
musel používateľ naklikať (docs/AGENT.md §9.4). Návrh a stav po stavbe: docs/AGENT.md §10.

**Čo platí teraz:**

- **Práce z voľného textu** (AI): v Skladaní dynamického konfigurátora a z panela Agent v Konfigurátoroch, Výmerach
  a Ponuke (pri zapnutom dynamickom konfigurátore) príkaz vetou („vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad
  a dlažba“, „pribudne druhá kúpeľňa 2 × 2,5 m, daj do nej dlažbu“) → návrh so zoznamom prác ľudskou rečou („Maľba –
  Obývačka, Spálňa · biela“, „Nová miestnosť: Kúpeľňa 2 (2 × 2,5 m)“), sumami pred → po z enginu a vetou modelu (čo
  ostalo predvolené, čo vynechal a prečo) → Prijať = práce v konfigurátore presne ako naklikané (konfigurátor ukáže prvú
  pridanú prácu) → jedno Vrátiť. Agent iba pridáva, nič nehádá (neznáma voľba či miestnosť → veta, čo je na výber),
  existujúce práce nemení (povie, že to treba spraviť v konfigurátore).
- **„pridaj / zapni <práca>“ bez AI** v Skladaní dynamického konfigurátora: zapne dlaždicu ako klik, jedno Vrátiť,
  značka „bez AI“; nejasný názov → čipy, už zapnutá → pokojná veta; príklad pod poľom so skutočnou dlaždicou.
- **„Uložiť ako skript – nabudúce bez AI“** aj pod návrhom s prácami – iba keď sa dá vyjadriť bez straty (§10.4).
- **Zvyklosti:** dôkaz návrhu skriptu = ponuky, v ktorých sú všetky položky spolu – číslo „v N z M“ a zoznam pod ním
  sú tie isté ponuky; opakovaný príkaz rozbalí „V ktorých zákazkách (n)“.
- **AI a kredit:** pod úlohami mesiaca veta napr. „AI tento mesiac stála 0,04 USD (všetky použitia vrátane sprievodcu
  a textov).“, bez spotreby „AI tento mesiac nestála nič.“
- **Evaluácie:** agent-kupelna pred príkazom vypne čalúnenie; nové prípady prace-skladanie, prace-vymery, prace-nic.

**Odchýlky od zadania a rozhodnutia nad jeho rámec:**

| Kde | Čo | Prečo |
|---|---|---|
| kontext prác | definícia dlaždíc ide ako tretí cachovaný blok systému (za katalógom), stav zákazky (miestnosti, zapnuté práce) do správy | definícia sa mení iba v Správe – medzi volaniami je bajtovo rovnaká a cachuje sa; spolu s automatickým bodom rozhovoru 4 body cache (viac API nedovolí) |
| nástroje | poradca v dynamickom konfigurátore má aj `navrhni_miestnosti` (zadanie ho menovalo pri agentovi); agent má pri zapnutom dynamickom konfigurátore iný zoznam nástrojov (`NASTROJE_AGENTA_PRACE`) | príklad zadania „pribudne druhá kúpeľňa …“ platí aj pre Skladanie; nástroj prác je pri agentovi iba vtedy, keď ho zákazka potrebuje – zoznam poradcu ostatných konfigurátorov je bez zmeny |
| miestnosti z AI | nová miestnosť dostane dvere, okná a značky zo šablóny miestností s rovnakým názvom („Kúpeľňa 2“ → mokrá, kúpeľňa) | ako čip šablóny v editore – inak by ju neskorší klik na Dlažbu alebo Obklad nevybral (k10: bez značiek) |
| vstup nástroja | miestnosť aj voľba sa dá zadať kódom / id alebo presným názvom (bez diakritiky a veľkosti); iný názov = chyba s ponukou | model v jednom kroku nepozná kód miestnosti, ktorú práve pridáva; presná zhoda nič nehádá |
| vypnutá dlaždica | dlaždicu, ktorá je vypnutá a pamätá si voľby, AI nenavrhne (veta: zapnite ju v konfigurátore); pravidlo bez AI ju zapne ako klik (voľby sa vrátia) | AI iba pridáva – zapnutím by sa vrátili staré výskyty; pravidlo je klik |
| karta návrhu | práce v poradí konfigurátora (nie príkazu); keď návrh pridáva práce alebo miestnosti, riadky „pridať / zmeniť <generovaný riadok>“ sa neukážu (aj pri miestnostiach z k10) | používateľ vidí práce tak, ako sú v konfigurátore; generované riadky sú dôsledok volieb – sumy ich zahŕňajú |
| po prijatí | konfigurátor prejde na krok prvej pridanej práce a rozbalí jej výskyt (Skladanie); pravidlo „pridaj <práca>“ rovnako | „práce sú v konfigurátore“ má byť vidieť |
| pravidlo bez AI | zadanie chcelo pravidlo prác až po pravidle konfigurátorov – „pridaj dlažbu“ / „pridaj obklad“ / „pridaj dvere“ by v konfigurátore prác zapli iný konfigurátor (Batérie / sanita / obklad / dlažba …, Dvere), nie prácu; po kontrole kola opravené: keď príkaz sedí na prácu aj na konfigurátor, panel sa opýta dvoma čipmi („Práca: Dlažba“ / „Konfigurátor: …“), slovo „prácu“ / „konfigurátor“ v príkaze rozhodne rovno (docs/AGENT.md §10.3); príklad pod poľom berie dlaždicu otvoreného kroku, ktorú pravidlo naozaj zapne, a názov neskloňuje (kde by sa menila koncovka, je v úvodzovkách) | nič sa nehádá – najčastejšie práce (dlažba, obklad) majú rovnaký názov ako konfigurátor materiálu; skloňovanie by sa hádalo |
| uloženie ako skript | „bez straty“ = návrh pridal celé nové dlaždice a štart skriptu nad stavom pred návrhom vyrobí presne tie isté výskyty; konkrétne miestnosti („Obývačka, Spálňa“), ďalší výskyt zapnutej dlaždice, rozmer, vlastné množstvo a súčasti tlačidlo nemajú | jediný prevod „Uložiť zákazku ako skript“ ich nevie preniesť; nový druh kroku zadanie nedovolilo |
| zvyklosti (B2) | návrh skriptu vznikne, iba keď sú položky spolu aspoň v 3 ponukách; číslo „v N z M“ je počet ponúk so všetkými položkami (môže byť menšie než najmenší výskyt jednej položky) | dôkaz musí byť tie ponuky, ktoré ho tvoria; „dávate do ponuky spolu“ musí byť pravda |
| AI a kredit (B3) | `usd()` je teraz spoločný v `lib/kalkulacia/format.ts` (tabuľka Spotreba aj veta) | zadanie: neduplikovať |
| evaluácie | skript na začiatku naplní Správu zo vzoru (`naplnSpravu`, idempotentne); prípady prác bežia nad prázdnou zákazkou so zapnutým 01 a miestnosťami zo šablón (predvolené miestnosti novej zákazky nahradí) | definícia 01 a šablóny musia v testovacej DB byť; prípad má mať presne svoje miestnosti |

**Čo kolo nerieši (nestavalo sa):** zmena modelu AI (ostáva Sonnet 5.5), zmena a odobratie existujúcich prác
príkazom, vlastné voľby a vlastné práce z príkazu, úpravy cenníka príkazom, ďalšie dynamické konfigurátory, mazanie
zákazky príkazom.

**Dáta:** bez migrácie (`db:generate` nič nevytvorí); bez novej závislosti.

**Merania (vetva `k11`, záverečný build z commitu aeb65f5 – po ňom už iba dokumentácia):** typecheck a lint 0 / 0;
`db:generate` bez novej migrácie; Vitest 186 súborov, 1 844 testov, pokrytie `lib/kalkulacia`, `lib/operacie`,
`lib/store` 100 %; E2E celá sada (304 testov) nad týmto buildom desk-1440 298 prešlo / 6 preskočených / 0 zlyhalo,
lap-1024 147 / 157 / 0, mobil-390 172 / 132 / 0 (preskočené = testy viazané na inú šírku; nový
`e2e/k11-agent-prace.spec.ts` má 7 testov pri desk-1440 aj mobil-390); axe (WCAG 2.2 AA + best-practice) – panel
Agent s návrhom prác a s čipmi nejasnej práce v Skladaní 01, Správa → Agent → AI a kredit, 1 440 a 390 px, svetlý aj
tmavý: 12 behov bez porušenia a bez vodorovného pretečenia; suchý beh evaluácií prace-skladanie, prace-vymery,
prace-nic nad mockom prešiel.

**Kontrola kola (po stavbe, commit 3f65f1b a ďalšie):**

- **Opravené:** „pridaj dlažbu“ v konfigurátore prác zaplo iný konfigurátor → otázka dvoma čipmi (riadok „pravidlo
  bez AI“ vyššie, docs/AGENT.md §10.3); `navrhni_prace` vracal modelu pri každej novej práci `bezCeny` (výsledok sa
  počítal z volieb bez snímky cien) → počíta sa z uložených volieb; práca, ktorej všetky zadané miestnosti má iná
  podlaha, sa nenavrhne prázdna; model písal značky tučného písma („**Dlažba:**“) → pokyn písať obyčajný text
  (`TEXT_PRE_ROZPOCTARA`, v správe – cache sa nemení) a poistka v `ocista.ts`.
- **Evaluácie so skutočným Claude API (25. 11. 2026, Sonnet 5.5):** agent-kupelna, prace-skladanie, prace-vymery,
  prace-nic – všetky kontroly prešli (prvý beh 8 volaní, 0,2465 USD; po úprave pokynu a nástroja opakovane prace-*:
  0,0348 a 0,0426 USD). Cache: tretí blok systému sa číta (prace-nic po prace-skladanie: čítanie 26 003, zápis 3 670
  tokenov). **Cena jedného voľného príkazu:** studený (prvý po viac ako 5 minútach) 0,067 – 0,083 USD – zápis
  predpony 24 – 30 tisíc tokenov (nástroje, systém, katalóg, definícia prác); teplý 0,014 – 0,022 USD. Definícia prác
  01 pridáva k predpone asi 3 – 4 tisíc tokenov.
- **Lacnejší model (jedno meranie, Haiku 5.5 cez `ANTHROPIC_MODEL`):** tie isté 4 prípady 0,0147 USD (asi 17×
  menej); práce a miestnosti navrhol rovnako, pri prace-vymery raz prehodil dĺžku a šírku novej miestnosti (kontrola
  prípadu neprešla), texty sú asi 2 – 3× dlhšie; vetu „práca nemá cenu“ písal iba pred opravou nástroja. Model sa
  nemenil – rozhodnutie patrí zadávateľovi (smerovanie účelu na iný model nie je postavené).
- **Generálka nad čerstvou kópiou ostrých dát (build 3f65f1b, AI mock):** bez novej migrácie, čísla 4 zákaziek rovnaké;
  na skutočnej zákazke (01 Stavba – práca, 51 položiek) „pridaj dlažbu“ → čipy → práca pridaná → Vrátiť, „pridaj
  nivelizáciu“ → Vrátiť, návrh prác z vety → Prijať → Vrátiť: súčet zákazky aj konfigurátora po každom Vrátiť aj po
  obnovení stránky rovnaký ako pred (66 314,76 € / 9 133,58 €); bez chýb konzoly, bez 5xx, bez cudzích domén.

- **Merania po opravách (build z commitu 3f65f1b – po ňom už iba dokumentácia):** typecheck a lint 0 / 0; Vitest 186
  súborov, 1 847 testov; E2E celá sada desk-1440 299 prešlo / 6 preskočených / 0 zlyhalo (305 testov – pribudol
  „pridaj dlažbu: … otázka čipmi“); testy agenta (`k10-agent-*`, `k11-agent-prace`) desk-1440 aj mobil-390 53 prešlo /
  5 preskočených. Celá sada pri lap-1024 a mobil-390 bežala naposledy nad buildom aeb65f5 (pred opravami – tie menia
  iba rozpoznanie príkazu, texty a výsledok nástroja, nie rozloženie).

**Neoverené:** správanie skutočného modelu pri iných vetách než v štyroch prípadoch (nejednoznačné a dlhé príkazy);
tlačidlo „Uložiť ako skript“ pod návrhom s prácami v prehliadači (overené jednotkovo – v E2E návrh obsahuje konkrétne
miestnosti, takže tlačidlo správne nie je).

## Kolo k10 – agent: Agent na každej obrazovke, skripty firmy, zvyklosti (25. 11. 2026)

**Prečo:** zadávateľ (aplikáciu bude používať jeho brat – netechnický človek): „dôležité je nech to má šikovného
agenta, ktorý bude vedieť robiť skripty na základe zvyklostí, aby to nežralo veľa kreditu, ale aby to bolo rozumné“
a na výklad: „agenta daj všade kam treba“. Návrh stavby, rozhrania a stav po stavbe sú v `docs/AGENT.md` (§9).

**Čo platí teraz:**

- **Panel Agent na každej obrazovke rámu:** tlačidlo „Agent“ v prvom riadku obsahu (Zákazky, detail zákazky,
  kroky 1 – 4, Správa, Účet; pod 768 px iba ikona), číslo iba v Skladaní (upozornenia, súvislosti, návrhy cien,
  „zvyčajne pridávate“). Jeden panel s rovnakou stavbou: pole „Čo mám spraviť?“ + Spustiť a pod ním výsledok so
  značkou **bez AI** / **AI**; pod prázdnym poľom príklady obrazovky (klik spustí); **Skripty** – čipy aktívnych
  skriptov (naraz 6, najpoužívanejšie prvé – ostatné rozbalí „Ďalšie skripty (n)“), v kroku 1 – 4 aj „Uložiť zákazku
  ako skript“, pre Admina „Spravovať skripty“; časti obrazovky – Skladanie Návrhy cien, Súvislosti, Zvyčajne pridávate, Upozornenia; Ponuka „Texty pre
  klienta“ (Text ponuky, E-mail klientovi, pri dvoch verziách Zhrnutie zmien); Zákazky a Správa pre Admina „Návrhy
  zo zvyklostí (n)“; tichý riadok „Skripty a kontroly bežia bez AI. AI sa použije iba pri voľnom príkaze.“ Od 768 px
  pri pravom okraji a nemodálny, pod 768 px cez celé okno; Esc zavrie a vráti focus na tlačidlo; akcia „Agent“
  v palete Ctrl K.
- **Poradie príkazu:** skript firmy (názov alebo spúšťacia fráza – bez diakritiky, aj s inou koncovkou) → pravidlo
  bez AI (cieľový príkaz v Skladaní, „ulož ako skript“, „nová zákazka …“, texty Ponuky, prechody, „otvor <číslo /
  časť názvu>“, „zapni / vypni <konfigurátory>“, miestnosti „obývačka 4x5, kúpeľňa 2x2,5, výška 2,6“) → AI (iba
  v kroku 1 – 4: v Skladaní dnešný poradca, v Konfigurátoroch, Výmerach a Ponuke nový účel `agent`) → „Toto zatiaľ
  neviem.“ s príkladmi. Viac skriptov alebo nejasný konfigurátor („elektro“) → čipy na výber, nič sa nehádá. Keď AI
  nebeží (vypnutá, limit, bez kľúča), skripty a pravidlá fungujú ďalej a veta to povie.
- **Skripty firmy:** pomenovaný postup zo šiestich druhov krokov (zapnúť konfigurátory, pridať zostavu, pridať
  položky z cenníka s pravidlom množstva, rýchly štart, prirážka, texty ponuky); beží bez AI jedným klikom ako jedna
  dávka s jedným „Vrátiť“, nič nemaže ani neprepisuje, preskočené povie s dôvodom, sumy vo vete sú z enginu. Vzniká
  z „Uložiť zákazku ako skript“ (prehľad krokov ako vety, vyhodiť krok, názov, veta o tom, čo sa nedostane),
  z „Uložiť ako skript – nabudúce bez AI“ pod prijatým návrhom AI (príkaz sa stane spúšťacou frázou – ten istý
  príkaz druhýkrát beží bez AI), z prijatého návrhu v Zvyklostiach a tlačidlom „Nový skript“ v Správe. Spúšťa a zo
  zákazky ukladá Admin a Rozpočtár, upravuje Admin, Čitateľ skripty nevidí.
- **Nová zákazka skriptom:** v dialógu pri prázdnej zákazke riadok „Začať skriptom (nepovinné)“ s čipmi aktívnych
  skriptov, nič vybrané vopred; zákazka sa založí a skript použije v jednej transakcii, na kroku 1 hláška „Zákazka je
  založená so skriptom „…“. …“ s „Vrátiť“ („Skript je vrátený – zákazka je prázdna.“). Čip skriptu na Zákazkách
  a príkaz „nová zákazka <názov>“ otvoria dialóg predvyplnený.
- **Zvyklosti:** rozbor bez AI (nulový kredit) nad poslednou odoslanou verziou každej nearchivovanej zákazky okrem
  vzorovej, od 3 odoslaných ponúk („Agent sa učí z odoslaných ponúk. Zatiaľ sú 2 – návrhy pribudnú od 3.“). Prahy
  na jednom mieste (`PRAHY` v `lib/agent/zvyklosti.ts`): skript zo zvyklosti = aspoň 2 položky, každá aspoň v 3
  ponukách a v 60 % ponúk s konfigurátorom; zvyčajne aj = A spolu s B aspoň 3× a v 80 % ponúk s A (najviac 12 na
  konfigurátor); zvyčajná prirážka a texty = rovnaká hodnota aspoň v 3 ponukách a v 60 %, iná než predvolená;
  opakovaný príkaz = prijatý s AI aspoň 2×. Každý návrh má dôkaz „v 5 zo 6 ponúk“ a zoznam zákaziek. Prepočet po
  odoslaní verzie (mimo transakcie – odoslanie nespomalí ani nepokazí) a tlačidlom „Prepočítať“; zamietnutý návrh sa
  už nevráti.
- **Zvyčajne aj v Skladaní:** prijaté pravidlo → v paneli časť „Zvyčajne pridávate“ s riadkom „K ‚A‘ zvyčajne
  pridávate ‚B‘ (v 5 zo 6 ponúk).“ a „Pridať“ (bez AI, jedno Vrátiť zmenu); riadok zmizne, keď B v konfigurátore je.
- **Správa → Agent** (iba Admin, položka menu „AI“ je teraz „Agent“): záložky **Skripty** (tabuľka Skript · Použitý ·
  Aktívny s prepínačom a „Vrátiť“; detail s krokmi ako vetami, Upraviť / posun / odstránenie kroku s „Vrátiť“, panel
  kroku, spúšťacie frázy, Vytvoriť kópiu, Zmazať skript s potvrdením; Nový skript), **Zvyklosti** (návrhy s Prijať /
  Upraviť a prijať / Zamietnuť a „Vrátiť“, Prepočítať, pravidlá „zvyčajne aj“ s prepínačom) a **AI a kredit**
  (doterajšia obrazovka Správa → AI a nad ňou „Tento mesiac: N úloh bez AI (skripty a pravidlá), M s AI.“).
  `/sprava/ai` a `/nastavenia/ai` presmerujú na AI a kredit; záložky sú v palete Ctrl K; História zmien pozná skripty,
  pravidlá a predvolené hodnoty zo zvyklostí (druh zmeny „Agent – skripty a zvyklosti“).
- **Úlohy a kredit:** každý príkaz a klik v paneli je úloha (kto, kedy, obrazovka, skript / pravidlo / AI, výsledok;
  text príkazu iba v databáze aplikácie) – z nich „použitý N-krát“, štatistika mesiaca a opakované príkazy. Nový účel
  `agent` má úsporné nastavenie poradcu; modely ani parametre volania Claude API sa nemenili.
- **Premenovanie:** „Asistent“ a „Asistent a kontrola“ sú v celom rozhraní „Agent“ (tlačidlo, panel, hlášky AI,
  vypínač „AI pre túto zákazku“, nápovedy, „nález agenta“ pri záložke sekcie). Starý panel asistenta a príkazový
  riadok sú zmazané; kód `components/asistent` ostal pre časti Skladania v paneli.

**Rozhodnutia nad rámec zadania / odchýlky** (všetky v `docs/AGENT.md` §9.2):

| Kde | Čo | Prečo |
|---|---|---|
| príklady pod poľom | iba pravidlá obrazovky (najviac 3); skripty sú hneď pod nimi ako čipy, zástupný text môže pomenovať skript | príklady neopakujú čipy skriptov a textov pre klienta, ktoré sú hneď pod poľom |
| nejasný konfigurátor | „elektro“ (Elektroinštalácia aj Elektrospotrebiče), „stavbu“: jasné časti príkazu sa vykonajú, pri nejasnej veta alebo čipy „Ktorý konfigurátor myslíte pri „elektro“?“ | nič nehádať |
| časť názvu skriptu | 1 – 3 slová z názvu ponúknu skript na výber, sám sa nespustí ani jediný | neúplný názov nie je istý úmysel |
| kde beží AI | iba v kroku 1 – 4 aktívnej zákazky; detail zákazky, Zákazky, Správa a Účet bez AI (okrem „nová zákazka <popis>“ → sprievodca) | panel pracuje so zákazkou iba v krokoch |
| odoslaná / staršia verzia, Čitateľ | príkaz, ktorý by menil zákazku, sa nevykoná ani nepošle AI; pod poľom pokojná veta | AI by aj tak nič nezmenila |
| čip skriptu na Zákazkách | otvorí Novú zákazku so skriptom vybraným; v Správe a na Účte je namiesto čipov veta a „Spravovať skripty“ (Admin) | skript pracuje iba v otvorenej alebo novej zákazke |
| po založení zákazky z panela | panel sa zavrie; veta „Otváram …“ sa na novej obrazovke zahodí | modálny dialóg a hláška s „Vrátiť“ na kroku 1 nesmú byť zakryté |
| Uložiť ako skript z návrhu AI | iba keď sa návrh dá vyjadriť krokmi: zapnutie konfigurátorov, nové položky z cenníka, prirážka (pevné percento), texty; pri cenách, výmerách, miestnostiach, vypnutí konfigurátora či položkách mimo cenníka tlačidlo nie je | skript je konečná množina krokov |
| Začať skriptom | iba pri prázdnej zákazke (nie Zo vzoru, Z Excelu, sprievodca) | skript sa použije v tej istej transakcii ako založenie prázdnej zákazky |
| zvyklosti | zdroj bez archivovaných zákaziek; „zvyčajne aj“ bez položiek, ktoré sú v ponukách tak či tak; odtlačok z kľúča návrhu | zamietnutý sa nevráti ani pri inom odvodenom množstve |
| Vrátiť v Zvyklostiach | po Prijať aj Zamietnuť; prijatý skript, ktorý medzitým niekto upravil, sa nevráti | zásada „namiesto potvrdenia Vrátiť“ |
| kópia skriptu | „… (kópia)“ bez spúšťacích fráz | dve rovnaké frázy by z príkazu urobili výber |
| Zvyčajne pridávate | samostatná časť panela pod Súvislosťami (zadanie: v Súvislostiach) | — |
| štatistika | nerozpoznané príkazy bez AI sa nerátajú; úloha s AI je jedna (návrh → prijatý / zamietnutý) | počty hovoria o kredite |

**Známe nedostatky** (`docs/AGENT.md` §9.3): žiadne otvorené – príklady na detaile zákazky a pre Čitateľa, skripty
nad šesť pre Rozpočtára („Ďalšie skripty (n)“ v paneli), komentár kópie skriptu a E2E AI agenta mimo Skladania sú
opravené v záverečnej fáze kola.

**Dáta – migrácia 0016_agent** (jediná v tejto časti kola): iba nové tabuľky `agent_skript`, `agent_uloha`,
`agent_navrh`, `agent_pravidlo` s CHECK obmedzeniami, indexmi a triggerom verzie riadku pri skripte a pravidle.
Existujúce tabuľky, zákazky ani verzie riadkov sa nemenia; po migrácii sú nové tabuľky prázdne – firma začína bez
skriptov a návrhy zo zvyklostí pribudnú pri prvom prepočte (po odoslaní verzie alebo tlačidlom „Prepočítať“).

**Čo sa nerobilo:** AI nad voľbami dynamického konfigurátora, hromadné úpravy cenníka príkazom, lacnejší model pre
jednoduché úlohy, mazanie zákazky príkazom (nevratné – agent to nerobí), ďalšie dynamické konfigurátory, hlasové
zadávanie, plánované úlohy.

**Merania (záverečný build k10 – firmy aj agent, commit fad2e70):** typecheck a lint 0 / 0; `db:generate` bez novej
migrácie; Vitest 183 súborov, 1 815 testov, pokrytie `lib/kalkulacia`, `lib/operacie`, `lib/store` 100 %; E2E celá
sada (297 testov) nad tým istým buildom desk-1440 291 prešlo / 6 preskočených / 0 zlyhalo, lap-1024 147 / 150 / 0,
mobil-390 165 / 132 / 0 (preskočené = testy viazané na inú šírku); axe (WCAG 2.2 AA + best-practice) – panel Agent
na Zákazkách, v kroku 1, Výmerach, Skladaní a Ponuke, Uložiť zákazku ako skript, Nová zákazka so „Začať skriptom“,
Správa → Agent (Skripty, detail skriptu, Zvyklosti s návrhmi, AI a kredit), Firmy a ponuka, Ponuka neplatiteľa pri
1 440 a 390 px, svetlý aj tmavý režim: 52 behov bez porušenia a bez vodorovného pretečenia.

**Generálka nad kópiou ostrých dát (25. 11. 2026, po záverečnom builde):** migrácie 0014 – 0016 nad čerstvou kópiou
prešli, čísla zákaziek ostali rovnaké, doterajšia firma je platiteľ DPH bez predpony; vzorová zákazka má ako
platiteľ rovnaké súčty ako predtým a po prepnutí na firmu neplatiteľa jednu sumu „Spolu“, vetu „Dodávateľ nie je
platiteľ DPH.“ a číslo s predponou (obrazovka aj PDF), po návrate pôvodné číslo. Našla jednu chybu: „otvor 2026-001“
sa pýtal, ktorú zákazku, lebo číslo je aj koncom „DD-2026-001“ druhej firmy – opravené (celé číslo má prednosť,
`zhodyZakaziek` s testom, commit bd8029f); po oprave nový build, Vitest agenta a E2E `k10-agent-*` pri desk-1440
(21 testov) prešli.

## Kolo k10 – firmy: platiteľ DPH, vlastné číslovanie každej firmy, nová firma prázdna (25. 11. 2026)

**Prečo:** zadávateľ odpovedal na otázky z kola k9: „DPH daj voliteľne“, číslovanie „áno, každá vlastné“, nová firma
„asi prázdne“.

**Čo platí teraz:**

- **Nová firma začína prázdna:** „Pridať (ďalšiu) firmu“ nepreberá úvod, záver ani platnosť ponuky z predvolenej firmy
  (texty prázdne, platnosť 30 dní, platiteľ DPH). „Vytvoriť kópiu“ kopíruje všetko okrem predpony čísla.
- **Platiteľ DPH** – prepínač v Údajoch firmy (predvolene zapnutý, existujúce firmy zapnuté; veta pod ním povie, čo
  vypnutie znamená; ukladá sa s údajmi firmy, História zmien). Zákazka firmy, ktorá nie je platiteľ: engine počíta so
  sadzbou 0 a prenesenie daňovej povinnosti sa neuplatní (uložená sadzba a prenesenie na verzii sa nemenia – keď
  zákazku znova vystavuje platiteľ, platia). Všade, kde bola trojica bez DPH / DPH / s DPH (súčty Ponuky, náhľad, PDF,
  súčty konfigurátorov v náhľade a PDF, interný XLSX, porovnanie verzií, náhľad importu, rozpočet naživo konfigurátora),
  je jedna suma **Spolu**; bočný panel a súhrn zostavy bez „bez DPH“. V ponuke pre klienta (náhľad aj PDF) je pod
  súčtom „Dodávateľ nie je platiteľ DPH.“ Na Ponuke namiesto DPH so „Zmeniť“ veta „<Firma> nie je platiteľ DPH – ponuka
  je bez DPH.“ (Admin s odkazom „Upraviť v Správe“ na tú firmu). Doložka a upozornenie kontroly pri prenesení sa
  neukážu. Odoslaná verzia má údaj v snímke ponuky (staršie snímky = platiteľ) – neskoršia zmena prepínača ani firmy
  zákazky ju nezmení; rozpracovaná verzia sa riadi aktuálnou firmou. Asistent AI dostane v kontexte zákazky aj
  v kontexte textov pre klienta vetu, že sumy sú konečné a texty pre klienta nepíšu „s DPH / bez DPH“; veta v systémovom
  prompte už netvrdí „DPH je 23 %“ (sadzbu uvádza kontext).
- **Vlastné číslovanie** – „Predpona čísla ponuky“ v Údajoch firmy a v dialógu Nová firma (0 – 6 znakov A – Z a 0 – 9,
  píše sa rovno veľkými písmenami bez diakritiky; pod poľom vždy „Ďalšia ponuka dostane číslo AB-2026-001/1.“, pri
  existujúcej firme aj „Zmena platí iba pre nové zákazky – existujúce si číslo nechajú.“). Predpona je medzi firmami
  jedinečná (aj prázdna); obsadenú ohlási pole hneď pri písaní aj server. Nová firma: návrh z názvu (začiatočné
  písmená prvých dvoch slov, obsadený + číslica 2, 3 …), kým ho používateľ neprepíše; prázdna predpona, ktorú už má
  iná firma, = server použije návrh (ukážka to rovno ukáže). Číslo zákazky `PREDPONA-RRRR-NNN` (bez predpony
  `RRRR-NNN`), číslo ponuky `<číslo zákazky>/<verzia>`. Počítadlo je radom predpony – číslo je jedinečné v celej
  aplikácii aj po zmene predpony. Zmena firmy zákazky (Ponuka, úprava zákazky) dá zákazke číslo z radu novej firmy,
  návrat k firme to isté číslo (rezervácie `zakazka_cislo_firmy`), opakované prepínanie čísla nemíňa; oznam „Ponuku
  vystavuje <Firma>. Číslo ponuky je teraz AB-2026-003/1.“ (po Vrátiť „… Číslo ponuky je znova …“), audit poľa `cislo`.
  Odoslané verzie si číslo ponuky nechajú. Prideľuje trigger v DB (vloženie aj zmena `firma_id`) – všetky cesty
  (prázdna, zo vzoru, import, sprievodca, seed), súbežné založenia dostanú rôzne čísla.

**Rozhodnutia nad rámec zadania / odchýlky:**

| Kde | Čo | Prečo |
|---|---|---|
| IČ DPH neplatiteľa | neplatiteľ bez IČ DPH nedostane v ponuke zástupný text `[IČ DPH]` (riadok sa vynechá) a „V ponuke zatiaľ chýba“ ani kontrola ho nevyžadujú | neplatiteľ IČ DPH spravidla nemá – ponuka by inak mala navždy zástupný text a kontrola by stále hlásila chýbajúce údaje |
| Údaje firmy | prepínač Platiteľ DPH a Predpona čísla ponuky sú vo formulári Údaje firmy (uložia sa tlačidlom „Uložiť údaje firmy“, „Neuložené zmeny“) | údaje do hlavičky ponuky na jednom mieste; prepínač, ktorý by sa ukladal hneď, by sa v tom istom boxe správal inak ako polia |
| rok čísla pri zmene firmy | nové číslo z radu novej firmy má rok založenia zákazky (ako číslo pri založení) | `RRRR` v čísle zákazky je rok založenia; zmena firmy v januári nemení rok zákazky |
| odoslané verzie bez uloženého čísla ponuky | migrácia 0015 im doplní číslo, ktoré dnes ukazujú (`<číslo zákazky>/<verzia>`) | odvodené číslo by sa po zmene firmy zákazky zmenilo – „odoslané verzie si číslo ponuky nechajú“ by neplatilo (týka sa iba verzií odoslaných pred migráciou 0007 – od nej sa číslo pri odoslaní ukladá) |
| interný XLSX neplatiteľa | súčtový riadok „CELKOVÁ SUMA“ (Zhrnutie aj „SUMA SPOLU“) bez riadkov DPH a sadzby, v Zhrnutí „Dodávateľ nie je platiteľ DPH.“; importér prijme aj riadok „CELKOVÁ SUMA“ | jedna suma ako všade; spätný import zošita ostáva (sadzbu vezme z Nastavení s upozornením) |
| zoznamy Zákaziek, Verzie, Vydané ponuky | stĺpec „Suma bez DPH“ ostal (jedno číslo na riadok, u neplatiteľa = Spolu) | v zozname sú zákazky rôznych firiem; suma bez DPH je pravdivá pre obe (neplatiteľ DPH nepridáva) a triedenie „Predaj bez DPH“ ostáva jednotné |
| porovnanie verzií | jedna suma „Spolu“ iba keď sú obe verzie bez DPH; pri zmiešaných (odoslaná ako platiteľ, nová ako neplatiteľ) trojica s DPH 0 pri neplatiteľovi | rozdiel DPH medzi verziami je vtedy informácia |
| obchod na klientovi | zmena platiteľa (iná firma zákazky, prepínač) prepočíta súčty v tom istom obchode (`nastavPlatitelaDph`), nie nový obchod | zmena firmy na Ponuke nesmie zahodiť históriu Vrátiť zmenu ani neuložené zmeny |
| prázdna predpona pri úprave existujúcej firmy | obsadená prázdna predpona = chyba pri poli („Bez predpony je už firma …“), návrh sa použije iba pri založení | v úprave by tichá náhrada inou predponou prekvapila |
| úprava zákazky (dialóg) | po zmene firmy oznam „Údaje zákazky … sú uložené. Číslo zákazky je teraz …“ | zmena čísla sa nesmie stať potichu ani mimo Ponuky |
| sprievodca nového rozpočtu | odhad sumy „s DPH“ a kontext AI sprievodcu počítajú ako platiteľ | zákazka ešte neexistuje (dostane predvolenú firmu); ak by predvolená firma bola neplatiteľ, zmení sa iba informatívny odhad – na Ponuke už platí správne |

**Migrácia 0015_firmy_dph_a_cislovanie** (jediná v kole): `firma.platitel_dph` (všetky existujúce = áno),
`firma.predpona_cisla` (predvolená firma prázdna – jej rad `RRRR-NNN` pokračuje; ostatné firmy, ak sú, dostanú návrh
z názvu, záznam v Histórii zmien „systém“; verzia riadku firmy sa nemení), jedinečný index a CHECK predpony;
`cislovanie_zakazok.predpona` (dnešné riadky `''`, PK `predpona, rok`); CHECK čísla zákazky
`^([A-Z0-9]{1,6}-)?[0-9]{4}-[0-9]{3,}$`; tabuľka `zakazka_cislo_firmy` naplnená z existujúcich zákaziek (zákazka,
jej firma, jej číslo); odoslaným verziám bez uloženého čísla ponuky doplní to isté číslo, aké ukazovali (strážca
uzamknutia a verzia riadku pri tom vypnuté); trigger `pridel_cislo` pri vložení aj zmene `firma_id`, rezervácia novej
zákazky po vložení. Žiadne číslo zákazky ani ponuky sa nemení, staré stĺpce sa nemažú. Overené testom nad schémou
po 0014 s dátami (`lib/db/migracia-cislovanie.db.test.ts`); `db:generate` po migrácii nehlási zmeny.

**Merania (záverečný build k10 – firmy, pred agentom AI):** typecheck a lint 0 / 0; Vitest 174 súborov, 1 620 testov, pokrytie `lib/kalkulacia`, `lib/operacie`,
`lib/store` 100 %; E2E celá sada desk-1440 270 prešlo / 6 preskočených / 0 zlyhalo; nové a dotknuté specy
(k10-firmy-*, k9-sprava-firmy, k9-zakazka-firmy, k4-ponuka) pri mobil-390 21 / 17 / 0. lap-1024 a celá sada mobil-390
po spojení s agentom AI.

**Otvorené pre zadávateľa:**
- Má neplatiteľ v Údajoch firmy pole IČ DPH vôbec vidieť (dnes áno – niektorí neplatitelia sú registrovaní pre DPH
  podľa § 7a a IČ DPH majú)?
- Stačí predpona, alebo bude chcieť aj iný tvar čísla (napr. bez roka)? Sadzba DPH podľa firmy? (Mimo rozsahu k10.)

**Neoverené:** čítačka obrazovky ručne; axe na nových obrazovkách (skripty axe v balíku kola nie sú); súbežné
prepínanie firmy tej istej zákazky dvoma používateľmi naraz (stráži zámok riadku zákazky a verzia riadku).

## Kolo k9 – viac firiem, ktoré vystavujú ponuku, a overenie IČ DPH vo VIES (24. 11. 2026)

**Prečo:** zadávateľ: „pri dodávateľoch aj odberateľoch sprav pls overenie cez VIES, ušetrí to čas a aj kontroluje
dáta, je to free“ a „sprav možnosť vybrať si firmu, na ktorú robím ponuku, lebo je to asi 3 alebo 4 firmy“.

**Čo platí teraz – firmy:**

- Údaje firmy, logo, úvod, záver a platnosť ponuky sú pri **firme** (tabuľka `firma`), nie v Nastaveniach. Správa →
  **Firmy a ponuka** (Admin): s jednou firmou rovno jej úprava ako doteraz (pribudli iba tichý čin „Pridať ďalšiu
  firmu“ a časť Stav s „Vytvoriť kópiu“), s viacerými zoznam firiem a úprava každej (`/sprava/firma/<id>`) s časťou
  Stav – Nastaviť ako predvolenú, Deaktivovať / Aktivovať, Vytvoriť kópiu, Odstrániť (iba nepoužitú, nie predvolenú
  ani poslednú). „Pridať firmu“ sa pýta iba na názov a prevezme úvod, záver a platnosť predvolenej firmy (firmy sa
  líšia údajmi a logom, texty bývajú rovnaké; celú firmu skopíruje „Vytvoriť kópiu“). Ukážkové PDF pri úprave firmy
  ukáže **upravovanú** firmu (`/api/export/pdf?firma=<id>`, iba Admin).
- Zákazka má firmu, ktorá ponuku vystavuje (`zakazka.firma_id`). Výber sa ukazuje **iba pri aspoň dvoch aktívnych
  firmách** (alebo keď má zákazka neaktívnu firmu): v dialógu Nová zákazka (aj zo vzoru a z Excelu; predvybraná
  predvolená), na Ponuke riadok „Ponuku vystavuje“ s čipmi – zmena jedným klikom bez potvrdenia, oznam s „Vrátiť“,
  hlavička sa hneď prekreslí (rovnaký riadok je v Náhľade pre klienta) –, v úprave zákazky a v Údajoch zákazky;
  v Zákazkách tichý stĺpec Firma. Čitateľ firmu nemení (vidí názov). Sprievodca a import mimo dialógu dostanú
  predvolenú firmu (predvolená hodnota v DB).
- Ponuka (náhľad, PDF, snímka pri odoslaní, kontrola pred odoslaním) sa kreslí z **firmy zákazky**. Odoslaná verzia
  ostáva na snímke („Ponuku vystavila: …“); zmena firmy zákazky ani údajov firmy ju nezmení, nová verzia vezme
  aktuálnu firmu zákazky. Odkazy „Doplniť v Správe“ a „Upraviť v Správe“ z Ponuky vedú na firmu zákazky.
- Číslovanie zákaziek a ponúk ostáva spoločné, DPH ostáva na verzii (podľa zadania).

**Čo platí teraz – VIES:**

- Dodávateľ má DIČ, IČ DPH a adresu; klient zákazky IČO, DIČ a IČ DPH pod tichým rozbalením „Firemné údaje“
  (zatvorené, kým nie je nič vyplnené); firma má IČ DPH. Pri všetkých troch je ten istý prvok `PoleIcDph`: „Overiť vo
  VIES“ → „Overujem…“ → jeden tichý riadok „Platné IČ DPH · NÁZOV, adresa · overené …“ s „Použiť názov a adresu“
  (prázdne polia vyplní, vyplnené inak ukáže ako rozdiel a prepíše až „Prepísať“), „IČ DPH nie je vo VIES platné“
  (výstražne, uloženie neblokuje) alebo „VIES práve neodpovedá, skúste to o chvíľu.“; zlý tvar sa do VIES neposiela.
- Overenie volá server (`lib/vies`, REST rozhranie EK, limit 8 s na celé overenie, jedno opakovanie iba pri
  okamžitej sieťovej chybe) iba s overovaným číslom; Admin a Rozpočtár, najviac 10 overení za minútu na používateľa. Výsledok (platné / neplatné,
  čas, názov, adresa) sa ukladá so záznamom; zmena IČ DPH ho zruší; „neodpovedá“ sa neukladá.
- IČO / DIČ / IČ DPH klienta sú v bloku Odberateľ v náhľade a PDF (prázdne sa nevypíšu – fyzická osoba nedostane
  zástupný text) a v snímke odoslanej verzie. Pri prenesení daňovej povinnosti bez platne overeného IČ DPH klienta
  kontrola pred odoslaním upozorní jednou vetou (neblokuje). Modelu AI sa tieto údaje neposielajú (maskujú sa ako
  meno a kontakt).

**Opravy po generálke nad kópiou ostrých dát (25. 11. 2026):** viacriadková adresa firmy aj odberateľa ostáva v PDF
po riadkoch (`white-space: pre-line` ako v náhľade, ktorý ju už mal) – predtým sa v PDF zliala do jedného riadku bez
čiarky; bežiaca hlavička a pätička strán adresu nemajú. V bloku Odberateľ je IČO, DIČ a IČ DPH každé na vlastnom
riadku bez „·“ (v úzkom stĺpci „·“ visel na konci riadku); blok Dodávateľ sa nemení. Veta pri klientovi teraz hovorí
pravdu: „E-mail a telefón klienta vidíte iba v aplikácii. IČO, DIČ a IČ DPH sú aj v ponuke. Asistent AI nedostane nič
z toho.“ (poznámka klienta v nej nie je – aplikácia ju nikde neukazuje ani nedá vyplniť). VIES po vypršaní 8 s
neopakuje – limit platí pre celé overenie, opakuje sa iba okamžitá sieťová chyba, takže sa nečaká 16 s.

**Rozhodnutia nad rámec zadania / odchýlky:**

| Kde | Čo | Prečo |
|---|---|---|
| výber firmy | popis „Ponuku vystavuje“ namiesto „Firma“ | pri poliach Klient a Firemné údaje by „Firma“ znela ako firma klienta |
| Zákazky | firma ako samostatný tichý stĺpec (na mobile riadok pod stavom), nie text v popise riadku | v popise pri zákazke bez klienta vyzerala ako meno klienta |
| Pridať firmu | iba názov; úvod, záver a platnosť z predvolenej firmy | krátka cesta bez otázok; celú firmu skopíruje „Vytvoriť kópiu“ |
| `zakazka.firma_id` | `DEFAULT predvolena_firma_id()` (funkcia v DB) | každé vkladanie bez firmy (sprievodca, import, testy, predošlé vydanie po návrate) dostane predvolenú bez zmeny kódu |
| výsledok VIES | posiela ho formulár s overeným číslom, server ho uloží iba k rovnakému IČ DPH (nepodpisuje sa) | interná aplikácia s prihlásenými rolami; podvrhnúť „platné“ by šlo iba úmyselne cez nástroje prehliadača |
| limit VIES | `VIES_MAX_OVERENI` zvýši limit iba spolu s mockom (`VIES_MOCK_SUBOR`) | celá sada E2E overuje desiatky čísel pod tými istými používateľmi v jednej minúte |
| snímka | nové pole `odberatel` pri formáte 1 (nie formát 2) | predošlé vydanie po návrate snímku k9 prečíta (neznáme pole ignoruje) a nekreslí odoslanú ponuku z aktuálnych údajov |
| XLSX | bez zmeny | v aplikácii je iba interný XLSX (bez hlavičky firmy a klienta); „XLSX pre klienta“ zo zadania nie je |

**Migrácia 0014_firmy_a_vies** (jediná v kole): tabuľka `firma`; z riadku `nastavenia` (aj prázdneho – v ostrej DB
je prázdny) vznikne prvá firma (údaje, logo, úvod, záver, platnosť), je predvolená, v Histórii zmien „Firma
z doterajších Nastavení“; všetky zákazky ju dostanú (`firma_id`, verzie riadkov zákaziek sa nemenia); dodávateľ
a klient dostanú prázdne nové polia bez overenia; `nastavenia.firma_*` a `ponuka_*` ostávajú (zastarané – zmazať
v ďalšom kole); odoslané verzie so snímkou sa nemenia. Overené testom nad schémou po 0013 so seedom starého stavu
(`lib/db/migracia-firmy.db.test.ts`); `db:generate` po migrácii nehlási zmeny.

**Merania (záverečný build k9):** typecheck a lint 0 / 0; Vitest 172 súborov, 1 599 testov; E2E celá sada desk-1440
263 prešlo / 6 preskočených / 0 zlyhalo, lap-1024 130 / 139 / 0, mobil-390 145 / 124 / 0; axe (WCAG 2.2 AA
+ best-practice) na nových a zmenených obrazovkách 80 behov bez porušenia (pred zlúčením, pomocníci kola). Jedno
skutočné volanie VIES z modulu (verejné číslo IE6388047V) – mapovanie sedí na živú odpoveď.

**Otvorené pre zadávateľa:**
- Stačí jedno spoločné číslovanie zákaziek a ponúk pre všetky firmy, alebo má mať každá firma vlastný rad čísel
  ponúk? (Mimo rozsahu k9 – dnes spoločné.)
- Majú sa firmy líšiť aj DPH / platiteľstvom (napr. jedna neplatiteľ DPH)? (Mimo rozsahu – DPH je na verzii.)
- „Pridať firmu“ preberá úvod, záver a platnosť z predvolenej firmy – vyhovuje, alebo má nová firma začínať prázdna?
- Neoverené IČ DPH pri prenesení daňovej povinnosti iba upozorňuje – má odoslanie blokovať?

**Neoverené:** skutočná služba VIES v E2E (zámerne iba mock), čítačka obrazovky ručne, skúšobný slot
`scripts/server/overenie-vydania.sh` s mockom VIES (skript upravený, nespustený – dotýka sa služby `macguyver@test`).

## Kolo k8 – krok 2 bez výmer vzorového bytu (15. 11. 2026)

**Prečo:** majiteľ v ostrej prevádzke založil zákazku iba s 01 Stavba – práca a v kroku 2 uvidel box „Ďalšie výmery“
s poľami vzorového bytu (Plocha stien, Dlažba 60 × 60, Obklad 120 × 60, Mozaika 30 × 30, Maľba zelená …) – presne
to napevno zadané, čo pri ukážke odmietol. Príčina: krok 2 ponúkal každej zákazke všetky „bežné výmery firmy“
(výmery vzoru + kódy cenníka a zostáv) bez ohľadu na zapnuté konfigurátory; ich väzby pritom patria konfigurátoru 01,
ktorý je od k7 dynamický a výmery nepoužíva.

**Čo platí teraz:**

- Krok 2 ponúkne prázdne pole bežnej výmery, iba keď ju potrebuje **zapnutý konfigurátor bez definície** –
  predvolená väzba aktívnej položky jeho cenníka alebo výmera položky jeho aktívnej zostavy (s aktívnou položkou
  cenníka toho istého konfigurátora), plus operandy takto potrebných odvodených výmer. Dynamický konfigurátor
  (pripnutá definícia alebo aktívna definícia v Správe) a vypnutý konfigurátor sa nerátajú
  (`bezneVymeryKroku` v `lib/pohlady/vymery.ts`; `BeznaVymera.moduly` plní `bezneVymeryDb`).
- Ten istý zúžený zoznam dostane aj vyplnenie poľa (`navrhBeznejVymery`) – vyplnenie „Podlaha – laminát“ už potichu
  nezaloží „Dlažba 60 × 60“ = 0 ani „Podlahy spolu“.
- Výmery, ktoré zákazka **už má**, ostávajú v zozname (vzorová zákazka, staršie zákazky a vlastné výmery vyzerajú ako
  doteraz; nič sa nemaže, bez migrácie). Toto je nad rámec návrhu zadania: bez toho by zákazka s 01 + Podlahou, ktorá
  už má napr. Plochu stien, prázdne pole „Podlaha – laminát“ nedostala (`poliaVymer` pri výmere mimo zoznamu ukáže iba
  výmery zákazky).
- Zákazka bez jediného poľa a odvodenej výmery (napr. iba 01) **nemá box „Ďalšie výmery“** ani vetu „Zákazka zatiaľ
  nemá žiadne výmery.“ (tú má tabuľka vo „Viac výmer a úpravy“); veta pod otázkou je „Zadajte miestnosti –
  konfigurátory z nich vypočítajú plochy. Zmeniť a doplniť ich môžete kedykoľvek.“ S boxom ostáva doterajšia veta.
- Bez zmeny: výber „z výmery“ v starých konfigurátoroch, panel zostavy, Správa (výber kódu výmery) a „Viac výmer
  a úpravy“ pracujú s celým zoznamom bežných výmer. Výmeru, ktorú žiadny konfigurátor nepotrebuje (napr. dlažba pre
  09 Batérie / sanita), pridá rozpočtár vo „Viac výmer a úpravy“ (z konfigurátora „Pridať výmeru“ otvorí formulár).

## Dynamický konfigurátor 01 Stavba – práca (kolo k7, 15. 11. 2026)

Konfigurátor s definíciou (dnes iba 01 Stavba – práca) sa skladá z dlaždíc, volieb a miestností podľa záväzného
návrhu `docs/KONFIGURATOR-DYNAMICKY.md` a ukážky, ktorú zadávateľ schválil
(`docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html`). Základ (dáta, migrácia 0013, operácie, generátor,
strážca, seed), štyri súbežné balíky (obrazovka konfigurátora · miestnosti v kroku 2 a šablóna · Dlaždice a voľby
v Správe · tabuľka, skoky a AI) a celok (súhra, presun E2E, celá sada, prechod očami). Ostatných 17 konfigurátorov
sa skladá z cenníka ako doteraz.

### Vedome inak než ukážka (dynamický konfigurátor)

| Kde | Čo je inak | Prečo |
|---|---|---|
| rám | bočný panel, prvý riadok obsahu (Asistent, Vrátiť zmenu, Hľadať) a spodná lišta aplikácie namiesto rámu ukážky | §6.2 návrhu – jeden rám pre celú aplikáciu (Vzhľad B) |
| pravý stĺpec | bez tlačidla „Pokračovať na ponuku“; jediné hlavné tlačidlo je „Ďalej: …“ v spodnej lište (na poslednom kroku „Ďalej: <ďalší konfigurátor>“ / „Ďalej: Ponuka“) | rozhodnutie 7, najviac jedno hlavné tlačidlo na obrazovke |
| oznam s Vrátiť | v spodnej lište (`RiadokStavu`), nie plávajúci toast | §6.2 |
| pohyb | bez pretáčania sumy, bez nábehu dlaždíc a výskytov; ostáva tiché zvýraznenie zmeneného čísla do 700 ms (aj súhrn a výpočet miestností), pri `prefers-reduced-motion` nič | rozhodnutie 7, docs/PRAVIDLA-VYVOJA.md „Pohyb“ |
| ručné množstvo | bez posuvníka – iba pole (platí počas písania) | §6.2: posuvník duplikoval pole |
| pás krokov | záložky (`ZalozkyOdkazy`) s podčiarknutím a pod názvom „3 · 1 244 €“, bez číselných krúžkov a boxu ukážky; ⋯ vpravo v riadku | §6.2 (ako záložky sekcií Vzhľadu B) |
| poznámka „Ukážka. Ceny … sú príklad“ | nie je; cena „príklad“ má štítok pri poli ceny a v Správe | štítok je pri konkrétnej cene (rozhodnutie 2) |
| čísla | ceny z cenníka nie sú zaokrúhlené na centy (pole ukáže napr. „4,182 €“, čip „4,18 €“) | presná cena cenníka × prirážka (§4.3 – kontrolná suma 11 478,86 €); ukážka mala okrúhle ceny |
| pôvodné položky | skupina „Pôvodné položky (N) · suma“ v rozpočte naživo (zbalená; akcie „Odobrať všetky“ a „Upraviť v tabuľke“ nad zoznamom) | rozhodnutie 3 – ukážka ich nemá |
| spodná lišta 1 280 – 1 535 px | „V tomto konfigurátore“ iba pre čítačku (stav s „N bez ceny“ ostane v jednom riadku vedľa rozpočtu naživo) | úzky obsah vedľa pravého stĺpca |
| Správa | editor definície v rámci Správy (karty dlaždíc ako v zákazke, panel dlaždice) – ukážka Správu nemá | §7, predloha `smer-b.png` |
| polia čísel | platia počas písania (aj cena a kusy), opustenie / Enter naformátuje, Esc vráti hodnotu spred písania | rozhodnutie koordinátora v kole C podľa ukážky; §6.6 návrhu upravený |

### Rozhodnutia celku k7 (nad rámec návrhu)

- **Jedna cesta definícií na klienta:** definície zákazky idú iba z rámu (`useKonfiguratoryZakazky`, layout); stránka
  modulu ani krok 2 ich neposielajú. Po uložení v Správe ich obnoví `revalidatePath` (`zapisSpravy`).
- **Pás miestností = editor kroku 2** (`components/miestnosti/EditorMiestnosti` s hákom `useMiestnostiZakazky`) –
  dočasná náhrada balíka skladania zmazaná; oznam „Pridaná / Odobratá miestnosť“ s Vrátiť je v spodnej lište
  konfigurátora (platí, kým sa história nepohne).
- **Skrytie dlaždice** v Správe (voliteľné `Dlazdica.skryta`): nová zákazka skrytú dlaždicu neponúkne (krok,
  rýchly štart, odporúčanie, paleta), zákazka so zapnutou si ju nechá. Migrácia netreba (pole v dokumente definície).
- **Asistent** po prijatí príkazu, súvislosti a pri „Ukázať položku“ skáče cez `useSkokNaCiel` – v module 01 je
  položka z AI pôvodná a otvorí sa tabuľkový pohľad (§6.5); predtým ostal na Skladaní bez skoku.

### Opravené pri prechode očami a klávesnicou (celok k7)

- Asistent po prijatí príkazu (napr. „pridaj hydroizoláciu“) v module 01 neskočil nikam – teraz otvorí tabuľkový
  pohľad na novú (pôvodnú) položku; to isté „Ukázať položku“ pri návrhu ceny a pridaná súvislosť.
- „Odobrať všetky“ a „Upraviť v tabuľke“ boli na konci zoznamu 51 pôvodných položiek – sú hneď pod vetou skupiny.
- Stav spodnej lišty sa pri 1 280 – 1 535 px lámal na dva riadky („4 bez ceny“ pod sumou).
- Štítok miestnosti v páse („Obývačka21,8 m²“) nemal medzeru pre čítačku a kopírovanie.
- Ponuka ⋯ karty dlaždice a rýchleho štartu v Správe sa orezávala boxom kroku (obal tlačidla s `translate`).
- Počet kusov ukazoval „4,00“ – teraz „4“ ako v ukážke.
- Esc v poli čísla nechal v histórii prázdny krok (prvé Vrátiť zmenu „nič neurobilo“) – Esc teraz vráti kroky písania.

### Ostáva – otvorené (dynamický konfigurátor)

- **Správa → Miestnosti:** kódy z Excelu bez názvu (1.01 … 2.03, 8 riadkov) sú v zozname pred pomenovanými
  šablónami (Obývačka …) – prvá obrazovka je plná „bez názvu – v kroku 2 sa neponúka“. Pomôže ich presunúť na koniec
  (šípky poradia) alebo deaktivovať; presun v kóde by zmenil správanie poradia, ktoré overujú E2E.
- **Úvodné zostavy modulu 01** (Maľovanie bytu, Pokládka podláh) ostali v Správe, ale v module 01 sa už nedajú
  použiť (dynamický konfigurátor zostavy nemá) – navrhujem ich v Správe deaktivovať.
- **Text parametra** (Odtieň maľby) sa zapíše až po opustení poľa (písanie naživo platí pre čísla); vlastná voľba
  a vlastná práca sú malé formuláre s „Pridať“.
- **Tabuľkový pohľad:** „Upraviť v konfigurátore“ je pri riadku bez ceny tlačidlo s rámikom, inak tichý odkaz
  (zámer balíka – výraznejší skok tam, kde chýba cena); dva vzhľady toho istého činu.
- **Ceny cenníka nezaokrúhlené na centy** sa v poli ceny ukazujú so 4 desatinnými miestami („4,182“), na čipe
  voľby s dvomi („4,18 €“).
- Odložené podľa návrhu (§9.4): „Použiť novú podobu“ definície v starej zákazke, automatický prevod pôvodných
  položiek na voľby, voľby zo sprievodcu a AI, „Vytvoriť dlaždice z cenníka“ pre ďalšie konfigurátory.

### Merania (dynamický konfigurátor, celok k7)

Merané na zostavenej aplikácii (standalone, AI mock, testovacia DB) na finálnom builde kola.

- **Typecheck a lint:** 0 chýb, 0 upozornení.
- **Vitest** (`test:pokrytie`, jednotkové aj nad testovacou DB): 166 súborov, **1 550 testov prešlo**; pokrytie
  `lib/kalkulacia` (aj `lib/kalkulacia/konfigurator`), `lib/operacie` a `lib/store` **100 %** (prahy prešli),
  `lib/konfigurator` 100 % riadkov, `lib/konfigurator/dynamicky` 99,7 % riadkov. Seed definície 01 dvakrát za sebou
  dá ten istý stav (`lib/data/konfigurator.db.test.ts` – definícia, cenník, šablóny aj 7 miestností vzoru). Strážca
  generovaných riadkov odmietne úpravu aj odstránenie cez `ulozDavkuDb` aj cez server action `ulozDavku`.
- **E2E, celá sada** (33 súborov `e2e/k4-*`, `e2e/k7-*`, 735 testov) na finálnom builde: **desk-1440 239 prešlo /
  6 preskočených, lap-1024 118 / 127, mobil-390 133 / 112 – spolu 490 / 245 / 0 zlyhaní**, 0 nestálych (14,5 min).
  Prvý celý beh po zlúčení balíkov mal 486 / 245 / 4 zlyhania – 3× chýbajúca medzera v štítku miestnosti (chyba
  aplikácie, opravená) a 1× test panela asistenta pri 1 024 px klikal na sekciu skrytú v posúvanom riadku záložiek.
  Preskočené sú testy viazané na jednu šírku.
- **Presunuté E2E starého skladania** (rozhodnutie 3, §8.2): `k4-asistent` (panel, návrh ceny, upozornenia, „bez ceny“
  → Batérie / sanita; AI príkaz → Svietidlá; na module 01 pribudli „AI položka → tabuľka“ a „bez ceny pôvodnej
  položky → tabuľka“), `k4-skladanie` (bodka nálezu, Čitateľ → Batérie / sanita), `k4-bezpecnost` (súbežná úprava →
  sekcia WC), `k4-cesta` (01 dlaždicou, zostava a „z výmery“ na Podlahe, Okná bez položiek; sprievodca končí na 01
  s „Pôvodnými položkami“). Žiadny test sa nezmazal.
- **axe-core 4.14** (WCAG 2.0 – 2.2 A + AA + best-practice) nad základom aplikácie a všetkými obrazovkami, panelmi
  a dialógmi kola k7 (modul 01 prázdny, s miestnosťami rozbalenými, dlažba s editorom výskytu, vlastná voľba, ponuka
  ⋯, dialóg rozpočtu, pôvodné položky, Uložiť do Správy, Čitateľ; tabuľkový pohľad s detailom a hláškou, asistent,
  Ponuka s kontrolou, paleta; krok 2 prázdny, so 7 miestnosťami, čipy, oznam, Čitateľ; Dlaždice a voľby – zoznam,
  ⋯, panel dlaždice na každej časti, výber položky, panel kroku a rýchleho štartu, Rozpočtár bez prístupu; šablóna
  miestností a výpočet plôch; cenník a Správa): **392 behov pri 1440 a 390 px vo svetlom aj tmavom režime a 1024 px
  vo svetlom – 0 porušení**; po posledných zmenách znova modul 01 a Dlaždice a voľby (118 behov, 0 porušení).
  Nejasné (ručne prezreté): `color-contrast` na stmavenom podklade dialógu, `aria-valid-attr-value` (`aria-controls`
  zatvorenej ponuky), `th-has-data-cells` (prázdna tabuľka), `form-field-multiple-labels` (pole s popisom aj
  hláškou).
- **Iba klávesnica** (1440 px): nadpis kroku → Tab na dlaždicu Dlažba → Medzerník ju zapne a rozbalí výskyt (focus
  ostane na hlavičke) → Tab: riadok výskytu, ✕, skupina Formát (jedna zastávka, šípky), „+ vlastný“, Kladenie … →
  pole ceny: písanie prepočíta sumu hneď (258,55 € → 332,26 €), Esc ju vráti, Ctrl Z mimo poľa potom vypne dlaždicu
  (žiadny prázdny krok) → „Ďalej: Obklady“ Enterom, focus na otázke kroku.
- **Strážcovia:** náhľad pre klienta a PDF celej cesty bez nákupu, prirážky, zisku, dodávateľa a internej poznámky
  (aj pri generovaných riadkoch – `k7-cela-cesta`, `k4-export`, `k4-bezpecnost`), bez štítkov „z konfigurátora“
  a „príklad“; objekt pre klienta (`lib/klient`) voľby ani definíciu nemá; AI kontext bez mena a kontaktu klienta
  a bez návrhov na generované riadky (`lib/ai/*.test.ts`, `k4-asistent`); v DOM ani v kóde žiadne `/_blob/`, Google
  Fonts ani cudzia doména (`e2e/priprava/test.ts`, grep); v repozitári ani v logoch kola žiadne tajomstvo.
- **Snímky** záverečnej sady (42, 1440 / 1024 / 390, svetlý aj tmavý) položené vedľa snímok ukážky; rozdiely sú
  v tabuľke „Vedome inak“ a v „Ostáva – otvorené“.

### Neoverené (dynamický konfigurátor)

- Čítačka obrazovky naživo (NVDA, VoiceOver) – overené strojovo (axe-core, role a názvy v E2E) a prechodom iba
  klávesnicou v prehliadači Chromium.
- Prehliadače iné než Chromium (Firefox, Safari): container queries editora miestností, `:has()` polí, Web Animations
  zvýraznenia zmeny.
- Výkon na pomalom zariadení – písanie naživo na 7 miestnostiach a Kompletnej rekonštrukcii bolo plynulé na serveri
  (Chromium headless), na slabom telefóne sa nemeralo; Lighthouse sa v kole k7 nespúšťal.
- Skutočné Claude API – E2E aj prechod bežali s mockom AI.
- „Zákazka so zapnutou skrytou dlaždicou si ju nechá“ je overené jednotkovo (`ponukaDlazdicu`), nie v E2E (skrytie na
  revízii, ktorú zákazka používa, vytvorí novú revíziu – stará zákazka ostáva na svojej).


## Vzhľad B – profesionálny nástroj s bočným panelom (kolo k5, 14. 11. 2026)

Prekreslenie podľa `docs/VZHLAD-B.md` a predlohy `docs/dizajn/koncept-3/smer-b.png` (smer, ktorý si zadávateľ vybral
z troch obrázkov). Základ (tokeny, písmo Manrope, `components/ui`, bočný panel, Zákazky), štyri súbežné vetvy
(Skladanie · krok 1, Výmery, Ponuka a údaje zákazky · Správa cenník · Správa nastavenia, účet, sprievodca, paleta)
a celok (súhra častí, mŕtvy kód, celá sada E2E, prechod očami). Postup zákazky, dáta, operácie, server, exporty a AI
sa nemenili (`docs/KONCEPT-3.md` §1, §4 – §7 platia ďalej).

### Vedome inak než predloha (Vzhľad B)

| Kde | Čo je inak | Prečo |
|---|---|---|
| polia v celej aplikácii | rámik poľa `#D5D8E6` má na bielej ploche kontrast **1,42 : 1** (WCAG 2.2 – 1.4.11 Kontrast negrafických prvkov chce 3 : 1) | **podľa vybranej predlohy** – zadávateľ si vybral práve tento ľahký vzhľad; pole je vždy so štítkom nad sebou a biela plocha poľa sa odlišuje od pozadia `#F6F7FB`, focus má obrys 2 px akcentom. Vedomá odchýlka od WCAG 1.4.11 |
| zaškrtnutie | natívny `input[type=checkbox]` (predloha `button aria-pressed`), rámik prázdneho `#858BA7` (3,36 : 1; predloha `#B9BED3`, 1,85 : 1) | natívny prvok má rolu, stav a klávesnicu bez vlastného kódu; rámik 3 : 1 (1.4.11) – zaškrtnutie je jediný ukazovateľ stavu riadku |
| pätky dialógov, panelov a formulárov | tlačidlá vpravo, vedľajšie (Zrušiť) vľavo od hlavného; stav („Neuložené zmeny“, hlášky) vľavo | predloha ukazuje iba spodnú lištu (Späť · Ďalej vpravo) – rovnaké pravidlo všade (`Dialog`, `PataFormulara`) |
| Správa – Uložiť | Uložiť je hlavné (akcent) iba pri neuložených zmenách, inak vedľajšie | najviac jedno hlavné tlačidlo na obrazovke aj pri viacerých formulároch (Firma, Ceny a prirážky) |
| tabuľky | riadok aspoň 64 px aj v Správe (cenník, číselníky, dodávatelia, história); hlavička cenníka s „Vybrať všetky“ 45 px (ostatné 37 px) | jedna výška riadku ako v predlohe; zaškrtnutie v hlavičke má cieľ 44 px |
| panel asistenta | od 1 280 px zúži obsah o svoju šírku (tabuľka položiek prejde do zalomených riadkov, spodná lišta sa skráti), pod 1 280 px obsah prekrýval (od kola k18 R5 pri 768 – 1 279 px rám obsahu uvoľní miesto, pod 768 px modálny) | predloha panel nekreslí; prekrytie skrývalo polia množstva, Spolu a Upraviť |
| Ponuka – Kontrola pred odoslaním | so 7 a viac nálezmi prvých 5 a „Zobraziť všetky (N)“ | úzky stĺpec vedľa krátkej tabuľky bol niekoľkonásobne dlhší než tabuľka |
| Správa – časti | nadpis časti (18 px / 800) a veta **nad** boxom, časti 32 px od seba | predloha Správu nemá; ten istý systém ako nadpis a obsah obrazovky |
| Cenník – História cien | zdroj a autor ceny v druhom riadku záznamu | tabuľka sa zmestí do panela (432 px) aj na mobil bez rezania textu |

### Vyriešené v kole k5 (z „Ostáva – otvorené“ Konceptu 3)

- Sivá zástupná plocha na kartách bez obrázka – karty zanikli; v tabuľke položiek má riadok bez obrázka prázdne
  miesto rovnakej šírky (predloha), bez sivej plochy.
- Ponuka ⋯ posledného riadku tabuľky (Zákazky, Konfigurátory, Používatelia, Ponuka) sa už neoreže – ponuka je
  `position: fixed` a pri spodku okna sa otvorí nahor.

### Ostáva – otvorené (Vzhľad B)

- Na mobile sa zisk a prirážka konfigurátora v spodnej lište skladania neukazujú (lišta má najviac dva riadky) – sú
  v Ponuke (z Konceptu 3).
- Odvodená výmera založí chýbajúce operandy s nulou (z Konceptu 3) – položka s predvolenou väzbou na takú výmeru má
  množstvo 0, kým rozpočtár výmeru neprepíše.
- Zaškrtnutia pri roli Len na čítanie a v odoslanej verzii majú priehľadnosť 0,5 – zaškrtnutý stav je čitateľný
  (plná akcentová plocha s fajkou), ale pôsobí ako „neaktívne“; zámerne ostáva, lebo zmeniť sa naozaj nedá.
- Riadky v boxe s vlastným rozložením (číselníky, Kroky, Zostavy v Správe) sú tabuľky s vlastnou mriežkou, nie
  `Tabulka` z `components/ui` – vzhľad (hlavička, riadok 64 px, oddeľovač) je rovnaký, kód nie.
- Inline potvrdenie v riadku (`Potvrdenie`) a činy v bloku panela majú hlavné tlačidlo vľavo (prvé) – pravidlo
  „vedľajšie vľavo od hlavného“ platí pre pätky, nie pre riadok činov v texte.

### Merania (Vzhľad B, celok k5)

Merané na zostavenej aplikácii (standalone, AI mock, testovacia DB) pri zaťaženom zdieľanom serveri.

- **Typecheck a lint:** 0 chýb, 0 upozornení.
- **Vitest** (`test:pokrytie`, jednotkové aj nad testovacou DB): 135 súborov, **1 287 testov prešlo**; pokrytie
  `lib/kalkulacia`, `lib/operacie`, `lib/store` 100 % (riadky, vetvy, funkcie, príkazy – prahy prešli). Prvý celý
  beh pri vysokom zaťažení servera (load 14) mal 2 prekročené časové limity 5 s (`lib/ai/ukazka.test.ts`,
  `lib/pohlady/shell.test.ts` – import vzorového Excelu pod meraním pokrytia); samostatne aj v druhom celom behu
  prešli. Vitest maže testovaciu DB – po ňom treba znova prípravu E2E.
- **E2E, celá sada** (`e2e/k4-*.spec.ts`, 633 testov) na finálnom builde kola (c2793e3): **desk-1440 206 prešlo /
  5 preskočených, lap-1024 91 / 120, mobil-390 104 / 107 – spolu 401 / 232 / 0 zlyhaní**, 0 nestálych (21,8 min).
  Prvý celý beh (build 874caca) mal 395 prešlo / 232 preskočených / 6 zlyhaní – všetky v testoch, nie v aplikácii
  (3 testy v projektoch: `k4-cesta` čakal stav v popise riadku Zákaziek, `k4-sprava-cennik` zdroj ceny v tom istom
  riadku histórie, `k4-sprava-konfiguratory` box na rodičovi tabuľky); `k4-sprava-dodavatelia:51` v celej sade
  prešiel. Preskočené sú testy viazané na jednu šírku.
- **axe-core 4.14** (WCAG 2.0 – 2.2 A + AA + best-practice) nad všetkými obrazovkami, panelmi a dialógmi (rám,
  Zákazky, Nová zákazka aj z Excelu, krok 1, Výmery a ich dialógy, skladanie – ponuka ⋯, náklad a zisk, výber
  výmery, panel zostavy, Podrobnosti, vlastná položka, hľadanie, Uložiť ako zostavu, tabuľkový pohľad s detailom,
  asistent, Čitateľ –, Ponuka – interné údaje, dialógy prirážky, DPH a klienta, potvrdenie odoslania, texty, malá,
  odoslaná a prázdna zákazka, náhľad pre klienta –, údaje zákazky s porovnaním verzií a dialógmi, Správa – všetkých
  9 obrazoviek, panely položky, dodávateľa a zostavy, nastavenie konfigurátora so všetkými záložkami, potvrdenia,
  Nový používateľ –, Môj účet, sprievodca, paleta, 404, Nemáte oprávnenie, prihlásenie aj s chybou, zásuvka na
  mobile): **457 behov pri 1440 a 390 px vo svetlom aj tmavom režime a 1024 px vo svetlom – 0 porušení**. Nejasné
  (ručne prezreté): `color-contrast` na stmavenom podklade dialógu, `aria-valid-attr-value` (`aria-controls`
  zatvorenej ponuky), `th-has-data-cells` (prázdna tabuľka), `label-content-name-mismatch`,
  `form-field-multiple-labels`. Vynútená zmena hesla v tmavom režime sa nemerala (dočasné heslo už bolo zmenené
  svetlým behom). Merané na builde 874caca; po posledných zmenách (Podrobnosti položky, panel zostavy v Správe,
  paleta, 404, focus po prechode) na finálnom builde c2793e3 znova skladanie, nastavenia a rám pri 1440 a 390 px
  v oboch režimoch: 197 behov, 0 porušení.
- **Lighthouse 13.6** (desktop, prihlásený rozpočtár, vzorová zákazka, finálny build c2793e3): Zákazky, Skladanie
  (Stavba – práca, 51 položiek) a Ponuka (18 konfigurátorov) – výkon 100 / 100 / 100, prístupnosť 100 / 100 / 100,
  best practices 100 / 100 / 100; LCP 0,2 – 0,3 s, TBT 0 – 50 ms, CLS ≤ 0,001 (Ponuka na druhý pokus – prvý beh
  skončil chybou merania Lighthouse NO_NAVSTART).
- **Jednota obrazoviek** (skript nad 26 obrazovkami pri 1440 px): odstup nadpis → obsah 24 px všade (záložky 14 px
  ako predloha), hlavička tabuľky 36 px (cenník so zaškrtnutím 45 px), riadok tabuľky 64 – 65 px, nadpisy častí
  18 px / 800, najviac jedno hlavné tlačidlo na obrazovke.
- **Iba klávesnica** (1440 px, rozpočtár): Zákazky → Nová zákazka (7 × Tab, Enter, napísať, Enter) → krok 1 (focus
  na nadpise, dlaždica Medzerníkom) → Ďalej → Výmery (focus na nadpise, pole, Tab) → Ďalej → Skladanie (focus na
  nadpise, zaškrtnutie Medzerníkom, Tab do poľa množstva, Enter, Tabom na „Ďalej: Práce murárske“) a Ponuka
  (Tabom na „Stiahnuť ponuku (PDF)“). Focus všade viditeľný, nikde pod spodnou lištou. Pri tom sa našla a opravila
  chyba: po Ďalej v spodnej lište a po založení zákazky ostal focus na `body` (`FocusPoPrechode`).
- Strážcovia: náhľad, PDF a XLSX bez nákupu, prirážky, zisku, dodávateľa a internej poznámky (`k4-bezpecnost`,
  `k4-export`); v DOM ani v kóde žiadne `/_blob/` a žiadna cudzia doména (`e2e/priprava/test.ts`, grep); v
  repozitári ani v logoch kola žiadne tajomstvo.

### Neoverené (Vzhľad B)

- Čítačka obrazovky naživo (NVDA, VoiceOver) – overené iba strojovo (axe-core, role a názvy v E2E).
- Prehliadače iné než Chromium (Firefox, Safari): `position: fixed` ponuky ⋯ pri transformovanom predkovi,
  `:has()` (panel asistenta, scroll-padding pri spodnej lište), container queries tabuľky položiek, natívny checkbox
  vo vzhľade B.
- Skutočné Claude API – E2E aj prechod bežali s mockom AI.
- Chyba aplikácie (`app/error.tsx`, `app/(rozpocet)/error.tsx`) – overená očami na dočasnej trase v medzibuilde,
  E2E ju nepokrýva.

## Koncept 3 – sprievodca krok za krokom (kolo k4, 13. 11. 2026) – vzhľad prekonal Vzhľad B, postup a funkcie platia

Prestavba rozhrania v troch fázach: základ (tokeny, `components/ui`, rám, Zákazky), štyri súbežné vetvy (krok 1 a 2,
krok 3 Skladanie, krok 4 Ponuka a Údaje zákazky, Správa a účet) a celok (súhra, mŕtvy kód, migrácia 0012, E2E novej
cesty, prechod očami používateľa, dokumentácia). Dátový model, engine, operácie, obchod, exporty a AI sa nemenili
(okrem názvu systému v metadátach a prompte).

### Vedome inak než predloha (Koncept 3)

Riadky „Horná lišta v zákazke“, „Krok 3 – spodná lišta“ a „Krok 3 – karty“ prekonal Vzhľad B (bočný panel s ponukou
účtu, stav „V tomto konfigurátore …“, tabuľka položiek); ostatné platia.

| Obrazovka | Čo je inak | Prečo |
|---|---|---|
| Zákazky | klik na zákazku s ocenenými položkami otvorí Ponuku, prázdnu krok 1 (predloha: „kde sa naposledy skončilo“) | posledný krok sa nesleduje; Ponuka ukáže, čo chýba, a vedie späť do skladania |
| Horná lišta v zákazke | bez ponuky účtu (ako predloha); účet a odhlásenie cez logo → Zákazky alebo Ctrl K | pokoj lišty; predloha účet v zákazke nemá |
| Krok 1 | Ďalej bez výberu je neaktívne a stav hovorí „Vyberte aspoň jeden konfigurátor“ | predloha s prázdnym výberom nepočítala |
| Krok 2 | 7 polí zadaných bežných výmer vzoru (predloha 4 ukážkové); odvodené výmery pole nemajú – vzniknú s prvým vyplneným operandom, chýbajúce operandy dostanú 0 | výmery sú výmery firmy (vzor), nie ukážka; odvodené nemá používateľ počítať |
| Krok 3 – spodná lišta | „09 · 436,13 € · 5 položiek“ bez názvu konfigurátora (predloha s názvom) | pri dlhých názvoch sa stav lámal do 2 – 3 riadkov; názov je v tichom riadku a pre čítačku skrytým textom |
| Krok 3 – karty | stepper, suma a Upraviť sú v dvoch riadkoch; „Upraviť“, „z výmery“ a čip výmery navyše oproti predlohe | funkcie Konceptu 2 (podrobnosti, väzba na výmeru) ostávajú |
| Krok 4 | DPH s tichým „Zmeniť“, ⋯ pri konfigurátore, Vydané ponuky a texty ponuky zbalené pod jedným riadkom | funkcie Zhrnutia a Ponuky z Konceptu 2 ostávajú, schované za jeden klik |
| Správa | rozpočtár vidí v Správe iba Položky a ceny, Dodávateľov a Jednotky a miestnosti (na čítanie) | oprávnenia z Konceptu 2 sa nemenia |

### Ostáva – otvorené (Koncept 3)

Presunuté do časti Vzhľad B: sivá zástupná plocha kariet je vyriešená (karty zanikli), zisk na mobile a odvodená
výmera s nulovými operandmi ostávajú otvorené („Ostáva – otvorené (Vzhľad B)“).

### Vyriešené po prechode očami používateľa (celok k4)

| Čo zadrhávalo | Ako je to teraz |
|---|---|
| prázdny konfigurátor ponúkal na prvom kroku všetky zostavy („Maľovanie bytu“ pri „Práce búracie“) | zostava je iba v kroku, kde má položku; všetky sú v prehľade krokov |
| Maľba biela vznikla až s vyplnenou Maľbou zelenou | odvodená bežná výmera vznikne s prvým operandom, chýbajúce operandy dostanú 0 (jedna dávka) |
| panel asistenta ukazoval prázdne časti („(0) Žiadne návrhy“) | prázdne časti sa neukazujú; keď nie je nič, jedna tichá veta |
| miestnosť na karte dvakrát (tichý riadok aj štítok) | iba štítok „Miestnosť …“ |
| ponuka ⋯ mala rôzne prístupné názvy („Akcie – …“, „Akcie sekcie …“, „Upraviť výmeru …“) | všade „Ďalšie akcie – …“ |
| dlhá veta o chýbajúcich údajoch firmy so zástupnými textmi | „Chýbajú údaje firmy a logo – doplní ich administrátor v Správe.“ (Admin má odkaz) |
| AI sprievodca bez vyplnených kúpeľní a WC počítal s „0 kúpeľní“ | pri byte či dome v kompletnej / čiastočnej rekonštrukcii počíta s 1 kúpeľňou s WC ako vzor (`doplnPocty`, `lib/ai/sprievodca.ts`) |
| po prechode na inú obrazovku ostal focus na `body` | focus na nadpise obrazovky (`components/ram/FocusPoPrechode.tsx`) |

### Merania (Koncept 3, celok k4)

- **Vitest:** 135 súborov, 1 273 testov prešlo (jednotkové aj nad testovacou DB, vrátane limitov tela
  `/api/ai/import` a `/api/ai/sprievodca` v `lib/ai/trasy.db.test.ts`); pokrytie `lib/kalkulacia`, `lib/operacie`,
  `lib/store` 100 % (prahy prešli).
- **E2E:** celá sada (`e2e/k4-*.spec.ts`, 615 testov) na finálnom builde kola (po bodoch A – D): desk-1440 200 prešlo / 5 preskočených, lap-1024 85 / 120, mobil-390 100 / 105, 0 zlyhaní, 0 nestálych (14,1 min pri zaťaženom serveri). Preskočené sú testy viazané na jednu šírku (funkcia nezávisí od šírky); nové drôty `e2e/k4-drot.spec.ts` (9 testov) bežia iba na desk-1440.
- **axe-core 4.14** (WCAG 2.0 – 2.2 A + AA + best-practice): 150 behov (25 – 27 obrazoviek novej cesty, dialógov a Správy × 1440 / 390 px × svetlý / tmavý režim; rozpočtár, admin, bez prihlásenia). Jediné porušenie (`label-content-name-mismatch` pri odkazoch na susedný konfigurátor v nastavení konfigurátora, 1440 px, 10 behov) je opravené – viditeľný text „04 Elektroinštalácia“ je v prístupnom názve celý. Nejasné (ručne prezreté): color-contrast na prekrytí dialógu, `th-has-data-cells` v prázdnej tabuľke. Po bodoch A – D znova nad zmenenými stavmi (krok 2 s nulovými operandmi, prvý krok Skladania bez zostáv, karta s miestnosťou, prázdny panel asistenta aj panel vzoru, kontrola ponuky prázdnej aj vzorovej zákazky, ponuka ⋯ v Zákazkách; 8 stavov × 1440 / 390 px × svetlý / tmavý): 32 behov, 0 porušení.
- **Lighthouse** (desktop, prihlásený rozpočtár, vzorová zákazka): Zákazky, krok 3 (Stavba – práca vzoru, 51 položiek) a Ponuka (18 konfigurátorov vzoru) – výkon 100 / 100 / 100, prístupnosť 100 / 100 / 100, best-practices 100; LCP 0,3 s, TBT 20 – 30 ms, CLS ≤ 0,002.
- V DOM žiadny odkaz prototypu a žiadna požiadavka na cudziu doménu – stráži to každý E2E test (`e2e/priprava/test.ts`).

### Neoverené (Koncept 3)

- Čítačka obrazovky naživo (NVDA / VoiceOver) – overené iba strojovo (axe-core, role a názvy v E2E).
- Skutočné Claude API – E2E a prechod bežali s mockom AI.
- Prehliadače iné než Chromium.


*(Prekonané Konceptom 3 – história.)* Stav k 12. 11. 2026, vetva `zaver` (z `main` fcb619e). Merané na builde z commitu b03e065; posledná zmena kódu – viacriadkové pole udalosti splátky (35d53df) – je premeraná zvlášť (Platobné podmienky: pixely, výšky, axe, kontrast, klávesnica, E2E Stavby). Ďalšie commity menia iba dokumentáciu. Zapracované je predchádzajúce kolo (vetva `kontrola`, build bb675a4); čo som v záverečnom kole znova nemeral, je pri tom uvedené. Zadanie: PROMPT bod 9 (vizuálna kontrola, Lighthouse) a 3.10 (prístupnosť).

**Doplnok – vetva `moduly-jadro` (12. 11. 2026):** konfigurátory 2 – 18 už nemajú zástupný blok z dizajnu (Main:663 – 668, „[KONFIGURÁTOR NN · … – obsah vznikne podľa vzoru …]“) – všetkých 18 modulov používa ten istý konfigurátor ako Stavba (ANALYZA R49 – R52). Artboard pre moduly 2 – 18 dizajn nemá, platí vzor Stavby 1 : 1. Merania nižšie vznikli ešte so zástupným blokom (napr. stav „Zdravotechnika“ v axe); Stavba sa zovšeobecnením nezmenila – snímky pred / po pri 1440 a 390 px vo svetlom režime (úvod, všetky sekcie s detailom riadku, panel asistenta, Pre klienta; 40 úsekov) sú **na pixel zhodné**. Jediná zmena vzhľadu je v hlavičke modulu pri dlhom jednoslovnom názve (tabuľka „Opravené pri kontrole“). axe-core 4.14 nad všetkými 18 konfigurátormi (interné so všetkými sekciami a detailom riadku, panel asistenta, Pre klienta) pri 1440 a 390 px vo svetlom aj tmavom režime (216 behov): Stavba 0 porušení; jediné porušenie je kontrast farby skupiny Interiér na sivej ploche (6 behov, „Ostáva – otvorené“).

**Doplnok – fáza 2, vetva `moduly-zaver` (12. 11. 2026):** do `main` sú zlúčené údaje položky v riadku, detaile, náhľade a PDF (R54), väzba na výmeru z detailu (R53), ručná správa sekcií (R57), odstránenie a presun položky (R58) a asistent v moduloch 2 – 18 s farbou Interiéru (R55) a ukážkovým príkazom (R56). Celok som overil spolu na builde 2b18a00: celá sada E2E vo všetkých troch projektoch (448 prešlo, 92 preskočených, 0 zlyhaní), nový test súhry `e2e/suhra.spec.ts`, vzhľad všetkých 18 modulov pri 1440, 1024 a 390 px vo svetlom aj tmavom režime (interné so všetkými sekciami, otvorený detail riadku s najviac údajmi, ponuka ⋯, pole premenovania, Pre klienta – 108 kombinácií merané skriptom, snímky prezreté výberovo; prázdny modul zvlášť pri 3 šírkach × 2 režimoch), axe-core nad tými istými stavmi a prechod iba klávesnicou v dvoch moduloch mimo Stavby (merania nižšie, „Merania fázy 2“). Stavba: všetkých 51 riadkov a 9 hlavičiek sekcií je pri 1440 aj 390 px **na pixel zhodných** so stavom pred fázou 2; mení sa iba riadok „Pridať položku“ (o 60 px užší kvôli ⋯ sekcie, rozdiel iba v zaoblenom pravom rohu) a pod sekciami pribudol „Pridať sekciu“ (spodné karty o 56 px nižšie, rozdiel iba v bodkách podkladu v zaoblených rohoch). Opravy sú v tabuľke „Opravené“ (značka `moduly-zaver`), nové prvky nad rámec dizajnu v „Ostáva – zámerné“ (fáza 2).

## Kolo k3 – zostavy, obrázky, drobnosti (vetva `k3-celok`, 13. 11. 2026) – prekonané Konceptom 3 (rozloženie), funkcie platia

Do `main` prišli súbežne tri vetvy (`k3-drobnosti`, `k3-obrazky`, `k3-zostavy`); vetva `k3-celok` ich spojila,
zosúladila (potvrdenia, polia, obrázky v zostavách, počet zostáv, obnova) a skontrolovala celok. Tabuľky nižšie
opisujú stav po nej.

### Vedome inak než dizajn (k3)

| Obrazovka | Čo je inak | Prečo |
|---|---|---|
| Konfigurátor, Cenník – obrázky položiek | náhľad na karte (80 px, pod 768 px 56 px) a zástupný štvorec, ak má obrázok aspoň jedna karta zobrazeného zoznamu; to isté v riadkoch panela zostavy (56 px) a v návrhoch „Vlastná položka“ (40 px, bez zväčšenia); väčší náhľad v modálnom dialógu; 40 px náhľad v zozname cenníka; časť Obrázok v paneli položky; nová ikona `obrazok` (čiara 2, mriežka 24). Obrázok je vpísaný (nie orezaný) na bielej ploche aj v tmavom režime (ako QR kód), `alt=""` (názov je hneď vedľa / nadpis dialógu). Bez obrázkov sú karty na pixel zhodné s doterajšími | KONCEPT-2 §6 „obrázky položiek cenníka“ |
| Konfigurátor – zostavy | pás kariet **Zostavy** nad cenníkom (farba skupiny ako vybraná karta, veta „Hotové sady položiek …“), panel zostavy ako panel Správy s lepenou pätičkou (súčet, hlavné tlačidlo), pole **Počet** (− / pole / +, tvar steppera), riadok „Pridaná zostava …“ nad kartami, „Uložiť výber ako zostavu“ dole v kroku; v Správe konfigurátora karta Zostavy (zoznam ako číselníky) a panel úpravy | KONCEPT-2 §6 „balíky položiek s pravidlami množstva“ = Zostavy |
| Panel zostavy – výmery | výmeru, ktorú zostava potrebuje a zákazka nemá, zadá rozpočtár priamo v paneli (pridá sa s kódom zostavy v tej istej dávke) | bez toho by zostavy „z výmery“ v novej zákazke nefungovali – kód novej výmery vzniká z jej názvu („Plocha stien“ → `plocha_stien`, nie `steny`) |
| Potvrdenia | všetky potvrdenia (sekcia, odoslanie verzie, stav zákazky, verzie, cenník, číselníky, dodávatelia, používatelia, zostava – zmazanie a neuložené zmeny) sú modálny `alertdialog` (`components/ui/Potvrdenie.tsx`): `aria-modal`, názov a popis, pasca focusu, Esc = zrušiť iba potvrdenie, návrat focusu; vzhľad žltého bloku bez zmeny | rozhodnutie k bodu „Ostáva – otvorené (na rozhodnutie)“ |
| Polia dátumu a výber súboru | vlastné `PoleDatumu` (D. M. RRRR, kalendár tlačidlom) a `VyberSuboru` („Vybrať súbor“ / „Nie je vybraný žiadny súbor“, pretiahnutie) namiesto natívnych prvkov | natívne prvky kreslil prehliadač po svojom (headless po anglicky) |

### Opravené pri kontrole (k3)

| Obrazovka | Šírka | Režim | Rozdiel | Oprava |
|---|---|---|---|---|
| Konfigurátory 1 – 18 – súhrn vpravo (`k3-drobnosti`) | od 1 280 | oba | tlačidlo asistenta prekrývalo spodok súhrnu („Náhľad tohto konfigurátora“) pri prvom zobrazení | najväčšia výška súhrnu s vlastným posunom: spodok vždy 16 px nad tlačidlom (1440 × 900 → 392 px, 1280 × 720 → 212 px), po posune stránky narastie; prechod do farby karty na spodku, kým sa dá posúvať; bez tlačidla vedľa (1920 px, otvorený panel) bez obmedzenia; tlačidlo nezmenené. Overené aj s pásom zostáv a riadkom „Pridaná zostava“ (spodok súhrnu 808 / 628 / 892 px, tlačidlo 824 / 644 / 1 004 px pri 1440 × 900 / 1280 × 720 / 1920 × 1080) |
| Pole dátumu – Termín, Cenník (Platí od), História (Od / Do), Sprievodca (Termín) (`k3-drobnosti`) | všetky | oba | natívne `type="date"` po anglicky (mm/dd/yyyy) | `PoleDatumu`: text D. M. RRRR (tolerantný vstup, po opustení `1. 3. 2026`), kalendár cez `showPicker()`, hodnota `RRRR-MM-DD`, min / max s hláškou pri poli; pravidlo `input[type=date]:focus-within` v `globals.css` je bez použitia |
| Výber súboru – sprievodca, import cenníka, logo, Excel (`k3-drobnosti`) | všetky | oba | „Choose File / No file chosen“ | `VyberSuboru`; obrázok položky má vlastné tlačidlo „Nahrať obrázok“ a skrytý vstup – v prehliadači s `en-US` nie je viditeľný žiadny natívny dátum ani výber súboru (overené skriptom na Cenníku, Histórii a v sprievodcovi) |
| Sprievodca – rozsah (`k3-drobnosti`) | všetky | oba | iba 4 šablóny; „Kuchyňa“ či „Podlahy a maľovanie“ = kompletná rekonštrukcia | šablóny Kuchyňa (10 konfigurátorov, dlažba = plocha, obklad za linkou) a Podlahy a maľovanie (4 konfigurátory, laminát = plocha bez dlažby, steny a stropy na maľovanie), návrhy a rozpoznanie textu. Zostavy v založenej zákazke sa naviažu na výmery plánu (Maľovanie bytu: Plocha stien 116,60 m², stropov 55,00 m², maľba biela a zelená) |
| Správa → Konfigurátory → Zostavy – zmazanie, zatvorenie s neuloženými zmenami | všetky | oba | nemodálne `alertdialog` bez pasce focusu; Esc pri otvorenom potvrdení zmazania zavrel celý panel; druhé Esc pri otázke „Zmeny zostavy nie sú uložené.“ panel zavrelo a zmeny zahodilo | `Potvrdenie` (pasca, Esc zruší iba otázku, focus späť na „Zmazať“); s neuloženými zmenami sa panel nezavrie (Esc, krížik ani klik vedľa) – otázka „Uložiť a zavrieť“ / „Zahodiť zmeny“ / „Pokračovať v úprave“ |
| Správa – panel zostavy, potvrdenie zmazania | všetky | oba | potvrdenie s focusom na „Zmazať natrvalo“ ostalo pod lepenou pätičkou panela (viditeľný iba riadok otázky) – WCAG 2.4.11 | `PanelSpravy lepenaPata` – spodné odsadenie posunu (`scroll-pb-32`); tlačidlo je 36 px nad pätičkou |
| Panel zostavy v konfigurátore – obrázky | všetky | oba | riadky panela bez obrázkov, hoci karty cenníka ich mali | náhľad podľa pravidla kariet (aspoň jedna položka s obrázkom → miesto majú všetky riadky), väčší náhľad nad panelom; Esc zavrie najprv náhľad (priorita `nahlad` nad `panel`), focus späť na náhľad v riadku. Rovnako malý náhľad v návrhoch „Vlastná položka“ |
| Panel zostavy – počet | všetky | oba | „5 vypínačov“ = päťkrát otvoriť a pridať zostavu | pole **Počet** (iba keď má zostava položku s pevným množstvom alebo množstvom z cenníka): násobí tieto množstvá, položky z výmery nie (veta pri poli), pri riadku „1 ks × 5 zostáv“; logika `navrhSPoctom` v `lib/zostavy` s testami, súčet cez engine; „Pridaná zostava … (5×)“ |
| Konfigurátor – zostavy pri návrate na kartu | všetky | oba | zostavy upravené alebo pridané v Správe sa v otvorenom konfigurátore ukázali až po obnovení stránky (cenník sa obnovoval sám) | obnova zostáv rovnako ako cenníka (`useObnovaPriNavrate`); otvorený panel drží svoju zostavu – neprekreslí sa ani nezavrie a voľby (aj Počet) ostanú |
| Konfigurátor – po pridaní zostavy | všetky | oba | otvoril sa krok prvej položky zostavy („Maľovanie bytu“ → Ostatné práce s jediným zakrývaním, tri maliarske položky boli v inom kroku) | otvorí sa krok, kam pribudlo najviac položiek (Práce maliarske) |
| História zmien – Od a Do | všetky | oba | „Od“, Tab, „Do“ rýchlo za sebou: druhá zmena filtra vyšla z adresy pred prvou navigáciou a „Od“ zmizlo | druhá zmena vychádza z naposledy požadovaných filtrov |
| Konfigurátor – pás Zostavy (vyriešené z „Ostáva – otvorené (k3)“) | všetky | oba | v neprázdnom konfigurátore iba zostavy s položkou v otvorenom kroku – po znovuotvorení zákazky (prvý krok) napr. „WC závesné“ nebolo vidieť, kým rozpočtár neprešiel do kroku WC | pás ukazuje vždy všetky aktívne zostavy konfigurátora (`zostavyPasu`): najprv tie s položkou v otvorenom kroku (veta „najprv tie pre tento krok“), potom ostatné, v poradí zo Správy; pri hľadaní v cenníku je skrytý ako doteraz. Od 768 px pri viacerých zostavách prvé dva riadky a tiché „Zobraziť všetky zostavy (N)“ (pri 1440 px 4 karty), pod 768 px vodorovný pás so všetkými |
| Pole dátumu – neexistujúci deň (vyriešené z „Ostáva – otvorené (k3)“) | všetky | oba | „31. 2. 2027“ (správny tvar, deň neexistuje) dostal hlášku o tvare | „Taký dátum neexistuje.“ (`jeTvarDatumu` v `lib/kalkulacia/format.ts`) v poli dátumu aj vo vstupoch Správy (dátum, platnosť ceny); iný tvar ostáva s hláškou o tvare |

Snímky pred / po: `podklady/k3/celok/snimky/`
(`PRED-0N-…` – spojený stav pred kontrolou, `PO-NN-…` – po nej, `AXE-…` – stavy merania axe).

### Merania (k3, vetva `k3-celok`)

- **Typecheck a lint** bez chýb a upozornení; `db:generate` – žiadne zmeny schémy (migrácie 0010 a 0011 sú zosúladené).
- **Vitest** (`test:pokrytie`): 122 súborov, 1 193 testov prešlo; prah 100 % pre `lib/kalkulacia`, `lib/operacie`,
  `lib/store` splnený; `lib/zostavy` 100 % riadkov (nové funkcie počtu a `hlavnaSekcia` aj 100 % vetiev).
- **E2E, celá sada** (build vetvy, AI mock, všetky tri projekty): desk-1440 **284 prešlo / 3 preskočené / 0 zlyhalo**,
  lap-1024 **168 / 119 / 0**, mobil-390 **189 / 98 / 0** (spolu 641 / 220 / 0, 28,6 min). Predchádzajúce dva celé behy
  zlyhali iba chybou testov, nie aplikácie: `sprava-cennik` čakal popis potvrdenia spred zostáv („Nepoužíva ju žiadna
  zákazka.“ → „… ani zostava.“) – test opravený; `obrazky-cennika` pri 1024 a 390 px občas našiel náhľad dvakrát, lebo
  počas streamovania bol ten istý zoznam aj v skrytom kontajneri Suspense (`div[hidden][id^="S:"]`) – lokátor obmedzený
  na `#obsah`, potom 27 / 27 v troch opakovaniach vo všetkých projektoch.
- **axe-core 4.14** (WCAG 2.0 – 2.2 A/AA + best-practice) pri 1440 a 390 px vo svetlom aj tmavom režime: pás zostáv,
  panel zostavy s obrázkami a počtom 2, panel s neplatným počtom, väčší náhľad nad panelom, návrhy vlastnej položky
  s náhľadmi, Správa zostáv s potvrdením zmazania a s otázkou pri neuložených zmenách, cenník s obrázkom (zoznam),
  panel položky s obrázkom a poľom dátumu (platný aj neplatný dátum) – **0 porušení v 40 behoch**; ako nejasné vracia
  axe iba `color-contrast` (bodkovaný podklad), `label-content-name-mismatch` a `th-has-data-cells`.
- **Esc v poradí** (1440 px, konfigurátor 09 s otvoreným asistentom, panelom zostavy a väčším náhľadom): náhľad →
  panel → asistent → modul (focus po náhľade späť na náhľad v riadku). **Klávesnica**: karta zostavy (Enter) → focus
  na prvý riadok, Počet ↑ ↑ = 3, „Pridať do ponuky“ Enter → focus na nadpis kroku, oznámenie „(3×)“.
- **`en-US`**: Cenník (Platí od `1.3.2027` → „1. 3. 2027“), História (Od / Do) a sprievodca – žiadny viditeľný natívny
  dátum ani výber súboru.
- **Klient**: PDF a „Pre klienta“ zákazky so zostavami a obrázkami – žiadny obrázok (`pdfimages` prázdne), žiadny
  nákup, prirážka, zisk ani slovo „zostava“.

### Ostáva – otvorené (k3)

- **Pole Počet aj pri zostave „Maľovanie bytu“** (jediná pevná položka – zakrývanie 1 ks); podľa pravidla (aspoň jedna
  pevná / cenníková položka) sa ukáže a veta povie, že výmery nenásobí. Ak to bude mätúce, dá sa pridať nastavenie
  zostavy „ponúknuť počet“.
- **História zmien pri zmazanej zostave**: záznamy „Upravená zostava“ pred zmazaním ukazujú iba „Zostava“ bez názvu
  (názov má iba záznam zmazania).
- **„Odstrániť obrázok“** v paneli položky je bez potvrdenia (obrázok sa dá nahrať znova; Späť pre Správu neexistuje).
- **Používatelia a Verzie zákazky:** po potvrdenej akcii (napr. deaktivácia, nová verzia) skončí focus na `<body>`
  (ako pred k3 – potvrdenie zmizne spolu s riadkom, ktorý ho otvoril).
- **Sprievodca:** „kompletná rekonštrukcia s novou kúpeľňou“ sa plánuje ako kúpeľňa (staré správanie `druhRozsahu`);
  odhad kuchyne nemá zásuvky, rozvody ani svietidlá (vzor ich má iba pre celý byt – plán to hovorí vetou „V odhade
  chýba …“).

### Neoverené (k3)

- Skutočný Chrome s iným jazykom rozhrania (kalendár po kliknutí kreslí prehliadač vo svojom jazyku), Safari a
  Firefox (náhrada JPEG tam, kde prehliadač nevie zakódovať WebP, `showPicker()`), skutočná fotka z mobilu s EXIF
  otočením a HEIC, skutočná systémová schránka a pretiahnutie súboru z OS (testy používajú syntetický `DataTransfer`),
  súbeh nahrávania obrázka s upratovaním naživo.
- Evaluácie AI pre nové prípady sprievodcu `kuchyna` a `podlahy-malovanie` so skutočným API (stoja peniaze – spustí
  hlavný agent); E2E aj ručný prechod bežali s AI mockom.
- Čítačky obrazovky (NVDA, VoiceOver) pri poli Počet a väčšom náhľade nad panelom; prístupné názvy overené v strome
  prístupnosti Chromia a axe.

## Koncept 2 – kontrola celku (vetva `k2-kontrola`, 13. 11. 2026)

Koncept 2 (`docs/KONCEPT-2.md`, ANALYZA R59) je **vedomá zmena dizajnu na pokyn zadávateľa** (zadávateľ odmietol
mriežku ako hlavný pohľad a rozcestník so sumami). Tabuľky nižšie vznikli pred ním; riadky o rozcestníku so sumou,
čipmi, pásom skupín, filtrami, kartou „Zostáva doriešiť“ a sumami na dlaždiciach (R8, R33, R44 pri dlaždiciach) sú
**prekonané** – rozcestník je výber konfigurátora bez peňazí (KONCEPT-2 §7.1).

### Vedome inak než dizajn (Koncept 2)

| Obrazovka | Čo je inak | Prečo |
|---|---|---|
| Rozcestník | nadpis „Vyberte konfigurátor“, hľadanie, dlaždice s popisom zo Správy a stavom „Nič nevybrané“ / „N položiek v ponuke“, bez súm, čipov, pásu skupín a „Zostáva doriešiť“; na konci dlaždice-akcie Zhrnutie a Ponuka pre klienta; Admin má na dlaždici skratku „Nastaviť“ | KONCEPT-2 §7.1 |
| Konfigurátory 1 – 18 | predvolený pohľad Konfigurátor (výber z cenníka), mriežka je pohľad Tabuľka | KONCEPT-2 §3, tabuľka „Ostáva – zámerné“ |
| Nové obrazovky bez artboardu | Ponuka, Správa (Cenník, Ceny a prirážky, Konfigurátory a nastavenia jedného, Dodávatelia, Číselníky, Firma a ponuka, Používatelia, AI, História zmien), detail zákazky s verziami a vydanými ponukami | KONCEPT-2 §4, §5; poskladané z kariet, `Segmented`, polí, čipov a farieb skupín |
| Navigácia, Prehľad zákaziek | „Nový rozpočet“ (Main:265, 1476 – navigácia aj tlačidlo „+ Nový rozpočet“ → sprievodca) je „Nová zákazka“ a otvára formulár so zdrojmi Prázdna · Zo vzoru · Z Excelu · S AI sprievodcom; od 1 360 px v lište skrátene „Nová“ | jeden vstup pre novú zákazku (zadanie dotiahnutia, bod 3) |
| Konfigurátor pod 768 px | tlačidlo „Asistent a kontrola“ (Main:744) je okrúhle 56 px s „AI“ a počtom; od 768 px podľa dizajnu | bod 8 dotiahnutia – spolu s pásom súhrnu nezakrýva ovládanie položky |

### Opravené pri kontrole celku (prechod očami používateľa)

| Kde | Čo bolo zle | Oprava |
|---|---|---|
| Konfigurátor → „z výmery“ → Výmery zákazky | odkaz viedol na Výmery bez cesty späť (návrat iba tlačidlom prehliadača, krok a položka sa museli hľadať znova); nová výmera vedela iba m², takže položka v bm (silikónovanie, lišty) nemala na čo sa naviazať – slepá ulička | odkaz nesie modul, položku a jednotku; Výmery majú „Späť do konfigurátora NN …“ (otvorí krok, položku a výber výmer s focusom), formulár je otvorený s jednotkou položky; výmera má jednotku m² / m / bm, m = bm pri väzbe; „Pridať výmeru“ aj pod ponúknutými výmerami |
| Vlastná položka | predvolená MJ bola prvá z číselníka (m²) – zrkadlo sa potichu ocenilo za m² | predvolene „ks“ |
| Konfigurátor vypnutý v novej zákazke | dali sa doň vyberať položky a súhrn hovoril „V ponuke 1 položka“, hoci do ponuky ani PDF nešli | pruh „Konfigurátor je v tejto zákazke vypnutý …“ so „Zapnúť do ponuky“, v súhrne „nie – vypnutý“ |
| Ponuka – obsah | 18 riadkov, z toho 15 „bez položiek – do PDF nepôjde“ so zaškrtávacím políčkom a odkazom PDF | iba konfigurátory s položkami; prázdne zbalené pod zoznamom s odkazom do konfigurátora; prázdna ponuka má vetu s odkazom na rozcestník |
| Ponuka – Kontrola pred odoslaním | nevidela chýbajúce meno / adresu klienta ani údaje firmy – klient by dostal [ADRESA], [NÁZOV FIRMY]; zelené potvrdenie sa v úzkom stĺpci zalamovalo mimo odznaku | kontrola hlavičky s „Doplniť“ (úprava klienta s focusom v chýbajúcom poli; údaje firmy odkaz pre Admina), prázdna ponuka, zvýraznenie zástupných hodnôt v hlavičke; potvrdenie ako blok. Klientovi sa nič nemení |
| Ponuka – Vydané ponuky | v stĺpci 380 px sa riadok lámal po slovách („Verzia / 2 / · / ponuka …“) a karta pretiekla | rozloženie podľa šírky kontajnera (container query) |
| Založenie zákazky | predvolený zdroj „Zo vzoru“ (kópia vzorového bytu s [KLIENT]), text „prirážka a DPH z Nastavení“, zástupné texty [KLIENT] / [ADRESA] v poliach | predvolená a prvá „Prázdna“, text podľa Správy, ukážky „napr. Ján Novák“ |
| Navigácia (Len na čítanie) | „Nový“ viedol na „Máte prístup len na čítanie“ | čitateľ ho v navigácii ani v palete nemá |
| Detail zákazky – Posledné zmeny | dvanásťkrát „Upravené položky“ bez rozlíšenia | „Pridané položky · „Dlažba““, pri viacerých „a ďalšie (N)“ |
| Detail zákazky – archivácia | „Späť na prehľad“ počas archivácie mohol ukázať ešte starý stav | čaká na potvrdenie servera |
| História zmien | „predvolenePlatby 1 záznam → 2 záznamy“; položky cenníka bez názvu, ak strana nenačítala celý cenník | čitateľné polia a hodnoty (splátky „50,0 % po podpise ZoD, …“), názov entity a číslo zákazky zo servera, „Celý rozpočet“, „Mimo zákaziek (Správa)“ |
| Import cenníka | náhľad nových položiek neukázal prečítanú cenu; dátum rozdielu „2026-11-12“ | cena v náhľade (nákup alebo cenník s rabatom), dátum D. M. RRRR |
| Konfigurátor – položka s archivovanou položkou cenníka | bez vysvetlenia, prečo nie je pri karte | tichá poznámka „v cenníku tohto konfigurátora nie je … – cena ostáva zo zákazky“ |
| `Segmented` (filter) | počet so stlmením 75 % mal kontrast 4,27 : 1 | 80 % (4,9 : 1), na sivej dráhe bez stlmenia; Prehľad zákaziek a Dodávatelia ho používajú |
| Paleta Ctrl K | pozadie ostalo prístupné (čítačka a testy si combobox palety plietli s výbermi stránky) | paleta v `body`, ostatný obsah `inert` (ako panel Správy) |
| Klávesnica – „z výmery“ | po otvorení bolo treba prejsť Tabom cez Podrobnosti a Odobrať | focus na prvú výmeru |

Snímky pred / po (1440 px): `…/podklady/k2-kontrola/snimky/` – `A09-vymery-prazdne` → `PO-A09-vymery-s-navratom`,
`A12-spat-do-konfiguratora` → `PO-A12-navrat-z-vymer`, `A28b-ponuka-cela` → `PO-A28-ponuka`, `A42-v2-odoslana` →
`PO-A42-vydane`, `A20-vlastna-formular` (MJ m²), `CELOK-vypnuty-po-pridani`.

### Merania (build vetvy `k2-kontrola`)

- **axe-core 4.11** (WCAG 2.0 – 2.2 A/AA + best-practice) na ceste A – rozcestník, Zákazky (aj formulár novej
  zákazky), konfigurátor 09 (aj otvorený výber „z výmery“), Výmery s návratom, Ponuka (obsah aj náhľad), detail
  zákazky – pri 1440 a 390 px vo svetlom aj tmavom režime: **0 porušení v 36 behoch**.
- **Klávesnica** (1440 px): Založiť zákazku → Enter → názov → Enter; číslica 9 otvorí konfigurátor; Tab na „Pridať“,
  Enter (focus do Množstva, ↑ pridá), „z výmery“ → focus na odkaz / prvú výmeru → Výmery (focus v poli Názov) →
  Pridať výmeru → „Späť do konfigurátora“ (focus na výmere položky) → Enter naviaže (focus na zrušenie väzby);
  Ponuka → „Doplniť“ (focus v poli klienta); paleta Ctrl K: pozadie `inert`, Enter na položke otvorí konfigurátor
  a pozadie je znova prístupné. Focus všade viditeľný.
- **Výkon nad buildom** (1440 px, medián 3 načítaní po zahriatí; TTFB · DOMContentLoaded · hydratácia): rozcestník
  101 · 146 · 295 ms; konfigurátor 02 Stavba – materiál 163 · 288 · 442 ms; 04 Elektroinštalácia 152 · 289 · 474 ms;
  09 Batérie a sanita 129 · 269 · 468 ms; Ponuka 165 · 248 · 412 ms; Cenník (Admin, 356 položiek) 181 · 304 · 474 ms;
  Cenník – Stavba – materiál 159 · 265 · 453 ms; História zmien 143 · 248 · 434 ms. Nič sa nepribližuje k 2 s.
  Cenník od tejto vetvy nenačítava celý cenník po 500 položkách (počty pri filtroch jedným ľahkým dotazom, strana
  v databáze).

### Dotiahnutie (vetva `k2-dotiahnutie`, 13. 11. 2026)

| Kde | Čo bolo zle | Oprava |
|---|---|---|
| Vydaná ponuka (PDF, náhľad, Pre klienta, hlavička na Ponuke) | odoslaná verzia mala uložené položky, číslo a dátum, ale údaje firmy, logo, úvod, záver, platnosť a meno / adresu klienta brala z aktuálneho stavu – po zmene adresy firmy alebo klienta sa zmenila aj stará ponuka | pri odoslaní sa uloží snímka hlavičky a textov (`verzia_rozpoctu.snimka_ponuky`) a logo (`logo_ponuky`, podľa obsahu), migrácia 0009; uzamknutá verzia (odoslaná, schválená, zamietnutá) sa kreslí zo snímky. Verzie odoslané pred migráciou ostávajú s aktuálnymi údajmi (veta pod hlavičkou to hovorí) |
| Ponuka – odoslaná verzia | tá istá správa trikrát: žltý pruh „… je odoslaná a je iba na čítanie“, sivý riadok „Verzia 1 je odoslaná a uzamknutá …“, zelený odznak v karte Odoslanie klientovi | jeden pruh pod nadpisom „Verzia N je odoslaná D. M. RRRR o HH:MM. Ostáva presne taká, akú dostal klient.“ s tlačidlom **Vytvoriť novú verziu** (focus naň po odoslaní); karta Odoslanie klientovi a Kontrola pred odoslaním sú iba pri verzii, ktorá sa dá odoslať. Úprava klienta pri odoslanej verzii upozorní, že sa prejaví až v novej verzii |
| Nová zákazka | dva vstupy bez vysvetlenia („Nový rozpočet“ → sprievodca s AI, „Založiť zákazku“ → formulár) | jedno tlačidlo **Nová zákazka** so zdrojmi Prázdna · Zo vzoru · Z Excelu · S AI sprievodcom (veta, čo sprievodca spraví, a odkaz); navigácia „Nová zákazka“ (od 1 360 px „Nová“) a paleta Ctrl K otvoria ten istý formulár (`/zakazky?nova=1`); sprievodca má **Späť na novú zákazku** |
| Sprievodca s AI | Typ objektu, Rozsah a Štandard prázdne polia (návrhy iba v `datalist`, ktorý nevidno), ostatné polia bez ukážky | návrhy na klik pod poľom (Byt / Rodinný dom / Nebytový priestor; Kompletná / Čiastočná rekonštrukcia / Kúpeľňa / Iba zariadenie; Základný / Stredný / Vyšší), text sa dá prepísať; ukážkové zástupné texty v ostatných poliach. AI dostáva ďalej text |
| Otvorený konfigurátor | nová cena z cenníka až po obnovení stránky | cenník modulu sa obnoví pri návrate na kartu prehliadača (bez prekreslenia, hľadanie a vstup ostávajú) |
| Filter dodávateľov v konfigurátore | deaktivovaný dodávateľ s položkami bez označenia | „Názov (neaktívny)“ na konci zoznamu |
| Cenník – položka | formulár nemal pole Popis (voľný opis pre asistenta) | viacriadkové nepovinné **Popis** (import / export ho už mali) |
| Cenník – Stiahnuť vzor | export s nezmyselným filtrom (iba hlavička) | vlastná akcia: XLSX s vetou, hlavičkou formátu importu a dvoma ukážkovými riadkami – dá sa hneď naimportovať (0 chýb, 0 upozornení) |
| Konfigurátor pod 768 px | tlačidlo „Asistent a kontrola“ a pás súhrnu nad ním zaberali spolu ~160 px spodku obrazovky a prekrývali ovládanie položky | okrúhle tlačidlo 56 px („AI“ s počtom, názov pre čítačku) v jednom riadku s pásom (~90 px), v páse „Ponuka“ (celý názov pre čítačku); `scroll-padding-bottom` 128 / 112 / 96 px podľa šírky – Tab 80× pri 390 px: 0 zastávok pod pásom ani tlačidlom |

Merania dotiahnutia (build vetvy `k2-dotiahnutie`): typecheck a lint bez chýb; Vitest 113 súborov, 1 113 testov
(jednotkové + DB) – vrátane nového `lib/data/snimka-ponuky.db.test.ts` a vzoru importu; E2E dotknutých spec súborov
(cesta-ponuky, ponuka, prehlad-zakaziek, shell, sprava-ram, sprievodca, konfigurator-vyber, sprava-cennik, nastavenia,
sekcie, sprava-konfiguratory, sprava-nastavenie-konfiguratora, sprava-ciselniky, asistent, moduly) v desk-1440, lap-1024
aj mobil-390: 307 prešlo, 130 preskočených, 4 zlyhania chybou testu (nejednoznačný lokátor, cesta súboru bez prípony)
→ po oprave oba spec súbory znova: 41 prešlo, 16 preskočených, 0 zlyhaní. axe-core 4.14 nad zmenenými stavmi (nová
zákazka aj so sprievodcom, návrhy sprievodcu, konfigurátor s tlačidlom a pásom, odoslaná Ponuka aj s úpravou klienta,
nová položka cenníka, import) pri 1440 a 390 px vo svetlom aj tmavom režime: 0 porušení v 32 behoch.
Snímky pred / po: `podklady/k2-dotiahnutie/snimky/`
(`PRED-0N-…` → `PO-0N-…`, N = bod zadania).

### Ostáva – otvorené (Koncept 2)

- **Predvolené poznámky konfigurátorov** naplnené zo vzorovej zákazky (`db:napln-spravu`) obsahujú vety šité na
  vzorový byt (napr. Stavba – práca: „V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.“, „Nivelácia do
  hrúbky 3 mm.“; Podlaha, Batérie a sanita: termín „cca. 5 týždňov“, splátky „100 % po podpise ZoD“). Každá nová
  zákazka ich dostane. Treba ich prejsť v Správe → Konfigurátory → Predvolené texty (návod pre administrátora).

Natívne pole dátumu a výber súboru, rozsahy Kuchyňa a Podlahy a maľovanie v sprievodcovi a súhrn pod tlačidlom
asistenta pri prvom zobrazení sú **uzavreté v kole k3** (tabuľka „Opravené pri kontrole (k3)“ vyššie).

## Ako sa porovnávalo

- **Aplikácia:** zostavená verzia (`build` + `start`) na `127.0.0.1:3328`, testovacia DB so vzorovou zákazkou (`e2e/priprava`), prihlásený rozpočtár, AI mock.
- **Referencia:** prototyp vykreslený pôvodným runtime (`tools/dc-render`, `:3329`). Snímky prototypu sú **na pixel zhodné** s `docs/dizajn/screens-referencia/pokoj/` (Main, Stavba, Rozcestnik-tmavy, Rozcestnik-1024, Stavba-390, Zhrnutie – 0 rozdielnych pixelov), tmavý režim pri 1024 a 390 px je vyrobený tým istým postupom (`theme=dark`). Geometriu spodných kariet Stavby som v záverečnom kole meral priamo v prototype (DOM), nie zo snímky.
- **Nastavenie ako `snimky.mjs`:** okno šírky artboardu, DPR 1, `prefers-reduced-motion: reduce`, okno natiahnuté na prirodzenú výšku obsahu (pri prekrytí horný okraj + výška obsahu).
- **Po blokoch:** lišta, hero, „Zostáva doriešiť“, filtre, každá skupina dlaždíc a jej hlavička; v prekrytí tlačidlo „Rozcestník“, každý blok `[data-rise]` (hlavička modulu, lišta, výmery, každá sekcia, spodné karty), FAB, detail riadku, panel asistenta, paleta. Pixelovo (pixelmatch, prah 0,1) a okom (výrezy vedľa seba).
- **Záverečné kolo:** všetkých 32 snímok aplikácie (rozcestník 1440 / 1024 / 390 v oboch režimoch aj s paletou a focusom dlaždice, Stavba so všetkými stavmi, Zhrnutie, Výmery, Zákazky, Sprievodca) som porovnal s prototypom a výsledok blok po bloku s výsledkom predchádzajúceho kola. **Bez zmeny:** rozcestník (každý blok, rozmery stránok), Zhrnutie, Výmery, Zákazky, sprievodca bez plánu, náhľad Pre klienta, výsledok príkazu asistenta. **Zmenila sa** iba Stavba (spodné karty – R48, sekcia 03 – duchový riadok) a plán sprievodcu (upozornenia – R48); všetko je v tabuľkách nižšie.
- **Výsledok jedným riadkom:** všetky bloky, ktoré nezávisia od dát, sú **na pixel zhodné** (0,00 %; pri blokoch posunutých nadol najviac 0,03 % – iba bodky podkladu, ktorých mriežka sa posunula s blokom) pri 1440 / 1024 / 390 px vo svetlom aj tmavom režime: horná lišta, hero (suma, štítky, pás a legenda skupín, obrázok makety), hlavička konfigurátora so súčtami, lišta Stavby, zbalené sekcie, Termín, detail riadku (Nákup + prirážka), náhľad Pre klienta (okrem 3 čísel nižšie), paleta Ctrl K (prázdna aj s dopytom, aj 390 px tmavý), focus dlaždice. Každý zostávajúci rozdiel je nižšie.
- **Rozmery stránok (prototyp → aplikácia):** rozcestník 1440: 3 252 → 3 381 px, 1024: 3 696 → 3 909 px, 390: 5 204 → 5 485 px; Stavba 1440: 3 524 → 3 346 px, 1024: 3 660 → 3 370 px, 390: 7 510 → 7 054 px bez duchového riadku (rovnaké v tmavom režime; keď duchový riadok v sekcii 03 stihne prísť, o 88 / 140 / 224 px viac); sprievodca s plánom 1440: 1 510 → 2 247 px. Príčiny sú v tabuľke (karta „Zostáva doriešiť“, pätička, duchové riadky, nové prvky R48).

## Opravené pri kontrole

| Obrazovka | Šírka | Režim | Rozdiel | Oprava |
|---|---|---|---|---|
| Konfigurátory 4, 14 – hlavička modulu (`moduly-jadro`) | 390 | oba | názov „Elektrospotrebiče“ (jedno slovo, 28 px) pretiekol z karty hlavičky o 14 px (vodorovný posun prekrytia); „Elektroinštalácia“ sa zmestila tesne | `wrap-break-word` na nadpise – slovo, ktoré sa nezmestí na riadok, sa zalomí; kratšie názvy (aj Stavba) bez zmeny |
| Konfigurátory 2 – 18 – nadpisy (`moduly-jadro`) | všetky | oba | bez pásu „Výmery bytu“ (R50) nasledovali hlavičky sekcií (h3) hneď za názvom modulu (h1) – axe `heading-order` v 17 moduloch × 2 stavy (Stavba pás má, preto ju to nepostihlo) | pred zoznamom sekcií nadpis `h2` „Položky“ iba pre čítačky (`sr-only`) – vo všetkých moduloch vrátane Stavby; vzhľad bez zmeny |
| Dvere – sekcie (`moduly-jadro`) | všetky | oba | dve sekcie „Interiérové dvere“ = dva regióny s rovnakým prístupným názvom – čítačka ich v zozname orientačných bodov nerozlíši (zásada axe `landmark-unique`; opravené skôr, než som axe nad modulmi pustil) | prístupný názov s poradovým číslom z hlavičky sekcie („03 Interiérové dvere“, „04 Interiérové dvere“); viditeľný text bez zmeny, jedinečné názvy (Stavba) bez zmeny |
| Stavba – panel asistenta | všetky | oba | `<aside role="dialog">` (Main:750): rola `dialog` na `<aside>` nie je povolená (axe `aria-allowed-role`) | `<section role="dialog">` – vzhľad bez zmeny, `<header>` panela ostáva mimo landmarku „banner“ |
| Konfigurátory 1 – 18, Zhrnutie – hlavička modulu | všetky | oba | `<header>` mimo sekčného obsahu = druhý „banner“ vnorený v prekrytí (axe `landmark-banner-is-top-level`) | `<header role="none">` |
| Sprievodca (Termín), Stavba – Termín „Dátumy“ | všetky | oba | tlačidlo kalendára v poli dátumu dostane focus Tabom bez akéhokoľvek obrysu (pole má vtedy iba `:focus-within`; rovnako v prototype) – WCAG 2.4.7 | `input[type=date]:focus-within` má rovnaký obrys ako `:focus-visible` |
| Nastavenia (karta Rozpočty) | 1024 (všade, kde sú karty v 2 stĺpcoch) | oba | polia „Sadzba DPH“ a „Minimálna prirážka“ sa pri Tabe posunuli celé pod lepiacu lištu (top 4 px) – WCAG 2.4.11 | `scroll-padding-top` 72 px (pod 768 px 124 px) na koreni |
| Používatelia | všetky | oba | odkaz „Nastavenia“ v texte „Nastavenia · iba administrátor“ mal farbu textu a bol bez podčiarknutia (WCAG 1.4.1) | podčiarknutý |
| Rozcestník – dlaždice (19), Zhrnutie – riadky tabuľky (18) | všetky | oba | axe `label-content-name-mismatch` (WCAG 2.5.3, úroveň A): `aria-label` z dizajnu („1 Stavba – práca, predaj 8 893,58 € bez DPH, 4 bez ceny, podiel 13,4 %“) neobsahoval viditeľný text | R44: `aria-label` vynechaný, prístupný názov = viditeľný text v jeho poradí. Dlaždica: „01 13,4 % zákazky Stavba – práca 8 893,58 € 4 bez ceny“; dlaždica Zhrnutie: „Súhrn zákazky Zhrnutie Spolu bez DPH 66 131,21 € s DPH 81 341,39 € · zisk 10 659,20 €“; riadok Zhrnutia pri 1440 px „1 Stavba – práca 7 411,32 € 8 893,58 € 1 482,26 € 20,0 % 13,4 %“, pri 1024 px „1 Stavba – práca 8 893,58 € 1 482,26 € 13,4 %“, pri 390 px „Stavba – práca 8 893,58 € 13,4 %“ (skryté stĺpce sa nečítajú). Overené v strome prístupnosti Chromia (CDP) aj v E2E; vzhľad bez zmeny (snímky blok po bloku rovnaké ako pred opravou) |
| Konfigurátory, Zhrnutie – prekrytie | všetky (axe hlásil iba pri 390) | oba | pri otvorenom prekrytí strom prístupnosti nemal **žiadny** landmark `main` (rozcestník pod prekrytím je `inert`, prekrytie malo rolu `region`) – pri každej šírke. Axe (`landmark-one-main`, best-practice) to hlásil iba pri 390 px: pri 1440 a 1024 px považoval prekrytie za modálne okno (heuristika `isModalOpen` hľadá prvok vo všetkých 5 bodoch na 12,5 % a 87,5 % okna; pri 390 × 900 leží horný bod na 112 px ešte v lište, prekrytie začína na 116 px) | prekrytie má rolu `main` (s názvom modulu), klon prekrytia počas zbalenia je `aria-hidden` a už bez roly. Počet `main` v strome prístupnosti (CDP) aj v DOM v **každom snímku** otvárania (klik, Enter), zatvárania (tlačidlo „Rozcestník“, Esc, Späť v prehliadači) a prepnutia modulu riadkom Zhrnutia: 1 pri 1440 × 900 aj 390 × 844. Vzhľad bez zmeny |
| Stavba – Platobné podmienky | 1024, 390 | oba | text udalosti 2. splátky „po ukončení prác a podpise preberacieho protokolu“ bol v jednoriadkovom poli (R48) orezaný („… preberacieho proto“), prototyp ho zalomí na 2 riadky | pole udalosti je viacriadkové – `PoleTextu` ako v Poznámkach v režime „odstavec“: rovnaké písmo, riadkovanie, farba a šírka ako text v dizajne (Main:615), výška rastie s textom (`field-sizing: content`, bez jeho podpory výpočet zo `scrollHeight`), Enter potvrdí a nový riadok nevloží, Esc vráti, kľúč `pu:<index>` a Späť bez zmeny; iba na čítanie ostáva text. Text oboch udalostí: **0 rozdielnych pixelov** oproti prototypu pri 1440 / 1024 / 390 v oboch režimoch, poloha a výška riadkov splátok sú rovnaké ako v prototype |
| Stavba – Poznámky, udalosť splátky | všetky | oba | po Esc v poli s rozpísaným textom skočil ďalší Tab na začiatok stránky („Preskočiť na obsah“): React pri kontrolovanom `<textarea>` prepisuje aj jeho text v DOM a Chromium tým stratí miesto, od ktorého Tab pokračuje | po vrátení textu sa miesto obnoví (focus + blur v `PoleTextu`); Tab po Esc ide na ďalší prvok (overené pri poznámke aj udalosti) |
| Konfigurátory 1 – 18 – detail riadku (`moduly-zaver`) | všetky | oba | Esc s focusom v detaile (pole údaja, výber väzby alebo sekcie, „Odstrániť položku“) zavrel detail a focus ostal na `<body>` – po fáze 2 má detail až 17 zastávok Tabom (Batérie a sanita) | ak bol focus v detaile, Esc ho vráti na ⋯ „Detail položky …“ toho riadku (E2E `e2e/suhra.spec.ts`, prechod klávesnicou pri 1440 a 390 px); vzhľad bez zmeny |
| Konfigurátory 1 – 18, Zhrnutie – prekrytie (`moduly-zaver`) | všetky (najviac 390) | oba | prvok, ktorý dostal focus Tabom na spodku okna, ostal čiastočne pod plávajúcim tlačidlom „Asistent a kontrola“ (pri 390 px polia detailu, „Presunúť do sekcie“, „Odstrániť položku“, bunky Prirážka %; pri 1440 px rohy polí detailu) – WCAG 2.4.11 / 2.4.12 | `scroll-padding-bottom` 96 px na posuvnej ploche prekrytia (FAB 56 px + 20 px od spodku + 20 px); prechod klávesnicou potom: 0 zastávok pod FAB pri 1440 aj 390 px. Vzhľad bez zmeny |
| Konfigurátory 1 – 18 – oznámenia sekcií (`moduly-zaver`) | všetky | oba | sekcie mali vlastný skrytý `p[role=status]` so stavom v Reacte: rovnaké oznámenie dvakrát za sebou (dvakrát „Pridať sekciu“ → „Pridaná sekcia „Nová sekcia“.“) sa v DOM nezmenilo a čítačka ho druhýkrát neoznámila; po prvom odstránení alebo presune položky mal konfigurátor dva skryté živé riadky | jeden živý riadok pre sekcie aj položky (`oznamCitacke`, text sa vždy vymení); E2E počíta oznámenia (2 × pridanie, odstránenie sekcie, odstránenie položky = 4, jeden riadok) |
| Konfigurátory 1 – 18 – „Presunúť do sekcie“ (`moduly-zaver`) | všetky | oba | vybraná cieľová sekcia, ktorú medzitým odstránilo ⋯ sekcie alebo Späť, ostala v stave: výber bez textu, „Presunúť“ aktívne, ale bez účinku | výber sa vráti na „Vyberte sekciu“ a „Presunúť“ je neaktívne (E2E) |
| Konfigurátory 10, 12 – 16 – farba textu skupiny Interiér (`moduly-asistent`, R55) | všetky | svetlý | token `--color-interier-ink` #0B7F5A zo `rozpocet.css` mal na sivej ploche `card-2` kontrast 4,39 : 1 a na `--color-interier-soft` 4,43 : 1 (limit 4,5 : 1) – „Pridať položku“, „Pridať sekciu“, „Pridať poznámku“, „Pridať splátku“, „Ukázať riadok“, „vrátiť väzbu“, „započítať do súčtu“, čipy výmer a naviazané množstvo | vedomá odchýlka od `rozpocet.css`: #0B7D59 (4,50 / 4,55 / 4,75 / 5,13 : 1 na `card-2` / `--g-soft` / `bg` / `card`) v celej aplikácii (`app/globals.css`, štítok skupiny v `lib/moduly.ts`) aj v PDF; výnimku stráži `app/globals.test.ts`. axe aj vlastný prepočet kontrastu po zlúčení: 0 textov pod limitom (merania nižšie) |
| PDF ponuky – moduly skupiny Interiér (`moduly-zaver`) | – | – | bodka a nadtitulok modulu mali v PDF ešte #0B7F5A z prototypu, aplikácia už #0B7D59 (R55) | `FARBY_SKUPIN` v šablóne = tokeny svetlého režimu `app/globals.css` (stráži test šablóny) |

Vizuálnu chybu typu (a) – iné triedy, rozostupy, texty alebo poradie prvkov oproti `Main.dc.html` – som nenašiel.

## Ostáva – zámerné (rozhodnuté v ANALYZA alebo dané dátami)

| Obrazovka | Šírka | Režim | Rozdiel | Dôvod |
|---|---|---|---|---|
| Rozcestník – „Zostáva doriešiť“ | všetky | oba | 7 modulov (1, 2, 4, 9, 10, 13, 17) namiesto 4, „11 z 18“ namiesto „14 z 18“, kruh 11/18; karta vyššia o 52 px (1440), 136 px (1024), 204 px (390) a všetko pod ňou je o toľko nižšie | R8 – počty počíta engine z dát · **prekonané Konceptom 2** (KONCEPT-2 §7.1 – rozcestník bez súm, stavov s cenou a „Zostáva doriešiť“) |
| Rozcestník – „Zostáva doriešiť“ | všetky | oba | texty „46 položiek bez ceny“, „6 položiek bez ceny“ namiesto „20 bez ceny“, „3 bez ceny“ | R8 – prototyp má plný tvar „N položky bez ceny“ iba pri vypočítanom module 1 (Main:1504), aplikácia počíta všetky moduly · **prekonané Konceptom 2** (KONCEPT-2 §7.1 – rozcestník bez súm, stavov s cenou a „Zostáva doriešiť“) |
| Rozcestník – filtre | všetky | oba | Rozpracované 7, S upozornením 7, Hotové 11 (prototyp 4 / 4 / 14) | R8 · **prekonané Konceptom 2** (KONCEPT-2 §7.1 – rozcestník bez súm, stavov s cenou a „Zostáva doriešiť“) |
| Rozcestník – dlaždice 2, 4, 9, 10, 13 | všetky | oba | odznaky „46 bez ceny“, „1 bez ceny“, „2 bez ceny“, „2 bez ceny“, „6 bez ceny“ namiesto „20 bez ceny“, „Hotové“, „Hotové“, „Hotové“, „3 bez ceny“ | R8 · **prekonané Konceptom 2** (KONCEPT-2 §7.1 – rozcestník bez súm, stavov s cenou a „Zostáva doriešiť“) |
| Rozcestník – nástup | 1440 × 900 | – | prvá skupina dlaždíc sa vysunie až poistkou po 1,2 s (v prototype hneď) | dôsledok R8: skupina začína na 888 px, teda pod hranicou výrezu − 40 px (860 px); pravidlo Main:1264–1272 je rovnaké · **prekonané Konceptom 2** (KONCEPT-2 §7.1 – rozcestník bez súm, stavov s cenou a „Zostáva doriešiť“) |
| Všetky obrazovky – pätička | všetky | oba | „Prihlásený: … · Môj účet · (Nastavenia) · Odhlásiť sa“ pod obsahom (+77 px) | R20 (účet a odhlásenie dizajn nemá) |
| Stavba – r25 „Penetrovanie stien murárske práce“ | všetky | oba | naviazané na Plochu stien – bez „ručne prepísané“ a „vrátiť väzbu ↔ Plocha stien“ (riadok o 16 px nižší); čip Plocha stien „5 položiek“ namiesto „4 položky · 1 prepísaná“ (čip užší) | R1, R2 – vzorová zákazka = Excel |
| Stavba – r42 „Doprava odvoz odpadu“ | všetky | oba | bez štítku „pevná predajná cena“, predaj / MJ vypočítaný (tenký obrys), detail v režime „Nákup + prirážka“ s „Prirážka (zdedená z modulu)“ | R1 |
| Stavba – duchové riadky AI | všetky | oba | pri načítaní 0 duchových riadkov, krátko po otvorení (hľadanie cien bez AI v katalógu a histórii, `/api/ai/navrhy-cien`) 1: „Osadenie interiérových dverí“ s cenou z katalógu v sekcii 03 (prototyp 3: r28 s 35,00 €/ks, r40 a r41 so zástupnými textami); sekcia 02 nižšia o 48 px, 03 o 98 px (1440). Snímka predchádzajúceho kola vznikla skôr, než návrh prišiel (sekcia 03 o 186 px nižšia) | PROMPT 3.11 a 6 – návrh ceny iba so zdrojom (katalóg, história, AI) |
| Stavba – sekcie | všetky | oba | riadok „+ Pridať položku“ na konci každej otvorenej sekcie | R23 |
| Stavba – Poznámky | všetky | oba | krížik „Odstrániť poznámku N“ (44 × 44 px) vedľa každej poznámky – pole je o 48 px užšie (1440: 389 → 341 px, 1024: 275 → 227 px, 390: 318 → 270 px), riadky na rovnakom mieste a s rovnakou výškou (60 px); pod nimi „Pridať poznámku“ (+52 px = 8 + 44). Nadpis karty a ľavý okraj poznámok: 0 rozdielnych pixelov (pri 1440 svetlom 3 px – bodky podkladu v zaoblenom rohu) | R48 |
| Stavba – Platobné podmienky | všetky | oba | krížik „Odstrániť N. splátku“ za sumou – suma o 44 px vľavo (1440: 322 → 278 px od okraja karty); udalosť je viacriadkové pole na mieste textu z dizajnu (rovnaká poloha a výška: 24 px, pri 1024 a 390 px 2. udalosť 48 px); pod časovou osou „Pridať splátku“ (+56 px = 12 + 44). Karta 1440: 244 → 300 px, 1024: 268 → 324 px, 390: 268 → 324 px (všade +56). Text oboch udalostí, ľavá časť oboch splátok (bodka, čiara, podiel, %) a časová os: 0 rozdielnych pixelov; nadpis 0 px okrem bodiek podkladu v zaoblených rohoch (pri 1440 svetlom 9 px, 1024 svetlom 4 px, 1440 tmavom 1 px) | R48 |
| Stavba – spodný riadok kariet | 1440, 1024 | oba | Poznámky a Termín sú v spoločnom riadku mriežky natiahnuté na výšku Platobných podmienok (300 px pri 1440, 324 px pri 1024); obsah Termínu je na pixel zhodný (0 px pri 390 a v tmavom režime, 4 px v rohu pri 1440 a 1024 svetlom). Pri 390 px: Poznámky 208 → 260 px, Termín 168 px bez zmeny, Platobné podmienky 268 → 324 px – karty pod sebou spolu o 108 px vyššie | R48 |
| Stavba, Zhrnutie, moduly – prekrytie | 390 (< 768) | oba | prekrytie začína na 116 px namiesto 64 px (tlačidlo „Rozcestník“ na 132 px, panel asistenta na 116 px) | R43 |
| Stavba – Platobné podmienky | všetky | oba | 5 469,55 € + 5 469,56 € (prototyp 5 469,56 € + 5 469,55 €) | R3 |
| Stavba – Pre klienta | všetky | oba | „DPH 23 %“ 2 045,53 € (prototyp 2 045,52 €), splátky ako vyššie | R4, R3 |
| Stavba – Pre klienta | všetky | oba | riadok „Penetrovanie maliarske, steny“ 130,81 € (prototyp 130,80 €; 72,80 × 1,79676 = 130,804) – sumy riadkov sa rozpočítavajú na centy tak, aby dali súčet sekcie z enginu (`lib/klient/zaokruhlenie.ts`, metóda najväčších zvyškov) | R47 – čaká na potvrdenie zadávateľa |
| Stavba – asistent, výsledok príkazu | 1440 | svetlý | „prirážka 20,0 % → 21,44 %“ (prototyp 21,48 %), odôvodnenie „Všetky nacenené položky dedia prirážku modulu.“ (prototyp „2 položky s vlastnou cenou sa nemenia.“) | R1 (žiadna položka s vlastnou cenou) |
| Stavba – asistent, výsledok príkazu | 1440 | svetlý | navyše riadok „rozdiel +106,42 €“ | PROMPT 6 – návrh sa ukazuje ako stará → nová hodnota a rozdiel v € |
| Stavba – asistent, návrhy cien | všetky | oba | zdroj zo skutočných dát („44,70 €/ks – posledná cena z katalógu (import z Excelu – …, hárok Stavba, riadok 37, …)“); bez zdroja „— €/ks – cena sa nenavrhla – v katalógu ani v histórii zákaziek nie je podklad“ namiesto „[CENA] €/ks – [ODÔVODNENIE A ZDROJ NÁVRHU]“ | PROMPT 3.11 a 6 (AI návrhy nie sú zástupné texty; bez zdroja cena nie je) |
| Zhrnutie – riadok 9 | 1440 | svetlý | pod názvom „6 položiek mimo súčtu“ | E1 |
| Zhrnutie – pod súčtami | 1440 | svetlý | „Sadzba DPH 23 %“, „Prenesenie daňovej povinnosti“, „Ponuka PDF“, „Rozpočet XLSX“ (+72 px) | R21 (prepínač v Zhrnutí), R22 a PROMPT bod 7 (PDF, XLSX) |
| Výmery zákazky | 1440 | svetlý | tlačidlo ⋯ na každej karte (úprava výrazu, odstránenie výmery) a „+ Pridať výmeru“ pod kartami | R45 |
| Zákazky | 1440 | svetlý | tlačidlo „Založiť zákazku“; pätička karty „otvorená · zmenené …“, „Verzie (1)“, „Upraviť“, „Archivovať“; odznak „11 z 18 bez upozornení“, stĺpce súm posunuté o ~3 px (iná šírka stĺpca `auto` s odznakom) | R20, PROMPT 5 (viac zákaziek, verzie); R8 |
| Sprievodca | 1440 | svetlý | pole „Poznámka“ a veta „Poznámka a PDF výkres sa posielajú AI asistentovi – neuvádzajte meno, adresu ani kontakty klienta.“ | R35; PROMPT 6 (modelu sa neposielajú údaje klienta) |
| Sprievodca – AI plán | 1440 | svetlý | skutočné hodnoty namiesto „[ODHAD]“, „[ODHAD SUMY]“, „[OTÁZKA…]“; dôvod pri každom konfigurátore; vysvetlenie pri výmerach a odhade; štítok „odhad s DPH je nad rozpočtom“; niektoré konfigurátory nezaškrtnuté (podľa plánu) | PROMPT 6 (plán s dôvodmi, odhad výmer a sumy s rozptylom počíta engine, otázky na obhliadku) |
| Sprievodca – AI plán | 1440 | svetlý | časť „Poradie krokov“ a pole „Názov zákazky“ | R46 |
| Sprievodca – AI plán | 1440 (merané aj 1024, 390) | svetlý | nad plánom 2 tiché riadky upozornení („Vstavaný nábytok je odhadnutý podľa jedného bytu zo vzoru …“, „Priečky (búranie a murovanie) sú úmerné ploche vzoru …“), výška riadku 36 / 56 / 76 px pri 1440 / 1024 / 390 – obsah plánu pod nimi je nižšie o 104 / 144 / 184 px | R48 |
| Konfigurátory 1 – 18 – riadok položky (fáza 2) | všetky | oba | pod názvom položky s ďalšími údajmi tichý riadok krátkych polí („Miestnosť 1.03, 1.04 · Výrobca EGGER · Rozmer (mm) 1292x193x10 · Kód produktu EHL085“, popis poľa `text-ink-3`) a materiál / popis na vlastnom riadku orezaný na 2 riadky; riadok je vyšší o 22 px za riadok krátkych údajov a o 22 – 42 px za popis (`mt-0.5`, `leading-5`). Stĺpce mriežky bez zmeny; riadok bez údajov bez zmeny (Stavba vzoru: 0 z 51 riadkov) | R54 (písmo a farby ako veta o väzbe v detaile) |
| Konfigurátory 1 – 18 – detail riadku (fáza 2) | všetky | oba | za Výkresom a Dodávateľom polia ďalších údajov hárku modulu (štýl polí detailu), materiál / popis ako viacriadkové pole cez celú šírku (Enter = nový riadok, výška podľa textu do 288 px – bez režimu „odstavec“ z R48); v Stavbe, Zdravotechnike a Elektroinštalácii navyše pole „Popis“ (hárok má stĺpec „výkres / popis“) | R54 |
| Konfigurátory 1 – 18 – detail riadku (fáza 2) | všetky | oba | výber „Väzba na výmeru“ (natívny `select` v tvare polí detailu: „Bez väzby“ + výmery zákazky „Názov · 72,80 m²“); zákazka bez výmer: veta „Zákazka zatiaľ nemá žiadne výmery. Pridáte ich na stránke Výmery zákazky.“ s odkazom; pri nesúlade MJ tichý riadok „MJ nesedí: položka „bal“, výmera „m²“.“ (`warn-soft`, R28); veta o väzbe podľa dizajnu ostáva | R53 |
| Konfigurátory 1 – 18 – detail riadku (fáza 2) | všetky | oba | pod deliacou čiarou riadok akcií vľavo (vpravo dole je FAB asistenta): „Presunúť do sekcie“ (výber + tlačidlo „Presunúť“, iba pri viac sekciách) a „Odstrániť položku“ (tvar „Odstrániť výmeru“: `Button plain sm` + krížik); pod 768 px výber cez celú šírku a odstránenie pod ním. | R58 |
| Konfigurátory 1 – 18 – detail riadku, Len na čítanie | všetky | oba | čitateľ (aj odoslaná verzia) má v detaile polia údajov `readOnly` a vetu o väzbe, bez výberu väzby a riadku akcií | R53, R58 |
| Konfigurátory 1 – 18 – sekcie (fáza 2) | všetky | oba | „Pridať sekciu“ (riadok ako „Pridať položku“) pod sekciami; v prázdnom module tichá veta „Modul zatiaľ nemá žiadne sekcie. Pridajte sekciu a v nej položky.“ a „Pridať sekciu“ (čitateľ iba prvú vetu) | R57 |
| Konfigurátory 1 – 18 – sekcie (fáza 2) | všetky | oba | v tele otvorenej sekcie tlačidlo ⋯ (ghost 44 × 44, v stĺpci ⋯ riadkov) s ponukou „Premenovať sekciu“ / „Odstrániť sekciu“ (panel ako úprava výmery, ovládanie ako menu); riadok „Pridať položku“ je preto o 60 px užší. Pole „Názov sekcie“ (štýl polí detailu) s hláškou pri prázdnom názve; potvrdenie odstránenia neprázdnej sekcie (modálne `Potvrdenie` s pascou focusu – kolo k3) | R57 |
| Konfigurátory 1 – 18 – sekcie (fáza 2) | všetky | oba | prázdna sekcia nemá hlavičku stĺpcov; dlhý názov sekcie sa v hlavičke zalomí (`min-w-0 wrap-break-word`), bežné názvy bez zmeny | R57 |
| Konfigurátory 1 – 18 – oznámenia (fáza 2) | všetky | oba | vizuálne skrytý `p[role=status]` na konci konfigurátora: „Položka „…“ je odstránená.“, „… je presunutá do sekcie „07 Doplnky“.“, „Pridaná sekcia „Nová sekcia“.“, „Sekcia je premenovaná na „…“.“, „Sekcia „…“ je odstránená aj s 6 položkami. Späť ju vráti.“ | R57, R58 (prístupnosť, vzhľad bez zmeny) |
| Náhľad Pre klienta (fáza 2) | všetky | oba | pod názvom položky ďalšie údaje: krátke („popis hodnota“ oddelené „ · “, popis poľa `text-ink-3`), potom celý materiál / popis s riadkami (`whitespace-pre-line`), potom poznámka; dlhý kód bez medzier sa zalomí (`wrap-anywhere`). Dodávateľ, interná poznámka, nákup ani interné kľúče nie. Výkres v náhľade nie je (dizajn Main:625–660 ho nemá) | R54, R40 |
| PDF ponuky (fáza 2) | – | – | pod názvom položky tie isté údaje ako v náhľade a „Výkres X · poznámka“; riadok s odhadom ≥ 30 riadkov textu sa smie deliť medzi strany (inak sa riadky nedelia; vo vzore sa nedelí žiadny). Počty strán vzoru pred → po: Okná 1 → 1, Svietidlá 1 → 2, Batérie a sanita 2 → 3, Dvere 2 → 2, Vstavaný nábytok 2 → 3, Stavba 4 → 4, celá ponuka 31 → 35. Výrobca býva v Exceli rovnaký ako dodávateľ (INCON, Rendl, LED Eco) – klient ho vidí ako výrobcu | R54 |
| Moduly 10, 12 – 16 (Interiér), PDF | všetky | svetlý | farba textu skupiny `--color-interier-ink` #0B7D59 namiesto #0B7F5A z `rozpocet.css` – v aplikácii aj v PDF (bodka a nadtitulok modulu) | R55 (WCAG 2.2 AA: 4,50 : 1 na `card-2`, 4,55 : 1 na `--g-soft`) |
| Asistent – ukážkový príkaz mimo Stavby | všetky | oba | placeholder a prázdne pole: okrúhla suma blízko predaja modulu, ak ju engine dosiahne prirážkou modulu najviac 100 % (Svietidlá „zaokrúhli predaj na 1 000 €“), inak „zvýš prirážku na N %“ (Okná 5 %, Batérie a sanita 25 %, Dvere 30 %, Klimatizácie 15 %), bez zdedenej prirážky „pridaj položku Doprava“ (Podlaha, Čalúnenie); Stavba podľa dizajnu | R56 |
| Konfigurátory 1 – 18 – pohľad Konfigurátor (Koncept 2) | všetky | oba | prepínač v lište má tri voľby „Konfigurátor · Tabuľka · Pre klienta“ (dizajn „Interné · Pre klienta“, Main:418) a predvolený je Konfigurátor – výber z cenníka (kroky = sekcie, karty položiek, stepper, súhrn); mriežka podľa dizajnu je pohľad Tabuľka. Pohľad je v adrese (`?pohlad=`). Artboard nemá – poskladaný z kariet, čipov, tlačidiel, `Segmented` a farieb skupiny | docs/KONCEPT-2.md §3 (zadávateľ mriežku ako predvolený pohľad odmietol) |
| Konfigurátory 1 – 18 – lišta modulu v pohľade Konfigurátor | od 1 280 | oba | prirážka modulu (posuvník a pole) je v súhrne vpravo a prepínač pohľadu so Späť je v riadku s tlačidlom „Rozcestník“ (lišta pod hlavičkou odpadne) – pri 1440 × 900 je bez posunu vidno všetky kroky a dve celé karty cenníka; ceny za MJ v kartách na 2 desatinné miesta (presné v Podrobnostiach a v Tabuľke) | KONCEPT-2 §3.1, rozhodnutie koordinátora (prvá obrazovka modulu); pod 1 280 px a v Tabuľke ostáva lišta pod hlavičkou |

## Ostáva – otvorené (na rozhodnutie)

- ~~Potvrdenia sú nemodálne `alertdialog` bez pasce focusu~~ – **rozhodnuté (k3):** všetky potvrdenia sú modálny
  `alertdialog` (`components/ui/Potvrdenie.tsx`) – `aria-modal`, názov a popis, pasca focusu, Esc = Zrušiť, návrat
  focusu na prvok, ktorý ho otvoril; vzhľad bez zmeny. Od kola k3 aj potvrdenia Správy zostáv.
- **Výrobca = dodávateľ v dátach Excelu** (Okná INCON, Svietidlá Rendl, LED Eco): podľa R54 klient vidí výrobcu, takže vidí aj meno, ktoré je v hárku zároveň dodávateľom. Aplikácia to nerozlišuje (návod pre rozpočtára na to upozorňuje); ak to zadávateľ nechce, treba vyčistiť dáta alebo zmeniť R54.
- **Sekcia bez názvu v uloženej zákazke:** operácie `sekcia.pridaj` / `sekcia.uprav` prázdny názov neprijmú, celý rozpočet ho pripúšťa (stĺpec v DB má predvolený prázdny reťazec). Žiadna cesta v aplikácii takú sekciu nevytvorí (import, sprievodca, AI ani ručná správa – vzor overený testom), no keby v DB predsa bola, jej odstránenie by prešlo, ale Späť (inverzné `sekcia.pridaj` s prázdnym názvom) by schéma odmietla. Na rozhodnutie, či to riešiť (napr. migráciou názvov), keď sa také dáta objavia.
- **R47** (rozpočítanie súm riadkov na centy) – čaká na potvrdenie zadávateľa (tabuľka „Ostáva – zámerné“).

Kontrast farby skupiny Interiér (predtým otvorený) je vyriešený rozhodnutím R55 (tabuľka „Opravené“), orezaný text udalosti splátky tiež.

## Animácie a 3D (namerané, nie odhadnuté)

Merané v predchádzajúcom kole (build bb675a4); zmeny záverečného kola (rola prekrytia, `aria-label` dlaždíc a riadkov) animácie nemenia a znova som ich nemeral – okrem počtu landmarkov `main` počas prechodov (vyššie).

Meranie: `requestAnimationFrame` vzorkoval štýly prvkov počas akcie v prototype aj v aplikácii, 1440 × 900. S 3D (SwiftShader – softvérové WebGL na CPU) sú snímky v oboch také pomalé (3 snímky na prechod), že trvania sa nedajú porovnať; preto sú časy nižšie z behu bez WebGL (maketa ako obrázok) a 3D zvlášť.

| Čo | Pravidlo (dizajn §6.1) | Prototyp | Aplikácia |
|---|---|---|---|
| Nábeh sumy | 1 100 ms `outExpo` | 1 065 ms | 1 106 ms |
| Nástup hero (4 bloky) | 420 ms, stagger 70 | 365 ms | 406 ms |
| Pás skupín | 520 ms, od 380 ms | 500 ms, od 349 ms | 500 ms, od 389 ms |
| Kruh „bez upozornení“ | 900 ms od 300 ms | áno | áno (od 305 ms) |
| Vysunutie skupiny, dopad ikon, vznášanie | §6.1 | áno | áno (prvá skupina pri 1440 × 900 poistkou po 1,2 s – vyššie) |
| Naklopenie dlaždice (hover) | animatable 140 ms | naklopenie 196 ms, plocha 213 ms, ikona 658 ms | 198 / 212 / 649 ms |
| Návrat dlaždice (odchod kurzora) | pružina 480 ms | 512 ms, ikona 1 198 ms | 516 ms, 1 199 ms |
| Dlaždica → konfigurátor (`clip-path`, letiaca ikona) | 430 ms `inOutCubic` | 418 ms | 415 ms |
| Konfigurátor → dlaždica (Esc) | 400 ms | 368 ms (2 merania), focus na dlaždicu | 329 a 345 ms od prvej po poslednú zmenu `clip-path` (animuje klon prekrytia, v kóde 400 ms), focus na dlaždicu |
| Pretočenie súčtu + zasvietenie | 280 / 300 ms | 257 / 273 ms | 250 / 267 ms |
| Rozbalenie sekcie | 220 ms | 211 ms | 208 ms |
| Rozbalenie detailu | 220 ms | 767 ms do poslednej zmeny (meria aj posun riadku) | 734 ms, rovnaký priebeh |
| Panel asistenta | 240 ms, x 36 → 0 | 228 ms | 229 ms |
| `prefers-reduced-motion` | nič nebeží | nič | nič – všetky zmeny v jednom snímku, žiadne `clip-path`, letiaca ikona ani pretáčanie; 3D sa nespustí (obrázok) |
| 3D maketa | prelínanie 300 ms; štítok + natočenie kamery pri hoveri | plátno sa ukáže, hover dlaždice 7 = štítok „Povrchy, okná a dvere“ a natočenie | to isté (snímka vedľa seba bez rozdielu v natočení a štítku); pod 768 px sa plátno nevytvorí |

## Merania (finálny build b03e065, Platobné podmienky na builde 35d53df)

- **Lighthouse 13.6, desktop, prihlásený rozpočtár** (cookie relácie z `e2e/.auth`): rozcestník výkon **99 / 98 / 99** (medián 99), prístupnosť **100 / 100 / 100**, best practices 100 (LCP 0,9 – 1,1 s, TBT 10 – 20 ms, CLS 0); informatívne Stavba 98 / 100, Zhrnutie 99 / 100. Ciele zadania (prístupnosť ≥ 95, výkon ≥ 80) sú splnené. Počas merania na serveri nebežalo nič moje okrem aplikácie; server bol zaťažený inými procesmi (load average 7,6 – 9,7). 3D model sa v žiadnom behu nenačítal (načíta sa až pri nečinnosti prehliadača a s WebGL 2) – skóre platí pre maketu ako obrázok.
- **axe-core 4.11** (WCAG 2.0 – 2.2 A/AA + best-practice), 27 stavov × svetlý/tmavý režim pri **1440, 1024 aj 390 px**: **0 porušení** (162 behov). Stavy: prihlásenie, rozcestník (aj paleta), Stavba (základ, detail riadku, panel asistenta, výsledok príkazu, Pre klienta), Zdravotechnika, Zhrnutie, Výmery (aj úprava), Zákazky, Sprievodca (aj plán s 2 riadkami upozornení), Môj účet, Nastavenia, Používatelia, rola Len na čítanie (rozcestník, Stavba, **upozornenie pri príkaze asistenta** „Máte prístup len na čítanie – AI návrhy nemôžete vytvárať.“, **sprievodca**) a nové UI Stavby: **„Pridať poznámku“** (nová prázdna poznámka), **„Pridať splátku“** (3. splátka s prázdnym poľom udalosti), **krížik** „Odstrániť 2. splátku“ (chyba súčtu 50 % `role="alert"`) a „Odstrániť poznámku 1“, **pole udalosti splátky** pri úprave (prázdne, s placeholderom). Zmeny dát sa po každom stave vrátili tlačidlom Späť (overené súčtami). Ako nejasné axe vracia iba `color-contrast` (text na bodkovanom podklade) – pozri ďalší bod.
- **Kontrast** textu, ktorý axe pri bodkovanom podklade nevie určiť, som prepočítal zvlášť (pozadie = farba karty/podkladu, farba textu s priehľadnosťou predkov, aj placeholdery): 26 stavov × 2 režimy pri 1440 a 390 px – **0 textov pod 4,5 : 1** (3 : 1 pri veľkom texte). Pod limitom sú iba neaktívne tlačidlá (`disabled`, WCAG výnimka): „Späť“, „Ctrl Z“, „Prijať“, „Spustiť“, „Odstrániť výmeru“, „Odhlásiť ostatné zariadenia“.
- **Iba klávesnica 390 × 844** (admin, celý tok ako v predchádzajúcom kole pri 1440 a 1024): prihlásenie → rozcestník (44 zastávok, číslice 1 a 1 + 3, šípky, Enter, Esc vráti focus na dlaždicu) → Stavba (114 zastávok, posuvník + Ctrl Z, Interné / Pre klienta, bunka s Enter / Esc, tlačidlo Späť, detail riadku) → asistent (pod 768 px modálny: Tab 60× ostane v paneli; príkaz, Prijať, Esc v poradí panel → detail → modul, focus na FAB a na dlaždicu) → Zhrnutie (33 zastávok, Enter na riadku prepne modul) → Výmery (47 zastávok; Ctrl Z mimo poľa vráti Plochu stien – v poli patrí poľu, ako v prototype) → Zákazky → Nový rozpočet (29 zastávok) → paleta Ctrl K (drží focus, Esc) → Nastavenia → odhlásenie. Focus všade viditeľný, nikde pod lištou, žiadna pasca. Skript hlási jediný „nález“: tlačidlo kalendára v poli dátumu nemá `:focus-visible` – obrys 3 px má (oprava `:focus-within` vyššie), snímka to potvrdila.
- **Nové ovládacie prvky Stavby iba klávesnicou, 1440 × 900 aj 390 × 844:** poradie pole 1 → krížik 1 → pole 2 → krížik 2 → „Pridať poznámku“; Enter pridá poznámku a dá focus do nej, Tab na jej krížik, Enter ju odstráni a focus ide na „Pridať poznámku“. Splátky: podiel → krížik → udalosť (×2) → „Pridať splátku“; krížik ukáže chybu súčtu (`role="alert"`) a focus ide na „Pridať splátku“, Enter pridá splátku so zvyškom 50 % a focus do jej podielu, udalosť sa zapíše Enterom (focus ostane v poli), Enter ani Shift+Enter nevložia nový riadok, pole s dlhým textom vyrastie z 24 na 48 px, Ctrl Z v poli patrí poľu (história sa nezmení), Esc vráti uloženú hodnotu aj výšku 24 px, modul nezavrie a ďalší Tab ide na „Pridať splátku“, Ctrl Z mimo poľa (6×) vráti všetko. Focus všade viditeľný a celý pod lištou – 0 nálezov (build 35d53df). Na tom istom builde axe pri 1440 a 390 px v oboch režimoch na stavoch Stavba, Len na čítanie, „Pridať splátku“, krížik splátky a pole udalosti pri úprave: 0 porušení; kontrast vrátane placeholdera prázdneho poľa: 0 textov pod limitom; E2E `e2e/stavba.spec.ts` na všetkých troch projektoch: 57 prešlo.
- **`/_blob/` a cudzie domény:** v DOM žiadneho zo 162 behov axe `/_blob/` nie je a žiadna stránka nevolala inú adresu než `127.0.0.1:3328` (písma sú lokálne).

## Merania fázy 2 (vetva `moduly-zaver`, build 2b18a00)

- **E2E (Playwright, celá sada):** na builde 2b18a00 **448 prešlo, 0 zlyhalo, 0 nestabilných, 92 preskočených** (testy viazané na inú šírku, test bez AI): desk-1440 179 / 1, lap-1024 130 / 50, mobil-390 139 / 41 (prešlo / preskočené). Asistent `asistent.spec.ts` + `asistent-moduly.spec.ts` prvýkrát aj pri 1024 px: 18 prešlo v každom projekte (1 test iba pre server bez AI). Nový `e2e/suhra.spec.ts`: 10 pri 1440 px, 7 pri 390 px. Prvý beh na zlúčenom stave (pred opravami) zlyhal v 2 testoch, oba chybou testu, nie aplikácie: `cely-tok` – strážca PDF považoval údaje položky (R54: „1.02“, „600 x 1200“, „Šírka 9.00cm“) za nákup inej položky; `sekcie` – po skoršom teste v tom istom behu ponúkal asistent cenu z histórie zákaziek aj položke inej sekcie.
- **Jednotkové a integračné testy (Vitest):** 92 súborov, 887 testov prešlo (`test:pokrytie`); prah 100 % pre `lib/kalkulacia`, `lib/operacie` a `lib/store` (`vitest.config.mts`) splnený – vrátane nových testov schémy `sekcia.pridaj` / `sekcia.uprav` (prázdny názov) a ukážkového príkazu (R56).
- **axe-core 4.14** (WCAG 2.0 – 2.2 A/AA + best-practice) nad všetkými 18 modulmi – interné (všetky sekcie otvorené), otvorený detail riadku s najviac údajmi, Pre klienta – vo svetlom aj tmavom režime pri 1440 a 390 px, navyše stavy fázy 2 (ponuka ⋯, pole názvu sekcie s chybou prázdneho názvu, potvrdenie odstránenia sekcie, upozornenie „MJ nesedí“, vybraná cieľová sekcia presunu, naviazané množstvo a pás výmer v Mobiliári – Interiér, detail čitateľa) a prázdny modul s novou sekciou pri 1440 / 1024 / 390 px: **0 porušení** v 244 behoch (1440 px: 122, 390 px: 122 = 18 modulov × 3 stavy × 2 režimy + 7 stavov fázy 2 × 2 režimy) a v 12 behoch prázdneho modulu (pred a po „Pridať sekciu“, 3 šírky × 2 režimy). Ako nejasné vracia axe iba `color-contrast` (bodkovaný podklad) a pri otvorenej ponuke ⋯ `aria-valid-attr-value` (axe nevie overiť `aria-controls` pri `aria-haspopup`; ponuka s tým id v DOM je). V DOM žiadneho behu nie je `/_blob/`.
- **Kontrast** textu, ktorý axe pri bodkovanom podklade nevie určiť (vlastný prepočet ako v predchádzajúcom kole, v tých istých behoch): **0 textov pod limitom** (4,5 : 1, pri veľkom texte 3 : 1) v tých istých 244 behoch – aj v interiérových moduloch po R55 („Pridať položku“, „Pridať sekciu“, „Pridať poznámku“, „Pridať splátku“, čipy výmer a naviazané množstvo v Mobiliári); neaktívne tlačidlá (`disabled`, napr. „Presunúť“ bez vybranej sekcie) sa nepočítajú (výnimka WCAG).
- **Vzhľad** (merané skriptom v každej zo 108 kombinácií 18 modulov × 1440 / 1024 / 390 px × svetlý / tmavý; okom som prezrel snímky detailu, ponuky ⋯, poľa názvu a Pre klienta v moduloch s najviac údajmi – Okná, Svietidlá, Vstavaný nábytok, Batérie a sanita, Podlaha, Dvere, Mobiliár, Zdravotechnika, Stavba – v rôznych kombináciách šírky a režimu (vyše 20 snímok, každá šírka aj režim zastúpené) a prázdny modul s dlhým názvom sekcie): vodorovné pretečenie prekrytia 0 px vo všetkých stavoch (interné, detail, Pre klienta), žiadny orezaný ani vyčnievajúci text okrem zámerne skrytých štítkov buniek (`@tab:sr-only`) a popisu orezaného na 2 riadky (`line-clamp-2`), žiadne prekrytie polí, výberov a tlačidiel detailu, otvorenie detailu neposunie riadky nad ním (0 px), riadok akcií detailu po posune k spodku okna nie je pod FAB. Pozorovanie bez opravy: v detaile modulu, kde materiál / popis cez celú šírku stojí medzi krátkymi poľami (Vstavaný nábytok, Dvere), ostane vedľa Miestnosti alebo Kódu produktu prázdne miesto – poradie polí je poradie stĺpcov hárku a vizuálne preskupenie by rozdelilo poradie čítania a Tabu.
- **Iba klávesnica 1440 × 900 aj 390 × 844** (Batérie a sanita – 7 sekcií, Svietidlá – 1 sekcia): poradie Tab v detaile režim ceny → Nákup / Pevná / Prirážka → Výkres → Dodávateľ → údaje hárku → Poznámka → Väzba na výmeru → Presunúť do sekcie → (Presunúť, kým je neaktívne, nie je zastávka) → Odstrániť položku; ↓ v zatvorenom výbere sekcie iba vyberie, Tab + Enter na „Presunúť“ presunie a focus ostane na výbere na novom mieste; mriežka: ↓ / ↑ / Enter z Množstva nad otvoreným detailom ide na ďalší riadok (polia detailu preskočí), F2 zapne úpravu, Esc v bunke detail nezavrie; ponuka ⋯: Enter / ↓ prvá voľba, ↑ posledná, šípky cyklicky, Home / End, Esc vráti focus na ⋯, Tab ponuku zavrie; premenovanie: pole s vybraným textom, prázdny názov = hláška a focus ostane, Enter uloží a vráti focus na ⋯; potvrdenie odstránenia: focus na „Odstrániť sekciu“, Esc zruší a vráti focus na ⋯ (pasca focusu áno – kolo k3); Pridať sekciu 2× → pole názvu, Esc → „Pridať položku“ novej sekcie, obe pridania sa oznámia; Odstrániť položku → focus na ďalší riadok, za poslednou na „Pridať položku“; paleta Ctrl K pri otvorenom detaile: focus v poli palety, Esc zavrie paletu (detail ostane), ďalší Esc detail a focus na ⋯ riadku; popis: Enter nový riadok, Esc vráti text a Tab pokračuje za poľom; Ctrl Z mimo poľa vráti všetko (predaj modulu ako pred testom). Focus všade viditeľný, nikde pod lištou ani pod FAB (po oprave), 0 nálezov.
- **Živé oblasti:** po každej akcii práve jedno oznámenie v skrytom riadku konfigurátora (presun, odstránenie položky, pridanie, premenovanie, odstránenie sekcie) a k nemu stav ukladania („Ukladá sa…“, „Všetky zmeny sú uložené.“); hláška prázdneho názvu je `role="status"` pri poli. Žiadna veta sa neoznámila dvakrát.
- **Stavba pixelovo** (snímky so všetkými sekciami otvorenými, svetlý režim, rovnakým postupom ako referenčné snímky zo stavu pred fázou 2 – build vetvy `moduly-sekcie` pred zmenami): 1440 px 71 / 83 blokov zhodných, 390 px 65 / 74 – všetky riadky (51) a hlavičky sekcií (9) zhodné; rozdiely iba v 9 riadkoch „Pridať položku“ (užšie o 60 px, 46 – 47 px v zaoblenom pravom rohu) a pri 1440 px v spodných kartách posunutých o 56 px („Pridať sekciu“) – 83 / 143 / 91 px, všetky v zaoblených rohoch (bodky podkladu).
- **Ukážkový príkaz (R56) vo vzore:** Stavba – práca „zaokrúhli predaj na 9 000 €“ (dizajn), Stavba – materiál 1 900 € (prirážka 11,11 %), Zdravotechnika 2 500 € (9,01 %), Elektroinštalácia 3 500 € (6,14 %), Podlaha „pridaj položku Doprava“, Kamenárstvo 250 € (13,64 %), Okná „zvýš prirážku na 5 %“ (2 500 € by chcelo 152,09 %), Kovovýroba 550 € (4,48 %), Batérie a sanita „zvýš prirážku na 25 %“ (5 000 € = 165,79 %), Svietidlá 1 000 € (53,46 %), Dvere „zvýš prirážku na 30 %“ (2 500 € by chcelo zápornú, 3 000 € 127,49 %), Drez 650 € (19,39 %), Vstavaný nábytok 25 000 € (15,58 %), Elektrospotrebiče 3 000 € (40,11 %), Čalúnenie „pridaj položku Doprava“, Mobiliár 5 500 € (30,28 %), Klimatizácie „zvýš prirážku na 15 %“ (predaj 0 €), Réžia 1 800 € (97,80 %).

## Neoverené

- Zhrnutie, Výmery, Zákazky a Sprievodca vizuálne iba pri 1440 px vo svetlom režime (iné referencie neexistujú); pri ostatných šírkach a v tmavom režime iba axe a kontrast.
- Celý prechod klávesnicou pri 1440 a 1024 px a animácie som na finálnom builde neopakoval (výsledky z buildu bb675a4); pri 1440 px iba nové prvky Stavby, pri 1024 px nové prvky vôbec.
- Teoretický okamih bez landmarku `main`: ak by sa po zatvorení tlačidlom alebo Esc navigácia na rozcestník oneskorila za koniec animácie (400 ms), živé prekrytie sa skryje (`visibility: hidden`) skôr, než rozcestník prestane byť `inert`. V meraniach navigácia vždy skončila počas animácie (0 takých snímkov).
- 3D a animácie iba v headless Chromiu (SwiftShader), nie na skutočnom GPU; plynulosť na slabšom zariadení nemeraná.
- Natívne prvky formulára (pole dátumu, výber súboru) od kola k3 nahrádzajú `PoleDatumu` a `VyberSuboru`; kalendár po kliknutí na tlačidlo stále kreslí prehliadač vo svojom jazyku – v skutočnom Chrome s iným jazykom neoverené.
- Čítačky obrazovky (NVDA, VoiceOver) som neskúšal; prístupné názvy a landmarky sú overené v strome prístupnosti Chromia.
- Fáza 2 (`moduly-zaver`): iba Chromium – natívne výbery v detaile, `field-sizing: content` viacriadkového popisu (v prehliadači bez jeho podpory má pole pevnú výšku 3 riadkov a posuvník) a `scroll-padding-bottom` nad FAB som v iných prehliadačoch neoveril. Prechod klávesnicou iba pri 1440 a 390 px (1024 px iba E2E), axe v tmavom režime pri 1024 px iba pre prázdny modul. PDF po zmene farby Interiéru overuje iba test šablóny (farby), PDF som vizuálne neprezeral. Lighthouse a animácie som po fáze 2 znova nemeral (detail, ponuka ⋯ a sekcie používajú existujúcu animáciu rozbalenia).
