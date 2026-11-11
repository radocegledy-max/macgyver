# dc-render – vykreslenie artboardov z dizajnového nástroja a referenčné snímky

Artboardy v `docs/dizajn/artboardy/*.dc.html` načítavajú runtime `./support.js`, ktorý v exporte
z dizajnového nástroja chýba. Tento nástroj ho podá zo servera a artboardy vykreslí v Chromiu
(Playwright). Hotové snímky sú v `docs/dizajn/screens-referencia/`.

| Súbor | Na čo |
|---|---|
| `server.mjs` | statický server bez závislostí, iba `127.0.0.1:3329` |
| `zavadzac.js` | malý blok, ktorý server pripojí za runtime: props koreňového artboardu z URL |
| `snimky.mjs` | Playwright: snímky všetkých artboardov z `canvas.json` + stavy + `prehlad.json` |
| `.runtime/` | **mimo gitu** – pôvodný runtime a pôvodný 3D asset (pozri nižšie) |

## Runtime: odkiaľ sa berie

`./support.js` = **pôvodný runtime editora dizajnový nástroj**: súbor `artifact-type/dc-runtime.js`
z dizajnového artefaktu zadávateľa (React 18.3.1 + ReactDOM + kompilátor šablón `.dc.html`:
`DCLogic`, `sc-for`, `sc-if`, `dc-import`, `helmet`). Je to cudzí kód editora, preto je iba
v `tools/dc-render/.runtime/dc-runtime.js` a **necommituje sa** (`.gitignore`). Server ho podáva
bajt po bajte a za neho pripojí `zavadzac.js` (samostatný blok, runtime sa nemení).

V tom istom priečinku je `e5a3089ce1b30bd4af2727aa3c2793e4.json` – pôvodný asset
`/_blob/e5a3…` (3D model ako `{"format":"glb-base64","glb":"<base64>"}`, presne ako ho prototyp
načítava v `Main.dc.html:1356`). Ak chýba, server zabalí `docs/dizajn/assets/maketa/byt-maketa.glb`
do rovnakého tvaru.

Ak `.runtime/dc-runtime.js` chýba (napr. čerstvý klon alebo worktree), server na `./support.js`
vráti 503 a artboardy sa nevykreslia. **Záložný runtime nie je** – pôvodný funguje mimo editora
bez úprav a vlastná náhrada by dávala inú (nespoľahlivú) referenciu. Vo worktree stačí ukázať na
existujúcu kópiu: `DC_RUNTIME_DIR=/home/obrazkovo/MacGuyver/tools/dc-render/.runtime`.

Runtime mimo editora nepotrebuje nič navyše: React má v sebe (CDN nevolá), súrodenca pre
`dc-import` si stiahne ako `./Main.dc.html`, pôvodný text koreňovej šablóny si stiahne znova cez
`fetch(location.href)` (kvôli atribútom v camelCase) a správy rodičovskému oknu posiela iba
v iframe. Props koreňa editor nastavuje cez `window.__dcSetProps` – to isté robí `zavadzac.js`
z URL parametrov.

## Spustenie

```bash
cd tools/dc-render
export PATH=/opt/node22/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=/srv/macguyver/browsers
npm ci                                          # playwright 1.65.0 iba v tomto priečinku
npx playwright install chromium                 # iba ak v /srv/macguyver/browsers chýba (bez --with-deps)

node server.mjs                                 # http://127.0.0.1:3329/  (zoznam artboardov)
#   /Stavba.dc.html, /Main.dc.html?screen=stavba&theme=dark  (props koreňa z URL)

nice -n 15 node snimky.mjs                      # všetko (~4 min), server si spustí aj ukončí sám
nice -n 15 node snimky.mjs --sada=pokoj --len=Stavba,Main
nice -n 15 node snimky.mjs --stav=Stavba--asistent,Rozcestnik--paleta
nice -n 15 node snimky.mjs --bez-stavov
```

`snimky.mjs` skončí kódom 1, ak nájde chybu v konzole, HTTP ≥ 400, nevyhodnotené `{{ }}` alebo
chybu runtime (`.sc-logic-error`).

## Výstup (`docs/dizajn/screens-referencia/`)

- `pokoj/<artboard>.png` – `prefers-reduced-motion: reduce`: bez animácií a bez 3D (ostáva obrázok
  makety). **Hlavná sada na porovnávanie**, deterministická.
