/**
 * Podklady testov ponuky pre klienta (iba testy): vzorová zákazka, hlavička so zástupnými textami, ponuka, náhľady
 * a zakázané podoby nákupných hodnôt.
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import type { ModulPreKlienta, PonukaPreKlienta } from '@/lib/klient/typy'
import { zostavHlavicku, zostavModulPreKlienta, zostavPonuku } from '@/lib/klient/zostav'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { citajSubor } from './data'
import { zakazanePodoby, type Zakazane } from './strazca'

export const HLAVICKA_VZORU = zostavHlavicku({ firma: {}, zakazka: 'VZOR – s klimatizáciami', verzia: 1, datum: '2026-11-12' })

/** Texty ponuky z Nastavení (úvod, záver) – stráž overí, že idú do náhľadu aj PDF a nič interné s nimi. */
export const TEXTY_VZORU = {
  uvod: 'Dobrý deň,\nna základe obhliadky Vám posielame cenovú ponuku rekonštrukcie.',
  zaver: 'Ďakujeme za záujem.\nS pozdravom tím firmy',
}

/** Interné texty vzorovej zákazky, ktoré klient nikdy nesmie vidieť (dodávatelia a interné poznámky). */
export const INTERNE_TEXTY = ['Majer', 'SECAM', 'MVBB', 'casca', 'bezpecnostne dvere', 'potrebne zabezpecit dopravu', 'doplniť cenu', 'Chyba vzorca']

export type PodkladyStraze = {
  rozpocet: Rozpocet
  ponuka: PonukaPreKlienta
  nahlady: ModulPreKlienta[]
  zakazane: Zakazane[]
}

let vzor: Promise<Rozpocet> | undefined

/**
 * Vzorová zákazka presne ako v databáze (seed = import ROZPOCET_VZOR_opraveny.xlsx + výmery a väzby Stavby),
 * vrátane interných poznámok, ktoré dopĺňa importér (oprava E2).
 */
export function vzorZExcelu(): Promise<Rozpocet> {
  vzor ??= vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx')).then((v) => v.rozpocet)
  return vzor
}

export async function podkladyStraze(r?: Rozpocet): Promise<PodkladyStraze> {
  const rozpocet = r ?? (await vzorZExcelu())
  const vysledok = vypocitajZakazku(rozpocet)
  const vstup = { rozpocet, vysledok, hlavicka: HLAVICKA_VZORU, texty: TEXTY_VZORU }
  const ponuka = zostavPonuku(vstup) as PonukaPreKlienta
  const nahlady = rozpocet.moduly.map((m) => zostavModulPreKlienta(vstup, m.kod) as ModulPreKlienta)
  const zaokruhlenia = [ponuka.zhrnutie?.zaokruhlenieModulov, ponuka.zhrnutie?.zaokruhlenieCelku].filter((x): x is string => !!x)
  return { rozpocet, ponuka, nahlady, zakazane: zakazanePodoby(rozpocet, vysledok, zaokruhlenia) }
}
