/**
 * Schéma a `overDefiniciu` pre polia kola k25 (docs/KOLO-K25.md R3 – R7) nad testovacími definíciami
 * `lib/testy/jadro-k25.ts`: definície prejdú so zdrojmi aj bez nich, zod nestratí žiadne nové pole, každé pravidlo má
 * svoju hlášku ľudskou rečou a W na m³ zákazky prejde kanonickým tvarom volieb (konfig.nastav ho nesmie zahodiť).
 */
import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterCislo, PravidloSpotreby, ZakladSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigModuluSchema, normalizujKonfig } from '@/lib/operacie'
import { DEFINICIA_K25_03_ID, definiciaK25Kurenie, definiciaK25Material, definiciaK25Prace, konfigK25 } from '@/lib/testy/jadro-k25'
import { definiciaSchema, overDefiniciu } from './definicia'

const ZDROJE: Record<string, DefiniciaKonfiguratora> = { 'stavba-praca': definiciaK25Prace() }
const chyby = (d: unknown, zdroje: Record<string, DefiniciaKonfiguratora> | null = ZDROJE) => {
  const v = overDefiniciu(d, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => c.sprava)
}
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica
const hrubka = (d: DefiniciaKonfiguratora) => dl(d, 'poter').parametre[0] as ParameterCislo
const pravidlo = (d: DefiniciaKonfiguratora, dlazdica: string, sucast: string) => dl(d, dlazdica).sucasti.find((s) => s.id === sucast)?.mnozstvo as PravidloSpotreby
const typ = (d: DefiniciaKonfiguratora) => dl(d, 'radiator').parametre[0] as ParameterCeny

describe('testovacie definície k25', () => {
  it('prejdú so zdrojom 01 aj bez neho', () => {
    expect(chyby(definiciaK25Prace())).toEqual([])
    expect(chyby(definiciaK25Material())).toEqual([])
    expect(chyby(definiciaK25Material(), null)).toEqual([])
    expect(chyby(definiciaK25Kurenie())).toEqual([])
  })

  it('zod nestratí žiadne nové pole (parse = vstup)', () => {
    for (const d of [definiciaK25Prace(), definiciaK25Material(), definiciaK25Kurenie()]) {
      expect(definiciaSchema.parse(structuredClone(d))).toEqual(d)
      const v = overDefiniciu(structuredClone(d))
      expect(v.ok && v.definicia).toEqual(d)
    }
  })

  it('schéma: neplatné hodnoty nových polí', () => {
    const cennik = definiciaK25Material() as unknown as Record<string, unknown>
    cennik.cennikAkoNakup = false
    expect(chyby(cennik)).toHaveLength(1)
    const vykon = definiciaK25Kurenie()
    ;(vykon.vykonNaM3 as { predvolene: string }).predvolene = '0'
    expect(chyby(vykon)).toEqual(['Číslo musí byť väčšie ako 0.'])
    const navrhy = definiciaK25Kurenie()
    ;(navrhy.vykonNaM3 as { navrhy: unknown[] }).navrhy = []
    expect(chyby(navrhy)).toHaveLength(1)
    const rozostup = definiciaK25Material()
    ;(pravidlo(rozostup, 'mat-sdk', 'cd-hlavne').zaklad as { rozostup: string }).rozostup = '0'
    expect(chyby(rozostup)).toEqual(['Číslo musí byť väčšie ako 0.'])
    const smer = definiciaK25Material()
    ;(pravidlo(smer, 'mat-sdk', 'cd-hlavne').zaklad as { smer: string }).smer = 'sikmo'
    expect(chyby(smer)).toHaveLength(1)
    const riadokV = definiciaK25Material()
    ;(pravidlo(riadokV, 'mat-sdk', 'ud') as { riadokV: string }).riadokV = 'baleniach'
    expect(chyby(riadokV)).toHaveLength(1)
    const velicina = definiciaK25Kurenie()
    ;(typ(velicina).podlaPlochy as { velicina: string }).velicina = 'okna'
    expect(chyby(velicina)).toHaveLength(1)
  })
})

