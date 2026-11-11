# Rozbor dizajnu – Rozpočet v2

Zdroj: `docs/dizajn/artboardy/` (export z dizajnového nástroja). Rozbor robil analytik 11. 11. 2026, bez zásahu do `docs/dizajn/` a `docs/zdroj/`.
Odkazy na riadky majú tvar `Main:123` (= `docs/dizajn/artboardy/Main.dc.html`, riadok 123), `Handoff:…`, `DS:…` (= `Dizajnovy-system.dc.html`), `css:…` (= `rozpocet.css`).
Hodnoty označené **[overené]** som prepočítal spustením logiky prototypu v Node 20 (`Main:869–1024` + vlastný skript) alebo prečítaním súboru. Čo je **[neoverené]**, je odvodené z kódu, ale nedalo sa spustiť (chýba runtime `support.js`).

---

## 0. Najdôležitejšie zistenia pre architektúru

1. **Prototyp je jeden komponent so stavom v pamäti.** Obrazovky Stavba a Zhrnutie nie sú samostatné stránky: sú to **prekrytie (overlay) nad rozcestníkom** (`Main:363–834`, `position: fixed; top: 64px`). Rozcestník ostáva vykreslený pod ním (`hubCls` = `block`, `Main:1534`). Výmery, Zákazky, Sprievodca sú „stránky“ (`state.page`), rozcestník sa pri nich skryje (`hidden`).
2. **Zhrnutie = „modul 19“ v tom istom prekrytí** (rovnaká hlavička s ikonou, tlačidlo „Rozcestník“/Esc, zdieľaný prechod z dlaždice 19). Handoff má pre neho samostatnú trasu `zhrnutie/page.tsx` → v Next.js treba `/zhrnutie` vykresliť v rovnakom prekrytí ako `/modul/[kod]` (intercepting/paralelná trasa), inak prechod z dlaždice 19 nebude fungovať.
3. **Engine prototypu je float bez zaokrúhľovania** (`Main:1001–1023`); zaokrúhľuje sa iba pri formátovaní. Sumy modulov 2–18 sú **natvrdo** v `MODS` (`Main:897–917`) a sedia na cent so `Zhrnutie` v `ROZPOCET_VZOR_opraveny.xlsx` **[overené]**. Iba modul 1 sa počíta naživo z 51 položiek.
4. **Zlaté testy zo zadania a prototyp sa líšia v dvoch bodoch** (pozri §9, R1–R3): cieľ 9 000 € dá v prototype prirážku **21,48 %** (zadanie: 21,44 %) a splátky vychádzajú **5 469,56 € + 5 469,55 €** (zadanie: 5 469,55 € + 5 469,56 €). Príčina: prototyp má v seede dve ukážkové položky v inom režime (r42 pevná cena, r94 vlastná prirážka) a jednu zámerne prerušenú väzbu (r25); splátky počíta zo zaokrúhlenej sumy s DPH.
5. **Stavy dlaždíc sú v prototype natvrdo** (`MODS[i].warn`): 2 = „20 bez ceny“, 13 = „3 bez ceny“, 17 = „chýbajú množstvá“; modul 1 počíta naživo „4 bez ceny“. Zadanie hovorí o 46 / 6 / 2 / 2 / 1 položkách bez ceny (moduly 2, 13, 10, 9, 4). Keď to bude počítať engine z importu, **rozcestník bude vyzerať inak ako artboard** (7 modulov s upozornením namiesto 4, „11 z 18 bez upozornení“ namiesto „14 z 18“).
6. **3D maketa nemá skupiny v geometrii.** GLB má 1 uzol, 1 mesh bez mena, 1 materiál, žiadnu textúru (textúra je zvlášť `byt-maketa-textura.webp` 2048², `flipY = false`) **[overené]**. „Zvýraznenie skupiny“ = **natočenie kamery na azimut skupiny + farebný 3D štítok (Sprite)**, nie farbenie meshov (`Main:1373–1381`).
7. **Asistent je iba v Stavbe a iba v zobrazení Interné** (`fabOn`, `Main:1859`). Ostatné moduly ho nemajú. Asistent v prototype nič nevolá: príkaz pozná jediný regex, návrhy cien sú statická tabuľka `Component.SUG` (`Main:1869`), kontroly súvislostí sú 3 natvrdo „OK“ + 1 dynamická (hydroizolácia).
8. **Delegované udalosti buniek:** všetky editovateľné polia (výmery, mriežka, detail, poznámky, splátky, prirážka) nemajú vlastný handler, ale `data-k="typ:id"`. Spracúva ich koreň cez `onFocus/onChange/onBlur` (`Main:20`, `Main:1579–1601`) a čistá funkcia `applyCell(model, k, text)` (`Main:1556–1578`). To je priamo použiteľný vzor pre `lib/store/rozpocet.ts` (akcia „zapíš bunku“).
9. **História = celé snímky modelu**, najviac 80, zlúčenie ťahania posuvníka cez značku `'mk'` a okno 900 ms (`Main:1548–1554`, `Main:1630`). Späť iba Ctrl/Cmd+Z a tlačidlo „Späť“, **bez Znova (redo)**.
10. **Rozloženie riadia container queries** `@tab 768 / @lap 1024 / @desk 1280` px + jedna výnimka `@min-[1360px]` (mini súčty v hornej lište). Kontajnery sú: horná lišta, `main` rozcestníka/stránok a prekrytie konfigurátora. Pozor: šírka kontajnera v dokumente so zvislým posuvníkom je o šírku posuvníka menšia než okno – pri okne 1024 px s klasickým posuvníkom by `@lap` nenastal (§3.9).
11. **Formátovanie čísel** je presne definované (`Main:869–875`, `Main:1737–1739`): `sk-SK`, medzera pred `€`/`%` je **NBSP (U+00A0)**, oddeľovač tisícov z ICU je tiež U+00A0 **[overené]**; ceny MJ 2 alebo 4 desatinné miesta podľa hodnoty, množstvá v m²/bm/m na 2 miesta, v ks 0–2.
12. **Tokeny:** skompilované `rozpocet.css` (Tailwind v4.3.5) je úplnejšie ako ukážka v Dizajnovom systéme – má navyše tiene cez premenné s tmavou variantou, `elev-pop`, `dots-g`, `:focus-visible`, farbu placeholdera a `.sc-interp`. **Pravdou je `rozpocet.css`** (§8).
13. **Animácie** sú všetky v anime.js v4 (verzia 4.5.0 v referencii), skrytý počiatočný stav nastavuje skript; pri `prefers-reduced-motion` sa nespustí nič vrátane 3D (`Main:1057`, `Main:1061`). Prechod dlaždica → konfigurátor: `clip-path: inset(... round 24px)` → 0 za 430 ms `inOutCubic`, letiaca ikona, potom `[data-rise]` so staggerom; návrat 400 ms (§6.2).
14. **Čo dizajn vôbec nemá:** prihlásenie, používateľov/roly, nastavenia, katalóg, dodávateľov, výkresy, verzie a ich porovnanie, prepínač zákaziek, prepínač „Prenesenie daňovej povinnosti“, PDF šablónu (iba náhľad pre klienta), pridanie položky, stavy AI „premýšľa / nedostupná“, hlášku pri súbežnej úprave (§9).
15. **`docs/dizajn/screens/` je prázdny a `support.js` (runtime formátu) v repozitári nie je** → artboardy sa nedajú lokálne vykresliť ani vyfotiť na porovnanie. Pre vizuálnu kontrolu treba od zadávateľa PNG exporty (README to spomína ako voliteľné).

---

## 1. Formát `.dc.html` (dizajnový nástroj)

Súbor je HTML stránka, ktorú runtime `./support.js` (v repozitári **nie je**) premení na živý komponent. Z použitia v súboroch vyplýva:

| Prvok | Význam | Príklad |
|---|---|---|
| `<script src="./support.js">` | runtime formátu (chýba) | `Main:6` |
| `<script src="/_blob/<id>">` | externé skripty/obrázky z úložiska dizajnový nástroj; mapa → `docs/dizajn/blob-mapa.json` | `Main:8–9` (anime.js, three bundle) |
| `<x-dc>` … `</x-dc>` | koreň šablóny komponentu | `Main:12`, `Main:866` |
| `<helmet>` | obsah, ktorý sa vloží do `<head>` (písma Google Fonts, globálny `<style>`) | `Main:13–19` |
| `{{ výraz }}` | väzba na hodnotu z `renderVals()`; v texte aj v atribútoch; podporuje JS výrazy (`{{ !isDark }}`, `{{ t.std }}`, `{{ n.go }}`) | `Main:37`, `Main:52` |
| atribúty v tvare Reactu | `onClick`, `onKeyDown`, `onMouseEnter`, `onPointerDown`, `onFocus`, `onBlur`, `onChange`, `onPaste`, `onMouseDown`, `tabIndex`, `strokeWidth`, `strokeLinecap`, `strokeDasharray`, `inputMode`, `readOnly`, `autoComplete` → runtime zrejme renderuje cez React (**[neoverené]**); `onFocus`/`onBlur`/`onChange` na koreni zachytávajú udalosti z potomkov (bublanie ako v Reacte) | `Main:20` |
| `ref="{{ fn }}"` | callback ref | `Main:20` (`setRoot`) |
| `class="… {{ x }}"`, `style="flex-grow: {{ s.grow }}"` | trieda/štýl ako reťazec s interpoláciou | `Main:87`, `Main:715` |
| `value`, `checked`, `disabled` s `{{ }}` | riadené vstupy; hodnota `null`/`false` atribút vynechá (**[neoverené]**, odvodené z `aria-current="{{ n.cur }}"` s `null`) | `Main:228`, `Main:327`, `Main:422` |
| `<sc-for list="{{ pole }}" as="x">` | cyklus; vnútri `{{ x.… }}`; `hint-placeholder-count` je iba nápoveda editora pre prázdny náhľad | `Main:36`, `Main:466` |
| `<sc-if value="{{ podmienka }}">` | podmienené vykreslenie; `hint-placeholder-val` = nápoveda editora | `Main:52`, `Main:363` |
| `<dc-import name="Main" screen="hub" theme="light" plan="true" hint-size="100%,100vh">` | vloženie iného komponentu s props (reťazce) | obaly, napr. `Sprievodca.dc.html:19` |
| `<script type="text/x-dc" data-dc-script data-props='{…}'>` | logika komponentu; `data-props` = schéma props pre editor (`editor: enum/boolean`, `options`, `default`, `section`) a `$preview` (šírka/výška náhľadu na plátne) | `Main:867` |
| `class Component extends DCLogic` | trieda v štýle React class component: `constructor(props)`, `this.state`, `this.setState(patch, callback)`, `componentDidMount`, `componentDidUpdate(prevProps)`, `componentWillUnmount`, `this.props` | `Main:1026–1081` |
| `renderVals()` | vracia **plochý objekt** hodnôt a handlerov, na ktoré sa odvolávajú `{{ }}` v šablóne; volá sa pri každom vykreslení | `Main:1465–1539` |
| `.sc-interp` | runtime zrejme obaľuje každú interpoláciu do `<span class="sc-interp">` (CSS ju dedí: `css:1927–1930`; kód pretáčania čísel ju hľadá: `Main:1102`, `Main:1255`) **[neoverené]** | |

Props z obalov (overené čítaním všetkých 11 obalov): `screen` ∈ `hub | stavba | zhrnutie | vymery | zakazky | sprievodca`, `theme` ∈ `light | dark`, `plan` (iba `Sprievodca.dc.html` posiela `plan="true"`). Šírka/výška artboardu je iba v `$preview` obalu (napr. `Rozcestnik-390.dc.html:21` → 390 × 5260). Obaly samy nemenia nič iné.

Mapovanie `screen` → stav (`Main:1030–1039`):
- `hub` → `page: 'hub'`, `modul: null`
- `stavba` → `page: 'hub'`, `modul: 1` (prekrytie nad rozcestníkom)
- `zhrnutie` → `page: 'hub'`, `modul: 19` (prekrytie nad rozcestníkom)
- `vymery` / `sprievodca` / `zakazky` → `page: <screen>`, `modul: null`
- `plan` → `!!p.plan && p.plan !== 'false'` (string „true“)

Háčiky v markupe (dátové atribúty, ktoré používa skript – v aplikácii nahradiť refmi): `data-rz` (pomenované prvky: `top`, `hub`, `hero`, `hero-sum`, `stage`, `stage-img`, `three`, `todo`, `ring`, `groups`, `ovl`, `ovl-scroll`, `back`, `hdr-icon`, `plan`, `fab`, `asst`, `asst-x`, `cmd`, `cmd-res`, `fly`, `palette`, `pal-in`), `data-hero`, `data-roll` (kľúč pretáčaného čísla), `data-seg`, `data-tile`, `data-tilt`, `data-plate`, `data-float`, `data-icon`, `data-num`, `data-group`, `data-ghead`, `data-rise`, `data-sec`, `data-secbody`, `data-row`, `data-detail`, `data-ghost`, `data-pcard`, `data-donut`, `data-zbar`, `data-k` (kľúč bunky), `data-r`/`data-c` (súradnice bunky v mriežke), `data-w` (pole sprievodcu), **`data-g`** (farebný rozsah skupiny – nastavuje `--g`, `--g-ink`, `--g-soft`, `css:1896–1915`).

Globály: `window.anime` (UMD anime.js 4.5.0), `window.THREE` (vlastný bundle three r187, exportuje: Scene, OrthographicCamera, WebGLRenderer, HemisphereLight, DirectionalLight, AmbientLight, Mesh, PlaneGeometry, CircleGeometry, ShadowMaterial, MeshBasicMaterial, MeshStandardMaterial, Group, Box3, Vector3, Vector2, Color, SRGBColorSpace, PCFSoftShadowMap, CanvasTexture, SpriteMaterial, Sprite, LinearFilter, DoubleSide, MathUtils, Raycaster, NoToneMapping, GLTFLoader). **Prototyp reálne používa iba:** WebGLRenderer, SRGBColorSpace, Scene, OrthographicCamera, HemisphereLight, DirectionalLight, Mesh, CircleGeometry, ShadowMaterial, Group, CanvasTexture, Sprite, SpriteMaterial, Box3, Vector3, GLTFLoader **[overené grepom]**. Z anime.js používa: `animate`, `stagger`, `spring`, `createTimeline`, `createAnimatable`, `onScroll`, `utils.set`.

---

## 2. Mapa súboru `Main.dc.html` (1872 riadkov)

### 2.1 Markup

