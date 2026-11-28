# Kolo k18 – dorobky po 18 dynamických konfigurátoroch

Kolo k17 (všetkých 13 konfigurátorov 06 – 18) je v ostrej od 28. 11. 2026 (verzia d3984ae). Kolo k18 dorába veci,
ktoré nečakajú na odpovede zadávateľa: agent vie aj odobrať a zmeniť, štarty povedia, čo nepridajú, spätná
súvislosť prepojení, „Vrátiť“ z oznamu ako krok späť, panel Agent pri 1 024 px a export XLSX. Bez SQL migrácie, bez
novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**. Zásady zadávateľa platia celé (nič
predoznačené, žiadne potvrdenia pri vratných činoch, ľudská reč, nič napevno podľa kódu modulu – rozhoduje tvar
definície).

Otázky, na ktoré sa čaká (kolo k18 ich **nerieši**): ceny „príklad“, staré nahradené položky, doplnenie značiek
`chodba` / `wc` / `spalna` do starých zákaziek, odložené K9 z kola k17, súvislosti `drez-montaz` a
`spotrebice-zapojenie`, ✕ pri drezu a spotrebičoch (`docs/ODCHYLKY.md` k17, otázky pre zadávateľa).

## 1. Rozhodnutia

**R1 – Agent odoberie a zmení bez AI.** Doteraz agent v Skladaní dynamického konfigurátora vedel iba pridať
(„pridaj radiátor do spálne“, karty, čísla s MJ). Pribudne odobratie a zmena tými istými prostriedkami (slová
z definície – názvy dlaždíc, kariet, volieb a miestností zákazky; nič napevno):
- odobratie: „odober radiátor zo spálne“, „odober 2 zásuvky z kuchyne“, „odober klimatizáciu“, „vypni sušičku“,
  „zruš búracie práce“ → odoberie kusy / výskyt alebo vypne dlaždicu. Vec v jednej miestnosti → tá; vec vo viacerých
  miestnostiach bez miestnosti v príkaze → otázka čipmi miestností, **kde vec je** (+ „Všade“); nič sa nehádá. Počet
  väčší, než je, odoberie všetky a povie to. Čo v konfigurátore nie je, povie vetou („Sušička v rozpočte nie je.“).
- zmena: „zmeň batériu v kúpeľni na podomietkovú“, „laminát v obývačke zmeň na vinyl“, „dlažbu na 60 × 120“,
  „dohľad nastav na 5 hodín“ → voľba / karta / číslo existujúceho výskytu. Pri viacerých výskytoch bez miestnosti
  otázka čipmi; nejasná voľba (rovnako silná zhoda) → čipy volieb.
- každý príkaz = jedna zmena volieb = **jedno Vrátiť**; panel povie, čo urobil, rovnakými slovami ako oznamy
  obrazovky („Odobraté: Radiátor – Spálňa“ · Vrátiť). Žiadne potvrdzovanie.
- platí pre všetkých 18 dynamických konfigurátorov podľa tvaru definície (dlaždice s kusmi po miestnostiach, karty,
  karty veci, voľby, číselné parametre, mriežka 04), v zákazke s miestnosťami aj bez nich.
- **AI sa nemení:** schéma nástrojov, predpona AI a zlaté reťazce blokov ostávajú bajtovo rovnaké; voľný text, ktorý
  pravidlá nerozpoznajú, ide ďalej ako doteraz. Odoberanie cez AI je odložené. Skripty sa nemenia.

**R2 – Spätná súvislosť prepojenia.** Prepojenia z dát definície (`prepojenie` – 01 → 05 pokládka podlahy, 04 → 10,
03 → 09 / 12 / 14, 01 → 09 / 07 / 11, 13 → 06 / 12) dnes rozpočtár vidí iba v cieľovom konfigurátore (pás návrhu).
V paneli Agent → súvislosti **zdrojového** konfigurátora pribudne jedna veta, keď je cieľ v zákazke zapnutý a nič
z prepojenia v ňom nie je (napr. v 01: „Pokládka podlahy je v rozpočte, v Podlahe ešte podlaha nie je.“), s akciou
„Otvoriť <cieľ>“ (tam čaká pás návrhu). Najviac jedna veta za cieľový konfigurátor. **Iba v paneli** – Kontrola pred
odoslaním, PDF ani staré zákazky sa nemenia. Všeobecne z dát (rovnaká rodina ako súvislosti v `suvislosti.ts`).

