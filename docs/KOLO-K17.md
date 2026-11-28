# Kolo k17 – konfigurátory 06 – 18 naraz: rozhodnutia koordinátora, zjednotené schopnosti a postup stavby

Peter 28. 11. 2026: všetkých 13 zvyšných konfigurátorov sa postaví naraz, celé dynamicky a do konca, bez ukážok;
po dokončení a kontrolách sa nasadí. Návrhy stavby (záväzné, kde tento dokument mlčí):

| Skupina | Konfigurátory | Návrh |
|---|---|---|
| N1 | 09 Batérie / sanita / obklad / dlažba / radiátory | `docs/KONFIGURATOR-SANITA.md` |
| N2 | 17 Klimatizácie | `docs/KONFIGURATOR-KLIMATIZACIE.md` |
| N3 | 07 Okná, 11 Dvere | `docs/KONFIGURATOR-OKNA-DVERE.md` |
| N4 | 10 Svietidlá, 12 Drez, batéria a vybavenie kuchyne, 14 Elektrospotrebiče | `docs/KONFIGURATOR-SVIETIDLA-KUCHYNA.md` |
| N5 | 06 Kamenárstvo, 08 Kovovýroba, 13 Vstavaný nábytok, 15 Čalúnenie, 16 Mobiliár | `docs/KONFIGURATOR-VYROBKY.md` |
| N6 | 18 Režijné náklady + testy generického konfigurátora | `docs/KONFIGURATOR-REZIA.md` |

Poradie platnosti: **tento dokument → návrh skupiny → staršie dokumenty** (`docs/PRAVIDLA-VYVOJA.md` pravidlá platia vždy). Kde
návrh odporúča a toto rozhodnutie mlčí, platí odporúčanie návrhu. Každý rozpor, ktorý tu nie je rozhodnutý, nahlás
koordinátorovi v správe a rozhodni ho najmenšou zmenou (nie potichu).

## 1. Rozhodnutia (K1 – K11)

**K1. Pol cent.** Engine sa nemení (precedens k16 §10.1: riadok `own` s prirážkou na 10 miest). Zlaté sady nesú číslo
enginu (N1 179,27 / 374,27, N3 1 844,62 …); rozdiel oproti Excelu / cenníku sa iba zapíše do odchýlok. Žiadne
zaokrúhľovanie predaja MJ na 4 miesta v tomto kole (zmenilo by odtlačky 04 / 05).

**K2. Text pre AI.** Bloky konfigurátorov 06 – 18 nesmú zväčšiť predponu agenta úmerne počtu zapnutých modulov
(`lib/ai/agent.ts:78` dnes dáva bloky všetkých zapnutých dynamických modulov). Pravidlo: blok 01 – 05 ostáva bajtovo
rovnaký a zaradený ako dnes; blok 06 – 18 ide do predpony iba pre **otvorený modul**, inak ich zastupuje jeden krátky
zoznam („Ďalšie konfigurátory: Okná (okno, montáž) …“ – dlaždice bez volieb). Zákazka so všetkými 18 zapnutými má mať
predponu najviac o ~1,5 tis. tokenov väčšiu než dnes pri otvorenom 01. Presný tvar navrhne a zmeria agent B-ag
(stabilná predpona počas relácie kvôli cache).

**K3. Značky miestností.** Nová značka `spalna` (N2) – seed ju pridá šablóne „Spálňa“ (iba pridať, vzor `chodba`
v k15). Existujúce zákazky (ich miestnosti) sa nemenia – vzorová zákazka nemá `wc`, `chodba`, `spalna`; testy a štarty
s tým rátajú (veta „Zákazka nemá …“, „Inde“).

**K4. Ceny „príklad“** dostanú nové položky aj existujúce položky **bez akéhokoľvek záznamu ceny**, ktoré definícia
potrebuje (N2 6 prác, N1 jolly + revízne dvierka …). Poradca cien (`kandidatiCeny`) ich smie ponúknuť – testy, ktoré
rátajú „bez zdroja“ / počty položiek cenníka (`lib/ai/moduly.db.test.ts:116`, `cennik.db.test.ts`, `import.db.test.ts`,
`e2e/k4-sprava-cennik.spec.ts`), sa upravia pravdivo. Obnovené položky N1 (zlúčené importom) sú **nové položky
s cenou firmy** (zdroj `import`, J-N1-8); staré položky sa nemenia ani nedeaktivujú (otázka pre zadávateľa).
LED pásy (N4): nové položky v metroch, staré dve ostávajú.

**K5. Naplnenie (seed) – jeden spoločný pomocník** (zjednotené J-N1-8, J-N2-7, J-N3-8, N4 „naplnDefiniciuModulu“):
nové položky (príklad aj cena firmy), príklad existujúcim bez ceny, `doplnVlastnePrirazky` (aj po založení nových),
značky šablón, `doplnMjPoloziek`, revízia 1, `nastavenie_modulu.definicia_id`, odporúčania / prepojenia na iný
modul, ktoré neprejdú → vynechať a zapísať (vzor 03 `odporucaniaSChybou`). **Poradie:** všetky definície 06 – 18 sa
plnia v jednej transakcii po 01 – 05 tak, aby krížové odkazy (12 ↔ 13, 10 ← 04, 09 ← 01 / 03, 18 ← všetky) videli
cieľ – dvojprechod (najprv definície, potom krížové odkazy) alebo zoradenie podľa závislostí. Každý modul má svoje
naplnenie vo **vlastnom súbore** (`lib/data/jadro/naplnenie/<kod>.ts` alebo podobne) a jeden riadok v registri, aby
definičné balíky nekolidovali.

**K6. Testy starého generického konfigurátora** (N6 §6.2 – 6.5): pomocník `bezDefinicie(kody)` + poistka v globálnej
príprave E2E; `GENERICKY = 'rezijne-naklady'` ostáva (test si definíciu sám zruší). Pomocník a úprava všetkých
dotknutých testov (aj tých, čo berú SANITA, Čalúnenie, Okná, Dvere, Svietidlá ako tabuľkové – N1 §6.2, N3 §7.2,
N4 §9.2, N6 §6.3 – 6.4) prídu **v tej istej dávke** ako seed definícií (fáza A2).

**K7. Prepojenia a súvislosti** – zjednotiť do jednej schopnosti „prepojenie pre veci“ (J-N1-4 + J-N4-1 + J-N4-2:
kusy po miestnostiach, mapovanie voľby s `null` = nenavrhovať, voľba podľa značky miestnosti, pevné parametre, pás za
krok) a jednej rodiny súvislostí (J-N1-5 prepojenia vecí a plôch, J-N3-2 zhoda počtov, J-N6-4 súvislosti zákazky)
v `lib/konfigurator/dynamicky/suvislosti.ts`.

