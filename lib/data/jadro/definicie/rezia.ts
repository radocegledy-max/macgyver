/**
 * Definícia konfigurátora 18 Režijné náklady (docs/KONFIGURATOR-REZIA.md §2.2) – 21 činností koordinácie a dohľadu
 * (jedna dlaždica = jedna položka cenníka, MJ hod, predvolené hodiny z Excelu) v piatich etapách stavby. Každá činnosť
 * má väzbu na obsah zákazky (`kZakazke`, J-N6-1): štart „Podľa zákazky“ pridá tie, ktorých väzba platí, pás doplnenia
 * ponúkne tie, ktoré pribudli. Súčty v hodinách (`sucetMnozstva`), profesia do riadku (`udajeDoRiadku`). Zdroj pre
 * naplnenie (`lib/data/jadro/naplnenie/rezia.ts`) – revízia 1; 0 nových položiek, 0 cien „príklad“, 0 vlastných
 * prirážok (17,50 × 2 = 35,00 – predaj cenníka sedí s prirážkou modulu 1,0).
 *
 * Väzby sú slová začiatkov slov bez diakritiky nad predmetom a sekciou položiek ostatných konfigurátorov (aj
 * „Pôvodných položiek“ z Excelu) – nie nad ich definíciami (§2.2.3, §8.1 bod 1).
 */
import type { Cislo } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, Dlazdica, Krok, ObsahModulu, RychlyStart, VazbaNaZakazku } from '@/lib/kalkulacia/konfigurator/typy'
import type { OdkazyNaplnenia } from '../naplnenie/typy'
import { vs } from './drez'

export const KOD_MODULU_18 = 'rezijne-naklady'

/** Jediná sekcia cenníka aj Excelu. */
export const SEKCIA_18 = 'Práca'

const P = 'stavba-praca'
const SAN = 'baterie-sanita-obklad-dlazba-radiatory'

/** Jedna činnosť: id, názov dlaždice, ikona, predvolené hodiny, položka cenníka (= riadok), väzba, frázy agenta. */
type Cinnost = { id: string; nazov: string; ikona: string; hodiny: Cislo; polozka: string; vazba: VazbaNaZakazku; frazy: string[] }

const o = (modul: string, co: string, x: Omit<ObsahModulu, 'modul' | 'co'> = {}): ObsahModulu => ({ modul, ...x, co })
const obsah = (...x: ObsahModulu[]): VazbaNaZakazku => ({ obsah: x })

