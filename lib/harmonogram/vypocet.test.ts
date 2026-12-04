import { describe, expect, it } from 'vitest'
import {
  harmonogramZakazkySchema,
  isoTyzden,
  navrhniHarmonogramZRozpoctu,
  nazovSviatkuSk,
  PREDVOLENA_SABLONA_HARMONOGRAMU,
  pridajPracovneDni,
  sablonaHarmonogramuSchema,
  vypocitajHarmonogram,
  vzorovyHarmonogramInterier,
  zostavMesiaceKalendara,
} from './index'

describe('Harmonogram prác – presná zhoda s predlohou (Február–Marec 2027)', () => {
  it('reprodukuje všetky dátumy, súbehy aj víkendy zo snímky detskej izby (22. 2. → 12. 3. 2027)', () => {
    const h = vzorovyHarmonogramInterier('2027-02-22')
    const v = vypocitajHarmonogram(h)

    expect(v.cyklusIds).toEqual([])
    expect(v.zaciatok).toBe('2027-02-22')
    expect(v.koniec).toBe('2027-03-12')
    expect(v.celkovoPracovnychDni).toBe(15)

    const rozsah = Object.fromEntries(v.etapy.map((e) => [e.id, [e.datumOd, e.datumDo]]))
    expect(rozsah).toEqual({
      prevzatie: ['2027-02-22', '2027-02-22'],
      'elektro-rozvody': ['2027-02-22', '2027-02-23'],
      'stavba-povrchy': ['2027-02-23', '2027-02-25'],
      'podlaha-pokladka': ['2027-02-24', '2027-02-24'],
      'stavba-malovanie': ['2027-02-25', '2027-02-26'],
      'elektro-kompletaz-stavba': ['2027-02-26', '2027-02-26'],
      tapetovanie: ['2027-03-01', '2027-03-02'],
      'nabytok-montaz': ['2027-03-03', '2027-03-09'],
      'elektro-kompletaz-nabytok': ['2027-03-10', '2027-03-11'],
      'podlaha-listovanie': ['2027-03-10', '2027-03-11'],
      odovzdanie: ['2027-03-12', '2027-03-12'],
    })

    // Najneskorší týždeň zamerania: 11 týždňov pred 3. 3. 2027 = 16. 12. 2026 = 51. týždeň (resp. 12 týždňov = 50. týždeň)
    expect(v.zameranie).not.toBeNull()
    expect(v.zameranie?.rok).toBe(2026)

    // Posun začiatku o 1 týždeň posunie automaticky celý harmonogram
    const posunuty = vypocitajHarmonogram({ ...h, datumZaciatku: '2027-03-01' })
    expect(posunuty.zaciatok).toBe('2027-03-01')
    expect(posunuty.koniec).toBe('2027-03-19')
  })

  it('zostaví 2 kalendárne mesiace (FEBRUÁR + MAREC) s paralelnými pruhmi bez prekrývania a prázdnymi víkendami', () => {
    const v = vypocitajHarmonogram(vzorovyHarmonogramInterier('2027-02-22'))
    const mesiace = zostavMesiaceKalendara(v)
    expect(mesiace.map((m) => `${m.rok} ${m.nazovMesiaca}`)).toEqual(['2027 FEBRUÁR', '2027 MAREC'])

    // 22. 2. 2027: PREVZATIE STAVBY + ELEKTRIKÁRI montáž rozvodov súbežne v tom istom dni
    const den22 = mesiace[0]!.tyzdne.flatMap((t) => t.dni).find((d) => d.datum === '2027-02-22')
    expect(den22?.pruhy.filter(Boolean).map((p) => p?.etapaId)).toEqual(['prevzatie', 'elektro-rozvody'])

    // 10. 3. 2027: ELEKTRIKÁRI kompletáž_nábytok + STAVBÁRI lištovanie podlahy súbežne
    const den10 = mesiace[1]!.tyzdne.flatMap((t) => t.dni).find((d) => d.datum === '2027-03-10')
    expect(den10?.pruhy.filter(Boolean).map((p) => p?.etapaId)).toEqual(['elektro-kompletaz-nabytok', 'podlaha-listovanie'])

    // Víkend 6. 3. a 7. 3. 2027 počas 5-dňovej montáže nábytku nemá žiadny pruh
    const sobota = mesiace[1]!.tyzdne.flatMap((t) => t.dni).find((d) => d.datum === '2027-03-06')
    expect(sobota?.jeVikend).toBe(true)
    expect(sobota?.pruhy.filter(Boolean)).toEqual([])
  })
})

