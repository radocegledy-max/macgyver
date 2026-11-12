# Koncept 2 – konfigurátor, ktorý skladá ponuku z cenníka

Stav k 12. 11. 2026 večer. Zadávateľ po otvorení aplikácie: „každá jedna sekcia má byť plne interaktívny konfigurátor,
ktorý má byť maximálne intuitívny a generovať ponuky“ a „majú tam byť cenníky, číselníky, administrácia, evidencia
zákaziek, nastavenia“. To, čo je nasadené (mriežka riadkov naimportovaných z Excelu, do ktorej sa píše), označil za
nepoužiteľné. Tento dokument je záväzné zadanie pre nápravu. Kde sa bije so staršími rozhodnutiami v `ANALYZA.md`,
platí tento dokument.

## 1. Čo je zle na dnešnom stave

- Modul je **tabuľka**: rozpočtár v prázdnej zákazke musí založiť sekciu, pridať riadok a ručne vypísať názov, MJ,
  množstvo a cenu. Nič sa nevyberá, nič sa neskladá.
- **Cenník nemá obrazovku.** Tabuľky `katalog_polozka` (349), `katalog_cena` (282) a `dodavatel` (27) existujú, používa
  ich iba AI. Staršie zadanie (staršie zadanie, r. 40) pritom menuje obrazovky
  „Katalóg a cenník, Dodávatelia“.
- **Číselníky neexistujú** (merné jednotky, miestnosti, sekcie konfigurátorov), miestnosti zákazky nemajú UI.
- **Správa** je roztrúsená: Nastavenia a Používatelia nie sú ani v hlavnej navigácii.
- **Ponuka** sa generuje dvoma nenápadnými odkazmi na konci Zhrnutia.

## 2. Cieľ

Rozpočtár **vyberá, nepíše**. V každom z 18 konfigurátorov prejde sekcie ako kroky, v každej si z cenníka firmy
nakliká položky, množstvo sa predvyplní z výmer a miestností, suma beží naživo a na konci je ponuka pre klienta.
Všetko, z čoho vyberá, spravuje firma v časti Správa. Tabuľka ostáva ako druhý pohľad na jemné doladenie.

Vzhľad: výhradne dizajnový systém aplikácie (`docs/dizajn/artboardy/`, `app/globals.css`) – tie isté karty, čipy,
tlačidlá, farby skupín, písma a animácie. Žiadne nové farby ani cudzie komponenty. Nové obrazovky nemajú artboard,
skladajú sa z existujúcich prvkov tak, aby pôsobili ako súčasť toho istého produktu.

## 3. Konfigurátor (každý z 18 modulov)

Prepínač v lište modulu: **Konfigurátor** (predvolený) · **Tabuľka** (dnešná mriežka) · **Pre klienta** (dnešný
náhľad). Čitateľ vidí Konfigurátor iba na čítanie.

### 3.1 Rozloženie

- **Kroky = sekcie** (vľavo od 1 024 px, pod 1 024 px vodorovný pás): názov, počet vybraných položiek, suma sekcie,
  stav (prázdna / vybrané / upozornenie). Sekcie zákazky + šablónové sekcie modulu, ktoré zákazka ešte nemá (pridajú
  sa pri prvom výbere). „Pridať sekciu“ ostáva.
- **Výber z cenníka** (stred): položky cenníka pre modul a zvolenú sekciu ako riadky-karty – názov, tichý riadok údajov
  (výrobca, rozmer, kód, miestnosť sa nevypĺňa z cenníka), MJ, **predajná cena / MJ** (nákup a prirážka iba interne,
  menším písmom), dodávateľ ako čip. Hľadanie nad zoznamom (názov, kód, výrobca; hľadá v celom cenníku modulu, nie iba
  v sekcii), filter dodávateľa.
  - Nevybraná položka: tlačidlo **Pridať**. Vybraná: **stepper množstva** (− / pole / +), MJ a suma riadku; pri
    plošných a dĺžkových MJ (m², m, bm) výber **„z výmery“** (výmery zákazky s hodnotou) – naviazané množstvo je čip.
    Množstvo 0 alebo tlačidlo „Odobrať“ položku z ponuky vyradí.
  - Jedna položka cenníka môže byť v zákazke viackrát (napr. v rôznych miestnostiach): „Pridať ďalšiu“.
  - Vybraná položka má rozbalenie **Podrobnosti** = dnešný detail riadku (režim ceny, údaje, miestnosť, poznámka,
    presun, odstránenie) – ten istý komponent.
  - Položky, ktoré sú v zákazke, ale nie sú z cenníka (import, AI, ručné), sú v sekcii hore ako vybrané s označením
    „mimo cenníka“ a akciou **Uložiť do cenníka**.
  - **Vlastná položka** (mimo cenníka): pole s našepkávaním z cenníka celej firmy; ak nič nesedí, „Pridať ako novú
    položku“ (názov, MJ, cena) s voľbou „uložiť aj do cenníka“.
