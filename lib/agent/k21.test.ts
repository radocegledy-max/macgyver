/**
 * Kolo k21 (balík B3, docs/KOLO-K21.md §4) – agent: príklad karty z plôch práce iba s miestnosťou, kde to pôjde (C2),
 * po zmene obkladu na mozaiku veta o práci, ktorá v Stavbe – práca ostala (B13), materiál a výrobky ako „položky“ v kroku
 * skriptu a vo výsledku (C12), Čitateľ v odoslanej verzii a názov skriptu (C5, C6).
 */
import { describe, expect, it } from 'vitest'

import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu, pridajKartyZPrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { definicia01, idVyskytov } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia05, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import { definicia09, ine09, konfig01Kupelna, miestnosti09, prazdnyKonfig09 } from '@/lib/testy/sanita'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { prikladPrace, rezimAgenta, vetaBezPrava, vetaZakazane, VETA_SKRIPTU_BEZ_PRAVA } from '@/components/agent/pohlad'
import { MODULY } from '@/lib/moduly'
import { vetaIbaNaCitanie } from '@/lib/pohlady/vyber'
import { vetaIbaNaCitanieVymer } from '@/lib/pohlady/vymery'
import { TEXTY } from '@/lib/store/texty'
import type { KrokSkriptu } from './kroky'
import { cielePrechodov, prikladyObrazovky } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'
import { druhDlazdice, jePolozkaVZakazke, vetaKroku, vetyVysledku } from './texty'
import { zmenyPrikazu, zmenZPrikazu } from './upravy'
import type { VysledokSpustenia } from './spustenie'

const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
const NB = /[  ]/g
const t = (x: string) => x.replace(NB, ' ')

/** Kontext panela v Skladaní 09 – ako `kontextPrikazu` v `AgentKontext`; `zdroj` = stav zdroja plôch (akcia obrazovky). */
function sk(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[], zdroj?: Pick<KontextAkcie, 'zdroje' | 'ine' | 'vypocet'>): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: ['Obývačka', 'Kuchyňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(definicia, konfig, null, miestnosti, zdroj),
    miestnostiZakazky: [...miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: KOD_09,
    zmeny: zmenyPrikazu(definicia, konfig),
  }
}

describe('C2 – príklad karty z plôch práce iba s miestnosťou, kde má zdroj plochu', () => {
  const M = miestnosti09()
  const d = definicia09()
  const ine = ine09(konfig01Kupelna(M))
  const k: KontextAkcie = { definicia: d, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ine }

  it('09 s 01 „Kúpeľňa“ (dlažba Kúpeľňa a WC): príklad menuje miestnosť s plochou dlažby a po ťuknutí niečo pridá', () => {
    const kontext = sk(d, prazdnyKonfig09(), M, { ine, vypocet: V })
    const priklad = prikladPrace(kontext.dlazdice ?? [], kontext)
    expect(priklad).toMatch(/^pridaj .+ do miestnosti (Kúpeľňa|WC)$/)
    const r = rozpoznajPrikaz(priklad as string, kontext)
    expect(r.druh).toBe('dlazdice')
    const karty = r.druh === 'dlazdice' ? (r.karty ?? []) : []
    const v = pridajKartyZPrikazu(k, prazdnyKonfig09(), karty)
    expect(v.karty.map((x) => x.bezPlochy ?? null)).toEqual([null])
    expect(v.karty[0]?.pridane.length).toBeGreaterThan(0)
  })

  it('príklad „zapni podlahy“ v Skladaní 05 (vlastná dlaždica Podlaha – pýtal by sa na miestnosti) sa nahradí zapnutím iného konfigurátora', () => {
    const d5 = definicia05()
    const k5: KontextPrikazu = { ...sk(d5, prazdnyKonfig05(), M), otvoreny: 'podlaha', konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.kod !== 'okna' })) }
    expect(rozpoznajPrikaz('zapni podlahy', k5).druh).toBe('dlazdice')
    expect(prikladyObrazovky('skladanie', { rola: 'rozpoctar', vZakazke: true, prikaz: k5 })).toContain('zapni okná')
    expect(prikladyObrazovky('skladanie', { rola: 'rozpoctar', vZakazke: true, prikaz: k5 })).not.toContain('zapni podlahy')
  })

  it('bez stavu zdroja (alebo bez plochy) sa príklad s kartou z plôch vynechá – nie „pridaj … do miestnosti Obývačka“', () => {
    const bez = sk(d, prazdnyKonfig09(), M)
    expect(prikladPrace(bez.dlazdice ?? [], bez) ?? '').not.toMatch(/do miestnosti Obývačka$/)
    const prazdne = ine09(null)
    const nic = sk(d, prazdnyKonfig09(), M, { ine: prazdne, vypocet: V })
    expect(nic.dlazdice?.find((x) => x.plochy)?.karty?.volby.every((v) => v.volne?.length === 0)).toBe(true)
  })
})

