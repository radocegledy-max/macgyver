# Kolo k24 – šiesty prechod: nový človek a správca do hĺbky

Kolo k23 je v ostrej od 1. 12. 2026 00:22 UTC (verzia 95d9472). Päť prechodov očami nad kópiou dát firmy našlo 135
vecí (k19 – 23, k20 – 24, k21 – 30, k22 – 23, k23 – 35). Všetky prechody išli s človekom, ktorý aplikáciu už
poznal, a so zákazkou bytu do 8 miestností.

Ostáva to, čo príde hneď po nasadení:

- **brat zadávateľa** – rozpočtár, ktorý aplikáciu nikdy nevidel – ešte nemá v ostrej ani účet;
- prvá skutočná **veľká zákazka** (rodinný dom, dve podlažia, 12 – 14 miestností, väčšina konfigurátorov);
- konfigurátory 05 – 08 a 12 – 17 žiadny prechod nevidel na telefóne;
- po týždni **veľa zákaziek** a opakovaní klienti;
- **správca si aplikáciu prispôsobuje:** nová dlaždica a krok od nuly, podmienka „Keď…“, Karty výrobkov, Zvyčajné
  počty, Sekcie ponuky (nová, vypnutá, zmazaná), Zvyklosti, import s budúcim dátumom a od dodávateľa, údaje firmy;
- práca bez myši pri 1 024 a 390 a štart pri pomalej sieti.

Zadávateľ 1. 12. 2026 ráno (07:39 – 07:42 UTC) na VZOR-e trikrát za sebou vypol a zapol 01 Stavba – práca. Potom
v 02 Stavba – materiál zapol „Kurenársky materiál“ (1 set) a „Zrkadlo Float s opracovaním“ (1 m²), obe bez
miestnosti. Ani jedna z nich nemá v cenníku cenu, súčet VZOR-u (66 527,76 €) sa preto nezmenil.

Kolo k24:

1. **P6 – šiesty prechod očami** v dvoch súbežných častiach nad dvoma čerstvými kópiami ostrých dát (kód sa nemení):
   - **P6a** – nový človek: účet pre brata, prvá veľká zákazka bez pomoci, 05 – 08 a 12 – 17 pri 390, zoznam
     zákaziek po týždni, ranná práca zadávateľa;
   - **P6b** – správca do hĺbky: editor od nuly, Sekcie ponuky, Zvyklosti, import do hĺbky, nastavenia firmy,
     klávesnica pri 1 024 a 390, pomalá sieť, tma v Správe.

   Výsledok sú nálezy (§4).
2. **B – opravy** nálezov P6, ktoré nezávisia od zadávateľa (§2 doplní koordinátor po P6).
3. **C** – šev, celá sada E2E pri troch šírkach, dokumentácia; generálka nad kópiou ostrej; nasadenie (Peter súhlasil
   1. 12. 2026: „ok pokracuj, a ked to bude hotove tak nasad“).

Pravidlá kola:

- bez SQL migrácie a bez novej závislosti;
- **výstup 01 – 18 (snímky výstupu a zlaté sady) sa nemení.** Zmeny výstupu čakajú na súhlas zadávateľa: k21 B14, C4,
  C13, k22 B7, C1, C2, C9 a k23 a-B9, a-A1;
- otázky pre zadávateľa (k17, k19 – k23 §4) kolo **nerieši**.

## 1. Rozhodnutia

P6a našiel 15 vecí (A 3 · B 7 · C 5), P6b 21 vecí (A 5 · B 6 · C 10). Plné znenie je v `K24/p/NALEZY.md` (predpona
`a-`) a `K24/p2/NALEZY.md` (predpona `b-`). Čísla sedia všade: dom so 14 miestnosťami, 18 konfigurátormi a 222
položkami dáva v bočnom paneli, Rozpočte naživo, Ponuke, PDF (25 strán) aj XLSX 90 829,55 € bez DPH. Odozva pri 222
položkách je do 40 ms, pri CPU 4× do 0,22 s. Odoslaná ponuka sa po žiadnej zmene v Správe nezmenila. axe našiel
0 porušení na 7 obrazovkách Správy v tme.

Chyby sú tam, kde prechody s bytom a známym človekom nemohli byť: dve kúpeľne, koniec prihlásenia, vzor firmy, editor
od nuly, sekcie a Zvyklosti. Koordinátor rozhodol:

- **R1 – Opraví sa všetkých 36 nálezov v štyroch balíkoch** (tabuľka §4), a-B6, a-C2 a b-B6 iba časťou: B1 účet,
  prihlásenie a zákazky, B2 Skladanie a štarty, B3 editor konfigurátora, B4 ostatná Správa. Najmenšou zmenou,
  všeobecne (rozhoduje tvar definície, nie kód modulu ani vzorový byt), s testami. Nerobia sa: zmena kontaktu vo
  všetkých zákazkách klienta (a-B6), obnova zmazanej dlaždice z Histórie (b-B6, iba zjednotený oznam) a texty
  definícií „celý byt“ (a-C2 – sú to dáta firmy a sú vo výstupe).
- **R2 – Výstup sa ani v tomto kole nemení.** Zlaté sady a snímky výstupu 01 – 18 ostávajú. Zmeny, ktoré sa dotknú
  iba nových definícií zo Správy (b-A2 názov riadku), výstup 01 – 18 nemenia.
- **R3 – Dve kúpeľne: štart povie, čo nevybavil (a-A1).** Pravidlo definície, že vec ide do prvej miestnosti
  kritéria, ostáva (práčka, bojler či kotol patria do jednej miestnosti; „do každej kúpeľne“ je otázka pre
  zadávateľa).
  - Keď štart dal veci do miestnosti a zákazka má ďalšie miestnosti rovnakého druhu bez nich, karta štartu, oznam po
    štarte aj Kontrola pred odoslaním ich menujú.
  - Oznam a Kontrola ponúknu „Pridať to isté aj do Kúpeľne 2 a WC 2“: jedna zmena s Vrátiť, ktorá do nich dá tie isté
    veci po kusoch ako v prvej miestnosti toho druhu.
- **R4 – Koniec prihlásenia nestratí prácu (a-A3).**
  - Uloženie (server action) pri neplatnom prihlásení nepresmeruje, ale vráti chybu. Obchod neuložené zmeny podrží
    a pri lište povie „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“.
  - „Prihlásiť sa“ otvorí prihlásenie v novej karte. Po prihlásení sa človek vráti do pôvodnej karty a k23 R3
    (návrat do karty) zmeny uloží.
  - Prihlásenie povie, prečo sa treba prihlásiť znova, a predvyplní e-mail, ak ho pozná.
- **R5 – Vzor firmy je viditeľne vzor (a-A2).** Zdroj „Zo vzoru“ sa nemení (rozpracovaný stav VZOR-u – zmeny
  zadávateľa z 28. 11. do neho patria).
  - VZOR je v zozname zákaziek označený „vzor firmy“.
  - V otvorenom VZOR-e je tichý pás „Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru“.
  - Archivovať ho smie iba správca (aj na serveri). Či ho smie meniť rozpočtár, je otázka pre zadávateľa.
  - Dve dlaždice bez ceny, ktoré zadávateľ 1. 12. ráno vo VZOR-e zapol, sú jeho dáta. Kolo ich nemaže, iba sa
    zadávateľa opýta.
- **R6 – Vlastná miestnosť môže dostať druh (a-B3).** Pri vlastnom názve vo Výmerách tichá voľba „Ako s ňou majú
  počítať štarty?“ s čipmi druhov zo šablón miestností a „nijako“, nič predoznačené. Uloží sa do `miestnost.znacky`
  (bez migrácie). Veta kariet štartov sa skráti na miestnosti, ktoré by štart s druhom naozaj zobral.
