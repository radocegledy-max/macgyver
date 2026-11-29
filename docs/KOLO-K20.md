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

### Odchýlky pri stavbe – B3

Balík B3 (Správa), vetva `k20-b3`. Zoznam prác skriptu `praceKroku` / `textMiestnostiStartu`
(`components/sprava/agent/texty.ts`) nad podkladmi editora (`lib/data/agent/zvyklosti.ts` – `parametreDlazdic`,
`textyMiestnosti`, `miestnosti`); značky ľudsky `nazovZnacky`, technický kód `kodZNazvu`
(`components/sprava/ciselniky/znacky.ts`), poradie časti zoznamu `poradieCasti` (`ciselniky/poradie.ts`); náznak posunu
v `BoxTabulky` Správy (`components/sprava/BoxTabulkySpravy.tsx`, re-export z `prvky.tsx`).

| Nález | Rozhodnutie (§4) | Stav | Prečo |
|---|---|---|---|
| C3 | zoznam aj z detailov kroku, odlíšenie výskytov | odlíšenie iba pri dlaždici vo **viacerých** výskytoch kroku: voľby ako krátky popis výskytu v konfigurátore (nie neutrálne voľby viditeľných parametrov, zapnuté prepínače; texty výskytu ako odtieň nie) a miestnosti menami šablóny („celý byt“, „Kúpeľňa, WC“, „Obývačka, Spálňa a 2 ďalšie“), **bez častí, ktoré majú všetky jej výskyty**; úplne rovnaké výskyty „Maľba (1)“, „Maľba (2)“ („(2)“ ako stĺpce vecí v rozpočte). VZOR-ový štart „Kompletná rekonštrukcia“: „Maľba – Biela · celý byt“, „Maľba – Farebná · 1 stena · Obývačka“. Riadok „práca“ nie je: dlaždica, ktorú konfigurátor už neponúka (zmazaná **alebo skrytá** – štart ju preskočí), = štítok „1 práca sa preskočí – konfigurátor ju už neponúka“ (ako „položka sa preskočí“) | jeden výskyt netreba odlišovať (pokoj); spoločné časti nič nerozlišujú; skrytú dlaždicu štart v zákazke tiež nepridá |
| C7 | bez názvu na koniec / pod nadpis, kód skryť, značky ľudsky | kódy bez názvu sú pod zoznamom **zbalené** „Kódy bez názvu (N)“ (veta: napr. z Excelu, v kroku 2 sa neponúkajú, s názvom sa ponúknu), nie „Kódy z Excelu“ – kód bez názvu môže založiť aj admin; poradie sa mení v každom zozname zvlášť, druhý zoznam si miesta v uloženom poradí nechá. Skrytý je iba **technický kód = názov bez diakritiky** („obyvacka“, „detska-izba“, „wc“); číslo miestnosti („9.98 Komora“) ostáva (aj v popisoch tlačidiel). Značka ľudsky: názov miestnosti šablóny, z ktorej vznikla („kupelna“ → „kúpeľňa“, „wc“ → „WC“), inak slovník značiek konfigurátorov („mokra“ → „mokrá miestnosť“, „vonkajsia“ → „vonkajšia“, „izba“), inak značka s medzerami („pod-strechou“ → „pod strechou“) – v zozname aj v čipoch úpravy; hlášky menujú miestnosť názvom („Miestnosť „Balkón“ je uložená.“) | číslo miestnosti z projektu nie je strojové slovo; čip úpravy so slovom iným ako zoznam by mätol |
| C8 | menej stĺpcov alebo naznačený posun | **oboje:** stĺpce podľa šírky **boxu** (container query), nie okna – cenník od 960 px boxu všetky, užší box Dodávateľa a „cena platí od …“ (+ „nová od …“) pod názvom; História od 900 px všetky, užší Kedy (pod ním kto), Čo (pod ním zákazka), Zmena. Pri 1 024 aj 768 – 1 023 px okna sa tabuľky zmestia bez posunu; pri 390 sa posúvajú a **každá tabuľka Správy** (`BoxTabulky`) má pri pokračovaní vpravo tichý prechod do plochy boxu a v riadku hlavičky malú šípku v krúžku (zmiznú na konci posunu) | prah „1 200 px okna“ by pri 1 280 px (box 928 px) tabuľku znova useknul; 390 je tiež < 1 200 a bez stĺpcov navyše sa nezmestí |
| C9 | veta bez sľubu | „Zmena cenníka tieto zákazky nezmení – ceny v nich ostávajú.“ (pri jednej „túto zákazku … v nej“) | – |

