/**
 * Definície 07 Okná a 11 Dvere (docs/KONFIGURATOR-OKNA-DVERE.md §2.2, §3.2): `overDefiniciu` bez chýb aj so zdrojmi
 * 01 – 05 (odporúčania z 01, zhody počtov s dlaždicami 01), zod round-trip, položky a MJ definície, rýchle štarty nad
 * šablónami miestností firmy (aj bez vhodnej miestnosti → veta karty), naplnenie (riadok registra) a vynechanie zhody
 * počtov, ktorá s 01 nesedí. Tvar, nie kód: definícia nemá nič napevno podľa názvu miestnosti.
 */
import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { definiciaSchema, katalogyDefinicie, mjDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia01, idKatalogu01, idVyskytov } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia05 } from '@/lib/testy/podlaha'
import { odkazyTestu } from '@/lib/testy/naplnenie'
import { CENNIK_07, definicia07, idKatalogu07, prazdnyKonfig07, PRIRAZKA_07, vstup07 } from '@/lib/testy/okna'
import { CENNIK_11, definicia11, idKatalogu11, prazdnyKonfig11, PRIRAZKA_11, vstup11 } from '@/lib/testy/dvere'
import { ZAKLADNE_MJ } from '../naplnenie-spravy'
import { NAPLNENIE_DVERE } from '../naplnenie/dvere'
import { NAPLNENIE_OKNA } from '../naplnenie/okna'
import { vynechajZhody } from '../naplnenie/zhody-poctov'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from './stavba-praca'

const ZDROJE = { 'stavba-praca': definicia01(), 'stavba-material': definicia02(), zdravotechnika: definicia03(), elektroinstalacia: definicia04(), podlaha: definicia05() }
const chyby = (d: unknown, zdroje: Record<string, DefiniciaKonfiguratora> | null = ZDROJE) => {
  const v = overDefiniciu(d, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => `${c.cesta}: ${c.sprava}`)
}

/** Miestnosti novej zákazky zo šablón firmy (9 šablón 01, značky po naplnení 03 / 04 / 17 – `wc`, `chodba`, `spalna`). */
function sablony(): Miestnost[] {
  const navyse: Record<string, string[]> = { Chodba: ['chodba'], Spálňa: ['spalna'] }
  return SABLONY_MIESTNOSTI_01.map((m, i) => ({
    kod: `s${i + 1}`,
    nazov: m.nazov,
    poradie: i + 1,
    dlzka: m.dlzka,
    sirka: m.sirka,
    vyska: null,
    dvere: m.dvere,
    okna: m.okna,
    znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? []), ...(navyse[m.nazov] ?? [])],
  }))
}

describe.each([
  ['07 Okná', definicia07, CENNIK_07, idKatalogu07],
  ['11 Dvere', definicia11, CENNIK_11, idKatalogu11],
] as const)('definícia %s', (_, definicia, cennik, idKatalogu) => {
  it('prejde `overDefiniciu` bez zdrojov aj so zdrojmi 01 – 05; zod round-trip cez JSON', () => {
    const def = definicia()
    expect(chyby(def, null)).toEqual([])
    expect(chyby(def)).toEqual([])
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
  })

  it('položky definície = celý cenník modulu (firmy aj nové); MJ z číselníka; predaj z cenníka, údaje do riadku, prepis podľa položky', () => {
    const def = definicia()
    expect(katalogyDefinicie(def)).toEqual(Object.keys(cennik).map((n) => idKatalogu(n)).sort())
    const ciselnik = new Set(ZAKLADNE_MJ.map((m) => m.znacka))
    expect(mjDefinicie(def).filter((mj) => !ciselnik.has(mj))).toEqual([])
    expect(def).toMatchObject({ predajZCennika: true, udajeDoRiadku: true, prepisPodlaPolozky: true })
    expect(def.zlucitRiadky).toBeUndefined()
    expect(def.rozpocetPoSekciach).toBeUndefined()
  })

  it('zhody počtov a odporúčania odkazujú na dlaždice 01, ktoré 01 má; bez 01 v zdrojoch zhoda neprejde (naplnenie ju vynechá)', () => {
    const def = definicia()
    const d01 = definicia01()
    const dlazdice01 = new Set(d01.kroky.flatMap((k) => k.dlazdice.map((x) => x.id)))
    for (const z of def.zhodyPoctov ?? []) {
      expect(z.modul).toBe('stavba-praca')
      expect(dlazdice01.has(z.dlazdicaTam!)).toBe(true)
    }
    const bez01 = chyby(def, { podlaha: definicia05() })
    expect(bez01.length).toBeGreaterThan(0)
    expect(bez01.every((c) => /^(zhodyPoctov\.\d+\.dlazdicaTam|kroky\.\d+\.odporucania\.\d+)/.test(c))).toBe(true)
  })
})

