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

### B2 – editor konfigurátora

- **Náhľad na miestnosti 5 × 4 m je iba pri rastri** (`MIESTNOST_NAHLADU`, 5 × 4 × 2,6 m). Ostatné základy majú ako
  doteraz vzor „Pri 10 m²“ (tá istá veta ako v zákazke) – pri poteri vychádza rovnako 14,52 € na m².
- **Riadok ceny je pod vetou výpočtu**, nie vo vete ako v zákazke – veta `[data-rz="veta-vypoctu"]` je tá istá ako pri
  riadku v zákazke (existujúce E2E k13 sa nemenia).
- **„Podľa spotreby“** ráta s predajnou cenou (naša × prirážka) – pri číslach zadávateľa „2,64 € na m² pri 1 cm“ (ukážka
  mala 3,28 € s cenníkom s DPH); pri riadku v jednotke spotreby sa nedelí balením, cena je za bm.
- **Veta rastra** je veta jadra B1: rozostup v m („po 0,5 m“), profily ako „ks“ („→ 12 ks po 4 m = 48 bm“), pri spotrebe
  inej ako 1 bez rozpisu po miestnostiach. Názov balenia definícia nemá, MJ riadku je bm.
- **„V rozpočte“ a smer rastra** sú výbery (select), nie prepínač – pri 390 by dlhé popisy pretekali. V editore sa raster
  zadáva v mm (celé číslo), v dokumente sa ukladá v m.
- **Cena z cenníka:** kontrakt pozná iba `cennikAkoNakup: true`. „Predávam za cenníkovú“ sa preto neuloží ako hodnota –
  po načítaní nie je zvolené nič a veta povie, že platí doterajšie správanie (nič predoznačené).
- **Pásma:** výber „Navrhnúť typ podľa: nenavrhovať / plochy / objemu / potrebného výkonu“ nahradil zaškrtnutie k17
  „Navrhnúť podľa plochy miestnosti“ (funkcia tá istá, pribudla veličina). Prvé pásma výkonu pri uložení dlaždice doplnia
  `vykonNaM3` s predvolenými hodnotami (inak by overenie definíciu neuložilo).
- **Potrebný výkon na m³** sa mení iba v boxe na stránke konfigurátora; panel dlaždice ukáže hodnotu a povie, kde ju
  zmeniť. **R2 (marža)** je v editore iba v príklade ceny z cenníka (prirážku konfigurátora rieši B4).
- **R8 – „Ďalšie možnosti“:** kde pole je, rozhoduje uložená podoba súčasti a parametra (pole, do ktorého správca píše,
  sa nepresunie). **Balenie voľby a „Rezerva na prerez“** (rezerva výskytu) ostávajú v editore iba pri kartách (05 / 09) –
  na 01 – 04 sa nerozšírili (rozhodnutie koordinátora, hranica kola).
- Mimo územia: `lib/data/sprava/definicie.ts` (`castiDefinicie` – `cennikAkoNakup` v časti „volby“, `vykonNaM3` ako
  vlastná časť; inak by sa samotná zmena týchto polí neuložila) a `components/sprava/historia/popisy.ts` (názvy častí).

### B3 – doplnenie obsahu k25

1. **Revízia na čerstvom seede bez zákazky ostane 1** – `ulozDefiniciuDb` nepoužitú revíziu upraví na mieste (copy-on-write
   iba pri revízii, ktorú používa zákazka). So zákazkou na revízii 1 (ostrá) vznikne revízia 2. *Generálka (§6):* nad
   existujúcou DB doplnenie zakladá novú revíziu aj pri nepoužitej revízii (03 a 09 v ostrej) – na mieste iba revízia
   z tej istej transakcie (nová inštalácia).
2. **Ceny lepidla StarContact a sieťky Vertex sú brané s DPH** ako v schválenej ukážke (výslovne s DPH sú v pripomienkach
   iba Estrich a nivelák): Estrich 4,10 → 3,3333 €, StarContact 7,20 → 5,8537 €, nivelák 14,19 → 11,5366 €, Vertex 53,50 →
   43,4959 €, rabat 0. **Bod na overenie u zadávateľa.**
