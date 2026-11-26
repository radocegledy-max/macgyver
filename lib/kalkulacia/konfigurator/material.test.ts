/**
 * Generátor nad definíciou 02 Stavba – materiál so zdrojom 01 (docs/KONFIGURATOR-MATERIAL.md §3): skupiny z prác,
 * stíšené skupiny, chyby zdroja, varianty, „Ako sa to ráta“, ručný počet, vlastný materiál skupiny, rýchle štarty
 * a zlatá sada nad miestnosťami ukážky (Kompletná rekonštrukcia 01 → Materiál ku všetkým prácam).
 */
import { describe, expect, it } from 'vitest'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia02, idKatalogu02, konfig01, konfig02, prazdnyKonfig02, PRIRAZKA_02, vstup02, vyskyt } from '@/lib/testy/material'
import { klucCenyRiadku } from './ceny'
import { dlazdiceModulu, generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { hodnotyVyskytu } from './podmienky'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, RychlyStart, Sucast, VolbaCeny } from './typy'
import { konfigZRychlehoStartu, najdiDlazdicu, novyVyskyt } from './volby'

const d1 = definicia01()
const d2 = definicia02()
const kompletna01 = () => konfigZRychlehoStartu(d1, d1.rychleStarty[0]!, prazdnyKonfig(), miestnostiVzoru(), V, idVyskytov('p'))
const priecky = (x: Record<string, string>, rozmer = { dlzka: '3.5', vyska: '2.6' }, id = 'n1') => vyskyt(id, { parametre: x, rozmer })
const riadky = (k02: KonfigModulu, k01: KonfigModulu | null, zapnuty = true) => generujModul(vstup02(k02, k01, miestnostiVzoru(), zapnuty))
const tabulka = (k02: KonfigModulu, k01: KonfigModulu | null) => riadky(k02, k01).riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.mj])

