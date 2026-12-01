# Kolo k24 – šiesty prechod: nový človek a správca do hĺbky

Kolo k23 je v ostrej od 1. 12. 2026 00:22 UTC (verzia 95d9472). Päť prechodov očami nad kópiou dát firmy našlo 135
vecí (k19 – 23, k20 – 24, k21 – 30, k22 – 23, k23 – 35). Všetky prechody išli s človekom, ktorý aplikáciu už
poznal, a so zákazkou bytu do 8 miestností.

Ostáva to, čo príde hneď po nasadení:

- **brat zadávateľa** – rozpočtár, ktorý aplikáciu nikdy nevidel – ešte nemá v ostrej ani účet;
- prvá skutočná **veľká zákazka** (rodinný dom, dve podlažia, 12 – 14 miestností, väčšina konfigurátorov);
- konfigurátory 05 – 08 a 12 – 17 žiadny prechod nevidel na telefóne;
- po týždni **veľa zákaziek** a opakovaní klienti;
- **správca si aplikáciu prispôsobuje:** nová dlaždica a krok od nuly, podmienka „Keď…“, Karty výrobkov, Zvyčajné
  počty, Sekcie ponuky (nová, vypnutá, zmazaná), Zvyklosti, import s budúcim dátumom a od dodávateľa, údaje firmy;
- práca bez myši pri 1 024 a 390 a štart pri pomalej sieti.

Zadávateľ 1. 12. 2026 ráno (07:39 – 07:42 UTC) na VZOR-e trikrát za sebou vypol a zapol 01 Stavba – práca. Potom
v 02 Stavba – materiál zapol „Kurenársky materiál“ (1 set) a „Zrkadlo Float s opracovaním“ (1 m²), obe bez
miestnosti. Ani jedna z nich nemá v cenníku cenu, súčet VZOR-u (66 527,76 €) sa preto nezmenil.

Kolo k24:

1. **P6 – šiesty prechod očami** v dvoch súbežných častiach nad dvoma čerstvými kópiami ostrých dát (kód sa nemení):
   - **P6a** – nový človek: účet pre brata, prvá veľká zákazka bez pomoci, 05 – 08 a 12 – 17 pri 390, zoznam
     zákaziek po týždni, ranná práca zadávateľa;
   - **P6b** – správca do hĺbky: editor od nuly, Sekcie ponuky, Zvyklosti, import do hĺbky, nastavenia firmy,
     klávesnica pri 1 024 a 390, pomalá sieť, tma v Správe.

   Výsledok sú nálezy (§4).
2. **B – opravy** nálezov P6, ktoré nezávisia od zadávateľa (§2 doplní koordinátor po P6).
3. **C** – šev, celá sada E2E pri troch šírkach, dokumentácia; generálka nad kópiou ostrej; nasadenie (Peter súhlasil
   1. 12. 2026: „ok pokracuj, a ked to bude hotove tak nasad“).

Pravidlá kola:

- bez SQL migrácie a bez novej závislosti;
- **výstup 01 – 18 (snímky výstupu a zlaté sady) sa nemení.** Zmeny výstupu čakajú na súhlas zadávateľa: k21 B14, C4,
  C13, k22 B7, C1, C2, C9 a k23 a-B9, a-A1;
- otázky pre zadávateľa (k17, k19 – k23 §4) kolo **nerieši**.

## 1. Rozhodnutia

P6a našiel 15 vecí (A 3 · B 7 · C 5), P6b 21 vecí (A 5 · B 6 · C 10). Plné znenie je v `K24/p/NALEZY.md` (predpona
`a-`) a `K24/p2/NALEZY.md` (predpona `b-`). Čísla sedia všade: dom so 14 miestnosťami, 18 konfigurátormi a 222
položkami dáva v bočnom paneli, Rozpočte naživo, Ponuke, PDF (25 strán) aj XLSX 90 829,55 € bez DPH. Odozva pri 222
položkách je do 40 ms, pri CPU 4× do 0,22 s. Odoslaná ponuka sa po žiadnej zmene v Správe nezmenila. axe našiel
0 porušení na 7 obrazovkách Správy v tme.

Chyby sú tam, kde prechody s bytom a známym človekom nemohli byť: dve kúpeľne, koniec prihlásenia, vzor firmy, editor
od nuly, sekcie a Zvyklosti. Koordinátor rozhodol:

- **R1 – Opraví sa všetkých 36 nálezov v štyroch balíkoch** (tabuľka §4), a-B6, a-C2 a b-B6 iba časťou: B1 účet,
  prihlásenie a zákazky, B2 Skladanie a štarty, B3 editor konfigurátora, B4 ostatná Správa. Najmenšou zmenou,
  všeobecne (rozhoduje tvar definície, nie kód modulu ani vzorový byt), s testami. Nerobia sa: zmena kontaktu vo
  všetkých zákazkách klienta (a-B6), obnova zmazanej dlaždice z Histórie (b-B6, iba zjednotený oznam) a texty
  definícií „celý byt“ (a-C2 – sú to dáta firmy a sú vo výstupe).
- **R2 – Výstup sa ani v tomto kole nemení.** Zlaté sady a snímky výstupu 01 – 18 ostávajú. Zmeny, ktoré sa dotknú
  iba nových definícií zo Správy (b-A2 názov riadku), výstup 01 – 18 nemenia.
- **R3 – Dve kúpeľne: štart povie, čo nevybavil (a-A1).** Pravidlo definície, že vec ide do prvej miestnosti
  kritéria, ostáva (práčka, bojler či kotol patria do jednej miestnosti; „do každej kúpeľne“ je otázka pre
  zadávateľa).
  - Keď štart dal veci do miestnosti a zákazka má ďalšie miestnosti rovnakého druhu bez nich, karta štartu, oznam po
    štarte aj Kontrola pred odoslaním ich menujú.
  - Oznam a Kontrola ponúknu „Pridať to isté aj do Kúpeľne 2 a WC 2“: jedna zmena s Vrátiť, ktorá do nich dá tie isté
    veci po kusoch ako v prvej miestnosti toho druhu.
- **R4 – Koniec prihlásenia nestratí prácu (a-A3).**
  - Uloženie (server action) pri neplatnom prihlásení nepresmeruje, ale vráti chybu. Obchod neuložené zmeny podrží
    a pri lište povie „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“.
  - „Prihlásiť sa“ otvorí prihlásenie v novej karte. Po prihlásení sa človek vráti do pôvodnej karty a k23 R3
    (návrat do karty) zmeny uloží.
  - Prihlásenie povie, prečo sa treba prihlásiť znova, a predvyplní e-mail, ak ho pozná.
- **R5 – Vzor firmy je viditeľne vzor (a-A2).** Zdroj „Zo vzoru“ sa nemení (rozpracovaný stav VZOR-u – zmeny
  zadávateľa z 28. 11. do neho patria).
  - VZOR je v zozname zákaziek označený „vzor firmy“.
  - V otvorenom VZOR-e je tichý pás „Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru“.
  - Archivovať ho smie iba správca (aj na serveri). Či ho smie meniť rozpočtár, je otázka pre zadávateľa.
  - Dve dlaždice bez ceny, ktoré zadávateľ 1. 12. ráno vo VZOR-e zapol, sú jeho dáta. Kolo ich nemaže, iba sa
    zadávateľa opýta.
- **R6 – Vlastná miestnosť môže dostať druh (a-B3).** Pri vlastnom názve vo Výmerách tichá voľba „Ako s ňou majú
  počítať štarty?“ s čipmi druhov zo šablón miestností a „nijako“, nič predoznačené. Uloží sa do `miestnost.znacky`
  (bez migrácie). Veta kariet štartov sa skráti na miestnosti, ktoré by štart s druhom naozaj zobral.
- **R7 – Správca vie, čo jeho zmena urobí (b-A1, b-A2, b-A3, b-A4, b-A5).**
  - Editor nič nepredoznačí: návrh z iného konfigurátora, značka prvého kusu, nová veličina, názvy nového kroku,
    dlaždice a riadku. Texty, ktoré aplikácia skladá sama (veta návrhu, názov riadku v rozpočte), idú za tým, čo
    správca vybral, kým ich sám neprepíše.
  - Sekciu, do ktorej posiela riadky krok, dlaždica alebo súčasť aktívnej definície, nejde zmazať (aj na serveri).
    Veta ich menuje.
  - Deaktivácia sekcie povie pravdu: ktoré dlaždice do nej posielajú riadky a že v nových zákazkách bude na konci.
  - Zvyklosti nenavrhnú skript z položiek, ktoré riešia dlaždice. Návrh, ktorému po tom nič neostane, sa neukáže.