/** Kroky a činnosti (§2.2.2) – hodiny = Excel D7 – D27, väzby §2.2.3. */
export const CINNOSTI_18: readonly { krok: Pick<Krok, 'id' | 'nazov' | 'otazka'>; cinnosti: readonly Cinnost[] }[] = [
  {
    krok: { id: 'rozvody', nazov: 'Búranie a rozvody', otazka: 'Na čo bude treba dohliadať pri búraní a rozvodoch?' },
    cinnosti: [
      {
        id: 'demElektro',
        nazov: 'Demontáž elektroinštalácie',
        ikona: 'zasuvka',
        hodiny: '1',
        polozka: 'Koordinácia prác a dohľad pri demontáži elektro zariadení',
        vazba: obsah(o('elektroinstalacia', 'elektroinštalácia')),
        frazy: ['dohlad pri demontazi elektro', 'demontaz elektro zariadeni'],
      },
      {
        id: 'demVoda',
        nazov: 'Demontáž vodoinštalácie',
        ikona: 'rura',
        hodiny: '1',
        polozka: 'Koordinácia prác a dohľad pri demontáži vodoinštalačného zariadenia',
        vazba: obsah(o('zdravotechnika', 'zdravotechnika'), o(SAN, 'batérie a sanita')),
        frazy: ['dohlad pri demontazi vody', 'demontaz vodoinstalacneho zariadenia'],
      },
      {
        id: 'buranie',
        nazov: 'Búracie práce',
        ikona: 'buranie',
        hodiny: '1',
        polozka: 'Koordinácia prác a dohľad pri búracích a demontážnych prácach',
        vazba: obsah(o(P, 'búracie práce', { sekcia: ['prace burac'] }), o(P, 'búracie práce', { predmet: ['demont', 'odstran', 'buran', 'vybur'] })),
        frazy: ['dohlad pri burani', 'dohlad pri buracich pracach'],
      },
      {
        id: 'vyvodyVoda',
        nazov: 'Vymeranie vývodov vody',
        ikona: 'rozvody',
        hodiny: '1',
        polozka: 'Vymeranie a zakreslenie vývodov vody, odpadu a koordinácia prác',
        vazba: obsah(o('zdravotechnika', 'zdravotechnika')),
        frazy: ['vyvody vody', 'zakreslenie vyvodov vody'],
      },
      {
        id: 'vyvodyElektro',
        nazov: 'Vymeranie elektrických vývodov',
        ikona: 'kabel',
        hodiny: '4',
        polozka: 'Vymeranie a zakreslenie elektroinštalačných vývodov a koordinácia prác',
        vazba: obsah(o('elektroinstalacia', 'elektroinštalácia')),
        frazy: ['elektricke vyvody', 'zakreslenie elektro vyvodov'],
      },
    ],
  },
  {
    krok: { id: 'stavba', nazov: 'Stavba a povrchy', otazka: 'Ktoré stavebné práce budete koordinovať a kontrolovať?' },
    cinnosti: [
      {
        id: 'murovanie',
        nazov: 'Murárske práce',
        ikona: 'tehly',
        hodiny: '4',
        polozka: 'Koordinácia a kontrola stavby, etapa murárske práce',
        vazba: obsah(o(P, 'murárske práce', { sekcia: ['prace murar'] })),
        frazy: ['dohlad pri murovani', 'kontrola murarskych prac'],
      },
      {
        id: 'povrchy',
        nazov: 'Stierky a maľovanie',
        ikona: 'valcek',
        hodiny: '2',
        polozka: 'Koordinácia a kontrola stavby (povrchy)',
        vazba: obsah(o(P, 'maľovanie', { sekcia: ['prace maliar'] }), o(P, 'stierky', { predmet: ['stierk'] })),
        frazy: ['dohlad pri povrchoch', 'kontrola povrchov'],
      },
      {
        id: 'nivelizacia',
        nazov: 'Príprava podlahy a nivelizácia',
        ikona: 'vodovaha',
        hodiny: '2',
        polozka: 'Koordinácia a kontrola pri príprave povrchu podlahy a zameranie (nivelizácia)',
        vazba: obsah(o(P, 'nivelizácia', { predmet: ['nivel'] }), o('podlaha', 'nová podlaha')),
        frazy: ['dohlad pri nivelizacii', 'priprava povrchu podlahy'],
      },
      {
        id: 'dlazba',
        nazov: 'Kladenie dlažby a obkladu',
        ikona: 'dlazba',
        hodiny: '3',
        polozka: 'Koordinácia a kontrola pri kladení dlažby',
        vazba: obsah(o(P, 'dlažba alebo obklad', { predmet: ['dlazb', 'obklad'], okrem: ['demont', 'odstran'] }), o(SAN, 'dlažba alebo obklad', { predmet: ['dlazb', 'obklad'] })),
        frazy: ['dohlad pri dlazbe', 'dohlad pri obklade', 'kontrola pri kladeni dlazby'],
      },
      {
        id: 'podlaha',
        nazov: 'Kladenie podlahy',
        ikona: 'parkety',
        hodiny: '3',
        polozka: 'Koordinácia a kontrola pri kladení podlahy',
        vazba: obsah(o('podlaha', 'nová podlaha'), o(P, 'plávajúca podlaha', { predmet: ['plavajuc'] })),
        frazy: ['dohlad pri podlahe', 'kontrola pri kladeni podlahy'],
      },
    ],
  },
  {
    krok: { id: 'oknaDvere', nazov: 'Okná a dvere', otazka: 'Pri osádzaní čoho budete na stavbe?' },
    cinnosti: [
      {
        id: 'okna',
        nazov: 'Osádzanie okien',
        ikona: 'okno',
        hodiny: '2',
        polozka: 'Koordinácia prác a dohľad pri osádzaní okien',
        vazba: obsah(o('okna', 'okná')),
        frazy: ['dohlad pri oknach', 'dohlad pri osadzani okien'],
      },
      {
        id: 'bezpDvere',
        nazov: 'Bezpečnostné dvere',
        ikona: 'zamok',
        hodiny: '3',
        polozka: 'Koordinácia prác a dohľad pri osádzaní bezpečnostných dverí',
        vazba: obsah(
          o('dvere', 'bezpečnostné dvere', { predmet: ['bezpecnost', 'vstupn'] }),
          o('dvere', 'bezpečnostné dvere', { sekcia: ['vstupn'] }),
          o(P, 'bezpečnostné dvere', { predmet: ['bezpecnost'] }),
        ),
        frazy: ['dohlad pri bezpecnostnych dverach', 'dohlad pri osadzani dveri'],
      },
      {
        id: 'puzdro',
        nazov: 'Stavebné púzdro',
        ikona: 'posuv',
        hodiny: '1',
        polozka: 'Koordinácia prác a dohľad pri osádzaní stavebného púzdra',
        vazba: obsah(o('dvere', 'stavebné púzdro', { predmet: ['puzdr'] }), o('dvere', 'stavebné púzdro', { sekcia: ['puzdr'] }), o(P, 'stavebné púzdro', { predmet: ['puzdr'] })),
        frazy: ['dohlad pri puzdre', 'dohlad pri osadzani puzdra'],
      },
    ],
  },
  {
    krok: { id: 'nabytok', nazov: 'Nábytok a vybavenie', otazka: 'Pri čom budete pri nábytku a vybavení?' },
    cinnosti: [
      {
        id: 'zameranie',
        nazov: 'Zameranie nábytku',
        ikona: 'meter',
        hodiny: '3',
        polozka: 'Dohľad pri zameraní nábytku',
        vazba: obsah(o('vstavany-nabytok', 'vstavaný nábytok')),
        frazy: ['dohlad pri zamerani nabytku'],
      },
      {
        id: 'montazNabytku',
        nazov: 'Montáž nábytku',
        ikona: 'skrina',
        hodiny: '7',
        polozka: 'Dohľad pri montáži nábytku',
        vazba: obsah(o('vstavany-nabytok', 'vstavaný nábytok')),
        frazy: ['dohlad pri montazi nabytku'],
      },
      {
        id: 'spotrebice',
        nazov: 'Elektrika v nábytku a spotrebiče',
        ikona: 'umyvacka',
        hodiny: '1',
        polozka: 'Dohľad pri montáži elektriky v nábytku a spustení spotrebičov do prevádzky',
        vazba: obsah(o('elektrospotrebice', 'spotrebiče'), o('vstavany-nabytok', 'vstavaný nábytok')),
        frazy: ['spustenie spotrebicov', 'dohlad pri spotrebicoch'],
      },
      {
        id: 'tienenie',
        nazov: 'Tieniaca technika',
        ikona: 'garniza',
        hodiny: '2',
        polozka: 'Tieniaca technika zameranie a inštalácia',
        vazba: obsah(
          o('mobiliar', 'tieniaca technika', { predmet: ['kolajnic', 'zaves', 'zaluz', 'rolet', 'tienia', 'garniz'] }),
          o(P, 'tieniaca technika', { predmet: ['garniz'] }),
          o('okna', 'tieniaca technika', { predmet: ['zaluz', 'rolet', 'tienia'] }),
        ),
        frazy: ['zameranie tieniacej techniky', 'instalacia tieniacej techniky'],
      },
      {
        id: 'mobiliar',
        nazov: 'Mobiliár',
        ikona: 'sedacka',
        hodiny: '3',
        polozka: 'Mobiliár dodanie a inštalácia',
        vazba: obsah(o('mobiliar', 'mobiliár'), o('calunenie', 'čalúnenie')),
        frazy: ['dodanie mobiliaru', 'instalacia mobiliaru'],
      },
    ],
  },
  {
    krok: { id: 'odovzdanie', nazov: 'Odovzdanie', otazka: 'Čo patrí k dokončeniu a odovzdaniu?' },
    cinnosti: [
      {
        id: 'finalizacia',
        nazov: 'Dokončovacie práce',
        ikona: 'prilba',
        hodiny: '5',
        polozka: 'Dohľad pri finalizovaní stavby a ukončovacích prácach',
        vazba: obsah(o(P, 'stavebné práce')),
        frazy: ['dohlad pri dokoncovacich pracach', 'finalizacia stavby'],
      },
      {
        id: 'finalElektro',
        nazov: 'Vypínače a svietidlá',
        ikona: 'vypinac',
        hodiny: '2',
        polozka: 'Dohľad pri finalizovaní stavby a ukončovacích prácach (vypínače, svietidlá)',
        vazba: obsah(o('elektroinstalacia', 'elektroinštalácia'), o('svietidla', 'svietidlá')),
        frazy: ['dohlad pri vypinacoch a svietidlach', 'finalizacia elektro'],
      },
      {
        id: 'odovzdanie',
        nazov: 'Odovzdanie stavby',
        ikona: 'protokol',
        hodiny: '1',
        polozka: 'Odovzdanie stavby, preberacie protokoly a revízne správy',
        vazba: { vzdy: true },
        frazy: ['preberacie protokoly', 'revizne spravy'],
      },
    ],
  },
]

