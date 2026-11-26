import { describe, expect, it } from 'vitest'
import { vetaNezahrnutych } from './UlozenieSkriptu'

/** Veta pri „Uložiť zákazku ako skript“ o tom, čo skript nezopakuje (kolo k14: veci ich rečou). */
describe('veta o tom, čo sa do skriptu nedostane', () => {
  const nazov = (k: string) => ({ 'stavba-praca': 'Stavba – práca', zdravotechnika: 'Zdravotechnika' })[k] ?? k
  const veta = (...a: Parameters<typeof vetaNezahrnutych>) => vetaNezahrnutych(...a)?.replace(/[\u00a0\u202f]/g, ' ') ?? null
  const n = (x: Partial<Parameters<typeof vetaNezahrnutych>[0][number]>) => ({ modul: 'stavba-praca', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, ...x })

  it('práce 01 ako doteraz; veci 03: ručné rozmiestnenie – skript dá kusy na predvolené miesto; nič → null', () => {
    expect(veta([n({ upravy: 2 })], nazov)).toBe('Do skriptu sa nedostanú ručné úpravy pri 2 prácach (vybrané miestnosti, vlastné množstvo alebo prepnuté súčasti – skript použije predvolené).')
    expect(veta([n({ modul: 'zdravotechnika', upravy: 1, upravyVeci: 1 })], nazov)).toBe(
      'Do skriptu sa nedostanú ručné rozmiestnenie pri 1 veci (kusy v iných miestnostiach alebo prepnuté riadky – skript dá kusy na predvolené miesto s predvolenými riadkami).',
    )
    expect(veta([n({ upravy: 1 }), n({ modul: 'zdravotechnika', upravy: 2, upravyVeci: 2 })], nazov)).toContain('ručné úpravy pri 1 práci (')
    expect(veta([n({ upravy: 1 }), n({ modul: 'zdravotechnika', upravy: 2, upravyVeci: 2 })], nazov)).toContain(' a ručné rozmiestnenie pri 2 veciach (')
    expect(veta([n({})], nazov)).toBeNull()
  })
})
