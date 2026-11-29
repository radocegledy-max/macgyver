/**
 * Agent kola k20 / A nad testovacou databázou (docs/KOLO-K20.md §4 – B5, B6): kópia vzorovej zákazky (01 Stavba – práca
 * 51 pôvodných položiek, dlaždice definície zo seedu) a nová zákazka bez pôvodných položiek. Príkaz sa rozpozná ako
 * v paneli (`rozpoznajPrikaz` s pôvodnými položkami a položkami cenníka dlaždíc – `katalogyDlazdic`) a vykoná
 * (`odoberZPrikazu`):
 *
 * - B5: „odober / zruš / daj preč dlažbu · obklad · podlahu“ v 01 nikdy nevypne iný konfigurátor (09, 05) – ide cestou
 *   dlaždice a pôvodných položiek; „vypni dlažbu“ ostáva vypnutie 09;
 * - B6: „odober parapety“ odoberie riadok s položkou cenníka dlaždice Parapety („Demontáž parapetných dosiek“), nie
 *   „Úpravu okenných špaliet a parapetov“ (tá ostane a veta ju vymenuje); „odober oceľové zárubne“ ako doteraz;
 * - C5: stav panela (`stavAgenta`) nesie počet vypnutých skriptov – panel povie pravdu namiesto „Firma zatiaľ nemá
 *   skripty“.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { odobratVsetky } from '@/components/modul/dynamicky/PovodnePolozky'
import { stavAgenta, ulozSkript, upravSkript } from '@/lib/agent/akcie'
import { cielePrechodov } from '@/lib/agent/obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu, type Rozpoznanie } from '@/lib/agent/prikaz'
import { katalogyDlazdic, odoberZPrikazu, povodnePolozky, zmenyPrikazu, type VysledokUpravy } from '@/lib/agent/upravy'
import { nacitajAktivnyRozpocetAkJe, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { ulozDavku } from '@/lib/data/ukladanie'
import { zalozZakazku } from '@/lib/data/zakazky'
import { zatvorDb } from '@/lib/db/klient'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { konfigModulu, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { vytvorObchod } from '@/lib/store'
import { ok, pripravSpravu, type Rola } from '../data/sprava/testy'

vi.mock('next/headers', async () => (await import('@/lib/data/testy/poziadavka')).nextHeaders)

let ako: (rola: Rola) => void

beforeAll(async () => {
  ;({ ako } = await pripravSpravu())
})

afterAll(async () => {
  await zatvorDb()
})

const KOD = 'stavba-praca'

async function aktivny(): Promise<AktivnyRozpocet> {
  const a = await nacitajAktivnyRozpocetAkJe()
  if (!a) throw new Error('Aktívna zákazka nie je.')
  return a
}

/** Kontext panela v Skladaní 01 (ako `kontextPrikazu` v `AgentKontext`) a rozpoznanie príkazu. */
async function rozpoznaj(text: string): Promise<{ a: AktivnyRozpocet; r: Rozpoznanie; k: KontextAkcie; konfig: ReturnType<typeof konfigModulu>; povodne: ReturnType<typeof povodnePolozky> }> {
  const a = await aktivny()
  const definiciaId = a.aktivneDefinicie[KOD] as string
  const definicia = a.definicie[definiciaId]!
  const modul = a.rozpocet.moduly.find((m) => m.kod === KOD)!
  const konfig = konfigModulu(modul, definiciaId)
  const povodne = povodnePolozky(modul, vypocitajZakazku(a.rozpocet).moduly[KOD])
  const miestnosti = [...a.rozpocet.miestnosti].sort((x, y) => x.poradie - y.poradie)
  const kp: KontextPrikazu = {
    obrazovka: 'skladanie',
    vZakazke: true,
    skripty: [],
    konfiguratory: a.rozpocet.moduly.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.zapnuty })),
    miestnosti: [],
    ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: KOD }),
    dlazdice: dlazdicePrikazu(definicia, konfig, null, miestnosti),
    miestnostiZakazky: miestnosti.map((m) => ({ kod: m.kod, nazov: m.nazov })),
    otvoreny: KOD,
    starty: definicia.rychleStarty.map((s) => ({ id: s.id, nazov: s.nazov, frazy: s.frazy ?? [] })),
    zmeny: zmenyPrikazu(definicia, konfig),
    ...(povodne.length > 0 ? { povodne, katalogDlazdic: katalogyDlazdic(definicia) } : {}),
  }
  const k: KontextAkcie = { definicia, miestnosti: a.rozpocet.miestnosti, vypocet: a.rozpocet.vypocetMiestnosti, noveId: () => crypto.randomUUID() }
  return { a, r: rozpoznajPrikaz(text, kp), k, konfig, povodne }
}

