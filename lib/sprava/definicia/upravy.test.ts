import { describe, expect, it } from 'vitest'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterPriplatku } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, idKatalogu01 } from '@/lib/testy/konfigurator'
import { chybyDefinicie, textChyby } from './chyby'
import {
  idZNazvu,
  miestoDlazdice,
  nahradDlazdicu,
  nahradParameter,
  novaDlazdica,
  novaVolba,
  novyKrok,
  novyParameter,
  novyRychlyStart,
  odkazyNa,
  odstranDlazdicu,
  prepniSkrytie,
  odstranKrok,
  posunDlazdicu,
  posunKrok,
  posunVZozname,
  pridajDlazdicu,
  pridajKrok,
  pridajVolbu,
  presunDlazdicuDoKroku,
  vsetkyDlazdice,
  zmenTypParametra,
  znackaZTextu,
} from './upravy'

const def = definicia01()
const dlazba = () => miestoDlazdice(def, 'dlazba')?.dlazdica as Dlazdica
const parameter = <T>(dl: Dlazdica, id: string) => dl.parametre.find((p) => p.id === id) as T

describe('id a značky', () => {
  it('id z názvu bez diakritiky, camelCase, jedinečné; začína písmenom', () => {
    expect(idZNazvu('Nová dlažba', [])).toBe('novaDlazba')
    expect(idZNazvu('Nová dlažba', ['novaDlazba'])).toBe('novaDlazba2')
    expect(idZNazvu('90 × 90', [], 'f')).toBe('f90X90')
    expect(idZNazvu('***', [], 'v')).toBe('v')
    expect(idZNazvu('a'.repeat(80), []).length).toBeLessThanOrEqual(60)
  })

  it('značka z textu: malé písmená bez diakritiky a pomlčky', () => {
    expect(znackaZTextu('Mokrá miestnosť')).toBe('mokra-miestnost')
    expect(znackaZTextu('  ')).toBeNull()
  })
})

