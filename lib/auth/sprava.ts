import { isAPIError } from 'better-auth/api'
import { and, eq, ne } from 'drizzle-orm'
import { headers } from 'next/headers'
import { z } from '@/lib/zod'
import { db } from '../db/klient.ts'
import { pouzivatel } from '../db/schema/auth.ts'
import { vygenerujDocasneHeslo } from './heslo.ts'
import { ROLY, type Rola } from './role.ts'
import { auth } from './server.ts'
import { vyzadujRolu } from './straz.ts'

/**
 * Serverové funkcie správy používateľov (iba Admin). Volá ich obrazovka Používatelia (`lib/data/pouzivatelia.ts`).
 *
 * Každá funkcia sama overí rolu (`vyzadujRolu('admin')`) a volá plugin admin Better Auth
 * s hlavičkami požiadavky, takže oprávnenie skontroluje aj Better Auth.
 * Chyby, ktoré má vidieť admin, sú {@link ChybaSpravyPouzivatelov} so slovenskou hláškou.
 *
 * Poistka posledného admina: vlastný účet admin nedeaktivuje a rolu admina si odoberie, iba ak ostane iný aktívny
 * admin. Súbežné zmeny (dvaja admini naraz) stráži aj trigger `strazit_admina` v DB (migrácia 0005, SQLSTATE RZ002).
 */

/** Hláška poistky posledného admina (aj pre preklad chyby RZ002 z DB). */
export const HLASKA_POSLEDNY_ADMIN = 'Ste jediný aktívny správca – rolu správcu si nemôžete odobrať. Najprv urobte správcom niekoho iného.'

export class ChybaSpravyPouzivatelov extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaSpravyPouzivatelov'
  }
}

export type ZalozenyPouzivatel = { id: string; email: string; meno: string; rola: Rola; docasneHeslo: string }

const schemaNovehoPouzivatela = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Zadajte platný e-mail.').max(254, 'E-mail je príliš dlhý.')),
  meno: z.string().trim().min(1, 'Zadajte meno.').max(200, 'Meno je príliš dlhé.'),
  rola: z.enum(ROLY, 'Neznáma rola.'),
})

const schemaId = z.string().min(1).max(200)

/** SQLSTATE výnimky DB aj zabalenej (Drizzle `cause`, Better Auth). */
function kodDb(chyba: unknown): string | undefined {
  let x = chyba as { code?: unknown; cause?: unknown } | undefined
  for (let i = 0; x && i < 4; i++) {
    if (typeof x.code === 'string' && /^[0-9A-Z]{5}$/.test(x.code)) return x.code
    x = x.cause as typeof x
  }
  return undefined
}

function prelozChybu(chyba: unknown): never {
  if (kodDb(chyba) === 'RZ002') throw new ChybaSpravyPouzivatelov('Aplikácia musí mať aspoň jedného aktívneho správcu.')
  if (isAPIError(chyba)) {
    const kod = (chyba.body as { code?: string } | undefined)?.code
    switch (kod) {
      case 'USER_ALREADY_EXISTS':
      case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
        throw new ChybaSpravyPouzivatelov('Používateľ s týmto e-mailom už existuje.')
      case 'USER_NOT_FOUND':
        throw new ChybaSpravyPouzivatelov('Používateľ neexistuje.')
      case 'YOU_CANNOT_BAN_YOURSELF':
        throw new ChybaSpravyPouzivatelov('Vlastný účet nemôžete deaktivovať.')
      default:
        throw new ChybaSpravyPouzivatelov('Operácia sa nepodarila. Skúste to znova.')
    }
  }
  throw chyba
}

