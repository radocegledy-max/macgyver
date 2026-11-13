# Konfigurátor modulov 1 – 18 – technický popis (stav po Koncepte 2)

Všetkých 18 modulov používa jeden generický konfigurátor (ANALYZA R49 – R52). Od Konceptu 2 (`docs/KONCEPT-2.md`,
ANALYZA R59) skladá rozpočtár ponuku **výberom z cenníka firmy** – pohľad **Konfigurátor** je predvolený, mriežka podľa
dizajnu (vzor „1 · Stavba – práca“, Main.dc.html 362 – 668) je pohľad **Tabuľka**. Tento dokument hovorí, kde čo je
v kóde; návod pre rozpočtára je v `docs/moduly/navod.md`, pre administrátora v `docs/moduly/navod-sprava.md`, rozhranie
Správy a cenníka pre obrazovky v `docs/sprava-rozhranie.md`, odchýlky od dizajnu v `docs/ODCHYLKY.md`.

Záväzné ostáva: `docs/PRAVIDLA-VYVOJA.md` (pravidlá kódu), dizajn `docs/dizajn/artboardy/Main.dc.html`, rozhodnutia
`docs/ANALYZA.md` §4 a architektúra §5. Peniaze počíta iba `lib/kalkulacia`, každá zmena je operácia z `lib/operacie`.

## Tri pohľady modulu (KONCEPT-2 §3)

Prepínač v lište **Konfigurátor · Tabuľka · Pre klienta** (od 1 280 px v riadku s tlačidlom „Rozcestník“, inak v lište
pod hlavičkou); zvolený je v adrese (`?pohlad=tabulka`, `?pohlad=klient`, Konfigurátor bez parametra, `pohladZAdresy`
v `lib/konfigurator/vyber.ts`), takže sa dá poslať odkaz a testy otvoria pohľad priamo (`e2e/priprava/modul.ts`).

| Pohľad | Čo ukazuje | Kde |
|---|---|---|
| **Konfigurátor** (predvolený) | kroky = sekcie (vľavo, pod 1 024 px vodorovný pás), karty položiek cenníka kroku, súhrn (od 1 280 px vpravo, inak lepkavý pás dole) s prirážkou a „Ponuka pre klienta“, pod tým Poznámky, Termín, Platobné podmienky | `components/modul/vyber/*`, čisté funkcie `lib/konfigurator/vyber.ts` |
| **Tabuľka** | mriežka podľa dizajnu (kapitoly nižšie) | `Tabulka` v `components/modul/Konfigurator.tsx` |
| **Pre klienta** | náhľad zo serverom zostaveného objektu bez nákupu (R40) | `components/modul/ClientPreview.tsx` |

Čitateľ vidí Konfigurátor iba na čítanie (kroky a vybrané položky, bez cenníka a ovládania); uzamknutá (odoslaná)
verzia rovnako.

## Výber z cenníka – kde čo je

