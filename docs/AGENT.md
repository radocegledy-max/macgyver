# Agent – agent na každej obrazovke, skripty firmy, zvyklosti (kolo k10)

Záväzný návrh stavby (fáza A, 25. 11. 2026); odseky §1 – §8 sú po stavbe opravené podľa kódu. Zadanie:
`…/podklady/k10/ZADANIE-AGENT.md`. Kód v `lib/agent` (čisté jadro), `lib/data/agent` (databáza),
`lib/agent/akcie.ts` a `lib/agent/akcie-zvyklosti.ts` (server actions), `components/agent` (panel),
`components/sprava/agent` (Správa → Agent). Stav po stavbe a odchýlky sú na konci (§9).

**Jedna veta:** na každej obrazovke je ten istý **Agent** – napíšem alebo kliknem, čo chcem; agent to spraví
najlacnejšou cestou (skript firmy → pravidlo bez AI → až potom AI) a z odoslaných ponúk sám navrhuje nové skripty
a pravidlá „zvyčajne aj“, ktoré po schválení bežia bez AI.

## 1. Pojmy

| Pojem | Čo to je | Kde |
|---|---|---|
| **Skript** | pomenovaný postup firmy: zoznam krokov z konečnej množiny (§3), JSONB overený Zod schémou; beží **bez AI** | `agent_skript`, `lib/agent/kroky.ts` |
| **Úloha** | jeden príkaz alebo klik v paneli: kto, kedy, obrazovka, druh (skript / pravidlo / AI), výsledok | `agent_uloha` |
| **Návrh zo zvyklostí** | výsledok deterministického rozboru odoslaných ponúk čakajúci na Admina (skript, zvyčajne aj, prirážka, texty, opakovaný príkaz) so stabilným odtlačkom | `agent_navrh`, `lib/agent/zvyklosti.ts` |
| **Pravidlo „zvyčajne aj“** | prijaté „k položke A zvyčajne pridávate B“ – kontrola v Skladaní (časť „Zvyčajne pridávate“) s „Pridať“ | `agent_pravidlo`, `lib/agent/zvycajne.ts` |
| **Obrazovka** | kde je panel otvorený (`zakazky`, `zakazka`, `konfiguratory`, `vymery`, `skladanie`, `ponuka`, `sprava`, `ucet`, `ina`) | `ObrazovkaAgenta` v `lib/agent/prikaz.ts`, `obrazovkaZCesty` v `lib/agent/obrazovky.ts` |

## 2. Dátový model (migrácia `0016_agent`)

Iba nové tabuľky – existujúce dáta sa nemenia.

- **`agent_skript`** – `id` uuid · `nazov` (neprázdny, orezaný, ≤ 120, jedinečný bez ohľadu na veľkosť) · `popis`
  (≤ 300) · `frazy text[]` (spúšťacie frázy, ≤ 10, každá ≤ 120) · `kroky jsonb` (pole, `krokySkriptuSchema`) ·
  `format smallint = 1` · `aktivny` · `povod` (`rucne` | `zakazka` | `ai` | `zvyklost`) · `vytvorene`, `vytvoril_id`,
  `verzia_riadku`, `zmenene`, `zmenil_id` (trigger `zvys_verziu_riadku`). Zmeny do AuditLogu (entita
  `agent_skript`, ako zostava: založenie / zmazanie `pole = null`, inak jeden záznam na pole).
- **`agent_uloha`** – `id` uuid · `kedy` · `kto_id` · `obrazovka` (`^[a-z-]{1,40}$` – obrazovka panela, pri Novej
  zákazke so skriptom `nova-zakazka`) · `druh` (`skript` | `pravidlo` | `ai`) · `vysledok` (`hotovo` | `navrh` |
  `prijaty` | `zamietnuty` | `nic` | `chyba`) · `skript_id` (set null) · `zakazka_id` (set null) · `ai_navrh_id`
  (set null) · `text` (príkaz, ≤ 2000, iba v DB aplikácie) · `kluc` (normalizovaný príkaz – `klucPrikazu`, ≤ 300) ·
  `obsah jsonb` (napr. `kroky` prijatého AI návrhu, ktoré sa dajú uložiť ako skript). Podklad pre „použitý N-krát,
  naposledy“ (úlohy `skript` / `hotovo`), štatistiku a opakované príkazy. Nemaže sa so zákazkou.
- **`agent_navrh`** – `id` · `druh` (`skript` | `zvycajne` | `prirazka` | `texty` | `prikaz`) · `odtlacok` (jedinečný)
  · `stav` (`caka` | `prijaty` | `zamietnuty` | `neplatny`) · `modul_kod` · `obsah jsonb` (`ObsahNavrhu` podľa druhu
  + `veta` rozboru; po prijatí prirážky alebo textov aj `pred` = hodnota spred prijatia pre „Vrátiť“) · `dokaz jsonb`
  (`{ pocet, z, zakazky: [{ id, cislo, nazov }] }`) · `vytvorene`, `prepocitane`, `rozhodol_id`, `rozhodnute`,
  `vysledok_id` (vzniknutý skript / pravidlo, bez cudzieho kľúča). Zamietnutý a prijatý ostávajú (ten istý odtlačok
  sa už nevráti); čakajúci, ktorý rozbor prestal nachádzať, dostane `neplatny` (skrytý) a keď ho rozbor nájde znova,
  znova čaká.
- **`agent_pravidlo`** – `id` · `modul_kod` · `ak_katalog_polozka_id`, `pridat_katalog_polozka_id` (cascade) ·
  `pravidlo jsonb` (pravidlo množstva B – `PravidloMnozstva` zo zostáv) · `pocet`, `z` (dôkaz) · `aktivne` ·
  `navrh_id` (set null) · `vytvorene`, `verzia_riadku`, `zmenene`, `zmenil_id` (trigger `zvys_verziu_riadku`);
  jedinečné `(ak, pridat)`. AuditLog entita `agent_pravidlo`.

## 3. Skript a jeho kroky (`lib/agent/kroky.ts`)

```ts
type KrokSkriptu =
  | { druh: 'konfiguratory'; kody: string[] }                                   // zapne vymenované konfigurátory
  | { druh: 'zostava'; modul: string; zostavaId: Uuid; nazov: string }           // predvolený výber zostavy (lib/zostavy)
  | { druh: 'polozky'; modul: string; polozky: PolozkaKroku[] }                 // položky cenníka s pravidlom množstva
  | { druh: 'rychlyStart'; modul: string; nazov: string;
      start: { druh: 'definicia'; id: Id } | { druh: 'vyskyty'; vyskyty: VyskytStartu[] } }
  | { druh: 'prirazka'; modul: string; prirazka: Cislo }                          // podiel „0.25“
  | { druh: 'texty'; modul: string; poznamky?: string[]; termin?: Termin; platby?: Platba[] }
type PolozkaKroku = { katalogPolozkaId: Uuid; nazov: string; pravidlo: PravidloMnozstva }   // nazov = snímka
type DokumentSkriptu = { kroky: KrokSkriptu[] }    // 1 – 50 krokov, krok najviac 300 položiek
```

Schéma: `konfiguratory` 1 – 30 kódov, vložené výskyty 1 – 100, `texty` musí nastaviť aspoň jedno pole (poznámky ≤ 50,
splátky ≤ 20); čísla sú kanonické reťazce. Neplatný dokument v DB → `citajKroky` = `null` (skript sa nespustí, panel
ho neponúkne, Správa ukáže „treba opraviť“). Názov, popis a frázy sa orežú, frázy bez duplicít bez ohľadu na veľkosť.

**Spustenie** – `spustiSkript(rozpocet, kroky, k): VysledokSpustenia` (`lib/agent/spustenie.ts`, čistá funkcia,
server aj prehliadač):

- kroky idú po poradí nad priebežným stavom (každý krok vidí výsledok predošlých); výsledok je **jedna dávka**
  operácií (jedno Vrátiť); `k` = `KontextSpustenia` (cenníky konfigurátorov skriptu, zostavy, archivované položky,
  revízie a aktívne definície dynamických konfigurátorov, ceny ich položiek, bežné výmery, `noveId`) – na serveri
  ho zostaví `kontextSpusteniaDb` (`lib/data/agent/spustenie.ts`);
- `konfiguratory`: zapne vypnuté (`modul.uprav { zapnuty }`); konfigurátor, ktorý zákazka nemá → preskočený; krok do
  vypnutého konfigurátora ho zapne tiež a povie to;
- `zostava` a `polozky`: rozvinutie a dávka cez `rozvinZostavu` / `operacieZostavy` (rovnaké ako panel zostavy):
  položka, ktorá v konfigurátore už je → preskočená („už v zákazke je“), archivovaná / mimo cenníka konfigurátora →
  preskočená; výmera, ktorú zákazka nemá → pridá sa bez hodnoty (`vymera.pridaj`, názov z bežných výmer) a naviazané
  položky na ňu počkajú („Doplňte výmeru …“); koeficient ≠ 1 bez hodnoty výmery → položka bez množstva;
- `rychlyStart`: konfigurátor bez definície alebo neexistujúci rýchly štart → preskočený; dlaždice, ktoré už majú
  výskyt, ostanú (preskočené); ostatné z definície alebo vložených výskytov (`konfigZRychlehoStartu` nad prázdnymi
  dlaždicami a zlúčenie) → `operacieKonfiguratora` so snímkou cien; zákazka bez miestností → veta, že práce dostanú
  množstvo po doplnení miestností;
- `prirazka` a `texty`: menia iba to, čo krok hovorí a čo sa od zákazky líši, a povedia starú → novú prirážku /
  ktoré texty;
- nič sa nemaže ani neprepisuje; výsledok nesie `operacie`, `pridane`, `zapnute`, `vyskyty`, `prirazky`, `texty`,
  `cakajuNaVymery`, `bezMnozstva`, `bezMiestnosti` a `preskocene` s dôvodom; nepoužiteľná operácia = výnimka
  `ChybaSkriptu`. Vety skladá `vetyVysledku(v, nazovKonfiguratora, rozdielPredaja)` (`lib/agent/texty.ts`, čísla
  z enginu – `rozdielDavky`) → `{ hlavna, dalsie, preskocene }`: „Pridaných 14 položiek a 7 prác v 3
  konfigurátoroch, +4 280,00 €.“, ďalšie vety (prirážky, texty, čakajúce výmery, bez množstva, bez miestností,
  nakoniec „Zapnuté: …“) a preskočené („<názov> – už v zákazke je“). Bez nových položiek je hlavnou vetou prvá zmena
  so sumou, bez zmeny „Skript nič nepridal – všetko už v zákazke je.“

**Vznik skriptu** (`lib/agent/zo-zakazky.ts`):

- `skriptZoZakazky(r, { cenniky, predvolene, definicie })` → `{ kroky, nezahrnute }`: krok `konfiguratory`
  so zapnutými konfigurátormi (v poradí), potom pre každý z nich voľby dynamického konfigurátora ako `rychlyStart`
  s vloženými výskytmi (všetky miestnosti → `vsetky`, miestnosti presne vymedzené spoločnou značkou → `soZnackou`,
  inak predvolené miestnosti dlaždice; kusy → pevné množstvo; vlastná voľba zákazky → parameter ostane predvolený),
  ručné položky cenníka konfigurátora (`zostavaZVyberu`: naviazané na výmeru → výmera × 1, inak pevné, bez množstva
  → cenník; každá raz; generované riadky nie), prirážka a texty iné než predvolené zo Správy. `nezahrnute` = počty
  ručných položiek mimo cenníka, opakovaných položiek a vlastných volieb / prác (veta pod prehľadom).
- `krokyZOperacii(operacie, { rozpocet, definicie }?)` – prijatý návrh AI → kroky, iba ak sa dá celý vyjadriť:
  zapnutie konfigurátorov, nové položky z cenníka (väzba → výmera × 1, množstvo → pevné, inak cenník), prirážka
  a texty konfigurátora (`sekcia.pridaj` sa vynechá); od kola k11 so stavom pred návrhom aj práce dynamického
  konfigurátora (`konfig.nastav`) ako `rychlyStart` s vloženými výskytmi – iba bez straty (§10.4). Vypnutie
  konfigurátora, položka mimo cenníka, miestnosť a každá iná operácia → `null` (tlačidlo „Uložiť ako skript –
  nabudúce bez AI“ sa neukáže).

## 4. Príkaz – poradie vyhodnotenia (`lib/agent/prikaz.ts`)

`rozpoznajPrikaz(text, k): Rozpoznanie` – čistá funkcia (v prehliadači), `k` = `KontextPrikazu`: obrazovka,
`vZakazke` (krok 1 – 4 aktívnej zákazky), skripty (id, názov, frázy – Čitateľ žiadne), konfigurátory zákazky (kód,
názov, zapnutý), názvy šablón miestností zo Správy a ciele prechodov podľa roly (`cielePrechodov`):

1. **Skript** – zhoda textu s názvom alebo frázou (bez diakritiky, veľkosti a interpunkcie; úvodné „spusti / použi /
   skript / urob / sprav / daj“ sa vynechá z textu aj z frázy): presná zhoda má prednosť, inak všetky významné slová
   frázy (bez spojok a predložiek) sú v texte najviac o dve slová dlhšom – slovo sedí, keď je rovnaké, keď slovo
   textu (≥ 3 znaky) je začiatkom slova frázy, alebo pri spoločnom začiatku aspoň 4 znaky a najviac o 2 kratšom než
   kratšie slovo (`zhodaSlova`); pri viacerých vyhrajú frázy s najviac slovami. Text, ktorý začína slovesom pravidla
   (zapni, vypni, pridaj, odober, otvor, nová, založ, ulož, choď, prejdi, zobraz, ukáž), berie iba presnú zhodu.
   Viac kandidátov → `vyberSkriptu` (čipy).
2. **Pravidlá bez AI** (v tomto poradí): cieľový príkaz konfigurátora (`rozoberPrikaz` z `lib/ai/prikaz.ts` – iba
   v Skladaní; vykoná ho dnešný server poradcu bez AI) · „ulož [túto / celú] zákazku ako skript [názov]“ ·
   „nová / založ / vytvor zákazku <názov>“ (do 5 slov) alebo „… <popis>“ / „… z popisu …“ (6 a viac slov →
   sprievodca s predvyplneným popisom) · v Ponuke texty („text ponuky“, „e-mail klientovi“, „zhrnutie zmien“ –
   rozpozná pravidlo, text ponuky a e-mail píše `/api/ai/generuj`, zhrnutie zmien je bez AI) · prechody („ponuka“,
   „výmery“, „cenník“, „skripty“ …, aj „choď na / otvor …“; kroky zákazky iba v kroku 1 – 4) · „otvor <číslo alebo
   časť názvu>“ / „nájdi zákazku …“ (hľadá sa iba v aplikácii) · v Skladaní dynamického konfigurátora: „vyplň
   zvyčajné počty“ (k15, §14) · frázy z definície – prepojenie, odporúčanie kroku, rýchly štart (`frazy` – k16, k17
   U18) · **názov rýchleho štartu** (k19 S1, §18) · „odober všetky pôvodné položky“ (k19 S2, §18) · „zapni / pridaj /
   vypni / odober <konfigurátory>“ (viac naraz – čiarka, „a“, „aj“, „+“; začiatky slov; vyhrá najsilnejšia zhoda,
   rovnako silná na viac konfigurátorov = `nejasne`), v Skladaní súperí s odobratím „odober / zruš / vypni / daj preč
   <vec>“ (k18 R1, pôvodné položky k19 – §17, §18: otvorený konfigurátor nesúperí so svojou dlaždicou v rozpočte;
   dlaždica mimo rozpočtu – „vypni …“ vypne konfigurátor, „odober / zruš / daj preč …“ ide cestou dlaždice) · zmena
   „zmeň / nastav … na …“ (k18 R1) · „pridaj / zapni <práca>“ (kolo k11, iba Skladanie dynamického konfigurátora
   a až keď príkaz nesedí na konfigurátor – §10.3) · miestnosti („obývačka 4x5, kúpeľňa 2 × 2,5, výška 2,6“, aj „WC 1x1,5x2,4“; prvé
   slovo názvu musí sedieť so šablónou miestností alebo príkaz začína „miestnosť“; rozmer nad 0 a najviac 50 m;
   okrem miestností a výšky nič iné) · časť názvu skriptu (1 – 3 slová po aspoň 4 znaky) → `vyberSkriptu` (sám sa
   nespustí). Konfigurátory, miestnosti a uloženie ako skript mimo kroku 1 – 4 → `mimoZakazky` (pokojná veta).
