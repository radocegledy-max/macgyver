/**
 * Akcie kola k17 (docs/KOLO-K17.md U1, U4, U5, U7, U10, U11) nad malou testovacou definíciou `lib/testy/jadro-k17.ts`.
 */
import { describe, expect, it } from 'vitest'
import { pridajZoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, RychlyStart } from '@/lib/kalkulacia/konfigurator/typy'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definiciaK17, konfigK17, vecK17 } from '@/lib/testy/jadro-k17'
import type { KontextAkcie } from './akcie'
import { nastavKusyVMiestnosti, odoberRiadok, odoberVyskyt, pridajKartu, pridajKus, uberKus } from './akcie'

const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica

describe('U5 – hlavná súčasť pri veci', () => {
  it('✕ riadku hlavnej súčasti veci odoberie vec (posledný výskyt dlaždicu vypne); ✕ inej súčasti ju iba vypne', () => {
    const d = definiciaK17()
    const k = konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 }), vecK17('u2', { m6: 1 })] })
    const jeden = odoberRiadok(k, 'u1:umyvadlo', undefined, d)
    expect(jeden.konfig.dlazdice.umyvadlo?.vyskyty.map((v) => v.id)).toEqual(['u2'])
    expect(jeden).toMatchObject({ dlazdica: 'umyvadlo', sucast: 'umyvadlo' })
    const posledny = odoberRiadok(jeden.konfig, 'u2:umyvadlo', undefined, d)
    expect(posledny.konfig.dlazdice.umyvadlo).toMatchObject({ zapnuta: false, vyskyty: [{ id: 'u2' }] })
    const bateria = odoberRiadok(k, 'u1:bateria', undefined, d)
    expect(bateria.konfig.dlazdice.umyvadlo?.vyskyty[0]?.sucasti).toEqual({ bateria: { zapnuta: false } })
    expect(bateria.konfig.dlazdice.umyvadlo?.vyskyty).toHaveLength(2)
  })
})

const kontext = (zmena: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: definiciaK17(), miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('n'), ...zmena })

describe('U10 – karty veci', () => {
  it('karta bez miesta prvého kusu je pridaná bez kusu; „−“ na 0 a počet 0 ju nechajú, ✕ ju odoberie', () => {
    const k = kontext()
    const r = pridajKartu(k, konfigK17(), 'svietidlo', 'plafon')
    expect(r).toMatchObject({ vyskyt: 'n01', novy: true })
    expect(r.konfig.dlazdice.svietidlo?.vyskyty[0]).toMatchObject({ parametre: { typ: 'plafon' }, rozmiestnenie: { miestnosti: {}, inde: '0' } })
    const s = pridajKus(k, r.konfig, 'svietidlo', 'n01', 'm1')
    const bez = uberKus(k, s, 'svietidlo', 'n01', 'm1')
    expect(bez.odobrate).toBeNull()
    expect(bez.konfig.dlazdice.svietidlo).toMatchObject({ zapnuta: true, vyskyty: [{ id: 'n01', rozmiestnenie: { miestnosti: {}, inde: '0' } }] })
    const nula = nastavKusyVMiestnosti(k, s, 'svietidlo', 'n01', 'm1', 0)
    expect(nula).toMatchObject({ vyskyt: 'n01', odobrate: null })
    expect(nula.konfig.dlazdice.svietidlo?.vyskyty).toHaveLength(1)
    expect(odoberVyskyt(nula.konfig, 'svietidlo', 'n01').dlazdice.svietidlo?.zapnuta).toBe(false)
  })

  it('karta veci s miestom prvého kusu dá prvý kus ako vec (03); vec bez kariet pri poslednom „−“ vypne dlaždicu ako doteraz', () => {
    const d = definiciaK17()
    ;(dl(d, 'svietidlo').mnozstvo as { predvolene: unknown[] }).predvolene = [{ znacka: 'kupelna' }]
    const k = kontext({ definicia: d })
    expect(pridajKartu(k, konfigK17(), 'svietidlo', 'nastenne').konfig.dlazdice.svietidlo?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m5: '1' }, inde: '0' })
    const vec = uberKus(k, konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 })] }), 'umyvadlo', 'u1', 'm5')
    expect(vec.odobrate).toBe('dlazdica')
  })

  it('štart do kariet veci: tá istá voľba sa zlúči (iba miestnosti bez kusu), nová voľba = nový výskyt, výskyt bez kusu nič', () => {
    const k = kontext()
    const start: RychlyStart = {
      id: 's',
      nazov: 'S',
      ikona: 'i',
      vyskyty: [
        { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra'] }, parametre: { typ: 'plafon' }, mnozstvo: null },
        { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, parametre: { typ: 'plafon' }, mnozstvo: { druh: 'pevne', hodnota: '2' } },
        { dlazdica: 'svietidlo', miestnosti: { druh: 'prvaSoZnackou', znacka: 'nikde' }, parametre: { typ: 'zavesne' }, mnozstvo: null },
      ],
    }
    const prvy = pridajZoStartu(k.definicia, start, konfigK17(), k.miestnosti, k.vypocet, k.noveId)
    expect(prvy.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1', m5: '2', m6: '2' }, inde: '0' }],
    ])
    // druhý štart do pridanej karty: plafón iba do Chodby (ostatné už majú kus), nástenné nový výskyt
    const druhy: RychlyStart = {
      ...start,
      vyskyty: [
        { dlazdica: 'svietidlo', miestnosti: { druh: 'vsetky' }, parametre: { typ: 'plafon' }, mnozstvo: { druh: 'pevne', hodnota: '3' } },
        { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, parametre: { typ: 'nastenne' }, mnozstvo: null },
      ],
    }
    const po = pridajZoStartu(k.definicia, druhy, prvy.konfig, k.miestnosti, k.vypocet, k.noveId)
    expect(po.konfig.dlazdice.svietidlo?.vyskyty.map((v) => [v.parametre.typ, v.rozmiestnenie])).toEqual([
      ['plafon', { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1', m5: '2', m6: '2', m7: '3' }, inde: '0' }],
      ['nastenne', { miestnosti: { m5: '1' }, inde: '0' }],
    ])
    expect(pridajZoStartu(k.definicia, druhy, po.konfig, k.miestnosti, k.vypocet, k.noveId).konfig).toBe(po.konfig)
  })
})