### Odchýlky pri stavbe – B2

Balík B2 (vetva `k20-b2`): import `lib/import/` (`harok.ts`, nové `ulozenie.ts`), sprievodca `lib/ai/sprievodca.ts`
a `lib/sprievodca/plan.ts`, odhad `lib/kalkulacia/odhad.ts`, pohľady `lib/pohlady/` (`ponuka.ts`, `vymery.ts`,
`vyber.ts`, `zakazky.ts`, `evidencia.ts`, `shell.ts`), obrazovky `components/zakazky/` (nové `NovaVerzia.tsx`)
a `components/ponuka/ObrazovkaPonuky.tsx`.

| Nález | Rozhodnutie (§4) | Stav | Prečo |
|---|---|---|---|
| A1 | pevnú cenu zaokrúhliť, chybu prevodu písať ľudsky, test zakladania | pevná cena z opravy vzorca `naPresnost(…, 'cena')`; riadok s takou cenou sa s Excelom porovná **na centy** (inak pri množstve > 1 „Riadok sa líši od Excelu: výpočet 30,80 €, Excel 30,80 €“). Ľudská veta = kontrola pred založením `chybaUlozenia` (`lib/import/ulozenie.ts`): prvé číslo, ktoré databáza neuloží bez straty presnosti, s hárkom a riadkom – „Položku „hrebeň prepojovací 1F“ (hárok Elektroinštalácia, riadok 29) sa nepodarilo prevziať – predaj za MJ 30,800000000000004 má viac ako 4 desatinné miesta. Upravte ho v Exceli a zákazku založte znova.“; volá ju `zalozZakazkuZExcelu` (`lib/data/zakazky.ts`, dva riadky mimo územia). Pôvodný zošit: náhľad aj založená zákazka 65 651,15 € | importér hodnoty Excelu potichu nezaokrúhľuje (zákazka by mala iné čísla než náhľad); `ChybaPrevodu` nevie, z ktorého hárku a riadku číslo je. Náhľad vetu neukazuje – po oprave A1 ju pôvodný zošit nemá |
| A2 | vynechať generované riadky | ako rozhodnutie; „Zo vzoru“ bez zmeny (E2E: kópia má dlaždicu aj jej riadky) | VZOR ostrej má tie isté 3 práce aj medzi pôvodnými položkami (B8) – plán ich prevezme raz (ako pôvodné) |
| B1 | odhad zo zapnutých (ak sú sumy po moduloch), inak veta | plán má **časti po konfigurátoroch** (`odhadSumy.casti` – nové voliteľné pole v `lib/ai/typy.ts`, mimo územia: predaj pri odhadnutých, menších a väčších výmerách, sadzba, najmenší rozptyl); odhad, porovnanie s rozpočtom klienta aj veta o položkách bez ceny rátajú zo zapnutých (`odhadZCasti`, `porovnanieSRozpoctom` v `lib/kalkulacia/odhad.ts` – ten istý výpočet na serveri aj na obrazovke, 100 % pokrytie); veta „Odhad je pri všetkých navrhnutých konfigurátoroch.“ iba plán bez častí (spred k20). AI dostane odhad bez častí | peniaze počíta iba `lib/kalkulacia`; zákazka = súčet zapnutých konfigurátorov (úvodné položky plánu sú pôvodné položky – bez väzieb medzi konfigurátormi), takže súčet častí = engine nad zákazkou bez vypnutých (test) |
| C1 | ľudská veta | „Súčet úvodných položiek pri odhadnutých výmerách. Rozptyl: ak budú výmery o 10 % menšie alebo o 15 % väčšie (najmenej ± 15 %).“ + veta o počtoch miestností; veta o položkách bez ceny so skloňovaním („1 položka bez ceny v odhade chýba“, „4 položky … chýbajú“) | – |
| B3 | veta + „PDF klientovi pošlete sami“ | „Verzia 1 je uzamknutá ako odoslaná (29. 11. 2026). PDF pošlite klientovi – stiahnete ho tlačidlom Stiahnuť ponuku (PDF).“; staršia odoslaná „… Zmeny sa robia v najnovšej verzii zákazky.“; dialóg začína „PDF klientovi pošlete sami.“. **Navyše** Výmery a krok 1: „Táto verzia je odoslaná (uzamknutá), preto …“ namiesto „odoslaná klientovi“. Očakávania textov v 11 existujúcich E2E specoch upravené | tá istá nepravdivá veta na ďalších dvoch obrazovkách |
| B4 | pás s „Vytvoriť novú verziu“ (Skladanie, Výmery) | pás v `StavUkladania` (všetky tri Skladania) a veta Výmer (`VymeryZakazky`) – obe mimo územia, po 3 – 8 riadkov; čin a stav v `components/zakazky/NovaVerzia.tsx` (`useNovaVerzia`, `TlacidloNovejVerzie` – `vytvorNovuVerziu` ako Ponuka). Kedy ho ponúknuť, vie shell: `ZakazkaShellu.novaVerzia` (posledná verzia odoslaná a rola s úpravou – Čitateľ ani staršia verzia tlačidlo nemajú). Po vytvorení veta „Vytvorená verzia 2 (kópia poslednej) – je otvorená na úpravy.“ (do prvej zmeny) a focus na nadpis obrazovky. Krok 1 (Konfigurátory) tlačidlo nemá | rozhodnutie menuje Skladanie a Výmery; krok 1 má rovnakú vetu bez činu – návrh na ďalšie kolo |
| C4 | zisk iba pri interných údajoch; čísla na dve miesta | **navyše** porovnanie verzií skryje pri vypnutých interných údajoch aj zmeny polí Nákup / MJ, Vlastná prirážka, Prirážka modulu a Rabat (`bezInternych`, príznak `interne`); položka či konfigurátor s rozdielom predaja ostávajú. Čísla „08 Kovovýroba“ (bez bodky – ako v Ponuke) aj v stĺpci Č. | interné údaje sú náklad, prirážka a zisk (docs/PRAVIDLA-VYVOJA.md) – nákup a prirážky by obrazovka pred klientom ukázala ďalej |
| C6 | texty `konfig.nastav`, `miestnost.*`, predmet zo stavu pri zmene | „Zmenené voľby konfigurátora 01 Stavba – práca · „…““, „Pridaná / Upravená / Odstránená miestnosť · „Kuchyňa““. Dotaz `lib/data/evidencia.ts` (mimo územia): hlavná operácia dávky = miestnosť, potom voľby konfigurátora, inak ako doteraz (prvá podľa abecedy – pridanie miestnosti s prepočtom bolo „konfig.nastav“); konfigurátor z AuditLogu (`ZmenaZakazky.modul`); predmet = názov v čase zmeny (pridanie, odstránenie, premenovanie; prvý zápis dávky – pri dlaždici jej hlavný riadok), až potom dnešný názov – aj pri položkách; pri miestnostiach počet miestností | „HÁČIKY – Kuchyňa, …“ pri zmene spred pridania Kuchyne bol dnešný názov |
| C11 | „odoslaná · rozpracovaná v2“ | tichý text „· rozpracovaná v2“ za štítkom stavu v zozname zákaziek (aj pod 768 px), v hlavičke a v boxe Stav údajov zákazky (`rozpracovanaVerzia`); iba keď zákazka nie je rozpracovaná, posledná verzia nie je odoslaná a je druhá a ďalšia | „Iba zmeniť stav“ pri prvej verzii dovetok nemá – nič sa nepracuje „po odoslaní“ |
| C12 | „poskladáte ich dlaždicami“ | ako rozhodnutie | – |

