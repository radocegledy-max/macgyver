import type { Metadata } from 'next'
import { Logo } from '@/components/ram/Logo'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Stránka sa nenašla' }

/**
 * Stránka 404 vo Vzhľade B (namiesto predvolenej stránky Next.js, ktorá má vložené štýly a v konzole hlási porušenie
 * CSP): tmavá lišta s logom (ako horná lišta na mobile), nadpis, jedna veta a jeden čin – späť na Zákazky
 * (neprihláseného presmeruje prihlásenie). Používa ju každé `notFound()` aj neznáma adresa – je mimo rámu aplikácie.
 */
export default function NenajdenaStranka() {
  return (
    <>
      <header className="bg-panel">
        <div className="flex min-h-14 w-full items-center px-4 md:px-6 lg:px-10">
          <Logo />
        </div>
      </header>
      <main id="obsah" className="w-full max-w-[80rem] px-4 pb-16 pt-10 md:px-6 lg:px-10" data-rz="nenajdene">
        <HlavickaObrazovky nadpis="Táto stránka neexistuje" popis="Adresa je zlá alebo stránka medzitým zanikla." />
        <ButtonLink href={TRASY.zakazky} className="mt-7">
          Na zákazky
        </ButtonLink>
      </main>
    </>
  )
}
