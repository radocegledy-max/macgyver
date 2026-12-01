import { describe, expect, it } from 'vitest'

import type { Polozka, Rozpocet, VysledokPolozky } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { fixturaZPrototypu, vzorovaZakazka } from '@/lib/testy/operacie'

import { cielPosunu, kurzorPola, posunMriezky } from './mriezka'
import {
  chybaNakup,
  dalsiaBezCeny,
  hodnotyRiadku,
  infoVazby,
  poliaEditora,
  rezimEditora,
  STITOK_CHYBA_NAKUP,
  stitkyRiadku,
  stitokBezCeny,
  stitokBezNakupu,
  textBezCeny,
  vetaChybaNakup,
  ukazovateleDetailu,
  vzhladRiadku,
} from './riadok'
import { poziadajModul, prevezmiCakajucu, registrujModul, vratCakajucu, type ZiadostKonfiguratora } from './skoky'
import { castiVyrazu, pocetVazieb, textPoctuVazieb, zvyraznenyRiadok } from './vymery'

const NB = ' '
const KOD = 'stavba-praca'

function polozka(r: Rozpocet, riadok: number): { p: Polozka; v: VysledokPolozky } {
  const id = `${KOD}-r${riadok}`
  const p = r.moduly.find((m) => m.kod === KOD)?.polozky.find((x) => x.id === id)
  const v = vypocitajZakazku(r).moduly[KOD]?.polozky[id]
  if (!p || !v) throw new Error(`chýba ${id}`)
  return { p, v }
}

const nazovVymery = (r: Rozpocet) => (kod: string) => r.vymery.find((v) => v.kod === kod)?.nazov ?? kod
const texty = (s: { text: string; tlacidlo: boolean }[]) => s.map((x) => (x.tlacidlo ? `[${x.text}]` : x.text))

describe('mriežka – navigácia klávesnicou', () => {
  const bunka = { riadok: 4, stlpec: 1 }
  const vsetko = { naZaciatku: true, naKonci: true, uprava: false }

  it('Enter a ↓ o riadok nižšie, ↑ vyššie, iné klávesy nič', () => {
    expect(posunMriezky('Enter', bunka, vsetko)).toEqual({ riadok: 5, stlpec: 1, smer: 0 })
    expect(posunMriezky('ArrowDown', bunka, vsetko)).toEqual({ riadok: 5, stlpec: 1, smer: 0 })
    expect(posunMriezky('ArrowUp', bunka, vsetko)).toEqual({ riadok: 3, stlpec: 1, smer: 0 })
    expect(posunMriezky('Tab', bunka, vsetko)).toBeNull()
    expect(posunMriezky('a', bunka, vsetko)).toBeNull()
  })

  it('← iba na začiatku textu, → iba na konci; v režime úpravy (F2) nie', () => {
    expect(posunMriezky('ArrowLeft', bunka, vsetko)).toEqual({ riadok: 4, stlpec: 0, smer: -1 })
    expect(posunMriezky('ArrowRight', bunka, vsetko)).toEqual({ riadok: 4, stlpec: 2, smer: 1 })
    const vStrede = { naZaciatku: false, naKonci: false, uprava: false }
    expect(posunMriezky('ArrowLeft', bunka, vStrede)).toBeNull()
    expect(posunMriezky('ArrowRight', bunka, vStrede)).toBeNull()
    const uprava = { ...vsetko, uprava: true }
    expect(posunMriezky('ArrowLeft', bunka, uprava)).toBeNull()
    expect(posunMriezky('ArrowRight', bunka, uprava)).toBeNull()
  })

  it('preskočí skrytý stĺpec (Nákup / MJ pod 1 280 px), najviac 3 pokusy; mimo mriežky null', () => {
    const bezNakupu = (r: number, c: number) => r >= 0 && r < 10 && (c === 0 || c === 2)
    expect(cielPosunu({ riadok: 2, stlpec: 1, smer: 1 }, bezNakupu)).toEqual({ riadok: 2, stlpec: 2 })
    expect(cielPosunu({ riadok: 2, stlpec: 1, smer: -1 }, bezNakupu)).toEqual({ riadok: 2, stlpec: 0 })
    expect(cielPosunu({ riadok: 2, stlpec: 3, smer: 1 }, bezNakupu)).toBeNull()
    expect(cielPosunu({ riadok: 10, stlpec: 0, smer: 0 }, bezNakupu)).toBeNull()
    expect(cielPosunu({ riadok: 3, stlpec: 1, smer: 0 }, bezNakupu)).toBeNull()
  })

  it('kurzor poľa: označený celý text = začiatok aj koniec; pole bez výberu', () => {
    expect(kurzorPola({ value: '72,80', selectionStart: 0, selectionEnd: 5 }, false)).toEqual(vsetko)
    expect(kurzorPola({ value: '72,80', selectionStart: 2, selectionEnd: 2 }, true)).toEqual({ naZaciatku: false, naKonci: false, uprava: true })
    expect(kurzorPola({ value: '1', selectionStart: null, selectionEnd: null }, false)).toEqual(vsetko)
  })
})

