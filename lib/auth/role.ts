import { createAccessControl } from 'better-auth/plugins/access'
import { defaultStatements } from 'better-auth/plugins/admin/access'

/**
 * Roly a oprávnenia (spoločné pre server aj klienta).
 *
 * - `admin` – všetko, správa používateľov a Nastavenia,
 * - `rozpoctar` – číta a upravuje rozpočty,
 * - `citatel` – Len na čítanie.
 *
 * Správu používateľov robí plugin admin Better Auth; admin nesmie používateľov mazať ani sa za nich
 * vydávať (deaktivuje ich). Rola je v DB textový stĺpec s kontrolou hodnôt (`pouzivatel_rola_platna`).
 */

export const ROLY = ['admin', 'rozpoctar', 'citatel'] as const
export type Rola = (typeof ROLY)[number]

/** Názvy rol na obrazovke. */
export const NAZVY_ROL: Record<Rola, string> = {
  admin: 'Správca',
  rozpoctar: 'Rozpočtár',
  citatel: 'Len na čítanie',
}

/** Predvolená rola nového používateľa (najmenej práv). */
export const PREDVOLENA_ROLA: Rola = 'citatel'

/** Roly, ktoré smú meniť rozpočty. */
export const ROLY_S_UPRAVOU: readonly Rola[] = ['admin', 'rozpoctar']

export function jeRola(hodnota: unknown): hodnota is Rola {
  return typeof hodnota === 'string' && (ROLY as readonly string[]).includes(hodnota)
}

const prikazy = {
  ...defaultStatements,
  rozpocet: ['citat', 'upravit'],
  nastavenia: ['spravovat'],
} as const

export const ac = createAccessControl(prikazy)

export const roly = {
  admin: ac.newRole({
    user: ['create', 'list', 'set-role', 'ban', 'get', 'update', 'set-password'],
    session: ['list', 'revoke'],
    rozpocet: ['citat', 'upravit'],
    nastavenia: ['spravovat'],
  }),
  rozpoctar: ac.newRole({
    user: [],
    session: [],
    rozpocet: ['citat', 'upravit'],
  }),
  citatel: ac.newRole({
    user: [],
    session: [],
    rozpocet: ['citat'],
  }),
} satisfies Record<Rola, unknown>
