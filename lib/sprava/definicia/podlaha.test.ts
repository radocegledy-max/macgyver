/**
 * Editor Správy pre konfigurátor 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §6): karty výrobkov a „+ Podlaha z cenníka“,
 * značky, na ktoré sa pýtajú pravidlá, rezerva výskytu, pravidlá podložky a líšt, odvodené množstvo, návrhy „Naraz:“,
 * prepojenie na 01, vety v bloku, „Uložiť do Správy“ čísla pravidla, texty a hlášky a náhľady nad šablónou miestností.
 * 01 – 04 sa nesmú zmeniť (tvar, nie kód).
 */
import { describe, expect, it } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterRezervy, PravidloSucasti, SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia05, idKatalogu05, PRIRAZKA_05, snimka05 } from '@/lib/testy/podlaha'
import { POLOZKY_05 } from '@/lib/data/jadro/definicie/podlaha'
import { chybyDefinicie, textChyby } from './chyby'
import {
  kdeMiestnostiStartu,
  kymNiePridana,
  mapovaniePodlaNazvu,
  nastavHlavne,
  nastavKrat,
  nastavKym,
  nastavMapovanie,
  nastavNavrhy,
  nastavOdvodene,
  nastavOkrem,
  nastavPlochuDlazdic,
  novaPoznamka,
  novePrepojenie,
  novyNavrhMiestnosti,
  zmenKdeMiestnosti,
} from './formular'
import { cenaDlazdice, ineNahladu, kartyNahladu, miestnostiNahladu, nahladNavrhu, nahladStartu, textPredpokladu, textRozmeruPolozky, textUdajovKarty, uvodNahladu } from './nahlad'
import { jednoduchyStav, zJednoduchehoStavu } from './podmienky'
import { nazovPolozkyVolby } from './sablona'
import { textPodmienkyStavu, textPravidla, textSucastiVeci, textVyberu, textZdroja } from './texty'
import {
  dlazdicaKariet,
  frazyZTextu,
  maKarty,
  miestoDlazdice,
  nastavHlavnu,
  nastavKarty,
  nastavVlastnuRezervu,
  nastavZnacku,
  nazovKartyZPolozky,
  novaRezervaNaPrerez,
  odstranKartu,
  pridajVolbu,
  sFrazami,
  ulozKartu,
  ulozPravidloDoDefinicie,
  znackyPravidiel,
} from './upravy'
import type { ZdrojDefinicieSpravy } from './zdroje'

const def = definicia05()
const dl = (id: string, d: DefiniciaKonfiguratora = def) => miestoDlazdice(d, id)?.dlazdica as Dlazdica
const sucast = (dlazdica: string, id: string, d: DefiniciaKonfiguratora = def) => dl(dlazdica, d).sucasti.find((s) => s.id === id)!
const vyrobok = (d: DefiniciaKonfiguratora = def) => dl('podlaha', d).parametre.find((p) => p.id === 'vyrobok') as ParameterCeny
const platna = (d: DefiniciaKonfiguratora) => {
  const v = overDefiniciu(d)
  if (!v.ok) throw new Error(v.chyby.map((c) => `${c.cesta}: ${c.sprava}`).join('\n'))
  return v.definicia
}
const nb = (t: string) => t.replace(/[  ]/g, ' ')

/** Šablóna miestností zo seedu 01 (9 miestností so značkami, žiadna „v novej zákazke“ – ako ostrá). */
const SABLONA: SablonaMiestnosti[] = SABLONY_MIESTNOSTI_01.map((m, i) => ({
  id: `s${i}`,
  kod: `${i + 1}`,
  nazov: m.nazov,
  poradie: i + 1,
  dlzka: m.dlzka,
  sirka: m.sirka,
  dvere: m.dvere,
  okna: m.okna,
  znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])],
  vNovejZakazke: false,
}))
const INE: ZdrojDefinicieSpravy[] = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }]

