/**
 * Obsah doplnenia k25 (docs/KOLO-K25.md R9; pripomienky zadávateľa z 1. 12. 2026, K25 rozbor §1 – §4): čo pribudne do
 * aktívnych definícií 01 Stavba – práca, 02 Stavba – materiál, 03 Zdravotechnika a 09 Sanita a ktoré hodnoty sa zmenia.
 * Seed definície (`lib/data/jadro/definicie/**`) sa nemenia – obsah ide ako doplnenie novej revízie (`doplnenie.ts`).
 *
 * Všetko nové má stabilné id s predponou `k25-` (stopa – čo správca zmaže, sa nevráti). Nič nie je predoznačené: nové
 * dlaždice sú vypnuté, nové parametre bez voľby (`bezPredvolenej`), a kde parameter nemá voľbu, ostáva dnešná zostava
 * riadkov. Ceny: kde ich zadávateľ napísal, cenníková cena s DPH (uloží sa bez DPH, rabat 0); inde „príklad“ (nákup,
 * hodnoty a dôvody v správe B3); tvarovky HT a KG sú katalóg bez ceny a bez automatických sád.
 *
 * Pôvodné hodnoty zmien (`povodna`) sú opísané zo seedu revízie 1 (`definicie/stavba-material.ts`, `zdravotechnika.ts`,
 * `sanita.ts`) – zmena sa uplatní iba vtedy, keď ich správca nemenil.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  Cena,
  CastSablony,
  Dlazdica,
  Krok,
  NasobokSpotreby,
  Parameter,
  ParameterCeny,
  ParameterRezervy,
  PodmienkaPrace,
  PodmienkaVyskytu,
  PravidloSpotreby,
  Sablona,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaPriplatku,
  VolbaZaklad,
  ZakladSpotreby,
} from '@/lib/kalkulacia/konfigurator/typy'
import { KOD_MODULU_09, POLOZKY_09, SEKCIE_09 } from '../definicie/sanita'
import { KOD_MODULU_01 } from '../definicie/stavba-praca'
import { KOD_MODULU_02 } from '../definicie/stavba-material'
import { KOD_MODULU_03, SEKCIE_03 } from '../definicie/zdravotechnika'
import type { DoplnenieModulu, OdkazyDoplnenia, PlanDoplnenia, PolozkaDoplnenia, Pridanie, Zmena } from './typy'

/** Operácia v AuditLogu (zdroj `system`) – História zmien ju ukáže pod „Naplnenie Správy zo vzoru“ (`sprava.`). */
export const OPERACIA_DOPLNENIA = 'sprava.doplnenie'

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci (tvar ako v seedoch)
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }
const MAT: CastSablony = { material: true }
/** Názov riadku materiálu: položka cenníka + „ – <práca>“ (ako seed 02). */
const MP = (pripona: string): Sablona => [MAT, ` – ${pripona}`]
const par = (parameter: string, tvar: 'nazov' | 'male' = 'nazov', predpona = ''): CastSablony => ({ parameter, tvar, predpona, vynechatNeutralnu: false })

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, katalog: Uuid | null = null, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(id, nazov, x), katalog, rozmer: null }
}

const cenaKat = (katalog: Uuid | null): Cena => (katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog })

/** Cena podľa voľby parametra (voľby bez položky sa vynechajú). */
function podlaVolby(parameter: string, volby: Record<string, Uuid | null>, inak: Uuid | null = null): Cena {
  const mapa = Object.fromEntries(Object.entries(volby).filter((x): x is [string, Uuid] => x[1] !== null))
  return { druh: 'podlaParametra', parameter, volby: mapa, pravidlo: null, inak }
}

/** Nový parameter s voľbami bez predvolenej voľby (nič predoznačené – N5 O-5). */
function bezVolby(x: Pick<ParameterCeny, 'id' | 'nazov' | 'volby'> & Partial<ParameterCeny>): ParameterCeny {
  return { typ: 'cena', podmienka: null, predvolena: null, bezPredvolenej: true, pravidlo: null, ukazCenu: false, vlastna: null, ...x }
}

function sucast(x: Pick<Sucast, 'id' | 'nazov' | 'nazovRiadku' | 'cena' | 'mnozstvo'> & Partial<Sucast>): Sucast {
  return { mj: null, sekcia: null, zapnuta: true, upravitelna: false, ...x }
}

const MNOZSTVO: ZakladSpotreby = { druh: 'mnozstvo' }

/** Pravidlo spotreby s predvolenými hodnotami seedu 02 (rezerva áno, bez balenia …). */
function spotreba(x: Pick<PravidloSpotreby, 'spotreba' | 'jednotka'> & Partial<Omit<PravidloSpotreby, 'druh'>>): PravidloSpotreby {
  return { druh: 'spotreba', zaklad: MNOZSTVO, delit: false, variant: null, nasobky: [], navyse: null, zaVyskyt: false, rezerva: true, balenie: null, odporucane: [], ...x }
}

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

const zMiestnosti = (velicina: 'podlaha' | 'steny'): Dlazdica['mnozstvo'] => ({
  druh: 'miestnosti',
  cleny: [{ id: velicina, velicina, parameter: null, podmienka: null }],
  predvoleneMiestnosti: { druh: 'vsetky' },
  odhadPriVlastnom: null,
})

/** Hrúbka číslom s rozsahom (R5): pole v zákazke „Hrúbka [5] cm · 3 – 8 cm“. */
function hrubka(jednotka: string, predvolene: Cislo, min: Cislo, max: Cislo, popis: string): Parameter {
  return { typ: 'cislo', id: 'hrubka', nazov: 'Hrúbka', podmienka: null, jednotka, predvolene, popis, min, max }
}

const priklad = (nakup: Cislo) => ({ druh: 'priklad' as const, nakup })
const sDph = (cena: Cislo) => ({ druh: 'cennikSDph' as const, sDph: cena })

// ---------------------------------------------------------------------------------------------------------------
// 01 Stavba – práca
// ---------------------------------------------------------------------------------------------------------------

const MURARSKE = 'Práce murárske'

/**
 * Nové položky cenníka 01 – cena „príklad“ (nákup = predaj ÷ 1,2 ako seed 01: poter 10 €, omietka 14 €, murivo 26 / 30 €).
 * Nákup na 4 desatinné miesta, aby predaj pri prirážke 20 % vyšiel presne (8,3333 × 1,2 = 10,00 €, nie 9,9960 € –
 * fáza C k25).
 */
