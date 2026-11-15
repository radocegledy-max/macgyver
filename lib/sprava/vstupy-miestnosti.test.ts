import { describe, expect, it } from 'vitest'
import { definiciaStavbaPraca } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator'
import type { SablonaMiestnosti } from './typy'
import {
  konstantaDoPola,
  novaSablonaMiestnostiSchema,
  poliaVypoctu,
  poliaZoSablony,
  PRAZDNA_SABLONA,
  vypocetMiestnostiFormularSchema,
  zmenySablonyMiestnostiFormularSchema,
  zmenyFormulara,
  znackaZTextu,
  znackyMiestnostiDefinicie,
  znackyNaVyber,
} from './vstupy-miestnosti'

/** Formulár šablóny miestností a výpočtu plôch v Správe (§7.3): validácia, zmenené polia, značky. */

const SABLONA: SablonaMiestnosti = {
  id: '00000000-0000-4000-8000-000000000001',
  kod: 'kupelna',
  nazov: 'Kúpeľňa',
  poradie: 5,
  aktivna: true,
  dlzka: '2.4',
  sirka: '1.8',
  dvere: 1,
  okna: 0,
  znacky: ['mokra', 'kupelna'],
  vNovejZakazke: false,
  verziaRiadku: 3,
  zmenene: { kedy: '2026-11-14T10:00:00.000Z', kto: null },
}

const nova = (z: Partial<typeof PRAZDNA_SABLONA>) => novaSablonaMiestnostiSchema.safeParse({ ...PRAZDNA_SABLONA, kod: '9.9', ...z })

describe('šablóna miestnosti – validácia', () => {
  it('rozmery po slovensky, prázdne = bez rozmeru; dvere a okná celé 0 – 99; značky bez opakovania', () => {
    const v = nova({ nazov: ' Šatník ', dlzka: '2,5', sirka: '', dvere: '2', okna: '0', znacky: ['izba', 'izba'], vNovejZakazke: true })
    expect(v.success && v.data).toEqual({ kod: '9.9', nazov: 'Šatník', dlzka: '2.5', sirka: null, dvere: 2, okna: 0, znacky: ['izba'], vNovejZakazke: true })
    expect(nova({ dvere: '' }).success && nova({ dvere: '' }).data?.dvere).toBe(0)
  })

  it('rozmery ≥ 0, dvere a okná 0 – 99 – hlášky pri poli', () => {
    const chyba = (z: Partial<typeof PRAZDNA_SABLONA>) => {
      const v = nova(z)
      return v.success ? null : { pole: v.error.issues[0]?.path[0], sprava: v.error.issues[0]?.message }
    }
    expect(chyba({ dlzka: '-1' })).toEqual({ pole: 'dlzka', sprava: 'Dĺžka musí byť nezáporné číslo v metroch, napríklad „3,40“; prázdne = bez rozmeru.' })
    expect(chyba({ sirka: 'abc' })?.pole).toBe('sirka')
    expect(chyba({ dvere: '100' })).toEqual({ pole: 'dvere', sprava: 'Počet dverí musí byť celé číslo od 0 do 99.' })
    expect(chyba({ okna: '1,5' })?.pole).toBe('okna')
    expect(chyba({ okna: '-1' })?.pole).toBe('okna')
    expect(chyba({ kod: ' ' })?.pole).toBe('kod')
    expect(chyba({ znacky: ['Mokrá'] })?.pole).toBe('znacky')
    expect(chyba({ znacky: Array.from({ length: 21 }, (_, i) => `z${i}`) })?.sprava).toBe('Miestnosť smie mať najviac 20 značiek.')
    expect(chyba({ dlzka: '0' })).toBeNull()
  })

  it('úprava: iba zmenené polia; prázdna zmena neplatí', () => {
    const polia = poliaZoSablony(SABLONA)
    expect(polia).toEqual({ kod: 'kupelna', nazov: 'Kúpeľňa', dlzka: '2,40', sirka: '1,80', dvere: '1', okna: '0', znacky: ['mokra', 'kupelna'], vNovejZakazke: false })
    expect(zmenyFormulara(polia, SABLONA)).toEqual({})
    expect(zmenyFormulara({ ...polia, dlzka: '2,6 ', znacky: ['mokra'], vNovejZakazke: true }, SABLONA)).toEqual({ dlzka: '2,6 ', znacky: ['mokra'], vNovejZakazke: true })
    const v = zmenySablonyMiestnostiFormularSchema.safeParse({ dlzka: '2,6 ', vNovejZakazke: true })
    expect(v.success && v.data).toEqual({ dlzka: '2.6', vNovejZakazke: true })
    expect(zmenySablonyMiestnostiFormularSchema.safeParse({}).success).toBe(false)
    expect(zmenySablonyMiestnostiFormularSchema.safeParse({ aktivna: false }).success).toBe(true)
    expect(poliaZoSablony({ ...SABLONA, dlzka: null, sirka: '2.375' })).toMatchObject({ dlzka: '', sirka: '2,375' })
  })
})

describe('značky', () => {
  it('vlastná značka: malé písmená bez diakritiky, oddelené „-“; prázdna → null', () => {
    expect(znackaZTextu('Šatník')).toBe('satnik')
    expect(znackaZTextu('  Pod strechou! ')).toBe('pod-strechou')
    expect(znackaZTextu('***')).toBeNull()
    expect(znackaZTextu('a'.repeat(50))).toHaveLength(40)
  })

  it('z definície 01: značky predvolených miestností, rýchlych štartov a návrhov (nie značky volieb)', () => {
    const def = definiciaStavbaPraca({ kat: () => null, nova: () => null })
    const z = znackyMiestnostiDefinicie(def)
    expect([...z].sort()).toEqual(['izba', 'kuchyna', 'kupelna', 'mokra', 'obyvacka', 'vonkajsia'])
  })

  it('na výber: z definícií aj zo šablón, zoradené', () => {
    const def: DefiniciaKonfiguratora = definiciaStavbaPraca({ kat: () => null, nova: () => null })
    expect(znackyNaVyber([def], [{ znacky: ['satnik', 'mokra'] }])).toEqual(['izba', 'kuchyna', 'kupelna', 'mokra', 'obyvacka', 'satnik', 'vonkajsia'])
    expect(znackyNaVyber([], [])).toEqual([])
  })
})

describe('výpočet plôch – formulár', () => {
  it('polia z Nastavení a späť; všetky povinné, nezáporné', () => {
    const polia = poliaVypoctu({ plochaDveri: '1.6', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.6' })
    expect(polia).toEqual({ plochaDveri: '1,6', plochaOkna: '1,8', sirkaDveri: '0,8', vyskaDveri: '2', vyskaMiestnosti: '2,6' })
    const v = vypocetMiestnostiFormularSchema.safeParse({ ...polia, plochaDveri: '1,75', vyskaMiestnosti: '2,8' })
    expect(v.success && v.data).toEqual({ plochaDveri: '1.75', plochaOkna: '1.8', sirkaDveri: '0.8', vyskaDveri: '2', vyskaMiestnosti: '2.8' })
    const zla = vypocetMiestnostiFormularSchema.safeParse({ ...polia, plochaOkna: '' })
    expect(zla.success ? null : zla.error.issues[0]).toMatchObject({ path: ['plochaOkna'], message: 'Plocha okna musí byť nezáporné číslo v m², napríklad „1,6“.' })
    expect(vypocetMiestnostiFormularSchema.safeParse({ ...polia, sirkaDveri: '-0,8' }).success).toBe(false)
    expect(konstantaDoPola('0.825')).toBe('0,825')
  })
})
