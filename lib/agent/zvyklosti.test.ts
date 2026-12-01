import { describe, expect, it } from 'vitest'

import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import type { KrokSkriptu } from './kroky'
import {
  hashTextu,
  katalogyDlazdicDefinicie,
  odvodenePravidlo,
  pokryteKodom,
  PRAHY,
  rozborZvyklosti,
  textDokazu,
  vetaMalaPonuk,
  type KontextRozboru,
  type ModulPonuky,
  type PolozkaPonuky,
  type PonukaNaRozbor,
} from './zvyklosti'

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TERMIN = { rezim: 'dohoda' as const, od: null, do: null, text: '' }

const bez = <T,>(x: T): T => JSON.parse(JSON.stringify(x).replace(/ /g, ' ')) as T

function pol(n: number, zmena: Partial<PolozkaPonuky> = {}): PolozkaPonuky {
  return { katalogPolozkaId: ID(n), predmet: `P${n}`, mnozstvo: '2', vazba: null, vazbaPrerusena: false, generovana: false, ...zmena }
}

function modul(kod: string, polozky: PolozkaPonuky[], zmena: Partial<ModulPonuky> = {}): ModulPonuky {
  return { kod, zapnuty: true, prirazka: '0.2', poznamky: [], termin: TERMIN, platby: [], polozky, ...zmena }
}

function ponuka(i: number, moduly: ModulPonuky[]): PonukaNaRozbor {
  return { zakazkaId: ID(100 + i), cislo: `2026-00${i}`, nazov: `Zákazka ${i}`, moduly }
}

const CENNIK: KontextRozboru['cennik'] = new Map([
  [ID(1), { nazov: 'Obklad stien', modulKod: 'b' }],
  [ID(2), { nazov: 'Silikónovanie', modulKod: 'b' }],
  [ID(3), { nazov: 'Batéria', modulKod: 'b' }],
  [ID(4), { nazov: 'Umývadlo', modulKod: 'b' }],
  [ID(5), { nazov: 'Sifón', modulKod: 'b' }],
  [ID(6), { nazov: 'Lišta', modulKod: 'b' }],
  [ID(7), { nazov: 'Iný konfigurátor', modulKod: 'x' }],
])

function kontext(zmena: Partial<KontextRozboru> = {}): KontextRozboru {
  return {
    predvolene: { b: { prirazka: '0.2', poznamky: [], termin: TERMIN, platby: [] } },
    nazvyKonfiguratorov: { b: 'Batérie a sanita' },
    cennik: CENNIK,
    prikazy: [],
    ...zmena,
  }
}

