# Odchýlky aplikácie od dizajnu – záverečná kontrola

Stav k 12. 11. 2026, vetva `zaver` (z `main` fcb619e). Merané na builde z commitu b03e065 – posledná zmena kódu vetvy, ďalšie commity menia iba dokumentáciu. Zapracované je predchádzajúce kolo (vetva `kontrola`, build bb675a4); čo som v záverečnom kole znova nemeral, je pri tom uvedené. Zadanie: PROMPT bod 9 (vizuálna kontrola, Lighthouse) a 3.10 (prístupnosť).

## Ako sa porovnávalo

- **Aplikácia:** zostavená verzia (`build` + `start`) na `127.0.0.1:3328`, testovacia DB so vzorovou zákazkou (`e2e/priprava`), prihlásený rozpočtár, AI mock.
- **Referencia:** prototyp vykreslený pôvodným runtime (`tools/dc-render`, `:3329`). Snímky prototypu sú **na pixel zhodné** s `docs/dizajn/screens-referencia/pokoj/` (Main, Stavba, Rozcestnik-tmavy, Rozcestnik-1024, Stavba-390, Zhrnutie – 0 rozdielnych pixelov), tmavý režim pri 1024 a 390 px je vyrobený tým istým postupom (`theme=dark`). Geometriu spodných kariet Stavby som v záverečnom kole meral priamo v prototype (DOM), nie zo snímky.
- **Nastavenie ako `snimky.mjs`:** okno šírky artboardu, DPR 1, `prefers-reduced-motion: reduce`, okno natiahnuté na prirodzenú výšku obsahu (pri prekrytí horný okraj + výška obsahu).
- **Po blokoch:** lišta, hero, „Zostáva doriešiť“, filtre, každá skupina dlaždíc a jej hlavička; v prekrytí tlačidlo „Rozcestník“, každý blok `[data-rise]` (hlavička modulu, lišta, výmery, každá sekcia, spodné karty), FAB, detail riadku, panel asistenta, paleta. Pixelovo (pixelmatch, prah 0,1) a okom (výrezy vedľa seba).
- **Záverečné kolo:** všetkých 32 snímok aplikácie (rozcestník 1440 / 1024 / 390 v oboch režimoch aj s paletou a focusom dlaždice, Stavba so všetkými stavmi, Zhrnutie, Výmery, Zákazky, Sprievodca) som porovnal s prototypom a výsledok blok po bloku s výsledkom predchádzajúceho kola. **Bez zmeny:** rozcestník (každý blok, rozmery stránok), Zhrnutie, Výmery, Zákazky, sprievodca bez plánu, náhľad Pre klienta, výsledok príkazu asistenta. **Zmenila sa** iba Stavba (spodné karty – R48, sekcia 03 – duchový riadok) a plán sprievodcu (upozornenia – R48); všetko je v tabuľkách nižšie.
- **Výsledok jedným riadkom:** všetky bloky, ktoré nezávisia od dát, sú **na pixel zhodné** (0,00 %; pri blokoch posunutých nadol najviac 0,03 % – iba bodky podkladu, ktorých mriežka sa posunula s blokom) pri 1440 / 1024 / 390 px vo svetlom aj tmavom režime: horná lišta, hero (suma, štítky, pás a legenda skupín, obrázok makety), hlavička konfigurátora so súčtami, lišta Stavby, zbalené sekcie, Termín, detail riadku (Nákup + prirážka), náhľad Pre klienta (okrem 3 čísel nižšie), paleta Ctrl K (prázdna aj s dopytom, aj 390 px tmavý), focus dlaždice. Každý zostávajúci rozdiel je nižšie.
- **Rozmery stránok (prototyp → aplikácia):** rozcestník 1440: 3 252 → 3 381 px, 1024: 3 696 → 3 909 px, 390: 5 204 → 5 485 px; Stavba 1440: 3 524 → 3 442 px, 1024: 3 660 → 3 494 px, 390: 7 510 → 7 262 px (rovnaké v tmavom režime); sprievodca s plánom 1440: 1 510 → 2 247 px. Príčiny sú v tabuľke (karta „Zostáva doriešiť“, pätička, duchové riadky, nové prvky R48).

## Opravené pri kontrole

