import { eq } from 'drizzle-orm'
import type { Databaza } from '../db/klient.ts'
import { pouzivatel } from '../db/schema/auth.ts'
import { vygenerujDocasneHeslo } from './heslo.ts'
import type { Auth } from './konfiguracia.ts'

/**
 * Založenie prvého admina pri nasadení (skript `scripts/vytvor-admina.ts`).
 * Idempotentné: ak používateľ s e-mailom už existuje, nič nemení (ani heslo).
 */

export type VysledokPrvehoAdmina =
  | { stav: 'zalozeny'; id: string; email: string; docasneHeslo: string }
  | { stav: 'existuje'; id: string; email: string; rola: string }

const VZOR_EMAILU = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function zalozPrvehoAdmina(
  a: Auth,
  databaza: Databaza,
  udaje: { email: string; meno: string },
): Promise<VysledokPrvehoAdmina> {
  const email = udaje.email.trim().toLowerCase()
  const meno = udaje.meno.trim()
  if (!VZOR_EMAILU.test(email)) throw new Error(`Neplatný e-mail: ${udaje.email}`)
  if (!meno) throw new Error('Chýba meno admina.')

  const [existujuci] = await databaza
    .select({ id: pouzivatel.id, email: pouzivatel.email, rola: pouzivatel.role })
    .from(pouzivatel)
    .where(eq(pouzivatel.email, email))
    .limit(1)
  if (existujuci) return { stav: 'existuje', ...existujuci }

  const docasneHeslo = vygenerujDocasneHeslo()
  // volanie zo servera bez hlavičiek: plugin admin ho povolí bez relácie (skript beží na serveri)
  const { user } = await a.api.createUser({
    body: {
      email,
      name: meno,
      password: docasneHeslo,
      role: 'admin',
      data: { musiZmenitHeslo: true, emailVerified: true },
    },
  })
  return { stav: 'zalozeny', id: user.id, email: user.email, docasneHeslo }
}

export type VysledokObnovyHesla =
  | { stav: 'obnovene'; id: string; email: string; rola: string; docasneHeslo: string }
  | { stav: 'neexistuje'; email: string }
  | { stav: 'bezHesla'; id: string; email: string }

/**
 * Obnova hesla zo servera (skript `scripts/obnov-heslo.ts`) – pre prípad, že heslo zabudol jediný admin a v aplikácii
 * mu ho nemá kto obnoviť. Robí to isté ako reset adminom (`resetujHeslo`): nové dočasné heslo, zánik všetkých
 * relácií a vynútená zmena hesla pri ďalšom prihlásení. Bez relácie, preto priamo cez kontext Better Auth.
 */
export async function obnovHesloZoServera(a: Auth, databaza: Databaza, emailVstup: string): Promise<VysledokObnovyHesla> {
  const email = emailVstup.trim().toLowerCase()
  const [u] = await databaza
    .select({ id: pouzivatel.id, email: pouzivatel.email, rola: pouzivatel.role })
    .from(pouzivatel)
    .where(eq(pouzivatel.email, email))
    .limit(1)
  if (!u) return { stav: 'neexistuje', email }

  const kontext = await a.$context
  if (!(await kontext.internalAdapter.findCredentialAccount(u.id))) return { stav: 'bezHesla', id: u.id, email: u.email }

  const docasneHeslo = vygenerujDocasneHeslo()
  await kontext.internalAdapter.updatePassword(u.id, await kontext.password.hash(docasneHeslo))
  await kontext.internalAdapter.updateUser(u.id, { musiZmenitHeslo: true })
  await kontext.internalAdapter.deleteUserSessions(u.id)
  return { stav: 'obnovene', id: u.id, email: u.email, rola: u.rola, docasneHeslo }
}