describe('tvar „podláh“ – editor ukáže polia 05 iba pri kartách', () => {
  it('maKarty: 05 áno, 01 – 04 nie', () => {
    expect(maKarty(def)).toBe(true)
    for (const d of [definicia01(), definicia02(), definicia03(), definicia04()]) expect(maKarty(d)).toBe(false)
  })

  it('dlaždica s kartami a jej parameter', () => {
    const m = dlazdicaKariet(def)
    expect(m?.dlazdica.id).toBe('podlaha')
    expect(m?.parameter.id).toBe('vyrobok')
    expect(dlazdicaKariet(definicia01())).toBeNull()
  })

  it('nastavKarty: zapnutie doplní „viac výskytov“ a vypne návrh množstva; vypnutie pole odoberie', () => {
    const zoznam = nastavKarty(dl('podlaha'), null)
    expect(zoznam.kartyVolieb).toBeUndefined()
    const bezOpakovania: Dlazdica = { ...zoznam, opakovanie: null, navrhMnozstva: { text: 'x', velicina: 'okna', znacka: null } }
    const karty = nastavKarty(bezOpakovania, { parameter: 'vyrobok', nadpis: 'Pridané podlahy' })
    expect(karty.kartyVolieb).toEqual({ parameter: 'vyrobok', nadpis: 'Pridané podlahy' })
    expect(karty.opakovanie).toEqual({ pridatText: 'ďalšiu podlaha' })
    expect(karty.navrhMnozstva).toBeNull()
  })
})

describe('„+ Podlaha z cenníka“ – nová karta je voľba s položkou cenníka (§6.1)', () => {
  const LVT = '00000000-0000-4000-8005-000000000099'

  it('názov karty bez krátkej prípony za čiarkou', () => {
    expect(nazovKartyZPolozky('Podlaha laminátová HOME Classic, klik sys.')).toBe('Podlaha laminátová HOME Classic')
    expect(nazovKartyZPolozky('Vinyl LVT')).toBe('Vinyl LVT')
    expect(nazovKartyZPolozky('  Drevená, dub, olejovaná  ')).toBe('Drevená, dub')
  })

  it('značky, na ktoré sa pýta podložka – „Ráta sa do Podložka pod podlahu“', () => {
    expect(znackyPravidiel(def, dl('podlaha'), 'vyrobok')).toEqual([{ znacka: 'podlozka', dlazdica: 'Podložka pod podlahu' }])
    expect(znackyPravidiel(def, dl('podlaha'), 'rezerva')).toEqual([])
    // dlaždica bez značky, ktorú pravidlo ráta, nič nedostane; 04 rátajú kusy bez podmienky na voľbu
    expect(znackyPravidiel(def, dl('sokel'), 'vyrobok')).toEqual([])
    const d4 = definicia04()
    for (const { dlazdica } of d4.kroky.flatMap((k) => k.dlazdice.map((x) => ({ dlazdica: x })))) {
      for (const p of dlazdica.parametre) expect(znackyPravidiel(d4, dlazdica, p.id)).toEqual([])
    }
    expect(nastavZnacku(['a', 'podlozka'], 'podlozka', false)).toEqual(['a'])
    expect(nastavZnacku(['a'], 'podlozka', true)).toEqual(['a', 'podlozka'])
  })

  it('nová karta „Vinyl LVT“ bez podložky → štvrtá voľba, definícia platí, podložka ju neráta', () => {
    const v = ulozKartu(def, 'podlaha', { katalog: LVT, nazov: 'Vinyl LVT', kratko: ' lvt ', znacky: [] })
    if ('chyba' in v) throw new Error(v.chyba)
    const nova = platna(v.definicia)
    const p = vyrobok(nova)
    expect(p.volby.map((x) => x.nazov)).toEqual(['Laminát HOME Classic', 'Vinyl SPC, klik', 'Drevená trojvrstvová', 'Vinyl LVT'])
    expect(p.volby[3]).toEqual({ id: v.volba, nazov: 'Vinyl LVT', kratko: 'lvt', nazovVRiadku: null, neutralna: false, znacky: [], katalog: LVT, rozmer: null })
    // ostatné dlaždice a voľby bez zmeny
    expect({ ...nova, kroky: nova.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((x) => x.id !== 'podlaha') })) }).toEqual({ ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.filter((x) => x.id !== 'podlaha') })) })
  })

  it('úprava karty (názov, podložka) a odmietnutia ľudskou vetou', () => {
    const lam = idKatalogu05(POLOZKY_05.laminat)
    const u = ulozKartu(def, 'podlaha', { katalog: lam, nazov: 'Laminát Classic', kratko: 'laminát', znacky: [] }, 'laminat')
    if ('chyba' in u) throw new Error(u.chyba)
    expect(vyrobok(u.definicia).volby[0]).toMatchObject({ id: 'laminat', nazov: 'Laminát Classic', znacky: [], katalog: lam })
    expect(ulozKartu(def, 'podlaha', { katalog: LVT, nazov: ' vinyl spc, KLIK ', kratko: null, znacky: [] })).toEqual({ chyba: 'Karta „Vinyl SPC, klik“ už v konfigurátore je – zvoľte iný názov.' })
    expect(ulozKartu(def, 'podlaha', { katalog: lam, nazov: 'Iný', kratko: null, znacky: [] })).toEqual({ chyba: 'Položku cenníka už ponúka karta „Laminát HOME Classic“ – vyberte inú položku alebo upravte tú kartu.' })
    expect(ulozKartu(def, 'podlaha', { katalog: LVT, nazov: '  ', kratko: null, znacky: [] })).toEqual({ chyba: 'Doplňte názov karty – rozpočtár ho uvidí na karte.' })
    expect(ulozKartu(def, 'sokel', { katalog: LVT, nazov: 'X', kratko: null, znacky: [] })).toHaveProperty('chyba')
    expect(ulozKartu(def, 'podlaha', { katalog: LVT, nazov: 'X', kratko: null, znacky: [] }, 'nieje')).toHaveProperty('chyba')
  })

  it('odstránenie karty: predvolená prejde na prvú zvyšnú, mapovanie prepojenia zmizne', () => {
    const bezLam = odstranKartu(def, 'podlaha', 'laminat')
    expect(vyrobok(bezLam).volby.map((v) => v.id)).toEqual(['vinyl', 'drevena'])
    expect(vyrobok(bezLam).predvolena).toBe('vinyl')
    expect(dl('podlaha', bezLam).prepojenie?.volby).toEqual({ vin: 'vinyl', drev: 'drevena' })
    // rýchle štarty s laminátom overenie opíše vetou (nič sa potichu nemení)
    expect(chybyDefinicie(bezLam).map(textChyby).join(' ')).toMatch(/Laminát do izieb/)
    expect(odstranKartu(definicia01(), 'plavajuca', 'lam')).toEqual(definicia01())
  })
})

