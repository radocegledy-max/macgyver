/**
 * Spoločný pomocník naplnenia 06 – 18 bez databázy: register (riadky, kódy, definície prejdú overením), vynechanie
 * krížových odkazov podľa ciest chýb overenia a riadky výstupu. Zápis do databázy a dvojprechod overuje
 * `pomocnik.db.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { MODULY } from '@/lib/moduly'
import { NAPLNENIE_TEST_08, NAPLNENIE_TEST_15, NAPLNENIE_TEST_16_ZLE, NAPLNENIE_TEST_17, ODPORUCANIE_Z_03, odkazyTestu } from '@/lib/testy/naplnenie'
import { menoModulu, overRegister, popisModulov, prazdnyVysledokModulu, vynechajOdkazy } from './pomocnik'
import { REGISTER_NAPLNENI } from './register'
import type { NaplnenieModulu } from './typy'

const riadok = (kod: string): NaplnenieModulu => ({ kod, definicia: () => NAPLNENIE_TEST_08.definicia(odkazyTestu()) })

describe('register naplnení 06 – 18', () => {
  it('každý modul najviac raz, iba známe kódy 06 – 18', () => {
    expect(() => overRegister(REGISTER_NAPLNENI)).not.toThrow()
    expect(() => overRegister([])).not.toThrow()
    expect(() => overRegister([riadok('okna'), riadok('mobiliar')])).not.toThrow()
    expect(() => overRegister([riadok('okna'), riadok('okna')])).toThrow('Register naplnení: konfigurátor 07 Okná je v registri dvakrát.')
    expect(() => overRegister([riadok('podlaha')])).toThrow('konfigurátor 05 Podlaha sa plní sám')
    expect(() => overRegister([riadok('stolarstvo')])).toThrow('Register naplnení: neznámy konfigurátor „stolarstvo“.')
  })

  it('definícia každého riadku registra patrí jeho modulu a prejde overením (vymyslené id položiek, bez zdrojov)', () => {
    for (const n of REGISTER_NAPLNENI) {
      const def = n.definicia(odkazyTestu([]))
      expect(def.modulKod, n.kod).toBe(n.kod)
      const o = overDefiniciu(def)
      expect(o.ok ? [] : o.chyby, n.kod).toEqual([])
      expect(MODULY.find((m) => m.kod === n.kod)?.cislo, n.kod).toBeGreaterThanOrEqual(6)
      // nová položka modulu má cenu s nákupom aj predajom a nie je v zozname dvakrát
      const nazvy = (n.novePolozky ?? []).map((p) => p.nazov.trim())
      expect(new Set(nazvy).size, n.kod).toBe(nazvy.length)
    }
  })

  it('meno modulu do výstupu: číslo na dve miesta a názov', () => {
    expect(menoModulu('okna')).toBe('07 Okná')
    expect(menoModulu('rezijne-naklady')).toBe('18 Režijné náklady')
    expect(menoModulu('nic')).toBe('nic')
  })
})

describe('testovacie naplnenia (lib/testy/naplnenie.ts)', () => {
  it('prejdú overením bez zdrojov; 16 nie (chyba v dátach definície)', () => {
    for (const n of [NAPLNENIE_TEST_08, NAPLNENIE_TEST_17, NAPLNENIE_TEST_15]) {
      const o = overDefiniciu(n.definicia(odkazyTestu()))
      expect(o.ok ? [] : o.chyby, n.kod).toEqual([])
    }
    expect(overDefiniciu(NAPLNENIE_TEST_16_ZLE.definicia(odkazyTestu())).ok).toBe(false)
  })

  it('kat(…) vráti null pre chýbajúcu položku a stále id pre ostatné (aj iný modul)', () => {
    const k = odkazyTestu()
    expect(k.kat('HÁČIKY')).toBe(k.kat(' HÁČIKY '))
    expect(k.kat('HÁČIKY', 'kovovyroba')).not.toBe(k.kat('HÁČIKY'))
    expect(k.kat('Neexistujúca položka A2')).toBeNull()
  })
})

describe('vynechanie krížových odkazov', () => {
  it('odporúčanie z iného konfigurátora podľa cesty chyby; odporúčanie bez neho a iné cesty ostanú neznáme', () => {
    const def = NAPLNENIE_TEST_08.definicia(odkazyTestu())
    const v = vynechajOdkazy(def, ['kroky.0.odporucania.1.zKonfiguratora', 'kroky.0.odporucania.1.zKonfiguratora.podmienka', 'kroky.0.dlazdice.2.mnozstvo', 'kroky.5.odporucania.0'])
    expect(v.vynechane).toEqual([`odporúčanie „${ODPORUCANIE_Z_03}“`])
    expect(v.nezname).toEqual(['kroky.0.dlazdice.2.mnozstvo', 'kroky.5.odporucania.0'])
    expect(v.definicia.kroky[0]!.odporucania.map((o) => o.dlazdica)).toEqual(['haciky', 'kotva'])
    // pôvodná definícia sa nemení
    expect(def.kroky[0]!.odporucania).toHaveLength(3)
  })

  it('prepojenie dlaždice: iba tej dlaždice, aj so štartom „podľa prepojenia“; dlaždica bez prepojenia = neznáma cesta', () => {
    const def = NAPLNENIE_TEST_17.definicia(odkazyTestu())
    const v = vynechajOdkazy(def, ['kroky.0.dlazdice.2.prepojenie', 'kroky.0.dlazdice.0.prepojenie'])
    expect(v.vynechane).toEqual(['prepojenie dlaždice „Konzola“ na konfigurátor 08 Kovovýroba'])
    expect(v.nezname).toEqual(['kroky.0.dlazdice.0.prepojenie'])
    const dl = v.definicia.kroky[0]!.dlazdice
    expect(dl.find((d) => d.id === 'konzola')!.prepojenie).toBeUndefined()
    expect(dl.find((d) => d.id === 'podlahovka')!.prepojenie?.modul).toBe('stavba-praca')
    expect(v.definicia.rychleStarty.map((r) => r.id)).toEqual(['jednotka'])
    expect(overDefiniciu(v.definicia).ok).toBe(true)
  })

  it('bez chýb nič nevynechá', () => {
    const def = NAPLNENIE_TEST_17.definicia(odkazyTestu())
    expect(vynechajOdkazy(def, [])).toEqual({ definicia: def, vynechane: [], nezname: [] })
  })
})

describe('výstup naplnenia', () => {
  it('riadok za modul, chýbajúce položky a vynechané odkazy; ceny firmy a značky iba keď sú', () => {
    expect(popisModulov({})).toEqual([])
    expect(
      popisModulov({
        okna: { ...prazdnyVysledokModulu(), novePolozky: 5, cenyPrikladu: 5, vlastnePrirazky: 5 },
        'baterie-sanita-obklad-dlazba-radiatory': {
          ...prazdnyVysledokModulu(),
          novePolozky: 11,
          cenyPrikladu: 9,
          cenyFirmy: 4,
          vlastnePrirazky: 36,
          doplneneMj: 1,
          znackySablon: 2,
          chybajucePolozky: [
            { modul: 'stavba-praca', nazov: 'Pokládka dlažby' },
            { modul: 'baterie-sanita-obklad-dlazba-radiatory', nazov: 'Mozaika' },
          ],
          vynechane: ['odporúčanie „V Stavbe – práca sa obkladá“'],
        },
      }),
    ).toEqual([
      'definícia konfigurátora 07 Okná: revízia 1 (nové položky cenníka: 5, ceny „príklad“: 5, vlastná prirážka položkám cenníka: 5, doplnené merné jednotky položkám cenníka: 0)',
      'definícia konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory: revízia 1 (nové položky cenníka: 11, ceny „príklad“: 9, ceny firmy: 4, vlastná prirážka položkám cenníka: 36, doplnené merné jednotky položkám cenníka: 1, šablóny miestností s novou značkou: 2)',
      'POZOR: konfigurátor 09 Batérie / sanita / obklad / dlažba / radiátory: položka cenníka „Pokládka dlažby“ v module 01 nie je – voľba alebo riadok ostali bez nej (doplňte ju v cenníku)',
      'POZOR: konfigurátor 09 Batérie / sanita / obklad / dlažba / radiátory: položka cenníka „Mozaika“ v module 09 nie je – voľba alebo riadok ostali bez nej (doplňte ju v cenníku)',
      'POZOR: konfigurátor 09 Batérie / sanita / obklad / dlažba / radiátory: vynechané (v konfigurátore, na ktorý odkazuje, nesedí) – odporúčanie „V Stavbe – práca sa obkladá“',
    ])
  })
})