### Odchýlky pri stavbe – B1

Balík B1 (vetva `k20-b1`): `lib/konfigurator/dynamicky/pohlad.ts` (`vyskytyBezMiestnosti`, `pasBezMiestnosti`,
`odporucaniaKroku`), `akcie.ts` (`priradMiestnostiVyskytom`), `components/modul/dynamicky/PasBezMiestnosti.tsx`,
`SkladanieDynamicke.tsx`, `Odporucania.tsx`. Mimo územia nič.

| Nález | Čo sa urobilo inak / navyše | Prečo |
|---|---|---|
| A3 | „Priradiť všetky miestnosti“ priradí **predvolené miestnosti dlaždice** v tejto zákazke – to isté, čo dostane prvý výskyt novej dlaždice (`novyVyskyt`): omietka, stierka, maľba celý byt, obklad kúpeľne, dlažba mokré miestnosti, plávajúca podlaha bez mokrých a kuchyne. Tlačidlo povie „Priradiť všetky miestnosti“ iba vtedy, keď každá práca dostane všetky miestnosti zákazky, inak „Priradiť miestnosti“. V skupine miestností (podlahy) dostane výskyt iba miestnosti, ktoré žiadna iná podlaha nemá – nič sa nepresúva. | Doslova „všetky miestnosti“ by obklad a dlažbu rátali v celom byte. Plávajúca podlaha a dlažba sú v jednej skupine miestností – druhá by si všetky miestnosti presunula, prvá by ostala bez miestností a pás by sa vrátil. |
| A3 | V páse je iba **prvý** výskyt dlaždice. Ďalší výskyt (napr. „+ Pridať ďalšiu …“) začína bez miestností aj v zákazke s miestnosťami, preto sa nehlási. Nehlási sa ani výskyt, ktorému by nepripadla žiadna miestnosť (obklad v zákazke bez kúpeľne) – klik by ho nezmenil a pás by ostal. | Inak by sa pás ukázal hneď po „+ Pridať ďalšiu“ a ponúkol by prácu v celom byte. |
| A3 | Pás berie iba výskyty, ktoré boli bez miestností pri otvorení konfigurátora alebo pri poslednom pridaní či odobratí miestnosti zákazky (`vyskytyBezMiestnosti(z, iba)` – množinu drží `PasBezMiestnosti` podľa kódov miestností). Rozpočtár môže sám odobrať výskytu všetky miestnosti (napr. „Všetky“). Pás sa vtedy hneď neukáže – ukáže sa až pri ďalšom otvorení konfigurátora alebo zmene miestností. Výnimka: výskyt, ktorý pás práve priradil, sa po ručnom vyprázdnení ukáže hneď (je v tej istej množine, aby Vrátiť pás vrátilo). | Prechod očami: pás pod otvoreným editorom posunul čip „Všetky“ o 78 px nadol – ďalší ťuk by trafil inam. Tvar uložených volieb ručne vyprázdnený výskyt neodlíši od výskytu zo skriptu. |
| A3 | Veta je rovnaká ako v páse novej miestnosti (k19): najviac štyri názvy, potom „a ďalšie N“. Príklad: „Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4 nemajú miestnosti.“ a vedľa tlačidlo. Oznam „Priradené miestnosti: …“ má rovnaký skrátený zoznam. Tlačidlo má celý zoznam iba pre čítačku. | Pásy konfigurátora vyzerajú rovnako. Pri 390 px je oznam kratší. |
| A3 – vedomé hranice | Štart alebo skript „Kompletná rekonštrukcia“ v zákazke bez miestností farebnú stenu (výber „prvá obývačka“) vôbec nevloží. Pás ju preto nevráti. Dlažba dostane predvolené mokré miestnosti, nie kuchyňu, hoci ju štart dáva aj do kuchyne. Kuchyňa je potom bez podlahy, kým ju rozpočtár neťukne. | Výber miestností zo skriptu sa vo voľbách neuchováva. Riešenie je „skript ako recept“ (nápad 2 P2) – rozhodne zadávateľ. |
| B2 | „S viac vecami“ = viac dlaždíc, ktoré klik naozaj pridá (`pridajZoStartu` nanečisto; pri zapnutí dlaždice 1). Pri rovnakom počte vyhrá prvé v definícii. Víťaz je na mieste prvého odporúčania na tú dlaždicu. Kľúč riadku `OdporucaniePohladu.kluc` je poradie odporúčania v kroku. | V 12 vyhrá Vstavaný nábytok („drez, batéria a kôš“, „Pridať“ · 553,55 €). Keď kôš už je, obe pridajú dve veci a ostane Zdravotechnika („Pridať drez a batériu“). Dve odporúčania na jednu dlaždicu v jednom kroku má z definícií 01 – 18 iba 12 – ostatné konfigurátory sa nemenia (overené skriptom nad všetkými definíciami). |
| B2 | „Jeden tvar tlačidla“ = ostane jedno odporúčanie s vlastným tvarom tlačidla. Texty tlačidiel z definícií (`tlacidlo` – 03 „Zložiť a vrátiť · 374,00 €“, 05 „Pridať všetky tri“) sa nezjednocovali. | Texty sú dáta definície v DB (revízia 1); zjednotenie by zmenilo tlačidlá odporúčaní ďalších konfigurátorov (napr. 03, 04, 05, 06) mimo nálezu. |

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

