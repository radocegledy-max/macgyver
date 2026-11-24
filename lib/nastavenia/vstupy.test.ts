import { describe, expect, it } from 'vitest'
import { aiSchema, poliaAi, poliaRozpoctov, prvaChybaVstupu, rozpoctySchema, type NastaveniaAplikacie } from './vstupy'

const NB = ' '

const N: NastaveniaAplikacie = {
  rozpocty: { sadzbaDph: '0.23', predvolenaPrirazka: '0.2', minimalnaPrirazka: null },
  ai: { zapnute: true, limitTokenov: 1_000_000, limitNakladovUsd: '5' },
  verziaRiadku: 1,
  zmenene: { kedy: '2026-11-12T08:00:00Z', kto: null },
}

function chyba(schema: { safeParse: (x: unknown) => { success: boolean; error?: unknown } }, vstup: unknown): string {
  const v = schema.safeParse(vstup) as { success: boolean; error?: Parameters<typeof prvaChybaVstupu>[0] }
  if (v.success || !v.error) throw new Error('očakávaná chyba')
  return prvaChybaVstupu(v.error)
}

describe('rozpočty v percentách', () => {
  it('percentá → podiel, desatinná čiarka aj bodka, znak %', () => {
    expect(rozpoctySchema.parse({ sadzbaDph: '23', predvolenaPrirazka: '20 %', minimalnaPrirazka: '12,5' })).toEqual({
      sadzbaDph: '0.23',
      predvolenaPrirazka: '0.2',
      minimalnaPrirazka: '0.125',
    })
    expect(rozpoctySchema.parse({ sadzbaDph: '19.5', predvolenaPrirazka: '0', minimalnaPrirazka: '  ' })).toEqual({
      sadzbaDph: '0.195',
      predvolenaPrirazka: '0',
      minimalnaPrirazka: null,
    })
  })

  it('rozsah a formát', () => {
    const z = { sadzbaDph: '23', predvolenaPrirazka: '20', minimalnaPrirazka: '' }
    expect(chyba(rozpoctySchema, { ...z, sadzbaDph: '101' })).toBe('Sadzba DPH musí byť od 0 do 100 %.')
    expect(chyba(rozpoctySchema, { ...z, sadzbaDph: '' })).toBe('Sadzba DPH musí byť číslo v percentách, napríklad „23“.')
    expect(chyba(rozpoctySchema, { ...z, predvolenaPrirazka: '-5' })).toBe('Predvolená prirážka musí byť od 0 do 1000 %.')
    expect(chyba(rozpoctySchema, { ...z, minimalnaPrirazka: 'veľa' })).toBe('Minimálna prirážka musí byť číslo v percentách, napríklad „20“.')
  })

  it('polia formulára z nastavení (ako prirážka v Stavbe)', () => {
    expect(poliaRozpoctov(N)).toEqual({ sadzbaDph: '23', predvolenaPrirazka: '20', minimalnaPrirazka: '' })
    expect(poliaRozpoctov({ ...N, rozpocty: { sadzbaDph: '0.195', predvolenaPrirazka: '0.125', minimalnaPrirazka: '0.1' } })).toEqual({
      sadzbaDph: '19,5',
      predvolenaPrirazka: '12,5',
      minimalnaPrirazka: '10',
    })
  })
})

describe('AI', () => {
  it('limity: medzery po tisícoch, prázdne = bez limitu, USD so 4 desatinnými miestami', () => {
    expect(aiSchema.parse({ zapnute: false, limitTokenov: `1${NB}000 000`, limitNakladovUsd: '2,5 USD' })).toEqual({
      zapnute: false,
      limitTokenov: 1_000_000,
      limitNakladovUsd: '2.5',
    })
    expect(aiSchema.parse({ zapnute: true, limitTokenov: '', limitNakladovUsd: ' ' })).toEqual({ zapnute: true, limitTokenov: null, limitNakladovUsd: null })
  })

  it('neplatné limity', () => {
    const z = { zapnute: true, limitTokenov: '', limitNakladovUsd: '' }
    expect(chyba(aiSchema, { ...z, limitTokenov: '1,5' })).toMatch(/^Denný limit tokenov musí byť celé číslo/)
    expect(chyba(aiSchema, { ...z, limitTokenov: '2000000000' })).toMatch(/^Denný limit tokenov/)
    expect(chyba(aiSchema, { ...z, limitNakladovUsd: '-1' })).toMatch(/^Denný limit nákladov musí byť suma od 0/)
    expect(chyba(aiSchema, { ...z, limitNakladovUsd: '0,12345' })).toBe('Denný limit nákladov smie mať najviac 4 desatinné miesta.')
    expect(aiSchema.safeParse({ ...z, zapnute: 'áno' }).success).toBe(false)
  })

  it('polia formulára z nastavení', () => {
    expect(poliaAi(N)).toEqual({ zapnute: true, limitTokenov: `1${NB}000${NB}000`, limitNakladovUsd: '5,00' })
    expect(poliaAi({ ...N, ai: { zapnute: false, limitTokenov: null, limitNakladovUsd: '0.0125' } })).toEqual({
      zapnute: false,
      limitTokenov: '',
      limitNakladovUsd: '0,0125',
    })
  })
})
