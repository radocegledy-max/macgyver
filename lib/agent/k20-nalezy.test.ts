/**
 * Agent kola k20 / A (docs/KOLO-K20.md §4): kroky skriptu a výsledok skriptu ľudsky – „v Stavbe – práca“, „v konfigurátore
 * Okná“, „veci“ pri veciach (C2); zákazka bez miestností – veta nesľubuje, že práce dostanú množstvo samy (A3), pokládka
 * bez miestností nemá dôvod „v Stavbe – práca sa podlaha nekladie“ (C10); vypnuté skripty firmy pravdivou vetou (C5).
 * Vety B5 / B6 (odobratie) overujú `povodne.test.ts`, `upravy.test.ts` a `k20.db.test.ts`.
 */
import { describe, expect, it } from 'vitest'

import { vetaBezSkriptov, vetaSkriptovMimoZakazky, vetaVypnutychSkriptov } from '@/components/agent/pohlad'
import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, miestnosti05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import { DEFINICIA_03_ID, definicia03 } from '@/lib/testy/zdravotechnika'

import type { KrokSkriptu } from './kroky'
import { spustiSkript, type KontextSpustenia, type VysledokSpustenia } from './spustenie'
import { jeVecVZakazke, VETA_BEZ_MIESTNOSTI, vetaKroku, vetyVysledku } from './texty'

const bezNb = (s: string) => s.replace(/[  ]/g, ' ')
const NAZVY: Readonly<Record<string, string>> = { 'stavba-praca': 'Stavba – práca', 'stavba-material': 'Stavba – materiál', zdravotechnika: 'Zdravotechnika', okna: 'Okná', podlaha: 'Podlaha', mobiliar: 'Mobiliár' }
const nazov = (kod: string) => NAZVY[kod] ?? kod

/** Prázdny výsledok spustenia so zmenami `x` (vety sa skladajú iba z neho). */
const vysledok = (x: Partial<VysledokSpustenia>): VysledokSpustenia => ({
  operacie: [{ typ: 'modul.uprav', modul: 'okna', zmeny: { zapnuty: true } }],
  pridane: [],
  zapnute: [],
  vyskyty: [],
  prirazky: [],
  texty: [],
  cakajuNaVymery: [],
  bezMnozstva: 0,
  bezMiestnosti: false,
  veciInde: null,
  bezMiesta: [],
  preskocene: [],
  ...x,
})