| Obrazovka | Šírka | Režim | Rozdiel | Oprava |
|---|---|---|---|---|
| Stavba – panel asistenta | všetky | oba | `<aside role="dialog">` (Main:750): rola `dialog` na `<aside>` nie je povolená (axe `aria-allowed-role`) | `<section role="dialog">` – vzhľad bez zmeny, `<header>` panela ostáva mimo landmarku „banner“ |
| Konfigurátory 1 – 18, Zhrnutie – hlavička modulu | všetky | oba | `<header>` mimo sekčného obsahu = druhý „banner“ vnorený v prekrytí (axe `landmark-banner-is-top-level`) | `<header role="none">` |
| Sprievodca (Termín), Stavba – Termín „Dátumy“ | všetky | oba | tlačidlo kalendára v poli dátumu dostane focus Tabom bez akéhokoľvek obrysu (pole má vtedy iba `:focus-within`; rovnako v prototype) – WCAG 2.4.7 | `input[type=date]:focus-within` má rovnaký obrys ako `:focus-visible` |
| Nastavenia (karta Rozpočty) | 1024 (všade, kde sú karty v 2 stĺpcoch) | oba | polia „Sadzba DPH“ a „Minimálna prirážka“ sa pri Tabe posunuli celé pod lepiacu lištu (top 4 px) – WCAG 2.4.11 | `scroll-padding-top` 72 px (pod 768 px 124 px) na koreni |
| Používatelia | všetky | oba | odkaz „Nastavenia“ v texte „Nastavenia · iba administrátor“ mal farbu textu a bol bez podčiarknutia (WCAG 1.4.1) | podčiarknutý |
| Rozcestník – dlaždice (19), Zhrnutie – riadky tabuľky (18) | všetky | oba | axe `label-content-name-mismatch` (WCAG 2.5.3, úroveň A): `aria-label` z dizajnu („1 Stavba – práca, predaj 8 893,58 € bez DPH, 4 bez ceny, podiel 13,4 %“) neobsahoval viditeľný text | R44: `aria-label` vynechaný, prístupný názov = viditeľný text v jeho poradí. Dlaždica: „01 13,4 % zákazky Stavba – práca 8 893,58 € 4 bez ceny“; dlaždica Zhrnutie: „Súhrn zákazky Zhrnutie Spolu bez DPH 66 131,21 € s DPH 81 341,39 € · zisk 10 659,20 €“; riadok Zhrnutia pri 1440 px „1 Stavba – práca 7 411,32 € 8 893,58 € 1 482,26 € 20,0 % 13,4 %“, pri 1024 px „1 Stavba – práca 8 893,58 € 1 482,26 € 13,4 %“, pri 390 px „Stavba – práca 8 893,58 € 13,4 %“ (skryté stĺpce sa nečítajú). Overené v strome prístupnosti Chromia (CDP) aj v E2E; vzhľad bez zmeny (snímky blok po bloku rovnaké ako pred opravou) |
| Konfigurátory, Zhrnutie – prekrytie | všetky (axe hlásil iba pri 390) | oba | pri otvorenom prekrytí strom prístupnosti nemal **žiadny** landmark `main` (rozcestník pod prekrytím je `inert`, prekrytie malo rolu `region`) – pri každej šírke. Axe (`landmark-one-main`, best-practice) to hlásil iba pri 390 px: pri 1440 a 1024 px považoval prekrytie za modálne okno (heuristika `isModalOpen` hľadá prvok vo všetkých 5 bodoch na 12,5 % a 87,5 % okna; pri 390 × 900 leží horný bod na 112 px ešte v lište, prekrytie začína na 116 px) | prekrytie má rolu `main` (s názvom modulu), klon prekrytia počas zbalenia je `aria-hidden` a už bez roly. Počet `main` v strome prístupnosti (CDP) aj v DOM v **každom snímku** otvárania (klik, Enter), zatvárania (tlačidlo „Rozcestník“, Esc, Späť v prehliadači) a prepnutia modulu riadkom Zhrnutia: 1 pri 1440 × 900 aj 390 × 844. Vzhľad bez zmeny |

Vizuálnu chybu typu (a) – iné triedy, rozostupy, texty alebo poradie prvkov oproti `Main.dc.html` – som nenašiel.

