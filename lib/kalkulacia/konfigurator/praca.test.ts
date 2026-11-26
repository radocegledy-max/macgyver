import { describe, expect, it } from 'vitest'
import { d } from '../desatinne'
import type { Miestnost } from '../typy'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { DEFINICIA_02_ID, definicia02, konfig01, vyskyt } from '@/lib/testy/material'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { hodnotyVyskytu } from './podmienky'
import {
  BEZ_VARIANTU,
  ceil6,
  klucAko,
  mnozstvoPrac,
  odporucaniaSkupiny,
  odporucanyVariant,
  parametreSpotreby,
  percentoRezervy,
  platiPodmienkaPrace,
  pracaExistuje,
  praceSkupiny,
  praceZdroja,
  praceZdrojov,
  velicinyPodlaKodu,
  vyhovujucePrace,
  vypocetSpotreby,
  zdrojeDefinicie,
  zdrojeGenerovania,
  type KontextSpotreby,
} from './praca'
import type { Dlazdica, PravidloSpotreby, VolbaCeny, VyskytPrace } from './typy'
import { konfigZRychlehoStartu, najdiDlazdicu } from './volby'

const d1 = definicia01()
const d2 = definicia02()
const dl1 = (id: string) => najdiDlazdicu(d1, id) as Dlazdica
const dl2 = (id: string) => najdiDlazdicu(d2, id) as Dlazdica
const pravidlo = (skupina: string, sucast: string) => dl2(skupina).sucasti.find((s) => s.id === sucast)?.mnozstvo as PravidloSpotreby
const volbaVariantu = (skupina: string, parameter: string, volba: string) =>
  (dl2(skupina).parametre.find((p) => p.id === parameter) as { volby: VolbaCeny[] }).volby.find((v) => v.id === volba) as VolbaCeny

type Praca = { id?: string; parametre?: Record<string, string>; dlzka?: string; miestnosti?: string[]; vlastne?: boolean; sucasti?: string[]; kratko?: string }

/** Syntetická práca 01 (hodnoty parametrov z definície 01, predvolene zapnuté súčasti). */
function praca(dlazdica01: string, mnozstvo: string, x: Praca = {}): VyskytPrace {
  const dl = dl1(dlazdica01)
  return {
    vyskyt: x.id ?? dlazdica01,
    mnozstvo,
    mj: dl.mj,
    kratko: x.kratko ?? dl.nazov,
    dlzka: x.dlzka ?? null,
    miestnosti: x.miestnosti ?? [],
    vlastne: x.vlastne ?? false,
    hodnoty: hodnotyVyskytu(prazdnyKonfig(), dl, { parametre: x.parametre ?? {} }),
    sucasti: new Set(x.sucasti ?? dl.sucasti.filter((s) => s.zapnuta).map((s) => s.id)),
  }
}

/** Obklad stien po strop v Kúpeľni a WC: (8,4 + 4,8) m × 2,6 m − 2 dvere × 0,8 × 2 m = 31,12 m². */
const OBKLAD_KUPELNA_WC = '31.12'
/** Krátky popis farebnej maľby z rýchleho štartu 01. */
const KRATKO_FAREBNA = 'Farebná · 1 stena · DULUX K 5.07.77 · Obývačka'

const kontext = (x: Partial<KontextSpotreby> = {}): KontextSpotreby => ({ veliciny: new Map(), vypocet: V, rezerva: '10', variant: null, prepis: null, mj: 'vrece', ...x })

/** Miestnosť (kód, rozmery, značky). */
function m(kod: string, dlzka: string, sirka: string, znacky: string[] = []): Miestnost {
  return { kod, nazov: kod, poradie: 1, dlzka, sirka, vyska: null, dvere: 1, okna: 0, znacky }
}

