/**
 * Kolo k23, balík B4 – editor definície: parameter bez účinku (b-B3), premenovanie sekcie v definícii (b-A2), nový
 * rýchly štart bez predvoleného názvu a ikony a „predvolená (Biela)“ (b-C4), tlačidlo návrhu s „{volby}“ a značky
 * menom (b-C5), „vybraná dlaždica …“ (b-C9).
 */
import { describe, expect, it } from 'vitest'
import { nazovZnacky } from '@/components/sprava/ciselniky/znacky'
import type { Dlazdica, Parameter } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia05 } from '@/lib/testy/podlaha'
import { CHYBA_IKONY_STARTU, CHYBA_NAZVU_STARTU, chybyDefinicie, textChyby } from './chyby'
import { textPodmienkyStavu, textPredvolenej, ukazkaTlacidlaNavrhu, ZASTUPNY_VOLBY } from './texty'
import { parametreBezUcinku, vetaParametraBezUcinku } from './ucinok'
import { miestoDlazdice, novyRychlyStart, premenujSekciu, pridajRychlyStart } from './upravy'
import { menaPreZnacky } from './znacky'

const stierkovanie = () => miestoDlazdice(definicia01(), 'stierkovanie')!.dlazdica

/** Stierkovanie s „Počíta sa: Vždy“ pri veličine Strop. */
function strop(dl: Dlazdica): Dlazdica {
  if (dl.mnozstvo.druh !== 'miestnosti') throw new Error('čakal som miestnosti')
  return { ...dl, mnozstvo: { ...dl.mnozstvo, cleny: dl.mnozstvo.cleny.map((c) => (c.velicina === 'strop' ? { ...c, podmienka: null } : c)) } }
}

describe('b-B3 – parameter bez účinku', () => {
  it('„Počíta sa: Vždy“ pri Strope: Stropy mení iba názov – veta povie kde', () => {
    const p = stierkovanie()
    const bez = parametreBezUcinku(p, strop(p))
    expect(bez).toEqual([{ id: 'stropy', nazov: 'Stropy', vNazve: ['„stien a stropov“', '„stien“'] }])
    expect(vetaParametraBezUcinku(bez[0]!)).toBe('Parameter Stropy už nemení množstvo ani cenu – mení iba názov („stien a stropov“, „stien“ v záložke Názov riadku).')
  })

  it('bez zmeny účinku, nová dlaždica a parameter, ktorý nikdy nič nerátal, nič nehlásia', () => {
    const p = stierkovanie()
    expect(parametreBezUcinku(p, p)).toEqual([])
    expect(parametreBezUcinku(null, strop(p))).toEqual([])
    // informačný parameter (Maľba – Rozsah) nemení cenu ani predtým, ani potom
    const malba = miestoDlazdice(definicia01(), 'malba')!.dlazdica
    expect(parametreBezUcinku(malba, { ...malba, nazovRiadku: ['Maľba'] })).toEqual([])
  })

  it('parameter, ktorý už nie je ani v názve: „v zákazke nič nerobí“; voľba v názve = „názov voľby“', () => {
    const p = stierkovanie()
    const bez = parametreBezUcinku(p, { ...strop(p), nazovRiadku: ['Stierkovanie'] })
    expect(bez.map(vetaParametraBezUcinku)).toEqual(['Parameter Stropy už nemení množstvo, cenu ani názov – v zákazke nič nerobí.'])
    const sVolbou = parametreBezUcinku(p, { ...strop(p), nazovRiadku: ['Stierkovanie ', { parameter: 'stropy', tvar: 'nazov', predpona: '', vynechatNeutralnu: false }] })
    expect(sVolbou[0]!.vNazve).toEqual(['názov voľby'])
  })

  it('cenový parameter s položkou cenníka mení cenu sám – nehlási sa ani bez odkazov', () => {
    const malba = miestoDlazdice(definicia01(), 'malba')!.dlazdica
    expect(parametreBezUcinku(malba, { ...malba, sucasti: [], nazovRiadku: ['Maľba'] }).map((x) => x.id)).not.toContain('farba')
  })
})