3. **AI** – `nic` v kroku 1 – 4 s právom meniť verziu: v Skladaní dnešný poradca (`/api/ai/prikaz`), v Konfigurátoroch,
   Výmerach a Ponuke účel `agent` (`/api/ai/agent`); mimo krokov zákazky (Zákazky, detail zákazky, Správa, Účet) AI
   nerobí nič (iba „nová zákazka <popis>“ → sprievodca). V dynamickom konfigurátore (Skladanie) a pri zapnutom
   dynamickom konfigurátore (agent) AI navrhuje aj práce z dlaždíc (`navrhni_prace`, kolo k11 – §10.1).
4. **Nič** → „Toto zatiaľ neviem.“ + príklady obrazovky (`prikladyObrazovky`); keď AI nebeží, veta z `HLASKY`
   (agent v nej povie „Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.“ – `bezAiAgenta` v `lib/ai/hlasky.ts`,
   od kola k12 aj v Skladaní – §11.2). Odoslaná alebo staršia verzia
   a Čitateľ: zmena sa nevykoná ani nepošle AI – pokojná veta (`vetaZakazane`).

Výsledok v paneli má vždy značku **bez AI** / **AI** (`ai: boolean`).

## 5. Zvyklosti (`lib/agent/zvyklosti.ts`)

`rozborZvyklosti(ponuky, k): NavrhZvyklosti[]` – deterministicky (bez AI) nad poslednou odoslanou verziou každej
nearchivovanej zákazky okrem vzorovej (`ponukyNaRozborDb`). Prahy (`PRAHY` v tom istom súbore): rozbor beží od
3 odoslaných ponúk; „ponuka s konfigurátorom“ = konfigurátor zapnutý a s aspoň jednou položkou; rátajú sa iba aktívne
položky cenníka toho konfigurátora (generované riadky nie); skript = položky aspoň v 3 ponukách a v 60 % ponúk
s konfigurátorom (aspoň 2 položky); zvyčajne aj = A∧B aspoň 3× a aspoň v 80 % ponúk s A, najviac 12 najsilnejších
na konfigurátor; prirážka a texty = rovnaká hodnota aspoň v 3 ponukách a 60 %, iná než predvolená (prázdne texty
nie); opakovaný príkaz = ten istý `kluc` prijatý s AI aspoň 2× s krokmi. Pravidlo množstva (`odvodenePravidlo`):
aspoň 60 % výskytov naviazaných na tú istú výmeru → výmera × 1, všade rovnaké kladné množstvo → pevné, inak cenník.
Odtlačok = `druh:modul:hash(kľúč)` – kľúčom sú zoradené id položiek (skript), dvojica A, B (zvyčajne aj), hodnota
(prirážka), pole a hodnota (texty), `kluc` príkazu. Zvyčajne aj nevznikne pre B, ktoré je v návrhu skriptu alebo
v 80 % ponúk s konfigurátorom (je tam tak či tak), ani keď dvojicu pokrýva pravidlo v kóde (`lib/ai/suvislosti.ts`).

**Prepočet** (`prepocitajZvyklostiDb(tx)`, `lib/data/agent/zvyklosti.ts`, zámok `pg_advisory_xact_lock`): po odoslaní
verzie (`after()` v `lib/data/verzie.ts` – po odpovedi, mimo transakcie odoslania, chyba sa iba zaloguje) a tlačidlom
„Prepočítať“ – nové odtlačky pribudnú ako `caka`, čakajúci dostane čerstvý obsah a dôkaz, `neplatny` nájdený znova
opäť čaká, čakajúci bez zhody → `neplatny`, prijaté a zamietnuté sa nemenia; čas prepočtu dostanú všetky. Prijatie
(`prijmiNavrhDb`): skript → `agent_skript` (pôvod `zvyklost`, voľný názov, popis „Zo zvyklostí – v 5 zo 6 ponúk.“);
opakovaný príkaz → skript s názvom z príkazu a príkazom ako frázou; zvyčajne aj → `agent_pravidlo` (aktívne);
prirážka / texty → predvolená hodnota konfigurátora (`upravNastavenieKonfiguratoraDb`, AuditLog `nastavenie_modulu`).
`vratRozhodnutieDb` („Vrátiť“): návrh znova čaká, prijatý skript sa zmaže (iba ak ho medzitým nikto neupravil),
pravidlo sa zmaže, predvolená hodnota sa vráti na `obsah.pred`.

**Zvyčajne aj v Skladaní** (`vyhodnotZvycajne(modul, pravidla)`, `lib/agent/zvycajne.ts`): aktívne pravidlo
konfigurátora, ktorého A je v module a B nie (B musí byť aktívna položka cenníka) → riadok „K ‚A‘ zvyčajne pridávate
‚B‘ (v 5 zo 6 ponúk).“ + „Pridať“ (`pridanieZvycajne` = krok `polozky` cez `spustiSkript`, bez AI, jedno Vrátiť)
v časti „Zvyčajne pridávate“ pod Súvislosťami; počet riadkov sa pripočíta k číslu na tlačidle Agent.

## 6. Rozhrania medzi časťami

**Server actions** (`'use server'`, vstupy Zod, odpoveď `Odpoved<…>` z `lib/data/odpovede`) – `lib/agent/akcie.ts`:

| Akcia | Kto | Čo |
|---|---|---|
| `stavAgenta()` | prihlásený | podklady panela: rola, `spusta`, aktívne skripty s platnými krokmi (najpoužívanejšie prvé; Čitateľ prázdne), počet čakajúcich návrhov (Admin), názvy šablón miestností, číslo naposledy zmenenej zákazky; konfigurátory berie panel z obchodu |
| `spustiSkriptAkcia(skriptId, { obrazovka, text })` | Admin, Rozpočtár | nad **uloženým** stavom aktívnej zákazky (klient najprv `cakajNaUlozenie`), iba posledná neodoslaná verzia → `{ nazov, operacie, vety, ulohaId }`; klient `obchod.vykonaj` (jedno Vrátiť), keď dávku nepoužije, `oznacUlohu(id, 'chyba')` |
| `zapisUlohu(vstup)` / `oznacUlohu(id, vysledok, { kroky }?)` | prihlásený | zápis úlohy pravidla / AI z prehliadača; `prijaty` / `zamietnuty` / `chyba` / `hotovo` iba vlastnej úlohy, kroky prijatého návrhu sa zlúčia do `obsah` |
| `navrhSkriptuZoZakazky()` | Admin, Rozpočtár | prehľad „Uložiť zákazku ako skript“ `{ navrh, nazov }` (voľný názov podľa zákazky), nič neukladá |
| `ulozSkript(vstup, povod)` | `zakazka`, `ai`: Admin, Rozpočtár; `rucne`: Admin | nový skript („Uložiť zákazku ako skript“, „Uložiť ako skript – nabudúce bez AI“, Nový skript v Správe) |
| `zalozZakazkuSoSkriptom(vstup, skriptId)` | Admin, Rozpočtár | prázdna zákazka + skript v jednej transakcii, zákazka sa aktivuje → `{ zakazkaId, verziaId, nazovSkriptu, vety, inverzne }` (inverzia pre „Vrátiť“) |
| `hladajZakazky(text)` | prihlásený | „otvor …“ – iba v aplikácii (`zhodyZakaziek` v `lib/agent/slova.ts`): celé číslo má prednosť (firmy číslujú každá zvlášť – „2026-001“ je aj koncom „DD-2026-001“), potom koniec čísla, inak všetky slová názvu; nearchivované aj vzorová, najviac 6, naposledy zmenené prvé |
| `pravidlaZvycajne(modul)` | prihlásený | aktívne pravidlá konfigurátora pre Skladanie (Čitateľ ich vidí bez „Pridať“) |
| `zoznamSkriptov` · `detailSkriptu` · `upravSkript(id, zmeny, verzia?)` · `zmazSkript(id, verzia?)` · `duplikujSkript` | Admin | Správa → Agent → Skripty (nový skript = `ulozSkript(vstup, 'rucne')`) |

`lib/agent/akcie-zvyklosti.ts` (iba Admin):

| Akcia | Čo |
|---|---|
| `zvyklosti()` · `prepocitajZvyklosti()` · `prijmiNavrh(id, upraveny?)` · `zamietniNavrh(id)` · `vratRozhodnutie(id)` · `nastavPravidlo(id, aktivne, verzia?)` · `pocetNavrhovZvyklosti()` | Správa → Agent → Zvyklosti (`upraveny` = skript z editora pri „Upraviť a prijať“) |
| `podkladyEditoraSkriptov(kroky[][])` · `navrhNaUpravu(id)` | editor skriptu (konfigurátory s rýchlymi štartmi a dlaždicami, bežné výmery, položky krokov) a predvyplnený koncept „Upraviť a prijať“ |
| `statistikaAgenta()` | `{ bezAi, sAi, skripty, pravidla }` tohto mesiaca → „Tento mesiac: 41 úloh bez AI (skripty a pravidlá), 6 s AI.“ |

**Panel** (`components/agent`): `AgentProvider` v ráme (`app/(rozpocet)/layout.tsx`) – jeden stav panela pre celú
aplikáciu; tlačidlo **Agent** v `NastrojeRamu` (`components/ram/RiadokRamu.tsx`) na každej obrazovke rámu. Obrazovka
sa prihlási `useAgentObrazovky({ pocet?, prikazAi?, ukazka?, poznamkaAi?, porovnanie?, casti? })`: `prikazAi` = obsluha
AI obrazovky (Skladanie: dnešný poradca, `AsistentModulu`), `ukazka` = ukážkový príkaz konfigurátora, `poznamkaAi` =
veta, keď AI nebeží, `porovnanie` = dve posledné verzie (Ponuka – zhrnutie zmien); `casti` sa vykreslia **portálom**
do slotu panela (zachovajú kontext obrazovky – `AsistentProvider`) a pri zatvorenom paneli ostanú pripojené
v skrytom držiaku. Stavba panela je všade rovnaká: pole „Čo mám spraviť?“ + Spustiť a výsledok · Skripty (čipy,
≤ 6, „Uložiť zákazku ako skript“ v kroku 1 – 4, „Ďalšie skripty (n)“ nad šesť, „Spravovať skripty“ pre Admina) · časti obrazovky (Skladanie portálom;
Ponuka „Texty pre klienta“; Zákazky a Správa pre Admina „Návrhy zo zvyklostí (n)“) · tichý riadok „Skripty a kontroly
bežia bez AI. AI sa použije iba pri voľnom príkaze.“

**Miesto panela podľa šírky okna** (kolo k18 R5, `components/ram/RamAplikacie.tsx` – `data-agent="otvoreny"`): od
1 280 px panel pri pravom okraji a Skladanie mu uvoľní stĺpec rozpočtu (k15); **1 024 – 1 279 px** rám zúži obsah
o 472 px a bočný panel sa, kým je panel otvorený, skryje (zavretím sa vráti); **768 – 1 023 px** je panel
`min(460 px, 100vw − 408 px)` a obsah o neho + 12 px užší, spodná lišta má stav nad tlačidlami; pod 768 px modálny cez
celé okno. Panel tak pri 768 – 1 279 px neprekrýva dlaždice, spodnú lištu ani Späť / Ďalej (E2E `k18-obrazovka`).

**Menu Správy:** položka „AI“ → **„Agent“** (`/sprava/agent`, záložky Skripty · Zvyklosti · AI a kredit,
`?zalozka=skripty|zvyklosti|ai`, bez parametra Skripty); `/sprava/ai` a `/nastavenia/ai` presmerujú (trvalo) na
`/sprava/agent?zalozka=ai`. Detail skriptu `/sprava/agent/<id>`, nový skript `/sprava/agent/novy`, „Upraviť a prijať“
`/sprava/agent/novy?navrh=<id>`, tichá hláška po návrate `?hlaska=`.

## 7. Kto čo vlastní (fáza B)

| Územie | Súbory |
|---|---|
| vedúci (základ, zákazka) | `lib/agent/*` (jadro), `lib/data/agent/*`, `lib/agent/akcie.ts`, migrácia, Uložiť zákazku ako skript, Nová zákazka skriptom, zvyčajne aj v Skladaní |
| panel a rám | `components/agent/*`, `components/ram/*`, `components/asistent/*` (premenovanie, napojenie), Ponuka – texty v paneli, `app/(rozpocet)/layout.tsx`, `e2e/k10-agent-panel.spec.ts` |
| Správa → Agent | `components/sprava/agent/*`, `app/(rozpocet)/sprava/agent/*`, `lib/agent/akcie-zvyklosti.ts`, `lib/data/agent/zvyklosti.ts`, `lib/pohlady/sprava.ts`, `components/nastavenia/NastaveniaAi.tsx`, `e2e/k10-agent-sprava.spec.ts` |
| AI mimo konfigurátora | `app/api/ai/agent/route.ts`, `lib/ai/agent.ts`, `lib/ai/konfiguracia.ts` (iba nový účel), `lib/ai/mock.ts`, `e2e/ai-mock.json`, `lib/ai/evaluacie/pripady.ts`, `lib/ai/agent.db.test.ts`, `e2e/k10-agent-ai.spec.ts` |

## 8. Súkromie a kredit

Nový účel `agent` = `BEH.poradca` (low, 8 000 tokenov, 6 krokov); modely ani parametre volania sa nemenia.
Kontext pre model iba cez `lib/ai/kontext.ts` (`textKontextu` – maskovanie, bez klienta a názvu zákazky), príkaz
v značke `<prikaz>`. Nástroje: dnešné okrem `navrhni_cenu` a `skontroluj_modul` (ceny rieši Skladanie) + nový
`navrhni_miestnosti` (miestnosti so zosúladením dynamických konfigurátorov; od kola k11 so značkami zo šablóny)
a pri zapnutom dynamickom konfigurátore `navrhni_prace` (§10.1); výsledok je jeden návrh za celú zákazku
(`modul = null`, riadky predaj zákazky, zisk, zapnuté konfigurátory, miestnosti). `POST /api/ai/agent` vyžaduje právo
upravovať a neuzamknutú verziu. Text príkazu sa ukladá iba do `agent_uloha` v databáze aplikácie.

## 9. Stav po stavbe a odchýlky

### 9.1 Postavené podľa návrhu

Dátový model a migrácia 0016 (iba nové tabuľky) · kroky skriptu so Zod schémou · spustenie skriptu ako jedna dávka
s jedným „Vrátiť“, ktorá nič nemaže ani neprepisuje a povie, čo preskočila · poradie skript firmy → pravidlo bez
AI → AI so značkou bez AI / AI pri každom výsledku · jeden panel Agent s rovnakou stavbou na každej obrazovke rámu
(tlačidlo v prvom riadku obsahu, počet iba v Skladaní, od 768 px nemodálny pri pravom okraji, pod 768 px cez celé
okno) · „Uložiť zákazku ako skript“ s prehľadom krokov · Nová zákazka „Začať skriptom“ v jednej transakcii ·
„Uložiť ako skript – nabudúce bez AI“ pod prijatým návrhom AI · rozbor zvyklostí s piatimi druhmi návrhov
a stabilným odtlačkom · „zvyčajne aj“ v Skladaní · prepočet po odoslaní mimo transakcie · zápis každej úlohy
a štatistika mesiaca · Správa → Agent so záložkami Skripty · Zvyklosti · AI a kredit, presmerovania starých adries,
História zmien · účel `agent` s nastavením poradcu · premenovanie „Asistent“ → „Agent“ v celom rozhraní (kód
`components/asistent` a `lib/asistent` ostal; starý `AssistantPanel` a príkazový riadok `CommandLine` sú zmazané).

### 9.2 Odchýlky a doplnky pri stavbe

