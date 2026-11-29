/**
 * Agent odoberie a zmení bez AI (kolo k18, R1 – docs/KOLO-K18.md): rozpoznanie „odober / zmeň …“ (`prikaz.ts`)
 * a vykonanie nad voľbami (`odoberZPrikazu`, `zmenZPrikazu`) pri skutočných definíciách 01, 03, 04, 05, 09, 10, 14, 17,
 * 18 – vec po kusoch v miestnosti, mriežka, karta, karty z plôch, karta veci, kusy (hodiny), zákazka bez miestností.
 */
import { describe, expect, it } from 'vitest'

import type { Miestnost } from '@/lib/kalkulacia'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, KonfigModulu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { jeZapnuta, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia03, konfig03, vec } from '@/lib/testy/zdravotechnika'
import { definicia04, konfig04, miestnostiSablony04, vec04 } from '@/lib/testy/elektroinstalacia'
import { definicia05, konfig05, miestnosti05 } from '@/lib/testy/podlaha'
import { definicia09, ine09, konfig01Kupelna, konfig09, miestnosti09 } from '@/lib/testy/sanita'
import { definicia10, prazdnyKonfig10 } from '@/lib/testy/svietidla'
import { definicia14, prazdnyKonfig14 } from '@/lib/testy/elektrospotrebice'
import { definicia17, konfig17, miestnosti17 } from '@/lib/testy/klimatizacie'
import { definicia18, prazdnyKonfig18 } from '@/lib/testy/rezia'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu, type Rozpoznanie } from './prikaz'
import { odoberZPrikazu, vetyPovodnych, zmenyPrikazu, zmenZPrikazu, type VysledokUpravy } from './upravy'

