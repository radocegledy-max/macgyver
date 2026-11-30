/**
 * Kolo k23, balík B3 (docs/KOLO-K23.md §4) – texty Ponuky a porovnania:
 * - a-A1 – Kontrola pri pevnej predajnej cene bez nákupu: „chýba nákup – bez neho sa riadok neráta“ (výpočet sa nemení);
 * - a-B9 – tichý bod „Klient má platné IČ DPH – … prenesenie daňovej povinnosti · Zapnúť“;
 * - b-B2 / b-C1 – bod „N položiek má v cenníku inú cenu (±X €) · Načítať všetky“ a oznam po načítaní;
 * - b-C2 – porovnanie verzií: režim ceny je interný údaj, „1 zmenená, 2 zmenené, 6 zmenených“.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { porovnajRozpocty } from '@/lib/data/porovnanie'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { NB } from '@/lib/kalkulacia/format'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { citajSubor } from '@/lib/testy/data'
import { chybaNakup, NALEZ_ZAPNUT_PRENESENIE, nalezCien, nalezyHlavicky, obsahPonuky, oznamNacitaniaCien, vetaChybaNakup, zmenaPrenesenia } from './ponuka'
import { bezInternych, jeSlovenskeIcDph, pohladPorovnania } from './zakazky'

const t = (x: string) => x.replaceAll(NB, ' ').replaceAll(' ', ' ')

let vzor: Rozpocet
beforeAll(async () => {
  vzor = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

function po(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

describe('a-A1 – pevná predajná cena bez nákupu', () => {
  it('Kontrola povie „chýba nákup – bez neho sa riadok neráta“, nie „bez ceny“; súčet sa nemení', () => {
    const okna = vzor.moduly.find((m) => m.kod === 'okna')!
    const p = okna.polozky.find((x) => x.nakupMj !== null && x.mnozstvo !== null)!
    const r = po(vzor, [{ typ: 'polozka.uprav', modul: 'okna', id: p.id, zmeny: { rezim: 'fixed', pevnaCena: '15', nakupMj: null } }])
    const v = vypocitajZakazku(r)
    // výpočet: riadok bez nákupu je bez ceny a mimo súčtu (pravidlo enginu ostáva – R5)
    expect(v.moduly.okna!.polozky[p.id]).toMatchObject({ bezCeny: true, predajMj: '15', nakupMj: null, vSucte: false })
    expect(chybaNakup(v.moduly.okna!.polozky[p.id])).toBe(true)
    const brzda = obsahPonuky(r, v).brzdy.find((b) => b.kod === 'okna')
    expect(brzda && t(brzda.text)).toBe('1 položke chýba nákup – bez neho sa riadok neráta')
    expect(brzda).toMatchObject({ polozkaId: p.id, bezCeny: true, ciel: 'upozornenie' })
  })

  it('spolu s položkami naozaj bez ceny: „4 položky bez ceny · 1 položke chýba nákup …“; dve bez nákupu – množné číslo', () => {
    const stavba = vzor.moduly.find((m) => m.kod === 'stavba-praca')!
    const [a, b] = stavba.polozky.filter((x) => x.nakupMj !== null && x.mnozstvo !== null)
    const jedna = po(vzor, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: a!.id, zmeny: { rezim: 'fixed', pevnaCena: '15', nakupMj: null } }])
    expect(t(obsahPonuky(jedna, vypocitajZakazku(jedna)).brzdy.find((x) => x.kod === 'stavba-praca')!.text)).toBe('4 položky bez ceny · 1 položke chýba nákup – bez neho sa riadok neráta')
    const dve = po(jedna, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: b!.id, zmeny: { rezim: 'fixed', pevnaCena: '20', nakupMj: null } }])
    expect(t(obsahPonuky(dve, vypocitajZakazku(dve)).brzdy.find((x) => x.kod === 'stavba-praca')!.text)).toContain('2 položkám chýba nákup – bez neho sa riadky nerátajú')
    expect(vetaChybaNakup(3)).toBe('3 položkám chýba nákup – bez neho sa riadky nerátajú')
    // riadok bez ceny vôbec (ani predaj) nie je „chýba nákup“
    expect(chybaNakup({ bezCeny: true, predajMj: null, nakupMj: null })).toBe(false)
    expect(chybaNakup(undefined)).toBe(false)
  })
})

describe('a-B9 – tichý bod o prenesení daňovej povinnosti', () => {
  const bez = { klient: false, adresa: false, firma: [] as string[] }
  const bod = { kluc: 'prenesenie', ...NALEZ_ZAPNUT_PRENESENIE, tichy: true }

  it('platné slovenské IČ DPH, bez prenesenia, firma platiteľ: tichý bod „Zapnúť“', () => {
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'platne', icDphKlientaSk: true })).toEqual([bod])
    expect(NALEZ_ZAPNUT_PRENESENIE.text).toBe('Klient má platné IČ DPH – pri stavebných prácach sa zvyčajne uplatní prenesenie daňovej povinnosti.')
  })

  it('neplatné, neoverené, súkromná osoba (bez IČ DPH), zahraničné IČ DPH, už zapnuté, neplatiteľ: bod nie je', () => {
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'neplatne', icDphKlientaSk: true })).toEqual([])
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'neoverene', icDphKlientaSk: true })).toEqual([])
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'chyba', icDphKlientaSk: false })).toEqual([])
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'platne', icDphKlientaSk: false })).toEqual([])
    // už zapnuté – platné IČ DPH, nič nechýba
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'platne', icDphKlientaSk: true }, true)).toEqual([])
    // firma nie je platiteľ DPH
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'platne', icDphKlientaSk: true }, false, false)).toEqual([])
  })

  it('slovenské IČ DPH: „SK…“ aj s medzerami a malými písmenami; iná krajina a prázdne nie', () => {
    expect([jeSlovenskeIcDph('SK2020000001'), jeSlovenskeIcDph(' sk 2020 000 001 '), jeSlovenskeIcDph('CZ12345678'), jeSlovenskeIcDph(''), jeSlovenskeIcDph(null)]).toEqual([true, true, false, false, false])
  })

  it('„Zapnúť“ = existujúce prepnutie prenesenia (jedna operácia, Vrátiť ju vráti); texty PDF sa nemenia', () => {
    const ops = zmenaPrenesenia(vzor, true)
    expect(ops).toEqual([{ typ: 'rozpocet.uprav', zmeny: { prenesenieDanovejPovinnosti: true } }])
    const v = aplikujDavku(vzor, ops)
    expect(v.ok && v.rozpocet.prenesenieDanovejPovinnosti).toBe(true)
    expect(v.ok && aplikujDavku(v.rozpocet, v.inverzne).ok && vzor.prenesenieDanovejPovinnosti).toBe(false)
  })
})

describe('b-B2 / b-C1 – ceny v zákazke', () => {
  const zmena = (nazov: string, stara: string, nova: string, katalog = nazov) => ({ kod: 'okna', katalog, nazov, stara, nova })

  it('bod Kontroly: počet riadkov a rozdiel predaja; príklad potvrdený cenníkom; nič – null', () => {
    expect(nalezCien(null)).toBeNull()
    expect(nalezCien({ operacie: [], pocet: 0, rozdiel: '0', priklady: 0 })).toBeNull()
    const op: Operacia[] = [{ typ: 'rozpocet.uprav', zmeny: {} }]
    expect(nalezCien({ operacie: op, pocet: 2, rozdiel: '125.67', priklady: 0 })).toEqual({ kluc: 'ceny', text: `2${NB}položky majú v cenníku inú cenu (+125,67${NB}€).`, cin: 'Načítať všetky' })
    expect(t(nalezCien({ operacie: op, pocet: 1, rozdiel: '-3.5', priklady: 0 })!.text)).toMatch(/^1 položka má v cenníku inú cenu \(.3,50 €\)\.$/)
    expect(t(nalezCien({ operacie: op, pocet: 0, rozdiel: '0', priklady: 2 })!.text)).toBe('2 položky majú v cenníku už skutočnú cenu namiesto „príklad“.')
    expect(nalezCien({ operacie: op, pocet: 0, rozdiel: '0', priklady: 0 })).toBeNull()
  })

  it('oznam menuje zmeny (najviac 3, „a 1 ďalšia“), bez zmeny „Ceny sú aktuálne – nič sa nezmenilo.“', () => {
    const op: Operacia[] = [{ typ: 'rozpocet.uprav', zmeny: {} }]
    expect(oznamNacitaniaCien({ operacie: [], zmeny: [], rozdiel: '0', priklady: 0 })).toBe('Ceny sú aktuálne – nič sa nezmenilo.')
    expect(t(oznamNacitaniaCien({ operacie: op, zmeny: [zmena('Plastové okno 2-krídlové', '592.8', '638.4'), zmena('Montáž okna', '138.51', '150')], rozdiel: '125.67', priklady: 0 }))).toBe(
      'Nové ceny: Plastové okno 2-krídlové 592,80 → 638,40 €, Montáž okna 138,51 → 150,00 € (+125,67 €).',
    )
    const styri = [zmena('A', '1', '2'), zmena('B', '1', '2'), zmena('C', '1', '2'), zmena('D', '1.2345', '2'), zmena('A', '1', '2')]
    expect(t(oznamNacitaniaCien({ operacie: op, zmeny: styri, rozdiel: '4', priklady: 0 }))).toBe('Nové ceny: A 1,00 → 2,00 €, B 1,00 → 2,00 €, C 1,00 → 2,00 € a 1 ďalšia (+4,00 €).')
    expect(oznamNacitaniaCien({ operacie: op, zmeny: [], rozdiel: '0', priklady: 3 })).toBe('Ceny „príklad“ potvrdil cenník – suma sa nezmenila.')
    expect(oznamNacitaniaCien({ operacie: op, zmeny: [], rozdiel: '0', priklady: 0 })).toBe('Načítané z cenníka – ceny sa nezmenili.')
    expect(t(oznamNacitaniaCien({ operacie: op, zmeny: [zmena('', '1', '2', 'x')], rozdiel: '1', priklady: 0 }))).toBe('Nové ceny: Položka 1,00 → 2,00 € (+1,00 €).')
  })
})

describe('b-C2 – porovnanie verzií', () => {
  it('režim ceny je interný údaj (bez interných údajov sa neukáže); „1 zmenená, 2 zmenené, 6 zmenených“', () => {
    const stavba = vzor.moduly.find((m) => m.kod === 'stavba-praca')!
    const polozky = stavba.polozky.filter((x) => x.nakupMj !== null && x.rezim === 'inherit')
    const nova = po(vzor, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: polozky[0]!.id, zmeny: { rezim: 'own', vlastnaPrirazka: '0.3' } }])
    const p = pohladPorovnania(porovnajRozpocty(vzor, nova))
    expect(p.zmenene[0]?.zmeny.map((z) => [z.pole, z.interne])).toEqual([
      ['Režim ceny', true],
      ['Vlastná prirážka', true],
    ])
    expect(bezInternych(p).zmenene[0]?.zmeny).toEqual([])
    expect(t(p.moduly[0]!.polozky)).toBe('1 zmenená')
    const dve = po(nova, [{ typ: 'polozka.uprav', modul: 'stavba-praca', id: polozky[1]!.id, zmeny: { nakupMj: '1' } }])
    expect(t(pohladPorovnania(porovnajRozpocty(vzor, dve)).moduly[0]!.polozky)).toBe('2 zmenené')
    const sest = po(
      vzor,
      polozky.slice(0, 6).map((x) => ({ typ: 'polozka.uprav' as const, modul: 'stavba-praca', id: x.id, zmeny: { nakupMj: '1' } })),
    )
    expect(t(pohladPorovnania(porovnajRozpocty(vzor, sest)).moduly[0]!.polozky)).toBe('6 zmenených')
  })
})