- **Súhrn konfigurátora** (vpravo od 1 280 px, inak lepkavý pás dole): predaj, náklad, zisk, prirážka modulu
  (posuvník), počet položiek, upozornenia (bez ceny, bez množstva) s preskokom, tlačidlo **Ponuka pre klienta**.
- **Prázdny konfigurátor** (nová zákazka): žiadna prázdna plocha – hneď kroky zo šablóny sekcií a cenník prvej sekcie;
  nad tým jedna veta, čo robiť. Ak modul nemá v cenníku nič: veta + odkaz „Doplniť cenník“ (admin) a vlastná položka.

### 3.2 Pravidlá

- Pridanie položky z cenníka = operácia `polozka.pridaj` (prípadne `sekcia.pridaj` v tej istej dávke): predmet, MJ,
  údaje, dodávateľ a cena z **aktuálnej ceny cenníka** (posledná `katalog_cena` s `platnost_od` ≤ dnes) – má
  `cennikova_cena` → režim `list` s rabatom; inak `nakup_mj` → režim `inherit`; nemá cenu → položka „bez ceny“.
  `katalog_polozka_id` sa zapíše do položky (stĺpec existuje).
- Množstvo: predvolené z cenníka (`predvolene_mnozstvo`, inak 1); ak má položka cenníka `predvolena_vazba` a zákazka
  takú výmeru má, naviaže sa.
- Všetko je operácia z `lib/operacie` (Späť funguje, AuditLog, kontrola verzií). Peniaze počíta `lib/kalkulacia`.
- Klient nikdy nedostane nákup, prirážku, zisk, dodávateľa ani internú poznámku (R40 platí).
- Cena v cenníku sa zmenou v zákazke nemení; „Uložiť do cenníka“ / „Aktualizovať cenník touto cenou“ je výslovná akcia.

## 4. Správa (nová časť, v hlavnej navigácii „Správa“)

Jedna časť s bočnou navigáciou. Zapisovať smie Admin; Rozpočtár cenník, dodávateľov a číselníky vidí (číta), ostatné
nie. Rozpočtár smie z konfigurátora uložiť položku alebo cenu do cenníka; história cien ostáva. Čitateľ Správu nevidí.

| Obrazovka | Obsah |
|---|---|
| **Cenník** | Položky podľa konfigurátora a sekcie. Stĺpce: názov, MJ, nákup / MJ, cenníková cena a rabat, predaj / MJ (pri predvolenej prirážke modulu), dodávateľ, výrobca, kód, platí od. Hľadanie, filtre (konfigurátor, sekcia, dodávateľ, bez ceny, archivované). Pridať, upraviť (panel), archivovať / obnoviť, duplikovať. **Nová cena** s dátumom platnosti; **história cien** položky. Hromadne: zmena ceny o % pre výber, presun do sekcie. **Import** z XLSX / CSV s náhľadom (nové / zmenené / bez zmeny) a **export**. Pri položke „použitá v N zákazkách“. |
| **Dodávatelia** | Názov, IČO, kontakt, e-mail, telefón, web, poznámka, aktívny; počet položiek cenníka; zoznam jeho položiek. |
| **Číselníky** | **Merné jednotky** (značka, názov, poradie, aktívna). **Sekcie konfigurátorov** (šablóna sekcií pre každý z 18 modulov, poradie). **Miestnosti** (šablóna kódov a názvov, napr. 1.01 Chodba). |
| **Konfigurátory** | 18 konfigurátorov: predvolená prirážka, zapnutý v novej zákazke, poradie a skrytie dlaždice. |
| **Používatelia** | dnešná obrazovka (presun). |
| **Firma a ponuka** | dnešné Nastavenia: údaje firmy, logo, sadzba DPH, prirážky, texty ponuky (úvod, záver, platnosť dní). |
| **AI** | dnešné nastavenia a spotreba AI. |
| **História zmien** | AuditLog: kto, kedy, čo, stará → nová hodnota; filter zákazka / používateľ / obdobie. |

### Formát importu cenníka

Import (Správa → Cenník → Import) číta **XLSX** (prvý hárok s dátami) alebo **CSV** (UTF-8 aj Windows-1250,
oddeľovač `;`, `,` alebo tabulátor, desatinná čiarka aj bodka). Export dáva ten istý formát, takže sa dá
vyexportovať, upraviť a naimportovať späť. Implementácia a podrobnosti: `lib/data/sprava/import.ts`.

