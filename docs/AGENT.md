# Agent – agent na každej obrazovke, skripty firmy, zvyklosti (kolo k10)

Záväzný návrh stavby (fáza A, 25. 11. 2026). Zadanie: `…/podklady/k10/ZADANIE-AGENT.md`. Kód v `lib/agent`
(čisté jadro), `lib/data/agent` (databáza), `lib/agent/akcie.ts` (server actions), `components/agent` (panel),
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
| **Pravidlo „zvyčajne aj“** | prijaté „k položke A zvyčajne pridávate B“ – kontrola v Skladaní (Súvislosti) s „Pridať“ | `agent_pravidlo`, `lib/agent/zvycajne.ts` |
| **Obrazovka** | kde je panel otvorený (`zakazky`, `zakazka`, `konfiguratory`, `vymery`, `skladanie`, `ponuka`, `sprava`, `ucet`, `ina`) | `lib/agent/obrazovky.ts` |

## 2. Dátový model (migrácia `0016_agent`)

Iba nové tabuľky – existujúce dáta sa nemenia.

- **`agent_skript`** – `id` uuid · `nazov` (neprázdny, orezaný, ≤ 120, jedinečný bez ohľadu na veľkosť) · `popis`
  (≤ 300) · `frazy text[]` (spúšťacie frázy, ≤ 10, každá ≤ 120) · `kroky jsonb` (pole, `skriptSchema`) ·
  `format smallint = 1` · `aktivny` · `povod` (`rucne` | `zakazka` | `ai` | `zvyklost`) · `vytvorene`, `vytvoril_id`,
  `verzia_riadku`, `zmenene`, `zmenil_id` (trigger `zvys_verziu_riadku`). Zmeny do AuditLogu (entita
  `agent_skript`, ako zostava: založenie / zmazanie `pole = null`, inak jeden záznam na pole).
- **`agent_uloha`** – `id` uuid · `kedy` · `kto_id` · `obrazovka` · `druh` (`skript` | `pravidlo` | `ai`) ·
  `vysledok` (`hotovo` | `navrh` | `prijaty` | `zamietnuty` | `nic` | `chyba`) · `skript_id` (set null) ·
  `zakazka_id` (set null) · `ai_navrh_id` (set null) · `text` (príkaz, ≤ 2000, iba v DB aplikácie) · `kluc`
  (normalizovaný príkaz – `klucPrikazu`) · `obsah jsonb` (napr. `kroky` prijatého AI návrhu, ktoré sa dajú uložiť ako
  skript). Podklad pre „použitý N-krát, naposledy“, štatistiku a opakované príkazy. Nemaže sa so zákazkou.
- **`agent_navrh`** – `id` · `druh` (`skript` | `zvycajne` | `prirazka` | `texty` | `prikaz`) · `odtlacok` (jedinečný)
  · `stav` (`caka` | `prijaty` | `zamietnuty` | `neplatny`) · `modul_kod` · `obsah jsonb` (`obsahNavrhuSchema` podľa
  druhu) · `dokaz jsonb` (`{ pocet, z, zakazky: [{ id, cislo, nazov }] }`) · `vytvorene`, `prepocitane`,
  `rozhodol_id`, `rozhodnute`, `vysledok_id` (vzniknutý skript / pravidlo). Zamietnutý a prijatý ostávajú navždy
  (ten istý odtlačok sa už nevráti); čakajúci, ktorý rozbor prestal nachádzať, dostane `neplatny` (skrytý).
- **`agent_pravidlo`** – `id` · `modul_kod` · `ak_katalog_polozka_id`, `pridat_katalog_polozka_id` (cascade) ·
  `pravidlo jsonb` (pravidlo množstva B – `PravidloMnozstva` zo zostáv) · `pocet`, `z` (dôkaz) · `aktivne` ·
  `navrh_id` · `vytvorene`, `verzia_riadku`, `zmenene`, `zmenil_id`; jedinečné `(ak, pridat)`.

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

**Spustenie** – `spustiSkript(r, skript, k): VysledokSpustenia` (čistá funkcia, server aj prehliadač):

