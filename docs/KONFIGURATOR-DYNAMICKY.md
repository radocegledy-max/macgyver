# Dynamický konfigurátor – záväzný návrh stavby (kolo k7)

Stav k 14. 11. 2026. Predloha (funkčná špecifikácia): `docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html`
a snímky v tom istom priečinku. Majiteľ ukážku schválil s požiadavkou: „čo sa dá nastavovať v nastaveniach v Správe,
tak by bolo dobré tam dať, aby sa nemuselo duplikovať tie úkony“. Rozhodnutia koordinátora 1 – 6 zo zadania kola sú
záväzné. Tento dokument ich rozpracúva do dát, kódu a balíkov práce. Kde narazia na kód, je to v texte
označené **[Narazí na kód]** spolu s najmenšou úpravou.

Rozhodnutia koordinátora k samotnému návrhu sú zhrnuté v tejto hlave a v §10.

Pri rozpore platí: tento dokument pre dynamický konfigurátor, `docs/VZHLAD-B.md` pre vzhľad a rám,
`docs/KONCEPT-3.md` pre postup. Ukážka je špecifikácia správania, nie kód na skopírovanie.

**Rozhodnutia koordinátora k návrhu (14. 11. 2026, záväzné – text nižšie je s nimi zladený):**
1. Pole Cena je predaj / MJ (ako v ukážke). Nákup sa berie z cenníka, inak ho dopočíta `nakupZPredaja` (§3.6).
2. Nové voľby dostanú pri nasadení ceny z ukážky so štítkom „príklad – overte“ (§8.3).
3. **Modul s definíciou má vždy nové ovládanie, aj keď už má položky zo starého skladania.**
   - Riadky bez `konfigKluc` sú v rozpočte konfigurátora samostatná skupina **„Pôvodné položky (N) · suma“**
     (§6.3, §8.1). Skupina je zbalená, dá sa rozbaliť, každá položka sa dá odobrať a „Odobrať všetky“ je jeden
     krok s Vrátiť.
   - Pôvodné položky sa upravujú v tabuľkovom pohľade a rátajú sa do súčtu.
   - Modul s definíciou nemá „Prepnúť“ ani klasický režim.
   - E2E starého skladania sa presunú na modul bez definície (§8.2).
4. Nová zákazka začína bez miestností. V kroku 2 sú čipy zo šablóny (Správa: predvolené rozmery a príznak
   „v novej zákazke“, predvolene žiadna). **Vzorová zákazka dostane pri nasadení 7 miestností z ukážky**
   (idempotentne, iba ak žiadne nemá; súčty vzoru sa nemenia), §8.3.
5. Zmena definície v Správe: zákazka ostáva na svojej revízii. „Použiť novú podobu“ príde až v ďalšom vydaní.
6. axe bez novej závislosti – skripty z kola k5 (axe-core zo pracovného priečinka), §9.3.
7. Z ukážky sa neprenáša animácia sumy ani druhé hlavné tlačidlo. **Krátke tiché zvýraznenie zmenených riadkov
   a súm ostáva** (pri `prefers-reduced-motion` vypnuté). Pravidlo pribudne do `docs/VZHLAD-B.md` (balík B1, §6.2).
8. Poznámka pre klienta, interná poznámka a výkres sa dajú písať aj ku generovanému riadku (§4.2).

Skratky v texte:
- **definícia** – opis konfigurátora ako dáta (kroky, dlaždice, parametre …);
- **voľby** – to, čo používateľ v zákazke naklikal;
- **výskyt** – jeden riadok dlaždice v zákazke, napr. „Dlažba 60 × 60 v Kúpeľni a WC“;
- **generované riadky** – riadky `polozka`, ktoré vznikli z volieb.

---

## 1. Dnešný stav, ktorého sa to dotýka

### 1.1 Tabuľky a väzby (`lib/db/schema/*`)

- **`verzia_rozpoctu`** – verzia zákazky.
  - Odoslaná verzia je nemenná. Triggery z migrácie 0001 (`rozpocet_strazit_uzamknutie*`) chránia aj `modul`,
    `sekcia`, `polozka`, `vymera` a `miestnost`.
  - `snimka_ponuky` (jsonb) drží iba hlavičku a texty ponuky. **Položky sa do snímky nekopírujú.** PDF vydanej verzie
    sa kreslí z jej živých riadkov (`lib/pohlady/ponuka-verzie.ts`), ktoré drží zámok.
- **`modul`** – 18 riadkov na verziu, identifikuje ho `kod` (napr. `stavba-praca`). Stĺpce `zapnuty`, `prirazka`,
  `poznamky`, `termin`, `platby`.
- **`sekcia`** – sekcia modulu so stabilným `kluc` naprieč verziami.
- **`polozka`**:
  - id je UUID a zároveň id v doméne;
  - `kluc` je stabilný naprieč verziami (`polozka_kluc_v_module_uq`);
  - ďalšie stĺpce: `predmet`, `mj`, `mnozstvo`, `vazba` + `vazba_prerusena` (väzba na kód výmery), `nakup_mj`,
    `rezim` (`inherit|own|fixed|list`), `vlastna_prirazka`, `pevna_cena`, `cennikova_cena`, `rabat`, `zapocitana`,
    `udaje` (jsonb, kľúče `POLIA_UDAJOV` v `lib/konfigurator/udaje.ts`, medzi nimi `miestnost`), `katalog_polozka_id`;
  - predajná cena sa neukladá, počíta ju engine.
- **`vymera`** – pomenovaná premenná zákazky (`kod`, `hodnota` | `vyraz`). Má `miestnost_id`, rozhranie ho nepoužíva.
- **`miestnost`** – patrí verzii (`verzia_id`, `kod` jedinečný vo verzii, `nazov`, `poradie`, `plocha`). Dnes
  ju vyplní iba import z Excelu.
  - **Nenačíta sa do domény:** `nacitajRiadkyVerzii` v `lib/data/jadro/riadky.ts` číta iba moduly, sekcie, položky
    a výmery.
  - Kópia verzie ju kopíruje s novými id (`kopirujRiadkyVerzie` v `lib/data/jadro/zakazky.ts`).
- **Cenník:**
  - `katalog_polozka` – `modul_kod`, `sekcia` ako text, `predvolene_mnozstvo`, `predvolena_vazba`, `aktivna`;
  - `katalog_cena` – história cien: `nakup_mj`, `cennikova_cena`, `rabat`, `zdroj`, `zdroj_popis`.
  - Aktuálnu cenu vyberá `aktualnaCena` a režim `rezimCeny` (`lib/cennik/cena.ts`): cenníková cena znamená `list`,
    inak nákup znamená `inherit`, inak `bezCeny`.
  - Položku zákazky z cenníka robí `polozkaZCennika` (`lib/cennik/polozka.ts`). Cena sa pri pridaní **skopíruje**
    do položky, neskoršia zmena cenníka zákazku nemení.
- **Správa konfigurátora** – tabuľky:
  - `nastavenie_modulu` (PK `modul_kod`, `verzia_riadku`);
  - `sablona_sekcie` – sekcie novej zákazky a delenie cenníka;
  - `sablona_miestnosti` – iba `kod` + `nazov`;
  - `zostava` + `zostava_polozka`;
  - `merna_jednotka`;
  - globálne `nastavenia` (jeden riadok).
- **`audit_log`** – jeden riadok na pole (`entita`, `entita_id`, `pole`, stará a nová hodnota, `davka_id`, `zdroj`,
  `spat_znova`). **`ulozena_davka`** slúži iba na idempotenciu.

### 1.2 Ako vzniká a ukladá sa položka

1. Každá zmena je **operácia** (`lib/operacie/schemy.ts`, `operaciaSchema` – 12 typov `polozka.*`, `sekcia.*`,
   `vymera.*`, `modul.uprav`, `rozpocet.uprav`).
2. `aplikujDavku` (`lib/operacie/aplikuj.ts`) je čistá funkcia nad celým `Rozpocet` (`lib/kalkulacia/typy.ts`) a
   vracia aj `inverzne` operácie.
3. Klient (`lib/store/obchod.ts`) dávku aplikuje optimisticky a inverziu uloží do histórie: najviac 80 krokov,
   rovnaká `znacka` do 900 ms je jeden krok. Vrátiť zmenu (Ctrl Z) pošle inverznú dávku so `spatZnova: 'spat'`.
   **História je iba na klientovi.**
4. Server `ulozDavkuDb` (`lib/data/jadro/ukladanie.ts`) v jednej transakcii:
   - zamkne verziu;
   - overí idempotenciu, zámok verzie a `ocakavaneVerzie` dotknutých entít;
   - kľúče entít sú `polozka:<id>`, `sekcia:<id>`, `vymera:<kod>`, `modul:<kod>`, `rozpocet` (`lib/operacie/entity.ts`);
   - spustí `aplikujDavku` na stav z DB;
   - **porovná celý starý a nový `Rozpocet`** (`entity()` → `zapisZmeny`) a zapíše iba zmenené riadky (polia
     `POLIA_POLOZKY`, `POLIA_MODULU` …) s auditom po poliach.
5. Nové id prideľuje klient (`crypto.randomUUID()`). Nová položka má `kluc = id`. Pri vrátení zmazania sa kľúč
   obnoví z auditu (`klucePredZmazanim`).

### 1.3 Množstvo a výmery

- Množstvo položky je výmera pri aktívnej väzbe (`vazba`, `vazbaPrerusena`), inak vlastné (`lib/kalkulacia/polozka.ts`).
- Výmery sú zadané alebo odvodené výrazom (`lib/kalkulacia/vymery.ts`). Krok 2 (`components/vymery/*`) ich vypĺňa.
- Miestnosti v rozhraní nie sú (Koncept 3 §4.3).

### 1.4 Zostavy

- `lib/zostavy`: `rozvinZostavu` → `operacieZostavy()` vráti jednu dávku (`vymera.*`, `sekcia.pridaj`, `polozka.pridaj`).
- Pravidlá množstva sú `cennik | pevne | vymera × koeficient`.
- Po vložení sa zostava nikde neeviduje. Riadky sú bežné položky.

### 1.5 Režimy ceny a jedna dôležitá vlastnosť enginu

- `inherit`: predaj = nákup × (1 + prirážka modulu).
- `own`: predaj = nákup × (1 + vlastná prirážka).
- `fixed`: predaj = `pevnaCena`.
- `list`: predaj = cenník, nákup = cenník × (1 − rabat).

**Riadok bez nákupu je „bez ceny“ aj v režime `fixed`.** V `vypocet` platí `bezCeny = rozdielMj === null` a rozdiel
vyžaduje nákup aj predaj. Na tom stojí pravidlo prepisu ceny v §3.6.

Ceny MJ majú 4 desatinné miesta, množstvá 3. Riadok sa nezaokrúhľuje. Zaokrúhľuje sa súčet modulu a zákazky
(`Suma { presne, zaokruhlene }`, ROUND_HALF_UP).

Ceny 01 v cenníku sú **nákupné**, pri prirážke 20 % dávajú predajné ceny z ukážky. Príklady:

| Položka | Nákup | Predaj |
|---|---|---|
| Pokládka dlažby 60 x 60cm | 35 | 42,00 |
| Špárovanie dlažby | 3 | 3,60 |
| Murovanie do hrúbky 50 mm | 15 | 18,00 |
| Maľovanie jednofarebne steny … zelená | 3,485 | **4,182** (ukážka zobrazí 4,18) |
| Nivelizácia do hr. 3 mm | 6,493 | **7,7916** (ukážka zobrazí 7,79) |

### 1.6 Čo číta kalkulácia, ponuka, exporty a AI

- **Engine** (`vypocitajZakazku`, `vypocitajModul`) číta iba `Rozpocet` (moduly → sekcie → položky, výmery).
  Kontroly (`lib/kalkulacia/kontroly.ts`) sú `bezCeny`, `bezMnozstva`, `mimoSuctu`, `vazba*`, `prirazka*PodMinimom`
  a `sucetSplatok`. Vždy s `polozkaId`.
- **Klient, PDF a náhľad:** `zostavObsah` (`lib/klient/zostav.ts`) berie `predmet`, `mj`, `vykres`, `poznamka`,
  `udaje` (cez `udajePolozky`, aj `miestnost`) a z enginu množstvo a ceny. Zoskupuje modul → sekcia → riadok.
  `zapocitana = false` klient nevidí.
- **XLSX** (`lib/export/xlsx/zosit.ts`) berie takmer všetky polia vrátane režimu a nákupu.
- **Porovnanie verzií:** `porovnajRozpocty` (`lib/data/porovnanie.ts`) páruje riadky podľa `kluc` (`riadkySKlucmi`).
  História položky naprieč verziami tiež.
- **AI:**
  - Návrhy sú operácie (`lib/ai/nastroje.ts`: `navrhni_polozky`, `navrhni_cenu`, `navrhni_vymery` …), uložené
    v `ai_navrh`. Server pri prijatí vyžaduje presne tie isté operácie.
  - Kontext modulu `kontextModulu` (`lib/ai/kontext.ts`) dáva riadky bez poznámok a dodávateľa. Klient sa do AI
    nedostane (`zakazka_klient` sa nečíta, `maskujPoziadavku`).
  - Súvislosti (`lib/ai/suvislosti.ts`) hľadajú podľa slovných kmeňov `predmet`.
  - Sprievodca (`lib/ai/sprievodca.ts`, `pouziPlanDb`) kopíruje riadky zo vzoru ako `polozka.pridaj`.
  - *Doplnok kola k11:* AI navrhuje aj **voľby** dynamického konfigurátora – nástroj `navrhni_prace`
    (`lib/ai/prace.ts`) skladá nové voľby prechodmi z `akcie.ts` a vydá ich cez `operacieKonfiguratora` (§5.4,
    docs/AGENT.md §10).
- **Skladanie dnes:** `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` → `KonfiguratorModulu` → `Skladanie`:
  záložky sekcií, `TabulkaPoloziek`, zostavy, `VlastnaPolozka`, `HladanieVCenniku`, `SpodnaListaSkladania`
  a `PonukaSkladania`. Vedľajší pohľad je `TabulkaKonfiguratora` (`?pohlad=tabulka`).

### 1.7 Tri zistenia, ktoré návrh najviac ovplyvnili

1. **Ukladanie porovnáva celý `Rozpocet` pred a po dávke.** Čokoľvek pridáme do domény (miestnosti, voľby v module,
   značka generovaného riadku), automaticky dostane optimistické zamykanie, audit, idempotenciu, Vrátiť zmenu aj
   kópiu verzie. Preto voľby bývajú **v riadku `modul`** a miestnosti v existujúcej tabuľke `miestnost`, nie v novom
   systéme bokom.
2. **Fixná cena bez nákupu je pre engine „bez ceny“ a cenník drží nákup, nie predaj.** Cena, ktorú používateľ
   v konfigurátore prepíše, je predajná (ako v ukážke). Prepis si preto musí niesť aj nákup, inak riadok vypadne zo
   súčtov.
3. **Kópia verzie mení id miestností, nie ich kódy, a vydaná ponuka sa kreslí zo živých riadkov zamknutej verzie.**
   Voľby preto odkazujú na miestnosti **kódom** (rovnako ako výmery a moduly). Definícia sa ku zákazke **pripne ako
   nemenná revízia**: zmena v Správe nesmie zmeniť nič, čo už zákazka vygenerovala.

---

## 2. Dátový model

### 2.1 Odporúčanie: definícia ako jeden validovaný dokument (JSONB + zod), v nemenných revíziách

| | JSONB dokument + zod | Normalizované tabuľky (krok, dlaždica, parameter, voľba, súčasť, …) |
|---|---|---|
| Pripnutie ku zákazke | 1 cudzí kľúč na revíziu | kópia ~8 tabuliek na každú revíziu alebo historizácia každého riadku |
| Deterministický generátor | vstup = jeden objekt | skladanie z JOINov |
| Podmienky, šablóny názvov, odpočty | prirodzene stromové | tabuľky s polymorfnými stĺpcami |
| Validácia | zod + `overDefiniciu` (krížové odkazy) v jednej funkcii | rozdelená medzi CHECK, FK a kód |
| Integrita odkazov na cenník | kontrola v `overDefiniciu` na serveri (nie FK) | FK |
| Úprava v Správe | jeden zápis | veľa malých zápisov |

