# Nasadenie a prevádzka – MacGuyver

Aplikácia beží na **https://macguyver.napadovo.sk** na serveri `panel.obrazkovo.store` (46.224.112.15). Server je zdieľaný s ďalšími ostrými webmi (ESPRO, Drevessio a iné), preto je nasadenie urobené tak, aby sa ich nedotklo.

Všetky príkazy sa spúšťajú ako `root` z koreňa repozitára `/home/obrazkovo/MacGuyver`.

## 1. Ako to beží

| Vrstva | Riešenie |
|---|---|
| Doména a HTTPS | web doména v Hestii (používateľ `obrazkovo`), nginx šablóna `macguyver`, certifikát Let's Encrypt (obnovuje Hestia), vynútené HTTPS a HSTS |
| Aplikácia | Next.js (standalone) ako systemd služba `macguyver@<slot>` pod používateľom `macguyver`, iba na `127.0.0.1` |
| Sloty | `a` = port 3310, `b` = port 3311 (beží vždy jeden, pri nasadení sa striedajú), `test` = port 3319 (skúšky) |
| Databáza | PostgreSQL 16 na localhoste, databáza `macguyver`, rola `macguyver` (limit 40 spojení) |
| PDF | Chromium z `/srv/macguyver/browsers` spúšťaný aplikáciou na požiadanie v pieskovisku |
| Tajomstvá | `/home/obrazkovo/MacGuyver/.env` (práva 600, mimo gitu); číta ich systemd pri štarte služby |

Priečinky v `/srv/macguyver`:

| Cesta | Obsah |
|---|---|
| `releases/<čas>-<verzia>/` | vydania (posledných 5) |
| `sloty/a`, `sloty/b`, `sloty/test` | odkazy na vydanie, ktoré v slote beží; `sloty/*.env` = port slotu |
| `aktivny-slot` | ktorý slot práve obsluhuje doménu |
| `shared/` | jediné miesto, kam smie aplikácia zapisovať (nahraté súbory, dočasný domov) |
| `browsers/` | Chromium pre PDF a testy |
| `zalohy/` | zálohy databázy (iba root) |
| `wt/` | pracovné kópie repozitára pri vývoji |

## 2. Čo sa na serveri zmenilo

1. **Hestia:** pridaná web doména `macguyver.napadovo.sk` (bez aliasov), vlastná proxy šablóna `macguyver.tpl` / `macguyver.stpl` v `/usr/local/hestia/data/templates/web/nginx/` (zdroj: `deploy/hestia/`), certifikát Let's Encrypt, vynútené HTTPS, HSTS, stránka údržby `udrzba.html` v koreni domény.
2. **Používateľ a priečinky:** systémový používateľ `macguyver` (bez prihlásenia) a `/srv/macguyver`.
3. **PostgreSQL:** rola `macguyver`, databázy `macguyver` (ostrá) a testovacie `macguyver_test`, `macguyver_hub_test`, `macguyver_stavba_test`, `macguyver_w3_test`, `macguyver_w4_test`.
4. **systemd:** `/etc/systemd/system/macguyver@.service` (zdroj: `deploy/systemd/`).
5. **cron a logrotate:** `/etc/cron.d/macguyver-zaloha`, `/etc/logrotate.d/macguyver` (zdroj: `deploy/cron/`, `deploy/logrotate/`).

6. **fail2ban** (12. 11. 2026): v `/etc/fail2ban/jail.d/drevessio.conf` je vypnutý jail `drevessio-auth`. Sledoval log domény `pro100.napadovo.sk`, ktorá už v Hestii nie je, a fail2ban kvôli chýbajúcemu logu od 3. 11. 2026 vôbec neštartoval. Pôvodný súbor je vedľa ako `drevessio.conf.pred-20261112`. Po vypnutí beží 7 jailov Hestie (SSH, pošta, FTP, panel, phpMyAdmin, recidive).
7. **Druhý disk:** priečinok `/mnt/espro-data/zalohy-macguyver` (iba root) s kópiou nočných záloh.

Nič iné sa nemenilo. Oproti pôvodnému zadaniu sa **zámerne nerobilo**: Docker a Caddy (porty 80 a 443 drží nginx Hestie), ufw (firewall spravuje Hestia), vypnutie root SSH a hesiel, zmena časového pásma servera (ostáva UTC; aplikácia počíta v `Europe/Bratislava`), používateľ `deploy`. Dôvod: zásahy do celého servera by ohrozili ostatné weby.

Kontrola, že ostatné weby odpovedajú (spúšťa ju aj nasadenie pred sebou a po sebe):

```bash
scripts/server/kontrola-webov.sh
```

## 3. Aktualizácia aplikácie

```bash
scripts/deploy.sh
```

Skript nasadzuje vetvu `main` (strom musí byť čistý) a robí postupne: kontrolu ostatných webov → inštaláciu závislostí → typecheck, lint, testy → build → nové vydanie → **zálohu databázy** (`zalohy/pred-nasadenim-…`, posledných 10) → migrácie → seed vzorovej zákazky (iba ak chýba) → naplnenie Správy (`db:napln-spravu` – doplní iba chýbajúce) → štart v druhom slote → kontrolu `/api/zdravie` so správnou verziou → prepnutie a zastavenie starého slotu → upratanie starých vydaní → kontrolu ostatných webov.

**Kolo k3 (zostavy a obrázky):** migrácie **0010** (tabuľky `zostava`, `zostava_polozka`) a **0011** (tabuľka
`obrazok_cennika`, stĺpec `katalog_polozka.obrazok_id`) iba pridávajú – existujúce dáta sa nemenia. Naplnenie Správy
pri prvom nasadení vloží **6 úvodných zostáv** (Maľovanie bytu, Pokládka podláh, Laminátová podlaha – materiál, WC
závesné – komplet, Umývadlo s podomietkovou batériou, Vypínač – komplet); každú iba raz – zmazaná alebo upravená sa
ďalším nasadením nevráti (návod pre administrátora hovorí, čo v nich skontrolovať). Návrat na vydanie pred k3 databázu
obnovovať netreba (staré vydanie nové tabuľky iba nevidí); položku cenníka, ktorá je v zostave, však staré vydanie
nezmaže (cudzí kľúč) – archivácia funguje.

**Kolo k4 (Koncept 3 – sprievodca krok za krokom):** nové rozhranie celej aplikácie a migrácia **0012**
(`0012_predvybrane_konfiguratory.sql`). Migrácia mení iba predvolenú hodnotu stĺpca
`nastavenie_modulu.predvolene_zapnuty` na `false` a jednorazovo nastaví všetky existujúce riadky tohto stĺpca na
`false` (`UPDATE nastavenie_modulu SET predvolene_zapnuty = false WHERE predvolene_zapnuty`) + komentár stĺpca.
Zákazky, ich konfigurátory, položky ani iné nastavenia sa nemenia; zákazka zo vzoru, z Excelu a zo sprievodcu má
konfigurátory podľa obsahu. Čo uvidí používateľ po nasadení:
- Zákazky ako zoznam riadkov; klik na zákazku s položkami otvorí **Ponuku** (kde pokračovať), prázdnu krok 1;
  **Nová zákazka** je krátky dialóg (názov, klient, adresa), ostatné spôsoby pod „Iný spôsob založenia“.
- Zákazka má štyri kroky (Konfigurátory · Výmery · Skladanie · Ponuka) s pásom hore a lištou Späť / Ďalej dole;
  rozcestník s 3D maketou, Zhrnutie (`/zhrnutie` trvalo presmeruje na `/ponuka`) a tri pohľady konfigurátora zanikli
  (Tabuľka ostáva v ponuke ⋯).
- Nová prázdna zákazka má v kroku 1 **nič vybrané** – nastavenie v Správe sa volá „Predvybraný v novej zákazke“ a po
  migrácii nie je predvybraný žiadny konfigurátor (administrátor si ho môže zapnúť tým, ktoré chce mať predvybrané).
- Náklad, prirážka a zisk sa ukážu až po zapnutí „Zobraziť náklad a zisk“ (voľba v prehliadači, platí v celej
  aplikácii).
- Nový vzhľad (biele pozadie, písmo Inter, čierna a modrá, bez farieb skupín a tieňov), Správa s menu v troch
  skupinách a nastavením konfigurátora v záložkách. V aplikácii autentifikátora pribudne nový záznam 2FA pod názvom
  „MacGuyver“ (existujúce záznamy „Rozpočet“ fungujú ďalej – kód sa neoveruje podľa názvu).
Návrat na vydanie pred k4: staré vydanie s migráciou 0012 funguje (stĺpec ostáva), iba nová prázdna zákazka v ňom
začne bez zapnutých konfigurátorov; ak to vadí, administrátor v starej Správe zapne „Zapnutý v novej zákazke“, databázu
obnovovať netreba. (Písmo Inter a vzhľad opísaný vyššie nahradilo kolo k5.)

**Kolo k5 (Vzhľad B – profesionálny nástroj s bočným panelom, `docs/VZHLAD-B.md`):** mení sa iba rozhranie. **Bez
migrácie** (posledná ostáva 0012), bez novej premennej v `.env` a bez novej závislosti. Písmo Manrope je v repozitári
(`app/pisma`) a build ho pribalí do `/_next/static` – aplikácia nevolá cudzie domény (CSP sa nemení). Čo uvidí
používateľ po nasadení:
- Vľavo tmavý bočný panel namiesto hornej lišty: mimo zákazky Zákazky a Správa (s obrazovkami Správy v troch
  skupinách), v zákazke štyri kroky, vybrané konfigurátory so sumou, dole Zákazka spolu a ponuka účtu. Pod 1 024 px
  tmavá horná lišta s tlačidlom ponuky (zásuvka) a pásom krokov. Vrátiť zmenu, Hľadať a v skladaní Asistent sú
  v prvom riadku obsahu.
- Skladanie: nadpis = názov konfigurátora, záložky sekcií a tabuľka položiek so zaškrtnutím, poľom množstva
  a ceruzkou Upraviť (karty položiek a prehľad krokov zanikli); dole „Ďalej: <čo nasleduje>“.
- Zákazky, Ponuka, Údaje zákazky a Správa ako tabuľky a boxy; Jednotky a miestnosti ako záložky. Písmo Manrope,
  plocha `#F6F7FB`, akcent `#5B5BF0`. PDF ponuky vyzerá ako doteraz.
Návrat na vydanie pred k5: `scripts/navrat.sh <vydanie>` – databázu obnovovať netreba (k5 ju nemení).

Nasadenie je bez výpadku: nginx má oba porty a na zastavený slot dostane „connection refused“, takže požiadavku hneď pošle na druhý. Ak nové vydanie nenabehne, starý slot beží ďalej a skript skončí chybou.

| Príkaz | Kedy |
|---|---|
| `scripts/deploy.sh --skuska` | skúška celého postupu v slote `test`, bez migrácií a bez prepnutia |
| `scripts/deploy.sh --bez-kontrol` | núdzové nasadenie bez typechecku, lintu a testov |
| `scripts/server/overenie-vydania.sh [testy]` | spustí práve bežiace vydanie v slote `test` nad **testovacou** databázou a pustí naň E2E testy |
| `scripts/navrat.sh` | vypíše vydania na serveri |
| `scripts/navrat.sh <vydanie>` | návrat k staršiemu vydaniu bez výpadku |

