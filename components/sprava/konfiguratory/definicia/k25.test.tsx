import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCislo } from '@/lib/kalkulacia/konfigurator/typy'
import type { RiadokSpotreby } from '@/lib/sprava/definicia/formular'
import { nastavVykonNaM3 } from '@/lib/sprava/definicia/k25'
import { miestoDlazdice, nahradDlazdicu } from '@/lib/sprava/definicia/upravy'
import { definiciaK25Kurenie, definiciaK25Material, definiciaK25Prace, snimkaK25 } from '@/lib/testy/jadro-k25'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { DlazdiceAVolby } from './DlazdiceAVolby'
import { FormularSpotreby } from './FormularSpotreby'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { ParametreDlazdice } from './ParametreDlazdice'
import { CisloSRozsahom, NavrhyCisla } from './PoliaK25'
import { SucastiDlazdice } from './SucastiDlazdice'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams() }))

/**
 * Editor definície – kolo k25 (balík B2, docs/KOLO-K25.md R3 – R8): násobok „Podľa čísla pri práci“ s vetou, „V rozpočte“,
 * raster v mm s náhľadom na miestnosti 5 × 4 m a „vychádza X € na m²“, číselný parameter s rozsahom a návrhmi, pásma
 * podľa plochy / objemu / výkonu pri každej veci, polia jadra pod „Ďalšie možnosti“ pri každej dlaždici, cena z cenníka
 * dodávateľa bez predvoľby a potrebný výkon na m³.
 */

const SABLONA = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))
const nb = (t: string) => t.replace(/[  ]/g, ' ')

function data(def: DefiniciaKonfiguratora): DataDefinicieSpravy {
  return {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '25252525-2525-4525-8525-252525252525',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: {},
    ceny: snimkaK25(),
    jednotky: ['ks', 'm', 'bm', 'm²', 'kg', 'vrece', 'bal', 'rol', 'platňa'].map((z) => ({ znacka: z, nazov: z, aktivna: true })),
    sekcie: ['Materiál'],
    sablonaMiestnosti: SABLONA,
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: '0.1',
    zdroje: [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definiciaK25Prace() }],
    ine: [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definiciaK25Prace() }],
  }
}

function html(def: DefiniciaKonfiguratora, obsah: React.ReactNode): string {
  const d = data(def)
  const k: KontextEditora = { kod: def.modulKod, nazovModulu: 'X', data: d, definicia: def, polozky: {}, ceny: d.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
  return nb(renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{obsah}</PoskytovatelEditora>))
}

const prace = definiciaK25Prace()
const material = definiciaK25Material()
const kurenie = definiciaK25Kurenie()
const dl = (def: DefiniciaKonfiguratora, id: string): Dlazdica => miestoDlazdice(def, id)!.dlazdica
const riadok = (d: Dlazdica, id: string) => d.sucasti.find((s) => s.id === id) as RiadokSpotreby
const formular = (skupina: string, r: string, praca: string) => {
  const d = dl(material, skupina)
  return html(material, <FormularSpotreby dl={d} s={riadok(d, r)} praca={dl(prace, praca)} zmen={() => undefined} zmenDlazdicu={() => undefined} />)
}

