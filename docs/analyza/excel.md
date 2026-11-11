# Rozbor Excelu `ROZPOCET_VZOR_opraveny.xlsx` pre Rozpočet v2

Podklad pre importér a zlaté testy. Všetky čísla v tomto dokumente sú overené skriptom
`docs/analyza/skripty/over_excel.py` (Decimal, ROUND_HALF_UP až na súčtoch), nie odhadnuté.

| Súbor | Obsah |
| --- | --- |
| `docs/analyza/excel.md` | tento dokument |
| `docs/analyza/excel-sucty.json` | očakávané hodnoty pre zlaté testy (18 modulov, zákazka, sekcie Stavby, splátky, cieľ 9 000 €, alternatívy) |
| `docs/analyza/excel-mapovanie.json` | mapovanie importu každého hárku + **očakávaný výsledok importu každej položky** (režim ceny, polia, vzorce Excelu, anomálie) |
| `docs/analyza/skripty/over_excel.py` | overenie a generátor oboch JSON |

```bash
# z koreňa repozitára; potrebuje iba Python 3.10+ a openpyxl
python3 docs/analyza/skripty/over_excel.py            # overenie, tabuľky, návratový kód 0/1
python3 docs/analyza/skripty/over_excel.py --zapis    # navyše prepíše oba JSON súbory
python3 docs/analyza/skripty/over_excel.py --podrobne # vypíše aj každú položku s režimom ceny
```

Posledný beh: **545 kontrol v poriadku, 0 nezhôd** (vrátane kontroly, že JSON súbory nie sú zastarané).

DPH vo všetkých výstupoch platí podľa rozhodnutia ANALYZA R4: **DPH = zaokrúhlená suma s DPH − zaokrúhlený základ**
(doklad vždy sedí). Excel počíta round(základ × sadzba); líši sa to pri Stavbe (2 045,53 namiesto 2 045,52) a pri
Dverách (630,16 namiesto 630,15), pri zákazke nie (15 210,18).

---

## 0. Výsledok v skratke

1. **Všetkých 18 modulov sedí so Zhrnutím na cent** (aj nezaokrúhlene, rozdiel 0) pri mapovaní z kapitoly 7.
   Zlaté súčty zákazky sedia: 66 131,21 / 15 210,18 / 81 341,39 / zisk 10 659,20 – **iba** ak sa sčítajú
   nezaokrúhlené moduly a zaokrúhli sa až výsledok (kap. 8.3).
2. Excel má **dve ďalšie chyby, ktoré menia súčty a nie sú v `chyby_v_exceli.md`** (sú aj v pôvodnom zošite):
   - **Batérie / sanita**: celková suma `K76/M76 = SUM(K3+K15+K26+K47+K58+K69)` vynecháva sekciu „Vaňa / Batéria“
     (`K37/M37`, riadky 41–45) a súčet sekcie `K26 = SUM(K30:K34)` vynecháva riadok 35 „Sprchová hlavica“.
     Spolu chýba **náklad 700,63 €, predaj 853,51 €, zisk 152,88 €**.
   - **Elektroinštalácia**: `I29 = H29*C30` násobí cenu hrebeňa množstvom z riadku 30 (2) namiesto 1 → predaj
     30,80 € namiesto 15,40 € (+15,40 € predaj aj zisk).
   Zlaté hodnoty zadania (66 131,21 €) tieto chyby **obsahujú**. Aby ich engine zopakoval, importér musí 6 položiek
   Batérií označiť ako „mimo súčtu“ a riadok Elektro 29 naceniť pevnou cenou 30,80 € (kap. 7.3). Rozhodnutie je
   otvorená otázka č. 1 a 2.
3. Počty položiek bez ceny sedia s očakávaním (Stavba 4, Stavba – materiál 46, Vstavaný nábytok 6, Svietidlá 2,
   Batérie 2, Elektro 1). Klimatizácie: všetkých 36 položiek je bez množstva a **6** (nie 5) bez ceny práce.
4. Predajnú cenu za MJ engine **nesmie** ukladať zaokrúhlenú: pri 4 desatinných miestach by Stavba vyšla
   8 893,59 € namiesto 8 893,58 € (kap. 8.6). Prirážku pre cieľ 9 000 € treba držať aspoň na 6 desatinných miest.

### Tabuľka 18 modulov

| # | kód | modul | náklad | predaj | zisk | Zhrnutie | prirážka modulu | režimy (počet položiek) |
| --- | --- | --- | ---: | ---: | ---: | --- | ---: | --- |
| 1 | stavba-praca | Stavba – práca | 7 411,32 | 8 893,58 | 1 482,26 | áno | 0,20 | inherit 51 |
| 2 | stavba-material | Stavba – materiál | 1 710,00 | 1 881,00 | 171,00 | áno | 0,10 | inherit 53 |
| 3 | zdravotechnika | Zdravotechnika | 2 293,40 | 2 522,74 | 229,34 | áno | 0,10 | inherit 27 |
| 4 | elektroinstalacia | Elektroinštalácia | 3 218,49 | 3 615,49 | 397,00 | áno | 0,10 | inherit 48, own 14, fixed 1 |
| 5 | podlaha | Podlaha | 738,58 | 955,04 | 216,46 | áno | — (null) | own 3, fixed 1 |
| 6 | kamenarstvo | Kamenárstvo | 220,00 | 242,00 | 22,00 | áno | 0,10 | inherit 1 |
| 7 | okna | Okná | 1 855,19 | 2 078,69 | 223,50 | áno | 0,00 | inherit 1, fixed 1 |
| 8 | kovovyroba | Kovovýroba | 519,11 | 574,65 | 55,54 | áno | 0,10 | inherit 2, own 1 |
| 9 | baterie-sanita-obklad-dlazba-radiatory | Batérie / sanita / obklad / dlažba / radiátory | 3 995,50 | 4 780,38 | 784,88 | áno* | 0,20 | inherit 3, fixed 34 |
| 10 | svietidla | Svietidlá | 681,65 | 983,61 | 301,96 | áno | 0,50 | inherit 7, fixed 4 |
| 11 | dvere | Dvere | 2 376,39 | 2 739,80 | 363,41 | áno | 0,25 | inherit 4, own 4, fixed 5, list 1 |
| 12 | drez-bateria-a-vybavenie-kuchyne | Drez, batéria a vybavenie kuchyne | 544,46 | 653,35 | 108,89 | áno | 0,20 | inherit 3 |
| 13 | vstavany-nabytok | Vstavaný nábytok | 21 946,71 | 25 866,05 | 3 919,34 | áno | 0,20 | inherit 19, own 1 |
| 14 | elektrospotrebice | Elektrospotrebiče | 2 277,48 | 2 798,58 | 521,10 | áno | 0,25 | inherit 3, own 4 |
| 15 | calunenie | Čalúnenie | 430,00 | 500,00 | 70,00 | áno | — (null) | own 2 |
| 16 | mobiliar | Mobiliár | 4 343,73 | 5 226,24 | 882,51 | áno | 0,00 | inherit 6, own 1, fixed 2, list 1 |
| 17 | klimatizacie | Klimatizácie | 0,00 | 0,00 | 0,00 | áno | 0,10 | inherit 36 (bez množstiev) |
| 18 | rezijne-naklady | Režijné náklady | 910,00 | 1 820,00 | 910,00 | áno | 1,00 | inherit 21 |
| | | **Zákazka** | 55 472,01 | **66 131,21** | **10 659,20** | áno | | DPH **15 210,18**, s DPH **81 341,39** |

\* Batérie sedia so Zhrnutím iba pri vynechaní riadkov 35 a 41–45 (Excel ich nezapočítal), Elektro iba pri pevnej
cene 30,80 € v riadku 29. Bez týchto výnimiek: Batérie 4 696,13 / 5 633,89 / 937,76, Elektro predaj 3 600,09,
zákazka pozri kap. 8.7.

---

## 1. Zošit – celková štruktúra

- 20 hárkov: 18 modulov, `Zhrnutie`, `Opravy` (nový v opravenom zošite). Poradie hárkov v zošite **nie je** poradie
  modulov: Klimatizácie sú 5. hárok (modul 17), Dvere sú pred Svietidlami (moduly 11 a 10), Zhrnutie je predposledné.
- Názov hárku **`Svietidlá `** má na konci medzeru – importér musí hľadať hárok presným názvom alebo bez medzier na okrajoch.
- Poradové čísla v A1 nesedia so Zhrnutím: Dvere A1 = 10, Svietidlá A1 = 11 (Zhrnutie a Handoff: Svietidlá 10, Dvere 11);
  A1 je raz text („1.“, „17.“, „18“), raz číslo (5 … 16). Poradie modulov preto berieme **zo Zhrnutia** (= Handoff `N`).