3. **Vertex je rolka 50 m²** (1,07 €/m² × 50 = 53,50 € s DPH) – variant nevie zmeniť MJ riadku, riadok sieťky je v rolkách.
4. **Sieťka:** nový parameter `k25-sietka` (Sklotextilná / Vertex) bez predvolenej voľby; riadok `siet` dostal cenu podľa
   voľby (`inak` = dnešná sklotextilná) a `variant` – bez voľby výstup ako doteraz.
5. **Lepidlo na tvárnice:** spotreba 1 kg na m² × násobok „podľa hrúbky“ (hodnota = kg na m² pri hrúbke), veta „× 2 podľa
   hrúbky“; 50 a 75 mm sú príklad (0,2 kg na cm).
6. **Porfix:** zmenila sa podmienka hrúbky v 01 (aj pri Porfixe) a podmienka riadku „tvárnice vlastnej hrúbky“ (bez 30
   a 37,5 cm); Porfix má vlastné riadky (tvárnice 50 – 375, vlastná hrúbka, Lepidlo PORFIX); PUR pena a rohovník ostali
   iba pri murovanej priečke.
7. **Ventil a pripojenie:** rohový a priamy = ručný ventil bez termostatickej hlavice (spiatočka ostáva); termostatický
   alebo bez voľby = dnešné riadky (podmienka 4 existujúcich riadkov); spodné pripojenie pridá H-šrúbenie.
8. **Radiátor:** pásma výkonu sú na existujúcom parametri typu – nový radiátor (kladenie, štarty, návrh) dostane typ 22
   podľa výkonu; typ 21 ostáva voľbou a pre miestnosť bez rozmeru alebo „Inde“. **„Kompletná zdravotechnika“ v novej
   zákazke má preto iné radiátory a sumu.** Zmena W na m³ mení typ iba cez „Zmeniť na …“ (B1).
9. **Žľab:** dĺžku nesú nové riadky žľabu a roštu, dnešné riadky platia „bez dĺžky“.
10. **Súvislosť na 04 („elektrika!“)** pri podlahovom kúrení a záložnom zdroji je tichá veta s odkazom („… v konfigurátore
    Elektroinštalácia sa elektrický prívod neráta.“ + Otvoriť) – v paneli Agent a v Kontrole, v bloku výskytu nie.
11. **Krok Podlahové kúrenie** má sekciu „Ústredné kúrenie - podlahové kúrenie“ – založí sa v zákazke pri prvom riadku.
12. **Materiál na poter a omietku** ráta z množstva práce (m² výskytu, aj z vlastného množstva), nie z veličiny miestností.
13. **História zmien:** operácia `sprava.doplnenie` patrí pod filter „Naplnenie Správy zo vzoru“; vlastný popis
    „Doplnenie podľa pripomienok (k25) – …“ doplnila fáza C (§5).
14. **`castiDefinicie`** bez `cennikAkoNakup` a `vykonNaM3` – opravil B2 (pozri vyššie), doplnenie ich zapíše s ostatnými
    zmenami.
15. **Existujúce položky 02 s cenníkovou cenou:** v čerstvom seede žiadna, v ostrej podľa rozboru tiež žiadna (ostrá DB
    sa nečítala). Keby nejaká bola, v novej zákazke bude jej predaj cenník × (1 − rabat) × (1 + prirážka) namiesto
    cenníkovej ceny; nové ceny zadávateľa (rabat 0): predaj = cenník × 1,10 (Estrich 3,6666 €); nivelák dnes nákup 13,20
    a predaj 14,52 € (príklad), po doplnení nákup 11,5366 a predaj 12,69 €.
- **Hodnoty „príklad“** nových položiek (01 predaj ÷ 1,2 ako seed, 02 – 09 podľa ukážky a bežných cien) a tvarovky HT / KG
  (73 položiek bez ceny) sú v `K25/b3/SPRAVA.md` §6. Fáza C zmenila nákup „príklad“ 01 na 4 desatinné miesta (8,3333 /
  11,6667 / 21,6667 € – predaj presne 10 / 14 / 26 €) a názvy riadkov (§5).