| Kde | Čo | Prečo |
|---|---|---|
| príkaz – nejasný konfigurátor | časť, ktorá sedí rovnako silno na viac konfigurátorov („elektro“ = Elektroinštalácia aj Elektrospotrebiče, „stavbu“ = Stavba – práca aj materiál), sa nehádá: jasné časti sa vykonajú a veta povie „Pri „elektro“ neviem, ktorý myslíte: … – napíšte celý názov.“; keď je nejasná jediná časť, čipy „Ktorý konfigurátor myslíte pri „elektro“?“ (klik = „zapni <celý názov>“) | zadanie: nič nehádať a nič nepredznačiť |
| príkaz – sila zhody | z viacerých kandidátov vyhrá rovnaké slovo pred inou koncovkou a zhoda s prvým slovom názvu („batérie“ = Batérie / sanita …, nie Drez, batéria …) | „batérie“ sedí začiatkom slova aj na Drez, batéria … |
| príkaz – časť názvu skriptu | 1 – 3 slová z názvu alebo frázy ponúknu skript na výber čipom, ani jediný kandidát sa nespustí sám | neúplný názov nie je istý úmysel – skript mení zákazku |
| príkaz – fráza so slovesom | úvodné „spusti / použi / urob / sprav / daj“ sa vynechá aj z frázy, takže fráza uložená z príkazu „daj svietidlám obvyklú prirážku“ sa zhoduje sama so sebou | ten istý príkaz druhýkrát musí bežať bez AI (inak by sa porovnával text bez slovesa s frázou so slovesom) |
| príkaz – poradie pravidiel | texty Ponuky a prechody idú pred „otvor …“ („otvor ponuku“ je prechod, nie hľadanie zákazky); navyše „nájdi zákazku …“; 6 a viac slov po „nová zákazka“ = popis pre sprievodcu | „otvor ponuku“, „otvor cenník“ sú prechody (§4 návrhu mal „otvor“ pred nimi) |
| príkaz – kde beží AI | AI iba v kroku 1 – 4 aktívnej zákazky; detail zákazky (`/zakazky/<id>`) nie je „v zákazke“ – bez AI, bez spúšťania skriptov a bez konfigurátorov z príkazu | panel pracuje so zákazkou iba v krokoch 1 – 4 (`jeObrazovkaZakazky`); návrh hovoril „inde v zákazke“ |
| príkaz – bez práva | odoslaná / staršia verzia a Čitateľ: príkaz, ktorý by menil zákazku, sa nevykoná ani nepošle AI; pod poľom pokojná veta (`vetaBezPrava`); prechody, hľadanie a texty fungujú | AI by aj tak nič nezmenila |
| panel – príklady | pod prázdnym poľom iba pravidlá obrazovky (najviac 3; v Ponuke bez textov pre klienta, s „zapni podlahy“); skripty sú hneď pod nimi ako čipy časti Skripty; bez príkladov riadok „Napríklad“ nie je; zástupný text môže pomenovať skript | skripty a texty pre klienta sú hneď pod poľom ako čipy – príklady ich neopakujú (návrh dával najprv skripty) |
| panel – „otvor <číslo>“ | príklad má číslo naposledy zmenenej zákazky firmy (bez zákazky sa vynechá); „otvor“ nájde aj vzorovú zákazku | zadanie: príklady podľa toho, čo firma naozaj má |
| panel – po prechode | Nová zákazka, sprievodca a čip skriptu na Zákazkách panel zavrú (dialóg je modálny, hláška s „Vrátiť“ na kroku 1 nesmie byť zakrytá); po prechode („Otváram: Cenník.“) sa veta aj príkaz na novej obrazovke zahodia; na mobile sa panel pri prechode zavrie | veta patrila predošlej obrazovke |
| panel – skripty podľa obrazovky | v kroku 1 – 4 čip skript spustí; na Zákazkách otvorí Novú zákazku s vybraným skriptom (`/zakazky?nova=1&skript=<id>`); v Správe, na Účte a na detaile zákazky je namiesto čipov veta a „Spravovať skripty“ (iba Admin), Rozpočtár tam časť Skripty nemá; čipy sú všetky aktívne skripty (najpoužívanejšie prvé, naraz 6 – ostatné rozbalí „Ďalšie skripty (n)“), nefiltrujú sa podľa obrazovky | skript pracuje iba v otvorenej alebo novej zákazke |
| panel – zvyčajne aj | samostatná časť „Zvyčajne pridávate“ pod Súvislosťami (návrh: riadok v Súvislostiach) | — |
| výsledok skriptu | hlavná veta zlučuje položky a práce; bez nových položiek je hlavnou vetou prvá zmena (prirážka, texty, čakajúca výmera, zapnuté) so zmenou sumy; hláška Novej zákazky na kroku 1 vynechá „Zapnuté: …“ (výber je vidieť) | „Hotovo, +15,06 €.“ nepovedalo, čo sa zmenilo |
| Uložiť ako skript z návrhu AI | vie vyjadriť: zapnutie konfigurátorov, nové položky z cenníka, prirážku (ako pevné percento z návrhu – skript neprepočíta cieľ predaja), texty konfigurátora, od kola k11 aj práce dynamického konfigurátora bez straty (§10.4); nevie: vypnutie konfigurátora, položky mimo cenníka, zmeny cien a existujúcich položiek, výmery, miestnosti, práce viazané na konkrétne miestnosti – tlačidlo sa vtedy neukáže; cieľový príkaz bez AI tlačidlo nemá; fráza = celý príkaz | skript je konečná množina krokov (§3) |
| Nová zákazka | „Začať skriptom (nepovinné)“ iba pri prázdnej zákazke (nie Zo vzoru, Z Excelu ani pri sprievodcovi); predvyplnenie z panela adresou (`&nazov=`, `&skript=`); keď skript nič nepridal, „Vrátiť“ nie je | skript sa použije na prázdnu zákazku v tej istej transakcii ako jej založenie |
| Uložiť zákazku ako skript | skript nemá frázy (spustí ho názov); veta o nezahrnutých povie aj vlastné voľby a opakované položky; zákazka bez obsahu = veta a „Zavrieť“; aspoň jeden krok musí ostať | čo sa nedostane, musí byť povedané |
| zvyklosti – zdroj | bez archivovaných zákaziek (zadanie: okrem vzorovej) | — |
| zvyklosti – zvyčajne aj | nevznikne pre B, ktoré je v ponukách tak či tak (v návrhu skriptu alebo v 80 % ponúk s konfigurátorom); najviac 12 na konfigurátor | položku, ktorá v ponukách je tak či tak, netreba pripomínať |
| zvyklosti – odtlačok | z kľúča, nie z celého obsahu: zamietnutý skript s tými istými položkami sa nevráti ani pri inom odvodenom množstve | „zamietnutý sa už nevráti“ |
| zvyklosti – Vrátiť | po Prijať aj Zamietnuť je „Vrátiť“ (návrh ho nemal); prijatý skript, ktorý medzitým niekto upravil, sa nevráti („… ste medzitým upravili – ak ho nechcete, zmažte ho v Skriptoch.“); neplatný návrh nájdený znova opäť čaká | zásada „namiesto potvrdenia Vrátiť“ |
| Správa → Skripty | kópia „… (kópia)“ bez spúšťacích fráz (rovnaké kroky, aktivita a pôvod); zmazanie s jedným potvrdením (nevratné), ostatné zmeny platia hneď s „Vrátiť“; jediný krok uloženého skriptu sa nedá odstrániť; krok „Rýchly štart“ sa ponúkne, iba keď ho niektorý konfigurátor má; vložené výskyty (skript zo zákazky) sa v editore neupravujú – ostanú, alebo ich nahradí rýchly štart definície | dve rovnaké frázy by z príkazu urobili výber; výskyty bez miestností nemajú v Správe editor |
| štatistika | nerozpoznané príkazy bez AI sa nerátajú; úloha s AI je jeden riadok (návrh → prijatý / zamietnutý); „Pridať“ pri zvyčajne aj a Nová zákazka so skriptom sa rátajú bez AI | počty majú hovoriť o kredite |
| AI | pri nedostupnej AI jedna veta – hláška z `HLASKY`, v ktorej agent povie „Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.“ (`bezAiAgenta`, od kola k12 v `lib/ai/hlasky.ts` a aj v Skladaní); nástroje bez `navrhni_cenu` a `skontroluj_modul` | ceny a kontrola sú v Skladaní |
| premenovanie | rozhranie hovorí „Agent“ (tlačidlo, panel, hlášky AI, „AI pre túto zákazku“, nápovedy, „nález agenta“ pri záložke, obrazovka Správy); položku palety „Agent“ nájde aj slovo „asistent“ | zadanie: kód premenovať netreba |

### 9.3 Známe nedostatky

Žiadne otvorené. Nedostatky zistené pri písaní dokumentácie sú opravené v záverečnej fáze kola: príklady pod poľom
na detaile zákazky „ponuka“, „výmery“ zákazku otvoria a prejdú tam; Čitateľ (aj odoslaná verzia) nedostane príklad,
ktorý mení dáta – jednotkový test prejde všetky obrazovky × roly; skripty nad šesť rozbalí v paneli „Ďalšie skripty
(n)“ každý, kto ich smie spúšťať (odkaz „Spravovať skripty“ do Správy iba Admin); komentár `duplikujSkriptDb`
hovorí, že kópia je bez spúšťacích fráz; AI agenta mimo Skladania overuje `e2e/k10-agent-ai.spec.ts`.

### 9.4 Čo kolo nerieši

- ~~AI nad voľbami dynamického konfigurátora~~ – postavené v kole k11 (§10): práce z voľného textu (iba pridanie),
  pravidlo „pridaj <práca>“ a uloženie bezstratového návrhu ako skript. Zmena a odobratie existujúcich prác príkazom
  ostáva nepostavené.
- Hromadné úpravy cenníka príkazom (zmena cien, presuny položiek).
- Lacnejší model pre jednoduché úlohy – modely ani parametre volania sa nemenili (ani v kole k11).
- Mazanie zákazky príkazom – nevratné, agent to nerobí; skript ani pravidlo nič nemažú.

## 10. Kolo k11 – práce z voľného textu v dynamickom konfigurátore

Zadanie: `…/podklady/k11/ZADANIE.md`. Používateľ napíše v Skladaní dynamického konfigurátora (alebo v paneli Agent
v Konfigurátoroch, Výmerach a Ponuke) vetou, čo sa má robiť – „vymaľuj obývačku a spálňu na bielo, v kúpeľni obklad
a dlažba“, „pribudne druhá kúpeľňa 2 × 2,5 m, daj do nej dlažbu“ – a agent ukáže návrh: zoznam prác ľudskou rečou
(„Maľba – Obývačka, Spálňa · biela“) a sumy pred → po z enginu; po „Prijať“ sú práce v konfigurátore presne tak,
akoby ich naklikal; jedno „Vrátiť“ vráti celý návrh; značka AI.

### 10.1 Nástroj `navrhni_prace` (`lib/ai/prace.ts`, jadro `lib/konfigurator/dynamicky/prace.ts`)

- **Kde:** slučka poradcu v Skladaní, keď je otvorený konfigurátor dynamický (nástroje `NASTROJE_DYNAMICKEHO` =
  spoločné + `navrhni_miestnosti` + `navrhni_prace`), a agent (účel `agent`), keď zákazka má aspoň jeden zapnutý
  dynamický konfigurátor (`NASTROJE_AGENTA_PRACE`); miestnosť a práca v nej idú v jednom návrhu. Ostatné konfigurátory
  majú ďalej `NASTROJE` – ich cachovaná predpona sa nezmenila.
- **Vstup:** `{ modul, prace: [{ dlazdica, miestnosti?, volby?, kusy?, rozmer?, mnozstvo?, sucasti? }], dovod }` –
  dlaždica (id z definície), miestnosti (kódy alebo presné názvy miestností zákazky, „vsetky“, alebo „predvolene“ =
  ako po kliku; pri ďalšom výskyte treba miestnosti zadať), voľby (parameter → id alebo presný názov voľby z ponuky,
  prepínač, číslo, text), kusy, rozmer (dĺžka, výška), vlastné množstvo, súčasti (zapnutá).
- **Skladanie volieb** (`pridajPrace`) iba prechodmi z `akcie.ts` – to isté, čo klik: `zapniDlazdicu` (prvý výskyt
  s predvolenými miestnosťami a voľbami), `pridajVyskyt` (ako „+ Pridať ďalšiu …“), `zvolParameter`, `zmenVyskyt`
  (miestnosti), `nastavKusy`, `nastavRozmer`, `nastavVlastneMnozstvo`, `prepniSucast`. Výsledok ide do
  `operacieKonfiguratora` so snímkou cien cenníka definície (`podkladyPracDb` načíta ceny ako obrazovka), takže návrh
  prejde strážcom generovaných riadkov pri uložení; vypnutý konfigurátor návrh zapne (`modul.uprav`). Peniaze ani
  množstvá nástroj nepočíta – rozdiel návrhu počíta engine, modelu sa vráti, čo pribudlo (slovami, množstvo z generátora
  nad uloženými voľbami so snímkou cien – bez nej by každá nová práca vyšla modelu ako „bez ceny“).
- **Iba pridáva:** existujúce výskyty nemení; dlaždica s jedným výskytom, ktorá už je, aj vypnutá dlaždica, ktorá si
  pamätá voľby (zapnutím by sa vrátili), je chyba pre model s vetou „zmenu treba spraviť v konfigurátore“; miestnosť,
  ktorú už má iná podlaha (skupina miestností), sa nepresúva – povie sa to (`vynechane`); ak ju majú všetky zadané
  miestnosti, práca sa nenavrhne prázdna (chyba pre model).
- **Nič nehádať:** neznáma dlaždica, parameter, voľba, miestnosť či súčasť je `ChybaPrace` → chyba nástroja s tým, čo je
  na výber („Na výber: f30x30 (30 × 30), …“); parameter, ktorý by sa pri ostatných voľbách neuplatnil, tiež. Voľby,
  ktoré príkaz nepovedal, ostanú ako po kliku a nástroj ich vráti (`ponechanePredvolene`) – veta ich povie. Vlastné
  voľby a vlastné práce nástroj nezakladá (existujúcu vlastnú voľbu zákazky vybrať vie).
- **`navrhni_miestnosti`** (presunutý z `lib/ai/agent.ts`): nová miestnosť dostane dvere, okná a značky zo šablóny
  miestností s rovnakým názvom („Kúpeľňa 2“ → Kúpeľňa: mokrá, kúpeľňa), výsledok vráti aj kódy miestností.

### 10.2 Kontext, prompt, poistka

- **Kontext iba cez `lib/ai/kontext.ts`:** `textKonfiguratorovPrac` – kroky, dlaždice, parametre a voľby (názvy, ako
  ich vidí používateľ; id iba ako odkazy; podmienka parametra slovami; skryté dlaždice nie) – ide ako **tretí cachovaný
  blok systému** za katalógom (mení sa iba so zmenou definície, poradie definície, JSON bez medzier); `textPracZakazky`
  – miestnosti zákazky (kód, názov, rozmery, dvere, okná, značky) a zapnuté práce slovami (aj vypnuté s pamäťou) – ide
  do správy (mení sa s každou zmenou). Spolu s automatickým bodom rozhovoru najviac 4 body cache.
- **Prompt:** `POKYNY.prace` (do správy, nie do systému): práca z definície má prednosť, položka z cenníka iba keď
  žiadna dlaždica nesedí; nevymýšľať voľby ani miestnosti; novú miestnosť iba s rozmermi; nepovedané voľby nenastavovať
  a povedať ich; existujúce práce nemeniť; id a kódy do textu nepísať. Systémový prompt sa nezmenil. Spoločný pokyn
  textu pre rozpočtára (`TEXT_PRE_ROZPOCTARA`, tiež v správe) od k11 žiada obyčajný text bez formátovania – so
  skutočným API model pri dlhšej odpovedi písal „**Dlažba:**“ a odrážky.
- **Poistka `ocista.ts`:** názvy nástrojov `navrhni_miestnosti` a `navrhni_prace` pribudli; interné id dlaždíc a volieb,
  ktoré sa v bežnom texte nevyskytnú (s číslicou alebo veľkým písmenom vo vnútri – „f60x60“, „intDvere“), nahradí
  názvom (`kodyPrac`); bežné slová („biela“, „stena“) nemení; značky tučného písma (`**`) vynechá – rozhranie text
  neformátuje.

### 10.3 Pravidlo bez AI „pridaj / zapni <práca>“

`rozpoznajPrikaz` (lib/agent/prikaz.ts) – iba v Skladaní dynamického konfigurátora (obrazovka prihlási dlaždice
cez `useAgentDlazdic`); „pridaj dlažbu do kúpeľne“ ide AI. Keď príkaz sedí na prácu aj na konfigurátor
(`pracaAleboKonfigurator` – „pridaj dlažbu“ = práca Dlažba aj konfigurátor Batérie / sanita / obklad / dlažba, „zapni
podlahy“ = Plávajúca podlaha aj konfigurátor Podlaha): 1. slovo v príkaze rozhodne („pridaj prácu dlažbu“, „zapni
konfigurátor dlažbu“); 2. ak iba jedno z pravidiel vysvetlí všetky časti príkazu, platí to („pridaj dlažbu a maľbu“ =
dve práce); 3. ak obe vysvetlia celý príkaz, panel sa opýta dvoma čipmi („Práca: Dlažba“, „Konfigurátor: Batérie /
sanita …“ – `volbyPraceCiKonfiguratora`; čip príkaz zopakuje so slovom „prácu“ / „konfigurátor“), nič sa nehádá ani
nemení; 4. ak obe iba časť, ostávajú konfigurátory ako pred kolom k11. Vypnutie a odobratie („vypni dlažbu“) sa prác
netýka – ostáva konfigurátor. Príklad pod poľom, na ktorý by sa panel musel spýtať („zapni podlahy“), sa v Skladaní
dynamického konfigurátora neukáže (`nejednoznacny` v `prikladyObrazovky`). Zhoda názvu tými istými
pomocníkmi ako konfigurátory (`najsilnejsieZhody` nad `lib/agent/slova.ts`, viac častí naraz); rovnako silná zhoda na
viac dlaždíc („zárubňu“) → čipy s krokom („Vchodové dvere so zárubňou · Búranie“), nič sa nehádá; už zapnutá →
„Už je v zákazke: …“. Zapnutie = `zapniDlazdicu` (ako klik, vypnutá si vráti voľby) jednou dávkou cez obchod, jedno
„Vrátiť“, značka „bez AI“, úloha `pravidlo`; veta „Pridaná práca: Nivelizácia (Murovanie a omietky).“ + „Predvolené
voľby ostali: Hrúbka – do 3 mm. …“; konfigurátor prejde na krok práce a rozbalí výskyt. Príklad pod poľom
(`prikladPrace`): prvá nezapnutá dlaždica otvoreného kroku, ktorú pravidlo naozaj zapne („pridaj priečky“; názov sa
neskloňuje – kde by sa menila koncovka, v úvodzovkách: „pridaj „Maľba““); Čitateľ a odoslaná verzia ho nedostanú.