/** Definícia 18 s odkazmi na cenník podľa `k` (chýbajúca položka = dlaždica bez ceny). */
export function definiciaRezia(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const dlazdica = (c: Cinnost): Dlazdica => {
    const id = k.kat(c.polozka)
    return {
      id: c.id,
      nazov: c.nazov,
      ikona: c.ikona,
      mj: 'hod',
      sekcia: null,
      nazovHlavnej: 'Koordinácia',
      mnozstvo: { druh: 'kusy', predvolene: c.hodiny },
      cena: id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id },
      parametre: [],
      sucasti: [],
      // názov položky cenníka zo snímky (bez položky názov dlaždice)
      nazovRiadku: [{ material: true }],
      opakovanie: null,
      skupinaMiestnosti: null,
      odpocty: [],
      navrhMnozstva: null,
      novyVyskyt: {},
      kZakazke: c.vazba,
      frazy: c.frazy,
    }
  }
  const sekcia = (() => {
    const s = k.sekcia(CINNOSTI_18[0]!.cinnosti[0]!.polozka)?.trim() ?? ''
    return s === '' ? SEKCIA_18 : s.slice(0, 200)
  })()
  return {
    format: 1,
    modulKod: KOD_MODULU_18,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná činnosť', mjVlastnej: 'hod' },
    kroky: CINNOSTI_18.map(({ krok, cinnosti }) => ({ ...krok, sekcia, dlazdice: cinnosti.map(dlazdica), detaily: null, odporucania: [], vlastnaPraca: true })),
    rychleStarty: RYCHLE_STARTY_18,
    predajZCennika: true,
    udajeDoRiadku: true,
    sucetMnozstva: { mj: 'hod' },
  }
}

/** Dva štarty (§2.1.2): „Podľa zákazky“ (väzby) a celá rekonštrukcia ako vo vzore (všetkých 21 s hodinami Excelu). */
export const RYCHLE_STARTY_18: RychlyStart[] = [
  { id: 'zakazka', nazov: 'Podľa zákazky', ikona: 'prepoj', vyskyty: [], podlaZakazky: true, frazy: ['rezia podla zakazky', 'reziu podla zakazky', 'dopln reziu'] },
  { id: 'vzor', nazov: 'Celá rekonštrukcia ako vo vzore', ikona: 'domov', vyskyty: CINNOSTI_18.flatMap((x) => x.cinnosti.map((c) => vs(c.id))) },
]
