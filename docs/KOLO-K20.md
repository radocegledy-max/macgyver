# Kolo k20 – druhý prechod očami nad dátami firmy

Kolo k19 je v ostrej od 29. 11. 2026 01:25 UTC (verzia 001d6ec). Prvý prechod očami nad kópiou dát firmy (k19, 23
nálezov) nestihol: založenie zákazky „Zo vzoru“, „Z Excelu“ a „S AI sprievodcom“, skladanie 06, 07, 08, 12, 13, 15,
16 v novej zákazke, skripty firmy, odoslanie klientovi a uzamknutie verzie, Správu do hĺbky (Dlaždice a voľby, cenník,
šablóny, firmy, používatelia) a tmavý režim pri 1 440. Kolo k20:

1. **P2 – druhý prechod očami** týchto oblastí nad čerstvou kópiou ostrých dát → nálezy (`§4`);
2. **B – opravy** nálezov, ktoré nezávisia od zadávateľa (balíky podľa územia, `§2` doplní koordinátor po P2).

Bez SQL migrácie, bez novej závislosti, **výstup 01 – 18 (snímky výstupu a zlaté sady) bez zmeny**, ak nález
výslovne nehovorí o chybe výstupu (vtedy rozhodne koordinátor). Zásady zadávateľa platia celé. Otázky pre zadávateľa
(25 z kola k17, rozhodnutia z k19 §4 – údaje firmy, nahradenie pôvodných položiek štartom, „celý byt“, PDF „Moduly“)
kolo **nerieši**.

## 1. Rozhodnutia

Podľa nálezov P2 (§4): opraviť všetko, čo nezávisí od zadávateľa, najmenšou zmenou. Texty definícií konfigurátorov
(odporúčania, vety štartov) sú v ostrej v DB (revízia 1) a naplnenie ich nemení – nález v texte definície (A4) sa
opravuje kódom iba tam, kde to ide všeobecne; text definície upraví admin v Správe (povie sa Petrovi).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **P2 – prechod očami** | žiadna (iba čítanie kódu) · server `/srv/macguyver/wt/k20-gen` (main 001d6ec) | 3320 · `macguyver_stavba_test` (kópia ostrej) | iba scratch `K20/p/` – **kód nemení** |
| **A – agent** | `k20-a` · `/srv/macguyver/wt/k20-a` | 3324 · `macguyver_w3_test` | `lib/agent/**`, `components/agent/**`, `e2e/k20-agent*.spec.ts` – B5, B6, A3 (veta), B4 (veta agenta), C2, C5, C10 |
| **B1 – konfigurátor** | `k20-b1` · `/srv/macguyver/wt/k20-b1` | 3323 · `macguyver_w4_test` | `lib/konfigurator/dynamicky/**`, `components/modul/dynamicky/**`, `e2e/k20-konfigurator*.spec.ts` – A3 (pás), B2 |
| **B2 – zákazky** | `k20-b2` · `/srv/macguyver/wt/k20-b2` | 3322 · `macguyver_w5_test` | `lib/import/**`, `lib/ai/sprievodca.ts`, `lib/sprievodca/**`, `components/zakazky/**`, `components/ponuka/**`, `lib/pohlady/**` (ponuka, zakazky, vymery, evidencia), `lib/store/texty.ts`, `lib/data/verzie.ts`, `e2e/k20-zakazky*.spec.ts` – A1, A2, B1, B3, B4 (pás), C1, C4, C6, C11, C12 |
| **B3 – Správa** | `k20-b3` · `/srv/macguyver/wt/k20-b3` | 3321 · `macguyver_w6_test` | `components/sprava/**`, `lib/data/agent/zvyklosti.ts`, `app/(rozpocet)/sprava/**`, `e2e/k20-sprava*.spec.ts` – C3, C7, C8, C9 |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – A

Balík A (vetva `k20-a`): rozpoznanie `lib/agent/prikaz.ts` (`sediNaDlazdicu`, `CastPovodnych.iste` / `naDlazdici`,
`KontextPrikazu.katalogDlazdic`, `PovodnaPrikazu.katalog`), vykonanie `lib/agent/upravy.ts` (`katalogyDlazdic`,
`odoberZPrikazu`), vety `lib/agent/texty.ts` (`vetaKroku(…, jeVec)`, `jeVecVZakazke`, `VETA_BEZ_MIESTNOSTI`,
`vetyVysledku`), spustenie `lib/agent/spustenie.ts` (`VysledokSpustenia.veci`, `bezMiesta[].zdroj`), panel
`components/agent/` (`AgentKontext` – poznámka pri B4, kontext katalógu; `pohlad.ts` – `vetaVypnutychSkriptov`;
`UlozenieSkriptu` – veci v krokoch), stav panela `lib/agent/akcie.ts` (`StavAgenta.vypnuteSkripty`).

