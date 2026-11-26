import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { dnesnyDatum } from '../../lib/cennik/cena.ts'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from '../../lib/data/jadro/definicie.ts'
import { nacitajVerziuVTransakcii } from '../../lib/data/jadro/riadky.ts'
import { ulozDavkuDb } from '../../lib/data/jadro/ukladanie.ts'
import { poslednaVerzia } from '../../lib/data/jadro/zakazky.ts'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { pouzivatel } from '../../lib/db/schema/auth.ts'
import { katalogCena } from '../../lib/db/schema/katalog.ts'
import type { Rozpocet } from '../../lib/kalkulacia/index.ts'
import { zdrojeDefinicie, zdrojeGenerovania } from '../../lib/kalkulacia/konfigurator/praca.ts'
import type { DefiniciaKonfiguratora, KonfigModulu } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { konfigZRychlehoStartu } from '../../lib/kalkulacia/konfigurator/volby.ts'
import { katalogyDefinicie } from '../../lib/konfigurator/dynamicky/definicia.ts'
import { operacieKonfiguratora } from '../../lib/konfigurator/dynamicky/zosuladenie.ts'
import { dotknuteEntity, type Davka } from '../../lib/operacie/index.ts'
import { rozpocetZakazky } from './plan.ts'
import { POUZIVATELIA_E2E } from './stav.ts'

/**
 * Príprava E2E kola k13 / B3 – integrácie konfigurátora 02 Stavba – materiál (`e2e/k13-integracie.spec.ts`,
 * `e2e/k7-cela-cesta.spec.ts`), priamo v testovacej DB:
 *
 * ```ts
 * const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, ['stavba-praca', 'stavba-material'])  // k7
 * await nastavVolby(id, 'stavba-praca', 'kompletna')        // 01: rýchly štart (riadky 01 aj 02 v jednej dávke)
 * await nastavVolby(id, 'stavba-material', 'vsetko')        // 02: „Materiál ku všetkým prácam“ nad prácami 01
 * const zmaz = await skutocneCenyPrikladov(id, 'stavba-praca')   // ceny „príklad“ → skutočné (rovnaká suma)
 * ```
 *
 * Voľby sa ukladajú ako jedno kliknutie v rozhraní: `operacieKonfiguratora` so všetkými definíciami zákazky (zmena 01
 * zosúladí aj 02) a `ulozDavkuDb` (strážca, audit) v mene admina E2E. Na rozdiel od `nastavVolbyModulu` (k7) sa
 * načítajú definície všetkých modulov s voľbami aj aktívne 01 a 02 – závislý modul potrebuje revíziu zdroja.
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k13' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Kódy oboch konfigurátorov stavby (zdroj a závislý). */
export const STAVBA = ['stavba-praca', 'stavba-material'] as const

/**
 * Zmení voľby dynamického konfigurátora `kod` (id rýchleho štartu – pri 02 nad prácami zákazky – alebo funkcia nad
 * voľbami) a uloží úplnú dávku. Vráti počet operácií dávky.
 */
export async function nastavVolby(
  zakazkaId: string,
  kod: string,
  akcia: string | ((konfig: KonfigModulu, definicia: DefiniciaKonfiguratora) => KonfigModulu),
): Promise<number> {
  return sDatabazou(async (databaza) => {
    const [u] = await databaza.select({ id: pouzivatel.id }).from(pouzivatel).where(eq(pouzivatel.email, POUZIVATELIA_E2E.admin.email))
    if (!u) throw new Error('Používateľ E2E admin v databáze nie je (globálna príprava).')
    const p = await databaza.transaction(async (tx) => {
      const verzia = await poslednaVerzia(tx, zakazkaId)
      if (!verzia) throw new Error('Zákazka nemá verziu.')
      const stav = await nacitajVerziuVTransakcii(tx, verzia.id)
      if (!stav) throw new Error('Verzia neexistuje.')
      const aktivne = await aktivneDefinicieDb(tx, [...STAVBA])
      const modul = stav.rozpocet.moduly.find((m) => m.kod === kod)
      if (!modul) throw new Error(`Modul ${kod} vo verzii nie je.`)
      const definiciaId = modul.konfig?.definiciaId ?? aktivne[kod]
      if (!definiciaId) throw new Error(`Konfigurátor ${kod} nemá definíciu (seed naplnSpravu).`)
      const ids = [...new Set([...stav.rozpocet.moduly.flatMap((m) => (m.konfig ? [m.konfig.definiciaId] : [])), ...Object.values(aktivne)])]
      const definicie = await nacitajDefinicie(tx, ids)
      const definicia = definicie[definiciaId]
      if (!definicia) throw new Error(`Definícia ${definiciaId} neexistuje.`)
      const { ceny } = await cenyKatalogovDb(tx, katalogyDefinicie(definicia))
      return { stav, modul, definiciaId, definicie, definicia, ceny }
    })
    const { stav, modul, definiciaId, definicie, definicia, ceny } = p
    const konfig: KonfigModulu = modul.konfig ?? { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    let novy: KonfigModulu
    if (typeof akcia === 'string') {
      const start = definicia.rychleStarty.find((s) => s.id === akcia)
      if (!start) throw new Error(`Rýchly štart „${akcia}“ v definícii nie je.`)
      const zdroje = zdrojeDefinicie(definicia).length > 0 ? zdrojeGenerovania(stav.rozpocet, definicie, definicia) : undefined
      novy = konfigZRychlehoStartu(definicia, start, konfig, stav.rozpocet.miestnosti, stav.rozpocet.vypocetMiestnosti, randomUUID, zdroje)
    } else novy = akcia(structuredClone(konfig), definicia)
    const operacie = operacieKonfiguratora(stav.rozpocet, definicie, { modul: kod, konfig: novy }, randomUUID, { ceny })
    const ocakavaneVerzie = Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, stav.verzieRiadkov[k] ?? null]))
    const davka: Davka = { id: randomUUID(), verziaRozpoctuId: stav.verzia.id, operacie, ocakavaneVerzie, zdroj: 'rucne', spatZnova: null, navrhId: null }
    const v = await ulozDavkuDb(databaza, davka, u.id)
    if (!v.ok) throw new Error(`Voľby sa neuložili: ${'sprava' in v ? v.sprava : v.dovod}`)
    return operacie.length
  })
}