- kroky idú po poradí nad priebežným stavom (každý krok vidí výsledok predošlých); výsledok je **jedna dávka**
  operácií (jedno Vrátiť); `k` = cenníky konfigurátorov, zostavy, definície dynamických konfigurátorov s cenami,
  bežné výmery, `noveId`;
- `konfiguratory`: zapne vypnuté (`modul.uprav { zapnuty }`); krok do vypnutého konfigurátora ho zapne tiež a povie to;
- `zostava` a `polozky`: rozvinutie a dávka cez `rozvinZostavu` / `operacieZostavy` (rovnaké ako panel zostavy):
  položka, ktorá v konfigurátore už je → preskočená („už v zákazke“), archivovaná / mimo cenníka konfigurátora →
  preskočená; výmera, ktorú zákazka nemá → pridá sa bez hodnoty (`vymera.pridaj`, názov z bežných výmer) a naviazané
  položky na ňu počkajú (povie „doplňte výmeru …“); koeficient ≠ 1 bez hodnoty výmery → položka bez množstva;
- `rychlyStart`: dlaždice, ktoré už majú výskyt, ostanú (preskočené); ostatné z definície alebo vložených výskytov
  (`konfigZRychlehoStartu` nad prázdnymi dlaždicami a zlúčenie) → `operacieKonfiguratora` so snímkou cien;
- `prirazka` a `texty`: menia iba to, čo krok hovorí, a povedia starú → novú hodnotu;
- nič sa nemaže ani neprepisuje; výsledok nesie `operacie`, počty (pridané položky podľa konfigurátora, zapnuté,
  zmenené prirážky a texty) a `preskocene` s dôvodom; vetu skladá `textVysledku(v, rozdiel)` – čísla z enginu
  (`rozdielDavky`): „Pridaných 14 položiek v 3 konfigurátoroch, +4 280,00 €.“

**Vznik skriptu:**

- `skriptZoZakazky(r, k)` – zapnuté konfigurátory (s položkami alebo voľbami) · položky cenníka konfigurátora
  (naviazané na výmeru → `vymera` × 1, inak pevné, bez množstva → cenník; generované riadky nie) · voľby dynamického
  konfigurátora ako vložené výskyty bez konkrétnych miestností (miestnosti → výber podľa značiek, všetky → `null`) ·
  prirážky a texty iné než predvolené. Vráti aj vety o tom, čo sa nedostane (ručné položky mimo cenníka).
- `krokyZOperacii(operacie, r)` – prijatý návrh AI → kroky (iba ak sa dá vyjadriť: zapnutie konfigurátorov, položky
  z cenníka, prirážka); inak `null` (tlačidlo „Uložiť ako skript“ sa neukáže).

## 4. Príkaz – poradie vyhodnotenia (`lib/agent/prikaz.ts`)

`rozpoznajPrikaz(text, k): Rozpoznanie` – čistá funkcia (v prehliadači), `k` = obrazovka, je zákazka, skripty
(id, názov, frázy), konfigurátory (kód, názov), rola:

1. **Skript** – zhoda textu s názvom alebo frázou (bez diakritiky a veľkosti, „spusti / použi / skript“ na začiatku sa
   vynechá): presná zhoda, alebo všetky slová frázy sú v texte (slovo = rovnaký začiatok, aspoň 4 znaky, koncovka
   môže byť iná). Príkaz začínajúci slovesom pravidla (zapni, vypni, otvor, nová zákazka, ulož ako skript, choď)
   berie iba presnú zhodu. Viac kandidátov → `vyberSkriptu` (čipy).
2. **Pravidlá bez AI** (v tomto poradí): cieľový príkaz konfigurátora (`rozoberPrikaz` z `lib/ai/prikaz.ts` – iba
   v Skladaní; vykoná ho dnešný server) · „ulož ako skript [názov]“ · „nová zákazka <názov>“ (krátky názov) /
   „nová zákazka <popis>“ (dlhý text → sprievodca s predvyplneným popisom) · „otvor <číslo alebo časť názvu>“ ·
   prechody („ponuka“, „výmery“, „cenník“, „skripty“ …, aj „choď na / otvor …“) · „zapni / pridaj / vypni
   <konfigurátory>“ (viac naraz, „a“ / čiarka, začiatky slov) · miestnosti („obývačka 4x5, kúpeľňa 2 × 2,5,
   výška 2,6“) · v Ponuke texty („text ponuky“, „e-mail klientovi“, „zhrnutie zmien“ – rozpozná pravidlo, text píše
   `/api/ai/generuj`, zhrnutie zmien je bez AI).