describe('riadok – štítky, vzhľad, hodnoty', () => {
  const vzor = vzorovaZakazka()
  const proto = fixturaZPrototypu()

  it('naviazaný riadok (Stierkovanie, ↔ Plocha stien)', () => {
    const { p, v } = polozka(vzor, 27)
    expect(texty(stitkyRiadku(p, v, nazovVymery(vzor), true))).toEqual(['↔ Plocha stien'])
    const vz = vzhladRiadku(p, v, false)
    expect(vz.riadok).toBe('')
    expect(vz.mnozstvo).toContain('bg-accent-soft font-bold text-accent-ink')
    expect(vz.predaj).toContain('ring-1 ring-inset ring-line')
    expect(hodnotyRiadku(p, v)).toEqual({ mnozstvo: '72,80', mj: 'm²', nakup: '10,00', predaj: '12,00', spolu: `873,60${NB}€` })
    expect(infoVazby(p, v, nazovVymery(vzor))).toBe('Množstvo je naviazané na výmeru „Plocha stien“. Prepísaním množstva sa väzba preruší.')
  })

  it('ručne prepísaný riadok s „vrátiť väzbu“; iba na čítanie bez tlačidla', () => {
    const { p, v } = polozka(proto, 25)
    expect(texty(stitkyRiadku(p, v, nazovVymery(proto), true))).toEqual(['ručne prepísané', '[vrátiť väzbu ↔ Plocha stien]'])
    expect(texty(stitkyRiadku(p, v, nazovVymery(proto), false))).toEqual(['ručne prepísané'])
    expect(infoVazby(p, v, nazovVymery(proto))).toBe('Množstvo je ručne prepísané. Pôvodná väzba: „Plocha stien“.')
    expect(vzhladRiadku(p, v, false).mnozstvo).toContain('bg-card ramik-pola')
  })

  it('pevná cena, vlastná prirážka, cenník − rabat, mimo súčtu', () => {
    const fixed = polozka(proto, 42)
    expect(texty(stitkyRiadku(fixed.p, fixed.v, nazovVymery(proto), true))).toEqual(['pevná predajná cena'])
    expect(vzhladRiadku(fixed.p, fixed.v, false).predaj).toContain('ramik-pola font-bold')
    expect(infoVazby(fixed.p, fixed.v, nazovVymery(proto))).toBe('Množstvo nie je naviazané na výmeru.')
    const own = polozka(proto, 94)
    expect(texty(stitkyRiadku(own.p, own.v, nazovVymery(proto), true))).toEqual([`vlastná prirážka 20,0${NB}%`])
    const list = { ...polozka(vzor, 19).p, rezim: 'list' as const, cennikovaCena: '18.6', rabat: '0.1666666667', zapocitana: false }
    const vList = { ...polozka(vzor, 19).v, nakupMj: '15.5', mimoSuctu: true }
    expect(texty(stitkyRiadku(list, vList, nazovVymery(vzor), true))).toEqual([`cenník − rabat 16,7${NB}%`, 'mimo súčtu', '[započítať do súčtu]'])
    const vz = vzhladRiadku(list, vList, false)
    expect(vz.nakupVypocitany).toBe(true)
    expect(vz.nakup).toContain('bg-transparent text-ink-2')
    expect(vz.spoluMimoSuctu).toBe(true)
  })

  it('bez ceny: teplý riadok, „Doplniť cenu“, nákup s jantárovým obrysom, spolu „—“', () => {
    const { p, v } = polozka(vzor, 28)
    expect(texty(stitkyRiadku(p, v, nazovVymery(vzor), true))).toEqual(['bez ceny', '[Doplniť cenu]'])
    const vz = vzhladRiadku(p, v, false)
    expect(vz.riadok).toBe('bg-warn-soft')
    expect(vz.nakup).toContain('ring-2 ring-inset ring-warn')
    expect(vz.mnozstvo.endsWith(' bg-card ramik-pola')).toBe(true)
    expect(hodnotyRiadku(p, v).spolu).toBe('—')
    expect(ukazovateleDetailu(v)).toEqual({ prirazka: '—', marza: '—', zisk: '—' })
  })

  it('cena zadaná, chýba nákup: štítok to povie namiesto „bez ceny“ (kolo k23 a-A1)', () => {
    const { p, v } = polozka(vzor, 28)
    const pevna = { ...p, rezim: 'fixed' as const, pevnaCena: '15', nakupMj: null }
    const vPevna = { ...v, bezCeny: true, predajMj: '15', nakupMj: null }
    expect(chybaNakup(vPevna)).toBe(true)
    expect(texty(stitkyRiadku(pevna, vPevna, nazovVymery(vzor), true))).toEqual(['pevná predajná cena', STITOK_CHYBA_NAKUP, '[Doplniť cenu]'])
    expect(STITOK_CHYBA_NAKUP).toBe('chýba nákup – bez neho sa riadok neráta')
    // bod Kontroly tými istými slovami ako štítok (fáza C k23 – jeden zdroj)
    expect(vetaChybaNakup(1)).toBe(`1 položke ${STITOK_CHYBA_NAKUP}`)
    expect(vetaChybaNakup(2)).toBe('2 položkám chýba nákup – bez neho sa riadky nerátajú')
    expect(stitokBezNakupu(1)).toBe(`1${NB}bez nákupu`)
    // generovaný riadok s cenou bez nákupu
    expect(texty(stitkyRiadku({ ...pevna, konfigKluc: 'v1:hlavny' }, vPevna, nazovVymery(vzor), true))).toEqual([
      'z konfigurátora',
      'pevná predajná cena',
      STITOK_CHYBA_NAKUP,
      '[Upraviť v konfigurátore]',
    ])
    // bez predaja ostáva „bez ceny“
    expect(chybaNakup({ ...vPevna, predajMj: null })).toBe(false)
    expect(chybaNakup({ ...vPevna, bezCeny: false })).toBe(false)
  })

  it('zvýraznený čipom výmery', () => {
    const { p, v } = polozka(vzor, 7)
    const vz = vzhladRiadku(p, v, true)
    expect(vz.riadok).toBe('bg-accent-soft')
    expect(vz.mnozstvo.endsWith(' bg-card ramik-pola')).toBe(true)
  })

  it('editor režimu ceny: tri režimy a vypočítané polia', () => {
    const { p, v } = polozka(vzor, 27)
    expect(rezimEditora(p)).toBe('prirazka')
    expect(poliaEditora(p, v, '0.2').map((f) => [f.popis, f.kluc, f.hodnota, f.jednotka, f.vypocitane])).toEqual([
      ['Nákup / MJ', `c:${p.id}`, '10,00', '€', false],
      ['Prirážka (zdedená z modulu)', `om:${p.id}`, '20', '%', false],
      ['Predaj / MJ', `x1:${p.id}`, '12,00', '€', true],
    ])
    // kolo k25 (R2): percentá ako pri prirážke a marži v Správe – „prirážka 20 % · marža 16,67 %“
    expect(ukazovateleDetailu(v)).toEqual({ prirazka: `20${NB}%`, marza: `16,67${NB}%`, zisk: `145,60${NB}€` })
    const own = polozka(proto, 94)
    expect(poliaEditora(own.p, own.v, '0.2')[1]?.popis).toBe('Vlastná prirážka')
    expect(poliaEditora({ ...own.p, vlastnaPrirazka: null }, own.v, '0.2')[1]?.hodnota).toBe('')
    const fixed = polozka(proto, 42)
    expect(rezimEditora(fixed.p)).toBe('fixed')
    expect(poliaEditora(fixed.p, fixed.v, '0.2').map((f) => f.hodnota)).toEqual(['62,50', '75,00', '20'])
    expect(poliaEditora(fixed.p, { ...fixed.v, prirazka: null }, '0.2')[2]?.hodnota).toBe('')
    const list = { ...fixed.p, rezim: 'list' as const, cennikovaCena: '18.6', rabat: '0.1666666667' }
    expect(rezimEditora(list)).toBe('list')
    expect(poliaEditora(list, { ...fixed.v, nakupMj: '15.5' }, '0.2').map((f) => [f.popis, f.hodnota])).toEqual([
      ['Cenníková cena / MJ', '18,60'],
      ['Rabat', '16,67'],
      ['Nákup / MJ', '15,50'],
    ])
    expect(poliaEditora({ ...list, rabat: null }, fixed.v, '0.2')[1]?.hodnota).toBe('0')
  })

  it('počty bez ceny a cyklus „ďalšia bez ceny“', () => {
    expect(textBezCeny(4)).toBe(`4${NB}položky bez ceny`)
    expect(textBezCeny(1)).toBe(`1${NB}položka bez ceny`)
    expect(textBezCeny(5)).toBe(`5${NB}položiek bez ceny`)
    expect(stitokBezCeny(3)).toBe(`3${NB}bez ceny`)
    const ids = ['r28', 'r39', 'r40', 'r41']
    expect(dalsiaBezCeny(ids, 0)).toEqual({ id: 'r28', dalsiIndex: 1 })
    expect(dalsiaBezCeny(ids, 3)).toEqual({ id: 'r41', dalsiIndex: 4 })
    expect(dalsiaBezCeny(ids, 4)).toEqual({ id: 'r28', dalsiIndex: 1 })
    expect(dalsiaBezCeny([], 2)).toBeNull()
  })
})

