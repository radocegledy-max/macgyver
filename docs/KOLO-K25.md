# Kolo k25 – materiál zo spotreby, ceny dodávateľa a kúrenie (pripomienky zadávateľa z 1. 12. 2026)

Kolo k24 je v ostrej (pozri `docs/NASADENIE.md`). Zadávateľ 1. 12. 2026 poslal dokument „naceňovacia APP“
(pripomienky „Stavebné práce a inštalácie“). Píše v ňom, ako ráta rozpočtár:

- **suché zmesi zo spotreby** (lepidlo na sieťku 5 kg na m², poter 20 kg na m² a cm, nivelačka 1,7 kg na m² a mm),
  na celé vrecia, s cenníkovou cenou a „našou“ cenou a s nastaviteľnou maržou;
- **priečky** Ytong / Porfix 8 ks na m², lepidlo podľa šírky tvárnice;
- **SDK strop:** UD po obvode, CD hlavné po 500 mm (prvý a posledný 100 mm od steny), CD priečne po 800 mm, závesy
  po 800 mm;
- **kúrenie:** radiátor podľa výkonu z objemu miestnosti, pripojenie a ventil, stupačka, podlahové kúrenie (ALPEX),
  záložný zdroj;
- **voda a kanál:** tvarovky HT a KG, sprchový žľab 700 / 800 / 900.

Rozbor (čo aplikácia už vie, čo si nastaví sám, čo chýba v kóde) je v `K25/ROZBOR.md`. Klikateľná ukážka na
číslach zadávateľa je v `K25/ukazka/material-zo-spotreby.html`. Peter otázky z rozboru 1. 12. 2026 nechal na
koordinátora: „na toto si odpovedz sam … ak nevies odpovedat daj moznost to nastavit v nastaveniach alebo
v konfiguratoroch“.

Pravidlá kola:

- **výstup 01 – 18 (snímky výstupu a zlaté sady) sa nemení.** Všetko nové sú voliteľné polia definície. Definícia bez
  nich dáva bajtovo rovnaký výsledok. **Seed definície v kóde (`lib/data/jadro/definicie/**`) sa nemenia.**
- Nový obsah ide do ostrej ako **doplnenie** aktívnej revízie (revízia 2). Rozpracované zákazky s obsahom ostanú na
  revízii 1, prázdny konfigurátor vezme novú podobu (k24 R8).
- **Bez novej závislosti.** SQL migrácia nie, s jedinou výnimkou: B4 smie pridať jeden stĺpec s predvolenou hodnotou
  (R1), ak pre nastavenie firmy nie je miesto. Starý kód stĺpec ignoruje, takže návrat k24 ostáva bez obnovy DB.
- Zásady zadávateľa platia ako vždy: nič predoznačené, žiadne potvrdzovanie, jedna vec naraz, ľudská reč, nič
  napevno podľa kódu modulu.

## 1. Rozhodnutia

- **R1 – Ceny s DPH alebo bez (D1).**
  - Cenník ostáva **bez DPH**. DPH pridáva ponuka, výpočty a výstup sa nemenia.
  - Pri zadaní cenníkovej ceny (položka cenníka v Správe aj import) sa dá povedať, že cena je **s DPH**. Aplikácia
    ju prepočíta sadzbou z Nastavení (÷ 1,23) a pri položke ukáže obe ceny: „4,10 € s DPH = 3,33 € bez DPH“.
  - Nastavenie firmy v Správe → Ceny a prirážky: „Cenníkové ceny dodávateľov zadávam: bez DPH / s DPH“. Je to iba
    predvolený režim formulára a importu, pri každom zadaní sa dá prepnúť. Predvolené je **bez DPH**, čiže dnešné
    správanie – nič sa nezmení potichu.
  - Import: stĺpec alebo prepínač pri importe „Ceny v súbore sú s DPH“.
- **R2 – Marža a prirážka (D2).**
  - Výpočet ostáva **prirážka na nákup**: predaj = naša cena × (1 + prirážka).
  - Kde sa prirážka nastavuje alebo ukazuje, je pri nej **aj marža z predaja**: „prirážka 25 % · marža 20 %“. Platí
    to pre posuvník v zákazke, prirážku konfigurátora v Správe, vlastnú prirážku položky a predvolenú prirážku
    firmy. Kto rozmýšľa v marži, nemusí rátať.
- **R3 – Cena z cenníka dodávateľa ako nákup (`cennikAkoNakup`).**
  - Definícia konfigurátora môže zapnúť „cenník − rabat = naša cena, predaj = naša cena × (1 + prirážka)“. Dnes je
    pri cenníkovej cene režim „predávam za cenníkovú, zarábam rabat“.
  - Cenníková cena ostane v snímke ceny iba na zobrazenie. Pri „Zobraziť náklad a zisk“ je vidno „cenník 4,10 € ·
    rabat 10 % → naša 3,69 € · predaj 4,06 € (+ 10 %)“.
  - Bez poľa ostáva dnešný režim.