describe('číselný parameter s rozsahom (R5)', () => {
  it('najmenej a najviac kladné, najmenej ≤ najviac', () => {
    const nula = definiciaK25Prace()
    hrubka(nula).min = '0'
    expect(chyby(nula, null)).toEqual(['Najmenšia hodnota parametra „Hrúbka“ musí byť väčšia ako 0.'])
    const max = definiciaK25Prace()
    hrubka(max).max = '0'
    hrubka(max).min = undefined
    hrubka(max).predvolene = '0'
    expect(chyby(max, null)).toEqual(['Najväčšia hodnota parametra „Hrúbka“ musí byť väčšia ako 0.'])
    const obratene = definiciaK25Prace()
    Object.assign(hrubka(obratene), { min: '8', max: '3', predvolene: '5' })
    expect(chyby(obratene, null)).toEqual([
      'Parameter „Hrúbka“: najmenej 8 cm je viac ako najviac 3 cm.',
      'Predvolená hodnota 5 cm parametra „Hrúbka“ je mimo rozsahu (8 – 3 cm).',
    ])
  })

  it('predvolená hodnota v rozsahu (aj s jednou hranicou)', () => {
    const vela = definiciaK25Prace()
    hrubka(vela).predvolene = '10'
    expect(chyby(vela, null)).toEqual(['Predvolená hodnota 10 cm parametra „Hrúbka“ je mimo rozsahu (3 – 8 cm).'])
    const malo = definiciaK25Prace()
    Object.assign(hrubka(malo), { max: undefined, predvolene: '2.5' })
    expect(chyby(malo, null)).toEqual(['Predvolená hodnota 2,5 cm parametra „Hrúbka“ je mimo rozsahu (najmenej 3 cm).'])
    const iba = definiciaK25Prace()
    Object.assign(hrubka(iba), { min: undefined, predvolene: '9' })
    expect(chyby(iba, null)).toEqual(['Predvolená hodnota 9 cm parametra „Hrúbka“ je mimo rozsahu (najviac 8 cm).'])
    const bez = definiciaK25Prace()
    Object.assign(hrubka(bez), { min: undefined, max: undefined, predvolene: '50' })
    expect(chyby(bez, null)).toEqual([])
  })

  it('návrhy pri poli: jedinečné a v rozsahu', () => {
    const d = definiciaK25Prace()
    hrubka(d).navrhy = [
      { hodnota: '4', popis: 'tenký' },
      { hodnota: '4.0', popis: 'zase' },
      { hodnota: '12', popis: 'hrubý' },
    ]
    expect(chyby(d, null)).toEqual(['Návrh 4,0 je pri poli dvakrát.', 'Návrh 12 cm parametra „Hrúbka“ je mimo rozsahu (3 – 8 cm).'])
    hrubka(d).navrhy = [{ hodnota: '5', popis: ' ' }]
    expect(chyby(d, null)).toEqual(['Text nesmie byť prázdny.'])
  })
})

