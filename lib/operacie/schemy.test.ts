import { describe, expect, it } from 'vitest'
import { z } from '@/lib/zod'

import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { citajSubor } from '@/lib/testy/data'
import { fixturaZPrototypu, malyRozpocet, vzorovaZakazka } from '@/lib/testy/operacie'

import { kanonicke, naPresnost, pocetDesatinnych, rovnakeCisla, schemaCisla, vRozsahu } from './cisla'
import { davkaSchema, vysledokUlozeniaSchema } from './protokol'
import { CHYBA_NAZVU_SEKCIE, operaciaSchema, operacieSchema, rozpocetSchema, TYPY_OPERACII } from './schemy'
import { aplikujDavku } from './aplikuj'
import { mapaChyb, overOperaciu } from './validacia'

const dovod = (op: unknown) => {
  const v = overOperaciu(op)
  return v.ok ? null : v.dovod
}

const uprav = (zmeny: unknown) => ({ typ: 'polozka.uprav', modul: 'm1', id: 'p1', zmeny })

describe('čísla', () => {
  it.each([
    ['mnozstvo', '72.8', true],
    ['mnozstvo', '0', true],
    ['mnozstvo', '1.235', true],
    ['mnozstvo', '1.2350', true],
    ['mnozstvo', '1.2345', false],
    ['mnozstvo', '-1', false],
    ['mnozstvo', '01', false],
    ['mnozstvo', '1e3', false],
    ['mnozstvo', '1,5', false],
    ['mnozstvo', ' 1', false],
    ['mnozstvo', '.5', false],
    ['mnozstvo', '1000000001', false],
    ['cena', '6.4930', true],
    ['cena', '0.87775', false],
    ['prirazka', '0.2143586807', true],
    ['prirazka', '0.21435868071', false],
    ['prirazka', '100', true],
    ['prirazka', '100.1', false],
    ['rabat', '1', true],
    ['rabat', '1.01', false],
    ['podiel', '0.333333', true],
    ['podiel', '0.3333333', false],
    ['sadzbaDph', '0.23', true],
    ['vymera', '102.8', true],
  ] as const)('%s „%s“ → %s', (druh, x, ok) => {
    expect(schemaCisla(druh, 'popis').safeParse(x).success).toBe(ok)
  })

  it('hlášky: formát, presnosť, rozsah; popis pre AI', () => {
    const s = schemaCisla('mnozstvo', 'Množstvo v MJ.')
    const hlasky = (x: string) => s.safeParse(x).error?.issues.map((i) => i.message)
    expect(hlasky('-1')).toEqual(['Množstvo musí byť nezáporné číslo zapísané ako text s desatinnou bodkou, napr. „12.5“.'])
    expect(hlasky('1.2345')).toEqual(['Množstvo smie mať najviac 3 desatinné miesta.'])
    expect(hlasky('2000000000')).toEqual(['Množstvo smie byť najviac 1000000000.'])
    expect(schemaCisla('prirazka', 'x').safeParse('0.12345678901').error?.issues[0]?.message).toBe(
      'Prirážka smie mať najviac 10 desatinných miest.',
    )
    expect(s.description).toBe('Množstvo v MJ.')
  })

  it('pomocné funkcie', () => {
    expect([pocetDesatinnych('12'), pocetDesatinnych('12.50'), pocetDesatinnych('0.0001')]).toEqual([0, 1, 4])
    expect([kanonicke('12.50'), kanonicke('0.0'), kanonicke('7')]).toEqual(['12.5', '0', '7'])
    expect([naPresnost('1.23456', 'mnozstvo'), naPresnost('1.23455', 'cena'), naPresnost('0.123456789049', 'prirazka')]).toEqual([
      '1.235',
      '1.2346',
      '0.123456789',
    ])
    expect([vRozsahu('-1', 'cena'), vRozsahu('1.5', 'rabat'), vRozsahu('1', 'rabat')]).toEqual([false, false, true])
    expect([rovnakeCisla('1.50', '1.5'), rovnakeCisla(null, null), rovnakeCisla(null, '0'), rovnakeCisla('1', '2')]).toEqual([
      true,
      true,
      false,
      false,
    ])
  })
})

