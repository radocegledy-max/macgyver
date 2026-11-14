import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu, ParameterSVolbami, VlastnaVolbaDef } from '@/lib/kalkulacia/konfigurator/typy'
import { DEFINICIA_01_ID, definicia01, idKatalogu01, idVyskytov, miestnostiVzoru, prazdnyKonfig, snimka01, vstup01 } from '@/lib/testy/konfigurator'
import {
  bezSnimkyCien,
  dlazdicaKonfigu,
  jeZapnuta,
  jeZlozita,
  konfigModulu,
  maCoZmazat,
  najdiVyskyt,
  nastavKusy,
  nastavMnozstvoSucasti,
  nastavNakupPrepisu,
  nastavPrepisCeny,
  nastavRozmer,
  nastavVlastneMnozstvo,
  odoberRiadok,
  odoberVyskyt,
  odstranVlastnuPracu,
  prazdnyKonfig as prazdne,
  prepisCeny,
  prepniDlazdicu,
  prepniMiestnost,
  prepniSucast,
  prepniVlastneMnozstvo,
  pridajVlastnuPracu,
  pridajVlastnuVolbu,
  pridajVyskyt,
  rychlyStart,
  vlastnaVolba,
  vsetkyMiestnosti,
  zacatOdznova,
  zapniDlazdicu,
  zmenVyskyt,
  zvolParameter,
  type KontextAkcie,
  type VstupVlastnejVolby,
} from './akcie'

const DEF = definicia01()
const kontext = (predpona = 'v'): KontextAkcie => ({ definicia: DEF, miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov(predpona) })
const gen = (konfig: KonfigModulu) => generujModul(vstup01(konfig))
const ZAKLAD = { snimka: undefined, prirazka: '0.2' }
const prazdnyVstup: VstupVlastnejVolby = { nazov: '', a: null, b: null, cena: null, percento: null, vyska: null }
const parameter = (dl: string, p: string) => {
  const x = dlazdicaKonfigu(DEF, prazdnyKonfig(), dl)?.dlazdica.parametre.find((y) => y.id === p)
  if (!x) throw new Error(p)
  return x as ParameterSVolbami & { vlastna: VlastnaVolbaDef | null }
}

describe('prázdne voľby a dlaždice', () => {
  it('prvý klik: voľby s pripnutou revíziou, uložené voľby ostávajú', () => {
    expect(prazdne(DEFINICIA_01_ID)).toEqual({ definiciaId: DEFINICIA_01_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} })
    expect(konfigModulu({ konfig: null }, DEFINICIA_01_ID).definiciaId).toBe(DEFINICIA_01_ID)
    const k = prazdnyKonfig()
    expect(konfigModulu({ konfig: k }, 'iná')).toBe(k)
  })

  it('dlaždica definície aj vlastná práca, zložitá = opakovanie, parametre, miestnosti, rozmer', () => {
    expect(dlazdicaKonfigu(DEF, prazdnyKonfig(), 'dlazba')?.vlastna).toBeNull()
    expect(dlazdicaKonfigu(DEF, prazdnyKonfig(), 'neznama')).toBeNull()
    const vlastna = { id: 'x-1', krok: 'zaver', nazov: 'Lišta', mj: 'bm', katalog: null, mnozstvo: 'rucne' as const }
    expect(dlazdicaKonfigu(DEF, prazdnyKonfig({ vlastneDlazdice: [vlastna] }), 'x-1')?.vlastna).toEqual(vlastna)
    const z = (id: string) => jeZlozita((dlazdicaKonfigu(DEF, prazdnyKonfig(), id) as { dlazdica: Parameters<typeof jeZlozita>[0] }).dlazdica)
    expect(z('dlazba')).toBe(true)
    expect(z('priecky')).toBe(true)
    expect(z('omietka')).toBe(true)
    expect(z('parapety')).toBe(false)
    expect(z('jolly')).toBe(false)
    expect(z('silikon')).toBe(false)
  })
})

