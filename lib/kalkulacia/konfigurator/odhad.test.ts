import { describe, expect, it } from 'vitest'
import { prazdnyKonfig, vstup01 } from '@/lib/testy/konfigurator'
import { sucetRiadkov } from '../modul'
import { modulZGenerovania, odhadVolieb } from './odhad'

const vyskyt = (id: string, miestnosti: string[] = []) => ({ id, parametre: {}, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })

describe('odhad volieb', () => {
  it('sumy dlaždíc, výskytov a krokov počíta engine pri prirážke modulu', () => {
    const k = prazdnyKonfig({
      dlazdice: {
        dlazba: { zapnuta: true, vyskyty: [vyskyt('d', ['m5', 'm6'])] },
        kontajner: { zapnuta: true, vyskyty: [vyskyt('k')] },
        intDvere: { zapnuta: true, vyskyty: [vyskyt('i')] },
      },
    })
    const o = odhadVolieb({ ...vstup01(k), prirazka: '0.2' })
    expect(o.predaj.zaokruhlene).toBe('450.55')
    expect(o.naklad.zaokruhlene).toBe('375.46')
    expect(o.pocetRiadkov).toBe(5)
    expect(o.bezCeny).toBe(2)
    expect(o.dlazdice.dlazba?.zaokruhlene).toBe('258.55')
    expect(o.vyskyty.k?.zaokruhlene).toBe('192.00')
    expect(o.kroky).toEqual({
      dvere: { presne: '0', zaokruhlene: '0.00' },
      podlahy: { presne: '258.552', zaokruhlene: '258.55' },
      zaver: { presne: '192', zaokruhlene: '192.00' },
    })
    expect(modulZGenerovania(o.generovanie, '0.3', 'x')).toMatchObject({ kod: 'x', prirazka: '0.3', konfig: null })
    expect(sucetRiadkov(['d:hl', 'nie-je', 'i:hl'], o.modul).zaokruhlene).toBe('238.14')
    expect(sucetRiadkov(['d:hl'], o.modul, 'nakup').zaokruhlene).toBe('198.45')
  })
})