- **R7 – Správca vie, čo jeho zmena urobí (b-A1, b-A2, b-A3, b-A4, b-A5).**
  - Editor nič nepredoznačí: návrh z iného konfigurátora, značka prvého kusu, nová veličina, názvy nového kroku,
    dlaždice a riadku. Texty, ktoré aplikácia skladá sama (veta návrhu, názov riadku v rozpočte), idú za tým, čo
    správca vybral, kým ich sám neprepíše.
  - Sekciu, do ktorej posiela riadky krok, dlaždica alebo súčasť aktívnej definície, nejde zmazať (aj na serveri).
    Veta ich menuje.
  - Deaktivácia sekcie povie pravdu: ktoré dlaždice do nej posielajú riadky a že v nových zákazkách bude na konci.
  - Zvyklosti nenavrhnú skript z položiek, ktoré riešia dlaždice. Návrh, ktorému po tom nič neostane, sa neukáže.
- **R8 – Prázdny konfigurátor berie najnovšiu podobu (b-B3).** Rozpracovaná zákazka si drží podobu definície, kým
  v konfigurátore niečo je (k21). Konfigurátor bez obsahu z dlaždíc (aj po „Začať odznova“) ukáže a uloží najnovšiu
  podobu – nie je v ňom nič, čo by sa zmenilo. Uzamknutá verzia sa nemení nikdy. Editor pri uložení menuje zákazky,
  ktoré si nechajú starú podobu.
- **R9 – Nový človek nájde, kde sa prihlásiť, a nič mu nie je predoznačené (a-B5, a-C1, a-C3, a-C5).** Blok
  s dočasným heslom má adresu aplikácie a „Kopírovať prihlásenie“. Rola nového používateľa bez predvoľby. Jedno slovo
  „správca“ (nie „Admin“ ani „administrátor“). Vynútená zmena hesla vysvetlí, čo je dočasné heslo (to, ktorým sa
  práve prihlásil), a po zmene to potvrdí.

Nerobí sa (nápady pre zadávateľa a ďalšie kolá):

- klient firmy ako jeden záznam a „Nová zákazka z tejto“ (a nápad 1) – kolo robí iba našepkávanie klienta (a-B6);
- vzor ako chránená šablóna, „Uložiť ako vzor firmy“ (a nápad 2);
- podlažia vo Výmerách (a nápad 3);
- „Takto to bude v ponuke“ v editore (b nápad 3);
- rýchly štart zo zvyklostí (b nápad 2);
- obnova zmazanej dlaždice a kroku z Histórie (b-B6).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **B1 – účet, prihlásenie a zákazky** | `k24-b1` · `/srv/macguyver/wt/k24-b1` | 3321 · `macguyver_w3_test` | `lib/auth/**`, `components/ucet/**`, `components/pouzivatelia/**`, `components/zakazky/**`, `app/(ucet)/**`, `lib/data/zakazky.ts`, `lib/data/jadro/zakazky.ts`, `lib/store/**`, `lib/data/ukladanie.ts`, `lib/data/jadro/ukladanie.ts`, `components/ram/**`, `e2e/k24-b1*.spec.ts` |
| **B2 – Skladanie a štarty** | `k24-b2` · `/srv/macguyver/wt/k24-b2` | 3322 · `macguyver_w4_test` | `lib/konfigurator/**` (okrem `dynamicky/definicia.ts`), `components/modul/**`, `components/vyber-konfiguratorov/**`, `components/miestnosti/**`, `components/vymery/**`, `components/ponuka/**`, `lib/pohlady/**`, `lib/agent/**` (okrem `zvyklosti.ts`), `components/agent/**`, `components/asistent/**`, `e2e/k24-b2*.spec.ts` |
| **B3 – editor konfigurátora** | `k24-b3` · `/srv/macguyver/wt/k24-b3` | 3323 · `macguyver_w5_test` | `components/sprava/konfiguratory/**`, `lib/sprava/definicia/**`, `lib/konfigurator/dynamicky/definicia.ts`, `e2e/k24-b3*.spec.ts` |
| **B4 – ostatná Správa** | `k24-b4` · `/srv/macguyver/wt/k24-b4` | 3324 · `macguyver_w6_test` | `components/sprava/**` (okrem `konfiguratory/`), `lib/data/sprava/**`, `lib/nastavenia/**`, `lib/agent/zvyklosti.ts`, `e2e/k24-b4*.spec.ts` |

`lib/kalkulacia/**` a `lib/operacie/**` (pokrytie 100 %) mení iba ten, kto to nevyhnutne potrebuje, a napíše to do
správy.

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – B4

Balík B4 (vetva `k24-b4`): ostatná Správa – b-A3, b-A4, b-A5, b-B4, b-B5, b-C6, b-C7, b-C8, b-C10. Logika
v `lib/data/sprava/pouzitie-sekcie.ts` (kto posiela riadky do sekcie a vety), `lib/agent/zvyklosti.ts`
(`katalogyDlazdicDefinicie`, `KontextRozboru.katalogyDlazdic`), `lib/data/sprava/import.ts` (`modulZTextu`,
`chybaKonfiguratora`, `chybaHlavicky`, `chybaCisla`), `lib/data/sprava/vratenie.ts` (`rozpracovaneZakazkyFirmyDb`),
`lib/nastavenia/logo.ts` (WebP).

