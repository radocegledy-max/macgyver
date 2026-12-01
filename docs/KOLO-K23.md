# Kolo k23 – piaty prechod: mimo stola a za správcu

Kolo k22 je v ostrej od 30. 11. 2026 02:06 UTC (verzia 9eba762). Štyri prechody očami nad kópiou dát firmy (k19 – 23,
k20 – 24, k21 – 30, k22 – 23 nálezov) išli **pri stole**: myš, veľká obrazovka, stále spojenie, jeden človek. Celá
zákazka od nuly (k22) dáva rovnaké čísla na všetkých obrazovkách.

Skutočný život vyzerá inak:

- rozpočtár je na obhliadke **iba s telefónom**;
- spojenie na stavbe vypadáva;
- na jednej zákazke môžu byť **dvaja naraz** (brat na telefóne, zadávateľ na počítači);
- klient býva aj **firma**;
- správca mení ceny a importuje cenník, kým sú zákazky rozpracované aj odoslané.

Ostali aj oblasti, ktoré prechody nestihli (`K22/p/NALEZY.md` §5 a staršie):

- editor (nový rýchly štart, podmienka „Počíta sa“, Návrhy dlaždice, Sekcie ponuky);
- Zvyklosti „Zvyčajne aj“;
- tmavý režim pri 1 440 a 1 024;
- klávesnica a prístupnosť;
- Čitateľ v Skladaní.

Kolo k23:

1. **P5 – piaty prechod očami** v dvoch súbežných častiach nad dvoma čerstvými kópiami ostrých dát (kód sa nemení):
   - **P5a** – mobil na stavbe, výpadok siete, dvaja naraz, klient firma;
   - **P5b** – zmena cien a import, editor, Zvyklosti, tma, klávesnica, Čitateľ.

   Výsledok sú nálezy (§4).
2. **B – opravy** nálezov P5, ktoré nezávisia od zadávateľa (§2 doplní koordinátor po P5).
3. **C** – šev, celá sada E2E pri troch šírkach, dokumentácia; generálka nad kópiou ostrej; nasadenie (Peter súhlasil
   30. 11. 2026: „ok pokracuj, a ked to bude hotove tak nasad“).

Pravidlá kola:

- bez SQL migrácie a bez novej závislosti;
- **výstup 01 – 18 (snímky výstupu a zlaté sady) sa nemení.** Zmeny výstupu čakajú na súhlas zadávateľa: k21 B14, C4,
  C13 a k22 B7, C1, C2, C9;
- otázky pre zadávateľa (k17, k19 – k22 §4) kolo **nerieši**.

Od nasadenia k22 zadávateľ v ostrej nič nerobil: posledná ručná zmena je z 28. 11. V ostrej sú iba traja používatelia
s rolou správca, rozpočtár ešte nemá účet.

## 1. Rozhodnutia

P5a našiel 18 vecí (A 3 · B 10 · C 5), P5b 17 vecí (A 3 · B 4 · C 10). Plné znenie je v `K23/p/NALEZY.md` (predpona
`a-`) a `K23/p2/NALEZY.md` (predpona `b-`). Čísla sedia všade: Skladanie, Rozpočet naživo, Ponuka, PDF a XLSX dávajú
rovnaké súčty (v1 8 833,38 €, v2 8 050,30 €; po zmene cien 17 598,43 € a 18 146,61 €). Odoslaná v1 sa po zmene cenníka
nezmenila. axe (WCAG 2.2 AA) našiel 0 porušení v 67 behoch a cesta bez myši pri 1 440 prejde celá.

Chyby sú tam, kde prechody pri stole nemohli byť: bez signálu, dvaja naraz, správca mení ceny. Koordinátor rozhodol:

- **R1 – Opraví sa všetkých 35 nálezov v štyroch balíkoch** (a-A1 a a-B9 iba časťou, ktorá nemení výstup) (tabuľka §4): B1 ukladanie a dvaja naraz, B2 agent a súvislosti,
  B3 konfigurátory a ceny v zákazke, B4 Správa. Najmenšou zmenou, všeobecne (rozhoduje tvar definície, nie kód modulu
  ani vzorový byt), s testami.
- **R2 – Výstup sa ani v tomto kole nemení.** Do zoznamu pre kolo, ktoré mení výstup so súhlasom zadávateľa, pribudnú:
  - a-B9 – „DPH 0 %“ a „Spolu s DPH“ pri prenesení daňovej povinnosti v PDF a XLSX;
  - a-A1 – XLSX riadok s pevnou predajnou cenou bez nákupu ukazuje sumu, ktorá nie je v súčte.

  Bod Kontroly pred odoslaním o prenesení (a-B9) výstup nemení, robí sa.
- **R3 – Bez signálu sa práca nesmie stratiť potichu (a-A2).**
  - Po návrate siete (udalosť `online`) a po návrate do karty sa neuložené zmeny uložia samy.
  - Kým sú zmeny neuložené, zatvorenie alebo obnovenie stránky sa opýta prehliadačom (`beforeunload`).
  - Stav ukladania a jeho chyba sú vidno pri spodnej lište (kde je suma) na každej šírke, nie iba navrchu stránky.
  - Fronta zmien v prehliadači, ktorá prežije obnovenie, sa **nerobí** (nápad).
- **R4 – Dvaja naraz: každý vidí pravdu (a-A3, a-B6).**
  - Pri prechode na iný konfigurátor alebo obrazovku a pri návrate do karty sa načíta čerstvý stav zo servera, ak
    nie sú neuložené zmeny.
  - Konflikt je oznam pri lište, nie riadok navrchu: kto a čo zmenil, že moja zmena sa neuložila a čo obrazovka teraz
    ukazuje.
  - Tichý riadok „Zákazku pred chvíľou upravoval aj <meno>“ z histórie zmien (bez migrácie, bez zámku).
  - Odoslaná / uzamknutá verzia u druhého povie, ktorá verzia je najnovšia, a ponúkne „Otvoriť verziu N“.
- **R5 – Pevná predajná cena bez nákupu: výpočet sa nemení, obrazovka povie pravdu (a-A1).**
  - Riadok bez nákupu nemá zisk a do súčtu nevstupuje. Toto pravidlo `lib/kalkulacia` ostáva (v dátach firmy taký
    riadok nie je).
  - Štítok a Kontrola nepovedia „bez ceny“ pri zadanej cene. Povedia „chýba nákup – bez neho sa riadok neráta“.
  - Formulár „Doplniť cenu“ pri „Pevná predajná“ ukáže, že nákup je potrebný.
  - Cesta, ktorá k tomu viedla (a-B8), sa v konfigurátore s dlaždicami zmení na vlastnú položku konfigurátora.
- **R6 – Súvislosť a zvyklosť pridá vec tam, kam patrí, a povie to (a-B3, a-B8, b-A3).**
  - „Pridať prácu“ ide do miestností výskytu, ktorý súvislosť spustil, a veta ich menuje.
  - „Pridať položku“ v konfigurátore s dlaždicami otvorí vlastnú položku konfigurátora s predvyplneným názvom
    a ostane v Skladaní.
  - „Zvyčajne aj → Pridať“ zapne dlaždicu, ak položku rieši dlaždica (rovnako ako k22 R5 pri skriptoch). Ostane
    v Skladaní a dá oznam s Vrátiť.
