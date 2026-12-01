import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI, type SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { NB } from '@/lib/kalkulacia/format'
import { aplikujDavku } from '@/lib/operacie'
import { novyRozpocet } from '@/lib/testy/tvorba'
import {
  cipySablony,
  dalsiKodMiestnosti,
  druhyMiestnosti,
  jeVlastnaMiestnost,
  oznamDruhu,
  zmenaDruhu,
  zvolenyDruh,
  HRANICE_ROZMERU,
  nezvyclajnyRozmer,
  opravaRozmeru,
  vetaRozmeru,
  hodnotaZPola,
  nazovNovejMiestnosti,
  nazovPoOpusteni,
  odobratie,
  oznamMiestnosti,
  oznamPlati,
  pocetMiestnosti,
  pridanieVlastnej,
  pridanieZoSablony,
  stitokMiestnosti,
  suhrnMiestnosti,
  textPola,
  textSuhrnu,
  textVzorca,
  vypocetRiadku,
  zmenaCisla,
  zmenaNazvu,
} from './miestnosti'

/** Editor miestností (§6.4): pridanie zo šablóny, čísla po slovensky, súhrn, výpočet pod riadkom, vzorec, oznam. */

const V = VYCHODZI_VYPOCET_MIESTNOSTI

const mi = (kod: string, nazov: string, dlzka: string | null, sirka: string | null, dvere = 1, okna = 0, z: Partial<Miestnost> = {}): Miestnost => ({
  kod,
  nazov,
  poradie: Number(kod.slice(1)) || 1,
  dlzka,
  sirka,
  vyska: null,
  dvere,
  okna,
  znacky: [],
  ...z,
})

/** 7 miestností ukážky (VZOR). */
const VZOR: Miestnost[] = [
  mi('m1', 'Obývačka', '5.2', '4.2', 2, 1),
  mi('m2', 'Kuchyňa', '3.4', '2.8', 1, 1),
  mi('m3', 'Spálňa', '4', '3.4', 1, 1),
  mi('m4', 'Detská izba', '3.6', '3', 1, 1),
  mi('m5', 'Kúpeľňa', '2.4', '1.8', 1, 0),
  mi('m6', 'WC', '1.5', '0.9', 1, 0),
  mi('m7', 'Chodba', '5', '1.4', 5, 0),
]

const sablona = (nazov: string, z: Partial<SablonaMiestnosti> = {}): SablonaMiestnosti => ({
  id: `id-${nazov}`,
  kod: nazov.toLowerCase(),
  nazov,
  poradie: 1,
  dlzka: '3',
  sirka: '1.2',
  dvere: 1,
  okna: 0,
  znacky: ['vonkajsia'],
  vNovejZakazke: false,
  ...z,
})

describe('kód a názov novej miestnosti', () => {
  it('kód = prvý voľný m1, m2 … (aj po odobratí zo stredu)', () => {
    expect(dalsiKodMiestnosti([])).toBe('m1')
    expect(dalsiKodMiestnosti(VZOR)).toBe('m8')
    expect(dalsiKodMiestnosti(VZOR.filter((m) => m.kod !== 'm3'))).toBe('m3')
    // kódy z importu („1.01“) nevadia
    expect(dalsiKodMiestnosti([{ kod: '1.01' }, { kod: 'm1' }])).toBe('m2')
  })

  it('kód odobratej miestnosti, na ktorý ešte odkazujú voľby konfigurátorov, sa neopakuje (§4.3)', () => {
    const bezM3 = VZOR.filter((m) => m.kod !== 'm3')
    expect(dalsiKodMiestnosti(bezM3, new Set(['m3']))).toBe('m8')
    expect(dalsiKodMiestnosti(bezM3, new Set(['m3', 'm8', 'm9']))).toBe('m10')
    expect(dalsiKodMiestnosti(bezM3, new Set())).toBe('m3')
    const op = pridanieZoSablony(sablona('Kúpeľňa'), bezM3, new Set(['m3']))
    expect(op.typ === 'miestnost.pridaj' && op.miestnost.kod).toBe('m8')
    const vl = pridanieVlastnej(bezM3, new Set(['m3']))
    expect(vl.typ === 'miestnost.pridaj' && vl.miestnost.kod).toBe('m8')
  })

  it('opakovaný názov dostane poradové číslo (bez ohľadu na veľkosť písmen), prvý voľný', () => {
    expect(nazovNovejMiestnosti('Balkón', VZOR)).toBe('Balkón')
    expect(nazovNovejMiestnosti('Spálňa', VZOR)).toBe('Spálňa 2')
    expect(nazovNovejMiestnosti('spálňa', [...VZOR, mi('m8', 'Spálňa 2', null, null)])).toBe('spálňa 3')
    expect(nazovNovejMiestnosti('  WC ', VZOR)).toBe('WC 2')
  })
})