describe('zapnutie dlaždice a výskyty', () => {
  it('zapnutie: prvý výskyt s predvolenými miestnosťami (dlažba = mokré), vypnutie si výskyty pamätá', () => {
    const k = kontext()
    const z = prepniDlazdicu(k, prazdnyKonfig(), 'dlazba')
    expect(z.zapnuta).toBe(true)
    expect(z.vyskyt).toBe('v01')
    expect(z.konfig.dlazdice.dlazba?.vyskyty[0]).toMatchObject({ id: 'v01', miestnosti: ['m5', 'm6'], parametre: { format: 'f60x60', klad: 'rovno' } })
    expect(jeZapnuta(z.konfig, 'dlazba')).toBe(true)
    const vyp = prepniDlazdicu(k, z.konfig, 'dlazba')
    expect(vyp).toMatchObject({ zapnuta: false, vyskyt: null })
    expect(vyp.konfig.dlazdice.dlazba?.vyskyty).toHaveLength(1)
    const znova = prepniDlazdicu(k, vyp.konfig, 'dlazba')
    expect(znova.vyskyt).toBe('v01')
    expect(znova.konfig.dlazdice.dlazba).toEqual({ zapnuta: true, vyskyty: z.konfig.dlazdice.dlazba?.vyskyty })
    // zapnutú dlaždicu odporúčanie nemení; neznámu nezapne
    expect(zapniDlazdicu(k, znova.konfig, 'dlazba').konfig).toBe(znova.konfig)
    expect(zapniDlazdicu(k, prazdnyKonfig(), 'neznama')).toEqual({ konfig: prazdnyKonfig(), vyskyt: null })
  })

  it('odporúčanie zapne kontajner (1 ks) – generuje riadok', () => {
    const k = zapniDlazdicu(kontext(), prazdnyKonfig(), 'kontajner')
    expect(gen(k.konfig).riadky.map((r) => r.predmet)).toEqual(['Prenájom a odvoz kontajnera na odpad'])
  })

  it('ďalší výskyt dostane parametre `novyVyskyt` a žiadne miestnosti (maľba: farebná, jedna stena)', () => {
    const k = kontext()
    const z = zapniDlazdicu(k, prazdnyKonfig(), 'malba')
    const d = pridajVyskyt(k, z.konfig, 'malba')
    expect(d.vyskyt).toBe('v02')
    expect(d.konfig.dlazdice.malba?.vyskyty[1]).toMatchObject({ miestnosti: [], parametre: { farba: 'far', rozsah: 'stena' } })
    expect(pridajVyskyt(k, prazdnyKonfig(), 'malba')).toEqual({ konfig: prazdnyKonfig(), vyskyt: null })
  })

  it('✕ výskytu: z dvoch ho odoberie, posledný vypne dlaždicu', () => {
    const k = kontext()
    const a = pridajVyskyt(k, zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig, 'dlazba').konfig
    const b = odoberVyskyt(a, 'dlazba', 'v01')
    expect(b.dlazdice.dlazba?.vyskyty.map((v) => v.id)).toEqual(['v02'])
    const c = odoberVyskyt(b, 'dlazba', 'v02')
    expect(c.dlazdice.dlazba).toMatchObject({ zapnuta: false })
    expect(odoberVyskyt(c, 'dlazba', 'nie')).toBe(c)
    expect(zmenVyskyt(c, 'nie', 'v02', (v) => v)).toBe(c)
    expect(najdiVyskyt(c, 'v02')?.dlazdica).toBe('dlazba')
    expect(najdiVyskyt(c, 'nie')).toBeNull()
  })
})

