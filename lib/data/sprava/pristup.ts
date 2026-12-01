/**
 * Oprávnenia Správy (docs/KONCEPT-2.md §4) pre server actions lib/sprava/akcie.ts:
 *
 * - **zápis** (cenník, dodávatelia, číselníky, konfigurátory, texty ponuky): iba Admin – výnimka: „Uložiť do cenníka“
 *   z konfigurátora (nová položka cenníka alebo nová cena so zdrojom `zakazka`) smie aj Rozpočtár,
 * - **čítanie cenníka, dodávateľov a číselníkov** a cenník modulu v konfigurátore: Admin a Rozpočtár (Čitateľ nie),
 * - **čítanie nastavení konfigurátorov a histórie zmien**: iba Admin,
 * - texty ponuky a poradie dlaždíc: každý prihlásený (idú do ponuky a na rozcestník).
 *
 * Bez práva odpoveď `{ ok: false, dovod: 'pristup', sprava }` (nie výnimka). Neprihlásený (server action) → odpoveď
 * „Prihlásenie skončilo – prihláste sa znova.“ (`pouzivatelAkcie`, kolo k24 a-A3 – nepresmeruje, rozpísaná zmena
 * v Správe ostane). Výnimky → slovenská hláška bez vnútorných detailov (`odpovedZChyby`).
 */
import type { PrihlasenyPouzivatel } from '@/lib/auth/straz'
import type { Rola } from '@/lib/auth/role'
import { chyba, jeVynimkaNext, odpovedZChyby, type ChybaOdpovede, type Odpoved } from '../odpovede'
import { obnovStranky, pouzivatelAkcie } from '../spolocne'

export const IBA_ADMIN_SPRAVA: ChybaOdpovede = chyba(
  'pristup',
  'Nemáte oprávnenie. Cenník, dodávateľov, číselníky a nastavenia konfigurátorov upravuje iba správca.',
)

export const BEZ_PRISTUPU_SPRAVA: ChybaOdpovede = chyba('pristup', 'Nemáte oprávnenie. Správu vidí iba správca a rozpočtár.')

export const BEZ_PRAVA_ULOZIT_DO_CENNIKA: ChybaOdpovede = chyba(
  'pristup',
  'Máte prístup len na čítanie – položku ani cenu do cenníka uložiť nemôžete.',
)

export const IBA_ADMIN_CITANIE: ChybaOdpovede = chyba('pristup', 'Nemáte oprávnenie. Túto časť Správy vidí iba správca.')

async function sRolou<T extends object>(
  kde: string,
  roly: readonly Rola[],
  bezPrava: ChybaOdpovede,
  akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  moznosti: { obnovit?: boolean; prelozit?: (e: unknown) => ChybaOdpovede | Odpoved<T> | null } = {},
): Promise<Odpoved<T>> {
  const pouzivatel = await pouzivatelAkcie()
  if ('ok' in pouzivatel) return pouzivatel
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

/**
 * „Uložiť do cenníka“ z konfigurátora – Admin a Rozpočtár (rozhodnutie koordinátora 12. 11. 2026: cenník
 * v konfigurátore používa hlavne Rozpočtár); po úspechu obnoví serverové komponenty.
 */
export function zapisZKonfiguratora<T extends object>(
  kde: string,
  akcia: (p: PrihlasenyPouzivatel) => Promise<Odpoved<T>>,
  moznosti: { prelozit?: (e: unknown) => ChybaOdpovede | Odpoved<T> | null } = {},
): Promise<Odpoved<T>> {
  return sRolou(kde, ['admin', 'rozpoctar'], BEZ_PRAVA_ULOZIT_DO_CENNIKA, akcia, { obnovit: true, ...moznosti })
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
