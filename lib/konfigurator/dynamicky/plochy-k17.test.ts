/**
 * Plochy práce iného konfigurátora (docs/KONFIGURATOR-SANITA.md J-N1-1, docs/KOLO-K17.md U1): akcie nad kartami z plôch
 * (voľné plochy, presun, pás a štart podľa prepojenia) a 09 ako druhý závislý modul od 01 – zosúladenie a strážca
 * v jednej dávke s 02.
 */
import { describe, expect, it } from 'vitest'
import type { Rozpocet } from '@/lib/kalkulacia'
import { generujModul, maMiestnost, plochyPreKartu, predvolenaHodnota, pridajZoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, RychlyStart, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, normalizujVyskyt, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { BEZ_01, DEFINICIA_K17_ID, definiciaK17, konfigK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { DEFINICIA_02_ID, definicie0102, konfig02, rozpocet0102, vyskyt } from '@/lib/testy/material'
import type { KontextAkcie } from './akcie'
import { pridajKartu, pridajPodlaPrepojenia, prepniPlochu, zapniDlazdicu, zvolParameter } from './akcie'
import { overDefiniciu } from './definicia'
import { chybaStrazcu } from './overenie'
import { doplnZavisle, operacieKonfiguratora, zavisleModuly } from './zosuladenie'

const m = miestnostiVzoru()
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica
/** 01: dlažba (pl1 Kúpeľňa + WC, pl2 Chodba), obklad 120 × 60 (ob1 Kúpeľňa) a mozaika s vlastným množstvom (ob2). */
const k01 = (): KonfigModulu =>
  prazdnyKonfig({
    dlazdice: {
      dlazba: { zapnuta: true, vyskyty: [vyskytK17('pl1', { miestnosti: ['m5', 'm6'] }), vyskytK17('pl2', { miestnosti: ['m7'], parametre: { format: 'f30x30' } })] },
      obklad: { zapnuta: true, vyskyty: [vyskytK17('ob1', { miestnosti: ['m5'] }), vyskytK17('ob2', { parametre: { format: 'moz' }, vlastne: '2.5' })] },
    },
  })
const zdroje = (): Record<string, ZdrojPrac> => ({ 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: k01() } })
const kontext = (x: Partial<KontextAkcie> = {}): KontextAkcie => ({ definicia: definiciaK17(), miestnosti: m, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('n'), zdroje: zdroje(), ...x })

describe('karty z plôch práce', () => {
  it('karta dostane voľné plochy svojej voľby podľa prepojenia (mozaika iba mozaiku); bez prepojenia všetky voľné', () => {
    const k = kontext()
    const o120 = pridajKartu(k, konfigK17(), 'obklad', 'o120')
    expect(o120.konfig.dlazdice.obklad?.vyskyty[0]).toMatchObject({ parametre: { vyrobok: 'o120' }, plochy: ['ob1'] })
    const moz = pridajKartu(k, o120.konfig, 'obklad', 'moz')
    expect(moz.konfig.dlazdice.obklad?.vyskyty.map((v) => v.plochy)).toEqual([['ob1'], ['ob2']])
    const bez = definiciaK17()
    delete dl(bez, 'dlazba').prepojenie
    expect(pridajKartu(kontext({ definicia: bez }), konfigK17(), 'dlazba', 'd60').konfig.dlazdice.dlazba?.vyskyty[0]?.plochy).toEqual(['pl1', 'pl2'])
    // zdroj z `ine`, keď ho zdroje kontextu nemajú; bez stavu zdroja karta bez plôch
    expect(pridajKartu(kontext({ zdroje: undefined, ine: zdroje() }), konfigK17(), 'dlazba', 'd60').konfig.dlazdice.dlazba?.vyskyty[0]?.plochy).toEqual(['pl1', 'pl2'])
    expect(pridajKartu(kontext({ zdroje: undefined }), konfigK17(), 'dlazba', 'd60').konfig.dlazdice.dlazba?.vyskyty[0]?.plochy).toBeUndefined()
  })

  it('obsadené plochy sa neponúknu; podmienka práce zdroja plochy obmedzí', () => {
    const d = definiciaK17()
    expect(plochyPreKartu(dl(d, 'dlazba'), 'd60', zdroje(), m, VYCHODZI_VYPOCET_MIESTNOSTI, new Set(['pl1']))).toEqual(['pl2'])
    ;(dl(d, 'dlazba').mnozstvo as { ak: unknown }).ak = { parameter: 'format', je: ['f30x30'] }
    expect(plochyPreKartu(dl(d, 'dlazba'), 'd60', zdroje(), m, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual(['pl2'])
    expect(plochyPreKartu(dl(d, 'silikon'), 'd60', zdroje(), m, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual([])
  })

  it('klik na plochu: vybranú odoberie, inú pridá a z iného výskytu ju presunie (zruší vlastné množstvo)', () => {
    const k = konfigK17({ obklad: [vyskytK17('o1', { parametre: { vyrobok: 'o120' }, plochy: ['ob1', 'ob2'] }), vyskytK17('o2', { parametre: { vyrobok: 'moz' }, vlastne: '3' })] })
    const presun = prepniPlochu(k, 'obklad', 'o2', 'ob2')
    expect(presun.presun).toEqual({ dlazdica: 'obklad', vyskyt: 'o1' })
    expect(presun.konfig.dlazdice.obklad?.vyskyty.map((v) => [v.plochy, v.vlastne])).toEqual([
      [['ob1'], null],
      [['ob2'], null],
    ])
    const spat = prepniPlochu(presun.konfig, 'obklad', 'o2', 'ob2')
    expect(spat).toMatchObject({ presun: null })
    expect('plochy' in (spat.konfig.dlazdice.obklad?.vyskyty[1] ?? {})).toBe(false)
    expect(prepniPlochu(k, 'obklad', 'nic', 'ob1').konfig).toBe(k)
    expect(maMiestnost({ miestnosti: [], vlastne: null, plochy: ['ob1'] })).toBe(true)
  })

  it('pás a štart podľa prepojenia: plochy po voľbách, iba voľné; štart bez prepojenia vo výskyte vezme voľné plochy', () => {
    const k = kontext({ ine: zdroje() })
    const r = pridajPodlaPrepojenia(k, konfigK17({ obklad: [vyskytK17('o1', { parametre: { vyrobok: 'o120' }, plochy: ['ob1'] })] }), 'obklad')
    expect(r.pridane).toEqual([{ volba: 'moz', vyskyt: 'n01', kody: [], plochy: ['ob2'] }])
    expect(r.konfig.dlazdice.obklad?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([
      ['o120', ['ob1']],
      ['moz', ['ob2']],
    ])
    expect(pridajPodlaPrepojenia(k, r.konfig, 'obklad').pridane).toEqual([])
    const start: RychlyStart = {
      id: 's',
      nazov: 'S',
      ikona: 'i',
      vyskyty: [
        { dlazdica: 'dlazba', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true },
        { dlazdica: 'obklad', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true },
      ],
    }
    const s = pridajZoStartu(k.definicia, start, konfigK17(), m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov(), zdroje(), zdroje())
    expect(s.konfig.dlazdice.dlazba?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([['d60', ['pl1', 'pl2']]])
    expect(s.konfig.dlazdice.obklad?.vyskyty.map((v) => [v.parametre.vyrobok, v.plochy])).toEqual([
      ['o120', ['ob1']],
      ['moz', ['ob2']],
    ])
    // štart do pridaných kariet: plochy, ktoré karty majú, sa nezopakujú; nová plocha 01 pribudne do tej istej voľby
    const doKariet = pridajZoStartu(k.definicia, start, s.konfig, m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov('x'), zdroje(), zdroje())
    expect(doKariet.konfig.dlazdice.dlazba).toBe(s.konfig.dlazdice.dlazba)
    const jedna = konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] })] })
    expect(pridajZoStartu(k.definicia, start, jedna, m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov('y'), zdroje(), zdroje()).konfig.dlazdice.dlazba?.vyskyty.map((v) => v.plochy)).toEqual([['pl1', 'pl2']])
    const bezPrepojenia: RychlyStart = { ...start, vyskyty: [{ dlazdica: 'dlazba', miestnosti: null, parametre: { vyrobok: 'd60' }, mnozstvo: null }] }
    expect(pridajZoStartu(k.definicia, bezPrepojenia, konfigK17(), m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov(), zdroje()).konfig.dlazdice.dlazba?.vyskyty[0]?.plochy).toEqual(['pl1', 'pl2'])
    expect(pridajZoStartu(k.definicia, bezPrepojenia, konfigK17(), m, VYCHODZI_VYPOCET_MIESTNOSTI, idVyskytov()).konfig.dlazdice.dlazba?.vyskyty[0]?.plochy).toBeUndefined()
  })
})

describe('09 ako druhý závislý modul od 01 (zosúladenie a strážca s 02)', () => {
  const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
  const DEF = { ...definicie0102(), [DEFINICIA_K17_ID]: definiciaK17() }
  const AKTIVNE = { 'stavba-praca': DEFINICIA_01_ID, 'stavba-material': DEFINICIA_02_ID, [KOD_09]: DEFINICIA_K17_ID }
  let n = 0
  const noveId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  const aplikuj = (r: Rozpocet, ops: readonly Operacia[]): Rozpocet => {
    const v = aplikujDavku(r, ops)
    if (!v.ok) throw new Error(v.chyba.sprava)
    return v.rozpocet
  }
  const k01s = (miestnosti: string[]) =>
    prazdnyKonfig({
      dlazdice: {
        dlazba: { zapnuta: true, vyskyty: [vyskytK17('pl1', { miestnosti })] },
        nivelizacia: { zapnuta: true, vyskyty: [vyskyt('n1', { miestnosti: ['m1'], parametre: { hr: 'h3' } })] },
      },
    })
  const riadok09 = (r: Rozpocet, kluc: string) => r.moduly.find((x) => x.kod === KOD_09)?.polozky.find((p) => p.konfigKluc === kluc)?.mnozstvo

  /** 01 s dlažbou a nivelizáciou, 02 s materiálom k nivelizácii, 09 s dlažbou nad pokládkou 01 – všetko zosúladené. */
  function zaklad(): Rozpocet {
    const r0 = rozpocet0102()
    const m01 = r0.moduly[0] as Rozpocet['moduly'][number]
    let r: Rozpocet = { ...r0, moduly: [...r0.moduly, { ...m01, kod: KOD_09, poradie: 9, nazov: 'Batérie / sanita', konfig: null }] }
    r = aplikuj(r, operacieKonfiguratora(r, DEF, { modul: 'stavba-praca', konfig: k01s(['m5', 'm6']) }, noveId))
    r = aplikuj(r, operacieKonfiguratora(r, DEF, { modul: 'stavba-material', konfig: konfig02({ matNivelizacia: [vyskyt('g1')] }) }, noveId))
    return aplikuj(r, operacieKonfiguratora(r, DEF, { modul: KOD_09, konfig: konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] })] }) }, noveId))
  }

  it('zmena 01 zosúladí 02 aj 09 v jednej dávke; strážca ju prijme', () => {
    const r = zaklad()
    expect(riadok09(r, 'd1:hl')).toBe('6.48')
    expect(zavisleModuly(r, DEF, ['stavba-praca'])).toEqual(['stavba-material', KOD_09])
    const ops = operacieKonfiguratora(r, DEF, { modul: 'stavba-praca', konfig: k01s(['m5']) }, noveId)
    expect(new Set(ops.filter((o) => 'modul' in o).map((o) => (o as { modul: string }).modul))).toEqual(new Set(['stavba-praca', KOD_09]))
    const po = aplikuj(r, ops)
    // Kúpeľňa 4,32 m² + 10 % = 4,75 → 5 balení po 1,08 = 5,40 m²
    expect(riadok09(po, 'd1:hl')).toBe('5.4')
    expect(chybaStrazcu(r, po, DEF, AKTIVNE)).toBeNull()
  })

  it('dávka bez zosúladenia 09 strážca odmietne pri 09; doplnZavisle doplní 02 aj 09 a je idempotentné', () => {
    const r = zaklad()
    const vypni: Operacia[] = [{ typ: 'modul.uprav', modul: 'stavba-praca', zmeny: { zapnuty: false } }]
    const doplnene = doplnZavisle(r, DEF, vypni, noveId)
    const moduly = new Set(doplnene.slice(1).map((o) => (o as { modul: string }).modul))
    expect(moduly).toEqual(new Set(['stavba-material', KOD_09]))
    expect(chybaStrazcu(r, aplikuj(r, doplnene), DEF, AKTIVNE)).toBeNull()
    expect(doplnZavisle(r, DEF, doplnene, noveId)).toEqual(doplnene)
    const bez09 = doplnene.filter((o) => (o as { modul?: string }).modul !== KOD_09)
    expect(chybaStrazcu(r, aplikuj(r, bez09), DEF, AKTIVNE)).toEqual({ sprava: 'Riadok vzniká z voľby konfigurátora – zmeňte voľbu.', modul: KOD_09, zavisla: true })
    expect(riadok09(aplikuj(r, doplnene), 'd1:hl')).toBeUndefined()
  })
})