describe('skupina materiálu z prác 01', () => {
  it('priečka murovaná 10 cm: tvárnice YTONG 100 a lepidlo; Ešte sa hodí sa nepridá samo; bez hlavného riadku', () => {
    const k01 = konfig01({ novePriecky: [priecky({ mat: 'mur', hr: 'h10' })] })
    const g = riadky(konfig02({ matPriecky: [vyskyt('g1')] }), k01)
    expect(g.chyby).toEqual([])
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.mj, r.sekcia, r.katalogPolozkaId])).toEqual([
      ['g1:ytong100', 'YTONG 100 – nové priečky', '84', 'ks', 'Materiál stavebný', idKatalogu02('YTONG 100')],
      ['g1:lepidlo', 'Lepidlo YTONG – nové priečky', '2', 'vrece', 'Materiál stavebný', idKatalogu02('Lepidlo YTONG')],
    ])
    const v = g.vyskyty.g1!
    expect(v.praca).toEqual({ existuje: true, dlazdica: 'novePriecky', nazov: 'Nové priečky', mnozstvo: '9.1', mj: 'm²', vyskyty: 1 })
    expect([v.mnozstvo, v.mj, v.miestnosti, v.riadky]).toEqual(['9.1', 'm²', [], ['g1:ytong100', 'g1:lepidlo']])
    // neuplatnené súčasti (SDK, iné hrúbky) a vypnuté „Ešte sa hodí“
    expect(v.sucasti.filter((s) => s.uplatnena).map((s) => [s.id, s.zapnuta, s.mnozstvo])).toEqual([
      ['ytong100', true, '84'],
      ['lepidlo', true, '2'],
      ['pur', false, '1'],
      ['rohovnik', false, '1'],
    ])
    expect(v.sucasti.find((s) => s.id === 'ytong100')?.vypocet).toMatchObject({ potreba: '75.894', sRezervou: '83.4834', rezerva: '10', mnozstvo: '84' })
    expect(v.sucasti.find((s) => s.id === 'pur')?.vypocet).toBeNull()
    expect(v.sucasti.find((s) => s.id === 'platne')).toMatchObject({ uplatnena: false, mnozstvo: '0' })
  })

  it('zmena priečky v 01 na sadrokartón vymení zoznam; dve priečky 10 a 15 cm = dva riadky tvárnic, lepidlo jedno', () => {
    const sdk = tabulka(konfig02({ matPriecky: [vyskyt('g1')] }), konfig01({ novePriecky: [priecky({ mat: 'sdk' })] }))
    expect(sdk).toEqual([
      ['g1:platne', 'SDK Rigips biely – nové priečky', '9', 'platňa'],
      ['g1:uw', 'UW - 100 profil – nové priečky', '2', 'ks'],
      ['g1:cd', 'CD - 100 profil – nové priečky', '7', 'ks'],
      ['g1:tmel', 'Tmel SDK hrubý – nové priečky', '1', 'vrece'],
      ['g1:paska', 'Páska na škáry SDK – nové priečky', '1', 'rol'],
      ['g1:spoj', 'Spojovací material SDK – nové priečky', '1', 'set'],
    ])
    const dve = konfig01({ novePriecky: [priecky({ mat: 'mur', hr: 'h10' }), priecky({ mat: 'mur', hr: 'h15' }, { dlzka: '2', vyska: '2.5' }, 'n2')] })
    expect(tabulka(konfig02({ matPriecky: [vyskyt('g1')] }), dve)).toEqual([
      ['g1:ytong100', 'YTONG 100 – nové priečky', '84', 'ks'],
      // 2 × 2,5 = 5 m² × 8,34 = 41,7 × 1,1 = 45,87 → 46
      ['g1:ytong150', 'YTONG 150 – nové priečky', '46', 'ks'],
      // (9,1 × 10 + 5 × 15) × 0,25 = 41,5 kg × 1,1 = 45,65 ÷ 25 → 2
      ['g1:lepidlo', 'Lepidlo YTONG – nové priečky', '2', 'vrece'],
    ])
  })

  it('vlastná hrúbka priečky: tvárnice „vlastná hrúbka“ bez ceny, lepidlo bez spotreby (poznámka)', () => {
    const k01 = konfig01({ novePriecky: [priecky({ mat: 'mur', hr: 'x-h9' })] }, { vlastneVolby: { 'novePriecky.hr': [{ id: 'x-h9', nazov: '9 cm', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] } })
    const g = riadky(konfig02({ matPriecky: [vyskyt('g1')] }), k01)
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.katalogPolozkaId, r.nakupMj])).toEqual([['g1:tvarniceIne', 'Tvárnice – nové priečky (vlastná hrúbka)', '84', null, null]])
    expect(g.vyskyty.g1?.sucasti.find((s) => s.id === 'lepidlo')).toMatchObject({ uplatnena: true, mnozstvo: '0', vypocet: { prispevky: [{ poznamka: 'bezHodnoty' }] } })
  })

  it('stíšená skupina: práca zanikla, 01 vypnutý, 01 bez volieb, podmienka práce neplatí – nič nevyrobí, výskyt si pamätá', () => {
    const k02 = konfig02({ matNivelizacia: [vyskyt('g1', { parametre: { rezerva: 'r5' } })], vodoinst: [vyskyt('v1')] })
    const prazdna = riadky(k02, konfig01({ dlazba: [vyskyt('d1', { miestnosti: ['m5'] })] }))
    expect(prazdna.riadky.map((r) => r.konfigKluc)).toEqual(['v1:hl'])
    expect(prazdna.vyskyty.g1?.praca).toEqual({ existuje: false, dlazdica: 'nivelizacia', nazov: 'Nivelizácia', mnozstvo: '0', mj: 'm²', vyskyty: 0 })
    expect(prazdna.vyskyty.g1?.sucasti.every((s) => s.uplatnena === false && s.vypocet === null)).toBe(true)
    const niv = konfig01({ nivelizacia: [vyskyt('n', { miestnosti: ['m5'] })] })
    expect(riadky(k02, niv).riadky.map((r) => r.konfigKluc)).toEqual(['g1:hmota', 'g1:pen', 'v1:hl'])
    expect(riadky(k02, niv, false).vyskyty.g1?.praca?.existuje).toBe(false)
    const bezVolieb = riadky(k02, null)
    expect([bezVolieb.chyby, bezVolieb.vyskyty.g1?.praca?.existuje, bezVolieb.vyskyty.g1?.praca?.nazov]).toEqual([[], false, 'Materiál na nivelizáciu'])
    // biela maľba pri farebnej práci neplatí; farebná áno
    const farebna = konfig01({ malba: [vyskyt('m', { miestnosti: ['m1'], parametre: { farba: 'far' } })] })
    const g = riadky(konfig02({ matMalbaBiela: [vyskyt('b')], matMalbaFarebna: [vyskyt('f')] }), farebna)
    expect(g.vyskyty.b?.praca?.existuje).toBe(false)
    expect(g.riadky.map((r) => r.predmet)).toEqual(['Farba na steny – odtieň DULUX K 5.07.77 – maľba farebná', 'Penetrácia hĺbková – maľba farebná'])
  })

  it('práca bez miestností existuje s množstvom 0; pripnutá revízia 01 bez dlaždice = práca neexistuje', () => {
    const g = riadky(konfig02({ matObklad: [vyskyt('g1')] }), konfig01({ obklad: [vyskyt('o')] }))
    expect([g.riadky, g.vyskyty.g1?.praca?.existuje, g.vyskyty.g1?.praca?.mnozstvo]).toEqual([[], true, '0'])
    const bezObkladu: DefiniciaKonfiguratora = { ...d1, kroky: d1.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((x) => x.id !== 'obklad'), detaily: null })) }
    const zdroje = { 'stavba-praca': { zapnuty: true, definicia: bezObkladu, konfig: konfig01({ obklad: [vyskyt('o', { miestnosti: ['m5'] })] }) } }
    const bez = generujModul({ ...vstup02(konfig02({ matObklad: [vyskyt('g1')] }), null), zdroje })
    expect(bez.vyskyty.g1?.praca).toMatchObject({ existuje: false, nazov: 'Materiál na obklad stien', mj: 'm²' })
  })

  it('chýbajúci stav zdroja: chyba, skupina sa nevyrobí (ani výsledok), ostatný materiál áno; zdroj závislý od iného', () => {
    const k02 = konfig02({ matObklad: [vyskyt('g1')], vodoinst: [vyskyt('v1')] })
    const g = generujModul({ ...vstup02(k02, null), zdroje: {} })
    expect(g.chyby.map((c) => c.kod)).toEqual(['chybaZdroj'])
    expect(g.riadky.map((r) => r.konfigKluc)).toEqual(['v1:hl'])
    expect(g.vyskyty.g1).toBeUndefined()
    const zavisly = generujModul({ ...vstup02(k02, null), zdroje: { 'stavba-praca': { zapnuty: true, definicia: d2, konfig: k02 } } })
    expect(zavisly.chyby.map((c) => c.kod)).toEqual(['zavislyZdroj'])
    expect(zavisly.vyskyty.g1?.praca?.existuje).toBe(false)
  })

  it('skupina má jeden výskyt – druhý je chyba', () => {
    const g = riadky(konfig02({ matOmietka: [vyskyt('g1'), vyskyt('g2')] }), konfig01({ omietka: [vyskyt('o', { miestnosti: ['m5'] })] }))
    expect(g.chyby).toEqual([{ kod: 'duplicitnyVyskyt', dlazdica: 'matOmietka', vyskyt: 'g2', sprava: 'Skupina „Materiál na starú omietku“ má viac výskytov – ráta sa iba prvý.' }])
    expect(g.riadky.map((r) => r.konfigKluc)).toEqual(['g1:vrecia'])
  })
})