describe('pridanie a odobratie', () => {
  it('zo šablóny: rozmery, dvere, okná a značky zo Správy, výška predvolená, kód m8, číslovaný názov', () => {
    const op = pridanieZoSablony(sablona('Kúpeľňa', { dlzka: '2.4', sirka: '1.8', znacky: ['mokra', 'kupelna'] }), VZOR)
    expect(op).toEqual({
      typ: 'miestnost.pridaj',
      miestnost: { kod: 'm8', nazov: 'Kúpeľňa 2', dlzka: '2.4', sirka: '1.8', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'] },
    })
    // operácia je platná – miestnosť sa pridá na koniec
    const r = novyRozpocet({ miestnosti: VZOR })
    const v = aplikujDavku(r, [op])
    expect(v.ok && v.rozpocet.miestnosti.at(-1)?.nazov).toBe('Kúpeľňa 2')
  })

  it('šablóna bez rozmeru ostane bez rozmeru; značky sú kópia', () => {
    const s = sablona('Šatník', { dlzka: null, sirka: null, znacky: [] })
    const op = pridanieZoSablony(s, [])
    expect(op.typ === 'miestnost.pridaj' && op.miestnost).toMatchObject({ kod: 'm1', nazov: 'Šatník', dlzka: null, sirka: null })
    if (op.typ === 'miestnost.pridaj') expect(op.miestnost.znacky).not.toBe(s.znacky)
  })

  it('vlastný názov: „Miestnosť N“ bez rozmerov, 1 dvere, 0 okien, bez značiek', () => {
    expect(pridanieVlastnej(VZOR)).toEqual({
      typ: 'miestnost.pridaj',
      miestnost: { kod: 'm8', nazov: 'Miestnosť 8', dlzka: null, sirka: null, vyska: null, dvere: 1, okna: 0, znacky: [] },
    })
    const op = pridanieVlastnej([mi('m1', 'Miestnosť 2', null, null)])
    expect(op.typ === 'miestnost.pridaj' && op.miestnost.nazov).toBe('Miestnosť 2 2')
  })

  it('čipy: iba šablóny s názvom (staré kódy z Excelu bez názvu nie)', () => {
    expect(cipySablony([sablona('Kúpeľňa'), sablona('', { kod: '1.01' }), sablona('  ', { kod: '1.02' })]).map((s) => s.nazov)).toEqual(['Kúpeľňa'])
  })

  it('odobratie a oznam s Vrátiť: odobratá sa vráti na pôvodné poradie, pridaná sa odoberie', () => {
    const r = novyRozpocet({ miestnosti: VZOR })
    const o = oznamMiestnosti([odobratie('m3')], VZOR)
    expect(o).toMatchObject({ druh: 'odobrata', kod: 'm3', text: 'Odobratá miestnosť: Spálňa' })
    const bez = aplikujDavku(r, [odobratie('m3')])
    if (!bez.ok) throw new Error(bez.chyba.sprava)
    expect(oznamPlati(o!, bez.rozpocet.miestnosti)).toBe(true)
    const spat = aplikujDavku(bez.rozpocet, o!.vratit)
    if (!spat.ok) throw new Error(spat.chyba.sprava)
    expect(spat.rozpocet.miestnosti).toEqual(VZOR)
    expect(oznamPlati(o!, spat.rozpocet.miestnosti)).toBe(false)

    const pridanie = pridanieVlastnej(VZOR)
    const p = oznamMiestnosti([pridanie], VZOR)
    expect(p).toMatchObject({ druh: 'pridana', kod: 'm8', text: 'Pridaná miestnosť: Miestnosť 8', vratit: [{ typ: 'miestnost.odstran', kod: 'm8' }] })
    expect(oznamPlati(p!, VZOR)).toBe(false)
    // písanie, viac operácií alebo neznáma miestnosť oznam nemá
    expect(oznamMiestnosti([{ typ: 'miestnost.uprav', kod: 'm1', zmeny: { dlzka: '5' } }], VZOR)).toBeNull()
    expect(oznamMiestnosti([odobratie('m1'), odobratie('m2')], VZOR)).toBeNull()
    expect(oznamMiestnosti([odobratie('m9')], VZOR)).toBeNull()
    expect(oznamMiestnosti([], VZOR)).toBeNull()
  })
})

describe('čísla v poliach (slovenské, parseNum)', () => {
  it('rozmer: čiarka, medzery, 3 desatinné miesta; prázdny = bez rozmeru; neplatný / záporný = undefined', () => {
    expect(hodnotaZPola('dlzka', '5,2')).toBe('5.2')
    expect(hodnotaZPola('dlzka', ' 3,')).toBe('3')
    expect(hodnotaZPola('sirka', '2,3456')).toBe('2.346')
    expect(hodnotaZPola('vyska', '')).toBeNull()
    expect(hodnotaZPola('dlzka', 'abc')).toBeUndefined()
    expect(hodnotaZPola('dlzka', '-1')).toBeUndefined()
    expect(hodnotaZPola('dlzka', '2000000000')).toBeUndefined()
  })

  it('kusy: celé číslo 0 – 99 (zaokrúhli), prázdne = 0', () => {
    expect(hodnotaZPola('dvere', '2')).toBe(2)
    expect(hodnotaZPola('okna', '1,5')).toBe(2)
    expect(hodnotaZPola('okna', '')).toBe(0)
    expect(hodnotaZPola('dvere', '100')).toBeUndefined()
    expect(hodnotaZPola('dvere', 'x')).toBeUndefined()
  })

  it('zmena čísla = miestnost.uprav iba pri inej hodnote', () => {
    const m = VZOR[0]!
    expect(zmenaCisla(m, 'dlzka', '5,20')).toBeNull()
    expect(zmenaCisla(m, 'dlzka', '5,3')).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { dlzka: '5.3' } })
    expect(zmenaCisla(m, 'sirka', '')).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { sirka: null } })
    expect(zmenaCisla(mi('m9', 'X', null, null), 'sirka', '')).toBeNull()
    expect(zmenaCisla(m, 'vyska', '2,7')).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { vyska: '2.7' } })
    expect(zmenaCisla(m, 'dvere', '2')).toBeNull()
    expect(zmenaCisla(m, 'okna', '3')).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { okna: 3 } })
    expect(zmenaCisla(m, 'okna', 'abc')).toBeNull()
  })

  it('hodnota poľa: rozmer 2 – 3 desatinné miesta, výška bez vlastnej = predvolená verzie, kusy', () => {
    const m = mi('m1', 'A', '5.2', '2.375', 2, 1)
    expect(textPola(m, 'dlzka', V)).toBe('5,20')
    expect(textPola(m, 'sirka', V)).toBe('2,375')
    expect(textPola(m, 'vyska', V)).toBe('2,60')
    expect(textPola({ ...m, vyska: '3' }, 'vyska', V)).toBe('3,00')
    expect(textPola(mi('m2', 'B', null, null), 'dlzka', V)).toBe('')
    expect(textPola(m, 'dvere', V)).toBe('2')
  })

  it('názov: písanie bez orezania, opustenie oreže a prázdny vráti', () => {
    const m = VZOR[0]!
    expect(zmenaNazvu(m, 'Obývačka')).toBeNull()
    expect(zmenaNazvu(m, 'Obývačka ')).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { nazov: 'Obývačka ' } })
    expect(nazovPoOpusteni({ ...m, nazov: ' Salón ' }, 'Obývačka', 1)).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { nazov: 'Salón' } })
    expect(nazovPoOpusteni({ ...m, nazov: '' }, 'Obývačka', 1)).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { nazov: 'Obývačka' } })
    expect(nazovPoOpusteni({ ...m, nazov: ' ' }, '', 3)).toEqual({ typ: 'miestnost.uprav', kod: 'm1', zmeny: { nazov: 'Miestnosť 3' } })
    expect(nazovPoOpusteni(m, 'Obývačka', 1)).toBeNull()
  })
})

