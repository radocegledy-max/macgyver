/**
 * Rýchle štarty a odporúčania konfigurátora 04 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.3, §4.2, §7.5): výskyt podľa
 * zvyčajných počtov, podmienený výskyt štartu (`ak` – po ostatných výskytoch, aj nad voľbami zákazky), štart bez
 * miestnosti (Kuchyňa bez kuchyne), prázdne stĺpce mriežky štart nahradí a odporúčanie s „pridá aj“.
 */
import { describe, expect, it } from 'vitest'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia04, konfig04, miestnostiSablony04, prazdnyKonfig04, vec04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import type { Miestnost } from '../typy'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import type { Dlazdica, KonfigModulu, RychlyStart } from './typy'
import { konfigZRychlehoStartu, najdiDlazdicu, pridajZoStartu, rozmiestnenieStartu, startZOdporucania } from './volby'

const def = definicia04()
const M = miestnostiSablony04()
const start = (id: string) => def.rychleStarty.find((s) => s.id === id) as RychlyStart
const pridaj = (s: RychlyStart, k: KonfigModulu = prazdnyKonfig04(), m: Miestnost[] = M) => pridajZoStartu(def, s, k, m, V, idVyskytov('s'))
const rozm = (k: KonfigModulu, id: string) => k.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)