describe('formulár spotreby (R4 – R6)', () => {
  it('násobok „Podľa čísla pri práci“: parameter práce s jednotkou a veta „20 kg na m² × hrúbka (cm)“', () => {
    const h = formular('mat-poter', 'estrich', 'poter')
    expect(h).toContain('<option value="cisloPrace" selected="">Podľa čísla pri práci</option>')
    expect(h).toMatch(/<option value="hrubka" selected="">Hrúbka \(cm\)<\/option>/)
    expect(h).toMatch(/data-rz="veta-nasobku-cisla"[^>]*>20 kg na m² × hrúbka \(cm\)</)
    // náhľad s cenami jadra: vrecia, „vychádza“ a „podľa spotreby … pri 1 cm“
    expect(h).toContain('1 000 kg + 10 % rezerva → ')
    // cena pod vetou (veta ostáva tá istá ako v zákazke)
    expect(h).toMatch(/data-rz="cena-nahladu">vychádza 14,52 € na m² · podľa spotreby 2,64 € na m² pri 1 cm</)
  })

  it('práca bez číselného parametra: tretia možnosť sa neponúkne', () => {
    const h = formular('mat-sdk', 'platne', 'sdk')
    expect(h).not.toContain('Podľa čísla pri práci')
  })

  it('raster: smer, rozostup a odstup v mm, pri závesoch rozostup bodov; náhľad na miestnosti 5 × 4 m', () => {
    const h = formular('mat-sdk', 'cd-hlavne', 'sdk')
    expect(h).toContain('<option value="r:dlzka" selected="">Rady profilov – metre radov</option>')
    expect(h).toContain('<option value="dlhsia" selected="">dlhšej strany miestnosti</option>')
    expect(h).toMatch(/data-rz="rozostup-rastra"[^>]*value="500"/)
    expect(h).toMatch(/data-rz="od-steny-rastra"[^>]*value="100"/)
    expect(h).not.toContain('data-rz="rozostup-bodov"')
    expect(h).toContain('Miestnosť 5 × 4 m: 9 radov po 500 mm × 5 m = 45 m → </span><strong class="font-bold text-ink">12 ks po 4 m</strong><span> = 48 bm</span>')
    expect(h).toContain('Náhľad je na miestnosti 5 × 4 m.')
    const z = formular('mat-sdk', 'zavesy', 'sdk')
    expect(z).toMatch(/data-rz="rozostup-bodov"[^>]*value="800"/)
    expect(z).toContain('7 radov po 800 mm, závesy po 800 mm → </span><strong class="font-bold text-ink">42 ks</strong>')
  })

  it('„V rozpočte“: v baleniach (dnešné) alebo v jednotke spotreby – iba s balením', () => {
    const ud = formular('mat-sdk', 'ud', 'sdk')
    expect(ud).toContain('<option value="jednotke" selected="">v jednotke spotreby (m)</option>')
    expect(ud).toContain('Riadok bude v m z celých balení')
    const estrich = formular('mat-poter', 'estrich', 'poter')
    expect(estrich).toContain('<option value="baleniach" selected="">v baleniach (vrecia)</option>')
    expect(formular('mat-sdk', 'zavesy', 'sdk')).not.toContain('data-rz="riadok-v"')
  })
})

describe('číselný parameter dlaždice (R5)', () => {
  const hrubka = dl(prace, 'poter').parametre[0] as ParameterCislo

  it('Najmenej · Najviac · Predvolená, veta pri poli a návrhy; nič predoznačené', () => {
    const h = html(prace, <CisloSRozsahom p={hrubka} zmen={() => undefined} />)
    expect(h).toMatch(/data-rz="najmenej"[^>]*value="3"/)
    expect(h).toMatch(/data-rz="najviac"[^>]*value="8"/)
    expect(h).toMatch(/data-rz="predvolena-cisla"[^>]*value="5"/)
    expect(h).toContain('Rozpočtár uvidí pri poli „3 – 8 cm“.')
    expect(h).toContain('Návrhy pri poli (0)')
    expect(h).not.toContain('data-rz="chyba-rozsahu"')
    const bez = html(prace, <CisloSRozsahom p={{ ...hrubka, min: undefined, max: undefined }} zmen={() => undefined} />)
    expect(bez).toMatch(/data-rz="najmenej"[^>]*value=""/)
    expect(bez).toContain('Bez rozsahu rozpočtár napíše akékoľvek číslo.')
  })

  it('overenie ľudskou rečou pri poli a pri čipe', () => {
    const h = html(prace, <CisloSRozsahom p={{ ...hrubka, predvolene: '10', navrhy: [{ hodnota: '12', popis: 'hrubý' }] }} zmen={() => undefined} />)
    expect(h).toMatch(/data-rz="chyba-rozsahu"[^>]*>Predvolená 10 cm je mimo 3 – 8 cm\.</)
    expect(h).toContain('hrubý 12 cm')
    expect(h).toContain('Návrh 12 cm je mimo 3 – 8 cm.')
    expect(h).toContain('aria-label="Odobrať návrh hrubý 12"')
  })

  it('v paneli: parameter Číslo sa vykreslí s rozsahom (záložka Parametre)', () => {
    const h = html(prace, <ParametreDlazdice dl={dl(prace, 'poter')} zmen={() => undefined} sekcia="Podlahy" />)
    expect(h).toContain('data-rz="cislo-s-rozsahom"')
    expect(h).toContain('Číslo v cm · 3 – 8 cm')
  })

  it('návrhy: plný zoznam (10) už nepridá ďalší', () => {
    const navrhy = Array.from({ length: 10 }, (_, i) => ({ hodnota: String(i + 1), popis: `n${i}` }))
    const h = html(prace, <NavrhyCisla navrhy={navrhy} jednotka="cm" onZmen={() => undefined} />)
    expect(h).toContain('Návrhy pri poli (10)')
    expect(h).not.toContain('data-rz="pridat-navrh"')
  })
})