describe('varianty, ceny a názvy riadkov materiálu', () => {
  const obklad01 = (format: string) => konfig01({ obklad: [vyskyt('o', { miestnosti: ['m5', 'm6'], parametre: { format } })] })
  const dlObklad = najdiDlazdicu(d2, 'matObklad') as Dlazdica

  it('variant: položka, spotreba a kľúč ceny podľa variantu; odporúčanie iba text', () => {
    const stan = riadky(konfig02({ matObklad: [vyskyt('g1')] }), obklad01('f120x60'))
    // 31,12 m² × 4 kg = 124,48 × 1,1 = 136,928 ÷ 25 → 6
    expect(stan.riadky[0]).toMatchObject({ konfigKluc: 'g1:lepidlo', predmet: 'Lepidlo S-line LSTAN20 standard – obklad stien', mnozstvo: '6', katalogPolozkaId: idKatalogu02('Lepidlo S-line LSTAN20 standard') })
    expect(stan.vyskyty.g1?.odporucane).toEqual([{ parameter: 'lepidlo', volba: 'flex', text: 'odporúčané pre veľký formát' }])
    expect(stan.vyskyty.g1?.sucasti[0]).toMatchObject({ klucCeny: 'matObklad.lepidlo.stan', zdrojCeny: 'priklad' })
    const flex = riadky(konfig02({ matObklad: [vyskyt('g1', { parametre: { lepidlo: 'flex' } })] }), obklad01('f30x60'))
    // 31,12 × 5,5 = 171,16 × 1,1 = 188,276 ÷ 25 → 8
    expect(flex.riadky[0]).toMatchObject({ predmet: 'Lepidlo S-line LFLEX20 flex – obklad stien', mnozstvo: '8' })
    expect(flex.vyskyty.g1?.odporucane).toEqual([])
    expect(flex.vyskyty.g1?.sucasti[0]?.klucCeny).toBe('matObklad.lepidlo.flex')
    expect(flex.vyskyty.g1?.sucasti[1]?.klucCeny).toBe('matObklad/pen')
  })

  it('prepis ceny pod kľúčom variantu platí iba pre ten výrobok', () => {
    const k02 = konfig02({ matObklad: [vyskyt('g1')] }, { prepisyCien: { 'matObklad.lepidlo.flex': { predajMj: '15', nakupMj: null } } })
    expect(riadky(k02, obklad01('f60x60')).riadky[0]).toMatchObject({ rezim: 'inherit' })
    const flex = { ...k02, dlazdice: { matObklad: { zapnuta: true, vyskyty: [vyskyt('g1', { parametre: { lepidlo: 'flex' } })] } } }
    expect(riadky(flex, obklad01('f60x60')).riadky[0]).toMatchObject({ rezim: 'fixed', pevnaCena: '15' })
    expect(riadky(flex, obklad01('f60x60')).vyskyty.g1?.sucasti[0]?.zdrojCeny).toBe('upravene')
  })

  it('vlastný variant: názov riadku = názov variantu, cena iba z prepisu (zdroj „vlastná“), spotreba a balenie variantu', () => {
    const mapei: VolbaCeny = { id: 'x-mapei', nazov: 'Lepidlo Mapei', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null, spotreba: '5', balenie: '20' }
    const zaklad = konfig02({ matObklad: [vyskyt('g1', { parametre: { lepidlo: 'x-mapei' } })] }, { vlastneVolby: { 'matObklad.lepidlo': [mapei] } })
    const bez = riadky(zaklad, obklad01('f60x60'))
    // 31,12 × 5 = 155,6 × 1,1 = 171,16 ÷ 20 → 9
    expect(bez.riadky[0]).toMatchObject({ predmet: 'Lepidlo Mapei – obklad stien', mnozstvo: '9', katalogPolozkaId: null, nakupMj: null })
    expect(bez.vyskyty.g1?.sucasti[0]).toMatchObject({ klucCeny: 'matObklad.lepidlo.x-mapei', zdrojCeny: 'chyba' })
    const sCenou = riadky({ ...zaklad, prepisyCien: { 'matObklad.lepidlo.x-mapei': { predajMj: '12', nakupMj: '10' } } }, obklad01('f60x60'))
    expect(sCenou.vyskyty.g1?.sucasti[0]?.zdrojCeny).toBe('vlastna')
    expect(sCenou.riadky[0]).toMatchObject({ rezim: 'fixed', pevnaCena: '12', nakupMj: '10' })
  })

  it('názov materiálu: snímka bez názvu → variant → názov súčasti; kľúč ceny bez variantu', () => {
    const bezNazvu = prazdnyKonfig02()
    for (const s of Object.values(bezNazvu.ceny)) delete s.nazov
    const g = riadky({ ...bezNazvu, dlazdice: { matObklad: { zapnuta: true, vyskyty: [vyskyt('g1')] } } }, obklad01('f60x60'))
    expect(g.riadky.map((r) => r.predmet).slice(0, 2)).toEqual(['Štandardné – obklad stien', 'Penetrácia – obklad stien'])
    const hodnoty = hodnotyVyskytu(bezNazvu, dlObklad, { parametre: {} })
    const sucast = (id: string) => dlObklad.sucasti.find((s) => s.id === id) as Sucast
    expect(klucCenyRiadku('matObklad', sucast('lepidlo'), hodnoty)).toBe('matObklad.lepidlo.stan')
    expect(klucCenyRiadku('matObklad', sucast('hydro'), hodnoty)).toBe('matObklad/hydro')
    // variant s cenou z položky (nie podľa parametra) a neznámy variant = kľúč súčasti
    expect(klucCenyRiadku('matObklad', { ...sucast('lepidlo'), cena: { druh: 'katalog', katalog: idKatalogu02('PUR pena') } }, hodnoty)).toBe('matObklad/lepidlo')
    expect(klucCenyRiadku('matObklad', sucast('lepidlo'), { ...hodnoty, lepidlo: { typ: 'volba', volba: null, vlastna: false } })).toBe('matObklad/lepidlo')
  })

  it('„Ako sa to ráta“ podľa variantu: prepis štandardného sa po prepnutí na flexibilné neuplatní, po návrate áno', () => {
    const ako = { lepidlo: { ako: { stan: { spotreba: '6', balenie: '20' } } } }
    const stan = riadky(konfig02({ matObklad: [vyskyt('g1', { sucasti: ako })] }), obklad01('f30x60'))
    // 31,12 × 6 = 186,72 × 1,1 = 205,392 ÷ 20 → 11
    expect(stan.riadky[0]?.mnozstvo).toBe('11')
    expect(stan.vyskyty.g1?.sucasti[0]?.vypocet).toMatchObject({ spotreba: '6', balenie: '20', upravene: true })
    const flex = riadky(konfig02({ matObklad: [vyskyt('g1', { parametre: { lepidlo: 'flex' }, sucasti: ako })] }), obklad01('f30x60'))
    expect(flex.vyskyty.g1?.sucasti[0]?.vypocet).toMatchObject({ spotreba: '5.5', balenie: '25', upravene: false })
    // bez variantu kľúč „-“
    const pen = riadky(konfig02({ matObklad: [vyskyt('g1', { sucasti: { pen: { ako: { '-': { spotreba: '1' } } } } })] }), obklad01('f30x60'))
    // 31,12 × 1 = 31,12 × 1,1 = 34,232 ÷ 5 → 7
    expect(pen.riadky[1]).toMatchObject({ konfigKluc: 'g1:pen', mnozstvo: '7' })
  })

  it('rezerva skupiny, vypnutý riadok (dodá klient), ručný počet a Ešte sa hodí', () => {
    const k01 = konfig01({ novePriecky: [priecky({ mat: 'mur', hr: 'h10' })], zakryvanie: [vyskyt('z', { kusy: '2' })] })
    const k02 = konfig02({
      matPriecky: [vyskyt('g1', { parametre: { rezerva: 'r0' }, sucasti: { lepidlo: { zapnuta: false }, pur: { zapnuta: true, mnozstvo: '3' } } })],
      matZakryvanie: [vyskyt('g2', { sucasti: { folia: { mnozstvo: '4' } } })],
    })
    const g = riadky(k02, k01)
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.sekcia])).toEqual([
      // 75,894 bez rezervy → 76
      ['g1:ytong100', 'YTONG 100 – nové priečky', '76', 'Materiál stavebný'],
      ['g1:pur', 'PUR pena – nové priečky', '3', 'Materiál stavebný'],
      ['g2:folia', 'Fólia zakrývacia – zakrývanie', '4', 'Materiál ostatný'],
      ['g2:papier', 'Papier zakrývací – zakrývanie', '6', 'Materiál ostatný'],
      ['g2:paska', 'Páska stavebná ochranná – zakrývanie', '2', 'Materiál ostatný'],
    ])
    // 22,75 kg bez rezervy ÷ 25 → 1 vrece (vypnuté – dodá klient – ale „+ cena“ v rozhraní)
    expect(g.vyskyty.g1?.sucasti.find((s) => s.id === 'lepidlo')).toMatchObject({ zapnuta: false, mnozstvo: '1' })
    expect(g.vyskyty.g2?.sucasti[0]).toMatchObject({ rucne: true, mnozstvo: '4', vypocet: { mnozstvo: '4', rucne: true, potreba: '12' } })
    expect(g.vyskyty.g1?.sucasti.find((s) => s.id === 'pur')).toMatchObject({ rucne: true, vypocet: null })
  })
})