- **R4 – Vrecia, nie kg (D3).**
  - Riadok v ponuke ide predvolene **v celých baleniach**: „Baumit Estrich – poter · 88 vriec × 4,06 €“. Na
    obrazovke je vždy aj kg a „vychádza X € na m²“ (s rezervou a celými vrecami).
  - Riadok spotreby v definícii môže prepnúť „V rozpočte: v baleniach / v jednotke spotreby (bm, kg)“ (`riadokV`).
    Profily SDK tak idú v bm s cenou za bm a počtom celých profilov vo vete.
- **R5 – Hrúbka číslom (`cisloPrace`, min / max).**
  - Práca môže mať číselný parameter s rozsahom, napríklad Poter „Hrúbka [5] cm · 3 – 8 cm“.
  - Mimo rozsahu sa počíta so zadaným číslom. Pri poli je veta „Hrúbka 10 cm je mimo 3 – 8 cm – overte.“ a bod
    v Kontrole pred odoslaním. Nič sa neblokuje.
  - Materiál násobí spotrebu „číslom pri práci“: 20 kg na m² × 5 cm.
- **R6 – SDK strop rastrom (D4).**
  - „100 cm od steny“ je **100 mm**.
  - Hlavné CD idú **pozdĺž dlhšej strany** miestnosti. Nový základ spotreby „raster“ ráta rady, dĺžku a body
    z rozmerov každej miestnosti.
  - V definícii sa nastaví smer (dlhšia / kratšia strana), rozostup hlavných (500 mm) a priečnych (800 mm),
    rozostup závesov (800 mm), odstup od steny (100 mm) a dĺžka profilu (3 / 4 m). Všetko je predvolené podľa
    zadávateľa a správca to zmení.
  - UD profil a páska pod profil sa rátajú z obvodu.
- **R7 – Radiátor z výkonu (D5).**
  - Potrebný výkon = objem miestnosti (podlaha × výška) × W na m³.
  - V definícii 03 je „Potrebný výkon na m³“, predvolené **40 W/m³**.
  - V zákazke to rozpočtár zmení pre celé 03 číslom alebo čipmi „novostavba 25 · zateplený 35 · nezateplený 45“
    (hodnota z definície je predvolená v poli, nie predoznačená voľba).
  - Typ radiátora sa navrhne z pásiem výkonu, ktoré nastaví správca, a veta to povie: „Obývačka 52 m³ × 40 W =
    2 080 W → Doskový 22 600 × 1400“.
  - Výber konkrétneho radiátora z cenníka podľa W kolo nerobí.
- **R8 – Polia, ktoré jadro vie, editor ukáže všade.** Pri každej dlaždici pod „Ďalšie možnosti“ sú počet na
  jednotku, rezerva, balenie, pásma (plochy / objemu / výkonu) a „Iba pri voľbe“ (rozbor §1 X), nielen pri
  dlaždiciach k17.
- **R9 – Obsah z pripomienok sa doplní do aktívnej revízie (doplnenie k25).**
  - Jednorazové a opakovateľné doplnenie **iba pridá** chýbajúce dlaždice, riadky a položky podľa id. Nič, čo
    správca zmenil, neprepíše.
  - Hodnoty, ktoré zadávateľ v dokumente napísal sám, sa v novej revízii zmenia: nivelačka 1,7 kg na m² a mm, UD
    z obvodu, tvárnice 8 ks na m².
  - Ceny majú nové položky iba tam, kde ich zadávateľ napísal: Baumit Estrich 4,10 € s DPH, nivelák 14,19 € s DPH,
    lepidlo 7,20 € za 25 kg, sieťka Vertex 1,07 €/m². Ostatné nové položky dostanú cenu „príklad“ ako pri naplnení
    k13 – k17.
  - Tvarovky HT a KG sú katalóg (položky cenníka) **bez ceny a bez automatických sád**. Zadávateľ ich ceny
    naimportuje zo svojho cenníka, rozpočtár ich pridá vlastnou položkou s našepkávaním.
  - V 02 sa zapne cena z cenníka dodávateľa ako nákup (R3) – zadávateľ chce vidieť cenníkovú a našu cenu a maržu.
- **R10 – Kolo nemení existujúce zákazky.** VZOR a rozpracované zákazky ostanú na revízii 1. PDF a XLSX zákazky VZOR
  majú po nasadení rovnaký súčet (66 527,76 €).

## 2. Balíky a územia