**Odporúčam JSONB.** Rozhodujú pripnutie revízie, čistý generátor a stromové pravidlá. Chýbajúce FK na cenník
nahrádzajú tri veci:
- server pri uložení definície overí, že všetky `katalog` existujú;
- `katalog_polozka` sa nemaže, iba archivuje;
- generátor nečíta cenník živý, ale snímku cien vo voľbách (§2.3).

### 2.2 Nové a zmenené tabuľky (migrácia `0013_dynamicky_konfigurator`)

```sql
-- 1. Revízie definícií konfigurátorov (Správa). Revízia, na ktorú odkazuje modul zákazky, je nemenná.
CREATE TABLE konfigurator_definicia (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modul_kod     text NOT NULL CHECK (modul_kod ~ '^[a-z0-9-]{1,80}$'),
  revizia       integer NOT NULL CHECK (revizia > 0),
  format        smallint NOT NULL DEFAULT 1,
  dokument      jsonb NOT NULL CHECK (jsonb_typeof(dokument) = 'object'),
  vytvorene     timestamptz NOT NULL DEFAULT now(),
  vytvoril_id   text REFERENCES pouzivatel(id) ON DELETE SET NULL,
  verzia_riadku integer NOT NULL DEFAULT 1,
  zmenene       timestamptz NOT NULL DEFAULT now(),
  zmenil_id     text REFERENCES pouzivatel(id) ON DELETE SET NULL,
  CONSTRAINT konfigurator_definicia_revizia_uq UNIQUE (modul_kod, revizia)
);
CREATE TRIGGER zvys_verziu_riadku BEFORE UPDATE ON konfigurator_definicia
  FOR EACH ROW EXECUTE FUNCTION rozpocet_zvys_verziu_riadku();
-- revízia použitá v niektorom module zákazky sa nedá zmeniť ani zmazať
CREATE FUNCTION konfigurator_definicia_strazit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM modul WHERE definicia_id = OLD.id) THEN
    RAISE EXCEPTION 'Revízia % konfigurátora % je použitá v zákazke a nedá sa meniť.', OLD.revizia, OLD.modul_kod;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER strazit_pouzitu BEFORE UPDATE OR DELETE ON konfigurator_definicia
  FOR EACH ROW EXECUTE FUNCTION konfigurator_definicia_strazit();

-- 2. Aktívna revízia konfigurátora pre nové použitie (null = konfigurátor bez definície = dnešná tabuľka)
ALTER TABLE nastavenie_modulu ADD COLUMN definicia_id uuid REFERENCES konfigurator_definicia(id) ON DELETE RESTRICT;

-- 3. Voľby zákazky pri module (pripnutá revízia + voľby); null = modul zatiaľ bez volieb
ALTER TABLE modul
  ADD COLUMN definicia_id uuid REFERENCES konfigurator_definicia(id) ON DELETE RESTRICT,
  ADD COLUMN volby jsonb,
  ADD CONSTRAINT modul_volby CHECK ((definicia_id IS NULL) = (volby IS NULL)
                                    AND (volby IS NULL OR jsonb_typeof(volby) = 'object'));
CREATE INDEX modul_definicia_idx ON modul (definicia_id) WHERE definicia_id IS NOT NULL;

-- 4. Označenie generovaného riadku: kľúč výskytu a časti (`<vyskyt>:hl`, `<vyskyt>:<sucast>`), null = ručná položka
ALTER TABLE polozka ADD COLUMN konfig_kluc text
  CHECK (konfig_kluc IS NULL OR konfig_kluc ~ '^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,60}$');
CREATE UNIQUE INDEX polozka_konfig_kluc_uq ON polozka (modul_id, konfig_kluc) WHERE konfig_kluc IS NOT NULL;

-- 5. Miestnosti zákazky s rozmermi (tabuľka už existuje vrátane triggerov verzie riadku a uzamknutia)
ALTER TABLE miestnost
  ADD COLUMN dlzka  numeric(14,3) CHECK (dlzka  IS NULL OR dlzka  >= 0),
  ADD COLUMN sirka  numeric(14,3) CHECK (sirka  IS NULL OR sirka  >= 0),
  ADD COLUMN vyska  numeric(14,3) CHECK (vyska  IS NULL OR vyska  >= 0),
  ADD COLUMN dvere  integer NOT NULL DEFAULT 0 CHECK (dvere BETWEEN 0 AND 99),
  ADD COLUMN okna   integer NOT NULL DEFAULT 0 CHECK (okna  BETWEEN 0 AND 99),
  ADD COLUMN znacky text[] NOT NULL DEFAULT '{}';

-- 6. Konštanty výpočtu plôch: v Správe (globálne) a snímka vo verzii (kópia verzie ich prenesie)
ALTER TABLE nastavenia ADD COLUMN vypocet_miestnosti jsonb NOT NULL
  DEFAULT '{"plochaDveri":"1.6","plochaOkna":"1.8","sirkaDveri":"0.8","vyskaDveri":"2","vyskaMiestnosti":"2.6"}';
ALTER TABLE verzia_rozpoctu ADD COLUMN vypocet_miestnosti jsonb NOT NULL
  DEFAULT '{"plochaDveri":"1.6","plochaOkna":"1.8","sirkaDveri":"0.8","vyskaDveri":"2","vyskaMiestnosti":"2.6"}';

-- 7. Šablóna miestností: predvolené rozmery, značky a „v novej zákazke“
ALTER TABLE sablona_miestnosti
  ADD COLUMN dlzka numeric(14,3), ADD COLUMN sirka numeric(14,3),
  ADD COLUMN dvere integer NOT NULL DEFAULT 1, ADD COLUMN okna integer NOT NULL DEFAULT 0,
  ADD COLUMN znacky text[] NOT NULL DEFAULT '{}',
  ADD COLUMN v_novej_zakazke boolean NOT NULL DEFAULT false;
```

Poznámky k migrácii:
- Drizzle schéma dostane rovnaké stĺpce: `lib/db/schema/rozpocet.ts`, `sprava.ts`, `nastavenia.ts`, nový
  `konfigurator.ts`. Migrácia sa generuje `db:generate` a ručnú časť (triggery, komentáre) doplní autor ako v 0012.
- **Existujúce dáta sa nemenia:**
  - `modul.definicia_id` a `modul.volby` ostanú null, `polozka.konfig_kluc` null;
  - miestnosti zo vzoru dostanú prázdne rozmery;
  - verzie dostanú predvolené konštanty.
- Nastavenie `vypocet_miestnosti` sa pri **založení** zákazky a verzie skopíruje do `verzia_rozpoctu`
  (`zalozZakazkuSRozpoctom`; kópia verzie ho prenesie, lebo kopíruje riadok). Zmena konštánt v Správe preto
  nezmení už vygenerované riadky.
- Indexy: `modul_definicia_idx` slúži pre trigger nemennosti a pre otázku „používa revíziu niekto?“;
  `polozka_konfig_kluc_uq` drží jedinečnosť výskytu v module.

### 2.3 Doména (rozšírenie `lib/kalkulacia/typy.ts`)

```ts
export type Rozpocet = {
  …                                   // bez zmeny
  miestnosti: Miestnost[]             // nové – miestnosti verzie (krok 2), zoradené podľa poradia
  vypocetMiestnosti: VypocetMiestnosti // nové – snímka konštánt plôch
}
export type Modul = { …; konfig: KonfigModulu | null }       // nové; null = bez volieb (rozhranie podľa §6.1)
export type Polozka = { …; konfigKluc: string | null }       // nové; null = ručná položka

/** Miestnosť verzie. Ako výmera je identifikovaná kódom (DB id sa pri kópii verzie mení, kód nie). */
export type Miestnost = {
  kod: string; nazov: string; poradie: number
  dlzka: Cislo | null; sirka: Cislo | null; vyska: Cislo | null   // m; výška null = vypocetMiestnosti.vyskaMiestnosti
  dvere: number; okna: number                                       // kusy
  znacky: string[]                                                  // „mokra“, „kupelna“, „kuchyna“, „izba“ …
}
export type VypocetMiestnosti = {
  plochaDveri: Cislo; plochaOkna: Cislo; sirkaDveri: Cislo; vyskaDveri: Cislo; vyskaMiestnosti: Cislo
}
```

`KonfigModulu`, teda voľby, sa ukladá do `modul.definicia_id` + `modul.volby`. Typy sú v §3.8.

**[Narazí na kód]** Nové povinné polia `Rozpocet.miestnosti`, `vypocetMiestnosti`, `Modul.konfig`
a `Polozka.konfigKluc` sa dotknú približne 33 súborov s literálmi `Rozpocet` (testy, import, sprievodca)
a `KontrolaSchem` v `lib/operacie/typy.ts`. Najmenšia úprava:
- v zod schémach `.default([])` / `.default(null)`, rovnako ako pri `katalogPolozkaId`, takže uložené AI návrhy
  a plány prejdú;
- predvolené hodnoty v pomocníkoch `novaPolozka` (`lib/operacie/bunka.ts`, `lib/testy/tvorba.ts`) a v
  `prazdnyRozpocet`;
- mechanické doplnenie literálov robí agent základu (§9).

### 2.4 Verzie zákazky, vydaná ponuka, história

- **Kópia verzie** (`kopirujRiadkyVerzie`, `novaVerziaDb`, `zalozZakazkuZoVzoruDb`) kopíruje `modul` so všetkými
  stĺpcami, teda aj `definicia_id` a `volby`. Rovnako kopíruje `polozka` s `kluc` a `konfig_kluc`, `miestnost`
  s `kod` a `verzia_rozpoctu.vypocet_miestnosti`. Voľby odkazujú na miestnosti kódom, takže **kópia nič
  nepremapúva**. Id výskytov a `konfig_kluc` ostanú, preto porovnanie verzií páruje generované riadky správne.
- **Vydaná ponuka:** zamknutá verzia má zamknuté aj `modul.volby` (existujúci trigger na `modul`) aj generované
  riadky. Revízia definície, na ktorú odkazuje, je nemenná (trigger `strazit_pouzitu`). Generátor sa nad zamknutou
  verziou nikdy nespúšťa, lebo `ulozDavkuDb` ju odmietne skôr.
- **História zmien Správy:**
  - každé uloženie definície zapíše `audit_log` s entitou `konfigurator_definicia`, `entita_id` = id revízie,
    `pole` = časť (napr. `dlazdica:dlazba`) a hodnotami tej časti;
  - nová revízia: `pole = null` a nová hodnota `{ revizia, zdrojovaRevizia }`;
  - popisy v `lib/data/sprava/historia.ts` (`nazovEntitySql`) a v `components/sprava/historia/popisy.ts`.
- **Audit volieb zákazky:**
  - `zapisZmeny` zapíše zmenu poľa `konfig` **po dlaždiciach**, nie celý dokument. Entita je `konfig`,
    `entita_id = <modul>/<dlazdica>` a hodnoty sú stav tej dlaždice; vlastné voľby, prepisy a snímka cien majú
    vlastné `pole`. Inak by každý klik zapísal desiatky kB.
  - Generované riadky sa auditujú ako dnes (`polozka`).

---

## 3. Schéma definície

Typy TypeScript sú v `lib/kalkulacia/konfigurator/typy.ts`, lebo ich potrebuje generátor aj `Rozpocet`. Zod schémy
sú v `lib/konfigurator/dynamicky/definicia.ts` (definícia) a v `lib/operacie/schemy.ts` (voľby a miestnosti ako
entity rozpočtu). Ich zhodu s typmi stráži `KontrolaSchem`, rovnako ako dnes. Všetko je čisto deklaratívne,
v dátach nie je žiadna funkcia. Čísla sú desatinné reťazce (`Cislo`).

### 3.1 Koreň, krok, dlaždica

```ts
type Id = string          // /^[a-z][a-zA-Z0-9_-]{0,59}$/ – stabilné id v rámci definície
type Uuid = string        // katalog_polozka.id
type Ikona = IconName     // components/ui/Icon.tsx (NAZVY_IKON); ikony z ukážky pribudnú do Icon

type DefiniciaKonfiguratora = {
  format: 1
  modulKod: string
  texty: { vsetkyMiestnosti: string; vlastneMnozstvo: string; bezMiestnosti: string }  // „celý byt“, …
  kroky: Krok[]
  rychleStarty: RychlyStart[]
}

type Krok = {
  id: Id
  nazov: string                 // „Podlahy“ – pás krokov, rozpočet naživo
  otazka: string                // „Aké podlahy sa budú klásť?“
  sekcia: string                // predvolená sekcia zákazky pre riadky kroku („Montáž podláh“)
  dlazdice: Dlazdica[]
  detaily: { nazov: string; podmienka: PodmienkaStavu; dlazdice: Dlazdica[] } | null   // „Detaily k obkladu“
  odporucania: Odporucanie[]
  vlastnaPraca: boolean         // dlaždica „Vlastná práca“ na konci kroku
}

type Dlazdica = {
  id: Id
  nazov: string
  ikona: Ikona
  mj: string                    // značka z číselníka merných jednotiek
  sekcia: string | null         // null = sekcia kroku
  nazovHlavnej: string          // popis hlavného riadku medzi súčasťami („Osadenie a nastavenie“, predvolene „Práca“)
  mnozstvo: ZdrojMnozstva
  cena: Cena                    // cena hlavného riadku, ak ju neurčí cenový parameter
  parametre: Parameter[]
  sucasti: Sucast[]
  nazovRiadku: Sablona
  opakovanie: { pridatText: string } | null     // „+ Pridať ďalšiu dlažbu“; null = jeden výskyt
  skupinaMiestnosti: Id | null                  // súvislosť: miestnosť najviac v jednej dlaždici skupiny („podlaha“)
  odpocty: Odpocet[]                            // súvislosť: odpočet plôch iných výskytov v tej istej miestnosti
  navrhMnozstva: NavrhMnozstva | null           // čip „podľa okien: 4“
  novyVyskyt: Record<Id, HodnotaParametra>      // predvolené parametre 2. a ďalšieho výskytu (maľba: farebná, 1 stena)
}
```

### 3.2 Zdroj množstva a veličiny miestností (konečná množina)

```ts
type ZdrojMnozstva =
  | { druh: 'kusy'; predvolene: Cislo }                         // počítadlo − n +
  | { druh: 'vypinac' }                                         // 1 (Doprava a odvoz odpadu)
  | { druh: 'rozmer'; dlzka: Cislo }                            // dĺžka × výška; výška predvolene = najčastejšia výška miestností
  | { druh: 'rucne'; predvolene: Cislo }                        // pole (Jolly hrana, ukončovacie lišty)
  | { druh: 'miestnosti'; cleny: ClenPlochy[]; predvoleneMiestnosti: VyberMiestnosti; odhadPriVlastnom: 'stvorec' | null }
  | { druh: 'odvodene'; velicina: 'obvod'; zDlazdice: Id }      // silikón = obvod miestností s obkladom (bez vlastného množstva)

/** Hlavné množstvo výskytu z miestností = súčet členov, ktorých podmienka platí, cez vybrané miestnosti. */
type ClenPlochy = { id: Id; velicina: VelicinaMiestnosti; parameter: Id | null; podmienka: PodmienkaVyskytu | null }

type VelicinaMiestnosti =
  | 'podlaha'        // dĺžka × šírka
  | 'strop'          // = podlaha
  | 'obvod'          // 2 × (dĺžka + šírka)
  | 'steny'          // max(0, obvod × výška − dvere × plochaDveri − okná × plochaOkna)
  | 'obvodBezDveri'  // max(0, obvod − dvere × sirkaDveri)                         (sokel)
  | 'obkladStien'    // max(0, obvod × h − sirkaDveri × min(h, vyskaDveri) × dvere); h = voľba parametra typu výška, null = výška miestnosti
  | 'jednaStena'     // min(steny, d × výška); d = hodnota parametra typu číslo (dĺžka steny)

type VyberMiestnosti =
  | { druh: 'vsetky' } | { druh: 'ziadne' }
  | { druh: 'soZnackou'; znacky: string[] }       // aspoň jedna značka (mokré: ['mokra'])
  | { druh: 'bezZnaciek'; znacky: string[] }      // na laminát: bez ['mokra', 'kuchyna', 'vonkajsia']
  | { druh: 'prvaSoZnackou'; znacka: string }     // iba v rýchlom štarte (obývačka na farebnú stenu)

type NavrhMnozstva = { text: string; velicina: 'okna' | 'dvere' | 'miestnostiSoZnackou'; znacka: string | null }
```

