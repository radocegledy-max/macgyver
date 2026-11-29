/**
 * Kolo k19, balík B1 (docs/KOLO-K19.md §4): pôvodné položky a pravdivé vety dynamického konfigurátora.
 * - A1 – pôvodné položky (počet aj suma) pri štartoch a v ozname po prvom pridaní;
 * - A2 – návrhy v module s pôvodnými položkami (pás prepojenia, odporúčanie z iného konfigurátora, pás doplnenia) a
 *   súvislosti (spätná, prepojenie, zákazka) netvrdia „chýba“;
 * - A3 – zapnutá karta prepojenia patrí do „Už sú v zákazke“, nie medzi nepridané;
 * - A5 – miestnosť pridaná neskôr: pás „… zatiaľ nie je v: …“, jeden krok Pridať, popis „celý byt okrem: …“;
 * - B2 – cena MJ v rozpočte naživo na 2 – 4 desatinné miesta; B3 – položky bez množstva a skok na prvú.
 */
import { describe, expect, it } from 'vitest'

import { vypocitajModul, type Modul, type Rozpocet } from '@/lib/kalkulacia'
import { generujModul, konfigZRychlehoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import type { KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'
import { aplikujDavku, novaPolozka, pridajPolozku, pridajSekciu } from '@/lib/operacie'
import { BEZ_01, definiciaK17, konfigK17, snimkaK17, vecK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, vstup01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, konfig05, podlaha05, rozpocet05 } from '@/lib/testy/podlaha'
import { DEFINICIA_07_ID, definicia07, rozpocetModulu } from '@/lib/testy/okna'
import { DEFINICIA_09_ID, definicia09, prazdnyKonfig09, rozpocet09 } from '@/lib/testy/sanita'
import { DEFINICIA_03_ID, definicia03, konfig03, prazdnyKonfig03, rozpocet03, vec } from '@/lib/testy/zdravotechnika'
import { doplnMiestnostiVyskytov, zapniDlazdicu, type KontextAkcie } from './akcie'
import { nepridaneZoStartu, vetyNepridania } from './nepridane'
import {
  doplnenieZakazky,
  kratkoVyskytu,
  noveMiestnosti,
  odporucaniaKroku,
  oznamPrvejDlazdice,
  pasNovejMiestnosti,
  pasPrepojenia,
  povodnePolozky,
  rychleStarty,
  textBezMnozstva,
  VETA_NAVRHU_PRI_POVODNYCH,
  vetaPovodnychOznamu,
  vetaPovodnychStartu,
  zoznamRozpoctu,
  type ZakladPohladu,
} from './pohlad'
import { suvislostiModulu, suvislostiSpatne } from './suvislosti'

const NB = /[  ]/g
const t = (x: string) => x.replace(NB, ' ')
const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const M = miestnostiVzoru()
const POVODNE = { pocet: 51, suma: '9 133,58 €' }

/** Modul 01 s ručnými (pôvodnými) položkami: predmet, množstvo (null = bez), nákup / MJ. */
function sPovodnymi(polozky: readonly { id: string; predmet: string; mnozstvo: string | null; nakupMj: string | null }[]): { modul: Modul; vm: ReturnType<typeof vypocitajModul> } {
  const sek = aplikujDavku(rozpocet01(), pridajSekciu('stavba-praca', 's-povodna', 'Pôvodné'))
  if (!sek.ok) throw new Error(sek.chyba.sprava)
  let r: Rozpocet = sek.rozpocet
  for (const p of polozky) {
    const a = aplikujDavku(r, pridajPolozku('stavba-praca', 's-povodna', novaPolozka(p.id, { predmet: p.predmet, mj: 'm2', mnozstvo: p.mnozstvo, nakupMj: p.nakupMj })))
    if (!a.ok) throw new Error(a.chyba.sprava)
    r = a.rozpocet
  }
  const modul = r.moduly[0] as Modul
  return { modul, vm: vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' }) }
}

describe('A1 – pôvodné položky pri štartoch a v ozname', () => {
  it('počet aj s položkami bez množstva (ako „Pôvodné položky (N)“), suma z enginu; bez pôvodných null', () => {
    const { modul, vm } = sPovodnymi([
      { id: 'p-1', predmet: 'Omietka', mnozstvo: '10', nakupMj: '5' },
      { id: 'p-2', predmet: 'Bez množstva', mnozstvo: null, nakupMj: '5' },
      { id: 'p-3', predmet: 'Nula', mnozstvo: '0', nakupMj: '5' },
    ])
    const p = povodnePolozky(modul.polozky, vm)
    expect(p && [p.pocet, t(p.suma)]).toEqual([3, '60,00 €'])
    expect(zoznamRozpoctu(definicia01(), generujModul(vstup01(prazdnyKonfig())), modul.polozky, vm).povodne?.nazov).toBe('Pôvodné položky (3)')
    expect(povodnePolozky([{ id: 'g', konfigKluc: 'v1:hl' }], vm)).toBeNull()
  })

  it('veta nad štartmi, dovetok oznamu; prvá dlaždica v module s pôvodnými – oznam, ďalšia ani modul bez pôvodných nie', () => {
    expect(t(vetaPovodnychStartu(POVODNE))).toBe('V tomto konfigurátore sú pôvodné položky (51 · 9 133,58 €). Štart sa pridá k nim – ak ich chcete nahradiť, najprv ich odoberte.')
    expect(t(vetaPovodnychOznamu(POVODNE))).toBe('Pôvodné položky (51 · 9 133,58 €) ostali – ak ich chcete nahradiť, odoberte ich.')
    const d = definicia01()
    expect(t(oznamPrvejDlazdice({ definicia: d, konfig: prazdnyKonfig(), povodne: POVODNE }, 'Parapety') ?? '')).toBe('Pridané: Parapety. Pôvodné položky (51 · 9 133,58 €) ostali – ak ich chcete nahradiť, odoberte ich.')
    const k: KontextAkcie = { definicia: d, miestnosti: M, vypocet: V, noveId: idVyskytov('a') }
    expect(oznamPrvejDlazdice({ definicia: d, konfig: zapniDlazdicu(k, prazdnyKonfig(), 'omietka').konfig, povodne: POVODNE }, 'Parapety')).toBeNull()
    expect(oznamPrvejDlazdice({ definicia: d, konfig: prazdnyKonfig(), povodne: null }, 'Parapety')).toBeNull()
    expect(oznamPrvejDlazdice({ definicia: d, konfig: prazdnyKonfig() }, 'Parapety')).toBeNull()
  })

  it('karty štartov sa pôvodnými položkami nemenia (štart nič nenahrádza)', () => {
    const z: ZakladPohladu = { definicia: definicia01(), konfig: prazdnyKonfig(), miestnosti: M, vypocet: V, prirazka: '0.2', cenyDefinicie: null }
    expect(rychleStarty({ ...z, povodne: POVODNE })).toEqual(rychleStarty(z))
  })
})

describe('B2, B3 – rozpočet naživo: cena MJ ako v PDF, položky bez množstva', () => {
  it('cena MJ 2 – 4 desatinné miesta; bez množstva = počet a skok na prvú pôvodnú', () => {
    const { modul, vm } = sPovodnymi([
      { id: 'p-1', predmet: 'Nivelizácia', mnozstvo: '64.19', nakupMj: '6.493' },
      { id: 'p-2', predmet: 'Celé centy', mnozstvo: '2', nakupMj: '10' },
      // fáza C: 120,8333 × 1,2 = 144,99996 – na 4 miesta ako PDF (145,0000) → „145,00 €“, nie „145,0000 €“
      { id: 'p-5', predmet: 'Rozvod', mnozstvo: '3', nakupMj: '120.8333' },
      { id: 'p-3', predmet: 'Bez množstva', mnozstvo: null, nakupMj: '1' },
      { id: 'p-4', predmet: 'Tiež bez množstva', mnozstvo: null, nakupMj: '1' },
    ])
    const z = zoznamRozpoctu(definicia01(), generujModul(vstup01(prazdnyKonfig())), modul.polozky, vm)
    const riadky = z.povodne?.riadky ?? []
    // 6,493 × 1,2 = 7,7916 – „64,19 m² × 7,7916 €“ sedí na sumu 500,14 €
    expect(riadky.map((r) => [r.predmet, t(r.cena ?? ''), t(r.suma)])).toEqual([
      ['Nivelizácia', '7,7916 €', '500,14 €'],
      ['Celé centy', '12,00 €', '24,00 €'],
      ['Rozvod', '145,00 €', '435,00 €'],
      ['Bez množstva', '1,20 €', '—'],
      ['Tiež bez množstva', '1,20 €', '—'],
    ])
    expect([z.bezMnozstva, z.prvaBezMnozstva]).toEqual([2, { druh: 'polozka', id: 'p-3' }])
    expect(t(textBezMnozstva(2))).toBe('2 položky bez množstva – doplňte ho')
    expect(t(textBezMnozstva(36))).toBe('36 položiek bez množstva – doplňte ho')
  })
})

// ---------------------------------------------------------------------------------------------------------------
// A2 – návrhy a súvislosti pri pôvodných položkách
// ---------------------------------------------------------------------------------------------------------------

describe('A2 – návrhy v module s pôvodnými položkami', () => {
  const D = definiciaK17()
  const zk = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({ definicia: D, miestnosti: M, vypocet: V, prirazka: '0.2', cenyDefinicie: snimkaK17(), zdroje: BEZ_01, konfig, ...x })
  const ine03: Record<string, ZdrojPrac> = { zdravotechnika: { zapnuty: true, definicia: definicia03(), konfig: konfig03({ umyvadlo: [vec('z1', { m5: 1, m6: 1 })] }) } }
  const krok = D.kroky.find((k) => k.id === 'veci')!

  it('pás prepojenia: veta povie, že návrh sa pridá k pôvodným položkám', () => {
    const bez = pasPrepojenia(zk(konfigK17(), { ine: ine03 }), krok)
    const s = pasPrepojenia(zk(konfigK17(), { ine: ine03, povodne: POVODNE }), krok)
    expect(s && t(s.veta)).toBe(`${t(bez?.veta ?? '')} ${VETA_NAVRHU_PRI_POVODNYCH}`)
    expect(s?.tlacidlo).toBe(bez?.tlacidlo)
  })

  it('odporúčanie z iného konfigurátora dovetok má, odporúčanie kroku nie', () => {
    const k: KontextAkcie = { definicia: definicia01(), miestnosti: M, vypocet: V, noveId: idVyskytov('s') }
    const ine = { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: zapniDlazdicu(k, zapniDlazdicu(k, prazdnyKonfig(), 'stierkovanie').konfig, 'malba').konfig } }
    const d03 = definicia03()
    const z03 = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({ definicia: d03, konfig, miestnosti: M, vypocet: V, prirazka: '0.2', cenyDefinicie: null, ...x })
    expect(odporucaniaKroku(z03(prazdnyKonfig03(), { ine, povodne: POVODNE }), d03.kroky[3]!)[0]?.povodne).toBe(VETA_NAVRHU_PRI_POVODNYCH)
    expect(odporucaniaKroku(z03(prazdnyKonfig03(), { ine }), d03.kroky[3]!)[0]).not.toHaveProperty('povodne')
    // odporúčanie kroku (nie z iného konfigurátora) – bez dovetku
    const [vlastne] = odporucaniaKroku(z03(konfig03({ wc: [vec('w', { m6: 1 })] }), { povodne: POVODNE }), d03.kroky[4]!)
    expect(vlastne && 'povodne' in vlastne).toBe(false)
  })

  it('pás doplnenia: „by sa hodilo“ + dovetok; obsahy zákazky v 1. páde bez predložky (C1)', () => {
    const okna = { okna: { nazov: 'Okná', polozky: [{ predmet: 'Okno', sekcia: 'Okná' }] } }
    const k = konfigK17({ koordinacia: [vyskytK17('ko')] })
    const p = doplnenieZakazky(zk(k, { obsah: okna, povodne: POVODNE }))
    expect(p && t(p.veta)).toBe(`Podľa zákazky by sa hodilo: Dohľad pri osádzaní okien (okná) · 1 hod. ${VETA_NAVRHU_PRI_POVODNYCH}`)
    const d2 = definiciaK17()
    const koordinacia = d2.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === 'koordinacia')!
    koordinacia.kZakazke = { obsah: [{ modul: 'baterie', co: 'batérie a sanita' }] }
    const dve = doplnenieZakazky(zk(konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 })] }), { definicia: d2, obsah: { ...okna, baterie: { nazov: 'Batérie', polozky: [{ predmet: 'Batéria', sekcia: '' }] } } }))
    expect(dve && t(dve.veta)).toBe('Podľa zákazky (okná, batérie a sanita) ešte chýba: Dohľad pri osádzaní okien a Koordinácia · 5 hod.')
  })
})