| Nález | Čo sa urobilo inak / navyše | Prečo |
|---|---|---|
| B5 | Pravidlo platí, keď **ktorákoľvek časť** „odober / zruš / odstráň / daj preč …“ sedí na dlaždicu otvoreného konfigurátora – v rozpočte, mimo neho, na viac dlaždíc, aj na viac dlaždíc mimo rozpočtu pri pôvodných položkách. Prednosť k18 (presnosť zhody, čipy „Práca, alebo konfigurátor?“) ostáva iba pre „vypni …“; „odober konfigurátor …“ vypne ako doteraz. Dôsledok: „odober dlažbu“ v 01 s dlažbou v rozpočte odoberie dlažbu bez otázky (k18 sa pýtalo čipmi). Zmiešaný príkaz „odober dlažbu a elektroinštaláciu“ ide cestou dlaždice (časť iba na konfigurátor = „Nenašiel som: …“). | „Nikdy nevypne iný konfigurátor“ – aj čip „Vypnúť konfigurátor …“ by bol vypnutím na jeden ťuk; zmiešaný príkaz je zriedkavý a veta nič nezmení. |
| B5 – VZOR 01 (seed) | „odober dlažbu“ → „Odobraté z pôvodných položiek: Pokládka dlažby 60 x 60cm.“ + „V pôvodných položkách je aj: Špárovanie dlažby …“; „odober obklad“ → obe montáže obkladu (120 × 60, 30 × 30) + vymenované 2 špárovania a poličky; „odober podlahu“ → „Pokládka plávajúcej podlahy“. 09 ani 05 sa nevypnú. Nová zákazka (bez pôvodných): „V konfigurátore nie je: Dlažba.“; „vypni dlažbu“ vypne 09. | Overené DB testom `lib/agent/k20.db.test.ts` aj E2E `k20-agent`. |
| B6 | „Položka cenníka dlaždice“ = položky **hlavného riadku**: cena dlaždice (pevná, podľa parametra aj pásma), voľby a pásma cenového parametra, súčasť `hlavna`; ostatné súčasti nie. **Všetky** riadky s takou položkou sa odoberú naraz (jedno Vrátiť), riadky iba so slovom ostanú a vymenuje ich veta „V pôvodných položkách je aj: …“. Miestnosť v príkaze zužuje aj istú zhodu (riadok ju musí menovať). Dlaždica v rozpočte: veta „V pôvodných položkách je aj: …“ vymenuje aj riadky s jej položkou cenníka. | Špárovanie, penetrácia a pod. patria k viacerým dlaždiciam – „odober dlažbu“ by inak bralo aj špárovanie obkladu; dve montáže obkladu sú tá istá vec ako dlaždica Obklad (ako vypnutie dlaždice). |
| B6 – zhoda slovom | Bez istej zhody je zhoda slovom pri existujúcej dlaždici **vždy čip**, aj pri jednom riadku (text k19 „„umývačku“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:“); vec bez dlaždice ostáva k19 (riadok, ktorý ju menuje, sa odoberie hneď). Dôsledok: VZOR 14 „odober umývačku“ (riadok nemá položku cenníka dlaždice Umývačka riadu) je od k20 čip – E2E `k19-agent` S2 a `povodne.db.test.ts` upravené na čip; `povodne.test.ts` overuje okamžité odobratie s položkou cenníka. | Rozhodnutie §4 („zhoda iba slovom pri existencii dlaždice = čipy“). V dátach firmy majú položku cenníka dlaždice napr. 01 (49 z 51), 17 (31 z 36), 14 iba „Vynáška a doprava“. |
| B4 | Poznámka pod poľom sa skryje, kým je výsledkom „… túto zmenu nespravím …“ (odoslaná aj staršia verzia, Čitateľ – „Zákazku nemením – …“); písanie nového príkazu výsledok zahodí a poznámka sa vráti. | Jedna veta; pred príkazom poznámka ostáva (vysvetlí vopred, prečo agent nič nemení). |
| A3 | Veta výsledku: „Práce sú zatiaľ bez miestností – po doplnení miestností ich v konfigurátore priraďte.“ (návrh koordinátora). Slovo „priraďte“ ladí s pásom B1 „… nemajú miestnosti – Priradiť všetky miestnosti“. | – |
| C2 | Veci (dlaždica so zdrojom kusy po miestnostiach) sa v krokoch rozlíšia podľa definícií zákazky (`jeVecVZakazke`) – dialóg „Uložiť zákazku ako skript“; vo výsledku ich spočíta spustenie. „Zvoliť 1 prácu a 2 veci v konfigurátore Zdravotechnika“, „Zvolené 2 práce a 9 vecí v konfigurátore Zdravotechnika, +…“; pri položkách „Pridané 2 položky, 3 práce a 1 vec do Stavby – práca“ (sloveso podľa prvého čísla). „Prirážka X: …“ a „Texty X: …“ ostali (tvar štítku s dvojbodkou). **Správa (B3)** volá `vetaKroku` bez `jeVec` – tam sú veci zatiaľ „práce“ (s opraveným pádom); stačí podať tretí argument z dlaždíc definícií. | `vetaKroku` je čistá funkcia nad krokom – vec z kroku nevyčítať (tvar výskytu to nehovorí). |
| C10 | Zdroj prepojenia (01 plávajúca podlaha) je zvolený, ale žiadny jeho výskyt nemá miestnosť (zákazka bez miestností, alebo miestnosti doplnené neskôr a nepriradené): „Nepridané: Podlaha – plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti.“ (názov dlaždice zdroja malým, skratka ostáva). Zdroj tú dlaždicu nemá → veta definície k16 ako doteraz. | Jedno pravidlo pre oba prípady; názov zdroja z definície, nič napevno. |
| C5 | Admin: „Skripty firmy sú vypnuté (N) – zapnete ich v Správe.“ (pod tým „Spravovať skripty“), rozpočtár: „… zapne ich administrátor v Správe.“; to isté v Správe / na Účte. „Uložiť zákazku ako skript“ ostáva. | Admin si ich zapne sám. |
| mimo územia | E2E `k13-integracie`, `k14-integracie`, `k15-integracie`, `k16-integracie`, `k17-agent` (znenie krokov a výsledku skriptu C2), `k19-agent` (B6 – čip); `lib/data/agent/agent.db.test.ts` (C2 – „do konfigurátora Podlaha“). | Bez nich by staré znenie zlyhalo; správanie testov sa nemení. |

