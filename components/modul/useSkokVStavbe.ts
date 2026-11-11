'use client'

import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { poziadajStavbu } from '@/lib/konfigurator/skoky'
import { KOD_STAVBY } from '@/lib/konfigurator/stavba'
import { TRASY } from '@/lib/moduly'

export type SkokVStavbe = {
  /**
   * Skok na riadok (`jumpTo`, Main:1672): otvorí Stavbu (ak nie je), sekciu riadku, prepne na Interné, odroluje
   * a zvýrazní riadok. `fokus` = aj focus do Nákup / MJ (pod 1 280 px otvorí detail) – „Doplniť cenu“.
   */
  skocNaPolozku: (id: string, moznosti?: { fokus?: boolean }) => void
  /**
   * Ďalšia položka bez ceny (`nextMiss`, Main:1671) – štítok „N položiek bez ceny“ v hlavičke modulu.
   * `odZaciatku` = od prvej (otvorenie z karty „Zostáva doriešiť“, `openStavbaMiss`).
   */
  dalsiaBezCeny: (moznosti?: { odZaciatku?: boolean }) => void
}

/**
 * Skoky do konfigurátora Stavba odkiaľkoľvek (paleta, hlavička modulu, rozcestník, Výmery, asistent). Ak Stavba nie je
 * otvorená, otvorí jej trasu a žiadosť sa vykoná po otvorení.
 */
export function useSkokVStavbe(): SkokVStavbe {
  const router = useRouter()
  return useMemo(() => {
    const otvor = () => router.push(TRASY.modul(KOD_STAVBY), { scroll: false })
    return {
      skocNaPolozku: (id, { fokus = false } = {}) => {
        if (!poziadajStavbu({ druh: 'polozka', id, fokus })) otvor()
      },
      dalsiaBezCeny: ({ odZaciatku = false } = {}) => {
        if (!poziadajStavbu({ druh: 'bezCeny', odZaciatku })) otvor()
      },
    }
  }, [router])
}