describe('rezerva výskytu a pravidlá podložky a líšt', () => {
  it('rezerva na prerez: vlastné % zapnúť / vypnúť; nová rezerva ako zo seedu', () => {
    const r = dl('podlaha').parametre.find((p) => p.typ === 'rezerva') as ParameterRezervy
    expect(nastavVlastnuRezervu(r, null).vlastna).toBeUndefined()
    expect(nastavVlastnuRezervu(nastavVlastnuRezervu(r, null), 'iná').vlastna).toEqual({ text: 'iná' })
    const nova = novaRezervaNaPrerez({ parametre: [] })
    expect(nova).toMatchObject({ nazov: 'Rezerva na prerez', predvolena: 'r5', vlastna: { text: 'vlastná' } })
    expect(nova.volby.map((v) => [v.nazov, v.percento, v.neutralna])).toEqual([
      ['5 % · rovné kladenie', '5', true],
      ['10 % · šikmo alebo členité miestnosti', '10', false],
    ])
  })

  it('„Počet z množstva“ s rezervou a dĺžkou kusu; text bez dĺžky zmizne; počet na kus ich nezmaže', () => {
    const p = sucast('sokel', 'lista').mnozstvo as Extract<PravidloSucasti, { druh: 'hlavne' }>
    expect(nastavHlavne(p, { rezerva: '8' })).toEqual({ ...p, rezerva: '8' })
    expect(nastavHlavne(p, { rezerva: null })).toEqual({ druh: 'hlavne', delitel: '2.4', textDelitela: 'lišta má' })
    expect(nastavHlavne(p, { delitel: null })).toEqual({ druh: 'hlavne', rezerva: '5' })
    expect(nastavHlavne(p, { textDelitela: '  ' })).toEqual({ druh: 'hlavne', rezerva: '5', delitel: '2.4' })
    expect(nastavHlavne({ druh: 'hlavne' }, { textDelitela: 'lišta má' })).toEqual({ druh: 'hlavne' })
    expect(nastavKrat(p, '2')).toEqual({ ...p, krat: '2' })
    expect(nastavKrat({ ...p, krat: '2' }, '1')).toEqual(p)
  })

  it('plocha dlaždíc so značkou: text, „iba pri voľbe“ a text pre ostatné', () => {
    const p = sucast('podlozka', 'podlozka').mnozstvo as Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>
    expect(nastavPlochuDlazdic(p, { textDelitela: '' }).textDelitela).toBeUndefined()
    expect(nastavPlochuDlazdic(p, { ak: null })).not.toHaveProperty('textMimo')
    expect(nastavPlochuDlazdic(p, { ak: null }).ak).toBeUndefined()
    expect(nastavPlochuDlazdic(p, { textMimo: 'netreba' }).textMimo).toBe('netreba')
    expect(nastavPlochuDlazdic(nastavPlochuDlazdic(p, { ak: null }), { textMimo: 'x' })).not.toHaveProperty('textMimo')
  })

  it('odvodené množstvo: „o koľko menej“ a vety iba pri počte miestností', () => {
    const m = dl('prechod').mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'odvodene' }>
    expect(nastavOdvodene(m, { velicina: 'obvodBezDveri' })).toEqual({ druh: 'odvodene', velicina: 'obvodBezDveri', zDlazdice: 'podlaha' })
    expect(nastavOdvodene(m, { menej: '0' })).not.toHaveProperty('menej')
    expect(nastavOdvodene(m, { menej: '2', popis: ' ' })).toEqual({ ...bez(m, 'popis'), menej: '2' })
  })

  it('„Riadok nesie dlaždicu“ – najviac jeden', () => {
    const d = dl('sokel')
    const dva: Dlazdica = { ...d, sucasti: [...d.sucasti, { ...d.sucasti[0]!, id: 'druha', nazov: 'Druhá' }] }
    expect(nastavHlavnu(dva, 'druha').sucasti.map((s) => s.hlavna === true)).toEqual([false, true])
    expect(nastavHlavnu(dva, null).sucasti.every((s) => s.hlavna === undefined)).toBe(true)
  })
})

