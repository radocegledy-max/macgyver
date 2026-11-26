import { expect, type Locator, type Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { pouzivatel } from '../../lib/db/schema/auth.ts'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from '../../lib/data/jadro/definicie.ts'
import { nacitajVerziuVTransakcii } from '../../lib/data/jadro/riadky.ts'
import { ulozDavkuDb } from '../../lib/data/jadro/ukladanie.ts'
import { poslednaVerzia } from '../../lib/data/jadro/zakazky.ts'
import { zdrojeGenerovania } from '../../lib/kalkulacia/konfigurator/praca.ts'
import { konfigZRychlehoStartu, najdiDlazdicu, novyVyskyt } from '../../lib/kalkulacia/konfigurator/volby.ts'
import { katalogyDefinicie } from '../../lib/konfigurator/dynamicky/definicia.ts'
import { operacieKonfiguratora } from '../../lib/konfigurator/dynamicky/zosuladenie.ts'
import { dotknuteEntity, type Davka } from '../../lib/operacie/index.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami } from './k7.ts'
import { rozpocetZakazky } from './plan.ts'
import { POUZIVATELIA_E2E } from './stav.ts'

/**
 * Príprava E2E kola k13 (`e2e/k13-skladanie-material.spec.ts`) – konfigurátor 02 Stavba – materiál:
 *
 * ```ts
 * const id = await zalozZakazku0102(nazovZakazky('K13 materiál', testInfo))   // 7 miestností, 01 aj 02 zapnuté
 * await nastavPrace01(id)                                                    // 01 Kompletná rekonštrukcia + murovaná priečka 10 cm
 * ```
 *
 * Voľby sa ukladajú tou istou cestou ako z rozhrania (`nastavVolbyModulu`: zosúladenie, strážca, audit). Lokátory
 * obrazovky 02 podľa `data-rz` (komponenty `components/modul/dynamicky`).
 */

/** Prázdna zákazka so 7 miestnosťami ukážky a zapnutými konfigurátormi 01 a 02 (moduly bez volieb). */
export function zalozZakazku0102(nazov: string): Promise<string> {
  return zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, ['stavba-praca', 'stavba-material'])
}

/** Práce 01: rýchly štart „Kompletná rekonštrukcia bytu“ a jedna murovaná priečka 10 cm (3,5 × 2,6 m). */
export async function nastavPrace01(zakazkaId: string): Promise<void> {
  await nastavVolbyModulu(zakazkaId, 'stavba-praca', (konfig, { definicia, rozpocet, noveId }) => {
    const start = definicia.rychleStarty.find((s) => s.id === 'kompletna')
    const priecky = najdiDlazdicu(definicia, 'novePriecky')
    if (!start || !priecky) throw new Error('Definícia 01 nemá Kompletnú rekonštrukciu alebo Nové priečky.')
    const k = konfigZRychlehoStartu(definicia, start, konfig, rozpocet.miestnosti, rozpocet.vypocetMiestnosti, noveId)
    const v = novyVyskyt(definicia, priecky, k, rozpocet.miestnosti, rozpocet.vypocetMiestnosti, { id: noveId(), prvy: true })
    return { ...k, dlazdice: { ...k.dlazdice, novePriecky: { zapnuta: true, vyskyty: [{ ...v, parametre: { ...v.parametre, mat: 'mur', hr: 'h10' }, rozmer: { dlzka: '3.5', vyska: '2.6' } }] } } }
  })
}

/**
 * Rýchly štart 02 (`vsetko`, `hmoty`) so stavom zdroja 01 – ako klik v rozhraní (`nastavVolbyModulu` z kola k7 načíta
 * iba definíciu nastavovaného modulu, materiál by nevidel práce). Uloží úplnú dávku cez `ulozDavkuDb` v mene admina E2E.
 */
