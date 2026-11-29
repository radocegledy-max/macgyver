/**
 * Kolo k22, balík B1 – agent a skripty (docs/KOLO-K22.md §1 R3 – R5, R8, §4): A1 skript v inej zákazke dá kusy podľa
 * miest z pôvodnej zákazky (názov, druh, návrh dlaždice), čo nemá kam, povie; A3 „pridaj N hodín“ pripočíta, prepisuje
 * iba „nastav / zmeň … na N“, čip nejasnej práce nestratí počet; A5 skript zo zvyklosti nepridá pôvodnú položku, ktorú
 * rieši dlaždica; B2 „vypni <otvorený konfigurátor>“ ho vypne, otázka bez volieb nikdy; C3 voľby bez zmenšenia značiek
 * a kódov; C4 miestnosť na začiatku príkazu a miestnosť pri dlaždici, ktorá sa neráta po miestnostiach; k21 B11
 * „do každej izby“ povie vynechanú ručnú miestnosť bez druhu.
 */
import { describe, expect, it } from 'vitest'

import type { Miestnost, Rozpocet } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import type { KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu, malymVolba, mnozstvoBezMiestnosti, popisVyskytu, predvoleneVolbyVyskytu, pridajZPrikazu, zapniDlazdice } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { MODULY } from '@/lib/moduly'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia05, podlaha05, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import { definicia07, idKatalogu07, konfig07, prazdnyKonfig07, rozpocetModulu, supravaVyskyt, snimka07, DEFINICIA_07_ID } from '@/lib/testy/okna'
import { definicia12, prazdnyKonfig12 } from '@/lib/testy/drez'
import { definicia17, konfig17, prazdnyKonfig17 } from '@/lib/testy/klimatizacie'
import { definicia18, prazdnyKonfig18 } from '@/lib/testy/rezia'
import { definiciaVyrobkov, konfigVyrobkov, prazdnyKonfigVyrobkov, vecV } from '@/lib/testy/vyrobky'
import { DEFINICIA_03_ID, definicia03, konfig03, rozpocet03, snimka03, vec } from '@/lib/testy/zdravotechnika'
import { ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { POLOZKY_07 } from '@/lib/data/jadro/definicie/okna'

import { bezDruhuNavrhu, bezDruhuVyberu, vetaBezDruhuAgenta, vetaBezDruhuPrikazu } from './bez-druhu'
import type { KrokSkriptu } from './kroky'
import { citajKroky } from './kroky'
import { cielePrechodov } from './obrazovky'
import { presunMiestnosti, rozpoznajPrikaz, type KontextPrikazu, type Rozpoznanie } from './prikaz'
import { rozmiestnenieZMiest, spustiSkript, type KontextSpustenia } from './spustenie'
import { vetaNeratanaPoMiestnostiach, vetyKusovZoSkriptu, vetyVDlazdici, vetyVeci, vetyVysledku } from './texty'
import { odoberZPrikazu, vetaBezVolieb, zmenyPrikazu, zmenZPrikazu } from './upravy'
import { skriptZoZakazky } from './zo-zakazky'

/** pevné medzery (NB) → bežné, kvôli čitateľnosti očakávaní */
const bez = <T,>(x: T): T => JSON.parse(JSON.stringify(x).replace(/[  ]/g, ' ')) as T

const M = miestnostiVzoru()
const ka = (definicia: DefiniciaKonfiguratora, miestnosti: readonly Miestnost[] = M): KontextAkcie => ({ definicia, miestnosti, vypocet: V, noveId: idVyskytov('n') })

/** Kontext panela v Skladaní konfigurátora `kod` (ako `kontextPrikazu` v `AgentKontext`). */
function sk(kod: string, def: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[] = M): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: MODULY.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: true })),
    miestnosti: ['Obývačka', 'Kuchyňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(def, konfig, null, miestnosti),
    miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    zmeny: zmenyPrikazu(def, konfig),
    starty: def.rychleStarty.flatMap((s) => (s.frazy ? [{ id: s.id, nazov: s.nazov, frazy: s.frazy }] : [])),
  }
}

const vyskyt = (id: string, x: Partial<Vyskyt> = {}): Vyskyt => ({ id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x })

// ---------------------------------------------------------------------------------------------------------------
// C3 – voľby bez zmenšenia značiek a kódov
// ---------------------------------------------------------------------------------------------------------------

