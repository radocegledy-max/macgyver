import { describe, expect, it } from 'vitest'
import { datumSchema, novaCenaSchema } from './vstupy'

/** Prvá hláška overenia (alebo null pri úspechu). */
const hlaska = (v: { success: boolean; error?: { issues: { message: string }[] } }) => (v.success ? null : (v.error?.issues[0]?.message ?? ''))

describe('dátumy vo vstupoch Správy', () => {
  it('dátum: D. M. RRRR aj RRRR-MM-DD; neexistujúci deň „Taký dátum neexistuje.“, iný tvar hláška o tvare', () => {
    expect(datumSchema.parse('1.3.2027')).toBe('2027-03-01')
    expect(hlaska(datumSchema.safeParse('31. 2. 2027'))).toBe('Taký dátum neexistuje.')
    expect(hlaska(datumSchema.safeParse('2027-02-30'))).toBe('Taký dátum neexistuje.')
    expect(hlaska(datumSchema.safeParse('3/1/2027'))).toBe('Dátum zadajte v tvare D. M. RRRR alebo RRRR-MM-DD, napríklad 1. 12. 2026.')
  })

  it('nová cena: platnosť od – neexistujúci deň a iný tvar majú vlastnú hlášku', () => {
    expect(novaCenaSchema.safeParse({ nakupMj: '10', platnostOd: '1. 3. 2027' }).success).toBe(true)
    expect(hlaska(novaCenaSchema.safeParse({ nakupMj: '10', platnostOd: '31.2.2027' }))).toBe('Taký dátum neexistuje.')
    expect(hlaska(novaCenaSchema.safeParse({ nakupMj: '10', platnostOd: 'zajtra' }))).toBe('Dátum platnosti zadajte v tvare D. M. RRRR, napríklad 1. 12. 2026.')
  })
})