describe('pásma pri veci (R7, R8)', () => {
  it('vec s pásmami výkonu: „Navrhnúť typ podľa“ = potrebného výkonu, jednotka W, veta o W na m³ a náhľad', () => {
    const h = html(kurenie, <ParametreDlazdice dl={dl(kurenie, 'radiator')} zmen={() => undefined} sekcia="Kúrenie" />)
    expect(h).toContain('<option value="vykon" selected="">potrebného výkonu miestnosti (W)</option>')
    expect(h).toContain('Potrebný výkon = objem miestnosti (podlaha × výška) × <strong class="font-bold text-ink">40 W na m³</strong>.')
    expect(h).toContain('Obývačka 52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400')
    expect(h).toContain('>W<')
  })

  it('vec bez pásiem v 03: pásma pod „Ďalšie možnosti“ (zbalené) – doteraz ich editor skrýval', () => {
    const d03 = definicia03()
    const umyvadlo = miestoDlazdice(d03, 'umyvadlo')!.dlazdica
    const h = html(d03, <ParametreDlazdice dl={umyvadlo} zmen={() => undefined} sekcia="Montáž" />)
    expect(h).toContain('data-rz="dalsie-moznosti-parametra"')
    expect(h).toContain('navrhnúť typ podľa plochy, objemu alebo výkonu miestnosti')
    expect(h).not.toContain('data-rz="podla-plochy"')
  })

  it('pásma výkonu bez W na m³ v definícii: náhľad s predvolenými 40 W a veta, že sa uloží s dlaždicou', () => {
    const bez = nastavVykonNaM3(kurenie, false)
    const h = html(bez, <ParametreDlazdice dl={dl(bez, 'radiator')} zmen={() => undefined} sekcia="Kúrenie" />)
    expect(h).toContain('(predvolené – uloží sa s dlaždicou)')
  })
})

