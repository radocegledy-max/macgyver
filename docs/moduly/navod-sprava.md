# Návod pre majiteľa a administrátora: nastavenie firmy

Všetko, z čoho rozpočtári skladajú ponuky, sa nastavuje v časti **Správa** (hlavná navigácia). Zapisuje iba Admin;
rozpočtár cenník, dodávateľov a číselníky iba číta, rola Len na čítanie Správu nevidí. Zmeny platia pre nové zákazky
a pre výber v konfigurátore – existujúce zákazky si svoje ceny a texty nechajú. Každú zmenu nájdete v **História zmien**.
Návod pre rozpočtára je v `docs/moduly/navod.md`.

## Firma a ponuka

- **Údaje firmy do PDF ponuky:** **Nahrať logo** (PNG, JPG alebo SVG do 512 kB), **Názov firmy**, **Adresa**, **IČO**,
  **DIČ**, **IČ DPH** → **Uložiť údaje firmy**. Kým údaj chýba, PDF ukazuje zástupný text (napr. [NÁZOV FIRMY]) – žltý
  rámik hore vymenuje, čo chýba, a Kontrola pred odoslaním na obrazovke Ponuka na to upozorní. **Ukážkové PDF** stiahne
  ponuku otvorenej zákazky.
- **Texty ponuky:** **Úvod** (nad položkami), **Záver** (pod súčtami) a **Platnosť ponuky** v dňoch → **Uložiť texty
  ponuky**. Prázdny text sa do ponuky nevypíše.
- Zmena údajov firmy, loga a textov platí pre rozpracované a nové verzie. **Už odoslané ponuky sa nezmenia** – každá si
  pri odoslaní uložila údaje firmy, logo, texty, platnosť a klienta, takže jej PDF je stále presne to, čo klient
  dostal. (Výnimka: ponuky odoslané pred 13. 11. 2026 tieto údaje uložené nemajú a ukazujú aktuálne.)

## Ceny a prirážky

- **Prirážky:** **Predvolená prirážka** (dostane každý konfigurátor bez vlastnej) a **Minimálna prirážka** (pod ňou
  konfigurátor a Ponuka upozornia, nič nezmenia) → **Uložiť spoločné prirážky**.
- **Prirážky konfigurátorov:** v tabuľke predvolená a minimálna prirážka každého konfigurátora; ukladá sa hneď po
  opustení poľa alebo Enter. Prázdne pole = spoločná hodnota. **Nastaviť** otvorí nastavenia konfigurátora.
- **DPH:** sadzba pre nové zákazky → **Uložiť DPH**.
- **Platnosť cien:** **Upozorniť na cenu staršiu než … mesiacov** (prázdne = vypnuté) → **Uložiť platnosť cien**.
  Položky so staršou cenou majú v konfigurátore štítok „cena z D. M. RRRR“.
- **Rabaty dodávateľov:** predvolený rabat z cenníkovej ceny (ukladá sa po opustení poľa). Predvyplní sa pri novej cene
  „Cenník a rabat“ a pri importe riadku bez rabatu.

## Cenník

- **Filtre:** **Aktívne / Bez ceny / Archív**, **Konfigurátor**, **Sekcia**, **Dodávateľ**, hľadanie názvu, kódu,
  výrobcu. Čísla pri filtroch hovoria, koľko položiek zostane.
- **Pridať položku:** **Názov položky**, **Konfigurátor**, **Sekcia** (krok), **MJ**, **Dodávateľ**, údaje (výrobca,
  rozmer, kód produktu …), **Predvolené množstvo**, **Väzba na výmeru**, **Popis** (nepovinný voľný opis – pomáha
  asistentovi AI, do ponuky nejde), **Interná poznámka**; **Cena (nepovinné)**:
  **Nákup / MJ** alebo **Cenník a rabat** (rabat dodávateľa sa predvyplní), **Platí od** → **Pridať do cenníka**.
- **Klik na položku** otvorí panel: platná cena, **Nová cena** (s dátumom platnosti – budúca cena začne platiť sama)
  → **Uložiť cenu**, **História cien**, v ktorých zákazkách je, údaje položky, **Duplikovať**, **Archivovať** (konfigurátor
  ju už neponúkne, zákazky ju majú ďalej). Položku, ktorú nemá žiadna zákazka, môžete **Zmazať** (aj s históriou cien).
- **Hromadne:** začiarknite položky (alebo všetky nadpisom stĺpca) → **Zmeniť cenu o %** (napr. 5 = zdraženie o 5 %,
  −3,5 = zlacnenie; **Platí od**, **Zdroj**) → **Zmeniť ceny**; ďalej **Presunúť do sekcie** a **Archivovať**. Položky
  bez ceny sa preskočia (hláška ich spočíta).
