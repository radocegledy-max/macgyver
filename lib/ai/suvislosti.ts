/**
 * Kontrola súvislostí – pravidlá v kóde ako dáta (fungujú bez AI; PROMPT bod 6, 04_stavba bod 5).
 *
 * Stavba – práca (texty podľa dizajnu): stierkovanie → penetrácia (a sieťka) · obklad → špárovanie (a silikón) ·
 * dlažba → nivelizácia · sprcha → hydroizolácia.
 * Ďalšie moduly (striedmo – iba vecne isté súvislosti, ktoré vzorová zákazka splní, docs/moduly/stavba.md bod 7):
 *   Batérie a sanita: umývadlo → batéria a sifón · sprchový kút → batéria a odtok · závesné WC → podomietkový modul
 *   a tlačidlo · dlažba → pokládka a obklad → montáž (v Stavbe – práca) · Elektroinštalácia: prístroje zásuviek
 *   a vypínačov → rámček a montáž · Podlaha: laminát → podložka, soklová lišta a pokládka (v Stavbe – práca) ·
 *   Svietidlá → montáž a zapojenie (v Elektroinštalácii) · Dvere → zárubňa alebo púzdro, kovanie a osadenie
 *   (v Stavbe – práca) · drez → batéria (Drez a batéria, Vstavaný nábytok) · Vstavaný nábytok → montáž a doprava ·
 *   Elektrospotrebiče a Mobiliár → doprava. Kolo k17 (dátami): kuchynská linka → drez (v Drez, batéria a vybavenie
 *   kuchyne) · Čalúnenie → doprava · Klimatizácie: potrubie v drážke → drážkovanie (v Elektroinštalácii / Stavbe – práca).
 *
 * Vyhodnotenie nad položkami modulu, hľadanie bez diakritiky a veľkosti písmen; vzor je **začiatok slova** alebo
 * slovného spojenia („montaz“ nesedí na „demontáž“, „sifon“ nesedí na „polsifón“):
 * - spúšťač = započítaná položka s kladným množstvom, ktorej predmet zodpovedá vzoru spúšťača a nie je sama požiadavkou
 *   pravidla („Špárovanie obkladu“ nespustí pravidlo obkladu); položka bez množstva alebo s množstvom 0 súvislosť
 *   nespustí (kolo k19 C9 – inak „✓ … má drážkovanie“ nad prázdnym rozpočtom). Nasucho (`stavPoziadaviek`) bez enginu
 *   sa množstvo nerieši;
 * - požiadavka sa hľadá v module pravidla, alebo v moduloch `moduly` (súvislosť cez dva konfigurátory, napr. dvere →
 *   osadenie v Stavbe – práca). Splní ju započítaná položka zapnutého modulu; ak ju spĺňa iba položka „mimo súčtu“
 *   alebo iba položka vypnutého konfigurátora, je to chyba (v ponuke nebude), ak iba položka bez množstva, upozornenie;
 * - nesplnené pravidlo dostane návrh „Pridať položku“ (položka bez množstva, MJ a ceny na koniec sekcie spúšťača, ako
 *   „Hydroizolácia sprchového kúta“ v dizajne) iba pre požiadavky, ktoré patria do otvoreného modulu. Požiadavka
 *   iného konfigurátora návrh nemá (položka by pribudla mimo otvoreného modulu) – poznámka povie, kam patrí; panel
 *   asistenta ju ukáže ako tichý riadok bez tlačidla. Aj poznámky „iba mimo súčtu“ a „nemá zadané množstvo“ menujú
 *   konfigurátor, keď je nájdená položka iba v inom (rozpočtár ju v otvorenom module nenájde).
 * AI smie pravidlá doplniť a vysvetliť (lib/ai/poradca.ts), nie nahradiť.
 *
 * Dynamický konfigurátor (docs/KONFIGURATOR-DYNAMICKY.md §5.4): generované riadky (`konfigKluc`) sú bežné položky
 * modulu – rátajú sa ako spúšťač aj ako existujúca práca (dlažba z dlaždice spustí pravidlo, nivelizácia z dlaždice ho
 * splní, duplicitu nenavrhne). Návrh „Pridať položku“ pridáva iba ručné položky (bez `konfigKluc`) – generovaný riadok
 * nikdy nemení ani neodstraňuje. Od kola k12 panel v Skladaní dynamického konfigurátora namiesto neho ponúkne
 * „Pridať prácu“, keď zapnutie dlaždice chýbajúcu požiadavku naozaj splní – overí to nasucho týmto istým porovnaním
 * (`stavPoziadaviek`, `lib/konfigurator/dynamicky/suvislosti.ts`); pravidlá, texty viet ani návrhy sa tým nemenia.
 *
 * Kolo k21 (B13): spúšťač aj **podľa tvaru voľby**, nie iba podľa slova – hlavný riadok výskytu z plôch práce iného
 * konfigurátora (`Vyskyt.plochy` – 09 Obklad z plôch obkladu v 01) spustí pravidlo, ktorého požiadavku spĺňa práca, z ktorej
 * plôch sa ráta (montáž obkladu v Stavbe – práca). Po zmene „Obklad 60 × 120“ na „Mozaika 30 × 30“ sa tak kontrola
 * „Obklad má montáž“ nevypne potichu. Ostatné riadky ako doteraz.
 */