- **R7 – Ceny v zákazke na jednom mieste (b-B2, b-C1, b-C3).** Snímka cien v zákazke ostáva (k21 B2), chýba však
  pravda o tom, že sa cenník zmenil.
  - Kontrola pred odoslaním a panel Agent majú bod „N položiek má v cenníku inú cenu (±X €) · Načítať všetky“. Načítanie
    je jedna zmena s Vrátiť pre celú verziu.
  - Štítok „príklad“ pri položke, ktorej cenník už má skutočnú cenu, to povie.
  - Oznam po načítaní menuje, čo sa zmenilo, a História nezapíše pole bez zmeny.
- **R8 – Správa: vratné a pravdivé (b-A1, b-A2, b-B1, b-B3, b-B4).**
  - Import porovnáva s dnešnou cenou. Starý export cenník naozaj vráti.
  - Náhľad importu ukáže výsledný predaj a povie, že stĺpec „Predaj / MJ“ sa neimportuje.
  - Uloženie ceny a import majú „Vrátiť“. Výsledok importu povie, ktorých rozpracovaných zákaziek sa týka.
  - Premenovanie sekcie premenuje sekciu aj v aktívnych definíciách (nová revízia ako pri inej úprave definície, staré
    zákazky bez zmeny) a povie kde.
  - Editor upozorní na parameter, ktorý už nemení množstvo ani cenu.
- **R9 – Náhľad pre klienta je papier (a-C1, b-C8).** Vždy svetlý ako PDF, bez Vrátiť a Agenta v ráme.

Nerobí sa (nápady pre zadávateľa a ďalšie kolá):

- „Poslať klientovi“ cez zdieľanie telefónu (a nápad 1);
- fronta zmien prežijúca obnovenie (a nápad 3);
- zámok zákazky;
- sekcia ako odkaz namiesto textu (b nápad 3);
- „Zvyčajne aj“ ako učenie z dlaždíc (k22 nápad 2).

## 2. Kto čo vlastní

| Balík | Vetva / worktree | Port · DB | Územie |
|---|---|---|---|
| **B1 – ukladanie a dvaja naraz** | `k23-b1` · `/srv/macguyver/wt/k23-b1` | 3321 · `macguyver_w3_test` | `lib/store/**`, `components/modul/*.tsx` (mimo `dynamicky/`), `components/ram/**`, `components/ponuka/**`, `components/miestnosti/**`, `components/zakazky/**`, `lib/data/ukladanie.ts`, nové čítanie histórie pre „upravoval aj“ (`lib/data/pritomnost.ts`), `e2e/k23-b1*.spec.ts` |
| **B2 – agent a súvislosti** | `k23-b2` · `/srv/macguyver/wt/k23-b2` | 3322 · `macguyver_w4_test` | `lib/agent/**` (okrem `zvyklosti.ts`), `components/agent/**`, `components/asistent/**`, `lib/ai/suvislosti.ts`, `e2e/k23-b2*.spec.ts` |
| **B3 – konfigurátory a ceny v zákazke** | `k23-b3` · `/srv/macguyver/wt/k23-b3` | 3323 · `macguyver_w5_test` | `lib/konfigurator/dynamicky/**`, `components/modul/dynamicky/**`, `lib/pohlady/**`, `lib/operacie/konfig.ts` (načítanie cien), `e2e/k23-b3*.spec.ts` |
| **B4 – Správa** | `k23-b4` · `/srv/macguyver/wt/k23-b4` | 3324 · `macguyver_w6_test` | `components/sprava/**`, `lib/sprava/**`, `lib/data/sprava/**`, `lib/agent/zvyklosti.ts`, `e2e/k23-b4*.spec.ts` |

## 3. Odchýlky pri stavbe

### Odchýlky pri stavbe – B2

Balík B2 (vetva `k23-b2`): agent a súvislosti – a-B3, a-B4, a-B5, a-B8, a-C2, a-C4, b-A3. Logika v `lib/agent/do-miestnosti.ts`
(`miestaRiadkov`, `zapniDoMiestnosti`, `vetyDoMiestnosti`, `dlazdicaPolozky`, `polozkyZapnutychDlazdic`),
`lib/agent/vlastna-polozka.ts`, `lib/agent/odkazy-suvislosti.ts`, `lib/agent/beh.ts`, `lib/agent/prikaz.ts` (`maVolby`),
`lib/ai/suvislosti.ts` (`InyKonfigurator`, `ine`).