| Čo | Riadky | Komponent podľa Handoff §1 |
|---|---|---|
| `<head>`: support.js, rozpocet.css, anime.js, three bundle | 1–10 | – |
| `<helmet>`: písma Inter 400–700, Sora 500–800; `body{margin:0}`, `a{color:#3550E6}` | 13–19 | `app/layout.tsx` |
| Koreň `[data-rz-root]` (téma, delegované udalosti, `dots`) | 20 | `layout.tsx` / ThemeProvider |
| **Horná lišta** | 22–65 | `shell/TopBar` |
| ├ logo „rozpočet“ (4 štvorčeky skupín) | 25–31 | TopBar |
| ├ tlačidlo zákazky „VZOR – s klimatizáciami · verzia 1“ (iba @desk) | 32–34 | TopBar |
| ├ navigácia (≥ @tab) | 35–39 | `shell/NavPills` |
| ├ mini súčty bez DPH / s DPH / zisk (≥ 1360 px) | 40–44 | `shell/TotalsMini` |
| ├ tlačidlo Hľadať + Ctrl K | 45–50 | `shell/CommandPalette` (spúšťač) |
| ├ prepínač témy | 51–58 | `shell/ThemeToggle` |
| └ navigácia pod lištou (< @tab, vodorovný posun) | 60–64 | `shell/NavPills` |
| **Rozcestník** `main[data-rz=hub]` | 67–209 | `(rozpocet)/page.tsx` |
| ├ hero: riadok zákazky, suma, štítky, pás skupín, legenda | 70–101 | `hub/Hero`, `SumCountUp`, `StatChips`, `GroupStrip` |
| ├ javisko 3D (obrázok + canvas) | 102–107 | `hub/MaketaScene`, `MaketaFallback` |
| ├ karta „Zostáva doriešiť“ (kruh + zoznam) | 110–137 | `hub/TodoCard` |
| ├ filtre + hľadanie | 139–150 | `hub/HubFilters` |
| ├ sekcie skupín | 152–204 | `hub/GroupSection` |
| │ ├ hlavička skupiny | 155–159 | GroupSection |
| │ ├ dlaždica modulu | 163–180 | `hub/ModuleTile` |
| │ └ tmavá dlaždica Zhrnutie | 182–200 | `hub/SummaryTile` |
| └ prázdny stav filtra | 205–207 | HubFilters |
| **Výmery zákazky** | 211–254 | `vymery/page.tsx` (komponent v Handoffe nie je) |
| **Prehľad zákaziek** | 256–285 | `zakazky/page.tsx` (komponent v Handoffe nie je) |
| **Sprievodca s AI plánom** | 287–360 | `novy/page.tsx` (komponent v Handoffe nie je) |
| **Prekrytie konfigurátora** `[data-rz=ovl]` | 362–834 | `modul/[kod]/page.tsx` |
| ├ tlačidlo „Rozcestník“ + Esc | 367–371 | (v Handoffe nie je, patrí k ModuleHeader) |
| ├ hlavička modulu | 374–406 | `modul/ModuleHeader` |
| │ └ živé súčty (iba Stavba) | 396–405 | `modul/LiveTotals` |
| ├ **Stavba** | 408–661 | |
| │ ├ lišta: prirážka, Interné/Pre klienta, Späť | 410–428 | `MarkupControl`, `ViewToggle`, `UndoButton` |
| │ ├ Interné – výmery bytu | 430–462 | `modul/VymeraChip` |
| │ ├ sekcie a riadky | 465–577 | `SectionCard`, `ItemRow`, `ItemCell` |
| │ │ ├ hlavička sekcie | 467–481 | SectionCard |
| │ │ ├ hlavička stĺpcov | 484–486 | SectionCard |
| │ │ ├ riadok | 488–519 | ItemRow / ItemCell |
| │ │ ├ duchový riadok AI | 521–534 | `modul/GhostRow` |
| │ │ └ detail riadku + editor režimu ceny | 536–570 | `ItemDetail`, `PriceModeEditor` |
| │ ├ spodné karty: Poznámky / Termín / Platobné podmienky | 579–622 | `NotesCard`, `TermCard`, `PaymentsTimeline` |
| │ └ náhľad pre klienta | 625–660 | `modul/ClientPreview` |
| ├ ostatné moduly (zástupný blok) | 663–668 | (v Handoffe nie je) |
| ├ **Zhrnutie** | 670–739 | `zhrnutie/page.tsx` |
| │ ├ 4 štatistiky | 672–680 | `zhrnutie/SummaryStats` |
| │ ├ prstenec podielov skupín + legenda | 682–703 | `zhrnutie/GroupDonut` |
| │ └ tabuľka modulov 1–17, réžia 18, súčty | 704–737 | `zhrnutie/ModuleTable`, `ShareBar` |
| ├ plávajúce tlačidlo „Asistent a kontrola“ | 743–749 | `asistent/AssistantFab` |
| └ panel asistenta | 750–832 | `asistent/AssistantPanel` |
| &nbsp;&nbsp;├ príkazový riadok + výsledok | 760–781 | `asistent/CommandLine` |
| &nbsp;&nbsp;├ návrhy cien | 782–802 | `asistent/PriceSuggestions` |
| &nbsp;&nbsp;├ kontrola súvislostí | 803–815 | `asistent/RelationChecks` |
| &nbsp;&nbsp;└ zoznam upozornení | 816–829 | `asistent/WarningList` |
| Letiaca ikona pre zdieľaný prechod | 836–837 | `lib/anim/useSharedTransition` |
| **Príkazová paleta (Ctrl K)** | 839–863 | `shell/CommandPalette` |

### 2.2 Skript

| Čo | Riadky |
|---|---|
| `data-props` (theme, screen, plan, $preview 1440 × 3300) | 867 |
| Formáty `NF2`, `NF4`, `NF1`, `NF02`, `NB` (NBSP), `eur`, `pct`, `DPH = 0.23` | 869–876 |
| `ICON` (19 ikon), `MESH_URL`, `TEX_URL` | 878–888 |
| `GROUPS` (kľúč, názov, id modulov, hex štítku, azimut 3D) | 890–895 |
| `MODS` (názvy, skupiny, náklad/predaj 2–18, `warn`) | 896–917 |
| `SECS` (9 sekcií Stavby) | 918 |
| `SEED` (51 položiek Stavby + väzby + ukážkové režimy) | 919–972 |
| `VYM` (9 výmer, 2 odvodené), `VNAME` | 973–979 |
| `seedModel()` (prirážka, výmery, položky, poznámky, termín, platby) | 981–994 |
| `vymVal()` (odvodené výmery) | 995–1000 |
| `calcItem()` (množstvo, nákup, predaj, riadok) | 1001–1012 |
| `calcModel()` (sekcie, súčty, prirážka, marža, s DPH) | 1013–1023 |
| `plural()` (1 / 2–4 / 5+) | 1024 |
| `constructor` – počiatočný stav, bindovanie | 1026–1052 |
| Životný cyklus, návrat focusu, zamknutie scrollu, `$`/`$$` | 1054–1091 |
| Pretáčanie čísel `fmtRoll`, `syncRolls` | 1093–1111 |
| Navigácia `go`, `toggleTheme`, `openModul`, `animOpen`, `closeModul` | 1113–1178 |
| Klávesnica `rootKey` (Ctrl K, Ctrl Z, Esc, číslice), `tilesKey` (šípky) | 1180–1216 |
| Naklopenie dlaždíc `tileEnter/Move/Leave` | 1218–1246 |
| Nástup rozcestníka `introHub`, `revealGroup`, `startFloat`, žmurkanie | 1248–1305 |
| 3D `initThree`, `focus3d`, `blur3d`, ťahanie | 1307–1389 |
| Paleta `openPalette`, `paletteBg`, `palType`, `palKey`, `onQ`, `norm` | 1391–1402 |
| Sprievodca `onWiz`, `onWizFile`, `makePlan`; `animPage`, `animZhrnutie` | 1404–1419 |
| `pageVals` – Výmery (1423–1432), Sprievodca (1433–1442), Zhrnutie (1443–1456) | 1420–1458 |
| `swapModul` (prepnutie modulu zo Zhrnutia) | 1459–1462 |
| `renderVals` – súčty (1466–1473), navigácia (1474–1477), dlaždice/filtre/todo (1479–1506), paleta (1508–1522), spoločné hodnoty (1524–1538) | 1465–1539 |
| Stavba: `item`, `parseNum`, `commit` (história), `undo`, `applyCell` | 1541–1578 |
| `cellFocus`, `cellChange`, `cellBlur` | 1579–1601 |
| Mriežka `gridKey` (Enter/šípky/Esc), `gridPaste` (TSV) | 1602–1629 |
| `onSlider`, `setMode`, `patchItem` | 1630–1643 |
| `toggleSec`, `toggleDetail`, `flashRow`, `fillPrice`, `missIds`, `nextMiss`, `jumpTo`, `openStavbaMiss` | 1644–1678 |
| Asistent: `toggleAsst`, `cmdType`, `cmdKey`, `cmdRun`, `cmdAccept`, `cmdReject`, `acceptSug`, `rejectSug`, `sugAll`, `addHydro` | 1680–1717 |
| `modulVals` – formátovače (1736–1743), výmery (1745–1752), sekcie/riadky (1754–1815), duchový riadok (1785–1793), detail (1794–1809), poznámky/splátky (1817–1827), asistent (1829–1842), návrat (1843–1865) | 1719–1866 |
| `Component.SUG` (návrhy cien) | 1868–1869 |

---

## 3. Obrazovky

Spoločné: obsah je v `mx-auto max-w-[1400px]`, bočné odsadenie `px-4` → `@tab:px-6` → `@desk:px-10`. Karty `rounded-3xl bg-card elev-card` (rádius 1,5 rem = `--radius-card`), podklad `bg-bg` + bodková mriežka `dots`. Číselné texty vždy s triedou `num` (tabulárne číslice).

### 3.0 Shell

**TopBar** (`Main:23–65`): `header @container sticky top-0 z-50 bg-bg dots`, vnútri `h-16` (64 px), `gap-2` (`@desk:gap-3`). Zľava doprava:

1. Logo – `button` s `aria-label="rozpočet – späť na rozcestník"`, mriežka 2 × 2 štvorčekov `9px` (`rounded-[3px]`, farby `bg-stavba`, `bg-povrchy`, `bg-interier`, `bg-rezia`) a text **„rozpočet“** (Sora 19 px bold). Klik → rozcestník.
2. Zákazka – iba `@desk` (≥ 1280): „**VZOR – s klimatizáciami**“ (semibold) + „**· verzia 1**“, max. šírka 250 px, `truncate`. Klik → Prehľad zákaziek.
3. NavPills (`nav aria-label="Obrazovky"`, od `@tab`): **„Rozcestník“, „Výmery“, „Zhrnutie“, „Zákazky“, „Nový rozpočet“** (`Main:1476`). Aktívna: `aria-current="page"`, `bg-card text-ink elev-card`; neaktívna `text-ink-2 hover:bg-card`; `h-11 rounded-xl px-2.5 text-[13px] font-medium` (`Main:1475`). „Rozcestník“ je aktívny iba keď nie je otvorený modul; „Zhrnutie“ keď je otvorený modul 19.
4. TotalsMini (`dl`, iba pri šírke kontajnera ≥ 1360 px): `dt` „**bez DPH**“, „**s DPH**“, „**zisk**“ (11 px ink-3), `dd` 14 px semibold, zisk `text-profit`; pretáčajú sa (`data-roll` = `tp`, `tv`, `tz`).
5. Hľadať – `h-11 rounded-2xl bg-card elev-card`, ikona lupy; od `@tab` text „**Hľadať**“ a `kbd` „**Ctrl K**“; pod `@tab` iba ikona + `sr-only` „Hľadať“. `ml-auto`, pri ≥ 1360 px `ml-1` (lebo `ml-auto` má TotalsMini).
6. ThemeToggle – `size-11 rounded-2xl bg-card elev-card`, `aria-label` „**Prepnúť na tmavý režim**“ / „**Prepnúť na svetlý režim**“, `aria-pressed={isDark}`; ikona mesiac (svetlý režim) / slnko (tmavý).
7. Pod `@tab`: druhý riadok NavPills `overflow-x-auto px-4 pb-2`.

**CommandPalette** (`Main:839–863`, logika `Main:1392–1402`, `Main:1508–1522`):
- Prekrytie `fixed inset-0 z-[70] bg-black/50 p-4 pt-[10vh]`; klik na pozadie zavrie (`paletteBg`).
- Dialóg `role="dialog" aria-modal="true" aria-label="Hľadať"`, `max-w-xl rounded-3xl bg-card elev-pop`.
- Vstup `h-14`, placeholder a `sr-only` label „**Hľadať konfigurátor, obrazovku alebo položku**“, vpravo `kbd` „**Esc**“.
- Položky (max. 24, `max-h-[52vh]` posun): štítok `bg-(--g-ink) text-card` (číslo modulu, `Σ`, `m²`, `≡`, `+`, alebo `1` pri položke), názov, druh vpravo (`text-xs text-ink-3`).
  - 1–18: názov modulu, druh „**Konfigurátor**“.
  - `Σ` „**Zhrnutie**“, `m²` „**Výmery zákazky**“, `≡` „**Prehľad zákaziek**“, `+` „**Nový rozpočet – sprievodca s AI plánom**“, druh „**Obrazovka**“.
  - Od 2 znakov dopytu aj všetkých 51 položiek Stavby, druh „**Položka · Stavba – práca**“ → skok na riadok.
- Filtrovanie: `norm(tag + ' ' + label).indexOf(norm(dopyt))` (malé písmená, bez diakritiky).
- Klávesy v poli: ↓/↑ cyklicky, Enter vykoná; Esc zavrie (rieši koreň). Aktívna položka `bg-card-2 font-semibold`.
- Prázdny stav: „**Nič sa nenašlo.**“
- Animácia otvorenia: opacity 0→1, y −12→0, scale 0,98→1, 200 ms `outCubic`.

### 3.1 Rozcestník (`screen=hub`)

Zhora nadol:

1. **Hero** (`Main:70–101`), `@lap`: 2 stĺpce `11fr / 10fr` (text | 3D), inak pod sebou.
   - `p` „**Zákazka VZOR – s klimatizáciami · verzia 1**“ (14 px ink-2).
   - SumCountUp: **66 131,21 €** (Sora 800, 42 px → `@tab` 60 px → `@desk` 82 px, `leading-none`) + „**bez DPH**“ (16 px → `@desk` 20 px ink-2). Pri načítaní nábeh 0 → suma.
   - StatChips (`h-11 rounded-full bg-card elev-card`): „**s DPH 23 %**“ 81 341,39 €, „**zisk**“ 10 659,20 € (`text-profit`), „**prirážka**“ 19,2 %, „**marža**“ 16,1 %.
   - GroupStrip: nadpis „**Rozdelenie sumy podľa skupín**“; pás `h-4 gap-1`, segment = `flex-grow` podľa sumy skupiny (min. 1), `rounded-full bg-(--g)`; `role="img"` s `aria-label` „Stavebné práce a inštalácie 25,6 %, Povrchy, okná a dvere 17,2 %, Interiér a vybavenie 54,5 %, Réžia a súhrn 2,8 %“. Legenda: štvorček, názov, suma, podiel; stĺpce: 1 → `@tab` 2 → `@lap` 1 → `@desk` 2.
   - Hodnoty skupín **[overené]**: stavba 16 912,81 € (25,6 %), povrchy 11 370,57 € (17,2 %), interiér 36 027,83 € (54,5 %), réžia 1 820,00 € (2,8 %).
2. **Javisko 3D** (`Main:102–107`): `aspect-[1168/880] max-w-[680px]`, obrázok `byt-maketa.webp` (`alt="Izometrická maketa bytu"`) a nad ním `canvas` (začína `opacity-0`, `cursor-grab touch-pan-y`), §7.
3. **TodoCard** (`Main:110–137`): `rounded-3xl p-5` (`@desk:flex p-6 gap-8`).
   - Kruh SVG 76 × 76, `r=30`, hrúbka 9, obvod 188,5, `strokeDashoffset = 188,5 × (1 − ok/18)`, `stroke-profit` na `stroke-card-2`, otočený −90°; `aria-label` „**14 z 18 konfigurátorov bez upozornení**“.
   - Nadpis „**Zostáva doriešiť**“, pod ním „**14 z 18** bez upozornení“.
   - Zoznam modulov s upozornením (stĺpce 1 → `@tab` 2 → `@desk` 4): štítok čísla `size-9 bg-(--g-ink) text-card`, názov, text `text-warn-ink`, šípka. Texty: 1 → „**4 položky bez ceny**“ (počítané), 2 → „**20 bez ceny**“, 13 → „**3 bez ceny**“, 17 → „**chýbajú množstvá**“. Klik na 1 otvorí Stavbu a skočí na prvú položku bez ceny; ostatné otvoria modul.
4. **HubFilters** (`Main:139–150`): skupina `role="group" aria-label="Filter konfigurátorov"`: „**Všetky** 18“, „**Rozpracované** 4“, „**S upozornením** 4“, „**Hotové** 14“ (`aria-pressed`; aktívny `bg-ink text-bg`, inak `text-ink-2 hover:bg-card-2`; počet `text-xs opacity-75`). Vpravo hľadanie `type="search"`, placeholder a `sr-only` „**Hľadať konfigurátor**“, šírka 100 % → `@tab` 288 px.
5. **GroupSection** × 4 (`Main:153–204`): hlavička – štvorček `--g`, `h2` názov (21 px → `@desk` 25 px), vpravo suma (Sora 18 px) + „**{podiel} zákazky**“. Mriežka dlaždíc: 1 stĺpec → `@tab` 2 → `@lap` 3 → `@desk` 5; medzery `gap-4`, `@tab:gap-y-10`, `@desk:gap-x-5`, odstup `mt-5` → `@tab:mt-9` (miesto pre ikony prečnievajúce nad dlaždicu).
6. **ModuleTile** (`Main:163–180`): `button` s `aria-label` napr. „**1 Stavba – práca, predaj 8 893,58 € bez DPH, 4 bez ceny, podiel 13,4 %**“. Vrstvy: `[perspective:1000px]` → `[data-tilt]` karta `p-2` → `[data-plate]` plocha `bg-(--g-soft) dots-g rounded-[20px]` → `[data-float]` → `img[data-icon]` (tieň `drop-shadow-[0_12px_12px_rgb(22_26_45/0.16)]`). Text: číslo „01“ (Sora 14 px ink-3; pri hoveri farba `--g-ink`), „{podiel} zákazky“, názov (15 px semibold, `@tab:min-h-10`), suma (Sora 22 px), odznak (§3.1 stavy).
   - < 768 px: dlaždica **naležato** – plocha 112 × 112 vľavo, text vpravo; ikona `-top-3 -bottom-1`.
   - ≥ `@tab`: na výšku – plocha `h-[124px]`, ikona prečnieva (`-top-8 -bottom-3`).
7. **SummaryTile** (`Main:182–200`, iba pri filtri „Všetky“ a ak dopyt sedí na „zhrnutie suhrn“): `bg-night text-night-ink min-h-[300px] p-6`, `@lap:col-span-2`, plocha `dots-g opacity-25`, ikona 19 vpravo hore (`h-[210px]` → `@tab` 250 px, `-top-9`). Texty: „**Súhrn zákazky**“, „**Zhrnutie**“ (26 px), „**Spolu bez DPH**“, suma (30 → `@tab` 36 px), „**s DPH 81 341,39 € · zisk 10 659,20 €**“. `aria-label` „Zhrnutie, spolu 66 131,21 € bez DPH“.
8. Prázdny stav: „**Filtru nezodpovedá žiadny konfigurátor.**“ (skupiny bez dlaždíc sa skryjú celé).