describe('b-A2 – premenovanie sekcie v definícii', () => {
  it('krok Na záver (aj bez ohľadu na veľkosť písmen a medzery) dostane nový názov; iné sekcie ostanú', () => {
    const def = definicia01()
    const { definicia, kroky } = premenujSekciu(def, ' ostatné PRÁCE ', 'Upratovanie a doprava')
    expect(kroky).toEqual(['Na záver'])
    expect(definicia.kroky.find((k) => k.nazov === 'Na záver')!.sekcia).toBe('Upratovanie a doprava')
    const ine = def.kroky.filter((k) => k.nazov !== 'Na záver')
    expect(definicia.kroky.filter((k) => k.nazov !== 'Na záver')).toEqual(ine)
  })

  it('dlaždica a súčasť s vlastnou sekciou sa premenujú tiež; definícia bez tej sekcie ostane tá istá', () => {
    const def = definicia01()
    const krok = def.kroky[0]!
    const dl = krok.dlazdice[0]!
    const s = dl.sucasti[0]
    const upravena = {
      ...def,
      kroky: [{ ...krok, dlazdice: [{ ...dl, sekcia: 'Iná sekcia', sucasti: s ? [{ ...s, sekcia: 'iná sekcia' }, ...dl.sucasti.slice(1)] : [] }, ...krok.dlazdice.slice(1)] }, ...def.kroky.slice(1)],
    }
    const { definicia, kroky } = premenujSekciu(upravena, 'Iná sekcia', 'Nová')
    expect(kroky).toEqual([krok.nazov])
    expect(definicia.kroky[0]!.dlazdice[0]!.sekcia).toBe('Nová')
    if (s) expect(definicia.kroky[0]!.dlazdice[0]!.sucasti[0]!.sekcia).toBe('Nová')
    expect(definicia.kroky[0]!.sekcia).toBe(krok.sekcia)
    const bez = premenujSekciu(def, 'Neexistujúca', 'X')
    expect(bez).toEqual({ definicia: def, kroky: [] })
    expect(bez.definicia).toBe(def)
  })
})

describe('b-C4 – nový rýchly štart', () => {
  it('bez názvu a ikony sa neuloží – chyby ľudsky pri poli aj v pätke', () => {
    const def = definicia01()
    const novy = { ...novyRychlyStart(def, ''), ikona: '' }
    const chyby = chybyDefinicie(pridajRychlyStart(def, novy), def).map(textChyby)
    expect(chyby).toEqual([`nový rýchly štart: ${CHYBA_NAZVU_STARTU}`, `nový rýchly štart: ${CHYBA_IKONY_STARTU}`])
    expect(chybyDefinicie(pridajRychlyStart(def, { ...novy, nazov: 'Osvieženie bytu', ikona: 'valcek' }), def)).toEqual([])
    expect(chybyDefinicie(pridajRychlyStart(def, { ...novy, nazov: 'Osvieženie bytu' }), def).map(textChyby)).toEqual([`rýchly štart Osvieženie bytu: ${CHYBA_IKONY_STARTU}`])
  })

  it('„predvolená“ povie, ktorá voľba to v zákazke bude', () => {
    const malba = miestoDlazdice(definicia01(), 'malba')!.dlazdica
    const farba = malba.parametre.find((p) => p.id === 'farba')!
    expect(textPredvolenej(farba)).toBe('predvolená (Biela)')
    expect(textPredvolenej({ ...farba, bezPredvolenej: true, predvolena: null } as Parameter)).toBe('nevybraná – vyberie rozpočtár')
    expect(textPredvolenej({ typ: 'prepinac', id: 's', nazov: 'Stropy', kratko: 'aj stropy', podmienka: null })).toBe('predvolené (nie)')
    expect(textPredvolenej({ typ: 'cislo', id: 'd', nazov: 'Dĺžka', jednotka: 'm', predvolene: '2.5', popis: '', podmienka: null })).toBe('predvolené (2,5 m)')
    expect(textPredvolenej({ typ: 'text', id: 't', nazov: 'Poznámka', placeholder: '', podmienka: null })).toBe('predvolená')
  })
})

describe('b-C5 – Návrhy dlaždice', () => {
  it('tlačidlo s „{volby}“ ukáže, čo uvidí rozpočtár', () => {
    expect(ukazkaTlacidlaNavrhu(`${ZASTUPNY_VOLBY} do tých istých miestností`, [{ nazov: 'Laminát' }])).toBe('Laminát do tých istých miestností')
    expect(ukazkaTlacidlaNavrhu(`${ZASTUPNY_VOLBY} do tých istých miestností`, [{ nazov: 'Laminát' }, { nazov: 'Vinyl', kratko: 'vinyl' }, { nazov: 'Laminát' }])).toBe('Laminát a vinyl do tých istých miestností')
    expect(ukazkaTlacidlaNavrhu(`Pridať ${ZASTUPNY_VOLBY}`, [{ nazov: 'A' }, { nazov: 'B' }, { nazov: 'C' }])).toBe('Pridať a, b a c')
    expect(ukazkaTlacidlaNavrhu(`${ZASTUPNY_VOLBY} tam`, [])).toBe('Voľby tam')
  })

  it('značka voľby menom (hlavný riadok a súčasť – „podlozka“ = podložka); „vybraná dlaždica …“', () => {
    const def = definicia05()
    expect(nazovZnacky('podlozka', menaPreZnacky(def))).toBe('podložka')
    const odporucanie = def.kroky[1]!.odporucania[0]!
    expect(textPodmienkyStavu(def, odporucanie.podmienka)).toContain('nie je vybraná dlaždica Podložka pod podlahu')
  })
})
