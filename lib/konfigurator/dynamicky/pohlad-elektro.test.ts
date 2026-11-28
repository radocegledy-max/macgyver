/**
 * Pohľad konfigurátora 04 Elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5, UKS 1 – 14): sumy vecí a krokov
 * z častí zlúčených riadkov, mriežka (stĺpce, prázdny stĺpec, „Inde“, „Navrhnúť“, karty), názvy stĺpcov, pás zvyčajných
 * počtov, rozpočet po sekciách s rozpisom „odkiaľ“, súhrn káblov, veta deliteľa, pole „na kus“, rýchle štarty
 * a odporúčanie „Pridať oboje“. Kontrolné čísla sú zo zlatej sady §3.6 (fáza A) – na cent.
 */
import { describe, expect, it } from 'vitest'
import { vypocitajModul, type Rozpocet } from '@/lib/kalkulacia'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { Dlazdica, KonfigModulu, Krok } from '@/lib/kalkulacia/konfigurator/typy'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator/volby'
import { SEKCIE_04 } from '@/lib/data/jadro/definicie/elektroinstalacia'
import { aplikujDavku } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { DEFINICIA_04_ID, definicia04, konfig04, miestnostiSablony04, miestnostiStarsie04, PRIRAZKA_04, prazdnyKonfig04, rozpocet04, snimka04, vec04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import { definicia03, konfig03, vec as vec03 } from '@/lib/testy/zdravotechnika'
import { nastavCisloSucasti, nastavKusyVMiestnosti, odoberRiadok, pridajVyskyt, rychlyStart, vyplnZvycajne, zvolParameter, type KontextAkcie } from './akcie'
import {
  cenaKusuStlpca,
  doPolaCeny,
  idPodlaKluca,
  malym,
  mriezka,
  naKusRiadku,
  nazvyStlpcov,
  odporucaniaKroku,
  pasMiestnosti,
  pasZvycajnych,
  rychleStarty,
  skupinaPohladu,
  suhrnMiestnostiBezPloch,
  suhrnRiadkovKroku,
  suhrny,
  textPrazdnehoRozpoctu,
  ukazanieZmeny,
  vetaDelitela,
  virtualnyKonfig,
  zakladSum,
  zoznamRozpoctu,
  type ZakladPohladu,
} from './pohlad'
import { operacieKonfiguratora } from './zosuladenie'

const DEF = definicia04()
const DEFINICIE = { [DEFINICIA_04_ID]: DEF }
const M = miestnostiSablony04()
const NB = ' '
const t = (s: string) => s.replace(/[  ]/g, ' ')
const kod = (nazov: string) => M.find((m) => m.nazov === nazov)?.kod as string
const dl = (id: string) => najdiDlazdicu(DEF, id) as Dlazdica
const krok = (id: string) => DEF.kroky.find((k) => k.id === id) as Krok
const kontext = (miestnosti = M): KontextAkcie => ({ definicia: DEF, miestnosti, vypocet: { ...V }, noveId: idVyskytov('n') })
const z = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({ definicia: DEF, konfig, miestnosti: M, vypocet: { ...V }, prirazka: PRIRAZKA_04, cenyDefinicie: snimka04(), ...x })

/** Sekcie novej zákazky v poradí šablóny (cenník Elektroinštalácia). */
const SEKCIE = Object.values(SEKCIE_04).map((nazov, i) => ({ id: `s${i + 1}`, nazov, poradie: i + 1 }))

/** Rozpočet po kliknutí (voľby + zosúladené riadky ako `vykonaj` v rozhraní) a výsledok modulu. */
function poKliku(konfig: KonfigModulu, miestnosti = M) {
  const r0: Rozpocet = rozpocet04(null, miestnosti)
  r0.moduly[0]!.sekcie = SEKCIE.map((s) => ({ ...s }))
  const ops = operacieKonfiguratora(r0, DEFINICIE, { modul: 'elektroinstalacia', konfig }, idVyskytov('p'), { ceny: snimka04() })
  const v = aplikujDavku(r0, ops)
  if (!v.ok) throw new Error(v.chyba.sprava)
  const modul = v.rozpocet.moduly[0]!
  const vm = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' })
  const gen = generujModul({ definicia: DEF, konfig: modul.konfig!, miestnosti, vypocet: { ...V }, zdroje: {} })
  const ids = idPodlaKluca(modul.polozky)
  const sumy = zakladSum(gen, ids, vm, modul.prirazka)
  return { modul, vm, gen, ids, sumy, konfig: modul.konfig! }
}

const kompletna = () => poKliku(rychlyStart(kontext(), prazdnyKonfig04(), 'kompletna'))

describe('sumy vecí a krokov z častí zlúčených riadkov (SPRAVA-A bod 7)', () => {
  it('Kompletná: 34 položiek, 2 969,40 €; kroky 1 631,56 · 0 · 462,88 · 764,50 · 110,46; veci 743,57 · 319,18 · 365,20 · 203,62', () => {
    const k = kompletna()
    expect(k.vm.pocetPoloziek).toBe(34)
    expect(k.vm.predaj.zaokruhlene).toBe('2969.40')
    const s = suhrny(DEF, k.gen, k.sumy.ids, k.sumy.vm)
    expect(Object.fromEntries(Object.entries(s.kroky).map(([id, x]) => [id, x.suma.zaokruhlene]))).toEqual({ miestnosti: '1631.56', spotrebice: '0.00', rozvadzac: '462.88', sekanie: '764.50', zaver: '110.46' })
    expect(Object.fromEntries(Object.entries(s.kroky).map(([id, x]) => [id, t(x.text)]))).toEqual({ miestnosti: '4 · 1 632 €', spotrebice: '', rozvadzac: '2 · 463 €', sekanie: '3 · 765 €', zaver: '2 · 110 €' })
    expect(['zasuvky', 'vypinace', 'svetla', 'internet'].map((id) => s.dlazdice[id]?.zaokruhlene)).toEqual(['743.57', '319.18', '365.20', '203.62'])
    expect(s.dlazdice.rozvadzac?.zaokruhlene).toBe('443.08')
    // bez časti by boli 0 € (dnešný súčet podľa kľúča výskytu) – základ súm je engine nad časťami
    expect(suhrny(DEF, k.gen, k.ids, k.vm).dlazdice.zasuvky?.zaokruhlene).toBe('0.00')
  })

  it('bez zlúčených riadkov (01 – 03) je základ súm ten istý objekt – nič sa nepočíta znova', () => {
    const vm = vypocitajModul(rozpocet04().moduly[0]!, { vymery: null, sadzbaDph: '0' })
    const ids = new Map<string, string>()
    expect(zakladSum({ riadky: [] }, ids, vm, '0.1')).toEqual({ ids, vm })
  })

  it('prázdny stĺpec mriežky sa v páse krokov neráta ako pridaná vec', () => {
    const k = poKliku(konfig04({ zasuvky: [vec04('z', {})] }))
    expect(suhrny(DEF, k.gen, k.sumy.ids, k.sumy.vm).kroky.miestnosti?.text).toBe('')
  })
})

describe('rozpočet naživo po sekciách firmy so zlúčenými riadkami (§5, UKS 7 a 14)', () => {
  it('Kompletná: sekcie v poradí modulu so sumami 369,62 · 185,68 · 271,41 · 1 852,29 · 290,40; riadok s „odkiaľ“ a časťami', () => {
    const k = kompletna()
    const r = zoznamRozpoctu(DEF, k.gen, k.modul.polozky, k.vm, { sekcie: k.modul.sekcie, konfig: k.konfig })
    expect(r.kroky.map((x) => [x.nazov, t(x.suma), x.riadky.length])).toEqual([
      ['Elektroinštalačný materiál', '369,62 €', 8],
      ['Rozvádzač', '185,68 €', 7],
      ['Zásuvky a vypínače', '271,41 €', 7],
      ['Elektromontážne práce', '1 852,29 €', 11],
      ['Montáž svietidiel a pripojenie iných spotrebičov', '290,40 €', 1],
    ])
    const riadok = (predmet: string) => r.kroky.flatMap((x) => x.riadky).find((x) => x.predmet === predmet)!
    expect(t(riadok('krabičky univerzálne').odkial ?? '')).toBe('zásuvky 25 · vypínače 12 · internet 3')
    expect(riadok('krabičky univerzálne').zlozenie).toHaveLength(3)
    expect([t(riadok('CYKY 3Cx2,5').mnozstvo), t(riadok('CYKY 3Cx2,5').cena ?? ''), t(riadok('CYKY 3Cx2,5').odkial ?? '')]).toEqual(['100 m', '1,54 €', 'zásuvky 25 × 4 m'])
    expect(t(riadok('B16').odkial ?? '')).toBe('1 na 4 zásuvky')
    expect(t(riadok('B10').odkial ?? '')).toBe('1 na 6 svetiel')
    expect(t(riadok('sádra inštalatérska').odkial ?? '')).toBe('1 na 3 krabice')
    expect(t(riadok('24 modulová ovrchová skriňa').odkial ?? '')).toBe('nový rozvádzač')
    // hlavný riadok dlaždice (Drážkovanie) rozpis nemá – názov položky hovorí sám
    expect(riadok('Drážkovanie do panelu - železobetón').odkial).toBeUndefined()
    // 01 – 03 a bez kontextu: po krokoch ako doteraz
    expect(zoznamRozpoctu(DEF, k.gen, k.modul.polozky, k.vm).kroky.map((x) => x.nazov)).toEqual(['Miestnosti', 'Rozvádzač a prívod', 'Sekanie a príprava', 'Na záver'])
  })

  it('✕ zlúčeného riadku vypne všetky jeho časti jednou zmenou volieb', () => {
    const k = kompletna()
    const r = zoznamRozpoctu(DEF, k.gen, k.modul.polozky, k.vm, { sekcie: k.modul.sekcie, konfig: k.konfig })
    const krabice = r.kroky.flatMap((x) => x.riadky).find((x) => x.predmet === 'krabičky univerzálne')!
    const o = odoberRiadok(k.konfig, krabice.konfigKluc as string, krabice.zlozenie)
    expect(o.casti?.map((c) => c.dlazdica)).toEqual(['zasuvky', 'vypinace', 'internet'])
    const po = poKliku(o.konfig)
    expect(po.modul.polozky.some((p) => p.predmet === 'krabičky univerzálne')).toBe(false)
    // krabice nevznikli → sadra sa nedopočíta
    expect(po.modul.polozky.some((p) => p.predmet === 'sádra inštalatérska')).toBe(false)
  })

  it('vlastná položka veci je v skupine „Vlastné položky“ na konci', async () => {
    const { pridajVlastnuPracu } = await import('./akcie')
    const zaklad = konfig04({ zasuvky: [vec04('z', { m1: 2 })] })
    const p = pridajVlastnuPracu(kontext(), zaklad, { krok: 'miestnosti', nazov: 'Rámček 2-násobný', mj: 'ks', zdroj: 'kusyVeci', cena: '4', katalog: null, vyskyt: 'z' }, { prirazka: PRIRAZKA_04, predajKatalogu: null })
    if (!p.ok) throw new Error(p.chyba)
    const k = poKliku(p.konfig)
    const r = zoznamRozpoctu(DEF, k.gen, k.modul.polozky, k.vm, { sekcie: k.modul.sekcie, konfig: k.konfig })
    expect(r.kroky.at(-1)?.nazov).toBe('Vlastné položky')
    expect(r.kroky.at(-1)?.riadky.map((x) => [x.predmet, x.odkial])).toEqual([['Rámček 2-násobný – Obývačka 2×', undefined]])
  })
})

describe('mriežka – stĺpce, riadky, prázdny stĺpec, „Navrhnúť“, karty (§5)', () => {
  const virtualne = new Map([
    ['zasuvky', 'vz'],
    ['vypinace', 'vv'],
    ['svetla', 'vs'],
    ['internet', 'vi'],
  ])

  it('prázdny modul: 4 virtuálne stĺpce „od … za kus“, 7 miestností + „Inde“, všade „Navrhnúť“ (okrem „Inde“)', () => {
    const k = poKliku(prazdnyKonfig04())
    const m = mriezka(z(k.konfig), krok('miestnosti'), k.gen, k.sumy, { upravy: true, virtualne })
    expect(m.stlpce.map((s) => [s.kluc, s.nazov, s.virtualny, t(s.hlavicka)])).toEqual([
      ['zasuvky:0', 'Zásuvky', true, 'od 29,74 € za kus'],
      ['vypinace:0', 'Vypínače', true, 'od 26,60 € za kus'],
      ['svetla:0', 'Svetlá', true, 'od 22,83 € za kus'],
      ['internet:0', 'Internet', true, 'od 67,87 € za kus'],
    ])
    expect(m.stlpce.map((s) => s.vyskyt.id)).toEqual(['vz', 'vv', 'vs', 'vi'])
    expect(m.riadky.map((r) => [r.nazov, r.inde, r.navrhnut, r.suhrn])).toEqual([
      ...['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba'].map((n) => [n, false, true, 'zatiaľ nič']),
      ['Inde', true, false, 'zatiaľ nič'],
    ])
    // Čitateľ: iba zapnuté veci
    expect(mriezka(z(k.konfig), krok('miestnosti'), k.gen, k.sumy, { upravy: false, virtualne }).stlpce).toEqual([])
  })

  it('vyplnené zvyčajnými počtami: bunky 6 / 7 / 4 …, pätka 25 / 12 / 16 / 3, hlavička „25 ks · 743,57 €“, karta „6 zásuviek · 2 vypínače …“', () => {
    const k = poKliku(vyplnZvycajne(kontext(), prazdnyKonfig04(), 'miestnosti').konfig)
    const m = mriezka(z(k.konfig), krok('miestnosti'), k.gen, k.sumy, { upravy: true, virtualne })
    expect(m.spolu).toEqual([25, 12, 16, 3])
    expect(m.stlpce[0]!.bunky.map((b) => b.pocet)).toEqual([6, 7, 4, 4, 2, 0, 2, 0])
    expect(m.stlpce.map((s) => t(s.hlavicka))).toEqual(['25 ks · 743,57 €', '12 ks · 319,18 €', '16 ks · 365,20 €', '3 ks · 203,62 €'])
    expect(t(m.stlpce[0]!.spolu)).toBe('25 ks · spolu 743,57 €')
    expect(m.riadky[0]!.suhrn.replace(/ /g, ' ')).toBe('6 zásuviek · 2 vypínače · 2 svetlá · 1 internetová zásuvka')
    expect(m.riadky[5]!.suhrn.replace(/ /g, ' ')).toBe('1 vypínač · 1 svetlo')
    expect(m.riadky.every((r) => !r.navrhnut)).toBe(true)
    expect(m.stlpce.every((s) => !s.virtualny)).toBe(true)
  })

  it('druhý stĺpec: „Zásuvky · sadrokartón“, rovnaké voľby „(2)“; kľúč stĺpca nezávisí od id výskytu; kusy odobratej miestnosti pod „Inde“', () => {
    const k0 = kontext()
    let konfig = konfig04({ zasuvky: [vec04('z1', { m1: 2 })] })
    konfig = pridajVyskyt(k0, konfig, 'zasuvky').konfig
    const druhy = konfig.dlazdice.zasuvky!.vyskyty[1]!.id
    konfig = zvolParameter(konfig, 'zasuvky', druhy, 'stena', 'sdk')
    konfig = pridajVyskyt(k0, konfig, 'zasuvky').konfig
    const k = poKliku(konfig)
    const m = mriezka(z(k.konfig), krok('miestnosti'), k.gen, k.sumy, { upravy: true, virtualne })
    expect(m.stlpce.filter((s) => s.dlazdica.id === 'zasuvky').map((s) => [s.kluc, s.nazov, s.popis, t(s.hlavicka)])).toEqual([
      ['zasuvky:0', 'Zásuvky', 'zásuvky', '2 ks · 59,49 €'],
      ['zasuvky:1', 'Zásuvky · sadrokartón', 'zásuvky – sadrokartón', 'od 23,14 € za kus'],
      ['zasuvky:2', 'Zásuvky (2)', 'zásuvky (2)', 'od 29,74 € za kus'],
    ])
    // odobratá miestnosť: kusy pod „Inde“ (bunka „Inde“ = 2)
    const bez = M.filter((x) => x.kod !== 'm1')
    const m2 = mriezka(z(k.konfig, { miestnosti: bez }), krok('miestnosti'), k.gen, k.sumy, { upravy: true, virtualne })
    expect(m2.stlpce[0]!.bunky.at(-1)).toEqual({ kod: null, pocet: 2 })
  })

  it('názvy stĺpcov: prvý ukáže voľby odlišné od predvolených, ďalší od prvého (aj voľba, ktorú prvý nemá)', () => {
    const v = (parametre: Record<string, string>) => ({ parametre })
    expect(nazvyStlpcov({ vlastneVolby: {} }, dl('vypinace'), [v({ typ: 'c5' })])).toEqual([{ nazov: 'Vypínače · sériový', popis: 'vypínače – sériový' }])
    expect(nazvyStlpcov({ vlastneVolby: {} }, dl('zasuvky'), [v({ co: 'vymena' }), v({ co: 'novy', stena: 'bet' })]).map((x) => x.nazov)).toEqual(['Zásuvky · iba výmena', 'Zásuvky · nový vývod, betón alebo panel'])
    expect(malym('TV zásuvka')).toBe('TV zásuvka')
    expect(malym('LED pás')).toBe('LED pás')
    expect(malym('Indukčná varná doska (400 V)')).toBe('indukčná varná doska (400 V)')
  })

  it('virtuálny stĺpec: zapne vec s prázdnym výskytom s daným id; zapnutú vec nemení', () => {
    const v = virtualnyKonfig(kontext(), prazdnyKonfig04(), new Map([['zasuvky', 'x1']]))
    expect(v.dlazdice.zasuvky).toEqual({ zapnuta: true, vyskyty: [{ id: 'x1', parametre: { co: 'novy', stena: 'bet' }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, rozmiestnenie: { miestnosti: {}, inde: '0' } }] })
    const zapnuta = konfig04({ zasuvky: [vec04('z', { m1: 1 })] })
    expect(virtualnyKonfig(kontext(), zapnuta, new Map([['zasuvky', 'x1']]))).toBe(zapnuta)
    // prvé číslo v prázdnom stĺpci „zhmotní“ výskyt s tým istým id
    const p = nastavKusyVMiestnosti(kontext(), v, 'zasuvky', 'x1', 'm2', 10)
    expect(p.vyskyt).toBe('x1')
    expect(p.konfig.dlazdice.zasuvky?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: { m2: '10' }, inde: '0' })
  })

  it('cena kusu stĺpca sa pamätá (rovnaký objekt pri inom počte kusov), mení sa s voľbou a „4 m na kus“', () => {
    const vy = vec04('z', { m1: 1 })
    const a = cenaKusuStlpca(z(prazdnyKonfig04()), dl('zasuvky'), vy)
    expect(cenaKusuStlpca(z(prazdnyKonfig04()), dl('zasuvky'), vec04('z', { m1: 7 }))).toBe(a)
    expect(a?.zaokruhlene).toBe('29.74')
    expect(cenaKusuStlpca(z(prazdnyKonfig04()), dl('zasuvky'), { ...vy, parametre: { stena: 'sdk' } })?.zaokruhlene).toBe('23.14')
    expect(cenaKusuStlpca(z(prazdnyKonfig04()), dl('zasuvky'), { ...vy, parametre: { co: 'vymena' } })?.zaokruhlene).toBe('10.71')
    expect(cenaKusuStlpca(z(prazdnyKonfig04()), dl('zasuvky'), { ...vy, sucasti: { kabel: { krat: '5' } } })?.zaokruhlene).toBe('31.28')
    const typ = (c: string) => cenaKusuStlpca(z(prazdnyKonfig04()), dl('vypinace'), { ...vy, parametre: { typ: c } })?.zaokruhlene
    expect(['c1', 'c5', 'c6', 'c66'].map(typ)).toEqual(['26.60', '27.98', '27.22', '28.93'])
    const sv = (c: string) => cenaKusuStlpca(z(prazdnyKonfig04()), dl('svetla'), { ...vy, parametre: { svietidlo: c } })?.zaokruhlene
    expect(['strop', 'nast', 'bez'].map(sv)).toEqual(['22.83', '19.20', '4.68'])
  })
})

