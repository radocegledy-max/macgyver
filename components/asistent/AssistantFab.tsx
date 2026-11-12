'use client'

import { textPoctu } from '@/lib/asistent/pohlad'
import { useAsistent } from './AsistentKontext'

/**
 * Plávajúce tlačidlo „Asistent a kontrola“ s počtom upozornení (Main:744–749): iba v zobrazení Interné a kým je panel
 * zatvorený. Počet = upozornenia modulu + chýbajúce súvisiace položky + čakajúce návrhy (R30). Odznak je `role="img"`
 * s textom „5 upozornení“ (aria-label na samotnom `span` by čítačky ignorovali).
 */
export function AssistantFab() {
  const { otvoreny, otvor, pocet, fabRef } = useAsistent()
  if (otvoreny) return null
  return (
    <button
      ref={fabRef}
      type="button"
      data-rz="fab"
      onClick={otvor}
      aria-expanded={false}
      aria-haspopup="dialog"
      className="absolute bottom-5 right-5 z-10 flex h-14 items-center gap-3 rounded-full bg-ink pl-5 pr-4 text-sm font-semibold text-bg elev-pop"
    >
      Asistent a kontrola{' '}
      <span
        role="img"
        aria-label={textPoctu(pocet)}
        className="grid h-7 min-w-7 place-items-center rounded-full bg-warn px-1.5 text-[13px] font-bold text-[#12141C] num"
      >
        {pocet}
      </span>
    </button>
  )
}