### 10.4 „Uložiť ako skript – nabudúce bez AI“ pre návrh s prácami

`krokyZOperacii(operacie, { rozpocet: stav pred návrhom, definicie })` vyjadrí voľby z návrhu existujúcim krokom
`rychlyStart` so `start: { druh: 'vyskyty' }` – tým istým prevodom ako „Uložiť zákazku ako skript“ (`vyskytStartu`:
miestnosti ako výber bez kódov – všetky / so značkou / predvolené, kusy ako pevné množstvo) – iba keď je bez straty:
návrh pridal celé nové dlaždice a štart skriptu nad stavom pred návrhom (`konfigZRychlehoStartu`, ako `spustiSkript`)
vyrobí presne tie isté výskyty. Inak tlačidlo nie je: konkrétne miestnosti, ktoré iná zákazka mať nebude („Obývačka,
Spálňa“), ďalší výskyt zapnutej dlaždice (skript zapnutú dlaždicu preskočí), rozmer, vlastné množstvo, súčasti,
vlastné voľby, prepisy cien, nová miestnosť. Nový druh kroku ani zmena schémy krokov či migrácia nie sú.

### 10.5 Karta návrhu, evaluácie, čo nevie

- **Karta návrhu** (`NavrhAi` v `components/agent/AgentPanel.tsx`): „Pribudne“ – nové miestnosti („Nová miestnosť:
  Kúpeľňa 2 (2 × 2,5 m)“) a práce (`praceNavrhu`, poradie konfigurátora) namiesto generovaných riadkov; sumy
  z enginu, veta modelu pod nimi (čo vynechal a prečo), Prijať / Zamietnuť, po prijatí „Vrátiť“. Po prijatí
  v Skladaní konfigurátor ukáže prvú pridanú prácu v jej kroku.
- **Evaluácie** (`lib/ai/evaluacie/pripady.ts`, `scripts/ai/evaluacie.ts`): `prace-skladanie`, `prace-vymery`,
  `prace-nic` (príprava zákazky operáciami, vyhodnotenie čistou funkciou `vyhodnotPrace`); suchý beh nad mockom:
  `ANTHROPIC_API_KEY= AI_MOCK_SUBOR=e2e/ai-mock.json corepack pnpm ai:evaluacie prace-skladanie prace-vymery prace-nic`
  (od kola k14 aj `prace-veci` – §13).
- **Čo nevie (zámerne):** založiť vlastnú voľbu alebo vlastnú prácu s cenou, upraviť cenník príkazom, iné dynamické
  konfigurátory než tie, ktoré majú definíciu (01 a od kola k14 aj 03 – §13; 02 iba cez práce 01 – §12), mazať
  zákazku; pravidlo bez AI nevie pridať práce v miestnostiach (to je AI). Odobrať, vypnúť a zmeniť existujúcu prácu
  vie od kola k18 pravidlo bez AI (§17); AI iba pridáva.

## 11. Kolo k12 – súvislosti ponúknu prácu, veta bez AI aj v Skladaní

Zadanie: `…/podklady/k12/ZADANIE.md`. Dve drobnosti v paneli Agent dynamického konfigurátora; pravidlá súvislostí
(`PRAVIDLA`) ani texty viet sa nemenili, nová migrácia ani závislosť nie je.

### 11.1 „Pridať prácu“ v Kontrole súvislostí

- **Kde:** iba Skladanie konfigurátora s definíciou (dnes 01), na obrazovke konfigurátora – tá prihlási práce
  (`useAgentDlazdic`, `ObsluhaDlazdic` má od k12 aj definíciu a jej revíziu). V Tabuľke konfigurátora práce prihlásené
  nie sú a riadky majú „Pridať položku“ ako doteraz (rovnako ako pravidlo „pridaj <práca>“, §10.3). Konfigurátory bez
  definície sa nemenia.
- **Čo vidí používateľ:** riadok nesplnenej súvislosti, ktorý by mal „Pridať položku“, má **„Pridať prácu“** a pod
  textom „Práca: Silikónovanie (Obklady)“ (`textPraceSuvislosti`). Klik je ten istý ako čip práce pri pravidle
  „pridaj <práca>“: v poli „pridaj Silikónovanie“, čakajúci návrh AI sa zahodí, dlaždica sa zapne ako klik
  (`ObsluhaDlazdic.zapni` → `zapniDlazdice`: jedna dávka, jedno „Vrátiť“), konfigurátor prejde na krok práce
  a zloženú rozbalí, výsledok panela „Pridaná práca: Silikónovanie (Obklady).“ so značkou „bez AI“ a „Vrátiť“, úloha
  `pravidlo` (štatistika bez AI). Riadok sa sám zmení na splnený („Obklad má špárovanie a silikón“) a focus ostane
  pri ňom. Žiadny návrh AI (`ai_navrh`), ručná položka ani volanie servera navyše. Čitateľ a odoslaná verzia tlačidlo
  nemajú.
- **Nič sa nehádá** (`praceSuvislosti`, `lib/konfigurator/dynamicky/suvislosti.ts`): pre každú požiadavku, ktorú by
  pridal návrh „Pridať položku“ (chýba celkom a patrí do otvoreného konfigurátora), sa skúsi každý kandidát – dlaždica
  definície, ktorá nie je zapnutá (skrytá v Správe nie, vlastné práce zákazky nie) – nasucho: zapne sa ako klik
  (`zapniDlazdice`), generátor vyrobí riadky (`generujModul`) a tá istá požiadavka sa vyhodnotí tým istým porovnaním
  (`stavPoziadaviek` v `lib/ai/suvislosti.ts` – spoločné spúšťače a hľadanie s `vyhodnotSuvislosti`). Navyše ju musí
  splniť **hlavný riadok** práce, nie jej súčasť (súčasť „Špárovanie dlažby“ by inak „splnila“ špárovanie obkladu
  a ponúkla by sa Dlažba). Práve jedna vyhovuje → tá; viac → prvá v poradí konfigurátora, iba keď sú všetky v tom
  istom kroku, inak žiadna (zoznam `viac`); žiadna → „Pridať položku“. Riadok ponúkne prácu prvej požiadavky pravidla,
  ktorá ju má; po kliku sa vyhodnotí znova (napr. Obklad s vypnutým prepínačom Špárovanie: „nemá špárovanie
  a silikón“ → „Pridať prácu“ Silikónovanie → „nemá špárovanie“ → „Pridať položku“).
- **Kedy sa počíta:** iba pri otvorenom paneli s právom meniť a iba keď niektoré pravidlo má „Pridať položku“; nad
  odloženým stavom obchodu (`useDeferredValue` – písanie do poľa v konfigurátore nezdrží) a pred klikom znova nad
  aktuálnym. Kontrola na pozadí ním vynechá pravidlá s prácou zo žiadosti o návrhy. Jedno vyhodnotenie nad zákazkou
  Kompletná rekonštrukcia (31 riadkov, asi 35 kandidátov, jedno nesplnené pravidlo) trvalo 13 ms na zaťaženom serveri
  (`nice -n 15`); keď nič nechýba, generátor sa nevolá.
- **Opravené popri tom:** návrh „Pridať položku“ sa v prehliadači skladal s jedným id pre všetky nové položky – riadok
  s dvoma chýbajúcimi požiadavkami („Umývadlo nemá batériu a sifón“) tlačidlo nemal v žiadnom konfigurátore; teraz má
  každá položka iné id (`idNavrhuSuvislosti`).
- **Server:** `POST /api/ai/asistent` prijme `suvislosti` aj ako zoznam kódov pravidiel a návrh „Pridať položku“
  uloží iba pre ne (`skontrolujSuvislosti(…, { pravidla })` v `lib/ai/poradca.ts`; `true` = všetky ako doteraz).
  Panel posiela kontrolou na pozadí iba pravidlá bez práce a klikom „Pridať položku“ iba kliknuté pravidlo.
- **Pravidlá Stavby – práca (01):**

  | Pravidlo | Požiadavka | Tlačidlo | Prečo |
  |---|---|---|---|
  | Stierkovanie → penetrácia, sieťka | penetrácia, sieťka | Pridať položku | sú iba súčasti Stierkovania (prepínače) – súčasti kolo nerieši |
  | Obklad → špárovanie a silikón | silikón | **Pridať prácu** (Silikónovanie · Obklady) | dlaždica „Silikónovanie“ (detail Obkladov) – hlavný riadok „Silikónovanie“ |
  | | špárovanie | Pridať položku | iba súčasť Obkladu; súčasť „Špárovanie dlažby“ Dlažby sa neráta (nie je hlavný riadok) |
  | Dlažba → nivelácia | nivelácia | **Pridať prácu** (Nivelizácia · Murovanie a omietky) | dlaždica „Nivelizácia“ – hlavný riadok „Nivelizácia do 3 mm …“ |
  | Sprchový kút → hydroizolácia | hydroizolácia | Pridať položku | v definícii 01 nie je práca s hydroizoláciou |

  Žiadna požiadavka v 01 nemá viac vyhovujúcich dlaždíc (overuje `lib/konfigurator/dynamicky/suvislosti.test.ts`).

### 11.2 Veta bez AI aj v Skladaní

`bezAiAgenta` je spoločná čistá funkcia v `lib/ai/hlasky.ts` (prehliadač aj server; veta, ktorá skripty a pravidlá
už spomína, ostane, ako je); `lib/ai/agent.ts` ju používa ďalej. V Skladaní ňou panel skladá poznámku pod poľom zo
stavu AI („AI je v Správe vypnutá. Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.“) a vetu pod „Toto
zatiaľ neviem.“ po voľnom príkaze, keď AI nebeží (poradca vracia hlášku z `HLASKY`).

### 11.3 Čo kolo nerieši

Súčasti prác v súvislostiach (požiadavku, ktorú by splnilo iba zapnutie súčasti, má ďalej „Pridať položku“), zmena
a odobratie prác príkazom, nové pravidlá súvislostí, ďalšie dynamické konfigurátory, zmena modelu AI, Správa.

## 12. Kolo k13 – agent, AI a skripty s materiálom (02 Stavba – materiál)

Konfigurátor 02 skladá materiál sám z prác 01 (docs/KONFIGURATOR-MATERIAL.md). Agent ho nemení priamo – mení práce
v 01 a materiál sa prepočíta v tej istej dávke (jedno Vrátiť vráti oboje).

**Vie:**

- **Zapnúť / vypnúť 01** pravidlom bez AI („vypni stavbu prácu“, „zapni stavbu prácu“), skriptom aj návrhom AI
  (`navrhni_moduly`, scenár „čo ak“): materiál 02 sa prepočíta v tej istej dávke (`doplnZavisle`); vypnutá 01 = skupiny
  02 ostanú zapnuté a stíšené, riadky preč, suma 0; obrazovka 02 povie „Konfigurátor Stavba – práca je v tejto
  zákazke vypnutý – materiál z prác sa neráta.“
- **Návrh prác AI v 01** (`navrhni_prace`, §10): po prijatí pribudnú aj riadky 02 (stíšené skupiny ožijú); karta
  návrhu ukáže riadok „predaj Stavba – materiál“ a rozdiel za celú zákazku.
- **„pridaj materiál na …“ bez AI** v obrazovke 02: zapne skupinu ako klik („Pridaný materiál: Materiál na obklad
  stien (Obklady).“) – ponúka iba skupiny, ktorých práca v zákazke je, a Ostatný materiál; paleta rovnako.
- **Skripty:** „Uložiť zákazku ako skript“ nesie skupiny 02 s variantom a rezervou (miestnosti 01 značkami, aj viac
  značiek a doplnok); prepnuté riadky, ručné počty a „Ako sa to ráta“ skript nenesie – veta pod prehľadom ich spočíta
  medzi „ručné úpravy pri N prácach“. Krok `rychlyStart` 02 preskočí skupinu bez práce („… práca v Stavbe – práca nie
  je“) a skupinu, ktorú zákazka už má („materiál už je pridaný – skript ho nemení“); „Materiál ku všetkým prácam“
  pridá skupiny k prácam cieľovej zákazky.

**Nevie (zámerne):**

- AI nemení 02 (poradca ho nemá medzi dynamickými konfigurátormi; `pridajPrace` pri skupine materiálu odmietne) –
  položky z AI v 02 sú pôvodné položky.
- Pravidlo bez AI nevie meniť variant, rezervu, „Ako sa to ráta“ ani vypnúť riadok materiálu – to je obrazovka 02.
- „Uložiť ako skript“ pod návrhom AI prevedie miestnosti iba ako „všetky“ alebo jednou značkou (§10.4); viac značiek
  a doplnok („bez mokrých“) iba „Uložiť zákazku ako skript“ – fráza príkazu by inak v inej zákazke vybrala iné
  miestnosti.

## 13. Kolo k14 – agent, AI a skripty s vecami (03 Zdravotechnika)

Konfigurátor 03 skladá montáž z **vecí** (dlaždice so zdrojom kusy po miestnostiach – WC závesné, umývadlo, radiátor …)
– docs/KONFIGURATOR-ZDRAVOTECHNIKA.md. Všetko nižšie sa rozhoduje podľa tvaru definície (vec = zdroj
`kusyVMiestnostiach`, návrh množstva, značky), nikde podľa kódu modulu.

**Vie:**

- **Pravidlo bez AI „pridaj <vec>“** (`lib/agent/prikaz.ts`, jadro `pridajZPrikazu` → `pridajKusy` v
  `lib/konfigurator/dynamicky/prace.ts`): počet na začiatku („pridaj 4 radiátory“, „pridaj dve umývadlá“, „4×“, „4 ks“)
  a koncovka „do / v / vo / na <miestnosť zákazky>“ („pridaj umývadlo do kúpeľne“, „v kúpeľni a vo WC“, „do kúpeľne 2“,
  „do všetkých miestností“, text čipu návrhu „do každej miestnosti s oknom“). Počet bez miestnosti: ak má návrh v
  zákazke presne toľko kusov → podľa návrhu, inak predvolené miesto; počet do viacerých miestností sa delí rovnako, inak
  sa nepridá nič a veta povie prečo. Vec, ktorá už je, dostane kus („Pridané: WC závesné – WC (spolu 2 ks).“ – `spolu` =
  kusy veci cez všetky výskyty). Jedna dávka, jedno Vrátiť; obrazovka prejde na krok veci a rozbalí ju (háčik
  `ObsluhaDlazdic.uprav`). Kusová dlaždica s počtom nastaví kusy („pridaj 3 parapety“ v 01).
- **Príklad pod poľom** v definícii s vecami: vec s návrhom a počtom kusov návrhu v zákazke („pridaj 4× radiátor“ –
  `DlazdicaPrikazu.vec.kusyNavrhu`, množné číslo sa nehádá), bez miestností vec bez počtu („pridaj wc závesné“); príklad
  musí pravidlom naozaj prejsť (`prikladPrace` v `components/agent/pohlad.ts`). Definícia bez vecí ako v k11.
- **AI `navrhni_prace` s vecami:** `miestnosti` = kde (kódy, názvy, „vsetky“, `["navrh"]` = miestnosti návrhu veci),
  `kusy` = počet v každej; zapnutá vec s rovnakými voľbami dostane kusy navyše, s inou voľbou bez opakovania `ChybaPrace`,
  s opakovaním nový výskyt. Karta návrhu „Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový“. Text pre AI:
  jedna veta o veciach iba v bloku definície s vecami; blok 03 má 2 356 znakov (≈ 0,7 – 0,85 tis. tokenov), blok 01,
  kódy, nástroje a pokyny sú bajtovo rovnaké ako pred kolom.