## 5. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k20`, A + B1 + B2 + B3, HEAD 4ff0927) prešiel ako celok: brány, šev balíkov v prehliadači nad
vzorovou zákazkou VZOR (kópia „Zo vzoru“ – všetko pôvodné položky), nad novými zákazkami založenými cez rozhranie
(„Začať skriptom“ bez miestností, „S AI sprievodcom“ so vzorom s dlaždicou, „Z Excelu“ s pôvodným zošitom, zákazka so
7 miestnosťami a štartom Kompletná rekonštrukcia), odoslanie → uzamknutá verzia → „Vytvoriť novú verziu“, Správa
(Agent, Miestnosti, cenník, História), Čitateľ, pri 1 440, 1 024 (aj s panelom Agent) a 390 px, svetlý aj tmavý,
a celá sada E2E pri troch šírkach. Opravené najmenšou zmenou:

| Šev / nález | Čo | Prečo |
|---|---|---|
| A3 × B1 – práce na kusy s 0 ks (nový nález B1, rozhodnutie koordinátora) | hneď pod pásom bez miestností druhý pás rovnakého vzhľadu: „Parapety, Špalety a parapety okien a Interiérové dvere majú 0 ks.“ + „Doplniť podľa návrhu“ (`pasBezKusov`, `doplnKusyPodlaNavrhu`): **prvý** výskyt zapnutej dlaždice so zdrojom kusy a návrhom množstva, uložené kusy 0 a návrh nad miestnosťami zákazky aspoň 1 – jedna zmena volieb nastaví kusy podľa návrhu (ako čip „podľa okien: 3“), oznam „Doplnené podľa návrhu: …“ s Vrátiť, focus na otázku kroku; prístupný názov s návrhmi („Parapety (podľa okien: 3), …“). Jedna práca bez slovesa: „Interiérové dvere: zatiaľ 0 ks.“ | štart / skript bez miestností dá návrh 0 a doplnenie miestností počet nezmení – zákazka by ostala podhodnotená; definícia nemá gramatické číslo („Interiérové dvere má“); ručne sa 0 ks zadať nedá (počítadlo od 1), pás preto nevznikne pod rukou a nepotrebuje množinu `iba` |
| B4 × A – panel po novej verzii | výsledok „Verzia je odoslaná – túto zmenu nespravím. Vytvorte novú verziu.“ sa pri zmene režimu úprav (nová verzia z pásu Skladania, Výmer či Ponuky, prepnutie verzie) zahodí – pod poľom sa vráti poznámka nového režimu a ten istý príkaz sa vykoná | panel si vetu starej verzie držal aj vo v2 („odober omietku“ hovorilo „nespravím“, hoci verzia bola rozpracovaná) |
| C2 × B3 – Správa a veci | `vetaKrokuSpravy(krok, nazov, veci)` – veci aktívnych definícií (`KonfiguratorEditora.veci`, `StavZvyklosti.veci`, `veciKonfiguratorovDb`; v Histórii zmien cez mená stránky `veci:<kód>` a server action `veciKonfiguratorov`): „Zvoliť 2 práce a 3 veci v konfigurátore Zdravotechnika“ v editore skriptu, Zvyklostiach aj Histórii; zoznam kroku „Práce a veci (5)“ / „Veci (3)“ / „Práce (5)“ (`nadpisPracKroku`) | Správa písala veci ako „práce“ a zoznam „Práce (5)“ pod vetou „2 práce a 3 veci“ |
| B6 × C3 – VZOR 14 „odober umývačku“ | overené bez zmeny: „V konfigurátore nie je: Umývačka riadu. „umývačku“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:“ + čip, ťuk odoberie s Vrátiť | veta a čip dávajú zmysel; riadok vec menuje, ale nemá položku cenníka dlaždice |
| História zmien v Správe (drobnosť B3) | predmet miestnosti šablóny bez technického kódu („Šatník“, nie „satnik Šatník“ – aj názov zo servera `kód názov`), značky miestností ľudsky („izba → izba, spálňa“, „mokrá miestnosť, kúpeľňa“); číslo miestnosti („9.98 Komora“) ostáva | tie isté technické slová, ktoré C7 skryl v zozname |
| Prístupný názov odporúčania (drobnosť B1) | `aria-label` celý: „Pridať: Drez“, „Zložiť a vrátiť · 374,00 €: …“ | Chromium čítal sr-only časť s medzerou „Pridať : Drez“ |
| Karty štartov pri 1 024 s panelom (prechod očami) | tri karty v rade iba od 560 px šírky sekcie (container query), inak dve; dlhé slovo názvu sa zalomí (`wrap-break-word`) | „rekonštrukcia“ vytekalo z karty (151 px) – už pred kolom; delenie slov (`hyphens`) dávalo „Kom-pletná re-konštruk-cia“. Pri 1 440, 1 024 bez panela aj 800 px ostávajú tri |
| C2 × E2E `k10-agent-sprava`, `k10-agent-zakazka` | očakávania znenia „Pridať 2 položky do konfigurátora Kovovýroba“, „Pridané 2 položky do konfigurátora Podlaha“ | znenie C2 balíka A, specy A nespúšťal; správanie testov rovnaké |

