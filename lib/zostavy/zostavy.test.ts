import { describe, expect, it } from 'vitest'

import type { Vymera } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { aplikujDavku } from '@/lib/operacie'
import type { PolozkaKonfiguratora, SekciaKonfiguratora } from '@/lib/sprava/typy'
import { malyRozpocet } from '@/lib/testy/operacie'
import { novaPolozka as polozkaTestu } from '@/lib/testy/tvorba'

import {
  hlavnaSekcia,
  klucSkupiny,
  krokPoctu,
  maPocet,
  NAJVIAC_ZOSTAV,
  nasobiPocet,
  nasobokVymery,
  navrhSPoctom,
  nazovVymery,
  novaPolozkaZRiadku,
  operacieVymer,
  operacieZostavy,
  pocetZTextu,
  popisKodu,
  predvoleneVolby,
  rozvinZostavu,
  suhrnVyberu,
  textKoeficientu,
  textNasobku,
  textPoctu,
  textPravidla,
  textPridania,
  textUpozornenia,
  textVynechania,
  textZdroja,
  vybraneRiadky,
  vyberRiadok,
  vymeryNavrhu,
  zmenMnozstvo,
  zostavaZVyberu,
  zostavyPasu,
  type PolozkaZostavy,
  type PravidloMnozstva,
  type RiadokZostavy,
} from './index'

const NB = ' '

function kp(zmena: Partial<PolozkaKonfiguratora> & { id: string; nazov: string }): PolozkaKonfiguratora {
  return {
    mj: 'm2',
    udaje: {},
    dodavatel: null,
    predvoleneMnozstvo: null,
    predvolenaVazba: null,
    cena: { nakupMj: '10', cennikovaCena: null, rabat: null },
    kod: null,
    modulKod: 'm1',
    sekcia: 'Prvá',
    poradie: 0,
    staraCena: false,
    cenaPlatiOd: '2026-01-01',
    rezim: 'inherit',
    nakupMj: '10',
    predajMj: '12',
    obrazok: null,
    ...zmena,
  }
}

let poradie = 0
function pz(p: Pick<PolozkaKonfiguratora, 'id' | 'nazov'>, pravidlo: PravidloMnozstva, zmena: Partial<PolozkaZostavy> = {}): PolozkaZostavy {
  poradie += 1
  return {
    id: `z-${p.id}`,
    katalogPolozkaId: p.id,
    poradie,
    pravidlo,
    predvolene: true,
    skupina: '',
    nazov: p.nazov,
    mj: 'm2',
    sekcia: 'Prvá',
    modulKod: 'm1',
    aktivna: true,
    ...zmena,
  }
}

const STENY = kp({ id: '00000000-0000-4000-8000-000000000001', nazov: 'Penetrácia stien' })
const STROPY = kp({ id: '00000000-0000-4000-8000-000000000002', nazov: 'Penetrácia stropov', predvolenaVazba: 'b' })
const LAMINAT = kp({ id: '00000000-0000-4000-8000-000000000003', nazov: 'Laminát', sekcia: 'Štvrtá' })
const ZAKRYVANIE = kp({ id: '00000000-0000-4000-8000-000000000004', nazov: 'Zakrývanie', mj: 'ks', predvoleneMnozstvo: '2' })
const LISTA = kp({ id: '00000000-0000-4000-8000-000000000005', nazov: 'Lišta', mj: 'bm', sekcia: '' })
const BEZ_CENY = kp({ id: '00000000-0000-4000-8000-000000000006', nazov: 'Bez ceny', mj: 'ks', cena: null, rezim: 'bezCeny', nakupMj: null, predajMj: null })
const BEZ_MJ = kp({ id: '00000000-0000-4000-8000-000000000007', nazov: 'Bez MJ', mj: '' })
const SPRCHA = kp({ id: '00000000-0000-4000-8000-000000000008', nazov: 'Sprcha', mj: 'ks', sekcia: 'Štvrtá' })
const VANA = kp({ id: '00000000-0000-4000-8000-000000000009', nazov: 'Vaňa', mj: 'ks', sekcia: 'Štvrtá' })
const KUT = kp({ id: '00000000-0000-4000-8000-000000000010', nazov: 'Kút', mj: 'ks', sekcia: 'Štvrtá' })

const D_KP = kp({ id: '00000000-0000-4000-8000-000000000013', nazov: 'D', predvolenaVazba: 'd' })
const MIMO = kp({ id: '00000000-0000-4000-8000-000000000012', nazov: 'Mimo', sekcia: 'Iná' })

const CENNIK = new Map([STENY, STROPY, LAMINAT, ZAKRYVANIE, LISTA, BEZ_CENY, BEZ_MJ, SPRCHA, VANA, KUT].map((p) => [p.id, p] as const))

/** výmery: a = 10, b = 5, c = a + b (malý rozpočet), d bez hodnoty, e v bm */
const VYMERY: Vymera[] = [
  ...malyRozpocet().vymery,
  { kod: 'd', nazov: 'Výmera D', mj: 'm2', poradie: 4, hodnota: null, vyraz: null },
  { kod: 'e', nazov: 'Obvod', mj: 'bm', poradie: 5, hodnota: '40', vyraz: null },
  { kod: 'f', nazov: 'Chybná', mj: 'm2', poradie: 6, hodnota: null, vyraz: 'a / 0' },
]