describe('polia jadra pri každej dlaždici – „Ďalšie možnosti“ (R8)', () => {
  it('01 dlaždica z miestností: počet na jednotku, rezerva a balenie, iba pri voľbe – zbalené pri súčasti', () => {
    const d01 = definicia01()
    const obklad = miestoDlazdice(d01, 'obklad')!.dlazdica
    const s = obklad.sucasti[0]!
    const h = html(d01, <SucastiDlazdice dl={obklad} zmen={() => undefined} sekcia="Obklady" otvorena={s.id} />)
    expect(h).toContain('data-rz="dalsie-moznosti-sucasti"')
    expect(h).toMatch(/Ďalšie možnosti<span[^>]*>počet na jednotku · rezerva a balenie · iba pri voľbe<\/span>/)
    // súčasť bez pravidla „ako hlavné“ (maľba – časť plochy): iba „Iba pri voľbe“
    const malba = miestoDlazdice(d01, 'malba')!.dlazdica
    const m = nb(html(d01, <SucastiDlazdice dl={malba} zmen={() => undefined} sekcia="Maľovanie" otvorena={malba.sucasti[0]!.id} />))
    expect(m).toMatch(/Ďalšie možnosti<span[^>]*>iba pri voľbe<\/span>/)
    // zbalené: polia sa nevykreslia, kým ich Admin neotvorí
    expect(h).not.toContain('data-rz="rezerva-a-dlzka"')
  })

  it('rozpísaná hodnota pole nepresunie: počet na jednotku a pásma ostanú pod „Ďalšie možnosti“ až do uloženia', () => {
    const d01 = definicia01()
    const obklad = miestoDlazdice(d01, 'obklad')!.dlazdica
    const s = obklad.sucasti[0]!
    const rozpisana = { ...obklad, sucasti: [{ ...s, mnozstvo: { druh: 'hlavne' as const, krat: '2' } }, ...obklad.sucasti.slice(1)] }
    const h = html(d01, <SucastiDlazdice dl={rozpisana} zmen={() => undefined} sekcia="Obklady" otvorena={s.id} />)
    expect(h).toMatch(/Ďalšie možnosti<span[^>]*>počet na jednotku · rezerva a balenie · iba pri voľbe<\/span>/)
    expect(h).not.toContain('Násobok hlavného množstva')
    const d03 = definicia03()
    const umyvadlo = miestoDlazdice(d03, 'umyvadlo')!.dlazdica
    const bat = umyvadlo.parametre[0] as Extract<Dlazdica['parametre'][number], { typ: 'info' }>
    const sPasmami = { ...umyvadlo, parametre: [{ ...bat, podlaPlochy: { velicina: 'objem' as const, pasma: [{ do: null, volba: bat.volby[0]!.id }] } }] }
    const p = html(d03, <ParametreDlazdice dl={sPasmami} zmen={() => undefined} sekcia="Montáž" />)
    expect(p).toMatch(/data-rz="dalsie-moznosti-parametra" data-otvorene="true"/)
    expect(p).toContain('<option value="objem" selected="">objemu miestnosti (m³)</option>')
  })

  it('materiál k práci: riadok „ako práca“ má pod „Ďalšie možnosti“ počet na jednotku práce', () => {
    const mat = dl(material, 'mat-poter')
    const r = { ...mat.sucasti[0]!, id: 'paska', nazov: 'Páska', mnozstvo: { druh: 'hlavne' as const } }
    const sk = { ...mat, sucasti: [r] }
    const h = html(nahradDlazdicu(material, sk), <SucastiDlazdice dl={sk} zmen={() => undefined} sekcia="Materiál" />)
    expect(h).toContain('Riadky materiálu (1)')
  })
})

describe('nastavenia konfigurátora (R3, R7)', () => {
  const stranka = (def: DefiniciaKonfiguratora) => nb(renderToStaticMarkup(<DlazdiceAVolby data={data(def)} nazovModulu="X" />))

  it('cena z cenníka dodávateľa: bez predvoľby, veta o dnešnom správaní a príklady; zvolená = označená', () => {
    const bez = stranka(definicia01())
    expect(bez).toContain('data-rz="cena-z-cennika"')
    expect(bez).not.toMatch(/name="cena-z-cennika"[^>]*checked=""/)
    expect(bez).toContain('Kým nevyberiete, platí prvé – predávam za cenníkovú cenu a zarábam rabat')
    expect(bez).toContain('cenník 4,10 € · rabat 10 % → naša 3,69 € → predaj 4,06 € pri prirážke 10 %')
    const nakup = stranka(material)
    expect(nakup).toMatch(/data-rz="cena-z-cennika-nakup"><input[^>]*checked=""/)
    expect(nakup).not.toMatch(/data-rz="cena-z-cennika-predaj"><input[^>]*checked=""/)
    expect(nakup).not.toContain('data-rz="cena-z-cennika-bez-volby"')
  })

  it('potrebný výkon na m³: box pri pásmach výkonu, inak pod „Ďalšie možnosti“', () => {
    const k = stranka(kurenie)
    expect(k).toContain('data-rz="potrebny-vykon"')
    expect(k).toContain('Predvolené v zákazke: 40 W na m³ · novostavba 25 · zateplený 35 · nezateplený 45.')
    expect(k).toContain('Používajú ho pásma výkonu pri: <strong class="font-bold text-ink">Radiátor</strong>.')
    const z01 = stranka(definicia01())
    expect(z01).toContain('data-rz="dalsie-moznosti-konfiguratora"')
    expect(z01).not.toContain('data-rz="potrebny-vykon"')
  })
})