- **Hlavička** = prvý riadok s bunkou „Názov“ (riadky nad ňou sa preskočia). Stĺpce sa spoznajú podľa názvu bez
  ohľadu na diakritiku, veľkosť písmen a poradie: **Kód**, **Názov** (povinný), **Konfigurátor** (kód alebo názov
  modulu, napr. „Stavba – práca“), **Sekcia**, **MJ**, **Nákup / MJ**, **Cenníková cena**, **Rabat %**,
  **Platí od** (D. M. RRRR alebo RRRR-MM-DD, prázdne = dnes), **Dodávateľ** (názov; neznámy sa pri importe založí),
  **Výrobca**, **Materiál / popis**, **Typ**, **Orientácia**, **Rozmer**, **Kód produktu**, **Profesia**, **Popis**,
  **Predvolené množstvo**, **Väzba na výmeru** (kód výmery, napr. `steny`), **Interná poznámka**, **Aktívna**
  (áno / nie). Export pridáva stĺpce iba na čítanie (Predaj / MJ, Prirážka modulu %, Použitá v zákazkách) – import
  ich preskočí; iné neznáme stĺpce náhľad vypíše ako ignorované.
- **Párovanie** s cenníkom: **kód**, inak **názov + konfigurátor** (bez ohľadu na veľkosť písmen; pri viacerých
  zhodách aj MJ). Riadok bez zhody je **nová** položka (potrebuje konfigurátor).
- Stĺpec, ktorý v súbore **je**, je záväzný – prázdna bunka textu vymaže hodnotu; prázdny kód, konfigurátor a ceny
  znamenajú „bez zmeny“. Stĺpec, ktorý v súbore **nie je**, sa nemení.
- **Ceny**: zmenený nákup, cenníková cena alebo rabat = nový záznam histórie cien (zdroj `import`, platnosť zo stĺpca
  „Platí od“); história sa neprepisuje, rovnaká cena nový záznam nevytvorí.
- **Dodávatelia** sa párujú podľa názvu (bez ohľadu na veľkosť písmen a medzery). Dodávateľa, ktorý v Správe nie je,
  náhľad vypíše medzi **novými dodávateľmi** (názov, počet riadkov) a použitie importu ho založí v tej istej
  transakcii; riadok kvôli nemu chybný nie je.
- **Náhľad** ukáže nové, zmenené (s rozdielom stará → nová), bez zmeny a **chybné** riadky s dôvodom (iba naozaj
  neplatný údaj: chýba názov, neznámy konfigurátor, neplatné číslo či dátum, príliš dlhý text, kód dvakrát v súbore,
  nejednoznačný názov), upozornenia (MJ mimo číselníka, sekcia mimo šablóny) a nových dodávateľov. **Použitie**
  zapíše všetky platné riadky aj nových dodávateľov v jednej transakcii; chybné preskočí. Ak sa súbor alebo cenník od
  náhľadu zmenil, použitie odmietne a treba nový náhľad.

## 5. Evidencia zákaziek a ponuky

- **Zákazky**: tabuľka (číslo, názov, klient, adresa, stav, verzia, predaj bez DPH, zisk, posledná zmena – kto a
  kedy), hľadanie, filtre podľa stavu, zmena stavu (Rozpracovaná → Odoslaná → Schválená → Realizácia → Ukončená),
  archív. Detail zákazky: údaje klienta, verzie a ich porovnanie, **vydané ponuky**, miestnosti a výmery (odkaz).
- **Ponuka** (nová obrazovka zákazky, z hlavnej navigácie aj z konfigurátora): čo ponuka obsahuje (konfigurátory
  s predajom, zapnúť / vypnúť do ponuky), hlavička (klient, číslo ponuky, dátum, platnosť), texty (úvod, poznámky),
  náhľad tak, ako pôjde klientovi, a výrazné **Stiahnuť ponuku (PDF)**, **Rozpočet (XLSX)**, **Odoslať verziu**
  (uzamkne verziu). Zoznam už vydaných ponúk tejto zákazky (verzia, dátum, suma, kto).

## 6. Poradie práce

1. Základ: databáza, dátová vrstva a serverové akcie pre cenník, dodávateľov, číselníky a nastavenia konfigurátorov;
   naplnenie zo vzorovej zákazky (sekcie, údaje, MJ, miestnosti). Súbežne: rám Správy a navigácia, evidencia zákaziek,
   obrazovka Ponuka.
2. Obrazovky Správy (Cenník, Dodávatelia, Číselníky, Konfigurátory, História zmien) a pohľad Konfigurátor v module.
3. Kontrola celku (E2E, vzhľad 1440 / 1024 / 390 svetlý aj tmavý, prístupnosť), nasadenie.

Neskôr (nie teraz): balíky položiek s pravidlami množstva, výkresy s náhľadom PDF, načítanie ponuky dodávateľa z PDF
do cenníka, obrázky položiek cenníka.