const kontext = (zmena: { polozkyModulu?: { katalogPolozkaId: string | null }[]; vymery?: Vymera[] } = {}) => ({
  cennik: CENNIK,
  polozkyModulu: zmena.polozkyModulu ?? [],
  vymery: zmena.vymery ?? VYMERY,
  bezneVymery: [{ kod: 'steny', nazov: 'Plocha stien', mj: 'm2' }],
})

const riadok = (n: { riadky: RiadokZostavy[] }, id: string) => n.riadky.find((r) => r.id === `z-${id}`) as RiadokZostavy

describe('rozvinutie zostavy', () => {
  it('pravidlá: ako v cenníku (väzba / predvolené množstvo), pevné, z výmery × 1 (väzba), × 1,1 (číslo)', () => {
    const n = rozvinZostavu(
      {
        polozky: [
          pz(STROPY, { druh: 'cennik' }),
          pz(ZAKRYVANIE, { druh: 'cennik' }),
          pz(BEZ_CENY, { druh: 'pevne', mnozstvo: '3' }),
          pz(STENY, { druh: 'vymera', kod: 'c', koeficient: '1' }),
          pz(LAMINAT, { druh: 'vymera', kod: 'a', koeficient: '1.1' }),
        ],
      },
      kontext(),
    )
    expect(n.vynechane).toEqual([])
    expect(n.chybajuceVymery).toEqual([])
    expect(riadok(n, STROPY.id)).toMatchObject({ vazba: 'b', mnozstvo: '5', zdroj: { druh: 'vymera', kod: 'b', nazov: 'Výmera B', hodnota: '5', naviazana: true }, upozornenia: [], vybrana: true })
    expect(riadok(n, ZAKRYVANIE.id)).toMatchObject({ vazba: null, mnozstvo: '2', zdroj: { druh: 'cennik' } })
    expect(riadok(n, BEZ_CENY.id)).toMatchObject({ vazba: null, mnozstvo: '3', zdroj: { druh: 'pevne' }, upozornenia: ['bezCeny'] })
    // odvodená výmera c = a + b
    expect(riadok(n, STENY.id)).toMatchObject({ vazba: 'c', mnozstvo: '15', zdroj: { naviazana: true, koeficient: '1' } })
    expect(riadok(n, LAMINAT.id)).toMatchObject({ vazba: null, mnozstvo: '11', zdroj: { naviazana: false, hodnota: '10', koeficient: '1.1' } })
  })

  it('ako v cenníku bez predvoleného množstva = 1; predvolená výmera bez hodnoty = väzba s upozornením', () => {
    const n = rozvinZostavu(
      { polozky: [pz(STENY, { druh: 'cennik' }), pz(D_KP, { druh: 'cennik' })] },
      { ...kontext(), cennik: new Map([...CENNIK, [D_KP.id, D_KP]]) },
    )
    expect(riadok(n, STENY.id)).toMatchObject({ mnozstvo: '1', vazba: null })
    expect(riadok(n, D_KP.id)).toMatchObject({ mnozstvo: null, vazba: 'd', upozornenia: ['chybaVymera'] })
    // ako „Pridať“ – výmeru bez hodnoty panel nedopĺňa (pravidlo cenníka)
    expect(n.chybajuceVymery).toEqual([])
  })

  it('chýbajúca výmera (na doplnenie s názvom z bežných výmer), zadaná bez hodnoty, odvodená bez hodnoty, iná MJ', () => {
    const n = rozvinZostavu(
      {
        polozky: [
          pz(STENY, { druh: 'vymera', kod: 'steny', koeficient: '1' }),
          pz(LISTA, { druh: 'vymera', kod: 'obvod_izby', koeficient: '1.05' }),
          pz(LAMINAT, { druh: 'vymera', kod: 'd', koeficient: '1' }),
          pz(ZAKRYVANIE, { druh: 'vymera', kod: 'd', koeficient: '2' }),
          pz(SPRCHA, { druh: 'vymera', kod: 'e', koeficient: '1' }),
          pz(STROPY, { druh: 'vymera', kod: 'f', koeficient: '1.2' }),
        ],
      },
      kontext(),
    )
    expect(riadok(n, STENY.id)).toMatchObject({ mnozstvo: null, vazba: null, upozornenia: ['chybaVymera'], zdroj: { nazov: 'Plocha stien', hodnota: null, mj: 'm2' } })
    expect(riadok(n, LISTA.id)).toMatchObject({ mnozstvo: null, zdroj: { nazov: 'Obvod izby', mj: 'bm' } })
    // zadaná bez hodnoty: s koeficientom 1 väzba (množstvo príde s výmerou), inak bez množstva
    expect(riadok(n, LAMINAT.id)).toMatchObject({ vazba: 'd', mnozstvo: null, upozornenia: ['chybaVymera'] })
    // ks oproti m² – množstvo ručne
    expect(riadok(n, ZAKRYVANIE.id)).toMatchObject({ vazba: null, mnozstvo: null, upozornenia: ['nesuladMj'] })
    expect(riadok(n, SPRCHA.id)).toMatchObject({ upozornenia: ['nesuladMj'], zdroj: { mj: 'bm' } })
    expect(riadok(n, STROPY.id)).toMatchObject({ mnozstvo: null, upozornenia: ['chybaVymera'] })
    expect(n.chybajuceVymery).toEqual([
      { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', existuje: false },
      { kod: 'obvod_izby', nazov: 'Obvod izby', mj: 'bm', existuje: false },
      { kod: 'd', nazov: 'Výmera D', mj: 'm2', existuje: true },
    ])
  })

  it('položka bez MJ dostane MJ výmery; výmera bez MJ = m²; súčin mimo rozsahu množstva → bez množstva', () => {
    const vymery: Vymera[] = [...VYMERY, { kod: 'g', nazov: 'Bez MJ', mj: '', poradie: 7, hodnota: '999999999', vyraz: null }]
    const n = rozvinZostavu(
      { polozky: [pz(BEZ_MJ, { druh: 'vymera', kod: 'e', koeficient: '1' }), pz(STENY, { druh: 'vymera', kod: 'g', koeficient: '1.5' })] },
      kontext({ vymery }),
    )
    expect(riadok(n, BEZ_MJ.id)).toMatchObject({ vazba: 'e', mj: 'bm', mnozstvo: '40' })
    expect(riadok(n, STENY.id)).toMatchObject({ mnozstvo: null, zdroj: { mj: 'm2', hodnota: '999999999' } })
    expect(nasobokVymery('10', '1.15')).toBe('11.5')
    expect(nasobokVymery('2.3333', '1.1')).toBe('2.567')
  })

  it('už v ponuke → nezaškrtnutá s počtom; voliteľná; archivovaná a z iného konfigurátora sa vynechajú', () => {
    const n = rozvinZostavu(
      {
        polozky: [
          pz(STENY, { druh: 'pevne', mnozstvo: '1' }),
          pz(ZAKRYVANIE, { druh: 'cennik' }, { predvolene: false }),
          pz({ id: 'k-archiv', nazov: 'Stará' }, { druh: 'cennik' }, { aktivna: false }),
          pz({ id: 'k-iny', nazov: 'Presunutá' }, { druh: 'cennik' }, { modulKod: 'm2' }),
        ],
      },
      kontext({ polozkyModulu: [{ katalogPolozkaId: STENY.id }, { katalogPolozkaId: null }, { katalogPolozkaId: STENY.id }] }),
    )
    expect(riadok(n, STENY.id)).toMatchObject({ vybrana: false, pocetVPonuke: 2, upozornenia: ['uzVPonuke'] })
    expect(riadok(n, ZAKRYVANIE.id)).toMatchObject({ vybrana: false, predvolene: false, upozornenia: [] })
    expect(n.vynechane).toEqual([
      { id: 'z-k-archiv', nazov: 'Stará', dovod: 'archivovana' },
      { id: 'z-k-iny', nazov: 'Presunutá', dovod: 'mimoKonfiguratora' },
    ])
  })

  it('alternatívy: vybraná prvá predvolená; skupina s položkou v ponuke nič; skupina s jednou použiteľnou nie je skupina; poradie zostavy', () => {
    const n = rozvinZostavu(
      {
        polozky: [
          pz(VANA, { druh: 'pevne', mnozstvo: '1' }, { skupina: ' Sprcha alebo vaňa ', predvolene: false, poradie: 2 }),
          pz(SPRCHA, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'sprcha alebo vaňa', poradie: 3 }),
          pz(KUT, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'Sprcha ALEBO vaňa', poradie: 4 }),
          pz(STENY, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'Steny', poradie: 1 }),
          pz(STROPY, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'Steny', poradie: 5 }),
          pz(LISTA, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'Sama', poradie: 6 }),
          pz({ id: 'k-archiv', nazov: 'Stará' }, { druh: 'cennik' }, { skupina: 'Sama', aktivna: false, poradie: 7 }),
        ],
      },
      kontext({ polozkyModulu: [{ katalogPolozkaId: STROPY.id }] }),
    )
    expect(n.riadky.map((r) => [r.polozka.nazov, r.skupina, r.vybrana])).toEqual([
      ['Penetrácia stien', 'steny', false],
      ['Vaňa', 'sprcha alebo vaňa', false],
      ['Sprcha', 'sprcha alebo vaňa', true],
      ['Kút', 'sprcha alebo vaňa', false],
      ['Penetrácia stropov', 'steny', false],
      ['Lišta', null, true],
    ])
    expect(riadok(n, VANA.id).nazovSkupiny).toBe('Sprcha alebo vaňa')
    expect(klucSkupiny('  Ab ')).toBe('ab')
  })
})

