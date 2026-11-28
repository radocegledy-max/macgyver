/**
 * Definície konfigurátorov výrobkov 06, 08, 13, 15, 16 (docs/KONFIGURATOR-VYROBKY.md §2 – §7, §9, §11.1): `overDefiniciu`
 * bez chýb aj so zdrojmi ostatných konfigurátorov (odporúčania 06 z 13 a 03), kanonický tvar a zod round-trip, nové
 * položky s cenou „príklad“ pri prirážke modulu, pravidlo predvolených volieb (§2.4), vzor „výrobok do miestnosti“
 * (Ako naceniť, súčasť `kus` prvá, odhad iba pri odhade), stabilné id dlaždíc pre iné skupiny, ikony z IKONY.md, frázy
 * agenta, chýbajúce položky cenníka, rýchle štarty nad šablónami firmy a staršou zákazkou, hraničné prípady (bez
 * miestností, zaniknutá miestnosť, vypnutý riadok, vlastná voľba, položka bez ceny) bez chyby generátora.
 */
import { describe, expect, it } from 'vitest'
import type { Miestnost } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { generujModul } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, StavDlazdice, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { novyVyskyt, pridajZoStartu } from '@/lib/kalkulacia/konfigurator/volby'
import { katalogyDefinicie, mjDefinicie, overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { normalizujText } from '@/lib/agent/slova'
import { definicia01, idVyskytov } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia05 } from '@/lib/testy/podlaha'
import {
  CENNIK_VYROBKOV,
  definiciaVyrobkov,
  KODY_VYROBKOV,
  miestnostiVyrobkov,
  NAPLNENIA_VYROBKOV,
  odkazyVyrobkov,
  prazdnyKonfigVyrobkov,
  PRIRAZKY_VYROBKOV,
  vecV,
  vstupVyrobkov,
  type KodVyrobku,
} from '@/lib/testy/vyrobky'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from './stavba-praca'
import { ZNACKA_KUS } from './vyrobky'

const dlazdice = (def: DefiniciaKonfiguratora): Dlazdica[] => def.kroky.flatMap((k) => k.dlazdice)
const jeVec = (dl: Dlazdica) => dl.mnozstvo.druh === 'kusyVMiestnostiach'

/** Zdroje overenia: definície 01 – 05 a ostatných konfigurátorov výrobkov. */
function zdroje(kod: KodVyrobku): Record<string, DefiniciaKonfiguratora> {
  const ostatne = Object.fromEntries(KODY_VYROBKOV.filter((k) => k !== kod).map((k) => [k, definiciaVyrobkov(k)]))
  return { 'stavba-praca': definicia01(), 'stavba-material': definicia02(), zdravotechnika: definicia03(), elektroinstalacia: definicia04(), podlaha: definicia05(), ...ostatne }
}

/** Ikony z `K17/ik/IKONY.md` (nové a existujúce, ktoré návrh N5 použil). */
const IKONY = new Set(['linka', 'skrina', 'komoda', 'stolik', 'stol', 'zastena', 'kamen', 'zrkadlo', 'zabradlie', 'postel', 'sedacka', 'koberec', 'tapeta', 'vesiak', 'umyvadlo', 'okno', 'tv', 'garniza', 'auto', 'domov'])

/** Šablóny miestností firmy (Obývačka … Balkón) so značkami a značkou `chodba` (k15). */
function sablony(): Miestnost[] {
  return SABLONY_MIESTNOSTI_01.map((s, i) => ({
    kod: `s${i + 1}`,
    nazov: s.nazov,
    poradie: i + 1,
    dlzka: s.dlzka,
    sirka: s.sirka,
    vyska: null,
    dvere: s.dvere,
    okna: s.okna,
    znacky: [...(ZNACKY_MIESTNOSTI[s.nazov] ?? []), ...(s.nazov === 'Chodba' ? ['chodba'] : [])],
  }))
}

