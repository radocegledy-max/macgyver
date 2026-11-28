/**
 * „Uložiť zákazku ako skript“ a spustenie skriptu pri nových tvaroch kola k17 (docs/KOLO-K17.md U27, U11; testovacia
 * definícia jadra `definiciaK17`): štart „Podľa zákazky“ (presne štart → krok štartu, ktorý sa v inej zákazke
 * prispôsobí; inak pevne a veta), text do ponuky s `udaj` sa nezaradí, vlastný výrobok veci („uložte ho do Správy“),
 * karta veci ako vec a plochy práce podľa prepojenia (presne ako 01 → „podľa prepojenia“, v inej zákazke podľa jej 01).
 */
import { describe, expect, it } from 'vitest'

import { vetaNezahrnutych } from '@/components/agent/UlozenieSkriptu'
import type { Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { obsahDefinicie, pridajZoStartu } from '@/lib/kalkulacia/konfigurator'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { DEFINICIA_K17_ID, definiciaK17, konfigK17, snimkaK17, vecK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'
import type { KrokSkriptu } from './kroky'
import { spustiSkript, type KontextSpustenia } from './spustenie'
import { skriptZoZakazky } from './zo-zakazky'

const KOD = 'baterie-sanita-obklad-dlazba-radiatory'
const DEF = definiciaK17()
const DEFINICIE = { [DEFINICIA_K17_ID]: DEF, [DEFINICIA_01_ID]: definicia01() }
const ZO_ZAKAZKY = { cenniky: {}, predvolene: {}, definicie: DEFINICIE }
const pokladka = (id: string, miestnosti: string[]): Vyskyt => ({ id, parametre: {}, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })

/** Zákazka: 01 s dlažbou (`k01`), Okná s položkou (`okna`), modul 09 = testovacia definícia (`konfig`). */
function zakazka(konfig: KonfigModulu | null, o: { okna?: boolean; k01?: KonfigModulu | null } = {}): Rozpocet {
  return novyRozpocet({
    miestnosti: miestnostiVzoru(),
    moduly: [
      novyModul({ kod: 'stavba-praca', nazov: 'Stavba – práca', poradie: 1, konfig: o.k01 ?? null }),
      novyModul({ kod: 'okna', nazov: 'Okná', poradie: 7, zapnuty: o.okna ?? false, polozky: o.okna ? [novaPolozka({ id: 'o1', predmet: 'Okno 2-krídlové', mnozstvo: '2' })] : [] }),
      novyModul({ kod: KOD, nazov: 'Batérie / sanita / obklad / dlažba / radiátory', poradie: 9, konfig }),
    ],
  })
}

const kroky09 = (kroky: KrokSkriptu[]) => kroky.filter((x): x is Extract<KrokSkriptu, { druh: 'rychlyStart' }> => x.druh === 'rychlyStart' && x.modul === KOD)
const vyskyty09 = (kroky: KrokSkriptu[]) => kroky09(kroky).flatMap((x) => (x.start.druh === 'vyskyty' ? x.start.vyskyty : []))

function kontext(): KontextSpustenia {
  return { cenniky: {}, zostavy: {}, archivovane: new Set(), definicie: DEFINICIE, aktivneDefinicie: { [KOD]: DEFINICIA_K17_ID, 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: { [KOD]: snimkaK17() }, bezneVymery: [], noveId: idVyskytov('s') }
}

describe('štart „Podľa zákazky“ v skripte (U11)', () => {
  const start = DEF.rychleStarty.find((x) => x.podlaZakazky) as (typeof DEF.rychleStarty)[number]
  const r0 = zakazka(null, { okna: true })
  const podlaZakazky = pridajZoStartu(DEF, start, konfigK17(), r0.miestnosti, V, idVyskytov('z'), undefined, undefined, obsahDefinicie(r0, DEF)).konfig

  it('voľby presne ako štart → krok štartu; v zákazke bez okien sa prispôsobí (iba koordinácia)', () => {
    const navrh = skriptZoZakazky(zakazka(podlaZakazky, { okna: true }), ZO_ZAKAZKY)
    expect(kroky09(navrh.kroky)).toEqual([{ druh: 'rychlyStart', modul: KOD, nazov: 'Batérie / sanita / obklad / dlažba / radiátory', start: { druh: 'definicia', id: 'zakazka' } }])
    expect(navrh.nezahrnute.filter((x) => x.modul === KOD)).toEqual([])
    const v = spustiSkript(zakazka(null), navrh.kroky, kontext())
    const po = v.operacie.flatMap((o) => (o.typ === 'konfig.nastav' && o.modul === KOD && o.konfig ? Object.keys(o.konfig.dlazdice) : []))
    expect(po).toEqual(['koordinacia'])
    const sOknami = spustiSkript(zakazka(null, { okna: true }), navrh.kroky, kontext())
    expect(sOknami.operacie.flatMap((o) => (o.typ === 'konfig.nastav' && o.modul === KOD && o.konfig ? Object.keys(o.konfig.dlazdice).sort() : []))).toEqual(['dohlad', 'koordinacia'])
  })

  it('upravené hodiny = pevné výskyty a veta, že sa v inej zákazke neprispôsobí', () => {
    const upravene: KonfigModulu = { ...podlaZakazky, dlazdice: { ...podlaZakazky.dlazdice, koordinacia: { zapnuta: true, vyskyty: [vyskytK17('k', { kusy: '6' })] } } }
    const navrh = skriptZoZakazky(zakazka(upravene, { okna: true }), ZO_ZAKAZKY)
    expect(vyskyty09(navrh.kroky).map((x) => [x.dlazdica, x.mnozstvo])).toEqual([
      ['dohlad', null],
      ['koordinacia', { druh: 'pevne', hodnota: '6' }],
    ])
    expect(navrh.nezahrnute.filter((x) => x.modul === KOD)).toEqual([{ modul: KOD, mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, bezZakazky: true }])
    expect(vetaNezahrnutych(navrh.nezahrnute.filter((x) => x.modul === KOD), () => 'Režijné náklady')).toBe('Režijné náklady sa uloží tak, ako je teraz – v inej zákazke sa podľa jej obsahu neprispôsobí.')
  })
})

describe('texty do ponuky a vlastné výrobky veci (N5 A-2)', () => {
  it('dekor (`udaj`) sa do skriptu nezaradí – veta; vlastný výrobok veci – „uložte ho do Správy“', () => {
    const c = konfigK17(
      { umyvadlo: [vecK17('u1', { m5: 1 }, 0, { parametre: { dekor: 'biela lesk', bat: 'podom' } }), vecK17('u2', { m6: 1 }, 0, { parametre: { typ: 'x-1' } })] },
      { vlastneVolby: { 'umyvadlo.typ': [{ id: 'x-1', nazov: 'Umývadlo podľa výkresu', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] } },
    )
    const navrh = skriptZoZakazky(zakazka(c), ZO_ZAKAZKY)
    expect(vyskyty09(navrh.kroky).map((x) => x.parametre)).toEqual([{ bat: 'podom' }, {}])
    expect(navrh.nezahrnute).toEqual([{ modul: KOD, mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, vlastneVeci: ['Umývadlo podľa výkresu'], texty: ['Dekor'] }])
    const veta = vetaNezahrnutych(navrh.nezahrnute, () => 'Batérie')?.replace(/[  ]/g, ' ')
    expect(veta).toContain('vlastný výrobok „Umývadlo podľa výkresu“ (uložte ho do Správy – potom ho skript pridá)')
    expect(veta).toContain('texty do ponuky (dekor) – patria iba tejto zákazke')
  })
})

describe('karta veci a plochy práce v skripte (U10, U1)', () => {
  it('karta veci: každá karta ako vec s voľbou karty a miestom podľa značiek', () => {
    const c = konfigK17({ svietidlo: [vecK17('s1', { m5: 1, m6: 1 }, 0, { parametre: { typ: 'nastenne' } }), vecK17('s2', { m1: 2 }, 0, { parametre: { typ: 'zavesne' } })] })
    const v = vyskyty09(skriptZoZakazky(zakazka(c), ZO_ZAKAZKY).kroky)
    expect(v).toEqual([
      { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, parametre: { typ: 'nastenne' }, mnozstvo: null },
      { dlazdica: 'svietidlo', miestnosti: { druh: 'soZnackou', znacky: ['obyvacka'] }, parametre: { typ: 'zavesne' }, mnozstvo: { druh: 'pevne', hodnota: '2' } },
    ])
  })

  it('plochy presne ako prepojenie → „podľa prepojenia“ (v inej zákazke podľa jej 01); inak výskyty a ručná úprava', () => {
    const k01 = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { dlazba: { zapnuta: true, vyskyty: [pokladka('d1', ['m2']), pokladka('d2', ['m5', 'm6'])] } } })
    const c = konfigK17({ dlazba: [vyskytK17('x', { parametre: { vyrobok: 'd60' }, plochy: ['d1', 'd2'] })] })
    const navrh = skriptZoZakazky(zakazka(c, { k01 }), ZO_ZAKAZKY)
    expect(vyskyty09(navrh.kroky)).toEqual([{ dlazdica: 'dlazba', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true }])
    expect(navrh.nezahrnute).toEqual([])
    // iná zákazka: 01 s dlažbou iba v kúpeľni → karta dostane jej plochu
    const ina01 = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { dlazba: { zapnuta: true, vyskyty: [pokladka('e1', ['m5'])] } } })
    const v = spustiSkript(zakazka(null, { k01: ina01 }), navrh.kroky, kontext())
    const kon = v.operacie.find((o) => o.typ === 'konfig.nastav' && o.modul === KOD)
    expect(kon?.typ === 'konfig.nastav' ? kon.konfig?.dlazdice.dlazba?.vyskyty.map((x) => x.plochy) : null).toEqual([['e1']])
    // iba časť plôch – nie „podľa prepojenia“; skript dá plochy podľa prepojenia a veta to započíta
    const cast = konfigK17({ dlazba: [vyskytK17('x', { parametre: { vyrobok: 'd60' }, plochy: ['d2'] })] })
    const n2 = skriptZoZakazky(zakazka(cast, { k01 }), ZO_ZAKAZKY)
    expect(vyskyty09(n2.kroky)).toEqual([{ dlazdica: 'dlazba', miestnosti: null, parametre: { vyrobok: 'd60' }, mnozstvo: null }])
    expect(n2.nezahrnute[0]).toMatchObject({ modul: KOD, upravy: 1 })
  })
})