- **„Uložiť zákazku ako skript“ s vecami** (`lib/agent/zo-zakazky.ts`): výskyt veci → predvolené miesto (+ počet) →
  návrh → miestnosti vymedzené značkami (+ počet v každej) → inak predvolené miesto s celkovým počtom (zarátané medzi
  ručné úpravy; veta to povie rečou vecí – „ručné rozmiestnenie pri N veciach … skript dá kusy na predvolené miesto
  s predvolenými riadkami“). Skript v inej zákazke rozmiestni kusy podľa jej značiek a okien (WC v byte bez WC do
  kúpeľne, radiátory do miestností s oknom). „Uložiť ako skript – nabudúce bez AI“ s vecami iba keď sa návrh dá
  zopakovať bez straty.
- **Krok skriptu `rychlyStart` v zákazke bez miestností:** veci idú pod „Inde“ („Veci sú pod „Inde“, kým zákazka nemá
  miestnosti – potom ich v konfigurátore presuniete.“); vec, ktorú skript nemá kam dať (návrh „do každej miestnosti
  s oknom“ bez takej miestnosti), sa nepridá a veta to povie („Nepridané: Radiátor – zákazka nemá miestnosť s oknom.“ –
  dôvod `bezMiesta` z `pridajZoStartu`). Veta o prácach („dostanú množstvo, keď vo Výmerach doplníte miestnosti“) ostáva
  pri definícii bez vecí alebo s plochami (01, 02).
- **Evaluácie:** prípad `prace-veci` (Skladanie 03: „wc a umývadlo do kúpeľne, radiátory do izieb“); suchý beh nad mockom:
  `ANTHROPIC_API_KEY= AI_MOCK_SUBOR=e2e/ai-mock.json corepack pnpm ai:evaluacie prace-skladanie prace-vymery prace-nic
  prace-veci agent-kupelna` (fáza C: 5 ✔). So skutočným API ich púšťa koordinátor.
- Ponuka, PDF, XLSX, upozornenie „príklad“, kópia verzie a porovnanie fungujú s riadkami 03 bez zmeny kódu (riadky 03
  sú bežné položky, rozmiestnenie sa kopíruje s voľbami).

**Nevie (zámerne):**

- Presunúť kus medzi miestnosťami príkazom – to je obrazovka (čip miestnosti). Ubrať kus, odobrať vec a zmeniť voľbu
  existujúcej veci vie od kola k18 pravidlo bez AI (§17).
- Hádať: počet, ktorý sa do miestností nedá rozdeliť rovnako, ani miestnosť, ktorá v zákazke nie je, sa nepridá – veta
  povie, čo napísať.
- Skript nenesie prepnuté riadky veci, prepísané ceny ani vlastnú položku veci (vlastné položky a voľby sa do skriptu
  nedostanú – veta pod prehľadom ich spočíta).
- Súvislosti (k12) pre 03 nemajú pravidlo; dlaždicu bez hlavného riadku by „Pridať prácu“ neponúkol.

## 14. Kolo k15 – agent, AI a skripty s mriežkou (04 Elektroinštalácia)

Konfigurátor 04 má krok s **mriežkou** miestnosti × veci (zásuvky, vypínače, svetlá, internet) a **zvyčajné počty**
podľa značiek miestnosti – docs/KONFIGURATOR-ELEKTROINSTALACIA.md. Rozhoduje tvar definície (`Krok.zobrazenie:
'mriezka'`, `Dlazdica.zvycajne`, `Dlazdica.tvary`), nikde kód modulu.

**Vie:**

- **„vyplň zvyčajné počty“** bez AI (aj „vyplniť / vyplňte / navrhni / daj (mi) zvyčajné / obvyklé počty“, „do / v / vo /
  pre <miestnosti>“, „do všetkých miestností“) – iba v Skladaní definície s vecami mriežky so zvyčajnými počtami.
  Vyplní **iba prázdne miestnosti** (ako tlačidlo „Vyplniť zvyčajné počty“), aj do prázdneho stĺpca. Odpoveď slovami
  („Vyplnené zvyčajné počty: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové zásuvky.“, „… Obývačka ostala, ako
  bola.“), menovaná plná miestnosť sa nemení a veta to povie; nič = „Všetky miestnosti už niečo majú.“. Jedna dávka, jedno
  Vrátiť. Obrazovka prejde na krok s mriežkou a posunie ju do pohľadu, **editor stĺpca neotvorí** (`ukaz.rozbalit:
  false`).
- **„pridaj 6 zásuviek do obývačky“** – mechanizmus k14 (pridáva kusy, aj do prázdneho stĺpca); obrazovka prejde na krok
  s mriežkou, posunie ju do pohľadu a **otvorí editor stĺpca** (`ukazanieZmeny` v `lib/konfigurator/dynamicky/pohlad.ts`,
  háčik `ObsluhaDlazdic.uprav`). Zhoda „zásuviek“ → Zásuvky, nie TV zásuvka (prvé slovo + tvar); tvary veci
  z definície sú ďalšie názvy („internetové zásuvky“ = Internet, „svetiel“, „vypínačov“).
- **„pridaj 4 zásuvky“ bez miestnosti** (vec bez predvoleného miesta, zákazka s miestnosťami): nič nepridá, opýta sa
  „Kam mám pridať 4 zásuvky?“ s čipmi miestností zákazky a „Inde“; čip zopakuje príkaz s miestnosťou („pridaj 4 zásuvky
  do miestnosti Kuchyňa“) a pravidlom prejde. Vec s predvoleným miestom (doska → kuchyňa) ide ako v k14.
- **Príklad pod poľom:** kým je čo vyplniť „vyplň zvyčajné počty“, inak „pridaj 2 zásuvky do miestnosti Obývačka“
  (tvar a prvá miestnosť z dát; skloňovanie miestností sa nehádá – preto „do miestnosti <názov>“).
- **AI `navrhni_prace` s mriežkou:** pri veci v mriežke je `kusy` **cieľový počet** v každej zadanej miestnosti
  (`nastavKusyVMiestnosti`) – „v kuchyni 8 zásuviek“ pri 7 dá 8 (karta „Zásuvky – Kuchyňa 7 → 8“); `["zvycajne"]` =
  zvyčajné počty tam, kde vec ešte nie je; iná voľba = nový stĺpec; bez miestností alebo kusov chyba pre model (nič sa
  nehádá); „nič sa nemení“ je veta, nie chyba. Schéma a popis nástroja sú bajtovo rovnaké; blok 04 v texte pre AI
  3 484 znakov (≈ 1,05 – 1,25 tis. tokenov, odhad zo znakov), bloky 01 a 03 bez zmeny (odtlačky).
- **„Uložiť zákazku ako skript“** s mriežkou: rozmiestnenie presne podľa zvyčajných počtov → výskyt štartu „podľa
  zvyčajných počtov“ (skript v inej zákazke ich rozmiestni podľa jej značiek); prázdne stĺpce sa vynechajú. Ručne upravené
  počty, „m na kus“ alebo prepnuté riadky veci v mriežke skript nezopakuje – dá zvyčajné počty a predvolené hodnoty
  a veta pod prehľadom to povie (`Nezahrnute.upravyZvycajne`).
- Ponuka, PDF, XLSX, upozornenie „príklad“ (skok zo zlúčeného riadku na výskyt), kópia verzie a porovnanie fungujú so
  zlúčenými riadkami 04 bez zmeny kódu.
- **Evaluácia** `prace-mriezka` („v kuchyni 8 zásuviek, v spálni 4 a indukčná doska“) – suchý beh nad mockom prešiel;
  so skutočným modelom ju púšťa koordinátor.

**Nevie (zámerne):**

- Presúvať kusy a meniť „m na kus“ príkazom – to je mriežka a editor stĺpca. Ubrať kusy („odober 2 zásuvky
  z kuchyne“) a zmeniť voľbu stĺpca v miestnosti vie od kola k18 pravidlo bez AI (§17).
- „vyplň zvyčajné počty“ do miestnosti, ktorá už niečo má (počty by sa zdvojili) – veta povie, nech ich zmení v mriežke.
- Skript nenesie ručné počty v mriežke ani prepísané čísla pravidiel (iba zvyčajné počty a predvolené hodnoty).
- Zvyklosti pre zvyčajné počty z odoslaných ponúk (§8.3 návrhu) sa nestavali.

## 15. Kolo k16 – agent, AI a skripty s kartami (05 Podlaha)

Konfigurátor 05 má dlaždicu **s kartami výrobkov** (`Dlazdica.kartyVolieb` – jedna voľba výrobku = jeden výskyt),
návrhy miestností **„Naraz:“** (`navrhyMiestnosti`) a **prepojenie** na plávajúcu podlahu v 01 (`Dlazdica.prepojenie`)
– docs/KONFIGURATOR-PODLAHA.md. Rozhoduje tvar definície, nikde kód modulu. Agent, pás návrhu a obrazovka volajú tie
isté funkcie jadra (`pridajKartu`, `pridajMiestnosti`, `pridajPodlaPrepojenia`).

**Vie:**

- **„pridaj laminát do obývačky a spálne“**, „pridaj vinyl do kuchyne“ (aj „vinylovú podlahu …“, plný názov karty,
  „do miestnosti <názov>“, „do všetkých miestností“) bez AI → „Pridané: Laminát HOME Classic – Obývačka, Spálňa.“;
  miestnosť inej podlahy sa presunie a veta to povie („Obývačka: z Laminát HOME Classic do Vinyl SPC, klik.“); karta,
  ktorá už je, dostane miestnosti (nie druhý výskyt). Jedna dávka = jedno Vrátiť. Obrazovka prejde na krok Podlaha,
  **otvorí blok karty** (ten istý stav ako klik na kartu) a posunie ho do pohľadu (`ukazanieZmeny` – háčik
  `ObsluhaDlazdic.uprav`).
- **„pridaj podlahu do izieb“**, „… v celom byte okrem kúpeľne a WC“ – slová návrhov „Naraz:“ z definície; „podlahu“ =
  predvolená karta a veta „Laminát HOME Classic je predvolená voľba – inú vyberiete v konfigurátore.“
- **„podlaha ako pokládka“ / „podlaha podľa stavby“** – frázy z `prepojenie.frazy` = pás návrhu
  (`pridajPodlaPrepojenia`, stav 01 zo zákazky); bez pokládky „V Stavbe – práca sa podlaha nekladie.“; všetko už je →
  „… – tie miestnosti tu už všetky sú.“
- **„pridaj podložku a lišty“** – frázy odporúčania (`Odporucanie.frazy`) = klik „Pridať všetky tri“ (iba pridáva, „Už je
  v zákazke: …“); samé „pridaj lišty“ = čipy „Soklové lišty · Prechodové lišty“.
- **„pridaj laminát“ bez miestnosti** → „Kam mám pridať laminát?“ s čipmi miestností (s inou podlahou „Kuchyňa ·
  vinyl“, bez tých, ktoré karta má) a návrhov „Naraz:“ s počtom („Izby · 3“); čip zopakuje príkaz („pridaj laminát do
  miestnosti Kuchyňa“, „pridaj laminát pre izby“) a pravidlom prejde. Príklad pod poľom „pridaj laminát do miestnosti
  <prvá bez podlahy>“.
- **AI `navrhni_prace` s kartami:** tá istá voľba = miestnosti do existujúcej karty, nová voľba = nová karta, miestnosti
  povinné (inak chyba pre model), miestnosť inej podlahy sa nepresúva (veta), rezerva voľbou alebo číslom v %. Karta
  návrhu „Podlaha – Spálňa · laminát · navyše“. Schéma nástroja bajtovo rovnaká; blok 05 v texte pre AI 1 197 znakov
  (≈ 0,36 – 0,43 tis. tokenov, odhad zo znakov), bloky 01, 03 a 04 bez zmeny (odtlačky).
- **„Uložiť zákazku ako skript“** s podlahami: voľba a rezerva; „ako pokládka“ (`podlaPrepojenia`), keď karty presne
  zodpovedajú plávajúcej podlahe 01, inak návrh „Naraz:“, inak značky s vylúčením (`izba` okrem `mokra`, `kuchyna`);
  doplnky s podmienkou „s podlahou“. Vlastná karta sa nezaradí – veta „vlastná karta „Korok“ (uložte ju do Správy –
  potom ju skript pridá)“; vynechané miestnosti líšt, upravené čísla a vypnutý riadok pomenuje veta. Spustenie v inej
  zákazke podľa jej značiek a jej 01; podlaha bez miestnosti výberu sa nevloží a veta povie prečo.
- **Súvislosti po miestnostiach** (panel asistenta pri 05 aj Kontrola pred odoslaním): „V miestnosti Kuchyňa je nová
  podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.“ (odkaz „Otvoriť Stavbu – práca“ na krok podláh)
  a „V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach …, ale podlaha pre ne nie je.“ (tlačidlo pásu
  návrhu). Neblokujú PDF ani odoslanie.
- **Súvislosť k12 „Laminátová podlaha nemá podložku, soklovú lištu …“** ponúkne pri 05 **„Pridať prácu“** (Podložka pod
  podlahu, potom Soklové lišty – zapnutie dlaždice ako v kroku 2), nie ručnú položku: dlaždica bez hlavného riadku
  s hlavnou súčasťou (`Sucast.hlavna`) má v `praceSuvislosti` za hlavný riadok riadok tej súčasti (fáza C). Pokládka
  ostáva poznámkou „patrí do konfigurátora Stavba – práca“.
- **Evaluácia** `prace-karty` – suchý beh nad mockom prešiel; so skutočným modelom ju púšťa koordinátor.

**Nevie (zámerne):**

- Súvislosť prepojenia v paneli 01 (opačný smer) – postavená v kole k18 (§17, R2: „V konfigurátore Podlaha ešte chýba:
  podlaha – …“). Odobrať kartu a zmeniť podlahu v miestnosti („laminát v obývačke zmeň na vinyl“) vie od k18 pravidlo
  bez AI (§17).
- Meniť rezervu, m² v balení, dĺžku lišty, vynechané miestnosti líšt ani počet prechodových líšt príkazom – to je blok
  a krok 2 obrazovky.
- Skript nenesie vlastnú kartu (najprv „Uložiť do Správy“), vynechané miestnosti líšt ani prepísané čísla pravidiel
  (veta ich pomenuje).

## 16. Kolo k17 – agent, AI, skripty a súvislosti pri konfigurátoroch 06 – 18

Trinásť nových konfigurátorov (docs/KOLO-K17.md, návrhy skupín N1 – N6) stojí na tom istom jadre; agent sa rozhoduje
podľa tvaru definície (frázy, slová, väzby na zákazku), nikde podľa kódu modulu. Rozpoznanie a jadro: `lib/agent/prikaz.ts`,
`lib/konfigurator/dynamicky/prace.ts`, súvislosti `lib/konfigurator/dynamicky/suvislosti.ts`. Odchýlky: docs/KOLO-K17.md
§7 „Odchýlky pri stavbe – B-ag“ a §9 „Fáza C“.

**Vie bez AI:**

- **Fráza rýchleho štartu** (`RychlyStart.frazy`) = klik na štart: „kúpeľňa so sprchou“, „ako zdravotechnika“, „vymeň
  všetky okná“, „dvere v celom byte“, „svetlo do každej miestnosti“, „drez s batériou“, „všetky spotrebiče do kuchyne“,
  „réžia podľa zákazky“ (aj bez úvodného slovesa); veta „Pridané: …“ a jedno Vrátiť.
- **Réžia podľa zákazky (U11):** „pridaj réžiu podľa zákazky“ / „doplň réžiu“ – prázdny modul = štart „Podľa zákazky“,
  modul s niečím = doplnenie („Pridané: Osádzanie okien (2 hod) … Podľa zákazky: okná.“, nič = „Už je tu všetko, čo sa
  k zákazke hodí.“).
- **Ďalšie mená dlaždice** (`Dlazdica.frazy`, iba so slovesom): „pridaj gauč do obývačky“, „pridaj vešiak do kúpeľne“,
  „pridaj dohľad pri osádzaní okien“; slová návrhu (`NavrhMnozstva.slova` – „podľa okien“, „do každej izby“).
- **Voľba veci v príkaze** (`ParameterCeny.vPrikaze`, K8 – postavené): „pridaj 2-krídlové okno do kuchyne“, „nerezový
  drez“, „závesné umývadlo“; remízu volieb (aj kariet) rozhodne iba presný názov, inak čipy.
- **Číslo s jednotkou** MJ dlaždice pred aj za názvom: „pridaj dohľad pri osádzaní okien 3 hodiny“, „pridaj dopravu
  150 km“ (aj 03), „pridaj kuchynskú linku 3,6 m“ (prvý číselný parameter veci s tou jednotkou); desatinná čiarka príkaz
  nedelí.
