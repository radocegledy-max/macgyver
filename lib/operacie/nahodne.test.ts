/**
 * Náhodné sekvencie operácií nad vzorovou zákazkou a malým rozpočtom (pevné semienko):
 * stav → dávka → inverzná dávka = pôvodný stav (hlboká zhoda), vstup sa nemení (zmrazené stavy),
 * pole položiek ostáva zoradené (sekcia, poradie) a na konci sa celá história vráti do východiskového stavu.
 */
import { describe, expect, it } from 'vitest'

import type { Cislo, Modul, Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { malyRozpocet, vzorovaZakazka, zmraz } from '@/lib/testy/operacie'

import { aplikujDavku } from './aplikuj'
import { novaPolozka } from './bunka'
import type { Operacia } from './typy'

/** mulberry32 – deterministický generátor */
function generator(semienko: number) {
  let a = semienko >>> 0
  const dalsie = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const cele = (n: number) => Math.floor(dalsie() * n)
  const vyber = <T>(pole: readonly T[]): T => pole[cele(pole.length)] as T
  return { dalsie, cele, vyber }
}

type Gen = ReturnType<typeof generator>

const MNOZSTVA: (Cislo | null)[] = ['0', '1', '2.5', '72.8', '0.001', '12.50', null]
const CENY: (Cislo | null)[] = ['10', '6.493', '0', '1.4973', '250', null]
const PRIRAZKY: Cislo[] = ['0', '0.2', '0.2143586807', '1', '0.38']

function zmenaPolozky(g: Gen, r: Rozpocet): Record<string, unknown> {
  const kody = r.vymery.map((v) => v.kod)
  const moznosti: (() => Record<string, unknown>)[] = [
    () => ({ mnozstvo: g.vyber(MNOZSTVA) }),
    () => ({ nakupMj: g.vyber(CENY) }),
    () => ({ rezim: g.vyber(['inherit', 'own', 'fixed', 'list'] as const), vlastnaPrirazka: g.vyber([...PRIRAZKY, null]) }),
    () => ({ pevnaCena: g.vyber(CENY), cennikovaCena: g.vyber(CENY), rabat: g.vyber(['0', '0.12', '1', null]) }),
    () => ({ predmet: `Text ${g.cele(100)}`, mj: g.vyber(['m2', 'ks', '', 'bm']) }),
    () => ({ vazba: kody.length > 0 ? g.vyber([...kody, null]) : null, vazbaPrerusena: g.dalsie() < 0.5 }),
    () => ({ zapocitana: g.dalsie() < 0.7, udaje: g.dalsie() < 0.5 ? {} : { miestnost: `1.0${g.cele(9)}` } }),
    () => ({ vykres: '02_01', dodavatel: 'Majer', poznamka: '', internaPoznamka: 'pozn' }),
  ]
  return g.vyber(moznosti)()
}

let pocitadlo = 0

/** Náhodné voľby konfigurátora (nekanonické čísla a poradie kľúčov – operácia ich ustáli). */
function nahodnyKonfig(g: Gen): KonfigModulu {
  const vyskyt = (id: string): Vyskyt => ({
    id,
    parametre: g.dalsie() < 0.5 ? { klad: 'diag', format: 'f60x60' } : { format: 'f30x30' },
    miestnosti: g.dalsie() < 0.5 ? ['m2', 'm1'] : [],
    vlastne: g.dalsie() < 0.3 ? '5.670' : null,
    kusy: g.dalsie() < 0.3 ? '2' : null,
    rozmer: g.dalsie() < 0.3 ? { dlzka: '3.0', vyska: '2.60' } : null,
    sucasti: g.dalsie() < 0.5 ? { spar: { zapnuta: false }, sokel: { mnozstvo: '4.50' } } : {},
    // kusy po miestnostiach (veci 03) – nekanonické počty a kód zaniknutej miestnosti
    ...(g.dalsie() < 0.3 ? { rozmiestnenie: { miestnosti: { m9: '02', m1: '1' }, inde: '0' } } : {}),
    // 05 (docs/KONFIGURATOR-PODLAHA.md §3.6 bod 8): vypnutý hlavný riadok, vynechané miestnosti v nekanonickom poradí,
    // vlastné percento rezervy, rezerva a desatinný deliteľ súčasti
    ...(g.dalsie() < 0.3 ? { hlavnyVypnuty: true as const, vynechane: ['m7', 'm2', 'm7'] } : {}),
    ...(g.dalsie() < 0.3 ? { parametre: { vyrobok: 'laminat', rezerva: '8.50' }, sucasti: { lista: { rezerva: '10.0', delitel: '2.50' } } } : {}),
  })
  return {
    definiciaId: '11111111-1111-4111-8111-111111111111',
    dlazdice: { malba: { zapnuta: g.dalsie() < 0.8, vyskyty: [vyskyt(`v${pocitadlo}`)] }, dlazba: { zapnuta: true, vyskyty: [] } },
    vlastneVolby: {},
    vlastneDlazdice: [],
    prepisyCien: g.dalsie() < 0.5 ? { 'dlazba.format.f60x60': { predajMj: '50.00', nakupMj: null } } : {},
    ceny: {},
  }
}

/** Náhodná operácia nad stavom (môže byť aj neaplikovateľná – napr. odstránenie neprázdnej sekcie). */
function nahodnaOperacia(g: Gen, r: Rozpocet): Operacia {
  const m = g.vyber(r.moduly) as Modul
  const p = m.polozky.length > 0 ? g.vyber(m.polozky) : null
  const s = m.sekcie.length > 0 ? g.vyber(m.sekcie) : null
  const v = r.vymery.length > 0 ? g.vyber(r.vymery) : null
  const za = (ids: string[]) => (g.dalsie() < 0.3 ? undefined : g.dalsie() < 0.2 ? null : ids.length > 0 ? g.vyber(ids) : null)
  const typ = g.cele(16)
  pocitadlo++
  if (typ <= 3 && p) return { typ: 'polozka.uprav', modul: m.kod, id: p.id, zmeny: zmenaPolozky(g, r) } as Operacia
  if (typ === 4 && s) {
    const ids = m.polozky.filter((x) => x.sekciaId === s.id).map((x) => x.id)
    return { typ: 'polozka.pridaj', modul: m.kod, sekciaId: s.id, za: za(ids), polozka: novaPolozka(`n${pocitadlo}`, { predmet: 'Nová', mnozstvo: g.vyber(MNOZSTVA) }) }
  }
  if (typ === 5 && p) return { typ: 'polozka.odstran', modul: m.kod, id: p.id }
  if (typ === 6 && p && s) {
    const ids = m.polozky.filter((x) => x.sekciaId === s.id && x.id !== p.id).map((x) => x.id)
    return { typ: 'polozka.presun', modul: m.kod, id: p.id, sekciaId: s.id, za: za(ids) }
  }
  if (typ === 7) return { typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: `s${pocitadlo}`, nazov: 'Nová sekcia' }, za: za(m.sekcie.map((x) => x.id)) }
  if (typ === 8 && s) return g.dalsie() < 0.5 ? { typ: 'sekcia.odstran', modul: m.kod, id: s.id } : { typ: 'sekcia.uprav', modul: m.kod, id: s.id, zmeny: { nazov: `Sekcia ${pocitadlo}` } }
  if (typ === 9) {
    const kody = r.vymery.map((x) => x.kod)
    const vyraz = kody.length > 0 && g.dalsie() < 0.5 ? `${g.vyber(kody)} + ${g.vyber(kody)}` : null
    return { typ: 'vymera.pridaj', vymera: { kod: `v_${pocitadlo}`, nazov: 'Nová výmera', mj: 'm2', hodnota: vyraz ? null : g.vyber(MNOZSTVA), vyraz }, za: za(kody) }
  }
  if (typ === 10 && v) return g.dalsie() < 0.7 ? { typ: 'vymera.uprav', kod: v.kod, zmeny: { hodnota: g.vyber(MNOZSTVA) } } : { typ: 'vymera.odstran', kod: v.kod }
  if (typ === 11) {
    const zmeny = g.vyber([
      { prirazka: g.vyber(PRIRAZKY) },
      { zapnuty: g.dalsie() < 0.5 },
      { poznamky: g.dalsie() < 0.5 ? [] : ['Poznámka.', `Ďalšia ${pocitadlo}`] },
      { termin: { rezim: 'datumy' as const, od: '2027-03-01', do: g.dalsie() < 0.5 ? null : '2027-04-30', text: '' } },
      { platby: [{ podiel: '0.4', udalost: 'záloha' }, { podiel: '0.6', udalost: 'doplatok' }] },
    ])
    return { typ: 'modul.uprav', modul: m.kod, zmeny }
  }
  if (typ === 12) return { typ: 'rozpocet.uprav', zmeny: { sadzbaDph: g.vyber(['0.23', '0.2', '0.1']), prenesenieDanovejPovinnosti: g.dalsie() < 0.3 } }
  if (typ === 13) {
    const kody = r.miestnosti.map((x) => x.kod)
    const mi = r.miestnosti.length > 0 && g.dalsie() < 0.6 ? g.vyber(r.miestnosti) : null
    if (!mi) {
      const miestnost = { kod: `m${pocitadlo}`, nazov: 'Izba', dlzka: g.vyber(MNOZSTVA), sirka: '3.40', vyska: null, dvere: g.cele(4), okna: g.cele(3), znacky: g.dalsie() < 0.5 ? [] : ['izba'] }
      return { typ: 'miestnost.pridaj', miestnost, za: za(kody) }
    }
    if (g.dalsie() < 0.3) return { typ: 'miestnost.odstran', kod: mi.kod }
    const zmeny = g.vyber([{ dlzka: g.vyber(MNOZSTVA) }, { nazov: `Izba ${pocitadlo}`, znacky: ['mokra', 'kupelna'] }, { dvere: g.cele(5), vyska: g.vyber(['2.6', '3.10', null]) }])
    return { typ: 'miestnost.uprav', kod: mi.kod, zmeny }
  }
  if (typ === 14) return { typ: 'konfig.nastav', modul: m.kod, konfig: g.dalsie() < 0.3 ? null : nahodnyKonfig(g) }
  return { typ: 'polozka.uprav', modul: m.kod, id: p?.id ?? 'neexistuje', zmeny: { mnozstvo: '1' } }
}

