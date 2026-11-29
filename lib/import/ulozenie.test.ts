import { beforeAll, describe, expect, it } from 'vitest'

import { NB, vypocitajZakazku, type Polozka } from '@/lib/kalkulacia'
import { chybaUlozenia, importujExcel, type VysledokImportu } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'

let povodny: VysledokImportu

beforeAll(async () => {
  povodny = await importujExcel(citajSubor('docs/zdroj/ROZPOCET_VZOR.xlsx'))
})

/** Výsledok importu s jednou zmenenou položkou (prvá položka Elektroinštalácie). */
function sPolozkou(zmena: Partial<Polozka>): VysledokImportu {
  return {
    ...povodny,
    rozpocet: {
      ...povodny.rozpocet,
      moduly: povodny.rozpocet.moduly.map((m) =>
        m.kod === 'elektroinstalacia' ? { ...m, polozky: m.polozky.map((p, i) => (i === 0 ? { ...p, ...zmena } : p)) } : m,
      ),
    },
  }
}

describe('dá sa import uložiť (kolo k20 A1)', () => {
  it('pôvodný ROZPOCET_VZOR.xlsx: oprava chybného vzorca má pevnú cenu na 4 miesta a zákazka sa dá založiť', () => {
    expect(chybaUlozenia(povodny)).toBeNull()
    const oprava = povodny.rozpocet.moduly.flatMap((m) => m.polozky).filter((p) => p.internaPoznamka.includes('Chyba vzorca v Exceli'))
    expect(oprava.length).toBeGreaterThan(0)
    for (const p of oprava) expect(p.pevnaCena).toMatch(/^\d+(\.\d{1,4})?$/)
    // súčet, ktorý sľúbi náhľad (65 651,15 € bez DPH)
    expect(vypocitajZakazku(povodny.rozpocet).dph.zaklad).toBe('65651.15')
  })

  it('číslo s viac desatinnými miestami, než drží databáza: veta s položkou, hárkom a riadkom', () => {
    const prva = povodny.rozpocet.moduly.find((m) => m.kod === 'elektroinstalacia')?.polozky[0] as Polozka
    const kde = povodny.zdroj[prva.id]
    expect(kde).toBeDefined()
    expect(chybaUlozenia(sPolozkou({ rezim: 'fixed', pevnaCena: '30.800000000000004' }))).toBe(
      `Položku „${prva.predmet}“ (hárok ${kde?.harok}, riadok ${kde?.riadok}) sa nepodarilo prevziať – predaj za MJ ` +
        `30,800000000000004 má viac ako 4${NB}desatinné miesta. Upravte ho v Exceli a zákazku založte znova.`,
    )
    expect(chybaUlozenia(sPolozkou({ mnozstvo: '1.2345' }))).toMatch(/– množstvo 1,2345 má viac ako 3\sdesatinné miesta\. Upravte ho v Exceli/)
    expect(chybaUlozenia(sPolozkou({ cennikovaCena: '1.23456' }))).toMatch(/– cenníková cena 1,23456 má viac ako 4\sdesatinné miesta\. Upravte ju v Exceli/)
    expect(chybaUlozenia(sPolozkou({ rabat: '0.12345678901' }))).toMatch(/– rabat 0,12345678901 má viac ako 10\sdesatinných miest\./)
    // položka bez názvu a bez pôvodu v zošite
    const bez = sPolozkou({ predmet: '', nakupMj: '1.00001' })
    expect(chybaUlozenia({ ...bez, zdroj: {} })).toBe(
      `Položku „bez názvu“ sa nepodarilo prevziať – nákup za MJ 1,00001 má viac ako 4${NB}desatinné miesta. Upravte ho v Exceli a zákazku založte znova.`,
    )
  })
})