describe.each(KODY_VYROBKOV)('definícia %s', (kod) => {
  const def = definiciaVyrobkov(kod)

  it('prejde overením bez zdrojov aj so zdrojmi ostatných konfigurátorov, bez upozornení; kanonický tvar a zod round-trip', () => {
    const bez = overDefiniciu(def)
    expect(bez.ok ? [] : bez.chyby).toEqual([])
    const so = overDefiniciu(def, { zdroje: zdroje(kod) })
    expect(so.ok ? [] : so.chyby).toEqual([])
    expect(so.upozornenia).toBeUndefined()
    if (!so.ok) return
    expect(so.definicia).toEqual(def)
    const json = JSON.parse(JSON.stringify(def)) as unknown
    const znova = overDefiniciu(json)
    expect(znova.ok && znova.definicia).toEqual(def)
    expect(def).toMatchObject({ format: 1, modulKod: kod, prepisPodlaPolozky: true, predajZCennika: true, udajeDoRiadku: true })
    expect(def.rozpocetPoSekciach).toBeUndefined()
    expect(def.texty).toEqual({ vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' })
  })

  it('MJ z číselníka, sekcia riadkov = sekcia položiek firmy, ikony z IKONY.md, frázy normalizované', () => {
    expect(mjDefinicie(def).every((mj) => ['ks', 'bm', 'm²', 'set', 'km', 'rol'].includes(mj))).toBe(true)
    const sekcie = new Set(Object.values(CENNIK_VYROBKOV[kod]).map((p) => p.sekcia))
    for (const k of def.kroky) expect(sekcie.has(k.sekcia), k.id).toBe(true)
    for (const dl of dlazdice(def)) {
      expect(IKONY.has(dl.ikona), dl.id).toBe(true)
      for (const s of dl.sucasti) expect(s.sekcia === null || sekcie.has(s.sekcia), `${dl.id}/${s.id}`).toBe(true)
      for (const f of dl.frazy ?? []) expect(normalizujText(f), dl.id).toBe(f)
    }
    for (const s of def.rychleStarty) expect(IKONY.has(s.ikona), s.id).toBe(true)
    for (const o of def.kroky.flatMap((k) => k.odporucania)) for (const f of o.frazy ?? []) expect(normalizujText(f)).toBe(f)
  })

  it('vzor „výrobok do miestnosti“: vec bez hlavného riadku, súčasť `kus` prvá, odhad iba pri odhade, výrobok nie je predvolený (§2.4)', () => {
    for (const dl of dlazdice(def).filter(jeVec)) {
      expect(dl.bezHlavnehoRiadku, dl.id).toBe(true)
      expect(dl.opakovanie, dl.id).not.toBeNull()
      expect(dl.sucasti[0]?.id, dl.id).toBe('kus')
      const cena = dl.parametre.find((p): p is ParameterCeny => p.typ === 'cena')!
      expect(cena.ukazCenu, dl.id).toBe(true)
      expect(cena.vlastna?.druh, dl.id).toBe('nazovCena')
      expect(cena.vlastna?.placeholder, dl.id).toMatch(/^napr\. /)
      // voľby výrobkov firmy sú bez položky – cenu nesie mapa súčasti `kus`
      expect(cena.volby.every((o) => o.katalog === null)).toBe(true)
      const odhad = cena.volby.some((o) => o.id === 'odhad')
      if (cena.id === 'ako') {
        expect(cena.cenaPriCipe, dl.id).toBe('kus')
        expect(cena.vlastna?.znacky, dl.id).toEqual([ZNACKA_KUS])
        // predvolený je odhad, ak typ ho má; inak typ firmy (háčiky, zrkadlo, rám, čalúnené panely) alebo nič
        expect(cena.predvolena, dl.id).toBe(odhad ? 'odhad' : (({ haciky: 'haciky', zrkadlo: 'zrkadlo', ram: 'ram', postel: 'panely' }) as Record<string, string>)[dl.id] ?? null)
      } else {
        expect(cena.predvolena, dl.id).toBeNull()
      }
      // súčasti odhadu majú pevnú položku a podmienku „nie celá suma za kus“, `kus` iba pri voľbe so značkou kus
      for (const s of dl.sucasti.slice(1).filter((x) => x.zapnuta)) {
        expect(s.cena.druh, `${dl.id}/${s.id}`).toBe('katalog')
        expect(s.podmienka, `${dl.id}/${s.id}`).toEqual({ nie: { parameter: 'ako', znacka: ZNACKA_KUS } })
      }
      if (odhad) expect(dl.sucasti[0]?.podmienka, dl.id).toEqual({ parameter: 'ako', znacka: ZNACKA_KUS })
    }
    // bez predvolenej voľby = nič nezvolené (nie prvá voľba) – pri každom cenovom parametri vecí aj tapiet
    for (const dl of dlazdice(def)) {
      for (const p of dl.parametre) if (p.typ === 'cena') expect(p.bezPredvolenej === true, `${dl.id}.${p.id}`).toBe(p.predvolena === null)
    }
  })

  it('chýbajúce položky cenníka: definícia prejde, voľby a riadky ostanú bez ceny', () => {
    const vsetky = [...Object.keys(CENNIK_VYROBKOV[kod]), ...(NAPLNENIA_VYROBKOV[kod].novePolozky ?? []).map((p) => p.nazov)]
    const bezCennika = NAPLNENIA_VYROBKOV[kod].definicia(odkazyVyrobkov(kod, vsetky))
    const o = overDefiniciu(bezCennika)
    expect(o.ok ? [] : o.chyby).toEqual([])
    expect(katalogyDefinicie(bezCennika)).toEqual([])
    expect(katalogyDefinicie(def)).toHaveLength(vsetky.length)
  })

  it('nové položky: cena „príklad“ – predaj = nákup × (1 + prirážka modulu), bez vlastnej prirážky, MJ cenníka, sekcia firmy', () => {
    for (const p of NAPLNENIA_VYROBKOV[kod].novePolozky ?? []) {
      expect(p.cena.druh, p.nazov).toBe('priklad')
      expect(d(p.cena.nakup).times(d(PRIRAZKY_VYROBKOV[kod]).plus(1)).eq(d(p.cena.predaj)), p.nazov).toBe(true)
      expect(p.vlastnaPrirazka, p.nazov).toBeUndefined()
      expect(['bm', 'ks', 'm2'], p.nazov).toContain(p.mj)
      expect(Object.values(CENNIK_VYROBKOV[kod]).some((x) => x.sekcia === p.sekcia), p.nazov).toBe(true)
    }
  })

  it('hraničné prípady bez chyby generátora: bez miestností (veci „Inde“), zaniknutá miestnosť, vypnutý riadok, vlastná voľba, každá dlaždica', () => {
    for (const m of [miestnostiVyrobkov(), miestnostiVyrobkov(true), [], miestnostiVyrobkov().slice(0, 3)]) {
      const stav: Record<string, StavDlazdice> = {}
      for (const dl of dlazdice(def)) {
        const v: Vyskyt = novyVyskyt(def, dl, { dlazdice: {} }, m, V, { id: `n-${dl.id}`, prvy: true })
        stav[dl.id] = { zapnuta: true, vyskyty: [dl.id === 'tapety' ? { ...v, miestnosti: m.slice(0, 2).map((x) => x.kod) } : v] }
        if (jeVec(dl) && m.length === 0) expect(v.rozmiestnenie, dl.id).toEqual({ miestnosti: {}, inde: '1' })
      }
      const g = generujModul(vstupVyrobkov(kod, prazdnyKonfigVyrobkov(kod, { dlazdice: stav }), m, def))
      expect(g.chyby).toEqual([])
      expect(g.riadky.every((r) => d(r.mnozstvo).gt(0))).toBe(true)
      expect(new Set(g.riadky.map((r) => r.konfigKluc)).size).toBe(g.riadky.length)
    }
    // vypnutý riadok, kód miestnosti, ktorý zákazka nemá, vlastná voľba bez ceny
    const vec = dlazdice(def).find(jeVec)!
    const x = { id: 'x-1', nazov: 'Výrobok podľa výkresu', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [ZNACKA_KUS], katalog: null, rozmer: null }
    const cena = vec.parametre.find((p) => p.typ === 'cena')!
    const k = prazdnyKonfigVyrobkov(kod, {
      dlazdice: { [vec.id]: { zapnuta: true, vyskyty: [vecV('a', { m9: 2 }, { [cena.id]: 'x-1' }), vecV('b', { m1: 1 }, {}, 0, { sucasti: { kus: { zapnuta: false } } })] } },
      vlastneVolby: { [`${vec.id}.${cena.id}`]: [x] },
    })
    const g = generujModul(vstupVyrobkov(kod, k, miestnostiVyrobkov(), def))
    expect(g.chyby).toEqual([])
    expect(g.vyskyty.a?.inde).toEqual({ kusy: '2', zOdobratych: '2' })
    expect(g.riadky.filter((r) => r.vyskyt === 'a').map((r) => [r.predmet, r.nakupMj, r.pevnaCena])).toEqual([['Výrobok podľa výkresu – Inde 2×', null, null]])
  })
})

describe('rýchle štarty nad šablónami firmy a nad staršou zákazkou', () => {
  it('nad šablónami (s Chodbou a Balkónom) každý štart niečo pridá a nič nepreskočí', () => {
    for (const kod of KODY_VYROBKOV) {
      const def = definiciaVyrobkov(kod)
      for (const s of def.rychleStarty) {
        const p = pridajZoStartu(def, s, prazdnyKonfigVyrobkov(kod), sablony(), V, idVyskytov('s'))
        expect(p.preskocene, `${kod}/${s.id}`).toEqual([])
        expect(p.pridane.length, `${kod}/${s.id}`).toBe(s.vyskyty.length)
      }
    }
  })

  it('štart, ktorý nemá kam (zákazka bez miestností), nepridá nič a jeho veta je z definície; štart bez vety pridá veci „Inde“', () => {
    const vety: Record<string, string | undefined> = {}
    for (const kod of KODY_VYROBKOV) {
      const def = definiciaVyrobkov(kod)
      for (const s of def.rychleStarty) {
        const p = pridajZoStartu(def, s, prazdnyKonfigVyrobkov(kod), [], V, idVyskytov('s'))
        if (s.bezMiesta !== undefined) expect(p.pridane, `${kod}/${s.id}`).toEqual([])
        vety[`${kod}/${s.id}`] = s.bezMiesta
      }
    }
    expect(vety).toEqual({
      'kamenarstvo/pracovna': 'Zákazka nemá kuchyňu.',
      'kamenarstvo/kuchynaKupelna': undefined,
      'kamenarstvo/parapety': 'Zákazka nemá okná.',
      'kovovyroba/haciky': 'Zákazka nemá chodbu ani kúpeľňu.',
      'kovovyroba/zrkadlo': 'Zákazka nemá kúpeľňu.',
      'vstavany-nabytok/linka': 'Zákazka nemá kuchyňu.',
      'vstavany-nabytok/skrine': 'Zákazka nemá spálňu ani chodbu.',
      'vstavany-nabytok/vsetko': undefined,
      'calunenie/postel': undefined,
      'calunenie/panely': undefined,
      'mobiliar/obyvacka': 'Zákazka nemá obývačku.',
      'mobiliar/jedalen': undefined,
      'mobiliar/zaclony': 'Zákazka nemá okná.',
    })
    // štart bez vety: posteľ a doprava pridané aj bez miestností (posteľ „Inde“)
    const d15 = definiciaVyrobkov('calunenie')
    const p = pridajZoStartu(d15, d15.rychleStarty[0]!, prazdnyKonfigVyrobkov('calunenie'), [], V, idVyskytov('s'))
    expect(p.konfig.dlazdice.postel?.vyskyty[0]?.rozmiestnenie).toEqual({ miestnosti: {}, inde: '1' })
  })

  it('staršia zákazka bez značky chodba: skrine pridajú šatníky, chodbová skriňa sa nepridá (vec nemá kam)', () => {
    const def = definiciaVyrobkov('vstavany-nabytok')
    const p = pridajZoStartu(def, def.rychleStarty[1]!, prazdnyKonfigVyrobkov('vstavany-nabytok'), miestnostiVyrobkov(true), V, idVyskytov('s'))
    expect(p.pridane.map((x) => x.dlazdica)).toEqual(['satnik'])
    expect(p.preskocene.map((x) => [x.dlazdica.id, x.dovod])).toEqual([['chodbova', 'bezMiesta']])
  })
})

describe('väzby na iné skupiny (§3.h)', () => {
  it('stabilné id dlaždíc 13 pre 12 a 18, kroky a odporúčania', () => {
    const d13 = definiciaVyrobkov('vstavany-nabytok')
    expect(dlazdice(d13).map((x) => x.id)).toEqual(['linka', 'satnik', 'chodbova', 'tv', 'komoda', 'toaletny', 'zastena', 'montaz'])
    expect(d13.kroky.map((k) => [k.id, k.vlastnaPraca])).toEqual([
      ['kuchyna', false],
      ['skrine', true],
      ['montaz', false],
    ])
    const d06 = definiciaVyrobkov('kamenarstvo')
    expect(d06.kroky[0]!.odporucania.map((o) => [o.dlazdica, o.zKonfiguratora?.modul, o.zKonfiguratora?.podmienka])).toEqual([
      ['pracovna', 'vstavany-nabytok', { dlazdica: 'linka' }],
      ['umyvadlova', 'zdravotechnika', { dlazdica: 'umyvadlo' }],
    ])
    // odkazy viet na iné konfigurátory (J-N5-5)
    const odkazy = KODY_VYROBKOV.flatMap((kod) => dlazdice(definiciaVyrobkov(kod)).flatMap((dl) => (dl.poznamky ?? []).flatMap((p) => (p.odkaz ? [`${dl.id} → ${p.odkaz.modul}`] : []))))
    expect(odkazy).toEqual(['zrkadlo → stavba-material', 'linka → drez-bateria-a-vybavenie-kuchyne', 'linka → kamenarstvo', 'kolajnice → stavba-praca'])
  })
})