describe('parametre, miestnosti, množstvá', () => {
  const k = kontext()
  const dlazba = zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig

  it('voľba parametra mení iba výskyt', () => {
    const z = zvolParameter(dlazba, 'dlazba', 'v01', 'klad', 'diag')
    expect(z.dlazdice.dlazba?.vyskyty[0]?.parametre).toEqual({ format: 'f60x60', klad: 'diag' })
    expect(dlazba.dlazdice.dlazba?.vyskyty[0]?.parametre.klad).toBe('rovno')
  })

  it('presun podlahovej miestnosti: Kuchyňa z druhej dlažby odíde z prvej (vráti odkiaľ)', () => {
    const dva = pridajVyskyt(k, zvolParameter(dlazba, 'dlazba', 'v01', 'klad', 'diag'), 'dlazba').konfig
    const sKuchynou = prepniMiestnost(DEF, dva, 'dlazba', 'v02', 'm2')
    expect(sKuchynou.presun).toBeNull()
    expect(sKuchynou.konfig.dlazdice.dlazba?.vyskyty.map((v) => v.miestnosti)).toEqual([['m5', 'm6'], ['m2']])
    const presun = prepniMiestnost(DEF, sKuchynou.konfig, 'dlazba', 'v02', 'm5')
    expect(presun.presun).toEqual({ dlazdica: 'dlazba', vyskyt: 'v01' })
    expect(presun.konfig.dlazdice.dlazba?.vyskyty.map((v) => v.miestnosti)).toEqual([['m6'], ['m2', 'm5']])
    // aj z plávajúcej podlahy (tá istá skupina „podlaha“)
    const plav = zapniDlazdicu(kontext('p'), presun.konfig, 'plavajuca').konfig
    expect(plav.dlazdice.plavajuca?.vyskyty[0]?.miestnosti).toEqual(['m1', 'm3', 'm4', 'm7'])
    const z = prepniMiestnost(DEF, plav, 'dlazba', 'v01', 'm1')
    expect(z.presun).toEqual({ dlazdica: 'plavajuca', vyskyt: 'p01' })
    expect(z.konfig.dlazdice.plavajuca?.vyskyty[0]?.miestnosti).toEqual(['m3', 'm4', 'm7'])
    // odobratie nič nepresúva; obklad (bez skupiny) nepresúva
    expect(prepniMiestnost(DEF, z.konfig, 'dlazba', 'v01', 'm1').presun).toBeNull()
    expect(prepniMiestnost(DEF, z.konfig, 'dlazba', 'nie', 'm1').konfig).toBe(z.konfig)
  })

  it('Všetky: pridá všetky (v skupine presunie a spočíta), druhý klik všetky odoberie', () => {
    const plav = zapniDlazdicu(kontext('p'), dlazba, 'plavajuca').konfig
    const kody = miestnostiVzoru().map((m) => m.kod)
    const v = vsetkyMiestnosti(DEF, plav, 'dlazba', 'v01', kody)
    expect(v.presunute).toBe(4)
    expect(v.konfig.dlazdice.plavajuca?.vyskyty[0]?.miestnosti).toEqual([])
    const nic = vsetkyMiestnosti(DEF, v.konfig, 'dlazba', 'v01', kody)
    expect(nic.konfig.dlazdice.dlazba?.vyskyty[0]?.miestnosti).toEqual([])
    expect(vsetkyMiestnosti(DEF, plav, 'dlazba', 'nie', kody)).toEqual({ konfig: plav, presunute: 0 })
    const omietka = zapniDlazdicu(kontext('o'), prazdnyKonfig(), 'omietka').konfig
    expect(vsetkyMiestnosti(DEF, omietka, 'omietka', 'o01', kody).presunute).toBe(0)
  })

  it('vlastné množstvo: zapne s aktuálnym množstvom, pole ho prepíše, druhý klik vráti výpočet', () => {
    const v = prepniVlastneMnozstvo(dlazba, 'dlazba', 'v01', '5.67')
    expect(v.dlazdice.dlazba?.vyskyty[0]?.vlastne).toBe('5.67')
    expect(nastavVlastneMnozstvo(v, 'dlazba', 'v01', '12.3456').dlazdice.dlazba?.vyskyty[0]?.vlastne).toBe('12.346')
    expect(prepniVlastneMnozstvo(v, 'dlazba', 'v01', '1').dlazdice.dlazba?.vyskyty[0]?.vlastne).toBeNull()
    // klik na miestnosť vlastné množstvo zruší
    expect(prepniMiestnost(DEF, v, 'dlazba', 'v01', 'm5').konfig.dlazdice.dlazba?.vyskyty[0]).toMatchObject({ vlastne: null, miestnosti: ['m5', 'm6'] })
  })

  it('kusy celé (najmenej 1), rozmer na presnosť množstva', () => {
    const p = zapniDlazdicu(kontext('k'), prazdnyKonfig(), 'parapety').konfig
    expect(nastavKusy(p, 'parapety', 'k01', '4').dlazdice.parapety?.vyskyty[0]?.kusy).toBe('4')
    expect(nastavKusy(p, 'parapety', 'k01', '0').dlazdice.parapety?.vyskyty[0]?.kusy).toBe('1')
    expect(nastavKusy(p, 'parapety', 'k01', '2.5').dlazdice.parapety?.vyskyty[0]?.kusy).toBe('3')
    const pr = zapniDlazdicu(kontext('r'), prazdnyKonfig(), 'priecky').konfig
    expect(nastavRozmer(pr, 'priecky', 'r01', { dlzka: '5.2', vyska: '2.6' }).dlazdice.priecky?.vyskyty[0]?.rozmer).toEqual({ dlzka: '5.2', vyska: '2.6' })
  })
})