export const POLOZKY_01: readonly PolozkaDoplnenia[] = [
  { nazov: 'Zhotovenie cementového poteru', mj: 'm2', sekcia: MURARSKE, cena: priklad('8.3333') },
  { nazov: 'Jadrová omietka stien', mj: 'm2', sekcia: MURARSKE, cena: priklad('11.6667') },
  { nazov: 'Murovanie do hrúbky 300 mm', mj: 'm2', sekcia: MURARSKE, cena: priklad('21.6667') },
  { nazov: 'Murovanie do hrúbky 375 mm', mj: 'm2', sekcia: MURARSKE, cena: priklad('25') },
]

/** Voľba výrobcu Porfix pri materiáli priečky (02 ju podmienkou rozlíši od murovanej – Ytong). */
export const PORFIX = 'k25-porfix'
/** Obvodové murivo 30 a 37,5 cm – nové voľby hrúbky murovanej priečky. */
export const H30 = 'k25-h30'
export const H375 = 'k25-h375'

function plan01(k: OdkazyDoplnenia): PlanDoplnenia {
  const poter = dlazdica({
    id: 'k25-poter',
    nazov: 'Poter',
    ikona: 'vrstvy',
    mj: 'm²',
    mnozstvo: zMiestnosti('podlaha'),
    cena: cenaKat(k.kat('Zhotovenie cementového poteru')),
    parametre: [hrubka('cm', '5', '3', '8', 'hrúbka poteru')],
    nazovRiadku: ['Zhotovenie cementového poteru hr. ', par('hrubka'), ' cm', M],
    opakovanie: { pridatText: 'ďalší poter s inou hrúbkou' },
  })
  const omietka = dlazdica({
    id: 'k25-omietka',
    nazov: 'Omietka jadrová',
    ikona: 'stierka',
    mj: 'm²',
    mnozstvo: zMiestnosti('steny'),
    cena: cenaKat(k.kat('Jadrová omietka stien')),
    parametre: [hrubka('mm', '15', '10', '30', 'hrúbka omietky')],
    nazovRiadku: ['Jadrová omietka stien hr. ', par('hrubka'), ' mm', M],
    opakovanie: { pridatText: 'ďalšiu omietku s inou hrúbkou' },
  })
  return {
    pridania: [
      { druh: 'dlazdica', krok: 'murovanie', dlazdica: omietka, miesto: { pred: 'stierkovanie' } },
      { druh: 'dlazdica', krok: 'murovanie', dlazdica: poter, miesto: { pred: 'nivelizacia' } },
      { druh: 'volba', dlazdica: 'novePriecky', parameter: 'mat', volba: vCena(PORFIX, 'Porfix'), miesto: { za: 'mur' } },
      { druh: 'volba', dlazdica: 'novePriecky', parameter: 'hr', volba: vCena(H30, '30 cm', k.kat('Murovanie do hrúbky 300 mm')), miesto: { za: 'h15' } },
      { druh: 'volba', dlazdica: 'novePriecky', parameter: 'hr', volba: vCena(H375, '37,5 cm', k.kat('Murovanie do hrúbky 375 mm')), miesto: { za: H30 } },
    ],
    zmeny: [
      {
        popis: 'hrúbka priečky sa ukáže aj pri materiáli Porfix',
        dlazdica: 'novePriecky',
        ciel: { parameter: 'hr' },
        pole: ['podmienka'],
        povodna: { parameter: 'mat', je: ['mur'] },
        nova: { parameter: 'mat', je: ['mur', PORFIX] },
      },
    ],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 02 Stavba – materiál
// ---------------------------------------------------------------------------------------------------------------

const STAVEBNY = 'Materiál stavebný'
const HMOTA = ['hmota']

/** Rezerva skupiny 0 / 5 / 10 / 15 %, predvolená 10 % – ako seed 02. */
const REZERVA: ParameterRezervy = {
  typ: 'rezerva',
  id: 'rezerva',
  nazov: 'Rezerva',
  podmienka: null,
  predvolena: 'r10',
  volby: (
    [
      ['r0', '0', true],
      ['r5', '5', false],
      ['r10', '10', false],
      ['r15', '15', false],
    ] as const
  ).map(([id, percento, neutralna]): VolbaPriplatku => ({ ...volba(id, `${percento} %`, { neutralna }), percento })),
}

/**
 * Nové položky cenníka 02. Ceny zadávateľa sú s DPH (ako schválená ukážka – Estrich a nivelák výslovne, lepidlo a sieťka
 * rovnako) → cenníková cena bez DPH, rabat 0. Sieťka Vertex 1,07 €/m² = rolka 50 m² (balenie riadku sieťky). Ostatné
 * „príklad“ (nákup za kus / vrece / bm).
 */
export const POLOZKY_02: readonly PolozkaDoplnenia[] = [
  { nazov: 'Baumit Estrich – poter', mj: 'vrece', sekcia: STAVEBNY, cena: sDph('4.10') },
  { nazov: 'Omietka jadrová jednovrstvová', mj: 'vrece', sekcia: STAVEBNY, cena: priklad('7.2'), hladaj: ['Omietka jadrova jednovrstvová'] },
  { nazov: 'Baumit StarContact – lepidlo', mj: 'vrece', sekcia: STAVEBNY, cena: sDph('7.20') },
  { nazov: 'Sieťka Vertex – rolka 50 m²', mj: 'rol', sekcia: STAVEBNY, cena: sDph('53.50') },
  { nazov: 'PORFIX 50', mj: 'ks', sekcia: STAVEBNY, cena: priklad('1.4') },
  { nazov: 'PORFIX 75', mj: 'ks', sekcia: STAVEBNY, cena: priklad('1.8') },
  { nazov: 'PORFIX 100', mj: 'ks', sekcia: STAVEBNY, cena: priklad('2.1') },
  { nazov: 'PORFIX 125', mj: 'ks', sekcia: STAVEBNY, cena: priklad('2.5') },
  { nazov: 'PORFIX 150', mj: 'ks', sekcia: STAVEBNY, cena: priklad('2.9') },
  { nazov: 'PORFIX 300', mj: 'ks', sekcia: STAVEBNY, cena: priklad('5.6') },
  { nazov: 'PORFIX 375', mj: 'ks', sekcia: STAVEBNY, cena: priklad('7') },
  { nazov: 'YTONG 300', mj: 'ks', sekcia: STAVEBNY, cena: priklad('6.2') },
  { nazov: 'YTONG 375', mj: 'ks', sekcia: STAVEBNY, cena: priklad('7.6') },
  { nazov: 'Lepidlo PORFIX', mj: 'vrece', sekcia: STAVEBNY, cena: priklad('7.5') },
  { nazov: 'UD profil', mj: 'bm', sekcia: STAVEBNY, cena: priklad('1') },
  { nazov: 'CD profil', mj: 'bm', sekcia: STAVEBNY, cena: priklad('1.2') },
  { nazov: 'Protihluková páska pod profil 30 m', mj: 'rol', sekcia: STAVEBNY, cena: priklad('6') },
  { nazov: 'Priamy záves', mj: 'ks', sekcia: STAVEBNY, cena: priklad('0.3') },
]

/** Hrúbky murovanej priečky v seede 01 (id volieb) a v cm. */
const HRUBKY_SEED: Record<string, Cislo> = { h5: '5', h75: '7.5', h10: '10', h125: '12.5', h15: '15' }
const VSETKY_HRUBKY = [...Object.keys(HRUBKY_SEED), H30, H375]
/**
 * Lepidlo na tvárnice v kg na m² podľa hrúbky (zadávateľ: priečkovky 100 – 150 mm 2 – 2,5 kg, obvodové murivo
 * 300 – 375 mm 4,5 – 6 kg; 50 a 75 mm príklad úmerne 0,2 kg na cm).
 */
const LEPIDLO_PODLA_HRUBKY: Record<string, Cislo> = { h5: '1', h75: '1.5', h10: '2', h125: '2.25', h15: '2.5', [H30]: '4.5', [H375]: '6' }

const MUR: PodmienkaPrace = { parameter: 'mat', je: ['mur'] }
const POR: PodmienkaPrace = { parameter: 'mat', je: [PORFIX] }

const pravidloLepidla = (): PravidloSpotreby =>
  spotreba({ spotreba: '1', jednotka: 'kg', balenie: '25', nasobky: [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: LEPIDLO_PODLA_HRUBKY, inak: null, jednotka: 'podľa hrúbky' }] })

function plan02(k: OdkazyDoplnenia): PlanDoplnenia {
  const kat = (n: string) => k.kat(n)
  const hrubkaPrace: NasobokSpotreby[] = [{ druh: 'cisloPrace', parameter: 'hrubka', jednotka: 'cm' }]
  const skupina = (id: string, nazov: string, ikona: string, praca: string, sucasti: Sucast[]): Dlazdica =>
    dlazdica({
      id,
      nazov,
      ikona,
      mj: 'm²',
      nazovHlavnej: 'Materiál',
      mnozstvo: { druh: 'zPrace', modul: KOD_MODULU_01, dlazdica: praca, ak: null },
      parametre: [REZERVA],
      sucasti,
      nazovRiadku: [nazov],
    })
  const matPoter = skupina('k25-mat-poter', 'Materiál na poter', 'vrstvy', 'k25-poter', [
    sucast({
      id: 'estrich',
      nazov: 'Poter',
      // názov položky už „– poter“ má: v ponuke „Baumit Estrich – poter · 88 vriec“ (D3), nie „… – poter – poter“
      nazovRiadku: [MAT],
      mj: 'vrece',
      znacky: HMOTA,
      cena: cenaKat(kat('Baumit Estrich – poter')),
      mnozstvo: spotreba({ spotreba: '20', jednotka: 'kg', balenie: '25', nasobky: hrubkaPrace }),
    }),
  ])
  const matOmietka = skupina('k25-mat-omietka', 'Materiál na jadrovú omietku', 'stierka', 'k25-omietka', [
    sucast({
      id: 'omietka',
      nazov: 'Omietka jadrová',
      nazovRiadku: MP('jadrová omietka'),
      mj: 'vrece',
      znacky: HMOTA,
      cena: cenaKat(kat('Omietka jadrová jednovrstvová')),
      mnozstvo: spotreba({ spotreba: '1.4', jednotka: 'kg', balenie: '25', nasobky: [{ druh: 'cisloPrace', parameter: 'hrubka', jednotka: 'mm' }] }),
    }),
  ])

  // --- priečky: Porfix, obvodové murivo 30 a 37,5 cm, 8 ks na m², lepidlo podľa hrúbky -------------------------
  const tvarnice = (id: string, ak: PodmienkaPrace, h: string, katalog: Uuid | null): Sucast =>
    sucast({
      id,
      nazov: 'Tvárnice',
      nazovRiadku: MP('nové priečky'),
      mj: 'ks',
      ak: { vsetky: [ak, { parameter: 'hr', je: [h] }] },
      cena: cenaKat(katalog),
      mnozstvo: spotreba({ spotreba: '8', jednotka: 'ks', balenie: '1' }),
    })
  const porfix: [string, string, string][] = [
    ['k25-porfix50', 'h5', 'PORFIX 50'],
    ['k25-porfix75', 'h75', 'PORFIX 75'],
    ['k25-porfix100', 'h10', 'PORFIX 100'],
    ['k25-porfix125', 'h125', 'PORFIX 125'],
    ['k25-porfix150', 'h15', 'PORFIX 150'],
    ['k25-porfix300', H30, 'PORFIX 300'],
    ['k25-porfix375', H375, 'PORFIX 375'],
  ]
  const retaz = (zaciatok: string, sucasti: Sucast[]): Pridanie[] =>
    sucasti.map((s, i) => ({ druh: 'sucast', dlazdica: 'matPriecky', sucast: s, miesto: { za: i === 0 ? zaciatok : (sucasti[i - 1] as Sucast).id } }))
  const priecky: Pridanie[] = [
    ...retaz('ytong150', [tvarnice('k25-ytong300', MUR, H30, kat('YTONG 300')), tvarnice('k25-ytong375', MUR, H375, kat('YTONG 375'))]),
    ...retaz('tvarniceIne', [
      ...porfix.map(([id, h, n]) => tvarnice(id, POR, h, kat(n))),
      sucast({
        id: 'k25-porfix-ine',
        nazov: 'Tvárnice',
        nazovRiadku: ['Tvárnice Porfix – nové priečky (vlastná hrúbka)'],
        mj: 'ks',
        ak: { vsetky: [POR, { nie: { parameter: 'hr', je: VSETKY_HRUBKY } }] },
        cena: { druh: 'ziadna' },
        mnozstvo: spotreba({ spotreba: '8', jednotka: 'ks', balenie: '1' }),
      }),
    ]),
    {
      druh: 'sucast',
      dlazdica: 'matPriecky',
      sucast: sucast({ id: 'k25-lepidlo-porfix', nazov: 'Lepidlo na tvárnice', nazovRiadku: MP('nové priečky'), mj: 'vrece', ak: POR, znacky: HMOTA, cena: cenaKat(kat('Lepidlo PORFIX')), mnozstvo: pravidloLepidla() }),
      miesto: { za: 'lepidlo' },
    },
  ]
  const tvarniceZmena = (id: string): Zmena => ({
    popis: `tvárnice ${id === 'tvarniceIne' ? '(vlastná hrúbka)' : id.replace('ytong', 'YTONG ')} 8,34 → 8 ks na m²`,
    dlazdica: 'matPriecky',
    ciel: { sucast: id },
    pole: ['mnozstvo', 'spotreba'],
    povodna: '8.34',
    nova: '8',
  })

  // --- SDK strop (R6): UD z obvodu v bm, páska pod profil, CD hlavné a priečne rastrom, závesy ------------------
  const SDK = MP('sadrokartónový strop')
  const OBVOD: ZakladSpotreby = { druh: 'miestnosti', velicina: 'obvod', vyber: null }
  const raster = (smer: 'dlhsia' | 'kratsia', rozostup: Cislo, meria: 'dlzka' | 'body'): ZakladSpotreby =>
    meria === 'body' ? { druh: 'raster', smer, rozostup, odSteny: '0.1', meria, rozostupBodov: '0.8' } : { druh: 'raster', smer, rozostup, odSteny: '0.1', meria }
  const ud30Povodny = sucast({ id: 'ud30', nazov: 'Obvodové profily', nazovRiadku: SDK, mj: 'ks', cena: cenaKat(kat('UD-30 profil')), mnozstvo: spotreba({ spotreba: '1.1', jednotka: 'm', balenie: '3' }) })
  const ud30Novy = sucast({
    id: 'ud30',
    nazov: 'Obvodové profily',
    nazovRiadku: SDK,
    mj: 'bm',
    cena: cenaKat(kat('UD profil')),
    mnozstvo: spotreba({ zaklad: OBVOD, spotreba: '1', jednotka: 'm', rezerva: false, balenie: '3', riadokV: 'jednotke' }),
  })
  const cd60Povodny = sucast({ id: 'cd60', nazov: 'Nosné profily', nazovRiadku: SDK, mj: 'ks', cena: cenaKat(kat('CD - 60 profil')), mnozstvo: spotreba({ spotreba: '3.2', jednotka: 'm', balenie: '4' }) })
  const sdk: Sucast[] = [
    sucast({ id: 'k25-paska', nazov: 'Páska pod profil', nazovRiadku: SDK, mj: 'rol', cena: cenaKat(kat('Protihluková páska pod profil 30 m')), mnozstvo: spotreba({ zaklad: OBVOD, spotreba: '1', jednotka: 'm', rezerva: false, balenie: '30' }) }),
    sucast({
      id: 'k25-cd-hlavne',
      nazov: 'CD profil – hlavný',
      // dva riadky tej istej položky – v ponuke „CD profil hlavný / priečny – sadrokartónový strop“, nie dvakrát to isté
      nazovRiadku: [MAT, ' hlavný – sadrokartónový strop'],
      mj: 'bm',
      cena: cenaKat(kat('CD profil')),
      mnozstvo: spotreba({ zaklad: raster('dlhsia', '0.5', 'dlzka'), spotreba: '1', jednotka: 'm', rezerva: false, balenie: '4', riadokV: 'jednotke' }),
    }),
    sucast({
      id: 'k25-cd-priecne',
      nazov: 'CD profil – priečny',
      nazovRiadku: [MAT, ' priečny – sadrokartónový strop'],
      mj: 'bm',
      cena: cenaKat(kat('CD profil')),
      mnozstvo: spotreba({ zaklad: raster('kratsia', '0.8', 'dlzka'), spotreba: '1', jednotka: 'm', rezerva: false, balenie: '4', riadokV: 'jednotke' }),
    }),
    sucast({ id: 'k25-zavesy', nazov: 'Priame závesy', nazovRiadku: SDK, mj: 'ks', cena: cenaKat(kat('Priamy záves')), mnozstvo: spotreba({ zaklad: raster('kratsia', '0.8', 'body'), spotreba: '1', jednotka: 'ks', rezerva: false, balenie: '1' }) }),
  ]

  // --- stierkovanie: lepidlo na sieťku 5 kg na m², sieťka Vertex ako variant pri sieťke -------------------------
  const sklo = kat('Sklotextilná sieťka')
  const SIETKA = 'k25-sietka'
  const sietPovodna = sucast({
    id: 'siet',
    nazov: 'Sieťka',
    nazovRiadku: MP('stierkovanie'),
    mj: 'rol',
    ak: { sucast: 'siet', zapnuta: true },
    cena: cenaKat(sklo),
    mnozstvo: spotreba({ spotreba: '1.1', jednotka: 'm²', balenie: '50' }),
  })
  const sietNova: Sucast = {
    ...sietPovodna,
    cena: podlaVolby(SIETKA, { 'k25-sklo': sklo, 'k25-vertex': kat('Sieťka Vertex – rolka 50 m²') }, sklo),
    mnozstvo: { ...(sietPovodna.mnozstvo as PravidloSpotreby), variant: SIETKA },
  }

  return {
    pridania: [
      { druh: 'dlazdica', krok: 'murovanie', dlazdica: matOmietka, miesto: { pred: 'matStierkovanie' } },
      { druh: 'dlazdica', krok: 'murovanie', dlazdica: matPoter, miesto: { pred: 'matNivelizacia' } },
      ...priecky,
      ...sdk.map((s, i): Pridanie => ({ druh: 'sucast', dlazdica: 'matSdkStrop', sucast: s, miesto: { za: i === 0 ? 'ud30' : (sdk[i - 1] as Sucast).id } })),
      {
        druh: 'parameter',
        dlazdica: 'matStierkovanie',
        parameter: bezVolby({ id: SIETKA, nazov: 'Sieťka', vlastna: { druh: 'material', text: 'iná sieťka', znacky: [] }, volby: [vCena('k25-sklo', 'Sklotextilná'), vCena('k25-vertex', 'Vertex')] }),
        miesto: { pred: 'rezerva' },
      },
      {
        druh: 'sucast',
        dlazdica: 'matStierkovanie',
        sucast: sucast({
          id: 'k25-lepidlo-sietka',
          nazov: 'Lepidlo na sieťku',
          nazovRiadku: MP('stierkovanie'),
          mj: 'vrece',
          ak: { sucast: 'siet', zapnuta: true },
          znacky: HMOTA,
          cena: cenaKat(kat('Baumit StarContact – lepidlo')),
          mnozstvo: spotreba({ spotreba: '5', jednotka: 'kg', balenie: '25' }),
        }),
        miesto: { za: 'siet' },
      },
      { druh: 'pole', pole: 'cennikAkoNakup', hodnota: true },
    ],
    zmeny: [
      { popis: 'spotreba nivelačnej hmoty 1,6 → 1,7 kg na m² a mm', dlazdica: 'matNivelizacia', ciel: { sucast: 'hmota' }, pole: ['mnozstvo', 'spotreba'], povodna: '1.6', nova: '1.7' },
      ...['ytong50', 'ytong75', 'ytong100', 'ytong125', 'ytong150', 'tvarniceIne'].map(tvarniceZmena),
      {
        popis: 'lepidlo na tvárnice podľa hrúbky (2 – 2,5 kg na m² pri 10 – 15 cm, 4,5 – 6 kg pri 30 – 37,5 cm)',
        dlazdica: 'matPriecky',
        ciel: { sucast: 'lepidlo' },
        pole: ['mnozstvo'],
        povodna: spotreba({ spotreba: '0.25', jednotka: 'kg', balenie: '25', nasobky: [{ druh: 'volbaPrace', parameter: 'hr', hodnoty: HRUBKY_SEED, inak: null, jednotka: 'cm' }] }),
        nova: pravidloLepidla(),
      },
      {
        popis: 'tvárnice vlastnej hrúbky sa nerátajú pri hrúbke 30 a 37,5 cm',
        dlazdica: 'matPriecky',
        ciel: { sucast: 'tvarniceIne' },
        pole: ['ak'],
        povodna: { vsetky: [MUR, { nie: { parameter: 'hr', je: Object.keys(HRUBKY_SEED) } }] },
        nova: { vsetky: [MUR, { nie: { parameter: 'hr', je: VSETKY_HRUBKY } }] },
      },
      { popis: 'UD profil z obvodu miestností v bm (namiesto plochy × 1,1 m)', dlazdica: 'matSdkStrop', ciel: { sucast: 'ud30' }, pole: [], povodna: ud30Povodny, nova: ud30Novy },
      { popis: 'nosné CD profily „plocha × 3,2 m“ nahradilo rozmiestnenie hlavných a priečnych CD', dlazdica: 'matSdkStrop', ciel: { sucast: 'cd60' }, pole: [], povodna: cd60Povodny, odober: true },
      { popis: 'sieťka s výberom výrobku (bez výberu ako doteraz)', dlazdica: 'matStierkovanie', ciel: { sucast: 'siet' }, pole: [], povodna: sietPovodna, nova: sietNova },
    ],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 03 Zdravotechnika – Kúrenie (R7)
// ---------------------------------------------------------------------------------------------------------------

const PODLAHOVE = 'Ústredné kúrenie - podlahové kúrenie'
/** Sekcia tvaroviek v cenníku 03 (bez ceny – zadávateľ ich naimportuje). */
export const SEKCIA_TVAROVIEK = 'Kanalizácia – tvarovky'

/** Doskové radiátory typ 22, výška 600 – dĺžka, horná hranica pásma (W) a nákup „príklad“. */
const RADIATORY: readonly { id: string; dlzka: string; nazov: string; do: Cislo | null; nakup: Cislo }[] = [
  { id: 'k25-d22-600', dlzka: '600', nazov: 'Doskový typ 22, 600 × 600', do: '1000', nakup: '55' },
  { id: 'k25-d22-1000', dlzka: '1000', nazov: 'Doskový typ 22, 600 × 1000', do: '1700', nakup: '72' },
  { id: 'k25-d22-1400', dlzka: '1400', nazov: 'Doskový typ 22, 600 × 1400', do: '2400', nakup: '95' },
  { id: 'k25-d22-1800', dlzka: '1800', nazov: 'Doskový typ 22, 600 × 1800', do: '3100', nakup: '118' },
  { id: 'k25-d22-2000', dlzka: '2000', nazov: 'Doskový typ 22, 600 × 2000', do: null, nakup: '128' },
]
const telesoRadiatora = (dlzka: string) => `Teleso vykurovacie doskové typ 22 600x${dlzka}`

/** Pásma výkonu radiátora (do W → voľba) – príklad podľa výkonu typu 22 pri 75/65/20 °C so zálohou ~5 %. */
export const PASMA_RADIATORA = RADIATORY.map((r) => ({ do: r.do, volba: r.id }))

const STUPACKA: readonly [string, string, Cislo][] = [
  ['d38', '3/8"', '35'],
  ['d12', '1/2"', '40'],
  ['d1', '1"', '55'],
]
const stupacka = (dim: string) => `Úprava stupačky ${dim} – rezanie, závit, pretesnenie`

const ALPEX: readonly [string, string, string, Cislo][] = [
  ['a16', 'ALPEX 16', 'Rúra AL-PEX 16 × 2 mm', '0.95'],
  ['a20', 'ALPEX 20', 'Rúra AL-PEX 20 × 2 mm', '1.45'],
  ['a26', 'ALPEX 26', 'Rúra AL-PEX 26 × 3 mm', '2.6'],
]

/** Tvarovky HT a KG (rozbor §4): katalóg bez ceny, MJ ks. Zadávateľ písal „HT 30“ – v obchode je HT 32. */
export function tvarovky(): PolozkaDoplnenia[] {
  const out: PolozkaDoplnenia[] = []
  const p = (nazov: string) => out.push({ nazov, mj: 'ks', sekcia: SEKCIA_TVAROVIEK, cena: { druh: 'bez' } })
  for (const sys of ['HT 32', 'HT 40', 'HT 50', 'KG 110', 'KG 125']) {
    for (const uhol of ['15', '30', '45', '87']) p(`${sys} koleno ${uhol}°`)
    p(`${sys} odbočka Y 45°`)
    p(`${sys} odbočka T 87°`)
    for (const dlzka of ['25', '50', '100', '200']) p(`${sys} rúra ${dlzka} cm`)
    p(`${sys} privzdušňovacia hlavica`)
    p(`${sys} záslepka`)
    p(`${sys} príchytka`)
  }
  for (const par of ['50/40', '50/32', '40/32']) {
    p(`HT redukcia ${par}`)
    p(`HT manžeta ${par}`)
  }
  p('KG redukcia 125/110')
  p('Prechod KG 110 / HT 50')
  return out
}

export const POLOZKY_03: readonly PolozkaDoplnenia[] = [
  ...RADIATORY.map((r) => ({ nazov: telesoRadiatora(r.dlzka), mj: 'ks', sekcia: SEKCIE_03.telesa, cena: priklad(r.nakup) })),
  { nazov: 'Montáž H-šrúbenia', mj: 'ks', sekcia: SEKCIE_03.armatury, cena: priklad('12') },
  { nazov: 'H-šrúbenie rohové 1/2" × 3/4"', mj: 'ks', sekcia: SEKCIE_03.armatury, cena: priklad('14') },
  { nazov: 'Montáž ventilu radiátorového rohového G 1/2', mj: 'ks', sekcia: SEKCIE_03.armatury, cena: priklad('12') },
  { nazov: 'Ventil radiátorový rohový 1/2"', mj: 'ks', sekcia: SEKCIE_03.armatury, cena: priklad('9') },
  { nazov: 'Montáž ventilu radiátorového priameho G 1/2', mj: 'ks', sekcia: SEKCIE_03.armatury, cena: priklad('12') },
  { nazov: 'Ventil radiátorový priamy 1/2"', mj: 'ks', sekcia: SEKCIE_03.armatury, cena: priklad('9') },
  ...STUPACKA.map(([, dim, nakup]) => ({ nazov: stupacka(dim), mj: 'ks', sekcia: SEKCIE_03.telesa, cena: priklad(nakup) })),
  { nazov: 'Spustenie a napustenie stupačky', mj: 'ks', sekcia: SEKCIE_03.telesa, cena: priklad('45') },
  { nazov: 'Osadenie pomerového merača tepla', mj: 'ks', sekcia: SEKCIE_03.telesa, cena: priklad('15') },
  { nazov: 'Záložný zdroj pre obehové čerpadlo kotla', mj: 'ks', sekcia: SEKCIE_03.telesa, cena: priklad('180') },
  { nazov: 'Montáž podlahového kúrenia', mj: 'm2', sekcia: PODLAHOVE, cena: priklad('12') },
  ...ALPEX.map(([, , nazov, nakup]) => ({ nazov, mj: 'bm', sekcia: PODLAHOVE, cena: priklad(nakup) })),
  { nazov: 'Systémová doska pre podlahové kúrenie', mj: 'm2', sekcia: PODLAHOVE, cena: priklad('9.5') },
  { nazov: 'Okrajová dilatačná páska', mj: 'bm', sekcia: PODLAHOVE, cena: priklad('0.6') },
  { nazov: 'Priestorový termostat – osadenie a zapojenie', mj: 'ks', sekcia: PODLAHOVE, cena: priklad('45') },
  { nazov: 'Lisovanie spoja AL-PEX', mj: 'ks', sekcia: PODLAHOVE, cena: priklad('6') },
  { nazov: 'Osadenie rozdeľovača a zapojenie termoregulácie', mj: 'ks', sekcia: PODLAHOVE, cena: priklad('280') },
  ...tvarovky(),
]

/**
 * Odkaz na Elektroinštaláciu („elektrika!“): tichá veta s „Otvoriť“; slovo „prívod“ spustí súvislosť v paneli Agent
 * a v Kontrole pred odoslaním, kým v Elektroinštalácii nie je prívod pre túto vec (`POTREBY_POZNAMOK`, kolo k22 B6).
 */
const ELEKTRIKA = { modul: 'elektroinstalacia', text: 'Otvoriť' }

function plan03(k: OdkazyDoplnenia): PlanDoplnenia {
  const kat = (n: string) => k.kat(n)
  const nieZlozit: PodmienkaVyskytu = { nie: { parameter: 'co', je: ['zlozit'] } }
  const VENTIL = 'k25-ventil'
  const PRIPOJENIE = 'k25-pripojenie'
  /** Súčasť radiátora: riadok s položkou cenníka (názov riadku = názov položky + miestnosti) – ako seed 03. */
  const riadok = (id: string, nazov: string, polozka: string, sekcia: string, podmienka: PodmienkaVyskytu): Sucast =>
    sucast({ id, nazov, nazovRiadku: [polozka, M], sekcia, cena: cenaKat(kat(polozka)), mnozstvo: { druh: 'hlavne' }, podmienka })
  const pri = (p: string, volby: string[]): PodmienkaVyskytu => ({ vsetky: [nieZlozit, { parameter: p, je: volby }] })
  const A = SEKCIE_03.armatury
  const radiatorRiadky: Sucast[] = [
    riadok('k25-hsrub-mont', 'H-šrúbenie – montáž', 'Montáž H-šrúbenia', A, pri(PRIPOJENIE, ['k25-spodne'])),
    riadok('k25-hsrub', 'H-šrúbenie', 'H-šrúbenie rohové 1/2" × 3/4"', A, pri(PRIPOJENIE, ['k25-spodne'])),
    riadok('k25-rv-mont', 'Rohový ventil – montáž', 'Montáž ventilu radiátorového rohového G 1/2', A, pri(VENTIL, ['k25-rohovy'])),
    riadok('k25-rv', 'Rohový ventil', 'Ventil radiátorový rohový 1/2"', A, pri(VENTIL, ['k25-rohovy'])),
    riadok('k25-pv-mont', 'Priamy ventil – montáž', 'Montáž ventilu radiátorového priameho G 1/2', A, pri(VENTIL, ['k25-priamy'])),
    riadok('k25-pv', 'Priamy ventil', 'Ventil radiátorový priamy 1/2"', A, pri(VENTIL, ['k25-priamy'])),
  ]
  const termostaticky = { vsetky: [nieZlozit, { nie: { parameter: VENTIL, je: ['k25-rohovy', 'k25-priamy'] } }] }
  const teleso = kat('Teleso vykurovacie doskové typ 21 600x1600')
  const telesoPovodne: Record<string, Uuid> = teleso === null ? {} : { d21: teleso }
  const telesoNove: Record<string, Uuid> = { ...telesoPovodne }
  for (const r of RADIATORY) {
    const id = kat(telesoRadiatora(r.dlzka))
    if (id !== null) telesoNove[r.id] = id
  }

  /** Kusová dlaždica kroku Kúrenie s hlavným riadkom = položka cenníka. */
  const kusova = (id: string, nazov: string, ikona: string, polozka: string | null, nazovRiadku: Sablona, x: Partial<Dlazdica> = {}): Dlazdica =>
    dlazdica({ id, nazov, ikona, mj: 'ks', mnozstvo: { druh: 'kusy', predvolene: '1' }, cena: cenaKat(polozka === null ? null : kat(polozka)), nazovRiadku, ...x })
  const kusove: Dlazdica[] = [
    kusova('k25-stupacka', 'Úprava stupačky', 'rura', null, ['Úprava stupačky – rezanie, závit a pretesnenie ', par('dimenzia')], {
      parametre: [bezVolby({ id: 'dimenzia', nazov: 'Dimenzia', ukazCenu: true, volby: STUPACKA.map(([id, dim]) => vCena(id, dim, kat(stupacka(dim)))) })],
      opakovanie: { pridatText: 'ďalšiu stupačku s inou dimenziou' },
    }),
    kusova('k25-spustenie', 'Spustenie a napustenie stupačky', 'vodovaha', 'Spustenie a napustenie stupačky', ['Spustenie a napustenie stupačky']),
    kusova('k25-merace', 'Osadenie meračov tepla', 'merac', 'Osadenie pomerového merača tepla', ['Osadenie pomerového merača tepla']),
    kusova('k25-zalozny', 'Záložný zdroj ku kotlu', 'zasuvka', 'Záložný zdroj pre obehové čerpadlo kotla', ['Záložný zdroj pre obehové čerpadlo kotla'], {
      poznamky: [{ text: 'Záložný zdroj potrebuje elektrický prívod (zásuvku pri kotle) – pridáte ho v Elektroinštalácii.', odkaz: ELEKTRIKA }],
    }),
  ]

  const podlahove = dlazdica({
    id: 'k25-podlahove-kurenie',
    nazov: 'Podlahové kúrenie',
    ikona: 'rura',
    mj: 'm²',
    nazovHlavnej: 'Montáž',
    mnozstvo: zMiestnosti('podlaha'),
    cena: cenaKat(kat('Montáž podlahového kúrenia')),
    parametre: [bezVolby({ id: 'rura', nazov: 'Rúra', ukazCenu: true, volby: ALPEX.map(([id, nazov]) => vCena(id, nazov)) })],
    sucasti: [
      sucast({
        id: 'rura',
        nazov: 'Rúra AL-PEX',
        nazovRiadku: ['Rúra AL-PEX – ', par('rura'), M],
        mj: 'bm',
        cena: podlaVolby('rura', Object.fromEntries(ALPEX.map(([id, , nazov]) => [id, kat(nazov)]))),
        mnozstvo: { druh: 'hlavne', krat: '6.7', rezerva: '10' },
        upravitelna: true,
      }),
      sucast({ id: 'doska', nazov: 'Systémová doska', nazovRiadku: ['Systémová doska pre podlahové kúrenie', M], mj: 'm²', cena: cenaKat(kat('Systémová doska pre podlahové kúrenie')), mnozstvo: { druh: 'hlavne', rezerva: '10' }, upravitelna: true }),
      sucast({ id: 'paska', nazov: 'Okrajová páska', nazovRiadku: ['Okrajová dilatačná páska', M], mj: 'bm', cena: cenaKat(kat('Okrajová dilatačná páska')), mnozstvo: { druh: 'miestnosti', velicina: 'obvod' } }),
      sucast({
        id: 'termostat',
        nazov: 'Termostat',
        nazovRiadku: ['Priestorový termostat – osadenie a zapojenie', M],
        mj: 'ks',
        cena: cenaKat(kat('Priestorový termostat – osadenie a zapojenie')),
        mnozstvo: { druh: 'pocetMiestnosti', koeficient: '1' },
        upravitelna: true,
      }),
      sucast({ id: 'lisovanie', nazov: 'Lisovanie spojov', nazovRiadku: ['Lisovanie spojov AL-PEX', M], mj: 'ks', cena: cenaKat(kat('Lisovanie spoja AL-PEX')), mnozstvo: { druh: 'pocetMiestnosti', koeficient: '2' }, upravitelna: true }),
      sucast({
        id: 'rozvadzac',
        nazov: 'Rozdeľovač a termoregulácia',
        nazovRiadku: ['Osadenie rozdeľovača a zapojenie termoregulácie'],
        mj: 'ks',
        cena: cenaKat(kat('Osadenie rozdeľovača a zapojenie termoregulácie')),
        mnozstvo: { druh: 'pevne', mnozstvo: '1' },
        upravitelna: true,
      }),
    ],
    nazovRiadku: ['Montáž podlahového kúrenia', M],
    poznamky: [{ text: 'Termoregulácia a termostaty potrebujú elektrický prívod k rozdeľovaču – pridáte ho v Elektroinštalácii.', odkaz: ELEKTRIKA }],
  })
  const krokPodlahove: Krok = {
    id: 'k25-podlahove',
    nazov: 'Podlahové kúrenie',
    otazka: 'Bude sa robiť podlahové kúrenie?',
    sekcia: PODLAHOVE,
    dlazdice: [podlahove],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }

  return {
    pridania: [
      {
        druh: 'pole',
        pole: 'vykonNaM3',
        hodnota: {
          predvolene: '40',
          navrhy: [
            { hodnota: '25', popis: 'novostavba' },
            { hodnota: '35', popis: 'zateplený' },
            { hodnota: '45', popis: 'nezateplený' },
          ],
        },
      },
      ...RADIATORY.map((r, i): Pridanie => ({ druh: 'volba', dlazdica: 'radiator', parameter: 'typ', volba: vCena(r.id, r.nazov), miesto: { za: i === 0 ? 'd21' : (RADIATORY[i - 1] as (typeof RADIATORY)[number]).id } })),
      {
        druh: 'parameter',
        dlazdica: 'radiator',
        parameter: bezVolby({ id: PRIPOJENIE, nazov: 'Pripojenie', podmienka: nieZlozit, volby: [vCena('k25-bocne', 'Bočné'), vCena('k25-spodne', 'Spodné', null, { kratko: 'spodné pripojenie' })] }),
        miesto: { za: 'typ' },
      },
      {
        druh: 'parameter',
        dlazdica: 'radiator',
        parameter: bezVolby({
          id: VENTIL,
          nazov: 'Ventil',
          podmienka: nieZlozit,
          volby: [vCena('k25-rohovy', 'Rohový', null, { kratko: 'rohový ventil' }), vCena('k25-priamy', 'Priamy', null, { kratko: 'priamy ventil' }), vCena('k25-termo', 'Termostatický', null, { kratko: 'termostatický ventil' })],
        }),
        miesto: { za: PRIPOJENIE },
      },
      ...radiatorRiadky.map((s, i): Pridanie => ({ druh: 'sucast', dlazdica: 'radiator', sucast: s, miesto: { za: i === 0 ? 'hlav' : (radiatorRiadky[i - 1] as Sucast).id } })),
      ...kusove.map((dl, i): Pridanie => ({ druh: 'dlazdica', krok: 'kurenie', dlazdica: dl, miesto: { za: i === 0 ? 'rebrik' : (kusove[i - 1] as Dlazdica).id } })),
      { druh: 'krok', krok: krokPodlahove, miesto: { za: 'kurenie' } },
    ],
    zmeny: [
      {
        popis: 'typ radiátora podľa potrebného výkonu (pásma výkonu)',
        dlazdica: 'radiator',
        ciel: { parameter: 'typ' },
        pole: ['podlaPlochy'],
        povodna: undefined,
        nova: { velicina: 'vykon', pasma: PASMA_RADIATORA },
      },
      { popis: 'radiátor – položky cenníka nových typov', dlazdica: 'radiator', ciel: { sucast: 'teleso' }, pole: ['cena', 'volby'], povodna: telesoPovodne, nova: telesoNove },
      ...['tvMont', 'tv', 'hlavMont', 'hlav'].map(
        (id): Zmena => ({ popis: `radiátor – termostatický ventil a hlavica iba bez voľby ventilu alebo pri termostatickom (${id})`, dlazdica: 'radiator', ciel: { sucast: id }, pole: ['podmienka'], povodna: nieZlozit, nova: termostaticky }),
      ),
    ],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 09 Sanita – sprchový žľab 70 / 80 / 90 cm
// ---------------------------------------------------------------------------------------------------------------

const ZLABY: readonly [string, string, Cislo, Cislo][] = [
  ['k25-z70', '70', '125', '31'],
  ['k25-z80', '80', '140', '35'],
  ['k25-z90', '90', '155', '39'],
]
const zlab = (cm: string) => `${POLOZKY_09.zlab} ${cm} cm`
const rost = (cm: string) => `${POLOZKY_09.rost} ${cm} cm`

export const POLOZKY_09_K25: readonly PolozkaDoplnenia[] = ZLABY.flatMap(([, cm, nakupZlab, nakupRost]) => [
  { nazov: zlab(cm), mj: 'ks', sekcia: SEKCIE_09.sprcha, cena: priklad(nakupZlab) },
  { nazov: rost(cm), mj: 'ks', sekcia: SEKCIE_09.sprcha, cena: priklad(nakupRost) },
])

function plan09(k: OdkazyDoplnenia): PlanDoplnenia {
  const DLZKA = 'k25-dlzka-zlabu'
  const zlabP: PodmienkaVyskytu = { parameter: 'odtok', je: ['zlab'] }
  const sDlzkou: PodmienkaVyskytu = { parameter: DLZKA, je: ZLABY.map(([id]) => id) }
  const novy = (id: string, nazov: string, polozka: (cm: string) => string): Sucast =>
    sucast({
      id,
      nazov,
      nazovRiadku: [MAT, M],
      cena: podlaVolby(DLZKA, Object.fromEntries(ZLABY.map(([v, cm]) => [v, k.kat(polozka(cm))]))),
      mnozstvo: { druh: 'hlavne' },
      podmienka: { vsetky: [zlabP, sDlzkou] },
    })
  const bezDlzky = (id: string, nazov: string): Zmena => ({
    popis: `${nazov} bez zvolenej dĺžky ako doteraz`,
    dlazdica: 'sprcha',
    ciel: { sucast: id },
    pole: ['podmienka'],
    povodna: zlabP,
    nova: { vsetky: [zlabP, { nie: sDlzkou }] },
  })
  return {
    pridania: [
      {
        druh: 'parameter',
        dlazdica: 'sprcha',
        parameter: bezVolby({ id: DLZKA, nazov: 'Dĺžka žľabu', podmienka: zlabP, volby: ZLABY.map(([id, cm]) => vCena(id, `${cm} cm`, null, { kratko: `žľab ${cm} cm` })) }),
        miesto: { za: 'odtok' },
      },
      { druh: 'sucast', dlazdica: 'sprcha', sucast: novy('k25-zlab', 'Podlahový žľab', zlab), miesto: { za: 'zlab' } },
      { druh: 'sucast', dlazdica: 'sprcha', sucast: novy('k25-rost', 'Rošt', rost), miesto: { za: 'rost' } },
    ],
    zmeny: [bezDlzky('zlab', 'Podlahový žľab'), bezDlzky('rost', 'Rošt')],
  }
}

/** Doplnenie k25 v poradí zápisu (02 sa overuje nad už doplnenou 01). */
export const DOPLNENIE_K25: readonly DoplnenieModulu[] = [
  { kod: KOD_MODULU_01, polozky: POLOZKY_01, plan: plan01 },
  { kod: KOD_MODULU_02, polozky: POLOZKY_02, plan: plan02, noveCeny: [{ dlazdica: 'matNivelizacia', sucast: 'hmota', sDph: '14.19', popis: 'nivelačná hmota' }] },
  { kod: KOD_MODULU_03, polozky: POLOZKY_03, plan: plan03 },
  { kod: KOD_MODULU_09, polozky: POLOZKY_09_K25, plan: plan09 },
]