- `pohyb/<artboard>.png` – po dobehnutí úvodných animácií (nábeh sumy, skupiny, dopad ikon, graf
  Zhrnutia) a po načítaní 3D makety.
- `pokoj/stavy/`, `pohyb/stavy/` – stavy, ktoré artboard v základnom stave neukazuje (1440 px,
  svetlý režim): detail riadku s editorom režimu ceny (Nákup + prirážka, Pevná predajná,
  Cenník − rabat), panel asistenta (celá výška aj okno 1440 × 900, aj s výsledkom príkazu),
  „Pre klienta“, zbalená sekcia, všetky sekcie rozbalené, focus a hover dlaždice, paleta Ctrl K
  (prázdna aj s dopytom). Popis každého stavu je v `prehlad.json`.
- `prehlad.json` – runtime (druh, sha256), prehliadač, pre každú snímku rozmer, prirodzená výška
  vs. výška v `canvas.json`, kontroly (suma, počet stĺpcov dlaždíc a mriežky, téma, písma,
  nevyhodnotené `{{ }}`) a hlásenia konzoly.

Okno má šírku artboardu; výška sa zmeria pri nízkom okne (200 px, aby `min-h-screen` neskreslil
výsledok) a okno sa natiahne na prirodzenú výšku obsahu. Pri otvorenom konfigurátore (fixné
prekrytie s vlastným posunom) je to horný okraj prekrytia + výška jeho obsahu.

## V čom referencia nie je spoľahlivá

- **Výšky:** prirodzená výška je o 40–58 px menšia než rám v `canvas.json` (rámy majú zjavne
  rezervu). Výnimky: `Zakazky` −165 px (obsah je kratší než rám, plátno by zvyšok vyplnilo
  pozadím) a `Stavba-390` −190 px (príčinu som nezistil; možné sú iné zalomenia textu).
- **Okno = výška obsahu:** všetko, čo závisí od `vh`, sa správa ako v rámčeku na plátne, nie ako
  v bežnom okne – panel asistenta je cez celú výšku stránky, paleta by mala `pt-[10vh]` stovky px.
  Preto sú asistent a paleta nasnímané aj v okne 1440 × 900.
- **Posuvníky:** headless Chromium ich skrýva, kontajner má plnú šírku okna (pri 1024 px platí
  `@lap`). V prehliadači s klasickým posuvníkom by rozcestník pri 1024 px spadol do `@tab`
  (pozri `docs/analyza/dizajn.md` R25).
- **Sada `pohyb` nie je deterministická:** ikony sa stále vznášajú, raz za 5,2 s jedna žmurkne,
  3D model sa sám otáča. 3D kreslí SwiftShader (softvérové WebGL, prepínače
  `--use-angle=swiftshader --enable-unsafe-swiftshader --in-process-gpu` – bez nich tu WebGL
  nevznikne); odtiene, tiene a vyhladzovanie sa môžu od GPU mierne líšiť.
- **Hover v pokoji nič nemení** (prototyp pri obmedzenom pohybe animácie dlaždíc vypína a CSS
  hover dlaždice nemajú), preto je hover dlaždice iba v sade `pohyb`.
- **Natívne prvky formulára** kreslí headless shell po anglicky (`mm/dd/yyyy` v poli dátumu,
  „Choose File / No file chosen“ v Sprievodcovi); `--lang=sk` ani `locale` to nezmenia.
  V slovenskom prehliadači budú texty iné.
- **Písma** idú online z Google Fonts (Inter, Sora); bez internetu by snímky mali náhradné písmo
  (kontrola `font` v `prehlad.json`).
- **Šablóna pred spustením runtime:** prehliadač stiahne `<img src="{{ t.icon }}">` atď. zo
  statického HTML skôr, než runtime šablónu prevezme, a pri `Main.dc.html` vypíše varovanie
  k `<input type="date" value="{{ tOd }}">`. Server na také URL odpovedá 204; v `prehlad.json`
  sú zvlášť (`sablona`, `sablonaPredRuntime`), nie medzi chybami. Vo vykreslenom DOM `{{ }}` nie je.
- Stav `Stavba--detail-cennik-rabat` mení dáta (prepnutie režimu je zápis do histórie).
