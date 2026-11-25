import { describe, expect, it } from 'vitest'

import { vyhodnotSuvislosti } from '@/lib/ai/suvislosti'
import type { CenaMimoRozsahu, NavrhAi, RiadokZhrnutia, VysledokPrikazu } from '@/lib/ai/typy'
import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { NB, vypocitajZakazku } from '@/lib/kalkulacia'
import type { Operacia } from '@/lib/operacie'
import { cielovaPrirazka, doplnCenu, dotknuteEntity, novaPolozka, pridajPolozku, rozdielDavky, upravModul } from '@/lib/operacie'
import { POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { odoberajPamat, pamatAsistenta, zmenPamat } from './pamat'
import {
  cenaZaMj,
  nadpisNavrhovCien,
  nadpisUpozorneni,
  naOverenie,
  navrhCenyPolozky,
  navrhPolozky,
  pocetNaTlacidle,
  polozkyNaNavrhCien,
  prikazReducer,
  riadkySuvislosti,
  STAV_SPUSTENIA,
  TEXT_BEZ_PRAVA,
  TEXT_BEZ_ZDROJA,
  TEXT_HLADA,
  textPoctu,
  textPraceSuvislosti,
  vysledokPrikazu,
  zoznamNavrhovCien,
  zoznamUpozorneni,
  type NavrhVObchode,
  type StavPrikazu,
} from './pohlad'

const S = 'stavba-praca'
const r = (riadok: number) => `${S}-r${riadok}`
const VZOR = vzorovaZakazka()

function modul(rozpocet: Rozpocet = VZOR): { m: Modul; v: NonNullable<ReturnType<typeof vypocitajZakazku>['moduly'][string]> } {
  const m = rozpocet.moduly.find((x) => x.kod === S)
  const v = vypocitajZakazku(rozpocet).moduly[S]
  if (!m || !v) throw new Error('chýba Stavba')
  return { m, v }
}

/** Návrh v obchode s rozdielom voči `rozpocet` (ako ho počíta obchod). */
function navrh(id: string, operacie: Operacia[], rozpocet: Rozpocet = VZOR, nazov = id): NavrhVObchode {
  const d = rozdielDavky(rozpocet, operacie)
  return { id, nazov, entity: dotknuteEntity(operacie), operacie, rozdiel: d.ok ? d.rozdiel : null, chyba: d.ok ? null : d.chyba.dovod }
}

/** Vzor bez položky (napr. bez penetrácie pod stierku). */
function bezPolozky(id: string): Rozpocet {
  return { ...VZOR, moduly: VZOR.moduly.map((m) => (m.kod === S ? { ...m, polozky: m.polozky.filter((p) => p.id !== id) } : m)) }
}

describe('zoznam upozornení a počet na tlačidle (R30, Main:1838–1839)', () => {
  it('vzor: 4 položky bez ceny s názvom sekcie; s chýbajúcou hydroizoláciou je počet 5 ako v dizajne', () => {
    const { m, v } = modul()
    const u = zoznamUpozorneni(m, v)
    expect(u.map((x) => [x.nazov, x.popis])).toEqual([
      ['Montáž rozvodov - vzduchotechnika', 'bez ceny · Práce murárske'],
      ['Osadenie interiérových dverí', 'bez ceny · Montáž dverí'],
      ['Montáž kovania', 'bez ceny · Montáž dverí'],
      ['Skrátenie/úprava dverí', 'bez ceny · Montáž dverí'],
    ])
    expect(u[0]?.ciel).toEqual({ druh: 'polozka', id: r(28) })
    expect(nadpisUpozorneni(u.length)).toBe('Upozornenia (4)')
    const suvislosti = vyhodnotSuvislosti(VZOR, S, { vysledok: v, noveId: () => 'x' })
    expect(suvislosti.map((s) => s.stav)).toEqual(['splnene', 'splnene', 'splnene', 'chyba'])
    const pocet = pocetNaTlacidle({ upozornenia: u, suvislosti, navrhy: [] })
    expect([pocet, textPoctu(pocet)]).toEqual([5, `5${NB}upozornení`])
  })

  it('položka s viacerými upozorneniami je raz; ceny mimo rozsahu; upozornenia modulu (splátky, prirážka) na konci', () => {
    const rozpocet: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((x) =>
        x.kod !== S
          ? x
          : {
              ...x,
              prirazka: '0.05',
              platby: [{ podiel: '0.4', udalost: 'po podpise ZoD' }, ...x.platby.slice(1)],
              polozky: [
                ...x.polozky.map((p) => (p.id === r(40) ? { ...p, mnozstvo: null } : p.id === r(28) ? { ...p, zapocitana: false } : p)),
                { ...x.polozky[0]!, id: 'nova', predmet: '', poradie: 999, nakupMj: null },
              ],
            },
      ),
    }
    const m = rozpocet.moduly.find((x) => x.kod === S)!
    const v = vypocitajZakazku(rozpocet, { minimalnaPrirazka: '0.1' }).moduly[S]!
    const mimo: CenaMimoRozsahu = {
      polozkaId: r(18),
      predmet: 'Murovanie do hrúbky 50 mm',
      mj: 'm2',
      nakupMj: '150',
      rozsah: { min: '15', max: '15', pocet: 2, zdroj: 'katalog' },
      smer: 'vysoka',
      sprava: '…',
    }
    const u = zoznamUpozorneni(m, v, [mimo, { ...mimo, polozkaId: 'neexistuje' }, { ...mimo, polozkaId: r(19), smer: 'nizka' }])
    expect(u.map((x) => `${x.nazov} | ${x.popis}`)).toEqual([
      'Nová položka | bez ceny · Práce búracie',
      'Murovanie do hrúbky 50 mm | nákup nad obvyklým rozsahom · Práce murárske',
      'Murovanie do hrúbky 100 mm | nákup pod obvyklým rozsahom · Práce murárske',
      'Montáž rozvodov - vzduchotechnika | bez ceny, mimo súčtu · Práce murárske',
      'Osadenie interiérových dverí | bez ceny · Montáž dverí',
      'Montáž kovania | bez ceny, bez množstva · Montáž dverí',
      'Skrátenie/úprava dverí | bez ceny · Montáž dverí',
      `Prirážka modulu | Prirážka modulu je 5,0${NB}%, minimum je 10,0${NB}%.`,
      `Platobné podmienky | ${v.splatky.chyba}`,
    ])
    expect(u.at(-2)?.ciel).toEqual({ druh: 'prirazka' })
    expect(u.at(-1)?.ciel).toEqual({ druh: 'splatky' })
  })

  it('položka bez sekcie (neznáma sekcia) nemá názov sekcie; upozornenie zmiznutej položky sa vynechá', () => {
    const { m, v } = modul()
    const bezSekcie = { ...m, sekcie: [] }
    expect(zoznamUpozorneni(bezSekcie, v)[0]?.popis).toBe('bez ceny')
    const bezPoloziek = { ...m, polozky: [] }
    expect(zoznamUpozorneni(bezPoloziek, v)).toEqual([])
  })

  it('čakajúce návrhy: návrh ceny položky so zoznamu sa nepočíta, príkaz áno; neplatný návrh nie', () => {
    const { m, v } = modul()
    const u = zoznamUpozorneni(m, v)
    const cena = navrh('c', doplnCenu(VZOR, S, r(39), '35'))
    const prikaz = navrh('p', upravModul(VZOR, S, { prirazka: '0.25' }))
    const zly = { ...navrh('z', upravModul(VZOR, S, { prirazka: '0.3' })), chyba: 'neplatí' }
    expect(pocetNaTlacidle({ upozornenia: u, suvislosti: [], navrhy: [cena, prikaz, zly] })).toBe(5)
    expect(pocetNaTlacidle({ upozornenia: [], suvislosti: [{ stav: 'upozornenie' }], navrhy: [] })).toBe(0)
    expect(textPoctu(1)).toBe(`1${NB}upozornenie`)
    expect(textPoctu(3)).toBe(`3${NB}upozornenia`)
  })

  /** Počet ako na serveri (`kontrolaModulu`: navrhy []) pre modul rozpočtu. */
  function pocetModulu(rozpocet: Rozpocet, kod: string, cenyMimo: CenaMimoRozsahu[] = []) {
    const vz = vypocitajZakazku(rozpocet)
    const m = rozpocet.moduly.find((x) => x.kod === kod)!
    const v = vz.moduly[kod]!
    const upozornenia = zoznamUpozorneni(m, v, cenyMimo)
    const suvislosti = vyhodnotSuvislosti(rozpocet, kod, { vysledok: v, vysledokZakazky: vz, noveId: () => 'x' })
    return { pocet: pocetNaTlacidle({ upozornenia, suvislosti, navrhy: [] }), upozornenia, suvislosti, enginu: v.upozornenia.length }
  }

  it('jedno pravidlo (aj server): položka raz, aj keď je bez ceny aj bez množstva (Klimatizácie 36, nie 42 upozornení enginu)', () => {
    const k = pocetModulu(VZOR, 'klimatizacie')
    expect([k.pocet, k.upozornenia.length, k.enginu]).toEqual([36, 36, 42])
    expect(k.upozornenia.filter((u) => u.popis.startsWith('bez ceny, bez množstva'))).toHaveLength(6)
  })

  it('jedno pravidlo: nákup mimo rozsahu pri položke bez množstva je jeden riadok; súvislosť cez dva moduly „!“ áno, ✓ bez množstva nie', () => {
    const bezQ: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((x) => (x.kod !== S ? x : { ...x, polozky: x.polozky.map((p) => (p.id === r(18) ? { ...p, mnozstvo: null } : p)) })),
    }
    const mimo: CenaMimoRozsahu = { polozkaId: r(18), predmet: 'Murovanie do hrúbky 50 mm', mj: 'm2', nakupMj: '150', rozsah: { min: '15', max: '15', pocet: 2, zdroj: 'katalog' }, smer: 'vysoka', sprava: '…' }
    const a = pocetModulu(bezQ, S, [mimo])
    expect(a.upozornenia.find((u) => u.ciel.druh === 'polozka' && u.ciel.id === r(18))?.popis).toBe('bez množstva, nákup nad obvyklým rozsahom · Práce murárske')
    // 4 bez ceny + murovanie (bez množstva a mimo rozsahu) + chýbajúca hydroizolácia
    expect(a.pocet).toBe(6)

    // Dvere: osadenie patrí do Stavby – práca; chýba → „!“ s poznámkou (bez návrhu) sa počíta
    const osadenia = VZOR.moduly.find((x) => x.kod === S)!.polozky.filter((p) => p.predmet.startsWith('Osadenie') && p.predmet.includes('dverí'))
    expect(osadenia).toHaveLength(2)
    const bezOsadenia: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((x) => (x.kod !== S ? x : { ...x, polozky: x.polozky.filter((p) => !osadenia.includes(p)) })),
    }
    const dvere = pocetModulu(bezOsadenia, 'dvere')
    expect(dvere.suvislosti.map((x) => [x.stav, x.novyNavrh, x.poznamka])).toEqual([
      ['chyba', null, 'Osadenie patrí do konfigurátora „Stavba – práca“ – doplňte položku tam.'],
    ])
    expect([pocetModulu(VZOR, 'dvere').pocet, dvere.pocet]).toEqual([0, 1])

    // osadenie v Stavbe bez množstva: v Dverách ✓ s poznámkou (nepočíta sa), v Stavbe je „bez množstva“ v zozname
    const bezMnozstva: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((x) => (x.kod !== S ? x : { ...x, polozky: x.polozky.map((p) => (osadenia.includes(p) ? { ...p, mnozstvo: null, vazba: null } : p)) })),
    }
    const q = pocetModulu(bezMnozstva, 'dvere')
    expect(q.suvislosti.map((x) => [x.stav, x.poznamka])).toEqual([['upozornenie', 'Osadenie v konfigurátore „Stavba – práca“ nemá zadané množstvo.']])
    expect(q.pocet).toBe(0)
    // „Osadenie interiérových dverí“ je už v zozname (bez ceny) – pribudne iba druhé osadenie
    expect(pocetModulu(bezMnozstva, S).pocet).toBe(5 + 1)
  })
})