- Skupiny podľa `Handoff.dc.html` (objekt `G`): stavba 1, 2, 3, 4, 17 · povrchy 5, 6, 7, 8, 9, 11 · interier 10, 12, 13, 14, 15, 16 · rezia 18 (+19 Zhrnutie).
- Každý modulový hárok má rovnakú kostru: riadok 1 = číslo a názov (+ štítok „Obch. prirážka“), potom sekcie/bloky
  s dvojriadkovou hlavičkou a položkami, riadok **CELKOVÁ SUMA bez DPH** (náklad, predaj, zisk, prirážka), riadok **DPH**
  (`= základ × Zhrnutie!$H$3`), riadok **CELKOVÁ SUMA s DPH** (`=SUM(základ:DPH)`) a pod tým texty
  „POZNÁMKA:“, „TERMÍN REALIZÁCIE:“ alebo „TERMÍN DODANIA:“, „PLATOBNÉ PODMIENKY:“.
- Nákupná cena je vždy vľavo, predajná vpravo (dvojica „Cena MJ“ + „Cena celkom“, raz „bez DPH“, raz „veľkoobchod“).
  V hárkoch typu Stavba je náklad F/G a predaj H/I, v ostatných sa stĺpce posúvajú (kap. 3).
- DPH: jediná vstupná bunka `Zhrnutie!H3 = 0,23` (žltá, s komentárom). Všetkých 40 DPH buniek odkazuje na ňu.
- Skryté: Stavba_materiál riadky 15–74 (34 + 11 položiek bez ceny, sekcie 2 – 4), Zhrnutie riadok 5 (prázdny).
- Komentáre buniek existujú iba v opravenom zošite (14 buniek, vždy „Opravené: … Pôvodne: …“), kap. 11.

## 2. Spoločné pravidlá importu

(rovnaké znenie je v `excel-mapovanie.json` → `spolocnePravidla`)

| Prvok | Pravidlo rozpoznania |
| --- | --- |
| Hlavička | Riadok, kde je v stĺpci množstva text začínajúci „množstvo“ (aj „množstvo/MJ“). Hlavička má **vždy 2 riadky** (druhý: „bez DPH“, „veľkoobchod“, „mm“, „ks/kg“, „produktu“). |
| Blok | Ak je v stĺpci predmetu hlavičky iný text než „predmet“/„popis činnosti“, je to **názov bloku**; text v stĺpci predmetu 2. riadka hlavičky je **podnázov** (napr. Svietidlá B3 „Závesné stropné“ + B4 „IDEAL LUX 232690 A-LINE SP1 D13“). |
| Sekcia | Riadok pred hlavičkou s textom v stĺpci predmetu, bez číselného množstva, po ktorom (cez prázdne riadky) nasleduje hlavička. V Exceli je podfarbený a zvyčajne má `SUM` v stĺpcoch náklad/predaj, rozdiel v stĺpci zisku a pomer v stĺpci prirážky. Hárky bez takého riadka majú jednu implicitnú sekciu s názvom modulu; **Dvere** berú sekcie z blokov. |
| Položka | Každý neprázdny (v mapovaných stĺpcoch) riadok medzi prvou hlavičkou a súčtovým riadkom, ktorý nie je hlavička ani sekcia. Text mimo mapovaných stĺpcov (Zdravotechnika `P25 ' '`) sa ignoruje. |
| Súčtový riadok | „CELKOVÁ SUMA bez DPH“ v stĺpci B; riadok pod ním DPH, ďalší s DPH (riadky sú v kap. 4 a v JSON). |
| Predmet | Text stĺpca predmetu: orezať, `\n`, `\t`, NBSP a viac medzier → jedna medzera (napr. Elektro B65 „úprava chodbového RE rozvádzača pre trojfáz. \nprívod “). Ak je prázdny, **predmet = „blok – podnázov“** (Okná R6 = „Plastové okno 3-dielne DESIGN – 6 komorové s trojskolm“). |
| Množstvo | Číslo; vzorec iba z konštánt sa vyhodnotí a výraz sa uloží (Mobiliár C23 `=3.426+2.934` → 6,36). Prázdne → `null` (bez množstva). Text → chyba „text v číselnom poli“ (v opravenom zošite už nie je). |
| Nákup MJ | Číslo; vzorec z konštánt sa vyhodnotí a výraz sa uloží (Svietidlá I8 `=21.2664+3.2664`, Dvere K28 `=18`, Mobiliár J28 `=35+180+200+3.5`). Prázdne → `null` (bez ceny). V Stavba_materiál je **0 € = bez ceny** (`null`). |
| Režim ceny | podľa vzorca predajnej ceny MJ, kap. 7.1 |
| Popisné polia | Miestnosť: číslo 1.01 → text „1.01“, `'1.01\n'` → „1.01“. Kód produktu a rozmer: číslo → text bez „.0“ (Batérie I23 `1733001000000`). Výkres = text v tvare `00_00` (aj viac oddelených čiarkou, Zdravotechnika „05_01, 05_02“); iný text v stĺpci „výkres / popis“ → popis. Viacriadkové popisy (Okná G6, Svietidlá G5) ponechať s `\n`; Okná G6 obsahuje escapovaný znak `_x0002_` → odstrániť. |
| Dodávateľ | Stĺpec dodávateľa položky; ak je prázdny a 2. riadok hlavičky sekcie má v ňom text, použije sa dodávateľ sekcie (Stavba_materiál J5 „MVBB“, J52/J61/J67 „Motešický“; Elektro J5/J22/J55/J77 „SECAM“, J35 „HH“; Klimatizácie J36 „SECAM“). V JSON je pri položke `dodavatelZoSekcie` s adresou bunky. `„MIMESIS \nNÁBYTOK“` → „MIMESIS NÁBYTOK“. |
| Texty pod tabuľkou | „POZNÁMKA:“ → nasledujúce riadky v B = poznámky; „TERMÍN REALIZÁCIE:“/„TERMÍN DODANIA:“ → nasledujúci riadok; „PLATOBNÉ PODMIENKY:“ → riadky `NN% udalosť` (podiel = NN/100). Text oddelený ≥ 2 prázdnymi riadkami = nezaradený (Elektro B104, B105). |
| Sadzba DPH | Iba `Zhrnutie!H3`. DPH riadky hárkov sa neimportujú (počíta ich engine). |
| Súčty | Neimportujú sa. Sekcie, moduly aj Zhrnutie počíta engine z položiek; Excel slúži iba na kontrolu. |

## 3. Matica stĺpcov (písmeno → pole položky)

Polia sú názvy z `excel-mapovanie.json` → `harky[].stlpce`. „—“ = hárok stĺpec nemá.

| Hárok | č. | predmet | množ. | MJ | výkres | popis | miestn. | výrobca | rozmer | kód prod. | iné | nákup MJ | nákup celk. | predaj MJ | predaj celk. | dodávateľ | interná pozn. | zisk / prir. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Stavba | A | B | C | D | E¹ | E¹ | — | — | — | — | — | F | G | H | I | J | K | K/L sekcie |
| Stavba_materiál | A | B (zlúčené B:C v r. 7–14) | D (ks/kg) + E (m2/bm) | E² | — | — | — | — | — | — | — | F | G | H | I | J (hlavička) | — | K/L súčtu |
| Zdravotechnika | A | B | C | D | E¹ | E¹ | — | — | — | — | — | F | G | H | I | J (prázdny) | — | K/L sekcie |
| Elektroinštalácia | A | B | C | D | E¹ | E¹ | — | — | — | — | — | F | G | H | I | J (hlavička) | — | K/L sekcie |
| Podlaha | A | B | C | D | — | G | E | F | H | I | — | J | K | L | M | N | — | O/P súčtu |
| Kamenárstvo | A | B³ | C | D | — | F | E | — | G | — | — | H | I | J | K | L | — | M/N súčtu |
| Okná | A | B³ | C | D | — | G | E | F | — | — | — | H | I | J | K | L | — | M/N súčtu |
| Kovovýroba | A | B | C | D | F | G | E | — | I | — | H typ | J | K | L | M | N | — | O/P súčtu |
| Bateria_sanita_dlažba | A | B | C | D | — | G | E | F | H | I | — | J | K | L | M | N | — | O/P sekcie |
| Svietidlá␠ | A | B³ | C | D | — | G | E | F | — | H | — | I | J | K | L | M | — | N/O súčtu |
| Dvere | A | B³ | C | D | — | G | E | F | I | J | H orientácia | K | L | M | N | O | — | P/Q súčtu |
| Drez a bateria | A | B | C | D | — | G | E | F | I | J | H typ | K | L | M | N | O | — | P/Q súčtu |
| Vstavaný nábytok | A | B³ | C | D | G⁴ | F | E | — | — | G⁴ | — | H | I | J | K | L | — | M/N súčtu |
| Elektrospotrebiče | A | B³ | C | D | — | G | E | F | H | I | — | J | K | L | M | — (nemá) | — | N/O **každej položky** |
| Čalúnenie | A | B | C | D | F | G | E | — | H | — | — | I | J | K | L | M | — | N/O súčtu |
| Mobiliár | A | B³ | C | D | — | G | E | F | H | I („artikel“ v R12) | — | J | K | L | M | N | Q (bez hlavičky) | O/P **každej položky** |
| Klimatizácie | A | B | C | D | — | — | — | — | — | — | — | F | G | H | I | J (hlavička) | E⁵ | K/L sekcie |
| Režijne náklady | A | B („popis činnosti“) | D | E | — | — | — | — | — | — | C profesia | F | G | H | I | — | — | J/K súčtu |