**Overené bez zmeny:** veta výsledku skriptu „Práce sú zatiaľ bez miestností – po doplnení miestností ich
v konfigurátore priraďte.“ a pás „… nemajú miestnosti · Priradiť miestnosti“ hovoria tými istými slovami; tok skript →
miestnosti vo Výmerách (čipy) aj cez „Pridať miestnosti“ v konfigurátore → pás → Priradiť (1 156,20 € → 9 192,17 €,
24 položiek) → Doplniť podľa návrhu (9 588,17 €) → Vrátiť (pás späť); uzamknutá verzia – pás v Skladaní aj veta vo
Výmerách s „Vytvoriť novú verziu“, agent jedna veta, po vytvorení „Vytvorená verzia 2 (kópia poslednej) – je otvorená
na úpravy.“, focus na nadpis, pás zmizne a zoznam zákaziek „odoslaná · rozpracovaná v2“; VZOR „odober dlažbu / obklad“
v 01 nevypne 09, „odober parapety“ → „Demontáž parapetných dosiek“, „vypni dlažbu“ vypne 09; sprievodca so vzorom
s dlaždicou v 01 založí zákazku a jej súčet = odhad (bez 03: 64 568,60 €); `ROZPOCET_VZOR.xlsx` – náhľad aj zákazka
65 651,15 €, bez Zisku; pri vypnutých interných údajoch nikde Zisk (náhľad importu, porovnanie verzií, zhrnutie zmien
agenta); Čitateľ bez pásov a tlačidla novej verzie, agent „Zákazku nemením – máte prístup len na čítanie.“. Zákazka bez
pôvodných položiek (7 miestností, štart Kompletná rekonštrukcia) rovnako ako pred kolom: 01 11 478,86 €.

