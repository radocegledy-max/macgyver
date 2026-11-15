'use client'

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import type { DataDefinicieSpravy, PolozkaDefinicieSpravy } from '@/lib/data/sprava/definicie'
import type { DefiniciaKonfiguratora, SnimkaCeny } from '@/lib/kalkulacia/konfigurator/typy'

/** Výsledok uloženia definície pre panel (konflikt = „Načítať znova“). */
export type VysledokUlozenia = { ok: true; varovania: string[]; zmeny: number; novaRevizia: boolean } | { ok: false; sprava: string; konflikt: boolean }

/** Oznam editora (po uložení, odstránení, poradí) – s „Vrátiť“, keď sa dá vrátiť predošlá podoba. */
export type OznamEditora = { druh: 'ok' | 'chyba' | 'pracuje'; text: string; vratit?: () => void; nacitat?: boolean }

export type KontextEditora = {
  kod: string
  nazovModulu: string
  /** číselníky, šablóna miestností, výpočet plôch, prirážka */
  data: DataDefinicieSpravy
  /** uložená (aktívna) definícia */
  definicia: DefiniciaKonfiguratora
  /** položky cenníka, na ktoré definícia odkazuje, aj práve vybrané (cena na čítanie) */
  polozky: Record<string, PolozkaDefinicieSpravy>
  /** snímka cien pre náhľady (engine) */
  ceny: Record<string, SnimkaCeny>
  /** doplní novo vybrané položky cenníka (výber hľadaním, nová položka) */
  pridajPolozky: (polozky: Record<string, PolozkaDefinicieSpravy>, ceny: Record<string, SnimkaCeny>) => void
  /**
   * Uloží celú definíciu (za sebou – rýchle klikanie nič nepreskočí). `oznam` = text po úspechu na stránke,
   * `vratit` = predošlá podoba (oznam dostane „Vrátiť“).
   */
  uloz: (def: DefiniciaKonfiguratora, moznosti?: { oznam?: string; vratit?: DefiniciaKonfiguratora }) => Promise<VysledokUlozenia>
}

const Kontext = createContext<KontextEditora | null>(null)

export function PoskytovatelEditora({ hodnota, children }: { hodnota: KontextEditora; children: ReactNode }) {
  return <Kontext.Provider value={hodnota}>{children}</Kontext.Provider>
}

export function useEditor(): KontextEditora {
  const k = useContext(Kontext)
  if (!k) throw new Error('useEditor mimo PoskytovatelEditora')
  return k
}

// ---------------------------------------------------------------------------------------------------------------
// Neplatné polia formulára (čísla, ktoré sa nedajú prečítať) – panel neuloží, kým nejaké sú
// ---------------------------------------------------------------------------------------------------------------

type Nastav = (id: string, neplatne: boolean) => void
const KontextNeplatnych = createContext<Nastav | null>(null)

/** Panel: počet neplatných polí a funkcia, ktorú dostanú polia cez `PoskytovatelNeplatnych`. */
export function useNeplatnePolia(): { pocet: number; nastav: Nastav } {
  const [mnozina, setMnozina] = useState<ReadonlySet<string>>(new Set())
  const nastav = useCallback<Nastav>((id, neplatne) => {
    setMnozina((m) => {
      if (m.has(id) === neplatne) return m
      const n = new Set(m)
      if (neplatne) n.add(id)
      else n.delete(id)
      return n
    })
  }, [])
  return { pocet: mnozina.size, nastav }
}

export function PoskytovatelNeplatnych({ nastav, children }: { nastav: Nastav; children: ReactNode }) {
  return <KontextNeplatnych.Provider value={nastav}>{children}</KontextNeplatnych.Provider>
}

const NIC: Nastav = () => undefined

/** Pole hlási, že jeho text nie je platné číslo (panel potom neuloží). */
export function useHlasenieNeplatneho(): Nastav {
  return useContext(KontextNeplatnych) ?? NIC
}
