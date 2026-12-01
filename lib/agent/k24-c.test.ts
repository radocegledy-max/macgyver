import { describe, expect, it } from 'vitest'
import { aplikujDavku } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { bezObsahuZDlazdic, maObsahZDlazdic } from '@/lib/konfigurator/dynamicky/podoba'
import { maObsahZDlazdic as maObsahEditora } from '@/lib/sprava/definicia/podoba'
import { spustiSkript, type KontextSpustenia } from './spustenie'

/**
 * Kolo k24, fáza C – šev b-B3 (B2 × B3): jedno pravidlo „obsahu z dlaždíc“ a skript agenta na serveri berie pri
 * prázdnom konfigurátore najnovšiu podobu ako obrazovka (`podobaKonfiguratora`).
 */

const STARA = '00000000-0000-4000-8000-0000000000aa'
/** Stará podoba 01 bez štartu „Kúpeľňa“ (pribudol až v novej – aktívnej). */
const stara = () => ({ ...definicia01(), rychleStarty: definicia01().rychleStarty.filter((s) => s.id !== 'kupelna') })

function kontext(): KontextSpustenia {
  return {
    cenniky: {},
    zostavy: {},
    archivovane: new Set(),
    definicie: { [DEFINICIA_01_ID]: definicia01(), [STARA]: stara() },
    aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID },
    cenyDefinicii: { 'stavba-praca': snimka01() },
    bezneVymery: [],
    noveId: idVyskytov('s'),
  }
}

const KUPELNA = [{ druh: 'rychlyStart' as const, modul: 'stavba-praca', nazov: 'Kúpeľňa', start: { druh: 'definicia' as const, id: 'kupelna' } }]

describe('podoba konfigurátora – jeden zdroj pravidla a skript agenta (k24 fáza C)', () => {
  it('editor aj zákazka berú za obsah zapnutú dlaždicu a vlastnú dlaždicu (aj vlastnú položku), pôvodné položky nie', () => {
    expect(maObsahEditora).toBe(maObsahZDlazdic)
    const prazdny = prazdnyKonfig()
    expect([maObsahZDlazdic(prazdny), bezObsahuZDlazdic(prazdny)]).toEqual([false, true])
    const vypnuta = prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: false, vyskyty: [] } } })
    expect(maObsahZDlazdic(vypnuta)).toBe(false)
    const zapnuta = prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: true, vyskyty: [] } } })
    expect([maObsahZDlazdic(zapnuta), bezObsahuZDlazdic(zapnuta)]).toEqual([true, false])
    const vlastna = { ...prazdnyKonfig(), vlastneDlazdice: [{ id: 'x-1' }] } as unknown
    expect(maObsahZDlazdic(vlastna)).toBe(true)
    // jsonb z DB neznámeho tvaru = bez obsahu
    expect([maObsahZDlazdic(null), maObsahZDlazdic('x'), maObsahZDlazdic({ dlazdice: null, vlastneDlazdice: 'x' })]).toEqual([false, false, false])
  })

  it('prázdny konfigurátor pripnutý na starú podobu: skript použije najnovšiu (štart, ktorý pribudol) a uloží ju', () => {
    const r = rozpocet01(prazdnyKonfig({ definiciaId: STARA }))
    const v = spustiSkript(r, KUPELNA, kontext())
    expect(v.preskocene).toEqual([])
    expect(v.vyskyty[0]?.pocet).toBeGreaterThan(0)
    const a = aplikujDavku(r, v.operacie)
    expect(a.ok).toBe(true)
    if (!a.ok) return
    expect(a.rozpocet.moduly[0]!.konfig?.definiciaId).toBe(DEFINICIA_01_ID)
  })

  it('konfigurátor s obsahom si starú podobu nechá – štart, ktorý v nej nie je, skript preskočí', () => {
    const r = rozpocet01(prazdnyKonfig({ definiciaId: STARA, dlazdice: { dlazba: { zapnuta: true, vyskyty: [] } } }))
    const v = spustiSkript(r, KUPELNA, kontext())
    expect(v.operacie).toEqual([])
    expect(v.preskocene).toEqual([{ dovod: 'rychlyStartNeexistuje', nazov: 'Kúpeľňa', modul: 'stavba-praca' }])
  })
})
