/**
 * Definícia konfigurátora 02 Stavba – materiál (docs/KONFIGURATOR-MATERIAL.md §2.5, §8.2; schválená ukážka
 * `ukazka-02-stavba-material.html`) – materiál sa počíta z prác konfigurátora 01 Stavba – práca. Zdroj pre seed
 * (`definicie-seed.ts`) – revízia 1. Skladá sa **nad aktívnou definíciou 01**: skupina, ktorej práca v 01 nie je, sa
 * vynechá (nasadenie nespadne pre Adminom upravenú 01).
 *
 * Na položky cenníka sa odkazuje **názvom** (ako 01): `kat('…')` – položka cenníka `stavba-material` (aktívna, názov po
 * `trim()`), chýbajúca → riadok bez ceny; `nova('…')` – nová položka (`NOVE_POLOZKY_02`). Ceny „príklad“ (predaj za
 * balenie z ukážky, `CENY_PRIKLADU_02`) dostane iba položka bez akejkoľvek ceny.
 *
 * Čisté dáta bez DB – testy generátora ich skladajú s vlastným prekladom názvov na id.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  Cena,
  CastSablony,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  NasobokSpotreby,
  ParameterCeny,
  ParameterRezervy,
  PodmienkaPrace,
  PravidloSpotreby,
  RychlyStart,
  Sablona,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaPriplatku,
  VolbaZaklad,
  ZakladSpotreby,
} from '@/lib/kalkulacia/konfigurator/typy'
import { KOD_MODULU_01, type NovaPolozkaCennika, type OdkazyKatalogu } from './stavba-praca'

export const KOD_MODULU_02 = 'stavba-material'

/** Sekcia materiálu z prác a ostatného materiálu (ako sekcie vzoru). */
const STAVEBNY = 'Materiál stavebný'
const OSTATNY = 'Materiál ostatný'
const VODOINSTALACNY = 'Materiál vodoinštalačný'
const KURENARSKY = 'Materiál kurenársky'

/** 5 nových položiek cenníka (§8.3) – predaj za balenie z ukážky (príklad). */
export const NOVE_POLOZKY_02: readonly NovaPolozkaCennika[] = [
  { nazov: 'YTONG 75', mj: 'ks', sekcia: STAVEBNY, prikladPredaj: '2.2' },
  { nazov: 'YTONG 125', mj: 'ks', sekcia: STAVEBNY, prikladPredaj: '3.1' },
  { nazov: 'YTONG 150', mj: 'ks', sekcia: STAVEBNY, prikladPredaj: '3.7' },
  { nazov: 'Lepidlo YTONG', mj: 'vrece', sekcia: STAVEBNY, prikladPredaj: '8.9' },
  { nazov: 'Farba na steny – odtieň DULUX K 5.07.77', mj: 'plechovka', sekcia: STAVEBNY, prikladPredaj: '24' },
]

/**
 * Ceny „príklad“ existujúcich položiek cenníka (predaj za balenie z ukážky, §8.2) – seed ich zapíše iba položke bez
 * akejkoľvek ceny (YTONG 50 a 100 majú cenu firmy). Bez ceny ostanú Vodoinštalačný a Kurenársky materiál a Zrkadlo.
 */
export const CENY_PRIKLADU_02: Readonly<Record<string, Cislo>> = {
  'Vrecia na odpad': '0.35',
  'PUR pena': '6.9',
  'Rohovník plastový so sieťkou': '1.2',
  'SDK Rigips biely': '7.2',
  'SDK Rigips zelený': '10.8',
  'UW - 100 profil': '7.6',
  'CD - 100 profil': '6.9',
  'CD - 60 profil': '4.2',
  'UD-30 profil': '2.6',
  'Tmel SDK hrubý': '14.9',
  'Tmel SDK jemný': '16.5',
  'Páska na škáry SDK': '4.5',
  'Spojovací material SDK': '18',
  'Omietka sádrová': '9.8',
  'Penetrácia hĺbková': '12.5',
  'Sklotextilná sieťka': '39',
  'Tmel akryl štukový biely': '3.4',
  'Samonivelizačná hmota': '14.5',
  'Sadra stavebná': '4.2',
  'Lepidlo S-line LSTAN20 standard': '6.9',
  'Lepidlo S-line LFLEX20 flex': '13.9',
  'Stierka hydroizolačná': '32',
  'Hydroizolačná páska 12cm': '16',
  'Silikón sanitárny biely': '6.5',
  'Silikón sanitárny transparentný': '6.5',
  'Farba na steny biela Dulux': '38',
  'Tmel akryl biely': '2.9',
  'Páska maliarska': '3.2',
  'Fólia zakrývacia': '2.4',
  'Papier zakrývací': '7.5',
  'Páska stavebná ochranná': '5.9',
  'Rohový ventil': '4.9',
  'Rohový ventil práčkový': '6.5',
  'Sifon práčkový': '8.9',
  'Vrtáky': '12',
}