**K8. Frázy agenta** – jedno pole `frazy?: string[]` pri `RychlyStart` aj `Dlazdica` (J-N1-6, J-N3-3, J-N4-5,
J-N6-6) + `NavrhMnozstva.slova?` (J-N3-4) + otvorený konfigurátor nesúperí so svojimi dlaždicami (J-N1-7) + hodiny /
jednotky za názvom (J-N6-6). Voľby / typ veci v príkaze (J-N2-4 + J-N3-6 – jedna schopnosť s príznakom pri parametri)
sú **posledné v poradí** agenta B-ag – ak čas nevyjde, odložiť (pôjdu cez AI).

**K9. Odložené v k17** (do odchýlok, zadávateľovi povedať): J-N4-4 „Naraz:“ pri kartách veci, návrh m² bez Stavby –
práca (N1), multisplit (N2), kontrola prívodu klimatizácie v 04 (N2), šírka dverí (N3), J-N3-7 skript „návrh vo
výbere“ (iba ak ostane čas), rozdelenie výskytu podľa pásiem (J-N2-5 – postaví sa iba veta a čip „Zmeniť na …“, keď
všetky miestnosti výskytu patria do jedného iného pásma).

**K10. Ikony** – všetky nové ikony nakreslí agent obrazovky (B-obr) naraz podľa tabuliek §Ikony všetkých návrhov
(zdieľané názvy zjednotiť: `nabytok`, `sedacka` …). Definícia smie použiť nový názov ikony skôr, než je nakreslený –
`ikonaDlazdice` má záložnú ikonu.

**K11. Vzorová zákazka a existujúce zákazky** – ich ručné položky ostávajú ako „Pôvodné položky (N)“, suma zákazky sa
nasadením nemení (generálka to overí).

## 2. Zjednotené schopnosti jadra (U1 – U28)

Všetky nové polia sú voliteľné (`?:`, `.optional()`); definícia bez nich dáva **bajtovo rovnaký výstup 01 – 05**
(snímky `snimka-0102`, `snimka-03`, `snimka-04`, zlaté sady 05 – odtlačky sa neprepisujú). **Žiadna SQL migrácia.**
Vlastník: A1 = jadro, A2 = naplnenie a testy, B-obr = obrazovka, B-spr = Správa, B-ag = agent / AI / skripty /
súvislosti, B-ik = ikony, D1 – D4 = definičné balíky. Kde je viac vlastníkov, A1 robí typy, zod, `overDefiniciu`,
výpočet a akcie; ostatní iba svoju vrstvu.

| U | Schopnosť (zdroj v návrhoch) | Vlastník | Poznámka koordinátora |
|---|---|---|---|
| U1 | Zdroj `plochyPrace` – karty výrobku nad plochami práce iného konfigurátora (J-N1-1) | A1, B-obr, B-spr | najväčšia (L); 09 je druhý závislý modul od 01 (vedľa 02) – `doplnZavisle` musí zosúladiť 02 aj 09 v jednej dávke, test so strážcom |
| U2 | Balenie výskytu (J-N1-2) | A1, B-obr | |
| U3 | Odvodené z viacerých dlaždíc (`aj`) + veličina `dvere` (J-N1-3) | A1 | |
| U4 | Prepojenie pre veci: kusy po miestnostiach, `volby` s `null`, `podlaMiestnosti` (značka), `podla` / `parameter` voliteľné, pevné `parametre`, pás a pridanie za krok (J-N1-4 + J-N4-1 + J-N4-2) | A1, B-obr, B-spr | jedna schopnosť, jeden typ – zjednoť polia oboch návrhov |
| U5 | Hlavná súčasť pri veci – ✕ odoberie vec (J-N1-9) | A1 | vzhľad vecí 03 bez zmeny |
| U6 | `hlavne.zParametra` – násobok číselným parametrom výskytu (J-N2-1 = J-N5-3) | A1, B-obr, B-spr | jedno pole pre oba návrhy |
| U7 | Voľba podľa plochy miestnosti pri vkladaní kusov (J-N2-2) + veta a čip „Zmeniť na …“ (J-N2-5 zúžené – K9) | A1, B-obr, B-spr | |
| U8 | `okrem` pri mieste kusu a pri návrhu so značkou (J-N2-3 = J-N5-2) | A1, B-spr | |
| U9 | Návrh „miestnosti s dverami“ (J-N3-1) | A1, B-spr | |
| U10 | Karty veci – `kartyVolieb` + `kusyVMiestnostiach` (J-N4-3) | A1, B-obr | J-N4-4 „Naraz:“ pri kartách veci odložené (K9) |
| U11 | Väzba dlaždice na obsah zákazky, štart „Podľa zákazky“, doplnenie (J-N6-1, -2, -3) | A1, B-obr, B-spr, B-ag | `ObsahZakazky` vedľa `ine` vo všetkých kontextoch |
| U12 | Súčty v MJ (`sucetMnozstva`, J-N6-5) | A1 (výpočet), B-obr (texty) | |
| U13 | Text výskytu do údajov riadku (`ParameterText.udaj`, J-N5-1) | A1, B-obr, B-spr | strážca ho porovnáva |
| U14 | Štart `dlhsiaStranaMiestnosti` pri veci (J-N5-4) | A1 | |
| U15 | `PoznamkaVyskytu` – `ak` voliteľné, `odkaz` na iný konfigurátor (J-N5-5) | A1 (typy), B-obr, B-spr | |
| U16 | `ParameterCeny.cenaPriCipe: 'kus'` (J-N5-7) | A1 (typy + čistá cena), B-obr | |
| U17 | `VlastnaVolbaDef.placeholder` (J-N5-8) | A1 (typy), B-obr, B-spr | |
| U18 | Frázy a slová agenta: `RychlyStart.frazy`, `Dlazdica.frazy`, `Dlazdica.slova`, `NavrhMnozstva.slova`, `ParameterCeny.vPrikaze` (J-N1-6, J-N3-3, J-N3-4, J-N3-6, J-N4-5, J-N5-6, J-N6-6, J-N2-4) | A1 (typy, zod), B-ag (pravidlá), B-spr (polia) | K8 – voľby veci v príkaze posledné, odložiteľné |
| U19 | Zhoda počtov s iným konfigurátorom (`zhodyPoctov`, J-N3-2) | A1 (typy, zod), B-ag (funkcia, zapojenie), B-spr (box) | |
| U20 | Súvislosti prepojenia vecí a plôch (J-N1-5) a súvislosti zákazky (J-N6-4) | B-ag | jedna rodina v `suvislosti.ts` (K7) |
| U21 | `TextyDefinicie.mjVlastnej` (J-N6-7) | A1 (typy), B-obr | |
| U22 | Tiché vety pri veci (J-N2-6 = N5 O-2) | B-obr, B-spr | |
| U23 | Hlavička vypnutej súpravy „138,51 € za okno“ (J-N3-5) | B-obr | |
| U24 | Obrazovka N5 O-1, O-3, O-4, O-5, O-6 | B-obr | |
| U25 | Spoločný pomocník naplnenia + register naplnení po moduloch (K5; J-N1-8, J-N2-7, J-N3-8, N4 §6) | A2 | |
| U26 | `bezDefinicie(kody)` + poistka v príprave E2E + úprava všetkých dotknutých testov (K6) | A2 | |
| U27 | Agent: otvorený konfigurátor nesúperí so svojimi dlaždicami (J-N1-7), hodiny / jednotky za názvom (J-N6-6), „3,6 m“ nastaví číselný parameter (N5 A-1), skript s `udaj` (A-2), text AI s `okrem` (A-3), predpona AI (K2), nástroj `navrhni_prace` a skripty pre nové tvary | B-ag | |
| U28 | Súvislosti dátami `linka-drez`, `calunenie-doprava` (N5 A-4) | B-ag | |