function bez<T extends object>(o: T, k: keyof T): T {
  const c = { ...o }
  delete c[k]
  return c
}

describe('„Uložiť do Správy“ čísla pravidla zo zákazky (§6.2 bod 12)', () => {
  it('m² v balení 15 → 12 (desatinný deliteľ smie), ostatné polia pravidla ostanú', () => {
    const v = ulozPravidloDoDefinicie(def, { dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: '12.5' })
    if ('chyba' in v) throw new Error(v.chyba)
    expect(sucast('podlozka', 'podlozka', platna(v.definicia)).mnozstvo).toEqual({ ...sucast('podlozka', 'podlozka').mnozstvo, delitel: '12.5' })
  })

  it('lišta 2,4 → 2,5 m a rezerva 5 → 8 % (aj naraz)', () => {
    const v = ulozPravidloDoDefinicie(def, { dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: '2.5', rezerva: '8' })
    if ('chyba' in v) throw new Error(v.chyba)
    expect(sucast('sokel', 'lista', platna(v.definicia)).mnozstvo).toEqual({ druh: 'hlavne', rezerva: '8', delitel: '2.5', textDelitela: 'lišta má' })
    const r = ulozPravidloDoDefinicie(def, { dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: null, rezerva: '0' })
    if ('chyba' in r) throw new Error(r.chyba)
    expect(sucast('sokel', 'lista', r.definicia).mnozstvo).toMatchObject({ rezerva: '0', delitel: '2.4' })
  })

  it('zhoda aj pri inom zápise čísla („15.0“, „2.40“) = tá istá definícia', () => {
    for (const z of [
      { dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: '15.0' },
      { dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: '2.40', rezerva: '5.0' },
    ]) {
      const v = ulozPravidloDoDefinicie(def, z)
      if ('chyba' in v) throw new Error(v.chyba)
      expect(v.definicia).toEqual(def)
    }
  })

  it('ráta sa inak, nič nezmenené – veta; 04 bez zmeny', () => {
    expect(ulozPravidloDoDefinicie(def, { dlazdica: 'sokel', sucast: 'lista', krat: null, delitel: null, rezerva: null })).toEqual({ chyba: 'Číslo sa nezmenilo – nie je čo uložiť.' })
    expect(ulozPravidloDoDefinicie(def, { dlazdica: 'podlozka', sucast: 'podlozka', krat: null, delitel: null, rezerva: '5' })).toEqual({ chyba: 'Riadok „Podložka“ sa v Správe ráta inak – číslo upravte v Správe › Konfigurátory.' })
    // „Počet z množstva“ bez dĺžky kusu ju zo zákazky nedostane (04: „4 m na kus“ deliteľ nemá)
    const d4 = definicia04()
    const kabel = d4.kroky.flatMap((k) => k.dlazdice).flatMap((x) => x.sucasti.map((s) => ({ x, s }))).find(({ s }) => s.mnozstvo.druh === 'hlavne' && s.mnozstvo.krat !== undefined)!
    expect(ulozPravidloDoDefinicie(d4, { dlazdica: kabel.x.id, sucast: kabel.s.id, krat: null, delitel: '3' })).toHaveProperty('chyba')
    const k5 = ulozPravidloDoDefinicie(d4, { dlazdica: kabel.x.id, sucast: kabel.s.id, krat: '5', delitel: null })
    if ('chyba' in k5) throw new Error(k5.chyba)
    expect(miestoDlazdice(k5.definicia, kabel.x.id)?.dlazdica.sucasti.find((s) => s.id === kabel.s.id)?.mnozstvo).toEqual({ druh: 'hlavne', krat: '5' })
  })
})

