import { describe, expect, it } from 'vitest'

import { odhadZCasti, vypocitajZakazku } from '@/lib/kalkulacia'
import { prazdnyRozpocet } from '@/lib/data/jadro/zakazky'
import { overGenerovaneRiadky } from '@/lib/konfigurator/dynamicky/overenie'
import type { Polozka, Rozpocet } from '@/lib/kalkulacia'
import { aplikujDavku } from '@/lib/operacie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { doplnPocty, druhRozsahu, odhadSumy, odhadVymer, operaciePodlaVolby, overVstupSprievodcu, sablonaModulov, spravaPrePlan, zakladPlanu } from './sprievodca'
import type { VstupSprievodcu } from './typy'

function vstup(z: Partial<VstupSprievodcu>): VstupSprievodcu {
  const v = overVstupSprievodcu({ plocha: '68', ...z })
  if (!v.ok) throw new Error(v.sprava)
  return v.vstup
}

const BYT = vstup({ typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68', vyska: '2.65', izby: 3, kupelne: 1, wc: 1 } as never)
const GARZONKA = vstup({ typ: 'byt – garzónka', rozsah: 'iba zariadenie', standard: 'stredný', plocha: '28', izby: 1, kupelne: 1, wc: 0 } as never)
const KUPELNA = vstup({ typ: 'kúpeľňa', rozsah: 'samostatná kúpeľňa', standard: 'stredný', plocha: '5', vyska: '2.6', izby: 0, kupelne: 1, wc: 0 } as never)
const KUCHYNA = vstup({ typ: 'byt', rozsah: 'Kuchyňa', standard: 'stredný', plocha: '12', vyska: '2.6' } as never)
const PODLAHY = vstup({ typ: 'byt', rozsah: 'Podlahy a maľovanie', standard: 'stredný', plocha: '55', vyska: '2.6', izby: 2, kupelne: 1, wc: 0 } as never)

let id = 0
const noveId = () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}`
const prazdny = () => prazdnyRozpocet({ sadzbaDph: '0.23', prirazka: '0.2' })

const zapnute = (v: VstupSprievodcu) => sablonaModulov(v).filter((m) => m.zapnuty).map((m) => m.kod)

describe('sprievodca – deterministický základ bez AI', () => {
  it('vstupy: čiarka aj bodka, prázdne voliteľné polia, chyby po slovensky', () => {
    expect(overVstupSprievodcu({ plocha: '68,5', vyska: '', rozpocet: '', termin: '' })).toMatchObject({
      ok: true,
      vstup: { plocha: '68.5', vyska: null, rozpocet: null, termin: null, izby: 0, typ: 'byt' },
    })
    expect(overVstupSprievodcu({ plocha: '0' })).toMatchObject({ ok: false, sprava: 'Plocha musí byť kladné číslo (najviac 5000).' })
    expect(overVstupSprievodcu({ plocha: '50', izby: '1,5' })).toMatchObject({ ok: false })
  })

  it('šablóna konfigurátorov podľa rozsahu a štandardu (3 evaluačné prípady)', () => {
    expect(druhRozsahu(BYT)).toBe('kompletna')
    expect(zapnute(BYT)).toEqual([
      'stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'podlaha', 'kamenarstvo', 'okna',
      'baterie-sanita-obklad-dlazba-radiatory', 'svietidla', 'dvere', 'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok',
      'elektrospotrebice', 'mobiliar', 'rezijne-naklady',
    ])
    expect(druhRozsahu(GARZONKA)).toBe('zariadenie')
    expect(zapnute(GARZONKA)).toEqual(['svietidla', 'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok', 'elektrospotrebice', 'calunenie', 'mobiliar', 'rezijne-naklady'])
    expect(druhRozsahu(KUPELNA)).toBe('kupelna')
    expect(zapnute(KUPELNA)).toEqual([
      'stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'baterie-sanita-obklad-dlazba-radiatory', 'svietidla', 'dvere', 'rezijne-naklady',
    ])
    expect(sablonaModulov(BYT)).toHaveLength(18)
    expect(sablonaModulov(BYT).every((m) => m.dovod.length > 0)).toBe(true)
  })

  it('rozsah z textu: návrhy formulára aj vlastný text; kuchyňa a podlahy ako súčasť celku ostanú kompletnou alebo čiastočnou', () => {
    const druh = (rozsah: string, typ = 'byt', izby = 2) => druhRozsahu(vstup({ typ, rozsah, izby } as never))
    // návrhy rozsahu vo formulári (lib/sprievodca/formular.ts – MOZNOSTI) majú každý vlastnú šablónu
    expect(['Kompletná rekonštrukcia', 'Čiastočná rekonštrukcia', 'Kúpeľňa', 'Kuchyňa', 'Podlahy a maľovanie', 'Iba zariadenie'].map((r) => druh(r))).toEqual([
      'kompletna',
      'ciastocna',
      'kupelna',
      'kuchyna',
      'podlahy',
      'zariadenie',
    ])
    for (const r of ['kuchyňa', 'nová kuchynská linka so spotrebičmi', 'kompletná rekonštrukcia kuchyne', 'rekonštrukcia kuchyne vrátane elektriky', 'KUCHYNE']) {
      expect(druh(r), r).toBe('kuchyna')
    }
    expect(druh('kompletná rekonštrukcia', 'kuchyňa')).toBe('kuchyna')
    for (const r of ['podlahy', 'maľovanie', 'maľba stien a stropov', 'nové podlahy v celom byte', 'výmena laminátu', 'vinylová podlaha', 'Rekonštrukcia podláh']) {
      expect(druh(r), r).toBe('podlahy')
    }
    for (const r of ['kompletná rekonštrukcia bytu vrátane kuchyne', 'rekonštrukcia s novou kuchyňou', 'kompletná rekonštrukcia vrátane podláh', 'kuchyňa v celom dome']) {
      expect(druh(r), r).toBe('kompletna')
    }
    for (const r of ['kuchyňa a podlahy', 'kuchyňa a obývačka', 'podlahy, maľovanie a nové dvere', 'maľovanie a elektroinštalácia', 'čiastočná – kuchyňa']) {
      expect(druh(r), r).toBe('ciastocna')
    }
    // kúpeľňa a zariadenie majú prednosť (ako doteraz)
    expect(druh('kuchyňa a kúpeľňa')).toBe('kupelna')
    expect(druh('zariadenie kuchyne')).toBe('zariadenie')
    expect(druh('rekonštrukcia')).toBe('kompletna')
  })

  it('kuchyňa a podlahy s maľovaním: vlastná šablóna konfigurátorov, nie kompletná rekonštrukcia', () => {
    expect(druhRozsahu(KUCHYNA)).toBe('kuchyna')
    expect(zapnute(KUCHYNA)).toEqual([
      'stavba-praca', 'stavba-material', 'zdravotechnika', 'elektroinstalacia', 'baterie-sanita-obklad-dlazba-radiatory', 'svietidla',
      'drez-bateria-a-vybavenie-kuchyne', 'vstavany-nabytok', 'elektrospotrebice', 'rezijne-naklady',
    ])
    expect(sablonaModulov(KUCHYNA).find((m) => m.kod === 'vstavany-nabytok')?.dovod).toBe('Kuchyňa – kuchynská linka, drez s batériou a spotrebiče.')
    expect(sablonaModulov(KUCHYNA).find((m) => m.kod === 'podlaha')).toMatchObject({ zapnuty: false, dovod: 'Mimo rozsahu kuchyne.' })
    expect(druhRozsahu(PODLAHY)).toBe('podlahy')
    expect(zapnute(PODLAHY)).toEqual(['stavba-praca', 'stavba-material', 'podlaha', 'rezijne-naklady'])
    expect(sablonaModulov(PODLAHY).find((m) => m.kod === 'baterie-sanita-obklad-dlazba-radiatory')?.dovod).toBe('Dlažba sa predvolene nemení – zapnite, ak sa mení aj dlažba.')
    for (const v of [KUCHYNA, PODLAHY]) {
      expect(sablonaModulov(v).every((m) => m.dovod.length > 0 && !m.dovod.includes('Kompletná'))).toBe(true)
      expect(zapnute(v)).not.toEqual(zapnute(BYT))
    }
    // vyšší štandard nič z kompletnej rekonštrukcie nepridá (klimatizácia, kovovýroba)
    expect(zapnute({ ...KUCHYNA, standard: 'vyšší' })).toEqual(zapnute(KUCHYNA))
    expect(zapnute({ ...PODLAHY, standard: 'vyšší' })).toEqual(zapnute(PODLAHY))
  })

  it('odhad výmer z plochy a výšky (označený dôvodom)', () => {
    expect(Object.fromEntries(odhadVymer(BYT).map((v) => [v.kod, v.hodnota]))).toEqual({
      steny: '144.2',
      stropy: '68',
      podlaha_laminat: '58.5',
      dlazba: '9.5',
      obklad_120x60: '24',
      mozaika: '2.5',
      malba_zelena: '0',
    })
    expect(Object.fromEntries(odhadVymer(KUPELNA).map((v) => [v.kod, v.hodnota]))).toMatchObject({ dlazba: '5', podlaha_laminat: '0', stropy: '5' })
    // kuchyňa: plocha = podlaha kuchyne (dlažba), obklad za linkou ≈ 30 % obvodu × 0,6 m
    expect(Object.fromEntries(odhadVymer(KUCHYNA).map((v) => [v.kod, v.hodnota]))).toEqual({
      steny: '28.8',
      stropy: '12',
      podlaha_laminat: '0',
      dlazba: '12',
      obklad_120x60: '2.5',
      mozaika: '0',
      malba_zelena: '0',
    })
    // podlahy a maľovanie: nová podlaha bez dlažby, ktorá ostáva (kúpeľňa 5 m² + 3 m²), steny a stropy na maľovanie
    expect(Object.fromEntries(odhadVymer(PODLAHY).map((v) => [v.kod, v.hodnota]))).toEqual({
      steny: '114.4',
      stropy: '55',
      podlaha_laminat: '47',
      dlazba: '0',
      obklad_120x60: '0',
      mozaika: '0',
      malba_zelena: '0',
    })
    expect([...odhadVymer(KUCHYNA), ...odhadVymer(PODLAHY)].every((v) => v.dovod.length > 0)).toBe(true)
  })

  it('základ plánu zo vzoru: jedna dávka nad prázdnym rozpočtom, výmery s väzbami, vypnuté moduly bez položiek', () => {
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId)
    const v = vypocitajZakazku(z.rozpocet)
    expect(z.rozpocet.vymery.map((x) => x.kod)).toEqual(['steny', 'stropy', 'podlaha_laminat', 'dlazba', 'podlahy_spolu', 'obklad_120x60', 'mozaika', 'malba_zelena', 'malba_biela'])
    expect(v.vymery.hodnoty.podlahy_spolu).toBe('68')
    expect(v.vymery.hodnoty.malba_biela).toBe('212.2')
    // položky naviazané na výmery dostanú nové množstvá (Stavba: steny 144,2 m²)
    const penetracia = z.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky.find((p) => p.predmet.startsWith('Penetrovanie stien murárske'))!
    expect(v.moduly['stavba-praca']!.polozky[penetracia.id]!.mnozstvo).toBe('144.2')
    expect(z.rozpocet.moduly.find((m) => m.kod === 'klimatizacie')).toMatchObject({ zapnuty: false, polozky: [] })
    expect(z.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')!.polozky).toHaveLength(51)
    // tá istá dávka sa dá aplikovať znova na prázdny rozpočet (pouziPlan)
    expect(aplikujDavku(prazdny(), z.operacie).ok).toBe(true)
  })

  it('vzor s dlaždicou v konfigurátore (VZOR v ostrej od 28. 11. 2026): plán preberie iba pôvodné položky (kolo k20 A2)', () => {
    const zaklad = vzorovaZakazka()
    const stavba = zaklad.moduly.find((m) => m.kod === 'stavba-praca')!
    const sekcia = stavba.sekcie[0]!
    // tri riadky z dlaždice Dvere – v pláne nemajú voľby, z ktorých vznikajú (vo VZOR sú tie isté práce aj medzi
    // pôvodnými položkami – B8; tu majú vlastné názvy, aby sa dali odlíšiť)
    const generovane: Polozka[] = ['Dlaždica Dvere – osadenie', 'Dlaždica Dvere – zárubňa', 'Dlaždica Dvere – prah'].map((predmet, i) => ({
      ...stavba.polozky[0]!,
      id: `dvere-${i}`,
      sekciaId: sekcia.id,
      poradie: 900 + i,
      predmet,
      vazba: null,
      konfigKluc: `dvere:${i}`,
    }))
    const sDlazdicou: Rozpocet = { ...zaklad, moduly: zaklad.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, polozky: [...m.polozky, ...generovane] } : m)) }
    const z = zakladPlanu(BYT, prazdny(), sDlazdicou, noveId)
    const operacie = z.operacie.flatMap((o) => (o.typ === 'polozka.pridaj' && o.modul === 'stavba-praca' ? [o] : []))
    const pridane = operacie.map((o) => o.polozka)
    expect(pridane).toHaveLength(51)
    expect(pridane.every((p) => p.konfigKluc === null)).toBe(true)
    expect(pridane.some((p) => p.predmet.startsWith('Dlaždica Dvere'))).toBe(false)
    // strážca generovaných riadkov dávku plánu prijme (pouziPlanDb ju ukladá cez ulozDavkuDb)
    const a = aplikujDavku(prazdny(), z.operacie)
    if (!a.ok) throw new Error(a.chyba.sprava)
    expect(overGenerovaneRiadky(prazdny(), a.rozpocet, {}, {})).toBeNull()
    // bez opravy by plán skopíroval riadky aj s kľúčom – to je presne to, čo strážca odmietne
    const sKlucom = aplikujDavku(prazdny(), [
      ...z.operacie,
      { ...operacie[0]!, polozka: { ...pridane[0]!, id: noveId(), konfigKluc: 'dvere:0' } },
    ])
    if (!sKlucom.ok) throw new Error(sKlucom.chyba.sprava)
    expect(overGenerovaneRiadky(prazdny(), sKlucom.rozpocet, {}, {})).toBe('Riadok vzniká z voľby konfigurátora – zmeňte voľbu.')
  })

  it('Správa: predvýber konfigurátorov (Predvybraný v novej zákazke) sa na plán nevzťahuje; nastavená prirážka má prednosť pred vzorom', () => {
    const sprava = spravaPrePlan({
      moduly: { svietidla: { zapnuty: false, prirazka: null }, 'stavba-praca': { zapnuty: false, prirazka: '0.33' } },
      sekcie: { 'stavba-praca': ['Práce búracie'] },
    })
    expect(sprava.prirazky).toEqual({ 'stavba-praca': '0.33' })
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId, sprava)
    // konfigurátory podľa zadania (kompletná rekonštrukcia bytu), nie podľa predvýberu prázdnej zákazky
    expect(z.moduly.find((m) => m.kod === 'svietidla')).toMatchObject({ zapnuty: true })
    expect(z.moduly.find((m) => m.kod === 'stavba-praca')).toMatchObject({ zapnuty: true })
    expect(z.moduly.some((m) => m.dovod.includes('V Správe'))).toBe(false)
    expect(z.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')?.prirazka).toBe('0.33')
  })

  it('nezadané kúpeľne a WC (0 a 0) pri byte = 1 kúpeľňa s WC ako vzor – plán nepíše „0 kúpeľní“ a mokré konfigurátory zapne', () => {
    const bezPoctov = vstup({ typ: 'byt', rozsah: 'kompletná rekonštrukcia', standard: 'stredný', plocha: '68' } as never)
    expect(bezPoctov).toMatchObject({ kupelne: 0, wc: 0 })
    expect(doplnPocty(bezPoctov)).toMatchObject({ kupelne: 1, wc: 0 })
    const z = zakladPlanu(bezPoctov, prazdny(), vzorovaZakazka(), noveId)
    expect(z.pocty).not.toMatch(/0 kúpeľní/)
    expect(z.pocty).toMatch(/1 kúpeľňa, 1 WC/)
    expect(z.moduly.find((m) => m.kod === 'zdravotechnika')).toMatchObject({ zapnuty: true })
    // zadaná kúpeľňa alebo iný rozsah sa nemení
    expect(doplnPocty(BYT)).toBe(BYT)
    expect(doplnPocty(KUCHYNA)).toBe(KUCHYNA)
    expect(doplnPocty(PODLAHY)).toBe(PODLAHY)
  })

  it('odhad sumy s rozptylom počíta engine; najmenší rozptyl podľa rozsahu', () => {
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId)
    const o = odhadSumy(z.rozpocet, 'kompletna')
    expect(o.bezDph).toBe(vypocitajZakazku(z.rozpocet).dph.zaklad)
    expect(Number(o.rozptylPercent)).toBeGreaterThanOrEqual(15)
    expect(Number(o.min)).toBeLessThan(Number(o.bezDph))
    expect(Number(o.max)).toBeGreaterThan(Number(o.bezDph))
    expect(o.bezCeny).toBeGreaterThan(0)
    const g = zakladPlanu(GARZONKA, prazdny(), vzorovaZakazka(), noveId)
    expect(odhadSumy(g.rozpocet, 'zariadenie').rozptylPercent).toBe('10')
    const k = zakladPlanu(KUCHYNA, prazdny(), vzorovaZakazka(), noveId)
    expect(Number(odhadSumy(k.rozpocet, 'kuchyna').rozptylPercent)).toBeGreaterThanOrEqual(15)
    const p = zakladPlanu(PODLAHY, prazdny(), vzorovaZakazka(), noveId)
    expect(odhadSumy(p.rozpocet, 'podlahy').rozptylPercent).toBe('10')
    expect(odhadSumy(prazdny(), 'kompletna')).toMatchObject({ bezDph: '0.00', rozptylPercent: '0' })
  })

  it('odhad po konfigurátoroch: časti zapnutých dajú ten istý odhad ako engine nad zákazkou bez vypnutého (kolo k20 B1, C1)', () => {
    const z = zakladPlanu(BYT, prazdny(), vzorovaZakazka(), noveId)
    const o = odhadSumy(z.rozpocet, 'kompletna')
    expect(o.metoda).toBe('Súčet úvodných položiek pri odhadnutých výmerách. Rozptyl: ak budú výmery o 10 % menšie alebo o 15 % väčšie (najmenej ± 15 %).')
    expect(o.casti).toMatchObject({ sadzbaDph: '0.23', minRozptyl: '15' })
    expect(Object.keys(o.casti!.moduly)).toEqual(zapnute(BYT))
    expect(odhadZCasti(Object.values(o.casti!.moduly), '0.23', '15')).toEqual({ bezDph: o.bezDph, sDph: o.sDph, rozptylPercent: o.rozptylPercent, min: o.min, max: o.max })
    // rozpočtár v pláne vypne Stavbu – prácu: odhad zo zvyšných častí = engine nad tým, čo pouziPlan založí
    const bez01 = zapnute(BYT).filter((k) => k !== 'stavba-praca')
    const r = aplikujDavku(prazdny(), operaciePodlaVolby(z.operacie, z.moduly, bez01))
    if (!r.ok) throw new Error(r.chyba.sprava)
    const ocakavany = odhadSumy(r.rozpocet, 'kompletna')
    expect(ocakavany.bezDph).not.toBe(o.bezDph)
    expect(odhadZCasti(bez01.map((k) => o.casti!.moduly[k]!), o.casti!.sadzbaDph, o.casti!.minRozptyl)).toEqual({
      bezDph: ocakavany.bezDph,
      sDph: ocakavany.sDph,
      rozptylPercent: ocakavany.rozptylPercent,
      min: ocakavany.min,
      max: ocakavany.max,
    })
  })

  it('voľba konfigurátorov pri použití plánu: vypnutý modul bez položiek, zapnutý bez „vypnúť“', () => {
    const z = zakladPlanu(GARZONKA, prazdny(), vzorovaZakazka(), noveId)
    const kody = ['svietidla', 'mobiliar', 'stavba-praca', 'rezijne-naklady']
    const ops = operaciePodlaVolby(z.operacie, z.moduly, kody)
    const r = aplikujDavku(prazdny(), ops)
    if (!r.ok) throw new Error(r.chyba.sprava)
    const stav = Object.fromEntries(r.rozpocet.moduly.map((m) => [m.kod, [m.zapnuty, m.polozky.length > 0]]))
    expect(stav['svietidla']).toEqual([true, true])
    expect(stav['vstavany-nabytok']).toEqual([false, false])
    expect(stav['stavba-praca']).toEqual([true, false])
    expect(operaciePodlaVolby(z.operacie, z.moduly, undefined)).toEqual(z.operacie)
  })
})
