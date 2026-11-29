import { describe, expect, it } from 'vitest'
import type { PrehladVerzie } from '@/lib/data/typy'
import { NB } from '@/lib/kalkulacia/format'
import {
  FILTRE_EVIDENCIE,
  jeFilterEvidencie,
  jeTriedenieEvidencie,
  nazovStavu,
  poctyEvidencie,
  potvrdenieStavu,
  prejdeFiltromStavu,
  rozpracovanaVerzia,
  STAVY_ZAKAZKY,
  textPoctuVyberu,
  textPrazdnehoVyberu,
  textZmenyZakazky,
  vydanePonuky,
  vyberZakazky,
  zhodaHladania,
  zoradZakazky,
  type TriedenaZakazka,
} from './evidencia'

const t = (x: string) => x.replaceAll(NB, ' ')

type Z = TriedenaZakazka & { id: string }
const z = (id: string, o: Partial<Z> = {}): Z => ({
  id,
  nazov: `Zákazka ${id}`,
  klient: { meno: null, adresa: null },
  stav: 'rozpracovane',
  zmeneneKedy: '2026-11-01T10:00:00.000Z',
  bezDph: '100.00',
  zisk: '10.00',
  ...o,
})

const ZAKAZKY: Z[] = [
  z('a', { nazov: 'Byt Ružinov', klient: { meno: 'Ján Novák', adresa: 'Hlavná 1, Bratislava' }, stav: 'odoslane', zmeneneKedy: '2026-11-10T08:00:00.000Z', bezDph: '66131.21', zisk: '10659.20' }),
  z('b', { nazov: 'Chata Šumiac', klient: { meno: 'Éva Ďurišová', adresa: 'Šumiac 12' }, stav: 'realizacia', zmeneneKedy: '2026-11-12T09:00:00.000Z', bezDph: '9000.00', zisk: '900.00' }),
  z('c', { nazov: 'Kancelária', stav: 'ukoncene', zmeneneKedy: '2026-10-01T09:00:00.000Z', bezDph: null, zisk: null }),
  z('d', { nazov: 'apartmán Petržalka', klient: { meno: 'Adam Čierny', adresa: null }, stav: 'rozpracovane', zmeneneKedy: '2026-11-11T09:00:00.000Z', bezDph: '120000.50', zisk: '-50.00' }),
  z('e', { nazov: 'Dom Senec', stav: 'schvalene', zmeneneKedy: '2026-11-09T09:00:00.000Z', bezDph: '9000.00', zisk: '1000.00' }),
]

describe('rozpracovaná nová verzia odoslanej zákazky (kolo k20 C11)', () => {
  it('„rozpracovaná v2“ iba keď zákazka nie je rozpracovaná a jej posledná (druhá a ďalšia) verzia ešte nie je odoslaná', () => {
    expect(rozpracovanaVerzia({ stav: 'odoslane', odoslana: false, cisloVerzie: 2 })).toBe('rozpracovaná v2')
    expect(rozpracovanaVerzia({ stav: 'schvalene', odoslana: false, cisloVerzie: 3 })).toBe('rozpracovaná v3')
    expect(rozpracovanaVerzia({ stav: 'odoslane', odoslana: true, cisloVerzie: 2 })).toBeNull()
    expect(rozpracovanaVerzia({ stav: 'rozpracovane', odoslana: false, cisloVerzie: 2 })).toBeNull()
    // stav zmenený bez odoslania („Iba zmeniť stav“) pri prvej verzii – bez dovetku
    expect(rozpracovanaVerzia({ stav: 'odoslane', odoslana: false, cisloVerzie: 1 })).toBeNull()
    expect(rozpracovanaVerzia({ stav: 'odoslane', odoslana: false, cisloVerzie: null })).toBeNull()
  })
})