Návrat nemení databázu. Ak nové vydanie prinieslo migráciu, ktorú staré nepozná, obnov aj databázu zo zálohy pred nasadením (časť 5).

Prvé nasadenie na čistej databáze navyše potrebuje admina (heslo sa vypíše raz a pri prvom prihlásení sa musí zmeniť):

```bash
export PATH=/opt/node22/bin:$PATH
corepack pnpm vytvor-admina <e-mail> "<Meno Priezvisko>"
```

**Kolo k9 (viac firiem, ktoré vystavujú ponuku, a overenie IČ DPH vo VIES):** migrácia **0014**
(`0014_firmy_a_vies.sql`). Čo robí s existujúcimi dátami:
- založí tabuľku `firma` a z riadku `nastavenia` (údaje firmy, logo, úvod, záver a platnosť ponuky – v ostrej DB sú dnes
  prázdne) vytvorí **prvú firmu**, označí ju predvolenou a zapíše do Histórie zmien „Firma z doterajších Nastavení“;
- všetkým zákazkám priradí túto firmu (`zakazka.firma_id`, NOT NULL, predvolená hodnota = funkcia
  `predvolena_firma_id()`); verzie riadkov zákaziek sa nemenia;
- dodávateľom pridá prázdne DIČ, IČ DPH a adresu, klientom zákaziek prázdne IČO, DIČ a IČ DPH (bez overenia VIES);
- stĺpce `nastavenia.firma_*` a `ponuka_*` **nemaže** (zastarané – aplikácia ich už nepoužíva; číta ich predošlé
  vydanie), odoslané verzie so snímkou nemení.

Po nasadení: Správa → **Firmy a ponuka** (s jednou firmou vyzerá ako doterajšia „Firma a ponuka“), výber firmy pri
zákazke sa ukáže až pri dvoch aktívnych firmách. „Overiť vo VIES“ volá zo servera oficiálne REST rozhranie Európskej
komisie `https://ec.europa.eu/taxation_customs/vies/rest-api/…` (bez kľúča, časový limit 8 s) – server potrebuje
**odchádzajúce HTTPS spojenie na ec.europa.eu** (ako na api.anthropic.com pre AI; systemd jednotka ho neobmedzuje).
Prehliadač ec.europa.eu nevolá (CSP sa nemení). Bez novej premennej v `.env` a bez novej závislosti; `VIES_MOCK_SUBOR`
sa v ostrej prevádzke **nenastavuje** (iba testy a skúšobný slot `scripts/server/overenie-vydania.sh`).
Návrat na vydanie pred k9: `scripts/navrat.sh <vydanie>` funguje bez obnovy databázy – staré vydanie nové tabuľky
a stĺpce nevidí, zákazky zakladá s predvolenou firmou (predvolená hodnota v DB) a ponuku kreslí z `nastavenia.firma_*`
(údaje z času pred k9; zmeny firiem urobené v k9 neuvidí). Ak by bolo treba vrátiť aj dáta, obnov databázu zo zálohy
pred nasadením (časť 5).

**Kolo k16 (konfigurátor 05 Podlaha, `docs/KONFIGURATOR-PODLAHA.md`):** **bez migrácie** (posledná ostáva 0017), bez
novej premennej v `.env` a bez novej závislosti. Naplnenie Správy (`db:napln-spravu`) pri prvom nasadení:
- založí definíciu konfigurátora **Podlaha** (iba keď Podlaha definíciu ešte nemá) – 2 kroky, 4 dlaždice, 3 rýchle
  štarty, odporúčanie „Pridať všetky tri“ a prepojenie na plávajúcu podlahu v Stavbe – práca;
- pridá **2 položky cenníka** s cenou „príklad“ (Podlaha vinylová SPC, klik sys. 24 / 28,80 €; Podlaha drevená
  trojvrstvová 41 / 49,20 €) – firma ich má overiť (Kontrola pred odoslaním na ne upozorní);
- 4 existujúcim položkám podlahy (laminát, podložka, soklová lišta, prechodová lišta) zapíše **vlastnú prirážku** tak,
  aby predaj ostal ako v cenníku (29,87 · 26,6 · 31 · 26,5 %);
- existujúce ceny, položky, názvy, MJ, údaje ani prirážky firmy neprepíše, zákazky nemení; druhé naplnenie nič
  nezmení. Chybné prepojenie (Stavba – práca bez plávajúcej podlahy) sa vynechá s hlásením v logu nasadenia.

Čo uvidí používateľ po nasadení:
- Podlaha v zákazke je karta podláh z cenníka (Laminát HOME Classic, Vinyl SPC, Drevená trojvrstvová, „+ Iná
  podlaha“), miestnosti s plochou, rezerva na prerez a krok **Podložka a lišty** (podložka v baleniach – predpoklad
  15 m² v balení, soklové a prechodové lišty sa dopočítajú). Návod: `docs/moduly/navod.md` §4a5.
- Zákazka, ktorá mala v Podlahe ručné položky (vzorová: 3 položky, 898,59 €), ich má v rozpočte v skupine **Pôvodné
  položky (N)** – suma sa nemení, kým ich rozpočtár neodoberie.
- Krok **Výmery** už nepýta „Podlaha – laminát“ (zákazka, ktorá výmeru má, ju má ďalej). **Zostavy Podlahy**
  (napr. „Laminátová podlaha – materiál“) ostávajú v Správe, v Skladaní Podlahy sa však nedajú použiť; administrátor ich
  môže deaktivovať.
- Administrátor: Správa → Konfigurátory → Podlaha → Dlaždice a voľby – karty výrobkov a „+ Podlaha z cenníka“, v Cenníku
  pri položke podlahy odkaz „Ponúknuť v konfigurátore“; zo zákazky „Uložiť do Správy“ (m² v balení, rezerva a dĺžka
  lišty, cena, vlastná podlaha).
Návrat na vydanie pred k16: staršie vydanie má prísne schémy definície a nové polia definície Podlahy nepozná – návrat
bez obnovy databázy som neoveroval; bezpečné je obnoviť databázu zo zálohy pred nasadením (časť 5).

**Kolo k17 (konfigurátory 06 – 18 naraz, `docs/KOLO-K17.md`):** **bez migrácie** (posledná ostáva 0017), bez novej
premennej v `.env` a bez novej závislosti. Naplnenie Správy (`db:napln-spravu`) pri prvom nasadení po 01 – 05 v tej
istej transakcii naplní **register naplnení** (`lib/data/jadro/naplnenie/register.ts`) – 13 definícií, každú iba
konfigurátoru, ktorý ešte **nemá žiadnu revíziu** definície:
- **revízia 1** definície 06 Kamenárstvo, 07 Okná, 08 Kovovýroba, 09 Batérie / sanita / obklad / dlažba / radiátory,
  10 Svietidlá, 11 Dvere, 12 Drez, batéria a vybavenie kuchyne, 13 Vstavaný nábytok, 14 Elektrospotrebiče,
  15 Čalúnenie, 16 Mobiliár, 17 Klimatizácie, 18 Režijné náklady a `nastavenie_modulu.definicia_id`;
- **nové položky cenníka** (nad testovacou DB so vzorom 44: 06 5 · 07 5 · 08 1 · 09 11 · 10 3 · 11 1 · 12 3 · 13 5 ·
  14 3 · 15 2 · 17 5) s cenou **„príklad“** (48 cien vrátane existujúcich položiek bez záznamu ceny – 09 jolly
  a revízne dvierka, 17 šesť prác) alebo s **cenou firmy** z Excelu (09: 4 obnovené položky, zdroj `import`); firma ich
  má overiť (Kontrola pred odoslaním na „príklad“ upozorní, Cenník má štítok „príklad“);
- **vlastnú prirážku** existujúcim položkám konfigurátorov s predajom z cenníka iba tam, kde je `null`, tak, aby predaj
  ostal (nad vzorom 62: 07 5 · 08 1 · 09 36 · 10 4 · 11 7 · 13 1 · 14 4 · 15 1 · 16 3);
- šablóne miestnosti **„Spálňa“ značku `spalna`** (iba pridá);
- existujúce ceny, položky, názvy, MJ, údaje ani zákazky nemení (staré položky, ktoré nové nahrádzajú – 09 „Obklad“,
  „Súprava kotviaca“, 10 „LED pás kúpeľňa / izba“ v ks – ostávajú aktívne); chybná definícia = celé naplnenie sa vráti
  a nasadenie zastaví; krížový odkaz, ktorý so zdrojmi neprejde (napr. odporúčanie 12 z linky 13), sa vynechá s riadkom
  „POZOR“ v logu. Druhé naplnenie: „Nič nebolo treba doplniť.“ Čísla na ostrej databáze sa môžu líšiť (iný cenník) –
  generálka nad kópiou ostrej ich ukáže.

Čo uvidí používateľ po nasadení:
- V novej zákazke je všetkých 18 konfigurátorov dynamických: rýchle štarty, dlaždice, karty, veci po miestnostiach,
  pásy návrhov z iných konfigurátorov (04 → 10, 03 → 09 / 12 / 14, 01 → 09 / 07 / 11, 13 → 06 / 12) a réžia
  **„Podľa zákazky“** v hodinách. Nová zákazka zo šablón má značky `chodba`, `wc`, `spalna`; staršie zákazky nie (štarty
  to povedia vetou alebo miestnosť vynechajú – K3).
- Zákazka, ktorá mala v 06 – 18 ručné položky (vzorová, existujúce zákazky), ich má v rozpočte v skupine **Pôvodné
  položky (N)** – suma zákazky sa nasadením nemení (K11; skorá generálka koordinátora: 66 314,76 € pred aj po štarte
  a Vrátiť vo všetkých 13).
- Zostavy 06 – 18 ostávajú v Správe, v Skladaní dynamického konfigurátora sa nepoužijú (ako 01 – 05).
- Administrátor: Správa → Konfigurátory → <konfigurátor> → Dlaždice a voľby s poliami kola k17 (`docs/sprava-rozhranie.md`
  „Kolo k17“); zo zákazky „Uložiť do Správy“ aj pri číslach s násobkom (žľab na trase).

**Návrat na vydanie pred k17 (`a4cc3a3`, slot so starým vydaním):** staré vydanie má prísne schémy definície a **nové
definície 06 – 18 neprečíta** (ako presne by zlyhalo, sa neoverovalo) – `scripts/navrat.sh <vydanie>` treba spojiť
s **obnovou zálohy databázy pred nasadením** (`pred-nasadenim-…-<verzia k17>.dump`, časť 5: zastaviť sloty,
`scripts/obnova.sh --naostro …`, spustiť aktívny slot). Zmeny zákaziek urobené po nasadení k17 sa tým stratia.