describe('súčasti', () => {
  const k = kontext()
  const dlazba = zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig

  it('prepínač súčasti: sokel z dlažby zapne riadok, vypnuté špárovanie riadok nevyrobí', () => {
    const s = prepniSucast(dlazba, 'dlazba', 'v01', 'sokel', true)
    expect(gen(s).riadky.map((r) => r.konfigKluc)).toEqual(['v01:hl', 'v01:spar', 'v01:sokel'])
    const bez = prepniSucast(s, 'dlazba', 'v01', 'spar', false)
    expect(gen(bez).riadky.map((r) => r.konfigKluc)).toEqual(['v01:hl', 'v01:sokel'])
  })

  it('ručné množstvo súčasti a „prepočítať“', () => {
    const s = nastavMnozstvoSucasti(prepniSucast(dlazba, 'dlazba', 'v01', 'sokel', true), 'dlazba', 'v01', 'sokel', '7.5')
    expect(s.dlazdice.dlazba?.vyskyty[0]?.sucasti.sokel).toEqual({ zapnuta: true, mnozstvo: '7.5' })
    expect(gen(s).vyskyty.v01?.sucasti.find((x) => x.id === 'sokel')).toMatchObject({ mnozstvo: '7.5', rucne: true })
    const p = nastavMnozstvoSucasti(s, 'dlazba', 'v01', 'sokel', null)
    expect(p.dlazdice.dlazba?.vyskyty[0]?.sucasti.sokel).toEqual({ zapnuta: true })
    // bez zapnutia aj množstva súčasť zo stavu zmizne
    const nic = nastavMnozstvoSucasti(nastavMnozstvoSucasti(dlazba, 'dlazba', 'v01', 'sokel', '2'), 'dlazba', 'v01', 'sokel', null)
    expect(nic.dlazdice.dlazba?.vyskyty[0]?.sucasti).toEqual({})
  })
})

