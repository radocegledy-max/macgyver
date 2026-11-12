'use server'

/**
 * Server action pre náhľad pre klienta (ClientPreview). Klient pošle iba kód modulu; server overí prihlásenie,
 * načíta **uložený** stav aktívnej zákazky a vráti objekt bez nákupných cien, prirážok a zisku (R40).
 * Neuložené zmeny v prehliadači sa prejavia až po uložení – volajúci preto pred volaním počká na uloženie
 * (`obchod.cakajNaUlozenie()`), pozri `components/modul/ClientPreview.tsx`.
 */
import { z } from '@/lib/zod'
import { ziskajPouzivatela } from '@/lib/auth/straz'
import { chyba, jeVynimkaNext, type Odpoved } from '@/lib/data/odpovede'
import { nacitajModulPreKlienta } from './server'
import type { ModulPreKlienta } from './typy'

const kodSchema = z.string().regex(/^[a-z0-9-]{1,80}$/)

export async function nahladModuluPreKlienta(kod: string): Promise<Odpoved<{ modul: ModulPreKlienta }>> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel || pouzivatel.musiZmenitHeslo) return chyba('pristup', 'Prihláste sa, prosím, znova.')
  if (!kodSchema.safeParse(kod).success) return chyba('neexistuje', 'Modul neexistuje.')
  try {
    const modul = await nacitajModulPreKlienta(kod)
    if (!modul) return chyba('neexistuje', 'Modul v aktívnej zákazke neexistuje.')
    return { ok: true, modul }
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    console.error(`Náhľad pre klienta: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chyba('chyba', 'Náhľad pre klienta sa nepodarilo načítať. Skúste to znova.')
  }
}