| Nález | Rozhodnutie (§1, §4) | Ako je postavené | Prečo |
|---|---|---|---|
| a-B3 | „Pridať prácu“ do miestností výskytu, veta ich menuje | miestnosti = **zjednotenie miestností všetkých spúšťačov pravidla** (generované riadky; pôvodná položka, vlastné množstvo, „Inde“ a plochy iného konfigurátora miestnosť nepovedia – vtedy ako klik, veta povie predvolené miestnosti). Vec (kusy po miestnostiach) dostane do miestností toľko kusov ako spúšťač-vec, inak 1. Vypnutá dlaždica so zapamätanými výskytmi dostane **jeden nový výskyt** (zapamätané nahradí – jedno Vrátiť ich vráti), ako „pridaj“ pri veci. Vety: „Pridaná práca: Nivelizácia – Kúpeľňa, WC.“, všetky miestnosti „– celý byt.“, odvodené množstvo „Pridaná práca: Silikónovanie – ráta sa z miestností, kde je obklad stien.“, kusy / vypínač / ručne / rozmer „– ráta sa za celý byt, nie po miestnostiach.“, vec „Pridané: Kovový rám zrkadla – Kúpeľňa.“; predvolené voľby ako doteraz. **Bez kroku v zátvorke** („(Obklady)“ bolo pri vete aj pri čipe). Pole sa už nevyplní „pridaj …“ (nie je to napísaný príkaz) | dlažba v Kúpeľni a WC je jeden spúšťač, obklad a dlažba dva – rozhoduje, kde súvislosť vznikla, nie jeden riadok; E2E `k12-suvislosti-prace` (nivelizácia všade → Kúpeľňa), `k16-podlaha` (podložka) majú nové vety |
| a-B4 | vlastná položka bez parametrov nie je cieľ „zmeň … na …“ | všeobecne **dlaždica bez parametra s voľbami** (vlastná položka aj dlaždica bez parametrov), keď žiadny z najlepších cieľov voľbu nemá a iná zapnutá dlaždica ju má (podľa `zmenyPrikazu`); viac takých dlaždíc = otázka čipmi „Čo presne mám zmeniť?“ (vlastná položka medzi nimi nie je); žiadna = doterajšia veta „… nemá voľbu …“ | rozhoduje tvar (parameter s voľbami), nie to, že je položka vlastná |
| a-B5 | počas behu Spustiť nečinné, po príkaze bez AI pole prázdne | stráž behu mimo Reactu (`strazBehu`) – druhý ťuk príde skôr, ako sa panel prekreslí; tlačidlo `aria-disabled` (nie `disabled` – focus ostane), stráž platí aj pre Enter, čipy a čip skriptu. Pole sa vyprázdni, keď príkaz **zmenil zákazku** (nový krok histórie); otázka čipmi, „Nič sa nezmenilo“ a návrh AI text nechajú. Príkaz je nad vetou výsledku („„pridaj zásuvku do wc““). **Prázdne pole + Spustiť už výsledok nemaže** (predtým ho zmazal – druhý ťuk dvojťuku by zmazal vetu aj s Vrátiť) | E2E `k15-integracie`, `k16-integracie`, `k18-agent`, `k19-agent`: príkaz čipu je vo vete, nie v poli |
| a-B8 | vlastná položka konfigurátora s názvom, ostať v Skladaní | krok = krok výskytu spúšťača, ak má vlastnú položku (`Krok.vlastnaPraca`), inak prvý krok s ňou; pri viacerých chýbajúcich veciach prvá (po pridaní riadok ponúkne ďalšiu); pod súvislosťou „Vlastná práca v kroku Obklady: Hydroizolácia sprchového kúta“ (názov formulára z definície). Formulár sa otvorí s názvom (focus do názvu – našepkávanie z cenníka), rozpočet sa nemení, kým rozpočtár nepridá – oznam s Vrátiť je oznam formulára („Pridaná práca: … · Vrátiť“). Na telefóne sa panel zavrie. Konfigurátor bez vlastnej položky: „Hydroizolácia sprchového kúta pridáte v tabuľke konfigurátora (⋯ → Upraviť v tabuľke).“. V Tabuľke a v klasickom konfigurátore doterajšie „Pridať položku“ | **mimo územia (B3)**: `lib/konfigurator/skoky.ts` – žiadosť `{ druh: 'vlastna', krok, nazov }`; `SkladanieDynamicke.tsx` – vetva žiadosti (krok, stav `vlastna`), `VlastnaPraca.tsx` – props `otvorit` / `onOtvorena` (formulár s názvom, po vybavení sa sám neotvorí) |
| a-C2 | pod 768 px focus na nadpis | nadpis „Agent“ `tabIndex={-1}` bez obrysu (ako nadpis kroku); Tab / Shift+Tab ostávajú v dialógu | E2E agenta overujú pod 768 px nadpis (17 specov – rovnaké správanie: focus v paneli) |
| a-C4 | „Otvoriť <konfigurátor>“ so skokom na krok | každý konfigurátor zákazky, ktorý poznámka pravidla menuje (patrí tam, iba mimo súčtu, vypnutý, bez množstva); krok = prvá dlaždica cieľa, ktorej texty (názov, šablóna riadku, súčasti) spĺňajú požiadavku tým istým porovnaním ako pravidlo (`zodpoveda`), inak začiatok. Veta **pre všetky ciele** „Osadenie patrí do konfigurátora „Stavba – práca“.“ (bez „– doplňte položku / ich tam“ – aj na serveri, v Kontrole pred odoslaním a pre AI). Odkaz pod vetou cez šírku riadku; na telefóne odkaz (aj odkazy prepojení) panel zavrie | klasický cieľ položku má, ale veta je jedna; „doplňte ho / ju“ by potrebovalo rod; testy `lib/asistent/pohlad.test.ts`, `lib/ai/suvislosti.test.ts`, `lib/ai/moduly.db.test.ts` – nové znenie |
| b-A3 | zapnúť dlaždicu do miestnosti výskytu A, inak veta; ostať v Skladaní; neukázať, keď vec je | dlaždica: najprv tá, ktorej hlavný riadok / voľba je položka B, potom súčasť (`katalogyDlazdic`), skrytá a materiál z prác iba zapnutá; zapne ju panel Agent ako „Pridať prácu“ (veta s Vrátiť). Dlaždica zapnutá (súčasť vypnutá) alebo pohľad Tabuľka: „„RÁM PRE ZRKADLO“ je v dlaždici Kovový rám zrkadla – pridajte ju tam.“ + „Otvoriť“ na jej krok. Bez dlaždice pôvodná položka ako doteraz, ale v Skladaní ostane, veta „Pridaná položka: … – je medzi pôvodnými položkami.“ s Vrátiť. Ponuka sa neukáže, keď je zapnutá dlaždica s položkou B (aj s inou voľbou typu). Tichá veta „Konfigurátor nemá žiadne upozornenia …“ sa pri ponuke „Zvyčajne pridávate“ neukáže | kusy rámu = kusy zrkadla v miestnosti (rám ku každému zrkadlu) |

### Odchýlky pri stavbe – B3

Balík B3 (vetva `k23-b3`): konfigurátory a ceny v zákazke (a-B1, a-B2, a-B9, a-B10, a-C3, b-B2, b-C1, b-C2, b-C3,
Kontrola z a-A1).

| nález | zadanie | čo je postavené | prečo |
|---|---|---|---|
| a-B2 | pás iba pri miestnosti pridanej po výskyte – „podľa času vzniku miestnosti a výskytu alebo podľa poradia zmien“ | dáta čas vzniku výskytu nenesú: výskyt má náhodné UUID a žiadny čas, miestnosť na klientovi nemá `vytvorene` (iba v DB), poradie zmien je iba v AuditLogu po častiach. Rozhoduje preto tvar definície (`vyberyVzniku`): výskyt, ktorého miestnosti sú **presne** výber, s ktorým výskyt tej dlaždice vzniká (predvolené miestnosti dlaždice alebo výber výskytu rýchleho štartu) nad dnešnými miestnosťami, nič nezmeškal – dlažba v mokrých miestnostiach a Chodba bez pásu. Inak pravidlo k19 A5 ako doteraz (celý byt a nová miestnosť na konci; mokrá miestnosť pridaná po štarte „Kúpeľňa“ pás má) | čas by chcel nové pole vo voľbách alebo čítanie AuditLogu pri každej obrazovke; miestnosť zámerne vynechaná zo všetkých prác sa hlási ďalej (ako k19) |
| a-B10 | závislú kartu naviazať na nový výskyt toho istého kroku a dlaždice v tých istých miestnostiach, inak oznam s odkazom | previazanie (`operaciePreviazania`) vie starý výskyt iba z volieb pred zmenou: v tej istej dávke alebo po „Začať odznova“ v tej istej obrazovke (obrazovka si voľby spred neho pamätá) – štart potom karty 09 naviaže a oznam povie „… sa Dlažba a Obklad rátajú z nových plôch“ (jedna dávka, jedno Vrátiť). Po obnovení stránky sa nepreviaže nič (09 drží iba id zaniknutého výskytu) – oznam štartu aj „Začať odznova“ povie „V konfigurátore … sú bez plôch: …“. Odkaz „Otvoriť konfigurátor …“ je v páse nad krokmi 01 (`PasPlochInde`), ktorý ostáva, kým karty plochy nemajú – oznam má iba jednu akciu (Vrátiť) | výstup existujúcich zákaziek sa nemení: väzba sa mení iba v dávke, ktorú spustí rozpočtár, nikdy pri načítaní; previazanie bez známych miestností starého výskytu by potichu menilo iný konfigurátor |
| b-B2 | bod „N položiek má v cenníku inú cenu (±X €) · Načítať všetky“ v Kontrole a v paneli Agent | N = riadky zákazky s iným predajom / MJ, X = súčet zmien súm konfigurátorov (engine pred a po načítaní), iba konfigurátory v ponuke a rozpracovaná verzia s úpravami (`cenyCennikaZakazky` – odoslaná null). Cena „príklad“, ktorú cenník potvrdil bez zmeny sumy: „N položiek má v cenníku už skutočnú cenu namiesto „príklad““. Dnešný cenník sa načíta pri otvorení Ponuky. Panel Agent body Kontroly z pohľadu nepreberá (iba obrazovka Ponuka) – bod v paneli nie je | panel Agent je územie B2; doplniť ho je jedno volanie `nalezCien(nacitanieCien(…))` |
| b-C1 | oznam po načítaní menuje zmeny, bez zmeny „Ceny sú aktuálne – nič sa nezmenilo“ | „Načítať aktuálne ceny“ v ⋯ ide cestou `nacitanieCien` – bez zmeny sa nič neuloží a oznam je bez Vrátiť; „Ceny „príklad“ potvrdil cenník – suma sa nezmenila.“, keď sa zmenil iba príznak príkladu (k7 E2E upravený) | Vrátiť pri nezmenenej zákazke by vracalo nič |
| b-C3 | História nezapíše pole bez zmeny; nájsť, kde vzniká zápis | zápis vzniká v `lib/data/jadro/ukladanie.ts` (polia položky po `zmenenePolia`); vlastná prirážka riadku s predajom z cenníka sa po novom nákupe naozaj pohne o milióntiny (predaj zaokrúhlený na 4 miesta). AuditLog nezapíše číselné pole **generovaného** riadku, ktoré sa nezmenilo na presnosť Histórie (`hodnotaPola`); riadok sa uloží celý, ručné riadky ako doteraz | súbor mimo územia balíkov – zmena je jedna podmienka pri zápise |
| a-B9 | tichý bod „Klient má platné IČ DPH … · Zapnúť“ | iba slovenské IČ DPH („SK…“ – `jeSlovenskeIcDph`), firma zákazky platiteľ DPH a bez prenesenia; bod nebrzdí „Ponuka je pripravená“, je pod nálezmi bez bodky upozornenia; Zapnúť = `zmenaPrenesenia` s Vrátiť (hlásenie pri hlavičke) | prenesenie podľa § 69 ods. 12 sa týka tuzemského odberateľa |

