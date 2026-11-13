# Krok 3 Skladanie a Tabuľka – technický popis (stav po Koncepte 3)

Všetkých 18 konfigurátorov (modulov) používa jeden generický konfigurátor. Od Konceptu 3 (`docs/KONCEPT-3.md` §4.4)
je to **Skladanie krok za krokom**: na obrazovke je vždy jeden krok (sekcia) jedného konfigurátora; poradie prechádza
zapnuté konfigurátory zákazky v poradí modulov. Mriežka riadkov (doterajší pohľad podľa prototypu) ostáva ako vedľajší
pohľad **Tabuľka**. Tento dokument hovorí, kde čo je v kóde; návod pre rozpočtára je v `docs/moduly/navod.md`,
rozhranie Správy a cenníka v `docs/sprava-rozhranie.md`, odchýlky v `docs/ODCHYLKY.md`. Peniaze počíta iba
`lib/kalkulacia`, každá zmena je operácia z `lib/operacie`.

## Adresy a koreň

- `/modul/<kód>` = prvý krok, `?krok=<n>` (od 1; neplatný → prvý a adresa sa opraví), `?krok=posledny`,
  `?pohlad=tabulka` (Tabuľka; zrušené `?pohlad=klient` = Skladanie). Krok a pohľad číta klient (`krokZAdresy`,
  `pohladZAdresy`, `adresaSkladania` v `lib/konfigurator/skladanie.ts`); Späť / Vpred prehliadača funguje.
- Koreň `[data-rz="konfigurator"][data-pripravene]` s `data-pohlad` (`skladanie` | `tabulka` | `vypnuty`) a `data-krok`;
  karty `[data-karta]`, položky mimo cenníka `[data-karta-mimo]`. Pomocníci E2E: `e2e/priprava/k4-skladanie.ts`.
- Vypnutý konfigurátor otvorený adresou ukáže jednu vetu a **Zapnúť v zákazke** (tá istá operácia ako dlaždica
  v kroku 1 a ⋯ v Ponuke).

## Kde čo je

