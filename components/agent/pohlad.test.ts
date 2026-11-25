import { describe, expect, it } from 'vitest'
import type { SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator'
import type { PohladPorovnania } from '@/lib/pohlady/zakazky'
import { pridanieMiestnosti, rezimSkriptov, textZhrnutiaZmien, vetaBezPrava, vetaZakazane, vetaBezSkriptov, vetaMimoZakazky, vetaSkriptovMimoZakazky, vetyMiestnosti, zmenaKonfiguratorov } from './pohlad'

const NB = ' '

describe('panel Agent – skripty podľa obrazovky a roly', () => {
  it('v zákazke spustiť, na Zákazkách Nová zákazka, v Správe odkaz pre Admina, Čitateľ nič', () => {
    expect(rezimSkriptov('skladanie', 'rozpoctar')).toBe('spustit')
    expect(rezimSkriptov('ponuka', 'admin')).toBe('spustit')
    expect(rezimSkriptov('zakazky', 'rozpoctar')).toBe('novaZakazka')
    expect(rezimSkriptov('sprava', 'admin')).toBe('odkaz')
    expect(rezimSkriptov('ucet', 'rozpoctar')).toBe('nic')
    expect(rezimSkriptov('vymery', 'citatel')).toBe('nic')
  })

  it('prázdna firma: krátka veta, čo s tým', () => {
    expect(vetaBezSkriptov('spustit', true)).toContain('Uložte túto zákazku ako skript')
    expect(vetaBezSkriptov('novaZakazka', false)).toContain('Uložte hotovú zákazku ako skript')
    expect(vetaSkriptovMimoZakazky(0)).toBe('Firma zatiaľ nemá skripty.')
    expect(vetaSkriptovMimoZakazky(3)).toBe(`Firma má 3${NB}skripty – spúšťajú sa v otvorenej zákazke alebo pri novej zákazke.`)
  })

  it('bez práva a mimo zákazky pokojnou vetou', () => {
    expect(vetaBezPrava('uprava', true)).toBeNull()
    expect(vetaBezPrava('zamknute', true)).toContain('odoslaná')
    expect(vetaBezPrava('stara', true)).toContain('staršia verzia')
    expect(vetaBezPrava('iba-citanie', false)).toContain('len na čítanie')
    expect(vetaBezPrava('uprava', false)).toContain('len na čítanie')
    expect(vetaZakazane('zamknute')).toMatch(/^Verzia je odoslaná/)
    expect(vetaZakazane('stara')).toMatch(/staršia verzia/)
    expect(vetaZakazane('iba-citanie')).toMatch(/len na čítanie/)
    for (const co of ['konfiguratory', 'miestnosti', 'ulozitSkript', 'skript'] as const) expect(vetaMimoZakazky(co)).toMatch(/zákazk/)
  })
})

describe('zapnutie konfigurátorov z príkazu', () => {
  const moduly = [
    { kod: 'podlaha', nazov: 'Podlaha', zapnuty: false },
    { kod: 'elektro', nazov: 'Elektroinštalácia', zapnuty: false },
    { kod: 'dvere', nazov: 'Dvere', zapnuty: true },
  ]

  it('mení iba to, čo treba – jedna dávka a vety', () => {
    const z = zmenaKonfiguratorov({ zapnut: ['podlaha', 'elektro', 'dvere'], vypnut: [], nenajdene: ['xyz'] }, moduly)
    expect(z.operacie).toEqual([
      { typ: 'modul.uprav', modul: 'podlaha', zmeny: { zapnuty: true } },
      { typ: 'modul.uprav', modul: 'elektro', zmeny: { zapnuty: true } },
    ])
    expect(z.vety.hlavna).toBe('Zapnuté: Podlaha a Elektroinštalácia.')
    expect(z.vety.dalsie).toEqual(['Už zapnutý: Dvere.', 'Nenašiel som: „xyz“.'])
  })

  it('vypnutie a nič na zmenu', () => {
    const z = zmenaKonfiguratorov({ zapnut: [], vypnut: ['dvere', 'podlaha', 'elektro'], nenajdene: [] }, moduly)
    expect(z.operacie).toEqual([{ typ: 'modul.uprav', modul: 'dvere', zmeny: { zapnuty: false } }])
    expect(z.vety.hlavna).toBe('Vypnuté: Dvere.')
    expect(z.vety.dalsie).toEqual(['Už vypnuté: Podlaha a Elektroinštalácia.'])
    const nic = zmenaKonfiguratorov({ zapnut: ['dvere'], vypnut: [], nenajdene: [] }, moduly)
    expect(nic.operacie).toEqual([])
    expect(nic.vety.hlavna).toBe('Už zapnutý: Dvere.')
    expect(zmenaKonfiguratorov({ zapnut: [], vypnut: [], nenajdene: [] }, moduly).vety.hlavna).toBe('Nič sa nezmenilo.')
    expect(zmenaKonfiguratorov({ zapnut: ['neznamy'], vypnut: [], nenajdene: [] }, moduly).operacie).toEqual([])
  })
})

describe('miestnosti z príkazu', () => {
  const sablony: SablonaMiestnosti[] = [{ id: 's1', kod: 'kupelna', nazov: 'Kúpeľňa', poradie: 1, dlzka: null, sirka: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'], vNovejZakazke: true }]

  it('kód a názov bez duplicity, dvere, okná a značky zo šablóny s rovnakým názvom, inak 1 dvere', () => {
    const ops = pridanieMiestnosti(
      [
        { nazov: 'Obývačka', dlzka: '4', sirka: '5', vyska: null },
        { nazov: 'kúpeľňa', dlzka: '2', sirka: '2.5', vyska: '2.6' },
        { nazov: 'Obývačka', dlzka: '3', sirka: '3', vyska: null },
      ],
      [{ kod: 'm1', nazov: 'Obývačka' }],
      sablony,
    )
    expect(ops.map((o) => (o.typ === 'miestnost.pridaj' ? [o.miestnost.kod, o.miestnost.nazov, o.miestnost.dvere, o.miestnost.okna, o.miestnost.znacky] : null))).toEqual([
      ['m2', 'Obývačka 2', 1, 0, []],
      ['m3', 'kúpeľňa', 1, 0, ['mokra', 'kupelna']],
      ['m4', 'Obývačka 3', 1, 0, []],
    ])
    const v = vetyMiestnosti(ops)
    expect(v.hlavna).toBe(`Pridané miestnosti: Obývačka 2 (4${NB}×${NB}5${NB}m), kúpeľňa (2${NB}×${NB}2,5${NB}m, výška 2,6${NB}m) a Obývačka 3 (3${NB}×${NB}3${NB}m).`)
    expect(vetyMiestnosti(ops.slice(0, 1)).hlavna).toMatch(/^Pridaná miestnosť: /)
    expect(vetyMiestnosti([{ typ: 'miestnost.pridaj', miestnost: { kod: 'm9', nazov: 'X', dlzka: null, sirka: null, vyska: null, dvere: 1, okna: 0, znacky: [] } }, { typ: 'vymera.pridaj' } as never]).hlavna).toBe(
      `Pridaná miestnosť: X (0${NB}×${NB}0${NB}m).`,
    )
  })
})

describe('zhrnutie zmien bez AI', () => {
  const p: PohladPorovnania = {
    bezZmien: false,
    sucty: [
      { popis: 'Spolu bez DPH', stara: '100', nova: '150', rozdiel: '+50,00 €', zmenene: true },
      { popis: 'DPH', stara: '23', nova: '34.5', rozdiel: '+11,50 €', zmenene: true },
      { popis: 'Spolu s DPH', stara: '123', nova: '184.5', rozdiel: '+61,50 €', zmenene: true },
      { popis: 'Zisk', stara: '10', nova: '20', rozdiel: '+10,00 €', zmenene: true },
    ],
    moduly: [{ kod: 'dvere', cislo: 4, nazov: 'Dvere', stara: '0', nova: '50', rozdiel: '+50,00 €', polozky: '+1', zmeny: [] }],
    pridane: Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, predmet: `Položka ${i + 1}`, modul: 'Dvere', predaj: '1,00 €' })),
    odobrate: [{ id: 'o', predmet: 'Stará', modul: 'Dvere', predaj: '1,00 €' }],
    zmenene: [],
    prepocitane: 0,
    vymery: [{ nazov: 'Plocha podlahy', zmeny: [] }],
    sekcie: [],
    zakazka: [],
  }

  it('súčty bez zisku a DPH, konfigurátory, položky a výmery', () => {
    const t = textZhrnutiaZmien(p, { stara: 'verzia 1', nova: 'Verzia 2' })
    expect(t.split('\n')).toEqual([
      'Zmeny oproti verzii verzia 1:',
      '- Spolu bez DPH: +50,00 €',
      '- Spolu s DPH: +61,50 €',
      '- Dvere: +50,00 € (položky +1)',
      '- Pridané: Položka 1, Položka 2, Položka 3, Položka 4, Položka 5, Položka 6, Položka 7 a Položka 8 a ďalšie (1)',
      '- Odobraté: Stará',
      '- Zmenené výmery: Plocha podlahy',
    ])
    expect(textZhrnutiaZmien({ ...p, bezZmien: true }, { stara: 'verzia 1', nova: 'Verzia 2' })).toBe('Verzia 2 sa od verzie verzia 1 nelíši.')
    expect(textZhrnutiaZmien({ ...p, moduly: [{ ...p.moduly[0]!, polozky: '' }], pridane: [], odobrate: [], vymery: [], sucty: [] }, { stara: 'v1', nova: 'v2' })).toBe('Zmeny oproti verzii v1:\n- Dvere: +50,00 €')
  })
})
