/**
 * Práce z príkazu AI pri mriežke 04 Elektroinštalácia (kolo k15 B3, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1):
 * pri veci v mriežke je počet **cieľový** („v kuchyni 8 zásuviek“ pri 7 dá 8, nie 15), `zvycajne` = zvyčajné počty
 * v miestnostiach, kde vec ešte nie je, miestnosti treba zadať (nič sa nehádá), iná voľba = nový stĺpec, nič sa nezmení
 * = veta pre model; karta návrhu „Zásuvky – Kuchyňa 7 → 8“. Vec mimo mriežky (Spotrebiče 04, 03) pridáva ako k14.
 */
import { describe, expect, it } from 'vitest'

import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { DEFINICIA_04_ID, definicia04, konfig04, miestnostiSablony04, prazdnyKonfig04, rozpocet04, snimka04, vec04 } from '@/lib/testy/elektroinstalacia'
import type { KontextAkcie } from './akcie'
import { chybaStrazcu } from './overenie'
import { ChybaPrace, popisVyskytu, praceNavrhu, pridajPrace } from './prace'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia04()
const M = miestnostiSablony04()
const k = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ...x })
const rozm = (c: KonfigModulu, id: string) => c.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)
const bezMedzier = (s: string) => s.replace(/[  ]/g, ' ')

/** Zvyčajné počty zásuviek nad šablónou (obývačka 6, kuchyňa 7, izby 4, kúpeľňa 2, WC 0, chodba 2). */
const ZASUVKY = { m1: 6, m2: 7, m3: 4, m4: 4, m5: 2, m7: 2 }