| Časť | Kde | Poznámka |
|---|---|---|
| Dáta zo servera | `app/(rozpocet)/(hub)/modul/[kod]/page.tsx` → `DataVyberu` (`components/modul/vyber/DataVyberu.tsx`) | `cennikModulu` (sekcie šablóny s položkami s obrázkom, aktuálna cena, dodávatelia, prah starej ceny), aktívne zostavy a bežné výmery (`zostavyKonfiguratora`), aktívne merné jednotky (vlastná položka, MJ novej položky), aktívne miestnosti (návrhy v poli Miestnosť), id verzie, či smie „Uložiť do cenníka“ a „Uložiť výber ako zostavu“ (Admin, Rozpočtár) a skratky do Správy (Admin). Cenník aj zostavy sa obnovia pri návrate na kartu prehliadača (`useObnovaPriNavrate` – najviac raz za sekundu, iba pri zmene, bez prekreslenia) |
| Kroky | `KrokyKonfiguratora.tsx`, `krokyVyberu`, `suhrnKroku`, `stavKroku` | krok = sekcia cenníka v poradí šablóny spárovaná so sekciou zákazky podľa názvu, za nimi sekcie zákazky mimo cenníka; sekcia, ktorú zákazka ešte nemá, vznikne pri prvom výbere v tej istej dávke (`pridanieZCennika`) |
| Karty | `KartyVyberu.tsx` (`KartaCennika`, `RiadokVybranej`, `KartaMimo`, `UlozitDoCennika`, `NahladKarty`), `Stepper.tsx`, `obsahKroku` | Pridať → stepper (− / pole / +, klávesy + − ↑ ↓), „z výmery“, Podrobnosti = `ItemDetail` (ten istý komponent ako v Tabuľke), Odobrať, Pridať ďalšiu; položka mimo cenníka so „Uložiť do cenníka“; odkaz na položku cenníka, ktorú konfigurátor neponúka (archivovaná, iný konfigurátor), má tichú poznámku a „Uložiť do cenníka“ nemá |
| Z výmery | `ZoznamVymer` v `KartyVyberu.tsx`, `rovnakaJednotkaVymery` a `jednotkaNovejVymery` v `lib/cennik/polozka.ts` | výmery zákazky s hodnotou a zhodnou jednotkou (m² = m2, dĺžka m = bm); otvorenie dá focus na prvú výmeru. Odkaz „Výmery zákazky“ / „Pridať výmeru“ ide na `TRASY.vymeryZKonfiguratora(kod, { polozka, mj })` – stránka Výmery má „Späť do konfigurátora NN …“ a otvorený formulár s jednotkou položky; návrat = skok `polozka` s `vymery: true` (otvorí krok, položku a výber výmer) |
| Akcie | `useAkcieVyberu.ts`, `pridanieZCennika`, `pridanieVlastnej`, `operacieMnozstva`, `krokMnozstva` | každá akcia je jedna dávka operácií (Späť, AuditLog, kontrola verzií); množstvo 0 alebo „−“ pri 1 položku odoberie |
| Hľadanie a filter | `PohladKonfigurator.tsx`, `hladajVKrokoch`, `zodpovedaDodavatelovi` | hľadá v celom cenníku modulu (názov, kód, výrobca, kód produktu, materiál, typ – bez diakritiky); vybrané karty ostávajú vidieť |
| Obrázky položiek | `NahladKarty` (`KartyVyberu.tsx`), `components/ui/Obrazok.tsx` (`NahladObrazka`, `ZastupnyNahlad`, `VacsiNahlad`) | ak má obrázok aspoň jedna karta zobrazeného zoznamu (krok, výsledky hľadania), miesto naň majú všetky (bez obrázka zástupný štvorec); inak sú karty bez zmeny. 80 px (pod 768 px 56 px), klik / Enter otvorí väčší náhľad (modálny `<dialog>`, Esc so spoločnou obsluhou, focus späť na náhľad). To isté pravidlo v riadkoch panela zostavy (56 px) a v návrhoch vlastnej položky (40 px, bez zväčšenia). Klient obrázky nevidí |
| Zostavy | `PasZostav.tsx` (`pasZostav.ts` – dva riadky, veta), `PanelZostavy.tsx`, `PanelKonfiguratora.tsx`, `UlozitAkoZostavu.tsx`, `@/lib/zostavy` | pás kariet nad cenníkom so všetkými aktívnymi zostavami (`zostavyPasu` – najprv s položkou v otvorenom kroku, potom ostatné; pri hľadaní skrytý); od 768 px pri viacerých zostavách prvé dva riadky a „Zobraziť všetky zostavy (N)“, pod 768 px vodorovný posun; panel: výmery na doplnenie, **Počet** (`navrhSPoctom` – pevné a cenníkové množstvá × počet, výmery nie), riadky so zaškrtnutím, alternatívami, množstvom podľa pravidla, náhľadom obrázka a stavmi, živý súčet z enginu, „Pridať do ponuky“ = jedna dávka (`operacieZostavy`), po pridaní krok s najviac novými položkami (`hlavnaSekcia`) a riadok „Pridaná zostava …“; otvorený panel drží svoju zostavu aj pri obnove. „Uložiť výber ako zostavu“ (`zostavaZVyberu`) dole v kroku. Návrat z Výmer otvorí panel znova (`ZiadostKonfiguratora` `zostava`) |
| Vlastná položka | `VlastnaPolozka.tsx`, `vlastnaPolozka`, `hladajVCenniku` (server) | našepkávanie z cenníka celej firmy (položky modulu prvé, s malým náhľadom obrázka); „Pridať ako novú položku“ s MJ z číselníka (predvolene ks), množstvom a nákupom, voliteľne „Uložiť aj do cenníka“ (`ulozDoCennika`) |
| Súhrn | `SuhrnKonfiguratora.tsx` (`SuhrnKonfiguratora`, `PasSuhrnu`, `useVyskaNadAsistentom`) | predaj, náklad, zisk, „V ponuke“ (pri vypnutom konfigurátore „nie – vypnutý“), upozornenia so skokom, prirážka modulu (`MarkupControl`), „Ponuka pre klienta“, náhľad tohto konfigurátora. Spodok karty vpravo je vždy 16 px nad tlačidlom asistenta (1440 × 900 → 392 px, 1280 × 720 → 212 px, po posune stránky narastie; zvyšok sa posúva v karte s prechodom do farby karty); kde tlačidlo vedľa nie je (1920 px, otvorený panel), bez obmedzenia |
| Vypnutý konfigurátor | `PohladKonfigurator.tsx` | pruh „Konfigurátor je v tejto zákazke vypnutý …“ so „Zapnúť do ponuky“ (`zmenaVPonuke`, tá istá operácia ako „Zapnúť“ na rozcestníku a prepínač v Ponuke) |
| Skratky Admina | `PohladKonfigurator.tsx`, `ViacKarty` | „Nastavenia konfigurátora“ (`/sprava/konfiguratory/<kód>`), ⋯ karty → „Upraviť v cenníku“ (`/sprava/cennik?polozka=<id>`), „Doplniť cenník“ |
| Stará cena | `staraCena` v `cennikModulu`, `jeStaraCena` | štítok „cena z D. M. RRRR“, keď cena platí dlhšie než prah zo Správy → Ceny a prirážky |

