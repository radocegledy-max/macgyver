'use client'

import { textPoctu } from '@/lib/asistent/pohlad'
import { useAsistent } from './AsistentKontext'

/**
 * Plávajúce tlačidlo „Asistent a kontrola“ s počtom upozornení (Main:744–749): iba v zobrazení Interné a kým je panel
 * zatvorený. Počet = upozornenia modulu + chýbajúce súvisiace položky + čakajúce návrhy (R30). Odznak je `role="img"`
 * s textom „5 upozornení“ (aria-label na samotnom `span` by čítačky ignorovali).
 *
 * Pod 768 px (šírka prekrytia, `@tab`) je tlačidlo okrúhle 56 × 56 („AI“ s odznakom v rohu, názov ostáva pre
 * čítačku) – stojí v jednom riadku s pásom súhrnu konfigurátora namiesto nad ním, aby spolu nezaberali spodok
 * obrazovky a nezakrývali ovládanie položky.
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
      className="absolute bottom-5 right-5 z-10 flex size-14 items-center justify-center rounded-full bg-ink text-sm font-semibold text-bg elev-pop @tab:w-auto @tab:justify-start @tab:gap-3 @tab:pl-5 @tab:pr-4"
    >
      <span aria-hidden="true" className="font-display text-base font-extrabold @tab:hidden">
        AI
      </span>
      <span className="sr-only @tab:not-sr-only">Asistent a kontrola</span>{' '}
      <span
        role="img"
        aria-label={textPoctu(pocet)}
        className="absolute -right-1 -top-1 grid h-7 min-w-7 place-items-center rounded-full bg-warn px-1.5 text-[13px] font-bold text-[#12141C] num @tab:static"
      >
        {pocet}
      </span>
    </button>
  )
}