Čo overiť po nasadení: v logu nasadenia 13 riadkov „definícia konfigurátora NN …: revízia 1 (…)“ a žiadny nečakaný
„POZOR“; Správa → Konfigurátory – všetkých 18 otvorí Dlaždice a voľby; nová zákazka zo šablón – v každom 06 – 18 jeden
rýchly štart a Vrátiť (lišta 0 položiek), PDF ponuky s riadkami 06 – 18; existujúca zákazka – suma rovnaká ako pred
nasadením a moduly 06 – 18 s „Pôvodné položky (N)“; Cenník – štítok „príklad“ pri nových položkách.

**Kolo k18 (dorobky po 18 dynamických konfigurátoroch, `docs/KOLO-K18.md`):** **bez migrácie** (posledná ostáva 0017),
bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** – `db:napln-spravu` nad naplnenou
databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou po celej sade E2E). Kód dát (`lib/operacie`, `lib/kalkulacia`, `lib/db`,
`lib/data`, `lib/sprava`) sa nezmenil; agent mení zákazku tými istými operáciami ako klik.

Čo uvidí používateľ po nasadení:
- Agent v Skladaní vie bez AI aj **odobrať a zmeniť** („odober radiátor zo spálne“, „zmeň batériu v kúpeľni na
  podomietkovú“, „laminát v obývačke zmeň na vinyl“); pri veci na viacerých miestach sa spýta čipmi; jedno Vrátiť.
- V paneli zdrojového konfigurátora **spätná súvislosť** („V konfigurátore Podlaha ešte chýba: podlaha – …“ s odkazom);
  počet na tlačidle Agent sa tým nemení.
- **Rýchle štarty povedia, čo nepridajú** (staršia zákazka bez označenia Spálne / Chodby / WC, zákazka bez miestností,
  iný konfigurátor bez zdroja) – na karte, v ozname aj v paneli. Sumy štartov v zákazke so šablónami firmy sa nemenia.
- „Vrátiť“ z oznamu je krok späť (ako Ctrl Z); panel Agent pri šírke 768 – 1 279 px nezakryje dlaždice ani spodnú lištu
  (pri 1 024 px sa kým je otvorený skryje bočný panel); XLSX so zalomenými popismi a „—“ pri riadku bez ceny.

**Návrat na vydanie pred k18 (`20261128-153633-d3984ae`):** `scripts/navrat.sh 20261128-153633-d3984ae` **bez obnovy
databázy** – k18 nemá migráciu ani nové polia definícií či volieb, zákazky upravené po nasadení (aj príkazmi agenta)
majú tvar, ktorý d3984ae číta (overené porovnaním kódu dát a schém medzi d3984ae a k18, nie spustením starého vydania
nad novými dátami).

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; v existujúcej zákazke
v Klimatizáciách alebo Zdravotechnike príkaz „odober …“ z panela Agent a jeho Vrátiť (suma späť); v staršej zákazke
(pred k17, Spálňa bez označenia) karta štartu 17 „Obývačka a spálňa“ s vetou „Do miestnosti Spálňa sa nepridá – …“;
pri šírke okna ~1 024 px otvorený panel Agent vedľa obsahu (bočný panel skrytý, Späť / Ďalej viditeľné); export XLSX
otvoriť v Exceli (výška riadkov s dlhým popisom – v Exceli neoverené).

**Kolo k19 (prechod očami nad dátami firmy, štart podľa názvu, agent a pôvodné položky, `docs/KOLO-K19.md`):** **bez
migrácie** (posledná ostáva 0017), bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** –
`db:napln-spravu` nad naplnenou databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou
po celej sade E2E). Kód dát sa nezmenil (`lib/operacie`, `lib/db`, `lib/data`, `lib/sprava`, `lib/store`; `lib/kalkulacia`
iba o čistú funkciu `zaokruhlenieSuctu` pre riadok „Zaokrúhlenie“ na obrazovke Ponuka); agent aj pás novej miestnosti
menia zákazku tými istými operáciami ako klik (✕ / „Odobrať všetky“ v zozname Pôvodné položky, výskyty s doplnenou
miestnosťou). PDF ani XLSX sa nemenia.

Čo uvidí používateľ po nasadení (všetky zákazky firmy sú staršie – majú pôvodné položky):
- Nad štartmi konfigurátora veta „V tomto konfigurátore sú pôvodné položky (N · suma). Štart sa pridá k nim – ak ich
  chcete nahradiť, najprv ich odoberte.“, po štarte dovetok v ozname aj v paneli Agent; vety o iných konfigurátoroch
  netvrdia „chýba / zatiaľ nie je nič“, keď tam sú pôvodné položky; lišta „· 36 bez množstva“; Ponuka s riadkom
  „Zaokrúhlenie 0,01 €“.
- Agent spustí štart aj celým názvom z karty („obývačka a spálňa“) a „odober …“ odoberie aj pôvodnú položku (jedna
  zhoda hneď, viac = čipy + „Všetky (N)“); „odober klimatizáciu“ v Klimatizáciách so samými pôvodnými položkami už
  nevypne celý konfigurátor (vypne ho „vypni klimatizácie“); číslo na tlačidle Agent nerátá „bez ceny“ / „bez
  množstva“.
- Miestnosť pridaná po štarte: pás „Komora zatiaľ nie je v: … · Pridať“; Ctrl Z po Enter / Tab v poli vráti zmenu
  zákazky; čipy šablón miestností ostanú otvorené; na mobile „1 z 10“ a „Ďalej“.

**Návrat na vydanie pred k19 (`20261128-200607-c81b26c`):** `scripts/navrat.sh 20261128-200607-c81b26c` **bez obnovy
databázy** – k19 nemá migráciu ani nové polia definícií, volieb či položiek; zákazky upravené po nasadení (aj príkazmi
agenta, pásom novej miestnosti) majú tvar, ktorý c81b26c číta (overené porovnaním kódu dát a schém medzi c81b26c
a k19 – zmenené sú iba obrazovky, `lib/agent`, `lib/asistent`, `lib/konfigurator/dynamicky`, `lib/ai/suvislosti.ts`
a pohľad Ponuky; staré vydanie nad novými dátami spustené nebolo).

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; v zákazke firmy 2026-001 –
01 Stavba – práca veta nad štartmi s počtom a sumou pôvodných položiek, 09 karty „Kúpeľňa so sprchou / s vaňou“ bez
„zatiaľ nie je nič“, 17 lišta „· 36 bez množstva“ a tlačidlo Agent bez čísla, v paneli Agent „odober hadicu“ → čipy +
„Všetky (4)“ (nič neodoberať, alebo odobrať a Vrátiť – suma späť); Ponuka 2026-001 – riadok „Zaokrúhlenie“ a súčet
riadkov = Spolu bez DPH; v novej zákazke pridať miestnosť po štarte 01 a pás „… zatiaľ nie je v: …“ s Pridať a Vrátiť.

**Kolo k20 (druhý prechod očami nad dátami firmy, `docs/KOLO-K20.md`):** **bez migrácie** (posledná ostáva 0017),
bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** – `db:napln-spravu` nad naplnenou
databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou). `lib/operacie`, `lib/db`
a `lib/store` sa nezmenili. Nové sú iba čítania a výpočty: `lib/kalkulacia/odhad.ts` (odhad sprievodcu zo zapnutých
konfigurátorov), kontrola importu pred založením (`lib/import/ulozenie.ts`, pevná cena z opravy vzorca zaokrúhlená na
4 desatinné miesta – do DB sa ukladá to isté číslo, aké ukáže náhľad), dotaz histórie (`lib/data/evidencia.ts`)
a podklady editora skriptov (`lib/data/agent/zvyklosti.ts` – veci aktívnych definícií). Nová voliteľná časť plánu
sprievodcu (`odhadSumy.casti`) sa neukladá do databázy. Pásy konfigurátora (Priradiť miestnosti, Doplniť podľa
návrhu), „Vytvoriť novú verziu“ zo Skladania / Výmer a agent menia zákazku tými istými operáciami ako klik
(miestnosti a kusy výskytu, `vytvorNovuVerziu`, ✕ v zozname Pôvodné položky). PDF ani XLSX sa nemenia.

Čo uvidí používateľ po nasadení:
- „Z Excelu“ založí aj pôvodný zošit firmy (`ROZPOCET_VZOR.xlsx`, náhľad = zákazka 65 651,15 €); číslo, ktoré sa
  nedá uložiť, povie vetou s hárkom a riadkom. „S AI sprievodcom“ založí zákazku aj so vzorom, ktorý má v 01 dlaždicu;
  odhad sa mení s vypínaním konfigurátorov, veta odhadu bez slov „engine“ a „prepočet“.
- Odoslanie: „Verzia 1 je uzamknutá ako odoslaná (…). PDF pošlite klientovi – …“, dialóg „PDF klientovi pošlete
  sami.“; v Skladaní a vo Výmerách pás s „Vytvoriť novú verziu“; v zozname zákaziek „odoslaná · rozpracovaná v2“;
  História zákazky pomenuje voľby konfigurátora a miestnosti; Zisk len pri zapnutom „Zobraziť náklad a zisk“.
- Konfigurátor: po skripte v zákazke bez miestností a doplnení miestností pás „… nemajú miestnosti · Priradiť
  miestnosti“ a pod ním „… majú 0 ks · Doplniť podľa návrhu“ (jeden klik, Vrátiť); 12 Drez ukáže jedno odporúčanie
  na drez.
- Agent: „odober dlažbu / obklad / parapety“ v 01 nevypne iný konfigurátor – odoberie pôvodnú položku s položkou
  cenníka dlaždice (inak čip); kroky skriptov „v Stavbe – práca“, „do konfigurátora Okná“, veci ako „veci“ (aj
  v Správe); vypnuté skripty povie vetou; v odoslanej verzii jedna veta.
- Správa: miestnosti šablóny bez technických kódov a so značkami ľudsky (aj v Histórii zmien), kódy bez názvu
  zbalené pod zoznamom; cenník a História pri 1 024 px bez useknutia, pri 390 px s náznakom posunu; skript v Správe
  bez riadku „práca“ a s odlíšením výskytov („Maľba – Farebná · 1 stena · Obývačka“).

**Návrat na vydanie pred k20 (`20261129-012449-001d6ec`):** `scripts/navrat.sh 20261129-012449-001d6ec` **bez obnovy
databázy** – k20 nemá migráciu ani nové polia definícií, volieb, položiek či krokov skriptu; zákazky uložené po
nasadení (aj pásmi konfigurátora, novou verziou zo Skladania a príkazmi agenta) a zákazky z importu majú tvar, ktorý
001d6ec číta (overené porovnaním kódu dát a schém medzi 001d6ec a k20 – zmenené sú obrazovky, `lib/agent`,
`lib/konfigurator/dynamicky`, `lib/pohlady`, `lib/import`, `lib/ai/sprievodca.ts` a čítania v `lib/data`; staré vydanie
nad novými dátami spustené nebolo).

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; „Z Excelu“ s pôvodným
`ROZPOCET_VZOR.xlsx` – náhľad 65 651,15 € a založená zákazka rovnako (potom ju zmazať); „S AI sprievodcom“ so
vzorom firmy – vypnutie konfigurátora zmení odhad, založenie prejde (zmazať); v zákazke firmy 2026-001 v 01 panel Agent
„odober dlažbu“ → „Odobraté z pôvodných položiek: …“, 09 ostane zapnutý, Vrátiť (suma späť); v kópii odoslanej zákazky
pás „Vytvoriť novú verziu“ v Skladaní (alebo iba pohľad, ak sa nová verzia vytvárať nemá); Správa → Jednotky
a miestnosti bez kódov „obyvacka“, Správa → Položky a ceny pri šírke ~1 024 px bez useknutej tabuľky; v Správe → Agent
skript firmy „Byt 2+1 kompletne“ – kroky „v Stavbe – práca“, veci ako „veci“. Text definície 06 „kamenná doska
nahradí laminovanú“ (nález A4) upraví administrátor v Správe – kód ho nemení.

