/**
 * Prvky obrazovky pre schopnosti kola k17 (docs/KOLO-K17.md U1, U4, U7, U10, U11, U15, U22) nad testovacou definíciou
 * `lib/testy/jadro-k17.ts`: blok karty veci s „Kde a koľko“, blok karty z plôch práce s čipmi plôch (`aria-pressed`),
 * pás doplnenia s jedným vedľajším tlačidlom, veta podľa plochy s čipom „Zmeniť na …“ a tiché vety s odkazom na iný
 * konfigurátor. Statické vykreslenie nad kontextom s výsledkom jadra (`PrekrytieDynamicky`).
 */
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { vypocitajModul } from '@/lib/kalkulacia'
import { generujModul, modulZGenerovania, VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, ObsahZakazky, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { BEZ_01, DEFINICIA_K17_ID, definiciaK17, konfigK17, snimkaK17, vecK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import { idPodlaKluca, suhrny, zakladSum, type ZakladPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { BlokKarty } from './EditorKarty'
import { EditorVeci } from './EditorVeci'
import { PrekrytieDynamicky, type HodnotaDynamicka } from './KontextDynamicky'
import { PasDoplnenia } from './PasDoplnenia'

const D = definiciaK17()
const M = miestnostiVzoru()
const nic = () => {}
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica

/** 01: dlažba pl1 (Kúpeľňa + WC) a pl2 (Chodba). */
const zdroje01: Record<string, ZdrojPrac> = {
  'stavba-praca': {
    zapnuty: true,
    definicia: definicia01(),
    konfig: prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: true, vyskyty: [vyskytK17('pl1', { miestnosti: ['m5', 'm6'] }), vyskytK17('pl2', { miestnosti: ['m7'], parametre: { format: 'f30x30' } })] } } }),
  },
}

/** Kontext obrazovky nad voľbami (riadky modulu = generované riadky) – akcie nič nerobia. */
function hodnota(konfig: KonfigModulu, x: { zdroje?: Record<string, ZdrojPrac>; obsah?: ObsahZakazky; otvoreny?: string | null; upravy?: boolean } = {}): HodnotaDynamicka {
  const zdroje = x.zdroje ?? BEZ_01
  const gen = generujModul({ definicia: D, konfig, miestnosti: M, vypocet: { ...V }, zdroje })
  const modul = { ...modulZGenerovania(gen, '0.2', 'baterie-sanita-obklad-dlazba-radiatory'), konfig }
  const vm = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' })
  const ids = idPodlaKluca(modul.polozky)
  const sumy = zakladSum(gen, ids, vm, modul.prirazka)
  const upravy = x.upravy ?? true
  const z: ZakladPohladu = { definicia: D, konfig, miestnosti: M, vypocet: { ...V }, prirazka: '0.2', cenyDefinicie: snimkaK17(), zdroje, ...(x.obsah ? { obsah: x.obsah } : {}) }
  return {
    kod: 'baterie-sanita-obklad-dlazba-radiatory',
    data: { konfigurator: { definiciaId: DEFINICIA_K17_ID, revizia: 1, aktivna: true, cenyDefinicie: z.cenyDefinicie, polozkyDefinicie: {}, sablonaMiestnosti: [] }, admin: false, verziaId: 'v1' },
    definicia: D,
    definicie: { [DEFINICIA_K17_ID]: D },
    konfig,
    modul,
    vm,
    gen,
    ids,
    sumy,
    suhrny: suhrny(D, gen, sumy.ids, sumy.vm),
    z,
    upravy,
    interne: false,
    akcia: { definicia: D, miestnosti: M, vypocet: { ...V }, noveId: idVyskytov('n'), zdroje, ...(x.obsah ? { obsah: x.obsah } : {}) },
    prace: null,
    material: false,
    viditelne: [0, 1, 2, 3],
    zmen: () => true,
    zacatOdznova: () => true,
    oznamBezZmeny: nic,
    vykonajSOznamom: () => true,
    oznam: null,
    zmenMiestnosti: nic,
    pisanie: nic,
    hlbkaHistorie: () => 0,
    vratPisanie: nic,
    otvoreny: x.otvoreny ?? null,
    otvor: nic,
    idStlpca: () => 'stlpec',
    vlastnaForma: null,
    nastavVlastnuFormu: nic,
    ulozitDoSpravy: undefined,
  }
}

const vykresli = (h: HodnotaDynamicka, prvok: ReactNode) => renderToStaticMarkup(<PrekrytieDynamicky hodnota={h}>{prvok}</PrekrytieDynamicky>).replace(/ /g, ' ')

describe('U10 – blok karty veci', () => {
  it('otvorený blok: „Kde a koľko“ s čipmi kusov, hlavný riadok „3 ks ×“; zbalený bez kusu „zatiaľ nikde“', () => {
    const k = konfigK17({ svietidlo: [vecK17('s1', { m1: 2, m3: 1 }, 0, { parametre: { typ: 'plafon' } })] })
    const h = hodnota(k, { otvoreny: 's1' })
    const html = vykresli(h, <BlokKarty dl={dl(D, 'svietidlo')} vyskyt={k.dlazdice.svietidlo!.vyskyty[0]!} vysledok={h.gen.vyskyty.s1!} />)
    expect(html).toContain('data-rz="kde-a-kolko"')
    expect(html).not.toContain('data-rz="kam-pojde"')
    expect(html).toMatch(/data-rz="cip-kusov" data-kod="m1" data-pocet="2"/)
    expect(html).toContain('3 ks · spolu 144,00 €')
    expect(html).toMatch(/data-rz="mnozstvo-hlavneho"[^>]*>3 ks/)
    const bez = konfigK17({ svietidlo: [vecK17('s1', {}, 0, { parametre: { typ: 'plafon' } })] })
    const hb = hodnota(bez)
    const zbaleny = vykresli(hb, <BlokKarty dl={dl(D, 'svietidlo')} vyskyt={bez.dlazdice.svietidlo!.vyskyty[0]!} vysledok={hb.gen.vyskyty.s1!} />)
    expect(zbaleny).toMatch(/data-rz="mnozstvo-vyskytu"[^>]*>zatiaľ nikde</)
  })
})

