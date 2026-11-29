/**
 * Kolo k21 (balík B3 – zákazka, docs/KOLO-K21.md §4): ručná miestnosť bez druhu pri štarte s výberom podľa druhu (B11),
 * cena MJ súčasti na 2 – 4 miesta (B12), karta štartu „· 2 bez ceny“ (C1), presun medzi kartami šípkou (C3) a pás
 * prepojenia veci s jedinou miestnosťou bez čísla pri mene (C14).
 */
import { describe, expect, it } from 'vitest'
import Decimal from 'decimal.js'
import { generujModul, konfigZRychlehoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, snimka01, vstup01 } from '@/lib/testy/konfigurator'
import { definicia17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { miestnostiSablony04 } from '@/lib/testy/elektroinstalacia'
import { definicia10, ine04, prazdnyKonfig10 } from '@/lib/testy/svietidla'
import { definicia11, prazdnyKonfig11 } from '@/lib/testy/dvere'
import { nepridaneZoStartu, vetaBezDruhu, vetyNepridania } from './nepridane'
import { cenaMjNaObrazovke, pasPrepojenia, rychleStarty, sucastiPohladu, vetaPresunu, type ZakladPohladu } from './pohlad'

const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const NB = / /g
const t = (x: string | null) => (x === null ? null : x.replace(NB, ' '))
const SABLONY = SABLONY_MIESTNOSTI_01.map((s) => ({ nazov: s.nazov, znacky: [...(ZNACKY_MIESTNOSTI[s.nazov] ?? []), ...(s.nazov === 'Spálňa' ? ['spalna'] : [])] }))
/** zákazka so šablónami firmy (Spálňa so značkou `spalna`, ako po naplnení 17) */
const SO_SABLONAMI: Miestnost[] = miestnostiVzoru().map((m) => (m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m))
/** ručná miestnosť („Vlastný názov“ vo Výmerách): žiadna značka, žiadna šablóna */
const pracovna = (kod = 'm8', nazov = 'Pracovňa', poradie = 8): Miestnost => ({ kod, nazov, poradie, dlzka: '3.2', sirka: '2.8', vyska: null, dvere: 1, okna: 1, znacky: [] })

function zaklad(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[], x: Partial<ZakladPohladu> = {}): ZakladPohladu {
  return { definicia, konfig, miestnosti, vypocet: V, prirazka: '0.2', cenyDefinicie: null, sablony: SABLONY, ...x }
}

const vety = (z: ZakladPohladu) => rychleStarty(z).map((s) => [s.id, t(s.nepridane), t(s.nedostupny)])

describe('B11 – ručná miestnosť bez druhu pri štarte podľa druhu', () => {
  const d17 = definicia17()

  it('17 „Do každej izby“: Pracovňa (bez značky aj šablóny) vypadne a karta to povie; „Obývačka a spálňa“ nie (kolo k22 B1)', () => {
    const veta = 'Pracovňa nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím'
    expect(vety(zaklad(d17, prazdnyKonfig17(), [...SO_SABLONAMI, pracovna()]))).toEqual([
      // výber pre konkrétne miestnosti (obývačka, spálňa) – ručná miestnosť taká nebude, veta by bola zbytočná (k22 B1)
      ['obyvackaSpalna', null, null],
      ['izby', veta, null],
      // jedna do obývačky – výber „prvá so značkou“ ručnú miestnosť nemá čím nahradiť
      ['obyvacka', null, null],
    ])
    const s = d17.rychleStarty.find((x) => x.id === 'izby')!
    const p = nepridaneZoStartu({ definicia: d17, konfig: prazdnyKonfig17(), miestnosti: [...SO_SABLONAMI, pracovna()], vypocet: V, sablony: SABLONY }, s)
    expect(p.casti).toEqual([{ druh: 'bezDruhu', miestnosti: [{ kod: 'm8', nazov: 'Pracovňa' }] }])
  })

  it('miestnosť šablóny bez značiek (Chodba, Komora) druh má – nehlási sa; bez šablón firmy sa nehodnotí', () => {
    const komora: Miestnost = { ...pracovna('m8', 'Komora'), znacky: [] }
    expect(vety(zaklad(d17, prazdnyKonfig17(), [...SO_SABLONAMI, komora])).every(([, a, b]) => a === null && b === null)).toBe(true)
    expect(vety(zaklad(d17, prazdnyKonfig17(), [...SO_SABLONAMI, pracovna()], { sablony: undefined })).every(([, a, b]) => a === null && b === null)).toBe(true)
    // ručná miestnosť s názvom šablóny („Spálňa 2“) je staršie označenie – vybavuje ho veta o označení (k18)
    const s2: Miestnost = { ...pracovna('m8', 'Spálňa 2'), znacky: [] }
    expect(vety(zaklad(d17, prazdnyKonfig17(), [...SO_SABLONAMI, s2]))[1]).toEqual(['izby', 'Do miestnosti Spálňa 2 sa nepridá – nie je označená ako spálňa', null])
  })

  it('miestnosť, do ktorej štart niečo dal, nevypadla (01 Kompletná dá Pracovni maľbu aj podlahu); viac miestností jednou vetou', () => {
    // nevypadla celá – iba počet dverí z návrhu podľa značky ju neráta (kolo k22 B1)
    expect(vety(zaklad(definicia01(), prazdnyKonfig(), [...SO_SABLONAMI, pracovna()]))[0]).toEqual(['kompletna', 'Pracovňa nemá druh miestnosti – v počte Interiérové dvere (6) sa neráta', null])
    const dve = [...SO_SABLONAMI, pracovna(), pracovna('m9', 'Šatník', 9)]
    expect(vety(zaklad(d17, prazdnyKonfig17(), dve))[1]).toEqual(['izby', 'Pracovňa a Šatník nemajú druh miestnosti – štart ich vynecháva, pridajte ich ťuknutím', null])
  })

  it('iba ručné miestnosti: stíšená karta povie vetu definície a za ňou, čo s ručnou miestnosťou', () => {
    expect(vety(zaklad(d17, prazdnyKonfig17(), [pracovna('m1', 'Pracovňa', 1)]))[1]).toEqual(['izby', null, 'Zákazka nemá izby. Pracovňa nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím.'])
    // bez vety definície (a bez iného dôvodu) iba veta o druhu
    const n = vetyNepridania({ nic: true, casti: [{ druh: 'bezDruhu', miestnosti: [{ kod: 'm1', nazov: 'Pracovňa' }] }] }, {})
    expect(n).toEqual({ nepridane: null, nedostupny: 'Pracovňa nemá druh miestnosti – štart ju vynecháva, pridajte ju ťuknutím.' })
  })

  it('výber podľa druhu v predvolených miestnostiach dlaždice a v návrhu kusov – všeobecne, nie iba 17', () => {
    // 01 „Kúpeľňa“: dlažba do mokrých (výber štartu), obklad do kúpeľne – Pracovňa nič nedostala, ale kúpeľňou nebude
    // (kúpeľňa má vlastnú šablónu – kolo k22 B1): veta nie je
    const v01 = vety(zaklad(definicia01(), prazdnyKonfig(), [...SO_SABLONAMI, pracovna()]))
    expect(v01.find(([id]) => id === 'kupelna')).toEqual(['kupelna', null, null])
    // 11 „Iba interiérové dvere“: návrh kusov do miestností s dverami so značkou izba – Pracovňa (s dverami) vypadne
    const d11 = definicia11()
    const s = d11.rychleStarty.find((x) => x.id === 'interierove')!
    const p = nepridaneZoStartu({ definicia: d11, konfig: prazdnyKonfig11(), miestnosti: [...SO_SABLONAMI, pracovna()], vypocet: V, sablony: SABLONY }, s)
    expect(p.casti).toEqual([{ druh: 'bezDruhu', miestnosti: [{ kod: 'm8', nazov: 'Pracovňa' }] }])
    expect(vetaBezDruhu([{ nazov: 'A' }, { nazov: 'B' }, { nazov: 'C' }, { nazov: 'D' }, { nazov: 'E' }])).toBe('A, B, C a ďalšie 2 nemajú druh miestnosti – štart ich vynecháva, pridajte ich ťuknutím')
  })
})

describe('B12 – cena MJ súčasti ako Rozpočet naživo (2 – 4 miesta)', () => {
  it('cenaMjNaObrazovke: celé centy na 2 miesta, inak 4; 145,00004 € ako 145,00 €', () => {
    expect([cenaMjNaObrazovke('1.8716'), cenaMjNaObrazovke('12'), cenaMjNaObrazovke('145.00004'), cenaMjNaObrazovke('7.79164')].map(t)).toEqual(['1,8716 €', '12,00 €', '145,00 €', '7,7916 €'])
  })

  it('súčasti výskytov Kompletnej rekonštrukcie pri prirážke 23,57 %: množstvo × cena MJ na obrazovke = suma (B12)', () => {
    const d = definicia01()
    const konfig = konfigZRychlehoStartu(d, d.rychleStarty[0]!, prazdnyKonfig(), SO_SABLONAMI, V, idVyskytov())
    const z = zaklad(d, konfig, SO_SABLONAMI, { prirazka: '0.2357', cenyDefinicie: snimka01() })
    const g = generujModul(vstup01(konfig, SO_SABLONAMI))
    const cislo = (x: string) => new Decimal(t(x)!.replace(/[^\d,]/g, '').replace(',', '.'))
    let styri = 0
    for (const v of Object.values(g.vyskyty)) {
      for (const x of sucastiPohladu(z, v.sucasti)) {
        if (x.cena === null || !x.zapnuta || x.suma === '') continue
        if (/,\d{4} €$/.test(t(x.cena)!)) styri++
        // cena MJ je na 4 miesta zaokrúhlená (ako PDF a Rozpočet naživo) – súčin sedí až na zaokrúhlenie 4. miesta
        // (množstvo × 0,00005 € + pol centu); pri 2 miestach bolo 70,64 × 1,87 o 0,11 € vedľa
        const rozdiel = new Decimal(x.mnozstvo).times(cislo(x.cena)).minus(cislo(x.suma)).abs()
        expect(rozdiel.lte(new Decimal(x.mnozstvo).times('0.00005').plus('0.005')), `${x.nazov}: ${t(x.mnozstvoText)} × ${t(x.cena)} = ${t(x.suma)}`).toBe(true)
      }
    }
    // pri takej prirážke má aspoň jedna súčasť cenu na 4 miesta (ako penetrácia 1,8716 € v náleze)
    expect(styri).toBeGreaterThan(0)
  })
})

describe('C3 – presun medzi kartami šípkou', () => {
  it('„Obklad 60 × 120 → Mozaika 30 × 30“ (šípka nezačne riadok)', () => {
    expect(vetaPresunu('Obklad 60 × 120', 'Mozaika 30 × 30')).toBe('Obklad 60 × 120 → Mozaika 30 × 30')
  })
})

describe('C14 – pás prepojenia veci: jediná miestnosť bez čísla pri mene', () => {
  const d10 = definicia10()
  const krok = d10.kroky.find((k) => k.dlazdice.some((x) => x.prepojenie?.modul === 'elektroinstalacia'))!
  const pas = (miestnosti: Miestnost[], konfig = prazdnyKonfig10()) => t(pasPrepojenia({ definicia: d10, konfig, miestnosti, vypocet: V, ine: ine04(miestnosti) }, krok)?.veta ?? null)

  it('iba Chodba (3 svetlá): „v miestnosti Chodba (3 svetlá)“, nie „Chodba 3“', () => {
    const chodba = miestnostiSablony04().filter((m) => m.nazov === 'Chodba')
    expect(pas(chodba)).toBe('V Elektroinštalácii sú vývody pre svetlá v miestnosti Chodba (3 svetlá).')
  })

  it('viac miestností: počet pri mene „2×“, jeden kus bez čísla, súčet v zátvorke', () => {
    const m = miestnostiSablony04().filter((x) => ['Obývačka', 'WC', 'Chodba'].includes(x.nazov))
    expect(pas(m)).toBe('V Elektroinštalácii sú vývody pre svetlá v miestnostiach Obývačka 2×, WC a Chodba 3× (6 svetiel).')
  })
})