### Odchýlky pri stavbe – B4

| č. | odchýlka od návrhu | prečo |
|---|---|---|
| b-A1 | Od dnes ide zmenená cena, keď je „Platí od“ zo súboru prázdne, **rovnaké alebo staršie** ako dátum dnešnej ceny (veta „V súbore je staršia cena (platí od …) – nahradí dnešnú.“). Dátum novší ako dnešná cena (aj v minulosti) a budúci platí ako doteraz (k21 B9); budúci sa porovná s cenou platnou k nemu. Dva existujúce testy importu (`import.db.test.ts` – 1. 1. 2026 a 1. 2. 2026) majú dátum 2099, aby ďalej overovali „iný dátum platí“ | inak by sa každý dodávateľský cenník s minulým dátumom tváril ako starý export; staršie ako dnešná cena je presne prípad starého exportu |
| b-B1 | Predaj pred a po je samostatné pole riadku náhľadu (`predaj`), nie ďalší riadok `rozdiel`; veta o stĺpci „Predaj / MJ“ je jedna pre celý súbor (najviac 3 riadky menom, ďalšie počtom), aj pri riadku bez zmeny ceny | `rozdiel` overujú existujúce testy; admin, ktorý zmenil iba predaj, sa tak dozvie, že sa nič nestane |
| b-B4 | Dávka = čas transakcie (`now()`, mikrosekundy) v AuditLogu + admin + operácie `cennik.cena` / `cennik.uprav` / `cennik.import` (`lib/data/sprava/vratenie.ts`), bez migrácie. „Vrátiť import“ vráti aj polia (kým majú hodnotu z importu), zmaže nové položky (použitú v zákazke archivuje) a nových dodávateľov – nielen ceny. „Vrátiť“ dostalo aj „Uložiť prirážku“. Vzorová zákazka sa medzi rozpracované nerátá. „Vrátiť import“ je vedľa riadku stavu (mimo `role=status`) | `katalog_cena` (zdroj, čas vzniku) by vrátil iba ceny, `ulozena_davka` patrí zákazke; AuditLog nesie starú hodnotu každého poľa aj id ceny. Inak by cenník po „Vrátiť import“ nebol ako pred ním. Text stavu ostáva jedna veta (overuje ho aj k21 B2) |
| b-A2 | Premenujú sa sekcie kroku, dlaždice aj súčasti aktívnej definície toho konfigurátora (nová revízia, ak ju používa zákazka). Slová väzby na zákazku (`kZakazke.obsah.sekcia` – začiatky slov sekcií iného konfigurátora) sa nemenia | sú to slová na hľadanie v inom konfigurátore, nie názov sekcie |
| b-A2, b-C9 | „v konfigurátore Stavba – práca“ píše existujúci `vKonfiguratore` (k20 C2): pri Stavbe „v Stavbe – práca“, inak „v konfigurátore Kovovýroba“; veta prijatia „zvyčajne aj“ je „V Stavbe – práca vám agent v Skladaní pripomenie …“ | zhoda s vetami krokov skriptov a Správy; „v Skladaní Kovovýroba“ by bolo opäť nesklonené |
| b-C9 | „v 3 z 3 ponúk **s položkou „Zrkadlo“**“ namiesto „so Zrkadlom“ | inštrumentál ľubovoľného názvu položky („RÁM PRE ZRKADLO“) sa nedá vyskloňovať; agent v paneli (B2) ostáva pri „(v 3 z 3 ponúk)“ – názov A je vo vete |
| b-B3 | Hlási sa iba parameter, ktorý účinok **mal a stratil** (porovnanie s uloženou dlaždicou); veta je aj počas úpravy v pätke panela („Upozornenie – uloží sa aj tak“), nielen po uložení. Bez otázky „Odobrať ho?“ | informačný parameter, ktorý nikdy nič nerátal, by inak hlásil stále; nič potvrdzovacie |
| b-C4 | Bez predvoľby je iba ikona nového rýchleho štartu (dlaždica ostáva). Ikony majú aj `title`. „Odtieň“ a „Vzorka“ pri bielej sa nerobili | mimo bodov zadania |
| b-C5 | „{volby}“ ostáva v poli textom (nie čip); pod poľom ľudsky, čo z neho bude, a živá ukážka tlačidla; keď chýba, veta a „Vrátiť názvy volieb“. Značka voľby v podmienke je výber zo značiek volieb parametra menom (`nazovZnacky`; mená značiek berú aj hlavný riadok a súčasti – „podlozka“ = Podložka); parameter bez značiek volieb ostáva pri poli. Nadpis „Naraz: – návrhy miestností“ nemenený | čip by bol nový prvok editora; najmenšia zmena |
| b-C6 | Ukážkový riadok = kód začínajúci „UKAZKA-“ (bez ohľadu na veľkosť písmen). Existujúci test vzoru: vzor bez úprav nepridá nič, s prepísanými kódmi pridá 2 položky ako doteraz | ten istý kód dáva vzor |
| b-C10 | Prirážka hlavičky sa ráta zo všetkých položiek konfigurátora na strane (nie z prvej sekcie); cenníková cena nerozhoduje | hlavička patrí konfigurátoru |
| E2E | `k16-sprava-podlaha` vyberie ikonu nového štartu, `k10-agent-sprava` overuje nové vety Zvyklostí | ikona je povinná, texty podľa b-C9 |

### Odchýlky pri stavbe – B1

Balík B1 (vetva `k23-b1`): a-A2, a-A3, a-B6, a-B7, a-C1, a-C5, b-C8 a štítok a-A1. Obchod `lib/store` (`zmeny`,
`ohlas`, `znacka`, `prevezmiStav`, `verziaRozpoctuId`), server action `lib/data/pritomnost.ts` (`nacitajStavZakazky`)
s čítaním histórie `lib/data/jadro/pritomnost.ts`, rám `components/ram` (`SynchronizaciaZakazky`, `PasUkladania` –
`RiadokUlozenia`, `OznamUkladania`, `PasUkladaniaSamostatny`, `stavZoServera`, `UpravovaliAj`, `bezUprav`).