describe('A2 – súvislosti netvrdia „chýba“ o module s pôvodnými položkami', () => {
  const KONF: KonfiguratoryZakazky = {
    definicie: { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_03_ID]: definicia03(), [DEFINICIA_05_ID]: definicia05(), [DEFINICIA_07_ID]: definicia07(), [DEFINICIA_09_ID]: definicia09() },
    aktivne: { 'stavba-praca': DEFINICIA_01_ID, zdravotechnika: DEFINICIA_03_ID, podlaha: DEFINICIA_05_ID, okna: DEFINICIA_07_ID, 'baterie-sanita-obklad-dlazba-radiatory': DEFINICIA_09_ID },
  }
  const vyskyt = (id: string, miestnosti: string[], parametre: Vyskyt['parametre'] = {}): Vyskyt => ({ id, parametre, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
  const k01 = (dlazdice: Record<string, Vyskyt[]>) => prazdnyKonfig({ dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, v]) => [id, { zapnuta: true, vyskyty: v }])) })
  const zakazka = (moduly: Modul[]): Rozpocet => ({ ...rozpocet01(null), miestnosti: M, moduly: moduly.map((m, i) => ({ ...m, poradie: i + 1, zapnuty: true })) })
  const m01 = (konfig: KonfigModulu | null) => ({ ...(rozpocet01(null).moduly[0] as Modul), konfig })
  /** modul s jednou pôvodnou položkou (riadok bez kľúča konfigurátora) */
  const sPovodnou = (m: Modul): Modul => ({ ...m, polozky: [...m.polozky, { ...(rozpocet01().moduly[0]?.polozky[0] as Modul['polozky'][number]), id: `pov-${m.kod}`, konfigKluc: null, predmet: 'Okno plastové' }] })

  it('spätná súvislosť: cieľ s pôvodnými položkami – „skontrolujte tam, či je medzi nimi: okno“, odkaz ostáva', () => {
    const m07 = rozpocetModulu('okna', '0', null, M).moduly[0] as Modul
    const sParapetmi = m01(k01({ parapety: [{ ...vyskyt('pa', []), kusy: '2' }] }))
    expect(suvislostiSpatne(zakazka([sParapetmi, sPovodnou(m07)]), KONF, 'stavba-praca')).toEqual([
      { kod: 'spatne:okna', text: 'V konfigurátore Okná sú pôvodné položky – skontrolujte tam, či je medzi nimi: okno.', cin: { druh: 'odkaz', href: '/modul/okna', text: 'Otvoriť konfigurátor Okná' } },
    ])
    expect(suvislostiSpatne(zakazka([sParapetmi, m07]), KONF, 'stavba-praca')[0]?.text).toBe('V konfigurátore Okná ešte chýba: okno – podľa toho, čo je tu (Parapety).')
  })

  it('prepojenie 05 ↔ 01: podlaha bez pokládky pri 01 s pôvodnými, pokládka bez podlahy pri 05 s pôvodnými', () => {
    const pokladka = k01({ plavajuca: [vyskyt('pl', ['m1'], { typ: 'lam' })] })
    const m05 = (konfig: KonfigModulu | null) => rozpocet05(konfig).moduly[0] as Modul
    const podlahy = konfig05({ podlaha: [podlaha05('p', 'laminat', ['m1', 'm3'])] })
    const texty = (r: Rozpocet) => suvislostiModulu(r, KONF.definicie, 'podlaha').map((x) => [x.kod, x.text])
    expect(texty(zakazka([m01(pokladka), m05(podlahy)]))).toContainEqual(['prepojenie:podlaha:bezPokladky', 'V miestnosti Spálňa je nová podlaha, ale v Stavbe – práca sa tam plávajúca podlaha neráta.'])
    expect(texty(zakazka([sPovodnou(m01(pokladka)), m05(podlahy)]))).toContainEqual(['prepojenie:podlaha:bezPokladky', 'V miestnosti Spálňa je nová podlaha – v Stavbe – práca sú pôvodné položky, skontrolujte tam, či je medzi nimi: plávajúca podlaha.'])
    const sirsia = k01({ plavajuca: [vyskyt('pl', ['m1', 'm3', 'm4'], { typ: 'lam' })] })
    const bezPodlahy = texty(zakazka([m01(sirsia), sPovodnou(m05(podlahy))])).find((x) => x[0] === 'prepojenie:podlaha:bezPodlahy')
    expect(bezPodlahy?.[1]).toMatch(/ v miestnosti Detská izba – v tomto konfigurátore sú pôvodné položky, návrh sa pridá k nim\.$/)
  })

  it('prepojenie vecí 09 ↔ 03: „tu bez tam“ pri 03 s pôvodnými, „tam bez tu“ pri 09 s pôvodnými', () => {
    const m03 = (konfig: KonfigModulu) => rozpocet03(konfig, M).moduly[0] as Modul
    const s03 = konfig03({ umyvadlo: [vec('u', { m5: 1 })] })
    const s09 = { ...prazdnyKonfig09(), dlazdice: { umyvadlo: { zapnuta: true, vyskyty: [vec('u9', { m6: 1 })] } } }
    const m09 = (konfig: KonfigModulu | null) => rozpocet09(konfig, M).moduly[0] as Modul
    const texty = (r: Rozpocet) => suvislostiModulu(r, KONF.definicie, 'baterie-sanita-obklad-dlazba-radiatory').map((x) => x.text)
    const zaklad = texty(zakazka([m03(s03), m09(s09)]))
    expect(zaklad).toContain('V miestnosti WC je umývadlo, ale v konfigurátore Zdravotechnika sa tam umývadlo neráta.')
    expect(texty(zakazka([sPovodnou(m03(s03)), m09(s09)]))).toContain('V miestnosti WC je umývadlo – v konfigurátore Zdravotechnika sú pôvodné položky, skontrolujte tam, či je medzi nimi: umývadlo.')
    const tam = texty(zakazka([m03(s03), sPovodnou(m09(s09))])).find((x) => x.startsWith('V Zdravotechnike sa montuje umývadlo'))
    expect(tam).toBe('V Zdravotechnike sa montuje umývadlo v miestnosti Kúpeľňa – v tomto konfigurátore sú pôvodné položky, návrh sa pridá k nim.')
  })
})

