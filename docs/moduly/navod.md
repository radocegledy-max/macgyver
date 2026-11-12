# Návod pre rozpočtára: sekcie, položky a ich údaje

Platí v každom z 18 konfigurátorov (Stavba – práca aj ostatné). Každá zmena sa hneď uloží. Tlačidlo **Späť** v lište
(alebo Ctrl + Z, keď práve nepíšete do poľa) vráti vždy jeden krok – aj odstránenú sekciu so všetkými položkami.

## Sekcie

- **Nová sekcia:** pod poslednou sekciou kliknite na **Pridať sekciu** (v prázdnom konfigurátore je pod vetou „Modul
  zatiaľ nemá žiadne sekcie“). Vznikne „Nová sekcia“ a hneď môžete písať jej názov – potvrďte ho klávesom Enter.
- **Premenovať alebo odstrániť sekciu:** v otvorenej sekcii je vedľa **Pridať položku** tlačidlo **⋯** s voľbami
  **Premenovať sekciu** a **Odstrániť sekciu**. Sekcia bez názvu sa uložiť nedá. Pred odstránením sekcie s položkami sa
  aplikácia ešte opýta.
- Poradie sekcií sa nemení – nová sekcia je vždy posledná.

## Položky a ich údaje

- **Nová položka:** na konci sekcie kliknite na **Pridať položku**, napíšte názov a mernú jednotku. Množstvo a ceny
  zapíšete rovno do riadku.
- **Detail položky** otvorí tlačidlo **⋯** na konci riadku. Okrem ceny tu sú **Výkres**, **Dodávateľ**, ďalšie údaje
  podľa konfigurátora (napríklad **Miestnosť**, **Výrobca**, **Materiál / popis**, **Rozmer**, **Kód produktu**) a
  interná **Poznámka**. Vyplnené údaje vidno aj pod názvom položky v riadku. Do popisu môžete písať viac riadkov
  (Enter); uloží sa, keď pole opustíte. Údaj, ktorý nechcete, nechajte prázdny.

## Množstvo z výmery bytu

- V detaile položky vyberte v poli **Väzba na výmeru** výmeru zákazky, napríklad „Plocha stien · 72,80 m²“. Množstvo
  sa odteraz berie z výmery a zmení sa samo, keď výmeru upravíte na stránke **Výmery zákazky**. Nad sekciami sa objaví
  pás **Výmery bytu**.
- Ak merná jednotka položky nesedí s výmerou, detail to pokojne upozorní („MJ nesedí …“) – skontrolujte, či je to
  správne.
- Voľba **Bez väzby** väzbu zruší; množstvo ostane také, aké práve bolo. Keď množstvo v riadku prepíšete ručne, väzba
  sa preruší – **vrátiť väzbu** ju obnoví.
- Ak zákazka ešte nemá žiadne výmery, detail ukáže odkaz na stránku **Výmery zákazky**, kde ich pridáte.

**Rezerva na materiál** (napríklad 10 % na prerez laminátu) sa nedáva do množstva ručne. Na stránke Výmery zákazky
kliknite na **Pridať výmeru**, zvoľte **Odvodená**, pomenujte ju (napríklad „Laminát s rezervou“), do výrazu kliknite
na pôvodnú výmeru a dopíšte „× 1,1“. Potom túto novú výmeru vyberte v detaile položky. Keď sa zmení pôvodná výmera,
rezerva sa prepočíta s ňou.

## Presun a odstránenie položky

- **Presunúť do sekcie** (v detaile, ak má konfigurátor viac sekcií): vyberte sekciu a kliknite na **Presunúť**.
  Položka sa presunie na koniec tej sekcie a ostane otvorená.
- **Odstrániť položku** (v detaile): položka zmizne hneď, bez otázky. Späť ju vráti na pôvodné miesto aj s cenou
  a väzbou.

## Čo vidí klient

Prepínač **Pre klienta** v lište ukáže ponuku tak, ako ju klient dostane aj v PDF.

- **Klient vidí:** sekcie, názvy položiek, množstvo, mernú jednotku, predajnú cenu za jednotku a sumy, ďalšie údaje
  položky (miestnosť, výrobca, materiál / popis, rozmer, kód produktu, typ, orientácia, profesia), poznámky
  konfigurátora, termín a platobné podmienky; v PDF aj číslo výkresu.
- **Klient nevidí:** nákupné ceny, prirážky, zisk a maržu, dodávateľa, internú poznámku z detailu ani upozornenia
  asistenta.

Pozor: výrobca je pre klienta údaj o výrobku. Ak je v poli Výrobca zapísaný dodávateľ (napríklad obchod, kde tovar
kupujete), klient ho uvidí – dodávateľa píšte do poľa **Dodávateľ**.
