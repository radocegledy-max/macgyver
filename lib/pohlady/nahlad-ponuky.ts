'use server'

/**
 * Server action pre náhľad celej ponuky na obrazovke Ponuka: klient nepošle nič, server overí prihlásenie, načíta
 * **uložený** stav aktívnej zákazky a verzie a vráti objekt pre klienta bez nákupných cien, prirážok, zisku,
 * dodávateľa a interných poznámok (R40) – ten istý, z ktorého sa kreslí PDF. Volajúci pred volaním počká na
 * uloženie rozpracovaných zmien (`obchod.cakajNaUlozenie()`).
 */
import { KONIEC_PRIHLASENIA } from '@/lib/auth/hlasky'
import { ziskajPouzivatela } from '@/lib/auth/straz'
import { chyba, jeVynimkaNext, type Odpoved } from '@/lib/data/odpovede'
import { nacitajPonukuPreKlienta } from '@/lib/klient/server'
import type { PonukaPreKlienta } from '@/lib/klient/typy'

export async function nahladPonuky(): Promise<Odpoved<{ ponuka: PonukaPreKlienta }>> {
  const pouzivatel = await ziskajPouzivatela()
  // kolo k24 (fáza C, a-A3): tá istá veta ako uloženie a ostatné akcie
  if (!pouzivatel || pouzivatel.musiZmenitHeslo) return chyba('pristup', KONIEC_PRIHLASENIA)
  try {
    const nacitane = await nacitajPonukuPreKlienta()
    if (!nacitane) return chyba('neexistuje', 'Nie je vybraná žiadna zákazka.')
    return { ok: true, ponuka: nacitane.ponuka }
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    console.error(`Náhľad ponuky: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chyba('chyba', 'Náhľad ponuky sa nepodarilo načítať. Skúste to znova.')
  }
}
