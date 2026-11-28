/**
 * Generátor nad definíciou 11 Dvere (docs/KONFIGURATOR-OKNA-DVERE.md §3.3, §3.4): zlatá sada na cent nad
 * `MIESTNOSTI_VZORU_01` (návrh otočných dverí = 6: Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa, WC) – rýchle štarty
 * (aj polcentový stav „Iba interiérové dvere“ 1 844,62 € – K1), posuvné dvere v Kúpeľni, kontrola Excelu (hárok Dvere
 * N30 = 2 739,80 €), odhady štartov a odporúčaní; hraničné prípady (bez miestností, staršia zákazka, vypnutý riadok,
 * vlastné púzdro, cenníková cena púzdra, doprava s vlastnou prirážkou 0, položka bez ceny).
 * Čísla = `…/podklady/k17/n3/sumy.mjs` (nezávislý výpočet).
 */
import { describe, expect, it } from 'vitest'
import { d } from '@/lib/kalkulacia/desatinne'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia11, konfig11, odkazy11, prazdnyKonfig11, PRIRAZKA_11, vstup11 } from '@/lib/testy/dvere'
import { ine01Kusy, miestnostiSablony, miestnostiStarsie, supravaVyskyt, vec07 as vec } from '@/lib/testy/okna'
import { definiciaDvere, POLOZKY_11 } from '@/lib/data/jadro/definicie/dvere'
import type { Miestnost } from '../typy'
import { generujModul, platiStav } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { DefiniciaKonfiguratora, KonfigModulu, Vyskyt } from './typy'
import { novyVyskyt, pridajZoStartu, startZOdporucania } from './volby'

const def = definicia11()
const odhad = (k: KonfigModulu, m: Miestnost[] = miestnostiVzoru(), x: DefiniciaKonfiguratora = def) => odhadVolieb({ ...vstup11(k, m, x), prirazka: PRIRAZKA_11, sadzbaDph: '0.23' })
const start = (id: string, k: KonfigModulu = prazdnyKonfig11(), m: Miestnost[] = miestnostiVzoru()) =>
  pridajZoStartu(def, def.rychleStarty.find((s) => s.id === id)!, k, m, V, idVyskytov('v'))
/** Riadky odhadu: kľúč, predmet, množstvo, režim, predaj / MJ na 10 miest a sekcia. */
const riadky = (k: KonfigModulu, m: Miestnost[] = miestnostiVzoru()) => {
  const o = odhad(k, m)
  return o.generovanie.riadky.map((r) => [r.konfigKluc, r.predmet, r.mnozstvo, r.rezim, d(o.modul.polozky[r.konfigKluc]!.predajMj!).toFixed(10), r.sekcia])
}
const VSTUPNE_RIADKY = [
  ['v01:dvere', 'Vstupné dvere bezpečnostné – plné bezfalcové, DPB 2', '1', 'own', '481.9999999859', 'Vstupné dvere bezpečnostné'],
  ['v01:zarubna', 'Oceľová zárubňa pre dvere DPB2', '1', 'own', '182.9999999942', 'Vstupné dvere bezpečnostné'],
  ['v01:klucka', 'Bezpečnostná kľučka', '1', 'own', '49.4256000000', 'Vstupné dvere bezpečnostné'],
  ['v01:vlozka', 'Vložka obojstranná', '1', 'own', '40.1440000000', 'Vstupné dvere bezpečnostné'],
  ['v01:prah', 'DREVENÝ PRAH', '1', 'own', '19.5845000000', 'Vstupné dvere bezpečnostné'],
]
const dvere = (id: string, kusy: Record<string, number>, x: Partial<Vyskyt> = {}) => vec(id, kusy, 0, x)

