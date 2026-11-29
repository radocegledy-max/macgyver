/**
 * Agent a pôvodné položky nad testovacou databázou (kolo k19, S2): kópia vzorovej zákazky (14 Elektrospotrebiče 7 a 17
 * Klimatizácie 36 riadkov bez kľúča konfigurátora) → príkaz rozpoznaný ako v paneli (`rozpoznajPrikaz` s pôvodnými
 * položkami modulu) → `odoberZPrikazu` → tá istá operácia ako ✕ / „Odobrať všetky“ v zozname (`odobratVsetky` –
 * `polozka.odstran`) cez obchod s ukladaním na server: jeden krok histórie, uložené, Vrátiť (krok späť) ich vráti
 * s pôvodným id a sumou.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { odobratVsetky } from '@/components/modul/dynamicky/PovodnePolozky'
import { cielePrechodov } from '@/lib/agent/obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from '@/lib/agent/prikaz'
import { katalogyDlazdic, odoberZPrikazu, povodnePolozky, zmenyPrikazu, type VysledokUpravy } from '@/lib/agent/upravy'
import { nacitajAktivnyRozpocetAkJe, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { ulozDavku } from '@/lib/data/ukladanie'
import { zalozZakazku } from '@/lib/data/zakazky'
import { zatvorDb } from '@/lib/db/klient'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { konfigModulu, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { vytvorObchod } from '@/lib/store'
import { ok, pripravSpravu, type Rola } from '../data/sprava/testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

afterAll(async () => {
  await zatvorDb()
})

async function aktivny(): Promise<AktivnyRozpocet> {
  const a = await nacitajAktivnyRozpocetAkJe()
  if (!a) throw new Error('Aktívna zákazka nie je.')
  return a
}

/** Pôvodné položky modulu v uloženej verzii (id v poradí zoznamu) a predaj modulu z enginu. */
async function stavModulu(kod: string): Promise<{ ids: string[]; predaj: string }> {
  const a = await aktivny()
  const m = a.rozpocet.moduly.find((x) => x.kod === kod)!
  const vm = vypocitajZakazku(a.rozpocet).moduly[kod]
  return { ids: povodnePolozky(m, vm).map((p) => p.id), predaj: vm?.predaj.zaokruhlene ?? '0.00' }
}

/** Príkaz v Skladaní otvoreného konfigurátora ako v paneli: kontext s pôvodnými položkami → rozpoznanie → vykonanie. */
async function prikaz(kod: string, text: string): Promise<{ a: AktivnyRozpocet; v: VysledokUpravy }> {
  const a = await aktivny()
  const definiciaId = a.aktivneDefinicie[kod] as string
  const definicia = a.definicie[definiciaId]!
  const modul = a.rozpocet.moduly.find((m) => m.kod === kod)!
  const konfig = konfigModulu(modul, definiciaId)
  const povodne = povodnePolozky(modul, vypocitajZakazku(a.rozpocet).moduly[kod])
  const miestnosti = [...a.rozpocet.miestnosti].sort((x, y) => x.poradie - y.poradie)
  const kp: KontextPrikazu = {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: a.rozpocet.moduly.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.zapnuty })),
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: kod }),
    dlazdice: dlazdicePrikazu(definicia, konfig, null, miestnosti),
    miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    starty: definicia.rychleStarty.map((s) => ({ id: s.id, nazov: s.nazov, frazy: s.frazy ?? [] })),
    zmeny: zmenyPrikazu(definicia, konfig),
    povodne,
    // kolo k20 (B6): ako panel – položky cenníka dlaždíc (istá zhoda v pôvodných položkách)
    katalogDlazdic: katalogyDlazdic(definicia),
  }
  const r = rozpoznajPrikaz(text, kp)
  if (r.druh !== 'odobrat') throw new Error(`„${text}“: ${JSON.stringify(r)}`)
  const k: KontextAkcie = { definicia, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId: () => crypto.randomUUID() }
  const v = odoberZPrikazu(k, konfig, r, povodne)
  expect(v.konfig).toBe(konfig)
  return { a, v }
}

/** Obchod nad aktívnou verziou, ktorý ukladá na server (ako `ObchodRozpoctu` v prehliadači). */
const obchodNad = (a: AktivnyRozpocet) => vytvorObchod({ rozpocet: a.rozpocet, verziaRozpoctuId: a.verzia.id, verzie: a.verzieRiadkov }, { ulozit: ulozDavku })

describe('odobratie pôvodnej položky príkazom – uložené, jeden krok, Vrátiť', () => {
  it('14: „odober umývačku“ → riadok preč (ako ✕), Vrátiť ho vráti s tým istým id a sumou', async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K19 agent – pôvodné 14' }, 'vzor'))
    const pred = await stavModulu('elektrospotrebice')
    expect(pred.ids).toHaveLength(7)

    // kolo k20 (B6): riadok nemá položku cenníka dlaždice Umývačka riadu – zhoda iba slovom = čip (nič sa nehádá);
    // čip odoberie riadok tou istou operáciou ako ✕
    const { a, v } = await prikaz('elektrospotrebice', 'odober umývačku')
    expect(v.povodne).toBeUndefined()
    expect(v.otazka?.volby.map((x) => x.popis)).toEqual(['Vstavaná umývačka riadu 45 – Electrolux EEG62310L'])
    const id = v.otazka?.volby[0]?.ids?.[0] as string
    const operacie = odobratVsetky('elektrospotrebice', [{ id }])
    expect(operacie).toEqual([{ typ: 'polozka.odstran', modul: 'elektrospotrebice', id }])

    const obchod = obchodNad(a)
    expect(obchod.vykonaj(operacie)).toEqual({ ok: true })
    expect(obchod.stav().historia.spat).toBe(1)
    await obchod.cakajNaUlozenie()
    const po = await stavModulu('elektrospotrebice')
    expect(po.ids).toEqual(pred.ids.filter((x) => x !== id))
    expect(Number(po.predaj)).toBeLessThan(Number(pred.predaj))

    // Vrátiť = krok späť (ako Ctrl Z)
    expect(obchod.spat().ok).toBe(true)
    await obchod.cakajNaUlozenie()
    const naspat = await stavModulu('elektrospotrebice')
    expect(naspat).toEqual(pred)
  })

  it('17: „odober hadicu“ = otázka čipmi; „Všetky (4)“ → štyri riadky jednou dávkou, Vrátiť ich vráti', async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K19 agent – pôvodné 17' }, 'vzor'))
    const pred = await stavModulu('klimatizacie')
    expect(pred.ids).toHaveLength(36)

    const { a, v } = await prikaz('klimatizacie', 'odober hadicu')
    expect(v.povodne).toBeUndefined()
    expect(v.otazka?.text).toBe('Ktorú pôvodnú položku mám odobrať?')
    const vsetky = v.otazka?.volby.at(-1)
    expect(vsetky?.nazov).toBe('Všetky (4)')
    const ids = vsetky?.ids ?? []
    expect(ids).toHaveLength(4)

    const obchod = obchodNad(a)
    expect(obchod.vykonaj(odobratVsetky('klimatizacie', ids.map((id) => ({ id }))))).toEqual({ ok: true })
    expect(obchod.stav().historia.spat).toBe(1)
    await obchod.cakajNaUlozenie()
    expect((await stavModulu('klimatizacie')).ids).toEqual(pred.ids.filter((x) => !ids.includes(x)))

    expect(obchod.spat().ok).toBe(true)
    await obchod.cakajNaUlozenie()
    expect(await stavModulu('klimatizacie')).toEqual(pred)
  })
})