**Stavy dlaždice** (Handoff:185, DS:340–346): predvolená · hover/focus (naklopenie, ikona vystúpi, číslo vo farbe skupiny; focus = 3 px obrys `--color-focus` s odstupom 2 px) · „N bez ceny“ / „chýbajú množstvá“ (odznak `bg-warn-soft text-warn-ink`) · „Hotové“ (odznak `bg-profit-soft text-profit`) · skrytá filtrom · žmurknutie. Odznak: `inline-flex h-7 rounded-full px-2.5 text-xs font-semibold` + bodka `size-1.5 bg-current` (`Main:1482`). **Stav „Rozpracované“ nemá vlastný odznak**: filter „Rozpracované“ = „nie Hotové“ = to isté ako „S upozornením“ (`Main:1486–1488`, Handoff:220).

Klávesnica na rozcestníku: šípky medzi dlaždicami (`Main:1201–1216`), Enter (natívne tlačidlo), číslice 1–18 otvoria modul (`Main:1194–1199`), Ctrl/Cmd+K paleta.

### 3.2 Konfigurátor – spoločná kostra (moduly 1–19)

Prekrytie `fixed inset-x-0 bottom-0 top-16 z-40 bg-bg dots @container`, vnútri vlastný posun `overflow-y-auto overscroll-contain`, dokument má `overflow: hidden` (`lockScroll`, `Main:1089`). Obsah `pb-28 pt-4`.

1. Tlačidlo späť `data-rz="back"`: šípka + „**Rozcestník**“ + `kbd` „**Esc**“ (`h-11 rounded-2xl bg-card elev-card`). Po otvorení dostane focus.
2. **ModuleHeader** (`Main:374–406`), `mt-8 rounded-3xl p-5` (`@lap:flex gap-8 p-6`):
   - Plocha ikony `size-24` → `@tab` 132 px, `bg-(--g-soft) dots-g rounded-[20px]`; ikona `h-[128%] -top-7` vycentrovaná, tieň `0_14px_14px_rgb(22_26_45/0.18)`.
   - Nadtitulok `text-(--g-ink) 13px semibold`: „**Konfigurátor 01 · Stavebné práce a inštalácie**“ (vzor `'Konfigurátor ' + 2-miestne číslo + ' · ' + názov skupiny`), pri 19 „**Súhrn zákazky · VZOR – s klimatizáciami · verzia 1**“.
   - `h1` názov modulu (Sora 800: 28/36 → `@tab` 34/42 → `@desk` 40/48 px).
   - Stavba s chýbajúcimi cenami: tlačidlo „**4 položky bez ceny**“ ↓ (`bg-warn-soft text-warn-ink rounded-full h-11`) → postupne skáče na ďalšiu položku bez ceny.
   - Stavba bez chýbajúcich cien: odznak „**Hotové**“ (`bg-profit-soft text-profit`).
   - Moduly 2–18: riadok „**Predaj bez DPH** {suma} · {stav}“ (stav = `warn` alebo „Hotové“).
   - **LiveTotals** (iba Stavba, `Main:396–405`): „**Predaj bez DPH**“ 8 893,58 € (Sora 800 34/40 → `@tab` 44/52), „**Náklad**“ 7 411,32 €, „**Zisk**“ 1 482,26 € (profit), „**S DPH 23 %**“ 10 939,11 €, „**Prirážka**“ 20,0 %, „**Marža**“ 16,7 %. Mriežka 2 stĺpce → `@tab` 3; `@lap` šírka 380 px, `@desk` 460 px. Všetky sa pretáčajú (`mp`, `mn`, `mz`, `mv`, `mr`, `mm`).
3. Telo podľa modulu: Stavba (§3.3), moduly 2–18 (§3.7), Zhrnutie (§3.4).
4. AssistantFab + AssistantPanel (iba Stavba, Interné; §3.3.8).

### 3.3 Konfigurátor 1 · Stavba – práca (`screen=stavba`)

**3.3.1 Lišta** (`Main:410–428`), `mt-4 rounded-3xl bg-card p-3 @tab:px-5`, `flex-wrap`:
- `label` „**Prirážka modulu**“ + `input type=range min=0 max=50 step=0.5`, `accent-stavba-ink`, `aria-valuetext` napr. „20 %“, `min-w-36 flex-1 @tab:max-w-72`.
- Presné pole (`data-k="mk:m"`, `inputMode=decimal`, `w-14`, `sr-only` „**Prirážka modulu presne, v percentách**“) + „%“.
- **ViewToggle** `role="group" aria-label="Zobrazenie"`: „**Interné**“ / „**Pre klienta**“ (`aria-pressed`; aktívny `bg-card text-ink elev-card`, inak `text-ink-2`; `Main:1729`).
- **UndoButton**: ikona + „**Späť**“ + počet krokov (prázdne pri 0) + `kbd` „**Ctrl Z**“ (od `@tab`); `disabled` pri prázdnej histórii (`opacity-50`).

**3.3.2 Výmery bytu** (iba Interné, `Main:432–462`): nadpis „**Výmery bytu**“, vpravo odkaz „**Výmery zákazky** →“ (`text-(--g-ink)`). Čipy `rounded-2xl bg-card px-3.5 py-2.5 elev-card`, pri hoveri/úprave `ring-2 ring-(--g)`:
- zadaná: názov (12 px), pole `h-11 w-[88px] bg-card-2` (Sora 16 px bold, vpravo) + „m²“, `sr-only` „{názov} v m²“;
- odvodená: výraz z čipov (`rounded-md bg-(--g-soft) px-1.5 py-0.5 text-xs font-semibold text-(--g-ink)`) a operátorov (`text-ink-2`), „=“, hodnota, „m²“; needituje sa;
- počet: „**4 položky · 1 prepísaná**“ (Plocha stien), „2 položky“, „1 položka“… (`Main:1750`).
- Hover čipu zvýrazní naviazané riadky (aj cez odvodenú výmeru: hover na Laminát/Dlažbu zvýrazní Nivelizáciu, hover na Steny/Stropy/Zelenú zvýrazní bielu maľbu; `Main:1740`). Focus v poli výmery drží zvýraznenie.

**3.3.3 Sekcie** (`Main:465–577`), `flex-col gap-3`; každá `rounded-3xl bg-card elev-card`.
- Hlavička je `h3 > button` (`aria-expanded`, `min-h-16 px-4 @tab:px-5`): šípka (otočená o 90° pri otvorení), číslo „01“–„09“ (Sora 14 px ink-3), názov (Sora 17 px), počet „6 položiek“, odznak „**3 bez ceny**“ (ak treba), vpravo „{podiel} modulu“ (od `@tab`), „náklad“ + suma (od `@lap`), „predaj“ + suma (Sora 16 px).
- Predvolene otvorené sekcie: `open: {1: true, 2: true}` (`Main:1037`) = 02 Práce murárske a 03 Montáž dverí – presne tie s položkami bez ceny (Handoff:188 „s upozornením (otvorená predvolene)“). V aplikácii počítať dynamicky.
- Hlavička stĺpcov (iba od `@tab`, `aria-hidden`): „**#**“, „**Položka**“, „**Množstvo**“, „**MJ**“, „**Nákup / MJ**“ (iba `@desk`), „**Predaj / MJ**“, „**Spolu**“, prázdny (11 px semibold verzálky ink-3).
- Mriežka riadku (`Main:1849–1850`):
  - `< @tab`: `grid-cols-2` – názov cez 2 stĺpce; pod ním Množstvo (s viditeľným štítkom „Množstvo (m²)“), Predaj / MJ (štítok), Spolu (štítok), tlačidlo detailu → **riadok ako karta**.
  - `@tab`: `32px | 1fr | 96px | 36px | 112px | 112px | 44px` (#, položka, množstvo, MJ, predaj, spolu, ⋯) – nákup je iba v detaile.
  - `@desk`: `32px | 1fr | 100px | 40px | 112px | 112px | 116px | 44px` (+ Nákup / MJ).

**3.3.4 Riadok** (`Main:488–519`, hodnoty `Main:1754–1810`):
- Pozadie riadku `rounded-2xl px-2 py-1.5`: bez ceny `bg-warn-soft`, zvýraznený čipom `bg-(--g-soft)`, inak priehľadné.
- Bunky (`ItemCell`, `h-11 rounded-xl px-2.5 text-right text-sm num`):
  - Množstvo `data-c=0`: naviazané `bg-(--g-soft) font-semibold text-(--g-ink)`, inak `bg-card-2` (v teplom/zvýraznenom riadku `bg-card`).
  - Nákup / MJ `data-c=1`, placeholder „—“: bez ceny `bg-card ring-2 ring-inset ring-warn`; v režime cenník `readOnly bg-transparent text-ink-2`.
  - Predaj / MJ `data-c=2`, placeholder „—“: v režime `inherit` `bg-transparent ring-1 ring-inset ring-line` (vypočítané), inak `bg-card-2 font-semibold`. **Zápis do predaja prepne položku na pevnú cenu**, vymazanie vráti `inherit`.
  - Spolu: `text-sm font-semibold`, „—“ pri chýbajúcej cene.
  - Tlačidlo ⋯ `size-11`, `aria-expanded`, `aria-label` „Detail položky {názov}“.
- `aria-label` buniek: „Množstvo – {názov}“, „Nákup za MJ – {názov}“, „Predaj za MJ – {názov}“.
- Štítky pod názvom (`chip` = `inline-flex h-6 rounded-md px-1.5 text-xs font-medium`):
  - naviazané: „**↔ Plocha stien**“ (`bg-(--g-soft) text-(--g-ink)`);
  - prerušená väzba: „**ručne prepísané**“ (`bg-card-2 text-ink-2`) + tlačidlo „**vrátiť väzbu ↔ Plocha stien**“ (`h-11 rounded-xl bg-card-2 px-3 text-[13px] font-semibold text-(--g-ink)`);
  - „**vlastná prirážka 20,0 %**“, „**pevná predajná cena**“, „**cenník − rabat 12,0 %**“ (`bg-card-2 text-ink-2`);
  - bez ceny: „**bez ceny**“ (`bg-warn font-semibold text-[#12141C]`) + tlačidlo „**Doplniť cenu**“ (`h-11 rounded-xl bg-ink px-3.5 text-bg`) → otvorí sekciu, zvýrazní riadok, dá focus do Nákup / MJ (pri < `@desk` otvorí detail a focus dá tam).
- Stavy riadku (Handoff:187): predvolený · naviazaný · ručne prepísaný · vlastná prirážka · pevná cena · cenník − rabat · bez ceny · zvýraznený čipom · s duchovým riadkom · s otvoreným detailom. Ukážky v DS:355–365.

**3.3.5 Duchový riadok AI** (`Main:521–534`): `mt-2 rounded-2xl border-2 border-dashed border-ai bg-card px-3 py-2.5`. Obsah: AiTag „**AI**“ (`bg-ai-soft text-ai text-[11px] font-bold tracking-wide`), „**nákup / MJ** — → **35,00 €/ks**“, „**predaj / MJ** — → **42,00 €/ks**“, „**rozdiel** **+126,00 €**“, odôvodnenie „**Zdroj: priemer zo 6 zákaziek za 12 mesiacov.**“, tlačidlá „**Prijať**“ (`bg-ink text-bg`, neaktívne bez hodnoty) a „**Zamietnuť**“ (`bg-card-2`). Bez hodnoty: „[CENA]“, „[ROZDIEL]“, „[ODÔVODNENIE A ZDROJ NÁVRHU]“. Zobrazí sa, ak položka nemá cenu, je v režime `inherit`, má záznam v `SUG` a nebola zamietnutá.

**3.3.6 Detail riadku** (`Main:536–570`): `mt-2 rounded-2xl bg-card-2 p-4`, `@lap` 2 stĺpce `6fr / 5fr`.
- Ľavá časť – **PriceModeEditor**: „**Režim ceny**“, segment `role="group" aria-label="Režim ceny"`: „**Nákup + prirážka**“ (aktívny pri `inherit` aj `own`), „**Pevná predajná**“, „**Cenník − rabat**“ (aktívny `bg-ink text-bg`). Tri polia (1 stĺpec → `@tab` 3), vypočítané pole má tenký obrys `ring-1 ring-inset ring-line` a je `readOnly`, upraviteľné `bg-card`:
  - nákup + prirážka: „**Nákup / MJ**“ €, „**Prirážka (zdedená z modulu)**“ alebo „**Vlastná prirážka**“ %, „**Predaj / MJ**“ € (vypočítané);
  - pevná: „**Nákup / MJ**“ €, „**Pevná predajná cena / MJ**“ €, „**Prirážka**“ % (vypočítané);
  - cenník: „**Cenníková cena / MJ**“ €, „**Rabat**“ %, „**Nákup / MJ**“ € (vypočítané).
  - Pod tým `dl`: „**Prirážka = zisk / náklad**“, „**Marža = zisk / predaj**“, „**Zisk na položke**“ (profit), Sora 18 px; „—“ ak chýba cena alebo je náklad/predaj 0.
- Pravá časť: „**Výkres**“, „**Dodávateľ**“, „**Poznámka**“ (cez 2 stĺpce), všetko textové polia `h-11 bg-card`, placeholder „—“, a veta o väzbe:
  - „**Množstvo je naviazané na výmeru „Plocha stien“. Prepísaním množstva sa väzba preruší.**“
  - „**Množstvo je ručne prepísané. Pôvodná väzba: „Plocha stien“.**“
  - „**Množstvo nie je naviazané na výmeru.**“
- Úprava zdedenej prirážky v detaile prepne položku na „vlastná“ (ak sa líši od modulu).

**3.3.7 Spodné karty** (`Main:579–622`), 1 stĺpec → `@lap` 3:
- **NotesCard** „**Poznámky**“: textarea pre každú poznámku (`rows=2`, `sr-only` „Poznámka 1“), hodnoty: „**V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.**“, „**Nivelácia do hrúbky 3 mm.**“ Pridanie/odobratie poznámky **v dizajne nie je**.
- **TermCard** „**Termín**“: segment `aria-label="Spôsob určenia termínu"` „**Dohodou**“ / „**Dátumy**“; Dohodou → „**Termín bude určený vzájomnou dohodou.**“; Dátumy → `input type=date` „**Začiatok**“, „**Ukončenie**“.
- **PaymentsTimeline** „**Platobné podmienky**“: časová os (zvislá čiara `left-[6px] w-0.5 bg-line`, bodka `size-3.5 bg-(--g) ring-4 ring-card`), pole podielu `w-10` + „%“ (`sr-only` „Podiel 1. splátky v percentách“), suma vpravo (Sora 16 px), text udalosti („**po podpise ZoD**“, „**po ukončení prác a podpise preberacieho protokolu**“). Chyba súčtu: `role="alert"` `bg-error-soft text-error`: „**Súčet splátok je 90 %, musí byť 100 %.**“ Pridanie/odobratie splátky a úprava textu udalosti **v dizajne nie je**.

**3.3.8 Asistent a kontrola** (iba Interné):
- **AssistantFab** (`Main:744–749`): `absolute bottom-5 right-5 h-14 rounded-full bg-ink text-bg elev-pop`, text „**Asistent a kontrola**“ + odznak počtu `bg-warn text-[#12141C]` (počet = položky bez ceny + 1, ak chýba hydroizolácia → **5**), `aria-label` odznaku „5 upozornení“, `aria-expanded`.
- **AssistantPanel** (`Main:750–832`): `aside role="dialog" aria-label="Asistent a kontrola"`; < `@tab` cez celé prekrytie (`absolute inset-0`), od `@tab` vysúvací panel vpravo `w-[460px] inset-y-3 right-3 rounded-3xl elev-pop` (prekrýva obsah pri každej šírke). Hlavička „**Asistent a kontrola**“ + „AI“ + zatvoriť `aria-label="Zavrieť panel"`.
  - **CommandLine**: „**Príkaz v prirodzenom jazyku**“, pole (placeholder „**zaokrúhli predaj na 9 000 €**“, `sr-only` „Príkaz“), tlačidlo „**Spustiť**“ (aj Enter). Nerozpoznaný príkaz: „**Príkaz sa nepodarilo rozpoznať. Prototyp pozná príkaz „zaokrúhli predaj na 9 000 €“.**“ (`role="status"`). Výsledok v prerušovanom rámčeku `border-ai`: „prirážka 20,0 % → **21,48 %**“, „predaj 8 893,58 € → **9 000,00 €**“, odôvodnenie „**2 položky s vlastnou cenou sa nemenia. Prirážka zdedených položiek sa prepočíta tak, aby predaj modulu vyšiel presne na 9 000,00 €. Zdroj: výpočtový engine.**“, „**Prijať**“ / „**Zamietnuť**“.
  - **PriceSuggestions**: nadpis „**Návrhy cien pre položky bez ceny (4)**“, vpravo „**Prijať všetky**“ (neaktívne, ak žiaden návrh nemá hodnotu). Položka: názov, „**35,00 €/ks** – priemer zo 6 zákaziek za 12 mesiacov“ alebo „[CENA] €/ks – [ODÔVODNENIE A ZDROJ NÁVRHU]“, „**Prijať**“, „**Zamietnuť**“, „**Ukázať riadok**“. Prázdne: „**Žiadne návrhy.**“
  - **RelationChecks** „**Kontrola súvislostí**“: kruh `size-7` ✓ (`bg-profit-soft text-profit`) alebo ! (`bg-warn text-[#12141C]`): „**Stierkovanie má penetráciu**“, „**Obklad má špárovanie a silikón**“, „**Dlažba má niveláciu**“, „**Sprchový kút nemá hydroizoláciu**“ + tlačidlo „**Pridať položku**“ (po pridaní „Sprchový kút má hydroizoláciu“).
  - **WarningList** „**Upozornenia (4)**“: bodka `bg-warn`, názov položky, „**bez ceny · Práce murárske**“ (`text-warn-ink`), šípka → skok na riadok (pod 768 px najprv zavrie panel). Prázdne: „**Žiadne upozornenia.**“
- Stavy (Handoff:191): zatvorený (tlačidlo s počtom) · otvorený · návrh príkazu čaká · nerozpoznaný príkaz · žiadne návrhy. Stav „AI premýšľa / nedostupná / chyba“ **v dizajne nie je**.

**3.3.9 Náhľad pre klienta** (`Main:625–660`, `view: 'kli'`): skryje výmery, mriežku, spodné karty aj asistenta (Handoff:190). `article mx-auto max-w-[940px] rounded-3xl p-5 @tab:p-10`:
- Hlavička: prerušovaný rámček „**[LOGO FIRMY]**“ (`h-14 w-44`), vpravo „**Cenová ponuka**“ + „**[ČÍSLO PONUKY]**“.
- „**Stavba – práca**“ (Sora 26 px) + „**VZOR – s klimatizáciami · verzia 1**“.
- Ak chýbajú ceny: `role="status"` „**Interné upozornenie, v PDF nebude: 4 položky bez ceny.**“
- Hlavička stĺpcov (od `@tab`): „**Položka**“, „**Množstvo**“, „**Cena / MJ**“, „**Spolu**“ (`1fr 96px 104px 112px`).
- Všetky sekcie (aj zbalené), nadpis sekcie s predajom (`border-b-2 border-ink`), riadky: názov, množstvo s MJ („72,80 m²“, „— ks“ pri prázdnom), cena/MJ („4,80 €“ alebo „—“), spolu. < `@tab` 2 stĺpce bez Cena / MJ.
- Súčty: „**Spolu bez DPH**“ 8 893,58 €, „**DPH 23 %**“ 2 045,52 €, „**Spolu s DPH**“ 10 939,11 € (pozor, §9 R4: súčet nesedí o 1 cent).
- 3 stĺpce: „**Poznámky**“ (zoznam), „**Termín**“ (text alebo „1. 3. 2027 – 30. 4. 2027“, pri chýbajúcom dátume „[ZAČIATOK]“ / „[UKONČENIE]“), „**Platobné podmienky**“ („**50 %** po podpise ZoD – 5 469,56 €“).

### 3.4 Zhrnutie (`screen=zhrnutie`, modul 19)

Hlavička ModuleHeader s ikonou 19 a nadtitulkom „Súhrn zákazky · VZOR – s klimatizáciami · verzia 1“, `h1` „**Zhrnutie**“ (bez LiveTotals). Potom (`Main:670–739`):
1. **SummaryStats** (1 → `@tab` 2 → `@desk` 4 stĺpce): „**Spolu bez DPH**“ 66 131,21 € / „**17 modulov + režijné náklady**“; „**DPH 23 %**“ 15 210,18 €; „**Spolu s DPH**“ 81 341,39 €; „**Zisk**“ 10 659,20 € (profit) / „**prirážka 19,2 % · marža 16,1 %**“. Hodnota Sora 26 px.
2. Mriežka `@lap: 320px | 1fr`, `@desk: 380px | 1fr`:
   - **GroupDonut** „**Podiely skupín**“: SVG 120 × 120, `r=46`, hrúbka 15, `size-56`, segmenty s medzerou 1,6 jednotky; v strede „**Spolu bez DPH**“ + suma (Sora 19 px). Pod ním legenda ako na rozcestníku.
   - **ModuleTable** „**Moduly 1 – 17**“: hlavička „#“, „Modul“, „Náklad“ (`@desk`), „Predaj bez DPH“, „Zisk“ (od `@tab`), „Prirážka“ (`@desk`), „Podiel“. Stĺpce `@tab: 28px 1fr 116px 104px 150px`, `@desk: 28px 1fr 104px 116px 104px 72px 170px` (`Main:1453`). Riadok je `button` (`aria-label` „3 Zdravotechnika, predaj 2 522,74 € bez DPH“) → **prepne modul priamo v prekrytí** (`swapModul`, bez návratu na rozcestník). **ShareBar**: `h-2 rounded-full bg-card-2` s výplňou `bg-(--g)`, šírka = predaj / najväčší predaj × 100 % (min. 1,5 % pri nenulovej sume), vedľa podiel na zákazke. Prirážka „—“ pri nulovom náklade (Klimatizácie).
   - „**Moduly 1 – 17 spolu bez DPH**“ 64 311,21 €.
   - „**Režijné náklady**“ (nadpis) + riadok 18 (rovnaká mriežka).
   - Súčty: „Spolu bez DPH“, „DPH 23 %“, „**Spolu s DPH**“ (Sora 18 px), „Zisk“ (profit).
- Asistent tu nie je.

### 3.5 Výmery zákazky (`screen=vymery`)

`Main:211–254`, `pageVals` `Main:1423–1432`, rozsah `data-g="stavba"`:
- „**Zákazka VZOR – s klimatizáciami · verzia 1**“, `h1` „**Výmery zákazky**“ (32 → `@tab` 44 px), popis „**Po zmene výmery sa množstvá aj sumy naviazaných položiek prepočítajú. Odvodené výmery sú výraz z ostatných.**“
- 9 kariet (1 → `@tab` 2 → `@desk` 3 stĺpce): názov (Sora 18 px), štítok „**zadaná**“ / „**odvodená**“; zadaná – pole `h-14 w-40 bg-card-2` (Sora 26 px 800) + „m²“; odvodená – výraz z čipov = hodnota (26 px) + „m²“.
- „**Naviazané položky: 4 (+1 prepísaná)**“ (pri prepísaných vždy „prepísaná“ v jednotnom čísle – `Main:1429`), zoznam položiek ako tlačidlá: názov + štítok „**1 · Stavba – práca**“ alebo „**ručne prepísané**“; klik otvorí Stavbu a zvýrazní riadok.
- Úprava poľa ide cez ten istý `applyCell('v:…')` a históriu ako v Stavbe. Miestnosti (kódy 1.01…) **v dizajne nie sú**.

### 3.6 Prehľad zákaziek (`screen=zakazky`)

`Main:256–285`:
- `h1` „**Prehľad zákaziek**“, pod ním „**1 zákazka**“ (natvrdo), vpravo „**+ Nový rozpočet**“ (`h-11 rounded-2xl bg-ink text-bg`) → sprievodca.
- Jedna karta-tlačidlo (→ rozcestník): náhľad `byt-maketa.webp` `h-16`, „**VZOR – s klimatizáciami**“ (Sora 20 px), „**verzia 1 · [KLIENT] · [ADRESA]**“, „**Bez DPH**“, „**S DPH**“, „**Zisk**“ (Sora 18 px), odznak `bg-warn-soft text-warn-ink` „**14 z 18 bez upozornení**“. Mriežka `@tab` 3 stĺpce, `@desk: 1.5fr repeat(3, .8fr) auto`.
- Tabuľka, filtre, stav zákazky, vyhľadávanie **v dizajne nie sú**.

### 3.7 Sprievodca s AI plánom (`screen=sprievodca`, artboard s `plan=true`)

`Main:287–360`, rozsah `data-g="interier"`, polia `Main:1433–1442`:
- „**Nový rozpočet**“, `h1` „**Sprievodca s AI plánom**“; `@lap` 2 stĺpce `5fr / 6fr`.
- Karta „**Vstupy**“: mriežka 2 stĺpce, každé pole cez 2 stĺpce pod `@tab`, inak 1. Polia (štítok 12 px, box `h-11 rounded-xl bg-card-2`, jednotka vpravo): „**Typ objektu**“ (text), „**Rozsah**“ (text), „**Plocha**“ (decimal, „m²“), „**Výška**“ (decimal, „m“), „**Izby**“ (numeric), „**Kúpeľne**“ (numeric), „**WC**“ (numeric), „**Štandard**“ (text), „**Rozpočet klienta**“ (decimal, „€“), „**Termín**“ (`type=date`). „**PDF výkres**“ – `input type=file accept=application/pdf` cez 2 stĺpce. Tlačidlo „**Vytvoriť AI plán**“ (`h-12 w-full bg-ink`).
- Karta „**AI plán – kontrolný zoznam**“ + AI štítok. Pred plánom: „**Plán sa zobrazí po kliknutí na „Vytvoriť AI plán“.**“ Po pláne:
  - „**Konfigurátory na zapnutie**“: 18 zaškrtávacích políčok (`accent-(--g-ink)` farby skupiny, číslo, názov; 1 → `@tab` 2 stĺpce), predvolene všetky zapnuté; „**[ODÔVODNENIE VÝBERU KONFIGURÁTOROV A ZDROJ]**“.
  - „**Odhad výmer**“: 7 zadaných výmer (Plocha stien … Maľba zelená), „**[ODHAD] m²**“, štítok „**odhad, overiť zameraním**“ (`bg-warn-soft`).
  - „**Odhad sumy s rozptylom**“: „**[ODHAD SUMY] € ± [ROZPTYL] %**“; „**Rozpočet klienta:** {suma alebo —}“.
  - „**Otázky na obhliadku**“: „[OTÁZKA NA OBHLIADKU 1]“ … „3]“.
  - „**Založiť rozpočet**“ → v prototype iba prejde na rozcestník.