describe('B13 – „zmeň obklad na mozaiku“ povie, ktorá práca v Stavbe – práca ostala', () => {
  const M = miestnosti09()
  const d = definicia09()
  const ine = ine09(konfig01Kupelna(M))
  const k: KontextAkcie = { definicia: d, miestnosti: M, vypocet: V, noveId: idVyskytov('n'), ine }

  it('karta obkladu → mozaika: veta zmeny šípkou (C3) a za ňou práca zdroja jej riadkom', () => {
    // obklad z plôch 01 – karta ako po páse „Pridať to isté“
    const kontext = sk(d, prazdnyKonfig09(), M, { ine, vypocet: V })
    const obklad = kontext.dlazdice?.find((x) => x.plochy && x.krokPrepojenia !== undefined && /obklad/i.test(x.nazov))
    expect(obklad).toBeDefined()
    const volba = obklad?.karty?.volby.find((v) => (v.volne?.length ?? 0) > 0)
    expect(volba).toBeDefined()
    const pridane = pridajKartyZPrikazu(k, prazdnyKonfig09(), [{ id: obklad!.id, volba: volba!.id, predvolena: false, miestnosti: null, cast: 'obklad' }])
    const mozaika = obklad?.karty?.volby.find((v) => /mozaik/i.test(v.nazov))
    expect(mozaika).toBeDefined()
    const r = rozpoznajPrikaz(`zmeň ${volba!.kratko ?? volba!.nazov} na ${mozaika!.kratko ?? mozaika!.nazov}`, sk(d, pridane.konfig, M, { ine, vypocet: V }))
    expect(r.druh).toBe('zmenit')
    if (r.druh !== 'zmenit') return
    const v = zmenZPrikazu(k, pridane.konfig, r)
    expect(v.vety.length).toBe(2)
    expect(t(v.vety[0] as string)).toContain(' → ')
    expect(t(v.vety[1] as string)).toMatch(/^V Stavbe – práca ostáva „.+“ – ak sa má zmeniť aj práca, zmeňte ju tam\.$/)
  })
})