describe('C3 – voľba uprostred vety: malé iba prvé písmeno bežného slova', () => {
  it('bežné slovo, predložka, skratka, značka s modelom', () => {
    expect(malymVolba('Stojanková páková')).toBe('stojanková páková')
    expect(malymVolba('S vyťahovacou sprškou')).toBe('s vyťahovacou sprškou')
    expect(malymVolba('Do sadrokartónu (Aktive Standard)')).toBe('do sadrokartónu (Aktive Standard)')
    expect(malymVolba('Vstavaná – Electrolux EW7W368SI')).toBe('vstavaná – Electrolux EW7W368SI')
    expect(malymVolba('Electrolux EW7W368SI')).toBe('Electrolux EW7W368SI')
    expect(malymVolba('Aktive Standard')).toBe('Aktive Standard')
    expect(malymVolba('Laminát HOME Classic')).toBe('Laminát HOME Classic')
    expect(malymVolba('LED pás')).toBe('LED pás')
    expect(malymVolba('WC')).toBe('WC')
    expect(malymVolba('do 3,5 kW')).toBe('do 3,5 kW')
    expect(malymVolba('Do 5 kW')).toBe('do 5 kW')
  })

  it('zmena batérie: obe strany šípky rovnako („… → s vyťahovacou sprškou“); predvolené voľby a popis výskytu bez skomolenia', () => {
    const def = definicia12()
    const konfig = prazdnyKonfig12({ dlazdice: { bateria: { zapnuta: true, vyskyty: [vyskyt('b1', { parametre: { typ: 'stojankova' }, rozmiestnenie: { miestnosti: { m2: '1' }, inde: '0' } })] } } })
    const r = rozpoznajPrikaz('zmeň batériu na sprškovú', sk('drez-bateria-a-vybavenie-kuchyne', def, konfig))
    expect(r.druh).toBe('zmenit')
    const v = zmenZPrikazu(ka(def), konfig, r as Extract<Rozpoznanie, { druh: 'zmenit' }>)
    expect(bez(v.vety)).toEqual(['Batéria – Kuchyňa: batéria stojanková páková → s vyťahovacou sprškou.'])
    expect(predvoleneVolbyVyskytu(def, konfig, 'bateria', 'b1')).toEqual(['Batéria – stojanková páková'])
    const k17 = konfig17({ klima: [vyskyt('k1', { parametre: { vykon: 'k5' }, rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } })] })
    expect(bez(popisVyskytu(definicia17(), k17, 'klima', k17.dlazdice.klima!.vyskyty[0]!, M))).toContain('5 kW')
  })
})

// ---------------------------------------------------------------------------------------------------------------
// A3 – „pridaj“ vždy pridáva
// ---------------------------------------------------------------------------------------------------------------

describe('A3 – „pridaj 2 hodiny …“ pripočíta, „nastav / zmeň … na N“ prepíše', () => {
  const def = definicia18()
  const zap = () => prazdnyKonfig18({ dlazdice: { murovanie: { zapnuta: true, vyskyty: [vyskyt('mu1', { kusy: '4' })] } } })
  const vv = (x: ReturnType<typeof pridajZPrikazu>) => bez(vetyVeci(x, { uzZapnute: [], nenajdene: [], nejasne: [] }, dlazdicePrikazu(def, zap()), M, 'Inde').hlavna)

  it('„pridaj 2 hodiny murárske práce“ pri 4 hod = 6 hod (veta „4 → 6 hod.“)', () => {
    const k = sk('rezia', def, zap())
    const r = rozpoznajPrikaz('pridaj 2 hodiny murárske práce', k)
    expect(r).toMatchObject({ druh: 'dlazdice', nastavit: [{ id: 'murovanie', hodnota: '2' }] })
    const x = pridajZPrikazu(ka(def), zap(), { zapnut: [], kusy: [], nastavit: [{ id: 'murovanie', hodnota: '2' }] })
    expect(x.konfig.dlazdice.murovanie?.vyskyty[0]?.kusy).toBe('6')
    expect(vv(x)).toBe('Murárske práce: 4 → 6 hod.')
  })

  it('„nastav murárske práce na 10 hodín“ a „zmeň … na 10 hodín“ prepíšu', () => {
    for (const t of ['nastav murárske práce na 10 hodín', 'zmeň murárske práce na 10 hodín']) {
      const r = rozpoznajPrikaz(t, sk('rezia', def, zap()))
      expect(r.druh, t).toBe('zmenit')
      const v = zmenZPrikazu(ka(def), zap(), r as Extract<Rozpoznanie, { druh: 'zmenit' }>)
      expect(v.konfig.dlazdice.murovanie?.vyskyty[0]?.kusy, t).toBe('10')
      expect(bez(v.vety), t).toEqual(['Murárske práce: 4 → 10 hod.'])
    }
  })

  it('„pridaj 2 hodiny kontroly“: nejasná práca nesie počet – čip „pridaj 2 hodiny Murárske práce“ ho pripočíta', () => {
    const k = sk('rezia', def, zap())
    const r = rozpoznajPrikaz('pridaj 2 hodiny kontroly', k)
    expect(r).toMatchObject({ druh: 'dlazdice', nejasne: [{ cast: '2 hodiny kontroly', ids: expect.arrayContaining(['murovanie']), pred: '2 hodiny' }] })
    const cip = rozpoznajPrikaz('pridaj 2 hodiny Murárske práce', k)
    expect(cip).toMatchObject({ druh: 'dlazdice', nejasne: [], nenajdene: [], nastavit: [{ id: 'murovanie', hodnota: '2' }] })
    // číslo za názvom tiež ostane pri čipe
    expect(rozpoznajPrikaz('pridaj kontrolu 3 hodiny', k)).toMatchObject({ druh: 'dlazdice', nejasne: [{ za: '3 hodiny' }] })
  })
})