describe('vlastný materiál skupiny a pravidlá mimo skupiny', () => {
  it('vlastný materiál ide hneď za skupinu a vznikne iba pri existujúcej práci', () => {
    const vlastny = { id: 'x-vlm', krok: 'murovanie', nazov: 'Lepidlo Ceresit', mj: 'vrece', katalog: null, mnozstvo: 'kusy' as const, skupina: 'matPriecky' }
    const inyKrok = { ...vlastny, id: 'x-iny', nazov: 'Iný', skupina: 'matObklad' }
    const bezSkupiny = { ...vlastny, id: 'x-bez', nazov: 'Bez skupiny', skupina: undefined }
    const k02 = konfig02(
      { matPriecky: [vyskyt('g1')], matStierkovanie: [vyskyt('g3')], 'x-vlm': [vyskyt('v1', { kusy: '2' })], 'x-iny': [vyskyt('v2')], 'x-bez': [vyskyt('v3')] },
      { vlastneDlazdice: [bezSkupiny, vlastny, inyKrok] },
    )
    const poradie = dlazdiceModulu(d2, k02).filter((x) => x.krok.id === 'murovanie').map((x) => [x.dlazdica.id, x.skupina ?? null])
    expect(poradie).toEqual([
      ['matPriecky', null],
      ['x-vlm', 'matPriecky'],
      ['matSdkStrop', null],
      ['matStierkovanie', null],
      ['matNivelizacia', null],
      ['matDrazky', null],
      ['x-bez', null],
      ['x-iny', 'matObklad'],
    ])
    const s = konfig01({ novePriecky: [priecky({ mat: 'mur', hr: 'h10' })], stierkovanie: [vyskyt('s', { miestnosti: ['m5'] })] })
    expect(riadky(k02, s).riadky.map((r) => r.konfigKluc)).toEqual(['g1:ytong100', 'g1:lepidlo', 'v1:hl', 'g3:stierka', 'g3:pen', 'g3:siet', 'v3:hl'])
    // práca zanikla – vlastný materiál skupiny sa nevyrobí, iný vlastný áno
    expect(riadky(k02, konfig01({ stierkovanie: [vyskyt('s', { miestnosti: ['m5'] })] })).riadky.map((r) => r.konfigKluc)).toEqual(['g3:stierka', 'g3:pen', 'g3:siet', 'v3:hl'])
  })

  it('pravidlo „hlavné“ v skupine = súčet vyhovujúcich prác; iné pravidlá v skupine 0; spotreba mimo skupiny 0; názov materiálu bez položky', () => {
    const skupina = najdiDlazdicu(d2, 'matPriecky') as Dlazdica
    const hlavne: Sucast = { id: 'h', nazov: 'Hlavné', nazovRiadku: [{ material: true }, ' – x'], mj: null, sekcia: null, cena: { druh: 'ziadna' }, mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false, ak: { parameter: 'mat', je: ['mur'] } }
    const cleny: Sucast = { ...hlavne, id: 'c', ak: null, mnozstvo: { druh: 'cleny', cleny: ['x'] } }
    const upravena: DefiniciaKonfiguratora = {
      ...d2,
      kroky: d2.kroky.map((k) => ({
        ...k,
        dlazdice: k.dlazdice.map((x) =>
          x.id === 'matPriecky'
            ? { ...skupina, sucasti: [hlavne, cleny] }
            : x.id === 'vodoinst'
              ? { ...x, sucasti: [{ ...hlavne, id: 's', ak: null, mnozstvo: (najdiDlazdicu(d2, 'matOmietka') as Dlazdica).sucasti[0]!.mnozstvo }] }
              : x,
        ),
      })),
    }
    const dve = konfig01({ novePriecky: [priecky({ mat: 'mur', hr: 'h10' }), priecky({ mat: 'sdk' }, { dlzka: '1', vyska: '2' }, 'n2')] })
    const g = generujModul({ ...vstup02(konfig02({ matPriecky: [vyskyt('g1')], vodoinst: [vyskyt('v1')] }), dve), definicia: upravena })
    // MJ riadku bez vlastnej = MJ dlaždice skupiny
    expect(g.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.mj])).toEqual([
      ['g1:h', 'Hlavné – x', '9.1', 'm²'],
      ['v1:hl', 'Vodoinštalačný materiál', '1', 'set'],
    ])
    expect(g.vyskyty.g1?.praca?.mnozstvo).toBe('11.1')
  })
})

