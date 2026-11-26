import { describe, expect, it } from 'vitest'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterPriplatku, ParameterRezervy, PravidloSpotreby } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, idKatalogu01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { chybyDefinicie, textChyby } from './chyby'
import {
  akuzativ,
  bezPoli,
  bezSkupiny,
  idZNazvu,
  jeVariant,
  naSkupinu,
  nastavPolozkuVariantu,
  nastavSpotrebuVolby,
  nazovSkupiny,
  novaDlazdicaZPrace,
  novaRezerva,
  novyRiadokMaterialu,
  priponaRiadku,
  riadkyVariantu,
  sablonaRiadkuMaterialu,
  ulozSpotrebuDoDefinicie,
  volbaRezervy,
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

describe('materiál k práci', () => {
  const def02 = definicia02()
  const zdroje = { 'stavba-praca': def }
  const praca = (id: string) => miestoDlazdice(def, id)!.dlazdica
  const skupina = (id: string) => miestoDlazdice(def02, id)!.dlazdica
  const platna = (d: DefiniciaKonfiguratora) => {
    const v = overDefiniciu(d, { zdroje })
    if (!v.ok) throw new Error(JSON.stringify(v.chyby))
  }

  it('názov skupiny vo štvrtom páde: „Materiál na plávajúcu podlahu“', () => {
    expect(['Stará omietka', 'Plávajúca podlaha', 'Výmena okna', 'Maľba', 'Nivelizácia', 'Obklad stien', 'Nové priečky', 'SDK podhľad', 'Kúpeľňa', 'Biela'].map(akuzativ)).toEqual([
      'starú omietku',
      'plávajúcu podlahu',
      'výmenu okna',
      'maľbu',
      'nivelizáciu',
      'obklad stien',
      'nové priečky',
      'SDK podhľad',
      'kúpeľňu',
      'bielu',
    ])
    expect(nazovSkupiny(praca('plavajuca'))).toBe('Materiál na plávajúcu podlahu')
    expect(priponaRiadku(praca('obklad'))).toBe(' – obklad stien')
    expect(priponaRiadku({ nazov: 'SDK strop' })).toBe(' – SDK strop')
    expect(sablonaRiadkuMaterialu(praca('dlazba'))).toEqual([{ material: true }, ' – dlažba'])
  })

  it('nová skupina k práci zdroja: názov, ikona a MJ práce, rezerva 10 %, bez ceny hlavného riadku; s riadkom prejde overením', () => {
    const dl = novaDlazdicaZPrace(def02, 'stavba-praca', praca('plavajuca'))
    expect(dl).toMatchObject({ nazov: 'Materiál na plávajúcu podlahu', ikona: 'parkety', mj: 'm²', mnozstvo: { druh: 'zPrace', modul: 'stavba-praca', dlazdica: 'plavajuca', ak: null }, cena: { druh: 'ziadna' }, opakovanie: null })
    expect(dl.parametre).toEqual([novaRezerva({ parametre: [] })])
    expect((dl.parametre[0] as ParameterRezervy).predvolena).toBe('r10')
    const s = novyRiadokMaterialu(dl, 'Podložka', praca('plavajuca'))
    expect(s).toMatchObject({ nazov: 'Podložka', mj: 'ks', nazovRiadku: [{ material: true }, ' – plávajúca podlaha'], mnozstvo: { druh: 'spotreba', rezerva: true, balenie: null, jednotka: 'ks' } })
    platna(pridajDlazdicu(def02, 'podlahy', 'dlazdice', { ...dl, sucasti: [s] }))
    expect(novyRiadokMaterialu(dl, 'X', null).nazovRiadku).toEqual(['X'])
  })

  it('prepnutie na materiál k práci a späť: automatický názov a ikona, ktoré Admin nezmenil; podmienka sa pri inej práci zruší', () => {
    const nova = novaDlazdica(def02, 'Nová práca')
    const a = naSkupinu(nova, 'stavba-praca', praca('obklad'), null)
    expect(a).toMatchObject({ nazov: 'Materiál na obklad stien', ikona: 'obklad', mj: 'm²', nazovHlavnej: 'Materiál', nazovRiadku: ['Materiál na obklad stien'] })
    expect(a.parametre.map((p) => p.typ)).toEqual(['rezerva'])
    const sAk = { ...a, mnozstvo: { ...(a.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'zPrace' }>), ak: { parameter: 'format', je: ['moz'] } } }
    expect(naSkupinu(sAk, 'stavba-praca', praca('obklad'), praca('obklad')).mnozstvo).toMatchObject({ ak: { parameter: 'format', je: ['moz'] } })
    const b = naSkupinu(sAk, 'stavba-praca', praca('dlazba'), praca('obklad'))
    expect(b).toMatchObject({ nazov: 'Materiál na dlažbu', ikona: 'dlazba', mnozstvo: { dlazdica: 'dlazba', ak: null } })
    expect(b.parametre.filter((p) => p.typ === 'rezerva')).toHaveLength(1)
    const premenovana = naSkupinu({ ...b, nazov: 'Lepidlá', ikona: 'stierka' }, 'stavba-praca', praca('malba'), praca('dlazba'))
    expect(premenovana).toMatchObject({ nazov: 'Lepidlá', ikona: 'stierka', mj: 'm²' })
    // z obyčajnej dlaždice: polia, ktoré skupina nemá, sa vynulujú
    const zDlazby = naSkupinu(praca('dlazba'), 'stavba-praca', praca('obklad'), null)
    expect(zDlazby).toMatchObject({ cena: { druh: 'ziadna' }, skupinaMiestnosti: null, odpocty: [], opakovanie: null, nazov: 'Dlažba' })
    // späť: bez rezervy, spotreby, podmienok, značiek a názvu materiálu
    const obklad = skupina('matObklad')
    const spat = bezSkupiny(obklad)
    expect(spat.parametre.map((p) => p.typ)).toEqual(['cena'])
    expect((spat.parametre[0] as ParameterCeny).vlastna).toBeNull()
    expect(spat.sucasti.every((s) => s.mnozstvo.druh === 'hlavne' && !('ak' in s) && !('znacky' in s))).toBe(true)
    expect(spat.sucasti[0]!.nazovRiadku).toEqual([' – obklad stien'])
    expect(bezSkupiny({ ...obklad, sucasti: [{ ...obklad.sucasti[0]!, nazovRiadku: [{ material: true }] }] }).sucasti[0]!.nazovRiadku).toEqual(['Lepidlo na obklad'])
  })

  it('rezerva: voľby v %, nová voľba s názvom z percenta (0 % neutrálna), zmena typu dá percentá', () => {
    const r = novaRezerva({ parametre: [{ id: 'rezerva' } as ParameterRezervy] })
    expect(r.id).toBe('rezerva2')
    expect(r.volby.map((v) => [v.nazov, v.percento, v.neutralna])).toEqual([
      ['0 %', '0', true],
      ['5 %', '5', false],
      ['10 %', '10', false],
      ['15 %', '15', false],
    ])
    expect(volbaRezervy(r, '12.5')).toMatchObject({ nazov: '12,5 %', percento: '12.5', neutralna: false })
    expect(volbaRezervy(r, '0').neutralna).toBe(true)
    expect(volbaRezervy(r, '5').id).not.toBe('r5')
    expect(novyParameter(skupina('matObklad'), 'rezerva', 'Rezerva').typ).toBe('rezerva')
    const zInfo = zmenTypParametra({ id: 'x', nazov: 'X', podmienka: null, typ: 'info', volby: [{ id: 'a', nazov: 'A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }], predvolena: 'a' }, 'rezerva', skupina('matObklad'))
    expect(zInfo).toMatchObject({ typ: 'rezerva', volby: [{ id: 'a', percento: '0' }], predvolena: 'a' })
  })

  it('variant: spotreba a balenie pri voľbe, riadky variantu, položka variantu v cene riadkov', () => {
    const obklad = skupina('matObklad')
    const p = obklad.parametre.find((x) => x.id === 'lepidlo') as ParameterCeny
    expect(jeVariant(obklad, p)).toBe(true)
    expect(jeVariant(praca('dlazba'), praca('dlazba').parametre[0]!)).toBe(false)
    expect(riadkyVariantu(obklad, 'lepidlo').map((s) => s.id)).toEqual(['lepidlo'])
    const n = nastavSpotrebuVolby(p, 'flex', { spotreba: '6', balenie: '20' })
    expect(n.volby.find((v) => v.id === 'flex')).toMatchObject({ spotreba: '6', balenie: '20' })
    const bez = nastavSpotrebuVolby(n, 'flex', { balenie: null })
    expect(bez.volby.find((v) => v.id === 'flex')).toMatchObject({ spotreba: '6' })
    expect(bez.volby.find((v) => v.id === 'flex')).not.toHaveProperty('balenie')
    expect(nastavSpotrebuVolby(p, 'stan', {}).volby).toEqual(p.volby)
    const s = nastavPolozkuVariantu(obklad, 'lepidlo', 'stan', '00000000-0000-4000-8000-000000000001')
    expect(s.sucasti[0]!.cena).toMatchObject({ volby: { stan: '00000000-0000-4000-8000-000000000001' } })
    expect(s.sucasti.slice(1)).toEqual(obklad.sucasti.slice(1))
    expect(bezPoli({ a: 1, b: 2, c: 3 }, 'a', 'c')).toEqual({ b: 2 })
  })

  it('„Ako sa to ráta“ do Správy: bez variantu do pravidla riadku, s variantom do voľby; inak ľudská veta', () => {
    const pen = ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'pen', variant: null, spotreba: '0.2', balenie: '10' })
    expect('definicia' in pen && skupina2(pen.definicia, 'matObklad').sucasti.find((s) => s.id === 'pen')!.mnozstvo).toMatchObject({ spotreba: '0.2', balenie: '10' })
    const iba = ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'pen', variant: null, spotreba: null, balenie: '10' })
    expect('definicia' in iba && skupina2(iba.definicia, 'matObklad').sucasti.find((s) => s.id === 'pen')!.mnozstvo).toMatchObject({ spotreba: '0.15', balenie: '10' })
    const flex = ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'lepidlo', variant: 'flex', spotreba: '6', balenie: null })
    expect('definicia' in flex).toBe(true)
    if ('definicia' in flex) {
      platna(flex.definicia)
      const p = skupina2(flex.definicia, 'matObklad').parametre.find((x) => x.id === 'lepidlo') as ParameterCeny
      expect(p.volby.find((v) => v.id === 'flex')).toMatchObject({ spotreba: '6' })
      expect(p.volby.find((v) => v.id === 'flex')).not.toHaveProperty('balenie')
      expect(skupina2(flex.definicia, 'matObklad').sucasti[0]!.mnozstvo).toEqual(skupina('matObklad').sucasti[0]!.mnozstvo)
    }
    expect(ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'nie', variant: null, spotreba: '1', balenie: null })).toEqual({ chyba: 'Tento riadok materiálu už v Správe nie je – upravte ho v Správe › Konfigurátory.' })
    expect(ulozSpotrebuDoDefinicie(def02, { dlazdica: 'rohVentil', sucast: 'x', variant: null, spotreba: '1', balenie: null })).toMatchObject({ chyba: expect.stringContaining('už v Správe nie je') })
    expect(ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matPriecky', sucast: 'pur', variant: null, spotreba: '1', balenie: null })).toMatchObject({ chyba: expect.stringContaining('už v Správe nie je') })
    expect(ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'pen', variant: null, spotreba: null, balenie: null })).toEqual({ chyba: 'Spotreba ani balenie sa nezmenili – nie je čo uložiť.' })
    expect(ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'pen', variant: 'flex', spotreba: '1', balenie: null })).toEqual({ chyba: 'Riadok „Penetrácia“ už v Správe nemá varianty – upravte ho v Správe › Konfigurátory.' })
    expect(ulozSpotrebuDoDefinicie(def02, { dlazdica: 'matObklad', sucast: 'lepidlo', variant: 'x-mapei', spotreba: '1', balenie: null })).toMatchObject({ chyba: expect.stringContaining('Vlastný variant najprv uložte do Správy') })
    const bezBalenia = nahradDlazdicu(def02, { ...skupina('matObklad'), sucasti: skupina('matObklad').sucasti.map((s) => (s.id === 'pen' || s.id === 'lepidlo' ? { ...s, mnozstvo: { ...(s.mnozstvo as PravidloSpotreby), balenie: null } } : s)) })
    expect(ulozSpotrebuDoDefinicie(bezBalenia, { dlazdica: 'matObklad', sucast: 'pen', variant: null, spotreba: null, balenie: '5' })).toEqual({ chyba: 'Riadok „Penetrácia“ sa v Správe ráta bez balenia – veľkosť balenia nastavte v Správe › Konfigurátory.' })
    expect(ulozSpotrebuDoDefinicie(bezBalenia, { dlazdica: 'matObklad', sucast: 'lepidlo', variant: 'flex', spotreba: null, balenie: '20' })).toMatchObject({ chyba: expect.stringContaining('bez balenia') })
  })

  it('chyby ľudsky so zdrojmi: neznáma práca, súčasť práce, zdroj, ktorý sám počíta; bez zdrojov sa práca neoveruje', () => {
    const zdrojeSpravy = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: def }]
    const obklad = skupina('matObklad')
    const m = obklad.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'zPrace' }>
    const zla = nahradDlazdicu(def02, { ...obklad, mnozstvo: { ...m, dlazdica: 'nieje' } })
    expect(chybyDefinicie(zla, def02, zdrojeSpravy).map(textChyby)).toEqual(['Obklady › Materiál na obklad stien › práca: Konfigurátor „Stavba – práca“ nemá prácu „nieje“.'])
    expect(chybyDefinicie(zla, def02)).toEqual([])
    const zlaSucast = nahradDlazdicu(def02, { ...obklad, sucasti: obklad.sucasti.map((x, i) => (i === 1 ? { ...x, ak: { sucast: 'siet', zapnuta: true } } : x)) })
    expect(chybyDefinicie(zlaSucast, def02, zdrojeSpravy).map(textChyby)).toEqual(['Obklady › Materiál na obklad stien › riadok Penetrácia: Práca „Obklad stien“ nemá súčasť „Sieťka“.'])
    const zavisly01 = pridajDlazdicu(def, 'zaver', 'dlazdice', { ...novaDlazdicaZPrace(def, 'okna', praca('obklad')) })
    expect(chybyDefinicie(def02, def02, [{ ...zdrojeSpravy[0]!, definicia: zavisly01 }]).map(textChyby)[0]).toBe(
      'Búranie › Materiál na starú omietku › práca: Konfigurátor „Stavba – práca“ sám počíta z iného konfigurátora – materiál z neho počítať nemôže.',
    )
    const bezRezervy = nahradDlazdicu(def02, { ...obklad, parametre: obklad.parametre.filter((p) => p.typ !== 'rezerva') })
    expect(chybyDefinicie(bezRezervy, def02, zdrojeSpravy).map(textChyby)).toContain('Obklady › Materiál na obklad stien › riadok Lepidlo na obklad: Riadok počíta s rezervou, ale materiál k práci rezervu nemá.')
  })

  function skupina2(d: DefiniciaKonfiguratora, id: string): Dlazdica {
    return miestoDlazdice(d, id)!.dlazdica
  }
})