**R3 – Štart povie, čo nepridá.** Každý rýchly štart 01 – 18, ktorý v otvorenej zákazke pridá menej, než by pridal
v zákazke so šablónami firmy (chýba miestnosť so značkou, zdrojový konfigurátor je prázdny, zákazka nemá
miestnosti), to povie: vetou na karte štartu pred ťukom (vzor 13 „Chodbová skriňa sa nepridá – zákazka nemá vhodnú
miestnosť“, 10 „V Elektroinštalácii zatiaľ nie sú svetlá …“) a v ozname po ťuku. Všeobecne z tvaru definície (štart →
dlaždice → miesta, značky, zdroje), nie zoznamom štartov. Príklad: 17 „Obývačka a spálňa“ v zákazke bez značky
`spalna` – „Do spálne sa nepridá – v zákazke nie je miestnosť označená ako spálňa.“ (presné slová podľa existujúcich
viet). Značky sa do starých zákaziek nedopĺňajú. Štart, ktorý by nepridal nič, sa správa ako dnes (veta namiesto
čísla).

**R4 – „Vrátiť“ z oznamu je krok späť.** Dnes je „Vrátiť“ z oznamu odobratej miestnosti spätná zmena (miestnosť sa
pridá znova) a Ctrl Z po ňom miestnosť znova odoberie (od k7, `docs/KONFIGURATOR-ELEKTROINSTALACIA.md` „Zistené
správanie, ktoré ostáva“). Nové: ak oznam patrí k poslednému kroku histórie, „Vrátiť“ urobí to isté ako Ctrl Z
(krok späť) – Ctrl Z potom pokračuje ďalším starším krokom. Ak medzitým pribudol iný krok, ostáva spätná zmena ako
dnes. Prejsť všetky oznamy s „Vrátiť“ (miestnosti v kroku 2 aj pás miestností, odobratá dlaždica / vec / riadok,
„Pridané: …“ z pásov) a zjednotiť.

**R5 – Panel Agent pri 768 – 1 279 px nezakryje prácu.** Od 1 280 px panel zúži obsah (k15). Pod 1 280 px ho prekrýva –
pri 1 024 × 768 skrýva časť dlaždíc, rozpočtu a lišty. Nové: pri otvorenom paneli pri 1 024 px vidno celé dlaždice
kroku, spodnú lištu so súčtom a „Späť“ / „Ďalej“ (obsah sa zúži alebo preusporiada – voľba vrstvy, pokojne a bez
skákania). Platí v spoločnom ráme pre všetky konfigurátory 01 – 18 aj ostatné obrazovky s panelom. Pod 768 px ostáva
modálny panel ako dnes.

**R6 – Export XLSX s riadkami 06 – 18.** XLSX ponuky / rozpočtu s konfigurátormi 06 – 18 (veci po miestnostiach,
hodiny réžie, „bez ceny“, „príklad“, Pôvodné položky, zlúčené riadky) prejsť očami (LibreOffice headless → PDF → PNG,
ak je na serveri, inak čítanie buniek skriptom) a opraviť, čo je nečitateľné, orezané alebo iné než v PDF ponuky.
Mení sa iba XLSX, PDF nie.

**R7 – Testy.** Nové specy `e2e/k18-agent.spec.ts` (A) a `e2e/k18-obrazovka.spec.ts` (B); jednotkové testy pri
kóde. Existujúce snímky a zlaté sady 01 – 18 bez úpravy očakávaní.

**R8 – Bez migrácie, bez závislosti, bez volania Claude API** (mock), nič sa nenasadzuje.

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie | Rozhodnutia |
|---|---|---|---|---|
| **A – agent** | `k18-a` · `/srv/macguyver/wt/k18-a` | 3324 · `macguyver_w3_test` | `lib/agent/**`, `components/agent/**`, `lib/konfigurator/dynamicky/suvislosti.ts`, súvislosti v paneli (`components/asistent/**`), `e2e/k18-agent*.spec.ts` | R1, R2 |
| **B – obrazovka** | `k18-b` · `/srv/macguyver/wt/k18-b` | 3323 · `macguyver_w4_test` | `components/modul/**`, `lib/konfigurator/dynamicky/**` okrem `suvislosti.ts`, `lib/store/**`, `components/ram/**`, `lib/export/**`, `e2e/k18-obrazovka*.spec.ts` | R3 – R6 |

Spoločné jadro (`lib/konfigurator/dynamicky/akcie.ts`, `lib/operacie/**`): A smie pridať čistú akciu, ktorú
obrazovka nemá (napr. odobratie kusov podľa miestnosti), B smie upraviť históriu / oznamy; obaja čo najmenej,
s testom, a napíšu to do správy. Konflikt pri zlúčení rieši koordinátor.

## 3. Odchýlky pri stavbe

Každý balík pripíše na koniec „§ Odchýlky pri stavbe – A“ / „– B“: čo sa urobilo inak než tu a prečo.
