# Chyby v Exceli

Zhrnutie v Exceli ukazuje celkovú sumu 40 620,23 € bez DPH a zisk 7 709,04 €. Po oprave prvých troch chýb vychádza 66 131,21 € bez DPH a zisk 10 659,20 €. Klientovi by teda išla ponuka asi o 25 500 € nižšia, než má byť. Opravený Excel je v balíku ako ROZPOCET_VZOR_opraveny.xlsx: chyby 1 – 5 a 10 sú opravené a každá opravená bunka má komentár s pôvodnou hodnotou. Sadzba DPH je v jednej žltej bunke Zhrnutie!H3 a nový hárok Opravy obsahuje zoznam všetkých zmien. Body 6 – 9 sú chýbajúce údaje, ktoré musí doplniť klient. Konfigurátory tieto chyby už neprevezmú: súčty sa budú počítať z položiek a nikdy nie z ručne zadaných odkazov na bunky.

| # | Hárok | Čo je zle | Dopad (bez DPH) |
| --- | --- | --- | --- |
| 1 | Zhrnutie – Vstavaný nábytok | Odkazuje na riadok 49 (iba šatníková skriňa č. 15) namiesto súčtu v riadku 57. | Predaj chýba 25 106,40 €, náklad 21 313,67 € |
| 2 | Zhrnutie – Režijné náklady | Náklad sa berá z prázdnej bunky G3 namiesto G29. | Zisk je nadhodnotený o 910,00 € |
| 3 | Mobiliár – koľajnice Giada | Množstvo je zapísané ako text „3,426 2,934“, takže Excel počíta iba 1 × 62,90 €. Správne je (3,426 + 2,934) bm × 62,90 €. | Predaj chýba 404,57 €, náklad 337,14 € |
| 4 | Všetky hárky | DPH sa počíta sadzbou 20 %. Základná sadzba DPH na Slovensku je od 1. 1. 2025 23 %. | Pri opravenej sume rozdiel 1 983,94 € na DPH |
| 5 | Vstavaný nábytok | Platobné podmienky uvádzajú „500 % po podpise ZoD“ (spolu s 45 % a 5 % má byť 50 %). | Chybný text v ponuke |
| 6 | Klimatizácie | Chýbajú všetky množstvá a 5 cien práce, takže do Zhrnutia ide 0 €. | Hárok sa zatiaľ nepočíta |
| 7 | Stavba_materiál | 46 položiek nemá cenu a množstvo je raz v stĺpci D a raz v stĺpci E. | Materiál je pravdepodobne podhodnotený |
| 8 | Vstavaný nábytok | Batérie, drezy a koše v kuchynských linkách majú cenu 0 €. | Chýba nacenenie |
| 9 | Stavba | Osadenie interiérových dverí, montáž kovania, skrátenie dverí a rozvody vzduchotechniky nemajú cenu. | Chýba nacenenie |
| 10 | Okná | Prirážka sa počíta ako zisk / predaj (marža), v ostatných hárkoch ako zisk / náklad. | Percentá nie sú porovnateľné |

Všetky sumy sú v eurách bez DPH. Pri bode 4 over, či klient nie je platiteľ DPH v režime prenesenia daňovej povinnosti pri stavebných prácach; konfigurátor túto možnosť má ako prepínač.