| Nález | Rozhodnutie / zadanie | Ako je postavené | Prečo |
|---|---|---|---|
| a-A2 | stav ukladania pri spodnej lište | tichý riadok nad lištou: chyba „Neuložené (3) – bez pripojenia · Skúsiť znova“ (bez siete podľa `navigator.onLine`, inak „nepodarilo sa uložiť“), „Ukladá sa…“ iba keď ukladanie trvá dlhšie ako 1 s alebo ide po chybe, „Uložené“ 3 s po uložení toho, čo bolo vidno; bežné rýchle uloženie nič. Obrazovky bez lišty (Ponuka, Tabuľka) majú pás pri spodku okna, ktorý sa kreslí, iba keď má čo povedať. Chyba a konflikt už nie sú navrchu (`StavUkladania` drží iba pás verzie) | na telefóne bola veta navrchu mimo obrazovky; „Ukladá sa“ pri každom ťuku by blikalo |
| a-A2 | „Neuložené (N)“ | N = zmeny, ktoré čakajú: krok Vrátiť (písanie do jedného poľa je jedna zmena), Späť, Znova; aspoň 1, kým niečo čaká | počet dávok klame (rýchle zmeny tej istej bunky sa zlučujú), počet ťukov pri písaní tiež |
| a-A2 | samo-uloženie po `online` a návrate do karty | aj po návrate do karty (`visibilitychange`); `beforeunload` vždy, keď niečo čaká (aj počas bežného ukladania) | zadanie |
| a-A3 | čerstvý stav pri prechode a návrate | server action (nie `router.refresh`) pri zmene adresy a návrate do karty; obchod ho prevezme, iba keď nič nečaká a od žiadosti sa nič nezmenilo (`znacka`); prevzaté sú entity s inou verziou riadku. Pri prvom načítaní stránky iba ľudia (rozpočet je čerstvý). Keď by stránka teraz otvorila inú verziu tej istej zákazky alebo sa zmenil režim (odoslaná), rám sa načíta znova (`router.refresh`); voľba na inú zákazku (iná karta) nič nemení | celý `router.refresh` pri každom prechode by stránku načítal dvakrát a stará odpoveď by po uložení prepísala novší stav; iná zákazka by sa prepla pod rukou |
| a-A3 | Vrátiť po konflikte povie pravdu | konflikt dávky Vrátiť / Znova: „Vrátiť sa nedalo: položku „Závesné WC“ medzitým zmenil používateľ … Zobrazuje sa aktuálny stav.“; keď čerstvý stav zahodí kroky Vrátiť (entitu zmenil iný), oznam „… medzitým zmenil používateľ X. Zobrazuje sa aktuálny stav – vašu predošlú zmenu tam už Vrátiť nevráti.“ (meno = posledný iný z histórie) | Vrátiť nad cudzou zmenou by ju prepísalo; pravda skôr, než rozpočtár ťukne |
| a-A3 | „Zopakovať moju zmenu“, ak to obchod vie | **nie je** | `konfig.nastav` nahrádza celé voľby modulu – zopakovanie by prepísalo zmenu druhého aj v inej časti konfigurátora; bez nového mechanizmu (zlúčenie volieb) to obchod bezpečne nevie |
| a-A3 | text konfliktu | ostáva „… medzitým zmenil používateľ X 30. 11. 2026 o 22:05. Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila.“, „modul“ → „konfigurátor“, miestnosť menom („Miestnosť „WC“ …“ – predtým „Údaje“); oznam pri lište so „Zavrieť“, zanikne pri ďalšej zmene (predtým ostával do Zavrieť – test obchodu upravený) | veta už hovorí kto, čo, kedy a že sa neuložila; oznam pri lište je ten istý prvok ako „Nastavené … · Vrátiť“, ktorý ďalší čin nahradí |
| a-A3 | „Zákazku pred chvíľou upravoval aj <meno> (<konfigurátor>)“ | „… upravoval aj **používateľ** Kópia Admin (Elektroinštalácia)“, viac ľudí „… upravovali aj používatelia A (Výmery) a B“ (najviac traja, miesto ich poslednej zmeny: konfigurátor, Výmery, Ponuka pri DPH, údaje zákazky); pod názvom zákazky v bočnom paneli (od 1 024 px) a vlastným riadkom hornej lišty pod jej názvom (pod 1 024 px – v riadku s názvom by bol orezaný); zmeny bez človeka (import) sa nerátajú | sloveso nezávisí od rodu mena (ako hláška konfliktu); „hlavička zákazky“ = miesto s jej názvom na každej šírke |
| a-B6 | pri „uzamknutá“ ukáž „<meno> vytvoril verziu N · Otvoriť verziu N“ | oznam pri lište „Verziu 2 medzitým vytvoril používateľ E2E Admin – vaša posledná zmena sa neuložila. · Otvoriť verziu 2“; voľba v prehliadači sa pripne na otvorenú verziu (`aktivujZakazku(z, v)`) a rám sa obnoví – pás navrchu „… Zmeny sa robia v najnovšej verzii. · Otvoriť verziu 2 (rozpracovaná)“, Ponuka po prechode ukazuje hlavičku tej istej verzie; bez novšej „Verziu 1 medzitým odoslal klientovi používateľ … – vaša posledná zmena sa neuložila.“ a pás ponúkne „Vytvoriť novú verziu“. Ponuka, ktorej obchod drží inú verziu než stránka, kým sa rám obnoví, ukáže „Načítava sa verzia N…“ | bez pripnutia by obnovenie rámu potichu prepol do novej verzie; zadanie chce ponuku, nie prepnutie |
| a-B7 | „148 m – nemysleli ste 1,48 m? · Opraviť“ | „Dĺžka 148 m – nemysleli ste 1,48 m? · Opraviť“ (názov poľa navyše – pod riadkom môžu byť dve vety); návrh ÷ 100, inak ÷ 1 000 (mm), inak „148 000 m je nezvyčajne veľa – rozmery sú v metroch.“ bez Opraviť; Opraviť = jedna zmena s oznamom „Opravené: WC – dĺžka 1,48 m · Vrátiť“ pri lište; Čitateľ vetu vidí bez Opraviť. Hranice 15 m / 5 m sú zdôvodnené pri `HRANICE_ROZMERU` | 15 m dĺžky / šírky nemá ani veľká obývačka s kuchyňou, 5 m výšky ani podkrovie; každý zápis v cm (90 – 999) je nad tým |
| a-C1, b-C8 | náhľad bez Vrátiť a Agenta, svetlý | v prvom riadku iba Hľadať (`HlavickaRamu bezUprav`), otvorený panel Agent sa pri vstupe zavrie; dokument má `data-papier` – svetlé tokeny pod `[data-theme="dark"] [data-papier]` v `app/globals.css` (stráž `components/ponuka/papier.test.ts`), rám okolo ostáva tmavý | Hľadať nič nemení; panel otvorený z Ponuky by inak ostal nad papierom |
| a-C5 | jedno slovo, oznam Zapnuté · Vrátiť | „vypnutý“: Ponuka „07 Okná je vypnutý – položky ostávajú uložené.“, menu „Vypnúť“, „Vypnuté konfigurátory (N)“, „Zapnúť <názov>“; obrazovka „Tento konfigurátor je vypnutý“ a „Zapnúť“; oznam „Zapnuté: Okná · Vrátiť“ ide cez obchod (`ohlas`), lebo obrazovka sa po zapnutí zmení na konfigurátor. „… je späť v ponuke.“ v Ponuke ostáva | oznam obrazovky by so zmenou obrazovky zanikol |
| a-A1 | štítok a formulár Doplniť cenu | štítok „chýba nákup – bez neho sa riadok neráta“ pri každom riadku s predajnou cenou bez nákupu (`chybaNakup` v `lib/konfigurator/riadok.ts`, aj generovaný riadok); formulár (detail riadku) veta „Bez nákupu sa riadok do súčtu neráta – doplňte aj Nákup / MJ.“ pod poľami a ako popis poľa Nákup / MJ. V Tabuľke od 1 024 px skočí Doplniť cenu do bunky „Nákup za MJ“ riadku – vysvetlí to štítok v tom istom riadku; štítok sekcie Tabuľky ich ráta zvlášť „1 bez nákupu“ (nie „bez ceny“). Ponuka: oznam s Vrátiť po čine, ktorý server odmietol (verzia medzitým odoslaná), zmizne | výpočet sa nemení (R5); Kontrolu robí B3 – `chybaNakup` a `STITOK_CHYBA_NAKUP` sú pre ňu pripravené |