**Kolo k21 (tretí prechod očami – Správa do hĺbky, nestály test histórie, `docs/KOLO-K21.md`):** **bez migrácie**
(posledná ostáva 0017), bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** –
`db:napln-spravu` nad naplnenou databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou
po celej sade E2E). Schéma (`lib/db`), `lib/operacie` a `lib/kalkulacia` sa nezmenili, `lib/store` iba o jeden text.
Zápisy, ktoré k21 robí inak než 2bfa3a5:
- AuditLog zmeny definície konfigurátora: časť „poradie“ a „krok“ nesie navyše názvy (`nazvyKrokov`, `nazvyStartov`,
  `nazvyDlazdic` – `castDoAuditu` v `lib/data/sprava/definicie.ts`), aby História zmien vedela povedať „posunutý krok
  Maľovanie“; samotná definícia sa ukladá ako doteraz;
- import cenníka s ťuknutým „Premenovať“: existujúca položka (to isté id) dostane nový názov a cenu – bežná úprava
  položky a nová cena (zdroj import); zmenená cena s neupraveným „Platí od“ z exportu platí od dňa importu;
- nová šablóna miestnosti: kód vytvorí server z názvu (bez diakritiky, slová spojené „-“, najviac 20 znakov, pri zhode
  „-2“, „-3“), pole Kód vo formulári nie je; úprava kód nemení;
- „Zahodiť zmeny“ v Dlaždiciach a voľbách zmaže položku cenníka založenú v tej úprave, ktorú nepoužíva žiadna uložená
  definícia (existujúca cesta zmazania položky – položku v zákazke alebo v zostave nezmaže).
PDF ani XLSX sa nemenia.

Čo uvidí používateľ po nasadení:
- Správa → Konfigurátory: bez stĺpca Zostavy (všetkých 18 má dlaždice), pri konfigurátore záložky bez Zostáv
  a „Sekcie ponuky“ namiesto „Kroky“ (staré odkazy `?zalozka=kroky` platia, `?zalozka=zostavy` presmeruje).
- Dlaždice a voľby: „Upraviť v cenníku“ pri neuložených zmenách sa opýta ako krížik; odobratie predvolenej voľby
  a skrytie dlaždice povie, ktoré rýchle štarty ju budú dávať inak (bez potvrdzovania, Vrátiť); nová položka cenníka so
  zápornou cenou nevznikne; zablokované odobratie voľby ľudskou vetou; značky ľudsky; „(podoba N)“.
- Jednotky a miestnosti: nová miestnosť bez poľa Kód (Názov povinný). Položky a ceny: veta o cenách v zákazkách
  („… alebo celý konfigurátor cez ⋯ → Načítať aktuálne ceny z cenníka.“); import ponúkne „Premenovať X na Y?“.
- História zmien: rozdiel („Dlaždica Plávajúca podlaha – odstránená voľba Laminát“, „Poradie – posunutý krok …“), „podoba“
  namiesto „revízia“, pri novej časti iba nová hodnota, „Zmazaná položka cenníka“, filter „Zmazané zákazky“ (iba keď také záznamy sú; „Mimo
  zákaziek (Správa)“ už neukazuje záznamy zákaziek, ktoré neexistujú – záznamy sa nemazali).
- Zákazka: karta štartu „· 2 bez ceny“, ručná miestnosť bez druhu („Pracovňa nemá druh miestnosti – štart ju vynecháva,
  pridajte ju ťuknutím“), cena MJ súčasti na 4 miesta, „Obklad 60 × 120 → Mozaika 30 × 30“ a veta o práci v Stavbe –
  práca, ktorá ostala, príklady agenta iba s miestnosťou, kde pôjdu, materiál ako „položky“; Čitateľ bez vety „vytvorte
  novú verziu“ a s „Skript mení zákazku – máte prístup len na čítanie.“; Správa → Agent → AI a kredit ľudskou vetou.
- Po obnovení stránky (História zmien, Skladanie, Ponuka) nič dvakrát ani na chvíľu; vzhľad bez zmeny.

**Návrat na vydanie pred k21 (`20261129-152145-2bfa3a5`):** `scripts/navrat.sh 20261129-152145-2bfa3a5` **bez obnovy
databázy** – k21 nemá migráciu ani nové polia definícií, volieb, položiek, šablón či krokov skriptu. Staré vydanie
prečíta aj to, čo zapíše k21 (overené porovnaním kódu dát a schém medzi 2bfa3a5 a k21 a vykonaním `zmeneneVCasti`
zo 2bfa3a5 nad zápisom k21; staré vydanie nad novými dátami spustené nebolo):
- záznamy AuditLogu poradia a kroku s názvami: História zmien ich ukáže ako pred k21, iba k poľu pridá slovo „iné“
  („Poradie krokov a rýchlych štartov – poradie krokov, iné“, „Krok – dlaždice, iné“) – hodnoty sú počty ako doteraz;
- premenované položky z importu sú bežné položky s novým názvom a cenou;
- kódy šablón z názvu staré vydanie prijme (kód 1 – 20 znakov); kód rovný názvu bez diakritiky v zozname skryje, kód
  s príponou „-2“ alebo skrátený (názov dlhší ako 20 znakov) ukáže pred názvom („pracovna-2 Pracovňa“); pri úprave
  šablóny je pole Kód predvyplnené;
- filter „Mimo zákaziek (Správa)“ bude znova ukazovať aj záznamy zmazaných zákaziek („zákazka už neexistuje“).

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; Správa → Konfigurátory bez
stĺpca Zostavy a 01 so záložkou „Sekcie ponuky“ (`?zalozka=zostavy` → Položky a ceny); v 01 Dlaždice a voľby
„(podoba N)“, v dlaždici prepísať názov a ťuknúť „Upraviť v cenníku“ → otázka → „Pokračovať v úprave“, krížik →
„Zahodiť zmeny“ (nič neuložiť); Jednotky a miestnosti → „Nová miestnosť“ bez poľa Kód (Zrušiť – nič nezakladať);
panel položky cenníka použitej v zákazkách s vetou „… cez ⋯ → Načítať aktuálne ceny z cenníka.“ a v zákazke ponuka ⋯
s tou istou položkou; import exportu cenníka bez úprav → náhľad „Bez zmeny“, nič nepotvrdiť; História zmien – filter
„Zmazané zákazky“ (ak ho ponúkne) a „Mimo zákaziek (Správa)“ bez „zákazka už neexistuje“, posledné zmeny definícií s rozdielom; Správa →
Agent → AI a kredit veta bez „0 s AI“; v zákazke firmy 2026-001 súčasti Maľby s cenou MJ na 4 miesta a karty štartov
s „· N bez ceny“; obnoviť História zmien, Skladanie a Ponuku (Ctrl R) – nič dvakrát, konzola bez chýb.

**Kolo k22 (štvrtý prechod očami – celá zákazka od nuly, `docs/KOLO-K22.md`):** **bez migrácie** (posledná ostáva
0017), bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** – `db:napln-spravu` nad naplnenou
databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou po celej sade E2E). Schéma
(`lib/db`), `lib/operacie` a `lib/kalkulacia` sa nezmenili, `lib/store` iba o texty. Definície konfigurátorov v DB sa
nemenia (opravy sú v kóde viet a kontrol). PDF a XLSX sa nemenia, okrem **mena stiahnutého súboru** vydanej verzie:
„Ponuka-<názov zákazky>-v<N>.pdf“ / „Rozpocet-<názov zákazky>-v<N>.xlsx“ – rovnaké pred odoslaním, po ňom aj z Vydaných
ponúk (predtým „Ponuka-2026-005-1-v1.pdf“). Zápisy, ktoré k22 robí inak než 069432e:
- **skript firmy** (Uložiť zákazku ako skript, aj z návrhu AI): krok rýchleho štartu s vecami nesie nové pole
  `start.miesta` (kde boli kusy v pôvodnej zákazke – názov, značky a kusy miestností, „Inde“; JSONB v `agent_skript.kroky`,
  rovnako v krokoch prijatého príkazu AI `agent_uloha.obsah.kroky` a v návrhoch zvyklostí);
- **editor Dlaždice a voľby:** nový parameter s cenou má `bezPredvolenej: true` („žiadna – vyberie rozpočtár“ – pole
  definície existuje od k17, jadro ho pozná); pri premenovaní dlaždice ide prvý text šablóny názvu riadku za názvom
  (bežná úprava definície); nový krok bez sekcie a nový odpočet bez dlaždice sa **neuložia** (overenie editora aj
  servera – `overDefiniciu` odmietne prázdne id dlaždice odpočtu), do DB sa taký stav nedostane.

Čo uvidí používateľ po nasadení:
- Zákazka: skript z inej zákazky dá kusy do miestností s rovnakým názvom alebo druhom a čo nemá kam, povie („Detská izba
  v tejto zákazke nie je – vynechané: Radiátor 1 ks.“); „pridaj 2 hodiny …“ pripočíta („4 → 6 hod.“); „vypni <otvorený
  konfigurátor>“ ho vypne a povie, že položky ostávajú uložené; „v obývačke zmeň …“ bez AI; „Šatník nemá druh miestnosti
  …“ iba pri výbere do izieb (štart, agent, 01 Kompletná pri počte dverí); pás, odporúčanie, dlaždica aj agent povedia
  miestnosť a „… už má …“; klimatizácia s kontrolou prívodu a podhľadu (panel Agent, Kontrola pred odoslaním, „Otvoriť
  konfigurátor Elektroinštalácia“); dlaždice kroku 1 s číslom 01 – 18, „Skladanie · 07 Okná · 6. zo 17“, „Ďalej“ aj na
  obrazovke vypnutého konfigurátora; klik v zozname zákaziek otvorí najnovšiu verziu, staršia má „Otvoriť verziu 2
  (rozpracovaná)“; Texty ponuky povedia termín ako v PDF; porovnanie verzií pri mobile „v1 … → v2 … (rozdiel)“.
- Správa: nová dlaždica s názvom riadku podľa svojho názvu, nový krok / parameter / odpočet nič predoznačené; Zvyčajné
  počty „Kúpeľňa“, „Mokrá miestnosť“ (nie „kupelna“); cenník na mobile s predajom pod názvom; Zvyklosti povedia, z čoho sa
  učia; AI a kredit s rozpisom nákladu podľa účelu a nadpisom, ktorý mu neprotirečí.

