/**
 * Rodina súvislostí kola k17 (docs/KOLO-K17.md K7, U19, U20) nad testovacou definíciou jadra `definiciaK17`: prepojenie
 * veci (umývadlo ← Zdravotechnika – obe strany, „Inde“), plochy práce (dlažba ← Stavba – práca), zhoda počtov
 * (zárubne ↔ osadenie dverí v 01) a súvislosti zákazky (dohľad bez okien – „Odobrať“, doplnenie – „Doplniť“). Iba zapnuté
 * moduly s voľbami; 05 ostáva ako v k16 (`suvislosti-podlaha.test.ts`).
 */
import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { DEFINICIA_01_ID, definicia01, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { DEFINICIA_K17_ID, definiciaK17, k17, konfigK17, vecK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'
import { DEFINICIA_03_ID, definicia03, konfig03, vec } from '@/lib/testy/zdravotechnika'
import { suvislostiModulu, suvislostiPrepojenia, suvislostiZakazky, suvislostiZhody } from './suvislosti'

const KOD = 'baterie-sanita-obklad-dlazba-radiatory'
const DEFINICIE = { [DEFINICIA_K17_ID]: definiciaK17(), [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_03_ID]: definicia03() }

/** Zákazka: 01 (voľby `k01`, ručné položky `polozky01`), 03 (`k03`), 09 = testovacia definícia (`konfig`), Okná. */
function zakazka(konfig: KonfigModulu | null, o: { k01?: KonfigModulu | null; k03?: KonfigModulu | null; polozky01?: ReturnType<typeof novaPolozka>[]; okna?: boolean; zapnuty01?: boolean } = {}): Rozpocet {
  return novyRozpocet({
    miestnosti: miestnostiVzoru(),
    moduly: [
      novyModul({ kod: 'stavba-praca', nazov: 'Stavba – práca', poradie: 1, zapnuty: o.zapnuty01 ?? true, konfig: o.k01 ?? null, polozky: o.polozky01 ?? [] }),
      novyModul({ kod: 'zdravotechnika', nazov: 'Zdravotechnika', poradie: 3, konfig: o.k03 ?? null }),
      novyModul({ kod: 'okna', nazov: 'Okná', poradie: 7, zapnuty: o.okna ?? false, polozky: o.okna ? [novaPolozka({ id: 'o1', predmet: 'Okno 2-krídlové', mnozstvo: '2' })] : [] }),
      novyModul({ kod: KOD, nazov: 'Batérie / sanita / obklad / dlažba / radiátory', poradie: 9, konfig }),
    ],
  })
}

const pokladka = (id: string, miestnosti: string[], x: Partial<Vyskyt> = {}): Vyskyt => ({ id, parametre: {}, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })

describe('súvislosti prepojenia veci (J-N1-5)', () => {
  const k03 = konfig03({ umyvadlo: [vec('z1', { m5: 1, m6: 1 })] })

  it('tam bez tu (pás) a tu bez tam (odkaz na krok zdroja); „Inde“ sa nehlási', () => {
    const tu = konfigK17({ umyvadlo: [vecK17('u1', { m2: 1 }, 2)] })
    const r = suvislostiPrepojenia(zakazka(tu, { k03 }), DEFINICIE, KOD).filter((x) => x.kod.startsWith('prepojenie:umyvadlo'))
    expect(r).toEqual([
      {
        kod: 'prepojenie:umyvadlo:tamBezTu',
        text: 'V Zdravotechnike sú umývadlá v miestnostiach Kúpeľňa a WC, ale umývadlo pre ne nie je.',
        cin: { druh: 'prepojenie', dlazdica: 'umyvadlo', text: 'Pridať umývadlá' },
      },
      {
        kod: 'prepojenie:umyvadlo:tuBezTam',
        text: 'V miestnosti Kuchyňa je umývadlo, ale v konfigurátore Zdravotechnika sa tam umývadlo neráta.',
        cin: { druh: 'odkaz', href: expect.stringMatching(/^\/modul\/zdravotechnika\?krok=\d+$/), text: 'Otvoriť konfigurátor Zdravotechnika' },
      },
    ])
  })

  it('všetko sedí = nič; Zdravotechnika vypnutá alebo bez volieb = nič; modul bez volieb = nič', () => {
    const sedi = konfigK17({ umyvadlo: [vecK17('u1', { m5: 1, m6: 1 })] })
    expect(suvislostiPrepojenia(zakazka(sedi, { k03 }), DEFINICIE, KOD).filter((x) => x.kod.startsWith('prepojenie:umyvadlo'))).toEqual([])
    expect(suvislostiPrepojenia(zakazka(sedi, { k03: null }), DEFINICIE, KOD).filter((x) => x.kod.startsWith('prepojenie:umyvadlo'))).toEqual([])
    expect(suvislostiPrepojenia(zakazka(null, { k03 }), DEFINICIE, KOD)).toEqual([])
  })

  it('vec ← kusy tam bez miestností (vešiak 01): iba pod „Inde“ – veta bez miestnosti', () => {
    const k01 = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { vesiak: { zapnuta: true, vyskyty: [pokladka('p1', [], { kusy: '2' })] } } })
    const r = suvislostiPrepojenia(zakazka(konfigK17(), { k01 }), DEFINICIE, KOD).filter((x) => x.kod.startsWith('prepojenie:vesiak'))
    expect(r.map((x) => x.text)).toEqual(['V Stavbe – práca sa montujú vešiaky v miestnosti Kúpeľňa, ale vešiak pre ňu nie je.'])
  })
})