describe('spotreba: číslo pri práci, riadok v jednotke, raster', () => {
  it('číslo pri práci odkazuje na číselný parameter zdrojovej práce (so zdrojmi)', () => {
    const d = definiciaK25Material()
    pravidlo(d, 'mat-poter', 'estrich').nasobky = [{ druh: 'cisloPrace', parameter: 'sirka', jednotka: 'cm' }]
    expect(chyby(d)).toEqual(['Práca „Poter“ nemá číselný parameter „sirka“.'])
    expect(chyby(d, null)).toEqual([])
    const praca = definiciaK25Prace()
    dl(praca, 'poter').parametre = [{ typ: 'prepinac', id: 'hrubka', nazov: 'Hrúbka', podmienka: null, kratko: 'hrubá' }]
    expect(chyby(definiciaK25Material(), { 'stavba-praca': praca })).toEqual(['Práca „Poter“ nemá číselný parameter „hrubka“.'])
  })

  it('riadok v jednotke spotreby iba s balením', () => {
    const d = definiciaK25Material()
    const p = pravidlo(d, 'mat-sdk', 'ud')
    p.balenie = null
    dl(d, 'mat-sdk').sucasti.find((s) => s.id === 'ud')!.mj = 'm'
    expect(chyby(d)).toEqual(['Riadok „UD profil“ v jednotke spotreby potrebuje balenie – ráta sa z celých balení.'])
  })

  it('raster: rozostup bodov iba a vždy pri bodoch; práca z miestností', () => {
    const body = definiciaK25Material()
    delete (pravidlo(body, 'mat-sdk', 'zavesy').zaklad as { rozostupBodov?: string }).rozostupBodov
    expect(chyby(body)).toEqual(['Riadok „Závesy“ ráta body (závesy) – potrebuje rozostup bodov v rade.'])
    const dlzka = definiciaK25Material()
    ;(pravidlo(dlzka, 'mat-sdk', 'cd-hlavne').zaklad as Extract<ZakladSpotreby, { druh: 'raster' }>).rozostupBodov = '0.8'
    expect(chyby(dlzka)).toEqual(['Rozostup bodov patrí iba k riadku, ktorý ráta body (závesy) – „CD profil hlavný“ ich neráta.'])
    const praca = definiciaK25Prace()
    dl(praca, 'sdk').mnozstvo = { druh: 'kusy', predvolene: '1' }
    const v = chyby(definiciaK25Material(), { 'stavba-praca': praca })
    expect(v).toContain('Práca „SDK strop“ sa nepočíta z miestností.')
    // raster aj obvod (UD, páska, platne) potrebujú prácu z miestností – každý riadok svoju hlášku
    expect(v.filter((x) => x === 'Práca „SDK strop“ sa nepočíta z miestností.')).toHaveLength(6)
  })
})

describe('pásma objemu a výkonu, W na m³ (R7)', () => {
  it('pásma výkonu potrebujú W na m³ konfigurátora; objem nie', () => {
    const bez = definiciaK25Kurenie()
    delete bez.vykonNaM3
    expect(chyby(bez)).toEqual(['Pásma výkonu parametra „Typ“ potrebujú v konfigurátore „Potrebný výkon na m³“.'])
    ;(typ(bez).podlaPlochy as { velicina: string }).velicina = 'objem'
    expect(chyby(bez)).toEqual([])
  })

  it('návrhy W na m³ jedinečné a kladné', () => {
    const d = definiciaK25Kurenie()
    d.vykonNaM3 = { predvolene: '40', navrhy: [{ hodnota: '25', popis: 'novostavba' }, { hodnota: '25', popis: 'nová' }, { hodnota: '0', popis: 'nič' }] }
    expect(chyby(d)).toEqual(['Návrh 25 je pri poli dvakrát.', 'Návrh výkonu na m³ musí byť väčší ako 0.'])
    d.vykonNaM3 = { predvolene: '40' }
    expect(chyby(d)).toEqual([])
  })

  it('W na m³ zákazky: zod aj kanonický tvar (chýba = pole chýba)', () => {
    const k = konfigK25(DEFINICIA_K25_03_ID, {}, { vykonNaM3: '35.0' })
    expect(normalizujKonfig(k).vykonNaM3).toBe('35')
    expect('vykonNaM3' in normalizujKonfig(konfigK25(DEFINICIA_K25_03_ID))).toBe(false)
    expect(konfigModuluSchema.safeParse(normalizujKonfig(k)).success).toBe(true)
    expect(konfigModuluSchema.safeParse({ ...k, vykonNaM3: '0' }).success).toBe(false)
  })
})