describe('výmery doplnené v paneli', () => {
  it('nová na koniec s kódom zostavy, existujúcej hodnota; operácie pridaj / uprav', () => {
    const doplnene = [
      { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', existuje: false, hodnota: '72.8' },
      { kod: 'd', nazov: 'Výmera D', mj: 'm2', existuje: true, hodnota: '4' },
      { kod: 'a', nazov: 'Výmera A', mj: 'm2', existuje: false, hodnota: '1' },
    ]
    const v = vymeryNavrhu(VYMERY, doplnene)
    expect(v.find((x) => x.kod === 'd')?.hodnota).toBe('4')
    expect(v.find((x) => x.kod === 'a')?.hodnota).toBe('10')
    expect(v.at(-1)).toEqual({ kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 7, hodnota: '72.8', vyraz: null })
    expect(vymeryNavrhu([], [doplnene[0]!])[0]?.poradie).toBe(1)
    expect(operacieVymer(doplnene.slice(0, 2))).toEqual([
      { typ: 'vymera.pridaj', vymera: { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', hodnota: '72.8', vyraz: null } },
      { typ: 'vymera.uprav', kod: 'd', zmeny: { hodnota: '4' } },
    ])
    expect(nazovVymery('a', VYMERY)).toBe('Výmera A')
    expect(nazovVymery('podlahy_spolu', [])).toBe('Podlahy spolu')
    expect(popisKodu('___')).toBe('___')
  })
})

describe('výber používateľa', () => {
  const n = rozvinZostavu(
    {
      polozky: [
        pz(STENY, { druh: 'vymera', kod: 'a', koeficient: '1' }),
        pz(SPRCHA, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'S' }),
        pz(VANA, { druh: 'pevne', mnozstvo: '1' }, { skupina: 'S' }),
        pz(ZAKRYVANIE, { druh: 'cennik' }, { predvolene: false }),
      ],
    },
    kontext(),
  )

  it('predvolené voľby, zaškrtnutie v skupine odškrtne ostatné, „žiadna zo skupiny“, samostatná položka', () => {
    const v0 = predvoleneVolby(n)
    expect(v0).toEqual({ [`z-${STENY.id}`]: { vybrana: true }, [`z-${SPRCHA.id}`]: { vybrana: true }, [`z-${VANA.id}`]: { vybrana: false }, [`z-${ZAKRYVANIE.id}`]: { vybrana: false } })
    const v1 = vyberRiadok(n, v0, `z-${VANA.id}`, true)
    expect([v1[`z-${SPRCHA.id}`]?.vybrana, v1[`z-${VANA.id}`]?.vybrana, v1[`z-${STENY.id}`]?.vybrana]).toEqual([false, true, true])
    const v2 = vyberRiadok(n, v1, null, false, 's')
    expect([v2[`z-${SPRCHA.id}`]?.vybrana, v2[`z-${VANA.id}`]?.vybrana]).toEqual([false, false])
    const v3 = vyberRiadok(n, {}, `z-${ZAKRYVANIE.id}`, true)
    expect(v3[`z-${ZAKRYVANIE.id}`]).toEqual({ vybrana: true })
    expect(vyberRiadok(n, v3, `z-${STENY.id}`, false)[`z-${STENY.id}`]).toEqual({ vybrana: false })
    // odškrtnutie v skupine ostatné nemení
    expect(vyberRiadok(n, v1, `z-${VANA.id}`, false)[`z-${SPRCHA.id}`]?.vybrana).toBe(false)
  })

  it('ručné množstvo zruší väzbu, späť podľa pravidla; vybrané riadky a nové položky', () => {
    const steny = riadok(n, STENY.id)
    let v = zmenMnozstvo(predvoleneVolby(n), steny, '12.5')
    expect(v[`z-${STENY.id}`]).toEqual({ vybrana: true, mnozstvo: '12.5' })
    expect(vybraneRiadky(n, v).map((x) => [x.riadok.polozka.nazov, x.mnozstvo, x.vazba])).toEqual([
      ['Penetrácia stien', '12.5', null],
      ['Sprcha', '1', null],
    ])
    v = zmenMnozstvo(v, steny, undefined)
    expect(v[`z-${STENY.id}`]).toEqual({ vybrana: true })
    expect(vybraneRiadky(n, v)[0]).toMatchObject({ mnozstvo: '10', vazba: 'a' })
    expect(zmenMnozstvo({}, riadok(n, VANA.id), null)[`z-${VANA.id}`]).toEqual({ vybrana: false, mnozstvo: null })
    expect(vybraneRiadky(n, {}).length).toBe(2)

    const [naviazana, pevna] = vybraneRiadky(n, predvoleneVolby(n))
    expect(novaPolozkaZRiadku(naviazana!, 'n1')).toMatchObject({ id: 'n1', predmet: 'Penetrácia stien', mnozstvo: null, vazba: 'a', vazbaPrerusena: false, katalogPolozkaId: STENY.id, nakupMj: '10' })
    expect(novaPolozkaZRiadku(pevna!, 'n2')).toMatchObject({ mnozstvo: '1', vazba: null, mj: 'ks' })
    const bezMj = rozvinZostavu({ polozky: [pz(BEZ_MJ, { druh: 'vymera', kod: 'e', koeficient: '1' })] }, kontext())
    expect(novaPolozkaZRiadku(vybraneRiadky(bezMj, {})[0]!, 'n3')).toMatchObject({ mj: 'bm', vazba: 'e' })
  })

  it('súhrn počíta engine: suma riadkov a spolu, bez ceny a bez množstva', () => {
    const r = malyRozpocet()
    const m = r.moduly[0]!
    const nove = [
      novaPolozkaZRiadku({ riadok: riadok(n, STENY.id), mnozstvo: null, vazba: 'a' }, 'x1'),
      novaPolozkaZRiadku({ riadok: riadok(n, SPRCHA.id), mnozstvo: '3', vazba: null }, 'x2'),
      novaPolozkaZRiadku({ riadok: riadok(n, ZAKRYVANIE.id), mnozstvo: null, vazba: null }, 'x3'),
    ]
    const s = suhrnVyberu(m, r.vymery, nove)
    // 10 m² × 10 × 1,2 + 3 × 10 × 1,2
    expect(s.polozky.x1?.predaj).toBe('120')
    expect(s.polozky.x2?.predaj).toBe('36')
    expect(s.predaj).toEqual({ presne: '156', zaokruhlene: '156.00' })
    expect([s.pocet, s.bezCeny, s.bezMnozstva]).toEqual([3, 0, 1])
  })
})

describe('jedna dávka operácií', () => {
  const sekcia = (nazov: string, polozky: PolozkaKonfiguratora[], zmena: Partial<SekciaKonfiguratora> = {}): SekciaKonfiguratora => ({
    kluc: nazov.trim().toLocaleLowerCase('sk'),
    nazov,
    sablonaId: `sab-${nazov}`,
    nezaradene: false,
    polozky,
    ...zmena,
  })
  const NULTA = kp({ id: '00000000-0000-4000-8000-000000000011', nazov: 'Zakrytie', mj: 'ks', sekcia: 'Nultá' })
  // cenník m1: Prvá (zákazka má s1), Nultá (pred Prvou, zákazka nemá), Štvrtá (zákazka nemá), nezaradené
  const CENNIK_SEKCIE: SekciaKonfiguratora[] = [
    sekcia('Nultá', [NULTA]),
    sekcia('Prvá', [STENY, STROPY, BEZ_CENY]),
    sekcia('Štvrtá', [LAMINAT, SPRCHA]),
    sekcia('', [LISTA], { kluc: '', sablonaId: null, nezaradene: true }),
  ]
  const zostava = {
    polozky: [
      pz(LAMINAT, { druh: 'vymera', kod: 'novaplocha', koeficient: '1' }),
      pz(NULTA, { druh: 'pevne', mnozstvo: '1' }),
      pz(STENY, { druh: 'vymera', kod: 'a', koeficient: '1' }),
      pz(SPRCHA, { druh: 'pevne', mnozstvo: '2' }),
      pz(LISTA, { druh: 'pevne', mnozstvo: '4' }),
      pz(MIMO, { druh: 'pevne', mnozstvo: '1' }),
    ],
  }
  const cennik = new Map([...CENNIK, [MIMO.id, MIMO], [NULTA.id, NULTA]])

  it('doplnená výmera, chýbajúce sekcie za predchádzajúci krok, položky do sekcie podľa cenníka – jedno aplikovanie', () => {
    const r = malyRozpocet()
    const doplnene = [{ kod: 'novaplocha', nazov: 'Nová plocha', mj: 'm2', existuje: false, hodnota: '20' }]
    const vymery = vymeryNavrhu(r.vymery, doplnene)
    const n = rozvinZostavu(zostava, { cennik, polozkyModulu: r.moduly[0]!.polozky, vymery })
    let i = 0
    const p = operacieZostavy(r, 'm1', CENNIK_SEKCIE, vybraneRiadky(n, predvoleneVolby(n)), doplnene, () => `id${++i}`)
    expect(p?.sekcie).toBe(4)
    expect(p?.polozky).toEqual(['id5', 'id6', 'id7', 'id8', 'id9', 'id10'])
    expect(p?.operacie.slice(0, 5)).toEqual([
      { typ: 'vymera.pridaj', vymera: { kod: 'novaplocha', nazov: 'Nová plocha', mj: 'm2', hodnota: '20', vyraz: null } },
      // Nultá je pred Prvou (prvý krok) – na začiatok modulu
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'id1', nazov: 'Nultá' }, za: null },
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'id2', nazov: 'Štvrtá' }, za: 's1' },
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'id3', nazov: 'Ostatné' }, za: 'id2' },
      // sekcia, ktorú cenník nemá – za posledným krokom so sekciou
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'id4', nazov: 'Iná' }, za: 's3' },
    ])
    const v = aplikujDavku(r, p!.operacie)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    const m = v.rozpocet.moduly[0]!
    expect([...m.sekcie].sort((a, b) => a.poradie - b.poradie).map((s) => s.nazov)).toEqual(['Nultá', 'Prvá', 'Štvrtá', 'Ostatné', 'Druhá', 'Tretia', 'Iná'])
    const nova = (predmet: string) => m.polozky.find((x) => x.predmet === predmet)!
    expect(nova('Laminát')).toMatchObject({ sekciaId: 'id2', vazba: 'novaplocha', mnozstvo: null })
    expect(nova('Penetrácia stien')).toMatchObject({ sekciaId: 's1', vazba: 'a' })
    expect(nova('Lišta')).toMatchObject({ sekciaId: 'id3', mnozstvo: '4' })
    expect(vypocitajZakazku(v.rozpocet).moduly.m1?.polozky[nova('Laminát').id]?.mnozstvo).toBe('20')
  })

  it('krok po pridaní: sekcia s najviac položkami, pri zhode tá prvá; bez položiek null', () => {
    expect(hlavnaSekcia(['s7', 's6', 's6', 's6'])).toBe('s6')
    expect(hlavnaSekcia(['s2', 's1', 's1', 's2'])).toBe('s2')
    expect(hlavnaSekcia(['s3'])).toBe('s3')
    expect(hlavnaSekcia([])).toBeNull()
  })

  it('zákazka bez sekcií: sekcie na koniec v poradí krokov; bez výberu alebo neznámy modul → null', () => {
    const r = { ...malyRozpocet(), moduly: [{ ...malyRozpocet().moduly[0]!, sekcie: [], polozky: [] }] }
    const n = rozvinZostavu({ polozky: zostava.polozky.slice(1, 3) }, { cennik, polozkyModulu: [], vymery: r.vymery })
    let i = 0
    const p = operacieZostavy(r, 'm1', CENNIK_SEKCIE, vybraneRiadky(n, {}), [], () => `n${++i}`)
    expect(p?.operacie.filter((o) => o.typ === 'sekcia.pridaj')).toEqual([
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n1', nazov: 'Nultá' } },
      { typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n2', nazov: 'Prvá' }, za: 'n1' },
    ])
    expect(aplikujDavku(r, p!.operacie).ok).toBe(true)
    expect(operacieZostavy(r, 'm1', CENNIK_SEKCIE, [], [], () => 'x')).toBeNull()
    expect(operacieZostavy(r, 'm9', CENNIK_SEKCIE, vybraneRiadky(n, {}), [], () => 'x')).toBeNull()
    // bez cenníka (chyba načítania) – sekcie podľa položiek
    const bez = operacieZostavy(r, 'm1', null, vybraneRiadky(n, {}), [], () => 'b')
    expect(bez?.operacie.filter((o) => o.typ === 'sekcia.pridaj').length).toBe(2)
  })
})

