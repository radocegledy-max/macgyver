import type { ReactNode } from 'react'
import { Logo } from '@/components/ram/Logo'

/**
 * Rám stránok mimo rámu aplikácie, ktoré nie sú prihlásenie (Vzhľad B §3, §4.8): stránka 404 a chyba aplikácie mimo
 * rámu. Tmavý bočný panel 272 px s logom (vedie na Zákazky – neprihláseného presmeruje prihlásenie), pod 1 024 px
 * tmavá horná lišta s logom; obsah s okrajmi a šírkou ako `Stranka` (24 px hore, 40 px po stranách). Bez navigácie –
 * stránka nemusí vedieť, kto je prihlásený.
 */
export function RamMimoAplikacie({ children, rz }: { children: ReactNode; rz?: string }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg lg:flex-row">
      <header className="flex min-h-14 shrink-0 items-center bg-panel px-4 md:px-6 lg:min-h-dvh lg:w-[272px] lg:flex-col lg:items-start lg:px-5 lg:py-6 dark:lg:border-r dark:lg:border-panel-line">
        <Logo />
      </header>
      <main id="obsah" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-16 pt-4 focus:outline-none md:px-6 md:pt-5 lg:px-10 lg:pt-6" data-rz={rz}>
        <div className="max-w-obsah">{children}</div>
      </main>
    </div>
  )
}