¹ Stĺpec „výkres / popis“: kód `00_00` → výkres, iný text → popis (Elektro: „NIKO Intense, White“).
² V riadkoch 7–14 je E text = MJ; v riadkoch 15–74 je E číslo = množstvo v m2/bm a MJ chýba (kap. 5.2).
³ Pri prázdnom B sa predmet skladá z hlavičky bloku (kap. 2).
⁴ Vstavaný nábytok G: hlavička bloku „výkres“ → výkres (10_01 …), hlavička „kód produktu“ (bloky VYBAVENIE R10, R33) → kód produktu.
⁵ Klimatizácie E obsahuje iba „doplniť cenu“ / „cena ako v Elektroinštalácii“ → interná poznámka.

Polia mimo modelu `Polozka` z `02_zaklad`: **orientácia** (Dvere H), **typ** (Kovovýroba H, Drez H), **profesia**
(Réžia C). Návrh: pridať do popisu alebo do všeobecného poľa „parametre“ – otvorená otázka č. 7.

---

## 4. Hárky jednotlivo

Spoločné pre všetky: vzorec DPH `=<základ>*Zhrnutie!$H$3`, s DPH `=SUM(<základ>:<DPH>)`. Riadky položiek sú
v JSON v `harky[].polozky[].riadok`; tu sú v skrátenom zápise.

### 4.1 Stavba (modul 1) – `A1:L119`
- Hlavičky: 4/5, 15/16, 32/33, 45/46, 54/55, 67/68, 76/77, 84/85, 91/92 (zlúčené A:A a B:B cez 2 riadky hlavičky;
  ďalšie zlúčené F:G a H:I sú v prázdnych riadkoch 2, 6, 13, 17 … 100 a nemajú obsah).
- Sekcie (riadok, súčty G/I/K/L): 3 Práce búracie · 14 Práce murárske · 31 Montáž dverí · 44 Montáž podláh ·
  53 Práce obkladačské · 66 Práce maliarske · 75 Ostatné práce · 83 Montáž doplnkov · 90 Iné náklady.
- Položky (51): 7–12, 18–29, 35–42, 47–51, 56–64, 70–73, 79–81, 87–88, 94–95. Stĺpec A je prázdny (bez číslovania).
- Vzorce: `G7 =F7*(C7)`, `H7 =F7*1.2`, `I7 =H7*(C7)`; sekcia `G3 =SUM(G7:G12)`, `K3 =I3-G3`, `L3 =K3/G3`;
  súčet `G97 =SUM(G3+G14+G31+G66+G75+G90+G44+G83+G53)` (sekcie v inom poradí, ale všetky), DPH 98, s DPH 99.
- Bez ceny: 28, 39, 40, 41 (F aj G, I prázdne, H má vzorec `=F28*1.2` → 0).
- Interná poznámka K9 „bezpecnostne dvere“ (stĺpec bez hlavičky). Dodávateľ „Majer“ v J9, J36, J37, J38, J42.
- Výkresy: 02_01, 03_01, 08_01, 08_02, 09_02; bez výkresu R24, R28, R39–41, R79–81, R87–88, R94–95.
- Texty: poznámky B102 (opravený pravopis), B103; termín B106 „Termín bude určený vzájomnou dohodou“; platby B109 50 % „po podpise ZoD“, B110 50 % „po ukončení prác a podpise preberacieho protokolu“.
- Nepravidelnosti: medzery na konci predmetu v B9, B22, B49, B80, B81; množstvá a ceny v rôznych formátoch (`0.00` vs `#,##0.00`) – bez vplyvu.

### 4.2 Stavba_materiál (modul 2) – `A1:L87`
- Hlavičky: 4/5 (D „množstvo“, E „MJ“), 51/52, 60/61, 66/67 (D „množstvo/MJ“, druhý riadok D „ks/kg“, E „m2/bm“, J dodávateľ).
- Sekcie: 3 Materiál stavebný (**bez súčtových buniek**), 50 Materiál vodoinštalačný (G50/I50), 59 Materiál kurenársky (G59/I59), 65 Materiál ostatný (G65/I65).
- Položky (53): 7–14 (viditeľné), 15–48 (skryté, číslované 1–34 v A), 54–57, 63, 69–74 (skryté).
- Vzorce r. 7–14: `G7 =F7*D7`, `H7 =F7*1.1`, `I7 =H7*D7`; r. 15–74: `G15 =F15*(D15+E15)`, **`H15 =F15*1`** (prirážka 0 %), `I15 =H15*(D15+E15)`.
- Súčet: `G76 =SUM(G7:G74)`, **`I76 =SUM(I7:I14)`**, `K76 =I76-G76`, `L76 =K76/G76` (10 %).
- Bez ceny 46: R13 (F prázdne) + 45 riadkov s **F = 0** (15–48, 54–57, 63, 69–74).
- Množstvo raz v D, raz v E (E = m2/bm v 11 riadkoch: 21–26, 28, 44, 45, 47, 48); MJ chýba v 45 riadkoch; R13 MJ „sety“ (inde „set“).
- Texty: poznámka B81 „Nivelizácia do hrúbky 3 mm“; „TERMÍN DODANIA:“ B83 **bez textu**; platby B86 100 % po podpise ZoD.
- Latentné chyby (dnes bez vplyvu, lebo ceny sú 0): I76 nezahŕňa predaj riadkov 15–74; G76 počíta riadky 54–57, 63, 69–74 **dvakrát** (priamo aj cez G50/G59/G65).

### 4.3 Zdravotechnika (modul 3) – `A1:Q70`
- Hlavičky 4, 10, 27, 37, 48. Sekcie (G/I/K/L): 3 „Izolácie tepelné, zdravotechnika - vnútorná kanalizácia, zdravotechnika - vnútorný vodovod“ · 9 Zdravotechnika - zariaďovacie predmety · 26 Ústredné kúrenie - armatúry · 36 Ústredné kúrenie - vykurovacie telesá · 47 Hodinové zúčtovacie sadzby.
- Položky (27): 7, 13–24, 30–34, 40–46, 51–52 (A = 1 … 27).
- Vzorce: `G7 =F7*C7`, `H7 =F7*1.1`, `I7 =H7*C7`, `G3 =SUM(G7:G7)`, súčet `G54 =SUM(G3+G9+G26+G36+G47)`.
- R44 „Prerobenie prípojky k radiátoru“ bez MJ. Stĺpec J (dodávateľ) prázdny.
- Texty: poznámka B59; termín B62 dohoda; platby B65/B66 50/50.

### 4.4 Elektroinštalácia (modul 4) – `A1:N105`
- Hlavičky 4, 21, 34, 54, 76. Sekcie (G/I/K/L, dodávateľ z 2. riadka hlavičky): 3 Elektroinštalačný materiál (SECAM) · 20 Rozvádzač (SECAM) · 33 Zásuvky a vypínače (HH) · 53 Elektromontážne práce (SECAM) · 75 Montáž svietidiel a pripojenie iných spotrebičov (SECAM).
- Položky (63): 7–18, 24–31, 37–51, 57–74, 79–88. E obsahuje popis (typ prístroja, NIKO …), nie výkres.
- Vzorce: `H7 =F7*1.1` (10 %), v sekcii „Zásuvky a vypínače“ `H37 =F37*1.38` (38 %, ceny MJ na 4 des. miesta, napr. 0,8777).
- **Chybné odkazy na iný riadok**: `I28 =H28*C29` (C29 = C28 = 1, bez vplyvu), **`I29 =H29*C30`** (C30 = 2, C29 = 1 → predaj 30,80 € namiesto 15,40 €; prirážka sekcie L20 = 19,15 % namiesto 10 %), `I38 =H38*C37` (C37 = C38 = 25, bez vplyvu).
- Bez ceny: R49 „TV krytka“ (bez vzorcov).
- Texty: poznámka prázdna; termín B97 dohoda; platby B100/B101 50/50; **nezaradené B104 „video vratnik/bytový telefón - prístroj + montáž“, B105 „zvonček“** (bez ceny, mimo tabuľky).

