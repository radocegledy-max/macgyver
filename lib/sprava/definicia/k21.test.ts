import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { chybyDefinicie, miestoPouzitia, textChyby } from './chyby'
import { nahladNazvu, popisTokenu, tokenyZoSablony, ukazkaMiestnosti, UKAZKA_MIESTNOSTI } from './sablona'
import { textKamIdePrvyKus, textPodmienky, textVyberu, vetaPouzitiaPodoby } from './texty'
import { miestoDlazdice, nahradDlazdicu } from './upravy'

/**
 * Editor definície v Správe – nálezy tretieho prechodu očami (kolo k21, balík B1): B7 odobratá voľba, ktorú niečo
 * používa, jednou ľudskou vetou; C7 značky ľudsky vo vetách; C8 ukážka názvu riadku z miestností, kam dlaždica ide;
 * C9 sloveso podľa čísla.
 */

const def = definicia01()
const dl = (d: DefiniciaKonfiguratora, id: string) => miestoDlazdice(d, id)?.dlazdica as Dlazdica
const nb = (t: string) => t.replace(/ /g, ' ')

describe('B7 – odobratá voľba, ktorú niečo používa', () => {
  it('jedna veta ako pri dlaždici: kto voľbu používa a čo urobiť – bez šípok a bez „parameter nemá voľbu“', () => {
    const malba = dl(def, 'malba')
    // ďalší výskyt Maľby začne Farebnou (ako v dátach firmy), štart Kompletná rekonštrukcia ju menuje výslovne
    const sFarebnou = nahradDlazdicu(def, { ...malba, novyVyskyt: { ...malba.novyVyskyt, farba: 'far' } })
    const m = dl(sFarebnou, 'malba')
    const bez = nahradDlazdicu(sFarebnou, { ...m, parametre: m.parametre.map((p) => (p.id === 'farba' ? ({ ...p, volby: (p as ParameterCeny).volby.filter((v) => v.id !== 'far') } as ParameterCeny) : p)) })
    const chyby = chybyDefinicie(bez, sFarebnou)
    const texty = chyby.map(textChyby)
    expect(texty[0]).toBe('Voľbu „Farebná“ ešte používa rýchly štart Kompletná rekonštrukcia bytu a ďalší výskyt dlaždice Maľba – najprv ju odtiaľ odoberte.')
    expect(texty.join(' ')).not.toMatch(/›|nemá voľbu/)
    // editor podľa nej prepne na dlaždicu (miesto chyby)
    expect(chyby[0]).toMatchObject({ dlazdica: 'malba', cast: 'parametre' })
    // bez pôvodnej definície (nevie, čo bolo odobraté) ostáva hláška strážcu s miestom
    expect(chybyDefinicie(bez).map(textChyby).join(' ')).toMatch(/nemá voľbu/)
  })

  it('miesto použitia slovami', () => {
    expect(miestoPouzitia('rychleStarty.2.vyskyty.0.parametre.typ', def)).toBe('rýchly štart Maľovanie a podlahy')
    expect(miestoPouzitia('kroky.5.odporucania.0.vyskyt.parametre.farba', def)).toMatch(/^odporúčanie v kroku /)
    const i = def.kroky.findIndex((k) => k.dlazdice.some((d) => d.id === 'malba'))
    const j = def.kroky[i]!.dlazdice.findIndex((d) => d.id === 'malba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.novyVyskyt.farba`, def)).toBe('ďalší výskyt dlaždice Maľba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.parametre.1.podmienka`, def)).toMatch(/^podmienka parametra .+ v dlaždici Maľba$/)
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.sucasti.0.cena`, def)).toMatch(/^cena súčasti .+ v dlaždici Maľba$/)
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.cena`, def)).toBe('cena dlaždice Maľba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.nazovRiadku.3.ak`, def)).toBe('názov riadku dlaždice Maľba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.odpocty.0`, def)).toBe('odpočet v dlaždici Maľba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}.mnozstvo.cleny.0`, def)).toBe('množstvo dlaždice Maľba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.${j}`, def)).toBe('dlaždica Maľba')
    expect(miestoPouzitia(`kroky.${i}.dlazdice.99`, def)).toBe(`krok ${def.kroky[i]!.nazov}`)
    expect(miestoPouzitia('kroky.99', def)).toBe('iné miesto tohto konfigurátora')
    expect(miestoPouzitia('rychleStarty.99', def)).toBe('rýchly štart')
  })
})