/** Merné jednotky balení, ktoré definícia používa a číselník vzoru nemá (§8.1 bod 6) – názov = značka. */
export const MJ_BALENI_02: readonly string[] = ['vrece', 'kanister', 'vedro', 'plechovka', 'kartuša', 'platňa', 'sada']

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci (predvolené hodnoty polí)
// ---------------------------------------------------------------------------------------------------------------

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vRezerva(id: string, percento: string, neutralna = false): VolbaPriplatku {
  return { ...volba(id, `${percento} %`, { neutralna }), percento }
}

/** Rezerva skupiny 0 / 5 / 10 / 15 %, predvolená 10 % (skupiny s riadkom „rezerva áno“). */
const REZERVA: ParameterRezervy = {
  typ: 'rezerva',
  id: 'rezerva',
  nazov: 'Rezerva',
  podmienka: null,
  predvolena: 'r10',
  volby: [vRezerva('r0', '0', true), vRezerva('r5', '5'), vRezerva('r10', '10'), vRezerva('r15', '15')],
}

/** Variant materiálu (parameter typu cena, položka cenníka určuje cena súčasti podľa parametra). */
function variant(id: string, nazov: string, predvolena: string, volby: VolbaCeny[]): ParameterCeny {
  return { typ: 'cena', id, nazov, podmienka: null, predvolena, pravidlo: null, ukazCenu: false, vlastna: { druh: 'material', text: 'vlastné', znacky: [] }, volby }
}

function vVariant(id: string, nazov: string, x: Partial<Pick<VolbaCeny, 'spotreba' | 'balenie'>> = {}): VolbaCeny {
  return { ...volba(id, nazov), katalog: null, rozmer: null, ...x }
}

const cenaKat = (katalog: Uuid | null): Cena => (katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog })

function cenaVariantu(parameter: string, volby: Record<string, Uuid | null>): Cena {
  const mapa = Object.fromEntries(Object.entries(volby).filter((x): x is [string, Uuid] => x[1] !== null))
  return { druh: 'podlaParametra', parameter, volby: mapa, pravidlo: null, inak: null }
}

type VyberZakladu = NonNullable<Extract<ZakladSpotreby, { druh: 'miestnosti' }>['vyber']>

type VstupSpotreby = Pick<PravidloSpotreby, 'spotreba' | 'jednotka'> & Partial<Omit<PravidloSpotreby, 'druh'>>

/** Pravidlo spotreby s predvolenými hodnotami (§2.5). */
function spotreba(x: VstupSpotreby): PravidloSpotreby {
  return {
    druh: 'spotreba',
    zaklad: MNOZSTVO,
    delit: false,
    variant: null,
    nasobky: [],
    navyse: null,
    zaVyskyt: false,
    rezerva: true,
    balenie: null,
    odporucane: [],
    ...x,
  }
}

function sucast(x: Pick<Sucast, 'id' | 'nazov' | 'nazovRiadku' | 'cena' | 'mnozstvo'> & Partial<Sucast>): Sucast {
  return { mj: null, sekcia: null, zapnuta: true, upravitelna: false, ...x }
}

/** „Ešte sa hodí“: voliteľný kus (nepridáva sa sám), počet sa dá prepísať. */
function esteSaHodi(id: string, nazov: string, nazovRiadku: Sablona, katalog: Uuid | null, mj = 'ks', ak: PodmienkaPrace | null = null): Sucast {
  return sucast({ id, nazov, nazovRiadku, mj, cena: cenaKat(katalog), mnozstvo: { druh: 'pevne', mnozstvo: '1' }, zapnuta: false, upravitelna: true, ak })
}