/** Príkaz ako v paneli: rozpoznanie musí byť odobratie (nie vypnutie konfigurátora) → vykonanie nad voľbami 01. */
async function odober(text: string): Promise<{ a: AktivnyRozpocet; v: VysledokUpravy; nazov: (id: string) => string }> {
  const { a, r, k, konfig, povodne } = await rozpoznaj(text)
  if (r.druh !== 'odobrat') throw new Error(`„${text}“ nie je odobratie: ${JSON.stringify(r)}`)
  const v = odoberZPrikazu(k, konfig, r, povodne)
  return { a, v, nazov: (id) => povodne.find((p) => p.id === id)?.predmet ?? id }
}

const bezNb = (x: readonly string[]) => x.map((s) => s.replace(/[  ]/g, ' '))

describe('VZOR 01 (pôvodné položky) – B5 a B6', () => {
  beforeAll(async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K20 agent – VZOR 01' }, 'vzor'))
  })

  it('B6: „odober parapety“ → Demontáž parapetných dosiek (položka cenníka dlaždice Parapety); špalety ostanú a veta ich vymenuje', async () => {
    const { a, v, nazov } = await odober('odober parapety')
    expect(v.povodne?.map(nazov)).toEqual(['Demontáž parapetných dosiek'])
    expect(bezNb(v.vety)).toEqual(['Odobraté z pôvodných položiek: Demontáž parapetných dosiek.', 'V pôvodných položkách je aj: Úprava okenných špaliet a parapetov – upravíte ich v zozname Pôvodné položky.'])
    // tá istá operácia ako ✕ v zozname – jeden krok, Vrátiť ho vráti
    const obchod = vytvorObchod({ rozpocet: a.rozpocet, verziaRozpoctuId: a.verzia.id, verzie: a.verzieRiadkov }, { ulozit: ulozDavku })
    expect(obchod.vykonaj(odobratVsetky(KOD, (v.povodne ?? []).map((id) => ({ id }))))).toEqual({ ok: true })
    await obchod.cakajNaUlozenie()
    expect((await aktivny()).rozpocet.moduly.find((m) => m.kod === KOD)?.polozky.some((p) => p.predmet === 'Demontáž parapetných dosiek')).toBe(false)
    expect(obchod.spat().ok).toBe(true)
    await obchod.cakajNaUlozenie()
    expect((await aktivny()).rozpocet.moduly.find((m) => m.kod === KOD)?.polozky.some((p) => p.predmet === 'Demontáž parapetných dosiek')).toBe(true)
  })

  it('B6: „odober oceľové zárubne“ ako doteraz – Odstránenie oceľovej zárubne', async () => {
    const { v, nazov } = await odober('odober oceľové zárubne')
    expect(v.povodne?.map(nazov)).toEqual(['Odstránenie oceľovej zárubne'])
    expect(v.otazka).toBeNull()
  })

  it('B5: „odober dlažbu / obklad / podlahu“ (aj „zruš“, „daj preč“) nevypne 09 ani 05 – cesta dlaždice a pôvodných položiek', async () => {
    for (const text of ['odober dlažbu', 'zruš dlažbu', 'daj dlažbu preč', 'odober obklad', 'odober podlahu', 'daj preč podlahu']) {
      const { r } = await rozpoznaj(text)
      expect(r.druh, text).toBe('odobrat')
    }
    // „vypni …“ ostáva vypnutím konfigurátora (k18)
    expect((await rozpoznaj('vypni dlažbu')).r).toMatchObject({ druh: 'konfiguratory', vypnut: ['baterie-sanita-obklad-dlazba-radiatory'] })
    expect((await rozpoznaj('vypni podlahu')).r).toMatchObject({ druh: 'konfiguratory', vypnut: ['podlaha'] })
  })

  it('B5 + B6: „odober dlažbu“ odoberie pokládku dlažby (položka cenníka dlaždice Dlažba), špárovanie ostane vymenované', async () => {
    const { v, nazov } = await odober('odober dlažbu')
    expect(v.povodne?.map(nazov)).toEqual(['Pokládka dlažby 60 x 60cm'])
    expect(bezNb(v.vety)).toEqual(['Odobraté z pôvodných položiek: Pokládka dlažby 60 x 60cm.', 'V pôvodných položkách je aj: Špárovanie dlažby s rozmerom 60 x 60 cm – upravíte ich v zozname Pôvodné položky.'])
  })

  it('B5 + B6: „odober obklad“ a „odober podlahu“ – riadky s položkou cenníka dlaždice (Obklad stien, Plávajúca podlaha)', async () => {
    const obklad = await odober('odober obklad')
    expect(obklad.v.povodne?.map(obklad.nazov)).toEqual(['Montáž obkladu s rozmerom 120 x 60 cm', 'Montáž obkladu s rozmerom 30 x 30cm podložené na sieťke (5 x 15) cm'])
    expect(bezNb(obklad.v.vety)[1]).toBe(
      'V pôvodných položkách je aj: Špárovanie obkladu s rozmerom 120 x 60 cm, Špárovanie obkladu s rozmerom 30 x 30 (5 x 15) cm a Osadenie poličiek pod obklad sprch kút 1 ks – upravíte ich v zozname Pôvodné položky.',
    )
    const podlaha = await odober('odober podlahu')
    expect(podlaha.v.povodne?.map(podlaha.nazov)).toEqual(['Pokládka plávajúcej podlahy'])
    expect(bezNb(podlaha.v.vety)).toEqual(['Odobraté z pôvodných položiek: Pokládka plávajúcej podlahy.'])
  })

})

