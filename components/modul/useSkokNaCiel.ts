'use client'

import { useCallback } from 'react'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { skokNaPolozku } from '@/lib/konfigurator/ciel'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { useObchod } from '@/lib/store/react'
import { useKonfigurator } from './KonfiguratorKontext'

export type SkokNaCiel = (
  id: string,
  moznosti?: {
    /** generovaný riadok: focus do poľa ceny výskytu (riadok bez ceny) */
    pole?: 'cena'
    /** pôvodná / klasická položka: focus do Nákup / MJ (doterajšie „Doplniť cenu“) */
    fokus?: boolean
    /** položka pridaná inak (návrh asistenta) – Podrobnosti ukážu pole Položka */
    nova?: boolean
  },
) => void

/**
 * Skok na položku **otvoreného** konfigurátora podľa toho, čo položka je (`lib/konfigurator/ciel.ts`, §6.5):
 *
 * - generovaný riadok → pohľad Skladanie (z Tabuľky sa prepne) a žiadosť `vyskyt` pre obrazovku dynamického
 *   konfigurátora (otvorí krok, rozbalí výskyt, pri `pole: 'cena'` focus do ceny) – „Upraviť v konfigurátore“
 *   v tabuľkovom pohľade, skoky asistenta;
 * - pôvodná položka modulu s definíciou → tabuľkový pohľad (zo Skladania sa prepne) a skok na riadok;
 * - klasický konfigurátor → doterajší `skocNaPolozku` (krok sekcie, riadok, Podrobnosti).
 *
 * Pohľad sa prepne synchrónne (`prejdi` s `flushSync`), takže obrazovka nového pohľadu je pripojená skôr, než príde
 * žiadosť.
 */
export function useSkokNaCiel(): SkokNaCiel {
  const obchod = useObchod()
  const konfiguratory = useKonfiguratoryZakazky()
  const { kod, pohlad, prejdi, skocNaPolozku } = useKonfigurator()
  return useCallback<SkokNaCiel>(
    (id, { pole, fokus = false, nova = false } = {}) => {
      const skok = skokNaPolozku(obchod.stav().rozpocet, kod, id, konfiguratory, pole ? { pole } : {})
      if (!skok) return
      if (skok.druh === 'vyskyt') {
        if (pohlad === 'tabulka') prejdi({ pohlad: 'skladanie' })
        poziadajModul(kod, skok.ziadost)
        return
      }
      if (skok.druh === 'tabulka' && pohlad !== 'tabulka') prejdi({ pohlad: 'tabulka' })
      skocNaPolozku(id, { fokus, nova })
    },
    [obchod, konfiguratory, kod, pohlad, prejdi, skocNaPolozku],
  )
}
