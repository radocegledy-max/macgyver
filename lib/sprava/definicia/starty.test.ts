import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { dopadNaStarty, dopadZmenyNaStarty, vetaDopaduNaStarty } from './starty'
import { miestoDlazdice, nahradDlazdicu, prepniSkrytie } from './upravy'

/**
 * Dopad zmeny dlaždice na rýchle štarty (kolo k21 A2): odobratá predvolená voľba a skrytá dlaždica sa vyhodnotia
 * jadrom štartov pred zmenou a po nej – veta vymenuje dotknuté štarty a čo budú robiť inak.
 */

const def = definicia01()
const K = { miestnosti: miestnostiVzoru(), vypocet: VYCHODZI_VYPOCET_MIESTNOSTI }
const dl = (d: DefiniciaKonfiguratora, id: string) => miestoDlazdice(d, id)?.dlazdica as Dlazdica

/** Definícia bez voľby `volba` parametra `parameter` dlaždice `id` (ako ✕ pri voľbe v editore). */
function bezVolby(d: DefiniciaKonfiguratora, id: string, parameter: string, volba: string): DefiniciaKonfiguratora {
  const x = dl(d, id)
  return nahradDlazdicu(d, {
    ...x,
    parametre: x.parametre.map((p) => (p.id === parameter && 'volby' in p ? ({ ...p, volby: (p.volby as ParameterCeny['volby']).filter((v) => v.id !== volba), predvolena: p.predvolena === volba ? null : p.predvolena } as ParameterCeny) : p)),
  })
}

describe('dopad zmeny dlaždice na rýchle štarty', () => {
  it('odobratá predvolená voľba: štarty, ktoré dlaždicu berú bez voľby, dajú prvú zvyšnú', () => {
    const po = bezVolby(def, 'plavajuca', 'typ', 'lam')
    const d = dopadNaStarty(def, po, 'plavajuca', K, 'typ')
    expect(d).toEqual({
      prestanu: [],
      zacnu: [],
      volby: [
        { start: 'Kompletná rekonštrukcia bytu', volby: ['Vinyl'] },
        { start: 'Maľovanie a podlahy', volby: ['Vinyl'] },
      ],
    })
    expect(vetaDopaduNaStarty(d)).toBe('Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju budú pridávať s voľbou Vinyl.')
  })

  it('voľba, ktorá nie je predvolená, ani voľba, ktorú štart menuje výslovne, štarty nezmení (tú stráži overenie)', () => {
    expect(vetaDopaduNaStarty(dopadNaStarty(def, bezVolby(def, 'plavajuca', 'typ', 'drev'), 'plavajuca', K, 'typ'))).toBeNull()
    // „Farebná“ menuje štart výslovne (druhý výskyt Maľby) – prvý výskyt ostáva Biela
    expect(vetaDopaduNaStarty(dopadNaStarty(def, bezVolby(def, 'malba', 'farba', 'far'), 'malba', K, 'farba'))).toBeNull()
  })

  it('skrytie dlaždice: štarty, ktoré ju pridávali, ju prestanú pridávať; zobrazenie ju vráti', () => {
    const skryta = prepniSkrytie(def, 'zakryvanie')
    const d = dopadNaStarty(def, skryta, 'zakryvanie', K)
    expect(d.prestanu).toEqual(['Kompletná rekonštrukcia bytu', 'Maľovanie a podlahy'])
    expect(vetaDopaduNaStarty(d)).toBe('Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju prestanú pridávať.')
    const spat = dopadNaStarty(skryta, def, 'zakryvanie', K)
    expect(spat.zacnu).toEqual(['Kompletná rekonštrukcia bytu', 'Maľovanie a podlahy'])
    expect(vetaDopaduNaStarty(spat)).toBe('Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“ ju budú znova pridávať.')
    // jeden štart: jednotné číslo
    expect(vetaDopaduNaStarty(dopadNaStarty(def, prepniSkrytie(def, 'otvory'), 'otvory', K))).toBe('Rýchly štart „Kúpeľňa“ ju prestane pridávať.')
    // dlaždica, ktorú žiadny štart nemá, nič nemení
    expect(vetaDopaduNaStarty(dopadNaStarty(def, prepniSkrytie(def, 'priecky'), 'priecky', K))).toBeNull()
  })

  it('posledná voľba preč = bez voľby, rôzne voľby po zmene sa povedia zvlášť', () => {
    expect(vetaDopaduNaStarty({ prestanu: [], zacnu: [], volby: [{ start: 'A', volby: [] }] })).toBe('Rýchly štart „A“ ju bude pridávať bez voľby.')
    expect(
      vetaDopaduNaStarty({
        prestanu: ['C'],
        zacnu: [],
        volby: [
          { start: 'A', volby: ['Vinyl', 'Drevená'] },
          { start: 'B', volby: ['Vinyl'] },
        ],
      }),
    ).toBe('Rýchly štart „C“ ju prestane pridávať. Rýchly štart „A“ ju bude pridávať s voľbami Vinyl a Drevená. Rýchly štart „B“ ju bude pridávať s voľbou Vinyl.')
  })

  it('nad šablónou miestností editora – ten istý výsledok ako karty štartov', () => {
    const sablona = miestnostiVzoru().map((m) => ({ id: m.kod, kod: m.kod, nazov: m.nazov, poradie: m.poradie, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: m.znacky, vNovejZakazke: false }))
    const d = dopadZmenyNaStarty(def, bezVolby(def, 'plavajuca', 'typ', 'lam'), 'plavajuca', { sablonaMiestnosti: sablona, vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, ine: [] }, 'typ')
    expect(d.volby.map((x) => x.start)).toEqual(['Kompletná rekonštrukcia bytu', 'Maľovanie a podlahy'])
  })
})