describe('C2 – kroky skriptu: „v Stavbe – práca“, „v konfigurátore Okná“, „veci“ pri veciach', () => {
  const vyskyty = (ids: string[]): KrokSkriptu => ({ druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Zdravotechnika', start: { druh: 'vyskyty', vyskyty: ids.map((dlazdica) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null })) } })
  const jeVec = (_modul: string, dlazdica: string) => dlazdica.startsWith('vec')

  it('miesto v konfigurátore v 6. páde; kam pridať v 2. páde', () => {
    expect(vetaKroku({ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kúpeľňa', start: { druh: 'definicia', id: 'kupelna' } }, nazov)).toBe('Rýchly štart „Kúpeľňa“ v Stavbe – práca')
    expect(vetaKroku({ druh: 'rychlyStart', modul: 'okna', nazov: 'Okná', start: { druh: 'definicia', id: 'x' } }, nazov)).toBe('Rýchly štart „Okná“ v konfigurátore Okná')
    expect(bezNb(vetaKroku({ ...(vyskyty(['a', 'b', 'c']) as Extract<KrokSkriptu, { druh: 'rychlyStart' }>), modul: 'stavba-material' }, nazov))).toBe('Zvoliť 3 práce v Stavbe – materiál')
    expect(vetaKroku({ druh: 'zostava', modul: 'okna', zostavaId: '00000000-0000-4000-8000-000000000001', nazov: 'Z' }, nazov)).toBe('Pridať zostavu „Z“ do konfigurátora Okná')
    expect(bezNb(vetaKroku({ druh: 'polozky', modul: 'stavba-praca', polozky: [{ katalogPolozkaId: '00000000-0000-4000-8000-000000000001', nazov: 'X', pravidlo: { druh: 'cennik' } }] }, nazov))).toBe('Pridať 1 položku do Stavby – práca')
  })

  it('veci a práce v jednom kroku; bez `jeVec` sú všetky výskyty práce (Správa)', () => {
    expect(bezNb(vetaKroku(vyskyty(['vec1', 'vec2', 'r1']), nazov, jeVec))).toBe('Zvoliť 1 prácu a 2 veci v konfigurátore Zdravotechnika')
    expect(bezNb(vetaKroku(vyskyty(['vec1', 'vec2', 'vec3', 'vec4', 'vec5', 'vec6']), nazov, jeVec))).toBe('Zvoliť 6 vecí v konfigurátore Zdravotechnika')
    expect(bezNb(vetaKroku(vyskyty(['vec1']), nazov, jeVec))).toBe('Zvoliť 1 vec v konfigurátore Zdravotechnika')
    expect(bezNb(vetaKroku(vyskyty(['vec1', 'r1']), nazov))).toBe('Zvoliť 2 práce v konfigurátore Zdravotechnika')
  })

  it('jeVecVZakazke: dlaždica so zdrojom kusy po miestnostiach podľa definície modulu (pripnutá, inak aktívna)', () => {
    const d = definicia03()
    const dlazdice = d.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])])
    const vec = dlazdice.find((x) => x.mnozstvo.druh === 'kusyVMiestnostiach')
    const praca = dlazdice.find((x) => x.mnozstvo.druh !== 'kusyVMiestnostiach')
    expect(vec && praca).toBeTruthy()
    const k = { definicie: { [DEFINICIA_03_ID]: d }, aktivne: { zdravotechnika: DEFINICIA_03_ID } }
    const aktivna = jeVecVZakazke([{ kod: 'zdravotechnika', konfig: null }], k)
    expect(aktivna('zdravotechnika', vec?.id as string)).toBe(true)
    expect(aktivna('zdravotechnika', praca?.id as string)).toBe(false)
    expect(aktivna('zdravotechnika', 'neznama')).toBe(false)
    expect(aktivna('okna', vec?.id as string)).toBe(false)
    expect(jeVecVZakazke([{ kod: 'zdravotechnika', konfig: { definiciaId: DEFINICIA_03_ID } }], { definicie: k.definicie, aktivne: {} })('zdravotechnika', vec?.id as string)).toBe(true)
  })

  it('výsledok skriptu: „84 prác“ → „62 prác a 22 vecí“, „do Stavby – práca“ pri položkách, „v konfigurátore …“ pri výskytoch', () => {
    const vela = vysledok({ vyskyty: [{ modul: 'stavba-praca', pocet: 60 }, { modul: 'mobiliar', pocet: 24 }], veci: 22 })
    expect(bezNb(vetyVysledku(vela, nazov, '22808.25').hlavna)).toBe('Zvolených 62 prác a 22 vecí v 2 konfigurátoroch, +22 808,25 €.')
    expect(bezNb(vetyVysledku(vysledok({ vyskyty: [{ modul: 'mobiliar', pocet: 1 }], veci: 1 }), nazov, null).hlavna)).toBe('Zvolená 1 vec v konfigurátore Mobiliár.')
    expect(bezNb(vetyVysledku(vysledok({ vyskyty: [{ modul: 'mobiliar', pocet: 3 }], veci: 3 }), nazov, null).hlavna)).toBe('Zvolené 3 veci v konfigurátore Mobiliár.')
    expect(bezNb(vetyVysledku(vysledok({ vyskyty: [{ modul: 'stavba-praca', pocet: 19 }] }), nazov, null).hlavna)).toBe('Zvolených 19 prác v Stavbe – práca.')
    expect(bezNb(vetyVysledku(vysledok({ pridane: [{ modul: 'stavba-praca', pocet: 2 }], vyskyty: [{ modul: 'stavba-praca', pocet: 4 }], veci: 1 }), nazov, null).hlavna)).toBe('Pridané 2 položky, 3 práce a 1 vec do Stavby – práca.')
    expect(bezNb(vetyVysledku(vysledok({ pridane: [{ modul: 'okna', pocet: 5 }] }), nazov, null).hlavna)).toBe('Pridaných 5 položiek do konfigurátora Okná.')
  })

  it('spustenie spočíta veci (kusy po miestnostiach) medzi výskytmi – zákazka bez vecí ich nemá', () => {
    const r = { ...rozpocet01(), miestnosti: [] }
    const k: KontextSpustenia = { cenniky: {}, zostavy: {}, archivovane: new Set(), definicie: { [DEFINICIA_01_ID]: definicia01() }, aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: {}, bezneVymery: [], noveId: idVyskytov('s') }
    const v = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'D', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'dlazba', miestnosti: null, parametre: {}, mnozstvo: null }] } }], k)
    expect(v.vyskyty).toEqual([{ modul: 'stavba-praca', pocet: 1 }])
    expect(v.veci).toBeUndefined()
  })
})

