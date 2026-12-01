import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu, Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia05, ine01, miestnosti05, prazdnyKonfig05, PRIRAZKA_05, snimka05 } from '@/lib/testy/podlaha'
import { MAX_MIEN_PASU, pasPrepojenia, VETA_NAVRHU_PRI_POVODNYCH, type ZakladPohladu } from './pohlad'

/**
 * Kolo k24, fáza C – šev 8: pás prepojenia 05 Podlaha (k16) pri 390 vymenúval všetky miestnosti a prvá karta bola pod
 * spodnou lištou. Pod 768 px veta s počtom miestností, keď ich je viac ako 3 (`kratko`); celá veta sa nemení.
 */

const DEF = definicia05()
const M = miestnosti05()
const krok = DEF.kroky.find((k) => k.id === 'podlaha') as Krok
const n = (s: string) => s.replace(/[  ]/g, ' ')
const z = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({ definicia: DEF, konfig, miestnosti: M, vypocet: { ...V }, prirazka: PRIRAZKA_05, cenyDefinicie: snimka05(), ine: ine01(), ...x })

describe('pás prepojenia – krátka veta na telefón (k24 fáza C)', () => {
  it('viac ako 3 miestnosti: počet namiesto mien, celá veta bez zmeny; 3 a menej: bez krátkej', () => {
    expect(MAX_MIEN_PASU).toBe(3)
    const p = pasPrepojenia(z(prazdnyKonfig05()), krok)
    expect(n(p?.veta ?? '')).toBe('V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba a Chodba (53,24 m²).')
    expect(n(p?.kratko ?? '')).toBe('V Stavbe – práca sa kladie plávajúca podlaha v 4 miestnostiach (53,24 m²).')
    const dve = ine01([{ id: 'a', parametre: { typ: 'lam' }, miestnosti: ['m1', 'm2'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }])
    expect(pasPrepojenia(z(prazdnyKonfig05(), { ine: dve }), krok)?.kratko).toBeNull()
  })

  it('modul s pôvodnými položkami: dovetok aj v krátkej vete', () => {
    const p = pasPrepojenia(z(prazdnyKonfig05(), { povodne: { pocet: 3, suma: '10' } as unknown as ZakladPohladu['povodne'] }), krok)
    expect(p?.kratko?.endsWith(VETA_NAVRHU_PRI_POVODNYCH)).toBe(true)
    expect(p?.veta.endsWith(VETA_NAVRHU_PRI_POVODNYCH)).toBe(true)
  })
})
