/**
 * Zostavenie `KontextPoziadavky` z prihláseného používateľa a aktívnej zákazky (iba server) – spoločné pre server
 * actions (`akcie.ts`) a route handlery (app/api/ai/**). Overuje prihlásenie a právo.
 *
 * Route handlery volajú tieto funkcie **pred** začiatkom streamu: neprihlásený dostane 401, rola bez práva upravovať
 * 403 a uzamknutá verzia 409 ako JSON so slovenskou hláškou (`chybaJson`), nie HTTP 200 s chybou v streame.
 * `udalost` a `signal` streamu sa do kontextu doplnia až potom (`{ ...p.k, udalost, signal }`).
 */
import { smieUpravovat, ziskajPouzivatela, type PrihlasenyPouzivatel } from '@/lib/auth/straz'
import { minimalnaPrirazkaDb } from '@/lib/data/jadro/nastavenia'
import { nacitajAktivnyRozpocetAkJe, type AktivnyRozpocet } from '@/lib/data/rozpocet'
import { db } from '@/lib/db/klient'
import type { MinimalnaPrirazka } from '@/lib/kalkulacia'

import { citliveUdajeZakazky } from './data'
import { HLASKY } from './hlasky'
import type { KontextPoziadavky } from './spolocne'
import type { UdalostSlucky } from './slucka'

export type ChybaPoziadavky = { stav: 'chyba'; sprava: string; http: 401 | 403 | 404 | 409 }

/** Minimálna prirážka pre engine: spoločná z Nastavení a vlastná konfigurátorov zo Správy (ako obrazovky). */
export async function minimalnaPrirazka(): Promise<MinimalnaPrirazka> {
  return minimalnaPrirazkaDb(db())
}

/**
 * Kontext aktívnej zákazky. `zapis` = požiadavka vytvára návrhy (AI alebo pravidlá) – vyžaduje právo upravovať
 * a neuzamknutú verziu. Čítanie (kontrola modulu) smie každý prihlásený.
 */
export async function kontextAktivnejZakazky(moznosti: {
  zapis: boolean
  udalost?: (u: UdalostSlucky) => void
  signal?: AbortSignal
}): Promise<{ ok: true; k: KontextPoziadavky; aktivny: AktivnyRozpocet; pouzivatel: PrihlasenyPouzivatel } | ({ ok: false } & ChybaPoziadavky)> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel || pouzivatel.musiZmenitHeslo) return { ok: false, stav: 'chyba', sprava: HLASKY.neprihlaseny, http: 401 }
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return { ok: false, stav: 'chyba', sprava: HLASKY.zakazkaNeexistuje, http: 404 }
  if (moznosti.zapis) {
    if (!(await smieUpravovat(pouzivatel))) return { ok: false, stav: 'chyba', sprava: HLASKY.pristup, http: 403 }
    if (aktivny.verzia.uzamknuta) return { ok: false, stav: 'chyba', sprava: HLASKY.zamknute, http: 409 }
  }
  const k: KontextPoziadavky = {
    db: db(),
    pouzivatelId: pouzivatel.id,
    zakazkaId: aktivny.zakazka.id,
    verziaId: aktivny.verzia.id,
    rozpocet: aktivny.rozpocet,
    citlive: await citliveUdajeZakazky(db(), aktivny.zakazka.id),
    minimalnaPrirazka: await minimalnaPrirazka(),
    platitelDph: aktivny.platitelDph,
    udalost: moznosti.udalost,
    signal: moznosti.signal,
  }
  return { ok: true, k, aktivny, pouzivatel }
}

/** Kontext mimo zákazky (sprievodca nového rozpočtu): prihlásený používateľ s právom upravovať. */
export async function kontextBezZakazky(moznosti: {
  udalost?: (u: UdalostSlucky) => void
  signal?: AbortSignal
}): Promise<{ ok: true; k: KontextPoziadavky; pouzivatel: PrihlasenyPouzivatel } | ({ ok: false } & ChybaPoziadavky)> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel || pouzivatel.musiZmenitHeslo) return { ok: false, stav: 'chyba', sprava: HLASKY.neprihlaseny, http: 401 }
  if (!(await smieUpravovat(pouzivatel))) return { ok: false, stav: 'chyba', sprava: HLASKY.pristup, http: 403 }
  return {
    ok: true,
    pouzivatel,
    k: {
      db: db(),
      pouzivatelId: pouzivatel.id,
      zakazkaId: null,
      verziaId: null,
      rozpocet: null,
      citlive: {},
      minimalnaPrirazka: await minimalnaPrirazka(),
      udalost: moznosti.udalost,
      signal: moznosti.signal,
    },
  }
}