**Návrat na vydanie pred k22 (`20261129-202410-069432e`):** `scripts/navrat.sh 20261129-202410-069432e` **bez obnovy
databázy, ale s jedným krokom nad dátami skriptov**. Staré vydanie má schému krokov skriptu `strictObject` – skript
uložený od k22 s `start.miesta` neprečíta (overené: schéma krokov zo 069432e nad skriptom uloženým v k22 vráti „neplatný
dokument“ – skript by sa nespustil a Správa by ho ukázala na opravu; po odstránení poľa ho prečíta). Preto **pred
návratom (alebo hneď po ňom)**:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db/navrat-k22-miesta.sql   # odstráni iba start.miesta, opakovať sa dá
```

Overené na testovacej databáze: skript s `miesta` → po skripte bez poľa, schéma 069432e ho prečíta; k22 ten istý skript
spustí ako skript spred k22 („Radiátor: v skripte 6, tu 3 miestnosti s oknom – dal som 3.“), druhé spustenie SQL nič
nezmení. Stratí sa iba rozmiestnenie kusov podľa názvov miestností (staré vydanie ho nevie použiť). Ostatné zápisy k22
staré vydanie prečíta:
- `bezPredvolenej` pri novom parametri pozná (k17) a ráta rovnako (riadok bez ceny, kým rozpočtár nevyberie); editor
  069432e však definíciu s takým parametrom berie ako „s poľami k17“ (`dlazdicaK17`) a v editore 01 – 05 ukáže navyše
  polia k17 – vzhľad editora, nie výpočet;
- odpočet bez dlaždice ani krok bez sekcie v uloženej definícii nebudú (k22 ich neuloží);
- premenovaná dlaždica s názvom riadku za názvom je bežná definícia;
- mená súborov sa vrátia na staré („Ponuka-<číslo ponuky>-v1.pdf“ pri vydanej verzii).

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; v zákazke firmy otvoriť
konfigurátor s vecami a v paneli Agent „pridaj 2 hodiny …“ v 18 (pripočíta) – Vrátiť; dlaždice kroku 1 s číslami
01 – 18 a kontext Skladania „· N. z M“; zoznam zákaziek → zákazka s odoslanou v1 a v2 otvorí v2, „Otvoriť verziu 1“ →
pás „Otvoriť verziu 2 (rozpracovaná)“ a panel Agent „Zmeny sa robia v najnovšej verzii.“; stiahnuť PDF v1 z Ponuky
aj z Vydaných ponúk – rovnaké meno „Ponuka-<názov zákazky>-v1.pdf“; Texty ponuky – súhrn termínu = text v PDF; Správa →
Agent → AI a kredit – nadpis a rozpis bez rozporu; Správa → Konfigurátory → 01 → Dlaždice a voľby → „Nová dlaždica“
(prepísať názov → „Riadok v rozpočte: <názov>“), „+ Nový krok“ (sekcia prázdna) – **Zahodiť zmeny, nič neukladať**;
04 → krok Miestnosti → Zvyčajné počty ľudsky; cenník pri mobile s predajom pod názvom; v 17 so zapnutou Elektroinštaláciou
bez prívodu bod v paneli aj v Kontrole raz; konzola bez chýb.

**Kolo k23 (piaty prechod očami – mimo stola a za správcu, `docs/KOLO-K23.md`):** **bez migrácie** (posledná ostáva
0017), bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** – `db:napln-spravu` nad naplnenou
databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou po celej sade E2E). Schéma
(`lib/db`), `lib/operacie`, `lib/kalkulacia` a tvar krokov skriptu (`lib/agent/kroky.ts`) sa **nezmenili** (diff voči
9eba762 je v nich prázdny) – voľby konfigurátorov, definície aj operácie majú ten istý tvar. PDF a XLSX 01 – 18 sa
nemenia (snímky výstupu a zlaté sady bez úpravy očakávaní). Zápisy, ktoré k23 robí inak než 9eba762:
- **Vrátiť zmenu cenníka** (Správa → Položky a ceny: „Vrátiť“ po uložení ceny a prirážky, „Vrátiť import“ hneď po
  importe): zmaže ceny dávky, vráti polia položiek (kým majú hodnotu z dávky), zmaže nové položky a nových dodávateľov
  importu (položku, ktorú medzitým použila zákazka, iba archivuje – zákazka má vlastnú snímku ceny); dávka = čas
  transakcie admina v AuditLogu (bez nového stĺpca). V AuditLogu je nová operácia **`cennik.vratit`** (História zmien k23
  „Vrátená zmena cenníka“);
- **premenovanie sekcie** (Správa → Konfigurátory → Sekcie ponuky) premenuje aj sekciu v kroku, dlaždici a súčasti
  aktívnej definície toho konfigurátora – **nová revízia definície**, keď starú používa zákazka (tá istá cesta ako
  uloženie v editore); zákazky ostávajú na svojej revízii;
- **História** nezapíše číselné pole generovaného riadku, ktoré sa nezmenilo na presnosť Histórie (b-C3) – menej
  záznamov, nič nové;
- „Zapnúť“ prenesenie daňovej povinnosti z Kontroly pred odoslaním, „Načítať všetky“ ceny, „Pridať prácu“ do miestností,
  vlastná položka zo súvislosti, „Zvyčajne aj → Pridať“ dlaždicou, oprava rozmeru, „Zapnúť“ vypnutého konfigurátora,
  previazanie plôch po „Začať odznova“ – všetko existujúce operácie (`rozpocet.uprav`, `konfig.nastav`, `modul.uprav`,
  `miestnost.uprav`, `polozka.*`) s tvarom volieb, ktorý pozná aj 9eba762;
- čerstvý stav, „upravoval aj“ (čítanie AuditLogu), samo-uloženie po návrate siete a žiadosť `vlastna` (formulár
  vlastnej položky – iba v pamäti prehliadača) nič nové neukladajú.

Čo uvidí používateľ po nasadení:
- Zákazka (rozpočtár, aj na telefóne): bez signálu „Neuložené (N) – bez pripojenia · Skúsiť znova“ pri spodnej lište
  a samo-uloženie po návrate siete, zatvorenie karty s neuloženými zmenami sa opýta; dvaja naraz – po prechode alebo
  návrate do karty čerstvý stav, konflikt ako oznam pri lište („… medzitým zmenil používateľ X … Ak ju ešte chcete,
  spravte ju znova.“, „Vrátiť sa nedalo: …“), „Zákazku pred chvíľou upravoval aj používateľ …“, „Verziu 2 medzitým
  vytvoril … · Otvoriť verziu 2“; „Dĺžka 148 m – nemysleli ste 1,48 m? · Opraviť“; náhľad pre klienta svetlý ako PDF
  bez Vrátiť a Agenta; jedno slovo „vypnutý“ a „Zapnuté: Okná · Vrátiť“; „chýba nákup – bez neho sa riadok neráta“;
  súvislosti „Pridať prácu“ do miestností výskytu, „Pridať položku“ = vlastná položka v kroku, „Otvoriť Stavbu –
  práca“ na krok, „Zvyčajne aj → Pridať“ dlaždicou; dvojťuk Spustiť pridá raz; „vlastná voľba“; pás plôch v inom
  konfigurátore; Kontrola pred odoslaním – „N položiek má v cenníku inú cenu (±X €) · Načítať všetky“ (aj v paneli
  Agent na Ponuke) a pri firme so SK IČ DPH tichý bod o prenesení · Zapnúť.
- Správa: import porovná s dnešnou cenou (starší export ju nahradí), náhľad ukáže predaj pred a po, „Vrátiť“ pri cene,
  prirážke a importe a veta, ktorých rozpracovaných zákaziek sa týka; premenovanie sekcie povie, kde ešte; editor
  upozorní na parameter bez účinku; nový rýchly štart bez predvolieb; Návrhy ľudsky; Zvyklosti skloňované.

**Známe hranice k23** (podrobne `docs/ODCHYLKY.md` „Kolo k23“): Safari na iOS pri zatvorení karty `beforeunload`
spoľahlivo nevolá – neuložené zmeny tam chráni iba samo-uloženie po návrate do karty / siete (fronta zmien, ktorá
prežije zatvorenie, sa nerobí – R3); bod cien v Ponuke ukazuje cenník z času otvorenia Ponuky – po prechode na inú
obrazovku a späť je aktuálny, po samom návrate do karty nie; bod cien pozná iba riadky z dlaždíc (snímka cien
konfigurátora) – pôvodné položky (zákazky zo vzoru, staršie zákazky) ho nemajú.

**Návrat na vydanie pred k23 (`20261130-020618-9eba762`):** `scripts/navrat.sh 20261130-020618-9eba762` **bez obnovy
databázy a bez SQL** – k23 nemá migráciu ani nové polia volieb, definícií, krokov skriptu či operácií. Staré vydanie
prečíta aj to, čo zapíše k23 (overené porovnaním kódu dát, schém a operácií medzi 9eba762 a k23 – `lib/db`,
`lib/operacie`, `lib/kalkulacia`, `lib/agent/kroky.ts` bez zmeny; staré vydanie nad novými dátami spustené nebolo):
- nové revízie definícií po premenovaní sekcie sú bežné definície (premenovaná sekcia je text v kroku / dlaždici);
- záznamy `cennik.vratit` v AuditLogu ukáže História zmien 9eba762 všeobecne („Zmena – Položka cenníka“, „Zmazané –
  Položka cenníka“), filter „Cenník“ ich nájde (predpona `cennik.`);
- archivovaná položka z vráteného importu (použitá v zákazke) je bežná archivovaná položka bez ceny;
- prenesenie zapnuté z Kontroly je to isté pole verzie ako z dialógu DPH.
Návratom zmiznú iba činy k23 (Vrátiť v Správe, body Kontroly, samo-uloženie …); dáta ostanú.

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; v zákazke firmy otvoriť
Výmery na telefóne (390) – „Neuložené“ sa bez výpadku siete neukazuje, „Zákazku pred chvíľou upravoval aj …“ je iba
pri inom používateľovi; Ponuka – Kontrola pred odoslaním bez bodu cien, keď sa cenník nezmenil, a bez tichého bodu
prenesenia pri klientovi bez SK IČ DPH; Náhľad pre klienta svetlý aj v tmavom režime, bez Vrátiť a Agenta; Správa →
Položky a ceny – otvoriť položku použitú v zákazkách, **nič neukladať** (Vrátiť sa ponúkne iba po uložení); Správa →
Konfigurátory → 01 → Sekcie ponuky – prečítať vetu o premenovaní, **nič nepremenovať**; Správa → Agent → Zvyklosti
– pravidlá „K „A“ zvyčajne aj „B““ a v Skladaní riadok „K „A“ zvyčajne pridávate „B“ (…)“; obnoviť Skladanie a Ponuku
(Ctrl R) – nič dvakrát, konzola bez chýb.

**Kolo k24 (šiesty prechod očami – nový človek a správca do hĺbky, `docs/KOLO-K24.md`):** **bez migrácie** (posledná
ostáva 0017), bez novej premennej v `.env`, bez novej závislosti a **bez naplnenia Správy** – `db:napln-spravu` nad
naplnenou databázou hlási „Nič nebolo treba doplniť.“ (overené fázou C nad testovacou databázou po celej sade E2E).
Schéma (`lib/db`), `lib/kalkulacia`, schéma definície (`lib/konfigurator/dynamicky/definicia.ts`) a tvar krokov skriptu
(`lib/agent/kroky.ts`) sa **nezmenili** (diff voči 95d9472 je v nich prázdny); v `lib/operacie` pribudol iba dôvod
odpovede uloženia `neprihlaseny` (`lib/operacie/protokol.ts` – odpoveď servera, do DB sa nezapisuje). PDF a XLSX 01 – 18
sa nemenia (snímky výstupu a zlaté sady bez úpravy očakávaní). Zápisy, ktoré k24 robí inak než 95d9472:
- **druh vlastnej miestnosti** (Výmery – „Ako s ňou majú počítať štarty?“): `miestnost.znacky` dostane značky zo šablón
  miestností (napr. `["izba","spalna"]`) – to isté pole a tie isté hodnoty, aké má miestnosť zo šablóny;
- **prázdny konfigurátor rozpracovanej zákazky** (aj po „Začať odznova“ a pri skripte agenta) uloží pri prvej zmene
  **najnovšiu aktívnu revíziu definície** (`modul.definicia_id`) – rozpracovaná zákazka s obsahom a odoslaná verzia
  ostávajú na svojej;
- **nové definície z editora** (krok, dlaždica, súčasť bez predvoleného názvu) sa uložia až s názvami, ktoré správca
  napísal; id kroku a dlaždice je technické (`k`, `d`, `k2` …) a spĺňa doterajší tvar id – schéma definície sa nemení;
- **Vrátiť pri údajoch firmy** uloží predošlé údaje tou istou akciou a operáciou AuditLogu (`firma.udaje`) ako „Uložiť“;
- **logo WebP** sa uloží ako **PNG** (prevod v Chromiu – ten istý prehliadač a `PLAYWRIGHT_BROWSERS_PATH` ako PDF
  ponuky, systemd jednotka `macguyver@.service` ho nastavuje);
- sekciu, do ktorej posiela riadky dlaždica aktívnej definície, už nejde zmazať (server ju odmietne) – nič nové sa
  neukladá; Zvyklosti vyradia z návrhov skriptov položky dlaždíc (tie isté tabuľky, menej návrhov);
- koniec prihlásenia: server action nepresmeruje ani nevyhodí výnimku – uloženie vráti `neprihlaseny`, ostatné akcie
  vetu „Prihlásenie skončilo – prihláste sa znova.“ alebo prázdny výsledok; zmeny čakajú v prehliadači (nič sa
  neuloží, kým sa človek neprihlási).

Čo uvidí používateľ po nasadení:
- Účet a zákazky: rola „Správca“ (nikde „Admin“), nový používateľ bez predvolenej roly, blok s dočasným heslom
  s adresou aplikácie a „Kopírovať prihlásenie“, vynútená zmena hesla vysvetlí dočasné heslo a potvrdí ho; VZOR
  v zozname so štítkom „vzor firmy“ a tichým pásom „Toto je vzor firmy – …“ v každej obrazovke vzoru (archivovať
  a obnoviť ho smie iba správca); našepkávanie klienta z predošlých zákaziek (Nová zákazka, Údaje zákazky); ☰ „Otvoriť
  menu“ a zásuvka pod 1 024 px bez „a ďalších N“; koniec prihlásenia pri lište „Prihlásenie skončilo – zmeny sa
  neuložili · Prihlásiť sa“ (prihlásenie v novej karte, po návrate sa zmeny uložia).
- Skladanie: „Kúpeľňa 2 a WC 2 nedostanú nič …“ a „Pridať to isté aj do miestností …“ (oznam, Kontrola, panel Agent),
  oznam vypnutia / zapnutia konfigurátora so sumou („(−8 893,59 €)“) v kroku 1 aj Ponuke, dlaždica medzi pôvodnými
  položkami („… teraz je v ponuke dvakrát“) a Kontrola „N nové bez ceny … · M pôvodných bez ceny“, druh vlastnej
  miestnosti vo Výmerách, pás miestností pod 768 px v jednom riadku, nadpis „Aké sú miestnosti a výmery?“, v 05 pod
  768 px pás prepojenia s počtom miestností; „zmeň penetráciu …“ povie, v ktorej dlaždici je.
- Správa: editor bez predvolieb (názvy povinné, návrh z iného konfigurátora a miesto prvého kusu bez predvoľby), po
  uložení veta, ktoré zákazky si nechajú starú podobu; položka iného konfigurátora s cenou „tu“; predpoklady štartov
  pod štartom; sekcia používaná dlaždicou sa nezmaže (veta a „Otvoriť Dlaždice a voľby“), deaktivácia povie pravdu;
  import s „09“, aliasmi dodávateľa a budúcou cenou; údaje firmy povedia, pre ktoré rozpracované zákazky platia, a majú
  Vrátiť; logo aj WebP.

**Po nasadení raz:** Správa → Agent → Zvyklosti → **„Prepočítať“** – čakajúce návrhy skriptov spred k24 zložené
z položiek dlaždíc zmiznú až pri prepočte (alebo pri ďalšom odoslaní ponuky); dovtedy majú na karte vetu „Tieto
položky dávajú dlaždice …“.

**Návrat na vydanie pred k24 (`20261201-002204-95d9472`):** meno priečinka vydania vždy over `ls /srv/macguyver/releases`
a potom `scripts/navrat.sh 20261201-002204-95d9472` **bez obnovy databázy a bez SQL** – k24 nemá migráciu ani nové polia
volieb, definícií, krokov skriptu či operácií. Staré vydanie prečíta aj to, čo zapíše k24 (overené porovnaním kódu dát,
schém a operácií medzi 95d9472 a k24; staré vydanie nad novými dátami spustené nebolo):
- `miestnost.znacky` vlastnej miestnosti sú značky zo šablón – 95d9472 ju berie ako miestnosť toho druhu (štart ju
  zoberie), voľbu druhu iba neukáže;
- konfigurátor na novšej revízii je bežný konfigurátor na aktívnej revízii; 95d9472 ho z nej už nepresunie (strážca),
  nič netreba vracať;
- nové definície sú bežné definície (schéma bez zmeny), id `k` / `d` spĺňajú tvar id;
- Vrátiť údajov firmy je záznam `firma.udaje` (História zmien ho ukáže ako každé uloženie údajov);
- logo prevedené z WebP je PNG;
- dôvod `neprihlaseny` sa nikam neukladá (staré vydanie ho nikdy nevráti; prehliadač po návrate dostane nový kód).
Návratom zmiznú iba činy k24 (Pridať to isté, druh miestnosti, Vrátiť pri firme, našepkávanie …) a stráž pred
zmazaním sekcie; dáta ostanú. Pozor: staré vydanie pri skončenom prihlásení server action znova presmeruje (neuložené
zmeny v prehliadači sa stratia – správanie k23).

Čo overiť po nasadení: v logu nasadenia „Nič nebolo treba doplniť.“ a žiadna migrácia; prihlásiť sa ako správca –
Správa → Používatelia (rola „Správca“, „Nový používateľ“ bez roly – **nikoho nezakladať**); Zákazky – VZOR so štítkom
„vzor firmy“, v otvorenom VZOR-e pás vzoru (**nič v ňom nemeniť**); v rozpracovanej zákazke s 03 / 09 a jednou kúpeľňou
karta štartu bez vety o Kúpeľni 2; Ponuka – Kontrola pred odoslaním bez nových bodov pri zákazke bez druhej kúpeľne;
Správa → Konfigurátory → 01 → Sekcie ponuky – otvoriť sekciu, ktorú používa dlaždica (veta a „Otvoriť Dlaždice
a voľby“, **nič nemazať**); Správa → Agent → Zvyklosti → „Prepočítať“ (raz – pozri vyššie); **logo WebP** – Firmy
a ponuka → ⋯ pri firme → Vytvoriť kópiu, v kópii nahrať logo `.webp` → „Logo je uložené.“, kópiu zmazať (overí Chromium
v ostrej rovnako ako PDF; keby Chromium chýbalo, nefunguje ani PDF a logo povie „… uložte ako PNG alebo JPG …“);
stiahnuť PDF jednej zákazky; stráž – z terminálu servera POST s hlavičkou `Next-Action` bez cookie na `/zakazky`
(`curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Next-Action: 7f0000000000000000000000000000000000000000' -H 'Origin:
https://macguyver.napadovo.sk' https://macguyver.napadovo.sk/zakazky` → 409, nie 500); obnoviť Skladanie a Ponuku
(Ctrl R) – konzola bez chýb.