describe('počet zostáv', () => {
  // pevné 2 ks, ako v cenníku (predvolené 2 ks), ako v cenníku s predvolenou väzbou, z výmery × 1 a × 1,1
  const zostava = {
    polozky: [
      pz(BEZ_CENY, { druh: 'pevne', mnozstvo: '2' }),
      pz(ZAKRYVANIE, { druh: 'cennik' }),
      pz(STROPY, { druh: 'cennik' }),
      pz(STENY, { druh: 'vymera', kod: 'a', koeficient: '1' }),
      pz(LAMINAT, { druh: 'vymera', kod: 'a', koeficient: '1.1' }),
    ],
  }

  it('násobí pevné a cenníkové množstvo, nie z výmery (väzba, koeficient, predvolená väzba cenníka)', () => {
    const n = rozvinZostavu(zostava, kontext())
    expect(n.riadky.map((r) => nasobiPocet(r))).toEqual([true, true, false, false, false])
    expect(maPocet(n)).toBe(true)
    expect(maPocet({ riadky: n.riadky.filter((r) => !nasobiPocet(r)) })).toBe(false)
    expect(maPocet({ riadky: [] })).toBe(false)
  })

  it('návrh pre N zostáv: množstvo × N s množstvom jednej zostavy, ostatné bez zmeny; počet 1 = ten istý návrh', () => {
    const n = rozvinZostavu(zostava, kontext())
    expect(navrhSPoctom(n, 1)).toBe(n)
    const n3 = navrhSPoctom(n, 3)
    expect(n3.vynechane).toBe(n.vynechane)
    expect(n3.chybajuceVymery).toBe(n.chybajuceVymery)
    expect(n3.riadky.map((r) => [r.mnozstvo, r.naJednu, r.vazba])).toEqual([
      ['6', '2', null],
      ['6', '2', null],
      ['5', undefined, 'b'],
      ['10', undefined, 'a'],
      ['11', undefined, null],
    ])
    // výber a väzby sa nemenia; ručné množstvo ostáva, „podľa zostavy“ vráti násobok
    const volby = zmenMnozstvo(predvoleneVolby(n3), riadok(n3, ZAKRYVANIE.id), '4')
    expect(vybraneRiadky(n3, volby).map((v) => [v.riadok.polozka.nazov, v.mnozstvo, v.vazba])).toEqual([
      ['Bez ceny', '6', null],
      ['Zakrývanie', '4', null],
      ['Penetrácia stropov', '5', 'b'],
      ['Penetrácia stien', '10', 'a'],
      ['Laminát', '11', null],
    ])
    expect(vybraneRiadky(n3, zmenMnozstvo(volby, riadok(n3, ZAKRYVANIE.id), undefined))[1]?.mnozstvo).toBe('6')
  })

  it('riadok bez množstva sa nenásobí; násobok mimo rozsahu množstva → bez množstva', () => {
    const n = rozvinZostavu({ polozky: [pz(BEZ_CENY, { druh: 'pevne', mnozstvo: '600000000' })] }, kontext())
    const bezMnozstva = { riadky: [{ ...n.riadky[0]!, mnozstvo: null }] }
    expect(navrhSPoctom(bezMnozstva, 5).riadky[0]).toBe(bezMnozstva.riadky[0])
    expect(navrhSPoctom(n, 2).riadky[0]).toMatchObject({ mnozstvo: null, naJednu: '600000000' })
  })

  it('pole Počet: celé číslo 1 – 999, krok v rozsahu', () => {
    expect(pocetZTextu('2')).toBe(2)
    expect(pocetZTextu(' 12 ')).toBe(12)
    expect(pocetZTextu('999')).toBe(999)
    for (const zle of ['', '0', '000', '1000', '2,5', '2.5', '-1', 'dva', '+3']) expect(pocetZTextu(zle)).toBeNull()
    expect(krokPoctu(1, -1)).toBe(1)
    expect(krokPoctu(1, 1)).toBe(2)
    expect(krokPoctu(5, -1)).toBe(4)
    expect(krokPoctu(NAJVIAC_ZOSTAV, 1)).toBe(NAJVIAC_ZOSTAV)
  })

  it('súčet aj dávka idú cez engine a operácie s násobkom', () => {
    const r = malyRozpocet()
    const n = navrhSPoctom(rozvinZostavu({ polozky: [pz(ZAKRYVANIE, { druh: 'cennik' }), pz(STENY, { druh: 'vymera', kod: 'a', koeficient: '1' })] }, { ...kontext(), vymery: r.vymery }), 5)
    const vybrane = vybraneRiadky(n, predvoleneVolby(n))
    const s = suhrnVyberu(r.moduly[0]!, r.vymery, vybrane.map((v) => novaPolozkaZRiadku(v, v.riadok.id)))
    // Zakrývanie 2 ks × 5 = 10 ks × 12 € + Penetrácia stien 10 m² × 12 € (nenásobí sa)
    expect([s.polozky[`z-${ZAKRYVANIE.id}`]?.mnozstvo, s.polozky[`z-${STENY.id}`]?.mnozstvo]).toEqual(['10', '10'])
    const p = operacieZostavy(r, 'm1', null, vybrane, [], () => globalThis.crypto.randomUUID())
    const v = aplikujDavku(r, p!.operacie)
    expect(v.ok && v.rozpocet.moduly[0]!.polozky.filter((x) => x.katalogPolozkaId !== null).map((x) => [x.predmet, x.mnozstvo, x.vazba])).toEqual([
      ['Zakrývanie', '10', null],
      ['Penetrácia stien', null, 'a'],
    ])
  })

  it('texty: násobok pri riadku a veta pri poli Počet', () => {
    expect(textNasobku('1', 'ks', 5)).toBe(`1${NB}ks × 5${NB}zostáv`)
    expect(textNasobku('2.5', 'm2', 2)).toBe(`2,50${NB}m² × 2${NB}zostavy`)
    const n = rozvinZostavu(zostava, kontext())
    expect(textPoctu(n)).toBe('Násobí pevné množstvá a množstvá z cenníka, položky z výmery nie – výmera je za celú zákazku.')
    expect(textPoctu({ riadky: n.riadky.filter(nasobiPocet) })).toBe('Násobí množstvá všetkých položiek zostavy.')
  })
})