describe('texty z enginu', () => {
  it('zbalený súhrn ako ukážka: „7 miestností · 68,4 m² podlahy · 195 m² stien“', () => {
    expect(textSuhrnu(VZOR, V)).toBe(`7${NB}miestností · 68,4${NB}m² podlahy · 195${NB}m² stien`)
    expect(suhrnMiestnosti([VZOR[4]!], V)).toEqual({ pocet: `1${NB}miestnosť`, podlaha: `4,3${NB}m²`, steny: `20${NB}m²` })
    expect(pocetMiestnosti(3)).toBe(`3${NB}miestnosti`)
  })

  it('štítok miestnosti: podlaha s 1 desatinným miestom; bez rozmeru null', () => {
    expect(stitokMiestnosti(VZOR[4]!, V)).toEqual({ nazov: 'Kúpeľňa', podlaha: `4,3${NB}m²` })
    expect(stitokMiestnosti(mi('m9', ' ', null, '2'), V)).toEqual({ nazov: 'Miestnosť', podlaha: null })
  })

  it('výpočet pod riadkom (Obývačka ukážky): podlaha 21,84 · steny 43,88 · strop 21,84 · obvod 18,80', () => {
    expect(vypocetRiadku(VZOR[0]!, V)).toEqual([
      { nazov: 'podlaha', hodnota: `21,84${NB}m²` },
      { nazov: 'steny', hodnota: `43,88${NB}m²` },
      { nazov: 'strop', hodnota: `21,84${NB}m²` },
      { nazov: 'obvod', hodnota: `18,80${NB}m` },
    ])
    expect(vypocetRiadku(mi('m9', 'X', '3', null), V)).toBeNull()
  })

  it('vzorec s konštantami verzie (nie napevno 1,6 / 1,8)', () => {
    expect(textVzorca(V)).toContain(`dvere × 1,6${NB}m² − okná × 1,8${NB}m²`)
    expect(textVzorca(V)).toContain(`výška bez zadania 2,6${NB}m`)
    const iny = textVzorca({ ...V, plochaDveri: '2', plochaOkna: '1.25', vyskaMiestnosti: '2.8' })
    expect(iny).toContain(`dvere × 2${NB}m² − okná × 1,25${NB}m²`)
    expect(iny).toContain(`2,8${NB}m`)
  })
})