const KONFIGURATORY = [
  { kod: 'stavba-praca', nazov: 'Stavba – práca', zapnuty: true },
  { kod: 'zdravotechnika', nazov: 'Zdravotechnika', zapnuty: true },
  { kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', zapnuty: true },
  { kod: 'podlaha', nazov: 'Podlaha', zapnuty: true },
  { kod: 'baterie-sanita-obklad-dlazba-radiatory', nazov: 'Batérie / sanita / obklad / dlažba / radiátory', zapnuty: true },
  { kod: 'svietidla', nazov: 'Svietidlá', zapnuty: true },
  { kod: 'elektrospotrebice', nazov: 'Elektrospotrebiče', zapnuty: true },
  { kod: 'klimatizacie', nazov: 'Klimatizácie', zapnuty: true },
  { kod: 'rezijne-naklady', nazov: 'Režijné náklady', zapnuty: true },
]

/** Kontext panela v Skladaní otvoreného konfigurátora – ako `kontextPrikazu` v `AgentKontext`. */
function sk(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, miestnosti: readonly Miestnost[], kod: string): KontextPrikazu {
  return {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: KONFIGURATORY,
    miestnosti: ['Obývačka', 'Kuchyňa', 'Spálňa', 'Kúpeľňa'],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
    dlazdice: dlazdicePrikazu(definicia, konfig, null, miestnosti),
    miestnostiZakazky: [...miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: kod,
    zmeny: zmenyPrikazu(definicia, konfig),
  }
}

/** Konfigurátor v teste: definícia, voľby, miestnosti a kód; príkaz → rozpoznanie a vykonanie (ako panel). */
function konfigurator(definicia: DefiniciaKonfiguratora, miestnosti: Miestnost[], kod: string, ine?: KontextAkcie['ine']) {
  const k: KontextAkcie = { definicia, miestnosti, vypocet: V, noveId: idVyskytov('n'), ...(ine ? { ine } : {}) }
  const rozpoznaj = (text: string, konfig: KonfigModulu) => rozpoznajPrikaz(text, sk(definicia, konfig, miestnosti, kod))
  const vykonaj = (text: string, konfig: KonfigModulu): VysledokUpravy & { r: Rozpoznanie } => {
    const r = rozpoznaj(text, konfig)
    if (r.druh === 'odobrat') return { ...odoberZPrikazu(k, konfig, r), r }
    if (r.druh === 'zmenit') return { ...zmenZPrikazu(k, konfig, r), r }
    throw new Error(`„${text}“ nie je odobratie ani zmena: ${JSON.stringify(r)}`)
  }
  return { k, rozpoznaj, vykonaj }
}

const bezMedzier = (x: readonly string[]) => x.map((s) => s.replace(/[\u00a0\u202f]/g, ' '))
const kusy = (c: KonfigModulu, dl: string) => (c.dlazdice[dl]?.zapnuta ? (c.dlazdice[dl]?.vyskyty ?? []).map((v) => v.rozmiestnenie?.miestnosti) : null)
const M = miestnostiVzoru()

describe('03 Zdravotechnika – vec po kusoch v miestnostiach', () => {
  const t = konfigurator(definicia03(), M, 'zdravotechnika')
  const c = konfig03({ radiator: [vec('r1', { m1: 1, m3: 2 })], umyvadlo: [vec('u1', { m5: 1, m6: 1 }, 0, { parametre: { bat: 'stoj' } })], vana: [vec('va', { m5: 1 })] })

  it('„odober radiátor zo spálne“ → kusy v spálni na 0, ostatné ostanú; veta slovami obrazovky', () => {
    const v = t.vykonaj('odober radiátor zo spálne', c)
    expect(kusy(v.konfig, 'radiator')).toEqual([{ m1: '1' }])
    expect(v.vety).toEqual(['Odobraté: Radiátor – Spálňa.'])
    expect(v.ukaz).toEqual({ dlazdica: 'radiator', vyskyt: 'r1', rozbalit: false })
  })
  it('vec na viacerých miestach bez miestnosti → otázka čipmi miestností, kde je, + Všade; nič sa nemení', () => {
    const v = t.vykonaj('odober radiátor', c)
    expect(v.konfig).toBe(c)
    expect(v.otazka).toEqual({
      text: 'Odkiaľ mám odobrať radiátor?',
      volby: [
        { kluc: 'm1', nazov: 'Obývačka · 1\u00a0ks', prikaz: 'odober radiátor z miestnosti Obývačka' },
        { kluc: 'm3', nazov: 'Spálňa · 2\u00a0ks', prikaz: 'odober radiátor z miestnosti Spálňa' },
        { kluc: 'vsade', nazov: 'Všade', prikaz: 'odober radiátor všade' },
      ],
    })
    // čipy pravidlom prejdú
    expect(t.vykonaj('odober radiátor z miestnosti Spálňa', c).vety).toEqual(['Odobraté: Radiátor – Spálňa.'])
    const vsade = t.vykonaj('odober radiátor všade', c)
    expect(jeZapnuta(vsade.konfig, 'radiator')).toBe(false)
    expect(vsade.vety).toEqual(['Odobraté: Radiátor – Obývačka, Spálňa.'])
    // vypnutá dlaždica si pamätá výskyty (Vrátiť / opätovné zapnutie ako po kliku na hlavičku)
    expect(vsade.konfig.dlazdice.radiator?.vyskyty).toEqual(c.dlazdice.radiator?.vyskyty)
  })
  it('vec v jednej miestnosti bez miestnosti v príkaze = tá; „vypni“ aj „daj preč“', () => {
    for (const text of ['odober vaňu', 'vypni vaňu', 'daj preč vaňu', 'daj vaňu preč', 'odstráň vaňu z kúpeľne', 'zruš vaňu']) {
      const v = t.vykonaj(text, c)
      expect(jeZapnuta(v.konfig, 'vana'), text).toBe(false)
      expect(v.vety, text).toEqual(['Odobraté: Vaňa – Kúpeľňa.'])
    }
  })
  it('počet: o toľko menej; väčší počet odoberie všetky a povie to', () => {
    expect(kusy(t.vykonaj('odober 1 radiátor zo spálne', c).konfig, 'radiator')).toEqual([{ m1: '1', m3: '1' }])
    expect(t.vykonaj('odober 1 radiátor zo spálne', c).vety).toEqual(['Odobraté: Radiátor 1\u00a0ks – Spálňa (zostáva 1).'])
    const v = t.vykonaj('odober 5 radiátorov zo spálne', c)
    expect(kusy(v.konfig, 'radiator')).toEqual([{ m1: '1' }])
    expect(v.vety).toEqual(['Odobraté: Radiátor 2\u00a0ks – Spálňa.', 'V miestnosti Spálňa boli iba 2 – odobraté sú všetky.'])
  })
  it('čo v rozpočte nie je, povie veta; miestnosť bez veci tiež; miestnosť, ktorú zákazka nemá, sa nehádá', () => {
    expect(t.vykonaj('odober práčku', c).vety).toEqual(['V konfigurátore nie je: Práčka.'])
    expect(t.vykonaj('odober radiátor z kuchyne', c).vety).toEqual(['V miestnosti Kuchyňa nie je: Radiátor. Nájdete v miestnostiach Obývačka a Spálňa.'])
    const v = t.vykonaj('odober radiátor z garáže', c)
    expect(v.konfig).toBe(c)
    expect(v.vety[0]).toMatch(/^Miestnosť „garáže“ v zákazke nie je\. Miestnosti zákazky: Obývačka, /)
  })
  it('„zmeň batériu v kúpeľni na podomietkovú“ – výskyt aj vo WC: kúpeľňa sa presunie do výskytu s novou voľbou', () => {
    const v = t.vykonaj('zmeň batériu v kúpeľni na podomietkovú', c)
    expect(v.r).toMatchObject({ druh: 'zmenit', ciel: { druh: 'volba', dlazdica: 'umyvadlo', parameter: 'bat', volba: 'podom' }, miestnosti: ['m5'] })
    const u = v.konfig.dlazdice.umyvadlo?.vyskyty as Vyskyt[]
    expect(u.map((x) => [x.parametre.bat, x.rozmiestnenie?.miestnosti])).toEqual([
      ['stoj', { m6: '1' }],
      ['podom', { m5: '1' }],
    ])
    expect(v.vety).toEqual(['Umývadlo – Kúpeľňa: batéria stojanková → podomietková.'])
    expect(v.ukaz).toEqual({ dlazdica: 'umyvadlo', vyskyt: u[1]?.id })
    // bez miestnosti – jeden výskyt = celý (aj WC)
    const vsade = t.vykonaj('zmeň batériu na podomietkovú', c)
    expect(vsade.konfig.dlazdice.umyvadlo?.vyskyty.map((x) => x.parametre.bat)).toEqual(['podom'])
    expect(vsade.vety).toEqual(['Umývadlo – Kúpeľňa, WC: batéria stojanková → podomietková.'])
    // voľba, ktorá nie je – veta, čo je na výber
    expect(t.vykonaj('zmeň batériu na zlatú', c).vety[0]).toMatch(/^Umývadlo nemá voľbu „zlatú“\. Na výber: batéria – stojanková, podomietková alebo bez batérie/)
  })
})

describe('04 Elektroinštalácia – mriežka', () => {
  const M4 = miestnostiSablony04()
  const t = konfigurator(definicia04(), M4, 'elektroinstalacia')
  const c = konfig04({ zasuvky: [vec04('z1', { m1: 6, m2: 5 })], vypinace: [vec04('p1', { m2: 2 })] })

  it('„odober 2 zásuvky z kuchyne“ → bunka 5 → 3; tvary veci vo vete', () => {
    const v = t.vykonaj('odober 2 zásuvky z kuchyne', c)
    expect(kusy(v.konfig, 'zasuvky')).toEqual([{ m1: '6', m2: '3' }])
    expect(bezMedzier(v.vety)).toEqual(['Odobraté: 2 zásuvky – Kuchyňa (zostávajú 3).'])
    expect(v.ukaz).toEqual({ dlazdica: 'zasuvky', vyskyt: 'z1', rozbalit: false })
  })
  it('„odober zásuvky z kuchyne“ → celý stĺpec ostane (mriežka), miestnosť prázdna', () => {
    expect(kusy(t.vykonaj('odober zásuvky z kuchyne', c).konfig, 'zasuvky')).toEqual([{ m1: '6' }])
    expect(kusy(t.vykonaj('odober vypínače', c).konfig, 'vypinace')).toBeNull()
  })
  it('„zmeň zásuvky v kuchyni na sadrokartón“ → stĺpec sa rozdelí (kuchyňa do nového stĺpca s voľbou)', () => {
    const v = t.vykonaj('zmeň zásuvky v kuchyni na sadrokartón', c)
    expect(v.konfig.dlazdice.zasuvky?.vyskyty.map((x) => [x.parametre.stena ?? null, x.rozmiestnenie?.miestnosti])).toEqual([
      [null, { m1: '6' }],
      ['sdk', { m2: '5' }],
    ])
  })
})

describe('05 Podlaha – karty z miestností', () => {
  const M5 = miestnosti05()
  const t = konfigurator(definicia05(), M5, 'podlaha')
  const kody = M5.map((m) => m.kod)
  const podlaha = (id: string, volba: string, miestnosti: string[]): Vyskyt => ({ id, parametre: { vyrobok: volba }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
  const c = konfig05({ podlaha: [podlaha('l', 'laminat', [kody[0] as string, kody[2] as string]), podlaha('v', 'vinyl', [kody[1] as string])] })
  const nazov = (i: number) => (M5[i] as Miestnost).nazov

  it('„laminát v obývačke zmeň na vinyl“ → miestnosť z karty laminátu do karty vinylu (veta ako presun)', () => {
    const v = t.vykonaj(`laminát v ${nazov(0) === 'Obývačka' ? 'obývačke' : nazov(0)} zmeň na vinyl`, c)
    const p = v.konfig.dlazdice.podlaha?.vyskyty ?? []
    expect(p.map((x) => [x.parametre.vyrobok, x.miestnosti])).toEqual([
      ['laminat', [kody[2]]],
      ['vinyl', [kody[1], kody[0]]],
    ])
    expect(v.vety).toEqual([`${nazov(0)}: z Laminát HOME Classic do Vinyl SPC, klik.`])
  })
  it('„zmeň laminát na drevenú“ (celá karta, drevená ešte nie je) → karta zmení voľbu', () => {
    const v = t.vykonaj('zmeň laminát na drevenú', c)
    expect(v.konfig.dlazdice.podlaha?.vyskyty.map((x) => x.parametre.vyrobok)).toEqual(['drevena', 'vinyl'])
  })
  it('„odober laminát z obývačky“ → miestnosť z karty; „odober vinyl“ → karta preč (✕)', () => {
    expect(t.vykonaj(`odober laminát z miestnosti ${nazov(0)}`, c).konfig.dlazdice.podlaha?.vyskyty.map((x) => x.miestnosti)).toEqual([[kody[2]], [kody[1]]])
    const v = t.vykonaj('odober vinyl', c)
    expect(v.konfig.dlazdice.podlaha?.vyskyty.map((x) => x.parametre.vyrobok)).toEqual(['laminat'])
    expect(v.vety).toEqual([`Odobraté: Vinyl SPC, klik – ${nazov(1)}.`])
  })
})

describe('09 Batérie / sanita – voľba batérie, karty z plôch', () => {
  const M9 = miestnosti09()
  const ine = ine09(konfig01Kupelna(M9))
  const t = konfigurator(definicia09(), M9, 'baterie-sanita-obklad-dlazba-radiatory', ine)
  const kup = (M9.find((m) => m.nazov === 'Kúpeľňa') as Miestnost).kod
  const c = konfig09({ umyvadlo: [vec('u1', { [kup]: 1 }, 0, { parametre: { typ: 'doska', bat: 'stoj' } })], sprcha: [vec('s1', { [kup]: 1 })] })

  it('„zmeň batériu v kúpeľni na podomietkovú“ → batéria umývadla (nie set sprchy – presný názov rozhodne)', () => {
    const v = t.vykonaj('zmeň batériu v kúpeľni na podomietkovú', c)
    expect(v.konfig.dlazdice.umyvadlo?.vyskyty.map((x) => x.parametre.bat)).toEqual(['podom'])
    expect(v.vety).toEqual(['Umývadlo – Kúpeľňa: batéria stojanková → podomietková.'])
  })
  it('„zmeň umývadlo na závesné“ → typ umývadla', () => {
    expect(t.vykonaj('zmeň umývadlo na závesné', c).konfig.dlazdice.umyvadlo?.vyskyty.map((x) => x.parametre.typ)).toEqual(['zavesne'])
  })
  it('„odober sprchový kút“ a čo nie je', () => {
    expect(jeZapnuta(t.vykonaj('odober sprchový kút', c).konfig, 'sprcha')).toBe(false)
    expect(t.vykonaj('odober vaňu', c).vety).toEqual(['V konfigurátore nie je: Vaňa.'])
  })
})

describe('10 Svietidlá – karta veci', () => {
  const M4 = miestnostiSablony04()
  const t = konfigurator(definicia10(), M4, 'svietidla')
  const svietidlo = (id: string, typ: string, kusy: Record<string, number>): Vyskyt => vec(id, kusy, 0, { parametre: { typ } })
  const c = prazdnyKonfig10({ dlazdice: { svietidlo: { zapnuta: true, vyskyty: [svietidlo('p', 'plafon', { m1: 1, m3: 1 }), svietidlo('b', 'bodove', { m2: 4 })] } } })

  it('„odober plafoniéru zo spálne“ → kus v spálni preč, karta ostane', () => {
    const v = t.vykonaj('odober plafoniéru zo spálne', c)
    expect(kusy(v.konfig, 'svietidlo')).toEqual([{ m1: '1' }, { m2: '4' }])
    expect(v.vety).toEqual(['Odobraté: Plafoniéra LED 10 W – Spálňa.'])
  })
  it('„zmeň plafoniéru v spálni na bodové“ → kus zo spálne do karty bodových', () => {
    const v = t.vykonaj('zmeň plafoniéru v spálni na bodové', c)
    expect(kusy(v.konfig, 'svietidlo')).toEqual([{ m1: '1' }, { m2: '4', m3: '1' }])
    expect(bezMedzier(v.vety)).toEqual(['Spálňa: z Plafoniéra LED 10 W do Bodové stropné GU10.'])
  })
  it('„odober bodové“ → karta preč', () => {
    expect(t.vykonaj('odober bodové', c).konfig.dlazdice.svietidlo?.vyskyty.map((x) => x.id)).toEqual(['p'])
  })
})

describe('14 Elektrospotrebiče – vypni spotrebič', () => {
  const t = konfigurator(definicia14(), M, 'elektrospotrebice')
  const c = prazdnyKonfig14({ dlazdice: { susicka: { zapnuta: true, vyskyty: [vec('s', { m5: 1 })] }, rura: { zapnuta: true, vyskyty: [vec('r', { m2: 1 })] } } })
  it('„vypni sušičku“ → vypne ako klik; „vypni elektrospotrebiče“ ostáva konfigurátor', () => {
    const v = t.vykonaj('vypni sušičku', c)
    expect(jeZapnuta(v.konfig, 'susicka')).toBe(false)
    expect(v.vety).toEqual(['Odobraté: Sušička bielizne – Kúpeľňa.'])
    expect(t.rozpoznaj('vypni elektrospotrebiče', c)).toMatchObject({ druh: 'konfiguratory', vypnut: ['elektrospotrebice'] })
    expect(t.vykonaj('odober mikrovlnku', c).vety).toEqual(['V konfigurátore nie je: Mikrovlnná rúra.'])
  })
})

describe('17 Klimatizácie – po miestnostiach, výkon', () => {
  const M7 = miestnosti17()
  const t = konfigurator(definicia17(), M7, 'klimatizacie')
  const c = konfig17({ klima: [vec('k1', { m1: 1, m3: 1 }, 0, { parametre: { vykon: 'k35' } })] })
  it('„odober klimatizáciu“ (dve miestnosti) → otázka; zo spálne → kus preč', () => {
    expect(t.vykonaj('odober klimatizáciu', c).otazka?.volby.map((x) => x.prikaz)).toEqual(['odober klimatizáciu z miestnosti Obývačka', 'odober klimatizáciu z miestnosti Spálňa', 'odober klimatizáciu všade'])
    expect(kusy(t.vykonaj('odober klimatizáciu zo spálne', c).konfig, 'klima')).toEqual([{ m1: '1' }])
  })
  it('„zmeň výkon klimatizácie v spálni na 5 kW“ → spálňa do nového výskytu s 5 kW; „vypni klimatizácie“ = dlaždica (otvorený konfigurátor nesúperí)', () => {
    const v = t.vykonaj('zmeň výkon klimatizácie v spálni na 5 kW', c)
    expect(v.konfig.dlazdice.klima?.vyskyty.map((x) => [x.parametre.vykon, x.rozmiestnenie?.miestnosti])).toEqual([
      ['k35', { m1: '1' }],
      ['k5', { m3: '1' }],
    ])
    expect(v.vety).toEqual(['Klimatizácia – Spálňa: výkon do 3,5\u00a0kW → do 5\u00a0kW.'])
    expect(t.rozpoznaj('vypni klimatizácie', c).druh).toBe('odobrat')
    expect(t.rozpoznaj('vypni konfigurátor klimatizácie', c)).toMatchObject({ druh: 'konfiguratory', vypnut: ['klimatizacie'] })
    expect(t.vykonaj('nastav trasu klimatizácie na 8 m', c).konfig.dlazdice.klima?.vyskyty[0]?.parametre.trasa).toBe('8')
  })
})

describe('18 Réžia – hodiny', () => {
  const t = konfigurator(definicia18(), M, 'rezijne-naklady')
  const hod = (id: string, kusy: string): Vyskyt => ({ id, parametre: {}, miestnosti: [], vlastne: null, kusy, rozmer: null, sucasti: {} })
  const c = prazdnyKonfig18({ dlazdice: { okna: { zapnuta: true, vyskyty: [hod('o', '2')] }, buranie: { zapnuta: true, vyskyty: [hod('b', '1')] } } })
  const lenOkna = prazdnyKonfig18({ dlazdice: { okna: { zapnuta: true, vyskyty: [hod('o', '2')] } } })
  it('„dohľad nastav na 5 hodín“ → jediný zapnutý dohľad (dva = otázka čipmi); „zruš búracie práce“', () => {
    const q = t.vykonaj('dohľad nastav na 5 hodín', c)
    expect(q.konfig).toBe(c)
    expect(q.otazka?.volby.map((x) => x.nazov)).toEqual(['Búracie práce – 5\u00a0hod', 'Osádzanie okien – 5\u00a0hod'])
    expect(t.vykonaj(q.otazka?.volby[1]?.prikaz as string, c).konfig.dlazdice.okna?.vyskyty[0]?.kusy).toBe('5')
    const v = t.vykonaj('dohľad nastav na 5 hodín', lenOkna)
    expect(v.r).toMatchObject({ druh: 'zmenit', ciel: { druh: 'cislo', dlazdica: 'okna', parameter: null, hodnota: '5' } })
    expect(v.konfig.dlazdice.okna?.vyskyty[0]?.kusy).toBe('5')
    expect(v.vety).toEqual(['Osádzanie okien: 2\u00a0→\u00a05\u00a0hod.'])
    const z = t.vykonaj('zruš búracie práce', c)
    expect(jeZapnuta(z.konfig, 'buranie')).toBe(false)
    expect(z.vety).toEqual(['Odobraté: Búracie práce.'])
    expect(t.vykonaj('nastav dohľad pri osádzaní okien na 2 hodiny', c).vety).toEqual(['Osádzanie okien už má 2\u00a0hod.'])
  })
})

describe('01 Stavba – práca – dlaždica s plochou, zákazka bez miestností', () => {
  const t = konfigurator(definicia01(), M, 'stavba-praca')
  const malba = (id: string, miestnosti: string[], farba = 'biela'): Vyskyt => ({ id, parametre: { farba }, miestnosti, vlastne: null, kusy: null, rozmer: null, sucasti: {} })
  const c = prazdnyKonfig({ dlazdice: { malba: { zapnuta: true, vyskyty: [malba('m', ['m1', 'm2', 'm3'])] } } })
  it('„odober maľbu z kuchyne“ → miestnosť z výskytu; „zmeň maľbu v obývačke na farebnú“ → obývačka do nového výskytu', () => {
    expect(t.vykonaj('odober maľbu z kuchyne', c).konfig.dlazdice.malba?.vyskyty.map((x) => x.miestnosti)).toEqual([['m1', 'm3']])
    const v = t.vykonaj('zmeň maľbu v obývačke na farebnú', c)
    expect(v.konfig.dlazdice.malba?.vyskyty.map((x) => [x.parametre.farba, x.miestnosti])).toEqual([
      ['biela', ['m2', 'm3']],
      ['far', ['m1']],
    ])
    expect(v.vety).toEqual(['Maľba – Obývačka: farba biela → farebná.'])
  })
  it('fáza C k19: obývačka v dvoch výskytoch (celý byt biela + farebná stena) – „… už je farebná“ sa po zmene nepovie, rovnaká veta raz', () => {
    const dva = prazdnyKonfig({ dlazdice: { malba: { zapnuta: true, vyskyty: [malba('m', ['m1', 'm2', 'm3']), malba('s', ['m1'], 'far')] } } })
    const v = t.vykonaj('zmeň maľbu v obývačke na farebnú', dva)
    expect(v.konfig.dlazdice.malba?.vyskyty.map((x) => [x.parametre.farba, x.miestnosti])).toEqual([
      ['biela', ['m2', 'm3']],
      ['far', ['m1']],
    ])
    expect(v.vety).toEqual(['Maľba – Obývačka: farba biela → farebná.'])
    // nič sa nemení (obe farebné): jedna veta „už je“
    const obe = prazdnyKonfig({ dlazdice: { malba: { zapnuta: true, vyskyty: [malba('m', ['m1', 'm2'], 'far'), malba('s', ['m1'], 'far')] } } })
    expect(t.vykonaj('zmeň maľbu v obývačke na farebnú', obe).vety).toEqual(['Maľba – Obývačka: farba už je farebná.'])
  })
  it('kolo k20 (B5): „odober dlažbu“ v 01 = dlaždica Dlažba (v rozpočte aj mimo neho), iný konfigurátor nevypne; „vypni dlažbu“ ako doteraz', () => {
    const sDlazbou = prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: true, vyskyty: [malba('d', ['m5'])] } } })
    // k18 / k19: otázka „práca, alebo konfigurátor?“ (s dlažbou) a vypnutie 09 (bez nej) – už nie
    expect(t.rozpoznaj('odober dlažbu', sDlazbou)).toMatchObject({ druh: 'odobrat', casti: [{ id: 'dlazba' }] })
    for (const x of ['odober dlažbu', 'zruš dlažbu', 'odstráň dlažbu', 'daj dlažbu preč']) expect(t.rozpoznaj(x, c), x).toMatchObject({ druh: 'odobrat', mimo: ['dlazba'] })
    expect(t.vykonaj('odober dlažbu', c).vety).toEqual(['V konfigurátore nie je: Dlažba.'])
    expect(t.rozpoznaj('vypni dlažbu', c)).toMatchObject({ druh: 'konfiguratory', vypnut: ['baterie-sanita-obklad-dlazba-radiatory'] })
    expect(t.rozpoznaj('odober konfigurátor dlažbu', c)).toMatchObject({ druh: 'konfiguratory', vypnut: ['baterie-sanita-obklad-dlazba-radiatory'] })
    expect(t.rozpoznaj('odober prácu dlažbu', sDlazbou)).toMatchObject({ druh: 'odobrat', casti: [{ id: 'dlazba' }] })
  })
  it('zákazka bez miestností: vec pod „Inde“ sa odoberie celá, veta bez „Inde“', () => {
    const t0 = konfigurator(definicia03(), [], 'zdravotechnika')
    const c0 = konfig03({ wc: [vec('w', {}, 1)] })
    const v = t0.vykonaj('odober wc', c0)
    expect(jeZapnuta(v.konfig, 'wc')).toBe(false)
    expect(v.vety).toEqual(['Odobraté: WC závesné.'])
  })
})