describe('nová zákazka bez pôvodných položiek – B5', () => {
  beforeAll(async () => {
    ako('rozpoctar')
    ok(await zalozZakazku({ nazov: 'K20 agent – nová' }, 'prazdna'))
  })

  it('„odober dlažbu“ v 01 bez dlažby → „V konfigurátore nie je: Dlažba.“, 09 sa nevypne; „vypni dlažbu“ vypne 09', async () => {
    const { v } = await odober('odober dlažbu')
    expect(v.vety).toEqual(['V konfigurátore nie je: Dlažba.'])
    expect(v.povodne).toBeUndefined()
    expect((await rozpoznaj('vypni dlažbu')).r).toMatchObject({ druh: 'konfiguratory', vypnut: ['baterie-sanita-obklad-dlazba-radiatory'] })
  })
})

describe('C5 – stav panela s vypnutými skriptmi', () => {
  it('vypnutý skript nie je medzi skriptmi panela, ráta sa vo `vypnuteSkripty`; po zapnutí naopak', async () => {
    ako('rozpoctar')
    const s = ok(await ulozSkript({ nazov: 'K20 agent – vypnutý', kroky: [{ druh: 'konfiguratory', kody: [KOD] }] }, 'zakazka')).skript
    const pred = ok(await stavAgenta()).stav
    expect(pred.skripty.map((x) => x.id)).toContain(s.id)
    ako('admin')
    ok(await upravSkript(s.id, { aktivny: false }))
    ako('rozpoctar')
    const vypnuty = ok(await stavAgenta()).stav
    expect(vypnuty.skripty.map((x) => x.id)).not.toContain(s.id)
    expect(vypnuty.vypnuteSkripty).toBe(pred.vypnuteSkripty + 1)
    ako('citatel')
    expect(ok(await stavAgenta()).stav).toMatchObject({ skripty: [], vypnuteSkripty: 0 })
  })
})
