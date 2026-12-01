'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { nazovZnacky } from '@/components/sprava/ciselniky/znacky'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import type { DataDefinicieSpravy, PolozkaDefinicieSpravy } from '@/lib/data/sprava/definicie'
import type { DefiniciaKonfiguratora, SnimkaCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { menaPreZnacky } from '@/lib/sprava/definicia/znacky'
import type { MenoZnacky } from '@/lib/sprava/definicia/texty'

/**
 * Výsledok uloženia definície pre panel (konflikt = „Načítať znova“). `podoba` = veta, ktoré rozpracované zákazky si
 * nechajú starú podobu a že prázdne konfigurátory dostanú novú (kolo k24 b-B3 – `vetaStarejPodoby`); null = nič.
 */
export type VysledokUlozenia = { ok: true; varovania: string[]; zmeny: number; novaRevizia: boolean; podoba: string | null } | { ok: false; sprava: string; konflikt: boolean }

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
   * `vratit` = predošlá podoba (oznam dostane „Vrátiť“), `bezDovetku` = oznam bez vety o zákazkách na starej podobe
   * (skrytie dlaždice ju už povie – kolo k21 C10; od k24 b-B3 veta menuje zákazky – `VysledokUlozenia.podoba`).
   */
  uloz: (def: DefiniciaKonfiguratora, moznosti?: { oznam?: string; vratit?: DefiniciaKonfiguratora; bezDovetku?: boolean }) => Promise<VysledokUlozenia>
  /** oznam na stránke (pod nadpisom Dlaždíc a volieb) – napríklad po zatvorení panela; chýba = nikam */
  oznam?: (h: Hlasenie) => void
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

/**
 * Značka ľudsky v editore definície (kolo k21 C7): ten istý `nazovZnacky` ako šablóny miestností – slovo firmy
 * (názov miestnosti šablóny, inak slovník značiek), potom názvy volieb a dlaždíc definície („farebna“ → „farebná“).
 * Iba zobrazenie – uložená značka sa nemení. Mimo editora iba slovník.
 */
export function useMenoZnacky(): MenoZnacky {
  const k = useContext(Kontext)
  const sablona = k?.data.sablonaMiestnosti
  const def = k?.definicia
  return useMemo(() => {
    const ine = def ? menaPreZnacky(def) : []
    return (z: string) => {
      const zoSablony = nazovZnacky(z, sablona ?? [])
      return zoSablony !== z.replace(/-+/g, ' ') || ine.length === 0 ? zoSablony : nazovZnacky(z, ine)
    }
  }, [sablona, def])
}

// ---------------------------------------------------------------------------------------------------------------
// Panel editora – odchod z panela odkazom a položky cenníka založené v tejto úprave (kolo k21 A1, B1)
// ---------------------------------------------------------------------------------------------------------------

export type KontextPanela = {
  /**
   * Odkaz z panela (Upraviť v cenníku): pri neuložených zmenách panel ukáže otázku krížika a po voľbe pokračuje na
   * `adresa` – vráti true (odkaz nech nenaviguje); bez zmien false (odkaz ako doteraz).
   */
  odist: (adresa: string) => boolean
  /** položka cenníka založená v tejto úprave („Pridať do cenníka a vybrať“) – Zahodiť zmeny ju zahodí, ak ju nič nepoužíva */
  zalozena: (p: { id: string; nazov: string }) => void
}

const KontextPanelaEditora = createContext<KontextPanela | null>(null)

export function PoskytovatelPanela({ hodnota, children }: { hodnota: KontextPanela; children: ReactNode }) {
  return <KontextPanelaEditora.Provider value={hodnota}>{children}</KontextPanelaEditora.Provider>
}

/** Panel editora, v ktorom prvok je (mimo panela null – odkaz ide ako doteraz). */
export function usePanelEditora(): KontextPanela | null {
  return useContext(KontextPanelaEditora)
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
