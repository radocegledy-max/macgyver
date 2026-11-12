'use client'

import { Icon } from '@/components/ui/Icon'
import { Kbd } from '@/components/ui/Kbd'
import { useObchod, useRozpocet } from '@/lib/store/react'

/**
 * Späť (Main:422–427): počet krokov histórie (najviac 80), Ctrl Z od 768 px; neaktívne pri prázdnej histórii.
 * Klávesy Ctrl/Cmd + Z a Ctrl/Cmd + Shift + Z (Znova, R24) obsluhuje KonfiguratorProvider.
 */
export function UndoButton() {
  const obchod = useObchod()
  const krokov = useRozpocet((s) => s.historia.spat)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  return (
    <button
      type="button"
      onClick={() => obchod.spat()}
      disabled={krokov === 0 || !upravy}
      className="flex h-11 items-center gap-2 rounded-2xl bg-card-2 px-3.5 text-sm font-medium disabled:cursor-default disabled:opacity-50"
    >
      <Icon name="vratit" />
      Späť
      <span className="text-xs text-ink-2 num">{krokov ? String(krokov) : ''}</span>
      <Kbd surface="card" className="hidden @tab:inline">
        Ctrl Z
      </Kbd>
    </button>
  )
}
