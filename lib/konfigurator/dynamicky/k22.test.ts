/**
 * Kolo k22 (balík B4 – štarty, pásy a súvislosti, docs/KOLO-K22.md R6): ručná miestnosť bez druhu iba pri výbere do izieb
 * a v počte z návrhu (B1), kam pás / odporúčanie / dlaždica vec dali a čo rovnakého druhu tam už je (B5), tiché vety
 * s „Otvoriť <konfigurátor>“ a kontrola prívodu a podhľadu klimatizácie (B6). Všetko podľa tvaru definície.
 */
import { describe, expect, it } from 'vitest'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { DEFINICIA_04_ID, definicia04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { DEFINICIA_11_ID, definicia11, konfig11, prazdnyKonfig11 } from '@/lib/testy/dvere'
import { DEFINICIA_17_ID, definicia17, konfig17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { definicia09, konfig09, vec09 } from '@/lib/testy/sanita'
import { definiciaVyrobkov, prazdnyKonfigVyrobkov } from '@/lib/testy/vyrobky'
import { novaPolozka, novyModul, novyRozpocet } from '@/lib/testy/tvorba'
import { vec } from '@/lib/testy/zdravotechnika'
import { prepniDlazdicu, zapniDlazdicu, type KontextAkcie } from './akcie'
import { dovetokKam, kamPridane, nazovVo4Pade, rovnakyDruh, textUz, vetaKam, vetaKamAgenta } from './kam'
import { druhyRucnejMiestnosti, nepridaneZoStartu, vetaBezDruhuVPocte, vetaNavrhuBezDruhu, vetyNepridania } from './nepridane'
import { odporucaniaKroku, rychleStarty, vetyVyskytu, type ZakladPohladu } from './pohlad'
import { konfiguratoryVTexte } from './poznamky'
import { suvislostiModulu, suvislostiPoznamok } from './suvislosti'

const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const NB = / /g
const t = (x: string | null | undefined) => (x == null ? null : x.replace(NB, ' '))
/** šablóny firmy ako v ostrej (Chodba so značkou `chodba` – naplnenie 04, Spálňa so `spalna` – naplnenie 17) */
const SABLONY = SABLONY_MIESTNOSTI_01.map((s) => ({
  nazov: s.nazov,
  znacky: [...(ZNACKY_MIESTNOSTI[s.nazov] ?? []), ...(s.nazov === 'Spálňa' ? ['spalna'] : []), ...(s.nazov === 'Chodba' ? ['chodba'] : [])],
}))
/** miestnosti šablón firmy (vzor + `spalna`, `chodba`) */
const SO_SABLONAMI: Miestnost[] = miestnostiVzoru().map((m) => (m.nazov === 'Spálňa' ? { ...m, znacky: [...m.znacky, 'spalna'] } : m.nazov === 'Chodba' ? { ...m, znacky: ['chodba'] } : m))
/** ručná miestnosť („Vlastný názov“ vo Výmerách): žiadna značka, žiadna šablóna, s dverami */
const satnik = (kod = 'm8', nazov = 'Šatník', poradie = 8): Miestnost => ({ kod, nazov, poradie, dlzka: '2', sirka: '1.6', vyska: null, dvere: 1, okna: 0, znacky: [] })
const S_SATNIKOM = [...SO_SABLONAMI, satnik()]

function zaklad(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[], x: Partial<ZakladPohladu> = {}): ZakladPohladu {
  return { definicia, konfig, miestnosti, vypocet: V, prirazka: '0.2', cenyDefinicie: null, sablony: SABLONY, ...x }
}
const vety = (z: ZakladPohladu) => rychleStarty(z).map((s) => [s.id, t(s.nepridane), t(s.nedostupny)])
const start = (def: DefiniciaKonfiguratora, id: string) => def.rychleStarty.find((s) => s.id === id)!

describe('B1 – druh, aký by ručná miestnosť mohla mať', () => {
  it('šablóny bez vlastnej značky: Detská izba (izba) – kúpeľňa, kuchyňa, chodba, WC, obývačka, spálňa ani balkón nie', () => {
    expect(druhyRucnejMiestnosti(SABLONY)).toEqual([['izba']])
    // šablóny bez názvu (z importu) sa nerátajú; jedinečná značka = vlastná šablóna
    expect(druhyRucnejMiestnosti([{ nazov: '', znacky: ['izba'] }, { nazov: 'Izba', znacky: ['izba'] }])).toEqual([])
    expect(druhyRucnejMiestnosti([{ nazov: 'Izba', znacky: ['izba'] }, { nazov: 'Hosťovská', znacky: ['izba'] }, { nazov: 'Chodba', znacky: [] }])).toEqual([['izba']])
    expect(druhyRucnejMiestnosti([])).toEqual([])
  })

  it('01 „Kúpeľňa“, 04 „Kuchyňa s indukčnou doskou“, 08 „Háčiky do chodby a kúpeľne“: veta o Šatníku nie je', () => {
    expect(vety(zaklad(definicia01(), prazdnyKonfig(), S_SATNIKOM)).find(([id]) => id === 'kupelna')).toEqual(['kupelna', null, null])
    expect(vety(zaklad(definicia04(), prazdnyKonfig04(), S_SATNIKOM)).find(([id]) => id === 'kuchyna')).toEqual(['kuchyna', null, null])
    const d08 = definiciaVyrobkov('kovovyroba')
    const haciky = d08.rychleStarty.find((s) => s.vyskyty.some((v) => v.dlazdica === 'haciky'))!
    const n = nepridaneZoStartu({ definicia: d08, konfig: prazdnyKonfigVyrobkov('kovovyroba'), miestnosti: S_SATNIKOM, vypocet: V, sablony: SABLONY }, haciky)
    expect(n.casti.filter((c) => c.druh === 'bezDruhu' || c.druh === 'bezDruhuVPocte')).toEqual([])
  })

  it('11 „Celý byt“ a 17 „Do každej izby“ (výber do izieb): Šatník vynechaný celý – veta ostáva; „Obývačka a spálňa“ nie', () => {
    const veta = 'Šatník nemá druh – štart ju vynecháva. Druh nastavíte vo Výmerách'
    expect(vety(zaklad(definicia11(), prazdnyKonfig11(), S_SATNIKOM)).find(([id]) => id === 'byt')).toEqual(['byt', veta, null])
    const v17 = vety(zaklad(definicia17(), prazdnyKonfig17(), S_SATNIKOM))
    expect(v17.find(([id]) => id === 'izby')).toEqual(['izby', veta, null])
    expect(v17.find(([id]) => id === 'obyvackaSpalna')).toEqual(['obyvackaSpalna', null, null])
  })

  it('01 „Kompletná“: Šatník dostal maľbu aj podlahu, ale počet dverí z návrhu (izba) ho neráta – karta aj oznam to povedia', () => {
    const d = definicia01()
    const n = nepridaneZoStartu({ definicia: d, konfig: prazdnyKonfig(), miestnosti: S_SATNIKOM, vypocet: V, sablony: SABLONY }, start(d, 'kompletna'))
    const c = n.casti.find((x) => x.druh === 'bezDruhuVPocte')
    expect(c && c.druh === 'bezDruhuVPocte' && [c.miestnosti, c.dlazdice.map((x) => [x.dlazdica.id, x.pocet])]).toEqual([[{ kod: 'm8', nazov: 'Šatník' }], [['intDvere', '6']]])
    expect(n.casti.some((x) => x.druh === 'bezDruhu')).toBe(false)
    // karta štartu (oznam po ťuku skladá RychleStarty z tej istej vety)
    expect(vety(zaklad(d, prazdnyKonfig(), S_SATNIKOM))[0]).toEqual(['kompletna', 'Šatník nemá druh – v počte Interiérové dvere (6) sa neráta. Druh nastavíte vo Výmerách', null])
    // bez ručnej miestnosti, bez šablón firmy alebo Šatník bez dverí (návrh „s dverami“ by ho nerátal) – nič
    expect(vety(zaklad(d, prazdnyKonfig(), SO_SABLONAMI))[0]).toEqual(['kompletna', null, null])
    expect(vety(zaklad(d, prazdnyKonfig(), S_SATNIKOM, { sablony: undefined }))[0]).toEqual(['kompletna', null, null])
  })

  it('vety: viac miestností a viac počtov; stíšená karta ich nemá', () => {
    expect(vetaBezDruhuVPocte([{ nazov: 'Šatník' }, { nazov: 'Pracovňa' }], [{ dlazdica: { nazov: 'Interiérové dvere' }, pocet: '6' }, { dlazdica: { nazov: 'Kovanie' }, pocet: '6' }])).toBe(
      'Šatník a Pracovňa nemajú druh – v počtoch Interiérové dvere (6) a Kovanie (6) sa nerátajú',
    )
    const n = vetyNepridania({ nic: true, casti: [{ druh: 'bezDruhuVPocte', miestnosti: [{ kod: 'm8', nazov: 'Šatník' }], dlazdice: [] }] }, { bezMiesta: 'Zákazka nemá izby.' })
    expect(n).toEqual({ nepridane: null, nedostupny: 'Zákazka nemá izby.' })
  })

  it('veta pri počte s čipom návrhu: ktoré miestnosti počet ráta a že Šatník nie', () => {
    const intDvere = definicia01().kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'intDvere')!
    expect(vetaNavrhuBezDruhu(S_SATNIKOM, SABLONY, intDvere.navrhMnozstva)).toBe('Rátajú sa: Obývačka, Kuchyňa, Spálňa, Detská izba, Kúpeľňa a WC. Šatník nemá druh – neráta sa. Druh nastavíte vo Výmerách.')
    const dva = [...S_SATNIKOM, satnik('m9', 'Pracovňa', 9)]
    expect(vetaNavrhuBezDruhu(dva, SABLONY, intDvere.navrhMnozstva)).toMatch(/Šatník a Pracovňa nemajú druh – nerátajú sa\. Druh nastavíte vo Výmerách\.$/)
    expect(vetaNavrhuBezDruhu(SO_SABLONAMI, SABLONY, intDvere.navrhMnozstva)).toBeNull()
    expect(vetaNavrhuBezDruhu(S_SATNIKOM, undefined, intDvere.navrhMnozstva)).toBeNull()
    expect(vetaNavrhuBezDruhu(S_SATNIKOM, SABLONY, { text: 'podľa okien', velicina: 'okna', znacka: null })).toBeNull()
    // návrh pre konkrétnu miestnosť (kúpeľňa) ručnú miestnosť nespomína
    expect(vetaNavrhuBezDruhu(S_SATNIKOM, SABLONY, { text: 'do kúpeľne', velicina: 'miestnostiSoZnackou', znacka: 'kupelna' })).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------------------------

const ka = (definicia: DefiniciaKonfiguratora, miestnosti: readonly Miestnost[] = SO_SABLONAMI): KontextAkcie => ({ definicia, miestnosti: [...miestnosti], vypocet: V, noveId: idVyskytov('n') })
const kod = (nazov: string) => SO_SABLONAMI.find((m) => m.nazov === nazov)!.kod

describe('B5 – kam pás, odporúčanie alebo dlaždica vec dali', () => {
  const d11 = definicia11()
  const sOtocnymi = konfig11({ otocne: [vec('o1', Object.fromEntries(['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC'].map((n) => [kod(n), 1])))] })

  it('11 posuvné dvere idú do Kúpeľne, kde už sú otočné dvere – veta pásu aj dovetok oznamu (miesto sa nemení)', () => {
    const po = zapniDlazdicu(ka(d11), sOtocnymi, 'posuvne').konfig
    const k = kamPridane(d11, sOtocnymi, po, SO_SABLONAMI)
    expect(k && [k.miestnosti, k.inde, k.uz.map((x) => [x.miestnost.nazov, x.dlazdice.map((y) => y.id)])]).toEqual([[{ kod: kod('Kúpeľňa'), nazov: 'Kúpeľňa' }], false, [['Kúpeľňa', ['otocne']]]])
    expect(vetaKam(k!)).toBe('Do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere.')
    expect(dovetokKam(k!)).toBe(', do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere')
    // bez otočných dverí v Kúpeľni iba kam
    const k2 = kamPridane(d11, prazdnyKonfig11(), zapniDlazdicu(ka(d11), prazdnyKonfig11(), 'posuvne').konfig, SO_SABLONAMI)
    expect(vetaKam(k2!)).toBe('Do miestnosti Kúpeľňa.')
  })

  it('odporúčanie „Pridať posuvné dvere“ (púzdro v 01) povie kam a čo tam už je', () => {
    const k01 = zapniDlazdicu(ka(definicia01()), prazdnyKonfig(), 'puzdro').konfig
    const ine = { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: k01 } }
    const krok = d11.kroky.find((x) => x.id === 'interierove')!
    const o = odporucaniaKroku(zaklad(d11, sOtocnymi, SO_SABLONAMI, { ine }), krok).find((x) => x.dlazdica === 'posuvne')
    expect(o?.miesto).toEqual({ veta: 'Do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere.', dovetok: ', do miestnosti Kúpeľňa – Kúpeľňa už má otočné dvere' })
    // odporúčanie bez kusov po miestnostiach (vstupné dvere, doprava) miesto nemá
    const vstupne = odporucaniaKroku(zaklad(d11, prazdnyKonfig11(), SO_SABLONAMI, { ine: { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: zapniDlazdicu(ka(definicia01()), prazdnyKonfig(), 'bezpDvere').konfig } } }), d11.kroky[0]!)
    expect(vstupne.map((x) => [x.dlazdica, 'miesto' in x])).toEqual([['vstupneDvere', false]])
  })

  it('17 kazetová (klik na dlaždicu) ide do Obývačky vedľa nástennej klimatizácie', () => {
    const d17 = definicia17()
    const m = SO_SABLONAMI
    const pred = konfig17({ klima: [vec('k1', { [kod('Obývačka')]: 1, [kod('Spálňa')]: 1 })] })
    const p = prepniDlazdicu(ka(d17, m), pred, 'kazeta')
    const k = kamPridane(d17, pred, p.konfig, m)
    expect(textUz(k!.uz)).toBe('Obývačka už má klimatizáciu')
    expect(`Pridané: Kazetová klimatizácia${dovetokKam(k!)}`).toBe('Pridané: Kazetová klimatizácia, do miestnosti Obývačka – Obývačka už má klimatizáciu')
    // fáza C k22: agent („pridaj kazetovú klimatizáciu“) tými istými slovami
    expect(vetaKamAgenta(d17, pred, p.konfig, m)).toBe('Do miestnosti Obývačka – Obývačka už má klimatizáciu.')
    expect(vetaKamAgenta(d17, pred, p.konfig, m, { ibaUz: true })).toBe('Obývačka už má klimatizáciu.')
    const prazdny = prazdnyKonfig17()
    const sama = prepniDlazdicu(ka(d17, m), prazdny, 'kazeta')
    expect(vetaKamAgenta(d17, prazdny, sama.konfig, m)).toBe('Do miestnosti Obývačka.')
    expect(vetaKamAgenta(d17, prazdny, sama.konfig, m, { ibaUz: true })).toBeNull()
    expect(vetaKamAgenta(d17, pred, pred, m)).toBeNull()
  })

  it('veci, ktoré v miestnosti bývajú vedľa seba (umývadlo a vaňa v 09), sa nehlásia; druh aj podľa zhody počtov', () => {
    const d09 = definicia09()
    const pred = konfig09({ vana: [vec09('v1', { [kod('Kúpeľňa')]: 1 })] })
    const po = zapniDlazdicu(ka(d09), pred, 'umyvadlo').konfig
    const k = kamPridane(d09, pred, po, SO_SABLONAMI)
    expect(k?.miestnosti.map((x) => x.nazov)).toEqual(['Kúpeľňa'])
    expect(k?.uz).toEqual([])
    const dl = (def: DefiniciaKonfiguratora, id: string) => def.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === id)!
    expect(rovnakyDruh(d11, dl(d11, 'otocne'), dl(d11, 'posuvne'))).toBe(true)
    expect(rovnakyDruh({ zhodyPoctov: [{ id: 'z', nazov: 'Z', dlazdice: ['umyvadlo', 'vana'], modul: 'x', polozky: [] }] }, dl(d09, 'umyvadlo'), dl(d09, 'vana'))).toBe(true)
    expect(rovnakyDruh(d09, dl(d09, 'umyvadlo'), dl(d09, 'vana'))).toBe(false)
    expect(rovnakyDruh(d11, dl(d11, 'otocne'), dl(d11, 'otocne'))).toBe(false)
  })

  it('zákazka bez miestností: „Pod „Inde“.“; nič nepribudlo = null; 4. pád názvu', () => {
    const k = kamPridane(d11, prazdnyKonfig11(), zapniDlazdicu(ka(d11, []), prazdnyKonfig11(), 'posuvne').konfig, [])
    expect(vetaKam(k!)).toBe('Pod „Inde“.')
    expect(kamPridane(d11, sOtocnymi, sOtocnymi, SO_SABLONAMI)).toBeNull()
    expect(['Kazetová klimatizácia', 'Posuvné dvere do púzdra', 'LED pás', 'Doska pod umývadlo', 'Vaňa'].map(nazovVo4Pade)).toEqual(['kazetovú klimatizáciu', 'posuvné dvere do púzdra', 'LED pás', 'dosku pod umývadlo', 'vaňu'])
  })
})

// ---------------------------------------------------------------------------------------------------------------

describe('B6 – tiché vety s „Otvoriť“ a kontrola prívodu a podhľadu', () => {
  const d17 = definicia17()
  const dl17 = (id: string) => d17.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id)!
  const textVety = (dl: string, zaciatok: string) => dl17(dl).poznamky!.find((p) => p.text.startsWith(zaciatok))!.text

  it('konfigurátory vo vete: názov s veľkým písmenom za „v“ v akomkoľvek páde, nie otvorený, nie malé slová', () => {
    expect(konfiguratoryVTexte(textVety('klima', 'Elektrický')).map((m) => m.kod)).toEqual(['elektroinstalacia'])
    expect(konfiguratoryVTexte(textVety('klima', 'Drážku')).map((m) => m.kod)).toEqual(['elektroinstalacia', 'stavba-praca'])
    expect(konfiguratoryVTexte(textVety('kazeta', 'Kazetová')).map((m) => m.kod)).toEqual(['stavba-praca'])
    expect(konfiguratoryVTexte('Zrkadlo na mieru podľa m² je v Stavbe – materiál – rátajte ho iba na jednom mieste.').map((m) => m.kod)).toEqual(['stavba-material'])
    expect(konfiguratoryVTexte('Drez pridáte v konfigurátore Drez, batéria a vybavenie kuchyne.').map((m) => m.kod)).toEqual(['drez-bateria-a-vybavenie-kuchyne'])
    expect(konfiguratoryVTexte('Kamennú dosku pridáte v Kamenárstve.').map((m) => m.kod)).toEqual(['kamenarstvo'])
    expect(konfiguratoryVTexte('Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.')).toEqual([])
    expect(konfiguratoryVTexte('Skrinku pridáte vo vstavanom nábytku.')).toEqual([])
    expect(konfiguratoryVTexte('Ráta sa v Klimatizáciách.', 'klimatizacie')).toEqual([])
  })

  it('veta bloku dostane „Otvoriť konfigurátor Elektroinštalácia“; drážka oba konfigurátory; odkaz definície ostáva prvý', () => {
    const z = { definicia: d17, konfig: prazdnyKonfig17() }
    const prvy = vec('k1', { m1: 1 })
    const vetyKlimy = vetyVyskytu(z, dl17('klima'), prvy)
    expect(vetyKlimy.map((v) => [v.odkaz?.text, v.odkaz?.href, v.dalsie])).toEqual([['Otvoriť konfigurátor Elektroinštalácia', '/modul/elektroinstalacia', undefined]])
    const drazka = vetyVyskytu(z, dl17('klima'), { ...prvy, parametre: { vedenie: 'drazka' } })
    expect(drazka.map((v) => [v.odkaz?.text, v.dalsie?.map((x) => x.text) ?? []])).toEqual([
      ['Otvoriť konfigurátor Elektroinštalácia', ['Otvoriť Stavbu – práca']],
      ['Otvoriť konfigurátor Elektroinštalácia', []],
    ])
    expect(vetyVyskytu(z, dl17('kazeta'), prvy).map((v) => v.odkaz?.text)).toEqual(['Otvoriť konfigurátor Elektroinštalácia', 'Otvoriť Stavbu – práca'])
    // odkaz z definície (garniža v 16 – „Otvoriť“) sa nemení a nezdvojí
    const sOdkazom = { ...dl17('klima'), poznamky: [{ text: 'Montáž garniže je v Stavbe – práca (Garniža).', odkaz: { modul: 'stavba-praca', text: 'Otvoriť' } }] }
    expect(vetyVyskytu(z, sOdkazom, prvy)).toEqual([{ text: 'Montáž garniže je v Stavbe – práca (Garniža).', odkaz: { href: '/modul/stavba-praca', text: 'Otvoriť' } }])
  })

  /** Zákazka s 17 (`k17`), 04 (zapnutá, položky `p04`) a 01 (`k01`, ručné `p01`). */
  const zakazka = (k17: KonfigModulu, o: { p04?: string[]; z04?: boolean; k01?: KonfigModulu | null; p01?: string[] } = {}) =>
    novyRozpocet({
      miestnosti: SO_SABLONAMI,
      moduly: [
        novyModul({ kod: 'stavba-praca', nazov: 'Stavba – práca', poradie: 1, konfig: o.k01 ?? null, polozky: (o.p01 ?? []).map((p, i) => novaPolozka({ id: `s${i}`, predmet: p })) }),
        novyModul({ kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', poradie: 4, zapnuty: o.z04 ?? true, konfig: prazdnyKonfig04(), polozky: (o.p04 ?? []).map((p, i) => novaPolozka({ id: `e${i}`, predmet: p, konfigKluc: `e${i}:hl` })) }),
        novyModul({ kod: 'klimatizacie', nazov: 'Klimatizácie', poradie: 17, konfig: k17 }),
      ],
    })
  const DEF = { [DEFINICIA_17_ID]: d17, [DEFINICIA_04_ID]: definicia04(), [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_11_ID]: definicia11() }
  const klima = konfig17({ klima: [vec('k1', { [kod('Obývačka')]: 1, [kod('Spálňa')]: 1 })] })

  it('klimatizácia bez prívodu v Elektroinštalácii: veta s miestnosťami a „Otvoriť“; s prívodom ku klimatizácii mlčí', () => {
    expect(suvislostiPoznamok(zakazka(klima, { p04: ['Montáž zásuvky', 'Trojfázový prívod'] }), DEF, 'klimatizacie')).toEqual([
      {
        kod: 'poznamka:privod:elektroinstalacia',
        text: 'V miestnostiach Obývačka a Spálňa je klimatizácia, ale v konfigurátore Elektroinštalácia sa elektrický prívod neráta.',
        cin: { druh: 'odkaz', href: '/modul/elektroinstalacia', text: 'Otvoriť konfigurátor Elektroinštalácia' },
      },
    ])
    expect(suvislostiPoznamok(zakazka(klima, { p04: ['Prívod ku klimatizácii – kábel a istič'] }), DEF, 'klimatizacie')).toEqual([])
    expect(suvislostiPoznamok(zakazka(klima, { p04: ['Zapojenie klimatizácie'] }), DEF, 'klimatizacie')).toEqual([])
    // fáza C k22: vlastná položka v 04, ktorou rozpočtár prívod dáva (04 nemá dlaždicu prívodu ku klimatizácii)
    for (const p of ['Zásuvka pre klimatizáciu', 'Vývod pre klimatizáciu', 'Napojenie klimatizácie – Obývačka', 'Elektroinštalácia ku klimatizácii']) {
      expect(suvislostiPoznamok(zakazka(klima, { p04: [p] }), DEF, 'klimatizacie'), p).toEqual([])
    }
    // všeobecný kábel alebo zásuvka bez mena veci prívod ku klimatizácii nepovie
    expect(suvislostiPoznamok(zakazka(klima, { p04: ['Kábel CYKY 3x2,5', 'Zásuvka 230 V'] }), DEF, 'klimatizacie').map((x) => x.kod)).toEqual(['poznamka:privod:elektroinstalacia'])
    // vypnutá Elektroinštalácia (položka tam je, ale v ponuke nebude)
    expect(suvislostiPoznamok(zakazka(klima, { p04: ['Prívod ku klimatizácii'], z04: false }), DEF, 'klimatizacie').map((x) => x.text)).toEqual([
      'V miestnostiach Obývačka a Spálňa je klimatizácia, ale konfigurátor Elektroinštalácia je v tejto zákazke vypnutý.',
    ])
    // celá rodina súvislostí (panel Agent aj Kontrola pred odoslaním)
    expect(suvislostiModulu(zakazka(klima), DEF, 'klimatizacie').map((x) => x.kod)).toContain('poznamka:privod:elektroinstalacia')
  })

  it('kazetová bez podhľadu v Stavbe – práca: odkaz na krok Sadrokartónového stropu; so stropom alebo podhľadom mlčí', () => {
    const kazeta = konfig17({ kazeta: [vec('c1', { [kod('Obývačka')]: 1 })] })
    const r = suvislostiPoznamok(zakazka(kazeta, { p04: ['Prívod ku klimatizácii'], k01: prazdnyKonfig() }), DEF, 'klimatizacie')
    const krokSdk = definicia01().kroky.findIndex((k) => k.dlazdice.some((x) => x.id === 'sdkStrop'))
    expect(r).toEqual([
      {
        kod: 'poznamka:podhlad:stavba-praca',
        text: 'V miestnosti Obývačka je kazetová klimatizácia, ale v Stavbe – práca sa podhľad neráta.',
        cin: { druh: 'odkaz', href: `/modul/stavba-praca?krok=${krokSdk + 1}`, text: 'Otvoriť Stavbu – práca' },
      },
    ])
    const k01 = zapniDlazdicu(ka(definicia01()), prazdnyKonfig(), 'sdkStrop').konfig
    const sStropom = zakazka(kazeta, { p04: ['Prívod ku klimatizácii'], k01, p01: [] })
    sStropom.moduly[0]!.polozky = [novaPolozka({ id: 'sdk', predmet: 'Montáž sádrokartónových stropov – Obývačka', konfigKluc: 'x:hl' })]
    expect(suvislostiPoznamok(sStropom, DEF, 'klimatizacie')).toEqual([])
    // pôvodná položka „SDK podhľad“ (zákazka spred konfigurátora) tiež
    expect(suvislostiPoznamok(zakazka(kazeta, { p04: ['Prívod ku klimatizácii'], p01: ['SDK podhľad'] }), DEF, 'klimatizacie')).toEqual([])
    // pôvodné položky bez podhľadu: veta netvrdí „neráta“, povie, kde to skontrolovať
    expect(suvislostiPoznamok(zakazka(kazeta, { p04: ['Prívod ku klimatizácii'], p01: ['Búranie priečok'] }), DEF, 'klimatizacie').map((x) => x.text)).toEqual([
      'V miestnosti Obývačka je kazetová klimatizácia – v Stavbe – práca sú pôvodné položky, skontrolujte tam, či je medzi nimi: podhľad.',
    ])
  })

  it('bez výskytu, vypnutý modul, veta bez mena konfigurátora alebo potreba, ktorú slovník nepozná – nič', () => {
    expect(suvislostiPoznamok(zakazka(prazdnyKonfig17()), DEF, 'klimatizacie')).toEqual([])
    const vypnuty = zakazka(klima)
    vypnuty.moduly[2]!.zapnuty = false
    expect(suvislostiPoznamok(vypnuty, DEF, 'klimatizacie')).toEqual([])
    // garniža (16) – veta s odkazom, ale slovník potrebu nepozná: iba „Otvoriť“, kontrola nie
    const bezPotreby = { ...d17, kroky: d17.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'klima' ? { ...x, poznamky: [{ text: 'Montáž garniže je v Stavbe – práca (Garniža).', odkaz: { modul: 'stavba-praca', text: 'Otvoriť' } }] } : x)) })) }
    expect(suvislostiPoznamok(zakazka(klima), { ...DEF, [DEFINICIA_17_ID]: bezPotreby }, 'klimatizacie')).toEqual([])
    // veta o prívode bez mena konfigurátora
    const bezMena = { ...d17, kroky: d17.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'klima' ? { ...x, poznamky: [{ text: 'Elektrický prívod zarátajte inde.' }] } : x)) })) }
    expect(suvislostiPoznamok(zakazka(klima), { ...DEF, [DEFINICIA_17_ID]: bezMena }, 'klimatizacie')).toEqual([])
  })

  it('klimatizácia aj kazetová bez prívodu: jedna súvislosť, miestnosti a veci spolu', () => {
    const obe = konfig17({ klima: [vec('k1', { [kod('Spálňa')]: 1 })], kazeta: [vec('c1', { [kod('Obývačka')]: 1 })] })
    expect(suvislostiPoznamok(zakazka(obe, { k01: prazdnyKonfig(), p01: [] }), DEF, 'klimatizacie').map((x) => [x.kod, x.text])).toEqual([
      ['poznamka:privod:elektroinstalacia', 'V miestnostiach Obývačka a Spálňa sú klimatizácia a kazetová klimatizácia, ale v konfigurátore Elektroinštalácia sa elektrický prívod neráta.'],
      ['poznamka:podhlad:stavba-praca', 'V miestnosti Obývačka je kazetová klimatizácia, ale v Stavbe – práca sa podhľad neráta.'],
    ])
  })

  it('kus iba pod „Inde“: veta bez miestností', () => {
    const inde = konfig17({ klima: [vec('k1', {}, 1)] })
    expect(suvislostiPoznamok(zakazka(inde), DEF, 'klimatizacie').map((x) => x.text)).toEqual(['Klimatizácia je v zákazke, ale v konfigurátore Elektroinštalácia sa elektrický prívod neráta.'])
  })
})