describe('schémy entít', () => {
  it('vzorová zákazka, fixtúra prototypu a malý rozpočet prejdú schémou rozpočtu', () => {
    for (const r of [vzorovaZakazka(), fixturaZPrototypu(), malyRozpocet()]) {
      const v = rozpocetSchema.safeParse(r)
      expect(v.error?.issues ?? []).toEqual([])
    }
  })

  it('skutočný import Excelu prejde schémou rozpočtu', async () => {
    const { rozpocet } = await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    expect(rozpocetSchema.safeParse(rozpocet).error?.issues ?? []).toEqual([])
  })

  it('sekcia bez názvu: celý rozpočet ju pripúšťa (načítaná zákazka sa neodmietne); vzor a import Excelu ju nemajú', async () => {
    const r = malyRozpocet()
    const m = r.moduly[0]!
    const bezNazvu = { ...r, moduly: [{ ...m, sekcie: [...m.sekcie, { id: 'prazdna', nazov: '', poradie: 99 }] }, ...r.moduly.slice(1)] }
    expect(rozpocetSchema.safeParse(bezNazvu).error?.issues ?? []).toEqual([])
    // sprievodca kopíruje sekcie vzoru aj s názvom (lib/ai/sprievodca.ts) – žiadna nesmie byť prázdna
    const { rozpocet } = await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))
    for (const vzor of [vzorovaZakazka(), rozpocet]) {
      const sekcie = vzor.moduly.flatMap((x) => x.sekcie)
      expect(sekcie.length).toBeGreaterThan(18)
      expect(sekcie.filter((x) => x.nazov.trim() === '')).toEqual([])
    }
  })

  it('termín: platné dátumy, neplatný deň', () => {
    const termin = (od: string) => ({ typ: 'modul.uprav', modul: 'm1', zmeny: { termin: { rezim: 'datumy', od, do: null, text: '' } } })
    expect(dovod(termin('2027-03-01'))).toBeNull()
    expect(dovod(termin('2028-02-29'))).toBeNull()
    expect(dovod(termin('2027-02-29'))).toBe('Pole „zmeny.termin.od“: Dátum musí byť platný a v tvare RRRR-MM-DD, napr. „2027-03-01“.')
    expect(dovod(termin('1. 3. 2027'))).toMatch(/^Pole „zmeny.termin.od“: Dátum musí/)
  })
})

