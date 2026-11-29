import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku, rozdielDavky } from '@/lib/operacie'
import type { PolozkaKonfiguratora, SekciaKonfiguratora, Zostava } from '@/lib/sprava/typy'
import { DEFINICIA_01_ID, definicia01, idVyskytov, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { pridajPrace } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { malyRozpocet } from '@/lib/testy/operacie'
import { DEFINICIA_03_ID, definicia03, konfig03, rozpocet03, snimka03, vec } from '@/lib/testy/zdravotechnika'
import { novaPolozka } from '@/lib/testy/tvorba'

import type { KrokSkriptu } from './kroky'
import { citajKroky, dokumentSkriptuSchema, modulySkriptu, novySkriptSchema } from './kroky'
import { ChybaSkriptu, jePrazdny, spustiSkript, type CennikKonfiguratora, type KontextSpustenia } from './spustenie'
import { percenta, textDovodu, textPreskocenych, vetaKroku, vetyVysledku, zoznam } from './texty'
import { krokyZOperacii, skriptZoZakazky, vyberZMiestnosti } from './zo-zakazky'
import { pridanieZvycajne, vyhodnotZvycajne, type PravidloZvycajne } from './zvycajne'

/** pevné medzery (NB) v textoch → bežné, kvôli čitateľnosti očakávaní */
const bez = <T,>(x: T): T => JSON.parse(JSON.stringify(x).replace(/\u00a0/g, ' ')) as T

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function kp(zmena: Partial<PolozkaKonfiguratora> & { id: string; nazov: string }): PolozkaKonfiguratora {
  return {
    mj: 'm2',
    udaje: {},
    dodavatel: null,
    predvoleneMnozstvo: null,
    predvolenaVazba: null,
    cena: { nakupMj: '10', cennikovaCena: null, rabat: null },
    kod: null,
    modulKod: 'm1',
    sekcia: 'Prvá',
    poradie: 0,
    staraCena: false,
    cenaPlatiOd: '2026-01-01',
    rezim: 'inherit',
    nakupMj: '10',
    predajMj: '12',
    obrazok: null,
    ...zmena,
  }
}

const PENETRACIA = kp({ id: ID(1), nazov: 'Penetrácia' })
const STIERKA = kp({ id: ID(2), nazov: 'Stierka', sekcia: 'Nová sekcia' })
const SILIKON = kp({ id: ID(3), nazov: 'Silikón', mj: 'bm' })
const KUS = kp({ id: ID(4), nazov: 'Ventil', mj: 'ks', predvoleneMnozstvo: '3' })

function cennik(polozky: PolozkaKonfiguratora[]): CennikKonfiguratora {
  const sekcie = new Map<string, SekciaKonfiguratora>()
  for (const p of polozky) {
    const s = sekcie.get(p.sekcia) ?? { kluc: p.sekcia.toLowerCase(), nazov: p.sekcia, sablonaId: null, nezaradene: false, polozky: [] }
    s.polozky.push(p)
    sekcie.set(p.sekcia, s)
  }
  return { sekcie: [...sekcie.values()], podlaId: new Map(polozky.map((p) => [p.id, p])) }
}

function kontext(zmena: Partial<KontextSpustenia> = {}): KontextSpustenia {
  let n = 0
  return {
    cenniky: { m1: cennik([PENETRACIA, STIERKA, SILIKON, KUS]) },
    zostavy: {},
    archivovane: new Set(),
    definicie: {},
    aktivneDefinicie: {},
    cenyDefinicii: {},
    bezneVymery: [{ kod: 'obvod', nazov: 'Obvod miestností', mj: 'bm' }],
    noveId: () => `n${++n}`,
    ...zmena,
  }
}

const nazov = (r: Rozpocet) => (kod: string) => r.moduly.find((m) => m.kod === kod)?.nazov ?? kod

/** Rozpočet s vypnutým druhým modulom a položkou Penetrácia v m1. */
function rozpocet(): Rozpocet {
  const r = malyRozpocet()
  return {
    ...r,
    moduly: r.moduly.map((m) =>
      m.kod === 'm2' ? { ...m, zapnuty: false } : { ...m, polozky: [...m.polozky, novaPolozka({ id: 'pen', sekciaId: 's1', poradie: 9, predmet: 'Penetrácia', katalogPolozkaId: ID(1) })] },
    ),
  }
}

describe('kroky skriptu', () => {
  it('schéma overí dokument a odmietne neplatný', () => {
    const kroky: KrokSkriptu[] = [
      { druh: 'konfiguratory', kody: ['podlaha'] },
      { druh: 'polozky', modul: 'podlaha', polozky: [{ katalogPolozkaId: ID(1), nazov: 'X', pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '1.1' } }] },
      { druh: 'prirazka', modul: 'podlaha', prirazka: '0.25' },
      { druh: 'texty', modul: 'podlaha', poznamky: ['A'] },
    ]
    expect(dokumentSkriptuSchema.safeParse({ kroky }).success).toBe(true)
    expect(citajKroky(kroky)).toEqual(kroky)
    expect(citajKroky([])).toBeNull()
    expect(citajKroky([{ druh: 'texty', modul: 'podlaha' }])).toBeNull()
    expect(citajKroky([{ druh: 'polozky', modul: 'podlaha', polozky: [{ katalogPolozkaId: ID(1), nazov: '', pravidlo: { druh: 'pevne', mnozstvo: '0' } }] }])).toBeNull()
    expect(modulySkriptu([{ druh: 'konfiguratory', kody: ['a', 'b'] }, { druh: 'prirazka', modul: 'b', prirazka: '0.1' }, { druh: 'prirazka', modul: 'c', prirazka: '0.1' }])).toEqual(['a', 'b', 'c'])
  })
  it('nový skript: orezaný názov, jedinečné frázy', () => {
    const v = novySkriptSchema.parse({ nazov: '  Kúpeľňa   komplet ', frazy: ['nová kúpeľňa', 'Nová kúpeľňa', ' kúpeľňa '], kroky: [{ druh: 'konfiguratory', kody: ['podlaha'] }] })
    expect(v.nazov).toBe('Kúpeľňa komplet')
    expect(v.frazy).toEqual(['Nová kúpeľňa', 'kúpeľňa'])
    expect(v.popis).toBe('')
    expect(novySkriptSchema.safeParse({ nazov: '  ', kroky: [{ druh: 'konfiguratory', kody: ['podlaha'] }] }).success).toBe(false)
  })
})

