import { beforeAll, describe, expect, it } from 'vitest'
import { importujExcel, vytvorVzorovuZakazku } from '@/lib/import'
import type { Rozpocet } from '@/lib/kalkulacia'
import { citajSubor, polozka } from '@/lib/testy/data'
import { novaPolozka } from '@/lib/testy/tvorba'
import { porovnajRozpocty } from './porovnanie'

let vzor: Rozpocet

beforeAll(async () => {
  vzor = vytvorVzorovuZakazku((await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet)
})

function stavba(r: Rozpocet) {
  return r.moduly.find((m) => m.kod === 'stavba-praca') as Rozpocet['moduly'][number]
}

describe('porovnanie verzií', () => {
  it('rovnaké verzie: bez zmien, rozdiely 0', () => {
    const p = porovnajRozpocty(vzor, structuredClone(vzor))
    expect(p.bezZmien).toBe(true)
    expect(p.zakazka.bezDph).toEqual({ stara: '66131.21', nova: '66131.21', rozdiel: '0.00' })
    expect(p.moduly).toHaveLength(18)
    expect(p.moduly[0]?.kod).toBe('stavba-praca')
  })

  it('pridané, odobraté a zmenené položky po poliach, prepočítané z výmery, rozdiel súm modulu a zákazky', () => {
    const nova = structuredClone(vzor)
    const s = stavba(nova)
    const r25 = polozka(nova, 'stavba-praca', 25)
    const r9 = polozka(nova, 'stavba-praca', 9)
    // zmena ceny a voľného údaja
    r9.nakupMj = '400'
    r9.udaje = { ...r9.udaje, poznamka2: 'nové' }
    // odobratá položka
    s.polozky = s.polozky.filter((p) => p.id !== r25.id)
    // pridaná položka
    s.polozky.push(novaPolozka({ id: 'nova-1', sekciaId: s.sekcie[0]?.id as string, predmet: 'Hydroizolácia', mnozstvo: '5', nakupMj: '10' }))
    // výmera steny 72,8 → 80: zmení naviazané položky bez zmeny ich polí
    const steny = nova.vymery.find((v) => v.kod === 'steny')
    if (steny) steny.hodnota = '80'
    s.prirazka = '0.2'

    const p = porovnajRozpocty(vzor, nova)
    expect(p.bezZmien).toBe(false)
    expect(p.polozky.pridane).toEqual([
      { id: 'nova-1', modul: 'stavba-praca', predmet: 'Hydroizolácia', mj: 'ks', predaj: '60.00', naklad: '50.00' },
    ])
    expect(p.polozky.odobrate.map((x) => x.id)).toEqual([r25.id])
    const zmenena = p.polozky.zmenene.find((x) => x.id === r9.id)
    expect(zmenena?.zmeny).toEqual([
      { pole: 'nakupMj', stara: polozka(vzor, 'stavba-praca', 9).nakupMj, nova: '400' },
      { pole: 'udaje.poznamka2', stara: null, nova: 'nové' },
    ])
    // naviazané na steny (bez r25, ktorá je odobratá): 4 položky Stavby + maľba biela cez výraz
    expect(p.polozky.prepocitane.map((x) => x.modul)).toEqual(Array(5).fill('stavba-praca'))
    expect(p.vymery.zmenene.map((v) => v.kod)).toEqual(['steny', 'malba_biela'])
    expect(p.vymery.zmenene[0]?.hodnota).toEqual({ stara: '72.8', nova: '80' })
    const m = p.moduly.find((x) => x.kod === 'stavba-praca')
    expect(m).toMatchObject({ pridane: 1, odobrate: 1, zmenene: 1, zmeny: [] })
    expect(m?.predaj.stara).toBe('8893.58')
    expect(m?.predaj.rozdiel).not.toBe('0.00')
    // zákazka = zaokrúhlený súčet nezaokrúhlených modulov, rozdiel sa môže líšiť o cent
    expect(Math.abs(Number(p.zakazka.bezDph.rozdiel) - Number(m?.predaj.rozdiel))).toBeLessThanOrEqual(0.01)
    // ostatné moduly sa nezmenili
    expect(p.moduly.filter((x) => x.kod !== 'stavba-praca').every((x) => x.predaj.rozdiel === '0.00')).toBe(true)
  })

  it('zmeny modulu, sekcií a hlavičky zákazky', () => {
    const nova = structuredClone(vzor)
    const s = stavba(nova)
    s.prirazka = '0.25'
    s.zapnuty = true
    const prva = s.sekcie[0]
    if (prva) prva.nazov = 'Búracie práce'
    s.sekcie.push({ id: 'sekcia-nova', nazov: 'Nová', poradie: 99 })
    nova.prenesenieDanovejPovinnosti = true
    const p = porovnajRozpocty(vzor, nova)
    expect(p.moduly[0]?.zmeny).toEqual([{ pole: 'prirazka', stara: '0.2', nova: '0.25' }])
    expect(p.sekcie.premenovane).toHaveLength(1)
    expect(p.sekcie.pridane).toEqual([{ id: 'sekcia-nova', modul: 'stavba-praca', nazov: 'Nová' }])
    expect(p.zakazka.zmeny).toEqual([{ pole: 'prenesenieDanovejPovinnosti', stara: false, nova: true }])
    expect(p.zakazka.dph.nova).toBe('0.00')
    // položky Stavby v režime inherit sú prepočítané (iná prirážka modulu), polia sa nezmenili
    expect(p.polozky.zmenene).toEqual([])
    expect(p.polozky.prepocitane.length).toBeGreaterThan(40)
  })
})