describe('U1 – blok karty z plôch práce', () => {
  it('čipy plôch `aria-pressed` s m², veta rezervy s balením; bez vybranej plochy tichá veta; bez plôch pole m²', () => {
    const k = konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] })] })
    const h = hodnota(k, { zdroje: zdroje01, otvoreny: 'd1' })
    const html = vykresli(h, <BlokKarty dl={dl(D, 'dlazba')} vyskyt={k.dlazdice.dlazba!.vyskyty[0]!} vysledok={h.gen.vyskyty.d1!} />)
    expect(html).toContain('data-rz="na-ktore-plochy"')
    expect(html).toMatch(/aria-pressed="true"[^>]*data-rz="plocha" data-kod="pl1"/)
    expect(html).toMatch(/aria-pressed="false"[^>]*data-rz="plocha" data-kod="pl2"/)
    expect(html).toContain('→ 6 balení po 1,08 m² = ')
    const nic1 = konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' } })] })
    const hn = hodnota(nic1, { zdroje: zdroje01, otvoreny: 'd1' })
    const prazdny = vykresli(hn, <BlokKarty dl={dl(D, 'dlazba')} vyskyt={nic1.dlazdice.dlazba!.vyskyty[0]!} vysledok={hn.gen.vyskyty.d1!} />)
    expect(prazdny).toContain('Ťuknite na plochu zo Stavby – práca, kam Dlažba 60 × 60 pôjde.')
    expect(prazdny).not.toContain('data-rz="z-coho-sa-sklada"')
    const hv = hodnota(nic1, { zdroje: { 'stavba-praca': { zapnuty: false, definicia: definicia01(), konfig: prazdnyKonfig() } }, otvoreny: 'd1' })
    const vypnuty = vykresli(hv, <BlokKarty dl={dl(D, 'dlazba')} vyskyt={nic1.dlazdice.dlazba!.vyskyty[0]!} vysledok={hv.gen.vyskyty.d1!} />)
    expect(vypnuty).toContain('data-rz="pole-m2"')
    expect(vypnuty).toContain('je v tejto zákazke vypnutý')
  })
})

describe('U11 – pás doplnenia', () => {
  const okna: ObsahZakazky = { okna: { nazov: 'Okná', polozky: [{ predmet: 'Okno', sekcia: 'Okná' }] } }
  it('modul už niečo má a väzba platí: veta, jedno vedľajšie tlačidlo s prístupným doplnkom; prázdny modul ani bez obsahu nič', () => {
    const html = vykresli(hodnota(konfigK17({ koordinacia: [vyskytK17('ko')] }), { obsah: okna }), <PasDoplnenia />)
    expect(html).toContain('data-rz="pas-doplnenia"')
    expect(html).toContain('Podľa zákazky ešte chýba: Dohľad pri osádzaní okien (okná) · 1 hod.')
    expect(html).toMatch(/<button[^>]*data-rz="doplnit-podla-zakazky"[^>]*>.*Pridať · 42 €<span class="sr-only"> – podľa zákazky: Dohľad pri osádzaní okien · 1 hod<\/span><\/button>/)
    expect(vykresli(hodnota(konfigK17(), { obsah: okna }), <PasDoplnenia />)).toBe('')
    expect(vykresli(hodnota(konfigK17({ koordinacia: [vyskytK17('ko')] })), <PasDoplnenia />)).toBe('')
    expect(vykresli(hodnota(konfigK17({ koordinacia: [vyskytK17('ko')] }), { obsah: okna, upravy: false }), <PasDoplnenia />)).toBe('')
  })
})

describe('U7, U22, U15 – editor veci', () => {
  it('veta podľa plochy s čipom „Zmeniť na 2,5 kW“; tiché vety s odkazom na iný konfigurátor', () => {
    const k = konfigK17({ klima: [vecK17('k1', { m1: 1 })], umyvadlo: [vecK17('u1', { m5: 1 })] })
    const h = hodnota(k, { otvoreny: 'k1' })
    const klima = vykresli(h, <EditorVeci dl={dl(D, 'klima')} vyskyt={k.dlazdice.klima!.vyskyty[0]!} vysledok={h.gen.vyskyty.k1!} />)
    expect(klima).toContain('Obývačka má 21,84 m² – zvyčajne sa tam dáva 2,5 kW.')
    expect(klima).toMatch(/<button[^>]*aria-pressed="false"[^>]*data-rz="zmenit-podla-plochy"/)
    expect(klima).toContain('2 ks × 5 m (dĺžka trasy)'.replace('2 ks', '1 ks'))
    const umyvadlo = vykresli(h, <EditorVeci dl={dl(D, 'umyvadlo')} vyskyt={k.dlazdice.umyvadlo!.vyskyty[0]!} vysledok={h.gen.vyskyty.u1!} />)
    expect(umyvadlo).toContain('data-rz="poznamky-vyskytu"')
    expect(umyvadlo).toMatch(/Skrinku pod umývadlo pridáte vo vstavanom nábytku\. <a [^>]*data-rz="odkaz-poznamky"[^>]*>Vstavaný nábytok<\/a>/)
    expect(umyvadlo).toContain('data-rz="text-do-ponuky"')
  })
})