### 4.5 Podlaha (modul 5) – `A1:P29`
- Sekcia 3 „Materiál “ (bez súčtov), hlavička 4/5 (H5 „mm“), položky 7–10.
- Predaj MJ: **L7 = 21,708 (číslo)**, `L8 =J8*1.266`, `L9 =J9*1.31`, `L10 =J10*1.265` – každá položka iná prirážka.
- `K7 =J7*C7`, `M7 =L7*C7`; súčet `K12 =SUM(K7:K10)`, `M12 =SUM(M7:M10)`, `O12 =M12-K12`, `P12 =O12/K12`.
- Nákup na 3 des. miesta (16,715), množstvo 33,155. G9 obsahuje `'\t\nDub white'` (orezať). I9 kód ako číslo 6210501.
- Texty: termín B19 „cca. 5 týždňov“ (nie dohoda ani dátumy); platby B22 100 % po podpise ZoD.

### 4.6 Kamenárstvo (modul 6) – `A1:R19`
- Hlavička 3/4 je zároveň blok: B3 „TECHNICKÝ KAMEŇ Cosentino“, B4 „SIRIUS SOLID “ (H4 „veľkoobchod“). Jediná položka R5 má **prázdne B**.
- `I5 =H5*C5`, `J5 =H5*1.1`, `K5 =J5*C5`; súčet `I7 =SUM(+I5)`, `K7 =SUM(K5)`.
- F5 popis „podľa výkresu 10_13, 08_SKRINKA POD UMÝVADLOM“, G5 rozmer „4mm, podľa výkresu 10_13“.
- Texty: poznámka B12 „V cene je materiál, výroba a montáž“ (obsahuje NBSP); termín B15 „cca. 5 týždňov“; platby B18 100 %.

### 4.7 Okná (modul 7) – `A1:Q20`
- Sekcia 3 „Materiál a montáž“ (štítok „Obch. prirážka“ v N3), hlavička/blok 4/5: B4 „Plastové okno 3-dielne DESIGN“, B5 „6 komorové s trojskolm“.
- Položky 6 (B prázdne) a 7. **J6 = 900,84 (číslo)**, `J7 =H7` (bez prirážky). G6 je 12-riadkový popis s `_x0002_`.
- Súčet `I9 =SUM(I6:I7)`, `K9`, `M9 =K9-I9`, `N9 =M9/I9` (opravené z `M9/K9`).
- Texty: termín B16 „cca. 5 týždňov“; platby B19 100 %.

### 4.8 Kovovýroba (modul 8) – `A1:Q21`
- Hlavička 3/4, položky 6–8, bez sekcie. `L6 =J6*1.15`, `L7 =J7*1.1`, `L8 =J8*1.1`. E8 miestnosť je číslo 1.04 s formátom textu.
- Súčet `K10 =SUM(K6:K8)`, `M10 =SUM(M6:M8)`. Texty: termín B17; platby B20 100 %.

### 4.9 Bateria_sanita_dlažba (modul 9) – `A1:P87`
- Hlavičky 4, 16, 27, 38, 48, 59, 70. Sekcie (K/M/O/P): 3 Dlažba / Obklad · 15 Umývadlá / Batérie · 26 Sprchový kút / Batéria · 37 Vaňa / Batéria · 47 WC · 58 Radiátor / Ventilátor · 69 Doplnky.
- Položky (37): 7–13, 19–24, 30–35, 41–45, 51–56, 62–64, 66–67, 73–74.
- Predaj MJ je takmer všade **ručne zadané číslo** (L7 = 32, L11 = 9,133 …); iba `L74 =J74*1.2`.
- **`K26 =SUM(K30:K34)`** – vynecháva R35 (Sprchová hlavica 43,15 / 51,67 €). **`K76 =SUM(K3+K15+K26+K47+K58+K69)`** – vynecháva sekciu `K37 =SUM(K41:K45)` (Vaňa: náklad 657,481, predaj 801,842). To isté pre M.
- Bez ceny: R12 „Ukončovacie profily jolly“, R66 „Revízne dvierka“ (bez vzorcov).
- Čísla v textových poliach: kódy I23, I44, I64 ako čísla, rozmer H24 = 177, H31 = 1000 …; I67 `'\tEI102'`. N32/N33 (SIKO) podfarbené.
- Texty: termín B83 „cca. 5 týždňov“; platby B86 100 %.

### 4.10 Svietidlá␠ (modul 10) – `A1:S48`
- 11 blokov po troch riadkoch (hlavička 3, 6, …, 33 + podnázov 4, 7, …, 34), v každom jedna položka s prázdnym B: 5, 8, 11, …, 35.
- Nákup: číslo alebo vzorec z konštánt (`I8 =21.2664+3.2664`, `I11 =37.27+6.67`, `I14 =15.93+4.67`, `I26 =65.83+2*4.81`).
- Predaj MJ: `K17 =I17*1.5` (50 % v R17, 20, 23, 26, 29, 32, 35), ručne **K5 = 53**, **K8 `=26.583+4.083`**, **K11 = 54,916**, **K14 = 25,75**.
- Bez ceny: R32 „LED pás kúpeľňa“, R35 „LED pás izba“ (I prázdne, bloky bez podnázvu). A32 aj A35 = 10, A17 = `'5\n'`.
- Súčet `J37 =SUM(J5:J35)`, `L37 =SUM(L5:L35)`; DPH riadok 38 nemá štítok v I.
- Texty: termín B44; platby B47 100 %.

### 4.11 Dvere (modul 11) – `A1:Y99`
- Bloky = sekcie: 3 „Vstupné dvere bezpečnostné “ (podnázov „plné bezfalcové, DPB 2“) · 10 „Bezobložkové stavebné púzdro “ · 13 „Interiérové dvere“ · 17 „Interiérové dvere“ · 21 „Interiérové dvere posuvné do púzdra“ (podnázov „KLASIK plné\n“) · 25 „Kovanie“ (A25 prázdne, podnázov „PR - Mušľa WC“).
- Položky (14): 5–9, 12, 15–16, 19–20, 23–24, 27–28; R5, R15, R19, R23, R27 majú prázdne B.
- Predaj: ručne M5 = 482, M6 = 183, M16/M20/M24 = 195,1; `M7 =K7*1.12`, `M8 =K8*1.3`, `M9 =K9*1.15`, `M15 =K15*1.25` (aj 19, 23, 27), `M28 =K28` s `K28 =18`.
- **Cenník − rabat**: `K12 =M12-(M12*0.15)` pri M12 = 1045 → nákup 888,25.
- Súčet `L30 =SUM(L5:L28)` (zahŕňa aj textové riadky hlavičiek – Excel ich ignoruje). G16/G20/G24 = 110 (hrúbka ostenia ako číslo), J16 „CPL 60 biela“ v stĺpci kódu, J9 „EAN: …“, O8 prázdny dodávateľ.
- Miestnosť raz `'1.01\n'` (text), raz 1.01 (číslo). Texty: termín B37; platby B40 100 %.

### 4.12 Drez a bateria (modul 12) – `A1:R24`
- Hlavička 3/4, položky 6–8, všetky `M =K*1.2`. B1 „Batéria, drez a ostatné vybavenie kuchynskej linky“. H (typ) = J (kód) duplicitne.
- Súčet `L10 =SUM(L6:L8)`, `N10`; texty: termín B17; platby B20 100 %.

### 4.13 Vstavaný nábytok (modul 13) – `A1:S79`
- Sekcia 3 „Stolárske výrobky_výroba, dodanie, montáž“; 16 blokov (hlavičky 4, 7, 10, 15, 18, 21, 24, 27, 30, 33, 38, 41, 44, 47, 50, 53), názov bloku = výrobok („01_CHODBOVÁ SKRINKA S VEŠANÍM A SEDENÍM“ …). R50 „19_KOMODA“ nemá „č.“ v A, R53 má „č“ a prázdne B.
- Položky (20): 6, 9, 12–14, 17, 20, 23, 26, 29, 32, 35–37, 40, 43, 46, 49, 52, 55. Výrobky majú prázdne B (predmet = blok), vybavenie kuchýň (12–14, 35–37) a R55 majú vlastné B.
- `J6 =H6*1.2` (20 %), `J55 =H55` (montáž bez prirážky). Súčet `I57 =SUM(I5:I55)`, `K57 =SUM(K5:K55)`.
- Bez ceny 6: R12–14, R35–37 (batérie, drezy, koše – H prázdne).
- Texty: poznámka B62; termín B65 dohoda; platby B68 50 % (opravené z 500 %), B69 45 % „pred montážou“, B70 5 % „po montáži, odovzdanía podpásaní preberacieho protokolu“ (preklepy).