describe('C12 – materiál a výrobky ako „položky“ (podľa tvaru definície)', () => {
  it('druhDlazdice: 01 a 03 práce a veci, 02 (materiál k práci) a 05 (údaje výrobku) položky', () => {
    const druhy = (def: DefiniciaKonfiguratora) => [...new Set(def.kroky.flatMap((k) => k.dlazdice).map((x) => druhDlazdice(def, x)))].sort()
    expect(druhy(definicia01())).toEqual(['praca'])
    expect(druhy(definicia03())).toEqual(['praca', 'vec'])
    expect(druhy(definicia02())).toEqual(['polozka'])
    expect(druhy(definicia05())).toEqual(['polozka'])
  })

  it('krok skriptu a výsledok spustenia: „Zvoliť 10 položiek v Stavbe – materiál“, „Zvolené 4 položky …“', () => {
    const vyskyty = (n: number) => Array.from({ length: n }, (_, i) => ({ dlazdica: `d${i}`, miestnosti: null, parametre: {}, mnozstvo: null }))
    const krok: KrokSkriptu = { druh: 'rychlyStart', modul: 'stavba-material', nazov: '', start: { druh: 'vyskyty', vyskyty: vyskyty(10) } } as KrokSkriptu
    const nazov = (kod: string) => MODULY.find((m) => m.kod === kod)?.nazov ?? kod
    expect(t(vetaKroku(krok, nazov, () => false, () => true))).toBe('Zvoliť 10 položiek v Stavbe – materiál')
    expect(t(vetaKroku(krok, nazov, (_, dl) => dl === 'd0', (_, dl) => dl !== 'd1'))).toBe('Zvoliť 1 prácu, 8 položiek a 1 vec v Stavbe – materiál')
    // bez príznaku ako doteraz
    expect(t(vetaKroku(krok, nazov))).toBe('Zvoliť 10 prác v Stavbe – materiál')
    const v: VysledokSpustenia = { operacie: [{ typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: true } }], pridane: [], zapnute: [], vyskyty: [{ modul: 'podlaha', pocet: 4 }], polozky: 4, prirazky: [], texty: [], cakajuNaVymery: [], bezMnozstva: 0, bezMiestnosti: false, veciInde: null, bezMiesta: [], preskocene: [] }
    expect(t(vetyVysledku(v, nazov, '120.5').hlavna)).toBe('Zvolené 4 položky v konfigurátore Podlaha, +120,50 €.')
    expect(t(vetyVysledku({ ...v, pridane: [{ modul: 'podlaha', pocet: 2 }] }, nazov, null).hlavna)).toBe('Pridaných 6 položiek do konfigurátora Podlaha.')
  })

  it('jePolozkaVZakazke: definícia modulu zákazky (pripnutá, inak aktívna)', () => {
    const d5 = definicia05()
    const je = jePolozkaVZakazke([{ kod: 'podlaha', konfig: { definiciaId: 'x' } }], { definicie: { x: d5 }, aktivne: {} })
    const dl = d5.kroky[0]!.dlazdice[0]!
    expect([je('podlaha', dl.id), je('podlaha', 'neznama'), je('stavba-praca', 'malba')]).toEqual([true, false, false])
  })
})

describe('C5, C6 – Čitateľ', () => {
  it('odoslaná verzia: Čitateľ dostane vety o prístupe len na čítanie, nie „vytvorte novú verziu“; rozpočtár ako doteraz', () => {
    expect(rezimAgenta('zamknute', 'citatel')).toBe('iba-citanie')
    expect(rezimAgenta('zamknute', 'rozpoctar')).toBe('zamknute')
    // fáza C k22 (ako pás B3 A2 `TEXTY.staraCitanie`): Čitateľ ani v staršej neodoslanej verzii nedostane „Zmeny robte
    // v poslednej verzii“ – vety o prístupe len na čítanie
    expect(rezimAgenta('stara', 'citatel')).toBe('iba-citanie')
    expect(rezimAgenta('stara', 'rozpoctar')).toBe('stara')
    expect(vetaBezPrava(rezimAgenta('zamknute', 'citatel'), false)).not.toMatch(/novú verziu/)
    expect(vetaZakazane(rezimAgenta('zamknute', 'citatel'))).toBe('Zákazku nemením – máte prístup len na čítanie.')
    expect(vetaZakazane(rezimAgenta('zamknute', 'admin'))).toMatch(/Vytvorte novú verziu/)
  })

  it('Výmery, výber konfigurátorov a stav ukladania: Čitateľ v odoslanej verzii bez „Zmeny urobte v novej verzii“', () => {
    expect(vetaIbaNaCitanieVymer('zamknute', true)).toBe('Táto verzia je odoslaná. Máte prístup iba na čítanie – výmery nemôžete meniť.')
    expect(vetaIbaNaCitanieVymer('zamknute')).toMatch(/Zmeny urobte v novej verzii\.$/)
    expect(vetaIbaNaCitanie('zamknute', true)).toBe('Táto verzia je odoslaná. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
    expect(vetaIbaNaCitanie('zamknute', false)).toMatch(/Zmeny urobte v novej verzii\.$/)
    expect(vetaIbaNaCitanie('iba-citanie', true)).toBe('Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
    expect(TEXTY.zamknuteCitanie).toBe('Táto verzia je odoslaná. Máte prístup iba na čítanie.')
  })

  it('názov skriptu: „Skript mení zákazku – máte prístup len na čítanie.“', () => {
    expect(VETA_SKRIPTU_BEZ_PRAVA).toBe('Skript mení zákazku – máte prístup len na čítanie.')
  })
})