describe('doplnky koordinátora: 40 súčastí, bez predvolenej voľby', () => {
  const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
  const bezPredvolenej = () => {
    const d = definiciaK17()
    const typ = dl(d, 'umyvadlo').parametre[0] as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>
    typ.predvolena = null
    typ.bezPredvolenej = true
    return d
  }

  it('dlaždica smie mať 31 aj 40 súčastí, 41 nie', () => {
    const d = definiciaK17()
    const u = dl(d, 'umyvadlo')
    const sucast = u.sucasti[1]!
    u.sucasti = [u.sucasti[0]!, ...Array.from({ length: 30 }, (_, i) => ({ ...sucast, id: `s${i}` }))]
    expect(overDefiniciu(d).ok).toBe(true)
    u.sucasti.push(...Array.from({ length: 9 }, (_, i) => ({ ...sucast, id: `t${i}` })))
    expect(overDefiniciu(d).ok).toBe(true)
    u.sucasti.push({ ...sucast, id: 'navyse' })
    expect(overDefiniciu(d).ok).toBe(false)
  })

  it('bez predvolenej: overenie iba s `predvolena: null`; nový výskyt bez voľby, riadok súčasti bez ceny; po voľbe s cenou', () => {
    expect(overDefiniciu(bezPredvolenej()).ok).toBe(true)
    const zla = bezPredvolenej()
    ;(dl(zla, 'umyvadlo').parametre[0] as { predvolena: string | null }).predvolena = 'doska'
    expect(overDefiniciu(zla)).toMatchObject({ ok: false, chyby: [{ sprava: 'Bez predvolenej voľby nemôže mať parameter predvolenú voľbu.' }] })
    const d = bezPredvolenej()
    expect(predvolenaHodnota(dl(d, 'umyvadlo').parametre[0]!)).toBeNull()
    const k = kontext({ definicia: d })
    const z = zapniDlazdicu(k, konfigK17(), 'umyvadlo')
    const v = z.konfig.dlazdice.umyvadlo?.vyskyty[0] as Vyskyt
    expect(Object.hasOwn(v.parametre, 'typ')).toBe(false)
    const g = generujModul({ definicia: d, konfig: z.konfig, miestnosti: m, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: BEZ_01 })
    expect(g.chyby).toEqual([])
    expect(g.riadky.find((r) => r.konfigKluc === `${v.id}:umyvadlo`)).toMatchObject({ katalogPolozkaId: null, nakupMj: null })
    const zvolene = zvolParameter(z.konfig, 'umyvadlo', v.id, 'typ', 'doska')
    const g2 = generujModul({ definicia: d, konfig: zvolene, miestnosti: m, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: BEZ_01 })
    expect(g2.riadky.find((r) => r.konfigKluc === `${v.id}:umyvadlo`)?.nakupMj).toBe('75')
    // neznáma hodnota je chyba ako doteraz
    const zla2 = zvolParameter(z.konfig, 'umyvadlo', v.id, 'typ', 'nic')
    expect(generujModul({ definicia: d, konfig: zla2, miestnosti: m, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: BEZ_01 }).chyby.map((c) => c.kod)).toEqual(['neznamaVolba'])
  })

  it('bez predvolenej: zosúladenie a strážca unesú výskyt bez voľby (kanonický tvar bez kľúča)', () => {
    const d = bezPredvolenej()
    const DEF = { [DEFINICIA_K17_ID]: d }
    const r0 = rozpocet0102()
    const r: Rozpocet = { ...r0, moduly: [{ ...(r0.moduly[0] as Rozpocet['moduly'][number]), kod: KOD_09, nazov: 'Batérie / sanita', konfig: null }] }
    let n = 0
    const konfig = konfigK17({ umyvadlo: [vyskytK17('u1', { rozmiestnenie: { miestnosti: { m5: '1' }, inde: '0' } })] })
    const ops = operacieKonfiguratora(r, DEF, { modul: KOD_09, konfig }, () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`)
    const v = aplikujDavku(r, ops)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(chybaStrazcu(r, v.rozpocet, DEF, { [KOD_09]: DEFINICIA_K17_ID })).toBeNull()
    expect(normalizujVyskyt(konfig.dlazdice.umyvadlo!.vyskyty[0]!).parametre).toEqual({})
  })
})