## 3. Postup stavby

1. **A1 (jadro)** a **A2 (naplnenie + testy)** súbežne z vetvy `k17`; zároveň **B-ik (ikony)**.
   - A1 míľnik 1: typy, zod, `overDefiniciu` a kanonický tvar všetkých nových polí U1 – U21 (bez výpočtu) – aby
     definičné balíky mohli písať definície; míľnik 2: výpočet a akcie.
   - A2 míľnik 1: API spoločného pomocníka naplnenia a register; míľnik 2: `bezDefinicie` a úprava testov.
2. **D1 – D4 (definičné balíky)** od spojenia míľnikov 1 A1 + A2: D1 = 09 · D2 = 07, 11, 17 · D3 = 10, 12, 14, 18 ·
   D4 = 06, 08, 13, 15, 16. Každý vlastní iba svoje súbory: `lib/data/jadro/definicie/<kod>.ts`, svoje naplnenie
   v registri A2, svoje testy (zlatá sada / snímka výstupu konfigurátora, DB test naplnenia, testy definície).
3. **B-obr, B-spr, B-ag** od konca A1.
4. **Zlúčenie** (koordinátor) → **C (záver)**: celá sada E2E pri 1440 / 1024 / 390, šev medzi balíkmi, axe,
   dokumentácia, odchýlky.
5. Koordinátor: prehliadka všetkých 18 konfigurátorov vedľa seba, generálka nad čerstvou kópiou ostrej, zlúčenie
   do `main`, nasadenie.

Spoločné súbory a ich jediní vlastníci: `lib/kalkulacia/konfigurator/typy.ts`, `lib/konfigurator/dynamicky/definicia.ts`
(A1); `lib/data/jadro/definicie-seed.ts` a register naplnení (A2 – D pridajú iba svoj riadok); `components/ui/Icon.tsx`
(B-ik); `lib/konfigurator/dynamicky/pohlad.ts`, `components/modul/dynamicky/**` (B-obr); `components/sprava/**`,
`lib/sprava/**` (B-spr); `lib/agent/**`, `lib/ai/**`, `lib/konfigurator/dynamicky/suvislosti.ts` (B-ag).

## 4. Odchýlky pri stavbe – A1

| U | Čo | Prečo |
|---|---|---|
| U4 | Výsledok návrhu `SkupinaPrepojenia` nesie pri veci `rozmiestnenie` (N1), nie `kusy` (N4); prepojenie bez parametra tu má skupinu s voľbou `BEZ_VOLBY` (`''`). `parameter` bez `podla` je dovolené (voľba iba podľa značky miestnosti). | `Rozmiestnenie` vie aj „Inde“ (vešiak 01 bez kúpeľne); typ `volba: Id` ostal, aby sa nemenil pohľad a agent. |
| U4 | Návrh z prepojenia pri veci vynechá miestnosti, kde vec tu už má kus v ktoromkoľvek výskyte (N4), neodpočítava kusy po miestnostiach (N1). | Iba pridáva, rovnako ako 05; odpočet kusov s rôznymi voľbami by navrhoval čudné zvyšky. |
| U4 | `overDefiniciu`: prepojenie smie mať iba dlaždica z miestností, z plôch práce alebo vec (nové pravidlo); so `zdroje` tvar miestnosti ↔ miestnosti, kusy ↔ kusy (vec ← kusy / vypínač tam). | Iné tvary generátor nevie navrhnúť; 01 – 05 to spĺňajú. |
| U6 | Pole `hlavne.zParametra` (meno N2), nie `parameter` (N5). | Meno v tabuľke U; `parameter` je v definícii už inde. |
| U7 | Pole `podlaPlochy` (nie `podlaMiestnosti` z N2) na `ParameterCeny` / `ParameterInfo`. | `Prepojenie.podlaMiestnosti` (značka → voľba, N4) je iné pole – dve rôzne `podlaMiestnosti` by mýlili Správu aj agenta. |
| U7 | Nový výskyt z počtu v mriežke a zo zvyčajných počtov dostane voľbu podľa prvej miestnosti (bez rozdelenia); `rozmiestniPodlaNavrhu` rozdeľuje podľa pásiem iba s `vypocet` a `noveId` v kontexte (starý `KontextKusov` ostáva platný). Z J-N2-5 je iba `navrhPodlaPlochy` + `zmenPodlaPlochy` (veta a čip „Zmeniť na …“, K9). | K9; spätná zhoda volajúcich. |
| U18 | `Dlazdica.slova` (N5) zlúčené do `Dlazdica.frazy` (N6), najviac 20. | K8 – jedno pole `frazy`; oba návrhy opisujú ďalšie mená dlaždice pre `kandidatiDlazdic`. |
| U1 | `zdrojeDefinicie` zahŕňa aj `plochyPrace` (09 je závislý od 01 – zosúladenie a strážca bez ďalšej zmeny); nový `zdrojeMaterialu` (iba `zPrace`) použitý v `pasPrac`, `prazdnyKrokMaterialu` (pohľad), `lib/ai/data.ts` (výber modulov pre AI) a `AgentKontext.tsx` (texty materiálu). | Inak by 09 dostal pás „Práce Stavby – práca … materiál“ a AI by 09 vynechala ako materiál. |
| U1 | Vlastné množstvo výskytu z plôch = presne zadané (bez rezervy a balenia, ako 05); rozpis `VysledokVyskytu.miestnosti` je pri plochách prázdny (miestnosti sú v `plochy[].miestnosti`); `zanikle` ráta aj plochu, ktorá prestala spĺňať `ak`. | Zhoda s 05; m² po miestnostiach zdroj neposiela. |
| U2 | Balenie platí pre zdroj z miestností aj z plôch práce; vlastné množstvo sa nebalí. | Návrh N1 nechal vlastné množstvo otvorené – rozpočtár zadal presné m². |
| U10 | Karta veci bez `predvolene` sa pridá bez kusu; `overDefiniciu` pri karte veci zakazuje aj `navrhyMiestnosti` („Naraz:“ odložené – K9). | Inak by definícia mohla použiť nepostavenú schopnosť. |
| U11 | `obsahZakazky(r, kody)` berie aj `vymery` (množstvo naviazané na výmeru); `ZakladPohladu.obsah` je iba pole – `doplnenieZakazky` (pás) nepostavené, jadro dáva `dlazdiceNaDoplnenie`, `startDoplnenia` a akciu `doplnPodlaZakazky`. | Pohľad patrí B-obr. |
| U13 | `udaj.pole` smie byť ktorékoľvek pole údajov cenníka okrem miestnosti (N5 menoval päť). | Netreba obmedzovať; Správa ponúkne zoznam. |
| U16 | Bez novej funkcie jadra – cena čipu `cenaPriCipe: 'kus'` = existujúca `cenaJednehoKusu(z, dl, { id, parametre: { …výskyt, [p]: voľba }, sucasti })` v `cenyVolieb` (B-obr). | Engine už vie cenu kusu aj s číselnými parametrami. |
| U19 | `katalogyDefinicie` nezahŕňa `zhodyPoctov.polozky`. | Patria inému konfigurátoru – do snímky cien nepatria; Správa ich overí sama. |
| – | Doplnky koordinátora: najviac 40 súčastí dlaždice; `ParameterCeny.bezPredvolenej` – nezvolená voľba = kľúč vo výskyte chýba (nie `null`). | Schéma volieb a kanonický tvar sa nemenia. |