- Validácia vstupov, stav „AI pracuje“, úvodné položky plánu, poradie krokov **v dizajne nie sú**.

### 3.8 Konfigurátory 2–18

Rovnaká hlavička a prechod; telo je prerušovaný blok `min-h-56 border-2 border-dashed border-line` s textom (`Main:1727`) „**[KONFIGURÁTOR 02 · STAVBA – MATERIÁL – obsah vznikne podľa vzoru „1 · Stavba – práca“]**“ (číslo dvojmiestne, názov verzálkami). Bez lišty, LiveTotals a asistenta.

### 3.9 Rozloženia 1440 / 1024 / 390

| Prvok | 390 (< @tab) | 1024 (@lap) | 1440 (@desk) |
|---|---|---|---|
| TopBar | logo, ikona hľadania, téma; NavPills v 2. riadku | + NavPills v lište, „Hľadať“ + Ctrl K | + zákazka; mini súčty iba pri kontajneri ≥ 1360 px |
| Hero | 1 stĺpec, suma 42 px, legenda 1 stĺpec | 2 stĺpce 11fr/10fr, suma 60 px, legenda 1 stĺpec | suma 82 px, legenda 2 stĺpce |
| 3D | iba obrázok (3D sa nespustí pod 768 px) | 3D | 3D |
| TodoCard | zoznam 1 stĺpec | 2 stĺpce | `flex`, zoznam 4 stĺpce |
| Dlaždice | 1 stĺpec, naležato | 3 stĺpce, Zhrnutie cez 2 | 5 stĺpcov, Zhrnutie cez 2 |
| Mriežka Stavby | riadky ako karty (2 stĺpce) | 7 stĺpcov, nákup v detaile | 8 stĺpcov (s Nákup / MJ) |
| Hlavička sekcie | bez podielu a nákladu | + podiel, + náklad | rovnako |
| LiveTotals | pod názvom, 2 stĺpce | vpravo, 380 px, 3 stĺpce | 460 px |
| Detail riadku | 1 stĺpec | 2 stĺpce 6fr/5fr | rovnako |
| Spodné karty | pod sebou | 3 stĺpce | 3 stĺpce |
| Asistent | celé prekrytie | panel 460 px vpravo | panel 460 px vpravo |
| Zhrnutie tabuľka | 2 stĺpce (názov / predaj + pruh) | 5 stĺpcov | 7 stĺpcov |

Container queries: `@tab` = 48 rem, `@lap` = 64 rem, `@desk` = 80 rem (`css:74–76`). Kontajnery (`@container` = `container-type: inline-size`, `css:228–230`): `header` (`Main:23`), `main` rozcestníka (`hubCls`), `main` Výmery/Zákazky/Sprievodca, prekrytie konfigurátora (`Main:364`). Panel asistenta a FAB sú v kontajneri prekrytia. **Pozor:** kontajner v dokumente s klasickým zvislým posuvníkom je užší o šírku posuvníka (~15 px), takže pri okne 1024 px by sa rozcestník zobrazil v rozložení `@tab` (2 stĺpce), nie 3. Prekrytie konfigurátora tento problém nemá (dokument má počas neho `overflow: hidden`). Artboardy na plátne posuvník nemajú (výška iframe = výška obsahu) **[neoverené]**. Odporúčanie v §9 R25.

### 3.10 Tmavý režim

- Prepína `data-theme="dark"` na koreni (`Main:20`); tokeny sa prepíšu v `css:1859–1895` (aj tiene a `color-scheme: dark`). Rozloženie sa nemení.
- Natvrdo tmavý text `text-[#12141C]` ostáva aj v tmavom režime na `bg-warn` (odznak „bez ceny“, počet na FAB, výkričník v kontrole) – zámer: tmavý text na jantárovej.
- `bg-night` (dlaždica Zhrnutie) je v tmavom režime `#2A2F45` (svetlejšia než podklad).
- `<helmet>` má natvrdo `a{color:#3550E6} a:hover{color:#12141C}` – v Main nie je žiadny `<a>` **[overené]**, v aplikácii použiť tokeny.
- 3D štítky majú farby `GROUPS.hex` (svetlé `-ink` odtiene) v oboch režimoch; model a textúra sa nemenia; plátno je priehľadné (cez neho vidno bodky podkladu).
- Prototyp nečíta systémové nastavenie ani si voľbu nepamätá; predvolená téma ide z prop `theme`.

---

## 4. Dáta v prototype

### 4.1 Skupiny (`Main:890–895`)

| Kľúč | Názov | Moduly | Hex štítku 3D (= svetlý `-ink`) | Azimut kamery (rad) |
|---|---|---|---|---|
| `stavba` | Stavebné práce a inštalácie | 1, 2, 3, 4, 17 | `#3550E6` | 0,0 |
| `povrchy` | Povrchy, okná a dvere | 5, 6, 7, 8, 9, 11 | `#C2185B` | 5,6 |
| `interier` | Interiér a vybavenie | 10, 12, 13, 14, 15, 16 | `#0B7F5A` | 0,85 |
| `rezia` | Réžia a súhrn | 18 (+ dlaždica 19) | `#6D3FE0` | 3,9 |

### 4.2 Moduly (`Main:897–917`, ikony `Main:878–886`)

Ikona `ICON[i]` = `docs/dizajn/assets/ikony/ikona-NN.webp` (NN = číslo modulu; mapa `blob-mapa.json`). **Slug/kód modulu v dizajne nie je** – jediný príklad je `stavba-praca` (Handoff:36). Náklad a predaj bez DPH, zisk, prirážka a podiel na predaji zákazky **[overené výpočtom; náklad/predaj sedia s `Zhrnutie!C6:D22, C28:D28` v opravenom Exceli]**:

| # | Názov | Skupina | Náklad | Predaj | Zisk | Prirážka | Podiel | Stav v prototype |
|---|---|---|---|---|---|---|---|---|
| 1 | Stavba – práca | stavba | 7 411,32 € | 8 893,58 € | 1 482,26 € | 20,0 % | 13,4 % | „4 bez ceny“ (počítané) |
| 2 | Stavba – materiál | stavba | 1 710,00 € | 1 881,00 € | 171,00 € | 10,0 % | 2,8 % | „20 bez ceny“ |
| 3 | Zdravotechnika | stavba | 2 293,40 € | 2 522,74 € | 229,34 € | 10,0 % | 3,8 % | Hotové |
| 4 | Elektroinštalácia | stavba | 3 218,49 € | 3 615,49 € | 397,00 € | 12,3 % | 5,5 % | Hotové |
| 5 | Podlaha | povrchy | 738,58 € | 955,04 € | 216,46 € | 29,3 % | 1,4 % | Hotové |
| 6 | Kamenárstvo | povrchy | 220,00 € | 242,00 € | 22,00 € | 10,0 % | 0,4 % | Hotové |
| 7 | Okná | povrchy | 1 855,19 € | 2 078,69 € | 223,50 € | 12,0 % | 3,1 % | Hotové |
| 8 | Kovovýroba | povrchy | 519,11 € | 574,65 € | 55,54 € | 10,7 % | 0,9 % | Hotové |
| 9 | Batérie / sanita / obklad / dlažba / radiátory | povrchy | 3 995,50 € | 4 780,38 € | 784,88 € | 19,6 % | 7,2 % | Hotové |
| 10 | Svietidlá | interier | 681,65 € | 983,61 € | 301,96 € | 44,3 % | 1,5 % | Hotové |
| 11 | Dvere | povrchy | 2 376,39 € | 2 739,80 € | 363,41 € | 15,3 % | 4,1 % | Hotové |
| 12 | Drez, batéria a vybavenie kuchyne | interier | 544,46 € | 653,35 € | 108,89 € | 20,0 % | 1,0 % | Hotové |
| 13 | Vstavaný nábytok | interier | 21 946,71 € | 25 866,05 € | 3 919,34 € | 17,9 % | 39,1 % | „3 bez ceny“ |
| 14 | Elektrospotrebiče | interier | 2 277,48 € | 2 798,58 € | 521,10 € | 22,9 % | 4,2 % | Hotové |
| 15 | Čalúnenie | interier | 430,00 € | 500,00 € | 70,00 € | 16,3 % | 0,8 % | Hotové |
| 16 | Mobiliár | interier | 4 343,73 € | 5 226,24 € | 882,51 € | 20,3 % | 7,9 % | Hotové |
| 17 | Klimatizácie | stavba | 0,00 € | 0,00 € | 0,00 € | — | 0,0 % | „chýbajú množstvá“ |
| 18 | Režijné náklady | rezia | 910,00 € | 1 820,00 € | 910,00 € | 100,0 % | 2,8 % | Hotové |
| 19 | Zhrnutie | rezia | – | – | – | – | – | – |

Presné hodnoty v `MODS` sú nezaokrúhlené (napr. `p: 1880.9978`, `p: 3615.490822`). Zákazka spolu **[overené]**: náklad 55 472,01 €, predaj bez DPH **66 131,21 €**, DPH 23 % **15 210,18 €**, s DPH **81 341,39 €**, zisk **10 659,20 €**, prirážka 19,2 %, marža 16,1 %; moduly 1–17 spolu 64 311,21 €. Zhoduje sa s Handoff:228 a so zadaním.

Pozn.: poradie hárkov v Exceli je iné (Klimatizácie sú 5. hárok), prototyp číslovanie berie podľa hárku Zhrnutie.

### 4.3 Výmery (`Main:973–978`, hodnoty `Main:984`)

| Kód | Názov | Hodnota | MJ | Druh | Naviazané položky (id) |
|---|---|---|---|---|---|
| `steny` | Plocha stien | 72,80 | m² | zadaná | r10, r25 (prerušená), r26, r27, r70 |
| `stropy` | Plocha stropov | 36,00 | m² | zadaná | r22, r73 |
| `laminat` | Podlaha – laminát | 30,24 | m² | zadaná | r49 |
| `dlazba` | Dlažba 60 × 60 | 6,40 | m² | zadaná | r50, r51 |
| `podlahy` | Podlahy spolu | 36,64 | m² | odvodená: `Laminát + Dlažba` | r29 |
| `obklad` | Obklad 120 × 60 | 14,30 | m² | zadaná | r56, r57 |
| `mozaika` | Mozaika 30 × 30 | 2,50 | m² | zadaná | r58, r59 |
| `zelena` | Maľba zelená | 13,20 | m² | zadaná | r71 |
| `biela` | Maľba biela | 95,60 | m² | odvodená: `Steny + Stropy − Zelená` | r72 |

Odvodené výmery sú natvrdo v `vymVal` (`Main:995–1000`), výraz pre zobrazenie je v `VYM[].expr` (pole `[kód, krátky názov]` a operátorov `'+'`, `'−'`). MJ je vždy „m²“ (natvrdo v šablóne). Miestnosti nie sú.

### 4.4 Položky Stavby (`Main:919–972`, model `Main:981–994`)

Zdroj: `docs/zdroj/stavba.seed.json` – **51 položiek, 9 sekcií, 0 rozdielov** v sekcii, riadku Excelu, predmete, množstve, MJ, výkrese, nákupe, dodávateľovi a poznámke **[overené skriptom]**. Dizajn **pridal** stĺpec väzby na výmeru (tabuľka 4.3) a ukážkové režimy. Id položky = `'r' + riadok Excelu` (r7 … r95), pridaná hydroizolácia má id `h1`.

Sekcie (`SECS`, `Main:918`) a súčty **[overené]** (zhodné so zadaním 03/04):

| # | Sekcia | Položiek | Bez ceny | Náklad | Predaj | Podiel na module |
|---|---|---|---|---|---|---|
| 01 | Práce búracie | 6 | 0 | 682,20 € | 818,64 € | 9,2 % |
| 02 | Práce murárske | 12 | 1 (r28) | 3 326,50 € | 3 991,79 € | 44,9 % |
| 03 | Montáž dverí | 8 | 3 (r39, r40, r41) | 320,00 € | 384,00 € | 4,3 % |
| 04 | Montáž podláh | 5 | 0 | 510,37 € | 612,44 € | 6,9 % |
| 05 | Práce obkladačské | 9 | 0 | 1 235,20 € | 1 482,24 € | 16,7 % |
| 06 | Práce maliarske | 4 | 0 | 517,06 € | 620,47 € | 7,0 % |
| 07 | Ostatné práce | 3 | 0 | 450,00 € | 540,00 € | 6,1 % |
| 08 | Montáž doplnkov | 2 | 0 | 60,00 € | 72,00 € | 0,8 % |
| 09 | Iné náklady | 2 | 0 | 310,00 € | 372,00 € | 4,2 % |

Riadky so zvláštnym stavom (ostatné sú `inherit`, prirážka 20 %):

| Id | Predmet | Stav | Hodnoty |
|---|---|---|---|
| r25 | Penetrovanie stien murárske práce | väzba `steny` **prerušená** (`broken: true`) | 72,80 m² × 0,80 / 0,96 = 69,89 € |
| r28 | Montáž rozvodov - vzduchotechnika | bez ceny | 2 ks |
| r29 | Nivelizácia do hr. 3 mm | väzba `podlahy`, cena na 4 desatinné miesta | 36,64 m² × 6,4930 / 7,7916 = 285,48 € |
| r39 | Osadenie interiérových dverí | bez ceny, AI návrh 35 €/ks | 3 ks |
| r40 | Montáž kovania | bez ceny, AI návrh bez hodnoty | 3 ks |
| r41 | Skrátenie/úprava dverí | bez ceny, AI návrh bez hodnoty | 1 ks |
| r42 | Doprava odvoz odpadu | **režim `fixed` 75,00 €** (= 62,50 × 1,2) | dodávateľ Majer |
| r94 | Prenájom a odvoz kontajnera na odpad | **režim `own` 20 %** (= prirážka modulu) | 160,00 / 192,00 € |
| r9 | Demontáž pôvodných vchodových dverí a zárubne… | poznámka „bezpecnostne dvere“, dodávateľ Majer | 56,00 / 67,20 € |

Texty položiek ostávajú v pôvodnom pravopise zo seedu (napr. „ukončovacách líšt L rofil“, Handoff:225). Úplný výpis 51 riadkov so zobrazenými hodnotami vznikol skriptom (pracovný priečinok), dá sa kedykoľvek vygenerovať znova.

Model položky v prototype (`Main:987–988`): `{ id, sec, name, qty, mj, vykres, cost, dod, note, link, broken, mode: 'inherit'|'own'|'fixed'|'list', own, fixed, list, rabat }`. Handoff typ `Polozka` (Handoff:70–78) pomenúva to isté po slovensky: `predmet, mnozstvo, vazba, vazbaPrerusena, nakupMj, rezim, vlastnaPrirazka, pevnaCena, cennikovaCena, rabat`.

### 4.5 Poznámky, termín, platby (`Main:990–992`)

- Poznámky: „V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.“, „Nivelácia do hrúbky 3 mm.“ (podľa zadania 03; seed má „nieje“, „zarubne“, „Nivelizácia“, bez bodiek).
- Termín: `{ mode: 'dohoda', od: '', do: '' }`.
- Platby: `[{ pct: 50, text: 'po podpise ZoD' }, { pct: 50, text: 'po ukončení prác a podpise preberacieho protokolu' }]` (seed: `podiel: 0.5`, `udalost`).
- Prirážka modulu `markup: 0.2`.

### 4.6 Zákazky, sprievodca, zástupné texty

- Zákazka: iba „VZOR – s klimatizáciami“, „verzia 1“, klient „[KLIENT]“, adresa „[ADRESA]“ – všetko natvrdo v markupe.
- Sprievodca: stav `wiz = { typ, plocha, vyska, izby, kup, wc, rozsah, standard, rozpocet, termin, pdf }` (`Main:1039`), `wizOff` = vypnuté moduly.
- Zástupné texty (Handoff:213–221 + Main): `[LOGO FIRMY]`, `[ČÍSLO PONUKY]`, `[KLIENT]`, `[ADRESA]`, `[CENA]`, `[ROZDIEL]`, `[ODÔVODNENIE A ZDROJ NÁVRHU]`, `[ODÔVODNENIE VÝBERU KONFIGURÁTOROV A ZDROJ]`, `[ODHAD] m²`, `[ODHAD SUMY] €`, `[ROZPTYL] %`, `[OTÁZKA NA OBHLIADKU 1–3]`, `[ZAČIATOK]`, `[UKONČENIE]`, `[KONFIGURÁTOR NN · NÁZOV – obsah vznikne podľa vzoru „1 · Stavba – práca“]`; v DS aj `[CENNÍK]`, `[RABAT]`, `[VÝPOČET]`.

### 4.7 AI – duchové riadky, návrhy, kontroly

- `Component.SUG` (`Main:1869`): `r39: { cost: 35, why: 'priemer zo 6 zákaziek za 12 mesiacov' }`, `r40`, `r41`, `r28`: `{ cost: null }`.
- Duchový riadok pri r39: nákup 35,00 €/ks, predaj 42,00 €/ks, rozdiel +126,00 € (= 3 × 35 × 1,2) **[overené]**.
- Kontroly súvislostí (`Main:1837`): prvé tri **natvrdo** `true`, štvrtá = existuje položka `h1`.
- Pridaná položka (`Main:1713`): `{ id: 'h1', sec: 4, name: 'Hydroizolácia sprchového kúta', qty: null, mj: '', cost: null, mode: 'inherit' }` – vloží sa za poslednú položku sekcie 05 Práce obkladačské, sekcia sa otvorí a riadok zabliká. Je bez množstva, MJ aj ceny (Handoff:219), takže pribudne „bez ceny“.

---

## 5. Logika prototypu (vstup → výstup, na testy)

### 5.1 Formátovanie (`lib/kalkulacia/format.ts`)

| Funkcia | Definícia | Príklady |
|---|---|---|
| `eur(x)` | `Intl.NumberFormat('sk-SK', {min: 2, max: 2})` + U+00A0 + `€` | `8893.583232` → „8 893,58 €“ (oddeľovač tisícov U+00A0) |
| `pct(x)` | `NF1(x × 100)` + U+00A0 + `%` (1 desatinné miesto) | `0.2` → „20,0 %“; `0.2148` → „21,5 %“ |
| množstvo `fq(q, mj)` | `null` → „“; MJ `m2`/`bm`/`m` → 2 desatinné; inak 0–2 | `3.7, m2` → „3,70“; `2, ks` → „2“; `1, bm` → „1,00“ |
| cena MJ `fpr(x)` | `null` → „“; ak má viac ako 2 desatinné miesta → 4, inak 2 | `6.493` → „6,4930“; `27.576` → „27,5760“; `0.8` → „0,80“ |
| MJ `mjL` | `m2` → „m²“, prázdne → „—“, inak bez zmeny | |
| prirážka v poli | `NF02(x × 100)` (0–2 desatinné) | `0.2` → „20“ |
| výsledok príkazu | `NF2(markup × 100) + ' %'` | „21,48 %“ |
| dátum `fd` | `YYYY-MM-DD` → `D. M. YYYY` | `2027-03-01` → „1. 3. 2027“ |
| `plural(n, a, b, c)` | 1 → a; 2–4 → b; inak c | `plural(4,'položka','položky','položiek')` → „4 položky“; 5 → „5 položiek“; 0 → „0 položiek“ |
| `parseNum(t)` | odstráni medzery (vrátane NBSP), `€`, `%`, `m²`, prvú čiarku zmení na bodku; prázdne → `null`; nečíslo → `null` | „9 000“ → 9000; „12,5 %“ → 12.5; „6.4“ → 6.4; „1.234,5“ → `null`; „“ → `null` |
| `norm(s)` | malé písmená, NFD, odstránenie diakritiky | „Zaokrúhli“ → „zaokruhli“ |

### 5.2 Výpočet (`lib/kalkulacia/engine.ts`)

`vymVal(m, k)`: `podlahy` = `laminat + dlazba`; `biela` = `steny + stropy − zelena`; inak `m.vym[k]`.

`calcItem(m, it)` (`Main:1001–1012`):
- `linked = link != null && !broken`; `qty = linked ? vymVal(link) : it.qty`.
- `fixed` → `sell = it.fixed`, `cost = it.cost`.
- `list` → `sell = it.list`, `cost = list × (1 − rabat)` (alebo `null`).
- `own` → `sell = cost × (1 + it.own)`.
- `inherit` → `sell = cost × (1 + m.markup)`.
- `miss = cost == null || sell == null` (aj pevná cena bez nákupu je „bez ceny“).
- `tc = miss ? 0 : (qty ?? 0) × cost`, `ts = miss ? 0 : (qty ?? 0) × sell`.

`calcModel(m)` (`Main:1013–1023`): súčty sekcií `{n, p, cnt, miss}`, modulu `n`, `p`, `z = p − n`, `miss`, `prir = n ? z/n : 0`, `marza = p ? z/p : 0`, `v = p × 1,23`. **Bez zaokrúhľovania; pri nulovom náklade vracia 0, nie null** (zadanie chce `null`).

Zákazka (`Main:1468–1473`): `tn`, `tp` = súčet modulov 1–18 (modul 1 živý, 2–18 z `MODS`), `tz = tp − tn`, s DPH `tp × 1,23`, prirážka `tz/tn`, marža `tz/tp`. Réžia (18) je v súčte a v Zhrnutí samostatne.

Kontrolné výstupy **[overené]**:

| Vstup | Výstup |
|---|---|
| seed | Stavba: náklad 7 411,32 €, predaj 8 893,58 €, zisk 1 482,26 €, s DPH 10 939,11 €, prirážka 20,0 %, marža 16,7 %, bez ceny 4 |
| seed | DPH Stavby (náhľad pre klienta) 2 045,52 € |
| `v:steny` = 80 | zmenia sa r10, r26, r27, r70 a r72 (biela 102,80 m²); r25 nie (prerušená); predaj 9 127,13 € |
| príkaz „zaokrúhli predaj na 9 000 €“ | `base` (náklad `inherit` bez chýbajúcich) = 7 188,82 €, `fixed` (predaj ostatných) = 267,00 €, `keep` = 2 → prirážka 0,214803… = **21,48 %**, predaj 9 000,00 € |
| to isté, keby všetky položky boli `inherit` | 9 000 / 7 411,31936 − 1 = **21,44 %** (= zlatý test zadania) |
| prijatie návrhu r39 (35 €) | bez ceny 3, predaj +126,00 € → 9 019,58 € |
| platby 50/50 zo sumy s DPH | prototyp: 5 469,56 € + 5 469,55 € (§5.5) |

### 5.3 Zápis bunky `applyCell(m, k, text)` (`Main:1556–1578`)

Kľúč `typ:id`. Neplatné číslo alebo záporné číslo = bez zmeny. Zmena sa zapíše až pri `blur` (Enter/šípky presúvajú focus → blur), Esc ju zahodí.

| Kľúč | Správanie |
|---|---|
| `q:<id>` množstvo | prázdne → `qty = null` a ak má väzbu, `broken = true`; ak je väzba aktívna a nové číslo sa líši od výmery o ≥ 0,005 → `broken = true`, `qty = číslo`; rovnaké číslo → bez zmeny |
| `c:<id>` nákup | v režime `list` ignorované; prázdne → `cost = null`; inak `cost = číslo` |
| `s:<id>` predaj | prázdne → `mode = 'inherit'`, `fixed = null`; číslo rovné aktuálnemu predaju (±0,00006) → bez zmeny; inak `mode = 'fixed'`, `fixed = číslo` |
| `om:<id>` prirážka položky (%) | v `inherit` a rovná modulu → bez zmeny; inak `mode = 'own'`, `own = číslo / 100` |
| `fp:<id>` pevná cena | prázdne → `null`; inak číslo |
| `lp:<id>` cenníková cena | prázdne → `null`; inak číslo |
| `rb:<id>` rabat (%) | 0–100 → `/100` |
| `vy:`, `do:`, `nt:` | text (orezaný) výkres / dodávateľ / poznámka |
| `v:<kód>` výmera | číslo ≥ 0 |
| `mk:m` prirážka modulu (%) | číslo ≥ 0 → `/100` |
| `pl:<index>` podiel splátky | číslo ≥ 0 |
| `note:<index>` poznámka | text bez orezania |
| `x1:`, `x2:`, `x3:` | vypočítané polia (readOnly), nespracujú sa |