describe('zlatá sada riadkov z ukážky (prirážka 10 %, rezerva 10 %)', () => {
  const mokre = velicinyPodlaKodu([m('kup', '2.5', '2.36', ['mokra']), m('izba', '4', '3')], V)
  const vzor = velicinyPodlaKodu(miestnostiVzoru(), V)
  const flex = volbaVariantu('matObklad', 'lepidlo', 'flex')
  const mur10 = praca('novePriecky', '9.1', { parametre: { mat: 'mur', hr: 'h10' }, dlzka: '3.5' })
  const sdk = praca('novePriecky', '9.1', { parametre: { mat: 'sdk' }, dlzka: '3.5' })
  const riadky: [string, string, string, VyskytPrace[], Partial<KontextSpotreby>, [string, string, string]][] = [
    ['obklad 38,2 m² × 5,5 kg (flex)', 'matObklad', 'lepidlo', [praca('obklad', '38.2')], { variant: flex }, ['210.1', '231.11', '10']],
    ['nivelizácia 72,5 m² × 1,6 kg × 3 mm', 'matNivelizacia', 'hmota', [praca('nivelizacia', '72.5', { parametre: { hr: 'h3' } })], {}, ['348', '382.8', '16']],
    ['tvárnice 9,1 m² × 8,34 ks (murovaná 10 cm)', 'matPriecky', 'ytong100', [mur10], { mj: 'ks' }, ['75.894', '83.4834', '84']],
    ['lepidlo YTONG 9,1 m² × 0,25 kg × 10 cm', 'matPriecky', 'lepidlo', [mur10], {}, ['22.75', '25.025', '2']],
    ['stojky 3,5 m ÷ 0,6 m + 1 (bez rezervy)', 'matPriecky', 'cd', [sdk], { mj: 'ks' }, ['6.833333', '6.833333', '7']],
    ['spojky 9,1 m² × 2 ÷ 20 (bez rezervy)', 'matPriecky', 'spoj', [sdk], { mj: 'set' }, ['0.91', '0.91', '1']],
    ['platne 9,1 m² × 2 strany ÷ 2,4 m²', 'matPriecky', 'platne', [sdk], { mj: 'platňa' }, ['18.2', '20.02', '9']],
    ['vodiace profily 3,5 m × 2 ÷ 4 m', 'matPriecky', 'uw', [sdk], { mj: 'ks' }, ['7', '7.7', '2']],
    ['biela maľba 271,6 m² × 2 vrstvy ÷ 10 m² na liter', 'matMalbaBiela', 'farba', [praca('malba', '271.6')], { mj: 'vedro' }, ['54.32', '59.752', '6']],
    ['stará omietka 214,8 m² × 0,5 ks (bez rezervy)', 'matOmietka', 'vrecia', [praca('omietka', '214.8')], { mj: 'ks' }, ['107.4', '107.4', '108']],
    ['obklad – penetrácia 38,2 m² × 0,15 l', 'matObklad', 'pen', [praca('obklad', '38.2')], { mj: 'kanister' }, ['5.73', '6.303', '2']],
    ['hydroizolácia 5,9 m² mokrých × 1,2 kg', 'matObklad', 'hydro', [praca('obklad', '38.2', { miestnosti: ['kup', 'izba'] })], { veliciny: mokre, mj: 'vedro' }, ['7.08', '7.788', '2']],
    ['tesniaca páska – obvod Kúpeľne a WC 13,2 m', 'matObklad', 'paska', [praca('obklad', '26.4', { miestnosti: ['m5', 'm6', 'm1'] })], { veliciny: vzor, mj: 'rol' }, ['13.2', '14.52', '2']],
    ['silikón 24 bm ÷ 10 bm', 'matSilikon', 'sil', [praca('silikon', '24')], { mj: 'kartuša' }, ['2.4', '2.64', '3']],
  ]
  it.each(riadky)('%s', (_popis, skupina, sucast, prace, k, [potreba, sRezervou, mnozstvo]) => {
    const v = vypocetSpotreby(pravidlo(skupina, sucast), prace, kontext(k))
    expect([v.potreba, v.sRezervou, v.mnozstvo]).toEqual([potreba, sRezervou, mnozstvo])
  })

  it('výpočet slovami: príspevky, násobky, rezerva, balenie, MJ', () => {
    const v = vypocetSpotreby(pravidlo('matNivelizacia', 'hmota'), [praca('nivelizacia', '72.5', { parametre: { hr: 'h3' }, kratko: 'do 3 mm · celý byt' })], kontext())
    expect(v).toEqual({
      prispevky: [
        { vyskyt: 'nivelizacia', kde: 'do 3 mm · celý byt', zaklad: '72.5', jednotkaZakladu: 'm²', nasobky: [{ hodnota: '3', popis: 'mm' }], navyse: null, potreba: '348', balenia: null, poznamka: null },
      ],
      spotreba: '1.6',
      delit: false,
      jednotka: 'kg',
      potreba: '348',
      rezerva: '10',
      sRezervou: '382.8',
      balenie: '25',
      mnozstvo: '16',
      mj: 'vrece',
      rucne: false,
      upravene: false,
    })
    const stojky = vypocetSpotreby(pravidlo('matPriecky', 'cd'), [sdk], kontext({ mj: 'ks' }))
    expect(stojky.prispevky[0]).toMatchObject({ zaklad: '3.5', jednotkaZakladu: 'm', navyse: '1', potreba: '6.833333', balenia: '7' })
    expect([stojky.rezerva, stojky.delit, stojky.spotreba]).toEqual([null, true, '0.6'])
  })
})