const MNOZSTVO = { druh: 'mnozstvo' } as const
const DLZKA = { druh: 'dlzka' } as const
const MOKRE: VyberZakladu = { druh: 'soZnackou', znacky: ['mokra'] }
const SUCHE: VyberZakladu = { druh: 'bezZnaciek', znacky: ['mokra'] }
const STRANY: NasobokSpotreby = { druh: 'cislo', hodnota: '2', popis: 'strany' }
const VRSTVY: NasobokSpotreby = { druh: 'cislo', hodnota: '2', popis: 'vrstvy' }
const HMOTA = ['hmota']

/** Názov riadku materiálu: položka cenníka zo snímky + „ – <práca malými>“. */
const M = (pripona: string): Sablona => [{ material: true } as CastSablony, ` – ${pripona}`]

function skupina(x: Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mj' | 'sucasti'> & { praca: string; ak?: PodmienkaPrace | null } & Partial<Dlazdica>): Dlazdica {
  const { praca, ak = null, ...zvysok } = x
  return {
    sekcia: null,
    nazovHlavnej: 'Materiál',
    mnozstvo: { druh: 'zPrace', modul: KOD_MODULU_01, dlazdica: praca, ak },
    cena: { druh: 'ziadna' },
    parametre: [],
    nazovRiadku: [x.nazov],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...zvysok,
  }
}

