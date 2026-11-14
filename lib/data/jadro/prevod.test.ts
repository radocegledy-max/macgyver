import { beforeAll, describe, expect, it } from 'vitest'
import { importujExcel, vytvorVzorovuZakazku } from '@/lib/import'
import type { Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { MiestnostRiadok, ModulRiadok, PolozkaRiadok, SekciaRiadok, VymeraRiadok } from '@/lib/db/typy'
import { citajSubor } from '@/lib/testy/data'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'
import {
  ChybaPrevodu,
  doStlpca,
  jeUuid,
  kanonicke,
  riadkyZRozpoctu,
  rozpocetZRiadkov,
  verzieRiadkovZRiadkov,
  type RiadkyNaZapis,
  type RiadkyVerzie,
} from './prevod'

/** Konštanty výpočtu plôch ako z jsonb (iné poradie kľúčov – prevod ich ustáli). */
const VYPOCET_DB = { vyskaMiestnosti: '2.60', plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2' }

/** Riadky na zápis → riadky ako z DB (doplní stĺpce, ktoré dopĺňa databáza; numeric s pevnými desatinnými miestami). */
function akoZDb(riadky: RiadkyNaZapis): RiadkyVerzie {
  const cas = new Date('2026-11-11T10:00:00Z')
  const sledovanie = { verziaRiadku: 1, vytvorene: cas, zmenene: cas, zmenilId: null }
  const pevne = (x: string | null | undefined, miest: number) => (x == null ? null : d(x).toFixed(miest))
  return {
    moduly: riadky.moduly.map((m) => ({ ...sledovanie, ...m, prirazka: pevne(m.prirazka, 10) }) as ModulRiadok),
    sekcie: riadky.sekcie.map((s) => ({ ...sledovanie, ...s }) as SekciaRiadok),
    polozky: riadky.polozky.map(
      (p) =>
        ({
          ...sledovanie,
          katalogPolozkaId: null,
          ...p,
          mnozstvo: pevne(p.mnozstvo, 3),
          nakupMj: pevne(p.nakupMj, 4),
        }) as PolozkaRiadok,
    ),
    vymery: riadky.vymery.map((v) => ({ ...sledovanie, miestnostId: null, ...v, hodnota: pevne(v.hodnota, 3) }) as VymeraRiadok),
    miestnosti: riadky.miestnosti.map(
      (m) => ({ ...sledovanie, plocha: null, ...m, dlzka: pevne(m.dlzka, 3), sirka: pevne(m.sirka, 3), vyska: pevne(m.vyska, 3) }) as MiestnostRiadok,
    ),
  }
}

/** Rozpočet s id premapovanými späť na id domény (na porovnanie s pôvodným). */
function spatNaIdDomeny(r: Rozpocet, riadky: RiadkyNaZapis): Rozpocet {
  const polozky = new Map([...riadky.idPoloziek].map(([dom, db]) => [db, dom]))
  const sekcie = new Map([...riadky.idSekcii].map(([dom, db]) => [db, dom]))
  return {
    ...r,
    moduly: r.moduly.map((m) => ({
      ...m,
      sekcie: m.sekcie.map((s) => ({ ...s, id: sekcie.get(s.id) as string })),
      polozky: m.polozky.map((p) => ({ ...p, id: polozky.get(p.id) as string, sekciaId: sekcie.get(p.sekciaId) as string })),
    })),
  }
}

describe('čísla', () => {
  it('kanonický tvar a kontrola presnosti stĺpca', () => {
    expect(kanonicke('72.800')).toBe('72.8')
    expect(kanonicke('6.4930')).toBe('6.493')
    expect(kanonicke('0.0000')).toBe('0')
    expect(doStlpca('0.2143587421', 'podiel', 'x')).toBe('0.2143587421')
    expect(doStlpca('6.4930', 'cenaMj', 'x')).toBe('6.493')
    expect(doStlpca('33.155', 'mnozstvo', 'x')).toBe('33.155')
    expect(() => doStlpca('0.21435874211', 'podiel', 'Modul x')).toThrow(ChybaPrevodu)
    expect(() => doStlpca('1.23456', 'cenaMj', 'x')).toThrow(/4 desatinných miest/)
    expect(() => doStlpca('33.1555', 'mnozstvo', 'x')).toThrow(/presnosť/)
    expect(() => doStlpca('100000000000', 'mnozstvo', 'x')).toThrow(/príliš veľké/)
    expect(() => doStlpca('abc', 'mnozstvo', 'x')).toThrow(/nie je platné číslo/)
  })

  it('UUID', () => {
    expect(jeUuid(crypto.randomUUID())).toBe(true)
    expect(jeUuid('stavba-praca-r25')).toBe(false)
  })
})

describe('prevod doména ↔ riadky', () => {
  it('null ≠ 0, presnosť, udaje, mimo súčtu, termín s textom, desatinné poradie', () => {
    const rozpocet = novyRozpocet({
      sadzbaDph: '0.23',
      vymery: [
        { kod: 'steny', nazov: 'Plocha stien', mj: 'm2', poradie: 1, hodnota: '33.155', vyraz: null },
        { kod: 'spolu', nazov: 'Spolu', mj: 'm2', poradie: 1.5, hodnota: null, vyraz: 'steny * 2' },
      ],
      moduly: [
        novyModul({
          kod: 'stavba-praca',
          prirazka: '0.2143587421',
          termin: { rezim: 'dohoda', od: null, do: null, text: 'cca. 5 týždňov' },
          poznamky: ['Prvá', 'Druhá'],
          polozky: [
            novaPolozka({ id: 'a', sekciaId: 's1', poradie: 1, nakupMj: '6.4930', mnozstvo: '0' }),
            novaPolozka({ id: 'b', sekciaId: 's1', poradie: 1.5, nakupMj: null, mnozstvo: null, zapocitana: false }),
            novaPolozka({ id: 'c', sekciaId: 's2', poradie: 0.25, udaje: { miestnost: '1.02', vyrobca: 'Grohe' }, vazba: 'steny' }),
            novaPolozka({ id: 'd', sekciaId: 's1', poradie: 2, rezim: 'list', cennikovaCena: '120', rabat: '0.15', nakupMj: '0' }),
          ],
        }),
      ],
    })
    const riadky = riadkyZRozpoctu(rozpocet, 'verzia-1')
    expect(riadky.polozky.every((p) => jeUuid(p.id) && p.kluc === p.id)).toBe(true)
    expect(riadky.sekcie.every((s) => jeUuid(s.id) && s.kluc === s.id)).toBe(true)
    const polozkaA = riadky.polozky.find((p) => p.id === riadky.idPoloziek.get('a'))
    expect(polozkaA).toMatchObject({ nakupMj: '6.493', mnozstvo: '0' })
    expect(riadky.moduly[0]?.prirazka).toBe('0.2143587421')

    const z = rozpocetZRiadkov({ sadzbaDph: '0.2300', prenesenieDanovejPovinnosti: false, verziaRiadku: 1, vypocetMiestnosti: VYPOCET_DB }, akoZDb(riadky))
    const spat = spatNaIdDomeny(z, riadky)
    const ocakavany = structuredClone(rozpocet)
    // poradie položiek: sekcia (s1, s2), potom kľúč triedenia
    const m = ocakavany.moduly[0] as (typeof ocakavany.moduly)[number]
    m.polozky = ['a', 'b', 'd', 'c'].map((id) => m.polozky.find((p) => p.id === id) as (typeof m.polozky)[number])
    ;(m.polozky[0] as { nakupMj: string }).nakupMj = '6.493'
    expect(spat).toEqual(ocakavany)
    const b = spat.moduly[0]?.polozky.find((p) => p.id === 'b')
    expect(b?.nakupMj).toBeNull()
    expect(b?.mnozstvo).toBeNull()
    expect(spat.moduly[0]?.polozky.find((p) => p.id === 'a')?.mnozstvo).toBe('0')
  })

  it('chybná sekcia, duplicity a strata presnosti sú chyby', () => {
    const zla = novyRozpocet({ moduly: [novyModul({ polozky: [novaPolozka({ sekciaId: 'neexistuje' })] })] })
    expect(() => riadkyZRozpoctu(zla, 'v')).toThrow(/sekciu neexistuje/)
    const dvaModuly = novyRozpocet({ moduly: [novyModul(), novyModul()] })
    expect(() => riadkyZRozpoctu(dvaModuly, 'v')).toThrow(/dvakrát/)
    const presnost = novyRozpocet({ moduly: [novyModul({ polozky: [novaPolozka({ nakupMj: '1.00001' })] })] })
    expect(() => riadkyZRozpoctu(presnost, 'v')).toThrow(ChybaPrevodu)
    const poradie = novyRozpocet({ moduly: [novyModul({ polozky: [novaPolozka({ poradie: Number.NaN })] })] })
    expect(() => riadkyZRozpoctu(poradie, 'v')).toThrow(/konečné/)
  })

  it('verzie riadkov majú kľúče protokolu', () => {
    const r = novyRozpocet({
      vymery: [{ kod: 'steny', nazov: 'S', mj: 'm2', poradie: 1, hodnota: '1', vyraz: null }],
      moduly: [novyModul({ polozky: [novaPolozka()] })],
    })
    const riadky = akoZDb(riadkyZRozpoctu(r, 'v'))
    const verzie = verzieRiadkovZRiadkov({ sadzbaDph: '0.23', prenesenieDanovejPovinnosti: false, verziaRiadku: 7, vypocetMiestnosti: VYPOCET_DB }, riadky)
    expect(Object.keys(verzie).sort()).toEqual(
      ['rozpocet', 'modul:m1', 'vymera:steny', `polozka:${riadky.polozky[0]?.id}`, `sekcia:${riadky.sekcie[0]?.id}`, `sekcia:${riadky.sekcie[1]?.id}`].sort(),
    )
    expect(verzie.rozpocet).toBe(7)
  })
})

describe('vzorová zákazka: prevod tam a späť bez straty', () => {
  let vzor: Rozpocet
  beforeAll(async () => {
    vzor = vytvorVzorovuZakazku((await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet)
  })

  it('všetkých 365 položiek, poradie, väzby a čísla ostanú', () => {
    const riadky = riadkyZRozpoctu(vzor, 'v')
    expect(riadky.polozky).toHaveLength(365)
    const z = spatNaIdDomeny(rozpocetZRiadkov({ sadzbaDph: '0.2300', prenesenieDanovejPovinnosti: false, verziaRiadku: 1, vypocetMiestnosti: VYPOCET_DB }, akoZDb(riadky)), riadky)
    expect(z).toEqual(vzor)
  })
})
