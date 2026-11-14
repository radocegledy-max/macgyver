/**
 * Dynamický konfigurátor pre stránky (iba server, so strážou roly): definícia modulu (pripnutá revízia zákazky, inak
 * aktívna zo Správy), ceny položiek cenníka, na ktoré definícia odkazuje (aj mimo `modul_kod` modulu), a šablóna
 * miestností. Čitateľ ceny nedostane (`cenyDefinicie = null`) – vybrané veci vidí zo snímky vo voľbách a z riadkov.
 */
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import type { DefiniciaKonfiguratora, PolozkaDefinicie, SablonaMiestnosti, SnimkaCeny, Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { katalogyDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { aktivneDefinicieDb, cenyKatalogovDb, nacitajRevizie, sablonaMiestnostiDb } from './jadro/definicie'
import { nacitajAktivnyRozpocetAkJe } from './rozpocet'

export type KonfiguratorModulu = {
  definicia: DefiniciaKonfiguratora
  definiciaId: Uuid
  /** revízia: číslo pre „Naposledy zmenené … (revízia 4)“ */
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
 * null = konfigurátor bez definície (dnešná tabuľka).
 */
export async function nacitajKonfiguratorModulu(kod: string): Promise<KonfiguratorModulu | null> {
  const pouzivatel = await vyzadujPouzivatela()
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  const pripnuta = aktivny?.rozpocet.moduly.find((m) => m.kod === kod)?.konfig?.definiciaId ?? null
  return db().transaction(
    async (tx) => {
      const aktivna = (await aktivneDefinicieDb(tx, [kod]))[kod] ?? null
      const id = pripnuta ?? aktivna
      if (!id) return null
      const revizia = (await nacitajRevizie(tx, [id])).get(id)
      if (!revizia || revizia.modulKod !== kod) return null
      const { ceny, polozky } = await cenyKatalogovDb(tx, katalogyDefinicie(revizia.definicia))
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