// ---------------------------------------------------------------------------------------------------------------
// B2 – „vypni <otvorený konfigurátor>“
// ---------------------------------------------------------------------------------------------------------------

describe('B2 – „vypni kamenárstvo“ v otvorenom Kamenárstve vypne konfigurátor; otázka bez volieb nikdy', () => {
  const def06 = definiciaVyrobkov('kamenarstvo')
  it('prázdny konfigurátor aj s doskou v rozpočte (iba podobné slovo „kamenná“) = vypnúť konfigurátor', () => {
    expect(rozpoznajPrikaz('vypni kamenárstvo', sk('kamenarstvo', def06, prazdnyKonfigVyrobkov('kamenarstvo')))).toEqual({ druh: 'konfiguratory', zapnut: [], vypnut: ['kamenarstvo'], nenajdene: [], nejasne: [] })
    const sDoskou = konfigVyrobkov('kamenarstvo', { pracovna: [vecV('p1', { m2: 1 })] })
    expect(rozpoznajPrikaz('vypni kamenárstvo', sk('kamenarstvo', def06, sDoskou))).toMatchObject({ druh: 'konfiguratory', vypnut: ['kamenarstvo'] })
  })

  it('k17 ostáva: „vypni klimatizácie“ v 17 s klimatizáciou v rozpočte = dlaždica (to isté slovo v inom tvare)', () => {
    const k17 = konfig17({ klima: [vyskyt('k1', { rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } })] })
    expect(rozpoznajPrikaz('vypni klimatizácie', sk('klimatizacie', definicia17(), k17)).druh).toBe('odobrat')
    expect(rozpoznajPrikaz('vypni klimatizácie', sk('klimatizacie', definicia17(), prazdnyKonfig17())).druh).toBe('konfiguratory')
  })

  it('„odober kamenárstvo“: nič z toho v rozpočte nie je – veta, nie otázka bez čipov; veta bez volieb pre panel', () => {
    const k = sk('kamenarstvo', def06, prazdnyKonfigVyrobkov('kamenarstvo'))
    const r = rozpoznajPrikaz('odober kamenárstvo', k) as Extract<Rozpoznanie, { druh: 'odobrat' }>
    expect(r.druh).toBe('odobrat')
    const v = odoberZPrikazu(ka(def06), prazdnyKonfigVyrobkov('kamenarstvo'), r)
    expect(v.otazka).toBeNull()
    expect(v.vety).toEqual(['V konfigurátore nie je: Pracovná doska ani Kamenné parapety.'])
    expect(vetaBezVolieb(r, 'Kamenárstvo')).toBe('Pri „kamenárstvo“ nie je v rozpočte nič, čo by som odobral. Celý konfigurátor vypnete príkazom „vypni konfigurátor Kamenárstvo“.')
    expect(vetaBezVolieb({ druh: 'zmenit', cast: 'kameň', na: 'mramor', miestnosti: null, dlazdice: [], zdroj: null, ciel: null, moznosti: [], mimo: null }, null)).toBe('Pri „kameň“ neviem, čo mám zmeniť – napíšte názov veci a voľbu tak, ako ich vidíte v konfigurátore.')
  })
})

// ---------------------------------------------------------------------------------------------------------------
// C4 – slovosled a miestnosť pri dlaždici bez miestností
// ---------------------------------------------------------------------------------------------------------------