| Nález | Rozhodnutie / zadanie | Ako je postavené | Prečo |
|---|---|---|---|
| b-A3 | nezmazať sekciu, ktorú používa krok, dlaždica alebo súčasť aktívnej definície; veta „Kontajner na odpad posiela riadky do tejto sekcie – zmeňte ho v Dlaždiciach a voľbách“ s odkazom | posielateľ = krok so sekciou (platí pre jeho dlaždice a vlastné položky bez vlastnej sekcie), dlaždica a súčasť s vlastnou sekciou – aj v detailoch kroku a skrytá dlaždica. Veta „Dlaždica „Kontajner na odpad“ posiela riadky do tejto sekcie – zmeňte jej sekciu v Dlaždiciach a voľbách.“ (krok „mu“, viac „im“, nad 3 mená jedného druhu „a 2 ďalšie“); server pred ňu dá „Sekciu „X“ nejde zmazať.“ Editor namiesto Zmazať vetu a „Otvoriť Dlaždice a voľby“ (krok prvého posielateľa, `?zalozka=dlazdice&krok=`). Sekcia s položkami cenníka ostáva bez Zmazať aj bez vety (ako doteraz) | rod názvu dlaždice nepoznáme – „zmeňte ho“ by pri „Garniža“ nesedelo; skrytá dlaždica by po zobrazení sekciu znova potrebovala |
| b-A4 | „… a že v nových zákazkách bude sekcia s ich riadkami na konci ponuky, kým ich nepresuniete“ | text pri Deaktivovať „Dlaždice „Vešiak na uteráky“ a „Garniža“ do nej posielajú riadky – neaktívna bude v nových zákazkách s ich riadkami na konci ponuky, kým im sekciu nezmeníte. Položky cenníka v nej ostanú.“ a ten istý obsah v ozname po deaktivácii; text pri Aktivovať bez zmeny | presúva sa sekcia dlaždice, nie dlaždica – rovnaké slová ako veta pri zmazaní |
| b-A5 | návrh skriptu bez položiek dlaždíc (množina `katalogyDlazdic` / `vetyVDlazdici`), návrh pod prahom sa neukáže, veta pri starších prijatých skriptoch | množina = `katalogyDlazdic` so všetkými súčasťami bez skrytej dlaždice a materiálu z prác iného konfigurátora (to, čo `dlazdicePoloziek` preskočí v novej zákazke). „Zvyčajne aj“ sa nemení (časté položky pred vyradením). Veta v detaile skriptu s pôvodom „zo zvyklostí“ (aj „Upraviť a prijať“) a pri čakajúcom návrhu spred k24; zoznam Skriptov bez vety. Návrh z opakovaného príkazu sa nevyraďuje (veta na karte áno – skript má pôvod zvyklosť) | čakajúci návrh spred k24 zmizne až pri prepočte (Prepočítať alebo ďalšie odoslanie ponuky); nad troma odoslanými kópiami VZOR-u v testovacej DB zo 17 návrhov ostanú 4 (Stavba – materiál, Batérie / sanita, Svietidlá, Vstavaný nábytok) |
| b-B4 | číslo 01 – 18 aj „09 Batérie / sanita …“ | číslo bez nuly aj s ňou („9.“, „009“), za ním názov celý alebo jeho začiatok (aj s „…“); iný názov pri čísle = neznámy; rozsah v hláške z `MODULY` | „09 Podlaha“ je preklep – lepšie povedať ako potichu vybrať |
| b-B5 | „od 1. 1. 2027: nákup …, predaj … – dovtedy bez ceny“; peniaze na 2 miesta aj v paneli | veta pod novou položkou s budúcim dátumom (nákup po rabate `predajCennika`, predaj ako cenník); v paneli položky na 2 miesta iba veta budúcej ceny – riadok „Nákup / MJ“ ostáva cena MJ na 4 miesta (`fpr`) | cena MJ sa v celej aplikácii ukazuje na 4 miesta (k21) |
| b-C6 | vymenovať nájdené stĺpce; aliasy „Názov tovaru“, „Zľava“, „Zľava %“, ďalšie bežné | „Kód tovaru“ / „Kód položky“ → Kód (ďalší cenník toho istého dodávateľa sa spáruje kódom), „Názov tovaru“ / „Názov produktu“ → Názov, „Jednotka“ → MJ, „Zľava“ / „Zľava %“ → Rabat; hláška „V súbore chýba stĺpec „Názov“. Prvý riadok má stĺpce „…“ – stĺpec s názvom položky premenujte na „Názov“ (formát je v nápovede importu).“ (najviac 8 stĺpcov) | „Kód produktu“ je údaj do ponuky; súbor dodávateľa bez Konfigurátora sa dá aktualizovať iba kódom |
| b-C7 | „„abc“ nie je cena – napíšte číslo, napríklad 12,50.“ | so stĺpcom na začiatku „Nákup / MJ: „abc“ nie je cena – …“, pri množstve „… nie je množstvo – napíšte číslo, napríklad 2.“; zdvojený kód aj položka sa kontrolujú až po kontrole hodnôt | cenových stĺpcov je viac – bez mena stĺpca by admin nevedel, ktorý opraviť |
| b-C8 | „Platí hneď pre N rozpracovaných zákaziek: … · Vrátiť“ | iba formulár Údaje firmy (údaje v PDF a platiteľ DPH – `POLIA_FIRMY_V_PONUKE`), predpona čísla nič nehlási; rozpracované zákazky firmy bez vzoru a archivovaných (`rozpracovaneZakazkyFirmyDb` – sesterská k `rozpracovaneZakazkyDb`, ktorá ráta podľa položiek cenníka); „Vrátiť“ pri každom uložení, ktoré niečo zmenilo, uloží predošlé údaje („Údaje firmy sú vrátené – platia doterajšie.“). Texty ponuky (úvod, platnosť) bez zmeny | zadanie menuje Údaje firmy; vzor sa medzi rozpracované nerátal ani v k23 |
| b-C10 | prijať WebP, ak ho vie previesť nástroj, ktorý projekt má | Chromium (playwright-core – to isté ako PDF a SVG loga) vykreslí WebP a uloží PNG v rámci 1 200 × 400 px, nikdy väčšie ako pôvodné; nečitateľný WebP (aj chyba servera) „Logo vo formáte WebP uložte ako PNG alebo JPG (napríklad v Skicári).“; formáty v nápovede a hláškach „JPEG, PNG, WebP alebo SVG“ (`lib/nastavenia/formaty-loga.ts`) | bez novej závislosti; logo v PDF má 220 × 56 CSS px |

Mimo územia (najmenej, ako sa dalo): `lib/sprava/typy.ts` (`PouzitieSekcie`, `SablonaSekcie.pouzitie`,
`RiadokImportuNovy.buduca`), `lib/data/agent/zvyklosti.ts` (`katalogyDlazdicDb` – kontext rozboru, stav Zvyklostí,
podklady editora), `lib/data/firmy.ts` (`ulozUdajeFirmy` vráti `zakazky`), texty v existujúcich E2E
`k4-sprava-jednotky` („ju“) a `k4-sprava-firma` (formáty loga).

### Odchýlky pri stavbe – B3

- **b-C5 – nová veličina je prázdna** (nie „prvá, ktorú dlaždica ešte nemá“): R7 menuje novú veličinu medzi tým, čo
  editor nepredoznačí. Výber „— vyberte, čo sa počíta —“ s vetou pri poli, kým ju Admin nevyberie, dlaždica sa neuloží.
  „Počíta sa: Vždy“ ostáva (podmienka chýba = vždy, nie je to výber). Dve rovnaké veličiny (aj parameter) majú vetu pri
  neskoršej, uloženiu nebránia.
- **b-B3 – kto si nechá starú podobu:** rozpracované zákazky (bez vzoru firmy a archivovaných – ako „koho sa týka“
  pri cenníku, k23 b-B4) s modulom na inej revízii než aktívnej a s **obsahom z dlaždíc = zapnutá dlaždica alebo
  vlastná dlaždica (práca)**; pôvodné položky sa nerátajú. Kritérium musí sedieť so stranou zákazky (B2) – pri šve
  porovnať. Čítanie je nový súbor `lib/data/sprava/podoba-zakaziek.ts` (adresár B4, nič existujúce sa nemení) a nová
  server action `zakazkyNaStarejPodobe` v `lib/sprava/akcie-definicie.ts`; editor ju volá po uložení (druhá požiadavka),
  `ulozDefiniciuDb` sa nemení.
- **b-B3 / b-B6 – jedna veta pre krok, dlaždicu, kartu aj voľby cien:** „Existujúce zákazky si nechali pôvodnú podobu.“
  nahradila veta `vetaStarejPodoby` – „Starú podobu si nechá zákazka P6b R – v konfigurátore už niečo má. Zákazky
  s prázdnym konfigurátorom dostanú novú podobu.“; bez takých zákaziek pri novej revízii „Zákazky s prázdnym
  konfigurátorom dostanú novú podobu, odoslané ponuky sa nemenia.“ Veta sa ukáže po každej zmene, keď nejaká
  zákazka starú podobu má – aj pri úprave novej, ešte nepoužitej revízie (odstránenie kroku po odstránení dlaždice,
  b-B6). Očakávania existujúcich E2E (k7, k13 ×2, k14, k15 ×2, k16, k21-b1, k22-b2) som upravil na novú vetu.
- **b-A1 – po výbere konfigurátora sa vyberá aj vec** (bez predvoľby). Parameter tu, „Podľa voľby tam“ a tabuľka
  volieb sa po výbere veci predvyplnia ako doteraz (podľa názvov) – zadanie menuje konfigurátor a vec. Ostatné polia
  návrhu (voľby, veta, tlačidlo, frázy, náhľad) sa ukážu až po výbere veci (jedna vec naraz). Text tlačidla nového
  návrhu ostáva predvolený (nie je to výber); rada o „{volby}“ sa pri ňom ukáže iba pri parametri s voľbami (b-C3).
