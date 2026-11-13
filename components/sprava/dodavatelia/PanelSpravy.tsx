'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Dialog } from '@/components/ui/Dialog'

export type PanelSpravyProps = {
  nadpis: ReactNode
  /** tichý riadok pod nadpisom (napr. posledná zmena) */
  podnadpis?: ReactNode
  onZavri: () => void
  children: ReactNode
  /** spodok panela s tlačidlami (ostáva viditeľný pri dlhom obsahu) */
  paticka?: ReactNode
  /** `data-rz` pre testy (predvolene `panel-spravy`) */
  rz?: string
}

/**
 * Panel úpravy v Správe (dodávateľ, zostava): `Dialog` Konceptu 3 vo vzhľade `panel` – sprava cez celú výšku, na
 * mobile cez celú obrazovku, modálny (obsah pod ním je `inert`), Esc, krížik a klik vedľa zavrú, focus sa vráti na
 * prvok, ktorý panel otvoril. Focus po otvorení dostane prvok s `data-autofocus`, inak prvé pole formulára.
 */
export function PanelSpravy({ nadpis, podnadpis, onZavri, children, paticka, rz = 'panel-spravy' }: PanelSpravyProps) {
  const obsah = useRef<HTMLDivElement>(null)
  // Dialog dá focus prvku s `data-autofocus`; bez neho (showModal by ho dal krížiku) prvému poľu formulára
  useLayoutEffect(() => {
    const koren = obsah.current
    if (!koren || koren.querySelector('[data-autofocus]')) return
    koren.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])')?.focus({ preventScroll: true })
  }, [])
  return (
    <Dialog otvoreny vzhlad="panel" nadpis={nadpis} popis={podnadpis} onZavri={onZavri} paticka={paticka} rz={rz}>
      <div ref={obsah}>{children}</div>
    </Dialog>
  )
}
