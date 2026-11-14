import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { NB } from '@/lib/kalkulacia/format'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { MODULY, SKUPINY } from '@/lib/moduly'
import { citajSubor } from '@/lib/testy/data'
import { dlazdiceSkupiny, kodyDlazdic, pohladVyberu, popisDlazdice, potvrdenieVypnutia, textVybranych, vetaIbaNaCitanie, type ModulVyberu, type PohladVyberu } from './vyber'

const s = (t: string) => t.replaceAll('_', NB)

let rozpocet: Rozpocet
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

/** Moduly kroku 1 z rozpočtu (zapnutie z rozpočtu, počet položiek z enginu). */
function moduly(r: Rozpocet): ModulVyberu[] {
  const v = vypocitajZakazku(r)
  return r.moduly.map((m) => ({ kod: m.kod, zapnuty: m.zapnuty, pocetPoloziek: v.moduly[m.kod]?.pocetPoloziek ?? 0 }))
}

/** Prázdna zákazka: 18 modulov bez položiek, zapnuté podľa `zapnute`. */
function prazdne(zapnute: readonly string[]): ModulVyberu[] {
  return MODULY.map((m) => ({ kod: m.kod, zapnuty: zapnute.includes(m.kod), pocetPoloziek: 0 }))
}

const cisla = (p: PohladVyberu) => p.skupiny.flatMap((g) => g.dlazdice.map((d) => d.cislo))