- **b-A2 – aj Riadky materiálu:** „+ Pridať riadok materiálu“ bez názvu tiež nepridá nič (predtým „Materiál“).
  Nápoveda pri názve súčasti („V ponuke bude riadok „…“ – ide za týmto názvom …“) je pri každej súčasti, nie iba pri
  dlaždici bez hlavného riadku.
- **b-B2 – „+ Ďalšie miesto“** pridá „Miestnosť so značkou“ bez značky (predtým prvú nepoužitú značku). Prvé miesto po
  prepnutí zdroja na „Kusy po miestnostiach“ ostáva „ktorákoľvek miestnosť“. Rada pri „okrem“ ľudsky.
- **b-C1 – iba názvy:** nová dlaždica v kroku s materiálom k práci má ďalej meno vybranej práce (nie predvolený text);
  „Hlavný riadok medzi súčasťami: Práca“, zdroj „Kusy“ a predvolené množstvo 1 novej dlaždice ostávajú.
- **b-C2 – nula ide do definície:** pole ju označí vetou („V balení musí byť viac ako 0 m²“), ale nepočíta ju medzi
  nečitateľné čísla – uloženie zastaví overenie s ľudskou vetou v pätke („… › karta Dlažba 30 × 60: v balení 0 – musí
  byť viac ako 0.“). Kladné polia: Počet na kus, V balení (karta aj voľba), Spotreba / Vystačí na, Veľkosť balenia,
  Jeden kus na, spotreba a balenie variantu. Množstvo v kroku skriptu (Správa → Agent) je územie B4.
- **b-B1 – cena „tu“** dá server (`polozkyPreDefiniciu` – prirážka a predaj z cenníka tohto konfigurátora) druhou
  požiadavkou po hľadaní; kým nepríde, riadok položky iného konfigurátora je bez ceny. Položky tohto konfigurátora
  navrchu radil už server, editor to drží aj sám.

### Odchýlky pri stavbe – B1

Balík B1 (vetva `k24-b1`): a-A2, a-A3, a-B5, a-B6, a-C1, a-C3, a-C4, a-C5, b-C9. Stráž `lib/auth/straz.ts`
(`ChybaPrihlasenia`, server action nepresmeruje), cesty `lib/auth/cesty.ts` (`adresaPrihlasenia(…, { koniec })`,
`adresaPrihlaseniaVNovejKarte`, `parametrePrihlasenia`, `adresaZmenyHesla`, `adresaAplikacie`, `HESLO_NASTAVENE`),
obchod (`StavUkladania` `neprihlaseny`), protokol (`dovod: 'neprihlaseny'`), `lib/data/vzor.ts`, `lib/data/klienti.ts`,
`klientiZakaziek` (`lib/data/zakazky.ts`), `PoleKlienta`, `PrihlasenyVNovejKarte`.

| Nález | Rozhodnutie / zadanie | Ako je postavené | Prečo |
|---|---|---|---|
| a-A3 | uloženie nepresmeruje, vráti chybu | **každá server action** (hlavička `Next-Action`) pri neplatnom prihlásení alebo dočasnom hesle nepresmeruje: uloženie vráti `neprihlaseny`, čerstvý stav (`nacitajStavZakazky`) `null`, `zapis` / `akciaAdmina` odpoveď „Prihlásenie skončilo – prihláste sa znova.“ (`dovod: 'chyba'`), ostatné akcie výnimku `ChybaPrihlasenia`. Reláciu v server action overí stráž najprv v DB (token z cookie, vypršanie, deaktivácia) – Better Auth by neplatnú cookie zmazal a Next.js by po akcii stránku obnovil, čo by presmerovalo. Proxy server action bez cookie nepresmeruje (stráž ju aj tak overí) | presmerovanie aj obnovenie po zmene cookie v server action prepne obrazovku a obchod s neuloženými zmenami zanikne bez `beforeunload`; cookie, ktorá vypršala sama (7 dní), by inak proxy presmerovala skôr, ako by akcia mohla odpovedať |
| a-A3 | obchod podrží zmeny, stav pri lište | stav `neprihlaseny`: dávka ostane prvá vo fronte (rovnaké id – server ju neuložil), ďalšie zmeny sa hromadia; každá ďalšia zmena a `zopakujUlozenie` ju pošlú znova; chyba siete v tom čase stav nezmení. Pri lište „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“ (bez počtu, ako v zadaní); po uložení krátko „Uložené“ | zmeny nie sú stratené, iba čakajú na prihlásenie – „Neuložené (N) – bez pripojenia“ by klamalo |
| a-A3 | „Prihlásiť sa“ v novej karte, návrat uloží | odkaz `target=_blank` na `/prihlasenie?dovod=koniec&karta=nova&email=…` (e-mail z rámu – `RamProvider email`); po prihlásení karta povie „Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.“ (nadpis „Prihlásenie“) a skúsi sa zavrieť (`window.close` – Chromium kartu otvorenú odkazom naozaj zavrie, prechod očami), tichý odkaz „Pokračovať v tejto karte“. Pôvodná karta pošle zmeny po `visibilitychange` **aj `focus` okna** (prihlásenie v inom okne). Dočasné heslo po resete: vynútená zmena hesla v tej istej karte (`karta=nova`) a potom tá istá veta s „Heslo je nastavené.“ | zatvorenie karty prehliadač dovolí iba niekedy; `focus` pokryje okno vedľa okna, kde sa viditeľnosť nemení |
| a-A3 | prihlásenie povie dôvod | `?dovod=koniec` → „Prihlásenie skončilo – prihláste sa znova.“; `email` predvyplní (focus potom do hesla). Stránka (navigácia) presmeruje ako doteraz, ale keď prehliadač poslal cookie relácie, ktorá už neplatí, s `&dovod=koniec` | po resete, deaktivácii aj odhlásení inde človek vie, prečo je na prihlásení (cookie, ktorá vypršala sama, prehliadač už nepošle – vtedy bez dôvodu) |
| a-A3 | navigácia bez prihlásenia | prechod na inú obrazovku s neuloženými zmenami a skončeným prihlásením presmeruje (stránky presmerúvajú ako doteraz) – zmeny vtedy zaniknú | zadanie: „Stránky (navigácia) presmerúvajú ďalej ako doteraz“; veta pri lište povie, že sa treba najprv prihlásiť |
| a-A2 | štítok, pás, archivácia iba správca | štítok „vzor firmy“ pod názvom v zozname; pás „Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru.“ v hlavičke **každej obrazovky zákazky** (pod prvým riadkom, nie v náhľade pre klienta); archivovať **aj obnoviť** vzor iba správca (ponuka ⋯, „Obnoviť“ v archíve aj server – „Vzor firmy archivuje a obnovuje iba správca.“) | obnovenie je opak archivácie – rozpočtár by inak mohol vrátiť, čo správca odložil |
| a-B5 | adresa a „Kopírovať prihlásenie“ | „Adresa aplikácie: macguyver.napadovo.sk“ (z `APP_URL`, bez `https://`; `http://` ostáva), „Kopírovať prihlásenie“ skopíruje „Adresa: https://…“, „E-mail: …“, „Dočasné heslo: …“; „Kopírovať“ pri hesle ostáva | troch riadkov so slovami sa nový človek nespýta, čo je čo |
| a-B6 | našepkávanie s kontaktmi | zoznam zo `zakazka_klient` všetkých zákaziek okrem vzoru (aj archivovaných), najnovšia zmena prvá, rovnaký klient (meno a adresa, bez ohľadu na veľkosť písmen) raz, chýbajúci kontakt zo staršej zákazky toho istého klienta; „Hruby“ a „Hrubý“ sú dvaja (nič sa nezlúči potichu); hľadá sa v mene bez diakritiky od 2 znakov. V Novej zákazke výber vyplní meno a adresu a kontakty idú so zákazkou (veta „Z predošlej zákazky sa prevezme aj telefón a e-mail.“), kým sa meno nezmení; Excel ich dostane poľom `klientKontakty`. V Údajoch zákazky vyplní všetky polia | Nová zákazka má iba Klient a Adresu – kontakty by inak nebolo kam vidieť |
| a-C1 | Založiť nečinné s vetou | výber „Vyberte rolu“ (prázdny), nápoveda „Vyberte, čo smie robiť – bez roly sa používateľ nezaloží.“, tlačidlo `aria-disabled`; ťuk ukáže hlášky pri poliach (aj „Vyberte rolu.“) | hlášky pri poliach ostali (E2E k4 – to isté správanie) |
| a-C3 | „správca“ všade | role „Správca“; texty rozhrania, hlášky servera, route handlerov, História zmien (rola) a `defaultBanReason` „Deaktivovaný správcom“. **Bez mena správcu** na prihlásení | prihlásenie je verejná stránka – meno správcu by prezradilo, kto má najvyššie práva |
| a-C4 | zoznam bez pevnej výšky alebo tlačidlo | zoznam rastie s posúvaním celej zásuvky **pod 1 024 px** (celá zásuvka, nie iba pod 768 px); zásuvka sa pri otvorení neposúva na aktuálny konfigurátor | zásuvka je pod 1 024 px tá istá – na tablete má ten istý problém; menu začína navrchu (krížik má focus) |
| a-C5 | oznam po zmene a veta iba pri prvom príchode | po vynútenej zmene idú Zákazky s `?heslo=nastavene` – riadok stavu „Heslo je nastavené. Začnite tlačidlom Nová zákazka.“ (Čitateľ iba „Heslo je nastavené.“), parameter sa hneď odstráni z adresy. „Prvý príchod“ = príchod hneď po nastavení hesla (aj po resete); pri návrate na inú stránku (`spat`) oznam nie je | bez migrácie nevie aplikácia, či sa človek prihlásil prvýkrát; po resete je veta neškodná |
| b-C9 | „Otvoriť menu“ | aj krížik v zásuvke „Zavrieť menu“ | „Zavrieť ponuku“ by ostalo zmätočné |

