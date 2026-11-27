/**
 * Pohľad konfigurátora 03 Zdravotechnika (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §5): hlavička veci „od … za kus“
 * (`cenaZaKus`), „Kde a koľko“, návrh, „Ešte sa hodí“ s čipom za viac riadkov, riadok výskytu, veta odvodeného počtu,
 * päta „Spolu za 2 ks · … za kus“, odporúčanie z iného konfigurátora a pás miestností bez plôch. Čísla zo zlatej sady
 * fázy A (SPRAVA-A §3).
 */
import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { Dlazdica, KonfigModulu, PolozkaDefinicie, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator/volby'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { CENNIK_03, definicia03, idKatalogu03, konfig03, PRIRAZKA_03, prazdnyKonfig03, snimka03, vec, vstup03 } from '@/lib/testy/zdravotechnika'
import { pridajVlastnuPracu, pridajVlastnuVolbu, rozmiestniPodlaNavrhu, vlastnaVolba, zapniDlazdicu, type KontextAkcie } from './akcie'
import {
  cenaJednehoKusu,
  cenaZaKus,
  cenyVolieb,
  jeVec,
  kdeAKolko,
  kusyDlazdice,
  maVeci,
  navrhVyskytu,
  odporucaniaKroku,
  parameterPodmienky,
  pasMiestnosti,
  riadokVeci,
  rychleStarty,
  skladaSaZRiadkov,
  skupinaPohladu,
  suhrnMiestnostiBezPloch,
  textPrazdnehoRozpoctu,
  textSpoluVeci,
  textZapnutejVeci,
  vetaBezMnozstva,
  vetaOdvodenehoPoctu,
  type ZakladPohladu,
} from './pohlad'

const DEF = definicia03()
const M = miestnostiVzoru()
const NB = '\u00a0'
const t = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')
const kod = (nazov: string) => M.find((m) => m.nazov === nazov)?.kod as string
const dl = (id: string) => najdiDlazdicu(DEF, id) as Dlazdica
const z = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({
  definicia: DEF,
  konfig,
  miestnosti: M,
  vypocet: { ...V },
  prirazka: PRIRAZKA_03,
  cenyDefinicie: snimka03(),
  ...x,
})
const kontext = (): KontextAkcie => ({ definicia: DEF, miestnosti: M, vypocet: { ...V }, noveId: idVyskytov('n') })
const gen = (konfig: KonfigModulu) => generujModul(vstup03(konfig))
const TYP = () => dl('radiator').parametre[1] as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>
/** Vlastný radiátor „Korado 22“ (cena za kus alebo bez ceny) zvolený vo výskyte `x` (ak je). */
function vlastnyRadiator(konfig: KonfigModulu, cena: string | null): { konfig: KonfigModulu; volba: string } {
  const v = vlastnaVolba(TYP(), { nazov: 'Korado 22', a: null, b: null, cena, percento: null, vyska: null }, '1')
  if (!v.ok) {
    if (cena !== null) throw new Error(v.chyba)
    // bez ceny formulár voľbu nepustí – vlastná voľba bez prepisu (cena chýba)
    const volba = { id: 'x-1', nazov: 'Korado 22', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }
    return { konfig: { ...konfig, vlastneVolby: { 'radiator.typ': [volba] } }, volba: volba.id }
  }
  return { konfig: pridajVlastnuVolbu(konfig, 'radiator', 'typ', 'x', v.volba, v.cena, { snimka: undefined, prirazka: PRIRAZKA_03 }), volba: v.volba.id }
}

describe('veci – tvar definície rozhoduje (bez kódu modulu)', () => {
  it('vec = kusy po miestnostiach; riadky s prepínačom má vec aj dlaždica bez hlavného riadku (Rozvody)', () => {
    expect(jeVec(dl('wc'))).toBe(true)
    expect(jeVec(dl('rozvody'))).toBe(false)
    expect(skladaSaZRiadkov(dl('rozvody'))).toBe(true)
    expect(skladaSaZRiadkov(dl('merace'))).toBe(false)
    expect(maVeci(DEF)).toBe(true)
    expect(maVeci(definicia01())).toBe(false)
    expect(textPrazdnehoRozpoctu(DEF, false)).toBe('Kliknite na vec a hneď uvidíte cenu.')
    expect(textPrazdnehoRozpoctu(definicia01(), false)).toBe('Kliknite na prácu a hneď uvidíte cenu.')
    expect(textPrazdnehoRozpoctu(definicia02(), true)).toBe('Pridajte materiál k práci a hneď uvidíte cenu.')
  })

  it('pás miestností: 03 bez plôch (štítky s oknom), 01 s plochami, 02 bez pásu; súhrn „7 miestností · 4 s oknom“', () => {
    // `okna`: definícia používa okná miestností (radiátor „do každej miestnosti s oknom“) – štítky s oknom ostávajú
    expect(pasMiestnosti(DEF)).toEqual({ ukaz: true, plochy: false, okna: true })
    expect(pasMiestnosti(definicia01())).toEqual({ ukaz: true, plochy: true, okna: true })
    expect(pasMiestnosti(definicia02())).toEqual({ ukaz: false, plochy: false, okna: false })
    expect(t(suhrnMiestnostiBezPloch(M))).toBe('7 miestností · 4 s oknom')
    expect(t(suhrnMiestnostiBezPloch(M.slice(4, 5)))).toBe('1 miestnosť · bez okna')
    expect(suhrnMiestnostiBezPloch([])).toBe('')
  })
})

describe('cenaZaKus – „od … za kus“ cez kombinácie volieb (engine)', () => {
  it('zlatá sada na kus: WC 141,57 · umývadlo od 61,60 · vaňa 133,50 · radiátor od 93,50; Rozvody paušál 880,00 bez „za kus“', () => {
    const p = z(prazdnyKonfig03())
    expect(t(cenaZaKus(p, dl('wc')).text)).toBe('od 141,57 € za kus')
    expect(t(cenaZaKus(p, dl('umyvadlo')).text)).toBe('od 61,60 € za kus')
    expect(t(cenaZaKus(p, dl('vana')).text)).toBe('od 133,50 € za kus')
    expect(t(cenaZaKus(p, dl('pracka')).text)).toBe('od 55,00 € za kus')
    expect(t(cenaZaKus(p, dl('radiator')).text)).toBe('od 93,50 € za kus')
    expect(t(cenaZaKus(p, dl('rozvody')).text)).toBe('880,00 €')
  })

  it('prepis podľa položky cenníka (k-<Ventil rohový> = 6 €) platí v hlavičke; vlastná voľba bez ceny sa neráta; bez ceny štítok', () => {
    const prepis = prazdnyKonfig03({ prepisyCien: { [`k-${idKatalogu03('Ventil rohový')}`]: { predajMj: '6', nakupMj: null } } })
    expect(t(cenaZaKus(z(prepis), dl('wc')).text)).toBe('od 141,63 € za kus')
    const bez = vlastnyRadiator(prazdnyKonfig03(), null)
    expect(t(cenaZaKus(z(bez.konfig), dl('radiator')).text)).toBe('od 93,50 € za kus')
    const lacny = vlastnyRadiator(prazdnyKonfig03(), '10')
    expect(t(cenaZaKus(z(lacny.konfig), dl('radiator')).text)).toBe('od 93,50 € za kus')
    const bezCien = z(prazdnyKonfig03({ ceny: {} }), { cenyDefinicie: {} })
    expect(cenaZaKus(bezCien, dl('wc'))).toEqual({ text: 'bez ceny', bezCeny: true })
  })

  it('cena jedného kusu výskytu: voľby a vypnutý riadok výskytu; riadky „podľa pripojení“ sa nerátajú', () => {
    const p = z(prazdnyKonfig03())
    expect(cenaJednehoKusu(p, dl('umyvadlo'), { id: 'u', parametre: { bat: 'podom' }, sucasti: {} })?.zaokruhlene).toBe('111.10')
    expect(cenaJednehoKusu(p, dl('wc'), { id: 'w', parametre: {}, sucasti: { predstena: { zapnuta: false } } })?.zaokruhlene).toBe('48.07')
    expect(cenaJednehoKusu(p, dl('rozvody'), { id: 'r', parametre: { ako: 'pripojenia' }, sucasti: {} })).toBeNull()
  })
})

describe('zapnutá vec, riadok výskytu, päta', () => {
  it('„2 ks · spolu 283,14 €“ z kusov všetkých výskytov; riadok „Kúpeľňa, WC“ · „2 ks“; päta „Spolu za 2 ks · 141,57 € za kus“', () => {
    const k = konfig03({ wc: [vec('w', { [kod('WC')]: 1, [kod('Kúpeľňa')]: 1 })] })
    const g = gen(k)
    expect(kusyDlazdice(g, k, 'wc')).toBe('2')
    expect(t(textZapnutejVeci({ presne: '283.14', zaokruhlene: '283.14' }, '2'))).toBe('2 ks · spolu 283,14 €')
    const v = k.dlazdice.wc!.vyskyty[0]!
    expect(riadokVeci(z(k), dl('wc'), v, g.vyskyty.w!)).toEqual({ kratko: 'Kúpeľňa, WC', mnozstvo: `2${NB}ks` })
    expect(t(textSpoluVeci(z(k), dl('wc'), v, g.vyskyty.w!))).toBe('Spolu za 2 ks · 141,57 € za kus')
  })

  it('umývadlo podomietkové: „Kúpeľňa · podomietková batéria“; vlastná položka výskytu sa ráta do ceny kusu', () => {
    const k = konfig03({ umyvadlo: [vec('u', { [kod('Kúpeľňa')]: 1 }, 0, { parametre: { bat: 'podom' } })] })
    const v = k.dlazdice.umyvadlo!.vyskyty[0]!
    expect(riadokVeci(z(k), dl('umyvadlo'), v, gen(k).vyskyty.u!).kratko).toBe('Kúpeľňa · podomietková batéria')
    const s = pridajVlastnuPracu(kontext(), k, { krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', cena: '20', zdroj: 'kusyVeci', katalog: null, vyskyt: 'u' }, { prirazka: PRIRAZKA_03, predajKatalogu: null })
    if (!s.ok) throw new Error(s.chyba)
    expect(t(textSpoluVeci(z(s.konfig), dl('umyvadlo'), v, generujModul(vstup03(s.konfig)).vyskyty.u!))).toBe('Spolu za 1 ks · 131,10 € za kus')
    // bez názvu: pri veci aj pri „Vlastnej položke“ kroku definície s vecami „položky“ (01 a 02 ostávajú pri „práce“)
    const bez = (x: { vyskyt?: string }) => pridajVlastnuPracu(kontext(), k, { krok: 'kupelna', nazov: ' ', mj: 'ks', cena: '20', zdroj: 'kusyVeci', katalog: null, ...x }, { prirazka: PRIRAZKA_03, predajKatalogu: null })
    expect(bez({ vyskyt: 'u' })).toEqual({ ok: false, pole: 'nazov', chyba: 'Doplňte názov položky.' })
    expect(bez({})).toEqual({ ok: false, pole: 'nazov', chyba: 'Doplňte názov položky.' })
  })

  it('kusy zo zaniknutej miestnosti sú v riadku pod „Inde“; Rozvody: zvolená voľba celým názvom a počet pripojení', () => {
    const k = konfig03({ wc: [vec('w', { [kod('WC')]: 1, m99: 2 })] })
    expect(riadokVeci(z(k), dl('wc'), k.dlazdice.wc!.vyskyty[0]!, gen(k).vyskyty.w!)).toEqual({ kratko: `WC, Inde 2×`, mnozstvo: `3${NB}ks` })
    const r = (ako: string) => konfig03({ rozvody: [vec('r', {}, 0, { parametre: { ako }, rozmiestnenie: undefined })], wc: [vec('w', { [kod('WC')]: 1 })], umyvadlo: [vec('u', { [kod('Kúpeľňa')]: 2 })], drez: [vec('d', { [kod('Kuchyňa')]: 1 })] })
    const pr = r('pripojenia')
    expect(riadokVeci(z(pr), dl('rozvody'), pr.dlazdice.rozvody!.vyskyty[0]!, gen(pr).vyskyty.r!)).toEqual({ kratko: 'Podľa počtu pripojení', mnozstvo: `4${NB}pripojenia` })
    const pa = r('pausal')
    expect(riadokVeci(z(pa), dl('rozvody'), pa.dlazdice.rozvody!.vyskyty[0]!, gen(pa).vyskyty.r!)).toEqual({ kratko: 'Paušálom za byt', mnozstvo: `1${NB}set` })
    expect(textSpoluVeci(z(pa), dl('rozvody'), pa.dlazdice.rozvody!.vyskyty[0]!, gen(pa).vyskyty.r!)).toBe('Spolu')
  })
})

describe('Rozvody – veta odvodeného počtu', () => {
  it('„4 pripojenia – podľa toho, čo ste vybrali v ďalších krokoch.“ + rozpis; nula „Zatiaľ 0 pripojení – rátajú sa: …“', () => {
    const k = konfig03({
      rozvody: [vec('r', {}, 0, { parametre: { ako: 'pripojenia' }, rozmiestnenie: undefined })],
      wc: [vec('w', { [kod('WC')]: 1 })],
      umyvadlo: [vec('u', { [kod('Kúpeľňa')]: 2 })],
      drez: [vec('d', { [kod('Kuchyňa')]: 1 })],
      radiator: [vec('x', { [kod('Obývačka')]: 1 })],
    })
    const s = gen(k).vyskyty.r!.sucasti.find((x) => x.id === 'pripojenia')!
    const v = vetaOdvodenehoPoctu(DEF, dl('rozvody'), s)!
    expect(v.casti.map((c) => [t(c.text), c.tucne])).toEqual([
      ['4 pripojenia', true],
      [' – podľa toho, čo ste vybrali v ďalších krokoch.', false],
    ])
    expect(v.rozpis).toBe('WC závesné 1 · Umývadlo 2 · Drez 1')
    const nula = konfig03({ rozvody: [vec('r', {}, 0, { parametre: { ako: 'pripojenia' }, rozmiestnenie: undefined })] })
    const s0 = gen(nula).vyskyty.r!.sucasti.find((x) => x.id === 'pripojenia')!
    expect(t(vetaOdvodenehoPoctu(DEF, dl('rozvody'), s0)!.casti[0]!.text)).toBe('Zatiaľ 0 pripojení – rátajú sa: WC závesné, Umývadlo, Sprchový kút, Vaňa, Práčka, Drez, Umývačka riadu.')
    expect(vetaOdvodenehoPoctu(DEF, dl('rozvody'), { zDlazdic: undefined })).toBeNull()
    expect(parameterPodmienky(dl('rozvody').sucasti[1]!.podmienka)).toBe('ako')
    expect(parameterPodmienky(dl('radiator').sucasti.find((x) => x.id === 'teleso')!.podmienka)).toBeNull()
    expect(parameterPodmienky(undefined)).toBeNull()
  })

  it('riadok s 0 pripojeniami sa v „Z čoho sa to skladá“ nekreslí; paušál má jeden riadok', () => {
    const nula = konfig03({ rozvody: [vec('r', {}, 0, { parametre: { ako: 'pripojenia' }, rozmiestnenie: undefined })] })
    const v = nula.dlazdice.rozvody!.vyskyty[0]!
    expect(skupinaPohladu(z(nula), dl('rozvody'), v, gen(nula).vyskyty.r!, {}).riadky).toEqual([])
    const pa = konfig03({ rozvody: [vec('r', {}, 0, { parametre: { ako: 'pausal' }, rozmiestnenie: undefined })] })
    expect(skupinaPohladu(z(pa), dl('rozvody'), pa.dlazdice.rozvody!.vyskyty[0]!, gen(pa).vyskyty.r!, {}).riadky.map((r) => r.id)).toEqual(['byt'])
  })
})

describe('„Kde a koľko“ a návrh', () => {
  it('čipy miestností v poradí + „Inde“ s počtami, súčet; kusy z odobratej miestnosti tichou vetou', () => {
    const k = konfig03({ wc: [vec('w', { [kod('WC')]: 1, [kod('Kúpeľňa')]: 1, m99: 1 }, 1)] })
    const p = kdeAKolko(z(k), dl('wc'), k.dlazdice.wc!.vyskyty[0]!)
    expect(p.cipy.map((c) => [c.nazov, c.pocet, c.inde])).toEqual([
      ['Obývačka', 0, false],
      ['Kuchyňa', 0, false],
      ['Spálňa', 0, false],
      ['Detská izba', 0, false],
      ['Kúpeľňa', 1, false],
      ['WC', 1, false],
      ['Chodba', 0, false],
      ['Inde', 2, true],
    ])
    expect(p.cipy.at(-1)?.kod).toBeNull()
    expect(t(p.spolu)).toBe('4 ks')
    expect(t(p.zOdobratych ?? '')).toBe('1 kus pod „Inde“ je z odobratej miestnosti.')
    expect(p.navrh).toBeNull()
    const bez = kdeAKolko(z(k, { miestnosti: [] }), dl('wc'), k.dlazdice.wc!.vyskyty[0]!)
    expect(bez.cipy.map((c) => [c.nazov, c.pocet])).toEqual([['Inde', 4]])
    expect(t(bez.zOdobratych ?? '')).toBe('3 kusy pod „Inde“ sú z odobratej miestnosti.')
  })

  it('radiátor: „Do každej miestnosti s oknom · 4“, po rozmiestnení hotovo; bez miestnosti s oknom návrh nie je', () => {
    const k = konfig03({ radiator: [vec('x', { [kod('Obývačka')]: 1 })] })
    expect(navrhVyskytu(z(k), dl('radiator'))).toEqual({ text: 'Do každej miestnosti s oknom', pocet: 4, hotovo: false })
    const hotovo = rozmiestniPodlaNavrhu(kontext(), k, 'radiator', 'x')
    expect(navrhVyskytu(z(hotovo), dl('radiator'))?.hotovo).toBe(true)
    expect(navrhVyskytu(z(k, { miestnosti: M.map((m) => ({ ...m, okna: 0 })) }), dl('radiator'))).toBeNull()
    expect(navrhVyskytu(z(k), dl('wc'))).toBeNull()
  })
})

describe('„Z čoho sa to skladá“ a „Ešte sa hodí“', () => {
  const polozky: Record<Uuid, PolozkaDefinicie> = Object.fromEntries(Object.keys(CENNIK_03).map((n) => [idKatalogu03(n), { nazov: n, mj: 'ks', aktivna: true }]))

  it('WC: ľudský názov, pod ním položka cenníka, kľúč prepisu podľa položky; práčka: jeden čip za dva riadky (12,87 €)', () => {
    const k = konfig03({ wc: [vec('w', { [kod('WC')]: 2 })], pracka: [vec('p', { [kod('Kúpeľňa')]: 1 })] })
    const g = gen(k)
    const wc = skupinaPohladu(z(k), dl('wc'), k.dlazdice.wc!.vyskyty[0]!, g.vyskyty.w!, { polozky })
    expect(wc.riadky.map((r) => [r.nazov, r.polozka, t(r.mnozstvoText), t(r.suma)])[1]).toEqual(['Predstenový systém', 'Montáž predstenového systému záchodov do ľahkých stien s kovovou konštrukciou', '2 ks', '187,00 €'])
    expect(wc.riadky[4]!.cena.kluc).toBe(`k-${idKatalogu03('Ventil rohový')}`)
    const pr = skupinaPohladu(z(k), dl('pracka'), k.dlazdice.pracka!.vyskyty[0]!, g.vyskyty.p!, { polozky })
    expect(pr.riadky.map((r) => r.id)).toEqual(['zapojenie'])
    expect(pr.esteSaHodi.map((e) => [e.nazov, e.sucasti, t(e.cena ?? '')])).toEqual([['Rohový ventil s montážou', ['rvMont', 'rv'], '12,87 €']])
    const zap = konfig03({ pracka: [vec('p', { [kod('Kúpeľňa')]: 1 }, 0, { sucasti: { rvMont: { zapnuta: true }, rv: { zapnuta: true } } })] })
    const pz = skupinaPohladu(z(zap), dl('pracka'), zap.dlazdice.pracka!.vyskyty[0]!, gen(zap).vyskyty.p!, { polozky })
    expect(pz.riadky.map((r) => [r.id, r.navyse, r.cip])).toEqual([
      ['zapojenie', false, undefined],
      ['rvMont', true, ['rvMont', 'rv']],
      ['rv', true, ['rvMont', 'rv']],
    ])
    expect(pz.esteSaHodi).toEqual([])
  })

  it('radiátor: cena voľby na čipe z mapy súčasti (175,89 €), vlastný radiátor so svojou cenou; riadok telesa vie parameter ceny', () => {
    const k0 = konfig03({ radiator: [vec('x', { [kod('Obývačka')]: 1 })] })
    expect(Object.fromEntries(Object.entries(cenyVolieb(z(k0), dl('radiator'), TYP())).map(([k, v]) => [k, t(v)]))).toEqual({ d21: '175,89 €' })
    const { konfig: k, volba } = vlastnyRadiator(k0, '210')
    expect(t(cenyVolieb(z(k), dl('radiator'), TYP())[volba] ?? '')).toBe('210,00 €')
    const riadok = skupinaPohladu(z(k), dl('radiator'), k.dlazdice.radiator!.vyskyty[0]!, gen(k).vyskyty.x!, { polozky }).riadky.find((r) => r.id === 'teleso')!
    expect([riadok.polozka, riadok.parameterCeny, riadok.cena.zdroj]).toEqual(['Korado 22', 'typ', 'vlastna'])
  })
})

describe('odporúčanie z iného konfigurátora (Kúrenie)', () => {
  const k01 = () => {
    const k: KontextAkcie = { definicia: definicia01(), miestnosti: M, vypocet: { ...V }, noveId: idVyskytov('s') }
    return zapniDlazdicu(k, zapniDlazdicu(k, prazdnyKonfig(), 'stierkovanie').konfig, 'malba').konfig
  }

  it('01 so stierkovaním a maľbou: „Zložiť a vrátiť“ · 374,00 € (4 kusy), oznam po pridaní; bez 01 / vypnutý 01 nič', () => {
    const ine = { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: k01() } }
    const [o] = odporucaniaKroku(z(prazdnyKonfig03(), { ine }), DEF.kroky[3]!)
    expect(o && [o.dlazdica, o.tlacidlo, t(o.odhad), t(o.oznam ?? ''), o.start?.vyskyty]).toEqual([
      'radiator',
      'Zložiť a vrátiť',
      '374,00 €',
      'Pridané: Radiátor – zložiť a vrátiť späť (4 ks)',
      [{ dlazdica: 'radiator', miestnosti: null, parametre: { co: 'zlozit' }, mnozstvo: { druh: 'navrh' } }],
    ])
    expect(odporucaniaKroku(z(prazdnyKonfig03()), DEF.kroky[3]!)).toEqual([])
    expect(odporucaniaKroku(z(prazdnyKonfig03(), { ine: { 'stavba-praca': { ...ine['stavba-praca'], zapnuty: false } } }), DEF.kroky[3]!)).toEqual([])
    expect(odporucaniaKroku(z(prazdnyKonfig03(), { ine: { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: prazdnyKonfig() } } }), DEF.kroky[3]!)).toEqual([])
    // bez miestnosti s oknom by klik nepridal nič – odporúčanie sa neponúkne
    expect(odporucaniaKroku(z(prazdnyKonfig03(), { ine, miestnosti: M.map((m) => ({ ...m, okna: 0 })) }), DEF.kroky[3]!)).toEqual([])
    // radiátor už je – odporúčanie zmizne
    expect(odporucaniaKroku(z(konfig03({ radiator: [vec('x', { [kod('Obývačka')]: 1 })] }), { ine }), DEF.kroky[3]!)).toEqual([])
  })

  it('odporúčanie bez výskytu (Na záver): zapne dlaždicu, „Pridať“, bez vlastného oznamu', () => {
    const [o] = odporucaniaKroku(z(konfig03({ wc: [vec('w', { [kod('WC')]: 1 })] })), DEF.kroky[4]!)
    expect(o && [o.dlazdica, o.tlacidlo, t(o.odhad), o.start, o.oznam]).toEqual(['pomocny', null, '82,50 €', null, null])
  })
})

describe('Doprava bez kilometrov', () => {
  it('veta podľa MJ', () => {
    expect(vetaBezMnozstva('km')).toBe('Doplňte kilometre – kým nie sú, v rozpočte sa neráta.')
    expect(vetaBezMnozstva('m')).toBe('Doplňte množstvo – kým nie je, v rozpočte sa neráta.')
  })
})

describe('rýchle štarty s vecami (výsledok pridajZoStartu)', () => {
  it('7 miestností: Kompletná 28 položiek · 3 008 € bez vety; bez miestností: radiátor vypadne s dôvodom, iba radiátory je stíšený', () => {
    const s = rychleStarty(z(prazdnyKonfig03()))
    expect(s.map((x) => [x.id, t(x.popis), x.nepridane, x.nedostupny])).toEqual([
      ['kompletna', '28 položiek · 3 008 €', null, null],
      ['kupelna', expect.stringMatching(/^\d+ položiek · [\d ]+ €$/) as unknown as string, null, null],
      ['radiatory', expect.stringMatching(/^\d+ položi(ek|ky) · [\d ]+ €$/) as unknown as string, null, null],
    ])
    const bez = rychleStarty(z(prazdnyKonfig03(), { miestnosti: [] }))
    expect(bez.map((x) => [x.id, t(x.popis), x.nepridane, x.nedostupny])).toEqual([
      ['kompletna', '20 položiek · 1 597 €', 'Radiátor sa nepridá – zákazka nemá miestnosť s oknom', null],
      ['kupelna', '12 položiek · 454 €', null, null],
      ['radiatory', '0 položiek · 0 €', null, 'Najprv pridajte miestnosť s oknom.'],
    ])
  })

  it('viac vecí bez miesta: „A a B sa nepridajú“; rôzne miesta oddelené bodkočiarkou a v stíšenom štarte spolu', () => {
    const rebrikNavrh = { ...dl('rebrik'), navrhMnozstva: { text: 'Pri dverách', velicina: 'dvere' as const, znacka: null } }
    const d = { ...DEF, kroky: DEF.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'rebrik' ? rebrikNavrh : x)) })) }
    const navrh = (dlazdica: string) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: { druh: 'navrh' as const } })
    const starty = [
      { id: 'a', nazov: 'A', ikona: 'x', vyskyty: [navrh('radiator'), navrh('rebrik'), { dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: null }] },
      { id: 'b', nazov: 'B', ikona: 'x', vyskyty: [navrh('radiator'), navrh('rebrik')] },
    ]
    const bezOkien = M.map((m) => ({ ...m, okna: 0, dvere: 0 }))
    const s = rychleStarty(z(prazdnyKonfig03(), { definicia: { ...d, rychleStarty: starty }, miestnosti: bezOkien }))
    expect(s.map((x) => [x.nepridane, x.nedostupny])).toEqual([
      ['Radiátor sa nepridá – zákazka nemá miestnosť s oknom; Elektrický rebríkový radiátor sa nepridá – zákazka nemá miestnosť s dverami', null],
      [null, 'Najprv pridajte miestnosť s oknom a miestnosť s dverami.'],
    ])
    const dve = rychleStarty(z(prazdnyKonfig03(), { definicia: { ...DEF, rychleStarty: [{ id: 'c', nazov: 'C', ikona: 'x', vyskyty: [navrh('radiator'), { ...navrh('wc'), mnozstvo: null, miestnosti: { druh: 'soZnackou', znacky: ['garaz'] } }, { dlazdica: 'drez', miestnosti: null, parametre: {}, mnozstvo: null }] }] }, miestnosti: bezOkien }))
    expect(dve[0]?.nepridane).toBe('Radiátor sa nepridá – zákazka nemá miestnosť s oknom; WC závesné sa nepridá – zákazka nemá vhodnú miestnosť')
  })
})