### 4.14 Elektrospotrebiče (modul 14) – `A1:S41`
- 7 blokov (hlavičky 3, 6, …, 21), položky 5, 8, 11, 14, 17, 20, 23. **Nemá stĺpec dodávateľa**; N = zisk a O = prirážka **každej položky** (`N5 =M5-K5`, `O5 =N5/K5`).
- `L5 =J5*1.24`, `L8 =J8*1.25`, `L11 =J11*1.18`, `L14 =J14*1.25`, `L17 =J17*1.2`, `L20 =J20*1.25`, `L23 =J23*1.1`.
- Súčet `K25 =SUM(K3:K23)`, `M25 =SUM(M3:M23)`. Texty: termín B32; platby B35 100 % (E35, G35 = ' ').

### 4.15 Čalúnenie (modul 15) – `A1:P20`
- Hlavička 3/4, položky 6–7. `K6 =I6*1.2`, `K7 =I7` (doprava bez prirážky, B7 žlto podfarbené).
- Súčet `J9 =SUM(J6:J7)`, `L9`, `N9`, `O9 =N9/J9`. Texty: termín B16; platby B19 100 %.

### 4.16 Mobiliár (modul 16) – `A1:Q41`
- 8 blokov (3, 6, 9, 12, 15, 18, 21, 24), položky 5, 8, 11, 14, 17, 20, 23, 26, 27, 28 (R27 „Doprava koberec“ a R28 „Doprava a montáž nábytok“ ležia v bloku „Tapety“, ale majú vlastné B).
- Predaj: `L5 =J5` (aj 14, 17, 20, 27, 28), **L8 = 333**, **L26 = 92**, `L23 =J23*1.2`; **cenník − rabat** `J11 =L11-(L11*0.15)` pri L11 = 2142.
- C23 `=3.426+2.934` (opravené z textu), K23/M23 opravené na `×C23`. O/P = zisk a prirážka položky. Q8 „potrebne zabezpecit dopravu z BA“ (žltá, bez hlavičky) → interná poznámka.
- Súčet `K30 =SUM(K4:K28)`, `M30 =SUM(M3:M28)`. Texty: termín B37; platby B40 100 %.

### 4.17 Klimatizácie (modul 17) – `A1:L60`
- E2 „Žlté polia = vyplniť (množstvo; chýbajúce ceny práce)“. Sekcie 3 „Klimatizácie – príslušenstvo a materiál“ (r. 7–32), 34 „Montážne práce – klimatizácie“ (r. 38–47, dodávateľ SECAM z J36).
- Všetkých 36 položiek má prázdne C (žlté), 6 položiek práce má prázdne F (žlté F38–F42, F45): R38, 39, 40, 41, 42, 45 s E „doplniť cenu“; R43, 44, 46, 47 majú cenu „ako v Elektroinštalácii“.
- `H7 =F7*1.1`, `L3 =IF(G3=0,0,K3/G3)`, súčet `G49 =G3+G34`.
- Texty: termín B56 dohoda; platby B59/B60 50/50.

### 4.18 Režijne náklady (modul 18) – `A1:P48`
- Sekcia 3 „Práca“ (D3 `=SUM(D7:D27)` = 52 hod, E3 „hod“). Hlavička 4/5: B „popis činnosti“, C „profesia“, D množstvo, E MJ.
- Položky 7–27, všetky `H =F*2` (prirážka 100 %), nákup 17,50 €/hod. C25–C27 profesia prázdna.
- Súčet `G29 =SUM(G7:G27)`, `I29`, `J29 =I29-G29`, `K29 =J29/G29`. A1 = '18' (opravené zo 17).
- Texty: poznámka prázdna, **termín chýba**, platby B36/B37 50/50.

## 5. Hárok Zhrnutie

- Hlavička riadok 3: A „č.“, B „Popis častí“, C „Suma“ (= **predaj** bez DPH), D „Cena“ (= **náklad**), E „Obch. prirážka“ – **v skutočnosti zisk** `=C-D` (v riadku 27 je správne „Zisk“). G3 „Sadzba DPH“, H3 = 0,23.
- Moduly 1–17 v riadkoch 6–22 (C = `=<hárok>!<predaj súčtu>`, D = náklad súčtu, E `=C-D`), réžia 18 v riadku 28 (hlavička 27).
- `C23 =SUM(C6:C22)` (bez réžie), `C24 =C23*Zhrnutie!$H$3`, `C25 =SUM(C23:C24)`; `C30 =SUM(C23+C28)` (s réžiou), `C31 =C30*Zhrnutie!$H$3`, `C32 =SUM(C30:C31)`, `E30 =C30-D30`, `E1 =E30/D30` (19,22 %).
- Skript overil, že každý odkaz C/D mieri na súčtový riadok svojho hárku.
- Nezaradené texty B35–B38: „upratovanie“, „dovoz materiálu“, „vynáška“, „kľúče - výroba“ (otvorená otázka č. 8).
- Názvy v B sa líšia od názvov v Handoffe („Stavba_Práca“, „Zdravotechnika / vodoinštalácia “, „Režijne náklady pri realizácii“…); v aplikácii platia názvy z Handoffu (`excel-sucty.json` → `nazov`).

---

## 6. Ako vzniká predajná cena v Exceli

| Vzorec predaja MJ v Exceli | Kde | Režim v engine |
| --- | --- | --- |
| `=<nákup MJ>*k`, k − 1 = prirážka modulu | Stavba 1,2 (všetky); Stavba_materiál r. 7–14 1,1; Zdravotechnika 1,1; Elektro 1,1 (okrem zásuviek); Kamenárstvo 1,1; Kovovýroba R7–8 1,1; Batérie R74 1,2; Svietidlá 1,5; Dvere R15/19/23/27 1,25; Drez 1,2; Vstavaný 1,2; Elektrospotrebiče R8/14/20 1,25; Klimatizácie 1,1; Réžia 2 | `inherit` |
| `=<nákup MJ>*k`, k iné ako prirážka modulu | Elektro 1,38 (14×); Podlaha 1,266/1,31/1,265; Kovovýroba R6 1,15; Dvere 1,12/1,3/1,15; Elektrospotrebiče 1,24/1,18/1,2/1,1; Čalúnenie R6 1,2; Mobiliár R23 1,2; Stavba_materiál r. 15–74 `*1` (bez ceny) | `own`, vlastnaPrirazka = k − 1 (bez ceny → `inherit`) |
| `=<nákup MJ>` (k = 1) | Okná J7, Mobiliár L5/14/17/20/27/28 (modul 0 %); Dvere M28, Vstavaný J55, Čalúnenie K7 | `inherit` pri module 0 %, inak `own` 0 |
| číslo (ručne zadaná predajná cena) | Podlaha L7; Okná J6; Batérie 33×; Svietidlá K5, K11, K14; Dvere M5, M6, M16, M20, M24; Mobiliár L8, L26 | `fixed`, pevnaCena = číslo |
| vzorec z konštánt | Svietidlá K8 `=26.583+4.083` | `fixed` 30,666 (výraz uložiť) |
| nákup `=<predaj>-(<predaj>*r)`, predaj číslo | Dvere R12 (1045, 15 %), Mobiliár R11 (2142, 15 %) | `list`, cennikovaCena = predaj, rabat = r |
| žiadny vzorec, bez ceny | Batérie R12, R66; Elektro R49; Stavba_materiál R13 | `inherit` (nacenenie neskôr) |

Pozn. k `list`: podľa Handoffu je predaj = cenníková cena a nákup = cenník × (1 − rabat). Excel počíta nákup
ako `M − M × 0,15`, čo je v desatinnej aritmetike to isté (1045 × 0,85 = 888,25; 2142 × 0,85 = 1820,70).

## 7. Mapovanie na engine (bod 3)

### 7.1 Pravidlo prirážky modulu

`prirazkaModulu` = najčastejšia prirážka (k − 1) zo vzorcov `predaj = nákup × k` medzi **naceňenými** položkami
hárku; ak je jediná, berie sa tá; pri remíze `null` (modul nemá žiadnu dediacu položku – súčty to neovplyvní,
importér môže dať predvolenú prirážku firmy). Položka s prirážkou = prirážka modulu → `inherit`, inak `own`.

### 7.2 Režimy po moduloch (presné položky sú v `excel-mapovanie.json`)