/** Založí používateľa s dočasným heslom; pri prvom prihlásení si ho musí zmeniť. Heslo vráti iba raz. */
export async function zalozPouzivatela(vstup: { email: string; meno: string; rola: Rola }): Promise<ZalozenyPouzivatel> {
  await vyzadujRolu('admin')
  const overeny = schemaNovehoPouzivatela.safeParse(vstup)
  if (!overeny.success) throw new ChybaSpravyPouzivatelov(overeny.error.issues[0]?.message ?? 'Neplatné údaje.')
  const { email, meno, rola } = overeny.data
  const docasneHeslo = vygenerujDocasneHeslo()
  try {
    const { user } = await auth().api.createUser({
      body: { email, name: meno, password: docasneHeslo, role: rola, data: { musiZmenitHeslo: true, emailVerified: true } },
      headers: await headers(),
    })
    return { id: user.id, email: user.email, meno: user.name, rola, docasneHeslo }
  } catch (chyba) {
    prelozChybu(chyba)
  }
}

/** Je okrem `okrem` ešte iný aktívny (nedeaktivovaný) admin? */
export async function jeInyAktivnyAdmin(okrem: string): Promise<boolean> {
  const [r] = await db()
    .select({ id: pouzivatel.id })
    .from(pouzivatel)
    .where(and(ne(pouzivatel.id, okrem), eq(pouzivatel.role, 'admin'), eq(pouzivatel.banned, false)))
    .limit(1)
  return r !== undefined
}

/**
 * Zmení rolu používateľa. Vlastnú rolu admina si admin odoberie, iba ak ostane iný aktívny admin
 * (aplikácia musí mať vždy aspoň jedného).
 */
export async function zmenRolu(pouzivatelId: string, rola: Rola): Promise<void> {
  const spravca = await vyzadujRolu('admin')
  const id = schemaId.parse(pouzivatelId)
  if (!(ROLY as readonly string[]).includes(rola)) throw new ChybaSpravyPouzivatelov('Neznáma rola.')
  if (id === spravca.id && rola !== 'admin' && !(await jeInyAktivnyAdmin(id))) throw new ChybaSpravyPouzivatelov(HLASKA_POSLEDNY_ADMIN)
  try {
    await auth().api.setRole({ body: { userId: id, role: rola }, headers: await headers() })
  } catch (chyba) {
    prelozChybu(chyba)
  }
}

/** Deaktivuje používateľa: neprihlási sa a všetky jeho relácie zaniknú. */
export async function deaktivujPouzivatela(pouzivatelId: string): Promise<void> {
  const spravca = await vyzadujRolu('admin')
  const id = schemaId.parse(pouzivatelId)
  if (id === spravca.id) throw new ChybaSpravyPouzivatelov('Vlastný účet nemôžete deaktivovať.')
  try {
    await auth().api.banUser({ body: { userId: id }, headers: await headers() })
  } catch (chyba) {
    prelozChybu(chyba)
  }
}

/** Znova povolí prihlásenie deaktivovanému používateľovi. */
export async function aktivujPouzivatela(pouzivatelId: string): Promise<void> {
  await vyzadujRolu('admin')
  const id = schemaId.parse(pouzivatelId)
  try {
    await auth().api.unbanUser({ body: { userId: id }, headers: await headers() })
  } catch (chyba) {
    prelozChybu(chyba)
  }
}

/**
 * Reset hesla adminom: nastaví nové dočasné heslo, zruší všetky relácie používateľa
 * a vynúti zmenu hesla pri ďalšom prihlásení (hook v konfigurácii Better Auth). Heslo vráti iba raz.
 */
export async function resetujHeslo(pouzivatelId: string): Promise<{ docasneHeslo: string }> {
  const spravca = await vyzadujRolu('admin')
  const id = schemaId.parse(pouzivatelId)
  if (id === spravca.id) throw new ChybaSpravyPouzivatelov('Vlastné heslo si zmeňte v časti Môj účet.')
  const docasneHeslo = vygenerujDocasneHeslo()
  try {
    await auth().api.setUserPassword({ body: { userId: id, newPassword: docasneHeslo }, headers: await headers() })
    return { docasneHeslo }
  } catch (chyba) {
    prelozChybu(chyba)
  }
}
