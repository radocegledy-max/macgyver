import { describe, expect, it } from 'vitest'
import {
  aiSchema,
  chybajuceUdajeFirmy,
  poliaAi,
  poliaRozpoctov,
  prvaChybaVstupu,
  rozpoctySchema,
  udajeFirmySchema,
  type NastaveniaAplikacie,
} from './vstupy'

const NB = ' '

const N: NastaveniaAplikacie = {
  firma: { nazov: '', adresa: '', ico: '', dic: '', icDph: '' },
  logo: null,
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

describe('údaje firmy', () => {
  it('prázdne polia sú platné (v PDF ostane zástupný text)', () => {
    expect(udajeFirmySchema.parse({ nazov: ' ', adresa: '', ico: '', dic: '', icDph: '' })).toEqual({ nazov: '', adresa: '', ico: '', dic: '', icDph: '' })
  })

  it('normalizuje medzery, riadky adresy a kód krajiny', () => {
    expect(
      udajeFirmySchema.parse({
        nazov: '  MacGuyver s. r. o. ',
        adresa: ' Hlavná 1 \r\n\n  811 01 Bratislava ',
        ico: '12 345 678',
        dic: `20${NB}2012 3456`,
        icDph: 'sk 2020123456',
      }),
    ).toEqual({ nazov: 'MacGuyver s. r. o.', adresa: 'Hlavná 1\n811 01 Bratislava', ico: '12345678', dic: '2020123456', icDph: 'SK2020123456' })
  })

  it('zrozumiteľné hlášky pri neplatnom IČO, DIČ, IČ DPH a dlhom názve', () => {
    const z = { nazov: '', adresa: '', ico: '', dic: '', icDph: '' }
    expect(chyba(udajeFirmySchema, { ...z, ico: '12a45678' })).toBe('IČO má 6 až 8 číslic, napríklad 12345678.')
    expect(chyba(udajeFirmySchema, { ...z, dic: '123' })).toBe('DIČ má 10 číslic, napríklad 2012345678.')
    expect(chyba(udajeFirmySchema, { ...z, icDph: '2020123456' })).toBe('IČ DPH zadajte s kódom krajiny, napríklad SK2012345678.')
    expect(chyba(udajeFirmySchema, { ...z, nazov: 'x'.repeat(201) })).toBe('Názov firmy je príliš dlhý (najviac 200 znakov).')
    expect(udajeFirmySchema.safeParse({ ...z, iny: 'x' }).success).toBe(false)
  })

  it('chýbajúce údaje = zástupné texty, ktoré ostanú v PDF', () => {
    expect(chybajuceUdajeFirmy(N)).toEqual(['[LOGO FIRMY]', '[NÁZOV FIRMY]', '[ADRESA FIRMY]', '[IČO]', '[DIČ]', '[IČ DPH]'])
    expect(
      chybajuceUdajeFirmy({
        firma: { nazov: 'Firma', adresa: 'Adresa', ico: '12345678', dic: '', icDph: 'SK1' },
        logo: { typ: 'image/png', base64: 'AA==', bajtov: 1 },
      }),
    ).toEqual(['[DIČ]'])
  })
})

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