describe('súvislosti prepojenia plôch práce (J-N1-1, J-N1-5)', () => {
  it('pokládka dlažby v 01 bez výrobku tu – pás; výrobok s plochou = nič', () => {
    const k01 = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: { dlazba: { zapnuta: true, vyskyty: [pokladka('d1', ['m5', 'm6'])] } } })
    const r = suvislostiPrepojenia(zakazka(konfigK17(), { k01 }), DEFINICIE, KOD).filter((x) => x.kod.startsWith('prepojenie:dlazba'))
    expect(r).toEqual([{ kod: 'prepojenie:dlazba:tamBezTu', text: 'V Stavbe – práca sa kladie v miestnostiach Kúpeľňa a WC, ale dlažba pre ne nie je.', cin: { druh: 'prepojenie', dlazdica: 'dlazba', text: 'Pridať' } }])
    const s = konfigK17({ dlazba: [vyskytK17('x', { parametre: { vyrobok: 'd60' }, plochy: ['d1'] })] })
    expect(suvislostiPrepojenia(zakazka(s, { k01 }), DEFINICIE, KOD).filter((x) => x.kod.startsWith('prepojenie:dlazba'))).toEqual([])
  })
})

describe('zhoda počtov (U19, J-N3-2)', () => {
  const osadenie = (mnozstvo: string | null, x: Partial<ReturnType<typeof novaPolozka>> = {}) => novaPolozka({ id: 'os', predmet: 'Osadenie dverí', katalogPolozkaId: k17(21), mnozstvo, ...x })

  it('tu 3 zárubne, v 01 osadenie 2 – veta s odkazom; rovnaké, nula alebo vypnutý 01 = nič', () => {
    const c = konfigK17({ zarubna: [vecK17('z', { m1: 1, m3: 1 }, 1)] })
    expect(suvislostiZhody(zakazka(c, { polozky01: [osadenie('2')] }), DEFINICIE, KOD)).toEqual([
      // 01 iba s ručnými položkami (bez volieb) – odkaz na konfigurátor, krok dlaždice tam nevedno
      { kod: 'zhoda:osadenie', text: 'Osadenie dverí – tu 3, v Stavbe – práca 2.', cin: { druh: 'odkaz', href: '/modul/stavba-praca', text: 'Otvoriť Stavbu – práca' } },
    ])
    // 01 s voľbami – odkaz na krok dlaždice, ktorú zhoda pomenuje (`dlazdicaTam`)
    const k01 = prazdnyKonfig({ definiciaId: DEFINICIA_01_ID, dlazdice: {} })
    expect(suvislostiZhody(zakazka(c, { polozky01: [osadenie('2')], k01 }), DEFINICIE, KOD)[0]?.cin).toEqual({ druh: 'odkaz', href: expect.stringMatching(/^\/modul\/stavba-praca\?krok=\d+$/), text: 'Otvoriť Stavbu – práca' })
    expect(suvislostiZhody(zakazka(c, { polozky01: [osadenie('3')] }), DEFINICIE, KOD)).toEqual([])
    expect(suvislostiZhody(zakazka(c, { polozky01: [osadenie('0')] }), DEFINICIE, KOD)).toEqual([])
    expect(suvislostiZhody(zakazka(c, { polozky01: [osadenie('2', { zapocitana: false })] }), DEFINICIE, KOD)).toEqual([])
    expect(suvislostiZhody(zakazka(c, { polozky01: [osadenie('2')], zapnuty01: false }), DEFINICIE, KOD)).toEqual([])
    expect(suvislostiZhody(zakazka(konfigK17(), { polozky01: [osadenie('2')] }), DEFINICIE, KOD)).toEqual([])
  })

  it('množstvo naviazané na výmeru sa vyhodnotí; iná položka sa nepočíta', () => {
    const c = konfigK17({ zarubna: [vecK17('z', { m1: 1 })] })
    const r = { ...zakazka(c, { polozky01: [osadenie(null, { vazba: 'dvere' }), novaPolozka({ id: 'iny', predmet: 'Iné', katalogPolozkaId: k17(20), mnozstvo: '9' })] }), vymery: [{ kod: 'dvere', nazov: 'Dvere', mj: 'ks', poradie: 1, hodnota: '4', vyraz: null }] }
    expect(suvislostiZhody(r, DEFINICIE, KOD).map((x) => x.text)).toEqual(['Osadenie dverí – tu 1, v Stavbe – práca 4.'])
  })
})