**Kolo k25 (materiál zo spotreby, ceny dodávateľa a kúrenie – pripomienky zadávateľa z 1. 12. 2026, `docs/KOLO-K25.md`):**
**migrácia 0018** a **doplnenie obsahu** v naplnení Správy; bez novej premennej v `.env` a bez novej závislosti. PDF a XLSX
01 – 18 sa nemenia (snímky výstupu a zlaté sady bez úpravy očakávaní; seed definície v kóde sa nemenia).

- **Migrácia 0018** (`0018_zadanie_cien_s_dph.sql`): jeden stĺpec `nastavenia.zadanie_cien_s_dph boolean not null default
  false` (Správa → Ceny a prirážky „Cenníkové ceny dodávateľov zadávam: bez / s DPH“, predvolené bez DPH = dnešné
  správanie). Iba pridáva, existujúce dáta nemení; staré vydanie stĺpec nečíta.
- **Doplnenie k25** (`lib/data/jadro/doplnenie`, volá ho `db:napln-spravu` na konci naplnenia v tej istej transakcii):
  do **aktívnej** definície 01, 02, 03 a 09 **iba pridá** chýbajúce dlaždice, riadky a položky podľa id `k25-…` (Poter
  a Omietka jadrová s hrúbkou, Porfix, YTONG 30 / 37,5 cm, materiál na poter a omietku, lepidlo na sieťku a Vertex, SDK
  strop rastrom, radiátor typ 22 z výkonu, ventil a pripojenie, stupačka, merače, spustenie, záložný zdroj, podlahové
  kúrenie, žľab 70 / 80 / 90 cm, 73 tvaroviek HT a KG bez ceny) a zmení iba hodnoty z výslovného zoznamu, ktoré sa ešte
  rovnajú seedu (nivelačka 1,6 → 1,7 kg na m² a mm, tvárnice 8,34 → 8 ks na m², UD z obvodu, CD rastrom …). Čo správca
  zmenil alebo zmazal, nechá a vypíše. V 02 zapne cenu z cenníka dodávateľa ako nákup (`cennikAkoNakup`). Ceny dostanú
  iba nové položky bez akéhokoľvek záznamu ceny: „príklad“ (Kontrola pred odoslaním na ne upozorní) alebo cena zadávateľa
  s DPH prepočítaná sadzbou z Nastavení (Baumit Estrich 4,10 → 3,3333 €, StarContact 7,20 → 5,8537 €, nivelák 14,19 →
  11,5366 €, Vertex 53,50 → 43,4959 €, rabat 0). Každý zápis ide do Histórie zmien so zdrojom **Systém** („Doplnenie
  podľa pripomienok (k25) – dlaždice a voľby / nová položka cenníka / cena v cenníku / MJ položky cenníka“).
  Revízia, ktorú používa zákazka, sa nemení – vznikne **revízia N + 1** (copy-on-write); zákazky ostanú na svojej
  revízii, prázdny konfigurátor rozpracovanej zákazky vezme novú podobu (k24 R8). Chyba jedného konfigurátora dá riadok
  „POZOR: doplnenie k25: …“ a nezhodí ostatné ani nasadenie.

  **Výpis prvého behu** (fáza C nad testovacou databázou v stave ostrej k24 – zákazky založené kódom k24 na revízii 1
  01 / 02 / 03 / 09, potom migrácia 0018 a `db:napln-spravu` kódom k25):

  ```
  Naplnenie Správy (databáza …):
    Nič nebolo treba doplniť.
    doplnenie k25: 01 Stavba – práca revízia 1 → 2: +2 dlaždice, +3 voľby, 1 hodnota zmenená, 4 nové položky cenníka, ceny „príklad“: 4
    doplnenie k25: 02 Stavba – materiál revízia 1 → 2: +2 dlaždice, +1 parameter, +16 riadkov, +1 nastavenie, 12 hodnôt zmenených, 17 nových položiek cenníka, ceny „príklad“: 15, ceny zo zadávateľovho cenníka: 4, doplnené MJ: 1
    doplnenie k25: 03 Zdravotechnika revízia 1 → 2: +1 krok, +4 dlaždice, +2 parametre, +5 volieb, +6 riadkov, +1 nastavenie, 6 hodnôt zmenených, 99 nových položiek cenníka, ceny „príklad“: 26
    doplnenie k25: 09 Batérie / sanita / obklad / dlažba / radiátory revízia 1 → 2: +1 parameter, +2 riadky, 2 hodnoty zmenené, 6 nových položiek cenníka, ceny „príklad“: 6
  ```

  (pod každým konfigurátorom riadky „zmenené: …“ – napr. „spotreba nivelačnej hmoty 1,6 → 1,7 kg na m² a mm“, „UD profil
  z obvodu miestností v bm“, „typ radiátora podľa potrebného výkonu (pásma výkonu)“). **Druhý beh:** „Nič nebolo treba
  doplniť.“ a „doplnenie k25: nič nebolo treba doplniť“. Doplnenie **vždy založí novú revíziu** nad revíziou, ktorá
  vznikla pred nasadením – aj keď ju nepoužíva žiadna zákazka (v ostrej 03 a 09; generálka nad kópiou ostrej 1. 12. 2026
  našla „revízia 1:“ bez šípky pri 03 a 09 – opravené, `zachovatStarsiuReviziu`). Na mieste upraví iba revíziu z tej
  istej transakcie (nová inštalácia – výpis „revízia 1:“ bez šípky). Čísla na ostrej databáze sa môžu líšiť (iný cenník,
  správca mohol hodnoty zmeniť – výpis to povie); generálka nad kópiou ostrej ich ukáže.