Mimo územia (najmenej, ako sa dalo): `app/globals.css` (svetlé tokeny papiera), `lib/konfigurator/riadok.ts` + test
(štítok a-A1), nový `lib/data/jadro/pritomnost.ts` (čítanie histórie k server action), očakávanie hlášky
v `lib/ai/konfigurator.db.test.ts` (hláška nesie dôvod) a existujúce E2E specy (to isté správanie na novom mieste
a s novými slovami – k13-svy, k14-zdravotechnika, k15-elektroinstalacia, k16-podlaha, k4-bezpecnost, k4-ponuka,
k4-skladanie, k13-integracie, k22-b3).

## 4. Nálezy prechodu očami a čo sa opraví

Plné znenie (čo rozpočtár / admin vidí, príčina `súbor:riadok`, snímky): `K23/p/NALEZY.md` (a-) a `K23/p2/NALEZY.md` (b-).

| č. | čo | rozhodnutie | balík |
|---|---|---|---|
| a-A1 | pevná predajná 15 € × 6 m² bez nákupu: „bez ceny“, mimo súčtu, v PDF „— —“ | výpočet bez zmeny; štítok a „Doplniť cenu“ (B1) a Kontrola (B3) povedia „chýba nákup“ (R5); XLSX riadok → R2 | B1 · B3 |
| a-A2 | bez signálu: hláška navrchu mimo obrazovky, po návrate siete nič, obnovenie zahodí zmeny | samo-uloženie po `online` a návrate do karty, `beforeunload`, stav pri lište (R3) | B1 |
| a-A3 | dvaja naraz: rôzne súčty, prvá zmena po zmene druhého zahodená bez viditeľnej vety | čerstvý stav pri prechode a návrate, konflikt ako oznam, „upravoval aj“ (R4) | B1 |
| a-B1 | 10 Svietidlá: „Textilné tienidlá 750 €“, „Difuzéry 170,70 €“ zapnuté, hoci sa nerátajú | súčasť s nesplnenou podmienkou sa v „Z čoho sa to skladá“ neukáže | B3 |
| a-B2 | po štarte „Kúpeľňa“ pás „Chodba zatiaľ nie je v: Dlažba“, hoci chodba bola od začiatku | pás iba pri miestnosti naozaj pridanej po výskyte | B3 |
| a-B3 | „Pridať prácu“ (nivelizácia) na celý byt, dlažba je iba v Kúpeľni a WC | do miestností výskytu, veta ich menuje (R6) | B2 |
| a-B4 | „zmeň batériu na podomietkovú“ trafí vlastnú položku „Bidet závesný s batériou“ | vlastná položka bez parametrov nie je cieľ „zmeň … na …“, keď iná dlaždica tú voľbu má | B2 |
| a-B5 | dvojťuk na Spustiť pridá vec dvakrát | po vykonanom príkaze bez AI pole prázdne, počas behu Spustiť nečinné | B2 |
| a-B6 | po novej verzii u druhého: hlavička „…/4“ a zároveň „odoslaná, vytvorte novú verziu“ | „Otvoriť verziu N“ podľa najnovšej verzie (R4) | B1 |
| a-B7 | „148“ (cm) vo Výmerách = 148 m bez upozornenia | tichá veta pri rozmere nad 15 m „nemysleli ste 1,48 m? · Opraviť“ | B1 |
| a-B8 | „Pridať položku“ zo súvislosti prepne telefón do Tabuľky so 7 poliami | v konfigurátore s dlaždicami vlastná položka konfigurátora s názvom (R6) | B2 |
| a-B9 | firme s platným SK IČ DPH ide 23 %, prenesenie nikto neponúkne | bod Kontroly „pri stavebných prácach sa zvyčajne prenáša · Zapnúť“; texty PDF → R2 | B3 |
| a-B10 | „Začať odznova“ v 01 + ten istý štart → 09 dlažba a obklad bez plôch (−1 325 €) potichu | karty naviazať na nový rovnaký výskyt, inak oznam povie, čo v inom konfigurátore ostalo bez plôch | B3 |
| a-C1 | Náhľad pre klienta má Vrátiť a Agenta – klient ťukne a ponuka sa zmení | v náhľade bez Vrátiť a Agenta (R9) | B1 |
| a-C2 | panel Agent pri 390 otvorí klávesnicu a zakryje Kontrolu | pod 768 px fokus na nadpis panela | B2 |
| a-C3 | „vlastná obklad“ | „vlastná voľba“ | B3 |
| a-C4 | „Dvere nemajú osadenie … doplňte položku tam“ bez „Otvoriť“ | „Otvoriť Stavbu – práca“ so skokom na krok, bez slova „položka“ | B2 |
| a-C5 | „vypnutý z ponuky“ / „v zákazke“ / „vypnutý“; „Zapnúť v zákazke“ bez oznamu a Vrátiť | jedno slovo, oznam „Zapnuté · Vrátiť“ | B1 |
| b-A1 | starý export cenníka: „Zmenené 0 · Bez zmeny 424“ – ceny sa nevrátia | porovnávať s dnešnou cenou (R8) | B4 |
| b-A2 | premenovaná sekcia ostane v kroku „Na záver“, PDF novej zákazky má staré meno a zlé poradie | premenovať aj v aktívnych definíciách, povedať kde (R8) | B4 |
| b-A3 | „Zvyčajne aj → Pridať“ pridá rám mimo dlaždíc, prepne na Tabuľku, dlaždica potom dá druhý (+388,64 €) | zapnúť dlaždicu alebo vetou, ostať v Skladaní, oznam s Vrátiť (R6) | B2 |
| b-B1 | import ticho zahodí „Predaj / MJ“ (650 → 638,40 €) | náhľad ukáže výsledný predaj a povie, že stĺpec sa neimportuje (R8) | B4 |
| b-B2 | zákazka sa o zmene cenníka nedozvie, „príklad – overte“ pri cene, ktorá už nie je príklad | bod Kontroly a panela „Načítať všetky“, štítok povie novú cenu (R7) | B3 |
| b-B3 | „Počíta sa: Vždy“ → prepínač „aj stropy“ nič nerobí, editor mlčí | veta pri uložení: parameter mení iba názov (R8) | B4 |
| b-B4 | uloženie ceny a import bez „Vrátiť“, bez „koho sa týka“ | Vrátiť pri cene aj importe, výsledok menuje rozpracované zákazky (R8) | B4 |
| b-C1 | „Ceny načítané“ bez rozpisu, aj keď sa nič nezmenilo | oznam menuje zmeny alebo „ceny sú aktuálne“ (R7) | B3 |
| b-C2 | porovnanie: „Režim ceny: prirážka modulu → vlastná prirážka“ pri vypnutých interných údajoch; „1 zmenené“ | `rezim` interné pole, skloňovanie | B3 |
| b-C3 | História „Vlastná prirážka 31,0 % → 31,0 %“ | pole bez zmeny sa nezapíše (R7) | B3 |
| b-C4 | nový rýchly štart: predvyplnený názov, predvolená ikona, „predvolená“ bez hodnoty, ikony „montazOkna“ | názov prázdny a povinný, ikona bez predvoľby, „predvolená (Biela)“, ikony ľudsky | B4 |
| b-C5 | Návrhy: „{volby}“, „Značka podlozka“, „kým nie je pridaná Soklové lišty“ | ľudské názvy značiek (`nazovZnacky`), vysvetlenie zástupného textu, gramatika | B4 |
| b-C6 | vzor importu sa dá naimportovať s 2 položkami „(ukážka)“ | ukážkové riadky náhľad vynechá s vetou | B4 |
| b-C7 | „Bez zmeny: 1 položka – ostanú, ako sú.“ | sloveso podľa čísla | B4 |
| b-C8 | tmavý náhľad pre klienta pod vetou „PDF vyzerá rovnako“ | náhľad dokumentu vždy svetlý (R9) | B1 |
| b-C9 | „51 položiek v Stavba – práca“, „Dôkaz: v 3 z 3 ponúk“, „nie je vybraná Kontajner“ | skloňovanie, „v 3 z 3 ponúk so Zrkadlom“, „dlaždica Kontajner“ | B4 |
| b-C10 | hlavička sekcie cenníka „predaj pri prirážke 20 %“ nad položkami s vlastnou prirážkou | „predaj podľa položky“ pri zmiešaných prirážkach | B4 |