/** Skupina materiálu 02 (zapnutá, jeden výskyt s predvolenými voľbami) – funkcia pre `nastavVolby`. */
export function soSkupinami(...ids: string[]) {
  return (konfig: KonfigModulu): KonfigModulu => ({
    ...konfig,
    dlazdice: {
      ...konfig.dlazdice,
      ...Object.fromEntries(ids.map((id) => [id, { zapnuta: true, vyskyty: [{ id: randomUUID(), parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {} }] }])),
    },
  })
}

/** Stav 01 a 02 v uloženej zákazke: zapnutie 01, zapnuté skupiny 02 a predmety generovaných riadkov 02. */
export async function stavStavby(zakazkaId: string): Promise<{ zapnuty01: boolean; skupiny: string[]; riadky: string[]; riadky01: number; rozpocet: Rozpocet }> {
  const r = await rozpocetZakazky(zakazkaId)
  const m01 = r.moduly.find((m) => m.kod === 'stavba-praca')
  const m02 = r.moduly.find((m) => m.kod === 'stavba-material')
  return {
    zapnuty01: m01?.zapnuty ?? false,
    skupiny: Object.entries(m02?.konfig?.dlazdice ?? {})
      .filter(([, s]) => s.zapnuta && s.vyskyty.length > 0)
      .map(([id]) => id)
      .sort(),
    riadky: (m02?.polozky ?? []).filter((p) => p.konfigKluc !== null).map((p) => p.predmet),
    riadky01: (m01?.polozky ?? []).filter((p) => p.konfigKluc !== null).length,
    rozpocet: r,
  }
}

/**
 * Ceny „príklad“ položiek, ktoré má snímka volieb modulu `kod`, dostanú v cenníku skutočnú cenu (rovnaký nákup, dnes,
 * zdroj ručne – ako by ju zadal Admin v Správe → Cenník). „Načítať aktuálne ceny“ v konfigurátore potom upozornenie
 * „príklad“ odstráni a sumy sa nezmenia. Vráti počet položiek a funkciu, ktorá pridané ceny zmaže.
 */
export async function skutocneCenyPrikladov(zakazkaId: string, kod: string): Promise<{ pocet: number; zmaz: () => Promise<void> }> {
  const r = await rozpocetZakazky(zakazkaId)
  const ceny = r.moduly.find((m) => m.kod === kod)?.konfig?.ceny ?? {}
  const priklady = Object.entries(ceny).filter(([, s]) => s.priklad && s.nakupMj !== null)
  const dnes = dnesnyDatum()
  const ids = await sDatabazou(async (databaza) =>
    priklady.length === 0
      ? []
      : (
          await databaza
            .insert(katalogCena)
            .values(priklady.map(([id, s]) => ({ katalogPolozkaId: id, platnostOd: dnes, nakupMj: s.nakupMj, zdroj: 'rucne' as const, zdrojPopis: 'E2E k13 – skutočná cena' })))
            .returning({ id: katalogCena.id })
        ).map((x) => x.id),
  )
  return {
    pocet: ids.length,
    zmaz: () =>
      sDatabazou(async (databaza) => {
        if (ids.length > 0) await databaza.delete(katalogCena).where(inArray(katalogCena.id, ids))
      }),
  }
}