Overené fázou C (testovacia DB v stave ostrej k24): zákazka **VZOR** má po doplnení rovnaký súčet (66 131,21 € v testovacej
databáze) a **text PDF aj hodnoty XLSX bajtovo rovnaké** ako pred doplnením (kód k24 pred, kód k25 po); rovnako rozpracovaná
zákazka s 01 / 02 / 03 na revízii 1 (7 761,87 €) a zákazka s 09 (2 236,05 €) – ostali na revízii 1 bez nových dlaždíc;
prázdny 01 a 03 rozpracovanej zákazky ukážu Poter, Omietku jadrovú a krok Podlahové kúrenie; revízia 2 sa otvorí
v editore („podoba 2“), uloženie dlaždice bez zmeny nevytvorí revíziu ani záznam Histórie; História zmien ukáže
doplnenie so zdrojom Systém.

Čo uvidí používateľ po nasadení:
- Rozpočtár: v 01 Poter a Omietka jadrová s poľom „Hrúbka [5] cm · 3 – 8 cm“ (mimo rozsahu veta „Hrúbka 10 cm je mimo
  3 – 8 cm – overte.“ a bod v Kontrole – nič sa neblokuje); v 02 materiál zo spotreby v celých vreciach s výpočtom slovami
  („20 m² × 20 kg × 5 cm = 2 000 kg + 10 % rezerva → 88 vriec po 25 kg · vychádza 14,52 € na m²“), SDK strop rastrom
  („Obývačka 5 × 4 m: 9 radov po 0,5 m × 5 m = 45 m → 12 ks po 4 m = 48 bm“), lepidlo na sieťku, pri „Zobraziť náklad
  a zisk“ „cenník 3,3333 € · rabat 10 % → naša 3,00 € · predaj 3,30 € (+ 10 %)“; v 03 „Potrebný výkon na m³“ s čipmi
  „novostavba 25 · zateplený 35 · nezateplený 45“ a veta „Obývačka 52 m³ × 40 W = 2 080 W → Doskový typ 22, 600 × 1400.“
  (zmena W na m³ typ už pridaného radiátora nemení – ponúkne „Zmeniť na …“), krok Podlahové kúrenie; v 09 dĺžka žľabu
  70 / 80 / 90 cm; marža z predaja pri posuvníku prirážky a v lište. **„Kompletná zdravotechnika“ v novej zákazke dáva
  radiátory typ 22 podľa výkonu – iná suma ako doteraz.**
- Správca: Ceny a prirážky – „Cenníkové ceny dodávateľov zadávam: bez / s DPH“ a marža pri prirážkach; položka cenníka
  s prepínačom „bez DPH / s DPH“ („4,10 € s DPH = 3,33 € bez DPH …“), import s voľbou „Ceny v súbore sú s DPH“ a stĺpcom
  „S DPH“; položka 02 s cenníkovou cenou ukáže predaj ako zákazka („Predaj / MJ pri prirážke 10 % · marža 9,09 %“);
  editor – číslo s rozsahom a návrhmi, „Podľa čísla pri práci“, raster, „V rozpočte“, pásma objemu a výkonu, „Potrebný
  výkon na m³“, „Cena z cenníka dodávateľa“, „Ďalšie možnosti“ pri každej dlaždici.

