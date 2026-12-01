import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, Id } from '@/lib/kalkulacia/konfigurator/typy'
import type { VstupUlozeniaDoSpravy } from '@/lib/konfigurator/dynamicky/ulozenie'
import { vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definiciaK17, KATALOG_K17, snimkaK17 } from '@/lib/testy/jadro-k17'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia05 } from '@/lib/testy/podlaha'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia10 } from '@/lib/testy/svietidla'
import { definicia12 } from '@/lib/testy/drez'
import { definicia14 } from '@/lib/testy/elektrospotrebice'
import { definicia18 } from '@/lib/testy/rezia'
import { definicia07 } from '@/lib/testy/okna'
import { definicia09 } from '@/lib/testy/sanita'
import { definicia11 } from '@/lib/testy/dvere'
import { definicia17 } from '@/lib/testy/klimatizacie'
import { definiciaVyrobkov, KODY_VYROBKOV } from '@/lib/testy/vyrobky'
import { maPoliaK17 } from '@/lib/sprava/definicia/k17'
import { DlazdiceAVolby } from './DlazdiceAVolby'
import { KartyVyrobkov, PanelKarty } from './KartyVyrobkov'
import { PoskytovatelEditora, type KontextEditora } from './kontext'
import { NavrhyDlazdice } from './NavrhyDlazdice'
import { ParametreDlazdice } from './ParametreDlazdice'
import { PanelRychlehoStartu } from './RychleStarty'
import { SucastiDlazdice } from './SucastiDlazdice'
import { vetaUlozenia } from './UlozitDoSpravy'
import { ZakladDlazdice } from './ZakladDlazdice'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }), useSearchParams: () => new URLSearchParams() }))

/**
 * Editor Správy nad testovacou definíciou kola k17 (`definiciaK17` – po dlaždici na každé nové pole jadra, docs/KOLO-K17.md
 * U1 – U22): každá dlaždica sa vykreslí vo všetkých záložkách a nové polia sú ľudskou rečou na svojom mieste (plochy
 * práce, balenie, aj z dlaždíc a počet dverí, prepojenie veci s „nenavrhovať“, podľa značky a pevnými voľbami, násobok
 * číslom s náhľadom, pásma podľa plochy, „okrem“, väzba na zákazku, súčty v MJ, text do údajov, vety s odkazom, frázy,
 * zhoda počtov, „+ Výrobok z cenníka“, štart „Podľa zákazky“) – a 01 – 05 ich nevidia.
 */

const SABLONA = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))

const POLOZKY = Object.fromEntries(
  Object.entries(KATALOG_K17).map(([nazov, id]) => [id, { id, nazov: `Položka ${nazov}`, mj: 'ks', sekcia: 'Sekcia', modulKod: nazov === 'osadenieDveri' ? 'stavba-praca' : 'baterie-sanita-obklad-dlazba-radiatory', aktivna: true, nakupMj: '10', predajMj: '12', platnostOd: '2026-11-28', priklad: false }]),
)