describe('pridajPrace – vec v mriežke: cieľový počet', () => {
  it('„v kuchyni 8 zásuviek, v izbách po 4“: kuchyňa 7 → 8 (nie 15), izby nastavené; jedna zmena volieb', () => {
    const c = konfig04({ zasuvky: [vec04('z', ZASUVKY)] })
    const r = pridajPrace(k(), c, [
      { dlazdica: 'zasuvky', miestnosti: ['m2'], kusy: '8' },
      { dlazdica: 'zasuvky', miestnosti: ['Spálňa', 'Detská izba'], kusy: '4' },
    ])
    expect(rozm(r.konfig, 'zasuvky')).toEqual([{ miestnosti: { ...Object.fromEntries(Object.entries(ZASUVKY).map(([kod, n]) => [kod, String(n)])), m2: '8' }, inde: '0' }])
    expect(r.pridane).toEqual([{ dlazdica: 'zasuvky', vyskyt: 'z', nazov: 'Zásuvky', krok: 'Miestnosti', ciel: [{ kod: 'm2', pred: '7', po: '8' }], novy: false }])
    // izby už majú 4 – nič sa nemení, model to dostane vetou (nie chybou – ostatné práce návrhu platia)
    expect(r.vynechane).toEqual(['„Zásuvky“: v zadaných miestnostiach už je presne toľko kusov – nič sa nemení.'])
  })

  it('menej aj 0: cieľ znižuje; vec ešte nie je → nový stĺpec s počtami (voľby z návrhu)', () => {
    const c = konfig04({ zasuvky: [vec04('z', ZASUVKY)] })
    const r = pridajPrace(k(), c, [{ dlazdica: 'zasuvky', miestnosti: ['m1', 'm5'], kusy: '0' }])
    expect(rozm(r.konfig, 'zasuvky')?.[0]?.miestnosti).toEqual({ m2: '7', m3: '4', m4: '4', m7: '2' })
    expect(r.pridane[0]?.ciel).toEqual([
      { kod: 'm1', pred: '6', po: '0' },
      { kod: 'm5', pred: '2', po: '0' },
    ])
    const n = pridajPrace(k(), prazdnyKonfig04(), [{ dlazdica: 'svetla', miestnosti: ['m2'], kusy: '3', volby: { svietidlo: 'zaves' } }])
    expect(n.konfig.dlazdice.svetla?.vyskyty).toEqual([expect.objectContaining({ parametre: expect.objectContaining({ svietidlo: 'zaves' }), rozmiestnenie: { miestnosti: { m2: '3' }, inde: '0' } })])
    expect(n.pridane[0]).toMatchObject({ dlazdica: 'svetla', novy: true, ciel: [{ kod: 'm2', pred: '0', po: '3' }] })
  })

  it('iná voľba pri zapnutej veci = nový stĺpec (opakovanie); prvý stĺpec ostane', () => {
    const c = konfig04({ zasuvky: [vec04('z', ZASUVKY)] })
    const r = pridajPrace(k(), c, [{ dlazdica: 'zasuvky', miestnosti: ['m5'], kusy: '3', volby: { stena: 'sdk' } }])
    expect(rozm(r.konfig, 'zasuvky')).toEqual([expect.objectContaining({ miestnosti: expect.objectContaining({ m5: '2' }) }), { miestnosti: { m5: '3' }, inde: '0' }])
    expect(r.konfig.dlazdice.zasuvky?.vyskyty[1]?.parametre).toMatchObject({ stena: 'sdk' })
    expect(r.pridane[0]).toMatchObject({ novy: true, ciel: [{ kod: 'm5', pred: '0', po: '3' }] })
  })

  it('["zvycajne"] = zvyčajné počty do miestností, kde vec ešte nie je (ručné počty ostanú)', () => {
    const r = pridajPrace(k(), prazdnyKonfig04(), [{ dlazdica: 'zasuvky', miestnosti: 'zvycajne' }, { dlazdica: 'internet', miestnosti: 'zvycajne' }])
    expect(rozm(r.konfig, 'zasuvky')).toEqual([{ miestnosti: { m1: '6', m2: '7', m3: '4', m4: '4', m5: '2', m7: '2' }, inde: '0' }])
    expect(rozm(r.konfig, 'internet')).toEqual([{ miestnosti: { m1: '1', m3: '1', m4: '1' }, inde: '0' }])
    const rucne = pridajPrace(k(), konfig04({ zasuvky: [vec04('z', { m2: 9 })] }), [{ dlazdica: 'zasuvky', miestnosti: 'zvycajne' }])
    expect(rozm(rucne.konfig, 'zasuvky')?.[0]?.miestnosti).toEqual({ m1: '6', m2: '9', m3: '4', m4: '4', m5: '2', m7: '2' })
    // všetko už má – veta, žiadna chyba
    const plna = pridajPrace(k(), r.konfig, [{ dlazdica: 'zasuvky', miestnosti: 'zvycajne' }])
    expect(plna.konfig).toBe(r.konfig)
    expect(plna.vynechane).toEqual(['„Zásuvky“: miestnosti, kde zvyčajne býva, už kusy majú – zvyčajné počty nič nepridajú.'])
  })

  it('nič sa nehádá: bez miestností, bez kusov, kusy pri zvyčajných, zvyčajné pri veci bez nich, zlý počet', () => {
    const chyba = (prace: Parameters<typeof pridajPrace>[2], c: KonfigModulu = prazdnyKonfig04()) => {
      try {
        pridajPrace(k(), c, prace)
      } catch (e) {
        return e instanceof ChybaPrace ? e.message : String(e)
      }
      return null
    }
    expect(chyba([{ dlazdica: 'zasuvky', kusy: '4' }])).toMatch(/je v mriežke miestností a nemá predvolené miesto – zadaj miestnosti/)
    expect(chyba([{ dlazdica: 'zasuvky', miestnosti: ['m2'] }])).toMatch(/zadaj kusy – cieľový počet/)
    expect(chyba([{ dlazdica: 'zasuvky', miestnosti: 'zvycajne', kusy: '2' }])).toMatch(/kusy „Zásuvky“ nezadávajú/)
    expect(chyba([{ dlazdica: 'doska', miestnosti: 'zvycajne' }])).toMatch(/„Indukčná varná doska \(400 V\)“ nemá zvyčajné počty/)
    expect(chyba([{ dlazdica: 'zasuvky', miestnosti: ['m2'], kusy: '2.5' }])).toMatch(/celé číslo 0 – 9999/)
    expect(chyba([{ dlazdica: 'zasuvky', miestnosti: ['Pracovňa'], kusy: '2' }])).toMatch(/Miestnosť „Pracovňa“ v zákazke nie je/)
  })

  it('vec mimo mriežky (Spotrebiče 04) pridáva ako k14: zapnutá doska dostane kus navyše', () => {
    const c = konfig04({ doska: [vec04('d', { m2: 1 })] })
    const r = pridajPrace(k(), c, [{ dlazdica: 'doska', miestnosti: ['m2'] }])
    expect(rozm(r.konfig, 'doska')).toEqual([{ miestnosti: { m2: '2' }, inde: '0' }])
    expect(r.pridane[0]).toMatchObject({ kusy: [{ kod: 'm2', kusy: '1' }], novy: false })
  })
})