describe('výpočet spotreby – hraničné prípady (§3.5)', () => {
  const pr = pravidlo('matObklad', 'hydro')
  it('vlastné množstvo práce: základ miestností 0 s poznámkou; dĺžka bez rozmeru', () => {
    const v = vypocetSpotreby(pr, [praca('obklad', '38.2', { vlastne: true })], kontext())
    expect(v.prispevky[0]).toMatchObject({ zaklad: '0', jednotkaZakladu: 'm²', poznamka: 'bezMiestnosti', potreba: '0' })
    expect(v.mnozstvo).toBe('0')
    const obvod = vypocetSpotreby(pravidlo('matObklad', 'paska'), [praca('obklad', '1', { vlastne: true })], kontext())
    expect(obvod.prispevky[0]).toMatchObject({ jednotkaZakladu: 'm', poznamka: 'bezMiestnosti' })
    const bezRozmeru = vypocetSpotreby(pravidlo('matPriecky', 'cd'), [praca('novePriecky', '9.1', { parametre: { mat: 'sdk' } })], kontext())
    expect(bezRozmeru.prispevky[0]).toMatchObject({ zaklad: '0', poznamka: 'bezRozmeru', potreba: '0' })
    // navyše sa pripočíta iba pri kladnom základe
    expect(bezRozmeru.mnozstvo).toBe('0')
  })

  it('miestnosť, ktorá už nie je, sa vynechá; výber bez značiek', () => {
    const veliciny = velicinyPodlaKodu([m('kup', '2', '2', ['mokra']), m('izba', '3', '3')], V)
    const suche = vypocetSpotreby(pravidlo('matSdkStrop', 'platneB'), [praca('sdkStrop', '13', { miestnosti: ['kup', 'izba', 'zmazana'] })], kontext({ veliciny }))
    expect(suche.prispevky[0]?.zaklad).toBe('9')
    const mokre = vypocetSpotreby(pravidlo('matSdkStrop', 'platneZ'), [praca('sdkStrop', '13', { miestnosti: ['kup', 'izba'] })], kontext({ veliciny }))
    expect(mokre.prispevky[0]?.zaklad).toBe('4')
    const vsetky = vypocetSpotreby({ ...pr, zaklad: { druh: 'miestnosti', velicina: 'steny', vyber: null } }, [praca('obklad', '1', { miestnosti: ['kup', 'izba'] })], kontext({ veliciny }))
    expect(vsetky.prispevky[0]?.zaklad).toBe(String(Number(veliciny.get('kup')?.steny) + Number(veliciny.get('izba')?.steny)))
  })

  it('dva výskyty s rôznou hrúbkou: každý s vlastným násobkom, súčet; voľba bez hodnoty = 0 s poznámkou, `inak`', () => {
    const lep = pravidlo('matPriecky', 'lepidlo')
    const dve = vypocetSpotreby(
      lep,
      [praca('novePriecky', '9.1', { id: 'a', parametre: { mat: 'mur', hr: 'h10' } }), praca('novePriecky', '5', { id: 'b', parametre: { mat: 'mur', hr: 'h15' } })],
      kontext(),
    )
    expect(dve.prispevky.map((p) => [p.vyskyt, p.nasobky, p.potreba])).toEqual([
      ['a', [{ hodnota: '10', popis: 'cm' }], '22.75'],
      ['b', [{ hodnota: '15', popis: 'cm' }], '18.75'],
    ])
    expect([dve.potreba, dve.mnozstvo]).toEqual(['41.5', '2'])
    const vlastna = praca('novePriecky', '9.1', { parametre: { mat: 'mur', hr: 'x-9' } })
    expect(vypocetSpotreby(lep, [vlastna], kontext()).prispevky[0]).toMatchObject({ potreba: '0', poznamka: 'bezHodnoty', nasobky: [] })
    const sInak = { ...lep, nasobky: [{ druh: 'volbaPrace' as const, parameter: 'hr', hodnoty: {}, inak: '9', jednotka: 'cm' }] }
    expect(vypocetSpotreby(sInak, [vlastna], kontext()).prispevky[0]).toMatchObject({ potreba: '20.475', poznamka: null, nasobky: [{ hodnota: '9', popis: 'cm' }] })
  })

  it('celé balenia za každý výskyt (stojky) vs. zo súčtu', () => {
    const cd = pravidlo('matPriecky', 'cd')
    const dve = [praca('novePriecky', '8', { id: 'a', parametre: { mat: 'sdk' }, dlzka: '3.1' }), praca('novePriecky', '8', { id: 'b', parametre: { mat: 'sdk' }, dlzka: '3.1' })]
    const zaVyskyt = vypocetSpotreby(cd, dve, kontext())
    expect([zaVyskyt.prispevky.map((p) => p.balenia), zaVyskyt.mnozstvo]).toEqual([['7', '7'], '14'])
    expect(vypocetSpotreby({ ...cd, zaVyskyt: false }, dve, kontext()).mnozstvo).toBe('13')
    // za výskyt bez balenia: celé kusy v jednotke pravidla
    expect(vypocetSpotreby({ ...cd, balenie: null }, dve, kontext()).mnozstvo).toBe('14')
  })

  it('bez balenia: potreba s rezervou na 2 desatinné miesta; balenie 0 = bez balenia; spotreba 0 pri delení = 0', () => {
    const pen = pravidlo('matObklad', 'pen')
    const bez = vypocetSpotreby({ ...pen, balenie: null }, [praca('obklad', '38.2')], kontext())
    expect([bez.mnozstvo, bez.balenie]).toEqual(['6.3', null])
    expect(vypocetSpotreby({ ...pen, balenie: '0' }, [praca('obklad', '38.2')], kontext()).mnozstvo).toBe('6.3')
    expect(vypocetSpotreby({ ...pen, delit: true, spotreba: '0' }, [praca('obklad', '38.2')], kontext()).potreba).toBe('0')
  })

  it('rezerva iba pri pravidle s rezervou a kladnom percente; delenie bez konca', () => {
    const farba = pravidlo('matMalbaBiela', 'farba')
    expect(vypocetSpotreby(farba, [praca('malba', '271.6')], kontext({ rezerva: '0' }))).toMatchObject({ rezerva: null, sRezervou: '54.32', mnozstvo: '6' })
    expect(vypocetSpotreby({ ...farba, spotreba: '3' }, [praca('malba', '10')], kontext({ rezerva: '0' }))).toMatchObject({ potreba: '6.666667', mnozstvo: '1' })
  })

  it('prepis „Ako sa to ráta“ → variant → pravidlo; žiadna práca = 0', () => {
    const lep = pravidlo('matObklad', 'lepidlo')
    const flex = volbaVariantu('matObklad', 'lepidlo', 'flex')
    expect(parametreSpotreby(lep, null, null)).toEqual({ spotreba: '4', balenie: '25', upravene: false })
    expect(parametreSpotreby(lep, flex, null)).toEqual({ spotreba: '5.5', balenie: '25', upravene: false })
    expect(parametreSpotreby(lep, { spotreba: '5', balenie: '20' }, null)).toEqual({ spotreba: '5', balenie: '20', upravene: false })
    expect(parametreSpotreby(lep, flex, { spotreba: '6' })).toEqual({ spotreba: '6', balenie: '25', upravene: true })
    expect(parametreSpotreby(lep, flex, { balenie: '5' })).toEqual({ spotreba: '5.5', balenie: '5', upravene: true })
    expect(parametreSpotreby(lep, flex, {})).toEqual({ spotreba: '5.5', balenie: '25', upravene: false })
    const v = vypocetSpotreby(lep, [praca('obklad', '38.2')], kontext({ variant: flex, prepis: { spotreba: '6', balenie: '20' } }))
    expect(v).toMatchObject({ spotreba: '6', balenie: '20', potreba: '229.2', mnozstvo: '13', upravene: true })
    expect(vypocetSpotreby(lep, [], kontext())).toMatchObject({ prispevky: [], potreba: '0', mnozstvo: '0' })
  })

  it('ceil6: presne 10 balení = 10, šum po 6. desatinnom mieste nezvýši, 10,000001 = 11', () => {
    expect(ceil6(d('10')).toFixed()).toBe('10')
    expect(ceil6(d('10.00000000000000000001')).toFixed()).toBe('10')
    expect(ceil6(d('10.0000004')).toFixed()).toBe('10')
    expect(ceil6(d('10.000001')).toFixed()).toBe('11')
    expect(ceil6(d('3.5').div(d('0.6'))).toFixed()).toBe('6')
    expect(ceil6(d('0')).toFixed()).toBe('0')
  })
})

