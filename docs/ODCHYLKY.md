# Odchýlky aplikácie od dizajnu – záverečná kontrola

Stav k 12. 11. 2026, vetva `kontrola` (z `main` 276c678). Zadanie: PROMPT bod 9 (vizuálna kontrola, Lighthouse) a 3.10 (prístupnosť).

## Ako sa porovnávalo

- **Aplikácia:** zostavená verzia (`build` + `start`) na `127.0.0.1:3328`, testovacia DB so vzorovou zákazkou (`e2e/priprava`), prihlásený rozpočtár, AI mock.
- **Referencia:** prototyp vykreslený pôvodným runtime (`tools/dc-render`, `:3329`). Vlastné snímky prototypu sú **na pixel zhodné** s `docs/dizajn/screens-referencia/pokoj/` (Main, Stavba, Rozcestnik-tmavy, Rozcestnik-1024, Stavba-390, Zhrnutie – 0 rozdielnych pixelov), tmavý režim pri 1024 a 390 px som vyrobil tým istým postupom (`theme=dark`).
- **Nastavenie ako `snimky.mjs`:** okno šírky artboardu, DPR 1, `prefers-reduced-motion: reduce`, okno natiahnuté na prirodzenú výšku obsahu (pri prekrytí horný okraj + výška obsahu).
- **Po blokoch:** lišta, hero, „Zostáva doriešiť“, filtre, každá skupina dlaždíc a jej hlavička; v prekrytí tlačidlo „Rozcestník“, každý blok `[data-rise]` (hlavička modulu, lišta, výmery, každá sekcia, spodné karty), FAB, detail riadku, panel asistenta, paleta. Pixelovo (pixelmatch, prah 0,1) a okom (výrezy vedľa seba).
- **Výsledok jedným riadkom:** všetky bloky, ktoré nezávisia od dát, sú **na pixel zhodné** (0,00 %; pri blokoch posunutých nadol najviac 0,03 % – iba bodky podkladu, ktorých mriežka sa posunula s blokom) pri 1440 / 1024 / 390 px vo svetlom aj tmavom režime: horná lišta, hero (suma, štítky, pás a legenda skupín, obrázok makety), hlavička konfigurátora so súčtami, lišta Stavby, zbalené sekcie, Poznámky, Termín, detail riadku (Nákup + prirážka), náhľad Pre klienta (okrem 3 čísel nižšie), paleta Ctrl K (prázdna aj s dopytom, aj 390 px tmavý), focus dlaždice. Každý zostávajúci rozdiel je nižšie.
- **Rozmery stránok (prototyp → aplikácia):** rozcestník 1440: 3 252 → 3 381 px, 1024: 3 696 → 3 909 px, 390: 5 204 → 5 485 px; Stavba 1440: 3 524 → 3 290 px, 1024: 3 660 → 3 314 px, 390: 7 510 → 6 946 px (rovnaké v tmavom režime). Príčiny sú v tabuľke (karta „Zostáva doriešiť“, pätička, duchové riadky).

## Opravené pri kontrole