3. **AI** – `nic` + obrazovka v zákazke a AI beží: v Skladaní dnešný poradca (`/api/ai/prikaz`), inde v zákazke účel
   `agent` (`/api/ai/agent`); mimo zákazky nič (iba „nová zákazka z popisu“ → sprievodca).
4. **Nič** → „Toto zatiaľ neviem.“ + tri príklady obrazovky (`prikladyObrazovky`); bez AI veta z `HLASKY`.

Výsledok v paneli má vždy značku **bez AI** / **AI** (`ai: boolean`).

## 5. Zvyklosti (`lib/agent/zvyklosti.ts`, `lib/agent/prahy.ts`)

`rozborZvyklosti(ponuky, k): NavrhZvyklosti[]` – deterministicky (bez AI) nad poslednou odoslanou verziou každej
zákazky okrem vzorovej. Prahy (`PRAHY`): konfigurátor aspoň v 3 ponukách; skript = položky aspoň v 60 % ponúk
s konfigurátorom (aspoň 2 položky); zvyčajne aj = A∧B aspoň 3× a aspoň 80 % ponúk s A; prirážka a texty = rovnaká
hodnota aspoň v 3 ponukách a 60 %, iná než predvolená; opakovaný príkaz = ten istý `kluc` prijatý s AI aspoň 2×
s krokmi. Odtlačok = `druh:modul:hash(obsah)` (stabilný pri rovnakom obsahu). Zvyčajne aj nevznikne pre dvojicu
v jednom návrhu skriptu, ani keď ju už pokrýva pravidlo v kóde (`lib/ai/suvislosti.ts`).

**Prepočet** (`prepocitajZvyklostiDb`): po odoslaní verzie (mimo transakcie odoslania, chyba sa iba zaloguje)
a tlačidlom „Prepočítať“ – nové odtlačky pribudnú ako `caka`, čakajúce bez zhody → `neplatny`, prijaté a zamietnuté
sa nemenia. Prijatie: skript → `agent_skript` (povod `zvyklost`); zvyčajne aj → `agent_pravidlo`; prirážka / texty →
predvolená hodnota konfigurátora v Správe (doterajšia dátová vrstva s AuditLogom).

**Zvyčajne aj v Skladaní** (`vyhodnotZvycajne(modul, pravidla, cennik)`): aktívne pravidlo, ktorého A je v module
a B nie → riadok v Súvislostiach „K ‚A‘ zvyčajne pridávate ‚B‘ (v 5 zo 6 ponúk).“ + „Pridať“ (operácie z cenníka ako
krok `polozky`, bez AI, jedno Vrátiť).

## 6. Rozhrania medzi časťami

**Server actions** (`lib/agent/akcie.ts`, `'use server'`, vstupy Zod, odpoveď `Odpoved<…>` z `lib/data/odpovede`):