## 4. Nálezy prechodu očami a čo sa opraví

Druhý prechod (P2, 29. 11. 2026, plné znenie so snímkami a príčinami v scratchi koordinátora `k20/p/NALEZY.md`):
24 nálezov (A 4 · B 8 · C 12).

| Nález | Čo | Rozhodnutie | Balík |
|---|---|---|---|
| A1 | firemný `ROZPOCET_VZOR.xlsx` sa nedá založiť – pevná cena z opravy vzorca „30.800000000000004“ | zaokrúhliť pevnú cenu na presnosť ceny MJ; chybu prevodu pri importe písať ľudsky; test zakladania z pôvodného zošita | B2 |
| A2 | „S AI sprievodcom“ v ostrej nezaloží zákazku (kopíruje riadky vzoru aj s kľúčom konfigurátora) | pri kopírovaní riadkov vzoru vynechať generované riadky (`konfigKluc !== null`); test so vzorom, ktorý má dlaždicu | B2 |
| A3 | skript v zákazke bez miestností: „Práce dostanú množstvo, keď … doplníte miestnosti“ – nedostanú | pravdivá veta výsledku skriptu (A); v konfigurátore pás pri výskytoch bez miestností, keď zákazka miestnosti má: „Stará omietka, Stierkovanie a ďalšie 5 nemajú miestnosti – Priradiť všetky miestnosti“ (jeden krok, Vrátiť) (B1) | A, B1 |
| A4 | 06: „kamenná doska nahradí laminovanú“ – nenahradí | text je v definícii (DB) – **admin ho upraví v Správe** (Petrovi); kód sa nemení | – |
| B1 | odhad sumy sprievodcu nereaguje na vypnutie konfigurátora | odhad zo zapnutých konfigurátorov (ak sú sumy po moduloch), inak veta „pri všetkých navrhnutých“ | B2 |
| B2 | pás v 12 ostane po pridaní (duplicitný kľúč React, dve odporúčania na drez) | kľúč odporúčania jedinečný; dve odporúčania na tú istú dlaždicu = jedno (s viac vecami) | B1 |
| B3 | „Verzia 1 je odoslaná klientovi“ – nič sa neodoslalo | pravdivá veta + „PDF klientovi pošlete sami“ v dialógu; odosielanie e-mailom = otázka pre zadávateľa | B2 |
| B4 | uzamknutá verzia: v Skladaní / Výmerách pás bez tlačidla, agent dve vety | pás s „Vytvoriť novú verziu“ (ten istý čin ako Ponuka) (B2); agent jedna veta (A) | A, B2 |
| B5 | „odober dlažbu“ v 01 vypne konfigurátor 09 | **rozhodnutie koordinátora (rozširuje k19 §5):** v otvorenom konfigurátore slovo, ktoré sedí na jeho dlaždicu (aj mimo rozpočtu), nikdy nevypne iný konfigurátor príkazom „odober / zruš / daj preč“; ide cestou dlaždice a pôvodných položiek; iný konfigurátor vypne iba výslovné „vypni <konfigurátor>“ | A |
| B6 | „odober parapety“ odobralo „Úpravu okenných špaliet a parapetov“ | keď vec sedí na dlaždicu otvoreného konfigurátora: medzi pôvodnými položkami najprv riadky s položkou cenníka tej dlaždice (istá zhoda); zhoda iba slovom pri existencii dlaždice = čipy | A |
| B7 | rozpočtár nemôže upraviť ani zmazať skript, ktorý uložil | otázka pre zadávateľa (kto spravuje skripty) – nemení sa | – |
| B8 | VZOR má montáž dverí 2× (pôvodné + dlaždica), dedí to „Zo vzoru“ | dáta – povie sa Petrovi (zadávateľ odoberie 3 pôvodné riadky) | – |
| C1 | „engine“, „rozptyl z prepočtu …“ v odhade sprievodcu | ľudská veta | B2 |
| C2 | „v Stavba – práca“, „v Okná“, „práce“ pri veciach v krokoch skriptu | `vKonfiguratore`, „vecí“ pri veciach | A |
| C3 | skript v Správe: „Maľba“ 2×, riadok „práca“ | zoznam aj z detailov kroku, odlíšenie výskytov | B3 |
| C4 | „Zisk“ v náhľade importu a v porovnaní verzií pri vypnutom „Zobraziť náklad a zisk“; „8 Kovovýroba“ | interné údaje iba pri zapnutej voľbe; čísla na dve miesta | B2 |
| C5 | „Firma zatiaľ nemá skripty“ pri vypnutom skripte | pravdivá veta o vypnutých skriptoch | A |
| C6 | história: „Zmena zákazky“ pri dlaždiciach a miestnostiach | texty operácií `konfig.nastav`, `miestnost.*` | B2 |
| C7 | šablóny miestností: riadky bez názvu navrchu, technické kódy a značky | bez názvu na koniec / pod nadpis, kód skryť, značky ľudsky | B3 |
| C8 | cenník a história pri 1 024: useknutá tabuľka | pri < 1 200 px menej stĺpcov alebo naznačený posun | B3 |
| C9 | „… kým ich rozpočtár neaktualizuje“ – aktualizácia neexistuje | veta bez sľubu | B3 |
| C10 | výsledok skriptu: „Nepridané: Podlaha – v Stavbe – práca sa podlaha nekladie“ (pokládka bez miestností) | pravdivý dôvod | A |
| C11 | po novej verzii zákazka „odoslaná“, hoci v2 je rozpracovaná | zobrazenie „odoslaná · rozpracovaná v2“ (stav sa nemení) | B2 |
| C12 | „Prázdna“: „vyberiete ich z cenníka“ | „poskladáte ich dlaždicami“ | B2 |

Neopravuje sa: A4 (text definície – admin v Správe), B7 (otázka pre zadávateľa), B8 (dáta firmy), väčšie nápady P2
(odosielanie e-mailom, skript ako recept, náhrada medzi konfigurátormi, vzor oddelený od živej zákazky, nové ceny
v starších zákazkách) – na rozhodnutie zadávateľa.

