/**
 * Oprávnenia Správy (docs/KONCEPT-2.md §4) pre server actions lib/sprava/akcie.ts:
 *
 * - **zápis** (cenník, dodávatelia, číselníky, konfigurátory, texty ponuky): iba Admin,
 * - **čítanie cenníka, dodávateľov a číselníkov** a cenník modulu v konfigurátore: Admin a Rozpočtár (Čitateľ nie),
 * - **čítanie nastavení konfigurátorov a histórie zmien**: iba Admin,
 * - texty ponuky a poradie dlaždíc: každý prihlásený (idú do ponuky a na rozcestník).
 *
 * Bez práva odpoveď `{ ok: false, dovod: 'pristup', sprava }` (nie výnimka). Neprihlásený → presmerovanie na
 * prihlásenie (`vyzadujPouzivatela`). Výnimky → slovenská hláška bez vnútorných detailov (`odpovedZChyby`).
 */
import { vyzadujPouzivatela, type PrihlasenyPouzivatel } from '@/lib/auth/straz'
import type { Rola } from '@/lib/auth/role'
import { chyba, jeVynimkaNext, odpovedZChyby, type ChybaOdpovede, type Odpoved } from '../odpovede'
import { obnovStranky } from '../spolocne'

export const IBA_ADMIN_SPRAVA: ChybaOdpovede = chyba(
  'pristup',
  'Nemáte oprávnenie. Cenník, dodávateľov, číselníky a nastavenia konfigurátorov upravuje iba administrátor.',
)

export const BEZ_PRISTUPU_SPRAVA: ChybaOdpovede = chyba('pristup', 'Nemáte oprávnenie. Správu vidí iba administrátor a rozpočtár.')

export const IBA_ADMIN_CITANIE: ChybaOdpovede = chyba('pristup', 'Nemáte oprávnenie. Túto časť Správy vidí iba administrátor.')

async function sRolou<T extends object>(
  kde: string,
  roly: readonly Rola[],
  bezPrava: ChybaOdpovede,
  akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  moznosti: { obnovit?: boolean; prelozit?: (e: unknown) => ChybaOdpovede | Odpoved<T> | null } = {},
): Promise<Odpoved<T>> {
  const pouzivatel = await vyzadujPouzivatela()
  if (!roly.includes(pouzivatel.rola)) return bezPrava
  try {
    const vysledok = await akcia(pouzivatel)
    if (vysledok.ok && moznosti.obnovit) obnovStranky()
    return vysledok
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    return moznosti.prelozit?.(e) ?? odpovedZChyby(e, kde)
  }
}

/** Zápis do Správy – iba Admin; po úspechu obnoví serverové komponenty. */
export function zapisSpravy<T extends object>(
  kde: string,
  akcia: (admin: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  moznosti: { prelozit?: (e: unknown) => ChybaOdpovede | Odpoved<T> | null } = {},
): Promise<Odpoved<T>> {
  return sRolou(kde, ['admin'], IBA_ADMIN_SPRAVA, akcia, { obnovit: true, ...moznosti })
}

/** Čítanie cenníka, dodávateľov, číselníkov a cenníka modulu – Admin a Rozpočtár. */
export function citanieSpravy<T extends object>(kde: string, akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>): Promise<Odpoved<T>> {
  return sRolou(kde, ['admin', 'rozpoctar'], BEZ_PRISTUPU_SPRAVA, akcia)
}

/** Čítanie nastavení konfigurátorov a histórie zmien – iba Admin. */
export function citanieAdmina<T extends object>(kde: string, akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>): Promise<Odpoved<T>> {
  return sRolou(kde, ['admin'], IBA_ADMIN_CITANIE, akcia)
}

/** Čítanie pre každého prihláseného (texty ponuky, poradie dlaždíc). */
export function citaniePrihlaseneho<T extends object>(kde: string, akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>): Promise<Odpoved<T>> {
  return sRolou(kde, ['admin', 'rozpoctar', 'citatel'], BEZ_PRISTUPU_SPRAVA, akcia)
}