describe('práce zdroja', () => {
  const kompletna = konfigZRychlehoStartu(d1, d1.rychleStarty[0]!, prazdnyKonfig(), miestnostiVzoru(), V, idVyskytov('p'))

  it('zdroje definície: 01 žiadne, 02 Stavba – práca', () => {
    expect(zdrojeDefinicie(d1)).toEqual([])
    expect(zdrojeDefinicie(d2)).toEqual(['stavba-praca'])
  })

  it('stav zdrojov z rozpočtu: bez modulu, bez volieb, s voľbami, revízia nenačítaná = vynechaný', () => {
    const modul = (konfig: typeof kompletna | null, zapnuty = true) => ({ kod: 'stavba-praca', zapnuty, konfig }) as never
    const defs = { [DEFINICIA_01_ID]: d1 }
    expect(zdrojeGenerovania({ moduly: [] }, defs, d2)).toEqual({ 'stavba-praca': { zapnuty: false, definicia: null, konfig: null } })
    expect(zdrojeGenerovania({ moduly: [modul(null)] }, defs, d2)).toEqual({ 'stavba-praca': { zapnuty: true, definicia: null, konfig: null } })
    expect(zdrojeGenerovania({ moduly: [modul(kompletna, false)] }, defs, d2)).toEqual({ 'stavba-praca': { zapnuty: false, definicia: d1, konfig: kompletna } })
    expect(zdrojeGenerovania({ moduly: [modul(kompletna)] }, {}, d2)).toEqual({})
    expect(zdrojeGenerovania({ moduly: [modul(kompletna)] }, defs, d1)).toEqual({})
  })

  it('výskyty prác: množstvo, MJ, krátky popis, miestnosti, súčasti, dĺžka, vlastné množstvo', () => {
    // výskyt „d1“ je aj v dlažbe (prvý vyhráva), „o2“ je v obklade dvakrát – oba duplikáty sa vynechajú
    const k = konfig01({
      obklad: [vyskyt('d1'), vyskyt('o1', { miestnosti: ['m5', 'm6'] }), vyskyt('o2', { vlastne: '4' }), vyskyt('o2')],
      novePriecky: [vyskyt('n1', { parametre: { mat: 'sdk' }, rozmer: { dlzka: '3.5', vyska: '2.6' } })],
      stierkovanie: [vyskyt('s1', { miestnosti: ['m1'], sucasti: { siet: { zapnuta: false } } })],
      dlazba: [vyskyt('d1', { miestnosti: ['m5'] })],
    })
    const p = praceZdroja({ zapnuty: true, definicia: d1, konfig: k }, miestnostiVzoru(), V)
    expect([...p.keys()]).toEqual(['novePriecky', 'stierkovanie', 'dlazba', 'obklad'])
    expect(p.get('obklad')?.map((x) => [x.vyskyt, x.mnozstvo, x.mj, x.kratko, x.miestnosti, x.vlastne])).toEqual([
      ['o1', OBKLAD_KUPELNA_WC, 'm²', '120 × 60 · Po strop · Kúpeľňa, WC', ['m5', 'm6'], false],
      ['o2', '4', 'm²', '120 × 60 · Po strop · vlastné množstvo', [], true],
    ])
    expect(p.get('novePriecky')?.[0]).toMatchObject({ mnozstvo: '9.1', dlzka: '3.5' })
    expect(p.get('novePriecky')?.[0]?.hodnoty.mat).toMatchObject({ typ: 'volba', volba: { id: 'sdk' } })
    expect([...(p.get('stierkovanie')?.[0]?.sucasti ?? [])]).toEqual(['pen'])
    // ten istý zdroj s tými istými miestnosťami = zapamätaný výsledok; iné miestnosti = nový výpočet
    const zdroj = { zapnuty: true, definicia: d1, konfig: k }
    const mi = miestnostiVzoru()
    const prvy = praceZdroja(zdroj, mi, V)
    expect(praceZdroja(zdroj, mi, V)).toBe(prvy)
    expect(praceZdroja(zdroj, [...mi], V)).not.toBe(prvy)
    expect(praceZdroja(zdroj, mi, { ...V })).not.toBe(prvy)
    expect(praceZdroja(zdroj, mi, V)).toEqual(prvy)
    // vypnutý zdroj, zdroj bez volieb alebo bez definície = žiadne práce
    expect(praceZdroja({ zapnuty: false, definicia: d1, konfig: k }, miestnostiVzoru(), V).size).toBe(0)
    expect(praceZdroja({ zapnuty: true, definicia: d1, konfig: null }, miestnostiVzoru(), V).size).toBe(0)
    expect(praceZdroja({ zapnuty: true, definicia: null, konfig: k }, miestnostiVzoru(), V).size).toBe(0)
  })

  it('práce zdrojov: chýbajúci stav = chybaZdroj, zdroj závislý od iného = zavislyZdroj (žiadne práce)', () => {
    const chyba = praceZdrojov(d2, {}, miestnostiVzoru(), V)
    expect(chyba.prace.size).toBe(0)
    expect(chyba.chyby).toEqual([{ kod: 'chybaZdroj', dlazdica: 'matOmietka', vyskyt: null, sprava: 'Chýba stav konfigurátora „stavba-praca“ – materiál z jeho prác sa nevyrobí.' }])
    const zavisly = praceZdrojov(d2, { 'stavba-praca': { zapnuty: true, definicia: d2, konfig: kompletna } }, miestnostiVzoru(), V)
    expect(zavisly.chyby.map((c) => c.kod)).toEqual(['zavislyZdroj'])
    expect(zavisly.prace.get('stavba-praca')?.size).toBe(0)
    expect(praceZdrojov(d1, {}, miestnostiVzoru(), V)).toEqual({ prace: new Map(), chyby: [] })
    const ok = praceZdrojov(d2, { 'stavba-praca': { zapnuty: true, definicia: d1, konfig: kompletna } }, miestnostiVzoru(), V)
    expect(ok.chyby).toEqual([])
    // dlaždice s výskytom v poradí definície 01
    const poradie = d1.kroky.flatMap((kr) => [...kr.dlazdice, ...(kr.detaily?.dlazdice ?? [])]).map((x) => x.id).filter((id) => kompletna.dlazdice[id])
    expect([...(ok.prace.get('stavba-praca')?.keys() ?? [])]).toEqual(poradie)
    expect(poradie).toHaveLength(18)
  })

  it('práce skupiny (`zPrace.ak`), práca existuje, vyhovujúce práce (`Sucast.ak`)', () => {
    const prace = praceZdrojov(d2, { 'stavba-praca': { zapnuty: true, definicia: d1, konfig: kompletna } }, miestnostiVzoru(), V).prace
    expect(praceSkupiny(dl2('vodoinst'), prace)).toBeNull()
    expect(pracaExistuje(dl2('vodoinst'), prace)).toBe(true)
    expect(praceSkupiny(dl2('matMalbaBiela'), prace)?.map((v) => v.kratko)).toEqual(['Biela · celý byt'])
    expect(praceSkupiny(dl2('matMalbaFarebna'), prace)?.map((v) => v.kratko)).toEqual([KRATKO_FAREBNA])
    expect(pracaExistuje(dl2('matPriecky'), prace)).toBe(false)
    expect(pracaExistuje(dl2('matObklad'), prace)).toBe(true)
    expect(pracaExistuje(dl2('matObklad'), new Map())).toBe(false)
    const dve = [praca('novePriecky', '1', { parametre: { mat: 'mur' } }), praca('novePriecky', '1', { parametre: { mat: 'sdk' } })]
    expect(vyhovujucePrace(null, dve)).toHaveLength(2)
    expect(vyhovujucePrace(undefined, dve)).toHaveLength(2)
    expect(vyhovujucePrace({ parameter: 'mat', je: ['sdk'] }, dve)).toEqual([dve[1]])
  })
})

