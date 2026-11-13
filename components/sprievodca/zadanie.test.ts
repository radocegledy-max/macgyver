import { describe, expect, it } from 'vitest'

import { PRAZDNY_FORMULAR } from '@/lib/sprievodca/formular'

import { jeDalsiePole, maDalsieUdaje, POVINNE_POLIA, suhrnZadania } from './zadanie'

const NB = ' '

describe('zadanie sprievodcu – povinné polia hneď, ostatné pod „Ďalšie údaje“', () => {
  it('povinné sú typ, rozsah, plocha a štandard; PDF a ostatné polia sú „ďalšie“', () => {
    expect([...POVINNE_POLIA]).toEqual(['typ', 'rozsah', 'plocha', 'standard'])
    for (const p of ['typ', 'rozsah', 'plocha', 'standard'] as const) expect(jeDalsiePole(p)).toBe(false)
    for (const p of ['vyska', 'izby', 'kupelne', 'wc', 'rozpocet', 'termin', 'poznamka', 'pdf'] as const) expect(jeDalsiePole(p)).toBe(true)
  })

  it('„Ďalšie údaje“ majú hodnotu, keď je vyplnené nepovinné pole alebo vybrané PDF (povinné sa nerátajú)', () => {
    expect(maDalsieUdaje(PRAZDNY_FORMULAR, null)).toBe(false)
    expect(maDalsieUdaje({ ...PRAZDNY_FORMULAR, typ: 'Byt', plocha: '68' }, null)).toBe(false)
    expect(maDalsieUdaje({ ...PRAZDNY_FORMULAR, izby: '3' }, null)).toBe(true)
    expect(maDalsieUdaje({ ...PRAZDNY_FORMULAR, poznamka: '  ' }, null)).toBe(false)
    expect(maDalsieUdaje(PRAZDNY_FORMULAR, 'vykres.pdf')).toBe(true)
  })
})

describe('súhrn zadania nad plánom', () => {
  it('návrhy z tlačidiel vo vete malým písmenom, prvé slovo veľkým, plocha po slovensky s pevnou medzerou', () => {
    expect(suhrnZadania({ typ: 'Byt', plocha: '68', rozsah: 'Kompletná rekonštrukcia', standard: 'Stredný' })).toBe(
      `Byt · 68${NB}m² · kompletná rekonštrukcia · stredný štandard`,
    )
    expect(suhrnZadania({ typ: 'byt', plocha: '68.5 m²', rozsah: 'kompletná rekonštrukcia', standard: 'stredný' })).toBe(
      `Byt · 68,5${NB}m² · kompletná rekonštrukcia · stredný štandard`,
    )
  })

  it('vlastný text ostáva, ako ho používateľ napísal; „štandard“ sa nezdvojí; PDF výkres na konci', () => {
    expect(suhrnZadania({ typ: 'Chata', plocha: '45', rozsah: 'Nová strecha a RD izolácia', standard: 'vyšší štandard' }, 'vykres.pdf')).toBe(
      `Chata · 45${NB}m² · Nová strecha a RD izolácia · vyšší štandard · PDF výkres`,
    )
    // prázdne časti sa vynechajú, neplatná plocha ostane ako text
    expect(suhrnZadania({ typ: '', plocha: 'veľa', rozsah: '', standard: '' })).toBe('Veľa')
  })
})