Okolie konfigurátora: rozcestník (`components/hub/*`, `lib/pohlady/rozcestnik.ts`) je výber konfigurátora bez súm
(popis dlaždice zo Správy, stav „N položiek v ponuke“, skratka „Nastaviť“ pre Admina); obrazovka Ponuka
(`components/ponuka/ObrazovkaPonuky.tsx`, `lib/pohlady/ponuka.ts`) má obsah ponuky (konfigurátory bez položiek
zbalené), kontrolu pred odoslaním (brzdy z enginu + chýbajúce údaje hlavičky a firmy + prázdna ponuka), hlavičku,
náhľad, PDF, XLSX, odoslanie verzie a vydané ponuky; Výmery zákazky `components/vymery/*` (jednotka m² / m / bm, návrat
do konfigurátora).

Skoky (paleta, hlavička, Ponuka → Kontrola pred odoslaním, Výmery, asistent) otvoria krok položky, zvýraznia ju a dajú
focus do Množstva (stepper `q:`), do Nákup / MJ v Podrobnostiach (`c:`), alebo s `vymery` na prvú výmeru; v Tabuľke
ostávajú v Tabuľke.

Esc v konfigurátore zatvára v poradí (`lib/klavesnica/esc.ts`): paleta Ctrl K → väčší náhľad obrázka → panel
konfigurátora (zostava, uloženie výberu) → asistent → detail riadku → modul; rozpísané pole (stepper, bunka, Počet
s neplatným textom) Esc spotrebuje samo. Potvrdenia (odstránenie sekcie) sú `components/ui/Potvrdenie` – modálne,
s pascou focusu, Esc zruší iba potvrdenie. Termín „Dátumy“ používa `components/ui/PoleDatumu` (D. M. RRRR, kalendár,
Ukončenie nie pred Začiatkom – min / max).

## Tabuľka (mriežka podľa dizajnu)

Kapitoly nižšie opisujú pohľad Tabuľka a spoločné časti (detail riadku, sekcie, údaje, väzby), ktoré používa aj
Konfigurátor.

## Ako je konfigurátor poskladaný

```
app/(rozpocet)/(hub)/modul/[kod]/page.tsx     server: aktívna zákazka; pre každý kód
└─ KonfiguratorModulu kod                      KonfiguratorProvider key={kod} okolo celého rámu (stav vidí hlavička aj asistent)
   └─ RamModulu → RamKonfiguratora             prekrytie nad rozcestníkom, zdieľaný prechod z dlaždice, Esc, hlavička
      ├─ ModuleHeader + LiveTotals             názov, štítok stavu (tlačidlo na ďalšiu položku s upozornením), súčty z enginu
      ├─ Konfigurator                          obsah pod hlavičkou (data-rz="konfigurator" data-modul={kod})
      │  ├─ MarkupControl · ViewToggle · UndoButton     lišta: prirážka modulu, Interné / Pre klienta, Späť
      │  ├─ StavUkladania · UpozorneniePrirazky          tiché riadky (ukladá sa, konflikt, pod minimom)
      │  ├─ VymeryBytu (VymeraChip)                      iba v module s väzbou na výmeru (R50)
      │  ├─ SectionCard                                  hlavička sekcie podľa dizajnu, telo s riadkami
      │  │  ├─ ItemRow → ItemCell · GhostRowPolozky      riadok mriežky, tichý riadok údajov pod názvom (R54), duchový riadok
      │  │  │  └─ ItemDetail                             PriceModeEditor · polia · údaje (R54) · väzba (R53) · presun a odstránenie (R58)
      │  │  └─ OvladanieSekcie                           „Pridať položku“ + ⋯ sekcie: ponuka, pole „Názov sekcie“, potvrdenie (R57)
      │  ├─ PridatSekciu / ModulBezSekcii                pod sekciami; prázdny modul s tichou vetou (R57)
      │  └─ NotesCard · TermCard · PaymentsTimeline      spodné karty
      └─ slot plavajuce: MiestoAsistenta → AsistentModulu (AssistantFab, AssistantPanel)
   náhľad pre klienta: NahladPreKlientaVObchode kod → ClientPreview (objekt zo servera bez nákupu a prirážok)
```

