/**
 * Ručná správa sekcií (R57): texty, focus po odstránení, šípky v ponuke ⋯ a správanie v obchode – odstránenie
 * neprázdnej sekcie je jeden krok histórie, Výmery ukážu správny počet naviazaných položiek a AI návrh, ktorý ukazuje
 * na odstránenú položku, nespadne (iba sa už nedá prijať).
 */
import { describe, expect, it } from 'vitest'

import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import { NB } from '@/lib/kalkulacia'
import { novaPolozka, odstranSekciu, pridajPolozku, pridajSekciu, premenujSekciu } from '@/lib/operacie'
import { pohladVymer } from '@/lib/pohlady/vymery'
import { vytvorObchod } from '@/lib/store'
import { vzorovaZakazka } from '@/lib/testy/operacie'
import { simulovanyServer, verzieRozpoctu } from '@/lib/testy/server'

import { otazkaOdstranenia, oznamSekcie, posunVPonuke, sekciaPoOdstraneni } from './sekcie'

const VZOR = vzorovaZakazka()
const S = 'stavba-praca'
const stavba = (r: Rozpocet) => r.moduly.find((m) => m.kod === S) as Modul

describe('texty', () => {
  it('otázka potvrdenia so skloňovaním počtu položiek', () => {
    expect(otazkaOdstranenia('Práce búracie', 1)).toBe(`Odstrániť sekciu „Práce búracie“ a jej 1${NB}položku?`)
    expect(otazkaOdstranenia('Práce búracie', 3)).toBe(`Odstrániť sekciu „Práce búracie“ a jej 3${NB}položky?`)
    expect(otazkaOdstranenia('Práce búracie', 6)).toBe(`Odstrániť sekciu „Práce búracie“ a jej 6${NB}položiek?`)
  })

  it('oznámenia pre čítačky', () => {
    expect(oznamSekcie({ druh: 'pridana', nazov: 'Nová sekcia' })).toBe('Pridaná sekcia „Nová sekcia“.')
    expect(oznamSekcie({ druh: 'premenovana', nazov: 'Obklady' })).toBe('Sekcia je premenovaná na „Obklady“.')
    expect(oznamSekcie({ druh: 'odstranena', nazov: 'Obklady', pocet: 0 })).toBe('Sekcia „Obklady“ je odstránená. Späť ju vráti.')
    expect(oznamSekcie({ druh: 'odstranena', nazov: 'Obklady', pocet: 1 })).toBe(`Sekcia „Obklady“ je odstránená aj s 1${NB}položkou. Späť ju vráti.`)
    expect(oznamSekcie({ druh: 'odstranena', nazov: 'Obklady', pocet: 4 })).toBe(`Sekcia „Obklady“ je odstránená aj s 4${NB}položkami. Späť ju vráti.`)
  })
})

describe('focus a ponuka', () => {
  it('po odstránení na nasledujúcu sekciu, za poslednou (alebo neznámou) na „Pridať sekciu“', () => {
    expect(sekciaPoOdstraneni(['a', 'b', 'c'], 'a')).toBe('b')
    expect(sekciaPoOdstraneni(['a', 'b', 'c'], 'c')).toBeNull()
    expect(sekciaPoOdstraneni(['a'], 'a')).toBeNull()
    expect(sekciaPoOdstraneni(['a'], 'x')).toBeNull()
  })

  it('šípky cyklicky, Home / End, focus mimo volieb, iný kláves', () => {
    expect(posunVPonuke('ArrowDown', 0, 2)).toBe(1)
    expect(posunVPonuke('ArrowDown', 1, 2)).toBe(0)
    expect(posunVPonuke('ArrowRight', -1, 2)).toBe(0)
    expect(posunVPonuke('ArrowUp', 1, 2)).toBe(0)
    expect(posunVPonuke('ArrowUp', 0, 2)).toBe(1)
    expect(posunVPonuke('ArrowLeft', -1, 2)).toBe(1)
    expect(posunVPonuke('Home', 1, 2)).toBe(0)
    expect(posunVPonuke('End', 0, 2)).toBe(1)
    expect(posunVPonuke('Enter', 0, 2)).toBeNull()
    expect(posunVPonuke('ArrowDown', 0, 0)).toBeNull()
  })
})