describe('návrhy cien (Main:1831–1834) a duchový riadok', () => {
  const { m, v } = modul()
  const polozky = polozkyNaNavrhCien(m, v)

  it('položky bez nákupu v poradí modulu (bez režimu cenník − rabat)', () => {
    expect(polozky.map((p) => [p.id, p.mj, p.sekcia])).toEqual([
      [r(28), 'ks', 'Práce murárske'],
      [r(39), 'ks', 'Montáž dverí'],
      [r(40), 'ks', 'Montáž dverí'],
      [r(41), 'ks', 'Montáž dverí'],
    ])
    const sCennikom = { ...m, polozky: m.polozky.map((p) => (p.id === r(28) ? { ...p, rezim: 'list' as const } : p)) }
    expect(polozkyNaNavrhCien(sCennikom, v).map((p) => p.id)).toEqual([r(39), r(40), r(41)])
  })

  it('generovaný riadok dynamického konfigurátora cenu nehľadá (určuje ju voľba); pôvodná položka áno', () => {
    const z = zakazkaSVolbami()
    const stavba = z.rozpocet.moduly[0]!
    const vysledok = vypocitajZakazku(z.rozpocet).moduly['stavba-praca']!
    expect(vysledok.bezCeny).toBe(4)
    expect(polozkyNaNavrhCien(stavba, vysledok).map((p) => [p.id, p.sekcia])).toEqual([[POVODNA, 'Práce búracie']])
  })

  it('návrh z obchodu s cenou a zdrojom; bez zdroja vecná veta; hľadá sa; bez práva; zamietnutá sa nezobrazí', () => {
    const n = navrh('n39', doplnCenu(VZOR, S, r(39), '35'), VZOR, 'Zdroj: priemer zo 6 zákaziek za 12 mesiacov.')
    const riadky = zoznamNavrhovCien({
      polozky,
      navrhy: [n],
      zdroje: new Map([['n39', 'priemer zo 6 zákaziek za 12 mesiacov']]),
      zamietnute: new Set([r(41)]),
      stavBezNavrhu: (id) => (id === r(28) ? 'bezZdroja' : id === r(40) ? 'hlada' : 'bezPrava'),
    })
    expect(riadky.map((x) => [x.nazov, `${x.cena} – ${x.preco}`, x.stav, x.prijatelny])).toEqual([
      ['Montáž rozvodov - vzduchotechnika', `—${NB}€/ks – ${TEXT_BEZ_ZDROJA}`, 'bezZdroja', false],
      ['Osadenie interiérových dverí', `35,00${NB}€/ks – priemer zo 6 zákaziek za 12 mesiacov`, 'navrh', true],
      ['Montáž kovania', `—${NB}€/ks – ${TEXT_HLADA}`, 'hlada', false],
    ])
    expect(nadpisNavrhovCien(riadky.length)).toBe('Návrhy cien pre položky bez ceny (3)')
    // bez popisu zdroja názov návrhu; neplatný návrh sa nedá prijať, cena z operácie
    const neplatny = { ...n, rozdiel: null, chyba: 'neplatí' }
    const [x] = zoznamNavrhovCien({ polozky: polozky.slice(1, 2), navrhy: [neplatny], zdroje: new Map(), zamietnute: new Set(), stavBezNavrhu: () => 'bezPrava' })
    expect([x?.preco, x?.cena, x?.prijatelny]).toEqual(['Zdroj: priemer zo 6 zákaziek za 12 mesiacov.', `35,00${NB}€/ks`, false])
    expect(zoznamNavrhovCien({ polozky: polozky.slice(0, 1), navrhy: [], zdroje: new Map(), zamietnute: new Set(), stavBezNavrhu: () => 'bezPrava' })[0]?.preco).toBe(TEXT_BEZ_PRAVA)
  })

  it('návrh ceny = návrh jednej položky, ktorý dopĺňa nákup; iný návrh tej položky (množstvo) ním nie je', () => {
    const cena = navrh('c', doplnCenu(VZOR, S, r(39), '35'))
    const mnozstvo = navrh('q', [{ typ: 'polozka.uprav', modul: S, id: r(40), zmeny: { mnozstvo: '4' } }])
    const viac = navrh('v', [...doplnCenu(VZOR, S, r(28), '5'), ...doplnCenu(VZOR, S, r(41), '5')])
    const navrhy = [cena, mnozstvo, viac]
    expect([navrhCenyPolozky(navrhy, r(39))?.id, navrhCenyPolozky(navrhy, r(40)), navrhCenyPolozky(navrhy, r(28))]).toEqual(['c', undefined, undefined])
    expect([navrhPolozky(navrhy, r(40))?.id, navrhPolozky(navrhy, r(28))]).toEqual(['q', undefined])
  })

  it('cena za MJ: 2 alebo 4 desatinné miesta, m², bez MJ iba €', () => {
    expect([cenaZaMj('35', 'ks'), cenaZaMj('6.493', 'm2'), cenaZaMj('12', ''), cenaZaMj(null, 'bm')]).toEqual([
      `35,00${NB}€/ks`,
      `6,4930${NB}€/m²`,
      `12,00${NB}€`,
      `—${NB}€/bm`,
    ])
  })

  it('čo overiť: bez AI iba neoverené, AI iba overené bez zdroja a neskúšané; s návrhom a zamietnuté nič', () => {
    const n = navrh('c', doplnCenu(VZOR, S, r(39), '35'))
    expect(naOverenie({ polozky, navrhy: [n], overene: new Set([r(40), r(41)]), skusaneAi: new Set([r(41)]), zamietnute: new Set([r(28)]) })).toEqual({
      deterministicky: [],
      ai: [r(40)],
    })
    expect(naOverenie({ polozky, navrhy: [], overene: new Set(), skusaneAi: new Set(), zamietnute: new Set() }).deterministicky).toHaveLength(4)
  })
})