Mimo územia (najmenej, ako sa dalo): `proxy.ts` (server action bez cookie), `lib/data/pritomnost.ts` a
`lib/data/spolocne.ts` (nepresmerovať), `lib/operacie/protokol.ts` (`neprihlaseny`), `lib/sprava/akcie.ts` (typ
dôvodu), `app/(rozpocet)/layout.tsx` (`RamProvider email`, `vzor`), `app/(rozpocet)/zakazky/page.tsx` (`spravca`),
`app/(rozpocet)/sprava/pouzivatelia/page.tsx` (`adresaAplikacie`), texty „správca“ v územiach B2 – B4 a route handleroch,
E2E pomôcky `e2e/priprava/k4.ts`, `k4-nastavenia.ts` (Menu) a existujúce testy s novými slovami.

### Odchýlky pri stavbe – B2

- **a-A1 – druh a čo sa hlási.** Druh miestnosti = rovnaká sada značiek (Kúpeľňa 2 zo šablóny Kúpeľňa). Hlási sa iba vec,
  ktorú do prvej miestnosti dalo kritérium značky (`{ znacka }`); vec podľa okna, „ktorákoľvek“, návrhu („do každej
  miestnosti s oknom“) či výberu miestností nie – tie miestnosti rozhodla definícia sama. Kontrola pred odoslaním ráta zo
  stavu volieb (vec je v prvej miestnosti druhu, ďalšia miestnosť toho druhu ju nemá), nielen zo štartu.
- **a-A1 – tichý bod.** V Kontrole je to tichý bod s činom (ako prenesenie DPH), nebrzdí „Ponuka je pripravená“ – vec iba
  v prvej kúpeľni môže byť zámer (R3, otázka pre zadávateľa) a bod by inak nikdy nezmizol.
- **a-A1 – vety bez skloňovania mien miestností.** Karta pred ťukom „Kúpeľňa 2 a WC 2 nedostanú nič – štart dáva veci iba
  do prvej miestnosti rovnakého druhu“, oznam po ťuku „… nedostali nič – …“ (jedna miestnosť „Do miestnosti Kúpeľňa 2 sa
  nepridalo nič – …“ – rod mena nepoznáme). Tlačidlo „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ (nie „do Kúpeľne
  2“). Keď štart miestnosti niečo iné dal (radiátor podľa okna, plochy 09), veta povie „… to, čo Kúpeľňa a WC“ namiesto
  „nič“. Panel Agent pri štarte frázou povie tú istú vetu, čin „Pridať to isté“ má iba oznam a Kontrola.
- **a-A1 – oznam s dvoma činmi.** `Hlasenie.dalsia` v `components/ui/RiadokStavu.tsx` (spoločný prvok mimo územia – nové
  voliteľné pole; bez neho sa oznam nemení).
- **a-B1 – „Konfigurátor …“.** „Konfigurátor Stavba – práca nepôjde do ponuky ani PDF (-9 346,59 €) · položky ostávajú
  uložené“ a „Konfigurátor Stavba – práca je znova v ponuke (+9 346,59 €)“ – so slovom „Konfigurátor“, aby sloveso
  sedelo aj pri Okná, Dvere, Svietidlá (množné číslo); mínus „-“ ako všade (`rozdielEur`). Oznam iba pri konfigurátore
  s položkami (výber v novej zákazke ostáva bez oznamov). „Zrušiť výber“ bez zmeny. V Ponuke je oznam obchodu pri spodku
  okna (`ohlas` – pri 390 ho vidno aj pod tabuľkou) a Vrátiť je krok späť.
- **a-B2.** Text „2 nové bez ceny – Kurenársky materiál, Zrkadlo Float s opracovaním · 46 pôvodných bez ceny“ iba
  v module s pôvodnými položkami a novými bez ceny, inak ostáva „N položiek bez ceny“; skok „Doplniť“ ostáva na prvú
  položku s problémom v poradí modulu. Oznam „… teraz je v ponuke dvakrát“ pri dlaždiciach, skupinách 02 a veciach, nie pri
  kartách volieb (05, 09 – zhoda podľa voľby karty by nebola istá); viac zhôd = „(2 položky)“ namiesto množstva.
- **a-B3.** Čip druhu = názov šablóny, keď sadu značiek má jediná šablóna („Kúpeľňa“, „Spálňa“), inak značky ľudsky
  („Izba“); šablóna bez značiek (Chodba, Komora) je „nijako“. „nijako“ si pamätá iba obrazovka (bez značiek = nič
  zvolené). Ktoré miestnosti by štart s druhom zobral, sa ráta ako v k22 (druhy ručnej miestnosti – izby), inak by sa veta
  objavila aj pri kúpeľni. „Druh nastavíte vo Výmerách“ raz za vetami (karta, oznam, Dvere, panel Agent); voľba je aj
  v editore miestností konfigurátora.
- **a-B4.** „Upraviť“ v zbalenom riadku je to isté tlačidlo ako „Upraviť miestnosti“ (prístupný názov celý) a otvorí editor,
  nie iba štítky; štítky ostávajú čítačke. Čitateľ má „Ukázať“ (rozbalí štítky).
