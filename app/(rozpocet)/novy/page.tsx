import type { Metadata } from 'next'
import { Pripravuje } from '@/components/shell/Pripravuje'

export const metadata: Metadata = { title: 'Sprievodca s AI plánom' }

/** Sprievodca nového rozpočtu (zatiaľ zástupná stránka; hlavička podľa Main:291–292). */
export default function NovyStranka() {
  return (
    <main data-g="interier" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <p className="text-sm font-medium text-ink-2">Nový rozpočet</p>
      <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Sprievodca s AI plánom</h1>
      <Pripravuje className="mt-8" />
    </main>
  )
}
