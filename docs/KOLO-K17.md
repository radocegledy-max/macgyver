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