## 4. Prechod očami fázy C

Zadávateľ – správca (Ceny a prirážky „s DPH“, Baumit Estrich 4,10 € s DPH s rabatom 10 %, editor 02 Materiál na poter,
03 pásma radiátora) a rozpočtár (byt 4 izby, kúpeľňa, WC: 01 Poter, Stierkovanie, SDK strop; 02 „Materiál ku všetkým
prácam“; 03 radiátory z výkonu a podlahové kúrenie v kúpeľni; 09 sprcha so žľabom 80 cm; Kontrola → PDF; agent; skript
zákazky; Čitateľ) pri 1 440, 1 024 a 390, svetlý aj tmavý. Čo by netechnický človek nepochopil, je opravené:

| Nález | Oprava (fáza C) |
|---|---|
| Správa → Položky a ceny ukazovala pri položke 02 „Predaj / MJ = cenníková cena 3,3333 €“, zákazka ju po doplnení predáva za (cenník − rabat) × prirážku = 3,30 € | súhrn, zoznam, hlavička konfigurátora, náhľad novej ceny („Predaj bude 3,30 € – nákup je cenník po rabate 3,00 € a prirážka 10 % · marža 9,09 %“) aj predaj v náhľade importu rátajú ako zákazka (`predajCennika(…, cennikAkoNakup)`, `PolozkaCennika.cennikAkoNakup`, `KontextCennika.cennikAkoNakup`) |
| Poter v rozpočte a PDF „59,32 m² × 9,9960 €“ – nákup „príklad“ 8,33 € × 1,2 | nákup „príklad“ 01 na 4 miesta (8,3333 / 11,6667 / 21,6667 €) – predaj presne 10 / 14 / 26 € |
| riadok „Baumit Estrich – poter – poter“ | „Baumit Estrich – poter“ (D3 – názov položky už „– poter“ má) |
| dva riadky „CD profil – sadrokartónový strop“ v ponuke | „CD profil hlavný / priečny – sadrokartónový strop“ |
| História zmien „Zmena – dlaždice a voľby“ pri doplnení | „Doplnenie podľa pripomienok (k25) – dlaždice a voľby / nová položka cenníka / cena v cenníku / MJ položky cenníka“ |
| Kontrola „V miestnosti WC je wC, ale …“ | skratka ostane („WC“) |
| agent „pridaj 4 radiátory“: „Predvolené voľby ostali: Radiátor: Čo sa s ním robí – výmena za nový, Radiátor – doskový typ 22, 600 × 600, Radiátor: …“ trikrát | typ z pásma povie „Pridané: … · typ“, predvolené voľby raz |
| agent „odober omietku“ v zákazke so Starou omietkou: „V konfigurátore nie je: Omietka jadrová.“ | keď najsilnejšia zhoda v rozpočte nie je, rozhodne zhoda medzi tým, čo v rozpočte je |

Ostalo vedome (známe hranice): marža v Ponuke s jedným desatinným miestom a v lište „prirážka 10,0 %“ (E2E k4); cena MJ
s cenníkom na 4 miesta („cenník 3,3333 €“); „pridaj poter 6 cm do obývačky“ ide na AI (pravidlo bez AI zvládne „pridaj
poter“ – „Už je v zákazke: Poter …“); riadok SDK mokré pri 0 m² „0 platní“ (doterajšie správanie riadkov z plochy);
vzorový text v poli „Cenníková cena s DPH“ je doterajšia cena bez DPH; vlastná položka z cenníka v 02 sa predáva za
cenníkovú cenu (cena z cenníka ako nákup platí pre riadky z dlaždíc).

## 5. Fáza C – šev balíkov, doplnenie a návrat, celá sada E2E

Zlúčený stav (vetva `k25`, B4 → B1 → B2 → B3, HEAD 9b33206) prešiel ako celok: brány, doplnenie a návrat na k24 nad
testovacou databázou, šev balíkov v prehliadači (1 440 / 1 024 / 390, svetlý aj tmavý), skript generálky a celá sada E2E
pri troch šírkach.