function data(def: DefiniciaKonfiguratora): DataDefinicieSpravy {
  return {
    modulKod: def.modulKod,
    definicia: def,
    definiciaId: '17171717-1717-4717-8717-171717171717',
    revizia: 1,
    zmenene: null,
    verziaRiadku: 1,
    pouziva: 0,
    polozky: POLOZKY,
    ceny: snimkaK17(),
    jednotky: ['ks', 'm', 'm²', 'bal', 'hod'].map((z) => ({ znacka: z, nazov: z, aktivna: true })),
    sekcie: ['Sekcia'],
    sablonaMiestnosti: SABLONA,
    vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
    prirazka: '0.2',
    zdroje: [],
    ine: [
      { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() },
      { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() },
      { kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', definicia: definicia04() },
    ],
  }
}

function sEditorom(def: DefiniciaKonfiguratora, obsah: React.ReactNode): string {
  const d = data(def)
  const k: KontextEditora = { kod: def.modulKod, nazovModulu: 'Sanita', data: d, definicia: def, polozky: d.polozky, ceny: d.ceny, pridajPolozky: () => undefined, uloz: async () => ({ ok: true, varovania: [], zmeny: 0, novaRevizia: false, podoba: null }) }
  return renderToStaticMarkup(<PoskytovatelEditora hodnota={k}>{obsah}</PoskytovatelEditora>)
}

/** Všetky záložky dlaždice naraz (Základ, Parametre so všetkými rozbalenými, Súčasti, Návrhy). */
function html(def: DefiniciaKonfiguratora, dl: Dlazdica, krokId: Id): string {
  return sEditorom(
    def,
    <>
      <ZakladDlazdice dl={dl} zmen={() => undefined} def={def} krokId={krokId} onKrok={() => undefined} />
      {dl.parametre.map((p) => (
        <ParametreDlazdice key={p.id} dl={{ ...dl, parametre: [p, ...dl.parametre.filter((x) => x.id !== p.id)] }} zmen={() => undefined} sekcia="" />
      ))}
      {dl.sucasti.map((x) => (
        <SucastiDlazdice key={x.id} dl={dl} zmen={() => undefined} sekcia="" otvorena={x.id} />
      ))}
      <NavrhyDlazdice dl={dl} zmen={() => undefined} def={def} />
    </>,
  )
}

const nb = (t: string) => t.replace(/[  ]/g, ' ')
const def = definiciaK17()
const najdi = (id: string, d: DefiniciaKonfiguratora = def) => vsetkyDlazdice(d).find((m) => m.dlazdica.id === id)!

describe('editor definície – polia kola k17', () => {
  for (const { dlazdica, krok } of vsetkyDlazdice(def)) {
    it(`${dlazdica.nazov}: všetky záložky sa vykreslia s frázami a väzbou na zákazku`, () => {
      const h = html(def, dlazdica, krok.id)
      expect(h).toContain(dlazdica.nazov)
      expect(h).toContain('data-rz="frazy-dlazdice"')
      expect(h).toContain('data-rz="vazba-na-zakazku"')
    })
  }

  it('U1 + U2: výrobok z plôch práce – výber práce, „Iba plochy, kde“, karty a balenie voľby', () => {
    const { dlazdica, krok } = najdi('dlazba')
    const h = nb(html(def, dlazdica, krok.id))
    expect(h).toContain('Plochy z iného konfigurátora')
    expect(h).toContain('data-rz="plochy-prace"')
    expect(h).toContain('Iba plochy, kde')
    expect(h).toContain('data-rz="balenie-volby"')
    expect(h).toContain('Názov, balenie a cena')
    expect(h).toContain('data-rz="ako-sa-ukazu-vyskyty"')
    // prepojenie z plôch – tá istá práca, „Naraz:“ nie
    expect(h).toContain('data-rz="prepojenie"')
    expect(h).not.toContain('data-rz="navrhy-naraz"')
  })

  it('U3: odvodené z viacerých dlaždíc a počet dverí', () => {
    const s = najdi('silikon')
    expect(html(def, s.dlazdica, s.krok.id)).toContain('data-rz="aj-z-dlazdic"')
    const l = najdi('lista')
    expect(html(def, l.dlazdica, l.krok.id)).toContain('Počet dverí')
  })

  it('U4: prepojenie veci – „podľa“ bez voľby, „nenavrhovať“ a „ako ostatné“, podľa značky, pevné voľby', () => {
    const { dlazdica, krok } = najdi('umyvadlo')
    const h = html(def, dlazdica, krok.id)
    expect(h).toContain('– (voľba tam sa neberie)')
    expect(h).toContain('nič – vec bez voľby')
    expect(h).toContain('data-rz="podla-miestnosti"')
    expect(h).toContain('data-rz="pevne-volby"')
    expect(h).toContain('Navrhnuté veci dostanú')
    const v = najdi('vesiak')
    expect(html(def, v.dlazdica, v.krok.id)).toContain('data-rz="bez-parametra"')
    const sv = najdi('svietidlo')
    const hs = html(def, sv.dlazdica, sv.krok.id)
    expect(hs).toContain('podľa miestnosti, inak ako ostatné')
    expect(hs).toContain('data-rz="pravidlo-miestnosti"')
  })

  it('U6 + U7 + U16 + U17 + U18: násobok číslom s vetou, pásma, cena celého výrobku, voľby v príkaze, vzor', () => {
    const { dlazdica, krok } = najdi('klima')
    const h = nb(html(def, dlazdica, krok.id))
    expect(h).toContain('data-rz="z-parametra"')
    expect(h).toContain('2 kusy × 5 m (dĺžka trasy) = 10 m')
    expect(h).toContain('data-rz="podla-plochy"')
    expect(h).toContain('data-rz="nahlad-pasiem"')
    expect(h).toContain('data-rz="cena-pri-cipe"')
    expect(h).toContain('data-rz="v-prikaze"')
    expect(h).toContain('data-rz="okrem-miesta"')
    expect(h).toContain('data-rz="okrem-navrhu"')
    expect(h).toContain('data-rz="slova-navrhu"')
    const u = najdi('umyvadlo')
    expect(html(def, u.dlazdica, u.krok.id)).toContain('data-rz="vzor-vlastnej"')
  })

  it('U9, U13, U15: návrh do miestností s dverami, text do údajov, vety vždy a s odkazom, + Výrobok z cenníka', () => {
    const z = najdi('zarubna')
    const hz = html(def, z.dlazdica, z.krok.id)
    expect(hz).toContain('Miestnosti s dverami')
    expect(hz).toContain('Iba miestnosti so značkou (nepovinné)')
    const u = najdi('umyvadlo')
    const hu = html(def, u.dlazdica, u.krok.id)
    expect(hu).toContain('data-rz="udaj-textu"')
    expect(hu).toContain('do „Materiál / popis“ v ponuke')
    expect(hu).toContain('data-rz="odkaz-vety"')
    expect(hu).toContain('Vstavaný nábytok')
    expect(hu).toContain('data-rz="vyrobok-z-cenniku"')
    expect(hu).toContain('data-rz="predvolena-k17"')
  })

  it('U11: väzba na zákazku – obsah s vetou', () => {
    const { dlazdica, krok } = najdi('dohlad')
    const h = html(def, dlazdica, krok.id)
    expect(h).toContain('data-rz="obsah-vazby"')
    expect(h).toContain('Hodí sa, keď je v zákazke: okná (Okná – akákoľvek položka).')
    const k = najdi('koordinacia')
    expect(html(def, k.dlazdica, k.krok.id)).toContain('Hodí sa ku každej zákazke')
  })

  it('U10: karty veci – cena za kus, bez „Ráta sa do“ bez pravidla', () => {
    const { dlazdica } = najdi('svietidlo')
    const h = nb(sEditorom(def, <KartyVyrobkov dl={dlazdica} onKarta={() => undefined} />))
    expect(h).toContain('48,00 € za kus')
    expect(h).not.toContain('Neráta sa do podložky')
    const p = nb(sEditorom(def, <PanelKarty dlazdica="obklad" volba="o120" onZavri={() => undefined} />))
    expect(p).toContain('data-rz="balenie-karty"')
  })

  it('štart s vecou „ako v inom konfigurátore“ – voľba Kde, bez počtu kusov', () => {
    const d = { ...def, rychleStarty: [{ id: 'sv', nazov: 'Svietidlá podľa elektroinštalácie', ikona: 'ikona', vyskyty: [{ dlazdica: 'svietidlo', miestnosti: null, parametre: {}, mnozstvo: null, podlaPrepojenia: true as const }] }] }
    const h = sEditorom(d, <PanelRychlehoStartu id="sv" onZavri={() => undefined} />)
    expect(h).toContain('Ako v konfigurátore Elektroinštalácia')
    expect(h).toMatch(/data-rz="kde-vyskytu-veci"[^>]*>/)
    expect(h).not.toContain('data-rz="kusy-vyskytu"')
  })

  it('štart: frázy a „Podľa zákazky“ s vetou namiesto sumy', () => {
    const h = sEditorom(def, <PanelRychlehoStartu id="zakazka" onZavri={() => undefined} />)
    expect(h).toContain('data-rz="podla-zakazky"')
    expect(h).toContain('Závisí od zákazky – v náhľade sa neráta')
    expect(h).toContain('data-rz="frazy-startu"')
    expect(h).not.toContain('data-rz="vyskyty-startu"')
  })

  it('celá stránka: súčty v MJ, MJ vlastnej položky, porovnanie počtov', () => {
    const h = nb(renderToStaticMarkup(<DlazdiceAVolby data={data(def)} nazovModulu="Sanita" />))
    expect(h).toContain('data-rz="sucet-mnozstva"')
    expect(h).toContain('data-rz="mj-vlastnej"')
    expect(h).toContain('data-rz="zhody-poctov"')
    expect(h).toContain('Porovná kusy Zárubňa so súčtom riadkov Položka osadenieDveri v konfigurátore Stavba – práca.')
  })

  it('„Uložiť do Správy“ – číslo pravidla s násobkom parametrom', () => {
    const v: VstupUlozeniaDoSpravy = { druh: 'pravidlo', modul: def.modulKod, verziaId: '00000000-0000-4000-8000-000000000001', dlazdica: 'klima', sucast: 'rura', krat: '1.5', delitel: null }
    expect(nb(vetaUlozenia(v, { definicia: def, ceny: snimkaK17() }))).toBe('Rúry – 1,5 m na 1 m (dĺžka trasy): uloží sa do Správy, nové zákazky to budú rátať takto.')
  })

  it('„Uložiť do Správy“ – deliteľ súčasti s násobkom v jednotke čísla (17 žľab na trase: „žľab má 3 m“, nie „3 ks“)', () => {
    const d17 = definicia17()
    const v: VstupUlozeniaDoSpravy = { druh: 'pravidlo', modul: d17.modulKod, verziaId: '00000000-0000-4000-8000-000000000001', dlazdica: 'klima', sucast: 'zlab', krat: null, delitel: '3', rezerva: null }
    expect(nb(vetaUlozenia(v, { definicia: d17, ceny: {} }))).toBe('Žľab – žľab má 3 m: uloží sa do Správy, nové zákazky to budú rátať takto.')
  })
})

describe('01 – 05 polia kola k17 nevidia', () => {
  for (const d of [definicia01(), definicia03(), definicia04(), definicia05()]) {
    it(`${d.modulKod}: žiadne nové polia v dlaždiciach ani na stránke`, () => {
      for (const { dlazdica, krok } of vsetkyDlazdice(d)) {
        const h = html(d, dlazdica, krok.id)
        for (const rz of ['frazy-dlazdice', 'vazba-na-zakazku', 'z-parametra', 'podla-plochy', 'udaj-textu', 'okrem-miesta', 'slova-navrhu', 'cena-pri-cipe', 'v-prikaze', 'vzor-vlastnej', 'predvolena-k17', 'aj-z-dlazdic', 'odkaz-vety', 'podla-miestnosti', 'pevne-volby']) {
          expect(h, `${dlazdica.nazov}: ${rz}`).not.toContain(`data-rz="${rz}"`)
        }
        expect(h).not.toContain('Plochy z iného konfigurátora')
      }
      const s = renderToStaticMarkup(<DlazdiceAVolby data={{ ...data(d), modulKod: d.modulKod }} nazovModulu="X" />)
      for (const rz of ['sucet-mnozstva', 'mj-vlastnej', 'zhody-poctov']) expect(s).not.toContain(`data-rz="${rz}"`)
    })
  }
})

/**
 * Skutočné definície konfigurátorov 06 – 18 (zlúčené definičné balíky): každá má tvar kola k17, každá dlaždica sa
 * vykreslí vo všetkých záložkách (aj rozbalené súčasti), celá stránka Dlaždice a voľby aj panel každého rýchleho štartu.
 */
const SKUTOCNE: [string, () => DefiniciaKonfiguratora][] = [
  ['07 Okná', () => definicia07()],
  ['09 Sanita', () => definicia09()],
  ['11 Dvere', () => definicia11()],
  ['17 Klimatizácie', () => definicia17()],
  ['10 Svietidlá', definicia10],
  ['12 Drez', definicia12],
  ['14 Elektrospotrebiče', definicia14],
  ['18 Réžia', definicia18],
  ...KODY_VYROBKOV.map((k): [string, () => DefiniciaKonfiguratora] => [k, () => definiciaVyrobkov(k)]),
]

describe('skutočné definície 06 – 18 v editore', () => {
  for (const [nazov, f] of SKUTOCNE) {
    // 17 má dlaždice s 29 – 31 súčasťami, každá sa vykreslí rozbalená – pri plnej sade pomalšie
    it(`${nazov}: tvar k17, všetky dlaždice, stránka a rýchle štarty`, { timeout: 60_000 }, () => {
      const d = f()
      expect(maPoliaK17(d)).toBe(true)
      for (const { dlazdica, krok } of vsetkyDlazdice(d)) expect(html(d, dlazdica, krok.id)).toContain(dlazdica.nazov)
      const stranka = renderToStaticMarkup(<DlazdiceAVolby data={{ ...data(d), modulKod: d.modulKod }} nazovModulu={nazov} />)
      for (const k of d.kroky) expect(stranka).toContain(k.nazov)
      for (const r of d.rychleStarty) expect(sEditorom(d, <PanelRychlehoStartu id={r.id} onZavri={() => undefined} />)).toContain(r.nazov)
    })
  }
})