describe('texty a hlášky (§6.2 bod 11)', () => {
  it('pravidlá podložky a líšt, zdroje líšt a prechodov, výber s „okrem“', () => {
    expect(textPravidla(sucast('sokel', 'lista').mnozstvo, dl('sokel'), 'ks', def)).toBe('rovnaké ako hlavné množstvo + 5 % · lišta má 2,4 m')
    expect(nb(textPravidla(sucast('podlozka', 'podlozka').mnozstvo, dl('podlozka'), null, def))).toBe('jedno vystačí na 15 m² · plocha dlaždíc so značkou podlaha · iba keď Podlaha má značku podlozka')
    expect(textSucastiVeci(sucast('sokel', 'lista'), dl('sokel'), def)).toMatch(/^rovnaké ako hlavné množstvo \+ 5 % · lišta má 2,4 m · nesie dlaždicu · položka cenníka$/)
    expect(textZdroja(dl('sokel').mnozstvo, def)).toBe('obvod bez dverí miestností s dlaždicou Podlaha')
    expect(textZdroja(dl('prechod').mnozstvo, def)).toBe('počet miestností s dlaždicou Podlaha − 1')
    expect(textVyberu({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] })).toBe('miestnosti so značkou izba okrem mokra, kuchyna')
    expect(textPodmienkyStavu(def, def.kroky[1]!.odporucania[0]!.podmienka)).toBe('je vybraná dlaždica Podlaha s miestnosťou a nie je vybraná dlaždica Podložka pod podlahu a nie je vybraná dlaždica Soklové lišty a nie je vybraná dlaždica Prechodové lišty')
  })

  it('01 – 04 texty bez zmeny (deliteľ, silikón)', () => {
    expect(textPravidla({ druh: 'kusyDlazdic', znacka: 'zasuvka', tvary: ['zásuvka', 'zásuvky', 'zásuviek'], delitel: '4' }, dl('podlozka'))).toBe('1 na každé 4 · kusy so značkou zasuvka')
    const d1 = definicia01()
    const silikon = d1.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((x) => x.mnozstvo.druh === 'odvodene')!
    expect(textZdroja(silikon.mnozstvo, d1)).toMatch(/^obvod miestností s dlaždicou /)
  })

  it('neplatná definícia = veta, kde to Admin opraví (bez id)', () => {
    const p = dl('podlaha')
    const bezOpakovania = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'podlaha' ? { ...p, opakovanie: null } : x)) })) }
    expect(chybyDefinicie(bezOpakovania).map(textChyby)).toContain('Podlaha › Podlaha › ako sa ukážu výskyty: Karty výrobkov potrebujú „Dá sa pridať viackrát“ (Základ › Viac výskytov) – každá karta je ďalšia podlaha.')
    const zlyParameter = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'podlaha' ? { ...p, kartyVolieb: { parameter: 'rezerva', nadpis: 'X' } } : x)) })) }
    expect(chybyDefinicie(zlyParameter).map(textChyby).join(' ')).toContain('Karty výrobkov sa robia z parametra s cenou – „Rezerva na prerez“ ním nie je.')
    const podlozka = dl('podlozka')
    const bezDelitela = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'podlozka' ? { ...podlozka, sucasti: podlozka.sucasti.map((s) => ({ ...s, mnozstvo: bez(s.mnozstvo as Extract<PravidloSucasti, { druh: 'kusyDlazdic' }>, 'delitel') })) } : x)) })) }
    expect(chybyDefinicie(bezDelitela).map(textChyby)).toContain('Podložka a lišty › Podložka pod podlahu › súčasť Podložka: Dlaždica „Podlaha“ sa ráta z plochy miestností – doplňte „Jedno vystačí na“ (napríklad 15 m² v balení), inak z nej počet nevznikne.')
    const sokel = dl('sokel')
    const sHlavnym = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'sokel' ? bez(sokel, 'bezHlavnehoRiadku') : x)) })) }
    expect(chybyDefinicie(sHlavnym).map(textChyby).join(' ')).toContain('„Riadok nesie dlaždicu“ patrí iba k dlaždici bez hlavného riadku')
  })
})