## 5. Odchýlky pri stavbe – A2

- **Dvojprechod, nie zoradenie podľa závislostí (K5).** Pomocník (`lib/data/jadro/naplnenie/pomocnik.ts`) najprv zloží
  definície všetkých plnených modulov (nové položky dostanú id vopred), potom každú overí so `zdroje` = aktívne
  definície z DB + definície ostatných modulov toho istého behu. Cyklus (12 ↔ 13) nevadí, poradie riadkov registra
  nerozhoduje („13 pred 06 / 12“ z N4 a N5 odpadá) a pomocník nemusí poznať polia krížových odkazov, ktoré pridáva A1.
  Funkcia „závislosti z definície“ preto nie je – rozhoduje `overDefiniciu`.
- **Chyba definície = chyba naplnenia** (ako 01 – 05: `throw`, transakcia sa vráti, nasadenie zastaví). Vynechá sa iba
  krížový odkaz, ktorý neprejde so zdrojmi (odporúčanie `zKonfiguratora`, prepojenie dlaždice; ostatné cez `vynechaj`
  riadku). N6 §6.2 počítal aj s „definíciou, ktorú seed nezaložil“ – taká cesta nie je.
- **Vlastné prirážky iba pri `predajZCennika: true`** (K5 uvádza `doplnVlastnePrirazky` bez podmienky): inde ich
  generátor neberie (docs/PRAVIDLA-VYVOJA.md), zápis by bol iba šum v cenníku. Volá sa raz – po nových položkách a cenách.
- **Výsledok 06 – 18 je `VysledokNaplnenia.moduly[kod]`** (iba moduly, ktorým sa v behu založila revízia), nie nový kľúč
  `VysledokDefinicii.<modul>` (N3, N6 §4 bod 5) – definičné balíky tak nemenia `definicie-seed.ts` ani
  `naplnenie.db.test.ts` (ten je riadený registrom).
- **Register má riadky pre všetkých 13 modulov vopred** (`register.ts` + `naplnenie/<modul>.ts` s `null`); definičný
  balík mení iba svoj súbor – v registri nevznikne konflikt zlúčenia.
- **MJ nových položiek** idú do číselníka v tom istom naplnení (druhé `naplnMerneJednotky` po moduloch) – inak by druhé
  naplnenie nebolo „žiadna zmena“.
- **`bezDefinicie` v E2E pre celý súbor** (`modulyBezDefinicie([...])` – `test.beforeAll` / `afterAll`), nie v jednotlivých
  testoch (N6 §6.3 pri `k4-cesta`, `k12-suvislosti-prace` …): tieto súbory vznikli nad tabuľkovými modulmi, celý súbor
  tak beží v stave, pre ktorý bol napísaný. DB testy rušia definíciu iba okolo jedného očakávania.
- **Testy, ktoré rátajú položky cenníka alebo definície, odrátajú prírastky registra** (`polozkyZNaplnenia`,
  `KODY_REGISTRA`, `bezRegistra`) – čísla 01 – 05 ostávajú napevno, 06 – 18 z dát.

## 6. Odchýlky pri stavbe – B-spr

Správa → Konfigurátory → Dlaždice a voľby pre polia U1 – U22 (`lib/sprava/definicia/k17.ts`, komponenty
`components/sprava/konfiguratory/definicia/*`), Správa → Cenník a „Uložiť do Správy“.