describe('rýchle štarty nad šablónami miestností firmy', () => {
  it('07: štart „Všetky okná bytu“ = 3 233,28 € (Komora a Balkón okno nemajú); bez miestnosti s oknom veta karty', () => {
    const d07 = definicia07()
    const m = sablony()
    const p = pridajZoStartu(d07, d07.rychleStarty[0]!, prazdnyKonfig07(), m, V, idVyskytov('s'))
    expect(odhadVolieb({ ...vstup07(p.konfig, m, d07), prirazka: PRIRAZKA_07, sadzbaDph: '0.23' }).predaj.zaokruhlene).toBe('3233.28')
    const bezOkien = m.filter((x) => x.okna === 0)
    for (const s of d07.rychleStarty) {
      const q = pridajZoStartu(d07, s, prazdnyKonfig07(), bezOkien, V, idVyskytov('s'))
      expect(q.pridane).toEqual([])
      expect(q.preskocene.map((x) => x.dovod)).toEqual(['bezMiesta'])
    }
  })

  it('11: „Celý byt“ – otočné do 6 izieb (Chodba, Komora a Balkón nie) = 2 618,78 €; bez izieb „Iba interiérové dvere“ s vetou, „Celý byt“ iba vstupné a doprava', () => {
    const d11 = definicia11()
    const m = sablony()
    const p = pridajZoStartu(d11, d11.rychleStarty[0]!, prazdnyKonfig11(), m, V, idVyskytov('s'))
    expect(Object.keys(p.konfig.dlazdice.otocne!.vyskyty[0]!.rozmiestnenie!.miestnosti)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6'])
    expect(odhadVolieb({ ...vstup11(p.konfig, m, d11), prirazka: PRIRAZKA_11, sadzbaDph: '0.23' }).predaj.zaokruhlene).toBe('2618.78')
    const bezIzieb = m.filter((x) => !x.znacky.includes('izba'))
    const i = pridajZoStartu(d11, d11.rychleStarty[1]!, prazdnyKonfig11(), bezIzieb, V, idVyskytov('s'))
    expect([i.pridane, i.preskocene.map((x) => x.dlazdica.id)]).toEqual([[], ['otocne']])
    expect(d11.rychleStarty[1]!.bezMiesta).toBe('Zákazka nemá izbu, kuchyňu, kúpeľňu ani WC.')
    expect(pridajZoStartu(d11, d11.rychleStarty[0]!, prazdnyKonfig11(), bezIzieb, V, idVyskytov('s')).pridane.map((x) => x.dlazdica)).toEqual(['vstupneDvere', 'doprava'])
  })

  it('premenovaná miestnosť sa správa podľa značiek, nie podľa názvu (Obývačka → „Hosťovská“ dostane 3-dielne okno)', () => {
    const d07 = definicia07()
    const m = sablony().map((x) => (x.nazov === 'Obývačka' ? { ...x, nazov: 'Hosťovská' } : x))
    const p = pridajZoStartu(d07, d07.rychleStarty[0]!, prazdnyKonfig07(), m, V, idVyskytov('s'))
    expect(p.konfig.dlazdice.okno!.vyskyty.map((v) => [v.parametre.typ, Object.keys(v.rozmiestnenie!.miestnosti)])).toEqual([
      ['troj', ['s1']],
      ['dvoj', ['s2', 's3', 's4']],
    ])
  })
})

describe('naplnenie 07 a 11 (riadky registra)', () => {
  it('definícia nad odkazmi naplnenia: kód modulu, nové položky cez `kat`, zhody s položkami 01 cez `kat(…, "stavba-praca")`', () => {
    const k = odkazyTestu([])
    for (const n of [NAPLNENIE_OKNA, NAPLNENIE_DVERE]) {
      const def = n.definicia(k)
      expect(def.modulKod).toBe(n.kod)
      expect(chyby(def, null)).toEqual([])
      // odkazy testu: vlastný modul pod kľúčom „/názov“ (bez kódu)
      for (const p of n.novePolozky ?? []) expect(k.ids.has(`/${p.nazov}`)).toBe(true)
    }
    expect(NAPLNENIE_OKNA.novePolozky?.map((p) => [p.nazov, p.cena])).toEqual([
      ['Plastové okno 2-krídlové – 6 komorové s trojsklom', { druh: 'priklad', nakup: '520', predaj: '592.8' }],
      ['Plastové okno 1-krídlové – 6 komorové s trojsklom', { druh: 'priklad', nakup: '330', predaj: '376.2' }],
      ['Plastové balkónové dvere – 6 komorové s trojsklom', { druh: 'priklad', nakup: '480', predaj: '547.2' }],
      ['Vnútorný parapet plastový', { druh: 'priklad', nakup: '48', predaj: '54.72' }],
      ['Montáž a demontáž okna', { druh: 'priklad', nakup: '138.51', predaj: '138.51' }],
    ])
    expect(NAPLNENIE_DVERE.novePolozky?.map((p) => [p.nazov, p.sekcia, p.cena])).toEqual([['Kľučka interiérová s rozetami', 'Kovanie', { druh: 'priklad', nakup: '24', predaj: '30' }]])
    expect([...k.ids.keys()].filter((x) => x.startsWith('stavba-praca/')).sort()).toEqual([
      'stavba-praca/Montáž stavebného púzdra',
      'stavba-praca/Osadenie a nastavenie bezpečnostných dverí',
      'stavba-praca/Osadenie interiérových dverí',
      'stavba-praca/Úprava okenných špaliet a parapetov',
    ])
  })

  it('vynechajZhody: zhoda, ktorej dlaždica v 01 nie je, sa vynechá s vetou; ostatné ostanú; bez zhôd nič', () => {
    const d11 = definicia11()
    const d01 = definicia01()
    d01.kroky = d01.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((x) => x.id !== 'puzdro') }))
    const v = overDefiniciu(d11, { zdroje: { 'stavba-praca': d01 } })
    expect(v.ok).toBe(false)
    const cesty = v.ok ? [] : v.chyby.map((c) => c.cesta)
    // odporúčanie „posuvné dvere“ z 01 tiež nesedí – to vynechá spoločný pomocník, zhodu `vynechajZhody`
    expect(cesty).toEqual(['kroky.1.odporucania.1.zKonfiguratora.podmienka', 'zhodyPoctov.1.dlazdicaTam'])
    const x = vynechajZhody(d11, cesty)
    expect(x.vynechane).toEqual(['porovnanie počtu „Stavebné púzdra“ s konfigurátorom 01 Stavba – práca'])
    expect(x.definicia.zhodyPoctov?.map((z) => z.id)).toEqual(['interierove', 'vstupne'])
    const po = overDefiniciu(x.definicia, { zdroje: { 'stavba-praca': d01 } })
    expect(po.ok ? [] : po.chyby.map((c) => c.cesta)).toEqual(['kroky.1.odporucania.1.zKonfiguratora.podmienka'])
    // jediná zhoda 07 vynechaná = pole zmizne; iné cesty sa nedotknú
    const d07 = definicia07()
    expect(vynechajZhody(d07, ['zhodyPoctov.0.dlazdicaTam']).definicia.zhodyPoctov).toBeUndefined()
    expect(vynechajZhody(d07, ['kroky.0.odporucania.0'])).toEqual({ definicia: d07, vynechane: [] })
    expect(vynechajZhody({ ...d07, zhodyPoctov: undefined }, ['zhodyPoctov.0'])).toMatchObject({ vynechane: [] })
    expect(idKatalogu01('Montáž stavebného púzdra')).toMatch(/^00000000-/)
  })
})