describe('schémy operácií', () => {
  it('16 typov operácií, každý s popisom v JSON schéme pre AI', () => {
    const js = z.toJSONSchema(operaciaSchema) as unknown as { oneOf: { properties: { typ: { const: string } }; description?: string }[] }
    expect(js.oneOf.map((o) => o.properties.typ.const)).toEqual([...TYPY_OPERACII])
    expect(js.oneOf.every((o) => (o.description ?? '').length > 10)).toBe(true)
    expect(JSON.stringify(z.toJSONSchema(operacieSchema))).toContain('„0.2“ = 20 %')
  })

  it('neznáme polia sa odmietnu na každej úrovni', () => {
    expect(dovod({ ...uprav({ predmet: 'x' }), navyse: 1 })).toBe('Neznáme pole: „navyse“.')
    expect(dovod(uprav({ predmet: 'x', id: 'iny' }))).toBe('Pole „zmeny“: Neznáme pole: „id“.')
    expect(dovod(uprav({ poradie: 3 }))).toBe('Pole „zmeny“: Neznáme pole: „poradie“. Pole „zmeny“: Zmena neobsahuje žiadne pole.')
    expect(dovod({ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2', mena: 'EUR' } })).toBe('Pole „zmeny“: Neznáme pole: „mena“.')
    expect(dovod({ typ: 'modul.uprav', modul: 'm1', zmeny: { platby: [{ podiel: '1', udalost: 'x', suma: '1' }] } })).toBe(
      'Pole „zmeny.platby.0“: Neznáme pole: „suma“.',
    )
  })

  it('slovenské hlášky: chýbajúce pole, typ, výber, typ operácie, dĺžka, prázdna zmena', () => {
    expect(dovod({ typ: 'polozka.uprav', modul: 'm1', id: 'p1' })).toBe('Pole „zmeny“: Chýba povinné pole.')
    expect(dovod(uprav({}))).toBe('Pole „zmeny“: Zmena neobsahuje žiadne pole.')
    expect(dovod(uprav({ predmet: 5 }))).toBe('Pole „zmeny.predmet“: Očakáva sa text, prišlo číslo.')
    expect(dovod(uprav({ zapocitana: 'áno' }))).toBe('Pole „zmeny.zapocitana“: Očakáva sa áno/nie (true/false), prišlo text.')
    expect(dovod(uprav({ udaje: [] }))).toBe('Pole „zmeny.udaje“: Očakáva sa objekt, prišlo zoznam.')
    expect(dovod(uprav({ udaje: null }))).toBe('Pole „zmeny.udaje“: Očakáva sa objekt, prišlo null.')
    expect(dovod(uprav({ vazbaPrerusena: {} }))).toBe('Pole „zmeny.vazbaPrerusena“: Očakáva sa áno/nie (true/false), prišlo objekt.')
    expect(dovod(uprav({ mnozstvo: true }))).toBe('Pole „zmeny.mnozstvo“: Očakáva sa text, prišlo áno/nie.')
    expect(dovod(uprav({ predmet: () => 1 }))).toBe('Pole „zmeny.predmet“: Očakáva sa text, prišlo function.')
    expect(dovod(uprav({ rezim: 'auto' }))).toBe('Pole „zmeny.rezim“: Neplatná hodnota, povolené: „inherit“, „own“, „fixed“, „list“.')
    expect(dovod({ typ: 'polozka.zmen' })).toMatch(/^Pole „typ“: Neznámy typ operácie. Povolené typy: polozka.uprav, /)
    expect(dovod('polozka.uprav')).toBe('Očakáva sa objekt, prišlo text.')
    expect(dovod(uprav({ predmet: 'x'.repeat(501) }))).toBe('Pole „zmeny.predmet“: Text smie mať najviac 500 znakov.')
    expect(dovod(uprav({ udaje: { ['k'.repeat(61)]: 'x' } }))).toBe(`Pole „zmeny.udaje.${'k'.repeat(61)}“: Neplatná hodnota.`)
    expect(dovod(uprav({ udaje: { k: 'x'.repeat(4001) } }))).toBe('Pole „zmeny.udaje.k“: Hodnota je príliš veľká (najviac 4000).')
    expect(dovod({ typ: 'modul.uprav', modul: 'm1', zmeny: { poznamky: Array.from({ length: 51 }, () => '') } })).toBe(
      'Pole „zmeny.poznamky“: Modul smie mať najviac 50 poznámok.',
    )
    expect(dovod({ typ: 'polozka.uprav', modul: 'Stavba', id: 'p 1', zmeny: { mj: 'ks' } })).toBe(
      'Pole „modul“: Kód modulu smie obsahovať iba malé písmená bez diakritiky, číslice a „-“. ' +
        'Pole „id“: Id smie obsahovať iba písmená bez diakritiky, číslice, „-“ a „_“ (najviac 100 znakov).',
    )
    expect(dovod({ typ: 'vymera.odstran', kod: 'Steny' })).toMatch(/^Pole „kod“: Kód výmery smie obsahovať iba malé písmená/)
    expect(dovod({ typ: 'polozka.presun', modul: 'm1', id: 'p1', sekciaId: 's1', poradie: Number.NaN })).toBe(
      'Pole „poradie“: Poradie musí byť konečné číslo.',
    )
  })

  it('sekcia.pridaj a sekcia.uprav: prázdny názov ani názov iba z medzier neprejde (slovenská hláška, aj v dávke); JSON schéma pre AI', () => {
    const pridaj = (nazov: unknown) => ({ typ: 'sekcia.pridaj', modul: 'm1', sekcia: { id: 'n1', nazov } })
    const premenuj = (nazov: unknown) => ({ typ: 'sekcia.uprav', modul: 'm1', id: 's1', zmeny: { nazov } })
    for (const nazov of ['', ' ', '   ', '\t', '\n \u00a0', '\u202f']) {
      expect(dovod(pridaj(nazov)), JSON.stringify(nazov)).toBe(`Pole „sekcia.nazov“: ${CHYBA_NAZVU_SEKCIE}`)
      expect(dovod(premenuj(nazov)), JSON.stringify(nazov)).toBe(`Pole „zmeny.nazov“: ${CHYBA_NAZVU_SEKCIE}`)
    }
    expect(CHYBA_NAZVU_SEKCIE).toBe('Názov sekcie nesmie byť prázdny ani iba z medzier, napr. „Práce murárske“.')
    // názov s medzerami okolo, jedno písmeno a najdlhší názov prejdú; dlhší nie; neznáme pole stále nie
    for (const nazov of [' Obklady ', 'A', 'x'.repeat(200)]) {
      expect(dovod(pridaj(nazov))).toBeNull()
      expect(dovod(premenuj(nazov))).toBeNull()
    }
    expect(dovod(pridaj('x'.repeat(201)))).toBe('Pole „sekcia.nazov“: Text smie mať najviac 200 znakov.')
    expect(dovod(premenuj(5))).toBe('Pole „zmeny.nazov“: Očakáva sa text, prišlo číslo.')
    expect(dovod({ ...pridaj('A'), sekcia: { id: 'n1', nazov: 'A', poradie: 1 } })).toBe('Pole „sekcia“: Neznáme pole: „poradie“.')
    expect(dovod(pridaj(undefined))).toBe('Pole „sekcia.nazov“: Chýba povinné pole.')
    // dávka s prázdnym názvom sa neaplikuje celá (atomicky)
    const r = malyRozpocet()
    const m = r.moduly[0]!
    const v = aplikujDavku(r, [{ typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: 'n1', nazov: 'Dobrá' } }, { typ: 'sekcia.pridaj', modul: m.kod, sekcia: { id: 'n2', nazov: '  ' } }])
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.chyba.dovod).toContain(CHYBA_NAZVU_SEKCIE)
    // AI vidí v JSON schéme, že názov nesmie byť prázdny
    const js = JSON.stringify(z.toJSONSchema(operaciaSchema))
    expect(js.match(/"pattern":"\\\\S"/g)?.length).toBe(2)
    expect(js).toContain('Názov sekcie, napr. „Práce murárske“ (nie prázdny).')
    expect(js).toContain('Nový názov sekcie (nie prázdny).')
  })

  it('mapa chýb: neznámy očakávaný typ, príliš malá hodnota, iný kód', () => {
    expect(mapaChyb({ code: 'invalid_type', expected: 'bigint', input: 1 } as never)).toBe('Očakáva sa bigint, prišlo číslo.')
    expect(mapaChyb({ code: 'invalid_type', expected: 'string', input: 1n } as never)).toBe('Očakáva sa text, prišlo bigint.')
    expect(mapaChyb({ code: 'too_small', minimum: 1, origin: 'array', input: [] } as never)).toBe('Hodnota je príliš malá (najmenej 1).')
    expect(mapaChyb({ code: 'not_multiple_of', divisor: 2, input: 3 } as never)).toBe('Neplatná hodnota.')
    expect(operacieSchema.safeParse([], { error: mapaChyb }).error?.issues[0]?.message).toBe('Dávka musí obsahovať aspoň jednu operáciu.')
  })
})

describe('protokol', () => {
  const davka = {
    id: 'd-1',
    verziaRozpoctuId: 'v-1',
    operacie: [{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } }],
    ocakavaneVerzie: { rozpocet: 3, 'polozka:nova': null },
    zdroj: 'rucne',
    spatZnova: null,
    navrhId: null,
  }

  it('dávka: platná, záporná a desatinná verzia, neznámy zdroj, prázdne operácie', () => {
    expect(davkaSchema.safeParse(davka).success).toBe(true)
    expect(davkaSchema.safeParse({ ...davka, ocakavaneVerzie: { rozpocet: -1 } }).success).toBe(false)
    expect(davkaSchema.safeParse({ ...davka, ocakavaneVerzie: { rozpocet: 1.5 } }).success).toBe(false)
    expect(davkaSchema.safeParse({ ...davka, zdroj: 'system' }).success).toBe(false)
    expect(davkaSchema.safeParse({ ...davka, operacie: [] }).success).toBe(false)
  })

  it('výsledok uloženia: ok, konflikt, zamknuté', () => {
    expect(vysledokUlozeniaSchema.safeParse({ ok: true, verzie: { rozpocet: 4, 'polozka:x': null } }).success).toBe(true)
    const konflikt = { ok: false, dovod: 'konflikt', entita: 'rozpocet', kto: 'Eva', kedy: '2026-11-11T21:05:00Z', aktualnyStav: { rozpocet: malyRozpocet(), verzie: { rozpocet: 5 } } }
    expect(vysledokUlozeniaSchema.safeParse(konflikt).success).toBe(true)
    expect(vysledokUlozeniaSchema.safeParse({ ok: false, dovod: 'zamknute', sprava: 'Verzia je odoslaná.' }).success).toBe(true)
    expect(vysledokUlozeniaSchema.safeParse({ ok: false, dovod: 'iny', sprava: '' }).success).toBe(false)
  })
})