import type { Modul, Polozka, Rozpocet, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { MODULY } from '@/lib/moduly'
import type { Operacia } from '@/lib/operacie'
import { novaPolozka, pridajPolozku, rozdielDavky } from '@/lib/operacie'

import { normalizuj } from './text'
import type { KontrolaSuvislosti } from './typy'
import type { NovyNavrh } from './prikaz'

/** Vzor predmetu: začiatky slov bez diakritiky (stačí jeden), voliteľne druhá skupina (aj) a vylúčenia. */
export type Vzor = {
  vzory: string[]
  /** predmet musí obsahovať aj jeden z týchto začiatkov slov (napr. „zaves“ pri WC) */
  aj?: string[]
  /** položky s týmito začiatkami slov sa nerátajú (napr. maliarska penetrácia nie je penetrácia pod stierku) */
  vylucit?: string[]
}

export type Poziadavka = Vzor & {
  kod: string
  /** v akuzatíve do vety „… má penetráciu“ */
  nazov: string
  /** v nominatíve do poznámky „Penetrácia je iba v položke mimo súčtu“ */
  nominativ: string
  /** predmet novej položky v návrhu „Pridať položku“ */
  novaPolozka: string
  /**
   * Konfigurátory, v ktorých sa požiadavka hľadá; prvý je ten, kam patrí (návrh „Pridať položku“ vznikne iba vtedy,
   * keď je to modul pravidla). Vynechané = iba modul pravidla.
   */
  moduly?: string[]
}

export type Pravidlo = {
  kod: string
  /** moduly, v ktorých pravidlo platí */
  moduly: string[]
  /** podmet vety: „Stierkovanie“, „Sprchový kút“ */
  podmet: string
  /** podmet v množnom čísle („Dvere“, „Svietidlá“) → „nemajú“, „vyžadujú“ */
  mnozne?: boolean
  spustac: Vzor
  poziadavky: Poziadavka[]
  /** veta pri splnení (Stavba – práca presne podľa dizajnu) */
  textSplnene: string
}

const STAVBA = 'stavba-praca'
const SANITA = 'baterie-sanita-obklad-dlazba-radiatory'
const DOPRAVA = { vzory: ['doprav', 'dovoz', 'vynask'] }

export const PRAVIDLA: readonly Pravidlo[] = [
  // --- Stavba – práca (dizajn) -------------------------------------------------------------------------------
  {
    kod: 'stierkovanie-penetracia',
    moduly: [STAVBA],
    podmet: 'Stierkovanie',
    spustac: { vzory: ['stierk'] },
    poziadavky: [
      { kod: 'penetracia', nazov: 'penetráciu', nominativ: 'Penetrácia', vzory: ['penetr'], vylucit: ['maliar'], novaPolozka: 'Penetrovanie stien pod stierku' },
      { kod: 'sietka', nazov: 'sieťku', nominativ: 'Sieťka', vzory: ['sietk'], novaPolozka: 'Montáž podomietkovej sieťky' },
    ],
    textSplnene: 'Stierkovanie má penetráciu',
  },
  {
    kod: 'obklad-sparovanie',
    moduly: [STAVBA],
    podmet: 'Obklad',
    spustac: { vzory: ['obklad'] },
    poziadavky: [
      { kod: 'sparovanie', nazov: 'špárovanie', nominativ: 'Špárovanie', vzory: ['sparov'], novaPolozka: 'Špárovanie obkladu' },
      { kod: 'silikon', nazov: 'silikón', nominativ: 'Silikón', vzory: ['silikon'], novaPolozka: 'Silikónovanie' },
    ],
    textSplnene: 'Obklad má špárovanie a silikón',
  },
  {
    kod: 'dlazba-nivelizacia',
    moduly: [STAVBA],
    podmet: 'Dlažba',
    spustac: { vzory: ['dlazb'] },
    poziadavky: [{ kod: 'nivelizacia', nazov: 'niveláciu', nominativ: 'Nivelácia', vzory: ['nivel'], novaPolozka: 'Nivelizácia podlahy pod dlažbu' }],
    textSplnene: 'Dlažba má niveláciu',
  },
  {
    kod: 'sprcha-hydroizolacia',
    moduly: [STAVBA],
    podmet: 'Sprchový kút',
    spustac: { vzory: ['sprch'] },
    poziadavky: [{ kod: 'hydroizolacia', nazov: 'hydroizoláciu', nominativ: 'Hydroizolácia', vzory: ['hydroizol'], novaPolozka: 'Hydroizolácia sprchového kúta' }],
    textSplnene: 'Sprchový kút má hydroizoláciu',
  },

  // --- Batérie a sanita ------------------------------------------------------------------------------------------
  {
    kod: 'umyvadlo-bateria-sifon',
    moduly: [SANITA],
    podmet: 'Umývadlo',
    spustac: { vzory: ['umyvadl'], vylucit: ['modul', 'pilet', 'kotv', 'skrin', 'montaz', 'zrkadl'] },
    poziadavky: [
      { kod: 'bateria', nazov: 'batériu', nominativ: 'Batéria', vzory: ['bateri'], vylucit: ['sprch', 'vanov', 'drez'], novaPolozka: 'Batéria umývadlová' },
      { kod: 'sifon', nazov: 'sifón', nominativ: 'Sifón', vzory: ['sifon', 'polsifon'], vylucit: ['vanov', 'pracko', 'drez', 'sprch'], novaPolozka: 'Sifón umývadlový' },
    ],
    textSplnene: 'Umývadlo má batériu a sifón',
  },
  {
    kod: 'sprchovy-kut-bateria-odtok',
    moduly: [SANITA],
    podmet: 'Sprchový kút',
    spustac: { vzory: ['sprchovy kut', 'sprchove dvere', 'sprchova zasten', 'sprchove zasten', 'sprchova vanick'] },
    poziadavky: [
      {
        kod: 'bateria',
        nazov: 'batériu',
        nominativ: 'Batéria',
        vzory: ['bateri', 'sprchovy set', 'sprchova sada', 'sprchovy system', 'termostat'],
        vylucit: ['umyvadl', 'vanov', 'drez'],
        novaPolozka: 'Sprchová batéria',
      },
      { kod: 'odtok', nazov: 'odtok', nominativ: 'Odtok', vzory: ['zlab', 'vpust', 'sifon', 'odtok'], vylucit: ['umyvadl', 'vanov', 'pracko', 'drez', 'nabytk'], novaPolozka: 'Podlahový žľab alebo vpusť' },
    ],
    textSplnene: 'Sprchový kút má batériu a odtok',
  },
  {
    kod: 'zavesne-wc-modul-tlacidlo',
    moduly: [SANITA],
    podmet: 'Závesné WC',
    spustac: { vzory: ['wc', 'zachod', 'misa', 'misy', 'klozet'], aj: ['zaves'], vylucit: ['sedat', 'kef', 'drziak', 'papier'] },
    poziadavky: [
      {
        kod: 'modul',
        nazov: 'podomietkový modul',
        nominativ: 'Podomietkový modul',
        vzory: ['modul', 'predsten', 'instalacny prvok', 'instalacny system', 'nadrz'],
        vylucit: ['umyvadl', 'bateri', 'sprch'],
        novaPolozka: 'Podomietkový modul pre závesné WC',
      },
      { kod: 'tlacidlo', nazov: 'ovládacie tlačidlo', nominativ: 'Ovládacie tlačidlo', vzory: ['tlacid', 'tlacitk', 'splachov'], novaPolozka: 'Ovládacie tlačidlo WC' },
    ],
    textSplnene: 'Závesné WC má podomietkový modul a ovládacie tlačidlo',
  },
  {
    kod: 'dlazba-pokladka',
    moduly: [SANITA],
    podmet: 'Dlažba',
    spustac: { vzory: ['dlazb'], vylucit: ['list', 'profil', 'skarov', 'sparov', 'lepid', 'poklad', 'montaz', 'kladen'] },
    poziadavky: [
      { kod: 'pokladka', nazov: 'pokládku', nominativ: 'Pokládka', vzory: ['poklad', 'montaz', 'kladen'], aj: ['dlazb'], moduly: [STAVBA, SANITA], novaPolozka: 'Pokládka dlažby' },
    ],
    textSplnene: 'Dlažba má pokládku',
  },
  {
    kod: 'obklad-montaz',
    moduly: [SANITA],
    podmet: 'Obklad',
    spustac: { vzory: ['obklad'], vylucit: ['list', 'profil', 'skarov', 'sparov', 'lepid', 'polic', 'montaz', 'poklad', 'kladen'] },
    poziadavky: [
      { kod: 'montaz', nazov: 'montáž', nominativ: 'Montáž', vzory: ['montaz', 'poklad', 'kladen', 'obkladan'], aj: ['obklad'], moduly: [STAVBA, SANITA], novaPolozka: 'Montáž obkladu' },
    ],
    textSplnene: 'Obklad má montáž',
  },

  // --- Elektroinštalácia ---------------------------------------------------------------------------------------
  {
    kod: 'zasuvky-vypinace-ramcek-montaz',
    moduly: ['elektroinstalacia'],
    podmet: 'Zásuvky a vypínače',
    mnozne: true,
    spustac: { vzory: ['pristroj'], aj: ['zasuv', 'spinac', 'vypinac'] },
    poziadavky: [
      { kod: 'ramcek', nazov: 'rámček', nominativ: 'Rámček', vzory: ['ramc'], novaPolozka: 'Rámček' },
      { kod: 'montaz', nazov: 'montáž', nominativ: 'Montáž', vzory: ['montaz', 'osaden', 'zapoj'], aj: ['zasuv', 'spinac', 'vypinac'], novaPolozka: 'Montáž zásuviek a vypínačov' },
    ],
    textSplnene: 'Zásuvky a vypínače majú rámčeky a montáž',
  },

  // --- Podlaha ---------------------------------------------------------------------------------------------------
  {
    kod: 'laminat-podlozka-lista-pokladka',
    moduly: ['podlaha'],
    podmet: 'Laminátová podlaha',
    spustac: { vzory: ['lamin', 'plavajuc'], vylucit: ['podlozk', 'list', 'sokl', 'profil', 'poklad', 'montaz'] },
    poziadavky: [
      { kod: 'podlozka', nazov: 'podložku', nominativ: 'Podložka', vzory: ['podlozk'], novaPolozka: 'Podložka pod laminátovú podlahu' },
      { kod: 'lista', nazov: 'soklovú lištu', nominativ: 'Soklová lišta', vzory: ['sokl'], novaPolozka: 'Soklová lišta' },
      {
        kod: 'pokladka',
        nazov: 'pokládku',
        nominativ: 'Pokládka',
        vzory: ['poklad', 'montaz', 'kladen'],
        aj: ['podlah', 'lamin', 'plavajuc'],
        vylucit: ['dlazb'],
        moduly: [STAVBA, 'podlaha'],
        novaPolozka: 'Pokládka plávajúcej podlahy',
      },
    ],
    textSplnene: 'Laminátová podlaha má podložku, soklovú lištu a pokládku',
  },

  // --- Svietidlá -------------------------------------------------------------------------------------------------
  {
    kod: 'svietidla-montaz',
    moduly: ['svietidla'],
    podmet: 'Svietidlá',
    mnozne: true,
    spustac: {
      vzory: ['svietid', 'stropn', 'zavesn', 'nastenn', 'prisaden', 'led pas', 'lamp', 'plafon', 'bodov', 'luster', 'reflektor'],
      vylucit: ['doplnk', 'montaz', 'ziarov'],
    },
    poziadavky: [
      {
        kod: 'montaz',
        nazov: 'montáž a zapojenie',
        nominativ: 'Montáž a zapojenie',
        vzory: ['montaz', 'zapoj', 'osaden'],
        aj: ['svietid', 'led pas', 'osvetl'],
        moduly: ['elektroinstalacia', 'svietidla'],
        novaPolozka: 'Montáž a zapojenie svietidiel',
      },
    ],
    textSplnene: 'Svietidlá majú montáž a zapojenie',
  },

  // --- Dvere -----------------------------------------------------------------------------------------------------
  {
    kod: 'dvere-zarubna-kovanie-osadenie',
    moduly: ['dvere'],
    podmet: 'Dvere',
    mnozne: true,
    spustac: { vzory: ['dver'], vylucit: ['zarub', 'prah', 'kluck', 'kovan', 'vlozk', 'doprav', 'osaden', 'montaz', 'sprchov', 'zamok', 'kukatk', 'doraz'] },
    poziadavky: [
      { kod: 'zarubna', nazov: 'zárubňu alebo púzdro', nominativ: 'Zárubňa alebo púzdro', vzory: ['zarub', 'puzdr', 'oblozk'], novaPolozka: 'Zárubňa' },
      { kod: 'kovanie', nazov: 'kovanie', nominativ: 'Kovanie', vzory: ['kovan', 'kluck', 'musl', 'rozet', 'madl'], novaPolozka: 'Kovanie dverí (kľučka a rozeta)' },
      {
        kod: 'osadenie',
        nazov: 'osadenie',
        nominativ: 'Osadenie',
        vzory: ['osaden', 'montaz'],
        // tvary podstatného mena „dvere“ (nie prídavné meno: „osadenie lišty do dverného prechodu“ dvere neosadí)
        aj: ['dvere', 'dveri', 'dveram', 'dverach', 'dvermi'],
        moduly: [STAVBA, 'dvere'],
        novaPolozka: 'Osadenie dverí',
      },
    ],
    textSplnene: 'Dvere majú zárubňu, kovanie a osadenie',
  },

  // --- Kuchyňa a nábytok -----------------------------------------------------------------------------------------
  {
    kod: 'drez-bateria',
    moduly: ['drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok'],
    podmet: 'Drez',
    spustac: { vzory: ['drez'], vylucit: ['bateri', 'sifon', 'montaz', 'skrin'] },
    poziadavky: [{ kod: 'bateria', nazov: 'batériu', nominativ: 'Batéria', vzory: ['bateri'], vylucit: ['umyvadl', 'sprch', 'vanov'], novaPolozka: 'Drezová batéria' }],
    textSplnene: 'Drez má batériu',
  },
  {
    kod: 'nabytok-montaz-doprava',
    moduly: ['vstavany-nabytok'],
    podmet: 'Vstavaný nábytok',
    spustac: {
      vzory: ['skrin', 'link', 'stolik', 'komod', 'zasten', 'polic', 'satnik', 'postel', 'regal', 'kuchyn', 'nabytok', 'vestav', 'lavic'],
      vylucit: ['montaz', 'doprav', 'vynask'],
    },
    poziadavky: [
      { kod: 'montaz', nazov: 'montáž', nominativ: 'Montáž', vzory: ['montaz'], novaPolozka: 'Montáž nábytku' },
      { kod: 'doprava', nazov: 'dopravu', nominativ: 'Doprava', ...DOPRAVA, novaPolozka: 'Doprava a vynáška nábytku' },
    ],
    textSplnene: 'Vstavaný nábytok má montáž a dopravu',
  },
  {
    kod: 'spotrebice-doprava',
    moduly: ['elektrospotrebice'],
    podmet: 'Spotrebiče',
    mnozne: true,
    spustac: {
      vzory: ['umyvack', 'pracka', 'odsavac', 'digestor', 'rura', 'varn', 'chladnick', 'mraznick', 'mikrovln', 'susick', 'sporak', 'kavovar', 'spotrebic'],
      vylucit: ['doprav', 'vynask', 'montaz', 'zapoj'],
    },
    poziadavky: [{ kod: 'doprava', nazov: 'dopravu', nominativ: 'Doprava', ...DOPRAVA, novaPolozka: 'Doprava a vynáška spotrebičov' }],
    textSplnene: 'Spotrebiče majú dopravu',
  },
  {
    kod: 'mobiliar-doprava',
    moduly: ['mobiliar'],
    podmet: 'Mobiliár',
    spustac: {
      vzory: ['stol', 'sedack', 'kresl', 'postel', 'koberec', 'skrin', 'komod', 'polic', 'lavic', 'taburet', 'gauc', 'pohovk', 'nabytok', 'matrac', 'regal'],
      vylucit: ['doprav', 'vynask', 'montaz', 'drziak'],
    },
    poziadavky: [{ kod: 'doprava', nazov: 'dopravu', nominativ: 'Doprava', ...DOPRAVA, novaPolozka: 'Doprava nábytku' }],
    textSplnene: 'Mobiliár má dopravu',
  },

  // --- Kolo k17 – súvislosti dátami (docs/KONFIGURATOR-VYROBKY.md A-4, docs/KONFIGURATOR-KLIMATIZACIE.md §2.7) --------
  {
    // drez, batéria a kôš sa rátajú v konfigurátore Drez, batéria a vybavenie kuchyne – tichý riadok bez tlačidla
    kod: 'linka-drez',
    moduly: ['vstavany-nabytok'],
    podmet: 'Kuchynská linka',
    spustac: { vzory: ['kuchynsk'], aj: ['link'], vylucit: ['montaz', 'doprav', 'vynask'] },
    poziadavky: [{ kod: 'drez', nazov: 'drez', nominativ: 'Drez', vzory: ['drez'], moduly: ['drez-bateria-a-vybavenie-kuchyne'], novaPolozka: 'Drez' }],
    textSplnene: 'Kuchynská linka má drez',
  },
  {
    // „Pridať prácu“ zapne dlaždicu dopravy čalúnnika (ručné km) – overí sa nasucho
    kod: 'calunenie-doprava',
    moduly: ['calunenie'],
    podmet: 'Čalúnenie',
    spustac: { vzory: ['calun', 'postel', 'lavic'], vylucit: ['doprav', 'vynask'] },
    poziadavky: [{ kod: 'doprava', nazov: 'dopravu', nominativ: 'Doprava', ...DOPRAVA, novaPolozka: 'Doprava' }],
    textSplnene: 'Čalúnenie má dopravu',
  },
  {
    // potrubie v drážke (podomietková škatuľa) – drážkovanie patrí do Elektroinštalácie alebo Stavby – práca
    kod: 'klimatizacia-drazka',
    moduly: ['klimatizacie'],
    podmet: 'Potrubie klimatizácie v drážke',
    spustac: { vzory: ['podomietkov'] },
    poziadavky: [{ kod: 'drazkovanie', nazov: 'drážkovanie', nominativ: 'Drážkovanie', vzory: ['drazk'], moduly: ['elektroinstalacia', STAVBA], novaPolozka: 'Drážkovanie' }],
    textSplnene: 'Potrubie klimatizácie v drážke má drážkovanie',
  },
]

/**
 * Kolo k22 (B6): čo tichá veta definície posiela do iného konfigurátora a podľa čoho sa to tam spozná – „Elektrický
 * prívod ku klimatizácii (kábel a istič) sa ráta v Elektroinštalácii.“, „… podhľad sa ráta v Stavbe – práca.“. **Či a kde
 * sa kontroluje, rozhodne veta** (menuje konfigurátor zákazky a platí pre výskyt – `suvislostiPoznamok`
 * v `lib/konfigurator/dynamicky/suvislosti.ts`); tu je iba slovník vety a položky, nie kód modulu:
 * - `veta` – začiatky slov vety, podľa ktorých sa potreba spozná;
 * - `nazov` – potreba v 1. páde do vety súvislosti („… sa elektrický prívod neráta“);
 * - `hladat` – položka cieľového konfigurátora, ktorá potrebu spĺňa (aj ručná alebo vlastná práca);
 * - `vec` – položka musí menovať aj vec dlaždice (prívod ku klimatizácii, nie trojfázový prívod k varnej doske).
 * Veta, ktorú tu nič nespozná, ostáva s „Otvoriť“ bez kontroly (žiadny falošný poplach).
 */
export type PotrebaPoznamky = { kod: string; veta: Vzor; nazov: string; hladat: Vzor; vec?: true }

export const POTREBY_POZNAMOK: readonly PotrebaPoznamky[] = [
  // fáza C k22: aj vlastná položka „Zásuvka pre klimatizáciu“, „Vývod pre klimatizáciu“, „Napojenie klimatizácie“ (04 nemá
  // dlaždicu prívodu – rozpočtár ho dáva vlastnou položkou); všeobecný kábel alebo zásuvka bez mena veci nestačí
  { kod: 'privod', veta: { vzory: ['privod'] }, nazov: 'elektrický prívod', hladat: { vzory: ['privod', 'kabel', 'istic', 'okruh', 'zapoj', 'pripoj', 'napoj', 'vyvod', 'zasuv', 'elektr'] }, vec: true },
  // podhľad = sadrokartónový strop (01 „Sadrokartónový strop“ – „Montáž sádrokartónových stropov“)
  { kod: 'podhlad', veta: { vzory: ['podhlad'] }, nazov: 'podhľad', hladat: { vzory: ['podhlad', 'sadrokarton', 'sdk'], aj: ['podhlad', 'strop'] } },
]

/** Pravidlá, ktoré platia v module (UI: či zobraziť sekciu „Kontrola súvislostí“). */
export function pravidlaModulu(modulKod: string): Pravidlo[] {
  return PRAVIDLA.filter((p) => p.moduly.includes(modulKod))
}

/** Predmet zodpovedá vzoru: niektorý vzor (a niektorý z `aj`) je začiatkom slova, žiadne vylúčenie nie je. */
export function zodpoveda(predmet: string, vzor: Vzor): boolean {
  const t = ` ${normalizuj(predmet)}`
  const ma = (v: string) => t.includes(` ${v}`)
  return vzor.vzory.some(ma) && (vzor.aj === undefined || vzor.aj.some(ma)) && !(vzor.vylucit ?? []).some(ma)
}

function zoznamA(slova: string[]): string {
  return slova.length <= 1 ? (slova[0] ?? '') : `${slova.slice(0, -1).join(', ')} a ${slova.at(-1)}`
}

/** „je“ / „sú“, „patrí“ / „patria“ … podľa počtu požiadaviek vo vete. */
function sloveso(pocet: number, jedno: string, viac: string): string {
  return pocet > 1 ? viac : jedno
}

function nazovModulu(rozpocet: Rozpocet, kod: string): string {
  return rozpocet.moduly.find((m) => m.kod === kod)?.nazov ?? MODULY.find((m) => m.kod === kod)?.nazov ?? kod
}

/**
 * Iný konfigurátor, ktorý poznámka súvislosti menuje (kolo k23 a-C4): požiadavka tam patrí, je tam iba mimo súčtu, bez
 * množstva, alebo je tam konfigurátor vypnutý – panel k nemu dá „Otvoriť <konfigurátor>“ (krok, kde požiadavku rieši
 * dlaždica, ak ju definícia má). Otvorený konfigurátor ani „viac konfigurátorov“ tu nie sú.
 */
export type InyKonfigurator = { kod: string; poziadavky: Poziadavka[] }

/** Generátor id nových položiek (UUID; testy podajú deterministický). */
export type NoveId = () => string

/** Modul, kam požiadavka patrí (prvý v `moduly`, inak modul pravidla). */
function domovPoziadavky(z: Poziadavka, modulKod: string): string {
  return z.moduly?.[0] ?? modulKod
}

/**
 * Vyhodnotí pravidlá modulu. Návrhy na doplnenie majú operácie `polozka.pridaj` a rozdiel od enginu;
 * id návrhu pridelí server pri uložení do `ai_navrh`. `vysledok` je výsledok enginu otvoreného modulu; výsledky
 * ostatných modulov (množstvá položiek pri súvislosti cez dva konfigurátory) sa dopočítajú, iba ak treba.
 */
export function vyhodnotSuvislosti(
  rozpocet: Rozpocet,
  modulKod: string,
  moznosti: { noveId?: NoveId; vysledok?: VysledokModulu; vysledokZakazky?: VysledokZakazky } = {},
): (KontrolaSuvislosti & { novyNavrh: NovyNavrh | null; ine: InyKonfigurator[] })[] {
  const modul = rozpocet.moduly.find((m) => m.kod === modulKod)
  if (!modul) return []
  const pravidla = pravidlaModulu(modulKod)
  if (pravidla.length === 0) return []
  const noveId = moznosti.noveId ?? (() => crypto.randomUUID())
  let zakazka = moznosti.vysledokZakazky
  const vysledokZakazky = () => (zakazka ??= vypocitajZakazku(rozpocet))
  const vysledok = moznosti.vysledok ?? moznosti.vysledokZakazky?.moduly[modulKod] ?? vysledokZakazky().moduly[modulKod]
  const poradie = vysledok?.poradiePoloziek ?? modul.polozky.map((p) => p.id)
  const polozky = poradie.map((id) => modul.polozky.find((p) => p.id === id)).filter((p): p is Polozka => p !== undefined)
  const bezMnozstva = (p: Polozka, kod: string) => {
    const v = kod === modulKod ? vysledok : vysledokZakazky().moduly[kod]
    return v?.polozky[p.id]?.bezMnozstva ?? p.mnozstvo === null
  }
  /** položky, v ktorých sa požiadavka hľadá (modul pravidla v poradí enginu, ostatné v poradí modulu) */
  const polozkyModulu = (kod: string): { m: Modul; polozky: readonly Polozka[] } | null => {
    if (kod === modulKod) return { m: modul, polozky }
    const m = rozpocet.moduly.find((x) => x.kod === kod)
    return m ? { m, polozky: m.polozky } : null
  }

  /** jediný iný konfigurátor, v ktorom sú nájdené položky; null = otvorený modul alebo viac konfigurátorov */
  const inyModul = (najdene: readonly { kod: string }[]): string | null => {
    const kody = [...new Set(najdene.map((x) => x.kod))]
    return kody.length === 1 && kody[0] !== modulKod ? (kody[0] as string) : null
  }

  /** riadky prác iného konfigurátora, z ktorých plôch sa riadok ráta (kolo k21 B13) */
  const prace = riadkyPlochPrace(rozpocet, modul)

  /** položka s kladným množstvom (engine – aj naviazaná na výmeru); bez množstva alebo 0 = v rozpočte nič nie je */
  const sMnozstvom = (p: Polozka) => {
    const q = vysledok?.polozky[p.id]?.mnozstvo ?? p.mnozstvo
    return q !== null && d(q).gt(0)
  }

  const out: (KontrolaSuvislosti & { novyNavrh: NovyNavrh | null; ine: InyKonfigurator[] })[] = []
  for (const pravidlo of pravidla) {
    // spúšťač bez množstva (alebo 0) súvislosť nespustí (kolo k19 C9 – zákazka spred konfigurátora: 36 položiek
    // klimatizácií bez množstva by inak dali „✓ Potrubie … má drážkovanie“ nad rozpočtom 0,00 €)
    const spustace = spustacePravidla(polozky, pravidlo, modulKod, prace).filter(sMnozstvom)
    if (spustace.length === 0) continue

    const chybajuce: Poziadavka[] = []
    /** `kod` = iný konfigurátor, v ktorom sú jediné nájdené položky (null = otvorený modul alebo viac modulov) */
    const lenMimo: { z: Poziadavka; kod: string | null }[] = []
    const lenVypnute: { z: Poziadavka; kod: string }[] = []
    const lenBezMnozstva: { z: Poziadavka; kod: string | null }[] = []
    const splnajuce: Polozka[] = []
    for (const z of pravidlo.poziadavky) {
      const najdene = najdiPoziadavku(z, modulKod, polozkyModulu)
      const vPonuke = najdene.filter((x) => x.p.zapocitana && x.zapnuty)
      if (vPonuke.length === 0) {
        const vypnuty = najdene.find((x) => !x.zapnuty)
        const zapnute = najdene.filter((x) => x.zapnuty)
        if (zapnute.length > 0) lenMimo.push({ z, kod: inyModul(zapnute) })
        else if (vypnuty) lenVypnute.push({ z, kod: vypnuty.kod })
        else chybajuce.push(z)
        continue
      }
      splnajuce.push(...vPonuke.map((x) => x.p))
      if (vPonuke.every((x) => bezMnozstva(x.p, x.kod))) lenBezMnozstva.push({ z, kod: inyModul(vPonuke) })
    }

    const nesplnene = [...chybajuce, ...lenMimo.map((x) => x.z), ...lenVypnute.map((x) => x.z)]
    const stav = nesplnene.length > 0 ? 'chyba' : lenBezMnozstva.length > 0 ? 'upozornenie' : 'splnene'
    const text =
      nesplnene.length > 0
        ? `${pravidlo.podmet} ${pravidlo.mnozne ? 'nemajú' : 'nemá'} ${zoznamA(pravidlo.poziadavky.filter((z) => nesplnene.includes(z)).map((z) => z.nazov))}`
        : pravidlo.textSplnene
    const poznamky: string[] = []
    for (const [kod, z] of poModuloch(lenMimo)) {
      const kde = kod === null ? '' : ` v konfigurátore „${nazovModulu(rozpocet, kod)}“`
      poznamky.push(`${zoznamA(z)} ${sloveso(z.length, 'je', 'sú')} iba v položke mimo súčtu${kde} – v ponuke nebude.`)
    }
    for (const kod of new Set(lenVypnute.map((x) => x.kod))) {
      const z = lenVypnute.filter((x) => x.kod === kod).map((x) => x.z.nominativ)
      poznamky.push(`${zoznamA(z)} ${sloveso(z.length, 'je', 'sú')} iba v konfigurátore „${nazovModulu(rozpocet, kod)}“, ktorý je vypnutý – v ponuke nebude.`)
    }
    const inde = chybajuce.filter((z) => domovPoziadavky(z, modulKod) !== modulKod)
    for (const kod of new Set(inde.map((z) => domovPoziadavky(z, modulKod)))) {
      const z = inde.filter((x) => domovPoziadavky(x, modulKod) === kod).map((x) => x.nominativ)
      // kolo k23 (a-C4): bez „doplňte položku tam“ – v konfigurátore s dlaždicami to položka nie je; panel pridá
      // „Otvoriť <konfigurátor>“ (`ine`)
      poznamky.push(`${zoznamA(z)} ${sloveso(z.length, 'patrí', 'patria')} do konfigurátora „${nazovModulu(rozpocet, kod)}“.`)
    }
    for (const [kod, z] of poModuloch(lenBezMnozstva)) {
      const kde = kod === null ? '' : ` v konfigurátore „${nazovModulu(rozpocet, kod)}“`
      poznamky.push(`${zoznamA(z)}${kde} ${sloveso(z.length, 'nemá', 'nemajú')} zadané množstvo.`)
    }

    const doModulu = chybajuce.filter((z) => domovPoziadavky(z, modulKod) === modulKod)
    const novyNavrh = doModulu.length > 0 ? navrhDoplnenia(rozpocet, modul, spustace.at(-1) as Polozka, doModulu, pravidlo, noveId) : null
    // konfigurátory, ktoré poznámka menuje (iný než otvorený) a požiadavky, ktoré tam sú alebo patria (kolo k23 a-C4)
    const ine = new Map<string, Poziadavka[]>()
    const doIneho = (kod: string | null, z: Poziadavka) => {
      if (kod === null || kod === modulKod) return
      const x = ine.get(kod) ?? []
      if (!x.includes(z)) ine.set(kod, [...x, z])
    }
    for (const x of lenMimo) doIneho(x.kod, x.z)
    for (const x of lenVypnute) doIneho(x.kod, x.z)
    for (const z of inde) doIneho(domovPoziadavky(z, modulKod), z)
    for (const x of lenBezMnozstva) doIneho(x.kod, x.z)
    out.push({
      pravidlo: pravidlo.kod,
      stav,
      text,
      poznamka: poznamky.length > 0 ? poznamky.join(' ') : null,
      spustace: spustace.map((p) => ({ id: p.id, predmet: p.predmet })),
      splnajuce: unikatne(splnajuce).map((p) => ({ id: p.id, predmet: p.predmet })),
      navrh: null,
      novyNavrh,
      povod: 'pravidlo',
      ine: [...ine].map(([kod, poziadavky]) => ({ kod, poziadavky })),
    })
  }
  return out
}

/**
 * Spúšťače pravidla: započítané položky so vzorom spúšťača, ktoré nie sú samy požiadavkou („Špárovanie obkladu“). Kolo
 * k21 (B13): aj hlavný riadok výskytu z plôch práce iného konfigurátora (`prace` – `riadkyPlochPrace`), keď práca, z ktorej
 * plôch sa ráta, spĺňa niektorú požiadavku pravidla v tom konfigurátore – materiál patrí k tej práci, nech sa volá
 * akokoľvek („Mozaika 30 × 30“ k „Montáž obkladu 120 × 60 cm“).
 */
function spustacePravidla(polozky: readonly Polozka[], pravidlo: Pravidlo, modulKod: string, prace: ReadonlyMap<string, readonly NajdenaPolozka[]> = new Map()): Polozka[] {
  const jePoziadavkou = (p: Polozka) => pravidlo.poziadavky.some((z) => zodpoveda(p.predmet, z))
  const zPrace = (p: Polozka) => (prace.get(p.id) ?? []).some((x) => pravidlo.poziadavky.some((z) => (z.moduly ?? [modulKod]).includes(x.kod) && zodpoveda(x.p.predmet, z)))
  return polozky.filter((p) => p.zapocitana && !jePoziadavkou(p) && (zodpoveda(p.predmet, pravidlo.spustac) || zPrace(p)))
}

/**
 * Riadky prác iného konfigurátora, z ktorých plôch sa ráta hlavný riadok výskytu modulu (kolo k21 B13): výskyt so zdrojom
 * plochy práce má v `plochy` id výskytov práce zdroja (`Vyskyt.plochy`), hlavný riadok práce je `<výskyt>:hl`. Iba
 * zapnutý zdroj; id riadku modulu → riadky prác. Bez plôch prázdne.
 */
function riadkyPlochPrace(rozpocet: Rozpocet, modul: Modul): Map<string, NajdenaPolozka[]> {
  const out = new Map<string, NajdenaPolozka[]>()
  if (!modul.konfig) return out
  const plochy = new Map<string, readonly string[]>()
  for (const stav of Object.values(modul.konfig.dlazdice)) for (const v of stav.zapnuta ? stav.vyskyty : []) if ((v.plochy?.length ?? 0) > 0) plochy.set(`${v.id}:hl`, v.plochy as string[])
  if (plochy.size === 0) return out
  for (const p of modul.polozky) {
    const ids = p.konfigKluc === null ? undefined : plochy.get(p.konfigKluc)
    if (!ids) continue
    const kluce = new Set(ids.map((id) => `${id}:hl`))
    const najdene: NajdenaPolozka[] = []
    for (const m of rozpocet.moduly) {
      if (m.kod === modul.kod || !m.zapnuty) continue
      for (const x of m.polozky) if (x.konfigKluc !== null && kluce.has(x.konfigKluc)) najdene.push({ p: x, kod: m.kod, zapnuty: true })
    }
    if (najdene.length > 0) out.set(p.id, najdene)
  }
  return out
}

type NajdenaPolozka = { p: Polozka; kod: string; zapnuty: boolean }

/** Položky, ktoré požiadavku spĺňajú vzorom, v moduloch požiadavky (otvorený modul sa ráta ako zapnutý). */
function najdiPoziadavku(z: Poziadavka, modulKod: string, polozkyModulu: (kod: string) => { m: Modul; polozky: readonly Polozka[] } | null): NajdenaPolozka[] {
  const najdene: NajdenaPolozka[] = []
  for (const kod of z.moduly ?? [modulKod]) {
    const x = polozkyModulu(kod)
    if (!x) continue
    for (const p of x.polozky) if (zodpoveda(p.predmet, z)) najdene.push({ p, kod, zapnuty: kod === modulKod || x.m.zapnuty })
  }
  return najdene
}

/**
 * Stav požiadavky pravidla: `chyba` = nikde ju niet (návrh „Pridať položku“ ju doplní, ak patrí do otvoreného modulu –
 * `doModulu`), `inde` = je iba mimo súčtu alebo vo vypnutom konfigurátore, `splnena` = je v ponuke.
 */
export type StavPoziadavky = { poziadavka: Poziadavka; stav: 'chyba' | 'inde' | 'splnena'; doModulu: boolean }

/**
 * Stav požiadaviek pravidla v module – to isté porovnanie ako `vyhodnotSuvislosti` (spúšťače, začiatky slov, započítanie,
 * zapnutý konfigurátor), iba bez enginu: množstvá a poradie položiek o splnení nerozhodujú. Dynamický konfigurátor ním
 * nasucho overí, či zapnutie práce chýbajúcu vec naozaj pridá (kolo k12, `lib/konfigurator/dynamicky/suvislosti.ts`).
 * null = modul neexistuje alebo pravidlo sa v ňom nespustí.
 */
export function stavPoziadaviek(rozpocet: Rozpocet, modulKod: string, pravidlo: Pravidlo): StavPoziadavky[] | null {
  const modul = rozpocet.moduly.find((m) => m.kod === modulKod)
  if (!modul || spustacePravidla(modul.polozky, pravidlo, modulKod, riadkyPlochPrace(rozpocet, modul)).length === 0) return null
  const polozkyModulu = (kod: string) => {
    const m = kod === modulKod ? modul : rozpocet.moduly.find((x) => x.kod === kod)
    return m ? { m, polozky: m.polozky } : null
  }
  return pravidlo.poziadavky.map((z) => {
    const najdene = najdiPoziadavku(z, modulKod, polozkyModulu)
    const stav = najdene.some((x) => x.p.zapocitana && x.zapnuty) ? 'splnena' : najdene.length > 0 ? 'inde' : 'chyba'
    return { poziadavka: z, stav, doModulu: domovPoziadavky(z, modulKod) === modulKod }
  })
}

/** Požiadavky (nominatív) podľa konfigurátora poznámky, v poradí pravidla. */
function poModuloch(x: readonly { z: Poziadavka; kod: string | null }[]): [string | null, string[]][] {
  const out = new Map<string | null, string[]>()
  for (const { z, kod } of x) out.set(kod, [...(out.get(kod) ?? []), z.nominativ])
  return [...out]
}

function unikatne(p: Polozka[]): Polozka[] {
  return [...new Map(p.map((x) => [x.id, x])).values()]
}

/** Návrh „Pridať položku“: nové položky bez množstva, MJ a ceny na koniec sekcie (posledného) spúšťača. */
function navrhDoplnenia(
  rozpocet: Rozpocet,
  modul: Modul,
  spustac: Polozka,
  chybajuce: Poziadavka[],
  pravidlo: Pravidlo,
  noveId: NoveId,
): NovyNavrh | null {
  const operacie: Operacia[] = chybajuce.flatMap((z) => pridajPolozku(modul.kod, spustac.sekciaId, novaPolozka(noveId(), { predmet: z.novaPolozka })))
  const r = rozdielDavky(rozpocet, operacie)
  if (!r.ok) return null
  const nazvy = chybajuce.map((z) => `„${z.novaPolozka}“`)
  const sekcia = modul.sekcie.find((s) => s.id === spustac.sekciaId)?.nazov
  return {
    typ: 'suvislost',
    nazov: `Pridať ${nazvy.join(' a ')}`,
    modul: modul.kod,
    operacie,
    rozdiel: r.rozdiel,
    vysvetlenie:
      `${pravidlo.podmet} ${pravidlo.mnozne ? 'vyžadujú' : 'vyžaduje'} aj ${zoznamA(chybajuce.map((z) => z.nazov))}. Položka sa pridá na koniec sekcie` +
      `${sekcia ? ` „${sekcia}“` : ''} bez množstva, MJ a ceny – doplňte ich. Zdroj: pravidlo kontroly súvislostí.`,
    zdroje: [{ typ: 'pravidlo', popis: 'pravidlo kontroly súvislostí', pravidlo: pravidlo.kod }],
    povod: 'engine',
  }
}