describe('rozbor zvyklostí', () => {
  it('málo ponúk → nič (iba veta)', () => {
    const p = [ponuka(1, [modul('b', [pol(1), pol(2)])]), ponuka(2, [modul('b', [pol(1), pol(2)])])]
    expect(rozborZvyklosti(p, kontext())).toEqual([])
    expect(vetaMalaPonuk(2)).toBe('Agent sa učí z odoslaných ponúk. Zatiaľ sú 2 – návrhy pribudnú od 3.')
    expect(vetaMalaPonuk(1)).toBe('Agent sa učí z odoslaných ponúk. Zatiaľ je 1 – návrhy pribudnú od 3.')
    expect(vetaMalaPonuk(0)).toBe('Agent sa učí z odoslaných ponúk. Zatiaľ nie je žiadna – návrhy pribudnú od 3.')
    expect(vetaMalaPonuk(PRAHY.ponuk)).toBeNull()
  })

  it('skript zo zvyklosti a zvyčajne aj s dôkazom', () => {
    // 1, 3 a 6 vo všetkých 6 (skript); 2 pri 1 v 5 zo 6 – ale 1 je všade → 5/6 < 80 %? 0.83 ≥ 0.8 → zvyčajne aj;
    // 4 → 5 vždy spolu v 3 ponukách (4 a 5 nie sú v skripte: 3/6 = 50 %)
    const p = [1, 2, 3, 4, 5, 6].map((i) =>
      ponuka(i, [
        modul('b', [
          pol(1, { vazba: 'steny' }),
          pol(3, { mnozstvo: '1' }),
          pol(6, { mnozstvo: String(i) }),
          ...(i <= 5 ? [pol(2)] : []),
          ...(i <= 3 ? [pol(4), pol(5)] : []),
          pol(7),
          pol(8),
          { ...pol(9), generovana: true },
        ]),
      ]),
    )
    const n = bez(rozborZvyklosti(p, kontext()))
    const skript = n.find((x) => x.druh === 'skript')!
    // konfigurátor skloňovaný (k23 b-C9)
    expect(skript.veta).toBe('4 položky v konfigurátore Batérie a sanita dávate do ponuky spolu – skript ich pridá jedným klikom.')
    expect(skript.dokaz.pocet).toBe(5)
    expect(skript.dokaz.z).toBe(6)
    expect(textDokazu(skript.dokaz)).toBe('v 5 zo 6 ponúk')
    const kroky = (skript.obsah as { kroky: KrokSkriptu[] }).kroky
    expect(kroky[0]).toEqual({ druh: 'konfiguratory', kody: ['b'] })
    expect(kroky[1]).toEqual({
      druh: 'polozky',
      modul: 'b',
      polozky: [
        { katalogPolozkaId: ID(1), nazov: 'Obklad stien', pravidlo: { druh: 'vymera', kod: 'steny', koeficient: '1' } },
        { katalogPolozkaId: ID(3), nazov: 'Batéria', pravidlo: { druh: 'pevne', mnozstvo: '1' } },
        { katalogPolozkaId: ID(6), nazov: 'Lišta', pravidlo: { druh: 'cennik' } },
        { katalogPolozkaId: ID(2), nazov: 'Silikónovanie', pravidlo: { druh: 'pevne', mnozstvo: '2' } },
      ],
    })
    const zvycajne = n.filter((x) => x.druh === 'zvycajne')
    expect(zvycajne.map((x) => x.veta).sort()).toEqual(['K „Sifón“ zvyčajne pridávate „Umývadlo“ (Batérie a sanita).', 'K „Umývadlo“ zvyčajne pridávate „Sifón“ (Batérie a sanita).'])
    expect(zvycajne[0]!.dokaz).toMatchObject({ pocet: 3, z: 3 })
    expect(zvycajne[0]!.obsah).toMatchObject({ druh: 'zvycajne', pravidlo: { druh: 'pevne', mnozstvo: '2' } })
    // stabilný odtlačok
    expect(rozborZvyklosti(p, kontext()).map((x) => x.odtlacok)).toEqual(n.map((x) => x.odtlacok))
  })

  it('dôkaz skriptu: počet aj zoznam sú ponuky, v ktorých sú všetky položky spolu (B2 kola k11)', () => {
    // 1 vo všetkých 6, 3 v 1 – 4: „v 4 zo 6“ a pod ním presne tie 4 ponuky (nie 6 ponúk s aspoň jednou položkou)
    const p = [1, 2, 3, 4, 5, 6].map((i) => ponuka(i, [modul('b', [pol(1), ...(i <= 4 ? [pol(3)] : [])])]))
    const skript = rozborZvyklosti(p, kontext()).find((x) => x.druh === 'skript')!
    expect(textDokazu(skript.dokaz)).toBe('v 4 zo 6 ponúk')
    expect(skript.dokaz.zakazky.map((z) => z.nazov)).toEqual(['Zákazka 1', 'Zákazka 2', 'Zákazka 3', 'Zákazka 4'])
    expect(skript.dokaz.zakazky).toHaveLength(skript.dokaz.pocet)
    // každá položka je v 4 zo 6 ponúk, ale spolu iba v 2 (menej ako 3) – „dávate do ponuky spolu“ by nebola pravda
    const krizom = [1, 2, 3, 4, 5, 6].map((i) => ponuka(i, [modul('b', [...(i <= 4 ? [pol(1)] : []), ...(i >= 3 ? [pol(3)] : [])])]))
    expect(rozborZvyklosti(krizom, kontext()).filter((x) => x.druh === 'skript')).toEqual([])
    // ostatné druhy: zoznam = ponuky dôkazu (zvyčajne aj: s A aj B; prirážka a texty: s tou hodnotou)
    for (const n of rozborZvyklosti(p, kontext())) expect(n.dokaz.zakazky, n.druh).toHaveLength(n.dokaz.pocet)
  })

  it('prirážka a texty iné než predvolené (aspoň 3 a 60 %)', () => {
    const p = [1, 2, 3, 4].map((i) =>
      ponuka(i, [modul('b', [pol(1)], { prirazka: i <= 3 ? '0.25' : '0.2', poznamky: i <= 3 ? ['Montáž do 3 týždňov.'] : [], platby: [{ podiel: '1', udalost: 'po dokončení' }] })]),
    )
    const n = bez(rozborZvyklosti(p, kontext()))
    expect(n.map((x) => x.druh)).toEqual(['prirazka', 'texty', 'texty'])
    expect(n[0]!.veta).toBe('Prirážka Batérie a sanita býva 25 %, predvolená je 20 %.')
    expect(n[0]!.obsah).toEqual({ druh: 'prirazka', modul: 'b', prirazka: '0.25', predvolena: '0.2' })
    expect(n[1]!.obsah).toMatchObject({ pole: 'poznamky', hodnota: ['Montáž do 3 týždňov.'] })
    expect(n[2]!.obsah).toMatchObject({ pole: 'platby' })
    expect(n[2]!.dokaz).toMatchObject({ pocet: 4, z: 4 })
    // zoznam pod dôkazom = ponuky s tou istou hodnotou (prirážka 25 % v 3 zo 4 → 3 ponuky)
    expect(n.map((x) => [x.dokaz.pocet, x.dokaz.zakazky.length])).toEqual([
      [3, 3],
      [3, 3],
      [4, 4],
    ])
  })

  it('opakovaný príkaz prijatý s AI aspoň 2×', () => {
    const kroky: KrokSkriptu[] = [{ druh: 'konfiguratory', kody: ['b'] }]
    const prikazy = [
      { kluc: 'pridaj sanitu', text: 'pridaj sanitu', kroky, zakazka: { id: ID(1), cislo: '2026-001', nazov: 'A' } },
      { kluc: 'pridaj sanitu', text: 'Pridaj sanitu', kroky, zakazka: { id: ID(1), cislo: '2026-001', nazov: 'A' } },
      { kluc: 'iny', text: 'iný', kroky, zakazka: null },
    ]
    const n = rozborZvyklosti([], kontext({ prikazy }))
    expect(n).toHaveLength(1)
    expect(n[0]).toMatchObject({ druh: 'prikaz', veta: 'Príkaz „Pridaj sanitu“ ste s AI prijali 2-krát – ako skript pobeží bez AI.', dokaz: { pocet: 2, z: 2 } })
    expect(n[0]!.dokaz.zakazky).toHaveLength(1)
  })

  it('odvodené pravidlo množstva', () => {
    expect(odvodenePravidlo([pol(1, { vazba: 'a' }), pol(1, { vazba: 'a' }), pol(1)])).toEqual({ druh: 'vymera', kod: 'a', koeficient: '1' })
    expect(odvodenePravidlo([pol(1, { mnozstvo: '3' }), pol(1, { mnozstvo: '3.000' })])).toEqual({ druh: 'pevne', mnozstvo: '3' })
    expect(odvodenePravidlo([pol(1, { mnozstvo: null })])).toEqual({ druh: 'cennik' })
    expect(odvodenePravidlo([pol(1, { vazba: 'a', vazbaPrerusena: true, mnozstvo: '4' })])).toEqual({ druh: 'pevne', mnozstvo: '4' })
  })

  it('pravidlá v kóde sa nezdvojujú; hash je stabilný', () => {
    expect(pokryteKodom('stavba-praca', 'Obklad stien', 'Špárovanie obkladu')).toBe(true)
    expect(pokryteKodom('stavba-praca', 'Obklad stien', 'Lepidlo')).toBe(false)
    expect(hashTextu('abc')).toBe(hashTextu('abc'))
    expect(hashTextu('abc')).not.toBe(hashTextu('abd'))
    expect(textDokazu({ pocet: 1, z: 1 })).toBe('v 1 z 1 ponuky')
    // zvyčajne aj: dôkaz iba z ponúk s položkou A (k23 b-C9)
    expect(textDokazu({ pocet: 3, z: 3 }, 'Zrkadlo')).toBe('v 3 z 3 ponúk s položkou „Zrkadlo“')
  })
})