describe('vetyPovodnych – zákazka s pôvodnými položkami (generálka k18 nad kópiou dát firmy)', () => {
  it('pri „nie je“ a pôvodných položkách povie, kde ich rozpočtár upraví', () => {
    expect(vetyPovodnych(['V konfigurátore nie je: Klimatizácia.'], 36)).toEqual([
      'V konfigurátore nie je: Klimatizácia.',
      'Pôvodné položky (36) agent nemení – upravíte ich v zozname Pôvodné položky.',
    ])
    expect(vetyPovodnych(['Odobraté: Práčka.', 'V miestnosti Kuchyňa nie je: Radiátor.'], 2)).toHaveLength(3)
  })
  it('bez pôvodných položiek alebo keď sa niečo našlo, vety ostanú', () => {
    expect(vetyPovodnych(['V konfigurátore nie je: Práčka.'], 0)).toEqual(['V konfigurátore nie je: Práčka.'])
    expect(vetyPovodnych(['Odobraté: Radiátor – Spálňa.'], 36)).toEqual(['Odobraté: Radiátor – Spálňa.'])
    expect(vetyPovodnych(['Miestnosť „garáž“ v zákazke nie je. Miestnosti zákazky: Kuchyňa.'], 5)).toHaveLength(1)
  })
})