describe('stavy zákazky', () => {
  it('poradie životného cyklu z enumu DB a názvy', () => {
    expect(STAVY_ZAKAZKY.map((s) => s.kluc)).toEqual(['rozpracovane', 'odoslane', 'schvalene', 'realizacia', 'ukoncene'])
    expect(STAVY_ZAKAZKY.map((s) => s.nazov)).toEqual(['Rozpracovaná', 'Odoslaná', 'Schválená', 'Realizácia', 'Ukončená'])
    expect(nazovStavu('schvalene')).toBe('Schválená')
  })

  it('filtre: Všetky bez ukončených, každý stav zvlášť, počty', () => {
    expect(FILTRE_EVIDENCIE.map((f) => f.nazov)).toEqual(['Všetky', 'Rozpracované', 'Odoslané', 'Schválené', 'Realizácia', 'Ukončené'])
    expect(prejdeFiltromStavu('ukoncene', 'vsetky')).toBe(false)
    expect(prejdeFiltromStavu('realizacia', 'vsetky')).toBe(true)
    expect(prejdeFiltromStavu('ukoncene', 'ukoncene')).toBe(true)
    expect(prejdeFiltromStavu('odoslane', 'schvalene')).toBe(false)
    expect(poctyEvidencie(ZAKAZKY)).toEqual({ vsetky: 4, rozpracovane: 1, odoslane: 1, schvalene: 1, realizacia: 1, ukoncene: 1 })
    expect(jeFilterEvidencie('ukoncene')).toBe(true)
    expect(jeFilterEvidencie('archiv')).toBe(false)
    expect(jeTriedenieEvidencie('zisk')).toBe(true)
    expect(jeTriedenieEvidencie(3)).toBe(false)
  })
})

describe('hľadanie (bez diakritiky, viac slov)', () => {
  it('názov, klient aj adresa; veľké písmená a diakritika nerozhodujú', () => {
    const najdi = (q: string) => ZAKAZKY.filter((x) => zhodaHladania(x, q)).map((x) => x.id)
    expect(najdi('')).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(najdi('   ')).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(najdi('ruzinov')).toEqual(['a'])
    expect(najdi('NOVAK')).toEqual(['a'])
    expect(najdi('hlavna bratislava')).toEqual(['a'])
    expect(najdi('durisova')).toEqual(['b'])
    expect(najdi('šumiac')).toEqual(['b'])
    expect(najdi('novak senec')).toEqual([])
    expect(najdi('cierny')).toEqual(['d'])
  })

  it('číslo zákazky: celé, časť aj spolu s názvom; zákazka bez čísla (starý tvar) sa hľadá ďalej podľa textu', () => {
    const sCislami = ZAKAZKY.map((x, i) => (x.id === 'e' ? x : { ...x, cislo: `2026-${String(i + 7).padStart(3, '0')}` }))
    const najdi = (q: string) => sCislami.filter((x) => zhodaHladania(x, q)).map((x) => x.id)
    expect(najdi('2026-008')).toEqual(['b'])
    expect(najdi('2026-0')).toEqual(['a', 'b', 'c', 'd'])
    expect(najdi('2026-007 ruzinov')).toEqual(['a'])
    expect(najdi('senec')).toEqual(['e'])
  })
})

describe('triedenie', () => {
  const ids = (tr: Parameters<typeof zoradZakazky>[1]) => zoradZakazky(ZAKAZKY, tr).map((x) => x.id)
  it('posledná zmena – najnovšia prvá', () => expect(ids('zmena')).toEqual(['b', 'd', 'a', 'e', 'c']))
  it('názov podľa slovenskej abecedy (veľkosť písmen nerozhoduje, Ch za H pred K)', () => expect(ids('nazov')).toEqual(['d', 'a', 'e', 'b', 'c']))
  it('klient podľa abecedy, bez klienta na koniec (pri zhode najnovšia)', () => expect(ids('klient')).toEqual(['d', 'b', 'a', 'e', 'c']))
  it('stav v poradí životného cyklu', () => expect(ids('stav')).toEqual(['d', 'a', 'e', 'b', 'c']))
  it('predaj a zisk od najvyššieho, bez rozpočtu na koniec, pri zhode posledná zmena', () => {
    expect(ids('predaj')).toEqual(['d', 'a', 'b', 'e', 'c'])
    expect(ids('zisk')).toEqual(['a', 'e', 'b', 'd', 'c'])
  })
  it('nemení vstup', () => {
    const kopia = [...ZAKAZKY]
    zoradZakazky(ZAKAZKY, 'nazov')
    expect(ZAKAZKY).toEqual(kopia)
  })
})