/** Dlaždica Ostatného materiálu na kusy (ako kusové práce 01). */
function kusy(id: string, nazov: string, ikona: string, mj: string, katalog: Uuid | null, nazovRiadku: string, sekcia: string | null = null): Dlazdica {
  return {
    id,
    nazov,
    ikona,
    mj,
    sekcia,
    nazovHlavnej: 'Materiál',
    mnozstvo: { druh: 'kusy', predvolene: '1' },
    cena: cenaKat(katalog),
    parametre: [],
    sucasti: [],
    nazovRiadku: [nazovRiadku],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Definícia
// ---------------------------------------------------------------------------------------------------------------

/** Definícia 02 s odkazmi na cenník podľa `k` (všetky skupiny – seed vynechá tie, ktorých práca v 01 nie je). */
export function definiciaStavbaMaterial(k: OdkazyKatalogu): DefiniciaKonfiguratora {
  const kat = (nazov: string) => k.kat(nazov)
  const nova = (nazov: string) => k.nova(NOVE_POLOZKY_02.find((p) => p.nazov === nazov) as NovaPolozkaCennika)
  const pen = (pripona: string, x: Partial<Sucast> & { spotreba?: Cislo } = {}): Sucast => {
    const { spotreba: sp = '0.15', ...zvysok } = x
    return sucast({
      id: 'pen',
      nazov: 'Penetrácia',
      nazovRiadku: M(pripona),
      mj: 'kanister',
      znacky: HMOTA,
      cena: cenaKat(kat('Penetrácia hĺbková')),
      mnozstvo: spotreba({ spotreba: sp, jednotka: 'l', balenie: '5' }),
      ...zvysok,
    })
  }
  const lepidloObkladu = (nazov: string, pripona: string, odporucane: PravidloSpotreby['odporucane']): Sucast =>
    sucast({
      id: 'lepidlo',
      nazov,
      nazovRiadku: M(pripona),
      mj: 'vrece',
      znacky: HMOTA,
      cena: cenaVariantu('lepidlo', { stan: kat('Lepidlo S-line LSTAN20 standard'), flex: kat('Lepidlo S-line LFLEX20 flex') }),
      mnozstvo: spotreba({ spotreba: '4', jednotka: 'kg', variant: 'lepidlo', balenie: '25', odporucane }),
    })
  const variantLepidla = variant('lepidlo', 'Lepidlo', 'stan', [vVariant('stan', 'Štandardné', { spotreba: '4' }), vVariant('flex', 'Flexibilné', { spotreba: '5.5' })])

  // --- búranie ---------------------------------------------------------------------------------------------------
  const buranie: Krok = {
    id: 'buranie',
    nazov: 'Búranie',
    otazka: 'Aký materiál treba na búranie?',
    sekcia: STAVEBNY,
    dlazdice: [
      skupina({
        id: 'matOmietka',
        nazov: 'Materiál na starú omietku',
        ikona: 'skrabka',
        mj: 'm²',
        praca: 'omietka',
        sucasti: [
          sucast({
            id: 'vrecia',
            nazov: 'Vrecia na suť',
            nazovRiadku: M('stará omietka'),
            mj: 'ks',
            cena: cenaKat(kat('Vrecia na odpad')),
            mnozstvo: spotreba({ spotreba: '0.5', jednotka: 'ks', rezerva: false, balenie: '1' }),
          }),
        ],
      }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: false,
  }

  // --- murovanie a omietky ---------------------------------------------------------------------------------------
  const mur: PodmienkaPrace = { parameter: 'mat', je: ['mur'] }
  const sdk: PodmienkaPrace = { parameter: 'mat', je: ['sdk'] }
  const HRUBKY: Record<string, Cislo> = { h5: '5', h75: '7.5', h10: '10', h125: '12.5', h15: '15' }
  const tvarnice = (id: string, h: string, katalog: Uuid | null): Sucast =>
    sucast({
      id,
      nazov: 'Tvárnice',
      nazovRiadku: M('nové priečky'),
      mj: 'ks',
      ak: { vsetky: [mur, { parameter: 'hr', je: [h] }] },
      cena: cenaKat(katalog),
      mnozstvo: spotreba({ spotreba: '8.34', jednotka: 'ks', balenie: '1' }),
    })
  const murovanie: Krok = {
    id: 'murovanie',
    nazov: 'Murovanie a omietky',
    otazka: 'Aký materiál treba na murovanie a omietky?',
    sekcia: STAVEBNY,
    dlazdice: [
      skupina({
        id: 'matPriecky',
        nazov: 'Materiál na nové priečky',
        ikona: 'tehly',
        mj: 'm²',
        praca: 'novePriecky',
        parametre: [REZERVA],
        sucasti: [
          tvarnice('ytong50', 'h5', kat('YTONG 50')),
          tvarnice('ytong75', 'h75', nova('YTONG 75')),
          tvarnice('ytong100', 'h10', kat('YTONG 100')),
          tvarnice('ytong125', 'h125', nova('YTONG 125')),
          tvarnice('ytong150', 'h15', nova('YTONG 150')),
          sucast({
            id: 'tvarniceIne',
            nazov: 'Tvárnice',
            nazovRiadku: ['Tvárnice – nové priečky (vlastná hrúbka)'],
            mj: 'ks',
            ak: { vsetky: [mur, { nie: { parameter: 'hr', je: Object.keys(HRUBKY) } }] },
            cena: { druh: 'ziadna' },
            mnozstvo: spotreba({ spotreba: '8.34', jednotka: 'ks', balenie: '1' }),
          }),
          sucast({
            id: 'lepidlo',
            nazov: 'Lepidlo na tvárnice',
            nazovRiadku: M('nové priečky'),
            mj: 'vrece',
            ak: mur,
            znacky: HMOTA,
            cena: cenaKat(nova('Lepidlo YTONG')),
            mnozstvo: spotreba({
              spotreba: '0.25',
              jednotka: 'kg',
              balenie: '25',
              nasobky: [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: HRUBKY, inak: null, jednotka: 'cm' }],
            }),
          }),
          esteSaHodi('pur', 'PUR pena', M('nové priečky'), kat('PUR pena'), 'ks', mur),
          esteSaHodi('rohovnik', 'Rohovník', M('nové priečky'), kat('Rohovník plastový so sieťkou'), 'ks', mur),
          sucast({
            id: 'platne',
            nazov: 'Sadrokartónové platne',
            nazovRiadku: M('nové priečky'),
            mj: 'platňa',
            ak: sdk,
            cena: cenaKat(kat('SDK Rigips biely')),
            mnozstvo: spotreba({ spotreba: '1', jednotka: 'm²', nasobky: [STRANY], balenie: '2.4' }),
          }),
          sucast({
            id: 'uw',
            nazov: 'Vodiace profily',
            nazovRiadku: M('nové priečky'),
            mj: 'ks',
            ak: sdk,
            cena: cenaKat(kat('UW - 100 profil')),
            mnozstvo: spotreba({ zaklad: DLZKA, spotreba: '2', jednotka: 'm', balenie: '4' }),
          }),
          sucast({
            id: 'cd',
            nazov: 'Stojky',
            nazovRiadku: M('nové priečky'),
            mj: 'ks',
            ak: sdk,
            cena: cenaKat(kat('CD - 100 profil')),
            mnozstvo: spotreba({ zaklad: DLZKA, spotreba: '0.6', delit: true, jednotka: 'ks', navyse: '1', zaVyskyt: true, rezerva: false, balenie: '1' }),
          }),
          sucast({
            id: 'tmel',
            nazov: 'Tmel',
            nazovRiadku: M('nové priečky'),
            mj: 'vrece',
            ak: sdk,
            znacky: HMOTA,
            cena: cenaKat(kat('Tmel SDK hrubý')),
            mnozstvo: spotreba({ spotreba: '0.35', jednotka: 'kg', nasobky: [STRANY], balenie: '25' }),
          }),
          sucast({
            id: 'paska',
            nazov: 'Páska na škáry',
            nazovRiadku: M('nové priečky'),
            mj: 'rol',
            ak: sdk,
            cena: cenaKat(kat('Páska na škáry SDK')),
            mnozstvo: spotreba({ spotreba: '1.5', jednotka: 'm', nasobky: [STRANY], balenie: '45' }),
          }),
          sucast({
            id: 'spoj',
            nazov: 'Skrutky a spojky',
            nazovRiadku: M('nové priečky'),
            mj: 'set',
            ak: sdk,
            cena: cenaKat(kat('Spojovací material SDK')),
            mnozstvo: spotreba({ spotreba: '20', delit: true, jednotka: 'set', nasobky: [STRANY], rezerva: false, balenie: '1' }),
          }),
        ],
      }),
      skupina({
        id: 'matSdkStrop',
        nazov: 'Materiál na sadrokartónový strop',
        ikona: 'strop',
        mj: 'm²',
        praca: 'sdkStrop',
        parametre: [REZERVA],
        sucasti: [
          sucast({
            id: 'platneB',
            nazov: 'Platne – suché miestnosti',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'platňa',
            cena: cenaKat(kat('SDK Rigips biely')),
            mnozstvo: spotreba({ zaklad: { druh: 'miestnosti', velicina: 'strop', vyber: SUCHE }, spotreba: '1', jednotka: 'm²', balenie: '2.4' }),
          }),
          sucast({
            id: 'platneZ',
            nazov: 'Platne – mokré miestnosti',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'platňa',
            cena: cenaKat(kat('SDK Rigips zelený')),
            mnozstvo: spotreba({ zaklad: { druh: 'miestnosti', velicina: 'strop', vyber: MOKRE }, spotreba: '1', jednotka: 'm²', balenie: '2.4' }),
          }),
          sucast({
            id: 'cd60',
            nazov: 'Nosné profily',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'ks',
            cena: cenaKat(kat('CD - 60 profil')),
            mnozstvo: spotreba({ spotreba: '3.2', jednotka: 'm', balenie: '4' }),
          }),
          sucast({
            id: 'ud30',
            nazov: 'Obvodové profily',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'ks',
            cena: cenaKat(kat('UD-30 profil')),
            mnozstvo: spotreba({ spotreba: '1.1', jednotka: 'm', balenie: '3' }),
          }),
          sucast({
            id: 'tmel',
            nazov: 'Tmel',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'vedro',
            znacky: HMOTA,
            cena: cenaKat(kat('Tmel SDK jemný')),
            mnozstvo: spotreba({ spotreba: '0.25', jednotka: 'kg', balenie: '20' }),
          }),
          sucast({
            id: 'paska',
            nazov: 'Páska na škáry',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'rol',
            cena: cenaKat(kat('Páska na škáry SDK')),
            mnozstvo: spotreba({ spotreba: '1.5', jednotka: 'm', balenie: '45' }),
          }),
          sucast({
            id: 'spoj',
            nazov: 'Skrutky a spojky',
            nazovRiadku: M('sadrokartónový strop'),
            mj: 'set',
            cena: cenaKat(kat('Spojovací material SDK')),
            mnozstvo: spotreba({ spotreba: '20', delit: true, jednotka: 'set', rezerva: false, balenie: '1' }),
          }),
        ],
      }),
      skupina({
        id: 'matStierkovanie',
        nazov: 'Materiál na stierkovanie',
        ikona: 'stierka',
        mj: 'm²',
        praca: 'stierkovanie',
        parametre: [REZERVA],
        sucasti: [
          sucast({
            id: 'stierka',
            nazov: 'Stierka',
            nazovRiadku: M('stierkovanie'),
            mj: 'vrece',
            znacky: HMOTA,
            cena: cenaKat(kat('Omietka sádrová')),
            mnozstvo: spotreba({ spotreba: '0.8', jednotka: 'kg', balenie: '30' }),
          }),
          pen('stierkovanie', { ak: { sucast: 'pen', zapnuta: true } }),
          sucast({
            id: 'siet',
            nazov: 'Sieťka',
            nazovRiadku: M('stierkovanie'),
            mj: 'rol',
            ak: { sucast: 'siet', zapnuta: true },
            cena: cenaKat(kat('Sklotextilná sieťka')),
            mnozstvo: spotreba({ spotreba: '1.1', jednotka: 'm²', balenie: '50' }),
          }),
          esteSaHodi('rohovnik', 'Rohovník', M('stierkovanie'), kat('Rohovník plastový so sieťkou')),
          esteSaHodi('tmelStuk', 'Tmel štukový', M('stierkovanie'), kat('Tmel akryl štukový biely')),
        ],
      }),
      skupina({
        id: 'matNivelizacia',
        nazov: 'Materiál na nivelizáciu',
        ikona: 'vodovaha',
        mj: 'm²',
        praca: 'nivelizacia',
        parametre: [REZERVA],
        sucasti: [
          sucast({
            id: 'hmota',
            nazov: 'Samonivelizačná hmota',
            nazovRiadku: M('nivelizácia'),
            mj: 'vrece',
            znacky: HMOTA,
            cena: cenaKat(kat('Samonivelizačná hmota')),
            mnozstvo: spotreba({
              spotreba: '1.6',
              jednotka: 'kg',
              balenie: '25',
              nasobky: [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: { h3: '3', h5: '5', h10: '10' }, inak: null, jednotka: 'mm' }],
            }),
          }),
          pen('nivelizácia'),
        ],
      }),
      skupina({
        id: 'matDrazky',
        nazov: 'Materiál na drážky po rozvodoch',
        ikona: 'drazka',
        mj: 'ks',
        praca: 'drazky',
        sucasti: [
          sucast({
            id: 'sadra',
            nazov: 'Sadra',
            nazovRiadku: M('drážky po rozvodoch'),
            mj: 'vrece',
            znacky: HMOTA,
            cena: cenaKat(kat('Sadra stavebná')),
            mnozstvo: spotreba({ spotreba: '5', jednotka: 'kg', rezerva: false, balenie: '5' }),
          }),
        ],
      }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: false,
  }

  // --- podlahy ---------------------------------------------------------------------------------------------------
  const podlahy: Krok = {
    id: 'podlahy',
    nazov: 'Podlahy',
    otazka: 'Aký materiál treba na podlahy?',
    sekcia: STAVEBNY,
    dlazdice: [
      skupina({
        id: 'matDlazba',
        nazov: 'Materiál na dlažbu',
        ikona: 'dlazba',
        mj: 'm²',
        praca: 'dlazba',
        parametre: [variantLepidla, REZERVA],
        sucasti: [
          lepidloObkladu('Lepidlo na dlažbu', 'dlažba', [
            { volba: 'flex', ak: { parameter: 'format', je: ['f60x60', 'f80x80', 'f120x60', 'f120x120'] }, text: 'odporúčané pre veľký formát' },
          ]),
          pen('dlažba'),
        ],
      }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: false,
  }

  // --- obklady ---------------------------------------------------------------------------------------------------
  const obklady: Krok = {
    id: 'obklady',
    nazov: 'Obklady',
    otazka: 'Aký materiál treba na obklady?',
    sekcia: STAVEBNY,
    dlazdice: [
      skupina({
        id: 'matObklad',
        nazov: 'Materiál na obklad stien',
        ikona: 'obklad',
        mj: 'm²',
        praca: 'obklad',
        parametre: [variantLepidla, REZERVA],
        sucasti: [
          lepidloObkladu('Lepidlo na obklad', 'obklad stien', [
            { volba: 'flex', ak: { parameter: 'format', je: ['f60x60', 'f120x60'] }, text: 'odporúčané pre veľký formát' },
            { volba: 'flex', ak: { parameter: 'format', znacka: 'mozaika' }, text: 'odporúčané pre mozaiku' },
          ]),
          pen('obklad stien'),
          sucast({
            id: 'hydro',
            nazov: 'Hydroizolácia',
            nazovRiadku: M('obklad stien'),
            mj: 'vedro',
            znacky: HMOTA,
            cena: cenaKat(kat('Stierka hydroizolačná')),
            mnozstvo: spotreba({ zaklad: { druh: 'miestnosti', velicina: 'podlaha', vyber: MOKRE }, spotreba: '1.2', jednotka: 'kg', balenie: '7' }),
          }),
          sucast({
            id: 'paska',
            nazov: 'Tesniaca páska',
            nazovRiadku: M('obklad stien'),
            mj: 'rol',
            cena: cenaKat(kat('Hydroizolačná páska 12cm')),
            mnozstvo: spotreba({ zaklad: { druh: 'miestnosti', velicina: 'obvod', vyber: MOKRE }, spotreba: '1', jednotka: 'm', balenie: '10' }),
          }),
        ],
      }),
      skupina({
        id: 'matSilikon',
        nazov: 'Materiál na silikónovanie',
        ikona: 'silikon',
        mj: 'bm',
        praca: 'silikon',
        parametre: [variant('sil', 'Silikón', 'biely', [vVariant('biely', 'Biely'), vVariant('transp', 'Transparentný')]), REZERVA],
        sucasti: [
          sucast({
            id: 'sil',
            nazov: 'Silikón',
            nazovRiadku: M('silikónovanie'),
            mj: 'kartuša',
            znacky: HMOTA,
            cena: cenaVariantu('sil', { biely: kat('Silikón sanitárny biely'), transp: kat('Silikón sanitárny transparentný') }),
            mnozstvo: spotreba({ spotreba: '10', delit: true, jednotka: 'bm', variant: 'sil', balenie: '1' }),
          }),
        ],
      }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: false,
  }

  // --- maľovanie -------------------------------------------------------------------------------------------------
  const farebna: PodmienkaPrace = { parameter: 'farba', znacka: 'farebna' }
  const penMalby = (pripona: string) =>
    pen(pripona, { spotreba: '0.1', ak: { niektora: [{ sucast: 'penSt', zapnuta: true }, { sucast: 'penSp', zapnuta: true }] } })
  const farba = (nazov: string, pripona: string, katalog: Uuid | null, balenie: Cislo, mj: string): Sucast =>
    sucast({
      id: 'farba',
      nazov,
      nazovRiadku: M(pripona),
      mj,
      znacky: HMOTA,
      cena: cenaKat(katalog),
      mnozstvo: spotreba({ spotreba: '10', delit: true, jednotka: 'l', nasobky: [VRSTVY], balenie }),
    })
  const drobneMalby = (pripona: string) => [
    esteSaHodi('tmelAkryl', 'Tmel akryl', M(pripona), kat('Tmel akryl biely')),
    esteSaHodi('paskaMal', 'Páska maliarska', M(pripona), kat('Páska maliarska'), 'rol'),
  ]
  const malovanie: Krok = {
    id: 'malovanie',
    nazov: 'Maľovanie',
    otazka: 'Aký materiál treba na maľovanie?',
    sekcia: STAVEBNY,
    dlazdice: [
      skupina({
        id: 'matMalbaBiela',
        nazov: 'Materiál na maľbu – biela',
        ikona: 'valcek',
        mj: 'm²',
        praca: 'malba',
        ak: { nie: farebna },
        parametre: [REZERVA],
        sucasti: [farba('Farba', 'maľba biela', kat('Farba na steny biela Dulux'), '10', 'vedro'), penMalby('maľba biela'), ...drobneMalby('maľba biela')],
      }),
      skupina({
        id: 'matMalbaFarebna',
        nazov: 'Materiál na maľbu – farebná',
        ikona: 'valcek',
        mj: 'm²',
        praca: 'malba',
        ak: farebna,
        parametre: [REZERVA],
        sucasti: [
          farba('Farba v odtieni', 'maľba farebná', nova('Farba na steny – odtieň DULUX K 5.07.77'), '2.5', 'plechovka'),
          penMalby('maľba farebná'),
          ...drobneMalby('maľba farebná'),
        ],
      }),
      skupina({
        id: 'matZakryvanie',
        nazov: 'Materiál na zakrývanie',
        ikona: 'plachta',
        mj: 'ks',
        praca: 'zakryvanie',
        sekcia: OSTATNY,
        sucasti: (
          [
            ['folia', 'Fólia na zakrytie', 'Fólia zakrývacia', '6'],
            ['papier', 'Papier na podlahu', 'Papier zakrývací', '3'],
            ['paska', 'Páska na zakrytie', 'Páska stavebná ochranná', '1'],
          ] as const
        ).map(([id, nazov, polozka, sp]) =>
          sucast({
            id,
            nazov,
            nazovRiadku: M('zakrývanie'),
            mj: 'ks',
            cena: cenaKat(kat(polozka)),
            mnozstvo: spotreba({ spotreba: sp, jednotka: 'ks', rezerva: false, balenie: '1' }),
            upravitelna: true,
          }),
        ),
      }),
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: false,
  }

  // --- ostatný materiál (bez väzby na práce) --------------------------------------------------------------------
  const ostatne: Krok = {
    id: 'ostatne',
    nazov: 'Ostatný materiál',
    otazka: 'Aký ďalší materiál treba?',
    sekcia: OSTATNY,
    dlazdice: [
      kusy('vodoinst', 'Vodoinštalačný materiál', 'rura', 'set', kat('Vodoinštalačný materiál'), 'Vodoinštalačný materiál', VODOINSTALACNY),
      kusy('rohVentil', 'Rohový ventil', 'rura', 'ks', kat('Rohový ventil'), 'Rohový ventil', VODOINSTALACNY),
      kusy('rohVentilPr', 'Rohový ventil práčkový', 'rura', 'ks', kat('Rohový ventil práčkový'), 'Rohový ventil práčkový', VODOINSTALACNY),
      kusy('sifon', 'Sifón práčkový', 'rura', 'ks', kat('Sifon práčkový'), 'Sifon práčkový', VODOINSTALACNY),
      kusy('kurenar', 'Kurenársky materiál', 'rura', 'set', kat('Kurenársky materiál'), 'Kurenársky materiál', KURENARSKY),
      kusy('pur', 'PUR pena', 'nastroj', 'ks', kat('PUR pena'), 'PUR pena'),
      kusy('vrtaky', 'Vrtáky', 'nastroj', 'sada', kat('Vrtáky'), 'Vrtáky'),
      { ...kusy('zrkadlo', 'Zrkadlo Float s opracovaním', 'okno', 'm²', kat('Zrkadlo Float s opracovaním'), 'Zrkadlo Float s opracovaním'), mnozstvo: { druh: 'rucne', predvolene: '1' } },
    ],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }

  return {
    format: 1,
    modulKod: KOD_MODULU_02,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastný materiál' },
    kroky: [buranie, murovanie, podlahy, obklady, malovanie, ostatne],
    rychleStarty: RYCHLE_STARTY_02,
  }
}

/** „Materiál ku všetkým prácam“ a „Iba lepidlá, hmoty a farby“ (rýchle štarty ukážky). */
export const RYCHLE_STARTY_02: RychlyStart[] = [
  { id: 'vsetko', nazov: 'Materiál ku všetkým prácam', ikona: 'vrstvy', vyskyty: [], vsetkyZPrace: { znacka: null } },
  { id: 'hmoty', nazov: 'Iba lepidlá, hmoty a farby', ikona: 'stierka', vyskyty: [], vsetkyZPrace: { znacka: 'hmota' } },
]

/**
 * Definícia bez skupín, ktorých práca v zdroji nie je (`zdroj` = aktívna definícia 01); vráti aj názvy vynechaných
 * skupín (hlásenie seedu).
 */
export function bezChybajucichPrac(def: DefiniciaKonfiguratora, zdroj: DefiniciaKonfiguratora, vynechat: ReadonlySet<string> = new Set()): { definicia: DefiniciaKonfiguratora; vynechane: string[] } {
  const prace = new Set(zdroj.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).map((d) => d.id))
  const vynechane: string[] = []
  const kroky = def.kroky.map((k) => ({
    ...k,
    dlazdice: k.dlazdice.filter((d) => {
      const ok = !vynechat.has(d.id) && (d.mnozstvo.druh !== 'zPrace' || prace.has(d.mnozstvo.dlazdica))
      if (!ok) vynechane.push(d.nazov)
      return ok
    }),
  }))
  return { definicia: { ...def, kroky }, vynechane }
}