- **R8 – Prázdny konfigurátor berie najnovšiu podobu (b-B3).** Rozpracovaná zákazka si drží podobu definície, kým
  v konfigurátore niečo je (k21). Konfigurátor bez obsahu z dlaždíc (aj po „Začať odznova“) ukáže a uloží najnovšiu
  podobu – nie je v ňom nič, čo by sa zmenilo. Uzamknutá verzia sa nemení nikdy. Editor pri uložení menuje zákazky,
  ktoré si nechajú starú podobu.
- **R9 – Nový človek nájde, kde sa prihlásiť, a nič mu nie je predoznačené (a-B5, a-C1, a-C3, a-C5).** Blok
  s dočasným heslom má adresu aplikácie a „Kopírovať prihlásenie“. Rola nového používateľa bez predvoľby. Jedno slovo
  „správca“ (nie „Admin“ ani „administrátor“). Vynútená zmena hesla vysvetlí, čo je dočasné heslo (to, ktorým sa
  práve prihlásil), a po zmene to potvrdí.

Nerobí sa (nápady pre zadávateľa a ďalšie kolá):

- klient firmy ako jeden záznam a „Nová zákazka z tejto“ (a nápad 1) – kolo robí iba našepkávanie klienta (a-B6);
- vzor ako chránená šablóna, „Uložiť ako vzor firmy“ (a nápad 2);
- podlažia vo Výmerách (a nápad 3);
- „Takto to bude v ponuke“ v editore (b nápad 3);
- rýchly štart zo zvyklostí (b nápad 2);
- obnova zmazanej dlaždice a kroku z Histórie (b-B6).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **B1 – účet, prihlásenie a zákazky** | `k24-b1` · `/srv/macguyver/wt/k24-b1` | 3321 · `macguyver_w3_test` | `lib/auth/**`, `components/ucet/**`, `components/pouzivatelia/**`, `components/zakazky/**`, `app/(ucet)/**`, `lib/data/zakazky.ts`, `lib/data/jadro/zakazky.ts`, `lib/store/**`, `lib/data/ukladanie.ts`, `lib/data/jadro/ukladanie.ts`, `components/ram/**`, `e2e/k24-b1*.spec.ts` |
| **B2 – Skladanie a štarty** | `k24-b2` · `/srv/macguyver/wt/k24-b2` | 3322 · `macguyver_w4_test` | `lib/konfigurator/**` (okrem `dynamicky/definicia.ts`), `components/modul/**`, `components/vyber-konfiguratorov/**`, `components/miestnosti/**`, `components/vymery/**`, `components/ponuka/**`, `lib/pohlady/**`, `lib/agent/**` (okrem `zvyklosti.ts`), `components/agent/**`, `components/asistent/**`, `e2e/k24-b2*.spec.ts` |
| **B3 – editor konfigurátora** | `k24-b3` · `/srv/macguyver/wt/k24-b3` | 3323 · `macguyver_w5_test` | `components/sprava/konfiguratory/**`, `lib/sprava/definicia/**`, `lib/konfigurator/dynamicky/definicia.ts`, `e2e/k24-b3*.spec.ts` |
| **B4 – ostatná Správa** | `k24-b4` · `/srv/macguyver/wt/k24-b4` | 3324 · `macguyver_w6_test` | `components/sprava/**` (okrem `konfiguratory/`), `lib/data/sprava/**`, `lib/nastavenia/**`, `lib/agent/zvyklosti.ts`, `e2e/k24-b4*.spec.ts` |

`lib/kalkulacia/**` a `lib/operacie/**` (pokrytie 100 %) mení iba ten, kto to nevyhnutne potrebuje, a napíše to do
správy.

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – B1

Balík B1 (vetva `k24-b1`): a-A2, a-A3, a-B5, a-B6, a-C1, a-C3, a-C4, a-C5, b-C9. Stráž `lib/auth/straz.ts`
(`ChybaPrihlasenia`, server action nepresmeruje), cesty `lib/auth/cesty.ts` (`adresaPrihlasenia(…, { koniec })`,
`adresaPrihlaseniaVNovejKarte`, `parametrePrihlasenia`, `adresaZmenyHesla`, `adresaAplikacie`, `HESLO_NASTAVENE`),
obchod (`StavUkladania` `neprihlaseny`), protokol (`dovod: 'neprihlaseny'`), `lib/data/vzor.ts`, `lib/data/klienti.ts`,
`klientiZakaziek` (`lib/data/zakazky.ts`), `PoleKlienta`, `PrihlasenyVNovejKarte`.