| Balík | Vetva / worktree | Port · DB | Vlastní | Nesmie |
|---|---|---|---|---|
| **B1 – jadro spotreby a ceny, obrazovka zákazky** | `k25-b1` · `/srv/macguyver/wt/k25-b1` | 3321 · w3 | `lib/kalkulacia/**` (okrem nových súborov B4), `lib/konfigurator/**`, `lib/operacie/**`, `lib/store/**`, `components/modul/**`, Kontrola pred odoslaním | Správa, seed definície |
| **B2 – editor konfigurátora** | `k25-b2` (z kontraktu B1) · `/srv/macguyver/wt/k25-b2` | 3322 · w4 | `components/sprava/konfiguratory/definicia/**`, `lib/sprava/definicia/**`, `lib/sprava/akcie-definicie.ts` | jadro (iba volá), cenník |
| **B3 – doplnenie obsahu k25** | `k25-b3` (z kontraktu B1) · `/srv/macguyver/wt/k25-b3` | 3323 · w5 | nový `lib/data/jadro/doplnenie/**`, napojenie v `lib/data/jadro/naplnenie-spravy.ts` a `scripts/db/napln-spravu.ts` | `lib/data/jadro/definicie/**`, jadro, editor |
| **B4 – ceny s DPH a marža v Správe** | `k25-b4` · `/srv/macguyver/wt/k25-b4` | 3324 · w6 | `components/sprava/cennik/**`, `components/sprava/ceny/**`, `components/sprava/konfiguratory/{NastaveniaKonfiguratora,SpravaKonfiguratorov}.tsx`, `lib/data/sprava/{import,ceny}.ts`, `lib/sprava/vstupy.ts`, nové `lib/kalkulacia/dph-cennika.ts`, `lib/db/schema/nastavenia.ts` + jedna migrácia (iba ak treba) | jadro konfigurátora, editor |

**Spoločné:** `lib/kalkulacia/marza.ts` (`marzaZPrirazky`) je v základe vetvy `k25` od koordinátora. Kontrakt typov
(nové polia definície, zod, `overDefiniciu`) je prvý commit B1 („k25 B1 kontrakt: …“). B2 a B3 začínajú z neho.
B1 ho potom mení iba po dohode s koordinátorom.

**Poradie zlúčenia do `k25`:** B4 → B1 → B2 → B3. Potom záverečná fáza C: šev, celá sada E2E pri troch šírkach,
dokumentácia, generálka nad kópiou ostrej.

## 3. Odchýlky od návrhu

(doplnia balíky)

### B4 – ceny s DPH a marža v Správe

- **Miesto nastavenia:** nový stĺpec `nastavenia.zadanie_cien_s_dph` (`boolean not null default false`, migrácia
  0018). Iné miesto nebolo: `vypocet_miestnosti` (jsonb) sa kopíruje do verzie zákazky, zastarané `firma_*` /
  `ponuka_*` číta návrat na k24. Starý kód stĺpec nečíta – návrat k24 bez obnovy DB.
- **Voľba v Ceny a prirážky sa ukladá s formulárom „Uložiť prirážky a DPH“** (ako sadzba DPH a prirážky) – čipy
  „bez DPH / s DPH“, hláška povie, čo zmena znamená. „Vrátiť“ po uložení nemajú ani ostatné spoločné pravidlá; História
  zmien ukáže „Cenníkové ceny dodávateľov zadávam: bez DPH → s DPH“.
- **Prepočet robí server** sadzbou z Nastavení v čase uloženia (`cenaBezDph`, 4 desatinné miesta); formulár ukazuje tú
  istú vetu a náhľad predaja sadzbou z načítania stránky. V zozname a detaile ostáva cena bez DPH; zadaná cena s DPH je
  v hláške po uložení a v AuditLogu („zadané 4,10 € s DPH“ v Histórii zmien). Prepínač DPH vo formulári má iba Admin.
- **Import:** voľba „Ceny v súbore sú s DPH“ je pred výberom súboru aj v náhľade (prepnutie náhľad prepočíta, použitie
  pošle tú istú – iná voľba = konflikt odtlačku). Stĺpec „S DPH“ (áno / nie, aj „s DPH“ / „bez DPH“; aliasy „Cena je
  s DPH“, „Ceny sú s DPH“) má prednosť, prázdna bunka = voľba, iná hodnota = chybný riadok. Export stĺpec „S DPH“ nemá
  (cenník je bez DPH); súbor s tvarom exportu (stĺpce iba z exportu, napr. „Predaj / MJ“) bez stĺpca „S DPH“ sa ani pri
  voľbe s DPH neprepočíta – poistka proti dvojitému prepočtu, náhľad to povie.