## Ostáva – zámerné (rozhodnuté v ANALYZA alebo dané dátami)

| Obrazovka | Šírka | Režim | Rozdiel | Dôvod |
|---|---|---|---|---|
| Rozcestník – „Zostáva doriešiť“ | všetky | oba | 7 modulov (1, 2, 4, 9, 10, 13, 17) namiesto 4, „11 z 18“ namiesto „14 z 18“, kruh 11/18; karta vyššia o 52 px (1440), 136 px (1024), 204 px (390) a všetko pod ňou je o toľko nižšie | R8 – počty počíta engine z dát |
| Rozcestník – „Zostáva doriešiť“ | všetky | oba | texty „46 položiek bez ceny“, „6 položiek bez ceny“ namiesto „20 bez ceny“, „3 bez ceny“ | R8 – prototyp má plný tvar „N položky bez ceny“ iba pri vypočítanom module 1 (Main:1504), aplikácia počíta všetky moduly |
| Rozcestník – filtre | všetky | oba | Rozpracované 7, S upozornením 7, Hotové 11 (prototyp 4 / 4 / 14) | R8 |
| Rozcestník – dlaždice 2, 4, 9, 10, 13 | všetky | oba | odznaky „46 bez ceny“, „1 bez ceny“, „2 bez ceny“, „2 bez ceny“, „6 bez ceny“ namiesto „20 bez ceny“, „Hotové“, „Hotové“, „Hotové“, „3 bez ceny“ | R8 |
| Rozcestník – nástup | 1440 × 900 | – | prvá skupina dlaždíc sa vysunie až poistkou po 1,2 s (v prototype hneď) | dôsledok R8: skupina začína na 888 px, teda pod hranicou výrezu − 40 px (860 px); pravidlo Main:1264–1272 je rovnaké |
| Všetky obrazovky – pätička | všetky | oba | „Prihlásený: … · Môj účet · (Nastavenia) · Odhlásiť sa“ pod obsahom (+77 px) | R20 (účet a odhlásenie dizajn nemá) |
| Stavba – r25 „Penetrovanie stien murárske práce“ | všetky | oba | naviazané na Plochu stien – bez „ručne prepísané“ a „vrátiť väzbu ↔ Plocha stien“ (riadok o 16 px nižší); čip Plocha stien „5 položiek“ namiesto „4 položky · 1 prepísaná“ (čip užší) | R1, R2 – vzorová zákazka = Excel |
| Stavba – r42 „Doprava odvoz odpadu“ | všetky | oba | bez štítku „pevná predajná cena“, predaj / MJ vypočítaný (tenký obrys), detail v režime „Nákup + prirážka“ s „Prirážka (zdedená z modulu)“ | R1 |
| Stavba – duchové riadky AI | všetky | oba | pri načítaní 0 duchových riadkov, krátko po otvorení (hľadanie cien bez AI v katalógu a histórii, `/api/ai/navrhy-cien`) 1: „Osadenie interiérových dverí“ s cenou z katalógu v sekcii 03 (prototyp 3: r28 s 35,00 €/ks, r40 a r41 so zástupnými textami); sekcia 02 nižšia o 48 px, 03 o 98 px (1440). Snímka predchádzajúceho kola vznikla skôr, než návrh prišiel (sekcia 03 o 186 px nižšia) | PROMPT 3.11 a 6 – návrh ceny iba so zdrojom (katalóg, história, AI) |
| Stavba – sekcie | všetky | oba | riadok „+ Pridať položku“ na konci každej otvorenej sekcie | R23 |
| Stavba – Poznámky | všetky | oba | krížik „Odstrániť poznámku N“ (44 × 44 px) vedľa každej poznámky – pole je o 48 px užšie (1440: 389 → 341 px, 1024: 275 → 227 px, 390: 318 → 270 px), riadky na rovnakom mieste a s rovnakou výškou (60 px); pod nimi „Pridať poznámku“ (+52 px = 8 + 44). Nadpis karty a ľavý okraj poznámok: 0 rozdielnych pixelov (pri 1440 svetlom 3 px – bodky podkladu v zaoblenom rohu) | R48 |
| Stavba – Platobné podmienky | všetky | oba | krížik „Odstrániť N. splátku“ za sumou – suma o 44 px vľavo (1440: 322 → 278 px od okraja karty); udalosť je pole výšky 28 px namiesto textu 24 px (+4 px na splátku); pod časovou osou „Pridať splátku“ (+56 px = 12 + 44). Karta 1440: 244 → 308 px (+64), 1024: 268 → 308 px (+40, text udalosti 2. splátky v jednom riadku namiesto dvoch, pozri „otvorené“), 390: 268 → 308 px (+40). Nadpis a ľavá časť 1. splátky (bodka, podiel, %): 0 rozdielnych pixelov (pri 1440 svetlom 9 px v rohu, tmavom 1 px) | R48 |
| Stavba – spodný riadok kariet | 1440, 1024 | oba | Poznámky a Termín sú v spoločnom riadku mriežky natiahnuté na výšku Platobných podmienok (308 px); obsah Termínu je na pixel zhodný (0 px pri 1024 a 390, 4 px v rohu pri 1440 svetlom). Pri 390 px: Poznámky 208 → 260 px, Termín 168 px bez zmeny, Platobné podmienky 268 → 308 px – karty pod sebou spolu o 92 px vyššie | R48 |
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