describe('v obchode', () => {
  const obchod = () => vytvorObchod({ rozpocet: VZOR, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(VZOR) }, { ulozit: simulovanyServer(VZOR).ulozit })
  const prva = stavba(VZOR).sekcie[0] as Modul['sekcie'][number]
  const vSekcii = (r: Rozpocet, id: string) => stavba(r).polozky.filter((p) => p.sekciaId === id)

  it('pridanie sekcie a premenovanie sú dva kroky; Späť najprv vráti názov, potom sekciu odstráni', () => {
    const o = obchod()
    const id = '0b6b1c2e-0000-4000-8000-000000000001'
    expect(o.vykonaj(pridajSekciu(S, id)).ok).toBe(true)
    const p = premenujSekciu(o.stav().rozpocet, S, id, 'Obklady')
    expect(p.ok && o.vykonaj(p.operacie).ok).toBe(true)
    expect(o.stav().historia.spat).toBe(2)
    expect(o.spat().ok).toBe(true)
    expect(stavba(o.stav().rozpocet).sekcie.find((s) => s.id === id)?.nazov).toBe('Nová sekcia')
    expect(o.spat().ok).toBe(true)
    expect(o.stav().rozpocet).toEqual(VZOR)
  })

  it('neprázdna sekcia s naviazanými položkami: jeden krok, Výmery počítajú iba zostávajúce väzby, Späť vráti všetko', () => {
    const o = obchod()
    const sekcia = stavba(VZOR).sekcie.find((s) => vSekcii(VZOR, s.id).some((p) => p.vazba === 'steny'))
    if (!sekcia) throw new Error('vo vzore chýba sekcia s väzbou na steny')
    const naSteny = (r: Rozpocet) => {
      const v = pohladVymer(r, o.stav().vysledok).find((k) => k.kod === 'steny')
      return { pocet: v?.pocet, polozky: v?.polozky.length }
    }
    const pred = naSteny(VZOR)
    const vSekciiNaSteny = vSekcii(VZOR, sekcia.id).filter((p) => p.vazba === 'steny').length
    expect(o.vykonaj(odstranSekciu(o.stav().rozpocet, S, sekcia.id)).ok).toBe(true)
    expect(o.stav().historia.spat).toBe(1)
    expect(naSteny(o.stav().rozpocet).polozky).toBe((pred.polozky ?? 0) - vSekciiNaSteny)
    expect(o.spat().ok).toBe(true)
    expect(o.stav().rozpocet).toEqual(VZOR)
    expect(naSteny(o.stav().rozpocet)).toEqual(pred)
  })

  it('AI návrh na položku odstránenej sekcie sa nedá prijať, ale obchod nespadne; po Späť platí znova', () => {
    const o = obchod()
    const ciel = vSekcii(VZOR, prva.id)[0]
    if (!ciel) throw new Error('prvá sekcia je prázdna')
    expect(o.pridajNavrh({ id: 'n1', zdroj: 'ai', nazov: 'Cena', operacie: [{ typ: 'polozka.uprav', modul: S, id: ciel.id, zmeny: { nakupMj: '12' } }] }).ok).toBe(true)
    expect(o.stav().navrhy[0]?.chyba).toBeNull()
    expect(o.vykonaj(odstranSekciu(o.stav().rozpocet, S, prva.id)).ok).toBe(true)
    expect(o.stav().navrhy[0]?.chyba).toMatch(/neexistuje/)
    expect(o.stav().navrhy[0]?.rozdiel).toBeNull()
    expect(o.prijmiNavrh('n1').ok).toBe(false)
    expect(o.spat().ok).toBe(true)
    expect(o.stav().navrhy[0]?.chyba).toBeNull()
  })

  it('prázdna zákazka: sekcia → položka → súčet modulu', () => {
    const prazdna: Rozpocet = { ...VZOR, moduly: VZOR.moduly.map((m) => ({ ...m, sekcie: [], polozky: [] })) }
    const o = vytvorObchod({ rozpocet: prazdna, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(prazdna) }, { ulozit: simulovanyServer(prazdna).ulozit })
    const sekciaId = '0b6b1c2e-0000-4000-8000-000000000002'
    expect(o.vykonaj(pridajSekciu('dvere', sekciaId)).ok).toBe(true)
    const polozka = novaPolozka('0b6b1c2e-0000-4000-8000-000000000003', { predmet: 'Dvere', mj: 'ks', mnozstvo: '2', nakupMj: '100' })
    expect(o.vykonaj(pridajPolozku('dvere', sekciaId, polozka)).ok).toBe(true)
    const vm = o.stav().vysledok.moduly.dvere
    expect(vm?.naklad.zaokruhlene).toBe('200.00')
    expect(vm?.sekcie.map((s) => [s.nazov, s.pocetPoloziek])).toEqual([['Nová sekcia', 1]])
  })
})