- **Karta veci** (10): „pridaj plafoniéru do spálne“, „pridaj 3 bodové do kuchyne“, bez miestnosti otázka čipmi;
  **karty z plôch práce** (09): „pridaj obklad do kúpeľne“ = plochy kúpeľne, bez miestnosti všetky voľné plochy.
- **Otvorený konfigurátor nesúperí so svojimi dlaždicami** (J-N1-7): „pridaj radiátor / dlažbu“ v 09 je práca, nie otázka
  „práca, alebo konfigurátor?“ (platí všeobecne, aj „zapni podlahy“ v otvorenej 05).
- **Frázy prepojení** = pás za krok (`pridajPodlaPrepojeniaKroku`): „dlažba a obklad podľa stavby“, „predmety podľa
  zdravotechniky“, „svetlá podľa elektriky“.

**AI:** predpona agenta podľa K2 – celé bloky iba 01 – 05 (bajtovo ako doteraz), ostatné zapnuté dynamické krátkym
zoznamom `<dalsie_konfiguratory>`; zákazka so 17 zapnutými ≈ +1,2 – 1,4 tis. tokenov (bez K2 by bolo ≈ +8,1 – 9,5 tis.).
Poradca v Skladaní má celý blok otvoreného modulu (09 najväčší ≈ 1,3 – 1,5 tis.). `navrhni_prace` vie karty veci, plochy
práce, číselné parametre, „okrem“ a pásma podľa plochy; schéma nástroja bajtovo rovnaká. **Evaluácie AI pre 06 – 18 nie
sú** (iba testy `pridajPrace`); suchý beh doterajších evaluácií nad mockom s naplnenými 06 – 18 prešiel (fáza C).

**Skripty:** „Uložiť zákazku ako skript“ – štart „Podľa zákazky“ sa uloží ako krok štartu (v inej zákazke sa prispôsobí
jej obsahu), inak výskyty s vetou „… v inej zákazke sa podľa jej obsahu neprispôsobí“; text s `udaj` (dekor) a vlastný
výrobok veci sa nezaradia (veta „uložte ho do Správy“); karta veci ako vec s voľbou karty; plochy ako prepojenie.

**Súvislosti** (`suvislostiModulu` = prepojenie vecí a plôch, zhoda počtov, súvislosti zákazky): panel Agent pri
otvorenom konfigurátore a Kontrola pred odoslaním; neblokujú PDF ani odoslanie. Pravidlá dátami `linka-drez`,
`calunenie-doprava`, `klimatizacia-drazka`. **Fáza C:** doplnenie „Podľa zákazky ešte chýba: …“ ukazuje obrazovka
konfigurátora pásom nad krokom – panel Agent vedľa nej ho neopakuje (ani v počte na tlačidle); v paneli ostáva iba
v Tabuľke a bez práva meniť, v Kontrole pred odoslaním vždy.

**Nevie (zámerne):** „Naraz:“ pri kartách veci a skript „návrh vo výbere“ (K9); pravidlá `drez-montaz`
a `spotrebice-zapojenie` z návrhu N4 (zmenili by Kontrolu aj v starých zákazkách – otázka pre zadávateľa); evaluácie AI
06 – 18 so skutočným modelom (koordinátor).

## 17. Kolo k18 – agent odoberie a zmení, spätná súvislosť

