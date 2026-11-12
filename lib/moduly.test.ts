import { describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from './import'
import { citajSubor } from './testy/data'
import {
  MODULY,
  POPISY_MODULOV,
  SKUPINY,
  TRASY,
  bezPosunuDokumentu,
  cisloNaDveMiesta,
  jeTrasaPrekrytia,
  modulPodlaCisla,
  modulPodlaKodu,
  predvolenyPopis,
  skupina,
} from './moduly'

describe('katalóg modulov', () => {
  it('18 modulov s číslami 1–18 a jedinečnými kódmi (R19)', () => {
    expect(MODULY.map((m) => m.cislo)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
    expect(new Set(MODULY.map((m) => m.kod)).size).toBe(18)
    expect(MODULY.every((m) => /^[a-z0-9-]+$/.test(m.kod))).toBe(true)
  })

  it('skupiny obsahujú každý modul práve raz a sedia so skupinou modulu (Main:890–895)', () => {
    const vsetky = SKUPINY.flatMap((s) => s.moduly).sort((a, b) => a - b)
    expect(vsetky).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
    for (const s of SKUPINY) for (const c of s.moduly) expect(modulPodlaCisla(c)?.skupina).toBe(s.kluc)
  })

  it('vyhľadanie podľa kódu a čísla', () => {
    expect(modulPodlaKodu('okna')?.nazov).toBe('Okná')
    expect(modulPodlaKodu('neexistuje')).toBeUndefined()
    expect(modulPodlaCisla(9)?.nazov).toBe('Batérie / sanita / obklad / dlažba / radiátory')
    expect(skupina('interier').nazov).toBe('Interiér a vybavenie')
    expect(() => skupina('x' as never)).toThrow(RangeError)
  })

  it('pomocné funkcie trás', () => {
    expect(cisloNaDveMiesta(1)).toBe('01')
    expect(cisloNaDveMiesta(19)).toBe('19')
    expect(TRASY.modul('stavba-praca')).toBe('/modul/stavba-praca')
    expect(jeTrasaPrekrytia('/modul/okna')).toBe(true)
    expect(jeTrasaPrekrytia('/zhrnutie')).toBe(true)
    expect(jeTrasaPrekrytia('/')).toBe(false)
    expect(jeTrasaPrekrytia('/vymery')).toBe(false)
  })

  it('predvolené popisy dlaždíc: každý z 18 konfigurátorov má jednu krátku vetu (najviac dva riadky dlaždice)', () => {
    expect(Object.keys(POPISY_MODULOV).sort()).toEqual(MODULY.map((m) => m.kod).sort())
    for (const m of MODULY) {
      const p = predvolenyPopis(m.kod)
      expect(p, m.kod).toMatch(/^[A-ZÁČĎÉÍĽĹŇÓÔŔŠŤÚÝŽ].+\.$/)
      // 2 riadky × ~32 znakov pri najužšej dlaždici (5 stĺpcov pri 1 280 px)
      expect(p.length, m.kod).toBeLessThanOrEqual(64)
      expect(p, m.kod).not.toMatch(/[€%]/)
    }
    expect(predvolenyPopis('neexistuje')).toBe('')
  })

  it('dokument sa neposúva pri otvorení prekrytia a pri návrate z neho na rozcestník', () => {
    expect(bezPosunuDokumentu('/', '/zhrnutie')).toBe(true)
    expect(bezPosunuDokumentu('/vymery', '/modul/okna')).toBe(true)
    expect(bezPosunuDokumentu('/modul/okna', '/')).toBe(true)
    expect(bezPosunuDokumentu('/zhrnutie', '/')).toBe(true)
    expect(bezPosunuDokumentu('/vymery', '/')).toBe(false)
    expect(bezPosunuDokumentu('/', '/vymery')).toBe(false)
  })
})

describe('katalóg = moduly vzorovej zákazky z importéra', () => {
  it('kódy, názvy, čísla (poradie) a skupiny sa zhodujú s Excelom (R19)', async () => {
    const { rozpocet } = await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    const zImportu = [...rozpocet.moduly]
      .sort((a, b) => a.poradie - b.poradie)
      .map((m) => ({ cislo: m.poradie, kod: m.kod, nazov: m.nazov, skupina: m.skupina }))
    expect(zImportu).toEqual(MODULY.map((m) => ({ cislo: m.cislo, kod: m.kod, nazov: m.nazov, skupina: m.skupina })))
  })
})