Dáta tečú vždy rovnako (ANALYZA §5): komponent → **operácia** (`lib/operacie`) → **obchod** (`lib/store`, optimisticky,
história Späť / Znova) → engine (`lib/kalkulacia`) prepočíta súčty → `ulozDavku` na serveri (transakcia, verzia riadku,
AuditLog). Komponenty nič nepočítajú, iba formátujú výsledok enginu. Každá akcia detailu a sekcií (údaj, väzba,
presun, odstránenie položky, pridanie, premenovanie a odstránenie sekcie) je jedna dávka operácií = jeden krok Späť.

## Hlavné časti

| Časť | Kde | Poznámka |
|---|---|---|
| Stav konfigurátora | `components/modul/KonfiguratorKontext.tsx` (`KonfiguratorProvider kod`, `useKonfigurator`) | zobrazenie, otvorené sekcie, detail, čip výmery, nové položky, zápis buniek, skoky, akcie palety s názvom modulu; `katalog` = číslo, názov a skupina modulu (`lib/moduly`). `key={kod}` v `KonfiguratorModulu`: iný modul = nový stav, nič nepretečie (dlaždica → modul, riadok Zhrnutia, paleta) |
| Čisté funkcie | `lib/konfigurator/modul.ts` | `predvoleneOtvoreneSekcie` (R51), `polozkySUpozornenim` (R52, pole na focus), `polozkyModulovVPalete` (R52), `nazvyRegionovSekcii` (jedinečné názvy regiónov sekcií) |
| Skoky | `lib/konfigurator/skoky.ts` (`poziadajModul`, `registrujModul`, `prevezmiCakajucu`, `vratCakajucu`), `components/modul/useSkokVModule.ts` | otvorený je najviac jeden konfigurátor; žiadosť pre iný modul čaká, kým sa jeho konfigurátor otvorí (520 ms po prechode dlaždice), zastaraná žiadosť iného modulu sa zahodí. Druhy: `polozka` (aj `fokus` = Doplniť cenu), `bezCeny`, `upozornenie` (bez ceny alebo bez množstva), `pridat` |
| Kto skáče | `ObchodRozpoctu` (položky všetkých modulov v palete, od 2 znakov), `ObrazovkaPonuky` (Kontrola pred odoslaním → `upozornenie` od začiatku; rozcestník od Konceptu 2 kontrolu nemá), `VymeryZakazky` (naviazaná položka v jej module; „Späť do konfigurátora“ → `polozka` s `vymery`), hlavička (štítok stavu), asistent (upozornenia, Ukázať riadok) | |
| Rám a prekrytie | `RamModulu.tsx`, `RamKonfiguratora.tsx`, `ModuleHeader.tsx`, `LiveTotals.tsx` | hlavička z `pohladHlavickyModulu` (`lib/pohlady/rozcestnik.ts`); štítok stavu je tlačidlo, keď sú položky bez ceny alebo bez množstva |
| Obchod rozpočtu | `lib/store`, `components/shell/ObchodRozpoctu.tsx` | jeden obchod pre celú zákazku (všetky moduly, výmery, lišta); `vykonaj(operacie, { znacka })` = jeden krok Späť (rovnaká `znacka` do 900 ms = ten istý krok – rýchle prepínanie väzby šípkami) |
| Operácie buniek | `lib/operacie/bunka.ts` | `zapisBunku(r, kod, kluc, text)` pre ľubovoľný modul (`q:`, `c:`, `s:`, `om:`, `fp:`, `lp:`, `rb:`, `vy:`, `do:`, `nt:`, `mk:m`, `pl:`, `pu:`, `note:`, `v:`); `pridajPolozku`, `upravPolozku`, `vratVazbu`, `zmenRezim` … |
| Operácie detailu (R53, R54, R58) | `lib/operacie/polozky.ts` | `upravUdajPolozky` (celý objekt `udaje` cez `polozka.uprav`, prázdne pole kľúč odstráni, interné kľúče ostanú), `nastavVazbuPolozky` (výmera, alebo „Bez väzby“ = práve vypočítané množstvo na 3 desatinné miesta; položka bez MJ dostane MJ výmery), `odstranPolozku` (`polozka.odstran`), `presunPolozku` (`polozka.presun` na koniec inej sekcie toho istého modulu) |
| Operácie sekcií (R57) | `lib/operacie/sekcie.ts` | `pridajSekciu` („Nová sekcia“ na koniec), `premenujSekciu` (orezaný názov, prázdny → hláška pri poli), `odstranSekciu` (`polozka.odstran` pre každú položku a `sekcia.odstran` v jednej dávke). Schéma `sekcia.pridaj` / `sekcia.uprav` neprijme prázdny názov ani názov iba z medzier (`lib/operacie/schemy.ts`, platí aj pre AI), celý rozpočet (`sekciaSchema`) ho pripúšťa. `lib/operacie` má 100 % pokrytie |
| Mriežka | `lib/konfigurator/mriezka.ts`, `naKlaves` / `naVlozenie` v `Konfigurator.tsx` | bunky s `data-r` / `data-c`; Enter / šípky / F2 / vloženie stĺpca zo schránky ako jeden krok; polia a výbery detailu bunkami mriežky nie sú (šípka otvorený detail preskočí) |
| Sekcia a riadok | `SectionCard.tsx`, `ItemRow.tsx`, `ItemCell.tsx`, `lib/konfigurator/riadok.ts` | stĺpce Množstvo · Nákup / MJ · Predaj / MJ (`data-c` 0 – 2), šírky `MRIEZKA_RIADKU` / `MRIEZKA_HLAVICKY` (< 768 px karta, od 768 px 7 stĺpcov, od 1 280 px 8); prázdna sekcia nemá hlavičku stĺpcov, dlhý názov sekcie sa v hlavičke zalomí |
| Ďalšie údaje položky (R54) | `lib/konfigurator/udaje.ts` (`poliaModulu`, `popisPola`, `udajePolozky`, `upravitelnePolia`), `udajeRiadku` v `riadok.ts` | polia z hárkov Excelu: miestnosť, výrobca, materiál / popis, typ, orientácia, rozmer, kód produktu, profesia – každý modul má polia svojho hárku v poradí stĺpcov (`KONFIGURACIA_HARKOV`). Interné kľúče `udaje` (`cislo`, `blok`, výrazy) sa nezobrazujú nikde okrem exportu XLSX |
| Detail riadku | `ItemDetail.tsx`, `lib/konfigurator/detail.ts` (`moznostiVazby`, `upozornenieMj`, `sekcieNaPresun`) | kapitola „Detail riadku“ |
| Správa sekcií (R57) | `components/modul/SpravaSekcii.tsx` (`useSpravaSekcii`, `PridatSekciu`, `ModulBezSekcii`, `OvladanieSekcie`), `lib/konfigurator/sekcie.ts` (texty potvrdenia a oznámení, kam ide focus, pohyb v ponuke) | kapitola „Sekcie“; akciu palety „Pridať sekciu“ registruje `useSpravaSekcii` cez `usePolozkyPalety` |
| Oznámenia pre čítačky | `components/modul/oznamenie.ts` (`oznamCitacke`) | jeden skrytý `p[role=status]` na konci koreňa konfigurátora pre akcie, po ktorých prvok zmizne alebo sa presunie (odstránenie a presun položky, pridanie, premenovanie a odstránenie sekcie); text sa zakaždým vymení, takže sa oznámi aj tá istá akcia dvakrát za sebou |
| Výmery a väzby | `VymeraChip.tsx` (`VymeryBytu`), `lib/konfigurator/vymery.ts` (`maVazbyNaVymery`, `pocetVazieb`, `zvyraznenyRiadok`) | výmery sú na zákazke; väzbu vytvára výber v detaile (R53), pás „Výmery bytu“ sa ukáže s prvou väzbou a zmizne s poslednou (R50); čip, zvýraznenie riadkov, „vrátiť väzbu“ a prerušenie väzby prepísaním množstva fungujú v každom module. Rezerva na materiál = odvodená výmera s výrazom („podlaha × 1,1“), nie koeficient pri položke (R53) |
| Asistent | `components/asistent/*` (`AsistentModulu`, `AsistentProvider`), `lib/asistent/*` (`pocetNaTlacidle` – jedno pravidlo počtu pre tlačidlo aj server), trasy `/api/ai/asistent`, `/api/ai/prikaz`, `/api/ai/navrhy-cien` | kód a názov modulu z `useKonfigurator()`; pravidlá súvislostí, ukážkový príkaz (`lib/ai/ukazka.ts`, R56) a prompty sú v `lib/ai`. Návrh ceny (duchový riadok) patrí položke – pri presune ide s ňou, pri odstránení položky alebo sekcie zmizne a Späť ho vráti |
| Náhľad pre klienta | `ClientPreview.tsx`, `lib/klient/zostav.ts`, `lib/klient/akcie.ts` (`nahladModuluPreKlienta(kod)`) | objekt zostavuje server, nemá nákup, prirážku, zisk, dodávateľa ani internú poznámku (R40); ďalšie údaje položky (`PolozkaPreKlienta.udaje` = `{ pole, popis, hodnota }[]` z `udajePolozky`) sú pod názvom položky |
| PDF ponuky | `lib/export/pdf/sablona.ts` | z toho istého objektu pre klienta; pod názvom položky krátke údaje, celý popis a „Výkres X · poznámka“; veľmi dlhý riadok (odhad ≥ 30 riadkov textu) sa smie deliť medzi strany (`delitelny`). Strážca `lib/klient/strazca.test.tsx` a `lib/testy/strazca.ts` overuje objekt, JSON, HTML náhľadu aj PDF |

