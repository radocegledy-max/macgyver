import { describe, expect, it } from 'vitest'
import { vetaNezahrnutych } from './UlozenieSkriptu'

/** Veta pri „Uložiť zákazku ako skript“ o tom, čo skript nezopakuje (kolo k14: veci ich rečou). */
describe('veta o tom, čo sa do skriptu nedostane', () => {
  const nazov = (k: string) => ({ 'stavba-praca': 'Stavba – práca', zdravotechnika: 'Zdravotechnika' })[k] ?? k
  const veta = (...a: Parameters<typeof vetaNezahrnutych>) => vetaNezahrnutych(...a)?.replace(/[\u00a0\u202f]/g, ' ') ?? null
  const n = (x: Partial<Parameters<typeof vetaNezahrnutych>[0][number]>) => ({ modul: 'stavba-praca', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, ...x })

  it('práce 01 ako doteraz; veci 03: ručné úpravy (prepnuté riadky, kusy mimo miestností) – skript dá predvolené; nič → null', () => {
    expect(veta([n({ upravy: 2 })], nazov)).toBe('Do skriptu sa nedostanú ručné úpravy pri 2 prácach (vybrané miestnosti, vlastné množstvo alebo prepnuté súčasti – skript použije predvolené).')
    // kolo k22 (A1): kusy po miestnostiach skript nesie – medzi úpravami vecí ostávajú prepnuté riadky a kusy bez miestnosti
    expect(veta([n({ modul: 'zdravotechnika', upravy: 1, upravyVeci: 1 })], nazov)).toBe(
      'Do skriptu sa nedostanú ručné úpravy pri 1 veci (prepnuté riadky alebo kusy mimo miestností – skript dá predvolené riadky a kusy na predvolené miesto).',
    )
    expect(veta([n({ upravy: 1 }), n({ modul: 'zdravotechnika', upravy: 2, upravyVeci: 2 })], nazov)).toContain('ručné úpravy pri 1 práci (')
    expect(veta([n({ upravy: 1 }), n({ modul: 'zdravotechnika', upravy: 2, upravyVeci: 2 })], nazov)).toContain(' a ručné úpravy pri 2 veciach (')
    expect(veta([n({})], nazov)).toBeNull()
  })

  it('kolo k22 (A1): kusy vecí po miestnostiach – skript ich dá podľa názvu alebo druhu miestnosti, čo nemá kam, povie', () => {
    expect(veta([n({ modul: 'zdravotechnika', miestaVeci: 2 })], nazov)).toBe('Kusy 2 vecí po miestnostiach dá skript v inej zákazke do miestností s rovnakým názvom alebo druhom – čo tam nebude, vynechá a povie to.')
    expect(veta([n({ upravy: 1 }), n({ modul: 'zdravotechnika', miestaVeci: 1 })], nazov)).toMatch(/prácach|práci \(.*\)\. Kusy 1 veci po miestnostiach/)
  })
})