describe('kontrola súvislostí (Main:1837)', () => {
  it('vzor: tri ✓ a „Sprchový kút nemá hydroizoláciu“ s „Pridať položku“; po pridaní ✓ s poznámkou o množstve', () => {
    const { v } = modul()
    const k = vyhodnotSuvislosti(VZOR, S, { vysledok: v, noveId: () => 'h1' })
    const riadky = riadkySuvislosti(k.map((x) => ({ ...x, pridat: x.novyNavrh !== null })))
    expect(riadky.map((x) => [x.ok ? '✓' : '!', x.text, x.pridat])).toEqual([
      ['✓', 'Stierkovanie má penetráciu', false],
      ['✓', 'Obklad má špárovanie a silikón', false],
      ['✓', 'Dlažba má niveláciu', false],
      ['!', 'Sprchový kút nemá hydroizoláciu', true],
    ])
    const sHydro = k[3]?.novyNavrh?.operacie ?? []
    const d = rozdielDavky(VZOR, sHydro)
    if (!d.ok) throw new Error(d.chyba.sprava)
    const po = riadkySuvislosti(vyhodnotSuvislosti(d.rozpocet, S).map((x) => ({ ...x, pridat: x.novyNavrh !== null })))
    expect(po[3]).toEqual({ pravidlo: 'sprcha-hydroizolacia', text: 'Sprchový kút má hydroizoláciu', poznamka: 'Hydroizolácia nemá zadané množstvo.', ok: true, pridat: false, praca: null })
  })

  it('bez penetrácie pod stierku: „Stierkovanie nemá penetráciu“ s „Pridať položku“ (maliarska penetrácia sa nepočíta)', () => {
    const bez = bezPolozky(r(25))
    const riadky = riadkySuvislosti(vyhodnotSuvislosti(bez, S).map((x) => ({ ...x, pridat: x.novyNavrh !== null })))
    expect(riadky[0]).toMatchObject({ text: 'Stierkovanie nemá penetráciu', ok: false, pridat: true })
    // nesplnené bez možnosti návrhu (iba mimo súčtu) – „!“ bez tlačidla
    expect(riadkySuvislosti([{ pravidlo: 'x', stav: 'chyba', text: 't', poznamka: 'p', pridat: false }])[0]).toMatchObject({ ok: false, pridat: false })
  })

  it('dynamický konfigurátor (kolo k12): riadok s prácou ponúkne „Pridať prácu“ a povie, ktorá práca to bude', () => {
    const praca = { dlazdica: 'silikon', nazov: 'Silikónovanie', krok: 'Obklady', poziadavky: ['silikon'] }
    const [s, bez, splnene] = riadkySuvislosti([
      { pravidlo: 'obklad-sparovanie', stav: 'chyba', text: 'Obklad nemá silikón', poznamka: null, pridat: true, praca },
      { pravidlo: 'sprcha-hydroizolacia', stav: 'chyba', text: 'Sprchový kút nemá hydroizoláciu', poznamka: null, pridat: true, praca: null },
      { pravidlo: 'dlazba-nivelizacia', stav: 'splnene', text: 'Dlažba má niveláciu', poznamka: null, pridat: false, praca },
    ])
    expect(s).toEqual({ pravidlo: 'obklad-sparovanie', text: 'Obklad nemá silikón', poznamka: null, ok: false, pridat: true, praca: { dlazdica: 'silikon', nazov: 'Silikónovanie', krok: 'Obklady' } })
    expect(textPraceSuvislosti(s!.praca!)).toBe('Práca: Silikónovanie (Obklady)')
    // bez práce „Pridať položku“ ako doteraz; splnený riadok tlačidlo nemá
    expect(bez).toMatchObject({ pridat: true, praca: null })
    expect(splnene).toMatchObject({ ok: true, pridat: false, praca: null })
  })
})