## Ostáva – otvorené (na rozhodnutie)

| Obrazovka | Šírka | Režim | Rozdiel | Prečo neopravené |
|---|---|---|---|---|
| Stavba – Platobné podmienky | 1024, 390 | oba | text udalosti 2. splátky „po ukončení prác a podpise preberacieho protokolu“ sa do jednoriadkového poľa (R48, šírka 249 / 292 px) nezmestí a je orezaný („… preberacieho proto“); prototyp ho zalomí na 2 riadky (48 px). Pri 1440 px sa zmestí | náprava (napr. pole s textom zalomeným na viac riadkov ako v Poznámkach) mení vzhľad a správanie nového prvku – mimo rozsahu záverečnej kontroly, treba rozhodnúť |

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

## Merania (finálny build b03e065)

- **Lighthouse 13.6, desktop, prihlásený rozpočtár** (cookie relácie z `e2e/.auth`): rozcestník výkon **99 / 98 / 99** (medián 99), prístupnosť **100 / 100 / 100**, best practices 100 (LCP 0,9 – 1,1 s, TBT 10 – 20 ms, CLS 0); informatívne Stavba 98 / 100, Zhrnutie 99 / 100. Ciele zadania (prístupnosť ≥ 95, výkon ≥ 80) sú splnené. Počas merania na serveri nebežalo nič moje okrem aplikácie; server bol zaťažený inými procesmi (load average 7,6 – 9,7). 3D model sa v žiadnom behu nenačítal (načíta sa až pri nečinnosti prehliadača a s WebGL 2) – skóre platí pre maketu ako obrázok.
- **axe-core 4.11** (WCAG 2.0 – 2.2 A/AA + best-practice), 27 stavov × svetlý/tmavý režim pri **1440, 1024 aj 390 px**: **0 porušení** (162 behov). Stavy: prihlásenie, rozcestník (aj paleta), Stavba (základ, detail riadku, panel asistenta, výsledok príkazu, Pre klienta), Zdravotechnika, Zhrnutie, Výmery (aj úprava), Zákazky, Sprievodca (aj plán s 2 riadkami upozornení), Môj účet, Nastavenia, Používatelia, rola Len na čítanie (rozcestník, Stavba, **upozornenie pri príkaze asistenta** „Máte prístup len na čítanie – AI návrhy nemôžete vytvárať.“, **sprievodca**) a nové UI Stavby: **„Pridať poznámku“** (nová prázdna poznámka), **„Pridať splátku“** (3. splátka s prázdnym poľom udalosti), **krížik** „Odstrániť 2. splátku“ (chyba súčtu 50 % `role="alert"`) a „Odstrániť poznámku 1“, **pole udalosti splátky** pri úprave (prázdne, s placeholderom). Zmeny dát sa po každom stave vrátili tlačidlom Späť (overené súčtami). Ako nejasné axe vracia iba `color-contrast` (text na bodkovanom podklade) – pozri ďalší bod.
- **Kontrast** textu, ktorý axe pri bodkovanom podklade nevie určiť, som prepočítal zvlášť (pozadie = farba karty/podkladu, farba textu s priehľadnosťou predkov, aj placeholdery): 26 stavov × 2 režimy pri 1440 a 390 px – **0 textov pod 4,5 : 1** (3 : 1 pri veľkom texte). Pod limitom sú iba neaktívne tlačidlá (`disabled`, WCAG výnimka): „Späť“, „Ctrl Z“, „Prijať“, „Spustiť“, „Odstrániť výmeru“, „Odhlásiť ostatné zariadenia“.
- **Iba klávesnica 390 × 844** (admin, celý tok ako v predchádzajúcom kole pri 1440 a 1024): prihlásenie → rozcestník (44 zastávok, číslice 1 a 1 + 3, šípky, Enter, Esc vráti focus na dlaždicu) → Stavba (114 zastávok, posuvník + Ctrl Z, Interné / Pre klienta, bunka s Enter / Esc, tlačidlo Späť, detail riadku) → asistent (pod 768 px modálny: Tab 60× ostane v paneli; príkaz, Prijať, Esc v poradí panel → detail → modul, focus na FAB a na dlaždicu) → Zhrnutie (33 zastávok, Enter na riadku prepne modul) → Výmery (47 zastávok; Ctrl Z mimo poľa vráti Plochu stien – v poli patrí poľu, ako v prototype) → Zákazky → Nový rozpočet (29 zastávok) → paleta Ctrl K (drží focus, Esc) → Nastavenia → odhlásenie. Focus všade viditeľný, nikde pod lištou, žiadna pasca. Skript hlási jediný „nález“: tlačidlo kalendára v poli dátumu nemá `:focus-visible` – obrys 3 px má (oprava `:focus-within` vyššie), snímka to potvrdila.
- **Nové ovládacie prvky Stavby iba klávesnicou, 1440 × 900 aj 390 × 844:** poradie pole 1 → krížik 1 → pole 2 → krížik 2 → „Pridať poznámku“; Enter pridá poznámku a dá focus do nej, Tab na jej krížik, Enter ju odstráni a focus ide na „Pridať poznámku“. Splátky: podiel → krížik → udalosť (×2) → „Pridať splátku“; krížik ukáže chybu súčtu (`role="alert"`) a focus ide na „Pridať splátku“, Enter pridá splátku so zvyškom 50 % a focus do jej podielu, udalosť sa zapíše Enterom, Esc v poli vráti uloženú hodnotu a modul nezavrie, Ctrl Z mimo poľa (6×) vráti všetko. Focus všade viditeľný a celý pod lištou – 0 nálezov.
- **`/_blob/` a cudzie domény:** v DOM žiadneho zo 162 behov axe `/_blob/` nie je a žiadna stránka nevolala inú adresu než `127.0.0.1:3328` (písma sú lokálne).

