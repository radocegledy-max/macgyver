/**
 * Definícia konfigurátora 01 Stavba – práca – celá schválená ukážka
 * (docs/dizajn/konfigurator-dynamicky/ukazka-01-stavba-praca.html: KROKY, RYCHLY) v schéme
 * docs/KONFIGURATOR-DYNAMICKY.md §3. Zdroj pre seed (`definicie-seed.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom**:
 * - `kat('…')` – položka musí existovať (presná zhoda názvu, aktívna, modul stavba-praca); chýbajúca → voľba bez ceny;
 * - `nova('…')` – nová položka pre voľbu z ukážky (`NOVE_POLOZKY_01`), seed ju založí s cenou „príklad – overte“.
 *
 * Čisté dáta bez DB – testy generátora ich skladajú s vlastným prekladom názvov na id.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import type {
  Cena,
  CastSablony,
  ClenPlochy,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  Parameter,
  PodmienkaVyskytu,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaZaklad,
  VyberMiestnosti,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'

export const KOD_MODULU_01 = 'stavba-praca'

/** Preklad názvu položky cenníka na jej id (seed: databáza, testy: pevná mapa). null = položka nie je. */
export type OdkazyKatalogu = {
  kat(nazov: string): Uuid | null
  nova(polozka: NovaPolozkaCennika): Uuid | null
}

export type NovaPolozkaCennika = {
  nazov: string
  /** MJ v cenníku (ako položky vzoru: „m2“, „bm“) */
  mj: string
  sekcia: string
  /** predaj / MJ z ukážky (pri prirážke 20 %) – seed ho prepočíta na nákup */
  prikladPredaj: Cislo
}

/**
 * Nákup / MJ príkladu z ukážky: predaj pri prirážke modulu (01: 20 %, 02: predvolená prirážka konfigurátora)
 * prepočítaný na nákup (§8.3; docs/KONFIGURATOR-MATERIAL.md §8.1 bod 5). 01 na centy (`miesta` 2 – tak je
 * v prevádzke); 02 na desaťcenty (`miesta` 1): nákup v cenníku je okrúhly (12,60 €) a predaj v zákazke vyjde na centy
 * (13,86 €) – s nákupom na centy či 4 miesta vychádzal predaj 13,904 € alebo 16,0001 €.
 */
export function nakupPrikladu(predaj: Cislo, prirazka: Cislo = '0.2', miesta = 2): Cislo {
  return cislo(d(predaj).div(d(prirazka).plus(1)).toDecimalPlaces(miesta, D.ROUND_HALF_UP))
}

/** 16 nových položiek cenníka pre voľby z ukážky (§8.3, rozhodnutie 2). */
export const NOVE_POLOZKY_01: readonly NovaPolozkaCennika[] = [
  { nazov: 'Pokládka dlažby – formát do 30 cm', mj: 'm2', sekcia: 'Montáž podláh', prikladPredaj: '38' },
  { nazov: 'Pokládka dlažby – formát do 90 cm', mj: 'm2', sekcia: 'Montáž podláh', prikladPredaj: '46' },
  { nazov: 'Pokládka dlažby – formát do 120 cm', mj: 'm2', sekcia: 'Montáž podláh', prikladPredaj: '52' },
  { nazov: 'Pokládka dlažby – formát nad 120 cm', mj: 'm2', sekcia: 'Montáž podláh', prikladPredaj: '60' },
  { nazov: 'Montáž obkladu – formát do 60 cm', mj: 'm2', sekcia: 'Práce obkladačské', prikladPredaj: '40' },
  { nazov: 'Špárovanie obkladu – ostatné formáty', mj: 'm2', sekcia: 'Práce obkladačské', prikladPredaj: '6' },
  { nazov: 'Sokel z dlažby', mj: 'bm', sekcia: 'Montáž podláh', prikladPredaj: '12' },
  { nazov: 'Demontáž nenosnej priečky do 15 cm', mj: 'm2', sekcia: 'Práce búracie', prikladPredaj: '72' },
  { nazov: 'Demontáž nenosnej priečky do 30 cm', mj: 'm2', sekcia: 'Práce búracie', prikladPredaj: '96' },
  { nazov: 'Murovanie do hrúbky 75 mm', mj: 'm2', sekcia: 'Práce murárske', prikladPredaj: '18.3' },
  { nazov: 'Murovanie do hrúbky 125 mm', mj: 'm2', sekcia: 'Práce murárske', prikladPredaj: '19.5' },
  { nazov: 'Murovanie do hrúbky 150 mm', mj: 'm2', sekcia: 'Práce murárske', prikladPredaj: '21' },
  { nazov: 'Nivelizácia do hr. 5 mm', mj: 'm2', sekcia: 'Práce murárske', prikladPredaj: '9.5' },
  { nazov: 'Nivelizácia do hr. 10 mm', mj: 'm2', sekcia: 'Práce murárske', prikladPredaj: '13' },
  { nazov: 'Pokládka plávajúcej podlahy – vinyl', mj: 'm2', sekcia: 'Montáž podláh', prikladPredaj: '9.5' },
  { nazov: 'Pokládka plávajúcej podlahy – drevená', mj: 'm2', sekcia: 'Montáž podláh', prikladPredaj: '14' },
]

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci (predvolené hodnoty polí)
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }
const ROZMER: CastSablony = { rozmer: true }
const VSETKY: VyberMiestnosti = { druh: 'vsetky' }

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, katalog: Uuid | null, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(id, nazov, x), katalog, rozmer: null }
}

