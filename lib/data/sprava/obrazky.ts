/**
 * Obrázky položiek cenníka v databáze (`obrazok_cennika`, migrácia 0011): sklad podľa obsahu (id = SHA-256 dát,
 * rovnaký obrázok iba raz – aj pre kópiu položky), nastavenie a odstránenie obrázka položky a dáta pre trasu
 * /api/cennik/obrazok/[id]. Nepoužité obrázky maže `db:uprac` (lib/db/upratovanie.ts).
 *
 * Bez kontroly oprávnení (lib/sprava/akcie.ts). Zmena obrázka položky ide do AuditLogu (entita `katalog_polozka`,
 * pole `obrazok`) iba so súhrnom – id, typ, rozmery, veľkosť –, nikdy s dátami obrázka.
 */
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { ObrazokCennika } from '@/lib/cennik/obrazok'
import type { DbAleboTransakcia } from '@/lib/db/klient'
import { katalogPolozka, obrazokCennika } from '@/lib/db/schema'
import { zapisAudit } from '../jadro/audit'
import { ChybaDat } from '../jadro/zakazky'
import type { KontextZapisu } from './cennik'
import { overVerziu, zaznamSpravy } from './spolocne'

/** Id obrázka podľa obsahu: SHA-256 dát (hex) – rovnaký súbor má vždy rovnaké id (`sha256sum`). */
export function idObrazka(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

/** Overený obrázok na uloženie (typ a rozmery určil server z obsahu – `overObrazok`). */
export type NovyObrazok = { typ: string; data: Buffer; sirka: number; vyska: number }

/**
 * Uloží obrázok (ak tam ešte nie je – podľa id) a do konca transakcie naň drží zámok `for share`, aby ho súbežné
 * upratovanie nezmazalo skôr, než ho položka dostane (upratovanie zamknuté riadky preskočí). Ak ho upratovanie
 * zmazalo medzi vložením a zámkom, vloží ho znova. Vráti id.
 */
export async function ulozObrazokCennikaDb(tx: DbAleboTransakcia, o: NovyObrazok): Promise<string> {
  const id = idObrazka(o.data)
  for (let pokus = 0; pokus < 2; pokus += 1) {
    await tx
      .insert(obrazokCennika)
      .values({ id, typ: o.typ, data: o.data, sirka: o.sirka, vyska: o.vyska, velkost: o.data.byteLength })
      .onConflictDoNothing({ target: obrazokCennika.id })
    const [r] = await tx.select({ id: obrazokCennika.id }).from(obrazokCennika).where(eq(obrazokCennika.id, id)).for('share')
    if (r) return id
  }
  throw new ChybaDat('konflikt', 'Obrázok sa práve upratuje. Skúste ho nahrať znova.', { konflikt: 'subezna' })
}

/** Údaje obrázka bez dát (AuditLog, odpoveď); null = bez obrázka. */
async function obrazokBezDat(tx: DbAleboTransakcia, id: string | null): Promise<ObrazokCennika | null> {
  if (!id) return null
  const [o] = await tx
    .select({ id: obrazokCennika.id, typ: obrazokCennika.typ, sirka: obrazokCennika.sirka, vyska: obrazokCennika.vyska, velkost: obrazokCennika.velkost })
    .from(obrazokCennika)
    .where(eq(obrazokCennika.id, id))
  return o ?? null
}

/**
 * Nastaví položke cenníka obrázok (`null` = odstráni). `ocakavanaVerzia` = verzia riadku, ktorú admin videl
 * (súbežná úprava); ten istý obrázok nič nezmení. Audit: pole `obrazok`, stará → nová = súhrn bez dát. Vráti novú
 * verziu riadku. Obrázok, ktorý už položka nemá, ostane v sklade, kým ho nezmaže upratovanie.
 */
export async function nastavObrazokPolozkyDb(
  tx: DbAleboTransakcia,
  polozkaId: string,
  obrazokId: string | null,
  k: KontextZapisu,
  ocakavanaVerzia?: number,
): Promise<number> {
  const [r] = await tx
    .select({ nazov: katalogPolozka.nazov, obrazokId: katalogPolozka.obrazokId, verziaRiadku: katalogPolozka.verziaRiadku, zmenene: katalogPolozka.zmenene, zmenilId: katalogPolozka.zmenilId })
    .from(katalogPolozka)
    .where(eq(katalogPolozka.id, polozkaId))
    .for('update')
  if (!r) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje – načítajte stránku znova.')
  await overVerziu(tx, r, ocakavanaVerzia, `Položku „${r.nazov}“`)
  if (r.obrazokId === obrazokId) return r.verziaRiadku
  const stary = await obrazokBezDat(tx, r.obrazokId)
  const novy = await obrazokBezDat(tx, obrazokId)
  const [u] = await tx
    .update(katalogPolozka)
    .set({ obrazokId, zmenilId: k.ktoId })
    .where(eq(katalogPolozka.id, polozkaId))
    .returning({ verziaRiadku: katalogPolozka.verziaRiadku })
  await zapisAudit(tx, [zaznamSpravy(k, 'katalog_polozka', polozkaId, 'obrazok', stary, novy)])
  return u!.verziaRiadku
}

/** Obrázok s dátami (trasa výdaja); null = neznáme id. */
export async function obrazokCennikaDb(tx: DbAleboTransakcia, id: string): Promise<{ typ: string; data: Buffer } | null> {
  const [o] = await tx.select({ typ: obrazokCennika.typ, data: obrazokCennika.data }).from(obrazokCennika).where(eq(obrazokCennika.id, id))
  return o ? { typ: o.typ, data: Buffer.from(o.data) } : null
}