`setMode(id, režim)` (`Main:1631–1642`): „markup“ z `fixed`/`list` → `inherit` (z `own` nič); „fixed“ → `fixed = aktuálny predaj`; „list“ → `list = aktuálny predaj`, `rabat = max(0, 1 − nákup/predaj)` (nákup ostane rovnaký). „vrátiť väzbu“ = `broken = false` (`Main:1769`).

### 5.4 História (`Main:1548–1554`, `Main:1630`)

- `commit(nový, tag)`: ak `tag` je rovnaký ako minule a od minulého zápisu uplynulo < 900 ms → do histórie nič nepribudne (zlúčenie), inak `hist = [...hist, starý].slice(-80)`.
- Značku má iba posuvník prirážky (`'mk'`) → celé ťahanie = 1 krok. Presné pole prirážky ide bez značky.
- `undo()`: vráti posledný snímok, vymaže rozpracovanú bunku a výsledok príkazu. Ctrl/Cmd+Z funguje iba v otvorenej Stavbe a iba keď sa práve needituje bunka (inak natívne späť v poli).
- Do histórie idú: bunky, posuvník, režim ceny, vrátenie väzby, prijatie návrhov, príkaz, pridanie položky, termín (prepínač aj dátumy), splátky, poznámky, výmery (aj z obrazovky Výmery). Nejdú: otvorenie sekcie/detailu, zobrazenie, filter, téma.
- Test: 81 zmien → `hist.length = 80`; dve zmeny posuvníka do 900 ms → +1 krok; zmena posuvníka po 1 s → +1 ďalší krok.

### 5.5 Splátky (`Main:1819–1826`)

`tot = Math.round(v × 100) / 100`; pre každú okrem poslednej `round(tot × podiel) / 100`; posledná = `tot − doteraz` iba ak súčet podielov = 100 %, inak tiež podiel. Chyba: `|súčet − 100| > 1e−9` → „Súčet splátok je {súčet} %, musí byť 100 %.“
- Seed: 10 939,11 × 50 % = 5 469,555 → `Math.round` → **5 469,56 €**, posledná **5 469,55 €** **[overené]**.
- Podiel `pl:0 = 40` → 4 375,64 € + 5 469,56 € (posledná už nie zvyšok) a chyba „Súčet splátok je 90 %, musí byť 100 %.“

### 5.6 Príkazový riadok (`Main:1691–1702`)

- Text sa normalizuje (`norm`), prázdny = „zaokrúhli predaj na 9 000 €“ (a dosadí sa do poľa).
- Jediný vzor: `/zaokruhli\s+predaj\s+na\s+([\d\s .,]+)/` → cieľ cez `parseNum`.
- `base` = Σ (množstvo × nákup) položiek `inherit` s cenou; `fixed` = Σ predaj ostatných položiek s cenou; `keep` = ich počet.
- `nová prirážka = (cieľ − fixed) / base − 1`; chyba, ak cieľ nie je, `base ≤ 0` alebo výsledok < 0.
- Prijať → `markup = nová` (1 krok histórie), vyprázdni pole. Zamietnuť → vyprázdni.
- Testy: „zaokrúhli predaj na 9 000 €“ → 21,48 %; „ZAOKRÚHLI predaj na 9000“ → to isté; „zaokrúhli predaj modulu na 9 000 €“ → **nerozpozná** (slovo „modulu“); „zaokrúhli predaj na 9.000“ → cieľ 9 → záporná prirážka → chyba; „zisk 1 700 €“ → chyba; „zaokrúhli predaj na 7 000 €“ → chyba (prirážka < 0).

### 5.7 Rozcestník – filtre a stavy (`Main:1480–1506`)

- `stat(id)`: `warn` → `{warn, text: warn}`, inak `{done, text: 'Hotové'}`. Modul 1: `warn = '{N} bez ceny'` ak `miss > 0`.
- Filtre: `all` všetko; `wip` = nie hotové; `warn` = s upozornením; `done` = hotové. Počty: `all = 18`, `wip = warn = počet s upozornením`, `done = 18 − warn`.
- Hľadanie: `norm(id + ' ' + názov)` obsahuje `norm(dopyt)`; dlaždica 19 iba pri filtri „Všetky“ a ak `'zhrnutie suhrn'` obsahuje dopyt.
- Testy: filter „Hotové“ → 14 dlaždíc (bez 1, 2, 13, 17, bez Zhrnutia); dopyt „okna“ → 7 Okná; dopyt „1“ → 1, 10–18 (a nie Zhrnutie, ak dopyt „1“ nie je v „zhrnutie suhrn“); dopyt „xyz“ → prázdny stav.
- Todo: zoznam modulov s upozornením; `ok = 18 − počet`; kruh `188,5 × (1 − ok/18)`.

### 5.8 Prepínač Interné / Pre klienta

`view: 'int' | 'kli'` (`Main:1845`). Pre klienta: zatvorí asistenta a detail, skryje výmery, mriežku, spodné karty a FAB; zobrazí `ClientPreview` z tých istých vypočítaných hodnôt (bez nákupu, prirážky, zisku). V prototype sa filtruje iba v klientovi.

### 5.9 Klávesnica

- Koreň (`Main:1181–1200`): Ctrl/Cmd+K paleta; Ctrl/Cmd+Z späť (Stavba); Esc v poradí: zavrieť paletu → (ak sa edituje bunka, nič) → zavrieť asistenta → zavrieť detail → zavrieť modul. Číslice na rozcestníku (nie v poli, bez modifikátora, bez palety): „1“ čaká 600 ms na druhú číslicu (10–18), iná číslica alebo 2 číslice otvoria hneď; mimo 1–18 nič.
- Dlaždice (`Main:1201–1216`): ←/→ = predchádzajúca/ďalšia v poradí DOM; ↑/↓ = najbližšia dlaždica aspoň 20 px vyššie/nižšie, skóre `dy × 3 + |dx|`.
- Mriežka (`Main:1602–1618`, iba polia s `data-r`): Enter a ↓ = rovnaký stĺpec o riadok nižšie, ↑ vyššie, ← iba keď je kurzor na začiatku, → iba na konci (preskočí skryté stĺpce, max. 3 pokusy); Esc = zahodiť rozpracovanú hodnotu a opustiť pole. **Tab** nemá vlastnú obsluhu (natívne poradie, blur = potvrdenie). `data-r` = poradie riadku v otvorených sekciách, `data-c` 0/1/2 = množstvo/nákup/predaj.
- Vloženie (`Main:1619–1629`): ak schránka obsahuje `\n` alebo `\t`, vezme prvý stĺpec každého riadku a zapíše ho do rovnakého stĺpca v nasledujúcich riadkoch, celé ako 1 krok histórie.
- Focus pri otvorení/zatvorení: otvorenie modulu → tlačidlo „Rozcestník“; zatvorenie → späť na dlaždicu; zatvorenie panelu → FAB; otvorenie panelu → príkazové pole; ak focus zmizne s odpojeným prvkom, po 80 ms sa vráti na koreň (`Main:1083–1087`).

### 5.10 Navigácia a skoky

- `go(page)` zatvorí modul, panel, paletu, odroluje navrch, spustí `animPage`.
- `openModul(id)` – zdieľaný prechod z dlaždice, ak je rozcestník navrchu; inak iba prelínanie.
- `swapModul(id)` (zo Zhrnutia) – bez prechodu, prekrytie opacity 0,2 → 1.
- `jumpTo(id)` (paleta, Výmery, upozornenia, „Ukázať riadok“) → otvorí Stavbu (ak nie je), po 520 ms (30 ms pri obmedzenom pohybe) otvorí sekciu, prepne na Interné, odroluje na riadok (stred, plynulo), 3 px obrys `--g` na 1 100 ms a mierne „pulznutie“.
- `nextMiss` cykluje položky bez ceny v poradí modelu (r28, r39, r40, r41) a dáva focus do nákupu.

---

## 6. Animácie

### 6.1 Úplná tabuľka (Main + DS „Pravidlá animácií“ DS:384–403)

Všetky cez anime.js v4; pri `prefers-reduced-motion` alebo bez anime.js sa nič z toho nespustí a stav sa prepne okamžite.

| Čo | Spúšťač | Cieľ | Vlastnosti | Trvanie | Easing | Stagger / oneskorenie | Riadky |
|---|---|---|---|---|---|---|---|
| Nábeh sumy zákazky | načítanie rozcestníka | text `hero-sum` | `{v: 0 → suma}` → text `eur(v)` | 1100 ms | `outExpo` | – | Main:1255, DS:385 |
| Nástup hero | načítanie | `[data-hero]` (4 bloky) | opacity 0→1, y 18→0 | 420 | `outCubic` | stagger 70, časová os od 0 | Main:1259, DS:386 |
| Karta „Zostáva doriešiť“ | načítanie | `[data-rz=todo]` | opacity 0→1, y 22→0 | 420 | `outCubic` | na časovej osi od 260 ms | Main:1260 (v DS nie je) |
| Kruh „bez upozornení“ | načítanie | SVG kruh | strokeDashoffset 188,5 → cieľ | 900 | `outCubic` | od 300 ms | Main:1261, DS:388 |
| Pás rozdelenia | načítanie | `[data-seg]` | scaleX 0→1 (`origin-left`) | 520 | `outCubic` | stagger 90, od 380 ms | Main:1262, DS:387 |
| Vysunutie skupiny – hlavička | `onScroll({target, enter: 'bottom-=40 top'})` alebo už vo výreze; poistka po 1 200 ms | `[data-ghead]` | opacity 0→1, x −24→0 | 380 | `outCubic` | – | Main:1264–1272, 1293, DS:389 |
| Vysunutie skupiny – dlaždice | to isté | `[data-tile]` | opacity 0→1, y 34→0, scale 0,94→1 | 460 | `outCubic` | `stagger(55, {from: 'center', start: 80})` | Main:1294, DS:389 |
| Dopad ikon | to isté | `[data-icon]` | y −54→0, opacity 0→1 | spring | `spring({bounce: .58, duration: 620})` | `stagger(55, {from: 'center', start: 240})` | Main:1295, DS:390 |
| Vznášanie ikon | po dopade, stále | `[data-float]` | y −3 ↔ 4 px, `alternate`, `loop` | 2600 + (i % 5) × 260 | `inOutSine` | delay (i × 137) % 900 | Main:1298–1305, DS:391 |
| Žmurknutie | `setInterval` 5 200 ms, iba viditeľná ikona bez hoveru, iba ak je rozcestník navrchu a záložka viditeľná | 1 náhodná `[data-icon]` | scaleY [1, .86, 1], scaleX [1, 1.05, 1] | 280 | `inOutSine` | – | Main:1277–1283, DS:392 |
| Naklopenie dlaždice | `mousemove` | `[data-tilt]` | `createAnimatable(tilt, {rotateX: 140, rotateY: 140, ease: 'out(3)'})`; rotateY = px × 13°, rotateX = −py × 11° (px, py ∈ −0,5…0,5) | 140 (animatable) | `out(3)` | – | Main:1228–1235, DS:393 |
| Hover/focus dlaždice | `mouseenter`, `focus` | ikona / plocha / číslo | ikona translateZ 44, scale 1,1; plocha scale 1,04; číslo color → `--g-ink` (nie pri 19) | 240 / 240 / 200 | `outCubic` | – | Main:1220–1227, DS:393 |
| Návrat dlaždice | `mouseleave`, `blur` | tilt, ikona, plocha, číslo | rotateX/Y → 0, translateZ 0, scale 1; číslo → `--color-ink-3` | 480 / spring / 220 | `spring({bounce: .5, duration: 480})`, číslo `outCubic` | – | Main:1236–1246, DS:394 |
| Dlaždica → konfigurátor | klik na dlaždicu (aj číslica, todo) | prekrytie, letiaca ikona, `[data-rise]` | §6.2 | 430 | `inOutCubic` | rise: stagger 35 od 170 ms, 260 ms `outCubic` | Main:1130–1155, DS:395 |
| Otvorenie bez dlaždice | otvorenie z palety, navigácie, Výmer… | prekrytie | opacity 0→1 | 200 | `outCubic` | – | Main:1139 (v DS nie je) |
| Späť na rozcestník | Esc, tlačidlo | prekrytie, ikona | opačne, clip-path 0 → obdĺžnik dlaždice, rad 0→24 | 400 | `inOutCubic` | – | Main:1156–1178, DS:396 |
| Prepnutie modulu zo Zhrnutia | klik na riadok | prekrytie | opacity 0,2→1 | 220 | `outCubic` | – | Main:1461 (v DS nie je) |
| Pretočenie súčtov | zmena hodnoty `[data-roll]` o > 0,00005 | text čísla | stará → nová (`{v}` → text) | 280 | `outCubic` | – | Main:1095–1111, DS:397 |
| Zasvietenie súčtu | to isté (raz naraz na prvok) | farba prvku | color [`--g` (alebo `--color-stavba`), pôvodná] | 300 | `outCubic` | – | Main:1107, DS:397 |
| Rozbalenie sekcie | klik na hlavičku (iba otvorenie) | `[data-secbody]` | opacity 0→1, y −8→0 | 220 | `outCubic` | – | Main:1644–1647, DS:398 |
| Rozbalenie detailu | klik na ⋯ (iba otvorenie) | `[data-detail]` | opacity 0→1, y −8→0 | 220 | `outCubic` | – | Main:1648–1651, DS:398 |
| Zvýraznenie riadku | skok na riadok, pridanie položky | `[data-row]` | scale [1, 1.012, 1] + obrys 3 px `--g` na 1 100 ms (CSS) | 300 | `outCubic` | – | Main:1652–1658 (v DS nie je) |
| Panel asistenta | klik na FAB | `[data-rz=asst]` | opacity 0→1, x 36→0 | 240 | `outCubic` | – | Main:1681–1688, DS:399 |
| Výsledok príkazu | Spustiť | `[data-rz=cmd-res]` | opacity 0→1, y 8→0 | 220 | `outCubic` | – | Main:1699 (v DS nie je) |
| Paleta | Ctrl K / tlačidlo | dialóg | opacity 0→1, y −12→0, scale 0,98→1 | 200 | `outCubic` | – | Main:1392 (v DS nie je) |
| Stránky Výmery/Zákazky/Sprievodca | `go(page)` a načítanie | `[data-pcard]` | opacity 0→1, y 20→0 | 280 | `outCubic` | stagger 40 | Main:1408–1412 (v DS nie je) |
| AI plán | „Vytvoriť AI plán“ | deti `[data-rz=plan]` | opacity 0→1, y 12→0 | 240 | `outCubic` | stagger 25 | Main:1407 (v DS nie je) |
| Graf podielov – kruh | otvorenie Zhrnutia | `[data-donut]` | stroke-dasharray `0 C` → `podiel C−podiel` | 700 | `outCubic` | delay 200 + i × 110 | Main:1413–1416, DS:401 |
| Graf podielov – pruhy | to isté | `[data-zbar]` | scaleX 0→1 | 420 | `outCubic` | `stagger(28, {start: 260})` | Main:1417–1418, DS:401 |
| Kamera 3D | hover/focus dlaždice skupiny | objekt `t.az` | az → azimut skupiny (najbližšia otáčka) | 700 | `outCubic` | – | Main:1373–1379, DS:400 |
| Štítok 3D | to isté | `sprite.material.opacity`, mierka | zapnúť 1 (260 ms), ostatné 0 (160 ms); mierka [0,7, 1] | 260 / 160 / spring | `outCubic`; mierka `spring({bounce: .5, duration: 420})` | – | Main:1380 |
| Skrytie štítkov | `mouseleave`, otvorenie modulu | štítky | opacity → 0 | 200 | `outCubic` | – | Main:1382–1386 |
| Pootočenie pri scrolle | `onScroll({target: hero, enter: 'top top', leave: 'top bottom', sync: true})` | `t.scrollAz` | progress × 1,1 rad | sync | – | – | Main:1275, DS:400 |
| Samootáčanie | každý snímok | `t.az` | +0,0022 rad/snímok (nie pri ťahaní a zvýraznení) | – | – | – | Main:1346 |
| Prelínanie 3D | model a textúra načítané | canvas / obrázok | canvas opacity 0→1, obrázok 1→0 | 300 | `outCubic` | – | Main:1350–1355 |

Pravidlá z DS:276 a Handoff:197–204: mikrointerakcie do 300 ms, prechod dlaždice do 450 ms; spoločný hook `useAnime` (spúšťať v `useEffect`/`useLayoutEffect`, pri odpojení `revert()`, najprv prečítať `prefers-reduced-motion`); skrytý počiatočný stav nastavuje skript (`utils.set`), nie CSS; čísla sa pretáčajú cez pomocný objekt `{v}` a zápis do textu, cieľ vždy z enginu; jedna inštancia `createAnimatable` na dlaždicu; three.js vykresľovať iba viditeľnú scénu, azimut animovať cez `animate` na obyčajnom objekte. Po skončení animácií prototyp vždy vymaže inline `opacity`/`transform` (`onComplete`).