describe('pohľad kroku 1 – výber konfigurátorov (Koncept 3 §4.2)', () => {
  it('štyri tiché skupiny v poradí dizajnu, Réžia bez „a súhrn“; ilustrácia, názov a počet položiek, bez peňazí', () => {
    const p = pohladVyberu({ moduly: moduly(rozpocet) })
    expect(p.skupiny.map((g) => g.nazov)).toEqual(['Stavebné práce a inštalácie', 'Povrchy, okná a dvere', 'Interiér a vybavenie', 'Réžia'])
    expect(cisla(p)).toEqual([1, 2, 3, 4, 17, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14, 15, 16, 18])
    expect(p.skupiny[0]?.dlazdice[0]).toEqual({
      cislo: 1,
      kod: 'stavba-praca',
      nazov: 'Stavba – práca',
      ikona: '/assets/ikony/ikona-01.webp',
      vybrana: true,
      pocet: 51,
      popis: s('51_položiek'),
      skryta: false,
    })
    expect(JSON.stringify(p)).not.toMatch(/[€%]/)
    expect(p.vybranych).toBe(18)
    expect(p.stav).toBe(s('Vybrané: 18_konfigurátorov'))
  })

  it('vybraná = zapnutý v zákazke; počet so skloňovaním (aj položky mimo súčtu), prázdny konfigurátor bez počtu', () => {
    const r = { ...rozpocet, moduly: rozpocet.moduly.map((m) => (m.kod === 'dvere' ? { ...m, zapnuty: false } : m.kod === 'okna' ? { ...m, polozky: [] } : m)) }
    const p = pohladVyberu({ moduly: moduly(r) })
    const d = (kod: string) => p.skupiny.flatMap((g) => g.dlazdice).find((x) => x.kod === kod)
    expect(d('dvere')).toMatchObject({ vybrana: false, popis: expect.stringMatching(/položiek$/) })
    expect(d('okna')).toMatchObject({ vybrana: true, pocet: 0, popis: null })
    // Batérie a sanita: 37 položiek, z nich 6 mimo súčtu – krok 1 ráta všetky (ostanú v zákazke)
    expect(d('baterie-sanita-obklad-dlazba-radiatory')?.popis).toBe(s('37_položiek'))
    expect(p.vybranych).toBe(17)
  })

  it('stav v lište: skloňovanie a výzva pri nule', () => {
    expect(textVybranych(0)).toBe('Vyberte aspoň jeden konfigurátor')
    expect(textVybranych(1)).toBe(s('Vybrané: 1_konfigurátor'))
    expect(textVybranych(2)).toBe(s('Vybrané: 2_konfigurátory'))
    expect(textVybranych(4)).toBe(s('Vybrané: 4_konfigurátory'))
    expect(textVybranych(5)).toBe(s('Vybrané: 5_konfigurátorov'))
    expect(pohladVyberu({ moduly: prazdne([]) }).stav).toBe('Vyberte aspoň jeden konfigurátor')
    expect(pohladVyberu({ moduly: prazdne(['podlaha', 'dvere']) }).stav).toBe(s('Vybrané: 2_konfigurátory'))
  })

  it('popis dlaždice a potvrdenie vypnutia (akuzatív: 1 položku, 3 položky, 5 položiek)', () => {
    expect([popisDlazdice(0), popisDlazdice(1), popisDlazdice(3), popisDlazdice(12)]).toEqual([null, s('1_položka'), s('3_položky'), s('12_položiek')])
    expect(potvrdenieVypnutia('Podlaha', 1)).toEqual({
      nadpis: 'Vypnúť konfigurátor Podlaha?',
      popis: s('Konfigurátor má 1_položku. Ostanú v zákazke, len nepôjdu do ponuky.'),
    })
    expect(potvrdenieVypnutia('Okná', 3).popis).toBe(s('Konfigurátor má 3_položky. Ostanú v zákazke, len nepôjdu do ponuky.'))
    expect(potvrdenieVypnutia('Dvere', 5).popis).toBe(s('Konfigurátor má 5_položiek. Ostanú v zákazke, len nepôjdu do ponuky.'))
  })

  it('veta pri verzii alebo role iba na čítanie', () => {
    expect(vetaIbaNaCitanie('uprava')).toBeNull()
    expect(vetaIbaNaCitanie('zamknute')).toMatch(/^Táto verzia je odoslaná klientovi/)
    expect(vetaIbaNaCitanie('stara')).toMatch(/staršiu verziu/)
    expect(vetaIbaNaCitanie('iba-citanie')).toBe('Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
  })
})

describe('poradie a skrytie dlaždíc zo Správy → Konfigurátory', () => {
  const predvolene = () => MODULY.map((m) => ({ kod: m.kod, poradie: m.cislo, skryty: false }))

  it('predvolené poradie (poradie = číslo) = poradie dizajnu; poradie platí v rámci skupiny', () => {
    expect(cisla(pohladVyberu({ moduly: prazdne([]), zobrazenie: predvolene() }))).toEqual(SKUPINY.flatMap((g) => g.moduly))
    // Klimatizácie (17) pred Elektroinštaláciu (4), Dvere (11) na začiatok globálne – ostanú v Povrchoch
    const z = predvolene().map((x) => (x.kod === 'klimatizacie' ? { ...x, poradie: 4 } : x.kod === 'elektroinstalacia' ? { ...x, poradie: 17 } : x.kod === 'dvere' ? { ...x, poradie: 0 } : x))
    const p = pohladVyberu({ moduly: prazdne([]), zobrazenie: z })
    expect(p.skupiny.map((g) => g.dlazdice.map((d) => d.cislo))).toEqual([
      [1, 2, 3, 17, 4],
      [11, 5, 6, 7, 8, 9],
      [10, 12, 13, 14, 15, 16],
      [18],
    ])
  })

  it('skrytý konfigurátor zmizne, iba ak nemá položky a nie je zapnutý; vždy ukázané kódy ostanú', () => {
    const z = predvolene().map((x) => (['mobiliar', 'svietidla', 'calunenie', 'okna'].includes(x.kod) ? { ...x, skryty: true } : x))
    const m = prazdne(['calunenie']).map((x) => (x.kod === 'svietidla' ? { ...x, pocetPoloziek: 2 } : x))
    const p = pohladVyberu({ moduly: m, zobrazenie: z })
    expect(cisla(p)).not.toContain(16)
    expect(cisla(p)).not.toContain(7)
    const interier = p.skupiny.find((g) => g.kluc === 'interier')?.dlazdice
    expect(interier?.map((d) => [d.cislo, d.skryta])).toEqual([
      [10, true],
      [12, false],
      [13, false],
      [14, false],
      [15, true],
    ])
    // dlaždica viditeľná pri otvorení ostane aj po zrušení výberu
    const pri = kodyDlazdic(p)
    const po = pohladVyberu({ moduly: prazdne([]), zobrazenie: z, vzdyUkazat: pri })
    expect(cisla(po)).toContain(15)
    expect(cisla(po)).not.toContain(16)
    expect(p.vybranych).toBe(1)
  })

  it('skupina bez jedinej dlaždice sa vynechá', () => {
    const z = predvolene().map((x) => (x.kod === 'rezijne-naklady' ? { ...x, skryty: true } : x))
    expect(pohladVyberu({ moduly: prazdne([]), zobrazenie: z }).skupiny.map((g) => g.kluc)).toEqual(['stavba', 'povrchy', 'interier'])
  })

  it('dlazdiceSkupiny: zhoda poradia → poradie dizajnu; neznámy kód v nastaveniach nevadí; neznáme číslo je chyba', () => {
    const r = dlazdiceSkupiny([10, 12, 13], [{ kod: 'vstavany-nabytok', poradie: 10, skryty: false }, { kod: 'neexistuje', poradie: 1, skryty: true }], () => false)
    expect(r.map((x) => x.modul.cislo)).toEqual([10, 13, 12])
    expect(dlazdiceSkupiny([10], undefined, () => false).map((x) => x.skryta)).toEqual([false])
    expect(() => dlazdiceSkupiny([99], undefined, () => false)).toThrow('Katalóg nemá modul 99.')
  })
})