describe('karta návrhu a text výskytu pri mriežke', () => {
  const ops = (pred: KonfigModulu, po: KonfigModulu): { r: ReturnType<typeof rozpocet04>; operacie: Operacia[] } => {
    const r0 = rozpocet04(null)
    const z = aplikujDavku(r0, operacieKonfiguratora(r0, { [DEFINICIA_04_ID]: DEF }, { modul: 'elektroinstalacia', konfig: pred }, idVyskytov('p'), { ceny: snimka04() }))
    if (!z.ok) throw new Error(z.chyba.sprava)
    return { r: z.rozpocet, operacie: operacieKonfiguratora(z.rozpocet, { [DEFINICIA_04_ID]: DEF }, { modul: 'elektroinstalacia', konfig: po }, idVyskytov('q'), { ceny: snimka04() }) }
  }

  it('zmenený stĺpec „Zásuvky – Kuchyňa 7 → 8“, nový s počtom v každej miestnosti; dávka prejde strážcom', () => {
    const pred = konfig04({ zasuvky: [vec04('z', ZASUVKY)] })
    const po = pridajPrace(k(), pred, [
      { dlazdica: 'zasuvky', miestnosti: ['m2'], kusy: '8' },
      { dlazdica: 'internet', miestnosti: ['m1', 'm3'], kusy: '1', volby: { stena: 'sdk' } },
    ]).konfig
    const { r, operacie } = ops(pred, po)
    const a = aplikujDavku(r, operacie)
    expect(a.ok).toBe(true)
    if (a.ok) expect(chybaStrazcu(r, a.rozpocet, { [DEFINICIA_04_ID]: DEF }, { elektroinstalacia: DEFINICIA_04_ID })).toBeNull()
    expect(praceNavrhu(r, { [DEFINICIA_04_ID]: DEF }, operacie).prace.map(bezMedzier)).toEqual(['Zásuvky – Kuchyňa 7 → 8', 'Internet – Obývačka 1×, Spálňa 1× · 2 ks · sadrokartón'])
  })

  it('text pre AI (podrobne): každá miestnosť s počtom, bez skrátenia', () => {
    const c = konfig04({ zasuvky: [vec04('z', ZASUVKY, 1)] })
    const v = c.dlazdice.zasuvky?.vyskyty[0]
    expect(v && bezMedzier(popisVyskytu(DEF, c, 'zasuvky', v, M, { podrobne: true }))).toBe('Zásuvky – Obývačka 6×, Kuchyňa 7×, Spálňa 4×, Detská izba 4×, Kúpeľňa 2×, Chodba 2×, Inde 1× · 26 ks')
    expect(v && bezMedzier(popisVyskytu(DEF, c, 'zasuvky', v, M))).toBe('Zásuvky – Obývačka 6×, Kuchyňa 7× a 4 ďalšie, Inde · 26 ks')
  })
})
