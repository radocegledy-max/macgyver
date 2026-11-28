/**
 * Spätná súvislosť prepojenia (kolo k18, R2 – docs/KOLO-K18.md): v paneli zdrojového konfigurátora veta, keď iný
 * zapnutý konfigurátor má z neho čo navrhnúť a nič z toho ešte nemá – prepojenie dlaždice (01 → 05, 03 → 09) aj
 * odporúčanie z iného konfigurátora (01 → 07). Najviac jedna veta za cieľ, odkaz „Otvoriť …“ na krok; Kontrola pred
 * odoslaním (`suvislostiModulu`) ju nemá.
 */
import { describe, expect, it } from 'vitest'

import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import type { KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'
import { DEFINICIA_01_ID, definicia01, miestnostiVzoru, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, konfig05, podlaha05, rozpocet05 } from '@/lib/testy/podlaha'
import { DEFINICIA_07_ID, definicia07, rozpocetModulu } from '@/lib/testy/okna'
import { DEFINICIA_09_ID, definicia09, konfig09, rozpocet09 } from '@/lib/testy/sanita'
import { DEFINICIA_03_ID, definicia03, konfig03, rozpocet03, vec } from '@/lib/testy/zdravotechnika'
import { suvislostiModulu, suvislostiSpatne } from './suvislosti'

const KONFIGURATORY: KonfiguratoryZakazky = {
  definicie: { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_03_ID]: definicia03(), [DEFINICIA_05_ID]: definicia05(), [DEFINICIA_07_ID]: definicia07(), [DEFINICIA_09_ID]: definicia09() },
  aktivne: { 'stavba-praca': DEFINICIA_01_ID, zdravotechnika: DEFINICIA_03_ID, podlaha: DEFINICIA_05_ID, okna: DEFINICIA_07_ID, 'baterie-sanita-obklad-dlazba-radiatory': DEFINICIA_09_ID },
}
const M = miestnostiVzoru()
const vyskyt = (id: string, miestnosti: string[], parametre: Vyskyt['parametre'] = {}): Vyskyt => ({ id, parametre, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
const k01 = (dlazdice: Record<string, Vyskyt[]>) => prazdnyKonfig({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])) })

/** Zákazka s modulmi (prvý = zdroj); `zapnute` = ktoré sú zapnuté (predvolene všetky). */
function zakazka(moduly: Modul[], zapnute?: readonly string[]): Rozpocet {
  return { ...rozpocet01(null), miestnosti: M, moduly: moduly.map((m, i) => ({ ...m, poradie: i + 1, zapnuty: zapnute ? zapnute.includes(m.kod) : true })) }
}
const m01 = (konfig: KonfigModulu | null) => ({ ...(rozpocet01(null).moduly[0] as Modul), konfig })
const m05 = (konfig: KonfigModulu | null) => rozpocet05(konfig).moduly[0] as Modul

describe('suvislostiSpatne – v paneli zdrojového konfigurátora', () => {
  const pokladka = k01({ plavajuca: [vyskyt('pl', ['m1', 'm3'], { typ: 'lam' })] })

  it('01 → 05: pokládka v 01, v Podlahe nič → jedna veta a odkaz do Podlahy (tam čaká pás návrhu)', () => {
    expect(suvislostiSpatne(zakazka([m01(pokladka), m05(null)]), KONFIGURATORY, 'stavba-praca')).toEqual([
      {
        kod: 'spatne:podlaha',
        text: 'V konfigurátore Podlaha ešte chýba: podlaha – podľa toho, čo je tu (Plávajúca podlaha).',
        cin: { druh: 'odkaz', href: '/modul/podlaha', text: 'Otvoriť konfigurátor Podlaha' },
      },
    ])
    // Kontrola pred odoslaním (celá rodina súvislostí modulu) ju nemá
    expect(suvislostiModulu(zakazka([m01(pokladka), m05(null)]), KONFIGURATORY.definicie, 'stavba-praca').map((x) => x.kod)).not.toContain('spatne:podlaha')
  })

  it('nič: v Podlahe už podlaha je, Podlaha vypnutá, 01 bez pokládky alebo vypnutý', () => {
    expect(suvislostiSpatne(zakazka([m01(pokladka), m05(konfig05({ podlaha: [podlaha05('p', 'laminat', ['m2'])] }))]), KONFIGURATORY, 'stavba-praca')).toEqual([])
    expect(suvislostiSpatne(zakazka([m01(pokladka), m05(null)], ['stavba-praca']), KONFIGURATORY, 'stavba-praca')).toEqual([])
    expect(suvislostiSpatne(zakazka([m01(k01({ malba: [vyskyt('m', ['m1'])] })), m05(null)]), KONFIGURATORY, 'stavba-praca')).toEqual([])
    expect(suvislostiSpatne(zakazka([m01(pokladka), m05(null)], ['podlaha']), KONFIGURATORY, 'stavba-praca')).toEqual([])
    // v cieli (05) sa spätná súvislosť nehlási – tam je pás návrhu
    expect(suvislostiSpatne(zakazka([m01(pokladka), m05(null)]), KONFIGURATORY, 'podlaha')).toEqual([])
  })

  it('03 → 09: viac vecí do jednej vety za cieľ (najviac jedna); odkaz na krok prvej', () => {
    const m03 = rozpocet03(konfig03({ umyvadlo: [vec('u', { m5: 1 })], sprcha: [vec('s', { m5: 1 })], wc: [vec('w', { m6: 1 })] }), M).moduly[0] as Modul
    const m09 = rozpocet09(null, M).moduly[0] as Modul
    const r = suvislostiSpatne(zakazka([m03, m09]), KONFIGURATORY, 'zdravotechnika')
    expect(r).toEqual([
      {
        kod: 'spatne:baterie-sanita-obklad-dlazba-radiatory',
        text: 'V konfigurátore Batérie / sanita / obklad / dlažba / radiátory ešte chýba: umývadlo, sprchový kút a WC – podľa toho, čo je tu (Umývadlo, Sprchový kút a WC závesné).',
        cin: { druh: 'odkaz', href: '/modul/baterie-sanita-obklad-dlazba-radiatory?krok=3', text: 'Otvoriť konfigurátor Batérie / sanita / obklad / dlažba / radiátory' },
      },
    ])
    // umývadlo už je v 09 – ostanú sprcha a WC
    const s09 = rozpocet09(konfig09({ umyvadlo: [vec('u9', { m5: 1 })] }), M).moduly[0] as Modul
    expect(suvislostiSpatne(zakazka([m03, s09]), KONFIGURATORY, 'zdravotechnika')[0]?.text).toBe('V konfigurátore Batérie / sanita / obklad / dlažba / radiátory ešte chýba: sprchový kút a WC – podľa toho, čo je tu (Sprchový kút a WC závesné).')
  })

  it('01 → 07: odporúčanie z iného konfigurátora (parapety v 01 → okná) – veta s odkazom na krok okien', () => {
    const m07 = rozpocetModulu('okna', '0', null, M).moduly[0] as Modul
    const sParapetmi = m01(k01({ parapety: [{ ...vyskyt('pa', []), kusy: '2' }] }))
    expect(suvislostiSpatne(zakazka([sParapetmi, m07]), KONFIGURATORY, 'stavba-praca')).toEqual([
      { kod: 'spatne:okna', text: 'V konfigurátore Okná ešte chýba: okno – podľa toho, čo je tu (Parapety).', cin: { druh: 'odkaz', href: '/modul/okna', text: 'Otvoriť konfigurátor Okná' } },
    ])
  })
})