| U | Čo | Prečo |
|---|---|---|
| – | Nové polia editor ponúka podľa tvaru definície: definícia, ktorá má aspoň jedno pole kola k17 (`maPoliaK17` – každá 06 – 18), vidí všetky nové polia aj nevyplnené; 01 – 05 žiadne (aj RTL test „01 – 05 polia kola k17 nevidia“). | Precedens k15 / k16 – staršie konfigurátory ostávajú pokojné, rozhoduje tvar, nie kód modulu. |
| U1 | Zdroj „Plochy z iného konfigurátora“ sa ponúka v definícii k17 (nie iba pri dlaždici s kartami): prepnutie samo zapne karty (bez cenového parametra pribudne „Výrobok“), zruší skupinu miestností, odpočty a návrh, prepojenie na inú prácu zmizne. Náhľad plôch v Správe nie je (plochy sú až v zákazke) – karta dlaždice ukáže „od … € / m²“ najlacnejšej karty, štart s výrobkom „Závisí od prác v zákazke“. | Jedna akcia namiesto troch krokov (karty → zdroj → mazanie polí, ktoré overenie odmietne). |
| U2 | „V balení (nepovinné)“ pri voľbe karty (Parametre aj „+ … z cenníka“), jednotka = MJ dlaždice; vlastná voľba „Názov, balenie a cena“ pri parametri kariet z miestností alebo z plôch. | – |
| U4 | „Nenavrhovať“ sa zapíše ako `null` iba pri prepojení s „ostatnými“ (`inak` alebo podľa miestnosti), inak kľúč zmizne (ten istý výsledok – 05 ostáva bajtovo rovnaká). Nová voľba riadku „podľa miestnosti, inak ako ostatné“ = kľúč chýba. Vec bez voľby = „Čo sa navrhne tu: nič“. | Spätná zhoda 05 a jeho testov. |
| U4 | Štart s vecou „ako v inom konfigurátore“ (`podlaPrepojenia` pri veci – 09, 10) má vo výbere „Kde“ vlastnú voľbu; bez nej editor ukazoval „Ako pri dlaždici“. | Chýbalo v k16 (tam iba dlaždica z miestností). |
| U6 | „Rezerva a dĺžka kusu“ pri súčasti s násobkom číslom má jednotku toho čísla (m trasy) a príklad s konzolami; veta náhľadu „2 kusy × 5 m (dĺžka trasy) = 10 m“ počíta engine (`odhadVolieb`). | – |
| U7 | Pásma „Navrhnúť podľa plochy miestnosti“ pri veci (parameter s cenou aj bez ceny); „+ Pásmo“ vloží pásmo pred „Väčšia miestnosť“ o 10 m² vyššie; náhľad nad pomenovanými šablónami s rozmermi (`volbaPodlaPlochy`, `plochaMiestnosti`). | – |
| U11 | Slová väzby (`predmet`, `sekcia`, `okrem`) sa normalizujú ako frázy (malé, bez diakritiky – `frazyZTextu`), najviac 10; „Vo vete“ predvolene názov konfigurátora malými. | Rovnaké pole ako frázy agenta (k16 B2 bod 4). |
| U12 | „Súčty aj v jednotkách“ (nie napevno „v hodinách“) s výberom MJ z dlaždíc definície; box „Ceny a riadky v zákazke“ sa ukáže pri každej definícii k17 aj so zlučovaním a predajom z cenníka. | Réžia 18 nemá veci ani prepis – box by sa inak neukázal. |
| U15 | Vety v bloku pri veciach a výrobkoch z plôch sú v záložke „Návrhy“ (pri veci iba návrh z iného konfigurátora a vety, „Naraz:“ iba pri dlaždici z miestností); „Kedy: Vždy / Keď …“, „Odkaz na konfigurátor“ s textom. | Jedna záložka ako v 05. |
| U18 | Frázy dlaždice „Ďalšie mená pre agenta“ v Základe (najviac 20), frázy štartu v paneli štartu, slová návrhu pod textom čipu, „Voľby sa dajú povedať agentovi“ pri parametri veci. | – |
| U19 | Box „Porovnať počet s iným konfigurátorom“ s vlastným „Uložiť porovnania“; server overí položky (existujú, patria porovnávanému konfigurátoru alebo sú všeobecné) a editor dostane ich názvy (`polozkyZhod`). Zhoda bez položky – zod ju odmietne, editor to povie skôr. Súčty v MJ a zhody sú časťami auditu (`volby`, `zhodyPoctov`) – inak by sa samy neuložili. | A1: `katalogyDefinicie` ich nezahŕňa. |
| bezPredvolenej | „Predvolená voľba“ parametra s cenou v definícii k17: „nič – vyberie rozpočtár“ = `bezPredvolenej`, „prvá voľba v zozname“ sa ukáže iba pri starom stave bez predvolenej. | Nič predoznačené (zásada zadávateľa). |
| N5 S-7 | „+ Výrobok z cenníka“ je priamo pod voľbami parametra (nie panel): položka cenníka + „Ocení riadky“; nová voľba dostane značky, na ktoré sa pýtajú podmienky tých riadkov („kus“), a podmienky „je voľba …“ ju prijmú. | Zaškrtávačka „Celá suma za kus“ by duplikovala podmienku riadku. |
| U10 | Karta veci v Správe má cenu „za kus“ (`cenaJednehoKusu` – všetky riadky s voľbou), dlhý popis položky na 2 riadky, ikona dlaždice namiesto parkiet, „Neráta sa do podložky…“ iba pri pravidle so značkou. | Svietidlá majú popisy na 6 riadkov. |
| – | Dlaždicu, z ktorej iný konfigurátor ráta plochy, navrhuje alebo na ňu odkazuje zhoda počtov, nejde odstrániť (veta „používa iný konfigurátor: Sanita – výrobok Dlažba“); materiál k práci (02) ako doteraz – server uloží s varovaním. | D1: 01 bez dlažby by zhodil naplnenie 09. |
| – | Cenník: štítok „príklad“ v zozname a „príklad – overte“ pri cene položky, keď je platná cena príklad z ukážky konfigurátora (zdroj „ručne“ s popisom `POPIS_PRIKLADU_CENY`; konštanta pre prehliadač je zdvojená, test stráži zhodu). Vlastná prirážka a údaje / obrázok položky fungujú pri 06 – 18 bez zmeny (podľa `predajZCennika` a hárku konfigurátora). | – |
| – | „Uložiť do Správy“ čísla s násobkom: „Rúry – 1,5 m na 1 m (dĺžka trasy): uloží sa do Správy …“; server bez zmeny (`ulozPravidloDoDefinicie` násobok ponechá). Iné nové čísla pravidiel zákazka neposiela (trasa a pásma sa menia iba v Správe – N2). | – |

## 7. Odchýlky pri stavbe – B-ag

Agent bez AI, AI, skripty a súvislosti (vetva `k17-ba`). Všetko sa rozhoduje podľa tvaru definície; zlaté reťazce
blokov 01 – 05 a schéma nástrojov sú bajtovo rovnaké (`lib/ai/kontext.test.ts`).