## Detail riadku (R53, R54, R58)

Detail sa otvorí tlačidlom ⋯ na konci riadku (Esc ho zavrie). Vľavo editor režimu ceny podľa dizajnu, vpravo polia
v tomto poradí:

1. **Položka** a **MJ** – iba nová položka (R23);
2. **Výkres**, **Dodávateľ** (dizajn);
3. **ďalšie údaje** podľa hárku modulu (`upravitelnePolia`: polia modulu a k nim vyplnené polia mimo neho). Krátke
   polia sú jednoriadkové; **Materiál / popis** (pri Oknách, Svietidlách a hárkoch typu Stavba iba „Popis“) je
   viacriadkové pole cez celú šírku – Enter vloží nový riadok, výška rastie s textom do 288 px (`field-sizing-content`,
   `max-h-72`), uloží sa pri opustení poľa, Esc vráti pôvodný text;
4. **Poznámka** (interná, dizajn);
5. **Väzba na výmeru** (R53) – natívny výber „Bez väzby“ + všetky výmery zákazky (zadané aj odvodené) v poradí stránky
   Výmery s hodnotou („Plocha stien · 72,80 m²“; bez hodnoty „—“). Uloží sa hneď pri zmene. Zákazka bez výmer má
   namiesto výberu vetu s odkazom na stránku Výmery zákazky. Nesúlad MJ položky a výmery ukáže tichý riadok
   `role="status"` („MJ nesedí: položka „bal“, výmera „m²“.“); veta o väzbe ostáva podľa dizajnu;
