import { describe, expect, it } from 'vitest'
import { d } from '../desatinne'
import { definicia01, idKatalogu01, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { cenaVyskytu, katalogCeny, klucCenySucasti, maCenu, nakupZoSnimky, nakupZPredaja, pasmoPravidla, poliaCeny, r4, zdrojCeny } from './ceny'
import { hodnotyVyskytu } from './podmienky'
import type { Dlazdica, KonfigModulu, PravidloRozsahu, SnimkaCeny } from './typy'
import { najdiDlazdicu } from './volby'

const def = definicia01()
const dl = (id: string) => najdiDlazdicu(def, id) as Dlazdica
const snimka = (x: Partial<SnimkaCeny> = {}): SnimkaCeny => ({ nakupMj: null, cennikovaCena: null, rabat: null, platnostOd: null, priklad: false, ...x })
const U = '00000000-0000-4000-8000-0000000000aa'

describe('nákup z predaja, snímka, pásma', () => {
  it('nakupZPredaja: predaj / (1 + prirážka) na 4 desatinné miesta', () => {
    expect(nakupZPredaja('42', '0.2')).toBe('35')
    expect(nakupZPredaja('50', '0.2')).toBe('41.6667')
    expect(nakupZPredaja('10', '0')).toBe('10')
    expect(r4(d('1.00005')).toString()).toBe('1.0001')
  })

  it('nákup zo snímky: cenník × (1 − rabat), inak nákup, inak null', () => {
    expect(nakupZoSnimky(undefined)).toBeNull()
    expect(nakupZoSnimky(snimka())).toBeNull()
    expect(nakupZoSnimky(snimka({ nakupMj: '3' }))?.toString()).toBe('3')
    expect(nakupZoSnimky(snimka({ cennikovaCena: '20', rabat: '0.1' }))?.toString()).toBe('18')
    expect(nakupZoSnimky(snimka({ cennikovaCena: '20' }))?.toString()).toBe('20')
    expect(maCenu(undefined)).toBe(false)
    expect(maCenu(snimka())).toBe(false)
    expect(maCenu(snimka({ cennikovaCena: '1' }))).toBe(true)
  })

  it('pásmo pravidla podľa dlhšej, kratšej strany a plochy', () => {
    const p = (podla: PravidloRozsahu['podla'], pasma: PravidloRozsahu['pasma']): PravidloRozsahu => ({ podla, pasma })
    const pasma = [
      { do: '30', katalog: 'a', popis: 'do 30' },
      { do: '60', katalog: 'b', popis: 'do 60' },
      { do: null, katalog: null, popis: 'nad' },
    ]
    expect(pasmoPravidla(p('dlhsiaStrana', pasma), { a: '30', b: '60' })?.popis).toBe('do 60')
    expect(pasmoPravidla(p('kratsiaStrana', pasma), { a: '30', b: '60' })?.popis).toBe('do 30')
    expect(pasmoPravidla(p('plocha', pasma), { a: '30', b: '60' })?.popis).toBe('nad')
    expect(pasmoPravidla(p('dlhsiaStrana', pasma.slice(0, 2)), { a: '90', b: '90' })).toBeNull()
  })
})

describe('polia ceny riadku', () => {
  const konfig = { ceny: { [U]: snimka({ nakupMj: '35' }), b: snimka({ cennikovaCena: '20', rabat: '0.1', nakupMj: '17' }), c: snimka({ cennikovaCena: '20' }) } }
  it('inherit, list, fixed (prepis), bez ceny; koeficient príplatku', () => {
    expect(poliaCeny(U, null, konfig, d('1.15'))).toEqual({ rezim: 'inherit', nakupMj: '40.25', pevnaCena: null, cennikovaCena: null, rabat: null })
    expect(poliaCeny('b', null, konfig, d('1.05'))).toEqual({ rezim: 'list', nakupMj: '17.85', pevnaCena: null, cennikovaCena: '21', rabat: '0.1' })
    expect(poliaCeny('c', null, konfig, d('1'))).toEqual({ rezim: 'list', nakupMj: null, pevnaCena: null, cennikovaCena: '20', rabat: null })
    expect(poliaCeny(null, null, konfig, d('1'))).toEqual({ rezim: 'inherit', nakupMj: null, pevnaCena: null, cennikovaCena: null, rabat: null })
    expect(poliaCeny('neznama', null, konfig, d('1')).nakupMj).toBeNull()
    expect(poliaCeny(U, { predajMj: '50', nakupMj: null }, konfig, d('1.15'))).toEqual({ rezim: 'fixed', nakupMj: '40.25', pevnaCena: '57.5', cennikovaCena: null, rabat: null })
    expect(poliaCeny(null, { predajMj: '50', nakupMj: '41.6667' }, konfig, d('1'))).toMatchObject({ rezim: 'fixed', nakupMj: '41.6667', pevnaCena: '50' })
    expect(poliaCeny(null, { predajMj: '50', nakupMj: null }, konfig, d('1')).nakupMj).toBeNull()
  })

  it('zdroj ceny', () => {
    const k = { ceny: { a: snimka({ nakupMj: '1' }), p: snimka({ nakupMj: '1', priklad: true }) } }
    const prepis = { predajMj: '1', nakupMj: null }
    expect(zdrojCeny('a', null, false, k)).toBe('cennik')
    expect(zdrojCeny('p', null, false, k)).toBe('priklad')
    expect(zdrojCeny(null, null, false, k)).toBe('chyba')
    expect(zdrojCeny('a', prepis, false, k)).toBe('upravene')
    expect(zdrojCeny(null, prepis, false, k)).toBe('doplnene')
    expect(zdrojCeny('a', prepis, true, k)).toBe('vlastna')
  })
})

describe('cena výskytu', () => {
  const cena = (id: string, parametre: Record<string, string | boolean>, k: KonfigModulu = prazdnyKonfig()) =>
    cenaVyskytu(dl(id), hodnotyVyskytu(k, dl(id), { parametre }), k)

  it('dlažba 60 × 60: pásmo „formát do 60 cm“ z cenníka, rovno bez príplatku', () => {
    expect(cena('dlazba', {})).toEqual({
      kluc: 'dlazba.format.f60x60',
      zdroj: 'cennik',
      popis: 'formát do 60 cm',
      katalog: idKatalogu01('Pokládka dlažby 60 x 60cm'),
      prepis: null,
      priplatky: [],
      koeficient: '1',
    })
  })

  it('diagonálne + 15 %, pásmo do 120 cm (príklad)', () => {
    const c = cena('dlazba', { format: 'f120x120', klad: 'diag' })
    expect(c).toMatchObject({ zdroj: 'priklad', popis: 'formát do 120 cm', koeficient: '1.15' })
    expect(c.priplatky).toEqual([{ parameter: 'klad', volba: 'diag', nazov: 'Diagonálne', percento: '15' }])
  })

  it('posledný viditeľný cenový parameter vyhráva; skrytý sa preskočí; voľba bez ceny prepustí ďalší', () => {
    expect(cena('novePriecky', {})).toMatchObject({ kluc: 'novePriecky.hr.h10', popis: '10 cm', katalog: idKatalogu01('Murovanie do hrúbky 100 mm') })
    expect(cena('novePriecky', { mat: 'sdk' })).toMatchObject({ kluc: 'novePriecky.mat.sdk', popis: 'Sadrokartón' })
    // vlastná voľba materiálu s cenou (prepis) – hrúbka je skrytá
    const vlastna = { id: 'x-y', nazov: 'Ytong', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const k = prazdnyKonfig({ vlastneVolby: { 'novePriecky.mat': [vlastna] }, prepisyCien: { 'novePriecky.mat.x-y': { predajMj: '30', nakupMj: '25' } } })
    expect(cena('novePriecky', { mat: 'x-y' }, k)).toMatchObject({ kluc: 'novePriecky.mat.x-y', zdroj: 'vlastna', katalog: null, prepis: { predajMj: '30', nakupMj: '25' } })
    // vlastná voľba bez ceny: nič nevyhrá → cena dlaždice (žiadna)
    expect(cena('novePriecky', { mat: 'x-y' }, prazdnyKonfig({ vlastneVolby: { 'novePriecky.mat': [vlastna] } }))).toMatchObject({
      kluc: 'novePriecky',
      zdroj: 'chyba',
      katalog: null,
    })
    // neznáma voľba sa preskočí (skrytá aj viditeľná)
    expect(cena('novePriecky', { mat: 'sdk', hr: 'zla' })).toMatchObject({ kluc: 'novePriecky.mat.sdk' })
    expect(cena('dlazba', { format: 'zla' })).toMatchObject({ kluc: 'dlazba', zdroj: 'chyba' })
  })

  it('dlaždica bez cenových parametrov: cena dlaždice; prepis na kľúči dlaždice; príplatok 0 % sa nepočíta', () => {
    expect(cena('zakryvanie', {})).toMatchObject({ kluc: 'zakryvanie', zdroj: 'cennik', popis: '' })
    const k = prazdnyKonfig({ prepisyCien: { zakryvanie: { predajMj: '100', nakupMj: null } } })
    expect(cena('zakryvanie', {}, k)).toMatchObject({ zdroj: 'upravene', prepis: { predajMj: '100', nakupMj: null } })
    expect(cena('vzt', {})).toMatchObject({ zdroj: 'chyba' })
    expect(cena('vzt', {}, prazdnyKonfig({ prepisyCien: { vzt: { predajMj: '10', nakupMj: '8' } } }))).toMatchObject({ zdroj: 'doplnene' })
    const pct = { id: 'x-p', nazov: 'Rybia kosť', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], percento: '0' }
    expect(cena('dlazba', { klad: 'x-p' }, prazdnyKonfig({ vlastneVolby: { 'dlazba.klad': [pct] } })).koeficient).toBe('1')
    expect(cena('dlazba', { klad: 'zla' }).koeficient).toBe('1')
    // vlastná voľba nesprávneho tvaru (bez percenta) príplatok nedá
    const bezPct = { id: 'x-q', nazov: 'Q', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    expect(cena('dlazba', { klad: 'x-q' }, prazdnyKonfig({ vlastneVolby: { 'dlazba.klad': [bezPct] } })).koeficient).toBe('1')
  })

  it('cena podľa parametra (súčasť špárovanie obkladu) a pevná', () => {
    const obklad = dl('obklad')
    const sp = (obklad.sucasti[0] as Dlazdica['sucasti'][number]).cena
    const h = (format: string) => hodnotyVyskytu(prazdnyKonfig(), obklad, { parametre: { format } })
    expect(katalogCeny(sp, h('moz'))).toBe(idKatalogu01('Špárovanie obkladu s rozmerom 30 x 30 (5 x 15) cm'))
    expect(katalogCeny(sp, h('f120x60'))).toBe(idKatalogu01('Špárovanie obkladu s rozmerom 120 x 60 cm'))
    expect(katalogCeny(sp, h('f60x60'))).toBe(idKatalogu01('Špárovanie obkladu – ostatné formáty'))
    const sPravidlom = { druh: 'podlaParametra' as const, parameter: 'format', volby: {}, inak: null, pravidlo: { podla: 'dlhsiaStrana' as const, pasma: [{ do: '60', katalog: 'p60', popis: '' }] } }
    expect(katalogCeny(sPravidlom, h('f60x60'))).toBe('p60')
    expect(katalogCeny(sPravidlom, h('f120x60'))).toBeNull()
    expect(katalogCeny(sPravidlom, h('zla'))).toBeNull()
    expect(katalogCeny({ druh: 'ziadna' }, h('moz'))).toBeNull()
    expect(klucCenySucasti('obklad', 'spar')).toBe('obklad/spar')
  })
})