| U | Čo | Prečo |
|---|---|---|
| U18 | Fráza štartu (`RychlyStart.frazy`) = rozpoznanie `{ druh: 'start' }` (celý príkaz, aj bez úvodného slovesa); štart „Podľa zákazky“ v module, ktorý už niečo má = doplnenie (`startDoplnenia`) – „réžia podľa zákazky“ aj „doplň réžiu“ robia podľa stavu to isté. | Jedna cesta pre klik aj frázu; N6 §2.7. |
| U18 | `Dlazdica.frazy` = ďalšie mená dlaždice (kandidáti `najsilnejsieZhody` aj voľnejšia zhoda vecí), iba so slovesom; samotná fráza bez slovesa ide ako doteraz (AI). | N6 §2.7 („odovzdanie stavby“ bez slovesa = AI). |
| U18 | `NavrhMnozstva.slova` = celá koncovka aj s predložkou („podla okien“, „do kazdej izby“) → miestnosti návrhu veci. | Tvar slov v definíciách D2 / A1. |
| U18 (K8) | Voľba veci v príkaze (`vPrikaze`) **postavená**: slová mimo názvu veci musia sedieť na jedinú voľbu; bez názvu veci iba keď voľbu má jediná vec (inak čipy). Remíza volieb (aj pri kartách – „plafoniéru“ = 10 W aj 30 W) sa rozhodne iba presným názvom bez slov navyše, inak ostane. | K8 dovoľovalo odložiť; čas vyšiel. Remíza: D3 – „pridaj plafoniéru do spálne“. |
| U27 | J-N1-7: pri zhode s dlaždicou sa otvorený konfigurátor vynechá z kandidátov „zapni / pridaj konfigurátor“ (výslovné „konfigurátor …“ ostáva). Platí všeobecne – aj v 05 („zapni podlahy“ v otvorenej Podlahe = karta, už nie otázka); test k16 kontext bez `otvoreny` nemá, preto bez zmeny. | Tvar, nie kód modulu; otázka „práca, alebo konfigurátor?“ pri otvorenom konfigurátore nemala zmysel. |
| U27 | J-N6-6: číslo s jednotkou MJ dlaždice na kusy / s ručným množstvom (`h`, `hod`, `hodiny`, `km`, `m`, `m²`) pred aj za názvom → `nastavit` (vypnutá sa zapne s číslom, zapnutá s jedným výskytom dostane číslo – „2 → 3 hod“, viac výskytov = veta). Číslo bez jednotky a „ks“ ostávajú ako v k14; dlaždica na kusy iba celé číslo. `DlazdicaPrikazu.mj` iba pri MJ inej než „ks“ – 03 Doprava (km) tak teraz vie „pridaj dopravu 150 km“ bez AI. | N6 opísal iba tvar „za názvom“; rovnaké správanie pre oba tvary s jednotkou je pochopiteľnejšie. |
| U27 | Desatinná čiarka medzi číslicami nedelí príkaz na časti („7,5 m“). | Inak by „3,6 m“ nešlo; 01 – 05 taký príkaz nemali. |
| U27 | N5 A-1: číslo s jednotkou za názvom veci → prvý číselný parameter s tou jednotkou; číslo, ktoré sa pri voľbách výskytu neuplatní (výrobok z cenníka namiesto odhadu), veta nepovie. | Podmienka parametra `ODHAD` v D4. |
| U10 | Karta veci v príkaze = kusy s voľbou karty (`pridajKusy` nájde kartu podľa voľby), nie `pridajKartu` + miestnosti; bez miestnosti otázka čipmi (vec bez predvoleného miesta); s počtom („3 bodové“); „Naraz:“ nie (K9). Príklad pod poľom pri karte veci tvarom veci („pridaj 2 svietidlá do miestnosti …“), nie krátkym názvom karty. | Karta veci nemá miestnosti výskytu; D3 – „pridaj veľká plafoniéra“. |
| U4 | Fráza prepojenia veci (aj kariet z plôch a kariet veci – `krokPrepojenia`) = pás prepojenia **za krok** (`pridajPodlaPrepojeniaKroku`); 05 (karty z miestností) ako v k16. Tlačidlo súvislosti pridá iba svoju dlaždicu. | „dlažba a obklad podľa stavby“, „predmety podľa zdravotechniky“ (N1). |
| U19, U20 | Rodina `suvislostiModulu` = prepojenie (05 bez zmeny; veci „tam bez tu“ + „tu bez tam“ iba vec ↔ vec; plochy iba „tam bez tu“), zhoda počtov, súvislosti zákazky. Vety bez skloňovania miestností („V miestnosti Kuchyňa je umývadlo, ale v konfigurátore Zdravotechnika sa tam umývadlo neráta.“, „Pri „Osádzanie okien“ v zákazke chýba, čoho sa to týka: okná.“, „Podľa zákazky ešte chýba: …“). Zhoda počtov odkazuje na krok dlaždice tam iba keď iný konfigurátor má voľby (pri pôvodných položkách na konfigurátor). Súvislosti zákazky iba v module, ktorý už niečo má. Kontrola pred odoslaním má v zhrnutí „súvislosti medzi konfigurátormi“, keď nejde iba o podlahy. | Rod a pády názvov definícia nemá; N6 „je v réžii“ by bolo napevno. Prázdny modul rieši štart na obrazovke. |
| U28 | + `klimatizacia-drazka` (N2 §2.7 „treba“). Návrhy N4 `drez-montaz` a `spotrebice-zapojenie` **nepostavené**; súvislosť svietidiel po miestnostiach pokrýva rodina prepojenia (karta veci ← 04). | Nové pravidlo mení Kontrolu aj v starých zákazkách; N4 ich uvádzal ako návrh – otázka pre zadávateľa. Vzorová zákazka tri nové pravidlá splní (test). |
| K2 | Predpona agenta mimo konfigurátora: celé bloky iba konfigurátory s číslom v `MODULY` ≤ 5 (01 – 05, bajtovo ako doteraz), ostatné zapnuté dynamické krátkym zoznamom `<dalsie_konfiguratory>` (veta + `[id, názov]` dlaždíc). Poradca v Skladaní ostáva (celý blok otvoreného modulu). Merania (znaky ÷ 3,3 – 2,8): 01 – 05 dnes 13 619 zn. ≈ 4,1 – 4,9 tis. tokenov; všetkých 17 zapnutých bez K2 40 411 zn. ≈ 12,2 – 14,4 tis.; s K2 17 489 zn. ≈ 5,3 – 6,2 tis. (**+1,2 – 1,4 tis.**, z toho krátky zoznam 3 869 zn.); poradca s otvoreným 01 6 708 zn., s otvoreným 06 – 18 1 095 – 4 134 zn. (09 najväčší ≈ 1,3 – 1,5 tis.). | K2 („najviac ~1,5 tis.“); stabilné poradie a JSON bez medzier kvôli cache. |
| U27 | `navrhni_prace`: plochy práce – miestnosti vyberú plochy (výskyty práce zdroja) s niektorou z nich, bez miestností všetky voľné; kusy, rozmer, množstvo = chyba; plocha inej karty sa nepresúva. Karta veci = vec (nepovedaná voľba = predvolená karta, bez predvolenej chyba s ponukou). Kontext nástroja dostal `zdroje`, `ine`, `obsah` (ako obrazovka). Text pre AI: `kde` s „okrem“ („izba okrem mokra kuchyna>…“), `podlaPlochy` pásma, `karta`, `plochy` + vety pri module iba pri definícii, ktorá ich má. | Schéma nástroja bez zmeny (N1, N2, N4, N5). |
| U27 | „Uložiť zákazku ako skript“: voľby presne ako štart „Podľa zákazky“ → krok štartu definície (názov kroku = názov štartu; v inej zákazke podľa jej obsahu); inak výskyty a veta „… sa uloží tak, ako je teraz – v inej zákazke sa podľa jej obsahu neprispôsobí“. Text s `udaj` sa nezaradí (veta „texty do ponuky (dekor) – patria iba tejto zákazke“); vlastný výrobok veci „uložte ho do Správy“ (v počte vlastných volieb sa už nepočíta); karta veci ako vec s voľbou karty; plochy presne ako prepojenie → výskyt „podľa prepojenia“, inak výskyt s voľbou karty a ručná úprava. Spustenie dáva štartu obsah zákazky. | N6 §2.7, N5 A-2, N1, N4. |
| – | **Nepostavené / otvorené:** evaluácie AI pre 06 – 18 (`lib/ai/evaluacie`, scenáre mocku) – iba testy `pridajPrace`; J-N3-7 (K9); „Naraz:“ pri kartách veci (K9). | Čas; K9. |

