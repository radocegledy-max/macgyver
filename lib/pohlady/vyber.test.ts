import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { NB } from '@/lib/kalkulacia/format'
import type { Rozpocet } from '@/lib/kalkulacia/typy'
import { MODULY, SKUPINY } from '@/lib/moduly'
import { vytvorObchod } from '@/lib/store'
import { citajSubor } from '@/lib/testy/data'
import { dobehni, simulovanyServer, verzieRozpoctu } from '@/lib/testy/server'
import {
  dlazdiceSkupiny,
  kodyDlazdic,
  oznamPlati,
  dovetokZavislych,
  oznamVypnutia,
  oznamZapnutia,
  oznamZruseniaVyberu,
  pohladVyberu,
  popisDlazdice,
  prepnutieDlazdice,
  rozdielPonuky,
  textOznamuVyberu,
  textVybranych,
  ukazZrusitVyber,
  vetaIbaNaCitanie,
  vratenieVyberu,
  zrusenieVyberu,
  type ModulVyberu,
  type PohladVyberu,
} from './vyber'

const s = (t: string) => t.replaceAll('_', NB)

let rozpocet: Rozpocet
beforeAll(async () => {
  rozpocet = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

/** Moduly kroku 1 z rozpočtu (zapnutie z rozpočtu, počet položiek z enginu). */
function moduly(r: Rozpocet): ModulVyberu[] {
  const v = vypocitajZakazku(r)
  return r.moduly.map((m) => ({ kod: m.kod, zapnuty: m.zapnuty, pocetPoloziek: v.moduly[m.kod]?.pocetPoloziek ?? 0 }))
}

/** Prázdna zákazka: 18 modulov bez položiek, zapnuté podľa `zapnute`. */
function prazdne(zapnute: readonly string[]): ModulVyberu[] {
  return MODULY.map((m) => ({ kod: m.kod, zapnuty: zapnute.includes(m.kod), pocetPoloziek: 0 }))
}

const cisla = (p: PohladVyberu) => p.skupiny.flatMap((g) => g.dlazdice.map((d) => d.cislo))

describe('pohľad kroku 1 – výber konfigurátorov (Koncept 3 §4.2)', () => {
  it('štyri tiché skupiny v poradí dizajnu, Réžia bez „a súhrn“; ilustrácia, názov a počet položiek, bez peňazí', () => {
    const p = pohladVyberu({ moduly: moduly(rozpocet) })
    expect(p.skupiny.map((g) => g.nazov)).toEqual(['Stavebné práce a inštalácie', 'Povrchy, okná a dvere', 'Interiér a vybavenie', 'Réžia'])
    expect(cisla(p)).toEqual([1, 2, 3, 4, 17, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14, 15, 16, 18])
    expect(p.skupiny[0]?.dlazdice[0]).toEqual({
      cislo: 1,
      kod: 'stavba-praca',
      nazov: 'Stavba – práca',
      ikona: '/assets/ikony/ikona-01.webp',
      vybrana: true,
      pocet: 51,
      popis: s('51_položiek'),
      skryta: false,
    })
    expect(JSON.stringify(p)).not.toMatch(/[€%]/)
    expect(p.vybranych).toBe(18)
    expect(p.stav).toBe(s('Vybrané: 18_konfigurátorov'))
  })

  it('vybraná = zapnutý v zákazke; počet so skloňovaním (aj položky mimo súčtu), prázdny konfigurátor bez počtu', () => {
    const r = { ...rozpocet, moduly: rozpocet.moduly.map((m) => (m.kod === 'dvere' ? { ...m, zapnuty: false } : m.kod === 'okna' ? { ...m, polozky: [] } : m)) }
    const p = pohladVyberu({ moduly: moduly(r) })
    const d = (kod: string) => p.skupiny.flatMap((g) => g.dlazdice).find((x) => x.kod === kod)
    expect(d('dvere')).toMatchObject({ vybrana: false, popis: expect.stringMatching(/položiek$/) })
    expect(d('okna')).toMatchObject({ vybrana: true, pocet: 0, popis: null })
    // Batérie a sanita: 37 položiek, z nich 6 mimo súčtu – krok 1 ráta všetky (ostanú v zákazke)
    expect(d('baterie-sanita-obklad-dlazba-radiatory')?.popis).toBe(s('37_položiek'))
    expect(p.vybranych).toBe(17)
  })

  it('stav v lište: skloňovanie a výzva pri nule', () => {
    expect(textVybranych(0)).toBe('Vyberte aspoň jeden konfigurátor')
    expect(textVybranych(1)).toBe(s('Vybrané: 1_konfigurátor'))
    expect(textVybranych(2)).toBe(s('Vybrané: 2_konfigurátory'))
    expect(textVybranych(4)).toBe(s('Vybrané: 4_konfigurátory'))
    expect(textVybranych(5)).toBe(s('Vybrané: 5_konfigurátorov'))
    expect(pohladVyberu({ moduly: prazdne([]) }).stav).toBe('Vyberte aspoň jeden konfigurátor')
    expect(pohladVyberu({ moduly: prazdne(['podlaha', 'dvere']) }).stav).toBe(s('Vybrané: 2_konfigurátory'))
  })

  it('popis dlaždice a oznam po vypnutí a zapnutí (kolo k24 a-B1 – čo sa stalo a rozdiel ponuky)', () => {
    expect([popisDlazdice(0), popisDlazdice(1), popisDlazdice(3), popisDlazdice(12)]).toEqual([null, s('1_položka'), s('3_položky'), s('12_položiek')])
    expect(oznamVypnutia('Stavba – práca', '-9346.59')).toBe(s('Konfigurátor Stavba – práca nepôjde do ponuky ani PDF (-9_346,59_€) · položky ostávajú uložené'))
    expect(oznamVypnutia('Okná')).toBe('Konfigurátor Okná nepôjde do ponuky ani PDF · položky ostávajú uložené')
    expect(oznamZapnutia('Stavba – práca', '9346.59')).toBe(s('Konfigurátor Stavba – práca je znova v ponuke (+9_346,59_€)'))
    expect(oznamZapnutia('Okná')).toBe('Konfigurátor Okná je znova v ponuke')
    // rozdiel ponuky bez DPH z enginu (pred a po)
    expect(rozdielPonuky({ dph: { zaklad: '66527.76' } } as Parameters<typeof rozdielPonuky>[0], { dph: { zaklad: '57181.17' } } as Parameters<typeof rozdielPonuky>[1])).toBe('-9346.59')
    // vypnutie konfigurátora prác: položky materiálu, ktoré sa z neho rátajú, z rozpočtu zmizli (po zapnutí sa vrátia)
    const m = (kod: string, nazov: string, n: number) => ({ kod, nazov, polozky: Array.from({ length: n }) })
    const pred = [m('stavba-praca', 'Stavba – práca', 30), m('stavba-material', 'Stavba – materiál', 21), m('okna', 'Okná', 2)]
    expect(dovetokZavislych(pred, [m('stavba-praca', '', 30), m('stavba-material', '', 0), m('okna', '', 2)], ['stavba-praca'])).toBe(
      ' · položky v Stavba – materiál, ktoré sa z neho rátajú, sa vrátia po zapnutí',
    )
    expect(dovetokZavislych(pred, [m('stavba-praca', '', 30), m('stavba-material', '', 3), m('okna', '', 0)], ['stavba-praca'])).toBe(
      ' · položky v Stavba – materiál a Okná, ktoré sa z neho rátajú, sa vrátia po zapnutí',
    )
    // nič neubudlo, ubudlo iba v prepnutom konfigurátore alebo konfigurátor po zmene chýba
    expect(dovetokZavislych(pred, pred, ['stavba-praca'])).toBe('')
    expect(dovetokZavislych(pred, [m('stavba-praca', '', 0), m('stavba-material', '', 21), m('okna', '', 2)], ['stavba-praca'])).toBe('')
    expect(dovetokZavislych(pred, [m('stavba-praca', '', 30), m('stavba-material', '', 21)], ['stavba-praca'])).toBe(' · položky v Okná, ktoré sa z neho rátajú, sa vrátia po zapnutí')
    expect(oznamZruseniaVyberu(true)).toBe('Výber zrušený · položky ostávajú uložené')
    expect(oznamZruseniaVyberu(false)).toBe('Výber zrušený')
  })

  it('„Zrušiť výber“ iba v režime úprav a pri aspoň dvoch vybraných', () => {
    expect([0, 1, 2, 18].map((n) => ukazZrusitVyber(n, 'uprava'))).toEqual([false, false, true, true])
    for (const r of ['zamknute', 'stara', 'iba-citanie'] as const) expect(ukazZrusitVyber(18, r)).toBe(false)
  })
  it('veta pri verzii alebo role iba na čítanie', () => {
    expect(vetaIbaNaCitanie('uprava')).toBeNull()
    // „odoslaná“ je stav verzie – aplikácia klientovi nič neposiela (kolo k20 B3)
    expect(vetaIbaNaCitanie('zamknute')).toMatch(/^Táto verzia je odoslaná \(uzamknutá\)/)
    expect(vetaIbaNaCitanie('stara')).toMatch(/staršiu verziu/)
    expect(vetaIbaNaCitanie('iba-citanie')).toBe('Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
  })

  it('kolo k22 A2: s novšou verziou odoslaná neposiela robiť ďalšiu; Čitateľ v staršej verzii bez zmien', () => {
    expect(vetaIbaNaCitanie('zamknute', false, true)).toBe(
      'Táto verzia je odoslaná (uzamknutá), preto sa výber konfigurátorov nedá meniť. Zmeny sa robia v najnovšej verzii.',
    )
    expect(vetaIbaNaCitanie('zamknute', true, true)).toBe('Táto verzia je odoslaná. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
    expect(vetaIbaNaCitanie('stara', false, true)).toBe('Prezeráte staršiu verziu zákazky – výber konfigurátorov sa dá meniť iba v poslednej verzii.')
    expect(vetaIbaNaCitanie('stara', true, true)).toBe('Prezeráte staršiu verziu zákazky. Máte prístup iba na čítanie – výber konfigurátorov nemôžete meniť.')
  })
})

describe('zmena výberu bez otázky: prepnutie, Zrušiť výber, oznam a Vrátiť', () => {
  const d = (kod: string, vybrana: boolean, pocet: number) => ({ kod, nazov: 'Podlaha', vybrana, pocet })

  it('prepnutie dlaždice = jedna operácia; oznam pri vypnutí aj zapnutí konfigurátora s položkami (kolo k24 a-B1)', () => {
    expect(prepnutieDlazdice(d('podlaha', true, 4))).toEqual({
      kody: ['podlaha'],
      operacie: [{ typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: false } }],
      oznam: 'Konfigurátor Podlaha nepôjde do ponuky ani PDF · položky ostávajú uložené',
      prepnutie: { nazov: 'Podlaha', zapnutie: false },
    })
    expect(prepnutieDlazdice(d('podlaha', true, 0))).toEqual({ kody: ['podlaha'], operacie: [{ typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: false } }], oznam: null })
    expect(prepnutieDlazdice(d('podlaha', false, 4))).toEqual({
      kody: ['podlaha'],
      operacie: [{ typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: true } }],
      oznam: 'Konfigurátor Podlaha je znova v ponuke',
      prepnutie: { nazov: 'Podlaha', zapnutie: true },
    })
    // zapnutie konfigurátora bez položiek (nová zákazka) bez oznamu
    expect(prepnutieDlazdice(d('podlaha', false, 0)).oznam).toBeNull()
    // text oznamu so sumou z enginu; Zrušiť výber a zmena bez oznamu bez zmeny
    expect(textOznamuVyberu(prepnutieDlazdice(d('podlaha', true, 4)), '-120.5')).toBe(s('Konfigurátor Podlaha nepôjde do ponuky ani PDF (-120,50_€) · položky ostávajú uložené'))
    expect(textOznamuVyberu(prepnutieDlazdice(d('podlaha', false, 4)), '120.5')).toBe(s('Konfigurátor Podlaha je znova v ponuke (+120,50_€)'))
    expect(textOznamuVyberu(prepnutieDlazdice(d('podlaha', true, 0)), '0')).toBeNull()
    expect(textOznamuVyberu(zrusenieVyberu(prazdne(['podlaha'])), '0')).toBe('Výber zrušený')
  })

  it('Zrušiť výber vypne všetky zapnuté (jedna dávka); oznam podľa toho, či mali položky', () => {
    const m = prazdne(['podlaha', 'dvere', 'okna']).map((x) => (x.kod === 'dvere' ? { ...x, pocetPoloziek: 3 } : x))
    expect(zrusenieVyberu(m)).toEqual({
      kody: m.filter((x) => x.zapnuty).map((x) => x.kod),
      operacie: m.filter((x) => x.zapnuty).map((x) => ({ typ: 'modul.uprav', modul: x.kod, zmeny: { zapnuty: false } })),
      oznam: 'Výber zrušený · položky ostávajú uložené',
    })
    expect(zrusenieVyberu(m).kody.toSorted()).toEqual(['dvere', 'okna', 'podlaha'])
    expect(zrusenieVyberu(prazdne(['podlaha', 'okna'])).oznam).toBe('Výber zrušený')
    expect(zrusenieVyberu(prazdne([]))).toEqual({ kody: [], operacie: [], oznam: 'Výber zrušený' })
  })

  it('oznam platí, kým je niektorý z jeho konfigurátorov vypnutý; Vrátiť zapne iba tie, ktoré sú stále vypnuté', () => {
    const m = prazdne(['dvere'])
    expect(oznamPlati(['podlaha', 'dvere'], m)).toBe(true)
    expect(oznamPlati(['dvere'], m)).toBe(false)
    expect(oznamPlati([], m)).toBe(false)
    expect(vratenieVyberu(['podlaha', 'dvere'], m)).toEqual([{ typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: true } }])
    expect(vratenieVyberu(['dvere'], m)).toEqual([])
    // oznam zapnutia (kolo k24 a-B1): platí, kým sú všetky zapnuté; Vrátiť ich znova vypne
    expect(oznamPlati(['dvere'], m, true)).toBe(true)
    expect(oznamPlati(['podlaha'], m, true)).toBe(false)
    expect(oznamPlati([], m, true)).toBe(false)
    expect(vratenieVyberu(['dvere'], m, true)).toEqual([{ typ: 'modul.uprav', modul: 'dvere', zmeny: { zapnuty: false } }])
    expect(vratenieVyberu(['podlaha'], m, true)).toEqual([])
  })

  it('vzorová zákazka v obchode: Zrušiť výber je jeden krok histórie (jedno Vrátiť zmenu vráti všetkých), Vrátiť z oznamu tiež', async () => {
    const server = simulovanyServer(rozpocet)
    const o = vytvorObchod({ rozpocet, verziaRozpoctuId: 'v1', verzie: verzieRozpoctu(rozpocet) }, { ulozit: server.ulozit })
    const stav = () => moduly(o.stav().rozpocet)
    const z = zrusenieVyberu(stav())
    expect(z.kody).toHaveLength(18)
    expect(z.oznam).toBe('Výber zrušený · položky ostávajú uložené')
    expect(o.vykonaj(z.operacie)).toEqual({ ok: true })
    expect(pohladVyberu({ moduly: stav() }).vybranych).toBe(0)
    // položky ostali v zákazke
    expect(stav().reduce((n, m) => n + m.pocetPoloziek, 0)).toBe(moduly(rozpocet).reduce((n, m) => n + m.pocetPoloziek, 0))
    expect(o.stav().historia).toEqual({ spat: 1, znova: 0 })
    expect(oznamPlati(z.kody, stav())).toBe(true)

    expect(o.spat()).toEqual({ ok: true })
    expect(pohladVyberu({ moduly: stav() }).vybranych).toBe(18)
    expect(oznamPlati(z.kody, stav())).toBe(false)

    // Vrátiť z oznamu: znova zapne všetkých jednou dávkou (aj keď medzitým jeden zapol ručne)
    expect(o.vykonaj(zrusenieVyberu(stav()).operacie)).toEqual({ ok: true })
    expect(o.vykonaj(prepnutieDlazdice({ kod: 'podlaha', nazov: 'Podlaha', vybrana: false, pocet: 4 }).operacie)).toEqual({ ok: true })
    const vrat = vratenieVyberu(z.kody, stav())
    expect(vrat).toHaveLength(17)
    expect(o.vykonaj(vrat)).toEqual({ ok: true })
    expect(pohladVyberu({ moduly: stav() }).vybranych).toBe(18)
    await dobehni()
    await o.cakajNaUlozenie()
    expect(server.stav().rozpocet.moduly.every((m) => m.zapnuty)).toBe(true)
  })
})