describe('výmery – čipy výrazu, počty, zvýraznenie', () => {
  const vzor = vzorovaZakazka()

  it('odvodená výmera ako čipy a operátory z dizajnu', () => {
    expect(castiVyrazu('steny + stropy - malba_zelena', vzor.vymery)).toEqual([
      { druh: 'vymera', kod: 'steny', text: 'Steny' },
      { druh: 'text', text: '+' },
      { druh: 'vymera', kod: 'stropy', text: 'Stropy' },
      { druh: 'text', text: '−' },
      { druh: 'vymera', kod: 'malba_zelena', text: 'Zelená' },
    ])
    expect(castiVyrazu('podlaha_laminat + dlazba', vzor.vymery).map((c) => c.text)).toEqual(['Laminát', '+', 'Dlažba'])
    const ine = [...vzor.vymery, { kod: 'kupelna', nazov: 'Kúpeľňa', mj: 'm2', poradie: 10, hodnota: '4', vyraz: null }]
    expect(castiVyrazu('(kupelna * 2,5) / 2 + nic', ine).map((c) => c.text)).toEqual(['(', 'Kúpeľňa', '×', '2,5', ')', '/', '2', '+', 'nic'])
    expect(castiVyrazu('steny + #', vzor.vymery)).toEqual([{ druh: 'text', text: 'steny + #' }])
  })

  it('počty naviazaných položiek', () => {
    const stavba = vzor.moduly.find((m) => m.kod === KOD)?.polozky ?? []
    expect(textPoctuVazieb(pocetVazieb(stavba, 'steny'))).toBe(`5${NB}položiek`)
    expect(textPoctuVazieb(pocetVazieb(stavba, 'stropy'))).toBe(`2${NB}položky`)
    expect(textPoctuVazieb(pocetVazieb(stavba, 'podlahy_spolu'))).toBe(`1${NB}položka`)
    const proto = fixturaZPrototypu().moduly.find((m) => m.kod === KOD)?.polozky ?? []
    expect(textPoctuVazieb(pocetVazieb(proto, 'steny'))).toBe(`4${NB}položky · 1${NB}prepísaná`)
    expect(textPoctuVazieb({ aktivne: 0, prerusene: 2 })).toBe(`0${NB}položiek · 2${NB}prepísané`)
  })

  it('zvýraznenie aj cez odvodenú výmeru; prerušená väzba nie', () => {
    const vymery = vypocitajZakazku(vzor).vymery
    expect(zvyraznenyRiadok({ vazba: 'malba_biela', vazbaPrerusena: false }, 'steny', vymery)).toBe(true)
    expect(zvyraznenyRiadok({ vazba: 'podlahy_spolu', vazbaPrerusena: false }, 'dlazba', vymery)).toBe(true)
    expect(zvyraznenyRiadok({ vazba: 'steny', vazbaPrerusena: true }, 'steny', vymery)).toBe(false)
    expect(zvyraznenyRiadok({ vazba: 'stropy', vazbaPrerusena: false }, 'steny', vymery)).toBe(false)
    expect(zvyraznenyRiadok({ vazba: null, vazbaPrerusena: false }, 'steny', vymery)).toBe(false)
    expect(zvyraznenyRiadok({ vazba: 'steny', vazbaPrerusena: false }, null, vymery)).toBe(false)
  })
})