describe('Slovenské sviatky, ISO týždeň, cykly a kritická cesta', () => {
  it('pozná pohyblivú Veľkú noc aj pevné sviatky a preskakuje ich', () => {
    // Veľká noc 2027: Veľký piatok 26. 3. 2027, Veľkonočný pondelok 29. 3. 2027
    expect(nazovSviatkuSk('2027-03-26')).toBe('Veľký piatok')
    expect(nazovSviatkuSk('2027-03-29')).toBe('Veľkonočný pondelok')
    expect(nazovSviatkuSk('2027-01-01')).toBe('Deň vzniku SR')
    // Štvrtok 25. 3. + 1 prac. deň so sviatkami = Utorok 30. 3. 2027
    expect(pridajPracovneDni('2027-03-25', 1, true)).toBe('2027-03-30')
    // Bez preskakovania sviatkov = Piatok 26. 3. 2027
    expect(pridajPracovneDni('2027-03-25', 1, false)).toBe('2027-03-26')
    expect(isoTyzden('2026-12-10')).toEqual({ rok: 2026, tyzden: 50 })
  })

  it('odhalí cyklus v nadväznostiach bez zacyklenia', () => {
    const v = vypocitajHarmonogram({
      datumZaciatku: '2027-02-22',
      preskakovatSviatky: true,
      poznamka: '',
      tyzdenZameraniaAuto: false,
      etapy: [
        { id: 'a', profesiaKod: 'stavbari', nazov: 'A', trvanieDni: 2, nadvaznosti: [{ predchodcaId: 'b', typ: 'FS', posunDni: 0 }], pevnyStart: null, vyrobnaLehotaTyzdn: 0 },
        { id: 'b', profesiaKod: 'elektrikari', nazov: 'B', trvanieDni: 2, nadvaznosti: [{ predchodcaId: 'a', typ: 'FS', posunDni: 0 }], pevnyStart: null, vyrobnaLehotaTyzdn: 0 },
      ],
    })
    expect(v.cyklusIds).toEqual(['a', 'b'])
    expect(v.etapy.every((e) => e.vCykle)).toBe(true)
  })

  it('označí kritickú cestu a generuje harmonogram z rozpočtu s tranzitívnym prepojením vynechaných etáp', () => {
    // Zákazka má len Stavbu (bez búrania a bez tapiet), Elektro a Vstavaný nábytok
    const navrh = navrhniHarmonogramZRozpoctu(
      {
        moduly: [
          { kod: 'stavba-praca', zapnuty: true, polozky: [{ predmet: 'Stierkovanie stien' }, { predmet: 'Maľovanie biele' }] },
          { kod: 'elektroinstalacia', zapnuty: true, polozky: [{ predmet: 'Rozvody CYKY' }] },
          { kod: 'vstavany-nabytok', zapnuty: true, polozky: [{ predmet: 'Šatníková skriňa' }] },
          { kod: 'podlaha', zapnuty: false, polozky: [] },
        ],
      },
      PREDVOLENA_SABLONA_HARMONOGRAMU,
      '2027-02-22',
    )

    const ids = navrh.etapy.map((e) => e.id)
    expect(ids).toContain('prevzatie')
    expect(ids).toContain('elektro-rozvody')
    expect(ids).toContain('stavba-povrchy')
    expect(ids).toContain('stavba-malovanie')
    expect(ids).toContain('nabytok-montaz')
    expect(ids).toContain('odovzdanie')
    // Nebolo búranie ani tapety ani podlaha
    expect(ids).not.toContain('buranie')
    expect(ids).not.toContain('tapetovanie')
    expect(ids).not.toContain('podlaha-pokladka')

    // Každá nadväznosť ukazuje iba na existujúcu etapu (tranzitívne prepojené)
    const mnozina = new Set(ids)
    for (const e of navrh.etapy) {
      for (const n of e.nadvaznosti) {
        expect(mnozina.has(n.predchodcaId), `${e.id} -> ${n.predchodcaId}`).toBe(true)
      }
    }

    const vypocet = vypocitajHarmonogram(navrh)
    expect(vypocet.cyklusIds).toEqual([])
    expect(vypocet.etapy.some((e) => e.jeKriticka)).toBe(true)
    expect(vypocet.zameranie?.lehotaTyzdn).toBe(10)
    expect(navrh.poznamka).toContain('kalendárnom týždni')

    // Validácia Zod schém na predvolených dátach
    expect(harmonogramZakazkySchema.safeParse(navrh).success).toBe(true)
    expect(sablonaHarmonogramuSchema.safeParse(PREDVOLENA_SABLONA_HARMONOGRAMU).success).toBe(true)
  })
})