describe('podmienka nad prácou', () => {
  const s = praca('stierkovanie', '10', { sucasti: ['pen'], parametre: { stropy: true } as never })
  it('parametre, súčasti, nie / všetky / niektorá', () => {
    expect(platiPodmienkaPrace({ sucast: 'pen', zapnuta: true }, s)).toBe(true)
    expect(platiPodmienkaPrace({ sucast: 'siet', zapnuta: true }, s)).toBe(false)
    expect(platiPodmienkaPrace({ sucast: 'siet', zapnuta: false }, s)).toBe(true)
    expect(platiPodmienkaPrace({ parameter: 'stropy', zapnuty: true }, s)).toBe(true)
    expect(platiPodmienkaPrace({ nie: { sucast: 'pen', zapnuta: true } }, s)).toBe(false)
    expect(platiPodmienkaPrace({ vsetky: [{ sucast: 'pen', zapnuta: true }, { parameter: 'stropy', zapnuty: true }] }, s)).toBe(true)
    expect(platiPodmienkaPrace({ niektora: [{ sucast: 'siet', zapnuta: true }, { parameter: 'stropy', zapnuty: false }] }, s)).toBe(false)
    const malba = praca('malba', '10', { parametre: { farba: 'far' } })
    expect(platiPodmienkaPrace({ parameter: 'farba', znacka: 'farebna' }, malba)).toBe(true)
    expect(platiPodmienkaPrace({ parameter: 'farba', je: ['biela'] }, malba)).toBe(false)
  })
})

