/**
 * Fáza C kola k25 – šev doplnenia (B3) s agentom (k14): „pridaj 4 radiátory“ nad 03 po doplnení dá radiátory podľa
 * výkonu do troch výskytov (iné pásmo = ďalší výskyt). Veta „Predvolené voľby ostali“ ich nepovie trikrát a typ, ktorý
 * sa vybral podľa miestnosti, nevolá predvoleným (povie ho „Pridané: … · typ“).
 */
import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { vetyVeci } from '@/lib/agent/texty'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { doplnenaK25 } from '@/lib/testy/doplnenie-k25'
import { prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import { dlazdicePrikazu, pridajZPrikazu } from './prace'

describe('agent × doplnenie k25 – „pridaj 4 radiátory“ s pásmami výkonu', () => {
  it('typ podľa výkonu v „Pridané“, predvolené voľby raz a bez typu', () => {
    const DEF = doplnenaK25('zdravotechnika')
    const M = miestnostiVzoru()
    const konfig = prazdnyKonfig03()
    const v = pridajZPrikazu({ definicia: DEF, miestnosti: M, vypocet: V, noveId: idVyskytov('n') }, konfig, { zapnut: [], kusy: [{ id: 'radiator', pocet: 4, miestnosti: null }] })
    expect(v.konfig.dlazdice.radiator?.vyskyty.length).toBeGreaterThan(1)
    const x = vetyVeci(v, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(DEF, konfig), M, 'Inde')
    const vety = [x.hlavna, ...x.dalsie].map((s) => s.replaceAll(NB, ' '))
    expect(vety[0]).toMatch(/^Pridané: Radiátor – .+ · Doskový typ 22, 600 × \d+; /)
    expect(vety[1]).toBe('Predvolené voľby ostali: Čo sa s ním robí – výmena za nový. Zmeníte ich v konfigurátore.')
  })
})
