'use client'

import type { ReactNode } from 'react'
import { Prekrytie } from '@/components/shell/Prekrytie'
import { Icon } from '@/components/ui/Icon'
import { Kbd } from '@/components/ui/Kbd'
import { useSharedTransition } from '@/lib/anim/useSharedTransition'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import type { PohladHlavicky } from '@/lib/pohlady/rozcestnik'
import { ID_NADPISU_MODULU, ModuleHeader } from './ModuleHeader'

export type RamKonfiguratoraProps = {
  /** hlavička modulu (lib/pohlady/rozcestnik: pohladHlavickyModulu / pohladHlavickyZhrnutia) */
  hlavicka: PohladHlavicky
  /** obsah pod hlavičkou: konfigurátor modulu 1–18 (`Konfigurator`) alebo Zhrnutie */
  children: ReactNode
  /** plávajúce prvky ukotvené k prekrytiu (asistent – Main:743–832) */
  plavajuce?: ReactNode
  /** skok na ďalšiu položku s upozornením (štítok stavu v hlavičke modulu ako tlačidlo) */
  naDalsiuSUpozornenim?: () => void
  /** vpravo v riadku s tlačidlom „Rozcestník“ (pohľad Konfigurátor od 1 280 px: prepínač pohľadu a Späť) */
  vpravoHore?: ReactNode
}

/**
 * Spoločný rám konfigurátora 1–18 a Zhrnutia (Main:362–406): prekrytie nad rozcestníkom so zdieľaným
 * prechodom z dlaždice, tlačidlo „Rozcestník“ (aj Esc) a hlavička modulu so súčtami. Obsah modulu
 * je `children`; prvky, ktoré majú nabehnúť po otvorení, označ `data-rise`.
 */
export function RamKonfiguratora({ hlavicka, children, plavajuce, naDalsiuSUpozornenim, vpravoHore }: RamKonfiguratoraProps) {
  const { zatvor } = useSharedTransition()
  useEsc(true, PRIORITA_ESC.modul, zatvor)

  return (
    <Prekrytie skupina={hlavicka.skupina} cislo={hlavicka.cislo} aria-labelledby={ID_NADPISU_MODULU} plavajuce={plavajuce}>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-rz="back"
          onClick={zatvor}
          aria-keyshortcuts="Escape"
          className="flex h-11 items-center gap-2 rounded-2xl bg-card px-3.5 text-sm font-medium elev-card"
        >
          <Icon name="spat" />
          Rozcestník
          <Kbd>Esc</Kbd>
        </button>
        {vpravoHore}
      </div>
      <ModuleHeader hlavicka={hlavicka} naDalsiuSUpozornenim={naDalsiuSUpozornenim} />
      {children}
    </Prekrytie>
  )
}
