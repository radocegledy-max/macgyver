'use server'

/**
 * Server action „Overiť vo VIES“ (kolo k9) – pri dodávateľovi, klientovi zákazky a firme. Smie Admin a Rozpočtár
 * (Len na čítanie dostane `pristup`). Obmedzenie: najviac 10 overení za minútu na používateľa
 * (`lib/vies/obmedzenie.ts`: tabuľka `obmedzenie_pokusov`, kľúč `vies|<id používateľa>`, zdieľajú ju obe inštancie).
 * Do VIES ide iba overované IČ DPH. Výsledok sa tu neukladá – uloží ho formulár spolu so záznamom.
 */
import { smieUpravovat } from '@/lib/auth/straz'
import { pouzivatelAkcie } from '@/lib/data/spolocne'
import { BEZ_PRAVA, jeVynimkaNext, type Odpoved } from '@/lib/data/odpovede'
import { db } from '@/lib/db/klient'
import { zmestiSaOverenie } from './obmedzenie'
import { overVoVies } from './sluzba'
import { HLASKA_LIMIT, HLASKA_NEDOSTUPNE, type VysledokVies } from './typy'

/** Overí IČ DPH vo VIES (platné / neplatné / nedostupné / zlý tvar / limit). */
export async function overIcDph(icDph: string): Promise<Odpoved<{ vysledok: VysledokVies }>> {
  // server action pri skončenom prihlásení nevyhodí výnimku (HTTP 500) – fáza C k24
  const pouzivatel = await pouzivatelAkcie()
  if ('ok' in pouzivatel) return pouzivatel
  if (!(await smieUpravovat(pouzivatel))) return BEZ_PRAVA
  if (typeof icDph !== 'string' || icDph.length > 40) return { ok: true, vysledok: { stav: 'zly-tvar', sprava: 'IČ DPH nemá správny tvar – skontrolujte ho.' } }
  try {
    if (!(await zmestiSaOverenie(db(), pouzivatel.id))) return { ok: true, vysledok: { stav: 'limit', sprava: HLASKA_LIMIT } }
    return { ok: true, vysledok: await overVoVies(icDph) }
  } catch (e) {
    if (jeVynimkaNext(e)) throw e
    console.error(`VIES: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return { ok: true, vysledok: { stav: 'nedostupne', sprava: HLASKA_NEDOSTUPNE } }
  }
}