describe('spustenie skriptu', () => {
  it('zapne konfigurátory a pridá položky jednou dávkou; čo už je, preskočí', () => {
    const r = rozpocet()
    const v = spustiSkript(
      r,
      [
        { druh: 'konfiguratory', kody: ['m2', 'm1', 'neznamy'] },
        {
          druh: 'polozky',
          modul: 'm1',
          polozky: [
            { katalogPolozkaId: ID(1), nazov: 'Penetrácia', pravidlo: { druh: 'cennik' } },
            { katalogPolozkaId: ID(2), nazov: 'Stierka', pravidlo: { druh: 'vymera', kod: 'a', koeficient: '1' } },
            { katalogPolozkaId: ID(4), nazov: 'Ventil', pravidlo: { druh: 'cennik' } },
            { katalogPolozkaId: ID(9), nazov: 'Stará', pravidlo: { druh: 'cennik' } },
          ],
        },
      ],
      kontext({ archivovane: new Set([ID(9)]) }),
    )
    expect(v.zapnute).toEqual(['m2'])
    expect(v.pridane).toEqual([{ modul: 'm1', pocet: 2 }])
    expect(v.preskocene).toEqual([
      { dovod: 'neznamyKonfigurator', nazov: 'neznamy', modul: 'neznamy' },
      { dovod: 'archivovana', nazov: 'Stará', modul: 'm1' },
      { dovod: 'uzVZakazke', nazov: 'Penetrácia', modul: 'm1' },
    ])
    const a = aplikujDavku(r, v.operacie)
    expect(a.ok).toBe(true)
    if (!a.ok) return
    const m1 = a.rozpocet.moduly.find((m) => m.kod === 'm1')!
    expect(m1.sekcie.map((s) => s.nazov)).toContain('Nová sekcia')
    expect(m1.polozky.find((p) => p.katalogPolozkaId === ID(2))).toMatchObject({ vazba: 'a', mnozstvo: null })
    expect(m1.polozky.find((p) => p.katalogPolozkaId === ID(4))).toMatchObject({ mnozstvo: '3' })
    const rozdiel = rozdielDavky(r, v.operacie)
    expect(rozdiel.ok).toBe(true)
    if (!rozdiel.ok) return
    const vety = bez(vetyVysledku(v, nazov(r), rozdiel.rozdiel.zakazka.rozdiel.predaj))
    expect(vety.hlavna).toMatch(/^Pridané 2 položky do konfigurátora Modul 1, \+.+€\.$/)
    expect(vety.dalsie).toEqual(['Zapnuté: Modul 2.'])
    expect(vety.preskocene).toEqual(['neznamy – konfigurátor v zákazke nie je', 'Stará – položka cenníka je archivovaná', 'Penetrácia – už v zákazke je'])
  })

  it('výmeru, ktorú zákazka nemá, pridá bez hodnoty – naviazané položky na ňu čakajú; koeficient ≠ 1 bez množstva', () => {
    const r = rozpocet()
    const v = spustiSkript(
      r,
      [
        {
          druh: 'polozky',
          modul: 'm1',
          polozky: [
            { katalogPolozkaId: ID(3), nazov: 'Silikón', pravidlo: { druh: 'vymera', kod: 'obvod', koeficient: '1' } },
            { katalogPolozkaId: ID(2), nazov: 'Stierka', pravidlo: { druh: 'vymera', kod: 'strop', koeficient: '1.1' } },
          ],
        },
      ],
      kontext(),
    )
    expect(v.operacie.filter((o) => o.typ === 'vymera.pridaj')).toEqual([
      { typ: 'vymera.pridaj', vymera: { kod: 'obvod', nazov: 'Obvod miestností', mj: 'bm', hodnota: null, vyraz: null } },
      { typ: 'vymera.pridaj', vymera: { kod: 'strop', nazov: 'Strop', mj: 'm2', hodnota: null, vyraz: null } },
    ])
    expect(v.cakajuNaVymery).toEqual([{ kod: 'obvod', nazov: 'Obvod miestností', polozky: 1 }])
    expect(v.bezMnozstva).toBe(1)
    const vety = bez(vetyVysledku(v, nazov(r), null))
    expect(vety.dalsie).toEqual(['Doplňte výmeru „Obvod miestností“ – 1 položka na ňu čaká.', '1 položka je bez množstva – doplňte ho v konfigurátore.'])
    expect(aplikujDavku(r, v.operacie).ok).toBe(true)
  })

  it('zostava s predvoleným výberom; neexistujúca zostava a cenník sa preskočia', () => {
    const r = rozpocet()
    const zostava: Zostava = {
      id: ID(50),
      modulKod: 'm1',
      nazov: 'Základ',
      popis: '',
      poradie: 1,
      aktivna: true,
      verziaRiadku: 1,
      zmenene: { kedy: '2026-11-25T00:00:00.000Z', kto: null },
      polozky: [
        { id: 'z1', katalogPolozkaId: ID(3), poradie: 1, pravidlo: { druh: 'pevne', mnozstvo: '4' }, predvolene: true, skupina: '', nazov: 'Silikón', mj: 'bm', sekcia: 'Prvá', modulKod: 'm1', aktivna: true },
        { id: 'z2', katalogPolozkaId: ID(4), poradie: 2, pravidlo: { druh: 'cennik' }, predvolene: false, skupina: '', nazov: 'Ventil', mj: 'ks', sekcia: 'Prvá', modulKod: 'm1', aktivna: true },
      ],
    }
    const v = spustiSkript(
      r,
      [
        { druh: 'zostava', modul: 'm1', zostavaId: ID(50), nazov: 'Základ' },
        { druh: 'zostava', modul: 'm1', zostavaId: ID(51), nazov: 'Zmazaná' },
        { druh: 'polozky', modul: 'm2', polozky: [{ katalogPolozkaId: ID(1), nazov: 'Penetrácia', pravidlo: { druh: 'cennik' } }] },
      ],
      kontext({ zostavy: { [ID(50)]: zostava } }),
    )
    expect(v.pridane).toEqual([{ modul: 'm1', pocet: 1 }])
    expect(v.zapnute).toEqual(['m2'])
    expect(v.preskocene.map((p) => p.dovod)).toEqual(['zostavaNeexistuje', 'mimoKonfiguratora'])
  })

  it('prirážka a texty menia iba to, čo krok hovorí; rovnaká hodnota nič', () => {
    const r = rozpocet()
    const v = spustiSkript(
      r,
      [
        { druh: 'prirazka', modul: 'm1', prirazka: '0.25' },
        { druh: 'prirazka', modul: 'm2', prirazka: '0.2' },
        { druh: 'texty', modul: 'm1', poznamky: ['Cena platí 30 dní.'], termin: { rezim: 'dohoda', od: null, do: null, text: 'cca 3 týždne' }, platby: [{ podiel: '1', udalost: 'po podpise ZoD' }] },
        { druh: 'texty', modul: 'm2', platby: [{ podiel: '0.5', udalost: 'záloha' }, { podiel: '0.5', udalost: 'po dokončení' }] },
        { druh: 'prirazka', modul: 'x', prirazka: '0.3' },
        { druh: 'texty', modul: 'x', poznamky: [] },
      ],
      kontext(),
    )
    expect(v.prirazky).toEqual([{ modul: 'm1', pred: '0.2', po: '0.25' }])
    expect(v.texty).toEqual([
      { modul: 'm1', polia: ['poznamky', 'termin'] },
      { modul: 'm2', polia: ['platby'] },
    ])
    expect(v.preskocene.map((p) => p.dovod)).toEqual(['neznamyKonfigurator', 'neznamyKonfigurator'])
    const vety = bez(vetyVysledku(v, nazov(r), null))
    expect(vety.hlavna).toBe('Prirážka Modul 1: 20 % → 25 %.')
    expect(vety.dalsie).toEqual(['Texty Modul 1: poznámky a termín.', 'Texty Modul 2: splátky.'])
    expect(bez(vetyVysledku(v, nazov(r), '12.5')).hlavna).toBe('Prirážka Modul 1: 20 % → 25 %, +12,50 €.')
    expect(bez(vetyVysledku({ ...v, prirazky: [], texty: [], zapnute: ['m2'] }, nazov(r), null)).hlavna).toBe('Zapnuté: Modul 2.')
  })

  it('nič nové → veta, že všetko už v zákazke je', () => {
    const r = rozpocet()
    const v = spustiSkript(r, [{ druh: 'polozky', modul: 'm1', polozky: [{ katalogPolozkaId: ID(1), nazov: 'Penetrácia', pravidlo: { druh: 'cennik' } }] }], kontext())
    expect(jePrazdny(v)).toBe(true)
    expect(vetyVysledku(v, nazov(r), null).hlavna).toBe('Skript nič nepridal – všetko už v zákazke je.')
  })

  it('rýchly štart definície a vložené výskyty; dlaždica s výskytom ostane', () => {
    const r = rozpocet01()
    const k = kontext({ cenniky: {}, definicie: { [DEFINICIA_01_ID]: definicia01() }, aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: { 'stavba-praca': snimka01() }, noveId: idVyskytov('s') })
    const v = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kúpeľňa', start: { druh: 'definicia', id: 'kupelna' } }], k)
    expect(v.vyskyty[0]?.pocet).toBeGreaterThan(0)
    const a = aplikujDavku(r, v.operacie)
    expect(a.ok).toBe(true)
    if (!a.ok) return
    const po = a.rozpocet
    expect(po.moduly[0]!.polozky.length).toBeGreaterThan(0)
    // druhé spustenie: dlaždice už majú výskyt → nič
    const v2 = spustiSkript(po, [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kúpeľňa', start: { druh: 'definicia', id: 'kupelna' } }], { ...k, noveId: idVyskytov('t') })
    expect(v2.operacie).toEqual([])
    expect(v2.preskocene.every((p) => p.dovod === 'dlazdicaUzMaVyskyt')).toBe(true)
    const vety = bez(vetyVysledku(v, (kod) => (kod === 'stavba-praca' ? 'Stavba – práca' : kod), '100'))
    expect(vety.hlavna).toMatch(/^Zvolen(é|ých) \d+ prác(e)? v Stavbe – práca, \+100,00 €\.$/)
    // vložené výskyty, neznámy štart, modul bez definície
    const v3 = spustiSkript(
      r,
      [
        { druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Dlažba', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'dlazba', miestnosti: { druh: 'vsetky' }, parametre: {}, mnozstvo: null }] } },
        { druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Nič', start: { druh: 'definicia', id: 'neexistuje' } },
      ],
      { ...k, noveId: idVyskytov('u') },
    )
    expect(v3.vyskyty).toEqual([{ modul: 'stavba-praca', pocet: 1 }])
    expect(v3.preskocene).toEqual([{ dovod: 'rychlyStartNeexistuje', nazov: 'Nič', modul: 'stavba-praca' }])
    const v4 = spustiSkript(rozpocet(), [{ druh: 'rychlyStart', modul: 'm1', nazov: 'X', start: { druh: 'definicia', id: 'kupelna' } }], kontext())
    expect(v4.preskocene).toEqual([{ dovod: 'bezDefinicie', nazov: 'X', modul: 'm1' }])
  })

  it('rýchly štart 03 v zákazke s inými miestnosťami: kusy podľa značiek a okien tej zákazky; zapnutá vec ostane', () => {
    const miestnosti = [
      { kod: 'a1', nazov: 'Izba', poradie: 1, dlzka: '4', sirka: '3', vyska: null, dvere: 1, okna: 2, znacky: ['izba'] },
      { kod: 'a2', nazov: 'Kúpeľňa', poradie: 2, dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'] },
      { kod: 'a3', nazov: 'Kuchyňa', poradie: 3, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna: 1, znacky: ['kuchyna'] },
    ]
    const r = rozpocet03(konfig03({ wc: [vec('w0', { a2: 2 })] }), miestnosti)
    const k = kontext({ cenniky: {}, definicie: { [DEFINICIA_03_ID]: definicia03() }, aktivneDefinicie: { zdravotechnika: DEFINICIA_03_ID }, cenyDefinicii: { zdravotechnika: snimka03() }, noveId: idVyskytov('z') })
    const v = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Kompletná', start: { druh: 'definicia', id: 'kompletna' } }], k)
    expect(v.preskocene).toEqual([{ dovod: 'dlazdicaUzMaVyskyt', nazov: 'WC závesné', modul: 'zdravotechnika' }])
    expect(v.vyskyty).toEqual([{ modul: 'zdravotechnika', pocet: 9 }])
    const a = aplikujDavku(r, v.operacie)
    if (!a.ok) throw new Error(a.chyba.sprava)
    const konfig = a.rozpocet.moduly[0]!.konfig!
    expect(konfig.dlazdice.wc!.vyskyty.map((x) => x.id)).toEqual(['w0'])
    expect(konfig.dlazdice.radiator!.vyskyty[0]!.rozmiestnenie).toEqual({ miestnosti: { a1: '1', a3: '1' }, inde: '0' })
    expect(konfig.dlazdice.drez!.vyskyty[0]!.rozmiestnenie).toEqual({ miestnosti: { a3: '1' }, inde: '0' })
    expect(a.rozpocet.moduly[0]!.polozky.find((p) => p.predmet.startsWith('Montáž vykurovacieho telesa –'))?.predmet).toBe('Montáž vykurovacieho telesa – Izba, Kuchyňa')
  })

  it('zákazka bez miestností – práce počkajú na miestnosti', () => {
    const r = { ...rozpocet01(), miestnosti: [] }
    const k = kontext({ cenniky: {}, definicie: { [DEFINICIA_01_ID]: definicia01() }, aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: {}, noveId: idVyskytov('s') })
    const v = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'D', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'dlazba', miestnosti: null, parametre: {}, mnozstvo: null }] } }], k)
    expect(v.bezMiestnosti).toBe(true)
    expect([v.veciInde, v.bezMiesta]).toEqual([null, []])
    // kolo k20 (A3): veta nesľubuje, že práce dostanú množstvo samy
    expect(bez(vetyVysledku(v, (x) => x, null)).dalsie).toContain('Práce sú zatiaľ bez miestností – po doplnení miestností ich v konfigurátore priraďte.')
  })

  it('zákazka bez miestností – veci sú pod „Inde“, radiátor podľa návrhu sa nepridá (veta povie prečo); práce 01 ako doteraz', () => {
    const r = rozpocet03(konfig03({}), [])
    const k = kontext({ cenniky: {}, definicie: { [DEFINICIA_03_ID]: definicia03() }, aktivneDefinicie: { zdravotechnika: DEFINICIA_03_ID }, cenyDefinicii: { zdravotechnika: snimka03() }, noveId: idVyskytov('z') })
    const v = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Kompletná', start: { druh: 'definicia', id: 'kompletna' } }], k)
    // Rozvody a Pomocný materiál nie sú veci a nečakajú na miestnosti (vypínač, kusy) – veta o prácach by bola nepravdivá
    expect([v.bezMiestnosti, v.veciInde, v.bezMiesta]).toEqual([false, 'Inde', [{ nazov: 'Radiátor', modul: 'zdravotechnika', miesto: 'sOknom' }]])
    expect(v.preskocene).toEqual([])
    const vety = bez(vetyVysledku(v, (x) => x, null)).dalsie
    expect(vety).toContain('Veci sú pod „Inde“, kým zákazka nemá miestnosti – potom ich v konfigurátore presuniete.')
    expect(vety).toContain('Nepridané: Radiátor – zákazka nemá miestnosť s oknom.')
    expect(vety).not.toContain('Práce sú zatiaľ bez miestností – po doplnení miestností ich v konfigurátore priraďte.')
    // iba radiátory: nič sa nepridá, veta povie prečo
    const iba = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Radiátory', start: { druh: 'definicia', id: 'radiatory' } }], k)
    expect([iba.operacie, iba.bezMiestnosti, iba.veciInde]).toEqual([[], false, null])
    expect(vetyVysledku(iba, (x) => x, null)).toMatchObject({ hlavna: 'Skript nič nepridal – všetko už v zákazke je.', dalsie: ['Nepridané: Radiátor – zákazka nemá miestnosť s oknom.'] })
  })

  it('neaplikovateľná operácia → ChybaSkriptu', () => {
    const r = rozpocet()
    const zly = { ...kontext(), noveId: () => 's1' }
    expect(() => spustiSkript(r, [{ druh: 'polozky', modul: 'm1', polozky: [{ katalogPolozkaId: ID(2), nazov: 'Stierka', pravidlo: { druh: 'cennik' } }] }], zly)).toThrow(ChybaSkriptu)
  })
})