Veličiny jednej miestnosti počíta `lib/kalkulacia/konfigurator/miestnosti.ts` (Decimal). Zaokrúhľujú sa na
**2 desatinné miesta ROUND_HALF_UP po miestnostiach**, ako v ukážke (`r2`). Miestnosť bez dĺžky alebo šírky
prispeje nulou a rozpis ukáže „chýba rozmer“.

### 3.3 Parametre a voľby

```ts
type Parameter =
  | { typ: 'cena'; id: Id; nazov: string; volby: VolbaCeny[]; predvolena: Id | null; podmienka: PodmienkaVyskytu | null
      pravidlo: PravidloRozsahu | null; ukazCenu: boolean; vlastna: VlastnaVolbaDef | null }
  | { typ: 'priplatok'; id: Id; nazov: string; volby: VolbaPriplatku[]; predvolena: Id | null; podmienka: …; vlastna: … }
  | { typ: 'vyska'; id: Id; nazov: string; volby: VolbaVysky[]; predvolena: Id | null; podmienka: …; vlastna: … }
  | { typ: 'info'; id: Id; nazov: string; volby: VolbaInfo[]; predvolena: Id | null; podmienka: … }
  | { typ: 'prepinac'; id: Id; nazov: string; kratko: string; podmienka: … }               // „aj stropy“
  | { typ: 'cislo'; id: Id; nazov: string; jednotka: string; predvolene: Cislo; popis: string; podmienka: … }   // dĺžka steny
  | { typ: 'text'; id: Id; nazov: string; placeholder: string; podmienka: … }              // odtieň
  | { typ: 'farba'; id: Id; nazov: string; predvolena: string; podmienka: … }              // vzorka (#RRGGBB), iba rozhranie

type VolbaZaklad = { id: Id; nazov: string; kratko: string | null; nazovVRiadku: string | null; neutralna: boolean; znacky: string[] }
type VolbaCeny = VolbaZaklad & { katalog: Uuid | null; rozmer: { a: Cislo; b: Cislo } | null }   // rozmer v cm (formáty)
type VolbaPriplatku = VolbaZaklad & { percento: Cislo }          // 0 = neutrálna
type VolbaVysky = VolbaZaklad & { vyska: Cislo | null }          // null = po strop
type VolbaInfo = VolbaZaklad

/** „+ vlastný …“: aký formulár ponúkne a aké značky dostane nová voľba (vlastná farba je farebná). */
type VlastnaVolbaDef = { druh: 'nazovCena' | 'rozmer' | 'percento' | 'vyska'; text: string; znacky: string[] }

/** Cenové pravidlo podľa parametra: pásmo podľa rozmeru voľby → položka cenníka. */
type PravidloRozsahu = {
  podla: 'dlhsiaStrana' | 'kratsiaStrana' | 'plocha'
  pasma: { do: Cislo | null; katalog: Uuid; popis: string }[]   // vzostupne, posledné `do: null` = „nad“
}
```

**Cena hlavného riadku.** Viditeľné parametre typu `cena` sa prechádzajú od posledného k prvému. Vyhrá prvý, ktorého
zvolená voľba má cenu, a to v tomto poradí:
1. prepis v zákazke;
2. `katalog` voľby;
3. pásmo `pravidlo` podľa `rozmer`.

Ak nevyhrá žiadny, použije sa `Dlazdica.cena`. Je to presne `cenaVyskytu` z ukážky, iba bez funkcií v dátach.

**Príplatok.** Viditeľné parametre typu `priplatok` sa násobia: koeficient = Π(1 + p/100). Koeficient
**násobí všetky cenové polia hlavného riadku** (`nakupMj`, `pevnaCena`, `cennikovaCena`). Výsledok sa zaokrúhli na
4 desatinné miesta ROUND_HALF_UP, rovnako ako `cenaZmenenaOPercento` v `lib/cennik/cena.ts`. Súčasti príplatok
nedostávajú, presne ako v ukážke.

### 3.4 Súčasti, podmienky, súvislosti, odporúčania, rýchle štarty

```ts
type Cena =
  | { druh: 'katalog'; katalog: Uuid }
  | { druh: 'podlaParametra'; parameter: Id; volby: Record<Id, Uuid>; pravidlo: PravidloRozsahu | null; inak: Uuid | null }
  | { druh: 'ziadna' }                                          // bez ceny – doplní sa v zákazke

type Sucast = {
  id: Id
  nazov: string                 // „Špárovanie“ (prepínač v editore výskytu)
  nazovRiadku: Sablona
  mj: string | null             // null = MJ dlaždice
  sekcia: string | null
  cena: Cena
  mnozstvo: PravidloSucasti
  zapnuta: boolean              // predvolene zapnutá
  upravitelna: boolean          // množstvo sa dá prepísať (soklové lišty) – „prepočítať“ vráti pravidlo
}

type PravidloSucasti =
  | { druh: 'hlavne' }                                          // rovnaké ako hlavné množstvo
  | { druh: 'cleny'; cleny: Id[] }                              // časť hlavného (maľba: steny | stropy)
  | { druh: 'miestnosti'; velicina: VelicinaMiestnosti }        // sokel = obvod bez dverí vybraných miestností
  | { druh: 'pocetMiestnosti'; koeficient: Cislo }              // prechodové lišty 0,9 × počet miestností
  | { druh: 'pevne'; mnozstvo: Cislo }
// pri vlastnom množstve výskytu: 'cleny' → prvý člen dostane celé množstvo, ostatné 0; 'miestnosti' → ak
// odhadPriVlastnom = 'stvorec', tak round(4 × √q) na celé číslo (obvod štvorca), inak 0; 'pocetMiestnosti' → 1 × koeficient

type PodmienkaVyskytu =
  | { parameter: Id; je: Id[] }             // zvolená voľba je jedna z
  | { parameter: Id; znacka: string }       // zvolená voľba má značku (farebná)
  | { parameter: Id; zapnuty: boolean }     // prepínač
  | { nie: PodmienkaVyskytu } | { vsetky: PodmienkaVyskytu[] } | { niektora: PodmienkaVyskytu[] }

type PodmienkaStavu =                        // nad celými voľbami modulu (detaily, odporúčania)
  | { dlazdica: Id }                         // dlaždica má aspoň jeden výskyt
  | { krok: Id }                             // v kroku je aspoň jedna dlaždica s výskytom
  | { nie: PodmienkaStavu } | { vsetky: PodmienkaStavu[] } | { niektora: PodmienkaStavu[] }

/** Odpočet: od člena `clen` výskytov, pre ktoré platí `ak`, sa v každej ich miestnosti odpočíta hrubá plocha
 *  členov `odcitaj.cleny` výskytov dlaždice `odcitaj.dlazdica` (s podmienkou `odcitaj.ak`) v tej istej miestnosti.
 *  Odpočty v poradí definície, každý najviac do zvyšku (nikdy pod 0). Výskyty s vlastným množstvom sa neodpočítavajú. */
type Odpocet = { ak: PodmienkaVyskytu | null; clen: Id; odcitaj: { dlazdica: Id; ak: PodmienkaVyskytu | null; cleny: Id[] }; popis: string }

type Odporucanie = { podmienka: PodmienkaStavu; text: string; dlazdica: Id }   // „K búraniu sa hodí kontajner“ + odhad ceny

type RychlyStart = { id: Id; nazov: string; ikona: Ikona; vyskyty: VyskytStartu[] }
type VyskytStartu = {
  dlazdica: Id
  miestnosti: VyberMiestnosti | null                        // null = predvolené miestnosti dlaždice
  parametre: Record<Id, HodnotaParametra | { z: 'dlhsiaStranaMiestnosti' }>
  mnozstvo: { druh: 'pevne'; hodnota: Cislo } | { druh: 'navrh' } | null    // kusy: pevne alebo podľa návrhu dlaždice
}

type HodnotaParametra = Id | boolean | Cislo | string      // voľba | prepínač | číslo | text / farba

/** Názov riadku: zoznam častí (editovateľný ako „tokeny“), nie reťazec s vlastným jazykom. */
type Sablona = CastSablony[]
type CastSablony =
  | string
  | { parameter: Id; tvar: 'nazov' | 'male'; predpona: string; vynechatNeutralnu: boolean }  // skrytý parameter = nič
  | { miestnosti: true }               // „ – Kúpeľňa, WC“ | „ – celý byt“ | „ – vlastné množstvo“ | „ – A, B a 3 ďalšie“
  | { rozmer: true }                   // „, 5,20 × 2,60 m“ (zdroj rozmer)
  | { text: string; ak: PodmienkaVyskytu }   // „, 1 stena“
```

Pravidlá pri skladaní názvu:
- čísla formátuje `fcislo` z `lib/kalkulacia/format.ts`, ktorý nepoužíva `Intl` a je rovnaký na serveri aj
  v prehliadači; malé písmená cez `toLowerCase()`, nikdy `toLocale*`;
- skloňovanie „ďalšie / ďalších“ rieši `plural`;
- názov sa začína ako názov položky cenníka („Pokládka dlažby …“, „Stierkovanie …“), lebo súvislosti AI hľadajú
  podľa slovných kmeňov.

### 3.5 Konečná množina pravidiel, ktorá pokrýva celú ukážku

| Z ukážky | V schéme |
|---|---|
| `zdroj: ks / prepinac / rozmer / ruka / plocha / odvodene` | `ZdrojMnozstva` (6 druhov) |
| `plocha(m, …)` omietka, stierkovanie (aj stropy), SDK strop, nivelizácia, podlahy | `ClenPlochy` s `podlaha`, `strop`, `steny` a podmienkou na prepínač |
| `plochaObkladu` (výška obkladu, dvere 0,8 × min(h, 2,0)) | `obkladStien` + parameter `vyska` + konštanty verzie |
| `plochaMalby` (steny / stropy / jedna stena) | tri členy s podmienkami + `jednaStena` + parameter `cislo` |
| `C.kryt` (biela − farebná − obklad, farebný strop) | `Odpocet` ×3 na Maľbe |
| `obvodObkladu` (silikón) | `odvodene` `obvod` `zDlazdice: 'obklad'` |
| `sokelA`, `rucneA` (4 √q), prechodové lišty 0,9 × n | `PravidloSucasti` `miestnosti`/`pocetMiestnosti` + `odhadPriVlastnom` |
| `pravidloDlazby`, `pravidloObkladu` | `PravidloRozsahu` (pásma → položky cenníka) |
| `typ: zaklad / priplatok / vyska / info / prepinac` | `Parameter` (+ `cislo`, `text`, `farba` pre stenu, odtieň, vzorku) |
| `ak: (v, V) => …` | `PodmienkaVyskytu` |
| `podlahova` + presun miestnosti | `skupinaMiestnosti` (akcia „presuň“ v rozhraní) |
| `predKde` (všetky, mokré, kúpeľňa, na laminát) | `VyberMiestnosti` nad značkami miestností |
| `navrh` podľa okien / podľa miestností | `NavrhMnozstva` |
| `novyP` | `novyVyskyt` |
| `kdeDoplnok`, `nazov(v, V)`, `formatN` | `Sablona` (`text` s podmienkou, `nazovVRiadku`) |
| `suc[].c` podľa formátu (špárovanie obkladu) | `Cena.podlaParametra` |
| `odp`, `detaily.ak` | `Odporucanie`, `PodmienkaStavu` |
| `RYCHLY[].skladaj` | `RychlyStart.vyskyty` (+ `prvaSoZnackou`, `z: dlhsiaStranaMiestnosti`, `navrh`) |
| `vlastny: cena / rozmer / pct / vyska`, `vlastnyX` | `VlastnaVolbaDef` (`znacky`) |
| `defVlastna` („Vlastná práca“ so zdrojom ks / ručne / podlaha / steny / strop / obvod) | `VlastnaDlazdica` vo voľbách (§3.8) |
| `jeMokra`, `jeKuchyna` … (regex na názov) | **značky miestností** zo šablóny v Správe – nič napevno |

### 3.6 Prepis ceny v zákazke (pravidlo, ktoré drží engine)

- Do poľa „Cena“ sa píše **predaj / MJ pred príplatkom**, presne ako v ukážke: 50 € → diagonálne 57,50 €.
- Prepis sa ukladá ako `{ predajMj, nakupMj | null }` pod kľúčom z ukážky:
  `<dlazdica>.<parameter>.<volba>`, `<dlazdica>` alebo `<dlazdica>/<sucast>`. Platí pre všetky výskyty s tou voľbou.
- Generovaný riadok potom dostane:
  - `rezim = 'fixed'`;
  - `pevnaCena = predajMj × koeficient`;
  - `nakupMj = (nakupMj prepisu ?? nákup položky cenníka zo snímky) × koeficient`.
- Ak nákup nepozná ani cenník (nová voľba, položka bez ceny), rozhranie pri zadaní predaja dopočíta nákup funkciou
  enginu `nakupZPredaja(predaj, prirazkaModulu)` (nová v `lib/kalkulacia`, 4 desatinné miesta) a **uloží ho do
  prepisu**. Generátor tak nezávisí od neskoršej zmeny prirážky, a predsa riadok nie je „bez ceny“
  (pozri §1.5).
- So zapnutými internými údajmi je vedľa ceny pole „Nákup / MJ“, ktoré `nakupMj` prepíše.

### 3.7 Ukážka: Dlažba, Obklad stien a Maľba v schéme

`‹…›` označuje UUID položky cenníka s týmto názvom (seed ho dohľadá, §8.3). Pole `cena` dlaždíc, ktorým ju určuje
parameter, je `{ druh: 'ziadna' }`. Vynechané polia majú predvolené hodnoty (`null`, `[]`, `false`).