function format(a: number, b: number, katalog: Uuid | null = null, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(`f${a}x${b}`, `${a} × ${b}`, x), katalog, rozmer: { a: String(a), b: String(b) } }
}

function par(parameter: string, tvar: 'nazov' | 'male' = 'nazov', predpona = '', vynechatNeutralnu = false): CastSablony {
  return { parameter, tvar, predpona, vynechatNeutralnu }
}

const cenaKat = (katalog: Uuid | null): Cena => (katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog })

type DlazdicaVstup = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mj' | 'mnozstvo' | 'nazovRiadku'> & Partial<Dlazdica>

function dlazdica(x: DlazdicaVstup): Dlazdica {
  return {
    sekcia: null,
    nazovHlavnej: 'Práca',
    cena: { druh: 'ziadna' },
    parametre: [],
    sucasti: [],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...x,
  }
}

/** Dlaždica na kusy s pevným názvom riadku (`ks(…)` v ukážke). */
function kusy(id: string, nazov: string, ikona: string, katalog: Uuid | null, nazovRiadku: string, x: Partial<Dlazdica> = {}): Dlazdica {
  return dlazdica({ id, nazov, ikona, mj: 'ks', mnozstvo: { druh: 'kusy', predvolene: '1' }, nazovRiadku: [nazovRiadku], cena: cenaKat(katalog), ...x })
}

function sucast(x: Pick<Sucast, 'id' | 'nazov' | 'nazovRiadku' | 'cena'> & Partial<Sucast>): Sucast {
  return { mj: null, sekcia: null, mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false, ...x }
}

function clen(id: string, velicina: ClenPlochy['velicina'], podmienka: PodmienkaVyskytu | null = null, parameter: string | null = null): ClenPlochy {
  return { id, velicina, parameter, podmienka }
}

function zMiestnosti(cleny: ClenPlochy[], predvoleneMiestnosti: VyberMiestnosti = VSETKY, odhadPriVlastnom: 'stvorec' | null = null): Dlazdica['mnozstvo'] {
  return { druh: 'miestnosti', cleny, predvoleneMiestnosti, odhadPriVlastnom }
}

function cenovy(x: Pick<Extract<Parameter, { typ: 'cena' }>, 'id' | 'nazov' | 'volby'> & Partial<Extract<Parameter, { typ: 'cena' }>>): Parameter {
  return { typ: 'cena', predvolena: null, podmienka: null, pravidlo: null, ukazCenu: true, vlastna: null, ...x }
}

const vlastnaCena = (text: string, znacky: string[] = []) => ({ druh: 'nazovCena' as const, text, znacky })
const stropyZapnute: PodmienkaVyskytu = { parameter: 'stropy', zapnuty: true }
const stropyVypnute: PodmienkaVyskytu = { parameter: 'stropy', zapnuty: false }
const prepinacStropy: Parameter = { typ: 'prepinac', id: 'stropy', nazov: 'Stropy', kratko: 'aj stropy', podmienka: null }

const NA_LAMINAT: VyberMiestnosti = { druh: 'bezZnaciek', znacky: ['mokra', 'kuchyna', 'vonkajsia'] }
const farebna: PodmienkaVyskytu = { parameter: 'farba', znacka: 'farebna' }
const jednaStena: PodmienkaVyskytu = { vsetky: [farebna, { parameter: 'rozsah', je: ['stena'] }] }