describe('poradie a skrytie dlaždíc zo Správy → Konfigurátory', () => {
  const predvolene = () => MODULY.map((m) => ({ kod: m.kod, poradie: m.cislo, skryty: false }))

  it('predvolené poradie (poradie = číslo) = poradie dizajnu; poradie platí v rámci skupiny', () => {
    expect(cisla(pohladVyberu({ moduly: prazdne([]), zobrazenie: predvolene() }))).toEqual(SKUPINY.flatMap((g) => g.moduly))
    // Klimatizácie (17) pred Elektroinštaláciu (4), Dvere (11) na začiatok globálne – ostanú v Povrchoch
    const z = predvolene().map((x) => (x.kod === 'klimatizacie' ? { ...x, poradie: 4 } : x.kod === 'elektroinstalacia' ? { ...x, poradie: 17 } : x.kod === 'dvere' ? { ...x, poradie: 0 } : x))
    const p = pohladVyberu({ moduly: prazdne([]), zobrazenie: z })
    expect(p.skupiny.map((g) => g.dlazdice.map((d) => d.cislo))).toEqual([
      [1, 2, 3, 17, 4],
      [11, 5, 6, 7, 8, 9],
      [10, 12, 13, 14, 15, 16],
      [18],
    ])
  })

  it('skrytý konfigurátor zmizne, iba ak nemá položky a nie je zapnutý; vždy ukázané kódy ostanú', () => {
    const z = predvolene().map((x) => (['mobiliar', 'svietidla', 'calunenie', 'okna'].includes(x.kod) ? { ...x, skryty: true } : x))
    const m = prazdne(['calunenie']).map((x) => (x.kod === 'svietidla' ? { ...x, pocetPoloziek: 2 } : x))
    const p = pohladVyberu({ moduly: m, zobrazenie: z })
    expect(cisla(p)).not.toContain(16)
    expect(cisla(p)).not.toContain(7)
    const interier = p.skupiny.find((g) => g.kluc === 'interier')?.dlazdice
    expect(interier?.map((d) => [d.cislo, d.skryta])).toEqual([
      [10, true],
      [12, false],
      [13, false],
      [14, false],
      [15, true],
    ])
    // dlaždica viditeľná pri otvorení ostane aj po zrušení výberu
    const pri = kodyDlazdic(p)
    const po = pohladVyberu({ moduly: prazdne([]), zobrazenie: z, vzdyUkazat: pri })
    expect(cisla(po)).toContain(15)
    expect(cisla(po)).not.toContain(16)
    expect(p.vybranych).toBe(1)
  })

  it('skupina bez jedinej dlaždice sa vynechá', () => {
    const z = predvolene().map((x) => (x.kod === 'rezijne-naklady' ? { ...x, skryty: true } : x))
    expect(pohladVyberu({ moduly: prazdne([]), zobrazenie: z }).skupiny.map((g) => g.kluc)).toEqual(['stavba', 'povrchy', 'interier'])
  })

  it('dlazdiceSkupiny: zhoda poradia → poradie dizajnu; neznámy kód v nastaveniach nevadí; neznáme číslo je chyba', () => {
    const r = dlazdiceSkupiny([10, 12, 13], [{ kod: 'vstavany-nabytok', poradie: 10, skryty: false }, { kod: 'neexistuje', poradie: 1, skryty: true }], () => false)
    expect(r.map((x) => x.modul.cislo)).toEqual([10, 13, 12])
    expect(dlazdiceSkupiny([10], undefined, () => false).map((x) => x.skryta)).toEqual([false])
    expect(() => dlazdiceSkupiny([99], undefined, () => false)).toThrow('Katalóg nemá modul 99.')
  })
})