describe('A3 + C10 – skript v zákazke bez miestností', () => {
  const D1 = definicia01()
  const D5 = definicia05()
  const DEFINICIE = { [DEFINICIA_01_ID]: D1, [DEFINICIA_05_ID]: D5 }
  const kontext = (): KontextSpustenia => ({
    cenniky: {},
    zostavy: {},
    archivovane: new Set(),
    definicie: DEFINICIE,
    aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID, podlaha: DEFINICIA_05_ID },
    cenyDefinicii: { podlaha: snimka05(), 'stavba-praca': snimka01() },
    bezneVymery: [],
    noveId: idVyskytov('s'),
  })
  const aplikuj = (r: Rozpocet, ops: readonly Operacia[]): Rozpocet => {
    const v = aplikujDavku(r, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    return v.rozpocet
  }
  /** Zákazka s 01 (plávajúca podlaha v `pokladka`; null = 01 bez nej, vypnutý) a prázdnou 05. */
  function zakazka(miestnosti: Miestnost[], pokladka: string[] | null): Rozpocet {
    const m01 = rozpocet01(null).moduly[0]!
    const m05 = rozpocet05(null).moduly[0]!
    const r: Rozpocet = { ...rozpocet05(null, miestnosti), moduly: [{ ...m01, zapnuty: pokladka !== null }, m05] }
    if (pokladka === null) return r
    const k01: KonfigModulu = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { plavajuca: { zapnuta: true, vyskyty: [{ id: 'pl1', parametre: { typ: 'lam' }, miestnosti: pokladka, vlastne: null, kusy: null, rozmer: null, sucasti: {} }] } } })
    return aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'stavba-praca', konfig: k01 }, idVyskytov('y'), { ceny: snimka01() }))
  }
  const PLAVAJUCA: KrokSkriptu = { druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Stavba – práca', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'plavajuca', miestnosti: null, parametre: { typ: 'lam' }, mnozstvo: null }] } }
  const PODLAHA: KrokSkriptu = { druh: 'rychlyStart', modul: 'podlaha', nazov: 'Podlaha', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'podlaha', miestnosti: null, parametre: { rezerva: 'r5' }, mnozstvo: null, podlaPrepojenia: true }] } }
  const vety = (v: VysledokSpustenia) => {
    const x = vetyVysledku(v, nazov, null)
    return [x.hlavna, ...x.dalsie].map(bezNb)
  }

  it('skript (01 pokládka → 05 ako pokládka) v zákazke bez miestností: pravdivé vety – práce bez miestností, podlaha bez miestností v 01', () => {
    const v = spustiSkript(zakazka([], null), [PLAVAJUCA, PODLAHA], kontext())
    expect(v.bezMiestnosti).toBe(true)
    expect(v.bezMiesta).toEqual([{ nazov: 'Podlaha', modul: 'podlaha', miesto: 'vhodna', zdroj: { modul: 'stavba-praca', dlazdica: 'Plávajúca podlaha' } }])
    const t = vety(v)
    expect(t).toContain(VETA_BEZ_MIESTNOSTI)
    expect(t).toContain('Nepridané: Podlaha – plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti.')
    expect(t.join(' ')).not.toMatch(/dostanú množstvo|nekladie/)
  })

  it('zákazka s miestnosťami, pokládka v 01 bez miestností (skript bez miestností, miestnosti doplnené neskôr): ten istý pravdivý dôvod', () => {
    const v = spustiSkript(zakazka(miestnosti05(), []), [PODLAHA], kontext())
    expect(v.bezMiesta).toEqual([{ nazov: 'Podlaha', modul: 'podlaha', miesto: 'vhodna', zdroj: { modul: 'stavba-praca', dlazdica: 'Plávajúca podlaha' } }])
    expect(vety(v)).toContain('Nepridané: Podlaha – plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti.')
  })

  it('bez pokládky v 01 ostáva veta definície („V Stavbe – práca sa podlaha nekladie.“ – k16)', () => {
    const v = spustiSkript(zakazka(miestnosti05(), null), [PODLAHA], kontext())
    expect(v.bezMiesta).toEqual([{ nazov: 'Podlaha', modul: 'podlaha', miesto: 'vhodna', veta: 'V Stavbe – práca sa podlaha nekladie.' }])
    expect(vety(v)).toContain('Nepridané: Podlaha – v Stavbe – práca sa podlaha nekladie.')
  })

  it('názov zdroja so skratkou ostane („LED pás“ – nie „lED pás“)', () => {
    const v = vysledok({ bezMiesta: [{ nazov: 'Svietidlo', modul: 'svietidla', miesto: 'vhodna', zdroj: { modul: 'okna', dlazdica: 'LED pás' } }] })
    expect(vety(v)).toContain('Nepridané: Svietidlo – LED pás v konfigurátore Okná zatiaľ nemá miestnosti.')
  })
})

describe('C5 – vypnuté skripty firmy', () => {
  it('rozpočtár: zapne ich administrátor; admin: zapnete ich v Správe; bez vypnutých ako doteraz', () => {
    expect(vetaBezSkriptov('spustit', true, 1, false)).toBe('Skripty firmy sú vypnuté (1) – zapne ich administrátor v Správe.')
    expect(vetaBezSkriptov('spustit', true, 3, true)).toBe('Skripty firmy sú vypnuté (3) – zapnete ich v Správe.')
    expect(vetaBezSkriptov('novaZakazka', false, 2, false)).toBe(vetaVypnutychSkriptov(2, false))
    expect(vetaBezSkriptov('spustit', true, 0, false)).toContain('Firma zatiaľ nemá skripty.')
    expect(vetaSkriptovMimoZakazky(0, 1)).toBe('Skripty firmy sú vypnuté (1) – zapnete ich v Správe.')
    expect(vetaSkriptovMimoZakazky(0)).toBe('Firma zatiaľ nemá skripty.')
    expect(bezNb(vetaSkriptovMimoZakazky(2, 1))).toBe('Firma má 2 skripty – spúšťajú sa v otvorenej zákazke alebo pri novej zákazke.')
  })
})