**Pre zadávateľa (pribudne k otázkam k17, k19 – k22):**

- a-B9 – texty PDF a XLSX pri prenesení daňovej povinnosti; či je prenesenie pravidlom firmy pri platiteľovi DPH;
- a-A1 – či sa smie predávať bez nákupu (vlastná práca rozpočtára);
- bidet nie je v žiadnom konfigurátore;
- rebríkový radiátor do kúpeľne bez okna;
- b-B2 – či má „Vytvoriť novú verziu“ ponúknuť dnešné ceny;
- zámok zákazky alebo iba „upravoval aj“;
- rozpočtár (brat) ešte nemá v ostrej účet;
- fáza C: pôvodné položky (zákazky zo vzoru a staršie) bod „N položiek má v cenníku inú cenu“ nemajú a dnešnú cenu
  si nenačítajú inak než pridaním riadku znova – či majú dostať „Načítať“ aj ony.

## 5. Fáza C – šev balíkov a rozhodnutia záverečného agenta

Zlúčený stav (vetva `k23`, B1 – B4, HEAD e3b794e) prešiel ako celok: brány, šev balíkov v prehliadači nad testovacou DB
(kúpeľňová zákazka so 7 miestnosťami a 01 / 04 / 08 / 09 / 11, zvyklosť Zrkadlo → RÁM PRE ZRKADLO, klient firma so SK IČ
DPH; tri kópie VZOR – ceny, dvaja naraz, Čitateľ s odoslanou v1 a rozpracovanou v2; zákazka s 01 Kompletná a 09), dva
kontexty (rozpočtár 390 + admin 1 440), Správa (cena, import, import s premenovaním, sekcia), Čitateľ, pri 1 440, 1 024
(aj s panelom Agent) a 390 px, svetlý aj tmavý, a celá sada E2E pri troch šírkach. Opravené najmenšou zmenou:

| Šev | Čo | Prečo |
|---|---|---|
| 2 – bod cien v paneli (R7) | Ponuka prihlási do panela Agent časť „Ceny v zákazke“ (`BodCienVPaneli` v `KontrolaPonuky.tsx`) – tá istá veta `nalezCien(nacitanieCien(…))` a čin „Načítať všetky“; oznam s Vrátiť vo výsledku panela (`vykonajZmenu`), počet 1 na tlačidle Agent. Bod je v paneli raz; E2E `k23-b3` ho overí | B3 ho dal iba do Kontroly; R7 chce oba |
| 11 – odkazy do iného konfigurátora | pás `PasPlochInde` skočí na krok prvej karty bez plôch (`PlochyInde.krok`, `adresaKroku`) – ako súvislosti (a-C4) a k22 B6; text je pri všetkých ten istý (`otvorit`) | pás viedol na začiatok konfigurátora |
| 10 – zvyklosti jedny slová | riadok „Zvyčajne aj“ v paneli s úvodzovkami „…“ ako návrh a pravidlo v Správe → Zvyklosti: K „Zrkadlo“ zvyčajne pridávate „RÁM PRE ZRKADLO“ (v 5 zo 6 ponúk). | panel mal ‚…‘, Správa „…“ |
| 13 – chýba nákup jedným zdrojom | `vetaChybaNakup` v `lib/konfigurator/riadok.ts` zo `STITOK_CHYBA_NAKUP`; `lib/pohlady/ponuka.ts` ju aj `chybaNakup` preberá – štítok „chýba nákup – bez neho sa riadok neráta“ a Kontrola „1 položke chýba nákup – bez neho sa riadok neráta“ | B3 mal vlastnú vetu a vlastné pravidlo |
| 13 – veta konfliktu | „… Zobrazuje sa aktuálny stav, vaša posledná zmena sa neuložila. Ak ju ešte chcete, spravte ju znova.“ (`textKonfliktu`) | „Zopakovať moju zmenu“ nie je – veta nepovedala, čo urobiť |
| 13 – zastaraný komentár | „Vypnuté z ponuky“ → „Vypnuté konfigurátory“ (`lib/pohlady/ponuka.ts`, `components/ui/Rozbalenie.tsx`) | a-C5 |
| 4 – Vrátiť import, použitá nová položka | `vratDavkuCennikaDb`: zákazka, ktorá medzitým použila **novú** položku importu, nie je medzi „… si novú cenu medzitým načítala a nechá si ju“ – povie to veta „1 nová položka je už v zákazke – ostala archivovaná.“ (DB test `lib/data/sprava/k23.db.test.ts`) | veta tvrdila, že zákazka si novú cenu načítala, hoci použila novú položku |
| 4 – História Vrátiť | operácia `cennik.vratit` má v Histórii zmien popis „Vrátená zmena cenníka“ | bola „Zmena – Položka cenníka“ |

**Overené bez zmeny:**

