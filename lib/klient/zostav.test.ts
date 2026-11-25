import { describe, expect, it } from 'vitest'
import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import type { PonukaPreKlienta } from './typy'
import { cisloPonukyZakazky, dnesVBratislave, pridajDni, textTerminu, zostavHlavicku, zostavModulPreKlienta, zostavPonuku } from './zostav'
import { textDph, textMnozstva, textPercent } from './zobrazenie'

const HLAVICKA = zostavHlavicku({ firma: {}, zakazka: 'VZOR – s klimatizáciami', verzia: 1, datum: '2026-11-12' })
const VZOR = vzorovaZakazka()
const sucet = (xs: readonly string[]) => xs.reduce((s, x) => s.plus(d(x)), d('0')).toFixed(2)

function sDokladom(p: PonukaPreKlienta) {
  for (const m of p.moduly) {
    for (const s of m.sekcie) expect(sucet(s.polozky.flatMap((r) => (r.spolu ? [r.spolu] : []))), `${m.kod}/${s.nazov}`).toBe(s.spolu)
    expect(sucet(m.sekcie.map((s) => s.spolu)), m.kod).toBe(m.sumy.zaklad)
    expect(d(m.sumy.zaklad).plus(d(m.sumy.dph)).toFixed(2), m.kod).toBe(m.sumy.sDph)
    if (m.splatky.length > 0) expect(sucet(m.splatky.map((s) => s.suma)), m.kod).toBe(m.sumy.sDph)
  }
}