describe('pás zostáv', () => {
  const z = (id: string, polozky: PolozkaKonfiguratora[]) => ({ id, polozky: polozky.map((p) => ({ katalogPolozkaId: p.id })) })
  // CENNIK: STENY a STROPY v sekcii „Prvá“, LAMINAT a SPRCHA v „Štvrtá“, LISTA nezaradená; MIMO v cenníku nie je
  const a = z('a', [LAMINAT, SPRCHA])
  const b = z('b', [STENY, MIMO])
  const c = z('c', [MIMO])
  const d = z('d', [LISTA, STROPY, LAMINAT])

  it('vždy všetky použiteľné zostavy: najprv s položkou v otvorenom kroku, potom ostatné (poradie zo Správy); bez použiteľnej položky nie', () => {
    const v = zostavyPasu([a, b, c, d], CENNIK, 'prvá')
    expect(v.map((x) => [x.zostava.id, x.vKroku, x.pocet])).toEqual([
      ['b', true, 1],
      ['d', true, 3],
      ['a', false, 2],
    ])
    expect(zostavyPasu([a, b, c, d], CENNIK, 'štvrtá').map((x) => x.zostava.id)).toEqual(['a', 'd', 'b'])
    expect(zostavyPasu([a, b, c, d], CENNIK, '').map((x) => x.zostava.id)).toEqual(['d', 'a', 'b'])
  })

  it('krok mimo cenníka (null): všetky v poradí zo Správy, žiadna „v kroku“', () => {
    expect(zostavyPasu([a, b, c, d], CENNIK, null).map((x) => [x.zostava.id, x.vKroku])).toEqual([
      ['a', false],
      ['b', false],
      ['d', false],
    ])
    expect(zostavyPasu([], CENNIK, 'prvá')).toEqual([])
  })
})