**Doplnenie ako pri nasadení** (testovacia DB v stave ostrej k24: migrácie, seed a naplnenie **kódom k24** 00d21e4,
zákazky založené kódom k24 – rozpracovaná s 01 / 02 / 03 na revízii 1, prázdna s 01 a 03, kúpeľňa s 09; potom migrácia
0018 a dvakrát `db:napln-spravu` kódom k25): prvý beh „revízia 1 → 2“ pri 01, 02, 03 a 09 (výpis v `docs/NASADENIE.md`),
druhý „doplnenie k25: nič nebolo treba doplniť“. VZOR (66 131,21 € v testovacej DB), rozpracovaná (7 761,87 €) aj
kúpeľňa (2 236,05 €) majú po doplnení **text PDF a hodnoty XLSX bez jediného rozdielu** (k24 pred, k25 po) a ostali na
revízii 1 bez nových dlaždíc; prázdny 01 / 03 ukáže Poter, Omietku jadrovú a krok Podlahové kúrenie; revízia 2 sa otvorí
v editore („podoba 2“), „Uložiť dlaždicu“ bez zmeny nevytvorí revíziu ani záznam Histórie; História zmien ukáže
doplnenie so zdrojom Systém. Na čerstvom seede (nová inštalácia) ostáva „revízia 1“ (úprava na mieste).

**Návrat na k24** (kód `main` 00d21e4 v samostatnom worktree, zostavený a spustený nad tou istou DB po doplnení a po práci
v k25 – zákazka bytu s Poterom, SDK, radiátormi, W na m³ 35, podlahovým kúrením a žľabom, skript agenta, cena „s DPH“):
schéma definície k24 (`strictObject`) **neprečíta revíziu 2 01 / 02 / 03** (3 z 22 revízií – `unrecognized_keys` pri
rozsahu čísla, rastri, `riadokV`; `invalid_value` pri pásme výkonu); Správa → Dlaždice a voľby 01 – 03 „Uložená podoba
konfigurátora sa nedá načítať.“, konfigurátory 01 – 03 zákaziek na revízii 2 aj prázdne 01 / 03 sú tabuľka položiek;
09 (revízia 2) je v poriadku; PDF a XLSX všetkých piatich zákaziek k24 = k25 bajtovo; úprava v tabuľke sa uloží, Vrátiť
funguje, W na m³ ostáva; žiadne HTTP 5xx. Preto **`scripts/db/navrat-k25.sql`**: aktívnu revíziu s poliami k25 vráti na
najnovšiu revíziu bez nich (História, zdroj Systém), nič nemaže; prvý beh „stavba-material / stavba-praca /
zdravotechnika – aktívna podoba späť na revíziu 1 · 6 konfigurátorov v zákazkách ostáva na podobe k25“, druhý „nič
netreba vracať“. Po ňom k24: editory 01 – 03 „podoba 1“, prázdna zákazka má dlaždice a prvá zmena uloží revíziu 1, PDF
bez 5xx. Opätovné nasadenie k25 po návrate: doplnenie „nič nebolo treba doplniť“ (stopa) – revíziu 2 vráti príkaz
z hlavičky skriptu (overené). Nová inštalácia (revízia 1 upravená na mieste): skript vypíše „POZOR … treba obnoviť
databázu zo zálohy“.

**Šev (bod → výsledok, všetko v prehliadači):**