- **a-B7.** „Nie pri krátkom názve (≤ 4 znaky) a nie pri slove dlhšom o viac ako 2“ je jedno pravidlo rozdielu dĺžky
  (najviac 2 znaky) – doslovný zákaz krátkych názvov by pokazil „izby – izba“ a „celého – celý“ (Čo funguje dobre).
  Veta „Penetrácia je v dlaždici Materiál na stierkovanie – zmeníte ju tam.“ (mená dlaždíc sa neskloňujú – ako „… je
  v dlaždici … – pridajte ju tam“ v Zvyčajne aj); viac dlaždíc – iba zapnuté, inak všetky; Otvoriť = odkaz na krok.
- **b-B3.** Obsah z dlaždíc = zapnutá dlaždica alebo vlastná dlaždica (práca, materiál, položka) – **to isté pravidlo ako
  editor** (`maObsahZDlazdic` v `lib/sprava/definicia/podoba.ts`, B3; šev s koordinátorom), na strane zákazky
  `bezObsahuZDlazdic` v `lib/konfigurator/dynamicky/podoba.ts` (po zlúčení môže volať tú istú funkciu). Zadanie písalo, že
  vlastné položky obsah nie sú – konfigurátor s vlastnou položkou tak ostáva na svojej podobe (nič sa nestratí). Strážca
  dovolí prechod na inú revíziu toho istého modulu, keď je konfigurátor bez obsahu pred zmenou alebo po nej (prvá zmena,
  „Začať odznova“, jeho Vrátiť). „Začať odznova“ zmaže aj vlastné položky ako doteraz. Skript agenta na serveri berie
  pripnutú podobu ako doteraz.

## 4. Nálezy prechodu očami a čo sa opraví

Plné znenie (čo človek vidí, príčina `súbor:riadok`, snímky): `K24/p/NALEZY.md` (a-) a `K24/p2/NALEZY.md` (b-).

| č. | čo | rozhodnutie | balík |
|---|---|---|---|
| a-A1 | štart „kompletnej“ kúpeľne vybaví iba prvú Kúpeľňu a WC, Kúpeľňa 2 a WC 2 ostanú potichu prázdne | karta, oznam a Kontrola ich menujú, „Pridať to isté aj do …“ s Vrátiť (R3) | B2 |
| a-A2 | VZOR je obyčajná zákazka, rozpočtár ho smie archivovať, ranné skúšanie ide do každej kópie | označenie, pás, archivácia iba správcovi (R5) | B1 |
| a-A3 | koniec prihlásenia: ťuk hodí na prihlásenie, zmena sa stratí bez slova | chyba namiesto presmerovania, zmeny podržať, prihlásenie v novej karte s dôvodom (R4) | B1 |
| a-B1 | vypnutie 01 povie iba „54 položiek ostáva uložených“, zapnutie nič, pri 390 bez sumy | oznam „nepôjde do ponuky ani PDF (−X €)“ a „znova v ponuke (+X €)“ s Vrátiť v kroku 1 aj Ponuke | B2 |
| a-B2 | dlaždica s položkou, ktorá už je medzi pôvodnými, dá druhý riadok bez slova; Kontrola ju schová medzi 48 starými | oznam „už je medzi pôvodnými – teraz je v ponuke dvakrát · Vrátiť“; Kontrola oddelí bez ceny pridané od pôvodných | B2 |
| a-B3 | „… nemajú druh miestnosti“ na 8 kartách, druh sa nedá nastaviť | voľba druhu pri vlastnej miestnosti, kratšia veta (R6) | B2 |
| a-B4 | 390: 14 štítkov miestností zaberie prvú obrazovku každého konfigurátora | pod 768 px jeden riadok „14 miestností · 131,3 m² · Upraviť“ | B2 |
| a-B5 | blok s dočasným heslom bez adresy aplikácie, ťažká veta | adresa z `APP_URL`, „Kopírovať prihlásenie“, jednoduchá veta (R9) | B1 |
| a-B6 | opakovaného klienta treba písať znova | našepkávanie klientov z predošlých zákaziek firmy s kontaktmi; zmena vo všetkých zákazkách sa nerobí | B1 |
| a-B7 | „zmeň penetráciu na hĺbkovú“ → „V konfigurátore nie je: PUR pena.“ | voľná zhoda nie pri krátkom názve a veľkom rozdiele dĺžky; súčasť povie, kde ju zmeniť | B2 |
| a-C1 | rola nového používateľa predvybraná „Rozpočtár“ | bez predvoľby (R9) | B1 |
| a-C2 | „Aké sú výmery bytu?“ pri dome | nadpis „Aké sú miestnosti a výmery?“; texty definícií sa nemenia (R1) | B2 |
| a-C3 | „Admin“, „administrátor“, „správca“ | všade „správca“ (R9) | B1 |
| a-C4 | 390: zásuvka so zoznamom 18 konfigurátorov, tiché „a ďalších 13“ | na telefóne zoznam bez pevnej výšky alebo „a ďalších 13“ ako tlačidlo | B1 |
| a-C5 | vynútená zmena hesla chce dočasné heslo znova, po zmene nič nepotvrdí | vysvetlenie pri poli, oznam po zmene (R9); dočasné heslo ostáva povinné (bezpečnosť) | B1 |
| b-A1 | pás návrhu „Stavba – práca je parapety“ pri bidete (predoznačený zdroj, veta ostane stará) | zdroj bez predvoľby, veta ide za výberom, kým ju správca neprepíše (R7) | B3 |
| b-A2 | v PDF „Riadok – WC“ po premenovaní riadku, nápoveda sľubuje názov z cenníka | riadok bez názvu sa nepridá, názov riadku v rozpočte ide za názvom, nápoveda pravdivá (R7) | B3 |
| b-A3 | zmazať ide aj sekcia, ktorú používa dlaždica – v PDF novej zákazky ostane na konci | nezmazať, menovať, kto ju používa, aj na serveri (R7) | B4 |
| b-A4 | „Neaktívna sekcia sa nedáva do nových zákaziek“ – v novej zákazke je, iba na konci | pravdivá veta a zoznam dlaždíc, ktoré do nej posielajú riadky (R7) | B4 |
| b-A5 | skript zo Zvyklostí v novej zákazke nič nepridá (položky riešia dlaždice) | Zvyklosti nenavrhnú skript z položiek dlaždíc (R7) | B4 |
| b-B1 | výber položky cenníka ukáže cenu iného konfigurátora, v ponuke 2 ceny | pri položke iného konfigurátora jeho meno a cena „tu“, vlastné navrchu | B3 |
| b-B2 | miesto prvého kusu predoznačí značku „chodba“, kódy značiek | bez predvoľby, ľudské názvy (`nazovZnacky`) (R7) | B3 |
| b-B3 | rozpracovaná zákazka nedostane novú dlaždicu ani po „Začať odznova“ | prázdny konfigurátor = najnovšia podoba; editor menuje zákazky na starej (R8) | B2 · B3 |
| b-B4 | import neprijme konfigurátor „09“ | číslo 01 – 18 aj „09 Názov“; hláška povie, čo napísať | B4 |
| b-B5 | nové položky s budúcim „Platí od“ sú dnes bez ceny, náhľad to nepovie | náhľad: „od 1. 1. 2027 nákup X, predaj Y – dovtedy bez ceny“ | B4 |
| b-B6 | zmazaná dlaždica sa po ďalšom kroku nedá vrátiť | nerobí sa (R1); oznam kroku zjednotiť s dlaždicou | B3 |
| b-C1 | nový krok „Nový krok“ / „Nový krok?“, dlaždica „Nová práca“, riadok „Riadok“ | názvy prázdne a povinné (R7) | B3 |
| b-C2 | nula v „V balení“ / „Počet na kus“ hlásená iba v pätke technicky | pri poli tou istou vetou, v pätke ľudsky | B3 |
| b-C3 | upozornenie na „{volby}“ pri veci bez volieb | iba pri parametri s voľbami | B3 |
| b-C4 | predpoklady rýchlych štartov ako jeden odstavec z malých písmen | zoznam pod štartom | B3 |
| b-C5 | nová veličina predvyplnená „Strop – ako podlaha“, „Vždy“ | bez predvoľby (R7) | B3 |
| b-C6 | surový CSV dodávateľa: „chýba stĺpec Názov“ bez zoznamu nájdených | vymenovať nájdené stĺpce, aliasy „Názov tovaru“, „Zľava %“ | B4 |
| b-C7 | chybný riadok zhodí aj platný zdvojený, „nezáporné číslo“ | zdvojenie iba medzi platnými, ľudská veta | B4 |
| b-C8 | Platiteľ DPH vypnutý zmení rozpracované ponuky o 23 %, Správa nepovie koho | „Platí hneď pre N rozpracovaných zákaziek: … · Vrátiť“ | B4 |
| b-C9 | ☰ na telefóne sa volá „Ponuka“ ako krok 4 | „Otvoriť menu“ | B1 |
| b-C10 | logo WebP odmietnuté, obrázok cenníka WebP berie | prijať WebP, ak ho vie previesť existujúci nástroj bez novej závislosti; inak veta „uložte ho ako PNG“ | B4 |