describe('rýchle štarty materiálu', () => {
  const k01 = kompletna01()
  const zdroje = vstup02(prazdnyKonfig02(), k01).zdroje
  const start = (id: string) => d2.rychleStarty.find((s) => s.id === id)!

  it('Materiál ku všetkým prácam: skupina ku každej práci 01, odporúčaný variant, bez prác nič', () => {
    const k = konfigZRychlehoStartu(d2, start('vsetko'), prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m'), zdroje)
    expect(Object.keys(k.dlazdice)).toEqual(['matOmietka', 'matStierkovanie', 'matNivelizacia', 'matDrazky', 'matDlazba', 'matObklad', 'matSilikon', 'matMalbaBiela', 'matMalbaFarebna', 'matZakryvanie'])
    // dlažba 60 × 60 a obklad 120 × 60 začnú na flexibilnom lepidle (rozhodnutie k bodu 7)
    expect([k.dlazdice.matDlazba?.vyskyty[0]?.parametre.lepidlo, k.dlazdice.matObklad?.vyskyty[0]?.parametre.lepidlo, k.dlazdice.matSilikon?.vyskyty[0]?.parametre.sil]).toEqual(['flex', 'flex', 'biely'])
    expect(k.dlazdice.matObklad?.vyskyty[0]?.sucasti).toEqual({})
    const bezPrac = konfigZRychlehoStartu(d2, start('vsetko'), prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m'), vstup02(prazdnyKonfig02(), null).zdroje)
    expect(bezPrac.dlazdice).toEqual({})
    // bez zdrojov sa „ku všetkým prácam“ nevyhodnocuje
    expect(konfigZRychlehoStartu(d2, start('vsetko'), prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m')).dlazdice).toEqual({})
  })

  it('Iba lepidlá, hmoty a farby: súčasti bez značky vypnuté, skupina bez takej súčasti sa nepridá; skrytá skupina nie', () => {
    const k = konfigZRychlehoStartu(d2, start('hmoty'), prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m'), zdroje)
    expect(Object.keys(k.dlazdice)).toEqual(['matStierkovanie', 'matNivelizacia', 'matDrazky', 'matDlazba', 'matObklad', 'matSilikon', 'matMalbaBiela', 'matMalbaFarebna'])
    expect(k.dlazdice.matStierkovanie?.vyskyty[0]?.sucasti).toEqual({ siet: { zapnuta: false } })
    expect(k.dlazdice.matObklad?.vyskyty[0]?.sucasti).toEqual({ paska: { zapnuta: false } })
    const skryta: DefiniciaKonfiguratora = { ...d2, kroky: d2.kroky.map((kr) => ({ ...kr, dlazdice: kr.dlazdice.map((x) => (x.id === 'matObklad' ? { ...x, skryta: true } : x)) })) }
    expect(konfigZRychlehoStartu(skryta, start('hmoty'), prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m'), zdroje).dlazdice.matObklad).toBeUndefined()
  })

  it('štart s výskytmi skupín: skupina bez práce a druhý výskyt skupiny sa vynechajú; parametre štartu majú prednosť', () => {
    const s: RychlyStart = { id: 's', nazov: 'S', ikona: 'x', vyskyty: [
      { dlazdica: 'matPriecky', miestnosti: null, parametre: {}, mnozstvo: null },
      { dlazdica: 'matObklad', miestnosti: null, parametre: { lepidlo: 'stan' }, mnozstvo: null },
      { dlazdica: 'matObklad', miestnosti: null, parametre: {}, mnozstvo: null },
      { dlazdica: 'vodoinst', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne' as const, hodnota: '2' } },
    ] }
    const k = konfigZRychlehoStartu(d2, s, prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m'), zdroje)
    expect(Object.keys(k.dlazdice)).toEqual(['matObklad', 'vodoinst'])
    expect(k.dlazdice.matObklad?.vyskyty.map((v) => v.parametre.lepidlo)).toEqual(['stan'])
    // bez zdrojov sa skupiny vkladajú ako dnes (bez kontroly prác)
    expect(Object.keys(konfigZRychlehoStartu(d2, s, prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m')).dlazdice)).toEqual(['matPriecky', 'matObklad', 'vodoinst'])
  })

  it('nový výskyt skupiny s prácami začne na odporúčanom variante', () => {
    const dl = najdiDlazdicu(d2, 'matDlazba') as Dlazdica
    const prace = [{ vyskyt: 'd', mnozstvo: '1', mj: 'm²', kratko: '', dlzka: null, miestnosti: [], vlastne: false, hodnoty: hodnotyVyskytu(prazdnyKonfig(), najdiDlazdicu(d1, 'dlazba') as Dlazdica, { parametre: { format: 'f30x30' } }), sucasti: new Set<string>() }]
    expect(novyVyskyt(d2, dl, prazdnyKonfig02(), [], V, { id: 'a', prvy: true, prace }).parametre).toEqual({ lepidlo: 'stan', rezerva: 'r10' })
    const velka = [{ ...prace[0]!, hodnoty: hodnotyVyskytu(prazdnyKonfig(), najdiDlazdicu(d1, 'dlazba') as Dlazdica, { parametre: { format: 'f80x80' } }) }]
    expect(novyVyskyt(d2, dl, prazdnyKonfig02(), [], V, { id: 'a', prvy: true, prace: velka }).parametre).toEqual({ lepidlo: 'flex', rezerva: 'r10' })
  })
})

describe('zlatá sada nad miestnosťami ukážky: Kompletná rekonštrukcia 01 → Materiál ku všetkým prácam', () => {
  it('riadky, množstvá, bez ceny a suma (prirážka 02 = 10 %)', () => {
    const k01 = kompletna01()
    const k02 = konfigZRychlehoStartu(d2, d2.rychleStarty[0]!, prazdnyKonfig02(), miestnostiVzoru(), V, idVyskytov('m'), vstup02(prazdnyKonfig02(), k01).zdroje)
    const o = odhadVolieb({ ...vstup02(k02, k01), prirazka: PRIRAZKA_02, sadzbaDph: '0.23' })
    expect(o.generovanie.chyby).toEqual([])
    expect(o.generovanie.riadky.map((r) => [r.predmet, r.mnozstvo, r.mj])).toEqual(ZLATA_SADA)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene, o.naklad.zaokruhlene]).toEqual([21, 0, '1245.70', '1132.46'])
    // determinizmus
    expect(generujModul(vstup02(k02, k01))).toEqual(o.generovanie)
  })
})

/** Ručne prepočítané nad miestnosťami ukážky (VZOR) – výpočty v komentároch. */
const ZLATA_SADA: [string, string, string][] = [
  // stará omietka steny + stropy 195,12 m² × 0,5 ks = 97,56 → 98 ks (bez rezervy)
  ['Vrecia na odpad – stará omietka', '98', 'ks'],
  // stierkovanie 195,12 m² × 0,8 kg = 156,096 × 1,1 = 171,7056 ÷ 30 → 6 vriec
  ['Omietka sádrová – stierkovanie', '6', 'vrece'],
  // 195,12 × 0,15 l = 29,268 × 1,1 = 32,1948 ÷ 5 → 7 kanistrov
  ['Penetrácia hĺbková – stierkovanie', '7', 'kanister'],
  // 195,12 × 1,1 m² = 214,632 × 1,1 = 236,0952 ÷ 50 → 5 roliek
  ['Sklotextilná sieťka – stierkovanie', '5', 'rol'],
  // nivelizácia 68,43 m² × 3 mm × 1,6 kg = 328,464 × 1,1 = 361,3104 ÷ 25 → 15 vriec
  ['Samonivelizačná hmota – nivelizácia', '15', 'vrece'],
  // 68,43 × 0,15 = 10,2645 × 1,1 = 11,29095 ÷ 5 → 3 kanistre
  ['Penetrácia hĺbková – nivelizácia', '3', 'kanister'],
  // drážky 1 ks × 5 kg ÷ 5 kg → 1 vrece (bez rezervy)
  ['Sadra stavebná – drážky po rozvodoch', '1', 'vrece'],
  // dlažba Kuchyňa, Kúpeľňa, WC 15,19 m² × 5,5 kg (flex pri 60 × 60) = 83,545 × 1,1 = 91,8995 ÷ 25 → 4 vrecia
  ['Lepidlo S-line LFLEX20 flex – dlažba', '4', 'vrece'],
  // 15,19 × 0,15 = 2,2785 × 1,1 = 2,50635 ÷ 5 → 1 kanister
  ['Penetrácia hĺbková – dlažba', '1', 'kanister'],
  // obklad Kúpeľňa 20,24 m² × 5,5 kg (flex pri 120 × 60) = 111,32 × 1,1 = 122,452 ÷ 25 → 5 vriec
  ['Lepidlo S-line LFLEX20 flex – obklad stien', '5', 'vrece'],
  // 20,24 × 0,15 = 3,036 × 1,1 = 3,3396 ÷ 5 → 1 kanister
  ['Penetrácia hĺbková – obklad stien', '1', 'kanister'],
  // podlaha mokrej Kúpeľne 4,32 m² × 1,2 kg = 5,184 × 1,1 = 5,7024 ÷ 7 → 1 vedro
  ['Stierka hydroizolačná – obklad stien', '1', 'vedro'],
  // obvod Kúpeľne 8,4 m × 1 = 8,4 × 1,1 = 9,24 ÷ 10 → 1 rolka
  ['Hydroizolačná páska 12cm – obklad stien', '1', 'rol'],
  // silikón = obvod Kúpeľne 8,4 bm ÷ 10 = 0,84 × 1,1 = 0,924 → 1 kartuša
  ['Silikón sanitárny biely – silikónovanie', '1', 'kartuša'],
  // biela maľba 249,48 m² × 2 ÷ 10 = 49,896 l × 1,1 = 54,8856 ÷ 10 → 6 vedier
  ['Farba na steny biela Dulux – maľba biela', '6', 'vedro'],
  // 249,48 × 0,1 = 24,948 × 1,1 = 27,4428 ÷ 5 → 6 kanistrov
  ['Penetrácia hĺbková – maľba biela', '6', 'kanister'],
  // farebná stena Obývačka 13,52 m² × 2 ÷ 10 = 2,704 × 1,1 = 2,9744 ÷ 2,5 → 2 plechovky
  ['Farba na steny – odtieň DULUX K 5.07.77 – maľba farebná', '2', 'plechovka'],
  // 13,52 × 0,1 = 1,352 × 1,1 = 1,4872 ÷ 5 → 1 kanister
  ['Penetrácia hĺbková – maľba farebná', '1', 'kanister'],
  // zakrývanie 1 ks × 6 / 3 / 1 (bez rezervy)
  ['Fólia zakrývacia – zakrývanie', '6', 'ks'],
  ['Papier zakrývací – zakrývanie', '3', 'ks'],
  ['Páska stavebná ochranná – zakrývanie', '1', 'ks'],
]