/** Položky v poli každého modulu sú zoradené podľa (poradie sekcie, poradie položky). */
function zoradene(r: Rozpocet): boolean {
  return r.moduly.every((m) => {
    const sekcie = [...m.sekcie].sort((a, b) => a.poradie - b.poradie).map((s) => s.id)
    const kluc = (i: number) => {
      const p = m.polozky[i] as Modul['polozky'][number]
      return [sekcie.indexOf(p.sekciaId), p.poradie] as const
    }
    return m.polozky.every((_, i) => {
      if (i === 0) return true
      const [a1, a2] = kluc(i - 1)
      const [b1, b2] = kluc(i)
      return a1 < b1 || (a1 === b1 && a2 <= b2)
    })
  })
}

function prebehni(start: Rozpocet, semienko: number, krokov: number) {
  const g = generator(semienko)
  let r = start
  const historia: Operacia[][] = []
  let uspesnych = 0
  let neuspesnych = 0
  for (let k = 0; k < krokov; k++) {
    // dávka 1–4 operácií, každá vygenerovaná nad stavom po predchádzajúcej
    const davka: Operacia[] = []
    let pracovny = r
    const dlzka = 1 + g.cele(4)
    for (let i = 0; i < dlzka * 3 && davka.length < dlzka; i++) {
      const op = nahodnaOperacia(g, pracovny)
      const v = aplikujDavku(pracovny, [op])
      if (v.ok) {
        davka.push(op)
        pracovny = v.rozpocet
      } else {
        neuspesnych++
      }
    }
    if (davka.length === 0) continue
    // občas na koniec chybná operácia: dávka musí zlyhať celá
    if (g.dalsie() < 0.1) {
      const zla = aplikujDavku(r, [...davka, { typ: 'polozka.odstran', modul: 'nie-je', id: 'x' }])
      expect(zla.ok).toBe(false)
    }
    const v = aplikujDavku(r, davka)
    if (!v.ok) throw new Error(`krok ${k}: ${v.chyba.sprava}`)
    const novy = zmraz(v.rozpocet)
    const spat = aplikujDavku(novy, v.inverzne)
    if (!spat.ok) throw new Error(`inverzia v kroku ${k}: ${spat.chyba.sprava}`)
    expect(spat.rozpocet, `krok ${k}`).toEqual(r)
    expect(zoradene(novy), `zoradené pole v kroku ${k}`).toBe(true)
    if (k % 25 === 0) vypocitajZakazku(novy)
    historia.push(v.inverzne)
    r = novy
    uspesnych++
  }
  // celá história naspäť
  for (const inverzne of historia.reverse()) {
    const v = aplikujDavku(r, inverzne)
    if (!v.ok) throw new Error(v.chyba.sprava)
    r = v.rozpocet
  }
  expect(r).toEqual(start)
  return { uspesnych, neuspesnych }
}

describe('náhodné sekvencie operácií', () => {
  it('vzorová zákazka: 250 dávok', () => {
    const { uspesnych, neuspesnych } = prebehni(vzorovaZakazka(), 20261111, 250)
    expect(uspesnych).toBeGreaterThan(200)
    expect(neuspesnych).toBeGreaterThan(0)
  })

  it.each([1, 2, 3, 4])('malý rozpočet: 150 dávok (semienko %i)', (semienko) => {
    const { uspesnych } = prebehni(malyRozpocet(), semienko, 150)
    expect(uspesnych).toBeGreaterThan(100)
  })
})