| Akcia | Kto | Čo |
|---|---|---|
| `stavAgenta(obrazovka)` | prihlásený | skripty pre panel (aktívne; Čitateľ prázdne), konfigurátory, počet čakajúcich návrhov (Admin), právo spúšťať |
| `spustiSkriptAkcia(skriptId, { obrazovka, text })` | Admin, Rozpočtár | nad **uloženým** stavom aktívnej zákazky (klient najprv `cakajNaUlozenie`) → `{ operacie, veta, preskocene, ulohaId }`; klient `obchod.vykonaj` (jedno Vrátiť) |
| `zapisUlohu(vstup)` / `oznacUlohu(id, vysledok, obsah?)` | prihlásený | zápis úlohy pravidla / AI z prehliadača, prijatie / zamietnutie návrhu |
| `navrhSkriptuZoZakazky()` / `ulozSkript(vstup)` | Admin, Rozpočtár | „Uložiť zákazku ako skript“, „Uložiť ako skript – nabudúce bez AI“ |
| `zalozZakazkuSoSkriptom(vstup, skriptId)` | Admin, Rozpočtár | Nová zákazka + skript v jednej transakcii; vráti vetu a inverziu pre „Vrátiť“ |
| `hladajZakazky(text)` | prihlásený | „otvor …“ – iba v aplikácii (číslo, časť názvu) |
| `zoznamSkriptov` · `detailSkriptu` · `upravSkript` · `zmazSkript` · `duplikujSkript` | Admin | Správa → Agent → Skripty (nový skript v Správe = `ulozSkript(vstup, 'rucne')`) |
| `zvyklosti` · `prepocitajZvyklosti` · `prijmiNavrh` · `zamietniNavrh` · `nastavPravidlo` | Admin | Správa → Agent → Zvyklosti |
| `pravidlaZvycajne(modul)` | Admin, Rozpočtár | aktívne pravidlá konfigurátora pre Skladanie |
| `statistikaAgenta()` | Admin | „Tento mesiac: 41 úloh bez AI (skripty a pravidlá), 6 s AI.“ |

**Panel** (`components/agent`): `AgentProvider` v ráme (`app/(rozpocet)/layout.tsx`) – jeden stav panela pre celú
aplikáciu; tlačidlo **Agent** v `NastrojeRamu` na každej obrazovke rámu. Obrazovka sa prihlási
`useAgentObrazovky({ pocet?, prikaz?, casti? })`: `prikaz` = obsluha AI na tejto obrazovke (Skladanie: dnešný poradca),
`casti` sa vykreslia **portálom** do slotu panela (zachovajú kontext obrazovky – napr. `AsistentProvider`). Stavba
panela je všade rovnaká: pole „Čo mám spraviť?“ + Spustiť a výsledok · Skripty (čipy, ≤ 6 + „Všetky skripty“) ·
časti obrazovky · tichý riadok „Skripty a kontroly bežia bez AI. AI sa použije iba pri voľnom príkaze.“

**Menu Správy:** položka „AI“ → **„Agent“** (`/sprava/agent`, záložky Skripty · Zvyklosti · AI a kredit,
`?zalozka=skripty|zvyklosti|ai`); `/sprava/ai` presmeruje na `/sprava/agent?zalozka=ai`.

## 7. Kto čo vlastní (fáza B)

| Územie | Súbory |
|---|---|
| vedúci (základ, zákazka) | `lib/agent/*` (jadro), `lib/data/agent/*`, `lib/agent/akcie.ts`, migrácia, Uložiť zákazku ako skript, Nová zákazka skriptom, zvyčajne aj v Skladaní |
| panel a rám | `components/agent/*`, `components/ram/*`, `components/asistent/*` (premenovanie, napojenie), Ponuka – texty v paneli, `app/(rozpocet)/layout.tsx`, `e2e/k10-agent-panel*.spec.ts` |
| Správa → Agent | `components/sprava/agent/*`, `app/(rozpocet)/sprava/agent/*`, `lib/pohlady/sprava.ts`, `components/nastavenia/NastaveniaAi.tsx`, `e2e/k10-agent-sprava*.spec.ts` |
| AI mimo konfigurátora | `app/api/ai/agent/route.ts`, `lib/ai/agent.ts`, `lib/ai/konfiguracia.ts` (iba nový účel), `lib/ai/mock.ts`, `lib/ai/evaluacie/pripady.ts`, `e2e/k10-agent-ai.spec.ts` |

## 8. Súkromie a kredit

Nový účel `agent` = `BEH.poradca` (low, 8 000 tokenov, 6 krokov); modely ani parametre volania sa nemenia.
Kontext pre model iba cez `lib/ai/kontext.ts` (maskovanie, bez klienta a názvu zákazky). Text príkazu sa ukladá iba
do `agent_uloha` v databáze aplikácie.

## 9. Stav po stavbe a odchýlky

(doplní sa na konci kola)