```ts
const naLaminat = { druh: 'bezZnaciek', znacky: ['mokra', 'kuchyna', 'vonkajsia'] }   // pre Plávajúcu podlahu (pre porovnanie)
const jednaStena = { vsetky: [{ parameter: 'farba', znacka: 'farebna' }, { parameter: 'rozsah', je: ['stena'] }] }
const farebna = { parameter: 'farba', znacka: 'farebna' }

const dlazba: Dlazdica = {
  id: 'dlazba', nazov: 'Dlažba', ikona: 'dlazba', mj: 'm²', sekcia: null, nazovHlavnej: 'Pokládka',
  mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }],
              predvoleneMiestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, odhadPriVlastnom: 'stvorec' },
  cena: { druh: 'ziadna' },
  parametre: [
    { typ: 'cena', id: 'format', nazov: 'Formát', predvolena: 'f60x60', ukazCenu: false, podmienka: null,
      volby: [
        { id: 'f30x30', nazov: '30 × 30', rozmer: { a: '30', b: '30' }, katalog: null, … },
        { id: 'f60x60', nazov: '60 × 60', rozmer: { a: '60', b: '60' }, katalog: null, … },
        { id: 'f80x80', nazov: '80 × 80', rozmer: { a: '80', b: '80' }, katalog: null, … },
        { id: 'f120x60', nazov: '120 × 60', rozmer: { a: '120', b: '60' }, katalog: null, … },
        { id: 'f120x120', nazov: '120 × 120', rozmer: { a: '120', b: '120' }, katalog: null, … } ],
      pravidlo: { podla: 'dlhsiaStrana', pasma: [
        { do: '30',  katalog: '‹Pokládka dlažby – formát do 30 cm›',  popis: 'formát do 30 cm' },
        { do: '60',  katalog: '‹Pokládka dlažby 60 x 60cm›',          popis: 'formát do 60 cm' },
        { do: '90',  katalog: '‹Pokládka dlažby – formát do 90 cm›',  popis: 'formát do 90 cm' },
        { do: '120', katalog: '‹Pokládka dlažby – formát do 120 cm›', popis: 'formát do 120 cm' },
        { do: null,  katalog: '‹Pokládka dlažby – formát nad 120 cm›', popis: 'formát nad 120 cm' } ] },
      vlastna: { druh: 'rozmer', text: 'vlastný', znacky: [] } },
    { typ: 'priplatok', id: 'klad', nazov: 'Kladenie', predvolena: 'rovno', podmienka: null,
      volby: [ { id: 'rovno', nazov: 'Rovno', percento: '0', neutralna: true, … },
               { id: 'vazba', nazov: 'Na väzbu', percento: '5', … },
               { id: 'diag', nazov: 'Diagonálne', percento: '15', … } ],
      vlastna: { druh: 'percento', text: 'vlastné', znacky: [] } } ],
  sucasti: [
    { id: 'spar', nazov: 'Špárovanie', mj: null, sekcia: null, zapnuta: true, upravitelna: false,
      nazovRiadku: ['Špárovanie dlažby ', { parameter: 'format', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }, ' cm', { miestnosti: true }],
      cena: { druh: 'katalog', katalog: '‹Špárovanie dlažby s rozmerom 60 x 60 cm›' }, mnozstvo: { druh: 'hlavne' } },
    { id: 'sokel', nazov: 'Sokel z dlažby', mj: 'bm', sekcia: null, zapnuta: false, upravitelna: true,
      nazovRiadku: ['Sokel z dlažby', { miestnosti: true }],
      cena: { druh: 'katalog', katalog: '‹Sokel z dlažby›' }, mnozstvo: { druh: 'miestnosti', velicina: 'obvodBezDveri' } } ],
  nazovRiadku: ['Pokládka dlažby ', { parameter: 'format', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }, ' cm',
                { parameter: 'klad', tvar: 'male', predpona: ', ', vynechatNeutralnu: true }, { miestnosti: true }],
  opakovanie: { pridatText: 'ďalšiu dlažbu' }, skupinaMiestnosti: 'podlaha', odpocty: [], navrhMnozstva: null, novyVyskyt: {},
}

const obklad: Dlazdica = {
  id: 'obklad', nazov: 'Obklad stien', ikona: 'obklad', mj: 'm²', sekcia: null, nazovHlavnej: 'Montáž',
  mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'obkladStien', parameter: 'vyska', podmienka: null }],
              predvoleneMiestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, odhadPriVlastnom: null },
  cena: { druh: 'ziadna' },
  parametre: [
    { typ: 'cena', id: 'format', nazov: 'Formát', predvolena: 'f120x60', ukazCenu: false, podmienka: null,
      volby: [
        { id: 'f30x60', nazov: '30 × 60', rozmer: { a: '30', b: '60' }, katalog: null, … },
        { id: 'f60x60', nazov: '60 × 60', rozmer: { a: '60', b: '60' }, katalog: null, … },
        { id: 'f120x60', nazov: '120 × 60', rozmer: { a: '120', b: '60' }, katalog: '‹Montáž obkladu s rozmerom 120 x 60 cm›', … },
        { id: 'moz', nazov: 'Mozaika 30 × 30', nazovVRiadku: 'mozaika 30 × 30', znacky: ['mozaika'], rozmer: { a: '30', b: '30' },
          katalog: '‹Montáž obkladu 30 x 30cm podložené na sieťke (5 x 15) cm›', … } ],
      pravidlo: { podla: 'dlhsiaStrana', pasma: [
        { do: '60', katalog: '‹Montáž obkladu – formát do 60 cm›', popis: 'formát do 60 cm' },
        { do: null, katalog: '‹Montáž obkladu s rozmerom 120 x 60 cm›', popis: 'formát nad 60 cm' } ] },
      vlastna: { druh: 'rozmer', text: 'vlastný', znacky: [] } },
    { typ: 'vyska', id: 'vyska', nazov: 'Výška', predvolena: 'strop', podmienka: null,
      volby: [ { id: 'strop', nazov: 'Po strop', vyska: null, … }, { id: 'h210', nazov: '2,10 m', vyska: '2.1', … },
               { id: 'h120', nazov: '1,20 m', vyska: '1.2', … } ],
      vlastna: { druh: 'vyska', text: 'vlastná', znacky: [] } } ],
  sucasti: [
    { id: 'spar', nazov: 'Špárovanie', mj: null, sekcia: null, zapnuta: true, upravitelna: false,
      nazovRiadku: ['Špárovanie obkladu ', { parameter: 'format', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }, ' cm', { miestnosti: true }],
      cena: { druh: 'podlaParametra', parameter: 'format', pravidlo: null,
              volby: { moz: '‹Špárovanie obkladu 30 x 30 (5 x 15) cm›', f120x60: '‹Špárovanie obkladu 120 x 60›' },
              inak: '‹Špárovanie obkladu – ostatné formáty›' },
      mnozstvo: { druh: 'hlavne' } } ],
  nazovRiadku: ['Montáž obkladu ', { parameter: 'format', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }, ' cm',
                { parameter: 'vyska', tvar: 'male', predpona: ', ', vynechatNeutralnu: false }, { miestnosti: true }],
  opakovanie: { pridatText: 'ďalší obklad' }, skupinaMiestnosti: null, odpocty: [], navrhMnozstva: null, novyVyskyt: {},
}

const malba: Dlazdica = {
  id: 'malba', nazov: 'Maľba', ikona: 'valcek', mj: 'm²', sekcia: null, nazovHlavnej: 'Maľovanie',
  mnozstvo: { druh: 'miestnosti', predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null, cleny: [
    { id: 'steny', velicina: 'steny', parameter: null,
      podmienka: { vsetky: [{ parameter: 'co', je: ['oboje', 'steny'] }, { nie: jednaStena }] } },
    { id: 'stena', velicina: 'jednaStena', parameter: 'stena', podmienka: jednaStena },
    { id: 'strop', velicina: 'strop', parameter: null,
      podmienka: { vsetky: [{ parameter: 'co', je: ['oboje', 'stropy'] }, { nie: jednaStena }] } } ] },
  cena: { druh: 'ziadna' },
  parametre: [
    { typ: 'cena', id: 'farba', nazov: 'Farba', predvolena: 'biela', ukazCenu: true, podmienka: null, pravidlo: null,
      volby: [ { id: 'biela', nazov: 'Biela', katalog: '‹Maľovanie jednofarebne steny a stropy, DULUX GN.01.89 biela›', … },
               { id: 'far', nazov: 'Farebná', znacky: ['farebna'], katalog: '‹Maľovanie jednofarebne steny, DULUX K 5.07.77 zelená›', … } ],
      vlastna: { druh: 'nazovCena', text: 'vlastná', znacky: ['farebna'] } },
    { typ: 'info', id: 'rozsah', nazov: 'Rozsah', predvolena: 'cela', podmienka: farebna,
      volby: [ { id: 'cela', nazov: 'Celá miestnosť', neutralna: true, … }, { id: 'stena', nazov: 'Jedna stena', kratko: '1 stena', … } ] },
    { typ: 'info', id: 'co', nazov: 'Čo', predvolena: 'oboje', podmienka: { nie: jednaStena },
      volby: [ { id: 'oboje', nazov: 'Steny aj stropy', nazovVRiadku: 'steny a stropy', neutralna: true, … },
               { id: 'steny', nazov: 'Len steny', nazovVRiadku: 'steny', … },
               { id: 'stropy', nazov: 'Len stropy', nazovVRiadku: 'stropy', … } ] },
    { typ: 'text', id: 'odtien', nazov: 'Odtieň', placeholder: 'napr. DULUX K 5.07.77', podmienka: farebna },
    { typ: 'farba', id: 'vzorka', nazov: 'Vzorka', predvolena: '#8DB580', podmienka: farebna },
    { typ: 'cislo', id: 'stena', nazov: 'Stena', jednotka: 'm', predvolene: '4', popis: 'dĺžka × výška miestnosti', podmienka: jednaStena } ],
  odpocty: [
    { ak: { nie: farebna }, clen: 'steny', odcitaj: { dlazdica: 'malba', ak: farebna, cleny: ['steny', 'stena'] }, popis: 'farebná' },
    { ak: { nie: farebna }, clen: 'steny', odcitaj: { dlazdica: 'obklad', ak: null, cleny: ['plocha'] }, popis: 'obklad' },
    { ak: { nie: farebna }, clen: 'strop', odcitaj: { dlazdica: 'malba', ak: farebna, cleny: ['strop'] }, popis: 'farebný strop' } ],
  sucasti: [
    { id: 'penSt', nazov: 'Penetrácia stien', mj: null, sekcia: null, zapnuta: true, upravitelna: false,
      nazovRiadku: ['Penetrovanie maliarske, steny', { miestnosti: true }, { text: ', 1 stena', ak: jednaStena }],
      cena: { druh: 'katalog', katalog: '‹Penetrovanie maliarske, steny›' }, mnozstvo: { druh: 'cleny', cleny: ['steny', 'stena'] } },
    { id: 'penSp', nazov: 'Penetrácia stropov', mj: null, sekcia: null, zapnuta: true, upravitelna: false,
      nazovRiadku: ['Penetrovanie maliarske, stropy', { miestnosti: true }],
      cena: { druh: 'katalog', katalog: '‹Penetrovanie maliarske, stropy›' }, mnozstvo: { druh: 'cleny', cleny: ['strop'] } } ],
  nazovRiadku: ['Maľovanie – ', { parameter: 'farba', tvar: 'male', predpona: '', vynechatNeutralnu: false },
                { parameter: 'odtien', tvar: 'nazov', predpona: ', ', vynechatNeutralnu: false },
                { parameter: 'co', tvar: 'nazov', predpona: ', ', vynechatNeutralnu: false },
                { miestnosti: true }, { text: ', 1 stena', ak: jednaStena }],
  opakovanie: { pridatText: 'ďalšiu farbu' }, skupinaMiestnosti: null, navrhMnozstva: null,
  novyVyskyt: { farba: 'far', rozsah: 'stena' },
}
```

V šablóne názvu dáva `{ parameter: 'co', tvar: 'nazov' }` hodnotu `nazovVRiadku` („steny a stropy“). Skrytý
parameter (pri jednej stene) nedá nič, preto názov vyjde ako v ukážke.

### 3.8 Voľby zákazky (`Modul.konfig`)

```ts
type KonfigModulu = {
  definiciaId: Uuid                                    // pripnutá revízia
  dlazdice: Record<Id, { zapnuta: boolean; vyskyty: Vyskyt[] }>   // vypnutá dlaždica si pamätá výskyty (ako ukážka)
  vlastneVolby: Record<string, VolbaZakazky[]>        // kľúč `<dlazdica>.<parameter>`
  vlastneDlazdice: VlastnaDlazdica[]                  // „Vlastná práca“ v zákazke
  prepisyCien: Record<string, { predajMj: Cislo; nakupMj: Cislo | null }>
  ceny: Record<Uuid, { nakupMj: Cislo | null; cennikovaCena: Cislo | null; rabat: Cislo | null; platnostOd: string }>  // snímka cenníka
}
type Vyskyt = {
  id: string                                           // stabilné (UUID od klienta) – základ konfigKluc
  parametre: Record<Id, HodnotaParametra>
  miestnosti: string[]                                 // KÓDY miestností verzie
  vlastne: Cislo | null                                // vlastné množstvo (miestnosti, odvodené) alebo množstvo (ručne)
  kusy: Cislo | null; rozmer: { dlzka: Cislo; vyska: Cislo } | null
  sucasti: Record<Id, { zapnuta?: boolean; mnozstvo?: Cislo }>
}
type VolbaZakazky = VolbaCeny | VolbaPriplatku | VolbaVysky   // id `x-<uuid>`, vlastnosti podľa VlastnaVolbaDef
type VlastnaDlazdica = { id: string; krok: Id; nazov: string; mj: string; katalog: Uuid | null
  mnozstvo: 'kusy' | 'rucne' | { velicina: 'podlaha' | 'steny' | 'strop' | 'obvod' } }
```

**Snímka cien `ceny`.**
- Vznikne pri prvom použití položky cenníka v module: klient ju vyplní z načítaného cenníka. Rovnako dnes
  `polozka.pridaj` nesie ceny od klienta.
- Zosúladenie z nej odstráni položky, na ktoré už nič neodkazuje.
- Zdrojom pravdy pre novú voľbu je cenník. Zákazka si cenu pamätá z času výberu, presne ako dnešná položka, takže
  zmena cenníka rozpracovanú ani vydanú zákazku potichu nezmení.
- Čin „Načítať aktuálne ceny z cenníka“ v ponuke ⋯ snímku nahradí: jedna dávka, jedno Vrátiť.

---

## 4. Generátor

### 4.1 Funkcia a miesto v kóde

```ts
// lib/kalkulacia/konfigurator/generuj.ts – čistá, decimal.js, bez Intl, bez Date, bez náhody
export function generujModul(vstup: {
  definicia: DefiniciaKonfiguratora
  konfig: KonfigModulu
  miestnosti: readonly Miestnost[]
  vypocet: VypocetMiestnosti
}): {
  riadky: GenerovanyRiadok[]                       // v deterministickom poradí
  vyskyty: Record<string, VysledokVyskytu>         // rozpis po miestnostiach, odpočty, kratko, cena (zdroj, popis) – pre rozhranie
  chyby: ChybaGenerovania[]                        // napr. odkaz na neznámu voľbu – rozhranie ju ukáže, riadok sa nevyrobí
}
type GenerovanyRiadok = {
  konfigKluc: string                               // `<vyskyt>:hl` | `<vyskyt>:<sucast>`
  sekcia: string                                   // názov sekcie (súčasť → dlaždica → krok)
  krok: Id; dlazdica: Id; vyskyt: string; sucast: Id | null
  predmet: string; mj: string; mnozstvo: Cislo
  rezim: 'inherit' | 'list' | 'fixed'
  nakupMj: Cislo | null; pevnaCena: Cislo | null; cennikovaCena: Cislo | null; rabat: Cislo | null
  katalogPolozkaId: Uuid | null
  vzorka: string | null                            // farba do rozpočtu naživo (do položky nejde)
}
```

Súbory:
- `lib/kalkulacia/konfigurator/`: `miestnosti.ts` (veličiny), `ceny.ts` (cena výskytu, príplatky, prepisy,
  `nakupZPredaja`), `podmienky.ts`, `nazov.ts` (šablóny), `generuj.ts`, `odhad.ts`.
- Pokrytie 100 % dáva existujúci prah `lib/kalkulacia/**` vo `vitest.config.mts`.
- Typy sú v `typy.ts` toho istého priečinka.
- Generátor nevolá cenník ani DB. Ceny berie iba zo snímky `konfig.ceny`.

Sumy výskytu, dlaždice a kroku v rozhraní **nepočíta generátor ani komponent**:
- skutočné riadky: nová funkcia enginu `sucetRiadkov(ids, vysledokModulu): Suma` nad `VysledokModulu.polozky`;
- hypotetické voľby (odhad pri odporúčaní, cena rýchleho štartu, „od 42,00 € / m²“) rieši
  `odhadVolieb(...)` v `odhad.ts`: generátor → `Polozka` → `vypocitajPolozku` s prirážkou modulu.

### 4.2 Pravidlá

- **Poradie riadkov:** kroky (definícia) → dlaždice kroku a jeho detaily (definícia), potom vlastné dlaždice kroku
  → výskyty (poradie v poli) → hlavný riadok, potom súčasti v poradí definície.
- **Ktoré výskyty a riadky vzniknú:**
  - iba výskyty zapnutých dlaždíc;
  - detaily iba pri splnenej `PodmienkaStavu`;
  - súčasť iba zapnutá (výskyt ju môže prepnúť);
  - **riadok s množstvom 0 nevznikne**, napr. penetrácia stropov pri jednej stene.
- **Množstvo:**
  - súčet veličín miestností, ktoré sú už na 2 desatinné miesta;
  - ručné a vlastné množstvo sa zaokrúhli na 2 desatinné miesta, kusy na celé;
  - výsledok je vždy ≥ 0 a vojde do `mnozstvo` (3 desatinné miesta).
- **Ceny:**
  - podľa §3.3 a §3.6;
  - snímka v režime `list` dá `list` (cenník × koeficient, rabat ostáva), inak `inherit` s `nakupMj × koeficient`;
  - bez ceny ostane `inherit` s `nakupMj = null` a engine riadok označí „bez ceny“;
  - zaokrúhľovanie cien je 4 desatinné miesta ROUND_HALF_UP. Súčty zaokrúhľuje iba engine, ako dnes.
- **Stabilné identifikátory:**
  - `konfigKluc` je odvodený iba z id výskytu a súčasti;
  - id riadkov **prideľuje zosúladenie (§5.2), nie generátor**: existujúci riadok s tým istým `konfigKluc` si id
    nechá (`polozka.uprav`), takže `kluc`, história, porovnanie verzií, čakajúce AI návrhy aj poznámky držia;
  - nový `konfigKluc` znamená nový riadok, zmiznutý znamená `polozka.odstran`.