describe('C7 – značky ľudsky vo vetách editora (uložená hodnota sa nemení)', () => {
  const meno = (z: string) => ({ mokra: 'mokrá miestnosť', kupelna: 'kúpeľňa', farebna: 'farebná', kuchyna: 'kuchyňa', izba: 'izba' })[z] ?? z
  it('výber miestností, podmienka voľby, miesto prvého kusu', () => {
    expect(textVyberu({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }, meno)).toBe('miestnosti so značkou izba okrem mokrá miestnosť, kuchyňa')
    expect(textVyberu({ druh: 'bezZnaciek', znacky: ['mokra'] }, meno)).toBe('miestnosti bez značiek mokrá miestnosť')
    expect(textVyberu({ druh: 'prvaSoZnackou', znacka: 'kupelna' }, meno)).toBe('prvá miestnosť so značkou kúpeľňa')
    // bez mena ako doteraz
    expect(textVyberu({ druh: 'soZnackou', znacky: ['mokra'] })).toBe('miestnosti so značkou mokra')
    const malba = dl(def, 'malba')
    const t = tokenyZoSablony(malba.nazovRiadku).find((x) => x.druh === 'podmienka')!
    expect(popisTokenu(t, malba, meno)).toBe('„, 1 stena“ keď Farba má značku farebná a Rozsah je Jedna stena')
    expect(textPodmienky(malba, { nie: { parameter: 'farba', znacka: 'farebna' } }, meno)).toBe('Farba nemá značku farebná')
    expect(textKamIdePrvyKus([{ znacka: 'mokra', okrem: ['kupelna'] }], 'Inde', [], meno)).toBe('najprv miestnosť so značkou mokrá miestnosť okrem kúpeľňa, inak Inde')
  })
})

describe('C8 – ukážka názvu riadku z miestností, kam dlaždica ide', () => {
  const miestnosti = miestnostiVzoru()
  const nazvy = (d: Dlazdica, m: readonly Miestnost[] = miestnosti) => ukazkaMiestnosti(d, { miestnosti: m, def })?.nazvy
  it('predvolené miestnosti dlaždice na šablóne (ako náhľad štartov)', () => {
    // plávajúca podlaha nejde do mokrých miestností
    expect(nazvy(dl(def, 'plavajuca'))).not.toContain('Kúpeľňa')
    expect(nahladNazvu(dl(def, 'plavajuca').nazovRiadku, dl(def, 'plavajuca'), def.texty, {}, undefined, { miestnosti, def })).not.toMatch(/Kúpeľňa, WC$/)
    // dlažba do mokrých, maľba celý byt
    expect(nazvy(dl(def, 'dlazba'))).toEqual(['Kúpeľňa', 'WC'])
    expect(nahladNazvu(dl(def, 'malba').nazovRiadku, dl(def, 'malba'), def.texty, {}, undefined, { miestnosti, def })).toBe('Maľovanie – biela, steny a stropy – celý byt')
    // obklad iba kúpeľňa
    expect(nazvy(dl(def, 'obklad'))).toEqual(['Kúpeľňa'])
  })

  it('nejde nikam = prvé dve miestnosti šablóny; bez šablóny Kúpeľňa a WC', () => {
    const plav = dl(def, 'plavajuca')
    const nikam = { ...plav, mnozstvo: { ...(plav.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'miestnosti' }>), predvoleneMiestnosti: { druh: 'soZnackou' as const, znacky: ['pivnica'] } } }
    expect(nazvy(nikam)).toEqual(miestnosti.slice(0, 2).map((m) => m.nazov))
    expect(ukazkaMiestnosti(plav)).toBe(UKAZKA_MIESTNOSTI)
    expect(ukazkaMiestnosti(plav, { miestnosti: [] })).toBe(UKAZKA_MIESTNOSTI)
    // dlaždica bez miestností (kusy) ukážku nemá
    expect(ukazkaMiestnosti(dl(def, 'parapety'), { miestnosti })).toBeNull()
  })

  it('vec: miesto prvého kusu; odvodené množstvo: miestnosti zdroja', () => {
    const d03 = definicia03()
    const wc = miestoDlazdice(d03, 'wc')!.dlazdica
    expect(ukazkaMiestnosti(wc, { miestnosti })).toMatchObject({ nazvy: ['WC'], pocty: [1] })
    expect(ukazkaMiestnosti(wc)?.nazvy).toEqual(['Kúpeľňa'])
    // silikón sa ráta z obvodu obkladu – ukážka ako pri obklade (Kúpeľňa)
    const silikon = def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((x) => x.mnozstvo.druh === 'odvodene' && x.mnozstvo.zDlazdice === 'obklad')!
    expect(nazvy(silikon)).toEqual(['Kúpeľňa'])
    // bez definície nevie zdroj – prvé dve
    expect(ukazkaMiestnosti(silikon, { miestnosti })?.nazvy).toEqual(miestnosti.slice(0, 2).map((m) => m.nazov))
  })
})

describe('C9 – „Túto podobu používa …“ so slovesom podľa čísla', () => {
  it('1, 2 – 4, 5 a 0', () => {
    expect(nb(vetaPouzitiaPodoby(1))).toBe('Túto podobu používa 1 zákazka – zmena platí pre nové, tá si nechá svoju.')
    expect(nb(vetaPouzitiaPodoby(2))).toBe('Túto podobu používajú 2 zákazky – zmena platí pre nové, tie si nechajú svoju.')
    expect(nb(vetaPouzitiaPodoby(4))).toBe('Túto podobu používajú 4 zákazky – zmena platí pre nové, tie si nechajú svoju.')
    expect(nb(vetaPouzitiaPodoby(5))).toBe('Túto podobu používa 5 zákaziek – zmena platí pre nové, tie si nechajú svoju.')
    expect(vetaPouzitiaPodoby(0)).toBe('Zmena platí pre nové zákazky.')
  })
})
