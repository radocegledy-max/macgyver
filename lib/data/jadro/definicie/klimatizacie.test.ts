/**
 * Definícia 17 Klimatizácie (docs/KONFIGURATOR-KLIMATIZACIE.md §2.2): `overDefiniciu` bez chýb aj so zdrojmi 01 – 05,
 * zod round-trip, položky a MJ definície, tvar podľa návrhu (dve veci s výkonom podľa plochy, násobok dĺžkou trasy,
 * „okrem“ pri mieste kusu a návrhu, tiché vety, zlúčené riadky), rýchle štarty nad šablónami firmy (aj bez vhodnej
 * miestnosti → veta karty) a riadok registra (nové súpravy, príklady prácam, značka `spalna`).
 */
import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { definiciaSchema, katalogyDefinicie, mjDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia01, idVyskytov } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia05 } from '@/lib/testy/podlaha'
import { odkazyTestu } from '@/lib/testy/naplnenie'
import { CENNIK_17, definicia17, idKatalogu17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { ZAKLADNE_MJ } from '../naplnenie-spravy'
import { NAPLNENIE_KLIMATIZACIE } from '../naplnenie/klimatizacie'
import { PRIKLADY_17 } from './klimatizacie'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from './stavba-praca'

const ZDROJE = { 'stavba-praca': definicia01(), 'stavba-material': definicia02(), zdravotechnika: definicia03(), elektroinstalacia: definicia04(), podlaha: definicia05() }
const chyby = (d: unknown, zdroje: Record<string, DefiniciaKonfiguratora> | null = ZDROJE) => {
  const v = overDefiniciu(d, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => `${c.cesta}: ${c.sprava}`)
}
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica

/** Miestnosti novej zákazky zo šablón firmy (značky po naplnení 03 / 04 / 17). */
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

describe('definícia 17 Klimatizácie', () => {
  it('prejde `overDefiniciu` bez zdrojov aj so zdrojmi 01 – 05; zod round-trip cez JSON', () => {
    const def = definicia17()
    expect(chyby(def, null)).toEqual([])
    expect(chyby(def)).toEqual([])
    expect(definiciaSchema.parse(JSON.parse(JSON.stringify(def)))).toEqual(def)
  })

  it('položky definície = celý cenník modulu (36 firmy + 5 nových súprav); MJ z číselníka; zlúčené riadky, predaj z cenníka', () => {
    const def = definicia17()
    expect(katalogyDefinicie(def)).toEqual(Object.keys(CENNIK_17).map((n) => idKatalogu17(n)).sort())
    expect(Object.keys(CENNIK_17)).toHaveLength(41)
    const ciselnik = new Set(ZAKLADNE_MJ.map((m) => m.znacka))
    expect(mjDefinicie(def)).toEqual(['bal', 'ks', 'm'])
    expect(mjDefinicie(def).every((mj) => ciselnik.has(mj))).toBe(true)
    expect(def).toMatchObject({ prepisPodlaPolozky: true, zlucitRiadky: true, predajZCennika: true })
    expect([def.udajeDoRiadku, def.rozpocetPoSekciach]).toEqual([undefined, undefined])
  })

  it('tvar podľa návrhu: dve veci bez hlavného riadku, výkon s voľbou podľa plochy, číselný parameter trasy, „okrem“ v mieste kusu a návrhu', () => {
    const def = definicia17()
    expect(def.kroky.map((k) => [k.id, k.dlazdice.map((x) => x.id), k.sekcia, k.vlastnaPraca])).toEqual([
      ['jednotky', ['klima', 'kazeta'], 'Klimatizácie – príslušenstvo a materiál', false],
      ['zaver', ['cestovne', 'sut'], 'Montážne práce – klimatizácie', true],
    ])
    const klima = dl(def, 'klima')
    expect(klima.mnozstvo).toEqual({ druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'obyvacka' }, { znacka: 'spalna' }, { znacka: 'izba', okrem: ['kuchyna', 'mokra'] }] })
    expect(klima.navrhMnozstva).toEqual({ text: 'Do každej izby', velicina: 'miestnostiSoZnackou', znacka: 'izba', okrem: ['kuchyna', 'mokra'] })
    expect((klima.parametre[0] as ParameterCeny).podlaPlochy).toEqual({ velicina: 'podlaha', pasma: [{ do: '25', volba: 'k25' }, { do: '35', volba: 'k35' }, { do: null, volba: 'k5' }] })
    expect(klima.parametre.map((p) => [p.id, p.typ])).toEqual([
      ['vykon', 'cena'],
      ['vonku', 'info'],
      ['trasa', 'cislo'],
      ['vedenie', 'info'],
      ['kondenzat', 'info'],
    ])
    expect(klima.sucasti).toHaveLength(31)
    expect(klima.sucasti.filter((s) => s.mnozstvo.druh === 'hlavne' && s.mnozstvo.zParametra === 'trasa').map((s) => s.id)).toEqual(['rura14', 'rura38', 'rura12', 'kladenie', 'hadica', 'hadicka', 'zlab', 'montazZlabov'])
    expect(klima.sucasti.filter((s) => s.upravitelna).map((s) => s.id)).toEqual(['zlab', 'spojka', 'hmozdinky', 'prieraz'])
    expect(klima.sucasti.filter((s) => !s.zapnuta).map((s) => s.id)).toEqual(['roh', 'uholL', 'uholP'])
    expect(klima.poznamky?.map((p) => p.ak ?? null)).toEqual([{ parameter: 'vedenie', je: ['drazka'] }, null])
    const kazeta = dl(def, 'kazeta')
    expect(kazeta.sucasti).toHaveLength(29)
    expect(kazeta.sucasti.find((s) => s.id === 'hadica')?.podmienka).toBeUndefined()
    expect(kazeta.parametre.map((p) => p.id)).toEqual(['vykon', 'vonku', 'trasa', 'vedenie'])
    expect(kazeta.poznamky).toHaveLength(3)
  })

  it('kontrola tvaru jadrom: voľba podľa plochy patrí iba k veci, násobok iba číselným parametrom, „okrem“ bez značky návrhu nie', () => {
    const zla = structuredClone(definicia17())
    ;(dl(zla, 'klima').sucasti[1]!.mnozstvo as { zParametra: string }).zParametra = 'vonku'
    expect(chyby(zla, null)).toEqual(['kroky.0.dlazdice.0.sucasti.1.mnozstvo: Množstvo súčasti „Medená rúra 1/4"“ odkazuje na parameter „vonku“, ktorý nie je číslo.'])
    const pasma = structuredClone(definicia17())
    ;(dl(pasma, 'kazeta').parametre[0] as ParameterCeny).podlaPlochy!.pasma[0]!.volba = 'k25'
    expect(chyby(pasma, null)).toEqual(['kroky.0.dlazdice.1.parametre.0.podlaPlochy: Parameter „Výkon“ nemá voľbu „k25“.'])
  })
})