| Šev | Výsledok |
|---|---|
| B2 × B1 – náhľad = zákazka | editor 02 Materiál na poter „Pri 10 m²: 10 m² × 20 kg × 5 cm = 1 000 kg + 10 % rezerva → 44 vriec“ = vzorec zákazky „20 m² × 20 kg × 5 cm = 2 000 kg + 10 % rezerva → 88 vriec po 25 kg · vychádza 14,52 € na m²“; raster v editore aj v zákazke „Obývačka 5 × 4 m: 9 radov po 0,5 m × 5 m = 45 m → 12 ks po 4 m = 48 bm“ |
| B3 × B1 – obsah na číslach zadávateľa | obývačka 5 × 4 m: poter 88 vriec, UD 18 bm (6 ks po 3 m), páska 1 rolka, CD hlavné 48 bm, priečne 28 bm (7 ks po 4 m), 42 závesov, 10 platní; lepidlo na sieťku 5 kg na m² (41,6 m² stien → 10 vriec); nivelačka 1,7; radiátor „Obývačka 52 m³ × 40 W = 2 080 W → Doskový typ 22, 600 × 1400.“, čip „novostavba 25“ → „… 1 300 W – zvyčajne sa tam dáva doskový typ 22, 600 × 1000.“ + „Zmeniť na …“, Vrátiť vráti 40; podlahové kúrenie v kúpeľni (ALPEX 16 31,84 bm, doska, páska, termostat, lisovanie, rozdeľovač); žľab a rošt 80 cm |
| B3 – ceny | Estrich cenník 3,3333 € (4,10 s DPH), rabat 0 → predaj 3,6666 € (ukážka mala 4,06 € pri rabate 10 % a cenníku s DPH); StarContact 5,8537 € → 6,4391 €; s rabatom 10 % „cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)“; cena MJ na 4 miesta (pravidlo cien MJ) |
| B4 × B1 – cenník s DPH a zákazka | Ceny a prirážky „s DPH“ → Estrich „Zmeniť cenu“ 4,10 € s DPH, rabat 10 % → „4,10 € s DPH = 3,33 € bez DPH … uloží sa 3,3333 €“ → zákazka (02 s cenou z cenníka ako nákupom) „cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)“; **Správa ukazovala „Predaj / MJ = cenníková cena 3,3333 €“ – opravené** (§4): „Predaj / MJ pri prirážke 10 % · marža 9,09 % · 3,30 €“; marža „marža z predaja 9,09 %“ pri posuvníku, „prirážka 10,0 % · marža 9,09 %“ v lište, „20 % · 16,67 %“ v detaile riadku, „marža z predaja 16,67 %“ v Správe |
| B3 – existujúce položky 02 s cenníkovou cenou | jediná existujúca položka 02, ktorá má po doplnení cenníkovú cenu, je Samonivelizačná hmota (nivelák): predtým nákup „príklad“ 13,20 € → predaj 14,52 €, po doplnení cenník 11,5366 € (14,19 € s DPH), rabat 0 → v novej zákazke predaj 12,69 €; iná existujúca položka 02 s cenníkovou cenou v testovacej DB nie je; nové položky zadávateľa (rabat 0) predaj = cenník × 1,10 (Estrich 3,6666 €, StarContact 6,4391 €); rozpracovaná zákazka k24 so 02 ostala 7 761,87 € (revízia 1) |
| R8 (B2) | „Ďalšie možnosti“ pri dlaždiciach 01, 03 a 09 podľa tabuľky B2 (§3) – E2E `k25-editor` |
| mimo rozsahu × Kontrola × PDF | Poter 10 cm → veta pri poli, bod Kontroly „01 Stavba – práca: Poter (…): Hrúbka 10 cm je mimo 3 – 8 cm – overte. · Otvoriť“ → skok na krok Murovanie a omietky; PDF 200, „Stiahnuť ponuku (PDF)“ aktívne |
| Čitateľ | pole W na m³ neaktívne, čipy návrhov a „Zmeniť na …“ nie sú, výskyty sa neotvárajú (hrúbka sa nedá zmeniť) |
| Agent | „pridaj poter“ bez AI → „Už je v zákazke: Poter (Murovanie a omietky).“; „pridaj poter 6 cm do obývačky“ a „pridaj omietku jadrovú do spálne“ idú na AI (mock: „Tento príkaz neviem previesť …“) – nič nespadne; „Uložiť zákazku ako skript“ so 4 konfigurátormi a novými dlaždicami → v novej zákazke „Zvolené 4 práce, 3 položky a 8 vecí v 4 konfigurátoroch, +13 627,48 €“ (= zdroj); „pridaj 4 radiátory“ – opravená veta (§4); „odober omietku“ – opravené (§4) |

