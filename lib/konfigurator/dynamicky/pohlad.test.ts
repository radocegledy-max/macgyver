import { describe, expect, it } from 'vitest'
import { vypocitajModul, type Rozpocet } from '@/lib/kalkulacia'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { aplikujDavku, novaPolozka, pridajPolozku, pridajSekciu } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idKatalogu01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, snimka01, vstup01 } from '@/lib/testy/konfigurator'
import { operacieKonfiguratora } from './zosuladenie'
import { nastavPrepisCeny, prepniSucast, pridajVlastnuPracu, pridajVlastnuVolbu, vlastnaVolba, zapniDlazdicu, zvolParameter, pridajVyskyt, prepniMiestnost, type KontextAkcie } from './akcie'
import {
  bezVyskytu,
  cenaHlavicky,
  cenaPohladu,
  cenyVolieb,
  cipyMiestnosti,
  detailyViditelne,
  doPolaCeny,
  doPolaMnozstva,
  eur0,
  idPodlaKluca,
  krokDlazdice,
  krokyDefinicie,
  kusy,
  metaRozpoctu,
  odporucaniaKroku,
  ponukaDlazdicu,
  rozpisVyskytu,
  rychleStarty,
  stitokCeny,
  sucastiPohladu,
  suhrnMiestnosti,
  suhrny,
  textBezCeny,
  textMnozstva,
  textPriplatku,
  textSpolu,
  textZapnutej,
  zoznamRozpoctu,
  type ZakladPohladu,
} from './pohlad'

const DEF = definicia01()
const DEFINICIE = { [DEFINICIA_01_ID]: DEF }
const NB = ' '
const kontext = (predpona = 'v'): KontextAkcie => ({ definicia: DEF, miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov(predpona) })
const zaklad = (konfig: KonfigModulu, cenyDefinicie: Record<Uuid, ReturnType<typeof snimka01>[string]> | null = snimka01()): ZakladPohladu => ({
  definicia: DEF,
  konfig,
  miestnosti: miestnostiVzoru(),
  vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
  prirazka: '0.2',
  cenyDefinicie,
})
const dl = (id: string) => {
  const x = DEF.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === id)
  if (!x) throw new Error(id)
  return x
}
const t = (s: string) => s.replaceAll(NB, ' ')