## 8. Odchýlky pri stavbe – B-obr

| U | Čo | Prečo |
|---|---|---|
| U4 | Pás za krok s viacerými dlaždicami: vety dlaždíc za sebou a jedno tlačidlo **„Pridať to isté“** (text tlačidla z definície iba pri jednej dlaždici). Pri veci počty po miestnostiach („Obývačka 2, Kuchyňa 3 … (16 svetiel)“ – tvar z dlaždice tam, inak „ks“); keď je všade po jednom kuse, iba mená („v miestnosti Kúpeľňa (1 ks)“); kusy bez miestnosti „inde 2“. Pri plochách práce miestnosti a m² plôch bez výrobku. | Jedno tlačidlo na pás (N1); definícia nemá text pre spoločné tlačidlo. „Kúpeľňa 1 (1 ks)“ sa čítalo ako číslo miestnosti. |
| U7 | Pri miestnostiach výskytu z rôznych pásiem iba veta bez čipu; miestnosť bez rozmerov „… nemá rozmery – výkon sa podľa plochy nedá navrhnúť.“ (zvratné sloveso – názov parametra z definície môže mať ktorýkoľvek rod). | K9 (rozdelenie výskytu odložené); N2 „výkon sa nenavrhol, zvoľte ho sami“ potrebuje rod parametra. |
| U10 | Karta veci: štítok pri voľbe bez položky (cenu nesú súčasti) podľa ceny kusu („z cenníka“ / „bez ceny“); bublinka „Presne …“ nad cenou na 4 miesta **iba pri karte veci** (05 ako doteraz). Hlavný riadok karty so súčasťami (sada s tienidlami) ukazuje iba svoju sumu, hlavička karty celý kus. | 05 nesmie zmeniť výstup; súčet súčastí v hlavnom riadku by sa rátal dvakrát. |
| U11 | Pás doplnenia je ten istý na každom kroku (za celý konfigurátor), iba keď modul už niečo má (inak sú tu štarty); veta „Podľa zákazky ešte chýba: …“ bez slova „réžia“; prístupný doplnok tlačidla („– podľa zákazky: Osádzanie okien · 2 hod“) je skrytý text, nie `aria-label` (WCAG 2.5.3). Riadok štartu bez iného obsahu „V zákazke zatiaľ nie je nič iné – pribudne iba {názvy pridaných dlaždíc}.“ | Všeobecne pre ktorúkoľvek definíciu s väzbami – nič napevno podľa 18. |
| U12 | Hodiny modulu sú v riadku pod veľkou sumou rozpočtu naživo („14 položiek · 33 hod · DPH …“), nie pri sume; v lište od 768 px, na 390 px skryté (hárok rozpočtu ich má). Krok bez riadkov v MJ súčtu ostáva „počet · suma“. | Veľká suma ostáva jedným číslom; mobilná lišta by mala tri riadky. |
| U23 | Hlavička súpravy bez hlavného riadku, ktorej predvolená voľba sa ráta na kusy inej dlaždice: cena položky prvej takej súčasti „za“ `tvary[0]` („138,51 € za okno“); dlaždica bez hlavného riadku z miestností bez miestnosti (tapety) cena hlavnej súčasti za MJ („92,00 € / rol“, pri viacerých voľbách „od …“). | J-N3-5; tapety ukazovali „bez ceny“ (D4). |
| U1 | Pole m² aj pri zadaných m², keď plochy sú („Zadané ručne – ťuknutím na plochu sa m² vrátia na plochy zo Stavby – práca.“); vypnutý zdroj „Konfigurátor Stavba – práca je v tejto zákazke vypnutý – plochy sa nedajú zistiť. Zadajte, koľko m² sa kúpi:“. Viac dlaždíc s kartami v kroku má nad každou mriežkou nadpis (názov dlaždice). | Rozpočtár musí vedieť vrátiť plochy; vzor viet `vetaStisenejSkupiny` (02). |
| – | **Tvary veci mimo mriežky:** počty slovom podľa `Dlazdica.tvary` („1 pás“, „2 klimatizácie“, „2 m na pás“, „Spolu za 1 klimatizáciu · … za klimatizáciu“, „1 linka × 3 m (dĺžka linky)“); 4. pád jednotného čísla jednoduchým pravidlom (slová na -a → -u, na -á → -ú). Mriežka (04) a vec bez tvarov „ks“ ako doteraz. | D3 („m na pás“, „1 pás“); N2 písal „2 ks · spolu …“ – jedno pravidlo pre všetky veci s tvarmi je pokojnejšie. Pravidlo 4. pádu stačí pre tvary 06 – 18; ak definícia dostane mužský životný tvar, treba pole tvaru v 4. páde (otázka pre B-spr / zadávateľa). |
| – | Vec s hlavnou súčasťou bez opakovania (vaňa, radiátor 09) sa kreslí ako vec 03 (`teloHned` vecí nie). Počet dverí (`odvodene.dvere`, lišta pri dverách 09) má počítadlo s návrhom; pri zadanom počte „upravené · zadané ručne“ bez čísla návrhu. | Jadro pri dverách `navrh` neposiela (iba pri počte miestností) – číslo návrhu sa po úprave nedá ukázať bez počítania v pohľade. |
| – | Štart s výskytmi „podľa prepojenia“ (09 „Ako zdravotechnika“): vec, ktorú iný konfigurátor nemá, sa v „nepridá – zákazka nemá vhodnú miestnosť“ nespomína; štart, ktorý by nepridal nič, ostáva stíšený vetou z definície. | D1 – zavádzajúca veta (dôvod nie je miestnosť). |
| O-4 | „N položiek · ceny doplníte“ iba keď sú bez ceny **všetky** riadky štartu; čiastočné „· K bez ceny“ nie. | Štart 01 „Kompletná rekonštrukcia“ má 2 riadky bez ceny – jeho text by sa zmenil (N5 O-4 to predvídal). |
| O-5 | Veta „Vyberte niektorú voľbu vyššie – kým nie je vybraná, riadok je bez ceny.“ (namiesto poľa ceny aj množstva). | N5 „Vyberte výrobok alebo pridajte iný s cenou.“ potrebuje rod a pád z definície; táto veta platí pre každý parameter. |
| O-1 | Výber miestností dlaždice bez hlavného riadku z miestností má popis „Miestnosti“ a vetu „Ťuknite na miestnosti, ktoré sa majú rátať.“; veta hlavného („3 rolky – steny 10,40 m² + [10] % · rolka vystačí na [5,3] m²“) je pod riadkom cez celú šírku. | Parameter tapiet sa volá „Kde“ (dva rovnaké popisy); veta s dvoma poľami sa do stĺpca 280 px nezmestí. |
| – | Pás miestností ukáže plochy aj pri voľbe podľa plochy (17) a pri odvodenom obvode; pri odvodených počtoch (počet miestností, dverí – 09 silikón, lišta) nie. Kontext obrazovky má príznak `material` (iba `zdrojeMaterialu` – 02): 09 má práce zdroja, ale nie je materiál (vlastná položka, počty v páse krokov, pás prác). Vlastná položka pri definícii s vecami a plochami (16, 17) má pole Množstvo ako 03. Text s `udaj` má za poľom „ukáže sa v ponuke ako popis“. | N1 („rozmery treba iba 01“), N2 §2.5; 09 by inak dostal texty materiálu 02. |
| – | `components/ui/Volba.tsx`: voliteľné `className` – čipy volieb v editore sa na mobile zalomia (`max-md:whitespace-normal max-w-full`), čip, ktorý sa zmestí, sa nemení. | Dlhé názvy výrobkov firmy (16 „Sedačka … – Sira“) pretekali kartu pri 390 px (D4). |