**Skript generálky** `K25/c/skripty/novinky-k25.mjs` (Playwright, `kopia-admin` / `kopia-rozpoctar`, heslo z `KOPIA_HESLO`, základ
`KOPIA_BASE`, voliteľne `VZOR_SPOLU`): nová zákazka (obývačka 5 × 4 m a kúpeľňa) s kontrolnými číslami 01 / 02 / 03 / 09,
marža, Správa „s DPH“ a späť, cenník Estrich, archivácia zákazky, VZOR (súčet a text PDF) pred a po. Proti serveru fázy C
„všetko prešlo“ (14 bodov).

**E2E celá sada** (build so všetkými opravami fázy C, čerstvá testovacia DB pri každom projekte, globálna príprava
s doplnením k25 ako ostrá; prešlo / preskočené / zlyhalo): desk-1440 **583 / 7 / 0** (26,3 min), lap-1024 **259 / 331 / 0**
(12,0 min), mobil-390 **377 / 213 / 0** (16,9 min); preskočené = testy viazané na inú šírku; nestály test žiadny.
Prvý beh desk-1440 (pred opravami) našiel: specy, ktoré zlyhali **iba kvôli novému obsahu** (upravené – overujú to isté
správanie s novými číslami: `k14-sprava-zdravotechnika` 6 krokov, Kompletná 44 položiek · 2 628 €, záložka Návrhy pri
definícii s pásmami, nová voľba „Doskový typ 33“, lebo typ 22 už je; `k22-b1` radiátory skriptu v troch výskytoch podľa
výkonu; `k24-b2` bod Kontroly dvoch kúpeľní podľa textu – 03 má aj bod „príklad“; `k25-editor` hlavné CD rastrom
z doplnenia, pásma výkonu a cena z cenníka už v definícii, nivelačka 1,7; `k25-obsah` Estrich bez zdvojenia),
**`k14-integracie`, `k14-skladanie-zdravotechnika`, `k14-zdravotechnika`** (správanie vecí k14 – jeden výskyt radiátora,
návrh do miestností s oknom, Kompletná 28 · 3 008,17 €, pás bez plôch) bežia na 03 v tvare k14 (`zdravotechnikaVTvareK14`
v `e2e/priprava/k14-skladanie.ts` – nová revízia bez pásiem výkonu a kroku Podlahové kúrenie, po specu obnova; obsah k25
overuje `k25-obsah`), dve chyby kódu – šev agenta („pridaj 4 radiátory“, „odober omietku“ – §4) a **únik testovacích
definícií**: `pripravDefinicieK25` (`e2e/priprava/k25.ts`) na čerstvej DB menila revíziu 1 na mieste a vracala iba
ukazovatele – 01 s krokmi „Podlahy?“ / „Stropy?“ ostala ďalším specom (k4-cesta, k4-paleta, k4-asistent, k4-ponuka) –
teraz záloha a obnova dokumentu (`obnovDefiniciu`). `db:napln-spravu` nad testovacou DB po sade E2E: „Nič nebolo treba
doplniť.“ a „doplnenie k25: nič nebolo treba doplniť“.

**axe** (WCAG 2.2 AA + best-practice, axe-core 4.14) na obrazovkách zmenených fázou C: položka cenníka 02 (súhrn
a „Zmeniť cenu“ s DPH), História zmien, 02 Materiál s cenou z cenníka a interným údajom, Ponuka s Kontrolou (bod mimo
rozsahu) – pri 1 440 svetlý a 390 tmavý, 10 behov, **0 porušení**, bez vodorovného pretečenia; obrazovky balíkov axe
v ich specoch (`k25-ceny-dph`, `k25-spotreba`, `k25-editor`, `k25-obsah` – súčasť celej sady, 0 porušení).