describe('výber (filter + hľadanie + triedenie) a texty', () => {
  it('kombinácia', () => {
    expect(vyberZakazky(ZAKAZKY, { filter: 'vsetky', dopyt: '', triedenie: 'zmena' }).map((x) => x.id)).toEqual(['b', 'd', 'a', 'e'])
    expect(vyberZakazky(ZAKAZKY, { filter: 'ukoncene', dopyt: '', triedenie: 'zmena' }).map((x) => x.id)).toEqual(['c'])
    expect(vyberZakazky(ZAKAZKY, { filter: 'vsetky', dopyt: 'byt', triedenie: 'nazov' }).map((x) => x.id)).toEqual(['a'])
    expect(vyberZakazky(ZAKAZKY, { filter: 'odoslane', dopyt: 'chata', triedenie: 'zmena' })).toEqual([])
  })

  it('počet a prázdny výber', () => {
    expect(t(textPoctuVyberu(5, 5))).toBe('5 zákaziek')
    expect(t(textPoctuVyberu(1, 1))).toBe('1 zákazka')
    expect(t(textPoctuVyberu(2, 12))).toBe('2 z 12 zákaziek')
    expect(t(textPoctuVyberu(0, 1))).toBe('0 z 1 zákazky')
    expect(textPrazdnehoVyberu('vsetky', ' novák ')).toBe('Pre „novák“ sa nenašla žiadna zákazka.')
    expect(textPrazdnehoVyberu('schvalene', 'x')).toBe('Pre „x“ sa nenašla žiadna zákazka v stave Schválené.')
    expect(textPrazdnehoVyberu('vsetky', '')).toBe('Všetky zákazky sú ukončené – nájdete ich vo filtri Ukončené.')
    expect(textPrazdnehoVyberu('realizacia', '')).toBe('Žiadna zákazka v stave Realizácia.')
  })
})

describe('potvrdenie zmeny stavu (nevratné vo vzťahu k verzii)', () => {
  it('Odoslaná a ďalej s neodoslanou verziou → ponúknuť odoslanie; späť do Rozpracovanej s odoslanou → nová verzia', () => {
    for (const ciel of ['odoslane', 'schvalene', 'realizacia', 'ukoncene'] as const) {
      expect(potvrdenieStavu(ciel, false)).toBe('odoslat')
      expect(potvrdenieStavu(ciel, true)).toBeNull()
    }
    expect(potvrdenieStavu('rozpracovane', true)).toBe('rozpracovat')
    expect(potvrdenieStavu('rozpracovane', false)).toBeNull()
    // zákazka bez verzie: nie je čo odoslať ani kopírovať
    expect(potvrdenieStavu('schvalene', false, false)).toBeNull()
  })
})