describe('cena (rozhodnutie 1) a vlastná voľba', () => {
  const k = kontext()
  const dlazba = zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig
  const snimka60 = snimka01()[idKatalogu01('Pokládka dlažby 60 x 60cm')]

  it('prepis pri položke cenníka s nákupom: nákup ostáva z cenníka (null), „pôvodná“ prepis zmaže', () => {
    const p = nastavPrepisCeny(dlazba, 'dlazba.format.f60x60', '50', { snimka: snimka60, prirazka: '0.2' })
    expect(prepisCeny(p, 'dlazba.format.f60x60')).toEqual({ predajMj: '50', nakupMj: null })
    const g = gen(zvolParameter(p, 'dlazba', 'v01', 'klad', 'diag')).riadky[0]
    expect(g).toMatchObject({ rezim: 'fixed', pevnaCena: '57.5', nakupMj: '40.25' })
    expect(prepisCeny(nastavPrepisCeny(p, 'dlazba.format.f60x60', null, ZAKLAD), 'dlazba.format.f60x60')).toBeNull()
  })

  it('bez nákupu v cenníku dopočíta nákup z predaja (nakupZPredaja) a uloží ho do prepisu', () => {
    const p = nastavPrepisCeny(dlazba, 'intDvere', '60', ZAKLAD)
    expect(prepisCeny(p, 'intDvere')).toEqual({ predajMj: '60', nakupMj: '50' })
    // nákup z interných údajov
    expect(prepisCeny(nastavNakupPrepisu(p, 'intDvere', '45.5', '60', ZAKLAD), 'intDvere')).toEqual({ predajMj: '60', nakupMj: '45.5' })
    expect(prepisCeny(nastavNakupPrepisu(dlazba, 'dlazba.format.f60x60', '30', '42', { snimka: snimka60, prirazka: '0.2' }), 'dlazba.format.f60x60')).toEqual({ predajMj: '42', nakupMj: '30' })
    expect(prepisCeny(nastavNakupPrepisu(dlazba, 'dlazba.format.f60x60', null, '42', { snimka: snimka60, prirazka: '0.2' }), 'dlazba.format.f60x60')).toEqual({ predajMj: '42', nakupMj: null })
    expect(prepisCeny(nastavNakupPrepisu(dlazba, 'x', null, '12', ZAKLAD), 'x')).toEqual({ predajMj: '12', nakupMj: '10' })
  })

  it('vlastný formát 90 × 90 za 50 € diagonálne = 57,50 € / m² (prepis pod kľúčom novej voľby)', () => {
    const f = vlastnaVolba(parameter('dlazba', 'format'), { ...prazdnyVstup, a: '90', b: '90', cena: '50' }, 'aaa')
    if (!f.ok) throw new Error(f.chyba)
    expect(f.volba).toMatchObject({ id: 'x-aaa', nazov: '90 × 90', rozmer: { a: '90', b: '90' }, katalog: null })
    const z = pridajVlastnuVolbu(zvolParameter(dlazba, 'dlazba', 'v01', 'klad', 'diag'), 'dlazba', 'format', 'v01', f.volba, f.cena, { snimka: undefined, prirazka: '0.2' })
    expect(z.vlastneVolby['dlazba.format']?.map((v) => v.id)).toEqual(['x-aaa'])
    expect(z.dlazdice.dlazba?.vyskyty[0]?.parametre.format).toBe('x-aaa')
    expect(prepisCeny(z, 'dlazba.format.x-aaa')?.predajMj).toBe('50')
    const r = gen(z).riadky[0]
    expect(r?.predmet).toBe('Pokládka dlažby 90 × 90 cm, diagonálne – Kúpeľňa, WC')
    expect(r?.pevnaCena).toBe('57.5')
    // bez ceny ostane pásmo cenníka (formát do 90 cm)
    const bez = vlastnaVolba(parameter('dlazba', 'format'), { ...prazdnyVstup, a: '90', b: '90' }, 'bbb')
    if (!bez.ok) throw new Error(bez.chyba)
    expect(pridajVlastnuVolbu(dlazba, 'dlazba', 'format', 'v01', bez.volba, bez.cena, ZAKLAD).prepisyCien).toEqual({})
  })

  it('hlášky mini formulára v poradí ukážky', () => {
    const f = parameter('dlazba', 'format')
    expect(vlastnaVolba(f, prazdnyVstup, 'a')).toEqual({ ok: false, pole: 'a', chyba: 'Doplňte šírku v cm.' })
    expect(vlastnaVolba(f, { ...prazdnyVstup, a: '90' }, 'a')).toEqual({ ok: false, pole: 'b', chyba: 'Doplňte výšku v cm.' })
    expect(vlastnaVolba(f, { ...prazdnyVstup, a: '0', b: '9' }, 'a')).toMatchObject({ ok: false, pole: 'a' })
    const klad = parameter('dlazba', 'klad')
    expect(vlastnaVolba(klad, prazdnyVstup, 'a')).toEqual({ ok: false, pole: 'nazov', chyba: 'Doplňte názov.' })
    expect(vlastnaVolba(klad, { ...prazdnyVstup, nazov: 'Rybia kosť' }, 'a')).toEqual({ ok: false, pole: 'percento', chyba: 'Doplňte príplatok v %.' })
    expect(vlastnaVolba(klad, { ...prazdnyVstup, nazov: ' Rybia kosť ', percento: '20' }, 'a')).toMatchObject({ ok: true, volba: { nazov: 'Rybia kosť', percento: '20' } })
    const vyska = parameter('obklad', 'vyska')
    expect(vlastnaVolba(vyska, prazdnyVstup, 'a')).toEqual({ ok: false, pole: 'vyska', chyba: 'Doplňte výšku v metroch.' })
    expect(vlastnaVolba(vyska, { ...prazdnyVstup, vyska: '1.5' }, 'a')).toMatchObject({ ok: true, volba: { nazov: '1,50 m', vyska: '1.5' } })
    const farba = parameter('malba', 'farba')
    expect(vlastnaVolba(farba, { ...prazdnyVstup, nazov: 'Umývateľná' }, 'a')).toEqual({ ok: false, pole: 'cena', chyba: 'Doplňte cenu.' })
    const u = vlastnaVolba(farba, { ...prazdnyVstup, nazov: 'Umývateľná', cena: '5' }, 'a')
    expect(u).toMatchObject({ ok: true, volba: { nazov: 'Umývateľná', znacky: ['farebna'], katalog: null }, cena: '5' })
  })
})