describe('texty', () => {
  it('vety krokov a pomocné texty', () => {
    const n = (k: string) => ({ a: 'Stavba – práca', b: 'Batérie a sanita' })[k] ?? k
    expect(vetaKroku({ druh: 'konfiguratory', kody: ['a', 'b'] }, n)).toBe('Zapnúť konfigurátory: Stavba – práca a Batérie a sanita')
    expect(vetaKroku({ druh: 'konfiguratory', kody: ['a'] }, n)).toBe('Zapnúť konfigurátor: Stavba – práca')
    expect(vetaKroku({ druh: 'zostava', modul: 'a', zostavaId: ID(1), nazov: 'Z' }, n)).toBe('Pridať zostavu „Z“ do Stavby – práca')
    expect(bez(vetaKroku({ druh: 'polozky', modul: 'a', polozky: Array.from({ length: 12 }, (_, i) => ({ katalogPolozkaId: ID(i), nazov: '', pravidlo: { druh: 'cennik' as const } })) }, n))).toBe(
      'Pridať 12 položiek do Stavby – práca',
    )
    expect(vetaKroku({ druh: 'rychlyStart', modul: 'a', nazov: 'Kúpeľňa', start: { druh: 'definicia', id: 'kupelna' } }, n)).toBe('Rýchly štart „Kúpeľňa“ v Stavbe – práca')
    expect(bez(vetaKroku({ druh: 'rychlyStart', modul: 'a', nazov: 'X', start: { druh: 'vyskyty', vyskyty: [{ dlazdica: 'd', miestnosti: null, parametre: {}, mnozstvo: null }] } }, n))).toBe('Zvoliť 1 prácu v Stavbe – práca')
    expect(bez(vetaKroku({ druh: 'prirazka', modul: 'b', prirazka: '0.125' }, n))).toBe('Prirážka Batérie a sanita: 12,5 %')
    expect(vetaKroku({ druh: 'texty', modul: 'b', poznamky: [], platby: [] }, n)).toBe('Texty Batérie a sanita: poznámky a splátky')
    expect(bez(percenta('0.25'))).toBe('25 %')
    expect(zoznam([])).toBe('')
    expect(zoznam(['A', 'B', 'C'])).toBe('A, B a C')
    expect(bez(textPreskocenych(2))).toBe('2 veci sa preskočili')
    for (const d of ['mimoKonfiguratora', 'zostavaNeexistuje', 'bezDefinicie', 'rychlyStartNeexistuje', 'dlazdicaUzMaVyskyt'] as const) expect(textDovodu(d).length).toBeGreaterThan(5)
  })
})