describe('vydané ponuky a posledné zmeny', () => {
  const sumy = { naklad: '1', bezDph: '100.00', dph: '23.00', sDph: '123.00', platitelDph: true, zisk: '10.00', pocetModulov: 18, pocetSUpozornenim: 0 }
  const v = (cislo: number, uzamknuta: PrehladVerzie['uzamknuta'], o: Partial<PrehladVerzie> = {}): PrehladVerzie => ({
    id: `v${cislo}`,
    cislo,
    stav: uzamknuta ? 'odoslana' : 'rozpracovana',
    uzamknuta,
    vytvorene: { kedy: '2026-11-01T09:00:00.000Z', kto: 'Eva' },
    zdrojovaVerziaId: null,
    cisloPonuky: null,
    sumy,
    ...o,
  })

  it('iba odoslané verzie, najnovšia prvá, s kto / kedy / sumami', () => {
    const p = vydanePonuky([
      v(1, { kedy: '2026-11-02T09:05:00.000Z', kto: 'Eva Nováková' }),
      v(3, null),
      v(2, { kedy: '2026-11-05T15:30:00.000Z', kto: null }, { cisloPonuky: '2026-0007', sumy: { ...sumy, bezDph: '200.00', sDph: '246.00' } }),
    ])
    expect(p).toEqual([
      { verziaId: 'v2', cislo: 2, nazov: 'Verzia 2', cisloPonuky: '2026-0007', odoslana: '5. 11. 2026 o 16:30', kto: null, bezDph: '200.00', sDph: '246.00' },
      { verziaId: 'v1', cislo: 1, nazov: 'Verzia 1', cisloPonuky: null, odoslana: '2. 11. 2026 o 10:05', kto: 'Eva Nováková', bezDph: '100.00', sDph: '123.00' },
    ])
    expect(vydanePonuky([v(1, null)])).toEqual([])
  })

  it('texty zmien z AuditLogu', () => {
    const zm = (o: Partial<Parameters<typeof textZmenyZakazky>[0]>) =>
      textZmenyZakazky({ kedy: '2026-11-12T09:05:00.000Z', kto: 'Eva', zdroj: 'rucne', operacia: null, entita: 'zakazka', pole: null, nova: null, pocet: 1, ...o })
    expect(zm({ operacia: 'zakazka.uprav', pole: 'stav', nova: 'schvalene' })).toEqual({ text: 'Stav: Schválená', kto: '12. 11. 2026 o 10:05 · Eva' })
    expect(zm({ operacia: 'zakazka.uprav', pole: 'nazov', nova: 'Byt 2' }).text).toBe('Premenovaná na „Byt 2“')
    expect(zm({ operacia: 'zakazka.uprav', entita: 'zakazka_klient', pocet: 3 }).text).toBe('Upravené údaje klienta')
    expect(zm({ operacia: 'zakazka.uprav', pole: 'aiPovolene' }).text).toBe('Zmenená AI pre zákazku')
    expect(zm({ operacia: 'zakazka.uprav', pole: 'zodpovednyId' }).text).toBe('Upravené údaje zákazky')
    expect(zm({ operacia: 'verzia.odosli', pocet: 3 }).text).toBe('Verzia odoslaná a uzamknutá')
    expect(zm({ operacia: 'polozka.uprav', zdroj: 'ai', kto: null })).toEqual({ text: 'Upravené položky', kto: '12. 11. 2026 o 10:05 · AI' })
    expect(zm({ operacia: 'neznama' }).text).toBe('Zmena zákazky')
    // čoho sa zmena týka (prvá položka dávky, pri viacerých „a ďalšie“)
    expect(zm({ operacia: 'polozka.pridaj', entita: 'polozka', predmet: 'Dlažba', entit: 1 }).text).toBe('Pridané položky · „Dlažba“')
    expect(zm({ operacia: 'polozka.uprav', entita: 'polozka', predmet: 'Obklad', entit: 3 }).text).toBe('Upravené položky · „Obklad“ a ďalšie (2)')
    expect(zm({ operacia: 'polozka.odstran', entita: 'polozka', predmet: null, entit: 1 }).text).toBe('Odstránené položky')
    // voľby konfigurátora a miestnosti (kolo k20 C6) – nie „Zmena zákazky“
    expect(zm({ operacia: 'konfig.nastav', entita: 'konfig', modul: 'kovovyroba', predmet: 'HÁČIKY – Kúpeľňa 3×', entit: 1 }).text).toBe(
      'Zmenené voľby konfigurátora 08 Kovovýroba · „HÁČIKY – Kúpeľňa 3×“',
    )
    expect(zm({ operacia: 'konfig.nastav', entita: 'konfig', modul: null }).text).toBe('Zmenené voľby konfigurátora')
    expect(zm({ operacia: 'konfig.nastav', entita: 'konfig', modul: 'neznamy' }).text).toBe('Zmenené voľby konfigurátora')
    expect(zm({ operacia: 'miestnost.pridaj', entita: 'konfig', predmet: 'Kuchyňa', entit: 1 }).text).toBe('Pridaná miestnosť · „Kuchyňa“')
    expect(zm({ operacia: 'miestnost.uprav', entita: 'miestnost', predmet: 'Spálňa', entit: 1 }).text).toBe('Upravená miestnosť · „Spálňa“')
    expect(zm({ operacia: 'miestnost.odstran', entita: 'miestnost', predmet: 'Komora', entit: 2 }).text).toBe('Odstránená miestnosť · „Komora“ a ďalšie (1)')
  })
})