6. riadok akcií pod deliacou čiarou, vľavo (vpravo dole je plávajúce tlačidlo asistenta): **Presunúť do sekcie**
   (iba v module s viac sekciami – výber cieľovej sekcie s číslom „07 Doplnky“ + tlačidlo „Presunúť“; samotný výber nič
   nepresúva, WCAG 3.2.2) a **Odstrániť položku** (tvar „Odstrániť výmeru“, bez potvrdenia – Späť ju vráti na pôvodné
   miesto). Po odstránení ide focus na ďalší riadok sekcie, za poslednou položkou na „Pridať položku“; po presune sa
   cieľová sekcia otvorí, detail ostane otvorený na položke a focus na výbere sekcie.

Rozpočtár s právom iba na čítanie (aj uzamknutá odoslaná verzia) vidí v detaile všetky hodnoty v poliach `readOnly`
a vetu o väzbe, ale nie výber väzby ani riadok akcií. Natívne výbery majú rolu `combobox` – test, ktorý pri otvorenom
detaile hľadá pole palety Ctrl K, ho musí hľadať podľa názvu (`/^Hľadať konfigurátor/`).

Ďalšie údaje v riadku: krátke polia jedným tichým riadkom pod názvom („Miestnosť 1.03, 1.04 · Výrobca EGGER“, popis
poľa `text-ink-3`), materiál / popis na vlastnom riadku orezaný na 2 riadky (celý je v detaile). Stĺpce mriežky sa
nemenia; položka bez údajov ostáva bez zmeny (v Stavbe vzoru sa nezmenil žiadny z 51 riadkov).