| Obrazovka | Šírka | Režim | Rozdiel | Oprava |
|---|---|---|---|---|
| Stavba – panel asistenta | všetky | oba | `<aside role="dialog">` (Main:750): rola `dialog` na `<aside>` nie je povolená (axe `aria-allowed-role`) | `<section role="dialog">` – vzhľad bez zmeny, `<header>` panela ostáva mimo landmarku „banner“ |
| Konfigurátory 1 – 18, Zhrnutie – hlavička modulu | všetky | oba | `<header>` mimo sekčného obsahu = druhý „banner“ vnorený v prekrytí (axe `landmark-banner-is-top-level`) | `<header role="none">` |
| Sprievodca (Termín), Stavba – Termín „Dátumy“ | všetky | oba | tlačidlo kalendára v poli dátumu dostane focus Tabom bez akéhokoľvek obrysu (pole má vtedy iba `:focus-within`; rovnako v prototype) – WCAG 2.4.7 | `input[type=date]:focus-within` má rovnaký obrys ako `:focus-visible` |
| Nastavenia (karta Rozpočty) | 1024 (všade, kde sú karty v 2 stĺpcoch) | oba | polia „Sadzba DPH“ a „Minimálna prirážka“ sa pri Tabe posunuli celé pod lepiacu lištu (top 4 px) – WCAG 2.4.11 | `scroll-padding-top` 72 px (pod 768 px 124 px) na koreni |
| Používatelia | všetky | oba | odkaz „Nastavenia“ v texte „Nastavenia · iba administrátor“ mal farbu textu a bol bez podčiarknutia (WCAG 1.4.1) | podčiarknutý |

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
| Stavba – duchové riadky AI | všetky | oba | pri načítaní 0 duchových riadkov (prototyp 3: r28 s 35,00 €/ks, r40 a r41 so zástupnými textami); sekcia 02 nižšia o 48 px, 03 o 186 px (1440) | PROMPT 3.11 a 6 – návrh ceny iba so zdrojom (katalóg, história, AI); duchový riadok sa ukáže po nájdení ceny (overené v stave „asistent“: „Osadenie interiérových dverí“ z katalógu) |
| Stavba – sekcie | všetky | oba | riadok „+ Pridať položku“ na konci každej otvorenej sekcie | R23 |
| Stavba, Zhrnutie, moduly – prekrytie | 390 (< 768) | oba | prekrytie začína na 116 px namiesto 64 px (tlačidlo „Rozcestník“ na 132 px, panel asistenta na 116 px) | v prototype je horných 52 px prekrytia (tlačidlo „Rozcestník“, hlavička panela asistenta) trvalo pod druhým riadkom navigácie; rozhodnutie je zapísané v `components/shell/Prekrytie.tsx`, v `docs/ANALYZA.md` §4 riadok chýba |
| Stavba – Platobné podmienky | všetky | oba | 5 469,55 € + 5 469,56 € (prototyp 5 469,56 € + 5 469,55 €) | R3 |
| Stavba – Pre klienta | všetky | oba | „DPH 23 %“ 2 045,53 € (prototyp 2 045,52 €), splátky ako vyššie | R4, R3 |
| Stavba – asistent, výsledok príkazu | 1440 | svetlý | „prirážka 20,0 % → 21,44 %“ (prototyp 21,48 %), odôvodnenie „Všetky nacenené položky dedia prirážku modulu.“ (prototyp „2 položky s vlastnou cenou sa nemenia.“) | R1 (žiadna položka s vlastnou cenou) |
| Stavba – asistent, výsledok príkazu | 1440 | svetlý | navyše riadok „rozdiel +106,42 €“ | PROMPT 6 – návrh sa ukazuje ako stará → nová hodnota a rozdiel v € |
| Stavba – asistent, návrhy cien | všetky | oba | zdroj zo skutočných dát („44,70 €/ks – posledná cena z katalógu (import z Excelu – …, hárok Stavba, riadok 37, …)“); bez zdroja „— €/ks – cena sa nenavrhla – v katalógu ani v histórii zákaziek nie je podklad“ namiesto „[CENA] €/ks – [ODÔVODNENIE A ZDROJ NÁVRHU]“ | PROMPT 3.11 a 6 (AI návrhy nie sú zástupné texty; bez zdroja cena nie je) |
| Zhrnutie – riadok 9 | 1440 | svetlý | pod názvom „6 položiek mimo súčtu“ | E1 |
| Zhrnutie – pod súčtami | 1440 | svetlý | „Sadzba DPH 23 %“, „Prenesenie daňovej povinnosti“, „Ponuka PDF“, „Rozpočet XLSX“ (+72 px) | R21 (prepínač v Zhrnutí), R22 a PROMPT bod 7 (PDF, XLSX) |
| Zákazky | 1440 | svetlý | tlačidlo „Založiť zákazku“; pätička karty „otvorená · zmenené …“, „Verzie (1)“, „Upraviť“, „Archivovať“; odznak „11 z 18 bez upozornení“, stĺpce súm posunuté o ~3 px (iná šírka stĺpca `auto` s odznakom) | R20, PROMPT 5 (viac zákaziek, verzie); R8 |
| Sprievodca | 1440 | svetlý | pole „Poznámka“ a veta „Poznámka a PDF výkres sa posielajú AI asistentovi – neuvádzajte meno, adresu ani kontakty klienta.“ | R35; PROMPT 6 (modelu sa neposielajú údaje klienta) |
| Sprievodca – AI plán | 1440 | svetlý | skutočné hodnoty namiesto „[ODHAD]“, „[ODHAD SUMY]“, „[OTÁZKA…]“; dôvod pri každom konfigurátore; vysvetlenie pri výmerach a odhade; štítok „odhad s DPH je nad rozpočtom“; niektoré konfigurátory nezaškrtnuté (podľa plánu) | PROMPT 6 (plán s dôvodmi, odhad výmer a sumy s rozptylom počíta engine, otázky na obhliadku) |

## Ostáva – otvorené (na rozhodnutie)