describe('skript zo zákazky a z návrhu AI', () => {
  it('zapnuté konfigurátory, položky z cenníka, prirážka a texty iné než predvolené', () => {
    const r = rozpocet()
    const m1 = r.moduly[0]!
    const zak: Rozpocet = {
      ...r,
      moduly: [
        {
          ...m1,
          prirazka: '0.3',
          poznamky: ['Iná poznámka'],
          polozky: [
            ...m1.polozky,
            novaPolozka({ id: 'a1', sekciaId: 's1', poradie: 20, predmet: 'Stierka', katalogPolozkaId: ID(2), vazba: 'a', mnozstvo: null }),
            novaPolozka({ id: 'a2', sekciaId: 's1', poradie: 21, predmet: 'Stierka 2', katalogPolozkaId: ID(2) }),
            novaPolozka({ id: 'a3', sekciaId: 's1', poradie: 22, predmet: 'Ventil', katalogPolozkaId: ID(4), mnozstvo: null }),
          ],
        },
        r.moduly[1]!,
      ],
    }
    const n = skriptZoZakazky(zak, {
      cenniky: { m1: new Map([ID(1), ID(2), ID(4)].map((id) => [id, { nazov: `C${id.slice(-1)}` }])) },
      predvolene: {
        m1: { prirazka: '0.2', poznamky: [], termin: { rezim: 'dohoda', od: null, do: null, text: '' }, platby: [{ podiel: '1', udalost: 'po podpise ZoD' }] },
      },
      definicie: {},
    })
    expect(n.kroky).toEqual([
      { druh: 'konfiguratory', kody: ['m1'] },
      {
        druh: 'polozky',
        modul: 'm1',
        polozky: [
          { katalogPolozkaId: ID(1), nazov: 'C1', pravidlo: { druh: 'pevne', mnozstvo: '2' } },
          { katalogPolozkaId: ID(2), nazov: 'C2', pravidlo: { druh: 'vymera', kod: 'a', koeficient: '1' } },
          { katalogPolozkaId: ID(4), nazov: 'C4', pravidlo: { druh: 'cennik' } },
        ],
      },
      { druh: 'prirazka', modul: 'm1', prirazka: '0.3' },
      { druh: 'texty', modul: 'm1', poznamky: ['Iná poznámka'] },
    ])
    expect(n.nezahrnute).toEqual([{ modul: 'm1', mimoCennika: 4, opakovane: 1, vlastne: 0, upravy: 0 }])
  })

  it('voľby dynamického konfigurátora ako vložené výskyty bez konkrétnych miestností', () => {
    const r = rozpocet01()
    const k = kontext({ cenniky: {}, definicie: { [DEFINICIA_01_ID]: definicia01() }, aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: { 'stavba-praca': snimka01() }, noveId: idVyskytov('s') })
    const v = spustiSkript(r, [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kúpeľňa', start: { druh: 'definicia', id: 'kupelna' } }], k)
    const a = aplikujDavku(r, v.operacie)
    if (!a.ok) throw new Error(a.chyba.sprava)
    const n = skriptZoZakazky(a.rozpocet, { cenniky: {}, predvolene: {}, definicie: { [DEFINICIA_01_ID]: definicia01() } })
    const krok = n.kroky.find((x) => x.druh === 'rychlyStart')
    expect(krok?.druh === 'rychlyStart' && krok.start.druh === 'vyskyty' && krok.start.vyskyty.length).toBeGreaterThan(0)
    // znova spustený v novej zákazke dá tie isté dlaždice
    const v2 = spustiSkript(rozpocet01(), n.kroky, { ...k, noveId: idVyskytov('z') })
    expect(v2.vyskyty).toEqual(v.vyskyty)
  })

  it('výber miestností podľa značiek', () => {
    const m = rozpocet01().miestnosti
    expect(vyberZMiestnosti(m.map((x) => x.kod), m)).toEqual({ druh: 'vsetky' })
    expect(vyberZMiestnosti([], m)).toBeNull()
    expect(vyberZMiestnosti(['neznama'], m)).toBeNull()
    const kupelne = m.filter((x) => x.znacky.includes('kupelna')).map((x) => x.kod)
    expect(vyberZMiestnosti(kupelne, m)).toEqual({ druh: 'soZnackou', znacky: ['kupelna'] })
    // viac značiek: Kuchyňa + Kúpeľňa + WC = mokré alebo kuchyňa (čo najmenej značiek, najprv tá, čo pokryje viac)
    expect(vyberZMiestnosti(['m2', 'm5', 'm6'], m)).toEqual({ druh: 'soZnackou', znacky: ['mokra', 'kuchyna'] })
    // návrh AI z príkazu: iba jedna značka (viac značiek ani doplnok nie)
    expect(vyberZMiestnosti(kupelne, m, { ibaJednaZnacka: true })).toEqual({ druh: 'soZnackou', znacky: ['kupelna'] })
    expect(vyberZMiestnosti(['m2', 'm5', 'm6'], m, { ibaJednaZnacka: true })).toBeNull()
    // doplnok: obytné miestnosti a chodba = všetko okrem mokrých a kuchyne (Chodba značku nemá)
    expect(vyberZMiestnosti(['m1', 'm3', 'm4', 'm7'], m)).toEqual({ druh: 'bezZnaciek', znacky: ['mokra', 'kuchyna'] })
    // ručný výber, ktorý značky nevymedzia (Obývačka a Spálňa; Detská izba má tú istú značku) → predvolené miestnosti
    expect(vyberZMiestnosti(['m1', 'm3'], m)).toBeNull()
  })

  it('Kompletná rekonštrukcia → skript → pri rovnakých miestnostiach tie isté riadky; ručne vybrané miestnosti sa priznajú', () => {
    const D = { [DEFINICIA_01_ID]: definicia01() }
    const k = kontext({ cenniky: {}, definicie: D, aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: { 'stavba-praca': snimka01() }, noveId: idVyskytov('s') })
    const po = (r: Rozpocet, kroky: KrokSkriptu[], kontextSpustenia: KontextSpustenia) => {
      const a = aplikujDavku(r, spustiSkript(r, kroky, kontextSpustenia).operacie)
      if (!a.ok) throw new Error(a.chyba.sprava)
      return a.rozpocet
    }
    const stavba = (r: Rozpocet) => r.moduly.find((x) => x.kod === 'stavba-praca') as Rozpocet['moduly'][number]
    const riadky = (r: Rozpocet) => stavba(r).polozky.map((p) => [p.predmet, p.mnozstvo, p.mj])
    const zdroj = po(rozpocet01(), [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kompletná rekonštrukcia', start: { druh: 'definicia', id: 'kompletna' } }], k)
    const n = skriptZoZakazky(zdroj, { cenniky: {}, predvolene: {}, definicie: D })
    expect(n.nezahrnute).toEqual([])
    const krok = n.kroky.find((x) => x.druh === 'rychlyStart')
    // dlažba v Kuchyni, Kúpeľni a WC: predvolené miestnosti dlaždice sú iba mokré – skript si pamätá značky
    expect(krok?.druh === 'rychlyStart' && krok.start.druh === 'vyskyty' && krok.start.vyskyty.find((x) => x.dlazdica === 'dlazba')?.miestnosti).toEqual({
      druh: 'soZnackou',
      znacky: ['mokra', 'kuchyna'],
    })
    const ciel = po(rozpocet01(), n.kroky, { ...k, noveId: idVyskytov('z') })
    expect(riadky(ciel).length).toBeGreaterThan(20)
    expect(riadky(ciel)).toEqual(riadky(zdroj))

    // ručne vybrané miestnosti (Obývačka a Spálňa) značky nevymedzia → skript dá predvolené a veta to povie
    const konfig = stavba(zdroj).konfig as NonNullable<Rozpocet['moduly'][number]['konfig']>
    const dlazba = konfig.dlazdice.dlazba as NonNullable<(typeof konfig.dlazdice)[string]>
    const upraveny = { ...konfig, dlazdice: { ...konfig.dlazdice, dlazba: { ...dlazba, vyskyty: dlazba.vyskyty.map((v) => ({ ...v, miestnosti: ['m1', 'm3'] })) } } }
    const rucne: Rozpocet = { ...zdroj, moduly: zdroj.moduly.map((x) => (x.kod === 'stavba-praca' ? { ...x, konfig: upraveny } : x)) }
    expect(skriptZoZakazky(rucne, { cenniky: {}, predvolene: {}, definicie: D }).nezahrnute).toEqual([{ modul: 'stavba-praca', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 1 }])
    // vypnutá súčasť alebo vlastné množstvo práce = tiež ručná úprava
    const prvy = Object.entries(konfig.dlazdice).find(([, s]) => s.vyskyty.length > 0) as [string, (typeof konfig.dlazdice)[string]]
    const sMnozstvom = { ...konfig, dlazdice: { ...konfig.dlazdice, [prvy[0]]: { ...prvy[1], vyskyty: prvy[1].vyskyty.map((v) => ({ ...v, vlastne: '3' })) } } }
    const r2: Rozpocet = { ...zdroj, moduly: zdroj.moduly.map((x) => (x.kod === 'stavba-praca' ? { ...x, konfig: sMnozstvom } : x)) }
    expect(skriptZoZakazky(r2, { cenniky: {}, predvolene: {}, definicie: D }).nezahrnute).toEqual([{ modul: 'stavba-praca', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: prvy[1].vyskyty.length }])
  })

  it('kroky z prijatého návrhu AI', () => {
    expect(
      krokyZOperacii([
        { typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: true } },
        { typ: 'sekcia.pridaj', modul: 'podlaha', sekcia: { id: 'x', nazov: 'X' } },
        { typ: 'polozka.pridaj', modul: 'podlaha', sekciaId: 'x', polozka: novaPolozka({ id: 'q', predmet: 'Lišta', katalogPolozkaId: ID(7), mnozstvo: '5' }) },
        { typ: 'polozka.pridaj', modul: 'podlaha', sekciaId: 'x', polozka: novaPolozka({ id: 'q2', predmet: 'Lišta', katalogPolozkaId: ID(7) }) },
        { typ: 'modul.uprav', modul: 'podlaha', zmeny: { prirazka: '0.3', poznamky: ['A'] } },
      ] as never),
    ).toEqual([
      { druh: 'konfiguratory', kody: ['podlaha'] },
      { druh: 'polozky', modul: 'podlaha', polozky: [{ katalogPolozkaId: ID(7), nazov: 'Lišta', pravidlo: { druh: 'pevne', mnozstvo: '5' } }] },
      { druh: 'prirazka', modul: 'podlaha', prirazka: '0.3' },
      { druh: 'texty', modul: 'podlaha', poznamky: ['A'] },
    ])
    expect(krokyZOperacii([{ typ: 'polozka.pridaj', modul: 'p', sekciaId: 'x', polozka: novaPolozka({ id: 'q', vazba: 'a', katalogPolozkaId: ID(7) }) }] as never)).toEqual([
      { druh: 'polozky', modul: 'p', polozky: [{ katalogPolozkaId: ID(7), nazov: 'Položka', pravidlo: { druh: 'vymera', kod: 'a', koeficient: '1' } }] },
    ])
    expect(krokyZOperacii([{ typ: 'polozka.pridaj', modul: 'p', sekciaId: 'x', polozka: novaPolozka({ id: 'q', mnozstvo: null, katalogPolozkaId: ID(7) }) }] as never)?.[0]).toMatchObject({ polozky: [{ pravidlo: { druh: 'cennik' } }] })
    expect(krokyZOperacii([{ typ: 'polozka.pridaj', modul: 'p', sekciaId: 'x', polozka: novaPolozka({ id: 'q' }) }] as never)).toBeNull()
    expect(krokyZOperacii([{ typ: 'polozka.uprav', modul: 'p', id: 'q', zmeny: { nakupMj: '1' } }] as never)).toBeNull()
    expect(krokyZOperacii([{ typ: 'modul.uprav', modul: 'p', zmeny: { zapnuty: false } }])).toBeNull()
    expect(krokyZOperacii([])).toBeNull()
  })
})

describe('„Uložiť ako skript“ z návrhu AI s prácami dynamického konfigurátora (kolo k11)', () => {
  const DEF = definicia01()
  const DEFINICIE = { [DEFINICIA_01_ID]: DEF }
  /** návrh prác nad rozpočtom (ako nástroj navrhni_prace): voľby z pridajPrace + zosúladenie */
  const navrhPrac = (r: Rozpocet, prace: Parameters<typeof pridajPrace>[2], predpona = 'v') => {
    const m = r.moduly.find((x) => x.kod === 'stavba-praca')!
    const k = { definicia: DEF, miestnosti: r.miestnosti, vypocet: r.vypocetMiestnosti, noveId: idVyskytov(predpona) }
    const konfig = pridajPrace(k, m.konfig ?? prazdnyKonfig(), prace).konfig
    return operacieKonfiguratora(r, DEFINICIE, { modul: 'stavba-praca', konfig }, idVyskytov(`r${predpona}`), { ceny: snimka01() })
  }
  const kontextSkriptu = () => kontext({ cenniky: {}, definicie: DEFINICIE, aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID }, cenyDefinicii: { 'stavba-praca': snimka01() }, noveId: idVyskytov('z') })
  const vyskytyBezId = (r: Rozpocet) =>
    Object.fromEntries(Object.entries(r.moduly[0]!.konfig!.dlazdice).map(([id, x]) => [id, x.vyskyty.map((v) => ({ ...v, id: null, miestnosti: [...v.miestnosti].sort() }))]))

  it('nové dlaždice bez straty → krok rychlyStart s vloženými výskytmi; skript v inej zákazke vyrobí to isté', () => {
    const r = rozpocet01(prazdnyKonfig())
    const ops = navrhPrac(r, [{ dlazdica: 'malba', miestnosti: 'vsetky', volby: { farba: 'biela' } }, { dlazdica: 'obklad' }, { dlazdica: 'intDvere', kusy: '3' }])
    const kroky = krokyZOperacii(ops, { rozpocet: r, definicie: DEFINICIE })
    expect(kroky).toEqual([
      {
        druh: 'rychlyStart',
        modul: 'stavba-praca',
        nazov: 'Stavba – práca',
        start: {
          druh: 'vyskyty',
          vyskyty: [
            expect.objectContaining({ dlazdica: 'malba', miestnosti: { druh: 'vsetky' }, parametre: expect.objectContaining({ farba: 'biela' }) }),
            expect.objectContaining({ dlazdica: 'obklad', miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] }, mnozstvo: null }),
            expect.objectContaining({ dlazdica: 'intDvere', miestnosti: null, mnozstvo: { druh: 'pevne', hodnota: '3' } }),
          ],
        },
      },
    ])
    expect(dokumentSkriptuSchema.safeParse({ kroky }).success).toBe(true)
    // skript nad tou istou zákazkou pred návrhom = tie isté výskyty ako prijatý návrh
    const a = aplikujDavku(r, ops)
    if (!a.ok) throw new Error(a.chyba.sprava)
    const v = spustiSkript(r, kroky!, kontextSkriptu())
    const b = aplikujDavku(r, v.operacie)
    if (!b.ok) throw new Error(b.chyba.sprava)
    expect(vyskytyBezId(b.rozpocet)).toEqual(vyskytyBezId(a.rozpocet))
  })

  it('nevyjadriteľné bez straty → null (tlačidlo sa neukáže)', () => {
    const r = rozpocet01(prazdnyKonfig())
    const k = { rozpocet: r, definicie: DEFINICIE }
    // konkrétne miestnosti, ktoré iná zákazka mať nebude (výber bez kódov by vyšiel inak)
    expect(krokyZOperacii(navrhPrac(r, [{ dlazdica: 'malba', miestnosti: ['Obývačka', 'Spálňa'] }]), k)).toBeNull()
    // ani v zákazke s jednou kúpeľňou: Obývačka a Spálňa sú tam „bez mokrých“ (skript zo zákazky to tak povie), ale
    // skript s frázou príkazu by v inej zákazke vymaľoval aj kuchyňu a chodbu
    const tri = { ...r, miestnosti: r.miestnosti.filter((x) => ['Obývačka', 'Spálňa', 'Kúpeľňa'].includes(x.nazov)) }
    const kody = tri.miestnosti.filter((x) => x.nazov !== 'Kúpeľňa').map((x) => x.kod)
    expect(vyberZMiestnosti(kody, tri.miestnosti)).toEqual({ druh: 'bezZnaciek', znacky: ['mokra'] })
    expect(vyberZMiestnosti(kody, tri.miestnosti, { ibaJednaZnacka: true })).toBeNull()
    expect(krokyZOperacii(navrhPrac(tri, [{ dlazdica: 'malba', miestnosti: ['Obývačka', 'Spálňa'] }]), { rozpocet: tri, definicie: DEFINICIE })).toBeNull()
    // rozmer a vlastné množstvo štart skriptu nenesie; súčasť tiež nie
    expect(krokyZOperacii(navrhPrac(r, [{ dlazdica: 'priecky', rozmer: { dlzka: '5' } }]), k)).toBeNull()
    expect(krokyZOperacii(navrhPrac(r, [{ dlazdica: 'jolly', mnozstvo: '6' }]), k)).toBeNull()
    expect(krokyZOperacii(navrhPrac(r, [{ dlazdica: 'dlazba', sucasti: { sokel: true } }]), k)).toBeNull()
    // ďalší výskyt zapnutej dlaždice – skript zapnutú dlaždicu preskočí
    const a = aplikujDavku(r, navrhPrac(r, [{ dlazdica: 'malba' }]))
    if (!a.ok) throw new Error(a.chyba.sprava)
    expect(krokyZOperacii(navrhPrac(a.rozpocet, [{ dlazdica: 'malba', miestnosti: 'vsetky', volby: { farba: 'far' } }], 'w'), { rozpocet: a.rozpocet, definicie: DEFINICIE })).toBeNull()
    // nová miestnosť v tom istom návrhu, bez stavu pred návrhom, neznáma definícia, nič nové
    const ops = navrhPrac(r, [{ dlazdica: 'malba', miestnosti: 'vsetky' }])
    expect(krokyZOperacii([{ typ: 'miestnost.pridaj', miestnost: { kod: 'm9', nazov: 'X', dlzka: '2', sirka: '2', vyska: null, dvere: 1, okna: 0, znacky: [] } }, ...ops], k)).toBeNull()
    expect(krokyZOperacii(ops)).toBeNull()
    expect(krokyZOperacii(ops, { rozpocet: r, definicie: {} })).toBeNull()
    const konfigOp = ops.find((o) => o.typ === 'konfig.nastav')!
    expect(krokyZOperacii([{ ...konfigOp, konfig: r.moduly[0]!.konfig } as never], k)).toBeNull()
    expect(krokyZOperacii([{ ...konfigOp, konfig: null } as never], k)).toBeNull()
    // zmena existujúcej dlaždice, vlastná práca alebo prepis ceny, iná revízia, odobratá dlaždica
    const s = a.rozpocet.moduly[0]!.konfig!
    const zmen = (x: Partial<typeof s>) => krokyZOperacii([{ typ: 'konfig.nastav', modul: 'stavba-praca', konfig: { ...s, ...x } } as never], { rozpocet: a.rozpocet, definicie: DEFINICIE })
    expect(zmen({ dlazdice: { ...s.dlazdice, malba: { ...s.dlazdice.malba!, zapnuta: false } } })).toBeNull()
    expect(zmen({ prepisyCien: { malba: { predajMj: '5', nakupMj: null } } })).toBeNull()
    expect(zmen({ definiciaId: 'ina' })).toBeNull()
    expect(zmen({ dlazdice: {} })).toBeNull()
    expect(zmen({ dlazdice: { ...s.dlazdice, zakryvanie: { zapnuta: false, vyskyty: s.dlazdice.malba!.vyskyty } } })).toBeNull()
    expect(zmen({ dlazdice: { ...s.dlazdice, zakryvanie: { zapnuta: true, vyskyty: [] } } })).toBeNull()
  })
})