describe('hlavička ponuky', () => {
  it('zástupné texty, kým údaj chýba (Handoff §6)', () => {
    expect(HLAVICKA).toEqual({
      firma: { nazov: '[NÁZOV FIRMY]', adresa: '[ADRESA FIRMY]', ico: '[IČO]', dic: '[DIČ]', icDph: '[IČ DPH]', logo: null },
      klient: '[KLIENT]',
      adresa: '[ADRESA]',
      // IČO / DIČ / IČ DPH klienta nemajú zástupný text (fyzická osoba ich nemá) – prázdne sa nevypíšu
      odberatel: { ico: '', dic: '', icDph: '' },
      cisloPonuky: '[ČÍSLO PONUKY]',
      datum: '2026-11-12',
      platnostDo: '2026-12-12',
      platnostDni: 30,
      zakazka: 'VZOR – s klimatizáciami',
      verzia: 1,
    })
  })

  it('platnosť z Nastavení (dni) a číslo ponuky = číslo zákazky / verzia', () => {
    const h = zostavHlavicku({ firma: {}, zakazka: 'Byt', verzia: 2, datum: '2026-12-20', platnostDni: 14, cisloPonuky: cisloPonukyZakazky('2026-014', 2) })
    expect([h.platnostDni, h.platnostDo, h.cisloPonuky]).toEqual([14, '2027-01-03', '2026-014/2'])
  })

  it('vyplnené údaje firmy, klienta a logo; prázdny text = zástupný', () => {
    const h = zostavHlavicku({
      firma: { nazov: 'Firma s. r. o.', adresa: 'Hlavná 1, Bratislava', ico: '12345678', dic: ' ', icDph: null, logo: { typ: 'image/png', base64: 'AAAA' } },
      zakazka: 'Byt',
      verzia: 3,
      klient: 'Ján Novák',
      adresa: 'Dlhá 2',
      odberatel: { ico: ' 87654321 ', dic: null, icDph: 'SK2020000006' },
      cisloPonuky: 'CP-2026-001',
      datum: '2026-12-20',
    })
    expect(h.odberatel).toEqual({ ico: '87654321', dic: '', icDph: 'SK2020000006' })
    expect(h.firma).toEqual({ nazov: 'Firma s. r. o.', adresa: 'Hlavná 1, Bratislava', ico: '12345678', dic: '[DIČ]', icDph: '[IČ DPH]', logo: { typ: 'image/png', base64: 'AAAA' } })
    expect([h.klient, h.adresa, h.cisloPonuky, h.platnostDo]).toEqual(['Ján Novák', 'Dlhá 2', 'CP-2026-001', '2027-01-19'])
    expect(zostavHlavicku({ firma: { logo: { typ: 'image/png', base64: '' } }, zakazka: 'x', verzia: 1, datum: '2026-01-01' }).firma.logo).toBeNull()
  })

  it('neplatiteľ DPH (kolo k10) bez IČ DPH nedostane zástupný text – riadok IČ DPH sa vynechá; vyplnené ostane', () => {
    expect(zostavHlavicku({ firma: { icDph: ' ' }, zakazka: 'x', verzia: 1, datum: '2026-01-01', platitelDph: false }).firma.icDph).toBe('')
    expect(zostavHlavicku({ firma: { icDph: 'SK1' }, zakazka: 'x', verzia: 1, datum: '2026-01-01', platitelDph: false }).firma.icDph).toBe('SK1')
    expect(zostavHlavicku({ firma: {}, zakazka: 'x', verzia: 1, datum: '2026-01-01', platitelDph: true }).firma.icDph).toBe('[IČ DPH]')
  })

  it('ponuka firmy, ktorá nie je platiteľ DPH: sadzba 0, bez prenesenia, Spolu = základ (aj modul a splátky)', () => {
    const r: Rozpocet = { ...VZOR, prenesenieDanovejPovinnosti: true }
    const p = zostavPonuku({ rozpocet: r, hlavicka: HLAVICKA, platitelDph: false }) as PonukaPreKlienta
    expect([p.platitelDph, p.prenesenieDanovejPovinnosti]).toEqual([false, false])
    expect(p.zhrnutie?.sumy).toEqual({ zaklad: '66131.21', sadzbaDph: '0', dph: '0.00', sDph: '66131.21' })
    sDokladom(p)
    for (const m of p.moduly) expect(m.sumy.sDph).toBe(m.sumy.zaklad)
    const modul = zostavModulPreKlienta({ rozpocet: r, hlavicka: HLAVICKA, vysledok: vypocitajZakazku(r, { platitelDph: false }) }, 'stavba-praca')
    expect([modul?.platitelDph, modul?.prenesenieDanovejPovinnosti]).toEqual([false, false])
    // platiteľ: všetko ako doteraz
    const platitel = zostavPonuku({ rozpocet: r, hlavicka: HLAVICKA }) as PonukaPreKlienta
    expect([platitel.platitelDph, platitel.prenesenieDanovejPovinnosti, platitel.zhrnutie?.sumy.sadzbaDph]).toEqual([true, true, '0'])
  })

  it('dátumy: platnosť cez koniec mesiaca a roka, dnešok v Bratislave', () => {
    expect(pridajDni('2026-01-31', 30)).toBe('2026-03-02')
    expect(pridajDni('2026-12-15', 30)).toBe('2027-01-14')
    // 23:30 UTC 31. 12. je v Bratislave už 1. 1.
    expect(dnesVBratislave(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
    expect(dnesVBratislave(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01')
  })
})

describe('ponuka vzorovej zákazky', () => {
  const ponuka = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA }) as PonukaPreKlienta

  it('zlaté súčty zákazky a réžia zvlášť; doklad dorovná zaokrúhlenie modulov', () => {
    const z = ponuka.zhrnutie
    expect(z?.sumy).toEqual({ zaklad: '66131.21', sadzbaDph: '0.23', dph: '15210.18', sDph: '81341.39' })
    expect(z?.moduly.map((m) => m.cislo)).toEqual([...Array(17).keys()].map((i) => i + 1))
    expect(z?.rezia).toEqual([{ cislo: 18, kod: 'rezijne-naklady', nazov: 'Režijné náklady', skupina: 'rezia', suma: '1820.00' }])
    expect(z?.spoluBezRezie).toBe('64311.21')
    // súčet zaokrúhlených modulov je 64 311,20 € (ANALYZA §3: zákazka = zaokrúhlený súčet nezaokrúhlených modulov)
    expect(sucet(z?.moduly.map((m) => m.suma) ?? [])).toBe('64311.20')
    expect(z?.zaokruhlenieModulov).toBe('0.01')
    expect(z?.zaokruhlenieCelku).toBeNull()
    expect(sucet([...(z?.moduly.map((m) => m.suma) ?? []), z?.zaokruhlenieModulov ?? '0', ...(z?.rezia.map((m) => m.suma) ?? [])])).toBe('66131.21')
  })

  it('Stavba: 8 893,58 € + DPH 2 045,53 € = 10 939,11 € (R4), splátky 5 469,55 € + 5 469,56 € (R3)', () => {
    const s = ponuka.moduly[0]
    expect(s?.kod).toBe('stavba-praca')
    expect(s?.sumy).toEqual({ zaklad: '8893.58', sadzbaDph: '0.23', dph: '2045.53', sDph: '10939.11' })
    expect(s?.splatky).toEqual([
      { podiel: '0.5', udalost: 'po podpise ZoD', suma: '5469.55' },
      { podiel: '0.5', udalost: 'po ukončení prác a podpise preberacieho protokolu', suma: '5469.56' },
    ])
    expect(s?.sekcie.map((x) => [x.nazov, x.spolu])).toEqual([
      ['Práce búracie', '818.64'],
      ['Práce murárske', '3991.79'],
      ['Montáž dverí', '384.00'],
      ['Montáž podláh', '612.44'],
      ['Práce obkladačské', '1482.24'],
      ['Práce maliarske', '620.47'],
      ['Ostatné práce', '540.00'],
      ['Montáž doplnkov', '72.00'],
      ['Iné náklady', '372.00'],
    ])
    expect(s?.poznamky).toEqual(['V cene nie je zahrnutý prípadný náter zárubne vchodových dverí.', 'Nivelácia do hrúbky 3 mm.'])
    expect(s?.termin).toBe('Termín bude určený vzájomnou dohodou.')
    expect(s?.sekcie.flatMap((x) => x.polozky).map((r) => r.cislo)).toEqual([...Array(51).keys()].map((i) => i + 1))
  })

  it('riadky: predajná cena na zobrazenú presnosť, množstvo z väzby, výkres; bez ceny ako „—“, nie 0 €', () => {
    const riadky = ponuka.moduly[0]?.sekcie.flatMap((s) => s.polozky) ?? []
    const r = (predmet: string) => riadky.find((x) => x.predmet.startsWith(predmet))
    expect(r('Nivelizácia')).toEqual({ cislo: 18, predmet: 'Nivelizácia do hr. 3 mm', mnozstvo: '36.64', mj: 'm2', cenaMj: '7.7916', spolu: '285.48', vykres: '08_01', poznamka: '', udaje: [] })
    expect(r('Montáž sádrokartónových stien')?.cenaMj).toBe('27.576')
    expect(r('Montáž rozvodov')).toMatchObject({ mnozstvo: '2', cenaMj: null, spolu: null })
    expect(textMnozstva({ mnozstvo: '72.8', mj: 'm2' })).toBe('72,80 m²')
  })

  it('ďalšie údaje položky (R54): vyplnené polia v poradí hárku, popis celý a viacriadkový, bez interných kľúčov', () => {
    const riadky = (kod: string) => ponuka.moduly.find((m) => m.kod === kod)?.sekcie.flatMap((s) => s.polozky) ?? []
    expect(riadky('baterie-sanita-obklad-dlazba-radiatory').find((r) => r.predmet === 'Dlažba')?.udaje).toEqual([
      { pole: 'miestnost', popis: 'Miestnosť', hodnota: '1.02' },
      { pole: 'vyrobca', popis: 'Výrobca', hodnota: 'RAKO' },
      { pole: 'popis', popis: 'Materiál / popis', hodnota: 'svetlo béžová' },
      { pole: 'rozmer', popis: 'Rozmer (mm)', hodnota: '600 x 600' },
      { pole: 'kodProduktu', popis: 'Kód produktu', hodnota: 'DAK63793' },
    ])
    // Okná: „Popis“ (nie materiál) s 12 riadkami, celý; „cislo“ a „blok“ z hárku sa nezobrazia
    const okno = riadky('okna')[0]
    const vzorOkna = VZOR.moduly.find((m) => m.kod === 'okna')?.polozky[0]
    expect(vzorOkna?.udaje).toMatchObject({ cislo: '1', blok: 'Plastové okno 3-dielne DESIGN' })
    expect(okno?.udaje.map((u) => [u.pole, u.popis])).toEqual([
      ['vyrobca', 'Výrobca'],
      ['popis', 'Popis'],
    ])
    expect(okno?.udaje[1]?.hodnota).toBe(vzorOkna?.udaje.popis?.trim())
    expect(okno?.udaje[1]?.hodnota.split('\n')).toHaveLength(12)
    // Svietidlá: výrazy nákupu a predaja z Excelu („=21.2664+3.2664“, import ich ukladá do `udaje`) sú interné
    const sVyrazom: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((m) =>
        m.kod !== 'svietidla' ? m : { ...m, polozky: m.polozky.map((p) => ({ ...p, udaje: { ...p.udaje, nakupVyraz: '=21.2664+3.2664', predajVyraz: '=26.583+4.083' } })) },
      ),
    }
    const svietidla = zostavPonuku({ rozpocet: sVyrazom, hlavicka: HLAVICKA }, { modul: 'svietidla' })
    const svietidlo = svietidla?.moduly[0]?.sekcie.flatMap((s) => s.polozky).find((r) => r.predmet.startsWith('Nástenné kúpeľňové'))
    expect(svietidlo?.udaje.map((u) => u.pole)).toEqual(['vyrobca', 'popis', 'kodProduktu'])
    expect(JSON.stringify(svietidla)).not.toMatch(/21\.2664|26\.583|Vyraz/)
    // Réžia: profesia; Stavba, materiál a Klimatizácie údaje nemajú
    expect(riadky('rezijne-naklady').find((r) => r.udaje.length > 0)?.udaje.map((u) => u.popis)).toEqual(['Profesia'])
    for (const kod of ['stavba-praca', 'stavba-material', 'klimatizacie']) expect(riadky(kod).every((r) => r.udaje.length === 0), kod).toBe(true)
  })

  it('každý doklad sedí: riadky → sekcia → modul (súčet z enginu), základ + DPH = s DPH, splátky = s DPH', () => {
    sDokladom(ponuka)
  })

  it('Batérie: 6 položiek mimo súčtu sa klientovi nezobrazí, sekcia bez viditeľných položiek sa vynechá', () => {
    const b = ponuka.moduly.find((m) => m.kod === 'baterie-sanita-obklad-dlazba-radiatory')
    expect(b?.sumy.zaklad).toBe('4780.38')
    expect(b?.sekcie.map((s) => s.nazov)).not.toContain('Vaňa / Batéria')
    expect(b?.sekcie.flatMap((s) => s.polozky)).toHaveLength(37 - 6)
    expect(b?.sekcie.flatMap((s) => s.polozky).some((r) => r.predmet.startsWith('Sprchová hlavica'))).toBe(false)
  })

  it('Klimatizácie: položky bez množstva majú cenu MJ, ale sumu „—“; modul 0,00 €', () => {
    const k = ponuka.moduly.find((m) => m.kod === 'klimatizacie')
    const riadky = k?.sekcie.flatMap((s) => s.polozky) ?? []
    expect(riadky).toHaveLength(36)
    expect(riadky.every((r) => r.mnozstvo === null && r.spolu === null)).toBe(true)
    expect(riadky.filter((r) => r.cenaMj !== null).length).toBe(30)
    expect(k?.sumy.zaklad).toBe('0.00')
  })

  it('vypnutý modul a modul bez položiek v ponuke nie sú; súčty sa nezmenia', () => {
    const r: Rozpocet = {
      ...VZOR,
      moduly: VZOR.moduly.map((m) => (m.kod === 'okna' ? { ...m, zapnuty: false } : m.kod === 'kamenarstvo' ? { ...m, polozky: [] } : m)),
    }
    const p = zostavPonuku({ rozpocet: r, hlavicka: HLAVICKA }) as PonukaPreKlienta
    expect(p.moduly.map((m) => m.kod)).not.toContain('okna')
    expect(p.moduly.map((m) => m.kod)).not.toContain('kamenarstvo')
    const v = vypocitajZakazku(r)
    expect(p.zhrnutie?.sumy.zaklad).toBe(v.dph.zaklad)
    expect(sucet([...(p.zhrnutie?.moduly.map((m) => m.suma) ?? []), p.zhrnutie?.zaokruhlenieModulov ?? '0'])).toBe(p.zhrnutie?.spoluBezRezie)
    sDokladom(p)
  })

  it('jeden modul: bez zhrnutia; neznámy modul → null', () => {
    const p = zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA }, { modul: 'okna' })
    expect(p?.zhrnutie).toBeNull()
    expect(p?.moduly.map((m) => m.kod)).toEqual(['okna'])
    expect(zostavPonuku({ rozpocet: VZOR, hlavicka: HLAVICKA }, { modul: 'neexistuje' })).toBeNull()
  })

  it('prenesenie daňovej povinnosti: DPH 0 %, s DPH = základ', () => {
    const p = zostavPonuku({ rozpocet: { ...VZOR, prenesenieDanovejPovinnosti: true }, hlavicka: HLAVICKA }) as PonukaPreKlienta
    expect(p.prenesenieDanovejPovinnosti).toBe(true)
    expect(p.zhrnutie?.sumy).toEqual({ zaklad: '66131.21', sadzbaDph: '0', dph: '0.00', sDph: '66131.21' })
    expect(p.moduly[0]?.sumy).toEqual({ zaklad: '8893.58', sadzbaDph: '0', dph: '0.00', sDph: '8893.58' })
    expect(textDph(p.moduly[0]?.sumy.sadzbaDph ?? '')).toBe('DPH 0 %')
  })
})