**Pre zadávateľa (pribudne k otázkam k17, k19 – k23):**

- a-A1 – má štart „kompletnej“ kúpeľne / zdravotechniky ísť do každej kúpeľne a WC (a čo práčka, bojler)?
- a-A2 – smie rozpočtár meniť VZOR? Má „Zo vzoru“ brať rozpracovaný stav, alebo uloženú verziu vzoru? Dve dlaždice
  bez ceny („Kurenársky materiál“, „Zrkadlo Float s opracovaním“), ktoré zapol 1. 12. ráno, sú vo VZOR-e druhý raz
  popri pôvodných položkách – nechať, alebo odobrať?
- a-B6 – klient firmy ako jeden záznam (zmena telefónu vo všetkých zákazkách)?
- a-C2 – „celý byt“ v textoch definícií (aj v PDF) zmeniť na „všetky miestnosti“?
- b-B3 – má rozpracovaná zákazka s obsahom dostať ponuku „Prejsť na novú podobu“?
- b-B6 – stačí Vrátiť hneď po zmazaní dlaždice, alebo obnova z Histórie?

## 5. Fáza C – šev balíkov, bezpečnosť server actions a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k24`, B1 – B4, HEAD 3e73731) prešiel ako celok: brány, bezpečnosť server actions (sken, test,
živá skúška), šev balíkov v prehliadači nad testovacou DB (dom s Kúpeľňou, WC, Kúpeľňou 2, WC 2, Šatníkom a Technickou
miestnosťou; dve zákazky s prázdnym a plným 01 pre podobu; stará zákazka so Šatníkom bez druhu; VZOR; tri odoslané kópie
VZOR-u a skript zo zvyklosti spred k24; nový rozpočtár), pri 1 440, 1 024 a 390 px, svetlý aj tmavý, a celá sada E2E
pri troch šírkach. Opravené najmenšou zmenou:

| Šev | Čo | Prečo |
|---|---|---|
| bezpečnosť – stráž v každej akcii | DB test `lib/auth/server-akcie.db.test.ts` prejde **všetky** moduly so `'use server'` (17 súborov, 147 funkcií – aj tie, ktoré pribudnú) a každú zavolá ako server action bez cookie, s neplatnou cookie, so zmazanou reláciou a s dočasným heslom: odmietnutie bez dát a bez výnimky, stráž (čítanie hlavičiek) pred prvým dotazom do DB, obsah všetkých tabuliek bez zmeny. Živá skúška našla **10 akcií, ktoré pri skončenom prihlásení vyhodili `ChybaPrihlasenia` – HTTP 500** (bez dát, DB bez zmeny): zoznamy a detail (zákazky, klienti, verzie, história, detail zákazky) teraz vrátia prázdny výsledok (`pouzivatelAleboNic` v `lib/auth/straz.ts` – stránka presmeruje ako doteraz), akcie s odpoveďou (aktivovať zákazku a verziu, porovnanie, VIES, AI) vetu o prihlásení | proxy od B1 pustí server action bez cookie k stráži – kontrolu drží iba stráž; výnimka server action = HTTP 500 a v prehliadači všeobecná chyba |
| 2 – koniec prihlásenia × Správa a agent | pomocníci Správy (`sRolou` v `lib/data/sprava/pristup.ts`), agenta (`sPravom`) a Zvyklostí (`admin`) volajú `pouzivatelAkcie` (`lib/data/spolocne.ts`, doterajší `pouzivatelZapisu` zápisu) – editor, import a údaje firmy povedia „Prihlásenie skončilo – prihláste sa znova.“, rozpísané ostane; po prihlásení v inej karte to isté „Uložiť“ uloží. AI (`HLASKY.neprihlaseny`) a náhľad ponuky tou istou vetou | výnimka by v Správe skončila všeobecnou chybou alebo chybovou obrazovkou; „Obnovte stránku“ (AI) by zahodilo neuložené zmeny |
| 1 – podoba (B2 × B3) | jeden zdroj pravidla `maObsahZDlazdic` v `lib/konfigurator/dynamicky/podoba.ts` (`bezObsahuZDlazdic` je jeho opak, editor ho z `lib/sprava/definicia/podoba.ts` vyváža ďalej); **skript agenta na serveri** pri konfigurátore bez obsahu z dlaždíc berie a uloží najnovšiu aktívnu podobu (`definiciaModulu` + `vPodobe` v `lib/agent/spustenie.ts`, ceny `cenyDefinicii` v `lib/data/agent/spustenie.ts`) – ako obrazovka a „Začať odznova“ | B2 skript nechal na pripnutej podobe – štart, ktorý pribudol v novej podobe, by skript preskočil, hoci obrazovka ho ukazuje |
| 4 – dve kúpeľne × panel Agent | štart frázou v paneli, ktorý dal veci iba do prvej miestnosti druhu, má vo výsledku čin „Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“ (`VysledokAgenta.cin`, ten istý `chybajuceVDruhu` + `pridajToIste` ako oznam a Kontrola) – jedna zmena s Vrátiť, kým je krok výsledku posledný, iba pri úpravách | B2 odchýlka (veta bez činu); `pridajToIste` nedá nič tam, kde vec už je – bez rizika |
| 8 – 05 Podlaha pri 390 | pás prepojenia (k16) pod 768 px pri viac ako 3 miestnostiach ukáže „V Stavbe – práca sa kladie plávajúca podlaha v 6 miestnostiach (59,64 m²).“ (`PasPrepojeniaPohlad.kratko`, `MAX_MIEN_PASU`); celá veta ostáva čítačke (`max-md:sr-only`) ako zbalený pás miestností a-B4. Pás je o dva riadky nižší (107 px namiesto 147 px), prvá karta 05 v dome s 11 miestnosťami začína pri spodnej lište (716 / 719 px, predtým 756) | zoznam miestností zaberal prvú obrazovku; výstup sa nemení |
| 9 – oznam vypnutia (pokyn koordinátora) | rozdiel v ozname vypnutia a zapnutia s typografickým mínusom „−“ (U+2212) ako vety agenta – `rozdielOznamu` v `lib/pohlady/vyber.ts` (krok 1 aj Ponuka); čítanie čísel (`parseNum`) a výstup PDF / XLSX bez zmeny | B2 písal „-“ (ASCII) |