describe('pás zvyčajných počtov (UKS 3)', () => {
  it('prázdny byt: celá veta s tvarmi z definície; časť vyplnená: miestnosť / miestnosti / N prázdnych; nič = null', () => {
    expect(pasZvycajnych(z(prazdnyKonfig04()), krok('miestnosti'))).toEqual({
      veta: `Zvyčajne býva v takomto byte 25${NB}zásuviek, 12${NB}vypínačov, 16${NB}svetiel a 3${NB}internetové zásuvky.`,
      kody: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'],
    })
    const vyplnene = (kody: string[]) => vyplnZvycajne(kontext(), prazdnyKonfig04(), 'miestnosti', M.filter((m) => !kody.includes(m.kod)).map((m) => m.kod)).konfig
    expect(t(pasZvycajnych(z(vyplnene([kod('Spálňa')])), krok('miestnosti'))?.veta ?? '')).toBe('V miestnosti Spálňa zvyčajne býva 4 zásuvky, 2 vypínače, 2 svetlá a 1 internetová zásuvka.')
    expect(t(pasZvycajnych(z(vyplnene([kod('Spálňa'), kod('WC'), kod('Chodba')])), krok('miestnosti'))?.veta ?? '')).toBe(
      'V miestnostiach Spálňa, WC a Chodba zvyčajne býva 6 zásuviek, 5 vypínačov, 6 svetiel a 1 internetová zásuvka.',
    )
    expect(t(pasZvycajnych(z(vyplnene(['m1', 'm2', 'm3', 'm4'])), krok('miestnosti'))?.veta ?? '')).toMatch(/^V 4 prázdnych miestnostiach zvyčajne býva 21 zásuviek/)
    expect(pasZvycajnych(z(vyplnene([])), krok('miestnosti'))).toBeNull()
    // krok bez mriežky a zákazka bez miestností – pás nie je
    expect(pasZvycajnych(z(prazdnyKonfig04()), krok('spotrebice'))).toBeNull()
    expect(pasZvycajnych(z(prazdnyKonfig04(), { miestnosti: [] }), krok('miestnosti'))).toBeNull()
    // staršia zákazka (WC bez `wc`, Chodba bez `chodba`) – iné počty, rovnaká veta
    expect(t(pasZvycajnych(z(prazdnyKonfig04(), { miestnosti: miestnostiStarsie04() }), krok('miestnosti'))?.veta ?? '')).toMatch(/^Zvyčajne býva v takomto byte 24 zásuviek, 11 vypínačov, 14 svetiel/)
  })
})