/** Rozpočet po kliknutí: voľby + zosúladené riadky (ako `vykonaj` v rozhraní) a výsledok modulu. */
function poKliku(konfig: KonfigModulu, r0: Rozpocet = rozpocet01()) {
  let n = 0
  const ops = operacieKonfiguratora(r0, DEFINICIE, { modul: 'stavba-praca', konfig }, () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, { ceny: snimka01() })
  const v = aplikujDavku(r0, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  const modul = v.rozpocet.moduly[0]!
  const vm = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' })
  return { modul, vm, gen: generujModul(vstup01(modul.konfig!)), konfig: modul.konfig! }
}

describe('formátovanie', () => {
  it('suma na celé eurá, množstvo ako ukážka, polia', () => {
    expect(t(eur0('11478.86'))).toBe('11 479 €')
    expect(t(textMnozstva('13', 'm²'))).toBe('13 m²')
    expect(t(textMnozstva('5.67', 'm²'))).toBe('5,67 m²')
    expect(t(textMnozstva('5.6', 'm2'))).toBe('5,60 m²')
    expect(t(textMnozstva('4', 'ks'))).toBe('4 ks')
    expect(t(textMnozstva('2.5', 'ks'))).toBe('2,5 ks')
    expect(doPolaCeny('42')).toBe('42,00')
    expect(doPolaCeny('6.493')).toBe('6,493')
    expect(doPolaCeny(null)).toBe('')
    expect(doPolaMnozstva('5.2')).toBe('5,20')
    expect(doPolaMnozstva(null)).toBe('')
  })
})

describe('hlavička dlaždice', () => {
  it('„od 42,00 € / m²“: najnižšia cena volieb (snímka a cenník definície, pásma pravidla)', () => {
    // celý cenník: pásmo do 30 cm (príklad 38 €) je najlacnejšie
    expect(t(cenaHlavicky(zaklad(prazdnyKonfig()), dl('dlazba'), null).text)).toBe('od 38,00 € / m²')
    // Čitateľ bez cenníka: iba snímka zákazky (60 × 60)
    const lenSnimka = prazdnyKonfig({ ceny: { [idKatalogu01('Pokládka dlažby 60 x 60cm')]: snimka01()[idKatalogu01('Pokládka dlažby 60 x 60cm')]! } })
    expect(t(cenaHlavicky(zaklad(lenSnimka, null), dl('dlazba'), null).text)).toBe('od 42,00 € / m²')
    // prepis vlastnej voľby sa ráta
    const p = prazdnyKonfig({ prepisyCien: { 'dlazba.format.f30x30': { predajMj: '20', nakupMj: null } } })
    expect(t(cenaHlavicky(zaklad(p), dl('dlazba'), null).text)).toBe('od 20,00 € / m²')
  })

  it('ceny pri čipoch („Biela 3,64 €“, prepis voľby, pásmo), príplatok „+15 %“, kroky definície pre adresu', () => {
    const farba = dl('malba').parametre.find((p) => p.id === 'farba') as Extract<ReturnType<typeof dl>['parametre'][number], { typ: 'cena' }>
    expect(Object.fromEntries(Object.entries(cenyVolieb(zaklad(prazdnyKonfig()), dl('malba'), farba)).map(([k, v]) => [k, t(v)]))).toEqual({ biela: '3,64 €', far: '4,18 €' })
    const prepis = prazdnyKonfig({ prepisyCien: { 'malba.farba.biela': { predajMj: '5', nakupMj: null } } })
    expect(t(cenyVolieb(zaklad(prepis), dl('malba'), farba).biela ?? '')).toBe('5,00 €')
    const format = dl('dlazba').parametre.find((p) => p.id === 'format') as Extract<ReturnType<typeof dl>['parametre'][number], { typ: 'cena' }>
    expect(t(cenyVolieb(zaklad(prazdnyKonfig()), dl('dlazba'), format).f80x80 ?? '')).toBe('46,00 €')
    expect(cenyVolieb(zaklad(prazdnyKonfig({ ceny: {} }), null), dl('dlazba'), format)).toEqual({})
    expect(t(textPriplatku('15'))).toBe('+15 %')
    expect(textPriplatku('0')).toBe('')
    expect(krokyDefinicie(DEF).map((k) => [k.id, k.nazov])).toEqual(DEF.kroky.map((k) => [`d:${k.id}`, k.nazov]))
  })

  it('cena dlaždice, prepínač bez „/ ks“, bez ceny štítok, vlastná práca z miestností', () => {
    expect(t(cenaHlavicky(zaklad(prazdnyKonfig()), dl('omietka'), null).text)).toBe('4,80 € / m²')
    expect(t(cenaHlavicky(zaklad(prazdnyKonfig()), dl('doprava'), null).text)).toBe('75,00 €')
    expect(cenaHlavicky(zaklad(prazdnyKonfig()), dl('vzt'), null)).toEqual({ text: 'bez ceny', bezCeny: true })
    const p = pridajVlastnuPracu(kontext('w'), prazdnyKonfig(), { krok: 'zaver', nazov: 'Lišta', mj: 'bm', cena: '12', zdroj: { velicina: 'obvod' }, katalog: null }, { prirazka: '0.2', predajKatalogu: null })
    if (!p.ok) throw new Error(p.chyba)
    const v = p.konfig.vlastneDlazdice[0]!
    const d = { ...dl('omietka'), id: v.id, mj: 'bm', parametre: [], cena: { druh: 'ziadna' as const }, mnozstvo: { druh: 'miestnosti' as const, cleny: [], predvoleneMiestnosti: { druh: 'vsetky' as const }, odhadPriVlastnom: null } }
    expect(t(cenaHlavicky(zaklad(p.konfig), d, v).text)).toBe('12,00 € / bm · z miestností (obvod)')
    expect(t(textZapnutej({ presne: '780.548', zaokruhlene: '780.55' }, 2, true))).toBe('spolu 780,55 € · 2×')
    expect(t(textZapnutej({ presne: '1', zaokruhlene: '1' }, 2, false))).toBe('spolu 1,00 €')
  })
})

describe('výskyt: krátky popis, rozpis, cena, súčasti', () => {
  const k = kontext()
  const dlazba = zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig

  it('krátky popis a rozpis „Kúpeľňa 4,32 + WC 1,35 = 5,67 m²“', () => {
    const g = generujModul(vstup01(zvolParameter(dlazba, 'dlazba', 'v01', 'klad', 'diag')))
    const v = g.vyskyty.v01!
    expect(v.kratko).toBe('60 × 60 · Diagonálne · Kúpeľňa, WC')
    const r = rozpisVyskytu(DEF, dl('dlazba'), v)
    expect(r.casti.map((c) => [c.nazov, c.hodnota])).toEqual([
      ['Kúpeľňa', '4,32'],
      ['WC', '1,35'],
    ])
    expect(t(r.spolu ?? '')).toBe('5,67 m²')
    expect(r.prazdne).toBeNull()
    const jedna = rozpisVyskytu(DEF, dl('dlazba'), generujModul(vstup01(prepniMiestnost(DEF, dlazba, 'dlazba', 'v01', 'm6').konfig)).vyskyty.v01!)
    expect(jedna).toMatchObject({ spolu: null, jednotka: 'm²' })
    const ziadna = rozpisVyskytu(DEF, dl('dlazba'), generujModul(vstup01(prepniMiestnost(DEF, prepniMiestnost(DEF, dlazba, 'dlazba', 'v01', 'm6').konfig, 'dlazba', 'v01', 'm5').konfig)).vyskyty.v01!)
    expect(ziadna.prazdne).toBe('Vyberte aspoň jednu miestnosť.')
  })

  it('rozpis s odpočtom (biela maľba − farebná stena) a odvodený silikón', () => {
    const km = kontext('m')
    let m = zapniDlazdicu(km, prazdnyKonfig(), 'malba').konfig
    m = pridajVyskyt(km, m, 'malba').konfig
    m = prepniMiestnost(DEF, m, 'malba', 'm02', 'm1').konfig
    const g = generujModul(vstup01(m))
    const r = rozpisVyskytu(DEF, dl('malba'), g.vyskyty.m01!)
    expect(r.casti[0]?.odpocty).toBe('− 10,40 farebná')
    let o = zapniDlazdicu(kontext('o'), prazdnyKonfig(), 'obklad').konfig
    o = zapniDlazdicu(kontext('s'), o, 'silikon').konfig
    const s = rozpisVyskytu(DEF, dl('silikon'), generujModul(vstup01(o)).vyskyty.s01!)
    expect(s.uvod).toBe('obvod miestností – Obklad stien:')
    expect(s.casti.map((c) => c.hodnota)).toEqual(['8,40'])
    const bez = rozpisVyskytu(DEF, dl('silikon'), generujModul(vstup01(zapniDlazdicu(kontext('s'), zapniDlazdicu(kontext('o'), prazdnyKonfig(), 'obklad').konfig, 'silikon').konfig)).vyskyty.s01!)
    expect(bez.casti).toHaveLength(1)
  })

  it('cena: z cenníka 42,00 €; diagonálne + 15 % = 48,30 €; upravené 50 € = 57,50 € · pôvodne 42,00 €', () => {
    const diag = zvolParameter(dlazba, 'dlazba', 'v01', 'klad', 'diag')
    const c = cenaPohladu(zaklad(diag), generujModul(vstup01(diag)).vyskyty.v01!.cena, 'm²')
    expect(c).toMatchObject({ kluc: 'dlazba.format.f60x60', zdroj: 'cennik', popis: 'formát do 60 cm', predajMj: '42', nakupMj: '35', povodne: null })
    expect(c.stitok).toEqual({ text: 'z cenníka', ton: 'accent' })
    expect(c.priplatky.map(t)).toEqual(['+ 15 % diagonálne'])
    expect(t(c.poPriplatku ?? '')).toBe('48,30 € / m²')
    const up = nastavPrepisCeny(diag, 'dlazba.format.f60x60', '50', { snimka: snimka01()[idKatalogu01('Pokládka dlažby 60 x 60cm')], prirazka: '0.2' })
    const cu = cenaPohladu(zaklad(up), generujModul(vstup01(up)).vyskyty.v01!.cena, 'm²')
    expect(cu).toMatchObject({ zdroj: 'upravene', predajMj: '50', predajKatalogu: '42' })
    expect(t(cu.povodne ?? '')).toBe('pôvodne 42,00 €')
    expect(t(cu.poPriplatku ?? '')).toBe('57,50 € / m²')
    expect(stitokCeny('chyba')).toEqual({ text: 'bez ceny', ton: 'upozornenie' })
    expect(stitokCeny('priklad')).toEqual({ text: 'príklad', ton: 'neutral' })
    expect(stitokCeny('vlastna').text).toBe('vaša cena')
    // vlastná voľba 90 × 90 za 50 € diagonálne = 57,50 € / m² so štítkom „vaša cena“
    const f = vlastnaVolba(DEF.kroky[3]!.dlazdice[1]!.parametre[0] as Parameters<typeof vlastnaVolba>[0], { nazov: '', a: '90', b: '90', cena: '50', percento: null, vyska: null }, 'f')
    if (!f.ok) throw new Error(f.chyba)
    const vl = pridajVlastnuVolbu(diag, 'dlazba', 'format', 'v01', f.volba, f.cena, { snimka: undefined, prirazka: '0.2' })
    const cv = cenaPohladu(zaklad(vl), generujModul(vstup01(vl)).vyskyty.v01!.cena, 'm²')
    expect(cv.stitok.text).toBe('vaša cena')
    expect(t(cv.poPriplatku ?? '')).toBe('57,50 € / m²')
  })

  it('súčasti: zapnuté špárovanie 9,52 m² × 3,60 € = 34,27 €, vypnutý sokel „+ 139,20 €“', () => {
    const kuch = prepniMiestnost(DEF, prepniMiestnost(DEF, prepniMiestnost(DEF, dlazba, 'dlazba', 'v01', 'm5').konfig, 'dlazba', 'v01', 'm6').konfig, 'dlazba', 'v01', 'm2').konfig
    const v = generujModul(vstup01(kuch)).vyskyty.v01!
    const s = sucastiPohladu(zaklad(kuch), v.sucasti)
    expect(s.map((x) => [x.nazov, t(x.mnozstvoText), t(x.cena ?? ''), t(x.suma), x.zapnuta])).toEqual([
      ['Špárovanie', '9,52 m²', '3,60 €', '34,27 €', true],
      ['Sokel z dlažby', '11,60 bm', '12,00 €', '+ 139,20 €', false],
    ])
    expect(textSpolu(v)).toBe('Spolu so súčasťami')
    const bez = prepniSucast(kuch, 'dlazba', 'v01', 'spar', false)
    expect(textSpolu(generujModul(vstup01(bez)).vyskyty.v01!)).toBe('Spolu')
    // dvere bez ceny: súčasť kovania má pole ceny
    const d = zapniDlazdicu(kontext('d'), prazdnyKonfig(), 'intDvere').konfig
    const sd = sucastiPohladu(zaklad(d), generujModul(vstup01(d)).vyskyty.d01!.sucasti)
    expect(sd.find((x) => x.id === 'kov')).toMatchObject({ poleCeny: true, bezCeny: true, cena: null, suma: '' })
    expect(kusy(generujModul(vstup01(d)).vyskyty.d01!)).toBe('1')
  })
})

describe('miestnosti, kroky, odporúčania, rýchle štarty', () => {
  it('súhrn pásu miestností a čipy „Kde“ (podlaha v inej dlažbe)', () => {
    const s = suhrnMiestnosti(miestnostiVzoru(), { ...VYCHODZI_VYPOCET_MIESTNOSTI })
    expect([t(s.pocet), t(s.podlaha), t(s.steny)]).toEqual(['7 miestností', '68,4 m²', '195 m²'])
    expect(s.stitky.map((x) => `${x.nazov} ${t(x.podlaha)}`)).toEqual(['Obývačka 21,8 m²', 'Kuchyňa 9,5 m²', 'Spálňa 13,6 m²', 'Detská izba 10,8 m²', 'Kúpeľňa 4,3 m²', 'WC 1,4 m²', 'Chodba 7,0 m²'])
    const k = kontext()
    const dva = pridajVyskyt(k, zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig, 'dlazba').konfig
    const v2 = dva.dlazdice.dlazba!.vyskyty[1]!
    const c = cipyMiestnosti(DEF, dva, dl('dlazba'), v2, miestnostiVzoru())
    expect(c.cipy.filter((x) => x.inde).map((x) => x.kod)).toEqual(['m5', 'm6'])
    expect(c.vsetky).toBe(false)
    const v1 = dva.dlazdice.dlazba!.vyskyty[0]!
    expect(cipyMiestnosti(DEF, dva, dl('dlazba'), v1, miestnostiVzoru()).cipy.filter((x) => x.vybrana).map((x) => x.kod)).toEqual(['m5', 'm6'])
  })

  it('pás krokov „1 · 259 €“, hlavička dlaždice, detaily obkladu, odporúčanie kontajnera s odhadom', () => {
    const k = kontext()
    const { vm, gen, modul, konfig } = poKliku(zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig)
    const s = suhrny(DEF, gen, idPodlaKluca(modul.polozky), vm)
    expect(t(s.kroky.podlahy?.text ?? '')).toBe('1 · 259 €')
    expect(s.kroky.buranie?.text).toBe('')
    expect(s.dlazdice.dlazba?.zaokruhlene).toBe('258.55')
    expect(s.vyskyty.v01?.zaokruhlene).toBe('258.55')
    expect(detailyViditelne({ definicia: DEF, konfig }, DEF.kroky[4]!)).toBe(false)
    expect(detailyViditelne({ definicia: DEF, konfig: zapniDlazdicu(k, konfig, 'obklad').konfig }, DEF.kroky[4]!)).toBe(true)
    expect(odporucaniaKroku(zaklad(konfig), DEF.kroky[3]!).map((o) => [o.text, t(o.odhad)])).toEqual([['Pod novú podlahu sa zvyčajne robí nivelizácia', '533,18 €']])
    const om = zapniDlazdicu(k, prazdnyKonfig(), 'omietka').konfig
    expect(odporucaniaKroku(zaklad(om), DEF.kroky[0]!).map((o) => [o.dlazdica, t(o.odhad)])).toEqual([['kontajner', '192,00 €']])
    expect(odporucaniaKroku(zaklad(zapniDlazdicu(k, om, 'kontajner').konfig), DEF.kroky[0]!)).toEqual([])
    // skrytá dlaždica (Správa) sa neodporúča; v kroku sa ponúka iba zapnutá, Čitateľ vidí iba zapnuté
    const skryty = { ...DEF, kroky: DEF.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'kontajner' ? { ...d, skryta: true } : d)) })) }
    expect(odporucaniaKroku({ ...zaklad(om), definicia: skryty }, skryty.kroky[0]!)).toEqual([])
    expect(ponukaDlazdicu(om, { id: 'kontajner', skryta: true }, true)).toBe(false)
    expect(ponukaDlazdicu(zapniDlazdicu(k, om, 'kontajner').konfig, { id: 'kontajner', skryta: true }, true)).toBe(true)
    expect(ponukaDlazdicu(om, { id: 'kontajner' }, true)).toBe(true)
    expect(ponukaDlazdicu(om, { id: 'kontajner' }, false)).toBe(false)
    expect(krokDlazdice(DEF, konfig, 'silikon')).toBe('obklady')
    expect(krokDlazdice(DEF, konfig, 'nie')).toBeNull()
  })

  it('rýchle štarty s odhadom: Kompletná rekonštrukcia 30 položiek · 11 479 €', () => {
    const r = rychleStarty(zaklad(prazdnyKonfig()))
    expect(r.map((x) => [x.nazov, t(x.popis)])).toEqual([
      ['Kompletná rekonštrukcia bytu', '30 položiek · 11 479 €'],
      ['Kúpeľňa', expect.stringMatching(/^\d+ položiek · [\d ]+ €$/) as unknown as string],
      ['Maľovanie a podlahy', expect.stringMatching(/^\d+ položi(ek|ky) · [\d ]+ €$/) as unknown as string],
    ])
    expect(bezVyskytu(prazdnyKonfig())).toBe(true)
    expect(bezVyskytu(zapniDlazdicu(kontext(), prazdnyKonfig(), 'dlazba').konfig)).toBe(false)
  })
})