| # | Modul | Prirážka modulu | Jednotná prirážka sedí? | `own` | `fixed` | `list` |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Stavba – práca | 0,20 | áno, všetkých 51 | — | — | — |
| 2 | Stavba – materiál | 0,10 | áno pre 8 naceňených; 45 skrytých riadkov bez ceny má v Exceli 0 % (`=F*1`) → importované ako `inherit` s `excelPrirazka: "0"` | — | — | — |
| 3 | Zdravotechnika | 0,10 | áno | — | — | — |
| 4 | Elektroinštalácia | 0,10 | nie – sekcia „Zásuvky a vypínače“ má 38 % | R37–48, R50, R51: 0,38 | **R29: 30,80 (výnimka)** | — |
| 5 | Podlaha | null | nie, každá položka iná | R8 0,266; R9 0,31; R10 0,265 | R7 21,708 | — |
| 6 | Kamenárstvo | 0,10 | áno | — | — | — |
| 7 | Okná | 0,00 | — | — | R6 900,84 | — |
| 8 | Kovovýroba | 0,10 | nie | R6 0,15 | — | — |
| 9 | Batérie / sanita | 0,20 | iba R74 | — | 34 položiek (všetky naceňené okrem R74) | — |
| 10 | Svietidlá | 0,50 | čiastočne | — | R5 53; R8 30,666; R11 54,916; R14 25,75 | — |
| 11 | Dvere | 0,25 | čiastočne (R15, 19, 23, 27) | R7 0,12; R8 0,30; R9 0,15; R28 0 | R5 482; R6 183; R16, R20, R24 195,1 | R12 1045 / 0,15 |
| 12 | Drez, batéria | 0,20 | áno | — | — | — |
| 13 | Vstavaný nábytok | 0,20 | áno okrem montáže | R55 0 | — | — |
| 14 | Elektrospotrebiče | 0,25 | čiastočne (R8, 14, 20) | R5 0,24; R11 0,18; R17 0,20; R23 0,10 | — | — |
| 15 | Čalúnenie | null | nie (0,20 a 0) | R6 0,20; R7 0 | — | — |
| 16 | Mobiliár | 0,00 | čiastočne (6 položiek „za nákup“) | R23 0,20 | R8 333; R26 92 | R11 2142 / 0,15 |
| 17 | Klimatizácie | 0,10 | áno (bez množstiev) | — | — | — |
| 18 | Režijné náklady | 1,00 | áno | — | — | — |

Alternatíva pre Elektro: ak engine podporí prirážku sekcie (02_zaklad: „položka → sekcia → modul → projekt“),
sekcia „Zásuvky a vypínače“ dostane 0,38 a jej položky budú `inherit`. Súčty sú rovnaké.

### 7.3 Výnimky potrebné na presnú zhodu so Zhrnutím

| Hárok | Riadky | Problém v Exceli | Ako importovať pre zhodu | Vplyv, ak sa opraví |
| --- | --- | --- | --- | --- |
| Bateria_sanita_dlažba | 41–45 | súčet sekcie Vaňa `K37/M37` chýba v `K76/M76` | položky importovať, označiť `mimoSuctuExcelu: true` (nevstupujú do súčtu) | +657,48 náklad, +801,84 predaj |
| Bateria_sanita_dlažba | 35 | riadok mimo `SUM(K30:K34)` | `mimoSuctuExcelu: true` | +43,15 náklad, +51,67 predaj |
| Elektroinštalácia | 29 | `I29 =H29*C30` | `fixed`, pevnaCena 30,80 (`excelRezimZoVzorca: "inherit"`) | −15,40 predaj aj zisk |

Model `Polozka` z Handoffu nemá príznak „nezapočítať“. Bez neho sa súčet Batérií zo všetkých položiek
**nedá** zhodovať so Zhrnutím (otvorená otázka č. 1).

---

## 8. Overenie výpočtom (bod 4)

### 8.1 Moduly vs. Zhrnutie
Engine z položiek podľa kap. 7 dáva **presne** hodnoty Zhrnutia (C, D, E riadkov 6–22 a 28) – na cent aj nezaokrúhlene
(rozdiel 0 pri prevode float hodnôt Excelu cez `repr`). Tabuľka v kap. 0.

### 8.2 Riadky a sekcie
- 365 riadkov (náklad celkom aj predaj celkom) sa zhoduje s uloženými hodnotami buniek Excelu (tolerancia 1e-6) –
  vrátane R29 Elektro (30,80) a riadkov mimo súčtu Batérií.
- 62 súčtových buniek sekcií sa zhoduje s engine nad riadkami, ktoré bunka skutočne zahŕňa; jediný rozdiel medzi
  „riadky sekcie“ a „riadky vo vzorci“ je Batérie K26/M26 bez R35.
- 18 súčtových riadkov hárkov sa zhoduje s engine (pri výnimkách z 7.3).

### 8.3 Zákazka a zaokrúhľovanie

| Spôsob | bez DPH | DPH | s DPH | zisk | zlaté? |
| --- | ---: | ---: | ---: | ---: | --- |
| **A**: Σ nezaokrúhlených modulov → zaokrúhliť; s DPH = round(Σ × 1,23); DPH = s DPH − bez DPH (R4, tu zhodné s round(Σ × 0,23)); zisk = round(Σ predaj − Σ náklad) | **66 131,21** | **15 210,18** | **81 341,39** | **10 659,20** | **áno** |
| B: Σ zaokrúhlených modulov; DPH zo zaokrúhleného základu; s DPH = základ + DPH | 66 131,20 | 15 210,18 | 81 341,38 | 10 659,19 | nie |
| C: ako B, zisk = Σ zaokrúhlených ziskov | 66 131,20 | 15 210,18 | 81 341,38 | 10 659,19 | nie |
| Excel C30 / C31 / C32 / E30 | 66 131,20735 | 15 210,1776905 | 81 341,3850405 | 10 659,201065 | |

**Záver:** engine musí držať moduly nezaokrúhlené a zaokrúhliť až súčet zákazky (A). Pri zákazke platí aj
66 131,21 + 15 210,18 = 81 341,39, takže zobrazené časti sa sčítajú. Bez réžie (Zhrnutie C23) 64 311,21 / náklad 54 562,01;
réžia 1 820,00 / 910,00. Prirážka zákazky (E1) 19,2155 %.

Pre moduly platí round(predaj − náklad) = round(predaj) − round(náklad) pri všetkých 18 moduloch (overené).

### 8.4 Stavba – sekcie (04_stavba bod 6), DPH, splátky

| Riadok | Sekcia | Položiek | Náklad | Predaj | Zhoda |
| --- | --- | ---: | ---: | ---: | --- |
| 3 | Práce búracie | 6 | 682,20 | 818,64 | áno |
| 14 | Práce murárske | 12 | 3 326,50 | 3 991,79 | áno |
| 31 | Montáž dverí | 8 | 320,00 | 384,00 | áno |
| 44 | Montáž podláh | 5 | 510,37 | 612,44 | áno |
| 53 | Práce obkladačské | 9 | 1 235,20 | 1 482,24 | áno |
| 66 | Práce maliarske | 4 | 517,06 | 620,47 | áno |
| 75 | Ostatné práce | 3 | 450,00 | 540,00 | áno |
| 83 | Montáž doplnkov | 2 | 60,00 | 72,00 | áno |
| 90 | Iné náklady | 2 | 310,00 | 372,00 | áno |

- Modul: náklad 7 411,32, predaj 8 893,58, zisk 1 482,26, prirážka presne 0,2. **Súčet zaokrúhlených sekcií
  dáva náklad 7 411,33** (predaj 8 893,58) → súčet modulu sa nesmie skladať zo zaokrúhlených sekcií.
- S DPH: round(8 893,583232 × 1,23) = **10 939,11** (Excel I99 = 10 939,10737536). Zo zaokrúhleného základu by vyšlo
  8 893,58 + round(8 893,58 × 0,23) = 8 893,58 + 2 045,52 = **10 939,10**.
- DPH podľa ANALYZA R4: s DPH − základ = 10 939,11 − 8 893,58 = **2 045,53**, takže 8 893,58 + 2 045,53 = 10 939,11.
  Excel (I98) počíta round(8 893,583232 × 0,23) = 2 045,52 – tá hodnota sa so základom na 10 939,11 nesčíta a pre
  aplikáciu neplatí (bývalá otázka č. 16).
- Splátky 50/50: z **nezaokrúhlenej** sumy s DPH round(10 939,10737536 × 0,5) = **5 469,55**, posledná
  10 939,11 − 5 469,55 = **5 469,56** → presne zlaté poradie. Zo zaokrúhlenej 10 939,11 by prvá bola 5 469,56
  (5 469,555 → HALF_UP) a posledná 5 469,55 – opačné poradie.