- **Čo generátor nevyrába a zosúladenie nemení:** `poznamka`, `internaPoznamka`, `vykres`, `sekciaId` a `poradie`
  existujúceho riadku. Spresnenie rozhodnutia 2: poznámka pre klienta a výkres sa dajú písať aj ku generovanému
  riadku, aby „poznámky držali“; všetko ostatné sa mení iba cez voľbu.
- **Pevné hodnoty:** `udaje = {}`, `dodavatel = ''`, `vazba = null`, `zapocitana = true`. Miestnosti idú do
  `predmet`, ako v ukážke („– Kúpeľňa, WC“), nie do `udaje.miestnost`, aby sa v PDF neopakovali.

### 4.3 Čo testovať (`lib/kalkulacia/konfigurator/*.test.ts`)

**1. Veličiny miestností:**
- všetky vzorce;
- chýbajúci rozmer;
- predvolená výška;
- nula dverí a okien;
- zaokrúhlenie hrany 0,005.

**2. Kontrolné sumy z ukážky (zlaté).** Miestnosti VZOR z ukážky:

| Miestnosť | d × š (m) | dvere / okná |
|---|---|---|
| Obývačka | 5,2 × 4,2 | 2 / 1 |
| Kuchyňa | 3,4 × 2,8 | 1 / 1 |
| Spálňa | 4,0 × 3,4 | 1 / 1 |
| Detská izba | 3,6 × 3,0 | 1 / 1 |
| Kúpeľňa | 2,4 × 1,8 | 1 / 0 |
| WC | 1,5 × 0,9 | 1 / 0 |
| Chodba | 5,0 × 1,4 | 5 / 0 |

Výška je 2,6, prirážka modulu 0,2, ceny podľa cenníka 01.

Prípady:
- **Dlažba 60 × 60 v Kúpeľni a WC:**
  - množstvo 5,67 m² (4,32 + 1,35);
  - pokládka nákup 35 → predaj 42 → 238,14;
  - špárovanie 3 → 3,60 → 20,412;
  - **súčet modulu 258,55 €** (`Suma.zaokruhlene` z enginu).
- **Vlastný formát 90 × 90 s prepisom 50 € a kladením Diagonálne:**
  - `pevnaCena = 57.5`, `predajMj` z enginu „57.5“, teda **57,50 € / m²**;
  - bez prepisu pravidlo vyberie položku „formát do 90 cm“ a koeficient 1,15 násobí jej nákup.
- **Kompletná rekonštrukcia:**
  - **30 riadkov**, z toho **2 bez ceny** (Osadenie interiérových dverí, Montáž kovania);
  - výskyty po krokoch 3 · 4 · 2 · 2 · 2 · 2 · 4, ako v štítkoch ukážky;
  - steny spolu **195,12 m²** (omietka, stierkovanie, penetrácia, sieťka), podlaha spolu **68,43 m²**
    (nivelizácia);
  - farebná stena v obývačke 5,2 × 2,6 = 13,52 m² a biela maľba stien v obývačke 43,88 − 13,52 = 30,36 m²;
  - penetrácia stropov sa pri jednej stene nevyrobí.

  Sumu v eurách test zmrazí po ručnom overení koordinátorom. **Do centa sa so snímkou 07 nezhodne** a je to
  správne: ukážka počíta s cenami zaokrúhlenými na centy (napr. 4,18 namiesto 4,182; 7,79 namiesto 7,7916),
  engine nie.
- **Odpočty:**
  - biela − farebná − obklad v jednej miestnosti, každý najviac do zvyšku;
  - výskyt s vlastným množstvom sa neodpočítava;
  - farebný strop.
- **Silikón:** obvod miestností s obkladom bez duplicít, vlastné množstvo obkladu sa nepočíta.
- **Názvy riadkov:**
  - všetky šablóny z ukážky: „celý byt“, „A, B a 3 ďalšie“, neutrálne voľby, mozaika, „, 1 stena“, rozmer priečky;
  - presná zhoda reťazcov.

**3. Determinizmus a vlastnosti:**
- dvakrát ten istý vstup dá zhodný JSON;
- poradie kľúčov vstupu neovplyvní výstup;
- náhodné voľby ako v `lib/operacie/nahodne.test.ts`: množstvá ≥ 0, ceny vojdú do stĺpcov (`doStlpca`),
  `konfigKluc` sú jedinečné.

**4. Odolnosť:**
- výskyt odkazuje na miestnosť, ktorá už nie je: ticho ju vynechá (ako ukážka);
- neznáma voľba: `chyby`, riadok nevznikne;
- prázdna definícia.

---

## 5. Operácie a ukladanie

### 5.1 Nové operácie (`lib/operacie/schemy.ts`, `aplikuj.ts`, `entity.ts`)

| Operácia | Kľúč entity | Čo robí | Inverzia |
|---|---|---|---|
| `miestnost.pridaj { miestnost, za? }` | `miestnost:<kod>` | pridá miestnosť (kód vo verzii jedinečný; novej ho pridelí klient – prvý voľný `m1`, `m2` …) | `miestnost.odstran` |
| `miestnost.uprav { kod, zmeny }` | `miestnost:<kod>` | názov, rozmery, dvere, okná, značky (kód sa nemení) | `miestnost.uprav` so starými hodnotami |
| `miestnost.odstran { kod }` | `miestnost:<kod>` | odstráni miestnosť (voľby si kód nechajú; generátor ho ignoruje) | `miestnost.pridaj` na pôvodné miesto |
| `konfig.nastav { modul, konfig }` | `modul:<kod>` | nahradí celé voľby modulu (aj `null` = modul bez volieb – iba ako inverzia prvého kliku) | `konfig.nastav` so starými voľbami |

Pravidlá:
- `polozkaSchema` dostane `konfigKluc` (`.default(null)`).
- `polozkaZmenySchema` ho **nemá**. Kľúč sa nedá zmeniť, generovaný riadok vzniká a zaniká celý.
- Ukladanie: `entity()` v `lib/data/jadro/ukladanie.ts` pribalí miestnosti (mapa podľa kódu) a do `zapisZmeny` pribudne
  krok „miestnosti“ (vloženie, úprava a zmazanie s kontrolou `verzia_riadku`, ako výmery).
- Do `POLIA_MODULU` pribudne `konfig`. Mapuje sa na `definicia_id` + `volby` a audit ide po dlaždiciach (§2.4).
- Do `POLIA_POLOZKY` pribudne `konfigKluc` (iba pri vložení).
- `ktoZmenil` pozná typ `miestnost`.
- `prevod.ts` a `riadky.ts` (piaty dotaz na `miestnost`) a `verzieRiadkovZRiadkov` pribalia miestnosti
  a `vypocetMiestnosti`.

### 5.2 Dávka je vždy úplná: voľba + zosúladené riadky v jednej dávke

`lib/konfigurator/dynamicky/zosuladenie.ts`:

```ts
export function operacieKonfiguratora(r: Rozpocet, definicie: Mapa<Uuid, DefiniciaKonfiguratora>,
  zmena: { modul: string; konfig: KonfigModulu } | { miestnosti: Operacia[] }, noveId: () => string): Operacia[]
// = [konfig.nastav | miestnost.*] + pre každý dotknutý modul s voľbami (pri miestnostiach všetky):
//   sekcia.pridaj (chýbajúca sekcia podľa názvu, porovnanie bez ohľadu na veľkosť ako klucSekcie)
//   + polozka.uprav (zmenené polia generovaného riadku) + polozka.pridaj (nový konfigKluc, `za` = predchádzajúci
//   generovaný riadok v tej istej sekcii) + polozka.odstran (zmiznutý konfigKluc)
```

- Jedno kliknutie je **jedna dávka a jeden krok Vrátiť zmenu**. Inverziu vyrobí `aplikujDavku` sama. Späť preto
  nepotrebuje generátor ani definíciu a funguje aj po zmene definície v Správe.
- Písanie do poľa (rozmer miestnosti, dĺžka priečky) posiela dávky so `znacka` = id poľa. Existujúce zlúčenie histórie
  (900 ms) z nich urobí jeden krok.
- Úprava miestnosti prepočíta všetky moduly s voľbami. Dávka zostane ďaleko pod `NAJVIAC_OPERACII = 2000`.
- Prvý klik v module bez volieb (§8.1, aj s pôvodnými položkami) pošle `konfig.nastav` s `definiciaId` aktívnej
  revízie. Pôvodné riadky sa nemenia.

### 5.3 Strážca na serveri (invariant)

V `ulozDavkuDb` hneď po `aplikujDavku`:

1. Server načíta revízie definícií modulov, ktorých sa dávka dotkla. Ak dávka mení miestnosti, načíta všetky moduly
   s voľbami. Pomocník `nacitajDefinicie(tx, ids)` je v novom `lib/data/jadro/definicie.ts`.
2. Funkcia `overGenerovaneRiadky(staryRozpocet, novyRozpocet, definicie)` (`lib/konfigurator/dynamicky/overenie.ts`)
   overí, že platí: **pre každý dotknutý modul s voľbami sa množina generovaných riadkov podľa `konfigKluc`
   a ich obsah (predmet, MJ, množstvo, režim a ceny, odkaz na cenník, `zapocitana`) presne zhoduje
   s `generujModul`**.
3. Ďalej overí:
   - ručná operácia nevyrobí riadok s `konfigKluc` mimo generátora;
   - `konfig.nastav` mení `definiciaId` iba povolenými prechodmi:
     - z `null` na aktívnu revíziu (`nastavenie_modulu.definicia_id`);
     - ponechá ju bez zmeny;
     - z revízie späť na `null` (Vrátiť prvého kliku) iba vtedy, keď modulu po dávke neostane žiadny generovaný riadok;
   - revízia patrí kódu modulu.
4. Pri nezhode vráti `neplatne` s hláškou „Riadok vzniká z voľby konfigurátora – zmeňte voľbu.“

Tým je rozhodnutie 2 vynútené na jednom mieste pre rozhranie, tabuľkový pohľad, AI aj budúce cesty. Generátor beží
na klientovi aj na serveri z toho istého kódu. Formátovanie bez `Intl` a decimal.js zaručia rovnaký výsledok.

### 5.4 Optimistické ukladanie, konflikty, práva

- **Optimistické ukladanie:** obchod (`lib/store/obchod.ts`) sa nemení, operácie sú pre neho bežné.
- **Konflikty:**
  - voľby sú zamknuté na úrovni riadku `modul`;
  - dvaja ľudia v tom istom konfigurátore naraz dostanú dnešný konflikt („kto a kedy“, prevzatie stavu servera);
  - zmena miestnosti sa môže zraziť s voľbami iného, lebo prepočíta generované riadky. To je správne.
- **Práva:**
  - zápis voľby, miestnosti, vlastnej voľby a prepisu ceny má každý, kto dnes smie meniť zákazku (`smieUpravovat`,
    Admin a Rozpočtár);
  - Čitateľ a odoslaná verzia sú iba na čítanie, ako dnes;
  - uloženie do Správy má iba Admin (§7.4).
- **AI:**
  - `kontextModulu` označí generované riadky (`zKonfiguratora: true`);
  - `navrhni_cenu` a súvislosti pri generovaných riadkoch nenavrhnú `polozka.uprav` a `polozka.odstran`
    (filter v `lib/ai/nastroje.ts`);
  - inak by ich aj tak odmietol strážca;
  - `navrhni_polozky` ďalej pridáva ručné riadky;
  - AI peniaze nepočíta: voľby navrhuje (od kola k11) cez `operacieKonfiguratora`, takže počíta generátor a rozdiel
    návrhu engine. Podrobnosti v docs/AGENT.md §10, tu v skratke:
    - **nástroj `navrhni_prace`** (`lib/ai/prace.ts`; čisté jadro `pridajPrace` v `lib/konfigurator/dynamicky/prace.ts`)
      je v slučke poradcu iba pri dynamickom konfigurátore a v agentovi pri zapnutom dynamickom konfigurátore; vstup
      = dlaždica, miestnosti (kódy alebo názvy, „vsetky“, „predvolene“), voľby z ponuky, kusy, rozmer, vlastné množstvo,
      súčasti; voľby skladá **iba prechodmi z `akcie.ts`** (`zapniDlazdicu`, `pridajVyskyt`, `zvolParameter`,
      `zmenVyskyt`, `nastavKusy`, `nastavRozmer`, `nastavVlastneMnozstvo`, `prepniSucast`) a vydá ich
      `operacieKonfiguratora(…, { ceny })` so snímkou cien cenníka definície – návrh prejde strážcom (§5.3);
    - **iba pridáva** (zapne dlaždicu, pridá výskyt, nastaví jeho voľby a miestnosti), existujúce výskyty nemení,
      miestnosť z inej podlahy (skupina miestností) nepresúva; vlastné voľby ani vlastné práce nezakladá;
    - **nič nehádá**: neznáma dlaždica, voľba, parameter, miestnosť či súčasť je chyba nástroja s tým, čo je na výber;
      nepovedané voľby ostanú ako po kliku a nástroj ich vráti modelu, aby ich povedal;
    - **kontext** (`lib/ai/kontext.ts`): definícia v úspornom tvare (`textKonfiguratorovPrac` – tretí cachovaný blok
      systému), miestnosti a zapnuté práce zákazky (`textPracZakazky` – v správe); id iba ako odkazy, poistka
      `ocista.ts` nahradí id dlaždíc a volieb s číslicou alebo veľkým písmenom vo vnútri názvom;
    - **karta návrhu** v paneli Agent ukáže práce ľudskou rečou („Maľba – Obývačka, Spálňa · biela“ – `praceNavrhu`)
      namiesto generovaných riadkov;
    - **bez AI**: v Skladaní príkaz „pridaj / zapni <práca>“ zapne dlaždicu ako klik (docs/AGENT.md §10.3).

---

## 6. Rozhranie

### 6.1 Kde sa rozhoduje, ktoré ovládanie modul má

V `Obrazovka` (`components/modul/KonfiguratorModulu.tsx`) sa zobrazí `SkladanieDynamicke`, keď platí jedno z:
- `modul.konfig !== null`;
- pre kód modulu existuje aktívna definícia (`nastavenie_modulu.definicia_id`), **bez ohľadu na to, či modul už
  má položky** (rozhodnutie 3).

Iba konfigurátor bez definície ostáva na dnešnom `Skladanie`, bez zmeny. Modul s položkami a bez volieb dostane
voľby (`konfig.nastav` s aktívnou revíziou) pri prvom kliku. Jeho doterajšie riadky ostanú nezmenené ako „Pôvodné
položky“ (§6.3).

Stránka `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` pribalí do dát:
- definíciu: pripnutú revíziu, inak aktívnu;
- ceny položiek cenníka, na ktoré definícia odkazuje (`cennikDefinicie(definiciaId)`), aj keď nie sú
  v `modul_kod` modulu;
- šablónu miestností.

Čitateľ ceny nedostane. Vybrané veci vidí zo snímky vo voľbách a z riadkov.

### 6.2 Komponenty (`components/modul/dynamicky/`) a prvky