describe('C4 – miestnosť na začiatku vety; miestnosť pri dlaždici, ktorá sa neráta po miestnostiach', () => {
  it('presun miestnosti: zmena pred posledné „na“, pridaj / odober na koniec; inak null', () => {
    const k = { miestnostiZakazky: M.map((m) => ({ kod: m.kod, nazov: m.nazov })) }
    expect(presunMiestnosti('v detskej izbe zmeň laminát na vinyl', k)).toBe('zmeň laminát v detskej izbe na vinyl')
    expect(presunMiestnosti('V obývačke zmeň výkon klimatizácie na 3,5 kW', k)).toBe('zmeň výkon klimatizácie V obývačke na 3,5 kW')
    expect(presunMiestnosti('do kuchyne pridaj 2 zásuvky', k)).toBe('pridaj 2 zásuvky do kuchyne')
    expect(presunMiestnosti('zo spálne odober radiátor', k)).toBe('odober radiátor zo spálne')
    expect(presunMiestnosti('v celom byte vypni klimatizáciu', k)).toBe('vypni klimatizáciu v celom byte')
    expect(presunMiestnosti('v pivnici zmeň laminát na vinyl', k)).toBeNull()
    expect(presunMiestnosti('zmeň laminát v detskej izbe na vinyl', k)).toBeNull()
    expect(presunMiestnosti('v detskej izbe', k)).toBeNull()
  })

  it('„v detskej izbe zmeň laminát na vinyl“ = „zmeň laminát v detskej izbe na vinyl“ (05); „v obývačke zmeň výkon …“ (17)', () => {
    const k05 = sk('podlaha', definicia05(), prazdnyKonfig05({ dlazdice: { podlaha: { zapnuta: true, vyskyty: [podlaha05('p1', 'laminat', ['m4'])] } } }))
    expect(rozpoznajPrikaz('v detskej izbe zmeň laminát na vinyl', k05)).toEqual(rozpoznajPrikaz('zmeň laminát v detskej izbe na vinyl', k05))
    expect(rozpoznajPrikaz('v detskej izbe zmeň laminát na vinyl', k05)).toMatchObject({ druh: 'zmenit', miestnosti: ['m4'], ciel: { volba: 'vinyl' } })
    const k17 = sk('klimatizacie', definicia17(), konfig17({ klima: [vyskyt('k1', { parametre: { vykon: 'k5' }, rozmiestnenie: { miestnosti: { m1: '1' }, inde: '0' } })] }))
    expect(rozpoznajPrikaz('v obývačke zmeň výkon klimatizácie na 3,5 kW', k17)).toEqual(rozpoznajPrikaz('zmeň výkon klimatizácie v obývačke na 3,5 kW', k17))
    expect(rozpoznajPrikaz('v obývačke zmeň výkon klimatizácie na 3,5 kW', k17)).toMatchObject({ druh: 'zmenit', miestnosti: ['m1'], ciel: { volba: 'k35' } })
  })

  it('„pridaj stavebné púzdro do kuchyne“ = bez miestnosti, veta „Po miestnostiach sa neráta: … – pridal som 1 ks.“', () => {
    const def = definicia01()
    const k = sk('stavba-praca', def, prazdnyKonfig())
    expect(rozpoznajPrikaz('pridaj stavebné púzdro do kuchyne', k)).toEqual({ druh: 'dlazdice', zapnut: ['puzdro'], uzZapnute: [], nenajdene: [], nejasne: [], bezMiestnosti: ['puzdro'] })
    // rozmer (priečky) – tiež bez miestnosti; práca po miestnostiach („nivelizáciu do kúpeľne“) ostáva ako doteraz
    expect(rozpoznajPrikaz('pridaj priečky do kuchyne', k)).toMatchObject({ druh: 'dlazdice', zapnut: ['priecky'], bezMiestnosti: ['priecky'] })
    expect(rozpoznajPrikaz('pridaj nivelizáciu do kúpeľne', k).druh).not.toBe('dlazdice')
    const z = zapniDlazdice(ka(def), prazdnyKonfig(), ['puzdro'])
    expect(bez(mnozstvoBezMiestnosti(def, z.konfig, 'puzdro'))).toBe('1 ks')
    expect(bez(vetaNeratanaPoMiestnostiach('Stavebné púzdro pre posuvné dvere', '1 ks'))).toBe('Po miestnostiach sa neráta: Stavebné púzdro pre posuvné dvere – pridal som 1 ks.')
    expect(vetaNeratanaPoMiestnostiach('Stavebné púzdro pre posuvné dvere', null)).toBe('Po miestnostiach sa neráta: Stavebné púzdro pre posuvné dvere – miestnosť som vynechal.')
    const p = zapniDlazdice(ka(def), prazdnyKonfig(), ['priecky'])
    expect(bez(mnozstvoBezMiestnosti(def, p.konfig, 'priecky'))).toBe('3,00 × 2,60 m')
    expect(mnozstvoBezMiestnosti(def, prazdnyKonfig(), 'puzdro')).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------------------------
// k21 B11 – ručná miestnosť bez druhu v príkaze „do každej izby“
// ---------------------------------------------------------------------------------------------------------------

describe('k21 B11 – „pridaj klimatizáciu do každej izby“ povie vynechanú ručnú miestnosť', () => {
  const satnik: Miestnost = { kod: 'm8', nazov: 'Šatník', poradie: 8, dlzka: '2', sirka: '1.6', vyska: null, dvere: 1, okna: 0, znacky: [] }
  const S = [...M, satnik]
  const sablony = Object.entries(ZNACKY_MIESTNOSTI).map(([nazov, znacky]) => ({ nazov, znacky: [...znacky] }))

  it('návrh so značkou vynechá ručnú miestnosť; bez šablón firmy sa nehodnotí; návrh bez značky nič', () => {
    const navrh = definicia17().kroky.flatMap((x) => x.dlazdice).find((x) => x.id === 'klima')?.navrhMnozstva ?? null
    expect(bezDruhuNavrhu(navrh, S, sablony)).toEqual([{ kod: 'm8', nazov: 'Šatník' }])
    expect(bezDruhuNavrhu(navrh, S, undefined)).toEqual([])
    expect(bezDruhuNavrhu(navrh, M, sablony)).toEqual([])
    expect(bezDruhuNavrhu({ velicina: 'miestnostiSOknom', znacka: null }, S, sablony)).toEqual([])
    // „do každej kúpeľne“: ručná miestnosť kúpeľňou byť nemôže (značka kúpeľne je iba v jednej šablóne) – veta nie
    expect(bezDruhuNavrhu({ velicina: 'miestnostiSoZnackou', znacka: 'kupelna' }, S, sablony)).toEqual([])
    expect(bezDruhuVyberu({ druh: 'soZnackou', znacky: ['mokra'] }, S, sablony)).toEqual([])
    expect(vetaBezDruhuAgenta([{ kod: 'm8', nazov: 'Šatník' }])).toBe('Šatník nemá druh miestnosti – vynechal som ju, pridajte ju ťuknutím.')
    expect(vetaBezDruhuAgenta([{ kod: 'm8', nazov: 'Šatník' }, { kod: 'm9', nazov: 'Pracovňa' }])).toBe('Šatník a Pracovňa nemajú druh miestnosti – vynechal som ich, pridajte ich ťuknutím.')
    expect(vetaBezDruhuAgenta([])).toBeNull()
  })

  it('veta iba pri výbere podľa druhu (návrh, „Naraz: Izby“) – nie pri menovanej miestnosti ani bez pridania', () => {
    const def = definicia17()
    const k = sk('klimatizacie', def, prazdnyKonfig17(), S)
    const r = rozpoznajPrikaz('pridaj klimatizáciu do každej izby', k) as Extract<Rozpoznanie, { druh: 'dlazdice' }>
    expect(r.kusy).toEqual([{ id: 'klima', pocet: null, miestnosti: 'navrh' }])
    expect(vetaBezDruhuPrikazu(def, r.kusy ?? [], [{ id: 'klima' }], [], S, sablony)).toBe('Šatník nemá druh miestnosti – vynechal som ju, pridajte ju ťuknutím.')
    expect(vetaBezDruhuPrikazu(def, [{ id: 'klima', miestnosti: ['m1'] }], [{ id: 'klima' }], [], S, sablony)).toBeNull()
    expect(vetaBezDruhuPrikazu(def, r.kusy ?? [], [], [], S, sablony)).toBeNull()
    const d05 = definicia05()
    const izby = d05.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === 'podlaha')?.navrhyMiestnosti?.find((n) => n.id === 'izby')
    expect(izby && bezDruhuVyberu(izby.vyber, S, sablony)).toEqual([{ kod: 'm8', nazov: 'Šatník' }])
    expect(vetaBezDruhuPrikazu(d05, [], [], [{ dlazdica: 'podlaha', naraz: { id: 'izby', text: 'Izby', prepojenie: false, prazdny: false }, pridane: ['m1'], uz: [] }], S, sablony)).toContain('Šatník nemá druh miestnosti')
    expect(bezDruhuVyberu({ druh: 'podlaPrepojenia' }, S, sablony)).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// A5 – skript zo zvyklosti a dlaždice
// ---------------------------------------------------------------------------------------------------------------

describe('A5 – skript zo zvyklosti nepridá pôvodnú položku, ktorú rieši dlaždica', () => {
  const D07 = { [DEFINICIA_07_ID]: definicia07() }
  const kontext07 = (povod?: KontextSpustenia['povod']): KontextSpustenia => ({
    cenniky: {},
    zostavy: {},
    archivovane: new Set(),
    definicie: D07,
    aktivneDefinicie: { okna: DEFINICIA_07_ID },
    cenyDefinicii: { okna: snimka07() },
    bezneVymery: [],
    noveId: idVyskytov('s'),
    ...(povod ? { povod } : {}),
  })
  const krok = (nazov: string): KrokSkriptu[] => [{ druh: 'polozky', modul: 'okna', polozky: [{ katalogPolozkaId: idKatalogu07(nazov), nazov, pravidlo: { druh: 'pevne', mnozstvo: '1' } }] }]

  it('montáž okien v dlaždici Montáž a demontáž: nepridá sa, veta „… – pridajte ju tam.“ (zapnutá: „tá už je v zákazke“)', () => {
    const r = rozpocetModulu('okna', '0', prazdnyKonfig07())
    const v = spustiSkript(r, krok(POLOZKY_07.montazOkna), kontext07('zvyklost'))
    expect(v.operacie).toEqual([])
    expect(v.vDlazdici).toEqual([{ modul: 'okna', nazov: POLOZKY_07.montazOkna, dlazdica: 'Montáž a demontáž', zapnuta: false }])
    expect(vetyVysledku(v, () => 'Okná', null)).toEqual({ hlavna: 'Skript nič nepridal.', dalsie: ['Montáž a demontáž okna je v dlaždici Montáž a demontáž – pridajte ju tam.'], preskocene: [] })
    const zap = rozpocetModulu('okna', '0', konfig07({ montazOkien: [supravaVyskyt('mo1')] }))
    const z = spustiSkript(zap, krok(POLOZKY_07.montazSet), kontext07('zvyklost'))
    expect(vetyVDlazdici(z.vDlazdici ?? [], () => 'Okná')).toEqual(['Montáž a demontáž je v dlaždici Montáž a demontáž – tá už je v zákazke.'])
  })

  it('skript zo zákazky nesie pôvodné položky verne; viac dlaždíc a konfigurátorov vo vete', () => {
    const r = rozpocetModulu('okna', '0', prazdnyKonfig07())
    const v = spustiSkript(r, krok(POLOZKY_07.montazOkna), kontext07())
    expect(v.vDlazdici).toBeUndefined()
    expect(v.preskocene.map((x) => x.dovod)).toEqual(['mimoKonfiguratora'])
    expect(
      vetyVDlazdici(
        [
          { modul: 'okna', nazov: 'A', dlazdica: 'Okno', zapnuta: false },
          { modul: 'okna', nazov: 'B', dlazdica: 'Montáž a demontáž', zapnuta: true },
          { modul: 'kovovyroba', nazov: 'Zrkadlo', dlazdica: 'Zrkadlo', zapnuta: false },
        ],
        (kod) => (kod === 'okna' ? 'Okná' : 'Kovovýroba'),
      ),
    ).toEqual([
      'Pôvodné položky, ktoré riešia dlaždice v konfigurátore Okná, som nepridal: A (Okno) a B (Montáž a demontáž) – chýbajúce dlaždice pridajte tam.',
      'Zrkadlo je v dlaždici Zrkadlo v konfigurátore Kovovýroba – pridajte ju tam.',
    ])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// A1 – skript v inej zákazke
// ---------------------------------------------------------------------------------------------------------------

describe('A1 – skript v inej zákazke dá kusy podľa miest z pôvodnej (názov, druh, návrh), čo nemá kam, povie', () => {
  const DEF = definicia03()
  const DEFINICIE = { [DEFINICIA_03_ID]: DEF }
  const kontext = (): KontextSpustenia => ({ cenniky: {}, zostavy: {}, archivovane: new Set(), definicie: DEFINICIE, aktivneDefinicie: { zdravotechnika: DEFINICIA_03_ID }, cenyDefinicii: { zdravotechnika: snimka03() }, bezneVymery: [], noveId: idVyskytov('s') })
  const aplikuj = (r: Rozpocet, ops: readonly Operacia[]) => {
    const a = aplikujDavku(r, ops)
    if (!a.ok) throw new Error(a.chyba.sprava)
    return a.rozpocet
  }
  const zakazka = (konfig: KonfigModulu, miestnosti: Miestnost[]) => {
    const r = rozpocet03(null, miestnosti)
    return aplikuj(r, operacieKonfiguratora(r, DEFINICIE, { modul: 'zdravotechnika', konfig }, idVyskytov('z'), { ceny: snimka03() }))
  }
  const rozm = (r: Rozpocet, id: string) => r.moduly[0]!.konfig!.dlazdice[id]?.vyskyty.map((v) => v.rozmiestnenie)
  const m = (kod: string, nazov: string, poradie: number, okna: number, znacky: string[]): Miestnost => ({ kod, nazov, poradie, dlzka: '3', sirka: '3', vyska: null, dvere: 1, okna, znacky })
  /** pôvodný byt 3+1 s ručným Šatníkom (vzor + m8) */
  const BYT31 = [...M, m('m8', 'Šatník', 8, 0, [])]
  /** byt 2+1: iné kódy, bez Detskej izby a Šatníka, 3 miestnosti s oknom */
  const BYT21 = [m('b1', 'Obývačka', 1, 1, ['izba', 'obyvacka']), m('b2', 'Kuchyňa', 2, 1, ['kuchyna', 'izba']), m('b3', 'Spálňa', 3, 1, ['izba']), m('b4', 'Kúpeľňa', 4, 0, ['mokra', 'kupelna', 'izba']), m('b5', 'WC', 5, 0, ['mokra', 'izba', 'wc']), m('b6', 'Chodba', 6, 0, [])]

  it('uloženie nesie miesta kusov; v byte 2+1 rovnaký názov, Detská izba a Šatník vynechané s vetou – nič navyše do prvej miestnosti', () => {
    // radiátory: Obývačka 2, Kuchyňa, Spálňa, Detská izba, Šatník po 1 (žiadny výber ani návrh to nepovie)
    const r = zakazka(konfig03({ radiator: [vec('r1', { m1: 2, m2: 1, m3: 1, m4: 1, m8: 1 })] }), BYT31)
    const s = skriptZoZakazky(r, { cenniky: {}, predvolene: {}, definicie: DEFINICIE })
    const start = (s.kroky.find((x) => x.druh === 'rychlyStart') as Extract<KrokSkriptu, { druh: 'rychlyStart' }>).start
    expect(start).toMatchObject({ druh: 'vyskyty', vyskyty: [{ dlazdica: 'radiator', miestnosti: null, mnozstvo: { druh: 'pevne', hodnota: '6' } }] })
    expect(start.druh === 'vyskyty' && start.miesta?.[0]?.miestnosti.map((x) => [x.nazov, x.kusy])).toEqual([['Obývačka', '2'], ['Kuchyňa', '1'], ['Spálňa', '1'], ['Detská izba', '1'], ['Šatník', '1']])
    // skript sa uloží a prečíta (schéma krokov miesta prijme)
    expect(citajKroky(JSON.parse(JSON.stringify(s.kroky)))).toEqual(s.kroky)
    expect(s.nezahrnute).toEqual([{ modul: 'zdravotechnika', mimoCennika: 0, opakovane: 0, vlastne: 0, upravy: 0, miestaVeci: 1 }])

    const ciel = rozpocet03(null, BYT21)
    const v = spustiSkript(ciel, s.kroky, kontext())
    expect(rozm(aplikuj(ciel, v.operacie), 'radiator')).toEqual([{ miestnosti: { b1: '2', b2: '1', b3: '1' }, inde: '0' }])
    expect(bez(vetyKusovZoSkriptu(v.kusyVeci ?? []))).toEqual(['Detská izba v tejto zákazke nie je – vynechané: Radiátor 1 ks.', 'Šatník v tejto zákazke nie je – vynechané: Radiátor 1 ks.'])
    expect(bez(vetyVysledku(v, () => 'Zdravotechnika', null).dalsie)).toContain('Šatník v tejto zákazke nie je – vynechané: Radiátor 1 ks.')

    // v tej istej zákazke skript zopakuje presne
    const znova = rozpocet03(null, BYT31)
    const z = spustiSkript(znova, s.kroky, kontext())
    expect(rozm(aplikuj(znova, z.operacie), 'radiator')).toEqual([{ miestnosti: { m1: '2', m2: '1', m3: '1', m4: '1', m8: '1' }, inde: '0' }])
    expect(z.kusyVeci).toBeUndefined()
  })

  it('rozmiestnenie: názov → druh (Detská izba → Izba) → návrh (miestnosť s oknom, ktorú iný výskyt nemá); „Inde“ ostane', () => {
    const ciel = [m('c1', 'Obývačka', 1, 1, ['izba', 'obyvacka']), m('c2', 'Izba', 2, 1, ['izba']), m('c3', 'Pracovňa', 3, 1, ['pracovna'])]
    const radiator = DEF.kroky.flatMap((x) => x.dlazdice).find((x) => x.id === 'radiator')!
    const [a, b] = rozmiestnenieZMiest(
      [
        { miestnosti: [{ nazov: 'Obývačka', znacky: ['izba', 'obyvacka'], kusy: '1' }, { nazov: 'Detská izba', znacky: ['izba'], kusy: '1' }, { nazov: 'Šatník', znacky: [], kusy: '2' }], inde: '1' },
        { miestnosti: [{ nazov: 'Kúpeľňa', znacky: ['mokra', 'kupelna'], kusy: '1' }], inde: '0' },
      ],
      ciel,
      radiator,
    )
    // Šatník: názov ani druh nie – návrh (miestnosti s oknom) dá Pracovňu; Kúpeľňa druhého výskytu: obsadené už nie
    expect(a).toEqual({ rozmiestnenie: { miestnosti: { c1: '1', c2: '1', c3: '2' }, inde: '1' }, chybaju: [] })
    expect(b).toEqual({ rozmiestnenie: { miestnosti: {}, inde: '0' }, chybaju: [{ nazov: 'Kúpeľňa', znacky: ['mokra', 'kupelna'], kusy: '1' }] })
  })

  it('skript spred k22 (bez miest): jediný radiátor s návrhom podľa návrhu („v skripte 5, tu 3 miestnosti s oknom – dal som 3“), WC na predvolené miesto s vetou', () => {
    const kroky: KrokSkriptu[] = [
      {
        druh: 'rychlyStart',
        modul: 'zdravotechnika',
        nazov: 'Byt',
        start: {
          druh: 'vyskyty',
          vyskyty: [
            { dlazdica: 'radiator', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '5' } },
            { dlazdica: 'wc', miestnosti: null, parametre: {}, mnozstvo: { druh: 'pevne', hodnota: '2' } },
          ],
        },
      },
    ]
    const ciel = rozpocet03(null, BYT21)
    const v = spustiSkript(ciel, kroky, kontext())
    const po = aplikuj(ciel, v.operacie)
    expect(rozm(po, 'radiator')).toEqual([{ miestnosti: { b1: '1', b2: '1', b3: '1' }, inde: '0' }])
    expect(rozm(po, 'wc')).toEqual([{ miestnosti: { b5: '2' }, inde: '0' }])
    expect(bez(vetyKusovZoSkriptu(v.kusyVeci ?? []))).toEqual([
      'Radiátor: v skripte 5, tu 3 miestnosti s oknom – dal som 3.',
      'WC závesné: 2 ks som dal na predvolené miesto – ak patria do rôznych miestností, rozdeľte ich v konfigurátore.',
    ])
    // zákazka bez miestností: všetko ako doteraz (kusy „Inde“)
    const prazdna = spustiSkript(rozpocet03(null, []), kroky, kontext())
    expect(prazdna.kusyVeci).toBeUndefined()
    expect(prazdna.veciInde).toBe('Inde')
  })

  it('vec, ktorú zákazka už má, sa nerozmiestňuje ani nehlási (skript ju preskočí)', () => {
    const r = zakazka(konfig03({ radiator: [vec('r1', { m1: 2, m2: 1, m3: 1, m4: 1, m8: 1 })] }), BYT31)
    const s = skriptZoZakazky(r, { cenniky: {}, predvolene: {}, definicie: DEFINICIE })
    const ciel = zakazka(konfig03({ radiator: [vec('x1', { b1: 1 })] }), BYT21)
    const v = spustiSkript(ciel, s.kroky, kontext())
    expect(v.kusyVeci).toBeUndefined()
    expect(v.preskocene).toEqual([{ dovod: 'dlazdicaUzMaVyskyt', nazov: 'Radiátor', modul: 'zdravotechnika' }])
  })
})