## Neoverené

- Zhrnutie, Výmery, Zákazky a Sprievodca vizuálne iba pri 1440 px vo svetlom režime (iné referencie neexistujú); pri ostatných šírkach a v tmavom režime iba axe a kontrast.
- Celý prechod klávesnicou pri 1440 a 1024 px a animácie som na finálnom builde neopakoval (výsledky z buildu bb675a4); pri 1440 px iba nové prvky Stavby, pri 1024 px nové prvky vôbec.
- Teoretický okamih bez landmarku `main`: ak by sa po zatvorení tlačidlom alebo Esc navigácia na rozcestník oneskorila za koniec animácie (400 ms), živé prekrytie sa skryje (`visibility: hidden`) skôr, než rozcestník prestane byť `inert`. V meraniach navigácia vždy skončila počas animácie (0 takých snímkov).
- 3D a animácie iba v headless Chromiu (SwiftShader), nie na skutočnom GPU; plynulosť na slabšom zariadení nemeraná.
- Natívne prvky formulára (pole dátumu, výber súboru) kreslí headless prehliadač po anglicky v oboch – v slovenskom prehliadači budú texty iné.
- Čítačky obrazovky (NVDA, VoiceOver) som neskúšal; prístupné názvy a landmarky sú overené v strome prístupnosti Chromia.