describe('súvislosti zákazky (U20, J-N6-4)', () => {
  it('dohľad pri oknách bez okien v zákazke – „Odobrať“; okná sú – nič', () => {
    const c = konfigK17({ dohlad: [vyskytK17('d', { kusy: '2' })], koordinacia: [vyskytK17('k', { kusy: '4' })] })
    expect(suvislostiZakazky(zakazka(c), DEFINICIE, KOD)).toEqual([
      { kod: 'zakazka:dohlad:bezObsahu', text: 'Pri „Dohľad pri osádzaní okien“ v zákazke chýba, čoho sa to týka: okná.', cin: { druh: 'odobrat', dlazdica: 'dohlad', text: 'Odobrať' } },
    ])
    expect(suvislostiZakazky(zakazka(c, { okna: true }), DEFINICIE, KOD)).toEqual([])
  })

  it('doplnenie: zákazka má okná, réžia iba koordináciu – „Doplniť“; prázdny modul nič (pás štartu rieši obrazovka)', () => {
    const c = konfigK17({ koordinacia: [vyskytK17('k', { kusy: '4' })] })
    expect(suvislostiZakazky(zakazka(c, { okna: true }), DEFINICIE, KOD)).toEqual([{ kod: 'zakazka:doplnenie', text: 'Podľa zákazky ešte chýba: Dohľad pri osádzaní okien (okná).', cin: { druh: 'doplnit', text: 'Doplniť' } }])
    expect(suvislostiZakazky(zakazka(konfigK17(), { okna: true }), DEFINICIE, KOD)).toEqual([])
    expect(suvislostiZakazky(zakazka(null, { okna: true }), DEFINICIE, KOD)).toEqual([])
  })

  it('celá rodina v poradí: prepojenie, zhoda, zákazka', () => {
    const c = konfigK17({ dohlad: [vyskytK17('d', { kusy: '2' })], zarubna: [vecK17('z', { m1: 1, m3: 1 })] })
    const r = suvislostiModulu(zakazka(c, { k03: konfig03({ umyvadlo: [vec('z1', { m5: 1 })] }), polozky01: [novaPolozka({ id: 'os', predmet: 'Osadenie dverí', katalogPolozkaId: k17(21), mnozstvo: '1' })] }), DEFINICIE, KOD)
    // koordinácia (väzba „vždy“) ešte nie je – doplnenie
    expect(r.map((x) => x.kod)).toEqual(['prepojenie:umyvadlo:tamBezTu', 'zhoda:osadenie', 'zakazka:dohlad:bezObsahu', 'zakazka:doplnenie'])
  })
})