describe('náhľad modulu pre klienta', () => {
  it('Stavba: interné upozornenie „4 položky bez ceny“ (Main:634), hlavička a prenesenie', () => {
    const m = zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA }, 'stavba-praca')
    expect(m?.upozornenia).toEqual(['4 položky bez ceny'])
    expect(m?.hlavicka).toBe(HLAVICKA)
    expect(m?.prenesenieDanovejPovinnosti).toBe(false)
    expect(m?.sumy.zaklad).toBe('8893.58')
  })

  it('upozornenia: bez množstva, mimo súčtu, súčet splátok; vypnutý modul sa dá pozrieť', () => {
    expect(zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA }, 'klimatizacie')?.upozornenia).toEqual([
      '6 položiek bez ceny',
      '36 položiek bez množstva',
    ])
    expect(zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA }, 'baterie-sanita-obklad-dlazba-radiatory')?.upozornenia).toEqual([
      '2 položky bez ceny',
      '6 položiek mimo súčtu – klient ich neuvidí',
    ])
    const zmeneny = (zmena: Partial<Modul>): Rozpocet => ({
      ...VZOR,
      moduly: VZOR.moduly.map((m) => (m.kod === 'okna' ? { ...m, ...zmena } : m)),
    })
    expect(
      zostavModulPreKlienta({ rozpocet: zmeneny({ platby: [{ podiel: '0.4', udalost: 'záloha' }, { podiel: '0.5', udalost: 'po montáži' }] }), hlavicka: HLAVICKA }, 'okna')
        ?.upozornenia,
    ).toEqual(['Súčet splátok je 90 %, musí byť 100 %'])
    expect(zostavModulPreKlienta({ rozpocet: zmeneny({ zapnuty: false }), hlavicka: HLAVICKA }, 'okna')?.sumy.zaklad).toBe('2078.69')
    expect(zostavModulPreKlienta({ rozpocet: VZOR, hlavicka: HLAVICKA }, 'neexistuje')).toBeNull()
  })
})

describe('texty', () => {
  it('termín: voľný text má prednosť (E4), dohoda, dátumy so zástupnými textami', () => {
    expect(textTerminu({ rezim: 'dohoda', od: null, do: null, text: ' cca. 5 týždňov ' })).toBe('cca. 5 týždňov')
    expect(textTerminu({ rezim: 'dohoda', od: null, do: null, text: '' })).toBe('Termín bude určený vzájomnou dohodou.')
    expect(textTerminu({ rezim: 'datumy', od: '2027-03-01', do: '2027-04-30', text: '' })).toBe('1. 3. 2027 – 30. 4. 2027')
    expect(textTerminu({ rezim: 'datumy', od: null, do: '', text: '' })).toBe('[ZAČIATOK] – [UKONČENIE]')
  })

  it('percentá splátok a DPH bez float', () => {
    expect(textPercent('0.5')).toBe('50 %')
    expect(textPercent('0.045')).toBe('4,5 %')
    expect(textPercent('0.333333')).toBe('33,33 %')
    expect(textDph('0.23')).toBe('DPH 23 %')
  })
})