describe('riadky editora: pole „na kus“, veta deliteľa, súhrn káblov (§5)', () => {
  it('„4 m na kus → 100 m“ pri veci; RCD „2 ks“ bez šípky; upravené „pôvodne 4 m na kus“', () => {
    const k = kompletna()
    const zasuvky = k.konfig.dlazdice.zasuvky!.vyskyty[0]!
    const kabel = k.gen.vyskyty[zasuvky.id]!.sucasti.find((s) => s.id === 'kabel')!
    expect(naKusRiadku(dl('zasuvky'), kabel)).toEqual({ hodnota: '4', povodne: '4', upravene: false, jednotka: 'm na kus', vysledok: `100${NB}m`, textPovodne: `pôvodne 4${NB}m na kus` })
    const roz = k.konfig.dlazdice.rozvadzac!.vyskyty[0]!
    const rcd = k.gen.vyskyty[roz.id]!.sucasti.find((s) => s.id === 'rcd')!
    expect(naKusRiadku(dl('rozvadzac'), rcd)).toMatchObject({ hodnota: '2', jednotka: 'ks', vysledok: null })
    const p = poKliku(nastavCisloSucasti(kontext(), k.konfig, 'zasuvky', zasuvky.id, 'kabel', '5'))
    const kabel5 = p.gen.vyskyty[zasuvky.id]!.sucasti.find((s) => s.id === 'kabel')!
    expect(naKusRiadku(dl('zasuvky'), kabel5)).toMatchObject({ hodnota: '5', upravene: true, vysledok: `125${NB}m` })
    expect(naKusRiadku(dl('zasuvky'), { mnozstvo: '1', mj: 'ks' })).toBeNull()
  })

  it('veta deliteľa: „7 ks – 1 na každé [4] zásuvky · máte 25“, „každých“ od 5, pri 1 „rovnako ako“, pri nule „Zatiaľ žiadne …“', () => {
    const k = kompletna()
    const roz = k.konfig.dlazdice.rozvadzac!.vyskyty[0]!
    const b16 = () => k.gen.vyskyty[roz.id]!.sucasti.find((s) => s.id === 'b16')!
    expect(vetaDelitela(b16())).toEqual({
      pocet: `7${NB}ks`,
      pred: '1 na každé',
      delitel: '4',
      po: 'zásuvky',
      mate: 'máte 25',
      nula: null,
      upravene: false,
      povodne: 'pôvodne 1 na 4',
      nazovPola: 'Koľko zásuviek na jeden kus',
    })
    const s5 = poKliku(nastavCisloSucasti(kontext(), k.konfig, 'rozvadzac', roz.id, 'b16', '5')).gen.vyskyty[roz.id]!.sucasti.find((s) => s.id === 'b16')!
    expect(vetaDelitela(s5)).toMatchObject({ pocet: `5${NB}ks`, pred: '1 na každých', po: 'zásuviek', upravene: true })
    const s1 = poKliku(nastavCisloSucasti(kontext(), k.konfig, 'rozvadzac', roz.id, 'b16', '1')).gen.vyskyty[roz.id]!.sucasti.find((s) => s.id === 'b16')!
    expect(vetaDelitela(s1)).toMatchObject({ pocet: `25${NB}ks`, pred: '1 na', po: '– rovnako ako zásuvky' })
    const nula = poKliku(konfig04({ rozvadzac: [vypinac04('r')] })).gen.vyskyty.r!.sucasti.find((s) => s.id === 'b16')!
    expect(vetaDelitela(nula)).toMatchObject({ pocet: null, nula: 'Zatiaľ žiadne zásuvky – dopočítajú sa, keď ich pridáte.' })
    expect(vetaDelitela({ mnozstvo: '1', mj: 'ks' })).toBeNull()
  })

  it('cena v riadku editora a na čipe je predaj z cenníka (vlastná prirážka 38 %), nie nákup × prirážka modulu', () => {
    const k = kompletna()
    const zv = k.konfig.dlazdice.zasuvky!.vyskyty[0]!
    const r = skupinaPohladu(z(k.konfig), dl('zasuvky'), zv, k.gen.vyskyty[zv.id]!).riadky
    const kryt = r.find((x) => x.id === 'kryt')!
    // riadok `own` s prirážkou na 10 miest – v poli 4 desatinné miesta ako v cenníku
    expect([doPolaCeny(kryt.cena.predajMj), doPolaCeny(kryt.cena.predajKatalogu), t(kryt.suma)]).toEqual(['1,2112', '1,2112', '30,28 €'])
    expect(doPolaCeny(r.find((x) => x.id === 'pristroj')?.cena.predajMj ?? null)).toBe('1,9981')
    expect(r.find((x) => x.id === 'krabica')?.cena.predajMj).toBe('0.33')
    // 01 – 03 (bez predajZCennika): nákup × (1 + prirážka modulu)
    expect(skupinaPohladu(z(k.konfig, { definicia: { ...DEF, predajZCennika: false } }), dl('zasuvky'), zv, k.gen.vyskyty[zv.id]!).riadky.find((x) => x.id === 'kryt')?.cena.predajMj).toBe('0.96547')
  })

  it('editor: riadky veci v mriežke aj pri 0 kusoch; riadok s deliteľom pri nule ostane s vetou', () => {
    const k = poKliku(konfig04({ zasuvky: [vec04('z', {})], rozvadzac: [vypinac04('r')] }))
    const zv = k.konfig.dlazdice.zasuvky!.vyskyty[0]!
    expect(skupinaPohladu(z(k.konfig), dl('zasuvky'), zv, k.gen.vyskyty.z!).riadky.map((r) => r.id)).toEqual(['krabica', 'otvor', 'osadenie', 'pristroj', 'kryt', 'ramcek', 'montaz', 'kabel'])
    const r = skupinaPohladu(z(k.konfig), dl('rozvadzac'), k.konfig.dlazdice.rozvadzac!.vyskyty[0]!, k.gen.vyskyty.r!).riadky
    expect(r.find((x) => x.id === 'b16')?.delitel?.nula).toBe('Zatiaľ žiadne zásuvky – dopočítajú sa, keď ich pridáte.')
    expect(r.find((x) => x.id === 'rcd')?.naKus?.jednotka).toBe('ks')
  })

  it('súhrn „Káble sa rátajú samy“: zlúčené riadky so značkou kabel a rozpisom; bez káblov null', () => {
    const k = kompletna()
    const s = suhrnRiadkovKroku(z(k.konfig), krok('sekanie'), k.gen)
    expect(s?.nadpis).toBe('Káble sa rátajú samy')
    expect(s?.riadky.map((x) => [x.nazov, t(x.mnozstvo), t(x.odkial)])).toEqual([
      ['CYKY 3Cx2,5', '100 m', 'zásuvky 25 × 4 m'],
      ['CYKY 3x1,5 O', '36 m', 'vypínače 12 × 3 m'],
      ['CYKY 3Cx1,5', '80 m', 'svetlá 16 × 5 m'],
      ['FTP dátový kábel', '60 m', 'internet 3 × 20 m'],
    ])
    expect(suhrnRiadkovKroku(z(prazdnyKonfig04()), krok('sekanie'), generujModul({ definicia: DEF, konfig: prazdnyKonfig04(), miestnosti: M, vypocet: { ...V }, zdroje: {} }))).toBeNull()
    expect(suhrnRiadkovKroku(z(k.konfig), krok('miestnosti'), k.gen)).toBeNull()
  })
})