describe('kolo k24 b-A5 – Zvyklosti a dlaždice', () => {
  // 1, 3 a 6 vo všetkých 6 ponukách, 2 v 5 zo 6, 4 a 5 v 3 – ako test skriptu vyššie
  const p = [1, 2, 3, 4, 5, 6].map((i) => ponuka(i, [modul('b', [pol(1), pol(3), pol(6), ...(i <= 5 ? [pol(2)] : []), ...(i <= 3 ? [pol(4), pol(5)] : [])])]))
  const skript = (k: KontextRozboru) => rozborZvyklosti(p, k).find((x) => x.druh === 'skript')
  const polozkySkriptu = (n: ReturnType<typeof skript>) => ((n?.obsah as { kroky: KrokSkriptu[] }).kroky[1] as Extract<KrokSkriptu, { druh: 'polozky' }>).polozky.map((x) => x.katalogPolozkaId)

  it('návrh skriptu nezahŕňa položky, ktoré dávajú dlaždice; veta a dôkaz sú zo zvyšku', () => {
    const n = skript(kontext({ katalogyDlazdic: { b: [ID(1), ID(6)] } }))!
    expect(polozkySkriptu(n)).toEqual([ID(3), ID(2)])
    expect(bez(n.veta)).toBe('2 položky v konfigurátore Batérie a sanita dávate do ponuky spolu – skript ich pridá jedným klikom.')
    expect(n.dokaz).toMatchObject({ pocet: 5, z: 6 })
    expect(n.dokaz.zakazky).toHaveLength(5)
    // iný odtlačok ako návrh so všetkými položkami (starý čakajúci návrh prepočet zneplatní)
    expect(n.odtlacok).not.toBe(skript(kontext())!.odtlacok)
    // položky dlaždíc iného konfigurátora sa nerátajú
    expect(polozkySkriptu(skript(kontext({ katalogyDlazdic: { x: [ID(1), ID(3)] } })))).toEqual([ID(1), ID(3), ID(6), ID(2)])
  })

  it('návrh, ktorému ostane menej ako prah položiek, sa neukáže; „zvyčajne aj“ sa nemení', () => {
    const bezDlazdic = rozborZvyklosti(p, kontext())
    const sDlazdicami = rozborZvyklosti(p, kontext({ katalogyDlazdic: { b: [ID(1), ID(2), ID(6)] } }))
    expect(sDlazdicami.filter((x) => x.druh === 'skript')).toEqual([])
    expect(PRAHY.polozkySkriptu).toBe(2)
    expect(sDlazdicami.filter((x) => x.druh === 'zvycajne')).toEqual(bezDlazdic.filter((x) => x.druh === 'zvycajne'))
  })

  it('položky dlaždíc definície = to, čo skript zo zvyklosti v novej zákazke preskočí (bez skrytej a materiálu z prác)', () => {
    const kat = (katalog: string) => ({ druh: 'katalog', katalog })
    const dl = (id: string, cena: object, zmena: object = {}) => ({ id, nazov: id, cena, parametre: [], sucasti: [], mnozstvo: { druh: 'kusy' }, ...zmena })
    const def = {
      kroky: [
        {
          dlazdice: [
            dl('montaz', kat(ID(1)), { sucasti: [{ cena: kat(ID(2)) }] }),
            dl('skryta', kat(ID(3)), { skryta: true }),
            dl('material', kat(ID(4)), { mnozstvo: { druh: 'zPrace' } }),
          ],
          detaily: { dlazdice: [dl('silikon', kat(ID(5)))] },
        },
      ],
    } as unknown as DefiniciaKonfiguratora
    expect(katalogyDlazdicDefinicie(def).sort()).toEqual([ID(1), ID(2), ID(5)])
  })
})