describe('rýchle štarty 17 nad šablónami miestností firmy', () => {
  it('„Obývačka a spálňa“ dá Obývačku a Spálňu, „Do každej izby“ Obývačku, Spálňu a Detskú izbu, „Jedna do obývačky“ Obývačku', () => {
    const def = definicia17()
    const m = sablony()
    const kody = (id: string) => {
      const p = pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, prazdnyKonfig17(), m, V, idVyskytov('s'))
      return p.konfig.dlazdice.klima!.vyskyty.flatMap((v) => Object.keys(v.rozmiestnenie!.miestnosti)).sort()
    }
    expect([kody('obyvackaSpalna'), kody('izby'), kody('obyvacka')]).toEqual([['s1', 's3'], ['s1', 's3', 's4'], ['s1']])
  })

  it('bez vhodnej miestnosti (iba Kúpeľňa, WC, Chodba) štarty nepridajú nič a karta má vetu', () => {
    const def = definicia17()
    const m = sablony().filter((x) => ['Kúpeľňa', 'WC', 'Chodba'].includes(x.nazov))
    for (const s of def.rychleStarty) {
      const p = pridajZoStartu(def, s, prazdnyKonfig17(), m, V, idVyskytov('s'))
      expect([p.pridane, p.preskocene.map((x) => x.dlazdica.id)]).toEqual([[], ['klima']])
      expect(s.bezMiesta).toMatch(/^Zákazka nemá /)
    }
  })
})

describe('naplnenie 17 (riadok registra)', () => {
  it('kód modulu, 5 nových súprav s cenou „príklad“ (predaj = nákup × 1,1), príklady 6 prácam bez ceny, značka `spalna` šablóne Spálňa', () => {
    const k = odkazyTestu([])
    const def = NAPLNENIE_KLIMATIZACIE.definicia(k)
    expect(def.modulKod).toBe('klimatizacie')
    expect(chyby(def, null)).toEqual([])
    expect(NAPLNENIE_KLIMATIZACIE.novePolozky?.map((p) => [p.nazov.split(' – ')[0], p.mj, p.sekcia, p.cena])).toEqual([
      ['Klimatizácia nástenná 2,5 kW', 'ks', 'Klimatizácie – príslušenstvo a materiál', { druh: 'priklad', nakup: '560', predaj: '616' }],
      ['Klimatizácia nástenná 3,5 kW', 'ks', 'Klimatizácie – príslušenstvo a materiál', { druh: 'priklad', nakup: '640', predaj: '704' }],
      ['Klimatizácia nástenná 5 kW', 'ks', 'Klimatizácie – príslušenstvo a materiál', { druh: 'priklad', nakup: '920', predaj: '1012' }],
      ['Klimatizácia kazetová 3,5 kW', 'ks', 'Klimatizácie – príslušenstvo a materiál', { druh: 'priklad', nakup: '1250', predaj: '1375' }],
      ['Klimatizácia kazetová 5 kW', 'ks', 'Klimatizácie – príslušenstvo a materiál', { druh: 'priklad', nakup: '1550', predaj: '1705' }],
    ])
    expect(NAPLNENIE_KLIMATIZACIE.priklady).toBe(PRIKLADY_17)
    expect(Object.keys(PRIKLADY_17)).toHaveLength(6)
    expect(NAPLNENIE_KLIMATIZACIE.znackySablon).toEqual({ Spálňa: ['spalna'] })
    for (const p of NAPLNENIE_KLIMATIZACIE.novePolozky ?? []) expect(k.ids.has(`/${p.nazov}`)).toBe(true)
  })
})