describe('rýchle štarty a odporúčania 04', () => {
  it('štarty: počet zlúčených položiek a suma; Kuchyňa bez kuchyne stíšená vetou definície', () => {
    expect(rychleStarty(z(prazdnyKonfig04())).map((s) => [s.id, t(s.popis), s.nedostupny])).toEqual([
      ['kompletna', '34 položiek · 2 969 €', null],
      ['vymena', '8 položiek · 452 €', null],
      ['kuchyna', '21 položiek · 718 €', null],
    ])
    expect(rychleStarty(z(prazdnyKonfig04())).map((s) => s.predaj)).toEqual(['2969.40', '451.69', '717.73'])
    const bezKuchyne = M.filter((m) => !m.znacky.includes('kuchyna'))
    expect(rychleStarty(z(prazdnyKonfig04(), { miestnosti: bezKuchyne })).find((s) => s.id === 'kuchyna')?.nedostupny).toBe('Zákazka nemá kuchyňu.')
  })

  it('„Pridať oboje · 711,70 €“ – odhad drážkovania a pokládky; štart odporúčania pridá obe dlaždice', () => {
    const k = poKliku(vyplnZvycajne(kontext(), prazdnyKonfig04(), 'miestnosti').konfig)
    const o = odporucaniaKroku(z(k.konfig), krok('sekanie'))
    expect(o.map((x) => [x.dlazdica, x.tlacidlo, t(x.odhad), x.oznam])).toEqual([['drazkovanie', 'Pridať oboje', '711,70 €', 'Pridané: Drážkovanie do panelu a Pokládka kabeláže do drážok']])
    expect(o[0]!.start?.vyskyty.map((v) => v.dlazdica)).toEqual(['drazkovanie', 'pokladka'])
    // rozvádzač: odhad nad 25 zásuvkami a 16 svetlami
    expect(odporucaniaKroku(z(k.konfig), krok('rozvadzac')).map((x) => [x.dlazdica, t(x.odhad)])).toEqual([
      ['rozvadzac', '443,08 €'],
      ['skrinka', '19,80 €'],
    ])
  })

  it('03 Zdravotechnika: odporúčanie s výskytom bez „aj“ ostáva (štart s jediným výskytom)', () => {
    const d3 = definicia03()
    const o = d3.kroky.flatMap((k) => k.odporucania).find((x) => x.vyskyt)
    expect(o?.aj).toBeUndefined()
    expect(konfig03({ wc: [vec03('w', { m6: 1 })] }).dlazdice.wc?.zapnuta).toBe(true)
  })
})

