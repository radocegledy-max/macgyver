/** Veta po premenovaní sekcie – kde sa premenovala (kolo k23 b-A2). */
import { describe, expect, it } from 'vitest'
import { vetaPremenovaniaSekcie as veta } from './sekcie'

const vetaPremenovaniaSekcie = (...x: Parameters<typeof veta>) => veta(...x).replace(/[\u00a0\u202f]/g, ' ')

describe('b-A2 – veta po premenovaní sekcie', () => {
  it('cenník aj kroky konfigurátora; iba jedno z nich; nič', () => {
    expect(vetaPremenovaniaSekcie('Upratovanie a doprava', 3, 'Stavba – práca', ['Na záver'])).toBe(
      'Sekcia je uložená ako „Upratovanie a doprava“. V cenníku sa premenovala pri 3 položkách a v Stavbe – práca v kroku Na záver.',
    )
    expect(vetaPremenovaniaSekcie('Materiál', 1, 'Podlaha', ['Podlaha', 'Doplnky', 'Na záver'])).toBe(
      'Sekcia je uložená ako „Materiál“. V cenníku sa premenovala pri 1 položke a v konfigurátore Podlaha v krokoch Podlaha, Doplnky a Na záver.',
    )
    expect(vetaPremenovaniaSekcie('X', 2, 'Okná', [])).toBe('Sekcia je uložená ako „X“. V cenníku sa premenovala aj pri 2 položkách.')
    expect(vetaPremenovaniaSekcie('X', 0, 'Okná', ['Montáž'])).toBe('Sekcia je uložená ako „X“. V konfigurátore Okná sa premenovala v kroku Montáž.')
    expect(vetaPremenovaniaSekcie('X', 0, 'Okná', [])).toBe('Sekcia je uložená ako „X“.')
  })
})