export async function rychlyStart02(zakazkaId: string, start: string): Promise<void> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k13' })
  try {
    const [u] = await databaza.select({ id: pouzivatel.id }).from(pouzivatel).where(eq(pouzivatel.email, POUZIVATELIA_E2E.admin.email))
    if (!u) throw new Error('Používateľ E2E admin v databáze nie je.')
    const p = await databaza.transaction(async (tx) => {
      const verzia = await poslednaVerzia(tx, zakazkaId)
      if (!verzia) throw new Error('Zákazka nemá verziu.')
      const stav = await nacitajVerziuVTransakcii(tx, verzia.id)
      if (!stav) throw new Error('Verzia neexistuje.')
      const aktivne = await aktivneDefinicieDb(tx, ['stavba-material'])
      const m02 = stav.rozpocet.moduly.find((m) => m.kod === 'stavba-material')
      const id02 = m02?.konfig?.definiciaId ?? aktivne['stavba-material']
      if (!id02) throw new Error('Konfigurátor 02 nemá definíciu.')
      const id01 = stav.rozpocet.moduly.find((m) => m.kod === 'stavba-praca')?.konfig?.definiciaId
      const definicie = await nacitajDefinicie(tx, [id02, ...(id01 ? [id01] : [])])
      const definicia = definicie[id02]
      if (!definicia) throw new Error('Definícia 02 neexistuje.')
      const { ceny } = await cenyKatalogovDb(tx, katalogyDefinicie(definicia))
      return { stav, definicie, definicia, id02, konfig: m02?.konfig ?? null, ceny }
    })
    const s = p.definicia.rychleStarty.find((x) => x.id === start)
    if (!s) throw new Error(`Rýchly štart „${start}“ v definícii 02 nie je.`)
    const konfig = p.konfig ?? { definiciaId: p.id02, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const zdroje = zdrojeGenerovania(p.stav.rozpocet, p.definicie, p.definicia)
    const novy = konfigZRychlehoStartu(p.definicia, s, konfig, p.stav.rozpocet.miestnosti, p.stav.rozpocet.vypocetMiestnosti, randomUUID, zdroje)
    const operacie = operacieKonfiguratora(p.stav.rozpocet, p.definicie, { modul: 'stavba-material', konfig: novy }, randomUUID, { ceny: p.ceny })
    const ocakavaneVerzie = Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, p.stav.verzieRiadkov[k] ?? null]))
    const davka: Davka = { id: randomUUID(), verziaRozpoctuId: p.stav.verzia.id, operacie, ocakavaneVerzie, zdroj: 'rucne', spatZnova: null, navrhId: null }
    const v = await ulozDavkuDb(databaza, davka, u.id)
    if (!v.ok) throw new Error(`Voľby 02 sa neuložili: ${'sprava' in v ? v.sprava : v.dovod}`)
  } finally {
    await databaza.$client.end()
  }
}

/** Uložené voľby modulu (null = bez volieb). */
export async function volbyModulu(zakazkaId: string, kod: string) {
  return (await rozpocetZakazky(zakazkaId)).moduly.find((m) => m.kod === kod)?.konfig ?? null
}

/** Uložené generované riadky modulu (predmet, množstvo) v poradí. */
export async function riadkyModulu(zakazkaId: string, kod: string): Promise<{ predmet: string; mnozstvo: string | null; konfigKluc: string | null }[]> {
  const m = (await rozpocetZakazky(zakazkaId)).moduly.find((x) => x.kod === kod)
  return (m?.polozky ?? []).map((p) => ({ predmet: p.predmet, mnozstvo: p.mnozstvo, konfigKluc: p.konfigKluc }))
}

/** Pás „Práce zo Stavby – práca“. */
export function pasPrac(page: Page): Locator {
  return page.locator('[data-rz="pas-prac"]')
}

/** Riadok materiálu v skupine podľa id súčasti. */
export function riadokMaterialu(skupina: Locator, sucast: string): Locator {
  return skupina.locator(`[data-rz="riadok-materialu"][data-sucast="${sucast}"]`)
}

/** Názvy (predmet riadku → položka) zapnutých riadkov skupiny v poradí. */
export async function sucastiSkupiny(skupina: Locator): Promise<string[]> {
  return skupina.locator('[data-rz="riadok-materialu"]').evaluateAll((r) => r.map((x) => x.getAttribute('data-sucast') ?? x.getAttribute('data-vlastny') ?? ''))
}

/** Počet balení v riadku („10 vriec ×“ → 10). */
export async function pocetVRiadku(riadok: Locator): Promise<number> {
  const t = (await riadok.locator('[data-rz="cena-riadku"]').innerText()).replace(/[\s  ]+/g, ' ')
  const m = /^(\d+)/.exec(t.trim())
  if (!m) throw new Error(`Riadok bez počtu: ${t}`)
  return Number(m[1])
}

/** Otvorí skladanie 02 (krok od 1) a počká na nové ovládanie. */
export async function cakajNaMaterial(page: Page): Promise<void> {
  await expect(page.locator('[data-rz="konfigurator"][data-modul="stavba-material"][data-ovladanie="dynamicke"][data-pripravene]')).toBeVisible()
}