| Nález | Rozhodnutie / zadanie | Ako je postavené | Prečo |
|---|---|---|---|
| a-A3 | uloženie nepresmeruje, vráti chybu | **každá server action** (hlavička `Next-Action`) pri neplatnom prihlásení alebo dočasnom hesle nepresmeruje: uloženie vráti `neprihlaseny`, čerstvý stav (`nacitajStavZakazky`) `null`, `zapis` / `akciaAdmina` odpoveď „Prihlásenie skončilo – prihláste sa znova.“ (`dovod: 'chyba'`), ostatné akcie výnimku `ChybaPrihlasenia`. Reláciu v server action overí stráž najprv v DB (token z cookie, vypršanie, deaktivácia) – Better Auth by neplatnú cookie zmazal a Next.js by po akcii stránku obnovil, čo by presmerovalo. Proxy server action bez cookie nepresmeruje (stráž ju aj tak overí) | presmerovanie aj obnovenie po zmene cookie v server action prepne obrazovku a obchod s neuloženými zmenami zanikne bez `beforeunload`; cookie, ktorá vypršala sama (7 dní), by inak proxy presmerovala skôr, ako by akcia mohla odpovedať |
| a-A3 | obchod podrží zmeny, stav pri lište | stav `neprihlaseny`: dávka ostane prvá vo fronte (rovnaké id – server ju neuložil), ďalšie zmeny sa hromadia; každá ďalšia zmena a `zopakujUlozenie` ju pošlú znova; chyba siete v tom čase stav nezmení. Pri lište „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“ (bez počtu, ako v zadaní); po uložení krátko „Uložené“ | zmeny nie sú stratené, iba čakajú na prihlásenie – „Neuložené (N) – bez pripojenia“ by klamalo |
| a-A3 | „Prihlásiť sa“ v novej karte, návrat uloží | odkaz `target=_blank` na `/prihlasenie?dovod=koniec&karta=nova&email=…` (e-mail z rámu – `RamProvider email`); po prihlásení karta povie „Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.“ (nadpis „Prihlásenie“) a skúsi sa zavrieť (`window.close` – Chromium kartu otvorenú odkazom naozaj zavrie, prechod očami), tichý odkaz „Pokračovať v tejto karte“. Pôvodná karta pošle zmeny po `visibilitychange` **aj `focus` okna** (prihlásenie v inom okne). Dočasné heslo po resete: vynútená zmena hesla v tej istej karte (`karta=nova`) a potom tá istá veta s „Heslo je nastavené.“ | zatvorenie karty prehliadač dovolí iba niekedy; `focus` pokryje okno vedľa okna, kde sa viditeľnosť nemení |
| a-A3 | prihlásenie povie dôvod | `?dovod=koniec` → „Prihlásenie skončilo – prihláste sa znova.“; `email` predvyplní (focus potom do hesla). Stránka (navigácia) presmeruje ako doteraz, ale keď prehliadač poslal cookie relácie, ktorá už neplatí, s `&dovod=koniec` | po resete, deaktivácii aj odhlásení inde človek vie, prečo je na prihlásení (cookie, ktorá vypršala sama, prehliadač už nepošle – vtedy bez dôvodu) |
| a-A3 | navigácia bez prihlásenia | prechod na inú obrazovku s neuloženými zmenami a skončeným prihlásením presmeruje (stránky presmerúvajú ako doteraz) – zmeny vtedy zaniknú | zadanie: „Stránky (navigácia) presmerúvajú ďalej ako doteraz“; veta pri lište povie, že sa treba najprv prihlásiť |
| a-A2 | štítok, pás, archivácia iba správca | štítok „vzor firmy“ pod názvom v zozname; pás „Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo vzoru.“ v hlavičke **každej obrazovky zákazky** (pod prvým riadkom, nie v náhľade pre klienta); archivovať **aj obnoviť** vzor iba správca (ponuka ⋯, „Obnoviť“ v archíve aj server – „Vzor firmy archivuje a obnovuje iba správca.“) | obnovenie je opak archivácie – rozpočtár by inak mohol vrátiť, čo správca odložil |
| a-B5 | adresa a „Kopírovať prihlásenie“ | „Adresa aplikácie: macguyver.napadovo.sk“ (z `APP_URL`, bez `https://`; `http://` ostáva), „Kopírovať prihlásenie“ skopíruje „Adresa: https://…“, „E-mail: …“, „Dočasné heslo: …“; „Kopírovať“ pri hesle ostáva | troch riadkov so slovami sa nový človek nespýta, čo je čo |
| a-B6 | našepkávanie s kontaktmi | zoznam zo `zakazka_klient` všetkých zákaziek okrem vzoru (aj archivovaných), najnovšia zmena prvá, rovnaký klient (meno a adresa, bez ohľadu na veľkosť písmen) raz, chýbajúci kontakt zo staršej zákazky toho istého klienta; „Hruby“ a „Hrubý“ sú dvaja (nič sa nezlúči potichu); hľadá sa v mene bez diakritiky od 2 znakov. V Novej zákazke výber vyplní meno a adresu a kontakty idú so zákazkou (veta „Z predošlej zákazky sa prevezme aj telefón a e-mail.“), kým sa meno nezmení; Excel ich dostane poľom `klientKontakty`. V Údajoch zákazky vyplní všetky polia | Nová zákazka má iba Klient a Adresu – kontakty by inak nebolo kam vidieť |
| a-C1 | Založiť nečinné s vetou | výber „Vyberte rolu“ (prázdny), nápoveda „Vyberte, čo smie robiť – bez roly sa používateľ nezaloží.“, tlačidlo `aria-disabled`; ťuk ukáže hlášky pri poliach (aj „Vyberte rolu.“) | hlášky pri poliach ostali (E2E k4 – to isté správanie) |
| a-C3 | „správca“ všade | role „Správca“; texty rozhrania, hlášky servera, route handlerov, História zmien (rola) a `defaultBanReason` „Deaktivovaný správcom“. **Bez mena správcu** na prihlásení | prihlásenie je verejná stránka – meno správcu by prezradilo, kto má najvyššie práva |
| a-C4 | zoznam bez pevnej výšky alebo tlačidlo | zoznam rastie s posúvaním celej zásuvky **pod 1 024 px** (celá zásuvka, nie iba pod 768 px); zásuvka sa pri otvorení neposúva na aktuálny konfigurátor | zásuvka je pod 1 024 px tá istá – na tablete má ten istý problém; menu začína navrchu (krížik má focus) |
| a-C5 | oznam po zmene a veta iba pri prvom príchode | po vynútenej zmene idú Zákazky s `?heslo=nastavene` – riadok stavu „Heslo je nastavené. Začnite tlačidlom Nová zákazka.“ (Čitateľ iba „Heslo je nastavené.“), parameter sa hneď odstráni z adresy. „Prvý príchod“ = príchod hneď po nastavení hesla (aj po resete); pri návrate na inú stránku (`spat`) oznam nie je | bez migrácie nevie aplikácia, či sa človek prihlásil prvýkrát; po resete je veta neškodná |
| b-C9 | „Otvoriť menu“ | aj krížik v zásuvke „Zavrieť menu“ | „Zavrieť ponuku“ by ostalo zmätočné |