describe('náhľady nad šablónou miestností (§6.3, §10.1 bod 10)', () => {
  const miestnosti = miestnostiNahladu(SABLONA, def)
  const k = { ceny: snimka05(), prirazka: PRIRAZKA_05, texty: def.texty, predajZCennika: true }

  it('karta dlaždice: „od 21,71 € / m²“, podložka a lišty za jednotku riadku, ktorý nesie dlaždicu', () => {
    expect(nb(cenaDlazdice(dl('podlaha'), k).text)).toBe('od 21,71 € / m²')
    expect(nb(cenaDlazdice(dl('podlozka'), k).text)).toBe('49,45 € / bal')
    expect(nb(cenaDlazdice(dl('sokel'), k).text)).toBe('8,06 € / ks')
    expect(nb(cenaDlazdice(dl('prechod'), k).text)).toBe('30,52 € / ks')
    // bez predaja z cenníka prirážka modulu (príklad)
    expect(cenaDlazdice(dl('podlozka'), { ...k, ceny: {} })).toEqual({ text: 'bez ceny', priklad: false, bezCeny: true })
  })

  it('karty výrobkov: cena ako v zákazke, údaje položky, štítok príklad, „ráta sa do“', () => {
    const karty = kartyNahladu(dl('podlaha'), { ceny: snimka05(), prirazka: PRIRAZKA_05, predajZCennika: true, polozky: { [idKatalogu05(POLOZKY_05.laminat)]: { udaje: { vyrobca: 'EGGER', popis: 'Dub Lausanne svetlý', rozmer: '1292x193x10' }, obrazok: 'o1' } }, pravidla: znackyPravidiel(def, dl('podlaha'), 'vyrobok') })
    expect(karty.map((x) => [x.nazov, nb(x.cena), x.priklad, x.ratasaDo])).toEqual([
      ['Laminát HOME Classic', '21,71 € / m²', false, ['Podložka pod podlahu']],
      ['Vinyl SPC, klik', '28,80 € / m²', true, []],
      ['Drevená trojvrstvová', '49,20 € / m²', true, ['Podložka pod podlahu']],
    ])
    expect(karty[0]).toMatchObject({ udaje: 'EGGER · Dub Lausanne svetlý · 1292 × 193 × 10 mm', obrazok: 'o1' })
    expect(kartyNahladu(dl('sokel'), { ceny: {}, prirazka: '0.2', predajZCennika: false, polozky: {}, pravidla: [] })).toEqual([])
    expect(textRozmeruPolozky('60x17x2400')).toBe('60 × 17 × 2400 mm')
    expect(textRozmeruPolozky('veľký')).toBe('veľký')
    expect(textUdajovKarty(undefined)).toBe('')
  })

  it('miestnosti náhľadu: 9 šablón s rozmermi, veta „Na 9 miestnostiach zo šablóny“ (žiadna nie je „v novej“)', () => {
    expect(miestnosti.map((m) => m.nazov)).toEqual(['Obývačka', 'Kuchyňa', 'Spálňa', 'Detská izba', 'Kúpeľňa', 'WC', 'Chodba', 'Komora', 'Balkón'])
    expect(nb(uvodNahladu(SABLONA, miestnosti.length))).toBe('Na 9 miestnostiach zo šablóny')
    expect(nb(uvodNahladu([{ ...SABLONA[0]!, vNovejZakazke: true }], 1))).toBe('V novej zákazke s 1 miestnosťou')
  })

  it('prepojenie: pokládka 01 v predvolených miestnostiach plávajúcej podlahy (bez mokrých, kuchyne a balkóna)', () => {
    const { ine, predpoklady } = ineNahladu(def, INE, miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI)
    expect(predpoklady).toEqual([{ modul: 'stavba-praca', nazovModulu: 'Stavba – práca', dlazdica: 'Plávajúca podlaha', dlazdicaId: 'plavajuca', volba: 'Laminát', miestnosti: ['Obývačka', 'Spálňa', 'Detská izba', 'Chodba', 'Komora'] }])
    expect(textPredpokladu(predpoklady[0]!)).toBe('Predpokladá, že v konfigurátore Stavba – práca je Plávajúca podlaha (Laminát) v jej predvolených miestnostiach: Obývačka, Spálňa, Detská izba, Chodba, Komora.')
    expect(ine['stavba-praca']?.zapnuty).toBe(true)
    // bez 01 v Správe nič
    expect(ineNahladu(def, [], miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual({ ine: {}, predpoklady: [] })
    expect(textPredpokladu({ ...predpoklady[0]!, miestnosti: [] })).toMatch(/nemala žiadnu miestnosť/)
  })

  it('návrhy „Naraz:“: Izby · 3, celý byt okrem kúpeľne a WC · 7, ako pokládka · 5', () => {
    const { ine } = ineNahladu(def, INE, miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI)
    const texty = (dl('podlaha').navrhyMiestnosti ?? []).map((n) => nahladNavrhu(dl('podlaha'), n, { miestnosti, ine }).text)
    expect(texty).toEqual([
      'Izby · 3: Obývačka, Spálňa, Detská izba',
      'Celý byt okrem kúpeľne a WC · 7: Obývačka, Kuchyňa, Spálňa, Detská izba, Chodba, Komora, Balkón',
      'Ako pokládka v Stavbe – práca · 5: Obývačka, Spálňa, Detská izba, Chodba, Komora',
    ])
    expect(nahladNavrhu(dl('podlaha'), { id: 'x', text: 'Pivnica', vyber: { druh: 'soZnackou', znacky: ['pivnica'] } }, { miestnosti, ine }).text).toMatch(/^Pivnica · 0 – /)
  })

  it('rýchle štarty nad šablónou: Laminát do izieb, celý byt, ako pokládka (s predpokladom 01)', () => {
    const { ine } = ineNahladu(def, INE, miestnosti, VYCHODZI_VYPOCET_MIESTNOSTI)
    const n = (i: number, x: { ine?: typeof ine } = {}) => nahladStartu(def, def.rychleStarty[i]!, { ceny: snimka05(), prirazka: PRIRAZKA_05, miestnosti, vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, ...x })
    // izby 44,40 m² + 5 % = 46,62 m² · ⌈46,62 / 15⌉ = 4 bal · lišty · prechody 2
    expect(n(0).pocetRiadkov).toBe(4)
    expect(n(1).pocetRiadkov).toBe(4)
    expect(n(2, { ine }).pocetRiadkov).toBe(4)
    // bez stavu 01 sa podlaha podľa pokládky nevloží – doplnky s podmienkou tiež
    expect(n(2).pocetRiadkov).toBe(0)
    expect(Number(n(0).predaj.zaokruhlene)).toBeGreaterThan(1000)
  })
})

describe('návrhy, prepojenie, vety v bloku, „Kde“ štartu (formulár)', () => {
  it('nový návrh „Naraz:“: izby okrem mokrých a kuchyne, inak všetky; prázdny zoznam = pole preč; okrem', () => {
    const n = novyNavrhMiestnosti(dl('podlaha'), ['izba', 'kuchyna', 'mokra'])
    expect(n).toEqual({ id: 'izby2', text: 'Izby', vyber: { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] } })
    expect(novyNavrhMiestnosti({}, []).vyber).toEqual({ druh: 'vsetky' })
    expect(nastavNavrhy(dl('podlaha'), []).navrhyMiestnosti).toBeUndefined()
    expect(nastavOkrem({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra'] }, [])).toEqual({ druh: 'soZnackou', znacky: ['izba'] })
    expect(nastavOkrem({ druh: 'vsetky' }, ['mokra'])).toEqual({ druh: 'vsetky' })
  })

  it('nové prepojenie na 01: plávajúca podlaha, typ, mapovanie podľa názvov, iné sa nenavrhuje', () => {
    const bez: Dlazdica = { ...dl('podlaha') }
    delete bez.prepojenie
    const pr = novePrepojenie(bez, INE[0]!)
    expect(pr).toEqual({
      modul: 'stavba-praca',
      dlazdica: 'plavajuca',
      podla: 'typ',
      parameter: 'vyrobok',
      volby: { lam: 'laminat', vin: 'vinyl', drev: 'drevena' },
      inak: null,
      veta: 'V konfigurátore Stavba – práca sa robí plávajúca podlaha',
      tlacidlo: '{volby} do tých istých miestností',
    })
    expect(nastavMapovanie(pr!, 'vin', null).volby).toEqual({ lam: 'laminat', drev: 'drevena' })
    expect(mapovaniePodlaNazvu([{ id: 'x', nazov: 'Korok', kratko: null }], vyrobok().volby)).toEqual({})
    // konfigurátor bez dlaždice z miestností s voľbami = nič
    expect(novePrepojenie(bez, { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() })).toBeNull()
    const s = overDefiniciu({ ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => (x.id === 'podlaha' ? { ...x, prepojenie: pr! } : x)) })) }, { zdroje: { 'stavba-praca': definicia01() } })
    expect(s.ok).toBe(true)
  })

  it('vety v bloku: nová pri prvej karte, „kým nie je pridaná …“', () => {
    const p = novaPoznamka(dl('podlaha'))!
    expect(p.ak).toEqual({ parameter: 'vyrobok', je: ['laminat'] })
    expect(kymNiePridana(p)).toBeUndefined()
    const s = nastavKym(p, 'podlozka')
    expect(s.kym).toEqual({ nie: { dlazdica: 'podlozka' } })
    expect(kymNiePridana(s)).toBe('podlozka')
    expect(kymNiePridana({ kym: { dlazdica: 'podlozka' } })).toBeNull()
    expect(nastavKym(s, null).kym).toBeUndefined()
    expect(novaPoznamka({ parametre: [], kartyVolieb: undefined })).toBeNull()
  })

  it('„Kde“ výskytu štartu z miestností: ako pri dlaždici, vybrané, ako v prepojení', () => {
    const izby = def.rychleStarty[0]!.vyskyty[0]!
    expect(kdeMiestnostiStartu(izby)).toBe('vybrane')
    const pokladka = zmenKdeMiestnosti(izby, 'prepojenie', dl('podlaha'), [])
    expect(pokladka).toEqual({ dlazdica: 'podlaha', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true })
    expect(kdeMiestnostiStartu(pokladka)).toBe('prepojenie')
    expect(zmenKdeMiestnosti(pokladka, 'predvolene', dl('podlaha'), [])).toEqual({ dlazdica: 'podlaha', miestnosti: null, parametre: {}, mnozstvo: null })
    expect(zmenKdeMiestnosti(pokladka, 'vybrane', dl('podlaha'), ['izba']).miestnosti).toEqual({ druh: 'soZnackou', znacky: ['izba'] })
  })

  it('podmienka „dlaždica s miestnosťou“ sa pri úprave odporúčania nestratí', () => {
    const p = def.kroky[1]!.odporucania[0]!.podmienka
    const s = jednoduchyStav(p)!
    expect(s.je).toEqual([{ druh: 'dlazdica', id: 'podlaha', sMiestnostou: true }])
    expect(zJednoduchehoStavu(s)).toEqual(p)
  })

  it('frázy agenta: normalizované, bez opakovania; prázdne = pole preč', () => {
    expect(frazyZTextu('Podložku a lišty, podlozku a listy,\n  Podložka   a lišty ')).toEqual(['podlozku a listy', 'podlozka a listy'])
    const o = def.kroky[1]!.odporucania[0]!
    expect(sFrazami(o, 'frazy', [])).not.toHaveProperty('frazy')
    expect(sFrazami(o, 'frazy', ['x']).frazy).toEqual(['x'])
  })
})

describe('vlastná podlaha zo zákazky → názov položky cenníka', () => {
  it('riadok s názvom položky („{ material }“) = položka sa volá ako karta („Korok“); 01 bez zmeny', () => {
    const p = vyrobok()
    const d = { ...dl('podlaha'), parametre: dl('podlaha').parametre.map((x) => (x.id === 'vyrobok' ? pridajVolbu(p, { id: 'korok', nazov: 'Korok', kratko: null, nazovVRiadku: null, neutralna: false, znacky: ['podlozka'], katalog: null, rozmer: null }) : x)) }
    expect(nazovPolozkyVolby(d, def.texty, 'vyrobok', 'korok')).toBe('Korok')
    const d1 = definicia01()
    const dlazba = miestoDlazdice(d1, 'dlazba')!.dlazdica
    const volba = (dlazba.parametre.find((x) => x.typ === 'cena') as ParameterCeny).volby[0]!
    expect(nazovPolozkyVolby(dlazba, d1.texty, (dlazba.parametre.find((x) => x.typ === 'cena') as ParameterCeny).id, volba.id)).not.toBe(volba.nazov)
  })
})