describe('pás miestností a prázdny rozpočet podľa tvaru definície', () => {
  it('04 okná nepoužíva – „7 miestností“; mriežka – text prázdneho rozpočtu', () => {
    expect(pasMiestnosti(DEF)).toEqual({ ukaz: true, plochy: false, okna: false })
    expect(pasMiestnosti(definicia03()).okna).toBe(true)
    expect(t(suhrnMiestnostiBezPloch(M, false))).toBe('7 miestností')
    expect(t(suhrnMiestnostiBezPloch(M))).toBe('7 miestností · 4 s oknom')
    expect(textPrazdnehoRozpoctu(DEF, false)).toBe('Zadajte kusy v miestnostiach alebo kliknite na vec a hneď uvidíte cenu.')
    expect(textPrazdnehoRozpoctu(definicia03(), false)).toBe('Kliknite na vec a hneď uvidíte cenu.')
  })
})

describe('ukázanie zmeny od agenta (`uprav` – `ukaz`)', () => {
  it('vec v mriežke: krok mriežky, editor stĺpca, mriežka do pohľadu; `rozbalit: false` editor neotvára; mimo mriežky ako doteraz', () => {
    const k = { vlastneDlazdice: [] }
    expect(ukazanieZmeny(DEF, k, { dlazdica: 'zasuvky', vyskyt: 'v1' })).toEqual({ krok: 0, otvorit: 'v1', mriezka: true })
    expect(ukazanieZmeny(DEF, k, { dlazdica: 'zasuvky', vyskyt: 'v1', rozbalit: false })).toEqual({ krok: 0, otvorit: undefined, mriezka: true })
    expect(ukazanieZmeny(DEF, k, { dlazdica: 'doska', vyskyt: 'd1' })).toEqual({ krok: 1, otvorit: 'd1', mriezka: false })
    expect(ukazanieZmeny(DEF, k, { dlazdica: 'sut', vyskyt: 's1' })).toEqual({ krok: 4, otvorit: undefined, mriezka: false })
    const d3 = definicia03()
    expect(ukazanieZmeny(d3, k, { dlazdica: 'wc', vyskyt: 'w1' })).toMatchObject({ otvorit: 'w1', mriezka: false })
    // `rozbalit: false` aj mimo mriežky a kariet: krok áno, editor výskytu nie (kolo k18 fáza C)
    expect(ukazanieZmeny(d3, k, { dlazdica: 'wc', vyskyt: 'w1', rozbalit: false })).toMatchObject({ otvorit: undefined, mriezka: false })
  })
})
