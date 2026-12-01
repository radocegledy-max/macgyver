'use server'

/**
 * Ukladanie operácií – server action pre obchod na klientovi (`Ulozit` z lib/operacie/protokol.ts) aj pre AI
 * (prijatý návrh = dávka so zdrojom `ai` a `navrhId`). Podrobnosti v lib/data/jadro/ukladanie.ts.
 */
import { KONIEC_PRIHLASENIA } from '@/lib/auth/hlasky'
import { smieUpravovat, ziskajPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import { davkaSchema, mapaChyb, textChyby, type Davka, type VysledokUlozenia } from '@/lib/operacie'
import { ulozDavkuDb } from './jadro/ukladanie'
import { kodChybyDb } from './odpovede'

/** Prechodné chyby DB (spojenie, uviaznutie, časový limit, preťaženie) – klient dávku zopakuje s rovnakým id. */
function jePrechodna(kod: string | undefined): boolean {
  return kod === undefined || kod.startsWith('08') || ['40001', '40P01', '55P03', '57014', '57P01', '57P02', '57P03', '53300'].includes(kod)
}

/**
 * Uloží dávku operácií v jednej transakcii s kontrolou verzií riadkov a AuditLogom.
 *
 * Odpoveď podľa protokolu: `{ ok: true, verzie }` · `konflikt` (kto, kedy, aktuálny stav) · `zamknute` (odoslaná
 * verzia) · `pristup` (rola Len na čítanie) · `neplatne` (dávka neprešla schémou alebo operáciou) · `neprihlaseny`
 * (prihlásenie skončilo alebo čaká na zmenu dočasného hesla – nič sa neuloží, nič sa nepresmeruje; obchod zmeny podrží,
 * kolo k24 a-A3). Prechodná chyba
 * databázy je výnimka bez vnútorných detailov – obchod ju berie ako chybu siete a dávku zopakuje (rovnaké id dávky
 * zmenu nevykoná druhýkrát).
 */
export async function ulozDavku(davka: Davka): Promise<VysledokUlozenia> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel || pouzivatel.musiZmenitHeslo) return { ok: false, dovod: 'neprihlaseny', sprava: KONIEC_PRIHLASENIA }
  if (!(await smieUpravovat(pouzivatel))) {
    return { ok: false, dovod: 'pristup', sprava: 'Máte prístup iba na čítanie – zmeny nie je možné uložiť.' }
  }
  const overena = davkaSchema.safeParse(davka, { error: mapaChyb, jitless: true })
  if (!overena.success) return { ok: false, dovod: 'neplatne', sprava: `Dávka nie je platná: ${textChyby(overena.error)}` }
  try {
    return await ulozDavkuDb(db(), overena.data, pouzivatel.id)
  } catch (e) {
    const kod = kodChybyDb(e)
    if (kod === 'RZ001') {
      return {
        ok: false,
        dovod: 'zamknute',
        sprava: 'Verzia rozpočtu je odoslaná (uzamknutá) a nedá sa meniť. Na ďalšie zmeny vytvorte novú verziu.',
      }
    }
    console.error(`Ukladanie dávky: chyba databázy${kod ? ` ${kod}` : ''}.`)
    if (jePrechodna(kod)) throw new Error('Zmeny sa nepodarilo uložiť. Skúste to znova.')
    return { ok: false, dovod: 'neplatne', sprava: 'Zmenu sa nepodarilo uložiť – údaje nie sú platné.' }
  }
}