/** Definícia 01 s odkazmi na cenník podľa `k`. */
export function definiciaStavbaPraca(k: OdkazyKatalogu): DefiniciaKonfiguratora {
  const kat = (nazov: string) => k.kat(nazov)
  const nova = (nazov: string) => k.nova(NOVE_POLOZKY_01.find((p) => p.nazov === nazov) as NovaPolozkaCennika)

  const buranie: Krok = {
    id: 'buranie',
    nazov: 'Búranie',
    otazka: 'Čo sa bude búrať a odstraňovať?',
    sekcia: 'Práce búracie',
    dlazdice: [
      dlazdica({
        id: 'priecky',
        nazov: 'Priečky',
        ikona: 'buranie',
        mj: 'm²',
        mnozstvo: { druh: 'rozmer', dlzka: '3' },
        parametre: [
          cenovy({
            id: 'hr',
            nazov: 'Hrúbka',
            vlastna: vlastnaCena('vlastná hrúbka'),
            volby: [
              vCena('h10', 'do 10 cm', kat('Demontáž časti nenosných murovaných stien do hr. 100cm')),
              vCena('h15', 'do 15 cm', nova('Demontáž nenosnej priečky do 15 cm')),
              vCena('h30', 'do 30 cm', nova('Demontáž nenosnej priečky do 30 cm')),
            ],
          }),
        ],
        nazovRiadku: ['Demontáž nenosnej priečky ', par('hr'), ROZMER],
        opakovanie: { pridatText: 'ďalšiu priečku' },
      }),
      dlazdica({
        id: 'omietka',
        nazov: 'Stará omietka',
        ikona: 'skrabka',
        mj: 'm²',
        mnozstvo: zMiestnosti([clen('steny', 'steny'), clen('strop', 'strop', stropyZapnute)]),
        cena: cenaKat(kat('Odstránenie starej omietky vo všetkých miestnostiach')),
        parametre: [prepinacStropy],
        nazovRiadku: ['Odstránenie starej omietky – ', { text: 'steny a stropy', ak: stropyZapnute }, { text: 'steny', ak: stropyVypnute }, M],
      }),
      kusy('parapety', 'Parapety', 'okno', kat('Demontáž parapetných dosiek'), 'Demontáž parapetných dosiek', {
        navrhMnozstva: { text: 'podľa okien', velicina: 'okna', znacka: null },
      }),
      kusy(
        'vchodDem',
        'Vchodové dvere so zárubňou',
        'dvereVon',
        kat('Demontáž pôvodných vchodových dverí a zárubne (výsek zárubne a príprava staveb. otvoru)'),
        'Demontáž pôvodných vchodových dverí a zárubne (výsek zárubne a príprava staveb. otvoru)',
      ),
      kusy('zarubne', 'Oceľové zárubne', 'zarubna', kat('Odstránenie oceľovej zárubne'), 'Odstránenie oceľovej zárubne'),
      kusy(
        'stupacka',
        'Stúpačka',
        'rura',
        kat('Odstránenie časti kovovej konštrukcie pôvodnej stúpačky'),
        'Odstránenie časti kovovej konštrukcie pôvodnej stúpačky',
      ),
    ],
    detaily: null,
    odporucania: [
      {
        podmienka: { vsetky: [{ krok: 'buranie' }, { nie: { dlazdica: 'kontajner' } }] },
        text: 'K búraniu sa hodí kontajner na odpad',
        dlazdica: 'kontajner',
      },
    ],
    vlastnaPraca: true,
  }

  const murovanie: Krok = {
    id: 'murovanie',
    nazov: 'Murovanie a omietky',
    otazka: 'Čo sa bude murovať a omietať?',
    sekcia: 'Práce murárske',
    dlazdice: [
      dlazdica({
        id: 'novePriecky',
        nazov: 'Nové priečky',
        ikona: 'tehly',
        mj: 'm²',
        mnozstvo: { druh: 'rozmer', dlzka: '3' },
        parametre: [
          cenovy({
            id: 'mat',
            nazov: 'Materiál',
            vlastna: vlastnaCena('vlastný materiál'),
            volby: [
              vCena('mur', 'Murovaná', null, { nazovVRiadku: 'Murovanie priečky' }),
              vCena('sdk', 'Sadrokartón', kat('Montáž sádrokartónových stien'), { nazovVRiadku: 'Montáž sádrokartónovej priečky' }),
            ],
          }),
          cenovy({
            id: 'hr',
            nazov: 'Hrúbka',
            predvolena: 'h10',
            podmienka: { parameter: 'mat', je: ['mur'] },
            vlastna: vlastnaCena('vlastná hrúbka'),
            volby: [
              vCena('h5', '5 cm', kat('Murovanie do hrúbky 50 mm')),
              vCena('h75', '7,5 cm', nova('Murovanie do hrúbky 75 mm')),
              vCena('h10', '10 cm', kat('Murovanie do hrúbky 100 mm')),
              vCena('h125', '12,5 cm', nova('Murovanie do hrúbky 125 mm')),
              vCena('h15', '15 cm', nova('Murovanie do hrúbky 150 mm')),
            ],
          }),
        ],
        nazovRiadku: [{ text: 'Priečka – ', ak: { nie: { parameter: 'mat', je: ['mur', 'sdk'] } } }, par('mat'), par('hr', 'nazov', ' '), ROZMER],
        opakovanie: { pridatText: 'ďalšiu priečku' },
      }),
      dlazdica({
        id: 'sdkStrop',
        nazov: 'Sadrokartónový strop',
        ikona: 'strop',
        mj: 'm²',
        mnozstvo: zMiestnosti([clen('strop', 'strop')]),
        cena: cenaKat(kat('Montáž sádrokartónových stropov')),
        nazovRiadku: ['Montáž sádrokartónových stropov', M],
      }),
      dlazdica({
        id: 'stierkovanie',
        nazov: 'Stierkovanie',
        ikona: 'stierka',
        mj: 'm²',
        mnozstvo: zMiestnosti([clen('steny', 'steny'), clen('strop', 'strop', stropyZapnute)]),
        cena: cenaKat(kat('Stierkovanie stien - sadrová omietka')),
        parametre: [prepinacStropy],
        nazovRiadku: ['Stierkovanie ', { text: 'stien a stropov', ak: stropyZapnute }, { text: 'stien', ak: stropyVypnute }, ' – sadrová omietka', M],
        sucasti: [
          sucast({
            id: 'pen',
            nazov: 'Penetrácia',
            nazovRiadku: ['Penetrovanie stien – murárske práce', M],
            cena: cenaKat(kat('Penetrovanie stien murárske práce')),
          }),
          sucast({
            id: 'siet',
            nazov: 'Sieťka',
            nazovRiadku: ['Montáž podomietkovej sieťky', M],
            cena: cenaKat(kat('Montáž podomietkovej sieťky steny')),
          }),
        ],
      }),
      dlazdica({
        id: 'nivelizacia',
        nazov: 'Nivelizácia',
        ikona: 'vodovaha',
        mj: 'm²',
        mnozstvo: zMiestnosti([clen('podlaha', 'podlaha')]),
        parametre: [
          cenovy({
            id: 'hr',
            nazov: 'Hrúbka',
            vlastna: vlastnaCena('vlastná hrúbka'),
            volby: [
              vCena('h3', 'do 3 mm', kat('Nivelizácia do hr. 3 mm')),
              vCena('h5', 'do 5 mm', nova('Nivelizácia do hr. 5 mm')),
              vCena('h10', 'do 10 mm', nova('Nivelizácia do hr. 10 mm')),
            ],
          }),
        ],
        nazovRiadku: ['Nivelizácia ', par('hr'), M],
      }),
      kusy('otvorDv', 'Úprava dverného otvoru', 'zarubna', kat('Úprava dverného otvoru'), 'Úprava dverného otvoru'),
      kusy('spalety', 'Špalety a parapety okien', 'okno', kat('Úprava okenných špaliet a parapetov'), 'Úprava okenných špaliet a parapetov', {
        navrhMnozstva: { text: 'podľa okien', velicina: 'okna', znacka: null },
      }),
      kusy('drazky', 'Drážky po rozvodoch', 'drazka', kat('Vyspravenie drážkovania rozvodov'), 'Vyspravenie drážkovania rozvodov'),
      kusy('vzt', 'Rozvody vzduchotechniky', 'vietor', kat('Montáž rozvodov - vzduchotechnika'), 'Montáž rozvodov - vzduchotechnika'),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }

  const dvere: Krok = {
    id: 'dvere',
    nazov: 'Dvere',
    otazka: 'Koľko dverí sa bude osádzať?',
    sekcia: 'Montáž dverí',
    dlazdice: [
      kusy(
        'bezpDvere',
        'Bezpečnostné vchodové dvere',
        'zamok',
        kat('Osadenie a nastavenie bezpečnostných dverí'),
        'Osadenie a nastavenie bezpečnostných dverí',
        {
          nazovHlavnej: 'Osadenie a nastavenie',
          sucasti: [
            sucast({
              id: 'zar',
              nazov: 'Zárubňa 150 mm a vybetónovanie',
              nazovRiadku: ['Osadenie zárubne 150 mm a vybetónovanie'],
              mj: 'ks',
              cena: cenaKat(kat('Osadenie zárubne 150 mm a vybetónovanie')),
            }),
            sucast({
              id: 'prah',
              nazov: 'Prah a vysprávka špaliet',
              nazovRiadku: ['Montáž príslušenstva prahu a vysprávka špaliet'],
              mj: 'ks',
              cena: cenaKat(kat('Montáž príslušenstva prahu a vysprávka špaliet')),
            }),
          ],
        },
      ),
      kusy('intDvere', 'Interiérové dvere', 'dvere', kat('Osadenie interiérových dverí'), 'Osadenie interiérových dverí', {
        nazovHlavnej: 'Osadenie dverí',
        navrhMnozstva: { text: 'podľa miestností', velicina: 'miestnostiSoZnackou', znacka: 'izba' },
        sucasti: [
          sucast({ id: 'kov', nazov: 'Montáž kovania', nazovRiadku: ['Montáž kovania'], mj: 'ks', cena: cenaKat(kat('Montáž kovania')) }),
          sucast({
            id: 'skr',
            nazov: 'Skrátenie / úprava dverí',
            nazovRiadku: ['Skrátenie/úprava dverí'],
            mj: 'ks',
            cena: cenaKat(kat('Skrátenie/úprava dverí')),
            zapnuta: false,
            upravitelna: true,
          }),
        ],
      }),
      kusy('puzdro', 'Stavebné púzdro pre posuvné dvere', 'posuv', kat('Montáž stavebného púzdra'), 'Montáž stavebného púzdra'),
      dlazdica({
        id: 'doprava',
        nazov: 'Doprava a odvoz odpadu',
        ikona: 'auto',
        mj: 'ks',
        mnozstvo: { druh: 'vypinac' },
        cena: cenaKat(kat('Doprava odvoz odpadu')),
        nazovRiadku: ['Doprava odvoz odpadu'],
      }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }

  const podlahy: Krok = {
    id: 'podlahy',
    nazov: 'Podlahy',
    otazka: 'Aké podlahy sa budú klásť?',
    sekcia: 'Montáž podláh',
    dlazdice: [
      dlazdica({
        id: 'plavajuca',
        nazov: 'Plávajúca podlaha',
        ikona: 'parkety',
        mj: 'm²',
        mnozstvo: zMiestnosti([clen('plocha', 'podlaha')], NA_LAMINAT, 'stvorec'),
        parametre: [
          cenovy({
            id: 'typ',
            nazov: 'Typ',
            vlastna: vlastnaCena('vlastný typ'),
            volby: [
              vCena('lam', 'Laminát', kat('Pokládka plávajúcej podlahy')),
              vCena('vin', 'Vinyl', nova('Pokládka plávajúcej podlahy – vinyl')),
              vCena('drev', 'Drevená', nova('Pokládka plávajúcej podlahy – drevená')),
            ],
          }),
        ],
        nazovRiadku: ['Pokládka plávajúcej podlahy – ', par('typ', 'male'), M],
        sucasti: [
          sucast({
            id: 'sokel',
            nazov: 'Soklové lišty',
            nazovRiadku: ['Montáž soklových profilov', M],
            mj: 'bm',
            cena: cenaKat(kat('Montáž soklových profilov')),
            mnozstvo: { druh: 'miestnosti', velicina: 'obvodBezDveri' },
            upravitelna: true,
          }),
          sucast({
            id: 'prechod',
            nazov: 'Prechodové lišty',
            nazovRiadku: ['Montáž prechodových profilov', M],
            mj: 'bm',
            cena: cenaKat(kat('Montáž prechodových profilov')),
            mnozstvo: { druh: 'pocetMiestnosti', koeficient: '0.9' },
            zapnuta: false,
            upravitelna: true,
          }),
        ],
        opakovanie: { pridatText: 'ďalšiu podlahu' },
        skupinaMiestnosti: 'podlaha',
      }),
      dlazdica({
        id: 'dlazba',
        nazov: 'Dlažba',
        ikona: 'dlazba',
        mj: 'm²',
        nazovHlavnej: 'Pokládka',
        mnozstvo: zMiestnosti([clen('plocha', 'podlaha')], { druh: 'soZnackou', znacky: ['mokra'] }, 'stvorec'),
        parametre: [
          cenovy({
            id: 'format',
            nazov: 'Formát',
            predvolena: 'f60x60',
            ukazCenu: false,
            vlastna: { druh: 'rozmer', text: 'vlastný', znacky: [] },
            volby: [format(30, 30), format(60, 60), format(80, 80), format(120, 60), format(120, 120)],
            pravidlo: {
              podla: 'dlhsiaStrana',
              pasma: [
                { do: '30', katalog: nova('Pokládka dlažby – formát do 30 cm'), popis: 'formát do 30 cm' },
                { do: '60', katalog: kat('Pokládka dlažby 60 x 60cm'), popis: 'formát do 60 cm' },
                { do: '90', katalog: nova('Pokládka dlažby – formát do 90 cm'), popis: 'formát do 90 cm' },
                { do: '120', katalog: nova('Pokládka dlažby – formát do 120 cm'), popis: 'formát do 120 cm' },
                { do: null, katalog: nova('Pokládka dlažby – formát nad 120 cm'), popis: 'formát nad 120 cm' },
              ],
            },
          }),
          {
            typ: 'priplatok',
            id: 'klad',
            nazov: 'Kladenie',
            predvolena: 'rovno',
            podmienka: null,
            volby: [
              { ...volba('rovno', 'Rovno', { neutralna: true }), percento: '0' },
              { ...volba('vazba', 'Na väzbu'), percento: '5' },
              { ...volba('diag', 'Diagonálne'), percento: '15' },
            ],
            vlastna: { druh: 'percento', text: 'vlastné', znacky: [] },
          },
        ],
        sucasti: [
          sucast({
            id: 'spar',
            nazov: 'Špárovanie',
            nazovRiadku: ['Špárovanie dlažby ', par('format'), ' cm', M],
            cena: cenaKat(kat('Špárovanie dlažby s rozmerom 60 x 60 cm')),
          }),
          sucast({
            id: 'sokel',
            nazov: 'Sokel z dlažby',
            nazovRiadku: ['Sokel z dlažby', M],
            mj: 'bm',
            cena: cenaKat(nova('Sokel z dlažby')),
            mnozstvo: { druh: 'miestnosti', velicina: 'obvodBezDveri' },
            zapnuta: false,
            upravitelna: true,
          }),
        ],
        nazovRiadku: ['Pokládka dlažby ', par('format'), ' cm', par('klad', 'male', ', ', true), M],
        opakovanie: { pridatText: 'ďalšiu dlažbu' },
        skupinaMiestnosti: 'podlaha',
      }),
    ],
    detaily: null,
    odporucania: [
      {
        podmienka: { vsetky: [{ niektora: [{ dlazdica: 'plavajuca' }, { dlazdica: 'dlazba' }] }, { nie: { dlazdica: 'nivelizacia' } }] },
        text: 'Pod novú podlahu sa zvyčajne robí nivelizácia',
        dlazdica: 'nivelizacia',
      },
    ],
    vlastnaPraca: true,
  }

  const obklady: Krok = {
    id: 'obklady',
    nazov: 'Obklady',
    otazka: 'Kde budú obklady?',
    sekcia: 'Práce obkladačské',
    dlazdice: [
      dlazdica({
        id: 'obklad',
        nazov: 'Obklad stien',
        ikona: 'obklad',
        mj: 'm²',
        nazovHlavnej: 'Montáž',
        mnozstvo: zMiestnosti([clen('plocha', 'obkladStien', null, 'vyska')], { druh: 'soZnackou', znacky: ['kupelna'] }),
        parametre: [
          cenovy({
            id: 'format',
            nazov: 'Formát',
            predvolena: 'f120x60',
            ukazCenu: false,
            vlastna: { druh: 'rozmer', text: 'vlastný', znacky: [] },
            volby: [
              format(30, 60),
              format(60, 60),
              format(120, 60, kat('Montáž obkladu s rozmerom 120 x 60 cm')),
              {
                ...volba('moz', 'Mozaika 30 × 30', { nazovVRiadku: 'mozaika 30 × 30', znacky: ['mozaika'] }),
                katalog: kat('Montáž obkladu s rozmerom 30 x 30cm podložené na sieťke (5 x 15) cm'),
                rozmer: { a: '30', b: '30' },
              },
            ],
            pravidlo: {
              podla: 'dlhsiaStrana',
              pasma: [
                { do: '60', katalog: nova('Montáž obkladu – formát do 60 cm'), popis: 'formát do 60 cm' },
                { do: null, katalog: kat('Montáž obkladu s rozmerom 120 x 60 cm'), popis: 'formát nad 60 cm' },
              ],
            },
          }),
          {
            typ: 'vyska',
            id: 'vyska',
            nazov: 'Výška',
            predvolena: 'strop',
            podmienka: null,
            volby: [
              { ...volba('strop', 'Po strop'), vyska: null },
              { ...volba('h210', '2,10 m'), vyska: '2.1' },
              { ...volba('h120', '1,20 m'), vyska: '1.2' },
            ],
            vlastna: { druh: 'vyska', text: 'vlastná', znacky: [] },
          },
        ],
        sucasti: [
          sucast({
            id: 'spar',
            nazov: 'Špárovanie',
            nazovRiadku: ['Špárovanie obkladu ', par('format'), ' cm', M],
            cena: {
              druh: 'podlaParametra',
              parameter: 'format',
              pravidlo: null,
              volby: Object.fromEntries(
                [
                  ['moz', kat('Špárovanie obkladu s rozmerom 30 x 30 (5 x 15) cm')],
                  ['f120x60', kat('Špárovanie obkladu s rozmerom 120 x 60 cm')],
                ].filter((x): x is [string, string] => x[1] !== null),
              ),
              inak: nova('Špárovanie obkladu – ostatné formáty'),
            },
          }),
        ],
        nazovRiadku: ['Montáž obkladu ', par('format'), ' cm', par('vyska', 'male', ', '), M],
        opakovanie: { pridatText: 'ďalší obklad' },
      }),
    ],
    detaily: {
      nazov: 'Detaily k obkladu',
      podmienka: { dlazdica: 'obklad' },
      dlazdice: [
        dlazdica({
          id: 'jolly',
          nazov: 'Jolly hrana',
          ikona: 'jolly',
          mj: 'm',
          mnozstvo: { druh: 'rucne', predvolene: '4' },
          cena: cenaKat(kat('Jolly hrana')),
          nazovRiadku: ['Jolly hrana'],
        }),
        dlazdica({
          id: 'listy',
          nazov: 'Ukončovacie lišty',
          ikona: 'lista',
          mj: 'bm',
          mnozstvo: { druh: 'rucne', predvolene: '2' },
          cena: cenaKat(kat('Osadenie ukončovacách líšt L rofil do dverného prechodu')),
          nazovRiadku: ['Osadenie ukončovacích líšt L profil do dverného prechodu'],
        }),
        dlazdica({
          id: 'silikon',
          nazov: 'Silikónovanie',
          ikona: 'silikon',
          mj: 'bm',
          mnozstvo: { druh: 'odvodene', velicina: 'obvod', zDlazdice: 'obklad' },
          cena: cenaKat(kat('Silikónovanie')),
          nazovRiadku: ['Silikónovanie'],
        }),
        kusy('otvory', 'Otvory v obklade', 'otvor', kat('Vykružovanie otvorov'), 'Vykružovanie otvorov'),
        kusy(
          'policka',
          'Polička v sprchovom kúte',
          'policka',
          kat('Osadenie poličiek pod obklad sprch kút 1 ks'),
          'Osadenie poličiek pod obklad sprch kút 1 ks',
        ),
      ],
    },
    odporucania: [],
    vlastnaPraca: true,
  }

  const malovanie: Krok = {
    id: 'malovanie',
    nazov: 'Maľovanie',
    otazka: 'Ako sa bude maľovať?',
    sekcia: 'Práce maliarske',
    dlazdice: [
      dlazdica({
        id: 'malba',
        nazov: 'Maľba',
        ikona: 'valcek',
        mj: 'm²',
        nazovHlavnej: 'Maľovanie',
        mnozstvo: zMiestnosti([
          clen('steny', 'steny', { vsetky: [{ parameter: 'co', je: ['oboje', 'steny'] }, { nie: jednaStena }] }),
          clen('stena', 'jednaStena', jednaStena, 'stena'),
          clen('strop', 'strop', { vsetky: [{ parameter: 'co', je: ['oboje', 'stropy'] }, { nie: jednaStena }] }),
        ]),
        parametre: [
          cenovy({
            id: 'farba',
            nazov: 'Farba',
            predvolena: 'biela',
            vlastna: vlastnaCena('vlastná', ['farebna']),
            volby: [
              vCena('biela', 'Biela', kat('Maľovanie jednofarebne steny a stropy, DULUX GN.01.89 biela')),
              vCena('far', 'Farebná', kat('Maľovanie jednofarebne steny, DULUX K 5.07.77 zelená'), { znacky: ['farebna'] }),
            ],
          }),
          {
            typ: 'info',
            id: 'rozsah',
            nazov: 'Rozsah',
            predvolena: 'cela',
            podmienka: farebna,
            volby: [volba('cela', 'Celá miestnosť', { neutralna: true }), volba('stena', 'Jedna stena', { kratko: '1 stena' })],
          },
          {
            typ: 'info',
            id: 'co',
            nazov: 'Čo',
            predvolena: 'oboje',
            podmienka: { nie: jednaStena },
            volby: [
              volba('oboje', 'Steny aj stropy', { nazovVRiadku: 'steny a stropy', neutralna: true }),
              volba('steny', 'Len steny', { nazovVRiadku: 'steny' }),
              volba('stropy', 'Len stropy', { nazovVRiadku: 'stropy' }),
            ],
          },
          { typ: 'text', id: 'odtien', nazov: 'Odtieň', placeholder: 'napr. DULUX K 5.07.77', podmienka: farebna },
          { typ: 'farba', id: 'vzorka', nazov: 'Vzorka', predvolena: '#8DB580', podmienka: farebna },
          { typ: 'cislo', id: 'stena', nazov: 'Stena', jednotka: 'm', predvolene: '4', popis: 'dĺžka × výška miestnosti', podmienka: jednaStena },
        ],
        odpocty: [
          { ak: { nie: farebna }, clen: 'steny', odcitaj: { dlazdica: 'malba', ak: farebna, cleny: ['steny', 'stena'] }, popis: 'farebná' },
          { ak: { nie: farebna }, clen: 'steny', odcitaj: { dlazdica: 'obklad', ak: null, cleny: ['plocha'] }, popis: 'obklad' },
          { ak: { nie: farebna }, clen: 'strop', odcitaj: { dlazdica: 'malba', ak: farebna, cleny: ['strop'] }, popis: 'farebný strop' },
        ],
        sucasti: [
          sucast({
            id: 'penSt',
            nazov: 'Penetrácia stien',
            nazovRiadku: ['Penetrovanie maliarske, steny', M, { text: ', 1 stena', ak: jednaStena }],
            cena: cenaKat(kat('Penetrovanie maliarske, steny')),
            mnozstvo: { druh: 'cleny', cleny: ['steny', 'stena'] },
          }),
          sucast({
            id: 'penSp',
            nazov: 'Penetrácia stropov',
            nazovRiadku: ['Penetrovanie maliarske, stropy', M],
            cena: cenaKat(kat('Penetrovanie maliarske, stropy')),
            mnozstvo: { druh: 'cleny', cleny: ['strop'] },
          }),
        ],
        nazovRiadku: ['Maľovanie – ', par('farba', 'male'), par('odtien', 'nazov', ', '), par('co', 'nazov', ', '), M, { text: ', 1 stena', ak: jednaStena }],
        opakovanie: { pridatText: 'ďalšiu farbu' },
        novyVyskyt: { farba: 'far', rozsah: 'stena' },
      }),
    ],
    detaily: null,
    odporucania: [
      {
        podmienka: { vsetky: [{ dlazdica: 'malba' }, { nie: { dlazdica: 'zakryvanie' } }] },
        text: 'K maľovaniu sa hodí zakrývanie',
        dlazdica: 'zakryvanie',
      },
    ],
    vlastnaPraca: true,
  }

  const zaver: Krok = {
    id: 'zaver',
    nazov: 'Na záver',
    otazka: 'Čo ešte k tomu patrí?',
    sekcia: 'Ostatné práce',
    dlazdice: [
      kusy('zakryvanie', 'Zakrývanie', 'plachta', kat('Zakrývanie'), 'Zakrývanie'),
      kusy('cistenie', 'Hrubé čistenie', 'metla', kat('Hrubé čistenie'), 'Hrubé čistenie'),
      kusy('vynaska', 'Vynáška materiálu', 'schody', kat('Vynáška materiálu'), 'Vynáška materiálu'),
      kusy('kontajner', 'Kontajner na odpad', 'kontajner', kat('Prenájom a odvoz kontajnera na odpad'), 'Prenájom a odvoz kontajnera na odpad', {
        sekcia: 'Iné náklady',
      }),
      kusy('presun', 'Presun stavebných hmôt (1 t)', 'vozik', kat('Presun stavebných hmôt (1t)'), 'Presun stavebných hmôt (1t)', {
        sekcia: 'Iné náklady',
      }),
      kusy('vesiak', 'Vešiak na uteráky', 'vesiak', kat('Montáž vešiaka pre uteráky'), 'Montáž vešiaka pre uteráky', { sekcia: 'Montáž doplnkov' }),
      kusy('garniza', 'Garniža', 'garniza', kat('Montáž garniže'), 'Montáž garniže', { sekcia: 'Montáž doplnkov' }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }

  return {
    format: 1,
    modulKod: KOD_MODULU_01,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti' },
    kroky: [buranie, murovanie, dvere, podlahy, obklady, malovanie, zaver],
    rychleStarty: RYCHLE_STARTY_01,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (RYCHLY v ukážke)
// ---------------------------------------------------------------------------------------------------------------

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

const VSETKY_MIESTNOSTI: VyberMiestnosti = { druh: 'vsetky' }
const NAVRH = { druh: 'navrh' } as const
const PEVNE = (hodnota: string) => ({ druh: 'pevne' as const, hodnota })

export const RYCHLE_STARTY_01: RychlyStart[] = [
  {
    id: 'kompletna',
    nazov: 'Kompletná rekonštrukcia bytu',
    ikona: 'domov',
    vyskyty: [
      vs('omietka', { miestnosti: VSETKY_MIESTNOSTI }),
      vs('vchodDem', { mnozstvo: PEVNE('1') }),
      vs('parapety', { mnozstvo: NAVRH }),
      vs('stierkovanie', { miestnosti: VSETKY_MIESTNOSTI }),
      vs('nivelizacia', { miestnosti: VSETKY_MIESTNOSTI }),
      vs('drazky', { mnozstvo: PEVNE('1') }),
      vs('spalety', { mnozstvo: NAVRH }),
      vs('bezpDvere', { mnozstvo: PEVNE('1') }),
      vs('intDvere', { mnozstvo: NAVRH }),
      vs('plavajuca', { miestnosti: NA_LAMINAT }),
      vs('dlazba', { miestnosti: { druh: 'soZnackou', znacky: ['mokra', 'kuchyna'] } }),
      vs('obklad', { miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] } }),
      vs('silikon'),
      vs('malba', { miestnosti: VSETKY_MIESTNOSTI }),
      vs('malba', {
        miestnosti: { druh: 'prvaSoZnackou', znacka: 'obyvacka' },
        parametre: { farba: 'far', rozsah: 'stena', stena: { z: 'dlhsiaStranaMiestnosti' }, odtien: 'DULUX K 5.07.77', vzorka: '#8DB580' },
      }),
      vs('zakryvanie'),
      vs('cistenie'),
      vs('vynaska'),
      vs('kontajner'),
    ],
  },
  {
    id: 'kupelna',
    nazov: 'Kúpeľňa',
    ikona: 'kupelna',
    vyskyty: [
      vs('dlazba', { miestnosti: { druh: 'soZnackou', znacky: ['mokra'] } }),
      vs('obklad', { miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] } }),
      vs('silikon'),
      vs('otvory', { mnozstvo: PEVNE('6') }),
      vs('policka', { mnozstvo: PEVNE('1') }),
      vs('vesiak', { mnozstvo: PEVNE('2') }),
      vs('kontajner'),
    ],
  },
  {
    id: 'malpod',
    nazov: 'Maľovanie a podlahy',
    ikona: 'valcek',
    vyskyty: [vs('plavajuca', { miestnosti: NA_LAMINAT }), vs('malba', { miestnosti: VSETKY_MIESTNOSTI }), vs('zakryvanie'), vs('cistenie')],
  },
]

// ---------------------------------------------------------------------------------------------------------------
// Miestnosti z ukážky (VZOR, MI_RYCHLE) a značky šablón
// ---------------------------------------------------------------------------------------------------------------

/**
 * Značky podľa názvu miestnosti (návrh §8.3.5) – seed ich doplní prázdnym šablónam. `wc` (WC sa dá nájsť značkou –
 * konfigurátor 03, docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §7.4) pre nové inštalácie; existujúcej šablóne „WC“ ju pridá
 * naplnenie 03.
 */
export const ZNACKY_MIESTNOSTI: Readonly<Record<string, readonly string[]>> = {
  Obývačka: ['izba', 'obyvacka'],
  Kuchyňa: ['kuchyna', 'izba'],
  Spálňa: ['izba'],
  'Detská izba': ['izba'],
  Kúpeľňa: ['mokra', 'kupelna', 'izba'],
  WC: ['mokra', 'izba', 'wc'],
  Chodba: [],
  Komora: [],
  Balkón: ['vonkajsia'],
}

/** Šablóny miestností s rozmermi z ukážky (`MI_RYCHLE`): názov, dĺžka, šírka, dvere, okná. */
export const SABLONY_MIESTNOSTI_01: readonly { nazov: string; dlzka: Cislo; sirka: Cislo; dvere: number; okna: number }[] = [
  { nazov: 'Obývačka', dlzka: '5', sirka: '4', dvere: 2, okna: 1 },
  { nazov: 'Kuchyňa', dlzka: '3.4', sirka: '2.8', dvere: 1, okna: 1 },
  { nazov: 'Spálňa', dlzka: '4', sirka: '3.4', dvere: 1, okna: 1 },
  { nazov: 'Detská izba', dlzka: '3.6', sirka: '3', dvere: 1, okna: 1 },
  { nazov: 'Kúpeľňa', dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0 },
  { nazov: 'WC', dlzka: '1.5', sirka: '0.9', dvere: 1, okna: 0 },
  { nazov: 'Chodba', dlzka: '5', sirka: '1.4', dvere: 3, okna: 0 },
  { nazov: 'Komora', dlzka: '2', sirka: '1.5', dvere: 1, okna: 0 },
  { nazov: 'Balkón', dlzka: '3', sirka: '1.2', dvere: 1, okna: 0 },
]

/** 7 miestností ukážky (`VZOR`) – vzorová zákazka ich dostane pri nasadení (kódy m1 – m7, výška 2,6). */
export const MIESTNOSTI_VZORU_01: readonly { nazov: string; dlzka: Cislo; sirka: Cislo; dvere: number; okna: number }[] = [
  { nazov: 'Obývačka', dlzka: '5.2', sirka: '4.2', dvere: 2, okna: 1 },
  { nazov: 'Kuchyňa', dlzka: '3.4', sirka: '2.8', dvere: 1, okna: 1 },
  { nazov: 'Spálňa', dlzka: '4', sirka: '3.4', dvere: 1, okna: 1 },
  { nazov: 'Detská izba', dlzka: '3.6', sirka: '3', dvere: 1, okna: 1 },
  { nazov: 'Kúpeľňa', dlzka: '2.4', sirka: '1.8', dvere: 1, okna: 0 },
  { nazov: 'WC', dlzka: '1.5', sirka: '0.9', dvere: 1, okna: 0 },
  { nazov: 'Chodba', dlzka: '5', sirka: '1.4', dvere: 5, okna: 0 },
]
