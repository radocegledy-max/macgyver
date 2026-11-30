/**
 * Prvky obrazovky 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §5): karty sú `button` (pridaná s `aria-expanded`), mriežka
 * dve vedľa seba od 640 px boxu, karta bez obrázka = pokojná plôška s ikonou (žiadne drevo), obrázok položky na bielej
 * ploche; blok s rezervou (rádiá, „vlastná“ s poľom % – rovnaký prvok a kľúč počas písania, focus sa nestratí), hlavný
 * riadok s prepínačom (`role="switch"`), čipy `aria-pressed`; počítadlo prechodov od 0 s vetou návrhu; Čitateľ bez
 * ovládania. Statické vykreslenie nad kontextom s výsledkom jadra (`PrekrytieDynamicky`).
 */
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { vypocitajModul, type Rozpocet } from '@/lib/kalkulacia'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { Dlazdica, KonfigModulu, PolozkaDefinicie, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { najdiDlazdicu } from '@/lib/kalkulacia/konfigurator/volby'
import { aplikujDavku } from '@/lib/operacie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { CENNIK_05, DEFINICIA_05_ID, definicia05, doplnok05, idKatalogu05, ine01, konfig05, miestnosti05, podlaha05, prazdnyKonfig05, PRIRAZKA_05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import { idPodlaKluca, suhrny, zakladSum, type KartaPohladu, type ZakladPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { DlazdicaPrace } from './DlazdicaPrace'
import { BlokKarty, Vzorka } from './EditorKarty'
import { Karta, KartyVolieb } from './KartyVolieb'
import { PrekrytieDynamicky, type HodnotaDynamicka } from './KontextDynamicky'
import { PasPrepojenia } from './PasPrepojenia'

const DEF = definicia05()
const M = miestnosti05()
const nic = () => {}
const dl = (id: string) => najdiDlazdicu(DEF, id) as Dlazdica

const POLOZKY: Record<Uuid, PolozkaDefinicie> = Object.fromEntries(
  Object.entries(CENNIK_05).map(([nazov, p]) => [idKatalogu05(nazov), { nazov, mj: p.mj, aktivna: true, udaje: { vyrobca: 'EGGER' } }]),
)

/** Kontext obrazovky nad voľbami po kliknutí (zosúladené riadky, engine, generovanie) – akcie nič nerobia. */
function hodnota(konfig: KonfigModulu, x: Partial<HodnotaDynamicka> = {}): HodnotaDynamicka {
  const r0: Rozpocet = rozpocet05(null, M)
  r0.moduly[0]!.sekcie = [{ id: 's1', nazov: 'Materiál', poradie: 1 }]
  const v = aplikujDavku(r0, operacieKonfiguratora(r0, { [DEFINICIA_05_ID]: DEF }, { modul: 'podlaha', konfig }, idVyskytov('p'), { ceny: snimka05() }))
  if (!v.ok) throw new Error(v.chyba.sprava)
  const modul = v.rozpocet.moduly[0]!
  const vm = vypocitajModul(modul, { vymery: null, sadzbaDph: '0.23' })
  const gen = generujModul({ definicia: DEF, konfig: modul.konfig!, miestnosti: M, vypocet: { ...V }, zdroje: {} })
  const ids = idPodlaKluca(modul.polozky)
  const sumy = zakladSum(gen, ids, vm, modul.prirazka)
  const upravy = x.upravy ?? true
  const z: ZakladPohladu = { definicia: DEF, konfig: modul.konfig!, miestnosti: M, vypocet: { ...V }, prirazka: PRIRAZKA_05, cenyDefinicie: upravy ? snimka05() : null, ine: ine01() }
  return {
    kod: 'podlaha',
    data: { konfigurator: { definiciaId: DEFINICIA_05_ID, revizia: 1, aktivna: true, cenyDefinicie: z.cenyDefinicie, polozkyDefinicie: POLOZKY, sablonaMiestnosti: [] }, admin: false, verziaId: 'v1' },
    definicia: DEF,
    definicie: { [DEFINICIA_05_ID]: DEF },
    konfig: modul.konfig!,
    modul,
    vm,
    gen,
    ids,
    sumy,
    suhrny: suhrny(DEF, gen, sumy.ids, sumy.vm),
    z,
    upravy,
    interne: false,
    akcia: { definicia: DEF, miestnosti: M, vypocet: { ...V }, noveId: idVyskytov('n'), ine: ine01() },
    prace: null,
    material: false,
    viditelne: [0, 1],
    zmen: () => true,
    zacatOdznova: () => true,
    oznamBezZmeny: nic,
    vykonajSOznamom: () => true,
    oznam: null,
    zmenMiestnosti: nic,
    pisanie: nic,
    hlbkaHistorie: () => 0,
    vratPisanie: nic,
    otvoreny: null,
    otvor: nic,
    idStlpca: () => 'stlpec',
    vlastnaForma: null,
    nastavVlastnuFormu: nic,
    ulozitDoSpravy: undefined,
    ...x,
  }
}

/** Statické vykreslenie v kontexte; pevné medzery ako obyčajné (čísla a jednotky). */
const vykresli = (h: HodnotaDynamicka, prvok: ReactNode) => renderToStaticMarkup(<PrekrytieDynamicky hodnota={h}>{prvok}</PrekrytieDynamicky>).replace(/\u00a0/g, ' ')

const karta = (x: Partial<KartaPohladu> = {}): KartaPohladu => ({
  volba: 'laminat',
  nazov: 'Laminát HOME Classic',
  popis: 'EGGER · Dub Lausanne svetlý',
  cena: '21,71 € / m²',
  presne: 'Presne 21,708 € / m²',
  stitok: { text: 'z cenníka', ton: 'accent' },
  obrazok: null,
  vlastna: false,
  vyskyt: null,
  suma: null,
  ...x,
})

describe('Karta a vzorka', () => {
  it('nepridaná karta je `button` s „+“, cenou s bublinkou presnej ceny a štítkom; pokojná plôška s ikonou, nie drevo', () => {
    const h = renderToStaticMarkup(<Karta dl={dl('podlaha')} k={karta()} otvorena={false} upravy onKlik={nic} />)
    expect(h).toMatch(/^<button type="button"/)
    expect(h).toContain('data-rz="karta"')
    expect(h).toContain('data-volba="laminat"')
    expect(h).not.toContain('aria-expanded')
    expect(h).toContain('title="Presne 21,708 € / m²"')
    expect(h).toContain('>z cenníka<')
    expect(h).toContain('bg-card-2 text-ink-2')
    expect(h).not.toContain('<img')
    expect(h).not.toMatch(/gradient|#[0-9A-F]{6}/i)
  })

  it('pridaná karta: `aria-expanded`, `aria-controls` na blok, „✓“ plocha akcentom, „48,55 m² · 1 053,92 €“; Čitateľ `div`', () => {
    const k = karta({ vyskyt: 'p1', suma: '48,55 m² · 1 053,92 €' })
    const h = renderToStaticMarkup(<Karta dl={dl('podlaha')} k={k} otvorena upravy onKlik={nic} />)
    expect(h).toContain('aria-expanded="true"')
    expect(h).toContain('aria-controls="blok-p1"')
    expect(h).toContain('bg-vybrany ramik-vybrany')
    expect(h).toContain('data-rz="suma-karty"')
    expect(h).toContain('48,55 m² · 1 053,92 €')
    const cit = renderToStaticMarkup(<Karta dl={dl('podlaha')} k={k} otvorena={false} upravy={false} onKlik={nic} />)
    expect(cit).toMatch(/^<div/)
    expect(cit).not.toContain('<button')
  })

  it('obrázok položky cenníka na bielej ploche (alt prázdny – názov je vedľa)', () => {
    const h = renderToStaticMarkup(<Vzorka obrazok="abc123" vlastna={false} ikona="parkety" />)
    expect(h).toContain('src="/api/cennik/obrazok/abc123"')
    expect(h).toContain('alt=""')
    expect(h).toContain('bg-white')
    // obrázok je vpísaný absolútne – výšku plôšky dáva karta (vysoký obrázok by inak kartu natiahol)
    expect(h).toMatch(/<span class="relative block[^"]*"[^>]*><img[^>]*class="absolute inset-0 size-full object-contain"/)
  })
})

describe('KartyVolieb, pás návrhu', () => {
  it('prázdna zákazka: 3 karty a „+ Iná podlaha“, mriežka dve vedľa seba od 640 px boxu, bez blokov; pás návrhu s tlačidlom', () => {
    const h = vykresli(hodnota(prazdnyKonfig05()), <KartyVolieb dl={dl('podlaha')} />)
    expect(h.match(/data-rz="karta"/g)).toHaveLength(3)
    expect(h).toContain('data-rz="karta-ina"')
    expect(h).toContain('Ak nie je v cenníku – zadáte názov a cenu za m²')
    expect(h).toContain('@container')
    expect(h).toContain('@min-[640px]:grid-cols-2')
    expect(h).not.toContain('data-rz="pridane-karty"')
    const pas = vykresli(hodnota(prazdnyKonfig05()), <PasPrepojenia krok={DEF.kroky[0]!} />)
    expect(pas).toContain('V Stavbe – práca sa kladie plávajúca podlaha v miestnostiach Obývačka, Spálňa, Detská izba a Chodba (53,24')
    expect(pas).toContain('Laminát do tých istých miestností')
  })

  it('pridaná podlaha: karta `aria-expanded` podľa otvoreného bloku, „Pridané podlahy“ s blokom `data-vyskyt`; Čitateľ iba pridané karty bez tlačidiel', () => {
    const k = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4'])] })
    const h = vykresli(hodnota(k, { otvoreny: 'p1' }), <KartyVolieb dl={dl('podlaha')} />)
    expect(h).toMatch(/data-rz="karta"[^>]*data-volba="laminat"|aria-expanded="true"[^>]*data-rz="karta"/)
    expect(h).toContain('aria-expanded="true"')
    expect(h).toContain('Pridané podlahy')
    expect(h).toContain('data-vyskyt="p1"')
    expect(h).toContain('data-rz="editor-vyskytu"')
    const cit = vykresli(hodnota(k, { upravy: false }), <KartyVolieb dl={dl('podlaha')} />)
    expect(cit.match(/data-rz="karta"/g)).toHaveLength(1)
    expect(cit).not.toContain('<button')
    expect(cit).not.toContain('data-rz="karta-ina"')
  })
})

describe('Blok podlahy – Kam pôjde, Naraz:, rezerva, hlavný riadok', () => {
  const k = (rezerva: string) => konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4'], { parametre: { vyrobok: 'laminat', rezerva } })] })
  const blok = (rezerva: string) => {
    const h = hodnota(k(rezerva), { otvoreny: 'p1' })
    return vykresli(h, <BlokKarty dl={dl('podlaha')} vyskyt={h.konfig.dlazdice.podlaha!.vyskyty[0]!} vysledok={h.gen.vyskyty.p1!} />)
  }

  it('čipy `aria-pressed` s plochou, „Naraz:“ ako skupina, rezerva rádiá s „vlastná“, prepínač `role="switch"`, veta rezervy', () => {
    const h = blok('r5')
    expect(h).toContain('aria-expanded="true"')
    expect(h.match(/data-rz="kam-miestnost"/g)).toHaveLength(7)
    expect(h).toMatch(/aria-pressed="true"[^>]*data-rz="kam-miestnost"[^>]*data-kod="m1"/)
    expect(h).toContain('Obývačka, 21,84 m²')
    expect(h).toContain('role="group"')
    expect(h.match(/data-rz="naraz-navrh"/g)).toHaveLength(3)
    expect(h.match(/name="p1-rezerva"/g)).toHaveLength(3)
    expect(h).toContain('role="switch"')
    expect(h).toContain('data-rz="veta-rezervy"')
    expect(h).not.toContain('data-k="rezerva:p1"')
    expect(h).toContain('Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.')
  })

  it('vlastná rezerva: pole % s kľúčom `rezerva:p1` – pri písaní (8 → 8,5) ten istý prvok na tom istom mieste (focus sa nestratí)', () => {
    const a = blok('8')
    const b = blok('8.5')
    expect(a).toContain('data-k="rezerva:p1"')
    expect(a).toContain('value="8"')
    expect(b).toContain('value="8,5"')
    expect(a).toContain('checked="" value="vlastna"')
    // štruktúra sa nemení – líši sa iba hodnota poľa a čísla výpočtu (React zachová prvok aj focus)
    const kostra = (x: string) => x.replace(/value="[^"]*"/g, '').replace(/[\d  ,.]+/g, '#')
    expect(kostra(a)).toBe(kostra(b))
  })
})

describe('Počítadlo prechodových líšt s návrhom', () => {
  const sNavrhom = (prechod: ReturnType<typeof doplnok05>, podlahy = [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4']), podlaha05('p2', 'vinyl', ['m2', 'm7'])]) => {
    const h = hodnota(konfig05({ podlaha: podlahy, prechod: [prechod] }))
    return vykresli(h, <DlazdicaPrace dl={dl('prechod')} vlastna={null} />)
  }

  it('návrh 4: „−“ a „+“, pole 4, veta „Návrh: 4 – …“, položka a päta; hlavička „4 ks · 122,10 €“', () => {
    const h = sNavrhom(doplnok05('d3'))
    expect(h).toContain('aria-label="O kus menej – Prechodové lišty"')
    expect(h).toContain('value="4"')
    expect(h).toContain('Návrh: 4 – o jednu menej než miestností s novou podlahou')
    expect(h).toContain('4 ks · 122,10 €')
    expect(h).toContain('data-rz="polozka-doplnku"')
    expect(h).toContain('data-rz="pata-dlazdice"')
  })

  it('upravené 5: štítok „upravené“, „návrh 4“, „podľa návrhu“; jedna miestnosť: návrh 0, „−“ vypnuté, bez päty', () => {
    const u = sNavrhom(doplnok05('d3', { vlastne: '5' }))
    expect(u).toContain('>upravené<')
    expect(u).toContain('návrh 4')
    expect(u).toContain('podľa návrhu')
    const jedna = sNavrhom(doplnok05('d3'), [podlaha05('p1', 'drevena', ['m1'])])
    expect(jedna).toContain('Jedna miestnosť – prechodová lišta zvyčajne netreba.')
    expect(jedna).toMatch(/disabled=""[^>]*data-rz="kus-menej"|data-rz="kus-menej"[^>]*disabled=""/)
    expect(jedna).not.toContain('data-rz="pata-dlazdice"')
    expect(jedna).toContain('zatiaľ 0 ks')
  })
})
