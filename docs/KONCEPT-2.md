# Koncept 2 – konfigurátor, ktorý skladá ponuku z cenníka

> **Koncept 3 (`docs/KONCEPT-3.md`, 13. 11. 2026) nahrádza rozhranie a cestu z tohto dokumentu** (rozcestník, tri pohľady konfigurátora, Zhrnutie, vzhľad z prototypu); dáta a pravidlá – cenník, Správa, výber z cenníka, zostavy, ponuka, verzie a vydaná ponuka – platia ďalej.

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
- **Cena z cenníka dodávateľa ako nákup (kolo k25 R3):** riadok z dlaždíc konfigurátora, ktorého definícia má
  `cennikAkoNakup: true` (po doplnení k25 02 Stavba – materiál), ide v režime `inherit` s nákupom = cenník × (1 − rabat)
  (na 4 miesta) a predaj = nákup × (1 + prirážka); cenníková cena a rabat ostanú iba v snímke ceny na zobrazenie
  („cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)“ pri „Zobraziť náklad a zisk“). Bez poľa
  ostáva režim `list` (predaj = cenníková cena, zisk = rabat). Vlastná položka z cenníka sa riadi pravidlom vyššie.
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
- **Ceny s DPH (kolo k25 R1):** cenník ostáva **bez DPH**. Voľba **„Ceny v súbore sú s DPH“** (pred výberom súboru aj
  v náhľade; predvolená podľa Správa → Ceny a prirážky „Cenníkové ceny dodávateľov zadávam: bez / s DPH“) prepočíta nákup
  aj cenníkovú cenu sadzbou z Nastavení (÷ 1,23, na 4 desatinné miesta) a náhľad ukáže obe ceny („2 riadky majú ceny
  s DPH – uložia sa bez DPH (÷ 1,23): Estrich: 4,10 € s DPH = 3,33 € bez DPH; …“). Stĺpec **„S DPH“** (áno / nie, aj
  „s DPH“ / „bez DPH“; aliasy „Cena je s DPH“, „Ceny sú s DPH“) má prednosť pred voľbou, prázdna bunka = voľba, iná
  hodnota = chybný riadok. Prepnutie voľby v náhľade náhľad prepočíta; použitie pošle tú istú voľbu (iná = konflikt
  odtlačku, treba nový náhľad). Export stĺpec „S DPH“ nemá (cenník je bez DPH) a súbor v tvare exportu (stĺpce iba
  z exportu, napr. „Predaj / MJ“) bez stĺpca „S DPH“ sa ani pri voľbe s DPH neprepočíta – poistka proti dvojitému
  prepočtu, náhľad to povie. Predaj v náhľade pri konfigurátore s cenou z cenníka ako nákupom (`cennikAkoNakup`, po
  doplnení k25 02 Stavba – materiál) je (cenník − rabat) × (1 + prirážka), ako v zákazke.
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

Neskôr (stav po kole k3, 13. 11. 2026):

- **Hotové:** balíky položiek s pravidlami množstva = **Zostavy** (Správa → Konfigurátory → Zostavy, pás a panel
  zostavy v konfigurátore s počtom a výmerami, „Uložiť výber ako zostavu“; návody `docs/moduly/navod.md` a
  `docs/moduly/navod-sprava.md`, rozhranie `docs/sprava-rozhranie.md`); **obrázky položiek cenníka** (nahratie
  v paneli položky, náhľady v cenníku, na kartách konfigurátora, v paneli zostavy a väčší náhľad).
- **Ostáva odložené:** výkresy s náhľadom PDF; **načítanie ponuky dodávateľa z PDF do cenníka cez AI** – vedome
  odložené: PDF dodávateľa môže niesť meno a adresu klienta, ktoré sa modelu podľa zadania neposielajú (PROMPT 6);
  **obrázky v ponuke pre klienta** (náhľad, PDF – dnes ich klient nedostane); **podmienené pravidlá zostáv** (napr.
  „iba ak zákazka má kúpeľňu“, odvodené výmery doplniteľné priamo v paneli). Počet zostáv (pole Počet – násobí pevné
  a cenníkové množstvá, výmery nie) je hotový.

## 7. Doplnenie po prvom nasadení Konceptu 2 (12. 11. 2026, 23:10 UTC)

Zadávateľ po otvorení nasadeného Konfigurátora: „ten rozcestník musí byť výber konfigurátora, žiadne ceny – nemá
význam tie ceny, keď vyberám typ konfigurátora … a komplet nastavenia chcem k tým cenám ku všetkému, proste
plnohodnotné konfigurátory“.

### 7.1 Rozcestník = výber konfigurátora

- Na rozcestníku **nie sú žiadne peniaze**: zmizne veľká suma zákazky, čipy (s DPH, zisk, prirážka, marža), pás
  „Rozdelenie sumy podľa skupín“, sumy a percentá pri skupinách, predaj a „% zákazky“ na dlaždici, stavy viazané na
  cenu („N bez ceny“), karta „Zostáva doriešiť“ a dlaždica Zhrnutie so sumou. Mini súčty v hornej lište sa na
  rozcestníku neukazujú (v konfigurátore, Zhrnutí a Ponuke ostávajú).
- Obrazovka: nadpis „Vyberte konfigurátor“, pod ním zákazka (číslo, názov) a jedna veta; hľadanie konfigurátora;
  skupiny s nadpisom; dlaždice.
- **Dlaždica:** obrázok, číslo, názov, krátky popis, čo sa v konfigurátore skladá (z nastavenia konfigurátora; ak
  popis nie je, prvé sekcie šablóny), tichý stav „Nič nevybrané“ / „N položiek v ponuke“. Žiadna suma. Klik otvorí
  konfigurátor (prechod dlaždica → konfigurátor ostáva).
- Na konci dve dlaždice-akcie bez súm: **Ponuka pre klienta** a **Zhrnutie**.
- Kontrola „čo treba doriešiť“ (bez ceny, bez množstva) je na obrazovke Ponuka („Kontrola pred odoslaním“) a
  v konfigurátore – na rozcestníku nie.
- Admin má na dlaždici tichú skratku „Nastaviť“ (→ nastavenia toho konfigurátora).

### 7.2 Kompletné nastavenia

- **Nastavenia konfigurátora** (`/sprava/konfiguratory/<kód>`, jedna stránka na konfigurátor): popis na dlaždici,
  zapnutý v novej zákazke, poradie a skrytie; **prirážka** (predvolená, minimálna); **kroky** (sekcie – pridať,
  premenovať, poradie); **položky a ceny** tohto konfigurátora (ten istý zoznam a panel ako Cenník, filtrovaný);
  **predvolené texty** novej zákazky: poznámky, termín, platobné podmienky (splátky v % s udalosťou).
- **Ceny a prirážky** (`/sprava/ceny`): predvolená a minimálna prirážka, prirážky všetkých konfigurátorov v jednej
  tabuľke, **rabaty dodávateľov** (predvolený rabat z cenníkovej ceny), sadzba DPH, upozornenie na starú cenu
  (cena staršia než N mesiacov sa v konfigurátore tichým štítkom označí).
- **Skratky z práce** (iba Admin): v konfigurátore „Nastavenia konfigurátora“, pri karte z cenníka „Upraviť
  v cenníku“ (otvorí panel položky v Cenníku).
- Nič, čo konfigurátor používa, nesmie byť natvrdo v kóde bez možnosti zmeny v Správe: názvy krokov, položky, ceny,
  prirážky, jednotky, miestnosti, texty ponuky, predvolené texty konfigurátorov.