describe('rýchly štart, začať odznova, vlastná práca, rozpočet', () => {
  it('Kompletná rekonštrukcia: 30 riadkov, 2 bez ceny; začať odznova všetko zmaže okrem revízie', () => {
    const k = rychlyStart(kontext(), prazdnyKonfig(), 'kompletna')
    expect(gen(k).riadky).toHaveLength(30)
    expect(rychlyStart(kontext(), prazdnyKonfig(), 'nie')).toEqual(prazdnyKonfig())
    expect(maCoZmazat(k)).toBe(true)
    const nic = zacatOdznova(k)
    expect(nic).toEqual(prazdne(DEFINICIA_01_ID))
    expect(maCoZmazat(nic)).toBe(false)
    expect(maCoZmazat(prazdnyKonfig({ prepisyCien: { dlazba: { predajMj: '1', nakupMj: null } } }))).toBe(true)
    const s = snimka01()
    expect(bezSnimkyCien(k, s).ceny).toEqual({})
    expect(bezSnimkyCien(k, null)).toBe(k)
    const ina = { ...k, ceny: { ...k.ceny, '99999999-0000-4000-8000-000000000001': s[idKatalogu01('Zakrývanie')]! } }
    expect(Object.keys(bezSnimkyCien(ina, s).ceny)).toEqual(['99999999-0000-4000-8000-000000000001'])
  })

  it('vlastná práca: dlaždica x-…, výskyt zapnutý, cena = prepis s nákupom z predaja; s položkou cenníka snímka', () => {
    const k = kontext()
    const bez = pridajVlastnuPracu(k, prazdnyKonfig(), { krok: 'zaver', nazov: ' ', mj: 'ks', cena: null, zdroj: 'kusy', katalog: null }, { prirazka: '0.2', predajKatalogu: null })
    expect(bez).toEqual({ ok: false, pole: 'nazov', chyba: 'Doplňte názov práce.' })
    expect(pridajVlastnuPracu(k, prazdnyKonfig(), { krok: 'zaver', nazov: 'Lišta', mj: 'bm', cena: null, zdroj: 'rucne', katalog: null }, { prirazka: '0.2', predajKatalogu: null })).toMatchObject({ ok: false, pole: 'cena' })
    const p = pridajVlastnuPracu(kontext('w'), prazdnyKonfig(), { krok: 'zaver', nazov: 'Lišta', mj: 'bm', cena: '12', zdroj: { velicina: 'obvod' }, katalog: null }, { prirazka: '0.2', predajKatalogu: null })
    if (!p.ok) throw new Error(p.chyba)
    expect(p.dlazdica).toBe('x-w01')
    expect(p.konfig.prepisyCien['x-w01']).toEqual({ predajMj: '12', nakupMj: '10' })
    const r = gen(p.konfig).riadky
    expect(r).toHaveLength(1)
    expect(r[0]?.predmet).toBe('Lišta – celý byt')
    const snimka = { nakupMj: '10', cennikovaCena: null, rabat: null, platnostOd: '2026-01-01', priklad: false }
    const kat = pridajVlastnuPracu(kontext('c'), prazdnyKonfig({ ceny: {} }), { krok: 'zaver', nazov: 'Garniža', mj: 'ks', cena: '12', zdroj: 'kusy', katalog: { id: '99999999-0000-4000-8000-000000000001', snimka } }, { prirazka: '0.2', predajKatalogu: '12' })
    if (!kat.ok) throw new Error(kat.chyba)
    expect(kat.konfig.ceny).toEqual({ '99999999-0000-4000-8000-000000000001': snimka })
    expect(kat.konfig.prepisyCien).toEqual({})
    expect(gen(kat.konfig).riadky[0]).toMatchObject({ rezim: 'inherit', nakupMj: '10' })
    const ina = pridajVlastnuPracu(kontext('c'), prazdnyKonfig({ ceny: {} }), { krok: 'zaver', nazov: 'Garniža', mj: 'ks', cena: '15', zdroj: 'kusy', katalog: { id: '99999999-0000-4000-8000-000000000001', snimka } }, { prirazka: '0.2', predajKatalogu: '12' })
    if (!ina.ok) throw new Error(ina.chyba)
    expect(ina.konfig.prepisyCien['x-c01']).toEqual({ predajMj: '15', nakupMj: null })
    const zmaz = odstranVlastnuPracu(p.konfig, 'x-w01')
    expect(zmaz.vlastneDlazdice).toEqual([])
    expect(zmaz.dlazdice).toEqual({})
    expect(zmaz.prepisyCien).toEqual({})
  })

  it('✕ v rozpočte: hlavný riadok odoberie výskyt, súčasť vypne', () => {
    const k = kontext()
    const a = zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig
    const s = odoberRiadok(a, 'v01:spar')
    expect(s.sucast).toBe('spar')
    expect(gen(s.konfig).riadky.map((r) => r.konfigKluc)).toEqual(['v01:hl'])
    const h = odoberRiadok(a, 'v01:hl')
    expect(h).toMatchObject({ dlazdica: 'dlazba', sucast: null })
    expect(gen(h.konfig).riadky).toEqual([])
    expect(odoberRiadok(a, 'nie:hl')).toEqual({ konfig: a, dlazdica: null, sucast: null })
  })
})