- Cieľ 9 000,00 €: nová prirážka = 9000 / 7 411,31936 − 1 = **0,2143586807** → zobrazené 21,44 %, predaj 9 000,00.
  Platí iba ak sú **všetky** položky Stavby `inherit` (žiadna vlastná/pevná cena). Prirážku treba uložiť aspoň na
  **6 desatinných miest** (0,214359); pri 0,21436 vyjde 9 000,01 a pri 0,2144 vyjde 9 000,31.
- Väzby výmer (04 bod 3): 17 položiek, množstvá Excelu = výmery (steny 72,8 → R10, 25, 26, 27, 70; stropy 36 → R22, 73;
  laminát 30,24 → R49; dlažba 6,4 → R50, 51; nivelácia 36,64 → R29; obklad 14,3 → R56, 57; mozaika 2,5 → R58, 59;
  zelená 13,2 → R71; biela 72,8 + 36 − 13,2 = 95,6 → R72). Zmena stien zmení presne 5 položiek + bielu.

### 8.5 Presnosť vstupov
Najviac desatinných miest: nákup MJ 4 (0,8777), pevná cena 3 (30,666), množstvo 3 (33,155), vlastná prirážka 3
(0,266), rabat 2. DB `numeric` s 4 (ceny) a 3 (množstvá) desatinnými miestami stačí na vstupy.

### 8.6 Citlivosť na zaokrúhlenie predaja MJ
Ak by engine zaokrúhlil predajnú cenu MJ pred násobením množstvom:
- na 2 desatinné miesta – nesedí 8 modulov (Stavba 8 893,69; Stavba – materiál 1 880,99; Elektro 3 616,46; Podlaha 955,09;
  Batérie 4 780,39; Svietidlá 983,67; Dvere 2 739,81; Vstavaný 25 866,07);
- na 4 desatinné miesta – nesedí Stavba (8 893,59; napr. R70 1,4973 × 1,2 = 1,79676).
Predaj MJ pri `inherit`/`own` sa preto **nesmie ukladať** – počíta sa vždy z nákupu.

### 8.7 Alternatívy, ak sa chyby Excelu opravia v dátach (nie sú to zlaté hodnoty zadania)

DPH = s DPH − bez DPH (ANALYZA R4).

| Variant | Modul náklad / predaj / zisk | Zákazka bez DPH | DPH | s DPH | zisk |
| --- | --- | ---: | ---: | ---: | ---: |
| Batérie so všetkými položkami (aj 35, 41–45) | 4 696,13 / 5 633,89 / 937,76 | 66 984,72 | 15 406,48 | 82 391,20 | 10 812,08 |
| Elektro R29 podľa vzorca (inherit, 15,40 €) | 3 218,49 / 3 600,09 / 381,60 | 66 115,81 | 15 206,63 | 81 322,44 | 10 643,80 |
| Obe opravy | — | 66 969,32 | 15 402,94 | 82 372,26 | 10 796,68 |

## 9. Položky bez ceny a bez množstva (bod 5)

| # | Modul | Položiek | Bez ceny | Očakávané | Bez množstva | Bez MJ | Riadky bez ceny |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | Stavba – práca | 51 | 4 | 4 ✔ | 0 | 0 | 28, 39–41 |
| 2 | Stavba – materiál | 53 | 46 | 46 ✔ | 0 | 45 | 13, 15–48, 54–57, 63, 69–74 |
| 3 | Zdravotechnika | 27 | 0 | | 0 | 1 (R44) | — |
| 4 | Elektroinštalácia | 63 | 1 | 1 ✔ | 0 | 0 | 49 |
| 5–8 | Podlaha, Kamenárstvo, Okná, Kovovýroba | 4, 1, 2, 3 | 0 | | 0 | 0 | — |
| 9 | Batérie / sanita | 37 | 2 | 2 ✔ | 0 | 0 | 12, 66 |
| 10 | Svietidlá | 11 | 2 | 2 ✔ | 0 | 0 | 32, 35 |
| 11, 12 | Dvere, Drez | 14, 3 | 0 | | 0 | 0 | — |
| 13 | Vstavaný nábytok | 20 | 6 | 6 ✔ | 0 | 0 | 12–14, 35–37 |
| 14–16 | Elektrospotrebiče, Čalúnenie, Mobiliár | 7, 2, 10 | 0 | | 0 | 0 | — |
| 17 | Klimatizácie | 36 | **6** | „bez množstiev“ | **36** | 0 | 38–42, 45 |
| 18 | Režijné náklady | 21 | 0 | | 0 | 0 | — |
| | **Spolu** | **365** | **67** | | **36** | **46** | |

Stavba – materiál: 45 zo 46 je v Exceli zapísaných ako **0 €** (nie prázdne), importovať ako `null`.
Klimatizácie: `chyby_v_exceli.md` aj hárok Opravy uvádzajú „5 cien práce“, žlté prázdne ceny sú však 6
(F38, F39, F40, F41, F42, F45). 30 položiek má cenu, ale bez množstva (do súčtu nevstupujú).

## 10. `stavba.seed.json` vs. hárok Stavba (bod 6)

Štruktúra:
```text
{ harok: "Stavba", kod: "1", nazov: "Stavba_Práca", prirazka_default: 0.2, dph_excel: 0.2,
  sekcie: [ { nazov, polozky: [ { riadok, predmet, mnozstvo, mj, vykres|null, nakup_cena_mj|null,
                                  predaj_vzorec_excel: "=F7*1.2", dodavatel|null, poznamka|null } ] } ],   // 9 sekcií, 51 položiek
  poznamky: [2 texty], termin_realizacie: text, platobne_podmienky: [ { podiel: 0.5, udalost } ×2 ],
  kontrolne_sucty_excel: { naklad_bez_dph: 7411.31936, predaj_bez_dph: 8893.583231999999 } }
```
Čísla sú JSON čísla (float) – do decimal.js ich treba prevádzať z textu (`String(x)`), nie aritmetikou.

Zhoda: 9 sekcií v rovnakom poradí a s rovnakými názvami, 51 položiek s rovnakými riadkami; množstvo, MJ, výkres,
nákup (4× null), dodávateľ (Majer 5×: R9, R36, R37, R38, R42), poznámka (R9 „bezpecnostne dvere“ = K9) a vzorec
predaja (`=F{r}*1.2` všade) sa zhodujú s Excelom.

Rozdiely:
1. Predmet je orezaný o medzeru na konci v R9, R22, R49, R80, R81 (žiadúce).
2. **Poznámky sú z pôvodného zošita**: „V cene nieje zahrnutý prípadný náter zarubne vchodových dverí“; opravený Excel B102
   má „nie je … zárubne“. Prototyp `Main.dc.html` má ešte tretie znenie: „V cene nie je … zárubne vchodových dverí.“ a
   „Nivelácia do hrúbky 3 mm.“ (Excel: „Nivelizácia do hrúbky 3 mm“). Odporúčanie: brať text z opraveného Excelu.
3. `dph_excel: 0.2` je zastarané – sadzba je `Zhrnutie!H3 = 0,23`.
4. `kod: "1"`, `nazov: "Stavba_Práca"` – v aplikácii `stavba-praca` / „Stavba – práca“.
5. `kontrolne_sucty_excel.predaj_bez_dph = 8893.583231999999` je float šum (Excel I97 = 8893.583232).
6. Seed nemá režim ceny (implicitne inherit cez `prirazka_default`), väzby na výmery, súčty sekcií ani číslo položky.

## 11. Opravený vs. pôvodný zošit (bod 7)

55 zmenených buniek + nový hárok Opravy; zodpovedá hárku Opravy aj `chyby_v_exceli.md` (body 1–5, 10):

| Hárok!bunka | Pôvodne | Opravené | Bod |
| --- | --- | --- | --- |
| 40 DPH buniek (18 hárkov × 2 + Zhrnutie C24, D24, C31, D31) | `=…*0.2` | `=…*Zhrnutie!$H$3` | 4 |
| Zhrnutie!G3, H3 | — | „Sadzba DPH“, 0,23 (žltá) | 4 |
| Zhrnutie!C18 / D18 | `='Vstavaný nábytok'!K49` / `I49` | `…K57` / `I57` | 1 |
| Zhrnutie!D28 | `='Režijne náklady'!G3` | `…G29` | 2 |
| Mobiliár!C23 | text „3,426           2,934“ | `=3.426+2.934` | 3 |
| Mobiliár!K23 / M23 | `=J23` / `=L23` | `=J23*C23` / `=L23*C23` | 3 |
| Mobiliár!O20, O27, O28 | `=K-M` | `=M-K` (zisk položky) | — |
| Okná!N9 | `=M9/K9` | `=M9/I9` | 10 |
| Vstavaný nábytok!B68 | „500% po podpise ZoD“ | „50% …“ | 5 |
| Režijne náklady!A1 | 17 | '18' | — |
| Stavba!B102 | „nieje … zarubne“ | „nie je … zárubne“ | — |

