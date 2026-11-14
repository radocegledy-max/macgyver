import { eq, like } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { overTestovaciuDatabazu, vytvorDatabazu } from '../../lib/db/klient.ts'
import { pouzivatel } from '../../lib/db/schema/auth.ts'
import { zakazka } from '../../lib/db/schema/zakazka.ts'
import { MIESTNOSTI_VZORU_01, ZNACKY_MIESTNOSTI } from '../../lib/data/jadro/definicie/stavba-praca.ts'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajDefinicie } from '../../lib/data/jadro/definicie.ts'
import { nacitajVerziuVTransakcii } from '../../lib/data/jadro/riadky.ts'
import { ulozDavkuDb } from '../../lib/data/jadro/ukladanie.ts'
import { poslednaVerzia, predvoleneZNastaveni, prazdnyRozpocet, sablonaNovejZakazkyDb, zalozZakazkuSRozpoctom } from '../../lib/data/jadro/zakazky.ts'
import type { Miestnost, Rozpocet } from '../../lib/kalkulacia/index.ts'
import { konfigZRychlehoStartu } from '../../lib/kalkulacia/konfigurator/volby.ts'
import type { DefiniciaKonfiguratora, KonfigModulu } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { katalogyDefinicie } from '../../lib/konfigurator/dynamicky/definicia.ts'
import { operacieKonfiguratora } from '../../lib/konfigurator/dynamicky/zosuladenie.ts'
import { dotknuteEntity, type Davka, type VysledokUlozenia } from '../../lib/operacie/index.ts'
import { zmazTestovaciuZakazku } from './databaza.ts'
import { POUZIVATELIA_E2E, type RolaE2e } from './stav.ts'

/**
 * Spoločná príprava E2E kola k7 (dynamický konfigurátor) – priamo v testovacej DB, bez UI:
 *
 * ```ts
 * const id = await zalozZakazkuSMiestnostami(nazovZakazky('K7 skladanie', testInfo))   // 7 miestností z ukážky, 01 zapnutý
 * await nastavVolbyModulu(id, 'stavba-praca', 'kompletna')                              // rýchly štart → 30 riadkov
 * await nastavVolbyModulu(id, 'stavba-praca', (konfig, k) => ({ ...konfig, … }))         // vlastná zmena volieb
 * test.afterAll(() => upracK7('K7 skladanie'))
 * ```
 *
 * Voľby sa ukladajú tou istou cestou ako z rozhrania: `operacieKonfiguratora` (zosúladenie, snímka cien z cenníka)
 * a `ulozDavkuDb` (strážca, audit) – v mene používateľa E2E (predvolene admin).
 */

async function sDatabazou<T>(akcia: (databaza: ReturnType<typeof vytvorDatabazu>) => Promise<T>): Promise<T> {
  const adresa = process.env.DATABASE_URL_TEST
  if (!adresa) throw new Error('Chýba DATABASE_URL_TEST.')
  overTestovaciuDatabazu(adresa)
  const databaza = vytvorDatabazu(adresa, { maxSpojeni: 1, nazov: 'rozpocet-e2e-k7' })
  try {
    return await akcia(databaza)
  } finally {
    await databaza.$client.end()
  }
}

/** Miestnosť zákazky bez kódu a poradia (kódy m1, m2 … pridelí `zalozZakazkuSMiestnostami`). */
export type MiestnostE2e = Omit<Miestnost, 'kod' | 'poradie'>

/** 7 miestností ukážky (Obývačka … Chodba) so značkami šablóny a predvolenou výškou. */
export const MIESTNOSTI_UKAZKY: readonly MiestnostE2e[] = MIESTNOSTI_VZORU_01.map((m) => ({
  nazov: m.nazov,
  dlzka: m.dlzka,
  sirka: m.sirka,
  vyska: null,
  dvere: m.dvere,
  okna: m.okna,
  znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])],
}))

/**
 * Prázdna zákazka podľa Správy (prirážky, sekcie zo šablón) s miestnosťami (predvolene 7 z ukážky, kódy m1 – m7)
 * a zapnutými konfigurátormi `zapnute` (predvolene 01 Stavba – práca; ostatné podľa „Predvybraný v novej zákazke“) –
 * vráti id zákazky. Moduly nemajú voľby (prvý klik v konfigurátore ich zapíše).
 */
export async function zalozZakazkuSMiestnostami(
  nazov: string,
  miestnosti: readonly MiestnostE2e[] = MIESTNOSTI_UKAZKY,
  zapnute: readonly string[] = ['stavba-praca'],
): Promise<string> {
  return sDatabazou((databaza) =>
    databaza.transaction(async (tx) => {
      const prazdny = prazdnyRozpocet(await predvoleneZNastaveni(tx), await sablonaNovejZakazkyDb(tx))
      const rozpocet: Rozpocet = {
        ...prazdny,
        miestnosti: miestnosti.map((m, i) => ({ ...m, kod: `m${i + 1}`, poradie: i + 1, znacky: [...m.znacky] })),
        moduly: prazdny.moduly.map((m) => (zapnute.includes(m.kod) ? { ...m, zapnuty: true } : m)),
      }
      const z = await zalozZakazkuSRozpoctom(tx, { udaje: { nazov }, rozpocet, ktoId: null, zdroj: 'rucne', operacia: 'zakazka.zaloz' })
      return z.zakazkaId
    }),
  )
}

