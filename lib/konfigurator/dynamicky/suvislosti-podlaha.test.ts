/**
 * Súvislosti prepojenia po miestnostiach (kolo k16 B3, docs/KONFIGURATOR-PODLAHA.md §8.2): podlaha 05 v miestnosti,
 * kde sa v Stavbe – práca neráta pokládka (odkaz na krok podláh 01), a pokládka 01 v miestnosti bez podlahy (tlačidlo
 * pásu návrhu). Iba zapnuté moduly s voľbami; pokládka s vlastným množstvom sa nehlási; 01 – 04 žiadne.
 */
import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { DEFINICIA_01_ID, definicia01, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, konfig05, podlaha05, rozpocet05 } from '@/lib/testy/podlaha'
import { suvislostiPrepojenia } from './suvislosti'

const DEFINICIE = { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_05_ID]: definicia05() }
const pl = (miestnosti: string[], x: Partial<Vyskyt> = {}): Vyskyt => ({ id: 'pl1', parametre: { typ: 'lam' }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })

/** Zákazka s 01 (plávajúca podlaha `vyskyty`) a 05 (`konfig`); `zapnuty01` = 01 zapnutý. */
function zakazka(konfig: KonfigModulu | null, vyskyty: Vyskyt[] | null, zapnuty01 = true): Rozpocet {
  const m01 = rozpocet01(null).moduly[0]!
  const k01 = vyskyty ? prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { plavajuca: { zapnuta: true, vyskyty } } }) : null
  return { ...rozpocet05(konfig), moduly: [{ ...m01, zapnuty: zapnuty01, konfig: k01 }, rozpocet05(konfig).moduly[0]!] }
}

describe('suvislostiPrepojenia – podlaha a pokládka po miestnostiach', () => {
  it('podlaha v kuchyni bez pokládky (odkaz na krok podláh 01) a pokládka v chodbe bez podlahy (pás návrhu)', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4']), podlaha05('p2', 'vinyl', ['m2'])] })
    expect(suvislostiPrepojenia(zakazka(c, [pl(['m1', 'm3', 'm4', 'm7'])]), DEFINICIE, 'podlaha')).toEqual([
      {
        kod: 'prepojenie:podlaha:bezPokladky',
        text: 'V miestnosti Kuchyňa je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.',
        cin: { druh: 'odkaz', href: '/modul/stavba-praca?krok=4', text: 'Otvoriť Stavbu – práca' },
      },
      {
        kod: 'prepojenie:podlaha:bezPodlahy',
        text: 'V Stavbe – práca sa kladie plávajúca podlaha v miestnosti Chodba, ale podlaha pre ňu nie je.',
        cin: { druh: 'prepojenie', dlazdica: 'podlaha', text: 'Laminát do tých istých miestností' },
      },
    ])
  })

  it('viac miestností (množné číslo), dve voľby v návrhu; všetko sedí = nič; 01 vypnutý alebo bez volieb = nič', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1'])] })
    const r = suvislostiPrepojenia(zakazka(c, [pl(['m3', 'm4']), pl(['m2', 'm7'], { id: 'pl2', parametre: { typ: 'vin' } })]), DEFINICIE, 'podlaha')
    expect(r.map((x) => x.text)).toEqual([
      'V miestnosti Obývačka je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.',
      'V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Kuchyňa, Spálňa, Detská izba a Chodba, ale podlaha pre ne nie je.',
    ])
    expect(r[1]?.cin).toEqual({ druh: 'prepojenie', dlazdica: 'podlaha', text: 'Laminát a vinyl do tých istých miestností' })
    const sedi = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4', 'm7'])] })
    expect(suvislostiPrepojenia(zakazka(sedi, [pl(['m1', 'm3', 'm4', 'm7'])]), DEFINICIE, 'podlaha')).toEqual([])
    expect(suvislostiPrepojenia(zakazka(c, [pl(['m3'])], false), DEFINICIE, 'podlaha')).toEqual([])
    expect(suvislostiPrepojenia(zakazka(c, null), DEFINICIE, 'podlaha')).toEqual([])
  })

  it('pokládka s vlastným množstvom: podlaha bez pokládky sa nehlási (miestnosti nevedno); 05 bez volieb a 01 – 04 nič', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm2'])] })
    expect(suvislostiPrepojenia(zakazka(c, [pl([], { vlastne: '30' })]), DEFINICIE, 'podlaha')).toEqual([])
    // 01 má plávajúcu podlahu, 05 nič – návrh z prepojenia
    expect(suvislostiPrepojenia(zakazka(konfig05({}), [pl(['m1'])]), DEFINICIE, 'podlaha').map((x) => x.kod)).toEqual(['prepojenie:podlaha:bezPodlahy'])
    expect(suvislostiPrepojenia(zakazka(null, [pl(['m1'])]), DEFINICIE, 'podlaha')).toEqual([])
    expect(suvislostiPrepojenia(zakazka(c, [pl(['m3'])]), DEFINICIE, 'stavba-praca')).toEqual([])
  })
})