Všetky opravené bunky majú komentár s pôvodnou hodnotou; jedinou zmenou mimo hárku Opravy je štítok Zhrnutie!G3.
Pôvodné Zhrnutie: bez DPH 40 620,23 €, zisk 7 709,04 €, DPH 8 124,05 € (20 %), C18 = 759,65 € (iba šatník 15), D28 = 0.
Rozdiely 25 106,40 € (bod 1), 337,14 / 404,57 € (bod 3) a 1 983,94 € DPH (bod 4) skript potvrdil.

## 12. Nekonzistencie

Excel (nové, nie sú v `chyby_v_exceli.md`):
1. Batérie K76/M76 bez sekcie „Vaňa / Batéria“ a K26/M26 bez R35 – kap. 7.3.
2. Elektro I29 = H29*C30 (+15,40 €); I28, I38 odkazujú na susedný riadok (dnes bez vplyvu).
3. Stavba_materiál I76 = SUM(I7:I14) a dvojité počítanie sekcií 2–4 v G76; skryté riadky 15–74 s prirážkou 0 % (`=F*1`).
4. Klimatizácie: chýba 6 cien práce, nie 5.
5. Zhrnutie E3 „Obch. prirážka“ nad stĺpcom zisku.
6. Poradie a čísla hárkov (Dvere 10 / Svietidlá 11) nesedia so Zhrnutím; názov „Svietidlá “ s medzerou.

Zadanie, dizajn, seed:
7. pôvodné zadanie aj Handoff považujú 66 131,21 € za správnu sumu, hoci obsahuje chyby z bodu 1 a 2.
8. Prototyp (`Main.dc.html`, `MODS`) hlási pri module 2 „20 bez ceny“ (skutočne 46) a pri module 13 „3 bez ceny“ (skutočne 6).
9. Prototyp nastavuje v seede Stavby R42 `fixed 75`, R94 `own 0.2` a R25 prerušenú väzbu. Súčty to nemení, ale cieľ
   9 000 € by potom dal **21,48 %** namiesto zlatých 21,44 %. Seed Stavby treba importovať celý ako `inherit`.
10. staršie zadanie bod 6 píše „Práce burácie“ (Excel aj seed: „Práce búracie“).
11. Handoff `termin.rezim` je iba `dohoda | datumy`; 11 hárkov má „cca. 5 týždňov“, Stavba_materiál prázdny termín
    a Režijné náklady termín vôbec nemajú.
12. Zadanie definuje `list` ako „nákup = cenník × (1 − rabat)“ bez predaja; Handoff a Excel: predaj = cenník.

## 13. Otvorené otázky

1. **Batérie**: zopakovať chybu Excelu (6 položiek mimo súčtu, potrebný príznak „nezapočítať“ v modeli) alebo
   opraviť (Batérie 5 633,89 €, zákazka 66 984,72 € bez DPH – zmenia sa zlaté hodnoty)?
2. **Elektro R29**: pevná cena 30,80 € (Excel) alebo 15,40 € (vzorec)?
3. Klimatizácie: množstvá 36 položiek a 6 cien práce dodá klient.
4. Stavba – materiál: 46 cien, MJ pre 45 riadkov (podľa stĺpca ks/kg alebo m2/bm?), skryté riadky importovať?
   Prirážka 10 % (navrhnuté) alebo 0 % ako v skrytých riadkoch?
5. Prirážka modulu pre Podlahu a Čalúnenie (žiadna spoločná, navrhnuté `null`); Okná a Mobiliár 0 % (predaj za nákup) – zámer?
6. Elektro „Zásuvky a vypínače“: 14× `own 0,38` alebo prirážka sekcie 0,38?
7. Kam uložiť orientáciu (Dvere), typ (Kovovýroba, Drez), profesiu (Réžia) – do popisu alebo nové pole?
8. Nezaradené texty: Elektro B104–105 (videovrátnik, zvonček) a Zhrnutie B35–38 (upratovanie, dovoz materiálu,
   vynáška, kľúče) – nenacenené položky alebo poznámky?
9. Termín „cca. 5 týždňov“ – nový režim (lehota/text) v `termin`?
10. Opraviť preklepy v textoch pre klienta (Vstavaný B70 „odovzdanía podpásaní“, Okná „trojskolm“, Elektro „pvodných“)?
11. Miestnosť s viacerými kódmi („1.03, 1.04“, „1.03 a 1.04“, „1.02, 2.02“) a výkres „05_01, 05_02“ – zoznam alebo text?
12. Sekcie v blokových hárkoch (Svietidlá, Elektrospotrebiče, Mobiliár …): jedna sekcia s názvom modulu (navrhnuté) alebo blok = sekcia?
13. Dodávateľ zo sekcie (MVBB, Motešický, SECAM, HH) dediť do položiek (navrhnuté) alebo nechať prázdny?
14. Stavba – poznámky: text z opraveného Excelu (navrhnuté), zo seedu, alebo z prototypu?
15. Splátky: počítať z nezaokrúhlenej sumy s DPH (dáva zlaté poradie 5 469,55 + 5 469,56)?
16. ~~Zobrazenie DPH modulu: round(základ × 0,23) = 2 045,52 alebo s DPH − základ = 2 045,53?~~ Rozhodnuté (ANALYZA R4):
    DPH = s DPH − základ = 2 045,53; `excel-sucty.json` a skript to tak počítajú.

## 14. Popis JSON výstupov

`excel-sucty.json`
- `moduly[]`: `poradie, kod, nazov, harok, skupina, prirazkaModulu, naklad, predaj, zisk, pocetPoloziek, bezCeny,
  bezMnozstva` (podľa zadania) + `bezMj, mimoSuctuExcelu (riadky), nakladNezaokruhleny, predajNezaokruhleny,
  prirazkaEfektivna, dph, sDph, pocetPodlaRezimu, zhrnutieRiadok`; `dph` = `sDph` − `predaj` (ANALYZA R4).
- `zakazka`: `bezDph, dph, sDph, zisk, naklad, sadzba` + nezaokrúhlené hodnoty, `bezRezie`, `rezia`, `prirazka`.
- `stavba`: `sekcie[]`, `sDph`, `dph`, `splatky`, `ciel9000`. `alternativy`: kap. 8.7. `zaokruhlovanie`: pravidlá z kap. 8.

`excel-mapovanie.json`
- `spolocnePravidla` (kap. 2), `zhrnutie` (bunky, vzorce, nezaradené texty).
- `harky[]`: `poradie, kod, nazov, harok, skupina, nadpisHarku, rozsah, riadokHlavicky, hlavicky[] (riadok, podhlavicka,
  blok, podnazov), rozsahPoloziek, stlpce (písmeno → rola), stlpceMnozstva, skryteRiadky, pravidloSekcie, sekcie[]
  (riadok, nazov, zdroj, sucty, dodavatel), suctovyRiadok, dph, sDph, zhrnutie, poznamky, termin, platby,
  nezaradeneTexty, rezimCeny (prirazkaModulu, pravidlo, cetnostPrirazok, pocty), polozky[]`.
- `polozky[]` = očakávaný výsledok importu: `riadok, sekcia (index), blok, cislo, predmet, predmetZdroj, mnozstvo,
  mnozstvoVyraz, mj, vykres, popis, miestnost, vyrobca, rozmer, kodProduktu, typ, orientacia, profesia, dodavatel,
  dodavatelZoSekcie, poznamkaInterna, rezim, nakupMj, nakupVyraz, vlastnaPrirazka, pevnaCena, predajVyraz,
  cennikovaCena, rabat, bezCeny, bezMnozstva, skryty, mimoSuctuExcelu, excelRezimZoVzorca, excelPrirazka,
  excelVzorce, excelHodnoty, anomalie`. Prázdne polia sú vynechané (okrem `mnozstvo`, `nakupMj`, `mj`, `predmet`, ktoré
  sú `null`). Čísla sú reťazce s bodkou.

Test importéra: načítať zošit, porovnať každú položku s `polozky[]` (aspoň `riadok, sekcia, predmet, mnozstvo, mj,
nakupMj, rezim, vlastnaPrirazka, pevnaCena, cennikovaCena, rabat, mimoSuctuExcelu`) a súčty modulov s `excel-sucty.json`.