- **1 – Ponuka a Kontrola (B1 × B3):** nálezy aj tichý bod prenesenia („Klient má platné IČ DPH – pri stavebných prácach sa
  zvyčajne uplatní prenesenie daňovej povinnosti. · Zapnúť“) sa ukážu; Zapnúť → „Prenesenie daňovej povinnosti je zapnuté
  – daň odvedie odberateľ. · Vrátiť“, DPH 0 %, Vrátiť → bod späť; „Načítať všetky“ → „Nové ceny: Zrkadlo 102,52 → 132,00 €
  (+29,48 €). · Vrátiť“; náhľad pre klienta (1 440 tmavý) bez bodov, Vrátiť a Agenta, papier svetlý. Jedno slovo
  „vypnutý“: „11 Dvere je vypnutý – položky ostávajú uložené. · Vrátiť“, „Vypnuté konfigurátory (1)“, „Tento konfigurátor
  je vypnutý“ · Zapnúť → „Zapnuté: Dvere · Vrátiť“.
- **3 – Vrátenie ceny × Načítať všetky:** admin 93,20 → 150 €, rozpočtár (390) Načítať všetky (+62,48 €), admin Vrátiť →
  „Nová cena je vrátená – platí doterajšia. C Kúpeľňa na stavbe si novú cenu medzitým načítala a nechá si ju.“; Ponuka
  rozpočtára potom „1 položka má v cenníku inú cenu (-33,00 €).“ – hovoria zhodne.
- **4 – Vrátiť import:** import s novou položkou → rozpočtár ju pridal ako vlastnú položku z cenníka v 08 → „Vrátiť import“
  → „Import je vrátený – cenník je ako pred ním. 1 nová položka je už v zákazke – ostala archivovaná.“ (po oprave vyššie
  bez „… si novú cenu medzitým načítala“); riadok zákazky
  ostal (30,00 €, súčet 1 173,28 € aj po obnovení), položka iba archivovaná. „Vrátiť import“ je iba vo výsledku hneď po
  importe (po zatvorení a obnovení 0 tlačidiel). Import s premenovaním („Premenovať „C Lišta hliníková“ na „C Lišta
  hliníková eloxovaná“?“) → Vrátiť import vráti názov aj cenu (10 €).
- **5 – premenovanie sekcie × otvorená zákazka:** rozpočtár mal otvorenú zákazku s 01 Kompletná, admin premenoval „Ostatné
  práce“ → „Upratovanie a doprava“ („… v Stavbe – práca v kroku Na záver.“); v otvorenej zákazke krok Na záver, zmena
  dlaždice a Vrátiť, Ponuka a PDF (pdftotext – „Ostatné práce“) bez chyby; nová zákazka s novým menom a poradím – E2E
  `k23-b4` (b-A2).
- **6 – Pridať položku × formulár × štítok:** 390 – „Sprchový kút nemá hydroizoláciu“ → „Pridať položku“ → panel sa zavrie,
  krok Obklady, formulár s názvom „Hydroizolácia sprchového kúta“ (focus v názve) → m², 15 € → „Pridaná práca: … ·
  Vrátiť“, riadok 1 m² × 15,00 € sa ráta (Spolu +15 €). Tabuľka (390 a 1 440): „pevná predajná cena · chýba nákup – bez
  neho sa riadok neráta · Doplniť cenu“, sekcia „1 bez nákupu“, Kontrola „01 Stavba – práca: 4 položky bez ceny · 1 položke
  chýba nákup – bez neho sa riadok neráta“.
- **7 – čerstvý stav × previazanie plôch:** 01 „Začať odznova“ → oznam „Všetko odobraté. V konfigurátore Batérie / sanita /
  obklad / dlažba / radiátory sú bez plôch: Dlažba a Obklad. · Vrátiť“ + pás; návrat do karty (čerstvý stav) oznam
  nechá; štart Kúpeľňa → „… sa Dlažba a Obklad rátajú z nových plôch.“, pás zmizne; ďalší návrat do karty oznam nechá;
  Vrátiť vráti štart aj previazanie (pás späť); „Otvoriť konfigurátor …“ vedie do 09.
- **8 – bez siete × hromadné činy:** 08 „Zvyčajne aj → Pridať“ offline → „Pridané: Kovový rám zrkadla – Kúpeľňa, WC.“,
  lišta „Neuložené (1) – bez pripojenia · Skúsiť znova“, po `online` uložené samo, RÁM raz (2 ks). Ponuka „Načítať všetky“
  offline → oznam s Vrátiť, pás „Neuložené (1) – bez pripojenia“, po návrate siete uložené, bod zmizol, cena v DB raz.
- **12 – Čitateľ:** v2 Výmery „Dĺžka 148 m – nemysleli ste 1,48 m?“ bez Opraviť; Ponuka bez Načítať všetky, Zapnúť
  a tichého bodu („Na doplnenie:“ · Ukázať); panel Agent v 01 bez Pridať prácu / Pridať položku (iba odkaz Otvoriť).
- **13 – Vrátiť po konflikte:** všetky oznamy s vlastným Vrátiť (Pridaná práca, Zvyčajne aj v paneli, Načítané ceny v Ponuke
  aj v ⋯ konfigurátora, previazanie po „Začať odznova“, Opravené rozmer) idú cez `Obchod.spat()` – ich Vrátiť je krok späť,
  kým je ich krok posledný; žiadny nemá vlastnú spätnú operáciu. Dva kontexty: „Nové ceny … · Vrátiť“ v Ponuke po tom, čo
  admin agentom pridal zrkadlo do WC → „Vrátiť sa nedalo: položku „Zrkadlo – Kúpeľňa, WC“ medzitým zmenil používateľ E2E
  Admin … Zobrazuje sa aktuálny stav.“, zmena admina ostala; „Pridaná práca: Hydroizolácia … · Vrátiť“ v 01 po „pridaj
  priečky“ admina → „Vrátiť sa nedalo: konfigurátor „Stavba – práca“ medzitým zmenil …“, priečky aj hydroizolácia ostali.
  Selektor: žiadny spec nečaká hlášku na `[data-rz="ukladanie"]` (je to už iba pás verzie – texty „… iba na čítanie“,
  „Zmeny sa robia v najnovšej verzii.“).

**Ostalo vedome (známe hranice):**

- **9 – dvaja naraz × bod cien:** po zmene ceny adminom ukáže rozpočtárovi Ponuka nový bod **po prechode** na inú obrazovku
  a späť (Ponuka načíta cenník pri otvorení); po **samom návrate do karty** ostane bod z času otvorenia (čerstvý stav B1
  nesie rozpočet, nie cenník) – obnovenie celej stránky pri návrate do karty by išlo proti R4 (rám sa obnovuje iba pri inej
  verzii).
- Bod cien pozná iba riadky z dlaždíc (snímka cien konfigurátora). Pôvodné položky (zákazky zo vzoru, staršie zákazky) bod
  nemajú, hoci ich veta pri uložení ceny v Správe ráta medzi „… si doterajšiu cenu nechajú, kým ju rozpočtár nenačíta“ –
  načítať ju pre pôvodnú položku nejde (pridať znova). Pre zadávateľa (pribudne k otázkam).
- Safari na iOS `beforeunload` pri zatvorení karty spoľahlivo nevolá – chráni iba samo-uloženie po návrate (R3: fronta
  zmien, ktorá prežije zatvorenie, sa nerobí).
- „Zopakovať moju zmenu“ nie je (B1 – voľby konfigurátora sa ukladajú celé); veta konfliktu povie „spravte ju znova“.
- „Pridaná práca: Priečky (Búranie).“ (príkaz „pridaj <práca>“, kolo k11) má krok v zátvorke, „Pridať prácu“ zo súvislosti
  nie (B2 a-B3) – dve cesty, dve vety.

**Merania:** pozri `docs/ODCHYLKY.md` „Kolo k23“.