describe('nezvyčajne veľký rozmer (kolo k23 a-B7)', () => {
  const m = (dlzka: string | null, sirka: string | null, vyska: string | null = null) => ({ kod: 'm2', dlzka, sirka, vyska })
  it('hranice: dĺžka a šírka nad 15 m, výška nad 5 m; na hranici a bez rozmeru nič', () => {
    expect(HRANICE_ROZMERU).toEqual({ dlzka: 15, sirka: 15, vyska: 5 })
    expect(nezvyclajnyRozmer(m('15', '0.9'), 'dlzka')).toBeNull()
    expect(nezvyclajnyRozmer(m(null, null), 'sirka')).toBeNull()
    expect(nezvyclajnyRozmer(m('2', '2', null), 'vyska')).toBeNull()
    expect(nezvyclajnyRozmer(m('2', '2', '5'), 'vyska')).toBeNull()
  })
  it('148 (cm) → 1,48 m; 260 → 2,6 m; 4850 (mm) → 4,85 m; nesedí ani jedno → bez návrhu', () => {
    const n = nezvyclajnyRozmer(m('148', '0.9'), 'dlzka')
    expect(n).toEqual({ pole: 'dlzka', hodnota: '148', navrh: '1.48' })
    expect(vetaRozmeru(n!)).toBe(`148${NB}m – nemysleli ste 1,48${NB}m?`)
    expect(nezvyclajnyRozmer(m('2', '2', '260'), 'vyska')?.navrh).toBe('2.6')
    expect(nezvyclajnyRozmer(m('4850', '2'), 'dlzka')?.navrh).toBe('4.85')
    const velke = nezvyclajnyRozmer(m('148000', '2'), 'dlzka')
    expect(velke?.navrh).toBeNull()
    expect(vetaRozmeru(velke!)).toBe(`148${NB}000${NB}m je nezvyčajne veľa – rozmery sú v metroch.`)
    // 15,5 m: ÷ 100 by dalo 0,155 m – rozumný návrh to nie je, ale ostáva ponuka (rozpočtár rozhodne)
    expect(nezvyclajnyRozmer(m('15.5', '2'), 'dlzka')?.navrh).toBe('0.155')
  })
  it('oprava je jedna zmena miestnosti', () => {
    expect(opravaRozmeru({ kod: 'm2' }, { pole: 'dlzka', hodnota: '148', navrh: '1.48' })).toEqual({ typ: 'miestnost.uprav', kod: 'm2', zmeny: { dlzka: '1.48' } })
  })
})

