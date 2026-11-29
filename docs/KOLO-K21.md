# Kolo k21 – tretí prechod očami (Správa do hĺbky) a nestály test histórie

Kolo k20 je v ostrej od 29. 11. 2026 15:22 UTC (verzia 2bfa3a5). Prvé dva prechody očami nad kópiou dát firmy (k19 –
23 nálezov, k20 – 24 nálezov) nestihli: Správu do hĺbky (editor dlaždice – Parametre, Z čoho sa skladá, Návrhy,
poradie, úprava štartu; Kroky, Dodávatelia, Zostavy, Prirážka a zobrazenie, Texty ponuky konfigurátora, Zvyklosti,
AI a kredit; úprava šablón miestností a jej prejav vo Výmerách; import cenníka z XLSX s úpravou), Čitateľa v nových
oblastiach, konfigurátory 09, 10 a 17 v novej zákazke a XLSX do hĺbky. K tomu E2E `k4-sprava-historia` zlyháva na
konci celej sady desk-1440 (dva výbery „Druh zmeny“ po obnovení stránky; k19 raz, k20 2 z 2). Kolo k21:

1. **P3 – tretí prechod očami** týchto oblastí nad čerstvou kópiou ostrých dát → nálezy (`§4`);
2. **T – nestály test histórie:** nájsť príčinu (chyba aplikácie, alebo testu / prostredia) a opraviť ju v kóde, nie
   opakovaním testu;
3. **B – opravy** nálezov P3, ktoré nezávisia od zadávateľa (`§2` doplní koordinátor po P3).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady
zadávateľa platia celé. Otázky pre zadávateľa (k17, k19 §4, k20 §4) kolo **nerieši**.

## 1. Rozhodnutia

Doplní koordinátor po P3.

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P3 – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k21-gen` (main 2bfa3a5) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K21/p/` – **kód nemení** |
| **T – nestály test** | `k21-t` · `/srv/macguyver/wt/k21-t` | 3324 · `macguyver_w3_test` | `components/sprava/historia/**`, `app/(rozpocet)/sprava/historia/**`, `e2e/k4-sprava-historia.spec.ts`, príčina inde len so zdôvodnením |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – T

Balík T (vetva `k21-t`): príčina nestáleho `k4-sprava-historia` je **chyba aplikácie v ráme**, nie v Histórii zmien
ani v teste. Obsah stránky, ktorý server dostreamoval za hranicou `loading.tsx`, React odhalí až na najbližší snímok
prehliadača (`$RC` → `$RV` cez `requestAnimationFrame`). Pri veľkých dátach rámu (aktívna zákazka VZOR – HTML ~660 –
690 kB, ~640 kB dát rámu) príde hydratácia rámu skôr, a keď vtedy provider rámu zmení hodnotu kontextu, React hranicu
stránky nehydratuje, ale vykreslí nanovo na klientovi (id `_r_…`); serverová kópia ostane v `<div hidden id="S:0">`,
kým ju oneskorené odhalenie neodstráni – dva filtre v DOM (`getByLabel` vidí aj skryté prvky). Hodnoty sa menili
hneď po hydratácii bez činu používateľa na štyroch miestach – všetky opravené tak, aby hodnota kontextu ostala rovnaká:

| Kde | Čo sa menilo | Oprava | Prečo mimo územia T |
|---|---|---|---|
| `components/shell/PaletaProvider.tsx` | `doplnkove` – registrácie `usePolozkyPalety` (účet, Agent, položky zákazky) v efektoch | register `vytvorRegisterPalety` mimo hodnoty kontextu, paleta ho číta cez `useSyncExternalStore` (`useStavPalety` má rovnaký tvar) | príčina pri každej šírke |
| `components/agent/AgentKontext.tsx` | `kontajner` častí obrazovky (null → prvok po hydratácii) | prvok je v hodnote od prvého vykreslenia v prehliadači; portál vykreslí `useAgentObrazovky` až po hydratácii obrazovky (vlastný `useSyncExternalStore`) | príčina pri každej šírke |
| `components/agent/AgentKontext.tsx`, `components/asistent/AsistentKontext.tsx` | `modalny` pod 768 px (false → true) | nie je v hodnote kontextu Agenta; `useModalnyAgent()` si zistí každý sám (provider, Asistent); panel ho má ďalej v `KontextPanela` (neobaľuje stránku) | to isté pri 390 px |
| `components/shell/ThemeProvider.tsx` | `tema` pri voľbe „podľa systému“ v tmavom systéme (light → dark) | `tema` počíta až `useTema()` v komponente; hodnota kontextu `volba`, `nastav`, `prepni` | to isté v tmavom režime bez cookie témy (E2E nemajú cookie témy) |

**Znak hydratácie (`data-hydratovane`, efekt `ThemeProvider`) až po odhalení** – po oprave sa obsah stránky
nehydratuje hneď s rámom (predtým ho zmena kontextu „náhodou“ hneď vykreslila na klientovi), ale až po odhalení;
znak prišiel skôr a E2E klikol do kostry načítania (`loading.tsx` má tlačidlo Agent), React klik zahodil
(`k10-agent-panel` na `/sprava/cennik`, 1 z 246). Znak sa nastaví, až keď v DOM nie je neodhalená hranica
(`NEODHALENE_HRANICE` v `lib/hydratacia.ts`: `template[id^="B:"]`, skrytý `div[id^="S:"]` – značky streamu React DOM;
keby ich React premenoval, znak príde ako doteraz). Pre používateľa bez zmeny.

Vzhľad ani správanie filtra sa nemenia (`components/sprava/historia/**` bez zmeny). Pôvodný test ostal bez zmeny;
nový test v `e2e/k4-sprava-historia.spec.ts` („obnovenie stránky pri neskoro odhalenom obsahu zo servera“, každá šírka,
tmavý režim bez cookie témy) odloží `$RV` o 1,5 s a overí, že filter v DOM ani na chvíľu nie je dvakrát a stránka je
potom živá – na kóde pred opravou zlyhá pri všetkých troch šírkach (2 filtre), po oprave prejde. Ak by React premenoval
skript odhalenia, test zlyhá vetou „odhalenie obsahu zo servera sa neodložilo“. Jednotkový test
`components/shell/hodnoty-kontextu.test.tsx` (register palety, téma na serveri).

**Merania T:** typecheck a lint 0 / 0, `db:generate` bez migrácie, Vitest s pokrytím 317 súborov / 3 334 testov
(prahy 100 % prešli), build; `k4-sprava-historia` samostatne 5× (30 / 30); dotknuté specy (paleta, rám, účet,
asistent, agent, skladanie, história, súvislosti) pri troch šírkach 200 / 46 preskočených / 0; **celá sada desk-1440
na čerstvej DB 2×: 490 / 6 / 0 (20,2 min) a 490 / 6 / 0 (21,0 min)**. Prechod očami História zmien pri 1 440 a 390,
svetlý aj tmavý: jeden filter (hydratovaný, nie vykreslený nanovo), bez pretečenia, axe 0 porušení, bez chýb konzoly;
prepínač „Tmavý režim“ pri téme podľa systému správne zapnutý.

## 4. Nálezy prechodu očami a čo sa opraví