**Merania** (podrobne `docs/ODCHYLKY.md` „Kolo k20“): brány nad zlúčeným 4ff0927 – typecheck a lint 0 / 0,
`db:generate` bez migrácie, Vitest 316 súborov / 3 326 testov, prahy pokrytia 100 % prešli, build; po opravách fázy C
Vitest 316 súborov / 3 330 testov, prahy prešli (celkovo 93,97 / 87,24 / 94,51 / 96,30 %). **E2E celá sada** (build
s opravami 1a84649 – 3163bcb, čerstvá testovacia DB; prešlo / preskočené / zlyhalo): desk-1440 488 / 6 / 1 (21,0 min –
`k4-sprava-historia` po `reload` dva výbery „Druh zmeny“ naraz, ten istý nestály jav ako vo fáze C k19; samostatne 5 / 5
prešlo), lap-1024 217 / 278 / 0 (9,7 min), mobil-390 297 / 198 / 0 (11,8 min); preskočené = testy viazané na inú
šírku. Karty štartov (2b5b00f, iba CSS) po celej sade: dotknuté specy pri troch šírkach 65 / 25 / 0 a desk-1440 celá sada znova 488 / 6 / 1 (20,1 min, znova iba `k4-sprava-historia` v tom istom mieste; samostatne 4× za sebou aj spolu s predchádzajúcimi specmi Správy prešiel; prejaví sa iba na konci celej sady nad veľkou testovacou DB – v k19 raz, teraz 2 z 2; v poslednej snímke stopy je jeden filter, druhý výber s klientskym id je iba prechodne; príčinu som nenašiel).
**axe** (WCAG 2.2 AA + best-practice, axe-core 4.14): 18 behov, 0 porušení, bez vodorovného pretečenia. `db:napln-spravu`
nad naplnenou databázou: „Nič nebolo treba doplniť.“

**Ostalo vedome:** zhrnutie zmien agenta „Zmeny oproti verzii verzia 1:“ (názov verzie z porovnania, tak aj v teste
`pohlad.test.ts` spred kola); panel Agent v odoslanej verzii ukazuje čipy skriptov, ktoré nič nespravia (veta pod poľom
to povie); vedomé hranice A3 z §3 (farebná stena a kuchyňa pri skripte bez miestností) a krok 1 bez tlačidla novej
verzie (§3 B4).