describe('skoky do konfigurátora modulu (R52)', () => {
  it('bez otvoreného modulu žiadosť čaká; otvorený modul ju spracuje hneď, iný modul nie', () => {
    const z: ZiadostKonfiguratora = { druh: 'polozka', id: 'r28', fokus: false }
    expect(poziadajModul('dvere', z)).toBe(false)
    expect(prevezmiCakajucu('dvere')).toEqual(z)
    expect(prevezmiCakajucu('dvere')).toBeNull()
    const prijate: ZiadostKonfiguratora[] = []
    const odhlas = registrujModul('dvere', (x) => prijate.push(x))
    expect(poziadajModul('dvere', { druh: 'upozornenie', odZaciatku: true })).toBe(true)
    expect(prijate).toEqual([{ druh: 'upozornenie', odZaciatku: true }])
    // žiadosť pre iný modul čaká na jeho otvorenie
    expect(poziadajModul('okna', z)).toBe(false)
    expect(prijate).toHaveLength(1)
    const iny = registrujModul('okna', () => {})
    odhlas() // starý spracovateľ už nie je aktívny – nového neodhlási
    expect(prevezmiCakajucu('okna')).toEqual(z)
    expect(poziadajModul('okna', z)).toBe(true)
    iny()
    expect(poziadajModul('okna', z)).toBe(false)
    prevezmiCakajucu('okna')
  })

  it('zastaraná žiadosť iného modulu sa zahodí; nevykonanú možno vrátiť, ak nečaká novšia', () => {
    poziadajModul('dvere', { druh: 'bezCeny', odZaciatku: false })
    expect(prevezmiCakajucu('okna')).toBeNull()
    expect(prevezmiCakajucu('dvere')).toBeNull()
    const z: ZiadostKonfiguratora = { druh: 'pridat', sekciaId: 's1' }
    vratCakajucu('dvere', z)
    vratCakajucu('okna', { druh: 'bezCeny', odZaciatku: true })
    expect(prevezmiCakajucu('dvere')).toEqual(z)
  })
})