describe('odporúčaný variant', () => {
  const obklad = dl2('matObklad')
  const o = (format: string) => praca('obklad', '10', { parametre: { format } })
  it('60 × 60 áno, 30 × 60 nie, mozaika áno, vlastný formát nie; bez duplicít; počiatočný variant', () => {
    expect(odporucaniaSkupiny(obklad, [o('f60x60')])).toEqual([{ parameter: 'lepidlo', volba: 'flex', text: 'odporúčané pre veľký formát' }])
    expect(odporucaniaSkupiny(obklad, [o('f30x60')])).toEqual([])
    expect(odporucaniaSkupiny(obklad, [o('moz')])).toEqual([{ parameter: 'lepidlo', volba: 'flex', text: 'odporúčané pre mozaiku' }])
    expect(odporucaniaSkupiny(obklad, [o('x-vlastny')])).toEqual([])
    expect(odporucaniaSkupiny(obklad, [o('f120x60'), o('f60x60'), o('moz')])).toEqual([
      { parameter: 'lepidlo', volba: 'flex', text: 'odporúčané pre veľký formát' },
      { parameter: 'lepidlo', volba: 'flex', text: 'odporúčané pre mozaiku' },
    ])
    expect(odporucanyVariant(obklad, [o('f120x60'), o('moz')])).toEqual({ lepidlo: 'flex' })
    // dve súčasti s tým istým odporúčaním = jedno
    const dva = { ...obklad, sucasti: [obklad.sucasti[0]!, { ...obklad.sucasti[0]!, id: 'lepidlo2' }] }
    expect(odporucaniaSkupiny(dva, [o('f60x60')])).toHaveLength(1)
    expect(odporucanyVariant(obklad, [o('f30x60')])).toEqual({})
    expect(odporucanyVariant(dl2('matSilikon'), [praca('silikon', '24')])).toEqual({})
    expect(odporucaniaSkupiny(dl2('matNivelizacia'), [praca('nivelizacia', '1')])).toEqual([])
  })
})

