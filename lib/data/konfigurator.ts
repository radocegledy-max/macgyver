/**
 * Dynamický konfigurátor pre stránky (iba server, so strážou roly): definícia modulu (pripnutá revízia zákazky, inak
 * aktívna zo Správy), ceny položiek cenníka, na ktoré definícia odkazuje (aj mimo `modul_kod` modulu), a šablóna
 * miestností. Čitateľ ceny nedostane (`cenyDefinicie = null`) – vybrané veci vidí zo snímky vo voľbách a z riadkov.
 */
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import type { DefiniciaKonfiguratora, PolozkaDefinicie, SablonaMiestnosti, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import type { CenyCennika } from '@/lib/konfigurator/dynamicky/ceny'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { podobaKonfiguratora } from '@/lib/konfigurator/dynamicky/podoba'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajRevizie, sablonaMiestnostiDb } from './jadro/definicie'
import { nacitajAktivnyRozpocetAkJe } from './rozpocet'

export type KonfiguratorModulu = {
  definicia: DefiniciaKonfiguratora
  definiciaId: Uuid
  /** revízia: číslo pre „Naposledy zmenené … (podoba 4)“ */
  revizia: number
  /** zobrazená revízia je aktívna v Správe (zákazka na staršej revízii = false) */
  aktivna: boolean
  /** aktuálne ceny položiek definície ako snímka pre voľby; Čitateľ null */
  cenyDefinicie: Record<Uuid, SnimkaCeny> | null
  /** názvy a MJ položiek cenníka definície (štítky, „Upraviť v cenníku“) */
  polozkyDefinicie: Record<Uuid, PolozkaDefinicie>
  sablonaMiestnosti: SablonaMiestnosti[]
}

/**
 * Konfigurátor modulu `kod` aktívnej zákazky: pripnutá revízia (modul už má voľby), inak aktívna revízia zo Správy;
 * null = konfigurátor bez definície (dnešná tabuľka). Kolo k24 (b-B3): konfigurátor bez obsahu z dlaždíc v upraviteľnej
 * verzii dostane aktívnu revíziu (`podobaKonfiguratora`); pri pripnutej staršej revízii s obsahom aj ceny a položky aktívnej
 * – „Začať odznova“ prejde na ňu bez načítania stránky.
 */
export async function nacitajKonfiguratorModulu(kod: string): Promise<KonfiguratorModulu | null> {
  const pouzivatel = await vyzadujPouzivatela()
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  const konfig = aktivny?.rozpocet.moduly.find((m) => m.kod === kod)?.konfig ?? null
  const upravy = aktivny?.smieUpravovat === true
  return db().transaction(
    async (tx) => {
      const aktivna = (await aktivneDefinicieDb(tx, [kod]))[kod] ?? null
      const revizie = await nacitajRevizie(tx, [...new Set([konfig?.definiciaId, aktivna].filter((x): x is string => typeof x === 'string'))])
      const definicie = Object.fromEntries([...revizie].flatMap(([rid, r]) => (r.modulKod === kod ? [[rid, r.definicia] as const] : [])))
      const id = konfig ? podobaKonfiguratora(konfig, konfig.definiciaId, aktivna ?? undefined, upravy, definicie) : aktivna
      if (!id) return null
      const revizia = revizie.get(id)
      if (!revizia || revizia.modulKod !== kod) return null
      // pripnutá staršia revízia s obsahom v upraviteľnej verzii: ceny a položky aj aktívnej („Začať odznova“ – b-B3)
      const ina = upravy && aktivna && aktivna !== id ? revizie.get(aktivna) : undefined
      const { ceny, polozky } = await cenyKatalogovDb(tx, [...new Set([...katalogyDefinicie(revizia.definicia), ...(ina && ina.modulKod === kod ? katalogyDefinicie(ina.definicia) : [])])])
      return {
        definicia: revizia.definicia,
        definiciaId: id,
        revizia: revizia.revizia,
        aktivna: id === aktivna,
        cenyDefinicie: (await smieUpravovat(pouzivatel)) ? ceny : null,
        polozkyDefinicie: polozky,
        sablonaMiestnosti: await sablonaMiestnostiDb(tx),
      }
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  )
}

/**
 * Dnešné ceny položiek cenníka definícií všetkých konfigurátorov aktívnej verzie (kolo k23 R7 – bod Kontroly pred
 * odoslaním „N položiek má v cenníku inú cenu · Načítať všetky“): kód modulu → snímka ako `cenyDefinicie` pre pripnutú
 * revíziu modulu. Iba rozpracovaná najnovšia verzia a rola s úpravami – inak null (odoslaná verzia sa nemení).
 */
export async function cenyCennikaZakazky(): Promise<CenyCennika | null> {
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny?.smieUpravovat) return null
  const moduly = aktivny.rozpocet.moduly.flatMap((m) => {
    const def = m.konfig ? aktivny.definicie[m.konfig.definiciaId] : undefined
    return def ? [{ kod: m.kod, ids: katalogyDefinicie(def) }] : []
  })
  if (moduly.length === 0) return {}
  const { ceny } = await db().transaction((tx) => cenyKatalogovDb(tx, [...new Set(moduly.flatMap((m) => m.ids))]), { isolationLevel: 'repeatable read', accessMode: 'read only' })
  return Object.fromEntries(moduly.map((m) => [m.kod, Object.fromEntries(m.ids.flatMap((id) => (ceny[id] ? [[id, ceny[id]] as const] : [])))]))
}