| Časť ukážky | Komponent | Postavený z |
|---|---|---|
| prvý riadok, nadpis, Vrátiť | `HlavickaRamu` (`components/ram/RiadokRamu.tsx`) – ako dnes; „Začať odznova“ je v `PonukaSkladania` (⋯) bez potvrdenia, oznam s Vrátiť | existujúce |
| Miestnosti (zbalený pás + úprava) | `PasMiestnosti` → `EditorMiestnosti` (zdieľaný s krokom 2, §6.4) | `Rozbalenie`, `Pole`, `NumberInput`, `Button` |
| Rýchly štart (kým modul nemá žiadny výskyt; pôvodné položky sa nerátajú) | `RychleStarty` | `Button` (vedľajšie) + `Icon` |
| pás krokov s počtom a sumou | `KrokyKonfiguratora` | `ZalozkyOdkazy` (`?krok=<n>`, ako záložky sekcií) + akcentový štítok „3 · 1 338 €“ |
| otázka kroku | nadpis kroku (focus po Ďalej/Späť ako dnes) | `NADPIS_CASTI` |
| odporúčania | `Odporucania` | `TichyBlok` + `Button` vedľajšie „Pridať“ |
| dlaždica (zbalená/rozbalená) | `DlazdicaPrace` | box s rámikom 12 px (`TichyBlok` nestačí – nový prvok podľa tokenov), `Icon`, `Button` |
| výskyt (riadok + editor) | `VyskytDlazdice` | `Rozbalenie` |
| parameter (čipy) | `ParameterVolby` | **nový prvok `components/ui/Volba.tsx`**: natívne `input type=radio` vo `fieldset`/`legend` vyzerajúce ako čip (šípky fungujú bez kódu) |
| „+ vlastný …“ | `VlastnaVolba` | `Pole`, `Button`, `useFocusNaChybu` |
| súčasti s prepínačom | `SucastiVyskytu` | **nový prvok `components/ui/Prepinac.tsx`** (`button role="switch"`), `PoleMnozstva` |
| počítadlo kusov, ručné množstvo | `PoleMnozstva` (± a šípky už má) + čip návrhu „podľa okien: 4“ | existujúce |
| cena s pôvodom („z cenníka“, „príklad“, „upravené · pôvodne 42,00 €“, „bez ceny“) | `PoleCeny` | `NumberInput`, `Chip` (`tone`), tiché „pôvodná“ |
| Vlastná práca | `VlastnaPraca` (dlaždica s formulárom; našepkávanie z cenníka ako `VlastnaPolozka`) | `Pole`, `VyberPola`, `Volba` |
| detaily k obkladu | sekcia pod mriežkou s tichým nadpisom | `NADPIS_BLOKU` |
| Rozpočet naživo | `RozpocetNazivo` | box/stĺpec, `Chip`, `Button` (ikona ✕ s názvom pre čítačku) |
| Pôvodné položky (rozhodnutie 3) | `PovodnePolozky` v `RozpocetNazivo` | `Rozbalenie`, `Button` |
| zvýraznenie zmeny (rozhodnutie 7) | `useZvyraznenie` | token `--zvyraznenie` v `app/globals.css` |
| oznámenie s Vrátiť | `SpodnaLista` → `oznam` (`RiadokStavu`) – **nie vlastný toast** | existujúce |
| Späť / Ďalej | `SpodnaLista` (`spat`, `dalej`: „Ďalej: Murovanie a omietky“ → … → „Ďalej: Stavba – materiál“ / „Ďalej: Ponuka“) | existujúce |

**Logika rozhrania** je v `lib/konfigurator/dynamicky/` (čisté funkcie, testy):
- `akcie.ts` – prechody volieb:
  - prepni dlaždicu, pridaj a odober výskyt;
  - zvoľ parameter;
  - miestnosť do výskytu s presunom v rámci `skupinaMiestnosti`;
  - vlastné množstvo, vlastná voľba, prepis a „pôvodná“;
  - súčasť, rýchly štart, odporúčanie, začať odznova, vlastná práca.
- `pohlad.ts` – texty a stavy:
  - „od 42,00 € / m²“, krátky popis výskytu, rozpis „Kúpeľňa **4,32** + WC **1,35** = **5,67 m²**“;
  - zoznam rozpočtu naživo po krokoch;
  - „N bez ceny“ so skokom.

Komponent iba volá `operacieKonfiguratora(...)` a `vykonaj`. Nič nepočíta.

**Z ukážky sa neprenáša** (docs/PRAVIDLA-VYVOJA.md, Vzhľad B, rozhodnutie 7):
- animácia (pretáčanie) sumy;
- nábeh dlaždíc a výskytov (`objav`);
- vlastný toast (nahrádza ho oznam spodnej lišty);
- druhé hlavné tlačidlo „Pokračovať na ponuku“ v paneli: hlavné tlačidlo je jediné, „Ďalej“ v spodnej lište;
  odporúčanie „Pridať“ je vedľajšie;
- posuvník pri ručnom množstve: duplikuje pole, ktoré ostáva.

Rozbalenie môže trvať do 200 ms. Pri `prefers-reduced-motion` nie je pohyb žiadny.

**Zvýraznenie zmeny (ostáva z ukážky, rozhodnutie 7)** – spätná väzba „naživo“:
- Čo sa zvýrazní: číslo alebo riadok, ktorého hodnota sa zmenila činom používateľa – suma výskytu, dlaždice, kroku
  a modulu, riadok rozpočtu naživo, rozpis miestností, riadok výskytu, z ktorého sa presunula miestnosť.
- Ako: okamžite dostane plochu nového tokenu `--zvyraznenie` (svetlý aj tmavý režim, odvodený od
  `akcent-svetly`), ktorá **dozneje do 700 ms**. Text, rozmer ani poloha sa nemenia.
- Kedy nie:
  - pri prvom vykreslení;
  - na poli, do ktorého sa práve píše;
  - pri `prefers-reduced-motion`.
- Pravidlo zapíše B1 do `docs/VZHLAD-B.md` §6 (Dizajnový systém) ako výslovnú výnimku z „prechod farby do 150 ms“.
  Pomocník `useZvyraznenie(kluc, hodnota)` je v `components/modul/dynamicky/`. Riadok „Pohyb“ v `docs/PRAVIDLA-VYVOJA.md` navrhne
  agent C v správe (sám ho nemení).

### 6.3 Rozpočet naživo vs. bočný panel a spodná lišta

- **Okno ≥ 1 280 px (bočný panel 272 px + ≥ 1 008 px obsahu):**
  - vpravo je lepkavý stĺpec 360 px **Rozpočet naživo**:
    - suma modulu bez DPH;
    - počet položiek, DPH a s DPH z `vysledok.moduly[kod].dph`;
    - riadky po krokoch so ✕ (✕ hlavného riadku odoberie výskyt, ✕ súčasti ju vypne);
    - **skupina „Pôvodné položky (N) · suma“** (rozhodnutie 3), komponent `PovodnePolozky`:
      - patria do nej všetky riadky modulu bez `konfigKluc` – zo starého skladania, z importu, zo vzoru, zo
        sprievodcu, z AI alebo pridané v tabuľkovom pohľade;
      - je **zbalená** (`Rozbalenie`) a rozbalená ukáže riadky so ✕ (`polozka.odstran`, oznam s Vrátiť);
      - „Odobrať všetky“ je jedna dávka, jeden krok Vrátiť a oznam s Vrátiť, bez potvrdenia;
      - tiché „Upraviť v tabuľke“ otvorí `?pohlad=tabulka`;
      - riadky sa rátajú do sumy modulu (počíta engine, ako dnes);
      - „bez ceny“ pri nich skočí do tabuľkového pohľadu na riadok;
      - bez pôvodných položiek skupina nie je;
    - upozornenie „2 položky bez ceny – doplňte ich“ ako tlačidlo skoku;
    - so zapnutými internými údajmi nákup a zisk;
  - **Asistent** sa otvára do toho istého pravého miesta a Rozpočet naživo dočasne nahradí.
- **Spodná lišta ostáva vždy:**
  - stav „V tomto konfigurátore **30 položiek** · **12 444,29 €**“ s tichým „2 bez ceny“;
  - Späť;
  - Ďalej.

  Bočný panel ukazuje sumu konfigurátora a Zákazka spolu ako dnes.
- **Okno < 1 280 px:** pravý stĺpec nie je. Stav v spodnej lište je tlačidlo (`cinStavu`) „Rozpočet (30)“, ktoré otvorí
  ten istý zoznam ako `Dialog` (na mobile od spodu cez celú šírku). Esc a focus sa vrátia na tlačidlo.
- **Mobil (390 px):**
  - dlaždice v jednom stĺpci;
  - parametre pod sebou (popis nad čipmi);
  - pás krokov sa posúva vodorovne bez čísel;
  - rýchle štarty ako vodorovný pás so zachytávaním;
  - ✕ v rozpočte je vždy viditeľné;
  - editor miestností sa zalomí (container query ako v ukážke);
  - nič nepreteká vodorovne.

### 6.4 Krok 2 – miestnosti (`/vymery`)

- Nad dnešnými výmerami je box **Miestnosti** (`components/vymery/MiestnostiZakazky.tsx` → `EditorMiestnosti`):
  - riadky Názov · Dĺžka · Šírka · Výška · Dvere · Okná · ✕;
  - pod každým tichý výpočet „podlaha … · steny … · strop … · obvod …“ (z `lib/kalkulacia/konfigurator/miestnosti.ts`);
  - nová zákazka začína **bez miestností** (rozhodnutie 4). Výnimka je šablóna s príznakom „v novej zákazke“
    (predvolene žiadna): takú pridá pri založení `zalozPrazdnuZakazkuDb` (cez `sablonaNovejZakazkyDb`
    a `prazdnyRozpocet`, balík A);
  - zákazka zo vzoru má miestnosti vzoru (kópia verzie);
  - pridanie z čipov šablóny miestností zo Správy (rozmery, dvere, okná a značky zo šablóny) a „Vlastný názov“;
  - vzorec pod tabuľkou s konštantami verzie.
- Každá zmena je dávka `operacieKonfiguratora({ miestnosti })` a prepočíta konfigurátory. Odobratie je bez potvrdenia,
  oznam má Vrátiť.
- Otázka obrazovky ostáva, veta sa doplní („Zadajte miestnosti – konfigurátory z nich vypočítajú plochy.“).
  Výmery (`MriezkaVymer`, „Viac výmer a úpravy“) ostávajú pre klasické moduly.
- **Kontrakt `EditorMiestnosti`** (aby balíky B1 a B2 nečakali na seba):
  - `{ miestnosti: Miestnost[]; vypocet: VypocetMiestnosti; sablona: SablonaMiestnosti[]; upravy: boolean;
    onZmena(ops: Operacia[], znacka?: string): void; zbalene?: boolean }`;
  - komponent vyrába iba `miestnost.*` operácie, zosúladenie pridá volajúci.

### 6.5 Tabuľkový pohľad, hľadanie, asistent, „bez ceny“

- **Tabuľka** (`TabulkaKonfiguratora`, `?pohlad=tabulka`) je pre modul s definíciou jediné miesto, kde sa upravujú
  pôvodné položky (rozhodnutie 3):
  - generované riadky sa zobrazia so štítkom „z konfigurátora“;
  - bunky majú na čítanie, okrem poznámky, internej poznámky a výkresu (§4.2);
  - tlačidlo „Upraviť v konfigurátore“ skočí na krok a otvorí výskyt;
  - ručné riadky sa upravujú ako dnes;
  - „+ Vlastná položka“ ostáva.
- **Skoky:**
  - `lib/konfigurator/skoky.ts` (`ZiadostKonfiguratora`) dostane cieľ `vyskyt` (+ pole `cena`);
  - zo spodnej lišty („bez ceny“), z Kontroly pred odoslaním na Ponuke (`KontrolaPonuky` skáče podľa `polozkaId`,
    preklad `konfigKluc` → výskyt → krok) a z palety sa otvorí krok, rozbalí výskyt a focus ide do poľa ceny.
- **Paleta Ctrl K** (`lib/paleta.ts`): pre moduly s voľbami nájde aj dlaždice („Dlažba – Stavba – práca“) a otvorí
  ich v kroku.
- **Asistent** (`AsistentModulu`) ostáva. Návrhy na generovaných riadkoch nevzniknú (§5.4). Od kola k11 príkaz
  v paneli Agent navrhuje v dynamickom konfigurátore práce (voľby) a „pridaj <práca>“ zapne dlaždicu bez AI (§5.4).
  Od kola k12 (docs/AGENT.md §11):
  - **Kontrola súvislostí** ponúkne pri chýbajúcej veci, na ktorú má konfigurátor prácu, **„Pridať prácu“** namiesto
    „Pridať položku“ – s vetou „Práca: Silikónovanie (Obklady)“ pod textom riadka; klik zapne dlaždicu ako klik
    (to isté ako „pridaj <práca>“: jedna dávka, jedno Vrátiť, krok práce, rozbalený výskyt), riadok sa zmení na
    splnený; žiadny návrh AI ani ručná položka;
  - práca sa ponúkne iba vtedy, keď jej zapnutie požiadavku naozaj splní – nasucho (`praceSuvislosti`: zapnutie ako
    klik → generátor → to isté porovnanie ako `lib/ai/suvislosti.ts`, splniť ju musí hlavný riadok práce, nie súčasť);
    v 01 to sú Silikónovanie (obklad → silikón) a Nivelizácia (dlažba → nivelácia); súčasti (Špárovanie, Penetrácia,
    Sieťka) a hydroizolácia ostávajú „Pridať položku“;
  - v Tabuľke konfigurátora ostáva „Pridať položku“ (obrazovka konfigurátora práce neprihlási);
  - poznámka pri nedostupnej AI v paneli povie aj „Skripty firmy, pravidlá bez AI aj výpočty fungujú ďalej.“
    (`bezAiAgenta`).
- **Ponuka ⋯** (`PonukaSkladania`) pre dynamický modul obsahuje:
  - Upraviť v tabuľke;
  - Zobraziť náklad a zisk;
  - Načítať aktuálne ceny z cenníka;
  - Začať odznova;
  - Nastavenia konfigurátora (Admin).

  Správa sekcií a „Uložiť výber ako zostavu“ v dynamickom module nie sú. Sekcie vznikajú samy.

### 6.6 Klávesnica a prístupnosť (WCAG 2.2 AA)

- **Dlaždica:**
  - hlavička je `button aria-pressed`;
  - rozbalený výskyt je `button aria-expanded`;
  - ✕ má názov („Odobrať: 60 × 60 · Kuchyňa“).
- **Parametre:** `fieldset` + `legend` + natívne rádiá (`Volba`).
- **Prepínač súčasti:** `role="switch"` s `aria-labelledby` na názov.
- **Polia čísel** (množstvo, rozmer, cena, počet kusov – v konfigurátore aj v editore miestností jeden prvok
  `components/ui/CisloNazivo`, rozhodnutie koordinátora v kole C podľa ukážky):
  - slovenské čísla (`parseNum`);
  - platia **naživo**: každý platný znak hneď prepočíta výskyt, dlaždicu, krok a rozpočet naživo (neplatný text,
    napr. „4,“, nezapíše nič); zápisy jedného písania majú spoločnú značku histórie – jedno písanie je jeden krok
    Vrátiť zmenu;
  - opustenie poľa (Tab, klik inam) alebo Enter číslo naformátuje;
  - Esc vráti hodnotu spred písania (voľby, resp. miestnosť pri vstupe do poľa);
  - šípky ± 1 pri kusoch.
- **Ctrl Z** vráti zmenu (dnešný `useKlavesyHistorie`). V textovom poli nechá prehliadaču jeho vlastné späť,
  rovnako ako dnes.
- **Focus a hlášky:**
  - po pridaní vlastnej voľby ide focus na nový čip;
  - po „Vlastné množstvo“ do poľa;
  - chyby mini formulárov sú v `aria-live`;
  - oznam spodnej lišty je živá oblasť.
- **Dotyk a kontrast:** ciele majú ≥ 44 px (čipy 40 px výšky + odsadenie, ako v ukážke, overiť axe). Kontrast
  štítkov „príklad“ a „bez ceny“ je podľa tokenov.

---

## 7. Správa

### 7.1 Záložka „Dlaždice a voľby“ v nastavení konfigurátora

- **Registrácia:**
  - `components/sprava/konfiguratory/zalozky.ts` (`ZALOZKY_KONFIGURATORA` + `dlazdice`);
  - variant `ObsahZalozky` a vetva v `NastaveniaKonfiguratora.tsx`;
  - `nacitajZalozku` v `app/(rozpocet)/sprava/konfiguratory/[kod]/page.tsx`.
- **Kto vidí:** iba Admin (`OBRAZOVKY_SPRAVY` – `konfiguratory` vidí `['admin']`).
- **Konfigurátor bez definície:** veta „Tento konfigurátor sa skladá z cenníka (tabuľka).“ a tiché „Vytvoriť
  dlaždice z cenníka“ (založí definíciu s jedným krokom na sekciu a jednou dlaždicou `kusy` na položku cenníka –
  ďalšie vydanie, §9.4).

**Obrazovky editora** (komponenty v `components/sprava/konfiguratory/definicia/`):

1. **Kroky:**
   - zoznam s poradím (`Poradie` z `components/sprava/ciselniky/Poradie.tsx`): názov, otázka, predvolená sekcia
     (výber zo `sablona_sekcie` modulu), „Vlastná práca“ áno/nie;
   - pridať, premenovať, odstrániť (prázdny krok);
   - „Detaily kroku“ (názov a podmienka) a odporúčania kroku (podmienka výberom „keď je vybraná dlaždica X a nie je Y“,
     text, dlaždica).