## Sekcie (R57)

- **Pridať sekciu** – riadok ako „Pridať položku“ pod poslednou sekciou; v module bez sekcií pod tichou vetou „Modul
  zatiaľ nemá žiadne sekcie. Pridajte sekciu a v nej položky.“ (čitateľ vidí iba prvú vetu). Pridá „Nová sekcia“ na
  koniec, otvorí ju a hneď ukáže pole názvu s vybraným textom; pridanie a premenovanie sú 2 kroky Späť. Aj akcia palety
  Ctrl K „Pridať sekciu“.
- **⋯ sekcie** – v tele otvorenej sekcie vpravo od „Pridať položku“ (v stĺpci ⋯ riadkov, riadok „Pridať položku“ je preto
  o 60 px užší). Ponuka „Premenovať sekciu“ / „Odstrániť sekciu“ sa ovláda ako menu WAI-ARIA: Enter / ↓ otvorí na prvej
  voľbe, ↑ na poslednej, šípky cyklicky, Home / End, Esc zavrie a vráti focus na ⋯, Tab ju zavrie.
- **Premenovanie** – pole „Názov sekcie“: Enter alebo opustenie poľa uloží (orezané o medzery, najviac 200 znakov), Esc
  zahodí; prázdny názov sa neuloží a pri poli je hláška „Zadajte názov sekcie, napr. „Práce murárske“.“
- **Odstránenie** – prázdna sekcia hneď, neprázdna po potvrdení (modálne `Potvrdenie` s pascou focusu: „Odstrániť sekciu
  „Práce búracie“ a jej 6 položiek?“, „Späť vráti sekciu aj položky na pôvodné miesto.“, Esc zruší). Jedna dávka – Späť
  vráti sekciu, položky, väzby aj súčty; otvorený detail odstránenej položky sa zavrie. Focus ide na hlavičku ďalšej
  sekcie, za poslednou na „Pridať sekciu“.
- Hlavička sekcie ostáva podľa dizajnu; poradie sekcií sa ručne nemení.

## Čo ostáva špecifické pre Stavbu

- **Vzorová zákazka:** Stavba sa seeduje z `docs/zdroj/stavba.seed.json` s väzbami a poznámkami podľa dizajnu
  (`vzorovaZakazkaZExcelu`, `KOD_STAVBY`, `VAZBY_STAVBY`, `VYMERY_VZORU` v `lib/import/vzor.ts`); ostatné moduly sú čistý
  import hárku. Preto má pás „Výmery bytu“ vo vzorovej zákazke iba Stavba (R50) – v ostatných moduloch sa objaví, keď
  rozpočtár naviaže prvú položku.
- **Krátke názvy výmer** v čipoch výrazu (`KRATKE_NAZVY` v `lib/konfigurator/vymery.ts`: Steny, Stropy, Laminát …) – sú
  pri výmerach, nie pri module, platia všade.
- **Texty súvislostí Stavby podľa dizajnu** (stierkovanie → penetrácia, obklad → špárovanie a silikón, dlažba →
  nivelácia, sprcha → hydroizolácia). Pravidlá súvislostí už nie sú iba pre Stavbu: `lib/ai/suvislosti.ts` má
  pravidlá aj pre Batérie a sanitu, Elektroinštaláciu, Podlahu, Svietidlá, Dvere, kuchyňu, Vstavaný nábytok,
  Elektrospotrebiče a Mobiliár vrátane požiadaviek cez dva konfigurátory (dvere → osadenie v Stavbe – práca: poznámka
  bez „Pridať položku“). Vlastní ich `lib/ai` spolu s úvodnými položkami sprievodcu (`lib/ai/rozsah-odhadu.ts`);
  panel asistenta ukáže, čo pre otvorený modul vrátia (modul bez pravidiel: „Žiadne súvislosti na kontrolu.“).
- **Ukážkový príkaz asistenta** (placeholder a prázdne pole, R27, R56): v Stavbe text dizajnu „zaokrúhli predaj na
  9 000 €“; v ostatných moduloch podľa súčtu otvoreného modulu (`lib/ai/ukazka.ts`) – okrúhla suma blízko predaja,
  ak ju engine dosiahne prirážkou modulu najviac 100 %, inak „zvýš prirážku na N %“ (najbližší vyšší násobok 5 %);
  v module, kde prirážku modulu nededí žiadna položka (Podlaha, Čalúnenie), „pridaj položku Doprava“ (AI).