### 6.2 Zdieľaný prechod dlaždica → konfigurátor (`Main:1121–1178`)

Otvorenie (`openModul` → `animOpen`):
1. Na rozcestníku zmerať `rect` dlaždice `[data-tile=id]` a jej ikony `[data-icon]` (pred zmenou stavu).
2. Skryť 3D štítky (`blur3d`), nastaviť `modul = id`, `flySrc = ikona modulu`; vykresliť prekrytie.
3. Zamknúť scroll dokumentu, (pri 19 spustiť animácie Zhrnutia), odrolovať prekrytie navrch, dať focus na „Rozcestník“.
4. Ak nie je anime.js alebo je obmedzený pohyb → koniec (prekrytie sa ukáže hneď).
5. Ak dlaždica nie je (otvorenie odinakiaľ) → prekrytie opacity 0→1, 200 ms.
6. Vypočítať `inset` vzhľadom na prekrytie: `t = max(0, dlaždica.top − ovl.top)`, `r = max(0, ovl.right − dlaždica.right)`, `b = max(0, ovl.bottom − dlaždica.bottom)`, `l = max(0, dlaždica.left − ovl.left)`, `rad = 24`; hneď nastaviť `clip-path: inset(t r b l round 24px)`.
7. Animovať `{t, r, b, l, rad} → 0` za 430 ms `inOutCubic`, v `onUpdate` zapisovať `clip-path`; na konci `clip-path` zmazať.
8. Letiaca ikona `img[data-rz=fly]` (`fixed z-[60]`, `pointer-events-none`): skryť ikonu v hlavičke aj na dlaždici (`opacity 0`), postaviť letiacu ikonu na `rect` ikony dlaždice, animovať `left/top/width/height` na `rect` ikony v hlavičke (430 ms `inOutCubic`); na konci letiacu skryť a obe originály ukázať.
9. Obsah `[data-rise]` (hlavička, lišta, výmery, sekcie, karty, náhľad, zhrnutie): opacity 0→1, y 16→0, `stagger(35, {start: 170})`, 260 ms `outCubic`.

Zatvorenie (`closeModul`):
1. Ak sa už zatvára, nič. Ak nie je anime.js / obmedzený pohyb / prekrytie / dlaždica → hneď `finish`.
2. Zmerať prekrytie a dlaždicu (rozcestník je pod prekrytím stále vykreslený, takže dlaždica má platný `rect`).
3. Animovať `inset` z 0 na obdĺžnik dlaždice (`t` a `b` orezané na výšku prekrytia), `rad 0 → 24`, 400 ms `inOutCubic`.
4. Letiaca ikona opačne: z ikony hlavičky na ikonu dlaždice, 400 ms; na konci ukázať ikonu dlaždice.
5. `finish`: odomknúť scroll, `modul = null`, zatvoriť detail a panel, focus na dlaždicu.

Pre Next.js (Handoff:62): rozcestník musí ostať vykreslený pod prekrytím (paralelná trasa `@modal` + intercepting route `(.)modul/[kod]`, alebo prekrytie v layoute riadené URL); pri priamom otvorení `/modul/[kod]` bez dlaždice použiť prelínanie 200 ms a pri zatvorení dlaždicu dohľadať až po vykreslení rozcestníka.

### 6.3 Pretáčanie čísel (`Main:1093–1111`)

`renderVals` uloží cieľové hodnoty do `_rv` (`tp`, `tv`, `tz`, `tr`, `tm`, `mp`, `mn`, `mz`, `mr`, `mm`, `mv`); po vykreslení `syncRolls` porovná s predchádzajúcimi a pre každý `[data-roll=kľúč]`, ktorého hodnota sa zmenila o > 0,00005, animuje textový uzol z pôvodnej na novú hodnotu (280 ms `outCubic`, formát `pct` pre `tr`, `tm`, `mr`, `mm`, inak `eur`) a raz zasvieti farbou skupiny (300 ms). Prvé vykreslenie sa neanimuje (okrem nábehu hero sumy). Rovnaký kľúč môže mať viac prvkov (napr. `tp` v lište aj v hero).

### 6.4 Obmedzený pohyb

`this.rm = matchMedia('(prefers-reduced-motion: reduce)').matches` sa číta **iba raz** pri pripojení (`Main:1057`). Pri `rm`: žiadne animácie, 3D sa nespustí (ostane obrázok), skoky na riadok s `behavior: 'auto'` a oneskorením 30 ms namiesto 520 ms, prechod modulu bez clip-path. Obsah je viditeľný, lebo skrytý stav nastavuje až skript. V aplikácii odporúčam reagovať aj na zmenu nastavenia za behu.

---

## 7. 3D scéna (`Main:1307–1389`, DS:405–418)

**Kedy sa spustí:** pri pripojení, ak nie je obmedzený pohyb, šírka koreňa ≥ 768 px a existuje `window.THREE` (`Main:1061`). Na mobile (< 768) a pri obmedzenom pohybe ostáva obrázok `byt-maketa.webp`. Pri zmene šírky za behu sa rozhodnutie nemení.

**Načítanie modelu:** prototyp stiahne `MESH_URL` ako JSON `{ glb: "<base64>" }`, dekóduje a zavolá `new GLTFLoader().parse(buffer, '', onLoad, onError)` (`Main:1356–1369`). V repozitári je už dekódovaný `docs/dizajn/assets/maketa/byt-maketa.glb` → v aplikácii `useGLTF('/assets/…/byt-maketa.glb')`.

**Obsah GLB [overené skriptom]:** glTF 2.0 z `glTF-Transform v4.5.1`, `extensionsRequired: KHR_mesh_quantization` (GLTFLoader ho podporuje), 1 scéna → **1 uzol bez mena** (`translation ≈ [−0,001, 0,0009, −0,001]`, `scale 0,94979`) → **1 mesh bez mena**, 1 primitíva (POSITION int16 normalizované, NORMAL, TEXCOORD_0 uint16 normalizované; 74 292 vrcholov, 164 397 indexov), **1 materiál** (`doubleSided`, `roughness 0,8`, `metallic 0`, **bez textúry**), žiadne obrázky, animácie ani kamery. Rozmer modelu ≈ x ±0,95, y ±0,29, z ±0,84 (po mierke uzla). **Meshe nie sú rozdelené podľa skupín – nedajú sa farebne zvýrazniť.**

**Textúra:** samostatný obrázok `TEX_URL` = `byt-maketa-textura.webp` (2048 × 2048, bez alfy). Po načítaní: `CanvasTexture(img)`, `flipY = false`, `colorSpace = SRGBColorSpace`, `anisotropy = 4`, priradiť ako `material.map` každému meshu, `needsUpdate = true` (`Main:1364–1367`). Chyba textúry = chyba 3D (ostane obrázok).

**Renderer:** `WebGLRenderer({ canvas, antialias: true, alpha: true })`, `setPixelRatio(min(dpr, 2))`, `outputColorSpace = SRGBColorSpace`, `shadowMap.enabled = true` (typ nenastavený = predvolený three r187), tone mapping nenastavený (predvolene žiadny). Priehľadné pozadie.

**Kamera:** `OrthographicCamera(−1, 1, 1, −1, 0.1, 40)`; pri zmene veľkosti `s = 1,06`, `left = −s·a`, `right = s·a`, `top = s`, `bottom = −s` (a = šírka/výška javiska), `setSize(w, h, false)`. Poloha (`place`, `Main:1329`): `az = t.az + t.scrollAz`, elevácia `0,6155 rad` (35,26°, izometria), vzdialenosť 9: `pos = (9·cos(el)·sin(az), 9·sin(el) + lookY, 9·cos(el)·cos(az))`, `lookAt(0, lookY, 0)`. Štartový azimut 0,35 rad. `lookY` = 0,25, po načítaní = výška modelu × 0,42 (≈ 0,24).

**Model:** vycentrovaný v x/z, spodok na y = 0 (`position = (−c.x, −box.min.y, −c.z)`), všetky meshe `castShadow` aj `receiveShadow`, vložený do `pivot` skupiny.

**Svetlá:** `HemisphereLight(0xffffff, 0xe9ecf7, 2.15)`; kľúčové `DirectionalLight(0xffffff, 2.0)` na (2,4; 5,4; 2,0), tieň 2048², kamera tieňa ±2,4, near 0,5, far 14, `radius 8`, `bias −0,0006`; výplň `DirectionalLight(0xffffff, 0.9)` na (−3; 2,4; −2,2). Podložka `CircleGeometry(2.7, 72)` so `ShadowMaterial({ opacity: 0.2 })`, otočená o −π/2, y = −0,002, `receiveShadow`.

**Zvýraznenie skupiny (= štítky + kamera):** pre každú skupinu canvas 768 × 220: pilulka `g.hex` (šírka min(700, text + 72), výška 92, rádius 46, y 8), stopka `fillRect(381, 100, 6, 78)`, bodka kruh (384, 190) r 16, biely text `600 40px Inter` v strede (384, 55). `Sprite(SpriteMaterial({ map, transparent, opacity: 0, depthTest: false }))`, `center (0.5, 0.06)`, `renderOrder 10`, mierka (1,5; 0,43; 1) × `userData.s`, poloha `a = g.az + π` → `(−0,45·sin a, 0,52, −0,45·cos a)` = na strane modelu k danému azimutu. Hover/focus dlaždice (`focus3d`): kamera na `g.az − scrollAz` (najkratšou cestou), štítok skupiny sa zjaví, ostatné zmiznú; `mouseleave` a otvorenie modulu (`blur3d`) štítky skryjú a samootáčanie pokračuje.

**Otáčanie a ťahanie:** samootáčanie +0,0022 rad/snímok, ak sa neťahá a nie je zvýraznená skupina. `pointerdown` zachytí ukazovateľ, `pointermove` `az −= Δx × 0,009`, `pointerup/cancel` koniec. `touch-action: pan-y` (zvislý posun stránky ostáva).

**Kedy sa vykresľuje:** `requestAnimationFrame` beží stále, ale `render` sa volá iba ak je model pripravený, javisko je vo výreze (`IntersectionObserver`), rozcestník je navrchu (nie je otvorený modul, `page = hub`) a záložka je viditeľná. Veľkosť sleduje `ResizeObserver`.

**Záloha:** obrázok je pod canvasom od začiatku; po pripravení modelu sa prelínajú (300 ms). Chyba WebGL / GLB / textúry → `use3d = false`, canvas zmizne, obrázok ostane (`Main:1312–1314`).

**Prenos do R3F (DS:417 + poznámky):** `<Canvas orthographic dpr={[1, 2]} shadows …>`; aby sedel vzhľad, vypnúť tone mapping R3F (`flat`) a overiť typ tieňov (R3F pri `shadows={true}` nastaví PCFSoft, prototyp má predvolený typ) **[neoverené v dokumentácii R3F – overiť]**; `useGLTF` pre model, `useTexture`/`TextureLoader` pre textúru s `flipY = false`; `useFrame` na samootáčanie; štítky ako `Sprite` s `CanvasTexture` (alebo drei `Html`); `frameloop` prepínať podľa viditeľnosti.

---

## 8. Tokeny a CSS (`rozpocet.css`, Tailwind v4.3.5)

### 8.1 Farby (`css:42–73` svetlý, `css:1859–1891` tmavý; zhodné s DS:58–106 a DS:332–334)

| Token | Svetlý | Tmavý | Poznámka |
|---|---|---|---|
| `--color-bg` | #F5F6FA | #12141C | zo zadania |
| `--color-card` | #FFFFFF | #1A1D28 | zo zadania |
| `--color-card-2` | #EEF0F6 | #242838 | |
| `--color-line` | #E1E4EE | #2C3142 | |
| `--color-ink` | #12141C | #F2F4FA | |
| `--color-ink-2` | #474D63 | #C3C8D8 | |
| `--color-ink-3` | #5E657B | #9CA3B8 | |
| `--color-dot` | #D5D8E3 | #262A39 | bodky podkladu |
| `--color-night` | #12141C | #2A2F45 | dlaždica Zhrnutie |
| `--color-night-ink` | #FFFFFF | #F2F4FA | |
| `--color-focus` | #3550E6 | #AEBAFF | obrys focusu |
| `--color-stavba` / `-ink` / `-soft` | #5B74FF / #3550E6 / #E8ECFF | #8093FF / #AEBAFF / #252C55 | |
| `--color-povrchy` / `-ink` / `-soft` | #FF6B9A / #C2185B / #FFE7EF | #FF8FB3 / #FF9DBD / #4A2032 | |
| `--color-interier` / `-ink` / `-soft` | #2CCB97 / #0B7F5A / #DDF7EE | #4FDDB0 / #5FE0B7 / #143A2F | #0B7F5A na #DDF7EE = 4,43 : 1 (DS:310) |
| `--color-rezia` / `-ink` / `-soft` | #9B6BFF / #6D3FE0 / #EFE7FF | #B594FF / #C7AEFF / #30265A | |
| `--color-profit` / `-soft` | #0B7A4C / #DFF5EA | #4ADE9A / #133527 | zisk, Hotové |
| `--color-warn` / `-ink` / `-soft` | #FFB21E / #7A5300 / #FFF1CF | #FFC24D / #FFD27A / #3D3112 | bez ceny |
| `--color-error` / `-soft` | #C62828 / #FDE8E8 | #FF8A8A / #451C1C | chyba splátok |
| `--color-ai` / `-soft` | #4F5567 / #ECEEF4 | #B4BACB / #2A2E3E | štítok AI, prerušovaný okraj |

Premenné skupiny (`css:1896–1915`): `[data-g="stavba|povrchy|interier|rezia"]` nastaví `--g`, `--g-ink`, `--g-soft` na príslušné tokeny. Triedy `bg-(--g)`, `bg-(--g-soft)`, `text-(--g-ink)`, `ring-(--g)`, `stroke-(--g)`, `accent-(--g-ink)` sú štandardná syntax Tailwind v4 (arbitrárna premenná).

### 8.2 Typografia (`css:6`, `css:40`, DS:123–136)

- `--font-display: "Sora", ui-sans-serif, system-ui, sans-serif` (nadpisy, veľké sumy; 500–800), `--font-sans: "Inter", …` (text a tabuľky; 400–700). Google Fonts, `display=swap` (`Main:14`). V Next.js `next/font/google`.
- Základ: `text-[15px] leading-6 antialiased` (`Main:20`).
- Škála: suma zákazky Sora 800 82/60/42 px `tracking-tight`; súčet modulu Sora 800 44/34 px; H1 obrazovky Sora 800 40/34/28 px; H2 skupiny Sora 700 25/21 px; suma na dlaždici Sora 700 22 px; H3 sekcie/karty Sora 700 17–18 px; text Inter 400–600 15/24, v riadkoch 14/20; čísla v mriežke Inter 600 14 px tabulárne vpravo; doplnkový text Inter 400–500 13 px ink-2; hlavička stĺpca Inter 600 11 px verzálky `tracking-wide` ink-3.
- `--tracking-tight: −0,025em`, `--tracking-wide: 0,025em`, `--leading-tight: 1,25`.

### 8.3 Rádiusy, tiene, rozostupy

- `--radius-md .375rem`, `lg .5rem`, `xl .75rem`, `2xl 1rem`, `3xl 1.5rem`, `--radius-card 1.5rem` (`css:33–41`); ďalej arbitrárne `rounded-[20px]` (plocha ikony), `rounded-[3px]`, `rounded-[4px]`, `rounded-[5px]`.
- Tiene ako premenné (`css:1855–1858`, tmavé `css:1892–1893`):
  - `--rz-shadow-card`: svetlý `0 1px 2px rgb(22 26 45 / .05), 0 14px 34px -12px rgb(22 26 45 / .16)`; tmavý `0 1px 2px rgb(0 0 0 / .4), 0 16px 36px -12px rgb(0 0 0 / .6)`.
  - `--rz-shadow-pop`: svetlý `0 2px 6px rgb(22 26 45 / .08), 0 30px 70px -16px rgb(22 26 45 / .32)`; tmavý `0 2px 6px rgb(0 0 0 / .5), 0 30px 70px -16px rgb(0 0 0 / .75)`.
- `--spacing: .25rem` (štandard). Kontajnery `--container-tab 48rem`, `--container-lap 64rem`, `--container-desk 80rem` (`css:74–76`).

### 8.4 Vlastné triedy a pravidlá mimo štandardného Tailwindu