Dorobky po 18 dynamických konfigurátoroch (docs/KOLO-K18.md R1, R2; odchýlky „§ Odchýlky pri stavbe – A“ a §4 „Fáza
C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení** (schéma nástrojov, predpona a zlaté reťazce bajtovo
rovnaké – odoberanie cez AI je odložené).

**Vie bez AI (R1)** – v Skladaní dynamického konfigurátora, v zákazke s miestnosťami aj bez nich:

- **Odobratie:** odober / odstráň / zruš / vypni / daj preč – „odober radiátor zo spálne“, „odober 2 zásuvky
  z kuchyne“ (mriežka 04), „vypni sušičku“, „zruš búracie práce“, „odober vinyl“ (karta 05). Vec na jednom mieste =
  to miesto; na viacerých bez miestnosti v príkaze = otázka čipmi miestností, kde vec je („Spálňa · 2 ks“) + „Všade“;
  počet väčší, než je, odoberie všetky a povie to; čo v konfigurátore nie je, povie vetou („V konfigurátore nie je: Sušička
  bielizne.“); pôvodné položky (zákazka spred dynamického konfigurátora) agent nemení – keď ich modul má, pridá „Pôvodné
  položky (36) agent nemení – upravíte ich v zozname Pôvodné položky.“ (generálka k18).
- **Zmena:** zmeň / nastav / prepni … na – „zmeň batériu v kúpeľni na podomietkovú“, „laminát v obývačke zmeň na
  vinyl“, „zmeň výkon klimatizácie v spálni na 5 kW“, „dohľad nastav na 5 hodín“. Zmena v časti miestností výskytu =
  presun do výskytu s novou voľbou (`presunDoVyskytu` v `lib/konfigurator/dynamicky/akcie.ts`); nejasná voľba alebo viac
  vecí = čipy („Čo presne mám zmeniť?“).
- Každý príkaz je jedna zmena volieb = **jedno Vrátiť**; veta slovami oznamov obrazovky („Odobraté: Radiátor –
  Spálňa.“, „Umývadlo – Kúpeľňa: batéria stojanková → podomietková.“). Vrátiť vo výsledku platí, kým je zmena panela
  posledným krokom histórie (`Obchod.poslednyKrok` – R4), a robí krok späť ako Ctrl Z.
- Odobratie a fráza štartu ukážu krok dlaždice bez otvorenia editora výskytu (`ukaz.rozbalit: false`), zmena otvorí
  zmenený výskyt.
- **Fráza rýchleho štartu** (k17 U18) povie to isté, čo karta štartu (R3 – `vetyNepridania`): „Nepridané: Otočné dvere –
  zákazka nemá miestnosť s dverami.“, „Do miestnosti Spálňa sa nepridá – nie je označená ako spálňa.“

Rozpoznanie `lib/agent/prikaz.ts` (druhy `odobrat`, `zmenit`; `KontextPrikazu.zmeny`), vykonanie `lib/agent/upravy.ts`
(`odoberZPrikazu`, `zmenZPrikazu`, `zmenyPrikazu` – tie isté prechody ako obrazovka: hlavička dlaždice, ✕ výskytu,
„−“ / bunka mriežky, čip miestnosti, voľba parametra, počítadlo), panel `vykonajUpravu` v
`components/agent/AgentKontext.tsx` cez `ObsluhaDlazdic.uprav`.

**Spätná súvislosť (R2)** – `suvislostiSpatne` v `lib/konfigurator/dynamicky/suvislosti.ts`: v paneli **zdrojového**
konfigurátora najviac jedna veta za cieľový konfigurátor, keď je cieľ zapnutý, pás návrhu alebo odporúčanie tam by
niečo pridali a dlaždica tam nie je zapnutá – „V konfigurátore Podlaha ešte chýba: podlaha – podľa toho, čo je tu
(Plávajúca podlaha).“ s odkazom „Otvoriť konfigurátor Podlaha“ (tam čaká pás návrhu). Rodina = `Dlazdica.prepojenie`
aj `Odporucanie.zKonfiguratora` (01 → 03 / 05 / 07 / 09 / 11, 03 → 06 / 09 / 12 / 14, 04 → 10 / 14, 13 → 06 / 12).
Iba panel – Kontrola pred odoslaním, PDF ani staré zákazky ju nemajú; **do počtu na tlačidle Agent sa nepočíta**
(fáza C – v zákazke so všetkými 18 by po prvom štarte 01 svietilo „Agent 5“).

**Nevie (zámerne):** odoberanie a zmena cez AI; súčasti (prepínače „Špárovanie“, „S elektrickou tyčou“), prepisy cien,
„m na kus“, dĺžky líšt; presun kusu medzi miestnosťami; počet pri viacerých výskytoch v tej istej miestnosti a plochu
práce spoločnú pre viac miestností (09) – veta, zmení sa v konfigurátore; rozdelenie dlaždice bez opakovania po
miestnostiach („…: Obývačka a Spálňa majú spoločnú voľbu – zmeníte ju pre všetky naraz: „zmeň … všade na …““); zmenu
vlastnej práce zákazky (iba ju odoberie). Veta kola k18 „frázu majú iba štarty s `RychlyStart.frazy`“ od kola k19
neplatí – každý štart sa spustí aj celým názvom z karty (§18, S1).

## 18. Kolo k19 – štart aj podľa názvu, agent a pôvodné položky

Dorobky agenta po prechode očami nad dátami firmy (docs/KOLO-K19.md S1, S2, nálezy B7, B8, C2, C7; odchýlky „§3
Odchýlky pri stavbe – A“ a §5 „Fáza C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení** (schéma
nástrojov, predpona a zlaté reťazce bajtovo rovnaké). Rozpoznanie `lib/agent/prikaz.ts`, slová `lib/agent/slova.ts`,
vykonanie `lib/agent/upravy.ts`, panel `components/agent/AgentKontext.tsx` a `AgentPanel.tsx`.

**Štart aj podľa názvu (S1, `startPodlaNazvu`):** celý názov štartu z karty je aj jeho fráza – „obývačka a spálňa“
(17), „Háčiky do chodby a kúpeľne“ (08), „kuchyňa, skrine a montáž“ (13), voliteľne s „spusti / daj / štart / rýchly
štart“ na začiatku. Rovnajú sa **významné slová** (bez spojok a predložiek) v tom istom poradí, každé to isté alebo
s inou koncovkou (`rovnakyTvar` – dĺžka ±2 znaky, slová do 4 znakov ±1, nikdy iba začiatok slova): „obývačku
a spálňu“ áno, „obývačka“ ani „obývačka a kuchyňa“ nie. Odpoveď a výsledok sú presne ako pri fráze (tá istá veta ako
karta vrátane „čo štart nepridá“, jedno Vrátiť, editor sa neotvorí). Prednosť: fráza z definície > názov štartu >
ostatné pravidlá; štart s názvom rovnakým ako dlaždica alebo konfigurátor sa názvom nespustí (v dátach 01 – 18 taký
nie je), dva štarty s rovnakým názvom = nič. 46 zo 47 štartov 01 – 18 sa spustí názvom; 10 „Svietidlá podľa
elektroinštalácie“ je zároveň fráza prepojenia – výsledok rovnaký. Po štarte „podľa prepojenia“ panel povie aj
zapnuté karty z plôch práce, ktorým štart nič nepridal („Už sú v zákazke: … Dlažba a Obklad.“ – `NepridaneZoStartu.uz`,
aj keď štart nepridá nič), a v module s pôvodnými položkami dovetok oznamu „Pôvodné položky (51 · 8 893,58 €) ostali –
ak ich chcete nahradiť, odoberte ich.“ (fáza C).

**Pôvodné položky (S2)** – riadky modulu bez `konfigKluc` (zákazky spred dynamického konfigurátora, položky z AI;
`KontextPrikazu.povodne` z `povodnePolozky`):

- „odober / vypni / zruš / daj preč <vec>“, keď vec v konfigurátore nie je a názov pôvodnej položky ju obsahuje
  **celými slovami** (`zhodyPovodnych` – „klíma“ ≠ „klimatizácia“): jedna zhoda, ktorú riadok **menuje** (prvé slovo veci
  v hlave názvu pred prvou predložkou, pomlčkou, zátvorkou či čiarkou – `vecVHlaveNazvu`; generálka k19: „odober
  klimatizáciu“ nesmie odobrať „PVC škatula … pod klimatizáciu“) → odoberie ju hneď tou istou operáciou
  ako ✕ v zozname Pôvodné položky (`odobratVsetky`, jedno Vrátiť), veta „Odobraté z pôvodných položiek: <názov>.“; viac
  zhôd → otázka čipmi (názov skrátený na 44 znakov, množstvo ako v zozname) + „Všetky (N)“, čip odoberie podľa id; jediný
  riadok, ktorý vec iba spomína → „„<vec>“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:“ + čip.
- Vec v konfigurátore aj v pôvodných → odoberie sa z konfigurátora, veta „V pôvodných položkách je aj: … – upravíte ich
  v zozname Pôvodné položky.“. Bez zhody: „Nenašiel som to ani medzi pôvodnými položkami (N) – upravíte ich v zozname
  Pôvodné položky.“. Miestnosť v príkaze, ktorú riadky nemenujú: „Pôvodné položky nie sú rozdelené po miestnostiach – …“
  (nič sa nehádá).
- „odober všetky pôvodné položky“ = tlačidlo „Odobrať všetky“ (`odobratPovodne`); „zmeň …“ pôvodné nemení (veta k18
  „Pôvodné položky (N) agent nemení – …“); Čitateľ nič neodoberie.
- **Prednosť pred vypnutím otvoreného konfigurátora (fáza C, rozhodnutie koordinátora):** slovo, ktoré sedí na dlaždicu
  otvoreného konfigurátora aj na jeho názov („odober klimatizáciu“ v 17 iba s pôvodnými položkami), ide pri „odober /
  zruš / odstráň / daj preč“ cestou dlaždice (pôvodné položky ako vyššie, bez zhody veta „V konfigurátore nie je:
  Klimatizácia.“); celý konfigurátor vypne „vypni <konfigurátor>“, „vypni / odober konfigurátor …“ alebo príkaz, ktorý sedí na
  iný konfigurátor než otvorený (k18 – „odober dlažbu“ v 01 vypne 09, keď dlažba v 01 nie je).
- Viac častí: pôvodné sa odoberú jednou dávkou iba bez zmeny volieb v tom istom príkaze (jeden príkaz = jeden krok).
- **Iný konfigurátor s pôvodnými položkami (fáza C):** fráza prepojenia alebo štart „ako v inom konfigurátore“, ktoré nič
  nepridali, keď zdroj tú vec nemá, ale má pôvodné položky („dlažba a obklad podľa stavby“, „podlaha ako pokládka“,
  „svietidlá podľa elektroinštalácie“, „ako zdravotechnika“ vo VZOR): „V konfigurátore „Stavba – práca“ nie je zvolené
  nič, z čoho by sa to navrhlo – pôvodné položky sa nerátajú.“ (tá istá veta ako karta štartu; `vetaPrepojeniaPriPovodnych`,
  `VstupNepridania.povodneIne`) namiesto „V druhom konfigurátore zatiaľ nie je nič …“ a viet definície.

**Ďalšie (nálezy prechodu očami):** C7 – „zmeň výkon na 5 kW“, keď vec v rozpočte nie je: „Voľba „výkon“ patrí
k veciam, ktoré v konfigurátore nie sú: Klimatizácia a Kazetová klimatizácia.“; C2 – príklad „zapni …“ pod poľom
nenavrhne už zapnutý konfigurátor (náhrada „zapni kamenárstvo“, overená rozpoznaním); B8 – odpoveď AI bez zmeny po
navrhovacom nástroji: „V rozpočte sa nič nezmenilo.“ a veta modelu pod ňou; B7 – **číslo na tlačidle Agent**
(`pocetNaTlacidleAgenta` v `lib/asistent/pohlad.ts`) nerátá položky iba „bez ceny“ / „bez množstva“ ani návrhy cien
pre ne (ukazuje ich spodná lišta), návrhy bez ceny sú jedna tichá veta a položka s návrhom ceny sa medzi upozorneniami
neopakuje; server a Kontrola pred odoslaním rátajú ako doteraz.

**Zmena (k18 R1) – fáza C:** výskyt, ktorý voľbu už má, povie „… už je …“ iba keď sa nič nezmenilo („zmeň maľbu
v obývačke na farebnú“ pri bielej maľbe celého bytu a farebnej stene v obývačke = jedna veta „farba biela → farebná.“);
rovnaká veta pri dvoch výskytoch sa povie raz.

**Nevie (zámerne):** pôvodnú položku zmeniť („zmeň …“), rozdeliť po miestnostiach, ani ju previesť na dlaždicu;
„odober klimatizáciu“ v 17 vzoru odoberie jediný riadok, ktorý slovo obsahuje („Podomietkova inštalačná PVC škatula
na prípravu pod klimatizáciu“) – rovnaké pravidlo celých slov ako pri iných veciach, s vetou a Vrátiť (fáza C).

## 19. Kolo k20 – prednosť dlaždice otvoreného konfigurátora, pôvodné položky podľa položky cenníka, vety skriptov

Nálezy druhého prechodu očami nad dátami firmy (docs/KOLO-K20.md §4 B4, B5, B6, A3, C2, C5, C10; odchýlky „§3
Odchýlky pri stavbe – A“ a §5 „Fáza C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení**. Rozpoznanie
`lib/agent/prikaz.ts` (`sediNaDlazdicu`, `CastPovodnych.iste` / `naDlazdici`, `KontextPrikazu.katalogDlazdic`),
vykonanie `lib/agent/upravy.ts` (`katalogyDlazdic`, `odoberZPrikazu`), vety `lib/agent/texty.ts`, panel
`components/agent/`.

**Prednosť dlaždice otvoreného konfigurátora (B5, rozšírenie k19 §5):** keď **ktorákoľvek** časť príkazu „odober /
zruš / odstráň / daj preč …“ sedí na dlaždicu otvoreného konfigurátora – v rozpočte, mimo neho, na viac dlaždíc –,
príkaz ide cestou dlaždice a pôvodných položiek a **nikdy nevypne iný konfigurátor**. Iný konfigurátor vypne iba
výslovné „vypni <konfigurátor>“ alebo „odober konfigurátor …“ (čipy k18 „Práca, alebo konfigurátor?“ ostali iba pre
„vypni …“). VZOR 01: „odober dlažbu“ → „Odobraté z pôvodných položiek: Pokládka dlažby 60 x 60cm.“ + „V pôvodných
položkách je aj: Špárovanie dlažby …“, 09 ostane zapnutý; „odober obklad“ → obe montáže obkladu; „odober podlahu“ →
„Pokládka plávajúcej podlahy“, 05 ostane. Nová zákazka bez dlažby: „V konfigurátore nie je: Dlažba.“; „vypni dlažbu“
vypne 09. Zmiešaný „odober dlažbu a elektroinštaláciu“ ide cestou dlaždice (časť iba na konfigurátor = „Nenašiel som: …“).

**Pôvodné položky podľa položky cenníka dlaždice (B6):** keď vec sedí na dlaždicu otvoreného konfigurátora, medzi
pôvodnými položkami sa najprv hľadá **istá zhoda** – riadky s položkou cenníka **hlavného riadku** dlaždice (cena
dlaždice pevná, podľa parametra aj pásma, voľby a pásma cenového parametra, súčasť `hlavna`; ostatné súčasti nie –
špárovanie či penetrácia patria k viacerým dlaždiciam). Všetky také riadky sa odoberú naraz (jedno Vrátiť), riadky iba
so slovom ostanú a vymenuje ich veta „V pôvodných položkách je aj: … – upravíte ich v zozname Pôvodné položky.“; miestnosť
v príkaze zužuje aj istú zhodu. VZOR 01 „odober parapety“ → „Demontáž parapetných dosiek“ (k19 brala „Úpravu okenných
špaliet a parapetov“). Bez istej zhody je zhoda slovom pri existujúcej dlaždici **vždy čip**, aj pri jednom riadku: VZOR
14 „odober umývačku“ → „V konfigurátore nie je: Umývačka riadu. „umývačku“ spomína iba táto pôvodná položka – ak ju
chcete odobrať, ťuknite na ňu:“ + čip „Vstavaná umývačka riadu 45 – Electrolux…“ (riadok nemá položku cenníka
dlaždice); vec bez dlaždice ostáva k19 (riadok, ktorý ju menuje, sa odoberie hneď).

**Vety skriptov (C2, A3, C10, C5):**

- kroky po slovensky v páde: „Zvoliť 19 prác v Stavbe – práca“, „Rýchly štart „…“ v konfigurátore Režijné náklady“,
  „Pridať zostavu „Z“ do konfigurátora Okná“, „Pridať 2 položky do Stavby – práca“; **veci** (zdroj kusy po
  miestnostiach) ako „vecí“ – `vetaKroku(krok, nazov, jeVec)`: v zákazke `jeVecVZakazke` (dialóg „Uložiť zákazku ako
  skript“, výsledok spustenia „Zvolené 2 práce a 8 vecí v konfigurátore Zdravotechnika, +2 655,29 €“), v Správe veci
  aktívnych definícií (`veciKonfiguratorovDb` – editor skriptu, Zvyklosti, História zmien; zoznam kroku „Práce a veci (5)“,
  „Veci (3)“ – fáza C). „Prirážka X: …“ a „Texty X: …“ ostali (tvar štítku);
- skript v zákazke bez miestností: „Práce sú zatiaľ bez miestností – po doplnení miestností ich v konfigurátore
  priraďte.“ (`VETA_BEZ_MIESTNOSTI`) – v konfigurátore potom pás „… nemajú miestnosti · Priradiť miestnosti“ (B1)
  a hneď pod ním pre práce na kusy s návrhom, ktoré dostali 0 ks, „Parapety, Špalety a parapety okien a Interiérové
  dvere majú 0 ks. · Doplniť podľa návrhu“ (fáza C); nič sa nedopĺňa samo;
- zdroj prepojenia zvolený bez miestností: „Nepridané: Podlaha – plávajúca podlaha v Stavbe – práca zatiaľ nemá
  miestnosti.“ (C10); zdroj bez dlaždice ostáva veta definície k16;
- vypnuté skripty: admin „Skripty firmy sú vypnuté (N) – zapnete ich v Správe.“, rozpočtár „… zapne ich administrátor
  v Správe.“ (C5, aj Správa a Účet).

**Uzamknutá verzia (B4):** kým je výsledkom „… túto zmenu nespravím …“ (odoslaná, staršia verzia, Čitateľ „Zákazku
nemením – …“), poznámka pod poľom sa skryje – jedna veta; písanie nového príkazu výsledok zahodí. **Fáza C:** po
„Vytvoriť novú verziu“ (pás v Skladaní a vo Výmerách, Ponuka) sa režim úprav zmení a veta starého režimu sa zahodí –
panel je ako v rozpracovanej verzii a ten istý príkaz sa vykoná.

**Nevie (zámerne):** výber miestností zo skriptu sa vo voľbách neuchováva – skript bez miestností farebnú stenu
(„prvá obývačka“) nevloží a dlažba dostane predvolené mokré miestnosti, nie kuchyňu („skript ako recept“ – na
rozhodnutie zadávateľa); rozpočtár skript, ktorý uložil, upraviť ani zmazať nemôže (B7 – otázka pre zadávateľa).

## 20. Kolo k21 – šípka pri zmene voľby, práca, ktorá ostala, Čitateľ, „položky“, príklady a ručná miestnosť

Nálezy tretieho prechodu očami (docs/KOLO-K21.md §4 B11, B13, C2, C3, C5, C6, C11, C12; odchýlky „§3 Odchýlky pri
stavbe – B3“ a §5 „Fáza C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení**.

**Šípka pri zmene voľby (C3):** „zmeň obklad na mozaiku“ → „Kúpeľňa: Obklad 60 × 120 → Mozaika 30 × 30.“ (nie „z Obklad
60 × 120 do Mozaika 30 × 30“) – `vetaPresunu(z, na)` v `lib/konfigurator/dynamicky/pohlad.ts` s nezlomiteľnou medzerou pred
šípkou (na mobile šípka nezačne riadok); tú istú vetu má oznam obrazovky (Kam pôjde, Na ktoré plochy, Naraz).

**Práca, ktorá ostala (B13):** po zmene karty z plôch práce iného konfigurátora agent povie riadok práce zdroja, ktorý
ostáva: „V Stavbe – práca ostáva „Montáž obkladu 120 × 60 cm, po strop – Kúpeľňa“ – ak sa má zmeniť aj práca, zmeňte ju
tam.“ Súvislosť (obklad má montáž) sa po zmene na mozaiku nevypne – spúšťa ju aj tvar voľby: hlavný riadok výskytu
z plôch práce (`Vyskyt.plochy`) spustí pravidlo, ktorého požiadavku spĺňa riadok práce zdroja (`lib/ai/suvislosti.ts`);
slovo ostáva druhou cestou. Nesúlad formátu (120 × 60 vs. 30 × 30) sa **nehlási** – formát je iba text v názvoch.

**Čitateľ (C5, C6):** obrazovka pozná Čitateľa zo shellu (`ZakazkaShellu.lenCitanie`), agent mapuje odoslanú verziu
u Čitateľa na „len na čítanie“ (`rezimAgenta(rezim, rola)` v `components/agent/pohlad.ts`) – vety bez nemožného činu:
Výmery „Táto verzia je odoslaná. Máte prístup iba na čítanie – výmery nemôžete meniť.“ (krok 1 „… – výber konfigurátorov
nemôžete meniť.“), Skladanie „Táto verzia je odoslaná. Máte prístup iba na čítanie.“ (`TEXTY.zamknuteCitanie`), panel „Máte prístup len na čítanie – agent vám otvorí
obrazovku …“. Čitateľ skripty v paneli nevidí; keď napíše názov alebo frázu skriptu, server action `jeSkriptFirmy(text)`
(`lib/agent/akcie.ts` – vráti iba áno / nie, volá sa iba pri príkaze, ktorý nič bez AI nerozpoznalo) dá vetu „Skript mení
zákazku – máte prístup len na čítanie.“ (`VETA_SKRIPTU_BEZ_PRAVA`) namiesto „Toto zatiaľ neviem.“. Rozpočtár a admin
majú vety ako doteraz.

**„Položky“ pri materiáli a výrobkoch (C12):** `druhDlazdice(definicia, dl)` v `lib/agent/texty.ts` – vec = zdroj kusy po
miestnostiach; **položka** = dlaždica konfigurátora so skupinou materiálu k práci (`zPrace` – 02) alebo s údajmi výrobku
v riadku (`udajeDoRiadku` – 05, 06 – 16, 18); inak práca (01, 03, 04, 17). Krok skriptu `vetaKroku(krok, nazov, jeVec,
jePolozka)`: „Zvoliť 3 položky v Stavbe – materiál“, výsledok „Zvolené 2 položky …“, zoznam kroku „Položky (3)“. Správa
podá položky aktívnych definícií (`polozkyKonfiguratorovDb`, `vetaKrokuSpravy(…, veci, polozky)`) – editor skriptu,
Zvyklosti a od fázy C aj **História zmien** (stránka podá `polozky:<kód>` rovnako ako `veci:<kód>`; server action
`veciKonfiguratorov` vracia veci aj položky). Panel Agent, Správa → Agent a História tak hovoria rovnako.

**Príklady iba s miestnosťou, kde pôjdu (C2):** karta z plôch práce nesie v `dlazdicePrikazu` miestnosti s voľnou plochou
zdroja (`KartaPrikazu.volne` – to isté ako `pridajPlochyPrace`); príklad berie prvú takú miestnosť („pridaj Dlažba 60 × 60
do miestnosti Kuchyňa“, nie Obývačka), bez nej sa vynechá. „zapni <konfigurátor>“, ktoré v Skladaní sedí na vlastnú
dlaždicu (05 „zapni podlahy“ by sa pýtal na miestnosti), nahradí zapnutie iného konfigurátora. Každý príklad v 05, 09, 10
a 17 po ťuknutí niečo urobí (E2E `k21-b3`; AI príklad „pridaj položku Doprava“ ide v E2E na mock).

**Ručná miestnosť v štarte (B11):** miestnosť bez značky, ktorej názov nesedí na žiadnu šablónu firmy, nemá druh – štart
ju nedostane, ak vyberá podľa druhu (`soZnackou` vo výskyte, predvolené miestnosti dlaždice, návrh kusov so značkou).
Karta, oznam aj panel Agent povedia tými istými slovami (`vetaBezDruhu`, časť `bezDruhu` v `nepridaneZoStartu`):
„Pracovňa nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím“; druh sa miestnosti nedáva (otázka pre
zadávateľa). Chodba a Komora (šablóny bez značiek) druh majú a nehlásia sa; štart, ktorý Pracovni niečo dal, nič nehlási;
výber „prvá so značkou“ sa nepočíta. Príkaz agenta s návrhom kusov („pridaj klimatizáciu do každej izby“) vetu nemá
(kontext príkazu šablóny miestností nemá). **Fáza C:** keď admin potom pridá šablónu „Pracovňa“ so značkou izba (kód
z názvu), nová zákazka ju štartom „Do každej izby“ dostane bez vety; staršia zákazka s ručnou Pracovňou dostane vetu k18
„Do miestnosti Pracovňa sa nepridá – nie je označená ako pracovňa“ (miestnosť sa volá ako šablóna, značku nemá) – obe
vety sú pravda podľa toho, čo štart urobí.

**AI a kredit (C11):** „Tento mesiac agent spravil 6 úloh bez AI (skripty a pravidlá) a žiadny voľný príkaz s AI.“
(`textStatistiky`) a „AI tento mesiac stála 0,27 USD – platí sa pri sprievodcovi novej zákazky, textoch ponuky, návrhoch
cien a voľných príkazoch agenta.“ (`ZA_CO_AI`); rozpis nákladu podľa účelu nie je.

## 21. Kolo k22 – „pridaj“ pridáva, skript v inej zákazke, skript zo zvyklosti, vypni otvorený, slovosled, kam vec išla

Nálezy štvrtého prechodu očami (docs/KOLO-K22.md §4 A1, A3, A5, B2, B5, C3, C4, k21 B11; odchýlky „§3 Odchýlky pri
stavbe – B1“, „– B4“ a §5 „Fáza C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení**.

**„pridaj“ vždy pridáva, „nastav / zmeň na“ prepisuje (A3, R4):** „pridaj 2 hodiny murárske práce“ pri zapnutej dlaždici
s jedným výskytom pripočíta („Murárske práce: 4 → 6 hod.“), vypnutú zapne s týmto číslom; prepisuje iba „nastav / zmeň
… na N“ (`zmenZPrikazu` – „8 → 4 hod.“). Dlaždica vo viacerých výskytoch číslo nemení („… je v zákazke viackrát – číslo
zmeníte v konfigurátore.“). Nejasná práca („pridaj 2 hodiny kontroly“) dá čipy prác, ktoré nesú počet a číslo s jednotkou
z príkazu (`nejasne[].pred` / `za`, `AkciaVolby.text`) – ťuk na „Murárske práce“ = „pridaj 2 hodiny Murárske práce“ →
„6 → 8 hod.“ (aj pri 390). Príklady pod poľom hodiny ani km neponúkajú; „pridaj <práca>“ z príkladu prácu zapne
(fáza C – overené v 18 Réžia).

**Skript v inej zákazke (A1, R3):** krok `rychlyStart` s vloženými výskytmi nesie voliteľné pole `start.miesta`
(`MiestaKusov` v `lib/agent/kroky.ts`, paralelné s výskytmi, JSONB bez migrácie) – pri veci, ktorej rozmiestnenie
nepovie výber značkami ani návrh: názov, značky a kusy každej miestnosti pôvodnej zákazky a kusy „Inde“ (`miestaKusov`
v `lib/agent/zo-zakazky.ts`). Pri spustení (`rozmiestnenieZMiest` v `lib/agent/spustenie.ts`): miestnosť s rovnakým
názvom → s rovnakými značkami (druh šablóny – Spálňa → Izba pre hostí so značkami spálne) → miestnosť z návrhu dlaždice,
kam ešte nejde kus tej veci; čo nemá kam, sa nepridá a veta to povie („Detská izba v tejto zákazke nie je – vynechané:
Radiátor 1 ks.“, `vetyKusovZoSkriptu`). Nič potichu do prvej miestnosti. Skript spred k22 (bez `miesta`): jediný výskyt
veci s návrhom dostane kusy podľa návrhu („Radiátor: v skripte 6, tu 3 miestnosti s oknom – dal som 3.“), inak kusy
ostanú na predvolenom mieste a veta to povie. Uloženie povie „Kusy 1 veci po miestnostiach dá skript v inej zákazke do
miestností s rovnakým názvom alebo druhom – čo tam nebude, vynechá a povie to.“. Pole `miesta` ide (aj samé null) vždy,
keď štart má vec s počtom na predvolenom mieste – aj zo „Uložiť ako skript“ z návrhu AI. **Návrat na vydanie spred k22
pole nepozná** (`strictObject`) – postup v `docs/NASADENIE.md` (Kolo k22).

**Skript zo zvyklosti a dlaždice (A5, R5):** skript s pôvodom `zvyklost` v konfigurátore s dlaždicami nepridá pôvodnú
položku, ktorú rieši niektorá dlaždica (položka cenníka v hlavnom riadku, súčastiach alebo cenových voľbách –
`katalogyDlazdic(def, { vsetkySucasti })`): „Montáž a demontáž okna je v dlaždici Montáž a demontáž – pridajte ju tam.“,
pri zapnutej „… – tá už je v zákazke.“ (`vetyVDlazdici`). Skript zo zákazky nesie svoje pôvodné položky verne. Obrazovka
Zvyklostí hovorí to isté z druhej strany – `VETA_ZDROJA_ZVYKLOSTI`: „Skripty a „zvyčajne aj“ sa učia iba z položiek
pridaných mimo dlaždíc – zo starších zákaziek a zákaziek zo vzoru. Práca zložená dlaždicami sa nepočíta.“. Pôvod skriptu
podá aj Nová zákazka so skriptom.

**Vypni otvorený konfigurátor (B2):** „vypni kamenárstvo“ v otvorenom Kamenárstve ho vypne („Vypnuté: Kamenárstvo.“
s Vrátiť), keď v rozpočte nie je dlaždica s tým istým slovom (pravidlo k17 „vypni klimatizácie“ ostáva); aj keď
v ňom niečo je – **fáza C:** veta potom povie, čo s položkami je, tými istými slovami ako oznam kroku 1: „V konfigurátore
Kamenárstvo ostávajú uložené 3 položky – do ponuky nepôjdu, kým ho nezapnete.“ (`zmenaKonfiguratorov` – `ModulPrikazu.polozky`).
Vrátiť ho zapne aj s položkami. „odober kamenárstvo“ bez dlaždice v rozpočte = „V konfigurátore nie je: Pracovná doska
ani Kamenné parapety.“; otázku bez volieb panel neukáže nikde – namiesto nej veta, čo napísať (`vetaBezVolieb`).

**Slovosled a miestnosť pri dlaždici bez miestností (C4):** miestnosť na začiatku vety („v detskej izbe zmeň laminát na
vinyl“, „do kuchyne pridaj …“, „zo spálne odober …“) agent presunie za vec (`presunMiestnosti`) a rozpozná bez AI.
Dlaždica, ktorá sa neráta po miestnostiach (kusy, ručné množstvo, rozmer – `DlazdicaPrikazu.bezMiest`), sa pridá bez
miestnosti s vetou „Po miestnostiach sa neráta: Stavebné púzdro pre posuvné dvere – pridal som 1 ks.“
(`vetaNeratanaPoMiestnostiach`). Voľby vo vetách iba s malým prvým písmenom bežného slova (`malymVolba` – „Aktive
Standard“, „Electrolux EW7W368SI“ ostávajú, C3).

**Ručná miestnosť pri príkaze (k21 B11):** „pridaj klimatizáciu do každej izby“ (návrh kusov so značkou) a „Naraz:“
s výberom podľa značky povedia „Šatník nemá druh miestnosti – vynechal som ju, pridajte ju ťuknutím.“ – ten istý tvar
ako štart („… – štart ju vynecháva, pridajte ju ťuknutím“) a 01 Kompletná („… – v počte Interiérové dvere (6) sa
neráta“). Iba pri druhu, aký ručná miestnosť môže mať – **jeden zdroj so štartom** `druhyRucnejMiestnosti` a
`rucneBezDruhu` z `lib/konfigurator/dynamicky/nepridane.ts` (fáza C zjednotila zdvojené pravidlo v `lib/agent/bez-druhu.ts`);
pri „do kúpeľne“, menovanej miestnosti ani „do všetkých miestností“ veta nie je.

**Kam vec išla – agent aj klik (B5, fáza C):** klik na dlaždicu veci, pás a odporúčanie povedia miestnosť a čo
rovnakého druhu tam už je (`kamPridane`, `vetaKam`, `dovetokKam` v `lib/konfigurator/dynamicky/kam.ts`). Agent tými istými
slovami (`vetaKamAgenta`): „pridaj kazetovú klimatizáciu“ → „Pridané: Kazetová klimatizácia – Obývačka · 3,5 kW.“
+ „Obývačka už má klimatizáciu.“; vec zapnutá ako klik (obrazovka bez úpravy kusov) + „Do miestnosti Obývačka – Obývačka
už má klimatizáciu.“. Miesto, kam vec ide, sa nemení.

**Verzia s novšou (fáza C, B3 A2):** v odoslanej verzii, keď zákazka má novšiu (`ZakazkaShellu.novsia`), panel píše
„Verzia je odoslaná – agent ju nemení. Zmeny sa robia v najnovšej verzii.“ a výsledok „… túto zmenu nespravím. Zmeny sa
robia v najnovšej verzii.“ (`vetaBezPrava`, `vetaZakazane` s `novsia` – ako pás `TEXTY.zamknuteNovsia`); bez novšej ako
doteraz („Pre zmeny vytvorte novú verziu.“). Čitateľ dostane „Máte prístup len na čítanie …“ v odoslanej aj v staršej
neodoslanej verzii (`rezimAgenta`). Po „Otvoriť verziu 2“ sa veta starého režimu zahodí.

**AI a kredit (k21 C11, fáza C):** veta nákladu s rozpisom podľa účelu („AI tento mesiac stála 0,1883 USD: sprievodca
novej zákazky 0,1235 USD, …, voľné príkazy agenta 0,0217 USD a návrhy cien 0,0081 USD.“ – `rozpisNakladu`, `nazovUcelu`
v `lib/ai/naklad.ts`). Nadpis ráta úlohy agenta (`agent_uloha`), rozpis volania AI (`ai_spotreba`); keď rozpis má voľné
príkazy agenta a úloha s AI zapísaná nie je (napr. zrušený príkaz), nadpis netvrdí „nič nerobil“ ani „žiadny voľný
príkaz“, ale to, čo ráta: „Tento mesiac agent nespravil žiadnu úlohu bez AI (skripty a pravidlá).“ / „… spravil 3 úlohy
bez AI (skripty a pravidlá).“ (`textStatistiky(s, rozpis)`).

## 22. Kolo k23 – vec tam, kde vznikla, jeden beh naraz, focus pri 390, bod cien v paneli

Nálezy piateho prechodu očami (docs/KOLO-K23.md §4 a-B3, a-B4, a-B5, a-B8, a-C2, a-C4, b-A3, b-B2; rozhodnutia R6, R7;
odchýlky „§3 Odchýlky pri stavbe – B2“ a §5 „Fáza C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení**.

**Súvislosť a zvyklosť pridajú vec tam, kde vznikla (R6):**

- **„Pridať prácu“** (a-B3) zapne dlaždicu do miestností výskytov, ktoré súvislosť spustili – zjednotenie miestností
  všetkých spúšťačov pravidla (`miestaRiadkov`, `zapniDoMiestnosti` v `lib/agent/do-miestnosti.ts`). Veta ich menuje:
  „Pridaná práca: Nivelizácia – Kúpeľňa, WC.“, všetky miestnosti „– celý byt.“, odvodené množstvo „– ráta sa
  z miestností, kde je obklad stien.“, dlaždica bez miestností „– ráta sa za celý byt, nie po miestnostiach.“ (bez kroku
  v zátvorke). Vec dostane toľko kusov ako spúšťač (rám ku každému zrkadlu); spúšťač bez miestnosti (pôvodná položka,
  vlastné množstvo) = ako klik.
- **„Pridať položku“** (a-B8) v Skladaní konfigurátora s dlaždicami otvorí formulár vlastnej práce / položky v kroku
  spúšťača s predvyplneným názvom (žiadosť `{ druh: 'vlastna', krok, nazov }` v `lib/konfigurator/skoky.ts`,
  `vlastnaPolozkaSuvislosti`); pod súvislosťou „Vlastná práca v kroku Obklady: Hydroizolácia sprchového kúta“. Rozpočet
  sa zmení až „Pridať do kroku“ (oznam „Pridaná práca: … · Vrátiť“); riadok s cenou sa ráta. Konfigurátor bez formulára:
  veta, kam vec patrí. V Tabuľke a v klasickom konfigurátore doterajšie „Pridať položku“.
- **„Zvyčajne aj → Pridať“** (b-A3): položku, ktorú rieši dlaždica, zapne do miestnosti výskytu A cez panel („Pridané:
  Kovový rám zrkadla – Kúpeľňa, WC.“ s Vrátiť); dlaždica zapnutá alebo Tabuľka – „„RÁM PRE ZRKADLO“ je v dlaždici
  Kovový rám zrkadla – pridajte ju tam.“ + Otvoriť; bez dlaždice pôvodná položka, obrazovka ostane v Skladaní. Ponuka sa
  neukáže, keď vec v zákazke je (aj zapnutou dlaždicou). Riadok má úvodzovky ako Správa → Zvyklosti (fáza C):
  K „Zrkadlo“ zvyčajne pridávate „RÁM PRE ZRKADLO“ (v 5 zo 6 ponúk). Množstvo pri dlaždici = kusy spúšťača (pravidlo
  „vždy 1 ks“ platí pre pôvodnú položku).
- **„Otvoriť <konfigurátor>“** (a-C4) pri súvislosti, ktorá menuje iný konfigurátor zákazky, skočí na krok, kde
  požiadavku rieši dlaždica (`odkazySuvislosti`, `krokPoziadaviek`); veta „Osadenie patrí do konfigurátora „Stavba –
  práca“.“ bez „doplňte položku“. Všetky odkazy do iného konfigurátora majú jeden tvar (`otvorit` – „Otvoriť Stavbu –
  práca“, inak „Otvoriť konfigurátor Okná“) a skok na krok (fáza C dorovnala pás plôch `PasPlochInde`). Na telefóne
  odkaz panel zavrie.
- **„zmeň … na …“** (a-B4) nevezme za cieľ dlaždicu bez parametra s voľbami (vlastná položka „Bidet závesný s batériou“),
  keď voľbu má iná zapnutá dlaždica; viac takých = čipy „Čo presne mám zmeniť?“.

**Jeden beh naraz, pole po príkaze (a-B5):** stráž behu mimo Reactu (`strazBehu` v `lib/agent/beh.ts`) – druhý ťuk,
Enter, čip ani čip skriptu príkaz nezopakujú; Spustiť je počas behu `aria-disabled` (focus ostane). Pole sa vyprázdni,
keď príkaz zmenil zákazku (príkaz ostane nad vetou výsledku „„pridaj zásuvku do wc““); otázka čipmi, „Nič sa nezmenilo“
a návrh AI text nechajú. Prázdne pole + Spustiť výsledok nemaže.

**Focus pri 390 (a-C2):** pod 768 px dostane focus nadpis panela „Agent“ (`tabIndex -1`) – klávesnica telefónu
nezakryje Kontrolu súvislostí; pole sa otvorí ťuknutím, Tab / Shift+Tab ostávajú v dialógu.

**Bod cien v paneli (R7, b-B2, fáza C):** na obrazovke Ponuka má panel Agent časť „Ceny v zákazke“ s tým istým bodom
ako Kontrola pred odoslaním („1 položka má v cenníku inú cenu (+29,48 €). · Načítať všetky“ – `nalezCien(nacitanieCien(…))`)
a počet 1 na tlačidle Agent. Čin je ten istý (`nacitanieCien` – jedna dávka pre všetky konfigurátory); veta s Vrátiť je vo
výsledku panela (`HodnotaAgenta.vykonajZmenu`: „Nové ceny: Zrkadlo 102,52 → 132,00 € (+29,48 €).“). Bod je v paneli raz,
iba v rozpracovanej verzii s úpravami (Čitateľ ani odoslaná verzia ho nemajú). V Skladaní bod nie je – dnešné ceny
načítava iba obrazovka Ponuka (v konfigurátore ⋯ → Načítať aktuálne ceny z cenníka). Bod pozná iba riadky z dlaždíc
(snímka cien konfigurátora); pôvodné položky (zákazky zo vzoru a staršie) bod nemajú.

## 23. Kolo k24 – voľná zhoda podľa dĺžky, súčasť dlaždice, „Pridať to isté“, skripty a Zvyklosti bez položiek dlaždíc

Nálezy šiesteho prechodu očami (docs/KOLO-K24.md §4 a-A1, a-B3, a-B7, b-A5, b-B3; rozhodnutia R3, R6, R7, R8; odchýlky
„§3 Odchýlky pri stavbe – B2, B4“ a §5 „Fáza C“). Rozhoduje tvar definície, nikde kód modulu; **AI sa nemení**.

**Voľná zhoda iba pri podobnej dĺžke (a-B7):** `zhodaVolnejsia` (`lib/agent/sucasti.ts`, vyvážaná) berie slovo za zhodu,
iba keď sa dĺžkou líši od názvu najviac o 2 znaky – „zmeň penetráciu na hĺbkovú“ už nenájde „PUR pena“. Jedno pravidlo
rozdielu dĺžky (nie zákaz krátkych názvov – „izby – izba“, „celého – celý“ ostávajú).

**Veta o súčasti s Otvoriť (a-B7):** keď vec sedí iba na súčasť dlaždice (nie na dlaždicu), panel povie, kde ju zmeniť:
„Penetrácia je v dlaždici Materiál na stierkovanie – zmeníte ju tam.“ s odkazom „Otvoriť“ na krok (`sucastiDlazdic`,
`vetaSucasti`, `KontextPrikazu.sucasti`, rozpoznanie `zmenit.sucast`). Viac dlaždíc – iba zapnuté (inak všetky), najviac
tri mená („… a 3 ďalších“); mená dlaždíc sa neskloňujú.

**„Pridať to isté“ – dve kúpeľne (a-A1, R3):** pravidlo „vec ide do prvej miestnosti kritéria“ ostáva. Štart, ktorý dal
veci do prvej miestnosti druhu (Kúpeľňa, WC), a zákazka má ďalšie miestnosti toho istého druhu (rovnaká sada značiek –
Kúpeľňa 2, WC 2), povie na karte, v ozname aj v paneli Agent „Kúpeľňa 2 a WC 2 nedostali nič – štart dáva veci iba do prvej
miestnosti rovnakého druhu.“ (`vetaRovnakehoDruhu` v `lib/konfigurator/dynamicky/druh.ts`, časť `rovnakyDruh`
v `nepridaneZoStartu`). Čin **„Pridať to isté aj do miestností Kúpeľňa 2 a WC 2“** (`chybajuceVDruhu` + `pridajToIste` –
tie isté výskyty a kusy, jedna zmena s Vrátiť; tam, kde vec už je, nedá nič) má oznam po ťuku na kartu, tichý bod
Kontroly pred odoslaním a **od fázy C aj výsledok štartu frázou v paneli** (`VysledokAgenta.cin`, kým je krok výsledku
posledný, iba pri úpravách; Čitateľ ho nemá). Hlási sa iba vec, ktorú do prvej miestnosti dalo kritérium značky (nie
podľa okna, „ktorákoľvek“, návrh či výber miestností).

**Druh vlastnej miestnosti (a-B3, R6):** miestnosť s vlastným názvom môže vo Výmerách dostať druh („Ako s ňou majú počítať
štarty?“ – čipy druhov zo šablón a „nijako“, nič predoznačené; uloží sa do `miestnost.znacky` ako zmena s Vrátiť). Vety
štartov a agenta o miestnostiach bez druhu sú kratšie a raz povedia, kde ho nastaviť: „Šatník nemá druh – štart ju
vynecháva. Druh nastavíte vo Výmerách“. Ktoré miestnosti by štart s druhom zobral, sa ráta ako v k22
(`druhyRucnejMiestnosti`).

**Skript na serveri a podoba (b-B3, R8 – fáza C):** konfigurátor bez obsahu z dlaždíc (`maObsahZDlazdic` v
`lib/konfigurator/dynamicky/podoba.ts` – jeden zdroj pre obrazovku, strážcu, editor aj skript) berie pri spustení skriptu
najnovšiu aktívnu podobu definície a uloží ju (`definiciaModulu` v `lib/agent/spustenie.ts`); konfigurátor s obsahom
ostáva na pripnutej podobe. Štart, ktorý pribudol v novej podobe, tak skript nájde rovnako ako obrazovka.

**Skripty a Zvyklosti bez položiek dlaždíc (b-A5, R7):** rozbor Zvyklostí vyradí z návrhu skriptu položky, ktoré v novej
zákazke dávajú dlaždice (`katalogyDlazdicDefinicie` v `lib/agent/zvyklosti.ts` – všetky súčasti, bez skrytej dlaždice
a materiálu z prác iného konfigurátora = to, čo skript zo zvyklosti v zákazke preskočí); návrh pod dve položky sa
neukáže. Skript zo zvyklosti spred k24 (aj „Upraviť a prijať“) a čakajúci návrh spred k24 majú v Správe vetu „Tieto
položky dávajú dlaždice – v nových zákazkách ich skript nepridá.“; v zákazke ten istý skript povie „Pôvodné položky,
ktoré riešia dlaždice, som nepridal: … – chýbajúce dlaždice pridajte tam.“ (k22 `vetyVDlazdici`). „Zvyčajne aj“ sa
nemení. Čakajúci návrh spred k24 zmizne až pri prepočte (Správa → Agent → Zvyklosti → „Prepočítať“ alebo ďalšie
odoslanie ponuky – `docs/NASADENIE.md`).

**Koniec prihlásenia (a-A3, R4 – fáza C):** akcie agenta (`sPravom`, `admin`) ani AI pri skončenom prihlásení
nepresmerujú a nevyhodia výnimku – panel povie „Prihlásenie skončilo – prihláste sa znova.“ (aj `HLASKY.neprihlaseny`);
zmeny z príkazu bez AI drží obchod a lišta ponúkne „Prihlásiť sa“ v novej karte.