describe('zlatá sada 11 – rýchle štarty nad miestnosťami vzoru (§3.4)', () => {
  it('A Celý byt: súprava 5 · otočné 6 × (krídlo, zárubňa, kľučka) · doprava = 2 618,78 € / 9 (presne 2 618,7790999684)', () => {
    const p = start('byt')
    expect(p.preskocene).toEqual([])
    expect(riadky(p.konfig)).toEqual([
      ...VSTUPNE_RIADKY,
      ['v02:dvere', 'Interiérové dvere – Obývačka, Kuchyňa a 4 ďalšie', '6', 'inherit', '79.3375000000', 'Interiérové dvere'],
      ['v02:zarubna', 'ZÁRUBŇA OBLÔŽKOVÁ – Obývačka, Kuchyňa a 4 ďalšie', '6', 'own', '195.0999999980', 'Interiérové dvere'],
      ['v02:klucka', 'Kľučka interiérová s rozetami – Obývačka, Kuchyňa a 4 ďalšie', '6', 'inherit', '30.0000000000', 'Kovanie'],
      ['v03:hl', 'Doprava', '1', 'own', '18.0000000000', 'Kovanie'],
    ])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([9, 0, '2618.78'])
    expect(o.predaj.presne).toBe('2618.779099968419')
    expect(p.konfig.dlazdice.otocne!.vyskyty[0]!.rozmiestnenie).toEqual({ miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1', m5: '1', m6: '1' }, inde: '0' })
    expect(Object.fromEntries(Object.entries(o.kroky).map(([k, s]) => [k, s.zaokruhlene]))).toEqual({ vstupne: '774.15', interierove: '1826.62', zaver: '18.00' })
  })

  it('B Iba interiérové dvere: 1 844,62 € / 4 – presne 1 844,624999988294 (engine K1; Excel by dal 1 844,63)', () => {
    const p = start('interierove')
    expect(p.preskocene).toEqual([])
    const o = odhad(p.konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([4, '1844.62'])
    expect(o.predaj.presne).toBe('1844.624999988294')
  })

  it('C Iba vstupné dvere: súprava 5 · doprava = 792,15 € / 6', () => {
    const o = odhad(start('vstupne').konfig)
    expect([o.pocetRiadkov, o.predaj.zaokruhlene]).toEqual([6, '792.15'])
    expect(o.predaj.presne).toBe('792.154099980125')
  })

  it('rovnaké štarty v zákazke zo šablóny aj v staršej zákazke (WC bez `wc`, Chodba bez značiek) – návrh ide podľa `izba`', () => {
    for (const m of [miestnostiSablony(), miestnostiStarsie()]) {
      expect(['byt', 'interierove', 'vstupne'].map((s) => odhad(start(s, prazdnyKonfig11(), m).konfig, m).predaj.zaokruhlene)).toEqual(['2618.78', '1844.62', '792.15'])
    }
  })

  it('odhady na tlačidlách: štarty „9 položiek · 2 619 €“, „4 položky · 1 845 €“, „6 položiek · 792 €“; odporúčania 774,15 · 1 826,62 · 1 203,68 · 18,00 €', () => {
    expect(['byt', 'interierove', 'vstupne'].map((s) => { const o = odhad(start(s).konfig); return [o.pocetRiadkov, Math.round(Number(o.predaj.zaokruhlene))] })).toEqual([
      [9, 2619],
      [4, 1845],
      [6, 792],
    ])
    const odporucania = def.kroky.flatMap((k) => k.odporucania)
    expect(odporucania.map((o) => odhad(pridajZoStartu(def, startZOdporucania(o), prazdnyKonfig11(), miestnostiVzoru(), V, idVyskytov('o')).konfig).predaj.zaokruhlene)).toEqual(['774.15', '1826.62', '1203.68', '18.00'])
    expect(odporucania.map((o) => o.tlacidlo ?? 'Pridať')).toEqual(['Pridať vstupné dvere', 'Pridať dvere podľa miestností', 'Pridať posuvné dvere', 'Pridať'])
  })
})

describe('zlatá sada 11 – stavy (§3.4)', () => {
  it('D Celý byt, Kúpeľňa posuvné namiesto otočných: otočné 5 · púzdro (list 1 045) · KLASIK · mušľa = 3 518,02 € / 12', () => {
    const a = start('byt').konfig
    const otocne = a.dlazdice.otocne!.vyskyty[0]!
    const bezKupelne: Vyskyt = { ...otocne, rozmiestnenie: { miestnosti: { m1: '1', m2: '1', m3: '1', m4: '1', m6: '1' }, inde: '0' } }
    const k = { ...a, dlazdice: { ...a.dlazdice, otocne: { zapnuta: true, vyskyty: [bezKupelne] }, posuvne: { zapnuta: true, vyskyty: [dvere('v04', { m5: 1 }, { parametre: { typPuzdra: 'sdk' } })] } } }
    const r = riadky(k)
    expect(r).toHaveLength(12)
    expect(r.filter((x) => String(x[0]).startsWith('v04'))).toEqual([
      ['v04:puzdro', 'Stavebné púzdro Aktive Standard s prípravou na DTDL dvere do SDK priečky – Kúpeľňa', '1', 'list', '1045.0000000000', 'Bezobložkové stavebné púzdro'],
      ['v04:dvere', 'Interiérové dvere posuvné do púzdra – KLASIK plné – Kúpeľňa', '1', 'inherit', '79.3375000000', 'Interiérové dvere posuvné do púzdra'],
      ['v04:musla', 'Kovanie – PR - Mušľa WC – Kúpeľňa', '1', 'inherit', '79.3375000000', 'Kovanie'],
    ])
    expect(odhad(k).predaj.zaokruhlene).toBe('3518.02')
  })

  it('E kontrola Excelu (hárok Dvere N30 = 2 739,80 €): vstupné, otočné 2 ks bez kľučky, posuvné 1 ks so zárubňou z čipu, doprava – na cent, 12 riadkov', () => {
    const k = konfig11({
      vstupneDvere: [supravaVyskyt('v01')],
      otocne: [dvere('v02', { m3: 1, m4: 1 }, { sucasti: { klucka: { zapnuta: false } } })],
      posuvne: [dvere('v03', { m5: 1 }, { parametre: { typPuzdra: 'sdk' }, sucasti: { zarubna: { zapnuta: true } } })],
      doprava: [supravaVyskyt('v04')],
    })
    const o = odhad(k)
    expect([o.pocetRiadkov, o.bezCeny, o.predaj.zaokruhlene]).toEqual([12, 0, '2739.80'])
    expect(o.predaj.presne).toBe('2739.804099974272')
    expect(o.generovanie.riadky.map((r) => [r.konfigKluc, r.mnozstvo])).toEqual([
      ['v01:dvere', '1'],
      ['v01:zarubna', '1'],
      ['v01:klucka', '1'],
      ['v01:vlozka', '1'],
      ['v01:prah', '1'],
      ['v02:dvere', '2'],
      ['v02:zarubna', '2'],
      ['v03:puzdro', '1'],
      ['v03:dvere', '1'],
      ['v03:musla', '1'],
      ['v03:zarubna', '1'],
      ['v04:hl', '1'],
    ])
  })

  it('údaje položky do riadku: vstupné dvere (výrobca, rozmer, orientácia), zárubňa (rozmer, kód), púzdro, mušľa; bez údajov nič', () => {
    const g = generujModul(vstup11(start('byt').konfig))
    expect(g.riadky.map((r) => [r.konfigKluc, r.udaje])).toEqual([
      ['v01:dvere', { popis: 'CPL -šedé, trieda RC2 - DPB 2', rozmer: '1970 x 800', vyrobca: 'Solodoor', orientacia: 'Pravé' }],
      ['v01:zarubna', { popis: 'CPL -šedé, trieda RC2 - DPB 2', rozmer: '1970 x 800', vyrobca: 'Solodoor', orientacia: 'Pravé' }],
      ['v01:klucka', undefined],
      ['v01:vlozka', undefined],
      ['v01:prah', { popis: 'DUB 12 - Bielený lakovaný', rozmer: '800 x 150', kodProduktu: 'EAN: 8584138207446' }],
      ['v02:dvere', { vyrobca: 'Solodoor' }],
      ['v02:zarubna', { popis: '110', rozmer: '1970x600', vyrobca: 'Solodoor', kodProduktu: 'CPL 60 biela' }],
      ['v02:klucka', { popis: 'kľučka s rozetami na kľúč / WC / vložku' }],
      ['v03:hl', undefined],
    ])
  })
})

describe('hraničné prípady 11 (§3.3)', () => {
  it('zákazka bez miestností: „Celý byt“ pridá vstupné a dopravu, otočné nie (veta), „Iba interiérové“ nič; posuvné ťukom pod „Inde“', () => {
    const p = start('byt', prazdnyKonfig11(), [])
    expect(p.pridane.map((x) => x.dlazdica)).toEqual(['vstupneDvere', 'doprava'])
    expect(p.preskocene.map((x) => [x.dlazdica.id, x.dovod, 'miesto' in x ? x.miesto : null])).toEqual([['otocne', 'bezMiesta', 'sDverami']])
    expect(start('interierove', prazdnyKonfig11(), []).pridane).toEqual([])
    const posuvne = def.kroky[1]!.dlazdice[1]!
    const v = novyVyskyt(def, posuvne, prazdnyKonfig11(), [], V, { id: 'n', prvy: true })
    expect(generujModul(vstup11(konfig11({ posuvne: [v] }), [])).riadky.map((r) => r.predmet)).toEqual([
      'Stavebné púzdro Aktive Standard s prípravou na DTDL dvere do SDK priečky – Inde',
      'Interiérové dvere posuvné do púzdra – KLASIK plné – Inde',
      'Kovanie – PR - Mušľa WC – Inde',
    ])
  })

  it('návrh „do miestností s dverami“ (J-N3-1): otvorená kuchyňa (0 dverí) ho nedostane, Chodba s 5 dverami bez značky `izba` tiež nie', () => {
    const m = miestnostiVzoru().map((x) => (x.nazov === 'Kuchyňa' ? { ...x, dvere: 0 } : x))
    const p = start('interierove', prazdnyKonfig11(), m)
    expect(p.konfig.dlazdice.otocne!.vyskyty[0]!.rozmiestnenie).toEqual({ miestnosti: { m1: '1', m3: '1', m4: '1', m5: '1', m6: '1' }, inde: '0' })
    expect(odhad(p.konfig, m).predaj.zaokruhlene).toBe('1540.19')
  })

  it('prvý kus: otočné do prvej izby (Obývačka), posuvné do Kúpeľne, v staršej zákazke bez kúpeľne do WC, inak do prvej miestnosti', () => {
    const [otocne, posuvne] = def.kroky[1]!.dlazdice as [typeof def.kroky[0]['dlazdice'][0], typeof def.kroky[0]['dlazdice'][0]]
    const kod = (dl: typeof otocne, m: Miestnost[]) => Object.keys(novyVyskyt(def, dl, prazdnyKonfig11(), m, V, { id: 'n', prvy: true }).rozmiestnenie!.miestnosti)
    expect(kod(otocne, miestnostiVzoru())).toEqual(['m1'])
    expect(kod(posuvne, miestnostiVzoru())).toEqual(['m5'])
    expect(kod(posuvne, miestnostiVzoru().filter((m) => m.nazov !== 'Kúpeľňa'))).toEqual(['m6'])
    expect(kod(posuvne, miestnostiVzoru().filter((m) => !['Kúpeľňa', 'WC'].includes(m.nazov)))).toEqual(['m1'])
  })

  it('vypnutý riadok súpravy (prah) a otočných (kľučka): riadok nevznikne; zárubňa pri posuvných iba z čipu', () => {
    const k = konfig11({ vstupneDvere: [supravaVyskyt('v01', { sucasti: { prah: { zapnuta: false } } })], posuvne: [dvere('v02', { m5: 1 })] })
    expect(riadky(k).map((r) => r[0])).toEqual(['v01:dvere', 'v01:zarubna', 'v01:klucka', 'v01:vlozka', 'v02:puzdro', 'v02:dvere', 'v02:musla'])
    expect(generujModul(vstup11(k)).vyskyty.v02?.sucasti.find((s) => s.id === 'zarubna')).toMatchObject({ zapnuta: false })
  })

  it('vlastné púzdro „iné púzdro“: názov voľby v riadku („Stavebné púzdro Do muriva – Kúpeľňa“), cena z prepisu pod kľúčom voľby', () => {
    const murivo = { id: 'x-murivo', nazov: 'Do muriva', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    const k = konfig11(
      { posuvne: [dvere('p1', { m5: 1 }, { parametre: { typPuzdra: 'x-murivo' } })] },
      { vlastneVolby: { 'posuvne.typPuzdra': [murivo] }, prepisyCien: { 'posuvne.typPuzdra.x-murivo': { predajMj: '650', nakupMj: null } } },
    )
    expect(generujModul(vstup11(k)).riadky[0]).toMatchObject({ predmet: 'Stavebné púzdro Do muriva – Kúpeľňa', rezim: 'fixed', pevnaCena: '650', katalogPolozkaId: null })
  })

  it('púzdro z cenníkovej ceny: `list` 1 045 € s rabatom 15 % (nákup 888,25); doprava `own` s prirážkou 0', () => {
    const g = generujModul(vstup11(konfig11({ posuvne: [dvere('p1', { m5: 1 })], doprava: [supravaVyskyt('d1')] })))
    expect(g.riadky.find((r) => r.konfigKluc === 'p1:puzdro')).toMatchObject({ rezim: 'list', cennikovaCena: '1045', rabat: '0.15', nakupMj: '888.25' })
    expect(g.riadky.find((r) => r.konfigKluc === 'd1:hl')).toMatchObject({ rezim: 'own', nakupMj: '18', vlastnaPrirazka: '0' })
  })

  it('miestnosť v otočných aj posuvných (Kúpeľňa dvoje dvere) – nič sa samo nepresúva', () => {
    const k = konfig11({ otocne: [dvere('o1', { m5: 1 })], posuvne: [dvere('p1', { m5: 1 })] })
    expect(riadky(k).map((r) => r[1])).toEqual([
      'Interiérové dvere – Kúpeľňa',
      'ZÁRUBŇA OBLÔŽKOVÁ – Kúpeľňa',
      'Kľučka interiérová s rozetami – Kúpeľňa',
      'Stavebné púzdro Aktive Standard s prípravou na DTDL dvere do SDK priečky – Kúpeľňa',
      'Interiérové dvere posuvné do púzdra – KLASIK plné – Kúpeľňa',
      'Kovanie – PR - Mušľa WC – Kúpeľňa',
    ])
  })

  it('položka bez ceny (kľučku Admin vymazal): riadok bez ceny; zhody počtov iba s položkami, ktoré 01 má', () => {
    const bez = definiciaDvere(odkazy11([POLOZKY_11.klucka, 'Montáž stavebného púzdra']))
    expect(bez.zhodyPoctov?.map((z) => z.id)).toEqual(['interierove', 'vstupne'])
    const o = odhad(konfig11({ otocne: [dvere('o1', { m3: 1 })] }), miestnostiVzoru(), bez)
    expect([o.pocetRiadkov, o.bezCeny]).toEqual([3, 1])
    expect(o.generovanie.riadky[2]).toMatchObject({ predmet: 'Kľučka – Spálňa', katalogPolozkaId: null })
  })

  it('odporúčania z 01 (osadenie bezpečnostných / interiérových dverí, púzdro) a doprava: podmienky nad 11 a 01', () => {
    const [vstupne, interierove, posuvne, doprava] = def.kroky.flatMap((k) => k.odporucania)
    const ine = ine01Kusy({ bezpDvere: '1', intDvere: '6', puzdro: '1' })['stavba-praca']!
    for (const o of [vstupne, interierove, posuvne]) expect(platiStav(ine.definicia!, ine.konfig!, o!.zKonfiguratora!.podmienka)).toBe(true)
    expect(platiStav(def, prazdnyKonfig11(), interierove!.podmienka)).toBe(true)
    expect(platiStav(def, konfig11({ posuvne: [dvere('p', { m5: 1 })] }), interierove!.podmienka)).toBe(false)
    expect(platiStav(def, prazdnyKonfig11(), doprava!.podmienka)).toBe(false)
    expect(platiStav(def, konfig11({ vstupneDvere: [supravaVyskyt('v')] }), doprava!.podmienka)).toBe(true)
    expect(platiStav(def, konfig11({ vstupneDvere: [supravaVyskyt('v')], doprava: [supravaVyskyt('d')] }), doprava!.podmienka)).toBe(false)
  })
})
