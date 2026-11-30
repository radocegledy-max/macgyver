/**
 * Kolo k23, balík B3 (docs/KOLO-K23.md §4): konfigurátory a ceny v zákazke.
 * - a-B1 – súčasť s nesplnenou podmienkou (tienidlá pri plafoniére) sa v „Z čoho sa to skladá“ neukáže;
 * - a-B2 – pás „<miestnosť> zatiaľ nie je v …“ iba pri miestnosti, ktorú by výskyt pri vzniku dostal;
 * - a-B10 – karty iného konfigurátora z plôch práce: previazanie na nový výskyt v tých istých miestnostiach, inak veta
 *   „… sú bez plôch“;
 * - a-C3 – „vlastná voľba“ pri karte vlastnej voľby;
 * - b-B2 / b-C1 – načítanie dnešných cien: čo sa zmení, jedna dávka s Vrátiť, štítok „v cenníku už …“.
 */
import { describe, expect, it } from 'vitest'

import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { generujModul, konfigZRychlehoStartu, najdiDlazdicu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { KonfigModulu, SnimkaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { vecK17 } from '@/lib/testy/jadro-k17'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_05_ID, definicia05, ine01, konfig05, podlaha05, prazdnyKonfig05, PRIRAZKA_05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import { DEFINICIA_09_ID, definicia09, karta09, konfig01Kupelna, konfig09, rozpocet09, snimka09 } from '@/lib/testy/sanita'
import { CENNIK_10, definicia10, PRIRAZKA_10, prazdnyKonfig10 } from '@/lib/testy/svietidla'
import { pridajVlastnuKartu, zacatOdznova } from './akcie'
import { maInuCenu, nacitanieCien } from './ceny'
import { bezPlochInde, dovetokPlochInde, maPlochyInde, noveVyskytyZdroja, operaciePreviazania, vetaBezPloch } from './plochy-inde'
import { kartyVolieb, noveMiestnosti, pasNovejMiestnosti, stitokZdroja, sucastiPohladu, vyberyVzniku, type ZakladPohladu } from './pohlad'
import { operacieKonfiguratora, type Definicie } from './zosuladenie'

const NB = /[\u00a0\u202f]/g
const t = (x: string) => x.replace(NB, ' ')
const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const M = miestnostiVzoru()
const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'

function po(r: Rozpocet, ops: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

// ---------------------------------------------------------------------------------------------------------------
// a-B1
// ---------------------------------------------------------------------------------------------------------------

describe('a-B1 – súčasti s nesplnenou podmienkou', () => {
  const d10 = definicia10()
  const kod = M[0]!.kod
  const konfig = prazdnyKonfig10({
    dlazdice: {
      svietidlo: {
        zapnuta: true,
        vyskyty: [vecK17('plafon', { [kod]: 5 }, 0, { parametre: { typ: 'plafon' } }), vecK17('tienidla', { [kod]: 2 }, 0, { parametre: { typ: 'tienidla' } })],
      },
    },
  })
  const gen = generujModul({ definicia: d10, konfig, miestnosti: M, vypocet: V, zdroje: {} })
  const z: ZakladPohladu = { definicia: d10, konfig, miestnosti: M, vypocet: V, prirazka: PRIRAZKA_10, cenyDefinicie: CENNIK_10.snimka() }

  it('plafoniéra: tienidlá a difuzéry sa v „Z čoho sa to skladá“ neukážu (nerátajú sa ani v riadkoch)', () => {
    expect(gen.vyskyty.plafon!.sucasti.map((s) => [s.nazov, s.uplatnena])).toEqual([
      ['Textilné tienidlá', false],
      ['Difuzéry', false],
    ])
    expect(sucastiPohladu(z, gen.vyskyty.plafon!.sucasti)).toEqual([])
    expect(gen.riadky.filter((r) => r.konfigKluc.startsWith('plafon:')).map((r) => r.konfigKluc)).toEqual(['plafon:hl'])
  })

  it('závesné s tienidlami: súčasti sa ukážu so zapnutým prepínačom a sumou (podmienka platí)', () => {
    const s = sucastiPohladu(z, gen.vyskyty.tienidla!.sucasti)
    expect(s.map((x) => [x.nazov, x.zapnuta, t(x.mnozstvoText)])).toEqual([
      ['Textilné tienidlá', true, '4 ks'],
      ['Difuzéry', true, '4 ks'],
    ])
    expect(s.every((x) => x.suma !== '')).toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// a-B2
// ---------------------------------------------------------------------------------------------------------------

describe('a-B2 – pás novej miestnosti iba pri miestnosti pridanej po výskyte', () => {
  const d = definicia01()
  const start = (id: string, miestnosti: readonly Miestnost[]) => konfigZRychlehoStartu(d, d.rychleStarty.find((s) => s.id === id)!, prazdnyKonfig(), miestnosti, V, idVyskytov('a'))
  const z = (konfig: KonfigModulu, miestnosti: readonly Miestnost[]) => ({ definicia: d, konfig, miestnosti })
  const kupelnaWcChodba = M.filter((m) => ['Kúpeľňa', 'WC', 'Chodba'].includes(m.nazov))

  it('Kúpeľňa, WC a Chodba od začiatku, štart „Kúpeľňa“: dlažba v mokrých miestnostiach – bez pásu', () => {
    const k = start('kupelna', kupelnaWcChodba)
    expect(k.dlazdice.dlazba!.vyskyty[0]!.miestnosti).toEqual(['m5', 'm6'])
    expect(noveMiestnosti(z(k, kupelnaWcChodba))).toBeNull()
    expect(pasNovejMiestnosti(z(k, kupelnaWcChodba))).toBeNull()
  })

  it('výber vzniku: predvolené miestnosti dlaždice aj výber štartu nad dnešnými miestnosťami', () => {
    const dlazba = d.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === 'dlazba')!
    const vybery = vyberyVzniku(d, dlazba, M).map((x) => [...x].sort())
    expect(vybery).toContainEqual(['m5', 'm6'])
    expect(vybery).toContainEqual(['m2', 'm5', 'm6'])
  })

  it('mokrá miestnosť pridaná po štarte „Kúpeľňa“: pás pre dlažbu (výber mokrých by ju dal)', () => {
    const kupelnaWc = M.filter((m) => ['Kúpeľňa', 'WC'].includes(m.nazov))
    const k = start('kupelna', kupelnaWc)
    const nova: Miestnost = { ...kupelnaWc[0]!, kod: 'm8', nazov: 'Kúpeľňa 2', poradie: 8 }
    const pas = pasNovejMiestnosti(z(k, [...kupelnaWc, nova]))
    expect(pas?.kody).toEqual(['m8'])
    expect(pas?.veta).toBe('Kúpeľňa 2 zatiaľ nie je v: Dlažba.')
  })

  it('k19 A5 ostáva: Chodba pridaná po štarte „Kompletná“ – pás pre práce s celým bytom', () => {
    const bezChodby = M.filter((m) => m.kod !== 'm7')
    const k = start('kompletna', bezChodby)
    const pas = pasNovejMiestnosti(z(k, M))
    expect(pas?.kody).toEqual(['m7'])
    expect(pas?.veta).toMatch(/^Chodba zatiaľ nie je v: .*Maľba/)
    // dlažba (mokré a kuchyňa – výber štartu) Chodbu nedostane
    expect(pas?.ciele.some((c) => c.dlazdica === 'dlazba')).toBe(false)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// a-B10
// ---------------------------------------------------------------------------------------------------------------

describe('a-B10 – „Začať odznova“ v 01 a karty 09 z plôch práce', () => {
  const defs: Definicie = { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_09_ID]: definicia09() }
  const zaklad = (): Rozpocet => {
    const r01 = rozpocet01(null)
    return { ...r01, moduly: [...r01.moduly, ...rozpocet09(null, M).moduly] }
  }
  const k01 = konfig01Kupelna(M)
  const r1 = po(zaklad(), operacieKonfiguratora(zaklad(), defs, { modul: 'stavba-praca', konfig: k01 }, idVyskytov('r'), { ceny: snimka01() }))
  const dlazba01 = k01.dlazdice.dlazba!.vyskyty[0]!.id
  const obklad01 = k01.dlazdice.obklad!.vyskyty[0]!.id
  const k09 = konfig09({ dlazba: [karta09('d1', 'dlazba60', [dlazba01])], obklad: [karta09('o1', 'obklad120', [obklad01])] })
  const r2 = po(r1, operacieKonfiguratora(r1, defs, { modul: KOD_09, konfig: k09 }, idVyskytov('s'), { ceny: snimka09() }))
  const suma09 = (r: Rozpocet) => vypocitajZakazku(r).moduly[KOD_09]!.predaj.zaokruhlene
  const odznova = po(r2, operacieKonfiguratora(r2, defs, { modul: 'stavba-praca', konfig: zacatOdznova(k01) }, idVyskytov('u'), { ceny: snimka01() }))
  // ten istý štart s novými id výskytov
  const kNovy = konfigZRychlehoStartu(definicia01(), definicia01().rychleStarty.find((s) => s.id === 'kupelna')!, zacatOdznova(k01), M, V, idVyskytov('q'))
  const poStarte = po(odznova, operacieKonfiguratora(odznova, defs, { modul: 'stavba-praca', konfig: kNovy }, idVyskytov('w'), { ceny: snimka01() }))

  it('zdroj s kartami z plôch: 01 áno, 09 nie', () => {
    expect(maPlochyInde(r2, defs, 'stavba-praca')).toBe(true)
    expect(maPlochyInde(r2, defs, KOD_09)).toBe(false)
    expect(bezPlochInde(r2, defs, 'stavba-praca')).toEqual([])
    expect(Number(suma09(r2))).toBeGreaterThan(0)
  })

  it('„Začať odznova“: dlažba a obklad 09 ostanú bez plôch – suma 09 klesne a oznam to povie', () => {
    expect(bezPlochInde(odznova, defs, 'stavba-praca')).toEqual([{ kod: KOD_09, nazov: 'Batérie / sanita / obklad / dlažba / radiátory', dlazdice: ['Dlažba', 'Obklad'], vyskyty: ['d1', 'o1'], krok: 'obklad' }])
    expect(Number(suma09(odznova))).toBeLessThan(Number(suma09(r2)))
    expect(dovetokPlochInde(r2, odznova, defs, 'stavba-praca')).toBe('V konfigurátore Batérie / sanita / obklad / dlažba / radiátory sú bez plôch: Dlažba a Obklad.')
  })

  it('ten istý štart po „Začať odznova“ (voľby spred neho): karty sa naviažu na nové výskyty – 09 ako predtým, jedna dávka', () => {
    expect(noveVyskytyZdroja(k01, kNovy).get(dlazba01)).toBe(kNovy.dlazdice.dlazba!.vyskyty[0]!.id)
    const ops = operaciePreviazania(poStarte, defs, 'stavba-praca', k01, idVyskytov('x'))
    expect(ops[0]).toMatchObject({ typ: 'konfig.nastav', modul: KOD_09 })
    const hotovo = po(poStarte, ops)
    expect(hotovo.moduly.find((m) => m.kod === KOD_09)!.konfig!.dlazdice.dlazba!.vyskyty[0]!.plochy).toEqual([kNovy.dlazdice.dlazba!.vyskyty[0]!.id])
    expect(suma09(hotovo)).toBe(suma09(r2))
    expect(bezPlochInde(hotovo, defs, 'stavba-praca')).toEqual([])
    expect(dovetokPlochInde(odznova, hotovo, defs, 'stavba-praca', true)).toBe('V konfigurátore Batérie / sanita / obklad / dlažba / radiátory sa Dlažba a Obklad rátajú z nových plôch.')
    // Vrátiť – jedna dávka (štart + previazanie) vráti stav po „Začať odznova“
    const v = aplikujDavku(odznova, [...operacieKonfiguratora(odznova, defs, { modul: 'stavba-praca', konfig: kNovy }, idVyskytov('w'), { ceny: snimka01() }), ...ops])
    expect(v.ok && aplikujDavku(v.rozpocet, v.inverzne).ok).toBe(true)
  })

  it('bez volieb spred „Začať odznova“ alebo v iných miestnostiach sa nič nepreviaže – oznam štartu povie, čo je bez plôch', () => {
    const bezPamati = odznova.moduly.find((m) => m.kod === 'stavba-praca')!.konfig!
    expect(operaciePreviazania(poStarte, defs, 'stavba-praca', bezPamati, idVyskytov('x'))).toEqual([])
    expect(dovetokPlochInde(odznova, poStarte, defs, 'stavba-praca', true)).toBe('V konfigurátore Batérie / sanita / obklad / dlažba / radiátory sú bez plôch: Dlažba a Obklad.')
    // bez `vzdy` (obyčajný klik) staré straty neopakuje
    expect(dovetokPlochInde(odznova, poStarte, defs, 'stavba-praca')).toBeNull()
    // štart iba v Kúpeľni (bez WC): dlažba má iné miestnosti – nepreviaže sa, obklad (iba Kúpeľňa) áno
    const iba = M.filter((m) => m.nazov !== 'WC')
    const kIny = konfigZRychlehoStartu(definicia01(), definicia01().rychleStarty.find((s) => s.id === 'kupelna')!, zacatOdznova(k01), iba, V, idVyskytov('y'))
    const mapa = noveVyskytyZdroja(k01, kIny)
    expect(mapa.has(dlazba01)).toBe(false)
    expect(mapa.has(obklad01)).toBe(true)
  })

  it('veta pásu s jednou dlaždicou; vypnutý závislý konfigurátor sa nehlási', () => {
    expect(vetaBezPloch({ nazov: 'Batérie / sanita / obklad / dlažba / radiátory', dlazdice: ['Dlažba'] })).toBe('V konfigurátore Batérie / sanita / obklad / dlažba / radiátory je bez plôch: Dlažba.')
    const vypnuty = { ...odznova, moduly: odznova.moduly.map((m) => (m.kod === KOD_09 ? { ...m, zapnuty: false } : m)) }
    expect(bezPlochInde(vypnuty, defs, 'stavba-praca')).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// a-C3
// ---------------------------------------------------------------------------------------------------------------

describe('a-C3 – karta vlastnej voľby', () => {
  it('„vlastná voľba · zadaná v tejto zákazke“ (rod názvu parametra sa nehádá)', () => {
    const d = definicia05()
    const kontext = { definicia: d, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ine: ine01() }
    const r = pridajVlastnuKartu(kontext, prazdnyKonfig05(), 'podlaha', { nazov: 'Korok', a: null, b: null, cena: '35', percento: null, vyska: null }, { snimka: undefined, prirazka: PRIRAZKA_05 })
    if (!r.ok) throw new Error(r.chyba)
    const z: ZakladPohladu = { definicia: d, konfig: r.konfig, miestnosti: M, vypocet: V, prirazka: PRIRAZKA_05, cenyDefinicie: snimka05() }
    const karta = kartyVolieb(z, najdiDlazdicu(d, 'podlaha')!, { vyskyty: {} }, {}).find((k) => k.vlastna)
    expect(t(karta?.popis ?? '')).toBe('vlastná voľba · zadaná v tejto zákazke')
  })
})

// ---------------------------------------------------------------------------------------------------------------
// b-B2, b-C1 – načítanie dnešných cien
// ---------------------------------------------------------------------------------------------------------------

describe('b-B2 / b-C1 – načítanie dnešných cien', () => {
  const defs: Definicie = { [DEFINICIA_01_ID]: definicia01() }
  const r0 = rozpocet01(null)
  const r = po(r0, operacieKonfiguratora(r0, defs, { modul: 'stavba-praca', konfig: konfig01Kupelna(M) }, idVyskytov('c'), { ceny: snimka01() }))
  const snimka = r.moduly[0]!.konfig!.ceny
  // položka cenníka, ktorú zákazka používa, s cenou (nie príklad) – v cenníku zdražie o 1 €
  const [id, stara] = Object.entries(snimka).find(([, s]) => s.nakupMj !== null && !s.priklad)! as [string, SnimkaCeny]
  const cennik = (zmena: Partial<SnimkaCeny>): Record<string, SnimkaCeny> => ({ ...snimka01(), [id]: { ...stara, ...zmena } })

  it('rýchla kontrola: iná cena alebo príznak „príklad“ v cenníku; iné konfigurátory a bez cien nie', () => {
    expect(maInuCenu(r, { 'stavba-praca': snimka01() })).toBe(false)
    expect(maInuCenu(r, { 'stavba-praca': cennik({ nakupMj: '999' }) })).toBe(true)
    expect(maInuCenu(r, { 'stavba-praca': cennik({ priklad: true }) })).toBe(true)
    expect(maInuCenu(r, { 'stavba-praca': cennik({ nakupMj: '999' }) }, ['okna'])).toBe(false)
    expect(maInuCenu(r, {})).toBe(false)
    expect(maInuCenu(rozpocet01(null), { 'stavba-praca': snimka01() })).toBe(false)
  })

  it('bez zmeny cenníka: nič sa nenačíta (prázdna dávka), oznam to povie volajúcemu', () => {
    const n = nacitanieCien(r, defs, { 'stavba-praca': snimka01() }, idVyskytov('n'))
    expect(n).toEqual({ operacie: [], pocet: 0, rozdiel: '0', zmeny: [], priklady: 0 })
  })

  it('nová cena: riadky s iným predajom, položka „stará → nová“ a rozdiel z enginu; jedna dávka s Vrátiť', () => {
    const nakup = String(Number(stara.nakupMj) + 1)
    const n = nacitanieCien(r, defs, { 'stavba-praca': cennik({ nakupMj: nakup, nazov: 'Položka X' }) }, idVyskytov('n'))
    expect(n.pocet).toBeGreaterThan(0)
    expect(n.zmeny).toHaveLength(1)
    expect(n.zmeny[0]).toMatchObject({ kod: 'stavba-praca', katalog: id, nazov: 'Položka X' })
    expect(Number(n.zmeny[0]!.nova) - Number(n.zmeny[0]!.stara)).toBeCloseTo(1.2, 6)
    const v = aplikujDavku(r, n.operacie)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    const rozdiel = Number(vypocitajZakazku(v.rozpocet).dph.zaklad) - Number(vypocitajZakazku(r).dph.zaklad)
    expect(Number(n.rozdiel)).toBeCloseTo(rozdiel, 2)
    expect(v.rozpocet.moduly[0]!.konfig!.ceny[id]!.nakupMj).toBe(nakup)
    // Vrátiť = inverzia jednej dávky – rozpočet ako predtým
    const spat = aplikujDavku(v.rozpocet, v.inverzne)
    expect(spat.ok && vypocitajZakazku(spat.rozpocet).dph.zaklad).toBe(vypocitajZakazku(r).dph.zaklad)
    expect(spat.ok && spat.rozpocet.moduly[0]!.konfig!.ceny[id]!.nakupMj).toBe(stara.nakupMj)
  })

  it('iba konfigurátory `kody`; konfigurátor bez cien cenníka sa vynechá', () => {
    const c = { 'stavba-praca': cennik({ nakupMj: String(Number(stara.nakupMj) + 1) }) }
    expect(nacitanieCien(r, defs, c, idVyskytov('n'), ['podlaha']).operacie).toEqual([])
    expect(nacitanieCien(r, defs, {}, idVyskytov('n')).operacie).toEqual([])
    // chýbajúca definícia – konfigurátor sa vynechá
    expect(nacitanieCien(r, {}, c, idVyskytov('n')).operacie).toEqual([])
  })

  it('cena „príklad“, ktorú cenník potvrdil bez zmeny sumy: priklady, nie pocet', () => {
    // položka, ktorú používajú riadky zákazky, mala v snímke cenu „príklad“; cenník ju potvrdil bez zmeny
    const m = r.moduly[0]!
    const rP: Rozpocet = { ...r, moduly: [{ ...m, konfig: { ...m.konfig!, ceny: { ...m.konfig!.ceny, [id]: { ...stara, priklad: true } } } }] }
    const n = nacitanieCien(rP, defs, { 'stavba-praca': snimka01() }, idVyskytov('n'))
    expect(n.pocet).toBe(0)
    expect(n.priklady).toBeGreaterThan(0)
    expect(n.zmeny).toEqual([])
    expect(n.operacie.length).toBeGreaterThan(0)
  })

  it('štítok „príklad“: cenník už má skutočnú cenu → „v cenníku už …“; Čitateľ a stále príklad → „príklad“', () => {
    const [idP, sP] = Object.entries(snimka).find(([, s]) => s.priklad)! as [string, SnimkaCeny]
    const z = (cenyDefinicie: ZakladPohladu['cenyDefinicie']) => ({ definicia: definicia01(), prirazka: '0.2', cenyDefinicie })
    expect(t(stitokZdroja(z({ ...snimka01(), [idP]: { ...sP, nakupMj: '10', priklad: false } }), 'priklad', idP).text)).toBe('v cenníku už 12,00 €')
    expect(stitokZdroja(z(null), 'priklad', idP).text).toBe('príklad')
    expect(stitokZdroja(z(snimka01()), 'priklad', idP).text).toBe('príklad')
    expect(stitokZdroja(z(snimka01()), 'cennik', id)).toEqual({ text: 'z cenníka', ton: 'accent' })
    expect(stitokZdroja(z(snimka01()), 'priklad', null).text).toBe('príklad')
  })
})

describe('b-B2 – predaj z cenníka (05): zmena v cenníku sa prejaví na predaji podľa vlastnej prirážky', () => {
  it('05: nový nákup laminátu s vlastnou prirážkou → „stará → nová“ predaja a riadky s inou cenou', () => {
    const defs: Definicie = { [DEFINICIA_05_ID]: definicia05() }
    const r0 = rozpocet05(null, M)
    const r = po(r0, operacieKonfiguratora(r0, defs, { modul: 'podlaha', konfig: konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3'])] }) }, idVyskytov('p'), { ceny: snimka05() }))
    const laminat = Object.entries(r.moduly[0]!.konfig!.ceny).find(([, s]) => s.predaj !== undefined)!
    const [idL, sL] = laminat
    const nove = { ...snimka05(), [idL]: { ...sL, nakupMj: '18.5', predaj: '24.026' } }
    const n = nacitanieCien(r, defs, { podlaha: nove }, idVyskytov('n'))
    expect(n.zmeny.find((z) => z.katalog === idL)).toMatchObject({ stara: sL.predaj, nova: '24.026' })
    expect(n.pocet).toBeGreaterThan(0)
    expect(Number(n.rozdiel)).toBeGreaterThan(0)
  })
})