/** Kontext zmeny volieb pre vlastnú akciu `nastavVolbyModulu`. */
export type KontextVolieb = {
  definicia: DefiniciaKonfiguratora
  rozpocet: Rozpocet
  /** id nového výskytu / riadku (UUID) */
  noveId: () => string
}

/** Zmena volieb: id rýchleho štartu definície (napr. „kompletna“) alebo funkcia nad voľbami. */
export type AkciaVolieb = string | ((konfig: KonfigModulu, kontext: KontextVolieb) => KonfigModulu)

/**
 * Zmení voľby dynamického konfigurátora modulu `kod` v poslednej verzii zákazky a uloží úplnú dávku (voľby +
 * zosúladené riadky) cez `ulozDavkuDb` – rovnako ako jedno kliknutie v rozhraní. Modul bez volieb dostane aktívnu
 * revíziu. Vráti výsledok uloženia (pri neúspechu vyhodí chybu s hláškou).
 */
export async function nastavVolbyModulu(zakazkaId: string, kod: string, akcia: AkciaVolieb, rola: RolaE2e = 'admin'): Promise<VysledokUlozenia> {
  return sDatabazou(async (databaza) => {
    const [u] = await databaza.select({ id: pouzivatel.id }).from(pouzivatel).where(eq(pouzivatel.email, POUZIVATELIA_E2E[rola].email))
    if (!u) throw new Error(`Používateľ E2E ${rola} v databáze nie je (globálna príprava).`)
    const pripravene = await databaza.transaction(async (tx) => {
      const verzia = await poslednaVerzia(tx, zakazkaId)
      if (!verzia) throw new Error('Zákazka nemá verziu.')
      const stav = await nacitajVerziuVTransakcii(tx, verzia.id)
      if (!stav) throw new Error('Verzia neexistuje.')
      const modul = stav.rozpocet.moduly.find((m) => m.kod === kod)
      if (!modul) throw new Error(`Modul ${kod} vo verzii nie je.`)
      const definiciaId = modul.konfig?.definiciaId ?? (await aktivneDefinicieDb(tx, [kod]))[kod]
      if (!definiciaId) throw new Error(`Konfigurátor ${kod} nemá definíciu (seed naplnSpravu).`)
      const definicie = await nacitajDefinicie(tx, [definiciaId])
      const definicia = definicie[definiciaId]
      if (!definicia) throw new Error(`Definícia ${definiciaId} neexistuje.`)
      const { ceny } = await cenyKatalogovDb(tx, katalogyDefinicie(definicia))
      return { verzia, stav, modul, definiciaId, definicie, definicia, ceny }
    })
    const { stav, modul, definiciaId, definicie, definicia, ceny } = pripravene
    const konfig: KonfigModulu = modul.konfig ?? { definiciaId, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const noveId = () => randomUUID()
    let novy: KonfigModulu
    if (typeof akcia === 'string') {
      const start = definicia.rychleStarty.find((s) => s.id === akcia)
      if (!start) throw new Error(`Rýchly štart „${akcia}“ v definícii nie je.`)
      novy = konfigZRychlehoStartu(definicia, start, konfig, stav.rozpocet.miestnosti, stav.rozpocet.vypocetMiestnosti, noveId)
    } else {
      novy = akcia(structuredClone(konfig), { definicia, rozpocet: stav.rozpocet, noveId })
    }
    const operacie = operacieKonfiguratora(stav.rozpocet, definicie, { modul: kod, konfig: novy }, noveId, { ceny })
    const ocakavaneVerzie = Object.fromEntries(dotknuteEntity(operacie).map((k) => [k, stav.verzieRiadkov[k] ?? null]))
    const davka: Davka = { id: randomUUID(), verziaRozpoctuId: stav.verzia.id, operacie, ocakavaneVerzie, zdroj: 'rucne', spatZnova: null, navrhId: null }
    const vysledok = await ulozDavkuDb(databaza, davka, u.id)
    if (!vysledok.ok) throw new Error(`Voľby sa neuložili: ${'sprava' in vysledok ? vysledok.sprava : vysledok.dovod}`)
    return vysledok
  })
}

/** Zmaže zákazky kola k7, ktorých názov začína `predpona` (aj s verziami; uzamknutú archivuje). */
export async function upracK7(predpona: string): Promise<void> {
  const ids = await sDatabazou(async (databaza) =>
    (await databaza.select({ id: zakazka.id }).from(zakazka).where(like(zakazka.nazov, `${predpona.replace(/[%_\\]/g, '\\$&')}%`))).map((z) => z.id),
  )
  for (const id of ids) await zmazTestovaciuZakazku(id)
}