2. **Dlaždice kroku:** kartičky s poradím a skrytím. Klik otvorí **panel dlaždice** (`PanelPolozky` je vzor):
   - **Základ:** názov, ikona (mriežka ikon), MJ (číselník), sekcia, zdroj množstva (výber zo 6 druhov a ich polia),
     predvolené miestnosti (výber značiek), opakovanie a text, skupina miestností, návrh množstva, šablóna názvu.
   - **Šablóna názvu:** tokeny – text, parameter, miestnosti, rozmer a podmienený text, s náhľadom.
   - **Parametre:**
     - zoznam s poradím, typ (8 druhov) a podmienka zobrazenia;
     - voľby (názov, krátky text, text v riadku, neutrálna, značky);
     - podľa typu: **položka cenníka** (výber hľadaním `hladajVCenniku`), rozmer, percento alebo výška;
     - predvolená voľba;
     - „+ vlastná“ (druh, text, značky);
     - cenové pravidlo (pásma: do X cm → položka cenníka).
   - **Súčasti:** názov, šablóna, MJ, cena (položka cenníka alebo podľa parametra), pravidlo množstva (5 druhov),
     predvolene zapnutá, upraviteľná.
   - **Odpočty:** pri dlaždiciach s miestnosťami, riadok „Od <člen> výskytov, kde <podmienka>, odpočítať <členy>
     z <dlaždica> (<podmienka>)“.
3. **Rýchle štarty:** názov, ikona, zoznam výskytov (dlaždica, miestnosti podľa značiek, hodnoty parametrov, kusy
   pevne alebo podľa návrhu) a náhľad počtu riadkov a sumy na šablóne miestností (`odhadVolieb`).

**Ceny sa tu neupravujú.** Pri každej voľbe a súčasti je položka cenníka s cenou na čítanie („42,00 € / m² ·
nákup 35,00 €“) a odkaz „Upraviť v cenníku“. Ten otvorí `PanelPolozky` tej istej položky (`ObrazovkaCennika`
v záložke Položky a ceny, `?polozka=<id>`). „Nová položka cenníka“ z výberu založí položku (`NovaPolozka`) a vráti
sa s ňou.

### 7.2 Validácia a uloženie

- **Klient aj server:**
  - zod schéma;
  - `overDefiniciu(def)` (`lib/konfigurator/dynamicky/definicia.ts`):
    - jedinečné id;
    - existujúce odkazy parametrov, členov a dlaždíc v podmienkach, odpočtoch, odporúčaniach a rýchlych štartoch;
    - parameter typu `vyska` pri `obkladStien`, `cislo` pri `jednaStena`;
    - pásma vzostupne s posledným „nad“;
    - odpočet, ktorého `ak` a `odcitaj.ak` sa môžu prekrývať na tej istej dlaždici, je chyba;
    - `odvodene` neodkazuje na odvodenú dlaždicu;
    - aspoň jeden krok.
- **Iba server:**
  - každý `katalog` existuje (archivovaná položka je varovanie, nie chyba);
  - každé MJ je v číselníku.
- **Uloženie:**
  - server action `ulozDefiniciu(kod, dokument, ocakavanaVerzia)` v novom `lib/sprava/akcie-definicie.ts`
    (`zapisSpravy` = Admin) → `ulozDefiniciuDb` v `lib/data/sprava/definicie.ts`;
  - zamykanie podľa `nastavenie_modulu.verzia_riadku` (`overVerziu`) a audit (`zaznamSpravy`);
  - ukladá sa tlačidlom „Uložiť“ v päte panela (`PataFormulara`), ako ostatné formuláre Správy.
- **Revízia bez prepisovania histórie (copy-on-write):**
  - ak aktívnu revíziu nepoužíva žiadny modul zákazky, upraví sa na mieste;
  - ak ju niekto používa, vznikne `revizia + 1` a ukazovateľ `nastavenie_modulu.definicia_id` sa presunie;
  - **existujúce zákazky sa nemenia**, lebo majú svoju revíziu;
  - používateľ nič nepotvrdzuje a nevidí žiadne „verzie“, Správa ukazuje iba „Naposledy zmenené … (revízia 4)“.

### 7.3 Šablóna miestností a výpočet plôch

V Správe → Jednotky a miestnosti → záložka Miestnosti (`components/sprava/ciselniky/Miestnosti.tsx`,
`lib/data/sprava/ciselniky.ts`) pribudne:
- k šablóne predvolená dĺžka, šírka, dvere, okná, **značky** (čipy; známe značky ponúkne z definícií) a „v novej
  zákazke“;
- box **Výpočet plôch** (`nastavenia.vypocet_miestnosti`): plocha dverí, plocha okna, šírka dverí, výška dverí
  a predvolená výška miestnosti.

Zapisuje Admin, Rozpočtár číta, ako dnes. Server action je v novom `lib/sprava/akcie-miestnosti.ts`.

### 7.4 Uloženie voľby zo zákazky do Správy (Admin)

Pri vlastnej voľbe, vlastnej práci a prepise ceny ukáže editor výskytu Adminovi tichý odkaz **„Uložiť do Správy“**.
Server action `ulozVolbuDoSpravy(...)` v jednej transakcii:
1. **Cena:**
   - zapíše novú `katalog_cena` mapovanej položky (`zdroj: 'zakazka'`, `zdroj_zakazka_id`) cez existujúce
     `ulozDoCennikaDb` (`lib/data/sprava/zakazka.ts`);
   - pri voľbe bez položky založí položku cenníka (`zalozPolozkuCennikaDb`) v sekcii dlaždice.
2. **Voľba alebo práca:** pridá ju do aktívnej definície s odkazom na položku cenníka. Revízia vznikne podľa §7.2.

Zákazka sa nemení: jej modul ostáva na svojej revízii a voľba v nej ostane ako vlastná. Oznam: „Uložené do
Správy – ponúkne sa v ďalších zákazkách.“ Rozpočtár odkaz nevidí, jeho voľba patrí iba zákazke (rozhodnutie 4).

---

## 8. Existujúce zákazky a prechod

### 8.1 Pravidlo (rozhodnutie 3)

**Modul s definíciou má vždy nové ovládanie.** Riadky bez `konfigKluc` sú „Pôvodné položky“ (§6.3), rátajú sa do
súčtu a upravujú sa v tabuľkovom pohľade. Klasický režim ani „Prepnúť“ pre modul s definíciou neexistuje.

Dôsledky:
- **Vzorová zákazka** a všetky dnešné zákazky s položkami v module 01 (aj kópie zo vzoru, z Excelu a zo sprievodcu)
  sa otvoria v novom ovládaní so skupinou „Pôvodné položky (51) · …“.
  - Dáta sa tým **nemenia**: kým nikto neklikne, modul nemá voľby a jeho riadky, súčty, verzie, porovnanie aj vydané
    ponuky ostávajú presné.
  - Prvý klik zapíše voľby (`konfig.nastav`). Je to jedno Vrátiť.
  - Pôvodné položky sa nemažú samy a neprevádzajú sa odhadom. Používateľ ich odoberie po jednej alebo „Odobrať všetky“.
  - Automatický prevod riadkov na voľby je odložený (§9.4), lebo miestnosti by bolo treba hádať.
- **Odoslaná (zamknutá) verzia** s pôvodnými položkami sa ukáže v novom ovládaní iba na čítanie: Rozpočet naživo
  so skupinou „Pôvodné položky“ a prázdne dlaždice bez ovládania. Nič sa nezapisuje.
- **Nová prázdna zákazka** má modul 01 rovno v novom ovládaní. Zakladanie zákazky sa mení iba o miestnosti
  s príznakom „v novej zákazke“ (§6.4).
- **AI sprievodca** (`/novy`) ďalej kopíruje riadky zo vzoru. V module 01 sa z nich stanú pôvodné položky.
  Generovanie volieb sprievodcom je odložené.

### 8.2 Testy E2E a dátová príprava

- Globálna príprava (`e2e/priprava/globalna-priprava.ts`) spustí `seedVzorovejZakazky` aj `naplnSpravu`. V testovacej
  DB tak bude definícia 01 aj 7 miestností vzoru.
- **Všetky E2E starého skladania nad modulom `stavba-praca`** (na kópii vzoru aj na prázdnej zákazke) prestanú
  vidieť tabuľku. Presunú sa na modul bez definície, **nemažú sa** a správanie, ktoré overujú, musí ostať pokryté.
- **Cieľový modul:** odporúčam `podlaha` (05 Podlaha).
  - Má úvodnú zostavu „Laminátová podlaha – materiál“ s pravidlom z výmery `podlaha_laminat` × 1,1 a položky v m².
  - **[Narazí na kód]** Väzby na výmery má vo vzore iba modul 01 (`VAZBY_STAVBY` v `lib/import/vzor.ts`).
    Testy väzieb si preto väzbu pripravia samy: pomocníkmi `zalozPolozkuCennika` s predvolenou väzbou
    a `pridajVymeru` (`e2e/priprava/k4-skladanie.ts`) alebo čipom „z výmery“.
- **Dotknuté súbory** (výskyt `stavba-praca`):
  - `e2e/k4-skladanie`, `k4-tabulka`, `k4-drot`, `k4-cesta`, `k4-ponuka`, `k4-export`, `k4-asistent`,
    `k4-bezpecnost`, `k4-krok1`, `k4-ram`, `k4-vymery`, `k4-ucet`;
  - `e2e/priprava/k4-ponuka.ts`.

  Nie každý výskyt overuje tabuľku: Ponuka, export a rám môžu ostať na module 01, ak im stačia sumy a odkazy.
  Rozhodne agent C podľa toho, čo test naozaj overuje. Zoznam s návrhom spíše agent B1.

### 8.3 Naplnenie definície 01 a cenníka pri nasadení (seed, idempotentne)

Nová funkcia `naplnDefinicie(tx)` v `lib/data/jadro/definicie-seed.ts` sa volá na konci `naplnSpravu`
(`scripts/db/napln-spravu.ts`, deploy ju spúšťa po `db:seed`). Postup:

1. **Ak má `stavba-praca` už nejakú revíziu, nerobí nič** (aj keby ju Admin medzičasom zmenil).
2. **Položky cenníka:**
   - zdrojová definícia je verzovaný súbor `lib/data/jadro/definicie/stavba-praca.ts` (§3.7 a zvyšok ukážky),
     kde sa na položky odkazuje **názvom** dvoma spôsobmi:
     - `kat('Pokládka dlažby 60 x 60cm')` – položka musí existovať;
     - `novaKat('Pokládka dlažby – formát do 90 cm', { mj, sekcia, prikladPredaj: '46' })` – nová položka pre voľbu
       z ukážky;
   - seed ich dohľadá v `katalog_polozka` (`modul_kod = 'stavba-praca'`, presná zhoda názvu, aktívne);
   - chýbajúce `novaKat` založí v sekcii kroku.
3. **Ceny nových položiek:** dostanú cenu z ukážky prepočítanú na nákup pri prirážke 20 % a zaokrúhlenú na
   centy, so zdrojom `rucne` a `zdroj_popis = 'Príklad z ukážky konfigurátora – overte'`. Rozhranie pri takejto cene
   ukáže štítok „príklad“, kým Admin nezadá novú cenu (rozhodnutie 2).

   Nové položky:

   | Oblasť | Položky |
   |---|---|
   | Pokládka dlažby | formát do 30 / do 90 / do 120 / nad 120 cm |
   | Montáž obkladu a špárovanie | formát do 60 cm; špárovanie obkladu – ostatné formáty |
   | Sokel z dlažby | 1 položka |
   | Demontáž priečky | do 15 / do 30 cm |
   | Murovanie | 75 / 125 / 150 mm |
   | Nivelizácia | do 5 / do 10 mm |
   | Pokládka podlahy | vinyl / drevená |

4. **Rozpor názvov:** chýbajúcu položku `kat(…)` (napr. premenovanú) seed **nezaloží znova**. Zapíše hlásenie
   do výstupu `naplnSpravu` a príslušná voľba ostane bez ceny („bez ceny“, doplní sa v cenníku).
5. **Uloženie:**
   - vloží `konfigurator_definicia` (revízia 1), nastaví `nastavenie_modulu.definicia_id` (riadok založí, ak nie je);
   - doplní **značky šablón miestností**, ale iba prázdne. Návrh: Kúpeľňa → `mokra`, `kupelna`; WC → `mokra`;
     Kuchyňa → `kuchyna`; Balkón → `vonkajsia`; izby, kuchyňa, kúpeľňa a WC → `izba`;
   - chýbajúce šablóny Obývačka … Balkón s rozmermi z ukážky (`MI_RYCHLE`) doplní **iba ak číselník neobsahuje
     daný názov**, s príznakom „v novej zákazke“ = nie;
   - audit `sprava.naplnenie`, zdroj `system`, ako dnes.
6. **Miestnosti vzorovej zákazky** (rozhodnutie 4):
   - do poslednej verzie vzoru (`VZOR_ZAKAZKA_ID`) vloží **7 miestností z ukážky** (`VZOR` v predlohe: rozmery,
     výška 2,6, dvere, okná, značky podľa šablóny, kódy `m1` – `m7`);
   - iba ak je verzia rozpracovaná a **nemá žiadnu miestnosť** (dnes ich vzor nemá – import Excelu miestnosti nezakladá,
     píše ich iba do `udaje.miestnost`);
   - súčty vzoru sa nemenia, lebo modul 01 vzoru nemá voľby, kým naň niekto neklikne;
   - audit zdroj `system`.
7. **Overenie seedu:** test `*.db.test.ts` – dvakrát spustený seed dá ten istý stav (aj miestnosti vzoru), definícia
   prejde `overDefiniciu` a generátor nad VZOR miestnosťami dá kontrolné sumy z §4.3.

---

## 9. Postup stavby

### 9.1 Fáza A – základ (jeden agent, zlučuje sa pred fázou B)

Vlastní: `lib/kalkulacia/**`, `lib/operacie/**`, `lib/db/schema/**`, `lib/db/migracie/0013*`,
`lib/data/jadro/{prevod,riadky,ukladanie,zakazky,definicie,definicie-seed}.ts`, `lib/data/jadro/definicie/**`,
`lib/konfigurator/dynamicky/{definicia,zosuladenie,overenie}.ts`, `lib/data/rozpocet.ts` (definície do
`AktivnyRozpocet`), literály `Rozpocet` v testoch.

1. Typy a zod (§2.3, §3, §3.8), `KontrolaSchem`, predvolené hodnoty v pomocníkoch, migrácia 0013, drizzle schéma.
2. Načítanie a ukladanie miestností, `konfig` a `konfigKluc` (prevod, riadky, `zapisZmeny`, audit po dlaždiciach),
   kópia verzie (test: voľby, kódy miestností, `konfig_kluc` a `vypocet_miestnosti` prežijú `novaVerziaDb`).
3. Operácie `miestnost.*` a `konfig.nastav` + inverzie + `entity.ts` (100 % pokrytie).
4. Generátor a engine: `miestnosti`, `ceny`, `podmienky`, `nazov`, `generuj`, `odhad`, `sucetRiadkov`,
   `nakupZPredaja` (100 % pokrytie, zlaté sumy §4.3).
5. Zosúladenie a strážca v `ulozDavkuDb`, plus overenie `definiciaId`.
6. Definícia 01 (celá ukážka) ako dáta, seed (§8.3 vrátane miestností vzoru a šablón), `overDefiniciu`.
7. Miestnosti „v novej zákazke“ pri založení (`sablonaNovejZakazkyDb`, `prazdnyRozpocet`).
8. Server: `cennikDefinicie`, `definiciaModulu` (čítanie pre stránku).

**Testy:**
- jednotkové:
  - generátor, operácie (vrátane `aplikuj.test.ts`, `nahodne.test.ts` s novými operáciami);
  - zosúladenie: idempotencia – zosúladenie hneď po zosúladení dá 0 operácií; zachovanie id; nová sekcia;
- DB (`*.db.test.ts`):
  - uloženie dávky s voľbami;
  - strážca odmietne `polozka.uprav` na generovanom riadku a falošný `konfigKluc`;
  - konflikt dvoch používateľov;
  - kópia verzie;
  - trigger nemennosti revízie;
  - seed.
- `typecheck`, `lint`, `test` zelené.

**Rozsah:** veľký – približne 3 000 riadkov kódu a 2 000 riadkov testov.

### 9.2 Fáza B – súbežne (štyria agenti, každý vlastní svoje súbory)