describe('výskyt štartu podľa zvyčajných počtov', () => {
  it('všetky miestnosti zákazky alebo výber; miestnosti s 0 sa vynechajú; nič = výskyt sa nevloží', () => {
    const zasuvky = najdiDlazdicu(def, 'zasuvky') as Dlazdica
    const predvolene = { miestnosti: {}, inde: '1' }
    expect(rozmiestnenieStartu(zasuvky, { miestnosti: null, mnozstvo: { druh: 'zvycajne' } }, M, predvolene)).toEqual({ miestnosti: { m1: '6', m2: '7', m3: '4', m4: '4', m5: '2', m7: '2' }, inde: '0' })
    expect(rozmiestnenieStartu(zasuvky, { miestnosti: { druh: 'soZnackou', znacky: ['kuchyna'] }, mnozstvo: { druh: 'zvycajne' } }, M, predvolene)).toEqual({ miestnosti: { m2: '7' }, inde: '0' })
    expect(rozmiestnenieStartu(zasuvky, { miestnosti: { druh: 'soZnackou', znacky: ['wc'] }, mnozstvo: { druh: 'zvycajne' } }, M, predvolene)).toBeNull()
    expect(rozmiestnenieStartu({ navrhMnozstva: null }, { miestnosti: null, mnozstvo: { druh: 'zvycajne' } }, M, predvolene)).toBeNull()
  })

  it('Kompletná: veci po miestnostiach podľa zvyčajných počtov, skrinka iba pri internete', () => {
    const p = pridaj(start('kompletna'))
    expect(rozm(p.konfig, 'internet')).toEqual([{ miestnosti: { m1: '1', m3: '1', m4: '1' }, inde: '0' }])
    expect(p.pridane.map((x) => x.dlazdica)).toEqual(['zasuvky', 'vypinace', 'svetla', 'internet', 'rozvadzac', 'drazkovanie', 'pokladka', 'demontaz', 'pomocny', 'sut', 'skrinka'])
    // byt bez izieb (iba kuchyňa a kúpeľňa) – internet nevyjde, skrinka sa nepridá
    const bezIzieb = M.filter((m) => m.kod === 'm2' || m.kod === 'm5').map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'izba') }))
    const b = pridaj(start('kompletna'), prazdnyKonfig04(), bezIzieb)
    expect(b.konfig.dlazdice.internet).toBeUndefined()
    expect(b.konfig.dlazdice.skrinka).toBeUndefined()
    expect(b.preskocene).toEqual([expect.objectContaining({ dovod: 'bezMiesta', miesto: 'vhodna' })])
  })

  it('Kuchyňa: v kuchyni zvyčajné počty, doska do kuchyne, prívod iba pri doske; bez kuchyne nepridá nič (stíšená karta – `bezMiesta`)', () => {
    const p = pridaj(start('kuchyna'))
    expect([rozm(p.konfig, 'zasuvky'), rozm(p.konfig, 'doska')]).toEqual([[{ miestnosti: { m2: '7' }, inde: '0' }], [{ miestnosti: { m2: '1' }, inde: '0' }]])
    expect(p.konfig.dlazdice.privod?.zapnuta).toBe(true)
    const bez = pridaj(start('kuchyna'), prazdnyKonfig04(), M.filter((m) => !m.znacky.includes('kuchyna')))
    expect(bez.pridane).toEqual([])
    expect(bez.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([
      ['zasuvky', 'bezMiesta'],
      ['vypinace', 'bezMiesta'],
      ['svetla', 'bezMiesta'],
      ['doska', 'bezMiesta'],
    ])
    expect(start('kuchyna').bezMiesta).toBe('Zákazka nemá kuchyňu.')
    // doska už v zákazke je (zapnutá) – prívod sa pridá aj tak (podmienka nad voľbami zákazky so štartom)
    const sDoskou = konfig04({ doska: [vec04('d', { m2: 1 })] })
    const p2 = pridaj(start('kuchyna'), sDoskou, M.filter((m) => !m.znacky.includes('kuchyna')))
    expect(p2.pridane.map((x) => x.dlazdica)).toEqual(['privod'])
    // konfigZRychlehoStartu (nahradenie) vyhodnotí podmienku nad voľbami zákazky so štartom tiež
    expect(konfigZRychlehoStartu(def, start('kuchyna'), sDoskou, [], V, idVyskytov('n')).dlazdice.privod?.zapnuta).toBe(true)
  })

  it('štart nahradí prázdne stĺpce mriežky (nič nie je pridané); vec s kusmi preskočí ako zapnutú', () => {
    const prazdne = konfig04({ zasuvky: [vec04('p', {})], vypinace: [vec04('q', {})] })
    const p = pridaj(start('vymena'), prazdne)
    expect(p.preskocene).toEqual([])
    expect(p.konfig.dlazdice.zasuvky?.vyskyty.map((v) => [v.parametre.co, Object.keys(v.rozmiestnenie!.miestnosti).length])).toEqual([['vymena', 6]])
    const s = pridaj(start('vymena'), konfig04({ zasuvky: [vec04('p', { m1: 1 })] }))
    expect(s.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['zasuvky', 'zapnuta']])
    expect(s.konfig.dlazdice.zasuvky?.vyskyty.map((v) => v.id)).toEqual(['p'])
  })
})

describe('odporúčanie ako štart („Pridať oboje“)', () => {
  it('výskyt odporúčania (alebo predvolený výskyt dlaždice) a výskyty „pridá aj“ – jedno pridanie', () => {
    const drazky = def.kroky[3]!.odporucania[0]!
    const s = startZOdporucania(drazky)
    expect(s.vyskyty.map((v) => v.dlazdica)).toEqual(['drazkovanie', 'pokladka'])
    expect(pridaj(s).pridane.map((x) => x.dlazdica)).toEqual(['drazkovanie', 'pokladka'])
    const sVyskytom = startZOdporucania({ dlazdica: 'rozvadzac', vyskyt: { dlazdica: 'rozvadzac', miestnosti: null, parametre: {}, mnozstvo: null } })
    expect(sVyskytom).toEqual({ id: 'odporucanie-rozvadzac', nazov: '', ikona: '', vyskyty: [{ dlazdica: 'rozvadzac', miestnosti: null, parametre: {}, mnozstvo: null }] })
    // pokládka už je – pridá sa iba drážkovanie
    expect(pridaj(s, konfig04({ pokladka: [vypinac04('p')] })).pridane.map((x) => x.dlazdica)).toEqual(['drazkovanie'])
  })
})