**Brány:** zlúčený stav 9b33206 – typecheck a lint 0 / 0, `db:generate` bez novej migrácie („No schema changes“), Vitest
s pokrytím 370 súborov / 3 862 testov, build; po opravách fázy C **372 súborov / 3 870 testov**, prahy 100 %
`lib/kalkulacia`, `lib/operacie`, `lib/store` prešli (celkovo 94,48 / 87,86 / 95,13 / 96,64 %) – nové
`lib/agent/k25-c.test.ts` („odober omietku“), `lib/konfigurator/dynamicky/k25-c.test.ts` („pridaj 4 radiátory“ nad
doplnenou 03), doplnené `lib/cennik/cennik.test.ts`, `components/sprava/cennik/k25.test.tsx` (predaj pri cene z cenníka
ako nákupe), `components/sprava/historia/popisy.test.ts` (popis doplnenia), upravené `lib/data/jadro/doplnenie/k25.test.ts`
(názov riadku Estrich); snímky výstupu a zlaté sady 01 – 18 bez úpravy očakávaní.

**Ostalo vedome:** pozri §4 „Ostalo vedome“; návrat na k24 nechá zákazky s obsahom na revízii k25 ako tabuľku položiek
(dáta a výstup bez zmeny) a na novej inštalácii (revízia upravená na mieste) potrebuje obnovu databázy.

## 6. Generálka nad kópiou ostrej (1. 12. 2026)

Čerstvá kópia ostrej DB (400 cien, 424 položiek cenníka, 372 položiek zákaziek, 72 modulov, 8 miestností, 4 verzie,
18 definícií – všetky revízia 1), migrácia 0018 a `db:napln-spravu` kódom k25 (`generalka/db.sh` koordinátora).

**Nález a oprava:** prvý beh dal pri 03 Zdravotechnika a 09 Batérie / sanita „revízia 1:“ **bez šípky** – ich revíziu 1
v ostrej nepoužíva žiadna zákazka, `ulozDefiniciuDb` ju upravil na mieste. Revízia 1 03 by mala polia k25 a návrat na k24
by ju bez obnovy DB neprečítal. Oprava: `ulozDefiniciuDb(…, { zachovatStarsiuReviziu: true })` z doplnenia – revíziu spred
tejto transakcie nemení ani nepoužitú, založí novú; na mieste iba revízia z tej istej transakcie (nová inštalácia).

**Po oprave nad kópiou ostrej:** 01 / 02 / 03 / 09 „revízia 1 → 2“ (počty 4 / 17 / 99 / 6 nových položiek = testovacia DB,
126 spolu), žiadne POZOR; pôvodné ceny (400), zákazky, existujúce položky cenníka (okrem 1 doplnenej prázdnej MJ),
nastavenia, firmy, sekcie a skripty bez zmeny; pôvodné definície 18 z 18 bez zmeny; nová cena popri „príklade“ iba
nivelák (13,20 € príklad → cenník zadávateľa 11,5366 €); `zadanie_cien_s_dph` = f; druhý beh „nič nebolo treba doplniť“.
`navrat-k25.sql` nad kópiou: 01 / 02 / 03 späť na revíziu 1 bez POZOR, druhý beh „nič netreba vracať“; príkaz z hlavičky
vráti revíziu 2.

**V prehliadači nad kópiou (server 3320, kód beb1a3a):** cesta 1 440 / 390 (VZOR 66 527,76 €, každý štart 06 – 18
a Vrátiť = pred), agent, sprievodca 67 802,82 €, import Excelu 65 651,15 €, História, Správa, cenník (export / import
550 položiek bez zmeny), novinky k23 a k24 – všetko prešlo; živá stráž 139 akcií bez cookie / s neplatnou cookie 0 × 5xx
(134 veta o prihlásení, 5 prázdne), neplatné ID 409, cudzí pôvod 403, DB bez zmeny. `novinky-k25.mjs` nad čerstvou kópiou:
VZOR 66 527,76 € a text PDF rovnaký, poter 88 vriec, SDK UD 18 bm · CD 48 + 28 bm · 42 závesov, radiátor „52 m³ × 40 W =
2 080 W → Doskový typ 22, 600 × 1400“, čip novostavba 25, žľab 80 cm, PDF, Správa „s DPH“ a späť, cenník Estrich
s maržou – všetko prešlo. (Pri behu po novinkách k23 hlásil rozdiel VZOR – novinky k23 nechávajú vo VZOR štart okien,
+3 233,28 €; nie chyba k25.)