- **Testy zlatých súčtov Stavby** (`e2e/stavba.spec.ts`, `lib/import/vzor.test.ts`).

## Špecifiká dát modulov 2 – 18 (overené E2E `e2e/moduly.spec.ts`)

| Modul | Čo je iné | Ako to konfigurátor ukáže |
|---|---|---|
| 11 modulov s jedinou sekciou (Podlaha, Kamenárstvo, Okná, Kovovýroba, Svietidlá, Drez, Vstavaný nábytok, Elektrospotrebiče, Čalúnenie, Mobiliár, Réžia) | sekcia z hárku, alebo – keď hárok sekciu nemá – jedna sekcia, ktorú vytvorí importér | jedna sekcia, otvorená (R51); detail bez „Presunúť do sekcie“, kým rozpočtár nepridá ďalšiu sekciu |
| Klimatizácie | 36 položiek bez množstva, 6 bez ceny, súčty 0,00 € | stav „chýbajú množstvá“ (tlačidlo → Množstvo ďalšej položky), všetky sekcie otvorené, prirážka a marža „—“; ukážkový príkaz „zvýš prirážku na 15 %“ |
| Batérie a sanita | 6 položiek mimo súčtu (E1), 34 pevných cien | „mimo súčtu“ + „započítať do súčtu“, sekcie s nimi otvorené (aj „Vaňa / Batéria“ s 0,00 €); 7 sekcií – presun položky medzi nimi (E2E) |
| Dvere, Mobiliár | režim cenník − rabat | štítok „cenník − rabat N %“, v detaile Cenníková cena, Rabat, vypočítaný Nákup / MJ |
| Podlaha, Čalúnenie | bez prirážky hárku (E3) | prirážka modulu z Nastavení (20 %), súčty bez zmeny |
| Elektroinštalácia | 63 položiek, ceny MJ na 4 desatinné miesta, pevná cena 30,80 € s chybou vzorca (E2) | bunky 112 px hodnotu zmestia (overené aj pri 1024 a 390 px); detail má pole „Popis“ (hárok má stĺpec „výkres / popis“), náhľad a PDF ho ukážu pri 29 položkách |
| Okná, Svietidlá | popis výrobku na desiatky riadkov, dlhé kódy produktov | v riadku 2 riadky popisu, v detaile celý (pole do 288 px s posuvníkom), v náhľade a PDF celý s riadkami; dlhý kód bez medzier sa zalomí (`wrap-anywhere`) |
| Dvere | dve sekcie s rovnakým názvom „Interiérové dvere“ (dáta z Excelu, nemenené) | prístupný názov regiónu s poradovým číslom („03 Interiérové dvere“, `nazvyRegionovSekcii`), viditeľný text bez zmeny; aj voľby „Presunúť do sekcie“ majú číslo |
| Réžia | prirážka 100 %, zobrazuje sa v Zhrnutí zvlášť | konfigurátor ako ostatné |
| moduly 10, 12 – 16 (skupina Interiér) | farba textu skupiny #0B7F5A z prototypu mala na sivej ploche kontrast 4,39 : 1 | R55: `--color-interier-ink` #0B7D59 (4,50 : 1 na `card-2`, 4,55 : 1 na `--g-soft`) v celej aplikácii aj v PDF – „Pridať položku“, „Pridať sekciu“, čipy výmer, naviazané množstvo a „Ukázať riadok“ vyhovujú WCAG 2.2 AA |
| Elektrospotrebiče, Elektroinštalácia | dlhý jednoslovný názov | pri 390 px sa nadpis hlavičky zalomí (`wrap-break-word`) |
| Prázdna zákazka (bez AI) | od Konceptu 2 moduly so sekciami zo šablóny Správy (kroky), bez položiek a výmer; zákazka z E2E prípravy (`zalozTestovaciuZakazku`) je bez sekcií | Konfigurátor: kroky a cenník prvého kroku s vetou „Vyberte z cenníka …“ (E2E `e2e/konfigurator-vyber.spec.ts`, `e2e/cesta-ponuky.spec.ts`); modul bez sekcií: tichá veta a „Pridať sekciu“ (E2E `e2e/sekcie.spec.ts`); bez výmer veta s odkazom na Výmery zákazky s návratom |