## 9. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k17`) prešiel ako celok: brány, prechod všetkých 13 konfigurátorov očami pri 1 440 a 390 (svetlý
aj tmavý) v zákazke so šablónami firmy aj v staršej zákazke, nový spec `e2e/k17-konfiguratory.spec.ts` a celá sada E2E
pri troch šírkach. Opravené najmenšou zmenou:

| Šev / nález | Čo | Prečo |
|---|---|---|
| U11 pás doplnenia (B-obr) × súvislosť „Doplniť“ (B-ag) | doplnenie „Podľa zákazky ešte chýba: …“ ukazuje iba **pás na obrazovke** konfigurátora; panel Agent ho vedľa nej neopakuje ani v počte na tlačidle (`AsistentKontext` – vynechá čin `doplnit`, keď je obrazovka dynamická a s právom meniť); v Tabuľke, bez práva meniť a v Kontrole pred odoslaním ostáva | pri 1 440 bol ten istý riadok s tlačidlom na obrazovke aj v paneli vedľa (+ „1“ na tlačidle Agent) – rušivo dvakrát; E2E `k17-agent` overuje doplnenie pásom a že panel ho nemá |
| rozpočet naživo 17 (postreh koordinátora z generálky) | „odkiaľ“ zlúčeného riadku pri veci **mimo mriežky** = ako riadok výskytu na obrazovke („Obývačka, Spálňa · 2,5 kW“; kusy po miestnostiach „Obývačka 2×“), viac výskytov oddelí bodkočiarka; mriežka 04 („zásuvky 25 · vypínače 12“) bez zmeny | „klimatizácia – 2,5 kW 1“ – holé číslo bol počet kusov výskytu; ostatné veci 06 – 18 riadky nezlučujú a „odkiaľ“ nemajú (ako 03), okrem rezervy a balenia kariet (09 „15,19 m² + 10 %, balenie 1,08 m²“) |
| „Uložiť do Správy“ pri súčasti s násobkom (B-spr × B-obr) | veta dialógu pri deliteli súčasti s `zParametra` v jednotke čísla („Žľab – žľab má 3 m“), nie v MJ dlaždice („3 ks“) | overené v prehliadači na 17 (žľab na trase); obrazovka posiela `delitel` správne, číslo `krat` s násobkom definície 06 – 18 nemajú (rúry 17 nie sú upraviteľné, linka 13 má ručné množstvo) |
| lišta pri otvorenom paneli Agent | so súčtom v MJ („33 hod“) je tichý popis „V tomto konfigurátore“ iba pre čítačku | stav lišty réžie sa pri otvorenom paneli zalamoval na dva riadky |
| vec bez vybraného výrobku (16, 13 toaletný stolík, zástena) | hlavička veci a riadok výskytu ukážu štítok „bez ceny“, keď sú bez ceny všetky riadky veci (`vecBezVyberu` – parameter s `bezPredvolenej`; `bezCenyKlucov`) | „1 ks · spolu 0,00 €“ a „0,00 €“ pri každej veci štartu 16 vyzerali ako cena; 01 – 05 tvar nemajú |
| kolízia UUID v testoch | `DEFINICIA_K17_ID` (A1) má iné UUID než `DEFINICIA_17_ID` (D2) | v spoločnom teste by sa definície prekryli |

**Ostalo vedome (malé, so zmenou výstupu alebo 05):** škárovacia hmota v rozpočte „1 ks na 15 m²“ – MJ položky firmy je
„ks“ a ten istý text skladá 05 („1 bal na 15 m²“), zmena by zmenila 05; „Lišta pri dverách“ po ručnej úprave bez čísla
návrhu – jadro by muselo posielať `navrh` aj pri dverách, čo mení výstup generátora (odtlačky `snimka-09`); štart 17
„Obývačka a spálňa“ v staršej zákazke (bez značky `spalna`) pridá iba Obývačku a nič nepovie – veta `bezMiesta` je iba
pri prázdnom výsledku (otázka pre zadávateľa / definíciu).