describe('príkaz (Main:1689–1702) – stavy a výsledok', () => {
  const ciel = cielovaPrirazka(VZOR, S, { typ: 'predaj', hodnota: '9000' })
  if (!ciel.ok) throw new Error(ciel.chyba)
  const navrhAi: NavrhAi = {
    id: 'p1',
    typ: 'prikaz',
    nazov: `Cieľ predaja 9${NB}000,00${NB}€`,
    modul: S,
    operacie: ciel.operacie,
    rozdiel: (rozdielDavky(VZOR, ciel.operacie) as { rozdiel: NavrhAi['rozdiel'] }).rozdiel,
    vysvetlenie: 'x',
    zdroje: [],
    povod: 'engine',
  }
  const riadky: RiadokZhrnutia[] = [
    { popis: 'prirážka', pred: '0.2', po: ciel.operacie[0]?.typ === 'modul.uprav' ? (ciel.operacie[0].zmeny.prirazka ?? null) : null, format: 'percento' },
    { popis: 'predaj', pred: '8893.58', po: '9000.00', format: 'eur' },
  ]
  const vysledok: VysledokPrikazu = { stav: 'navrh', navrh: navrhAi, riadky, odovodnenie: 'Zdroj: výpočtový engine.', ai: false }

  it('spustenie → premýšľa (stav, text po kúskoch) → návrh; udalosť mimo behu nič nemení', () => {
    let s: StavPrikazu = { druh: 'nic' }
    s = prikazReducer(s, { typ: 'udalost', udalost: { typ: 'text', text: 'x' } })
    expect(s).toEqual({ druh: 'nic' })
    s = prikazReducer(s, { typ: 'spusti' })
    expect(s).toEqual({ druh: 'bezi', stav: STAV_SPUSTENIA, text: '' })
    s = prikazReducer(s, { typ: 'udalost', udalost: { typ: 'stav', text: 'Čítam zákazku…' } })
    s = prikazReducer(s, { typ: 'udalost', udalost: { typ: 'nastroj', nazov: 'navrhni_polozky', popis: 'Pripravujem položky…' } })
    s = prikazReducer(s, { typ: 'udalost', udalost: { typ: 'text', text: 'Navrhujem ' } })
    s = prikazReducer(s, { typ: 'udalost', udalost: { typ: 'text', text: 'hydroizoláciu.' } })
    expect(s).toEqual({ druh: 'bezi', stav: 'Pripravujem položky…', text: 'Navrhujem hydroizoláciu.' })
    s = prikazReducer(s, { typ: 'udalost', udalost: { typ: 'vysledok', vysledok } })
    expect(s).toEqual({ druh: 'navrh', navrhId: 'p1', nazov: navrhAi.nazov, riadky, odovodnenie: 'Zdroj: výpočtový engine.', ai: false })
    expect(prikazReducer(s, { typ: 'zrus' })).toEqual({ druh: 'nic' })
  })

  it('nerozpoznaný (R27) a odpoveď tichým riadkom; odmietnutý cieľ, bez AI a neplatný návrh ako upozornenie; chyba', () => {
    const bezi: StavPrikazu = { druh: 'bezi', stav: STAV_SPUSTENIA, text: '' }
    const v = (x: VysledokPrikazu, chybaObchodu?: string) => prikazReducer(bezi, { typ: 'vysledok', vysledok: x, chybaObchodu })
    expect(v({ stav: 'nerozpoznany', sprava: 'R27' })).toEqual({ druh: 'sprava', ton: 'tichy', text: 'R27' })
    expect(v({ stav: 'odpoved', text: 'Odpoveď.' })).toEqual({ druh: 'sprava', ton: 'tichy', text: 'Odpoveď.' })
    expect(v({ stav: 'chyba', sprava: 'Prirážka nemôže byť záporná.' })).toMatchObject({ ton: 'upozornenie' })
    expect(v({ stav: 'nedostupne', sprava: 'AI nie je.' })).toEqual({ druh: 'sprava', ton: 'upozornenie', text: 'AI nie je.' })
    expect(v(vysledok, 'Návrh už neplatí.')).toEqual({ druh: 'sprava', ton: 'upozornenie', text: 'Návrh už neplatí.' })
    expect(prikazReducer(bezi, { typ: 'udalost', udalost: { typ: 'chyba', sprava: 'Sieť.' } })).toEqual({ druh: 'sprava', ton: 'chyba', text: 'Sieť.' })
    // bez práva / neprihlásený (pred streamom): pokojne, nie ako porucha
    expect(prikazReducer(bezi, { typ: 'udalost', udalost: { typ: 'chyba', sprava: 'Len na čítanie.', http: 403 } })).toEqual({ druh: 'sprava', ton: 'upozornenie', text: 'Len na čítanie.' })
    expect(prikazReducer(bezi, { typ: 'chyba', sprava: 'Sieť.' })).toEqual({ druh: 'sprava', ton: 'chyba', text: 'Sieť.' })
  })

  it('výsledok cieľa 9 000 €: prirážka 20,0 % → 21,44 %, predaj 8 893,58 € → 9 000,00 €, rozdiel +106,42 € (z obchodu)', () => {
    const n = navrh('p1', ciel.operacie)
    const x = vysledokPrikazu({ riadky, kod: S, navrh: n, nazovSekcie: () => undefined, predmet: () => undefined })
    expect(x).toEqual({
      riadky: [
        { popis: 'prirážka', pred: `20,0${NB}%`, po: `21,44${NB}%` },
        { popis: 'predaj', pred: `8${NB}893,58${NB}€`, po: `9${NB}000,00${NB}€` },
      ],
      rozdiel: `+106,42${NB}€`,
      zmeny: [],
    })
    // bez rozdielu v obchode – hodnoty zo servera; neznámy riadok a číslo
    const bez = vysledokPrikazu({ riadky: [...riadky, { popis: 'bez ceny', pred: '4', po: '5', format: 'cislo' }, { popis: 'iné', pred: null, po: '1', format: 'cislo' }], kod: S, navrh: null, nazovSekcie: () => undefined, predmet: () => undefined })
    expect(bez.riadky.slice(2)).toEqual([
      { popis: 'bez ceny', pred: '4', po: '5' },
      { popis: 'iné', pred: '—', po: '1' },
    ])
    expect(bez.rozdiel).toBeNull()
  })

  it('AI návrh s pridaním položky: „pridať … · sekcia“, nová sekcia, bez ceny 4 → 5, rozdiel +0,00 €; zmena a odobratie', () => {
    const ops: Operacia[] = [
      { typ: 'sekcia.pridaj', modul: S, sekcia: { id: 'sn', nazov: 'Hydroizolácie' } },
      ...pridajPolozku(S, 'sn', novaPolozka('h1', { predmet: 'Hydroizolácia sprchového kúta', mj: 'm2' })),
      ...pridajPolozku(S, `${S}-s5`, novaPolozka('h2', { predmet: '' })),
      ...doplnCenu(VZOR, S, r(39), '44.7'),
      { typ: 'polozka.uprav', modul: S, id: r(40), zmeny: { mnozstvo: '4' } },
      { typ: 'polozka.odstran', modul: S, id: r(41) },
    ]
    const n = navrh('a1', ops)
    const sekcie = new Map(VZOR.moduly.find((m) => m.kod === S)!.sekcie.map((s) => [s.id, s.nazov]))
    const predmety = new Map(VZOR.moduly.find((m) => m.kod === S)!.polozky.map((p) => [p.id, p.predmet]))
    const x = vysledokPrikazu({
      riadky: [
        { popis: 'predaj', pred: '8893.58', po: '8893.58', format: 'eur' },
        { popis: 'zisk', pred: '0', po: '0', format: 'eur' },
        { popis: 'bez ceny', pred: '4', po: '5', format: 'cislo' },
      ],
      kod: S,
      navrh: n,
      nazovSekcie: (id) => sekcie.get(id),
      predmet: (id) => predmety.get(id),
    })
    expect(x.zmeny).toEqual([
      { popis: 'nová sekcia', text: 'Hydroizolácie' },
      { popis: 'pridať', text: 'Hydroizolácia sprchového kúta · Hydroizolácie' },
      { popis: 'pridať', text: 'Nová položka · Práce obkladačské' },
      { popis: 'zmeniť', text: `Osadenie interiérových dverí (nákup / MJ — → 44,70)` },
      { popis: 'zmeniť', text: 'Montáž kovania' },
      { popis: 'odobrať', text: 'Skrátenie/úprava dverí' },
    ])
    expect(x.riadky.map((y) => `${y.popis} ${y.pred} → ${y.po}`)).toEqual([
      `predaj 8${NB}893,58${NB}€ → 9${NB}054,50${NB}€`,
      `zisk 1${NB}482,26${NB}€ → 1${NB}509,08${NB}€`,
      'bez ceny 4 → 4',
    ])
    expect(x.rozdiel).toBe(`+160,92${NB}€`)
    // neznáma sekcia a položka
    const y = vysledokPrikazu({ riadky: [], kod: S, navrh: navrh('a2', pridajPolozku(S, `${S}-s5`, novaPolozka('h3', { predmet: 'X' }))), nazovSekcie: () => undefined, predmet: () => undefined })
    expect(y.zmeny).toEqual([{ popis: 'pridať', text: 'X' }])
    expect(y.rozdiel).toBe(`+0,00${NB}€`)
  })
})

describe('pamäť asistenta', () => {
  it('jedna pamäť na obchod; zmena zvýši verziu a upozorní poslucháčov; odhlásenie', () => {
    const obchod = {}
    const p = pamatAsistenta(obchod)
    expect(pamatAsistenta(obchod)).toBe(p)
    expect(pamatAsistenta({})).not.toBe(p)
    let volania = 0
    const odhlas = odoberajPamat(p, () => volania++)
    zmenPamat(p, (x) => x.zamietnute.add('a'))
    odhlas()
    zmenPamat(p, (x) => x.overene.add('b'))
    expect([volania, p.verzia, [...p.zamietnute], [...p.overene]]).toEqual([1, 2, ['a'], ['b']])
  })
})