**Návrat na vydanie pred k25 (`20261201-150836-00d21e4`):** meno priečinka vydania vždy over `ls /srv/macguyver/releases`.
Návrat je **bez obnovy databázy, ale s jedným krokom nad definíciami**:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db/navrat-k25.sql   # pred scripts/navrat.sh alebo hneď po ňom
scripts/navrat.sh 20261201-150836-00d21e4
```

Prečo (overené fázou C – kód `main` 00d21e4 v samostatnom worktree, zostavený a spustený nad testovacou databázou po
doplnení k25 a po práci v k25): staré vydanie má schému definície `strictObject` a **revíziu 2 01 / 02 / 03 neprečíta**
(schéma k24 nad dokumentmi: 3 z 22 revízií neprejdú – rozsah a návrhy pri čísle, raster, `riadokV`, `cennikAkoNakup`,
`vykonNaM3`, pásma výkonu). Bez skriptu: Správa → Dlaždice a voľby 01 – 03 „Uložená podoba konfigurátora sa nedá načítať.“
a nová alebo prázdna zákazka by mala v 01 – 03 namiesto dlaždíc starý tabuľkový konfigurátor. Revízia 2 09 (dĺžka žľabu)
je pre staré vydanie v poriadku. Skript vráti ukazovateľ aktívnej revízie týchto konfigurátorov na najnovšiu revíziu bez
polí k25 (výpis „navrat-k25: stavba-praca – aktívna podoba späť na revíziu 1“ …, História zmien so zdrojom Systém), revízie
ani zákazky nemení a nič nemaže; druhé spustenie „nič netreba vracať“. Po ňom k24 beží: editor 01 – 03 „podoba 1“,
prázdna zákazka má dlaždice a uloží revíziu 1, PDF a XLSX bez zmeny.
- Zákazky, ktoré v k25 dostali obsah v 01 / 02 / 03 (revízia 2), staré vydanie ukáže v tých konfigurátoroch **ako tabuľku
  položiek** (riadky, súčty, PDF a XLSX sú tie isté – overené bajtovo; úprava v tabuľke sa uloží a Vrátiť funguje); skript
  vypíše ich počet. Po opätovnom nasadení k25 majú znova dlaždice.
- Voľby zákaziek (`modul.volby`, aj W na m³ `vykonNaM3`) skript nemení – staré vydanie ich pri tabuľkovom konfigurátore
  nečíta a uloženie v tabuľke ich nezmaže (overené). Stĺpec 0018 staré vydanie ignoruje; História zmien so záznamami
  doplnenia a ceny „s DPH“ (`sDph` v hodnote záznamu), Ceny a prirážky, položka cenníka zadaná s DPH aj zoznam skriptov
  agenta (skript s dlaždicami k25) sa v k24 otvoria bez chyby (bez HTTP 5xx).
- **Pozor (iba nová inštalácia):** revízia upravená doplnením na mieste (výpis „revízia N:“ bez šípky – naplnenie
  a doplnenie v jednej transakcii) – skript ju nevráti („POZOR … treba obnoviť databázu zo zálohy“) a návrat preň znamená
  obnovu databázy zo zálohy (časť 5). Nad existujúcou databázou (ostrá) doplnenie vždy založí novú revíziu.
- **Opätovné nasadenie k25 po návrate:** doplnenie sa samo nezopakuje (obsah k25 je v stope revízií, berie ho ako
  zmazaný správcom – výpis „nič nebolo treba doplniť“). Revíziu k25 vráti príkaz z hlavičky `scripts/db/navrat-k25.sql`
  (aktívna = najnovšia revízia 01 / 02 / 03) – overené.

Čo overiť po nasadení: v logu nasadenia migrácia 0018 a výpis „doplnenie k25: … revízia N → N + 1“ pri 01, 02, 03 a 09
**so šípkou** (bez šípky = pozri návrat), žiadny riadok „POZOR“; Zákazky – VZOR so súčtom ako pred nasadením
(66 527,76 €), stiahnuť PDF VZOR-u; Správa → História zmien – „Doplnenie podľa pripomienok (k25) – …“ so zdrojom Systém;
Správa → Ceny a prirážky – „bez DPH“ zvolené (nič sa nezmenilo potichu), marža pri prirážkach; Správa → Konfigurátory →
02 → Dlaždice a voľby – Materiál na poter (riadok „20 kg na m² × číslo pri práci (cm)“, náhľad), **nič neukladať**;
Položky a ceny – Baumit Estrich – poter „Predaj / MJ pri prirážke … · marža …“; v novej skúšobnej zákazke (potom ju
archivovať) 01 Poter 5 cm v jednej miestnosti → 02 „Materiál ku všetkým prácam“ → „… → N vriec po 25 kg“, 03 radiátor
s vetou „… m³ × 40 W = … W → …“, 09 sprcha so žľabom 80 cm; Kontrola pred odoslaním s cenami „príklad“ nových položiek;
**overiť u zadávateľa ceny lepidla StarContact (7,20 €) a sieťky Vertex (1,07 € za m²) – doplnenie ich bralo ako ceny
s DPH**; konzola bez chýb.

## 4. Tajomstvá a nastavenia

`.env` (vzor s komentármi je `.env.example`):

| Premenná | Význam |
|---|---|
| `APP_URL`, `BETTER_AUTH_URL` | verejná adresa aplikácie |
| `DATABASE_URL` | ostrá databáza |
| `DATABASE_URL_TEST` | testovacia databáza (názov musí končiť `_test`) |
| `BETTER_AUTH_SECRET` | tajomstvo relácií; zmena odhlási všetkých |
| `ANTHROPIC_API_KEY` | kľúč Claude API; bez neho aplikácia funguje a asistent oznámi, že AI nie je dostupná |
| `ANTHROPIC_MODEL` | model (predvolene `claude-sonnet-5-5`) |
| `TZ` | `Europe/Bratislava` |

Iba pre testy (do ostrého `.env` nepatria): `AI_MOCK_SUBOR` (nahrané odpovede Claude API) a `VIES_MOCK_SUBOR`
(odpovede VIES zo súboru, napr. `e2e/vies-mock.json` – formát v `lib/vies/sluzba.ts`). Playwright a skúšobný slot ich
nastavia samy; Vitest VIES nikdy nevolá (bez mocku a vstreknutého `fetch` test skončí chybou).

Po zmene `.env` reštartuj bežiaci slot: `systemctl restart macguyver@$(cat /srv/macguyver/aktivny-slot)` (pár sekúnd ukazuje doména stránku údržby).

Údaje firiem do PDF (aj viac firiem, ktoré vystavujú ponuku), sadzba DPH, prirážky, limity AI a používatelia sa spravujú v aplikácii v **Správe** (Firmy a ponuka, Ceny a prirážky, AI, Používatelia – zapisuje iba rola Admin).

## 5. Zálohy a obnova

- **Nočná záloha:** každý deň o 00:45 UTC `scripts/zaloha.sh` (cron): `pg_dump` do `/srv/macguyver/zalohy/macguyver-<čas>.dump` + kontrolný súčet, overenie čitateľnosti, nahraté súbory ako `…-subory.tar.gz`, **30 dní histórie**. Po úspešnej zálohe beží upratovanie databázy (`scripts/db/uprac.ts`, ručne `corepack pnpm db:uprac`): zmaže uložené dávky ukladania staršie než 30 dní, prijaté / zamietnuté AI návrhy staršie než 180 dní a obrázky cenníka, ktoré nemá žiadna položka (po výmene, odstránení obrázka alebo zmazaní položky; obrázok, ktorý sa práve nahráva, preskočí), a vypíše počty; jeho chyba zálohu neznehodnotí, iba sa zapíše do denníka. Denník: `/srv/macguyver/zalohy/zaloha.log`.
- **Veľkosť záloh s obrázkami:** obrázky položiek cenníka sú v databáze (`obrazok_cennika`, po zmenšení v prehliadači bežne 80 – 250 kB na fotku, najviac 1 MB). Pri 500 položkách s fotkou rátajte s 50 – 150 MB (najhorší prípad 500 MB). Nočná záloha (dnes ~270 kB) narastie približne o veľkosť obrázkov – JPEG a WebP sa v `pg_dump` ďalej nezmenšia; pri 30 nočných zálohách, 10 zálohách pred nasadením a zrkadle na druhom disku treba počítať s 3 – 5 GB. Rovnaký obrázok (aj pri kópii položky) sa ukladá raz.
- **Pred každým nasadením:** `pred-nasadenim-<čas>-<verzia>.dump`.
- **Kópie zálohy:** každý riadok súboru `/srv/macguyver/zalohy/.mimo-servera` je jeden cieľ, kam sa nočné zálohy po vytvorení skopírujú cez `rsync` (30 dní histórie sa zrkadlí) – miestny priečinok na inom disku alebo `pouzivatel@server:/cesta` cez SSH (napr. Hetzner Storage Box). Voľby SSH pre vzdialené ciele (kľúč, `known_hosts`) sú v prvom riadku `.mimo-servera.ssh`. Zlyhanie kópie zálohu neznehodnotí: zapíše sa do denníka a skript skončí s chybou.
  - **Nastavené:** druhý disk servera `/mnt/espro-data/zalohy-macguyver` (Hetzner Volume). Chráni pred stratou systémového disku, nie pred stratou celého servera ani účtu.
  - **Pripravené, nezapnuté:** kópia na render server (iný stroj, cez WireGuard). Kľúč je v `/srv/macguyver/zalohy/.ssh/`, zapne ju jednorazový skript `/srv/macguyver/zalohy/zapni-kopiu-na-render.sh` (pridá obmedzený kľúč `rrsync` na render server a cieľ do `.mimo-servera`).

Skúška obnovy (nič ostré nemení: obnoví poslednú zálohu do dočasnej databázy, porovná počty riadkov s ostrou a dočasnú zmaže):

```bash
scripts/obnova.sh --skuska                # posledná nočná záloha
scripts/obnova.sh --skuska <súbor.dump>   # konkrétna záloha
```

Vyskúšané 12. 11. 2026: počty riadkov v 11 kľúčových tabuľkách, migrácie aj triggery sedeli.

Obnova naostro (prepíše ostrú databázu; skript si najprv urobí poistnú zálohu súčasného stavu a pýta potvrdenie):

```bash
systemctl stop macguyver@a macguyver@b
scripts/obnova.sh --naostro /srv/macguyver/zalohy/<súbor.dump>
systemctl start macguyver@$(cat /srv/macguyver/aktivny-slot)
```

## 6. Logy a stav

| Čo | Kde |
|---|---|
| Aplikácia | `journalctl -u 'macguyver@*' -f` (rotuje journald) |
| Prístupy a chyby nginx | `/var/log/apache2/domains/macguyver.napadovo.sk.log`, `….error.log` (rotuje Hestia) |
| Zálohy | `/srv/macguyver/zalohy/zaloha.log` |
| Zdravie | `curl https://macguyver.napadovo.sk/api/zdravie` → `{ ok, db, verzia, cas }`; pri nedostupnej databáze stav 503 |
| Služba | `systemctl status macguyver@$(cat /srv/macguyver/aktivny-slot)` |

Služba sa pri páde sama reštartuje (`Restart=always`) a po reštarte servera nabehne aktívny slot. Má obmedzenú pamäť (2 GB) a nižšiu prioritu procesora, aby nevytlačila ostatné weby.

## 7. Keď sa niečo pokazí

| Príznak | Postup |
|---|---|
| Doména ukazuje „Rozpočet sa práve aktualizuje“ | aplikácia nebeží: `systemctl status macguyver@$(cat /srv/macguyver/aktivny-slot)`, `journalctl -u 'macguyver@*' -n 100` |
| Po nasadení chyby | `scripts/navrat.sh` a návrat k predošlému vydaniu |
| Hestia prestavala domény (aktualizácia) a doména nejde | over, že šablóny existujú: `ls /usr/local/hestia/data/templates/web/nginx/macguyver.*`; ak nie: `cp deploy/hestia/macguyver.{tpl,stpl} /usr/local/hestia/data/templates/web/nginx/ && v-change-web-domain-proxy-tpl obrazkovo macguyver.napadovo.sk macguyver "" yes` |
| Chýba stránka údržby | `cp deploy/hestia/udrzba.html /home/obrazkovo/web/macguyver.napadovo.sk/public_html/` |
| PDF sa nevytvorí | `journalctl -u 'macguyver@*' \| grep 'PDF:'`; over `ls /srv/macguyver/browsers` |
| Admin zabudol heslo | iný admin mu ho obnoví v Správa › Používatelia (⋯ pri používateľovi → Resetovať heslo); ak iný nie je, spusti na serveri `corepack pnpm obnov-heslo <e-mail>` – vypíše nové dočasné heslo (raz), zruší jeho prihlásenia a pri prihlásení vyžiada zmenu hesla |

## 8. Vývoj na tomto serveri

Pravidlá sú v `docs/PRAVIDLA-VYVOJA.md`: Node 22 z `/opt/node22`, `corepack pnpm`, vývojové porty 3320 – 3329, testy iba proti testovacím databázam, ťažké príkazy s `nice -n 15`. E2E testy bežia proti zostavenej verzii a AI v nich nahrádza mock (`AI_MOCK_SUBOR`), overenie IČ DPH mock `VIES_MOCK_SUBOR` (`e2e/vies-mock.json`). Pomocníci E2E sú v `e2e/priprava/k4*.ts` (`k4.ts` rám, `k4-kroky12.ts`, `k4-skladanie.ts`, `k4-ponuka.ts`, `k4-sprava.ts`, `k4-nastavenia.ts`). Štruktúra rozhrania (`components/ram`, `components/ui`, tokeny v `app/globals.css`, písmo Manrope v `app/pisma`) je v `README.md` v časti „Rozhranie (Vzhľad B)“.

**Pozor – testovacia databáza `DATABASE_URL_TEST` je jedna:** Vitest projekt `databaza` (`*.db.test.ts`, spúšťa ho aj `corepack pnpm test` a kontroly v `scripts/deploy.sh`) ju pred behom vymaže a zmigruje. Nespúšťajte ho súbežne s E2E (ani s `scripts/server/overenie-vydania.sh`) nad tou istou databázou; po ňom znova spustite prípravu E2E – urobí ju každý nový beh Playwrightu (`e2e/priprava/globalna-priprava.ts`: používatelia troch rol, vzorová zákazka, Správa, prihlásenia).

GitHub Actions nie sú zapojené: repozitár nemá vzdialený pôvod a nasadzuje sa priamo zo servera skriptom, ktorý robí tie isté kontroly. Ak pribudne vzdialený repozitár, `scripts/deploy.sh` si pred nasadením sám stiahne zmeny (`git pull --ff-only`).

## 9. Otvorené

- **Zálohy mimo servera:** kópia je zatiaľ iba na druhom disku toho istého servera. Kópiu na iný stroj zapne `/srv/macguyver/zalohy/zapni-kopiu-na-render.sh` (časť 5) alebo cieľ na Hetzner Storage Box v `.mimo-servera`.
- **Údaje firmy do PDF** (názov, IČO, DIČ, IČ DPH, adresa, logo) vyplní admin v Správe → Firmy a ponuka (po migrácii 0014 je tam jedna prázdna firma; ďalšie pridá tam); dovtedy sú v PDF zástupné texty.
- **Kľúč Claude API** bol poslaný cez chat – po projekte ho treba v konzole Anthropic vymeniť, nový zapísať do `.env` a reštartovať slot (časť 4).