| Časť | Kde | Poznámka |
|---|---|---|
| Stránka | `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` → `KonfiguratorModulu` | server: aktívna zákazka, cenník konfigurátora (`cennikModulu`), zostavy, MJ, miestnosti → `DataVyberu` |
| Stav konfigurátora | `components/modul/KonfiguratorKontext.tsx` (`KonfiguratorProvider`, `useKonfigurator`) | kroky, aktívny krok, `prejdi`, detail, zostava, interné údaje (`lib/interne-udaje.ts`), skoky, akcie palety, Ctrl Z |
| Kroky a navigácia | `lib/konfigurator/skladanie.ts` | `krokySkladania` (sekcie cenníka v poradí šablóny + sekcie zákazky mimo cenníka), `navigaciaKroku` (Späť / Ďalej / Ďalší konfigurátor / Na ponuku), texty tichého riadku a stavu lišty |
| Obrazovka kroku | `components/modul/Skladanie.tsx` | tichý riadok (otvorí prehľad; na mobile iba číslo konfigurátora), nadpis „<sekcia> – čo pôjde do ponuky?“, zostavy kroku, karty, Hľadať v celom cenníku, Vlastná položka |
| Karty | `components/modul/vyber/KartyVyberu.tsx` (`KartaCennika`, `KartaMimo`, `RiadokVybranej`), `components/ui/KartaPolozky.tsx`, `components/ui/Stepper.tsx` | Pridať → stepper, suma riadku, Upraviť; z výmery (čip „z výmery …“); bez ceny štítok pri cene a „Doplniť cenu“; obrázok alebo zástupná plocha, ak má obrázok aspoň jedna karta kroku |
| Podrobnosti | `components/modul/vyber/DialogPodrobnosti.tsx`, `ItemDetail.tsx`, `PriceModeEditor.tsx` | režim ceny, údaje, väzba, presun, Pridať ďalšiu, Odobrať; Uložiť do cenníka pri položke mimo cenníka |
| Zostavy | `ZostavyKroku.tsx`, `PanelZostavy.tsx`, `UlozitAkoZostavu.tsx`, `@/lib/zostavy` | v kroku iba zostavy s jeho položkou (v prázdnom konfigurátore na prvom kroku všetky); panel = jedna dávka, jedno Vrátiť zmenu; veta „Pridaná zostava …“ zmizne po ďalšej zmene alebo po 10 s |
| Prehľad krokov | `PrehladKrokov.tsx` | kroky s počtom a sumou, zostavy konfigurátora, ostatné zapnuté konfigurátory – skok kamkoľvek |
| Ponuka ⋯ kroku | `PonukaKroku.tsx` | Zobraziť náklad a zisk, Upraviť v tabuľke, Uložiť výber ako zostavu, Pridať / Premenovať / Odstrániť sekciu, (Admin) Nastavenia konfigurátora |
| Spodná lišta | `SpodnaListaSkladania.tsx` → `components/ram/SpodnaLista.tsx` | „09 · 436,13 € · 5 položiek“ (+ „N bez ceny“ / „N bez množstva“ ako skok), s internými údajmi od 768 px druhý tichý riadok „zisk … · prirážka …“ (dialóg prirážky) |
| Hľadanie a vlastná položka | `HladanieVCenniku.tsx`, `VlastnaPolozka.tsx`, `useAkcieVyberu.ts` | každá akcia je jedna dávka operácií (Vrátiť zmenu, AuditLog, kontrola verzií) |
| Tabuľka | `TabulkaKonfiguratora.tsx`, `SectionCard.tsx`, `ItemRow.tsx`, `ItemCell.tsx`, `SpravaSekcii.tsx`, `lib/konfigurator/{mriezka,riadok,sekcie,detail,udaje}.ts` | mriežka Množstvo · Nákup / MJ · Predaj / MJ, detail riadku, sekcie, vloženie stĺpca zo schránky – jedna dávka |
| Asistent | `components/asistent/*`, `lib/asistent/*`, trasy `/api/ai/*` | otvára sa z hornej lišty (počet upozornení); navrhuje, zapíše až Prijať |
| Skoky | `lib/konfigurator/skoky.ts`, `components/modul/useSkokVModule.ts` | žiadosti `upozornenie`, `polozka`, `zostava` – otvoria krok položky a dajú focus do množstva (`q:`), Nákup / MJ v Podrobnostiach (`c:`) alebo na výber výmery |

## Súhra s ostatnými krokmi

- **Ponuka → Doplniť** (kontrola pred odoslaním): `poziadajModul(kód, { druh: 'upozornenie' | 'polozka' })` →
  skladanie otvorí krok položky a Podrobnosti s focusom v Nákup / MJ (bez ceny) alebo stepper (bez množstva).
- **z výmery → Pridať výmeru** → `TRASY.vymeryZKonfiguratora(kód, { polozka, mj, zostava })` → krok 2 s „Späť do
  konfigurátora“ → späť na tú istú položku s otvoreným výberom výmery (alebo do znova otvoreného panela zostavy).
- **Asistent a paleta** (Ctrl K) skáču rovnakým mechanizmom; paleta má kroky zákazky, konfigurátory a položky.
- **Vrátiť zmenu** je v hornej lište na každom kroku (jeden obchod pre celú zákazku, `lib/store`).

## Dáta

Komponent → **operácia** (`lib/operacie`) → **obchod** (`lib/store`, optimisticky, história) → engine
(`lib/kalkulacia`) prepočíta súčty → `ulozDavku` na serveri (transakcia, verzia riadku, AuditLog; konflikt = hláška
„… medzitým zmenil používateľ …“ a stav zo servera). Komponenty nič nepočítajú, iba formátujú výsledok enginu.

## Špecifiká dát modulov (zo vzoru)

- Klimatizácie: 36 položiek bez množstva → „bez množstva“ v lište a v kontrole ponuky.
- Batérie a sanita: položky mimo súčtu a pevné ceny; 7 krokov.
- Dvere, Mobiliár: režim cenník − rabat; Podlaha, Čalúnenie: bez prirážky hárku (prirážka z Nastavení).
- Okná, Svietidlá: dlhé popisy a kódy – na karte tichý riadok údajov, celý popis v Podrobnostiach, v náhľade a PDF.
- Réžia (18): prirážka 100 %.