Mimo územia (najmenej, ako sa dalo): `proxy.ts` (server action bez cookie), `lib/data/pritomnost.ts` a
`lib/data/spolocne.ts` (nepresmerovať), `lib/operacie/protokol.ts` (`neprihlaseny`), `lib/sprava/akcie.ts` (typ
dôvodu), `app/(rozpocet)/layout.tsx` (`RamProvider email`, `vzor`), `app/(rozpocet)/zakazky/page.tsx` (`spravca`),
`app/(rozpocet)/sprava/pouzivatelia/page.tsx` (`adresaAplikacie`), texty „správca“ v územiach B2 – B4 a route handleroch,
E2E pomôcky `e2e/priprava/k4.ts`, `k4-nastavenia.ts` (Menu) a existujúce testy s novými slovami.

## 4. Nálezy prechodu očami a čo sa opraví

Plné znenie (čo človek vidí, príčina `súbor:riadok`, snímky): `K24/p/NALEZY.md` (a-) a `K24/p2/NALEZY.md` (b-).

| č. | čo | rozhodnutie | balík |
|---|---|---|---|
| a-A1 | štart „kompletnej“ kúpeľne vybaví iba prvú Kúpeľňu a WC, Kúpeľňa 2 a WC 2 ostanú potichu prázdne | karta, oznam a Kontrola ich menujú, „Pridať to isté aj do …“ s Vrátiť (R3) | B2 |
| a-A2 | VZOR je obyčajná zákazka, rozpočtár ho smie archivovať, ranné skúšanie ide do každej kópie | označenie, pás, archivácia iba správcovi (R5) | B1 |
| a-A3 | koniec prihlásenia: ťuk hodí na prihlásenie, zmena sa stratí bez slova | chyba namiesto presmerovania, zmeny podržať, prihlásenie v novej karte s dôvodom (R4) | B1 |
| a-B1 | vypnutie 01 povie iba „54 položiek ostáva uložených“, zapnutie nič, pri 390 bez sumy | oznam „nepôjde do ponuky ani PDF (−X €)“ a „znova v ponuke (+X €)“ s Vrátiť v kroku 1 aj Ponuke | B2 |
| a-B2 | dlaždica s položkou, ktorá už je medzi pôvodnými, dá druhý riadok bez slova; Kontrola ju schová medzi 48 starými | oznam „už je medzi pôvodnými – teraz je v ponuke dvakrát · Vrátiť“; Kontrola oddelí bez ceny pridané od pôvodných | B2 |
| a-B3 | „… nemajú druh miestnosti“ na 8 kartách, druh sa nedá nastaviť | voľba druhu pri vlastnej miestnosti, kratšia veta (R6) | B2 |
| a-B4 | 390: 14 štítkov miestností zaberie prvú obrazovku každého konfigurátora | pod 768 px jeden riadok „14 miestností · 131,3 m² · Upraviť“ | B2 |
| a-B5 | blok s dočasným heslom bez adresy aplikácie, ťažká veta | adresa z `APP_URL`, „Kopírovať prihlásenie“, jednoduchá veta (R9) | B1 |
| a-B6 | opakovaného klienta treba písať znova | našepkávanie klientov z predošlých zákaziek firmy s kontaktmi; zmena vo všetkých zákazkách sa nerobí | B1 |
| a-B7 | „zmeň penetráciu na hĺbkovú“ → „V konfigurátore nie je: PUR pena.“ | voľná zhoda nie pri krátkom názve a veľkom rozdiele dĺžky; súčasť povie, kde ju zmeniť | B2 |
| a-C1 | rola nového používateľa predvybraná „Rozpočtár“ | bez predvoľby (R9) | B1 |
| a-C2 | „Aké sú výmery bytu?“ pri dome | nadpis „Aké sú miestnosti a výmery?“; texty definícií sa nemenia (R1) | B2 |
| a-C3 | „Admin“, „administrátor“, „správca“ | všade „správca“ (R9) | B1 |
| a-C4 | 390: zásuvka so zoznamom 18 konfigurátorov, tiché „a ďalších 13“ | na telefóne zoznam bez pevnej výšky alebo „a ďalších 13“ ako tlačidlo | B1 |
| a-C5 | vynútená zmena hesla chce dočasné heslo znova, po zmene nič nepotvrdí | vysvetlenie pri poli, oznam po zmene (R9); dočasné heslo ostáva povinné (bezpečnosť) | B1 |
| b-A1 | pás návrhu „Stavba – práca je parapety“ pri bidete (predoznačený zdroj, veta ostane stará) | zdroj bez predvoľby, veta ide za výberom, kým ju správca neprepíše (R7) | B3 |
| b-A2 | v PDF „Riadok – WC“ po premenovaní riadku, nápoveda sľubuje názov z cenníka | riadok bez názvu sa nepridá, názov riadku v rozpočte ide za názvom, nápoveda pravdivá (R7) | B3 |
| b-A3 | zmazať ide aj sekcia, ktorú používa dlaždica – v PDF novej zákazky ostane na konci | nezmazať, menovať, kto ju používa, aj na serveri (R7) | B4 |
| b-A4 | „Neaktívna sekcia sa nedáva do nových zákaziek“ – v novej zákazke je, iba na konci | pravdivá veta a zoznam dlaždíc, ktoré do nej posielajú riadky (R7) | B4 |
| b-A5 | skript zo Zvyklostí v novej zákazke nič nepridá (položky riešia dlaždice) | Zvyklosti nenavrhnú skript z položiek dlaždíc (R7) | B4 |
| b-B1 | výber položky cenníka ukáže cenu iného konfigurátora, v ponuke 2 ceny | pri položke iného konfigurátora jeho meno a cena „tu“, vlastné navrchu | B3 |
| b-B2 | miesto prvého kusu predoznačí značku „chodba“, kódy značiek | bez predvoľby, ľudské názvy (`nazovZnacky`) (R7) | B3 |
| b-B3 | rozpracovaná zákazka nedostane novú dlaždicu ani po „Začať odznova“ | prázdny konfigurátor = najnovšia podoba; editor menuje zákazky na starej (R8) | B2 · B3 |
| b-B4 | import neprijme konfigurátor „09“ | číslo 01 – 18 aj „09 Názov“; hláška povie, čo napísať | B4 |
| b-B5 | nové položky s budúcim „Platí od“ sú dnes bez ceny, náhľad to nepovie | náhľad: „od 1. 1. 2027 nákup X, predaj Y – dovtedy bez ceny“ | B4 |
| b-B6 | zmazaná dlaždica sa po ďalšom kroku nedá vrátiť | nerobí sa (R1); oznam kroku zjednotiť s dlaždicou | B3 |
| b-C1 | nový krok „Nový krok“ / „Nový krok?“, dlaždica „Nová práca“, riadok „Riadok“ | názvy prázdne a povinné (R7) | B3 |
| b-C2 | nula v „V balení“ / „Počet na kus“ hlásená iba v pätke technicky | pri poli tou istou vetou, v pätke ľudsky | B3 |
| b-C3 | upozornenie na „{volby}“ pri veci bez volieb | iba pri parametri s voľbami | B3 |
| b-C4 | predpoklady rýchlych štartov ako jeden odstavec z malých písmen | zoznam pod štartom | B3 |
| b-C5 | nová veličina predvyplnená „Strop – ako podlaha“, „Vždy“ | bez predvoľby (R7) | B3 |
| b-C6 | surový CSV dodávateľa: „chýba stĺpec Názov“ bez zoznamu nájdených | vymenovať nájdené stĺpce, aliasy „Názov tovaru“, „Zľava %“ | B4 |
| b-C7 | chybný riadok zhodí aj platný zdvojený, „nezáporné číslo“ | zdvojenie iba medzi platnými, ľudská veta | B4 |
| b-C8 | Platiteľ DPH vypnutý zmení rozpracované ponuky o 23 %, Správa nepovie koho | „Platí hneď pre N rozpracovaných zákaziek: … · Vrátiť“ | B4 |
| b-C9 | ☰ na telefóne sa volá „Ponuka“ ako krok 4 | „Otvoriť menu“ | B1 |
| b-C10 | logo WebP odmietnuté, obrázok cenníka WebP berie | prijať WebP, ak ho vie previesť existujúci nástroj bez novej závislosti; inak veta „uložte ho ako PNG“ | B4 |

**Pre zadávateľa (pribudne k otázkam k17, k19 – k23):**

- a-A1 – má štart „kompletnej“ kúpeľne / zdravotechniky ísť do každej kúpeľne a WC (a čo práčka, bojler)?
- a-A2 – smie rozpočtár meniť VZOR? Má „Zo vzoru“ brať rozpracovaný stav, alebo uloženú verziu vzoru? Dve dlaždice
  bez ceny („Kurenársky materiál“, „Zrkadlo Float s opracovaním“), ktoré zapol 1. 12. ráno, sú vo VZOR-e druhý raz
  popri pôvodných položkách – nechať, alebo odobrať?
- a-B6 – klient firmy ako jeden záznam (zmena telefónu vo všetkých zákazkách)?
- a-C2 – „celý byt“ v textoch definícií (aj v PDF) zmeniť na „všetky miestnosti“?
- b-B3 – má rozpracovaná zákazka s obsahom dostať ponuku „Prejsť na novú podobu“?
- b-B6 – stačí Vrátiť hneď po zmazaní dlaždice, alebo obnova z Histórie?