describe('úpravy definície 01 ostávajú platné', () => {
  it('pridanie voľby 90 × 90 s položkou cenníka do formátu dlažby', () => {
    const dl = dlazba()
    const f = parameter<ParameterCeny>(dl, 'format')
    const v = { ...novaVolba(f, '90 × 90'), katalog: idKatalogu01('Pokládka dlažby – formát do 90 cm'), rozmer: { a: '90', b: '90' } }
    const nova = nahradDlazdicu(def, nahradParameter(dl, pridajVolbu(f, v as ParameterCeny['volby'][number])))
    expect(overDefiniciu(nova).ok).toBe(true)
    const f2 = parameter<ParameterCeny>(miestoDlazdice(nova, 'dlazba')!.dlazdica, 'format')
    expect(f2.volby.map((x) => x.nazov)).toContain('90 × 90')
    expect(f2.volby.at(-1)).toMatchObject({ katalog: idKatalogu01('Pokládka dlažby – formát do 90 cm'), rozmer: { a: '90', b: '90' } })
    // pôvodná definícia sa nezmenila
    expect(parameter<ParameterCeny>(dlazba(), 'format').volby).toHaveLength(5)
  })

  it('zmena príplatku Diagonálne na 20 %', () => {
    const dl = dlazba()
    const k = parameter<ParameterPriplatku>(dl, 'klad')
    const nova = nahradDlazdicu(def, nahradParameter(dl, { ...k, volby: k.volby.map((v) => (v.id === 'diag' ? { ...v, percento: '20' } : v)) }))
    expect(overDefiniciu(nova).ok).toBe(true)
    expect(parameter<ParameterPriplatku>(miestoDlazdice(nova, 'dlazba')!.dlazdica, 'klad').volby.find((v) => v.id === 'diag')?.percento).toBe('20')
  })

  it('zmena pásma: hranica pod predošlou je chyba so zrozumiteľnou hláškou a miestom', () => {
    const dl = dlazba()
    const f = parameter<ParameterCeny>(dl, 'format')
    const pasma = f.pravidlo!.pasma.map((p, i) => (i === 1 ? { ...p, do: '20' } : p))
    const zla = nahradDlazdicu(def, nahradParameter(dl, { ...f, pravidlo: { ...f.pravidlo!, pasma } }))
    const ch = chybyDefinicie(zla, def)
    expect(ch).toHaveLength(1)
    expect(ch[0]).toMatchObject({ dlazdica: 'dlazba', cast: 'parametre', krok: 'podlahy' })
    expect(textChyby(ch[0]!)).toBe('Podlahy › Dlažba › parameter Formát: Pásma musia ísť vzostupne.')
    // posledné pásmo bez „nad“
    const bezNad = nahradDlazdicu(def, nahradParameter(dl, { ...f, pravidlo: { ...f.pravidlo!, pasma: f.pravidlo!.pasma.slice(0, -1) } }))
    expect(chybyDefinicie(bezNad, def).map((c) => c.sprava)).toEqual(['Posledné pásmo musí byť „nad“ (bez hornej hranice).'])
  })

  it('skrytie dlaždice: príznak tam a späť (bez príznaku = zobrazená), odkazy ostávajú platné', () => {
    const skryta = prepniSkrytie(def, 'kontajner')
    expect(miestoDlazdice(skryta, 'kontajner')?.dlazdica.skryta).toBe(true)
    expect(chybyDefinicie(skryta, def)).toEqual([])
    const zobrazena = prepniSkrytie(skryta, 'kontajner')
    expect('skryta' in (miestoDlazdice(zobrazena, 'kontajner')?.dlazdica ?? {})).toBe(false)
    expect(zobrazena).toEqual(def)
  })

  it('odstránenie dlaždice, na ktorú odkazuje odporúčanie: chyba overenia názvami, nie id', () => {
    expect(odkazyNa(def, 'kontajner')).toEqual(['odporúčanie v kroku Búranie', 'rýchly štart Kompletná rekonštrukcia bytu', 'rýchly štart Kúpeľňa'])
    const bez = odstranDlazdicu(def, 'kontajner')
    expect(miestoDlazdice(bez, 'kontajner')).toBeNull()
    const ch = chybyDefinicie(bez, def)
    const texty = ch.map(textChyby)
    expect(texty).toContain('Búranie › odporúčanie 1: Odporúčanie odkazuje na dlaždicu „Kontajner na odpad“, ktorá v konfigurátore už nie je.')
    expect(texty.some((t) => t.startsWith('rýchly štart Kompletná rekonštrukcia bytu: Rýchly štart odkazuje na dlaždicu „Kontajner na odpad“'))).toBe(true)
    // nikde id dlaždice
    expect(texty.join(' ')).not.toMatch(/„kontajner“/)
  })

  it('odstránenie voľby, ktorá je predvolená, hlási neznámu predvolenú voľbu názvom parametra', () => {
    const dl = dlazba()
    const f = parameter<ParameterCeny>(dl, 'format')
    const zla = nahradDlazdicu(def, nahradParameter(dl, { ...f, volby: f.volby.filter((v) => v.id !== 'f60x60') }))
    expect(chybyDefinicie(zla, def).map((c) => c.sprava)).toEqual(['Predvolená voľba „60 × 60“ v parametri nie je.'])
  })

  it('nová dlaždica, krok a rýchly štart prejdú overením; krok bez dlaždíc sa dá odstrániť', () => {
    const krok = novyKrok(def, 'Elektrina', 'Ostatné práce')
    const sKrokom = pridajKrok(def, krok)
    const dl = novaDlazdica(sKrokom, 'Zásuvka')
    const s = pridajDlazdicu(sKrokom, krok.id, 'dlazdice', dl)
    const sStartom = { ...s, rychleStarty: [...s.rychleStarty, { ...novyRychlyStart(s, 'Iba elektrina'), vyskyty: [{ dlazdica: dl.id, miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne' as const, hodnota: '4' } }] }] }
    expect(chybyDefinicie(sStartom)).toEqual([])
    expect(miestoDlazdice(s, dl.id)).toMatchObject({ krok: { id: krok.id }, kde: 'dlazdice', index: 0 })
    expect(odstranKrok(sKrokom, krok.id).kroky).toHaveLength(def.kroky.length)
  })

  it('nová dlaždica do detailov kroku bez detailov ich založí s podmienkou na krok', () => {
    const dl = novaDlazdica(def, 'Lišta')
    const s = pridajDlazdicu(def, 'podlahy', 'detaily', dl)
    expect(s.kroky.find((k) => k.id === 'podlahy')?.detaily).toMatchObject({ podmienka: { krok: 'podlahy' }, dlazdice: [{ id: dl.id }] })
    expect(chybyDefinicie(s)).toEqual([])
  })

  it('poradie krokov a dlaždíc; na okraji null; presun do iného kroku', () => {
    const p = posunKrok(def, 'dvere', -1)!
    expect(p.kroky.map((k) => k.id).slice(1, 3)).toEqual(['dvere', 'murovanie'])
    expect(posunKrok(def, def.kroky[0]!.id, -1)).toBeNull()
    const d = posunDlazdicu(def, 'omietka', -1)!
    expect(d.kroky[0]!.dlazdice.map((x) => x.id).slice(0, 2)).toEqual(['omietka', 'priecky'])
    expect(posunDlazdicu(def, 'priecky', -1)).toBeNull()
    expect(posunVZozname([1, 2, 3], 2, 1)).toBeNull()
    const presun = presunDlazdicuDoKroku(def, 'vesiak', 'buranie')
    expect(miestoDlazdice(presun, 'vesiak')?.krok.id).toBe('buranie')
    expect(vsetkyDlazdice(presun)).toHaveLength(vsetkyDlazdice(def).length)
    expect(presunDlazdicuDoKroku(def, 'neznama', 'buranie')).toBe(def)
  })
})

describe('parametre', () => {
  const dl = dlazba()
  it('nový parameter každého typu prejde overením', () => {
    for (const typ of ['cena', 'priplatok', 'vyska', 'info', 'prepinac', 'cislo', 'text', 'farba'] as const) {
      const p = novyParameter(dl, typ, 'Nový')
      const d: DefiniciaKonfiguratora = nahradDlazdicu(def, { ...dl, parametre: [...dl.parametre, p] })
      expect(chybyDefinicie(d), typ).toEqual([])
      expect(p.id).not.toBe('format')
    }
  })

  it('zmena typu prenesie voľby (s predvolenými vlastnosťami), bez volieb ich zahodí', () => {
    const k = parameter<ParameterPriplatku>(dl, 'klad')
    const ako = zmenTypParametra(k, 'info', dl)
    expect(ako).toMatchObject({ id: 'klad', nazov: 'Kladenie', typ: 'info', predvolena: 'rovno' })
    expect('volby' in ako && ako.volby.map((v) => v.id)).toEqual(['rovno', 'vazba', 'diag'])
    const cena = zmenTypParametra(k, 'cena', dl)
    expect('volby' in cena && cena.volby[0]).toMatchObject({ katalog: null, rozmer: null })
    expect(zmenTypParametra(k, 'prepinac', dl)).toMatchObject({ typ: 'prepinac', id: 'klad' })
    expect(zmenTypParametra(k, 'priplatok', dl)).toBe(k)
    const vyska = zmenTypParametra(k, 'vyska', dl)
    expect('volby' in vyska && vyska.volby[0]).toMatchObject({ vyska: null })
  })

  it('nová voľba každého typu parametra', () => {
    expect(novaVolba(parameter<ParameterCeny>(dl, 'format'), '90 × 90')).toMatchObject({ nazov: '90 × 90', katalog: null, rozmer: null })
    expect(novaVolba(parameter<ParameterPriplatku>(dl, 'klad'), 'Rybia kosť')).toMatchObject({ id: 'rybiaKost', percento: '0' })
  })
})
