'use client'

import { useMemo, type ReactNode } from 'react'
import { modulPodlaKodu } from '@/lib/moduly'
import { pohladHlavickyModulu } from '@/lib/pohlady/rozcestnik'
import { useVysledok } from '@/lib/store/react'
import { RamKonfiguratora } from './RamKonfiguratora'

export type RamModuluProps = {
  /** kód modulu 1–18 */
  kod: string
  children: ReactNode
  plavajuce?: ReactNode
  /** skok na ďalšiu položku s upozornením (štítok stavu v hlavičke) */
  naDalsiuSUpozornenim?: () => void
  /** vpravo v riadku s tlačidlom „Rozcestník“ */
  vpravoHore?: ReactNode
}

/**
 * Rám konfigurátora so živou hlavičkou: pohľad hlavičky (stav, súčty `LiveTotals`) sa zostaví z výsledku enginu
 * v obchode rozpočtu, takže sa po každej zmene (bunka, výmera, prirážka) pretočí bez načítania zo servera.
 */
export function RamModulu({ kod, children, plavajuce, naDalsiuSUpozornenim, vpravoHore }: RamModuluProps) {
  const vysledok = useVysledok((v) => v)
  const hlavicka = useMemo(() => {
    const modul = modulPodlaKodu(kod)
    if (!modul) throw new Error(`Neznámy modul ${kod}.`)
    return pohladHlavickyModulu(modul, vysledok)
  }, [kod, vysledok])
  return (
    <RamKonfiguratora hlavicka={hlavicka} plavajuce={plavajuce} naDalsiuSUpozornenim={naDalsiuSUpozornenim} vpravoHore={vpravoHore}>
      {children}
    </RamKonfiguratora>
  )
}