| Trieda / pravidlo | Definícia | Riadky |
|---|---|---|
| `.dots` | `background-image: radial-gradient(var(--color-dot) 1.25px, transparent 1.25px); background-size: 22px 22px` | css:977–980 |
| `.dots-g` | bodky farbou skupiny: `radial-gradient(color-mix(in srgb, var(--g) 38%, transparent) 1.4px, transparent 1.4px)` (záloha bez `color-mix`: `var(--g)`), `background-size: 14px 14px` | css:981–987 |
| `.num` | `font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1` | css:1162–1165 |
| `.elev-card` | `box-shadow: var(--rz-shadow-card)` | css:1402–1404 |
| `.elev-pop` | `box-shadow: var(--rz-shadow-pop)` (paleta, panel, FAB) | css:1405–1407 |
| `:focus-visible` | `outline: 3px solid var(--color-focus); outline-offset: 2px` | css:1916–1919 |
| kurzor | `button, [role=button], a, summary, input[type=range], input[type=checkbox], select { cursor: pointer }` | css:1920–1922 |
| placeholder | `input::placeholder, textarea::placeholder { color: var(--color-ink-3); opacity: 1 }` | css:1923–1926 |
| `.sc-interp` | `font: inherit; color: inherit` (iba runtime prototypu, v aplikácii netreba) | css:1927–1930 |
| `[data-theme=dark]` | tokeny + tiene + `color-scheme: dark` | css:1859–1895 |
| `@container (width >= 1360px)` | `@min-[1360px]:flex`, `@min-[1360px]:ml-1` | css:1523–1530 |
| `@media (hover: hover)` | Tailwind v4 obaľuje všetky `hover:` do tohto bloku (na dotykových zariadeniach hover neplatí) | css:1509 |

DS uvádza aj `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));` (DS:51) – v skompilovanom CSS sa nikde nepoužíva variant `dark:` (prototyp mení iba tokeny). Ukážka `@utility` v DS:113–119 je neúplná (chýba `dots-g`, `elev-pop`, tiene cez premenné a tmavé tiene) → preberať z `rozpocet.css`.

Kontrola tried: všetky triedy použité v `Main`, `Handoff` a `DS` sú v `rozpocet.css` skompilované **[overené skriptom]**.

---

## 9. Rozpory a otvorené otázky

Formát: **čo** – kde – **odporúčanie**.

**Výpočty a zlaté testy**

- **R1 Cieľ 9 000 €:** zadanie (PROMPT bod 4, 04:35, 04:42) 21,44 %; prototyp 21,48 % (r42 `fixed`, r94 `own` sa nemenia, `Main:946`, `Main:970`). 03:49 uvádza „20,0 % → 21,4 %“. – **Seed pre zlaté testy = Excel (všetky položky `inherit`, r25 naviazaná)** → 21,44 %. Ukážkové režimy (r25, r42, r94) dať do samostatnej testovacej fixtúry/ukážky a prijať, že screenshot Stavby sa od artboardu líši v týchto 3 riadkoch. Potvrdiť so zadávateľom.
- **R2 Zmena `steny` na 80:** 04:40 „zmení presne 5 položiek a bielu maľbu“; prototyp mení 4 + bielu (r25 je prerušená). – Rovnako ako R1: seed bez prerušenej väzby.
- **R3 Splátky:** PROMPT/03/04: 5 469,55 € + 5 469,56 €; prototyp 5 469,56 € + 5 469,55 € (podiel zo zaokrúhlenej sumy, `Main:1819–1823`). – Podiel počítať z **nezaokrúhlenej** sumy s DPH (decimal, ROUND_HALF_UP) → 5 469,55 €, posledná = zaokrúhlená suma − súčet = 5 469,56 €. Zapísať do testu.
- **R4 Súčet DPH v náhľade nesedí o cent:** Stavba 8 893,58 € + DPH 2 045,52 € = 10 939,10 €, ale „Spolu s DPH“ je 10 939,11 € (s DPH = nezaokrúhlený základ × 1,23). Pri zákazke to sedí (66 131,21 + 15 210,18 = 81 341,39). – Rozhodnúť pravidlo pre PDF: buď s DPH = zaokrúhlený základ + zaokrúhlená DPH (Stavba 10 939,10 €, porušuje zlatý test), alebo DPH = s DPH − základ (2 045,53 €). **Otázka pre zadávateľa**; odporúčam DPH dopočítať ako rozdiel, aby doklad sedel a zlatý test ostal.
- **R5 Prirážka/marža pri nulovom náklade:** prototyp 0 (`Main:1022`), Zhrnutie zobrazí „—“; zadanie `null`. – Engine `null`, UI „—“.
- **R6 Float vs. decimal:** prototyp float bez zaokrúhľovania. – decimal.js podľa zadania; body zaokrúhlenia: riadok nie, súčet sekcie/modulu/zákazky na 2 miesta až pri výstupe, DPH a s DPH z nezaokrúhleného základu (Excel `Zhrnutie!C31` to tak robí).
- **R7 Režim `list`:** Handoff:175 a DS:375 „predaj = cenníková cena, nákup = cenník × (1 − rabat)“; 02:28 „nákup = cenník × (1 − rabat) a predaj podľa (a) alebo (b)“; PROMPT iba „nákup = cenník × (1 − rabat)“. – Podľa dizajnu (predaj = cenník). Potvrdiť.
- **R8 Počty „bez ceny“:** prototyp 2 = 20, 13 = 3, 4/9/10 = Hotové (z 01:84); PROMPT bod 5: 46 / 6 / 2 / 2 / 1. – Počítať z dát; rozcestník bude mať 7 modulov s upozornením (1, 2, 4, 9, 10, 13, 17) a „11 z 18“. Uviesť ako známy rozdiel oproti artboardu.
- **R9 Dedenie prirážky:** 02:29 položka → sekcia → modul → projekt; dizajn iba modul + vlastná na položke. – Dizajn; sekčná/projektová prirážka v UI nie je.
- **R10 Výrazy výmer:** 02:34 všeobecný parser (+ − × /, zátvorky); dizajn 2 natvrdo výrazy (+, −). – Parser podľa 02, výraz vykresľovať ako čipy (premenná = čip, operátor = text) ako v dizajne.
- **R11 Kódy výmer:** 04:16–20 `podlaha_laminat`, `obklad_120x60`, `malba_zelena`; prototyp `laminat`, `obklad`, `zelena`, `podlahy`, `biela`. – Zvoliť jednu sadu (odporúčam z 04, lebo ich použijú ďalšie moduly); názvy na obrazovke podľa dizajnu.

**Trasy, štruktúra, assety**

- **R12 Trasy:** Handoff `/modul/[kod]`, `/zhrnutie`, `/vymery`, `/zakazky`, `/novy`; 02:39 `/zakazka/[id]/v/[verzia]/[modul]`. Dátový model má viac zákaziek a verzií. – Držať Handoff (PROMPT 3.1 a 3.4 to výslovne chcú); aktívnu zákazku a verziu riešiť v session/cookie. Otázka: majú byť odkazy zdieľateľné medzi zákazkami?
- **R13 Zhrnutie ako trasa vs. prekrytie:** Handoff `zhrnutie/page.tsx`, prototyp modul 19 v prekrytí. – `/zhrnutie` vykresľovať v rovnakom prekrytí (intercepting route), aby fungoval prechod z dlaždice 19 a Esc.
- **R14 Monorepo vs. jedna aplikácia:** 02:6 `apps/web` + `packages/*`; Handoff/PROMPT jedna aplikácia s `lib/…`. – Jedna aplikácia podľa Handoffu (`lib/ai` namiesto `packages/ai`).
- **R15 Assety `.png` vs `.webp`:** Handoff:61, :133, :210–212 `ikona-NN.png` 1024², `byt-maketa.png`; v repozitári `.webp` 512² (ikony), 1168 × 880 (maketa), textúra 2048². – Použiť `.webp` z repozitára, nezväčšovať.
- **R16 Cesty assetov:** Handoff plochý `public/assets/…`, DS `useGLTF("/assets/byt-maketa.glb")`; repozitár `assets/ikony/`, `assets/maketa/`. – Zvoliť jednu štruktúru (odporúčam zachovať `ikony/` a `maketa/`) a cesty mať v jednej konštante; žiadne `/_blob/`.
- **R17 Textúra GLB:** Handoff:133 „načíta sa priamo byt-maketa.glb“, ale GLB nemá textúru. – Textúru načítať zvlášť (`flipY = false`, sRGB, anisotropy 4).
- **R18 Zvýraznenie skupiny v 3D:** PROMPT 3.3 „farebné zvýraznenie skupiny“; GLB má 1 mesh. – Robiť ako prototyp (kamera + štítok). Skutočné farbenie by vyžadovalo nový GLB rozdelený podľa skupín – otázka pre zadávateľa.
- **R19 Slugy modulov 2–19:** v dizajne iba `stavba-praca`. – Navrhnúť (napr. `stavba-material`, `zdravotechnika`, …) a potvrdiť; číselné skratky 1–18 ostávajú.

**Funkcie, ktoré zadanie chce a dizajn nemá (alebo má inak)**

- **R20 Prihlásenie, používatelia/roly, nastavenia (DPH, min. prirážka, údaje firmy, limity AI), katalóg a cenník, dodávatelia, výkresy (PDF), audit log, porovnanie verzií, prepínač zákaziek/verzií, uzamknutá odoslaná verzia:** v dizajne nie sú. – Postaviť z existujúcich komponentov (Card, Segmented, Badge, NumberInput, tabuľka ako ModuleTable) a tokenov; obrazovky ukázať zadávateľovi pred dokončením.
- **R21 Prenesenie daňovej povinnosti a sadzba DPH:** PROMPT 4, 01:17; dizajn má „23 %“ natvrdo v textoch. – Texty „DPH {sadzba} %“ dynamicky; prepínač umiestniť napr. do Zhrnutia alebo nastavení zákazky (návrh), potvrdiť.
- **R22 PDF ponuka:** dizajn má iba náhľad pre klienta (03:52 chce A4). – Šablónu PDF odvodiť od `ClientPreview` (rovnaká typografia a štruktúra), zástupné texty `[LOGO FIRMY]` atď. ponechať.
- **R23 Pridanie položky:** 03:38 (na konci sekcie aj cez Ctrl+K, katalóg) – v dizajne nie je (iba „Pridať položku“ z kontroly súvislostí). – Doplniť riadok „Pridať položku“ v štýle tlačidla `bg-card-2` na konci sekcie a akciu v palete; potvrdiť vzhľad.
- **R24 Zoskupenie (sekcie/dodávatelia/výkresy), filter „iba upozornenia“, Znova (Ctrl+Shift+Z), F2, presun riadkov, hromadná prirážka, virtualizácia:** 02/03/04, v dizajne nie sú. – Redo a F2 doplniť bez nového UI (klávesy); ostatné odložiť alebo potvrdiť.
- **R25 Container queries a posuvník:** pri okne 1024 px s klasickým posuvníkom by rozcestník spadol do 2 stĺpcov. – Pre rozloženie stránok použiť media queries `md/lg/xl` (768/1024/1280, PROMPT to dovoľuje) a container queries nechať iba pre vnorené prvky; `@min-[1360px]` → `min-[1360px]:`. Overiť na screenshotoch Playwright (headless Chromium skrýva posuvníky **[neoverené]**).
- **R26 Téma podľa systému:** PROMPT 3.8; prototyp iba prop, bez `prefers-color-scheme` a bez zapamätania. – Systém + uložená voľba (cookie), `data-theme` nastaviť pred hydratáciou (bez bliknutia).
- **R27 Asistent:** prototyp pozná iba „zaokrúhli predaj na X“ (03 „…predaj modulu na…“ nerozpozná), návrhy cien natvrdo, 3 kontroly natvrdo OK. Text chyby obsahuje „Prototyp pozná príkaz…“. – Engine spätný výpočet + AI; deterministické pravidlá súvislostí v kóde (aj chýbajúce texty „Stierkovanie nemá penetráciu“ atď. v dizajne nie sú – navrhnúť v rovnakom tvare). Text „Prototyp pozná…“ nahradiť vecnou hláškou (napr. „Príkaz sa nepodarilo rozpoznať. Skúste napríklad „zaokrúhli predaj na 9 000 €“.“) – **potvrdiť, lebo PROMPT zakazuje prepisovať texty**.
- **R28 Stavy AI:** 01:71 a PROMPT 6 (premýšľa, streamovanie, nedostupná, limit) – v dizajne nie sú. – Tichý indikátor v štýle `text-ink-2` a pokojná hláška v paneli; ukázať zadávateľovi.
- **R29 Akcie duchového riadku:** 01:69 Prijať, Upraviť, Zamietnuť, hromadne; dizajn Prijať / Zamietnuť, hromadne iba „Prijať všetky“ v paneli. – Dizajn.
- **R30 Ďalšie kontroly:** 02:35 (množstvo 0, prirážka pod minimom, bez dodávateľa, text v číselnom poli, súčet splátok) – dizajn iba „bez ceny“ + súvislosti + chyba splátok. – WarningList zovšeobecniť (rovnaký riadok, iný text), počet na FAB = všetky upozornenia.
- **R31 Dlaždice:** 01:28–31 (zisk, počet položiek, posledná zmena, proužok podielu, stav Prázdny, vypnutý modul „Zapnúť“, poradie/skrytie adminom, top 3 sekcie pri hoveri) – v dizajne nie sú. Sprievodca však moduly zapína/vypína. – Dizajn; vzhľad vypnutej dlaždice **chýba – otázka** (návrh: dlaždica s `opacity` a tlačidlom „Zapnúť“).
- **R32 Rýchly prepínač mini dlaždíc** (01:36, 02:39) – v dizajne nie je (moduly sa prepínajú cez Zhrnutie, paletu a číslice iba na rozcestníku). – Dizajn.
- **R33 Stav „Rozpracované“:** prototyp = moduly s upozornením (Handoff:220). – Potvrdiť definíciu (napr. modul má položky, ale nie je skontrolovaný); dovtedy podľa prototypu.
- **R34 Prehľad zákaziek:** 01:47 tabuľka so stavom, verziou, prirážkou, poslednou zmenou, filtre; dizajn jedna karta a „1 zákazka“ natvrdo. – Zoznam kariet podľa dizajnu, počet so skloňovaním („1 zákazka / 2 zákazky / 5 zákaziek“); filtre/stavy potvrdiť.
- **R35 Sprievodca:** 01:62 dáva možnosti (typ: byt / dom / komerčný priestor; rozsah: kompletná / čiastočná / iba zariadenie; štandard: základný / stredný / vyšší) a pole „poznámka“; dizajn voľný text „kým nie sú známe možnosti“ (Handoff:217) a bez poznámky. Plán nemá úvodné položky ani poradie krokov; „Založiť rozpočet“ v prototype iba naviguje. – Zachovať vzhľad poľa, hodnoty ponúknuť cez `datalist` alebo `select` v rovnakom boxe; poznámku doplniť ako ďalšie pole – potvrdiť.
- **R36 Stĺpce mriežky:** 04:5 (výkres, celkom nákup, celkom predaj, dodávateľ, poznámka v mriežke); dizajn: výkres/dodávateľ/poznámka v detaile, bez „celkom nákup“. – Dizajn.
- **R37 Názvy akcií:** 03/04 „Naceniť“, dizajn „Doplniť cenu“. – Dizajn.
- **R38 Texty poznámok:** seed „nieje“, „zarubne“, „Nivelizácia“; dizajn „nie je“, „zárubne“, „Nivelácia“ (= 03:41). – Dizajn (04:7 tiež opravu žiada).
- **R39 Vizuálny smer 01** (Archivo, JetBrains Mono, ostré hrany bez tieňov, „mapa rozpočtu“, predloha `rozpoctovy-pult.html`) je nahradený dizajnom „Izometrická maketa“. Predloha v repozitári nie je. – Platí dizajn (PROMPT bod 1).
- **R40 Náhľad pre klienta filtrovaný iba v prehliadači** (prototyp). – Server Component / endpoint, ktorý nákup, prirážku ani zisk vôbec nevráti (PROMPT 5).
- **R41 Asistent iba v Stavbe:** PROMPT 6 hovorí o poradcovi všeobecne. – Pre moduly 2–18 zatiaľ podľa dizajnu bez FAB; potvrdiť pri ďalších zadaniach.
- **R42 Hlášky, ktoré dizajn nemá:** súbežná úprava („kto riadok zmenil“), automatické ukladanie (stav uloženia), chyby siete, prázdna zákazka (01:33 kroky „Zadať výmery → Vybrať konfigurátory → Naceniť“). – Navrhnúť v štýle `role="status"` riadkov (`bg-warn-soft`/`bg-error-soft`), ukázať zadávateľovi.

---

## 10. Čo som neoveril

- Správanie runtime `support.js` (React pod kapotou, vynechanie atribútu pri `null`, obalenie interpolácií do `.sc-interp`) – súbor v repozitári nie je; odvodené z kódu a CSS.
- Vzhľad artboardov naživo (nedajú sa vykresliť bez `support.js`; `screens/` je prázdny). Všetky popisy vzhľadu sú z markupu a tried.
- Či artboard na plátne pri 1024 px má posuvník (vplyv na `@lap`) a či headless Chromium v Playwright skrýva posuvníky.
- Predvolený typ tieňov v three r187 a predvolené nastavenia R3F (`shadows`, tone mapping, `flat`) – overiť v dokumentácii pri implementácii.
- Formát sk-SK v prehliadačoch (Node 20/ICU dáva U+00A0 ako oddeľovač tisícov; v niektorých prostrediach môže byť U+202F).
- Excel som čítal iba hárok Zhrnutie (cachované hodnoty) kvôli porovnaniu so sumami modulov; mapovanie ostatných hárkov nie je súčasťou tohto rozboru.