describe('zvyčajne aj v Skladaní', () => {
  const pravidlo: PravidloZvycajne = { id: 'r1', modul: 'm1', akId: ID(1), akNazov: 'Penetrácia', pridatId: ID(3), pridatNazov: 'Silikón', pravidlo: { druh: 'pevne', mnozstvo: '2' }, pocet: 5, z: 6 }
  it('riadok, keď A je a B nie; Pridať jednou dávkou', () => {
    const r = rozpocet()
    const m1 = r.moduly[0]!
    expect(vyhodnotZvycajne(m1, [pravidlo, { ...pravidlo, id: 'r2', modul: 'm2' }])).toEqual([
      { pravidloId: 'r1', pridatNazov: 'Silikón', text: 'K ‚Penetrácia‘ zvyčajne pridávate ‚Silikón‘ (v 5 zo 6 ponúk).' },
    ])
    const v = pridanieZvycajne(r, pravidlo, cennik([PENETRACIA, SILIKON]), { bezneVymery: [], noveId: () => 'nova' })
    expect(v.pridane).toEqual([{ modul: 'm1', pocet: 1 }])
    const a = aplikujDavku(r, v.operacie)
    if (!a.ok) throw new Error(a.chyba.sprava)
    expect(vyhodnotZvycajne(a.rozpocet.moduly[0]!, [pravidlo])).toEqual([])
  })
})