// ---------------------------------------------------------------------------------------------------------------
// A3 – zapnutá karta prepojenia
// ---------------------------------------------------------------------------------------------------------------

describe('A3 – štart s kartou prepojenia, ktorú modul už má', () => {
  it('09 Kúpeľňa s vaňou po Kúpeľni so sprchou: Dlažba a Obklad sú „už v zákazke“, nie „Nepridané“', () => {
    const d = definicia09()
    const d01 = definicia01()
    let n = 0
    const id = () => `k${++n}`
    const s01: ZdrojPrac = { zapnuty: true, definicia: d01, konfig: konfigZRychlehoStartu(d01, d01.rychleStarty.find((s) => s.id === 'kupelna')!, prazdnyKonfig(), M, V, id) }
    const ine = { 'stavba-praca': s01, zdravotechnika: { zapnuty: false, definicia: null, konfig: null } }
    const sprcha = konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === 'sprcha')!, prazdnyKonfig09(), M, V, id, { 'stavba-praca': s01 }, ine)
    expect(['dlazba', 'obklad'].every((x) => (sprcha.dlazdice[x]?.vyskyty.length ?? 0) > 0)).toBe(true)
    const vana = d.rychleStarty.find((s) => s.id === 'vana')!
    const r = nepridaneZoStartu({ definicia: d, konfig: sprcha, miestnosti: M, vypocet: V, zdroje: { 'stavba-praca': s01 }, ine }, vana)
    expect(r.uz.map((x) => x.nazov)).toEqual(['Dlažba', 'Obklad'])
    expect(r.casti.some((c) => c.druh === 'dlazdice' && c.dlazdice.some((x) => x.id === 'dlazba' || x.id === 'obklad'))).toBe(false)
    expect(vetyNepridania(r, vana).nepridane ?? '').not.toContain('Dlažba')
    // prázdny 09 – karty štart pridá, nič „už v zákazke“ nie je
    expect(nepridaneZoStartu({ definicia: d, konfig: prazdnyKonfig09(), miestnosti: M, vypocet: V, zdroje: { 'stavba-praca': s01 }, ine }, vana).uz).toEqual([])
    // fáza C: druhýkrát (vaňa už je, štart nepridá nič) – Dlažba a Obklad ostávajú „už v zákazke“
    const sVanou = konfigZRychlehoStartu(d, vana, sprcha, M, V, id, { 'stavba-praca': s01 }, ine)
    const znova = nepridaneZoStartu({ definicia: d, konfig: sVanou, miestnosti: M, vypocet: V, zdroje: { 'stavba-praca': s01 }, ine }, vana)
    expect(znova.nic).toBe(true)
    expect(znova.uz.map((x) => x.nazov)).toEqual(['Dlažba', 'Obklad'])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// A5 – miestnosť pridaná neskôr
// ---------------------------------------------------------------------------------------------------------------

describe('A5 – miestnosť pridaná neskôr', () => {
  const d = definicia01()
  const bezChodby: Miestnost[] = M.filter((m) => m.kod !== 'm7')
  let n = 0
  const id = () => `n${++n}`
  const kompletna = konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === 'kompletna')!, prazdnyKonfig(), bezChodby, V, id)
  const z = (konfig: KonfigModulu, miestnosti: readonly Miestnost[] = M) => ({ definicia: d, konfig, miestnosti })

  it('nová miestnosť bez práce, kým výskyty majú celý byt: pás, jeden krok Pridať, popis „celý byt okrem: Chodba“', () => {
    const nove = noveMiestnosti(z(kompletna))
    expect(nove?.kody).toEqual(['m7'])
    expect(nove?.ciele.length).toBeGreaterThan(1)
    const pas = pasNovejMiestnosti(z(kompletna))
    expect(pas?.veta).toMatch(/^Chodba zatiaľ nie je v: .+\.$/)
    expect(pas?.oznam).toMatch(/^Pridané: Chodba – /)
    const prvy = nove!.ciele[0]!
    const v = kompletna.dlazdice[prvy.dlazdica]!.vyskyty.find((x) => x.id === prvy.vyskyt)!
    const gen = generujModul({ ...vstup01(kompletna), miestnosti: M })
    const kratko = gen.vyskyty[v.id]!.kratko
    expect(kratko).toMatch(/Obývačka, Kuchyňa a 4 ďalšie$/)
    expect(kratkoVyskytu(z(kompletna), nove, v, { kratko })).toBe(kratko.replace(/Obývačka, Kuchyňa a 4 ďalšie$/, 'celý byt okrem: Chodba'))
    // Pridať: jedna zmena, potom pás nie je a popis je znova „celý byt“
    const po = doplnMiestnostiVyskytov(d, kompletna, nove!.ciele, nove!.kody)
    expect(nove!.ciele.every((c) => po.dlazdice[c.dlazdica]!.vyskyty.find((x) => x.id === c.vyskyt)!.miestnosti.includes('m7'))).toBe(true)
    expect(noveMiestnosti(z(po))).toBeNull()
    expect(kratkoVyskytu(z(po), noveMiestnosti(z(po)), v, { kratko: 'celý byt' })).toBe('celý byt')
  })

  it('dve nové miestnosti: „… a … zatiaľ nie sú v“; úmyselne vynechaná (je v inej práci) sa nehlási; bez celého bytu nič', () => {
    const dve = konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === 'kompletna')!, prazdnyKonfig(), M.filter((m) => m.kod !== 'm7' && m.kod !== 'm6'), V, id)
    expect(pasNovejMiestnosti(z(dve))?.veta).toMatch(/^WC a Chodba zatiaľ nie sú v: /)
    // celý byt nad všetkými miestnosťami, z jedného výskytu vynechaná kúpeľňa – kúpeľňa je v iných prácach
    const vsetky = konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === 'kompletna')!, prazdnyKonfig(), M, V, id)
    const [dlId, stav] = Object.entries(vsetky.dlazdice).find(([, s]) => s.vyskyty.some((v) => v.miestnosti.length === M.length))!
    const bezKupelne = { ...vsetky, dlazdice: { ...vsetky.dlazdice, [dlId]: { ...stav, vyskyty: stav.vyskyty.map((v) => (v.miestnosti.length === M.length ? { ...v, miestnosti: v.miestnosti.filter((x) => x !== 'm5') } : v)) } } }
    expect(noveMiestnosti(z(bezKupelne))).toBeNull()
    // prázdny konfigurátor, malá zákazka, výskyt s vlastným množstvom
    expect(noveMiestnosti(z(prazdnyKonfig()))).toBeNull()
    expect(noveMiestnosti(z(kompletna, M.slice(0, 2)))).toBeNull()
    const vlastne = { ...kompletna, dlazdice: Object.fromEntries(Object.entries(kompletna.dlazdice).map(([k, s]) => [k, { ...s, vyskyty: s.vyskyty.map((v) => ({ ...v, vlastne: '10' })) }])) }
    expect(noveMiestnosti(z(vlastne))).toBeNull()
  })

  it('dlaždica s kusmi po miestnostiach (vec) miestnosť „použije“; kratko iného výskytu sa nemení', () => {
    const nove = noveMiestnosti(z(kompletna))
    expect(kratkoVyskytu(z(kompletna), nove, { id: 'iny', miestnosti: [] }, { kratko: 'Kúpeľňa' })).toBe('Kúpeľňa')
    expect(kratkoVyskytu(z(kompletna), null, { id: 'iny', miestnosti: [] }, { kratko: 'Kúpeľňa' })).toBe('Kúpeľňa')
    const k: KonfigModulu = { ...kompletna, dlazdice: { ...kompletna.dlazdice, vec: { zapnuta: true, vyskyty: [{ ...vecK17('x', { m7: 1 }) }] } } }
    expect(noveMiestnosti(z(k))).toBeNull()
  })

  it('fáza C k19: výber časti bytu (práce iba v Kúpeľni a WC) nie je miestnosť pridaná neskôr', () => {
    const kupelna = konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === 'kupelna')!, prazdnyKonfig(), M, V, id)
    expect(noveMiestnosti(z(kupelna))).toBeNull()
    // nepoužitá miestnosť pred použitými (Obývačka) – nie je „pridaná neskôr“, ani keď je jediná
    const bezObyvacky = konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === 'kompletna')!, prazdnyKonfig(), M.filter((m) => m.kod !== 'm1'), V, id)
    expect(noveMiestnosti(z(bezObyvacky))).toBeNull()
  })
})

describe('A2 – prázdna definícia: rozpočet s modulom 01 a pôvodnými položkami v definíciách', () => {
  it('modul bez pôvodných položiek – súvislosti ako doteraz (kontrola sady definícií)', () => {
    const defs: Readonly<Record<string, DefiniciaKonfiguratora>> = { [DEFINICIA_01_ID]: definicia01() }
    expect(suvislostiModulu({ ...rozpocet01(null), miestnosti: M }, defs, 'stavba-praca')).toEqual([])
  })
})