describe('druh vlastnej miestnosti (kolo k24 a-B3, R6)', () => {
  /** šablóny firmy ako v ostrej: Spálňa a Detská izba majú tú istú sadu `izba`, Chodba bez značiek */
  const SABLONY = [
    { nazov: 'Obývačka', znacky: ['izba', 'obyvacka'] },
    { nazov: 'Kuchyňa', znacky: ['kuchyna', 'izba'] },
    { nazov: 'Spálňa', znacky: ['izba'] },
    { nazov: 'Detská izba', znacky: ['izba'] },
    { nazov: 'Kúpeľňa', znacky: ['mokra', 'kupelna', 'izba'] },
    { nazov: 'WC', znacky: ['mokra', 'izba', 'wc'] },
    { nazov: 'Chodba', znacky: [] },
    { nazov: '', znacky: ['x'] },
  ]
  const ludsky = (z: string) => ({ izba: 'izba', mokra: 'mokrá miestnosť' })[z] ?? z
  const druhy = druhyMiestnosti(SABLONY, ludsky)

  it('druhy zo šablón: každá sada raz, v poradí; jedna šablóna = jej názov, viac = značky ľudsky; bez značiek a bez názvu nie', () => {
    expect(druhy.map((x) => x.nazov)).toEqual(['Obývačka', 'Kuchyňa', 'Izba', 'Kúpeľňa', 'WC'])
    expect(druhy[2]).toEqual({ kluc: 'izba', znacky: ['izba'], nazov: 'Izba' })
    expect(druhy[3]?.znacky).toEqual(['mokra', 'kupelna', 'izba'])
    expect(druhyMiestnosti([], ludsky)).toEqual([])
  })

  it('voľbu má iba miestnosť s vlastným názvom; zvolený druh podľa sady značiek (nič predoznačené)', () => {
    expect(jeVlastnaMiestnost({ nazov: 'Šatník' }, SABLONY)).toBe(true)
    expect(jeVlastnaMiestnost({ nazov: 'Miestnosť 8' }, SABLONY)).toBe(true)
    expect(jeVlastnaMiestnost({ nazov: 'Kúpeľňa 2' }, SABLONY)).toBe(false)
    expect(jeVlastnaMiestnost({ nazov: 'spálňa' }, SABLONY)).toBe(false)
    expect(zvolenyDruh({ znacky: [] }, druhy)).toBeNull()
    expect(zvolenyDruh({ znacky: ['izba'] }, druhy)).toBe('izba')
    expect(zvolenyDruh({ znacky: ['wc', 'mokra', 'izba'] }, druhy)).toBe(druhy[4]?.kluc)
    expect(zvolenyDruh({ znacky: ['vlastna'] }, druhy)).toBeNull()
  })

  it('zmena druhu = `miestnost.uprav { znacky }` (bez migrácie), „nijako“ = bez značiek; bez zmeny nič; oznam', () => {
    const m = mi('m8', 'Šatník', '2', '1.6')
    expect(zmenaDruhu(m, druhy[2]!)).toEqual({ typ: 'miestnost.uprav', kod: 'm8', zmeny: { znacky: ['izba'] } })
    expect(zmenaDruhu({ ...m, znacky: ['izba'] }, druhy[2]!)).toBeNull()
    expect(zmenaDruhu({ ...m, znacky: ['izba'] }, null)).toEqual({ typ: 'miestnost.uprav', kod: 'm8', zmeny: { znacky: [] } })
    expect(zmenaDruhu(m, null)).toBeNull()
    // operácia prejde schémou a uloží značky
    const r = aplikujDavku({ ...novyRozpocet(), miestnosti: [m] }, [zmenaDruhu(m, druhy[2]!)!])
    expect(r.ok && r.rozpocet.miestnosti[0]?.znacky).toEqual(['izba'])
    expect(oznamDruhu('Šatník', druhy[2]!)).toBe('Šatník – štarty s ňou počítajú ako: Izba')
    expect(oznamDruhu('Šatník', null)).toBe('Šatník – bez druhu, štarty ju vynechajú')
  })
})
