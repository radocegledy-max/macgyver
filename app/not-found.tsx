import type { Metadata } from 'next'
import { Logo } from '@/components/ram/Logo'
import { ButtonLink } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Stránka sa nenašla' }

/**
 * Stránka 404 v pokojnom vzhľade Konceptu 3 (namiesto predvolenej stránky Next.js, ktorá má vložené štýly a v konzole
 * hlási porušenie CSP): lišta s logom, jedna veta a jeden čin – späť na Zákazky (neprihláseného presmeruje
 * prihlásenie). Používa ju každé `notFound()` aj neznáma adresa.
 */
export default function NenajdenaStranka() {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex min-h-16 w-full max-w-obsah items-center px-4 md:px-6">
          <Logo />
        </div>
      </header>
      <main id="obsah" className="mx-auto w-full max-w-obsah px-4 pb-16 pt-10 md:px-6" data-rz="nenajdene">
        <HlavickaObrazovky nadpis="Táto stránka neexistuje" popis="Adresa je zlá alebo stránka medzičasom zanikla." />
        <ButtonLink href={TRASY.zakazky} className="mt-7">
          Na zákazky
        </ButtonLink>
      </main>
    </>
  )
}
