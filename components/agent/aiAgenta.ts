/**
 * Obsluha AI agenta mimo konfigurátora (docs/AGENT.md §4 bod 3: účel `agent`, `POST /api/ai/agent`) – rovnaké
 * rozhranie ako obsluha AI obrazovky (Skladanie: poradca), aby panel ukázal výsledok rovnako: návrh s rozdielom
 * z enginu a Prijať / Zamietnuť, odpoveď bez návrhu alebo pokojnú vetu, keď AI nebeží.
 */
import { HLASKY } from '@/lib/ai/hlasky'
import { citajStreamAi, jePokojnaChyba } from '@/lib/ai/stream-klient'
import type { UdalostPrikazu, VysledokPrikazu } from '@/lib/ai/typy'
import type { ObrazovkaAgenta } from '@/lib/agent/prikaz'

/** Chyba pred streamom alebo počas neho (bez práva, uzamknutá verzia, porucha) – `pokojna` = nie je to porucha. */
export type ChybaPrikazuAi = { stav: 'chyba'; sprava: string; pokojna?: boolean }

export type MoznostiPrikazuAi = {
  signal: AbortSignal
  /** priebeh streamu (stav, nástroj, text modelu) pre tichý riadok „Spracúvam príkaz…“ */
  priebeh: (u: UdalostPrikazu) => void
}

/**
 * Obsluha AI na obrazovke: vráti výsledok príkazu (`VysledokPrikazu` z lib/ai/typy – návrh, nerozpoznaný, odpoveď,
 * chyba enginu, AI nebeží) alebo chybu; `null` = AI tu príkaz nespracúva.
 */
export type SpustiPrikazAi = (text: string, o: MoznostiPrikazuAi) => Promise<VysledokPrikazu | ChybaPrikazuAi | null>

/**
 * AI agent v zákazke mimo Skladania (Konfigurátory, Výmery, Ponuka): stream `/api/ai/agent` nad uloženým stavom
 * (panel pred ním počká na uloženie). Výsledok je `VysledokPrikazu` – návrh má `navrh.modul = null` (riadky súčtov
 * zákazky); chyba pred streamom (bez práva, uzamknutá verzia) je pokojná chyba.
 */
export async function spustiAiAgenta(text: string, o: MoznostiPrikazuAi & { obrazovka: ObrazovkaAgenta }): Promise<VysledokPrikazu | ChybaPrikazuAi | null> {
  const odpoved = await fetch('/api/ai/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ obrazovka: o.obrazovka, text }),
    signal: o.signal,
  })
  let vysledok: VysledokPrikazu | ChybaPrikazuAi | null = null
  for await (const u of citajStreamAi<VysledokPrikazu>(odpoved)) {
    if (o.signal.aborted) return null
    if (u.typ === 'vysledok') vysledok = u.vysledok
    else if (u.typ === 'chyba') vysledok = { stav: 'chyba', sprava: u.sprava, pokojna: jePokojnaChyba(u) }
    else o.priebeh(u)
  }
  return vysledok ?? { stav: 'chyba', sprava: HLASKY.chyba }
}