| Balík | Vlastní (iba on mení) | Obsah | Testy | Rozsah |
|---|---|---|---|---|
| **B1 Skladanie dynamické** | `components/modul/dynamicky/**`, `components/ui/{Volba,Prepinac}.tsx` (+ export v `index.ts`, nové ikony v `Icon.tsx`), `lib/konfigurator/dynamicky/{akcie,pohlad}.ts`, jedna vetva v `components/modul/KonfiguratorModulu.tsx`, `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` | celé §6.1 – §6.3, §6.5 v module (skoky, ⋯), Pôvodné položky (§6.3, §8.1), zvýraznenie zmeny a pravidlo do `docs/VZHLAD-B.md` §6, odkaz „Uložiť do Správy“ (volá akciu B3) | jednotkové `akcie`/`pohlad` (prechody volieb, presun podlahovej miestnosti, texty); RTL testy prvkov `Volba`, `Prepinac`; zoznam E2E, ktoré treba presunúť | veľký (~2 500 r.) |
| **B2 Miestnosti** | `components/vymery/MiestnostiZakazky.tsx`, `components/miestnosti/EditorMiestnosti.tsx` (kontrakt §6.4), `app/(rozpocet)/vymery/page.tsx`, `components/sprava/ciselniky/Miestnosti.tsx`, `lib/data/sprava/ciselniky.ts` (šablóna), `lib/sprava/akcie-miestnosti.ts`, výpočet plôch v Nastaveniach | §6.4, §7.3 | jednotkové (pridanie zo šablóny, kódy miestností, značky); DB test šablóny a nastavení | stredný (~1 000 r.) |
| **B3 Správa – editor definície** | `components/sprava/konfiguratory/definicia/**`, `zalozky.ts`, `NastaveniaKonfiguratora.tsx` (iba registrácia záložky), `app/(rozpocet)/sprava/konfiguratory/[kod]/page.tsx`, `lib/sprava/akcie-definicie.ts`, `lib/data/sprava/definicie.ts`, história (`lib/data/sprava/historia.ts`, `components/sprava/historia/popisy.ts`) | §7.1, §7.2, §7.4 (server aj DB) | jednotkové formulárov (ako `formular.test.ts`); DB: copy-on-write revízie, zamykanie, audit, `ulozVolbuDoSpravy` | veľký (~2 000 r.) |
| **B4 Integrácie** | `components/modul/TabulkaKonfiguratora.tsx` + `ItemRow`/`ItemCell` (iba na čítanie pre generované), `lib/konfigurator/skoky.ts`, `components/ponuka/KontrolaPonuky.tsx` (skok), `lib/paleta.ts`, `lib/ai/{kontext,nastroje,suvislosti}.ts` | §6.5 mimo modulu, §5.4 AI | jednotkové (paleta, skoky, AI filter – `nastroje.test.ts`, `kontext.test.ts`); DB: AI návrh na generovaný riadok odmietnutý | stredný (~800 r.) |

Každý balík B napíše aj jeden krátky E2E test svojej obrazovky:
- B1 `e2e/k7-skladanie.spec.ts`: dlaždica, výskyt, parameter, súčasť, Vrátiť;
- B2 `e2e/k7-miestnosti.spec.ts`;
- B3 `e2e/k7-sprava-definicia.spec.ts`;
- B4 dopíše skoky do existujúcich `k4-tabulka` a `k4-ponuka`.

axe každý balík spúšťa nad svojimi obrazovkami skriptami z kola k5 (§9.3), bez novej závislosti.

Pravidlá súbežnosti:
- `lib/sprava/akcie.ts` nikto nemení, nové akcie sú v nových súboroch.
- `KonfiguratorModulu.tsx` mení iba B1, `NastaveniaKonfiguratora.tsx` iba B3.
- `components/ui` mení iba B1. Ak B3 potrebuje `Volba`, počká na ňu alebo použije `Segmented`.
- B1 a B2 sa stretnú na kontrakte `EditorMiestnosti`. B1 do zlúčenia B2 použije jednoduchú náhradu s tými istými
  props.

### 9.3 Fáza C – záverečný agent

1. **E2E** (`e2e/k7-*.spec.ts`, port 3320 – 3329):
   - prázdna zákazka → miestnosti v kroku 2 → modul 01: rýchly štart „Kompletná rekonštrukcia“ (30 riadkov, 2 bez
     ceny) → doplnenie ceny skokom → dlažba v dvoch výskytoch s presunom miestnosti a Vrátiť → obklad + maľba
     s odpočtom → Ponuka (PDF, XLSX, náhľad bez interných údajov);
   - nová verzia a porovnanie (žiadne „nové/odstránené“ pri nezmenených voľbách);
   - Čitateľ iba číta;
   - vzorová zákazka: modul 01 v novom ovládaní s „Pôvodné položky (51)“ → prvá dlaždica → Odobrať všetky → Vrátiť;
   - Admin: vlastná voľba → Uložiť do Správy → nová zákazka ju ponúkne, stará sa nezmenila;
   - Správa: úprava voľby a ceny cez odkaz do cenníka.
2. **Presun dotknutých E2E** starého skladania z modulu 01 na modul bez definície (§8.2) a celá sada zelená pri
   troch šírkach (`desk-1440`, `lap-1024`, `mobil-390`).
3. **axe (rozhodnutie 6):** žiadna nová závislosť.
   - Skripty z kola k5 (`axe-*.mjs`, axe-core zo pracovného priečinka `kontrola/node_modules`) upravené na nové obrazovky:
     modul 01 s dialógmi a rozpočtom, krok 2, editor Správy a šablóna miestností.
   - Šírky 1440 a 390 svetlý aj tmavý, 1024 svetlý.
4. **Dokumentácia:**
   - poznámka v `docs/KONCEPT-3.md` §4.3 a §4.4 a `docs/VZHLAD-B.md` §4.4 (odkaz sem);
   - návody `docs/moduly/stavba.md`, `navod.md`, `navod-sprava.md`;
   - `docs/sprava-rozhranie.md`.
5. **Prechod očami používateľa** oproti ukážke a snímkam (vedľa seba). Zoznam rozdielov s dôvodom (§6.2). Výkon
   (generovanie pri písaní bez sekania na 7 miestnostiach a kompletnej rekonštrukcii). Mŕtvy kód.

**Rozsah:** stredný.

### 9.4 Riziká a čo zjednodušiť alebo odložiť

**Riziká:**
- **Nezhoda klient ↔ server v strážcovi.** Rovnaký kód, formátovanie bez `Intl`, decimal.js, test „dvakrát to isté“
  a náhodné testy. Pri chybe strážca radšej odmietne, ako by uložil nekonzistentný stav.
- **Zásah do domény (`Rozpocet`).** Mechanické úpravy literálov (~33 súborov) robí jeden agent vo fáze A.
- **Ceny „príklad“ v ostrom cenníku.** Viditeľný štítok „príklad – overte“ (rozhodnutie 2), kým Admin nezadá cenu.
- **Objem auditu.** Audit volieb po dlaždiciach (§2.4).
- **E2E na module 01.** Po zlúčení B1 prestane modul 01 ukazovať tabuľku aj vo vzore, takže dotknutých testov je viac
  (§8.2). Presun robí C, medzi B a C sa celá sada nespúšťa ako brána.
- **Dvojité položky vo vzore.** Kto na vzore klikne dlaždice a neodoberie pôvodné položky, má prácu v súčte dvakrát.
  Je to zámer (rozhodnutie 3): skupina je viditeľná so sumou a „Odobrať všetky“ je jeden klik.
- **Zložitosť editora Správy.** Formuláre nad konečnou množinou pravidiel, nijaký „voľný JSON“. Ak sa termín
  nestihne, B3 dodá najprv Kroky, Dlaždice (základ, parametre, voľby ↔ cenník, súčasti) a odporúčania, a rýchle
  štarty a odpočty v druhom kroku. Definícia 01 zo seedu funguje aj bez nich.

**Odložiť na ďalšie vydanie** (s dôvodom):
- **Aktualizácia zákazky na novšiu revíziu definície** („Použiť novú podobu“). Vyžaduje mapovanie zaniknutých
  volieb, prvé vydanie drží pravidlo „zákazka sa nemení“.
- **Automatický prevod klasických riadkov na voľby a voľby zo sprievodcu a AI.** Miestnosti by sa hádali, AI
  návrh volieb potrebuje nové nástroje. *Stav po kole k11:* voľby z AI sú postavené (nástroj `navrhni_prace`, iba
  pridanie – §5.4); prevod klasických riadkov, voľby zo sprievodcu a zmena či odobratie existujúcich prác príkazom
  ostávajú odložené.
- **„Uložiť výber ako rýchly štart“ zo zákazky** – rýchle štarty sa zatiaľ tvoria v Správe.
- **„Vytvoriť dlaždice z cenníka“** pre ďalšie konfigurátory – ide sa po jednom, druhý konfigurátor bude mať vlastné
  kolo.
- **Posuvník ručného množstva, animácia sumy, nábehy, toast** (§6.2) – pravidlá projektu. Zvýraznenie zmeny
  ostáva (rozhodnutie 7).

---

## 10. Otázky – rozhodnuté 14. 11. 2026

| # | Otázka | Rozhodnutie | Kde v texte |
|---|---|---|---|
| 1 | Čo sa píše do poľa „Cena“ | predaj / MJ; nákup z cenníka × príplatok, inak `nakupZPredaja` uložený v prepise; s internými údajmi aj pole nákupu | §3.6 |
| 2 | Ceny nových volieb pri nasadení (16 položiek cenníka) | ceny z ukážky prepočítané na nákup, štítok „príklad – overte“ | §8.3 |
| 3 | Zákazky s položkami v module 01 | **modul s definíciou má vždy nové ovládanie**, riadky bez volieb sú „Pôvodné položky (N) · suma“; E2E sa presunú | §6.1, §6.3, §8.1, §8.2 |
| 4 | Miestnosti novej zákazky | bez miestností, čipy zo šablóny, príznak „v novej zákazke“ (predvolene žiadna); vzor dostane 7 miestností z ukážky | §6.4, §8.3 |
| 5 | Zmena definície v Správe | pevná revízia; „Použiť novú podobu“ v ďalšom vydaní | §7.2, §9.4 |
| 6 | axe | bez novej závislosti, skripty z kola k5 | §9.3 |
| 7 | Pohyb z ukážky | animácia sumy a druhé hlavné tlačidlo nie; zvýraznenie zmeny áno | §6.2 |
| 8 | Poznámky a výkres pri generovanom riadku | áno | §4.2 |

---

## 11. Odchýlky od návrhu pri stavbe (fáza A, 14. 11. 2026)

Najmenšie úpravy, ktoré si vyžiadal skutočný kód alebo dáta. Podklad pre balíky B je v správe agenta základu.

| # | Miesto | Odchýlka | Prečo |
|---|---|---|---|
| 1 | §2.2 migrácia | `miestnost.poradie` je `double precision` (bolo `integer`) | `miestnost.pridaj { za }` vkladá medzi susedov (desatinné poradie) ako výmery a sekcie |
| 2 | §3.8 `ceny` | `SnimkaCeny = { nakupMj, cennikovaCena, rabat, platnostOd: string \| null, priklad: boolean }` | položka bez ceny nemá dátum; štítok „príklad“ (rozhodnutie 2) vidí aj Čitateľ, ktorý cenník nedostane |
| 3 | §3.3 `PravidloRozsahu` | pásmo má `katalog: Uuid \| null` | chýbajúca položka `kat(…)` pri seede = pásmo bez ceny (§8.3 bod 4) |
| 4 | §3.4 názov | miestnosti v názve a rozpise sú v poradí miestností verzie, nie v poradí kliknutí; „A, B a 3 ďalšie“ s bežnou medzerou | stabilný názov bez ohľadu na poradie klikania; presná zhoda s textom ukážky |
| 5 | §3.8, §3.6 | cena vlastnej voľby a „Vlastnej práce“ je prepis (`<dlazdica>.<parameter>.<volba>`, `<dlazdica>`), zdroj ceny „vlastna“; vlastná práca môže mať `katalog` | jedno miesto pre ceny zadané v zákazke |
| 6 | §5.2 | `operacieKonfiguratora(r, definicie, zmena, noveId, { ceny? })` – snímka cien sa pri zmene volieb ustáli na položky používané výskytmi zapnutých dlaždíc (aj pri množstve 0), chýbajúce sa doplnia z cenníka definície | snímka nesmie stratiť cenu, keď množstvo dočasne klesne na 0 (miestnosť odobratá a vrátená) |
| 7 | §5.3 | strážca kontroluje moduly, ktorých sa dávka dotkla (voľby, miestnosti pri moduloch s voľbami, generované riadky, aj modul bez volieb pri falošnom `konfigKluc`); porovnáva všetky polia, ktoré určuje generátor (`POLIA_GENEROVANE`, aj dodávateľ, väzba, údaje) | úprava pôvodnej položky nespúšťa generátor; prísnejšie porovnanie |
| 8 | §6.5 skoky | `cielPolozky(rozpocet, kod, polozkaId, { definicie?, pole? })` | krok výskytu je v definícii |
| 9 | §2.2 poznámky | `zalozZakazkuSRozpoctom` berie `vypocet_miestnosti` vždy z Nastavení (prázdna zákazka, import, sprievodca) | „pri založení sa skopíruje nastavenie“ platí pre každú novú zákazku |
| 10 | §9.1 | jedna vetva v `components/modul/KonfiguratorKontext.tsx`: žiadosť `vyskyt` tabuľkové skladanie ignoruje | nový variant `ZiadostKonfiguratora` by inak neprešiel typecheckom |
| 11 | §8.3 značky | Obývačka dostala aj značku `obyvacka` (rýchly štart: farebná stena), Kúpeľňa a WC aj `izba` (návrh dverí „podľa miestností“ = 6 ako v ukážke); kódy nových šablón sú z názvu (`obyvacka`, `detska-izba` …) | ukážka hľadá obývačku a izby podľa názvu – v dátach to robia značky |
| 12 | §4.1 | výstup generátora má aj chyby `neznamaDlazdica`, `neznamyKrok`, `duplicitnyVyskyt`; `VysledokVyskytu` nesie rozpis, cenu s pôvodom, súčasti aj vypnuté (s množstvom) a krátky popis | rozhranie (B1) nič nepočíta samo |

## 12. Kolo k25 – nové polia definície a obsah 01

Pripomienky zadávateľa z 1. 12. 2026 (`docs/KOLO-K25.md`). Nové **voliteľné** polia definície (definícia bez nich dáva
bajtovo rovnaký výstup, snímky výstupu a zlaté sady sa nezmenili):

- **číselný parameter s rozsahom a návrhmi** (`ParameterCislo.min`, `max`, `navrhy` – R5): v zákazke „Hrúbka [5] cm ·
  3 – 8 cm“ s čipmi návrhov; mimo rozsahu sa ráta so zadaným číslom, pri poli veta „Hrúbka 10 cm je mimo 3 – 8 cm –
  overte.“ a bod v Kontrole pred odoslaním aj v paneli Agent (`suvislostiRozsahu`, kľúč `…:mimoRozsahu`) – nič sa
  neblokuje; editor „Najmenej · Najviac · Predvolená“ a „Návrhy pri poli“;
- **polia pri každej dlaždici (R8)** – počet na jednotku, rezerva a balenie súčasti, „Iba pri voľbe“, pásma pri veciach
  sú v editore pod „Ďalšie možnosti“ pri každej dlaždici, kde ich jadro ráta (`docs/KOLO-K25.md`
  §3 B2); balenie voľby a rezerva výskytu ostávajú iba pri kartách (05 / 09).

**Obsah 01 po doplnení k25** (revízia N + 1 v ostrej, `lib/data/jadro/doplnenie/k25.ts`): krok Murovanie a omietky –
dlaždice **Poter** (hrúbka 3 – 8 cm, predvolená 5 cm, návrhy) a **Omietka jadrová** (hrúbka v mm), nové voľby murovanej
priečky YTONG 30 / 37,5 cm a výrobca **Porfix** (hrúbka priečky sa ukáže aj pri ňom); položky cenníka Zhotovenie
cementového poteru, Jadrová omietka stien, Murovanie do hrúbky 300 / 375 mm s cenou „príklad“ (predaj 10 / 14 / 26 /
30 €). Materiál k nim ráta 02 (`docs/KONFIGURATOR-MATERIAL.md` §13).