**Overené bez zmeny:**

- **1 – podoba:** krok „C Upratovanie“ pridaný v editore od nuly → veta „Starú podobu si nechá zákazka C Podoba plná – v
  konfigurátore už niečo má. …“; rozpočtár: prázdny 01 nový krok má (prvá zmena uloží aktívnu podobu – DB), plný nie,
  „Začať odznova“ ho dá („Všetko odobraté · Vrátiť“), Vrátiť vráti voľby aj starú podobu (DB). Uzamknutú verziu stráži
  `podobaKonfiguratora` (`upravy`) a jednotkové testy B2.
- **2 – koniec prihlásenia (relácia zmazaná v DB počas práce):** 390 – štart 03 a „Pridať to isté“ → lišta „Prihlásenie
  skončilo – zmeny sa neuložili · Prihlásiť sa“, príkaz agentovi (bez AI aj na AI) → „Prihlásenie skončilo – prihláste
  sa znova.“, „Prihlásiť sa“ → nová karta s dôvodom a e-mailom, po prihlásení sa sama zavrie, návrat → „Uložené“, v DB
  Umývadlo aj v Kúpeľni 2. 1 440 – editor (nový krok), údaje firmy (Platiteľ DPH) a náhľad importu povedia vetu, panel
  ostane otvorený s rozpísaným, po prihlásení v inej karte sa to isté „Pridať krok“ / „Uložiť údaje firmy“ uloží.
- **3 – „správca“:** viditeľný text aj `aria-label` / `title` / `placeholder` 25 obrazoviek (Správa celá, Účet, Zákazky,
  zákazka, panel Agent, prihlásenie) za správcu, rozpočtára aj Čitateľa – „admin“ iba v mene testovacieho používateľa
  „E2E Admin“ (dáta). Interný kód roly ostáva.
- **4 – dve kúpeľne × Kontrola × Čitateľ:** karta a oznam 03 aj 09, „Pridať to isté“, Vrátiť, tichý bod Kontroly s tým
  istým činom a po ňom zmizne (E2E `k24-b2`); Čitateľ (1 440 aj 390) – Ponuka bez „Pridať to isté“, karty štartov
  neaktívne.
- **5 – sekcie × editor:** dlaždica „C Záverečné upratanie“ založená v editore so sekciou „C Upratanie stavby“ → editor
  sekcie bez Zmazať, veta „Dlaždica „C Záverečné upratanie“ posiela riadky do tejto sekcie – zmeňte jej sekciu
  v Dlaždiciach a voľbách. · Otvoriť Dlaždice a voľby“, deaktivácia ju vymenuje; **PDF novej zákazky po deaktivácii**
  (pdftotext): sekcia „C Upratanie stavby“ s riadkom dlaždice za sekciami 01 – ako hovorí veta.
- **6 – Zvyklosti × skript:** po „Prepočítať“ 4 návrhy (Stavba – materiál, Batérie / sanita, Svietidlá, Vstavaný
  nábytok), Kovovýroba nie; detail skriptu spred k24 „Tieto položky dávajú dlaždice – v nových zákazkách ich skript
  nepridá.“; ten istý skript v zákazke z panela „Skript nič nepridal. Pôvodné položky, ktoré riešia dlaždice, som
  nepridal: Zrkadlo (Zrkadlo), RÁM PRE ZRKADLO (Kovový rám zrkadla) a HÁČIKY (Háčiky a vešiaky) – chýbajúce dlaždice
  pridajte tam.“ – hovoria to isté.
- **7 – druh vlastnej miestnosti:** 17 „Do každej izby“ – „Šatník a Technická miestnosť nemajú druh …“ → druh Šatníka
  „Spálňa“ (oznam s Vrátiť, DB `["izba","spalna"]`) → veta už iba o Technickej, štart dá klimatizáciu aj do Šatníka (DB),
  Kontrola menuje Šatník medzi miestnosťami s klimatizáciou; Vrátiť druhu vráti `[]`; stará zákazka so Šatníkom bez druhu
  ostala bez zmeny (`[]`).
- **8 – vzor × pásy pri 390:** pás vzoru (jeden tichý riadok) v kroku 1 VZOR-u nad nadpisom, oznam vypnutia pri spodnej
  lište viditeľný; zbalený pás miestností (a-B4) v jednom riadku.
- **9 – oznam vypnutia × Ponuka × Vrátiť:** VZOR krok 1 aj Ponuka (1 440 svetlý, 390 tmavý): „Konfigurátor Stavba –
  práca nepôjde do ponuky ani PDF (−8 893,59 €) · položky ostávajú uložené · Vrátiť“, oznam v okne; Ponuka 66 131,21 →
  57 237,62 € (rozdiel sedí), Vrátiť vráti; zapnutie „… je znova v ponuke (+8 893,59 €)“; v 02 „Zrkadlo Float
  s opracovaním už je medzi pôvodnými položkami (4,02 m²) – teraz je v ponuke dvakrát · Vrátiť“, Kontrola „1 nová bez
  ceny – Zrkadlo Float s opracovaním · 46 pôvodných bez ceny“.
- **10 – logo WebP:** zostavený server (`.next/standalone`, `PLAYWRIGHT_BROWSERS_PATH=/srv/macguyver/browsers` – to isté
  ako systemd jednotka `macguyver@.service` a PDF) – „Logo je uložené.“, náhľad `data:image/png`. Prevod beží cez
  `vykresliPng` (`lib/export/pdf/prehliadac.ts`) – ten istý prehliadač ako PDF ponuky; bez Chromia by ani PDF nešlo
  a logo povie „Logo vo formáte WebP uložte ako PNG alebo JPG (napríklad v Skicári).“ (pravdivé – PNG a JPG sa
  nekonvertujú).
- **11 – Čitateľ:** Výmery bez voľby druhu, 03 bez aktívnych štartov a „Pridať to isté“, bez „Prihlásiť sa“, detail
  zákazky bez úprav klienta, Správa → Firmy „Nemáte oprávnenie“.

**Živá skúška stráže** (zostavený server, `K24/c/skripty/ziva-straz.mjs`): POST s hlavičkou `Next-Action` na všetkých
138 akcií, ktoré prehliadač pozná (`server-reference-manifest.json`), bez cookie aj s neplatnou cookie – 133 × „Prihlásenie
skončilo – prihláste sa znova.“, 5 × prázdny zoznam / `null`, **žiadne HTTP 500 ani dáta**; neplatné ID akcie 409 „Server
Action unavailable.“; cudzí pôvod 403 „Požiadavka z cudzieho pôvodu bola odmietnutá.“ (kontrola pôvodu v `proxy.ts`
ostáva pred stráží); odtlačok všetkých tabuliek pred a po rovnaký.

**Ostalo vedome (známe hranice):**

- Formuláre Správy pri skončenom prihlásení nemajú odkaz „Prihlásiť sa“ (má ho iba lišta zákazky) – správca sa prihlási
  v inej karte sám a uloží znova; rozpísané ostane.
- 05 Podlaha pri 390 v dome s pásom prepojenia: prvá karta začína pri spodnej lište (pás je o dva riadky nižší); celú
  kartu nad lištu by dostala iba zmena rozloženia kroku.
- Id kroku a dlaždice založených v editore od nuly je technické („k“, „d“, „k2“ …) – názov sa pri založení ešte nepozná
  (R7 – bez predvoleného názvu); človek ho vidí iba v adrese (`?krok=k`).
- Skript zo zvyklosti v zákazke opakuje meno, keď sa dlaždica volá ako položka („Zrkadlo (Zrkadlo)“ – veta k22).

**Merania:** pozri `docs/ODCHYLKY.md` „Kolo k24“.