describe('uložiť výber ako zostavu', () => {
  it('iba z cenníka, každá raz; väzba → z výmery × 1, množstvo → pevné, bez množstva → ako v cenníku', () => {
    const polozky = [
      polozkaTestu({ id: 'a', katalogPolozkaId: STENY.id, vazba: 'steny', mnozstvo: null }),
      polozkaTestu({ id: 'b', katalogPolozkaId: ZAKRYVANIE.id, mnozstvo: '2.5' }),
      polozkaTestu({ id: 'c', katalogPolozkaId: LISTA.id, mnozstvo: null }),
      polozkaTestu({ id: 'd', katalogPolozkaId: STENY.id }),
      polozkaTestu({ id: 'e', katalogPolozkaId: null }),
      polozkaTestu({ id: 'f', katalogPolozkaId: 'archivovana' }),
      polozkaTestu({ id: 'g', katalogPolozkaId: STROPY.id, vazba: 'b', vazbaPrerusena: true, mnozstvo: '0' }),
    ]
    expect(zostavaZVyberu(polozky, CENNIK)).toEqual({
      polozky: [
        { katalogPolozkaId: STENY.id, pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '1' }, predvolene: true, skupina: '' },
        { katalogPolozkaId: ZAKRYVANIE.id, pravidlo: { druh: 'pevne', mnozstvo: '2.5' }, predvolene: true, skupina: '' },
        { katalogPolozkaId: LISTA.id, pravidlo: { druh: 'cennik' }, predvolene: true, skupina: '' },
        { katalogPolozkaId: STROPY.id, pravidlo: { druh: 'cennik' }, predvolene: true, skupina: '' },
      ],
      mimoCennika: 2,
      opakovane: 1,
    })
  })
})