- **Import:** **Import** → súbor Excel (.xlsx) alebo CSV. Náhľad ukáže nové položky s cenou, ako ju prečítal, zmenené
  (stará → nová), bez zmeny, chybné s dôvodom a **nových dodávateľov**, ktorých import založí. Nič sa neuloží, kým
  nekliknete **Použiť import**. Formát: hlavička so stĺpcom „Názov“, ďalej napr. Konfigurátor, Sekcia, MJ, Nákup / MJ,
  Cenníková cena, Rabat %, Platí od, Dodávateľ, Výrobca, Popis (podrobne `docs/KONCEPT-2.md`). **Stiahnuť vzor** dá
  prázdny súbor v správnom tvare s dvoma ukážkovými riadkami (prepíšte ich alebo zmažte). Najjednoduchšie pre úpravu
  cien: **Export** → upraviť v Exceli → **Import**.

## Konfigurátory

Zoznam 18 konfigurátorov (poradie dlaždíc na rozcestníku). **Nastaviť** (aj tichá skratka **Nastaviť** na dlaždici
rozcestníka) otvorí stránku jedného konfigurátora:

- **Základ:** **Popis na dlaždici** (čo sa v konfigurátore skladá, do 160 znakov), **Zapnutý v novej zákazke**,
  **Skrytý na rozcestníku** → **Uložiť základ**. Skrytá dlaždica, ktorá má v zákazke položky, ostane viditeľná so
  štítkom „skrytá v Správe“; vypnutý konfigurátor nejde do ponuky ani PDF, kým ho rozpočtár nezapne.
- **Ceny:** predvolená a minimálna prirážka konfigurátora → **Uložiť prirážky**.
- **Kroky (sekcie):** poradie šípkami, **Upraviť** (premenovanie premenuje aj sekciu položiek v cenníku,
  **Deaktivovať**, krok bez položiek **Zmazať**), **Nová sekcia** → **Pridať**.
- **Položky a ceny:** cenník tohto konfigurátora (rovnaký ako v Cenníku).
- **Predvolené texty novej zákazky:** **Poznámky** (**Pridať poznámku**), **Termín** a **Platobné podmienky**
  (**Pridať splátku**, súčet 100 %) → **Uložiť texty novej zákazky**. Texty prevzaté zo vzorovej zákazky pri
  naplnení (napr. „Nivelácia do hrúbky 3 mm.“) prečítajte a upravte – patrili konkrétnemu bytu.

## Číselníky

**Merné jednotky**, **Sekcie konfigurátorov** a **Miestnosti** (napr. 1.05 Kúpeľňa – rozpočtár ich dostane na výber
v poli Miestnosť). Pridanie na konci zoznamu (**Pridať**), **Upraviť** → **Uložiť**, **Deaktivovať** (neponúka sa,
existujúce položky a zákazky ju majú ďalej) a nepoužitý záznam **Zmazať**. Poradie šípkami.

## Dodávatelia

Názov, IČO, kontakt, e-mail, telefón, web, poznámka a predvolený rabat; zoznam ich položiek v cenníku. Dodávateľa bez
položiek zmažete, s položkami ho **Deaktivujte** (v novej položke sa neponúkne; vo filtri konfigurátora ostane na konci
s označením „(neaktívny)“, kým má položky v cenníku).

## Používatelia

**Pridať používateľa** → **Meno a priezvisko**, **E-mail**, **Rola** (Admin, Rozpočtár, Len na čítanie) → **Založiť
používateľa**. Dočasné heslo sa zobrazí iba raz (**Kopírovať**) – odovzdajte ho osobne a kliknite **Hotovo, heslo som
odovzdal**. Pri prvom prihlásení si ho používateľ zmení. **Upraviť** pri používateľovi: rola, reset hesla, deaktivácia.

## AI

Vypínač asistenta pre celú aplikáciu, denné limity a spotreba.

## História zmien

Kto, kedy a čo zmenil – stará → nová hodnota, s názvom položky, sekcie alebo výmery a číslom zákazky. Filtre:
**Zákazka** (aj **Mimo zákaziek (Správa)**), **Kto**, **Druh zmeny** (napr. **Celý rozpočet**, **Cenník**, **Nastavenia
konfigurátorov**) a obdobie **Od** / **Do**.

## Ako overiť, že zmeny platia

1. Rozcestník: dlaždica má nový popis, skrytá dlaždica chýba (alebo je so štítkom, ak má položky).
2. **Nová zákazka** (Prázdna): konfigurátor má nové kroky, prirážku a ceny; pod výberom predvolené poznámky, termín
   a splátky; Ponuka a PDF majú logo, údaje firmy, úvod a záver. Otvorený konfigurátor ukáže novú cenu z cenníka po
   návrate na jeho kartu prehliadača.
3. **História zmien** → **Kto** = vy: každá zmena so starou a novou hodnotou.