- **Zadanie marže namiesto prirážky sa nerobí:** pole prirážky má číselnú klávesnicu (na telefóne by „marža 20“ nešlo
  napísať), skrytý druhý význam poľa by potreboval vysvetľujúcu vetu pri každom poli a spätný prepočet dáva neokrúhle
  prirážky (marža 30 % = prirážka 42,857… %). Marža sa ukazuje naživo pri písaní – kto rozmýšľa v marži, vidí ju hneď.
- **Kde je marža:** pri predvolenej a minimálnej prirážke firmy aj konfigurátora („marža z predaja 20 %“ v nápovede
  poľa, prázdne pole = marža spoločnej hodnoty), pod poľami tabuľky Prirážky konfigurátorov (aj pod minimom), v zozname
  Konfigurátory, v súhrne ceny položky, v náhľade predaja a pri vlastnej prirážke položky, v hlavičke konfigurátora
  zoznamu cenníka (iba pri jednej prirážke). Pri cenníkovej cene (predaj = cenník) marža nie je – prirážka sa neuplatní.
- Na úzkom paneli položky (432 px) sú prepínače „Nákup / MJ · Cenník a rabat“ a „bez DPH · s DPH“ pod sebou.

### B1 – jadro spotreby a ceny, obrazovka zákazky

- **Kontrakt** (commit „k25 B1 kontrakt“, 5f5ba5e) je presne podľa zadania; rozmery rastra sú v **m** (`rozostup`,
  `odSteny`, `rozostupBodov` – editor ich smie ukazovať v mm). `odSteny` musí byť > 0 (podľa zadania) – prvý rad pri
  stene sa zadá napr. 0,001 m. `riadokV` neoveruje, že MJ riadku = jednotka spotreby (UD: jednotka „m“, MJ „bm“).
- **W na m³ zákazky** je `KonfigModulu.vykonNaM3` (operácia `konfig.nastav`, kanonický tvar iba keď je zadaný). Starý
  kód ho pri načítaní zahodí (`normalizujKonfig`) – návrat na k24 bez obnovy DB. Zmena W na m³ nemení typ už
  pridaných radiátorov; veta pri radiátore ponúkne „Zmeniť na …“ (ako plocha pri klimatizácii k17).
- **Riadok v jednotke spotreby** hovorí „45 m → 12 ks po 4 m = 48 bm“, nie „12 profilov“ – definícia názov balenia
  nemá (kontrakt má iba `riadokV`).
- **„vychádza X € na m²“** je iba pri základe v m² (plochy) – riadok z obvodu, dĺžky alebo rastra ju nemá („€ na m“
  priečky či „€ na ks“ by nič nepovedali). Je pri každom riadku spotreby v m² aj v doterajších definíciách 02 (iba
  obrazovka, výstup sa nemení – dva testy `pohlad-material` dostali dovetok). Skupina: „Spolu za … · vychádza X € na
  m²“ zo sumy skupiny (aj s vlastným materiálom) ÷ množstvo práce v m².
- **Číslo mimo rozsahu** je v Kontrole pred odoslaním aj v paneli Agent cez `suvislostiModulu` (`suvislostiRozsahu`,
  kľúč `…:mimoRozsahu`) – ako ostatné súvislosti stíši „Ponuka je pripravená“, súhrn pri odoslaní povie „čísla mimo
  rozsahu“. Nič neblokuje.
- **Cena z cenníka ako nákup:** riadok ide `inherit` bez `cennikovaCena` a `rabat` (do položky nejdú); obrazovka berie
  cenník a rabat zo snímky ceny. `poliaCeny` má piaty argument `RezimCenyDefinicie` (boolean alebo definícia) – Správa
  (náhľad) ho volá s booleanom, pri `cennikAkoNakup` treba predať definíciu.
- **Marža:** posuvník „marža z predaja 9,09 %“ (naživo, rovnaké percentá ako Správa B4). V spodnej lište ostáva
  „prirážka 10,0 %“ (1 desatinné miesto – E2E k4) s dovetkom „· marža 9,09 %“; detail riadku a editor režimu ceny majú
  percentá ako Správa („20 % · 16,67 %“).
- Číselné pole s rozsahom ukazuje číslo bez zbytočných núl („Hrúbka [5] cm“), ostatné čísla ako doteraz („4,00“).
- Mimo územia (nutné kvôli kontraktu): `lib/sprava/definicia/texty.ts` – `jednotkaZakladu` volá spoločnú
  `jednotkaZakladuSpotreby` jadra (aj raster); `components/sprava/konfiguratory/definicia/FormularSpotreby.tsx` – násobok
  „číslo pri práci“ sa zatiaľ nekreslí (editor doplní B2).