describe('texty', () => {
  const vymera = (k: string) => (k === 'steny' ? 'Plocha stien' : k)
  it('pravidlo, čip zdroja, upozornenia, vynechanie, tlačidlo', () => {
    expect(textPravidla({ druh: 'cennik' }, 'm2', vymera)).toBe('ako v cenníku')
    expect(textPravidla({ druh: 'pevne', mnozstvo: '2' }, 'ks', vymera)).toBe(`2${NB}ks`)
    expect(textPravidla({ druh: 'pevne', mnozstvo: '2.5' }, 'm2', vymera)).toBe(`2,50${NB}m²`)
    expect(textPravidla({ druh: 'vymera', kod: 'steny', koeficient: '1.0000' }, 'm2', vymera)).toBe('z výmery Plocha stien')
    expect(textPravidla({ druh: 'vymera', kod: 'steny', koeficient: '1.1' }, 'm2', vymera)).toBe('z výmery Plocha stien × 1,1')
    expect(textKoeficientu('0.8500')).toBe('0,85')

    const z = { druh: 'vymera', kod: 'steny', nazov: 'Steny', mj: 'm2', hodnota: '182.4', koeficient: '1', naviazana: true } as const
    expect(textZdroja(z)).toBe(`z výmery Steny 182,40${NB}m²`)
    expect(textZdroja({ ...z, naviazana: false, nazov: 'Podlahy', hodnota: '54.2', koeficient: '1.1' })).toBe(`Podlahy 54,20${NB}m² × 1,1`)
    expect(textZdroja({ ...z, hodnota: null })).toBe('z výmery Steny —')
    expect(textZdroja({ ...z, hodnota: null, naviazana: false })).toBeNull()
    expect(textZdroja({ druh: 'pevne' })).toBeNull()
    expect(textZdroja({ druh: 'cennik' })).toBeNull()

    const r = { zdroj: z, pocetVPonuke: 1, polozka: STENY }
    expect(textUpozornenia('chybaVymera', r)).toBe('Výmera Steny nemá hodnotu – množstvo sa doplní s výmerou.')
    expect(textUpozornenia('chybaVymera', { ...r, zdroj: { ...z, naviazana: false } })).toBe('Zákazka nemá výmeru Steny – zadajte množstvo alebo doplňte výmeru.')
    expect(textUpozornenia('chybaVymera', { ...r, zdroj: { druh: 'cennik' } })).toBe('Zákazka nemá výmeru výmera – zadajte množstvo alebo doplňte výmeru.')
    expect(textUpozornenia('nesuladMj', { ...r, polozka: ZAKRYVANIE })).toBe('Výmera Steny je v inej jednotke ako položka (ks) – zadajte množstvo.')
    expect(textUpozornenia('nesuladMj', { ...r, zdroj: { druh: 'pevne' } })).toBe('Výmera je v inej jednotke ako položka (m²) – zadajte množstvo.')
    expect(textUpozornenia('bezCeny', r)).toBe('Položka v cenníku nemá cenu – doplníte ju v konfigurátore.')
    expect(textUpozornenia('uzVPonuke', r)).toBe('Už je v ponuke – zaškrtnutím pribudne ďalší riadok.')
    expect(textUpozornenia('uzVPonuke', { ...r, pocetVPonuke: 3 })).toBe('Už je v ponuke (3×) – zaškrtnutím pribudne ďalší riadok.')
    expect(textVynechania('archivovana')).toBe('v cenníku je archivovaná')
    expect(textVynechania('mimoKonfiguratora')).toBe('v cenníku tohto konfigurátora už nie je')
    expect(textPridania(0)).toBe('Pridať do ponuky')
    expect(textPridania(3)).toBe(`Pridať do ponuky (3${NB}položky)`)
  })
})