describe('rezerva a kľúč „Ako sa to ráta“', () => {
  const obklad = dl2('matObklad')
  const h = (parametre: Record<string, string>, dl: Dlazdica = obklad) => hodnotyVyskytu(prazdnyKonfig(), dl, { parametre })
  it('percento zvolenej voľby, bez parametra 0, skrytý parameter 0, neznáma voľba 0', () => {
    expect(percentoRezervy(obklad, h({}))).toBe('10')
    expect(percentoRezervy(obklad, h({ rezerva: 'r15' }))).toBe('15')
    expect(percentoRezervy(obklad, h({ rezerva: 'r0' }))).toBe('0')
    expect(percentoRezervy(obklad, h({ rezerva: 'nieje' }))).toBe('0')
    expect(percentoRezervy(dl2('matOmietka'), h({}, dl2('matOmietka')))).toBe('0')
    const skryta = { ...obklad, parametre: obklad.parametre.map((p) => (p.typ === 'rezerva' ? { ...p, podmienka: { parameter: 'lepidlo', je: ['flex'] } } : p)) }
    expect(percentoRezervy(skryta, h({}, skryta))).toBe('0')
    expect(percentoRezervy(skryta, h({ lepidlo: 'flex' }, skryta))).toBe('10')
  })
  it('kľúč variantu, bez variantu „-“', () => {
    expect(klucAko({ id: 'flex' })).toBe('flex')
    expect(klucAko(null)).toBe(BEZ_VARIANTU)
    expect(BEZ_VARIANTU).toBe('-')
  })
  it('súčet množstiev prác na 2 desatinné miesta (pás prác), bez prác 0', () => {
    expect(mnozstvoPrac([{ mnozstvo: '271.6' }, { mnozstvo: '15.8' }])).toBe('287.4')
    expect(mnozstvoPrac([{ mnozstvo: '0.005' }])).toBe('0.01')
    expect(mnozstvoPrac([])).toBe('0')
  })
  it('definícia 02 má revíziu 02 iba v testoch', () => {
    expect(DEFINICIA_02_ID).not.toBe(DEFINICIA_01_ID)
  })
})