describe('rozpočet naživo', () => {
  it('riadky po krokoch, pôvodné položky (N) · suma, prvý cieľ „bez ceny“', () => {
    // rozpočet s pôvodnou položkou (bez konfigKluc) v module 01
    const r0 = rozpocet01()
    const sek = aplikujDavku(r0, pridajSekciu('stavba-praca', 's-povodna', 'Práce búracie'))
    if (!sek.ok) throw new Error(sek.chyba.sprava)
    const pov = aplikujDavku(sek.rozpocet, pridajPolozku('stavba-praca', 's-povodna', novaPolozka('p-1', { predmet: 'Búranie jadra', mj: 'kpl', mnozstvo: '1', nakupMj: '100' })))
    if (!pov.ok) throw new Error(pov.chyba.sprava)
    const k = kontext()
    let konfig = zapniDlazdicu(k, prazdnyKonfig(), 'dlazba').konfig
    konfig = zapniDlazdicu(k, konfig, 'intDvere').konfig
    const { vm, gen, modul } = poKliku(konfig, pov.rozpocet)
    const z = zoznamRozpoctu(DEF, gen, modul.polozky, vm)
    expect(z.kroky.map((x) => [x.nazov, t(x.suma), x.riadky.length])).toEqual([
      ['Dvere', '0,00 €', 2],
      ['Podlahy', '258,55 €', 2],
    ])
    const r = z.kroky[1]!.riadky[0]!
    expect([r.predmet, t(r.mnozstvo), t(r.cena ?? ''), t(r.suma), r.sucast]).toEqual(['Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC', '5,67 m²', '42,00 €', '238,14 €', false])
    expect(z.kroky[1]!.riadky[1]!.sucast).toBe(true)
    expect(z.kroky[0]!.riadky[0]).toMatchObject({ bezCeny: true, cena: null, suma: '—' })
    expect(z.povodne).toMatchObject({ pocet: 1, nazov: 'Pôvodné položky (1)' })
    expect(t(z.povodne?.suma ?? '')).toBe('120,00 €')
    expect(z.bezCeny).toBe(2)
    expect(z.prvaBezCeny).toMatchObject({ druh: 'vyskyt', dlazdica: 'intDvere', krok: 'dvere', sucast: null })
    const m = metaRozpoctu(vm, '0.23')
    expect([t(m.polozky), t(m.dph), t(m.sDph)]).toEqual(['5 položiek', 'DPH 23 % 87,07 €', '465,62 €'])
    expect(t(textBezCeny(2))).toBe('2 položky bez ceny – doplňte ich')
    expect(t(textBezCeny(1))).toBe('1 položka bez ceny – doplňte ju')
  })

  it('bez generovaných riadkov iba pôvodné; pôvodná bez ceny je cieľ skoku do tabuľky', () => {
    const r0 = rozpocet01()
    const sek = aplikujDavku(r0, pridajSekciu('stavba-praca', 's-povodna', 'Práce búracie'))
    if (!sek.ok) throw new Error(sek.chyba.sprava)
    const pov = aplikujDavku(sek.rozpocet, pridajPolozku('stavba-praca', 's-povodna', novaPolozka('p-1', { predmet: 'Búranie jadra', mj: 'kpl', mnozstvo: '1' })))
    if (!pov.ok) throw new Error(pov.chyba.sprava)
    const modul = pov.rozpocet.moduly[0]!
    const vm = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' })
    const z = zoznamRozpoctu(DEF, generujModul(vstup01(prazdnyKonfig())), modul.polozky, vm)
    expect(z.kroky).toEqual([])
    expect(z.prvaBezCeny).toEqual({ druh: 'polozka', id: 'p-1' })
    const prazdny = zoznamRozpoctu(DEF, generujModul(vstup01(prazdnyKonfig())), [], vypocitajModul(rozpocet01().moduly[0]!, { vymery: null, sadzbaDph: '0.23' }))
    expect(prazdny).toEqual({ kroky: [], povodne: null, bezCeny: 0, prvaBezCeny: null })
  })
})