| Obrazovka | Šírka | Režim | Rozdiel | Prečo neopravené |
|---|---|---|---|---|
| Rozcestník – dlaždice (19), Zhrnutie – riadky tabuľky (18) | všetky | oba | axe `label-content-name-mismatch` (WCAG 2.5.3, úroveň A): `aria-label` z dizajnu („1 Stavba – práca, predaj 8 893,58 € bez DPH, 4 bez ceny, podiel 13,4 %“) neobsahuje viditeľný text („01“, „13,4 % zákazky“; v Zhrnutí náklad, zisk, prirážka, podiel). Lighthouse toto pravidlo nemá (prístupnosť 100). | je to text dizajnu (`Main.dc.html`, rozbor §3.1 bod 6 a §3.4) – meniť ho bez rozhodnutia nesmiem. Návrh: `aria-label` vynechať (názov = viditeľný text) alebo ho poskladať z viditeľných textov v ich poradí. |
| Konfigurátory, Zhrnutie | 390 | oba | axe `landmark-one-main` (best-practice): pri otvorenom prekrytí stránka nemá landmark `main` – rozcestník pod prekrytím je `inert`, prekrytie má rolu `region`. Pri 1440 a 1024 axe to nehlási (inertný `main` tam započíta). | zmena role prekrytia na `main` by pri návrate na rozcestník krátko dala dva `main` – rozhodnúť spolu s autorom prekrytia |
| Výmery zákazky | 1440 | svetlý | tlačidlo ⋯ na každej karte (úprava výrazu, odstránenie výmery) a „+ Pridať výmeru“ pod kartami | nad rámec dizajnu; `docs/ANALYZA.md` R10 rozhoduje iba o parseri výrazov, nie o tomto UI – potvrdiť |
| Sprievodca – AI plán | 1440 | svetlý | časť „Poradie krokov“ a pole „Názov zákazky“ | dizajn ich nemá a R35 ich nespomína (rozbor §3.7: „poradie krokov v dizajne nie je“) – potvrdiť |
| Stavba – Pre klienta | všetky | oba | riadok „Penetrovanie maliarske, steny“ 130,81 € (prototyp 130,80 €; 72,80 × 1,79676 = 130,804) | sumy riadkov sa rozpočítavajú na centy tak, aby dali súčet sekcie z enginu (`lib/klient/zaokruhlenie.ts`, metóda najväčších zvyškov) – rozhodnutie je v kóde, v ANALYZA nie je |

## Animácie a 3D (namerané, nie odhadnuté)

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

## Merania (finálny build bb675a4)

- **Lighthouse 13.6, desktop, prihlásený rozpočtár** (cookie relácie z `e2e/.auth`): rozcestník výkon 99 / 99 / 99 (medián 99), prístupnosť 100 / 100 / 100; Stavba 97 / 100, Zhrnutie 98 / 100, prihlásenie 100 / 100. Pred opravami: rozcestník 98 / 98 / 99, prístupnosť 100. V žiadnom behu sa nenačítal 3D model (načíta sa až pri nečinnosti prehliadača a s WebGL 2) – skóre platí pre maketu ako obrázok.
- **axe-core 4.11** (WCAG 2.0 – 2.2 A/AA + best-practice), 20 stavov obrazoviek × svetlý/tmavý režim pri 1440 px (finálny build) a 390 px (build tesne pred zmenou panela asistenta `div` → `section`): okrem dvoch otvorených bodov vyššie 0 porušení. Kontrast textu, ktorý axe pri bodkovanom podklade nevie určiť, som prepočítal zvlášť (pozadie = farba karty/podkladu): 0 textov pod 4,5 : 1 (3 : 1 pri veľkom texte); pod limitom sú iba neaktívne tlačidlá (`disabled`, WCAG výnimka).
- **Iba klávesnica** (1440 × 900 a 1024 × 768, admin): prihlásenie → rozcestník (číslice 1 a 1 + 3, šípky, Enter) → Stavba (129 zastávok Tabom, posuvník, presné pole, Interné / Pre klienta, bunky s Enter / Esc, Späť, detail) → asistent (príkaz, Prijať, Esc) → Zhrnutie (riadok tabuľky) → Výmery → Zákazky → Nový rozpočet → paleta Ctrl K → Nastavenia → odhlásenie. Focus všade viditeľný, žiadna pasca (panel asistenta pri ≥ 768 px nie je modálny, paleta drží focus), Esc v poradí panel → detail → modul, focus sa vracia na FAB / dlaždicu. Ctrl Z v textovom poli patrí poľu (aj po Enter, kým má pole focus) – rovnako ako prototyp (`cellFocus` nastaví `edit` už pri focuse, Main:1583).
- **`/_blob/` a cudzie domény:** v builde (`.next`, `public`) ani v DOM žiadneho z 20 stavov `/_blob/` nie je; žiadna stránka nevolala inú adresu než `127.0.0.1:3328` (písma sú lokálne).

## Neoverené

- Zhrnutie, Výmery, Zákazky a Sprievodca iba pri 1440 px vo svetlom režime (iné referencie neexistujú); pri ostatných šírkach a v tmavom režime iba axe a kontrast.
- 3D a animácie iba v headless Chromiu (SwiftShader), nie na skutočnom GPU; plynulosť na slabšom zariadení nemeraná.
- Natívne prvky formulára (pole dátumu, výber súboru) kreslí headless prehliadač po anglicky v oboch – v slovenskom prehliadači budú texty iné.
